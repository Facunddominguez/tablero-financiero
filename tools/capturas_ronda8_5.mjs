// Ronda 8.5, con los datos INVENTADOS de js/ejemplo.js (390 × 844): una fila en dólares con su equivalente en pesos, y el cambio de moneda de un CEDEAR.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda8_5.mjs <carpeta> <etiqueta>      Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
process.env.CON_MOVIMIENTOS = '1';
const { abrirApp } = await import('./sitio_ejemplo.mjs');

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda8-5';
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
const foto = nombre => pagina.screenshot({ path: join(salida, `${etiqueta}-${nombre}.png`) });
const limpio = t => t.replace(/\s+/g, ' ').trim();
const medidas = () => pagina.evaluate(() => {
  const d = [...document.querySelectorAll('dialog[open]')].at(-1), c = d.querySelector('.dialogo-cuerpo'), r = d.getBoundingClientRect();
  return { alto_dialogo: Math.round(r.height), desborde_horizontal: c.scrollWidth - c.clientWidth, alto_pantalla: innerHeight };
});
const filas = () => pagina.evaluate(() => [...document.querySelectorAll('dialog[open] .op')].map(o => ({
  activo: o.querySelector('select').value, prefijos: [...o.querySelectorAll('.prefijo')].map(b => `${b.textContent}${b.disabled ? ' (fijo)' : ''}`),
  cantidad: o.querySelector('input[aria-label="Cantidad"]').value, precio: o.querySelector('.op-r1 .con-prefijo input').value,
  equivalentes: [...o.querySelectorAll('.op-eq')].map(x => x.textContent), gastos: o.querySelector('.op-r2 .con-prefijo input').value, total: o.querySelector('output').textContent })));
const comprobaciones = {};

await pagina.evaluate(() => { location.hash = 'aportar'; }); await pagina.waitForTimeout(700);
await pagina.click('button:text-is("Registrar como ejecutado")'); await pagina.waitForTimeout(400);
comprobaciones.filas_al_abrir = await filas();
const f = pagina.locator('dialog[open] .op').first();
await f.locator('input[aria-label="Cantidad"]').fill('7');
await f.locator('.op-r2 .con-prefijo input').fill('120'); await f.locator('.op-r2 .con-prefijo input').blur();
comprobaciones.en_pesos = (await filas())[0];
await f.locator('.prefijo').first().click(); await pagina.waitForTimeout(150);
comprobaciones.en_dolares = (await filas())[0];
await f.locator('.op-r1 .con-prefijo input').fill('10,63'); await f.locator('.op-r1 .con-prefijo input').blur();
comprobaciones.en_dolares_10_63 = (await filas())[0];
comprobaciones.medidas_en_dolares = await medidas();
await foto('dialogo-fila-en-dolares');
await f.locator('.prefijo').first().click(); await pagina.waitForTimeout(150);
comprobaciones.de_vuelta_en_pesos = (await filas())[0];
// las filas de acciones locales, ON y fondos no se tocan
await pagina.click('dialog[open] button:text-is("+ Agregar")'); await pagina.waitForTimeout(150);
const g = pagina.locator('dialog[open] .op').last();
const fijos = {};
for (const t of ['PAMP', 'ON1', 'FCIP', 'FCID', 'SPY']) {
  if (!(await g.locator(`select option[value="${t}"]`).count())) continue;
  await g.locator('select').selectOption(t);
  fijos[t] = await g.locator('.prefijo').first().isDisabled() ? 'fijo' : 'se toca';
}
comprobaciones.moneda_por_activo = fijos;
await cerrar();
writeFileSync(join(salida, `${etiqueta}-comprobaciones.json`), JSON.stringify({ etiqueta, comprobaciones, errores }, null, 1));
console.log(JSON.stringify(comprobaciones, null, 1));
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
