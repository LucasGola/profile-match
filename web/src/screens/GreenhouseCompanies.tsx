import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { DEFAULT_GREENHOUSE_COMPANIES } from '../lib/constants';
import { plural } from '../lib/format';
import ui from '../styles/ui.module.css';
import type { GreenhouseCompany } from '../types';
import styles from './GreenhouseCompanies.module.css';
import profileStyles from './Perfil.module.css';

type Props = {
  /** Lista do rascunho. */
  companies: GreenhouseCompany[];
  /** Lista salva: empresa que não está nela aparece marcada como "ainda não salva". */
  saved: GreenhouseCompany[];
  onChange: (next: GreenhouseCompany[]) => void;
};

type FocusTarget = { kind: 'remove'; token: string } | { kind: 'count' } | { kind: 'restore' };

const q = (text: string) => `“${text}”`;

function isDefaultList(list: GreenhouseCompany[]): boolean {
  return (
    list.length === DEFAULT_GREENHOUSE_COMPANIES.length &&
    list.every(
      (c, i) =>
        c.boardToken === DEFAULT_GREENHOUSE_COMPANIES[i].boardToken &&
        c.name === DEFAULT_GREENHOUSE_COMPANIES[i].name,
    )
  );
}

/** Token de um endereço colado (boards.greenhouse.io/x ou job-boards.greenhouse.io/x), se der para achar. */
function tokenFromUrl(text: string): string | null {
  const embed = /boards\.greenhouse\.io\/embed\/job_board\?(?:[^#\s]*&)?for=([^&#\s]+)/i.exec(text);
  if (embed) return embed[1].toLowerCase();
  const plain = /boards\.greenhouse\.io\/([^/?#\s]+)/i.exec(text);
  return plain ? plain[1].toLowerCase() : null;
}

type TokenCheck = { error: string } | { token: string };

function checkToken(raw: string, list: GreenhouseCompany[]): TokenCheck {
  const text = raw.trim();
  if (!text) return { error: 'Escreva o token do board.' };
  if (/[/.:]/.test(text)) {
    const found = tokenFromUrl(text);
    return {
      error: found
        ? `Cole só o token, não o endereço inteiro. Neste endereço, o token é ${q(found)}.`
        : 'Cole só o token, não o endereço inteiro. É o trecho que vem depois de greenhouse.io/.',
    };
  }
  const token = text.toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(token)) {
    return { error: 'O token não pode ter espaços nem símbolos. Use só letras, números, hífen ou sublinhado.' };
  }
  if (!/^[a-z0-9]/.test(token)) return { error: 'O token precisa começar com uma letra ou um número.' };
  const dup = list.find((c) => c.boardToken === token);
  if (dup) return { error: `${q(token)} já está na lista, como ${dup.name}.` };
  return { token };
}

/** Aviso (não é erro) quando o token tem maiúsculas: ele é salvo em minúsculas. */
function lowercaseHint(raw: string): string | null {
  const text = raw.trim();
  if (!text || text === text.toLowerCase() || /[\s/.:]/.test(text)) return null;
  return `Vamos salvar como ${q(text.toLowerCase())}: o token fica em minúsculas.`;
}

export function GreenhouseCompanies({ companies, saved, onChange }: Props) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const addTitleId = `${uid}-add`;
  const nameId = `${uid}-name`;
  const tokenId = `${uid}-token`;
  const tokenHelpId = `${uid}-token-help`;
  const tokenHintId = `${uid}-token-hint`;
  const nameErrorId = `${uid}-name-error`;
  const tokenErrorId = `${uid}-token-error`;

  const [name, setName] = useState('');
  const [token, setToken] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  // A confirmação vale enquanto a empresa recém-adicionada não foi salva: depois de salvar, "falta salvar" seria mentira.
  const [added, setAdded] = useState<{ name: string; token: string } | null>(null);

  const listRef = useRef<HTMLUListElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<HTMLInputElement>(null);
  const countRef = useRef<HTMLParagraphElement>(null);
  const restoreRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<FocusTarget | null>(null);

  // Depois de remover ou restaurar, o botão clicado some ou fica desabilitado: o foco vai para um vizinho.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    if (target.kind === 'count') countRef.current?.focus();
    else if (target.kind === 'restore') restoreRef.current?.focus();
    else {
      const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-token]') ?? [];
      for (const b of buttons) {
        if (b.dataset.token === target.token) b.focus();
      }
    }
  }, [companies]);

  const savedTokens = new Set(saved.map((c) => c.boardToken));
  const notice =
    added && !savedTokens.has(added.token) && companies.some((c) => c.boardToken === added.token)
      ? `${q(added.name)} entrou na lista. Falta salvar para valer na próxima coleta.`
      : null;
  const count = companies.length;
  const hint = tokenError ? null : lowercaseHint(token);
  const isDefault = isDefaultList(companies);

  const remove = (index: number) => {
    const neighbor = companies[index + 1] ?? companies[index - 1];
    pendingFocus.current = neighbor
      ? { kind: 'remove', token: neighbor.boardToken }
      : { kind: 'restore' };
    setAdded(null);
    onChange(companies.filter((_, i) => i !== index));
  };

  const restore = () => {
    pendingFocus.current = { kind: 'count' };
    setAdded(null);
    onChange(DEFAULT_GREENHOUSE_COMPANIES.map((c) => ({ ...c })));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const nextNameError = trimmed ? null : 'Escreva o nome da empresa.';
    const checked = checkToken(token, companies);
    const nextTokenError = 'error' in checked ? checked.error : null;
    setNameError(nextNameError);
    setTokenError(nextTokenError);
    setAdded(null);
    if (nextNameError) {
      nameRef.current?.focus();
      return;
    }
    if ('error' in checked) {
      tokenRef.current?.focus();
      return;
    }
    onChange([...companies, { name: trimmed, boardToken: checked.token }]);
    setAdded({ name: trimmed, token: checked.token });
    setName('');
    setToken('');
    nameRef.current?.focus();
  };

  const tokenDescribed = [tokenHelpId, hint ? tokenHintId : '', tokenError ? tokenErrorId : '']
    .filter(Boolean)
    .join(' ');

  return (
    <section className={`${ui.card} ${profileStyles.section}`} aria-labelledby={titleId}>
      <h2 className={profileStyles.title} id={titleId}>
        Empresas no Greenhouse
      </h2>
      <p className={profileStyles.help}>
        Escolha em quais empresas o Profile Match busca vagas. A coleta roda a cada 30 minutos e usa a
        lista salva aqui.
      </p>

      {count === 0 ? (
        <div className={styles.empty} role="status">
          <h3 className={styles.emptyTitle}>Nenhuma empresa na lista</h3>
          <p className={styles.emptyText}>
            Sem empresas, o Greenhouse não é coletado e nenhuma vaga nova chega por ele. Adicione uma
            empresa abaixo ou volte para a lista padrão.
          </p>
          <button
            ref={restoreRef}
            type="button"
            className={`${ui.btn} ${ui.btnPrimary}`}
            onClick={restore}
          >
            Restaurar lista padrão
          </button>
        </div>
      ) : (
        <>
          <div className={styles.listHead}>
            <p className={styles.count} ref={countRef} tabIndex={-1}>
              {count} {plural(count, 'empresa', 'empresas')} na lista
            </p>
            <button
              ref={restoreRef}
              type="button"
              className={ui.btn}
              disabled={isDefault}
              onClick={restore}
            >
              Restaurar lista padrão
            </button>
          </div>
          <ul
            ref={listRef}
            className={`${ui.card} ${styles.list}`}
            aria-label="Empresas pesquisadas no Greenhouse"
          >
            {companies.map((c, i) => {
              const isNew = !savedTokens.has(c.boardToken);
              return (
                <li key={c.boardToken} className={`${styles.row} ${isNew ? styles.rowNew : ''}`}>
                  <span className={styles.info}>
                    <span className={styles.companyName}>{c.name}</span>
                    <span className={styles.token}>
                      Token: {c.boardToken}
                      {isNew && <span className={styles.newMark}>Adicionada, ainda não salva</span>}
                    </span>
                  </span>
                  <button
                    type="button"
                    className={styles.remove}
                    data-token={c.boardToken}
                    aria-label={`Remover ${c.name}`}
                    onClick={() => {
                      remove(i);
                    }}
                  >
                    Remover
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className={styles.note}>
        Depois de salvar, a próxima coleta (a cada 30 minutos) já usa esta lista. Remover uma empresa
        não apaga as vagas que já foram coletadas dela: elas continuam em Vagas.
      </p>

      <div className={styles.addForm}>
        <h3 className={styles.addTitle} id={addTitleId}>
          Adicionar uma empresa
        </h3>
        <p className={styles.addHelp}>Só dá para buscar empresas que usam o Greenhouse.</p>
        <div className={styles.helpBox}>
          <strong>Onde encontro o token?</strong>
          <p>
            Abra a página de vagas da empresa e olhe o endereço. Se ele for{' '}
            <span className={styles.nowrap}>job-boards.greenhouse.io/nubank</span>, o token é{' '}
            <span className={styles.strong}>nubank</span>, o que vem depois da barra.
          </p>
          <p>
            Se o endereço não for do greenhouse.io, a empresa usa outro sistema e não dá para
            adicioná-la aqui.
          </p>
        </div>
        <form onSubmit={submit} noValidate aria-labelledby={addTitleId}>
          <div className={styles.fields}>
            <div>
              <label className={styles.label} htmlFor={nameId}>
                Nome da empresa
              </label>
              <input
                ref={nameRef}
                id={nameId}
                className={styles.input}
                value={name}
                placeholder="Ex.: Nubank"
                autoComplete="off"
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? nameErrorId : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError(null);
                  setAdded(null);
                }}
              />
              {nameError && (
                <p className={styles.error} id={nameErrorId} role="alert">
                  {nameError}
                </p>
              )}
            </div>
            <div>
              <label className={styles.label} htmlFor={tokenId}>
                Token do board
              </label>
              <input
                ref={tokenRef}
                id={tokenId}
                className={styles.input}
                value={token}
                placeholder="Ex.: nubank"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={tokenError ? true : undefined}
                aria-describedby={tokenDescribed}
                onChange={(e) => {
                  setToken(e.target.value);
                  setTokenError(null);
                  setAdded(null);
                }}
              />
              <p className={styles.fieldHelp} id={tokenHelpId}>
                Só o que vem depois de greenhouse.io/, sem barras.
              </p>
              {hint && (
                <p className={styles.fieldHint} id={tokenHintId}>
                  {hint}
                </p>
              )}
              {tokenError && (
                <p className={styles.error} id={tokenErrorId} role="alert">
                  {tokenError}
                </p>
              )}
            </div>
          </div>
          {notice && (
            <p className={styles.notice} role="status">
              {notice}
            </p>
          )}
          <div className={styles.actions}>
            <button type="submit" className={ui.btn}>
              Adicionar empresa
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
