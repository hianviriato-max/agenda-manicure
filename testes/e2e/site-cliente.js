// Testes do site de agendamento da cliente (agendar.html?p=demo, sem a ponte: banco local).
const { BASE, checa, abrir, clicar, esperarTexto, pausa, responderPasso, relatorio } = require('./_ajuda');

const URL_SITE = `${BASE}/agendar.html?p=demo`;
const texto = (f, s) => f.$eval(s, (el) => el.innerText).catch(() => '');

async function cadastroCompleto(p, { nome = 'Ana Paula Teste', tel = '11987654321', nasc = '15041990' } = {}) {
  await clicar(p, '[data-acao="cadastro"]');
  await p.fill('#cd-nome', nome);
  await p.fill('#cd-tel', tel);
  await p.fill('#cd-nasc', nasc);
  await clicar(p, '#f-cadastro [type=submit]');
  for (let i = 0; i < 2; i++) {
    await p.waitForSelector('#f-cadastro fieldset.q');
    await responderPasso(p);
    await clicar(p, '#f-cadastro [type=submit]');
  }
  await p.waitForSelector('#cd-verdade');
  await clicar(p, '#cd-verdade');
  await clicar(p, '#cd-lgpd');
  await clicar(p, '#f-cadastro [type=submit]');
}

(async () => {
  const { browser, ctx, erros } = await abrir({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();

  // ---------- início ----------
  await p.goto(URL_SITE);
  await p.waitForSelector('.boas-vindas');
  checa((await texto(p, 'h1')).includes('Studio Bella Unhas'), 'site mostra o nome do studio');
  checa(await p.$('[data-acao="cadastro"]') && await p.$('[data-acao="entrar"]'), 'início tem as duas opções');

  // ---------- cadastro: validações do passo 1 ----------
  await clicar(p, '[data-acao="cadastro"]');
  await p.waitForSelector('#f-cadastro');
  checa((await texto(p, '.prog-txt')).includes('Passo 1 de 4'), 'progresso passo 1 de 4');
  await clicar(p, '#f-cadastro [type=submit]');
  checa((await texto(p, '.erro-form')).includes('nome completo'), 'valida nome vazio');
  await p.fill('#cd-nome', 'Ana Paula Teste');
  await p.fill('#cd-tel', '1198765');
  await clicar(p, '#f-cadastro [type=submit]');
  checa((await texto(p, '.erro-form')).includes('WhatsApp'), 'valida telefone curto');
  await p.fill('#cd-tel', '11987654321');
  checa((await p.inputValue('#cd-tel')) === '(11) 98765-4321', 'máscara do telefone');
  await p.fill('#cd-nasc', '31021990');
  checa((await p.inputValue('#cd-nasc')) === '31/02/1990', 'máscara da data');
  await clicar(p, '#f-cadastro [type=submit]');
  checa((await texto(p, '.erro-form')).includes('nascimento'), 'valida data inexistente (31/02)');
  await p.fill('#cd-nasc', '15/04/2090');
  await clicar(p, '#f-cadastro [type=submit]');
  checa((await texto(p, '.erro-form')).includes('nascimento'), 'valida data no futuro');
  await p.fill('#cd-nasc', '15041990');
  await p.fill('#cd-email', 'email-invalido');
  await clicar(p, '#f-cadastro [type=submit]');
  checa((await texto(p, '.erro-form')).includes('e-mail'), 'valida e-mail inválido');
  await p.fill('#cd-email', 'ana@exemplo.com');
  await clicar(p, '#f-cadastro [type=submit]');

  // ---------- passo 2: saúde ----------
  await p.waitForSelector('[data-q="diabetes"]');
  checa((await texto(p, '.prog-txt')).includes('Passo 2 de 4'), 'avançou para o passo 2');
  await clicar(p, '#f-cadastro [type=submit]');
  checa(/Faltam \d+ perguntas/.test(await texto(p, '.erro-form')), 'exige respostas obrigatórias');
  checa((await p.$$('.q.falta')).length >= 8, 'marca perguntas sem resposta');
  checa(await p.$eval('[data-det="alergia"]', (d) => d.hidden), 'detalhe da alergia escondido antes do Sim');
  await clicar(p, 'label[for="an-alergia-0"]');
  checa(await p.$eval('[data-det="alergia"]', (d) => !d.hidden), 'detalhe aparece ao responder Sim');
  await p.fill('#an-alergia_det', 'Esmalte com formol');
  checa(await p.$eval('[data-q="alergia"]', (q) => !q.classList.contains('falta')), 'tira a marca de falta ao responder');
  await clicar(p, '#an-condicoes-0 + label');
  await responderPasso(p);
  await clicar(p, '#f-cadastro [type=submit]');
  await p.waitForSelector('[data-q="micose"]');
  checa((await texto(p, '.prog-txt')).includes('Passo 3 de 4'), 'avançou para o passo 3');

  // voltar mantém respostas
  await clicar(p, '[data-acao="passo-voltar"]');
  await p.waitForSelector('[data-q="diabetes"]');
  checa(await p.$eval('#an-alergia-0', (i) => i.checked), 'voltar mantém o Sim da alergia');
  checa((await p.inputValue('#an-alergia_det')) === 'Esmalte com formol', 'voltar mantém o detalhe');
  checa(await p.$eval('#an-condicoes-0', (i) => i.checked), 'voltar mantém a condição marcada');
  checa(await p.$eval('[data-det="alergia"]', (d) => !d.hidden), 'detalhe continua visível ao voltar');
  await clicar(p, '[data-acao="passo-voltar"]');
  await p.waitForSelector('#cd-nome');
  checa((await p.inputValue('#cd-nome')) === 'Ana Paula Teste', 'passo 1 mantém o nome');
  checa((await p.inputValue('#cd-nasc')) === '15/04/1990', 'passo 1 mantém a data');
  checa((await p.inputValue('#cd-email')) === 'ana@exemplo.com', 'passo 1 mantém o e-mail');
  await clicar(p, '#f-cadastro [type=submit]');
  await p.waitForSelector('[data-q="diabetes"]');
  await clicar(p, '#f-cadastro [type=submit]');
  await p.waitForSelector('[data-q="micose"]');
  await responderPasso(p);
  await clicar(p, '#f-cadastro [type=submit]');

  // passo 4: preferências + consentimento
  await p.waitForSelector('#cd-verdade');
  checa((await texto(p, '.prog-txt')).includes('Passo 4 de 4'), 'passo 4 de 4');
  await clicar(p, '#f-cadastro [type=submit]');
  checa((await texto(p, '.erro-form')).includes('confirmações'), 'exige os dois consentimentos');
  await clicar(p, '#cd-verdade');
  await clicar(p, '#f-cadastro [type=submit]');
  checa((await texto(p, '.erro-form')).includes('confirmações'), 'exige o consentimento LGPD também');
  await clicar(p, '#cd-lgpd');
  await clicar(p, '#f-cadastro [type=submit]');

  // ---------- escolher horário ----------
  await p.waitForSelector('.grade-horarios .horario', { timeout: 8000 });
  checa((await p.$$('#cal-cliente .cal-dia:not([disabled])')).length > 0, 'calendário tem dias livres clicáveis');
  const diaSel = await p.$eval('#cal-cliente .cal-dia.sel', (b) => b.dataset.dia);
  checa(!!diaSel, 'primeiro dia livre já vem selecionado');
  // navegação de meses
  const podeAvancar = await p.$eval('[data-acao="mes-prox"]', (b) => !b.disabled);
  checa(await p.$eval('[data-acao="mes-ant"]', (b) => b.disabled), 'não volta para antes do mês atual');
  if (podeAvancar) {
    const mes1 = await texto(p, '.cal-mes');
    await clicar(p, '[data-acao="mes-prox"]');
    await p.waitForFunction((m) => document.querySelector('.cal-mes').innerText !== m, mes1);
    const mes2 = await texto(p, '.cal-mes');
    checa(mes2 !== mes1, 'avança o mês');
    checa((await p.$$('.grade-horarios .horario')).length > 0, 'no mês seguinte já seleciona dia com horário');
    await clicar(p, '[data-acao="mes-ant"]');
    await p.waitForFunction((m) => document.querySelector('.cal-mes').innerText === m, mes1);
    checa(true, 'volta o mês');
  }
  // escolher outro dia
  const dias = await p.$$eval('#cal-cliente .cal-dia:not([disabled])', (bs) => bs.map((b) => b.dataset.dia));
  if (dias.length > 1) {
    await clicar(p, `#cal-cliente .cal-dia[data-dia="${dias[1]}"]`);
    await p.waitForSelector(`#cal-cliente .cal-dia.sel[data-dia="${dias[1]}"]`);
    checa(true, 'seleciona outro dia no calendário');
  }
  await clicar(p, '.grade-horarios .horario');
  await p.waitForSelector('#f-confirmar');
  checa(!(await p.$('[name=cf-mudou]')), 'recém-cadastrada não vê a pergunta "mudou a saúde"');
  await clicar(p, '#f-confirmar [type=submit]');
  checa((await texto(p, '.erro-form')).includes('serviço'), 'exige escolher o serviço');
  await p.selectOption('#cf-serv', 'Pé e mão');
  await p.fill('#cf-obs', 'Quero francesinha');
  await clicar(p, '#f-confirmar [type=submit]');
  await p.waitForSelector('.sucesso', { timeout: 6000 });
  checa((await texto(p, '.sucesso h2')).includes('confirmado'), 'tela de sucesso: horário confirmado');
  const gcal = await p.$eval('.sucesso a[href*="calendar.google.com"]', (a) => a.href);
  checa(/dates=\d{8}T\d{6}Z%2F\d{8}T\d{6}Z/.test(gcal), 'link do Google Agenda com datas');
  const zap = await p.$eval('.sucesso a[href*="wa.me"]', (a) => a.href);
  checa(zap.startsWith('https://wa.me/5511955550100?text='), 'link do WhatsApp da manicure');

  // meus horários
  await clicar(p, '.sucesso [data-acao="inicio"]');
  await p.waitForSelector('.meus-horarios');
  checa((await texto(p, 'h2')).includes('Olá, Ana'), 'saudação pelo primeiro nome');
  checa((await p.$$('.meu-horario')).length === 1, 'mostra o horário marcado');
  checa(!!(await p.$('.meu-horario [data-acao="cancelar"]')), 'horário com mais de 24h pode ser cancelado');
  await clicar(p, '.meu-horario [data-acao="cancelar"]');
  await p.waitForSelector('.folha [data-r="1"]');
  await clicar(p, '.folha [data-r="1"]');
  await esperarTexto(p, '#corpo', 'não tem horários marcados');
  checa(true, 'cancelamento pela cliente');

  // recarregar a página mantém a cliente reconhecida
  await p.reload();
  await p.waitForFunction(() => /Olá|Agende seu horário/.test(document.querySelector('#corpo')?.innerText || ''));
  checa((await texto(p, '#corpo')).includes('Olá, Ana'), 'reconhece a cliente ao voltar no site');

  // sair
  await clicar(p, '[data-acao="sair"]');
  await p.waitForSelector('.boas-vindas');
  checa(true, 'sair volta para o início');

  // ---------- telefone já cadastrado no cadastro novo ----------
  await clicar(p, '[data-acao="cadastro"]');
  await p.waitForSelector('#cd-nome');
  await p.fill('#cd-nome', 'Outra Pessoa');
  await p.fill('#cd-tel', '11955550101');
  await p.fill('#cd-nasc', '01011990');
  await clicar(p, '#f-cadastro [type=submit]');
  for (let i = 0; i < 2; i++) { await p.waitForSelector('#f-cadastro fieldset.q'); await responderPasso(p); await clicar(p, '#f-cadastro [type=submit]'); }
  await p.waitForSelector('#cd-verdade');
  await clicar(p, '#cd-verdade'); await clicar(p, '#cd-lgpd');
  await clicar(p, '#f-cadastro [type=submit]');
  await p.waitForSelector('#f-entrar');
  checa((await p.inputValue('#e-tel')) === '(11) 95555-0101', 'telefone já cadastrado → Entrar com telefone preenchido');
  checa((await texto(p, '.aviso')).includes('já tem cadastro'), 'avisa que já tem cadastro');

  // ---------- entrar ----------
  await p.fill('#e-nasc', '12031988');
  await clicar(p, '#f-entrar [type=submit]');
  await p.waitForSelector('.grade-horarios .horario', { timeout: 8000 });
  checa(true, 'entrar com telefone + nascimento');
  await clicar(p, '.grade-horarios .horario');
  await p.waitForSelector('#f-confirmar');
  checa(!!(await p.$('[name=cf-mudou]')), 'cliente antiga vê a pergunta "mudou a saúde"');
  await p.selectOption('#cf-serv', { index: 1 });
  await clicar(p, 'label[for="cf-mudou-s"]');
  checa(await p.$eval('#cf-mudou-det', (d) => !d.hidden), 'campo de mudança aparece ao responder Sim');
  await clicar(p, '#f-confirmar [type=submit]');
  checa((await texto(p, '.erro-form')).includes('mudou'), 'exige descrever a mudança');
  await p.fill('#cf-saude', 'Comecei a tomar anticoagulante');
  await clicar(p, '#f-confirmar [type=submit]');
  await p.waitForSelector('.sucesso');
  checa(true, 'cliente antiga agenda com mudança de saúde');

  // limite de 3 horários futuros (Mariana já tinha 1 futuro + este = 2)
  await clicar(p, '.sucesso [data-acao="inicio"]');
  await p.waitForSelector('.meus-horarios');
  const antes = (await p.$$('.meu-horario')).length;
  let viuLimite = false;
  for (let i = 0; i < 4; i++) {
    await clicar(p, '[data-acao="agendar"]');
    await p.waitForSelector('.grade-horarios .horario', { timeout: 8000 });
    await clicar(p, '.grade-horarios .horario');
    await p.waitForSelector('#f-confirmar');
    await p.selectOption('#cf-serv', { index: 1 });
    await clicar(p, '#f-confirmar [type=submit]');
    const r = await Promise.race([
      p.waitForSelector('.sucesso', { timeout: 6000 }).then(() => 'ok'),
      p.waitForFunction(() => { const e = document.querySelector('#f-confirmar .erro-form'); return e && !e.hidden; }, null, { timeout: 6000 }).then(() => 'erro'),
    ]);
    if (r === 'erro') {
      viuLimite = (await texto(p, '#f-confirmar .erro-form')).includes('3 horários');
      break;
    }
    await clicar(p, '.sucesso [data-acao="inicio"]');
    await p.waitForSelector('.meus-horarios');
  }
  const futuros = await p.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('agenda-manicure-demo-v1'));
    const c = db.clientes.find((x) => x.telefone === '11955550101');
    return db.agendamentos.filter((a) => a.cliente_id === c.id && ['pendente', 'confirmado'].includes(a.status) && new Date(a.inicio) > new Date()).length;
  });
  checa(viuLimite, 'mostrou o aviso do limite de 3 horários');
  checa(futuros === 3, `Mariana termina com 3 horários futuros (tem ${futuros}, antes ${antes})`);

  // ---------- data errada 5x → bloqueio ----------
  await p.goto(URL_SITE);
  await p.evaluate(() => localStorage.removeItem('am-cliente-demo'));
  await p.reload();
  await clicar(p, '[data-acao="entrar"]');
  await p.waitForSelector('#f-entrar');
  await p.fill('#e-tel', '11955550102');
  for (let i = 1; i <= 5; i++) {
    await p.fill('#e-nasc', '01/01/1990');
    await clicar(p, '#f-entrar [type=submit]');
    await p.waitForFunction(() => !document.querySelector('.erro-form')?.hidden);
    const msg = await texto(p, '.erro-form');
    checa(msg.includes('não confere'), `tentativa ${i}: data não confere`);
    await p.$eval('.erro-form', (e) => { e.hidden = true; });
  }
  await p.fill('#e-nasc', '30/07/1995');
  await clicar(p, '#f-entrar [type=submit]');
  await p.waitForFunction(() => !document.querySelector('.erro-form')?.hidden);
  checa((await texto(p, '.erro-form')).includes('Muitas tentativas'), 'bloqueia depois de 5 erros, mesmo com a data certa');

  // ---------- telefone desconhecido → cadastro com telefone preenchido ----------
  await p.fill('#e-tel', '21999998888');
  await p.fill('#e-nasc', '01/01/1990');
  await clicar(p, '#f-entrar [type=submit]');
  await p.waitForSelector('#cd-tel');
  checa((await p.inputValue('#cd-tel')) === '(21) 99999-8888', 'telefone desconhecido → cadastro com telefone preenchido');
  checa((await texto(p, '.aviso')).includes('Não achamos'), 'avisa que não achou cadastro');

  // ---------- regra das 24h para cancelar ----------
  await p.evaluate(() => {
    const k = 'agenda-manicure-demo-v1';
    const db = JSON.parse(localStorage.getItem(k));
    const c = db.clientes.find((x) => x.telefone === '11955550105'); // Camila
    c.token = 'tokendetestetokendetestetokendeteste1234';
    const perto = new Date(Date.now() + 5 * 36e5), longe = new Date(Date.now() + 50 * 36e5);
    const mk = (ini) => ({ id: 'teste-' + ini.getTime(), profissional_id: db.profissional.id, cliente_id: c.id, horario_id: null, inicio: ini.toISOString(), fim: new Date(+ini + 3 * 36e5).toISOString(), servico: 'Manicure', observacoes: '', mudanca_saude: '', status: 'confirmado', cancelado_por: null, origem: 'app', criado_em: new Date().toISOString() });
    db.agendamentos = db.agendamentos.filter((a) => !(a.cliente_id === c.id && new Date(a.inicio) > new Date()));
    db.agendamentos.push(mk(perto), mk(longe));
    localStorage.setItem(k, JSON.stringify(db));
    localStorage.setItem('am-cliente-demo', c.token);
  });
  await p.reload();
  await p.waitForSelector('.meus-horarios');
  const itens = await p.$$eval('.meu-horario', (ls) => ls.map((l) => ({ cancela: !!l.querySelector('[data-acao="cancelar"]'), txt: l.innerText })));
  checa(itens.length === 2, 'Camila vê os 2 horários futuros');
  checa(itens[0] && !itens[0].cancela && itens[0].txt.includes('fale com a manicure'), 'horário em menos de 24h não pode ser cancelado pelo site');
  checa(itens[1] && itens[1].cancela, 'horário em mais de 24h pode ser cancelado');

  // ---------- link sem ?p e slug inexistente ----------
  const p2 = await ctx.newPage();
  await p2.goto(`${BASE}/agendar.html?p=nao-existe`);
  await p2.waitForSelector('.site-topo h1');
  checa((await texto(p2, 'h1')).includes('não encontrada'), 'slug inexistente → agenda não encontrada');

  checa(erros.length === 0, 'sem erros no console: ' + erros.join(' | '));
  await browser.close();
  relatorio('site-cliente');
})().catch((e) => { console.error(e); process.exit(1); });
