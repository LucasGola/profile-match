import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Profile, Weights } from '../types';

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

export function sameProfile(a: Profile, b: Profile): boolean {
  return (
    sameList(a.stack, b.stack) &&
    sameList(a.keywords, b.keywords) &&
    sameList(a.avoid, b.avoid) &&
    a.seniority === b.seniority &&
    a.remote === b.remote &&
    WEIGHT_KEYS.every((k) => a.weights[k] === b.weights[k])
  );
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
  /** Sobe a cada perfil salvo: as notas das vagas mudam e as telas buscam de novo. */
  version: number;
  edit: (next: Profile) => void;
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

  const edit = useCallback((next: Profile) => {
    window.clearTimeout(timer.current);
    setDraft(next);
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
    setSavePhase('saving');
    // O perfil inteiro vai junto, com o `matching` carregado devolvido sem mudar.
    api
      .saveProfile(draft)
      .then((res) => {
        setSaved(res.profile);
        setDraft(res.profile);
        setAdjusted(false);
        setRescored(res.rescored);
        setVersion((n) => n + 1);
        setSavePhase('success');
        timer.current = window.setTimeout(() => {
          setSavePhase('idle');
        }, SUCCESS_MS);
      })
      .catch(() => {
        setSavePhase('error');
      });
  }, [draft]);

  const reload = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  const dirty = saved !== null && draft !== null && (adjusted || !sameProfile(saved, draft));

  return { status, saved, draft, dirty, adjusted, savePhase, rescored, version, edit, discard, save, reload };
}
