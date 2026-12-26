// Ficha de anamnese: perguntas, formulário, leitura e alertas.
//  - SECOES: a cliente responde uma vez só, no cadastro.
//  - MODELO: a cliente escolhe a cada horário (formato, comprimento e cor).
//  - AVALIACAO: a manicure anota a cada atendimento (estado das unhas e Molde F1).
// Para mudar as perguntas, edite estas listas. Os ids ficam salvos nas respostas,
// então não troque o id de uma pergunta que já tem respostas guardadas.
import { esc } from './util.js';

const SN = ['Sim', 'Não'];
const FORMATOS = ['Quadrada', 'Oval', 'Amêndoa', 'Bailarina', 'Stiletto', 'Redonda'];
const COMPRIMENTOS = ['Curto', 'Médio', 'Longo'];

// contorno da unha em cada formato 
const PONTA = {
  Quadrada: 'M7 30V7.5C7 6.7 7.7 6 8.5 6h11c.8 0 1.5.7 1.5 1.5V30',
  Oval: 'M7 30V17C7 1.5 21 1.5 21 17V30',
  'Amêndoa': 'M7 30V20C7 13 10.5 6 14 3.5 17.5 6 21 13 21 20V30',
  Bailarina: 'M7 30V19L10 4.5h8L21 19V30',
  Stiletto: 'M7 30V21L14 2l7 19V30',
  Redonda: 'M7 30V16C7 7 21 7 21 16V30',
};
const desenho = (f) => (PONTA[f] ? `<svg class="unha" viewBox="4 0 20 38" aria-hidden="true"><path d="${PONTA[f]}C21 38 7 38 7 30Z"/></svg>` : '');

export const SECOES = [
  {
    id: 'saude',
    titulo: 'Histórico de saúde',
    texto: 'Essas respostas ajudam a manicure a cuidar de você com segurança.',
    perguntas: [
      { id: 'doenca', tipo: 'sn', texto: 'Você possui alguma doença diagnosticada?', detalhe: 'Qual?', alerta: 'Doença diagnosticada', nivel: 'medio' },
      { id: 'alergia', tipo: 'sn', texto: 'Possui alguma alergia?', detalhe: 'Qual?', alerta: 'Alergia', nivel: 'alto' },
      { id: 'diabetes', tipo: 'sn', texto: 'É diabética?', alerta: 'Diabetes', nivel: 'alto' },
      { id: 'gestante', tipo: 'sn', texto: 'Está grávida ou amamentando?', alerta: 'Gestação/amamentação', nivel: 'medio' },
      { id: 'medicamentos', tipo: 'sn', texto: 'Faz uso contínuo de medicamentos?', detalhe: 'Quais?', alerta: 'Remédio contínuo', nivel: 'medio' },
      { id: 'circulacao', tipo: 'sn', texto: 'Possui problemas de circulação?', alerta: 'Circulação', nivel: 'alto' },
      { id: 'micose', tipo: 'sn', texto: 'Já teve micoses nas unhas?', alerta: 'Micose nas unhas', nivel: 'medio' },
      { id: 'pele', tipo: 'sn', texto: 'Possui psoríase, dermatite ou outra doença de pele?', alerta: 'Doença de pele', nivel: 'alto' },
      { id: 'infeccao', tipo: 'sn', texto: 'Está com alguma infecção, inflamação ou ferimento nas mãos ou unhas?', alerta: 'Infecção ou ferimento', nivel: 'alto' },
    ],
  },
  {
    id: 'habitos',
    titulo: 'Hábitos',
    texto: 'Conte um pouco da sua rotina.',
    perguntas: [
      { id: 'roer', tipo: 'op', texto: 'Você rói as unhas?', opcoes: ['Nunca', 'Às vezes', 'Frequentemente'] },
      { id: 'quimicos', tipo: 'sn', texto: 'Trabalha com produtos químicos ou muito contato com água?' },
      { id: 'maos', tipo: 'sn', texto: 'Pratica atividades que exigem muito das mãos?' },
      { id: 'gel', tipo: 'sn', texto: 'Já utiliza alongamento em gel?', detalhe: 'Há quanto tempo?' },
      { id: 'rejeicao_gel', tipo: 'sn', texto: 'Já apresentou descolamento, alergia ou rejeição ao gel?', alerta: 'Reação ao gel', nivel: 'alto' },
    ],
  },
  {
    id: 'preferencias',
    titulo: 'Preferências',
    texto: 'Opcional. A cada horário você pode escolher diferente.',
    perguntas: [
      { id: 'formato', tipo: 'op', texto: 'Formato preferido', opcoes: FORMATOS, desenho, opcional: true },
      { id: 'comprimento', tipo: 'op', texto: 'Comprimento preferido', opcoes: COMPRIMENTOS, opcional: true },
      { id: 'cor', tipo: 'linha', texto: 'Cor favorita', opcional: true },
      { id: 'obs_pref', tipo: 'texto', texto: 'Observações sobre preferência', opcional: true },
    ],
  },
];

/** Modelo das unhas: muda a cada horário. Os ids são os mesmos da seção de preferências. */
export const MODELO = {
  id: 'modelo',
  titulo: 'Modelo das unhas',
  perguntas: [
    { id: 'formato', tipo: 'op', texto: 'Formato', opcoes: FORMATOS, desenho, opcional: true },
    { id: 'comprimento', tipo: 'op', texto: 'Comprimento', opcoes: COMPRIMENTOS, opcional: true },
    { id: 'cor', tipo: 'linha', texto: 'Cor', opcional: true },
  ],
};

/** Preenchida pela manicure a cada atendimento. */
export const AVALIACAO = [
  {
    id: 'unhas',
    titulo: 'Observação das unhas',
    perguntas: [
      { id: 'unhas', tipo: 'texto', linhas: 2, texto: 'Estado das unhas naturais', opcional: true },
      { id: 'cuticulas', tipo: 'texto', linhas: 2, texto: 'Cutículas', opcional: true },
      { id: 'gerais', tipo: 'texto', linhas: 3, texto: 'Observações gerais', opcional: true },
    ],
  },
  {
    id: 'molde',
    titulo: 'Molde F1: numeração',
    perguntas: [
      { id: 'molde', tipo: 'multi', texto: 'Tamanho que melhor se adapta às unhas', opcoes: ['00', ...Array.from({ length: 14 }, (_, n) => String(n))], numeros: true, opcional: true },
      { id: 'molde_obs', tipo: 'texto', linhas: 2, texto: 'Observações sobre o encaixe', opcional: true },
    ],
  },
];

/** Procedimentos da ficha, sugeridos na lista de serviços dos Ajustes. */
export const SERVICOS_FICHA = ['Molde F1', 'Molde russo', 'Blindagem', 'Esmaltação em gel', 'Pedicure premium', 'Reconstrução da unha do pé'];

/** Termo de ciência e autorização. Se mudar o texto, aumente a versão. */
export const TERMO_VERSAO = '1';
export const termos = (studio) => [
  { id: 'verdade', texto: 'Declaro que as informações fornecidas nesta ficha são verdadeiras e me comprometo a informar qualquer alteração em meu estado de saúde antes dos próximos atendimentos.' },
  { id: 'cuidados', texto: 'Estou ciente de que a durabilidade do alongamento depende dos cuidados recomendados pela profissional e que não é possível garantir resultados quando as orientações não forem seguidas.' },
  { id: 'autorizo', texto: 'Autorizo a realização do procedimento de Nail Design.' },
  { id: 'lgpd', texto: `Autorizo ${studio} a guardar estes dados, inclusive os de saúde, apenas para o meu atendimento. Posso pedir para apagar quando quiser.` },
];

// Perguntas da ficha anterior: não aparecem mais para a cliente, mas quem já
// respondeu continua com as respostas e os alertas de saúde visíveis no app.
const ANTIGAS = {
  id: 'antigas',
  titulo: 'Respostas da ficha anterior',
  perguntas: [
    { id: 'pressao', tipo: 'op', texto: 'Como é sua pressão?', opcoes: ['Normal', 'Alta', 'Baixa'], alertaEm: ['Alta', 'Baixa'], alerta: 'Pressão', nivel: 'medio', opcional: true },
    { id: 'coracao', tipo: 'sn', texto: 'Tem problema no coração ou usa marca-passo?', detalhe: 'Qual?', alerta: 'Cardíaco', nivel: 'alto', opcional: true },
    { id: 'anticoagulante', tipo: 'sn', texto: 'Usa anticoagulante ou AAS (aspirina) com frequência?', alerta: 'Anticoagulante: risco de sangramento', nivel: 'alto', opcional: true },
    {
      id: 'condicoes', tipo: 'multi', texto: 'Tem alguma destas condições?',
      opcoes: ['Epilepsia ou convulsões', 'Hemofilia ou sangra com facilidade', 'Cicatrização difícil', 'Doença de pele (psoríase, dermatite)', 'Tratamento de câncer', 'Doença na tireoide', 'Doença infectocontagiosa (ex.: hepatite)'],
      alerta: 'Condição de saúde', nivel: 'alto', opcional: true,
    },
    { id: 'encravada', tipo: 'op', texto: 'Tem unha encravada?', opcoes: ['Não', 'Nas mãos', 'Nos pés', 'Nos dois'], alertaEm: ['Nas mãos', 'Nos pés', 'Nos dois'], alerta: 'Unha encravada', nivel: 'medio', opcional: true },
    { id: 'reacao', tipo: 'sn', texto: 'Já teve reação a esmalte, gel, acrigel, cola ou removedor?', detalhe: 'Qual produto e o que aconteceu?', alerta: 'Reação a produto', nivel: 'alto', opcional: true },
    { id: 'sensibilidade', tipo: 'sn', texto: 'Sente dor ou sensibilidade nas unhas ou cutículas?', detalhe: 'Onde?', alerta: 'Sensibilidade', nivel: 'medio', opcional: true },
    { id: 'fracas', tipo: 'sn', texto: 'Suas unhas são fracas, quebradiças ou descascam?', opcional: true },
    { id: 'pes', tipo: 'sn', texto: 'Tem calos, rachaduras ou fissuras nos pés?', detalhe: 'Onde?', alerta: 'Pés: calos ou fissuras', nivel: 'medio', opcional: true },
    { id: 'cuticula', tipo: 'op', texto: 'Como prefere a cutícula?', opcoes: ['Retirar', 'Só empurrar', 'Tanto faz'], opcional: true },
    { id: 'obs', tipo: 'texto', texto: 'Algo mais que a manicure deva saber?', opcional: true },
  ],
};
const PERGUNTAS = [...SECOES, ANTIGAS].flatMap((s) => s.perguntas);

const vazio = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);

/** Passa respostas da ficha anterior para as opções de hoje, sem perder informação. */
export function atualizar(resp) {
  const r = { ...(resp || {}) };
  if (r.gestante === 'Grávida' || r.gestante === 'Amamentando') { r.gestante_det = r.gestante; r.gestante = 'Sim'; }
  if (r.micose === 'Nunca tive') r.micose = 'Não';
  if (r.micose === 'Já tive') r.micose = 'Sim';
  if (r.micose === 'Tenho agora') { r.micose = 'Sim'; r.micose_det = 'Tem agora'; }
  if (r.formato === 'Amendoada') r.formato = 'Amêndoa';
  if (r.formato && !FORMATOS.includes(r.formato)) delete r.formato;
  return r;
}

/** Só o que a manicure já respondeu na ficha anterior (para mostrar e editar). */
function secoesDe(r) {
  const antigas = ANTIGAS.perguntas.filter((p) => !vazio(r[p.id]));
  return antigas.length ? [...SECOES, { ...ANTIGAS, perguntas: antigas }] : SECOES;
}

/** Junta as respostas novas com o que não aparece no formulário (dados, termo, detalhes antigos). */
export function juntar(antes, novas) {
  const a = atualizar(antes), r = { ...novas };
  for (const k of ['profissao', 'endereco', 'termo']) if (!vazio(a[k]) && !(k in r)) r[k] = a[k];
  for (const p of PERGUNTAS) if (!p.detalhe && a[p.id + '_det'] && r[p.id] === a[p.id]) r[p.id + '_det'] = a[p.id + '_det'];
  return r;
}

/** {formato, comprimento, cor} limpos, só com o que foi preenchido. */
export function modeloDe(r) {
  const a = atualizar(r), m = {};
  for (const p of MODELO.perguntas) {
    const v = typeof a[p.id] === 'string' ? a[p.id].trim().slice(0, 80) : '';
    if (v && (!p.opcoes || p.opcoes.includes(v))) m[p.id] = v;
  }
  return m;
}
/** "Amêndoa · Médio · Nude rosado" */
export const modeloTexto = (r) => Object.values(modeloDe(r)).join(' · ');
export const temAvaliacao = (v) => !!v && AVALIACAO.some((s) => s.perguntas.some((p) => !vazio(v[p.id])));

/** Alertas de saúde a partir das respostas: [{rotulo, detalhe, nivel}] */
export function alertas(resp) {
  const r = atualizar(resp);
  const out = [];
  for (const p of PERGUNTAS) {
    if (!p.alerta) continue;
    const v = r[p.id];
    let ativo = false, detalhe = r[p.id + '_det'] || '';
    if (p.tipo === 'sn') ativo = v === 'Sim';
    else if (p.tipo === 'op') { ativo = (p.alertaEm || []).includes(v); if (ativo && !detalhe) detalhe = v; }
    else if (p.tipo === 'multi') { ativo = Array.isArray(v) && v.length > 0; if (ativo) detalhe = v.join(', '); }
    if (ativo) out.push({ id: p.id, rotulo: p.alerta, detalhe, nivel: p.nivel || 'medio' });
  }
  return out.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'alto' ? -1 : 1));
}

const SO_DADOS = new Set(['profissao', 'endereco', 'termo']);
export const temFicha = (r) => !!r && Object.keys(r).some((k) => !SO_DADOS.has(k) && !vazio(r[k]));

// ---------- formulário ----------
function perguntaHTML(p, r, pre) {
  const nome = `${pre}${p.id}`;
  const v = r[p.id];
  let campo = '';
  if (p.tipo === 'sn' || p.tipo === 'op') {
    const ops = p.tipo === 'sn' ? SN : p.opcoes;
    campo = `<div class="pills ${p.desenho ? 'desenhos' : ''}" role="radiogroup" aria-label="${esc(p.texto)}">${ops.map((o, i) => `
      <input type="radio" class="sr" id="${nome}-${i}" name="${nome}" value="${esc(o)}" ${v === o ? 'checked' : ''}>
      <label for="${nome}-${i}">${p.desenho ? p.desenho(o) : ''}${esc(o)}</label>`).join('')}</div>`;
  } else if (p.tipo === 'multi') {
    const sel = Array.isArray(v) ? v : [];
    campo = `<div class="pills multi ${p.numeros ? 'numeros' : ''}">${p.opcoes.map((o, i) => `
      <input type="checkbox" class="sr" id="${nome}-${i}" name="${nome}" value="${esc(o)}" ${sel.includes(o) ? 'checked' : ''}>
      <label for="${nome}-${i}">${esc(o)}</label>`).join('')}</div>`;
  } else {
    campo = p.tipo === 'linha'
      ? `<input type="text" id="${nome}" name="${nome}" maxlength="80" value="${esc(v || '')}" aria-label="${esc(p.texto)}">`
      : `<textarea id="${nome}" name="${nome}" rows="${p.linhas || 3}" maxlength="600" aria-label="${esc(p.texto)}">${esc(v || '')}</textarea>`;
  }
  const det = p.detalhe ? `
    <div class="det" data-det="${p.id}" ${v === 'Sim' ? '' : 'hidden'}>
      <input type="text" id="${nome}_det" name="${nome}_det" maxlength="200" placeholder="${esc(p.detalhe)}" value="${esc(r[p.id + '_det'] || '')}" aria-label="${esc(p.detalhe)}">
    </div>` : '';
  return `<fieldset class="q" data-q="${p.id}" ${p.opcional ? 'data-opcional' : ''}>
    <legend>${esc(p.texto)}${p.opcional ? ' <span class="opc">opcional</span>' : ''}</legend>
    ${campo}${det}
    <p class="erro-q" hidden>Responda esta pergunta</p>
  </fieldset>`;
}

/** HTML de uma seção, de uma lista de seções ou da ficha inteira (com as respostas da ficha anterior, se houver). */
export function formHTML(resp, { secaoId, secoes, prefixo = 'an-' } = {}) {
  const r = atualizar(resp);
  const lista = secoes || (secaoId ? SECOES.filter((s) => s.id === secaoId) : secoesDe(r));
  return lista.map((s) => `
    <section class="secao-ficha" data-secao="${s.id}">
      <h3>${esc(s.titulo)}</h3>
      ${s.texto ? `<p class="sub">${esc(s.texto)}</p>` : ''}
      ${s.perguntas.map((p) => perguntaHTML(p, r, prefixo)).join('')}
    </section>`).join('');
}

/** Liga o comportamento "mostrar detalhe quando responder Sim". */
export function ligarForm(raiz, prefixo = 'an-') {
  raiz.addEventListener('change', (e) => {
    const nome = e.target.name || '';
    if (!nome.startsWith(prefixo)) return;
    const id = nome.slice(prefixo.length);
    const q = raiz.querySelector(`[data-q="${id}"]`);
    if (q) { q.classList.remove('falta'); q.querySelector('.erro-q')?.setAttribute('hidden', ''); }
    const det = raiz.querySelector(`[data-det="${id}"]`);
    if (det) {
      det.hidden = e.target.value !== 'Sim';
      if (!det.hidden) det.querySelector('input')?.focus();
    }
  });
  // pergunta opcional: tocar de novo na opção marcada desmarca
  let antes = null;
  const marcada = (e) => {
    const l = e.target.closest('[data-opcional] .pills label');
    const i = l && raiz.querySelector(`#${CSS.escape(l.htmlFor)}`);
    antes = i?.type === 'radio' && i.checked ? i : null;
  };
  raiz.addEventListener('pointerdown', marcada);
  raiz.addEventListener('click', (e) => {
    if (e.target !== antes) return;
    antes.checked = false;
    antes.dispatchEvent(new Event('change', { bubbles: true }));
    antes = null;
  });
}

/** Lê as respostas das perguntas que estão na tela. Retorna {respostas, faltando}. */
export function lerForm(raiz, { secaoId, secoes, prefixo = 'an-' } = {}) {
  const respostas = {}, faltando = [];
  for (const s of secoes || [...SECOES, ANTIGAS]) {
    if (secaoId && s.id !== secaoId) continue;
    for (const p of s.perguntas) {
      if (!raiz.querySelector(`[data-q="${p.id}"]`)) continue;
      const nome = prefixo + p.id;
      let v;
      if (p.tipo === 'multi') v = [...raiz.querySelectorAll(`input[name="${nome}"]:checked`)].map((i) => i.value);
      else if (p.tipo === 'texto' || p.tipo === 'linha') v = (raiz.querySelector(`[name="${nome}"]`)?.value || '').trim();
      else v = raiz.querySelector(`input[name="${nome}"]:checked`)?.value || '';
      if (!vazio(v)) respostas[p.id] = v;
      if (p.detalhe && v === 'Sim') {
        const d = (raiz.querySelector(`[name="${nome}_det"]`)?.value || '').trim();
        if (d) respostas[p.id + '_det'] = d;
      }
      if (!p.opcional && vazio(v)) faltando.push(p.id);
    }
  }
  return { respostas, faltando };
}

/** Destaca perguntas obrigatórias sem resposta e rola até a primeira. */
export function marcarFaltando(raiz, ids) {
  ids.forEach((id, i) => {
    const q = raiz.querySelector(`[data-q="${id}"]`);
    if (!q) return;
    q.classList.add('falta');
    q.querySelector('.erro-q')?.removeAttribute('hidden');
    if (i === 0) q.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

// ---------- leitura (app da manicure) ----------
export function resumoHTML(resp, secoes) {
  const r = atualizar(resp);
  if (!secoes && !temFicha(r)) return '<p class="vazio-txt">Ficha ainda não preenchida.</p>';
  const ativos = new Set(secoes ? [] : alertas(r).map((a) => a.id));
  return (secoes || secoesDe(r)).map((s) => {
    const linhas = s.perguntas.map((p) => {
      let v = r[p.id];
      if (vazio(v)) return '';
      if (Array.isArray(v)) v = v.join(', ');
      const det = r[p.id + '_det'];
      return `<div class="resp ${ativos.has(p.id) ? 'alerta' : ''}">
        <dt>${esc(p.texto)}</dt>
        <dd>${esc(v)}${det ? ` <span class="det-txt">— ${esc(det)}</span>` : ''}</dd>
      </div>`;
    }).join('');
    return linhas ? `<section class="resumo-secao"><h4>${esc(s.titulo)}</h4><dl>${linhas}</dl></section>` : '';
  }).join('');
}
