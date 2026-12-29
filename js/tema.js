// Aparência: 6 layouts prontos, 8 combinações de cores e 8 tipografias.
// As cores e os layouts ficam em css/temas.css; aqui ficam os nomes, as fontes e a aplicação.
// Para acrescentar uma opção: crie o bloco em css/temas.css e uma linha na lista abaixo.
import { icone, simbolo } from './ui.js';
import { esc, duracaoTexto } from './util.js';

export const CORES = [
  { id: 'branco-dourado', nome: 'Branco e dourado' },
  { id: 'creme-dourado', nome: 'Creme e dourado' },
  { id: 'ouro-rose', nome: 'Ouro rosé' },
  { id: 'preto-dourado', nome: 'Preto e dourado' },
  { id: 'madeira', nome: 'Madeira rústica' },
  { id: 'pedra', nome: 'Pedra rústica' },
  { id: 'vinho', nome: 'Vinho' },
  { id: 'vinho-rosado', nome: 'Vinho rosado' },
];

// "fontes" vai direto para o Google Fonts
export const LETRAS = [
  { id: 'classica', nome: 'Clássica', par: 'Playfair Display e DM Sans', fontes: ['Playfair+Display:wght@500;600', 'DM+Sans:wght@400;500;600;700'] },
  { id: 'delicada', nome: 'Delicada', par: 'Cormorant Garamond e Mulish', fontes: ['Cormorant+Garamond:wght@500;600;700', 'Mulish:wght@400;500;600;700'] },
  { id: 'serena', nome: 'Serena', par: 'Marcellus e Nunito Sans', fontes: ['Marcellus', 'Nunito+Sans:wght@400;500;600;700'] },
  { id: 'nobre', nome: 'Nobre', par: 'Cinzel e Lato', fontes: ['Cinzel:wght@500;600', 'Lato:wght@400;700'] },
  { id: 'editorial', nome: 'Editorial', par: 'Bodoni Moda e Jost', fontes: ['Bodoni+Moda:wght@500;600', 'Jost:wght@400;500;600;700'] },
  { id: 'acolhedora', nome: 'Acolhedora', par: 'Fraunces e DM Sans', fontes: ['Fraunces:wght@500;600', 'DM+Sans:wght@400;500;600;700'] },
  { id: 'leve', nome: 'Leve', par: 'Josefin Sans e Open Sans', fontes: ['Josefin+Sans:wght@500;600', 'Open+Sans:wght@400;500;600;700'] },
  { id: 'moderna', nome: 'Moderna', par: 'Poppins', fontes: ['Poppins:wght@400;500;600;700'] },
];

// Cada layout já vem com a cor e a letra que mais combinam; a manicure pode trocar as duas.
export const ESTILOS = [
  { id: 'estudio', nome: 'Estúdio', texto: 'Claro e centralizado, com linhas finas.', cores: 'branco-dourado', letras: 'classica' },
  { id: 'atelie', nome: 'Ateliê', texto: 'Título grande à esquerda, cantos retos.', cores: 'creme-dourado', letras: 'delicada' },
  { id: 'petala', nome: 'Pétala', texto: 'Tudo arredondado e suave.', cores: 'ouro-rose', letras: 'serena' },
  { id: 'noite', nome: 'Noite', texto: 'Topo alto e marcante, com o símbolo grande.', cores: 'preto-dourado', letras: 'nobre' },
  { id: 'moldura', nome: 'Moldura', texto: 'Topo com moldura, como uma placa.', cores: 'madeira', letras: 'editorial' },
  { id: 'faixa', nome: 'Faixa', texto: 'Faixa de cor com o cartão por cima.', cores: 'vinho', letras: 'acolhedora' },
];

export const PADRAO = { estilo: 'estudio', cores: 'branco-dourado', letras: 'classica' };
const valido = (lista, id, reserva) => (lista.some((x) => x.id === id) ? id : reserva);

/** Aceita só opções que existem; o que faltar ou estiver errado vira o padrão. */
export function normalizarAparencia(a) {
  const v = a && typeof a === 'object' ? a : {};
  return {
    estilo: valido(ESTILOS, v.estilo, PADRAO.estilo),
    cores: valido(CORES, v.cores, PADRAO.cores),
    letras: valido(LETRAS, v.letras, PADRAO.letras),
  };
}

const carregadas = new Set(['classica']); // a padrão já vem no HTML
export function carregarLetras(id) {
  const l = LETRAS.find((x) => x.id === id);
  if (!l || carregadas.has(id)) return;
  carregadas.add(id);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${l.fontes.map((f) => 'family=' + f).join('&')}&display=swap`;
  document.head.append(link);
}

/** Aplica a aparência na página inteira e guarda para a próxima abertura (evita piscar). */
export function aplicarAparencia(a, chave = '') {
  const v = normalizarAparencia(a);
  const html = document.documentElement;
  html.dataset.estilo = v.estilo;
  html.dataset.cores = v.cores;
  html.dataset.letras = v.letras;
  carregarLetras(v.letras);
  const site = document.querySelector('#raiz > .site');
  if (site) site.dataset.estilo = v.estilo;
  const cor = getComputedStyle(html).getPropertyValue('--barra').trim();
  if (cor) document.querySelector('meta[name=theme-color]')?.setAttribute('content', cor);
  if (chave) { try { localStorage.setItem(chave, JSON.stringify(v)); } catch { /* sem armazenamento */ } }
  return v;
}

export function guardada(chave) {
  try { return JSON.parse(localStorage.getItem(chave)); } catch { return null; }
}
/** Usa a última aparência guardada enquanto os dados não chegam. */
export function aplicarGuardada(chave) {
  const g = guardada(chave);
  if (g) aplicarAparencia(g);
}

/** Topo do site da cliente (o mesmo no site e na prévia da tela Aparência). */
export function topoSiteHTML(p) {
  return `<header class="site-topo">
    <div class="site-topo-in">
      <span class="site-marca">${simbolo(64)}</span>
      <div class="site-nome">
        <h1>${esc(p.nome)}</h1>
        ${p.bio ? `<p class="site-bio">${esc(p.bio)}</p>` : ''}
      </div>
      <p class="site-info">
        ${p.endereco ? `<span>${icone('pin')}${esc(p.endereco)}</span>` : ''}
        <span>${icone('hoje')}Atendimentos de ${esc(duracaoTexto(p.duracao_padrao || 180))}</span>
      </p>
    </div>
  </header>`;
}

/** Barra "1. Serviço · 2. Dia e hora · 3. Seus dados". */
export function passosHTML(nomes, atual) {
  return `<ol class="passos" aria-label="Passo ${atual} de ${nomes.length}">${nomes.map((n, i) => {
    const k = i + 1;
    return `<li class="${k < atual ? 'feito' : k === atual ? 'atual' : ''}" ${k === atual ? 'aria-current="step"' : ''}><i>${k < atual ? icone('check') : k}</i><span>${esc(n)}</span></li>`;
  }).join('')}</ol>`;
}

/** Uma tela de exemplo do site, com os dados da própria manicure (miniaturas e "Ver prévia"). */
export function siteExemploHTML(p, estilo) {
  const servicos = (p.servicos || []).length ? p.servicos : ['Manicure', 'Pedicure'];
  return `<div class="site" data-estilo="${esc(estilo)}" aria-hidden="true">
    ${topoSiteHTML(p)}
    <div class="site-corpo"><section class="cartao">
      ${passosHTML(['Serviço', 'Dia e hora', 'Seus dados'], 1)}
      <h2>Agende seu horário</h2>
      <div class="lista-serv">${servicos.slice(0, 3).map((s, i) => `<span class="serv"><input type="radio" tabindex="-1" ${i ? '' : 'checked'}>${esc(s)}</span>`).join('')}</div>
      <div class="acoes-col"><span class="btn largo">Continuar</span></div>
    </section></div>
  </div>`;
}
/** Atributos que ligam cores, letras e formas num pedaço da tela. */
export const atributosTema = (a) => `data-estilo="${esc(a.estilo)}" data-cores="${esc(a.cores)}" data-letras="${esc(a.letras)}"`;
export const nomeDe = (lista, id) => lista.find((x) => x.id === id)?.nome || '';
