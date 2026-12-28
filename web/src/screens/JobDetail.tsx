import { useId, type Ref } from 'react';
import { BackIcon, ExternalIcon } from '../components/Icons';
import { Meta, MetaItem } from '../components/Meta';
import { ScoreBadge } from '../components/ScoreBadge';
import { Skeleton } from '../components/Skeleton';
import { criteriaOf, explainJob } from '../lib/breakdown';
import { relativeTime } from '../lib/format';
import { locationSummary, parseLocations } from '../lib/locations';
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
  /** Leva para a tela de Perfil (usado quando nenhum critério está ativo). */
  onEditProfile?: () => void;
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

function Content({ job, profile, now, onEditProfile }: Pick<Props, 'job' | 'profile' | 'now' | 'onEditProfile'>) {
  const explanation = explainJob(job, profile);
  const level = scoreLevel(job.score);
  // Pendente: o pipeline ainda não pontuou (score ou breakdown nulos). Já pontuada com breakdown
  // vazio: o perfil não tem nenhum critério ativo, então a nota é 0 sem nada a explicar.
  // Os itens de termos a evitar e de título não são critérios: só os quatro ponderados contam.
  const criteria = criteriaOf(job);
  const noCriteria = job.score !== null && criteria !== null && criteria.length === 0;
  // Com 2 ou mais locais, o local sai da meta (não se repete) e vira o campo "Locais" com a lista completa.
  const locations = parseLocations(job.location);
  const multiLocation = locations.length > 1;
  const locationsLabelId = useId();
  return (
    <>
      <h2 className={styles.title}>{job.title}</h2>
      <div className={styles.meta}>
        <Meta>
          <MetaItem>{job.company}</MetaItem>
          {!multiLocation && <MetaItem>{locationSummary(locations)}</MetaItem>}
          <MetaItem nowrap>
            <time dateTime={job.firstSeenAt}>{relativeTime(job.firstSeenAt, now)}</time>
          </MetaItem>
        </Meta>
      </div>

      {multiLocation && (
        <div className={styles.locsField}>
          <h3 id={locationsLabelId} className={styles.locsLabel}>
            Locais
          </h3>
          <p className={styles.locsHelp}>Vale para qualquer um destes locais.</p>
          <ul className={styles.locs} aria-labelledby={locationsLabelId}>
            {locations.map((place) => (
              <li key={place}>{place}</li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.verdict}>
        <ScoreBadge score={job.score} size="detail" />
        {noCriteria ? (
          <p className={styles.verdictText}>
            <strong>Sem critérios ativos</strong>
            Nenhum critério do seu perfil está ativo, então a nota é 0. Ajuste o perfil para comparar as
            vagas.
          </p>
        ) : level === 'pending' || !explanation ? (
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

      {noCriteria && onEditProfile && (
        <button type="button" className={`${ui.btn} ${styles.editProfile}`} onClick={onEditProfile}>
          Ajustar o perfil
        </button>
      )}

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
              {row.explained.note && <p className={`${styles.sub} ${styles.subNote}`}>{row.explained.note}</p>}
              {row.explained.sub && <p className={styles.sub}>{row.explained.sub}</p>}
            </div>
          ))}
          {explanation.subtotal !== null && (
            <div className={styles.subtotal}>
              <span>Pontos dos critérios</span>
              <span>{explanation.subtotal} de 100</span>
            </div>
          )}
          {explanation.avoid?.rows.map((row) => (
            <div key={row.term} className={styles.pen}>
              <div className={styles.critTop}>
                <span className={styles.critName}>Termo a evitar: “{row.term}”</span>
                <span className={styles.critPoints}>{row.pointsLabel}</span>
              </div>
              <p className={styles.sentence}>{row.sentence}</p>
            </div>
          ))}
          {explanation.title?.cut && (
            <div className={styles.pen}>
              <div className={styles.critTop}>
                <span className={styles.critName}>Título sem termos do perfil</span>
                <span className={styles.critPoints}>{explanation.title.pointsLabel}</span>
              </div>
              <p className={styles.sentence}>{explanation.title.sentence}</p>
            </div>
          )}
          {explanation.title && !explanation.title.cut && (
            <p
              className={`${styles.sentence} ${styles.titleOk} ${explanation.subtotal === null ? styles.titleOkDivided : styles.titleOkAfterBlocks}`}
            >
              {explanation.title.sentence}
            </p>
          )}
          <div className={styles.total}>
            <span>Nota final</span>
            <span>{job.score} de 100</span>
          </div>
        </section>
      )}
    </>
  );
}

export function JobDetail({ job, profile, now, variant, onBack, backRef, onEditProfile }: Props) {
  if (variant === 'panel') {
    return (
      <aside className={`${ui.card} ${styles.panel}`} aria-label="Detalhe da vaga">
        <Content job={job} profile={profile} now={now} onEditProfile={onEditProfile} />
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
          <Content job={job} profile={profile} now={now} onEditProfile={onEditProfile} />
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
