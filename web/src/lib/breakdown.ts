import type { AvoidItem, Criterion, CriterionItem, Job, Profile, TitleItem } from '../types';
import { STACK_SATURATION } from './constants';
import { displayTerm, joinPt, largestRemainder, plural } from './format';

const NAMES: Record<string, string> = {
  stack: 'Tecnologias',
  keywords: 'Palavras-chave',
  seniority: 'Senioridade',
  remote: 'Remoto',
};

/** Ordem fixa dos critérios: desempata "Vai bem em" e "Vai mal em". */
const ORDER: Criterion[] = ['stack', 'keywords', 'seniority', 'remote'];

export function criterionName(criterion: string): string {
  return NAMES[criterion] ?? 'Outro critério';
}

/** Itens de critério do breakdown (só os quatro ponderados: `avoid` e `title` não são critérios). */
export function criteriaOf(job: Job): CriterionItem[] | null {
  if (!job.scoreBreakdown) return null;
  return job.scoreBreakdown.filter(
    (i): i is CriterionItem => i.criterion !== 'avoid' && i.criterion !== 'title',
  );
}

/** Item "termos a evitar" só quando há acertos. */
export function avoidOf(job: Job): AvoidItem | null {
  const item = job.scoreBreakdown?.find((i): i is AvoidItem => i.criterion === 'avoid');
  return item && item.hits.length > 0 ? item : null;
}

/** Item do filtro de título. null em vaga antiga (sem o item) ou perfil sem tecnologias e palavras-chave. */
export function titleOf(job: Job): TitleItem | null {
  return job.scoreBreakdown?.find((i): i is TitleItem => i.criterion === 'title') ?? null;
}

/** Termos entre aspas curvas, como foram salvos: “a”, “b” e “c”. */
export function quotedTerms(terms: string[]): string {
  return joinPt(terms.map((t) => `“${t}”`));
}

/**
 * Termos a evitar que a vaga cita, na ordem dos acertos, para a meta da lista. Vazio sem acertos e
 * também com `base` 0: não há pontos a cortar, e o detalhe já diz "Sem critérios ativos".
 */
export function avoidTerms(job: Job): string[] {
  const item = avoidOf(job);
  return item && item.base > 0 ? item.hits.map((h) => h.term) : [];
}

export interface StackHits {
  hits: number;
  total: number;
  terms: string[];
}

function parseHits(detail: string, word: string): StackHits | null {
  const m = new RegExp(`^(\\d+)/(\\d+) ${word}(?:: (.+))?$`).exec(detail);
  if (!m) return null;
  return { hits: Number(m[1]), total: Number(m[2]), terms: m[3] ? m[3].split(', ') : [] };
}

/** Tecnologias do perfil que a vaga cita (item `stack`). null se o item não existe ou não casa. */
export function stackHits(job: Job): StackHits | null {
  const item = criteriaOf(job)?.find((i) => i.criterion === 'stack');
  return item ? parseHits(item.detail, 'techs') : null;
}

export interface Explained {
  sentence: string;
  /** Linha de saturação de Tecnologias (issue #102), na cor do texto e antes da `sub`. */
  note?: string;
  sub?: string;
}

const SENIORITY_NAMES: Record<string, string> = {
  junior: 'Júnior',
  mid: 'Pleno',
  senior: 'Sênior',
};

function fallback(item: CriterionItem): Explained {
  return { sentence: `A vaga atende ${String(Math.round(item.score * 100))}% deste critério.` };
}

interface TermWords {
  word: string;
  plural: string;
  one: string;
  verb: string;
  /** Só Tecnologias: quantos termos bastam para a nota cheia. Palavras-chave não saturam. */
  saturation?: number;
  /** Grafia de exibição: tecnologias usam o mapa oficial; palavras-chave aparecem como foram salvas. */
  format: (term: string) => string;
}

function explainTerms(
  item: CriterionItem,
  words: TermWords,
  profileTerms: string[] | null,
): Explained {
  const parsed = parseHits(item.detail, words.word);
  if (!parsed) return fallback(item);
  const { hits, total, terms } = parsed;
  const shown = terms.map(words.format).join(', ');
  if (hits === 0) {
    return {
      sentence:
        total === 1
          ? `${words.one.charAt(0).toUpperCase()}${words.one.slice(1)} do seu perfil não aparece na vaga.`
          : `Nenhuma das ${String(total)} ${words.plural} do seu perfil aparece na vaga.`,
    };
  }
  if (terms.length === 0) return fallback(item);
  if (hits >= total) {
    return {
      sentence:
        total === 1
          ? `A vaga ${words.verb} ${words.one} do seu perfil: ${shown}.`
          : `A vaga ${words.verb} todas as ${String(total)} ${words.plural} do seu perfil: ${shown}.`,
    };
  }
  const found = new Set(terms.map((t) => t.toLowerCase()));
  const missing = (profileTerms ?? []).filter((t) => !found.has(t.toLowerCase())).map(words.format);
  const sentence = `A vaga ${words.verb} ${String(hits)} das ${String(total)} ${words.plural} do seu perfil: ${shown}.`;
  const cap = words.saturation;
  // A nota só segue `min(1, acertos / cap)` em vagas pontuadas depois da saturação (issue #93): vaga antiga
  // não bate e mantém o texto de sempre. A barra é arredondada, então a tolerância é de meio ponto.
  if (cap !== undefined && total > cap && Math.abs(item.score - Math.min(1, hits / cap)) < 0.005) {
    const enough = `Para a nota cheia bastam ${String(cap)} das suas ${words.plural}.`;
    // Com `cap` acertos ou mais a nota já é cheia: a lista de faltantes não muda nada e sai.
    if (hits >= cap) return { sentence, note: enough };
    return {
      sentence,
      note: `${enough} Esta vaga cita ${String(hits)} de ${String(cap)}, então vale ${String(Math.round(item.score * 100))}%.`,
      sub: missingLine(missing),
    };
  }
  return { sentence, sub: missingLine(missing) };
}

function missingLine(missing: string[]): string | undefined {
  return missing.length > 0 ? `${missing.length === 1 ? 'Não aparece' : 'Não aparecem'}: ${missing.join(', ')}.` : undefined;
}

function explainSeniority(item: CriterionItem): Explained {
  const m =
    /^perfil: (junior|mid|senior); vaga: (junior|mid|senior|n\/d)( \(nível vizinho, vale metade\))?$/.exec(
      item.detail,
    );
  if (!m) return fallback(item);
  const wanted = SENIORITY_NAMES[m[1]];
  if (m[2] === 'n/d') {
    const share = item.score === 0.5 ? 'metade' : `${String(Math.round(item.score * 100))}%`;
    return { sentence: `A vaga não informa o nível, então vale ${share} deste critério.` };
  }
  const level = SENIORITY_NAMES[m[2]];
  if (m[3]) {
    return {
      sentence: `A vaga é para ${level}; você busca ${wanted}.`,
      sub: 'É um nível vizinho, então vale metade deste critério.',
    };
  }
  return {
    sentence:
      m[1] === m[2]
        ? `A vaga é para ${level}, o nível que você procura.`
        : `A vaga é para ${level}; você busca ${wanted}.`,
  };
}

function explainRemote(item: CriterionItem): Explained {
  const m = /^perfil: (remoto|presencial); vaga: (remoto|presencial\/n-d)$/.exec(item.detail);
  if (!m) return fallback(item);
  const wantsRemote = m[1] === 'remoto';
  const jobRemote = m[2] === 'remoto';
  if (wantsRemote) {
    return {
      sentence: jobRemote ? 'A vaga é remota, como você prefere.' : 'A vaga não diz que é remota.',
    };
  }
  return {
    sentence: jobRemote
      ? 'A vaga é remota; você prefere presencial.'
      : 'A vaga não indica trabalho remoto, como você prefere.',
  };
}

export function explainItem(item: CriterionItem, profile: Profile | null): Explained {
  switch (item.criterion) {
    case 'stack':
      return explainTerms(
        item,
        {
          word: 'techs',
          plural: 'tecnologias',
          one: 'a tecnologia',
          verb: 'cita',
          saturation: STACK_SATURATION,
          format: displayTerm,
        },
        profile?.stack ?? null,
      );
    case 'keywords':
      return explainTerms(
        item,
        { word: 'keywords', plural: 'palavras-chave', one: 'a palavra-chave', verb: 'menciona', format: (t) => t },
        profile?.keywords ?? null,
      );
    case 'seniority':
      return explainSeniority(item);
    case 'remote':
      return explainRemote(item);
    default:
      return fallback(item);
  }
}

export interface PointsRow {
  item: CriterionItem;
  name: string;
  points: number;
  max: number;
  percent: number;
  explained: Explained;
}

export interface AvoidRow {
  term: string;
  /** "menos 44 pontos" */
  pointsLabel: string;
  sentence: string;
}

export interface AvoidExplanation {
  /** Nota antes dos cortes (soma dos pontos dos critérios). */
  base: number;
  rows: AvoidRow[];
}

export interface TitleExplanation {
  /** true: o título não cita nada do perfil e a nota caiu; false: cita, só vale a linha discreta. */
  cut: boolean;
  /** "menos 14 pontos" (só no corte). */
  pointsLabel: string;
  sentence: string;
}

export interface JobExplanation {
  rows: PointsRow[];
  avoid: AvoidExplanation | null;
  title: TitleExplanation | null;
  /** Nota antes de todos os cortes (soma dos pontos dos critérios); só quando algum corte aparece. */
  subtotal: number | null;
  zeroWeights: boolean;
  summary: string;
}

function byOrder(a: PointsRow, b: PointsRow): number {
  return ORDER.indexOf(a.item.criterion) - ORDER.indexOf(b.item.criterion);
}

/** Pontos por critério (somam a nota-base) e máximos (somam 100), com a frase de cada critério. */
export function explainJob(job: Job, profile: Profile | null): JobExplanation | null {
  const items = criteriaOf(job);
  if (job.score === null || !items || items.length === 0) return null;
  const avoidItem = avoidOf(job);
  const titleItem = titleOf(job);
  // Os pontos dos critérios somam a nota antes de todos os cortes, não a nota final: com termos a evitar
  // é o `base` deles; sem eles, a nota que chegou ao filtro de título.
  const base = avoidItem ? avoidItem.base : titleItem ? titleItem.before : job.score;
  const sumWeight = items.reduce((a, i) => a + i.weight, 0);
  const zeroWeights = sumWeight <= 0;
  const pointsRaw = items.map((i) => (zeroWeights ? 0 : (i.contribution / sumWeight) * 100));
  const maxRaw = items.map((i) => (zeroWeights ? 0 : (i.weight / sumWeight) * 100));
  const points = largestRemainder(pointsRaw, zeroWeights ? 0 : base);
  const max = largestRemainder(maxRaw, zeroWeights ? 0 : 100);
  const rows = items.map((item, idx) => ({
    item,
    name: criterionName(item.criterion),
    points: points[idx],
    max: max[idx],
    percent: Math.round(item.score * 100),
    explained: explainItem(item, profile),
  }));

  let avoid: AvoidExplanation | null = null;
  if (avoidItem) {
    // O "de X para Y" encadeia: X é a nota depois dos acertos anteriores.
    let running = avoidItem.base;
    const avoidRows = avoidItem.hits.map((hit): AvoidRow => {
      const before = running;
      const after = running - hit.points;
      running = after;
      return {
        term: hit.term,
        pointsLabel: `menos ${String(hit.points)} ${plural(hit.points, 'ponto', 'pontos')}`,
        sentence:
          hit.where === 'title'
            ? `Aparece no título, então a nota caiu pela metade: de ${String(before)} para ${String(after)}.`
            : `Aparece só na descrição, então a nota caiu 20%: de ${String(before)} para ${String(after)}.`,
      };
    });
    avoid = { base: avoidItem.base, rows: avoidRows };
  }

  // Filtro de título: sem nenhum termo do perfil no título a nota foi cortada. Com `before` 0 não havia
  // nada a cortar, então o bloco não aparece (nem a linha de "título cita").
  let title: TitleExplanation | null = null;
  if (titleItem && titleItem.before > 0) {
    const lost = titleItem.before - job.score;
    // Sem termo no título mas sem queda (fator 1 ou arredondamento): nada a explicar.
    if (titleItem.terms.length === 0 && lost > 0) {
      const percent = Math.round((1 - titleItem.factor) * 100);
      title = {
        cut: true,
        pointsLabel: `menos ${String(lost)} ${plural(lost, 'ponto', 'pontos')}`,
        sentence: `O título não cita nenhuma tecnologia nem palavra-chave do seu perfil, então a nota caiu ${String(percent)}%: de ${String(titleItem.before)} para ${String(job.score)}.`,
      };
    } else if (titleItem.terms.length > 0) {
      title = {
        cut: false,
        pointsLabel: '',
        sentence: `O título cita ${quotedTerms(titleItem.terms)}, do seu perfil.`,
      };
    }
  }
  const titleCut = title?.cut === true;
  const subtotal = avoid || titleCut ? base : null;

  let summary: string;
  if (zeroWeights) {
    summary = 'Todos os pesos estão zerados. Dê peso a pelo menos um critério no perfil.';
  } else {
    // No máximo 2 critérios em cada frase: os mais fortes (maior nota) e os mais fracos (menor nota).
    const strong = rows
      .filter((r) => r.item.weight > 0 && r.item.score >= 0.75)
      .sort((a, b) => b.item.score - a.item.score || byOrder(a, b))
      .slice(0, 2);
    const weak = rows
      .filter((r) => r.item.weight > 0 && r.item.score <= 0.34)
      .sort((a, b) => a.item.score - b.item.score || byOrder(a, b))
      .slice(0, 2);
    const parts: string[] = [];
    if (avoidItem) {
      parts.push(
        `Cita ${quotedTerms(avoidItem.hits.map((h) => h.term))}, que você quer evitar${titleCut ? ', e o título não cita nada do seu perfil' : ''}: a nota caiu de ${String(avoidItem.base)} para ${String(job.score)}.`,
      );
    } else if (titleItem && titleCut) {
      parts.push(
        `O título não cita nada do seu perfil: a nota caiu de ${String(titleItem.before)} para ${String(job.score)}.`,
      );
    }
    if (strong.length > 0) {
      parts.push(`Vai bem em ${joinPt(strong.map((r) => r.name.toLowerCase()))}.`);
    }
    if (weak.length > 0) {
      parts.push(`Vai mal em ${joinPt(weak.map((r) => r.name.toLowerCase()))}.`);
    }
    if (strong.length === 0 && weak.length === 0) parts.push('Nenhum critério se destaca.');
    summary = parts.join(' ');
  }
  return { rows, avoid, title, subtotal, zeroWeights, summary };
}
