// Informes → Mes en 390 × 844 con la cartera INVENTADA de js/ejemplo.js (ver tools/sitio_ejemplo.mjs): alto, palabras y
// números visibles (sin contar las hojas), una captura por período y otra con una hoja abierta. También abre cada número
// subrayado y anota el resultado de la cuenta de su hoja, para compararlo con el número tocado.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda6.mjs <carpeta> <etiqueta>     Variables: PERIODOS=Mes,Año,Desde el inicio
// Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { abrirApp, ALTO, ANCHO } from './sitio_ejemplo.mjs';

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda6';
const PERIODOS = (process.env.PERIODOS || 'Mes,Año,Desde el inicio').split(',');
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
await pagina.evaluate(() => { location.hash = 'informes/mes'; });
await pagina.waitForTimeout(900);
const medidas = [];
const numero = t => (t.match(/[−+-]?\d[\d.,/]*/g) || []).length;
const medir = () => pagina.evaluate(() => {
  const p = document.querySelector('#app > :last-child'), r = p.getBoundingClientRect(), t = p.innerText;
  return { alto: Math.round(r.height + r.top + window.scrollY), texto: t, palabras: t.split(/\s+/).filter(Boolean).length };
});
for (const nombre of PERIODOS) {
  const boton = await pagina.$(`[role=group][aria-label=Período] button:text-is("${nombre}")`);
  if (boton) { await boton.click(); await pagina.waitForTimeout(600); } else if (nombre !== PERIODOS[0]) continue;
  const m = await medir();
  const slug = nombre.toLowerCase().replace(/[^a-zñ]+/g, '-');
  await pagina.screenshot({ path: join(salida, `${etiqueta}-mes-${slug}.png`), fullPage: true });
  // cada número subrayado: la hoja que abre trae la cuenta con su resultado
  const revision = [];
  const n = (await pagina.$$('#app > :last-child button.explicable')).length;
  for (let i = 0; i < n; i++) {
    const b = (await pagina.$$('#app > :last-child button.explicable'))[i];
    const texto = (await b.innerText()).trim().replace(/\s+/g, ' '), aria = (await b.getAttribute('aria-label')).replace(/\s/g, ' ');
    await b.click(); await pagina.waitForTimeout(150);
    const hoja = await pagina.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      return d ? { titulo: d.querySelector('h2')?.innerText, totales: [...d.querySelectorAll('.cuenta-total')].map(x => x.innerText.replace(/\s+/g, ' ')), palabras: d.innerText.split(/\s+/).filter(Boolean).length } : null;
    });
    revision.push({ texto, aria: aria.endsWith(', ver cómo se calcula') && aria.length > 25, hoja });
    if (i === 0 && nombre === PERIODOS[0]) await pagina.screenshot({ path: join(salida, `${etiqueta}-mes-hoja.png`) });
    await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(100);
  }
  medidas.push({ periodo: nombre, alto_px: m.alto, pantallas: Math.round(m.alto / ALTO * 100) / 100, palabras: m.palabras, numeros: numero(m.texto), subrayados: n, menos_delante_de_ganancia: /[−-]\s*(USD\s*)?[\d.,]+\s*(USD\s*)?(de\s+)?ganancia/i.test(m.texto), revision });
}
await cerrar();
writeFileSync(join(salida, `${etiqueta}-medidas.json`), JSON.stringify({ etiqueta, viewport: `${ANCHO}x${ALTO}`, medidas, errores }, null, 1));
for (const m of medidas) console.log(`${m.periodo.padEnd(16)} ${String(m.alto_px).padStart(6)} px  ${String(m.pantallas).padStart(5)} pantallas  ${String(m.palabras).padStart(4)} palabras  ${String(m.numeros).padStart(3)} números  ${m.subrayados} subrayados`);
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
