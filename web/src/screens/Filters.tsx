import { useId, type Ref } from 'react';
import { Slider } from '../components/Slider';
import { displayTerm, plural, sourceName } from '../lib/format';
import ui from '../styles/ui.module.css';
import type { Stats } from '../types';
import styles from './Filters.module.css';


type Props = {
  minScore: number;
  onMinScore: (value: number) => void;
  source: string;
  onSource: (value: string) => void;
  stack: string;
  onStack: (value: string) => void;
  stats: Stats | null;
  /** Tecnologias do perfil, como o backend as guarda (minúsculas). */
  techOptions: string[];
  onEditProfile: () => void;
  /** Sem resposta da API: os filtros não fazem nada útil. */
  disabled?: boolean;
  /** Presente quando os filtros viram folha de baixo (< 1024px). */
  sheet?: {
    open: boolean;
    onClose: () => void;
    count: number;
    closeRef: Ref<HTMLButtonElement>;
  };
};

function minScoreText(minScore: number): string {
  return minScore === 0
    ? 'Mostrando vagas de qualquer nota, inclusive as em análise'
    : `Mostrando vagas com nota ${String(minScore)} ou mais`;
}

export function Filters({
  minScore,
  onMinScore,
  source,
  onSource,
  stack,
  onStack,
  stats,
  techOptions,
  onEditProfile,
  disabled,
  sheet,
}: Props) {
  const uid = useId();
  const scoreId = `${uid}-score`;
  const scoreTextId = `${uid}-score-text`;
  const sourceLabelId = `${uid}-source`;
  const stackId = `${uid}-stack`;
  const stackHelpId = `${uid}-stack-help`;

  const scored = stats ? stats.byScoreBucket.reduce((a, b) => a + b.count, 0) : 0;
  const pending = stats ? Math.max(0, stats.total - scored) : 0;
  const sources = stats?.bySource.map((s) => s.source) ?? [];
  if (source && !sources.includes(source)) sources.push(source);

  const body = (
    <fieldset className={styles.fieldset} disabled={disabled}>
      <div className={styles.group}>
        <label className={styles.title} htmlFor={scoreId}>
          Nota mínima
        </label>
        <Slider
          id={scoreId}
          min={0}
          max={100}
          step={5}
          value={minScore}
          onChange={onMinScore}
          valueText={`Nota mínima ${String(minScore)}`}
          describedBy={scoreTextId}
        />
        <div className={styles.ticks} aria-hidden="true">
          <span>0</span>
          <span>50</span>
          <span>100</span>
        </div>
        <p className={styles.big} id={scoreTextId}>
          {minScoreText(minScore)}
        </p>
        {minScore > 0 && pending > 0 && (
          <p className={styles.help}>
            {pending} {plural(pending, 'vaga ainda em análise fica', 'vagas ainda em análise ficam')}{' '}
            de fora.
          </p>
        )}
      </div>

      <div className={styles.group}>
        <span className={styles.title} id={sourceLabelId}>
          Fonte
        </span>
        <div className={styles.radios} role="radiogroup" aria-labelledby={sourceLabelId}>
          <label className={styles.radio}>
            <input
              type="radio"
              name={`${uid}-source`}
              checked={source === ''}
              onChange={() => {
                onSource('');
              }}
            />
            Todas
          </label>
          {sources.map((s) => (
            <label key={s} className={styles.radio}>
              <input
                type="radio"
                name={`${uid}-source`}
                checked={source === s}
                onChange={() => {
                  onSource(s);
                }}
              />
              {sourceName(s)}
            </label>
          ))}
        </div>
      </div>

      <div className={styles.group}>
        <label className={styles.title} htmlFor={stackId}>
          Tecnologia
        </label>
        <select
          id={stackId}
          className={styles.select}
          value={stack}
          aria-describedby={stackHelpId}
          onChange={(e) => {
            onStack(e.target.value);
          }}
        >
          <option value="">Qualquer tecnologia</option>
          {techOptions.map((t) => (
            <option key={t} value={t}>
              {displayTerm(t)}
            </option>
          ))}
        </select>
        <p className={styles.help} id={stackHelpId}>
          Só vagas que citam a tecnologia no título ou na descrição.
        </p>
      </div>
    </fieldset>
  );

  if (sheet) {
    return (
      <aside
        className={`${ui.card} ${styles.filters} ${styles.sheet} ${sheet.open ? styles.open : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Filtros"
      >
        <div className={styles.head}>
          <h2 className={styles.headTitle}>Filtros</h2>
          <button ref={sheet.closeRef} type="button" className={ui.btn} onClick={sheet.onClose}>
            Fechar
          </button>
        </div>
        <div className={styles.sheetBody}>{body}</div>
        <div className={styles.foot}>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnPrimary} ${styles.footBtn}`}
            onClick={sheet.onClose}
          >
            Ver {sheet.count} {plural(sheet.count, 'vaga', 'vagas')}
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className={`${ui.card} ${styles.filters}`} aria-label="Filtros">
      {body}
      <p className={styles.note}>
        As notas usam o seu perfil.{' '}
        <button type="button" className={ui.linkButton} onClick={onEditProfile}>
          Editar perfil
        </button>
      </p>
    </aside>
  );
}
