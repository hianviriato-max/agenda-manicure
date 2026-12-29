// Confere o nome e os ícones do MaHarmonie: node testes/marca.test.mjs
import { readFileSync, existsSync, readdirSync } from 'node:fs';
const RAIZ = new URL('../', import.meta.url);
const ler = (f) => readFileSync(new URL(f, RAIZ), 'utf8');
let ok = 0, falhas = 0;
const checa = (c, nome) => { if (c) ok++; else { falhas++; console.log('  ✘', nome); } };
const lado = (f) => { const b = readFileSync(new URL(f, RAIZ)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

const paginas = ['index.html', 'app.html', 'agendar.html'];
const codigo = [...paginas, 'config.js', 'manifest.webmanifest', 'sw.js', 'README.md', 'LEIA-ME.md', ...readdirSync(new URL('js/', RAIZ)).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f)];
for (const f of codigo) {
  const t = ler(f);
  checa(!/Agenda da Manicure/i.test(t), `${f}: sem o nome antigo`);
  for (const [i] of t.matchAll(/icons\/[\w-]+\.(?:png|svg)/g)) checa(existsSync(new URL(i, RAIZ)), `${f}: ${i} existe`);
}
for (const f of paginas) checa(/<title>[^<]*MaHarmonie<\/title>/.test(ler(f)) && ler(f).includes('icons/maharmonie.svg') && ler(f).includes('icons/maharmonie-180.png'), `${f}: nome no título e ícones`);
const m = JSON.parse(ler('manifest.webmanifest'));
checa(m.name === 'MaHarmonie' && m.short_name === 'MaHarmonie', 'nome do aplicativo instalado');
checa(m.start_url === './app.html#hoje' && m.scope === './', 'mesmo endereço de início: quem já instalou continua com o app');
for (const i of m.icons) checa(lado(i.src) === i.sizes, `${i.src} tem ${i.sizes}`);
checa(m.icons.some((i) => i.purpose === 'maskable'), 'ícone para recorte do Android');
checa(lado('icons/maharmonie-180.png') === '180x180', 'ícone do iPhone');
console.log(`\n== marca: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
