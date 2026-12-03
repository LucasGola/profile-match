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
