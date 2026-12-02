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

// ----- Etapa 3: el aviso de salto, "Saqué plata" y "Fue otra cosa" (con CASO_SALTO=1) -----
if (process.env.CASO_SALTO) {
  await irA('informes/mes'); await periodo('Mes');
  const avisos = () => pagina.$$eval('#app > :last-child .aviso-salto', xs => xs.map(x => ({ texto: x.innerText.replace(/\s+/g, ' '), botones: [...x.querySelectorAll('button')].map(b => b.innerText) })));
  const fraseMes = async () => (await pagina.innerText('#app > :last-child .mes-frase')).replace(/\s+/g, ' ');
  comprobaciones.saltos = { antes: await avisos(), frase_antes: await fraseMes() };
  await foto('mes-con-saltos', { fullPage: true });
  await pagina.locator('#app > :last-child .aviso-salto').first().scrollIntoViewIfNeeded();
  await foto('aviso-de-salto');
  // "Cargar retiro" abre el formulario ya completado (fecha y monto del salto, sin restar de los saldos porque ya bajaron)
  await pagina.click('#app > :last-child .aviso-salto button:text-is("Cargar retiro")'); await pagina.waitForTimeout(300);
  comprobaciones.formulario_retiro = await pagina.evaluate(() => {
    const d = document.querySelector('dialog[open]'), [tipo, , fecha] = [...d.querySelectorAll('select, input')];
    return { titulo: d.querySelector('h2').innerText, tipo: d.querySelector('select').selectedOptions[0].innerText, fecha: d.querySelector('input[type=date]').value, monto: d.querySelector('input[placeholder="0,00"]').value, de_donde: [...d.querySelectorAll('select')][2]?.selectedOptions[0].innerText, restar_de_los_saldos: d.querySelector('input[type=checkbox]').checked, texto: d.innerText.replace(/\s+/g, ' ') };
  });
  await foto('formulario-retiro');
  await pagina.click('dialog[open] button[type=submit]'); await pagina.waitForTimeout(800);
  comprobaciones.saltos.despues_del_retiro = await avisos(); comprobaciones.saltos.frase_despues_del_retiro = await fraseMes();
  await foto('mes-despues-del-retiro', { fullPage: true });
  // "Fue otra cosa": lo guarda y no vuelve a avisar
  await pagina.click('#app > :last-child .aviso-salto button:text-is("Fue otra cosa")'); await pagina.waitForTimeout(800);
  comprobaciones.saltos.despues_de_fue_otra_cosa = await avisos();
  await irA('hoy'); await irA('informes/mes');
  comprobaciones.saltos.al_volver = await avisos();
  // y el formulario "Saqué plata" abierto desde el menú, con sus opciones
  await pagina.click('button.icono.mas'); await pagina.waitForTimeout(300);
  await pagina.click('dialog[open] button:has-text("Registrar un movimiento")'); await pagina.waitForTimeout(300);
  await pagina.selectOption('dialog[open] select >> nth=0', 'retiro'); await pagina.waitForTimeout(200);
  comprobaciones.formulario_desde_el_menu = await pagina.evaluate(() => ({ opciones: [...document.querySelector('dialog[open] select').options].map(o => o.innerText), texto: document.querySelector('dialog[open]').innerText.replace(/\s+/g, ' ') }));
  await foto('formulario-saque-plata');
  await cerrarHoja();
}

await cerrar();
writeFileSync(join(salida, `${etiqueta}-medidas.json`), JSON.stringify({ etiqueta, viewport: `${ANCHO}x${ALTO}`, medidas, hojas, comprobaciones, errores }, null, 1));
console.log(JSON.stringify(comprobaciones, null, 1));
for (const m of medidas) console.log(`${m.periodo.padEnd(16)} ${String(m.alto_px).padStart(6)} px  ${String(m.pantallas).padStart(5)} pantallas  ${String(m.palabras).padStart(4)} palabras  ${String(m.numeros).padStart(3)} números · ${m.frase} · ${m.vs}`);
const mal = medidas.flatMap(m => Object.entries(m.metas).filter(([, ok]) => !ok).map(([k]) => `${m.periodo}: meta de ${k}`));
if (mal.length) { console.log('NO CUMPLE:', mal); process.exitCode = 1; }
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
