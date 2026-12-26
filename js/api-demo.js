// MODO DEMONSTRAÇÃO: um "servidor" de mentira que roda no próprio navegador.
// Tem exatamente as mesmas funções e regras do api-supabase.js, para o app
// e o site se comportarem igual nos dois modos.
import {
  FUSO_PADRAO, novoId, normalizarTelefone, telefoneValido, lerData, somarDias, hojeChave,
  paraInstante, diaSemana, quandoTexto, sobrepoe,
} from './util.js';
import { modeloDe } from './anamnese.js';

const CHAVE = 'agenda-manicure-demo-v1';
const ATIVOS = ['pendente', 'confirmado', 'concluido', 'faltou'];
const LIMITE_FUTUROS = 3;

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const copia = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const espera = (ms = 60) => new Promise((r) => setTimeout(r, ms));

function lerSalvo() {
  try { const t = localStorage.getItem(CHAVE); return t ? JSON.parse(t) : null; } catch { return null; }
}
function gravar(db) {
  try { localStorage.setItem(CHAVE, JSON.stringify(db)); } catch { /* sem armazenamento: fica só na memória */ }
}

// ---------- dados de exemplo ----------
function semear() {
  const tz = FUSO_PADRAO;
  const prof = {
    id: 'demo-prof', nome: 'Studio Bella Unhas', slug: 'demo', whatsapp: '11955550100',
    endereco: 'Rua das Flores, 120, sala 3 — Centro',
    bio: 'Atendimento com hora marcada, material esterilizado e muito carinho. Cada atendimento dura em média 3 horas.',
    duracao_padrao: 180, servicos: ['Pé e mão', 'Manicure', 'Pedicure', 'Esmaltação em gel', 'Molde F1', 'Molde russo', 'Blindagem', 'Pedicure premium', 'Reconstrução da unha do pé'],
    confirmacao_automatica: true, antecedencia_min_horas: 2, cancelamento_min_horas: 24, fuso: tz,
    email: 'demo@exemplo.com', apelido: 'Ana', aparencia: {},
  };
  const agora = Date.now();
  const cli = (nome, tel, nasc, anamnese, extra = {}) => ({
    id: novoId(), profissional_id: prof.id, nome, telefone: tel, nascimento: nasc, email: '', instagram: '',
    como_conheceu: extra.como || 'Instagram', anamnese, observacoes: extra.obs || '', origem: extra.origem || 'site',
    consentimento_em: new Date(agora - (extra.diasAtras || 60) * 864e5).toISOString(),
    criado_em: new Date(agora - (extra.diasAtras || 60) * 864e5).toISOString(), token: null, falhas: 0, bloqueada_ate: null,
  });
  const base = { doenca: 'Não', alergia: 'Não', diabetes: 'Não', gestante: 'Não', medicamentos: 'Não', circulacao: 'Não', micose: 'Não', pele: 'Não', infeccao: 'Não', roer: 'Nunca', quimicos: 'Não', maos: 'Não', gel: 'Não', rejeicao_gel: 'Não', termo: '1' };
  const clientes = [
    cli('Mariana Costa', '11955550101', '1988-03-12', { ...base, diabetes: 'Sim', medicamentos: 'Sim', medicamentos_det: 'Metformina', formato: 'Amêndoa', comprimento: 'Curto', cor: 'Nude rosado', profissao: 'Professora', endereco: 'Rua das Acácias, 45 — Centro' }, { obs: 'Prefere esmaltes nude. Cuidado redobrado com a cutícula (diabetes).', diasAtras: 200 }),
    cli('Juliana Alves', '11955550102', '1995-07-30', { ...base, alergia: 'Sim', alergia_det: 'Acetona e látex', maos: 'Sim', gel: 'Sim', gel_det: '2 anos', formato: 'Quadrada', comprimento: 'Longo', cor: 'Vermelho', profissao: 'Designer' }, { como: 'Indicação', obs: 'Usar removedor sem acetona e luvas nitrílicas.', diasAtras: 150 }),
    cli('Patrícia Lima', '11955550103', '1992-11-05', { ...base, gestante: 'Sim', roer: 'Às vezes', formato: 'Oval', comprimento: 'Curto', obs_pref: 'Prefiro produtos sem cheiro forte.', profissao: 'Advogada' }, { diasAtras: 40 }),
    cli('Fernanda Rocha', '11955550104', '1979-01-22', { ...base, doenca: 'Sim', doenca_det: 'Hipertensão', medicamentos: 'Sim', medicamentos_det: 'Losartana e anticoagulante', circulacao: 'Sim', quimicos: 'Sim', formato: 'Redonda', comprimento: 'Curto', profissao: 'Cozinheira' }, { como: 'Google', diasAtras: 300 }),
    cli('Camila Souza', '11955550105', '2001-04-18', { ...base, roer: 'Frequentemente', formato: 'Bailarina', comprimento: 'Longo', cor: 'Preto' }, { diasAtras: 90 }),
    cli('Beatriz Martins', '11955550106', '1985-09-09', { ...base, micose: 'Sim', pele: 'Sim', infeccao: 'Sim', maos: 'Sim' }, { como: 'Passou na frente', diasAtras: 120 }),
    cli('Larissa Mendes', '11955550107', '1998-12-01', { ...base, gel: 'Sim', gel_det: '6 meses', rejeicao_gel: 'Sim', formato: 'Stiletto', comprimento: 'Médio' }, { diasAtras: 1 }),
  ];

  // Horários: segunda a sábado, 08h, 11h e 14h (3 horas cada), de 14 dias atrás até 4 semanas à frente.
  const hoje = hojeChave(tz);
  const horarios = [];
  for (let i = -14; i <= 27; i++) {
    const dia = somarDias(hoje, i);
    if (diaSemana(dia) === 0) continue;
    for (const h of ['08:00', '11:00', '14:00']) {
      const ini = paraInstante(dia, h, tz);
      horarios.push({ id: novoId(), profissional_id: prof.id, inicio: ini.toISOString(), fim: new Date(+ini + 3 * 36e5).toISOString() });
    }
  }
  const achar = (desloc, hora) => {
    let dia = somarDias(hoje, desloc);
    if (diaSemana(dia) === 0) dia = somarDias(dia, desloc >= 0 ? 1 : -1);
    const ini = paraInstante(dia, hora, tz).toISOString();
    return horarios.find((h) => h.inicio === ini);
  };
  const agendamentos = [];
  const marcar = (desloc, hora, c, servico, extra = {}) => {
    const h = achar(desloc, hora);
    if (!h || agendamentos.some((a) => a.horario_id === h.id)) return null;
    const passado = new Date(h.fim).getTime() < agora;
    const a = {
      id: novoId(), profissional_id: prof.id, cliente_id: c.id, horario_id: h.id, inicio: h.inicio, fim: h.fim,
      servico, observacoes: extra.obs || '', mudanca_saude: extra.saude || '',
      preferencias: extra.modelo || {}, avaliacao: extra.avaliacao || {},
      status: extra.status || (passado ? 'concluido' : 'confirmado'), cancelado_por: null, origem: extra.origem || 'site',
      criado_em: new Date(agora - (extra.criadoHa || 72) * 36e5).toISOString(),
    };
    agendamentos.push(a);
    return a;
  };
  const [mari, ju, pat, fer, cam, bia] = clientes;
  marcar(0, '08:00', mari, 'Pé e mão');
  marcar(0, '14:00', ju, 'Molde F1', { obs: 'Quero um tom vermelho bem fechado.', modelo: { formato: 'Quadrada', comprimento: 'Longo', cor: 'Vermelho fechado' } });
  marcar(1, '11:00', pat, 'Pé e mão', { saude: 'Agora estou no 6º mês, com os pés um pouco inchados.' });
  const nFer = marcar(2, '08:00', fer, 'Pedicure', { criadoHa: 5 });
  marcar(2, '14:00', cam, 'Esmaltação em gel', { origem: 'app' });
  const nBia = marcar(4, '11:00', bia, 'Pé e mão', { criadoHa: 1 });
  marcar(7, '08:00', mari, 'Manicure');
  marcar(-2, '08:00', cam, 'Manicure');
  marcar(-3, '14:00', ju, 'Molde F1', {
    modelo: { formato: 'Amêndoa', comprimento: 'Médio', cor: 'Nude' },
    avaliacao: { unhas: 'Boas, um pouco ressecadas nas pontas.', cuticulas: 'Finas, sem inflamação.', molde: ['3', '5', '7'], molde_obs: 'Polegar justo: lixar a lateral antes de encaixar.' },
  });
  marcar(-6, '11:00', bia, 'Pedicure', { status: 'faltou' });
  marcar(-9, '08:00', fer, 'Pé e mão');
  marcar(-12, '11:00', mari, 'Pé e mão');

  const notificacoes = [];
  const notif = (a, c, horasAtras, lida) => a && notificacoes.push({
    id: novoId(), profissional_id: prof.id, tipo: 'novo_agendamento', titulo: 'Nova reserva',
    mensagem: `${c.nome} · ${quandoTexto(a.inicio, tz)}${a.servico ? ' · ' + a.servico : ''}`,
    agendamento_id: a.id, cliente_id: c.id, lida, criado_em: new Date(agora - horasAtras * 36e5).toISOString(),
  });
  notif(nBia, bia, 1, false);
  notif(nFer, fer, 5, false);
  return { versao: 1, profissional: prof, clientes, horarios, agendamentos, notificacoes, push: [] };
}

// ---------- a "API" ----------
export function criarApiDemo() {
  let db = lerSalvo() || semear();
  db.profissional = { apelido: 'Ana', aparencia: {}, ...db.profissional }; // exemplo gravado por uma versão antiga
  db.agendamentos.forEach((a) => { a.preferencias ||= {}; a.avaliacao ||= {}; });
  gravar(db);
  const ouvintes = { notificacao: new Set(), agenda: new Set() };
  const emitir = (tipo, dado) => ouvintes[tipo].forEach((fn) => { try { fn(copia(dado)); } catch (e) { console.error(e); } });
  const salvar = () => gravar(db);

  // Outra aba mexeu nos dados (ex.: site da cliente aberto em outra aba)
  try {
    addEventListener('storage', (e) => {
      if (e.key !== CHAVE || !e.newValue) return;
      const antigas = new Set(db.notificacoes.map((n) => n.id));
      db = JSON.parse(e.newValue);
      db.notificacoes.filter((n) => !antigas.has(n.id)).forEach((n) => emitir('notificacao', n));
      emitir('agenda', {});
    });
  } catch { /* ignora */ }

  const prof = () => db.profissional;
  const tz = () => prof().fuso || FUSO_PADRAO;
  const checarSlug = (slug) => { if (slug !== prof().slug) throw erro('PROFISSIONAL_NAO_ENCONTRADA'); };
  const ocupado = (horarioId) => db.agendamentos.some((a) => a.horario_id === horarioId && ATIVOS.includes(a.status));
  const clientePorToken = (token) => (token && db.clientes.find((c) => c.token === token)) || null;
  const comCliente = (a) => {
    const c = db.clientes.find((x) => x.id === a.cliente_id);
    return { ...a, cliente: c ? { id: c.id, nome: c.nome, telefone: c.telefone, anamnese: c.anamnese, nascimento: c.nascimento } : null };
  };
  const novoToken = () => novoId().replace(/-/g, '') + novoId().replace(/-/g, '');

  function criarNotificacao(tipo, a, c) {
    const titulo = tipo === 'cancelamento' ? 'Reserva cancelada pela cliente' : (a.status === 'pendente' ? 'Novo pedido de horário' : 'Nova reserva');
    const n = {
      id: novoId(), profissional_id: prof().id, tipo, titulo,
      mensagem: `${c.nome} · ${quandoTexto(a.inicio, tz())}${a.servico ? ' · ' + a.servico : ''}`,
      agendamento_id: a.id, cliente_id: c.id, lida: false, criado_em: new Date().toISOString(),
    };
    db.notificacoes.unshift(n);
    return n;
  }

  function validarDadosCliente(d, exigirNascimento = true) {
    const nome = (d.nome || '').trim().replace(/\s+/g, ' ');
    const telefone = normalizarTelefone(d.telefone);
    const nascimento = d.nascimento ? lerData(d.nascimento) : null;
    if (nome.length < 3 || nome.length > 120) throw erro('NOME_INVALIDO');
    if (!telefoneValido(telefone)) throw erro('TELEFONE_INVALIDO');
    if (exigirNascimento && (!nascimento || nascimento > hojeChave(tz()) || nascimento < '1900-01-01')) throw erro('NASCIMENTO_INVALIDO');
    return {
      nome, telefone, nascimento,
      email: (d.email || '').trim().slice(0, 160), instagram: (d.instagram || '').trim().replace(/^@/, '').slice(0, 60),
      como_conheceu: (d.como_conheceu || '').slice(0, 60),
    };
  }

  const api = {
    modo: 'demo',

    // ======== lado da cliente (público) ========
    async perfilPublico(slug) {
      await espera();
      if (slug !== prof().slug) return null;
      const p = prof();
      return copia({
        nome: p.nome, slug: p.slug, whatsapp: p.whatsapp, endereco: p.endereco, bio: p.bio, servicos: p.servicos,
        duracao_padrao: p.duracao_padrao, fuso: p.fuso, confirmacao_automatica: p.confirmacao_automatica,
        cancelamento_min_horas: p.cancelamento_min_horas, aparencia: p.aparencia || {},
      });
    },

    async horariosLivres(slug, de, ate) {
      await espera();
      if (slug !== prof().slug) return []; // igual ao banco: link desconhecido = nenhum horário
      const minimo = Date.now() + (prof().antecedencia_min_horas || 0) * 36e5;
      return copia(db.horarios
        .filter((h) => new Date(h.inicio) >= new Date(de) && new Date(h.inicio) < new Date(ate))
        .filter((h) => new Date(h.inicio).getTime() > minimo && !ocupado(h.id))
        .sort((a, b) => a.inicio.localeCompare(b.inicio))
        .map(({ id, inicio, fim }) => ({ id, inicio, fim })));
    },

    async cadastrarCliente(slug, dados, anamnese) {
      await espera(250);
      checarSlug(slug);
      if (!dados.consentimento) throw erro('CONSENTIMENTO_OBRIGATORIO');
      const v = validarDadosCliente(dados);
      let c = db.clientes.find((x) => x.telefone === v.telefone);
      if (c && c.consentimento_em) throw erro('JA_CADASTRADA');
      const token = novoToken();
      const agoraIso = new Date().toISOString();
      if (c) Object.assign(c, v, { anamnese: anamnese || {}, consentimento_em: agoraIso, token, origem: c.origem });
      else {
        c = { id: novoId(), profissional_id: prof().id, ...v, anamnese: anamnese || {}, observacoes: '', origem: 'site', consentimento_em: agoraIso, criado_em: agoraIso, token, falhas: 0, bloqueada_ate: null };
        db.clientes.push(c);
      }
      salvar();
      emitir('agenda', {});
      return { token, nome: c.nome };
    },

    async identificarCliente(slug, telefone, nascimento) {
      await espera(250);
      checarSlug(slug);
      const c = db.clientes.find((x) => x.telefone === normalizarTelefone(telefone));
      if (!c) throw erro('NAO_ENCONTRADA');
      if (c.bloqueada_ate && new Date(c.bloqueada_ate) > new Date()) throw erro('BLOQUEADA');
      if (!c.consentimento_em || !c.nascimento) throw erro('CADASTRO_INCOMPLETO');
      if (c.nascimento !== lerData(nascimento)) {
        c.falhas = (c.falhas || 0) + 1;
        if (c.falhas >= 5) { c.falhas = 0; c.bloqueada_ate = new Date(Date.now() + 36e5).toISOString(); }
        salvar();
        throw erro('DADOS_NAO_CONFEREM');
      }
      c.falhas = 0; c.bloqueada_ate = null; c.token = novoToken();
      salvar();
      return { token: c.token, nome: c.nome };
    },

    async sessaoCliente(slug, token) {
      await espera();
      checarSlug(slug);
      const c = clientePorToken(token);
      if (!c) return null;
      const agora = Date.now();
      const ags = db.agendamentos
        .filter((a) => a.cliente_id === c.id && new Date(a.fim).getTime() > agora - 864e5 * 30)
        .sort((a, b) => a.inicio.localeCompare(b.inicio))
        .map(({ id, inicio, fim, servico, status }) => ({ id, inicio, fim, servico, status }));
      const ultimo = db.agendamentos.filter((a) => a.cliente_id === c.id && Object.keys(a.preferencias || {}).length)
        .sort((a, b) => b.criado_em.localeCompare(a.criado_em))[0];
      return copia({ nome: c.nome, preferencias: modeloDe(ultimo?.preferencias || c.anamnese), agendamentos: ags });
    },

    async agendar(slug, token, { horario_id, servico, observacoes, mudanca_saude, preferencias }) {
      await espera(300);
      checarSlug(slug);
      const c = clientePorToken(token);
      if (!c) throw erro('SESSAO_INVALIDA');
      const h = db.horarios.find((x) => x.id === horario_id);
      const minimo = Date.now() + (prof().antecedencia_min_horas || 0) * 36e5;
      if (!h || new Date(h.inicio).getTime() <= minimo || ocupado(h.id)) throw erro('HORARIO_INDISPONIVEL');
      const futuros = db.agendamentos.filter((a) => a.cliente_id === c.id && ['pendente', 'confirmado'].includes(a.status) && new Date(a.inicio) > new Date());
      if (futuros.length >= LIMITE_FUTUROS) throw erro('LIMITE_AGENDAMENTOS');
      const servicos = prof().servicos || [];
      const a = {
        id: novoId(), profissional_id: prof().id, cliente_id: c.id, horario_id: h.id, inicio: h.inicio, fim: h.fim,
        servico: servicos.includes(servico) ? servico : (servico ? String(servico).slice(0, 80) : ''),
        observacoes: (observacoes || '').slice(0, 500), mudanca_saude: (mudanca_saude || '').slice(0, 500),
        preferencias: modeloDe(preferencias), avaliacao: {},
        status: prof().confirmacao_automatica ? 'confirmado' : 'pendente', cancelado_por: null, origem: 'site',
        criado_em: new Date().toISOString(),
      };
      db.agendamentos.push(a);
      const n = criarNotificacao('novo_agendamento', a, c);
      salvar();
      emitir('notificacao', n);
      emitir('agenda', {});
      return { id: a.id, inicio: a.inicio, fim: a.fim, status: a.status, servico: a.servico, notificacao_id: n.id };
    },

    async cancelarPelaCliente(slug, token, agendamentoId) {
      await espera(250);
      checarSlug(slug);
      const c = clientePorToken(token);
      if (!c) throw erro('SESSAO_INVALIDA');
      const a = db.agendamentos.find((x) => x.id === agendamentoId && x.cliente_id === c.id);
      if (!a || !['pendente', 'confirmado'].includes(a.status)) throw erro('NAO_ENCONTRADO');
      if (new Date(a.inicio).getTime() - Date.now() < (prof().cancelamento_min_horas || 0) * 36e5) throw erro('PRAZO_ENCERRADO');
      a.status = 'cancelado'; a.cancelado_por = 'cliente';
      const n = criarNotificacao('cancelamento', a, c);
      salvar();
      emitir('notificacao', n);
      emitir('agenda', {});
      return { ok: true, notificacao_id: n.id };
    },

    async enviarPush() { /* no modo demonstração o aviso chega pelo próprio navegador */ },

    // ======== lado da manicure ========
    async sessao() { return { user: { id: prof().id, email: prof().email } }; },
    async entrar() { return this.sessao(); },
    async criarConta() { return { precisaConfirmar: false }; },
    async sair() { /* na demonstração não há conta */ },
    async recuperarSenha() {},
    async definirNovaSenha() {},
    aoMudarAuth() { return () => {}; },

    async meuPerfil() { await espera(); return copia(prof()); },
    async salvarPerfil(dados) {
      await espera(150);
      const permitidos = ['nome', 'slug', 'whatsapp', 'endereco', 'bio', 'duracao_padrao', 'servicos', 'confirmacao_automatica', 'antecedencia_min_horas', 'cancelamento_min_horas', 'fuso', 'apelido', 'aparencia'];
      for (const k of permitidos) if (k in dados) db.profissional[k] = dados[k];
      if ('whatsapp' in dados) db.profissional.whatsapp = normalizarTelefone(dados.whatsapp);
      salvar();
      emitir('agenda', { perfil: true });
      return copia(prof());
    },
    async slugDisponivel(slug) { return slug === prof().slug || slug.length >= 3; },

    async horarios(de, ate) {
      await espera();
      return copia(db.horarios.filter((h) => h.inicio >= new Date(de).toISOString() && h.inicio < new Date(ate).toISOString())
        .sort((a, b) => a.inicio.localeCompare(b.inicio)));
    },
    async criarHorarios(lista) {
      await espera(200);
      let n = 0;
      for (const { inicio, fim } of lista) {
        if (db.horarios.some((h) => sobrepoe(inicio, fim, h.inicio, h.fim))) continue;
        db.horarios.push({ id: novoId(), profissional_id: prof().id, inicio: new Date(inicio).toISOString(), fim: new Date(fim).toISOString() });
        n++;
      }
      salvar();
      emitir('agenda', {});
      return n;
    },
    async removerHorarios(ids) {
      await espera(150);
      const alvo = new Set(ids.filter((id) => !ocupado(id)));
      db.horarios = db.horarios.filter((h) => !alvo.has(h.id));
      db.agendamentos.forEach((a) => { if (alvo.has(a.horario_id)) a.horario_id = null; });
      salvar();
      emitir('agenda', {});
      return alvo.size;
    },

    async agendamentos(de, ate) {
      await espera();
      return copia(db.agendamentos.filter((a) => a.inicio >= new Date(de).toISOString() && a.inicio < new Date(ate).toISOString())
        .sort((a, b) => a.inicio.localeCompare(b.inicio)).map(comCliente));
    },
    async agendamento(id) {
      await espera();
      const a = db.agendamentos.find((x) => x.id === id);
      return a ? copia(comCliente(a)) : null;
    },
    async criarAgendamento({ cliente_id, horario_id, inicio, fim, servico, observacoes }) {
      await espera(200);
      if (!db.clientes.some((c) => c.id === cliente_id)) throw erro('CLIENTE_NAO_ENCONTRADA');
      let h = horario_id && db.horarios.find((x) => x.id === horario_id);
      if (!h) {
        // horário avulso: se já existe um horário com o mesmo início, usa ele (como o banco faz)
        if (!inicio || !fim) throw erro('HORARIO_INDISPONIVEL');
        const ini = new Date(inicio).toISOString();
        h = db.horarios.find((x) => x.inicio === ini);
        if (!h) {
          h = { id: novoId(), profissional_id: prof().id, inicio: ini, fim: new Date(fim).toISOString() };
          db.horarios.push(h);
        }
      }
      if (ocupado(h.id)) throw erro('HORARIO_INDISPONIVEL');
      const a = {
        id: novoId(), profissional_id: prof().id, cliente_id, horario_id: h.id, inicio: h.inicio, fim: h.fim,
        servico: servico || '', observacoes: observacoes || '', mudanca_saude: '', preferencias: {}, avaliacao: {}, status: 'confirmado', cancelado_por: null,
        origem: 'app', criado_em: new Date().toISOString(),
      };
      db.agendamentos.push(a);
      salvar();
      emitir('agenda', {});
      return copia(comCliente(a));
    },
    async atualizarAgendamento(id, campos) {
      await espera(120);
      const a = db.agendamentos.find((x) => x.id === id);
      if (!a) throw erro('NAO_ENCONTRADO');
      const ok = ['status', 'servico', 'observacoes', 'cancelado_por', 'preferencias', 'avaliacao'];
      if (campos.status === 'cancelado' && !campos.cancelado_por) campos.cancelado_por = 'profissional';
      if (campos.status && campos.status !== 'cancelado') campos.cancelado_por = null;
      if (campos.status && campos.status !== 'cancelado' && a.status === 'cancelado' && a.horario_id && ocupado(a.horario_id)) throw erro('HORARIO_INDISPONIVEL');
      for (const k of ok) if (k in campos) a[k] = campos[k];
      salvar();
      emitir('agenda', {});
      return copia(comCliente(a));
    },

    async clientes() {
      await espera();
      return copia([...db.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(({ token, falhas, bloqueada_ate, ...c }) => c));
    },
    async cliente(id) {
      await espera();
      const c = db.clientes.find((x) => x.id === id);
      if (!c) return null;
      const { token, falhas, bloqueada_ate, ...resto } = c;
      return copia(resto);
    },
    async salvarCliente(dados) {
      await espera(150);
      const v = validarDadosCliente(dados, false);
      let c = dados.id && db.clientes.find((x) => x.id === dados.id);
      if (dados.id && !c) throw erro('CLIENTE_NAO_ENCONTRADA'); // sem id = cliente nova; id que não existe = erro
      const dup = db.clientes.find((x) => x.telefone === v.telefone && x.id !== dados.id);
      if (dup) throw erro('TELEFONE_DUPLICADO');
      if (c) {
        Object.assign(c, v);
        if ('anamnese' in dados) c.anamnese = dados.anamnese || {};
        if ('observacoes' in dados) c.observacoes = dados.observacoes || '';
      } else {
        c = {
          id: novoId(), profissional_id: prof().id, ...v, anamnese: dados.anamnese || {}, observacoes: dados.observacoes || '',
          origem: 'app', consentimento_em: null, criado_em: new Date().toISOString(), token: null, falhas: 0, bloqueada_ate: null,
        };
        db.clientes.push(c);
      }
      salvar();
      emitir('agenda', {});
      return this.cliente(c.id);
    },
    async salvarObservacoes(id, observacoes) {
      const c = db.clientes.find((x) => x.id === id);
      if (!c) throw erro('NAO_ENCONTRADO');
      c.observacoes = observacoes || '';
      salvar();
      return true;
    },
    async excluirCliente(id) {
      await espera(150);
      db.clientes = db.clientes.filter((c) => c.id !== id);
      db.agendamentos = db.agendamentos.filter((a) => a.cliente_id !== id);
      db.notificacoes = db.notificacoes.filter((n) => n.cliente_id !== id);
      salvar();
      emitir('agenda', {});
      return true;
    },
    async agendamentosDaCliente(id) {
      await espera();
      return copia(db.agendamentos.filter((a) => a.cliente_id === id).sort((a, b) => b.inicio.localeCompare(a.inicio)));
    },

    async notificacoes(limite = 60) {
      await espera();
      return copia([...db.notificacoes].sort((a, b) => b.criado_em.localeCompare(a.criado_em)).slice(0, limite));
    },
    async marcarLidas(ids) {
      db.notificacoes.forEach((n) => { if (!ids || ids.includes(n.id)) n.lida = true; });
      salvar();
      return true;
    },
    aoNotificar(fn) { ouvintes.notificacao.add(fn); return () => ouvintes.notificacao.delete(fn); },
    aoMudarAgenda(fn) { ouvintes.agenda.add(fn); return () => ouvintes.agenda.delete(fn); },

    async salvarPush(sub) {
      db.push = (db.push || []).filter((p) => p.endpoint !== sub.endpoint).concat([sub]);
      salvar();
    },
    async removerPush(endpoint) { db.push = (db.push || []).filter((p) => p.endpoint !== endpoint); salvar(); },

    async resetarDemo() {
      db = semear();
      salvar();
      emitir('agenda', {});
      return true;
    },
  };
  return api;
}
