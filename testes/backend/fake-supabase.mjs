/*
 * Imitação do cliente supabase-js (window.supabase) para testar js/api-supabase.js
 * contra o Postgres local de verdade (com RLS). Cada chamada vira SQL seguindo as
 * regras do PostgREST para o pedaço que o app usa: select com recurso embutido
 * "cliente:clientes(...)", filtros eq/neq/gte/lt/in, order, range/limit, insert,
 * update, delete, single/maybeSingle e rpc com argumentos nomeados.
 * NÃO é o PostgREST real: serve para checar nomes de colunas, parâmetros de RPC,
 * RLS e códigos de erro.
 */
import { createRequire } from 'node:module';
const pg = createRequire(import.meta.url)('pg'); // aceita NODE_PATH

const IDENT = /^[a-z_][a-z0-9_]*$/;
const ident = (s) => { if (!IDENT.test(s)) throw new Error('identificador inválido: ' + s); return s; };

export function criarFake({ conexao, admin, autoConfirmar = true }) {
  const pool = new pg.Pool({ ...conexao, max: 4 });
  const adm = new pg.Pool({ ...admin, max: 1 });
  let sessao = null;
  const ouvintes = new Set();
  const usuarios = new Map(); // email -> {id, senha, confirmado}
  const notificar = (evento) => setTimeout(() => ouvintes.forEach((cb) => cb(evento, sessao)), 0);

  async function rodar(fn) {
    const c = await pool.connect();
    try {
      await c.query('begin');
      const role = sessao ? 'authenticated' : 'anon';
      await c.query(`set local role ${role}`);
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(sessao ? { sub: sessao.user.id, role } : { role })]);
      const r = await fn(c);
      await c.query('commit');
      return r;
    } catch (e) {
      await c.query('rollback').catch(() => {});
      throw e;
    } finally { c.release(); }
  }
  const erroPg = (e) => ({ data: null, error: { message: e.message, code: e.code || '', details: e.detail || null, hint: e.hint || null } });

  function colunasSelect(sel) {
    // "*, cliente:clientes(id,nome)" → { cols: ['t.*'], embeds: [{alias, tabela, cols}] }
    const partes = [];
    let nivel = 0, atual = '';
    for (const ch of sel) {
      if (ch === '(') nivel++;
      if (ch === ')') nivel--;
      if (ch === ',' && nivel === 0) { partes.push(atual.trim()); atual = ''; } else atual += ch;
    }
    if (atual.trim()) partes.push(atual.trim());
    const cols = [], embeds = [];
    for (const p of partes) {
      const m = p.match(/^([a-z_]+):([a-z_]+)\(([^)]*)\)$/);
      if (m) embeds.push({ alias: m[1], tabela: m[2], cols: m[3].split(',').map((c) => ident(c.trim())) });
      else cols.push(p === '*' ? 't.*' : 't.' + ident(p));
    }
    return { cols, embeds };
  }

  class Consulta {
    constructor(tabela) { Object.assign(this, { tabela: ident(tabela), op: 'select', sel: '*', filtros: [], ordens: [], lim: null, off: 0, valores: null, modo: null, retornar: false }); }
    select(s = '*') { if (this.op !== 'select') this.retornar = true; this.sel = s; return this; }
    insert(v) { this.op = 'insert'; this.valores = v; return this; }
    update(v) { this.op = 'update'; this.valores = v; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(c, v) { this.filtros.push(['=', c, v]); return this; }
    neq(c, v) { this.filtros.push(['<>', c, v]); return this; }
    gte(c, v) { this.filtros.push(['>=', c, v]); return this; }
    lt(c, v) { this.filtros.push(['<', c, v]); return this; }
    in(c, v) { this.filtros.push(['in', c, v]); return this; }
    order(c, o = {}) { this.ordens.push(`t.${ident(c)} ${o.ascending === false ? 'desc' : 'asc'}`); return this; }
    range(a, b) { this.off = a; this.lim = b - a + 1; return this; }
    limit(n) { this.lim = n; return this; }
    single() { this.modo = 'single'; return this; }
    maybeSingle() { this.modo = 'maybe'; return this; }

    onde(params) {
      if (!this.filtros.length) return '';
      return ' where ' + this.filtros.map(([op, c, v]) => {
        params.push(v);
        return op === 'in' ? `t.${ident(c)} = any($${params.length})` : `t.${ident(c)} ${op} $${params.length}`;
      }).join(' and ');
    }

    async buscar(c, idsFixos) {
      const { cols, embeds } = colunasSelect(this.sel);
      const params = [];
      const extras = embeds.map((e) => {
        const fk = e.alias + '_id'; // cliente → cliente_id
        return `(select to_jsonb(x) from (select ${e.cols.map((k) => 'e.' + k).join(', ')} from public.${ident(e.tabela)} e where e.id = t.${ident(fk)}) x) as ${ident(e.alias)}`;
      });
      let sql = `select ${[...cols, ...extras].join(', ')} from public.${this.tabela} t`;
      if (idsFixos) { params.push(idsFixos); sql += ` where t.id = any($1)`; } else sql += this.onde(params);
      if (this.ordens.length) sql += ' order by ' + this.ordens.join(', ');
      if (this.lim != null) sql += ` limit ${+this.lim} offset ${+this.off}`;
      const r = await c.query(`select coalesce(jsonb_agg(z), '[]'::jsonb) as linhas from (${sql}) z`, params);
      return r.rows[0].linhas;
    }

    async executar() {
      try {
        const linhas = await rodar(async (c) => {
          if (this.op === 'select') return this.buscar(c);
          const params = [];
          let sql;
          if (this.op === 'insert') {
            const lista = Array.isArray(this.valores) ? this.valores : [this.valores];
            const ks = Object.keys(lista[0]).map(ident);
            params.push(JSON.stringify(lista));
            sql = `insert into public.${this.tabela} (${ks.join(', ')}) select ${ks.join(', ')} from jsonb_populate_recordset(null::public.${this.tabela}, $1::jsonb) returning id`;
          } else if (this.op === 'update') {
            const ks = Object.keys(this.valores).map(ident);
            params.push(JSON.stringify(this.valores));
            sql = `update public.${this.tabela} t set ${ks.map((k) => `${k} = r.${k}`).join(', ')} from jsonb_populate_record(null::public.${this.tabela}, $1::jsonb) r${this.onde(params)} returning t.id`;
          } else {
            sql = `delete from public.${this.tabela} t${this.onde(params)} returning to_jsonb(t) as linha`;
          }
          const r = await c.query(sql, params);
          if (!this.retornar) return null;
          if (this.op === 'delete') return r.rows.map((x) => x.linha);
          return this.buscar(c, r.rows.map((x) => x.id));
        });
        return this.formatar(linhas);
      } catch (e) { return erroPg(e); }
    }

    formatar(linhas) {
      if (linhas == null) return { data: null, error: null };
      if (this.modo === 'single') {
        if (linhas.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } };
        return { data: linhas[0], error: null };
      }
      if (this.modo === 'maybe') {
        if (linhas.length > 1) return { data: null, error: { code: 'PGRST116', message: 'multiple rows' } };
        return { data: linhas[0] || null, error: null };
      }
      return { data: linhas, error: null };
    }

    then(ok, falha) { return this.executar().then(ok, falha); }
  }

  async function rpc(nome, args = {}) {
    try {
      const data = await rodar(async (c) => {
        const info = await c.query("select p.proretset, p.prorettype = 'void'::regtype as vazio from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1", [ident(nome)]);
        if (!info.rows.length) throw Object.assign(new Error(`Could not find the function public.${nome}`), { code: 'PGRST202' });
        const ks = Object.keys(args).map(ident);
        const params = ks.map((k) => {
          const v = args[k];
          return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
        });
        const chamada = `public.${nome}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')})`;
        const sql = info.rows[0].proretset
          ? `select coalesce(jsonb_agg(r), '[]'::jsonb) as v from ${chamada} r`
          : info.rows[0].vazio ? `select ${chamada}, null::jsonb as v` : `select to_jsonb(${chamada}) as v`;
        return (await c.query(sql, params)).rows[0].v;
      });
      return { data, error: null };
    } catch (e) { return erroPg(e); }
  }

  async function novaSessao(email, id) {
    sessao = { access_token: 'fake-' + id, user: { id, email, identities: [{ id }] } };
    return sessao;
  }

  const auth = {
    async getSession() { return { data: { session: sessao }, error: null }; },
    async signInWithPassword({ email, password }) {
      const u = usuarios.get(email);
      if (!u || u.senha !== password) return { data: { session: null, user: null }, error: { message: 'Invalid login credentials', code: 'invalid_credentials' } };
      if (!u.confirmado) return { data: { session: null, user: null }, error: { message: 'Email not confirmed', code: 'email_not_confirmed' } };
      await novaSessao(email, u.id);
      notificar('SIGNED_IN');
      return { data: { session: sessao, user: sessao.user }, error: null };
    },
    async signUp({ email, password }) {
      if (password.length < 6) return { data: {}, error: { message: 'Password should be at least 6 characters.', code: 'weak_password' } };
      if (usuarios.has(email)) {
        if (!autoConfirmar) return { data: { user: { id: crypto.randomUUID(), email, identities: [] }, session: null }, error: null };
        return { data: {}, error: { message: 'User already registered', code: 'user_already_exists' } };
      }
      const id = crypto.randomUUID();
      await adm.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
      usuarios.set(email, { id, senha: password, confirmado: autoConfirmar });
      if (!autoConfirmar) return { data: { user: { id, email, identities: [{ id }] }, session: null }, error: null };
      await novaSessao(email, id);
      notificar('SIGNED_IN');
      return { data: { user: sessao.user, session: sessao }, error: null };
    },
    async signOut() { sessao = null; notificar('SIGNED_OUT'); return { error: null }; },
    async resetPasswordForEmail() { return { data: {}, error: null }; },
    async updateUser({ password }) {
      if (!sessao) return { data: {}, error: { message: 'Auth session missing!' } };
      usuarios.get(sessao.user.email).senha = password;
      notificar('USER_UPDATED');
      return { data: { user: sessao.user }, error: null };
    },
    onAuthStateChange(cb) { ouvintes.add(cb); return { data: { subscription: { unsubscribe: () => ouvintes.delete(cb) } } }; },
  };

  const canais = [];
  const cliente = {
    auth,
    from: (t) => new Consulta(t),
    rpc,
    channel(nome) {
      const ch = { nome, ons: [], on(tipo, filtro, cb) { this.ons.push({ tipo, filtro, cb }); return this; }, subscribe() { canais.push(this); return this; } };
      return ch;
    },
    removeChannel(ch) { const i = canais.indexOf(ch); if (i >= 0) canais.splice(i, 1); },
  };

  return {
    lib: { createClient: () => cliente },
    canais,
    simularRecuperacao() { notificar('PASSWORD_RECOVERY'); },
    async fechar() { await pool.end(); await adm.end(); },
  };
}
