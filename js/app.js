// App da manicure: agenda, atendimentos do dia, clientes/fichas, avisos e ajustes.
import { carregarApi, MODO, CONFIG, mensagemErro, emPonte } from './api.js';
import { $, $$, icone, simbolo, toast, abrirFolha, fecharTodasFolhas, confirmar, comCarregando, carregandoHTML, calendarioHTML, erroCampo, limparErros } from './ui.js';
import {
  esc, FUSO_PADRAO, FUSOS_BR, DIAS_CURTOS, pad, hojeChave, chaveDia, horaTexto, paraInstante, somarDias, somarMeses,
  diaSemana, diaLongo, diaCurto, diaAmigavel, intervaloTexto, duracaoTexto, idade, tempoRelativo, dataCurta,
  formatarTelefone, mascaraTelefone, linkWhatsApp, primeiroNome, iniciais, slugify, semAcento, telefoneValido,
  normalizarTelefone, dataBR, sobrepoe, saudacao,
} from './util.js';
import {
  alertas, resumoHTML, formHTML, ligarForm, lerForm, temFicha, juntar, modeloDe, modeloTexto, temAvaliacao,
  MODELO, AVALIACAO, SERVICOS_FICHA, termos,
} from './anamnese.js';
import {
  CORES, LETRAS, ESTILOS, normalizarAparencia, aplicarAparencia, aplicarGuardada, guardada, carregarLetras,
  siteExemploHTML, atributosTema, nomeDe,
} from './tema.js';

const NOME_APP = CONFIG.NOME_APP || 'MaHarmonie';
const raiz = document.getElementById('raiz');
const S = {
  api: null, user: null, perfil: null, naoLidas: 0,
  view: 'hoje', param: null, ultimaAba: 'hoje', pilha: [], hashAtual: '',
  mes: null, dia: null, cacheAgenda: null, clientes: null,
  render: 0, rotasLigadas: false, instalar: null, recuperando: false,
  ap: null, // aparência que está sendo escolhida (tela Aparência)
};
const K_APARENCIA = 'am-aparencia-app';
aplicarGuardada(K_APARENCIA);
const tz = () => S.perfil?.fuso || FUSO_PADRAO;
const inicioDia = (chave) => paraInstante(chave, '00:00', tz()).toISOString();
const ABAS = ['hoje', 'agenda', 'clientes', 'fichas', 'link'];
const NOMES_ABAS = { hoje: 'Hoje', agenda: 'Agenda', clientes: 'Clientes', fichas: 'Fichas', link: 'Meu link' };
const ICONES_ABAS = { fichas: 'nota' };
const TEL_INVALIDO = 'Confira o telefone, com DDD.';
const STATUS = { pendente: 'Aguardando', confirmado: 'Confirmado', concluido: 'Concluído', cancelado: 'Cancelado', faltou: 'Faltou' };
const ATIVO = (a) => a.status !== 'cancelado';

// ---------- pedacinhos de tela ----------
const chipAlerta = (txt, nivel = 'alto') => `<span class="chip-alerta ${nivel}">${icone('alerta')}${esc(txt)}</span>`;
const pillStatus = (st) => `<span class="pill st-${st}">${esc(STATUS[st] || st)}</span>`;
const avatar = (nome, cls = '') => `<span class="avatar ${cls}" aria-hidden="true">${esc(iniciais(nome))}</span>`;
const vazio = (titulo, texto = '', botao = '') => `<div class="vazio">${icone('marca')}<strong>${esc(titulo)}</strong>${texto ? `<p>${esc(texto)}</p>` : ''}${botao}</div>`;
const linkZap = (tel, msg, txt = 'WhatsApp', cls = 'btn sec') => {
  const href = linkWhatsApp(tel, msg);
  return href ? `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${icone('whats')}${esc(txt)}</a>` : '';
};

function cardAt(a, { dia = false } = {}) {
  const al = alertas(a.cliente?.anamnese);
  const chips = [
    a.mudanca_saude ? chipAlerta('Avisou mudança na saúde', 'alto') : '',
    ...al.slice(0, 3).map((x) => chipAlerta(x.rotulo, x.nivel)),
    al.length > 3 ? `<span class="chip">+${al.length - 3}</span>` : '',
  ].join('');
  return `<a class="card-at st-${a.status}" href="#atendimento-${esc(a.id)}">
    <span class="at-hora"><strong>${horaTexto(a.inicio, tz())}</strong><small>${horaTexto(a.fim, tz())}</small></span>
    <span class="at-info">
      ${dia ? `<span class="at-dia">${esc(diaAmigavel(chaveDia(a.inicio, tz()), tz()))}</span>` : ''}
      <span class="at-linha1"><span class="at-nome">${esc(a.cliente?.nome || 'Cliente')}</span>${pillStatus(a.status)}</span>
      ${a.servico ? `<span class="at-serv">${esc(a.servico)}</span>` : ''}
      ${chips ? `<span class="at-alertas">${chips}</span>` : ''}
    </span>
  </a>`;
}

function cardLivre(h, { acoes = true } = {}) {
  const passou = new Date(h.inicio) <= new Date();
  return `<div class="card-livre ${passou ? 'passou' : ''}">
    <span class="at-hora"><strong>${horaTexto(h.inicio, tz())}</strong><small>${horaTexto(h.fim, tz())}</small></span>
    <span class="livre-txt">${passou ? 'Horário não usado' : 'Livre'}</span>
    ${acoes && !passou ? `<span class="livre-acoes">
      <button type="button" class="btn mini" data-acao="agendar-slot" data-id="${esc(h.id)}">${icone('mais')}Agendar</button>
      <button type="button" class="btn-icone" data-acao="remover-slot" data-id="${esc(h.id)}" aria-label="Remover horário das ${horaTexto(h.inicio, tz())}">${icone('lixo')}</button>
    </span>` : ''}
  </div>`;
}

function linkAgendamento({ ficha = false } = {}) {
  const u = new URL('agendar.html', location.href);
  u.search = '';
  u.hash = '';
  if (!(CONFIG.SLUG_PADRAO && CONFIG.SLUG_PADRAO === S.perfil.slug)) u.searchParams.set('p', S.perfil.slug);
  if (ficha) u.searchParams.set('ficha', '1');
  return u.href;
}

// ---------- mensagens prontas de WhatsApp ----------
function quando(a) { return { k: chaveDia(a.inicio, tz()), h: horaTexto(a.inicio, tz()) }; }
const msg = {
  confirmacao(a) {
    const { k, h } = quando(a);
    return `Olá, ${primeiroNome(a.cliente?.nome)}! Seu horário no ${S.perfil.nome} está confirmado: ${diaLongo(k)}, às ${h}.`
      + (S.perfil.endereco ? `\nEndereço: ${S.perfil.endereco}` : '') + '\nQualquer imprevisto, me avise por aqui. Até lá! 🤍';
  },
  lembrete(a) {
    const { k, h } = quando(a);
    const dia = k === somarDias(hojeChave(tz()), 1) ? 'amanhã' : k === hojeChave(tz()) ? 'hoje' : `${diaLongo(k)}`;
    return `Oi, ${primeiroNome(a.cliente?.nome)}! Passando para lembrar do seu horário ${dia}, às ${h}. Te espero! 🤍`;
  },
  cancelamento(a) {
    const { k, h } = quando(a);
    return `Oi, ${primeiroNome(a.cliente?.nome)}. Precisei cancelar seu horário de ${diaLongo(k)}, às ${h}. Me desculpe! Se quiser remarcar, escolha outro horário aqui: ${linkAgendamento()}`;
  },
  ficha(c) {
    return `Oi, ${primeiroNome(c.nome)}! Para eu te atender com todo cuidado, preencha sua ficha de cuidado por este link: ${linkAgendamento({ ficha: true })}`;
  },
};

// =====================================================================
//  INÍCIO E LOGIN
// =====================================================================
/** Link de e-mail do Supabase vencido ou já usado volta com o erro no endereço
 *  (#error=access_denied&error_code=otp_expired&...): avisa e limpa o endereço. */
function tratarErroNoLink() {
  const CHAVES = ['error', 'error_code', 'error_description'];
  const hash = new URLSearchParams(location.hash.slice(1));
  const busca = new URLSearchParams(location.search);
  const origem = CHAVES.some((k) => hash.has(k)) ? hash : CHAVES.some((k) => busca.has(k)) ? busca : null;
  if (!origem) return;
  const txt = `${origem.get('error_code') || ''} ${origem.get('error_description') || ''}`;
  if (origem === hash) history.replaceState(null, '', location.pathname + location.search);
  else {
    CHAVES.forEach((k) => busca.delete(k));
    const resto = busca.toString();
    history.replaceState(null, '', location.pathname + (resto ? `?${resto}` : '') + location.hash);
  }
  toast(/expired|invalid/i.test(txt) ? 'Este link expirou ou já foi usado. Peça um novo.' : 'Não foi possível usar este link. Tente de novo ou peça um novo.', { tipo: 'erro', ms: 9000 });
}

async function iniciar() {
  tratarErroNoLink();
  registrarSW();
  try {
    S.api = await carregarApi();
  } catch (e) {
    console.error(e);
    raiz.innerHTML = `<div class="auth"><div class="auth-cartao"><h1>Não foi possível abrir</h1><p>${esc(mensagemErro(e))}</p></div></div>`;
    return;
  }
  S.api.aoMudarAuth((evento, sessao) => {
    if (evento === 'PASSWORD_RECOVERY') { S.recuperando = true; telaNovaSenha(); }
    else if (evento === 'SIGNED_OUT') { S.user = null; S.perfil = null; telaLogin(); }
    else if (evento === 'SIGNED_IN' && sessao && !S.user && !S.recuperando) entrouComSessao(sessao);
  });
  try {
    const sessao = await S.api.sessao();
    if (S.recuperando) return;
    if (!sessao) return telaLogin();
    await entrouComSessao(sessao);
  } catch (e) {
    console.error(e);
    telaLogin(mensagemErro(e));
  }
}

async function entrouComSessao(sessao) {
  if (S.user?.id === sessao.user.id && S.perfil) return;
  S.user = sessao.user;
  try {
    S.perfil = await S.api.meuPerfil();
  } catch (e) {
    console.error(e);
    return telaLogin(mensagemErro(e));
  }
  if (!S.perfil) return telaBoasVindas();
  abrirApp();
}

function abrirApp() {
  // sem o campo no banco (atualização ainda não rodada), fica a escolha guardada neste celular
  if ('aparencia' in S.perfil) aplicarAparencia(S.perfil.aparencia, K_APARENCIA);
  montarCasca();
  ligarTempoReal();
  if (!S.rotasLigadas) { addEventListener('hashchange', rotear); S.rotasLigadas = true; }
  rotear();
}

// Só move o foco depois que a pessoa já tocou na página: antes disso o navegador (e o visualizador) recusa.
const podeFocar = () => navigator.userActivation?.hasBeenActive ?? true;

function telaAuth(conteudo) {
  raiz.innerHTML = `<div class="auth">
    <div class="auth-marca">${simbolo(84)}<span>${esc(NOME_APP)}</span></div>
    <div class="auth-cartao">${conteudo}</div>
  </div>`;
  if (podeFocar()) raiz.querySelector('input')?.focus();
}

function telaLogin(aviso = '') {
  telaAuth(`<h1>Entrar</h1>
    <p class="sub">Sua agenda, suas clientes e as fichas de anamnese num só lugar.</p>
    ${aviso ? `<p class="aviso">${esc(aviso)}</p>` : ''}
    <form id="f-login" class="form" novalidate>
      <label class="campo"><span>E-mail</span><input id="l-email" type="email" autocomplete="email" required></label>
      <label class="campo"><span>Senha</span><input id="l-senha" type="password" autocomplete="current-password" required></label>
      <p class="erro-form" hidden></p>
      <button class="btn largo" type="submit">Entrar</button>
    </form>
    <div class="auth-links">
      <button type="button" class="btn-link" data-acao="tela-criar">Criar conta grátis</button>
      <button type="button" class="btn-link" data-acao="tela-recuperar">Esqueci a senha</button>
    </div>`);
}

function telaCriarConta() {
  telaAuth(`<h1>Criar conta</h1>
    <p class="sub">Leva um minuto. Depois é só montar a agenda e mandar o link para as clientes.</p>
    <form id="f-criar" class="form" novalidate>
      <label class="campo"><span>E-mail</span><input id="c-email" type="email" autocomplete="email" required></label>
      <label class="campo"><span>Senha (mínimo 6 caracteres)</span><input id="c-senha" type="password" autocomplete="new-password" required minlength="6"></label>
      <p class="erro-form" hidden></p>
      <button class="btn largo" type="submit">Criar conta</button>
    </form>
    <div class="auth-links"><button type="button" class="btn-link" data-acao="tela-login">Já tenho conta</button></div>`);
}

function telaRecuperar() {
  telaAuth(`<h1>Recuperar senha</h1>
    <p class="sub">Enviaremos um link para você criar uma senha nova.</p>
    <form id="f-recuperar" class="form" novalidate>
      <label class="campo"><span>E-mail</span><input id="r-email" type="email" autocomplete="email" required></label>
      <p class="erro-form" hidden></p>
      <button class="btn largo" type="submit">Enviar link</button>
    </form>
    <div class="auth-links"><button type="button" class="btn-link" data-acao="tela-login">Voltar para o login</button></div>`);
}

function telaNovaSenha() {
  telaAuth(`<h1>Nova senha</h1>
    <form id="f-nova-senha" class="form" novalidate>
      <label class="campo"><span>Nova senha (mínimo 6 caracteres)</span><input id="n-senha" type="password" autocomplete="new-password" required minlength="6"></label>
      <p class="erro-form" hidden></p>
      <button class="btn largo" type="submit">Salvar senha</button>
    </form>`);
}

function telaBoasVindas() {
  telaAuth(`<h1>Vamos montar sua agenda</h1>
    <p class="sub">Poucas informações e você já pode mandar o link para as clientes.</p>
    <form id="f-perfil-novo" class="form" novalidate>
      <label class="campo"><span>Nome do seu studio (ou seu nome profissional)</span><input id="o-nome" required maxlength="80" placeholder="Ex.: Studio Ana Unhas"></label>
      <label class="campo"><span>Seu link de agendamento</span>
        <span class="prefixo"><span>?p=</span><input id="o-slug" required maxlength="40" autocapitalize="off" spellcheck="false"></span>
        <small id="o-slug-msg" class="dica">Use letras, números e hífen.</small></label>
      <label class="campo"><span>Como você quer ser chamada? <span class="opc">opcional</span></span><input id="o-apelido" maxlength="40" autocomplete="given-name" placeholder="Ex.: Ana"></label>
      <label class="campo"><span>Seu WhatsApp</span><input id="o-whats" inputmode="tel" autocomplete="tel" placeholder="(11) 98765-4321"></label>
      <p class="erro-form" hidden></p>
      <button class="btn largo" type="submit">Começar</button>
    </form>`);
  const nome = $('#o-nome'), slug = $('#o-slug');
  let mexeu = false;
  nome.addEventListener('input', () => { if (!mexeu) slug.value = slugify(nome.value); });
  slug.addEventListener('input', () => { mexeu = true; });
  $('#o-whats').addEventListener('input', (e) => { e.target.value = mascaraTelefone(e.target.value); });
}

function erroForm(form, texto) {
  const p = form.querySelector('.erro-form');
  if (!p) return toast(texto, { tipo: 'erro' });
  p.textContent = texto;
  p.hidden = !texto;
}

async function enviarFormAuth(form) {
  const botao = form.querySelector('[type=submit]');
  erroForm(form, '');
  limparErros(form);
  const v = (id) => form.querySelector('#' + id)?.value.trim() || '';
  const c = (id) => form.querySelector('#' + id);
  const emailCerto = (id) => {
    if (!v(id)) { erroCampo(c(id)); return false; }
    if (!/^\S+@\S+\.\S+$/.test(v(id))) { erroCampo(c(id), 'Confira o e-mail.'); return false; }
    return true;
  };
  const senhaCerta = (id) => {
    if (c(id).value.length >= 6) return true;
    erroCampo(c(id), c(id).value ? 'A senha precisa ter pelo menos 6 caracteres.' : undefined);
    return false;
  };
  try {
    await comCarregando(botao, async () => {
      if (form.id === 'f-login') {
        if (!v('l-email')) return erroCampo(c('l-email'));
        if (!c('l-senha').value) return erroCampo(c('l-senha'));
        const s = await S.api.entrar(v('l-email'), form.querySelector('#l-senha').value);
        await entrouComSessao(s);
      } else if (form.id === 'f-criar') {
        if (!emailCerto('c-email') || !senhaCerta('c-senha')) return;
        const r = await S.api.criarConta(v('c-email'), form.querySelector('#c-senha').value);
        if (r?.precisaConfirmar) telaLogin('Conta criada! Abra o e-mail que enviamos e toque no link de confirmação. Depois, entre aqui.');
        else { const s = await S.api.sessao(); if (s) await entrouComSessao(s); else telaLogin('Conta criada! Agora é só entrar.'); }
      } else if (form.id === 'f-recuperar') {
        if (!emailCerto('r-email')) return;
        await S.api.recuperarSenha(v('r-email'));
        telaLogin('Se este e-mail tiver conta, você vai receber um link para criar uma senha nova.');
      } else if (form.id === 'f-nova-senha') {
        if (!senhaCerta('n-senha')) return;
        await S.api.definirNovaSenha(form.querySelector('#n-senha').value);
        S.recuperando = false;
        history.replaceState(null, '', location.pathname);
        toast('Senha alterada!');
        const s = await S.api.sessao();
        if (s) await entrouComSessao(s); else telaLogin('Senha alterada. Entre com a senha nova.');
      } else if (form.id === 'f-perfil-novo') {
        const nome = v('o-nome'), slug = slugify(v('o-slug')), whats = normalizarTelefone(v('o-whats'));
        if (nome.length < 2) return erroCampo(c('o-nome'));
        if (slug.length < 3) return erroCampo(c('o-slug'), slug ? 'O link precisa ter pelo menos 3 letras.' : undefined);
        if (whats && !telefoneValido(whats)) return erroCampo(c('o-whats'), TEL_INVALIDO);
        if (!(await S.api.slugDisponivel(slug))) return erroCampo(c('o-slug'), 'Este link já está em uso. Tente outro.');
        const apelido = v('o-apelido');
        S.perfil = await S.api.salvarPerfil({ nome, slug, whatsapp: whats });
        if (apelido && 'apelido' in S.perfil) S.perfil = await S.api.salvarPerfil({ apelido });
        location.hash = '#agenda';
        abrirApp();
        setTimeout(() => toast('Tudo pronto! Agora monte sua agenda com os horários disponíveis.', { ms: 6000 }), 400);
      }
    });
  } catch (e) {
    console.error(e);
    erroForm(form, e.amigavel || mensagemErro(e));
  }
}

// =====================================================================
//  CASCA, ROTAS E ATUALIZAÇÃO EM TEMPO REAL
// =====================================================================
function montarCasca() {
  raiz.innerHTML = `<div class="tela">
    ${MODO === 'demo' && !emPonte() ? `<div class="faixa-demo">Demonstração com dados de exemplo · <button type="button" class="btn-link" data-acao="resetar-demo">recomeçar</button></div>` : ''}
    <header class="topo">
      <button type="button" class="btn-icone voltar" data-acao="voltar" aria-label="Voltar" hidden>${icone('voltar')}</button>
      <span class="topo-marca">${simbolo(40)}</span>
      <div class="topo-txt"><span class="topo-studio">${esc(S.perfil.nome)}</span><h1 id="titulo">Hoje</h1></div>
      <a class="btn-icone sino" href="#notificacoes" aria-label="Avisos">${icone('sino')}<span class="badge" hidden></span></a>
      <a class="btn-icone" href="#ajustes" aria-label="Ajustes">${icone('engrenagem')}</a>
    </header>
    <main id="conteudo" class="conteudo" tabindex="-1"></main>
    <nav class="abas" aria-label="Seções do app">
      ${ABAS.map((h) => `<a href="#${h}" class="aba" data-aba="${h}">${icone(ICONES_ABAS[h] || h)}<span>${NOMES_ABAS[h]}</span></a>`).join('')}
    </nav>
  </div>`;
  atualizarBadge();
}

function rotear() {
  if (!S.perfil || !$('#conteudo')) return;
  fecharTodasFolhas();
  const h = location.hash.slice(1);
  const m = h.match(/^(cliente|atendimento|ficha)-([\w-]+)$/);
  let nome = m ? m[1] : h, param = m ? m[2] : null;
  if (!m && ![...ABAS, 'ajustes', 'aparencia', 'notificacoes'].includes(nome)) nome = 'hoje';
  const detalhe = !ABAS.includes(nome);
  if (nome === 'aparencia') S.ultimaAba = 'link';
  if (!detalhe) { S.ultimaAba = nome; S.pilha = []; }
  else if (S.hashAtual && S.hashAtual !== '#' + h) {
    // voltou pelo botão do celular? então desempilha em vez de empilhar
    if (S.pilha[S.pilha.length - 1] === '#' + h) S.pilha.pop(); else S.pilha.push(S.hashAtual);
  }
  S.hashAtual = '#' + (detalhe ? h : nome);
  S.view = nome; S.param = param; S.ap = null;
  $('.tela').dataset.view = nome;
  $$('.aba').forEach((a) => {
    const ativa = a.dataset.aba === (detalhe ? S.ultimaAba : nome);
    a.classList.toggle('ativa', ativa);
    if (ativa) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('.voltar').hidden = !detalhe;
  renderView();
}

function voltar() {
  const destino = S.pilha.pop() || '#' + S.ultimaAba;
  S.hashAtual = '';
  location.hash = destino;
}

const VIEWS = {
  hoje: () => vHoje(), agenda: () => vAgenda(), clientes: () => vClientes(), fichas: () => vFichas(), link: () => vLink(),
  aparencia: () => vAparencia(), ajustes: () => vAjustes(), notificacoes: () => vNotificacoes(),
  cliente: (id) => vCliente(id), atendimento: (id) => vAtendimento(id), ficha: (id) => vFicha(id),
};

async function renderView({ silencioso = false } = {}) {
  const meu = ++S.render;
  const c = $('#conteudo');
  if (!c) return;
  const rolagem = silencioso ? c.scrollTop : 0;
  if (!silencioso) c.innerHTML = carregandoHTML();
  try {
    const v = await VIEWS[S.view](S.param);
    if (meu !== S.render) return;
    $('#titulo').textContent = v.titulo;
    document.title = `${v.titulo} · ${NOME_APP}`;
    c.innerHTML = v.html;
    v.montar?.(c);
    c.scrollTop = rolagem;
    if (!silencioso && podeFocar()) c.focus({ preventScroll: true });
  } catch (e) {
    console.error(e);
    if (meu !== S.render) return;
    c.innerHTML = vazio('Não foi possível carregar', mensagemErro(e), '<button type="button" class="btn" data-acao="recarregar">Tentar de novo</button>');
  }
}

let tAtualizar;
function agendarAtualizacao() { clearTimeout(tAtualizar); tAtualizar = setTimeout(atualizarSilencioso, 250); }
function atualizarSilencioso() {
  const c = $('#conteudo');
  if (['ajustes', 'aparencia'].includes(S.view) || !c) return;
  const ativo = document.activeElement;
  const digitando = ativo && c.contains(ativo) && /INPUT|TEXTAREA|SELECT/.test(ativo.tagName);
  // texto digitado e ainda não salvo (ex.: anotação da cliente, busca) também não pode sumir
  const naoSalvo = $$('input, textarea', c).some((i) => !['radio', 'checkbox'].includes(i.type) && i.value !== i.defaultValue);
  if (digitando || naoSalvo) { clearTimeout(tAtualizar); tAtualizar = setTimeout(atualizarSilencioso, 3000); return; }
  renderView({ silencioso: true });
}

let tempoRealLigado = false;
function ligarTempoReal() {
  contarNaoLidas();
  if (tempoRealLigado) return;
  tempoRealLigado = true;
  S.api.aoNotificar((n) => {
    S.naoLidas++;
    atualizarBadge();
    toast(`${n.titulo}: ${n.mensagem}`, {
      tipo: 'destaque', ms: 9000,
      acao: n.agendamento_id ? { texto: 'Ver', fn: () => { location.hash = '#atendimento-' + n.agendamento_id; } } : null,
    });
    try { navigator.vibrate?.([90, 50, 90]); } catch { /* sem vibração */ }
    tocarAviso();
    agendarAtualizacao();
  });
  S.api.aoMudarAgenda(() => { S.clientes = null; agendarAtualizacao(); });
}

async function contarNaoLidas() {
  try {
    const ns = await S.api.notificacoes();
    S.naoLidas = ns.filter((n) => !n.lida).length;
    atualizarBadge();
  } catch { /* ignora */ }
}

function atualizarBadge() {
  const b = $('.sino .badge');
  if (!b) return;
  b.hidden = !S.naoLidas;
  b.textContent = S.naoLidas > 9 ? '9+' : String(S.naoLidas);
  $('.sino').setAttribute('aria-label', S.naoLidas ? `Avisos, ${S.naoLidas} novo${S.naoLidas > 1 ? 's' : ''}` : 'Avisos');
}

let ctxAudio;
function tocarAviso() {
  try {
    ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
    if (ctxAudio.state === 'suspended') ctxAudio.resume();
    const t = ctxAudio.currentTime;
    [[880, 0], [1318, 0.13]].forEach(([f, d]) => {
      const o = ctxAudio.createOscillator(), g = ctxAudio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.12, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.4);
      o.connect(g).connect(ctxAudio.destination);
      o.start(t + d); o.stop(t + d + 0.45);
    });
  } catch { /* sem som */ }
}

// =====================================================================
//  HOJE
// =====================================================================
const plural = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;

function proximoHTML(a) {
  const k = chaveDia(a.inicio, tz());
  const agora = new Date(a.inicio) <= new Date();
  const al = alertas(a.cliente?.anamnese);
  const chips = [
    a.mudanca_saude ? chipAlerta('Avisou mudança na saúde', 'alto') : '',
    ...al.slice(0, 3).map((x) => chipAlerta(x.rotulo, x.nivel)),
    al.length > 3 ? `<span class="chip">+${al.length - 3}</span>` : '',
  ].join('');
  return `<a class="proximo" href="#atendimento-${esc(a.id)}">
    <span class="proximo-topo"><span>${agora ? 'Atendimento de agora' : `Próximo horário${k === hojeChave(tz()) ? '' : ` · ${esc(diaAmigavel(k, tz()))}`}`}</span>${pillStatus(a.status)}</span>
    <span class="proximo-corpo">
      <span class="proximo-hora">${horaTexto(a.inicio, tz())}</span>
      <span class="proximo-nome"><strong>${esc(a.cliente?.nome || 'Cliente')}</strong><span>${esc([a.servico, `até ${horaTexto(a.fim, tz())}`].filter(Boolean).join(' · '))}</span></span>
    </span>
    ${chips ? `<span class="at-alertas">${chips}</span>` : ''}
  </a>`;
}

async function vHoje() {
  const hoje = hojeChave(tz());
  const [ags, horas] = await Promise.all([
    S.api.agendamentos(inicioDia(hoje), inicioDia(somarDias(hoje, 15))),
    S.api.horarios(inicioDia(hoje), inicioDia(somarDias(hoje, 1))),
  ]);
  const ativos = ags.filter(ATIVO).sort((x, y) => x.inicio.localeCompare(y.inicio));
  const deHoje = ativos.filter((a) => chaveDia(a.inicio, tz()) === hoje);
  const ocupados = new Set(ativos.map((a) => a.horario_id));
  const livresHoje = horas.filter((h) => !ocupados.has(h.id) && new Date(h.inicio) > new Date());
  const pendentes = ativos.filter((a) => a.status === 'pendente');
  const semana = ativos.filter((a) => { const k = chaveDia(a.inicio, tz()); return k > hoje && k <= somarDias(hoje, 7); }).length;
  // o próximo atendimento fica em destaque no alto e não se repete nas listas
  const proximo = ativos.find((a) => a.status === 'confirmado' && new Date(a.fim) > new Date());
  const seguintes = ativos.filter((a) => chaveDia(a.inicio, tz()) > hoje && a !== proximo).slice(0, 6);
  const itens = [
    ...deHoje.filter((a) => a !== proximo).map((a) => ({ t: a.inicio, html: cardAt(a) })),
    ...livresHoje.map((h) => ({ t: h.inicio, html: cardLivre(h) })),
  ].sort((x, y) => x.t.localeCompare(y.t));
  const nome = (S.perfil.apelido || '').trim();

  return {
    titulo: 'Hoje',
    html: `
      <section class="ola">
        <p class="ola-data">${esc(diaLongo(hoje))}</p>
        <h2>${esc(saudacao(tz()))}${nome ? `, ${esc(nome)}` : ''}.</h2>
        <p>Seus horários de hoje</p>
      </section>
      ${proximo ? proximoHTML(proximo) : ''}
      <div class="acao-dia">
        <button type="button" class="btn largo grande" data-acao="novo">${icone('mais')}Novo horário</button>
        <div class="atalhos">
          <a class="btn sec" href="#agenda">${icone('agenda')}Ver agenda</a>
          <button type="button" class="btn sec" data-acao="copiar-link">${icone('copiar')}Copiar meu link</button>
        </div>
      </div>
      ${pendentes.length ? `<section class="bloco destaque-pend">
        <h3>${pendentes.length === 1 ? 'Um pedido aguarda' : `${pendentes.length} pedidos aguardam`} sua confirmação</h3>
        <div class="lista">${pendentes.map((a) => cardAt(a, { dia: true })).join('')}</div>
      </section>` : ''}
      ${itens.length ? `<section class="bloco" id="bloco-hoje">
        <h3>${proximo && chaveDia(proximo.inicio, tz()) === hoje ? 'Mais horários de hoje' : 'Agenda de hoje'}</h3>
        <p class="bloco-sub">${plural(deHoje.length, 'atendimento hoje', 'atendimentos hoje')} · ${plural(livresHoje.length, 'horário livre', 'horários livres')}</p>
        <div class="lista linha-tempo">${itens.map((i) => i.html).join('')}</div>
      </section>` : ''}
      ${!deHoje.length && !livresHoje.length ? vazio('Nenhum horário hoje.', 'Que tal compartilhar seu link para as clientes agendarem?',
        `<button type="button" class="btn" data-acao="copiar-link">${icone('copiar')}Copiar meu link</button>`) : ''}
      ${seguintes.length ? `<section class="bloco" id="bloco-proximos">
        <h3>Próximos atendimentos</h3>
        <p class="bloco-sub">${plural(semana, 'atendimento', 'atendimentos')} nos próximos 7 dias</p>
        <div class="lista">${seguintes.map((a) => cardAt(a, { dia: true })).join('')}</div>
      </section>` : ''}`,
  };
}

/** Botão "+ Novo horário": marcar uma cliente ou abrir um horário livre no link. */
function folhaNovo() {
  const f = abrirFolha({
    titulo: 'Novo horário',
    classe: 'pequena',
    corpo: `<div class="opcoes">
      <button type="button" class="opcao" data-novo="cliente"><span class="op-ic">${icone('usuario')}</span>
        <span><strong>Marcar uma cliente</strong><small>Escolha a cliente, o dia e a hora</small></span>${icone('dir')}</button>
      <button type="button" class="opcao" data-novo="livre"><span class="op-ic">${icone('agenda')}</span>
        <span><strong>Abrir horário livre</strong><small>Fica disponível no seu link</small></span>${icone('dir')}</button>
    </div>`,
  });
  f.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-novo]');
    if (!b) return;
    f.fechar();
    if (b.dataset.novo === 'cliente') folhaAgendar(); else folhaNovoHorario();
  });
}

// =====================================================================
//  AGENDA
// =====================================================================
async function vAgenda() {
  const hoje = hojeChave(tz());
  if (!S.mes) { const [y, m] = hoje.split('-').map(Number); S.mes = { ano: y, mes: m }; }
  const { ano, mes } = S.mes;
  const ini = `${ano}-${pad(mes)}-01`, fim = somarMeses(ini, 1);
  if (!S.dia || S.dia < ini || S.dia >= fim) S.dia = hoje >= ini && hoje < fim ? hoje : ini;
  const [horas, ags] = await Promise.all([
    S.api.horarios(inicioDia(ini), inicioDia(fim)),
    S.api.agendamentos(inicioDia(ini), inicioDia(fim)),
  ]);
  S.cacheAgenda = { horas, ags };
  return {
    titulo: 'Agenda',
    html: `
      <div class="barra-acoes">
        <button type="button" class="btn" data-acao="montar-agenda">${icone('agenda')}Montar agenda</button>
        <p class="dica">Escolha semana, quinzena ou mês e os horários de atendimento.</p>
      </div>
      <div class="agenda-grade">
        <div class="cartao cal-cartao" id="cal-box">${calHTML()}</div>
        <section class="cartao dia-painel" id="dia-painel">${painelDiaHTML()}</section>
      </div>
      <p class="legenda"><i class="m-ocup"></i>agendado <i class="m-livre"></i>livre</p>`,
  };
}

function infoMes() {
  const { horas, ags } = S.cacheAgenda;
  const ativos = ags.filter(ATIVO);
  const ocup = new Set(ativos.map((a) => a.horario_id).filter(Boolean));
  const info = {};
  const add = (k, campo) => { (info[k] ||= { livres: 0, ocupados: 0 })[campo]++; };
  for (const h of horas) {
    if (ocup.has(h.id)) continue;
    if (new Date(h.inicio) > new Date()) add(chaveDia(h.inicio, tz()), 'livres');
  }
  for (const a of ativos) add(chaveDia(a.inicio, tz()), 'ocupados');
  return info;
}

function calHTML() {
  return calendarioHTML({ ano: S.mes.ano, mes: S.mes.mes, info: infoMes(), selecionado: S.dia, hoje: hojeChave(tz()) });
}

function painelDiaHTML() {
  const { horas, ags } = S.cacheAgenda;
  const dia = S.dia;
  const doDia = (x) => chaveDia(x.inicio, tz()) === dia;
  const agsDia = ags.filter(doDia);
  const ativos = agsDia.filter(ATIVO);
  const ocup = new Set(ativos.map((a) => a.horario_id).filter(Boolean));
  const livres = horas.filter((h) => doDia(h) && !ocup.has(h.id));
  const cancelados = agsDia.filter((a) => !ATIVO(a));
  const itens = [
    ...ativos.map((a) => ({ t: a.inicio, html: cardAt(a) })),
    ...livres.map((h) => ({ t: h.inicio, html: cardLivre(h) })),
  ].sort((x, y) => x.t.localeCompare(y.t));
  const livresFuturos = livres.filter((h) => new Date(h.inicio) > new Date()).length;
  const passado = dia < hojeChave(tz());
  return `
    <header class="dia-topo">
      <div><h3>${esc(diaLongo(dia))}</h3>
      <p class="sub">${ativos.length} agendado${ativos.length === 1 ? '' : 's'} · ${livresFuturos} livre${livresFuturos === 1 ? '' : 's'}</p></div>
    </header>
    ${itens.length ? `<div class="lista linha-tempo">${itens.map((i) => i.html).join('')}</div>`
      : `<p class="vazio-txt">${passado ? 'Nenhum atendimento neste dia.' : 'Nenhum horário neste dia. Adicione um horário ou use “Montar agenda”.'}</p>`}
    ${cancelados.length ? `<details class="cancelados"><summary>${cancelados.length} cancelado${cancelados.length > 1 ? 's' : ''}</summary>
      <div class="lista">${cancelados.map((a) => cardAt(a)).join('')}</div></details>` : ''}
    ${passado ? '' : `<div class="dia-acoes">
      <button type="button" class="btn sec" data-acao="novo-horario" data-dia="${dia}">${icone('mais')}Adicionar horário</button>
      ${livresFuturos ? `<button type="button" class="btn sec" data-acao="liberar-dia" data-dia="${dia}">${icone('bloquear')}Fechar este dia</button>` : ''}
    </div>`}`;
}

function selecionarDia(chave) {
  S.dia = chave;
  $('#cal-box').innerHTML = calHTML();
  $('#dia-painel').innerHTML = painelDiaHTML();
  if (innerWidth < 900) $('#dia-painel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function mudarMes(delta) {
  let { ano, mes } = S.mes;
  mes += delta;
  if (mes < 1) { mes = 12; ano--; }
  if (mes > 12) { mes = 1; ano++; }
  S.mes = { ano, mes };
  S.dia = null;
  renderView();
}

// ---------- montar agenda (semana / quinzena / mês) ----------
const hhmm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const minutos = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
function sugestaoHorarios(dur) {
  const out = [];
  for (let m = 8 * 60; m + dur <= 20 * 60; m += dur) out.push(hhmm(m));
  return out.length ? out : ['08:00'];
}
const DURACOES = [30, 45, 60, 90, 120, 150, 180, 210, 240, 270, 300, 360];

function fimDoPeriodo(st) {
  if (st.periodo === 'semana') return somarDias(st.inicio, 7);
  if (st.periodo === 'quinzena') return somarDias(st.inicio, 15);
  return somarMeses(st.inicio, 1);
}

async function calcularLote(st) {
  const fim = fimDoPeriodo(st);
  const existentes = await S.api.horarios(inicioDia(st.inicio), inicioDia(fim));
  const novos = [], conflitos = [];
  const dias = new Set();
  const agora = new Date();
  for (let d = st.inicio; d < fim; d = somarDias(d, 1)) {
    if (!st.dias.includes(diaSemana(d))) continue;
    for (const hh of [...st.horas].sort()) {
      const ini = paraInstante(d, hh, tz());
      const fimH = new Date(ini.getTime() + st.dur * 60000);
      if (ini <= agora) continue;
      if ([...existentes, ...novos].some((x) => sobrepoe(ini, fimH, x.inicio, x.fim))) { conflitos.push(ini); continue; }
      novos.push({ inicio: ini.toISOString(), fim: fimH.toISOString() });
      dias.add(d);
    }
  }
  return { novos, conflitos: conflitos.length, dias: dias.size, fim };
}

function folhaMontarAgenda() {
  const hoje = hojeChave(tz());
  const st = { periodo: 'semana', inicio: hoje, dias: [1, 2, 3, 4, 5, 6], dur: S.perfil.duracao_padrao || 180 };
  st.horas = sugestaoHorarios(st.dur).slice(0, 3);
  const f = abrirFolha({
    titulo: 'Montar agenda',
    classe: 'larga',
    corpo: `<form id="f-lote" class="form" novalidate>
      <fieldset class="campo"><legend>Período</legend>
        <div class="seg">
          ${[['semana', 'Semana'], ['quinzena', 'Quinzena'], ['mes', 'Mês']].map(([v, t]) => `
            <input type="radio" class="sr" name="lote-periodo" id="lote-p-${v}" value="${v}" ${v === st.periodo ? 'checked' : ''}><label for="lote-p-${v}">${t}</label>`).join('')}
        </div>
      </fieldset>
      <label class="campo"><span>Começando em</span><input type="date" id="lote-inicio" value="${hoje}" min="${hoje}"></label>
      <fieldset class="campo"><legend>Dias de atendimento</legend>
        <div class="pills dias">
          ${DIAS_CURTOS.map((d, i) => `<input type="checkbox" class="sr" id="lote-d-${i}" value="${i}" ${st.dias.includes(i) ? 'checked' : ''}><label for="lote-d-${i}">${d[0].toUpperCase() + d.slice(1)}</label>`).join('')}
        </div>
      </fieldset>
      <label class="campo"><span>Duração de cada atendimento</span>
        <select id="lote-dur">${DURACOES.map((m) => `<option value="${m}" ${m === st.dur ? 'selected' : ''}>${duracaoTexto(m)}</option>`).join('')}</select></label>
      <fieldset class="campo"><legend>Horários de início</legend>
        <div class="chips-edit" id="lote-horas"></div>
        <div class="linha-add">
          <input type="time" id="lote-nova-hora" value="17:00" step="900" aria-label="Novo horário de início">
          <button type="button" class="btn sec" id="lote-add">${icone('mais')}Adicionar</button>
          <button type="button" class="btn-link" id="lote-sugerir">Usar sugestão</button>
        </div>
        <p class="dica" id="lote-aviso"></p>
      </fieldset>
      <div class="previa" id="lote-previa" aria-live="polite">Calculando…</div>
    </form>`,
    rodape: `<button type="button" class="btn largo" id="lote-criar" disabled>Criar horários</button>`,
  });
  const el = f.el;
  let calc = null, seq = 0;
  const desenharHoras = () => {
    st.horas.sort();
    el.querySelector('#lote-horas').innerHTML = st.horas.length
      ? st.horas.map((h) => `<span class="chip-x">${h}–${hhmm((minutos(h) + st.dur) % 1440)}<button type="button" data-rm-hora="${h}" aria-label="Remover ${h}">${icone('x')}</button></span>`).join('')
      : '<span class="dica">Nenhum horário. Adicione pelo menos um.</span>';
    const avisos = [];
    for (let i = 1; i < st.horas.length; i++) {
      if (minutos(st.horas[i]) - minutos(st.horas[i - 1]) < st.dur) avisos.push(`${st.horas[i - 1]} e ${st.horas[i]}`);
    }
    el.querySelector('#lote-aviso').textContent = avisos.length
      ? `Atenção: com atendimentos de ${duracaoTexto(st.dur)}, ${avisos.join('; ')} ficam sobrepostos — o segundo horário será pulado.` : '';
  };
  const previa = async () => {
    const meu = ++seq;
    const box = el.querySelector('#lote-previa');
    const btn = el.querySelector('#lote-criar');
    if (!st.horas.length || !st.dias.length) {
      box.innerHTML = 'Escolha pelo menos um dia e um horário.';
      btn.disabled = true;
      return;
    }
    box.textContent = 'Calculando…';
    try {
      const r = await calcularLote(st);
      if (meu !== seq) return;
      calc = r;
      const ate = dataCurta(somarDias(r.fim, -1));
      box.innerHTML = r.novos.length
        ? `<strong>${r.novos.length} horário${r.novos.length > 1 ? 's' : ''}</strong> em <strong>${r.dias} dia${r.dias > 1 ? 's' : ''}</strong>, de ${dataCurta(st.inicio)} a ${ate}.`
          + (r.conflitos ? `<br><span class="sub">${r.conflitos} já existia${r.conflitos > 1 ? 'm' : ''} ou bate${r.conflitos > 1 ? 'm' : ''} com outro horário e ${r.conflitos > 1 ? 'serão pulados' : 'será pulado'}.</span>` : '')
        : `Nenhum horário novo para criar de ${dataCurta(st.inicio)} a ${ate}.${r.conflitos ? ' Os horários escolhidos já existem.' : ''}`;
      btn.disabled = !r.novos.length;
      btn.textContent = r.novos.length ? `Criar ${r.novos.length} horário${r.novos.length > 1 ? 's' : ''}` : 'Criar horários';
    } catch (e) {
      box.textContent = mensagemErro(e);
    }
  };
  const tudo = () => { desenharHoras(); previa(); };
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'lote-periodo') st.periodo = t.value;
    else if (t.id === 'lote-inicio') st.inicio = t.value && t.value >= hoje ? t.value : hoje;
    else if (t.id.startsWith('lote-d-')) st.dias = $$('.pills.dias input:checked', el).map((i) => +i.value);
    else if (t.id === 'lote-dur') st.dur = +t.value;
    else return;
    tudo();
  });
  el.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rm-hora]');
    if (rm) { st.horas = st.horas.filter((h) => h !== rm.dataset.rmHora); tudo(); }
    else if (e.target.closest('#lote-add')) {
      const v = el.querySelector('#lote-nova-hora').value;
      if (v && !st.horas.includes(v)) { st.horas.push(v); tudo(); }
    } else if (e.target.closest('#lote-sugerir')) { st.horas = sugestaoHorarios(st.dur); tudo(); }
  });
  el.querySelector('#lote-criar').addEventListener('click', (e) => comCarregando(e.currentTarget, async () => {
    if (!calc?.novos.length) return;
    try {
      const n = await S.api.criarHorarios(calc.novos);
      f.fechar();
      toast(n ? `${n} horário${n > 1 ? 's' : ''} criado${n > 1 ? 's' : ''}! As clientes já podem agendar.` : 'Nenhum horário novo foi criado.');
      const [y, m] = st.inicio.split('-').map(Number);
      S.mes = { ano: y, mes: m };
      S.dia = st.inicio;
      if (S.view === 'agenda') renderView(); else location.hash = '#agenda';
    } catch (err) {
      toast(mensagemErro(err), { tipo: 'erro' });
    }
  }));
  tudo();
}

function folhaNovoHorario(diaFixo = null) {
  const hoje = hojeChave(tz());
  const dur = S.perfil.duracao_padrao || 180;
  const f = abrirFolha({
    titulo: diaFixo ? 'Adicionar horário' : 'Abrir horário livre',
    classe: 'pequena',
    corpo: `<form id="f-horario" class="form" novalidate>
      ${diaFixo ? `<p class="sub">${esc(diaLongo(diaFixo))}</p>` : `<label class="campo"><span>Dia</span><input type="date" id="h-dia" value="${hoje}" min="${hoje}" required></label>`}
      <div class="duas">
        <label class="campo"><span>Início</span><input type="time" id="h-ini" value="08:00" step="900" required></label>
        <label class="campo"><span>Duração</span><select id="h-dur">${DURACOES.map((m) => `<option value="${m}" ${m === dur ? 'selected' : ''}>${duracaoTexto(m)}</option>`).join('')}</select></label>
      </div>
      <p class="erro-form" hidden></p>
    </form>`,
    rodape: `<button type="submit" class="btn largo" form="f-horario">Adicionar</button>`,
  });
  f.el.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    comCarregando(f.el.querySelector('[type=submit]'), async () => {
      const dia = diaFixo || form.querySelector('#h-dia').value;
      if (!dia) return erroCampo(form.querySelector('#h-dia'));
      const ini = paraInstante(dia, form.querySelector('#h-ini').value || '08:00', tz());
      if (ini <= new Date()) return erroCampo(form.querySelector('#h-ini'), 'Esse horário já passou. Escolha outro.');
      const fim = new Date(ini.getTime() + (+form.querySelector('#h-dur').value) * 60000);
      try {
        const n = await S.api.criarHorarios([{ inicio: ini.toISOString(), fim: fim.toISOString() }]);
        if (!n) return erroForm(form, 'Esse horário bate com outro que já existe neste dia.');
        f.fechar();
        toast('Horário adicionado.');
        renderView({ silencioso: true });
      } catch (err) { erroForm(form, mensagemErro(err)); }
    });
  });
}

// ---------- agendar uma cliente manualmente ----------
async function carregarClientes() {
  if (!S.clientes) S.clientes = await S.api.clientes();
  return S.clientes;
}

async function livresProximos(dias = 45) {
  const ini = new Date().toISOString();
  const fim = inicioDia(somarDias(hojeChave(tz()), dias));
  const [horas, ags] = await Promise.all([S.api.horarios(ini, fim), S.api.agendamentos(ini, fim)]);
  const ocup = new Set(ags.filter(ATIVO).map((a) => a.horario_id));
  return horas.filter((h) => !ocup.has(h.id) && new Date(h.inicio) > new Date());
}

async function folhaAgendar({ horario = null, cliente = null } = {}) {
  let clientes = [], livres = [];
  try {
    [clientes, livres] = await Promise.all([cliente ? [] : carregarClientes(), horario ? [] : livresProximos()]);
  } catch (e) { return toast(mensagemErro(e), { tipo: 'erro' }); }
  const porDia = {};
  livres.forEach((h) => { (porDia[chaveDia(h.inicio, tz())] ||= []).push(h); });
  const hoje = hojeChave(tz());
  const dur = S.perfil.duracao_padrao || 180;
  const blocoHorario = horario
    ? `<div class="resumo-linha">${icone('agenda')}<div><strong>${esc(diaLongo(chaveDia(horario.inicio, tz())))}</strong><span>${intervaloTexto(horario.inicio, horario.fim, tz())}</span></div></div>`
    : `<fieldset class="campo"><legend>Dia e hora</legend>
        ${livres.length ? `<div class="seg">
          <input type="radio" class="sr" name="ag-quando" id="ag-q-l" value="livre" checked><label for="ag-q-l">Horários livres</label>
          <input type="radio" class="sr" name="ag-quando" id="ag-q-o" value="outro"><label for="ag-q-o">Outro horário</label>
        </div>
        <div data-quando="livre" class="lista-escolha alta">${Object.entries(porDia).map(([k, hs]) => `
          <p class="grupo-dia">${esc(diaAmigavel(k, tz()))} · ${esc(diaCurto(k))}</p>
          <div class="pills">${hs.map((h) => `<input type="radio" class="sr" name="ag-horario" id="ag-h-${esc(h.id)}" value="${esc(h.id)}"><label for="ag-h-${esc(h.id)}">${horaTexto(h.inicio, tz())}</label>`).join('')}</div>`).join('')}</div>` : ''}
        <div data-quando="outro" class="form" ${livres.length ? 'hidden' : ''}>
          <label class="campo"><span>Dia</span><input type="date" id="ag-dia" value="${hoje}" min="${hoje}"></label>
          <div class="duas">
            <label class="campo"><span>Início</span><input type="time" id="ag-ini" value="14:00" step="900"></label>
            <label class="campo"><span>Duração</span><select id="ag-dur">${DURACOES.map((m) => `<option value="${m}" ${m === dur ? 'selected' : ''}>${duracaoTexto(m)}</option>`).join('')}</select></label>
          </div>
        </div></fieldset>`;
  const blocoCliente = cliente
    ? `<div class="resumo-linha">${avatar(cliente.nome, 'p')}<div><strong>${esc(cliente.nome)}</strong><span>${esc(formatarTelefone(cliente.telefone))}</span></div></div>`
    : `<fieldset class="campo"><legend>Cliente</legend>
        <div class="seg">
          <input type="radio" class="sr" name="ag-modo" id="ag-modo-e" value="existente" ${clientes.length ? 'checked' : ''}><label for="ag-modo-e">Já cadastrada</label>
          <input type="radio" class="sr" name="ag-modo" id="ag-modo-n" value="nova" ${clientes.length ? '' : 'checked'}><label for="ag-modo-n">Nova cliente</label>
        </div>
        <div data-modo="existente" ${clientes.length ? '' : 'hidden'}>
          <input type="search" id="ag-busca" placeholder="Buscar por nome ou telefone" autocomplete="off" aria-label="Buscar cliente">
          <div class="lista-escolha" id="ag-lista">${clientes.map((c) => `
            <label class="escolha" data-busca="${esc(semAcento(c.nome) + ' ' + c.telefone)}">
              <input type="radio" name="ag-cliente" value="${esc(c.id)}">${avatar(c.nome, 'p')}
              <span><strong>${esc(c.nome)}</strong><small>${esc(formatarTelefone(c.telefone))}</small></span>
            </label>`).join('')}</div>
        </div>
        <div data-modo="nova" ${clientes.length ? 'hidden' : ''}>
          <label class="campo"><span>Nome completo</span><input id="ag-nome" maxlength="120" autocomplete="off"></label>
          <label class="campo"><span>WhatsApp</span><input id="ag-tel" inputmode="tel" autocomplete="off" placeholder="(11) 98765-4321"></label>
          <p class="dica">Depois, envie o link para ela preencher a ficha de anamnese.</p>
        </div>
      </fieldset>`;
  const f = abrirFolha({
    titulo: 'Agendar cliente',
    classe: 'larga',
    corpo: `<form id="f-agendar" class="form" novalidate>
      ${blocoHorario}
      ${blocoCliente}
      <label class="campo"><span>Serviço</span><select id="ag-servico"><option value="">Não informado</option>${(S.perfil.servicos || []).map((s) => `<option>${esc(s)}</option>`).join('')}</select></label>
      <label class="campo"><span>Observação (opcional)</span><textarea id="ag-obs" rows="2" maxlength="500"></textarea></label>
      <p class="erro-form" hidden></p>
    </form>`,
    rodape: `<button type="submit" class="btn largo" form="f-agendar">Agendar</button>`,
  });
  const el = f.el, form = el.querySelector('form');
  el.querySelector('#ag-busca')?.addEventListener('input', (e) => {
    const q = semAcento(e.target.value.trim());
    const qd = e.target.value.replace(/\D/g, '');
    $$('.escolha', el).forEach((l) => { l.hidden = !!q && !l.dataset.busca.includes(q) && !(qd && l.dataset.busca.includes(qd)); });
  });
  el.querySelector('#ag-tel')?.addEventListener('input', (e) => { e.target.value = mascaraTelefone(e.target.value); });
  el.addEventListener('change', (e) => {
    if (e.target.name === 'ag-modo') $$('[data-modo]', el).forEach((d) => { d.hidden = d.dataset.modo !== e.target.value; });
    if (e.target.name === 'ag-quando') $$('[data-quando]', el).forEach((d) => { d.hidden = d.dataset.quando !== e.target.value; });
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    erroForm(form, '');
    comCarregando(el.querySelector('[type=submit]'), async () => {
      try {
        let hId = horario?.id || form.querySelector('[name=ag-horario]:checked')?.value;
        const outro = !horario && (form.querySelector('[name=ag-quando]:checked')?.value || 'outro') === 'outro';
        let ini = null;
        if (outro) {
          const dia = form.querySelector('#ag-dia').value, hora = form.querySelector('#ag-ini').value;
          if (!dia) return erroCampo(form.querySelector('#ag-dia'));
          if (!hora) return erroCampo(form.querySelector('#ag-ini'));
          ini = paraInstante(dia, hora, tz());
          if (ini <= new Date()) return erroCampo(form.querySelector('#ag-ini'), 'Esse horário já passou. Escolha outro.');
        } else if (!hId) return erroForm(form, 'Escolha um horário.');
        let cId = cliente?.id;
        if (!cId) {
          const modo = form.querySelector('[name=ag-modo]:checked')?.value;
          if (modo === 'nova') {
            const nome = form.querySelector('#ag-nome').value.trim(), tel = form.querySelector('#ag-tel').value;
            if (nome.length < 3) return erroCampo(form.querySelector('#ag-nome'), nome ? 'Digite o nome completo da cliente.' : undefined);
            if (!telefoneValido(tel)) return erroCampo(form.querySelector('#ag-tel'), tel ? TEL_INVALIDO : undefined);
            const nova = await S.api.salvarCliente({ nome, telefone: tel });
            cId = nova.id;
          } else {
            cId = form.querySelector('[name=ag-cliente]:checked')?.value;
            if (!cId) return erroForm(form, 'Escolha a cliente.');
          }
        }
        if (outro) {
          const fim = new Date(ini.getTime() + (+form.querySelector('#ag-dur').value) * 60000);
          const n = await S.api.criarHorarios([{ inicio: ini.toISOString(), fim: fim.toISOString() }]);
          if (!n) return erroCampo(form.querySelector('#ag-ini'), 'Esse horário bate com outro que já existe neste dia.');
          hId = (await S.api.horarios(ini.toISOString(), fim.toISOString())).find((h) => +new Date(h.inicio) === +ini)?.id;
        }
        let a;
        try {
          a = await S.api.criarAgendamento({
            cliente_id: cId, horario_id: hId,
            servico: form.querySelector('#ag-servico').value, observacoes: form.querySelector('#ag-obs').value.trim(),
          });
        } catch (err) {
          if (outro && hId) await S.api.removerHorarios([hId]).catch(() => {}); // não deixa sobrar um horário livre que ela não pediu
          throw err;
        }
        S.clientes = null;
        f.fechar();
        const t = toast(`Agendado: ${a.cliente?.nome || 'cliente'}, ${diaCurto(chaveDia(a.inicio, tz()))} às ${horaTexto(a.inicio, tz())}.`, { ms: 9000 });
        const zap = linkWhatsApp(a.cliente?.telefone, msg.confirmacao(a));
        if (zap) t.insertAdjacentHTML('beforeend', `<a href="${esc(zap)}" target="_blank" rel="noopener">Avisar no WhatsApp</a>`);
        renderView({ silencioso: true });
      } catch (err) { erroForm(form, mensagemErro(err)); }
    });
  });
}

// =====================================================================
//  ATENDIMENTO (detalhe)
// =====================================================================
async function vAtendimento(id) {
  const a = await S.api.agendamento(id);
  if (!a) return { titulo: 'Atendimento', html: vazio('Atendimento não encontrado', 'Ele pode ter sido apagado junto com a cliente.') };
  const c = a.cliente || {};
  const anterior = c.id ? ultimaAvaliacao(await S.api.agendamentosDaCliente(c.id).catch(() => []), a) : null;
  const k = chaveDia(a.inicio, tz());
  const al = alertas(c.anamnese);
  const futuro = new Date(a.inicio) > new Date();
  const jaComecou = new Date(a.inicio) <= new Date();
  const dur = Math.round((new Date(a.fim) - new Date(a.inicio)) / 60000);
  let acoes = '';
  if (a.status === 'pendente') {
    acoes = `<button type="button" class="btn" data-acao="at-status" data-status="confirmado" data-id="${esc(a.id)}">${icone('check')}Confirmar horário</button>
      <button type="button" class="btn sec perigo-txt" data-acao="at-cancelar" data-id="${esc(a.id)}">Recusar</button>`;
  } else if (a.status === 'confirmado') {
    acoes = (jaComecou ? `<button type="button" class="btn" data-acao="at-status" data-status="concluido" data-id="${esc(a.id)}">${icone('check')}Marcar como atendida</button>
      <button type="button" class="btn sec" data-acao="at-status" data-status="faltou" data-id="${esc(a.id)}">Cliente faltou</button>` : '')
      + (futuro ? linkZap(c.telefone, msg.lembrete(a), 'Enviar lembrete', 'btn sec') : '')
      + `<button type="button" class="btn sec perigo-txt" data-acao="at-cancelar" data-id="${esc(a.id)}">Cancelar atendimento</button>`;
  } else if (a.status === 'cancelado') {
    acoes = futuro ? `<button type="button" class="btn sec" data-acao="at-status" data-status="confirmado" data-id="${esc(a.id)}">Reativar atendimento</button>` : '';
  } else {
    acoes = `<button type="button" class="btn sec" data-acao="at-status" data-status="confirmado" data-id="${esc(a.id)}">Desfazer (voltar para confirmado)</button>`;
  }
  const origem = a.origem === 'site' ? `Agendado pela cliente no site ${tempoRelativo(a.criado_em)}` : 'Agendado por você no app';
  const cancelInfo = a.status === 'cancelado' ? `<p class="aviso">${a.cancelado_por === 'cliente' ? 'A cliente cancelou pelo site.' : 'Você cancelou este atendimento.'} O horário ficou livre para outras clientes.</p>` : '';
  return {
    titulo: 'Atendimento',
    html: `
      <section class="cartao at-topo st-${a.status}">
        <div class="at-quando">
          <p class="sub">${esc(diaAmigavel(k, tz()) === diaCurto(k) ? '' : diaAmigavel(k, tz()))}</p>
          <h2>${esc(diaLongo(k))}</h2>
          <p class="at-intervalo">${intervaloTexto(a.inicio, a.fim, tz())} <span class="sub">(${duracaoTexto(dur)})</span></p>
        </div>
        ${pillStatus(a.status)}
      </section>
      ${cancelInfo}
      <section class="cartao cliente-linha">
        ${avatar(c.nome)}
        <div class="cl-txt"><strong>${esc(c.nome || 'Cliente')}</strong><span>${esc(formatarTelefone(c.telefone))}${idade(c.nascimento) != null ? ` · ${idade(c.nascimento)} anos` : ''}</span></div>
        <div class="cl-acoes">
          ${linkZap(c.telefone, `Oi, ${primeiroNome(c.nome)}!`, 'WhatsApp', 'btn sec mini')}
          <a class="btn sec mini" href="#cliente-${esc(c.id)}">${icone('nota')}Ficha</a>
        </div>
      </section>
      ${a.mudanca_saude ? `<section class="cartao alerta-box"><h3>${icone('alerta')}A cliente avisou mudança na saúde</h3><p>${esc(a.mudanca_saude)}</p></section>` : ''}
      <section class="cartao">
        <h3>Antes de atender</h3>
        ${al.length ? `<div class="alertas-lista">${al.map((x) => `<div class="alerta-item ${x.nivel}">${icone('alerta')}<div><strong>${esc(x.rotulo)}</strong>${x.detalhe ? `<span>${esc(x.detalhe)}</span>` : ''}</div></div>`).join('')}</div>`
          : temFicha(c.anamnese) ? '<p class="ok-txt">Nenhum alerta de saúde na ficha.</p>' : '<p class="aviso">Esta cliente ainda não preencheu a ficha de anamnese.</p>'}
        <dl class="dados">
          <div><dt>Serviço</dt><dd>${esc(a.servico || 'Não informado')}</dd></div>
          ${a.observacoes ? `<div><dt>Recado da cliente</dt><dd>${esc(a.observacoes)}</dd></div>` : ''}
          <div><dt>Origem</dt><dd>${esc(origem)}</dd></div>
        </dl>
      </section>
      ${a.status === 'cancelado' ? '' : blocoAtendimento(a, anterior)}
      <div class="acoes-col">
        ${a.status === 'confirmado' && futuro ? linkZap(c.telefone, msg.confirmacao(a), 'Enviar confirmação no WhatsApp', 'btn sec') : ''}
        ${acoes}
      </div>`,
  };
}

// ---------- ficha do atendimento: muda a cada visita ----------
/** Último atendimento com anotações das unhas (antes de "atual", se informado). */
function ultimaAvaliacao(lista, atual = null) {
  return lista.filter((x) => x.status !== 'cancelado' && temAvaliacao(x.avaliacao) && (!atual || (x.id !== atual.id && x.inicio < atual.inicio)))
    .sort((x, y) => y.inicio.localeCompare(x.inicio))[0] || null;
}
const dataAnotacao = (a) => dataBR(chaveDia(a.inicio, tz()));

function blocoAtendimento(a, anterior) {
  if (!('avaliacao' in a)) {
    return `<section class="cartao"><h3>Ficha do atendimento</h3>
      <p class="aviso">Falta um passo para anotar aqui o modelo e o Molde F1: rodar o arquivo “atualizacao.sql” no Supabase.</p></section>`;
  }
  const daCliente = modeloTexto(a.preferencias), daFicha = modeloTexto(a.cliente?.anamnese);
  const cheia = temAvaliacao(a.avaliacao);
  return `<section class="cartao" id="ficha-atendimento">
    <div class="titulo-acao"><h3>Ficha do atendimento</h3>
      <button type="button" class="btn sec mini" data-acao="editar-avaliacao" data-id="${esc(a.id)}">${icone('editar')}${cheia ? 'Editar' : 'Preencher'}</button></div>
    <dl class="dados">
      <div><dt>Modelo das unhas</dt><dd>${esc(daCliente || daFicha || 'Não informado')}${!daCliente && daFicha ? ' <span class="sub">(preferência da ficha)</span>' : ''}</dd></div>
    </dl>
    ${cheia ? `<div class="ficha">${resumoHTML(a.avaliacao, AVALIACAO)}</div>` : '<p class="sub">Anote o estado das unhas, as cutículas e o tamanho do Molde F1.</p>'}
    ${anterior?.avaliacao.molde?.length ? `<p class="ultimo-molde">${icone('nota')}<span>Molde F1 em ${esc(dataAnotacao(anterior))}: <strong>${esc(anterior.avaliacao.molde.join(', '))}</strong></span></p>` : ''}
  </section>`;
}

async function folhaAvaliacao(id) {
  const a = await S.api.agendamento(id);
  if (!a) return;
  const anterior = ultimaAvaliacao(await S.api.agendamentosDaCliente(a.cliente_id).catch(() => []), a);
  const v = { ...a.avaliacao };
  // o tamanho do molde costuma se repetir: já vem com o do último atendimento
  const repetiu = !temAvaliacao(a.avaliacao) && !!anterior?.avaliacao.molde?.length;
  if (repetiu) { v.molde = anterior.avaliacao.molde; v.molde_obs = anterior.avaliacao.molde_obs; }
  const modelo = Object.keys(modeloDe(a.preferencias)).length ? a.preferencias : a.cliente?.anamnese;
  const f = abrirFolha({
    titulo: 'Ficha do atendimento',
    classe: 'larga',
    corpo: `<form id="f-avaliacao" class="form ficha-form" novalidate>
      <p class="sub">${esc(a.cliente?.nome || 'Cliente')} · ${esc(diaLongo(chaveDia(a.inicio, tz())))}. Só você vê estas anotações.</p>
      ${formHTML(modeloDe(modelo), { secoes: [MODELO], prefixo: 'av-' })}
      ${formHTML(v, { secoes: AVALIACAO.slice(0, 1), prefixo: 'av-' })}
      ${repetiu ? `<p class="aviso">O Molde F1 já vem com os tamanhos de ${esc(dataAnotacao(anterior))}. Ajuste se mudou.</p>` : ''}
      ${formHTML(v, { secoes: AVALIACAO.slice(1), prefixo: 'av-' })}
      <p class="erro-form" hidden></p>
    </form>`,
    rodape: `<button type="submit" class="btn largo" form="f-avaliacao">Salvar</button>`,
  });
  const form = f.el.querySelector('form');
  ligarForm(form, 'av-');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    erroForm(form, '');
    comCarregando(f.el.querySelector('[type=submit]'), async () => {
      try {
        await S.api.atualizarAgendamento(id, {
          preferencias: lerForm(form, { secoes: [MODELO], prefixo: 'av-' }).respostas,
          avaliacao: lerForm(form, { secoes: AVALIACAO, prefixo: 'av-' }).respostas,
        });
        f.fechar();
        toast('Ficha do atendimento salva.');
        renderView({ silencioso: true });
      } catch (err) { erroForm(form, mensagemErro(err)); }
    });
  });
}

async function mudarStatus(id, status, botao) {
  await comCarregando(botao, async () => {
    try {
      const a = await S.api.atualizarAgendamento(id, { status });
      const txt = { confirmado: 'Horário confirmado.', concluido: 'Atendimento concluído.', faltou: 'Marcado como falta.' }[status] || 'Atualizado.';
      const t = toast(txt, { ms: 8000 });
      if (status === 'confirmado' && new Date(a.inicio) > new Date()) {
        const zap = linkWhatsApp(a.cliente?.telefone, msg.confirmacao(a));
        if (zap) t.insertAdjacentHTML('beforeend', `<a href="${esc(zap)}" target="_blank" rel="noopener">Avisar no WhatsApp</a>`);
      }
      renderView({ silencioso: true });
    } catch (e) { toast(mensagemErro(e), { tipo: 'erro' }); }
  });
}

async function cancelarAtendimento(id) {
  const a = await S.api.agendamento(id);
  if (!a) return;
  const ok = await confirmar({
    titulo: a.status === 'pendente' ? 'Recusar este pedido?' : 'Cancelar este atendimento?',
    texto: `${a.cliente?.nome || 'Cliente'} · ${diaCurto(chaveDia(a.inicio, tz()))} às ${horaTexto(a.inicio, tz())}. O horário volta a ficar livre para outras clientes.`,
    ok: a.status === 'pendente' ? 'Recusar' : 'Cancelar atendimento', cancelar: 'Voltar', perigo: true,
  });
  if (!ok) return;
  try {
    await S.api.atualizarAgendamento(id, { status: 'cancelado', cancelado_por: 'profissional' });
    const t = toast('Atendimento cancelado. Avise a cliente:', { ms: 10000 });
    const zap = linkWhatsApp(a.cliente?.telefone, msg.cancelamento(a));
    if (zap) t.insertAdjacentHTML('beforeend', `<a href="${esc(zap)}" target="_blank" rel="noopener">Enviar no WhatsApp</a>`);
    renderView({ silencioso: true });
  } catch (e) { toast(mensagemErro(e), { tipo: 'erro' }); }
}

// =====================================================================
//  CLIENTES
// =====================================================================
async function vClientes() {
  const hoje = hojeChave(tz());
  const [clientes, ags] = await Promise.all([
    S.api.clientes(),
    S.api.agendamentos(inicioDia(somarDias(hoje, -365)), inicioDia(somarDias(hoje, 400))),
  ]);
  S.clientes = clientes;
  const agora = new Date();
  const prox = {}, ult = {};
  for (const a of ags.filter((x) => ATIVO(x))) {
    if (new Date(a.inicio) > agora) { if (!prox[a.cliente_id] || a.inicio < prox[a.cliente_id]) prox[a.cliente_id] = a.inicio; }
    else if (!ult[a.cliente_id] || a.inicio > ult[a.cliente_id]) ult[a.cliente_id] = a.inicio;
  }
  const semana = Date.now() - 7 * 864e5;
  const item = (c) => {
    const al = alertas(c.anamnese);
    const nova = c.origem === 'site' && new Date(c.criado_em).getTime() > semana;
    const linha = prox[c.id] ? `Próximo: ${diaCurto(chaveDia(prox[c.id], tz()))} às ${horaTexto(prox[c.id], tz())}`
      : ult[c.id] ? `Última vez: ${dataBR(chaveDia(ult[c.id], tz()))}` : (temFicha(c.anamnese) ? 'Sem atendimentos ainda' : 'Ficha não preenchida');
    return `<a class="item-cliente" href="#cliente-${esc(c.id)}" data-busca="${esc(semAcento(c.nome) + ' ' + c.telefone)}">
      ${avatar(c.nome)}
      <span class="ic-txt"><strong>${esc(c.nome)}${nova ? ' <span class="chip novo">nova</span>' : ''}</strong>
        <small>${esc(formatarTelefone(c.telefone))} · ${esc(linha)}</small></span>
      ${al.length ? `<span class="ic-alerta" title="${esc(al.map((x) => x.rotulo).join(', '))}">${icone('alerta')}${al.length}</span>` : ''}
    </a>`;
  };
  return {
    titulo: 'Suas clientes',
    html: `
      <div class="barra-busca">
        <label class="busca">${icone('busca')}<input type="search" id="busca-cliente" placeholder="Buscar por nome ou telefone" autocomplete="off" aria-label="Buscar cliente"></label>
        <button type="button" class="btn" data-acao="nova-cliente">${icone('mais')}Nova cliente</button>
      </div>
      <p class="sub conta-clientes" id="conta-clientes">${clientes.length ? plural(clientes.length, 'cliente', 'clientes') : ''}</p>
      ${clientes.length ? `<div class="lista-clientes cartao" id="lista-clientes">${clientes.map(item).join('')}</div>`
        : vazio('Você ainda não tem clientes cadastradas.', 'Adicione a primeira ou compartilhe seu link.', `<button type="button" class="btn sec" data-acao="copiar-link">${icone('copiar')}Copiar meu link</button>`)}`,
    montar(el) {
      el.querySelector('#busca-cliente')?.addEventListener('input', (e) => {
        const q = semAcento(e.target.value.trim()), qd = e.target.value.replace(/\D/g, '');
        let n = 0;
        $$('.item-cliente', el).forEach((l) => {
          const ok = !q || l.dataset.busca.includes(q) || (qd && l.dataset.busca.includes(qd));
          l.hidden = !ok; if (ok) n++;
        });
        el.querySelector('#conta-clientes').textContent = q ? `${n} encontrada${n === 1 ? '' : 's'}` : `${clientes.length} cliente${clientes.length === 1 ? '' : 's'}`;
      });
    },
  };
}

function blocoAlertas(c) {
  const al = alertas(c.anamnese);
  return `<section class="cartao ${al.length ? 'alerta-box' : ''}">
    <h3>${icone('alerta')}Alertas de saúde</h3>
    ${al.length ? `<div class="alertas-lista">${al.map((x) => `<div class="alerta-item ${x.nivel}"><div><strong>${esc(x.rotulo)}</strong>${x.detalhe ? `<span>${esc(x.detalhe)}</span>` : ''}</div></div>`).join('')}</div>`
      : temFicha(c.anamnese) ? '<p class="ok-txt">Nenhum alerta na ficha.</p>'
      : `<p>Ficha de anamnese ainda não preenchida.</p><div class="linha-botoes">${linkZap(c.telefone, msg.ficha(c), 'Enviar link da ficha', 'btn sec')}</div>`}
  </section>`;
}

function blocoFicha(c) {
  const r = c.anamnese || {};
  const quem = c.consentimento_em ? `Preenchida pela cliente em ${dataBR(chaveDia(c.consentimento_em, tz()))}, com autorização de uso dos dados.` : c.origem === 'app' ? 'Cadastrada por você.' : '';
  const dados = [['Profissão', r.profissao], ['Endereço', r.endereco]].filter(([, v]) => v);
  return `<section class="cartao">
    <div class="titulo-acao"><h3>Ficha de anamnese</h3>
      <button type="button" class="btn sec mini" data-acao="editar-ficha" data-id="${esc(c.id)}">${icone('editar')}${temFicha(c.anamnese) ? 'Editar' : 'Preencher'}</button></div>
    ${quem ? `<p class="sub">${quem}</p>` : ''}
    ${dados.length ? `<dl class="dados">${dados.map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    <div class="ficha">${resumoHTML(r)}</div>
    ${r.termo && c.consentimento_em ? `<details class="termo"><summary>${icone('check')}Termo aceito por ${esc(c.nome)} em ${dataBR(chaveDia(c.consentimento_em, tz()))}, às ${horaTexto(c.consentimento_em, tz())}</summary>
      <ul>${termos(S.perfil.nome).map((t) => `<li>${esc(t.texto)}</li>`).join('')}</ul></details>` : ''}
  </section>`;
}

/** Unhas da cliente: última anotação feita num atendimento. */
function blocoUnhas(hist) {
  const u = ultimaAvaliacao(hist);
  if (!u) return '';
  return `<section class="cartao" id="unhas-cliente">
    <div class="titulo-acao"><h3>Unhas e Molde F1</h3><a class="btn sec mini" href="#atendimento-${esc(u.id)}">Ver atendimento</a></div>
    <p class="sub">Anotado em ${esc(dataAnotacao(u))}${modeloTexto(u.preferencias) ? `. Modelo: ${esc(modeloTexto(u.preferencias))}` : ''}</p>
    <div class="ficha">${resumoHTML(u.avaliacao, AVALIACAO)}</div>
  </section>`;
}

// =====================================================================
//  FICHAS
// =====================================================================
async function vFichas() {
  const clientes = await S.api.clientes();
  S.clientes = clientes;
  const tipo = (c) => (!temFicha(c.anamnese) ? 'falta' : alertas(c.anamnese).length ? 'alerta' : 'ok');
  const item = (c) => {
    const al = alertas(c.anamnese);
    const linha = tipo(c) === 'falta' ? 'Ainda não preenchida' : al.length ? al.map((x) => x.rotulo).join(', ') : 'Sem alertas de saúde';
    return `<a class="item-cliente" href="#ficha-${esc(c.id)}" data-tipo="${tipo(c)}" data-busca="${esc(semAcento(c.nome) + ' ' + c.telefone)}">
      ${avatar(c.nome)}
      <span class="ic-txt"><strong>${esc(c.nome)}</strong><small>${esc(linha)}</small></span>
      ${al.length ? `<span class="ic-alerta" aria-label="${plural(al.length, 'alerta', 'alertas')}">${icone('alerta')}${al.length}</span>` : icone('dir')}
    </a>`;
  };
  return {
    titulo: 'Fichas',
    html: clientes.length ? `
      <label class="busca">${icone('busca')}<input type="search" id="busca-ficha" placeholder="Buscar por nome ou telefone" autocomplete="off" aria-label="Buscar ficha"></label>
      <div class="seg filtro" role="radiogroup" aria-label="Mostrar">
        ${[['todas', 'Todas'], ['alerta', 'Alertas'], ['falta', 'Pendentes']].map(([v, t], i) => `<input type="radio" class="sr" name="f-tipo" id="f-t-${v}" value="${v}" ${i ? '' : 'checked'}><label for="f-t-${v}">${t}</label>`).join('')}
      </div>
      <p class="conta-clientes" id="conta-fichas" aria-live="polite"></p>
      <div class="lista-clientes cartao" id="lista-fichas">${clientes.map(item).join('')}</div>`
      : vazio('Nenhuma ficha ainda.', 'Quando uma cliente agendar pelo seu link, a ficha dela aparece aqui.', `<button type="button" class="btn" data-acao="copiar-link">${icone('copiar')}Copiar meu link</button>`),
    montar(el) {
      if (!clientes.length) return;
      const filtrar = () => {
        const v = el.querySelector('#busca-ficha').value;
        const q = semAcento(v.trim()), qd = v.replace(/\D/g, '');
        const so = el.querySelector('[name=f-tipo]:checked').value;
        let n = 0;
        $$('.item-cliente', el).forEach((l) => {
          const ok = (so === 'todas' || l.dataset.tipo === so) && (!q || l.dataset.busca.includes(q) || (qd && l.dataset.busca.includes(qd)));
          l.hidden = !ok; if (ok) n++;
        });
        el.querySelector('#conta-fichas').textContent = n ? plural(n, 'ficha', 'fichas') : 'Nenhuma ficha encontrada.';
        el.querySelector('#lista-fichas').hidden = !n;
      };
      el.querySelector('#busca-ficha').addEventListener('input', filtrar);
      $$('[name=f-tipo]', el).forEach((r) => r.addEventListener('change', filtrar));
      filtrar();
    },
  };
}

async function vFicha(id) {
  const c = await S.api.cliente(id);
  if (!c) return { titulo: 'Ficha', html: vazio('Ficha não encontrada', 'Ela pode ter sido excluída.') };
  return {
    titulo: 'Ficha',
    html: `
      <section class="cartao cliente-linha">
        ${avatar(c.nome)}
        <div class="cl-txt"><strong>${esc(c.nome)}</strong><span>${esc(formatarTelefone(c.telefone))}${idade(c.nascimento) != null ? ` · ${idade(c.nascimento)} anos` : ''}</span></div>
        <div class="cl-acoes"><a class="btn sec mini" href="#cliente-${esc(c.id)}">${icone('usuario')}Ver cadastro</a></div>
      </section>
      ${blocoAlertas(c)}
      ${blocoFicha(c)}`,
  };
}

async function vCliente(id) {
  const [c, hist] = await Promise.all([S.api.cliente(id), S.api.agendamentosDaCliente(id)]);
  if (!c) return { titulo: 'Cliente', html: vazio('Cliente não encontrada', 'Ela pode ter sido excluída.') };
  const anos = idade(c.nascimento);
  const linhaHist = (a) => `<a class="hist-item" href="#atendimento-${esc(a.id)}">
      <span><strong>${esc(diaCurto(chaveDia(a.inicio, tz())))}</strong> ${horaTexto(a.inicio, tz())}</span>
      <span class="sub">${esc([a.servico, modeloTexto(a.preferencias)].filter(Boolean).join(' · '))}</span>${pillStatus(a.status)}</a>`;
  return {
    titulo: primeiroNome(c.nome) || 'Cliente',
    html: `
      <section class="cartao cliente-topo">
        ${avatar(c.nome, 'g')}
        <div>
          <h2>${esc(c.nome)}</h2>
          <p class="sub">${[anos != null ? `${anos} anos` : '', c.nascimento ? `nasceu em ${dataBR(c.nascimento)}` : ''].filter(Boolean).map(esc).join(' · ')}</p>
          <p class="contatos">
            <span>${icone('celular')}${esc(formatarTelefone(c.telefone))}</span>
            ${c.email ? `<span>${esc(c.email)}</span>` : ''}
            ${c.instagram ? `<span>@${esc(c.instagram)}</span>` : ''}
          </p>
        </div>
        <div class="cl-acoes">
          ${linkZap(c.telefone, `Oi, ${primeiroNome(c.nome)}!`, 'WhatsApp', 'btn sec mini')}
          <button type="button" class="btn sec mini" data-acao="agendar-cliente" data-id="${esc(c.id)}">${icone('agenda')}Agendar</button>
          <button type="button" class="btn-icone" data-acao="editar-cliente" data-id="${esc(c.id)}" aria-label="Editar dados">${icone('editar')}</button>
        </div>
      </section>

      ${blocoAlertas(c)}

      <section class="cartao">
        <h3>Suas anotações</h3>
        <p class="sub">Só você vê. Ex.: cor preferida, cuidados, como foi o último atendimento.</p>
        <textarea id="obs-cliente" rows="3" maxlength="2000" aria-label="Anotações sobre a cliente">${esc(c.observacoes || '')}</textarea>
        <button type="button" class="btn sec mini" data-acao="salvar-obs" data-id="${esc(c.id)}" id="btn-obs" disabled>Salvar anotação</button>
      </section>

      ${blocoUnhas(hist)}

      ${blocoFicha(c)}

      <section class="cartao">
        <h3>Histórico</h3>
        ${hist.length ? `<div class="hist">${hist.map(linhaHist).join('')}</div>` : '<p class="vazio-txt">Nenhum atendimento ainda.</p>'}
      </section>

      <div class="acoes-col">
        <button type="button" class="btn sec perigo-txt" data-acao="excluir-cliente" data-id="${esc(c.id)}">${icone('lixo')}Excluir cliente e ficha</button>
      </div>`,
    montar(el) {
      const ta = el.querySelector('#obs-cliente'), b = el.querySelector('#btn-obs');
      // defaultValue = texto salvo (atualizado ao salvar); diferente dele = anotação não salva
      ta.addEventListener('input', () => { b.disabled = ta.value === ta.defaultValue; });
    },
  };
}

function campoComoConheceu(v = '') {
  const ops = ['', 'Instagram', 'Indicação', 'Google', 'Passou na frente', 'Outro'];
  return `<label class="campo"><span>Como conheceu</span><select id="cl-como">${ops.map((o) => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${o || 'Não informado'}</option>`).join('')}</select></label>`;
}

function folhaCliente(c = null) {
  const f = abrirFolha({
    titulo: c ? 'Editar dados' : 'Nova cliente',
    corpo: `<form id="f-cliente" class="form" novalidate>
      <label class="campo"><span>Nome completo</span><input id="cl-nome" maxlength="120" value="${esc(c?.nome || '')}" required></label>
      <label class="campo"><span>WhatsApp</span><input id="cl-tel" inputmode="tel" value="${esc(c ? formatarTelefone(c.telefone) : '')}" placeholder="(11) 98765-4321" required></label>
      <label class="campo"><span>Data de nascimento</span><input id="cl-nasc" type="date" value="${esc(c?.nascimento || '')}" max="${hojeChave(tz())}"></label>
      <div class="duas">
        <label class="campo"><span>E-mail</span><input id="cl-email" type="email" maxlength="160" value="${esc(c?.email || '')}"></label>
        <label class="campo"><span>Instagram</span><input id="cl-insta" maxlength="60" value="${esc(c?.instagram || '')}" placeholder="@"></label>
      </div>
      <label class="campo"><span>Endereço</span><input id="cl-end" maxlength="200" value="${esc(c?.anamnese?.endereco || '')}"></label>
      <div class="duas">
        <label class="campo"><span>Profissão</span><input id="cl-prof" maxlength="80" value="${esc(c?.anamnese?.profissao || '')}"></label>
        ${campoComoConheceu(c?.como_conheceu)}
      </div>
      <p class="erro-form" hidden></p>
    </form>`,
    rodape: `<button type="submit" class="btn largo" form="f-cliente">Salvar</button>`,
  });
  const form = f.el.querySelector('form');
  form.querySelector('#cl-tel').addEventListener('input', (e) => { e.target.value = mascaraTelefone(e.target.value); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    erroForm(form, '');
    comCarregando(f.el.querySelector('[type=submit]'), async () => {
      const v = (id) => form.querySelector('#' + id).value.trim();
      if (v('cl-nome').length < 3) return erroCampo(form.querySelector('#cl-nome'), v('cl-nome') ? 'Digite o nome completo.' : undefined);
      if (!telefoneValido(v('cl-tel'))) return erroCampo(form.querySelector('#cl-tel'), v('cl-tel') ? TEL_INVALIDO : undefined);
      try {
        const salvo = await S.api.salvarCliente({
          ...(c || {}), id: c?.id, nome: v('cl-nome'), telefone: v('cl-tel'), nascimento: v('cl-nasc') || null,
          email: v('cl-email'), instagram: v('cl-insta'), como_conheceu: v('cl-como'),
          anamnese: { ...(c?.anamnese || {}), profissao: v('cl-prof'), endereco: v('cl-end') },
        });
        S.clientes = null;
        f.fechar();
        toast(c ? 'Dados atualizados.' : 'Cliente cadastrada.');
        if (!c) location.hash = '#cliente-' + salvo.id; else renderView({ silencioso: true });
      } catch (err) { erroForm(form, mensagemErro(err)); }
    });
  });
}

async function folhaFicha(id) {
  const c = await S.api.cliente(id);
  if (!c) return;
  const f = abrirFolha({
    titulo: 'Ficha de anamnese',
    classe: 'larga',
    corpo: `<form id="f-ficha" class="form ficha-form" novalidate>
      <p class="sub">${esc(c.nome)}. Você pode atualizar as respostas sempre que algo mudar.</p>
      ${formHTML(c.anamnese || {}, { prefixo: 'fa-' })}
    </form>`,
    rodape: `<button type="submit" class="btn largo" form="f-ficha">Salvar ficha</button>`,
  });
  const form = f.el.querySelector('form');
  ligarForm(form, 'fa-');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    comCarregando(f.el.querySelector('[type=submit]'), async () => {
      const { respostas } = lerForm(form, { prefixo: 'fa-' });
      try {
        await S.api.salvarCliente({ ...c, anamnese: juntar(c.anamnese, respostas) });
        f.fechar();
        toast('Ficha salva.');
        renderView({ silencioso: true });
      } catch (err) { toast(mensagemErro(err), { tipo: 'erro' }); }
    });
  });
}

async function excluirCliente(id) {
  const c = await S.api.cliente(id);
  if (!c) return;
  const ok = await confirmar({
    titulo: `Excluir ${c.nome}?`,
    texto: 'Apaga o cadastro, a ficha de anamnese e todo o histórico de atendimentos dela. Não dá para desfazer.',
    ok: 'Excluir', perigo: true,
  });
  if (!ok) return;
  try {
    await S.api.excluirCliente(id);
    S.clientes = null;
    toast('Cliente excluída.');
    S.pilha = [];
    location.hash = '#clientes';
  } catch (e) { toast(mensagemErro(e), { tipo: 'erro' }); }
}

// =====================================================================
//  AVISOS
// =====================================================================
async function vNotificacoes() {
  const ns = await S.api.notificacoes();
  S.naoLidas = ns.filter((n) => !n.lida).length;
  atualizarBadge();
  return {
    titulo: 'Avisos',
    html: ns.length ? `
      ${S.naoLidas ? `<div class="barra-acoes fim"><button type="button" class="btn-link" data-acao="ler-todas">Marcar todos como lidos</button></div>` : ''}
      <div class="lista-avisos cartao">${ns.map((n) => `
        <a class="aviso-item ${n.lida ? '' : 'nao-lida'} tipo-${esc(n.tipo)}" href="${n.agendamento_id ? `#atendimento-${esc(n.agendamento_id)}` : '#notificacoes'}" data-notif="${esc(n.id)}">
          <span class="aviso-ic">${icone(n.tipo === 'cancelamento' ? 'x' : 'agenda')}</span>
          <span class="aviso-txt"><strong>${esc(n.titulo)}</strong><span>${esc(n.mensagem)}</span><small>${esc(tempoRelativo(n.criado_em))}</small></span>
        </a>`).join('')}</div>`
      : vazio('Nenhum aviso por enquanto', 'Quando uma cliente agendar ou cancelar pelo site, o aviso aparece aqui.'),
    montar(el) {
      el.addEventListener('click', (e) => {
        const a = e.target.closest('[data-notif]');
        if (!a) return;
        const n = ns.find((x) => x.id === a.dataset.notif);
        if (n && !n.lida) { n.lida = true; S.naoLidas = Math.max(0, S.naoLidas - 1); atualizarBadge(); S.api.marcarLidas([n.id]).catch(() => {}); }
      });
    },
  };
}

// =====================================================================
//  MEU LINK
// =====================================================================
const temAparencia = () => MODO === 'demo' || 'aparencia' in S.perfil;
const aparenciaAtual = () => normalizarAparencia(S.perfil.aparencia ?? guardada(K_APARENCIA));

function ajustarMinis(el) {
  const medir = () => $$('.mini', el).forEach((m) => m.style.setProperty('--esc', m.clientWidth / 360));
  medir();
  new ResizeObserver(medir).observe(el);
}

function vLink() {
  const link = linkAgendamento();
  const ap = aparenciaAtual();
  const msgLink = `Oi! Agora você pode agendar seu horário comigo por este link: ${link}\nNa primeira vez, você preenche uma ficha rápida. Depois, é só escolher o dia. 🤍`;
  return {
    titulo: 'Meu link',
    html: `
      <section class="cartao link-cartao">
        <h3>Seu link de agendamento</h3>
        <p class="sub">Mande para as clientes. Elas preenchem a ficha uma única vez e escolhem um dos horários que você liberou.</p>
        <div class="link-box"><code id="link-ag">${esc(link)}</code></div>
        <div class="linha-botoes">
          <button type="button" class="btn" data-acao="copiar-link">${icone('copiar')}Copiar link</button>
          <a class="btn sec" href="${esc('https://wa.me/?text=' + encodeURIComponent(msgLink))}" target="_blank" rel="noopener">${icone('whats')}Enviar no WhatsApp</a>
          ${emPonte() ? '' : `<a class="btn sec" href="${esc(link)}" target="_blank" rel="noopener">${icone('olho')}Abrir site</a>`}
        </div>
        ${emPonte() ? '<p class="dica">Na demonstração, o site da cliente está aberto ao lado.</p>' : ''}
      </section>
      <section class="cartao estilo-atual">
        <div class="mini tema" ${atributosTema(ap)}>${siteExemploHTML(S.perfil, ap.estilo)}</div>
        <div>
          <h3>Aparência</h3>
          <p class="sub">Layout ${esc(nomeDe(ESTILOS, ap.estilo))}, em ${esc(nomeDe(CORES, ap.cores).toLowerCase())}.</p>
          <a class="btn" href="#aparencia">Mudar o estilo</a>
        </div>
      </section>`,
    montar: ajustarMinis,
  };
}

// =====================================================================
//  APARÊNCIA (6 layouts, 8 cores, 8 letras)
// =====================================================================
function vAparencia() {
  S.ap ||= aparenciaAtual();
  const ap = S.ap;
  LETRAS.forEach((l) => carregarLetras(l.id)); // as amostras aparecem na letra de verdade
  const marcado = `<span class="marcado">${icone('check')}</span>`;
  const radio = (grupo, id) => `<input type="radio" class="sr" name="ap-${grupo}" value="${id}" ${ap[grupo] === id ? 'checked' : ''}>`;
  return {
    titulo: 'Aparência',
    html: `
      <div class="ap-intro">
        <h2>Escolha o estilo do seu link</h2>
        <p>São 6 layouts prontos. Sua escolha vale para o link que suas clientes abrem.</p>
        <p class="sub">As cores e as letras também mudam no seu app.</p>
      </div>
      ${temAparencia() ? '' : '<p class="aviso">Falta um passo para o estilo aparecer no link das clientes: rodar o arquivo “atualizacao.sql” no Supabase. Até lá, a escolha vale só neste celular.</p>'}
      <div class="grade-estilos" role="radiogroup" aria-label="Layout">
        ${ESTILOS.map((e) => {
          const a = ap.estilo === e.id ? ap : { estilo: e.id, cores: e.cores, letras: e.letras };
          return `<label class="op-ap">${radio('estilo', e.id)}${marcado}
            <div class="mini tema" ${atributosTema(a)}>${siteExemploHTML(S.perfil, e.id)}</div>
            <span><strong>${esc(e.nome)}</strong><small>${esc(e.texto)}</small></span></label>`;
        }).join('')}
      </div>
      <section class="bloco"><h3>Cores</h3>
        <div class="grade-cores" role="radiogroup" aria-label="Cores">
          ${CORES.map((c) => `<label class="op-ap">${radio('cores', c.id)}${marcado}
            <span class="amostra-cores" data-cores="${c.id}"><i></i><i></i><i></i><i></i><i></i></span>
            <span><strong>${esc(c.nome)}</strong></span></label>`).join('')}
        </div>
      </section>
      <section class="bloco"><h3>Letras</h3>
        <div class="grade-letras" role="radiogroup" aria-label="Letras">
          ${LETRAS.map((l) => `<label class="op-ap">${radio('letras', l.id)}${marcado}
            <span class="amostra-letra" data-letras="${l.id}"><b>${esc(l.nome)}</b><i>Seu horário de cuidado</i></span>
            <span><small>${esc(l.par)}</small></span></label>`).join('')}
        </div>
      </section>
      <div class="ap-barra">
        <button type="button" class="btn sec" data-acao="ver-previa">${icone('olho')}Ver prévia</button>
        <button type="button" class="btn" data-acao="usar-estilo">Usar este estilo</button>
      </div>`,
    montar(el) {
      ajustarMinis(el);
      const pintar = () => $$('.grade-estilos .op-ap', el).forEach((o) => {
        const e = ESTILOS.find((x) => x.id === o.querySelector('input').value);
        const usa = e.id === S.ap.estilo ? S.ap : e;
        Object.assign(o.querySelector('.mini').dataset, { cores: usa.cores, letras: usa.letras });
      });
      el.addEventListener('change', (ev) => {
        const m = /^ap-(estilo|cores|letras)$/.exec(ev.target.name || '');
        if (!m) return;
        if (m[1] === 'estilo') {
          // cada layout já traz a cor e a letra que mais combinam; dá para trocar depois
          const e = ESTILOS.find((x) => x.id === ev.target.value);
          S.ap = { estilo: e.id, cores: e.cores, letras: e.letras };
          ['cores', 'letras'].forEach((g) => { el.querySelector(`[name=ap-${g}][value="${S.ap[g]}"]`).checked = true; });
        } else S.ap = { ...S.ap, [m[1]]: ev.target.value };
        pintar();
      });
    },
  };
}

function folhaPrevia() {
  abrirFolha({
    titulo: 'Prévia do seu link',
    classe: 'previa-folha',
    corpo: `<div class="previa-site tema" ${atributosTema(S.ap)}>${siteExemploHTML(S.perfil, S.ap.estilo)}</div>`,
    rodape: `<button type="button" class="btn sec" data-fechar>Voltar</button>
      <button type="button" class="btn" data-acao="usar-estilo">Usar este estilo</button>`,
  });
}

async function usarEstilo(botao) {
  if (!S.ap) return;
  await comCarregando(botao, async () => {
    try {
      if (temAparencia()) S.perfil = await S.api.salvarPerfil({ aparencia: S.ap });
      aplicarAparencia(S.ap, K_APARENCIA);
      fecharTodasFolhas();
      toast(temAparencia() ? 'Pronto! Seu link já está com o novo estilo.' : 'Estilo aplicado neste celular. Para valer no link, falta a atualização do banco.', { ms: 6000 });
    } catch (e) { toast(mensagemErro(e), { tipo: 'erro' }); }
  });
}

// =====================================================================
//  AJUSTES
// =====================================================================
const suportaPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

async function estadoPush() {
  if (emPonte() || MODO === 'demo') return 'demo';
  if (!CONFIG.VAPID_PUBLIC_KEY) return 'sem-chave';
  if (!suportaPush()) return ehIOS() && !instalado() ? 'ios-instalar' : 'sem-suporte';
  if (Notification.permission === 'denied') return 'negado';
  try {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 3000))]);
    const sub = await reg?.pushManager.getSubscription();
    return sub ? 'ativo' : 'inativo';
  } catch { return 'sem-suporte'; }
}

function chaveVapid(b64) {
  const p = '='.repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (ch) => ch.charCodeAt(0));
}

async function ativarPush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw Object.assign(new Error('x'), { amigavel: 'Você não permitiu as notificações. Dá para liberar nas configurações do navegador.' });
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, n) => setTimeout(() => n(new Error('sw')), 6000))]);
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveVapid(CONFIG.VAPID_PUBLIC_KEY) });
  await S.api.salvarPush({ ...sub.toJSON(), dispositivo: navigator.userAgent.slice(0, 120) });
}

async function desativarPush() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) { await S.api.removerPush(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
}

async function registrarSW() {
  if (!('serviceWorker' in navigator) || emPonte()) return null;
  try { return await navigator.serviceWorker.register('sw.js'); } catch { return null; }
}

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  S.instalar = e;
  if (S.view === 'ajustes') renderView({ silencioso: true });
});

async function vAjustes() {
  const p = S.perfil;
  const push = await estadoPush();
  const textoPush = {
    demo: 'Na demonstração, os avisos chegam aqui no app na hora (com som e um aviso no topo). No app instalado, chegam também como notificação no celular, mesmo com o app fechado.',
    'sem-chave': 'As notificações no celular ainda não foram configuradas no servidor (veja o LEIA-ME). Os avisos continuam aparecendo aqui no app.',
    'ios-instalar': 'No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”. Abra o app pelo ícone e volte aqui para ativar.',
    'sem-suporte': 'Este navegador não recebe notificações. No Android use o Chrome; no iPhone, instale o app na Tela de Início.',
    negado: 'As notificações foram bloqueadas. Libere nas configurações do navegador para este site.',
    inativo: 'Receba um aviso no celular quando uma cliente agendar ou cancelar, mesmo com o app fechado.',
    ativo: 'Notificações ativadas neste celular.',
  }[push];
  return {
    titulo: 'Ajustes',
    html: `
      <section class="cartao">
        <h3>${icone('sino')}Notificações no celular</h3>
        <p class="sub">${esc(textoPush)}</p>
        <div class="linha-botoes">
          ${push === 'inativo' ? `<button type="button" class="btn" data-acao="ativar-push">Ativar notificações</button>` : ''}
          ${push === 'ativo' ? `<button type="button" class="btn sec" data-acao="testar-push">Enviar teste</button><button type="button" class="btn-link" data-acao="desativar-push">Desativar</button>` : ''}
        </div>
      </section>

      ${instalado() || emPonte() ? '' : `<section class="cartao">
        <h3>${icone('celular')}Instalar o app no celular</h3>
        ${S.instalar ? `<p class="sub">Fica com ícone na tela inicial e abre como aplicativo.</p><button type="button" class="btn" data-acao="instalar">Instalar app</button>`
          : ehIOS() ? '<p class="sub">No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p>'
          : '<p class="sub">No Chrome, abra o menu ⋮ e toque em “Instalar app” ou “Adicionar à tela inicial”.</p>'}
      </section>`}

      <form id="f-ajustes" class="form" novalidate>
        <section class="cartao">
          <h3>${icone('usuario')}Seu perfil</h3>
          ${MODO === 'demo' || 'apelido' in p ? `<label class="campo"><span>Seu nome <span class="opc">aparece na saudação</span></span><input id="aj-apelido" maxlength="40" value="${esc(p.apelido || '')}" autocomplete="given-name"></label>` : ''}
          <label class="campo"><span>Nome do studio</span><input id="aj-nome" maxlength="80" value="${esc(p.nome)}" required></label>
          <label class="campo"><span>Link (o final do endereço)</span>
            <span class="prefixo"><span>?p=</span><input id="aj-slug" maxlength="40" value="${esc(p.slug)}" autocapitalize="off" spellcheck="false" ${MODO === 'demo' ? 'readonly' : ''}></span>
            <small class="dica" id="aj-slug-msg">${MODO === 'demo' ? 'Na demonstração o link é fixo.' : 'Se mudar, o link antigo para de funcionar.'}</small></label>
          <label class="campo"><span>WhatsApp</span><input id="aj-whats" inputmode="tel" value="${esc(formatarTelefone(p.whatsapp))}" placeholder="(11) 98765-4321"></label>
          <label class="campo"><span>Endereço do atendimento</span><input id="aj-end" maxlength="160" value="${esc(p.endereco || '')}" placeholder="Rua, número, bairro"></label>
          <label class="campo"><span>Mensagem de boas-vindas no site</span><textarea id="aj-bio" rows="3" maxlength="400">${esc(p.bio || '')}</textarea></label>
        </section>

        <section class="cartao">
          <h3>${icone('agenda')}Atendimento e agenda</h3>
          <div class="duas">
            <label class="campo"><span>Duração padrão</span><select id="aj-dur">${DURACOES.map((m) => `<option value="${m}" ${m === p.duracao_padrao ? 'selected' : ''}>${duracaoTexto(m)}</option>`).join('')}</select></label>
            <label class="campo"><span>Fuso horário</span><select id="aj-fuso">${FUSOS_BR.map(([v, t]) => `<option value="${v}" ${v === p.fuso ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
          </div>
          <label class="campo"><span>Antecedência mínima para a cliente agendar</span>
            <select id="aj-antec">${[0, 1, 2, 3, 6, 12, 24, 48].map((h) => `<option value="${h}" ${h === p.antecedencia_min_horas ? 'selected' : ''}>${h ? `${h} hora${h > 1 ? 's' : ''} antes` : 'Sem mínimo'}</option>`).join('')}</select></label>
          <label class="campo"><span>A cliente pode cancelar pelo site até</span>
            <select id="aj-cancel">${[2, 6, 12, 24, 48, 72].map((h) => `<option value="${h}" ${h === p.cancelamento_min_horas ? 'selected' : ''}>${h} horas antes</option>`).join('')}</select></label>
          <label class="interruptor"><input type="checkbox" id="aj-auto" ${p.confirmacao_automatica ? 'checked' : ''}>
            <span><strong>Confirmar reservas automaticamente</strong><small>Desligado: cada reserva chega como pedido e você confirma.</small></span></label>
        </section>

        <section class="cartao">
          <h3>${icone('marca')}Serviços oferecidos</h3>
          <p class="sub">A cliente escolhe um deles ao agendar.</p>
          <div class="chips-edit" id="aj-servicos">${(p.servicos || []).map((s) => `<span class="chip-x" data-serv="${esc(s)}">${esc(s)}<button type="button" data-acao="rm-servico" aria-label="Remover ${esc(s)}">${icone('x')}</button></span>`).join('')}</div>
          <div class="linha-add"><input id="aj-novo-serv" maxlength="60" placeholder="Novo serviço" aria-label="Novo serviço"><button type="button" class="btn sec" data-acao="add-servico">${icone('mais')}Adicionar</button></div>
          ${sugestoesHTML(p.servicos)}
        </section>
        <p class="erro-form" hidden></p>
        <button type="submit" class="btn largo">Salvar ajustes</button>
      </form>

      <section class="cartao conta">
        ${MODO === 'demo'
          ? `<h3>Demonstração</h3><p class="sub">Os dados são de exemplo e ficam só neste navegador.</p><button type="button" class="btn sec" data-acao="resetar-demo">Restaurar dados de exemplo</button>`
          : `<h3>Conta</h3><p class="sub">${esc(S.user?.email || '')}</p><button type="button" class="btn sec" data-acao="sair">${icone('sair')}Sair</button>`}
      </section>`,
    montar(el) {
      el.querySelector('#aj-whats').addEventListener('input', (e) => { e.target.value = mascaraTelefone(e.target.value); });
      const slug = el.querySelector('#aj-slug'), slugMsg = el.querySelector('#aj-slug-msg');
      let t;
      slug.addEventListener('input', () => {
        const limpo = slugify(slug.value);
        clearTimeout(t);
        t = setTimeout(async () => {
          if (limpo === p.slug) { slugMsg.textContent = 'Se mudar, o link antigo para de funcionar.'; return; }
          const ok = limpo.length >= 3 && (await S.api.slugDisponivel(limpo).catch(() => false));
          slugMsg.textContent = ok ? `Disponível: ?p=${limpo}` : 'Este link não está disponível.';
        }, 400);
      });
      el.querySelector('#aj-novo-serv').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); el.querySelector('[data-acao="add-servico"]').click(); }
      });
    },
  };
}

/** Procedimentos da ficha que ainda não estão na lista de serviços. */
function sugestoesHTML(servicos = []) {
  const tem = new Set(servicos.map((s) => s.toLowerCase()));
  const faltam = SERVICOS_FICHA.filter((s) => !tem.has(s.toLowerCase()));
  return faltam.length ? `<div class="sugestoes" id="aj-sugestoes"><p class="sub">Da sua ficha de anamnese. Toque para adicionar:</p>
    <div class="pills">${faltam.map((s) => `<button type="button" class="chip-mais" data-acao="sugerir-servico" data-nome="${esc(s)}">${icone('mais')}${esc(s)}</button>`).join('')}</div></div>` : '';
}
function incluirServico(nome) {
  const box = $('#aj-servicos');
  if ($$('[data-serv]', box).some((s) => s.dataset.serv.toLowerCase() === nome.toLowerCase())) return;
  box.insertAdjacentHTML('beforeend', `<span class="chip-x" data-serv="${esc(nome)}">${esc(nome)}<button type="button" data-acao="rm-servico" aria-label="Remover ${esc(nome)}">${icone('x')}</button></span>`);
}

async function salvarAjustes(form) {
  erroForm(form, '');
  limparErros(form);
  const v = (id) => form.querySelector('#' + id).value.trim();
  const dados = {
    nome: v('aj-nome'), whatsapp: normalizarTelefone(v('aj-whats')), endereco: v('aj-end'), bio: v('aj-bio'),
    duracao_padrao: +v('aj-dur'), fuso: v('aj-fuso'), antecedencia_min_horas: +v('aj-antec'), cancelamento_min_horas: +v('aj-cancel'),
    confirmacao_automatica: form.querySelector('#aj-auto').checked,
    servicos: $$('#aj-servicos [data-serv]', form).map((s) => s.dataset.serv),
  };
  if (form.querySelector('#aj-apelido')) dados.apelido = v('aj-apelido');
  if (MODO !== 'demo') dados.slug = slugify(v('aj-slug'));
  if (dados.nome.length < 2) return erroCampo(form.querySelector('#aj-nome'));
  if (dados.whatsapp && !telefoneValido(dados.whatsapp)) return erroCampo(form.querySelector('#aj-whats'), TEL_INVALIDO);
  if (dados.slug !== undefined && dados.slug !== S.perfil.slug) {
    if (dados.slug.length < 3 || !(await S.api.slugDisponivel(dados.slug))) return erroCampo(form.querySelector('#aj-slug'), 'Este link não está disponível.');
  }
  await comCarregando(form.querySelector('[type=submit]'), async () => {
    try {
      S.perfil = await S.api.salvarPerfil(dados);
      $('.topo-studio').textContent = S.perfil.nome;
      toast('Ajustes salvos.');
      renderView({ silencioso: true });
    } catch (e) { erroForm(form, mensagemErro(e)); }
  });
}

// =====================================================================
//  CLIQUES E FORMULÁRIOS
// =====================================================================
document.addEventListener('submit', (e) => {
  const form = e.target;
  if (['f-login', 'f-criar', 'f-recuperar', 'f-nova-senha', 'f-perfil-novo'].includes(form.id)) { e.preventDefault(); enviarFormAuth(form); }
  else if (form.id === 'f-ajustes') { e.preventDefault(); salvarAjustes(form); }
});

document.addEventListener('click', async (e) => {
  const dia = e.target.closest('.cal-dia');
  if (dia && $('#cal-box')?.contains(dia)) return selecionarDia(dia.dataset.dia);
  const el = e.target.closest('[data-acao]');
  if (!el) return;
  const { acao, id } = el.dataset;
  switch (acao) {
    case 'voltar': return voltar();
    case 'recarregar': return renderView();
    case 'tela-criar': return telaCriarConta();
    case 'tela-login': return telaLogin();
    case 'tela-recuperar': return telaRecuperar();
    case 'mes-ant': return mudarMes(-1);
    case 'mes-prox': return mudarMes(1);
    case 'novo': return folhaNovo();
    case 'ver-previa': return folhaPrevia();
    case 'usar-estilo': return usarEstilo(el);
    case 'montar-agenda': return folhaMontarAgenda();
    case 'novo-horario': return folhaNovoHorario(el.dataset.dia);
    case 'liberar-dia': {
      const { horas, ags } = S.cacheAgenda;
      const ocup = new Set(ags.filter(ATIVO).map((a) => a.horario_id));
      const livres = horas.filter((h) => chaveDia(h.inicio, tz()) === el.dataset.dia && !ocup.has(h.id) && new Date(h.inicio) > new Date());
      const ok = await confirmar({ titulo: 'Fechar este dia?', texto: `Remove ${livres.length} horário${livres.length > 1 ? 's' : ''} livre${livres.length > 1 ? 's' : ''} de ${diaLongo(el.dataset.dia)}. Atendimentos já marcados continuam.`, ok: 'Fechar dia', perigo: true });
      if (!ok) return;
      try { await S.api.removerHorarios(livres.map((h) => h.id)); toast('Dia fechado para agendamentos.'); renderView({ silencioso: true }); } catch (err) { toast(mensagemErro(err), { tipo: 'erro' }); }
      return;
    }
    case 'agendar-slot': {
      const h = S.cacheAgenda?.horas.find((x) => x.id === id) || (await S.api.horarios(new Date(Date.now() - 864e5).toISOString(), new Date(Date.now() + 864e5 * 2).toISOString())).find((x) => x.id === id);
      if (h) folhaAgendar({ horario: h });
      return;
    }
    case 'remover-slot': {
      try { await S.api.removerHorarios([id]); toast('Horário removido.'); renderView({ silencioso: true }); } catch (err) { toast(mensagemErro(err), { tipo: 'erro' }); }
      return;
    }
    case 'at-status': return mudarStatus(id, el.dataset.status, el);
    case 'at-cancelar': return cancelarAtendimento(id);
    case 'nova-cliente': return folhaCliente();
    case 'editar-cliente': { const c = await S.api.cliente(id); if (c) folhaCliente(c); return; }
    case 'editar-ficha': return folhaFicha(id);
    case 'editar-avaliacao': return folhaAvaliacao(id);
    case 'excluir-cliente': return excluirCliente(id);
    case 'agendar-cliente': { const c = await S.api.cliente(id); if (c) folhaAgendar({ cliente: c }); return; }
    case 'salvar-obs': {
      const ta = $('#obs-cliente');
      let salvou = false;
      await comCarregando(el, async () => {
        try { await S.api.salvarObservacoes(id, ta.value.trim()); toast('Anotação salva.'); salvou = true; } catch (err) { toast(mensagemErro(err), { tipo: 'erro' }); }
      });
      // só trava o botão se salvou; se deu erro, o texto continua pendente e dá para tentar de novo
      if (salvou) { ta.defaultValue = ta.value; el.disabled = true; }
      return;
    }
    case 'ler-todas': {
      await S.api.marcarLidas(null).catch(() => {});
      S.naoLidas = 0; atualizarBadge(); renderView({ silencioso: true });
      return;
    }
    case 'copiar-link': {
      const link = linkAgendamento();
      try { await navigator.clipboard.writeText(link); toast('Link copiado! Cole na conversa com a cliente.'); }
      catch {
        // o navegador não deixou copiar sozinho: mostra o link selecionado
        if (!$('#link-ag')) abrirFolha({ titulo: 'Seu link', classe: 'pequena', corpo: `<div class="link-box"><code id="link-ag">${esc(link)}</code></div>` });
        const r = document.createRange(); r.selectNodeContents($('#link-ag'));
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        toast('Selecionei o link: toque em Copiar.');
      }
      return;
    }
    case 'ativar-push': {
      await comCarregando(el, async () => {
        try { await ativarPush(); toast('Pronto! Você vai receber um aviso a cada nova reserva.'); } catch (err) { toast(err.amigavel || 'Não foi possível ativar as notificações neste aparelho.', { tipo: 'erro' }); }
      });
      return renderView({ silencioso: true });
    }
    case 'desativar-push': { await desativarPush().catch(() => {}); toast('Notificações desativadas neste celular.'); return renderView({ silencioso: true }); }
    case 'testar-push': {
      try {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification('Nova reserva (teste)', { body: 'Mariana Costa · sáb, 21/12 às 14:00 · Pé e mão', icon: 'icons/maharmonie-192.png', badge: 'icons/maharmonie-aviso-96.png', tag: 'teste' });
      } catch { toast('Não foi possível mostrar a notificação.', { tipo: 'erro' }); }
      return;
    }
    case 'instalar': { if (S.instalar) { S.instalar.prompt(); await S.instalar.userChoice.catch(() => {}); S.instalar = null; renderView({ silencioso: true }); } return; }
    case 'add-servico': {
      const inp = $('#aj-novo-serv'), nome = inp.value.trim();
      if (!nome) return;
      incluirServico(nome);
      inp.value = ''; inp.focus();
      return;
    }
    case 'sugerir-servico': {
      incluirServico(el.dataset.nome);
      const caixa = el.closest('.sugestoes');
      el.remove();
      if (!caixa.querySelector('button')) caixa.remove();
      return;
    }
    case 'rm-servico': el.closest('[data-serv]')?.remove(); return;
    case 'sair': {
      if (await confirmar({ titulo: 'Sair da conta?', ok: 'Sair' })) { await S.api.sair(); S.user = null; S.perfil = null; telaLogin(); }
      return;
    }
    case 'resetar-demo': {
      if (!(await confirmar({ titulo: 'Restaurar dados de exemplo?', texto: 'Tudo o que você mudou na demonstração será desfeito.', ok: 'Restaurar' }))) return;
      await S.api.resetarDemo?.();
      S.perfil = await S.api.meuPerfil();
      S.clientes = null; S.mes = null; S.dia = null;
      aplicarAparencia(S.perfil.aparencia, K_APARENCIA);
      montarCasca(); contarNaoLidas(); location.hash = '#hoje'; rotear();
      toast('Dados de exemplo restaurados.');
      return;
    }
    default:
  }
});

iniciar();
