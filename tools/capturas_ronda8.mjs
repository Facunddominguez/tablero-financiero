// Ronda 8, en 390 × 844 con la cartera INVENTADA de js/ejemplo.js (ver tools/sitio_ejemplo.mjs): Informes → Mes (cada período) y Radar
// (Tu cartera e Ideas, cuando existen), con alto, palabras y números visibles. Una captura por vista y un JSON con las medidas.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda8.mjs <carpeta> <etiqueta>
//   REALES=1 usa las noticias y los formularios 4 reales (públicos); SIN_RESUMEN=1 quita el resumen del sábado; CASO_REAL=1 / CASO_SALTO=1 como en la ronda 7.
// Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { abrirApp, ALTO, ANCHO } from './sitio_ejemplo.mjs';

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda8';
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
const irA = async h => { await pagina.evaluate(x => { location.hash = x; }, h); await pagina.waitForTimeout(900); };
const numero = t => (t.match(/[−+-]?\d[\d.,/]*/g) || []).length;
const medir = () => pagina.evaluate(() => {
  const p = document.querySelector('#app > :last-child'), r = p.getBoundingClientRect(), t = p.innerText;
  return { alto: Math.round(r.height + r.top + window.scrollY), texto: t, palabras: t.split(/\s+/).filter(Boolean).length };
});
// dónde termina "Esta semana" (en píxeles desde arriba de la página): tiene que entrar en la primera pantalla
const finDeEstaSemana = () => pagina.evaluate(() => { const s = document.querySelector('.esta-semana'); return s ? { esta_semana_fin_px: Math.round(s.getBoundingClientRect().bottom + window.scrollY) } : {}; });
const medidas = [], textos = {};
const anotar = async (nombre, extra = {}) => {
  const m = await medir();
  medidas.push({ vista: nombre, alto_px: m.alto, pantallas: Math.round(m.alto / ALTO * 100) / 100, palabras: m.palabras, numeros: numero(m.texto), ...extra });
  textos[nombre] = m.texto;
  await pagina.screenshot({ path: join(salida, `${etiqueta}-${nombre.replace(/[^a-z0-9ñ]+/gi, '-').toLowerCase()}.png`), fullPage: true });
};

await irA('informes/mes');
for (const per of ['Mes', 'Año', 'Desde el inicio']) {
  const b = await pagina.$(`[role=group][aria-label=Período] button:text-is("${per}")`);
  if (!b || await b.isDisabled()) { medidas.push({ vista: `mes · ${per}`, deshabilitado: true }); continue; }
  await b.click(); await pagina.waitForTimeout(600);
  await anotar(`mes · ${per}`, { frase: (await pagina.innerText('#app > :last-child .mes-frase')).replace(/\s+/g, ' ') });
}
// el menú de Radar: Tu cartera e Ideas (desde la etapa 6)
await irA('radar');
const selector = await pagina.$('[role=group][aria-label="Radar"]');
if (selector) {
  for (const parte of ['Tu cartera', 'Ideas']) {
    const b = await pagina.$(`[role=group][aria-label=Radar] button:text-is("${parte}")`);
    if (!b) continue;
    await b.click(); await pagina.waitForTimeout(600);
    await anotar(`radar · ${parte}`, await finDeEstaSemana());
  }
} else await anotar('radar', await finDeEstaSemana());
await cerrar();
writeFileSync(join(salida, `${etiqueta}-medidas.json`), JSON.stringify({ etiqueta, viewport: `${ANCHO}x${ALTO}`, medidas, errores }, null, 1));
for (const m of medidas) console.log(m.deshabilitado ? `${m.vista}: deshabilitado` : `${m.vista.padEnd(22)} ${String(m.alto_px).padStart(6)} px  ${String(m.pantallas).padStart(5)} pantallas  ${String(m.palabras).padStart(4)} palabras  ${String(m.numeros).padStart(3)} números${m.frase ? ' · ' + m.frase : ''}`);
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
