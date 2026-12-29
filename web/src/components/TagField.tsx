import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { foldTerm } from '../lib/format';
import ui from '../styles/ui.module.css';
import { CloseIcon } from './Icons';
import styles from './TagField.module.css';

type Props = {
  value: string[];
  onChange: (next: string[]) => void;
  labelledBy: string;
  describedBy?: string;
  /** Para quem precisa devolver o foco ao campo de fora (ex.: troca de grafia). */
  inputId?: string;
  /** Só exibição (ex.: grafia oficial de tecnologias). O valor guardado segue em minúsculas. */
  formatTerm?: (term: string) => string;
  /**
   * Chamado com o termo já normalizado (trim e minúsculas) antes de adicioná-lo. Devolve a mensagem de
   * conflito se o termo já está em outro campo (nada é adicionado), ou null se pode adicionar.
   */
  conflictFor?: (term: string) => string | null;
};

type Blocked = { raw: string; message: string };

// Campo de tags: Enter ou vírgula adiciona; Backspace no campo vazio remove a última; colar texto com
// vírgulas divide em vários; sair do campo guarda o que foi digitado. O que se vê é o que se salva:
// texto com trim e em minúsculas (o backend normaliza assim). Duplicado (sem diferenciar caixa nem
// acento) é ignorado em silêncio. Termo que conflita com outro campo não vira chip: o texto fica no
// campo e a mensagem aparece abaixo, até a pessoa editar.
export function TagField({
  value,
  onChange,
  labelledBy,
  describedBy,
  inputId,
  formatTerm = (t) => t,
  conflictFor,
}: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  // Adiciona os termos até achar um em conflito: os anteriores entram, o conflitante e o resto ficam de fora.
  const addMany = (raws: string[]): Blocked | null => {
    const seen = new Set(value.map(foldTerm));
    const additions: string[] = [];
    let blocked: Blocked | null = null;
    for (const raw of raws) {
      const tag = raw.trim().toLowerCase();
      if (!tag) continue;
      const message = conflictFor?.(tag) ?? null;
      if (message) {
        blocked = { raw: raw.trim(), message };
        break;
      }
      const key = foldTerm(tag);
      if (seen.has(key)) continue;
      seen.add(key);
      additions.push(tag);
    }
    if (additions.length > 0) onChange([...value, ...additions]);
    return blocked;
  };

  // `refocus`: Enter, vírgula, "Adicionar" e colar devolvem o foco ao campo. Ao sair do campo (blur) não,
  // para não prender a pessoa nele.
  const submit = (raws: string[], refocus: boolean) => {
    const blocked = addMany(raws);
    if (blocked) {
      setText(blocked.raw);
      setError(blocked.message);
      if (refocus) inputRef.current?.focus();
    } else {
      setText('');
      setError(null);
    }
  };

  const commit = (refocus = true) => {
    submit(text.split(','), refocus);
  };

  const removeAt = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Backspace' && text === '' && value.length > 0) {
      removeAt(value.length - 1);
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (pasted.includes(',')) {
      e.preventDefault();
      submit(pasted.split(','), true);
    }
  };

  const described = [describedBy, error ? errorId : undefined].filter(Boolean).join(' ');

  return (
    <div>
      <div className={styles.box}>
        {value.map((tag, i) => (
          <span key={tag} className={styles.chip}>
            {formatTerm(tag)}
            <button
              type="button"
              className={styles.remove}
              aria-label={`Remover ${formatTerm(tag)}`}
              onClick={() => {
                removeAt(i);
              }}
            >
              <CloseIcon />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={inputId}
          className={styles.input}
          value={text}
          placeholder="Digite e aperte Enter"
          autoComplete="off"
          autoCapitalize="none"
          aria-labelledby={labelledBy}
          aria-describedby={described || undefined}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => {
            commit(false);
          }}
        />
        <button
          type="button"
          className={`${ui.btn} ${styles.add}`}
          onMouseDown={(e) => {
            // evita a perda de foco do campo, que já guardaria o texto e deixaria o clique sem efeito
            e.preventDefault();
          }}
          onClick={() => {
            commit();
          }}
        >
          Adicionar
        </button>
      </div>
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
