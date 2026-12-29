import type { NormalizedJob } from '../pipeline/job.schema.js';
import { applyAvoidPenalty, findAvoidHits, type AvoidPenaltyHit } from './avoid.js';
import type { Profile } from './profile.js';
import {
  ADJACENT_SENIORITY_SCORE,
  DEFAULT_REMOTE_TERMS,
  DEFAULT_SENIORITY_TERMS,
  SPELLING_VARIANTS,
  STACK_SATURATION,
  type SeniorityTerms,
} from './scoring-config.js';
import { applyTitleGate, findTitleTerms } from './title.js';
import { flexibleTermPattern, foldText, normalizeText, wholeWordPattern } from './text.js';

/** Níveis de senioridade em ordem crescente (a distância entre índices é a distância entre níveis). */
const SENIORITY_LEVELS = ['junior', 'mid', 'senior'] as const;

export type Criterion = 'stack' | 'seniority' | 'remote' | 'keywords';

export interface BreakdownItem {
  criterion: Criterion;
  /** Aderência do critério, 0..1. */
  score: number;
  weight: number;
  /** score × weight. */
  contribution: number;
  /** Explicação legível de por que o critério bateu (ou não). */
  detail: string;
}

/**
 * Item do breakdown para "termos a evitar". Só aparece quando há acerto.
 * `weight` e `contribution` são sempre 0 para não alterar a soma dos pesos
 * dos critérios ponderados.
 */
export interface AvoidBreakdownItem {
  criterion: 'avoid';
  /** Fração da nota que sobrou depois do corte (final / base); 1 quando a base é 0. */
  score: number;
  weight: 0;
  contribution: 0;
  /** Resumo legível dos acertos, ex.: "php (título), sap (descrição)". */
  detail: string;
  /** Score antes de aplicar os cortes, 0..100. */
  base: number;
  /** Acertos na ordem em que foram aplicados, com os pontos que cada um tirou. */
  hits: AvoidPenaltyHit[];
}

/**
 * Item do breakdown para o filtro de título. Aparece sempre que o perfil tem
 * stack ou keywords (passando ou não). `weight` e `contribution` são sempre 0
 * para não alterar a soma dos pesos dos critérios ponderados.
 */
export interface TitleBreakdownItem {
  criterion: 'title';
  /** Fração da nota que sobrou (final / before); 1 quando passa ou quando before é 0. */
  score: number;
  weight: 0;
  contribution: 0;
  /** Ex.: "título: engineer, backend" ou "título sem termos do perfil". */
  detail: string;
  /** Nota antes do filtro de título (já com os cortes de termos a evitar), 0..100. */
  before: number;
  /** Termos do perfil achados no título, como estão salvos; vazio = filtro reprovou. */
  terms: string[];
  /** Fator usado quando o título não cita nenhum termo (profile.matching.titleFactor). */
  factor: number;
}

/** Qualquer item do breakdown (discriminado por `criterion`). */
export type BreakdownEntry = BreakdownItem | AvoidBreakdownItem | TitleBreakdownItem;

export interface ScoreResult {
  /** Aderência geral normalizada, 0..100 (já com os cortes de "termos a evitar" e o filtro de título). */
  score: number;
  breakdown: BreakdownEntry[];
}

/** Vaga normalizada já com score e breakdown, pronta para persistir. */
export interface ScoredJob extends NormalizedJob {
  score: number;
  scoreBreakdown: BreakdownEntry[];
}

/**
 * Retorna quais dos `terms` aparecem no `text` como palavra inteira (issue #93),
 * sem fuzzy: "node" casa "Node.js" e "node", mas não "model"; "ts" não casa
 * "tests". Hífen, espaço e nada são intercambiáveis dentro do termo ("back-end"
 * casa "backend" e "back end") e o fim aceita plural simples ("api" casa
 * "APIs"). Sem diferenciar acentos nem caixa; devolve os termos como estão no perfil.
 * Um termo também casa por outra grafia do mesmo nome (`SPELLING_VARIANTS`,
 * issue #103), desde que essa grafia não esteja em `terms`: por isso `terms` deve
 * ser a lista inteira do perfil.
 */
export function matchTerms(terms: string[], text: string): string[] {
  if (terms.length === 0) return [];
  const normalized = normalizeText(text);
  const listed = new Set(terms.map((term) => foldText(term).trim()));
  return terms.filter((term) => {
    const folded = foldText(term).trim();
    const group = SPELLING_VARIANTS.find((variants) => variants.includes(folded)) ?? [];
    const spellings = [term, ...group.filter((variant) => !listed.has(variant))];
    return spellings.some((spelling) => flexibleTermPattern(spelling)?.test(normalized) === true);
  });
}

/**
 * Verifica se algum dos `terms` aparece no texto como palavra inteira, sem
 * diferenciar caixa nem acentos (mesma regra de `avoid.ts`). Termo vazio é
 * ignorado: casaria em qualquer lugar.
 */
function containsAnyTerm(text: string, terms: string[]): boolean {
  if (terms.length === 0) return false;
  const normalized = normalizeText(text);
  return terms.some((term) => {
    const folded = foldText(term).trim();
    return folded.length > 0 && wholeWordPattern(folded).test(normalized);
  });
}

/**
 * "PL/SQL" (também "PL-SQL", "PL SQL" e "PL/pgSQL") é linguagem de banco, não o
 * "PL" de pleno: sai do texto antes da detecção de senioridade (issue #123).
 */
const PL_SQL_PATTERN = /(?<![\p{L}\p{N}])pl(?:\s*\/\s*|[-\s])(?:pg)?sql(?![\p{L}\p{N}])/gu;

/** Detecta a senioridade no texto da vaga (null = não identificada). */
export function detectSeniority(
  text: string,
  terms: SeniorityTerms = DEFAULT_SENIORITY_TERMS,
): 'junior' | 'mid' | 'senior' | null {
  const cleaned = normalizeText(text).replace(PL_SQL_PATTERN, ' ');
  // Prioridade: senior > mid > junior (o mais alto vence em caso de ambiguidade).
  if (containsAnyTerm(cleaned, terms.senior)) return 'senior';
  if (containsAnyTerm(cleaned, terms.mid)) return 'mid';
  if (containsAnyTerm(cleaned, terms.junior)) return 'junior';
  return null;
}

/** Detecta se a vaga é remota a partir do texto. */
export function detectRemote(text: string, terms: string[] = DEFAULT_REMOTE_TERMS): boolean {
  return containsAnyTerm(text, terms);
}

/**
 * Pontua a aderência de uma vaga ao perfil, de 0 a 100, com um breakdown
 * explicável por critério.
 *
 * Cada critério só entra no cálculo se for aplicável (o perfil o especifica).
 * O score base é a média ponderada das aderências pelos pesos aplicáveis; os
 * "termos a evitar" do perfil então cortam esse base (ver `avoid.ts`) e, por
 * fim, o filtro de título aplica `matching.titleFactor` quando o título não cita
 * nenhum termo de stack nem palavra-chave (ver `title.ts`).
 * Pesos e regras de detecção vêm do próprio perfil (`profile.weights` e
 * `profile.matching`).
 */
export function scoreJob(job: NormalizedJob, profile: Profile): ScoreResult {
  const { weights, matching } = profile;
  const text = [job.title, job.description ?? '', job.location ?? ''].join(' ');
  const weighted: BreakdownItem[] = [];

  const push = (criterion: Criterion, score: number, weight: number, detail: string): void => {
    weighted.push({ criterion, score, weight, contribution: score * weight, detail });
  };

  if (profile.stack.length > 0) {
    const matched = matchTerms(profile.stack, text);
    // Satura em STACK_SATURATION techs: citar 5 já é a stack inteira da vaga (issue #93).
    const score = Math.min(1, matched.length / Math.min(profile.stack.length, STACK_SATURATION));
    push(
      'stack',
      score,
      weights.stack,
      `${String(matched.length)}/${String(profile.stack.length)} techs${matched.length > 0 ? `: ${matched.join(', ')}` : ''}`,
    );
  }

  if (profile.keywords.length > 0) {
    const matched = matchTerms(profile.keywords, text);
    const score = matched.length / profile.keywords.length;
    push(
      'keywords',
      score,
      weights.keywords,
      `${String(matched.length)}/${String(profile.keywords.length)} keywords${matched.length > 0 ? `: ${matched.join(', ')}` : ''}`,
    );
  }

  if (profile.seniority !== null) {
    // O título manda; descrição e localização só valem quando ele não diz o nível
    // (issue #123: "sua principal responsabilidade" não faz uma vaga pleno virar sênior).
    const detected =
      detectSeniority(job.title, matching.seniorityTerms) ??
      detectSeniority(
        [job.description ?? '', job.location ?? ''].join(' '),
        matching.seniorityTerms,
      );
    // Nível vizinho (junior↔mid, mid↔senior) vale metade; dois níveis de distância vale 0.
    const adjacent =
      detected !== null &&
      Math.abs(SENIORITY_LEVELS.indexOf(detected) - SENIORITY_LEVELS.indexOf(profile.seniority)) ===
        1;
    const score =
      detected === null
        ? matching.unknownSeniorityScore
        : detected === profile.seniority
          ? 1
          : adjacent
            ? ADJACENT_SENIORITY_SCORE
            : 0;
    push(
      'seniority',
      score,
      weights.seniority,
      `perfil: ${profile.seniority}; vaga: ${detected ?? 'n/d'}${adjacent ? ' (nível vizinho, vale metade)' : ''}`,
    );
  }

  if (profile.remote !== null) {
    const jobRemote = detectRemote(text, matching.remoteTerms);
    push(
      'remote',
      jobRemote === profile.remote ? 1 : 0,
      weights.remote,
      `perfil: ${profile.remote ? 'remoto' : 'presencial'}; vaga: ${jobRemote ? 'remoto' : 'presencial/n-d'}`,
    );
  }

  const totalWeight = weighted.reduce((acc, item) => acc + item.weight, 0);
  const totalContribution = weighted.reduce((acc, item) => acc + item.contribution, 0);
  const base = totalWeight === 0 ? 0 : Math.round((totalContribution / totalWeight) * 100);

  const breakdown: BreakdownEntry[] = [...weighted];

  // Termos a evitar: corta o score base por acerto (título pesa mais que descrição).
  let current = base;
  const avoidHits = findAvoidHits(profile.avoid, job);
  if (avoidHits.length > 0) {
    const { score, hits } = applyAvoidPenalty(base, avoidHits);
    current = score;
    breakdown.push({
      criterion: 'avoid',
      score: base === 0 ? 1 : score / base,
      weight: 0,
      contribution: 0,
      detail: hits
        .map((hit) => `${hit.term} (${hit.where === 'title' ? 'título' : 'descrição'})`)
        .join(', '),
      base,
      hits,
    });
  }

  // Filtro de título: depois dos cortes de "termos a evitar" (ver `title.ts`).
  const titleTerms = findTitleTerms(profile.stack, profile.keywords, job.title);
  if (titleTerms === null) return { score: current, breakdown };

  const final = applyTitleGate(current, titleTerms, matching.titleFactor);
  breakdown.push({
    criterion: 'title',
    score: current === 0 ? 1 : final / current,
    weight: 0,
    contribution: 0,
    detail:
      titleTerms.length > 0 ? `título: ${titleTerms.join(', ')}` : 'título sem termos do perfil',
    before: current,
    terms: titleTerms,
    factor: matching.titleFactor,
  });

  return { score: final, breakdown };
}
