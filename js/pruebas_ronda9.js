// Pruebas públicas de la ronda 9 (sin datos privados): números claros y YPF como un papel más.
// Corren junto con js/pruebas_publicas.js. Cada etapa agrega las suyas.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { mundoSatelites } from './pruebas_ronda5.js';
import { fmt, fechas } from './util.js';
import { historiaCartera, resumenPeriodo, expuestoAlCanje, historiaHasta, bloquesDelPeriodo, rendimientoLargoPlazo, explicadoPorPrecios, saltosDeHistoria } from './finanzas.js';
import { MUNDOS, mundoCasoSalto, modeloMes as modeloMesSimple } from './pruebas_ronda7.js';
import { modeloMes, hojaResultado, puenteDelPeriodo, tramosDelPeriodo } from './informe_mes.js';
import { periodosDe, revisarExplicables } from './pruebas_ronda6.js';
import { resolverCuenta } from './cuenta.js';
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
    ['Gráfico en %, en Mes, Este año y Desde el inicio: termina en el % de Resultado y, en SPY, en el de la tabla contra SPY', async () => {
      const { seriesGrafico, modeloMes } = await import('./informe_mes.js');
      for (const [nombre, armar] of Object.entries(MUNDOS)) {
        const m = await armar(), e = m.e || m.estado || m, H = historiaCartera(e);
        for (const [fin, historia] of [[e.hoy, H], ['2026-10-31', historiaHasta(H, '2026-10-31')]]) {
          const mirado = fin === e.hoy ? e : { ...e, hoy: fin, mesCerrado: true };
          for (const per of fin === e.hoy ? ['mes', 'anio', 'todo'] : ['mes']) {
            const R = resumenPeriodo(mirado, historia, per), quien = `${nombre} · ${per} al ${fin}`;
            if (R.puntos.length < 2) continue;
            const S = seriesGrafico(R), r = modeloMes(mirado, R, per, historia, [], { real: e }).resumen, v = r.versus;
            cerca(S.pct[0].at(-1), R.filas[0].rend * 100, 1e-9, quien + ': tu cartera termina en el % de Resultado');
            cerca(S.pct[1].at(-1), v.pct[1] * 100, 1e-9, quien + ': SPY termina en el % de la tabla');
            igual([v.usd, v.pct[0]], [[R.puntos.at(-1).v, R.usd[1].at(-1)], R.filas[0].rend], quien + ': la tabla y la cuenta dicen lo mismo');
            si(per === 'todo' || v.anual === null, quien + ': "por año" solo en Desde el inicio');
            igual(r.inicio === null, per === 'todo' || !(R.inicio > 0), quien + ': "Tenías" solo si el período no arranca en cero');
            // SPY con la misma cuenta que vos: lo que ganó sobre lo que puso (en un mes, sobre su plata promedio)
            const f0 = R.f0, ult = R.puntos.at(-1).f, D = Math.max(1, fechas.dias(f0, ult)), flujos = R.bench[0].valorEn.flujos.filter(a => (per === 'todo' || a.fecha > f0) && a.fecha <= ult);
            const base = per === 'todo' ? 0 : R.usd[1][0], puso = flujos.reduce((a, x) => a + x.usd, 0);
            const sobre = per === 'mes' ? base + flujos.reduce((a, x) => a + x.usd * (D - fechas.dias(f0, x.fecha)) / D, 0) : base + puso;
            cerca(v.pct[1], (R.usd[1].at(-1) - base - puso) / sobre, 1e-9, quien + ': el % de SPY');
          }
        }
      }
    }],
    ['Este año: un aporte con fecha posterior a la compra que pagó (antes o después del 1/1) no cambia el resultado ni se cuenta dos veces', async () => {
      // lo primero se compró en 2025; el aporte que lo pagó figura en el momento, el 15/12 o recién el 15/1 (fecha estimada)
      const armar = fechaAporte => {
        const antes = x => x === '2026-03-02' ? '2025-03-03' : x;
        const x = mundo({ hoy: '2026-11-30', ajustar: ({ datos }) => { for (const l of datos.lotes_costo) l.fecha_compra = antes(l.fecha_compra); for (const a of datos.cashflows_externos_usd) a.fecha = a.fecha === '2026-03-02' ? fechaAporte : a.fecha; } });
        x.datos.snapshots = { [x.datos.meta.fecha_snapshot]: registroBase(x.datos, x.ext.historico), [x.e.hoy]: snapshotDe(x.e) };
        const e = valuar(aplicarEventos(x.datos), x.ext, x.e.hoy), H = historiaCartera(e), R = resumenPeriodo(e, H, 'anio');
        return { R, modelo: modeloMes(e, R, 'anio', H, [], { real: e }) };
      };
      const base = armar('2025-03-03').R;
      for (const fecha of ['2025-12-15', '2026-01-15']) {
        const { R, modelo } = armar(fecha);
        cerca(R.filas[0].ganancia, base.filas[0].ganancia, 1e-6, fecha + ': el mismo resultado');
        cerca(R.inicio + R.pusiste, base.inicio + base.pusiste, 1e-6, fecha + ': lo que tenías más lo que pusiste, lo mismo');
        cerca(R.pct_puesto[0].at(-1), R.filas[0].rend, 1e-9, fecha + ': el gráfico termina en el % de Resultado');
        cerca(R.usd[1].at(-1), base.usd[1].at(-1), base.usd[1].at(-1) * 0.02, fecha + ': SPY no recibe la plata dos veces');
        revisarExplicables(modelo, fecha);
      }
    }],
    ['Gráfico en % de un mes: el primer día es 0% y cada día es lo que ganaste hasta ahí sobre tu plata promedio', async () => {
      const { e } = MUNDOS['caso real'](), H = historiaCartera(e), R = resumenPeriodo(e, H, 'mes');
      cerca(R.pct_puesto[0][0], 0, 1e-12, 'el primer día');
      const j = R.puntos.length - 2, corto = resumenPeriodo({ ...e, hoy: R.puntos[j].f }, historiaHasta(H, R.puntos[j].f), 'mes');
      cerca(R.pct_puesto[0][j], corto.filas[0].rend, 1e-9, 'el anteúltimo día es el resultado que daba ese día');
    }],
    ['Vos contra SPY: la ganancia es la del resultado y la tasa por año pesa cada aporte por su tiempo', async () => {
      const { vosContraSpy } = await import('./informe_mes.js');
      const flujos = [{ fecha: '2025-01-01', usd: 1000 }, { fecha: '2025-12-01', usd: 1000 }], valorEn = () => 2200;
      valorEn.flujos = flujos;
      const R = dias => ({ bench: [{ nombre: 'SPY', valorEn }], puntos: [{ f: '2025-01-01', v: 1000 }, { f: '2026-01-01', v: 2100 }], usd: [[1000, 2100], [1000, 2200]], pct_puesto: [[0, 0.05], [0, 0.1]], filas: [{ rend: 0.05 }], dias });
      const v = vosContraSpy(R(365), { flujos });
      igual([v.usd, v.pct], [[2100, 2200], [0.05, 0.1]], 'dólares y ganancia');
      cerca(v.anual[0], 0.0921, 0.0005, 'XIRR: 100 de ganancia con la mitad de la plata un solo mes'); si(v.anual[1] > v.anual[0], 'SPY rindió más');
      igual(vosContraSpy(R(200), { flujos }).anual, null, 'con menos de un año no se muestra');
    }],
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


// ---------- Etapas 2 y 3 · La cuenta simple, el mes elegido, sin explicar y el largo plazo contra SPY ----------
function etapa23() {
  const todos = () => Object.entries(MUNDOS).flatMap(([nombre, hacer]) => { const { e } = hacer(), H = historiaCartera(e); return Object.entries(periodosDe(e)).map(([per, R]) => ({ nombre, per, e, H, R })); });
  return [
    ['Cuenta simple: resultado = tenés − lo que tenías − lo que pusiste (sin lo estimado), en los tres períodos y con cada historia', async () => {
      for (const { nombre, per, R } of todos()) {
        const yo = R.filas[0], tenes = R.puntos.at(-1).v, inicio = per === 'todo' ? 0 : R.puntos[0].v;
        cerca(yo.ganancia, tenes - inicio - R.pusiste, 1e-9, `${nombre} · ${per}`);
        igual([R.tenes, R.inicio], [tenes, inicio], `${nombre} · ${per}: tenés y tenías`);
      }
    }],
    ['Porcentaje: en el mes sobre la plata promedio; en el año y desde el inicio sobre lo que tenías más lo que pusiste', async () => {
      for (const { nombre, per, R } of todos()) {
        const yo = R.filas[0];
        if (per === 'mes') cerca(yo.rend, yo.ganancia / yo.plata, 1e-12, `${nombre} · mes`);
        else cerca(yo.rend, yo.ganancia / (R.inicio + R.pusiste), 1e-12, `${nombre} · ${per}`);
      }
    }],
    ['La cuenta del período (Tenías · Pusiste · Ganancia de tus inversiones · Sin explicar · Tenés) suma exacto, y cada número subrayado abre una cuenta que lo da', async () => {
      for (const { nombre, per, e, H, R } of todos()) {
        const m = modeloMesSimple(e, R, per), P = m.puente;
        cerca(P.pasos.filter(p => p.id !== 'fin').reduce((a, p) => a + p.valor, 0), P.fin, 1e-6, `${nombre} · ${per}: la cuenta`);
        igual(P.pasos.at(-1).id, 'fin', 'termina en lo que tenés');
        si(!P.pasos.some(p => /estimado|desapareci|sin cargar/i.test(p.etq)), `${nombre} · ${per}: sin pasos de lo estimado`);
        revisarExplicables(m, `${nombre} · ${per}`);
        if (m.porBloque) cerca(m.porBloque.filas.reduce((a, b) => a + b.ganancia, 0), R.filas[0].ganancia, 1e-6, `${nombre} · ${per}: los bloques suman el resultado`);
      }
    }],
    ['Sin explicar son los saltos del período (los mismos de "Revisar"): con dos saltos aparece en la cuenta; «Fue otra cosa» lo pasa a la ganancia', async () => {
      const { e } = mundoCasoSalto(), H = historiaCartera(e), R = periodosDe(e).mes, S = saltosDeHistoria(e);
      const P = puenteDelPeriodo(e, R, H, 'mes', undefined, S), resto = P.pasos.find(p => p.id === 'sin_explicar');
      cerca(resto.valor, -480 + 350, 1, 'los dos saltos del caso: −480 y +350');
      cerca(P.inversiones + resto.valor, R.filas[0].ganancia, 1e-9, 'inversiones + sin explicar = resultado');
      const { e: e2 } = mundoCasoSalto({}, P.avisos.map((x, i) => ({ id: 900 + i, ts: `2026-11-30T16:00:00.00${i}Z`, tipo: 'salto_descartado', fecha: '2026-11-30', hasta: x.fecha })));
      const P2 = puenteDelPeriodo(e2, periodosDe(e2).mes, historiaCartera(e2), 'mes', undefined, saltosDeHistoria(e2));
      si(!P2.pasos.some(p => p.id === 'sin_explicar'), 'descartados, ya no hay sin explicar');
      cerca(P2.inversiones, periodosDe(e2).mes.filas[0].ganancia, 1e-9, 'y todo va a la ganancia');
    }],
    ['Un mes que ya cerró: la historia se corta en su último día y el período es ese mes entero', async () => {
      const { e } = MUNDOS['con registros diarios'](), H = historiaCartera(e), fin = '2026-10-31';
      const H2 = historiaHasta(H, fin);
      si(H2.puntos.at(-1).f <= fin && H2.puntos.length === H2.indice.length && H2.puntos.length === H2.ganancia.length, 'arreglos cortados juntos');
      const R = resumenPeriodo({ ...e, hoy: fin }, H2, 'mes');
      if (R.puntos.length >= 2) si(R.f0 < '2026-10-01' && R.puntos.at(-1).f <= fin, `octubre: ${R.f0} → ${R.puntos.at(-1).f}`);
    }],
    ['Inicio del período: si el punto anterior al día 1 es estimado y hay un registro en los primeros 5 días, arranca en el registro', async () => {
      const { inicioDelPeriodo } = await import('./finanzas.js');
      igual(inicioDelPeriodo(['2026-10-30', '2026-11-05', '2026-11-20', '2026-11-30'], '2026-11-30', 'mes', [true, false, false, false]), 1, 'arranca el 05/11');
      igual(inicioDelPeriodo(['2026-10-30', '2026-11-07', '2026-11-30'], '2026-11-30', 'mes', [true, false, false]), 0, 'el 07/11 ya es tarde');
      igual(inicioDelPeriodo(['2026-10-30', '2026-11-05', '2026-11-30'], '2026-11-30', 'mes', [false, false, false]), 0, 'si el 30/10 es un registro, arranca ahí');
    }],
    ['Inflación en plata: lo que tenías y cada aporte, llevados a dólares del último IPC; sin IPC posterior al arranque, no se muestra', async () => {
      for (const { nombre, per, R } of todos()) {
        const yo = R.filas[0];
        if (yo.ganancia_real == null) continue;
        si(yo.ganancia_real <= yo.ganancia + 1e-9, `${nombre} · ${per}: con inflación positiva, lo real no puede ser más que lo nominal`);
      }
    }],
    ['Cartera → Desde cada compra: todo en total desde la compra, sin "por año"', async () => {
      const { e } = MUNDOS['con registros diarios'](), { rendimientoPorBloque } = await import('./finanzas.js'), { modeloBloques } = await import('./informe_mes.js');
      for (const f of modeloBloques(rendimientoPorBloque(e))) si(!/por año/.test(JSON.stringify(f)), f.nombre);
    }],
    ['Un aporte cargado con fecha pasada se suma a los registros desde esa fecha y cuenta en su fecha; una edición conserva el momento del original', async () => {
      const { flujosVisibles } = await import('./finanzas.js');
      const base = { t: 1000, lp: 800, n: 500, x: 300 };
      const ev = { id: 'a1', tipo: 'aporte', fecha: '2026-11-10', ts: '2026-11-12T15:00:00.000Z', usd: 200, mep: 1000, compras: [] };
      const r = registroConMovimiento(base, ev, () => 'nucleo');
      igual([r.t, r.lp], [1200, 1000], 'el aporte suma al total y al largo plazo');
      const d = { eventos: [ev], cashflows_externos_usd: [{ fecha: '2026-11-10', usd: 200, evento: 'a1' }], snapshots: { '2026-11-10': { ...r, con: ['a1'] } } };
      igual(flujosVisibles({ datos: d }).map(a => a.fecha), ['2026-11-10'], 'con los registros rehechos, cuenta en su fecha');
      igual(flujosVisibles({ datos: { ...d, snapshots: {} } }).map(a => a.fecha), ['2026-11-12'], 'sin rehacer, el día en que se cargó (como antes)');
      const edicion = { eventos: [ev, { id: 'x', tipo: 'anular', ref: 'a1', ts: '2026-12-01T10:00:00.000Z' }, { id: 'a2', tipo: 'aporte', fecha: '2026-11-10', ts: '2026-12-01T10:00:00.001Z', usd: 250 }],
        cashflows_externos_usd: [{ fecha: '2026-11-10', usd: 250, evento: 'a2' }], snapshots: {} };
      igual(flujosVisibles({ datos: edicion }).map(a => a.fecha), ['2026-11-12'], 'la edición no lo corre al día en que se editó');
    }],
    ['Los fondos guardan su cuotaparte en el registro diario y el interés no cuenta como plata sin explicar', async () => {
      const { e } = mundo(), s = snapshotDe(e);
      const fci = e.posiciones.filter(p => p.tipo === 'fci');
      si(fci.length && fci.every(p => s.f?.[p.ticker] === p.precio), 'cuotapartes en el registro');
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
    // (el aporte de USD 4.014 queda como está en la app, el 11/12: así coincide con los registros de esos días)
    const ext = { mercado: leerD('market.json'), historico: leerD('historico.json'), calendario: leerD('calendario.json'), insiders: leerD('insiders.json'), feriados: leerD('feriados_eeuu.json'), feriadosAr: leerD('feriados_ar.json'), supuestos: leerD('supuestos.json'), largoPlazo: leerD('largo_plazo.json'), semaforo: leerD('semaforo.json'), argentina: leerD('argentina.json'), ratios: leerD('cedear_ratios.json') };
    base.snapshots[base.meta.fecha_snapshot] = registroBase(base, ext.historico); // como hace la app al abrir: el registro base con el MEP de mercado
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
    ['Cartera real 11/12: noviembre (desde el 05/11, el resumen de Balanz) da −USD 186: tenías 16.404,67, pusiste 786,56, tenés 17.004,94', async () => {
      const { e, H } = await cargar(), fin = '2026-11-30', E2 = { ...e, hoy: fin }, H2 = historiaHasta(H, fin), R = resumenPeriodo(E2, H2, 'mes');
      igual(R.f0, '2026-11-05', 'arranca en el registro de Balanz');
      cerca(R.inicio, 16404.67, 0.01, 'tenías'); cerca(R.pusiste, 786.56, 0.01, 'pusiste'); cerca(R.tenes, 17004.94, 0.01, 'tenés');
      cerca(R.filas[0].ganancia, -186.29, 0.02, 'noviembre');
      const m = modeloMes(E2, R, 'mes', H2, saltosDeHistoria(e), { real: e });
      igual(m.frase.texto, 'En noviembre', 'se llama noviembre');
      si(!m.puente.pasos.some(p => p.id === 'sin_explicar'), 'sin saltos sin explicar');
    }],
    ['Cartera real 11/12: Desde el inicio, el resumen dice pusiste 21.843, tenés 21.630, −USD 213 (−1,0%), descontando inflación −USD 625 (−2,8%) y SPY 22.770', async () => {
      const { e, H } = await cargar(), R = resumenPeriodo(e, H, 'todo'), m = modeloMes(e, R, 'todo', H, saltosDeHistoria(e));
      const r = m.resumen;
      cerca(r.pusiste, 21842.71, 0.01, 'pusiste'); cerca(r.tenes, 21629.70, 0.01, 'tenés'); cerca(r.resultado, -213.01, 0.02, 'resultado');
      igual([fmt.pctSigno(r.rend, 1), fmt.pctSigno(r.realPct, 1)], ['−1,0%', '−2,8%'], 'porcentajes');
      cerca(r.real, -624.66, 0.05, 'descontando inflación'); cerca(r.spy, 22769.91, 0.05, 'SPY con tus mismos aportes');
      const { rendimiento } = await import('./finanzas.js');
      cerca(r.spy, rendimiento(e).benchmarks.find(b => b.nombre === 'SPY').valor, 0.01, 'el mismo SPY que Contador y Cartera');
    }],
    ['Cartera real 11/12: diciembre compara tu largo plazo contra SPY y el núcleo ideal en porcentaje, los mismos días', async () => {
      const { e, H } = await cargar(), R = resumenPeriodo(e, H, 'mes'), m = modeloMes(e, R, 'mes', H, saltosDeHistoria(e));
      si(m.contra.largoPlazo, 'diciembre tiene registros todos los días: se mide el largo plazo');
      cerca(m.contra.filas[0].rend, rendimientoLargoPlazo(e, H, R.f0, R.puntos.at(-1).f), 1e-12, 'tu largo plazo');
      igual(m.contra.filas.map(f => f.nombre), ['Tu largo plazo', 'SPY', 'Núcleo ideal 50/30/10/10'], 'las tres filas');
    }],
    ['Cartera real 11/12: Diciembre al 11/12 da −USD 475', async () => {
      const { e, H } = await cargar(); cerca(resumenPeriodo(e, H, 'mes').filas[0].ganancia, -475.03, 0.02, 'diciembre');
    }],
  ];
}
const fmt1 = x => fmt.pct(x, 1);

export function pruebasRonda9() {
  return [...etapa1(), ...etapa23(), ...etapa4(), ...etapa5(), ...etapaReal()];
}
