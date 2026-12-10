import type { Job } from 'bullmq';
import {
  recordBoardResults,
  recordSourceRun,
  saveJobs,
  upsertSource,
} from '../db/job-repository.js';
import { logger } from '../logger.js';
import { splitCountrySuffix } from '../pipeline/country.js';
import type { NormalizedJob } from '../pipeline/job.schema.js';
import { getNotifyMinScore, notifyNewJobs } from '../notify/notify.js';
import { createNotifier } from '../notify/notifier.js';
import { loadProfile } from '../scoring/profile.js';
import { scoreJob, type ScoredJob } from '../scoring/scorer.js';
import { getSourceBySlug } from '../sources/registry.js';
import type { CollectionJobData } from './queues.js';

// Notifier carregado uma vez ao subir o worker.
const notifier = createNotifier();

export interface CollectionResult {
  fetched: number;
  inserted: number;
  updated: number;
}

/**
 * Processa um job de coleta: resolve a fonte pelo slug e executa
 * fetch → normalização → persistência.
 *
 * Lançar aqui marca o job como falho no BullMQ (e dispara o retry, quando
 * configurado). Cada fonte é um job independente, então a falha de uma não
 * afeta as demais.
 */
export async function processCollectionJob(job: Job<CollectionJobData>): Promise<CollectionResult> {
  const { sourceSlug } = job.data;
  const source = getSourceBySlug(sourceSlug);
  if (!source) {
    throw new Error(`fonte desconhecida: ${sourceSlug}`);
  }

  const log = logger.child({ source: source.slug, jobId: job.id });

  const sourceId = await upsertSource(source.slug, source.name);
  const startedAt = Date.now();

  // Relê o perfil a cada coleta: mudanças (ex.: pela UI) valem sem reiniciar.
  const profile = loadProfile();

  try {
    let jobs: NormalizedJob[];
    if (source.fetchReport) {
      const report = await source.fetchReport();
      jobs = report.jobs;
      // Antes do saveJobs: uma falha ao salvar as vagas não perde o status dos boards.
      // Falha ao registrar os boards também não pode derrubar a coleta.
      try {
        await recordBoardResults(report.boards);
      } catch (err) {
        log.error({ err }, 'falha ao registrar o status dos boards');
      }
    } else {
      jobs = await source.fetch();
    }
    // País no fim do título vira localização antes de pontuar e de calcular o hash
    // (uma só vez, para qualquer fonte): "Engineer (Brazil)" e "Engineer (Mexico)"
    // são a mesma vaga.
    const scored: ScoredJob[] = jobs.map((rawJob) => {
      const job = splitCountrySuffix(rawJob);
      const { score, breakdown } = scoreJob(job, profile);
      return { ...job, score, scoreBreakdown: breakdown };
    });
    const { inserted, updated } = await saveJobs(sourceId, scored);

    await recordSourceRun(sourceId, { status: 'success', durationMs: Date.now() - startedAt });

    // Notificação não deve afetar o resultado da coleta.
    try {
      await notifyNewJobs(notifier, getNotifyMinScore());
    } catch (err) {
      log.error({ err }, 'falha na notificação');
    }

    log.info({ fetched: jobs.length, inserted, updated }, 'coleta concluída');
    return { fetched: jobs.length, inserted, updated };
  } catch (err) {
    await recordSourceRun(sourceId, { status: 'error', durationMs: Date.now() - startedAt });
    throw err;
  }
}
