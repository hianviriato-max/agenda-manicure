/*
 * Testa js/api-supabase.js de ponta a ponta contra o Postgres local (schema.sql + RLS),
 * usando a imitação do supabase-js de testes/backend/fake-supabase.mjs.
 *   PGPORT=54329 NODE_PATH=<node_modules com pg> node testes/backend/api-supabase.test.mjs
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { criarFake } = await import('./fake-supabase.mjs');

const porta = +(process.env.PGPORT || 54329);
const fake = criarFake({
  conexao: { host: '127.0.0.1', port: porta, user: 'postgres', database: process.env.PGDATABASE || 'postgres' },
  admin: { host: '127.0.0.1', port: porta, user: 'supabase_admin', database: process.env.PGDATABASE || 'postgres' },
});
globalThis.window = globalThis;
window.supabase = fake.lib;
globalThis.location = { origin: 'http://localhost:8080', pathname: '/app.html', hash: '' };

const { criarApiSupabase } = await import('../../js/api-supabase.js');

let passou = 0, falhou = 0;
const ok = (cond, nome, extra) => {
  if (cond) { passou++; console.log('  ✔', nome); } else { falhou++; console.log('  ✘', nome, extra !== undefined ? JSON.stringify(extra) : ''); }
};
async function erro(fn, codigo, nome) {
  try { await fn(); ok(false, nome, 'não deu erro'); } catch (e) { ok(e.codigo === codigo, nome, e.codigo === codigo ? undefined : { codigo: e.codigo, msg: e.message }); }
}
const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$/;
const ISO_MS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

// banco limpo
const pg = require('pg');
const adm = new pg.Client({ host: '127.0.0.1', port: porta, user: 'supabase_admin', database: process.env.PGDATABASE || 'postgres' });
await adm.connect();
await adm.query('truncate public.profissionais cascade; delete from auth.users;');
// outra manicure (B) com uma cliente e um horário, para checar o isolamento
const B = '33333333-3333-4333-8333-333333333333';
await adm.query("insert into auth.users (id, email) values ($1, 'b@teste.com')", [B]);
await adm.query("insert into public.profissionais (id, nome, slug) values ($1, 'Studio B', 'studio-b')", [B]);
const cliB = (await adm.query("insert into public.clientes (profissional_id, nome, telefone) values ($1, 'Cliente B', '11999990000') returning id", [B])).rows[0].id;
const horB = (await adm.query("insert into public.horarios (profissional_id, inicio, fim) values ($1, now() + interval '5 days', now() + interval '5 days 3 hours') returning id", [B])).rows[0].id;

const api = await criarApiSupabase({ SUPABASE_URL: 'http://localhost:54321/', SUPABASE_KEY: 'sb_publishable_teste' });
ok(api.modo === 'supabase', 'api.modo = supabase');

console.log('\n# Conta e perfil da manicure');
const eventos = [];
const parar = api.aoMudarAuth((ev, s) => eventos.push([ev, s && s.user.email]));
ok((await api.sessao()) === null, 'sem login → sessao() = null');
await erro(() => api.criarConta('ana@teste.com', '123'), 'Password should be at least 6 characters', 'senha curta é recusada (código weak_password)');
const conta = await api.criarConta('ana@teste.com', 'segredo1');
ok(conta.precisaConfirmar === false, 'criarConta → {precisaConfirmar:false} quando o Supabase confirma direto');
const s1 = await api.sessao();
ok(s1 && s1.user.email === 'ana@teste.com' && s1.user.id, 'sessao() devolve {user:{id,email}}', s1);
await new Promise((r) => setTimeout(r, 20));
ok(eventos.some(([ev]) => ev === 'SIGNED_IN'), 'aoMudarAuth recebe SIGNED_IN', eventos);
ok((await api.meuPerfil()) === null, 'meuPerfil() = null antes do cadastro do studio');
await erro(() => api.salvarPerfil({ nome: 'Studio Ana', slug: 'studio-b' }), 'SLUG_EM_USO', 'link já usado por outra manicure → SLUG_EM_USO');
await erro(() => api.salvarPerfil({ nome: 'Studio Ana', slug: 'Com Espaço' }), 'SLUG_INVALIDO', 'link inválido → SLUG_INVALIDO');
const perfil = await api.salvarPerfil({ nome: 'Studio Ana', slug: 'Studio-Ana', whatsapp: '(11) 95555-0100', bio: 'Olá', ignorado: 'x' });
ok(perfil.nome === 'Studio Ana' && perfil.slug === 'studio-ana' && perfil.whatsapp === '11955550100' && perfil.email === 'ana@teste.com' && perfil.duracao_padrao === 180 && perfil.fuso === 'America/Sao_Paulo', 'primeiro salvarPerfil cria o perfil (whatsapp normalizado, email junto)', perfil);
const p2 = await api.salvarPerfil({ servicos: ['Pé e mão', 'Gel'], confirmacao_automatica: true, antecedencia_min_horas: 2 });
ok(p2.nome === 'Studio Ana' && p2.servicos.length === 2, 'salvarPerfil parcial atualiza só o que veio');
ok(p2.apelido === '' && JSON.stringify(p2.aparencia) === '{}', 'perfil novo vem com apelido vazio e aparência padrão', p2);
const ap = { estilo: 'noite', cores: 'vinho', letras: 'nobre' };
const p3 = await api.salvarPerfil({ apelido: 'Ana', aparencia: ap });
ok(p3.apelido === 'Ana' && p3.aparencia.estilo === 'noite' && p3.nome === 'Studio Ana', 'salvarPerfil guarda apelido e aparência sem mexer no resto', p3);
const publico = await api.perfilPublico('studio-ana');
ok(publico.aparencia.cores === 'vinho' && publico.aparencia.letras === 'nobre' && !('apelido' in publico), 'o site público recebe a aparência escolhida', publico);
ok(ISO_MS.test(p2.criado_em), 'datas no formato do modo demonstração (toISOString)', p2.criado_em);
ok((await api.slugDisponivel('studio-ana')) === true && (await api.slugDisponivel('studio-b')) === false && (await api.slugDisponivel('novo-link')) === true, 'slugDisponivel');

console.log('\n# Agenda');
const base = new Date(Date.now() + 2 * 864e5); base.setUTCMinutes(0, 0, 0);
const hora = (dias, h) => { const d = new Date(base); d.setUTCDate(d.getUTCDate() + dias); d.setUTCHours(h); return d; };
const lista = [
  { inicio: hora(0, 11), fim: hora(0, 14) }, { inicio: hora(0, 14), fim: hora(0, 17) }, { inicio: hora(0, 17), fim: hora(0, 20) },
  { inicio: hora(1, 11), fim: hora(1, 14) }, { inicio: hora(0, 12), fim: hora(0, 15) }, // este último sobrepõe
];
ok((await api.criarHorarios(lista)) === 4, 'criarHorarios cria 4 e pula o sobreposto');
ok((await api.criarHorarios([])) === 0, 'criarHorarios([]) = 0');
const de = new Date(Date.now() - 864e5), ate = new Date(Date.now() + 30 * 864e5);
let hs = await api.horarios(de, ate);
ok(hs.length === 4 && hs.every((h) => ISO_Z.test(h.inicio) && ISO_Z.test(h.fim)) && hs[0].inicio < hs[1].inicio, 'horarios() lista em ordem, com datas ISO', hs.map((h) => h.inicio));
ok(!hs.some((h) => h.id === horB), 'horarios() não traz horários de outra manicure');

console.log('\n# Clientes e fichas');
await erro(() => api.salvarCliente({ nome: 'Jo', telefone: '11955550111' }), 'NOME_INVALIDO', 'salvarCliente valida o nome');
await erro(() => api.salvarCliente({ nome: 'Joana', telefone: '123' }), 'TELEFONE_INVALIDO', 'salvarCliente valida o telefone');
const joana = await api.salvarCliente({ nome: '  Joana   Prado ', telefone: '+55 11 95555-0111', nascimento: '01/02/1990', instagram: '@joana', anamnese: { alergia: 'Sim', alergia_det: 'acetona' } });
ok(joana.id && joana.nome === 'Joana Prado' && joana.telefone === '11955550111' && joana.nascimento === '1990-02-01' && joana.instagram === 'joana' && joana.origem === 'app' && joana.anamnese.alergia === 'Sim' && joana.consentimento_em === null, 'salvarCliente cria cliente manual (dados normalizados)', joana);
await erro(() => api.salvarCliente({ nome: 'Outra Joana', telefone: '11955550111' }), 'TELEFONE_DUPLICADO', 'telefone repetido → TELEFONE_DUPLICADO');
const joana2 = await api.salvarCliente({ ...joana, nome: 'Joana P. Prado', observacoes: 'gosta de nude' });
ok(joana2.id === joana.id && joana2.nome === 'Joana P. Prado' && joana2.observacoes === 'gosta de nude' && joana2.anamnese.alergia === 'Sim', 'salvarCliente com id atualiza');
ok((await api.salvarObservacoes(joana.id, 'nota nova')) === true && (await api.cliente(joana.id)).observacoes === 'nota nova', 'salvarObservacoes');
await erro(() => api.salvarObservacoes(cliB, 'x'), 'NAO_ENCONTRADO', 'salvarObservacoes em cliente de outra manicure → NAO_ENCONTRADO');
ok((await api.cliente('nao-e-uuid')) === null && (await api.cliente(cliB)) === null, 'cliente() inválida ou de outra manicure → null');
await api.salvarCliente({ nome: 'Álvaro Souza', telefone: '11955550112' });
await api.salvarCliente({ nome: 'Zuleica Dias', telefone: '11955550113' });
const nomes = (await api.clientes()).map((c) => c.nome);
ok(JSON.stringify(nomes) === JSON.stringify(['Álvaro Souza', 'Joana P. Prado', 'Zuleica Dias']), 'clientes() em ordem alfabética pt-BR (acentos)', nomes);

console.log('\n# Atendimentos marcados pela manicure');
const ag = await api.criarAgendamento({ cliente_id: joana.id, horario_id: hs[0].id, servico: 'Pé e mão' });
ok(ag.id && ag.status === 'confirmado' && ag.origem === 'app' && ag.inicio === hs[0].inicio && ag.cliente && ag.cliente.nome === 'Joana P. Prado' && ag.cliente.anamnese.alergia === 'Sim', 'criarAgendamento num horário (com dados da cliente embutidos)', ag);
await erro(() => api.criarAgendamento({ cliente_id: joana.id, horario_id: hs[0].id }), 'HORARIO_INDISPONIVEL', 'horário ocupado → HORARIO_INDISPONIVEL');
await erro(() => api.criarAgendamento({ cliente_id: cliB, horario_id: hs[1].id }), 'CLIENTE_NAO_ENCONTRADA', 'cliente de outra manicure → CLIENTE_NAO_ENCONTRADA');
await erro(() => api.criarAgendamento({ cliente_id: joana.id, horario_id: horB }), 'HORARIO_INDISPONIVEL', 'horário de outra manicure (sem início/fim) → HORARIO_INDISPONIVEL');
const avIni = hora(3, 13), avFim = hora(3, 15);
const avulso = await api.criarAgendamento({ cliente_id: joana.id, inicio: avIni, fim: avFim, observacoes: 'encaixe' });
ok(avulso.horario_id && avulso.inicio === avIni.toISOString() && avulso.fim === avFim.toISOString(), 'criarAgendamento avulso cria o horário na hora');
const antesFalha = (await api.horarios(de, ate)).length;
await erro(() => api.criarAgendamento({ cliente_id: cliB, inicio: hora(4, 13), fim: hora(4, 15) }), 'CLIENTE_NAO_ENCONTRADA', 'avulso com cliente inválida falha…');
ok((await api.horarios(de, ate)).length === antesFalha, '…e não deixa horário órfão para trás');
hs = await api.horarios(de, ate);
const lista2 = await api.agendamentos(de, ate);
ok(lista2.length === 2 && lista2[0].cliente.nome === 'Joana P. Prado' && ISO_Z.test(lista2[0].inicio), 'agendamentos() com cliente embutida', lista2.length);
ok((await api.agendamento(ag.id)).id === ag.id && (await api.agendamento('xyz')) === null, 'agendamento(id)');
const canc = await api.atualizarAgendamento(ag.id, { status: 'cancelado' });
ok(canc.status === 'cancelado' && canc.cancelado_por === 'profissional', 'cancelar pelo app → cancelado_por = profissional');
const reat = await api.atualizarAgendamento(ag.id, { status: 'confirmado', cancelado_por: 'cliente' });
ok(reat.status === 'confirmado' && reat.cancelado_por === null, 'reativar limpa cancelado_por');
await api.atualizarAgendamento(ag.id, { status: 'cancelado' });
const outro = await api.criarAgendamento({ cliente_id: (await api.clientes())[0].id, horario_id: hs[0].id });
await erro(() => api.atualizarAgendamento(ag.id, { status: 'confirmado' }), 'HORARIO_INDISPONIVEL', 'reativar quando o horário já foi pego → HORARIO_INDISPONIVEL');
await erro(() => api.atualizarAgendamento('9f0b2c1e-0000-4000-8000-000000000000', { status: 'concluido' }), 'NAO_ENCONTRADO', 'atualizar inexistente → NAO_ENCONTRADO');
const dc = await api.agendamentosDaCliente(joana.id);
ok(dc.length === 2 && dc[0].inicio > dc[1].inicio, 'agendamentosDaCliente em ordem decrescente', dc.map((a) => a.inicio));
const removidos = await api.removerHorarios([hs[0].id, hs[1].id, hs[2].id]);
ok(removidos === 2 && (await api.horarios(de, ate)).some((h) => h.id === hs[0].id), 'removerHorarios apaga só os livres', removidos);
ok((await api.removerHorarios([])) === 0, 'removerHorarios([]) = 0');

console.log('\n# Site da cliente (sem login)');
await api.sair();
ok((await api.sessao()) === null, 'sair()');
hs = (await adm.query("select id, inicio from public.horarios where profissional_id = (select id from public.profissionais where slug = 'studio-ana') order by inicio")).rows;
const pub = await api.perfilPublico('studio-ana');
ok(pub && pub.nome === 'Studio Ana' && pub.servicos.length === 2 && !('id' in pub), 'perfilPublico', pub);
ok((await api.perfilPublico('nao-existe')) === null, 'perfilPublico inexistente → null');
const livres = await api.horariosLivres('studio-ana', de, ate);
ok(livres.length >= 1 && livres.every((h) => Object.keys(h).join() === 'id,inicio,fim' && ISO_Z.test(h.inicio)), 'horariosLivres → [{id,inicio,fim}]', livres);
ok(!livres.some((h) => h.id === outro.horario_id), 'horário ocupado não aparece para a cliente');
await erro(() => api.cadastrarCliente('studio-ana', { nome: 'Maria Silva', telefone: '11955550200', nascimento: '10/05/1990', consentimento: false }, {}), 'CONSENTIMENTO_OBRIGATORIO', 'cadastro sem consentimento');
await erro(() => api.cadastrarCliente('studio-ana', { nome: 'Maria Silva', telefone: '11955550200', nascimento: '31/02/1990', consentimento: true }, {}), 'NASCIMENTO_INVALIDO', 'data inexistente → NASCIMENTO_INVALIDO');
const cad = await api.cadastrarCliente('studio-ana', { nome: 'Maria Silva', telefone: '(11) 95555-0200', nascimento: '10/05/1990', consentimento: true, como_conheceu: 'Instagram' }, { diabetes: 'Sim' });
ok(/^[0-9a-f]{64}$/.test(cad.token) && cad.nome === 'Maria Silva', 'cadastrarCliente → {token, nome}');
const nasc = (await adm.query("select to_char(nascimento, 'YYYY-MM-DD') d from public.clientes where telefone = '11955550200'")).rows[0].d;
ok(nasc === '1990-05-10', 'data DD/MM/AAAA gravada certa (10 de maio, não 5 de outubro)', nasc);
await erro(() => api.cadastrarCliente('studio-ana', { nome: 'Maria Silva', telefone: '11955550200', nascimento: '1990-05-10', consentimento: true }, {}), 'JA_CADASTRADA', 'cadastro repetido → JA_CADASTRADA');
await erro(() => api.identificarCliente('studio-ana', '11955550200', '11/05/1990'), 'DADOS_NAO_CONFEREM', 'identificar com data errada → DADOS_NAO_CONFEREM');
await erro(() => api.identificarCliente('studio-ana', '11900000000', '10/05/1990'), 'NAO_ENCONTRADA', 'identificar telefone desconhecido → NAO_ENCONTRADA');
await erro(() => api.identificarCliente('studio-ana', '11955550111', '01/02/1990'), 'CADASTRO_INCOMPLETO', 'cliente criada pela manicure → CADASTRO_INCOMPLETO');
const idt = await api.identificarCliente('studio-ana', '(11) 95555-0200', '10/05/1990');
ok(idt.token && idt.nome === 'Maria Silva', 'identificarCliente aceita DD/MM/AAAA');
ok((await api.sessaoCliente('studio-ana', cad.token)) === null, 'token antigo não vale mais');
ok((await api.sessaoCliente('studio-ana', '')) === null, 'sem token → null');
const tk = idt.token;
const res = await api.agendar('studio-ana', tk, { horario_id: livres[0].id, servico: 'Gel', observacoes: 'oi', mudanca_saude: '' });
ok(res.id && res.status === 'confirmado' && ISO_Z.test(res.inicio) && res.servico === 'Gel' && res.notificacao_id, 'agendar → {id, inicio, fim, status, servico, notificacao_id}', res);
await erro(() => api.agendar('studio-ana', tk, { horario_id: livres[0].id }), 'HORARIO_INDISPONIVEL', 'mesmo horário de novo → HORARIO_INDISPONIVEL');
await erro(() => api.agendar('studio-ana', tk, { horario_id: 'nao-e-uuid' }), 'HORARIO_INDISPONIVEL', 'id de horário inválido → HORARIO_INDISPONIVEL');
await erro(() => api.agendar('studio-ana', 'x'.repeat(64), { horario_id: livres[1]?.id || livres[0].id }), 'SESSAO_INVALIDA', 'token falso → SESSAO_INVALIDA');
const sc = await api.sessaoCliente('studio-ana', tk);
ok(sc.nome === 'Maria Silva' && sc.agendamentos.length === 1 && sc.agendamentos[0].id === res.id && ISO_Z.test(sc.agendamentos[0].inicio), 'sessaoCliente lista o agendamento', sc);
await erro(() => api.cancelarPelaCliente('studio-ana', tk, 'nao-e-uuid'), 'NAO_ENCONTRADO', 'cancelar id inválido → NAO_ENCONTRADO');
const cc = await api.cancelarPelaCliente('studio-ana', tk, res.id);
ok(sc.preferencias && typeof sc.preferencias === 'object', 'sessaoCliente devolve o modelo sugerido', sc.preferencias);
ok(cc.ok === true && cc.notificacao_id, 'cancelarPelaCliente → {ok, notificacao_id}');
const r2 = await api.agendar('studio-ana', tk, { horario_id: livres[0].id, servico: 'Pé e mão', preferencias: { formato: 'Oval', cor: 'Rosa', intruso: 'x' } });
ok(r2.id, 'horário cancelado pode ser reservado de novo');
ok((await api.sessaoCliente('studio-ana', tk)).preferencias.formato === 'Oval', 'o modelo do horário vira a próxima sugestão');

console.log('\n# Notificações e push');
await api.entrar('ana@teste.com', 'segredo1');
await erro(() => api.entrar('ana@teste.com', 'errada'), 'Invalid login credentials', 'senha errada → Invalid login credentials');
await api.atualizarAgendamento(r2.id, { avaliacao: { unhas: 'Finas', molde: ['3', '5'] } });
const comFicha = await api.agendamento(r2.id);
ok(comFicha.avaliacao.molde.join() === '3,5' && comFicha.preferencias.formato === 'Oval' && !('intruso' in comFicha.preferencias), 'ficha do atendimento: grava e lê avaliacao e preferencias', comFicha.avaliacao);
const ns = await api.notificacoes();
ok(ns.length === 3 && ns[0].titulo === 'Nova reserva' && ns[1].titulo === 'Reserva cancelada pela cliente' && ns.every((n) => !n.lida && ISO_MS.test(n.criado_em)), 'notificacoes() da mais nova para a mais antiga', ns.map((n) => n.titulo));
ok(ns[0].mensagem.startsWith('Maria Silva · ') && ns[0].mensagem.endsWith(' · Pé e mão'), 'mensagem da notificação', ns[0].mensagem);
await api.marcarLidas([ns[0].id]);
ok((await api.notificacoes()).filter((n) => !n.lida).length === 2, 'marcarLidas([id])');
await api.marcarLidas(null);
ok((await api.notificacoes()).every((n) => n.lida), 'marcarLidas(null) marca todas');
ok((await api.notificacoes(1)).length === 1, 'notificacoes(limite)');
const parar1 = api.aoNotificar(() => {});
const parar2 = api.aoMudarAgenda(() => {});
await new Promise((r) => setTimeout(r, 20));
const filtros = fake.canais.map((c) => c.ons[0].filtro);
ok(filtros.length === 2 && filtros.every((f) => f.schema === 'public' && /^profissional_id=eq\.[0-9a-f-]{36}$/.test(f.filter)) && filtros[0].table === 'notificacoes' && filtros[0].event === 'INSERT' && filtros[1].table === 'agendamentos', 'tempo real: canais filtrados pela manicure', filtros);
parar1(); parar2();
ok(fake.canais.length === 0, 'cancelar inscrição remove o canal');
await api.salvarPush({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'BPk', auth: 'xyz' } });
const subs = (await adm.query('select endpoint, p256dh from public.push_inscricoes')).rows;
ok(subs.length === 1 && subs[0].p256dh === 'BPk', 'salvarPush grava a inscrição', subs);
await api.removerPush('https://fcm.googleapis.com/fcm/send/abc');
ok((await adm.query('select count(*)::int n from public.push_inscricoes')).rows[0].n === 0, 'removerPush');

console.log('\n# Recuperação de senha e exclusão');
const evs = [];
parar();
fake.simularRecuperacao();
await new Promise((r) => setTimeout(r, 20));
api.aoMudarAuth((ev) => evs.push(ev));
await new Promise((r) => setTimeout(r, 20));
ok(evs.includes('PASSWORD_RECOVERY'), 'PASSWORD_RECOVERY que chegou antes da inscrição é repassado', evs);
await api.definirNovaSenha('novaSenha9');
await api.sair();
await erro(() => api.entrar('ana@teste.com', 'segredo1'), 'Invalid login credentials', 'senha antiga não entra mais');
ok(!!(await api.entrar('ana@teste.com', 'novaSenha9')), 'entra com a senha nova');
ok((await api.excluirCliente(joana.id)) === true && (await api.cliente(joana.id)) === null, 'excluirCliente');
await erro(() => api.resetarDemo(), 'SO_NA_DEMONSTRACAO', 'resetarDemo só existe na demonstração');

await adm.end();
await fake.fechar();
console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
