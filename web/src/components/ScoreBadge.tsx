import { LEVEL_WORD, scoreLevel } from '../lib/score';
import styles from './ScoreBadge.module.css';

type Props = {
  score: number | null;
  size: 'list' | 'compact' | 'detail';
};

// Número e palavra sempre juntos: a cor nunca é a única informação.
export function ScoreBadge({ score, size }: Props) {
  const level = scoreLevel(score);
  const cls = [styles.badge, styles[size], styles[level]].join(' ');
  if (score === null) {
    return <span className={cls}>{LEVEL_WORD.pending}</span>;
  }
  const inner = (
    <>
      <span className={styles.num}>{score}</span>
      <span className={styles.word}>{LEVEL_WORD[level]}</span>
    </>
  );
  return (
    <span className={cls}>
      {size === 'compact' ? <span className={styles.inline}>{inner}</span> : inner}
    </span>
  );
}
