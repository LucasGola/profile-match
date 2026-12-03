import { useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import ui from '../styles/ui.module.css';
import { CloseIcon } from './Icons';
import styles from './TagField.module.css';

type Props = {
  value: string[];
  onChange: (next: string[]) => void;
  labelledBy: string;
  describedBy?: string;
  /** Só exibição (ex.: grafia oficial de tecnologias). O valor guardado segue em minúsculas. */
  formatTerm?: (term: string) => string;
};

// Campo de tags: Enter ou vírgula adiciona; Backspace no campo vazio remove a última; colar texto com
// vírgulas divide em vários; sair do campo guarda o que foi digitado. O que se vê é o que se salva:
// texto com trim e em minúsculas (o backend normaliza assim).
export function TagField({ value, onChange, labelledBy, describedBy, formatTerm = (t) => t }: Props) {
  const [text, setText] = useState('');

  const addMany = (raws: string[]) => {
    const seen = new Set(value.map((v) => v.toLowerCase()));
    const additions: string[] = [];
    for (const raw of raws) {
      const tag = raw.trim().toLowerCase();
      if (!tag || seen.has(tag)) continue;
      seen.add(tag);
      additions.push(tag);
    }
    if (additions.length > 0) onChange([...value, ...additions]);
  };

  const commit = () => {
    addMany(text.split(','));
    setText('');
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
      addMany(pasted.split(','));
      setText('');
    }
  };

  return (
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
        className={styles.input}
        value={text}
        placeholder="Digite e aperte Enter"
        autoComplete="off"
        autoCapitalize="none"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        onChange={(e) => {
          setText(e.target.value);
        }}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onBlur={commit}
      />
      <button
        type="button"
        className={`${ui.btn} ${styles.add}`}
        onMouseDown={(e) => {
          // evita a perda de foco do campo, que já guardaria o texto e deixaria o clique sem efeito
          e.preventDefault();
        }}
        onClick={commit}
      >
        Adicionar
      </button>
    </div>
  );
}
