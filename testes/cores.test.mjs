// Confere o contraste de todas as combinações de cores (mínimo 4,5 para texto, 3 para ícones de ação).
// Uso: node testes/cores.test.mjs
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../css/temas.css', import.meta.url), 'utf8');
const vars = (b) => Object.fromEntries([...b.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const claras = vars(css.match(/^:root, \[data-cores\] \{([^}]+)\}/m)[1]);
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PARES = [
  ...['ink', 'ink2', 'acento'].flatMap((t) => ['bg', 'sup', 'sup2'].map((f) => [t, f])),
  ['primaria-txt', 'primaria'], ['faixa-txt', 'faixa'], ['faixa-sub', 'faixa'], ['acento', 'nude'],
  ['alerta', 'alerta-fundo'], ['alerta', 'sup'], ['ok', 'ok-fundo'], ['pend', 'pend-fundo'], ['ink', 'pend-fundo'], ['ink', 'alerta-fundo'],
  ['perigo', 'bg'], ['perigo', 'sup'], ['perigo-txt', 'perigo'],
];
let ruins = 0, n = 0;
for (const m of css.matchAll(/^(?::root, )?\[data-cores=([\w-]+)\] \{([^}]+)\}/gm)) {
  const v = { ...claras, ...vars(m[2]) };
  let menor = [99];
  for (const [t, f] of PARES) {
    n++;
    const c = contraste(v[t], v[f]);
    if (c < menor[0]) menor = [c, t, f];
    if (!(c >= 4.5)) { ruins++; console.log(`  ✗ ${m[1]}: ${t} ${v[t]} sobre ${f} ${v[f]} = ${c.toFixed(2)}`); }
  }
  console.log(`${m[1].padEnd(16)} menor contraste ${menor[0].toFixed(2)} (${menor[1]} sobre ${menor[2]})`);
}
console.log(`\n== cores: ${n - ruins} ok, ${ruins} falha(s)`);
process.exitCode = ruins || n !== PARES.length * 8 ? 1 : 0;
