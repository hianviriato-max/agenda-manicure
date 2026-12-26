/*
 * Testes do banco (supabase/schema.sql) num PostgreSQL local que imita o Supabase.
 *
 * Pré-requisitos: Postgres com as roles do Supabase (ver testes/backend/emular-supabase.sql),
 * schema.sql já aplicado, e o pacote "pg" instalado.
 *   PGPORT=54329 NODE_PATH=<pasta com node_modules> node testes/backend/schema.test.cjs
 */
const { Client } = require('pg');

const cfg = { host: process.env.PGHOST || '127.0.0.1', port: +(process.env.PGPORT || 54329), user: 'postgres', database: process.env.PGDATABASE || 'postgres' };
let passou = 0, falhou = 0;
const ok = (cond, nome, extra) => {
  if (cond) { passou++; console.log('  ✔', nome); }
  else { falhou++; console.log('  ✘', nome, extra !== undefined ? JSON.stringify(extra) : ''); }
};

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

async function main() {
  const db = new Client(cfg);
  await db.connect();

  /** Roda fn numa transação como a role indicada (anon | authenticated | null=postgres). */
  async function como(role, sub, fn, { manter = true } = {}) {
    await db.query('begin');
    try {
      if (role) await db.query(`set local role ${role}`);
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(sub ? { sub, role } : { role: role || 'postgres' })]);
      const r = await fn((sql, params) => db.query(sql, params));
      await db.query(manter ? 'commit' : 'rollback');
      return r;
    } catch (e) {
      await db.query('rollback');
      throw e;
    }
  }
  const anon = (fn) => como('anon', null, fn);
  const manicure = (id, fn) => como('authenticated', id, fn);
  const admin = (fn) => como(null, null, fn);

  /** Espera que fn lance erro cuja mensagem/código bata. */
  async function erro(fn, esperado, nome) {
    try {
      await fn();
      ok(false, nome, 'não deu erro');
    } catch (e) {
      const bate = e.message === esperado || e.code === esperado || e.message.includes(esperado);
      ok(bate, nome, bate ? undefined : { message: e.message, code: e.code });
    }
  }
  const rpc = async (q, nome, args) => {
    const ph = args.map((_, i) => `$${i + 1}`).join(', ');
    return (await q(`select public.${nome}(${ph}) as r`, args)).rows[0].r;
  };

  // ---------- preparação ----------
  await admin(async (q) => {
    await q('truncate public.profissionais cascade');
    await q('delete from auth.users');
    await q("insert into auth.users (id, email) values ($1, 'a@teste.com'), ($2, 'b@teste.com')", [A, B]);
  });

  console.log('\n# Perfis e RLS');
  await manicure(A, (q) => q("insert into public.profissionais (nome, slug, whatsapp) values ('Studio A', 'studio-a', '11955550100')"));
  ok(true, 'manicure A cria o próprio perfil (id padrão = auth.uid())');
  await manicure(B, (q) => q("insert into public.profissionais (id, nome, slug, fuso, confirmacao_automatica) values ($1, 'Studio B', 'studio-b', 'America/Manaus', false)", [B]));
  await erro(() => manicure(A, (q) => q("insert into public.profissionais (id, nome, slug) values ($1, 'Falsa', 'falsa')", [B])), '42501', 'A não cria perfil com id de outra pessoa');
  await erro(() => manicure(A, (q) => q("insert into public.profissionais (nome, slug) values ('Outra', 'Slug Inválido')")), '23514', 'slug inválido é recusado');

  // dados base: horários e clientes de A e B
  const h = {};
  await manicure(A, async (q) => {
    const ins = async (nome, expr) => { h[nome] = (await q(`insert into public.horarios (inicio, fim) values (${expr}, ${expr} + interval '3 hours') returning id, inicio, fim`)).rows[0]; };
    await ins('a1h', "now() + interval '1 hour'");       // dentro da antecedência de 2h
    await ins('a5h', "now() + interval '5 hours'");      // livre, mas < 24h (prazo de cancelamento)
    await ins('a2d', "date_trunc('hour', now()) + interval '2 days'");
    await ins('a3d', "date_trunc('hour', now()) + interval '3 days'");
    await ins('a4d', "date_trunc('hour', now()) + interval '4 days'");
    await ins('a5d', "date_trunc('hour', now()) + interval '5 days'");
    await ins('a6d', "date_trunc('hour', now()) + interval '6 days'");
    await ins('aPassado', "now() - interval '2 days'");
    await ins('aFixo', "timestamptz '2030-12-21 17:00:00+00'");
  });
  await manicure(B, async (q) => {
    h.b1 = (await q("insert into public.horarios (inicio, fim) values (timestamptz '2030-12-21 17:00:00+00', timestamptz '2030-12-21 20:00:00+00') returning id")).rows[0];
    h.b2 = (await q("insert into public.horarios (inicio, fim) values (now() + interval '3 days', now() + interval '3 days 3 hours') returning id")).rows[0];
  });
  const cliB = await manicure(B, async (q) => (await q("insert into public.clientes (nome, telefone) values ('Cliente da B', '11955559999') returning id")).rows[0].id);

  const visto = await manicure(A, async (q) => ({
    prof: (await q('select id from public.profissionais')).rows.map((r) => r.id),
    hor: (await q('select count(*)::int n from public.horarios where profissional_id = $1', [B])).rows[0].n,
    cli: (await q('select count(*)::int n from public.clientes')).rows[0].n,
  }));
  ok(visto.prof.length === 1 && visto.prof[0] === A, 'A só enxerga o próprio perfil', visto.prof);
  ok(visto.hor === 0, 'A não enxerga horários da B');
  ok(visto.cli === 0, 'A não enxerga clientes da B');
  const upd = await manicure(A, async (q) => (await q("update public.profissionais set nome = 'Hackeado' where id = $1", [B])).rowCount);
  ok(upd === 0, 'A não altera perfil da B');
  const del = await manicure(A, async (q) => (await q('delete from public.horarios where profissional_id = $1', [B])).rowCount);
  ok(del === 0, 'A não apaga horários da B');
  await erro(() => manicure(A, (q) => q("insert into public.clientes (profissional_id, nome, telefone) values ($1, 'Intrusa', '11911112222')", [B])), '42501', 'A não cria cliente na conta da B');

  for (const t of ['profissionais', 'clientes', 'cliente_acessos', 'horarios', 'agendamentos', 'notificacoes', 'push_inscricoes']) {
    await erro(() => anon((q) => q(`select * from public.${t} limit 1`)), '42501', `anon não lê ${t}`);
  }
  await erro(() => manicure(A, (q) => q('select * from public.cliente_acessos limit 1')), '42501', 'manicure não lê cliente_acessos (tokens)');
  await erro(() => anon((q) => q("select privado.hash('x')")), '42501', 'anon não chama funções internas (privado)');
  await erro(() => manicure(A, (q) => q("select privado.novo_token()")), '42501', 'manicure não chama funções internas (privado)');
  await erro(() => anon((q) => q("select public.criar_horarios('[]'::jsonb)")), '42501', 'anon não chama criar_horarios');
  await erro(() => anon((q) => q("select public.slug_disponivel('x')")), '42501', 'anon não chama slug_disponivel');
  await erro(() => anon((q) => q("select public.salvar_push('https://x', 'p', 'a')")), '42501', 'anon não chama salvar_push');

  console.log('\n# slug_disponivel');
  await manicure(A, async (q) => {
    ok(await rpc(q, 'slug_disponivel', ['studio-a']) === true, 'o próprio link conta como disponível');
    ok(await rpc(q, 'slug_disponivel', ['studio-b']) === false, 'link de outra manicure está indisponível');
    ok(await rpc(q, 'slug_disponivel', ['ab']) === false, 'link curto demais é recusado');
    ok(await rpc(q, 'slug_disponivel', ['Com Espaço']) === false, 'link com espaço é recusado');
    ok(await rpc(q, 'slug_disponivel', ['novo-link']) === true, 'link livre está disponível');
  });

  console.log('\n# pub_perfil');
  await anon(async (q) => {
    const p = await rpc(q, 'pub_perfil', ['studio-a']);
    ok(p && p.nome === 'Studio A' && p.whatsapp === '11955550100' && p.duracao_padrao === 180 && Array.isArray(p.servicos), 'devolve dados públicos', p);
    ok(!('id' in p) && !('antecedencia_min_horas' in p), 'não expõe id interno');
    ok(p.aparencia && typeof p.aparencia === 'object' && !('apelido' in p), 'devolve a aparência do site e não expõe o apelido', p);
    ok((await rpc(q, 'pub_perfil', ['  STUDIO-A '])) !== null, 'ignora maiúsculas e espaços no link');
    ok((await rpc(q, 'pub_perfil', ['nao-existe'])) === null, 'link inexistente → null');
  });

  console.log('\n# pub_cadastrar');
  const dados = (extra = {}) => ({ nome: 'Maria  da Silva', telefone: '+55 (11) 95555-0101', nascimento: '1990-05-10', consentimento: true, email: ' maria@x.com ', instagram: '@maria', como_conheceu: 'Instagram', ...extra });
  const anam = { diabetes: 'Sim', diabetes_det: 'Tipo 2' };
  await erro(() => anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ consentimento: false }), anam])), 'CONSENTIMENTO_OBRIGATORIO', 'sem consentimento → CONSENTIMENTO_OBRIGATORIO');
  await erro(() => anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ nome: 'Ma' }), anam])), 'NOME_INVALIDO', 'nome curto → NOME_INVALIDO');
  await erro(() => anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ telefone: '1234' }), anam])), 'TELEFONE_INVALIDO', 'telefone curto → TELEFONE_INVALIDO');
  await erro(() => anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ nascimento: '2001-02-30' }), anam])), 'NASCIMENTO_INVALIDO', 'data inexistente → NASCIMENTO_INVALIDO');
  await erro(() => anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ nascimento: '2999-01-01' }), anam])), 'NASCIMENTO_INVALIDO', 'data futura → NASCIMENTO_INVALIDO');
  await erro(() => anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados(), '[]'])), 'DADOS_INVALIDOS', 'anamnese que não é objeto → DADOS_INVALIDOS');
  await erro(() => anon((q) => rpc(q, 'pub_cadastrar', ['nao-existe', dados(), anam])), 'PROFISSIONAL_NAO_ENCONTRADA', 'link inexistente → PROFISSIONAL_NAO_ENCONTRADA');
  const cad = await anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados(), anam]));
  ok(/^[0-9a-f]{64}$/.test(cad.token) && cad.nome === 'Maria da Silva', 'cadastro devolve token e nome (espaços normalizados)', cad);
  const maria = await manicure(A, async (q) => (await q("select * from public.clientes where telefone = '11955550101'")).rows[0]);
  ok(maria && maria.origem === 'site' && maria.consentimento_em && maria.anamnese.diabetes === 'Sim' && maria.instagram === 'maria' && maria.email === 'maria@x.com', 'cliente salva com telefone normalizado, ficha e consentimento', maria);
  const hashGuardado = await admin(async (q) => (await q('select token_hash from public.cliente_acessos where cliente_id = $1', [maria.id])).rows[0].token_hash);
  ok(hashGuardado && hashGuardado !== cad.token && hashGuardado.length === 64, 'só o hash do token fica guardado');
  await erro(() => anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ telefone: '11955550101' }), anam])), 'JA_CADASTRADA', 'mesmo telefone de novo → JA_CADASTRADA');
  // mesma pessoa em outra manicure pode se cadastrar
  const cadB = await anon((q) => rpc(q, 'pub_cadastrar', ['studio-b', dados(), {}]));
  ok(!!cadB.token, 'mesmo telefone pode se cadastrar com outra manicure');

  // cliente criada manualmente pela manicure (sem consentimento) completa o cadastro pelo site
  const manualId = await manicure(A, async (q) => (await q("insert into public.clientes (nome, telefone) values ('Ana Manual', '11955550202') returning id")).rows[0].id);
  await erro(() => anon((q) => rpc(q, 'pub_identificar', ['studio-a', '11955550202', '1991-01-01']).then((r) => { if (r.erro) throw new Error(r.erro); })), 'CADASTRO_INCOMPLETO', 'cliente manual sem ficha → CADASTRO_INCOMPLETO');
  const comp = await anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ nome: 'Ana Paula Manual', telefone: '(11) 95555-0202', nascimento: '1991-01-01' }), { alergia: 'Não' }]));
  const manual = await manicure(A, async (q) => (await q('select * from public.clientes where id = $1', [manualId])).rows[0]);
  ok(comp.token && manual.nome === 'Ana Paula Manual' && manual.consentimento_em && manual.origem === 'app' && manual.anamnese.alergia === 'Não', 'cadastro manual é completado pelo site (mesmo registro)', manual);

  console.log('\n# pub_identificar e pub_sessao');
  const idOk = await anon((q) => rpc(q, 'pub_identificar', ['studio-a', '(11) 95555-0101', '1990-05-10']));
  ok(idOk.token && idOk.nome === 'Maria da Silva' && idOk.token !== cad.token, 'identificação certa devolve token novo', idOk);
  ok((await anon((q) => rpc(q, 'pub_sessao', ['studio-a', cad.token]))) === null, 'token antigo deixa de valer (troca de aparelho)');
  const sess = await anon((q) => rpc(q, 'pub_sessao', ['studio-a', idOk.token]));
  ok(sess && sess.nome === 'Maria da Silva' && Array.isArray(sess.agendamentos), 'pub_sessao com token válido', sess);
  ok((await anon((q) => rpc(q, 'pub_sessao', ['studio-b', idOk.token]))) === null, 'token não vale em outra manicure');
  ok((await anon((q) => rpc(q, 'pub_sessao', ['studio-a', 'curto']))) === null, 'token curto → null');
  ok((await anon((q) => rpc(q, 'pub_sessao', ['studio-a', null]))) === null, 'token nulo → null');
  const naoAchou = await anon((q) => rpc(q, 'pub_identificar', ['studio-a', '11900000000', '1990-05-10']));
  ok(naoAchou.erro === 'NAO_ENCONTRADA', 'telefone sem cadastro → NAO_ENCONTRADA', naoAchou);
  const semProf = await anon((q) => rpc(q, 'pub_identificar', ['nao-existe', '11955550101', '1990-05-10']));
  ok(semProf.erro === 'PROFISSIONAL_NAO_ENCONTRADA', 'link inexistente → PROFISSIONAL_NAO_ENCONTRADA');
  const tokenMaria = idOk.token;
  // 5 erros seguidos bloqueiam por 1 hora — e o bloqueio fica salvo (a função não lança exceção)
  const respostas = [];
  for (let i = 0; i < 5; i++) respostas.push((await anon((q) => rpc(q, 'pub_identificar', ['studio-a', '11955550101', '1990-01-01']))).erro);
  ok(respostas.every((r) => r === 'DADOS_NAO_CONFEREM'), '5 tentativas erradas → DADOS_NAO_CONFEREM', respostas);
  const acesso = await admin(async (q) => (await q('select falhas, bloqueada_ate from public.cliente_acessos where cliente_id = $1', [maria.id])).rows[0]);
  ok(acesso.bloqueada_ate && new Date(acesso.bloqueada_ate) > new Date(Date.now() + 50 * 60e3) && acesso.falhas === 0, 'bloqueio de 1h gravado no banco', acesso);
  const bloq = await anon((q) => rpc(q, 'pub_identificar', ['studio-a', '11955550101', '1990-05-10']));
  ok(bloq.erro === 'BLOQUEADA', 'mesmo com a data certa, fica BLOQUEADA', bloq);
  ok((await anon((q) => rpc(q, 'pub_sessao', ['studio-a', tokenMaria]))) !== null, 'bloqueio não derruba a sessão já aberta no celular dela');
  await admin((q) => q('update public.cliente_acessos set bloqueada_ate = null where cliente_id = $1', [maria.id]));
  const duas = [];
  for (let i = 0; i < 2; i++) duas.push((await anon((q) => rpc(q, 'pub_identificar', ['studio-a', '11955550101', '1990-01-01']))).erro);
  const falhas2 = await admin(async (q) => (await q('select falhas from public.cliente_acessos where cliente_id = $1', [maria.id])).rows[0].falhas);
  ok(falhas2 === 2, 'contador de falhas persiste entre chamadas', falhas2);
  const relogin = await anon((q) => rpc(q, 'pub_identificar', ['studio-a', '11955550101', '1990-05-10']));
  const falhas3 = await admin(async (q) => (await q('select falhas from public.cliente_acessos where cliente_id = $1', [maria.id])).rows[0].falhas);
  ok(relogin.token && falhas3 === 0, 'acerto zera o contador');
  const tk = relogin.token;

  console.log('\n# pub_horarios_livres');
  const livres = async (slug = 'studio-a') => (await anon((q) => q("select * from public.pub_horarios_livres($1, now() - interval '10 days', now() + interval '3650 days')", [slug]))).rows.map((r) => r.id);
  let L = await livres();
  ok(!L.includes(h.a1h.id), 'horário dentro da antecedência mínima (2h) não aparece');
  ok(!L.includes(h.aPassado.id), 'horário passado não aparece');
  ok(L.includes(h.a5h.id) && L.includes(h.a2d.id) && L.includes(h.aFixo.id), 'horários futuros aparecem');
  ok(!L.includes(h.b1.id), 'não mistura horários de outra manicure');

  console.log('\n# pub_agendar');
  const ag1 = await anon((q) => rpc(q, 'pub_agendar', ['studio-a', tk, h.aFixo.id, 'Pé e mão', 'Quero vermelho', '']));
  ok(ag1.status === 'confirmado' && ag1.notificacao_id && ag1.servico === 'Pé e mão', 'reserva confirmada automaticamente, com notificação', ag1);
  const n1 = await manicure(A, async (q) => (await q('select * from public.notificacoes where id = $1', [ag1.notificacao_id])).rows[0]);
  ok(n1 && n1.titulo === 'Nova reserva' && n1.mensagem === 'Maria da Silva · sáb, 21/12 às 14:00 · Pé e mão' && n1.lida === false, 'texto da notificação em pt-BR no fuso de Brasília', n1 && n1.mensagem);
  L = await livres();
  ok(!L.includes(h.aFixo.id), 'horário reservado some da lista pública');
  await erro(() => anon((q) => rpc(q, 'pub_agendar', ['studio-a', comp.token, h.aFixo.id, '', '', ''])), 'HORARIO_INDISPONIVEL', 'outra cliente no mesmo horário → HORARIO_INDISPONIVEL');
  await erro(() => anon((q) => rpc(q, 'pub_agendar', ['studio-a', tk, h.a1h.id, '', '', ''])), 'HORARIO_INDISPONIVEL', 'dentro da antecedência → HORARIO_INDISPONIVEL');
  await erro(() => anon((q) => rpc(q, 'pub_agendar', ['studio-a', tk, h.b2.id, '', '', ''])), 'HORARIO_INDISPONIVEL', 'horário de outra manicure → HORARIO_INDISPONIVEL');
  await erro(() => anon((q) => rpc(q, 'pub_agendar', ['studio-a', 'x'.repeat(64), h.a2d.id, '', '', ''])), 'SESSAO_INVALIDA', 'token inválido → SESSAO_INVALIDA');
  await erro(() => anon((q) => rpc(q, 'pub_agendar', ['studio-a', cad.token, h.a2d.id, '', '', ''])), 'SESSAO_INVALIDA', 'token antigo (trocado) → SESSAO_INVALIDA');
  await anon((q) => rpc(q, 'pub_agendar', ['studio-a', tk, h.a2d.id, '', '', '']));
  await anon((q) => rpc(q, 'pub_agendar', ['studio-a', tk, h.a5h.id, '', '', 'Estou grávida agora']));
  await erro(() => anon((q) => rpc(q, 'pub_agendar', ['studio-a', tk, h.a3d.id, '', '', ''])), 'LIMITE_AGENDAMENTOS', '4º horário futuro → LIMITE_AGENDAMENTOS');
  const saude = await manicure(A, async (q) => (await q('select mudanca_saude, origem from public.agendamentos where horario_id = $1', [h.a5h.id])).rows[0]);
  ok(saude.mudanca_saude === 'Estou grávida agora' && saude.origem === 'site', 'mudança de saúde informada fica no atendimento');

  // modelo das unhas: um por horário; o último escolhido volta como sugestão
  const modeloDe = (id) => manicure(A, async (q) => (await q('select preferencias, avaliacao from public.agendamentos where horario_id = $1 and status <> $2', [id, 'cancelado'])).rows[0]);
  ok(JSON.stringify((await modeloDe(h.a2d.id)).preferencias) === '{}', 'sem modelo informado → {}');
  const tkM = (await anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ nome: 'Modelo Cliente', telefone: '11955550404' }), { formato: 'Oval', comprimento: 'Curto', cor: 'Nude', diabetes: 'Sim' }]))).token;
  const sm1 = await anon((q) => rpc(q, 'pub_sessao', ['studio-a', tkM]));
  ok(sm1.preferencias.formato === 'Oval' && sm1.preferencias.cor === 'Nude' && !('diabetes' in sm1.preferencias), 'pub_sessao sugere o modelo da ficha, sem respostas de saúde', sm1.preferencias);
  const agM = await anon((q) => rpc(q, 'pub_agendar', ['studio-a', tkM, h.a3d.id, 'Molde F1', '', '', JSON.stringify({ formato: 'Stiletto', cor: 'c'.repeat(5000), avaliacao: 'x', intruso: 'x', comprimento: { a: 1 } })]));
  const pm = (await modeloDe(h.a3d.id)).preferencias;
  ok(pm.formato === 'Stiletto' && pm.cor.length <= 200 && Object.keys(pm).every((k) => ['formato', 'comprimento', 'cor'].includes(k)) && typeof (pm.comprimento ?? '') === 'string', 'pub_agendar guarda só formato, comprimento e cor, com limite de tamanho', { ...pm, cor: pm.cor?.length });
  for (const ruim of ['[1,2]', '"texto"', 'null', '5']) {
    const r = await anon(async (q) => { await q('savepoint s'); await rpc(q, 'pub_cancelar', ['studio-a', tkM, agM.id]).catch(() => {}); const x = await rpc(q, 'pub_agendar', ['studio-a', tkM, h.a3d.id, '', '', '', ruim]).then((v) => !!v.id, (e) => e.message); await q('rollback to s'); return x; });
    ok(r === true, `modelo inválido (${ruim}) não impede a reserva`, r);
  }
  await manicure(A, (q) => q(`update public.agendamentos set avaliacao = '{"unhas":"SEGREDO-DA-MANICURE","molde":["3"]}' where id = $1`, [agM.id]));
  const sm2 = await anon((q) => rpc(q, 'pub_sessao', ['studio-a', tkM]));
  ok(sm2.preferencias.formato === 'Stiletto', 'pub_sessao passa a sugerir o último modelo escolhido');
  ok(!JSON.stringify(sm2).includes('SEGREDO') && !JSON.stringify(sm2).includes('avaliacao'), 'a anotação da manicure nunca vai para o site');
  ok((await manicure(B, async (q) => (await q('update public.agendamentos set avaliacao = $2 where id = $1', [agM.id, '{}'])).rowCount)) === 0, 'outra manicure não altera a anotação');
  await erro(() => manicure(A, (q) => q('update public.agendamentos set avaliacao = $2 where id = $1', [agM.id, JSON.stringify({ unhas: 'x'.repeat(9000) })])), 'violates check', 'anotação grande demais é recusada pelo banco');
  await erro(() => manicure(A, (q) => q('update public.agendamentos set preferencias = $2 where id = $1', [agM.id, '[]'])), 'violates check', 'modelo precisa ser um objeto');
  await db.query('delete from public.agendamentos where id = $1', [agM.id]);
  await db.query("delete from public.clientes where nome = 'Modelo Cliente'");

  // confirmação manual (Studio B) e fuso de Manaus
  const tkB = cadB.token;
  const agB = await anon((q) => rpc(q, 'pub_agendar', ['studio-b', tkB, h.b1.id, '', '', '']));
  const nB = await manicure(B, async (q) => (await q('select * from public.notificacoes where id = $1', [agB.notificacao_id])).rows[0]);
  ok(agB.status === 'pendente', 'confirmação manual → status pendente');
  ok(nB.titulo === 'Novo pedido de horário' && nB.mensagem === 'Maria da Silva · sáb, 21/12 às 13:00', 'notificação usa o fuso da manicure (Manaus)', nB.mensagem);

  // reserva simultânea: a 1ª conexão reserva e segura a transação aberta; a 2ª tenta o mesmo horário
  const tk3 = (await anon((q) => rpc(q, 'pub_cadastrar', ['studio-a', dados({ nome: 'Terceira Cliente', telefone: '11955550303' }), {}]))).token;
  const c1 = new Client(cfg), c2 = new Client(cfg);
  await c1.connect(); await c2.connect();
  await c1.query('begin'); await c1.query('set local role anon');
  await c2.query('begin'); await c2.query('set local role anon');
  const r1 = await c1.query('select public.pub_agendar($1, $2, $3) as r', ['studio-a', comp.token, h.a4d.id]);
  const p2 = c2.query('select public.pub_agendar($1, $2, $3) as r', ['studio-a', tk3, h.a4d.id]).then((r) => 'ok:' + r.rows[0].r.id, (e) => e.message);
  await new Promise((r) => setTimeout(r, 300));
  await c1.query('commit');
  const res2 = await p2;
  await c2.query(res2.startsWith('ok:') ? 'commit' : 'rollback');
  await c1.end(); await c2.end();
  ok(!!r1.rows[0].r.id && res2 === 'HORARIO_INDISPONIVEL', 'reserva simultânea: a segunda espera e recebe HORARIO_INDISPONIVEL', res2);

  console.log('\n# pub_cancelar');
  const sess2 = await anon((q) => rpc(q, 'pub_sessao', ['studio-a', tk]));
  const agFixo = sess2.agendamentos.find((a) => new Date(a.inicio).getUTCFullYear() === 2030);
  const ag5h = sess2.agendamentos.find((a) => new Date(a.inicio) < new Date(Date.now() + 864e5));
  ok(sess2.agendamentos.length === 3 && agFixo && ag5h, 'pub_sessao lista os agendamentos da cliente', sess2.agendamentos.length);
  await erro(() => anon((q) => rpc(q, 'pub_cancelar', ['studio-a', tk, ag5h.id])), 'PRAZO_ENCERRADO', 'menos de 24h antes → PRAZO_ENCERRADO');
  await erro(() => anon((q) => rpc(q, 'pub_cancelar', ['studio-a', comp.token, agFixo.id])), 'NAO_ENCONTRADO', 'cliente não cancela reserva de outra → NAO_ENCONTRADO');
  const canc = await anon((q) => rpc(q, 'pub_cancelar', ['studio-a', tk, agFixo.id]));
  const nc = await manicure(A, async (q) => (await q('select * from public.notificacoes where id = $1', [canc.notificacao_id])).rows[0]);
  const agCanc = await manicure(A, async (q) => (await q('select status, cancelado_por from public.agendamentos where id = $1', [agFixo.id])).rows[0]);
  ok(canc.ok === true && agCanc.status === 'cancelado' && agCanc.cancelado_por === 'cliente', 'cancelamento pela cliente grava status e quem cancelou');
  ok(nc && nc.tipo === 'cancelamento' && nc.titulo === 'Reserva cancelada pela cliente' && nc.mensagem.startsWith('Maria da Silva · sáb, 21/12 às 14:00'), 'notificação de cancelamento criada', nc && nc.mensagem);
  ok((await livres()).includes(h.aFixo.id), 'horário cancelado volta a ficar livre');
  await erro(() => anon((q) => rpc(q, 'pub_cancelar', ['studio-a', tk, agFixo.id])), 'NAO_ENCONTRADO', 'cancelar de novo → NAO_ENCONTRADO');
  const reag = await anon((q) => rpc(q, 'pub_agendar', ['studio-a', comp.token, h.aFixo.id, '', '', '']));
  ok(reag.id && reag.id !== agFixo.id, 'outra cliente consegue reservar o horário liberado');

  console.log('\n# Atendimentos feitos pela manicure (gatilhos e permissões)');
  const antes = await manicure(A, async (q) => (await q('select count(*)::int n from public.notificacoes')).rows[0].n);
  const manualAg = await manicure(A, async (q) => (await q(
    "insert into public.agendamentos (cliente_id, horario_id, inicio, fim, servico) values ($1, $2, now(), now() + interval '1 minute', 'Manicure') returning *",
    [manualId, h.a6d.id])).rows[0]);
  ok(new Date(manualAg.inicio).getTime() === new Date(h.a6d.inicio).getTime() && new Date(manualAg.fim).getTime() === new Date(h.a6d.fim).getTime(), 'início/fim copiados do horário escolhido');
  ok(manualAg.origem === 'app' && manualAg.status === 'confirmado' && manualAg.profissional_id === A, 'padrões: origem app, confirmado, dona = auth.uid()');
  const depois = await manicure(A, async (q) => (await q('select count(*)::int n from public.notificacoes')).rows[0].n);
  ok(depois === antes, 'agendamento feito no app não gera notificação');
  let st;
  try {
    st = await manicure(A, async (q) => (await q("update public.agendamentos set status = 'concluido', cancelado_por = 'cliente' where id = $1 returning status, cancelado_por", [manualAg.id])).rows[0]);
    ok(st.status === 'concluido' && st.cancelado_por === null, 'manicure muda status (gatilhos no schema privado rodam sem erro de permissão) e cancelado_por é limpo', st);
  } catch (e) { ok(false, 'manicure muda status sem erro de permissão', e.message); }
  await manicure(A, (q) => q("update public.agendamentos set status = 'cancelado', cancelado_por = 'profissional' where id = $1", [manualAg.id]));
  const depois2 = await manicure(A, async (q) => (await q('select count(*)::int n from public.notificacoes')).rows[0].n);
  ok(depois2 === antes, 'cancelamento pela manicure não gera notificação para ela mesma');
  await manicure(A, (q) => q("update public.agendamentos set status = 'confirmado' where id = $1", [manualAg.id]));
  await manicure(A, (q) => q("update public.agendamentos set status = 'cancelado', cancelado_por = 'cliente' where id = $1", [manualAg.id]));
  const depois3 = await manicure(A, async (q) => (await q('select count(*)::int n from public.notificacoes')).rows[0].n);
  ok(depois3 === antes, 'manicure registrando "cliente desmarcou" também não notifica a si mesma');
  await erro(() => manicure(A, (q) => q("insert into public.agendamentos (cliente_id, horario_id, inicio, fim) values ($1, $2, now(), now() + interval '1 hour')", [cliB, h.a6d.id])), '42501', 'manicure não agenda cliente de outra manicure');
  await erro(() => manicure(A, (q) => q("insert into public.agendamentos (cliente_id, horario_id, inicio, fim) values ($1, $2, now(), now() + interval '1 hour')", [manualId, h.b2.id])), 'HORARIO_INDISPONIVEL', 'manicure não usa horário de outra manicure');
  await erro(() => manicure(A, (q) => q("insert into public.agendamentos (cliente_id, horario_id, inicio, fim) values ($1, $2, now(), now() + interval '1 hour')", [manualId, h.a2d.id])), '23505', 'manicure não agenda em horário já ocupado (índice único)');
  // reativar um agendamento cancelado cujo horário já foi pego por outra → erro
  await erro(() => manicure(A, (q) => q("update public.agendamentos set status = 'confirmado' where id = $1", [agFixo.id])), '23505', 'reativar cancelado em horário já ocupado → erro de unicidade');
  // horário avulso (sem horario_id) é permitido
  const avulso = await manicure(A, async (q) => (await q("insert into public.agendamentos (cliente_id, inicio, fim) values ($1, now() + interval '9 days', now() + interval '9 days 2 hours') returning id", [manualId])).rows[0]);
  ok(!!avulso.id, 'atendimento sem horário vinculado também é aceito');
  // marcar notificações como lidas
  const lidas = await manicure(A, async (q) => (await q('update public.notificacoes set lida = true where lida = false')).rowCount);
  const lidasB = await manicure(B, async (q) => (await q('select count(*)::int n from public.notificacoes where lida = false')).rows[0].n);
  ok(lidas >= 2 && lidasB === 1, 'marcar como lidas afeta só as notificações da própria manicure', { lidas, lidasB });
  await erro(() => manicure(A, (q) => q("insert into public.notificacoes (profissional_id, tipo, titulo, mensagem) values ($1, 'x', 'x', 'x')", [A])), '42501', 'manicure não cria notificação falsa diretamente');

  console.log('\n# criar_horarios');
  const lista = [
    { inicio: '2031-01-10T11:00:00Z', fim: '2031-01-10T14:00:00Z' },
    { inicio: '2031-01-10T14:00:00Z', fim: '2031-01-10T17:00:00Z' }, // encosta, não sobrepõe
    { inicio: '2031-01-10T12:00:00Z', fim: '2031-01-10T15:00:00Z' }, // sobrepõe os dois anteriores
    { inicio: '2031-01-10T11:00:00Z', fim: '2031-01-10T14:00:00Z' }, // repetido
    { inicio: '2031-01-11T11:00:00Z', fim: '2031-01-11T10:00:00Z' }, // fim antes do início
    { inicio: '2031-01-12T11:00:00Z', fim: '2031-01-13T11:00:00Z' }, // mais de 12h
    { inicio: '2030-12-21T18:00:00Z', fim: '2030-12-21T19:00:00Z' }, // sobrepõe horário existente (aFixo)
  ];
  const criados = await manicure(A, (q) => rpc(q, 'criar_horarios', [JSON.stringify(lista)]));
  ok(criados === 2, 'cria só os horários válidos e sem sobreposição', criados);
  const criadosB = await manicure(B, (q) => rpc(q, 'criar_horarios', [JSON.stringify([lista[0]])]));
  ok(criadosB === 1, 'o mesmo horário pode existir na agenda de outra manicure');
  await erro(() => manicure(A, (q) => rpc(q, 'criar_horarios', ['{"a":1}'])), 'DADOS_INVALIDOS', 'lista que não é array → DADOS_INVALIDOS');

  console.log('\n# salvar_push');
  await manicure(A, (q) => rpc(q, 'salvar_push', ['https://push.exemplo/abc', 'chaveP', 'auth1', 'Android']));
  ok((await manicure(A, async (q) => (await q('select count(*)::int n from public.push_inscricoes')).rows[0].n)) === 1, 'inscrição salva para a manicure');
  await manicure(A, (q) => rpc(q, 'salvar_push', ['https://push.exemplo/abc', 'chaveP2', 'auth2', 'Android']));
  ok((await manicure(A, async (q) => (await q('select p256dh from public.push_inscricoes')).rows.map((r) => r.p256dh).join())) === 'chaveP2', 'salvar de novo atualiza (sem duplicar)');
  ok((await manicure(B, async (q) => (await q('select count(*)::int n from public.push_inscricoes')).rows[0].n)) === 0, 'B não vê inscrições da A');
  await erro(() => manicure(A, (q) => rpc(q, 'salvar_push', ['http://inseguro', 'p', 'a', ''])), 'DADOS_INVALIDOS', 'endpoint sem https → DADOS_INVALIDOS');
  const apagou = await manicure(A, async (q) => (await q("delete from public.push_inscricoes where endpoint = 'https://push.exemplo/abc'")).rowCount);
  ok(apagou === 1, 'manicure remove a própria inscrição');

  console.log('\n# Exclusão (LGPD)');
  // apagar a conta (auth.users) da manicure B apaga tudo dela em cascata, sem erro
  await admin((q) => q('delete from auth.users where id = $1', [B]));
  const restoB = await admin(async (q) => (await q('select (select count(*) from public.profissionais where id = $1) + (select count(*) from public.clientes where profissional_id = $1) + (select count(*) from public.horarios where profissional_id = $1) + (select count(*) from public.agendamentos where profissional_id = $1) + (select count(*) from public.notificacoes where profissional_id = $1) as n', [B])).rows[0].n);
  ok(+restoB === 0, 'apagar a conta da manicure remove todos os dados dela em cascata');
  await manicure(A, (q) => q('delete from public.clientes where id = $1', [maria.id]));
  const resto = await admin(async (q) => ({
    ag: (await q('select count(*)::int n from public.agendamentos where cliente_id = $1', [maria.id])).rows[0].n,
    ac: (await q('select count(*)::int n from public.cliente_acessos where cliente_id = $1', [maria.id])).rows[0].n,
    no: (await q('select count(*)::int n from public.notificacoes where cliente_id = $1', [maria.id])).rows[0].n,
  }));
  ok(resto.ag === 0 && resto.ac === 0 && resto.no === 0, 'excluir cliente apaga atendimentos, acesso e notificações dela', resto);
  ok((await anon((q) => rpc(q, 'pub_sessao', ['studio-a', tk]))) === null, 'token da cliente excluída não vale mais');

  await db.end();
  console.log(`\n${passou} passaram, ${falhou} falharam`);
  process.exit(falhou ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
