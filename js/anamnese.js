// Ficha de anamnese: perguntas, formulário, leitura e alertas.
// Para mudar as perguntas, edite SECOES. Os ids ficam salvos nas respostas,
// então não troque o id de uma pergunta que já tem respostas guardadas.
import { esc } from './util.js';

const SN = ['Sim', 'Não'];

export const SECOES = [
  {
    id: 'saude',
    titulo: 'Sua saúde',
    texto: 'Essas respostas ajudam a manicure a cuidar de você com segurança.',
    perguntas: [
      { id: 'diabetes', tipo: 'sn', texto: 'Você tem diabetes?', detalhe: 'Tipo e se está controlada', alerta: 'Diabetes', nivel: 'alto' },
      { id: 'alergia', tipo: 'sn', texto: 'Tem alguma alergia? (remédios, cosméticos, esmalte, acetona, látex, metais)', detalhe: 'Quais?', alerta: 'Alergia', nivel: 'alto' },
      { id: 'circulacao', tipo: 'sn', texto: 'Tem problema de circulação, varizes ou já teve trombose?', detalhe: 'Qual?', alerta: 'Circulação', nivel: 'alto' },
      { id: 'pressao', tipo: 'op', texto: 'Como é sua pressão?', opcoes: ['Normal', 'Alta', 'Baixa'], alertaEm: ['Alta', 'Baixa'], alerta: 'Pressão', nivel: 'medio' },
      { id: 'coracao', tipo: 'sn', texto: 'Tem problema no coração ou usa marca-passo?', detalhe: 'Qual?', alerta: 'Cardíaco', nivel: 'alto' },
      { id: 'anticoagulante', tipo: 'sn', texto: 'Usa anticoagulante ou AAS (aspirina) com frequência?', alerta: 'Anticoagulante: risco de sangramento', nivel: 'alto' },
      { id: 'medicamentos', tipo: 'sn', texto: 'Usa algum outro remédio de uso contínuo?', detalhe: 'Quais?', alerta: 'Remédio contínuo', nivel: 'medio' },
      { id: 'gestante', tipo: 'op', texto: 'Está grávida ou amamentando?', opcoes: ['Não', 'Grávida', 'Amamentando'], alertaEm: ['Grávida', 'Amamentando'], alerta: 'Gestação/amamentação', nivel: 'medio' },
      {
        id: 'condicoes', tipo: 'multi', texto: 'Tem alguma destas condições? Marque se houver.',
        opcoes: ['Epilepsia ou convulsões', 'Hemofilia ou sangra com facilidade', 'Cicatrização difícil', 'Doença de pele (psoríase, dermatite)', 'Tratamento de câncer', 'Doença na tireoide', 'Doença infectocontagiosa (ex.: hepatite)'],
        alerta: 'Condição de saúde', nivel: 'alto', opcional: true,
      },
    ],
  },
  {
    id: 'unhas',
    titulo: 'Unhas e pés',
    texto: 'Conte como estão suas unhas hoje.',
    perguntas: [
      { id: 'micose', tipo: 'op', texto: 'Tem ou já teve micose (fungo) nas unhas?', opcoes: ['Nunca tive', 'Já tive', 'Tenho agora'], alertaEm: ['Tenho agora'], alerta: 'Micose atual', nivel: 'alto' },
      { id: 'encravada', tipo: 'op', texto: 'Tem unha encravada?', opcoes: ['Não', 'Nas mãos', 'Nos pés', 'Nos dois'], alertaEm: ['Nas mãos', 'Nos pés', 'Nos dois'], alerta: 'Unha encravada', nivel: 'medio' },
      { id: 'reacao', tipo: 'sn', texto: 'Já teve reação a esmalte, gel, acrigel, cola ou removedor?', detalhe: 'Qual produto e o que aconteceu?', alerta: 'Reação a produto', nivel: 'alto' },
      { id: 'sensibilidade', tipo: 'sn', texto: 'Sente dor ou sensibilidade nas unhas ou cutículas?', detalhe: 'Onde?', alerta: 'Sensibilidade', nivel: 'medio' },
      { id: 'fracas', tipo: 'sn', texto: 'Suas unhas são fracas, quebradiças ou descascam?' },
      { id: 'pes', tipo: 'sn', texto: 'Tem calos, rachaduras ou fissuras nos pés?', detalhe: 'Onde?', alerta: 'Pés: calos ou fissuras', nivel: 'medio' },
    ],
  },
  {
    id: 'preferencias',
    titulo: 'Suas preferências',
    texto: 'Opcional, mas ajuda a acertar de primeira.',
    perguntas: [
      { id: 'cuticula', tipo: 'op', texto: 'Como prefere a cutícula?', opcoes: ['Retirar', 'Só empurrar', 'Tanto faz'], opcional: true },
      { id: 'formato', tipo: 'op', texto: 'Formato de unha preferido', opcoes: ['Quadrada', 'Redonda', 'Oval', 'Amendoada', 'Bailarina', 'Stiletto', 'Tanto faz'], opcional: true },
      { id: 'obs', tipo: 'texto', texto: 'Algo mais que a manicure deva saber? (cirurgia recente, medo, preferência)', opcional: true },
    ],
  },
];

export const PERGUNTAS = SECOES.flatMap((s) => s.perguntas);

const vazio = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);

/** Alertas de saúde a partir das respostas: [{rotulo, detalhe, nivel}] */
export function alertas(r = {}) {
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

export const temFicha = (r) => !!r && Object.keys(r).some((k) => !vazio(r[k]));

// ---------- formulário ----------
function perguntaHTML(p, r, pre) {
  const nome = `${pre}${p.id}`;
  const v = r[p.id];
  let campo = '';
  if (p.tipo === 'sn' || p.tipo === 'op') {
    const ops = p.tipo === 'sn' ? SN : p.opcoes;
    campo = `<div class="pills" role="radiogroup">${ops.map((o, i) => `
      <input type="radio" class="sr" id="${nome}-${i}" name="${nome}" value="${esc(o)}" ${v === o ? 'checked' : ''}>
      <label for="${nome}-${i}">${esc(o)}</label>`).join('')}</div>`;
  } else if (p.tipo === 'multi') {
    const sel = Array.isArray(v) ? v : [];
    campo = `<div class="pills multi">${p.opcoes.map((o, i) => `
      <input type="checkbox" class="sr" id="${nome}-${i}" name="${nome}" value="${esc(o)}" ${sel.includes(o) ? 'checked' : ''}>
      <label for="${nome}-${i}">${esc(o)}</label>`).join('')}</div>`;
  } else {
    campo = `<textarea id="${nome}" name="${nome}" rows="3" maxlength="600">${esc(v || '')}</textarea>`;
  }
  const det = p.detalhe ? `
    <div class="det" data-det="${p.id}" ${v === 'Sim' ? '' : 'hidden'}>
      <input type="text" id="${nome}_det" name="${nome}_det" maxlength="200" placeholder="${esc(p.detalhe)}" value="${esc(r[p.id + '_det'] || '')}" aria-label="${esc(p.detalhe)}">
    </div>` : '';
  return `<fieldset class="q" data-q="${p.id}">
    <legend>${esc(p.texto)}${p.opcional ? ' <span class="opc">opcional</span>' : ''}</legend>
    ${campo}${det}
    <p class="erro-q" hidden>Responda esta pergunta</p>
  </fieldset>`;
}

/** HTML de uma seção (ou de todas, se secaoId for omitido). */
export function formHTML(r = {}, { secaoId, prefixo = 'an-' } = {}) {
  return SECOES.filter((s) => !secaoId || s.id === secaoId).map((s) => `
    <section class="secao-ficha" data-secao="${s.id}">
      <h3>${esc(s.titulo)}</h3>
      <p class="sub">${esc(s.texto)}</p>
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
}

/** Lê as respostas de uma seção (ou de todas). Retorna {respostas, faltando}. */
export function lerForm(raiz, { secaoId, prefixo = 'an-' } = {}) {
  const respostas = {}, faltando = [];
  for (const s of SECOES) {
    if (secaoId && s.id !== secaoId) continue;
    for (const p of s.perguntas) {
      const nome = prefixo + p.id;
      let v;
      if (p.tipo === 'multi') v = [...raiz.querySelectorAll(`input[name="${nome}"]:checked`)].map((i) => i.value);
      else if (p.tipo === 'texto') v = (raiz.querySelector(`[name="${nome}"]`)?.value || '').trim();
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
export function resumoHTML(r = {}) {
  if (!temFicha(r)) return '<p class="vazio-txt">Ficha ainda não preenchida.</p>';
  const ativos = new Set(alertas(r).map((a) => a.id));
  return SECOES.map((s) => {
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
