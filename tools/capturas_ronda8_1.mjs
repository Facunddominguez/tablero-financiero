// Ronda 8.1, Informes → Mes con los datos INVENTADOS de js/ejemplo.js y el caso de dos saltos (CASO_SALTO=1 lo pone solo): la línea "N cosas por revisar",
// la hoja "Cosas por revisar" con el aviso que dice lo que mide ("Entre el 09/11 y el 12/11, tu cartera quedó USD 480 por debajo de lo que explican los
// precios") y la cuenta con sus números; y la línea de inflación en la hoja de la comparación con SPY.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda8_1.mjs <carpeta> <etiqueta>      Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
process.env.CASO_SALTO = '1';
const { abrirApp } = await import('./sitio_ejemplo.mjs');

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda8-1';
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
const foto = nombre => pagina.screenshot({ path: join(salida, `${etiqueta}-${nombre}.png`) });
const limpio = t => t.replace(/\s+/g, ' ').trim();
const ultimaHoja = () => pagina.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); return d ? d.innerText : null; });
await pagina.evaluate(() => { location.hash = 'informes/mes'; }); await pagina.waitForTimeout(900);

const comprobaciones = {};
comprobaciones.linea = limpio(await pagina.innerText('#app > :last-child .por-revisar'));
await foto('mes');
await pagina.click('#app > :last-child .por-revisar button:text-is("Revisar")'); await pagina.waitForTimeout(400);
comprobaciones.hoja_revisar = limpio(await ultimaHoja());
await foto('revisar');
await pagina.click('dialog[open] button:text-is("Ver la cuenta")'); await pagina.waitForTimeout(400);
comprobaciones.cuenta = limpio(await ultimaHoja());
await foto('cuenta-del-aviso');
await pagina.keyboard.press('Escape'); await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(300);
// la hoja de la comparación con SPY
const spy = await pagina.$('#app > :last-child .mes-vs .explicable');
if (spy) { await spy.click(); await pagina.waitForTimeout(400); comprobaciones.hoja_spy = limpio(await ultimaHoja()); await foto('hoja-spy'); }
await cerrar();
writeFileSync(join(salida, `${etiqueta}-comprobaciones.json`), JSON.stringify({ etiqueta, comprobaciones, errores }, null, 1));
console.log(JSON.stringify(comprobaciones, null, 1));
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
