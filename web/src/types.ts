export type Seniority = 'junior' | 'mid' | 'senior';

export interface Weights {
  stack: number;
  seniority: number;
  remote: number;
  keywords: number;
}

export interface SeniorityTerms {
  senior: string[];
  mid: string[];
  junior: string[];
}

export interface Matching {
  fuzzyThreshold: number;
  unknownSeniorityScore: number;
  seniorityTerms: SeniorityTerms;
  remoteTerms: string[];
  /** Multiplicador da nota final quando o título não cita nada do perfil (0,7 = a nota cai 30%). */
  titleFactor: number;
}

/** Empresa buscada no Greenhouse: `boardToken` é o trecho que vem depois de greenhouse.io/ (minúsculas). */
export interface GreenhouseCompany {
  name: string;
  boardToken: string;
}

/** Resultado da última coleta de um board do Greenhouse (`GET /sources/greenhouse/boards`). */
export type GreenhouseBoardStatus = 'ok' | 'not_found' | 'error';

export interface GreenhouseBoard {
  boardToken: string;
  /** `ok`: o board respondeu; `not_found`: o Greenhouse não tem página de vagas com esse token; `error`: o Greenhouse não respondeu ou deu erro. */
  status: GreenhouseBoardStatus;
  /** Vagas do quadro da empresa antes do filtro de nota. Só vem número quando `status` é `ok`. */
  jobCount: number | null;
  /** Quando a coleta olhou esse board (ISO). */
  checkedAt: string;
}

export interface Profile {
  stack: string[];
  seniority: Seniority | null;
  keywords: string[];
  /** Termos a evitar: vaga que cita um deles perde pontos (normalizados: trim e minúsculas). */
  avoid: string[];
  remote: boolean | null;
  weights: Weights;
  matching: Matching;
  /** Empresas que a coleta do Greenhouse busca. Lista vazia: o Greenhouse não é coletado. */
  greenhouseCompanies: GreenhouseCompany[];
}

export type Criterion = 'stack' | 'keywords' | 'seniority' | 'remote';

/** Item ponderado do scoreBreakdown: um dos quatro critérios. */
export interface CriterionItem {
  criterion: Criterion;
  score: number;
  weight: number;
  contribution: number;
  detail: string;
}

export interface AvoidHit {
  /** O termo como está salvo no perfil. */
  term: string;
  where: 'title' | 'description';
  /** Pontos que este acerto tirou da nota. */
  points: number;
}

/**
 * Termos a evitar: só vem quando há acerto. Não é critério (peso e contribuição 0), então fica fora
 * das contas de pontos. A nota da vaga é `base` menos a soma dos `points` dos acertos.
 */
export interface AvoidItem {
  criterion: 'avoid';
  score: number;
  weight: 0;
  contribution: 0;
  detail: string;
  /** Nota antes dos cortes. */
  base: number;
  /** Na ordem em que os cortes foram aplicados. */
  hits: AvoidHit[];
}

/**
 * Filtro de título: só vem quando o perfil tem ao menos uma tecnologia ou palavra-chave, e vagas
 * antigas não têm. Não é critério (peso e contribuição 0). Vem por último no `scoreBreakdown`, depois
 * do item `avoid`. A nota da vaga é `before` se `terms` não é vazio, senão `round(before * factor)`.
 */
export interface TitleItem {
  criterion: 'title';
  /** Nota final dividida por `before`; 1 quando o título passa ou `before` é 0. */
  score: number;
  weight: 0;
  contribution: 0;
  detail: string;
  /** Nota antes do filtro, já depois dos cortes de termos a evitar. */
  before: number;
  /** Termos do perfil que o título cita, como foram salvos. Vazio: a nota foi cortada. */
  terms: string[];
  /** Multiplicador aplicado quando o título não cita nada do perfil. */
  factor: number;
}

export type BreakdownItem = CriterionItem | AvoidItem | TitleItem;

export interface Job {
  id: string;
  title: string;
  company: string;
  url: string;
  location: string | null;
  score: number | null;
  scoreBreakdown: BreakdownItem[] | null;
  firstSeenAt: string;
  notifiedAt: string | null;
}

export interface JobsResponse {
  data: Job[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Stats {
  total: number;
  notified: number;
  byScoreBucket: { bucket: string; count: number }[];
  bySource: { source: string; count: number }[];
  byDay: { date: string; count: number }[];
}
