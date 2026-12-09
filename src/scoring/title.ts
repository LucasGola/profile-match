/**
 * Filtro de título: se o título da vaga não cita nenhum termo de stack nem
 * palavra-chave do perfil, a nota é multiplicada por um fator (default 0.7).
 *
 * Serve para empurrar para baixo vagas não técnicas (vendas, sucesso do cliente)
 * que só citam a stack na descrição. O casamento é rígido (palavra inteira, sem
 * fuzzy), como em `avoid.ts`: o filtro corta nota, então um acerto por engano
 * esconderia o corte sem o usuário perceber.
 */

import { foldText, normalizeText, wholeWordPattern } from './text.js';

/**
 * Termos do filtro: stack e depois keywords, na ordem do perfil. Termos vazios
 * são ignorados e duplicados (ex.: "back-end" em stack e keywords) contam uma
 * vez, mantendo a primeira grafia.
 */
function gateTerms(stack: string[], keywords: string[]): { term: string; folded: string }[] {
  const seen = new Set<string>();
  const result: { term: string; folded: string }[] = [];
  for (const term of [...stack, ...keywords]) {
    const folded = foldText(term).trim();
    if (folded.length === 0 || seen.has(folded)) continue;
    seen.add(folded);
    result.push({ term, folded });
  }
  return result;
}

/**
 * Procura no título os termos de `stack` e `keywords` (palavra inteira, sem
 * diferenciar caixa nem acentos, sem fuzzy). Só o título conta: descrição e
 * localização ficam de fora.
 *
 * @returns `null` quando o perfil não tem termo nenhum (filtro desligado);
 * senão os termos achados, como estão no perfil, na ordem stack → keywords.
 */
export function findTitleTerms(
  stack: string[],
  keywords: string[],
  title: string,
): string[] | null {
  const candidates = gateTerms(stack, keywords);
  if (candidates.length === 0) return null;

  const normalized = normalizeText(title);
  return candidates
    .filter(({ folded }) => wholeWordPattern(folded).test(normalized))
    .map(({ term }) => term);
}

/**
 * Aplica o filtro: título com ao menos um termo mantém a nota; sem nenhum, a
 * nota é multiplicada por `factor` (arredondada).
 */
export function applyTitleGate(before: number, terms: string[], factor: number): number {
  return terms.length > 0 ? before : Math.round(before * factor);
}
