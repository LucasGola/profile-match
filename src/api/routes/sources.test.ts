import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/job-repository.js', () => ({
  findJobs: vi.fn(),
  findJobById: vi.fn(),
  listSources: vi.fn(),
  listGreenhouseBoards: vi.fn(),
}));

import { listGreenhouseBoards, listSources } from '../../db/job-repository.js';
import { buildApp } from '../server.js';

const mockListSources = vi.mocked(listSources);
const mockListGreenhouseBoards = vi.mocked(listGreenhouseBoards);
type SourceRow = Awaited<ReturnType<typeof listSources>>[number];
type BoardRow = Awaited<ReturnType<typeof listGreenhouseBoards>>[number];

const app = buildApp();

// Carrega os plugins (CORS, Swagger) fora do timer do primeiro teste: sob carga
// (CPU/memória disputadas) o cold start chegou a 4,3s dos 5s do testTimeout (#63).
beforeAll(async () => {
  await app.ready();
}, 30_000);

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /sources', () => {
  it('retorna a lista de fontes com status da última coleta', async () => {
    mockListSources.mockResolvedValue([
      { slug: 'remotive', name: 'Remotive', lastRunStatus: 'success' } as unknown as SourceRow,
    ]);

    const response = await app.inject({ method: 'GET', url: '/sources' });

    const body = response.json<unknown[]>();
    expect(response.statusCode).toBe(200);
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({ slug: 'remotive', lastRunStatus: 'success' });
    expect(mockListSources).toHaveBeenCalledOnce();
  });
});

describe('GET /sources/greenhouse/boards', () => {
  it('retorna só os 4 campos do contrato, com checkedAt em ISO', async () => {
    mockListGreenhouseBoards.mockResolvedValue([
      {
        boardToken: 'ifood',
        status: 'not_found',
        jobCount: null,
        checkedAt: new Date('2026-12-10T12:00:00.000Z'),
        extra: 'não deve vazar',
      },
      {
        boardToken: 'vtex',
        status: 'ok',
        jobCount: 12,
        checkedAt: new Date('2026-12-10T12:00:01.000Z'),
      },
    ] as unknown as BoardRow[]);

    const response = await app.inject({ method: 'GET', url: '/sources/greenhouse/boards' });

    expect(response.statusCode).toBe(200);
    expect(response.json<unknown[]>()).toEqual([
      {
        boardToken: 'ifood',
        status: 'not_found',
        jobCount: null,
        checkedAt: '2026-12-10T12:00:00.000Z',
      },
      { boardToken: 'vtex', status: 'ok', jobCount: 12, checkedAt: '2026-12-10T12:00:01.000Z' },
    ]);
    expect(mockListGreenhouseBoards).toHaveBeenCalledOnce();
  });

  it('retorna lista vazia quando nenhuma coleta registrou boards', async () => {
    mockListGreenhouseBoards.mockResolvedValue([]);

    const response = await app.inject({ method: 'GET', url: '/sources/greenhouse/boards' });

    expect(response.statusCode).toBe(200);
    expect(response.json<unknown[]>()).toEqual([]);
  });
});
