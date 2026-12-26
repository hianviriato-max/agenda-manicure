// Confere que nenhum texto digitado (cliente, manicure ou banco) vira código nas telas do app e do site.
const { BASE, checa, abrir, clicar, responderPasso, relatorio, pausa } = require('./_ajuda');
const X = '"><img src=x onerror="window.__xss=1">';

(async () => {
  const { browser, ctx, erros } = await abrir({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/app.html#hoje`);
  await p.waitForSelector('.ola');
  const ids = await p.evaluate(async (x) => {
    const api = await (await import('./js/api.js')).carregarApi();
    await api.salvarPerfil({ nome: 'Studio ' + x, apelido: 'A' + x.slice(0, 38), bio: x, endereco: x, servicos: ['Manicure', 'Gel ' + x], aparencia: { estilo: x, cores: x, letras: x } });
    const livres = await api.horariosLivres('demo', new Date().toISOString(), new Date(Date.now() + 40 * 864e5).toISOString());
    const r = await api.cadastrarCliente('demo', { nome: 'Ana ' + x, telefone: '11977776666', nascimento: '1990-01-01', email: 'a@b.c', instagram: x, como_conheceu: x, consentimento: true },
      { diabetes: 'Sim', diabetes_det: x, alergia: 'Sim', alergia_det: x, obs: x, medicamentos: 'Sim', medicamentos_det: x, formato: x, cor: x, obs_pref: x, profissao: x, endereco: x, termo: '1' });
    await api.agendar('demo', r.token, { horario_id: livres[0].id, servico: 'Gel ' + x, observacoes: x, mudanca_saude: x, preferencias: { formato: x, cor: x } });
    const d = JSON.parse(localStorage.getItem('agenda-manicure-demo-v1'));
    const c = d.clientes.find((k) => k.nome.startsWith('Ana "'));
    const a = d.agendamentos.find((k) => k.cliente_id === c.id).id;
    await api.atualizarAgendamento(a, { avaliacao: { unhas: x, cuticulas: x, gerais: x, molde: [x], molde_obs: x } });
    return { c: c.id, a };
  }, X);
  const limpo = async (pg, onde) => checa(!(await pg.evaluate(() => window.__xss || document.querySelector('img[src="x"]'))), `${onde}: texto aparece como texto`);
  await p.reload();
  await p.waitForSelector('.ola');
  for (const h of ['hoje', 'agenda', 'clientes', 'fichas', 'link', 'aparencia', 'ajustes', 'notificacoes', `cliente-${ids.c}`, `ficha-${ids.c}`, `atendimento-${ids.a}`]) {
    await p.evaluate((x) => { location.hash = x; }, h);
    await p.waitForFunction(() => !document.querySelector('#conteudo .carregando-bloco'));
    await pausa(300);
    await limpo(p, 'app #' + h.split('-')[0]);
    if (h.startsWith('atendimento')) { await clicar(p, '[data-acao="editar-avaliacao"]'); await p.waitForSelector('#f-avaliacao'); await limpo(p, 'folha do atendimento'); await p.keyboard.press('Escape'); await pausa(400); }
    if (h.startsWith('ficha-')) { await clicar(p, '[data-acao="editar-ficha"]'); await p.waitForSelector('#f-ficha'); await limpo(p, 'folha da ficha'); await p.keyboard.press('Escape'); await pausa(400); }
    if (h === 'aparencia') { await clicar(p, '[data-acao="ver-previa"]'); await pausa(400); await limpo(p, 'prévia'); await p.keyboard.press('Escape'); await pausa(400); }
  }
  const s = await ctx.newPage();
  await s.goto(`${BASE}/agendar.html?p=demo`);
  await s.waitForSelector('#f-servico');
  await limpo(s, 'site: serviços');
  await clicar(s, '#f-servico li:last-child input, #f-servico label:last-of-type input');
  await clicar(s, '#f-servico [type=submit]');
  await s.waitForSelector('.horario');
  await clicar(s, '.horario');
  await clicar(s, '#f-horario [type=submit]');
  await s.waitForSelector('#cd-nome');
  await limpo(s, 'site: dados');
  await s.fill('#cd-nome', 'Bia ' + X);
  await s.fill('#cd-tel', '11966665555');
  await s.fill('#cd-nasc', '01011991');
  await clicar(s, '#f-cadastro [type=submit]');
  await s.waitForSelector('#an-alergia-0', { state: 'attached' });
  await clicar(s, 'label[for="an-alergia-0"]');
  await s.fill('#an-alergia_det', X);
  await clicar(s, '[data-acao="salvar-depois"]');
  await s.waitForSelector('.sucesso');
  await s.reload();
  await s.waitForSelector('.ficha-guardada');
  await limpo(s, 'site: ficha guardada');
  await clicar(s, '.ficha-guardada [data-acao="cadastro"]');
  for (const q of ['doenca', 'roer', 'formato']) {
    await s.waitForSelector(`#f-cadastro [data-q="${q}"]`);
    if (q === 'formato') await s.fill('#an-cor', X); else await responderPasso(s);
    await limpo(s, 'site: ficha');
    await clicar(s, '#f-cadastro [type=submit]');
  }
  await s.waitForSelector('#cd-verdade');
  await limpo(s, 'site: termo');
  for (const id of ['verdade', 'cuidados', 'autorizo', 'lgpd']) await clicar(s, '#cd-' + id);
  await clicar(s, '#f-cadastro [type=submit]');
  await s.waitForSelector('.horario, #f-servico', { timeout: 8000 });
  if (await s.$('#f-servico')) await clicar(s, '#f-servico [type=submit]');
  await s.waitForSelector('.horario'); await clicar(s, '.horario'); await clicar(s, '#f-horario [type=submit]');
  await s.waitForSelector('#f-confirmar');
  await limpo(s, 'site: confirmação');
  await clicar(s, '#f-confirmar [type=submit]');
  await s.waitForSelector('.sucesso');
  await limpo(s, 'site: final');
  await pausa(500);
  await limpo(p, 'app: aviso na tela');
  checa(erros.length === 0, 'sem erros no console: ' + erros.join(' | '));
  await browser.close();
  relatorio('texto-malicioso');
})().catch((e) => { console.error(e); process.exit(1); });
