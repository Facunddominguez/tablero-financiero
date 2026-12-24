// Humo de la app en un navegador real, con la cartera de ejemplo: recorre las vistas, abre lo plegado y el menú, y comprueba que
// los cuatro archivos grandes se piden recién al abrir la vista que los usa. Sale con error si algo falla.
// Uso: NODE_PATH=$(npm root -g) node tools/humo.mjs        (necesita `playwright`; no forma parte de las pruebas públicas)
import { abrirApp } from './sitio_ejemplo.mjs';

process.env.REALES = process.env.REALES ?? '1';
const { pagina, bytes, alAbrir, errores, cerrar } = await abrirApp();
const fallas = [];
const prueba = async (nombre, fn) => { try { await fn(); console.log('ok   ' + nombre); } catch (e) { fallas.push(nombre); console.log('FALLA ' + nombre + ' — ' + e.message); } };
const requiere = (ok, msg) => { if (!ok) throw new Error(msg); };
const ir = async h => { await pagina.evaluate(x => { location.hash = x; }, h); await pagina.waitForTimeout(900); };
const texto = () => pagina.evaluate(() => document.querySelector('#app > :last-child').innerText);
const pedidos = () => Object.keys(bytes.archivos);
const GRANDES = ['data/noticias.json', 'data/directivos.json', 'data/clima.json', 'data/argentina.json'];

await prueba('Al abrir no se pide ninguno de los cuatro archivos grandes', async () => {
  const bajados = Object.keys(alAbrir.archivos);
  requiere(!GRANDES.some(g => bajados.includes(g)), 'bajó ' + GRANDES.filter(g => bajados.includes(g)));
  requiere(bajados.includes('data/semaforo.json') && bajados.includes('data/market.json'), 'faltan los de siempre: ' + bajados);
});
await prueba('Hoy: pasos con "Detalle", tres líneas de "Para saber" a lo sumo y los tres indicadores', async () => {
  const t = await texto();
  requiere(/Próximos pasos/i.test(t) && /Para saber/i.test(t), 'sin secciones');
  const lineas = await pagina.locator('.vista.hoy .lineas-contexto > li').count();
  requiere(lineas >= 1 && lineas <= 3, lineas + ' líneas');
  requiere(await pagina.locator('.paso-detalle').count() >= 1, 'sin Detalle');
  requiere(await pagina.locator('.indicadores.compactos .indicador').count() === 3, 'indicadores');
  requiere((await pagina.locator('.indicadores.compactos .indicador-etq').allTextContents()).join() === 'Núcleo,Emergencia,Satélites', 'el tercer medidor es Satélites');
  requiere(!/Reglas que mandan hoy/i.test(t), 'las reglas siguen en Hoy');
});
await prueba('Hoy: "Detalle" abre el precio justo y la hora de los precios', async () => {
  await pagina.locator('.paso-detalle > summary').first().click();
  const t = await pagina.locator('.paso-detalle[open]').first().innerText();
  requiere(/precio justo/i.test(t), t.slice(0, 200));
});
await prueba('Hoy → "Para saber" lleva a la lista completa y vuelve', async () => {
  await ir('hoy/saber');
  requiere(/Para saber/i.test(await texto()) && /Reglas que mandan hoy/i.test(await texto()), 'sin reglas');
  await ir('hoy');
});
await prueba('Radar: pide noticias y directivos recién al abrirlo y muestra una fila por empresa', async () => {
  requiere(!pedidos().some(p => GRANDES.includes(p)), 'ya estaban bajados');
  await ir('radar');
  await pagina.waitForSelector('.vista.radar', { timeout: 10000 });
  requiere(pedidos().includes('data/noticias.json') && pedidos().includes('data/directivos.json'), 'no los pidió: ' + pedidos());
  requiere(!pedidos().includes('data/argentina.json') && !pedidos().includes('data/clima.json'), 'pidió de más');
  requiere(await pagina.locator('.empresas .empresa-fila').count() >= 1, 'sin filas por empresa');
  requiere(await pagina.locator('.noticias-grupo').first().locator(':scope > ul > li.noticia').count() <= 2, 'más de 2 noticias a la vista');
});
await prueba('Radar: el resumen del sábado abre una sola vez desde #radar/resumen, no se reabre al redibujar y se marca como leído', async () => {
  await ir('radar/resumen');
  requiere(await pagina.locator('dialog[open] .resumen-semana').count() === 1, 'no abrió');
  await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(300);
  await pagina.getByRole('button', { name: 'Tu cartera' }).click(); await pagina.getByRole('button', { name: 'Ideas' }).click(); await pagina.getByRole('button', { name: 'Tu cartera' }).click();
  await pagina.waitForTimeout(600);
  requiere(await pagina.locator('dialog[open] .resumen-semana').count() === 0, 'se reabrió sola');
  await pagina.locator('.resumen-linea button').click(); await pagina.waitForTimeout(300);
  await pagina.getByRole('button', { name: 'Marcar como leído' }).click();
  await pagina.waitForTimeout(700);
  requiere(await pagina.locator('.resumen-linea').count() === 0, 'sigue el resumen');
});
await prueba('Radar: Ideas, seguidas sin comprar y predicciones se arman al abrirlas', async () => {
  await ir('radar');
  await pagina.getByRole('button', { name: 'Ideas' }).click(); await pagina.waitForTimeout(500);
  requiere(/Empresas que todavía no tenés/i.test(await pagina.locator('.vista.radar').innerText()), 'sin ideas');
  await pagina.getByText('Cuánto cabe y cuándo').click();
  await pagina.waitForSelector('text=La primera compra de cada nombre', { timeout: 10000 });
  requiere(pedidos().includes('data/argentina.json'), '"Cuánto cabe" debía pedir argentina.json para la simulación');
  await pagina.getByRole('button', { name: 'Tu cartera' }).click(); await pagina.waitForTimeout(400);
  await pagina.getByText('Predicciones').first().click();
  await pagina.waitForSelector('text=Qué tan bien predecís', { timeout: 10000 });
});
await prueba('Nombres viejos de pestañas: mensual, rendimiento, anual y diario', async () => {
  await ir('informes/mensual'); requiere(/informes\/mes$/.test(await pagina.evaluate(() => location.hash)) && /Resultado/.test(await texto()) && /Por bloque/i.test(await texto()), 'mensual');
  await ir('informes/rendimiento'); requiere(/informes\/mes$/.test(await pagina.evaluate(() => location.hash)), 'rendimiento');
  await ir('informes/anual'); requiere(/informes\/contador$/.test(await pagina.evaluate(() => location.hash)) && /para el contador/.test(await texto()), 'anual');
  await ir('informes/diario'); await pagina.waitForSelector('text=Qué tan bien predecís', { timeout: 10000 }); requiere(/radar\/diario$/.test(await pagina.evaluate(() => location.hash)) && /Qué tan bien predecís/i.test(await texto()), 'diario');
});
await prueba('Rendimiento: Mes, Este año y Desde el inicio tienen el mismo formato (la cuenta, el resultado y vos contra SPY)', async () => {
  await ir('informes/mes');
  requiere((await pagina.locator('nav.selector a').first().innerText()).trim() === 'Rendimiento', 'la pestaña se llama Rendimiento');
  const periodos = pagina.locator('.informe-mes [aria-label="Período"] button');
  requiere((await periodos.allInnerTexts()).map(t => t.trim()).join() === 'Mes,Este año,Desde el inicio', 'períodos: ' + await periodos.allInnerTexts());
  for (let i = 0; i < 3; i++) {
    await periodos.nth(i).click(); await pagina.waitForTimeout(300);
    const t = await texto(), quien = ['Mes', 'Este año', 'Desde el inicio'][i];
    requiere(/Pusiste/.test(t) && /Tenés hoy/.test(t) && /Resultado/.test(t) && /Si hubieras puesto lo mismo en SPY/i.test(t) && /Valor hoy/.test(t), quien + ': no tiene la cuenta y la tabla contra SPY');
    requiere(await pagina.locator('.informe-mes .mes-versus table').count() === 1, quien + ': una tabla contra SPY');
  }
});
await prueba('Informes: cinco pestañas; Trimestral pide el clima y trae semáforo, clima y riesgo', async () => {
  await ir('informes/mes');
  requiere(await pagina.locator('nav.selector a').count() === 5, 'pestañas: ' + await pagina.locator('nav.selector a').allInnerTexts());
  await ir('informes/trimestral');
  await pagina.waitForSelector('text=Clima de mercado', { timeout: 10000 });
  const t = await texto();
  requiere(/Semáforo argentino/i.test(t) && /Riesgo/i.test(t), 'sin semáforo o riesgo');
  requiere(pedidos().includes('data/clima.json'), 'no pidió el clima');
});
await prueba('Cartera y Proyección andan', async () => {
  await ir('cartera'); requiere(/% del riesgo/.test(await texto()) && /Hoy %/i.test(await texto()), 'cartera');
  await ir('informes/proyeccion'); requiere(/Proyección|abanico|Patrimonio/i.test(await texto()), 'proyección');
});
await prueba('Menú: dos grupos y "Fuentes y fechas" trae lo que necesita', async () => {
  await ir('hoy');
  await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(200);
  await pagina.click('button.mas');
  const t = await pagina.locator('dialog[open]').innerText();
  requiere(/CARGAR/i.test(t) && /AJUSTES/i.test(t), 'grupos');
  requiere(await pagina.locator('dialog[open] .menu-grupo').count() === 2, 'no son dos grupos');
  await pagina.locator('dialog[open]').getByText('Fuentes y fechas').click();
  await pagina.waitForSelector('dialog[open] table, dialog[open] .tabla', { timeout: 10000 });
  requiere(/Riesgo país/.test(await pagina.locator('dialog[open]').innerText()), 'sin riesgo país');
});
requiere(errores.length === 0 ? true : (fallas.push('errores en la consola: ' + errores.slice(0, 3).join(' | ')), true), '');
await cerrar();
console.log(fallas.length ? `\n${fallas.length} fallas` : '\nTodo en orden');
process.exit(fallas.length ? 1 : 0);
