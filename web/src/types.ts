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
}

/** Empresa buscada no Greenhouse: `boardToken` é o trecho que vem depois de greenhouse.io/ (minúsculas). */
export interface GreenhouseCompany {
  name: string;
  boardToken: string;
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

export type BreakdownItem = CriterionItem | AvoidItem;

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
