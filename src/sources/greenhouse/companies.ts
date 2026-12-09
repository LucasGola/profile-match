export interface GreenhouseCompany {
  /** Nome legível da empresa. */
  name: string;
  /** Token do board público no Greenhouse: boards-api.../boards/{token}/jobs */
  boardToken: string;
}

/**
 * Empresas cujos boards do Greenhouse são coletados POR PADRÃO.
 *
 * A lista efetiva vem do perfil (`greenhouseCompanies` em `profile.json`,
 * editável na tela Perfil); esta constante é só o default aplicado quando o
 * perfil não define o campo.
 *
 * Parte das empresas usa Gupy/portal próprio e NÃO tem board no Greenhouse
 * (retorna 404) — a coleta isola cada board e ignora os que falham.
 * Verificação em 2026-12-08: stone 152, c6bank 171, gympass 73, quintoandar 89
 * e vtex 30 vagas; nubank existe mas está com 0 vagas; ifood, mercadolivre,
 * totvs e pagseguro retornam 404. Os que retornam 404/0 vagas foram mantidos de
 * propósito, por decisão do usuário (ver #61).
 */
export const DEFAULT_GREENHOUSE_COMPANIES: GreenhouseCompany[] = [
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
