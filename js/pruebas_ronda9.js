// Pruebas públicas de la ronda 9 (sin datos privados): números claros y YPF como un papel más.
// Corren junto con js/pruebas_publicas.js. Cada etapa agrega las suyas.
import { igual, si } from './pruebas_ronda2.js';
import { readFileSync } from 'node:fs';

const leer = p => readFileSync(new URL(p, import.meta.url), 'utf8');

// Un document mínimo: lo justo para armar nodos con h() sin navegador.
function conDocumento(fn) {
  const antes = globalThis.document, antesNode = globalThis.Node;
  globalThis.Node = class {};
  globalThis.document = { createElement(tag) {
    if (/[#.\s]/.test(tag)) { const e = new Error(`"${tag}" no es un nombre de etiqueta válido`); e.name = 'InvalidCharacterError'; throw e; }
    const attrs = {};
    const e = { tagName: tag.toUpperCase(), className: '', id: '', attrs, dataset: {}, setAttribute(k, v) { attrs[k] = v; if (k === 'id') e.id = v; }, addEventListener() {}, append() {} };
    return e;
  } };
  try { return fn(); } finally { if (antes === undefined) delete globalThis.document; else globalThis.document = antes; if (antesNode === undefined) delete globalThis.Node; else globalThis.Node = antesNode; }
}

// ---------- Etapa 5 · El resto ----------
function etapa5() {
  return [
    ['util.h: "main#principal" arma un <main id="principal"> y no una etiqueta inválida', async () => {
      const { h } = await import('./util.js');
      const e = conDocumento(() => h('main#principal.vista', { tabindex: '-1' }));
      igual([e.tagName, e.id, e.className, e.attrs.tabindex], ['MAIN', 'principal', 'vista', '-1'], 'main#principal.vista');
      const solo = conDocumento(() => h('main', { id: 'principal' }));
      igual([solo.tagName, solo.id], ['MAIN', 'principal'], "h('main', { id: 'principal' })");
    }],
    ['El marco de la app arma <main id="principal"> con un id, no con "main#principal" pegado al nombre', async () => {
      const app = leer('./app.js');
      si(/h\('main', \{ id: 'principal'/.test(app), 'app.js debe usar h(\'main\', { id: \'principal\' })');
    }],
    ['Resumen del sábado: la hoja se abre sola una vez por navegación, no en cada redibujado', async () => {
      const { abrirUnaVez, nuevaNavegacion } = await import('./ui/resumen.js');
      nuevaNavegacion();
      igual(abrirUnaVez('2026-12-05'), true, 'la primera vez abre');
      igual(abrirUnaVez('2026-12-05'), false, 'un redibujado (sincronizar, precios) no la reabre');
      igual(abrirUnaVez('2026-12-05'), false, 'ni el segundo');
      nuevaNavegacion();
      igual(abrirUnaVez('2026-12-05'), true, 'otra navegación la vuelve a abrir');
      igual(abrirUnaVez('2026-12-12'), true, 'un resumen nuevo, también');
      si(/nuevaNavegacion\(\); pintar\(\)/.test(leer('./app.js')), 'app.js reinicia la apertura en cada hashchange');
    }],
    ['humo.mjs corre en GitHub Actions (workflow Pruebas)', async () => {
      const yml = readFileSync(new URL('../.github/workflows/pruebas.yml', import.meta.url), 'utf8');
      si(/node tools\/humo\.mjs/.test(yml) && /playwright/.test(yml), 'el workflow no corre tools/humo.mjs');
      si(/--with-deps chromium/.test(yml), 'instala Chromium');
    }],
  ];
}

export function pruebasRonda9() {
  return [...etapa5()];
}
