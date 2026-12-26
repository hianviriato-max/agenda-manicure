// Escolhe de onde vêm os dados:
//  - Supabase (produção), quando config.js tem SUPABASE_URL e SUPABASE_KEY;
//  - demonstração local, caso contrário.
// Na página de demonstração (index.html), o app e o site rodam em quadros
// separados e conversam com o MESMO banco de mentira através de postMessage.

const cfg = window.APP_CONFIG || {};
export const MODO = cfg.SUPABASE_URL && cfg.SUPABASE_KEY ? 'supabase' : 'demo';
export const CONFIG = cfg;

const METODOS_EVENTO = { aoNotificar: 'notificacao', aoMudarAgenda: 'agenda' };

function criarPonte() {
  let seq = 0;
  const pendentes = new Map();
  const ouvintes = { notificacao: new Set(), agenda: new Set() };
  addEventListener('message', (e) => {
    if (e.source !== window.parent) return;
    const m = e.data || {};
    if (m.tipo === 'api-resp' && pendentes.has(m.id)) {
      const { ok, falha } = pendentes.get(m.id);
      pendentes.delete(m.id);
      if (m.ok) ok(m.valor);
      else falha(Object.assign(new Error(m.erro), { codigo: m.erro }));
    } else if (m.tipo === 'evento' && ouvintes[m.nome]) {
      ouvintes[m.nome].forEach((fn) => fn(m.dados));
    }
  });
  const chamar = (metodo, args) => new Promise((ok, falha) => {
    const id = ++seq;
    pendentes.set(id, { ok, falha });
    window.parent.postMessage({ tipo: 'api', id, metodo, args }, '*');
  });
  return new Proxy({ modo: 'demo' }, {
    get(alvo, nome) {
      if (nome in alvo) return alvo[nome];
      if (nome === 'then') return undefined;
      if (METODOS_EVENTO[nome]) {
        return (fn) => { ouvintes[METODOS_EVENTO[nome]].add(fn); return () => ouvintes[METODOS_EVENTO[nome]].delete(fn); };
      }
      if (nome === 'aoMudarAuth') return () => () => {};
      return (...args) => chamar(nome, args);
    },
  });
}

/** Avisa a página de demonstração (se houver) sobre algo que aconteceu aqui. */
export function avisarDemo(tipo, dados) {
  if (emPonte()) window.parent.postMessage({ tipo: 'demo', evento: tipo, dados }, '*');
}

export const emPonte = () => MODO === 'demo' && window.parent !== window && new URLSearchParams(location.search).has('ponte');

let promessa;
export function carregarApi() {
  if (!promessa) {
    promessa = (async () => {
      if (MODO === 'supabase') {
        const m = await import('./api-supabase.js');
        return m.criarApiSupabase(cfg);
      }
      if (emPonte()) return criarPonte();
      const m = await import('./api-demo.js');
      return m.criarApiDemo();
    })();
  }
  return promessa;
}

/** Mensagens amigáveis para os códigos de erro do servidor. */
export function mensagemErro(e) {
  const c = e?.codigo || e?.message || '';
  const M = {
    PROFISSIONAL_NAO_ENCONTRADA: 'Não encontramos esta agenda. Confira o link com a sua manicure.',
    HORARIO_INDISPONIVEL: 'Esse horário acabou de ser reservado. Escolha outro, por favor.',
    JA_CADASTRADA: 'Este telefone já tem cadastro. Entre com seu telefone e data de nascimento.',
    NAO_ENCONTRADA: 'Não achamos cadastro com este telefone. Faça seu cadastro, é rapidinho.',
    DADOS_NAO_CONFEREM: 'A data de nascimento não confere com o cadastro deste telefone.',
    BLOQUEADA: 'Muitas tentativas. Aguarde 1 hora ou fale com a manicure pelo WhatsApp.',
    CADASTRO_INCOMPLETO: 'Seu cadastro ainda não foi completado. Preencha a ficha para continuar.',
    SESSAO_INVALIDA: 'Sua sessão expirou. Entre de novo com seu telefone.',
    LIMITE_AGENDAMENTOS: 'Você já tem 3 horários marcados. Para marcar outro, fale com a manicure.',
    PRAZO_ENCERRADO: 'O prazo para cancelar pelo site acabou. Fale com a manicure pelo WhatsApp.',
    NAO_ENCONTRADO: 'Não encontramos este agendamento.',
    NOME_INVALIDO: 'Digite o nome completo.',
    TELEFONE_INVALIDO: 'Confira o telefone, com DDD.',
    NASCIMENTO_INVALIDO: 'Digite uma data de nascimento válida.',
    CONSENTIMENTO_OBRIGATORIO: 'É preciso aceitar o uso dos dados para o atendimento.',
    TELEFONE_DUPLICADO: 'Já existe uma cliente com este telefone.',
    CLIENTE_NAO_ENCONTRADA: 'Cliente não encontrada.',
    SLUG_EM_USO: 'Este link já está em uso. Escolha outro.',
    SLUG_INVALIDO: 'Use de 3 a 40 letras minúsculas, números ou hífen no link.',
    MUITAS_TENTATIVAS: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
    DADOS_INVALIDOS: 'Alguns dados não estão certos. Confira e tente de novo.',
    NAO_AUTENTICADA: 'Sua sessão terminou. Entre de novo.',
    'Invalid login credentials': 'E-mail ou senha incorretos.',
    'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
    'User already registered': 'Já existe uma conta com este e-mail.',
    'Failed to fetch': 'Sem conexão. Verifique a internet e tente de novo.',
  };
  if (M[c]) return M[c];
  // limite do login do Supabase: "For security purposes, you can only request this after 42 seconds."
  const espera = /request this after (\d+) seconds?/i.exec(c);
  if (espera) return `Por segurança, espere ${espera[1]} segundo${espera[1] === '1' ? '' : 's'} e tente de novo.`;
  if (/password/i.test(c) && /characters/i.test(c)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/rate limit/i.test(c)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
  if (/network|fetch/i.test(c)) return 'Sem conexão. Verifique a internet e tente de novo.';
  return 'Algo não saiu como esperado. Tente novamente em instantes.';
}
