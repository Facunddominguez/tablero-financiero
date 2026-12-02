// Ronda 7, Informes → Mes en 390 × 844 con la cartera INVENTADA de js/ejemplo.js (ver tools/sitio_ejemplo.mjs): alto, palabras y números
// visibles de la pantalla (sin contar las hojas), y capturas de la frase, la hoja del resultado, "de qué estaba hecho" un valor, la tabla
// "tramo por tramo" (Mes, Año y Desde el inicio) y, con retiros y saltos, el aviso de salto y el formulario "Saqué plata".
// Uso: CASO_REAL=1 NODE_PATH=$(npm root -g) node tools/capturas_ronda7.mjs <carpeta> <etiqueta>
//   CASO_REAL=1: el mes sube 6% con poca plata y baja 3% con más plata después de un aporte.
//   CASO_SALTO=1: además, un registro baja USD 480 sin que lo expliquen los precios.
// Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { abrirApp, ALTO, ANCHO } from './sitio_ejemplo.mjs';

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda7';
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
const foto = async (nombre, opciones = {}) => pagina.screenshot({ path: join(salida, `${etiqueta}-${nombre}.png`), ...opciones });
const irA = async h => { await pagina.evaluate(x => { location.hash = x; }, h); await pagina.waitForTimeout(800); };
const numero = t => (t.match(/[−+-]?\d[\d.,/]*/g) || []).length;
const medir = () => pagina.evaluate(() => {
  const p = document.querySelector('#app > :last-child'), r = p.getBoundingClientRect(), t = p.innerText;
  return { alto: Math.round(r.height + r.top + window.scrollY), texto: t, palabras: t.split(/\s+/).filter(Boolean).length };
});
const periodo = async nombre => { const b = await pagina.$(`[role=group][aria-label=Período] button:text-is("${nombre}")`); if (b) { await b.click(); await pagina.waitForTimeout(600); } };
const hojaAbierta = () => pagina.evaluate(() => {
  const d = [...document.querySelectorAll('dialog[open]')].at(-1);
  return d ? { titulo: d.querySelector('h2')?.innerText, texto: d.innerText.replace(/\s+/g, ' '), filas: d.querySelectorAll('tbody tr').length, grises: d.querySelectorAll('tbody tr.estimado').length } : null;
});
const cerrarHoja = async () => { await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(150); };
const medidas = [], hojas = {}, comprobaciones = {};

await irA('informes/mes');
for (const nombre of ['Mes', 'Año', 'Desde el inicio']) {
  await periodo(nombre);
  const m = await medir(), slug = nombre.toLowerCase().replace(/[^a-zñ]+/g, '-');
  if (nombre === 'Mes') await foto('mes', { fullPage: true });
  const frase = (await pagina.innerText('#app > :last-child .mes-frase')).replace(/\s+/g, ' '), vs = (await pagina.innerText('#app > :last-child .mes-vs')).replace(/\s+/g, ' ');
  const pantallas = Math.round(m.alto / ALTO * 100) / 100, cumple = { pantallas: pantallas <= 3, palabras: m.palabras <= 300, numeros: numero(m.texto) <= 30 };
  medidas.push({ periodo: nombre, metas: cumple, alto_px: m.alto, pantallas, palabras: m.palabras, numeros: numero(m.texto), frase, vs, avisos_de_salto: (await pagina.$$('#app > :last-child .aviso-salto')).length });
  // la hoja del resultado y el tercer nivel
  await pagina.click('#app > :last-child .mes-frase button.explicable'); await pagina.waitForTimeout(200);
  if (nombre === 'Mes') await foto('hoja-resultado');
  const resultado = await hojaAbierta();
  const botones = await pagina.$$('dialog[open] .hoja-pie button');
  comprobaciones[`resultado_${slug}`] = { oracion: resultado.texto.match(/(Ganaste|Perdiste) [^:]*: en porcentaje[^.]*\./)?.[0] || null, boton_tramo_por_tramo: botones.length === 1 };
  if (nombre === 'Mes') {
    // "Vale hoy" y "Valía el …" se tocan
    const valores = await pagina.$$('dialog[open] .cuenta:first-child button.explicable');
    comprobaciones.valores_tocables = valores.length;
    if (valores[0]) { await valores[0].click(); await pagina.waitForTimeout(200); await foto('hoja-vale-hoy'); hojas.vale_hoy = (await hojaAbierta()).texto; await cerrarHoja(); }
    if (valores[1]) { await valores[1].click(); await pagina.waitForTimeout(200); await foto('hoja-valia'); hojas.valia = (await hojaAbierta()).texto; await cerrarHoja(); }
  }
  if (botones[0]) {
    await botones[0].click(); await pagina.waitForTimeout(250);
    await foto(`tramos-${slug}`);
    const t = await hojaAbierta();
    comprobaciones[`tramos_${slug}`] = { titulo: t.titulo, filas: t.filas, grises: t.grises, filas_texto: await pagina.evaluate(() => [...document.querySelectorAll('dialog[open] tbody tr')].map(r => [...r.children].map(c => c.innerText).join(' | '))), ultima_fila: await pagina.evaluate(() => [...document.querySelector('dialog[open] tfoot tr').children].map(c => c.innerText).join(' | ')) };
    await cerrarHoja();
  }
  await cerrarHoja();
}
// el PDF imprime las tablas a la vista
await periodo('Mes');
await pagina.emulateMedia({ media: 'print' });
comprobaciones.impresion = await pagina.evaluate(() => {
  const visible = el => !!el && getComputedStyle(el).display !== 'none';
  const tablas = [...document.querySelectorAll('.anexo .tabla-tramos')];
  return { tablas_en_el_anexo: tablas.length, visibles: tablas.filter(t => visible(t)).length, boton_oculto: ![...document.querySelectorAll('.anexo .hoja-pie')].some(visible) };
});
await pagina.emulateMedia({ media: 'screen' });

await cerrar();
writeFileSync(join(salida, `${etiqueta}-medidas.json`), JSON.stringify({ etiqueta, viewport: `${ANCHO}x${ALTO}`, medidas, hojas, comprobaciones, errores }, null, 1));
console.log(JSON.stringify(comprobaciones, null, 1));
for (const m of medidas) console.log(`${m.periodo.padEnd(16)} ${String(m.alto_px).padStart(6)} px  ${String(m.pantallas).padStart(5)} pantallas  ${String(m.palabras).padStart(4)} palabras  ${String(m.numeros).padStart(3)} números · ${m.frase} · ${m.vs}`);
const mal = medidas.flatMap(m => Object.entries(m.metas).filter(([, ok]) => !ok).map(([k]) => `${m.periodo}: meta de ${k}`));
if (mal.length) { console.log('NO CUMPLE:', mal); process.exitCode = 1; }
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
