import { useEffect, useState, useSyncExternalStore } from 'react';

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', notify);
      return () => {
        mql.removeEventListener('change', notify);
      };
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Relógio que avança a cada minuto, para os "há 9 horas" não ficarem velhos. */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => {
      clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}

/** Enquanto `locked`, o resto da página fica inerte e sem rolagem (folha de filtros, detalhe em tela cheia). */
export function useOverlayLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;
    const root = document.getElementById('root');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (root) root.inert = true;
    return () => {
      document.body.style.overflow = prevOverflow;
      if (root) root.inert = false;
    };
  }, [locked]);
}
