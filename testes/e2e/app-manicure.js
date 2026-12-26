// Testes do app da manicure (app.html direto, banco de demonstração no localStorage).
// Relógio fixo: terça, 22/12/2026, 09:30 em São Paulo, para os dados de exemplo ficarem previsíveis.
const { BASE, checa, abrir, clicar, esperarTexto, relatorio } = require('./_ajuda');

const AGORA = '2026-12-22T09:30:00-03:00';
// textContent (e não innerText) para não depender do CSS, ex.: ::first-letter em maiúscula
const txt = (f, s) => f.$eval(s, (el) => el.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const conta = (f, s) => f.$$eval(s, (els) => els.length);
const zap = (href) => new URL(href).searchParams.get('text');

async function view(p, titulo) {
  await p.waitForFunction((t) => document.querySelector('#titulo')?.textContent === t
    && !document.querySelector('#conteudo .carregando-bloco'), titulo, { timeout: 8000 });
}
async function ir(p, hash, titulo) {
  await p.evaluate((h) => { location.hash = h; }, hash);
  if (titulo) await view(p, titulo);
}
async function toastCom(p, trecho, timeout = 6000) {
  const h = await p.waitForFunction((t) => [...document.querySelectorAll('.toast')].find((x) => x.innerText.includes(t)), trecho, { timeout });
  return h.asElement();
}
const limparToasts = (p) => p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
async function folha(p, titulo) {
  const sel = `.folha-fundo.aberta .folha[aria-label="${titulo}"]`;
  await p.waitForSelector(sel, { timeout: 6000 });
  return sel;
}
const okConfirmar = (p) => clicar(p, '.folha-fundo.aberta .folha.pequena [data-r="1"]');
const semFolha = (p) => p.waitForFunction(() => !document.querySelector('.folha-fundo'), null, { timeout: 6000 });
const lerDB = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('agenda-manicure-demo-v1')));
const previa = (p, trecho) => esperarTexto(p, '#lote-previa', trecho);
async function erroDe(p, form, trecho) {
  // o erro aparece no próprio campo ou no fim do formulário
  await p.waitForFunction(([f, x]) => [...document.querySelectorAll(`${f} .erro-form, ${f} .erro-campo`)].some((e) => !e.hidden && e.textContent.includes(x)), [form, trecho], { timeout: 6000 });
  return true;
}
const nomesVisiveis = (p) => p.$$eval('.item-cliente:not([hidden]) .ic-txt strong', (ls) => ls.map((l) => l.childNodes[0].textContent.trim()));
const pillAt = (p) => txt(p, '.at-topo .pill');
async function cliqueCard(p, nome, escopo = '#conteudo') {
  await p.evaluate(([n, e]) => [...document.querySelectorAll(`${e} a.card-at`)].find((a) => a.querySelector('.at-nome')?.textContent === n).click(), [nome, escopo]);
}

(async () => {
  const { browser, ctx, erros } = await abrir({ agora: AGORA });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/app.html#hoje`);
  await view(p, 'Hoje');

  // ================= HOJE =================
  checa((await txt(p, '.ola-data')) === 'terça-feira, 22 de dezembro', 'Hoje: data por extenso no fuso de SP');
  checa((await txt(p, '.ola h2')) === 'Bom dia, Ana.', 'Hoje: saudação pela hora de SP, com o nome dela');
  checa((await txt(p, '.ola')).includes('Seus horários de hoje'), 'Hoje: subtítulo');
  const prim = await txt(p, '.proximo');
  checa(prim.includes('Atendimento de agora') && prim.includes('08:00') && prim.includes('Mariana Costa') && prim.includes('Diabetes'), 'Hoje: atendimento em destaque, com alerta: ' + prim);
  checa((await txt(p, '#bloco-hoje .bloco-sub')) === '2 atendimentos hoje · 1 horário livre', 'Hoje: contagem do dia: ' + await txt(p, '#bloco-hoje .bloco-sub'));
  const linha = await p.$$eval('.linha-tempo > *', (els) => els.map((e) => `${e.querySelector('.at-hora strong').textContent} ${(e.querySelector('.at-nome') || e.querySelector('.livre-txt')).textContent}`));
  checa(linha.join('|') === '11:00 Livre|14:00 Juliana Alves', 'Hoje: o resto do dia em ordem, sem repetir o destaque: ' + linha.join(' / '));
  const prox = await p.$$eval('#bloco-proximos .card-at', (cs) => cs.map((c) => `${c.querySelector('.at-dia')?.textContent} ${c.querySelector('.at-nome').textContent}`));
  checa(prox.length === 5 && prox[0] === 'Amanhã Patrícia Lima', 'Hoje: próximos atendimentos: ' + prox.join(' / '));
  checa((await txt(p, '#bloco-proximos .bloco-sub')) === '5 atendimentos nos próximos 7 dias', 'Hoje: contagem da semana');
  checa((await txt(p, '#bloco-proximos .card-at')).includes('Avisou mudança na saúde'), 'Hoje: aviso de mudança na saúde no cartão');
  checa((await txt(p, '.sino .badge')) === '2' && !(await p.$eval('.sino .badge', (b) => b.hidden)), 'sino com 2 avisos não lidos');

  // Agendar no horário livre de hoje (cliente já cadastrada)
  await clicar(p, '.card-livre [data-acao="agendar-slot"]');
  const fA = await folha(p, 'Agendar cliente');
  checa((await txt(p, `${fA} .resumo-linha strong`)) === 'terça-feira, 22 de dezembro' && (await txt(p, `${fA} .resumo-linha span`)) === '11:00 – 14:00', 'folha Agendar mostra o horário escolhido');
  await p.fill('#ag-busca', '0107');
  let esc = await p.$$eval('.escolha:not([hidden]) strong', (s) => s.map((x) => x.textContent));
  checa(esc.join() === 'Larissa Mendes', 'busca de cliente por dígitos do telefone');
  await p.fill('#ag-busca', 'PATRÍCIA');
  esc = await p.$$eval('.escolha:not([hidden]) strong', (s) => s.map((x) => x.textContent));
  checa(esc.join() === 'Patrícia Lima', 'busca de cliente com acento e maiúsculas');
  await p.fill('#ag-busca', '');
  await clicar(p, `${fA} [type=submit]`);
  checa(await erroDe(p, '#f-agendar', 'Escolha a cliente'), 'exige escolher a cliente');
  await p.fill('#ag-busca', 'larissa');
  await clicar(p, '.escolha:not([hidden]) input[name=ag-cliente]');
  await p.selectOption('#ag-servico', 'Manicure');
  await clicar(p, `${fA} [type=submit]`);
  let t = await toastCom(p, 'Agendado: Larissa Mendes, ter, 22/12 às 11:00.');
  let href = await t.$eval('a', (a) => a.href);
  checa(href.startsWith('https://wa.me/5511955550107?text='), 'toast traz link do WhatsApp da cliente');
  checa(zap(href) === 'Olá, Larissa! Seu horário no Studio Bella Unhas está confirmado: terça-feira, 22 de dezembro, às 11:00.\nEndereço: Rua das Flores, 120, sala 3 — Centro\nQualquer imprevisto, me avise por aqui. Até lá! 🤍', 'texto da confirmação no WhatsApp');
  await esperarTexto(p, '#bloco-hoje .bloco-sub', '3 atendimentos hoje · 0 horários livres');
  checa(!(await p.$('.card-livre [data-acao="agendar-slot"]')), 'Hoje atualiza: horário das 11:00 ocupado');
  checa((await txt(p, '.sino .badge')) === '2', 'agendamento feito pelo app não gera aviso');

  // ================= AGENDA =================
  await ir(p, '#agenda', 'Agenda');
  checa((await txt(p, '.cal-mes')) === 'dezembro 2026', 'Agenda abre no mês atual');
  checa(!!(await p.$('.cal-dia.sel.hoje[data-dia="2026-12-22"]')), 'Agenda abre com hoje selecionado');
  checa((await txt(p, '#dia-painel .dia-topo h3')) === 'terça-feira, 22 de dezembro', 'painel do dia: título');
  checa((await txt(p, '#dia-painel .dia-topo .sub')) === '3 agendados · 0 livres', 'painel do dia: contagem');
  checa(!!(await p.$('.legenda .m-ocup')) && !!(await p.$('.legenda .m-livre')), 'legenda do calendário');
  await clicar(p, '#cal-box .cal-dia[data-dia="2026-12-23"]');
  await esperarTexto(p, '#dia-painel h3', 'quarta-feira, 23 de dezembro');
  checa((await txt(p, '#dia-painel .dia-topo .sub')) === '1 agendado · 2 livres', 'selecionar outro dia: 1 agendado e 2 livres');
  checa(await p.$eval('.cal-dia[data-dia="2026-12-23"]', (b) => b.classList.contains('sel') && b.querySelectorAll('.m-ocup').length === 1 && b.querySelectorAll('.m-livre').length === 2), 'marcas do dia no calendário');
  await clicar(p, '#cal-box .cal-dia[data-dia="2026-12-16"]');
  await esperarTexto(p, '#dia-painel h3', '16 de dezembro');
  const painel16 = await txt(p, '#dia-painel');
  checa(painel16.includes('Beatriz Martins') && painel16.includes('Faltou') && painel16.includes('Horário não usado'), 'dia passado mostra falta e horários não usados');
  checa(!(await p.$('#dia-painel [data-acao="novo-horario"]')), 'dia passado não permite adicionar horário');
  await clicar(p, '#cal-box .cal-dia[data-dia="2026-12-27"]');
  await esperarTexto(p, '#dia-painel h3', 'domingo, 27 de dezembro');
  checa((await txt(p, '#dia-painel')).includes('Nenhum horário neste dia'), 'domingo sem horários');
  checa(!!(await p.$('#dia-painel [data-acao="novo-horario"]')) && !(await p.$('#dia-painel [data-acao="liberar-dia"]')), 'dia vazio: só "Adicionar horário"');
  await clicar(p, '#cal-box [data-acao="mes-prox"]');
  await esperarTexto(p, '.cal-mes', 'janeiro 2027');
  await view(p, 'Agenda');
  checa((await txt(p, '#dia-painel h3')) === 'sexta-feira, 1 de janeiro', 'mês seguinte abre no dia 1');
  checa((await txt(p, '#dia-painel .dia-topo .sub')) === '0 agendados · 3 livres', 'mês seguinte: horários livres do dia 1');
  await clicar(p, '#cal-box [data-acao="mes-ant"]');
  await esperarTexto(p, '.cal-mes', 'dezembro 2026');
  await view(p, 'Agenda');
  checa(!!(await p.$('.cal-dia.sel[data-dia="2026-12-22"]')), 'voltar ao mês atual seleciona hoje');

  // ================= MONTAR AGENDA =================
  await clicar(p, '[data-acao="montar-agenda"]');
  const fM = await folha(p, 'Montar agenda');
  checa(await p.$eval('#lote-p-semana', (i) => i.checked), 'Montar agenda: semana por padrão');
  checa((await p.inputValue('#lote-inicio')) === '2026-12-22', 'Montar agenda: começa hoje (fuso de SP)');
  const diasMarc = await p.$$eval('.pills.dias input:checked', (is) => is.map((i) => i.value).join(''));
  checa(diasMarc === '123456', 'Montar agenda: segunda a sábado marcados');
  checa((await txt(p, 'label[for="lote-d-1"]')) === 'Seg', 'Montar agenda: dias com inicial maiúscula');
  checa((await p.inputValue('#lote-dur')) === '180', 'Montar agenda: duração padrão 3h');
  const chips = () => p.$$eval('#lote-horas .chip-x', (cs) => cs.map((c) => c.textContent.trim()));
  checa((await chips()).join() === '08:00–11:00,11:00–14:00,14:00–17:00', 'Montar agenda: horários sugeridos 08, 11 e 14');
  await previa(p, 'Nenhum horário novo');
  checa((await txt(p, '#lote-previa')).includes('já existem') && await p.$eval('#lote-criar', (b) => b.disabled), 'semana atual já montada: nada a criar');
  await p.fill('#lote-inicio', '2027-01-19');
  await previa(p, '18 horários');
  checa((await txt(p, '#lote-previa')) === '18 horários em 6 dias, de 19/01 a 25/01.', 'prévia da semana: ' + await txt(p, '#lote-previa'));
  checa((await txt(p, '#lote-criar')) === 'Criar 18 horários', 'botão mostra quantos horários');
  await clicar(p, '#lote-p-quinzena');
  await previa(p, '39 horários');
  checa((await txt(p, '#lote-previa')) === '39 horários em 13 dias, de 19/01 a 02/02.', 'prévia da quinzena: ' + await txt(p, '#lote-previa'));
  await clicar(p, '#lote-p-mes');
  await previa(p, '81 horários');
  checa((await txt(p, '#lote-previa')) === '81 horários em 27 dias, de 19/01 a 18/02.', 'prévia do mês: ' + await txt(p, '#lote-previa'));
  for (const d of [2, 4, 6]) await clicar(p, `#lote-d-${d}`);
  await previa(p, '39 horários em 13 dias');
  checa(true, 'só segunda, quarta e sexta: 39 horários em 13 dias');
  await clicar(p, '#lote-sugerir');
  await previa(p, '52 horários');
  checa((await chips()).join() === '08:00–11:00,11:00–14:00,14:00–17:00,17:00–20:00', 'usar sugestão: 08, 11, 14 e 17');
  await clicar(p, '[data-rm-hora="17:00"]');
  await previa(p, '39 horários');
  checa((await chips()).length === 3, 'remover horário de início');
  await p.fill('#lote-nova-hora', '17:00');
  await clicar(p, '#lote-add');
  await previa(p, '52 horários');
  await clicar(p, '#lote-add');
  checa((await chips()).length === 4, 'adicionar o mesmo horário duas vezes não duplica');
  await p.fill('#lote-nova-hora', '15:00');
  await clicar(p, '#lote-add');
  await previa(p, 'serão pulados');
  checa((await txt(p, '#lote-aviso')).includes('ficam sobrepostos'), 'avisa horários sobrepostos');
  checa((await txt(p, '#lote-previa')).includes('52 horários') && (await txt(p, '#lote-previa')).includes('13 já existiam ou batem'), 'horário sobreposto é pulado: ' + await txt(p, '#lote-previa'));
  await clicar(p, '[data-rm-hora="15:00"]');
  await p.selectOption('#lote-dur', '120');
  await esperarTexto(p, '#lote-horas', '08:00–10:00');
  checa((await txt(p, '#lote-aviso')) === '', 'sem aviso de sobreposição com 2h');
  await p.selectOption('#lote-dur', '180');
  await previa(p, '52 horários em 13 dias, de 19/01 a 18/02.');
  await clicar(p, '#lote-criar');
  await toastCom(p, '52 horários criados! As clientes já podem agendar.');
  await semFolha(p);
  await esperarTexto(p, '.cal-mes', 'janeiro 2027');
  await view(p, 'Agenda');
  checa(!!(await p.$('.cal-dia.sel[data-dia="2027-01-19"]')), 'depois de criar, a agenda abre no início do período');
  let db = await lerDB(p);
  const temH = (iso) => db.horarios.some((h) => h.inicio === iso);
  checa(temH('2027-01-20T11:00:00.000Z') && temH('2027-01-20T20:00:00.000Z'), 'horários criados às 08:00 e 17:00 de São Paulo');
  checa(!temH('2027-01-19T11:00:00.000Z') && !temH('2027-01-21T11:00:00.000Z'), 'não cria em dias desmarcados');
  checa(db.horarios.filter((h) => h.inicio >= '2027-01-19' && h.inicio < '2027-02-20').length === 52, 'exatamente 52 horários no período');
  checa(db.horarios.filter((h) => h.inicio === '2027-01-20T11:00:00.000Z')[0].fim === '2027-01-20T14:00:00.000Z', 'cada horário dura 3h');
  // de novo, com o mesmo período: tudo já existe
  await clicar(p, '[data-acao="montar-agenda"]');
  await folha(p, 'Montar agenda');
  await p.fill('#lote-inicio', '2027-01-19');
  await clicar(p, '#lote-p-mes');
  for (const d of [2, 4, 6]) await clicar(p, `#lote-d-${d}`);
  await clicar(p, '#lote-sugerir');
  await previa(p, 'Nenhum horário novo');
  checa((await txt(p, '#lote-previa')).includes('já existem'), 'montar de novo o mesmo período pula os que já existem');
  await p.keyboard.press('Escape');
  await semFolha(p);

  // ================= HORÁRIO AVULSO, REMOVER, FECHAR DIA =================
  await clicar(p, '#cal-box [data-acao="mes-ant"]');
  await esperarTexto(p, '.cal-mes', 'dezembro 2026');
  await view(p, 'Agenda');
  await clicar(p, '#cal-box .cal-dia[data-dia="2026-12-27"]');
  await clicar(p, '#dia-painel [data-acao="novo-horario"]');
  const fH = await folha(p, 'Adicionar horário');
  checa((await txt(p, `${fH} .sub`)) === 'domingo, 27 de dezembro', 'Adicionar horário: dia certo');
  await p.fill('#h-ini', '09:00');
  await clicar(p, `${fH} [type=submit]`);
  await toastCom(p, 'Horário adicionado.');
  await semFolha(p); // espera a folha anterior sair do DOM (senão #h-ini/#f-horario acham a velha)
  await esperarTexto(p, '#dia-painel .dia-topo .sub', '0 agendados · 1 livre');
  checa((await txt(p, '#dia-painel .card-livre .at-hora strong')) === '09:00' && (await txt(p, '#dia-painel .card-livre .at-hora small')) === '12:00', 'horário avulso aparece no dia');
  db = await lerDB(p);
  checa(db.horarios.some((h) => h.inicio === '2026-12-27T12:00:00.000Z'), 'horário avulso gravado às 09:00 de SP');
  await clicar(p, '#dia-painel [data-acao="novo-horario"]');
  await folha(p, 'Adicionar horário');
  await p.fill('#h-ini', '10:00');
  await clicar(p, `${fH} [type=submit]`);
  checa(await erroDe(p, '#f-horario', 'bate com outro'), 'não deixa criar horário sobreposto');
  await p.keyboard.press('Escape');
  await semFolha(p);
  await clicar(p, '#cal-box .cal-dia[data-dia="2026-12-22"]');
  await clicar(p, '#dia-painel [data-acao="novo-horario"]');
  await folha(p, 'Adicionar horário');
  await p.fill('#h-ini', '08:00');
  await clicar(p, `${fH} [type=submit]`);
  checa(await erroDe(p, '#f-horario', 'já passou'), 'não deixa criar horário no passado');
  await p.keyboard.press('Escape');
  await semFolha(p);
  await clicar(p, '#cal-box .cal-dia[data-dia="2026-12-27"]');
  await clicar(p, '#dia-painel [data-acao="remover-slot"]');
  await toastCom(p, 'Horário removido.');
  await esperarTexto(p, '#dia-painel', 'Nenhum horário neste dia');
  checa(true, 'remover horário livre');
  await clicar(p, '#cal-box .cal-dia[data-dia="2026-12-23"]');
  await esperarTexto(p, '#dia-painel h3', '23 de dezembro');
  await clicar(p, '#dia-painel [data-acao="liberar-dia"]');
  const fF = await folha(p, 'Fechar este dia?');
  checa((await txt(p, `${fF} .folha-corpo`)) === 'Remove 2 horários livres de quarta-feira, 23 de dezembro. Atendimentos já marcados continuam.', 'confirmação de fechar o dia');
  await okConfirmar(p);
  await toastCom(p, 'Dia fechado para agendamentos.');
  await esperarTexto(p, '#dia-painel .dia-topo .sub', '1 agendado · 0 livres');
  checa(!(await p.$('#dia-painel [data-acao="liberar-dia"]')) && (await txt(p, '#dia-painel')).includes('Patrícia Lima'), 'fechar o dia mantém o atendimento marcado');

  // ================= AGENDAR CLIENTE NOVA =================
  await clicar(p, '#cal-box .cal-dia[data-dia="2026-12-25"]');
  await esperarTexto(p, '#dia-painel h3', '25 de dezembro');
  await clicar(p, '#dia-painel .card-livre [data-acao="agendar-slot"]');
  const fN = await folha(p, 'Agendar cliente');
  await clicar(p, '#ag-modo-n');
  checa(await p.$eval('[data-modo="nova"]', (d) => !d.hidden) && await p.$eval('[data-modo="existente"]', (d) => d.hidden), 'troca para "Nova cliente"');
  await clicar(p, `${fN} [type=submit]`);
  checa(await erroDe(p, '#f-agendar', 'Preencha este campo para continuar.'), 'nova cliente: exige nome');
  await p.fill('#ag-nome', 'Roberta Nova');
  await p.fill('#ag-tel', '1198');
  await clicar(p, `${fN} [type=submit]`);
  checa(await erroDe(p, '#f-agendar', 'Confira o telefone, com DDD.'), 'nova cliente: exige telefone válido');
  await p.fill('#ag-tel', '11955550101');
  await clicar(p, `${fN} [type=submit]`);
  checa(await erroDe(p, '#f-agendar', 'Já existe uma cliente com este telefone'), 'nova cliente: telefone repetido');
  await p.fill('#ag-tel', '11912345678');
  checa((await p.inputValue('#ag-tel')) === '(11) 91234-5678', 'máscara do telefone na folha');
  await p.selectOption('#ag-servico', 'Pé e mão');
  await p.fill('#ag-obs', 'Primeira vez');
  await clicar(p, `${fN} [type=submit]`);
  await toastCom(p, 'Agendado: Roberta Nova, sex, 25/12 às 08:00.');
  await esperarTexto(p, '#dia-painel .dia-topo .sub', '1 agendado · 2 livres');
  checa(true, 'agendar cliente nova num horário livre');
  db = await lerDB(p);
  const roberta = db.clientes.find((c) => c.nome === 'Roberta Nova');
  checa(roberta && roberta.origem === 'app' && !roberta.consentimento_em, 'cliente nova criada pelo app, sem ficha');
  checa(db.clientes.filter((c) => c.telefone === '11955550101').length === 1, 'telefone repetido não criou cliente');

  // ================= DETALHE DO ATENDIMENTO =================
  await ir(p, '#hoje', 'Hoje');
  await cliqueCard(p, 'Juliana Alves', '.linha-tempo');
  await view(p, 'Atendimento');
  checa(!(await p.$eval('.voltar', (b) => b.hidden)), 'detalhe mostra o botão Voltar');
  checa((await txt(p, '.at-topo h2')) === 'terça-feira, 22 de dezembro' && (await txt(p, '.at-intervalo')) === '14:00 – 17:00 (3h)', 'detalhe: dia e horário');
  checa((await txt(p, '.alertas-lista')).includes('Alergia') && (await txt(p, '.alertas-lista')).includes('Acetona e látex'), 'detalhe: alerta da ficha');
  checa((await txt(p, '.dados')).includes('Quero um tom vermelho bem fechado.') && (await txt(p, '.dados')).includes('Agendado pela cliente no site há 3 dias'), 'detalhe: recado e origem');
  const links = await p.$$eval('#conteudo a[href*="wa.me"]', (as) => Object.fromEntries(as.map((a) => [a.textContent.trim(), a.href])));
  checa(zap(links['Enviar confirmação no WhatsApp'] || 'http://x') === 'Olá, Juliana! Seu horário no Studio Bella Unhas está confirmado: terça-feira, 22 de dezembro, às 14:00.\nEndereço: Rua das Flores, 120, sala 3 — Centro\nQualquer imprevisto, me avise por aqui. Até lá! 🤍', 'WhatsApp: confirmação');
  checa(zap(links['Enviar lembrete'] || 'http://x') === 'Oi, Juliana! Passando para lembrar do seu horário hoje, às 14:00. Te espero! 🤍', 'WhatsApp: lembrete ("hoje")');
  checa((links.WhatsApp || '').startsWith('https://wa.me/5511955550102?text=Oi%2C%20Juliana!'), 'WhatsApp: conversa com a cliente');
  checa(!(await p.$('[data-status="concluido"]')), 'atendimento que não começou não tem "Marcar como atendida"');
  const idJu = await p.evaluate(() => location.hash.replace('#atendimento-', ''));
  await clicar(p, '[data-acao="at-cancelar"]');
  const fC = await folha(p, 'Cancelar este atendimento?');
  checa((await txt(p, `${fC} .folha-corpo`)) === 'Juliana Alves · ter, 22/12 às 14:00. O horário volta a ficar livre para outras clientes.', 'confirmação do cancelamento');
  await okConfirmar(p);
  t = await toastCom(p, 'Atendimento cancelado. Avise a cliente:');
  href = await t.$eval('a', (a) => a.href);
  checa(zap(href) === `Oi, Juliana. Precisei cancelar seu horário de terça-feira, 22 de dezembro, às 14:00. Me desculpe! Se quiser remarcar, escolha outro horário aqui: ${BASE}/agendar.html?p=demo`, 'WhatsApp: aviso de cancelamento com o link');
  await esperarTexto(p, '.at-topo .pill', 'Cancelado');
  checa((await txt(p, '#conteudo .aviso')).includes('Você cancelou este atendimento.'), 'detalhe cancelado explica quem cancelou');
  await limparToasts(p);
  await clicar(p, '[data-acao="at-status"][data-status="confirmado"]');
  t = await toastCom(p, 'Horário confirmado.');
  checa((await t.$eval('a', (a) => a.textContent).catch(() => '')) === 'Avisar no WhatsApp', 'reativar oferece avisar no WhatsApp');
  await esperarTexto(p, '.at-topo .pill', 'Confirmado');
  checa(true, 'reativar atendimento cancelado');

  // atendimento em andamento (Mariana, 08:00 de hoje)
  db = await lerDB(p);
  const mari = db.clientes.find((c) => c.nome === 'Mariana Costa');
  const idMari = db.agendamentos.find((a) => a.cliente_id === mari.id && a.inicio === '2026-12-22T11:00:00.000Z').id;
  await ir(p, '#atendimento-' + idMari, 'Atendimento');
  checa(!!(await p.$('[data-status="concluido"]')) && !!(await p.$('[data-status="faltou"]')), 'atendimento começado: "Marcar como atendida" e "Cliente faltou"');
  checa(!(await p.$('#conteudo a[href*="wa.me"].btn:not(.mini)')), 'atendimento começado não oferece lembrete nem confirmação');
  for (const [status, pill] of [['concluido', 'Concluído'], ['confirmado', 'Confirmado'], ['faltou', 'Faltou'], ['confirmado', 'Confirmado']]) {
    await clicar(p, `[data-acao="at-status"][data-status="${status}"]`);
    await esperarTexto(p, '.at-topo .pill', pill);
    checa(true, `mudar status para ${pill}`);
  }

  // reativar quando o horário já foi ocupado por outra
  await ir(p, '#atendimento-' + idJu, 'Atendimento');
  await clicar(p, '[data-acao="at-cancelar"]');
  await folha(p, 'Cancelar este atendimento?');
  await okConfirmar(p);
  await esperarTexto(p, '.at-topo .pill', 'Cancelado');
  await ir(p, '#hoje', 'Hoje');
  await clicar(p, '.card-livre [data-acao="agendar-slot"]');
  const fA2 = await folha(p, 'Agendar cliente');
  await p.fill('#ag-busca', 'camila');
  await clicar(p, '.escolha:not([hidden]) input[name=ag-cliente]');
  await clicar(p, `${fA2} [type=submit]`);
  await toastCom(p, 'Agendado: Camila Souza, ter, 22/12 às 14:00.');
  await ir(p, '#atendimento-' + idJu, 'Atendimento');
  await limparToasts(p);
  await clicar(p, '[data-acao="at-status"][data-status="confirmado"]');
  await toastCom(p, 'Esse horário acabou de ser reservado');
  checa((await pillAt(p)) === 'Cancelado', 'não reativa se o horário já foi ocupado');

  // ================= CLIENTES =================
  await ir(p, '#clientes', 'Suas clientes');
  checa((await txt(p, '#conta-clientes')) === '8 clientes', 'lista com 8 clientes');
  for (const [q, esperado, rotulo] of [
    ['patricia', 'Patrícia Lima', 'sem acento'], ['PATRÍCIA', 'Patrícia Lima', 'com acento'], ['beatriz mar', 'Beatriz Martins', 'nome e sobrenome'],
    ['0104', 'Fernanda Rocha', 'dígitos do telefone'], ['(11) 95555-0106', 'Beatriz Martins', 'telefone formatado'], ['zzz', '', 'sem resultado'],
  ]) {
    await p.fill('#busca-cliente', q);
    checa((await nomesVisiveis(p)).join() === esperado, `busca ${rotulo} ("${q}")`);
  }
  checa((await txt(p, '#conta-clientes')) === '0 encontradas', 'contador da busca');
  await p.fill('#busca-cliente', '');
  checa((await nomesVisiveis(p)).length === 8 && (await txt(p, '#conta-clientes')) === '8 clientes', 'limpar a busca mostra todas');
  const itemTxt = (nome) => p.evaluate((n) => [...document.querySelectorAll('.item-cliente')].find((a) => a.innerText.includes(n))?.innerText || '', nome);
  checa((await itemTxt('Larissa Mendes')).includes('nova') && (await itemTxt('Larissa Mendes')).includes('Próximo: ter, 22/12 às 11:00'), 'cliente nova do site com próximo horário');
  checa((await itemTxt('Roberta Nova')).includes('Próximo: sex, 25/12 às 08:00'), 'cliente criada no app com próximo horário');
  checa(await p.evaluate(() => [...document.querySelectorAll('.item-cliente')].find((a) => a.innerText.includes('Fernanda'))?.querySelector('.ic-alerta')?.textContent.trim() === '3'), 'contador de alertas na lista');

  // ================= FICHA DA CLIENTE =================
  await p.evaluate(() => [...document.querySelectorAll('.item-cliente')].find((a) => a.innerText.includes('Fernanda')).click());
  await view(p, 'Fernanda');
  checa((await txt(p, '.cliente-topo h2')) === 'Fernanda Rocha' && (await txt(p, '.cliente-topo .sub')) === '47 anos · nasceu em 22/01/1979', 'ficha: nome, idade e nascimento');
  const al = await p.$$eval('.alertas-lista .alerta-item', (as) => as.map((a) => a.innerText.replace(/\s+/g, ' ').trim()));
  checa(al.length === 3 && al.some((a) => a.includes('Circulação')) && al.some((a) => a.includes('Remédio contínuo') && a.includes('Losartana e anticoagulante')) && al.some((a) => a.includes('Doença diagnosticada') && a.includes('Hipertensão')), 'ficha: alertas de saúde: ' + al.join(' / '));
  checa((await txt(p, '.ficha')).includes('Você possui alguma doença diagnosticada?') && (await txt(p, '.ficha')).includes('Hipertensão'), 'ficha: respostas da anamnese');
  checa((await txt(p, '.ficha')).length > 0 && (await p.$$eval('.hist-item', (h) => h.length)) === 2, 'ficha: histórico de atendimentos');
  checa((await txt(p, '#conteudo')).includes('Preenchida pela cliente em'), 'ficha: data do preenchimento e autorização');
  checa(await p.$eval('#btn-obs', (b) => b.disabled), 'anotação: botão começa desativado');
  await p.fill('#obs-cliente', 'Usar lixa macia.');
  checa(!(await p.$eval('#btn-obs', (b) => b.disabled)), 'anotação: botão ativa ao digitar');
  await clicar(p, '#btn-obs');
  await toastCom(p, 'Anotação salva.');
  await p.waitForFunction(() => document.querySelector('#btn-obs').disabled);
  await p.fill('#obs-cliente', '');
  checa(!(await p.$eval('#btn-obs', (b) => b.disabled)), 'anotação: apagar o texto salvo ativa o botão de novo');
  await p.fill('#obs-cliente', 'Usar lixa macia.');
  checa(await p.$eval('#btn-obs', (b) => b.disabled), 'anotação: igual ao salvo desativa o botão');
  await p.reload();
  await view(p, 'Fernanda');
  checa((await p.inputValue('#obs-cliente')) === 'Usar lixa macia.', 'anotação continua salva depois de recarregar');
  // editar dados
  await clicar(p, '[data-acao="editar-cliente"]');
  const fE = await folha(p, 'Editar dados');
  checa((await p.inputValue('#cl-nome')) === 'Fernanda Rocha' && (await p.inputValue('#cl-tel')) === '(11) 95555-0104' && (await p.inputValue('#cl-nasc')) === '1979-01-22', 'editar dados: campos preenchidos');
  await p.fill('#cl-tel', '11955550101');
  await clicar(p, `${fE} [type=submit]`);
  checa(await erroDe(p, '#f-cliente', 'Já existe uma cliente com este telefone'), 'editar dados: telefone de outra cliente');
  await p.fill('#cl-tel', '11955550104');
  await p.fill('#cl-nome', 'Fernanda Rocha Lima');
  await p.fill('#cl-email', 'fer@exemplo.com');
  await p.fill('#cl-insta', '@ferlima');
  checa((await p.inputValue('#cl-prof')) === 'Cozinheira', 'editar dados: profissão da ficha');
  await p.fill('#cl-end', 'Rua Nova, 7');
  await clicar(p, `${fE} [type=submit]`);
  await toastCom(p, 'Dados atualizados.');
  await esperarTexto(p, '.cliente-topo h2', 'Fernanda Rocha Lima');
  const contatos = await txt(p, '.contatos');
  checa(contatos.includes('fer@exemplo.com') && contatos.includes('@ferlima') && !contatos.includes('@@'), 'editar dados: e-mail e Instagram');
  checa((await p.$$eval('.alertas-lista .alerta-item', (a) => a.length)) === 3 && (await p.inputValue('#obs-cliente')) === 'Usar lixa macia.', 'editar dados mantém ficha e anotação');
  const daFicha = await txt(p, '#conteudo section:has(> .ficha [class*=resumo]):last-of-type, #conteudo');
  checa(daFicha.includes('Rua Nova, 7') && daFicha.includes('Termo aceito por Fernanda Rocha Lima em'), 'ficha: endereço e termo aceito');
  // editar ficha
  await clicar(p, '[data-acao="editar-ficha"]');
  const fFi = await folha(p, 'Ficha de anamnese');
  checa(await p.$eval('#fa-doenca-0', (i) => i.checked) && (await p.inputValue('#fa-doenca_det')) === 'Hipertensão', 'editar ficha: respostas atuais marcadas');
  await clicar(p, 'label[for="fa-gestante-0"]');
  await clicar(p, 'label[for="fa-alergia-0"]');
  checa(await p.$eval(`${fFi} [data-det="alergia"]`, (d) => !d.hidden), 'editar ficha: detalhe aparece no Sim');
  await p.fill('#fa-alergia_det', 'Dipirona');
  await clicar(p, 'label[for="fa-circulacao-1"]');
  await clicar(p, `${fFi} [type=submit]`);
  await toastCom(p, 'Ficha salva.');
  await esperarTexto(p, '.alertas-lista', 'Dipirona');
  const al2 = await p.$$eval('.alertas-lista .alerta-item', (as) => as.map((a) => a.innerText.replace(/\s+/g, ' ').trim()));
  checa(al2.length === 4 && al2.some((a) => a.includes('Gestação')) && !al2.some((a) => a.includes('Circulação')), 'editar ficha: alertas atualizados: ' + al2.join(' / '));
  // excluir cliente
  await ir(p, '#cliente-' + roberta.id, 'Roberta');
  const zapFicha = await p.$eval('#conteudo .alerta-box, #conteudo section:nth-of-type(2)', (s) => s.querySelector('a[href*="wa.me"]')?.href || '');
  checa(zap(zapFicha || 'http://x') === `Oi, Roberta! Para eu te atender com todo cuidado, preencha sua ficha de cuidado por este link: ${BASE}/agendar.html?p=demo&ficha=1`, 'cliente sem ficha: link para preencher pelo WhatsApp');
  checa((await txt(p, '#conteudo')).includes('Cadastrada por você.'), 'cliente criada no app: origem');
  await clicar(p, '[data-acao="excluir-cliente"]');
  await folha(p, 'Excluir Roberta Nova?');
  await okConfirmar(p);
  await toastCom(p, 'Cliente excluída.');
  await view(p, 'Suas clientes');
  checa((await txt(p, '#conta-clientes')) === '7 clientes' && !(await nomesVisiveis(p)).includes('Roberta Nova'), 'excluir cliente');
  db = await lerDB(p);
  checa(!db.agendamentos.some((a) => a.cliente_id === roberta.id), 'excluir cliente apaga os atendimentos dela');

  // ================= AVISOS =================
  await clicar(p, '.sino');
  await view(p, 'Avisos');
  const avisos = await p.$$eval('.aviso-item', (as) => as.map((a) => ({ nl: a.classList.contains('nao-lida'), t: a.innerText.replace(/\s+/g, ' ') })));
  checa(avisos.length === 2 && avisos.every((a) => a.nl), 'Avisos: 2 não lidos');
  checa(avisos[0].t.includes('Nova reserva') && avisos[0].t.includes('Beatriz Martins · sáb, 26/12 às 11:00 · Pé e mão'), 'Avisos: texto com nome, dia e hora');
  await clicar(p, '[data-acao="ler-todas"]');
  await p.waitForFunction(() => !document.querySelector('.aviso-item.nao-lida'));
  checa(await p.$eval('.sino .badge', (b) => b.hidden), 'marcar todos como lidos zera o sino');
  db = await lerDB(p);
  checa(db.notificacoes.every((n) => n.lida), 'avisos marcados como lidos no banco');

  // ================= AJUSTES =================
  await ir(p, '#link', 'Meu link');
  checa((await txt(p, '#link-ag')) === `${BASE}/agendar.html?p=demo`, 'Meu link: endereço');
  const zapLink = await p.$eval('.link-cartao a[href^="https://wa.me/?text="]', (a) => a.href);
  checa(zap(zapLink).includes(`${BASE}/agendar.html?p=demo`), 'Meu link: enviar no WhatsApp');
  await clicar(p, '.topo a[href="#ajustes"]');
  await view(p, 'Ajustes');
  checa(await p.$eval('#aj-slug', (i) => i.readOnly), 'Ajustes: link fixo na demonstração');
  await p.fill('#aj-nome', 'Studio Bella Unhas & Spa');
  await p.fill('#aj-whats', '119555');
  await clicar(p, '#f-ajustes [type=submit]');
  checa(await erroDe(p, '#f-ajustes', 'Confira o telefone, com DDD.'), 'Ajustes: telefone inválido avisa no campo');
  await p.fill('#aj-whats', '11955550199');
  await p.fill('#aj-apelido', 'Bia');
  await p.fill('#aj-end', 'Av. Central, 500');
  await clicar(p, '#aj-servicos [data-serv="Pedicure"] button');
  await p.fill('#aj-novo-serv', 'Spa dos pés');
  await p.press('#aj-novo-serv', 'Enter');
  await p.fill('#aj-novo-serv', 'manicure');
  await clicar(p, '[data-acao="add-servico"]');
  const servs = await p.$$eval('#aj-servicos [data-serv]', (s) => s.map((x) => x.dataset.serv));
  checa(servs.join() === 'Pé e mão,Manicure,Esmaltação em gel,Molde F1,Molde russo,Blindagem,Pedicure premium,Reconstrução da unha do pé,Spa dos pés', 'Ajustes: remover e adicionar serviços (sem repetir): ' + servs.join());
  await clicar(p, '#aj-auto');
  await clicar(p, '#f-ajustes [type=submit]');
  await toastCom(p, 'Ajustes salvos.');
  await esperarTexto(p, '.topo-studio', 'Studio Bella Unhas & Spa');
  db = await lerDB(p);
  checa(db.profissional.nome === 'Studio Bella Unhas & Spa' && db.profissional.whatsapp === '11955550199' && db.profissional.confirmacao_automatica === false, 'Ajustes salvos no banco');
  await p.reload();
  await view(p, 'Ajustes');
  checa((await p.inputValue('#aj-nome')) === 'Studio Bella Unhas & Spa' && !(await p.$eval('#aj-auto', (i) => i.checked)) && (await p.inputValue('#aj-whats')) === '(11) 95555-0199', 'Ajustes continuam depois de recarregar');

  // site com confirmação manual: chega como pedido
  await ir(p, '#hoje', 'Hoje');
  checa((await txt(p, '.ola h2')) === 'Bom dia, Bia.', 'saudação usa o nome novo');
  const s = await ctx.newPage();
  await s.goto(`${BASE}/agendar.html?p=demo`);
  await s.waitForSelector('#f-servico');
  checa((await txt(s, '.site-topo h1')) === 'Studio Bella Unhas & Spa', 'site usa o nome novo');
  const entrarSite = async (tel, nasc) => {
    await clicar(s, '[data-acao="entrar"]');
    await s.waitForSelector('#f-entrar');
    await s.fill('#e-tel', tel);
    await s.fill('#e-nasc', nasc);
    await clicar(s, '#f-entrar [type=submit]');
    await s.waitForSelector('[data-acao="novo"]', { timeout: 8000 });
  };
  const agendarSite = async (servico, { esperar = '.sucesso' } = {}) => {
    await clicar(s, '[data-acao="novo"]');
    await s.waitForSelector('#f-servico');
    const ops = await s.$$eval('#f-servico input', (o) => o.map((x) => x.value));
    await clicar(s, `#f-servico input[value="${servico}"]`);
    await clicar(s, '#f-servico [type=submit]');
    await s.waitForSelector('.grade-horarios .horario', { timeout: 8000 });
    await clicar(s, '.grade-horarios .horario');
    await clicar(s, '#f-horario [type=submit]');
    await s.waitForSelector('#f-confirmar');
    await clicar(s, '#f-confirmar [type=submit]');
    await s.waitForSelector('.sucesso, #f-confirmar .erro-form:not([hidden])', { timeout: 10000 });
    if (!(await s.$(esperar))) throw new Error('resposta inesperada do site: ' + (await txt(s, '#corpo')));
    return ops;
  };
  await entrarSite('11955550105', '18/04/2001');
  const ops = await agendarSite('Spa dos pés');
  checa(ops.includes('Spa dos pés') && !ops.includes('Pedicure'), 'site mostra os serviços atualizados');
  checa((await txt(s, '.sucesso h2')) === 'Pedido enviado!', 'com confirmação manual, o site diz "Pedido enviado!"');
  t = await toastCom(p, 'Novo pedido de horário: Camila Souza · qui, 24/12 às 11:00 · Spa dos pés');
  checa(true, 'app recebe "Novo pedido de horário" com nome, dia e hora');
  await p.waitForFunction(() => document.querySelector('.sino .badge')?.textContent === '1');
  await esperarTexto(p, '#conteudo', 'Um pedido aguarda sua confirmação');
  checa((await txt(p, '.destaque-pend')).includes('Camila Souza') && (await txt(p, '.destaque-pend')).includes('Aguardando'), 'Hoje destaca o pedido aguardando');
  await t.$eval('button', (b) => b.click());
  await view(p, 'Atendimento');
  checa((await pillAt(p)) === 'Aguardando' && !!(await p.$('[data-status="confirmado"]')) && (await txt(p, '[data-acao="at-cancelar"]')) === 'Recusar', 'pedido: botões Confirmar e Recusar');
  await clicar(p, '[data-acao="at-status"][data-status="confirmado"]');
  await esperarTexto(p, '.at-topo .pill', 'Confirmado');
  checa(true, 'confirmar pedido');
  await s.reload();
  await s.waitForSelector('.meus-horarios');
  checa((await txt(s, '.meus-horarios')).includes('Confirmado'), 'cliente vê o pedido confirmado no site');
  // limite: a cliente já tem 3 horários futuros → o site recusa o 4º
  await agendarSite('Manicure', { esperar: '#f-confirmar .erro-form:not([hidden])' });
  await esperarTexto(s, '#f-confirmar .erro-form', 'já tem 3 horários');
  checa(true, 'site respeita o limite de 3 horários futuros por cliente');
  // cancela um pelo site (fica livre e a manicure é avisada) e pede de novo
  await s.reload();
  await s.waitForSelector('.meus-horarios');
  await clicar(s, '.meus-horarios [data-acao="cancelar"]');
  await clicar(s, '.folha-fundo.aberta .folha.pequena [data-r="1"]');
  await esperarTexto(s, 'body', 'Horário cancelado');
  await toastCom(p, 'Camila Souza');
  checa(true, 'cancelamento pela cliente chega no app');
  // segundo pedido, recusado a partir da lista de avisos
  await agendarSite('Manicure');
  await toastCom(p, 'Novo pedido de horário: Camila Souza');
  await ir(p, '#notificacoes', 'Avisos');
  const nl = await conta(p, '.aviso-item.nao-lida');
  await clicar(p, '.aviso-item.nao-lida');
  await view(p, 'Atendimento');
  checa((await txt(p, '.sino .badge').catch(() => '')) === String(nl - 1) || (nl === 1 && await p.$eval('.sino .badge', (b) => b.hidden)), 'abrir o aviso marca como lido');
  await clicar(p, '[data-acao="at-cancelar"]');
  await folha(p, 'Recusar este pedido?');
  await okConfirmar(p);
  await esperarTexto(p, '.at-topo .pill', 'Cancelado');
  checa(true, 'recusar pedido');
  // cancelamento pela cliente avisa o app
  await s.reload();
  await s.waitForSelector('.meus-horarios');
  await clicar(s, '.meu-horario [data-acao="cancelar"]');
  await s.waitForSelector('.folha [data-r="1"]');
  await clicar(s, '.folha [data-r="1"]');
  await toastCom(s, 'Horário cancelado');
  await toastCom(p, 'Reserva cancelada pela cliente: Camila Souza');
  checa(true, 'app recebe aviso de cancelamento pela cliente');
  await s.close();

  // ================= RESTAURAR DEMONSTRAÇÃO =================
  await ir(p, '#ajustes', 'Ajustes');
  await clicar(p, '.conta [data-acao="resetar-demo"]');
  await folha(p, 'Restaurar dados de exemplo?');
  await okConfirmar(p);
  await toastCom(p, 'Dados de exemplo restaurados.');
  await view(p, 'Hoje');
  db = await lerDB(p);
  checa((await txt(p, '.topo-studio')) === 'Studio Bella Unhas' && db.clientes.length === 7 && db.profissional.confirmacao_automatica === true, 'restaurar dados de exemplo');
  await p.waitForFunction(() => document.querySelector('.sino .badge')?.textContent === '2');
  checa(true, 'restaurar volta os 2 avisos');

  // ================= VOLTAR E LINKS DIRETOS =================
  await ir(p, '#clientes', 'Suas clientes');
  await p.evaluate(() => [...document.querySelectorAll('.item-cliente')].find((a) => a.innerText.includes('Mariana')).click());
  await view(p, 'Mariana');
  await clicar(p, '.hist-item');
  await view(p, 'Atendimento');
  await clicar(p, '[data-acao="voltar"]');
  await view(p, 'Mariana');
  await clicar(p, '[data-acao="voltar"]');
  await view(p, 'Suas clientes');
  checa(await p.$eval('.voltar', (b) => b.hidden) && (await p.$eval('.aba.ativa', (a) => a.dataset.aba)) === 'clientes', 'Voltar desempilha até a lista');
  await p.evaluate(() => [...document.querySelectorAll('.item-cliente')].find((a) => a.innerText.includes('Mariana')).click());
  await view(p, 'Mariana');
  await clicar(p, '.hist-item');
  await view(p, 'Atendimento');
  await p.goBack();
  await view(p, 'Mariana');
  await clicar(p, '[data-acao="voltar"]');
  await view(p, 'Suas clientes');
  checa(true, 'voltar do navegador + botão Voltar');
  db = await lerDB(p);
  const ju2 = db.clientes.find((c) => c.nome === 'Juliana Alves');
  const agJu = db.agendamentos.find((a) => a.cliente_id === ju2.id && a.inicio === '2026-12-22T17:00:00.000Z');
  const p3 = await ctx.newPage();
  await p3.goto(`${BASE}/app.html#atendimento-${agJu.id}`);
  await view(p3, 'Atendimento');
  checa((await txt(p3, '.cliente-linha strong')) === 'Juliana Alves' && !(await p3.$eval('.voltar', (b) => b.hidden)), 'link direto para o atendimento');
  await clicar(p3, '[data-acao="voltar"]');
  await view(p3, 'Hoje');
  checa(true, 'Voltar a partir de link direto vai para Hoje');
  const p4 = await ctx.newPage();
  await p4.goto(`${BASE}/app.html#cliente-${ju2.id}`);
  await view(p4, 'Juliana');
  checa(!(await p4.$eval('.voltar', (b) => b.hidden)), 'link direto para a ficha da cliente');
  await p4.close();
  await ir(p3, '#cliente-nao-existe', 'Cliente');
  checa((await txt(p3, '#conteudo')).includes('Cliente não encontrada'), 'cliente inexistente');
  await ir(p3, '#atendimento-nao-existe', 'Atendimento');
  checa((await txt(p3, '#conteudo')).includes('Atendimento não encontrado'), 'atendimento inexistente');
  await ir(p3, '#qualquer-coisa', 'Hoje');
  checa(true, 'endereço desconhecido abre Hoje');
  // erro de login do Supabase no endereço é tratado e limpo
  const p5 = await ctx.newPage();
  await p5.goto(`${BASE}/app.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`);
  await toastCom(p5, 'Este link expirou ou já foi usado');
  await view(p5, 'Hoje');
  checa(!p5.url().includes('error'), 'erro de link vencido: aviso e endereço limpo');

  checa(erros.length === 0, 'sem erros no console: ' + erros.join(' | '));
  await browser.close();
  relatorio('app-manicure');
})().catch((e) => { console.error(e); process.exit(1); });
