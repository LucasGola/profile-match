import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';
import { Segmented } from '../components/Segmented';
import { Skeleton } from '../components/Skeleton';
import { StateCard } from '../components/StateCard';
import { DEFAULT_MIN_SCORE } from '../lib/constants';
import { displayTerm, isNew, plural, sourceName } from '../lib/format';
import { useMediaQuery, useNow, useOverlayLock } from '../lib/hooks';
import ui from '../styles/ui.module.css';
import type { Job, Profile, Stats } from '../types';
import { Filters } from './Filters';
import { JobDetail, JobDetailSkeleton } from './JobDetail';
import { JobRow } from './JobRow';
import styles from './Vagas.module.css';

type Sort = 'best' | 'recent';

type Props = {
  active: boolean;
  profile: Profile | null;
  /** Muda quando o perfil é salvo (as notas mudam): a lista é buscada de novo. */
  profileVersion: number;
  onEditProfile: () => void;
};

interface Applied {
  minScore: number;
  source: string;
  stack: string;
}

interface Loaded {
  jobs: Job[];
  total: number;
  applied: Applied;
  /** Só preenchido quando a busca veio vazia: o que existe sem a nota mínima. */
  probe: { total: number; bestScore: number | null } | null;
}

const PAGE_SIZE = 100;
const DEBOUNCE_MS = 300;
const SLOW_MS = 3000;
const SORT_OPTIONS: { value: Sort; label: string }[] = [
  { value: 'best', label: 'Melhor nota' },
  { value: 'recent', label: 'Mais recentes' },
];

function Strong({ children }: { children: number }) {
  return <strong className={styles.strong}>{children}</strong>;
}

export function Vagas({ active, profile, profileVersion, onEditProfile }: Props) {
  const now = useNow();
  const wide = useMediaQuery('(min-width: 1280px)');
  const desktop = useMediaQuery('(min-width: 1024px)');
  const compact = useMediaQuery('(max-width: 639px)');

  const [minScore, setMinScore] = useState(DEFAULT_MIN_SCORE);
  const [source, setSource] = useState('');
  const [stackChoice, setStackChoice] = useState('');
  const [sort, setSort] = useState<Sort>('best');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [fetching, setFetching] = useState(true);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [attempt, setAttempt] = useState(0);

  const rowRefs = useRef(new Map<string, HTMLButtonElement>());
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const closeSheetRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const lastMinRef = useRef(minScore);

  // A tecnologia filtrada precisa existir no perfil atual; senão volta para "qualquer".
  const stack = profile?.stack.includes(stackChoice) ? stackChoice : '';

  // Arrastar o slider atualiza a tela na hora, mas a busca só sai 300ms depois da última mudança.
  useEffect(() => {
    let alive = true;
    const delay = lastMinRef.current === minScore ? 0 : DEBOUNCE_MS;
    lastMinRef.current = minScore;
    setFetching(true);
    const handle = setTimeout(() => {
      const base = { source: source || undefined, stack: stack || undefined };
      void (async () => {
        try {
          const res = await api.getJobs({
            ...base,
            pageSize: PAGE_SIZE,
            minScore: minScore > 0 ? minScore : undefined,
          });
          let probe: Loaded['probe'] = null;
          if (res.total === 0) {
            const p = await api.getJobs({ ...base, pageSize: 1 });
            probe = { total: p.total, bestScore: p.data[0]?.score ?? null };
          }
          if (!alive) return;
          setLoaded({
            jobs: res.data,
            total: res.total,
            applied: { minScore, source, stack },
            probe,
          });
          setFailed(false);
        } catch {
          if (alive) setFailed(true);
        } finally {
          if (alive) setFetching(false);
        }
      })();
    }, delay);
    return () => {
      alive = false;
      clearTimeout(handle);
    };
  }, [minScore, source, stack, profileVersion, attempt]);

  // Fontes e vagas em análise vêm de /stats. Se falhar, os filtros seguem sem essa parte.
  useEffect(() => {
    let alive = true;
    api
      .getStats()
      .then((s) => {
        if (alive) setStats(s);
      })
      .catch(() => {
        if (alive) setStats(null);
      });
    return () => {
      alive = false;
    };
  }, [profileVersion, attempt]);

  useEffect(() => {
    if (!fetching) {
      setSlow(false);
      return;
    }
    const handle = setTimeout(() => {
      setSlow(true);
    }, SLOW_MS);
    return () => {
      clearTimeout(handle);
    };
  }, [fetching]);

  const jobs = useMemo(() => {
    const list = loaded?.jobs ?? [];
    if (sort === 'best') return list;
    return [...list].sort((a, b) => b.firstSeenAt.localeCompare(a.firstSeenAt));
  }, [loaded, sort]);

  const selected = jobs.find((j) => j.id === selectedId) ?? (wide ? jobs[0] : undefined);
  const showFull = !wide && detailOpen && selected !== undefined && active;
  const sheetShown = !desktop && sheetOpen && active;
  useOverlayLock(showFull || sheetShown);

  // Foco: entra no overlay ao abrir e volta ao ponto de origem ao fechar.
  const wasFull = useRef(false);
  useEffect(() => {
    if (showFull) backRef.current?.focus();
    else if (wasFull.current && selectedId) rowRefs.current.get(selectedId)?.focus();
    wasFull.current = showFull;
  }, [showFull, selectedId]);
  const wasSheet = useRef(false);
  useEffect(() => {
    if (sheetShown) closeSheetRef.current?.focus();
    else if (wasSheet.current) filterButtonRef.current?.focus();
    wasSheet.current = sheetShown;
  }, [sheetShown]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showFull) setDetailOpen(false);
      else if (sheetShown) setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [active, showFull, sheetShown]);

  const total = loaded?.total ?? 0;
  const nothingCollected =
    loaded !== null &&
    !failed &&
    loaded.total === 0 &&
    loaded.probe?.total === 0 &&
    !loaded.applied.source &&
    !loaded.applied.stack;
  const firstLoad = loaded === null && !failed;
  const ready = loaded !== null && !failed;
  const filterCount =
    (minScore !== DEFAULT_MIN_SCORE ? 1 : 0) + (source ? 1 : 0) + (stack ? 1 : 0);

  const resetFilters = () => {
    setMinScore(DEFAULT_MIN_SCORE);
    setSource('');
    setStackChoice('');
  };

  const filtersEl = (
    <Filters
      minScore={minScore}
      onMinScore={setMinScore}
      source={source}
      onSource={setSource}
      stack={stack}
      onStack={setStackChoice}
      stats={stats}
      techOptions={profile?.stack ?? []}
      onEditProfile={onEditProfile}
      disabled={failed}
      sheet={
        desktop
          ? undefined
          : {
              open: sheetShown,
              onClose: () => {
                setSheetOpen(false);
              },
              count: total,
              closeRef: closeSheetRef,
            }
      }
    />
  );

  const nNew = jobs.filter((j) => isNew(j.firstSeenAt, now)).length;
  const nGreat = jobs.filter((j) => j.score !== null && j.score >= 80).length;

  const hasJobs = ready && jobs.length > 0;
  const title = hasJobs || (ready && total === 0 && !nothingCollected)
    ? `${String(total)} ${plural(total, 'vaga', 'vagas')}`
    : 'Vagas';
  const hideTitle = failed || nothingCollected;
  // Estados vazio e erro ocupam as colunas central e direita (no desktop).
  const spanAll = desktop && (failed || (ready && total === 0 && !nothingCollected));

  let summary: ReactNode = null;
  if (fetching) {
    summary = 'Buscando vagas';
  } else if (ready && !nothingCollected) {
    summary =
      jobs.length === 0 ? (
        'Sem resultados com os filtros atuais'
      ) : (
        <>
          {nNew > 0 ? (
            <>
              <Strong>{nNew}</Strong> {plural(nNew, 'nova', 'novas')} nas últimas 24 horas
            </>
          ) : (
            'Nenhuma nova nas últimas 24 horas'
          )}
          {' · '}
          <Strong>{nGreat}</Strong> {plural(nGreat, 'ótima', 'ótimas')}
        </>
      );
  }

  const headEmpty = hideTitle && summary === null && !(slow && fetching);

  let body: ReactNode;
  if (failed) {
    body = (
      <StateCard
        kind="error"
        title="Não conseguimos carregar as vagas"
        action={{
          label: 'Tentar de novo',
          onClick: () => {
            setFailed(false);
            setAttempt((n) => n + 1);
          },
        }}
      >
        A API não respondeu. Confira se ela está no ar e tente de novo.
      </StateCard>
    );
  } else if (firstLoad) {
    body = (
      <div className={`${ui.card} ${styles.skeletonList}`} role="status">
        <span className="visually-hidden">Carregando as vagas</span>
        <ul aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className={styles.skeletonRow}>
              <div className={styles.skeletonText}>
                <Skeleton width="60%" height={16} />
                <Skeleton width="40%" height={13} style={{ marginTop: 10 }} />
              </div>
              <Skeleton width={compact ? '72px' : '84px'} height={compact ? 32 : 68} style={{ borderRadius: 8 }} />
            </li>
          ))}
        </ul>
      </div>
    );
  } else if (loaded && nothingCollected) {
    body = (
      <StateCard title="Ainda não há vagas coletadas">
        As vagas aparecem aqui depois da primeira coleta. Confira se a coleta está rodando.
      </StateCard>
    );
  } else if (loaded && loaded.total === 0) {
    const { applied, probe } = loaded;
    const best = probe?.bestScore ?? null;
    // Perfil salvo sem nenhum critério ativo: toda vaga tem nota 0, então a nota mínima esconde tudo.
    const noCriteria =
      profile !== null &&
      profile.stack.length === 0 &&
      profile.keywords.length === 0 &&
      profile.seniority === null &&
      profile.remote === null;
    if (applied.minScore > 0 && noCriteria) {
      body = (
        <StateCard
          title="Seu perfil não tem critérios ativos"
          action={{ label: 'Ajustar o perfil', onClick: onEditProfile }}
        >
          Sem critérios, todas as vagas ficam com nota 0 e nenhuma passa da nota mínima. Ajuste o
          perfil para ver as melhores.
        </StateCard>
      );
    } else if (applied.minScore > 0 && best !== null && best < applied.minScore) {
      const target = Math.floor(best / 5) * 5;
      const who = applied.source ? ` do ${sourceName(applied.source)}` : '';
      const tech = applied.stack ? ` com ${displayTerm(applied.stack)}` : '';
      body = (
        <StateCard
          title={`Nenhuma vaga${who}${tech} com nota ${String(applied.minScore)} ou mais`}
          action={{
            label:
              target > 0
                ? `Mostrar vagas com nota ${String(target)} ou mais`
                : 'Mostrar vagas de qualquer nota',
            onClick: () => {
              setMinScore(target);
            },
          }}
        >
          Tente baixar a nota mínima. A melhor nota hoje é {best}.
        </StateCard>
      );
    } else {
      body = (
        <StateCard
          title="Nenhuma vaga com esses filtros"
          action={{ label: 'Limpar filtros', onClick: resetFilters }}
        >
          Tire algum filtro para ver mais vagas.
        </StateCard>
      );
    }
  } else {
    body = (
      <>
        <ul className={`${ui.card} ${styles.rows}`} aria-busy={fetching}>
          {jobs.map((job, i) => (
            <JobRow
              key={job.id}
              job={job}
              now={now}
              compact={compact}
              best={sort === 'best' && i === 0 && job.score !== null && job.score >= 60}
              selected={(wide || detailOpen) && selected?.id === job.id}
              onSelect={() => {
                setSelectedId(job.id);
                setDetailOpen(true);
              }}
              buttonRef={(el) => {
                if (el) rowRefs.current.set(job.id, el);
                else rowRefs.current.delete(job.id);
              }}
            />
          ))}
        </ul>
        {total > jobs.length && (
          <p className={styles.more}>
            Mostrando as {jobs.length} primeiras de {total} vagas. Aumente a nota mínima para ver as
            melhores.
          </p>
        )}
      </>
    );
  }

  const sheetPortal =
    !desktop && !nothingCollected
      ? createPortal(
          <>
            <div
              className={`${styles.scrim} ${sheetShown ? styles.scrimOpen : ''}`}
              onClick={() => {
                setSheetOpen(false);
              }}
              aria-hidden="true"
            />
            {filtersEl}
          </>,
          document.body,
        )
      : null;

  const fullPortal =
    showFull && selected
      ? createPortal(
          <JobDetail
            job={selected}
            profile={profile}
            now={now}
            variant="full"
            backRef={backRef}
            onEditProfile={onEditProfile}
            onBack={() => {
              setDetailOpen(false);
            }}
          />,
          document.body,
        )
      : null;

  return (
    <section
      className={styles.view}
      aria-label="Vagas"
      hidden={!active}
    >
      <div className={`${styles.layout} ${nothingCollected ? styles.layoutSingle : ''}`}>
        {desktop && !nothingCollected && <div className={styles.filtersCol}>{filtersEl}</div>}

        <div className={`${styles.listCol} ${spanAll ? styles.listColSpan : ''}`}>
          {!desktop && !nothingCollected && (
            <div className={styles.mobileBar}>
              <button
                ref={filterButtonRef}
                type="button"
                className={ui.btn}
                aria-haspopup="dialog"
                disabled={failed}
                onClick={() => {
                  setSheetOpen(true);
                }}
              >
                {filterCount > 0 ? `Filtros (${String(filterCount)})` : 'Filtros'}
              </button>
              <span className={styles.mobileSummary}>
                {minScore > 0 ? `Nota ${String(minScore)} ou mais` : 'Qualquer nota'}
              </span>
            </div>
          )}

          <div className={`${styles.head} ${headEmpty ? styles.headEmpty : ''}`}>
            <div>
              <h1 className={`${styles.h1} ${hideTitle ? 'visually-hidden' : ''}`}>{title}</h1>
              {summary !== null && <p className={styles.summary}>{summary}</p>}
              {slow && fetching && (
                <p className={styles.summary}>
                  Está demorando mais que o normal. Continuamos tentando.
                </p>
              )}
            </div>
            {hasJobs && (
              <Segmented
                name="sort"
                ariaLabel="Ordenar vagas"
                options={SORT_OPTIONS}
                value={sort}
                onChange={setSort}
              />
            )}
          </div>

          {body}
        </div>

        {wide && !nothingCollected && !spanAll && (
          <div className={styles.detailCol}>
            {selected ? (
              <JobDetail
                job={selected}
                profile={profile}
                now={now}
                variant="panel"
                onEditProfile={onEditProfile}
              />
            ) : firstLoad ? (
              <JobDetailSkeleton />
            ) : null}
          </div>
        )}
      </div>
      {sheetPortal}
      {fullPortal}
    </section>
  );
}
