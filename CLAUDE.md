# PFMTH (Profile Match): regras de trabalho para o Claude

## Fluxo obrigatório: Opus planeja, modelos menores executam

1. **Toda** task, passo, ideia ou ajuste, por menor que seja, é planejada pela sessão principal rodando **Opus**.
2. Depois de planejar, o Opus **não executa nada** (não edita arquivo, não roda build, não mexe em git). Ele escreve briefs explícitos e delega via `Agent` para subagentes com modelo menor.
3. Critério de escolha do agente/modelo (definido pelo Opus):

   | Tipo de trabalho                                                                                                                               | Agente            | Modelo |
   | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------ |
   | Mecânico, sem decisão: git (branch, status), instalar/remover deps, apagar arquivos, rodar build/lint/test, gravar arquivo com conteúdo ditado | `chore-runner`    | haiku  |
   | Exige julgamento: escrever CSS/markup/componentes, copy, scripts de tooling, refatoração                                                       | `ui-builder`      | sonnet |
   | Validar qualquer mudança visual                                                                                                                | `visual-reviewer` | sonnet |

   Na dúvida entre haiku e sonnet: se o brief consegue ditar o resultado exato, é haiku; se o agente precisa decidir algo, é sonnet.

4. Toda mudança visual só conta como pronta com veredito **APROVADO** do `visual-reviewer`. REPROVADO volta para o `ui-builder` com os motivos, e o ciclo se repete.
5. Briefs carregam o contexto inteiro: o subagente não vê a conversa. Cite arquivos, o que manter, o que não tocar e o critério de pronto.

## Processo de design (lições do redesign de dez/2026)

O primeiro redesign passou em todas as regras e mesmo assim saiu feio e difícil de usar. As causas e as regras que evitam repetir:

1. **Produto antes de conceito.** Cada tela começa pela pergunta "o que a pessoa quer fazer aqui?". Use padrões de interface conhecidos (lista + filtros + detalhe, formulário com ajuda em cada campo, estados vazios que dizem o que fazer). A personalidade vem da execução (tipografia, espaçamento, cor contida, textos humanos), não de um conceito visual. "Sem cara de IA" não significa "não convencional": cartaz, brutalismo, placar e editorial foram rejeitados.
2. **Mockup antes de código.** Qualquer tela nova ou mudança de direção começa com um mockup HTML interativo em `web/.mockups/`, com dados realistas e coerentes, todas as telas afetadas, desktop (1440) e mobile (390) e os estados (vazio, erro, carregando). Nunca decidir direção por preview em texto/ASCII. Apresentar uma direção bem argumentada, não um cardápio de conceitos.
3. **O usuário aprova o mockup; o DESIGN.md é derivado dele.** O mockup aprovado fica versionado em `web/design/mockup-aprovado.html` e é referência junto com o `web/DESIGN.md`.
4. **Desenhar só com dados que existem.** Antes do mockup, ler `web/src/types.ts` e as rotas da API. O que não existe na API é marcado como proposta no mockup e vira item de "Planos futuros" no README, não entra na implementação.
5. **Teste dos 5 segundos é critério de pronto.** Quem nunca viu a tela responde em 5 segundos a pergunta principal dela (Vagas: qual a melhor vaga para mim e por quê; Perfil: o que cada campo muda e como salvar; Análise: qual a conclusão de cada gráfico).
6. **Briefs de UI sempre trazem:** a tarefa da pessoa na tela, o teste dos 5 segundos, tokens concretos (cores, fonte, escala), textos que explicam números, estados e restrições de dados.
7. **Fixtures coerentes.** Notas, títulos e tecnologias dos dados de exemplo precisam fazer sentido entre si. Dado incoerente faz uma tela boa parecer ruim no review.
8. **Conformidade não é qualidade.** O `visual-reviewer` reprova tela confusa ou feia mesmo que ela cumpra todas as regras escritas.

## Git

- **Uma issue, uma branch.** Cada issue tem a sua branch, criada a partir da `main` atualizada, com prefixo (`feat/`, `fix/`, `style/`, `chore/`, `docs/`) e número: `feat/68-peso-titulo`, `fix/62-shots-perfil`. Nunca juntar duas issues na mesma branch.
- **Antes de criar a branch:** `git status` limpo, `git checkout main` e `git pull --ff-only`. Se qualquer passo falhar (mudanças locais, pull que não é fast-forward, conflito), parar e avisar o usuário, sem tentar resolver por conta própria.
- Não commitar nem dar push sem o usuário pedir. Commits no padrão já usado: `tipo: descrição em português`.
- **Toda nova funcionalidade vira uma issue no GitHub antes de começar**, com contexto, o que fazer e critério de pronto. Pendências e bugs achados no caminho também viram issue, em vez de ficar só na conversa.
- **Todo PR é vinculado a uma issue existente**: a descrição traz `Closes #N` (ou `Refs #N` quando o PR não encerra a issue). Sem issue, crie uma antes de abrir o PR.

## Frontend (`web/`)

- React 19 + Vite + TypeScript + CSS Modules. Sem Tailwind, sem kit de UI, sem lib de gráfico (gráficos são CSS/SVG feitos à mão).
- A direção visual e a lista do que é proibido estão em `web/DESIGN.md`. Ela é a fonte da verdade para o `ui-builder` e para o `visual-reviewer`.
- Gate antes de pedir review: `npm run build` e `npm run lint` em `web/` passando.
- Screenshots para review: `npm run shots` em `web/` (sobe API de fixtures + Vite em processo, salva em `web/.screens/`).
- Camada de dados (`web/src/api.ts`, `web/src/types.ts`) não é visual: só muda se a task for sobre dados.

<!-- claude-config:projeto:begin -->

## Projeto

- Diretório do frontend: `web/`
- Gate antes de pedir revisão: `npm run build` e `npm run lint` (rodados em `web/`); backend na raiz: `npm run build`, `npm run lint`, `npm run typecheck`, `npm run format:check` e `npm test`
- Screenshots: comando `npm run shots` (em `web/`), saída em `web/.screens/`
- Documento de design: `web/DESIGN.md`
- Mockup aprovado: `web/design/mockup-aprovado.html`
- Pasta de mockups: `web/.mockups/`
- Dados que não mudam salvo se a tarefa for sobre dados: `web/src/api.ts`, `web/src/types.ts`

<!-- claude-config:projeto:end -->
