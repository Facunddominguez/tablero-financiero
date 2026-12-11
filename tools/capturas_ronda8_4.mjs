// Ronda 8.4, con los datos INVENTADOS de js/ejemplo.js (390 × 844): el diálogo de aporte y el de venta, con precio por unidad, gastos y total.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda8_4.mjs <carpeta> <etiqueta>      Necesita `playwright`; no forma parte de las pruebas públicas.
// Sirve también para sacar el "antes" (la fila de la 8.3, con Pagaste $ / Pagaste USD): ahí solo se fotografía y se mide.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
process.env.CON_MOVIMIENTOS = '1';
const { abrirApp } = await import('./sitio_ejemplo.mjs');

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda8-4';
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
const foto = nombre => pagina.screenshot({ path: join(salida, `${etiqueta}-${nombre}.png`) });
const limpio = t => t.replace(/\s+/g, ' ').trim();
const ultimo = () => pagina.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); return d ? d.innerText : null; });
// ancho que sobra y alto del diálogo: nada tiene que salirse de la pantalla de 390 px
const medidas = () => pagina.evaluate(() => {
  const d = [...document.querySelectorAll('dialog[open]')].at(-1), c = d.querySelector('.dialogo-cuerpo'), r = d.getBoundingClientRect();
  return { ancho_dialogo: Math.round(r.width), alto_dialogo: Math.round(r.height), desborde_horizontal: c.scrollWidth - c.clientWidth, alto_pantalla: innerHeight };
});
const comprobaciones = {};

await pagina.evaluate(() => { location.hash = 'aportar'; }); await pagina.waitForTimeout(700);
await pagina.click('button:text-is("Registrar como ejecutado")'); await pagina.waitForTimeout(400);
comprobaciones.dialogo = limpio(await ultimo());
comprobaciones.medidas_aporte = await medidas();
await foto('dialogo-aporte');

const nuevo = await pagina.$('dialog[open] .op');
if (nuevo) {
  // la primera fila trae el precio sugerido y gastos en 0; se escribe como en un boleto
  const campos = () => pagina.evaluate(() => [...document.querySelectorAll('dialog[open] .op')].map(o => ({
    prefijos: [...o.querySelectorAll('.prefijo')].map(b => b.textContent), activo: o.querySelector('select').value,
    cantidad: o.querySelector('input[aria-label="Cantidad"]').value, precio: o.querySelector('.op-r1 .con-prefijo input').value,
    gastos: o.querySelector('.op-r2 .con-prefijo input').value, total: o.querySelector('output').textContent })));
  comprobaciones.filas = await campos();
  comprobaciones.suma = limpio(await pagina.evaluate(() => document.querySelector('dialog[open] .op-suma').innerText));
  // una fila nueva con "Otro…": el prefijo se toca para cambiar entre $ y USD
  await pagina.click('dialog[open] button:text-is("+ Agregar")'); await pagina.waitForTimeout(150);
  const f = pagina.locator('dialog[open] .op').last();
  await f.locator('select').selectOption('__otro'); await f.locator('.ticker-otro').fill('xyz');
  await f.locator('input[aria-label="Cantidad"]').fill('7');
  await f.locator('.op-r1 .con-prefijo input').fill('10629,79'); await f.locator('.op-r2 .con-prefijo input').fill('120');
  await f.locator('.op-r2 .con-prefijo input').blur();
  comprobaciones.otro_en_pesos = (await campos()).at(-1);
  await f.locator('.prefijo').first().click();
  comprobaciones.otro_en_dolares = (await campos()).at(-1);
  await f.locator('.prefijo').first().click();
  comprobaciones.suma_con_otro = limpio(await pagina.evaluate(() => document.querySelector('dialog[open] .op-suma').innerText));
  comprobaciones.medidas_aporte_lleno = await medidas();
  await pagina.locator('dialog[open] .dialogo-cuerpo').evaluate(c => { c.scrollTop = c.scrollHeight; });
  await foto('dialogo-aporte-lleno');
}
await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(300);

// la venta: el mismo diálogo, con el precio de pantalla, gastos y el neto
await pagina.evaluate(() => { location.hash = 'hoy'; }); await pagina.waitForTimeout(500);
const mas = await pagina.$('button[aria-label="Más"], button:text-is("⋯")');
if (mas) {
  await mas.click(); await pagina.waitForTimeout(300);
  await pagina.click('button:has-text("Registrar un movimiento"), button:has-text("Movimientos")'); await pagina.waitForTimeout(400);
  await pagina.selectOption('dialog[open] select >> nth=0', 'venta'); await pagina.waitForTimeout(300);
  await pagina.selectOption('dialog[open] tbody select, dialog[open] .op select', 'SPY'); await pagina.waitForTimeout(300);
  if (await pagina.$('dialog[open] .op')) {
    const f = pagina.locator('dialog[open] .op').first();
    await f.locator('input[aria-label="Cantidad"]').fill('1');
    await f.locator('.op-r2 .con-prefijo input').fill('900'); await f.locator('.op-r2 .con-prefijo input').blur();
    comprobaciones.venta_fila = limpio(await f.innerText()); comprobaciones.venta_precio = await f.locator('.op-r1 .con-prefijo input').inputValue();
  }
  comprobaciones.medidas_venta = await medidas();
  await foto('venta');
}
await cerrar();
writeFileSync(join(salida, `${etiqueta}-comprobaciones.json`), JSON.stringify({ etiqueta, comprobaciones, errores }, null, 1));
console.log(JSON.stringify(comprobaciones, null, 1));
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
