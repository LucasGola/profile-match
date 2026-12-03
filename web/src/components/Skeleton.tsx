import type { CSSProperties } from 'react';
import styles from './Skeleton.module.css';

type Props = {
  width?: string;
  height: number;
  style?: CSSProperties;
};

export function Skeleton({ width = '100%', height, style }: Props) {
  return <span className={styles.block} style={{ width, height, ...style }} aria-hidden="true" />;
}
