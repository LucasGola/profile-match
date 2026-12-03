import type { BreakdownItem, Job, Profile } from '../types';
import { displayTerm, joinPt, largestRemainder } from './format';

const NAMES: Record<string, string> = {
  stack: 'Tecnologias',
  keywords: 'Palavras-chave',
  seniority: 'Senioridade',
  remote: 'Remoto',
};

export function criterionName(criterion: string): string {
  return NAMES[criterion] ?? 'Outro critério';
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
  const item = job.scoreBreakdown?.find((i) => i.criterion === 'stack');
  return item ? parseHits(item.detail, 'techs') : null;
}

export interface Explained {
  sentence: string;
  sub?: string;
}

const SENIORITY_NAMES: Record<string, string> = {
  junior: 'Júnior',
  mid: 'Pleno',
  senior: 'Sênior',
};

function fallback(item: BreakdownItem): Explained {
  return { sentence: `A vaga atende ${String(Math.round(item.score * 100))}% deste critério.` };
}

interface TermWords {
  word: string;
  plural: string;
  one: string;
  verb: string;
  /** Grafia de exibição: tecnologias usam o mapa oficial; palavras-chave aparecem como foram salvas. */
  format: (term: string) => string;
}

function explainTerms(
  item: BreakdownItem,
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
  return {
    sentence: `A vaga ${words.verb} ${String(hits)} das ${String(total)} ${words.plural} do seu perfil: ${shown}.`,
    sub:
      missing.length > 0
        ? `${missing.length === 1 ? 'Não aparece' : 'Não aparecem'}: ${missing.join(', ')}.`
        : undefined,
  };
}

function explainSeniority(item: BreakdownItem): Explained {
  const m = /^perfil: (junior|mid|senior); vaga: (junior|mid|senior|n\/d)$/.exec(item.detail);
  if (!m) return fallback(item);
  const wanted = SENIORITY_NAMES[m[1]];
  if (m[2] === 'n/d') {
    const share = item.score === 0.5 ? 'metade' : `${String(Math.round(item.score * 100))}%`;
    return { sentence: `A vaga não informa o nível, então vale ${share} deste critério.` };
  }
  const level = SENIORITY_NAMES[m[2]];
  return {
    sentence:
      m[1] === m[2]
        ? `A vaga é para ${level}, o nível que você procura.`
        : `A vaga é para ${level}; você busca ${wanted}.`,
  };
}

function explainRemote(item: BreakdownItem): Explained {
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

export function explainItem(item: BreakdownItem, profile: Profile | null): Explained {
  switch (item.criterion) {
    case 'stack':
      return explainTerms(
        item,
        { word: 'techs', plural: 'tecnologias', one: 'a tecnologia', verb: 'cita', format: displayTerm },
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
  item: BreakdownItem;
  name: string;
  points: number;
  max: number;
  percent: number;
  explained: Explained;
}

export interface JobExplanation {
  rows: PointsRow[];
  zeroWeights: boolean;
  summary: string;
}

/** Pontos por critério (somam a nota) e máximos (somam 100), com a frase de cada critério. */
export function explainJob(job: Job, profile: Profile | null): JobExplanation | null {
  const items = job.scoreBreakdown;
  if (job.score === null || !items || items.length === 0) return null;
  const sumWeight = items.reduce((a, i) => a + i.weight, 0);
  const zeroWeights = sumWeight <= 0;
  const pointsRaw = items.map((i) => (zeroWeights ? 0 : (i.contribution / sumWeight) * 100));
  const maxRaw = items.map((i) => (zeroWeights ? 0 : (i.weight / sumWeight) * 100));
  const points = largestRemainder(pointsRaw, zeroWeights ? 0 : job.score);
  const max = largestRemainder(maxRaw, zeroWeights ? 0 : 100);
  const rows = items.map((item, idx) => ({
    item,
    name: criterionName(item.criterion),
    points: points[idx],
    max: max[idx],
    percent: Math.round(item.score * 100),
    explained: explainItem(item, profile),
  }));

  let summary: string;
  if (zeroWeights) {
    summary = 'Todos os pesos estão zerados. Dê peso a pelo menos um critério no perfil.';
  } else {
    const strong = rows.filter((r) => r.item.weight > 0 && r.item.score >= 0.75);
    const weak = rows.filter((r) => r.item.weight > 0 && r.item.score <= 0.34);
    const parts: string[] = [];
    if (strong.length > 0) {
      parts.push(`Vai bem em ${joinPt(strong.map((r) => r.name.toLowerCase()))}.`);
    }
    if (weak.length > 0) {
      parts.push(`Vai mal em ${joinPt(weak.map((r) => r.name.toLowerCase()))}.`);
    }
    summary = parts.length > 0 ? parts.join(' ') : 'Nenhum critério se destaca.';
  }
  return { rows, zeroWeights, summary };
}
