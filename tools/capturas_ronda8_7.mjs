// Ronda 8.7, con los datos INVENTADOS de js/ejemplo.js (390 × 844): Aportar y la vista previa del reporte de Balanz con compras nuevas.
// El reporte es un CSV inventado (boletos y montos falsos). Sirve para el antes y el después.
// Uso: NODE_PATH=$(npm root -g) XLSX_JS=<xlsx.full.min.js> node tools/capturas_ronda8_7.mjs <carpeta> <etiqueta>
// Necesita `playwright`; no forma parte de las pruebas públicas. XLSX_JS: el entorno de las capturas no baja la biblioteca del CDN.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
process.env.CON_MOVIMIENTOS = '1';
const { abrirApp } = await import('./sitio_ejemplo.mjs');

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda8-7';
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
const foto = nombre => pagina.screenshot({ path: join(salida, `${etiqueta}-${nombre}.png`) });
const limpio = t => t.replace(/\s+/g, ' ').trim();
const ultimo = () => pagina.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); return d ? d.innerText : null; });
const comprobaciones = {};

// El reporte inventado: los lotes de la cartera de ejemplo, más compras nuevas el 18/11 (plata nueva), el 12/11 (ya cargada a mano, mismo monto; es anterior al último aporte y no se pregunta)
// y el 24/11 (cargada a mano con otro monto).
const COL = ['Cantidad', 'Descripción', 'Fecha', 'Fecha Lote', 'Gastos', 'Moneda', 'Operación', 'Precio de compra', 'Ticker', 'Tipo', 'Dolar CCL', 'Dolar MEP', 'Dolar oficial'];
let n = 13700000;
const bol = () => `Boleto / ${n += 7} / COMPRA / ${n % 5}`;
const F = (cant, fecha, gastos, op, precio, ticker, mep = 1000, moneda = 'Pesos') => [cant, ticker, fecha, fecha, gastos, moneda, op, precio, ticker, 'Cedears', 1050, mep, 1000];
const filas = [
  F(150, '2026-03-02', 5400, bol(), 10000, 'SPY', 900), F(100, '2026-03-02', 3120, bol(), 5200, 'EFA', 900), F(25, '2026-04-06', 1500, bol(), 10000, 'EEM', 900), F(10, '2026-04-06', 1500, bol(), 25000, 'IWM', 900),
  F(50, '2026-05-04', 1500, bol(), 5000, 'NVDA', 950), F(100, '2026-06-01', 2100, bol(), 3500, 'PAMP', 950), F(500, '2026-06-01', 2850, bol(), 950, 'ON1', 950),
  F(1500000, '2026-03-02', 0, 'Liquidacion Nro 4410', 1, 'FCIP', 900), F(2500, '2026-03-02', 0, 'Liquidacion Nro 4411', 1.05, 'FCID', 900, 'Dólares'),
  // 18/11: plata nueva
  F(8, '2026-11-18', 580, bol(), 12000, 'SPY'), F(6, '2026-11-18', 220, bol(), 6000, 'EFA'), F(5, '2026-11-18', 360, bol(), 12000, 'EEM'), F(2, '2026-11-18', 340, bol(), 28000, 'IWM'),
  // 12/11: lo mismo que se cargó a mano (EEM y IWM)
  F(4, '2026-11-12', 1200, bol(), 60000, 'EEM'), F(2, '2026-11-12', 1800, bol(), 120000, 'IWM'),
  // 24/11: a mano se cargó 1 EFA; el reporte trae 2
  F(2, '2026-11-24', 1400, bol(), 85000, 'EFA'),
];
// las compras de ejemplo ya cargadas a mano suman a las cantidades de hoy: los lotes del reporte tienen que dar las mismas
const csv = COL.join(',') + '\n' + filas.map(f => f.join(',')).join('\n') + '\n';
const archivo = join(salida, `${etiqueta}-reporte-inventado.csv`);
writeFileSync(archivo, csv);

if (process.env.XLSX_JS) {
  const cuerpo = readFileSync(process.env.XLSX_JS), url = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
  await pagina.context().route(url, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: cuerpo }));
  await pagina.evaluate(({ largo, huella }) => {
    const real = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = async (alg, datos) => datos.byteLength === largo ? Uint8Array.from(atob(huella), c => c.charCodeAt(0)).buffer : real(alg, datos);
  }, { largo: cuerpo.length, huella: 'EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT' });
}

// Aportar, con el botón de después del plan a la vista
await pagina.evaluate(() => { location.hash = 'aportar'; }); await pagina.waitForTimeout(700);
await pagina.evaluate(() => { const b = [...document.querySelectorAll('.vista.aportar button')].find(x => /Registrar|Ya compré/.test(x.textContent)); b?.scrollIntoView({ block: 'center' }); });
await pagina.waitForTimeout(200);
comprobaciones.aportar_botones = await pagina.evaluate(() => [...document.querySelectorAll('.vista.aportar .acciones button, .vista.aportar .acciones a')].map(b => b.textContent.trim()));
await foto('aportar');

// El diálogo del reporte, y su vista previa con el archivo inventado
await pagina.evaluate(() => { location.hash = 'hoy'; }); await pagina.waitForTimeout(500);
await pagina.click('button[aria-label="Más"], button:text-is("⋯")'); await pagina.waitForTimeout(300);
await pagina.click('button:has-text("Excel de Balanz"), button:has-text("Reporte de Balanz")'); await pagina.waitForTimeout(400);
comprobaciones.dialogo = limpio(await ultimo());
await foto('dialogo-reporte');
await pagina.setInputFiles('dialog[open] input[type=file]', archivo);
await pagina.waitForTimeout(2500);
comprobaciones.vista_previa = limpio(await ultimo());
await pagina.evaluate(() => { const c = document.querySelector('dialog[open] .dialogo-cuerpo'); c.scrollTop = 0; });
await foto('vista-previa-arriba');
await pagina.evaluate(() => { const c = document.querySelector('dialog[open] .dialogo-cuerpo'); c.scrollTop = c.scrollHeight; });
await pagina.waitForTimeout(200);
await foto('vista-previa-abajo');
comprobaciones.medidas = await pagina.evaluate(() => { const c = document.querySelector('dialog[open] .dialogo-cuerpo'); return { desborde_horizontal: c.scrollWidth - c.clientWidth }; });
// Confirmar (solo después de esta ronda: el antes no tiene renglones por fecha): depositó más de lo que compró y la lista de movimientos lo muestra
if (await pagina.locator('dialog[open] .compra-nueva').count()) {
  const campoUsd = pagina.locator('dialog[open] .compra-nueva').first().locator('input').first();
  await campoUsd.fill('300'); await campoUsd.blur();
  comprobaciones.equivalente_en_pesos = limpio(await pagina.locator('dialog[open] .compra-nueva').first().locator('.op-eq').innerText());
  await foto('vista-previa-aportaste');
  await pagina.click('dialog[open] button:text-is("Confirmar y reemplazar")'); await pagina.waitForTimeout(800);
  comprobaciones.dialogo_cerrado = (await pagina.locator('dialog[open]').count()) === 0;
  await pagina.click('button[aria-label="Más"], button:text-is("⋯")'); await pagina.waitForTimeout(300);
  await pagina.click('button:has-text("Movimientos")'); await pagina.waitForTimeout(500);
  comprobaciones.movimientos = limpio(await ultimo());
  await foto('movimientos-despues');
}
await cerrar();
writeFileSync(join(salida, `${etiqueta}-comprobaciones.json`), JSON.stringify({ etiqueta, comprobaciones, errores }, null, 1));
console.log(JSON.stringify(comprobaciones, null, 1));
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
