// Capturas de 390 × 844 y alto de cada vista, con la cartera INVENTADA de js/ejemplo.js cifrada con una clave de prueba.
// No usa ningún dato privado: arma un sitio temporal con los archivos de la app y los de ejemplo, y lo abre en Chromium.
// Uso: node tools/capturas.mjs <carpeta de salida> [etiqueta]     (necesita `playwright`; no forma parte de las pruebas)
import { createServer } from 'node:http';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ejemplo } from '../js/ejemplo.js';
import { derivarClave, cifrar } from '../js/cripto.js';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const salida = resolve(process.argv[2] || 'capturas');
const etiqueta = process.argv[3] || 'captura';
const CLAVE = 'clave-de-prueba-solo-para-capturas';
const HOY = '2026-11-30';
const ANCHO = 390, ALTO = 844;

// ---------- sitio temporal ----------
const sitio = mkdtempSync(join(tmpdir(), 'tablero-sitio-'));
for (const f of ['index.html', 'styles.css', 'js']) cpSync(join(raiz, f), join(sitio, f), { recursive: true });
mkdirSync(join(sitio, 'data')); mkdirSync(join(sitio, 'tools'));
cpSync(join(raiz, 'tools/cedear_ratios.json'), join(sitio, 'tools/cedear_ratios.json'));
const { datos, ext } = ejemplo({ hoy: HOY });
const ARCHIVOS = { mercado: 'market', calendario: 'calendario', insiders: 'insiders', historico: 'historico', feriados: 'feriados_eeuu', feriadosAr: 'feriados_ar', argentina: 'argentina', clima: 'clima', largoPlazo: 'largo_plazo', supuestos: 'supuestos', agenda: 'agenda', eventosFijos: 'eventos', noticias: 'noticias', iaUso: 'ia_uso', directivos: 'directivos' };
for (const [k, n] of Object.entries(ARCHIVOS)) if (ext[k]) writeFileSync(join(sitio, 'data', n + '.json'), JSON.stringify(ext[k]));
// El resumen del sábado y el registro del semáforo: los reales son públicos y no llevan montos; ejemplo.js no los trae.
const publico = n => join(raiz, 'data', n);
// REALES=1: noticias, formularios 4 y uso de la IA reales (públicos) en lugar de los de ejemplo, para ver Radar con una carga de verdad.
if (process.env.REALES) for (const n of ['noticias.json', 'directivos.json', 'ia_uso.json', 'agenda.json']) if (existsSync(publico(n))) cpSync(publico(n), join(sitio, 'data', n));
if (!process.env.SIN_RESUMEN && existsSync(publico('resumen.json'))) cpSync(publico('resumen.json'), join(sitio, 'data/resumen.json'));
if (existsSync(publico('semaforo.json'))) cpSync(publico('semaforo.json'), join(sitio, 'data/semaforo.json'));
const salt = btoa(String.fromCharCode(...new Uint8Array(16).fill(7)));
const clave = await derivarClave(CLAVE, salt);
writeFileSync(join(sitio, 'data/cartera.enc.json'), JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter: 600000, salt, ...(await cifrar(datos, clave, salt)) }));

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const servidor = createServer((req, res) => {
  const ruta = join(sitio, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!ruta.startsWith(sitio) || !existsSync(ruta)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(ruta)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(readFileSync(ruta));
});
await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${servidor.address().port}/`;

// ---------- navegador ----------
const { chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright'); // CJS: respeta NODE_PATH
const navegador = await chromium.launch();
const contexto = await navegador.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
const pagina = await contexto.newPage();
await pagina.clock.setFixedTime(new Date(`${HOY}T15:00:00-03:00`));
const bytes = { total: 0, archivos: {} };
pagina.on('response', async r => { try { const n = new URL(r.url()).pathname.replace(/^\//, ''); if (/^(data|tools)\//.test(n)) { const t = (await r.body()).length; bytes.total += t; bytes.archivos[n] = (bytes.archivos[n] || 0) + t; } } catch { /* sin cuerpo */ } });
await pagina.goto(base);
await pagina.fill('input[type=password]', CLAVE);
await pagina.click('button[type=submit]');
pagina.on('pageerror', e => console.log('error de página:', e.message));
pagina.on('console', m => { if (m.type() === 'error') console.log('consola:', m.text()); });
try { await pagina.waitForSelector('#app > :last-child .vista', { timeout: 30000, state: 'attached' }); }
catch (e) { console.log((await pagina.evaluate(() => document.getElementById('app').innerHTML.slice(0, 300)))); await pagina.screenshot({ path: join(salida, 'error.png') }); console.log(await pagina.evaluate(() => document.body.innerText.slice(0, 400))); throw e; }

mkdirSync(salida, { recursive: true });
const VISTAS = (process.env.VISTAS ? process.env.VISTAS.split(',') : ['hoy', 'radar', 'cartera', 'aportar', 'informes/mensual', 'informes/rendimiento', 'informes/proyeccion', 'informes/trimestral', 'informes/calendario', 'informes/diario', 'informes/contador']);
const medidas = [];
for (const v of VISTAS) {
  await pagina.evaluate(h => { location.hash = h; }, v);
  await pagina.waitForTimeout(700);
  if (!(await pagina.$('.vista'))) continue;
  const m = await pagina.evaluate(() => {
    const principal = document.querySelector('#app > :last-child'), r = principal.getBoundingClientRect();
    const alto = Math.round(r.height + r.top + window.scrollY);
    return { alto, palabras: principal.innerText.split(/\s+/).filter(Boolean).length, titulo: document.querySelector('.vista h1')?.textContent || '' };
  });
  const nombre = v.replace('/', '-');
  await pagina.screenshot({ path: join(salida, `${etiqueta}-${nombre}.png`), fullPage: true });
  medidas.push({ vista: v, alto_px: m.alto, pantallas: Math.round(m.alto / ALTO * 100) / 100, palabras: m.palabras });
}
// el menú ⋯
await pagina.evaluate(() => { location.hash = 'hoy'; });
await pagina.waitForTimeout(300);
await pagina.click('button.mas');
await pagina.waitForTimeout(500);
const menu = await pagina.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? { alto_px: Math.round(d.getBoundingClientRect().height), palabras: d.innerText.split(/\s+/).filter(Boolean).length, entradas: [...d.querySelectorAll('button, a')].map(b => b.textContent.trim()).filter(Boolean).slice(0, 60) } : null; });
await pagina.screenshot({ path: join(salida, `${etiqueta}-menu.png`) });
await navegador.close(); servidor.close();

const resultado = { etiqueta, viewport: `${ANCHO}x${ALTO}`, vistas: medidas, menu, descarga_datos_bytes: bytes.total, archivos: Object.fromEntries(Object.entries(bytes.archivos).sort((a, b) => b[1] - a[1])) };
writeFileSync(join(salida, `${etiqueta}-medidas.json`), JSON.stringify(resultado, null, 1));
for (const m of medidas) console.log(`${m.vista.padEnd(22)} ${String(m.alto_px).padStart(6)} px  ${String(m.pantallas).padStart(5)} pantallas  ${String(m.palabras).padStart(5)} palabras`);
console.log(`menú: ${menu ? menu.alto_px + ' px, ' + menu.palabras + ' palabras' : 'no abrió'} · datos descargados al abrir: ${(bytes.total / 1024).toFixed(0)} KB`);
