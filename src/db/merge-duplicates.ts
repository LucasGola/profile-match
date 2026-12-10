import { planMerge, type MergeGroup } from '../pipeline/merge-duplicates.js';
import { prisma } from './client.js';

export interface MergeSummary {
  /** Linhas na tabela antes da fusão. */
  totalRows: number;
  /** Vagas distintas (grupos) pelo novo hash. */
  groups: number;
  /** Linhas duplicadas removidas. */
  deleted: number;
  /** Linhas que sobrevivem e mudam (hash, título, localização, datas...). */
  updated: number;
  /** Os maiores grupos (os mais duplicados). */
  biggestGroups: Pick<MergeGroup, 'company' | 'title' | 'size'>[];
}

const BIGGEST_GROUPS = 10;
/** Tempo máximo da transação (ms): são milhares de updates sequenciais. */
const TRANSACTION_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Funde as vagas duplicadas já gravadas e migra todas as linhas para o novo
 * hash (empresa + título normalizados). Execução única por banco; idempotente.
 *
 * Tudo roda numa transação. Ordem de escrita, para a constraint única de
 * `dedupeHash` nunca falhar:
 *  1. apaga as linhas perdedoras;
 *  2. troca o hash dos sobreviventes que mudam por um valor temporário (único
 *     por id), liberando qualquer hash antigo que seja o novo de outra vaga;
 *  3. grava os valores finais.
 */
export async function mergeDuplicateJobs({ dryRun = false } = {}): Promise<MergeSummary> {
  const rows = await prisma.job.findMany({
    select: {
      id: true,
      title: true,
      company: true,
      location: true,
      description: true,
      dedupeHash: true,
      firstSeenAt: true,
      lastSeenAt: true,
      notifiedAt: true,
    },
  });

  const groups = planMerge(rows);
  const oldHashes = new Map(rows.map((row) => [row.id, row.dedupeHash]));
  const deleteIds = groups.flatMap((group) => group.loserIds);
  const toUpdate = groups.filter((group) => group.changed);

  const summary: MergeSummary = {
    totalRows: rows.length,
    groups: groups.length,
    deleted: deleteIds.length,
    updated: toUpdate.length,
    biggestGroups: [...groups]
      .sort((a, b) => b.size - a.size)
      .slice(0, BIGGEST_GROUPS)
      .filter((group) => group.size > 1)
      .map(({ company, title, size }) => ({ company, title, size })),
  };
  if (dryRun || (deleteIds.length === 0 && toUpdate.length === 0)) return summary;

  await prisma.$transaction(
    async (tx) => {
      await tx.job.deleteMany({ where: { id: { in: deleteIds } } });

      const rehashed = toUpdate
        .filter((group) => oldHashes.get(group.survivorId) !== group.dedupeHash)
        .map((group) => group.survivorId);
      if (rehashed.length > 0) {
        await tx.$executeRaw`UPDATE "jobs" SET "dedupeHash" = 'tmp:' || "id" WHERE "id" = ANY(${rehashed}::text[])`;
      }

      for (const group of toUpdate) {
        await tx.job.update({ where: { id: group.survivorId }, data: group.data });
      }
    },
    { timeout: TRANSACTION_TIMEOUT_MS, maxWait: 30_000 },
  );

  return summary;
}
