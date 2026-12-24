// Pantalla Informes: cinco informes de una página, imprimibles (window.print + CSS de impresión).
import { h, fmt, fechas, suma } from '../util.js';
import { costosAnuales, brechaAportes, resumenPeriodo } from '../finanzas.js';
import { NOMBRE_GRUPO } from '../estado.js';
import { riesgo } from '../riesgo.js';
import { nombreRegla } from '../ideas.js';
import { puntajePredicciones, compararFantasmas, contraReferencia, HORIZONTES } from '../diario.js';
import { nuevaPrediccion, borrarPrediccion, editarFantasma, borrarFantasma, editarReferencias } from './diario.js';
import { tablaSatelites } from './satelites.js';
import { tabla, chip, aviso, boton, NIVEL, signoClase, parteRiesgo } from './comun.js';
import { informeMes, datosRendimiento, seccionOrigen, tablaReglas } from './informe_mes.js';
import { informeProyeccion } from './proyeccion.js';
import { seccionesArgentina } from './argentina.js';
import { seccionClima } from './clima.js';
import { informeCalendario } from './calendario.js';

export const INFORMES = [['mes', 'Rendimiento'], ['proyeccion', 'Proyección'], ['trimestral', 'Trimestral'], ['calendario', 'Calendario'], ['contador', 'Contador']];
const dato = (etq, valor, sub) => h('div', h('p.dato-etq', etq), h('p.dato-valor', valor), sub ? h('p.dato-sub', sub) : null);
const color = (n, txt) => h('span.' + (signoClase(n) || 'plano'), txt);
const hoja = (titulo, sub, ...secciones) => h('article.informe', h('header.informe-cab', h('h1', titulo), h('p', sub)), secciones);
const sec = (titulo, ...c) => h('section', h('h2', titulo), c);

// ---------- Riesgo ----------
// Peso contra riesgo por bloque, un mes malo y dos escenarios. Cartera de largo plazo, sin la emergencia.
function seccionRiesgo(e) {
  const r = riesgo(e);
  if (!r) return sec('Riesgo', h('p.nota', 'Todavía no hay historia de precios para medirlo.'));
  const { peor_cada_uno: peor, crisis } = r.escenarios;
  const caida = (nombre, x) => x == null ? null : `${nombre} ${fmt.pctSigno(x, 0)}`;
  const detalle = [...Object.entries(crisis.series).filter(([k]) => k !== 'MEP').map(([k, v]) => caida(k, v)), caida('el peso contra el dólar MEP', crisis.series.MEP)].filter(Boolean).join(', ');
  return sec('Riesgo',
    tabla([
      { titulo: 'Bloque', celda: b => h('strong', b.nombre) }, { titulo: 'Peso', num: 1, celda: b => fmt.pct(b.peso) },
      { titulo: '% del riesgo', num: 1, celda: b => parteRiesgo(b.riesgo) }, { titulo: 'USD', num: 1, celda: b => fmt.num(b.usd) },
    ], r.bloques, { pie: ['Total', fmt.pct(1, 0), fmt.pct(1, 0), fmt.num(r.valor)] }),
    h('div.resumen', { style: 'margin:1rem 0' },
      dato('Un mes malo', fmt.usd(r.mes_malo_usd), `${fmt.pct(r.mes_malo_pct)}: de cada ${Math.round(1 / r.percentil)} meses, uno sería así de malo o peor`),
      dato('Peor mes de cada activo, todos juntos', fmt.usd(peor.usd), `${fmt.pct(peor.pct)} de la cartera`),
      dato('Crisis argentina', fmt.usd(crisis.usd), `${fmt.pct(crisis.pct)} · ${detalle}`)),
    h('p.nota', 'Las cifras son pérdidas posibles, no pronósticos. "Un mes malo" supone que los meses se reparten como una campana. Si un bloque tiene más riesgo que peso, mueve la cartera más de lo que parece.'),
    h('ul.lista-simple.supuestos', r.supuestos.map(s => h('li', s))));
}

// ---------- Diario ----------
// "+12,0%" arriba y, abajo, cuánto hizo la referencia y la diferencia.
const contra = (x, nombre) => x == null ? '—' : [color(x.rend, fmt.pctSigno(x.rend, 1)),
  h('span.desglose', h('span', `${nombre} ${fmt.pctSigno(x.ref, 1)}`), h('span', `diferencia ${fmt.pp(x.dif)}`))];
const pedirSeries = faltan => faltan.length ? aviso(`Sin historia de precios: ${faltan.join(', ')}. Se baja sola en la próxima actualización de precios, después de sincronizar.`, 'alerta') : null;

// Cada satélite contra su referencia (Trimestral).
function seccionReferencias(ctx) {
  const e = ctx.estado, { filas, faltan } = contraReferencia(e);
  if (!filas.length) return null;
  return sec('Satélites contra su referencia',
    tabla([
      { titulo: 'Activo', celda: f => [h('strong.num', f.ticker), h('small.desglose', `contra ${f.referencia}`)] },
      { titulo: '3 meses', num: 1, celda: f => contra(f.tres, f.referencia) },
      { titulo: '12 meses', num: 1, celda: f => contra(f.doce, f.referencia) },
      { titulo: 'Desde tu compra', num: 1, celda: f => [contra(f.compra, f.referencia), f.desde ? h('span.desglose', fmt.fecha(f.desde)) : null] },
    ], filas),
    pedirSeries(faltan),
    h('p.nota', { style: 'margin-top:.6rem' }, 'Precios en dólares de EE.UU. con dividendos, sin el dólar de los CEDEAR (afecta igual a los dos).'),
    h('div.acciones.izq.no-imprimir', { style: 'margin-top:.6rem' }, boton('Cambiar las referencias', () => editarReferencias(ctx), 'chico')));
}

const ORIGEN = { radar: 'Radar', watchlist: 'Watchlist' };
// Predicciones y seguidas sin comprar: es una sección de Radar (antes era una pestaña de Informes).
function diario(ctx) {
  const e = ctx.estado, d = e.datos, p = puntajePredicciones(d.predicciones);
  const orden = (a, b) => a.vence < b.vence ? -1 : a.vence > b.vence ? 1 : 0;
  const abiertas = (d.predicciones || []).filter(x => typeof x.cumplio !== 'boolean').sort(orden);
  const cerradas = (d.predicciones || []).filter(x => typeof x.cumplio === 'boolean').sort(orden).reverse();
  const fantasmas = compararFantasmas(e);
  const enlace = (txt, fn) => h('button.enlace.accion-fila', { type: 'button', onclick: fn }, txt);
  const columnas = [
    { titulo: 'Predicción', celda: x => [x.ticker && !x.texto.includes(x.ticker) ? h('strong.num', x.ticker + ' ') : null, x.texto, h('small.desglose', `cambiaría de idea si: ${x.cambio}`),
      h('span.acciones-fila.no-imprimir', enlace('Editar', () => nuevaPrediccion(ctx, '', x)), enlace('Borrar', () => borrarPrediccion(ctx, x)))] },
    { titulo: 'Prob.', num: 1, celda: x => fmt.pct(x.probabilidad, 0) },
    { titulo: 'Vence', num: 1, celda: x => [fmt.fecha(x.vence), typeof x.cumplio !== 'boolean' && x.vence <= e.hoy ? h('div', chip('Falta marcarla', 'alerta')) : null] },
  ];
  return {
    predicciones: [
    sec('Qué tan bien predecís',
      p.resueltas ? [
        h('div.resumen',
          dato('Puntaje de Brier', fmt.num(p.brier, 3), '0 es perfecto; decir siempre 50% da 0,250'),
          dato('Resueltas', fmt.num(p.resueltas), `${p.pendientes} ${p.pendientes === 1 ? 'abierta' : 'abiertas'}`)),
        tabla([
          { titulo: 'Cuando dijiste', celda: r => `${fmt.num(r.desde * 100)} a ${fmt.num(r.hasta * 100)}%` },
          { titulo: 'Cuántas', num: 1, celda: r => fmt.num(r.cantidad) },
          { titulo: 'En promedio', num: 1, celda: r => r.esperado == null ? '—' : fmt.pct(r.esperado, 0) },
          { titulo: 'Se cumplieron', num: 1, celda: r => r.acierto == null ? '—' : fmt.pct(r.acierto, 0) },
        ], p.rangos),
        h('p.nota', { style: 'margin-top:.6rem' }, 'Estás bien calibrado cuando "Se cumplieron" se parece a "En promedio". Con pocas predicciones, todavía dice poco.'),
      ] : h('p.nota', 'Todavía no venció ninguna predicción.'),
      h('div.acciones.izq.no-imprimir', { style: 'margin-top:.75rem' }, boton('Anotar una predicción', () => nuevaPrediccion(ctx), 'chico'))),
    abiertas.length ? sec('Abiertas', tabla(columnas, abiertas)) : null,
    cerradas.length ? sec('Resueltas', tabla([...columnas, { titulo: 'Resultado', celda: x => chip(x.cumplio ? 'Se cumplió' : 'No se cumplió', x.cumplio ? 'ok' : 'mal') }], cerradas)) : null,
  ],
    seguidas: [
    sec('Seguidas sin comprar',
      h('p.nota', 'Lo que anotaste sin comprar, contra SPY desde esa fecha. Se anota desde Radar.'),
      pedirSeries(fantasmas.faltan),
      fantasmas.grupos.map(g => h('div.fantasma-grupo',
        h('h3', `${g.nombre} · ${ORIGEN[g.origen] || g.origen} · desde el ${fmt.fecha(g.fecha)}`),
        h('p.acciones-fila.no-imprimir', enlace('Editar', () => editarFantasma(ctx, g)), enlace('Borrar', () => borrarFantasma(ctx, g))),
        tabla([
          { titulo: 'Ticker', celda: f => [h('strong.num', f.ticker), g.filas.length > 1 && g.filas.includes(f) ?h('span.acciones-fila.no-imprimir', enlace('Quitar', () => borrarFantasma(ctx, g, f.ticker))) : null] },
          ...HORIZONTES.map(n => ({ titulo: `${n} ${n === 1 ? 'mes' : 'meses'}`, num: 1, celda: f => contra(f.plazos[n], 'SPY') })),
          { titulo: 'Hasta hoy', num: 1, celda: f => contra(f.hoy, 'SPY') },
        ], g.promedio ? [...g.filas, { ticker: 'Promedio', ...g.promedio }] : g.filas))),
      fantasmas.grupos.length ? null : h('p.nota', 'Todavía no hay ninguna.'))],
  };
}
export const seccionPredicciones = ctx => diario(ctx).predicciones;
export const seccionSeguidas = ctx => diario(ctx).seguidas;

// ---------- Trimestral ----------
function trimestral(ctx) {
  const e = ctx.estado, d = e.datos, c = costosAnuales(e), R = Object.fromEntries(ctx.plan.reglas.map(x => [x.id, x]));
  // Mismos números que Informes → Rendimiento → "Desde el inicio".
  const { historia } = datosRendimiento(e);
  const T = resumenPeriodo(e, historia, 'todo');
  const br = brechaAportes(e);
  const [yo, spy] = T.filas || [];
  const sat = e.posiciones.filter(p => p.grupo === 'satelite');
  const fuera = sat.filter(p => { const b = d.objetivos_por_activo[p.ticker]?.banda; return b && (p.pct_lp < b[0] || p.pct_lp > b[1]); });
  const item = (bien, titulo, detalle) => h('li', h('span.' + (bien ? 'sube' : 'baja'), bien ? '✓' : '!'), h('div', h('strong', titulo), h('small', detalle)));
  const t = Math.ceil(fechas.nMes(e.hoy) / 3);
  return hoja('Revisión trimestral', `T${t} ${fechas.anio(e.hoy)} · al ${fmt.fecha(e.hoy)}`,
    sec('Checklist', h('ul.checklist',
      // Ronda 9: la misma cuenta que Informes → Rendimiento → Desde el inicio (lo que tenés contra lo que pusiste) y SPY con tus mismos aportes, en dólares
      item(spy && T.puntos.at(-1).v >= T.usd[1].at(-1), 'Benchmark', spy ? `Desde el inicio ${yo.ganancia < 0 ? 'perdiste' : 'ganaste'} ${fmt.usd(Math.abs(yo.ganancia))} (${fmt.pctSigno(yo.rend, 1)} de lo que pusiste). Con SPY y los mismos aportes tendrías ${fmt.usd(T.usd[1].at(-1))}, ${fmt.usd(Math.abs(T.usd[1].at(-1) - T.puntos.at(-1).v))} ${T.usd[1].at(-1) >= T.puntos.at(-1).v ? 'más' : 'menos'}.${br.relevante ? ' Ojo: puede faltar cargar aportes.' : ''}` : 'Sin datos de benchmark todavía.'),
      item(!R.C3?.activa, 'Costos', `${fmt.pct(c.pct, 2)} del patrimonio medio en los últimos 12 meses (${fmt.usd(c.usd, 2)}).`),
      item(!fuera.length && R.R5?.nivel === 'ok', 'Satélites', `${fuera.length ? `Fuera de su banda: ${fuera.map(p => `${p.ticker} ${fmt.pct(p.pct_lp)}`).join(', ')}. ` : 'Todos dentro de su banda. '}En total son ${fmt.pct(e.satelites_lp)} de largo plazo${R.R5 && R.R5.nivel !== 'ok' ? ` (regla ${nombreRegla(e, 'R5')} ${NIVEL[R.R5.nivel][0].toLowerCase()}: los satélites no reciben aportes)` : ''}.`),
      item(true, 'Watchlist', `${(d.watchlist || []).length} nombres en seguimiento. ${R.R7?.activa ? `Bloqueada por la regla ${nombreRegla(e, 'R7')}: solo observación.` : 'Habilitada: primera compra de hasta el % de tu largo plazo que dice la tabla.'}`))),
    seccionOrigen(T, 'De dónde vino el resultado, desde el inicio'),
    seccionesArgentina(e),
    seccionClima(ctx),
    seccionRiesgo(e),
    seccionReferencias(ctx),
    sec('Satélites: banda y objetivo', tablaSatelites(ctx)),
    sec('Todas las reglas', tablaReglas(ctx.plan.reglas)),
    sec('Watchlist', tabla([
      { titulo: 'Ticker', celda: w => h('strong.num', w.ticker) }, { titulo: 'Tema', celda: w => w.tema }, { titulo: 'Prioridad', celda: w => w.prioridad },
      { titulo: 'Primera compra: hasta', num: 1, celda: w => `${fmt.pct(w.max_inicial, 0)} de tu largo plazo` },
    ], d.watchlist || [])));
}

// ---------- Anual para el contador ----------
const tablaAportes = lista => {
  const orden = lista.slice().sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
  return tabla([
    { titulo: 'Fecha', celda: a => [fmt.fecha(a.fecha), a.fecha_estimada ? chip('estimada', 'alerta') : null, a.retiro ? chip('retiro') : null] },
    { titulo: 'USD', num: 1, celda: a => fmt.num(a.usd, 2) },
  ], orden, { pie: ['Total (los retiros restan)', fmt.num(suma(orden, a => a.usd), 2)] });
};
function anual(ctx) {
  const e = ctx.estado, d = e.datos;
  const anio = fechas.nMes(e.hoy) === 1 ? fechas.anio(e.hoy) - 1 : fechas.anio(e.hoy);
  const del = f => fechas.anio(f) === anio;
  const cierre = `${anio}-12-31`, definitivo = e.hoy > cierre;
  const realizados = (d.realizados || []).filter(x => del(x.fecha)), cobros = (d.cobros || []).filter(x => del(x.fecha)), aportes = d.cashflows_externos_usd.filter(a => del(a.fecha));
  const compras = d.lotes_costo.filter(l => del(l.fecha_compra) && l.precio_compra > 0);
  const tipo = { cedear: 'CEDEAR', accion_ar: 'Acción', on: 'Obligación negociable', fci: 'Fondo común' };
  return hoja(`Informe ${anio} para el contador`, `valuación al ${fmt.fecha(e.hoy)} · MEP ${fmt.num(e.mep, 2)}`,
    definitivo ? null : aviso(`Esta es una valuación preliminar con precios de hoy. La definitiva es la del ${fmt.fecha(cierre)}: volvé a generar el informe ese día o el primer día hábil de enero.`),
    sec('Tenencias valuadas', tabla([
      { titulo: 'Especie', celda: p => h('div.activo', h('strong', p.ticker), h('small', p.descripcion)) }, { titulo: 'Tipo', celda: p => tipo[p.tipo] || p.tipo },
      { titulo: 'Cantidad', num: 1, celda: p => fmt.cant(p.cantidad) }, { titulo: 'Precio', num: 1, celda: p => `${p.moneda === 'USD' ? 'USD' : '$'} ${fmt.num(p.precio, p.precio < 100 ? 4 : 2)}` },
      { titulo: 'Valor $', num: 1, celda: p => fmt.num(p.valor_usd * e.mep) }, { titulo: 'Valor USD', num: 1, celda: p => fmt.num(p.valor_usd, 2) },
    ], e.posiciones.slice().sort((a, b) => a.ticker.localeCompare(b.ticker)), { pie: ['Total con caja', '', '', '', fmt.num(e.total_ars), fmt.num(e.total_usd, 2)] }),
      h('p.nota', { style: 'margin-top:.5rem' }, `Caja: $ ${fmt.num(d.caja.ARS, 2)} · USD ${fmt.num(d.caja.USD_MEP + (d.caja.USD_cable || 0), 2)}.`)),
    sec(`Resultados realizados en ${anio}`, realizados.length ? tabla([
      { titulo: 'Fecha', celda: x => fmt.fecha(x.fecha) }, { titulo: 'Especie', celda: x => x.ticker }, { titulo: 'Cantidad', num: 1, celda: x => fmt.cant(x.cantidad) },
      { titulo: 'Costo USD', num: 1, celda: x => fmt.num(x.costo_usd, 2) }, { titulo: 'Neto USD', num: 1, celda: x => fmt.num(x.neto_usd, 2) }, { titulo: 'Resultado USD', num: 1, celda: x => fmt.signo(x.resultado_usd, 2) },
    ], realizados, { pie: ['Total', '', '', '', '', fmt.signo(suma(realizados, x => x.resultado_usd), 2)] }) : h('p.nota', 'No hay ventas registradas en el año.')),
    sec(`Dividendos y cupones cobrados en ${anio}`, cobros.length ? tabla([
      { titulo: 'Fecha', celda: x => fmt.fecha(x.fecha) }, { titulo: 'Especie', celda: x => x.ticker }, { titulo: 'Concepto', celda: x => ({ cupon: 'Cupón', dividendo: 'Dividendo', amortizacion: 'Amortización' }[x.clase] || x.clase) }, { titulo: 'USD', num: 1, celda: x => fmt.num(x.usd, 2) },
    ], cobros, { pie: ['Total', '', '', fmt.num(suma(cobros, x => x.usd), 2)] }) : h('p.nota', 'No hay cobros registrados en el año. Los dividendos pagados en acciones figuran como lotes de costo cero.')),
    sec(`Compras de ${anio}`, compras.length ? tabla([
      { titulo: 'Fecha', celda: l => fmt.fecha(l.fecha_compra) }, { titulo: 'Especie', celda: l => l.ticker }, { titulo: 'Cantidad', num: 1, celda: l => fmt.cant(l.cantidad) },
      { titulo: 'Precio', num: 1, celda: l => `${l.moneda === 'USD' ? 'USD' : '$'} ${fmt.num(l.precio_compra, l.precio_compra < 100 ? 4 : 2)}` }, { titulo: 'Gastos $', num: 1, celda: l => fmt.num(l.gastos || 0, 2) }, { titulo: 'MEP del día', num: 1, celda: l => fmt.num(l.mep_dia, 2) },
    ], compras.slice().sort((a, b) => a.fecha_compra < b.fecha_compra ? -1 : 1)) : h('p.nota', 'Sin compras en el año.')),
    sec(`Aportes y retiros de ${anio}`, aportes.length ? tablaAportes(aportes) : h('p.nota', 'Sin aportes ni retiros en el año.')),
    d.cashflows_externos_usd.length > aportes.length ? sec('Todos los aportes y retiros', h('details.otra-forma',
      h('summary', `Ver los ${d.cashflows_externos_usd.length} desde el ${fmt.fecha(d.cashflows_externos_usd.map(a => a.fecha).sort()[0])}`),
      tablaAportes(d.cashflows_externos_usd))) : null,
    h('p.descargo', 'Los valores en pesos usan el dólar MEP indicado arriba; para Bienes Personales corresponde la valuación oficial al 31/12.'));
}

// 'mes' es la pestaña Rendimiento (Mes, Este año y Desde el inicio); el id se conserva por los enlaces viejos (js/rutas.js).
const FN = { mes: informeMes, proyeccion: informeProyeccion, trimestral, calendario: ctx => informeCalendario(ctx, { hoja, sec }), contador: anual };

export function vistaInformes(ctx, sub) {
  const id = FN[sub] ? sub : 'mes';
  return h('div.vista.informes',
    h('header.vista-cab', h('h1', 'Informes')),
    h('nav.selector', { 'aria-label': 'Informes' }, INFORMES.map(([k, n]) => h('a', { href: '#informes/' + k, 'aria-current': k === id ? 'page' : null }, n))),
    h('div.barra-informe', boton('Imprimir o guardar como PDF', () => window.print(), 'chico')),
    FN[id](ctx));
}
