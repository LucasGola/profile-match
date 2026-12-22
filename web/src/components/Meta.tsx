import type { ReactNode } from 'react';
import styles from './Meta.module.css';

/** Linha de meta com itens que quebram de linha inteiros; o separador " · " é desenhado pelo item. */
export function Meta({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={`${styles.meta} ${className ?? ''}`}>
      <span className={styles.inner}>{children}</span>
    </span>
  );
}

type ItemProps = {
  children: ReactNode;
  /** Não quebra por dentro (ex.: "[Nova] há 9 horas"). */
  nowrap?: boolean;
  /** Corta em no máximo 2 linhas (o texto completo deve estar em `title` ou em outro lugar da tela). */
  clamp?: boolean;
  /** Só com `clamp`: fecho que nunca é cortado nem quebra por dentro (ex.: "e mais 13 locais"), em texto corrido depois de `children`. */
  tail?: string;
  title?: string;
};

export function MetaItem({ children, nowrap, clamp, tail, title }: ItemProps) {
  return (
    <span className={`${styles.item} ${nowrap ? styles.nowrap : ''} ${clamp ? styles.clamp : ''}`} title={title}>
      {children}
      {tail && (
        <>
          {' '}
          <span className={styles.tail}>{tail}</span>
        </>
      )}
    </span>
  );
}
