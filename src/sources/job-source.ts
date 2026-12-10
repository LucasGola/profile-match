import type { NormalizedJob } from '../pipeline/job.schema.js';

/** Resultado da última tentativa de coleta de um board (fontes que agregam vários). */
export interface BoardResult {
  /** Identificador do board na fonte (ex.: "vtex" no Greenhouse). */
  boardToken: string;
  /** `ok`: board respondeu; `not_found`: sem página de vagas (HTTP 404); `error`: demais falhas. */
  status: 'ok' | 'not_found' | 'error';
  /** Vagas do board antes de qualquer filtro; só é número quando o status é `ok`. */
  jobCount: number | null;
}

/**
 * Contrato comum a todas as fontes de vagas.
 *
 * Cada fonte encapsula seu próprio protocolo (API JSON, RSS, etc.) e é
 * responsável por buscar e normalizar suas vagas para o schema canônico.
 * Adicionar uma nova fonte = implementar esta interface e registrá-la no
 * registry — sem tocar no resto do sistema.
 */
export interface JobSource {
  /** Identificador estável usado no banco e nos logs (ex.: "remotive"). */
  readonly slug: string;

  /** Nome legível da fonte (ex.: "Remotive"). */
  readonly name: string;

  /**
   * Busca e normaliza as vagas da fonte.
   *
   * Deve lançar em caso de falha de coleta (rede, formato inesperado);
   * o isolamento entre fontes é responsabilidade de quem orquestra a coleta.
   */
  fetch(): Promise<NormalizedJob[]>;

  /**
   * Opcional: como `fetch()`, mas devolve também o resultado de cada board
   * consultado. Quando existe, o processador usa este método no lugar de
   * `fetch()` e registra os boards.
   */
  fetchReport?(): Promise<{ jobs: NormalizedJob[]; boards: BoardResult[] }>;
}
