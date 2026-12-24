/*
 * Testa a Edge Function supabase/functions/enviar-push rodando no Deno, com:
 *  - um "Supabase REST" falso (notificações e inscrições),
 *  - um "serviço de push" falso que recebe a mensagem cifrada,
 * e confere que a mensagem decifra certo (aes128gcm) e que o cabeçalho VAPID é válido.
 *   DENO=<caminho do deno> NODE_PATH=<node_modules com web-push e http_ece> node testes/backend/push.test.cjs
 */
const http = require('http');
const crypto = require('crypto');
const path = require('path');
const { spawn } = require('child_process');
const webpush = require('web-push');
const ece = require('http_ece');

const DENO = process.env.DENO || 'deno';
const FUNCAO = path.resolve(__dirname, '../../supabase/functions/enviar-push/index.ts');
const b64u = (b) => Buffer.from(b).toString('base64url');

let passou = 0, falhou = 0;
const ok = (c, nome, extra) => { if (c) { passou++; console.log('  ✔', nome); } else { falhou++; console.log('  ✘', nome, extra !== undefined ? JSON.stringify(extra) : ''); } };

(async () => {
  const vapid = webpush.generateVAPIDKeys();
  // "celular" da manicure: par de chaves ECDH + segredo de autenticação
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const authSecret = crypto.randomBytes(16);

  const N1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', N2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const PROF = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', AG = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const notifs = {
    [N1]: { id: N1, profissional_id: PROF, titulo: 'Nova reserva', mensagem: 'Maria Silva · sáb, 21/12 às 14:00 · Pé e mão', agendamento_id: AG, enviado: false },
    [N2]: { id: N2, profissional_id: PROF, titulo: 'Reserva cancelada pela cliente', mensagem: 'Joana · dom, 22/12 às 08:00', agendamento_id: null, enviado: false },
  };
  const log = { rest: [], push: [], apagadas: [] };
  let base;

  const srv = http.createServer(async (req, res) => {
    let corpo = Buffer.alloc(0);
    for await (const ch of req) corpo = Buffer.concat([corpo, ch]);
    const u = new URL(req.url, 'http://x');
    const json = (st, b) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (u.pathname.startsWith('/rest/v1/')) {
      log.rest.push({ metodo: req.method, caminho: u.pathname, busca: decodeURIComponent(u.search), cab: req.headers, corpo: corpo.toString() });
      if (u.pathname === '/rest/v1/notificacoes' && req.method === 'PATCH') {
        const id = (u.searchParams.get('id') || '').replace('eq.', '');
        const n = notifs[id];
        if (!n || n.enviado || u.searchParams.get('push_enviado_em') !== 'is.null') return json(200, []);
        n.enviado = true;
        const { enviado, ...linha } = n;
        return json(200, [linha]);
      }
      if (u.pathname === '/rest/v1/push_inscricoes' && req.method === 'GET') {
        return json(200, [
          { id: 's1', endpoint: `${base}/push/ok`, p256dh: b64u(ecdh.getPublicKey()), auth: b64u(authSecret) },
          { id: 's2', endpoint: `${base}/push/expirada`, p256dh: b64u(ecdh.getPublicKey()), auth: b64u(authSecret) },
        ]);
      }
      if (u.pathname === '/rest/v1/push_inscricoes' && req.method === 'DELETE') { log.apagadas.push(u.searchParams.get('id')); res.writeHead(204); return res.end(); }
      return json(404, { message: 'rota não simulada' });
    }
    if (u.pathname.startsWith('/push/')) {
      log.push.push({ caminho: u.pathname, cab: req.headers, corpo });
      res.writeHead(u.pathname === '/push/ok' ? 201 : 410);
      return res.end();
    }
    res.writeHead(404); res.end();
  }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}`;

  async function subirFuncao(env) {
    const p = spawn(DENO, ['run', '--allow-net', '--allow-env', '--allow-read', '--allow-sys', '--quiet', FUNCAO], {
      env: { ...process.env, DENO_NO_UPDATE_CHECK: '1', DENO_DIR: process.env.DENO_DIR || path.join(require('os').tmpdir(), 'deno-dir-teste'), SUPABASE_URL: base + '/', VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: 'mailto:teste@exemplo.com', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let saida = '';
    p.stdout.on('data', (d) => { saida += d; });
    p.stderr.on('data', (d) => { saida += d; });
    for (let i = 0; i < 240; i++) {
      try { const r = await fetch('http://127.0.0.1:8000/', { method: 'OPTIONS' }); if (r.ok) return { p, saida: () => saida }; } catch { /* ainda subindo */ }
      await new Promise((r) => setTimeout(r, 500));
      if (p.exitCode !== null) break;
    }
    throw new Error('a função não subiu: ' + saida);
  }
  const chamar = (corpo, metodo = 'POST') => fetch('http://127.0.0.1:8000/', { method: metodo, headers: { 'Content-Type': 'application/json' }, body: metodo === 'POST' ? JSON.stringify(corpo) : undefined });

  console.log('\n# Chave de serviço antiga (JWT)');
  let f = await subirFuncao({ SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiJ9.e30.assinatura', SERVICE_KEY: '' });
  const opt = await fetch('http://127.0.0.1:8000/', { method: 'OPTIONS' });
  ok(opt.status === 200 && opt.headers.get('access-control-allow-origin') === '*', 'OPTIONS responde com CORS');
  let r = await chamar({ notificacao_id: 'nao-e-uuid' });
  ok(r.status === 400, 'id inválido → 400');
  r = await chamar({ notificacao_id: N1 });
  let j = await r.json();
  ok(r.status === 200 && j.ok && j.enviados === 1 && JSON.stringify(j.resultados) === '["ok","expirada"]', 'envia para o celular válido e detecta inscrição expirada', j);
  ok(log.apagadas.includes('eq.s2'), 'inscrição expirada (410) é apagada do banco', log.apagadas);
  const patch = log.rest.find((x) => x.metodo === 'PATCH');
  ok(patch && patch.busca.includes('push_enviado_em=is.null') && patch.cab.prefer === 'return=representation' && JSON.parse(patch.corpo).push_enviado_em, 'marca a notificação como enviada de forma atômica (PATCH ... push_enviado_em=is.null)', patch && patch.busca);
  ok(patch.cab.apikey.startsWith('eyJ') && patch.cab.authorization === 'Bearer ' + patch.cab.apikey, 'chave JWT vai em apikey e Authorization');

  const msg = log.push.find((x) => x.caminho === '/push/ok');
  ok(msg && msg.cab['content-encoding'] === 'aes128gcm' && msg.cab.ttl === '86400' && msg.cab.urgency === 'high', 'mensagem cifrada aes128gcm, TTL 24h, urgência alta', msg && msg.cab);
  let payload = null;
  try {
    payload = JSON.parse(ece.decrypt(msg.corpo, { version: 'aes128gcm', privateKey: ecdh, authSecret: b64u(authSecret) }).toString());
  } catch (e) { payload = { erro: e.message }; }
  ok(payload && payload.title === 'Nova reserva' && payload.body === notifs[N1].mensagem && payload.tag === N1 && payload.url === `app.html#atendimento-${AG}`, 'o celular consegue decifrar: {title, body, tag, url}', payload);
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(msg.cab.authorization || '');
  let jwtOk = false, claims = null;
  if (m) {
    const [h, c, s] = m[1].split('.');
    claims = JSON.parse(Buffer.from(c, 'base64url').toString());
    const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(Buffer.from(m[2], 'base64url').subarray(1, 33)), y: b64u(Buffer.from(m[2], 'base64url').subarray(33, 65)) }, format: 'jwk' });
    jwtOk = crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));
  }
  ok(m && m[2] === vapid.publicKey && jwtOk && claims.aud === base && claims.sub === 'mailto:teste@exemplo.com' && claims.exp > Date.now() / 1000, 'cabeçalho VAPID com JWT ES256 válido (aud, sub, exp)', claims);

  const pushesAntes = log.push.length;
  r = await chamar({ notificacao_id: N1 });
  j = await r.json();
  ok(j.ok && j.enviados === 0 && log.push.length === pushesAntes, 'chamar de novo não reenvia (sem spam)', j);
  r = await chamar({ type: 'INSERT', table: 'notificacoes', record: { id: N2 } });
  j = await r.json();
  const msg2 = log.push[log.push.length - 2];
  const p2 = JSON.parse(ece.decrypt(msg2.corpo, { version: 'aes128gcm', privateKey: ecdh, authSecret: b64u(authSecret) }).toString());
  ok(j.enviados === 1 && p2.url === 'app.html#notificacoes' && p2.title === 'Reserva cancelada pela cliente', 'aceita o formato do Database Webhook ({record:{id}})', p2);
  r = await chamar(null, 'GET');
  ok(r.status === 405, 'GET → 405');
  f.p.kill();
  await new Promise((r) => setTimeout(r, 400));

  console.log('\n# Chave de serviço nova (sb_secret_...)');
  notifs[N1].enviado = false;
  log.rest.length = 0;
  f = await subirFuncao({ SUPABASE_SERVICE_ROLE_KEY: 'eyJ.ignorada', SERVICE_KEY: 'sb_secret_abc123' });
  r = await chamar({ notificacao_id: N1 });
  j = await r.json();
  const pat2 = log.rest.find((x) => x.metodo === 'PATCH');
  ok(j.enviados === 1 && pat2.cab.apikey === 'sb_secret_abc123' && !pat2.cab.authorization, 'SERVICE_KEY tem prioridade e chave sb_ vai só no apikey', pat2 && pat2.cab);
  f.p.kill();
  await new Promise((r) => setTimeout(r, 400));

  console.log('\n# Sem secrets');
  f = await subirFuncao({ VAPID_PRIVATE_KEY: '', SUPABASE_SERVICE_ROLE_KEY: 'eyJ.x' });
  r = await chamar({ notificacao_id: N1 });
  j = await r.json();
  ok(r.status === 500 && /VAPID/.test(j.erro), 'sem VAPID → erro 500 explicando o que falta', j);
  f.p.kill();

  srv.close();
  console.log(`\n${passou} passaram, ${falhou} falharam`);
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
