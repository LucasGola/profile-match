import { describe, expect, it } from 'vitest';
import { computeDedupeHash } from './dedupe.js';
import { planMerge, type StoredJob } from './merge-duplicates.js';

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

let seq = 0;
function row(over: Partial<StoredJob> = {}): StoredJob {
  seq += 1;
  const base: StoredJob = {
    id: `id${String(seq).padStart(3, '0')}`,
    title: 'Backend Engineer',
    company: 'Acme',
    location: null,
    description: null,
    dedupeHash: `antigo-${seq}`,
    firstSeenAt: day(1),
    lastSeenAt: day(1),
    notifiedAt: null,
  };
  return { ...base, ...over };
}

describe('planMerge', () => {
  it('uma linha sozinha também ganha o novo hash', () => {
    const only = row({ title: 'SRE' });
    const [group] = planMerge([only]);
    expect(group?.data.dedupeHash).toBe(computeDedupeHash({ company: 'Acme', title: 'SRE' }));
    expect(group?.changed).toBe(true);
    expect(group?.loserIds).toEqual([]);
    expect(group?.size).toBe(1);
  });

  it('agrupa cópias por empresa + título normalizados e sobrevive a mais antiga', () => {
    const newer = row({ firstSeenAt: day(5), lastSeenAt: day(9) });
    const older = row({ title: 'BackendEngineer', firstSeenAt: day(2), lastSeenAt: day(3) });
    const groups = planMerge([newer, older]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.survivorId).toBe(older.id);
    expect(groups[0]?.loserIds).toEqual([newer.id]);
    expect(groups[0]?.data.firstSeenAt).toEqual(day(2));
    expect(groups[0]?.data.lastSeenAt).toEqual(day(9));
  });

  it('empate em firstSeenAt: sobrevive o menor id', () => {
    const b = row({ id: 'b' });
    const a = row({ id: 'a' });
    expect(planMerge([b, a])[0]?.survivorId).toBe('a');
  });

  it('tira o país do título, junta as localizações e substitui a genérica', () => {
    const mexico = row({
      title: 'Senior Software Engineer (Mexico)',
      location: 'Anywhere in the World',
      firstSeenAt: day(1),
    });
    const brazil = row({
      title: 'Senior Software Engineer (Brazil)',
      location: 'Anywhere in the World',
      firstSeenAt: day(2),
    });
    const [group] = planMerge([brazil, mexico]);
    expect(group?.data.title).toBe('Senior Software Engineer');
    expect(group?.data.location).toBe('Mexico; Brazil');
    expect(group?.loserIds).toEqual([brazil.id]);
  });

  it('junta localizações do Greenhouse em ordem de aparição, sem repetir', () => {
    const rows = [
      'Spain (Madrid - Hybrid)',
      'Portugal (Lisbon - Hybrid)',
      'Spain (Madrid - Hybrid)',
    ].map((location, i) =>
      row({ title: 'Privacy Manager', company: 'Wellhub', location, firstSeenAt: day(i + 1) }),
    );
    expect(planMerge(rows)[0]?.data.location).toBe(
      'Spain (Madrid - Hybrid); Portugal (Lisbon - Hybrid)',
    );
  });

  it('notifiedAt: o mais antigo não nulo do grupo (evita renotificar)', () => {
    const survivor = row({ firstSeenAt: day(1), notifiedAt: null });
    const early = row({ firstSeenAt: day(2), notifiedAt: day(4) });
    const late = row({ firstSeenAt: day(3), notifiedAt: day(8) });
    expect(planMerge([late, survivor, early])[0]?.data.notifiedAt).toEqual(day(4));
  });

  it('notifiedAt continua nulo se ninguém do grupo foi notificado', () => {
    expect(planMerge([row(), row()])[0]?.data.notifiedAt).toBeNull();
  });

  it('descrição: mantém a do sobrevivente; se nula, pega a de outro membro', () => {
    const withDesc = row({ firstSeenAt: day(1), description: 'do sobrevivente' });
    const other = row({ firstSeenAt: day(2), description: 'de outro' });
    expect(planMerge([withDesc, other])[0]?.data.description).toBe('do sobrevivente');

    const noDesc = row({ firstSeenAt: day(1), description: null });
    expect(planMerge([noDesc, other])[0]?.data.description).toBe('de outro');
  });

  it('não funde títulos que só diferem por parênteses que não são país', () => {
    const women = row({ title: 'Platform Engineer (Women Applicants Only)' });
    const black = row({ title: 'Platform Engineer (Black People Applicants Only)' });
    expect(planMerge([women, black])).toHaveLength(2);
  });

  it('não funde empresas diferentes', () => {
    expect(planMerge([row({ company: 'Acme' }), row({ company: 'Globex' })])).toHaveLength(2);
  });

  it('é idempotente: aplicar o plano e planejar de novo não muda nada', () => {
    const rows = [
      row({ title: 'Dev (Mexico)', location: 'Anywhere in the World', notifiedAt: day(3) }),
      row({ title: 'Dev (Brazil)', location: 'Anywhere in the World', firstSeenAt: day(2) }),
      row({ title: 'SRE' }),
    ];
    const applied: StoredJob[] = planMerge(rows).map((group) => {
      const survivor = rows.find((r) => r.id === group.survivorId) as StoredJob;
      return { ...survivor, ...group.data };
    });
    const second = planMerge(applied);
    expect(second.every((group) => !group.changed)).toBe(true);
    expect(second.flatMap((group) => group.loserIds)).toEqual([]);
    expect(second).toHaveLength(2);
  });
});
