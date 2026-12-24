// Site de agendamento da cliente: cadastro único com ficha de anamnese,
// escolha do horário entre os que a manicure liberou e confirmação.
import { carregarApi, MODO, CONFIG, mensagemErro, avisarDemo } from './api.js';
import { $, $$, icone, toast, confirmar, comCarregando, carregandoHTML, calendarioHTML } from './ui.js';
import {
  esc, FUSO_PADRAO, pad, hojeChave, chaveDia, horaTexto, paraInstante, somarDias, diaLongo, diaAmigavel,
  intervaloTexto, duracaoTexto, formatarTelefone, mascaraTelefone, mascaraData, linkWhatsApp, primeiroNome,
  telefoneValido, normalizarTelefone, lerData,
} from './util.js';
import { SECOES, formHTML, ligarForm, lerForm, marcarFaltando } from './anamnese.js';

const raiz = document.getElementById('raiz');
const params = new URLSearchParams(location.search);
const SLUG = (params.get('p') || CONFIG.SLUG_PADRAO || (MODO === 'demo' ? 'demo' : '')).trim().toLowerCase();
const K_TOKEN = `am-cliente-${SLUG}`;
const K_RASCUNHO = `am-rascunho-${SLUG}`;
const S = {
  api: null, perfil: null, token: null, sessao: null,
  livres: [], mes: null, dia: null, escolhido: null, recemCadastrada: false,
  cad: { passo: 1, dados: {}, anamnese: {} }, memoria: {},
};
const tz = () => S.perfil?.fuso || FUSO_PADRAO;
const PASSOS = [{ id: 'dados', titulo: 'Seus dados' }, ...SECOES.map((s) => ({ id: s.id, titulo: s.titulo }))];

// armazenamento tolerante (alguns navegadores bloqueiam)
const loja = (tipo) => ({
  get(k) { try { return window[tipo].getItem(k); } catch { return S.memoria[tipo + k] ?? null; } },
  set(k, v) { try { window[tipo].setItem(k, v); } catch { S.memoria[tipo + k] = v; } },
  del(k) { try { window[tipo].removeItem(k); } catch { delete S.memoria[tipo + k]; } },
});
const local = loja('localStorage'), sessao = loja('sessionStorage');

// =====================================================================
async function iniciar() {
  raiz.innerHTML = carregandoHTML('Abrindo a agenda…');
  if (!SLUG) return telaErro('Link incompleto', 'Peça para a sua manicure o link de agendamento dela.');
  try {
    S.api = await carregarApi();
    S.perfil = await S.api.perfilPublico(SLUG);
  } catch (e) {
    console.error(e);
    return telaErro('Não foi possível abrir', mensagemErro(e));
  }
  if (!S.perfil) return telaErro('Agenda não encontrada', 'Confira se o link está completo ou peça um novo para a sua manicure.');
  document.title = `Agendar horário · ${S.perfil.nome}`;
  try { S.cad = { ...S.cad, ...JSON.parse(sessao.get(K_RASCUNHO) || '{}') }; } catch { /* rascunho inválido */ }
  montarCasca();
  S.token = local.get(K_TOKEN);
  if (S.token) await carregarSessao();
  telaInicio();
}

async function carregarSessao() {
  try {
    S.sessao = await S.api.sessaoCliente(SLUG, S.token);
    if (!S.sessao) { local.del(K_TOKEN); S.token = null; }
  } catch (e) { console.error(e); S.sessao = null; }
}

function telaErro(titulo, texto) {
  raiz.innerHTML = `<div class="site"><header class="site-topo"><div class="site-topo-in"><span class="site-marca">${icone('esmalte')}</span><h1>${esc(titulo)}</h1><p class="site-bio">${esc(texto)}</p></div></header></div>`;
}

function montarCasca() {
  const p = S.perfil;
  const zap = linkWhatsApp(p.whatsapp, 'Oi! Vim pelo site de agendamento.');
  raiz.innerHTML = `<div class="site">
    <header class="site-topo">
      <div class="site-topo-in">
        <span class="site-marca">${icone('esmalte')}</span>
        <p class="site-pre">Agendamento online</p>
        <h1>${esc(p.nome)}</h1>
        ${p.bio ? `<p class="site-bio">${esc(p.bio)}</p>` : ''}
        <p class="site-info">
          ${p.endereco ? `<span>${icone('pin')}${esc(p.endereco)}</span>` : ''}
          <span>${icone('hoje')}Atendimentos de ${esc(duracaoTexto(p.duracao_padrao || 180))}</span>
        </p>
      </div>
    </header>
    <main class="site-corpo" id="corpo" tabindex="-1"></main>
    <footer class="site-rodape">
      ${zap ? `<a href="${esc(zap)}" target="_blank" rel="noopener">${icone('whats')}Dúvidas? Fale com a manicure: ${esc(formatarTelefone(p.whatsapp))}</a>` : ''}
      <p>Seus dados ficam guardados com segurança e só a manicure tem acesso.</p>
    </footer>
  </div>`;
}

function mostrar(html, foco = true) {
  const c = $('#corpo');
  c.innerHTML = html;
  if (foco) {
    c.focus({ preventScroll: true });
    (c.querySelector('h2') || c).scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

function erroForm(form, texto) {
  const p = form.querySelector('.erro-form');
  if (p) { p.textContent = texto; p.hidden = !texto; if (texto) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  else if (texto) toast(texto, { tipo: 'erro' });
}

// =====================================================================
//  INÍCIO
// =====================================================================
function telaInicio() {
  if (S.sessao) return telaMeusHorarios();
  const dica = MODO === 'demo' ? `<p class="dica-demo">Demonstração: faça um cadastro de teste e agende. O aviso chega no app da manicure na hora.</p>` : '';
  mostrar(`
    <section class="cartao boas-vindas">
      <h2>Agende seu horário</h2>
      <p class="sub">No primeiro acesso você preenche uma ficha rápida sobre sua saúde e suas unhas. É só uma vez: nas próximas, é só escolher o horário.</p>
      <div class="opcoes">
        <button type="button" class="opcao principal" data-acao="cadastro">
          <span class="op-ic">${icone('usuario')}</span>
          <span><strong>É minha primeira vez</strong><small>Fazer cadastro e ficha (cerca de 3 minutos)</small></span>
          ${icone('dir')}
        </button>
        <button type="button" class="opcao" data-acao="entrar">
          <span class="op-ic">${icone('agenda')}</span>
          <span><strong>Já tenho cadastro</strong><small>Entrar com telefone e data de nascimento</small></span>
          ${icone('dir')}
        </button>
      </div>
      ${dica}
    </section>`, false);
}

function telaMeusHorarios() {
  const agora = Date.now();
  const lim = (S.perfil.cancelamento_min_horas || 0) * 36e5;
  const futuros = (S.sessao.agendamentos || []).filter((a) => new Date(a.fim).getTime() > agora && a.status !== 'cancelado');
  const item = (a) => {
    const k = chaveDia(a.inicio, tz());
    const podeCancelar = ['pendente', 'confirmado'].includes(a.status) && new Date(a.inicio).getTime() - agora >= lim;
    return `<li class="meu-horario">
      <div class="mh-data"><strong>${esc(diaAmigavel(k, tz()))}</strong><span>${esc(diaLongo(k))}</span></div>
      <div class="mh-hora">${intervaloTexto(a.inicio, a.fim, tz())}${a.servico ? ` · ${esc(a.servico)}` : ''}</div>
      <div class="mh-rodape">
        <span class="pill st-${a.status}">${a.status === 'pendente' ? 'Aguardando confirmação' : a.status === 'confirmado' ? 'Confirmado' : esc(a.status)}</span>
        ${podeCancelar ? `<button type="button" class="btn-link perigo-txt" data-acao="cancelar" data-id="${esc(a.id)}">Cancelar</button>`
          : ['pendente', 'confirmado'].includes(a.status) ? `<small class="sub">Para cancelar, fale com a manicure</small>` : ''}
      </div>
    </li>`;
  };
  mostrar(`
    <section class="cartao">
      <h2>Olá, ${esc(primeiroNome(S.sessao.nome))}!</h2>
      ${futuros.length ? `<p class="sub">Seus próximos horários:</p><ul class="meus-horarios">${futuros.map(item).join('')}</ul>`
        : '<p class="sub">Você não tem horários marcados.</p>'}
      <button type="button" class="btn largo" data-acao="agendar">${icone('agenda')}Agendar ${futuros.length ? 'outro' : 'um'} horário</button>
      <p class="nao-sou">Não é ${esc(primeiroNome(S.sessao.nome))}? <button type="button" class="btn-link" data-acao="sair">Entrar com outro cadastro</button></p>
    </section>`, false);
}

// =====================================================================
//  ENTRAR (já tem cadastro)
// =====================================================================
function telaEntrar(telefone = '', aviso = '') {
  mostrar(`
    <section class="cartao">
      <button type="button" class="btn-link voltar-link" data-acao="inicio">${icone('esq')}Voltar</button>
      <h2>Entrar</h2>
      <p class="sub">Use o WhatsApp e a data de nascimento que você informou no cadastro.</p>
      ${aviso ? `<p class="aviso">${esc(aviso)}</p>` : ''}
      <form id="f-entrar" class="form" novalidate>
        <label class="campo"><span>WhatsApp</span><input id="e-tel" inputmode="tel" autocomplete="tel" placeholder="(11) 98765-4321" value="${esc(mascaraTelefone(telefone))}"></label>
        <label class="campo"><span>Data de nascimento</span><input id="e-nasc" inputmode="numeric" autocomplete="bday" placeholder="DD/MM/AAAA" maxlength="10"></label>
        ${MODO === 'demo' ? '<p class="dica-demo">Na demonstração, experimente (11) 95555-0101 e 12/03/1988.</p>' : ''}
        <p class="erro-form" hidden></p>
        <button type="submit" class="btn largo">Entrar</button>
      </form>
      <p class="nao-sou">Ainda não tem cadastro? <button type="button" class="btn-link" data-acao="cadastro">Fazer agora</button></p>
    </section>`);
  const form = $('#f-entrar');
  form.querySelector('#e-tel').addEventListener('input', (e) => { e.target.value = mascaraTelefone(e.target.value); });
  form.querySelector('#e-nasc').addEventListener('input', (e) => { e.target.value = mascaraData(e.target.value); });
  form.querySelector(telefone ? '#e-nasc' : '#e-tel').focus();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    erroForm(form, '');
    const tel = form.querySelector('#e-tel').value, nasc = lerData(form.querySelector('#e-nasc').value);
    if (!telefoneValido(tel)) return erroForm(form, 'Digite o WhatsApp com DDD.');
    if (!nasc) return erroForm(form, 'Digite a data de nascimento no formato DD/MM/AAAA.');
    comCarregando(form.querySelector('[type=submit]'), async () => {
      try {
        const r = await S.api.identificarCliente(SLUG, tel, nasc);
        entrouCom(r.token);
        S.recemCadastrada = false; // quem entra com cadastro antigo responde se algo mudou na saúde
        await carregarSessao();
        toast(`Que bom te ver, ${primeiroNome(r.nome)}!`);
        telaAgendar();
      } catch (err) {
        if (err.codigo === 'NAO_ENCONTRADA' || err.codigo === 'CADASTRO_INCOMPLETO') {
          S.cad.dados = { ...S.cad.dados, telefone: tel };
          S.cad.passo = 1;
          return telaCadastro(mensagemErro(err));
        }
        erroForm(form, mensagemErro(err));
      }
    });
  });
}

function entrouCom(token) {
  S.token = token;
  local.set(K_TOKEN, token);
}

// =====================================================================
//  CADASTRO + FICHA DE ANAMNESE (uma vez só)
// =====================================================================
function salvarRascunho() { sessao.set(K_RASCUNHO, JSON.stringify(S.cad)); }

function progressoHTML() {
  const n = S.cad.passo, total = PASSOS.length;
  return `<div class="progresso" aria-label="Passo ${n} de ${total}">
    <div class="prog-txt"><span>Passo ${n} de ${total}</span><strong>${esc(PASSOS[n - 1].titulo)}</strong></div>
    <div class="prog-barra"><i style="width:${(n / total) * 100}%"></i></div>
  </div>`;
}

function telaCadastro(aviso = '') {
  const n = S.cad.passo;
  const ultimo = n === PASSOS.length;
  const d = S.cad.dados;
  let corpo;
  if (n === 1) {
    corpo = `
      <label class="campo"><span>Nome completo</span><input id="cd-nome" autocomplete="name" maxlength="120" value="${esc(d.nome || '')}"></label>
      <label class="campo"><span>WhatsApp</span><input id="cd-tel" inputmode="tel" autocomplete="tel" placeholder="(11) 98765-4321" value="${esc(mascaraTelefone(d.telefone || ''))}"></label>
      <label class="campo"><span>Data de nascimento</span><input id="cd-nasc" inputmode="numeric" autocomplete="bday" placeholder="DD/MM/AAAA" maxlength="10" value="${esc(d.nascimentoTxt || '')}"></label>
      <div class="duas">
        <label class="campo"><span>E-mail <span class="opc">opcional</span></span><input id="cd-email" type="email" autocomplete="email" maxlength="160" value="${esc(d.email || '')}"></label>
        <label class="campo"><span>Instagram <span class="opc">opcional</span></span><input id="cd-insta" maxlength="60" placeholder="@" value="${esc(d.instagram || '')}"></label>
      </div>
      <label class="campo"><span>Como conheceu a manicure? <span class="opc">opcional</span></span>
        <select id="cd-como">${['', 'Instagram', 'Indicação', 'Google', 'Passou na frente', 'Outro'].map((o) => `<option value="${o}" ${o === (d.como_conheceu || '') ? 'selected' : ''}>${o || 'Escolha'}</option>`).join('')}</select></label>`;
  } else {
    const secao = PASSOS[n - 1].id;
    corpo = formHTML(S.cad.anamnese, { secaoId: secao }).replace(/<h3>.*?<\/h3>/, '');
    if (ultimo) {
      corpo += `<fieldset class="consentimento">
        <label class="check"><input type="checkbox" id="cd-verdade"><span>Declaro que as informações que dei são verdadeiras.</span></label>
        <label class="check"><input type="checkbox" id="cd-lgpd"><span>Autorizo ${esc(S.perfil.nome)} a guardar estes dados, inclusive os de saúde, apenas para o meu atendimento. Posso pedir para apagar quando quiser.</span></label>
      </fieldset>`;
    }
  }
  mostrar(`
    <section class="cartao cadastro">
      ${progressoHTML()}
      ${aviso ? `<p class="aviso">${esc(aviso)}</p>` : ''}
      ${n === 1 ? '<h2>Seus dados</h2>' : `<h2>${esc(PASSOS[n - 1].titulo)}</h2>`}
      <form id="f-cadastro" class="form" novalidate>
        ${corpo}
        <p class="erro-form" hidden></p>
        <div class="nav-passos">
          <button type="button" class="btn sec" data-acao="${n === 1 ? 'inicio' : 'passo-voltar'}">${icone('esq')}Voltar</button>
          <button type="submit" class="btn">${ultimo ? 'Concluir cadastro' : 'Continuar'}${ultimo ? '' : icone('dir')}</button>
        </div>
      </form>
    </section>`);
  const form = $('#f-cadastro');
  if (n === 1) {
    form.querySelector('#cd-tel').addEventListener('input', (e) => { e.target.value = mascaraTelefone(e.target.value); });
    form.querySelector('#cd-nasc').addEventListener('input', (e) => { e.target.value = mascaraData(e.target.value); });
    if (!d.nome) form.querySelector('#cd-nome').focus();
  } else ligarForm(form);
  form.addEventListener('submit', (e) => { e.preventDefault(); avancarCadastro(form); });
}

function lerPasso(form) {
  const n = S.cad.passo;
  if (n === 1) {
    const v = (id) => form.querySelector('#' + id).value.trim();
    S.cad.dados = {
      nome: v('cd-nome').replace(/\s+/g, ' '), telefone: normalizarTelefone(v('cd-tel')), nascimentoTxt: v('cd-nasc'),
      nascimento: lerData(v('cd-nasc')), email: v('cd-email'), instagram: v('cd-insta'), como_conheceu: v('cd-como'),
    };
    return [];
  }
  const { respostas, faltando } = lerForm(form, { secaoId: PASSOS[n - 1].id });
  const doPasso = new Set(SECOES.find((s) => s.id === PASSOS[n - 1].id).perguntas.flatMap((p) => [p.id, p.id + '_det']));
  for (const k of Object.keys(S.cad.anamnese)) if (doPasso.has(k)) delete S.cad.anamnese[k];
  Object.assign(S.cad.anamnese, respostas);
  return faltando;
}

async function avancarCadastro(form) {
  erroForm(form, '');
  const faltando = lerPasso(form);
  salvarRascunho();
  const n = S.cad.passo;
  if (n === 1) {
    const d = S.cad.dados;
    if (d.nome.length < 3) return erroForm(form, 'Digite seu nome completo.');
    if (!telefoneValido(d.telefone)) return erroForm(form, 'Digite seu WhatsApp com DDD, ex.: (11) 98765-4321.');
    if (!d.nascimento || d.nascimento > hojeChave(tz()) || d.nascimento < '1900-01-01') return erroForm(form, 'Digite sua data de nascimento no formato DD/MM/AAAA.');
    if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) return erroForm(form, 'Confira o e-mail (ou deixe em branco).');
  }
  if (faltando.length) {
    marcarFaltando(form, faltando);
    return erroForm(form, faltando.length === 1 ? 'Falta responder 1 pergunta.' : `Faltam ${faltando.length} perguntas.`);
  }
  if (n < PASSOS.length) {
    S.cad.passo++;
    salvarRascunho();
    return telaCadastro();
  }
  if (!form.querySelector('#cd-verdade').checked || !form.querySelector('#cd-lgpd').checked) {
    return erroForm(form, 'Para concluir, marque as duas confirmações acima.');
  }
  await comCarregando(form.querySelector('[type=submit]'), async () => {
    try {
      const { nascimentoTxt, ...dados } = S.cad.dados;
      const r = await S.api.cadastrarCliente(SLUG, { ...dados, consentimento: true }, S.cad.anamnese);
      entrouCom(r.token);
      sessao.del(K_RASCUNHO);
      S.cad = { passo: 1, dados: {}, anamnese: {} };
      S.recemCadastrada = true;
      await carregarSessao();
      toast(`Cadastro feito, ${primeiroNome(r.nome)}! Agora escolha seu horário.`, { ms: 6000 });
      telaAgendar();
    } catch (err) {
      if (err.codigo === 'JA_CADASTRADA') return telaEntrar(S.cad.dados.telefone, mensagemErro(err));
      erroForm(form, mensagemErro(err));
    }
  });
}

// =====================================================================
//  ESCOLHER HORÁRIO
// =====================================================================
async function telaAgendar() {
  mostrar(`<section class="cartao">${carregandoHTML('Buscando horários livres…')}</section>`);
  try {
    const hoje = hojeChave(tz());
    S.livres = await S.api.horariosLivres(SLUG, new Date().toISOString(), paraInstante(somarDias(hoje, 92), '00:00', tz()).toISOString());
  } catch (e) {
    return mostrar(`<section class="cartao"><h2>Não foi possível carregar</h2><p>${esc(mensagemErro(e))}</p><button type="button" class="btn" data-acao="agendar">Tentar de novo</button></section>`);
  }
  if (!S.livres.length) {
    const zap = linkWhatsApp(S.perfil.whatsapp, 'Oi! Não encontrei horário livre no site. Tem alguma vaga?');
    return mostrar(`<section class="cartao">
      <button type="button" class="btn-link voltar-link" data-acao="inicio">${icone('esq')}Voltar</button>
      <h2>Agenda cheia por enquanto</h2>
      <p class="sub">A manicure ainda não liberou novos horários. Volte em breve ou fale com ela.</p>
      ${zap ? `<a class="btn largo" href="${esc(zap)}" target="_blank" rel="noopener">${icone('whats')}Chamar no WhatsApp</a>` : ''}
    </section>`);
  }
  const primeiro = chaveDia(S.livres[0].inicio, tz());
  if (!S.dia || !S.livres.some((h) => chaveDia(h.inicio, tz()) === S.dia)) S.dia = primeiro;
  const [y, m] = S.dia.split('-').map(Number);
  S.mes = { ano: y, mes: m };
  desenharAgenda();
}

function infoLivres() {
  const info = {};
  for (const h of S.livres) { const k = chaveDia(h.inicio, tz()); (info[k] ||= { livres: 0 }).livres++; }
  return info;
}

function desenharAgenda() {
  const info = infoLivres();
  const hoje = hojeChave(tz());
  const chaveMes = (a, m) => a * 12 + m;
  const atual = chaveMes(...hoje.split('-').slice(0, 2).map(Number));
  const ultimoLivre = chaveDia(S.livres[S.livres.length - 1].inicio, tz());
  const max = chaveMes(...ultimoLivre.split('-').slice(0, 2).map(Number));
  const cur = chaveMes(S.mes.ano, S.mes.mes);
  const doDia = S.livres.filter((h) => chaveDia(h.inicio, tz()) === S.dia);
  mostrar(`
    <section class="cartao">
      <button type="button" class="btn-link voltar-link" data-acao="inicio">${icone('esq')}Voltar</button>
      <h2>Escolha o dia</h2>
      <p class="sub">Os dias destacados têm horário livre.</p>
      <div id="cal-cliente">${calendarioHTML({ ano: S.mes.ano, mes: S.mes.mes, info, selecionado: S.dia, hoje, modo: 'cliente', podeVoltar: cur > atual, podeAvancar: cur < max })}</div>
    </section>
    <section class="cartao" id="horarios-dia">
      <h2>${esc(diaLongo(S.dia))}</h2>
      ${doDia.length ? `<p class="sub">Escolha o horário (${esc(duracaoTexto(Math.round((new Date(doDia[0].fim) - new Date(doDia[0].inicio)) / 60000)))} de atendimento):</p>
        <div class="grade-horarios">${doDia.map((h) => `<button type="button" class="horario" data-acao="escolher" data-id="${esc(h.id)}"><strong>${horaTexto(h.inicio, tz())}</strong><small>até ${horaTexto(h.fim, tz())}</small></button>`).join('')}</div>`
        : '<p class="sub">Nenhum horário livre neste dia. Escolha um dia destacado no calendário.</p>'}
    </section>`, false);
}

// =====================================================================
//  CONFIRMAR
// =====================================================================
function telaConfirmar() {
  const h = S.escolhido;
  const k = chaveDia(h.inicio, tz());
  const servicos = S.perfil.servicos || [];
  mostrar(`
    <section class="cartao">
      <button type="button" class="btn-link voltar-link" data-acao="agendar-voltar">${icone('esq')}Trocar horário</button>
      <h2>Confirme seu horário</h2>
      <div class="resumo-ag">
        <span class="ra-ic">${icone('agenda')}</span>
        <div><strong>${esc(diaLongo(k))}</strong><span>${intervaloTexto(h.inicio, h.fim, tz())}</span></div>
      </div>
      <form id="f-confirmar" class="form" novalidate>
        ${servicos.length ? `<label class="campo"><span>Qual serviço você quer?</span>
          <select id="cf-serv"><option value="">Escolha o serviço</option>${servicos.map((s) => `<option>${esc(s)}</option>`).join('')}</select></label>` : ''}
        <label class="campo"><span>Recado para a manicure <span class="opc">opcional</span></span>
          <textarea id="cf-obs" rows="2" maxlength="500" placeholder="Ex.: quero tirar o alongamento antigo"></textarea></label>
        ${S.recemCadastrada ? '' : `<fieldset class="q" data-q="mudou">
          <legend>Algo mudou na sua saúde desde o cadastro? (gravidez, remédio novo, alergia, cirurgia)</legend>
          <div class="pills" role="radiogroup">
            <input type="radio" class="sr" name="cf-mudou" id="cf-mudou-n" value="Não" checked><label for="cf-mudou-n">Não</label>
            <input type="radio" class="sr" name="cf-mudou" id="cf-mudou-s" value="Sim"><label for="cf-mudou-s">Sim</label>
          </div>
          <div class="det" id="cf-mudou-det" hidden><textarea id="cf-saude" rows="2" maxlength="500" placeholder="Conte o que mudou"></textarea></div>
        </fieldset>`}
        <p class="erro-form" hidden></p>
        <button type="submit" class="btn largo">${icone('check')}Confirmar agendamento</button>
      </form>
    </section>`);
  const form = $('#f-confirmar');
  form.addEventListener('change', (e) => {
    if (e.target.name === 'cf-mudou') {
      const box = form.querySelector('#cf-mudou-det');
      box.hidden = e.target.value !== 'Sim';
      if (!box.hidden) box.querySelector('textarea').focus();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    erroForm(form, '');
    const serv = form.querySelector('#cf-serv')?.value || '';
    if (servicos.length && !serv) return erroForm(form, 'Escolha o serviço.');
    const mudou = form.querySelector('[name=cf-mudou]:checked')?.value === 'Sim';
    const saude = mudou ? form.querySelector('#cf-saude').value.trim() : '';
    if (mudou && !saude) return erroForm(form, 'Conte rapidinho o que mudou na sua saúde.');
    comCarregando(form.querySelector('[type=submit]'), async () => {
      try {
        const r = await S.api.agendar(SLUG, S.token, {
          horario_id: h.id, servico: serv, observacoes: form.querySelector('#cf-obs').value.trim(), mudanca_saude: saude,
        });
        S.api.enviarPush?.(r.notificacao_id);
        avisarDemo('agendou', { nome: S.sessao?.nome });
        S.recemCadastrada = false;
        await carregarSessao();
        telaSucesso(r);
      } catch (err) {
        if (err.codigo === 'SESSAO_INVALIDA') { local.del(K_TOKEN); S.token = null; S.sessao = null; return telaEntrar('', mensagemErro(err)); }
        if (err.codigo === 'HORARIO_INDISPONIVEL') { toast(mensagemErro(err), { tipo: 'erro', ms: 6000 }); return telaAgendar(); }
        erroForm(form, mensagemErro(err));
      }
    });
  });
}

function linkGoogleAgenda(a) {
  const f = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${a.servico || 'Manicure'} · ${S.perfil.nome}`,
    dates: `${f(a.inicio)}/${f(a.fim)}`,
    details: `Horário agendado pelo site.${S.perfil.whatsapp ? ` WhatsApp da manicure: ${formatarTelefone(S.perfil.whatsapp)}` : ''}`,
    location: S.perfil.endereco || '',
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

function telaSucesso(a) {
  const k = chaveDia(a.inicio, tz());
  const confirmado = a.status === 'confirmado';
  const zap = linkWhatsApp(S.perfil.whatsapp, `Oi! Acabei de agendar pelo site: ${diaLongo(k)}, às ${horaTexto(a.inicio, tz())}.`);
  mostrar(`
    <section class="cartao sucesso">
      <span class="sucesso-ic">${icone('check')}</span>
      <h2>${confirmado ? 'Horário confirmado!' : 'Pedido enviado!'}</h2>
      <p class="sucesso-quando"><strong>${esc(diaLongo(k))}</strong><br>${intervaloTexto(a.inicio, a.fim, tz())}${a.servico ? ` · ${esc(a.servico)}` : ''}</p>
      <p class="sub">${confirmado ? 'A manicure já recebeu o aviso do seu agendamento. Até lá!' : 'A manicure recebeu seu pedido e vai confirmar em breve.'}</p>
      ${S.perfil.endereco ? `<p class="sub">${icone('pin')}${esc(S.perfil.endereco)}</p>` : ''}
      <div class="linha-botoes centro">
        <a class="btn sec" href="${esc(linkGoogleAgenda(a))}" target="_blank" rel="noopener">${icone('agenda')}Salvar na minha agenda</a>
        ${zap ? `<a class="btn sec" href="${esc(zap)}" target="_blank" rel="noopener">${icone('whats')}Falar com a manicure</a>` : ''}
      </div>
      <button type="button" class="btn-link" data-acao="inicio">Ver meus horários</button>
    </section>`);
}

// =====================================================================
//  CLIQUES
// =====================================================================
document.addEventListener('click', async (e) => {
  const dia = e.target.closest('.cal-dia');
  if (dia && !dia.disabled && $('#cal-cliente')?.contains(dia)) {
    S.dia = dia.dataset.dia;
    desenharAgenda();
    $('#horarios-dia')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const el = e.target.closest('[data-acao]');
  if (!el) return;
  switch (el.dataset.acao) {
    case 'inicio': return telaInicio();
    case 'entrar': return telaEntrar(S.cad.dados.telefone || '');
    case 'cadastro': if (S.cad.passo < 1) S.cad.passo = 1; return telaCadastro();
    case 'passo-voltar': {
      const form = $('#f-cadastro');
      if (form) lerPasso(form);
      S.cad.passo = Math.max(1, S.cad.passo - 1);
      salvarRascunho();
      return telaCadastro();
    }
    case 'agendar': return S.token ? telaAgendar() : telaInicio();
    case 'agendar-voltar': return desenharAgenda();
    case 'mes-ant':
    case 'mes-prox': {
      let { ano, mes } = S.mes;
      mes += el.dataset.acao === 'mes-ant' ? -1 : 1;
      if (mes < 1) { mes = 12; ano--; }
      if (mes > 12) { mes = 1; ano++; }
      S.mes = { ano, mes };
      const prefixo = `${ano}-${pad(mes)}`;
      const primeiro = S.livres.find((h) => chaveDia(h.inicio, tz()).startsWith(prefixo));
      S.dia = primeiro ? chaveDia(primeiro.inicio, tz()) : `${prefixo}-01`;
      return desenharAgenda();
    }
    case 'escolher': {
      S.escolhido = S.livres.find((h) => h.id === el.dataset.id);
      if (S.escolhido) telaConfirmar();
      return;
    }
    case 'cancelar': {
      const a = S.sessao?.agendamentos.find((x) => x.id === el.dataset.id);
      if (!a) return;
      const ok = await confirmar({
        titulo: 'Cancelar este horário?',
        texto: `${diaLongo(chaveDia(a.inicio, tz()))}, às ${horaTexto(a.inicio, tz())}. O horário fica livre para outra cliente.`,
        ok: 'Cancelar horário', cancelar: 'Manter', perigo: true,
      });
      if (!ok) return;
      try {
        const r = await S.api.cancelarPelaCliente(SLUG, S.token, a.id);
        S.api.enviarPush?.(r.notificacao_id);
        avisarDemo('cancelou', {});
        toast('Horário cancelado. A manicure foi avisada.');
        await carregarSessao();
        telaInicio();
      } catch (err) { toast(mensagemErro(err), { tipo: 'erro', ms: 6000 }); }
      return;
    }
    case 'sair': {
      local.del(K_TOKEN);
      S.token = null; S.sessao = null; S.recemCadastrada = false;
      return telaInicio();
    }
    default:
  }
});

iniciar();
