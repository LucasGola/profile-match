import styles from './PageHeader.module.css';

type Props = { title: string; lead: string };

export function PageHeader({ title, lead }: Props) {
  return (
    <header className={styles.head}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.lead}>{lead}</p>
    </header>
  );
}
