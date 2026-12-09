import type { GreenhouseCompany } from '../types';

export const DEFAULT_MIN_SCORE = 60;

/** Lista padrão de empresas do Greenhouse (a mesma do backend), usada por "Restaurar lista padrão". */
export const DEFAULT_GREENHOUSE_COMPANIES: readonly GreenhouseCompany[] = [
  { name: 'Nubank', boardToken: 'nubank' },
  { name: 'Stone', boardToken: 'stone' },
  { name: 'iFood', boardToken: 'ifood' },
  { name: 'Mercado Livre', boardToken: 'mercadolivre' },
  { name: 'VTEX', boardToken: 'vtex' },
  { name: 'TOTVS', boardToken: 'totvs' },
  { name: 'C6 Bank', boardToken: 'c6bank' },
  { name: 'QuintoAndar', boardToken: 'quintoandar' },
  { name: 'Wellhub (Gympass)', boardToken: 'gympass' },
  { name: 'PagBank', boardToken: 'pagseguro' },
];
