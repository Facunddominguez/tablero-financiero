// Capturas de la ronda 5 (390 × 844): el paso del aporte con el núcleo en su objetivo y la tabla de satélites editable.
// Usa la cartera INVENTADA de js/ejemplo.js ajustada para que el núcleo pese 75% de LP y NVDA esté abajo de su objetivo
// (NUCLEO_EN_OBJETIVO=1, ver tools/sitio_ejemplo.mjs). Necesita `playwright`; no forma parte de las pruebas públicas.
// Uso: NODE_PATH=$(npm root -g) node tools/capturas_ronda5.mjs docs/capturas
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

process.env.NUCLEO_EN_OBJETIVO = '1';
process.env.SIN_RESUMEN = '1';
const { abrirApp } = await import('./sitio_ejemplo.mjs');
const salida = resolve(process.argv[2] || 'capturas');
mkdirSync(salida, { recursive: true });
const { pagina, cerrar } = await abrirApp();
const ir = async h => { await pagina.evaluate(x => { location.hash = x; }, h); await pagina.waitForTimeout(900); };

// Hoy: el paso "Aportá" con el detalle abierto (ahí está el por qué y quién no recibe)
await ir('hoy');
await pagina.locator('.paso-detalle > summary').first().click();
await pagina.waitForTimeout(200);
await pagina.screenshot({ path: join(salida, 'ronda5-hoy-aporte.png'), fullPage: true });

// Aportar → cuánto invierto: el mismo reparto, con las compras
await ir('aportar');
await pagina.screenshot({ path: join(salida, 'ronda5-aportar.png'), fullPage: true });

// Informes → Trimestral: la tabla de satélites con el objetivo y "Recibe aportes" editables, con un cambio que pasa R5
await ir('informes/trimestral');
const sec = pagina.locator('section', { has: pagina.locator('h2', { hasText: 'Satélites: banda y objetivo' }) });
await sec.scrollIntoViewIfNeeded();
await sec.screenshot({ path: join(salida, 'ronda5-satelites.png') });
await sec.locator('input[type=text]').first().fill('20');
await pagina.waitForTimeout(200);
await sec.screenshot({ path: join(salida, 'ronda5-satelites-error.png') });
await cerrar();
console.log('capturas en', salida);
