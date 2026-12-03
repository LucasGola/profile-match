# Profile Match: painel web

Painel do Profile Match: lista das vagas com a nota e o motivo de cada uma, edição do perfil de pontuação e números da coleta. Consome a API Fastify da raiz do repositório.

Stack: React 19, Vite, TypeScript e CSS Modules. Sem lib de UI e sem lib de gráfico: os gráficos são HTML/CSS feitos à mão.

O visual segue `DESIGN.md` (ferramenta de abas com lista e painel de detalhe, IBM Plex Sans, um único verde) e o mockup aprovado em `design/mockup-aprovado.html`. Qualquer mudança visual passa pelo agente `visual-reviewer` (ver `../CLAUDE.md`).

## Rodar

Com a API real (ver README da raiz), em `web/`:

```bash
npm install
npm run dev
```

A URL da API vem de `VITE_API_URL` (padrão `http://localhost:3000`).

Sem banco nem Redis, com a API de fixtures:

```bash
# terminal 1
npm run fixtures            # sobe em http://localhost:3999

# terminal 2 (Git Bash)
VITE_API_URL=http://localhost:3999 npm run dev
```

No PowerShell, o terminal 2 fica `$env:VITE_API_URL='http://localhost:3999'; npm run dev`.

`FIXTURE_MODE=empty|error|slow` simula lista vazia, erro 500 e resposta lenta.

## Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` | Vite em modo desenvolvimento |
| `npm run build` | Checagem de tipos e build de produção |
| `npm run lint` | oxlint |
| `npm run fixtures` | API falsa com dados determinísticos (`scripts/fixture-api.mjs`) |
| `npm run shots` | Sobe fixtures e Vite em processo e salva screenshots de todas as telas e estados em `.screens/` (desktop 1440, tablet 1100, mobile 390 e 360) e imprime uma auditoria de DOM |
