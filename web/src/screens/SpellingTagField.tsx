import { useId } from 'react';
import type { ComponentProps } from 'react';
import { flushSync } from 'react-dom';
import { TagField } from '../components/TagField';
import { foldTerm, UNMATCHED_SPELLINGS } from '../lib/format';
import ui from '../styles/ui.module.css';
import styles from './Perfil.module.css';

type Props = Omit<ComponentProps<typeof TagField>, 'inputId'>;

/**
 * Campo de tags com o aviso de grafia (issues #109 e #117): um aviso por termo que não encontra nada,
 * com a troca no mesmo lugar do chip. Os ids são por campo: o mesmo termo pode estar nos dois.
 */
export function SpellingTagField({ describedBy, ...field }: Props) {
  const uid = useId();
  const inputId = `${uid}-input`;
  const { value, onChange, conflictFor } = field;

  const spellings = value.flatMap((term) => {
    const key = foldTerm(term);
    return Object.hasOwn(UNMATCHED_SPELLINGS, key)
      ? [{ term, id: `${uid}-spelling-${key}`, ...UNMATCHED_SPELLINGS[key] }]
      : [];
  });

  const swap = (term: string, use: string) => {
    // Se o termo certo já está na lista, só sai o errado: nada de duplicar.
    const next = value.some((t) => foldTerm(t) === foldTerm(use))
      ? value.filter((t) => t !== term)
      : value.map((t) => (t === term ? use : t));
    // Redesenha antes de mexer no foco: o campo que perder o foco guarda o texto pendente já
    // conferindo conflito contra a lista trocada (ex.: "node" pendente em Termos a evitar).
    flushSync(() => {
      onChange(next);
    });
    // O botão clicado some junto com o aviso: sem isto o foco cairia no body.
    document.getElementById(inputId)?.focus({ preventScroll: true });
  };

  return (
    <>
      <TagField
        {...field}
        inputId={inputId}
        describedBy={[describedBy, ...spellings.map((s) => s.id)].filter(Boolean).join(' ')}
      />
      <div className={styles.spellings} role="status">
        {spellings.map(({ term, id, jobs, use }) => {
          // Termo certo em "Termos a evitar": trocar criaria contradição, então não há botão.
          const blocked = conflictFor?.(use);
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
                    swap(term, use);
                  }}
                >
                  Trocar por “{use}”
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
