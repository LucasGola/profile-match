import { describe, expect, it } from 'vitest';
import type { NormalizedJob } from '../pipeline/job.schema.js';
import { findAvoidHits } from './avoid.js';
import { profileSchema } from './profile.js';
import { detectRemote, detectSeniority, matchTerms, scoreJob } from './scorer.js';

const makeProfile = (overrides: Record<string, unknown>) => profileSchema.parse(overrides);

describe('matchTerms', () => {
  it('casa termos como palavra inteira (node↔Node.js, typescript↔TypeScript)', () => {
    const text = 'Senior Node.js engineer with PostgreSQL and TypeScript';
    expect(matchTerms(['node', 'postgresql', 'typescript'], text).sort()).toEqual([
      'node',
      'postgresql',
      'typescript',
    ]);
  });

  it('não casa termos ausentes', () => {
    expect(matchTerms(['python', 'rust'], 'Node.js backend role')).toEqual([]);
  });

  it('não casa por pedaço de palavra (issue #93): "ts" não casa "tests", "js" não casa "json"', () => {
    expect(matchTerms(['ts'], 'We write unit tests and talk to clients')).toEqual([]);
    expect(matchTerms(['js'], 'Parse json and yaml')).toEqual([]);
    expect(matchTerms(['ts', 'js'], 'Strong TS and JS skills')).toEqual(['ts', 'js']);
  });

  it('"node" não casa "model" nem "understanding", mas casa "Node.js" e "node"', () => {
    expect(matchTerms(['node'], 'Train the model and improve understanding')).toEqual([]);
    expect(matchTerms(['node'], 'Backend em Node.js')).toEqual(['node']);
    expect(matchTerms(['node'], 'We run node in production')).toEqual(['node']);
  });

  it('"api" não casa "rapid", "back" não casa "feedback", "developer" não casa "development"', () => {
    expect(matchTerms(['api'], 'rapid growth')).toEqual([]);
    expect(matchTerms(['back'], 'we love feedback')).toEqual([]);
    expect(matchTerms(['developer'], 'software development team')).toEqual([]);
  });

  it('hífen, espaço e nada são intercambiáveis dentro do termo ("back-end" = "backend" = "back end")', () => {
    for (const text of ['Back-end Engineer', 'Backend Engineer', 'Back end Engineer']) {
      expect(matchTerms(['back-end'], text)).toEqual(['back-end']);
    }
    // A flexão vale dentro do termo escrito: "backend" (sem separador) não vira "back-end".
    expect(matchTerms(['backend'], 'Back-end Engineer')).toEqual([]);
    expect(matchTerms(['front end'], 'Frontend Engineer')).toEqual(['front end']);
    expect(matchTerms(['back-end'], 'background check')).toEqual([]);
  });

  it('aceita plural simples no fim do termo ("api" casa "APIs", "pipeline" casa "pipelines")', () => {
    expect(matchTerms(['api'], 'Design REST APIs')).toEqual(['api']);
    expect(matchTerms(['pipeline'], 'build data pipelines')).toEqual(['pipeline']);
    expect(matchTerms(['class'], 'two classes')).toEqual(['class']);
  });

  it('sem fuzzy: typo não casa ("kubernetz")', () => {
    expect(matchTerms(['kubernetz'], 'we use kubernetes')).toEqual([]);
  });

  it('"postgres" e "postgresql" casam um pelo outro quando só um está na lista (issue #103)', () => {
    expect(matchTerms(['postgres'], 'we use PostgreSQL')).toEqual(['postgres']);
    expect(matchTerms(['postgresql'], 'we use Postgres')).toEqual(['postgresql']);
    expect(matchTerms(['Postgres'], 'Banco: POSTGRESQL')).toEqual(['Postgres']);
  });

  it('com as duas grafias na lista, cada uma só casa a própria e não conta duas vezes', () => {
    const terms = ['postgres', 'postgresql'];
    expect(matchTerms(terms, 'we use PostgreSQL')).toEqual(['postgresql']);
    expect(matchTerms(terms, 'we use Postgres')).toEqual(['postgres']);
    expect(matchTerms(['Postgres ', 'postgresql'], 'we use PostgreSQL')).toEqual(['postgresql']);
  });

  it('a equivalência de grafia não alcança outros termos ("node" x "nodejs", "js" x "javascript")', () => {
    expect(matchTerms(['nodejs'], 'Backend em Node.js')).toEqual([]);
    expect(matchTerms(['js'], 'Senior JavaScript developer')).toEqual([]);
  });

  it('"avoid" não usa a equivalência de grafia: "postgres" não corta vaga com "PostgreSQL"', () => {
    const job = { title: 'PostgreSQL DBA', description: 'PostgreSQL' } as NormalizedJob;
    expect(findAvoidHits(['postgres'], job)).toEqual([]);
  });

  it('termo vazio ou só de separadores não casa nada', () => {
    expect(matchTerms(['', ' ', '-'], 'qualquer texto aqui')).toEqual([]);
  });

  it('casa palavra-chave acentuada ("integração") com ou sem acento no texto', () => {
    expect(matchTerms(['integração'], 'Integração de sistemas')).toEqual(['integração']);
    expect(matchTerms(['integração'], 'integracao de sistemas')).toEqual(['integração']);
  });

  it('casa palavra-chave sem acento ("integracao") com texto acentuado', () => {
    expect(matchTerms(['integracao'], 'Integração de sistemas')).toEqual(['integracao']);
  });

  it('palavra acentuada do texto não é cortada em pedaços ("Gestão" não casa "gest")', () => {
    expect(matchTerms(['gestão'], 'Gestão de projetos')).toEqual(['gestão']);
    expect(matchTerms(['programacao'], 'Programação funcional')).toEqual(['programacao']);
  });

  it('devolve o termo original do perfil (com acento e caixa), não o dobrado', () => {
    expect(matchTerms(['Integração'], 'integracao de sistemas')).toEqual(['Integração']);
  });

  it('entidades HTML no texto são decodificadas antes de casar', () => {
    expect(matchTerms(['integração'], '<p>Integra&ccedil;&atilde;o de sistemas</p>')).toEqual([
      'integração',
    ]);
  });

  it('continua casando c#, c++, node.js e .net (símbolos fazem parte do termo)', () => {
    expect(matchTerms(['c#'], 'Senior C# developer')).toEqual(['c#']);
    expect(matchTerms(['c++'], 'Embedded C++ engineer')).toEqual(['c++']);
    expect(matchTerms(['c++'], 'C++, Rust and Go')).toEqual(['c++']);
    expect(matchTerms(['node.js'], 'Backend em Node.js e PostgreSQL')).toEqual(['node.js']);
    expect(matchTerms(['.net'], 'Experience with .NET Core')).toEqual(['.net']);
    expect(matchTerms(['c#', 'c++', 'node.js'], 'Java developer')).toEqual([]);
  });

  it('termos com símbolo respeitam a fronteira de palavra ("c++" não casa "c", ".net" não casa "asp.net")', () => {
    expect(matchTerms(['c++'], 'Learn C and Java')).toEqual([]);
    expect(matchTerms(['c#'], 'Learn c and java')).toEqual([]);
    expect(matchTerms(['.net'], 'Experience with ASP.NET')).toEqual([]);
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

  it.each([
    'Estagiário(a) em Desenvolvimento',
    'Vaga para estagiária',
    'Estagiário de TI',
    'Estagiario de TI',
    'Vaga para estagiaria',
    'Estágio em Desenvolvimento',
    'ESTAGIÁRIO',
  ])('detecta "%s" como junior com os termos padrão', (title) => {
    expect(detectSeniority(title)).toBe('junior');
  });

  it('"Sênior" casa o termo sem acento "senior"', () => {
    const terms = { senior: ['senior'], mid: [], junior: [] };
    expect(detectSeniority('Desenvolvedor Sênior', terms)).toBe('senior');
  });

  it('"Júnior" casa o termo sem acento "junior"', () => {
    const terms = { senior: [], mid: [], junior: ['junior'] };
    expect(detectSeniority('Desenvolvedor Júnior', terms)).toBe('junior');
  });

  it('termo acentuado casa texto sem acento', () => {
    const terms = { senior: ['sênior'], mid: ['intermediário'], junior: [] };
    expect(detectSeniority('Desenvolvedor Senior', terms)).toBe('senior');
    expect(detectSeniority('Desenvolvedor Intermediario', terms)).toBe('mid');
  });

  it('decodifica entidades HTML antes de casar ("S&ecirc;nior")', () => {
    expect(detectSeniority('<b>Desenvolvedor S&ecirc;nior</b>')).toBe('senior');
  });

  it('prioridade continua senior > mid > junior', () => {
    expect(detectSeniority('Sênior, Pleno ou Júnior')).toBe('senior');
    expect(detectSeniority('Pleno ou Júnior')).toBe('mid');
    expect(detectSeniority('Júnior ou Estagiário')).toBe('junior');
  });

  it('não casa por prefixo ("estagiario" não vira "estagiarios")', () => {
    const terms = { senior: [], mid: [], junior: ['estagiario'] };
    expect(detectSeniority('Programa de estagiarios', terms)).toBeNull();
  });

  it('ignora termo vazio (não casa tudo)', () => {
    const terms = { senior: ['', '  ', '\u0301'], mid: [], junior: [] };
    expect(detectSeniority('Qualquer coisa', terms)).toBeNull();
  });

  it('letra acentuada colada ao termo não forma fronteira falsa ("Estética" não é "est")', () => {
    // Antes: o \b ASCII tratava "é" como separador, então "est" casava dentro de "Estética".
    const terms = { senior: [], mid: [], junior: ['est'] };
    expect(detectSeniority('Consultor de Estética', terms)).toBeNull();
    expect(detectSeniority('Est. de Engenharia', terms)).toBe('junior');
  });
});

describe('detectSeniority: "PL" e PL/SQL (issue #123)', () => {
  it.each([
    ['Desenvolvedor Back-end PL', 'mid'],
    ['Desenvolvedor PL/SQL', null],
    ['Desenvolvedor PL-SQL', null],
    ['Desenvolvedor PL SQL', null],
    ['Desenvolvedor PL / SQL', null],
    ['Desenvolvedor PL/pgSQL', null],
    ['Desenvolvedor PL&#47;SQL', null],
    ['PL/SQL e mais PL/SQL', null],
    ['Desenvolvedor PL/SQL Sênior', 'senior'],
    ['Desenvolvedor PL/SQL PL', 'mid'],
    ['Desenvolvedor PL - SQL Server', 'mid'],
  ] as const)('detecta "%s" como %s', (title, expected) => {
    expect(detectSeniority(title)).toBe(expected);
  });
});

describe('scoreJob: senioridade pelo título primeiro (issue #123)', () => {
  const profile = makeProfile({ stack: ['node'], seniority: 'mid', remote: null });
  const job = (title: string, description: string): NormalizedJob => ({
    title,
    company: 'Acme',
    location: null,
    url: 'https://example.com/1',
    description,
  });

  it.each([
    ['Desenvolvedor Back-end Pleno', 'Sua principal responsabilidade', 'mid'],
    ['Desenvolvedor Back-end', 'Buscamos perfil Senior', 'senior'],
    ['Senior Engineer', 'You will mentor junior devs', 'senior'],
    ['Mid-level Engineer', 'Work alongside senior engineers', 'mid'],
  ])('"%s" com "%s" é %s', (title, description, expected) => {
    const { breakdown } = scoreJob(job(title, description), profile);
    const item = breakdown.find((entry) => entry.criterion === 'seniority');
    expect(item?.detail).toBe(
      `perfil: mid; vaga: ${expected}${expected === 'senior' ? ' (nível vizinho, vale metade)' : ''}`,
    );
  });

  it('"principal" na descrição não tira nota de uma vaga pleno', () => {
    const title = 'Desenvolvedor Node Pleno';
    const semPrincipal = scoreJob(job(title, 'Sua responsabilidade: node'), profile);
    const comPrincipal = scoreJob(job(title, 'Sua principal responsabilidade: node'), profile);
    expect(comPrincipal.score).toBe(semPrincipal.score);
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
  it('detecta "Trabalho remoto" e "REMOTO" (caixa e acento não importam)', () => {
    expect(detectRemote('Trabalho remoto')).toBe(true);
    expect(detectRemote('REMOTO')).toBe(true);
    expect(detectRemote('Atuação Remota — Híbrido', ['remota'])).toBe(true);
  });
  it('"Híbrido" continua não sendo remoto', () => {
    expect(detectRemote('Híbrido')).toBe(false);
  });
  it('decodifica entidades HTML ("Home&nbsp;office")', () => {
    expect(detectRemote('<p>Modelo Home&nbsp;office</p>')).toBe(true);
  });
  it('termo acentuado casa texto sem acento e vice-versa', () => {
    expect(detectRemote('Trabalho a distancia', ['à distância'])).toBe(true);
    expect(detectRemote('Trabalho à distância', ['a distancia'])).toBe(true);
  });
  it('aceita termos de remoto customizados', () => {
    expect(detectRemote('Vaga em teletrabalho', ['teletrabalho'])).toBe(true);
    expect(detectRemote('Vaga em teletrabalho')).toBe(false);
  });
});

describe('scoreJob', () => {
  const profile = makeProfile({
    stack: ['node', 'postgresql', 'typescript'],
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
    expect(breakdown.map((b) => b.criterion)).toEqual(['stack', 'title']);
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

describe('scoreJob: saturação da stack (issue #93)', () => {
  const job = (description: string): NormalizedJob => ({
    title: 'Engineer',
    company: 'Acme',
    url: 'https://x.com/saturacao',
    location: null,
    description,
  });
  const twelve = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8', 'i9', 'j10', 'k11', 'l12'];
  const stackItem = (description: string, stack: string[]) =>
    scoreJob(
      job(description),
      makeProfile({ stack, seniority: null, remote: null }),
    ).breakdown.find((b) => b.criterion === 'stack');

  it('5 de 12 techs já valem a nota cheia do critério; o detail continua "N/M techs"', () => {
    const item = stackItem('a1 b2 c3 d4 e5', twelve);
    expect(item?.score).toBe(1);
    expect(item?.detail).toBe('5/12 techs: a1, b2, c3, d4, e5');
  });

  it('mais de 5 techs não passa de 1', () => {
    expect(stackItem('a1 b2 c3 d4 e5 f6 g7 h8', twelve)?.score).toBe(1);
  });

  it('abaixo do teto a nota é proporcional a 5 (2 de 12 = 0,4)', () => {
    const item = stackItem('a1 b2', twelve);
    expect(item?.score).toBeCloseTo(0.4);
    expect(item?.detail).toBe('2/12 techs: a1, b2');
  });

  it('perfil com menos de 5 techs satura no próprio total (2 de 3 = 2/3)', () => {
    const item = stackItem('a1 b2', ['a1', 'b2', 'c3']);
    expect(item?.score).toBeCloseTo(2 / 3);
    expect(item?.detail).toBe('2/3 techs: a1, b2');
  });

  it('nenhuma tech casada: nota 0 e detail sem lista', () => {
    const item = stackItem('nada', twelve);
    expect(item?.score).toBe(0);
    expect(item?.detail).toBe('0/12 techs');
  });

  it('keywords seguem sem saturação (casadas / total)', () => {
    const { breakdown } = scoreJob(
      job('a1 b2'),
      makeProfile({ stack: [], keywords: twelve, seniority: null, remote: null }),
    );
    const item = breakdown.find((b) => b.criterion === 'keywords');
    expect(item?.score).toBeCloseTo(2 / 12);
    expect(item?.detail).toBe('2/12 keywords: a1, b2');
  });
});

describe('scoreJob: acentos', () => {
  it('vaga de estagiário casa perfil junior e vaga "Sênior" casa perfil senior', () => {
    const job = (title: string): NormalizedJob => ({
      title,
      company: 'Acme',
      url: 'https://x.com/acentos',
      location: null,
      description: null,
    });
    const seniorityScore = (title: string, seniority: 'junior' | 'senior') =>
      scoreJob(job(title), makeProfile({ stack: [], seniority, remote: null })).breakdown.find(
        (b) => b.criterion === 'seniority',
      )?.score;
    expect(seniorityScore('Estagiário(a) em Desenvolvimento', 'junior')).toBe(1);
    expect(seniorityScore('Desenvolvedor Sênior', 'senior')).toBe(1);
    expect(seniorityScore('Desenvolvedor Sênior', 'junior')).toBe(0);
  });
});

describe('scoreJob: senioridade vizinha (issue #85)', () => {
  const job = (title: string): NormalizedJob => ({
    title,
    company: 'Acme',
    url: 'https://x.com/vizinha',
    location: null,
    description: null,
  });
  const seniorityItem = (title: string, seniority: 'junior' | 'mid' | 'senior' | null) =>
    scoreJob(job(title), makeProfile({ stack: [], seniority, remote: null })).breakdown.find(
      (b) => b.criterion === 'seniority',
    );

  it('perfil pleno e vaga sênior: nível vizinho vale metade, com a explicação no detail', () => {
    const item = seniorityItem('Desenvolvedor Sênior', 'mid');
    expect(item?.score).toBe(0.5);
    expect(item?.detail).toBe('perfil: mid; vaga: senior (nível vizinho, vale metade)');
  });

  it('perfil pleno e vaga júnior: nível vizinho vale metade', () => {
    const item = seniorityItem('Desenvolvedor Júnior', 'mid');
    expect(item?.score).toBe(0.5);
    expect(item?.detail).toBe('perfil: mid; vaga: junior (nível vizinho, vale metade)');
  });

  it('perfil júnior e vaga pleno, e perfil sênior e vaga pleno: também valem metade', () => {
    expect(seniorityItem('Desenvolvedor Pleno', 'junior')?.score).toBe(0.5);
    expect(seniorityItem('Desenvolvedor Pleno', 'senior')?.score).toBe(0.5);
  });

  it('perfil júnior e vaga sênior: dois níveis de distância continua 0, sem a nota de vizinho', () => {
    const item = seniorityItem('Desenvolvedor Sênior', 'junior');
    expect(item?.score).toBe(0);
    expect(item?.detail).toBe('perfil: junior; vaga: senior');
  });

  it('perfil sênior e vaga júnior: dois níveis de distância continua 0', () => {
    expect(seniorityItem('Desenvolvedor Júnior', 'senior')?.score).toBe(0);
  });

  it('mesmo nível continua valendo 1, com o detail de sempre', () => {
    const item = seniorityItem('Desenvolvedor Sênior', 'senior');
    expect(item?.score).toBe(1);
    expect(item?.detail).toBe('perfil: senior; vaga: senior');
  });

  it('vaga sem nível identificado continua valendo unknownSeniorityScore', () => {
    const item = seniorityItem('Desenvolvedor', 'mid');
    expect(item?.score).toBe(0.5);
    expect(item?.detail).toBe('perfil: mid; vaga: n/d');
    const custom = scoreJob(
      job('Desenvolvedor'),
      makeProfile({
        stack: [],
        seniority: 'mid',
        remote: null,
        matching: { unknownSeniorityScore: 0.2 },
      }),
    ).breakdown.find((b) => b.criterion === 'seniority');
    expect(custom?.score).toBe(0.2);
  });

  it('perfil sem senioridade tira o critério do breakdown', () => {
    expect(seniorityItem('Desenvolvedor Sênior', null)).toBeUndefined();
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
    expect(semAvoid.breakdown.map((b) => b.criterion)).toEqual(['stack', 'title']);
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
    // o item vem depois dos critérios ponderados e antes do item title
    expect(breakdown.map((b) => b.criterion)).toEqual(['stack', 'avoid', 'title']);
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

describe('scoreJob: filtro de título', () => {
  const baseProfile = {
    stack: ['node', 'typescript'],
    seniority: null,
    keywords: ['backend', 'engineer'],
    remote: null,
  };
  const makeJob = (title: string, description: string | null): NormalizedJob => ({
    title,
    company: 'Acme',
    url: 'https://x.com/title',
    location: null,
    description,
  });

  it('título com termo do perfil: sem corte, termos na ordem do perfil como salvos', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Backend Engineer (Node)', 'node typescript backend engineer'),
      makeProfile(baseProfile),
    );
    expect(score).toBe(100);
    expect(breakdown.at(-1)).toEqual({
      criterion: 'title',
      score: 1,
      weight: 0,
      contribution: 0,
      detail: 'título: node, backend, engineer',
      before: 100,
      terms: ['node', 'backend', 'engineer'],
      factor: 0.7,
    });
  });

  it('título sem termo do perfil: nota × 0,7 arredondada e item title por último', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Account Executive', 'Vendemos soluções em node e typescript'),
      makeProfile(baseProfile),
    );
    // stack 2/2 (peso 5) + keywords 0/2 (peso 1) → 5/6 = 83; × 0,7 = 58,1 → 58
    expect(score).toBe(58);
    expect(breakdown.at(-1)).toEqual({
      criterion: 'title',
      score: 58 / 83,
      weight: 0,
      contribution: 0,
      detail: 'título sem termos do perfil',
      before: 83,
      terms: [],
      factor: 0.7,
    });
  });

  it('só palavra inteira: "Engineering Manager" não casa "engineer"', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Engineering Manager', 'node typescript'),
      makeProfile(baseProfile),
    );
    expect(breakdown.at(-1)).toMatchObject({ terms: [] });
    expect(score).toBeLessThan(83);
  });

  it('ignora acentos e caixa: "Desenvolvedor Back-end" casa "back-end" e "desenvolvedor"', () => {
    const { breakdown } = scoreJob(
      makeJob('DESENVOLVEDOR Back-end Sênior', null),
      makeProfile({ ...baseProfile, stack: [], keywords: ['desenvolvedor', 'back-end', 'java'] }),
    );
    expect(breakdown.at(-1)).toMatchObject({
      terms: ['desenvolvedor', 'back-end'],
      detail: 'título: desenvolvedor, back-end',
    });
  });

  it('termo só na descrição (ou na localização) não passa o título', () => {
    const job: NormalizedJob = {
      ...makeJob('Sales Manager', 'Backend engineer node'),
      location: 'Node City',
    };
    const { breakdown } = scoreJob(job, makeProfile(baseProfile));
    expect(breakdown.at(-1)).toMatchObject({ criterion: 'title', terms: [] });
  });

  it('roda depois dos cortes de termos a evitar: base 50 → avoid 40 → título 28', () => {
    // stack 1/2 casa "node" (peso 5) e keywords 0/1 → base calculada abaixo.
    const profile = makeProfile({
      stack: ['node'],
      keywords: ['backend'],
      seniority: 'senior',
      remote: null,
      avoid: ['php'],
      weights: { stack: 1, keywords: 1, seniority: 0 },
      matching: { unknownSeniorityScore: 1 },
    });
    // stack 1 (node na descrição), keywords 0 → 50; php na descrição → 40; título sem termos → 28
    const { score, breakdown } = scoreJob(makeJob('Sales Manager', 'node e php'), profile);
    expect(score).toBe(28);
    expect(breakdown.map((b) => b.criterion)).toEqual([
      'stack',
      'keywords',
      'seniority',
      'avoid',
      'title',
    ]);
    expect(breakdown.find((b) => b.criterion === 'avoid')).toMatchObject({ base: 50 });
    expect(breakdown.at(-1)).toMatchObject({ before: 40, score: 28 / 40, terms: [] });
  });

  it('titleFactor customizado: 1 não corta, 0,5 corta pela metade', () => {
    const job = makeJob('Account Executive', 'node typescript backend engineer');
    const semCorte = scoreJob(job, makeProfile({ ...baseProfile, matching: { titleFactor: 1 } }));
    expect(semCorte.score).toBe(100);
    expect(semCorte.breakdown.at(-1)).toMatchObject({ score: 1, before: 100, factor: 1 });

    const metade = scoreJob(job, makeProfile({ ...baseProfile, matching: { titleFactor: 0.5 } }));
    expect(metade.score).toBe(50);
    expect(metade.breakdown.at(-1)).toMatchObject({ score: 0.5, before: 100, factor: 0.5 });
  });

  it('perfil antigo sem titleFactor usa o default 0,7', () => {
    const profile = makeProfile({ ...baseProfile, matching: { unknownSeniorityScore: 0.5 } });
    expect(profile.matching.titleFactor).toBe(0.7);
    expect(
      scoreJob(makeJob('Account Executive', 'node typescript backend engineer'), profile).score,
    ).toBe(70);
  });

  it('sem stack e sem keywords: filtro desligado, sem item title nem corte', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Account Executive', null),
      makeProfile({ stack: [], keywords: [], seniority: 'senior', remote: null }),
    );
    expect(breakdown.some((b) => b.criterion === 'title')).toBe(false);
    expect(score).toBe(50);
  });

  it('nota antes do filtro 0: score 0 e campo score do item = 1', () => {
    const { score, breakdown } = scoreJob(
      makeJob('Account Executive', 'nada'),
      makeProfile(baseProfile),
    );
    expect(score).toBe(0);
    expect(breakdown.at(-1)).toMatchObject({ score: 1, before: 0, terms: [] });
  });

  it('o item title não altera a soma dos pesos nem das contribuições', () => {
    const { breakdown } = scoreJob(makeJob('Account Executive', 'node'), makeProfile(baseProfile));
    const weighted = breakdown.filter((b) => b.criterion !== 'title');
    expect(breakdown.reduce((acc, b) => acc + b.weight, 0)).toBe(
      weighted.reduce((acc, b) => acc + b.weight, 0),
    );
    expect(breakdown.reduce((acc, b) => acc + b.contribution, 0)).toBe(
      weighted.reduce((acc, b) => acc + b.contribution, 0),
    );
  });

  it('o breakdown continua serializável como JSON (vai para a coluna Json)', () => {
    const { breakdown } = scoreJob(makeJob('Account Executive', 'node'), makeProfile(baseProfile));
    expect(JSON.parse(JSON.stringify(breakdown))).toEqual(breakdown);
  });
});
