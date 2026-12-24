/*
 * Abre ferramentas/gerar-chaves.html no Chromium, gera as chaves e confere com a
 * biblioteca web-push (a mesma da Edge Function) que elas funcionam.
 *   NODE_PATH=<node_modules com web-push>:<node_modules globais com playwright> node testes/backend/gerar-chaves.test.cjs
 */
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('playwright');
const webpush = require('web-push');

let passou = 0, falhou = 0;
const ok = (c, nome, extra) => { if (c) { passou++; console.log('  ✔', nome); } else { falhou++; console.log('  ✘', nome, extra !== undefined ? JSON.stringify(extra) : ''); } };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  // file:// para garantir que funciona até aberta direto do computador
  await page.goto('file://' + path.resolve(__dirname, '../../ferramentas/gerar-chaves.html'));
  ok(await page.isHidden('#resultado'), 'antes de clicar, nenhuma chave aparece');
  await page.click('#gerar');
  await page.waitForSelector('#resultado:not([hidden])');
  const pub = await page.inputValue('#publica');
  const priv = await page.inputValue('#privada');
  const pubBytes = Buffer.from(pub, 'base64url'), privBytes = Buffer.from(priv, 'base64url');
  ok(/^[A-Za-z0-9_-]+$/.test(pub) && pubBytes.length === 65 && pubBytes[0] === 4, 'chave pública: 65 bytes não comprimidos em base64url', pub.length);
  ok(/^[A-Za-z0-9_-]+$/.test(priv) && privBytes.length === 32, 'chave privada: 32 bytes em base64url', priv.length);

  let aceitou = true;
  try { webpush.setVapidDetails('mailto:teste@exemplo.com', pub, priv); } catch (e) { aceitou = e.message; }
  ok(aceitou === true, 'web-push aceita o par gerado (setVapidDetails)', aceitou);

  // assina um JWT com a privada e confere com a pública: prova que formam um par
  const h = webpush.getVapidHeaders('https://fcm.googleapis.com', 'mailto:teste@exemplo.com', pub, priv, 'aes128gcm');
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(h.Authorization);
  const [cab, corpo, sig] = m[1].split('.');
  const chave = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pubBytes.subarray(1, 33).toString('base64url'), y: pubBytes.subarray(33).toString('base64url') }, format: 'jwk' });
  const valido = crypto.verify('sha256', Buffer.from(`${cab}.${corpo}`), { key: chave, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'));
  ok(valido && m[2] === pub, 'JWT VAPID assinado com a privada é válido para a pública');

  await page.click('#gerar');
  ok((await page.inputValue('#publica')) !== pub, '"Gerar outras chaves" cria um par novo');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.click('button[data-alvo="publica"]');
  const confirmou = await page.waitForFunction(() => document.querySelector('[data-alvo="publica"] + .ok').textContent === 'Copiada!', null, { timeout: 4000 }).then(() => true, () => false);
  ok(confirmou, 'botão Copiar confirma "Copiada!"');
  ok(erros.length === 0, 'sem erros de JavaScript na página', erros);

  await browser.close();
  console.log(`\n${passou} passaram, ${falhou} falharam`);
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
