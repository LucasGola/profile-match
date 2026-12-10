import { logger } from '../../logger.js';
import { normalizedJobSchema, type NormalizedJob } from '../../pipeline/job.schema.js';
import type { BoardResult, JobSource } from '../job-source.js';
import { loadProfile } from '../../scoring/profile.js';
import { decodeHtmlEntities } from '../../scoring/text.js';
import type { GreenhouseCompany } from './companies.js';

const GREENHOUSE_API_URL = 'https://boards-api.greenhouse.io/v1/boards';

/** Formato bruto de uma vaga no board do Greenhouse (campos relevantes). */
interface GreenhouseJob {
  title?: string;
  absolute_url?: string;
  company_name?: string;
  location?: { name?: string };
  /** Corpo da vaga: HTML com as entidades escapadas uma vez (só vem com `?content=true`). */
  content?: string;
}

interface GreenhouseResponse {
  jobs?: GreenhouseJob[];
}

/** Resposta HTTP não-2xx de um board; o `status` distingue 404 (sem board) de outras falhas. */
class GreenhouseBoardError extends Error {
  constructor(
    readonly boardToken: string,
    readonly status: number,
  ) {
    super(`board ${boardToken} respondeu ${String(status)}`);
    this.name = 'GreenhouseBoardError';
  }
}

/**
 * Coletor do Greenhouse — agrega os boards públicos de várias empresas.
 * Pede `?content=true` para receber também a descrição de cada vaga.
 *
 * Cada board é buscado de forma isolada: um board indisponível (404, comum
 * para empresas que usam outro ATS) é logado e ignorado, sem afetar os demais.
 * A lista de empresas vem do perfil (`greenhouseCompanies`), lida a cada
 * `fetch()` — uma alteração salva vale na próxima coleta, sem reiniciar o
 * worker. Também pode ser injetada no construtor (lista fixa ou função).
 */
export class GreenhouseSource implements JobSource {
  readonly slug = 'greenhouse';
  readonly name = 'Greenhouse';

  private readonly timeoutMs: number;
  private readonly getCompanies: () => GreenhouseCompany[];

  constructor(
    opts: {
      timeoutMs?: number;
      companies?: GreenhouseCompany[] | (() => GreenhouseCompany[]);
    } = {},
  ) {
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    const companies = opts.companies;
    this.getCompanies =
      typeof companies === 'function'
        ? companies
        : companies
          ? () => companies
          : () => loadProfile().greenhouseCompanies;
  }

  async fetch(): Promise<NormalizedJob[]> {
    return (await this.fetchReport()).jobs;
  }

  /**
   * Busca as vagas e devolve também o resultado de cada board: `ok` (com a
   * contagem bruta de vagas, antes da normalização), `not_found` (HTTP 404) ou
   * `error` (qualquer outra falha).
   */
  async fetchReport(): Promise<{ jobs: NormalizedJob[]; boards: BoardResult[] }> {
    const companies = this.getCompanies();
    if (companies.length === 0) {
      logger.info(
        { source: this.slug },
        'nenhuma empresa do Greenhouse configurada; nada a coletar',
      );
      return { jobs: [], boards: [] };
    }

    const jobs: NormalizedJob[] = [];
    const boards: BoardResult[] = [];

    for (const company of companies) {
      try {
        const raw = await this.fetchBoard(company);
        jobs.push(...this.normalize(raw, company));
        boards.push({ boardToken: company.boardToken, status: 'ok', jobCount: raw.length });
      } catch (err) {
        const notFound = err instanceof GreenhouseBoardError && err.status === 404;
        boards.push({
          boardToken: company.boardToken,
          status: notFound ? 'not_found' : 'error',
          jobCount: null,
        });
        logger.warn(
          { source: this.slug, company: company.boardToken, err },
          'board do Greenhouse indisponível; ignorando',
        );
      }
    }

    return { jobs, boards };
  }

  private async fetchBoard(company: GreenhouseCompany): Promise<GreenhouseJob[]> {
    // `content=true` faz a API incluir o corpo da vaga; sem ele só vem o título.
    const url = `${GREENHOUSE_API_URL}/${company.boardToken}/jobs?content=true`;
    const response = await globalThis.fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new GreenhouseBoardError(company.boardToken, response.status);
    }

    const body = (await response.json()) as GreenhouseResponse;
    return body.jobs ?? [];
  }

  /** Mapeia e valida as vagas de um board; descarta (com log) as inválidas. */
  normalize(jobs: GreenhouseJob[], company: GreenhouseCompany): NormalizedJob[] {
    const result: NormalizedJob[] = [];

    for (const job of jobs) {
      const parsed = normalizedJobSchema.safeParse({
        title: job.title,
        company: job.company_name ?? company.name,
        url: job.absolute_url,
        location: job.location?.name?.trim() || null,
        // O `content` vem com as entidades escapadas uma vez; decodificar uma vez
        // devolve o HTML normal (mesmo formato da Remotive). O scorer decodifica
        // de novo ao casar, então não é preciso remover as tags aqui.
        description: job.content ? decodeHtmlEntities(job.content).trim() || null : null,
      });

      if (parsed.success) {
        result.push(parsed.data);
      } else {
        logger.warn(
          {
            source: this.slug,
            company: company.boardToken,
            url: job.absolute_url,
            issues: parsed.error.issues,
          },
          'vaga descartada na normalização',
        );
      }
    }

    return result;
  }
}
