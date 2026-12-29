// Testes do site de agendamento da cliente (agendar.html?p=demo, sem a ponte: banco local).
const { BASE, checa, abrir, clicar, esperarTexto, pausa, responderPasso, relatorio } = require('./_ajuda');

const URL_SITE = `${BASE}/agendar.html?p=demo`;
const texto = (f, s) => f.$eval(s, (el) => el.innerText).catch(() => '');

// erro no próprio campo ou no fim do formulário
const erro = (p, form, x) => p.waitForFunction(([f, t]) => [...document.querySelectorAll(`${f} .erro-form, ${f} .erro-campo`)].some((e) => !e.hidden && e.textContent.includes(t)), [form, x], { timeout: 6000 }).then(() => true, () => false);

/** Passos 1 e 2: serviço, dia e hora. */
async function escolherServicoEHora(p, servico = 'Pé e mão') {
  await p.waitForSelector('#f-servico');
  await clicar(p, `#f-servico input[value="${servico}"]`);
  await clicar(p, '#f-servico [type=submit]');
  await p.waitForSelector('.grade-horarios .horario', { timeout: 8000 });
  await clicar(p, '.grade-horarios .horario');
  await clicar(p, '#f-horario [type=submit]');
}
async function preencherDados(p, { nome = 'Ana Paula Teste', tel = '11987654321', nasc = '15041990' } = {}) {
  await p.waitForSelector('#cd-nome');
  await p.fill('#cd-nome', nome);
  await p.fill('#cd-tel', tel);
  await p.fill('#cd-nasc', nasc);
  await clicar(p, '#f-cadastro [type=submit]');
}
async function preencherFicha(p) {
  for (const q of ['doenca', 'roer', 'formato']) {
    await p.waitForSelector(`#f-cadastro [data-q="${q}"]`);
    if (q !== 'formato') await responderPasso(p);
    await clicar(p, '#f-cadastro [type=submit]');
  }
  await p.waitForSelector('#cd-verdade');
  for (const id of ['verdade', 'cuidados', 'autorizo', 'lgpd']) await clicar(p, '#cd-' + id);
  await clicar(p, '#f-cadastro [type=submit]');
}

// Relógio fixo num sábado à noite: o primeiro horário livre fica a mais de 24h, então dá para testar o cancelamento.
const SABADO = '2026-12-26T19:00:00-03:00';

(async () => {
  const { browser, ctx, erros } = await abrir({ viewport: { width: 390, height: 844 }, agora: process.env.AGORA || SABADO });
  const p = await ctx.newPage();
  const passoAtual = () => texto(p, '.passos .atual span');

  // ---------- passo 1: serviço ----------
  await p.goto(URL_SITE);
  await p.waitForSelector('#f-servico');
  checa((await texto(p, 'h1')).includes('Studio Bella Unhas'), 'site mostra o nome do studio');
  checa((await texto(p, '#corpo h2')) === 'Agende seu horário', 'título "Agende seu horário"');
  checa((await p.$$eval('.passos li span', (l) => l.map((x) => x.textContent))).join() === 'Serviço,Dia e hora,Seus dados' && (await passoAtual()) === 'Serviço', '3 passos, começando em Serviço');
  await clicar(p, '#f-servico [type=submit]');
  checa(await erro(p, '#f-servico', 'Escolha um serviço'), 'exige escolher o serviço');
  await clicar(p, '#f-servico input[value="Pé e mão"]');
  await clicar(p, '#f-servico [type=submit]');

  // ---------- passo 2: dia e hora ----------
  await p.waitForSelector('.grade-horarios .horario', { timeout: 8000 });
  checa((await passoAtual()) === 'Dia e hora', 'passo 2: Dia e hora');
  checa(!(await p.isVisible('.site-bio')), 'nos passos seguintes o topo encolhe');
  await clicar(p, '#f-horario [type=submit]');
  checa(await erro(p, '#f-horario', 'Escolha uma hora'), 'exige escolher a hora');
  checa((await p.$$('#cal-cliente .cal-dia:not([disabled])')).length > 0, 'calendário tem dias livres clicáveis');
  const diaSel = await p.$eval('#cal-cliente .cal-dia.sel', (b) => b.dataset.dia);
  checa(!!diaSel, 'primeiro dia livre já vem selecionado');
  const podeAvancar = await p.$eval('[data-acao="mes-prox"]', (b) => !b.disabled);
  checa(await p.$eval('[data-acao="mes-ant"]', (b) => b.disabled), 'não volta para antes do mês atual');
  if (podeAvancar) {
    const mes1 = await texto(p, '.cal-mes');
    await clicar(p, '[data-acao="mes-prox"]');
    await p.waitForFunction((m) => document.querySelector('.cal-mes').innerText !== m, mes1);
    checa((await p.$$('.grade-horarios .horario')).length > 0, 'no mês seguinte já seleciona dia com horário');
    await clicar(p, '[data-acao="mes-ant"]');
    await p.waitForFunction((m) => document.querySelector('.cal-mes').innerText === m, mes1);
    checa(true, 'volta o mês');
  }
  await clicar(p, '.grade-horarios .horario');
  checa((await p.$$('.horario.sel[aria-pressed="true"]')).length === 1, 'marca a hora escolhida');
  const dias = await p.$$eval('#cal-cliente .cal-dia:not([disabled])', (bs) => bs.map((b) => b.dataset.dia));
  if (dias.length > 1) {
    await clicar(p, `#cal-cliente .cal-dia[data-dia="${dias[1]}"]`);
    await p.waitForSelector(`#cal-cliente .cal-dia.sel[data-dia="${dias[1]}"]`);
    checa(!(await p.$('.horario.sel')), 'trocar o dia desmarca a hora');
  }
  // Voltar mantém o serviço
  await clicar(p, '#f-horario [data-acao="servico-voltar"]');
  await p.waitForSelector('#f-servico');
  checa(await p.$eval('#f-servico input[value="Pé e mão"]', (i) => i.checked), 'Voltar mantém o serviço escolhido');
  await clicar(p, '#f-servico [type=submit]');
  await p.waitForSelector('.grade-horarios .horario');
  await clicar(p, '.grade-horarios .horario');
  const hora = await texto(p, '.horario.sel strong');
  await clicar(p, '#f-horario [type=submit]');

  // ---------- passo 3: seus dados ----------
  await p.waitForSelector('#cd-nome');
  checa((await passoAtual()) === 'Seus dados', 'passo 3: Seus dados');
  checa((await texto(p, '.resumo-ag')).includes(hora) && (await texto(p, '.resumo-ag')).includes('Pé e mão'), 'mostra o serviço, o dia e a hora escolhidos');
  await clicar(p, '#f-cadastro [type=submit]');
  checa(await erro(p, '#f-cadastro', 'Preencha este campo para continuar.'), 'campo vazio');
  await p.fill('#cd-nome', 'Ana Paula Teste');
  await p.fill('#cd-tel', '1198765');
  await clicar(p, '#f-cadastro [type=submit]');
  checa(await erro(p, '#f-cadastro', 'Confira o telefone, com DDD.'), 'telefone inválido');
  checa((await p.$$('.erro-campo')).length === 1, 'só um aviso por vez');
  await p.fill('#cd-tel', '11987654321');
  checa((await p.inputValue('#cd-tel')) === '(11) 98765-4321', 'máscara do telefone');
  await p.fill('#cd-nasc', '31021990');
  checa((await p.inputValue('#cd-nasc')) === '31/02/1990', 'máscara da data');
  await clicar(p, '#f-cadastro [type=submit]');
  checa(await erro(p, '#f-cadastro', 'Confira a data'), 'data inexistente (31/02)');
  await p.fill('#cd-nasc', '15/04/2090');
  await clicar(p, '#f-cadastro [type=submit]');
  checa(await erro(p, '#f-cadastro', 'Confira a data'), 'data no futuro');
  await p.fill('#cd-nasc', '15041990');
  await p.fill('#cd-email', 'email-invalido');
  await clicar(p, '#f-cadastro [type=submit]');
  checa(await erro(p, '#f-cadastro', 'Confira o e-mail'), 'e-mail inválido');
  await p.fill('#cd-email', 'ana@exemplo.com');
  await p.fill('#cd-prof', 'Professora');
  await p.fill('#cd-end', 'Rua A, 10');
  await clicar(p, '#f-cadastro [type=submit]');

  // ---------- ficha de cuidado ----------
  await p.waitForSelector('[data-q="diabetes"]');
  checa((await texto(p, '#corpo h2')) === 'Sua ficha de cuidado' && (await texto(p, '#corpo')).includes('Responda com calma. Essas informações ajudam a cuidar bem de você.'), 'ficha: título e texto de apoio');
  checa((await texto(p, '.prog-txt')).includes('Parte 1 de 4'), 'ficha: parte 1 de 4');
  await clicar(p, '#f-cadastro [type=submit]');
  checa((await texto(p, '.erro-form')).includes('Faltam 9 perguntas'), 'exige as 9 respostas de saúde');
  checa((await p.$$('.q.falta')).length === 9, 'marca perguntas sem resposta');
  checa(await p.$eval('[data-det="alergia"]', (d) => d.hidden), 'detalhe da alergia escondido antes do Sim');
  await clicar(p, 'label[for="an-alergia-0"]');
  checa(await p.$eval('[data-det="alergia"]', (d) => !d.hidden), 'detalhe aparece ao responder Sim');
  await p.fill('#an-alergia_det', 'Esmalte com formol');
  checa(await p.$eval('[data-q="alergia"]', (q) => !q.classList.contains('falta')), 'tira a marca de falta ao responder');
  await responderPasso(p);
  await clicar(p, '#f-cadastro [type=submit]');
  await p.waitForSelector('[data-q="roer"]');
  checa((await texto(p, '.prog-txt')).includes('Parte 2 de 4') && (await texto(p, '.secao-ficha h3')) === 'Hábitos', 'ficha: parte 2 de 4, hábitos');

  // voltar mantém respostas
  await clicar(p, '[data-acao="passo-voltar"]');
  await p.waitForSelector('[data-q="diabetes"]');
  checa(await p.$eval('#an-alergia-0', (i) => i.checked), 'voltar mantém o Sim da alergia');
  checa((await p.inputValue('#an-alergia_det')) === 'Esmalte com formol', 'voltar mantém o detalhe');
  checa(await p.$eval('[data-det="alergia"]', (d) => !d.hidden), 'detalhe continua visível ao voltar');
  await clicar(p, '[data-acao="passo-voltar"]');
  await p.waitForSelector('#cd-nome');
  checa((await p.inputValue('#cd-nome')) === 'Ana Paula Teste' && (await p.inputValue('#cd-nasc')) === '15/04/1990' && (await p.inputValue('#cd-email')) === 'ana@exemplo.com' && (await p.inputValue('#cd-prof')) === 'Professora' && (await p.inputValue('#cd-end')) === 'Rua A, 10', 'voltar mantém os dados');
  await clicar(p, '#f-cadastro [type=submit]');
  await p.waitForSelector('[data-q="diabetes"]');

  // ---------- salvar e continuar depois ----------
  checa(!(await p.evaluate(() => localStorage.getItem('am-ficha-demo'))), 'a ficha não fica no aparelho sem a cliente pedir');
  await clicar(p, '[data-acao="salvar-depois"]');
  await p.waitForSelector('.sucesso');
  checa((await texto(p, '.sucesso')).includes('Sua ficha está guardada') && (await texto(p, '.sucesso')).includes('ainda não foi reservado'), 'avisa que guardou e que o horário não está reservado');
  await p.close();
  const q = await ctx.newPage(); // fechou a aba e abriu o link de novo
  await q.goto(URL_SITE);
  await q.waitForSelector('.ficha-guardada');
  checa(true, 'ao abrir o link de novo, oferece continuar a ficha');
  checa(await q.$eval('#f-servico input[value="Pé e mão"]', (i) => i.checked), 'lembra o serviço escolhido');
  await clicar(q, '.ficha-guardada [data-acao="cadastro"]');
  await q.waitForSelector('[data-q="diabetes"]');
  checa((await q.inputValue('#an-alergia_det')) === 'Esmalte com formol', 'continua de onde parou');
  await clicar(q, '#f-cadastro [type=submit]');
  await q.waitForSelector('[data-q="roer"]');
  await clicar(q, 'label[for="an-gel-0"]');
  await q.fill('#an-gel_det', '1 ano');
  await responderPasso(q);
  await clicar(q, '#f-cadastro [type=submit]');
  await q.waitForSelector('[data-q="formato"]');
  checa((await q.$$('.pills.desenhos .unha')).length === 6, 'preferências: 6 formatos com desenho');
  await q.click('label[for="an-formato-0"]');
  await q.click('label[for="an-formato-0"]');
  checa(!(await q.$('[name="an-formato"]:checked')), 'tocar de novo desmarca a opção');
  await q.click('label[for="an-formato-2"]');
  await q.click('label[for="an-comprimento-1"]');
  await q.fill('#an-cor', 'Nude rosado');
  await clicar(q, '#f-cadastro [type=submit]');
  await q.waitForSelector('#cd-verdade');
  checa((await texto(q, '.secao-ficha h3')) === 'Termo de ciência e autorização' && (await q.$$('[name=termo]')).length === 4 && !(await q.$('[name=termo]:checked')), 'termo com 4 itens, nenhum já marcado');
  checa((await texto(q, '.assinatura')).includes('Ana Paula Teste'), 'assinatura com o nome dela');
  checa((await texto(q, '#f-cadastro [type=submit]')) === 'Enviar ficha', 'última parte: botão "Enviar ficha"');
  await clicar(q, '#f-cadastro [type=submit]');
  checa(await erro(q, '#f-cadastro', 'marque todos os itens'), 'exige o termo');
  for (const id of ['verdade', 'cuidados', 'autorizo']) await clicar(q, '#cd-' + id);
  await clicar(q, '#f-cadastro [type=submit]');
  checa(await erro(q, '#f-cadastro', 'marque todos os itens'), 'exige o consentimento LGPD também');
  await clicar(q, '#cd-lgpd');
  await clicar(q, '#f-cadastro [type=submit]');
  await esperarTexto(q, '.toasts', 'Ficha enviada. Obrigada!');
  checa(!(await q.evaluate(() => localStorage.getItem('am-ficha-demo') || sessionStorage.getItem('am-rascunho-demo'))), 'apaga a ficha do aparelho depois de enviar');

  // sem horário escolhido (abriu de novo) → escolhe e confirma
  await q.waitForSelector('.grade-horarios .horario', { timeout: 8000 });
  await clicar(q, '.grade-horarios .horario');
  await clicar(q, '#f-horario [type=submit]');
  await q.waitForSelector('#f-confirmar');
  checa(!(await q.$('[name=cf-mudou]')), 'recém-cadastrada não vê a pergunta "mudou a saúde"');
  checa((await texto(q, '#f-confirmar')).includes('Ana Paula Teste') && (await texto(q, '#f-confirmar [type=submit]')) === 'Confirmar agendamento', 'confirmação com o nome dela');
  await q.fill('#cf-obs', 'Quero francesinha');
  const guardada = await q.evaluate(() => JSON.parse(localStorage.getItem('agenda-manicure-demo-v1')).clientes.find((c) => c.nome === 'Ana Paula Teste').anamnese);
  checa(guardada.alergia_det === 'Esmalte com formol' && guardada.gel_det === '1 ano' && guardada.profissao === 'Professora' && guardada.endereco === 'Rua A, 10' && guardada.termo === '1' && guardada.formato === 'Amêndoa', 'a ficha inteira chega na manicure');
  // modelo das unhas: vem da ficha e pode mudar só neste horário
  checa((await texto(q, '#modelo-texto')) === 'Amêndoa · Médio · Nude rosado' && !(await q.isVisible('#modelo-campos')), 'modelo já vem com a preferência da ficha');
  await q.click('[data-acao="mudar-modelo"]');
  await q.click('label[for="md-formato-3"]');
  checa((await texto(q, '#modelo-texto')) === 'Bailarina · Médio · Nude rosado', 'mudar o modelo atualiza o resumo');
  // alguém reserva esse horário no mesmo instante → volta para o passo 2
  await q.evaluate(() => {
    const k = 'agenda-manicure-demo-v1', db = JSON.parse(localStorage.getItem(k));
    sessionStorage.setItem('antes', JSON.stringify(db));
  });
  const ocupar = await ctx.newPage();
  await ocupar.goto(URL_SITE);
  await ocupar.evaluate(() => {
    const k = 'agenda-manicure-demo-v1', db = JSON.parse(localStorage.getItem(k));
    const ativos = new Set(db.agendamentos.filter((a) => ['pendente', 'confirmado'].includes(a.status)).map((a) => a.horario_id));
    const min = Date.now() + db.profissional.antecedencia_min_horas * 36e5;
    const h = db.horarios.filter((x) => !ativos.has(x.id) && new Date(x.inicio) > min).sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
    db.agendamentos.push({ id: 'ocupou', profissional_id: db.profissional.id, cliente_id: db.clientes[0].id, horario_id: h.id, inicio: h.inicio, fim: h.fim, servico: 'Manicure', observacoes: '', mudanca_saude: '', status: 'confirmado', origem: 'app', criado_em: new Date().toISOString() });
    localStorage.setItem(k, JSON.stringify(db));
  });
  await ocupar.close();
  await clicar(q, '#f-confirmar [type=submit]');
  await esperarTexto(q, '.toasts', 'Esse horário acabou de ser reservado. Escolha outro, por favor.');
  await q.waitForSelector('.grade-horarios .horario');
  checa(!(await q.$('.horario.sel')), 'horário ocupado: avisa e volta para escolher outro');
  const continuaModelo = async () => (await texto(q, '#modelo-texto')) === 'Bailarina · Médio · Nude rosado';
  await clicar(q, '.grade-horarios .horario');
  await clicar(q, '#f-horario [type=submit]');
  await q.waitForSelector('#f-confirmar');
  checa(await continuaModelo(), 'o modelo escolhido continua depois de trocar a hora');
  await clicar(q, '#f-confirmar [type=submit]');
  await q.waitForSelector('.sucesso', { timeout: 6000 });
  const banco = await q.evaluate(() => JSON.parse(localStorage.getItem('agenda-manicure-demo-v1')));
  const cli = banco.clientes.find((c) => c.nome === 'Ana Paula Teste');
  checa(banco.agendamentos.find((a) => a.cliente_id === cli.id).preferencias.formato === 'Bailarina' && cli.anamnese.formato === 'Amêndoa', 'o modelo vale só para este horário; a ficha não muda');
  const fim = await texto(q, '.sucesso');
  checa(fim.includes('Horário agendado!') && /Te esperamos (no|na) .+, às \d\d:\d\d\. 🤍/.test(fim), 'mensagem final: ' + fim.split('\n').slice(0, 3).join(' '));
  const gcal = await q.$eval('.sucesso a[href*="calendar.google.com"]', (a) => a.href);
  checa(/dates=\d{8}T\d{6}Z%2F\d{8}T\d{6}Z/.test(gcal), 'link do Google Agenda com datas');
  const zap = await q.$eval('.sucesso a[href*="wa.me"]', (a) => a.href);
  checa(zap.startsWith('https://wa.me/5511955550100?text='), 'link do WhatsApp da manicure');
  await continuar(q, ctx, browser, erros);
})().catch((e) => { console.error(e); process.exit(1); });

async function continuar(p, ctx, browser, erros) {
  // meus horários
  await clicar(p, '.sucesso [data-acao="inicio"]');
  await p.waitForSelector('.meus-horarios');
  checa((await texto(p, 'h2')).includes('Olá, Ana'), 'saudação pelo primeiro nome');
  checa((await p.$$('.meu-horario')).length === 1 && (await texto(p, '.meu-horario')).includes('Pé e mão'), 'mostra o horário marcado, com o serviço');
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
  await p.waitForSelector('#f-servico');
  checa(true, 'sair volta para o início');

  // ---------- telefone já cadastrado no cadastro novo ----------
  await escolherServicoEHora(p, 'Manicure');
  await preencherDados(p, { nome: 'Outra Pessoa', tel: '11955550101', nasc: '01011990' });
  await preencherFicha(p);
  await p.waitForSelector('#f-entrar');
  checa((await p.inputValue('#e-tel')) === '(11) 95555-0101', 'telefone já cadastrado → entrar com telefone preenchido');
  checa((await texto(p, '.aviso')).includes('já tem cadastro'), 'avisa que já tem cadastro');

  // ---------- entrar (o horário escolhido continua) ----------
  await clicar(p, '#f-entrar [type=submit]');
  checa(await erro(p, '#f-entrar', 'Preencha este campo para continuar.'), 'entrar: exige a data');
  await p.fill('#e-nasc', '12031988');
  await clicar(p, '#f-entrar [type=submit]');
  await p.waitForSelector('#f-confirmar', { timeout: 8000 });
  checa((await texto(p, '#f-confirmar')).includes('Mariana Costa') && (await texto(p, '.resumo-ag')).includes('Manicure'), 'depois de entrar, vai direto para confirmar o horário escolhido');
  checa(!!(await p.$('[name=cf-mudou]')), 'cliente antiga vê a pergunta "mudou a saúde"');
  checa(!(await p.evaluate(() => sessionStorage.getItem('am-rascunho-demo') || localStorage.getItem('am-ficha-demo'))), 'ao entrar, apaga do aparelho as respostas da ficha');
  await clicar(p, 'label[for="cf-mudou-s"]');
  checa(await p.$eval('#cf-mudou-det', (d) => !d.hidden), 'campo de mudança aparece ao responder Sim');
  await clicar(p, '#f-confirmar [type=submit]');
  checa(await erro(p, '#f-confirmar', 'Preencha este campo para continuar.'), 'exige descrever a mudança');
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
    await clicar(p, '[data-acao="novo"]');
    await escolherServicoEHora(p, 'Manicure');
    await p.waitForSelector('#f-confirmar');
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

  // ---------- link só da ficha (mensagem de WhatsApp da manicure) ----------
  const pf = await ctx.newPage();
  await pf.goto(`${URL_SITE}&ficha=1`);
  await pf.waitForSelector('#cd-nome');
  checa(!(await pf.$('.passos')), 'link da ficha abre direto nos dados, sem os passos do agendamento');
  await preencherDados(pf, { nome: 'Só Ficha', tel: '11944443333', nasc: '02021992' });
  await preencherFicha(pf);
  await esperarTexto(pf, '#corpo', 'Olá, Só');
  checa((await texto(pf, '#corpo')).includes('não tem horários marcados'), 'depois da ficha, mostra os horários dela');
  await pf.close();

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
}
