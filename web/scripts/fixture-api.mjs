// Servidor HTTP fake que imita a API do PFMTH (GET /jobs, /jobs/:id, /stats, /sources, /profile, PUT /profile).
// Usado para revisar o visual do frontend sem Postgres/Redis/API real.
//
//   node scripts/fixture-api.mjs                      (FIXTURE_PORT=3999, FIXTURE_MODE=ok, FIXTURE_BOARDS=ok)
//   import { startFixtureApi } from './fixture-api.mjs'
//
// Modos: ok | empty | error | slow (slow responde como ok depois de 8s).
// Resultado da ultima coleta por empresa (GET /sources/greenhouse/boards): variantes proprias, separadas do modo,
// com api.setBoards(variante): ok | erro | antiga | nunca | falha | pendente (ver BOARD_VARIANTS).
// Dados deterministicos (sem Math.random), empresas ficticias.
//
// Fidelidade ao backend (src/scoring/scorer.ts, src/pipeline/rescore.ts, src/db/job-repository.ts):
//  - o score e o scoreBreakdown sao CALCULADOS aqui com as mesmas regras do scorer, a partir do
//    perfil atual. PUT /profile re-pontua todas as vagas (inclusive as "em analise"), como o
//    rescoreAllJobs; `rescored` = quantidade de vagas.
//  - os termos do perfil sao normalizados (trim + minusculas) como no schema zod do backend.
//  - /jobs devolve so os campos de web/src/types.ts. A fonte de cada vaga e interna (filtro ?source=).
//  - /stats.byDay e esparso (so dias com vagas), com datas UTC, como no backend.

import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const MODES = ['ok', 'empty', 'error', 'slow'];
const SLOW_DELAY_MS = 8000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// ---------------------------------------------------------------------------
// Perfil (defaults de matching copiados de src/scoring/scoring-config.ts)

const DEFAULT_SENIORITY_TERMS = {
  senior: ['senior', 'sênior', 'sr', 'lead', 'staff', 'principal'],
  mid: ['pleno', 'mid', 'mid-level', 'intermediate', 'intermediário'],
  junior: ['junior', 'júnior', 'jr', 'intern', 'trainee', 'estágio', 'estagiario', 'estagiaria'],
};
const DEFAULT_REMOTE_TERMS = [
  'remote',
  'remoto',
  'anywhere',
  'worldwide',
  'home office',
  'home-office',
  'distributed',
];
const DEFAULT_MATCHING = {
  unknownSeniorityScore: 0.5,
  seniorityTerms: DEFAULT_SENIORITY_TERMS,
  remoteTerms: DEFAULT_REMOTE_TERMS,
  titleFactor: 0.7,
};
// Pesos da fixture (36/23/23/18 %), na escala 0-10 do slider. Foram escolhidos no mockup de "Termos a
// evitar" para as notas-base 92, 88 e 48 existirem (com 3 palavras-chave). O filtro de titulo (mockup
// "Titulo sem termos do perfil") pediu palavras de cargo nas palavras-chave ("engineer", "developer" e,
// em portugues, "engenheiro" e "desenvolvedor"), para titulos tecnicos passarem; isso moveu as
// notas-base (hoje 87, 79 e 39), mas o desenho dos casos e o mesmo.
// A escala dos pesos nao altera nenhuma nota.
const FIXTURE_WEIGHTS = { stack: 7, keywords: 4.5, seniority: 4.5, remote: 3.5 };

// Lista padrao de empresas do Greenhouse (a mesma do backend, src/sources/greenhouse/companies.ts).
const DEFAULT_GREENHOUSE_COMPANIES = [
  { name: 'Nubank', boardToken: 'nubank' },
  { name: 'Stone', boardToken: 'stone' },
  { name: 'iFood', boardToken: 'ifood' },
  { name: 'Mercado Livre', boardToken: 'mercadolivre' },
  { name: 'VTEX', boardToken: 'vtex' },
  { name: 'TOTVS', boardToken: 'totvs' },
  { name: 'C6 Bank', boardToken: 'c6bank' },
  { name: 'QuintoAndar', boardToken: 'quintoandar' },
  { name: 'Wellhub (Gympass)', boardToken: 'gympass' },
  { name: 'PagBank', boardToken: 'pagseguro' },
];

// Resultado da ultima coleta por empresa (GET /sources/greenhouse/boards), com os numeros reais de 08/12/2026
// (mockup web/design/mockup-empresas-greenhouse.html). checkedAt = hora da requisicao menos 12 minutos
// (assim "ha poucos minutos" e deterministico). A API real ordena por boardToken e `jobCount` so existe em `ok`.
const BOARD_RESULTS = {
  c6bank: { status: 'ok', jobCount: 171 },
  gympass: { status: 'ok', jobCount: 73 },
  ifood: { status: 'not_found' },
  mercadolivre: { status: 'not_found' },
  nubank: { status: 'ok', jobCount: 0 },
  pagseguro: { status: 'not_found' },
  quintoandar: { status: 'ok', jobCount: 89 },
  stone: { status: 'ok', jobCount: 152 },
  totvs: { status: 'not_found' },
  vtex: { status: 'ok', jobCount: 30 },
};
// ok: tudo certo | erro: VTEX falhou | antiga: Stone checada ha 3 dias | nunca: lista vazia (nunca coletado) |
// falha: HTTP 500 | pendente: a resposta nunca chega a tempo (aguarda SLOW_DELAY_MS), para o estado "carregando".
const BOARD_VARIANTS = ['ok', 'erro', 'antiga', 'nunca', 'falha', 'pendente'];

function buildBoards(variant, now) {
  if (variant === 'nunca') return [];
  const checked = (agoMs) => new Date(now - agoMs).toISOString();
  return Object.entries(BOARD_RESULTS).map(([boardToken, r]) => {
    let board = { boardToken, status: r.status, jobCount: r.status === 'ok' ? r.jobCount : null, checkedAt: checked(12 * MINUTE_MS) };
    if (variant === 'erro' && boardToken === 'vtex') board = { ...board, status: 'error', jobCount: null };
    if (variant === 'antiga' && boardToken === 'stone') board = { ...board, checkedAt: checked(3 * DAY_MS + HOUR_MS) };
    return board;
  });
}

const clone = (o) => JSON.parse(JSON.stringify(o));

const defaultProfile = () => ({
  stack: ['typescript', 'react', 'node.js', 'postgresql', 'docker', 'aws', 'graphql', 'kubernetes', 'redis', 'kafka', 'go', 'terraform'],
  seniority: 'senior',
  keywords: ['back-end', 'api', 'microservices', 'engineer', 'developer', 'engenheiro', 'desenvolvedor'],
  avoid: ['php', 'sap', 'estágio'],
  remote: true,
  weights: { ...FIXTURE_WEIGHTS },
  matching: clone(DEFAULT_MATCHING),
  greenhouseCompanies: clone(DEFAULT_GREENHOUSE_COMPANIES),
});

const normalizeTerms = (terms) =>
  terms.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0);

/** Como o schema do backend: nome com trim e nao vazio; token com trim, minusculas e `^[a-z0-9][a-z0-9_-]*$`; token repetido e erro. */
function parseCompanies(value) {
  if (value === undefined) return clone(DEFAULT_GREENHOUSE_COMPANIES);
  if (!Array.isArray(value)) throw new Error('greenhouseCompanies deve ser uma lista');
  const seen = new Set();
  return value.map((item) => {
    if (item === null || typeof item !== 'object') throw new Error('empresa inválida');
    if (typeof item.name !== 'string' || item.name.trim() === '') throw new Error('nome da empresa não pode ser vazio');
    if (typeof item.boardToken !== 'string') throw new Error('boardToken deve ser um texto');
    const boardToken = item.boardToken.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(boardToken)) throw new Error(`boardToken inválido: ${boardToken}`);
    if (seen.has(boardToken)) throw new Error(`boardToken repetido: ${boardToken}`);
    seen.add(boardToken);
    return { name: item.name.trim(), boardToken };
  });
}

/** Valida e normaliza o corpo do PUT /profile como o profileSchema (zod) do backend. Lanca Error se invalido. */
function parseProfile(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('perfil deve ser um objeto');
  }
  const list = (value, name) => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.some((x) => typeof x !== 'string')) {
      throw new Error(`${name} deve ser uma lista de textos`);
    }
    return normalizeTerms(value);
  };
  const num = (value, fallback, name, min, max) => {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' || Number.isNaN(value) || value < min || value > max) {
      throw new Error(`${name} deve ser um número entre ${String(min)} e ${String(max)}`);
    }
    return value;
  };
  const seniority = body.seniority === undefined ? null : body.seniority;
  if (seniority !== null && !['junior', 'mid', 'senior'].includes(seniority)) {
    throw new Error('seniority inválida');
  }
  if (body.remote !== undefined && body.remote !== null && typeof body.remote !== 'boolean') {
    throw new Error('remote deve ser verdadeiro, falso ou nulo');
  }
  const w = body.weights ?? {};
  const m = body.matching ?? {};
  const st = m.seniorityTerms ?? {};
  return {
    stack: list(body.stack, 'stack'),
    seniority,
    keywords: list(body.keywords, 'keywords'),
    avoid: list(body.avoid, 'avoid'),
    remote: body.remote === undefined ? true : body.remote,
    weights: {
      stack: num(w.stack, 5, 'weights.stack', 0, Infinity),
      seniority: num(w.seniority, 2, 'weights.seniority', 0, Infinity),
      remote: num(w.remote, 2, 'weights.remote', 0, Infinity),
      keywords: num(w.keywords, 1, 'weights.keywords', 0, Infinity),
    },
    matching: {
      unknownSeniorityScore: num(m.unknownSeniorityScore, 0.5, 'matching.unknownSeniorityScore', 0, 1),
      seniorityTerms: {
        senior: m.seniorityTerms?.senior === undefined ? DEFAULT_SENIORITY_TERMS.senior : list(st.senior, 'matching.seniorityTerms.senior'),
        mid: m.seniorityTerms?.mid === undefined ? DEFAULT_SENIORITY_TERMS.mid : list(st.mid, 'matching.seniorityTerms.mid'),
        junior: m.seniorityTerms?.junior === undefined ? DEFAULT_SENIORITY_TERMS.junior : list(st.junior, 'matching.seniorityTerms.junior'),
      },
      remoteTerms: m.remoteTerms === undefined ? DEFAULT_REMOTE_TERMS : list(m.remoteTerms, 'matching.remoteTerms'),
      titleFactor: num(m.titleFactor, 0.7, 'matching.titleFactor', 0, 1),
    },
    greenhouseCompanies: parseCompanies(body.greenhouseCompanies),
  };
}

// ---------------------------------------------------------------------------
// Vagas (53, escritas a mao: as 42 do mockup aprovado, web/design/mockup-aprovado.html, mais 5 do
// mockup de termos a evitar, web/design/mockup-termos-a-evitar.html, e 2 do mockup do filtro de titulo,
// web/design/mockup-filtro-titulo.html, e 4 de vagas unificadas pela issue 82, no fim da lista)
//
// [titulo, empresa (ficticia), location, fonte, techs que a vaga cita, palavras-chave que cita,
//  senioridade, remota?, frase extra da descricao (opcional)]
// techs: T=TypeScript R=React N=Node.js P=PostgreSQL D=Docker W=AWS Q=GraphQL K=Kubernetes S=Redis F=Kafka G=Go X=Terraform
// palavras: b=backend a=api m=microservices
//
// Nota de Tecnologias saturada em 5 (issue 102, como o backend na issue 93): o perfil da fixture tem 12
// tecnologias, entao `min(1, acertos / 5)`. Casos: "Desenvolvedor Full Stack Pleno" (Mare Alta) cita 3 de 12 e vale
// 60%; "Senior Software Engineer" (Fluxo Pay) cita 5 de 12 e vale 100%; "Staff Software Engineer, Platform
// Infrastructure..." (Quartzly) cita 7 de 12 e vale 100%. As vagas que citam so as 5 primeiras tecnologias
// mantem a nota de antes (4/5 = 80%, 3/5 = 60%).
//
// Termos a evitar (perfil: php, sap, estagio). Notas-base e finais com os pesos da fixture:
//  - Brisa Digital: sem acerto ("estagiarios" nao casa "estagio": palavra inteira)
//  - Quartz Labs: PHP so na descricao, 87 -> 70
//  - Ventura Labs: PHP no titulo, 79 -> 40
//  - Orbita Soft: PHP no titulo e SAP na descricao, 79 -> 40 -> 32
//  - Cobalt Harbor: "Estagio" no titulo, 39 -> 20 (o titulo nao cita termo do perfil: 20 -> 14)
//  - Lumenwave (Node.js Platform): "ASAP" nao casa "sap", sem acerto
// Filtro de titulo (matching.titleFactor 0,7): o titulo precisa citar uma tecnologia ou palavra-chave do
// perfil, senao a nota cai 30%. Passa com 1 termo: "Principal Engineer, Distributed Systems"
// ("engineer"). Passa com 2: "Senior Backend Engineer, Payments". Passa com 4: "Backend Engineer
// (Node.js, TypeScript)".
// Titulos em portugues passam por "engenheiro" e "desenvolvedor". Cortada so pelo titulo: "Customer
// Success Manager, Scale" (cita Node.js e TypeScript so na descricao), 44 -> 31. Cortada pelos dois:
// "Laravel Specialist, Billing Systems" (PHP so na descricao), 36 -> 29 -> 20.
// Alem delas, "Desenvolvedor PHP / Laravel" e "SAP ABAP Consultant" levam o corte de termo a evitar pelo
// titulo, e "Estagiario(a) em Desenvolvimento de Software" nao leva corte de termo a evitar. Sem termo do
// perfil no titulo, a vaga e cortada pelo filtro: "Gerente de Engenharia",
// "Analista de Dados Pleno", "Analista de Suporte Tecnico N2", "SAP ABAP Consultant", "Estagio em
// Desenvolvimento de Software" e "Estagiario(a) em Desenvolvimento de Software".

const TECH = {
  T: 'TypeScript',
  R: 'React',
  N: 'Node.js',
  P: 'PostgreSQL',
  D: 'Docker',
  W: 'AWS',
  Q: 'GraphQL',
  K: 'Kubernetes',
  S: 'Redis',
  F: 'Kafka',
  G: 'Go',
  X: 'Terraform',
};
const KW = { b: 'backend', a: 'api', m: 'microservices' };

const RAW_JOBS = [
  ['Senior Full Stack Engineer (TypeScript / React / Node.js)', 'Lumenwave', 'Remote', 'remotive', 'TRNPD', 'a', 'senior', true],
  ['Desenvolvedor(a) Backend Sênior - Node.js e PostgreSQL', 'Brisa Digital', 'Brasil (remoto)', 'greenhouse', 'NPTD', 'bam', 'senior', true, 'Mentoria de estagiários e pessoas juniores.'],
  ['Staff Software Engineer, Platform Infrastructure and Developer Experience (Remote, Americas)', 'Quartzly', 'Remote (Americas)', 'greenhouse', 'DNPTWKX', 'bm', 'senior', true],
  ['Senior Frontend Engineer', 'Pixelmoor', 'Worldwide', 'weworkremotely', 'TR', 'a', 'senior', true],
  ['Engenheiro de Software Pleno - APIs e Microsserviços', 'Ventura Labs', 'São Paulo, SP (remoto)', 'greenhouse', 'TNPD', 'am', 'mid', true],
  ['Backend Engineer (Node.js, TypeScript)', 'Orbita Soft', 'LATAM', 'remotive', 'NTPD', 'bam', null, true],
  ['Tech Lead Backend - Plataforma de Pagamentos e Conciliação Bancária Distribuída', 'Cobalt Harbor', 'Brasil', 'greenhouse', 'NPD', 'bm', 'senior', false],
  ['Senior React Developer', 'Tessera Systems', null, 'weworkremotely', 'TRD', 'a', 'senior', false],
  ['Full Stack Developer - React + Node', 'Aurora Stack', 'Remote - EMEA', 'remotive', 'NRTP', 'a', null, true],
  ['Desenvolvedor Full Stack Pleno', 'Maré Alta Software', 'Remoto (Brasil)', 'greenhouse', 'TRN', 'ba', 'mid', true],
  ['Principal Engineer, Distributed Systems', 'Granite Peak Labs', 'Remote (US timezones)', 'greenhouse', 'NPD', 'bm', 'senior', true],
  ['Senior Platform Engineer (Kubernetes, Docker, Terraform)', 'Vela Cloud', 'Europe', 'weworkremotely', 'DKX', 'm', 'senior', true],
  ['Software Engineer II, Growth', 'Nimbus Forge', 'Remote', 'remotive', 'TR', 'a', 'mid', true],
  ['Analista de Dados Pleno - Engenharia de Dados e Pipelines em Cloud', 'Fogueira Tech', 'Brasil', 'greenhouse', 'P', 'a', 'mid', false],
  ['Frontend Developer (Vue.js)', 'Kestrel Works', 'Worldwide', 'weworkremotely', 'T', 'a', null, true],
  ['Engenheiro DevOps Sênior', 'Sagrado Byte', 'Belo Horizonte, MG (híbrido)', 'greenhouse', 'D', 'm', 'senior', false],
  ['Backend Developer, Python / Django', 'Ardent Pixel', 'Remote', 'remotive', 'P', 'bam', null, true],
  ['Mobile Engineer (React Native)', 'Lumenwave', null, 'weworkremotely', 'R', 'a', null, false],
  ['Site Reliability Engineer - Observability, Incident Response and Capacity Planning', 'Quartzly', 'Remote (EMEA)', 'greenhouse', 'DP', 'bm', null, true],
  ['Desenvolvedor Java Pleno', 'Brisa Digital', 'São Paulo, SP', 'greenhouse', 'P', 'ba', 'mid', false],
  ['Product Engineer', 'Pixelmoor', 'Remote', 'remotive', 'TRN', 'a', null, true],
  ['Senior Data Engineer (Spark, Airflow)', 'Ventura Labs', 'Americas', 'weworkremotely', 'P', 'a', 'senior', true],
  ['QA Automation Engineer', 'Orbita Soft', 'Brasil', 'greenhouse', 'TN', '', null, false],
  ['Engenheiro de Machine Learning', 'Cobalt Harbor', null, 'remotive', 'P', '', null, false],
  ['Security Engineer, Application Security', 'Tessera Systems', 'Remote - Worldwide', 'greenhouse', 'N', 'a', null, true],
  ['Desenvolvedor PHP / Laravel', 'Aurora Stack', 'Curitiba, PR (remoto)', 'weworkremotely', '', 'ba', null, true],
  ['Go Developer, Payments Infrastructure', 'Maré Alta Software', 'Remote (Europe)', 'remotive', 'PG', 'm', null, true],
  ['Gerente de Engenharia - Times de Produto e Plataforma em Escala Regional', 'Granite Peak Labs', 'Brasil', 'greenhouse', '', '', 'senior', false],
  ['iOS Developer (Swift)', 'Vela Cloud', 'Remote', 'weworkremotely', '', 'a', null, true],
  ['Rust Systems Engineer', 'Nimbus Forge', 'Worldwide', 'remotive', 'D', '', null, true],
  ['Junior Web Developer', 'Fogueira Tech', 'Remote', 'weworkremotely', 'TR', '', 'junior', true],
  ['Technical Writer, Developer Documentation', 'Kestrel Works', null, 'greenhouse', '', 'a', null, false],
  ['Estagiário(a) em Desenvolvimento de Software', 'Sagrado Byte', 'Porto Alegre, RS', 'greenhouse', 'T', '', 'junior', false],
  ['Salesforce Developer', 'Ardent Pixel', 'Remote (US only)', 'remotive', '', '', null, true],
  ['Embedded C++ Engineer', 'Lumenwave', 'Munich, Germany', 'greenhouse', '', '', null, false],
  ['Analista de Suporte Técnico N2', 'Brisa Digital', 'Rio de Janeiro, RJ', 'greenhouse', '', '', null, false],
  ['SAP ABAP Consultant', 'Quartzly', 'Remote', 'weworkremotely', '', '', null, true],
  ['Game Developer (Unity)', 'Pixelmoor', 'Remote', 'remotive', '', '', null, true],
  ['Customer Success Engineer', 'Orbita Soft', 'Remote (LATAM)', 'remotive', '', 'a', null, true],
  // ainda sem nota (o pipeline ainda nao pontuou: score e scoreBreakdown nulos)
  ['Senior Software Engineer, Backend (TypeScript)', 'Ventura Labs', 'Remote', 'greenhouse', 'TN', 'b', 'senior', true],
  ['Desenvolvedor Frontend Sênior - Design System e Acessibilidade para Produtos Financeiros', 'Cobalt Harbor', 'Brasil', 'greenhouse', 'TR', '', 'senior', false],
  ['Fullstack Engineer', 'Tessera Systems', null, 'weworkremotely', 'TRN', '', null, false],
  // casos de "termos a evitar" (indices 42 a 46), com a idade do mockup (ver HOURS_AGO)
  ['Senior Backend Engineer, Payments', 'Quartz Labs', 'Remote (Americas)', 'greenhouse', 'TRNPD', 'ba', 'senior', true, 'You will own our payments platform, migrating legacy PHP services.'],
  ['Desenvolvedor(a) Backend (PHP e Node.js)', 'Ventura Labs', 'São Paulo, SP (remoto)', 'greenhouse', 'TRNPD', 'bam', null, true, 'Atuação em APIs REST com PHP/Laravel.'],
  ['Engenheiro(a) Backend, Integrações com ERP (Node.js e PHP)', 'Orbita Soft', 'LATAM (remote)', 'remotive', 'TRNPD', 'bam', null, true, 'Integrations with SAP for our ERP.'],
  ['Estágio em Desenvolvimento de Software', 'Cobalt Harbor', 'Brasil (remoto)', 'greenhouse', 'TN', 'ba', 'junior', true, 'Programa de estágio com acompanhamento de uma pessoa mentora.'],
  ['Senior Software Engineer, Node.js Platform', 'Lumenwave', 'Remote (Americas)', 'remotive', 'TN', 'ba', 'senior', true, 'Build the internal developer platform. Must be available to start ASAP.'],
  // casos do filtro de titulo (indices 47 e 48): o titulo nao cita nada do perfil, so a descricao
  ['Customer Success Manager, Scale', 'Northwind Cloud', 'Remote (Americas)', 'remotive', 'TN', '', null, true, 'Own onboarding for enterprise customers adopting our platform. You will walk teams through our SDKs and run quarterly business reviews.'],
  ['Laravel Specialist, Billing Systems', 'Aurora Pay', 'Brasil (remoto)', 'weworkremotely', '', 'ba', null, true, 'Maintain the billing system in PHP/Laravel. Own the REST API, ship fixes every week and work with our team, fully remote.'],
  // casos de vagas unificadas (indices 49 e 50): copias da mesma vaga (mesma empresa e titulo sem o pais) viram uma so,
  // com as locations unidas por "; " (o pais sai do titulo). Cinco paises e tres locais longos de Greenhouse.
  ['Senior Software Engineer', 'Fluxo Pay', 'Mexico; Colombia; Chile; Brazil; Argentina', 'remotive', 'TRNPD', 'ba', 'senior', true, 'Build the payments APIs used by our fintech customers across Latin America.'],
  ['Senior Backend Engineer, Core Banking', 'Verde Capital', 'Spain (Madrid - Hybrid); Portugal (Lisbon - Hybrid); Italy (Milan - Hybrid)', 'greenhouse', 'TRNPD', 'ba', 'senior', false, 'Hybrid, three days a week in the office. You will evolve our core banking services.'],
  // casos de varios locais da issue 91 (indices 51 e 52): dois locais ("Brazil ou Portugal") e quinze locais
  // ("Mexico ou Colombia e mais 13 locais", com a lista completa na dica e no campo "Locais" do detalhe).
  ['Senior Backend Engineer, Developer Platform', 'Granite Peak Labs', 'Brazil; Portugal', 'greenhouse', 'TNPD', 'ba', 'senior', true, 'Own the services behind our internal developer platform.'],
  ['Staff Backend Engineer, Core Platform', 'Meridian Cloud', 'Mexico; Colombia; Chile; Brazil; Argentina; Peru; Uruguay; Costa Rica; Spain; Portugal; Germany; Netherlands; Poland; Ireland; United Kingdom', 'remotive', 'TNP', 'bm', 'senior', true, 'Design the APIs and services our product teams build on, across timezones.'],
];
// Idade, em horas, das vagas que nao seguem a formula de buildJobs (as do mockup de termos a evitar).
const HOURS_AGO = new Map([
  [42, 50],
  [43, 3],
  [44, 27],
  [45, 30],
  [46, 29],
  [47, 14],
  [48, 27],
  [49, 6],
  [50, 20],
  [51, 40],
  [52, 9],
]);
const UNSCORED = new Set([39, 40, 41]);
const NOTIFIED = new Set([0, 1, 2, 5, 10]);

const SOURCES = [
  { slug: 'greenhouse', name: 'Greenhouse' },
  { slug: 'remotive', name: 'Remotive' },
  { slug: 'weworkremotely', name: 'We Work Remotely' },
];

// ---------------------------------------------------------------------------
// Scorer (mesmas regras de src/scoring/scorer.ts)

/** Descricao da vaga: sintetica e coerente com os dados dela. A frase extra (opcional) traz os termos a evitar. */
function describe(raw) {
  const [, , , , techs, kws, , remote, extra] = raw;
  const parts = [];
  if ([...techs].length) parts.push(`Stack: ${[...techs].map((c) => TECH[c]).join(', ')}.`);
  if ([...kws].length) parts.push(`Temas: ${[...kws].map((c) => KW[c]).join(', ')}.`);
  if (remote) parts.push('Remote position.');
  if (extra) parts.push(extra);
  return parts.join(' ');
}

// Casamento de termos (port de src/scoring/text.ts e de matchTerms em src/scoring/scorer.ts): palavra inteira,
// sem caixa nem acento. Diferencas que restam para o backend:
//  - a fixture nao decodifica entidades HTML (as descricoes daqui nao tem nenhuma);
//  - senioridade e remoto vem fixos em cada vaga, em vez de detectados no texto pelos matching.*Terms do perfil.

const foldText = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wholeWordFromSource = (source) => new RegExp(`(?<![\\p{L}\\p{N}])${source}(?![\\p{L}\\p{N}])`, 'u');
const wholeWord = (folded) => wholeWordFromSource(escapeRegExp(folded));

/** Hifen, espaco e nada intercambiaveis entre os segmentos; `lastSource` monta o ultimo. null = termo vazio. */
function flexibleSource(folded, lastSource) {
  const segments = folded.split(/[- ]+/).filter((segment) => segment.length > 0);
  const last = segments.pop();
  if (last === undefined) return null;
  return [...segments.map(escapeRegExp), lastSource(last)].join('[- ]?');
}

/** Como flexibleTermPattern: o fim aceita plural simples ("s"/"es"). */
function flexibleTermPattern(term) {
  const source = flexibleSource(foldText(term).trim(), (last) => `${escapeRegExp(last)}(?:e?s)?`);
  return source === null ? null : wholeWordFromSource(source);
}

// Grafias do mesmo nome, como SPELLING_VARIANTS em src/scoring/scoring-config.ts.
const SPELLING_VARIANTS = [['postgres', 'postgresql']];

/**
 * Termos do perfil (como salvos) que o texto cita. Outra grafia do mesmo nome so vale se nao estiver na lista,
 * para uma mencao nao contar duas vezes.
 */
function matchTerms(terms, text) {
  if (terms.length === 0) return [];
  const normalized = foldText(text);
  const listed = new Set(terms.map((term) => foldText(term).trim()));
  return terms.filter((term) => {
    const folded = foldText(term).trim();
    const group = SPELLING_VARIANTS.find((variants) => variants.includes(folded)) ?? [];
    const spellings = [term, ...group.filter((variant) => !listed.has(variant))];
    return spellings.some((spelling) => flexibleTermPattern(spelling)?.test(normalized) === true);
  });
}

// Termos a evitar (mesmas regras de src/scoring/avoid.ts): palavra inteira, sem caixa nem acento, so no
// titulo e na descricao. Acerto no titulo corta pela metade e so na descricao corta 20%, em sequencia
// (titulo primeiro, depois descricao; dentro de cada grupo, a ordem do perfil), arredondando a cada passo.

const AVOID_FACTORS = { title: 0.5, description: 0.8 };

function findAvoidHits(terms, job) {
  const title = foldText(job.title);
  const description = foldText(job.description);
  const seen = new Set();
  const inTitle = [];
  const inDescription = [];
  for (const term of terms) {
    const folded = foldText(term).trim();
    if (folded.length === 0 || seen.has(folded)) continue;
    seen.add(folded);
    const pattern = wholeWord(folded);
    if (pattern.test(title)) inTitle.push({ term, where: 'title' });
    else if (pattern.test(description)) inDescription.push({ term, where: 'description' });
  }
  return [...inTitle, ...inDescription];
}

/**
 * Variacoes de um termo (ja dobrado) no titulo, como variantFamily em src/scoring/title.ts: plural "s" e genero
 * `-or`/`-ora` e `-eiro`/`-eira`. `key` junta "engenheiro" e "engenheira" num termo so.
 */
function variantFamily(folded) {
  const eiro = /^(.+)eir[oa]$/.exec(folded);
  if (eiro) return { key: `${eiro[1]}eiro`, source: `${escapeRegExp(eiro[1])}eir(?:o|a)s?` };
  const or = /^(.+)or(?:a)?$/.exec(folded);
  if (or) return { key: `${or[1]}or`, source: `${escapeRegExp(or[1])}or(?:a|es|as|s)?` };
  const plural = folded.endsWith('r') ? '(?:es|s)?' : 's?';
  return { key: folded, source: `${escapeRegExp(folded)}${plural}` };
}

/**
 * Padroes pelos quais um termo (ja dobrado) casa no titulo: palavra inteira, com hifen, espaco e nada
 * intercambiaveis a partir do termo como foi escrito ("back-end" casa "Backend"; "backend" nao casa "Back-End"),
 * com as variacoes acima e as outras grafias do mesmo nome (aqui valem mesmo que tambem estejam no perfil).
 * Vazio quando o termo e so hifen/espaco.
 */
function titlePatterns(folded) {
  const group = SPELLING_VARIANTS.find((variants) => variants.includes(folded)) ?? [];
  return [folded, ...group.filter((variant) => variant !== folded)].flatMap((spelling) => {
    const source = flexibleSource(spelling, (last) => variantFamily(last).source);
    return source === null ? [] : [wholeWordFromSource(source)];
  });
}

/** Termos do perfil (como salvos) que o titulo cita. `checked` e false quando o perfil nao tem termo nenhum. */
function findTitleTerms(terms, job) {
  const title = foldText(job.title);
  const seen = new Set();
  const found = [];
  for (const term of terms) {
    const folded = foldText(term).trim();
    const patterns = titlePatterns(folded);
    if (patterns.length === 0) continue;
    const { key } = variantFamily(folded);
    if (seen.has(key)) continue;
    seen.add(key);
    if (patterns.some((pattern) => pattern.test(title))) found.push(term);
  }
  return { checked: seen.size > 0, found };
}

function applyAvoidPenalty(base, hits) {
  let running = base;
  const applied = hits.map((hit) => {
    const next = Math.round(running * AVOID_FACTORS[hit.where]);
    const points = running - next;
    running = next;
    return { ...hit, points };
  });
  return { score: running, hits: applied };
}

function scoreJob(job, profile) {
  const { weights } = profile;
  const breakdown = [];
  const push = (criterion, score, weight, detail) => {
    breakdown.push({ criterion, score, weight, contribution: score * weight, detail });
  };

  if (profile.stack.length > 0) {
    const matched = matchTerms(profile.stack, job.text);
    // Saturada em 5 como o backend (src/scoring/scorer.ts): `min(1, acertos / min(tecnologias do perfil, 5))`.
    push(
      'stack',
      Math.min(1, matched.length / Math.min(profile.stack.length, 5)),
      weights.stack,
      `${String(matched.length)}/${String(profile.stack.length)} techs${matched.length > 0 ? `: ${matched.join(', ')}` : ''}`,
    );
  }
  if (profile.keywords.length > 0) {
    const matched = matchTerms(profile.keywords, job.text);
    push(
      'keywords',
      matched.length / profile.keywords.length,
      weights.keywords,
      `${String(matched.length)}/${String(profile.keywords.length)} keywords${matched.length > 0 ? `: ${matched.join(', ')}` : ''}`,
    );
  }
  if (profile.seniority !== null) {
    const detected = job.seniority; // 'junior' | 'mid' | 'senior' | null
    // Espelha o backend (issue #85): nivel vizinho (junior<->mid, mid<->senior) vale metade.
    const levels = ['junior', 'mid', 'senior'];
    const adjacent =
      detected !== null && Math.abs(levels.indexOf(detected) - levels.indexOf(profile.seniority)) === 1;
    const score =
      detected === null
        ? profile.matching.unknownSeniorityScore
        : detected === profile.seniority
          ? 1
          : adjacent
            ? 0.5
            : 0;
    push(
      'seniority',
      score,
      weights.seniority,
      `perfil: ${profile.seniority}; vaga: ${detected ?? 'n/d'}${adjacent ? ' (nível vizinho, vale metade)' : ''}`,
    );
  }
  if (profile.remote !== null) {
    push(
      'remote',
      job.remote === profile.remote ? 1 : 0,
      weights.remote,
      `perfil: ${profile.remote ? 'remoto' : 'presencial'}; vaga: ${job.remote ? 'remoto' : 'presencial/n-d'}`,
    );
  }

  const totalWeight = breakdown.reduce((acc, i) => acc + i.weight, 0);
  const totalContribution = breakdown.reduce((acc, i) => acc + i.contribution, 0);
  const base = totalWeight === 0 ? 0 : Math.round((totalContribution / totalWeight) * 100);

  // Sem acertos o item `avoid` nao existe (o breakdown pode ficar vazio, como no backend).
  let score = base;
  const avoidHits = findAvoidHits(profile.avoid, job);
  if (avoidHits.length > 0) {
    const applied = applyAvoidPenalty(base, avoidHits);
    score = applied.score;
    breakdown.push({
      criterion: 'avoid',
      score: base === 0 ? 1 : score / base,
      weight: 0,
      contribution: 0,
      detail: applied.hits.map((h) => `${h.term} (${h.where === 'title' ? 'título' : 'descrição'})`).join(', '),
      base,
      hits: applied.hits,
    });
  }

  // Filtro de titulo (mesmas regras de src/scoring/title.ts), DEPOIS dos cortes de termos a evitar:
  // o titulo precisa citar ao menos um termo do perfil (tecnologias, depois palavras-chave), palavra
  // inteira com plural e genero (ver titlePatterns) e sem caixa nem acento; senao a nota e multiplicada por matching.titleFactor. Sem nenhum
  // termo no perfil o filtro nao existe e o item nao e emitido. O item vem por ultimo.
  const gateTerms = findTitleTerms([...profile.stack, ...profile.keywords], job);
  if (gateTerms.checked) {
    const before = score;
    const passes = gateTerms.found.length > 0;
    if (!passes) score = Math.round(before * profile.matching.titleFactor);
    breakdown.push({
      criterion: 'title',
      score: passes || before === 0 ? 1 : score / before,
      weight: 0,
      contribution: 0,
      detail: passes ? `título: ${gateTerms.found.join(', ')}` : 'título sem termos do perfil',
      before,
      terms: gateTerms.found,
      factor: profile.matching.titleFactor,
    });
  }
  return { score, breakdown };
}

// ---------------------------------------------------------------------------
// Montagem das vagas

function buildJobs(now, _profile) {
  return RAW_JOBS.map((raw, i) => {
    const [title, company, location, source, , , seniority, remote] = raw;
    const description = describe(raw);
    // i=0 chega ha 25 min; a partir dai, ~7h entre uma vaga e outra (cobre ~12 dias).
    const ageMs = HOURS_AGO.has(i)
      ? HOURS_AGO.get(i) * HOUR_MS + 20 * MINUTE_MS
      : (i * 7 + ((i * i) % 5) * 2) * HOUR_MS + ((i * 13) % 50 + 25) * MINUTE_MS;
    const firstSeen = new Date(now - ageMs);
    const slug = company.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return {
      source, // interno: filtro ?source= e /stats
      seniority,
      remote,
      unscored: UNSCORED.has(i),
      title,
      description,
      text: [title, description, location ?? ''].join(' '),
      job: {
        id: `fx-${String(i + 1).padStart(3, '0')}`,
        title,
        company,
        url: `https://jobs.example.com/${slug}/${String(1000 + i)}`,
        location,
        score: null,
        scoreBreakdown: null,
        firstSeenAt: firstSeen.toISOString(),
        notifiedAt: NOTIFIED.has(i) ? new Date(firstSeen.getTime() + 5 * MINUTE_MS).toISOString() : null,
      },
    };
  });
}

/** Pontua as vagas ainda nao pontuadas na carga inicial; um PUT /profile re-pontua todas (como o rescoreAllJobs). */
function rescore(entries, profile, { includeUnscored }) {
  let count = 0;
  for (const e of entries) {
    if (e.unscored && !includeUnscored) continue;
    const { score, breakdown } = scoreJob(e, profile);
    e.job.score = score;
    e.job.scoreBreakdown = breakdown;
    count += 1;
  }
  return count;
}

// ---------------------------------------------------------------------------
// Stats (mesmo formato do backend, derivado das vagas)

const BUCKETS = [
  { bucket: '0-19', min: 0, max: 20 },
  { bucket: '20-39', min: 20, max: 40 },
  { bucket: '40-59', min: 40, max: 60 },
  { bucket: '60-79', min: 60, max: 80 },
  { bucket: '80-100', min: 80, max: 101 },
];

function buildStats(entries) {
  const jobs = entries.map((e) => e.job);
  const byDayMap = new Map();
  for (const j of jobs) {
    const day = j.firstSeenAt.slice(0, 10); // data UTC
    byDayMap.set(day, (byDayMap.get(day) ?? 0) + 1);
  }
  return {
    total: jobs.length,
    notified: jobs.filter((j) => j.notifiedAt !== null).length,
    byScoreBucket: BUCKETS.map(({ bucket, min, max }) => ({
      bucket,
      count: jobs.filter((j) => j.score !== null && j.score >= min && j.score < max).length,
    })),
    bySource: SOURCES.map(({ slug }) => ({
      source: slug,
      count: entries.filter((e) => e.source === slug).length,
    })),
    byDay: [...byDayMap.entries()]
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

function emptyStats() {
  return {
    total: 0,
    notified: 0,
    byScoreBucket: BUCKETS.map(({ bucket }) => ({ bucket, count: 0 })),
    bySource: SOURCES.map(({ slug }) => ({ source: slug, count: 0 })),
    byDay: [],
  };
}

function buildSources(now) {
  return SOURCES.map(({ slug, name }, i) => ({
    id: `src-${slug}`,
    slug,
    name,
    enabled: true,
    createdAt: new Date(now - 30 * 24 * HOUR_MS).toISOString(),
    updatedAt: new Date(now - (i + 1) * HOUR_MS).toISOString(),
    lastRunAt: new Date(now - (i + 1) * HOUR_MS).toISOString(),
    lastRunStatus: 'success',
    lastRunDurationMs: 1800 + i * 950,
  }));
}

// ---------------------------------------------------------------------------
// Servidor

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function intParam(value, fallback, min, max) {
  const n = Number.parseInt(value ?? '', 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function startFixtureApi({ port = 3999 } = {}) {
  const now = Date.now();
  let profile = defaultProfile();
  const entries = buildJobs(now, profile);
  rescore(entries, profile, { includeUnscored: false });
  const sources = buildSources(now);
  let mode = 'ok';
  let boardsVariant = 'ok';
  const timers = new Set();

  const send = (res, status, body) => {
    if (res.destroyed || res.writableEnded) return;
    res.writeHead(status, { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };

  const route = async (req, res, url, currentMode) => {
    const empty = currentMode === 'empty';

    if (req.method === 'GET' && url.pathname === '/jobs') {
      const q = url.searchParams;
      const page = intParam(q.get('page'), 1, 1, Number.MAX_SAFE_INTEGER);
      const pageSize = intParam(q.get('pageSize'), 20, 1, 100);
      if (empty) return send(res, 200, { data: [], total: 0, page, pageSize });

      const minScoreRaw = Number.parseInt(q.get('minScore') ?? '', 10);
      const minScore = Number.isNaN(minScoreRaw) ? null : minScoreRaw;
      const source = q.get('source');
      const stack = (q.get('stack') ?? '').toLowerCase();

      // como o Prisma: `score >= minScore` descarta score nulo mesmo com minScore=0.
      const filtered = entries
        .filter((e) => {
          if (minScore !== null && (e.job.score === null || e.job.score < minScore)) return false;
          if (source && e.source !== source) return false;
          if (stack && !e.text.toLowerCase().includes(stack)) return false;
          return true;
        })
        .map((e) => e.job)
        .sort((a, b) => {
          if (a.score === null && b.score === null) return b.firstSeenAt.localeCompare(a.firstSeenAt);
          if (a.score === null) return 1;
          if (b.score === null) return -1;
          return b.score - a.score || b.firstSeenAt.localeCompare(a.firstSeenAt);
        });
      const start = (page - 1) * pageSize;
      return send(res, 200, {
        data: filtered.slice(start, start + pageSize),
        total: filtered.length,
        page,
        pageSize,
      });
    }

    const byId = /^\/jobs\/([^/]+)$/.exec(url.pathname);
    if (req.method === 'GET' && byId) {
      const found = empty ? undefined : entries.find((e) => e.job.id === byId[1]);
      return found ? send(res, 200, found.job) : send(res, 404, { error: 'vaga não encontrada' });
    }

    if (req.method === 'GET' && url.pathname === '/stats') {
      return send(res, 200, empty ? emptyStats() : buildStats(entries));
    }

    if (req.method === 'GET' && url.pathname === '/sources') {
      return send(res, 200, sources);
    }

    if (req.method === 'GET' && url.pathname === '/sources/greenhouse/boards') {
      if (boardsVariant === 'falha') return send(res, 500, { error: 'erro interno simulado (fixture)' });
      if (boardsVariant === 'pendente') {
        const timer = setTimeout(() => {
          timers.delete(timer);
          send(res, 200, buildBoards('ok', Date.now()));
        }, SLOW_DELAY_MS);
        timers.add(timer);
        return undefined;
      }
      return send(res, 200, empty ? [] : buildBoards(boardsVariant, Date.now()));
    }

    if (req.method === 'GET' && url.pathname === '/profile') {
      return send(res, 200, profile);
    }

    if (req.method === 'PUT' && url.pathname === '/profile') {
      let next;
      try {
        next = parseProfile(JSON.parse(await readBody(req)));
      } catch (err) {
        return send(res, 400, { error: err instanceof SyntaxError ? 'JSON inválido' : String(err.message) });
      }
      // Como o backend: se so a lista de empresas mudou, as notas nao mudam e nada e re-pontuado (rescored 0).
      const stable = (p) =>
        JSON.stringify({ ...p, greenhouseCompanies: null }, (_, v) =>
          v !== null && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
            : v,
        );
      const scoringChanged = stable(next) !== stable(profile);
      profile = next;
      const rescored = scoringChanged ? rescore(entries, profile, { includeUnscored: true }) : 0;
      return send(res, 200, { profile, rescored: empty ? 0 : rescored });
    }

    return send(res, 404, { error: 'rota não encontrada' });
  };

  const server = createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS);
      res.end();
      return;
    }
    const url = new URL(req.url ?? '/', 'http://fixture.local');
    const currentMode = mode;

    if (currentMode === 'error') {
      send(res, 500, { error: 'erro interno simulado (fixture)' });
      return;
    }

    const run = () => {
      route(req, res, url, currentMode).catch((err) => {
        send(res, 500, { error: String(err) });
      });
    };

    if (currentMode === 'slow') {
      const timer = setTimeout(() => {
        timers.delete(timer);
        run();
      }, SLOW_DELAY_MS);
      timers.add(timer);
      return;
    }
    run();
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => {
      server.off('error', reject);
      resolve({
        port,
        setMode(next) {
          if (!MODES.includes(next)) {
            throw new Error(`modo inválido: ${String(next)} (use ${MODES.join(' | ')})`);
          }
          mode = next;
        },
        setBoards(next) {
          if (!BOARD_VARIANTS.includes(next)) {
            throw new Error(`variante inválida: ${String(next)} (use ${BOARD_VARIANTS.join(' | ')})`);
          }
          boardsVariant = next;
        },
        close() {
          for (const t of timers) clearTimeout(t);
          timers.clear();
          return new Promise((done) => {
            server.close(() => {
              done();
            });
            server.closeAllConnections();
          });
        },
      });
    });
  });
}

// Execucao direta: node scripts/fixture-api.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number.parseInt(process.env.FIXTURE_PORT ?? '3999', 10);
  const initialMode = process.env.FIXTURE_MODE ?? 'ok';
  const api = await startFixtureApi({ port });
  api.setMode(initialMode);
  api.setBoards(process.env.FIXTURE_BOARDS ?? 'ok');
  console.log(`fixture API em http://localhost:${String(port)} (modo: ${initialMode})`);
  const stop = () => {
    void api.close().then(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
