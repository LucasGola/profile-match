/**
 * "Termos a evitar": se a vaga menciona um termo do perfil, o score é cortado.
 *
 * O casamento é deliberadamente rígido (palavra inteira, sem fuzzy), diferente
 * do restante do scorer: um termo a evitar que casa por engano esconde uma vaga
 * boa, e o usuário não tem como perceber.
 */

/** Onde o termo foi encontrado. Título pesa mais que descrição. */
export type AvoidWhere = 'title' | 'description';

/** Fator multiplicativo aplicado ao score por acerto, conforme o lugar. */
export const AVOID_FACTORS: Record<AvoidWhere, number> = {
  title: 0.5,
  description: 0.8,
};

/** Termo do perfil encontrado na vaga. */
export interface AvoidHit {
  /** O termo como está guardado no perfil (não o texto achado na vaga). */
  term: string;
  where: AvoidWhere;
}

/** Acerto com os pontos que ele tirou do score. */
export interface AvoidPenaltyHit extends AvoidHit {
  points: number;
}

/** Texto usado no casamento: só título e descrição (localização fica de fora). */
export interface AvoidSearchable {
  title: string;
  description: string | null;
}

/** Minúsculas e sem acentos: "Estágio" → "estagio". */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Marcas combinantes das entidades acentuadas (&aacute; = a + acento agudo). */
const ACCENT_MARKS: Record<string, string> = {
  acute: '́',
  grave: '̀',
  circ: '̂',
  tilde: '̃',
  uml: '̈',
  cedil: '̧',
};

/**
 * Decodifica as entidades HTML comuns (nomeadas, acentuadas e numéricas).
 * A Remotive repassa a descrição em HTML; por exemplo, "R&amp;D" aparece
 * assim na API. Passada única: "&amp;lt;" vira "&lt;", não "<".
 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z])(acute|grave|circ|tilde|uml|cedil)|([a-zA-Z]+));/g,
    (match, dec?: string, hex?: string, letter?: string, accent?: string, name?: string) => {
      if (dec !== undefined || hex !== undefined) {
        const codePoint = dec !== undefined ? Number(dec) : parseInt(hex ?? '', 16);
        return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
      }
      if (letter !== undefined && accent !== undefined) {
        return letter + (ACCENT_MARKS[accent] ?? '');
      }
      return (name !== undefined ? NAMED_ENTITIES[name] : undefined) ?? match;
    },
  );
}

/** Palavra inteira: não pode haver letra ou dígito colado antes/depois do termo. */
function wholeWordPattern(foldedTerm: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(foldedTerm)}(?![\\p{L}\\p{N}])`, 'u');
}

/**
 * Procura os `terms` do perfil no título e na descrição da vaga.
 *
 * - Palavra inteira, sem diferenciar maiúsculas nem acentos, sem fuzzy.
 * - Cada termo distinto conta uma vez: no título se estiver lá (mesmo que
 *   também esteja na descrição), senão na descrição.
 * - Ordem do resultado: acertos de título primeiro, depois descrição; dentro de
 *   cada grupo, a ordem do perfil.
 */
export function findAvoidHits(terms: string[], job: AvoidSearchable): AvoidHit[] {
  const title = foldText(decodeHtmlEntities(job.title));
  const description = foldText(decodeHtmlEntities(job.description ?? ''));

  const seen = new Set<string>();
  const inTitle: AvoidHit[] = [];
  const inDescription: AvoidHit[] = [];

  for (const term of terms) {
    const folded = foldText(term).trim();
    // Termo vazio casaria em qualquer lugar; duplicado (ex.: "estágio"/"estagio") conta uma vez.
    if (folded.length === 0 || seen.has(folded)) continue;
    seen.add(folded);

    const pattern = wholeWordPattern(folded);
    if (pattern.test(title)) inTitle.push({ term, where: 'title' });
    else if (pattern.test(description)) inDescription.push({ term, where: 'description' });
  }

  return [...inTitle, ...inDescription];
}

/**
 * Aplica os acertos em sequência sobre a base: cada um multiplica o score
 * corrente pelo fator do lugar (arredondado) e registra quantos pontos tirou.
 * O score final é `base − soma dos pontos`.
 */
export function applyAvoidPenalty(
  base: number,
  hits: AvoidHit[],
): { score: number; hits: AvoidPenaltyHit[] } {
  let running = base;
  const applied = hits.map((hit): AvoidPenaltyHit => {
    const next = Math.round(running * AVOID_FACTORS[hit.where]);
    const points = running - next;
    running = next;
    return { ...hit, points };
  });
  return { score: running, hits: applied };
}
