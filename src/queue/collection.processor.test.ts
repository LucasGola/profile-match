import type { Job } from 'bullmq';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NormalizedJob } from '../pipeline/job.schema.js';
import type { BoardResult, JobSource } from '../sources/job-source.js';
import type { CollectionJobData } from './queues.js';

vi.mock('../db/job-repository.js', () => ({
  upsertSource: vi.fn(),
  saveJobs: vi.fn(),
  recordSourceRun: vi.fn(),
  recordBoardResults: vi.fn(),
}));
vi.mock('../sources/registry.js', () => ({
  getSourceBySlug: vi.fn(),
}));
vi.mock('../scoring/profile.js', () => ({
  loadProfile: vi.fn(() => ({ stack: [], seniority: null, keywords: [], remote: true })),
}));
vi.mock('../scoring/scorer.js', () => ({
  scoreJob: vi.fn(() => ({ score: 42, breakdown: [] })),
}));
vi.mock('../notify/notifier.js', () => ({
  createNotifier: vi.fn(() => ({ send: vi.fn() })),
}));
vi.mock('../notify/notify.js', () => ({
  notifyNewJobs: vi.fn(),
  getNotifyMinScore: vi.fn(() => 80),
}));

import {
  recordBoardResults,
  recordSourceRun,
  saveJobs,
  upsertSource,
} from '../db/job-repository.js';
import { notifyNewJobs } from '../notify/notify.js';
import { getSourceBySlug } from '../sources/registry.js';
import { processCollectionJob } from './collection.processor.js';

const mockUpsertSource = vi.mocked(upsertSource);
const mockSaveJobs = vi.mocked(saveJobs);
const mockRecordSourceRun = vi.mocked(recordSourceRun);
const mockRecordBoardResults = vi.mocked(recordBoardResults);
const mockGetSourceBySlug = vi.mocked(getSourceBySlug);
const mockNotifyNewJobs = vi.mocked(notifyNewJobs);

function makeJob(sourceSlug: string): Job<CollectionJobData> {
  return { id: '1', data: { sourceSlug } } as unknown as Job<CollectionJobData>;
}

const sampleJobs: NormalizedJob[] = [
  { title: 'Dev', company: 'Acme', url: 'https://x.com/1', location: null, description: null },
  { title: 'SRE', company: 'Acme', url: 'https://x.com/2', location: null, description: null },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe('processCollectionJob', () => {
  it('resolve a fonte, coleta e persiste, retornando as contagens', async () => {
    const fetchMock = vi.fn<() => Promise<NormalizedJob[]>>().mockResolvedValue(sampleJobs);
    const fakeSource: JobSource = { slug: 'remotive', name: 'Remotive', fetch: fetchMock };
    mockGetSourceBySlug.mockReturnValue(fakeSource);
    mockUpsertSource.mockResolvedValue('source-id');
    mockSaveJobs.mockResolvedValue({ inserted: 2, updated: 0 });

    const result = await processCollectionJob(makeJob('remotive'));

    expect(result).toEqual({ fetched: 2, inserted: 2, updated: 0 });
    expect(mockUpsertSource).toHaveBeenCalledWith('remotive', 'Remotive');
    expect(fetchMock).toHaveBeenCalledOnce();

    // saveJobs recebe as vagas já pontuadas (score do mock do scorer).
    const [savedSourceId, savedJobs] = mockSaveJobs.mock.calls[0] ?? [];
    expect(savedSourceId).toBe('source-id');
    expect(savedJobs).toHaveLength(2);
    expect(savedJobs?.every((job) => job.score === 42)).toBe(true);

    expect(mockRecordSourceRun).toHaveBeenCalledWith('source-id', {
      status: 'success',
      durationMs: expect.any(Number) as number,
    });
    expect(mockNotifyNewJobs).toHaveBeenCalledOnce();
  });

  it('tira o país do fim do título e o grava como localização antes de pontuar e salvar', async () => {
    const jobs: NormalizedJob[] = [
      {
        title: 'Senior Software Engineer (Mexico)',
        company: 'Sezzle',
        url: 'https://x.com/1',
        location: 'Anywhere in the World',
        description: null,
      },
      {
        title: 'Backend Engineer (Ruby)',
        company: 'GitLab',
        url: 'https://x.com/2',
        location: null,
        description: null,
      },
    ];
    const fetchMock = vi.fn<() => Promise<NormalizedJob[]>>().mockResolvedValue(jobs);
    mockGetSourceBySlug.mockReturnValue({ slug: 'wwr', name: 'WWR', fetch: fetchMock });
    mockUpsertSource.mockResolvedValue('source-id');
    mockSaveJobs.mockResolvedValue({ inserted: 2, updated: 0 });

    await processCollectionJob(makeJob('wwr'));

    const [, savedJobs] = mockSaveJobs.mock.calls[0] ?? [];
    expect(savedJobs?.[0]).toMatchObject({ title: 'Senior Software Engineer', location: 'Mexico' });
    expect(savedJobs?.[1]).toMatchObject({ title: 'Backend Engineer (Ruby)', location: null });
  });

  it('registra a falha (status error) e propaga o erro quando a coleta falha', async () => {
    const fetchMock = vi
      .fn<() => Promise<NormalizedJob[]>>()
      .mockRejectedValue(new Error('fonte fora do ar'));
    const fakeSource: JobSource = { slug: 'remotive', name: 'Remotive', fetch: fetchMock };
    mockGetSourceBySlug.mockReturnValue(fakeSource);
    mockUpsertSource.mockResolvedValue('source-id');

    await expect(processCollectionJob(makeJob('remotive'))).rejects.toThrow('fonte fora do ar');

    expect(mockSaveJobs).not.toHaveBeenCalled();
    expect(mockRecordSourceRun).toHaveBeenCalledWith('source-id', {
      status: 'error',
      durationMs: expect.any(Number) as number,
    });
  });

  describe('fonte com fetchReport (status dos boards)', () => {
    const boards: BoardResult[] = [
      { boardToken: 'vtex', status: 'ok', jobCount: 12 },
      { boardToken: 'ifood', status: 'not_found', jobCount: null },
    ];

    function makeReportSource() {
      const fetchMock = vi.fn<() => Promise<NormalizedJob[]>>();
      const fetchReportMock = vi
        .fn<() => Promise<{ jobs: NormalizedJob[]; boards: BoardResult[] }>>()
        .mockResolvedValue({ jobs: sampleJobs, boards });
      const source: JobSource = {
        slug: 'greenhouse',
        name: 'Greenhouse',
        fetch: fetchMock,
        fetchReport: fetchReportMock,
      };
      mockGetSourceBySlug.mockReturnValue(source);
      mockUpsertSource.mockResolvedValue('source-id');
      mockSaveJobs.mockResolvedValue({ inserted: 2, updated: 0 });
      return { fetchMock, fetchReportMock };
    }

    it('usa fetchReport (não fetch) e registra o resultado dos boards', async () => {
      const { fetchMock, fetchReportMock } = makeReportSource();

      const result = await processCollectionJob(makeJob('greenhouse'));

      expect(result).toEqual({ fetched: 2, inserted: 2, updated: 0 });
      expect(fetchReportMock).toHaveBeenCalledOnce();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(mockRecordBoardResults).toHaveBeenCalledWith(boards);
    });

    it('registra os boards mesmo quando saveJobs lança', async () => {
      makeReportSource();
      mockSaveJobs.mockRejectedValue(new Error('banco fora do ar'));

      await expect(processCollectionJob(makeJob('greenhouse'))).rejects.toThrow('banco fora do ar');

      expect(mockRecordBoardResults).toHaveBeenCalledWith(boards);
      expect(mockRecordSourceRun).toHaveBeenCalledWith('source-id', {
        status: 'error',
        durationMs: expect.any(Number) as number,
      });
    });

    it('falha ao registrar os boards não derruba a coleta', async () => {
      makeReportSource();
      mockRecordBoardResults.mockRejectedValue(new Error('falha no upsert'));

      const result = await processCollectionJob(makeJob('greenhouse'));

      expect(result).toEqual({ fetched: 2, inserted: 2, updated: 0 });
      expect(mockSaveJobs).toHaveBeenCalledOnce();
      expect(mockRecordSourceRun).toHaveBeenCalledWith('source-id', {
        status: 'success',
        durationMs: expect.any(Number) as number,
      });
    });

    it('fonte sem fetchReport não registra boards', async () => {
      const fetchMock = vi.fn<() => Promise<NormalizedJob[]>>().mockResolvedValue(sampleJobs);
      mockGetSourceBySlug.mockReturnValue({ slug: 'wwr', name: 'WWR', fetch: fetchMock });
      mockUpsertSource.mockResolvedValue('source-id');
      mockSaveJobs.mockResolvedValue({ inserted: 2, updated: 0 });

      await processCollectionJob(makeJob('wwr'));

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(mockRecordBoardResults).not.toHaveBeenCalled();
    });
  });

  it('lança para fonte desconhecida (sem tocar no banco)', async () => {
    mockGetSourceBySlug.mockReturnValue(undefined);

    await expect(processCollectionJob(makeJob('inexistente'))).rejects.toThrow(
      'fonte desconhecida: inexistente',
    );
    expect(mockUpsertSource).not.toHaveBeenCalled();
    expect(mockSaveJobs).not.toHaveBeenCalled();
    expect(mockRecordSourceRun).not.toHaveBeenCalled();
  });
});
