/**
 * Tipos e valores default da configuração de scoring.
 *
 * Ficam num módulo próprio (sem dependências) para serem compartilhados entre
 * o schema do perfil (`profile.ts`) e o motor (`scorer.ts`) sem ciclo.
 */

export interface ScoreWeights {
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

export interface MatchingConfig {
  /**
   * Ignorado desde a issue #93 (o casamento de stack e keywords é de palavra
   * inteira, sem fuzzy). Continua no schema só para perfis salvos não deixarem
   * de validar.
   */
  fuzzyThreshold: number;
  /** Nota (0..1) quando a senioridade da vaga não é identificada. */
  unknownSeniorityScore: number;
  /** Termos que identificam cada nível de senioridade no texto. */
  seniorityTerms: SeniorityTerms;
  /** Termos que identificam uma vaga remota. */
  remoteTerms: string[];
  /** Fator aplicado à nota quando o título não cita nenhum termo de stack nem palavra-chave do perfil (1 = desliga). */
  titleFactor: number;
}

/**
 * Nota (0..1) do critério de senioridade quando a vaga está um nível acima ou
 * abaixo do perfil (junior↔mid, mid↔senior). Dois níveis de distância
 * (junior↔senior) continua 0 e o mesmo nível continua 1 (issue #85).
 */
export const ADJACENT_SENIORITY_SCORE = 0.5;

/**
 * Quantas techs da stack bastam para a nota máxima do critério de stack: a nota
 * é `min(1, casadas / min(total, STACK_SATURATION))`. Sem isso, uma vaga que cita
 * 5 techs de um perfil com 12 ficava com 42% do critério e a escala nunca chegava
 * perto de 100 (issue #93). Constante do código, não um campo do perfil.
 */
export const STACK_SATURATION = 5;

/** Pesos default: stack domina; keywords é o desempate mais fraco. */
export const DEFAULT_WEIGHTS: ScoreWeights = {
  stack: 5,
  seniority: 2,
  remote: 2,
  keywords: 1,
};

export const DEFAULT_SENIORITY_TERMS: SeniorityTerms = {
  senior: ['senior', 'sênior', 'sr', 'lead', 'staff', 'principal'],
  mid: ['pleno', 'mid', 'mid-level', 'intermediate', 'intermediário'],
  junior: ['junior', 'júnior', 'jr', 'intern', 'trainee', 'estágio', 'estagiario', 'estagiaria'],
};

/**
 * Híbrido fica de fora de propósito: exige presença no escritório, então não é
 * remoto. "Remote or hybrid" continua remoto pela menção explícita a "remote".
 */
export const DEFAULT_REMOTE_TERMS: string[] = [
  'remote',
  'remoto',
  'anywhere',
  'worldwide',
  'home office',
  'home-office',
  'distributed',
];

export const DEFAULT_MATCHING: MatchingConfig = {
  fuzzyThreshold: 0.3,
  unknownSeniorityScore: 0.5,
  seniorityTerms: DEFAULT_SENIORITY_TERMS,
  remoteTerms: DEFAULT_REMOTE_TERMS,
  titleFactor: 0.7,
};

/**
 * Grafias diferentes do mesmo nome (issue #103), usadas no casamento de `stack`
 * e `keywords` e no filtro de título. No casamento de `stack` e `keywords`, uma
 * grafia só vale pela outra quando a outra não está na mesma lista, para uma
 * única menção não contar duas vezes; o filtro de título não conta termos, então
 * ali vale sempre. De propósito não são
 * sinônimos (js/javascript etc.): agrupar sinônimos foi medido e descartado na
 * #93, e `nodejs`/`node.js` na #103 (contagem dupla com `node`).
 */
export const SPELLING_VARIANTS: string[][] = [['postgres', 'postgresql']];
