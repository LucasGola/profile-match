import type { Ref } from 'react';
import { BackIcon, ExternalIcon } from '../components/Icons';
import { ScoreBadge } from '../components/ScoreBadge';
import { Skeleton } from '../components/Skeleton';
import { explainJob } from '../lib/breakdown';
import { relativeTime } from '../lib/format';
import { LEVEL_HEADLINE, scoreLevel } from '../lib/score';
import ui from '../styles/ui.module.css';
import type { Job, Profile } from '../types';
import styles from './JobDetail.module.css';

type Props = {
  job: Job;
  profile: Profile | null;
  now: number;
  /** panel: coluna fixa ao lado da lista. full: tela cheia (tablet e celular). */
  variant: 'panel' | 'full';
  onBack?: () => void;
  backRef?: Ref<HTMLButtonElement>;
};

function ViewJobLink({ job, full }: { job: Job; full?: boolean }) {
  return (
    <a
      className={`${ui.btn} ${ui.btnPrimary} ${full ? styles.ctaFull : styles.cta}`}
      href={job.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      Ver vaga
      <ExternalIcon />
      <span className="visually-hidden">(abre em nova aba)</span>
    </a>
  );
}

function Content({ job, profile, now }: Pick<Props, 'job' | 'profile' | 'now'>) {
  const explanation = explainJob(job, profile);
  const level = scoreLevel(job.score);
  return (
    <>
      <h2 className={styles.title}>{job.title}</h2>
      <p className={styles.meta}>
        {job.company} · {job.location ?? 'Local não informado'} ·{' '}
        <time dateTime={job.firstSeenAt}>{relativeTime(job.firstSeenAt, now)}</time>
      </p>

      <div className={styles.verdict}>
        <ScoreBadge score={job.score} size="detail" />
        {level === 'pending' || !explanation ? (
          <p className={styles.verdictText}>
            <strong>Ainda sem nota</strong>
            Estamos comparando esta vaga com o seu perfil. Volte em alguns minutos.
          </p>
        ) : (
          <p className={styles.verdictText}>
            <strong>{LEVEL_HEADLINE[level]}</strong>
            {explanation.summary}
          </p>
        )}
      </div>

      {explanation && (
        <section className={styles.why} aria-labelledby="why-title">
          <h3 id="why-title" className={styles.whyTitle}>
            Por que essa nota
          </h3>
          {explanation.rows.map((row) => (
            <div key={row.item.criterion} className={styles.crit}>
              <div className={styles.critTop}>
                <span className={styles.critName}>{row.name}</span>
                <span className={styles.critPoints}>
                  {row.points} de {row.max} pontos
                </span>
              </div>
              <div className={styles.bar} role="img" aria-label={`${String(row.percent)}% de acerto`}>
                <span className={styles.barFill} style={{ width: `${String(row.percent)}%` }} />
              </div>
              <p className={styles.sentence}>{row.explained.sentence}</p>
              {row.explained.sub && <p className={styles.sub}>{row.explained.sub}</p>}
            </div>
          ))}
          <div className={styles.total}>
            <span>Nota final</span>
            <span>{job.score} de 100</span>
          </div>
        </section>
      )}
    </>
  );
}

export function JobDetail({ job, profile, now, variant, onBack, backRef }: Props) {
  if (variant === 'panel') {
    return (
      <aside className={`${ui.card} ${styles.panel}`} aria-label="Detalhe da vaga">
        <Content job={job} profile={profile} now={now} />
        <div className={styles.panelCta}>
          <ViewJobLink job={job} />
        </div>
      </aside>
    );
  }
  return (
    <div className={styles.full} role="dialog" aria-modal="true" aria-label="Detalhe da vaga">
      <div className={styles.fullTop}>
        <button ref={backRef} type="button" className={styles.back} onClick={onBack}>
          <BackIcon />
          Voltar para a lista
        </button>
      </div>
      <div className={styles.fullBody}>
        <div className={`${ui.card} ${styles.fullCard}`}>
          <Content job={job} profile={profile} now={now} />
        </div>
      </div>
      <div className={styles.fullFoot}>
        <ViewJobLink job={job} full />
      </div>
    </div>
  );
}

export function JobDetailSkeleton() {
  return (
    <aside className={`${ui.card} ${styles.panel}`} aria-hidden="true">
      <Skeleton width="70%" height={20} />
      <Skeleton width="45%" height={14} style={{ marginTop: 10 }} />
      <Skeleton width="96px" height={80} style={{ marginTop: 20, borderRadius: 8 }} />
    </aside>
  );
}
