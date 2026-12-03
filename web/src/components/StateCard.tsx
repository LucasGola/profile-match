import type { ReactNode } from 'react';
import ui from '../styles/ui.module.css';
import styles from './StateCard.module.css';

type Props = {
  title: string;
  children: ReactNode;
  kind?: 'empty' | 'error';
  action?: { label: string; onClick: () => void };
};

// Estado vazio ou de erro: diz o que aconteceu e o que fazer.
export function StateCard({ title, children, kind = 'empty', action }: Props) {
  return (
    <div
      className={`${ui.card} ${styles.card} ${kind === 'error' ? styles.error : ''}`}
      role={kind === 'error' ? 'alert' : undefined}
    >
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.text}>{children}</p>
      {action && (
        <button type="button" className={`${ui.btn} ${ui.btnPrimary}`} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
