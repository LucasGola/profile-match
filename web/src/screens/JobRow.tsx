import { Meta, MetaItem } from '../components/Meta';
import { ScoreBadge } from '../components/ScoreBadge';
import { avoidTerms, quotedTerms, stackHits } from '../lib/breakdown';
import { displayTerm, isNew, relativeTime } from '../lib/format';
import { locationParts, locationTooltip, parseLocations } from '../lib/locations';
import type { Job } from '../types';
import styles from './JobRow.module.css';

type Props = {
  job: Job;
  now: number;
  /** Abaixo de 640px: o selo sai da coluna lateral e vira linha de topo. */
  compact: boolean;
  best: boolean;
  selected: boolean;
  onSelect: () => void;
  buttonRef: (el: HTMLButtonElement | null) => void;
};

function Chips({ job, limit }: { job: Job; limit: number }) {
  if (job.score === null) return null;
  const hits = stackHits(job);
  if (!hits) return null;
  if (hits.terms.length === 0) {
    return (
      <span className={styles.chips}>
        <span className={styles.none}>Nenhuma das suas tecnologias</span>
      </span>
    );
  }
  const shown = hits.terms.slice(0, limit);
  const rest = hits.terms.length - shown.length;
  return (
    <span className={styles.chips}>
      {shown.map((t) => (
        <span key={t} className={styles.chip}>
          {displayTerm(t)}
        </span>
      ))}
      {rest > 0 && <span className={styles.more}>+{rest}</span>}
    </span>
  );
}

export function JobRow({ job, now, compact, best, selected, onSelect, buttonRef }: Props) {
  const fresh = isNew(job.firstSeenAt, now);
  const when = <time dateTime={job.firstSeenAt}>{relativeTime(job.firstSeenAt, now)}</time>;
  const locations = parseLocations(job.location);
  const place = locationParts(locations);
  // Termos a evitar que a vaga cita: a meta termina com o item "cita “php”" (nas duas variantes).
  const avoided = avoidTerms(job);
  return (
    <li>
      <button
        ref={buttonRef}
        type="button"
        className={`${styles.row} ${compact ? styles.compact : ''}`}
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
      >
        <span className={styles.main}>
          {best && <span className={styles.best}>Melhor combinação</span>}
          {compact && (
            <span className={styles.topline}>
              <ScoreBadge score={job.score} size="compact" />
              <span className={styles.when}>
                {fresh && <span className={styles.nova}>Nova</span>}
                {when}
              </span>
            </span>
          )}
          <span className={styles.title}>{job.title}</span>
          <Meta className={styles.meta}>
            <MetaItem>{job.company}</MetaItem>
            <MetaItem clamp tail={place.more} title={locationTooltip(locations)}>
              {place.names}
            </MetaItem>
            {!compact && (
              <MetaItem nowrap>
                <span className={styles.when}>
                  {fresh && <span className={styles.nova}>Nova</span>}
                  {when}
                </span>
              </MetaItem>
            )}
            {avoided.length > 0 && <MetaItem>cita {quotedTerms(avoided)}</MetaItem>}
          </Meta>
          <Chips job={job} limit={compact ? 2 : 3} />
        </span>
        {!compact && <ScoreBadge score={job.score} size="list" />}
      </button>
    </li>
  );
}
