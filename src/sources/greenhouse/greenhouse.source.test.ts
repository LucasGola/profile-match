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

  it('decodifica o content (entidades escapadas uma vez) para HTML normal na descrição', () => {
    const [job] = source.normalize(
      [
        {
          title: 'Dev',
          absolute_url: 'https://job-boards.greenhouse.io/vtex/jobs/3',
          content: '&lt;p&gt;R&amp;amp;D com Node.js&lt;/p&gt;',
        },
      ],
      company,
    );
    expect(job?.description).toBe('<p>R&amp;D com Node.js</p>');
  });

  it('content vazio ou só com espaços vira description null', () => {
    const jobs = source.normalize(
      ['', '   \n '].map((content, i) => ({
        title: 'Dev',
        absolute_url: `https://job-boards.greenhouse.io/vtex/jobs/${String(10 + i)}`,
        content,
      })),
      company,
    );
    expect(jobs.map((job) => job.description)).toEqual([null, null]);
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

describe('GreenhouseSource.fetchReport (status por board)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const validJob = (token: string, n: number) => ({
    title: 'Dev',
    absolute_url: `https://job-boards.greenhouse.io/${token}/jobs/${String(n)}`,
  });

  function mockResponses(byToken: Record<string, () => Promise<Response>>) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : '';
      const token = /boards\/([^/]+)\/jobs/.exec(url)?.[1] ?? '';
      const respond = byToken[token];
      return respond ? respond() : Promise.resolve(new Response('?', { status: 500 }));
    });
  }

  const json = (payload: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(payload), { status }));

  it('200 com N vagas: ok e jobCount igual à contagem bruta (mesmo com vagas inválidas)', async () => {
    mockResponses({
      acme: () => json({ jobs: [validJob('acme', 1), validJob('acme', 2), { title: 'Sem URL' }] }),
    });
    const source = new GreenhouseSource({ companies: [{ name: 'Acme', boardToken: 'acme' }] });

    const { jobs, boards } = await source.fetchReport();

    expect(jobs).toHaveLength(2);
    expect(boards).toEqual([{ boardToken: 'acme', status: 'ok', jobCount: 3 }]);
  });

  it('200 com 0 vagas: ok e jobCount 0', async () => {
    mockResponses({ nubank: () => json({ jobs: [] }) });
    const source = new GreenhouseSource({ companies: [{ name: 'Nubank', boardToken: 'nubank' }] });

    const { jobs, boards } = await source.fetchReport();

    expect(jobs).toEqual([]);
    expect(boards).toEqual([{ boardToken: 'nubank', status: 'ok', jobCount: 0 }]);
  });

  it('404: not_found com jobCount null', async () => {
    mockResponses({ ifood: () => Promise.resolve(new Response('not found', { status: 404 })) });
    const source = new GreenhouseSource({ companies: [{ name: 'iFood', boardToken: 'ifood' }] });

    const { jobs, boards } = await source.fetchReport();

    expect(jobs).toEqual([]);
    expect(boards).toEqual([{ boardToken: 'ifood', status: 'not_found', jobCount: null }]);
  });

  it('500: error com jobCount null', async () => {
    mockResponses({ acme: () => Promise.resolve(new Response('boom', { status: 500 })) });
    const source = new GreenhouseSource({ companies: [{ name: 'Acme', boardToken: 'acme' }] });

    const { boards } = await source.fetchReport();

    expect(boards).toEqual([{ boardToken: 'acme', status: 'error', jobCount: null }]);
  });

  it('timeout ou erro de rede: error', async () => {
    mockResponses({
      lento: () => Promise.reject(new DOMException('timeout', 'TimeoutError')),
      rede: () => Promise.reject(new TypeError('fetch failed')),
    });
    const source = new GreenhouseSource({
      companies: [
        { name: 'Lento', boardToken: 'lento' },
        { name: 'Rede', boardToken: 'rede' },
      ],
    });

    const { boards } = await source.fetchReport();

    expect(boards).toEqual([
      { boardToken: 'lento', status: 'error', jobCount: null },
      { boardToken: 'rede', status: 'error', jobCount: null },
    ]);
  });

  it('JSON inválido: error', async () => {
    mockResponses({ acme: () => Promise.resolve(new Response('<html>', { status: 200 })) });
    const source = new GreenhouseSource({ companies: [{ name: 'Acme', boardToken: 'acme' }] });

    const { boards } = await source.fetchReport();

    expect(boards).toEqual([{ boardToken: 'acme', status: 'error', jobCount: null }]);
  });

  it('boards mistos na mesma coleta: cada um com o seu status, vagas só dos ok', async () => {
    mockResponses({
      a: () => json({ jobs: [validJob('a', 1), validJob('a', 2)] }),
      b: () => Promise.resolve(new Response('', { status: 404 })),
      c: () => Promise.resolve(new Response('', { status: 503 })),
      d: () => json({ jobs: [] }),
    });
    const source = new GreenhouseSource({
      companies: ['a', 'b', 'c', 'd'].map((token) => ({ name: token, boardToken: token })),
    });

    const { jobs, boards } = await source.fetchReport();

    expect(jobs).toHaveLength(2);
    expect(boards).toEqual([
      { boardToken: 'a', status: 'ok', jobCount: 2 },
      { boardToken: 'b', status: 'not_found', jobCount: null },
      { boardToken: 'c', status: 'error', jobCount: null },
      { boardToken: 'd', status: 'ok', jobCount: 0 },
    ]);
  });

  it('lista vazia: { jobs: [], boards: [] } sem chamar a API', async () => {
    const fetchMock = mockResponses({});
    const source = new GreenhouseSource({ companies: [] });

    expect(await source.fetchReport()).toEqual({ jobs: [], boards: [] });
    expect(fetchMock).not.toHaveBeenCalled();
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

  it('pede o corpo das vagas com content=true', async () => {
    const fetchMock = mockBoards();
    const source = new GreenhouseSource({ companies: [{ name: 'A', boardToken: 'a' }] });

    await source.fetch();

    const urls = fetchMock.mock.calls.map(([input]) => (typeof input === 'string' ? input : ''));
    expect(urls).toEqual(['https://boards-api.greenhouse.io/v1/boards/a/jobs?content=true']);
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
