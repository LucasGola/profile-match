import { foldTerm, plural } from './format';

// O backend junta cópias da mesma vaga em vários países ou cidades em um só `location`, separado por ";"
// (issue #82). Só o ponto e vírgula separa: vírgula faz parte do nome ("Remote, Brazil", "São Paulo, SP").
// Espaços sobrando e partes vazias ou repetidas (sem diferenciar caixa nem acento) saem.
export function parseLocations(raw: string | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  return raw
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      const key = foldTerm(part);
      if (part === '' || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

// Com o fecho "e mais N locais", os nomes que passam de NAMES_LIMIT caracteres (só nomes de região com
// descrição entre parênteses) cortam na última palavra inteira e ganham "…", para nomes e fecho caberem em
// 2 linhas a 320px. Medido com 300 combinações de nomes comuns e longos: 60 perdeu o fecho em 6; 55 e 50 em
// nenhuma. Fica em 50 também para a meta da vaga da fixture com 2 nomes longos (Spain ... ou Portugal ...)
// caber em 1 linha de 360px ao lado do tempo no laptop (3 linhas de meta, não 4). O texto completo fica no
// `title` e no campo "Locais" do detalhe.
const NAMES_LIMIT = 50;

function shorten(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit + 1);
  const space = cut.lastIndexOf(' ');
  // Não deixa "ou", hífen, vírgula ou "(" pendurados antes das reticências.
  const trim = (t: string) => t.replace(/(\s+ou)?[\s\-–,;(]*$/, '');
  let head = trim(space > 0 ? cut.slice(0, space) : text.slice(0, limit));
  // Parêntese aberto sem fechar ("Portugal (Lisbon"): volta para antes dele.
  const open = head.lastIndexOf('(');
  if (open > 0 && open > head.lastIndexOf(')')) head = trim(head.slice(0, open));
  return `${head}…`;
}

// Texto da linha de vaga em duas partes, para o fecho nunca ser cortado junto com os nomes:
// `names` (pode ser encurtado com reticências) e `more` (sempre inteiro; vazio com menos de três locais).
// Nenhum "Local não informado"; um, como veio; dois "A ou B"; três ou mais "A ou B" + "e mais N locais"
// ("e mais 1 local" no singular). O "ou" diz que são alternativas.
export function locationParts(locations: string[]): { names: string; more: string } {
  if (locations.length === 0) return { names: 'Local não informado', more: '' };
  if (locations.length === 1) return { names: locations[0], more: '' };
  const [first, second, ...rest] = locations;
  const names = `${first} ou ${second}`;
  if (rest.length === 0) return { names, more: '' };
  return { names: shorten(names, NAMES_LIMIT), more: `e mais ${String(rest.length)} ${plural(rest.length, 'local', 'locais')}` };
}

// Texto corrido do resumo ("A ou B e mais N locais"), usado onde não há corte (meta do detalhe).
export function locationSummary(locations: string[]): string {
  const { names, more } = locationParts(locations);
  return more === '' ? names : `${names} ${more}`;
}

// Dica nativa (title) da linha quando há mais de um local: a lista completa, um por linha.
export function locationTooltip(locations: string[]): string | undefined {
  if (locations.length < 2) return undefined;
  return `Vale para qualquer um destes locais:\n${locations.join('\n')}`;
}
