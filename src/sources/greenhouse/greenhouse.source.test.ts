import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GreenhouseCompany } from './companies.js';
import { GreenhouseSource } from './greenhouse.source.js';

const company: GreenhouseCompany = { name: 'VTEX', boardToken: 'vtex' };

describe('GreenhouseSource.normalize', () => {
  const source = new GreenhouseSource();

  it('mapeia os campos da vaga usando company_name e location.name', () => {
    const [job] = source.normalize(
      [
        {
          title: 'Senior Backend Engineer',
          absolute_url: 'https://job-boards.greenhouse.io/vtex/jobs/1',
          company_name: 'VTEX',
          location: { name: 'São Paulo' },
        },
      ],
      company,
    );

    expect(job).toEqual({
      title: 'Senior Backend Engineer',
      company: 'VTEX',
      url: 'https://job-boards.greenhouse.io/vtex/jobs/1',
      location: 'São Paulo',
      description: null,
    });
  });

  it('usa o nome do config quando company_name está ausente', () => {
    const [job] = source.normalize(
      [{ title: 'Dev', absolute_url: 'https://job-boards.greenhouse.io/vtex/jobs/2' }],
      company,
    );
    expect(job?.company).toBe('VTEX');
    expect(job?.location).toBeNull();
  });

  it('descarta vaga sem url', () => {
    const jobs = source.normalize([{ title: 'Sem URL', company_name: 'VTEX' }], company);
    expect(jobs).toHaveLength(0);
  });
});

describe('GreenhouseSource.fetch (isolamento por board)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('um board que falha (404) não impede os demais', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : '';
      if (url.includes('/ok/')) {
        const payload = {
          jobs: [
            {
              title: 'Dev',
              absolute_url: 'https://job-boards.greenhouse.io/ok/jobs/1',
              company_name: 'OK Corp',
            },
          ],
        };
        return Promise.resolve(new Response(JSON.stringify(payload), { status: 200 }));
      }
      return Promise.resolve(new Response('not found', { status: 404 }));
    });

    const source = new GreenhouseSource({
      companies: [
        { name: 'Falha', boardToken: 'falha' },
        { name: 'OK Corp', boardToken: 'ok' },
      ],
    });

    const jobs = await source.fetch();

    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.company).toBe('OK Corp');
  });
});

describe('GreenhouseSource.fetch (lista de empresas)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockBoards() {
    return vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : '';
      const token = /boards\/([^/]+)\/jobs/.exec(url)?.[1] ?? 'x';
      const payload = {
        jobs: [{ title: 'Dev', absolute_url: `https://job-boards.greenhouse.io/${token}/jobs/1` }],
      };
      return Promise.resolve(new Response(JSON.stringify(payload), { status: 200 }));
    });
  }

  it('lê a lista do getter a cada fetch (mudança vale na coleta seguinte)', async () => {
    const fetchMock = mockBoards();
    let companies: GreenhouseCompany[] = [{ name: 'A', boardToken: 'a' }];
    const source = new GreenhouseSource({ companies: () => companies });

    expect(await source.fetch()).toHaveLength(1);

    companies = [
      { name: 'B', boardToken: 'b' },
      { name: 'C', boardToken: 'c' },
    ];
    const jobs = await source.fetch();

    expect(jobs.map((job) => job.company)).toEqual(['B', 'C']);
    const urls = fetchMock.mock.calls.map(([input]) => (typeof input === 'string' ? input : ''));
    expect(urls.filter((url) => url.includes('/boards/a/'))).toHaveLength(1);
    expect(urls.filter((url) => url.includes('/boards/b/'))).toHaveLength(1);
  });

  it('lista vazia retorna [] sem chamar a API', async () => {
    const fetchMock = mockBoards();
    const source = new GreenhouseSource({ companies: [] });

    expect(await source.fetch()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sem injeção, usa as empresas do perfil (PROFILE_PATH)', async () => {
    const original = process.env['PROFILE_PATH'];
    process.env['PROFILE_PATH'] = 'profile.example.json';
    const fetchMock = mockBoards();
    try {
      await new GreenhouseSource().fetch();
    } finally {
      if (original === undefined) delete process.env['PROFILE_PATH'];
      else process.env['PROFILE_PATH'] = original;
    }
    expect(fetchMock).toHaveBeenCalledTimes(10);
  });
});
