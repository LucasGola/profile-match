// Captura screenshots do frontend contra a fixture API, sem backend real.
//
//   npm run shots           -> web/.screens/<tela>-<estado>-<desktop|tablet|mobile>.png
//
// Sobe em processo: fixture API (porta 3999) e Vite (porta 5199). Usa playwright (chromium headless).
// A fixture e reiniciada a cada viewport: salvar o perfil (PUT) re-pontua as vagas e muda o estado,
// entao o passo "salvo" roda por ultimo em cada viewport.
// Alem das imagens, imprime uma auditoria de DOM (overflow horizontal, texto proibido, alvos de toque).
// A auditoria e informativa. As "falhas" (troca de grafia com texto pendente) fazem o comando sair com 1.

import { mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { startFixtureApi } from './fixture-api.mjs';

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(WEB_ROOT, '.screens');
const API_PORT = 3999;
const APP_PORT = 5199;
const APP_URL = `http://localhost:${String(APP_PORT)}/`;
const API_URL = `http://localhost:${String(API_PORT)}`;
const TOTAL_TIMEOUT_MS = 12 * 60 * 1000;
const ACTION_TIMEOUT_MS = 15000;

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, kind: 'wide' },
  // 1280 e onde a coluna da lista e mais estreita (~346px): so as telas de Vagas (light: sem Perfil e Analise)
  { name: 'laptop', width: 1280, height: 800, kind: 'wide', light: true },
  { name: 'tablet', width: 1100, height: 800, kind: 'tablet' },
  { name: 'mobile', width: 390, height: 844, kind: 'mobile' },
  { name: 'estreito', width: 360, height: 780, kind: 'narrow' },
];

const files = [];
const warnings = [];
const failures = [];
const consoleIssues = [];
const audit = [];
const apiRequests = { count: 0 };

const fail = (msg) => {
  failures.push(msg);
  console.error(`[falha] ${msg}`);
};

const warn = (msg) => {
  warnings.push(msg);
  console.warn(`[aviso] ${msg}`);
};

/** Roda `fn`, transformando qualquer erro em aviso (nao derruba a execucao). */
async function soft(label, fn) {
  try {
    return await fn();
  } catch (err) {
    warn(`${label}: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
    return undefined;
  }
}

async function settle(page, { idle = true } = {}) {
  if (idle) await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  await page.evaluate(() => document.fonts.ready);
}

// animations: 'disabled' congela o pulse do skeleton (infinito) e leva transicoes ao estado final,
// senao a captura pega um quadro aleatorio (opacidade diferente a cada execucao).
// O caret ja e escondido por padrao; o foco dos estados de conflito continua (so o anel, sem caret piscando).
const SHOT_OPTS = { animations: 'disabled' };

/** Pagina inteira. Elementos fixos (barra de salvar) ficam certos porque o viewport vira a altura do documento. */
async function shot(page, name, viewport, { overlay = false } = {}) {
  const file = path.join(OUT_DIR, `${name}-${viewport.name}.png`);
  if (overlay) {
    await page.screenshot({ path: file, ...SHOT_OPTS });
  } else {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    const capped = Math.min(Math.max(height, viewport.height), 4000);
    await page.setViewportSize({ width: viewport.width, height: capped });
    await page.waitForTimeout(150);
    await page.screenshot({ path: file, ...SHOT_OPTS });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
  }
  files.push(file);
  console.log(`  ok  ${path.basename(file)}`);
}

/** So a secao "Empresas no Greenhouse", com o viewport do tamanho da pagina (a barra de salvar fica abaixo da secao, nao por cima). */
async function shotCompanies(page, name, viewport) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: viewport.width, height: Math.min(Math.max(height, viewport.height), 4000) });
  await page.waitForTimeout(150);
  const file = path.join(OUT_DIR, `${name}-${viewport.name}.png`);
  await page.getByRole('region', { name: 'Empresas no Greenhouse' }).screenshot({ path: file, ...SHOT_OPTS });
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  files.push(file);
  console.log(`  ok  ${path.basename(file)}`);
}

/** Captura com o viewport mais alto (o detalhe em tela cheia rola por dentro, entao o viewport normal o corta). */
async function shotTall(page, name, viewport, height) {
  await page.setViewportSize({ width: viewport.width, height });
  await page.waitForTimeout(250);
  await shot(page, name, viewport, { overlay: true });
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.waitForTimeout(150);
}

const nav = (page) => page.getByRole('navigation', { name: 'Seções' });

async function openTab(page, name) {
  await nav(page).getByRole('button', { name }).click();
  await settle(page);
}

/** Abre o app em Vagas e espera a lista (ou o estado que a substitui) aparecer. */
async function loadApp(page, { idle = true } = {}) {
  await page.goto(APP_URL, { waitUntil: idle ? 'networkidle' : 'load' });
  if (idle) await settle(page);
}

/** Recarrega o app e volta ao Perfil limpo: o estado de conflito (texto digitado e mensagem) nao vaza para a captura seguinte. */
async function freshPerfil(page) {
  await loadApp(page);
  await openTab(page, 'Perfil');
  await page.getByText('Tecnologias que você usa').waitFor();
  await settle(page, { idle: false });
  const leaked = await page.locator('[role="alert"], [aria-invalid="true"]').count();
  if (leaked > 0) warn('freshPerfil: ainda ha mensagem de conflito na tela');
}

/** Marca "Remoto ou presencial" (remote: null). A barra de salvar (fixa) cobre o rodape: centraliza antes. */
async function checkRadio(page, name) {
  const radio = page.getByRole('radio', { name, exact: true });
  await radio.evaluate((el) => {
    el.scrollIntoView({ block: 'center' });
  });
  await radio.check({ force: true });
}

async function chooseRemoteOrOnsite(page) {
  await checkRadio(page, 'Remoto ou presencial');
  await page.getByText('Aceitando remoto e presencial, este critério não entra na nota.').waitFor();
}

/** Baixa a nota minima para 0 (com todos os criterios desligados, toda vaga tem nota 0 e o filtro padrao esconde todas). */
async function showAllScores(page, viewport) {
  const isMobile = viewport.kind === 'mobile' || viewport.kind === 'narrow';
  if (isMobile) {
    await page.getByRole('button', { name: /^Filtros/ }).click();
    await page.waitForTimeout(450);
  }
  await page.getByRole('slider', { name: 'Nota mínima' }).focus();
  const response = page.waitForResponse((r) => r.url().includes('/jobs?') && !r.url().includes('minScore'));
  await page.keyboard.press('Home');
  await response;
  if (isMobile) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  await settle(page, { idle: false });
}

/** Abre o detalhe da primeira vaga (no desktop o painel ja vem aberto) e captura. */
async function shotFirstJobDetail(page, name, viewport) {
  await firstRow(page).waitFor();
  if (viewport.kind === 'wide') {
    await settle(page, { idle: false });
    await shot(page, name, viewport, { overlay: true });
    return;
  }
  await firstRow(page).click();
  await page.getByRole('button', { name: 'Voltar para a lista' }).waitFor();
  await settle(page, { idle: false });
  await shot(page, name, viewport, { overlay: true });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
}

const firstRow = (page) => page.locator('main ul button[type="button"]').first();

/** Auditoria rapida do DOM atual. */
async function auditPage(page, label, viewport) {
  const result = await page.evaluate((isMobile) => {
    const issues = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > window.innerWidth + 1) {
      issues.push(`rolagem horizontal (${String(doc.scrollWidth)} > ${String(window.innerWidth)})`);
    }
    const text = document.body.innerText;
    const dash = String.fromCharCode(0x2014);
    const half = String.fromCharCode(0x2013);
    const banned = [dash, half, ' techs', ' keywords', 'n/d', 'API respondeu', 'vaga: '];
    for (const bad of banned) {
      if (text.includes(bad)) issues.push(`texto proibido: "${bad}"`);
    }
    if (/perfil: (junior|mid|senior|remoto|presencial)/.test(text)) {
      issues.push('detail cru do backend na tela');
    }
    for (const el of document.querySelectorAll('[class*="chips"]')) {
      if (el.scrollWidth > el.clientWidth + 1) issues.push('linha de chips transborda');
    }
    if (isMobile) {
      const small = [];
      for (const el of document.querySelectorAll('button, a[href], select, input[type="range"]')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (getComputedStyle(el).visibility === 'hidden') continue;
        // area de clique efetiva do "x" do chip inclui o ::after
        const cls = el.className.toString();
        const after = getComputedStyle(el, '::after');
        let h = r.height;
        let w = r.width;
        if (after.content !== 'none' && after.position === 'absolute') {
          h += parseFloat(after.top) * -2 || 0;
          w += parseFloat(after.left) * -2 || 0;
        }
        if (h < 40 || w < 40) {
          small.push(`${el.tagName.toLowerCase()}.${cls.split(' ')[0]} ${String(Math.round(w))}x${String(Math.round(h))} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24)}"`);
        }
      }
      if (small.length) issues.push(`alvos de toque < 40px: ${small.join(' | ')}`);
    }
    return issues;
  }, viewport.kind === 'mobile' || viewport.kind === 'narrow');
  for (const issue of result) audit.push(`[${label}/${viewport.name}] ${issue}`);
}

/** Campos e lista da secao "Empresas no Greenhouse" do Perfil. */
const companiesForm = (p) => ({
  name: p.getByLabel('Nome da empresa'),
  token: p.getByLabel('Token do board'),
  add: p.getByRole('button', { name: 'Adicionar empresa' }),
  list: p.getByRole('list', { name: 'Empresas pesquisadas no Greenhouse' }),
});

// Troca de grafia com texto digitado e sem Enter em outro campo (issues #117 e #120): a troca acontece no
// mesmo lugar e o texto pendente vira chip, ou fica no campo com o conflito se passou a repetir um termo.
const STACK = 'Tecnologias que você usa';
const KEYWORDS = 'Palavras-chave';
const AVOID = 'Termos a evitar';
const PENDING_SWAPS = [
  { swapIn: KEYWORDS, pendingIn: STACK, text: 'pendente' },
  { swapIn: KEYWORDS, pendingIn: AVOID, text: 'pendente' },
  { swapIn: STACK, pendingIn: KEYWORDS, text: 'pendente' },
  { swapIn: KEYWORDS, pendingIn: AVOID, text: 'node', conflict: true },
];

async function auditPendingSwaps(page, viewport) {
  const region = (name) => page.getByRole('region', { name, exact: true });
  const input = (name) => page.getByRole('textbox', { name, exact: true });
  const chipsOf = (name) =>
    region(name)
      .getByRole('button', { name: /^Remover / })
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label').replace('Remover ', '')));

  for (const { swapIn, pendingIn, text, conflict = false } of PENDING_SWAPS) {
    const label = `[grafia-pendente/${viewport.name}] troca em ${swapIn}, "${text}" pendente em ${pendingIn}`;
    const expect = (what, got, wanted) => {
      if (JSON.stringify(got) !== JSON.stringify(wanted)) {
        fail(`${label}: ${what} = ${JSON.stringify(got)} (esperado ${JSON.stringify(wanted)})`);
      }
    };
    // try proprio: um botao que sumiu ou um timeout tambem reprovam, em vez de virar aviso.
    try {
      await freshPerfil(page);
      // O "Node.js" da fixture tambem tem aviso de grafia: sai, para o campo so ter o botao de "nodejs".
      if (swapIn === STACK) await page.getByRole('button', { name: 'Remover Node.js', exact: true }).click();
      // "payments" depois do errado: sem ele, "mesma posicao" e "no fim da lista" seriam iguais.
      for (const term of ['nodejs', 'payments']) {
        await input(swapIn).fill(term);
        await input(swapIn).press('Enter');
      }
      const swapBefore = await chipsOf(swapIn);
      const pendingBefore = await chipsOf(pendingIn);
      await input(pendingIn).fill(text);
      await region(swapIn).getByRole('button', { name: 'Trocar por “node”' }).click();
      // Sem esperar o aviso sumir: na regressao ele fica, e a comparacao abaixo diz o que deu errado.
      await settle(page, { idle: false });
      expect(
        'campo da troca',
        await chipsOf(swapIn),
        swapBefore.map((chip) => (chip === 'nodejs' ? 'node' : chip)),
      );
      expect('campo do texto pendente', await chipsOf(pendingIn), conflict ? pendingBefore : [...pendingBefore, text]);
      expect('texto que sobrou no campo', await input(pendingIn).inputValue(), conflict ? text : '');
      expect('mensagens de conflito', await region(pendingIn).getByRole('alert').count(), conflict ? 1 : 0);
    } catch (err) {
      fail(`${label}: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
    }
  }
}

async function runViewport(browser, viewport) {
  console.log(`\n== ${viewport.name} (${String(viewport.width)}x${String(viewport.height)})`);
  const fixture = await startFixtureApi({ port: API_PORT });
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(ACTION_TIMEOUT_MS);

  let stateLabel = 'init';
  const tag = () => `[${stateLabel}/${viewport.name}]`;
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      consoleIssues.push(`${tag()} console.${msg.type()}: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    consoleIssues.push(`${tag()} pageerror: ${err.message}`);
  });
  page.on('request', (req) => {
    if (req.url().startsWith(API_URL)) apiRequests.count += 1;
  });

  const step = async (label, mode, fn) => {
    stateLabel = label;
    fixture.setMode(mode);
    await soft(`${label} (${viewport.name})`, fn);
  };
  const capture = (label, fn) => soft(`${label} (${viewport.name})`, fn);

  const isWide = viewport.kind === 'wide';
  const isMobile = viewport.kind === 'mobile' || viewport.kind === 'narrow';
  // tablet (1100), estreito (360) e laptop (1280) cobrem so Vagas
  const withTabs = (viewport.kind === 'wide' || viewport.kind === 'mobile') && !viewport.light;

  try {
    await step('ok', 'ok', async () => {
      // Vagas: no desktop larga a melhor vaga ja vem aberta no detalhe.
      await capture('vagas', async () => {
        await loadApp(page);
        await firstRow(page).waitFor();
        await shot(page, isWide ? 'vagas-melhor-vaga' : 'vagas-lista', viewport);
        await auditPage(page, 'vagas', viewport);
        // Termos a evitar: a vaga de 70 (PHP so na descricao) mostra "cita" na meta da lista padrao (nota minima 60).
        const cita = await page.getByText(/^cita “php”$/).count();
        audit.push(`[info/${viewport.name}] linhas com "cita php" na lista padrao: ${String(cita)} (esperado 1)`);
        const listWidth = await firstRow(page).evaluate((el) => Math.round(el.getBoundingClientRect().width));
        audit.push(`[info/${viewport.name}] largura da linha de vaga: ${String(listWidth)}px`);
      });

      if (!isWide) {
        await capture('vagas-detalhe', async () => {
          await firstRow(page).click();
          await page.getByRole('button', { name: 'Voltar para a lista' }).waitFor();
          await settle(page, { idle: false });
          await shot(page, 'vagas-detalhe', viewport, { overlay: true });
          await auditPage(page, 'vagas-detalhe', viewport);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(150);
        });
      }

      if (isMobile) {
        await capture('vagas-filtros', async () => {
          await page.getByRole('button', { name: /^Filtros/ }).click();
          await page.waitForTimeout(450);
          await shot(page, 'vagas-filtros', viewport, { overlay: true });
          await auditPage(page, 'vagas-filtros', viewport);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(300);
        });
      }

      await capture('vagas-vazio', async () => {
        await loadApp(page);
        await firstRow(page).waitFor();
        if (isMobile) await page.getByRole('button', { name: /^Filtros/ }).click();
        await page.waitForTimeout(450);
        const slider = page.getByRole('slider', { name: 'Nota mínima' });
        await slider.focus();
        await page.keyboard.press('End');
        const response = page.waitForResponse((r) => r.url().includes('minScore=95') && r.url().includes('pageSize=100'));
        await page.keyboard.press('ArrowLeft');
        await response;
        if (isMobile) {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(400);
        }
        await page.getByText('Nenhuma vaga com nota 95 ou mais').waitFor();
        await settle(page);
        await shot(page, 'vagas-vazio', viewport);
        await auditPage(page, 'vagas-vazio', viewport);
      });

      // Nota minima 0: entram as vagas ainda em analise (ultimas da lista). Antes de qualquer PUT,
      // porque salvar o perfil pontua essas vagas e o estado some.
      await capture('vagas-em-analise', async () => {
        await loadApp(page);
        await firstRow(page).waitFor();
        if (isMobile) {
          await page.getByRole('button', { name: /^Filtros/ }).click();
          await page.waitForTimeout(450);
        }
        await page.getByRole('slider', { name: 'Nota mínima' }).focus();
        const response = page.waitForResponse(
          (r) => r.url().includes('/jobs?') && !r.url().includes('minScore') && r.url().includes('pageSize=100'),
        );
        await page.keyboard.press('Home');
        await response;
        if (isMobile) {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(400);
        }
        await page.getByRole('heading', { name: '53 vagas' }).waitFor();
        await settle(page, { idle: false });
        const rows = page.locator('main ul > li > button');
        const last = rows.last();
        await last.scrollIntoViewIfNeeded();
        if (isWide) await last.click();
        await page.waitForTimeout(200);
        await shot(page, 'vagas-em-analise', viewport, { overlay: true });
        await auditPage(page, 'vagas-em-analise', viewport);
        if (!isWide) {
          await last.click();
          await page.getByRole('button', { name: 'Voltar para a lista' }).waitFor();
          await settle(page, { idle: false });
          await shot(page, 'vagas-em-analise-detalhe', viewport, { overlay: true });
          await page.keyboard.press('Escape');
          await page.waitForTimeout(150);
        }
      });

      if (viewport.kind === 'narrow') {
        // 360: so a Perfil com "Remoto ou presencial" (o rotulo mais longo do segmented)
        await capture('perfil-remoto-ou-presencial', async () => {
          await loadApp(page);
          await openTab(page, 'Perfil');
          await page.getByText('Tecnologias que você usa').waitFor();
          await chooseRemoteOrOnsite(page);
          await settle(page, { idle: false });
          await shot(page, 'perfil-remoto-ou-presencial', viewport);
          await auditPage(page, 'perfil-remoto-ou-presencial', viewport);
        });
      }

      if (withTabs) {
        // Detalhe com dois acertos (Orbita Soft: PHP no titulo, SAP na descricao, 79 -> 40 -> 32). Nota minima 0 para a vaga entrar na lista.
        await capture('vagas-detalhe-termos', async () => {
          await loadApp(page);
          await firstRow(page).waitFor();
          await showAllScores(page, viewport);
          const row = page.locator('main ul button[type="button"]', { hasText: 'Orbita Soft' }).filter({ hasText: 'cita' });
          await row.scrollIntoViewIfNeeded();
          await row.click();
          if (!isWide) await page.getByRole('button', { name: 'Voltar para a lista' }).waitFor();
          await page.getByText('Pontos dos critérios').first().waitFor();
          await settle(page, { idle: false });
          // desktop: o painel e sticky, entao a vaga escolhida fica ao lado do viewport alto; mobile: tela cheia
          await shotTall(page, 'vagas-detalhe-termos', viewport, isWide ? 1250 : 1700);
          await auditPage(page, 'vagas-detalhe-termos', viewport);
          if (!isWide) {
            await page.keyboard.press('Escape');
            await page.waitForTimeout(150);
          }
        });
      }

      if (withTabs) {
        // Stack saturada em 5 (issue 102). O perfil da fixture tem 12 tecnologias. A melhor vaga (5 de 12) ja aparece
        // em vagas-melhor-vaga / vagas-detalhe; aqui os outros dois casos, os dois na lista padrao (nota minima 60).
        //  - Mare Alta (Desenvolvedor Full Stack Pleno): cita 3 de 12, vale 60%, com a linha de saturacao e a lista de faltantes.
        //  - Quartzly (Staff Software Engineer): cita 7 de 12, nota cheia, so a linha de saturacao.
        const stackCases = [
          ['vagas-detalhe-stack-3-de-12', 'Full Stack Pleno', 'Esta vaga cita 3 de 5, então vale 60%.'],
          ['vagas-detalhe-stack-7-de-12', 'Staff Software Engineer', 'Para a nota cheia bastam 5 das suas tecnologias.'],
        ];
        for (const [name, hasText, marker] of stackCases) {
          await capture(name, async () => {
            await loadApp(page);
            await firstRow(page).waitFor();
            const row = page.locator('main ul button[type="button"]', { hasText });
            await row.scrollIntoViewIfNeeded();
            await row.click();
            if (!isWide) await page.getByRole('button', { name: 'Voltar para a lista' }).waitFor();
            await page.getByText(marker).first().waitFor();
            await settle(page, { idle: false });
            await shotTall(page, name, viewport, isWide ? 1250 : 1700);
            await auditPage(page, name, viewport);
            if (!isWide) {
              await page.keyboard.press('Escape');
              await page.waitForTimeout(150);
            }
          });
        }
      }

      if (withTabs || viewport.light) {
        // Varios locais (issue 91). A lista padrao (nota minima 60) ja mostra as duas vagas.
        //  - Meridian Cloud: 15 locais, a linha diz "Mexico ou Colombia e mais 13 locais" e o detalhe traz "Locais" com a lista completa.
        //  - Granite Peak Labs (Developer Platform): 2 locais, a linha diz "Brazil ou Portugal" e o "Locais" do detalhe tem 2 entradas.
        const localCases = [
          ['vagas-varios-locais', 'Meridian Cloud'],
          ['vagas-2-locais', 'Developer Platform'],
        ];
        for (const [name, hasText] of localCases) {
          await capture(name, async () => {
            await loadApp(page);
            await firstRow(page).waitFor();
            const row = page.locator('main ul button[type="button"]', { hasText });
            await row.scrollIntoViewIfNeeded();
            await row.click();
            if (!isWide) await page.getByRole('button', { name: 'Voltar para a lista' }).waitFor();
            await page.getByText('Vale para qualquer um destes locais.').waitFor();
            await settle(page, { idle: false });
            await shotTall(page, name, viewport, isWide ? 1250 : 1700);
            await auditPage(page, name, viewport);
            if (!isWide) {
              await page.keyboard.press('Escape');
              await page.waitForTimeout(150);
            }
          });
        }
      }

      if (withTabs) {
        // Filtro de titulo: vaga que passa (1 termo), vaga cortada so pelo titulo e vaga cortada pelos dois
        // (termo a evitar na descricao + titulo sem termos do perfil).
        const titleCases = [
          ['vagas-detalhe-titulo-passa', 'Senior Backend Engineer, Payments', 'O título cita'],
          ['vagas-detalhe-titulo-corte', 'Customer Success Manager', 'Título sem termos do perfil'],
          ['vagas-detalhe-titulo-e-termo', 'Laravel Specialist', 'Título sem termos do perfil'],
        ];
        for (const [name, title, marker] of titleCases) {
          await capture(name, async () => {
            await loadApp(page);
            await firstRow(page).waitFor();
            await showAllScores(page, viewport);
            const row = page.locator('main ul button[type="button"]', { hasText: title });
            await row.scrollIntoViewIfNeeded();
            await row.click();
            if (!isWide) await page.getByRole('button', { name: 'Voltar para a lista' }).waitFor();
            await page.getByText(marker).first().waitFor();
            await settle(page, { idle: false });
            await shotTall(page, name, viewport, isWide ? 1250 : 1700);
            await auditPage(page, name, viewport);
            if (!isWide) {
              await page.keyboard.press('Escape');
              await page.waitForTimeout(150);
            }
          });
        }
      }

      if (!withTabs) return;

      await capture('perfil-limpo', async () => {
        await loadApp(page);
        await openTab(page, 'Perfil');
        await page.getByRole('heading', { name: 'Seu perfil' }).waitFor();
        await page.getByText('Tecnologias que você usa').waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-limpo', viewport);
        await auditPage(page, 'perfil-limpo', viewport);
      });

      // Grafia que as vagas não usam (issue 109). Sai o chip "Node.js" da fixture e entram "nodejs" e "nextjs":
      // os dois avisos, depois a troca de um deles. Nada é salvo.
      await capture('perfil-grafia', async () => {
        await freshPerfil(page);
        const input = page.getByRole('textbox', { name: 'Tecnologias que você usa' });
        await page.getByRole('button', { name: 'Remover Node.js', exact: true }).click();
        await input.fill('nodejs');
        await input.press('Enter');
        await page.getByRole('button', { name: 'Trocar por “node”' }).waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-grafia', viewport);
        await auditPage(page, 'perfil-grafia', viewport);
        await input.fill('nextjs');
        await input.press('Enter');
        await page.getByRole('button', { name: 'Trocar por “next.js”' }).waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-grafia-dois', viewport);
        await auditPage(page, 'perfil-grafia-dois', viewport);
        await page.getByRole('button', { name: 'Trocar por “node”' }).click();
        await page.getByText('não encontra “Node.js”').waitFor({ state: 'detached' });
        const chips = await page
          .getByRole('button', { name: /^Remover (node|nextjs|nodejs)$/ })
          .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
        const focused = await input.evaluate((el) => document.activeElement === el);
        audit.push(
          `[info/${viewport.name}] troca de grafia: chips = ${chips.join(', ')} (esperado Remover node, Remover nextjs); foco no campo = ${String(focused)}`,
        );
        await settle(page, { idle: false });
        await shot(page, 'perfil-grafia-trocado', viewport);
        await auditPage(page, 'perfil-grafia-trocado', viewport);
        // Termo certo já na lista: a troca só tira o errado.
        await input.fill('nodejs');
        await input.press('Enter');
        await page.getByRole('button', { name: 'Trocar por “node”' }).click();
        const nodes = await page.getByRole('button', { name: 'Remover node', exact: true }).count();
        const wrong = await page.getByRole('button', { name: 'Remover nodejs', exact: true }).count();
        audit.push(`[info/${viewport.name}] troca com "node" na lista: node = ${String(nodes)} (esperado 1), nodejs = ${String(wrong)} (esperado 0)`);
      });
      // Termo certo em "Termos a evitar": o aviso continua, sem botão.
      await capture('perfil-grafia-evitar', async () => {
        await freshPerfil(page);
        const avoid = page.getByRole('textbox', { name: 'Termos a evitar' });
        await avoid.fill('node');
        await avoid.press('Enter');
        await page.getByRole('button', { name: 'Remover Node.js', exact: true }).click();
        const input = page.getByRole('textbox', { name: 'Tecnologias que você usa' });
        await input.fill('nodejs');
        await input.press('Enter');
        await page.getByText('já está em Termos a evitar').waitFor();
        const buttons = await page.getByRole('button', { name: 'Trocar por “node”' }).count();
        audit.push(`[info/${viewport.name}] grafia com "node" a evitar: botoes de troca = ${String(buttons)} (esperado 0)`);
        await settle(page, { idle: false });
        await shot(page, 'perfil-grafia-evitar', viewport);
        await auditPage(page, 'perfil-grafia-evitar', viewport);
      });

      // O mesmo aviso em Palavras-chave (issue 117). "payments" depois dos errados prova a troca no mesmo lugar;
      // "nodejs" também em Tecnologias prova que um campo não mexe no outro. Nada é salvo.
      await capture('perfil-grafia-palavras', async () => {
        await freshPerfil(page);
        const stack = page.getByRole('textbox', { name: 'Tecnologias que você usa' });
        const input = page.getByRole('textbox', { name: 'Palavras-chave', exact: true });
        const stackSection = page.getByRole('region', { name: 'Tecnologias que você usa' });
        const section = page.getByRole('region', { name: 'Palavras-chave', exact: true });
        const chipsOf = (region) =>
          region
            .getByRole('button', { name: /^Remover / })
            .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label').replace('Remover ', '')));
        for (const term of ['nodejs', 'nextjs', 'payments']) {
          await input.fill(term);
          await input.press('Enter');
        }
        await section.getByRole('button', { name: 'Trocar por “next.js”' }).waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-grafia-palavras', viewport);
        await auditPage(page, 'perfil-grafia-palavras', viewport);
        await stack.fill('nodejs');
        await stack.press('Enter');
        const duplicated = await page.evaluate(() => {
          const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
          return ids.length - new Set(ids).size;
        });
        const stackBefore = await chipsOf(stackSection);
        await section.getByRole('button', { name: 'Trocar por “node”' }).click();
        await section.getByText('não encontra “Node.js”').waitFor({ state: 'detached' });
        const after = await chipsOf(section);
        const focused = await input.evaluate((el) => document.activeElement === el);
        const untouched = (await chipsOf(stackSection)).join() === stackBefore.join();
        audit.push(
          `[info/${viewport.name}] grafia em Palavras-chave: fim da lista = ${after.slice(-3).join(', ')} (esperado node, nextjs, payments); foco no campo = ${String(focused)}; Tecnologias intacta = ${String(untouched)}; ids repetidos = ${String(duplicated)} (esperado 0)`,
        );
        await settle(page, { idle: false });
        await shot(page, 'perfil-grafia-palavras-trocado', viewport);
        await auditPage(page, 'perfil-grafia-palavras-trocado', viewport);
        // Termo certo já na lista: a troca só tira o errado.
        await input.fill('nodejs');
        await input.press('Enter');
        await section.getByRole('button', { name: 'Trocar por “node”' }).click();
        const nodes = await section.getByRole('button', { name: 'Remover node', exact: true }).count();
        const wrong = await section.getByRole('button', { name: 'Remover nodejs', exact: true }).count();
        audit.push(`[info/${viewport.name}] troca em Palavras-chave com "node" na lista: node = ${String(nodes)} (esperado 1), nodejs = ${String(wrong)} (esperado 0)`);
      });
      await capture('perfil-grafia-palavras-evitar', async () => {
        await freshPerfil(page);
        const avoid = page.getByRole('textbox', { name: 'Termos a evitar' });
        await avoid.fill('node');
        await avoid.press('Enter');
        const input = page.getByRole('textbox', { name: 'Palavras-chave', exact: true });
        await input.fill('nodejs');
        await input.press('Enter');
        await page.getByText('já está em Termos a evitar').waitFor();
        const buttons = await page.getByRole('button', { name: 'Trocar por “node”' }).count();
        audit.push(`[info/${viewport.name}] grafia em Palavras-chave com "node" a evitar: botoes de troca = ${String(buttons)} (esperado 0)`);
        await settle(page, { idle: false });
        await shot(page, 'perfil-grafia-palavras-evitar', viewport);
        await auditPage(page, 'perfil-grafia-palavras-evitar', viewport);
      });

      await capture('grafia-pendente', () => auditPendingSwaps(page, viewport));

      // Empresas no Greenhouse (fim do Perfil). Cada estado parte de um Perfil recarregado.
      await capture('perfil-empresas-adicionada', async () => {
        await freshPerfil(page);
        const f = companiesForm(page);
        await f.name.fill('EBANX');
        await f.token.fill('ebanx');
        await f.add.click();
        await page.getByText('Falta salvar para valer na próxima coleta.').waitFor();
        await page.getByText('Você tem alterações não salvas.').waitFor();
        const focused = await f.name.evaluate((el) => document.activeElement === el);
        audit.push(`[info/${viewport.name}] empresa adicionada: foco volta ao nome = ${String(focused)}`);
        await settle(page, { idle: false });
        await shot(page, 'perfil-empresas-adicionada', viewport);
        await auditPage(page, 'perfil-empresas-adicionada', viewport);
      });
      await capture('perfil-empresas-maiuscula', async () => {
        await freshPerfil(page);
        const f = companiesForm(page);
        await f.name.fill('EBANX');
        await f.token.fill('EBANX');
        await page.getByText('Vamos salvar como “ebanx”').waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-empresas-maiuscula', viewport);
        await auditPage(page, 'perfil-empresas-maiuscula', viewport);
      });
      await capture('perfil-empresas-erro-url', async () => {
        await freshPerfil(page);
        const f = companiesForm(page);
        await f.token.fill('https://job-boards.greenhouse.io/vtex');
        await f.add.click();
        await page.getByText('Escreva o nome da empresa.').waitFor();
        await page.getByText('o token é “vtex”').waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-empresas-erro-url', viewport);
        await auditPage(page, 'perfil-empresas-erro-url', viewport);
      });
      await capture('perfil-empresas-erro-repetido', async () => {
        await freshPerfil(page);
        const f = companiesForm(page);
        await f.name.fill('Stone Brasil');
        await f.token.fill('Stone');
        await f.add.click();
        await page.getByText('“stone” já está na lista, como Stone.').waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-empresas-erro-repetido', viewport);
        await auditPage(page, 'perfil-empresas-erro-repetido', viewport);
      });
      await capture('perfil-empresas-vazia', async () => {
        await freshPerfil(page);
        const f = companiesForm(page);
        const remove = f.list.getByRole('button', { name: /^Remover / });
        while ((await remove.count()) > 0) await remove.first().click();
        await page.getByText('Nenhuma empresa na lista').waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-empresas-vazia', viewport);
        await auditPage(page, 'perfil-empresas-vazia', viewport);
      });

      // Resultado da ultima coleta por empresa (GET /sources/greenhouse/boards). A fixture serve a variante pedida
      // por setBoards e volta para 'ok' no fim; so a secao e capturada (perfil-empresas-status-*).
      const statusCases = [
        ['padrao', 'ok', /Última coleta, há poucos minutos: 5 com vagas, 1 sem vagas abertas e 4 sem página de vagas no Greenhouse\./],
        ['erro', 'erro', /Última coleta, há poucos minutos: 4 com vagas, 1 sem vagas abertas, 4 sem página de vagas no Greenhouse e 1 falhou\./],
        ['antiga', 'antiga', /Última coleta, há poucos minutos: 5 com vagas/],
        ['nunca', 'nunca', /O Greenhouse ainda não foi coletado\./],
        ['falha', 'falha', /Não foi possível carregar o resultado da última coleta\./],
      ];
      for (const [label, variant, marker] of statusCases) {
        await capture(`perfil-empresas-status-${label}`, async () => {
          fixture.setBoards(variant);
          try {
            await freshPerfil(page);
            await page.getByText(marker).waitFor();
            if (label === 'antiga') await page.getByText('· há 3 dias').waitFor();
            await settle(page, { idle: false });
            await shotCompanies(page, `perfil-empresas-status-${label}`, viewport);
            await auditPage(page, `perfil-empresas-status-${label}`, viewport);
          } finally {
            fixture.setBoards('ok');
          }
        });
      }
      // Carregando: a fixture so responde depois de 8s, entao a captura pega a lista sem status e a frase de carregando.
      await capture('perfil-empresas-status-carregando', async () => {
        fixture.setBoards('pendente');
        try {
          await loadApp(page);
          await nav(page).getByRole('button', { name: 'Perfil' }).click();
          await page.getByText('Tecnologias que você usa').waitFor();
          await page.getByText('Carregando o resultado da última coleta...').waitFor();
          await page.waitForTimeout(300);
          await shotCompanies(page, 'perfil-empresas-status-carregando', viewport);
          await auditPage(page, 'perfil-empresas-status-carregando', viewport);
          const editable = await companiesForm(page).list.getByRole('button', { name: /^Remover / }).count();
          audit.push(`[info/${viewport.name}] carregando o status: botoes Remover na lista = ${String(editable)} (esperado 10)`);
        } finally {
          fixture.setBoards('ok');
        }
      });
      // Empresa adicionada e ainda nao salva: sem resultado, "Entra na proxima coleta" (e a lista segue editavel).
      await capture('perfil-empresas-status-nova', async () => {
        await freshPerfil(page);
        await page.getByText(/Última coleta, há poucos minutos/).waitFor();
        const f = companiesForm(page);
        await f.name.fill('EBANX');
        await f.token.fill('ebanx');
        await f.add.click();
        await page.getByText('Adicionada, ainda não salva').waitFor();
        await page.getByText(/1 nova entra na próxima coleta\./).waitFor();
        await settle(page, { idle: false });
        await shotCompanies(page, 'perfil-empresas-status-nova', viewport);
        await auditPage(page, 'perfil-empresas-status-nova', viewport);
      });

      // Empresa digitada e nao adicionada (issue #77): o aviso so aparece com texto nos campos E a barra de salvar na tela.
      // Captura so o viewport, rolado ate o fim: formulario e barra de salvar ficam visiveis juntos.
      const typedHint = 'Você digitou uma empresa que ainda não foi adicionada, então ela não será salva. Clique em Adicionar empresa.';
      const barMessage = 'A empresa digitada ainda não foi adicionada';
      const shotTypedCompany = async (name, { change, fill, add = false, expectHint, expectBar, top = false }) => {
        await capture(name, async () => {
          await freshPerfil(page);
          const f = companiesForm(page);
          if (change) await checkRadio(page, 'Pleno');
          if (fill.name) await f.name.fill(fill.name);
          if (fill.token) await f.token.fill(fill.token);
          if (add) await f.add.click();
          if (expectBar) await page.getByText('Você tem alterações não salvas.').waitFor();
          await page.evaluate((toTop) => {
            window.scrollTo(0, toTop ? 0 : document.documentElement.scrollHeight);
          }, top);
          await settle(page, { idle: false });
          const barText = await page.locator('[class*="savebar"]').first().innerText().catch(() => '');
          const barHas = barText.includes(barMessage);
          audit.push(
            `[info/${viewport.name}] ${name}: barra cita a empresa digitada = ${String(barHas)} (esperado ${expectBar ? 'true' : 'false'})`,
          );
          const hints = await page.getByText(typedHint).count();
          const bars = await page.getByText('Você tem alterações não salvas.').count();
          audit.push(
            `[info/${viewport.name}] ${name}: aviso = ${String(hints)} (esperado ${expectHint ? '1' : '0'}), barra = ${String(bars)} (esperado ${expectBar ? '1' : '0'})`,
          );
          await shot(page, name, viewport, { overlay: true });
          await auditPage(page, name, viewport);
        });
      };
      await shotTypedCompany('emp-digitada-barra', {
        change: true,
        fill: { name: 'Stripe', token: 'stripe' },
        expectHint: true,
        expectBar: true,
      });
      await shotTypedCompany('emp-digitada-so-nome', {
        change: true,
        fill: { name: 'Stripe' },
        expectHint: true,
        expectBar: true,
      });
      await shotTypedCompany('emp-digitada-com-erro', {
        change: true,
        fill: { token: 'boards.greenhouse.io/stripe' },
        add: true,
        expectHint: false,
        expectBar: true,
      });
      // Barra de salvar vista de longe do formulario: rolado ate o topo, o aviso da barra tem que bastar.
      await shotTypedCompany('emp-digitada-topo', {
        change: true,
        fill: { name: 'Stripe', token: 'stripe' },
        expectHint: true,
        expectBar: true,
        top: true,
      });
      await shotTypedCompany('emp-digitada-sem-barra', {
        change: false,
        fill: { name: 'Stripe', token: 'stripe' },
        expectHint: false,
        expectBar: false,
      });

      // Termos a evitar: conflito nos dois sentidos (nada vira chip, o texto fica, a mensagem aparece).
      await capture('perfil-conflito', async () => {
        const input = page.getByRole('textbox', { name: 'Termos a evitar' });
        await input.fill('Docker');
        await input.press('Enter');
        const msg = page.getByRole('alert').filter({ hasText: 'já está em Tecnologias' });
        await msg.waitFor();
        const state = await input.evaluate((el) => ({
          invalid: el.getAttribute('aria-invalid'),
          described: el.getAttribute('aria-describedby'),
          value: el.value,
          focused: document.activeElement === el,
        }));
        audit.push(`[info/${viewport.name}] conflito: ${JSON.stringify(state)}`);
        await settle(page, { idle: false });
        await shot(page, 'perfil-conflito', viewport);
        await auditPage(page, 'perfil-conflito', viewport);
        await input.fill('');
      });
      await capture('perfil-conflito-inverso', async () => {
        await freshPerfil(page);
        const input = page.getByRole('textbox', { name: 'Tecnologias que você usa' });
        await input.fill('PHP');
        await input.press('Enter');
        await page.getByRole('alert').filter({ hasText: 'já está em Termos a evitar' }).waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-conflito-inverso', viewport);
        await auditPage(page, 'perfil-conflito-inverso', viewport);
        await input.fill('');
      });
      // Lista de termos vazia: a ajuda ganha a frase do estado vazio e a barra de salvar aparece.
      await capture('perfil-termos-vazio', async () => {
        await freshPerfil(page);
        for (const term of ['php', 'sap', 'estágio']) {
          await page.getByRole('button', { name: `Remover ${term}`, exact: true }).click();
        }
        await page.getByText('Sem termos, nenhuma vaga perde pontos por isso.').waitFor();
        await page.getByText('Você tem alterações não salvas.').waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-termos-vazio', viewport);
        await auditPage(page, 'perfil-termos-vazio', viewport);
        await page.getByRole('button', { name: 'Descartar' }).click();
        await page.getByText('Você tem alterações não salvas.').waitFor({ state: 'detached' });
      });

      await capture('perfil-alterado', async () => {
        await freshPerfil(page);
        // altera sem salvar: uma tecnologia nova e outra senioridade
        const input = page.getByRole('textbox', { name: 'Tecnologias que você usa' });
        await input.fill('Python');
        await input.press('Enter');
        await checkRadio(page, 'Pleno');
        await page.getByText('Você tem alterações não salvas.').waitFor();
        await settle(page, { idle: false });
        await shot(page, 'perfil-alterado', viewport);
        await auditPage(page, 'perfil-alterado', viewport);
      });

      await capture('perfil-remoto-ou-presencial', async () => {
        // aceita os dois tipos: remote vira null e o critério sai da nota
        await chooseRemoteOrOnsite(page);
        await settle(page, { idle: false });
        await shot(page, 'perfil-remoto-ou-presencial', viewport);
        await auditPage(page, 'perfil-remoto-ou-presencial', viewport);
      });

      await capture('analise', async () => {
        // o rascunho do perfil fica guardado ao trocar de aba
        await openTab(page, 'Análise');
        await page.getByText('Vagas coletadas').first().waitFor();
        await settle(page, { idle: false });
        await shot(page, 'analise', viewport);
        await auditPage(page, 'analise', viewport);
      });
    });

    if (withTabs) {
      await step('empty', 'empty', async () => {
        await capture('vagas-sem-coleta', async () => {
          await loadApp(page);
          await page.getByText('Ainda não há vagas coletadas').waitFor();
          await shot(page, 'vagas-sem-coleta', viewport);
          await auditPage(page, 'vagas-sem-coleta', viewport);
        });
        await capture('analise-vazia', async () => {
          await openTab(page, 'Análise');
          await page.getByText('Ainda não há dados para analisar').waitFor();
          await shot(page, 'analise-vazia', viewport);
          await auditPage(page, 'analise-vazia', viewport);
        });
      });

      await step('error', 'error', async () => {
        await capture('vagas-erro', async () => {
          await loadApp(page);
          await page.getByText('Não conseguimos carregar as vagas').waitFor();
          await shot(page, 'vagas-erro', viewport);
          await auditPage(page, 'vagas-erro', viewport);
        });
        await capture('perfil-erro', async () => {
          await openTab(page, 'Perfil');
          await page.getByText('Não conseguimos carregar o seu perfil').waitFor();
          await shot(page, 'perfil-erro', viewport);
          await auditPage(page, 'perfil-erro', viewport);
        });
        await capture('analise-erro', async () => {
          await openTab(page, 'Análise');
          await page.getByText('Não conseguimos carregar a análise').waitFor();
          await shot(page, 'analise-erro', viewport);
          await auditPage(page, 'analise-erro', viewport);
        });
      });

      await step('slow', 'slow', async () => {
        // a fixture responde so depois de 8s: captura aos ~3,5s, ja com a linha "demorando"
        await capture('vagas-carregando', async () => {
          await loadApp(page, { idle: false });
          await page.waitForTimeout(3500);
          await page.evaluate(() => document.fonts.ready);
          await shot(page, 'vagas-carregando', viewport);
          await auditPage(page, 'vagas-carregando', viewport);
        });
        await capture('perfil-carregando', async () => {
          await nav(page).getByRole('button', { name: 'Perfil' }).click();
          await page.waitForTimeout(800);
          await shot(page, 'perfil-carregando', viewport);
        });
        await capture('analise-carregando', async () => {
          await nav(page).getByRole('button', { name: 'Análise' }).click();
          await page.waitForTimeout(800);
          await shot(page, 'analise-carregando', viewport);
        });
      });

      // Por ultimo: o PUT re-pontua as vagas e muda o estado da fixture.
      await step('save', 'ok', async () => {
        await capture('perfil-salvo', async () => {
          await loadApp(page);
          await openTab(page, 'Perfil');
          await page.getByText('Tecnologias que você usa').waitFor();
          const input = page.getByRole('textbox', { name: 'Tecnologias que você usa' });
          await input.fill('Python');
          await input.press('Enter');
          await page.getByRole('button', { name: 'Salvar alterações' }).click();
          await page.getByText(/^Salvo\./).waitFor();
          await page.waitForTimeout(250);
          await shot(page, 'perfil-salvo', viewport);
          await auditPage(page, 'perfil-salvo', viewport);
        });
        await capture('vagas-apos-salvar', async () => {
          await openTab(page, 'Vagas');
          await page.waitForTimeout(500);
          await settle(page);
          await shot(page, 'vagas-apos-salvar', viewport);
        });

        // So a lista de empresas muda: a barra diz que a proxima coleta ja usa a lista (nada foi recalculado).
        await capture('perfil-empresas-salvo', async () => {
          await openTab(page, 'Perfil');
          await page.getByText('Tecnologias que você usa').waitFor();
          const f = companiesForm(page);
          await f.name.fill('EBANX');
          await f.token.fill('ebanx');
          await f.add.click();
          await page.getByRole('button', { name: 'Salvar alterações' }).click();
          await page.getByText('Salvo. A próxima coleta já usa a nova lista.').waitFor();
          await page.waitForTimeout(250);
          await shot(page, 'perfil-empresas-salvo', viewport);
          await auditPage(page, 'perfil-empresas-salvo', viewport);
          await page.getByText(/^Salvo\./).waitFor({ state: 'detached' });
          const stillThere = await f.list.getByText('EBANX', { exact: true }).count();
          audit.push(`[info/${viewport.name}] depois de salvar, EBANX segue na lista: ${String(stillThere)} (esperado 1)`);
          const marks = await page.getByText('Adicionada, ainda não salva').count();
          audit.push(`[info/${viewport.name}] marcas "ainda não salva" depois de salvar: ${String(marks)} (esperado 0)`);
        });

        // Salvar com empresa digitada e nao adicionada: a barra de sucesso diz que ela ficou de fora.
        await capture('emp-digitada-salvo', async () => {
          await loadApp(page);
          await openTab(page, 'Perfil');
          await page.getByText('Tecnologias que você usa').waitFor();
          const f = companiesForm(page);
          await checkRadio(page, 'Pleno');
          await f.name.fill('Stripe');
          await f.token.fill('stripe');
          await page.getByRole('button', { name: 'Salvar alterações' }).click();
          await page.getByText(/^Salvo\./).waitFor();
          await page.evaluate(() => {
            window.scrollTo(0, document.documentElement.scrollHeight);
          });
          await page.waitForTimeout(250);
          const text = await page.locator('[class*="savebar"]').first().innerText();
          audit.push(`[info/${viewport.name}] emp-digitada-salvo: barra = "${text.replace(/\s+/g, ' ')}"`);
          await shot(page, 'emp-digitada-salvo', viewport, { overlay: true });
          await auditPage(page, 'emp-digitada-salvo', viewport);
          await page.getByText(/^Salvo\./).waitFor({ state: 'detached' });
        });

        // Estados salvos extras, por ultimo: a fixture e reiniciada a cada viewport, entao nada
        // depois deles (nem o proximo viewport) enxerga o perfil alterado.
        await capture('vagas-detalhe-sem-remoto', async () => {
          await loadApp(page);
          await openTab(page, 'Perfil');
          await page.getByText('Tecnologias que você usa').waitFor();
          await chooseRemoteOrOnsite(page);
          await page.getByRole('button', { name: 'Salvar alterações' }).click();
          await page.getByText(/^Salvo\./).waitFor();
          await openTab(page, 'Vagas');
          await settle(page);
          await shotFirstJobDetail(page, 'vagas-detalhe-sem-remoto', viewport);
        });
        await capture('perfil-sem-criterios', async () => {
          await openTab(page, 'Perfil');
          await page.getByText('Tecnologias que você usa').waitFor();
          // so os "x" dos campos de tags: a lista de empresas do Greenhouse tambem tem botoes "Remover ..."
          const remove = page.locator('main section:not(:has(ul)) button[aria-label^="Remover "]');
          while ((await remove.count()) > 0) await remove.first().click();
          await checkRadio(page, 'Qualquer');
          await page.getByText('Nenhum critério está ativo, então todas as vagas ficam com nota 0.').waitFor();
          await settle(page, { idle: false });
          await shot(page, 'perfil-sem-criterios', viewport);
          await auditPage(page, 'perfil-sem-criterios', viewport);
          await page.getByRole('button', { name: 'Salvar alterações' }).click();
          await page.getByText(/^Salvo\./).waitFor();
        });
        await capture('vagas-sem-criterios-vazio', async () => {
          // perfil salvo sem criterios + nota minima padrao (60): nenhuma vaga passa
          await loadApp(page);
          await page.getByText('Seu perfil não tem critérios ativos').waitFor();
          await settle(page, { idle: false });
          await shot(page, 'vagas-sem-criterios-vazio', viewport);
          await auditPage(page, 'vagas-sem-criterios-vazio', viewport);
        });
        await capture('vagas-detalhe-sem-criterios', async () => {
          await openTab(page, 'Vagas');
          await settle(page);
          await showAllScores(page, viewport);
          await shotFirstJobDetail(page, 'vagas-detalhe-sem-criterios', viewport);
        });
      });
    }
  } finally {
    await context.close().catch(() => undefined);
    await fixture.close().catch(() => undefined);
  }
}

async function main() {
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });

  let vite;
  let browser;
  try {
    // Vite expoe ao app as variaveis VITE_* de process.env (tem precedencia sobre .env).
    process.env.VITE_API_URL = API_URL;
    vite = await createServer({
      root: WEB_ROOT,
      logLevel: 'warn',
      clearScreen: false,
      server: { port: APP_PORT, strictPort: true, host: 'localhost', open: false },
    });
    await vite.listen();
    console.log(`vite em ${APP_URL} (fixture API em ${API_URL}, reiniciada a cada viewport)`);

    // --disable-partial-raster: com o raster parcial, o contexto reaproveitado entre capturas deixa o
    // antialiasing dos cantos arredondados (cards) diferir em 1 nivel de cor de uma execucao para outra.
    browser = await chromium.launch({ headless: true, args: ['--disable-partial-raster'] });

    const work = async () => {
      for (const viewport of VIEWPORTS) {
        await runViewport(browser, viewport);
      }
    };
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`timeout total de ${String(TOTAL_TIMEOUT_MS / 1000)}s excedido`));
      }, TOTAL_TIMEOUT_MS);
    });
    try {
      await Promise.race([work(), deadline]);
    } finally {
      clearTimeout(timer);
    }

    if (apiRequests.count === 0) {
      warn(
        `nenhuma requisicao chegou em ${API_URL}: VITE_API_URL pode nao estar chegando ao app (ou o app nao compilou)`,
      );
    }
  } finally {
    await browser?.close().catch(() => undefined);
    await vite?.close().catch(() => undefined);
  }
}

let exitCode = 0;
try {
  await main();
} catch (err) {
  console.error(`\nFALHA FATAL: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`);
  exitCode = 1;
}

const generated = (await readdir(OUT_DIR).catch(() => [])).sort();
console.log(`\n== arquivos gerados (${String(generated.length)}) em ${OUT_DIR}`);
for (const f of generated) console.log(`  ${f}`);

console.log(`\n== auditoria de DOM (${String(audit.length)})`);
for (const a of audit) console.log(`  ${a}`);

console.log(`\n== erros de console / pageerror (${String(consoleIssues.length)})`);
const uniqueIssues = [...new Set(consoleIssues)];
for (const issue of uniqueIssues) console.log(`  ${issue}`);
if (uniqueIssues.length !== consoleIssues.length) {
  console.log(`  (${String(consoleIssues.length - uniqueIssues.length)} repetidos omitidos)`);
}
console.log('  nota: erros em [error/*] (HTTP 500 da fixture) sao esperados.');

console.log(`\n== avisos (${String(warnings.length)})`);
for (const w of warnings) console.log(`  ${w}`);
console.log(`\nrequisicoes a fixture API: ${String(apiRequests.count)}`);

console.log(`\n== falhas (${String(failures.length)})`);
for (const f of failures) console.log(`  ${f}`);
if (failures.length > 0) exitCode = 1;

process.exit(exitCode);
