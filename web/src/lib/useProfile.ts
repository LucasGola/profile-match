import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { GreenhouseCompany, Profile, Weights } from '../types';

export type LoadStatus = 'loading' | 'error' | 'ready';
export type SavePhase = 'idle' | 'saving' | 'success' | 'error';

const WEIGHT_KEYS: (keyof Weights)[] = ['stack', 'keywords', 'seniority', 'remote'];
const WEIGHT_MAX = 10;
const SUCCESS_MS = 3500;

/** Leva os pesos para a escala 0 a 10 do slider (passo 0,5). A nota é relativa, então escalar tudo não a muda. */
function fitWeights(weights: Weights): Weights {
  const max = Math.max(...WEIGHT_KEYS.map((k) => weights[k]));
  const scale = max > WEIGHT_MAX ? WEIGHT_MAX / max : 1;
  const out = { ...weights };
  for (const k of WEIGHT_KEYS) out[k] = Math.round(weights[k] * scale * 2) / 2;
  return out;
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function sameCompanies(a: GreenhouseCompany[], b: GreenhouseCompany[]): boolean {
  return a.length === b.length && a.every((c, i) => c.name === b[i].name && c.boardToken === b[i].boardToken);
}

/** Igual em tudo o que muda a nota das vagas (tudo menos a lista de empresas do Greenhouse). */
function sameScoring(a: Profile, b: Profile): boolean {
  return (
    sameList(a.stack, b.stack) &&
    sameList(a.keywords, b.keywords) &&
    sameList(a.avoid, b.avoid) &&
    a.seniority === b.seniority &&
    a.remote === b.remote &&
    WEIGHT_KEYS.every((k) => a.weights[k] === b.weights[k])
  );
}

export function sameProfile(a: Profile, b: Profile): boolean {
  return sameScoring(a, b) && sameCompanies(a.greenhouseCompanies, b.greenhouseCompanies);
}

export interface ProfileState {
  status: LoadStatus;
  saved: Profile | null;
  draft: Profile | null;
  dirty: boolean;
  /** Os pesos carregados estavam fora da escala do slider e foram reescalados no rascunho. */
  adjusted: boolean;
  savePhase: SavePhase;
  rescored: number;
  /** O último salvamento mudou só a lista de empresas (as notas não mudaram, nada foi recalculado). */
  savedOnlyCompanies: boolean;
  /** Sobe a cada perfil salvo: as notas das vagas mudam e as telas buscam de novo. */
  version: number;
  /**
   * Recebe o rascunho atual, não um objeto pronto: duas edições no mesmo evento (troca de grafia e o
   * texto pendente de outro campo) se somam em vez de a segunda apagar a primeira.
   */
  edit: (change: (current: Profile) => Profile) => void;
  discard: () => void;
  save: () => void;
  reload: () => void;
}

/** Perfil salvo e rascunho vivem acima das telas: o rascunho sobrevive à troca de aba. */
export function useProfile(): ProfileState {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [saved, setSaved] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [adjusted, setAdjusted] = useState(false);
  const [savePhase, setSavePhase] = useState<SavePhase>('idle');
  const [rescored, setRescored] = useState(0);
  const [savedOnlyCompanies, setSavedOnlyCompanies] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [version, setVersion] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    api
      .getProfile()
      .then((profile) => {
        if (!active) return;
        const weights = fitWeights(profile.weights);
        const changed = WEIGHT_KEYS.some((k) => weights[k] !== profile.weights[k]);
        setSaved(profile);
        setDraft(changed ? { ...profile, weights } : profile);
        setAdjusted(changed);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  const edit = useCallback((change: (current: Profile) => Profile) => {
    window.clearTimeout(timer.current);
    setDraft((current) => (current ? change(current) : current));
    setSavePhase((phase) => (phase === 'saving' ? phase : 'idle'));
  }, []);

  const discard = useCallback(() => {
    if (!saved) return;
    setDraft({ ...saved, weights: fitWeights(saved.weights) });
    setSavePhase('idle');
  }, [saved]);

  const save = useCallback(() => {
    if (!draft) return;
    window.clearTimeout(timer.current);
    // Decidido antes do PUT: depois dele, salvo e rascunho ficam iguais e a diferença se perde.
    const onlyCompanies =
      saved !== null && sameScoring(saved, draft) && !sameCompanies(saved.greenhouseCompanies, draft.greenhouseCompanies);
    setSavePhase('saving');
    // O perfil inteiro vai junto, com o `matching` carregado devolvido sem mudar.
    api
      .saveProfile(draft)
      .then((res) => {
        setSaved(res.profile);
        setDraft(res.profile);
        setAdjusted(false);
        setRescored(res.rescored);
        setSavedOnlyCompanies(onlyCompanies);
        setVersion((n) => n + 1);
        setSavePhase('success');
        timer.current = window.setTimeout(() => {
          setSavePhase('idle');
        }, SUCCESS_MS);
      })
      .catch(() => {
        setSavePhase('error');
      });
  }, [draft, saved]);

  const reload = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  const dirty = saved !== null && draft !== null && (adjusted || !sameProfile(saved, draft));

  return { status, saved, draft, dirty, adjusted, savePhase, rescored, savedOnlyCompanies, version, edit, discard, save, reload };
}
