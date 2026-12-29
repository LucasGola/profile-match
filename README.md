# Profile Match

[![CI](https://github.com/LucasGola/profile-match/actions/workflows/ci.yml/badge.svg)](https://github.com/LucasGola/profile-match/actions/workflows/ci.yml)

> Agregador inteligente de vagas: coleta de múltiplas fontes legítimas, normaliza,
> deduplica, pontua a aderência ao seu perfil e notifica apenas o que importa —
> tudo exposto por uma API própria.

O foco do projeto é a **engenharia em volta** da feature: coleta concorrente e
resiliente, processamento assíncrono com fila e workers, modelagem de dados,
matching explicável (sem ML), API cacheada, testes, CI/CD e deploy.

> 🚧 **Em desenvolvimento ativo.** Já concluído: fundação (Milestone 0), slice
> vertical de coleta (Milestone 1), coleta assíncrona/concorrente com fila e
> workers a partir de 3 fontes (Milestone 2 — Remotive, We Work Remotely e
> Greenhouse), deduplicação com histórico de vagas (Milestone 3), agendamento
> automático da coleta (Milestone 4), matching explicável por perfil com score e
> breakdown (Milestone 5), API REST com filtros, cache e Swagger (Milestone 6) e
> notificação seletiva das vagas acima de um limiar (Milestone 7). As demais
> funcionalidades seguem em construção incremental.

## Stack

| Camada          | Tecnologia                      |
| --------------- | ------------------------------- |
| Runtime         | Node.js 22 (LTS) + TypeScript   |
| API HTTP        | Fastify (+ Swagger)             |
| Fila / workers  | BullMQ + Redis                  |
| Fontes          | Remotive, WWR (RSS), Greenhouse |
| Banco de dados  | PostgreSQL + Prisma             |
| Matching        | Regras (palavra inteira)        |
| Notificação     | Telegram (grammY)               |
| Logs            | pino                            |
| Testes          | Vitest + Testcontainers         |
| Lint / format   | ESLint + Prettier               |
| CI              | GitHub Actions                  |
| Containerização | Docker + docker-compose         |

## Arquitetura

```mermaid
flowchart TD
    SCH["Scheduler<br/>(BullMQ repeatable)"] -->|"1 job por fonte"| Q[("Fila collection<br/>Redis")]
    Q --> W["Worker<br/>(concorrência N)"]
    W -->|fetch + normaliza| SRC{"Fontes plugáveis"}
    SRC --> RM["Remotive<br/>(API JSON)"]
    SRC --> WR["We Work Remotely<br/>(RSS)"]
    SRC --> GH["Greenhouse<br/>(boards públicos)"]
    RM & WR & GH --> SC["Scoring por perfil<br/>(regras)"]
    SC -->|"dedup + upsert + histórico"| PG[("PostgreSQL")]
    SC -->|"score ≥ limiar,<br/>ainda não notificada"| TG["Telegram<br/>(grammY)"]
    PG --> API["API Fastify<br/>cache Redis · Swagger /docs"]
    API --> USER(["Você"])
```

O **scheduler** enfileira 1 job por fonte na fila (Redis); os **workers** consomem
em paralelo, cada job coletando e normalizando uma fonte de forma isolada (uma
que falhe não afeta as outras, e há retry com backoff). Cada vaga é **pontuada**
contra o seu perfil, **deduplicada** e persistida com histórico; as que passam do
limiar viram **notificação**. A **API** expõe o histórico rankeado, com cache e
documentação Swagger.

### Scoring configurável (`profile.json`)

O matching é 100% configurável pelo `profile.json` (veja `profile.example.json`)
— tudo com defaults, então só o que você quiser sobrescrever precisa aparecer:

- **`stack`, `keywords`, `seniority`, `remote`** — o que você procura (`seniority: null` aceita qualquer nível e `remote: null` aceita remoto ou presencial).
- **`avoid`**: termos a evitar (ex.: `["php", "estágio", "sap"]`, guardados em
  minúsculas). Se a vaga cita um deles, a nota cai (veja abaixo). Também dá para
  editar na tela Perfil do dashboard.
- **`greenhouseCompanies`**: empresas cujos boards do Greenhouse são coletados
  (`name` e `boardToken`, este em minúsculas e sem repetição). O default são 10
  empresas de tecnologia do Brasil, algumas sem board (404), que a coleta
  ignora. Lista vazia desliga o Greenhouse. É lida a cada coleta (vale na
  próxima, sem reiniciar o worker) e não altera o score: salvar só isso não
  re-pontua as vagas. O resultado da última coleta de cada board (vagas
  encontradas, "sem página de vagas" ou erro, com a data) fica gravado e aparece
  na tela Perfil; a API expõe o mesmo em `GET /sources/greenhouse/boards`.
- **`weights`** — o peso de cada critério no score (default `stack:5`,
  `seniority:2`, `remote:2`, `keywords:1`).
- **`matching`**: `unknownSeniorityScore`, `titleFactor` (fator aplicado à nota
  quando o título não cita nenhum termo de `stack` nem `keywords`, 0–1, default
  `0.7`; `1` desliga o filtro de título), e as listas de termos que identificam senioridade
  (`seniorityTerms`) e trabalho remoto (`remoteTerms`).

No critério de **senioridade**, a vaga do mesmo nível do perfil vale 1, a de um
nível vizinho (júnior↔pleno, pleno↔sênior) vale **0,5**, a de dois níveis de
distância (júnior↔sênior) vale 0 e a sem nível identificado vale
`unknownSeniorityScore`. O valor do nível vizinho é uma constante do código
(`ADJACENT_SENIORITY_SCORE`), não um campo do perfil. Medido em ~957 vagas reais
(issue #85), no top 30 do perfil real as vagas relevantes foram de 9 para 11 (com
desempate aleatório, o esperado no top 30 foi de 8,4 para 10,96) e as vagas não
técnicas no top 50 caíram de 5 para 2, sem piora nos perfis de front-end e de
dados. A meta de +3 não foi atingida. Filtros por termo de cargo e por família de
função, `lead`/`principal` só no título e um controle só com `avoid` também foram
medidos e descartados; os detalhes estão na issue #85.

O nível da vaga é lido primeiro no título; a descrição e a localização só contam
quando o título não diz nenhum. "PL" conta como pleno, exceto em "PL/SQL"
(issue #123).

**Casamento de `stack` e `keywords`.** É de **palavra inteira**, sem fuzzy e sem
diferenciar maiúsculas nem acentos: `node` casa "Node.js", mas não "model";
`ts` não casa "tests" e `js` não casa "json". Dentro do termo, hífen, espaço e
nada são intercambiáveis (`back-end` casa "back-end", "back end" e "backend") e o
fim aceita plural simples (`api` casa "APIs"). O fuzzy antigo casava por pedaço
de palavra: `node` aparecia em 882 de 957 vagas, quando só 27 citam a palavra
(issue #93). `postgres` e `postgresql` contam como a mesma tecnologia (issue
#103): com um deles na lista, casam as duas grafias; com os dois, cada um casa só
a própria, para uma única menção não contar duas vezes. Em termos compostos,
escreva com hífen: `back-end` cobre "back-end", "back end" e "backend" no texto e
no título, enquanto `backend` sozinho não casa "Back-End". Outras grafias
continuam precisando ser listadas uma a uma: `nodejs` não casa "Node.js" (use
`node`).

**Saturação da stack.** A nota do critério de `stack` é
`min(1, casadas / min(total, 5))`: citar **5 techs** do perfil já vale a nota
cheia. Sem isso, um perfil com 12 techs nunca passava de ~40% no critério, mesmo
numa vaga que cita a stack inteira, e a escala quase não chegava a 100. O 5 é
uma constante do código (`STACK_SATURATION`), não um campo do perfil. As
`keywords` seguem sem saturar (casadas / total). O `breakdown` continua mostrando
"N/M techs" com o M do perfil inteiro, então a nota do critério pode estar cheia
com N menor que M.

O score é a **média ponderada** das aderências pelos pesos dos critérios
aplicáveis, normalizada para 0–100. O limiar de _notificação_ é separado
(`NOTIFY_MIN_SCORE`) — toda vaga é pontuada; o limiar só corta o que vira alerta.

O default do limiar é **70**, na escala atual (casamento de palavra inteira e
stack saturada em 5 techs, issue #93). Medido no conjunto congelado de 957 vagas
reais da #85 com o perfil real e o gabarito estrito, em 70 passam **8 vagas**,
**63%** delas relevantes, cerca de **0,4 alerta por dia**. A amostra é pequena,
então trate o número como ponto de partida e ajuste com `NOTIFY_MIN_SCORE`. O
limiar não resolve o **tipo de função**: SRE, Segurança e _Forward Deployed_
ainda pontuam alto por citar a stack, e isso fica para a issue #96.

**Termos a evitar.** Depois da média ponderada, a nota base é cortada por cada
termo de `avoid` que a vaga cita. O casamento é de **palavra inteira**, sem
diferenciar maiúsculas nem acentos e **sem fuzzy** (`sap` não casa com "ASAP"),
e olha só o título e a descrição. Cada termo distinto conta uma vez: no **título**
a nota vira ×0,5; só na **descrição**, ×0,8. Os cortes são aplicados em
sequência (título primeiro), arredondando a cada passo. A vaga nunca é escondida,
só perde nota (o filtro de nota mínima do dashboard pode escondê-la, e uma nota
abaixo de `NOTIFY_MIN_SCORE` suprime o aviso no Telegram). Quando há acerto, o
breakdown ganha um item `avoid` com a nota `base` e os `hits` (`term`, `where`,
`points`), mostrado como linha própria na explicação da nota.

## API

Suba com `npm run api` (porta em `API_PORT`, default 3000).

| Endpoint        | Descrição                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`   | Healthcheck.                                                                                                             |
| `GET /jobs`     | Lista paginada de vagas. Filtros: `minScore`, `source`, `since`, `stack`; paginação `page`/`pageSize`. Cacheado (Redis). |
| `GET /jobs/:id` | Detalhe da vaga, com o breakdown do score.                                                                               |
| `GET /sources`  | Fontes ativas e status/duração da última coleta.                                                                         |
| `GET /docs`     | Documentação interativa (Swagger UI); spec OpenAPI em `/docs/json`.                                                      |

## Como rodar (desenvolvimento)

Pré-requisitos: Node.js 22+ e Docker.

```bash
# 1. Instalar dependências
npm install

# 2. Configurar variáveis de ambiente
cp .env.example .env

# 3. Configurar seu perfil de busca (e, opcionalmente, o matching)
cp profile.example.json profile.json

# 4. Subir Postgres e Redis
npm run docker:up

# 5. Aplicar as migrations do banco
npm run db:migrate

# 6. Em um terminal: iniciar o worker (consome a fila e persiste)
npm run worker

# 7. Em outro terminal: disparar uma coleta (enfileira 1 job por fonte)
npm run collect
```

A coleta é assíncrona: o `worker` consome a fila (BullMQ/Redis), persiste as
vagas e **agenda a coleta periódica** automaticamente (intervalo em
`COLLECT_INTERVAL_MS`, padrão 30 min). O `collect` é opcional — dispara uma
coleta sob demanda enfileirando 1 job por fonte.

### Stack completa em um comando

Para subir tudo (Postgres, Redis, migrations, worker, API e frontend)
containerizado:

```bash
cp profile.example.json profile.json   # só na primeira vez (veja abaixo)
npm run docker:app   # docker compose --profile app up -d --build
```

- Frontend: http://localhost:8080 (porta configurável via `WEB_PORT`).
- API: http://localhost:3000 (Swagger em `/docs`).
- O comando roda em segundo plano (`-d`): acompanhe com `npm run docker:logs` e
  pare com `npm run docker:down` (os dados são mantidos).
- **`profile.json` precisa existir na raiz antes de subir.** Ele é montado
  (bind mount) na API e no worker: salvar o perfil pela UI grava no arquivo do
  host, e o worker o relê a cada coleta, sem reiniciar. Se o arquivo não existir,
  o Docker cria um _diretório_ com esse nome e o perfil quebra — apague-o e
  copie o `profile.example.json`.
- O frontend é buildado com `VITE_API_URL=http://localhost:3000` (a API é
  chamada pelo navegador). Se mudar `API_PORT`, o build usa a nova porta
  (`docker compose --profile app up -d --build`).

O passo `docker:up` continua subindo **apenas** a infraestrutura (Postgres +
Redis), para desenvolver a app no host: `npm run api` / `npm run worker` na raiz
e `npm run dev` em `web/` seguem funcionando (frontend em http://localhost:5173).

### Scripts úteis

| Script                     | Ação                                         |
| -------------------------- | -------------------------------------------- |
| `npm run dev`              | Roda a app em modo watch (tsx)               |
| `npm run api`              | Sobe a API REST (Fastify)                    |
| `npm run worker`           | Inicia o worker que consome a fila de coleta |
| `npm run collect`          | Enfileira 1 job de coleta por fonte          |
| `npm run build`            | Compila para `dist/`                         |
| `npm run typecheck`        | Checagem de tipos sem emitir                 |
| `npm run lint`             | ESLint                                       |
| `npm run format`           | Formata com Prettier                         |
| `npm test`                 | Testes unitários (Vitest)                    |
| `npm run test:integration` | Testes de integração (Testcontainers)        |
| `npm run docker:up`        | Sobe Postgres + Redis                        |
| `npm run docker:app`       | Sobe a stack completa, com frontend (build)  |
| `npm run docker:down`      | Para os containers (mantém os dados)         |
| `npm run docker:reset`     | Para e **apaga** os volumes (reset do banco) |
| `npm run db:migrate`       | Cria/aplica migrations (Prisma)              |
| `npm run db:studio`        | Abre o Prisma Studio                         |

## Decisões técnicas e trade-offs

- **Fila (BullMQ + Redis) em vez de cron simples.** Dá retry com backoff
  durável, concorrência e isolamento por job (uma fonte que cai não derruba as
  outras). Trade-off: Redis como dependência — reaproveitado também para cache.
- **Scoring por regras, não ML.** Explicável (cada score vem com um _breakdown_
  de quais critérios bateram), sem necessidade de dados de treino, e justificável
  numa conversa técnica. Trade-off honesto: é baseado em texto, então uma vaga
  não-técnica de uma empresa de tecnologia pode pontuar por citar a stack na
  descrição — o _breakdown_ deixa isso visível, e o limiar de notificação corta o
  ruído. Para atacar isso há um filtro de título: se o título não cita nenhum
  termo de `stack` nem `keywords` do perfil (palavra inteira, sem fuzzy, com a
  mesma regra de hífen e espaço do casamento acima, `postgres` e `postgresql`
  equivalentes, e aceitando só no título as variações simples de plural e gênero: `s`,
  `-or`/`-ora` e `-eiro`/`-eira`, então "desenvolvedor" casa "Pessoa
  Desenvolvedora" e "engenheiro" casa "Engenheira", enquanto "engineer" continua
  sem casar "engineering"), a nota final é multiplicada por 0,7, configurável em
  `matching.titleFactor` (1 desliga). Medido em ~955 vagas reais, o filtro tira
  do top 50 as vagas de vendas e sucesso do cliente que só citam a stack na descrição, com a
  ordenação geral quase intacta (Spearman ~0,987 contra o ranking anterior).
  Pesar cada termo pelo lugar onde aparece (título 1, descrição 0,5–0,8) foi
  medido e descartado: a stack quase não aparece em títulos (0,2% das vagas) e
  a separação entre vagas técnicas e não técnicas piorou. O filtro depende de o
  perfil ter palavras de cargo (ex.: "engineer", "desenvolvedor") em `stack` ou
  `keywords`; sem elas, quase todo título reprova e o corte vira uniforme.
  Exigir, além da palavra de cargo genérica ("engineer", "desenvolvedor"),
  outro termo do perfil no título também foi medido (1.075 vagas reais) e
  descartado: reprovaria 176 de 216 títulos técnicos (de 89% para 7% de
  aprovação) e colocaria vagas não técnicas no top 30 e top 50. As vagas
  comerciais e de suporte que passam só por "engineer" ("Sales Engineer",
  "Customer Success Engineer", "Technical Support Engineer": 22 títulos) são
  cobertas pela lista de termos a evitar (`avoid`), sem custo para as técnicas.
- **Coleta "burra", relevância no scoring.** As fontes coletam tudo; o corte de
  relevância é responsabilidade explícita e configurável do scoring, não
  hardcoded na coleta.
- **`fetch` nativo (Node 22) em vez de axios**, e **retry no nível do job**
  (BullMQ) em vez de `p-retry`: menos dependências para o que o runtime já
  oferece. O seam para retry por-request (paginação) está documentado no código.
- **PostgreSQL + Prisma.** Integridade no banco (constraint única de dedup, enum
  de status) e migrations versionadas — o histórico de migrations conta a
  evolução do modelo.
- **Identidade da vaga = empresa + título normalizado (sem a URL).** A mesma
  vaga chegava em várias cópias: a URL com e sem `utm`, slugs de repost no WWR
  (`...-1` e `...-1-1`) e uma publicação por país no título ("Engineer
  (Mexico)", "Engineer (Brazil)"). O hash agora ignora acentos, caixa e
  pontuação, e um país entre parênteses no fim do título vira a localização da
  vaga. Cópias com o mesmo hash viram uma linha, com as localizações somadas
  (ex.: as várias cidades de uma vaga do Greenhouse). Trade-off: duas vagas
  realmente diferentes, com o mesmo título na mesma empresa, viram uma só, e a
  vaga vista no Remotive e no WWR passa a contar para a fonte que a viu
  primeiro. Para um banco que já tem dados, rode uma vez
  `npm run db:merge-duplicates` (`-- --dry-run` mostra o que seria feito sem
  gravar): ele funde as cópias, preserva o `notifiedAt` e migra todas as linhas
  para o novo hash; sem isso, a próxima coleta reinseriria e renotificaria tudo.
- **`score-on-insert`.** A vaga é pontuada ao ser inserida; a re-coleta só
  atualiza `lastSeenAt` e não re-pontua, o que evita recalcular centenas de
  vagas a cada ciclo. Salvar o perfil (`PUT /profile`) re-pontua todas as vagas
  na hora, então o score sempre reflete o perfil atual.
- **Docker Compose profiles.** `docker:up` sobe só a infra (dev no host);
  `docker:app` sobe a stack inteira (inclusive o frontend) — sem dois arquivos de compose.
- **Testcontainers.** Testes de integração contra Postgres/Redis reais e
  efêmeros — determinísticos, sem poluir o ambiente de dev.

## Como adicionar uma nova fonte

As fontes são plugáveis: adicionar uma não exige mudar o pipeline, a fila nem a
persistência.

1. Crie uma classe em `src/sources/<slug>/` que implemente a interface
   [`JobSource`](./src/sources/job-source.ts) — `slug`, `name` e
   `fetch(): Promise<NormalizedJob[]>`.
2. Dentro do `fetch()`, faça a requisição (use `fetch` nativo + `AbortSignal.timeout`
   para manter o timeout consistente) e mapeie o retorno para o schema canônico
   via [`normalizedJobSchema`](./src/pipeline/job.schema.ts). Mantenha o
   mapeamento numa função/método `normalize()` separado — assim ele é testável
   sem rede.
3. Registre a fonte em [`src/sources/registry.ts`](./src/sources/registry.ts).
4. Escreva o teste do `normalize()` primeiro (TDD), com um payload de exemplo
   real da fonte.

Pronto: o produtor passará a enfileirar um job para a nova fonte e o worker a
coletará junto com as demais, de forma isolada.

## Testes

- **Unitários** (`npm test`): **167**: lógica pura e de aplicação, sem rede/DB/
  Redis (rodam no CI). Cobrem scoring, o casamento e a penalidade dos termos a
  evitar, dedup, normalização de cada fonte, produtor/processor/scheduler da
  fila, rotas da API (via `inject`, repositório mockado) e a seleção de
  notificação.
- **Integração** (`npm run test:integration`): **15**: Postgres e Redis reais e
  efêmeros via Testcontainers. Cobrem persistência (upsert/histórico), queries da
  API, `recordSourceRun`, comportamento de retry/isolamento da fila e o cache.

Ambos rodam no CI (jobs `quality` e `integration`).

Máquina com pouca memória: os unitários usam no máximo 4 workers (cerca de 0,7 GB
de pico, contra ~1,2 GB com todos os núcleos). Se ainda assim a suíte falhar ou
um processo for encerrado pelo sistema, reduza o paralelismo com
`VITEST_MAX_WORKERS=1 npm test` (ou `npx vitest run --maxWorkers=1`); fica mais
lento (cerca de 11 s), mas usa ~0,35 GB. Se uma falha sumir ao rodar de novo
isolada, trate como sintoma de falta de recursos, não como teste quebrado: ela
aparece como `Worker exited unexpectedly` ou como timeout no primeiro teste de
uma rota. Veja a issue #63.

Lacunas conscientes: o envio real ao Telegram e os _entrypoints_ de longa duração
(`worker`/`api`) não têm teste automatizado — a lógica que eles orquestram é
testada; o _wiring_ é validado manualmente (e2e).

## Licença

[MIT](./LICENSE)
