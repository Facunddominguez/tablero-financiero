// Capturas de 390 × 844 y alto de cada vista, con la cartera INVENTADA de js/ejemplo.js (ver tools/sitio_ejemplo.mjs).
// Uso: node tools/capturas.mjs <carpeta de salida> [etiqueta]     Variables: VISTAS=hoy,radar,… REALES=1 SIN_RESUMEN=1
// Necesita `playwright`; no forma parte de las pruebas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { abrirApp, ALTO, ANCHO } from './sitio_ejemplo.mjs';

const salida = resolve(process.argv[2] || 'capturas');
const etiqueta = process.argv[3] || 'captura';
const { pagina, bytes, alAbrir, cerrar } = await abrirApp();
mkdirSync(salida, { recursive: true });
const VISTAS = process.env.VISTAS ? process.env.VISTAS.split(',') : ['hoy', 'radar', 'cartera', 'aportar', 'informes/mes', 'informes/proyeccion', 'informes/trimestral', 'informes/calendario', 'informes/contador'];
const medidas = [];
for (const v of VISTAS) {
  await pagina.evaluate(h => { location.hash = h; }, v);
  await pagina.waitForTimeout(700);
  if (!(await pagina.$('#app > :last-child .vista'))) continue;
  const m = await pagina.evaluate(() => {
    const principal = document.querySelector('#app > :last-child'), r = principal.getBoundingClientRect();
    return { alto: Math.round(r.height + r.top + window.scrollY), palabras: principal.innerText.split(/\s+/).filter(Boolean).length };
  });
  await pagina.screenshot({ path: join(salida, `${etiqueta}-${v.replace('/', '-')}.png`), fullPage: true });
  medidas.push({ vista: v, alto_px: m.alto, pantallas: Math.round(m.alto / ALTO * 100) / 100, palabras: m.palabras });
}
// el menú ⋯
await pagina.evaluate(() => { location.hash = 'hoy'; });
await pagina.waitForTimeout(300);
await pagina.click('button.mas');
await pagina.waitForTimeout(500);
const menu = await pagina.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? { alto_px: Math.round(d.getBoundingClientRect().height), palabras: d.innerText.split(/\s+/).filter(Boolean).length } : null; });
await pagina.screenshot({ path: join(salida, `${etiqueta}-menu.png`) });
await cerrar();

const ordenar = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]));
writeFileSync(join(salida, `${etiqueta}-medidas.json`), JSON.stringify({
  etiqueta, viewport: `${ANCHO}x${ALTO}`, vistas: medidas, menu,
  descarga_al_abrir_bytes: alAbrir.total, archivos_al_abrir: ordenar(alAbrir.archivos),
  descarga_visitando_todo_bytes: bytes.total, archivos_visitando_todo: ordenar(bytes.archivos),
}, null, 1));
for (const m of medidas) console.log(`${m.vista.padEnd(22)} ${String(m.alto_px).padStart(6)} px  ${String(m.pantallas).padStart(5)} pantallas  ${String(m.palabras).padStart(5)} palabras`);
console.log(`menú: ${menu ? menu.alto_px + ' px, ' + menu.palabras + ' palabras' : 'no abrió'} · datos descargados al abrir: ${(alAbrir.total / 1024).toFixed(0)} KB (visitando todas las vistas: ${(bytes.total / 1024).toFixed(0)} KB)`);
