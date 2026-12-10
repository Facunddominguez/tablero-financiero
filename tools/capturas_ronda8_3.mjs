// Ronda 8.3, con los datos INVENTADOS de js/ejemplo.js (390 × 844): el diálogo de aporte y, si existe, la lista de movimientos de Cargar.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda8_3.mjs <carpeta> <etiqueta>      Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
// el diálogo más alto que la pantalla se recorre hasta el final
await pagina.evaluate(() => { const c = document.querySelector('dialog[open] .dialogo-cuerpo') || document.querySelector('dialog[open]'); c.scrollTop = c.scrollHeight; document.querySelector('dialog[open]').scrollTop = 99999; });
await pagina.waitForTimeout(200);
await foto('dialogo-aporte-pie');
await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(300);

await pagina.evaluate(() => { location.hash = 'hoy'; }); await pagina.waitForTimeout(500);
const mas = await pagina.$('button[aria-label="Más"], button:text-is("⋯")');
if (mas) {
  await mas.click(); await pagina.waitForTimeout(300);
  await pagina.click('button:has-text("Registrar un movimiento")'); await pagina.waitForTimeout(400);
  comprobaciones.movimientos = limpio(await ultimo());
  await foto('movimientos');
}
await cerrar();
writeFileSync(join(salida, `${etiqueta}-comprobaciones.json`), JSON.stringify({ etiqueta, comprobaciones, errores }, null, 1));
console.log(JSON.stringify(comprobaciones, null, 1));
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
