// Pruebas públicas de la ronda 9 (sin datos privados): números claros y YPF como un papel más.
// Corren junto con js/pruebas_publicas.js. Cada etapa agrega las suyas.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { mundoSatelites } from './pruebas_ronda5.js';
import { fmt } from './util.js';
import { historiaCartera, resumenPeriodo, expuestoAlCanje } from './finanzas.js';
import { snapshotDe, registroConMovimiento } from './estado.js';
import { aplicarEventos, valuar, empresaDe, porGrupo, NOMBRE_GRUPO, registroBase, mepDeMercado, preciosDelDia } from './estado.js';
import { evaluarReglas, repartirAporteTotal } from './motor.js';
import { ejemplo } from './ejemplo.js';
import { readFileSync, readdirSync } from 'node:fs';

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


// ---------- Etapa 1 · Datos ----------
function etapa1() {
  return [
    ['Registro base: se valúa con el MEP de mercado de ese día y no con el del resumen del broker', async () => {
      const { datos, ext } = ejemplo({ hoy: '2026-11-30' }), f = datos.meta.fecha_snapshot, mepResumen = datos.meta.tc_snapshot.mep;
      const mepMercado = mepDeMercado(ext.historico, f);
      si(mepMercado > 0 && mepMercado !== mepResumen, `el ejemplo tiene dos MEP distintos ese día: ${mepMercado} y ${mepResumen}`);
      const viejo = registroBase(datos, null), nuevo = registroBase(datos, ext.historico);
      // en el ejemplo solo los fondos en dólares y la caja en dólares no dependen del MEP: USD 2.500 × 1,1 y USD 120
      const enDolares = 2500 * 1.1 + 120, enPesos = (viejo.t - enDolares) * mepResumen;
      cerca(viejo.mep, mepResumen, 1e-9, 'sin histórico queda el del resumen');
      cerca(nuevo.mep, mepMercado, 1e-9, 'el registro guarda el MEP de mercado');
      cerca(nuevo.t, enPesos / mepMercado + enDolares, 0.011, 'valor = pesos ÷ MEP de mercado + dólares');
      si(Math.abs(nuevo.t - viejo.t) > 1, 'el cambio de MEP mueve el registro');
      igual(mepDeMercado(ext.historico, '1999-01-01'), null, 'un día sin MEP en el histórico');
    }],
    ['Registro del día: solo se guarda si los precios son de ese día', async () => {
      const e = (generado, hoy, origen = 'mercado') => ({ hoy, precios: { origen, generado } });
      igual(preciosDelDia(e('2026-12-11T20:30:00Z', '2026-12-11')), true, 'precios de hoy');
      igual(preciosDelDia(e('2026-12-10T20:30:00Z', '2026-12-11')), false, 'precios de ayer: no se guarda');
      igual(preciosDelDia(e('2026-12-11T20:30:00Z', '2026-12-12')), false, 'sábado con los del viernes: no se guarda');
      igual(preciosDelDia(e(null, '2026-12-11', 'archivo')), false, 'precios del archivo base: no se guarda');
      si(/preciosDelDia\(S\.estado\)/.test(leer('./app.js')), 'app.js usa preciosDelDia para guardar el registro');
    }],
  ];
}

// ---------- Etapa 4 · YPF como un papel más ----------
// Datos como los de antes de la ronda 9 (INVENTADOS): YPFD y la ON de YPF en un bloque aparte y R6 como "Bloque YPF".
const viejos = () => {
  const { datos, ext } = ejemplo({ hoy: '2026-11-30' });
  datos.posiciones.find(p => p.ticker === 'YPFD').bloque = 'satelite_ypf';
  Object.assign(datos.posiciones.find(p => p.ticker === 'ON1'), { bloque: 'satelite_ypf' }); delete datos.posiciones.find(p => p.ticker === 'ON1').empresa;
  delete datos.objetivos_por_activo.YPFD; delete datos.objetivos_por_activo.ON1;
  Object.assign(datos.reglas.find(r => r.id === 'R6'), { politica: 'Bloque YPF', objetivo: 0.1, maximo_aceptado: 0.2 }); delete datos.reglas.find(r => r.id === 'R6').tope;
  return { datos, ext };
};
const jsDe = () => readdirSync(new URL('./', import.meta.url)).filter(f => f.endsWith('.js') && !f.startsWith('pruebas'))
  .map(f => [f, leer('./' + f)]).concat(readdirSync(new URL('./ui/', import.meta.url)).map(f => ['ui/' + f, leer('./ui/' + f)]));

function etapa4() {
  return [
    ['Datos viejos: YPFD pasa a Satélites (Argentina), la ON a Renta fija, las dos "sin compras" y atadas a YPF; R6 pasa a tope por empresa', async () => {
      const { datos } = viejos(), d = aplicarEventos(datos);
      const por = t => d.posiciones.find(p => p.ticker === t);
      igual([por('YPFD').bloque, por('ON1').bloque, por('YPFD').empresa, por('ON1').empresa], ['satelite_argentina', 'renta_fija_ars', 'YPF', 'YPF'], 'bloques y empresa');
      igual([d.objetivos_por_activo.YPFD, d.objetivos_por_activo.ON1], [{ accion: 'Sin compras', recibe_aportes: false }, { accion: 'Sin compras', recibe_aportes: false }], 'sin compras en objetivos_por_activo');
      const R6 = d.reglas.find(r => r.id === 'R6');
      igual([R6.tope, R6.politica, 'objetivo' in R6, 'maximo_aceptado' in R6], [0.1, 'Límite por empresa', false, false], 'R6');
      igual(aplicarEventos(d).reglas.find(r => r.id === 'R6'), R6, 'migrar dos veces da lo mismo');
    }],
    ['Los grupos son núcleo, satélites, renta fija, emergencia y caja: no hay grupo "ypf" y el de renta fija se llama "Renta fija"', async () => {
      const { e } = mundo();
      igual(porGrupo(e).map(g => g.nombre), ['Núcleo', 'Satélites', 'Renta fija', 'Emergencia', 'Caja'], 'nombres');
      igual(e.posiciones.map(p => [p.ticker, p.grupo]).filter(([t]) => ['YPFD', 'ON1'].includes(t)), [['YPFD', 'satelite'], ['ON1', 'renta_fija']], 'YPFD satélite, ON renta fija');
      si(!('ypf_lp' in e) && !('ypf_usd' in e) && !('ypf' in NOMBRE_GRUPO), 'sin campos de YPF en el estado');
    }],
    ['No queda el grupo "ypf" en js/ (fuera de las pruebas): ni como grupo, ni ypf_lp, ni el hito, ni el bloque', async () => {
      const malos = [];
      for (const [f, t] of jsDe()) {
        for (const l of t.split('\n')) if (/['"]ypf['"]|ypf_(lp|usd)|\.ypf\b|hitos\.ypf|grupo === 'ypf'|Bloque YPF/.test(l)) malos.push(`${f}: ${l.trim().slice(0, 80)}`);
      }
      igual(malos, [], 'restos del grupo ypf');
    }],
    ['R6 es un tope por empresa: YPFD + la ON de YPF suman contra el 10% del largo plazo y avisan; las demás empresas no', async () => {
      const { e } = mundoSatelites({ ypf: 0.08, on: 0.044 });
      const ypf = e.empresas.find(x => x.empresa === 'YPF');
      cerca(ypf.pct_lp, 0.124, 0.002, 'YPF = acción + bono');
      igual(ypf.tickers.sort(), ['ON1', 'YPFD'], 'qué suma');
      const r6 = evaluarReglas(e).find(r => r.id === 'R6');
      igual([r6.nivel, r6.activa, r6.politica], ['alerta', true, 'Límite por empresa'], 'R6 avisa');
      si(/YPF 12,\d%/.test(r6.detalle) && /YPFD \+ ON1|ON1 \+ YPFD/.test(r6.detalle) && /10%/.test(r6.detalle), r6.detalle);
      const { e: e2 } = mundoSatelites({ ypf: 0.05, on: 0.03 });
      igual(evaluarReglas(e2).find(r => r.id === 'R6').nivel, 'ok', 'YPF 8% está bajo el tope');
      si(!e.empresas.some(x => ['SPY', 'EFA', 'EEM', 'IWM', 'FCIP', 'FCID'].includes(x.empresa)), 'ni el núcleo ni los fondos son una empresa');
    }],
    ['R5 cuenta solo los satélites (con YPFD, sin la ON) y R6B cuenta las ON argentinas por su tipo', async () => {
      const { e } = mundoSatelites({ nvda: 0.03, pamp: 0.03, ypf: 0.08, on: 0.05 });
      cerca(e.satelites_lp, 0.14, 0.003, 'satélites = NVDA + PAMP + YPFD');
      cerca(e.renta_fija_lp, 0.05, 0.003, 'la ON está en renta fija');
      const R5 = evaluarReglas(e).find(r => r.id === 'R5');
      si(R5.nivel === 'ok' && !/YPF/.test(R5.detalle), R5.detalle);
      const { e: e2 } = mundoSatelites({ on: 0.1, ajustar: x => { x.datos.posiciones.find(p => p.ticker === 'ON1').riesgo_ar = false; } });
      const sinMarca = e2.argentina_usd, { e: e3 } = mundoSatelites({ on: 0.1 });
      cerca(sinMarca, e3.argentina_usd, 1e-9, 'una ON sin marca riesgo_ar cuenta igual: es de tipo ON');
    }],
    ['Núcleo y satélites siempre como % del largo plazo: el anillo de Cartera usa pct_lp y la reserva queda afuera', async () => {
      const { e } = mundo(), g = Object.fromEntries(porGrupo(e).map(x => [x.clave, x]));
      cerca(g.nucleo.pct_lp, e.nucleo_lp, 1e-12, 'núcleo'); cerca(g.satelite.pct_lp, e.satelites_lp, 1e-12, 'satélites'); cerca(g.renta_fija.pct_lp, e.renta_fija_lp, 1e-12, 'renta fija');
      igual(g.emergencia.pct_lp, null, 'la reserva no es parte del largo plazo');
      si(Math.abs(g.nucleo.pct - g.nucleo.pct_lp) > 1e-6, 'no es el % del total');
      si(/fmt\.pct\(g\.pct_lp\)/.test(leer('./ui/cartera.js')), 'la leyenda muestra pct_lp');
    }],
    ['Cartera, Informes y Hoy: el tercer medidor de Hoy es Satélites contra el objetivo de R5', async () => {
      const hoy = leer('./ui/hoy.js');
      si(/ind\('Satélites'/.test(hoy) && /R5/.test(hoy) && !/ind\('YPF'/.test(hoy), 'Hoy muestra Núcleo, Emergencia y Satélites');
    }],
  ];
}

// ---------- Con tu cartera real del 11/12/2026 ----------
// La copia de ese día está en tools/grabadas/dia_2026_12_11/ con la cartera CIFRADA (la clave no está en el repo): estas pruebas la descifran con la
// variable TABLERO_CLAVE y, sin ella, se saltean (así corren en tu máquina y no en Actions sin el secreto).
function etapaReal() {
  if (!process.env.TABLERO_CLAVE) return [];
  const D = './grabadas/dia_2026_12_11/', leerD = f => JSON.parse(readFileSync(new URL('../tools/' + D.slice(2) + f, import.meta.url), 'utf8'));
  const cargar = async () => {
    const { derivarClave, descifrar } = await import('./cripto.js');
    const sobre = leerD('cartera.enc.json'), base = await descifrar(sobre, await derivarClave(process.env.TABLERO_CLAVE, sobre.salt));
    // el aporte de USD 4.014 es del 10/12 (los boletos son de ese día) y el registro del 10/12 se rehace con él
    const ev = base.eventos.find(e => e.tipo === 'aporte' && e.usd === 4014);
    if (ev && ev.fecha !== '2026-12-10') {
      const pos = new Map(valuar(aplicarEventos(base, []), {}, '2026-12-11').posiciones.map(p => [p.ticker, p]));
      ev.fecha = '2026-12-10';
      base.snapshots['2026-12-10'] = registroConMovimiento(base.snapshots['2026-12-10'], ev, t => pos.get(t)?.grupo, t => !!pos.get(t) && expuestoAlCanje(pos.get(t)));
    }
    const ext = { mercado: leerD('market.json'), historico: leerD('historico.json'), calendario: leerD('calendario.json'), insiders: leerD('insiders.json'), feriados: leerD('feriados_eeuu.json'), feriadosAr: leerD('feriados_ar.json'), supuestos: leerD('supuestos.json'), largoPlazo: leerD('largo_plazo.json'), semaforo: leerD('semaforo.json'), argentina: leerD('argentina.json'), ratios: leerD('cedear_ratios.json') };
    const datos = aplicarEventos(base, []), e = valuar(datos, ext, '2026-12-11');
    datos.snapshots['2026-12-11'] = snapshotDe(e);
    return { base, ext, datos, e, H: historiaCartera(e) };
  };
  return [
    ['Cartera real 11/12: el registro base del 05/11 vale USD 16.404,67 con el MEP de mercado 1.580,90', async () => {
      const { base, ext } = await cargar(), r = registroBase(base, ext.historico);
      cerca(r.t, 16404.67, 0.005, 'registro base'); cerca(r.mep, 1580.9, 1e-9, 'MEP');
    }],
    ['Cartera real 11/12: Satélites 14,7% y Renta fija 13,5% del largo plazo; YPF 12,4% avisa en R6; R5 no está al tope; la ON sigue siendo riesgo argentino', async () => {
      const { e } = await cargar(), R = Object.fromEntries(evaluarReglas(e).map(r => [r.id, r]));
      igual([fmt1(e.satelites_lp), fmt1(e.renta_fija_lp), fmt1(e.empresas.find(x => x.empresa === 'YPF').pct_lp)], ['14,7%', '13,5%', '12,4%'], 'satélites, renta fija, YPF');
      igual([R.R6.nivel, R.R5.nivel], ['alerta', 'ok'], 'R6 avisa, R5 no');
      si(e.posiciones.find(p => p.ticker === 'YM43O').grupo === 'renta_fija' && e.posiciones.find(p => p.ticker === 'YPFD').grupo === 'satelite', 'YM43O en renta fija, YPFD en satélites');
      si(e.argentina_usd >= e.posiciones.find(p => p.ticker === 'YM43O').valor_usd, 'YM43O cuenta como riesgo argentino');
    }],
    ['Cartera real 11/12: Desde el inicio pusiste USD 21.843, tenés 21.630 y el resultado es −USD 213 (−1,0%), sin la diferencia por lo estimado', async () => {
      const { e, H } = await cargar(), T = resumenPeriodo(e, H, 'todo'), f = T.filas[0];
      cerca(T.pusiste, 21842.71, 0.01, 'pusiste'); cerca(T.tenes, 21629.70, 0.01, 'tenés'); cerca(f.ganancia, -213.01, 0.02, 'resultado');
      igual(fmt.pctSigno(f.rend), '−1,0%', 'porcentaje sobre lo que pusiste');
    }],
    ['Cartera real 11/12: Diciembre al 11/12 da −USD 475', async () => {
      const { e, H } = await cargar(); cerca(resumenPeriodo(e, H, 'mes').filas[0].ganancia, -475.03, 0.02, 'diciembre');
    }],
  ];
}
const fmt1 = x => fmt.pct(x, 1);

export function pruebasRonda9() {
  return [...etapa1(), ...etapa4(), ...etapa5(), ...etapaReal()];
}
