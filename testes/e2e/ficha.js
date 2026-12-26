// Testes da ficha: anotações de cada atendimento (modelo, unhas, Molde F1), histórico na cliente,
// serviços sugeridos, fichas preenchidas na versão anterior e toque real em todos os botões.
// Relógio fixo: terça, 22/12/2026, 09:30 em São Paulo.
const { BASE, checa, abrir, clicar, esperarTexto, relatorio, pausa } = require('./_ajuda');

const AGORA = '2026-12-22T09:30:00-03:00';
const CHAVE = 'agenda-manicure-demo-v1';
const txt = (f, s) => f.$eval(s, (el) => el.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const lerDB = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), CHAVE);
const semFolha = (p) => p.waitForFunction(() => !document.querySelector('.folha-fundo'), null, { timeout: 6000 });
async function ir(p, hash, titulo) {
  await p.evaluate((h) => { location.hash = h; }, hash);
  await p.waitForFunction((t) => document.querySelector('#titulo')?.textContent === t && !document.querySelector('#conteudo .carregando-bloco'), titulo, { timeout: 8000 });
}
const toast = (p, x) => p.waitForFunction((t) => [...document.querySelectorAll('.toast')].some((e) => e.innerText.includes(t)), x, { timeout: 6000 });

(async () => {
  const { browser, ctx, erros } = await abrir({ agora: AGORA, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/app.html#hoje`);
  await p.waitForSelector('.ola');
  let db = await lerDB(p);
  const ju = db.clientes.find((c) => c.nome === 'Juliana Alves');
  const agJu = db.agendamentos.filter((a) => a.cliente_id === ju.id).sort((a, b) => b.inicio.localeCompare(a.inicio));

  // ================= FICHA DO ATENDIMENTO =================
  await ir(p, '#atendimento-' + agJu[0].id, 'Atendimento');
  const bloco = await txt(p, '#ficha-atendimento');
  checa(bloco.includes('Quadrada · Longo · Vermelho fechado'), 'atendimento mostra o modelo que a cliente escolheu');
  checa(bloco.includes('Molde F1 em 19/12/2026: 3, 5, 7'), 'atendimento lembra o Molde F1 da última vez: ' + bloco);
  await p.click('[data-acao="editar-avaliacao"]');
  await p.waitForSelector('#f-avaliacao');
  const molde = () => p.$$eval('[name="av-molde"]:checked', (l) => l.map((x) => x.value).join());
  checa((await p.$$eval('[name="av-molde"]', (l) => l.map((x) => x.value).join())) === '00,0,1,2,3,4,5,6,7,8,9,10,11,12,13', 'Molde F1: tamanhos de 00 a 13');
  checa((await molde()) === '3,5,7' && (await p.inputValue('#av-molde_obs')).includes('Polegar justo'), 'Molde F1 já vem com o da última vez');
  checa((await p.inputValue('#av-unhas')) === '', 'estado das unhas começa em branco a cada atendimento');
  await p.click('label[for="av-molde-8"]'); // tamanho 7
  await p.click('label[for="av-molde-0"]'); // tamanho 00
  await p.click('label[for="av-formato-4"]');
  await p.fill('#av-unhas', 'Finas, com uma lasca no indicador.');
  await p.fill('#av-cuticulas', 'Ressecadas.');
  await p.fill('#av-gerais', 'Hidratar antes.');
  await p.click('button[form="f-avaliacao"]');
  await toast(p, 'Ficha do atendimento salva.');
  await semFolha(p);
  await esperarTexto(p, '#ficha-atendimento', 'Finas, com uma lasca no indicador.');
  const salvo = await txt(p, '#ficha-atendimento');
  checa(salvo.includes('Stiletto · Longo · Vermelho fechado') && salvo.includes('00, 3, 5') && salvo.includes('Ressecadas.') && salvo.includes('Hidratar antes.'), 'anotações salvas aparecem no atendimento');
  db = await lerDB(p);
  const um = db.agendamentos.find((a) => a.id === agJu[0].id), outro = db.agendamentos.find((a) => a.id === agJu[1].id);
  checa(um.avaliacao.molde.join() === '00,3,5' && outro.avaliacao.molde.join() === '3,5,7' && outro.preferencias.formato === 'Amêndoa', 'cada atendimento guarda a sua ficha: o anterior não muda');
  checa(db.clientes.find((c) => c.id === ju.id).anamnese.formato === 'Quadrada', 'a preferência da ficha não muda');
  await p.click('[data-acao="editar-avaliacao"]');
  await p.waitForSelector('#f-avaliacao');
  checa((await molde()) === '00,3,5' && !(await txt(p, '#f-avaliacao')).includes('já vem com'), 'editar de novo mostra o que foi salvo');
  await p.keyboard.press('Escape');
  await semFolha(p);

  // ================= NA FICHA DA CLIENTE =================
  await ir(p, '#cliente-' + ju.id, 'Juliana');
  const unhas = await txt(p, '#unhas-cliente');
  checa(unhas.includes('Anotado em 22/12/2026. Modelo: Stiletto · Longo · Vermelho fechado') && unhas.includes('00, 3, 5'), 'cliente: última anotação das unhas');
  checa((await txt(p, '.hist')).includes('Molde F1 · Amêndoa · Médio · Nude'), 'histórico mostra o modelo de cada visita');
  await ir(p, '#cliente-' + db.clientes.find((c) => c.nome === 'Mariana Costa').id, 'Mariana');
  checa(!(await p.$('#unhas-cliente')), 'sem anotações, o bloco não aparece');

  // cliente sem modelo no horário: usa a preferência da ficha
  const mari = db.clientes.find((c) => c.nome === 'Mariana Costa');
  await ir(p, '#atendimento-' + db.agendamentos.find((a) => a.cliente_id === mari.id).id, 'Atendimento');
  checa((await txt(p, '#ficha-atendimento')).includes('Amêndoa · Curto · Nude rosado (preferência da ficha)'), 'sem escolha no horário, mostra a preferência da ficha');

  // ================= SERVIÇOS SUGERIDOS =================
  await ir(p, '#ajustes', 'Ajustes');
  checa(!(await p.$('#aj-sugestoes')), 'com todos os procedimentos na lista, não sugere nada');
  await p.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)); d.profissional.servicos = ['Pé e mão', 'esmaltação em gel']; localStorage.setItem(k, JSON.stringify(d)); }, CHAVE);
  await p.reload();
  await p.waitForSelector('#aj-sugestoes');
  checa((await p.$$eval('.chip-mais', (l) => l.map((x) => x.textContent.trim()).join())) === 'Molde F1,Molde russo,Blindagem,Pedicure premium,Reconstrução da unha do pé', 'sugere só o que falta');
  while (await p.$('.chip-mais')) await p.click('.chip-mais');
  checa(!(await p.$('#aj-sugestoes')), 'sugestões somem depois de adicionar todas');
  await p.click('#f-ajustes [type=submit]');
  await toast(p, 'Ajustes salvos.');
  db = await lerDB(p);
  checa(db.profissional.servicos.join() === 'Pé e mão,esmaltação em gel,Molde F1,Molde russo,Blindagem,Pedicure premium,Reconstrução da unha do pé', 'serviços da ficha salvos');

  // ================= FICHA PREENCHIDA NA VERSÃO ANTERIOR =================
  const bia = db.clientes.find((c) => c.nome === 'Beatriz Martins');
  await p.evaluate(([k, id]) => {
    const d = JSON.parse(localStorage.getItem(k));
    d.clientes.find((c) => c.id === id).anamnese = { diabetes: 'Não', alergia: 'Não', pressao: 'Alta', anticoagulante: 'Sim', gestante: 'Grávida', micose: 'Tenho agora', formato: 'Amendoada', reacao: 'Sim', reacao_det: 'Coceira com cola', obs: 'Tenho medo de alicate.' };
    d.agendamentos.forEach((a) => { delete a.preferencias; delete a.avaliacao; });
    localStorage.setItem(k, JSON.stringify(d));
  }, [CHAVE, bia.id]);
  await p.reload();
  await ir(p, '#ficha-' + bia.id, 'Ficha');
  const al = await txt(p, '.alerta-box');
  checa(['Anticoagulante', 'Pressão', 'Alta', 'Gestação', 'Grávida', 'Micose', 'Reação a produto', 'Coceira com cola'].every((x) => al.includes(x)), 'ficha antiga: nenhum alerta se perde: ' + al);
  checa((await txt(p, '.ficha')).includes('Respostas da ficha anterior') && (await txt(p, '.ficha')).includes('Tenho medo de alicate.'), 'ficha antiga: respostas continuam visíveis');
  await p.click('[data-acao="editar-ficha"]');
  await p.waitForSelector('#f-ficha');
  checa(await p.$eval('#fa-gestante-0', (i) => i.checked) && await p.$eval('#fa-micose-0', (i) => i.checked) && await p.$eval('#fa-anticoagulante-0', (i) => i.checked) && await p.$eval('#fa-formato-2', (i) => i.checked), 'ficha antiga: abre para editar já convertida');
  checa(!(await p.$('[data-q="coracao"]')), 'perguntas antigas sem resposta não aparecem');
  await p.click('label[for="fa-anticoagulante-1"]');
  await p.click('label[for="fa-roer-1"]');
  await p.click('button[form="f-ficha"]');
  await toast(p, 'Ficha salva.');
  await semFolha(p);
  const nova = (await lerDB(p)).clientes.find((c) => c.id === bia.id).anamnese;
  checa(nova.anticoagulante === 'Não' && nova.pressao === 'Alta' && nova.gestante === 'Sim' && nova.gestante_det === 'Grávida' && nova.obs === 'Tenho medo de alicate.' && nova.roer === 'Às vezes' && nova.formato === 'Amêndoa', 'editar a ficha antiga não perde respostas');

  // ================= TOQUE REAL EM TODOS OS BOTÕES =================
  const foraDeAlcance = () => [...document.querySelectorAll('button, a[href], select, textarea, label')]
    .filter((e) => e.offsetParent && !e.closest('.mini.tema, .previa-site, [hidden]') && !e.disabled).map((e) => {
      e.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return t && (e.contains(t) || (t.contains(e) && t.tagName === 'LABEL')) && r.width >= 32 && r.height >= 16 ? '' : `${e.className || e.tagName} "${e.textContent.trim().slice(0, 25)}" ${Math.round(r.width)}x${Math.round(r.height)}`;
    }).filter(Boolean);
  await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  for (const h of ['hoje', 'agenda', 'clientes', 'fichas', 'link', 'aparencia', 'ajustes', 'notificacoes', `cliente-${ju.id}`, `ficha-${ju.id}`, `atendimento-${agJu[0].id}`]) {
    await p.evaluate((x) => { location.hash = x; }, h);
    await pausa(350);
    const r = await p.evaluate(foraDeAlcance);
    checa(!r.length, `#${h.split('-')[0]}: todos os botões recebem o toque: ${r.slice(0, 4).join(' | ')}`);
  }

  checa(erros.length === 0, 'sem erros no console: ' + erros.join(' | '));
  await browser.close();
  relatorio('ficha');
})().catch((e) => { console.error(e); process.exit(1); });
