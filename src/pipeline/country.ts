import type { NormalizedJob } from './job.schema.js';

/** Remove acentos, passa para minúsculas e descarta tudo que não é letra ou dígito. */
function countryKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** Códigos que o ICU conhece mas que não são países (regiões agregadas ou reservadas). */
const NON_COUNTRY_CODES = new Set([
  'AC',
  'CP',
  'DG',
  'EA',
  'EU',
  'EZ',
  'IC',
  'QO',
  'TA',
  'UN',
  'ZZ',
]);

/** Apelidos comuns em títulos de vaga, mapeados para o nome canônico (inglês). */
const ALIASES: Record<string, string> = {
  USA: 'United States',
  US: 'United States',
  'United States of America': 'United States',
  UK: 'United Kingdom',
  'Great Britain': 'United Kingdom',
  UAE: 'United Arab Emirates',
  'Czech Republic': 'Czechia',
};

/**
 * Nome (normalizado) → nome canônico em inglês.
 *
 * Montado a partir do `Intl.DisplayNames` (códigos ISO 3166 alfa-2) em inglês,
 * português e espanhol, mais os apelidos acima. Só estes nomes inteiros contam
 * como país: qualquer outro texto entre parênteses permanece no título.
 */
const COUNTRIES: ReadonlyMap<string, string> = (() => {
  const names = (['en', 'pt', 'es'] as const).map(
    (locale) => new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' }),
  );
  const map = new Map<string, string>();
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      if (NON_COUNTRY_CODES.has(code)) continue;
      const canonical = names[0]?.of(code);
      if (!canonical) continue;
      for (const display of names) {
        const name = display.of(code);
        if (name) map.set(countryKey(name), canonical);
      }
    }
  }
  for (const [alias, canonical] of Object.entries(ALIASES)) {
    map.set(countryKey(alias), canonical);
  }
  return map;
})();

/** Parêntese final do título, com o espaço que o precede. */
const TRAILING_PARENTHESIS = /\s*\(([^()]*)\)\s*$/;

/**
 * Tira o país de um parêntese no fim do título e o move para a localização.
 *
 * "Senior Software Engineer (Mexico)" vira título "Senior Software Engineer" e
 * localização "Mexico": o título é mais específico que a localização genérica
 * da fonte (ex.: "Anywhere in the World"), então ela é substituída. Só o nome
 * inteiro de um país conta ("(Ruby)", "(Remote - Canada)" e "(m/f/d)" ficam).
 * O nome vai para a forma canônica em inglês, para "Brasil" e "Brazil" coincidirem.
 */
export function splitCountrySuffix<T extends Pick<NormalizedJob, 'title' | 'location'>>(job: T): T {
  const match = TRAILING_PARENTHESIS.exec(job.title);
  const country = match?.[1] ? COUNTRIES.get(countryKey(match[1])) : undefined;
  if (!match || !country) return job;

  const title = job.title.slice(0, match.index).trim();
  // Título que só tinha o parêntese: não há o que preservar, mantém como veio.
  if (!title) return job;

  return { ...job, title, location: country };
}
