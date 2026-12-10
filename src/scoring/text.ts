/**
 * Normalização de texto compartilhada pelo casamento de termos (`avoid.ts` e
 * `scorer.ts`): decodificar entidades HTML, tirar acentos/caixa e casar palavra
 * inteira com fronteira Unicode (o `\b` do JS só entende ASCII).
 */

/** Minúsculas e sem acentos: "Estágio" → "estagio". */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function escapeRegExp(value: string): string {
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

/** Texto pronto para casar: entidades HTML decodificadas, depois sem acentos e em minúsculas. */
export function normalizeText(text: string): string {
  return foldText(decodeHtmlEntities(text));
}

/**
 * Envolve um trecho de regex (já escapado) nas fronteiras de palavra Unicode:
 * não pode haver letra ou dígito colado antes/depois.
 */
export function wholeWordFromSource(source: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${source}(?![\\p{L}\\p{N}])`, 'u');
}

/** Palavra inteira: não pode haver letra ou dígito colado antes/depois do termo. */
export function wholeWordPattern(foldedTerm: string): RegExp {
  return wholeWordFromSource(escapeRegExp(foldedTerm));
}
