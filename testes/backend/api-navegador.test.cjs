/*
 * Confere, num Chromium de verdade, as requisições que o supabase-js REAL (js/vendor/supabase.js)
 * monta a partir de js/api-supabase.js: URLs, filtros, corpo das RPCs, cabeçalhos e
 * tradução dos erros do PostgREST. O "servidor" é simulado com page.route.
 *   node testes/backend/api-navegador.test.cjs     (usa o Playwright instalado no sistema)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '../..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css' };

let passou = 0, falhou = 0;
const ok = (c, nome, extra) => { if (c) { passou++; console.log('  ✔', nome); } else { falhou++; console.log('  ✘', nome, extra !== undefined ? JSON.stringify(extra) : ''); } };

(async () => {
  const srv = http.createServer((req, res) => {
    const f = path.join(RAIZ, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const pedidos = [];
  let proxima = null; // resposta forçada para o próximo pedido
  const USUARIO = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'ana@teste.com', identities: [{ id: 'x' }] };
  await page.route('https://teste.supabase.co/**', async (route) => {
    const r = route.request();
    const u = new URL(r.url());
    const p = { metodo: r.method(), caminho: u.pathname, busca: decodeURIComponent(u.search), cab: r.headers(), corpo: r.postData() };
    pedidos.push(p);
    if (proxima) { const f = proxima; proxima = null; return f(route, p); }
    const json = (status, body, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', ...headers }, body: JSON.stringify(body) });
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
    if (u.pathname === '/auth/v1/token') {
      const agora = Math.floor(Date.now() / 1000);
      return json(200, { access_token: 'jwt-da-ana', token_type: 'bearer', expires_in: 3600, expires_at: agora + 3600, refresh_token: 'r1', user: USUARIO });
    }
    if (u.pathname === '/auth/v1/user') return json(200, USUARIO);
    if (u.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (u.pathname === '/rest/v1/rpc/pub_perfil') return json(200, { nome: 'Studio Ana', slug: 'studio-ana', servicos: [] });
    if (u.pathname === '/rest/v1/rpc/pub_horarios_livres') return json(200, [{ id: 'h1', inicio: '2030-12-21T17:00:00+00:00', fim: '2030-12-21T20:00:00+00:00' }]);
    if (u.pathname === '/rest/v1/rpc/pub_identificar') return json(200, { erro: 'DADOS_NAO_CONFEREM' });
    if (u.pathname === '/functions/v1/enviar-push') return json(200, { ok: true });
    if (r.method() === 'GET') return json(200, [], { 'Content-Range': '0-0/*' });
    if (r.method() === 'PATCH' || r.method() === 'DELETE') return json(200, []);
    return json(201, []);
  });

  await page.goto(`${base}/testes/backend/api-navegador.html`);
  await page.waitForFunction(() => document.getElementById('estado').textContent !== 'carregando…', null, { timeout: 15000 });
  const estado = await page.textContent('#estado');
  ok(estado === 'pronto', 'api-supabase.js carrega a biblioteca vendorizada (js/vendor/supabase.js) e cria a API', estado);
  const scriptSrc = await page.evaluate(() => [...document.scripts].map((s) => s.src).find((s) => s.includes('vendor/supabase.js')));
  ok(scriptSrc === `${base}/js/vendor/supabase.js`, 'caminho da biblioteca resolvido por import.meta.url', scriptSrc);

  const chamar = (expr) => page.evaluate(async (e) => {
    try { return { ok: true, v: await (new Function('api', `return (${e})`))(window.api) }; } catch (err) { return { ok: false, codigo: err.codigo, msg: err.message }; }
  }, expr);
  const ultimo = () => pedidos[pedidos.length - 1];

  console.log('\n# Site da cliente');
  let r = await chamar("api.perfilPublico('studio-ana')");
  let p = ultimo();
  ok(r.ok && r.v.nome === 'Studio Ana', 'perfilPublico devolve o JSON da RPC');
  ok(p.metodo === 'POST' && p.caminho === '/rest/v1/rpc/pub_perfil' && JSON.parse(p.corpo).p_slug === 'studio-ana', 'RPC pub_perfil: POST com {p_slug}', p);
  ok(p.cab.apikey === 'sb_publishable_teste123', 'chave pública vai no cabeçalho apikey', p.cab.apikey);

  r = await chamar("api.horariosLivres('studio-ana', new Date('2030-12-01T03:00:00Z'), new Date('2031-01-01T03:00:00Z'))");
  p = ultimo();
  const corpoHL = JSON.parse(p.corpo);
  ok(r.ok && r.v[0].inicio === '2030-12-21T17:00:00.000Z', 'datas "+00:00" do PostgREST viram toISOString (.000Z)', r.v);
  ok(corpoHL.p_de === '2030-12-01T03:00:00.000Z' && corpoHL.p_ate === '2031-01-01T03:00:00.000Z', 'pub_horarios_livres recebe p_de/p_ate em ISO', corpoHL);

  r = await chamar("api.identificarCliente('studio-ana', '(11) 95555-0101', '10/05/1990')");
  p = ultimo();
  ok(!r.ok && r.codigo === 'DADOS_NAO_CONFEREM', 'resposta {erro} de pub_identificar vira Error com codigo', r);
  ok(JSON.parse(p.corpo).p_nascimento === '1990-05-10', 'data DD/MM/AAAA enviada como AAAA-MM-DD', p.corpo);

  proxima = (route) => route.fulfill({ status: 400, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ code: 'P0001', message: 'HORARIO_INDISPONIVEL', details: null, hint: null }) });
  r = await chamar("api.agendar('studio-ana', 'tok', { horario_id: 'h1', servico: 'Gel' })");
  p = ultimo();
  ok(!r.ok && r.codigo === 'HORARIO_INDISPONIVEL', 'erro "raise exception" do banco vira codigo', r);
  const ca = JSON.parse(p.corpo);
  ok(ca.p_horario_id === 'h1' && ca.p_token === 'tok' && ca.p_servico === 'Gel' && ca.p_observacoes === '' && ca.p_mudanca_saude === '', 'pub_agendar recebe todos os parâmetros nomeados', ca);

  // banco ainda sem o atualizacao.sql: a função não conhece p_preferencias → tenta sem ela e o modelo vai no recado
  const antesFalha = pedidos.length;
  proxima = (route) => route.fulfill({ status: 404, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.pub_agendar', details: null, hint: null }) });
  r = await chamar("api.agendar('studio-ana', 'tok', { horario_id: 'h1', servico: 'Gel', observacoes: 'oi', preferencias: { formato: 'Oval', cor: 'Nude' } })");
  const doisPedidos = pedidos.slice(antesFalha).filter((x) => x.caminho.endsWith('/pub_agendar')).map((x) => JSON.parse(x.corpo));
  ok(doisPedidos.length === 2 && doisPedidos[0].p_preferencias.formato === 'Oval' && !('p_preferencias' in doisPedidos[1]) && doisPedidos[1].p_observacoes.includes('oi') && doisPedidos[1].p_observacoes.includes('Modelo das unhas: Oval · Nude'), 'banco antigo: agenda mesmo assim, com o modelo no recado', doisPedidos);

  proxima = (route) => route.abort('internetdisconnected');
  r = await chamar("api.perfilPublico('studio-ana')");
  ok(!r.ok && /fetch|network/i.test(r.codigo || ''), 'sem internet → código com "fetch" (mensagemErro mostra "Sem conexão")', r);

  await chamar("api.enviarPush('abc-123')");
  p = ultimo();
  ok(p.caminho === '/functions/v1/enviar-push' && p.metodo === 'POST' && JSON.parse(p.corpo).notificacao_id === 'abc-123' && p.cab.apikey === 'sb_publishable_teste123', 'enviarPush chama a Edge Function com {notificacao_id}', p);
  proxima = (route) => route.abort('failed');
  r = await chamar("api.enviarPush('abc-123')");
  ok(r.ok, 'falha no push não quebra o agendamento (erro engolido)');

  console.log('\n# Manicure logada');
  r = await chamar("api.entrar('ana@teste.com', 'segredo1')");
  ok(r.ok && r.v.user.email === 'ana@teste.com', 'entrar() com resposta do GoTrue', r);
  const tok = pedidos.find((x) => x.caminho === '/auth/v1/token');
  ok(tok && tok.busca.includes('grant_type=password') && JSON.parse(tok.corpo).email === 'ana@teste.com', 'login usa /auth/v1/token?grant_type=password');

  await chamar("api.horarios(new Date('2030-12-01T03:00:00Z'), new Date('2031-01-01T03:00:00Z'))");
  p = ultimo();
  ok(p.metodo === 'GET' && p.caminho === '/rest/v1/horarios', 'horarios: GET /rest/v1/horarios');
  ok(p.busca.includes('inicio=gte.2030-12-01T03:00:00.000Z') && p.busca.includes('inicio=lt.2031-01-01T03:00:00.000Z') && p.busca.includes('order=inicio.asc') && /offset=0/.test(p.busca) && /limit=1000/.test(p.busca), 'filtros gte/lt, ordem e paginação', p.busca);
  ok(p.cab.authorization === 'Bearer jwt-da-ana', 'depois do login, o token da manicure vai no Authorization', p.cab.authorization);

  await chamar("api.agendamentos(new Date('2030-12-01T03:00:00Z'), new Date('2031-01-01T03:00:00Z'))");
  p = ultimo();
  ok(p.busca.includes('select=*,cliente:clientes(id,nome,telefone,anamnese,nascimento)'), 'agendamentos embute a cliente (select=*,cliente:clientes(...))', p.busca);

  proxima = (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify([{ horario_id: 'h2' }]) });
  setTimeout(() => {}, 0);
  r = await chamar("api.removerHorarios(['h1','h2'])");
  const sel = pedidos[pedidos.length - 2], del = pedidos[pedidos.length - 1];
  ok(sel.busca.includes('horario_id=in.(h1,h2)') && sel.busca.includes('status=neq.cancelado'), 'removerHorarios consulta os ocupados com in/neq', sel.busca);
  ok(del.metodo === 'DELETE' && del.busca.includes('id=in.(h1)'), 'e apaga só os livres', del.busca);

  await chamar('api.marcarLidas(null)');
  p = ultimo();
  ok(p.metodo === 'PATCH' && p.caminho === '/rest/v1/notificacoes' && p.busca.includes('lida=eq.false') && JSON.parse(p.corpo).lida === true, 'marcarLidas(null): PATCH com filtro lida=eq.false', p);

  proxima = (route) => route.fulfill({ status: 409, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint "clientes_profissional_id_telefone_key"', details: null, hint: null }) });
  r = await chamar("api.salvarCliente({ nome: 'Joana Prado', telefone: '11955550111' })");
  p = ultimo();
  ok(!r.ok && r.codigo === 'TELEFONE_DUPLICADO', '409/23505 ao salvar cliente → TELEFONE_DUPLICADO', r);
  const corpoCli = JSON.parse(p.corpo);
  ok(p.metodo === 'POST' && corpoCli.telefone === '11955550111' && corpoCli.origem === 'app' && !('id' in corpoCli), 'insert de cliente manda os campos normalizados', corpoCli);

  await chamar("api.criarHorarios([{ inicio: '2030-12-21T17:00:00Z', fim: '2030-12-21T20:00:00Z' }])");
  p = ultimo();
  ok(p.caminho === '/rest/v1/rpc/criar_horarios' && JSON.parse(p.corpo).p_lista[0].inicio === '2030-12-21T17:00:00.000Z', 'criarHorarios usa a RPC criar_horarios com p_lista', p.corpo);

  await chamar("api.salvarPush({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'P', auth: 'A' } })");
  p = ultimo();
  const cp = JSON.parse(p.corpo);
  ok(p.caminho === '/rest/v1/rpc/salvar_push' && cp.p_endpoint === 'https://fcm.googleapis.com/x' && cp.p_p256dh === 'P' && cp.p_auth === 'A', 'salvarPush usa a RPC salvar_push', cp);

  r = await chamar('api.sair()');
  ok(r.ok && pedidos.some((x) => x.caminho === '/auth/v1/logout'), 'sair() chama /auth/v1/logout');
  r = await chamar('api.sessao()');
  ok(r.ok && r.v === null, 'depois de sair, sessao() = null');

  await browser.close();
  srv.close();
  console.log(`\n${passou} passaram, ${falhou} falharam`);
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
