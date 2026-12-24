// Utilitários sem dependência de tela: texto, telefone, datas e fuso horário.

export const FUSO_PADRAO = 'America/Sao_Paulo';

export const FUSOS_BR = [
  ['America/Sao_Paulo', 'Brasília (SP, RJ, MG, Sul, Nordeste, GO, DF)'],
  ['America/Manaus', 'Amazonas, MT, MS, RO, RR (−1h)'],
  ['America/Rio_Branco', 'Acre (−2h)'],
  ['America/Noronha', 'Fernando de Noronha (+1h)'],
];

export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const DIAS_LONGOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// ---------- texto ----------
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escapa qualquer valor para entrar com segurança num HTML montado por string. */
export const esc = (v) => (v == null ? '' : String(v)).replace(/[&<>"']/g, (c) => ESC[c]);

export const primeiroNome = (nome) => (nome || '').trim().split(/\s+/)[0] || '';

export function iniciais(nome) {
  const p = (nome || '').trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

export function slugify(txt) {
  return (txt || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

/** Compara textos ignorando acentos e maiúsculas (para buscas). */
export const semAcento = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function novoId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// ---------- telefone ----------
export const soDigitos = (s) => (s || '').replace(/\D/g, '');

/** Guarda o telefone só com DDD + número (10 ou 11 dígitos), sem o 55. */
export function normalizarTelefone(s) {
  let d = soDigitos(s);
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  if (d.length > 11 && d.startsWith('0')) d = d.replace(/^0+/, '');
  return d;
}

export const telefoneValido = (s) => /^\d{10,11}$/.test(normalizarTelefone(s));

export function formatarTelefone(s) {
  const d = normalizarTelefone(s);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return s || '';
}

/** Máscara enquanto a pessoa digita: (11) 98765-4321 */
export function mascaraTelefone(s) {
  const d = soDigitos(s).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Link do WhatsApp com mensagem pronta. */
export function linkWhatsApp(telefone, texto = '') {
  const d = normalizarTelefone(telefone);
  if (!d) return '';
  return `https://wa.me/55${d}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;
}

// ---------- datas ----------
// Datas "de calendário" circulam como texto 'AAAA-MM-DD' (chave do dia).
// Horários de atendimento são instantes (ISO com fuso) e sempre aparecem
// no fuso da manicure, mesmo que a cliente esteja em outro estado.

const cacheDTF = new Map();
function dtf(tz) {
  if (!cacheDTF.has(tz)) {
    cacheDTF.set(tz, new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
    }));
  }
  return cacheDTF.get(tz);
}
const DOW_EN = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Partes da data/hora no fuso indicado. */
export function partes(data, tz = FUSO_PADRAO) {
  const d = data instanceof Date ? data : new Date(data);
  const o = {};
  for (const p of dtf(tz).formatToParts(d)) o[p.type] = p.value;
  return {
    y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second,
    dow: DOW_EN[o.weekday],
  };
}

export const pad = (n) => String(n).padStart(2, "0");

/** Chave 'AAAA-MM-DD' do dia em que o instante cai, no fuso. */
export function chaveDia(data, tz = FUSO_PADRAO) {
  const p = partes(data, tz);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

export const hojeChave = (tz = FUSO_PADRAO) => chaveDia(new Date(), tz);

/** 'HH:MM' no fuso. */
export function horaTexto(data, tz = FUSO_PADRAO) {
  const p = partes(data, tz);
  return `${pad(p.h)}:${pad(p.mi)}`;
}

function deslocamentoMin(data, tz) {
  const p = partes(data, tz);
  return (Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(data.getTime() / 1000) * 1000) / 60000;
}

/** Converte dia ('AAAA-MM-DD') + hora ('HH:MM') no fuso da manicure para um instante (Date). */
export function paraInstante(chave, hora, tz = FUSO_PADRAO) {
  const [y, m, d] = chave.split('-').map(Number);
  const [h, mi] = hora.split(':').map(Number);
  const palpite = Date.UTC(y, m - 1, d, h, mi);
  const off1 = deslocamentoMin(new Date(palpite), tz);
  let ts = palpite - off1 * 60000;
  const off2 = deslocamentoMin(new Date(ts), tz);
  if (off2 !== off1) ts = palpite - off2 * 60000;
  return new Date(ts);
}

/** Aritmética pura de calendário sobre chaves 'AAAA-MM-DD'. */
export function somarDias(chave, n) {
  const [y, m, d] = chave.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function somarMeses(chave, n) {
  const [y, m, d] = chave.split('-').map(Number);
  const alvo = new Date(Date.UTC(y, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  return `${alvo.getUTCFullYear()}-${pad(alvo.getUTCMonth() + 1)}-${pad(Math.min(d, ultimo))}`;
}

export function diaSemana(chave) {
  const [y, m, d] = chave.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function diasEntre(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** '21/12' */
export function dataCurta(chave) {
  const [, m, d] = chave.split('-');
  return `${d}/${m}`;
}

/** 'sáb, 21/12' */
export const diaCurto = (chave) => `${DIAS_CURTOS[diaSemana(chave)]}, ${dataCurta(chave)}`;

/** 'sábado, 21 de dezembro' */
export function diaLongo(chave, comAno = false) {
  const [y, m, d] = chave.split('-').map(Number);
  return `${DIAS_LONGOS[diaSemana(chave)]}, ${d} de ${MESES[m - 1]}${comAno ? ' de ' + y : ''}`;
}

/** 'Hoje', 'Amanhã' ou 'sáb, 21/12' */
export function diaAmigavel(chave, tz = FUSO_PADRAO) {
  const hoje = hojeChave(tz);
  if (chave === hoje) return 'Hoje';
  if (chave === somarDias(hoje, 1)) return 'Amanhã';
  if (chave === somarDias(hoje, -1)) return 'Ontem';
  return diaCurto(chave);
}

/** 'sáb, 21/12 às 14:00' */
export function quandoTexto(inicio, tz = FUSO_PADRAO) {
  return `${diaCurto(chaveDia(inicio, tz))} às ${horaTexto(inicio, tz)}`;
}

export function intervaloTexto(inicio, fim, tz = FUSO_PADRAO) {
  return `${horaTexto(inicio, tz)} – ${horaTexto(fim, tz)}`;
}

export function duracaoTexto(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${pad(m)}` : `${h}h`;
}

export function idade(nascimento) {
  if (!nascimento) return null;
  const [y, m, d] = nascimento.split('-').map(Number);
  const hoje = new Date();
  let i = hoje.getFullYear() - y;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) i--;
  return i >= 0 && i < 130 ? i : null;
}

export function tempoRelativo(data) {
  const seg = (Date.now() - new Date(data).getTime()) / 1000;
  if (seg < 60) return 'agora';
  if (seg < 3600) return `há ${Math.floor(seg / 60)} min`;
  if (seg < 86400) return `há ${Math.floor(seg / 3600)} h`;
  if (seg < 172800) return 'ontem';
  if (seg < 604800) return `há ${Math.floor(seg / 86400)} dias`;
  const d = new Date(data);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

/** Semanas do mês para o calendário (começa no domingo). Dias fora do mês = null. */
export function gradeMes(ano, mes /* 1-12 */) {
  const primeiro = `${ano}-${pad(mes)}-01`;
  const total = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const celulas = Array(diaSemana(primeiro)).fill(null);
  for (let d = 1; d <= total; d++) celulas.push(`${ano}-${pad(mes)}-${pad(d)}`);
  while (celulas.length % 7) celulas.push(null);
  return celulas;
}

export const nomeMes = (ano, mes) => `${MESES[mes - 1]} ${ano}`;

/** Data de nascimento: aceita 'AAAA-MM-DD' (input date) ou 'DD/MM/AAAA'. */
export function lerData(txt) {
  const t = (txt || '').trim();
  let y, m, d;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) [y, m, d] = t.split('-').map(Number);
  else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(t)) [d, m, y] = t.split('/').map(Number);
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function mascaraData(s) {
  const d = soDigitos(s).slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

export const dataBR = (chave) => (chave ? chave.split('-').reverse().join('/') : '');

/** Dois intervalos se sobrepõem? (instantes em ms ou ISO) */
export function sobrepoe(aIni, aFim, bIni, bFim) {
  return new Date(aIni) < new Date(bFim) && new Date(aFim) > new Date(bIni);
}

/** Saudação conforme a hora no fuso. */
export function saudacao(tz = FUSO_PADRAO) {
  const h = partes(new Date(), tz).h;
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
