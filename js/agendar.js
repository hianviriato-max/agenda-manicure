// Site de agendamento da cliente, em 3 passos: serviço, dia e hora, seus dados.
// Na primeira vez, "seus dados" inclui o cadastro com a ficha de anamnese (uma vez só).
// O modelo das unhas (formato, comprimento e cor) pode mudar a cada horário.
import { carregarApi, MODO, CONFIG, mensagemErro, avisarDemo } from './api.js';
import { $, icone, simbolo, toast, confirmar, comCarregando, carregandoHTML, calendarioHTML, erroCampo, limparErros } from './ui.js';
import {
  esc, FUSO_PADRAO, pad, hojeChave, chaveDia, horaTexto, paraInstante, somarDias, diaSemana, diaLongo, diaAmigavel,
  intervaloTexto, duracaoTexto, formatarTelefone, mascaraTelefone, mascaraData, linkWhatsApp, primeiroNome,
  telefoneValido, normalizarTelefone, lerData,
} from './util.js';
import { SECOES, MODELO, TERMO_VERSAO, termos, formHTML, ligarForm, lerForm, marcarFaltando, atualizar, modeloDe, modeloTexto } from './anamnese.js';
import { aplicarAparencia, aplicarGuardada, normalizarAparencia, topoSiteHTML, passosHTML } from './tema.js';

const raiz = document.getElementById('raiz');
const params = new URLSearchParams(location.search);
const SLUG = (params.get('p') || CONFIG.SLUG_PADRAO || (MODO === 'demo' ? 'demo' : '')).trim().toLowerCase();
const K_TOKEN = `am-cliente-${SLUG}`;
const K_RASCUNHO = `am-rascunho-${SLUG}`;
const K_FICHA = `am-ficha-${SLUG}`; // só existe se a cliente tocar em "Salvar e continuar depois"
const K_APARENCIA = `am-aparencia-${SLUG}`;
const GUARDAR_FICHA_MS = 7 * 864e5;
const TEL_INVALIDO = 'Confira o telefone, com DDD.';
aplicarGuardada(K_APARENCIA);
const VERSAO_FICHA = 2; // muda quando as perguntas mudam: rascunho antigo volta para a primeira parte da ficha
function cadVazio() { return { v: VERSAO_FICHA, passo: 1, dados: {}, anamnese: {} }; }
const S = {
  api: null, perfil: null, token: null, sessao: null,
  servico: '', livres: [], mes: null, dia: null, escolhido: null, recemCadastrada: false,
  cad: cadVazio(), fichaGuardada: false, modelo: null, memoria: {},
};
const tz = () => S.perfil?.fuso || FUSO_PADRAO;
const PASSOS = ['dados', ...SECOES.map((s) => s.id), 'termo'];

// armazenamento tolerante (alguns navegadores bloqueiam)
const loja = (tipo) => ({
  get(k) { try { return window[tipo].getItem(k); } catch { return S.memoria[tipo + k] ?? null; } },
  set(k, v) { try { window[tipo].setItem(k, v); } catch { S.memoria[tipo + k] = v; } },
  del(k) { try { window[tipo].removeItem(k); } catch { delete S.memoria[tipo + k]; } },
});
const local = loja('localStorage'), sessao = loja('sessionStorage');

// passos do agendamento (sem serviços cadastrados, o primeiro não aparece)
const temServicos = () => (S.perfil.servicos || []).length > 0;
const passos = (qual) => {
  const nomes = [...(temServicos() ? ['Serviço'] : []), 'Dia e hora', 'Seus dados'];
  return passosHTML(nomes, nomes.indexOf(qual) + 1);
};
/** "no sábado, 26 de dezembro" / "na terça-feira, 22 de dezembro" */
const naData = (k) => `${[0, 6].includes(diaSemana(k)) ? 'no' : 'na'} ${diaLongo(k)}`;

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
  document.title = `Agendar horário · ${S.perfil.nome} · MaHarmonie`;
  lerRascunho();
  montarCasca();
  if (MODO === 'demo') S.api.aoMudarAgenda(atualizarTopo); // a prévia ao lado muda na hora quando a manicure troca o estilo
  S.token = local.get(K_TOKEN);
  if (S.token) await carregarSessao();
  // a manicure mandou o link só para preencher a ficha (?ficha=1)
  if (!S.sessao && params.has('ficha')) return telaCadastro();
  telaInicio();
}

function lerRascunho() {
  try {
    const g = JSON.parse(local.get(K_FICHA) || 'null');
    if (g && Date.now() - g.em < GUARDAR_FICHA_MS) { S.cad = { ...S.cad, v: 1, ...g.cad }; S.servico = g.servico || ''; S.fichaGuardada = true; }
    else if (g) local.del(K_FICHA);
    const r = JSON.parse(sessao.get(K_RASCUNHO) || 'null');
    if (r) S.cad = { ...S.cad, v: 1, ...r };
    if (S.cad.v !== VERSAO_FICHA) S.cad = { ...S.cad, v: VERSAO_FICHA, passo: Math.min(S.cad.passo, 2), anamnese: atualizar(S.cad.anamnese) };
  } catch { /* rascunho inválido */ }
}

async function atualizarTopo() {
  const p = await S.api.perfilPublico(SLUG).catch(() => null);
  if (!p || JSON.stringify(p) === JSON.stringify(S.perfil)) return;
  S.perfil = p;
  $('.site-topo').outerHTML = topoSiteHTML(p);
  aplicarAparencia(p.aparencia, K_APARENCIA);
}

async function carregarSessao() {
  try {
    S.sessao = await S.api.sessaoCliente(SLUG, S.token);
    if (!S.sessao) { local.del(K_TOKEN); S.token = null; }
  } catch (e) { console.error(e); S.sessao = null; }
}

function telaErro(titulo, texto) {
  const { estilo } = normalizarAparencia(S.perfil?.aparencia);
  raiz.innerHTML = `<div class="site" data-estilo="${estilo}"><header class="site-topo"><div class="site-topo-in"><span class="site-marca">${simbolo(64)}</span><div class="site-nome"><h1>${esc(titulo)}</h1><p class="site-bio">${esc(texto)}</p></div></div></header></div>`;
}

function montarCasca() {
  const p = S.perfil;
  const zap = linkWhatsApp(p.whatsapp, 'Oi! Vim pelo site de agendamento.');
  raiz.innerHTML = `<div class="site">
    ${topoSiteHTML(p)}
    <main class="site-corpo" id="corpo" tabindex="-1"></main>
    <footer class="site-rodape">
      ${zap ? `<a href="${esc(zap)}" target="_blank" rel="noopener">${icone('whats')}Dúvidas? Fale com a manicure: ${esc(formatarTelefone(p.whatsapp))}</a>` : ''}
      <p>Seus dados ficam guardados com segurança e só a manicure tem acesso.</p>
      <p class="feito-com">${simbolo(24)}<span>MaHarmonie</span></p>
    </footer>
  </div>`;
  if (p.aparencia) aplicarAparencia(p.aparencia, K_APARENCIA); else aplicarAparencia({});
}

/** inicio = primeira tela (apresentação inteira no topo); nos passos seguintes o topo encolhe. */
function mostrar(html, { foco = true, inicio = false } = {}) {
  const c = $('#corpo');
  c.innerHTML = html;
  $('.site').classList.toggle('andando', !inicio);
  if (foco) {
    c.focus({ preventScroll: true });
    c.scrollIntoView({ block: 'start', behavior: 'smooth' });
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
function telaInicio(foco = false) {
  S.escolhido = null;
  if (S.sessao) return telaMeusHorarios();
  if (temServicos()) return telaServico(foco);
  telaAgendar();
}

function fichaGuardadaHTML() {
  if (!S.fichaGuardada || S.sessao) return '';
  return `<div class="ficha-guardada">
    <p>Você começou sua ficha neste celular.</p>
    <button type="button" class="btn" data-acao="cadastro">Continuar ficha</button>
    <button type="button" class="btn-link" data-acao="apagar-ficha">Apagar</button>
  </div>`;
}

// ---------- passo 1: serviço ----------
function telaServico(foco = true) {
  const servicos = S.perfil.servicos;
  mostrar(`
    <section class="cartao" id="passo-servico">
      ${fichaGuardadaHTML()}
      ${passos('Serviço')}
      <h2>Agende seu horário</h2>
      <p class="sub">Qual serviço você quer fazer?</p>
      <form id="f-servico" class="form" novalidate>
        <div class="lista-serv" role="radiogroup" aria-label="Serviço">
          ${servicos.map((s) => `<label class="serv"><input type="radio" name="servico" value="${esc(s)}" ${s === S.servico ? 'checked' : ''}>${esc(s)}</label>`).join('')}
        </div>
        <p class="erro-form" hidden></p>
        <div class="nav-passos">
          ${S.sessao ? '<button type="button" class="btn sec" data-acao="inicio">Voltar</button>' : ''}
          <button type="submit" class="btn">Continuar</button>
        </div>
      </form>
      ${S.sessao ? '' : '<p class="nao-sou">Já tem horário marcado? <button type="button" class="btn-link" data-acao="entrar">Ver meus horários</button></p>'}
      ${MODO === 'demo' && !S.sessao ? '<p class="dica-demo">Demonstração: agende um horário de teste. O aviso chega no app da manicure na hora.</p>' : ''}
    </section>`, { foco, inicio: !S.sessao });
  const form = $('#f-servico');
  form.addEventListener('change', () => erroForm(form, ''));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    S.servico = form.querySelector('[name=servico]:checked')?.value || '';
    if (!S.servico) return erroForm(form, 'Escolha um serviço para continuar.');
    telaAgendar();
  });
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
      <button type="button" class="btn largo" data-acao="novo">${icone('agenda')}Agendar ${futuros.length ? 'outro' : 'um'} horário</button>
      <p class="nao-sou">Não é ${esc(primeiroNome(S.sessao.nome))}? <button type="button" class="btn-link" data-acao="sair">Entrar com outro cadastro</button></p>
    </section>`, { foco: false, inicio: true });
}

// =====================================================================
//  ENTRAR (já tem cadastro)
// =====================================================================
function telaEntrar(telefone = '', aviso = '') {
  mostrar(`
    <section class="cartao">
      <h2>Que bom te ver de novo</h2>
      <p class="sub">Entre com o WhatsApp e a data de nascimento do seu cadastro.</p>
      ${aviso ? `<p class="aviso">${esc(aviso)}</p>` : ''}
      <form id="f-entrar" class="form" novalidate>
        <label class="campo"><span>WhatsApp</span><input id="e-tel" inputmode="tel" autocomplete="tel" placeholder="(11) 98765-4321" value="${esc(mascaraTelefone(telefone))}"></label>
        <label class="campo"><span>Data de nascimento</span><input id="e-nasc" inputmode="numeric" autocomplete="bday" placeholder="DD/MM/AAAA" maxlength="10"></label>
        ${MODO === 'demo' ? '<p class="dica-demo">Na demonstração, experimente (11) 95555-0101 e 12/03/1988.</p>' : ''}
        <p class="erro-form" hidden></p>
        <div class="nav-passos">
          <button type="button" class="btn sec" data-acao="${S.escolhido ? 'cadastro' : 'inicio'}">Voltar</button>
          <button type="submit" class="btn">Continuar</button>
        </div>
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
    limparErros(form);
    const cTel = form.querySelector('#e-tel'), cNasc = form.querySelector('#e-nasc');
    const tel = cTel.value, nasc = lerData(cNasc.value);
    if (!telefoneValido(tel)) return erroCampo(cTel, tel ? TEL_INVALIDO : undefined);
    if (!nasc) return erroCampo(cNasc, cNasc.value ? 'Confira a data, no formato DD/MM/AAAA.' : undefined);
    comCarregando(form.querySelector('[type=submit]'), async () => {
      try {
        const r = await S.api.identificarCliente(SLUG, tel, nasc);
        entrouCom(r.token);
        S.modelo = null;
        S.recemCadastrada = false; // quem entra com cadastro antigo responde se algo mudou na saúde
        apagarRascunho(); // já tem cadastro: não deixa respostas de saúde no aparelho
        await carregarSessao();
        if (S.escolhido) telaConfirmar(); else telaInicio(true);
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
function salvarRascunho() {
  sessao.set(K_RASCUNHO, JSON.stringify(S.cad));
  if (S.fichaGuardada) guardarFicha();
}
function guardarFicha() {
  S.fichaGuardada = true;
  local.set(K_FICHA, JSON.stringify({ em: Date.now(), cad: S.cad, servico: S.servico }));
}
function apagarRascunho() {
  sessao.del(K_RASCUNHO);
  local.del(K_FICHA);
  S.fichaGuardada = false;
  S.cad = cadVazio();
}

function progressoHTML() {
  const n = S.cad.passo - 1, total = PASSOS.length - 1;
  return `<div class="progresso" aria-label="Parte ${n} de ${total} da ficha">
    <div class="prog-txt"><span>Parte ${n} de ${total}</span></div>
    <div class="prog-barra"><i style="width:${(n / total) * 100}%"></i></div>
  </div>`;
}

function resumoHorario() {
  const h = S.escolhido;
  if (!h) return '';
  return `<div class="resumo-ag">
    <span class="ra-ic">${icone('agenda')}</span>
    <div><strong>${esc(diaLongo(chaveDia(h.inicio, tz())))}</strong><span>${intervaloTexto(h.inicio, h.fim, tz())}${S.servico ? ` · ${esc(S.servico)}` : ''}</span></div>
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
      <label class="campo"><span>E-mail <span class="opc">opcional</span></span><input id="cd-email" type="email" autocomplete="email" maxlength="160" value="${esc(d.email || '')}"></label>
      <label class="campo"><span>Endereço <span class="opc">opcional</span></span><input id="cd-end" autocomplete="street-address" maxlength="200" value="${esc(d.endereco || '')}"></label>
      <div class="duas">
        <label class="campo"><span>Profissão <span class="opc">opcional</span></span><input id="cd-prof" autocomplete="organization-title" maxlength="80" value="${esc(d.profissao || '')}"></label>
        <label class="campo"><span>Instagram <span class="opc">opcional</span></span><input id="cd-insta" maxlength="60" placeholder="@" value="${esc(d.instagram || '')}"></label>
      </div>
      <label class="campo"><span>Como conheceu a manicure? <span class="opc">opcional</span></span>
        <select id="cd-como">${['', 'Instagram', 'Indicação', 'Google', 'Passou na frente', 'Outro'].map((o) => `<option value="${o}" ${o === (d.como_conheceu || '') ? 'selected' : ''}>${o || 'Escolha'}</option>`).join('')}</select></label>`;
  } else if (ultimo) {
    corpo = `<section class="secao-ficha">
      <h3>Termo de ciência e autorização</h3>
      <p class="sub">Leia e marque cada item para enviar sua ficha.</p>
      <fieldset class="consentimento">
        ${termos(S.perfil.nome).map((t) => `<label class="check"><input type="checkbox" id="cd-${t.id}" name="termo"><span>${esc(t.texto)}</span></label>`).join('')}
      </fieldset>
      <p class="assinatura"><span>Assinatura da cliente</span><strong>${esc(d.nome || '')}</strong><small>${esc(diaLongo(hojeChave(tz())))}</small></p>
    </section>`;
  } else corpo = formHTML(S.cad.anamnese, { secaoId: PASSOS[n - 1] });
  mostrar(`
    <section class="cartao cadastro">
      ${S.escolhido ? passos('Seus dados') : ''}
      ${aviso ? `<p class="aviso">${esc(aviso)}</p>` : ''}
      ${n === 1 ? `<h2>Seus dados</h2>
        ${S.escolhido ? resumoHorario() : ''}
        <p class="sub">Você preenche uma vez só. Nas próximas, é só escolher o horário.</p>
        <p class="ja-tenho"><button type="button" class="btn-link" data-acao="entrar">Já tenho cadastro</button></p>`
      : `<h2>Sua ficha de cuidado</h2>
        <p class="sub">Responda com calma. Essas informações ajudam a cuidar bem de você.</p>
        ${progressoHTML()}`}
      <form id="f-cadastro" class="form" novalidate>
        ${corpo}
        <p class="erro-form" hidden></p>
        <div class="nav-passos">
          <button type="button" class="btn sec" data-acao="${n > 1 ? 'passo-voltar' : S.escolhido ? 'agendar-voltar' : 'inicio'}">Voltar</button>
          <button type="submit" class="btn">${ultimo ? 'Enviar ficha' : 'Continuar'}</button>
        </div>
        ${n > 1 ? '<button type="button" class="btn-link salvar-depois" data-acao="salvar-depois">Salvar e continuar depois</button>' : ''}
      </form>
    </section>`);
  const form = $('#f-cadastro');
  if (n === 1) {
    form.querySelector('#cd-tel').addEventListener('input', (e) => { e.target.value = mascaraTelefone(e.target.value); });
    form.querySelector('#cd-nasc').addEventListener('input', (e) => { e.target.value = mascaraData(e.target.value); });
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
      profissao: v('cd-prof'), endereco: v('cd-end'),
    };
    return [];
  }
  const secao = SECOES.find((s) => s.id === PASSOS[n - 1]);
  if (!secao) return []; // última parte: o termo
  const { respostas, faltando } = lerForm(form, { secaoId: secao.id });
  const doPasso = new Set(secao.perguntas.flatMap((p) => [p.id, p.id + '_det']));
  for (const k of Object.keys(S.cad.anamnese)) if (doPasso.has(k)) delete S.cad.anamnese[k];
  Object.assign(S.cad.anamnese, respostas);
  return faltando;
}

async function avancarCadastro(form) {
  erroForm(form, '');
  limparErros(form);
  const faltando = lerPasso(form);
  salvarRascunho();
  const n = S.cad.passo;
  if (n === 1) {
    const d = S.cad.dados;
    const c = (id) => form.querySelector('#' + id);
    if (d.nome.length < 3) return erroCampo(c('cd-nome'), d.nome ? 'Digite seu nome completo.' : undefined);
    if (!telefoneValido(d.telefone)) return erroCampo(c('cd-tel'), d.telefone ? TEL_INVALIDO : undefined);
    if (!d.nascimento || d.nascimento > hojeChave(tz()) || d.nascimento < '1900-01-01') return erroCampo(c('cd-nasc'), d.nascimentoTxt ? 'Confira a data, no formato DD/MM/AAAA.' : undefined);
    if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) return erroCampo(c('cd-email'), 'Confira o e-mail ou deixe em branco.');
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
  if (form.querySelector('[name=termo]:not(:checked)')) return erroForm(form, 'Para enviar, marque todos os itens do termo.');
  await comCarregando(form.querySelector('[type=submit]'), async () => {
    try {
      const { nascimentoTxt, profissao, endereco, ...dados } = S.cad.dados;
      const extras = Object.fromEntries(Object.entries({ profissao, endereco }).filter(([, x]) => x));
      const r = await S.api.cadastrarCliente(SLUG, { ...dados, consentimento: true }, { ...S.cad.anamnese, ...extras, termo: TERMO_VERSAO });
      entrouCom(r.token);
      S.modelo = modeloDe(S.cad.anamnese);
      apagarRascunho();
      S.recemCadastrada = true;
      await carregarSessao();
      toast('Ficha enviada. Obrigada!', { ms: 6000 });
      if (S.escolhido) telaConfirmar();
      else if (S.servico) telaAgendar();
      else telaInicio(true);
    } catch (err) {
      if (err.codigo === 'JA_CADASTRADA') return telaEntrar(S.cad.dados.telefone, mensagemErro(err));
      const m = mensagemErro(err);
      erroForm(form, /^(Sem conexão|Algo não)/.test(m) ? 'Sua ficha não foi enviada. As respostas continuam aqui: verifique a internet e tente de novo.' : m);
    }
  });
}

/** "Salvar e continuar depois": a ficha fica só neste celular, por 7 dias, e some quando é enviada. */
function salvarParaDepois() {
  const form = $('#f-cadastro');
  if (form) lerPasso(form);
  sessao.set(K_RASCUNHO, JSON.stringify(S.cad));
  guardarFicha();
  mostrar(`
    <section class="cartao sucesso">
      <span class="sucesso-ic">${icone('nota')}</span>
      <h2>Sua ficha está guardada</h2>
      <p>Para terminar, abra este mesmo link neste celular. As respostas ficam guardadas por 7 dias.</p>
      ${S.escolhido ? '<p class="sub">Seu horário ainda não foi reservado. Ele é confirmado no final.</p>' : ''}
      <button type="button" class="btn largo" data-acao="cadastro">Continuar agora</button>
      <button type="button" class="btn-link" data-acao="inicio">Voltar ao início</button>
    </section>`);
}

// =====================================================================
//  PASSO 2: DIA E HORA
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
      <h2>Agenda cheia por enquanto</h2>
      <p class="sub">A manicure ainda não liberou novos horários. Volte em breve ou fale com ela.</p>
      ${zap ? `<a class="btn largo" href="${esc(zap)}" target="_blank" rel="noopener">${icone('whats')}Chamar no WhatsApp</a>` : ''}
      ${temServicos() || S.sessao ? '<button type="button" class="btn-link" data-acao="servico-voltar">Voltar</button>' : ''}
    </section>`);
  }
  const primeiro = chaveDia(S.livres[0].inicio, tz());
  if (!S.dia || !S.livres.some((h) => chaveDia(h.inicio, tz()) === S.dia)) S.dia = primeiro;
  const [y, m] = S.dia.split('-').map(Number);
  S.mes = { ano: y, mes: m };
  desenharAgenda(true);
}

function infoLivres() {
  const info = {};
  for (const h of S.livres) { const k = chaveDia(h.inicio, tz()); (info[k] ||= { livres: 0 }).livres++; }
  return info;
}

function desenharAgenda(foco = false) {
  const info = infoLivres();
  const hoje = hojeChave(tz());
  const chaveMes = (a, m) => a * 12 + m;
  const atual = chaveMes(...hoje.split('-').slice(0, 2).map(Number));
  const ultimoLivre = chaveDia(S.livres[S.livres.length - 1].inicio, tz());
  const max = chaveMes(...ultimoLivre.split('-').slice(0, 2).map(Number));
  const cur = chaveMes(S.mes.ano, S.mes.mes);
  const doDia = S.livres.filter((h) => chaveDia(h.inicio, tz()) === S.dia);
  if (S.escolhido && !doDia.some((h) => h.id === S.escolhido.id)) S.escolhido = null;
  mostrar(`
    <section class="cartao">
      ${passos('Dia e hora')}
      <h2>Escolha o dia</h2>
      <p class="sub">Os dias destacados têm horário livre.</p>
      <div id="cal-cliente">${calendarioHTML({ ano: S.mes.ano, mes: S.mes.mes, info, selecionado: S.dia, hoje, modo: 'cliente', podeVoltar: cur > atual, podeAvancar: cur < max })}</div>
    </section>
    <section class="cartao" id="horarios-dia">
      <h3>${esc(diaLongo(S.dia))}</h3>
      ${doDia.length ? `<p class="sub">Atendimento de ${esc(duracaoTexto(Math.round((new Date(doDia[0].fim) - new Date(doDia[0].inicio)) / 60000)))}. Escolha a hora:</p>
        <div class="grade-horarios">${doDia.map((h) => { const sel = h.id === S.escolhido?.id; return `<button type="button" class="horario ${sel ? 'sel' : ''}" aria-pressed="${sel}" data-acao="escolher" data-id="${esc(h.id)}"><strong>${horaTexto(h.inicio, tz())}</strong><small>até ${horaTexto(h.fim, tz())}</small></button>`; }).join('')}</div>`
        : '<p class="sub">Nenhum horário livre neste dia. Escolha um dia destacado no calendário.</p>'}
      <form id="f-horario" class="form" novalidate>
        <p class="erro-form" hidden></p>
        <div class="nav-passos">
          ${temServicos() || S.sessao ? '<button type="button" class="btn sec" data-acao="servico-voltar">Voltar</button>' : ''}
          <button type="submit" class="btn">Continuar</button>
        </div>
      </form>
      ${temServicos() || S.sessao ? '' : '<p class="nao-sou">Já tem horário marcado? <button type="button" class="btn-link" data-acao="entrar">Ver meus horários</button></p>'}
    </section>`, { foco });
  $('#f-horario').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!S.escolhido) return erroForm(e.currentTarget, 'Escolha uma hora para continuar.');
    if (S.sessao) telaConfirmar(); else telaCadastro();
  });
}

// =====================================================================
//  PASSO 3: CONFIRMAR
// =====================================================================
function modeloHTML() {
  const texto = modeloTexto(S.modelo);
  return `<section class="modelo">
    <div class="modelo-topo"><div><strong>Suas unhas desta vez</strong><span id="modelo-texto">${texto ? esc(texto) : 'Escolha como prefere. É opcional.'}</span></div>
      ${texto ? '<button type="button" class="btn-link" data-acao="mudar-modelo">Mudar</button>' : ''}</div>
    <div id="modelo-campos" ${texto ? 'hidden' : ''}>${formHTML(S.modelo, { secoes: [MODELO], prefixo: 'md-' })}</div>
  </section>`;
}

function telaConfirmar() {
  const h = S.escolhido;
  S.modelo ||= modeloDe(S.sessao?.preferencias); // já vem com a última escolha dela
  mostrar(`
    <section class="cartao">
      ${passos('Seus dados')}
      <h2>Está tudo certo?</h2>
      ${resumoHorario()}
      <form id="f-confirmar" class="form" novalidate>
        <p>Agendamento para <strong>${esc(S.sessao?.nome || '')}</strong>.</p>
        ${modeloHTML()}
        <label class="campo"><span>Recado para a manicure <span class="opc">opcional</span></span>
          <textarea id="cf-obs" rows="2" maxlength="500" placeholder="Ex.: quero tirar o alongamento antigo"></textarea></label>
        ${S.recemCadastrada ? '' : `<fieldset class="q" data-q="mudou">
          <legend>Algo mudou na sua saúde desde a ficha? (gravidez, remédio novo, alergia, infecção ou ferimento nas mãos ou unhas)</legend>
          <div class="pills" role="radiogroup">
            <input type="radio" class="sr" name="cf-mudou" id="cf-mudou-n" value="Não" checked><label for="cf-mudou-n">Não</label>
            <input type="radio" class="sr" name="cf-mudou" id="cf-mudou-s" value="Sim"><label for="cf-mudou-s">Sim</label>
          </div>
          <div class="det" id="cf-mudou-det" hidden><textarea id="cf-saude" rows="2" maxlength="500" placeholder="Conte o que mudou"></textarea></div>
        </fieldset>`}
        <p class="erro-form" hidden></p>
        <div class="nav-passos">
          <button type="button" class="btn sec" data-acao="agendar-voltar">Voltar</button>
          <button type="submit" class="btn">Confirmar agendamento</button>
        </div>
      </form>
      <p class="nao-sou">Não é você? <button type="button" class="btn-link" data-acao="trocar-cadastro">Usar outro cadastro</button></p>
    </section>`);
  const form = $('#f-confirmar');
  ligarForm(form, 'md-');
  const lerModelo = () => {
    S.modelo = lerForm(form, { secoes: [MODELO], prefixo: 'md-' }).respostas;
    $('#modelo-texto').textContent = modeloTexto(S.modelo) || 'Escolha como prefere. É opcional.';
  };
  form.addEventListener('change', (e) => {
    lerModelo();
    if (e.target.name === 'cf-mudou') {
      const box = form.querySelector('#cf-mudou-det');
      box.hidden = e.target.value !== 'Sim';
      if (!box.hidden) box.querySelector('textarea').focus();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    erroForm(form, '');
    limparErros(form);
    const mudou = form.querySelector('[name=cf-mudou]:checked')?.value === 'Sim';
    const saude = mudou ? form.querySelector('#cf-saude').value.trim() : '';
    if (mudou && !saude) return erroCampo(form.querySelector('#cf-saude'));
    lerModelo();
    comCarregando(form.querySelector('[type=submit]'), async () => {
      try {
        const r = await S.api.agendar(SLUG, S.token, {
          horario_id: h.id, servico: S.servico, observacoes: form.querySelector('#cf-obs').value.trim(), mudanca_saude: saude,
          preferencias: S.modelo,
        });
        S.api.enviarPush?.(r.notificacao_id);
        avisarDemo('agendou', { nome: S.sessao?.nome });
        S.recemCadastrada = false;
        S.escolhido = null;
        S.servico = '';
        S.modelo = null;
        await carregarSessao();
        telaSucesso(r);
      } catch (err) {
        if (err.codigo === 'SESSAO_INVALIDA') { local.del(K_TOKEN); S.token = null; S.sessao = null; return telaEntrar('', mensagemErro(err)); }
        if (err.codigo === 'HORARIO_INDISPONIVEL') { S.escolhido = null; toast(mensagemErro(err), { tipo: 'erro', ms: 6000 }); return telaAgendar(); }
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
      <h2>${confirmado ? 'Horário agendado!' : 'Pedido enviado!'}</h2>
      ${confirmado ? `<p class="sucesso-quando">Te esperamos ${esc(naData(k))}, às ${horaTexto(a.inicio, tz())}. 🤍</p>`
        : `<p class="sucesso-quando">${esc(diaLongo(k))}, às ${horaTexto(a.inicio, tz())}</p><p>A manicure recebeu seu pedido e vai confirmar em breve. 🤍</p>`}
      ${a.servico ? `<p class="sub">${esc(a.servico)}</p>` : ''}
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
    case 'inicio': return telaInicio(true);
    case 'novo': S.servico = ''; return temServicos() ? telaServico() : telaAgendar();
    case 'servico-voltar': return temServicos() ? telaServico() : telaInicio(true);
    case 'salvar-depois': return salvarParaDepois();
    case 'apagar-ficha': apagarRascunho(); toast('Ficha apagada deste celular.'); return telaInicio();
    case 'trocar-cadastro': local.del(K_TOKEN); S.token = null; S.sessao = null; S.modelo = null; S.recemCadastrada = false; return telaEntrar();
    case 'mudar-modelo': $('#modelo-campos').hidden = false; el.remove(); $('#modelo-campos input')?.focus({ preventScroll: true }); return;
    case 'entrar': return telaEntrar(S.cad.dados.telefone || '');
    case 'cadastro': return telaCadastro();
    case 'passo-voltar': {
      const form = $('#f-cadastro');
      if (form) lerPasso(form);
      S.cad.passo = Math.max(1, S.cad.passo - 1);
      salvarRascunho();
      return telaCadastro();
    }
    case 'agendar': return telaAgendar();
    case 'agendar-voltar': return desenharAgenda(true);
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
      S.escolhido = S.livres.find((h) => h.id === el.dataset.id) || null;
      const y = scrollY;
      desenharAgenda();
      scrollTo(0, y);
      $(`.horario[data-id="${CSS.escape(el.dataset.id)}"]`)?.focus({ preventScroll: true });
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
        telaInicio(true);
      } catch (err) { toast(mensagemErro(err), { tipo: 'erro', ms: 6000 }); }
      return;
    }
    case 'sair': {
      local.del(K_TOKEN);
      S.token = null; S.sessao = null; S.modelo = null; S.recemCadastrada = false;
      return telaInicio();
    }
    default:
  }
});

iniciar();
