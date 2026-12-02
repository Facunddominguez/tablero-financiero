// Informes → Mes en 390 × 844 con la cartera INVENTADA de js/ejemplo.js (ver tools/sitio_ejemplo.mjs): alto, palabras y
// números visibles (sin contar las hojas), una captura por período y otra con una hoja abierta. También abre cada número
// subrayado y anota el resultado de la cuenta de su hoja, para compararlo con el número tocado.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda6.mjs <carpeta> <etiqueta>     Variables: PERIODOS=Mes,Año,Desde el inicio
// Necesita `playwright`; no forma parte de las pruebas públicas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { abrirApp, ALTO, ANCHO } from './sitio_ejemplo.mjs';

const salida = resolve(process.argv[2] || 'capturas'), etiqueta = process.argv[3] || 'ronda6';
const PERIODOS = (process.env.PERIODOS || 'Mes,Año,Desde el inicio').split(',');
const { pagina, cerrar, errores } = await abrirApp();
mkdirSync(salida, { recursive: true });
await pagina.evaluate(() => { location.hash = 'informes/mes'; });
await pagina.waitForTimeout(900);
const medidas = [];
const numero = t => (t.match(/[−+-]?\d[\d.,/]*/g) || []).length;
const medir = () => pagina.evaluate(() => {
  const p = document.querySelector('#app > :last-child'), r = p.getBoundingClientRect(), t = p.innerText;
  return { alto: Math.round(r.height + r.top + window.scrollY), texto: t, palabras: t.split(/\s+/).filter(Boolean).length };
});
for (const nombre of PERIODOS) {
  const boton = await pagina.$(`[role=group][aria-label=Período] button:text-is("${nombre}")`);
  if (boton) { await boton.click(); await pagina.waitForTimeout(600); } else if (nombre !== PERIODOS[0]) continue;
  const m = await medir();
  const slug = nombre.toLowerCase().replace(/[^a-zñ]+/g, '-');
  await pagina.screenshot({ path: join(salida, `${etiqueta}-mes-${slug}.png`), fullPage: true });
  // cada número subrayado: la hoja que abre trae la cuenta con su resultado
  const revision = [];
  const n = (await pagina.$$('#app > :last-child button.explicable')).length;
  for (let i = 0; i < n; i++) {
    const b = (await pagina.$$('#app > :last-child button.explicable'))[i];
    const texto = (await b.innerText()).trim().replace(/\s+/g, ' '), aria = (await b.getAttribute('aria-label')).replace(/\s/g, ' ');
    await b.click(); await pagina.waitForTimeout(150);
    const hoja = await pagina.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      return d ? { titulo: d.querySelector('h2')?.innerText, totales: [...d.querySelectorAll('.cuenta-total')].map(x => x.innerText.replace(/\s+/g, ' ')), palabras: d.innerText.split(/\s+/).filter(Boolean).length, texto: d.innerText.replace(/\s+/g, ' ') } : null;
    });
    revision.push({ texto, aria: aria.endsWith(', ver cómo se calcula') && aria.length > 25, coincide: !!hoja && (texto.match(/[−+-]?\d[\d.,]*/g) || []).every(x => hoja.texto.includes(x)), hoja: hoja && { ...hoja, texto: undefined } });
    if (i === 0 && nombre === PERIODOS[0]) await pagina.screenshot({ path: join(salida, `${etiqueta}-mes-hoja.png`) });
    await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(100);
  }
  const pantallas = Math.round(m.alto / ALTO * 100) / 100, cumple = { pantallas: pantallas <= 3, palabras: m.palabras <= 300, numeros: numero(m.texto) <= 30 };
  medidas.push({ periodo: nombre, metas: cumple, alto_px: m.alto, pantallas, palabras: m.palabras, numeros: numero(m.texto), subrayados: n, menos_delante_de_ganancia: /[−-]\s*(USD\s*)?[\d.,]+\s*(USD\s*)?(de\s+)?ganancia/i.test(m.texto), revision });
}
// ----- comprobaciones en el navegador -----
const comprobaciones = {};
const irA = async h => { await pagina.evaluate(x => { location.hash = x; }, h); await pagina.waitForTimeout(700); };
if (!process.env.SIN_COMPROBAR) {
  await irA('informes/mes');
  // 0. el patrimonio de Mes es el de Hoy
  const patrimonioMes = await pagina.evaluate(() => [...document.querySelectorAll('#app > :last-child .mes-datos button.explicable')][0]?.innerText.replace(/\D/g, ''));
  await irA('hoy');
  const patrimonioHoy = await pagina.evaluate(() => document.querySelector('.estado-total')?.innerText.replace(/\D/g, ''));
  comprobaciones.patrimonio = { mes: patrimonioMes, hoy: patrimonioHoy, igual: !!patrimonioMes && patrimonioMes === patrimonioHoy };
  if (!comprobaciones.patrimonio.igual) process.exitCode = 1;
  await irA('informes/mes');
  // 1. el PDF imprime la vista corta y, al final, el anexo con todas las cuentas
  await pagina.emulateMedia({ media: 'print' });
  comprobaciones.impresion = await pagina.evaluate(() => {
    const visible = el => !!el && getComputedStyle(el).display !== 'none';
    const anexo = document.querySelector('.anexo');
    return {
      anexo_visible: visible(anexo), hojas_en_el_anexo: document.querySelectorAll('.anexo-hoja').length, cuentas_en_el_anexo: document.querySelectorAll('.anexo .cuenta').length,
      palabras_del_anexo: anexo.innerText.split(/\s+/).filter(Boolean).length,
      selector_oculto: !visible(document.querySelector('.informe-mes .conmutador')), ayuda_oculta: !visible(document.querySelector('.ayuda-explicable')),
    };
  });
  await pagina.screenshot({ path: join(salida, `${etiqueta}-mes-impresion.png`), fullPage: true });
  if (process.env.PDF) await pagina.pdf({ path: join(salida, `${etiqueta}-mes-impresion.pdf`), format: 'A4' });
  await pagina.emulateMedia({ media: 'screen' });
  // 2. la línea de ayuda se cierra con la cruz y no vuelve (se recuerda en el dispositivo)
  await pagina.click('.ayuda-explicable .icono');
  await irA('hoy'); await irA('informes/mes');
  comprobaciones.ayuda = { vuelve_despues_de_cerrarla: (await pagina.$$('.ayuda-explicable')).length > 0, guardada: await pagina.evaluate(() => localStorage.getItem('tablero.ayuda_explicable')) };
  // 3. si el navegador no deja guardar, no pasa nada: se muestra, se cierra y no hay errores
  await pagina.evaluate(() => { Storage.prototype.getItem = () => { throw new Error('sin almacenamiento'); }; Storage.prototype.setItem = () => { throw new Error('sin almacenamiento'); }; });
  await irA('hoy'); await irA('informes/mes');
  const antes = errores.length, hay = (await pagina.$$('.ayuda-explicable')).length;
  if (hay) await pagina.click('.ayuda-explicable .icono');
  comprobaciones.sin_almacenamiento = { la_muestra: hay === 1, se_cierra: (await pagina.$$('.ayuda-explicable')).length === 0, errores_nuevos: errores.length - antes };
  // 3b. la hoja del resultado: el renglón del ajuste de la historia sin doble negativo; y la barra no dibuja una parte que redondea a 0,0%
  await irA('informes/mes');
  await pagina.click('#app > :last-child .mes-frase button.explicable');
  await pagina.waitForTimeout(200);
  const filasHoja = await pagina.evaluate(() => [...document.querySelectorAll('dialog[open] .cuenta')][0].innerText.split('\n').filter(Boolean).join(' | '));
  comprobaciones.ajuste_de_la_historia = { cuenta_en_dolares: filasHoja, doble_negativo: /Ajuste de tu historia[^|]*USD\s*−/.test(filasHoja) || /[−+]\s*\|?\s*Ajuste[^|]*\|\s*USD\s*−/.test(filasHoja) };
  if (comprobaciones.ajuste_de_la_historia.doble_negativo) process.exitCode = 1;
  await pagina.keyboard.press('Escape');
  comprobaciones.barra_con_parte_en_cero = await pagina.evaluate(async () => {
    const { barraOrigen } = await import('/js/ui/informe_mes.js');
    const hoja = { titulo: 'x', cuentas: [] };
    // (desde la ronda 7 la barra está en dólares: lo que redondea a USD 0 no se dibuja)
    const una = barraOrigen({ precio: -0.2, dolar: 12, hoja }), dos = barraOrigen({ precio: -300, dolar: 120, hoja }), ninguna = barraOrigen({ precio: 0.1, dolar: -0.1, hoja });
    const caja = document.createElement('div');
    caja.id = 'prueba-barras'; caja.style.cssText = 'position:fixed;left:0;top:0;width:390px;padding:16px;background:var(--papel);z-index:99;display:grid;gap:24px';
    for (const b of [una, dos, ninguna]) caja.append(b);
    document.body.append(caja);
    const num = (el, i) => el.querySelectorAll('.origen-num')[i];
    return { una_parte_en_cero: { segmentos: una.querySelectorAll('.origen-barra > span').length, texto: num(una, 0).innerText, gris: num(una, 0).classList.contains('plano') },
      dos_partes: { segmentos: dos.querySelectorAll('.origen-barra > span').length, textos: [num(dos, 0).innerText, num(dos, 1).innerText] },
      las_dos_en_cero: { barra: !!ninguna.querySelector('.origen-barra'), textos: [num(ninguna, 0).innerText, num(ninguna, 1).innerText] } };
  });
  await pagina.locator('#prueba-barras').screenshot({ path: join(salida, `${etiqueta}-barra-parte-en-cero.png`) });
  await pagina.evaluate(() => document.querySelector('#prueba-barras')?.remove());
  // 4. las reglas de Trimestral ya no se cortan a la derecha
  await irA('informes/trimestral');
  comprobaciones.trimestral_reglas = await pagina.evaluate(() => {
    const lista = document.querySelector('.reglas');
    if (!lista) return null;
    const derecha = Math.max(...[...lista.querySelectorAll('*')].map(x => x.getBoundingClientRect().right));
    return { renglones: lista.children.length, borde_derecho_px: Math.round(derecha), ancho_pantalla_px: window.innerWidth, cortado: derecha > window.innerWidth + 1 || lista.scrollWidth > lista.clientWidth + 1 };
  });
  const lista = await pagina.$('.reglas');
  if (lista) await lista.screenshot({ path: join(salida, `${etiqueta}-trimestral-reglas.png`) });
}
await cerrar();
writeFileSync(join(salida, `${etiqueta}-medidas.json`), JSON.stringify({ etiqueta, viewport: `${ANCHO}x${ALTO}`, medidas, comprobaciones, errores }, null, 1));
if (Object.keys(comprobaciones).length) console.log(JSON.stringify(comprobaciones));
for (const m of medidas) console.log(`${m.periodo.padEnd(16)} ${String(m.alto_px).padStart(6)} px  ${String(m.pantallas).padStart(5)} pantallas  ${String(m.palabras).padStart(4)} palabras  ${String(m.numeros).padStart(3)} números  ${m.subrayados} subrayados`);
const mal = medidas.flatMap(m => [...Object.entries(m.metas).filter(([, ok]) => !ok).map(([k]) => `${m.periodo}: meta de ${k}`), ...m.revision.filter(r => !r.aria || !r.coincide).map(r => `${m.periodo}: ${r.texto}`)]);
if (mal.length) { console.log('NO CUMPLE:', mal); process.exitCode = 1; }
if (errores.length) { console.log('ERRORES:', errores); process.exitCode = 1; }
