/**
 * "Termos a evitar": se a vaga menciona um termo do perfil, o score é cortado.
 *
 * O casamento é deliberadamente rígido (palavra inteira, sem fuzzy), diferente
 * do restante do scorer: um termo a evitar que casa por engano esconde uma vaga
 * boa, e o usuário não tem como perceber.
 */

import { foldText, normalizeText, wholeWordPattern } from './text.js';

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
  const title = normalizeText(job.title);
  const description = normalizeText(job.description ?? '');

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
