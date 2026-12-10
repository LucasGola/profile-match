import { useEffect, useState } from 'react';
import { api } from '../api';
import type { GreenhouseBoard } from '../types';

export type BoardsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; boards: GreenhouseBoard[] };

/** Resultado da última coleta de cada empresa do Greenhouse. Falhar aqui nunca bloqueia o Perfil. */
export function useGreenhouseBoards(): BoardsState {
  const [state, setState] = useState<BoardsState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    api
      .getGreenhouseBoards()
      .then((boards) => {
        if (active) setState({ status: 'ready', boards });
      })
      .catch(() => {
        if (active) setState({ status: 'error' });
      });
    return () => {
      active = false;
    };
  }, []);

  return state;
}
