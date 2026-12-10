import { createHash } from 'node:crypto';
import type { NormalizedJob } from './job.schema.js';

/** Campos que compõem a identidade de uma vaga para fins de deduplicação. */
type DedupeInput = Pick<NormalizedJob, 'company' | 'title'>;

/** Separador NUL entre campos: evita colisões do tipo "ab"+"c" vs "a"+"bc". */
const FIELD_SEPARATOR = String.fromCharCode(0);

/** Separador entre as localizações de uma mesma vaga (ex.: "Spain; Portugal"). */
const LOCATION_SEPARATOR = '; ';

/**
 * Normaliza texto para a chave de identidade: sem acentos, minúsculas e sem
 * nenhum caractere que não seja letra ou dígito. Assim "BackendEngineer" e
 * "Backend Engineer", ou "Sênior" e "Senior", dão a mesma chave.
 */
function normalizeForHash(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * Calcula o hash de deduplicação de uma vaga (SHA-256 de empresa+título
 * normalizados).
 *
 * A URL fica de fora de propósito: a mesma vaga aparece com URLs diferentes
 * (utm na query string, slugs de repost, uma URL por país). Duas coletas da
 * mesma vaga produzem o mesmo hash, permitindo que a constraint única no banco
 * impeça a reinserção.
 */
export function computeDedupeHash(job: DedupeInput): string {
  const key = [normalizeForHash(job.company), normalizeForHash(job.title)].join(FIELD_SEPARATOR);

  return createHash('sha256').update(key).digest('hex');
}

/**
 * Junta localizações numa só, sem repetir valores.
 *
 * Valores nulos/vazios são ignorados; a comparação ignora caixa e espaços nas
 * pontas; a ordem é a da primeira aparição. Um valor que já contém ";" (resultado
 * de uma junção anterior) é desmembrado antes, para não repetir cada parte.
 *
 * @returns as localizações distintas separadas por "; ", ou null se não houver nenhuma.
 */
export function mergeLocations(...locations: (string | null | undefined)[]): string | null {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const location of locations) {
    for (const part of location?.split(';') ?? []) {
      const value = part.trim();
      const key = value.toLowerCase();
      if (!value || seen.has(key)) continue;
      seen.add(key);
      merged.push(value);
    }
  }
  return merged.length > 0 ? merged.join(LOCATION_SEPARATOR) : null;
}
