// Informes → Mes: lo que se muestra y la cuenta detrás de cada número. Puro (sin DOM): la pantalla (js/ui/informes.js)
// solo lo dibuja y las pruebas (js/pruebas_ronda6.js) lo comprueban. No calcula nada nuevo: ordena lo que ya devuelven
// js/finanzas.js y js/estado.js y arma, renglón por renglón, la cuenta de cada número.
import { fmt, fechas, suma } from './util.js';
import { porGrupo } from './estado.js';
import { brechaAportes, tramosHistoria, bloquesDelPeriodo } from './finanzas.js';

export const PERIODOS = [['mes', 'Mes'], ['anio', 'Año'], ['todo', 'Desde el inicio']];

// "30/10" (sin el año si es el de hoy).
export const fechaCorta = (f, hoy) => f.slice(0, 4) === hoy.slice(0, 4) ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : fmt.fecha(f);

// Lo que explica la cuenta del período, sacado de lo que ya devuelven historiaCartera y resumenPeriodo (js/finanzas.js no cambia).
// Los aportes que entraron en el período: el mismo recorte que usa resumenPeriodo para su total.
export const flujosDelPeriodo = (historia, R, per) => historia.flujos.filter(a => (per === 'todo' || a.fecha > R.f0) && a.fecha <= R.puntos[R.puntos.length - 1].f);
// El salto entre lo estimado y el primer registro diario (el mismo del aviso de la historia): cuenta en el período si este arranca antes de ese día.
export const ajusteDelPeriodo = (historia, R) => {
  const c = historia.cierre, primero = historia.puntos.findIndex(p => !p.rec);
  return c && primero >= 0 && R.k < primero ? c.registrado - c.estimado : 0;
};

// ¿El período arranca en USD 0? "Desde el inicio" siempre; un mes o un año, si los datos empiezan adentro (todavía no hay un punto anterior):
// ahí todo lo que había en el primer punto cuenta como plata que pusiste.
export const arrancaEnCero = (e, R, per) => per === 'todo' || nombrePeriodo(e, R, per).parcial;

// Año y Desde el inicio miden exactamente lo mismo cuando los datos empiezan después del 1/1 (los dos arrancan en el primer punto).
// Devuelve el motivo para dejar Año deshabilitado, o null.
export function periodoDeshabilitado(e, historia) {
  const fs = historia.puntos.map(p => p.f);
  if (fs.length < 2 || fs[0] < e.hoy.slice(0, 4) + '-01-01') return null;
  return { anio: `Tus datos empiezan el ${fmt.fecha(fs[0])}: Año y Desde el inicio miden lo mismo, así que se muestra Desde el inicio.` };
}

// La hoja del resultado de tu cartera en el período: en dólares y en porcentaje.
// R: resumenPeriodo(...) con al menos dos puntos; historia: historiaCartera(e).
export function hojaResultado(e, R, historia, per = 'mes') {
  const yo = R.filas[0], p0 = R.puntos[0], pn = R.puntos[R.puntos.length - 1];
  // la ganancia es lo que vale hoy menos lo que valía menos lo que entró menos el salto de la historia: lo que entró es lo que queda
  // Desde el inicio (o un período que empieza antes de que haya datos) arranca en USD 0: todo lo que había en el primer punto es plata que pusiste.
  const cero = arrancaEnCero(e, R, per), ajuste = ajusteDelPeriodo(historia, R), flujo = pn.v - (cero ? 0 : p0.v) - yo.ganancia - ajuste;
  const usd = {
    titulo: 'En dólares',
    filas: [
      // los dos valores se tocan: de qué estaba hecho (lo que guarda el registro diario de ese día)
      { etq: pn.f === e.hoy ? 'Vale hoy' : `Vale el ${fechaCorta(pn.f, e.hoy)}`, valor: pn.v, unidad: 'usd', hoja: hojaComposicion(e, pn, pn.f === e.hoy ? 'De qué está hecho lo que vale hoy' : `De qué estaba hecho el ${fechaCorta(pn.f, e.hoy)}`) },
      ...(cero ? [] : [{ etq: `Valía el ${fechaCorta(p0.f, e.hoy)}`, valor: p0.v, unidad: 'usd', op: '−', hoja: hojaComposicion(e, p0, `De qué estaba hecho el ${fechaCorta(p0.f, e.hoy)}`) }]),
      { etq: cero ? 'Plata que pusiste' : 'Plata que entró', valor: flujo, unidad: 'usd', op: '−' },
      // el salto entre lo estimado y el primer registro diario no cuenta como ganancia (es el aviso de "plata que apareció sin cargar" o "que desapareció").
      // Siempre con el monto en positivo: si el salto resta, "− Ajuste"; si suma, "+ Ajuste" (restar un salto negativo es sumar).
      ...(Math.abs(ajuste) > 0.5 ? [{ etq: ajuste > 0 ? 'Plata que apareció sin cargar' : 'Plata que desapareció', valor: Math.abs(ajuste), unidad: 'usd', op: ajuste > 0 ? '−' : '+' }] : []),
    ],
    total: { etq: yo.ganancia < 0 ? 'Perdiste' : 'Ganaste', valor: yo.ganancia, unidad: 'usd', abs: true },
  };
  // El porcentaje de la frase: la ganancia sobre la plata promedio que tuviste. Tiene el signo de los dólares.
  const sobre = yo.rend_plata == null ? null : {
    titulo: 'En porcentaje, sobre tu plata',
    filas: [{ etq: 'Lo que ganaste o perdiste', valor: yo.ganancia, unidad: 'usd' }, { etq: 'Plata promedio que tuviste', valor: yo.plata, unidad: 'usd', op: '÷' }],
    total: { etq: 'De tu plata', valor: yo.rend_plata, unidad: 'pct' },
  };
  const lineas = [
    R.dias >= 365 && yo.anual != null ? ['Por año', fmt.pctSigno(yo.anual)] : null,
    R.inflacion && yo.real != null ? [`Descontando inflación (IPC de EE.UU. hasta ${fmt.mes(R.inflacion.hasta)})`, fmt.pctSigno(yo.real)] : null,
  ].filter(Boolean);
  const tramos = tramosDelPeriodo(e, R, historia, per);
  return {
    titulo: 'Tu resultado', cuentas: [usd, ...(sobre ? [sobre] : [])], lineas,
    // cuando el porcentaje por tiempo y los dólares no dicen lo mismo, qué pasó, con los tramos que más pesan
    // (si por mes un tramo compensa al otro, se usan los registros de cada día: ahí sí se ven)
    oracion: explicacionSignos(yo, tramos.filas) || (tramos.porMes ? explicacionSignos(yo, tramosHistoria(historia, R.k, false)) : null),
    detalle: { etq: 'Ver tramo por tramo', hoja: tramos.hoja },
    nota: 'Los aportes no cuentan como ganancia. La plata promedio es lo que tenías al arrancar más cada aporte, contado por los días que estuvo adentro (un retiro resta por los días que ya no estuvo).',
  };
}

// ---------- Etapa 2: un solo informe con selector de período ----------
// Cómo se llama el período en la frase. Si los datos empiezan adentro del período (todavía no hay un punto anterior a su inicio),
// se dice desde cuándo se mide en lugar de "en noviembre".
export function nombrePeriodo(e, R, per) {
  const inicio = per === 'mes' ? e.hoy.slice(0, 7) + '-01' : e.hoy.slice(0, 4) + '-01-01';
  const parcial = per !== 'todo' && R.f0 >= inicio;
  const texto = per === 'todo' || parcial ? `Desde el ${fmt.fecha(R.f0)}` : per === 'mes' ? `En ${fmt.mes(e.hoy).split(' de ')[0]}` : `En ${e.hoy.slice(0, 4)}`;
  return { texto, parcial, inicio };
}

// ---------- Etapa 1 (ronda 8): el puente ----------
// "Tenías USD 9.457 → pusiste USD 0 → resultado −USD 899 → tenés USD 8.040": lo que tenías al arrancar, la plata que pusiste, lo que ganaste o perdiste
// y lo que tenés. Si el período cruza el primer registro diario, un paso más: la plata que apareció sin cargar (o que desapareció), que no es ganancia.
// Suma exacto: tenés = tenías + pusiste + sin cargar + resultado. "Pusiste" es lo que queda de la cuenta (lo que el encadenado descontó de la ganancia).
// Cada paso trae su hoja.
export function puenteDelPeriodo(e, R, historia, per) {
  const yo = R.filas[0], p0 = R.puntos[0], pn = R.puntos[R.puntos.length - 1], cero = arrancaEnCero(e, R, per);
  const aj = ajusteDelPeriodo(historia, R), ajuste = Math.abs(aj) > 0.5 ? aj : 0;
  const inicio = cero ? 0 : p0.v, puso = pn.v - inicio - ajuste - yo.ganancia;
  const hasta = pn.f === e.hoy ? 'hoy' : `el ${fechaCorta(pn.f, e.hoy)}`;

  const flujos = flujosDelPeriodo(historia, R, cero ? 'todo' : per), enFlujos = suma(flujos, a => a.usd), resto = puso - enFlujos;
  const filasPuso = [
    ...flujos.map(a => ({ etq: `${fechaCorta(a.fecha, e.hoy)}${a.implicito ? ' · compra sin aporte cargado' : ''}`, valor: a.usd, unidad: 'usd', op: '+' })),
    ...(Math.abs(resto) > 0.5 ? [{ etq: 'Diferencia por lo estimado', valor: resto, unidad: 'usd', op: '+' }] : []),
  ];
  const hojaPuso = {
    titulo: 'Plata que pusiste',
    cuentas: [{ titulo: cero ? `Desde el ${fmt.fecha(R.f0)}` : `Del ${fmt.fecha(R.f0)} a ${hasta}`, filas: filasPuso.length ? filasPuso : [{ etq: 'Ninguno', valor: 0, unidad: 'usd' }], total: { etq: 'Pusiste', valor: puso, unidad: 'usd' } }],
    nota: cero
      ? `Desde el inicio arranca en USD 0: todo lo que pusiste cuenta como plata que pusiste, también lo que ya había en el primer registro (${fmt.fecha(R.f0)}).${Math.abs(resto) > 0.5 ? ' La diferencia por lo estimado es lo que el tablero calcula con las tenencias de hoy y los precios de cada día, antes del primer registro.' : ''}`
      : `La plata que pusiste desde afuera. No cuenta como ganancia.${Math.abs(resto) > 0.5 ? ' La diferencia por lo estimado es un cálculo del tablero con las tenencias de hoy, antes del primer registro diario.' : ''}`,
  };
  const hojaInicio = cero
    ? { titulo: 'Con cuánto arrancás', cuentas: [], nota: `Este período arranca en USD 0: el tablero cuenta como "pusiste" todo lo que tenías el ${fmt.fecha(R.f0)} (el primer día con datos) y lo que pusiste después.` }
    : hojaComposicion(e, p0, `De qué estaba hecho el ${fechaCorta(p0.f, e.hoy)}`);
  const falta = ajuste > 0;
  const hojaAjuste = ajuste === 0 ? null : hojaPlataSinCargar(e, historia, ajuste);
  const resultado = hojaResultado(e, R, historia, per);
  const pasos = [
    { id: 'inicio', etq: 'Tenías', valor: inicio, texto: fmt.usd(inicio), hoja: hojaInicio, unidad: 'usd' },
    { id: 'puso', etq: 'pusiste', valor: puso, texto: fmt.usd(puso), hoja: hojaPuso, unidad: 'usd' },
    ...(ajuste ? [{ id: 'ajuste', etq: falta ? 'sin cargar' : 'desapareció', valor: ajuste, texto: fmt.usdSigno(ajuste), hoja: hojaAjuste, unidad: 'usd' }] : []),
    { id: 'resultado', etq: 'resultado', valor: yo.ganancia, texto: fmt.usdSigno(yo.ganancia), hoja: resultado, unidad: 'usd' },
    { id: 'fin', etq: 'tenés', valor: pn.v, texto: fmt.usd(pn.v), hoja: hojaComposicion(e, pn, pn.f === e.hoy ? 'De qué está hecho lo que tenés hoy' : `De qué estaba hecho el ${fechaCorta(pn.f, e.hoy)}`), unidad: 'usd' },
  ];
  // la cuenta del puente: tenías + pusiste + sin cargar + resultado = tenés
  const cuenta = { filas: pasos.filter(p => p.id !== 'fin').map((p, i) => ({ etq: p.etq, valor: p.valor, unidad: 'usd', op: i ? '+' : undefined })), total: { etq: 'tenés', valor: pn.v, unidad: 'usd' } };
  return { pasos, cuenta, cero, inicio, puso, ajuste, resultado: yo.ganancia, fin: pn.v, hojaAjuste, texto: pasos.map((p, i) => `${i ? '→ ' : ''}${p.etq} ${p.texto}`).join(' ') };
}

// Qué hacer con la plata que apareció (o desapareció) sin cargar: lo que el tablero estimó contra lo que guardó el primer registro diario.
export function hojaPlataSinCargar(e, historia, ajuste = null) {
  const cierre = historia.cierre, desfase = ajuste ?? (cierre ? cierre.registrado - cierre.estimado : 0), falta = desfase > 0, dif = fmt.usd(Math.abs(desfase));
  const f = cierre && fmt.fecha(cierre.fecha);
  return {
    titulo: falta ? 'Plata que apareció sin cargar' : 'Plata que desapareció',
    cuentas: cierre ? [{ filas: [{ etq: `Valía el ${f} (registrado)`, valor: cierre.registrado, unidad: 'usd' }, { etq: 'Debería valer, con lo que cargaste', valor: cierre.estimado, unidad: 'usd', op: '−' }], total: { etq: falta ? 'Plata que apareció sin cargar' : 'Plata que desapareció', valor: desfase, unidad: 'usd', abs: true } }] : [],
    parrafos: [
      cierre ? (falta
        ? `El ${f} tu cuenta valía ${fmt.usd(cierre.registrado)}. Con los aportes y compras que cargaste, debería haber valido ${fmt.usd(cierre.estimado)}. Esos ${dif} entraron antes de esa fecha y el tablero no sabe cuándo: no cuentan como ganancia ni como plata que pusiste.`
        : `El ${f} tu cuenta valía ${fmt.usd(cierre.registrado)}, pero con lo que cargaste debería haber valido ${fmt.usd(cierre.estimado)}. Esos ${dif} no cuentan como ganancia ni como pérdida.`) : null,
      `Qué hacer: ${falta
        ? 'en Balanz, buscá los depósitos (pesos o dólares) anteriores a esa fecha que no estén en tu lista de aportes, y cargá cada uno con su fecha y monto. Si sumando todo falta poco, puede ser la ganancia de alguna venta vieja.'
        : 'revisá en tu lista de aportes si alguno está repetido o con un monto mayor al real.'}`,
    ].filter(Boolean),
    acciones: [{ etq: 'Cargar un aporte viejo', id: 'aporte_viejo', clase: 'chico.primario' }, { etq: 'Ver mis aportes cargados', id: 'ver_aportes', clase: 'chico.fantasma' }],
    nota: 'Mientras tanto, tu patrimonio de hoy y el resultado del mes están bien; con un aporte viejo sin cargar, Año y Desde el inicio son aproximados.',
  };
}

// La tasa de ahorro del mes de hoy (si ya lo cargaste) con su hoja. null si no hay mes cargado. Se muestra en Aportar, que es donde se carga.
export function tasaDeAhorro(e) {
  const d = e.datos, mes = fechas.mes(e.hoy), m = d.meses?.[mes];
  const tasa = m?.ingreso > 0 ? (m.ingreso - m.gasto) / m.ingreso : null;
  if (tasa == null) return null;
  return {
    mes, tasa, meta: d.perfil?.meta_tasa_ahorro ?? null,
    hoja: {
      titulo: 'Tasa de ahorro del mes',
      cuentas: [
        { titulo: 'Lo que ahorraste', filas: [{ etq: 'Ingreso', valor: m.ingreso, unidad: 'num' }, { etq: 'Gasto', valor: m.gasto, unidad: 'num', op: '−' }], total: { etq: 'Ahorro', valor: m.ingreso - m.gasto, unidad: 'num' } },
        { titulo: 'Sobre lo que ingresó', filas: [{ etq: 'Ahorro', valor: m.ingreso - m.gasto, unidad: 'num' }, { etq: 'Ingreso', valor: m.ingreso, unidad: 'num', op: '÷' }], total: { etq: 'Tasa de ahorro', valor: tasa, unidad: 'porc', dec: 0 } },
      ],
      lineas: d.perfil?.meta_tasa_ahorro != null ? [['Tu meta', fmt.pct(d.perfil.meta_tasa_ahorro, 0)]] : [],
      nota: 'Cuánto de lo que ganaste en el mes no lo gastaste.',
    },
  };
}

const nombreNucleo = nombre => nombre.replace(/^Núcleo /, 'núcleo ideal ');

// Todo lo de arriba de Mes, para un período. R: resumenPeriodo(...) con al menos dos puntos.
// `explicables`: cada número subrayado con su hoja y su valor, para comprobar que la cuenta da el número tocado.
export function modeloMes(e, R, per, historia, saltos = []) {
  const [yo, spy, nuc] = R.filas, dif = spy ? yo.rend - spy.rend : null, difN = nuc ? yo.rend - nuc.rend : null;
  const periodo = nombrePeriodo(e, R, per);
  const resultado = hojaResultado(e, R, historia, per);

  // contra SPY (y, en la hoja, contra el núcleo ideal). En dólares: lo que ganabas con la misma plata puesta en SPY en las mismas fechas.
  // El rendimiento por tiempo (el porcentaje encadenado) va en la hoja: mide cómo les fue a tus papeles sin importar cuándo pusiste la plata.
  const contra = (otro, titulo) => ({
    titulo, filas: [{ etq: 'Rendimiento de tus papeles', valor: yo.rend, unidad: 'pct' }, { etq: otro.nombre, valor: otro.rend, unidad: 'pct', op: '−' }],
    total: { etq: yo.rend < otro.rend ? 'Quedaste abajo' : 'Le ganaste', valor: yo.rend - otro.rend, unidad: 'pp', abs: true },
  });
  const de = (otro, titulo) => otro.activos != null
    ? { titulo, filas: [{ etq: 'Precio de sus papeles', valor: otro.activos, unidad: 'pct' }, { etq: 'Dólar de los CEDEAR', valor: otro.efecto_canje, unidad: 'pct', op: '+' }], total: { etq: otro.nombre, valor: otro.rend, unidad: 'pct' } }
    : { titulo, filas: [{ etq: 'Rendimiento del período', valor: otro.rend, unidad: 'pct' }], total: { etq: otro.nombre, valor: otro.rend, unidad: 'pct' } };
  // La cuenta en dólares de un benchmark (ronda 8): arranca con lo mismo que vos (lo que valías al arrancar el período; en cero si tu período arranca en cero)
  // y recibe tus mismos aportes y retiros: lo que valdría hoy menos lo que valía al arrancar menos la plata que entró.
  const enDolares = (i, otro) => {
    const fin = R.usd[i].at(-1), ini = R.usd[i][0];
    return { titulo: `${otro.nombre} con lo mismo que tenías y tus mismos aportes`, filas: [
      { etq: `Valdría ${pn.f === e.hoy ? 'hoy' : `el ${fechaCorta(pn.f, e.hoy)}`}`, valor: fin, unidad: 'usd' }, { etq: cero ? `Valía el ${fechaCorta(p0.f, e.hoy)}` : `Valías el ${fechaCorta(p0.f, e.hoy)}`, valor: ini, unidad: 'usd', op: '−' },
      { etq: 'Plata que entró', valor: fin - ini - otro.ganancia, unidad: 'usd', op: '−' }],
    total: { etq: otro.ganancia < 0 ? 'Perdías' : 'Ganabas', valor: otro.ganancia, unidad: 'usd', abs: true } };
  };
  const p0 = R.puntos[0], pn = R.puntos[R.puntos.length - 1], cero = arrancaEnCero(e, R, per);
  const difUsd = spy ? spy.ganancia - yo.ganancia : null, difNucUsd = nuc ? nuc.ganancia - yo.ganancia : null;
  const contraDolares = spy ? {
    titulo: 'Tu cartera contra SPY, en dólares',
    filas: [{ etq: `${spy.nombre} con tus mismos aportes`, valor: spy.ganancia, unidad: 'usd' }, { etq: 'Tu cartera', valor: yo.ganancia, unidad: 'usd', op: '−' }],
    total: { etq: difUsd >= 0 ? 'SPY, mejor que vos' : 'SPY, peor que vos', valor: difUsd, unidad: 'usd', abs: true },
  } : null;
  const pctLinea = o => [o.nombre === 'SPY' ? 'SPY' : nombreNucleo(o.nombre), fmt.pctSigno(o.rend)];
  // "Ver en porcentaje": el tercer nivel de la hoja, con las cuentas por tiempo (no importa cuándo pusiste la plata) de SPY y del núcleo ideal.
  const enPorcentaje = spy ? {
    titulo: 'La comparación, en porcentaje',
    cuentas: [contra(spy, 'Rendimiento de tus papeles contra SPY'), de(spy, 'SPY con tus mismos aportes, en porcentaje'),
      ...(nuc ? [contra(nuc, `Rendimiento de tus papeles contra el ${nombreNucleo(nuc.nombre)}`), de(nuc, `El ${nombreNucleo(nuc.nombre)} con tus mismos aportes, en porcentaje`)] : [])],
    lineas: [['Rendimiento de tus papeles', fmt.pctSigno(yo.rend)], pctLinea(spy), ...(nuc ? [pctLinea(nuc)] : [])],
    nota: 'Mide cómo les fue a tus papeles, sin importar cuándo pusiste la plata. Es la forma justa de compararte con SPY. SPY y el núcleo ideal simulan comprar CEDEARs con cada aporte tuyo, el mismo día, y reinvertir los dividendos, sin costos.',
  } : null;
  const comparacion = spy ? {
    titulo: 'Contra SPY y el núcleo ideal',
    // dos cuentas, en dólares: lo que habría ganado SPY con lo mismo que tenías y tus mismos aportes, y cuánto mejor o peor que tu cartera
    cuentas: [enDolares(1, spy), contraDolares],
    lineas: nuc ? [[`${nombreNucleo(nuc.nombre)[0].toUpperCase()}${nombreNucleo(nuc.nombre).slice(1)} con lo mismo`, `${nuc.ganancia < 0 ? 'perdías' : 'ganabas'} ${fmt.usd(Math.abs(nuc.ganancia))}`], ['Contra tu cartera', difNucUsd >= 0 ? `${fmt.usd(Math.abs(difNucUsd))} mejor` : `${fmt.usd(Math.abs(difNucUsd))} peor`]] : [],
    nota: cero ? 'SPY y el núcleo ideal simulan comprar CEDEARs con cada aporte tuyo, el mismo día, y reinvertir los dividendos, sin costos. Este período arranca en cero: reciben todo lo que pusiste.'
      : 'SPY y el núcleo ideal arrancan con lo mismo que tenías al empezar el período y reciben tus mismos aportes y retiros, comprando CEDEARs el mismo día, con los dividendos reinvertidos y sin costos.',
    parrafos: ['La inflación de EE.UU. afecta igual a tu cartera y a SPY: no cambia la diferencia.'],
    detalle: { etq: 'Ver en porcentaje', hoja: enPorcentaje },
  } : null;

  const puente = puenteDelPeriodo(e, R, historia, per);

  const origen = origenResultado(R), porBloque = modeloPorBloque(e, R);
  return {
    per, periodo, f0: R.f0, fin: R.puntos[R.puntos.length - 1].f, origen, porBloque,
    // rend: lo que ganaste o perdiste sobre tu plata promedio (mismo signo que los dólares); rendEncadenado: el rendimiento por tiempo, que va en la hoja de la comparación.
    frase: { texto: periodo.texto, verbo: yo.ganancia < 0 ? 'perdiste' : 'ganaste', ganancia: yo.ganancia, usd: Math.abs(yo.ganancia), rend: yo.rend_plata, rendEncadenado: yo.rend, plata: yo.plata },
    // ganancia / difUsd: en dólares (lo que se muestra). rend / dif: el porcentaje encadenado y su diferencia, en puntos (van en la hoja).
    contraSpy: spy ? { nombre: spy.nombre, ganancia: spy.ganancia, difUsd, abajo: difUsd > 0, igual: Math.abs(difUsd) < 0.5, rend: spy.rend, dif, cero,
      // "En SPY, con lo mismo que tenías y tus mismos aportes, habrías ganado USD 394: USD 538 mejor que tu cartera"
      partida: cero ? 'con tus mismos aportes' : 'con lo mismo que tenías y tus mismos aportes', verbo: spy.ganancia < 0 ? 'perdido' : 'ganado' } : null,
    nucleo: nuc ? { nombre: nombreNucleo(nuc.nombre), rend: nuc.rend, dif: difN } : null,
    puente,
    hojas: { resultado, comparacion, ...Object.fromEntries(puente.pasos.filter(p => p.id !== 'resultado').map(p => ['puente_' + p.id, p.hoja])),
      ...(porBloque ? { bloques: porBloque.total.hoja, ...Object.fromEntries(porBloque.filas.map(b => ['bloque_' + b.id, b.hoja])) } : {}) },
    saltos: avisosDeSalto(e, R, saltos),
    revisar: cosasPorRevisar(historia ? avisoHistoria(e, historia) : null, avisosDeSalto(e, R, saltos)),
    explicables: [
      { id: 'ganancia', valor: yo.ganancia, unidad: 'usd', hoja: 'resultado' },
      ...(yo.rend_plata != null ? [{ id: 'rendimiento', valor: yo.rend_plata, unidad: 'pct', hoja: 'resultado' }] : []),
      ...(spy ? [{ id: 'spy', valor: spy.ganancia, unidad: 'usd', hoja: 'comparacion' }, { id: 'dif_spy', valor: difUsd, unidad: 'usd', hoja: 'comparacion' }] : []),
      // cada paso del puente se toca; los que no tienen cuenta (arrancar en cero, un valor estimado) no entran acá
      ...puente.pasos.filter(p => p.id === 'resultado' || p.hoja?.cuentas?.length).map(p => ({ id: 'puente_' + p.id, valor: p.valor, unidad: 'usd', hoja: p.id === 'resultado' ? 'resultado' : 'puente_' + p.id })),
      // cada bloque, y el total (que es el resultado): son renglones de la cuenta de la hoja "bloques"
      ...(porBloque ? [...porBloque.filas.map(b => ({ id: 'bloque_' + b.id, valor: b.ganancia, unidad: 'usd', hoja: 'bloque_' + b.id })), { id: 'bloques_total', valor: yo.ganancia, unidad: 'usd', hoja: 'bloques' }] : []),
    ],
  };
}

// ---------- Por bloque (ronda 8) ----------
// Lo que ganaste o perdiste en el período, bloque por bloque, en dólares. Núcleo, satélites e YPF salen de los lotes (bloquesDelPeriodo, js/finanzas.js);
// "Reserva, caja y otros" es lo que no se puede atribuir a un papel, con su nombre y sus partes en la hoja. Todo suma exacto el resultado de arriba.
export function modeloPorBloque(e, R) {
  const yo = R.filas?.[0], fin = R.puntos[R.puntos.length - 1].f;
  const B = yo && bloquesDelPeriodo(e, yo.ganancia, R.f0, fin);
  if (!B) return null;
  const resultado = g => g < 0 ? 'Perdiste' : 'Ganaste';
  const filaDe = b => {
    const cuenta = { titulo: 'En dólares', filas: [
      { etq: 'Valía al cerrar', valor: b.cierre, unidad: 'usd' },
      ...(Math.abs(b.cobrado) > 0.005 ? [{ etq: 'Cobraste (dividendos y cupones)', valor: b.cobrado, unidad: 'usd', op: '+' }] : []),
      ...(Math.abs(b.inicio) > 0.005 ? [{ etq: `Valía al ${fmt.fecha(B.f0)}`, valor: b.inicio, unidad: 'usd', op: '−' }] : []),
      ...(Math.abs(b.compras) > 0.005 ? [{ etq: 'Compraste en el período', valor: b.compras, unidad: 'usd', op: '−' }] : []),
    ], total: { etq: resultado(b.ganancia), valor: b.ganancia, unidad: 'usd', abs: true } };
    const origen = b.precio == null ? [] : [{ titulo: 'De dónde vino', filas: [{ etq: 'Precio de tus papeles', valor: b.precio, unidad: 'usd' }, { etq: 'Dólar de los CEDEAR', valor: b.dolar, unidad: 'usd', op: '+' }], total: { etq: resultado(b.ganancia), valor: b.ganancia, unidad: 'usd', abs: true } }];
    return { id: b.id, nombre: b.nombre, ganancia: b.ganancia, precio: b.precio, dolar: b.dolar, texto: fmt.usdSigno(b.ganancia),
      hoja: { titulo: b.nombre, cuentas: [cuenta, ...origen], lineas: [], nota: 'Mide solo los papeles de este bloque en el período. «Dólar de los CEDEAR» es lo que sumó o restó el canje (el CCL contra el MEP); «Precio de tus papeles», todo lo demás.' } };
  };
  const filas = B.bloques.map(filaDe);
  const r = B.resto;
  const resto = { id: 'resto', nombre: r.nombre, ganancia: r.ganancia, precio: null, dolar: null, texto: fmt.usdSigno(r.ganancia),
    hoja: { titulo: r.nombre, cuentas: [{ titulo: 'Las partes', filas: r.partes.map((x, i) => ({ etq: x.nombre, valor: x.ganancia, unidad: 'usd', ...(i ? { op: '+' } : {}) })), total: { etq: resultado(r.ganancia), valor: r.ganancia, unidad: 'usd', abs: true } }],
      lineas: [],
      nota: 'Es lo que no se puede atribuir a un papel: la reserva de emergencia, la renta fija en pesos y, en «Caja, lo vendido y diferencias», lo que dejaron las ventas, la plata sin invertir y lo que difiere entre los registros diarios de tu cuenta y los precios de cada día.' } };
  const todas = [...filas, resto];
  const origenTotal = origenResultado(R);
  const total = { etq: 'Total', ganancia: yo.ganancia, texto: fmt.usdSigno(yo.ganancia),
    hoja: { titulo: 'Por bloque', cuentas: [
      { titulo: 'Los bloques suman tu resultado', filas: todas.map((b, i) => ({ etq: b.nombre, valor: b.ganancia, unidad: 'usd', ...(i ? { op: '+' } : {}) })), total: { etq: resultado(yo.ganancia), valor: yo.ganancia, unidad: 'usd', abs: true } },
      ...(origenTotal ? [origenTotal.hoja.cuentas[0]] : [])],
      lineas: origenTotal?.hoja.lineas || [], nota: origenTotal?.hoja.nota || 'Cada bloque mide el mismo período que el resultado de arriba.' } };
  return { filas: todas, total, f0: B.f0, fin: B.fin };
}

// ---------- Etapa 3: de dónde vino el resultado ----------
// Lo que ganaste o perdiste en el período, en dólares, partido en dos: el precio de tus papeles y el dólar de los CEDEAR.
// El dólar se acumula tramo por tramo (la parte expuesta al canje × lo que se movió el canje); el precio es el resto: las dos suman exacto.
// null si todavía no hay datos del canje.
export function origenResultado(R) {
  const yo = R.filas?.[0];
  if (!yo || yo.ganancia_dolar == null) return null;
  const c = R.canje, gana = yo.ganancia;
  return {
    precio: yo.ganancia_precio, dolar: yo.ganancia_dolar, total: gana, precioPct: yo.activos, dolarPct: yo.efecto_canje, canje: c,
    hoja: {
      titulo: 'De dónde vino el resultado',
      cuentas: [
        { titulo: 'En dólares', filas: [{ etq: 'Precio de tus papeles', valor: yo.ganancia_precio, unidad: 'usd' }, { etq: 'Dólar de los CEDEAR', valor: yo.ganancia_dolar, unidad: 'usd', op: '+' }], total: { etq: gana < 0 ? 'Perdiste' : 'Ganaste', valor: gana, unidad: 'usd', abs: true } },
        ...(yo.activos != null ? [{ titulo: 'En porcentaje, por tiempo', filas: [{ etq: 'Precio de tus papeles', valor: yo.activos, unidad: 'pct' }, { etq: 'Dólar de los CEDEAR', valor: yo.efecto_canje, unidad: 'pct', op: '+' }], total: { etq: 'Rendimiento', valor: yo.rend, unidad: 'pct' } }] : []),
      ],
      lineas: c ? [['Dólar de los CEDEAR (CCL) contra el MEP', `de ${fmt.pctSigno(c.desde)} a ${fmt.pctSigno(c.hasta)}`]] : [],
      nota: 'Los CEDEAR siguen al dólar contado con liqui (CCL) y no al MEP: si el CCL sube contra el MEP, valen más en dólares MEP aunque la acción no se mueva. «Dólar de los CEDEAR» es lo que eso sumó o restó, tramo por tramo; «Precio de tus papeles», todo lo demás.',
    },
  };
}

// ---------- Etapa 4: gráfico y bloques ----------
// Las series del gráfico: tu cartera contra SPY y, apagado de entrada, el núcleo ideal. En USD o en %.
export function seriesGrafico(R) {
  const nombres = R.nombres.map(n => n.replace(/^Núcleo /, 'Núcleo ideal '));
  return {
    puntos: R.puntos, nombres, usd: R.usd, pct: R.pct.map(serie => serie.map(x => x * 100)),
    visibles: nombres.map((n, i) => i < 2), // el núcleo ideal se prende desde la leyenda
    ultimoRec: R.puntos.reduce((m, p, i) => p.rec ? i : m, -1), // hasta acá la línea de tu cartera es estimada (va punteada)
  };
}

// Una fila por bloque (o por activo), desde cada compra y solo con lo que hoy tenés. `filas`: rendimientoPorBloque(e) o rendimientoPorActivo(e).
// Ronda 8: vive en Cartera (no mide el período de Mes). Sin la fila "Largo plazo" (es la suma de las otras). Con menos de un año desde la compra
// más vieja no se dice "por año": se dice lo que ganaste "desde la compra".
export function modeloBloques(filas) {
  return filas.filter(f => !/^Largo plazo/.test(f.nombre)).map(f => {
    const nombre = f.nombre.replace(/ \(todo\)$/, '');
    const anual = !!f.anual_valido && !f.reciente && f.xirr != null;
    const tasa = anual ? f.xirr : null;
    const leGano = anual && f.xirr_spy != null ? f.xirr >= f.xirr_spy : null;
    const verbo = f.ganancia < 0 ? 'perdiste' : 'ganaste';
    const resultado = { titulo: 'Cuánto ganaste o perdiste', filas: [{ etq: 'Vale hoy', valor: f.valor, unidad: 'usd' }, { etq: 'Costó', valor: f.costo, unidad: 'usd', op: '−' }], total: { etq: f.ganancia < 0 ? 'Perdiste' : 'Ganaste', valor: f.ganancia, unidad: 'usd', abs: true } };
    const desdeCompra = { titulo: 'Desde la compra', filas: [{ etq: f.ganancia < 0 ? 'Perdiste' : 'Ganaste', valor: f.ganancia, unidad: 'usd' }, { etq: 'Costó', valor: f.costo, unidad: 'usd', op: '÷' }], total: { etq: 'Desde la compra', valor: f.desde_compra, unidad: 'pct' } };
    const porAnio = !anual ? null : f.xirr_activos != null
      ? { titulo: 'Por año, desde cada compra', filas: [{ etq: 'Precio de tus papeles', valor: f.xirr_activos, unidad: 'pct' }, { etq: 'Dólar de los CEDEAR', valor: f.xirr - f.xirr_activos, unidad: 'pct', op: '+' }], total: { etq: 'Por año', valor: f.xirr, unidad: 'pct' } }
      : { titulo: 'Por año, desde cada compra', filas: [{ etq: 'Por año', valor: f.xirr, unidad: 'pct' }], total: { etq: 'Por año', valor: f.xirr, unidad: 'pct' } };
    const lineas = [['Antigüedad media', `${fmt.num(f.meses, 0)} ${Math.round(f.meses) === 1 ? 'mes' : 'meses'}`],
      ...(anual ? [['La misma plata en el núcleo', f.xirr_nucleo == null ? '—' : fmt.pctSigno(f.xirr_nucleo)], ['La misma plata en SPY', f.xirr_spy == null ? '—' : fmt.pctSigno(f.xirr_spy)]] : [])];
    const cuentas = [resultado, ...(porAnio ? [porAnio] : f.desde_compra != null ? [desdeCompra] : [])];
    return {
      nombre, ganancia: f.ganancia, tasa, leGano, reciente: f.reciente, anual, desdeCompra: f.desde_compra,
      texto: `${verbo} USD ${fmt.num(Math.abs(f.ganancia))}`,
      detalle: anual ? `${fmt.pctSigno(tasa, 1)} por año` : f.desde_compra == null ? 'desde la compra' : `${fmt.pctSigno(f.desde_compra, 1)} desde la compra`,
      etiqueta: `${nombre}: ${verbo} USD ${fmt.num(Math.abs(f.ganancia))}, ${anual ? `${fmt.pctSigno(tasa, 1)} por año` : f.desde_compra == null ? 'desde la compra' : `${fmt.pctSigno(f.desde_compra, 1)} desde la compra`}${leGano == null ? '' : leGano ? ', le ganó a SPY' : ', no le ganó a SPY'}`,
      hoja: { titulo: nombre, cuentas, lineas, nota: anual ? 'La tasa por año cuenta cada compra desde su fecha y la compara con haber puesto esa misma plata, esos mismos días, en el núcleo o en SPY con CEDEAR.' : 'Con menos de un año desde la compra más vieja no se anualiza: se muestra lo que ganaste o perdiste desde la compra, sin comparar con SPY.' },
      explicables: [{ id: 'ganancia', valor: f.ganancia, unidad: 'usd', cuenta: 0 }, ...(cuentas[1] ? [{ id: anual ? 'tasa' : 'desde_compra', valor: anual ? f.xirr : f.desde_compra, unidad: 'pct', cuenta: 1 }] : [])],
    };
  });
}

// ---------- Etapa 5: sacar lo repetido ----------
// Las reglas fuera de rango, en una línea (la tabla completa está en Informes → Trimestral).
// Ronda 8: se dice el problema ("núcleo debajo de su rango") y no el nombre ni el código de la regla.
const PROBLEMAS = {
  R1: r => r.nivel === 'violada' ? 'reserva de emergencia por debajo del mínimo' : 'reserva de emergencia por debajo del objetivo',
  R2: () => 'ahorro por debajo del piso',
  R3: () => 'núcleo debajo de su rango',
  'R3B-E': () => 'pesos del núcleo fuera de su banda',
  R4: r => `${r.valor} ${r.nivel === 'violada' ? 'pasa el tope de un satélite' : 'cerca del tope de un satélite'}`,
  R4B: r => `${r.valor} ${r.nivel === 'violada' ? 'pasa el tope de un satélite volátil' : 'cerca del tope de un satélite volátil'}`,
  R5: () => 'satélites arriba de su objetivo',
  R6: r => r.nivel === 'violada' ? 'YPF pasa el máximo aceptado' : 'YPF arriba de su objetivo',
  R6B: r => r.nivel === 'violada' ? 'riesgo argentino arriba del techo' : 'riesgo argentino arriba de su alerta',
  R7: r => r.valor === 'bloqueada' ? 'nuevas tesis bloqueadas por el núcleo bajo' : 'demasiadas tesis abiertas',
  R8: () => 'saldo deudor en la cuenta',
  R9: r => /^faltan/.test(String(r.valor)) ? 'puede faltar un aporte' : 'aportes con fecha estimada',
  C1: () => 'una compra con costo de entrada alto',
  C3: () => 'costos del año arriba de lo previsto',
};
export const problemaDeRegla = r => (PROBLEMAS[r.id]?.(r)) || String(r.politica || r.id).toLowerCase();
export function resumenReglas(reglas) {
  const fuera = reglas.filter(r => r.activa).sort((a, b) => (b.nivel === 'violada') - (a.nivel === 'violada'));
  const n = fuera.length, vistas = fuera.slice(0, 2).map(problemaDeRegla);
  const texto = `${vistas.join(', ')}${n > 2 ? ` y ${n - 2} más` : ''}`;
  return { n, ids: fuera.map(r => r.id), linea: !n ? 'Reglas en orden' : texto.charAt(0).toUpperCase() + texto.slice(1) };
}

// Costos de los últimos 12 meses (regla C3). `c`: costosAnuales(e); `C3`: la regla, si está.
export function costosMes(c, C3) {
  const pctAlerta = C3?.alerta == null ? null : `${fmt.num(C3.alerta * 100, (C3.alerta * 100) % 1 ? 2 : 0)}%`;
  return {
    usd: c.usd, pct: c.pct, alerta: pctAlerta, auditoria: C3?.auditoria,
    hoja: {
      titulo: 'Costos de 12 meses',
      cuentas: [{ filas: [{ etq: 'Costos de compras y ventas', valor: c.usd, unidad: 'usd', dec: 2 }, { etq: 'Patrimonio medio', valor: c.patrimonio_medio, unidad: 'usd', op: '÷' }], total: { etq: 'Costos sobre patrimonio', valor: c.pct, unidad: 'porc', dec: 2 } }],
      lineas: C3 ? [['Alerta (regla C3)', fmt.pct(C3.alerta, 2)], ['Auditoría', fmt.pct(C3.auditoria, 2)]] : [],
      nota: 'Son las comisiones y los gastos de tus operaciones; no incluye los honorarios de los fondos comunes, que ya vienen descontados de la cuotaparte.',
    },
    explicables: [{ id: 'costos_usd', valor: c.usd, unidad: 'usd', cuenta: 0, dec: 2, componente: true }, { id: 'costos_pct', valor: c.pct, unidad: 'porc', cuenta: 0, dec: 2 }],
  };
}

// Lo que se hizo en el período (decisiones registradas), de la más nueva a la más vieja, con un tope.
export function queSeHizo(e, R, tope = 5) {
  const lista = (e.datos.decisiones || []).filter(x => x.fecha > R.f0 && x.fecha <= R.puntos[R.puntos.length - 1].f).sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0);
  return { total: lista.length, lista: lista.slice(0, tope) };
}

// El anexo del PDF: todas las cuentas de las hojas, para no perder nada en papel. `hojas`: las que arma Mes, en orden.
export const hojasAnexo = hojas => hojas.filter(Boolean);

// Las dos partes de la barra, en dólares: cada una con su texto, su color (gris si redondea a USD 0) y si se dibuja (no se dibuja si redondea a USD 0).
export function partesOrigen(o) {
  return [['precio', 'Precio de tus papeles', o.precio], ['dolar', 'Dólar de los CEDEAR', o.dolar]].map(([id, etq, valor]) => {
    const cero = Math.round(Math.abs(valor)) === 0;
    return { id, etq, valor, texto: cero ? fmt.usd(0) : fmt.usdSigno(valor), cero, signo: cero ? 'plano' : valor < 0 ? 'baja' : 'sube', dibuja: !cero };
  });
}

// "Falta plata en tu historia: USD 330": el aviso, en una línea, y lo que dice al abrirlo. null si la historia cierra.
// `historia`: historiaCartera(e).
export function avisoHistoria(e, historia) {
  const cierre = historia.cierre, desfase = cierre ? cierre.registrado - cierre.estimado : 0;
  const br = brechaAportes(e);
  const cierraMal = cierre && Math.abs(desfase) > Math.max(50, 0.05 * cierre.registrado);
  if (!cierraMal && !br.relevante) return null;
  const linea = cierraMal ? `${desfase > 0 ? 'Plata que apareció sin cargar' : 'Plata que desapareció'} en tu historia: ${fmt.usd(Math.abs(desfase))}` : 'Puede faltar cargar aportes';
  return { linea, cierre: cierraMal ? cierre : null, desfase, brecha: br.relevante ? br : null };
}

// Ronda 8: una sola línea para todo lo que conviene revisar ("2 cosas por revisar: ≈ USD 518 … · Revisar"): la historia que no cierra y los saltos que los
// precios no explican. Los montos son aproximados (el tablero no sabe cuándo pasó): por eso el "≈". `aviso`: avisoHistoria(...); `saltos`: avisosDeSalto(...).
export function cosasPorRevisar(aviso, saltos) {
  const items = [];
  if (aviso) {
    const usd = fmt.usd(Math.abs(aviso.desfase));
    items.push({ id: 'historia', texto: aviso.cierre ? (aviso.desfase > 0 ? `≈\u00a0${usd} que aparecieron sin cargar` : `≈\u00a0${usd} que desaparecieron`) : 'puede faltar cargar aportes' });
  }
  for (const s of saltos) items.push({ id: 'salto_' + s.id, salto: s, texto: `≈\u00a0${fmt.usd(s.usd)} ${s.cuando} de lo que explican los precios (${s.desdeCorta} al ${s.fechaCorta})` });
  const n = items.length;
  return n ? { n, items, linea: `${n} ${n === 1 ? 'cosa' : 'cosas'} por revisar: ${items.map(x => x.texto).join(', ').replace(/, ([^,]*)$/, ' y $1')}` } : null;
}

// ---------- Etapa 2: hojas que explican ----------
// De qué estaba hecho un valor, con lo que guarda el registro diario de ese día (`n`: núcleo, `lp`: largo plazo, `t`: total, `mep`).
// Los registros no separan la caja: va dentro del resto del largo plazo (el largo plazo es todo menos la reserva de emergencia).
// Un valor estimado (antes del primer registro diario) no tiene detalle: lo dice.
export function hojaComposicion(e, punto, titulo) {
  const r = e.datos.snapshots?.[punto.f];
  if (punto.rec || !r || !(r.t > 0) || r.n == null || r.lp == null) {
    const primero = Object.keys(e.datos.snapshots || {}).sort()[0];
    return { titulo, cuentas: [], nota: `Es un valor estimado: ${primero ? `es anterior al primer registro diario (${fmt.fecha(primero)}) y ` : ''}se calculó con las tenencias de hoy y los precios de cada día, así que no hay detalle de qué había.` };
  }
  return {
    titulo,
    cuentas: [{ filas: [{ etq: 'Núcleo', valor: r.n, unidad: 'usd' }, { etq: 'Resto del largo plazo', valor: r.lp - r.n, unidad: 'usd', op: '+' }, { etq: 'Reserva de emergencia', valor: r.t - r.lp, unidad: 'usd', op: '+' }], total: { etq: 'Total', valor: r.t, unidad: 'usd' } }],
    lineas: r.mep > 0 ? [['Dólar MEP de ese día', fmt.num(r.mep, 2)]] : [],
    nota: 'Es lo que guardó el registro diario de ese día. El resto del largo plazo incluye los satélites, YPF, la renta fija y la caja.',
  };
}

// Los tramos del período y su tabla: en Mes, una fila por registro diario; en Año y Desde el inicio, una por mes. La última fila suma y coincide con la frase.
export function tramosDelPeriodo(e, R, historia, per) {
  const yo = R.filas[0], porMes = per !== 'mes', filas = tramosHistoria(historia, R.k, porMes);
  const entro = filas.reduce((a, f) => a + f.entro, 0), ganancia = filas.reduce((a, f) => a + f.ganancia, 0), salto = filas.reduce((a, f) => a + f.salto, 0);
  const total = { desde: filas[0]?.desde, f: filas.at(-1)?.f, valia: filas[0]?.valia, valor: filas.at(-1)?.valor, entro, ganancia, rend: yo.rend_plata };
  const cero = x => Math.abs(x) < 0.5;
  const signo = x => cero(x) ? 'plano' : x < 0 ? 'baja' : 'sube', usdSigno = x => cero(x) ? '0' : fmt.signo(x);
  const celdas = (etq, f) => [etq, fmt.num(f.valia), { t: usdSigno(f.entro) }, { t: usdSigno(f.ganancia), signo: signo(f.ganancia) }, f.rend == null ? '—' : { t: fmt.pctSigno(f.rend, 1), signo: fmt.esCero(f.rend) ? 'plano' : f.rend < 0 ? 'baja' : 'sube' }];
  const hayEstimados = filas.some(f => f.estimado);
  return {
    filas, total, salto, porMes,
    hoja: {
      titulo: porMes ? 'Mes por mes' : 'Registro por registro',
      tabla: {
        columnas: ['Fecha', 'Valía', 'Entró o salió', 'Ganaste o perdiste', '% del tramo'],
        filas: filas.map(f => ({ celdas: celdas(porMes ? fmt.mesCorto(f.f).replace(/ 20(\d\d)$/, ' $1') : fechaCorta(f.f, e.hoy), f), estimado: f.estimado })),
        pie: ['Total', fmt.num(total.valia), usdSigno(entro), { t: usdSigno(ganancia), signo: signo(ganancia) }, total.rend == null ? '—' : { t: fmt.pctSigno(total.rend, 1), signo: fmt.esCero(total.rend) ? 'plano' : total.rend < 0 ? 'baja' : 'sube' }],
      },
      lineas: [['Valía al arrancar / vale al cerrar', `${fmt.usd(total.valia)} / ${fmt.usd(total.valor)}`]],
      nota: `Cada fila es lo que pasó desde la anterior, con valores en dólares. El total es lo que dice la frase de arriba: ${yo.ganancia < 0 ? 'perdiste' : 'ganaste'} ${fmt.usd(Math.abs(ganancia))}${total.rend == null ? '' : `, ${fmt.pctSigno(total.rend, 1)} de tu plata`}.${hayEstimados ? ' En gris, lo estimado con las tenencias de hoy (antes del primer registro diario).' : ''}${Math.abs(salto) > 0.5 ? ` El salto de ${fmt.usd(Math.abs(salto))} entre lo estimado y el primer registro no cuenta como ganancia ni como plata que entró.` : ''}`,
    },
  };
}

// "Ganaste 6% cuando tenías USD 2.000 y perdiste 3% cuando tenías USD 9.000: en porcentaje ganaste, en dólares perdiste."
// Solo cuando el porcentaje por tiempo (el encadenado) y los dólares tienen distinto signo; null si dicen lo mismo. Usa el tramo de cada signo que más pesa en dólares.
export function explicacionSignos(yo, filas) {
  if (!(Math.abs(yo.ganancia) >= 0.5) || fmt.esCero(yo.rend) || Math.sign(yo.rend) === Math.sign(yo.ganancia)) return null;
  const pesa = signo => filas.filter(f => f.capital && Math.sign(f.ganancia) === signo && Math.abs(f.ganancia) >= 0.5).sort((a, b) => Math.abs(b.ganancia) - Math.abs(a.ganancia))[0];
  const gana = pesa(1), pierde = pesa(-1);
  if (!gana || !pierde) return null;
  const pct = x => { const v = Math.abs(x) * 100; return `${fmt.num(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1)}%`; };
  const frase = f => `${f.ganancia < 0 ? 'perdiste' : 'ganaste'} ${pct(f.rend)} cuando tenías ${fmt.usd(f.capital)}`;
  const [a, b] = gana.f < pierde.f ? [gana, pierde] : [pierde, gana];
  const maySigno = frase(a)[0].toUpperCase() + frase(a).slice(1);
  return `${maySigno} y ${frase(b)}: en porcentaje ${yo.rend < 0 ? 'perdiste' : 'ganaste'}, en dólares ${yo.ganancia < 0 ? 'perdiste' : 'ganaste'}.`;
}

// ---------- Etapa 3: saltos que los precios no explican ----------
// Hasta dos avisos del período, los de más plata primero: "El 15/11 bajó USD 480 y los precios no lo explican. ¿Sacaste plata?".
// Una baja pregunta por un retiro; una suba, por un aporte que falta cargar. "Fue otra cosa" los descarta para siempre (evento `salto_descartado`).
// `saltos`: saltosDeHistoria(e). Solo los del período que se mira (los que cierran después de su inicio y hasta hoy).
export function avisosDeSalto(e, R, saltos, tope = 2) {
  const descartados = new Set(e.datos.saltos_descartados || []), fin = R.puntos[R.puntos.length - 1].f;
  return saltos.filter(s => s.f > R.f0 && s.f <= fin && !descartados.has(s.f)).slice(0, tope).map(s => {
    const baja = s.usd < 0, usd = Math.abs(s.usd), desde = fechaCorta(s.desde, e.hoy), hasta = fechaCorta(s.f, e.hoy), cuando = baja ? 'por debajo' : 'por encima';
    return {
      id: s.f, fecha: s.f, fechaCorta: hasta, desdeCorta: desde, usd, baja, cuando,
      // lo que mide el aviso: entre dos registros, cuánto se aparta el valor de lo que explican los precios (no cuánto cambió el valor)
      texto: `Entre el ${desde} y el ${hasta}, tu cartera quedó ${fmt.usd(usd)} ${cuando} de lo que explican los precios.`,
      pregunta: baja ? '¿Sacaste plata?' : '¿Falta cargar un aporte?',
      accion: baja ? 'Cargar retiro' : 'Cargar aporte', cargar: baja ? 'retiro' : 'aporte_historico',
      hoja: hojaSalto(s, baja, desde, hasta),
    };
  });
}

// La cuenta del aviso, con los números del tramo: cuánto cambió el valor, cuánto explican los precios, los aportes o retiros cargados, los cobros y la diferencia.
function hojaSalto(s, baja, desde, hasta) {
  const hay = x => Math.abs(x) > 0.005;
  return {
    titulo: `Del ${desde} al ${hasta}`,
    cuentas: [{ titulo: 'En dólares', filas: [
      { etq: 'Cambió el valor de tu cartera', valor: s.cambio, unidad: 'usd' },
      { etq: 'Lo que explican los precios', valor: s.precio, unidad: 'usd', op: '−' },
      ...(hay(s.flujo) ? [{ etq: 'Aportes y retiros cargados', valor: s.flujo, unidad: 'usd', op: '−' }] : []),
      ...(hay(s.cobrado) ? [{ etq: 'Cobros (dividendos y cupones)', valor: s.cobrado, unidad: 'usd', op: '−' }] : []),
    ], total: { etq: `Diferencia: ${baja ? 'por debajo' : 'por encima'} de lo que explican los precios`, valor: s.usd, unidad: 'usd' } }],
    nota: 'Los precios se miden con lo que tenías en el primer registro y el histórico de cada día. Un día sin rueda de BYMA no cuenta como registro. Si no fue un retiro ni un aporte, elegí «Fue otra cosa».',
  };
}
