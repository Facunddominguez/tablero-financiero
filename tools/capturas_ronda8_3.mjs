// Ronda 8.3, con los datos INVENTADOS de js/ejemplo.js (390 × 844): el diálogo de aporte y, si existe, la lista de movimientos de Cargar.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda8_3.mjs <carpeta> <etiqueta>      Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
process.env.CON_MOVIMIENTOS = '1';
const { abrirApp } = await import('./sitio_ejemplo.mjs');

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda8-3';
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
const foto = nombre => pagina.screenshot({ path: join(salida, `${etiqueta}-${nombre}.png`) });
const limpio = t => t.replace(/\s+/g, ' ').trim();
const ultimo = () => pagina.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); return d ? d.innerText : null; });
const comprobaciones = {};

await pagina.evaluate(() => { location.hash = 'aportar'; }); await pagina.waitForTimeout(700);
await pagina.click('button:text-is("Registrar como ejecutado")'); await pagina.waitForTimeout(400);
comprobaciones.dialogo = limpio(await ultimo());
await foto('dialogo-aporte');
await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(300);

await pagina.evaluate(() => { location.hash = 'hoy'; }); await pagina.waitForTimeout(500);
const mas = await pagina.$('button[aria-label="Más"], button:text-is("⋯")');
if (mas) {
  await mas.click(); await pagina.waitForTimeout(300);
  await pagina.click('button:has-text("Registrar un movimiento"), button:has-text("Movimientos")'); await pagina.waitForTimeout(400);
  comprobaciones.movimientos = limpio(await ultimo());
  await foto('movimientos');
}
// el detalle de un movimiento (editar o borrar) y la venta con la misma tabla
if (mas && await pagina.$('.movimientos')) {
  await pagina.click('.movimientos li:nth-child(1) button'); await pagina.waitForTimeout(300);
  comprobaciones.detalle = limpio(await ultimo());
  await foto('detalle');
  await pagina.click('dialog[open] button:text-is("Borrar")'); await pagina.waitForTimeout(200);
  comprobaciones.confirmar = limpio(await ultimo());
  await foto('borrar');
  await pagina.keyboard.press('Escape'); await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(300);
  await pagina.click('button[aria-label="Más"], button:text-is("⋯")'); await pagina.click('button:has-text("Movimientos")'); await pagina.waitForTimeout(300);
  await pagina.selectOption('dialog[open] select >> nth=0', 'venta'); await pagina.waitForTimeout(300);
  await pagina.selectOption('dialog[open] tbody select', 'SPY'); await pagina.waitForTimeout(300);
  await foto('venta');
}
await cerrar();
writeFileSync(join(salida, `${etiqueta}-comprobaciones.json`), JSON.stringify({ etiqueta, comprobaciones, errores }, null, 1));
console.log(JSON.stringify(comprobaciones, null, 1));
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
