# DESIGN.md: Profile Match

Fonte da verdade do visual e do texto. O `ui-builder` implementa isto; o `visual-reviewer` reprova o que desviar.
Referência visual aprovada: `web/design/mockup-aprovado.html` (HTML navegável, abra com `?tab=vagas|perfil|analise`). Onde este documento e o mockup divergirem, vale este documento (as divergências são correções deliberadas e estão marcadas com "Correção").
Para **Termos a evitar** a referência é `web/design/mockup-termos-a-evitar.html` (aprovado em 03/12/2026; abra com `?tela=perfil&estado=cheio|vazio|conflito|conflito-inverso` ou `?tela=vagas&job=A|B|C|D|E|F&aberto=1`). Esse arquivo prevalece sobre tudo o que diz respeito a termos a evitar no `mockup-aprovado.html`, que ainda mostra a penalidade fixa antiga de 10 pontos. A regra de cálculo está em 3.3, o campo em 4.2, a linha de vaga em 3.2.
Para **Empresas no Greenhouse** (última seção do Perfil) a referência é `web/design/mockup-empresas-greenhouse.html` (aprovado em 08/12/2026; abra com `?estado=padrao|adicionada|vazia|salvo|falha|erro-vazio|erro-repetido|erro-espaco|erro-url|maiuscula` e `&bar=0` para esconder a barra do mockup). O mockup tem uma barra de estados só dele (preset da lista e "Resultado da última coleta": com resultado, carregando, não foi possível carregar, nunca coletado, com uma falha, linha desatualizada; também `?coleta=ok|carregando|falhou|nunca|erro|antiga`). O resultado da última coleta por empresa (issue #76) está implementado. A regra está em 4.2 (item 7).
Para o **Filtro de título** (vaga cujo título não cita nada do perfil perde 30% da nota) a referência é `web/design/mockup-filtro-titulo.html` (aprovado em 09/12/2026; abra com `?job=A|B|C|D|E&aberto=1` e `&bar=0` para esconder a barra do mockup: A passa com 1 termo, B passa com 2, C é cortada só pelo título, D é cortada por termo a evitar e pelo título, E é vaga antiga sem o item). A regra de cálculo e o bloco estão em 3.3, a ajuda dos campos em 4.2. A lista de vagas não muda.
Para **vagas em vários locais** (issue #91: formato "A ou B e mais N locais" na lista e campo "Locais" no detalhe) a referência é `web/design/mockup-varios-locais.html` (aprovado em 22/12/2026; abra com `?vista=desktop|mobile&estado=lista|detalhe|vazio|carregando|erro`). A regra está em 3.2 e 3.3. Divergência deliberada do mockup: a ajuda do campo termina em ponto final.
Para a **saturação da nota de Tecnologias** (issue #102: linha "Para a nota cheia bastam 5 das suas tecnologias." no detalhe quando o perfil tem mais de 5) a referência é `web/design/mockup-stack-saturada.html` (aprovado em 23/12/2026; abra com `?estado=1..7`, `&comparar=1` para ver "Hoje" ao lado e `&bar=0` para esconder a barra do mockup). A regra está em 3.3 e 4.4.
Para o **aviso de grafia** (issues #109 e #117: o chip mostra o termo como foi digitado e, sob os campos Tecnologias e Palavras-chave, um aviso com o botão "Trocar por" aparece quando o termo não encontra a grafia usada nas vagas, como “nodejs” e “nextjs”) a referência é `web/design/mockup-chip-nodejs.html` (abra com `?estado=a|b|c|d` e `&bar=0` para esconder a barra do mockup). A regra está em 4.2. Divergência deliberada do mockup: a ajuda de Tecnologias não traz mais a frase sobre “node” e “nodejs”, que o aviso tornou redundante.

## 1. Princípio

Uma ferramenta amigável, com padrões que o usuário já conhece: barra de abas, lista com painel de detalhe, filtros à esquerda, formulário com botão de salvar, gráfico de barras com título. A personalidade vem da execução: tipografia IBM Plex Sans, um único verde, números grandes e claros, frases curtas em português. Nada de truque visual.

Teste dos 5 segundos (cada tela precisa passar, com um desconhecido olhando 5 segundos):
- **Vagas:** ele diz qual é a melhor vaga e por que ela é boa (rótulo "Melhor combinação", nota com palavra e frase de explicação no painel).
- **Perfil:** ele diz o que cada campo muda na nota (texto de ajuda sob cada título) e como salvar (barra "Salvar alterações" aparece assim que algo muda).
- **Análise:** ele diz a conclusão de cada gráfico lendo só o título (o título é uma frase com a conclusão).

## 2. Tokens

Arquivo: `src/styles/tokens.css`. Nenhum hex fora deste arquivo.

| Variável | Valor | Uso |
| --- | --- | --- |
| `--bg` | `#F6F6F3` | fundo da página |
| `--surface` | `#FFFFFF` | cards, barra superior, inputs, botão secundário |
| `--text` | `#1C1C1A` | texto principal (15,8:1 sobre `--bg`) |
| `--muted` | `#6B6A65` | texto secundário (5,0:1 sobre `--bg`, 5,4:1 sobre `--surface`, 4,7:1 sobre `--gray-soft`) |
| `--line` | `#E4E3DE` | divisórias e bordas de card |
| `--line-strong` | `#CFCEC7` | só decorativo: eixo dos gráficos, linha tracejada do total |
| `--graphic-gray` | `#8D8C86` | bordas de campos (3,4:1 sobre branco), borda tracejada de "Em análise", barras da faixa Fraca |
| `--hover` | `#FAFAF8` | hover de linha e de botão secundário |
| `--hover-line` | `#D3D2CB` | borda do botão secundário no hover |
| `--chip-hover` | `#DEDDD7` | hover do "x" do chip |
| `--gray-soft` | `#EFEEEA` | chips, trilho de barras, fundo do segmented control, selo Fraca |
| `--green` | `#1D6B4F` | cor de marca, links, botão primário, foco, aba ativa (6,4:1 sobre branco) |
| `--green-hover` | `#185A42` | botão primário no hover |
| `--green-soft` | `#E3F1EA` | selo Ótima, selo Nova (5,5:1 do `--green` sobre ele) |
| `--green-tint` | `#F1F7F4` | fundo da linha selecionada e da linha de empresa adicionada ainda não salva (4.2, item 7) |
| `--amber` | `#8A5A00` | texto do selo Boa (5,3:1 sobre `--amber-soft`) |
| `--amber-soft` | `#FBF1DC` | fundo do selo Boa |
| `--amber-graphic` | `#B07A0F` | barras da faixa Boa nos gráficos |
| `--red` | `#B42318` | só erro (texto e filete de 3px). 6,6:1 sobre branco |
| `--scrim` | `rgba(28,28,26,.4)` | fundo escurecido atrás da folha de filtros |
| `--radius` | `8px` | cards, botões, campos, selos de nota |

Correções em relação ao mockup: a borda de campos (caixa de tags, select) usa `--graphic-gray` (o mockup usava `#CFCEC7`, 1,6:1, abaixo dos 3:1 exigidos); o trilho do slider não destaca por cor, quem identifica o controle é o polegar verde; o contorno tracejado de "Em análise" usa `--graphic-gray` (o mockup usava `#A9A8A1`, 2,2:1).

Tipografia: **IBM Plex Sans** 400, 500, 600, carregada no `index.html` com `display=swap`. Fallback `system-ui, sans-serif`. `font-variant-numeric: tabular-nums` no `body`. Escala única (px / peso / altura de linha):

| Uso | Tamanho | Peso | Linha |
| --- | --- | --- | --- |
| Texto base, botões, campos | 14 | 400 (botões 500) | 1,5 |
| Texto auxiliar, rótulos de eixo, metadados, chips, selos | 13 | 400 ou 500 | 1,5 |
| Título de vaga na lista, texto de apoio de página | 16 | 500 | 1,35 |
| Título de seção/gráfico | 16 | 600 | 1,35 |
| Título de vaga no painel, título de lista, estado vazio | 20 | 600 | 1,3 |
| Título de página (Perfil, Análise), numeral de card | 28 | 600 | 1,2 (título de página com `letter-spacing: -0.01em`) |
| Numeral do selo de nota | 28 (20 no selo compacto) | 600 | 1,1 |

Nenhum texto abaixo de 13px. Nenhum texto em caixa alta. Marca "Profile Match" 16/600.

Forma e espaço:
- Raios: 8 (cards, botões, campos, selo de nota), 6 (opção ativa do segmented), 4 (topo das barras de gráfico), 3 (barra de progresso de critério), 999 (chips), 12 só nos cantos de cima da folha de filtros mobile.
- Espaçamentos usados (px): 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 56, 64. Não inventar outros.
- Bordas de 1px `--line` em vez de sombra. **Sem sombras**, exceto uma: a folha de filtros mobile pode ter `box-shadow: 0 -8px 24px rgba(28,28,26,.12)`. Estado ativo do segmented usa borda, não `inset box-shadow` (correção do mockup).
- Foco: `outline: 2px solid var(--green); outline-offset: 2px` em todo elemento focável (`-2px` na linha de vaga).
- Movimento: só `transform`/`opacity`/`visibility` da folha (200ms) e o pulso do carregando (1,2s). `prefers-reduced-motion: reduce` desliga todos.

Layout:
- Barra superior sticky, 56px no desktop, fundo `--surface`, borda inferior `--line`. Conteúdo até 1440px, padding lateral 32px (16px abaixo de 1024). Marca à esquerda, abas Vagas, Perfil, Análise com 40px de gap.
- Aba: 14/500, `--muted`, padding 0 14px, borda inferior 2px transparente; hover `--text`; ativa (`aria-current="page"`) `--green` com borda inferior `--green`. Abaixo de 1024: marca em linha própria de 48px, abas em linha de 44px com `flex: 1` cada.
- `main`: padding 28px 32px 64px (16px 16px 56px abaixo de 1024).
- **Breakpoints:** 1024px separa desktop de mobile/tablet para barra superior, Perfil e Análise. A tela Vagas tem um segundo corte em 1280px (correção: com 3 colunas a 1024px a lista ficaria com 232px).
  - `>= 1280`: 3 colunas `260px | minmax(0,1fr) | 420px`, gap 24.
  - `1024 a 1279`: 2 colunas `240px | minmax(0,1fr)`, gap 24; o detalhe abre em tela cheia (padrão mobile).
  - `< 1024`: coluna única; filtros viram folha de baixo; detalhe em tela cheia.

## 3. Componentes

### 3.1 Selo de nota

Bloco com número e palavra. A palavra é obrigatória sempre (nunca só cor).

| Estado | Regra | Fundo | Texto | Palavra |
| --- | --- | --- | --- | --- |
| Ótima | nota >= 80 | `--green-soft` | `--green` | "Ótima" |
| Boa | 60 a 79 | `--amber-soft` | `--amber` | "Boa" |
| Fraca | < 60 | `--gray-soft` | `--muted` | "Fraca" |
| Em análise | `score === null` | transparente, borda 1px tracejada `--graphic-gray` | `--muted` | "Em análise" (sem número) |

Medidas: lista desktop 84x68 (número 28/600, palavra 13/500, 3px entre eles, centralizado); lista tablet (<1024 e >= 640) 72x64; painel de detalhe 96x80. **Selo compacto** (lista abaixo de 640px, ver 3.2): altura 32, padding 0 12, raio 8, número 20/600 e palavra 13/500 lado a lado com 6px de gap. Sem hover, sem foco (não é interativo).

### 3.2 Linha de vaga

É um `<button>` de largura total dentro de `<ul class="card">`, divisória `--line` entre linhas. Estados: hover fundo `--hover`; selecionada (`aria-current="true"`) fundo `--green-tint` e filete de 3px `--green` na esquerda; foco visível com outline interno; sem estado desabilitado.

Desktop e tablet largo (>= 640px): padding 16px 20px, gap 16, conteúdo à esquerda e selo de nota à direita (centralizado na vertical). Conteúdo, de cima para baixo:
1. "Melhor combinação" (13/600 `--green`, 2px de margem inferior). Só na primeira linha, só quando a ordem é "Melhor nota" e a nota é >= 60.
2. Título 16/500, linha 1,35, **sem corte**: sem `line-clamp`, sem `text-overflow: ellipsis`, `overflow-wrap: anywhere`.
3. Meta, 13px `--muted`, 4px abaixo: `Empresa · Local` e, no mesmo fluxo, ` · ` seguido do grupo `[Nova] há 9 horas` com `white-space: nowrap`. Local nulo vira "Local não informado". O local pode ser uma lista separada por ";" (cópias da mesma vaga em vários países ou cidades são unidas em uma só, issue #82). Só o ponto e vírgula separa (vírgula é parte do nome: "Remote, Brazil" é um local só); cada parte é aparada e partes vazias ou repetidas saem. Formato na linha: um local, como veio; dois, "Mexico ou Colombia"; três ou mais, "Mexico ou Colombia e mais 3 locais" ("e mais 1 local" no singular). O "ou" diz que são alternativas. O local é **texto corrido** dentro do item da meta, sem flex por dentro: os nomes, um espaço e o fecho "e mais N locais" / "e mais 1 local" em um `<span>` com `white-space: nowrap`, então o fecho fica sempre inteiro e colado aos nomes, sem vão entre os dois, e quem quebra de linha é o texto. O item é comum (`flex: 0 1 auto`, `min-width: 0`), sem largura mínima nem `max-content`. Só o local corta (`line-clamp: 2`, rede de segurança para dado absurdo; o título continua sem corte). Para o fecho nunca cair numa terceira linha e ser cortado, os nomes são encurtados em JS (`locationParts`, `src/lib/locations.ts`) quando há fecho e passam de 50 caracteres: corta na última palavra inteira que cabe (nunca deixa um parêntese aberto: volta para antes dele), tira "ou", hífen, vírgula ou "(" pendurados e acrescenta "…" (um único caractere). O limite de 50 foi medido a 320px com 300 combinações de nomes comuns e longos (60 já perdia o fecho em alguns casos; 55 e 50 não perderam nenhum) e mantém a vaga da fixture com dois países longos em 3 linhas de meta a 1280px. Com um ou dois locais não há encurtamento; um local muito longo só conta com o corte em 2 linhas. Com 15 locais, "Mexico ou Colombia e mais 13 locais" cabe em 1 linha quando há espaço. A meta inteira não passa de 3 linhas com dados reais (empresa e local lado a lado, local em até 2 linhas, grupo do tempo na linha de baixo); no mobile, a combinação rara de 3 ou mais locais com "cita …" pode chegar a 4. Com 2 ou mais locais, a lista completa está no `title` do item (um local por linha, depois de "Vale para qualquer um destes locais:") e no campo "Locais" do detalhe (3.3). **Separador:** cada item da meta (empresa, local, grupo do tempo, "cita …") é uma unidade em `flex-wrap`, e o " · " pertence ao item: é desenhado na margem esquerda dele (`::before`) e a meta (`overflow: hidden`, margem esquerda -14px) corta o que passa da borda, então o ponto só existe entre dois itens da mesma linha, nunca pendurado no fim nem no começo de linha. Altura de linha fixa de 22px na meta, para o selo "Nova" não mudar a altura entre linhas. O item do grupo do tempo tem `white-space: nowrap`. Referência: `web/design/mockup-varios-locais.html` (issue #91). **A fonte da vaga não aparece** (o `Job` não a expõe). Nada se repete na meta (correção: o mockup mostrava "Remote · Remotive"). **Termos a evitar:** só nas vagas que têm acertos (3.3), a meta termina com ` · cita “php”` (dois termos: ` · cita “php” e “sap”`; três ou mais: ` · cita “a”, “b” e “c”`, sem vírgula antes do "e"), no mesmo texto de 13px `--muted`, com aspas curvas e os termos como foram salvos, na ordem dos `hits`. Vaga sem acertos não ganha nada. Exceção: se o item `avoid` tem `base` 0 (a vaga não tinha pontos a perder), a meta não ganha o " · cita …"; o detalhe já mostra "Sem critérios ativos".
4. Chips das tecnologias suas que a vaga cita, 10px abaixo.

Mobile (< 640px, correção para título nunca cortado): o selo sai da coluna lateral e vira linha de topo, para o título ocupar a largura inteira. Padding 14px 16px. De cima para baixo:
1. "Melhor combinação" (mesma regra) em linha própria.
2. Linha de topo: selo compacto à esquerda, depois grupo `[Nova] há 9 horas` (gap 12). Cabe em 294px (92 + 12 + 56 + 90 aproximados).
3. Título 16/500 em largura total (294px a 360px de viewport, 324px a 390px). Quebra livre, sem limite de linhas. Estimativa: ~35 caracteres por linha, o título mais longo da fixture (`fx-003`, 92 caracteres) usa 3 linhas.
4. Meta `Empresa · Local` (sem Nova nem tempo, que estão na linha de topo), mais ` · cita “php”` nas vagas com termos a evitar (mesma regra de cima).
5. Chips.

Selo **Nova**: aparece quando `firstSeenAt` tem menos de 24h. Altura 22, padding 0 8, raio 4, fundo `--green-soft`, texto 13/600 `--green`. **Separado** do tempo relativo, que é texto 13px `--muted` ao lado.

Tempo relativo (a partir de `firstSeenAt`): menos de 1h, "há poucos minutos"; 1h a 23h, "há 1 hora", "há N horas"; 1 a 30 dias, "há 1 dia", "há N dias"; acima, "há mais de 30 dias". Nunca "agora há pouco". No elemento `<time datetime>`.

Chips da linha: altura 26, padding 0 10, raio 999, fundo `--gray-soft`, texto 13px `--text`, `max-width: 140px` com reticências só dentro do chip (nome de tecnologia, não título). Linha de chips sempre **sem quebra** (`flex-wrap: nowrap`), 6px de gap, e o contador "+N" (13px `--muted`, sem fundo, padding 0 2) fica **na mesma linha**, nunca sozinho. Limite fixo de chips visíveis para isso caber: **3 chips a partir de 640px, 2 chips abaixo de 640px**; o restante vira "+N". Largura de verificação: dois chips longos ("TypeScript" + "PostgreSQL", ~90px cada) + "+3" somam ~230px, menos que 254px (viewport 320). Três chips + "+N" somam ~316px, menos que os 348px da coluna de texto a 1280px.

Fonte dos chips: item `stack` do `scoreBreakdown`, `detail` no formato `"N/M techs: a, b"` (ver 4.4). Sem acertos: texto "Nenhuma das suas tecnologias" em 13px `--muted`, sem fundo. Perfil sem tecnologias (item `stack` ausente) ou vaga em análise: sem linha de chips.

### 3.3 Painel de detalhe

Desktop >= 1280: card sticky, `top: 84px`, `max-height: calc(100vh - 100px)`, rolagem interna, padding 24. Antes de escolher vaga: "Escolha uma vaga" (16, `--text`) e "Clique em uma vaga da lista para ver por que ela recebeu essa nota." (`--muted`), centralizado, padding 40 24. No desktop a primeira vaga da lista vem selecionada.

Abaixo de 1280: tela cheia (`position: fixed; inset: 0`, fundo `--bg`, rolagem), aberta ao tocar numa linha. Topo sticky de 56px com "Voltar para a lista" (16/500 `--green`, ícone de seta de voltar em SVG de traço, 16px; é ícone de navegação, não decorativo), fundo `--surface`, borda inferior. Conteúdo em card (padding 20, margem 12). Botão "Ver vaga" fixo no rodapé (sticky bottom, 48px de altura, fundo `--bg`, borda superior). Esc e o botão Voltar fecham e devolvem o foco à linha. Ao abrir, foco no Voltar e `body` sem rolagem.

Estrutura:
1. Título 20/600 e meta 14px `--muted`: `Empresa · Local · há 9 horas` (sem fonte, sem repetição). A meta usa a mesma regra de itens da lista (3.2), com o `<time>` em item `white-space: nowrap`, então "há 6 horas" nunca se parte no meio. Com um local, a meta é `Empresa · Local · há 9 horas`. Com **2 ou mais locais** (vagas iguais em vários países ou cidades unidas, issue #82; "ou" e "e mais N locais" só existem na lista), o local sai da meta (fica `Empresa · há 9 horas`, sem repetir) e entra, logo abaixo da meta (16px), o campo **Locais**: caixa `--gray-soft`, raio 8, padding 12 14 (o mesmo tratamento da caixa de ajuda do Perfil, 4.2 item 7), com o rótulo "Locais" (14/600), a ajuda "Vale para qualquer um destes locais." (13px `--muted`, com ponto final) e a lista completa (14px `--text`, 8px abaixo) em texto corrido, separada por ponto e vírgula, um `<li>` inline por local, sem chips. Quebra entre nomes sempre que possível. Aqui o local aparece completo, nunca cortado.
2. Selo grande (96x80) e, ao lado (gap 16), a frase de conclusão: linha forte 16/600 e frase 14px.
   - Linha forte por nível: Ótima "Combina muito com o seu perfil.", Boa "Combina em parte com o seu perfil.", Fraca "Combina pouco com o seu perfil."
   - Frase, nesta ordem: (1) só com termos a evitar acertados: "Cita “php” e “sap”, que você quer evitar: a nota caiu de 88 para 35." (um termo: "Cita “php”, que você quer evitar: ..."; três ou mais: "“a”, “b” e “c”"; 88 é `base`, 35 é o `score` da vaga). Com o filtro de título cortando, a cláusula muda: só o título, "O título não cita nada do seu perfil: a nota caiu de 48 para 34." (48 é `before`); termo a evitar e título, "Cita “php”, que você quer evitar, e o título não cita nada do seu perfil: a nota caiu de 50 para 28." (50 é `base` do termo a evitar). Título que passa não muda a frase; (2) critérios com `score >= 0.75` e `weight > 0`: "Vai bem em tecnologias e remoto."; (3) critérios com `score <= 0.34` e `weight > 0`: "Vai mal em senioridade." Juntar com "e", em minúsculas. **No máximo 2 critérios** em "Vai bem em" (os de maior `score`) e em "Vai mal em" (os de menor `score`), listados do mais forte ao mais fraco; empate se resolve pela ordem dos critérios (Tecnologias, Palavras-chave, Senioridade, Remoto). Os blocos de termo a evitar e de título não são critério e nunca entram em "Vai bem/mal". Nenhum critério se destaca: "Nenhum critério se destaca." (aparece também depois da cláusula 1, se for o caso).
3. Seção "Por que essa nota" (14/600, borda superior `--line`, 24px de margem e 20px de padding acima, 14px abaixo do título). Um bloco por item de critério do `scoreBreakdown` (0 a 4 itens; critérios ausentes não aparecem; com 0 itens de critério a seção não aparece, ver abaixo; o item `avoid` não é critério e tem blocos próprios, descritos depois dos critérios), 18px entre blocos:
   - Linha: nome do critério (14/500) à esquerda, "32 de 40 pontos" (13px `--muted`) à direita.
   - Barra de progresso: altura 6, raio 3, trilho `--gray-soft`, preenchimento `--green`, largura `round(score*100)%`, `role="img"` com `aria-label="80% de acerto"`. Margem vertical 7.
   - Frase em português (14px) e, quando houver, subfrase (13px `--muted`, 2px acima). Textos na seção 4.4. **Exceção (issue #102):** a linha de saturação de Tecnologias (4.4) é uma subfrase de 13px em `--text`, não `--muted`, e vem antes da subfrase "Não aparecem: ...", para ler primeiro. Sem ícone, caixa nem peso extra.
   - Nomes: Tecnologias, Palavras-chave, Senioridade, Remoto.
   - **Com termos a evitar acertados** (item `avoid` com `hits` não vazio), depois dos blocos de critérios e antes do total:
     - Linha de subtotal: borda superior 1px `--line`, 18px de margem acima e 14px de padding, "Pontos dos critérios" à esquerda e "88 de 100" à direita (`base` de 100), 14px peso 400 `--muted`.
     - Um bloco por acerto, na ordem de `hits`, 18px acima: título 14/500 "Termo a evitar: “php”" à esquerda (termo como foi salvo, aspas curvas) e, à direita, "menos 44 pontos" (13px `--muted`, igual aos rótulos dos critérios; singular "menos 1 ponto"; valor é `hits[].points`). **Sem barra.** Abaixo (2px), frase 14px: acerto no título "Aparece no título, então a nota caiu pela metade: de 88 para 44."; acerto só na descrição "Aparece só na descrição, então a nota caiu 20%: de 44 para 35." O "de X para Y" encadeia: X é `base` menos a soma dos `points` dos acertos anteriores e Y é X menos `points`; o Y do último acerto é o `score` da vaga.
     - **Sem acertos** (item `avoid` ausente ou `hits` vazio): nada muda, sem subtotal e sem blocos.
   - **Filtro de título** (item `criterion: 'title'`, ver a regra abaixo), sempre por último entre os cortes, depois dos blocos de termo a evitar e antes do total:
     - **Título sem termos do perfil** (`terms` vazio e `before` > 0): se não há subtotal ainda (nenhum termo a evitar), aparece a linha "Pontos dos critérios" com o `before` (mesma linha de 3.3, `base` de 100). Depois, um bloco igual ao de termo a evitar (18px acima): título 14/500 "Título sem termos do perfil" à esquerda e "menos 14 pontos" (13px `--muted`; singular "menos 1 ponto"; valor é `before` menos o `score` da vaga) à direita, **sem barra**, e a frase 14px "O título não cita nenhuma tecnologia nem palavra-chave do seu perfil, então a nota caiu 30%: de 40 para 28." A porcentagem é `round((1 − factor) × 100)`; o "de X para Y" encadeia depois dos termos a evitar (X é `before`, Y é o `score`).
     - **Título que passa** (`terms` não vazio): sem bloco e sem pontos, só uma linha discreta de 14px, 18px acima do total, "O título cita “engineer”, do seu perfil." (dois ou mais: "O título cita “backend” e “engineer”, do seu perfil.", termos como foram salvos, aspas curvas, na ordem de `terms`). Sem termo a evitar a linha ganha borda superior `--line` e 14px de padding acima (ela abre o fechamento da seção). Com subtotal (há bloco de termo a evitar acima), nada de borda, mas a margem acima sobe para 24px, para a linha não parecer continuação da frase do bloco anterior (correção sobre o mockup, que não mostra esse caso).
     - **`before` 0** (a vaga já estava em 0): nada do filtro aparece, nem o bloco nem a linha; não havia o que cortar.
     - **Vaga antiga** (sem o item `title`) ou perfil sem tecnologias e palavras-chave: nada aparece e o painel fica como era.
4. Total: linha com borda superior tracejada `--line-strong`, 14px de padding, "Nota final" e "92 de 100", 14/600 (com acertos, o número é o `score`, já depois dos cortes).
5. Botão primário "Ver vaga" (abre `url` em nova aba, `rel="noopener noreferrer"`, ícone de link externo 14px com texto oculto "(abre em nova aba)").

Pontos por critério: `pontos_i = contribution_i / soma(weight) * 100`, `máximo_i = weight_i / soma(weight) * 100`, ambos arredondados pelo método do maior resto para que os pontos somem a nota e os máximos somem 100 (só os itens de critério entram nessas contas; o item `avoid` tem `weight: 0` e `contribution: 0` justamente para não alterar nenhuma soma). Com termos a evitar, os pontos dos critérios somam `base` (a nota antes dos cortes), não o `score`. Se `soma(weight) = 0`: nota 0 e frase "Todos os pesos estão zerados. Dê peso a pelo menos um critério no perfil."

**Termos a evitar (regra de cálculo, feita no backend):** a UI **não recalcula nada**: mostra `base`, `hits[].points` e o `score` da vaga. A regra, para quem for escrever a fixture ou conferir um número:
- Comparação por palavra inteira, sem diferenciar caixa nem acento, **só no título e na descrição** da vaga. Sem aproximação: "sap" não casa "ASAP"; "estágio" não casa "Estagiário"; "php" casa "PHP/Laravel".
- Cada termo distinto conta uma vez. Aparece no título: corte de ×0,5 (a nota cai pela metade). Aparece só na descrição: corte de ×0,8 (a nota cai 20%). Termo no título e na descrição conta como título.
- Os cortes se aplicam em sequência: primeiro os acertos de título, depois os só de descrição, e dentro de cada grupo na ordem do perfil. Com `running = base`, para cada acerto: `next = round(running × fator)`, `points = running − next`, `running = next`. A nota final é `base − Σ points`.
- Os dados chegam no item `criterion: 'avoid'` do `scoreBreakdown`: `base`, `hits: [{ term, where: 'title' | 'description', points }]` (já na ordem acima), além de `weight: 0` e `contribution: 0`. Sem acertos, o item não precisa existir.

**Filtro de título (regra de cálculo, feita no backend):** a UI não recalcula nada, mostra `before`, `terms`, `factor` e o `score`. A regra: se o título não contém nenhum termo de Tecnologias nem de Palavras-chave do perfil (palavra inteira, sem diferenciar caixa nem acento, sem aproximação; hífen, espaço e nada se equivalem a partir do termo como foi escrito, então "back-end" casa "Back End" e "Backend", mas "backend" não casa "Back-End"; "postgres" e "postgresql" valem como um só; e só aqui aceita variações simples de plural e gênero no fim do termo: "api" casa "APIs" e "desenvolvedor" casa "Desenvolvedora"; "engineer" não casa "engineering"), a nota final é `round(before × factor)` com `factor` = `matching.titleFactor` (padrão 0,7, "a nota caiu 30%"). Aplica-se **depois** dos cortes de termos a evitar. Só vale o título: a descrição não conta, por isso "Customer Success Manager" que cita Node.js só na descrição é cortada. O item chega por último no `scoreBreakdown`, com `weight: 0`, `contribution: 0`, `before`, `terms` (como salvos; vazio é corte), `factor` e `score` = final ÷ `before` (1 quando passa ou `before` é 0). Só existe se o perfil tem ao menos uma tecnologia ou palavra-chave. Os pontos dos critérios somam `base` (com termo a evitar) ou `before` (sem), nunca o `score` final.
- **Por que a linha de vaga não mostra nada do filtro (decisão do mockup):** a nota no selo já é a final, e a linha de 3.2 só tem lugar para um aviso (o "cita “php”"). O filtro de título atinge muitas vagas de uma vez; marcar todas na lista viraria ruído e empurraria o título para baixo. Quem quiser saber por que a nota caiu abre o detalhe, onde a frase de conclusão já diz. Se o filtro virar fonte de dúvida na lista, é decisão nova, com mockup.

**Sem critérios ativos (0 itens):** vaga já pontuada (`score` número e `scoreBreakdown` sem nenhum item de critério) acontece quando o perfil não tem tecnologias, palavras-chave, senioridade nem tipo de trabalho definido; a nota é 0. Não confundir com "em análise" (`score` ou `scoreBreakdown` nulos). O painel mostra o selo, a linha forte "Sem critérios ativos", a frase "Nenhum critério do seu perfil está ativo, então a nota é 0. Ajuste o perfil para comparar as vagas." e o botão "Ajustar o perfil" (leva à aba Perfil; sem a seção "Por que essa nota").

Vaga em análise: título e meta, selo "Em análise" (96x80) com "Ainda sem nota" (16/600) e "Estamos comparando esta vaga com o seu perfil. Volte em alguns minutos." Sem seção de critérios. Botão "Ver vaga" continua.

### 3.4 Chips (campo de tags) e campo de tags

Caixa de tags: `display: flex; flex-wrap: wrap; gap: 8px; padding: 8px; min-height: 52px; border: 1px solid var(--graphic-gray); border-radius: 8px; background: var(--surface)`. Foco dentro (`:focus-within`): outline 2px `--green` com offset 1 e borda `--green`.

Chip removível: altura 32, padding 0 4px 0 12px, fonte 14, fundo `--gray-soft`, raio 999. Botão "x" dentro: 28x28 (círculo, ícone SVG de 12px, traço 1,8, cor `--muted`), `aria-label="Remover typescript"`. Hover do botão: fundo `--chip-hover`, ícone `--text`. Foco do botão: outline padrão.
- **Área de toque (correção):** desktop, o botão tem `::after` com `inset: -6px` (40x40 de área de clique). Abaixo de 1024: chip com altura 36, botão 36x36 e `::after` com `inset: -2px` (40x40), padding direito do chip 0. O gap de 8px entre chips impede sobreposição de áreas.

Input: `flex: 1; min-width: 140px; height: 32px` (40px abaixo de 1024), sem borda, padding 0 6, placeholder "Digite e aperte Enter". Comportamento: Enter ou vírgula adiciona; texto com trim e **em minúsculas** (o backend normaliza assim, o que se vê é o que se salva); duplicado (sem diferenciar caixa) é ignorado; Backspace em campo vazio remove o último chip. Abaixo de 1024 aparece o botão secundário "Adicionar" dentro da caixa (altura 40), porque o teclado do celular nem sempre tem Enter.

**Grafia dos termos (exibição x valor):** no campo de tecnologias o chip mostra a grafia oficial de tecnologia conhecida (mapa em `src/lib/format.ts`: "typescript" aparece como "TypeScript"), mas o valor guardado, enviado e filtrado segue em minúsculas. Termo fora do mapa aparece como veio. O mapa só muda a caixa de um termo que encontra a vaga como está escrito: "nodejs" e "nextjs" não encontram "Node.js" nem "Next.js", então ficam fora dele, aparecem como foram digitados e ganham o aviso de grafia (4.2, item 1). No campo de palavras-chave o chip mostra exatamente o que foi digitado e salvo (minúsculas), sem mapa, e o mesmo aviso de grafia aparece sob ele. O campo de termos a evitar segue a regra das palavras-chave (também sem mapa, ex.: "php" aparece "php", nunca "PHP"), e o `aria-label` do "x" usa a mesma grafia do chip.

### 3.5 Segmented control

Container `inline-flex`, fundo `--gray-soft`, raio 8, padding 3, gap 2. É um `radiogroup` com `<input type="radio">` sobreposto invisível. Opção: altura 40 (44 abaixo de 1024, para cumprir o §8), padding 0 14, raio 6, 14/500 `--muted`, borda 1px transparente, sem quebra no desktop. Abaixo de 1024 o segmented grande ocupa a largura toda com opções de largura igual (`flex: 1 1 0`) e o rótulo pode quebrar em duas linhas, centralizado ("Remoto ou presencial"); nenhum rótulo é cortado. Hover (não ativa): texto `--text`. **Ativa:** fundo `--surface`, borda 1px `--line`, texto `--green`, peso 600 (sem sombra). Foco: outline 2px `--green` offset 1 na opção. Desabilitado: opacidade 0,5 e cursor `not-allowed`.
Variante grande (Perfil): altura 40, padding 0 20; abaixo de 1024 ocupa a largura toda, opções `flex: 1`, centralizadas, altura 44, padding 0 8. Teclado: setas navegam (nativo do radio).

### 3.6 Slider

`<input type="range">` com `appearance: none` e estilo próprio:
- Trilho: altura 6, raio 3, `--line-strong`; parte preenchida `--green`.
- **Polegar (correção):** círculo de 24px, fundo `--green`, borda 3px `--surface` (sem sombra), igual em WebKit e Firefox.
- **Área de toque (correção):** o `input` tem altura 40 no desktop e 44 abaixo de 1024 (a área inteira é arrastável).
- Foco: outline 2px `--green` offset 2 no polegar (`:focus-visible`). Hover: polegar `--green-hover`. Desabilitado: opacidade 0,5, polegar `--graphic-gray`.
- Critério não aplicável (Perfil, pesos): o slider desabilitado desenha o polegar no mínimo (valor 0), só visualmente. O peso guardado no rascunho e enviado ao salvar não muda, e reativar o critério devolve o peso anterior.
- Valor acessível: `aria-valuetext` em português ("Nota mínima 60", "Tecnologias 40%").
- Nota mínima: 0 a 100, passo 5, rótulo de escala "0", "50", "100" (13px `--muted`) embaixo.
- Pesos: 0 a 10, passo 0,5 (o backend usa padrão 5/2/2/1 e a nota é relativa: multiplicar todos os pesos por uma constante não muda nenhuma nota). Se um peso carregado ficar acima de 10 ou fora do passo, reescalar proporcionalmente, arredondar ao 0,5 mais próximo e mostrar a barra de salvar com "Ajustamos a escala dos pesos. Salve para aplicar."

### 3.7 Botões

Altura 40 (44 abaixo de 1024, 48 para botão de largura total em folha ou rodapé), padding 0 16, raio 8, 14/500, gap 8 entre texto e ícone, `text-decoration: none`.
- Secundário: fundo `--surface`, borda 1px `--line`, texto `--text`. Hover: fundo `--hover`, borda `--hover-line`.
- Primário: fundo `--green`, borda `--green`, texto branco (6,4:1). Hover: `--green-hover`.
- Link (texto): fundo nenhum, `--green`, 500, sublinhado com offset 3px (ex.: "Editar perfil"). **"Remover" nas linhas de empresa (4.2, item 7)** é um `<button>` com esse estilo de link: largura mínima 64 (72 abaixo de 1024), altura 40 (44 abaixo de 1024), padding 0 11 mais borda de 1px (total 12), raio 6, hover com fundo `--hover` e contorno de 1px `--hover-line` (borda transparente de 1px que vira `--hover-line` no hover, sem mudar o tamanho; o fundo `--hover` sozinho some contra o hover da linha; texto `--green` sobre `--hover` dá 6,15:1, acima de 4,5:1). O alvo de toque é o botão inteiro, não só o texto.
- Foco: outline padrão. Ativo (pressionado): igual ao hover. Desabilitado: fundo `--gray-soft`, texto `--muted`, borda `--line`, cursor `not-allowed`; durante salvar o primário mostra "Salvando" e fica desabilitado.

### 3.8 Cards de número (Análise)

Card `--surface`, borda `--line`, raio 8, padding 20 (16 abaixo de 1024). Rótulo 14px `--muted`; valor 28/600 (4px abaixo); contexto 13px `--muted` (4px abaixo, nunca vazio: número sempre com contexto). Grade de 4 colunas com gap 16 (2 colunas, gap 12, abaixo de 1024). Não interativos.

### 3.9 Gráficos de barra (feitos à mão, CSS)

Card padding 24 (20 abaixo de 1024). Título 16/600, linha 1,35 (frase com a conclusão); subtítulo 13px `--muted`. Área das barras: altura 190, 20px abaixo do subtítulo, borda inferior 1px `--line-strong`, barras alinhadas embaixo com gap 10 (6 abaixo de 1024). Cada coluna: valor acima da barra (13/500, 4px de margem, altura 20), barra de 100% da largura da coluna com raio `4px 4px 0 0`, altura proporcional ao máximo com teto de 150px; barra com valor > 0 tem no mínimo 4px; valor 0 mostra uma linha de 2px (faixas) ou nada (dias). Eixo embaixo, 13px `--muted`, centralizado, 6px de margem.
- Faixas de nota: 5 barras (0 a 19, 20 a 39, 40 a 59, 60 a 79, 80 a 100). Cores: três primeiras `--graphic-gray`, quarta `--amber-graphic`, quinta `--green`. Abaixo do eixo, legenda de grupos com fio de 2px na cor do grupo: "Fraca" (3 colunas), "Boa", "Ótima", 13/500.
- Dias: 14 barras `--green`. Rótulo do eixo é o dia do mês; a última é "hoje" **somente se** a data UTC dela for a data UTC atual (as datas de `byDay` são UTC, sem conversão de fuso). Abaixo de 400px mostrar só um rótulo a cada dois dias, mais "hoje".
- Acessibilidade: o contêiner das barras é `role="img"` com `aria-label` em português listando os valores ("faixa 0 a 19: 7 vagas; ..."). Cor nunca é a única informação: o valor está escrito acima de cada barra.
- Grade: 2 colunas (`1fr 1fr`, gap 16) no desktop; 1 coluna abaixo de 1024.

### 3.10 Tabela

Card padding 24 (20 abaixo de 1024), título 16/600. `table` de largura total, `border-collapse: collapse`, 12px abaixo do título. `th`: 13/500 `--muted`; `th` e `td` com padding 12px 8px (12px 4px abaixo de 1024), alinhados à direita, primeira coluna à esquerda sem padding esquerdo e com `td` 500; divisória `--line` entre linhas, a última sem. Cabeçalho com `scope="col"`. Sem hover. Colunas: Fonte, Vagas, % do total.

### 3.11 Barra de salvar (Perfil)

Fixa embaixo (`position: fixed; left:0; right:0; bottom:0; z-index: 30`), fundo `--surface`, borda superior `--line`, padding 12px 32px (12px 16px abaixo de 1024). Conteúdo até 720px, centralizado: mensagem à esquerda (14/500) e botões "Descartar" (secundário) e "Salvar alterações" (primário) à direita, gap 8. Abaixo de 1024: mensagem em cima, botões embaixo em linha, `flex: 1` cada, altura 44, gap 10.
- Aparece só quando o rascunho difere do perfil salvo (compare por valor). `role="status"`.
- Mensagem sujo: "Você tem alterações não salvas." Salvando: "Salvando" com botões desabilitados. Sucesso: "Salvo. 42 vagas recalculadas." em `--green`, botões somem, a barra some após 3,5s. **Exceção:** quando a única diferença entre o rascunho e o salvo, no momento de salvar, é a lista de empresas do Greenhouse, a mensagem é "Salvo. A próxima coleta já usa a nova lista." (o backend não recalcula as notas nesse caso e devolve `rescored: 0`). A UI decide comparando salvo e rascunho **antes** do PUT, não pelo `rescored` (que também é 0 quando não há vagas). Se um campo de nota também mudou, vale a mensagem das vagas recalculadas. Erro: "Não foi possível salvar. Suas alterações continuam aqui, tente de novo." em `--red`, com `role="alert"` e botões de volta.
- A página reserva 88px de espaço no fim (128px abaixo de 1024) para a barra não cobrir o último card.
- Ao salvar: enviar o perfil inteiro, **com o `matching` carregado devolvido sem mudar** (o backend preenche `matching` com padrão se ele faltar, o que sobrescreveria ajustes do usuário). Depois do sucesso, substituir o rascunho pelo perfil devolvido na resposta do PUT.
- "Descartar" volta o rascunho ao perfil salvo.

### 3.12 Estado vazio

Card centralizado, padding 56px 24px. **Exceção:** estado vazio dentro do card de uma seção (a lista de empresas do Greenhouse, 4.2 item 7) usa padding 40px 24px e a borda `--line` própria, sem ser um segundo nível de destaque. Título 20/600, 1,3. Frase 16px `--muted`, `max-width: 400px`, margem 8px 0 20px. Botão primário opcional. Sempre diz o que aconteceu e o que fazer (textos em 5).

### 3.13 Filtros (Vagas)

Card `--surface`, padding 20, sticky `top: 84px` (>= 1024). Grupos separados por borda superior `--line` com 24px de margem e padding. Título do grupo 14/600, 4px abaixo; ajuda 13px `--muted`, 8px acima.
- **Nota mínima:** slider (3.6), 0 a 100, passo 5, padrão 60. Texto abaixo (14px): "Mostrando vagas com nota 60 ou mais". Em 0: "Mostrando vagas de qualquer nota, inclusive as em análise" e o parâmetro `minScore` **não é enviado** (a API com `minScore=0` descarta vagas sem nota). Acima de 0 e com vagas em análise: ajuda "3 vagas ainda em análise ficam de fora." (em análise = `total` menos a soma de `byScoreBucket`).
- **Fonte:** lista de rádios ("Todas" e uma por fonte de `bySource`, nome amigável por tabela local: remotive "Remotive", weworkremotely "We Work Remotely", greenhouse "Greenhouse"; fonte desconhecida usa o slug com a primeira letra maiúscula). Cada rádio: altura mínima 40 (44 abaixo de 1024), padding 0 8, raio 6, hover `--hover`, rádio de 16px `accent-color: var(--green)`. **Sem contagem por fonte** ao lado: o número de `bySource` é o total coletado e contradiria a contagem da lista filtrada.
- **Tecnologia:** `<select>` altura 40 (44 abaixo de 1024), borda `--graphic-gray`, raio 8, opções vindas de `profile.stack` ("Qualquer tecnologia" primeira). Ajuda: "Só vagas que citam a tecnologia no título ou na descrição." O filtro é feito pela API (`stack`).
- Rodapé: "As notas usam o seu perfil. Editar perfil" (13px `--muted`, link para a aba Perfil).
- Abaixo de 1024: o card vira folha de baixo (`position: fixed`, `max-height: 88vh`, raio `12px 12px 0 0`, `transform: translateY(100%)` fechada, 200ms) com cabeçalho "Filtros" (20/600) e botão "Fechar", e rodapé fixo com botão primário de 48px "Ver 8 vagas" (a contagem da lista). `--scrim` atrás. Esc, Fechar, rodapé e toque no fundo fecham e devolvem o foco ao botão "Filtros". Rodapé de perfil oculto na folha.
- Barra mobile acima da lista: botão "Filtros" (44px, "Filtros (2)" com o número de filtros fora do padrão) e resumo 13px `--muted` ("Nota 60 ou mais").

## 4. Regras por tela

### 4.1 Vagas

Cabeçalho da lista: à esquerda título 20/600 ("8 vagas", "1 vaga") e linha 14px `--muted` com números em `--text` 600: "3 novas nas últimas 24 horas · 4 ótimas" (ou "Nenhuma nova nas últimas 24 horas"; sem resultado: "Sem resultados com os filtros atuais"). À direita, segmented "Melhor nota" | "Mais recentes" (padrão Melhor nota). **Ordenação:** "Melhor nota" é a ordem da API (nota decrescente, sem nota por último). "Mais recentes" ordena no cliente por `firstSeenAt` decrescente, sobre as vagas carregadas.

Dados: `getJobs({ pageSize: 100, minScore, source, stack })`, página 1. Se `total` for maior que o carregado, rodapé da lista em 13px `--muted`: "Mostrando as 100 primeiras de 230 vagas. Aumente a nota mínima para ver as melhores." (a ordem "Mais recentes" vale só para as carregadas).

Desktop >= 1280: filtros, lista e detalhe visíveis; a primeira vaga vem selecionada; ao mudar filtro e a selecionada sair da lista, seleciona a primeira. Mobile e tablet: sem seleção inicial; tocar abre o detalhe em tela cheia.

**Carregando:** o cabeçalho mostra "Buscando vagas" (14px `--muted`) no lugar do resumo. A lista mostra 5 linhas esqueleto (card com divisórias; por linha: bloco de título 60% de largura e 16px de altura, bloco de meta 40% e 13px, selo `--gray-soft` do tamanho do selo real), blocos `--gray-soft` com raio 4, pulso de opacidade 1 para 0,5 em 1,2s (sem gradiente). `role="status"` com texto oculto "Carregando as vagas". Painel: vazio com o mesmo esqueleto de título e selo. Se passar de 3 segundos: linha "Está demorando mais que o normal. Continuamos tentando." sob o cabeçalho.

**Erro:** card de estado vazio com filete esquerdo de 3px `--red` (sem fundo vermelho): título "Não conseguimos carregar as vagas", frase "A API não respondeu. Confira se ela está no ar e tente de novo.", botão primário "Tentar de novo". `role="alert"`. Nunca mostrar mensagem técnica nem código HTTP.

**Vazio:**
- Nada coletado ainda (sem filtros e `total` 0): "Ainda não há vagas coletadas" / "As vagas aparecem aqui depois da primeira coleta. Confira se a coleta está rodando." Sem botão. Filtros e painel ocultos.
- Perfil salvo sem nenhum critério ativo (sem tecnologias, sem palavras-chave, `seniority` e `remote` nulos) e nota mínima maior que 0: "Seu perfil não tem critérios ativos" / "Sem critérios, todas as vagas ficam com nota 0 e nenhuma passa da nota mínima. Ajuste o perfil para ver as melhores." / botão primário "Ajustar o perfil" (leva à aba Perfil). Detectado pelo perfil carregado, não pela melhor nota (um perfil com critérios também pode ter melhor nota 0). Vem antes do caso abaixo. Sem botão secundário: o cartão de estado tem uma única ação.
- Nota mínima maior que a melhor nota disponível: "Nenhuma vaga com nota 80 ou mais" (com fonte/tecnologia: "Nenhuma vaga do Remotive com Docker com nota 80 ou mais") / "Tente baixar a nota mínima. A melhor nota hoje é 76." / botão "Mostrar vagas com nota 75 ou mais" (arredonda a melhor nota para baixo ao múltiplo de 5). A melhor nota vem de uma segunda consulta sem `minScore` (`pageSize` 1, ordem da API).
- Outros casos de filtro: "Nenhuma vaga com esses filtros" / "Tire algum filtro para ver mais vagas." / "Limpar filtros" (volta nota 60, sem fonte, sem tecnologia).

### 4.2 Perfil

Coluna única de 720px centralizada. Cabeçalho: "Seu perfil" (28/600) e "Diga o que você procura. A nota de cada vaga é calculada com base nisso." (16px `--muted`). Seções em cards (padding 24, 20 abaixo de 1024), 16px entre eles, 24px abaixo do cabeçalho; título 16/600, ajuda 14px `--muted` (2px abaixo do título, 14px acima do campo). Ordem e textos de ajuda:
1. **Tecnologias que você usa** (campo de tags, `profile.stack`): "Vagas que citam essas tecnologias ganham pontos. Para a nota cheia bastam 5 delas na vaga; se você listou menos de 5, ela precisa citar todas. Se o título da vaga não cita nenhuma tecnologia nem palavra-chave sua, a nota cai 30%." (o 5 é `STACK_SATURATION`, ver 4.4; o 30% é `round((1 − matching.titleFactor) × 100)`; a frase some com `titleFactor` 1 e quando o perfil não tem tecnologias nem palavras-chave, porque o filtro não existe sem termos). Vazio: acrescenta "Sem tecnologias, este critério não entra na nota."
   - **Aviso de grafia (issues #109 e #117, vale para os campos Tecnologias e Palavras-chave):** quando o campo tem um termo que as vagas não escrevem assim, aparece sob o campo (10px de margem) uma linha por termo, na ordem dos chips: "“nodejs” não encontra “Node.js”, que é como as vagas escrevem." com o botão secundário "Trocar por “node”"; "“nextjs” não encontra “Next.js”, que é como as vagas escrevem." com "Trocar por “next.js”". Os pares ficam em `UNMATCHED_SPELLINGS` (`src/lib/format.ts`). Texto 13px `--text`, sem caixa, ícone nem vermelho (vermelho é só erro). Desktop: texto à esquerda, botão à direita, 8px entre linhas. Abaixo de 1024: botão sob o texto, 14px entre linhas. O contêiner é `role="status"` e sempre montado; o `input` aponta para os avisos em `aria-describedby`, e o botão para o seu.
   - **Troca:** o chip é substituído no mesmo lugar; se o termo certo já está na lista, só sai o errado. Vale a barra de salvar como em qualquer edição. "Já está na lista" olha só o próprio campo. O foco vai para o campo onde houve a troca, sem rolar a página.
   - **Termo certo em Termos a evitar:** o aviso continua, sem botão, seguido de "“node” já está em Termos a evitar. Para usar esse termo aqui, tire de lá primeiro."
2. **Palavras-chave** (campo de tags, `profile.keywords`): "Termos que descrevem o trabalho que você quer, como “api” ou “pagamentos”. Aparecer no texto da vaga dá pontos. Em termos compostos, escreva uma vez só, com hífen: “back-end” também encontra “backend” e “back end”. Se o título da vaga não cita nenhuma tecnologia nem palavra-chave sua, a nota cai 30%." (a mesma frase, palavra por palavra, nos dois cards, com a mesma regra de porcentagem e de ocultação). Vazio: acrescenta "Sem palavras-chave, este critério não entra na nota."
3. **Termos a evitar** (campo de tags, `profile.avoid`; chips como foram salvos, em minúsculas, sem mapa de grafia): "Vagas que citam esses termos perdem pontos e podem sair da lista pela nota mínima. Se o termo aparece no título, a nota cai pela metade. Se aparece só na descrição, cai 20%." Vazio: acrescenta "Sem termos, nenhuma vaga perde pontos por isso." Não é um critério: não tem peso, não aparece em "O que pesa mais na nota" e não conta para "Nenhum critério ativo". A regra de cálculo está em 3.3. Mesmo campo de tags de 3.4 (placeholder, Enter ou vírgula, Backspace, botão "Adicionar" no mobile), com **regra de conflito nos dois sentidos**, porque o mesmo termo em dois campos se contradiz (ex.: pedir "docker" nas tecnologias e evitá-lo):
   - Comparação sem diferenciar caixa nem acento ("Docker" e "docker", "estágio" e "estagio" são o mesmo termo), contra o **rascunho** atual do Perfil (não o salvo).
   - Adicionar a Termos a evitar um termo que já está em Tecnologias ou em Palavras-chave (confere Tecnologias primeiro): não adiciona e mostra "“docker” já está em Tecnologias. Para evitar esse termo, tire de lá primeiro." (ou "já está em Palavras-chave").
   - Adicionar a Tecnologias ou a Palavras-chave um termo que já está em Termos a evitar: não adiciona e mostra "“php” já está em Termos a evitar. Para usar esse termo aqui, tire de lá primeiro."
   - O termo na mensagem é o digitado, com trim e em minúsculas, entre aspas curvas. Quem fica com o erro é o campo onde a pessoa digitou (não o outro).
   - Apresentação: parágrafo `role="alert"` logo abaixo da caixa de tags (8px de margem), 13px `--red`, sem ícone e sem fundo. O `input` ganha `aria-invalid="true"` e `aria-describedby` com o id da ajuda do card **mais** o id da mensagem. O texto digitado **fica** no campo (como a pessoa digitou, só sem espaços nas pontas), o foco volta ao campo, e nada vira chip. A mensagem some assim que a pessoa edita o texto (nesse momento saem também `aria-invalid` e o id da mensagem do `aria-describedby`); ela também some quando um termo é adicionado com sucesso.
   - Duplicado dentro do mesmo campo continua sendo ignorado em silêncio (agora também sem diferenciar acento, nos três campos de tags).
4. **Senioridade** (segmented grande: Júnior, Pleno, Sênior, Qualquer): "O nível que você procura. Vagas um nível acima ou abaixo ganham metade dos pontos deste critério; as de dois níveis de distância não pontuam." "Qualquer" grava `null` e o critério sai da nota.
5. **Trabalho remoto** (segmented grande com 3 opções: Remoto, Presencial, Remoto ou presencial; grava `remote` verdadeiro, falso ou `null`): "Escolha um tipo e as vagas do outro perdem pontos. Se aceita os dois, o tipo de trabalho não conta na nota." "Remoto ou presencial" grava `null` e o critério sai da nota, igual a "Qualquer" na senioridade. Correção sobre o mockup: ele oferecia "Tanto faz" como rádio que gravava `false`, o que derrubaria vagas remotas; a terceira opção agora é de verdade `null` e se chama "Remoto ou presencial". Não são caixas de seleção porque duas caixas permitiriam um estado vazio sem sentido.
6. **O que pesa mais na nota**: "Mova os controles para dar mais importância a um critério. Os pesos são relativos: o total sempre vira 100%." Quatro linhas (Tecnologias, Palavras-chave, Senioridade, Trabalho remoto), 22px entre elas: rótulo 14/500 à esquerda e porcentagem 16/600 à direita; slider (3.6, 0 a 10, passo 0,5); nota 13px `--muted`: "Vale 40% da nota. Cada tecnologia sua que a vaga cita soma pontos, até o limite de 5 tecnologias." Peso 0: "Ignorado: não muda a nota." Porcentagem = peso dividido pela soma dos pesos dos critérios **aplicáveis**, arredondada pelo maior resto para somar 100. Critério não aplicável (sem tecnologias, sem palavras-chave, senioridade "Qualquer", remoto "Remoto ou presencial"): slider desabilitado e nota "Sem tecnologias no perfil, este critério não entra na nota." (variações análogas). **Nenhum critério ativo** (os quatro não aplicáveis): no lugar do aviso vermelho de pesos zerados, nota neutra (fundo `--gray-soft`, texto `--text`, raio 8, padding 12 14): "Nenhum critério está ativo, então todas as vagas ficam com nota 0. Adicione tecnologias, palavras-chave, uma senioridade ou escolha só remoto ou só presencial." O aviso vermelho só aparece quando há critério aplicável e todos os pesos são 0. Salvar continua permitido nesse estado (o perfil é válido; a mensagem informa).

7. **Empresas no Greenhouse** (`profile.greenhouseCompanies`, **sempre a última seção**, depois de "O que pesa mais na nota"; mockup `mockup-empresas-greenhouse.html`). Tarefa: escolher em quais empresas a coleta do Greenhouse busca vagas. Não afeta a nota, só quais vagas chegam. Título "Empresas no Greenhouse", ajuda "Escolha em quais empresas o Profile Match busca vagas. A coleta roda a cada 30 minutos e usa a lista salva aqui." Estrutura, de cima para baixo:
   - **Cabeçalho da lista:** à esquerda "10 empresas na lista" (14/500; "1 empresa"), à direita o botão secundário "Restaurar lista padrão" (**desabilitado** quando a lista já é a padrão: mesmos nomes e tokens, na mesma ordem). Depois de restaurar, o foco vai para o contador.
   - **Lista:** `<ul class="card">` com rótulo "Empresas pesquisadas no Greenhouse", divisória `--line` entre linhas, linha com padding 8px 8px 8px 16px e altura mínima 56, hover `--hover`. Esquerda: nome da empresa (14/500, quebra livre, sem corte) e abaixo "Token: nubank" (13px `--muted`). Direita: botão "Remover" (3.7), com `aria-label="Remover Nubank"`. Remover não pede confirmação (nada é gravado até salvar, e "Descartar" desfaz). Depois de remover, o foco vai para o "Remover" da linha vizinha (ou para "Restaurar lista padrão" se a lista esvaziou). Abaixo de 1024 a linha alinha pelo topo, o botão "Remover" tem 44px e fica centralizado na vertical.
   - **Linha nova, ainda não salva:** fundo `--green-tint` (mesmo token da linha selecionada em 3.2, sem filete) e, sob o token, "Adicionada, ainda não salva" (14/500 `--green`). Some quando o perfil é salvo. É o único sinal além da barra de salvar; não usa cor sozinha, há texto.
   - **Nota sob a lista** (13px `--muted`): "Depois de salvar, a próxima coleta (a cada 30 minutos) já usa esta lista. Remover uma empresa não apaga as vagas que já foram coletadas dela: elas continuam em Vagas."
   - **Lista vazia** (salvar vazio é permitido): no lugar do cabeçalho e da lista, estado vazio (3.12, com a exceção do padding) com "Nenhuma empresa na lista" / "Sem empresas, o Greenhouse não é coletado e nenhuma vaga nova chega por ele. Adicione uma empresa abaixo ou volte para a lista padrão." e botão primário "Restaurar lista padrão". A nota sob a lista continua.
   - **Formulário "Adicionar uma empresa"** (um `<form>` de verdade, `novalidate`; separado da lista por borda superior `--line`, 28px de margem e 24px de padding): título 16/600, ajuda "Só dá para buscar empresas que usam o Greenhouse." e uma caixa de ajuda (fundo `--gray-soft`, raio 8, padding 12 14) "Onde encontro o token?" (14/600): "Abra a página de vagas da empresa e olhe o endereço. Se ele for job-boards.greenhouse.io/nubank, o token é nubank, o que vem depois da barra." e "Se o endereço não for do greenhouse.io, a empresa usa outro sistema e não dá para adicioná-la aqui." Dois campos lado a lado no desktop (uma coluna abaixo de 1024), com `<label>` visível: "Nome da empresa" (placeholder "Ex.: Nubank") e "Token do board" (placeholder "Ex.: nubank", ajuda de 13px `--muted` "Só o que vem depois de greenhouse.io/, sem barras."). Campo: altura 40 (44 abaixo de 1024), borda `--graphic-gray`, raio 8, foco como em 3.4; com erro, borda `--red` e `aria-invalid`. Botão secundário "Adicionar empresa" (largura total abaixo de 1024). Enter nos campos envia.
   - **Validação** (ao enviar; o erro de um campo some quando a pessoa edita o campo; mensagem 13px `--red` abaixo do campo, `role="alert"`, ligada por `aria-describedby`; o foco vai ao primeiro campo com erro; nada entra na lista com erro):
     - nome vazio: "Escreva o nome da empresa."
     - token vazio: "Escreva o token do board."
     - endereço colado (`boards.greenhouse.io/x` ou `job-boards.greenhouse.io/x`, também `…/embed/job_board?for=x`): "Cole só o token, não o endereço inteiro. Neste endereço, o token é “x”." Outro texto com `/`, `.` ou `:`: "Cole só o token, não o endereço inteiro. É o trecho que vem depois de greenhouse.io/."
     - espaço ou símbolo: "O token não pode ter espaços nem símbolos. Use só letras, números, hífen ou sublinhado."
     - começa com hífen ou sublinhado: "O token precisa começar com uma letra ou um número." (o backend aceita só `^[a-z0-9][a-z0-9_-]*$`)
     - token já na lista (sem diferenciar caixa): "“stone” já está na lista, como Stone."
     - **Maiúsculas não são erro, é aviso** (13px `--text`, sob a ajuda do token, enquanto a pessoa digita): "Vamos salvar como “ebanx”: o token fica em minúsculas." O token é salvo em minúsculas (o backend normaliza; o que se vê é o que se salva).
   - **Empresa digitada e não adicionada** (issue #77; só o que está digitado nos campos entra no rascunho depois de "Adicionar empresa"): quando há texto em "Nome da empresa" ou em "Token do board" (depois de `trim`), a barra de salvar está na tela (`dirty` ou fase de salvar diferente de ociosa) e nenhum dos dois campos mostra erro, aparece ao lado do botão "Adicionar empresa", na linha de ações, um parágrafo 13/500 `--text` (neutro: sem vermelho, sem ícone, sem `role`; o botão aponta para ele com `aria-describedby`): "Você digitou uma empresa que ainda não foi adicionada, então ela não será salva. Clique em Adicionar empresa." Abaixo de 1024 o botão ocupa a linha toda e o aviso fica logo abaixo dele. Não aparece sem a barra (nada a salvar), nem junto de erro de campo (o erro vermelho já diz o que está errado). Some ao adicionar ou ao limpar os campos. **A barra de salvar também diz isso** (3.11), porque quem rolou para cima e clicou em "Salvar alterações" não vê o aviso do formulário: a seção avisa a página (`onPendingChange`) quando há texto nos campos, e vale mesmo com erro vermelho visível (o texto continua fora do que for salvo). Ao fim da mensagem da barra: "Você tem alterações não salvas." (ou "Ajustamos a escala dos pesos. Salve para aplicar.") ganha " A empresa digitada ainda não foi adicionada e não será salva."; a mensagem de sucesso ganha " A empresa digitada ficou de fora porque não foi adicionada." Salvando e erro não mudam. "Termos a evitar" não precisa disso: o campo de tags confirma o texto ao sair do campo.
   - **Depois de adicionar:** a empresa entra no fim da lista como linha nova (acima), os campos limpam, o foco volta ao "Nome da empresa" e aparece uma linha 13/500 `--green` (`role="status"`) "“EBANX” entrou na lista. Falta salvar para valer na próxima coleta." entre o campo do token e o botão "Adicionar empresa" (acima do botão, para não ficar abaixo da dobra no mobile). Ela some na próxima edição ou remoção.
   - **Nenhum código HTTP, nunca.** A UI não mostra "404", "Not found" nem número de status em lugar nenhum desta seção, nem em erros de salvar (esses usam a mensagem da barra, 3.11). Quando uma empresa não tem página no Greenhouse, o texto é "Sem página de vagas no Greenhouse".
   - **Resultado da última coleta por empresa** (`GET /sources/greenhouse/boards`: `{ boardToken, status: 'ok' | 'not_found' | 'error', jobCount, checkedAt }`, `jobCount` é número só em `ok`; tokens que não estão mais no perfil são ignorados). Resposta e perfil são buscados em separado e **a lista nunca depende dela**: falhar, demorar ou vir vazia não bloqueia editar, adicionar, remover nem salvar. Só vale para empresa que está na lista **salva** (a coleta usa a lista salva); empresa sem registro, ou só no rascunho, está "pendente". Usa o mesmo relógio (`useNow`) e `relativeTime` das vagas.
     - **Resumo** (13px `--muted`, `margin-bottom` 10px, entre o cabeçalho e a lista): "Última coleta, há poucos minutos: 5 com vagas, 1 sem vagas abertas e 4 sem página de vagas no Greenhouse. Os números são as vagas do quadro da empresa, antes do filtro de nota da tela Vagas." O horário é o `checkedAt` mais recente entre as empresas com resultado. Partes, nesta ordem e só as que existirem: "N com vagas", "N sem vagas abertas", "N sem página de vagas no Greenhouse", "N falhou/falharam", "N nova entra/novas entram na próxima coleta" (as pendentes). Se nenhuma empresa tem resultado: só "N nova entra na próxima coleta." (com inicial maiúscula).
     - **Status por linha** (coluna à direita no desktop, 300px, alinhada à direita; abaixo de 1024 vai sob o token, com 6px de margem, e a coluna some): "152 vagas" ("1 vaga") em texto 13/500 `--text`; "0 vagas" em pílula `--gray-soft` com texto `--muted`; "Sem página de vagas no Greenhouse" em pílula `--gray-soft`; "Falhou na última coleta" em **texto vermelho (`--red`) sem pílula**: o vermelho fica reservado ao que é problema de verdade, e uma empresa sem página é uma situação, não um erro; "Entra na próxima coleta" em texto 13 `--muted` regular (empresa pendente). A pílula tem 26px de altura, padding 0 10, raio 999, 13/500, sem quebra no desktop; abaixo de 1024 pode quebrar linha (`white-space: normal`, raio 13, mínimo 26px) para não alargar o cartão, e os filhos do grid de seções têm `min-width: 0`. Nunca mostra código HTTP.
     - **Hora por linha:** "· há 3 dias" (13px `--muted`) ao lado do status, só quando o `relativeTime` da linha é diferente do do resumo; linhas checadas na mesma janela do resumo não repetem a hora.
     - **Notas sob a lista** (13px `--muted`, depois da nota padrão, 6px entre elas), só quando existe ao menos uma linha naquele estado: "Sem página de vagas no Greenhouse quer dizer que o Greenhouse não tem uma página de vagas com esse token. A empresa provavelmente usa outro sistema, como o Gupy, ou o token está errado. Ela pode ficar na lista, só não traz vagas." e "Falhou na última coleta quer dizer que o Greenhouse não respondeu ou deu erro nessa empresa. A próxima coleta tenta de novo."
     - **Estados da requisição** (no lugar do resumo, 13px `--muted`, `role="status"`): carregando, "Carregando o resultado da última coleta..." (as linhas aparecem sem status); falha, "Não foi possível carregar o resultado da última coleta. A lista continua funcionando normalmente." (sem botão; as linhas aparecem sem status); nenhum registro (resposta vazia: o Greenhouse nunca foi coletado), "O Greenhouse ainda não foi coletado. O resultado de cada empresa aparece aqui depois da próxima coleta." (sem `role`; cada linha mostra "Entra na próxima coleta"). A lista vazia (estado vazio da seção) não mostra resumo.
   - Salvar: o rascunho inteiro (incluindo as empresas) segue o fluxo da barra de salvar (3.11). A lista faz o rascunho diferir do salvo (comparação por nome e token, na ordem). Perfil sem empresas não é erro.

Textos de apoio dos pesos: Tecnologias "Cada tecnologia sua que a vaga cita soma pontos, até o limite de 5 tecnologias." (o 5 é `STACK_SATURATION`); Palavras-chave "Premia vagas que falam do trabalho que você procura."; Senioridade "Premia vagas para o seu nível e tira pontos das de outro nível."; Trabalho remoto "Premia vagas do tipo de trabalho que você escolheu." (aceitando os dois: "Aceitando remoto e presencial, este critério não entra na nota.")

**Fora da interface:** `matching` (limiar de busca, termos de senioridade, termos de remoto). O `matching` é carregado e devolvido no PUT sem alteração.

**Carregando:** o cabeçalho aparece; cada card mostra esqueleto (título 40% de largura e campo de 52px em `--gray-soft`), mesmo pulso; `role="status"` "Carregando o seu perfil". **Erro de carga:** estado de erro (4.1) com "Não conseguimos carregar o seu perfil" / "A API não respondeu. Confira se ela está no ar e tente de novo." / "Tentar de novo". **Erro ao salvar:** na barra de salvar (3.11). O rascunho persiste ao trocar de aba.

### 4.3 Análise

Largura máxima 1040px, centralizada. Cabeçalho "Análise" (28/600) e "Um retrato das vagas que já foram coletadas." (16px `--muted`). Todos os dados vêm de `/stats`.

Cards (4, 3.8):
1. **Vagas coletadas:** `total`. Contexto: "2 chegaram hoje, 3 em análise." (hoje = a última data de `byDay` se for a data UTC atual; em análise = `total` menos soma de `byScoreBucket`; omitir a parte que for zero).
2. **Vagas ótimas:** bucket `80-100`. Contexto: "Nota 80 ou mais, 10% das vagas com nota."
3. **Vagas boas:** bucket `60-79`. Contexto: "Nota entre 60 e 79, 10% das vagas com nota."
4. **Avisos enviados:** `notified`. Contexto: "Vagas que já geraram um aviso para você."
Não há card de nota média (não existe no `/stats`).

Gráficos (3.9), 2 colunas:
- **Distribuição por faixa**, título pela regra: faixa mais cheia com mais da metade das vagas com nota: "A maioria das vagas fica entre 20 e 39"; senão "A faixa mais comum é de 20 a 39, com 13 de 39 vagas". Sem vagas com nota: "Ainda não há vagas com nota". Subtítulo "Quantas vagas há em cada faixa de nota."
- **Vagas por dia:** `byDay` é esparso (só dias com vaga) e em datas UTC; a UI **preenche com zero** os 14 dias que terminam na data UTC atual. Título "Chegaram 42 vagas nos últimos 14 dias"; subtítulo "Cerca de 3 por dia. Hoje: 2." (média com uma casa decimal e vírgula, sem ",0"; hoje zero: "Hoje: nenhuma.").

Tabela (3.10) "por fonte": colunas Fonte, Vagas, % do total, linhas em ordem decrescente de vagas, nome amigável da fonte (tabela local de 3.13). Título com a conclusão: "Greenhouse concentra 45% das vagas coletadas"; fonte única: "Todas as vagas vêm do Greenhouse". Não há "ótimas por fonte", "melhor nota por fonte" nem nota média por fonte: a API não entrega.

**Carregando:** cards e gráficos como esqueleto (cards com valor de 28px em bloco, gráficos com área de 190px), pulso, `role="status"` "Carregando a análise". **Erro:** "Não conseguimos carregar a análise" / "A API não respondeu. Confira se ela está no ar e tente de novo." / "Tentar de novo". **Vazio** (`total` 0): "Ainda não há dados para analisar" / "Os gráficos aparecem depois que as primeiras vagas forem coletadas." sem cards nem gráficos.

### 4.4 Do dado do backend para frase em português

Nunca mostrar o `detail` cru, o nome do critério em inglês, "techs", "n/d" ou "perfil:". Parsear com expressões regulares e, se não casar, usar a frase de fallback.

**stack:** `^(\d+)/(\d+) techs(?:: (.+))?$`. `n` = acertos, `N` = total, lista = split por ", ". Faltam = `profile.stack` menos os encontrados (sem diferenciar caixa). Tecnologias aparecem com a grafia oficial (mapa em `src/lib/format.ts`, ex.: "typescript" vira "TypeScript"; termo fora do mapa aparece como veio) e palavras-chave aparecem como foram salvas (minúsculas).
- n = 0: "Nenhuma das N tecnologias do seu perfil aparece na vaga."
- 0 < n < N: "A vaga cita n das N tecnologias do seu perfil: a, b." e subfrase "Não aparecem: c, d."
- n = N: "A vaga cita todas as N tecnologias do seu perfil: a, b, c." (N = 1: "A vaga cita a tecnologia do seu perfil: a.")
- **Saturação (issue #102, mockup `web/design/mockup-stack-saturada.html`):** a nota de Tecnologias é `min(1, acertos / min(N, 5))` (backend, issue #93; o 5 é `STACK_SATURATION` em `src/lib/constants.ts`, espelho do backend). Com N > 5 e `|score − min(1, n/5)| < 0,005` (vaga antiga, de antes da saturação, não bate e mantém o texto acima), a frase não muda e entra uma linha de saturação antes da subfrase: 0 < n < 5, "Para a nota cheia bastam 5 das suas tecnologias. Esta vaga cita 3 de 5, então vale 60%." (percentual é `round(score*100)`) e depois "Não aparecem: ..."; 5 ≤ n < N, só "Para a nota cheia bastam 5 das suas tecnologias.", sem "Não aparecem" (não muda a nota). n = 0 e n = N ficam como acima. Palavras-chave não saturam.
- Fallback: "A vaga atende X% deste critério." com X = `round(score*100)`.

**keywords:** `^(\d+)/(\d+) keywords(?:: (.+))?$`. Mesmas três frases, trocando "tecnologias" por "palavras-chave" e "A vaga cita" por "A vaga menciona" ("Nenhuma das 3 palavras-chave do seu perfil aparece na vaga.", "A vaga menciona 2 das 3 palavras-chave do seu perfil: backend, api." "Não aparecem: microservices."). As palavras-chave aparecem como foram salvas (sem o mapa de grafia das tecnologias).

**seniority:** `^perfil: (junior|mid|senior); vaga: (junior|mid|senior|n/d)( \(nível vizinho, vale metade\))?$`. Nomes: junior "Júnior", mid "Pleno", senior "Sênior".
- Iguais: "A vaga é para Sênior, o nível que você procura."
- Diferentes: "A vaga é para Pleno; você busca Sênior."
- Diferentes e vizinhos (sufixo "nível vizinho, vale metade", issue #85): mesma frase de "Diferentes" e subfrase "É um nível vizinho, então vale metade deste critério."
- Vaga n/d: "A vaga não informa o nível, então vale metade deste critério." (usar "metade" quando `score` for 0,5; senão "vale X% deste critério").
- Fallback: como em stack.

**remote:** `^perfil: (remoto|presencial); vaga: (remoto|presencial/n-d)$`.
- Perfil remoto, vaga remoto: "A vaga é remota, como você prefere."
- Perfil remoto, vaga presencial/n-d: "A vaga não diz que é remota."
- Perfil presencial, vaga presencial/n-d: "A vaga não indica trabalho remoto, como você prefere."
- Perfil presencial, vaga remoto: "A vaga é remota; você prefere presencial."
- Fallback: como em stack.

Sem `profile` carregado (para calcular "Faltam"): omitir a subfrase.

## 5. Textos

- Tom direto e humano, português do Brasil, segunda pessoa ("você"), frases curtas, sem jargão de sistema. Verbo no começo dos botões ("Salvar alterações", "Ver vaga", "Tentar de novo", "Limpar filtros").
- Número sempre com contexto: nunca "42" sozinho; sempre "42 vagas", "nota 80 ou mais", "92 de 100", "32 de 40 pontos".
- Título de gráfico e de tabela é frase com a conclusão, calculada dos dados (4.3).
- Explicação da nota em português, pelas regras de 4.4. Palavras da nota: Ótima, Boa, Fraca, Em análise.
- Erro e vazio: uma frase do que aconteceu e uma do que fazer.
- **Proibidos em qualquer texto de interface:** travessão (U+2014), meia-risca (U+2013), emoji, setas decorativas (as únicas setas permitidas são o ícone de voltar e o de link externo, ambos SVG de traço e com função). Use ponto, vírgula, dois-pontos ou "a" ("de 60 a 79").
- **Termos a evitar:** o termo sempre entre aspas curvas (“php”, U+201C e U+201D, nunca aspas retas) e como foi salvo. Proibidas em qualquer texto de interface as palavras "fator" e "multiplicador" (a explicação é "a nota cai pela metade" e "cai 20%"). Vaga penalizada nunca é chamada de "ruim" ou "descartada": o texto diz o que a vaga cita e quanto a nota caiu.
- Dados vindos da API (título, empresa, local) aparecem como chegam, mesmo em inglês. Todo texto escrito pela interface é em português.

## 6. Restrições de dados

`Job` expõe apenas `id`, `title`, `company`, `url`, `location`, `score`, `scoreBreakdown`, `firstSeenAt`, `notifiedAt`.
- Sem fonte e sem lista de tecnologias na vaga. As tecnologias vêm do item `stack` do `scoreBreakdown` (4.4).
- Sem senioridade, remoto ou palavras detectadas além do que o `detail` informa.
- `score` e `scoreBreakdown` nulos significam "em análise" (o pipeline ainda não pontuou). Salvar o perfil re-pontua todas as vagas, inclusive essas, quando algum campo de nota mudou (só a lista de empresas não recalcula); depois do PUT elas passam a ter nota.
- `scoreBreakdown` tem de 0 a 4 itens de critério: `stack` some com perfil sem tecnologias, `keywords` com perfil sem palavras-chave, `seniority` com senioridade "Qualquer", `remote` com "Remoto ou presencial" (`remote: null`). Pode haver ainda um item `criterion: 'avoid'` com `base` e `hits: [{ term, where, points }]` (3.3), que tem `weight: 0` e `contribution: 0`, não é critério e não entra na contagem de 0 a 4 nem nas somas de peso. O mesmo vale para o item `criterion: 'title'` (`before`, `terms`, `factor`; 3.3), que vem depois do `avoid`; vagas antigas não o têm.
- `matching.titleFactor` (padrão 0,7) é campo novo do perfil; o PUT o devolve sem mudar, como o resto de `matching`, e a UI só o lê para a frase da ajuda do Perfil.
- "Nova" = `firstSeenAt` há menos de 24h (relógio do navegador).
- `/stats` entrega `total`, `notified`, `byScoreBucket`, `bySource` (só contagem, por slug), `byDay` (esparso, datas UTC). Nada de nota média nem de nota por fonte.
- Filtro de fonte usa `source` (slug); a lista de fontes vem de `bySource`. `GET /sources` existe, mas exigiria mudar `src/api.ts`; não é usado.
- `PUT /profile` devolve `{ profile, rescored }`; termos voltam normalizados (trim e minúsculas), inclusive os de `avoid`. O PUT leva `avoid` e `greenhouseCompanies` junto com o resto do perfil, e o rascunho só difere do salvo (barra de salvar) se `avoid` e a lista de empresas também diferirem.
- `greenhouseCompanies: { name, boardToken }[]`: `name` com trim e não vazio; `boardToken` com trim, minúsculas e `^[a-z0-9][a-z0-9_-]*$`; token repetido é recusado (400). Padrão de 10 empresas (a lista está em `src/lib/constants.ts`, usada por "Restaurar lista padrão"). Lista vazia é válida. Mudar só a lista não recalcula notas (`rescored: 0`). `GET /sources/greenhouse/boards` devolve `[{ boardToken, status: 'ok' | 'not_found' | 'error', jobCount: number | null, checkedAt }]` ordenado por `boardToken` (resultado da última coleta de cada empresa; pode ter tokens que já saíram do perfil, que a UI ignora). Empresa fora da resposta, ou que só está no rascunho, é tratada como pendente.

## 7. Proibições (o reviewer pode grepar)

- Fonte Inter. Qualquer fonte que não seja IBM Plex Sans (e `system-ui` como fallback).
- Gradientes (`linear-gradient`, `radial-gradient`, `conic-gradient`).
- `backdrop-filter` e `filter: blur`.
- `box-shadow` e `drop-shadow`, exceto a folha de filtros mobile (3.2 de Forma e espaço) e nenhum outro lugar.
- Índigo e violeta (qualquer cor com matiz entre 240 e 290 graus).
- `recharts` e qualquer biblioteca de gráfico.
- Kit de UI (MUI, Chakra, Radix, shadcn, Ant, Mantine) e Tailwind.
- Travessão (U+2014) e meia-risca (U+2013) em strings de interface.
- Emoji.
- Texto de backend em inglês na interface: `detail` cru, "techs", "keywords", "perfil:", "n/d", mensagens de erro da API, slug de fonte.
- Hex fora de `src/styles/tokens.css`. Única exceção: `public/favicon.svg`, que é um arquivo estático e não lê variáveis CSS.
- `line-clamp` e `text-overflow: ellipsis` em título de vaga.
- Nota sem a palavra correspondente.
- Campo ou card "Nota média".
- As palavras "fator" e "multiplicador" e aspas retas em torno de termo a evitar em qualquer texto de interface.

## 8. Acessibilidade mínima

- `lang="pt-BR"` no `html`; um `h1` por tela; seções com `aria-label` ou título.
- Contraste de texto >= 4,5:1 (os pares dos tokens acima já cumprem); componentes e bordas de campo >= 3:1.
- Foco visível em tudo que é interativo (2px `--green`, offset 2). Ordem de tab segue a ordem visual. Sem armadilha de foco, exceto a folha de filtros e o detalhe em tela cheia, que devolvem o foco ao fechar (Esc fecha).
- Áreas de toque: botões, rádios, abas e linhas >= 44px abaixo de 1024 (>= 40px no desktop); "x" dos chips e sliders >= 40px de área clicável (3.4 e 3.6).
- Rótulos programáticos em todo campo (`<label for>` ou `aria-labelledby`); `aria-describedby` nos sliders; grupos de rádio com `role="radiogroup"` e nome.
- Mensagens dinâmicas: `role="status"` (salvo, carregando) e `role="alert"` (erro).
- Gráficos com `role="img"` e `aria-label` descritivo; valores escritos na tela.
- Nota nunca só por cor: sempre número e palavra.
- Zoom de 200% sem rolagem horizontal; viewport sem `user-scalable=no`.
- `prefers-reduced-motion: reduce` desliga transições e o pulso.

## 9. Como verificar

Viewports: 360, 390, 1024, 1280, 1440. Dados: a fixture (`npm run shots`).
- A 360px, `fx-003` (92 caracteres) e `fx-041` (88 caracteres) aparecem inteiros (elemento com `scrollHeight == clientHeight`, sem reticências); o selo está na linha de topo; os chips estão numa linha só com "+N" junto.
- A 1024px a lista tem pelo menos 480px de largura e o detalhe abre em tela cheia; a 1280px aparecem 3 colunas.
- Linha de vaga: sem fonte, com selo "Nova" separado do tempo ("há poucos minutos" para a vaga mais nova da fixture), sem repetição na meta.
- Detalhe: 4 critérios com frase em português; nenhuma palavra em inglês vinda do `detail`. "Vai bem em" e "Vai mal em" com no máximo 2 critérios. Vaga com termo a evitar: cláusula "Cita ..." primeiro, subtotal "Pontos dos critérios", um bloco por termo ("menos N pontos", sem barra) e "Nota final" igual ao selo; vaga sem termo: sem subtotal. Com a fixture do mockup (perfil evitando "php", "sap" e "estágio"): "Ventura Labs" 79 para 40 (título), "Quartz Labs" 87 para 70 (só descrição), "Orbita Soft" 79 para 32 (php no título, sap na descrição), "Cobalt Harbor" 39 para 20 (estágio no título; o filtro de título ainda leva a 14), e sem corte "Brisa Digital" (descrição com "estagiários", que não casa "estágio") e "Lumenwave" (descrição com "ASAP", que não casa "sap").
- Detalhe, saturação de Tecnologias (issue #102; o perfil da fixture tem 12 tecnologias; shots `vagas-detalhe-stack-3-de-12` e `vagas-detalhe-stack-7-de-12`): em "Full Stack Pleno" (cita 3 de 12) a barra de Tecnologias está em 60%, com "Para a nota cheia bastam 5 das suas tecnologias. Esta vaga cita 3 de 5, então vale 60%." antes de "Não aparecem: ..."; em "Staff Software Engineer" (cita 7 de 12, 5 ou mais) aparece só "Para a nota cheia bastam 5 das suas tecnologias.", sem "Não aparecem". A linha de saturação é 13px na cor `--text`.
- Linha de vaga com acerto: meta termina com ` · cita “php”` nas duas variantes (larga e estreita).
- Perfil: "Termos a evitar" é o card 3, logo depois de Palavras-chave, com a ajuda de 4.2; evitar "docker" quando ele está em Tecnologias, e usar "php" quando ele está em Termos a evitar, mostra a mensagem de conflito, mantém o texto digitado e não cria chip; no remoto a terceira opção é "Remoto ou presencial", nunca "Tanto faz" nem "Qualquer"; "Qualquer" na senioridade; sliders de 0 a 10; "x" e polegar com área >= 40px.
- Perfil, grafia (issues #109 e #117; shots `perfil-grafia`, `perfil-grafia-dois`, `perfil-grafia-trocado`, `perfil-grafia-evitar`, `perfil-grafia-palavras`, `perfil-grafia-palavras-trocado` e `perfil-grafia-palavras-evitar`): o chip mostra "nodejs" como digitado, com o aviso e o botão de troca; depois da troca, "node" fica na mesma posição, o foco está no campo e a barra de salvar aparece; com "node" em Termos a evitar não há botão. O mesmo vale em Palavras-chave. Com texto ainda não confirmado em outro campo de tags, "Trocar por" faz a troca e o texto também vira chip (ou mostra o conflito, se ele passar a repetir um termo). O `npm run shots` confere isso no 1440 e no 390 e sai com erro se quebrar.
- Perfil, Empresas no Greenhouse: última seção; padrão mostra "10 empresas na lista" com "Restaurar lista padrão" desabilitado; adicionar mostra a linha com fundo `--green-tint` e "Adicionada, ainda não salva", o aviso "Falta salvar para valer na próxima coleta." e a barra de salvar; remover todas mostra "Nenhuma empresa na lista" com botão primário; erros de nome vazio, endereço colado (“o token é “vtex””) e token repetido aparecem sob o campo certo; token com maiúscula mostra o aviso de minúsculas; salvar só a lista mostra "Salvo. A próxima coleta já usa a nova lista."; nenhuma tela mostra código HTTP; "Remover" com alvo >= 44px no mobile.
- Análise: 4 cards (sem nota média), tabela com Fonte, Vagas, % do total; 14 barras de dia com zeros preenchidos.
- Estados vazio, erro, carregando e lento (modos `empty`, `error`, `slow` da fixture) nas três telas.
- `grep` da lista de proibições (seção 7) sem ocorrências em `src/`.
