import { useEffect, useState } from 'react';
import { api } from '../api';
import { PageHeader } from '../components/PageHeader';
import { Skeleton } from '../components/Skeleton';
import { StateCard } from '../components/StateCard';
import { formatDecimal, plural, sourceName } from '../lib/format';
import ui from '../styles/ui.module.css';
import type { Stats } from '../types';
import styles from './Analise.module.css';

interface Bucket {
  key: string;
  label: string;
  tone: 'weak' | 'good' | 'great';
}

const BUCKETS: Bucket[] = [
  { key: '0-19', label: '0 a 19', tone: 'weak' },
  { key: '20-39', label: '20 a 39', tone: 'weak' },
  { key: '40-59', label: '40 a 59', tone: 'weak' },
  { key: '60-79', label: '60 a 79', tone: 'good' },
  { key: '80-100', label: '80 a 100', tone: 'great' },
];

const DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const BAR_MAX = 150;

function isoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

interface BarsProps {
  values: number[];
  labels: string[];
  tones: ('weak' | 'good' | 'great' | 'day')[];
  ariaLabel: string;
  hideZero?: boolean;
  /** Abaixo de 400px, mostra só um rótulo a cada dois. */
  thinAxis?: boolean;
}

function Bars({ values, labels, tones, ariaLabel, hideZero, thinAxis }: BarsProps) {
  const max = Math.max(...values, 1);
  return (
    <>
      <div className={styles.bars} role="img" aria-label={ariaLabel}>
        {values.map((v, i) => (
          <div key={labels[i]} className={styles.col}>
            <span className={styles.val}>{v === 0 && hideZero ? '' : v}</span>
            <span
              className={`${styles.bar} ${styles[tones[i]]}`}
              style={{ height: `${String(v === 0 ? (hideZero ? 0 : 2) : Math.max(4, (v / max) * BAR_MAX))}px` }}
            />
          </div>
        ))}
      </div>
      <div className={`${styles.axis} ${thinAxis ? styles.thin : ''}`} aria-hidden="true">
        {labels.map((l, i) => (
          <span key={`${l}-${String(i)}`}>{l}</span>
        ))}
      </div>
    </>
  );
}

function Loading() {
  return (
    <div role="status">
      <span className="visually-hidden">Carregando a análise</span>
      <div aria-hidden="true">
        <div className={styles.stats}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${ui.card} ${styles.stat}`}>
              <Skeleton width="60%" height={14} />
              <Skeleton width="40%" height={28} style={{ marginTop: 8 }} />
              <Skeleton width="80%" height={13} style={{ marginTop: 8 }} />
            </div>
          ))}
        </div>
        <div className={styles.charts}>
          {[0, 1].map((i) => (
            <div key={i} className={`${ui.card} ${styles.chart}`}>
              <Skeleton width="70%" height={16} />
              <Skeleton width="45%" height={13} style={{ marginTop: 8 }} />
              <Skeleton height={190} style={{ marginTop: 20 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Report({ stats }: { stats: Stats }) {
  const count = (key: string) => stats.byScoreBucket.find((b) => b.bucket === key)?.count ?? 0;
  const bucketCounts = BUCKETS.map((b) => count(b.key));
  const scored = bucketCounts.reduce((a, b) => a + b, 0);
  const pending = Math.max(0, stats.total - scored);

  const todayKey = isoDay(Date.now());
  const byDay = new Map(stats.byDay.map((d) => [d.date, d.count]));
  const dayKeys = Array.from({ length: DAYS }, (_, i) =>
    isoDay(Date.now() - (DAYS - 1 - i) * DAY_MS),
  );
  const dayCounts = dayKeys.map((k) => byDay.get(k) ?? 0);
  const arrivedToday = byDay.get(todayKey) ?? 0;
  const sum14 = dayCounts.reduce((a, b) => a + b, 0);

  const contextParts: string[] = [];
  if (arrivedToday > 0) {
    contextParts.push(`${String(arrivedToday)} ${plural(arrivedToday, 'chegou', 'chegaram')} hoje`);
  }
  if (pending > 0) contextParts.push(`${String(pending)} em análise`);
  const collectedContext =
    contextParts.length > 0 ? `${contextParts.join(', ')}.` : 'Nenhuma chegou hoje.';

  const great = count('80-100');
  const good = count('60-79');
  const ofScored = (n: number) =>
    scored > 0 ? `${String(percent(n, scored))}% das vagas com nota` : 'ainda não há vagas com nota';

  const topIdx = bucketCounts.indexOf(Math.max(...bucketCounts));
  const top = BUCKETS[topIdx];
  let distTitle: string;
  if (scored === 0) distTitle = 'Ainda não há vagas com nota';
  else if (bucketCounts[topIdx] / scored > 0.5) {
    distTitle = `A maioria das vagas fica entre ${top.label.replace(' a ', ' e ')}`;
  } else {
    distTitle = `A faixa mais comum é de ${top.label}, com ${String(bucketCounts[topIdx])} de ${String(scored)} vagas`;
  }

  const dayTitle =
    sum14 === 0
      ? 'Nenhuma vaga chegou nos últimos 14 dias'
      : sum14 === 1
        ? 'Chegou 1 vaga nos últimos 14 dias'
        : `Chegaram ${String(sum14)} vagas nos últimos ${String(DAYS)} dias`;
  const todayText = arrivedToday === 0 ? 'nenhuma' : String(arrivedToday);
  const daySub =
    sum14 === 0
      ? `Hoje: ${todayText}.`
      : `Cerca de ${formatDecimal(sum14 / DAYS)} por dia. Hoje: ${todayText}.`;

  const sources = [...stats.bySource].sort((a, b) => b.count - a.count);
  const withVacancies = sources.filter((s) => s.count > 0);
  let sourceTitle = 'Vagas por fonte';
  if (withVacancies.length === 1) {
    sourceTitle = `Todas as vagas vêm do ${sourceName(withVacancies[0].source)}`;
  } else if (withVacancies.length > 1) {
    sourceTitle = `${sourceName(sources[0].source)} concentra ${String(percent(sources[0].count, stats.total))}% das vagas coletadas`;
  }

  return (
    <>
      <div className={styles.stats}>
        <div className={`${ui.card} ${styles.stat}`}>
          <p className={styles.statLabel}>Vagas coletadas</p>
          <p className={styles.statValue}>{stats.total}</p>
          <p className={styles.statContext}>{collectedContext}</p>
        </div>
        <div className={`${ui.card} ${styles.stat}`}>
          <p className={styles.statLabel}>Vagas ótimas</p>
          <p className={styles.statValue}>{great}</p>
          <p className={styles.statContext}>Nota 80 ou mais, {ofScored(great)}.</p>
        </div>
        <div className={`${ui.card} ${styles.stat}`}>
          <p className={styles.statLabel}>Vagas boas</p>
          <p className={styles.statValue}>{good}</p>
          <p className={styles.statContext}>Nota entre 60 e 79, {ofScored(good)}.</p>
        </div>
        <div className={`${ui.card} ${styles.stat}`}>
          <p className={styles.statLabel}>Avisos enviados</p>
          <p className={styles.statValue}>{stats.notified}</p>
          <p className={styles.statContext}>Vagas que já geraram um aviso para você.</p>
        </div>
      </div>

      <div className={styles.charts}>
        <section className={`${ui.card} ${styles.chart}`} aria-labelledby="chart-dist">
          <h2 className={styles.chartTitle} id="chart-dist">
            {distTitle}
          </h2>
          <p className={styles.chartSub}>Quantas vagas há em cada faixa de nota.</p>
          <Bars
            values={bucketCounts}
            labels={BUCKETS.map((b) => b.label)}
            tones={BUCKETS.map((b) => b.tone)}
            ariaLabel={BUCKETS.map(
              (b, i) =>
                `faixa ${b.label}: ${String(bucketCounts[i])} ${plural(bucketCounts[i], 'vaga', 'vagas')}`,
            ).join('; ')}
          />
          <div className={styles.groups} aria-hidden="true">
            <span className={styles.groupWeak}>Fraca</span>
            <span className={styles.groupGood}>Boa</span>
            <span className={styles.groupGreat}>Ótima</span>
          </div>
        </section>

        <section className={`${ui.card} ${styles.chart}`} aria-labelledby="chart-days">
          <h2 className={styles.chartTitle} id="chart-days">
            {dayTitle}
          </h2>
          <p className={styles.chartSub}>{daySub}</p>
          <Bars
            values={dayCounts}
            labels={dayKeys.map((k, i) => (i === DAYS - 1 ? 'hoje' : String(Number(k.slice(8)))))}
            tones={dayKeys.map(() => 'day' as const)}
            ariaLabel={`Vagas por dia nos últimos ${String(DAYS)} dias: ${dayCounts
              .map((c, i) => `${i === DAYS - 1 ? 'hoje' : `dia ${String(Number(dayKeys[i].slice(8)))}`}, ${String(c)}`)
              .join('; ')}`}
            hideZero
            thinAxis
          />
        </section>
      </div>

      <section className={`${ui.card} ${styles.tableCard}`} aria-labelledby="table-sources">
        <h2 className={styles.chartTitle} id="table-sources">
          {sourceTitle}
        </h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Fonte</th>
              <th scope="col">Vagas</th>
              <th scope="col">% do total</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.source}>
                <td>{sourceName(s.source)}</td>
                <td>{s.count}</td>
                <td>{percent(s.count, stats.total)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

export function Analise() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .getStats()
      .then((s) => {
        if (!alive) return;
        setStats(s);
        setFailed(false);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  let content;
  if (failed) {
    content = (
      <div className={styles.state}>
        <StateCard
          kind="error"
          title="Não conseguimos carregar a análise"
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
      </div>
    );
  } else if (!stats) {
    content = <Loading />;
  } else if (stats.total === 0) {
    content = (
      <div className={styles.state}>
        <StateCard title="Ainda não há dados para analisar">
          Os gráficos aparecem depois que as primeiras vagas forem coletadas.
        </StateCard>
      </div>
    );
  } else {
    content = <Report stats={stats} />;
  }

  return (
    <section aria-label="Análise" className={styles.page}>
      <PageHeader title="Análise" lead="Um retrato das vagas que já foram coletadas." />
      {content}
    </section>
  );
}
