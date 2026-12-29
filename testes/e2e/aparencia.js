// Testes das telas novas: Hoje (+ Novo horário, atalhos), Fichas, Meu link e Aparência, e o estilo chegando no site.
// Relógio fixo: terça, 22/12/2026, 09:30 em São Paulo.
const { BASE, checa, abrir, clicar, esperarTexto, relatorio } = require('./_ajuda');

const AGORA = '2026-12-22T09:30:00-03:00';
const txt = (f, s) => f.$eval(s, (el) => el.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const lerDB = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('agenda-manicure-demo-v1')));
const tema = (p) => p.evaluate(() => { const d = document.documentElement.dataset; return `${d.estilo}/${d.cores}/${d.letras}`; });
const semFolha = (p) => p.waitForFunction(() => !document.querySelector('.folha-fundo'), null, { timeout: 6000 });
async function ir(p, hash, titulo) {
  await p.evaluate((h) => { location.hash = h; }, hash);
  await p.waitForFunction((t) => document.querySelector('#titulo')?.textContent === t && !document.querySelector('#conteudo .carregando-bloco'), titulo, { timeout: 8000 });
}
const toast = (p, x) => p.waitForFunction((t) => [...document.querySelectorAll('.toast')].some((e) => e.innerText.includes(t)), x, { timeout: 6000 });
const erro = (p, form, x) => p.waitForFunction(([f, t]) => [...document.querySelectorAll(`${f} .erro-form, ${f} .erro-campo`)].some((e) => !e.hidden && e.textContent.includes(t)), [form, x], { timeout: 6000 }).then(() => true);

(async () => {
  const { browser, ctx, erros } = await abrir({ agora: AGORA, viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/app.html#hoje`);
  await p.waitForSelector('.ola');

  // ================= MENU =================
  checa((await p.$$eval('.aba span', (a) => a.map((x) => x.textContent))).join() === 'Hoje,Agenda,Clientes,Fichas,Meu link', 'menu com 5 abas');
  checa((await tema(p)) === 'estudio/branco-dourado/classica', 'estilo padrão: Estúdio, branco e dourado, Playfair');

  // ================= HOJE =================
  checa((await txt(p, '.acao-dia .btn.grande')) === 'Novo horário' && (await txt(p, '.atalhos a[href="#agenda"]')) === 'Ver agenda' && (await txt(p, '.atalhos [data-acao="copiar-link"]')) === 'Copiar meu link', 'Hoje: botão principal e atalhos');
  await clicar(p, '.atalhos [data-acao="copiar-link"]');
  await toast(p, 'Link copiado');
  checa((await p.evaluate(() => navigator.clipboard.readText())) === `${BASE}/agendar.html?p=demo`, 'copiar meu link a partir de Hoje');

  // + Novo horário → abrir horário livre em outro dia
  await clicar(p, '[data-acao="novo"]');
  await p.waitForSelector('[data-novo="livre"]');
  await clicar(p, '[data-novo="livre"]');
  await p.waitForSelector('.folha[aria-label="Abrir horário livre"] #h-dia');
  await p.fill('#h-dia', '2026-12-27');
  await p.fill('#h-ini', '09:00');
  await clicar(p, 'button[form="f-horario"]');
  await toast(p, 'Horário adicionado.');
  let db = await lerDB(p);
  checa(db.horarios.some((h) => h.inicio === '2026-12-27T12:00:00.000Z'), 'abrir horário livre no dia escolhido');
  await semFolha(p);

  // + Novo horário → marcar cliente em outro dia e hora (cria o horário e já reserva)
  const marcar = async (dia, hora, cliente) => {
    await clicar(p, '[data-acao="novo"]');
    await p.waitForSelector('[data-novo="cliente"]');
    await clicar(p, '[data-novo="cliente"]');
    await p.waitForSelector('#f-agendar');
    checa(await p.$eval('[data-quando="outro"]', (d) => d.hidden), 'começa mostrando os horários livres');
    await clicar(p, '#ag-q-o');
    await p.fill('#ag-dia', dia);
    await p.fill('#ag-ini', hora);
    await p.fill('#ag-busca', cliente);
    await clicar(p, '.escolha:not([hidden]) input[name=ag-cliente]');
    await clicar(p, 'button[form="f-agendar"]');
  };
  await marcar('2026-12-27', '15:00', 'camila');
  await toast(p, 'Agendado: Camila Souza, dom, 27/12 às 15:00.');
  db = await lerDB(p);
  const novo = db.horarios.find((h) => h.inicio === '2026-12-27T18:00:00.000Z');
  checa(novo && db.agendamentos.some((a) => a.horario_id === novo.id && a.status === 'confirmado'), 'marcar cliente em outro horário cria e reserva');
  await semFolha(p);
  const antes = db.horarios.length;
  await marcar('2026-12-27', '16:00', 'patricia');
  checa(await erro(p, '#f-agendar', 'bate com outro'), 'outro horário: não deixa sobrepor');
  await p.fill('#ag-dia', '2026-12-22');
  await p.fill('#ag-ini', '08:00');
  await clicar(p, 'button[form="f-agendar"]');
  checa(await erro(p, '#f-agendar', 'já passou'), 'outro horário: não deixa no passado');
  checa((await lerDB(p)).horarios.length === antes, 'erro não deixa horário sobrando');
  await p.keyboard.press('Escape');
  await semFolha(p);

  // dia vazio
  await p.evaluate(() => {
    const k = 'agenda-manicure-demo-v1', d = JSON.parse(localStorage.getItem(k));
    window.__copia = JSON.stringify(d);
    sessionStorage.setItem('copia', window.__copia);
    d.agendamentos = []; d.horarios = []; d.clientes = []; d.notificacoes = []; d.profissional.apelido = '';
    localStorage.setItem(k, JSON.stringify(d));
  });
  await p.reload();
  await p.waitForSelector('.ola');
  checa((await txt(p, '.ola h2')) === 'Bom dia.', 'sem nome cadastrado: só "Bom dia."');
  const vz = await txt(p, '.vazio');
  checa(vz.includes('Nenhum horário hoje.') && vz.includes('Que tal compartilhar seu link para as clientes agendarem?') && vz.includes('Copiar meu link'), 'Hoje vazio: ' + vz);
  await ir(p, '#clientes', 'Suas clientes');
  const vc = await txt(p, '.vazio');
  checa(vc.includes('Você ainda não tem clientes cadastradas.') && vc.includes('Adicione a primeira ou compartilhe seu link.') && (await txt(p, '[data-acao="nova-cliente"]')) === 'Nova cliente', 'Clientes vazio: ' + vc);
  await clicar(p, '[data-acao="nova-cliente"]');
  await p.waitForSelector('#f-cliente');
  await clicar(p, 'button[form="f-cliente"]');
  checa(await erro(p, '#f-cliente', 'Preencha este campo para continuar.'), 'campo vazio avisa no próprio campo');
  await p.fill('#cl-nome', 'Teste');
  checa(!(await p.$('#f-cliente .erro-campo')), 'o aviso some ao digitar');
  await p.keyboard.press('Escape');
  await semFolha(p);
  await ir(p, '#fichas', 'Fichas');
  checa((await txt(p, '.vazio')).includes('Nenhuma ficha ainda.'), 'Fichas vazio');
  await p.evaluate(() => localStorage.setItem('agenda-manicure-demo-v1', sessionStorage.getItem('copia')));
  await p.reload();

  // ================= FICHAS =================
  await p.waitForSelector('#lista-fichas');
  checa((await txt(p, '#conta-fichas')) === '7 fichas', 'Fichas: lista completa');
  await clicar(p, '#f-t-alerta');
  await esperarTexto(p, '#conta-fichas', '6 fichas');
  const comAlerta = await p.$$eval('.item-cliente:not([hidden])', (l) => l.map((x) => !!x.querySelector('.ic-alerta')));
  checa(comAlerta.length === 6 && comAlerta.every(Boolean), 'Fichas: filtro com alertas');
  await clicar(p, '#f-t-falta');
  await esperarTexto(p, '#conta-fichas', 'Nenhuma ficha encontrada.');
  await clicar(p, '#f-t-todas');
  await p.fill('#busca-ficha', 'fernanda');
  await esperarTexto(p, '#conta-fichas', '1 ficha');
  await clicar(p, '.item-cliente:not([hidden])');
  await p.waitForFunction(() => document.querySelector('#titulo').textContent === 'Ficha');
  checa((await txt(p, '#conteudo')).includes('Fernanda Rocha') && (await txt(p, '.ficha')).includes('Possui problemas de circulação?') && (await txt(p, '.alerta-box')).includes('Losartana e anticoagulante'), 'Ficha: alertas e respostas');
  checa((await p.$eval('.aba.ativa', (a) => a.dataset.aba)) === 'fichas', 'Ficha: aba Fichas continua marcada');
  await clicar(p, '[data-acao="voltar"]');
  await p.waitForSelector('#lista-fichas');
  checa(true, 'Voltar da ficha leva para a lista');

  // ================= MEU LINK E APARÊNCIA =================
  await ir(p, '#link', 'Meu link');
  checa((await txt(p, '.estilo-atual')).includes('Layout Estúdio, em branco e dourado.'), 'Meu link mostra o estilo atual');
  // o site da cliente aberto em outra aba acompanha a troca
  const s = await ctx.newPage();
  await s.goto(`${BASE}/agendar.html?p=demo`);
  await s.waitForSelector('#f-servico');
  await clicar(p, '.estilo-atual a');
  await p.waitForSelector('.grade-estilos');
  const conta = (x) => p.$$eval(x, (l) => l.length);
  checa((await conta('.grade-estilos > .op-ap')) === 6 && (await conta('.grade-cores > .op-ap')) === 8 && (await conta('.grade-letras > .op-ap')) === 8, '6 layouts, 8 cores e 8 letras');
  const intro = await txt(p, '.ap-intro');
  checa(intro.includes('Escolha o estilo do seu link') && intro.includes('São 6 layouts prontos. Sua escolha vale para o link que suas clientes abrem.'), 'Aparência: textos');
  checa((await conta('.op-ap:has(> input:checked)')) === 3, 'uma escolha marcada em cada grupo');
  await clicar(p, '[name="ap-estilo"][value="noite"]');
  const marcadas = () => p.$$eval('.op-ap > input:checked', (l) => l.map((x) => x.value).join('/'));
  checa((await marcadas()) === 'noite/preto-dourado/nobre', 'escolher o layout já marca a cor e a letra que combinam');
  await clicar(p, '[name="ap-cores"][value="vinho"]');
  await clicar(p, '[name="ap-letras"][value="moderna"]');
  checa((await p.$eval('.op-ap:has(> [value="noite"]) .mini', (m) => m.dataset.cores + m.dataset.letras)) === 'vinhomoderna', 'a miniatura acompanha a cor e a letra');
  checa((await tema(p)) === 'estudio/branco-dourado/classica', 'nada muda antes de usar o estilo');
  await clicar(p, '[data-acao="ver-previa"]');
  await p.waitForSelector('.previa-site[data-estilo="noite"][data-cores="vinho"][data-letras="moderna"]');
  checa((await txt(p, '.previa-site h1')) === 'Studio Bella Unhas', 'prévia com o nome dela');
  await clicar(p, '.folha [data-acao="usar-estilo"]');
  await toast(p, 'Pronto! Seu link já está com o novo estilo.');
  checa((await tema(p)) === 'noite/vinho/moderna', 'o app muda na hora');
  await semFolha(p);
  db = await lerDB(p);
  checa(JSON.stringify(db.profissional.aparencia) === '{"estilo":"noite","cores":"vinho","letras":"moderna"}', 'estilo salvo no banco');
  await s.waitForFunction(() => document.documentElement.dataset.estilo === 'noite');
  checa((await tema(s)) === 'noite/vinho/moderna' && (await s.$eval('.site', (x) => x.dataset.estilo)) === 'noite', 'o site aberto muda junto');
  await s.reload();
  await s.waitForSelector('#f-servico');
  checa((await tema(s)) === 'noite/vinho/moderna', 'o site continua com o estilo depois de recarregar');
  await p.reload();
  await p.waitForSelector('.grade-estilos');
  checa((await tema(p)) === 'noite/vinho/moderna' && (await marcadas()) === 'noite/vinho/moderna', 'o app continua com o estilo depois de recarregar');

  // valor estranho no banco não quebra nem injeta nada
  await p.evaluate(() => {
    const k = 'agenda-manicure-demo-v1', d = JSON.parse(localStorage.getItem(k));
    d.profissional.aparencia = { estilo: '"><img src=x onerror=alert(1)>', cores: 'preto-dourado', letras: 5 };
    localStorage.setItem(k, JSON.stringify(d));
  });
  await s.reload();
  await s.waitForSelector('#f-servico');
  checa((await tema(s)) === 'estudio/preto-dourado/classica' && !(await s.$('img:not(.simbolo)')) && (await s.$$eval('img.simbolo', (l) => l.every((x) => x.naturalWidth > 0 && x.getAttribute('src') === 'icons/maharmonie.svg'))), 'opção desconhecida vira a padrão');

  checa(erros.length === 0, 'sem erros no console: ' + erros.join(' | '));
  await browser.close();
  relatorio('aparencia');
})().catch((e) => { console.error(e); process.exit(1); });
