import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { DEFAULT_GREENHOUSE_COMPANIES } from '../lib/constants';
import { joinPt, plural, relativeTime } from '../lib/format';
import { useMediaQuery, useNow } from '../lib/hooks';
import { useGreenhouseBoards } from '../lib/useGreenhouseBoards';
import ui from '../styles/ui.module.css';
import type { GreenhouseBoard, GreenhouseCompany } from '../types';
import styles from './GreenhouseCompanies.module.css';
import profileStyles from './Perfil.module.css';

type Props = {
  /** Lista do rascunho. */
  companies: GreenhouseCompany[];
  /** Lista salva: empresa que não está nela aparece marcada como "ainda não salva". */
  saved: GreenhouseCompany[];
  /** A barra de salvar está na tela: é quando uma empresa digitada e não adicionada vai ficar de fora do que for salvo. */
  saveBarVisible: boolean;
  /** Avisa a página quando há texto nos campos de nova empresa que ainda não virou empresa (a barra de salvar também diz isso). */
  onPendingChange: (pending: boolean) => void;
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

/** Texto do resumo acima da lista, a partir das linhas que já têm resultado e de quantas ainda não têm. */
function summarize(rows: GreenhouseBoard[], fresh: number, time: string): string {
  const freshPart = `${String(fresh)} ${plural(fresh, 'nova entra', 'novas entram')} na próxima coleta`;
  if (rows.length === 0) return `${freshPart.charAt(0).toUpperCase()}${freshPart.slice(1)}.`;
  const withJobs = rows.filter((r) => r.status === 'ok' && (r.jobCount ?? 0) > 0).length;
  const zero = rows.filter((r) => r.status === 'ok' && (r.jobCount ?? 0) === 0).length;
  const notFound = rows.filter((r) => r.status === 'not_found').length;
  const failed = rows.filter((r) => r.status === 'error').length;
  const parts: string[] = [];
  if (withJobs) parts.push(`${String(withJobs)} com vagas`);
  if (zero) parts.push(`${String(zero)} sem vagas abertas`);
  if (notFound) parts.push(`${String(notFound)} sem página de vagas no Greenhouse`);
  if (failed) parts.push(`${String(failed)} ${plural(failed, 'falhou', 'falharam')}`);
  if (fresh) parts.push(freshPart);
  return `Última coleta, ${time}: ${joinPt(parts)}. Os números são as vagas do quadro da empresa, antes do filtro de nota da tela Vagas.`;
}

/** Resultado da última coleta de uma empresa. Sem registro: a empresa ainda não foi coletada. */
function RowStatus({
  board,
  summaryTime,
  now,
  narrow,
}: {
  board: GreenhouseBoard | null;
  summaryTime: string;
  now: number;
  narrow: boolean;
}) {
  let label;
  let time = null;
  if (!board) {
    label = <span className={`${styles.st} ${styles.stPending}`}>Entra na próxima coleta</span>;
  } else {
    if (board.status === 'not_found') {
      label = <span className={`${styles.st} ${styles.stNotFound}`}>Sem página de vagas no Greenhouse</span>;
    } else if (board.status === 'error') {
      label = <span className={`${styles.st} ${styles.stError}`}>Falhou na última coleta</span>;
    } else if ((board.jobCount ?? 0) === 0) {
      label = <span className={`${styles.st} ${styles.stZero}`}>0 vagas</span>;
    } else {
      const n = board.jobCount ?? 0;
      label = (
        <span className={`${styles.st} ${styles.stOk}`}>
          {n} {plural(n, 'vaga', 'vagas')}
        </span>
      );
    }
    // A hora só aparece na linha que foi checada em outro momento que o resto (o resumo já diz a da maioria).
    const rowTime = relativeTime(board.checkedAt, now);
    if (rowTime !== summaryTime) time = <span className={styles.stime}>· {rowTime}</span>;
  }
  return (
    <span className={narrow ? styles.statusNarrow : styles.statusWide}>
      {label}
      {time}
    </span>
  );
}

export function GreenhouseCompanies({ companies, saved, saveBarVisible, onPendingChange, onChange }: Props) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const addTitleId = `${uid}-add`;
  const nameId = `${uid}-name`;
  const tokenId = `${uid}-token`;
  const tokenHelpId = `${uid}-token-help`;
  const tokenHintId = `${uid}-token-hint`;
  const pendingHintId = `${uid}-pending-hint`;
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

  const now = useNow();
  const narrow = useMediaQuery('(max-width: 1023px)');
  const boardsState = useGreenhouseBoards();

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
  // Texto nos campos que ainda não virou empresa: só vale avisar quando dá para salvar sem ela. Erro vermelho visível já diz que algo está errado.
  const pendingTyped = name.trim() !== '' || token.trim() !== '';
  const pendingHint = pendingTyped && saveBarVisible && !nameError && !tokenError;

  // Na barra de salvar vale mesmo com erro vermelho nos campos: o texto continua sem entrar no que for salvo.
  useEffect(() => {
    onPendingChange(pendingTyped);
  }, [pendingTyped, onPendingChange]);
  useEffect(() => {
    return () => {
      onPendingChange(false);
    };
  }, [onPendingChange]);

  // O resultado só vale para empresa que está na lista SALVA: a coleta usa a lista salva, não o rascunho.
  const boardsReady = boardsState.status === 'ready';
  const byToken = new Map<string, GreenhouseBoard>();
  if (boardsState.status === 'ready') for (const b of boardsState.boards) byToken.set(b.boardToken, b);
  const boardFor = (tokenOf: string): GreenhouseBoard | null =>
    boardsReady && savedTokens.has(tokenOf) ? (byToken.get(tokenOf) ?? null) : null;
  const rows = companies.map((c) => ({ company: c, board: boardFor(c.boardToken) }));
  const collected = rows.flatMap((r) => (r.board ? [r.board] : []));
  const latest = collected.reduce((m, b) => Math.max(m, new Date(b.checkedAt).getTime()), 0);
  const summaryTime = collected.length > 0 ? relativeTime(new Date(latest).toISOString(), now) : '';
  const neverCollected = boardsState.status === 'ready' && boardsState.boards.length === 0;
  const hasNotFound = collected.some((b) => b.status === 'not_found');
  const hasError = collected.some((b) => b.status === 'error');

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
          {boardsState.status === 'loading' && (
            <p className={styles.statSummary} role="status">
              Carregando o resultado da última coleta...
            </p>
          )}
          {boardsState.status === 'error' && (
            <p className={styles.statSummary} role="status">
              Não foi possível carregar o resultado da última coleta. A lista continua funcionando
              normalmente.
            </p>
          )}
          {boardsReady && (
            <p className={styles.statSummary}>
              {neverCollected
                ? 'O Greenhouse ainda não foi coletado. O resultado de cada empresa aparece aqui depois da próxima coleta.'
                : summarize(collected, count - collected.length, summaryTime)}
            </p>
          )}
          <ul
            ref={listRef}
            className={`${ui.card} ${styles.list}`}
            aria-label="Empresas pesquisadas no Greenhouse"
          >
            {rows.map(({ company: c, board }, i) => {
              const isNew = !savedTokens.has(c.boardToken);
              const status = boardsReady ? (
                <RowStatus board={board} summaryTime={summaryTime} now={now} narrow={narrow} />
              ) : null;
              return (
                <li key={c.boardToken} className={`${styles.row} ${isNew ? styles.rowNew : ''}`}>
                  <span className={styles.info}>
                    <span className={styles.companyName}>{c.name}</span>
                    <span className={styles.token}>
                      Token: {c.boardToken}
                      {isNew && <span className={styles.newMark}>Adicionada, ainda não salva</span>}
                    </span>
                    {narrow && status}
                  </span>
                  {!narrow && status}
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
      {boardsReady && hasNotFound && (
        <p className={styles.note}>
          Sem página de vagas no Greenhouse quer dizer que o Greenhouse não tem uma página de vagas
          com esse token. A empresa provavelmente usa outro sistema, como o Gupy, ou o token está
          errado. Ela pode ficar na lista, só não traz vagas.
        </p>
      )}
      {boardsReady && hasError && (
        <p className={styles.note}>
          Falhou na última coleta quer dizer que o Greenhouse não respondeu ou deu erro nessa
          empresa. A próxima coleta tenta de novo.
        </p>
      )}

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
            <button
              type="submit"
              className={ui.btn}
              aria-describedby={pendingHint ? pendingHintId : undefined}
            >
              Adicionar empresa
            </button>
            {pendingHint && (
              <p className={styles.pendingHint} id={pendingHintId}>
                Você digitou uma empresa que ainda não foi adicionada, então ela não será salva. Clique em Adicionar empresa.
              </p>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
