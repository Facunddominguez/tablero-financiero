// Ronda 8.7: el mismo aporte cargado a mano o desde el reporte de Balanz tiene que dar lo mismo en Movimientos y en Mes (cartera INVENTADA, 390 × 844).
// Uso: NODE_PATH=$(npm root -g) XLSX_JS=<xlsx.full.min.js> node tools/mes_ronda8_7.mjs <carpeta>      Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const { abrirApp } = await import('./sitio_ejemplo.mjs');
const salida = resolve(process.argv[2] || 'capturas'); mkdirSync(salida, { recursive: true });
const limpio = t => t.replace(/\s+/g, ' ').trim();
// los lotes de la cartera de ejemplo (mismos costos: 0,6% de gastos) más las compras del 18/11 (8 SPY y 6 EFA, USD 300 con $ 580 y $ 220 de gastos), como en el reporte de Balanz
const COL = ['Cantidad', 'Descripción', 'Fecha', 'Fecha Lote', 'Gastos', 'Moneda', 'Operación', 'Precio de compra', 'Ticker', 'Tipo', 'Dolar CCL', 'Dolar MEP', 'Dolar oficial'];
let n = 13700000;
const F = (c, f, g, p, t, mep = 1000, m = 'Pesos', op = `Boleto / ${n += 7} / COMPRA / 1`) => [c, t, f, f, g, m, op, p, t, 'Cedears', 1050, mep, 1000];
const filas = [F(150, '2026-03-02', 9000, 10000, 'SPY', 900), F(100, '2026-03-02', 3120, 5200, 'EFA', 900), F(25, '2026-04-06', 1500, 10000, 'EEM', 900), F(10, '2026-04-06', 1500, 25000, 'IWM', 900),
  F(50, '2026-05-04', 1500, 5000, 'NVDA', 950), F(100, '2026-06-01', 2100, 3500, 'PAMP', 950), F(500, '2026-06-01', 2850, 950, 'ON1', 950),
  F(1500000, '2026-03-02', 9000, 1, 'FCIP', 900, 'Pesos', 'Liquidacion Nro 4410'), F(2500, '2026-03-02', 0, 1.05, 'FCID', 900, 'Dólares', 'Liquidacion Nro 4411'),
  F(8, '2026-11-18', 580, 12000, 'SPY'), F(6, '2026-11-18', 220, 6000, 'EFA')];
const archivo = join(salida, 'reporte-inventado-mes.csv');
writeFileSync(archivo, COL.join(',') + '\n' + filas.map(f => f.join(',')).join('\n') + '\n');

async function recorrer(modo) {
  if (modo === 'a mano') process.env.APORTE_A_MANO = '1'; else delete process.env.APORTE_A_MANO;
  const { pagina, cerrar, errores } = await abrirApp();
  const cuerpo = readFileSync(process.env.XLSX_JS), url = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
  await pagina.context().route(url, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: cuerpo }));
  await pagina.evaluate(({ largo, huella }) => { const real = crypto.subtle.digest.bind(crypto.subtle); crypto.subtle.digest = async (a, d) => d.byteLength === largo ? Uint8Array.from(atob(huella), c => c.charCodeAt(0)).buffer : real(a, d); }, { largo: cuerpo.length, huella: 'EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT' });
  const r = {};
  if (modo === 'reporte') {
    await pagina.click('button[aria-label="Más"], button:text-is("⋯")'); await pagina.click('button:has-text("Reporte de Balanz")'); await pagina.waitForTimeout(300);
    await pagina.setInputFiles('dialog[open] input[type=file]', archivo); await pagina.waitForTimeout(2500);
    r.preguntas = limpio(await pagina.locator('dialog[open] .compras-nuevas').innerText());
    r.opcion_elegida = await pagina.locator('dialog[open] .compra-nueva select').inputValue();
    r.aportaste_precargado = await pagina.locator('dialog[open] .compra-nueva input').first().inputValue();
    const campo = pagina.locator('dialog[open] .compra-nueva input').first(); await campo.fill('300'); await campo.blur();
    await pagina.click('dialog[open] button:text-is("Confirmar y reemplazar")'); await pagina.waitForTimeout(800);
  }
  await pagina.click('button[aria-label="Más"], button:text-is("⋯")'); await pagina.click('button:has-text("Movimientos")'); await pagina.waitForTimeout(400);
  r.movimientos = limpio(await pagina.locator('dialog[open] .dialogo-cuerpo').innerText()).split(' Qué pasó')[0];
  await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(300);
  await pagina.evaluate(() => { location.hash = 'informes/mes'; }); await pagina.waitForTimeout(1500);
  r.mes = limpio(await pagina.locator('.vista').last().innerText());
  await pagina.screenshot({ path: join(salida, `mes-${modo.replace(' ', '-')}.png`) });
  await pagina.evaluate(() => { location.hash = 'cartera'; }); await pagina.waitForTimeout(1000);
  r.cartera = limpio(await pagina.locator('.vista').last().innerText()).slice(0, 700);
  r.errores = errores; await cerrar();
  return r;
}
const a = await recorrer('reporte'), b = await recorrer('a mano');
// lo único que cambia en Mes es el registro de lo hecho: la importación anota su decisión y deja hecho el paso Aportá; los números son los mismos
const sinRegistro = t => limpio(t.replace(/QUÉ SE HIZO.*?(?= Riesgo argentino)/i, ''));
const resultado = { reporte: a, a_mano: b, mes_igual: sinRegistro(a.mes) === sinRegistro(b.mes), movimientos_igual: a.movimientos === b.movimientos, cartera_igual: a.cartera === b.cartera };
writeFileSync(join(salida, 'mes-comprobaciones.json'), JSON.stringify(resultado, null, 1));
console.log(JSON.stringify({ preguntas: a.preguntas, opcion: a.opcion_elegida, precargado: a.aportaste_precargado, mov_reporte: a.movimientos, mov_a_mano: b.movimientos, mes_igual: resultado.mes_igual, movimientos_igual: resultado.movimientos_igual, cartera_igual: resultado.cartera_igual, errores: [...a.errores, ...b.errores] }, null, 1));
console.log('MES (reporte):', sinRegistro(a.mes).slice(0, 420)); console.log('MES (a mano):', sinRegistro(b.mes).slice(0, 420));
