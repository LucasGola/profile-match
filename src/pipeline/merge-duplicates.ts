import { splitCountrySuffix } from './country.js';
import { computeDedupeHash, mergeLocations } from './dedupe.js';

/** Vaga como está no banco, com os campos necessários para planejar a fusão. */
export interface StoredJob {
  id: string;
  title: string;
  company: string;
  location: string | null;
  description: string | null;
  dedupeHash: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  notifiedAt: Date | null;
}

/** Valores finais da vaga que sobrevive de um grupo. */
export interface SurvivorData {
  title: string;
  location: string | null;
  description: string | null;
  firstSeenAt: Date;
  lastSeenAt: Date;
  notifiedAt: Date | null;
  dedupeHash: string;
}

export interface MergeGroup {
  /** Novo hash (empresa + título normalizados) compartilhado pelo grupo. */
  dedupeHash: string;
  company: string;
  title: string;
  /** Quantidade de linhas do grupo, sobrevivente incluída. */
  size: number;
  survivorId: string;
  loserIds: string[];
  /** Valores finais do sobrevivente. */
  data: SurvivorData;
  /** false quando o sobrevivente já está exatamente como `data` (nada a gravar). */
  changed: boolean;
}

function earliest(dates: (Date | null)[]): Date | null {
  let result: Date | null = null;
  for (const date of dates) {
    if (date && (!result || date < result)) result = date;
  }
  return result;
}

function latest(dates: Date[]): Date {
  return dates.reduce((a, b) => (b > a ? b : a));
}

function sameDate(a: Date | null, b: Date | null): boolean {
  return a?.getTime() === b?.getTime();
}

function compareOldestFirst(a: StoredJob, b: StoredJob): number {
  const byDate = a.firstSeenAt.getTime() - b.firstSeenAt.getTime();
  if (byDate !== 0) return byDate;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Planeja a fusão das vagas duplicadas já gravadas (lógica pura, sem banco).
 *
 * Aplica a extração de país no título, calcula o novo hash e agrupa. De cada
 * grupo sobrevive a linha mais antiga (empate: menor id), que recebe o título
 * sem o país, as localizações juntas, o primeiro/último avistamento do grupo,
 * o `notifiedAt` mais antigo (para não renotificar o que já foi avisado) e a
 * descrição de outro membro se a dela for nula. Todo grupo, mesmo de uma só
 * linha, passa para o novo hash: sem isso a próxima coleta reinseriria tudo.
 *
 * Idempotente: sobre o resultado de uma execução, `changed` é false em todos
 * os grupos e `loserIds` fica vazio.
 */
export function planMerge(rows: StoredJob[]): MergeGroup[] {
  const byHash = new Map<string, { row: StoredJob; title: string; location: string | null }[]>();
  for (const row of rows) {
    const { title, location } = splitCountrySuffix({ title: row.title, location: row.location });
    const dedupeHash = computeDedupeHash({ company: row.company, title });
    const members = byHash.get(dedupeHash) ?? [];
    members.push({ row, title, location });
    byHash.set(dedupeHash, members);
  }

  const groups: MergeGroup[] = [];
  for (const [dedupeHash, members] of byHash) {
    members.sort((a, b) => compareOldestFirst(a.row, b.row));
    const [survivor, ...losers] = members;
    if (!survivor) continue;

    const data: SurvivorData = {
      title: survivor.title,
      location: mergeLocations(...members.map((member) => member.location)),
      description:
        survivor.row.description ?? members.find((m) => m.row.description)?.row.description ?? null,
      firstSeenAt: earliest(members.map((m) => m.row.firstSeenAt)) ?? survivor.row.firstSeenAt,
      lastSeenAt: latest(members.map((m) => m.row.lastSeenAt)),
      notifiedAt: earliest(members.map((m) => m.row.notifiedAt)),
      dedupeHash,
    };

    const current = survivor.row;
    const changed =
      losers.length > 0 ||
      current.title !== data.title ||
      current.location !== data.location ||
      current.description !== data.description ||
      current.dedupeHash !== data.dedupeHash ||
      !sameDate(current.firstSeenAt, data.firstSeenAt) ||
      !sameDate(current.lastSeenAt, data.lastSeenAt) ||
      !sameDate(current.notifiedAt, data.notifiedAt);

    groups.push({
      dedupeHash,
      company: current.company,
      title: data.title,
      size: members.length,
      survivorId: current.id,
      loserIds: losers.map((loser) => loser.row.id),
      data,
      changed,
    });
  }
  return groups;
}
