export type ScoreLevel = 'great' | 'good' | 'weak' | 'pending';

export function scoreLevel(score: number | null): ScoreLevel {
  if (score === null) return 'pending';
  if (score >= 80) return 'great';
  if (score >= 60) return 'good';
  return 'weak';
}

export const LEVEL_WORD: Record<ScoreLevel, string> = {
  great: 'Ótima',
  good: 'Boa',
  weak: 'Fraca',
  pending: 'Em análise',
};

export const LEVEL_HEADLINE: Record<Exclude<ScoreLevel, 'pending'>, string> = {
  great: 'Combina muito com o seu perfil.',
  good: 'Combina em parte com o seu perfil.',
  weak: 'Combina pouco com o seu perfil.',
};
