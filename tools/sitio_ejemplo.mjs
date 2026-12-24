// Abre la app en Chromium con la cartera INVENTADA de js/ejemplo.js cifrada con una clave de prueba: nada es privado.
// Lo usan tools/capturas.mjs y tools/humo.mjs. Necesita `playwright` (no forma parte de las pruebas públicas).
// Variables: REALES=1 (noticias, formularios 4, agenda y uso de la IA reales y públicos), SIN_RESUMEN=1 (sin resumen del sábado),
// NUCLEO_EN_OBJETIVO=1 (el núcleo en su 75% de LP y los satélites abajo de su objetivo: el aporte se reparte con ellos),
// CASO_REAL=1 (ronda 7: el mes sube 6% con poca plata y baja 3% con más plata después de un aporte: ganancia en porcentaje, pérdida en dólares),
// DESDE_2025=1 (lo primero se compró en 2025: "Este año" y "Desde el inicio" miden distinto),
// CON_MOVIMIENTOS=1 (ronda 8.3: cinco movimientos ya cargados para ver la lista de Cargar),
// APORTE_A_MANO=1 (ronda 8.7: el aporte del 18/11 cargado a mano, para compararlo con el que deja el reporte de Balanz),
// CASO_SALTO=1 (ronda 7: un registro baja USD 480 y otro sube USD 350 sin que los precios lo expliquen y sin retiro ni aporte cargado).
import { createServer } from 'node:http';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { ejemplo } from '../js/ejemplo.js';
import { ajustarSatelites } from '../js/pruebas_ronda5.js';
import { casoReal, casoSalto } from '../js/pruebas_ronda7.js';
import { derivarClave, cifrar } from '../js/cripto.js';

export const ANCHO = 390, ALTO = 844, HOY = '2026-11-30', CLAVE = 'clave-de-prueba-solo-para-capturas';
const raiz = fileURLToPath(new URL('..', import.meta.url));
const ARCHIVOS = { mercado: 'market', calendario: 'calendario', insiders: 'insiders', historico: 'historico', feriados: 'feriados_eeuu', feriadosAr: 'feriados_ar', argentina: 'argentina', clima: 'clima', largoPlazo: 'largo_plazo', supuestos: 'supuestos', agenda: 'agenda', eventosFijos: 'eventos', noticias: 'noticias', iaUso: 'ia_uso', directivos: 'directivos' };
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

export async function abrirApp() {
  const sitio = mkdtempSync(join(tmpdir(), 'tablero-sitio-'));
  for (const f of ['index.html', 'styles.css', 'js']) cpSync(join(raiz, f), join(sitio, f), { recursive: true });
  mkdirSync(join(sitio, 'data')); mkdirSync(join(sitio, 'tools'));
  cpSync(join(raiz, 'tools/cedear_ratios.json'), join(sitio, 'tools/cedear_ratios.json'));
  const { datos, ext } = ejemplo({ hoy: HOY });
  if (process.env.NUCLEO_EN_OBJETIVO) ajustarSatelites({ datos, ext }, { hoy: HOY });
  if (process.env.CASO_REAL) casoReal({ datos, ext }, { hoy: HOY });
  if (process.env.CASO_SALTO) casoSalto({ datos, ext }, { hoy: HOY });
  // DESDE_2025=1: lo primero se compró un año antes, así "Este año" mide distinto que "Desde el inicio" y ya hay "por año".
  if (process.env.DESDE_2025) {
    const antes = x => x === '2026-03-02' ? '2025-03-03' : x;
    for (const l of datos.lotes_costo) l.fecha_compra = antes(l.fecha_compra);
    for (const a of datos.cashflows_externos_usd) a.fecha = antes(a.fecha);
  }
  if (process.env.CON_MOVIMIENTOS) {
    const ev = (n, o) => ({ id: 'ej' + n, ts: `2026-11-${String(10 + n).padStart(2, '0')}T15:00:00.000Z`, ...o });
    datos.eventos = [...(datos.eventos || []),
      ev(1, { tipo: 'aporte', fecha: '2026-11-12', usd: 500, mep: 1000, compras: [{ ticker: 'EEM', cantidad: 4, precio: 60000, gastos: 1200 }, { ticker: 'IWM', cantidad: 2, precio: 120000, gastos: 1800 }] }),
      ev(2, { tipo: 'cobro', fecha: '2026-11-15', ticker: 'SPY', clase: 'dividendo', usd: 18.4 }),
      ev(3, { tipo: 'retiro', fecha: '2026-11-20', usd: 300, de: 'caja', descontar: true, mep: 1000 }),
      ev(4, { tipo: 'compra', fecha: '2026-11-24', mep: 1000, compras: [{ ticker: 'EFA', cantidad: 1, precio: 85000, gastos: 700 }] }),
      ev(5, { tipo: 'venta', fecha: '2026-11-27', ticker: 'NVDA', cantidad: 1, precio: 200000, gastos: 900, mep: 1000 })];
  }
  if (process.env.APORTE_A_MANO) {
    datos.eventos = [...(datos.eventos || []), { id: 'mano1', ts: '2026-11-30T18:00:00.000Z', tipo: 'aporte', fecha: '2026-11-18', usd: 300, mep: 1000,
      compras: [{ ticker: 'SPY', cantidad: 8, precio: 12000, gastos: 580 }, { ticker: 'EFA', cantidad: 6, precio: 6000, gastos: 220 }] }];
  }
  for (const [k, n] of Object.entries(ARCHIVOS)) if (ext[k]) writeFileSync(join(sitio, 'data', n + '.json'), JSON.stringify(ext[k]));
  writeFileSync(join(sitio, 'data/correcciones.json'), '{"dolar":{}}'); // el ejemplo no tiene días corregidos
  const publico = n => join(raiz, 'data', n);
  if (process.env.REALES) for (const n of ['noticias.json', 'directivos.json', 'ia_uso.json', 'agenda.json']) if (existsSync(publico(n))) cpSync(publico(n), join(sitio, 'data', n));
  // el resumen del sábado y el registro del semáforo reales son públicos y no llevan montos; ejemplo.js no los trae
  if (!process.env.SIN_RESUMEN && existsSync(publico('resumen.json'))) cpSync(publico('resumen.json'), join(sitio, 'data/resumen.json'));
  if (existsSync(publico('semaforo.json'))) cpSync(publico('semaforo.json'), join(sitio, 'data/semaforo.json'));
  const salt = btoa(String.fromCharCode(...new Uint8Array(16).fill(7)));
  const clave = await derivarClave(CLAVE, salt);
  writeFileSync(join(sitio, 'data/cartera.enc.json'), JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter: 600000, salt, ...(await cifrar(datos, clave, salt)) }));

  const servidor = createServer((req, res) => {
    const ruta = join(sitio, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if (!ruta.startsWith(sitio) || !existsSync(ruta)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[extname(ruta)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(readFileSync(ruta));
  });
  await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${servidor.address().port}/`;

  const { chromium } = createRequire(import.meta.url)('playwright'); // CJS: respeta NODE_PATH
  const navegador = await chromium.launch();
  const contexto = await navegador.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
  const pagina = await contexto.newPage();
  // CHART_JS=<chart.umd.js de la versión 4.4.1>: el entorno de las capturas no baja Chart.js del CDN. Se lo sirve desde el disco y se le da
  // a la comprobación de la huella la que la app espera para esa dirección: solo para poder dibujar los gráficos en las capturas.
  if (process.env.CHART_JS) {
    const cuerpo = readFileSync(process.env.CHART_JS), url = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';
    await contexto.route(url, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: cuerpo }));
    await pagina.addInitScript(({ largo, huella }) => {
      const real = crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest = async (alg, datos) => datos.byteLength === largo ? Uint8Array.from(atob(huella), c => c.charCodeAt(0)).buffer : real(alg, datos);
    }, { largo: cuerpo.length, huella: 'bs/nf9FbdNouRbMiFcrcZfLXYPKiPaGVGplVbv7dLGECccEXDW+S3zjqSKR5ZEaD' });
  }
  await pagina.clock.setFixedTime(new Date(`${HOY}T15:00:00-03:00`));
  const bytes = { total: 0, archivos: {} }, errores = [];
  pagina.on('response', async r => { try { const n = new URL(r.url()).pathname.replace(/^\//, ''); if (/^(data|tools)\//.test(n)) { const t = (await r.body()).length; bytes.total += t; bytes.archivos[n] = (bytes.archivos[n] || 0) + t; } } catch { /* sin cuerpo */ } });
  pagina.on('pageerror', e => { errores.push(e.message); console.log('error de página:', e.message); });
  pagina.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|ERR_INTERNET/.test(m.text())) { errores.push(m.text()); console.log('consola:', m.text()); } });
  await pagina.goto(base);
  await pagina.fill('input[type=password]', CLAVE);
  await pagina.click('button[type=submit]');
  await pagina.waitForSelector('#app > :last-child .vista', { timeout: 30000, state: 'attached' });
  await pagina.waitForTimeout(1500);
  // lo que bajó la app hasta mostrar Hoy (la apertura), antes de visitar otras vistas
  const alAbrir = { total: bytes.total, archivos: { ...bytes.archivos } };
  return { pagina, bytes, alAbrir, errores, cerrar: async () => { await navegador.close(); servidor.close(); } };
}
