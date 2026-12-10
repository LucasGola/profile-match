import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { profileSchema } from '../scoring/profile.js';
import type { ScoredJob } from '../scoring/scorer.js';

let container: StartedPostgreSqlContainer;
// Importados dinamicamente após DATABASE_URL apontar para o container.
let repo: typeof import('./job-repository.js');
let db: typeof import('./client.js');
let rescore: typeof import('../pipeline/rescore.js');

/**
 * Aplica as migrations versionadas (prisma/migrations) diretamente via pg.
 *
 * Executa o SQL que de fato versionamos — mais fiel que `prisma db push`
 * (que sincroniza a partir do schema, ignorando o histórico) — e sem
 * invocar o CLI do Prisma.
 */
async function applyMigrations(connectionUri: string): Promise<void> {
  const migrationsDir = join(process.cwd(), 'prisma', 'migrations');
  const migrations = readdirSync(migrationsDir)
    .filter((entry) => /^\d/.test(entry)) // pastas de migration (timestamp); ignora migration_lock.toml
    .sort();

  const client = new pg.Client({ connectionString: connectionUri });
  await client.connect();
  try {
    for (const migration of migrations) {
      const sql = readFileSync(join(migrationsDir, migration, 'migration.sql'), 'utf8');
      await client.query(sql);
    }
  } finally {
    await client.end();
  }
}

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start();
  const connectionUri = container.getConnectionUri();
  process.env['DATABASE_URL'] = connectionUri;

  await applyMigrations(connectionUri);

  repo = await import('./job-repository.js');
  db = await import('./client.js');
  rescore = await import('../pipeline/rescore.js');
});

afterAll(async () => {
  await db?.prisma.$disconnect();
  await container?.stop();
});

describe('persistência de vagas (integração)', () => {
  const sample: ScoredJob[] = [
    {
      title: 'Backend Dev',
      company: 'Acme',
      url: 'https://x.com/1',
      location: null,
      description: null,
      score: 87,
      scoreBreakdown: [{ criterion: 'stack', score: 1, weight: 5, contribution: 5, detail: '3/3' }],
    },
    {
      title: 'SRE',
      company: 'Acme',
      url: 'https://x.com/2',
      location: 'Remote',
      description: null,
      score: 40,
      scoreBreakdown: [],
    },
  ];

  it('insere vagas novas e, ao revê-las, atualiza lastSeenAt sem duplicar', async () => {
    const sourceId = await repo.upsertSource('remotive', 'Remotive');

    const first = await repo.saveJobs(sourceId, sample);
    expect(first).toEqual({ inserted: 2, updated: 0 });

    const afterFirst = await db.prisma.job.findFirstOrThrow({
      where: { url: 'https://x.com/1' },
    });
    // Score e breakdown são persistidos no insert.
    expect(afterFirst.score).toBe(87);
    expect(afterFirst.scoreBreakdown).toEqual(sample[0]?.scoreBreakdown);

    // Espaço para o timestamp avançar de forma perceptível (precisão de ms).
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 50);
    });

    // Segunda coleta idêntica: nada novo, tudo revisto.
    const second = await repo.saveJobs(sourceId, sample);
    expect(second).toEqual({ inserted: 0, updated: 2 });

    // Não duplicou.
    expect(await db.prisma.job.count()).toBe(2);

    const afterSecond = await db.prisma.job.findFirstOrThrow({
      where: { url: 'https://x.com/1' },
    });
    // firstSeenAt permanece; lastSeenAt avança.
    expect(afterSecond.firstSeenAt.getTime()).toBe(afterFirst.firstSeenAt.getTime());
    expect(afterSecond.lastSeenAt.getTime()).toBeGreaterThan(afterFirst.lastSeenAt.getTime());
  });

  it('upsertSource é idempotente (mesmo slug retorna o mesmo id)', async () => {
    const first = await repo.upsertSource('remotive', 'Remotive');
    const second = await repo.upsertSource('remotive', 'Remotive Renomeada');
    expect(second).toBe(first);

    const count = await db.prisma.source.count();
    expect(count).toBe(1);
  });

  it('recordSourceRun grava status e duração da última coleta', async () => {
    const sourceId = await repo.upsertSource('greenhouse', 'Greenhouse');

    await repo.recordSourceRun(sourceId, { status: 'success', durationMs: 1234 });

    const source = await db.prisma.source.findUniqueOrThrow({ where: { id: sourceId } });
    expect(source.lastRunStatus).toBe('success');
    expect(source.lastRunDurationMs).toBe(1234);
    expect(source.lastRunAt).not.toBeNull();
  });
});

describe('recordBoardResults / listGreenhouseBoards (integração)', () => {
  beforeAll(async () => {
    await db.prisma.greenhouseBoard.deleteMany();
  });

  it('cria o status do board e sobrescreve na coleta seguinte (um registro por token)', async () => {
    const first = new Date('2026-12-10T10:00:00.000Z');
    await repo.recordBoardResults(
      [{ boardToken: 'ifood', status: 'not_found', jobCount: null }],
      first,
    );

    const created = await db.prisma.greenhouseBoard.findUniqueOrThrow({
      where: { boardToken: 'ifood' },
    });
    expect(created).toMatchObject({ status: 'not_found', jobCount: null });
    expect(created.checkedAt).toEqual(first);

    const second = new Date('2026-12-11T10:00:00.000Z');
    await repo.recordBoardResults([{ boardToken: 'ifood', status: 'ok', jobCount: 7 }], second);

    expect(await db.prisma.greenhouseBoard.count({ where: { boardToken: 'ifood' } })).toBe(1);
    const updated = await db.prisma.greenhouseBoard.findUniqueOrThrow({
      where: { boardToken: 'ifood' },
    });
    expect(updated).toMatchObject({ status: 'ok', jobCount: 7 });
    expect(updated.checkedAt).toEqual(second);
  });

  it('grava vários boards de uma vez e lista ordenado por boardToken', async () => {
    await repo.recordBoardResults([
      { boardToken: 'vtex', status: 'ok', jobCount: 12 },
      { boardToken: 'nubank', status: 'error', jobCount: null },
      { boardToken: 'creditas', status: 'ok', jobCount: 0 },
    ]);

    const boards = await repo.listGreenhouseBoards();

    expect(boards.map((board) => board.boardToken)).toEqual([
      'creditas',
      'ifood',
      'nubank',
      'vtex',
    ]);
    expect(boards.find((board) => board.boardToken === 'creditas')).toMatchObject({
      status: 'ok',
      jobCount: 0,
    });
  });

  it('lista vazia não grava nada', async () => {
    const before = await db.prisma.greenhouseBoard.count();
    await repo.recordBoardResults([]);
    expect(await db.prisma.greenhouseBoard.count()).toBe(before);
  });
});

describe('findJobs / findJobById (integração)', () => {
  const scored = (over: Partial<ScoredJob> & Pick<ScoredJob, 'url' | 'score'>): ScoredJob => ({
    title: 'Job',
    company: 'Co',
    location: null,
    description: null,
    scoreBreakdown: [],
    ...over,
  });

  beforeAll(async () => {
    await db.prisma.job.deleteMany();
    const remotive = await repo.upsertSource('remotive', 'Remotive');
    const wwr = await repo.upsertSource('wwr', 'We Work Remotely');
    await repo.saveJobs(remotive, [
      scored({ url: 'https://j/1', score: 90, title: 'Senior Node' }),
      scored({ url: 'https://j/2', score: 20, title: 'Junior PHP' }),
    ]);
    await repo.saveJobs(wwr, [scored({ url: 'https://j/3', score: 50, title: 'Mid Go' })]);
  });

  it('ordena por score desc e pagina', async () => {
    const { data, total } = await repo.findJobs({}, { page: 1, pageSize: 2 });
    expect(total).toBe(3);
    expect(data.map((j) => j.score)).toEqual([90, 50]);
  });

  it('filtra por minScore', async () => {
    const { data } = await repo.findJobs({ minScore: 50 }, { page: 1, pageSize: 10 });
    expect(data).toHaveLength(2);
    expect(data.every((j) => (j.score ?? 0) >= 50)).toBe(true);
  });

  it('filtra por fonte (slug)', async () => {
    const { data, total } = await repo.findJobs({ source: 'wwr' }, { page: 1, pageSize: 10 });
    expect(total).toBe(1);
    expect(data[0]?.title).toBe('Mid Go');
  });

  it('findJobById retorna a vaga ou null', async () => {
    const { data } = await repo.findJobs({ source: 'wwr' }, { page: 1, pageSize: 1 });
    const id = data[0]?.id ?? '';
    expect((await repo.findJobById(id))?.id).toBe(id);
    expect(await repo.findJobById('inexistente')).toBeNull();
  });

  it('listSources retorna as fontes ordenadas por slug', async () => {
    const slugs = (await repo.listSources()).map((source) => source.slug);
    expect(slugs).toContain('remotive');
    expect(slugs).toContain('wwr');
    expect(slugs).toEqual([...slugs].sort());
  });
});

describe('findJobsToNotify / markNotified (integração)', () => {
  const scored = (url: string, score: number): ScoredJob => ({
    title: 'Job',
    company: 'Co',
    url,
    location: null,
    description: null,
    score,
    scoreBreakdown: [],
  });

  beforeAll(async () => {
    await db.prisma.job.deleteMany();
    const sourceId = await repo.upsertSource('remotive', 'Remotive');
    await repo.saveJobs(sourceId, [scored('https://n/1', 90), scored('https://n/2', 85)]);
    await repo.saveJobs(sourceId, [scored('https://n/3', 40)]);
  });

  it('seleciona só vagas acima do limiar e ainda não notificadas', async () => {
    const jobs = await repo.findJobsToNotify(80);
    expect(jobs.map((j) => j.score)).toEqual([90, 85]);
  });

  it('markNotified impede renotificar', async () => {
    const before = await repo.findJobsToNotify(80);
    await repo.markNotified(before.map((j) => j.id));

    const after = await repo.findJobsToNotify(80);
    expect(after).toHaveLength(0);
  });
});

describe('rescoreAllJobs (integração)', () => {
  beforeAll(async () => {
    await db.prisma.job.deleteMany();
    const sourceId = await repo.upsertSource('remotive', 'Remotive');
    await repo.saveJobs(sourceId, [
      {
        title: 'Senior Node Backend Engineer',
        company: 'Acme',
        url: 'https://rs/1',
        location: null,
        description: 'We use node and postgres.',
        score: 1, // score inicial "errado" de propósito
        scoreBreakdown: [],
      },
    ]);
  });

  it('re-pontua as vagas com o novo perfil', async () => {
    const profile = profileSchema.parse({ stack: ['node', 'postgres'], seniority: 'senior' });

    const count = await rescore.rescoreAllJobs(profile);
    expect(count).toBe(1);

    const job = await db.prisma.job.findFirstOrThrow({ where: { url: 'https://rs/1' } });
    expect(job.score).toBeGreaterThan(50); // recomputado, bem acima do 1 inicial
    expect(job.scoreBreakdown).not.toEqual([]); // breakdown preenchido
  });
});

describe('getStats (integração)', () => {
  const scored = (url: string, score: number): ScoredJob => ({
    title: 'Job',
    company: 'Co',
    url,
    location: null,
    description: null,
    score,
    scoreBreakdown: [],
  });

  beforeAll(async () => {
    await db.prisma.job.deleteMany();
    const remotive = await repo.upsertSource('remotive', 'Remotive');
    const wwr = await repo.upsertSource('wwr', 'We Work Remotely');
    await repo.saveJobs(remotive, [scored('https://st/1', 90), scored('https://st/2', 10)]);
    await repo.saveJobs(wwr, [scored('https://st/3', 55)]);
  });

  it('agrega total, por fonte e por faixa de score', async () => {
    const stats = await repo.getStats();

    expect(stats.total).toBe(3);

    const bySource = Object.fromEntries(stats.bySource.map((s) => [s.source, s.count]));
    expect(bySource['remotive']).toBe(2);
    expect(bySource['wwr']).toBe(1);

    const buckets = Object.fromEntries(stats.byScoreBucket.map((b) => [b.bucket, b.count]));
    expect(buckets['80-100']).toBe(1);
    expect(buckets['0-19']).toBe(1);
    expect(buckets['40-59']).toBe(1);

    expect(stats.byDay.length).toBeGreaterThan(0);
  });
});
