import { mergeLocations } from '../pipeline/dedupe.js';
import type { BreakdownEntry, ScoredJob } from '../scoring/scorer.js';

/** Campos da linha já gravada que influenciam a decisão de atualização. */
export interface ExistingJobRow {
  location: string | null;
  description: string | null;
}

/** O que mudar numa linha já conhecida; campo ausente = não mexer. */
export interface ExistingJobUpdate {
  location?: string | null;
  description?: string;
  score?: number;
  scoreBreakdown?: BreakdownEntry[];
}

/**
 * Decide o que atualizar numa vaga já gravada a partir da cópia recém-coletada
 * (lógica pura, sem banco). Retorna `null` quando não há nada a mudar.
 *
 * - Localização: só se a coleta trouxe um valor novo; ele é somado ao existente.
 * - Descrição: só se a linha não tem descrição e a coleta trouxe uma não vazia.
 *   Nesse caso o score e o breakdown acompanham, pois a pontuação antiga foi
 *   calculada só com o título (ex.: vagas do Greenhouse salvas antes de a
 *   descrição ser coletada). Linhas que já têm descrição ficam como estão.
 */
export function planExistingJobUpdate(
  row: ExistingJobRow,
  incoming: ScoredJob | undefined,
): ExistingJobUpdate | null {
  if (!incoming) return null;

  const update: ExistingJobUpdate = {};

  const current = mergeLocations(row.location);
  const merged = mergeLocations(current, incoming.location);
  if (merged !== current) update.location = merged;

  if (row.description === null && incoming.description?.trim()) {
    update.description = incoming.description;
    update.score = incoming.score;
    update.scoreBreakdown = incoming.scoreBreakdown;
  }

  return Object.keys(update).length > 0 ? update : null;
}
