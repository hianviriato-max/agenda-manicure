// MODO PRODUÇÃO: dados no Supabase (banco online).
// Tem exatamente as mesmas funções, formatos e códigos de erro do api-demo.js.
// As regras de segurança e de negócio ficam no banco (supabase/schema.sql).
import { normalizarTelefone, telefoneValido, lerData, hojeChave, FUSO_PADRAO } from './util.js';
import { modeloDe, modeloTexto } from './anamnese.js';

const SEL_AG = '*, cliente:clientes(id,nome,telefone,anamnese,nascimento)';
const CAMPOS_DATA = new Set(['inicio', 'fim', 'criado_em', 'consentimento_em', 'push_enviado_em', 'atualizado_em']);
const PERFIL_CAMPOS = ['nome', 'slug', 'whatsapp', 'endereco', 'bio', 'duracao_padrao', 'servicos', 'confirmacao_automatica', 'antecedencia_min_horas', 'cancelamento_min_horas', 'fuso', 'apelido', 'aparencia'];

// Erros do login (GoTrue) → as mesmas frases que mensagemErro() já entende
const ERROS_AUTH = {
  invalid_credentials: 'Invalid login credentials',
  email_not_confirmed: 'Email not confirmed',
  user_already_exists: 'User already registered',
  email_exists: 'User already registered',
  weak_password: 'Password should be at least 6 characters',
  over_email_send_rate_limit: 'Email rate limit exceeded',
  over_request_rate_limit: 'Request rate limit exceeded',
};

/** Transforma o erro do Supabase num Error com .codigo (igual ao modo demonstração). */
function erroDe(e, mapa = {}) {
  const msg = String((e && (e.message || e.error_description || e.msg)) || '');
  const code = (e && e.code) || '';
  let codigo;
  if (/^[A-Z][A-Z_]+$/.test(msg)) codigo = msg;            // erro de negócio vindo das funções do banco
  else if (mapa[code]) codigo = mapa[code];
  else if (ERROS_AUTH[code]) codigo = ERROS_AUTH[code];
  else codigo = msg || 'ERRO';
  return Object.assign(new Error(codigo), { codigo, detalhe: e });
}

const iso = (d) => new Date(d).toISOString();

/** Datas sempre no mesmo formato do modo demonstração: 2030-12-21T17:00:00.000Z */
function normalizar(v) {
  if (Array.isArray(v)) return v.map(normalizar);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = CAMPOS_DATA.has(k) && typeof x === 'string' ? iso(x) : normalizar(x);
    return o;
  }
  return v;
}

let promessaLib;
function carregarLib() {
  if (window.supabase?.createClient) return Promise.resolve(window.supabase);
  if (!promessaLib) {
    promessaLib = new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = new URL('./vendor/supabase.js', import.meta.url).href;
      s.onload = () => (window.supabase?.createClient ? ok(window.supabase) : falha(erroDe({ message: 'Failed to fetch' })));
      s.onerror = () => { promessaLib = null; falha(erroDe({ message: 'Failed to fetch' })); };
      document.head.appendChild(s);
    });
  }
  return promessaLib;
}

export async function criarApiSupabase(cfg) {
  const lib = await carregarLib();
  const URL_BASE = String(cfg.SUPABASE_URL).replace(/\/+$/, '');
  const CHAVE = cfg.SUPABASE_KEY;
  const sb = lib.createClient(URL_BASE, CHAVE, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'agenda-manicure-auth' },
  });

  // Guarda o evento de "redefinir senha" se ele chegar antes de o app se inscrever
  let recuperacaoPendente = null;
  const ouvintesAuth = new Set();
  const sessaoDe = (s) => (s?.user ? { user: { id: s.user.id, email: s.user.email } } : null);
  sb.auth.onAuthStateChange((evento, s) => {
    const sessao = sessaoDe(s);
    if (evento === 'PASSWORD_RECOVERY' && !ouvintesAuth.size) recuperacaoPendente = sessao;
    // adiado: o supabase-js pede para não chamar outras funções dele dentro deste callback
    setTimeout(() => ouvintesAuth.forEach((cb) => { try { cb(evento, sessao); } catch (e) { console.error(e); } }), 0);
  });

  const urlApp = () => location.origin + location.pathname;

  async function rpc(nome, args, mapa) {
    const { data, error } = await sb.rpc(nome, args);
    if (error) throw erroDe(error, mapa);
    if (data && typeof data === 'object' && !Array.isArray(data) && typeof data.erro === 'string') throw erroDe({ message: data.erro });
    return normalizar(data);
  }

  async function uid() {
    const { data } = await sb.auth.getSession();
    const id = data?.session?.user?.id;
    if (!id) throw erroDe({ message: 'NAO_AUTENTICADA' });
    return id;
  }

  /** Busca todas as linhas, de 1000 em 1000 (o limite padrão de cada resposta do Supabase). */
  async function tudo(montar, tamanho = 1000) {
    const out = [];
    for (let de = 0; ; de += tamanho) {
      const { data, error } = await montar().range(de, de + tamanho - 1);
      if (error) throw erroDe(error);
      out.push(...data);
      if (data.length < tamanho) return normalizar(out);
    }
  }

  async function emLotes(lista, tamanho, fn) {
    const out = [];
    for (let i = 0; i < lista.length; i += tamanho) out.push(await fn(lista.slice(i, i + tamanho)));
    return out;
  }

  function validarDadosCliente(d, exigirNascimento = true) {
    const nome = (d.nome || '').trim().replace(/\s+/g, ' ');
    const telefone = normalizarTelefone(d.telefone);
    const nascimento = d.nascimento ? lerData(d.nascimento) : null;
    if (nome.length < 3 || nome.length > 120) throw erroDe({ message: 'NOME_INVALIDO' });
    if (!telefoneValido(telefone)) throw erroDe({ message: 'TELEFONE_INVALIDO' });
    if (exigirNascimento && (!nascimento || nascimento > hojeChave(FUSO_PADRAO) || nascimento < '1900-01-01')) throw erroDe({ message: 'NASCIMENTO_INVALIDO' });
    return {
      nome, telefone, nascimento,
      email: (d.email || '').trim().slice(0, 160), instagram: (d.instagram || '').trim().replace(/^@/, '').slice(0, 60),
      como_conheceu: (d.como_conheceu || '').slice(0, 60),
    };
  }

  function assinar(tabela, evento, fn) {
    let canal = null, ativo = true;
    (async () => {
      const { data } = await sb.auth.getSession();
      const id = data?.session?.user?.id;
      if (!id || !ativo) return;
      canal = sb.channel(`${tabela}-${id}-${Math.random().toString(36).slice(2, 8)}`)
        .on('postgres_changes', { event: evento, schema: 'public', table: tabela, filter: `profissional_id=eq.${id}` },
          (p) => { try { fn(normalizar(p.new && Object.keys(p.new).length ? p.new : p.old || {})); } catch (e) { console.error(e); } })
        .subscribe();
    })().catch((e) => console.warn('tempo real indisponível', e));
    return () => { ativo = false; if (canal) sb.removeChannel(canal); };
  }

  const api = {
    modo: 'supabase',

    // ======== lado da cliente (público) ========
    async perfilPublico(slug) {
      return (await rpc('pub_perfil', { p_slug: String(slug || '') })) || null;
    },

    async horariosLivres(slug, de, ate) {
      const r = await rpc('pub_horarios_livres', { p_slug: String(slug || ''), p_de: iso(de), p_ate: iso(ate) });
      return (r || []).map(({ id, inicio, fim }) => ({ id, inicio, fim }));
    },

    async cadastrarCliente(slug, dados, anamnese) {
      const p = {
        ...dados,
        consentimento: !!dados.consentimento,
        // a data vai sempre como AAAA-MM-DD (senão o banco poderia ler 12/03 como 3 de dezembro)
        nascimento: lerData(dados.nascimento) || (dados.nascimento ? 'invalida' : ''),
      };
      return rpc('pub_cadastrar', { p_slug: String(slug || ''), p_dados: p, p_anamnese: anamnese || {} });
    },

    async identificarCliente(slug, telefone, nascimento) {
      return rpc('pub_identificar', { p_slug: String(slug || ''), p_telefone: String(telefone || ''), p_nascimento: lerData(nascimento) });
    },

    async sessaoCliente(slug, token) {
      if (!token) return null;
      return (await rpc('pub_sessao', { p_slug: String(slug || ''), p_token: token })) || null;
    },

    async agendar(slug, token, { horario_id, servico, observacoes, mudanca_saude, preferencias }) {
      const mapa = { '22P02': 'HORARIO_INDISPONIVEL' };
      const args = {
        p_slug: String(slug || ''), p_token: token || '', p_horario_id: horario_id,
        p_servico: servico || '', p_observacoes: observacoes || '', p_mudanca_saude: mudanca_saude || '',
      };
      const modelo = modeloDe(preferencias);
      if (!Object.keys(modelo).length) return rpc('pub_agendar', args, mapa);
      try {
        return await rpc('pub_agendar', { ...args, p_preferencias: modelo }, mapa);
      } catch (e) {
        if (e.detalhe?.code !== 'PGRST202') throw e;
        // banco ainda sem o supabase/atualizacao.sql: o modelo das unhas vai junto no recado
        const recado = [`Modelo das unhas: ${modeloTexto(modelo)}`, args.p_observacoes].filter(Boolean).join('\n');
        return rpc('pub_agendar', { ...args, p_observacoes: recado.slice(0, 500) }, mapa);
      }
    },

    async cancelarPelaCliente(slug, token, agendamentoId) {
      return rpc('pub_cancelar', { p_slug: String(slug || ''), p_token: token || '', p_agendamento_id: agendamentoId }, { '22P02': 'NAO_ENCONTRADO' });
    },

    /** Pede à função do servidor para mandar a notificação push ao celular da manicure. */
    async enviarPush(notificacaoId) {
      if (!notificacaoId) return;
      try {
        await fetch(`${URL_BASE}/functions/v1/enviar-push`, {
          method: 'POST', keepalive: true,
          headers: { 'Content-Type': 'application/json', apikey: CHAVE, Authorization: `Bearer ${CHAVE}` },
          body: JSON.stringify({ notificacao_id: notificacaoId }),
        });
      } catch { /* sem push: a manicure vê a notificação ao abrir o app */ }
    },

    // ======== conta da manicure ========
    async sessao() {
      const { data, error } = await sb.auth.getSession();
      if (error) throw erroDe(error);
      return sessaoDe(data.session);
    },
    async entrar(email, senha) {
      const { data, error } = await sb.auth.signInWithPassword({ email: String(email || '').trim(), password: senha || '' });
      if (error) throw erroDe(error);
      return sessaoDe(data.session);
    },
    async criarConta(email, senha) {
      const { data, error } = await sb.auth.signUp({ email: String(email || '').trim(), password: senha || '', options: { emailRedirectTo: urlApp() } });
      if (error) throw erroDe(error);
      // Com confirmação de e-mail ligada, um e-mail já usado volta como usuário "sem identidades"
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw erroDe({ message: 'User already registered' });
      return { precisaConfirmar: !data.session };
    },
    async sair() {
      const { error } = await sb.auth.signOut();
      if (error) throw erroDe(error);
    },
    async recuperarSenha(email) {
      const { error } = await sb.auth.resetPasswordForEmail(String(email || '').trim(), { redirectTo: urlApp() });
      if (error) throw erroDe(error);
    },
    async definirNovaSenha(senha) {
      const { error } = await sb.auth.updateUser({ password: senha || '' });
      if (error) throw erroDe(error);
    },
    /** cb(evento, sessao). Eventos: INITIAL_SESSION, SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, USER_UPDATED, PASSWORD_RECOVERY */
    aoMudarAuth(cb) {
      ouvintesAuth.add(cb);
      if (recuperacaoPendente !== null) {
        const s = recuperacaoPendente;
        recuperacaoPendente = null;
        setTimeout(() => cb('PASSWORD_RECOVERY', s), 0);
      }
      return () => ouvintesAuth.delete(cb);
    },

    async meuPerfil() {
      const id = await uid();
      const { data, error } = await sb.from('profissionais').select('*').eq('id', id).maybeSingle();
      if (error) throw erroDe(error);
      if (!data) return null;
      const { data: s } = await sb.auth.getSession();
      return normalizar({ ...data, email: s?.session?.user?.email || '' });
    },
    async salvarPerfil(dados) {
      const id = await uid();
      const linha = {};
      for (const k of PERFIL_CAMPOS) if (k in dados) linha[k] = dados[k];
      if ('whatsapp' in dados) linha.whatsapp = normalizarTelefone(dados.whatsapp);
      if ('slug' in linha) linha.slug = String(linha.slug || '').trim().toLowerCase();
      const { data: existe, error: e1 } = await sb.from('profissionais').select('id').eq('id', id).maybeSingle();
      if (e1) throw erroDe(e1);
      const { error } = existe
        ? await sb.from('profissionais').update(linha).eq('id', id)
        : await sb.from('profissionais').insert({ id, ...linha });
      if (error) {
        const naoSlug = error.code === '23514' && /slug/.test(error.message || '') ? 'SLUG_INVALIDO' : 'DADOS_INVALIDOS';
        throw erroDe(error, { '23505': 'SLUG_EM_USO', '23514': naoSlug, '23502': 'DADOS_INVALIDOS' });
      }
      return api.meuPerfil();
    },
    async slugDisponivel(slug) {
      return !!(await rpc('slug_disponivel', { p_slug: String(slug || '').trim().toLowerCase() }));
    },

    // ======== agenda ========
    async horarios(de, ate) {
      return tudo(() => sb.from('horarios').select('*').gte('inicio', iso(de)).lt('inicio', iso(ate)).order('inicio'));
    },
    async criarHorarios(lista) {
      const itens = (lista || []).map(({ inicio, fim }) => ({ inicio: iso(inicio), fim: iso(fim) }));
      const contagens = await emLotes(itens, 500, (lote) => rpc('criar_horarios', { p_lista: lote }));
      return contagens.reduce((a, b) => a + (b || 0), 0);
    },
    async removerHorarios(ids) {
      if (!ids?.length) return 0;
      const ocupados = new Set();
      await emLotes(ids, 100, async (lote) => {
        const { data, error } = await sb.from('agendamentos').select('horario_id').in('horario_id', lote).neq('status', 'cancelado');
        if (error) throw erroDe(error);
        data.forEach((a) => ocupados.add(a.horario_id));
      });
      const livres = ids.filter((id) => !ocupados.has(id));
      let n = 0;
      await emLotes(livres, 100, async (lote) => {
        const { data, error } = await sb.from('horarios').delete().in('id', lote).select('id');
        if (error) throw erroDe(error);
        n += data.length;
      });
      return n;
    },

    async agendamentos(de, ate) {
      return tudo(() => sb.from('agendamentos').select(SEL_AG).gte('inicio', iso(de)).lt('inicio', iso(ate)).order('inicio'));
    },
    async agendamento(id) {
      const { data, error } = await sb.from('agendamentos').select(SEL_AG).eq('id', id).maybeSingle();
      if (error) { if (error.code === '22P02') return null; throw erroDe(error); }
      return data ? normalizar(data) : null;
    },
    async criarAgendamento({ cliente_id, horario_id, inicio, fim, servico, observacoes }) {
      let h = null, criado = null;
      if (horario_id) {
        const { data, error } = await sb.from('horarios').select('id, inicio, fim').eq('id', horario_id).maybeSingle();
        if (error && error.code !== '22P02') throw erroDe(error);
        h = data || null;
      }
      if (!h) {
        // horário avulso: cria o horário na hora
        if (!inicio || !fim) throw erroDe({ message: 'HORARIO_INDISPONIVEL' });
        const { data, error } = await sb.from('horarios').insert({ inicio: iso(inicio), fim: iso(fim) }).select('id, inicio, fim').single();
        if (error) {
          if (error.code !== '23505') throw erroDe(error, { '23514': 'HORARIO_INDISPONIVEL' });
          const { data: ex } = await sb.from('horarios').select('id, inicio, fim').eq('inicio', iso(inicio)).maybeSingle();
          if (!ex) throw erroDe({ message: 'HORARIO_INDISPONIVEL' });
          h = ex;
        } else { h = data; criado = data.id; }
      }
      const { data, error } = await sb.from('agendamentos').insert({
        cliente_id, horario_id: h.id, inicio: h.inicio, fim: h.fim,
        servico: servico || '', observacoes: observacoes || '', status: 'confirmado', origem: 'app',
      }).select(SEL_AG).single();
      if (error) {
        if (criado) await sb.from('horarios').delete().eq('id', criado);
        throw erroDe(error, { '23505': 'HORARIO_INDISPONIVEL', '42501': 'CLIENTE_NAO_ENCONTRADA', '23503': 'CLIENTE_NAO_ENCONTRADA', '22P02': 'CLIENTE_NAO_ENCONTRADA' });
      }
      return normalizar(data);
    },
    async atualizarAgendamento(id, campos) {
      const c = {};
      for (const k of ['status', 'servico', 'observacoes', 'cancelado_por', 'preferencias', 'avaliacao']) if (k in campos) c[k] = campos[k];
      if (c.status === 'cancelado' && !c.cancelado_por) c.cancelado_por = 'profissional';
      if (c.status && c.status !== 'cancelado') c.cancelado_por = null;
      const { data, error } = await sb.from('agendamentos').update(c).eq('id', id).select(SEL_AG).maybeSingle();
      if (error) throw erroDe(error, { '23505': 'HORARIO_INDISPONIVEL', '22P02': 'NAO_ENCONTRADO' });
      if (!data) throw erroDe({ message: 'NAO_ENCONTRADO' });
      return normalizar(data);
    },

    // ======== clientes e fichas ========
    async clientes() {
      const lista = await tudo(() => sb.from('clientes').select('*').order('nome').order('id'));
      return lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    },
    async cliente(id) {
      const { data, error } = await sb.from('clientes').select('*').eq('id', id).maybeSingle();
      if (error) { if (error.code === '22P02') return null; throw erroDe(error); }
      return data ? normalizar(data) : null;
    },
    async salvarCliente(dados) {
      const linha = validarDadosCliente(dados, false);
      if ('anamnese' in dados) linha.anamnese = dados.anamnese || {};
      if ('observacoes' in dados) linha.observacoes = dados.observacoes || '';
      const resp = dados.id
        ? await sb.from('clientes').update(linha).eq('id', dados.id).select('id').maybeSingle()
        : await sb.from('clientes').insert({ ...linha, origem: 'app' }).select('id').single();
      if (resp.error) throw erroDe(resp.error, { '23505': 'TELEFONE_DUPLICADO', '22P02': 'CLIENTE_NAO_ENCONTRADA' });
      if (!resp.data) throw erroDe({ message: 'CLIENTE_NAO_ENCONTRADA' });
      return api.cliente(resp.data.id);
    },
    async salvarObservacoes(id, observacoes) {
      const { data, error } = await sb.from('clientes').update({ observacoes: observacoes || '' }).eq('id', id).select('id').maybeSingle();
      if (error) throw erroDe(error, { '22P02': 'NAO_ENCONTRADO' });
      if (!data) throw erroDe({ message: 'NAO_ENCONTRADO' });
      return true;
    },
    async excluirCliente(id) {
      const { error } = await sb.from('clientes').delete().eq('id', id);
      if (error) throw erroDe(error);
      return true;
    },
    async agendamentosDaCliente(id) {
      return tudo(() => sb.from('agendamentos').select('*').eq('cliente_id', id).order('inicio', { ascending: false }));
    },

    // ======== notificações ========
    async notificacoes(limite = 60) {
      const { data, error } = await sb.from('notificacoes').select('*').order('criado_em', { ascending: false }).limit(limite);
      if (error) throw erroDe(error);
      return normalizar(data);
    },
    async marcarLidas(ids) {
      let q = sb.from('notificacoes').update({ lida: true });
      q = ids ? q.in('id', ids) : q.eq('lida', false);
      const { error } = await q;
      if (error) throw erroDe(error);
      return true;
    },
    aoNotificar(fn) { return assinar('notificacoes', 'INSERT', fn); },
    aoMudarAgenda(fn) { return assinar('agendamentos', '*', () => fn({})); },

    async salvarPush(sub) {
      const j = typeof sub?.toJSON === 'function' ? sub.toJSON() : sub || {};
      await rpc('salvar_push', {
        p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh || '', p_auth: j.keys?.auth || '',
        p_dispositivo: (navigator.userAgent || '').slice(0, 120),
      });
    },
    async removerPush(endpoint) {
      const { error } = await sb.from('push_inscricoes').delete().eq('endpoint', endpoint);
      if (error) throw erroDe(error);
    },

    async resetarDemo() { throw erroDe({ message: 'SO_NA_DEMONSTRACAO' }); },
  };
  return api;
}
