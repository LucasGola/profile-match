import { useId, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { Segmented } from '../components/Segmented';
import { Skeleton } from '../components/Skeleton';
import { Slider } from '../components/Slider';
import { StateCard } from '../components/StateCard';
import { TagField } from '../components/TagField';
import { STACK_SATURATION } from '../lib/constants';
import {
  displayTerm,
  foldTerm,
  largestRemainder,
  plural,
  UNMATCHED_SPELLINGS,
} from '../lib/format';
import type { ProfileState } from '../lib/useProfile';
import ui from '../styles/ui.module.css';
import type { Profile, Seniority, Weights } from '../types';
import { GreenhouseCompanies } from './GreenhouseCompanies';
import styles from './Perfil.module.css';

type SeniorityChoice = Seniority | 'any';
type RemoteChoice = 'remote' | 'onsite' | 'any';

const SENIORITY_OPTIONS: { value: SeniorityChoice; label: string }[] = [
  { value: 'junior', label: 'Júnior' },
  { value: 'mid', label: 'Pleno' },
  { value: 'senior', label: 'Sênior' },
  { value: 'any', label: 'Qualquer' },
];

const REMOTE_OPTIONS: { value: RemoteChoice; label: string }[] = [
  { value: 'remote', label: 'Remoto' },
  { value: 'onsite', label: 'Presencial' },
  { value: 'any', label: 'Remoto ou presencial' },
];

interface Criterion {
  key: keyof Weights;
  label: string;
  help: string;
  off: string | null;
}

const CRITERIA: Criterion[] = [
  {
    key: 'stack',
    label: 'Tecnologias',
    help: `Cada tecnologia sua que a vaga cita soma pontos, até o limite de ${String(STACK_SATURATION)} tecnologias.`,
    off: 'Sem tecnologias no perfil, este critério não entra na nota.',
  },
  {
    key: 'keywords',
    label: 'Palavras-chave',
    help: 'Premia vagas que falam do trabalho que você procura.',
    off: 'Sem palavras-chave no perfil, este critério não entra na nota.',
  },
  {
    key: 'seniority',
    label: 'Senioridade',
    help: 'Premia vagas para o seu nível e tira pontos das de outro nível.',
    off: 'Sem senioridade escolhida, este critério não entra na nota.',
  },
  {
    key: 'remote',
    label: 'Trabalho remoto',
    help: 'Premia vagas do tipo de trabalho que você escolheu.',
    off: 'Aceitando remoto e presencial, este critério não entra na nota.',
  },
];

function applicable(profile: Profile, key: keyof Weights): boolean {
  if (key === 'stack') return profile.stack.length > 0;
  if (key === 'keywords') return profile.keywords.length > 0;
  if (key === 'seniority') return profile.seniority !== null;
  return profile.remote !== null;
}

/** A barra de salvar aparece com alteração pendente ou enquanto salva, mostra sucesso ou erro. */
function saveBarVisible(state: ProfileState): boolean {
  return state.dirty || state.savePhase !== 'idle';
}

function SaveBar({ state, typedCompany }: { state: ProfileState; typedCompany: boolean }) {
  const { adjusted, savePhase, rescored, savedOnlyCompanies } = state;
  if (!saveBarVisible(state)) return null;
  const saving = savePhase === 'saving';
  const success = savePhase === 'success';
  const error = savePhase === 'error';

  let message = adjusted
    ? 'Ajustamos a escala dos pesos. Salve para aplicar.'
    : 'Você tem alterações não salvas.';
  // Empresa digitada e não adicionada não entra no que for salvo: a barra avisa de qualquer ponto da página.
  if (typedCompany) message += ' A empresa digitada ainda não foi adicionada e não será salva.';
  if (saving) message = 'Salvando';
  if (success && savedOnlyCompanies) {
    message = 'Salvo. A próxima coleta já usa a nova lista.';
  } else if (success) {
    message = `Salvo. ${String(rescored)} ${plural(rescored, 'vaga recalculada', 'vagas recalculadas')}.`;
  }
  if (success && typedCompany) message += ' A empresa digitada ficou de fora porque não foi adicionada.';

  return (
    <div className={styles.savebar} role="status">
      <div className={styles.savebarIn}>
        {error ? (
          <p className={`${styles.saveMsg} ${styles.saveError}`} role="alert">
            Não foi possível salvar. Suas alterações continuam aqui, tente de novo.
          </p>
        ) : (
          <p className={`${styles.saveMsg} ${success ? styles.saveOk : ''}`}>{message}</p>
        )}
        {!success && (
          <div className={styles.saveButtons}>
            <button type="button" className={ui.btn} disabled={saving} onClick={state.discard}>
              Descartar
            </button>
            <button
              type="button"
              className={`${ui.btn} ${ui.btnPrimary}`}
              disabled={saving}
              onClick={state.save}
            >
              {saving ? 'Salvando' : 'Salvar alterações'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function LoadingCards() {
  return (
    <div role="status">
      <span className="visually-hidden">Carregando o seu perfil</span>
      <div className={styles.sections} aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className={`${ui.card} ${styles.section}`}>
            <Skeleton width="40%" height={20} />
            <Skeleton height={52} style={{ marginTop: 14, borderRadius: 8 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Perfil({ state }: { state: ProfileState }) {
  const uid = useId();
  const { draft } = state;
  // "Empresa digitada e ainda não adicionada": vem da seção de empresas, a barra de salvar também precisa saber.
  const [typedCompany, setTypedCompany] = useState(false);

  const header = (
    <PageHeader
      title="Seu perfil"
      lead="Diga o que você procura. A nota de cada vaga é calculada com base nisso."
    />
  );

  let content;
  if (state.status === 'error') {
    content = (
      <div className={styles.sections}>
        <StateCard
          kind="error"
          title="Não conseguimos carregar o seu perfil"
          action={{ label: 'Tentar de novo', onClick: state.reload }}
        >
          A API não respondeu. Confira se ela está no ar e tente de novo.
        </StateCard>
      </div>
    );
  } else if (state.status === 'loading' || !draft) {
    content = <LoadingCards />;
  } else {
    const stackHelpId = `${uid}-stack-help`;
    const keywordsHelpId = `${uid}-keywords-help`;
    const avoidHelpId = `${uid}-avoid-help`;

    // Um termo em dois campos se contradiz. Compara sem caixa nem acento, contra o rascunho atual.
    const hasTerm = (list: string[], term: string) => list.some((t) => foldTerm(t) === foldTerm(term));
    const conflictAvoid = (term: string): string | null => {
      const where = hasTerm(draft.stack, term)
        ? 'Tecnologias'
        : hasTerm(draft.keywords, term)
          ? 'Palavras-chave'
          : null;
      return where
        ? `“${term}” já está em ${where}. Para evitar esse termo, tire de lá primeiro.`
        : null;
    };
    const conflictUse = (term: string): string | null =>
      hasTerm(draft.avoid, term)
        ? `“${term}” já está em Termos a evitar. Para usar esse termo aqui, tire de lá primeiro.`
        : null;

    // Grafias que não encontram nada: um aviso por termo, com a troca no mesmo lugar do chip.
    const stackInputId = `${uid}-stack-input`;
    const spellings = draft.stack.flatMap((term) => {
      const key = foldTerm(term);
      return Object.hasOwn(UNMATCHED_SPELLINGS, key)
        ? [{ term, id: `${uid}-spelling-${key}`, ...UNMATCHED_SPELLINGS[key] }]
        : [];
    });
    const swapSpelling = (term: string, use: string) => {
      // Se o termo certo já está na lista, só sai o errado: nada de duplicar.
      const stack = hasTerm(draft.stack, use)
        ? draft.stack.filter((t) => t !== term)
        : draft.stack.map((t) => (t === term ? use : t));
      state.edit({ ...draft, stack });
      // O botão clicado some junto com o aviso: sem isto o foco cairia no body.
      document.getElementById(stackInputId)?.focus({ preventScroll: true });
    };

    const sum = CRITERIA.reduce(
      (a, c) => a + (applicable(draft, c.key) ? draft.weights[c.key] : 0),
      0,
    );
    const shares = largestRemainder(
      CRITERIA.map((c) =>
        sum > 0 && applicable(draft, c.key) ? (draft.weights[c.key] / sum) * 100 : 0,
      ),
      sum > 0 ? 100 : 0,
    );

    // Filtro de título: a frase só vale se o perfil tem algum termo para o título citar e o corte existe.
    const titleFactor: number = draft.matching.titleFactor;
    const titleCutPercent = Math.round((1 - (Number.isFinite(titleFactor) ? titleFactor : 0.7)) * 100);
    const titleHelp =
      draft.stack.length + draft.keywords.length > 0 && titleCutPercent > 0
        ? ` Se o título da vaga não cita nenhuma tecnologia nem palavra-chave sua, a nota cai ${String(titleCutPercent)}%.`
        : '';

    const noneActive = CRITERIA.every((c) => !applicable(draft, c.key));

    const setWeight = (key: keyof Weights, value: number) => {
      state.edit({ ...draft, weights: { ...draft.weights, [key]: value } });
    };

    content = (
      <div className={styles.sections}>
        <section className={`${ui.card} ${styles.section}`} aria-labelledby={`${uid}-stack`}>
          <h2 className={styles.title} id={`${uid}-stack`}>
            Tecnologias que você usa
          </h2>
          <p className={styles.help} id={stackHelpId}>
            Vagas que citam essas tecnologias ganham pontos. Para a nota cheia bastam {STACK_SATURATION} delas na vaga; se você listou menos de {STACK_SATURATION}, ela precisa citar todas.
            {titleHelp}
            {draft.stack.length === 0 && ' Sem tecnologias, este critério não entra na nota.'}
          </p>
          <TagField
            value={draft.stack}
            onChange={(stack) => {
              state.edit({ ...draft, stack });
            }}
            labelledBy={`${uid}-stack`}
            describedBy={[stackHelpId, ...spellings.map((s) => s.id)].join(' ')}
            inputId={stackInputId}
            formatTerm={displayTerm}
            conflictFor={conflictUse}
          />
          <div className={styles.spellings} role="status">
            {spellings.map(({ term, id, jobs, use }) => {
              // Termo certo em "Termos a evitar": trocar criaria contradição, então não há botão.
              const blocked = conflictUse(use);
              return (
                <div key={term} className={styles.spelling}>
                  <p id={id}>
                    “{term}” não encontra “{jobs}”, que é como as vagas escrevem.
                    {blocked && ` ${blocked}`}
                  </p>
                  {!blocked && (
                    <button
                      type="button"
                      className={ui.btn}
                      aria-describedby={id}
                      onMouseDown={(e) => {
                        // texto ainda no campo não vira chip no meio do clique, o que moveria o botão
                        e.preventDefault();
                      }}
                      onClick={() => {
                        swapSpelling(term, use);
                      }}
                    >
                      Trocar por “{use}”
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className={`${ui.card} ${styles.section}`} aria-labelledby={`${uid}-keywords`}>
          <h2 className={styles.title} id={`${uid}-keywords`}>
            Palavras-chave
          </h2>
          <p className={styles.help} id={keywordsHelpId}>
            Termos que descrevem o trabalho que você quer, como “api” ou “pagamentos”. Aparecer no
            texto da vaga dá pontos. Em termos compostos, escreva uma
            vez só, com hífen: “back-end” também encontra “backend” e “back end”.
            {titleHelp}
            {draft.keywords.length === 0 && ' Sem palavras-chave, este critério não entra na nota.'}
          </p>
          <TagField
            value={draft.keywords}
            onChange={(keywords) => {
              state.edit({ ...draft, keywords });
            }}
            labelledBy={`${uid}-keywords`}
            describedBy={keywordsHelpId}
            conflictFor={conflictUse}
          />
        </section>

        <section className={`${ui.card} ${styles.section}`} aria-labelledby={`${uid}-avoid`}>
          <h2 className={styles.title} id={`${uid}-avoid`}>
            Termos a evitar
          </h2>
          <p className={styles.help} id={avoidHelpId}>
            Vagas que citam esses termos perdem pontos e podem sair da lista pela nota mínima. Se o
            termo aparece no título, a nota cai pela metade. Se aparece só na descrição, cai 20%.
            {draft.avoid.length === 0 && ' Sem termos, nenhuma vaga perde pontos por isso.'}
          </p>
          <TagField
            value={draft.avoid}
            onChange={(avoid) => {
              state.edit({ ...draft, avoid });
            }}
            labelledBy={`${uid}-avoid`}
            describedBy={avoidHelpId}
            conflictFor={conflictAvoid}
          />
        </section>

        <section className={`${ui.card} ${styles.section}`} aria-labelledby={`${uid}-seniority`}>
          <h2 className={styles.title} id={`${uid}-seniority`}>
            Senioridade
          </h2>
          <p className={styles.help}>
            O nível que você procura. Vagas um nível acima ou abaixo ganham metade dos pontos deste critério; as de dois níveis de distância não pontuam.
          </p>
          <Segmented
            name={`${uid}-seniority`}
            size="large"
            ariaLabelledBy={`${uid}-seniority`}
            options={SENIORITY_OPTIONS}
            value={draft.seniority ?? 'any'}
            onChange={(v) => {
              state.edit({ ...draft, seniority: v === 'any' ? null : v });
            }}
          />
        </section>

        <section className={`${ui.card} ${styles.section}`} aria-labelledby={`${uid}-remote`}>
          <h2 className={styles.title} id={`${uid}-remote`}>
            Trabalho remoto
          </h2>
          <p className={styles.help}>
            Escolha um tipo e as vagas do outro perdem pontos. Se aceita os dois, o tipo de trabalho
            não conta na nota.
          </p>
          <Segmented
            name={`${uid}-remote`}
            size="large"
            ariaLabelledBy={`${uid}-remote`}
            options={REMOTE_OPTIONS}
            value={draft.remote === null ? 'any' : draft.remote ? 'remote' : 'onsite'}
            onChange={(v) => {
              state.edit({ ...draft, remote: v === 'any' ? null : v === 'remote' });
            }}
          />
        </section>

        <section className={`${ui.card} ${styles.section}`} aria-labelledby={`${uid}-weights`}>
          <h2 className={styles.title} id={`${uid}-weights`}>
            O que pesa mais na nota
          </h2>
          <p className={styles.help}>
            Mova os controles para dar mais importância a um critério. Os pesos são relativos: o
            total sempre vira 100%.
          </p>
          <div className={styles.weights}>
            {CRITERIA.map((c, idx) => {
              const on = applicable(draft, c.key);
              const pct = shares[idx];
              const id = `${uid}-w-${c.key}`;
              let note: string;
              if (!on && c.off) note = c.off;
              else if (draft.weights[c.key] === 0) note = 'Ignorado: não muda a nota.';
              else note = `Vale ${String(pct)}% da nota. ${c.help}`;
              return (
                <div key={c.key}>
                  <div className={styles.weightTop}>
                    <label className={styles.weightLabel} htmlFor={id}>
                      {c.label}
                    </label>
                    <output className={styles.weightValue} htmlFor={id}>
                      {on ? `${String(pct)}%` : '0%'}
                    </output>
                  </div>
                  <Slider
                    id={id}
                    min={0}
                    max={10}
                    step={0.5}
                    value={on ? draft.weights[c.key] : 0}
                    onChange={(v) => {
                      setWeight(c.key, v);
                    }}
                    disabled={!on}
                    valueText={on ? `${c.label} ${String(pct)}%` : `${c.label}, não entra na nota`}
                    describedBy={`${id}-note`}
                  />
                  <p className={styles.weightNote} id={`${id}-note`}>
                    {note}
                  </p>
                </div>
              );
            })}
          </div>
          {noneActive ? (
            <p className={styles.info}>
              Nenhum critério está ativo, então todas as vagas ficam com nota 0. Adicione
              tecnologias, palavras-chave, uma senioridade ou escolha só remoto ou só presencial.
            </p>
          ) : (
            sum === 0 && (
              <p className={styles.warn}>
                Todos os pesos estão zerados. Dê peso a pelo menos um critério.
              </p>
            )
          )}
        </section>

        <GreenhouseCompanies
          companies={draft.greenhouseCompanies}
          saved={state.saved?.greenhouseCompanies ?? draft.greenhouseCompanies}
          saveBarVisible={saveBarVisible(state)}
          onPendingChange={setTypedCompany}
          onChange={(greenhouseCompanies) => {
            state.edit({ ...draft, greenhouseCompanies });
          }}
        />
      </div>
    );
  }

  return (
    <section aria-label="Perfil">
      <div className={styles.page}>
        {header}
        {content}
        <div className={styles.spacer} aria-hidden="true" />
      </div>
      <SaveBar state={state} typedCompany={typedCompany} />
    </section>
  );
}
