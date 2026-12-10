import { prisma } from '../db/client.js';
import { mergeDuplicateJobs } from '../db/merge-duplicates.js';
import { logger } from '../logger.js';

/**
 * Migração única: funde as vagas duplicadas e passa todas as linhas para o novo
 * hash de deduplicação (empresa + título normalizados, sem a url).
 *
 * Use `--dry-run` para ver o que seria feito sem gravar nada. É idempotente:
 * rodar de novo não altera mais nada.
 */
async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const summary = await mergeDuplicateJobs({ dryRun });

  const lines = [
    dryRun ? 'Simulação (--dry-run): nada foi gravado.' : 'Fusão concluída.',
    `Linhas na tabela: ${summary.totalRows}`,
    `Vagas distintas (grupos): ${summary.groups}`,
    `Linhas ${dryRun ? 'a apagar' : 'apagadas'}: ${summary.deleted}`,
    `Linhas ${dryRun ? 'a atualizar' : 'atualizadas'}: ${summary.updated}`,
    'Maiores grupos:',
    ...(summary.biggestGroups.length > 0
      ? summary.biggestGroups.map((g) => `  ${g.size}x  ${g.company} | ${g.title}`)
      : ['  (nenhum grupo com duplicatas)']),
  ];
  console.log(lines.join('\n'));
}

const exitCode = await main()
  .then(() => 0)
  .catch((err: unknown) => {
    logger.error({ err }, 'falha ao fundir as vagas duplicadas');
    return 1;
  });

await prisma.$disconnect();
process.exit(exitCode);
