/**
 * Filtro de título: se o título da vaga não cita nenhum termo de stack nem
 * palavra-chave do perfil, a nota é multiplicada por um fator (default 0.7).
 *
 * Serve para empurrar para baixo vagas não técnicas (vendas, sucesso do cliente)
 * que só citam a stack na descrição. O casamento é rígido (palavra inteira, sem
 * fuzzy), como em `avoid.ts`: o filtro corta nota, então um acerto por engano
 * esconderia o corte sem o usuário perceber.
 *
 * Só aqui, e só no fim do termo, valem as variações simples de plural e gênero:
 * `s` ("api" casa "APIs"), `-or`/`-ora` ("desenvolvedor" casa "Desenvolvedora" e
 * "Desenvolvedores") e `-eiro`/`-eira` ("engenheiro" casa "Engenheira"), nos dois
 * sentidos. Nada além disso: "engineer" não casa "engineering" nem "postgres"
 * casa "PostgreSQL".
 */

import { escapeRegExp, foldText, normalizeText, wholeWordFromSource } from './text.js';

/**
 * Família de variações de um termo (já dobrado): `source` é o trecho de regex
 * que aceita o termo e suas variações; `key` identifica a família, para que
 * "engenheiro" e "engenheira" contem como um termo só (ver `gateTerms`).
 *
 * A chave é o termo com o final `-or`/`-ora` virando `-or` e `-eiro`/`-eira`
 * virando `-eiro`; os demais termos são a própria forma dobrada. O plural não
 * entra na chave: só vale do termo do perfil para o título ("apis" no perfil
 * não casa "API"), porque tirar o `s` de termos como "js" e "aws" deixaria
 * casar letras soltas.
 */
function variantFamily(folded: string): { key: string; source: string } {
  const eiro = /^(.+)eir[oa]$/.exec(folded);
  if (eiro?.[1] !== undefined) {
    const stem = escapeRegExp(eiro[1]);
    return { key: `${eiro[1]}eiro`, source: `${stem}eir(?:o|a)s?` };
  }
  const or = /^(.+)or(?:a)?$/.exec(folded);
  if (or?.[1] !== undefined) {
    const stem = escapeRegExp(or[1]);
    return { key: `${or[1]}or`, source: `${stem}or(?:a|es|as|s)?` };
  }
  const plural = folded.endsWith('r') ? '(?:es|s)?' : 's?';
  return { key: folded, source: `${escapeRegExp(folded)}${plural}` };
}

/**
 * Termos do filtro: stack e depois keywords, na ordem do perfil. Termos vazios
 * são ignorados e duplicados (ex.: "back-end" em stack e keywords) contam uma
 * vez, mantendo a primeira grafia. Variações de gênero do mesmo termo
 * ("engenheiro" e "engenheira") são uma família só: vale a primeira grafia.
 */
function gateTerms(stack: string[], keywords: string[]): { term: string; pattern: RegExp }[] {
  const seen = new Set<string>();
  const result: { term: string; pattern: RegExp }[] = [];
  for (const term of [...stack, ...keywords]) {
    const folded = foldText(term).trim();
    if (folded.length === 0) continue;
    const { key, source } = variantFamily(folded);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ term, pattern: wholeWordFromSource(source) });
  }
  return result;
}

/**
 * Procura no título os termos de `stack` e `keywords` (palavra inteira, sem
 * diferenciar caixa nem acentos, sem fuzzy, aceitando as variações simples de
 * plural e gênero descritas no topo do arquivo). Só o título conta: descrição e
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
  return candidates.filter(({ pattern }) => pattern.test(normalized)).map(({ term }) => term);
}

/**
 * Aplica o filtro: título com ao menos um termo mantém a nota; sem nenhum, a
 * nota é multiplicada por `factor` (arredondada).
 */
export function applyTitleGate(before: number, terms: string[], factor: number): number {
  return terms.length > 0 ? before : Math.round(before * factor);
}
