import { describe, expect, it } from 'vitest';
import type { NormalizedJob } from '../pipeline/job.schema.js';
import { profileSchema } from './profile.js';
import { detectRemote, detectSeniority, matchTerms, scoreJob } from './scorer.js';

const makeProfile = (overrides: Record<string, unknown>) => profileSchema.parse(overrides);

describe('matchTerms', () => {
  it('casa termos com variação (node↔node.js, postgres↔postgresql)', () => {
    const text = 'Senior Node.js engineer with PostgreSQL and TypeScript';
    expect(matchTerms(['node', 'postgres', 'typescript'], text).sort()).toEqual([
      'node',
      'postgres',
      'typescript',
    ]);
  });

  it('não casa termos ausentes', () => {
    expect(matchTerms(['python', 'rust'], 'Node.js backend role')).toEqual([]);
  });

  it('respeita o threshold fuzzy (typo tolerado só com folga)', () => {
    expect(matchTerms(['kubernetz'], 'we use kubernetes', 0.3)).toEqual(['kubernetz']);
    expect(matchTerms(['kubernetz'], 'we use kubernetes', 0)).toEqual([]);
  });
});

describe('detectSeniority', () => {
  it.each([
    ['Senior Backend Engineer', 'senior'],
    ['Staff Software Engineer', 'senior'],
    ['Junior Developer', 'junior'],
    ['Desenvolvedor Pleno', 'mid'],
    ['Software Engineer', null],
  ] as const)('detecta "%s" como %s', (title, expected) => {
    expect(detectSeniority(title)).toBe(expected);
  });

  it('aceita termos de senioridade customizados', () => {
    const terms = { senior: ['especialista'], mid: [], junior: [] };
    expect(detectSeniority('Engenheiro Especialista', terms)).toBe('senior');
    expect(detectSeniority('Engenheiro Especialista')).toBeNull();
  });
});

describe('detectRemote', () => {
  it('detecta vaga remota', () => {
    expect(detectRemote('Backend Engineer — Remote, Anywhere')).toBe(true);
  });
  it('não marca remoto quando não indicado', () => {
    expect(detectRemote('Backend Engineer, São Paulo office')).toBe(false);
  });
  it('não conta vaga híbrida como remota', () => {
    expect(detectRemote('Belo Horizonte, MG (híbrido)')).toBe(false);
    expect(detectRemote('Backend Engineer — Hybrid')).toBe(false);
  });
  it('conta como remota quando remoto é mencionado, mesmo com híbrido', () => {
    expect(detectRemote('Backend Engineer — Remote')).toBe(true);
    expect(detectRemote('Remote or hybrid')).toBe(true);
  });
  it('aceita termos de remoto customizados', () => {
    expect(detectRemote('Vaga em teletrabalho', ['teletrabalho'])).toBe(true);
    expect(detectRemote('Vaga em teletrabalho')).toBe(false);
  });
});

describe('scoreJob', () => {
  const profile = makeProfile({
    stack: ['node', 'postgres', 'typescript'],
    seniority: 'senior',
    keywords: ['backend'],
    remote: true,
  });

  const strongJob: NormalizedJob = {
    title: 'Senior Node.js Backend Engineer (Remote)',
    company: 'Acme',
    url: 'https://x.com/1',
    location: 'Anywhere in the World',
    description: 'We use PostgreSQL and TypeScript.',
  };

  it('pontua alto uma vaga muito aderente', () => {
    const { score, breakdown } = scoreJob(strongJob, profile);
    expect(score).toBeGreaterThan(80);
    expect(breakdown.find((b) => b.criterion === 'stack')?.score).toBe(1);
  });

  it('pontua baixo uma vaga não aderente', () => {
    const weakJob: NormalizedJob = {
      title: 'Junior Marketing Assistant',
      company: 'Acme',
      url: 'https://x.com/2',
      location: 'São Paulo',
      description: 'Sales and marketing role.',
    };
    expect(scoreJob(weakJob, profile).score).toBeLessThan(30);
  });

  it('score fica em 0..100 e contribuição = score × peso', () => {
    const { score, breakdown } = scoreJob(strongJob, profile);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
    for (const item of breakdown) {
      expect(item.contribution).toBeCloseTo(item.score * item.weight);
    }
  });

  it('critério não aplicável (perfil sem keywords) fica fora do breakdown', () => {
    const { breakdown } = scoreJob(strongJob, { ...profile, keywords: [] });
    expect(breakdown.some((b) => b.criterion === 'keywords')).toBe(false);
  });

  it('remote null (aceita os dois) tira o critério do breakdown e do score', () => {
    const job: NormalizedJob = {
      title: 'Node Engineer',
      company: 'Acme',
      url: 'https://x.com/4',
      location: 'São Paulo office',
      description: 'We use node.',
    };
    const { score, breakdown } = scoreJob(job, makeProfile({ stack: ['node'], remote: null }));
    expect(breakdown.some((b) => b.criterion === 'remote')).toBe(false);
    expect(breakdown.map((b) => b.criterion)).toEqual(['stack']);
    // Só a stack conta (casa por inteiro), então a vaga presencial não perde pontos.
    expect(score).toBe(100);
  });

  it('pesos configuráveis alteram o score', () => {
    // Stack casa; remoto diverge (perfil quer remoto, vaga é presencial).
    const job: NormalizedJob = {
      title: 'Node Engineer',
      company: 'Acme',
      url: 'https://x.com/3',
      location: 'São Paulo office',
      description: 'We use node.',
    };
    const base = makeProfile({ stack: ['node'] }); // remote default = true
    const stackHeavy = makeProfile({ stack: ['node'], weights: { stack: 10, remote: 0 } });

    // Zerando o peso de remoto (que diverge), só a stack (que casa) conta.
    expect(scoreJob(job, stackHeavy).score).toBeGreaterThan(scoreJob(job, base).score);
  });
});

describe('scoreJob: termos a evitar', () => {
  const baseProfile = {
    stack: ['node'],
    seniority: null,
    keywords: [],
    remote: null,
  };
  const makeJob = (title: string, description: string | null): NormalizedJob => ({
    title,
    company: 'Acme',
    url: 'https://x.com/avoid',
    location: null,
    description,
  });

  it('lista vazia é no-op: mesmo score e breakdown de hoje', () => {
    const job = makeJob('Node Engineer', 'PHP e SAP');
    const semAvoid = scoreJob(job, makeProfile(baseProfile));
    const comListaVazia = scoreJob(job, makeProfile({ ...baseProfile, avoid: [] }));
    expect(comListaVazia).toEqual(semAvoid);
    expect(semAvoid.score).toBe(100);
    expect(semAvoid.breakdown.map((b) => b.criterion)).toEqual(['stack']);
  });

  it('sem acertos não adiciona o item avoid', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Node Engineer', 'Só node'),
      makeProfile({ ...baseProfile, avoid: ['php'] }),
    );
    expect(score).toBe(100);
    expect(breakdown.some((b) => b.criterion === 'avoid')).toBe(false);
  });

  it('acerto na descrição corta o score e adiciona UM item avoid com peso 0', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Node Engineer', 'Legado em PHP'),
      makeProfile({ ...baseProfile, avoid: ['PHP'] }),
    );
    // base 100 → 80 (descrição, fator 0.8)
    expect(score).toBe(80);
    expect(breakdown.filter((b) => b.criterion === 'avoid')).toEqual([
      {
        criterion: 'avoid',
        score: 0.8,
        weight: 0,
        contribution: 0,
        detail: 'php (descrição)',
        base: 100,
        hits: [{ term: 'php', where: 'description', points: 20 }],
      },
    ]);
    // o item vem por último, depois dos critérios ponderados
    expect(breakdown.at(-1)?.criterion).toBe('avoid');
  });

  it('acerto no título corta pela metade; detalhe lista título antes de descrição', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Node Engineer PHP', 'Também SAP'),
      makeProfile({ ...baseProfile, avoid: ['sap', 'php'] }),
    );
    // 100 → 50 (php, título) → 40 (sap, descrição)
    expect(score).toBe(40);
    expect(breakdown.find((b) => b.criterion === 'avoid')).toMatchObject({
      score: 0.4,
      detail: 'php (título), sap (descrição)',
      base: 100,
      hits: [
        { term: 'php', where: 'title', points: 50 },
        { term: 'sap', where: 'description', points: 10 },
      ],
    });
  });

  it('termo no título e na descrição conta uma vez só, como título', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Node PHP', 'PHP, PHP e mais PHP'),
      makeProfile({ ...baseProfile, avoid: ['php', 'PHP'] }),
    );
    expect(score).toBe(50);
    expect(breakdown.find((b) => b.criterion === 'avoid')).toMatchObject({
      hits: [{ term: 'php', where: 'title', points: 50 }],
    });
  });

  it('o termo é casado só no título e na descrição, não na localização', () => {
    const job: NormalizedJob = { ...makeJob('Node Engineer', null), location: 'PHP City' };
    const { score, breakdown } = scoreJob(job, makeProfile({ ...baseProfile, avoid: ['php'] }));
    expect(score).toBe(100);
    expect(breakdown.some((b) => b.criterion === 'avoid')).toBe(false);
  });

  it('o item avoid não altera a soma dos pesos nem das contribuições', () => {
    const profile = makeProfile({ ...baseProfile, avoid: ['php'] });
    const { breakdown } = scoreJob(makeJob('Node PHP', null), profile);
    const weighted = breakdown.filter((b) => b.criterion !== 'avoid');
    expect(breakdown.reduce((acc, b) => acc + b.weight, 0)).toBe(
      weighted.reduce((acc, b) => acc + b.weight, 0),
    );
    expect(breakdown.reduce((acc, b) => acc + b.contribution, 0)).toBe(
      weighted.reduce((acc, b) => acc + b.contribution, 0),
    );
  });

  it('base 0 com acerto: score 0, pontos 0 e score do item = 1', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Marketing PHP', null),
      makeProfile({ ...baseProfile, avoid: ['php'] }),
    );
    expect(score).toBe(0);
    expect(breakdown.find((b) => b.criterion === 'avoid')).toMatchObject({
      score: 1,
      base: 0,
      hits: [{ term: 'php', where: 'title', points: 0 }],
    });
  });

  it('perfil sem critérios ponderados (peso total 0): base 0, sem erro', () => {
    const profile = makeProfile({
      stack: [],
      keywords: [],
      seniority: null,
      remote: null,
      avoid: ['php'],
    });
    const { score, breakdown } = scoreJob(makeJob('Dev PHP', null), profile);
    expect(score).toBe(0);
    expect(breakdown).toHaveLength(1);
  });

  it('o breakdown continua serializável como JSON (vai para a coluna Json)', () => {
    const { breakdown } = scoreJob(
      makeJob('Node PHP', null),
      makeProfile({ ...baseProfile, avoid: ['php'] }),
    );
    expect(JSON.parse(JSON.stringify(breakdown))).toEqual(breakdown);
  });
});
