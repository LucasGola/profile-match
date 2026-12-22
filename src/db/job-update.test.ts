import { describe, expect, it } from 'vitest';
import type { BreakdownEntry, ScoredJob } from '../scoring/scorer.js';
import { planExistingJobUpdate } from './job-update.js';

const breakdown: BreakdownEntry[] = [
  { criterion: 'stack', score: 1, weight: 5, contribution: 5, detail: '3/3' },
];

function incoming(over: Partial<ScoredJob> = {}): ScoredJob {
  return {
    title: 'Backend Engineer',
    company: 'Acme',
    url: 'https://gh/1',
    location: null,
    description: 'Trabalhamos com node e postgres.',
    score: 80,
    scoreBreakdown: breakdown,
    ...over,
  };
}

describe('planExistingJobUpdate', () => {
  it('linha sem descrição + coleta com descrição → atualiza descrição, score e breakdown', () => {
    const update = planExistingJobUpdate({ location: null, description: null }, incoming());
    expect(update).toEqual({
      description: 'Trabalhamos com node e postgres.',
      score: 80,
      scoreBreakdown: breakdown,
    });
  });

  it('linha que já tem descrição → não mexe em descrição nem score', () => {
    const update = planExistingJobUpdate({ location: null, description: 'antiga' }, incoming());
    expect(update).toBeNull();
  });

  it('coleta sem descrição (null, vazia ou só espaços) → não atualiza', () => {
    const row = { location: null, description: null };
    expect(planExistingJobUpdate(row, incoming({ description: null }))).toBeNull();
    expect(planExistingJobUpdate(row, incoming({ description: '' }))).toBeNull();
    expect(planExistingJobUpdate(row, incoming({ description: '   ' }))).toBeNull();
  });

  it('sem cópia coletada → não atualiza', () => {
    expect(planExistingJobUpdate({ location: null, description: null }, undefined)).toBeNull();
  });

  it('só localização nova → atualiza apenas a localização', () => {
    const update = planExistingJobUpdate(
      { location: 'Brazil', description: 'antiga' },
      incoming({ location: 'Portugal' }),
    );
    expect(update).toEqual({ location: 'Brazil; Portugal' });
  });

  it('localização já registrada → nada a atualizar', () => {
    const update = planExistingJobUpdate(
      { location: 'Brazil', description: 'antiga' },
      incoming({ location: 'brazil' }),
    );
    expect(update).toBeNull();
  });

  it('localização nova + descrição preenchida → um único update com tudo', () => {
    const update = planExistingJobUpdate(
      { location: 'Brazil', description: null },
      incoming({ location: 'Portugal' }),
    );
    expect(update).toEqual({
      location: 'Brazil; Portugal',
      description: 'Trabalhamos com node e postgres.',
      score: 80,
      scoreBreakdown: breakdown,
    });
  });
});
