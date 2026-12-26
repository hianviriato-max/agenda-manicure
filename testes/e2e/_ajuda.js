// Utilidades comuns dos testes de ponta a ponta (Playwright).
// Uso: node testes/e2e/<arquivo>.js  (servidor local em http://127.0.0.1:8765)
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const placar = { ok: 0, falhas: [] };

function checa(cond, msg) {
  if (cond) placar.ok++;
  else { placar.falhas.push(msg); console.log('  ✗ FALHOU:', msg); }
  return !!cond;
}

/**
 * Abre um navegador novo (localStorage vazio = dados de exemplo novos).
 * agora: relógio falso que continua andando (ex.: '2026-12-22T09:30:00-03:00'); env AGORA também vale.
 */
async function abrir({ viewport = { width: 1280, height: 900 }, timezoneId, agora = process.env.AGORA, ...resto } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, timezoneId, ...resto });
  if (agora) await ctx.clock.install({ time: new Date(agora) });
  const erros = [];
  const vigiar = (p) => {
    p.on('pageerror', (e) => erros.push(`[pageerror ${p.url()}] ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') erros.push(`[console ${p.url()}] ${m.text()}`); });
  };
  ctx.on('page', vigiar);
  return { browser, ctx, erros, vigiar };
}

/** Clique via DOM (evita problemas de "fora da viewport" dentro de iframes). */
async function clicar(alvo, seletor) {
  await alvo.waitForSelector(seletor, { state: 'attached', timeout: 8000 });
  // clique por código passa até em botão que o dedo não alcança: confere antes se ele aceita toque
  const ruim = await alvo.$eval(seletor, (el) => {
    if (!el.matches('button, a')) return '';
    const r = el.getBoundingClientRect(), pe = getComputedStyle(el).pointerEvents;
    return pe === 'none' || (r.width && (r.width < 32 || r.height < 16)) ? `${Math.round(r.width)}x${Math.round(r.height)}, pointer-events ${pe}` : '';
  });
  if (ruim) checa(false, `botão sem área de toque: ${seletor} (${ruim})`);
  await alvo.$eval(seletor, (el) => el.click());
}

async function esperarTexto(alvo, seletor, texto, timeout = 6000) {
  await alvo.waitForFunction(([s, t]) => {
    const el = document.querySelector(s);
    return el && el.textContent.replace(/\s+/g, ' ').includes(t); // textContent: não depende do CSS (::first-letter etc.)
  }, [seletor, texto], { timeout });
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** Responde todas as perguntas obrigatórias do passo atual do cadastro com "Não"/primeira opção. */
async function responderPasso(f, prefixo = '#f-cadastro') {
  await f.evaluate((pre) => {
    for (const q of document.querySelectorAll(`${pre} fieldset.q`)) {
      const pills = q.querySelector('.pills');
      if (!pills || pills.classList.contains('multi')) continue;
      if (q.querySelector('input:checked')) continue;
      const labels = [...pills.querySelectorAll('label')];
      const alvo = labels.find((l) => l.textContent.trim() === 'Não') || labels[0];
      alvo.click();
    }
  }, prefixo);
}

function relatorio(nome) {
  console.log(`\n== ${nome}: ${placar.ok} verificações ok, ${placar.falhas.length} falha(s)`);
  if (placar.falhas.length) { placar.falhas.forEach((f) => console.log('   -', f)); process.exitCode = 1; }
}

module.exports = { BASE, checa, abrir, clicar, esperarTexto, pausa, responderPasso, relatorio, placar };
