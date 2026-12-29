// Peças de tela compartilhadas: ícones, avisos, folhas (modais), confirmação e calendário.
import { esc, gradeMes, nomeMes } from './util.js';

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

const P = {
  hoje: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  agenda: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clientes: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  ajustes: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  sino: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  whats: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alerta: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  esq: '<path d="m15 18-6-6 6-6"/>',
  dir: '<path d="m9 18 6-6-6-6"/>',
  voltar: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  copiar: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  lixo: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  editar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  busca: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  nota: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  usuario: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  compartilhar: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  bloquear: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  pin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  celular: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  coracao: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  // símbolo em traço (acompanha a cor do tema): vidrinho de esmalte com as camadas
  marca: '<rect x="7.8" y="1.8" width="8.4" height="2.9" rx=".9"/><path d="M6.6 7.4c0-1.7.9-2.7 2.4-2.7h6c1.5 0 2.4 1 2.4 2.7v10.7c0 2.7-2.2 4.1-5.4 4.1s-5.4-1.4-5.4-4.1z"/><path d="M6.6 11.6c1.9-1.1 3.6-.9 5.4 0s3.5 1.1 5.4 0M6.6 16.2c1.9-1.1 3.6-.9 5.4 0s3.5 1.1 5.4 0"/>',
  engrenagem: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  paleta: '<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2.2a1.8 1.8 0 0 0-1.3 3c.9 1 .4 3-2.5 3z"/><path d="M7.5 10.5h.01M12 7h.01M16.5 10.5h.01"/>',
  olho: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  esmalte: '<path d="M9 2h6v5H9z"/><path d="M7.5 7h9a1.5 1.5 0 0 1 1.5 1.5V20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8.5A1.5 1.5 0 0 1 7.5 7z"/><path d="M9 12v6"/>',
};

export function icone(nome, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[nome] || ''}</svg>`;
}

/** Ícone do MaHarmonie, com as cores originais (não muda com o tema). */
export const simbolo = (lado) => `<img class="simbolo" src="icons/maharmonie.svg" alt="" width="${lado}" height="${lado}">`;

// ---------- aviso rápido (toast) ----------
let caixaToast;
export function toast(msg, { tipo = '', acao, ms = 4200 } = {}) {
  if (!caixaToast) {
    caixaToast = document.createElement('div');
    caixaToast.className = 'toasts';
    caixaToast.setAttribute('role', 'status');
    caixaToast.setAttribute('aria-live', 'polite');
    document.body.appendChild(caixaToast);
  }
  const t = document.createElement('div');
  t.className = `toast ${tipo}`;
  t.innerHTML = `<span>${esc(msg)}</span>${acao ? `<button type="button">${esc(acao.texto)}</button>` : ''}`;
  if (acao) t.querySelector('button').onclick = () => { acao.fn(); t.remove(); };
  caixaToast.appendChild(t);
  setTimeout(() => t.classList.add('sai'), ms);
  setTimeout(() => t.remove(), ms + 400);
  return t;
}

// ---------- folha (modal que sobe do rodapé no celular) ----------
const pilha = [];
export function abrirFolha({ titulo = '', corpo = '', rodape = '', classe = '', aoFechar } = {}) {
  const fundo = document.createElement('div');
  fundo.className = 'folha-fundo';
  fundo.innerHTML = `
    <div class="folha ${classe}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <header class="folha-topo">
        <h2>${esc(titulo)}</h2>
        <button type="button" class="btn-icone" data-fechar aria-label="Fechar">${icone('x')}</button>
      </header>
      <div class="folha-corpo">${corpo}</div>
      ${rodape ? `<footer class="folha-rodape">${rodape}</footer>` : ''}
    </div>`;
  const anterior = document.activeElement;
  const folha = fundo.firstElementChild;
  let fechada = false;
  const fechar = (valor) => {
    if (fechada) return;
    fechada = true;
    fundo.classList.add('sai');
    pilha.splice(pilha.indexOf(api), 1);
    setTimeout(() => fundo.remove(), 180);
    if (!pilha.length) document.documentElement.classList.remove('travado');
    anterior?.focus?.({ preventScroll: true });
    aoFechar?.(valor);
  };
  const api = { el: folha, fundo, fechar, corpo: folha.querySelector('.folha-corpo') };
  fundo.addEventListener('click', (e) => {
    if (e.target === fundo || e.target.closest('[data-fechar]')) fechar();
  });
  document.body.appendChild(fundo);
  document.documentElement.classList.add('travado');
  pilha.push(api);
  requestAnimationFrame(() => {
    fundo.classList.add('aberta');
    (folha.querySelector('[autofocus]') || folha.querySelector('.folha-topo button'))?.focus({ preventScroll: true });
  });
  return api;
}

export function fecharTodasFolhas() {
  [...pilha].reverse().forEach((f) => f.fechar());
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && pilha.length) pilha[pilha.length - 1].fechar();
});

// ---------- erro no próprio campo ----------
export const VAZIO = 'Preencha este campo para continuar.';
/** Mostra o erro embaixo do campo e leva a pessoa até ele. Some quando ela mexe no campo. */
export function erroCampo(campo, texto = VAZIO) {
  const caixa = campo.closest('.campo') || campo.parentElement;
  limparErros(caixa);
  const p = document.createElement('small');
  p.className = 'erro-campo';
  p.setAttribute('role', 'alert');
  p.textContent = texto;
  caixa.append(p);
  campo.setAttribute('aria-invalid', 'true');
  campo.focus({ preventScroll: true });
  caixa.scrollIntoView({ block: 'center', behavior: 'smooth' });
  campo.addEventListener('input', () => limparErros(caixa), { once: true });
}
export function limparErros(caixa) {
  $$('.erro-campo', caixa).forEach((e) => e.remove());
  $$('[aria-invalid]', caixa).forEach((e) => e.removeAttribute('aria-invalid'));
}

/** Substitui o confirm() do navegador (bloqueado em alguns lugares). */
export function confirmar({ titulo = 'Tem certeza?', texto = '', ok = 'Confirmar', cancelar = 'Voltar', perigo = false } = {}) {
  return new Promise((resolve) => {
    const f = abrirFolha({
      titulo,
      classe: 'pequena',
      corpo: texto ? `<p>${esc(texto)}</p>` : '',
      rodape: `<button type="button" class="btn sec" data-r="0">${esc(cancelar)}</button>
               <button type="button" class="btn ${perigo ? 'perigo' : ''}" data-r="1" autofocus>${esc(ok)}</button>`,
      aoFechar: (v) => resolve(v === true),
    });
    f.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b) f.fechar(b.dataset.r === '1');
    });
  });
}

/** Coloca o botão em estado "carregando" enquanto a promessa roda. */
export async function comCarregando(botao, fn) {
  if (!botao) return fn();
  const txt = botao.innerHTML;
  botao.disabled = true;
  botao.classList.add('carregando');
  try { return await fn(); } finally {
    botao.disabled = false;
    botao.classList.remove('carregando');
    botao.innerHTML = txt;
  }
}

export const carregandoHTML = (txt = 'Carregando…') => `<div class="carregando-bloco"><span class="roda"></span>${esc(txt)}</div>`;

// ---------- calendário mensal ----------
/**
 * info[chave] = { livres, ocupados }
 * modo 'cliente': só dias com horário livre são clicáveis.
 */
export function calendarioHTML({ ano, mes, info = {}, selecionado, hoje, modo = 'manicure', podeVoltar = true, podeAvancar = true }) {
  const cel = gradeMes(ano, mes);
  const dias = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  return `<div class="cal" data-ano="${ano}" data-mes="${mes}">
    <div class="cal-topo">
      <button type="button" class="btn-icone" data-acao="mes-ant" aria-label="Mês anterior" ${podeVoltar ? '' : 'disabled'}>${icone('esq')}</button>
      <strong class="cal-mes">${esc(nomeMes(ano, mes))}</strong>
      <button type="button" class="btn-icone" data-acao="mes-prox" aria-label="Próximo mês" ${podeAvancar ? '' : 'disabled'}>${icone('dir')}</button>
    </div>
    <div class="cal-grade" role="grid">
      ${dias.map((d) => `<span class="cal-dsem" aria-hidden="true">${d}</span>`).join('')}
      ${cel.map((c) => {
        if (!c) return '<span class="cal-vazio"></span>';
        const i = info[c] || {};
        const livres = i.livres || 0, ocup = i.ocupados || 0;
        const passado = hoje && c < hoje;
        const cls = ['cal-dia',
          c === hoje && 'hoje', c === selecionado && 'sel', passado && 'passado',
          livres && 'tem-livre', ocup && 'tem-ocup', !livres && ocup && 'lotado'].filter(Boolean).join(' ');
        const off = modo === 'cliente' && (!livres || passado);
        const rotulo = `${+c.slice(8)}${livres ? `, ${livres} livre${livres > 1 ? 's' : ''}` : ''}${ocup ? `, ${ocup} agendado${ocup > 1 ? 's' : ''}` : ''}`;
        const marcas = modo === 'cliente' ? '' :
          `<span class="cal-marcas">${'<i class="m-ocup"></i>'.repeat(Math.min(ocup, 4))}${'<i class="m-livre"></i>'.repeat(Math.min(livres, Math.max(0, 4 - Math.min(ocup, 4))))}</span>`;
        return `<button type="button" class="${cls}" data-dia="${c}" aria-label="${esc(rotulo)}" ${off ? 'disabled' : ''} ${c === selecionado ? 'aria-pressed="true"' : ''}>
          <span class="cal-num">${+c.slice(8)}</span>${marcas}
        </button>`;
      }).join('')}
    </div>
  </div>`;
}
