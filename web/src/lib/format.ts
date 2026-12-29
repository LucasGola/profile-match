export const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

// "há poucos minutos", "há 9 horas", "há 2 dias", "há mais de 30 dias"
export function relativeTime(iso: string, now: number): string {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const hours = Math.floor(diff / HOUR_MS);
  if (hours < 1) return 'há poucos minutos';
  if (hours < 24) return `há ${String(hours)} ${plural(hours, 'hora', 'horas')}`;
  const days = Math.floor(diff / DAY_MS);
  if (days <= 30) return `há ${String(days)} ${plural(days, 'dia', 'dias')}`;
  return 'há mais de 30 dias';
}

export function isNew(iso: string, now: number): boolean {
  return now - new Date(iso).getTime() < DAY_MS;
}

// Grafia de exibição. O backend devolve os termos em minúsculas; isto só muda o que
// aparece na tela, nunca o valor salvo nem o enviado em filtros.
const TERM_NAMES: Record<string, string> = {
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  'node.js': 'Node.js',
  'next.js': 'Next.js',
  nestjs: 'NestJS',
  react: 'React',
  'react native': 'React Native',
  'vue.js': 'Vue.js',
  angular: 'Angular',
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  mongodb: 'MongoDB',
  redis: 'Redis',
  docker: 'Docker',
  kubernetes: 'Kubernetes',
  terraform: 'Terraform',
  aws: 'AWS',
  gcp: 'GCP',
  azure: 'Azure',
  graphql: 'GraphQL',
  python: 'Python',
  django: 'Django',
  java: 'Java',
  kotlin: 'Kotlin',
  swift: 'Swift',
  go: 'Go',
  rust: 'Rust',
  php: 'PHP',
  laravel: 'Laravel',
  ruby: 'Ruby',
  'c#': 'C#',
  'c++': 'C++',
  sql: 'SQL',
  linux: 'Linux',
  git: 'Git',
  kafka: 'Kafka',
  rabbitmq: 'RabbitMQ',
};

export function displayTerm(term: string): string {
  return TERM_NAMES[term.trim().toLowerCase()] ?? term;
}

// Grafias que as vagas não usam e por isso não encontram nada (o backend compara palavra inteira):
// termo digitado -> como as vagas escrevem (`jobs`) e o termo que encontra (`use`). Nunca entram em TERM_NAMES,
// senão o chip esconderia o termo que não funciona.
export const UNMATCHED_SPELLINGS: Record<string, { jobs: string; use: string }> = {
  nodejs: { jobs: 'Node.js', use: 'node' },
  nextjs: { jobs: 'Next.js', use: 'next.js' },
};

const SOURCE_NAMES: Record<string, string> = {
  remotive: 'Remotive',
  weworkremotely: 'We Work Remotely',
  greenhouse: 'Greenhouse',
};

export function sourceName(slug: string): string {
  return SOURCE_NAMES[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1);
}

// Junta em português: "a", "a e b", "a, b e c".
export function joinPt(items: string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

// Arredonda valores para inteiros que somam exatamente `target` (método do maior resto).
export function largestRemainder(raw: number[], target: number): number[] {
  const out = raw.map((v) => Math.floor(v + 1e-9));
  let left = target - out.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v + 1e-9) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; left > 0 && order.length > 0; k = (k + 1) % order.length) {
    out[order[k].i] += 1;
    left -= 1;
  }
  return out;
}

// 3 -> "3", 3.25 -> "3,3", 3.04 -> "3"
export function formatDecimal(n: number): string {
  return n.toFixed(1).replace('.', ',').replace(/,0$/, '');
}

// Compara termos sem diferenciar caixa nem acento, igual ao backend ("Estágio" e "estagio" são o mesmo termo).
export function foldTerm(term: string): string {
  return term.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
