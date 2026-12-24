// Informes → Mes: lo que se muestra y la cuenta detrás de cada número. Puro (sin DOM): la pantalla (js/ui/informes.js)
// solo lo dibuja y las pruebas (js/pruebas_ronda6.js) lo comprueban. No calcula nada nuevo: ordena lo que ya devuelven
// js/finanzas.js y js/estado.js y arma, renglón por renglón, la cuenta de cada número.
import { fmt, fechas, suma } from './util.js';
import { porGrupo } from './estado.js';
import { brechaAportes, tramosHistoria, bloquesDelPeriodo, rendimientoLargoPlazo, xirr } from './finanzas.js';

export const PERIODOS = [['mes', 'Mes'], ['anio', 'Este año'], ['todo', 'Desde el inicio']];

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

// Este año y Desde el inicio miden lo mismo cuando los datos empiezan después del 1/1 (los dos arrancan en el primer punto).
// Devuelve el aviso para "Este año" (que en ese caso muestra Desde el inicio), o null.
export function periodoDeshabilitado(e, historia) {
  const fs = historia.puntos.map(p => p.f);
  if (fs.length < 2 || fs[0] < e.hoy.slice(0, 4) + '-01-01') return null;
  return { anio: `Tus datos empiezan el ${fmt.fecha(fs[0])}: Este año y Desde el inicio miden lo mismo.` };
}

// La hoja del resultado de tu cartera en el período (ronda 9: la cuenta simple). Resultado = tenés − lo que tenías al arrancar − lo que pusiste.
// El porcentaje: en un mes, sobre la plata promedio (lo que estuvo adentro, contado por días); en un año o desde el inicio, sobre lo que tenías
// al arrancar más lo que pusiste. R: resumenPeriodo(...) con al menos dos puntos; historia: historiaCartera(e).
export function hojaResultado(e, R, historia, per = 'mes') {
  const yo = R.filas[0], p0 = R.puntos[0], pn = R.puntos[R.puntos.length - 1], cero = !(R.inicio > 0);
  const usd = {
    titulo: 'En dólares',
    filas: [
      { etq: esHoy(e, pn.f) ? 'Tenés hoy' : `Tenías el ${fechaCorta(pn.f, e.hoy)}`, valor: pn.v, unidad: 'usd', hoja: hojaComposicion(e, pn, esHoy(e, pn.f) ? 'De qué está hecho lo que tenés hoy' : `De qué estaba hecho el ${fechaCorta(pn.f, e.hoy)}`) },
      ...(cero ? [] : [{ etq: `Tenías el ${fechaCorta(p0.f, e.hoy)}`, valor: p0.v, unidad: 'usd', op: '−', hoja: hojaComposicion(e, p0, `De qué estaba hecho el ${fechaCorta(p0.f, e.hoy)}`) }]),
      { etq: 'Pusiste', valor: R.pusiste, unidad: 'usd', op: '−' },
    ],
    total: { etq: yo.ganancia < 0 ? 'Perdiste' : 'Ganaste', valor: yo.ganancia, unidad: 'usd', abs: true },
  };
  const mes = per === 'mes' && yo.plata > 0;
  const pct = yo.rend == null ? null : mes
    ? { titulo: 'En porcentaje, sobre tu plata', filas: [{ etq: 'Lo que ganaste o perdiste', valor: yo.ganancia, unidad: 'usd' }, { etq: 'Plata promedio que tuviste', valor: yo.plata, unidad: 'usd', op: '÷' }], total: { etq: 'Resultado', valor: yo.rend, unidad: 'pct' } }
    : { titulo: cero ? 'En porcentaje, sobre lo que pusiste' : 'En porcentaje, sobre lo que tenías y pusiste', filas: [{ etq: 'Lo que ganaste o perdiste', valor: yo.ganancia, unidad: 'usd' }, { etq: cero ? 'Pusiste' : 'Tenías y pusiste', valor: (cero ? 0 : p0.v) + R.pusiste, unidad: 'usd', op: '÷' }], total: { etq: 'Resultado', valor: yo.rend, unidad: 'pct' } };
  const lineas = [
    yo.ganancia_real != null ? [`Descontando inflación (IPC de EE.UU. hasta ${fmt.mes(R.inflacion?.hasta || R.f0)})`, `${fmt.usdSigno(yo.ganancia_real)} (${fmt.pctSigno(yo.real_plata, 1)})`] : null,
  ].filter(Boolean);
  const tramos = tramosDelPeriodo(e, R, historia, per);
  return {
    titulo: 'Tu resultado', cuentas: [usd, ...(pct ? [pct] : [])], lineas,
    detalle: { etq: 'Ver tramo por tramo', hoja: tramos.hoja },
    nota: mes
      ? 'Los aportes no cuentan como ganancia. La plata promedio es lo que tenías al arrancar más cada aporte, contado por los días que estuvo adentro.'
      : 'Los aportes no cuentan como ganancia. Cada compra entra a lo que pagaste.',
  };
}

// ---------- Etapa 2: un solo informe con selector de período ----------
// Cómo se llama el período en la frase. Si los datos empiezan adentro del período (todavía no hay un punto anterior a su inicio),
// se dice desde cuándo se mide en lugar de "en noviembre".
export function nombrePeriodo(e, R, per) {
  const inicio = per === 'mes' ? e.hoy.slice(0, 7) + '-01' : e.hoy.slice(0, 4) + '-01-01';
  const parcial = per !== 'todo' && R.f0 >= inicio && R.k === 0;
  const texto = per === 'todo' || parcial ? `Desde el ${fmt.fecha(R.f0)}` : per === 'mes' ? `En ${fmt.mes(e.hoy).split(' de ')[0]}` : `En ${e.hoy.slice(0, 4)}`;
  return { texto, parcial, inicio };
}

// ---------- Ronda 9: la cuenta del período ----------
// Tenías · Pusiste · Ganancia de tus inversiones · Sin explicar · Tenés, en una columna (como un resumen de cuenta). Suma exacto:
// tenés = tenías + pusiste + ganancia de tus inversiones + sin explicar. "Sin explicar" son los saltos del período que los precios no explican
// (los mismos avisos de "Revisar", js/finanzas.js saltosDeHistoria): aparece solo si suman USD 20 o más y no dijiste que fueron otra cosa.
// «No» (fue otra cosa) los descarta y el monto queda dentro de la ganancia. La ganancia de tus inversiones es todo lo demás.
export const SIN_EXPLICAR_MINIMO = 20;
// ¿Esa fecha es hoy? En un mes que ya cerró (e.mesCerrado), el último día del mes no es "hoy".
const esHoy = (e, f) => f === e.hoy && !e.mesCerrado;
export function puenteDelPeriodo(e, R, historia, per, B = undefined, saltos = []) {
  const yo = R.filas[0], p0 = R.puntos[0], pn = R.puntos[R.puntos.length - 1], cero = !(R.inicio > 0);
  if (B === undefined) B = bloquesDelPeriodo(e, yo.ganancia, R.f0, pn.f, { cero });
  const inicio = cero ? 0 : p0.v, puso = R.pusiste;
  const avisos = avisosDeSalto(e, R, saltos, Infinity), resto = suma(avisos, s => s.baja ? -s.usd : s.usd);
  const aparte = Math.abs(resto) >= SIN_EXPLICAR_MINIMO;
  const inversiones = aparte ? yo.ganancia - resto : yo.ganancia;
  const hasta = esHoy(e, pn.f) ? 'hoy' : `el ${fechaCorta(pn.f, e.hoy)}`;
  const flujos = flujosDelPeriodo(historia, R, cero ? 'todo' : per).filter(a => !a.implicito);
  // plata de un aporte que ya estaba adentro al arrancar (ver aportesDelPeriodo): se muestra restando, para que la lista cierre con "Pusiste"
  const yaAdentro = suma(flujos, a => a.usd) - puso;
  const hojaPuso = {
    titulo: 'Plata que pusiste',
    cuentas: [{ titulo: cero ? `Desde el ${fmt.fecha(R.f0)}` : `Del ${fmt.fecha(R.f0)} a ${hasta}`, filas: flujos.length ? [...flujos.map((a, i) => ({ etq: fechaCorta(a.fecha, e.hoy), valor: a.usd, unidad: 'usd', ...(i ? { op: '+' } : {}) })), ...(yaAdentro > 0.005 ? [{ etq: 'Ya estaba en lo que tenías al arrancar', valor: yaAdentro, unidad: 'usd', op: '−' }] : [])] : [{ etq: 'Ninguno', valor: 0, unidad: 'usd' }], total: { etq: 'Pusiste', valor: puso, unidad: 'usd' } }],
    nota: `Los aportes (y retiros, con signo menos) que cargaste. No cuentan como ganancia.${yaAdentro > 0.005 ? ' Si un aporte figura con fecha posterior a la compra que pagó, esa plata ya está en lo que tenías y no se cuenta de nuevo.' : ''}`,
  };
  const hojaInversiones = B ? {
    titulo: 'Ganancia de tus inversiones',
    cuentas: [{ titulo: 'Bloque por bloque', filas: [...B.bloques.map((b, i) => ({ etq: b.nombre, valor: b.ganancia, unidad: 'usd', ...(i ? { op: '+' } : {}) })), ...(Math.abs(inversiones - B.inversiones) > 0.005 ? [{ etq: 'Caja y diferencias de precio', valor: inversiones - B.inversiones, unidad: 'usd', op: '+' }] : [])],
      total: { etq: inversiones < 0 ? 'Perdieron' : 'Ganaron', valor: inversiones, unidad: 'usd', abs: true } }],
    nota: 'Cada bloque es lo que valen sus papeles al cerrar, más lo cobrado y lo vendido, menos lo que valían al arrancar y lo que compraste en el período.',
  } : null;
  const hojaResto = {
    titulo: 'Sin explicar',
    cuentas: [{ titulo: 'Saltos que los precios no explican', filas: avisos.map((x, i) => ({ etq: `Del ${x.desdeCorta} al ${x.fechaCorta}`, valor: x.baja ? -x.usd : x.usd, unidad: 'usd', ...(i ? { op: '+' } : {}) })), total: { etq: 'Sin explicar', valor: resto, unidad: 'usd' } }],
    parrafos: [resto < 0
      ? `Entre dos registros diarios tu cuenta bajó ${fmt.usd(Math.abs(resto))} más de lo que explican los precios de tus papeles. Si sacaste plata, cargá el retiro. Si no, tocá «No»: pasa a la ganancia como una diferencia de precios.`
      : `Entre dos registros diarios tu cuenta subió ${fmt.usd(resto)} más de lo que explican los precios. Puede ser un aporte sin cargar o un cobro. Si no, tocá «No»: pasa a la ganancia.`],
    nota: 'Cada salto se mide entre dos registros diarios seguidos, con lo que tenías y los precios de cada día.',
  };
  const pasos = [
    ...(cero ? [] : [{ id: 'inicio', etq: `Tenías el ${fechaCorta(p0.f, e.hoy)}`, valor: inicio, texto: fmt.usd(inicio), hoja: hojaComposicion(e, p0, `De qué estaba hecho el ${fechaCorta(p0.f, e.hoy)}`), unidad: 'usd' }]),
    { id: 'puso', etq: 'Pusiste', valor: puso, texto: fmt.usd(puso), hoja: hojaPuso, unidad: 'usd' },
    { id: 'resultado', etq: 'Ganancia de tus inversiones', valor: inversiones, texto: fmt.usdSigno(inversiones), hoja: hojaInversiones, unidad: 'usd' },
    ...(aparte ? [{ id: 'sin_explicar', etq: 'Sin explicar', valor: resto, texto: fmt.usdSigno(resto), hoja: hojaResto, unidad: 'usd', alerta: true }] : []),
    { id: 'fin', etq: esHoy(e, pn.f) ? 'Tenés hoy' : `Tenías el ${fechaCorta(pn.f, e.hoy)}`, valor: pn.v, texto: fmt.usd(pn.v), hoja: hojaComposicion(e, pn, esHoy(e, pn.f) ? 'De qué está hecho lo que tenés hoy' : `De qué estaba hecho el ${fechaCorta(pn.f, e.hoy)}`), unidad: 'usd', total: true },
  ];
  const cuenta = { filas: pasos.filter(p => p.id !== 'fin').map((p, i) => ({ etq: p.etq, valor: p.valor, unidad: 'usd', op: i ? '+' : undefined })), total: { etq: pasos.at(-1).etq, valor: pn.v, unidad: 'usd' } };
  return { pasos, cuenta, cero, inicio, puso, inversiones, sinExplicar: aparte ? resto : 0, avisos: aparte ? avisos : [], fin: pn.v, finFecha: pn.f, resultado: yo.ganancia,
    texto: pasos.map(p => `${p.etq} ${p.texto}`).join(' · ') };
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
    nota: 'Mientras tanto, tu patrimonio de hoy y el resultado del mes están bien; con un aporte viejo sin cargar, Este año y Desde el inicio son aproximados.',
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

// Ronda 10: vos contra SPY con la misma plata puesta los mismos días, en los tres períodos. Valor, ganancia (la misma cuenta que "Resultado") y,
// solo en Desde el inicio, por año (XIRR: la tasa anual de tu plata según la fecha de cada aporte; null con menos de un año, porque no dice nada;
// en un mes o en el año en curso tampoco).
export function vosContraSpy(R, historia, per = 'todo') {
  if (!R.bench?.length || R.bench[0].nombre !== 'SPY' || !R.pct_puesto) return null;
  const fin = R.puntos.at(-1).f, tenes = R.puntos.at(-1).v, spy = R.usd[1].at(-1);
  const anual = (flujos, valor) => per === 'todo' && R.dias >= 365 ? xirr([...flujos.filter(a => a.fecha <= fin).map(a => ({ fecha: a.fecha, monto: -a.usd })), { fecha: fin, monto: valor }]) : null;
  const vosAnual = anual(historia.flujos.filter(a => !a.implicito), tenes), spyAnual = anual(R.bench[0].valorEn.flujos, spy);
  const conAnual = vosAnual != null && spyAnual != null;
  return {
    usd: [tenes, spy], pct: [R.filas[0].rend, R.pct_puesto[1].at(-1)], anual: conAnual ? [vosAnual, spyAnual] : null,
    hojaAnual: conAnual ? {
      titulo: 'Por año (XIRR)', cuentas: [], lineas: [['Vos', fmt.pctSigno(vosAnual, 1)], ['SPY con tus aportes', fmt.pctSigno(spyAnual, 1)]],
      nota: 'Cuánto rindió tu plata por año, según la fecha de cada aporte. Lo que pusiste hace poco casi no pesa, porque tuvo poco tiempo para rendir.',
    } : null,
  };
}

const nombreNucleo = nombre => nombre.replace(/^Núcleo /, 'núcleo ideal ');

// Todo lo de arriba de Mes, para un período. R: resumenPeriodo(...) con al menos dos puntos.
// `real`: el estado de hoy (para valuar los papeles con los precios de hoy) cuando `e` es el de un mes que ya cerró (e.hoy = su último día).
// `explicables`: cada número subrayado con su hoja y su valor, para comprobar que la cuenta da el número tocado.
export function modeloMes(e, R, per, historia, saltos = [], { real = e } = {}) {
  const [yo, spy, nuc] = R.filas, p0 = R.puntos[0], pn = R.puntos[R.puntos.length - 1], cero = !(R.inicio > 0);
  const periodo = nombrePeriodo(e, R, per);
  const B = bloquesDelPeriodo(real, yo.ganancia, R.f0, pn.f, { cero });
  const resultado = hojaResultado(e, R, historia, per);
  const puente = puenteDelPeriodo(e, R, historia, per, B, saltos);

  // Contra SPY y el núcleo ideal. En pantalla, en los tres períodos, la cartera entera en dólares con tus mismos aportes (vosContraSpy). En un mes o
  // un año, la hoja trae además el rendimiento por tiempo de tu largo plazo (sin la reserva); si el período tiene días estimados, de la cartera entera.
  const lp = per === 'todo' ? null : rendimientoLargoPlazo(real, historia, R.f0, pn.f);
  const nombreNuc = nuc ? nombreNucleo(nuc.nombre) : null, conMayuscula = t => t[0].toUpperCase() + t.slice(1);
  const filasPct = [{ nombre: lp != null ? 'Tu largo plazo' : 'Tu cartera', rend: lp ?? yo.rend_tiempo }, ...(spy ? [{ nombre: 'SPY', rend: spy.rend }] : []), ...(nuc ? [{ nombre: conMayuscula(nombreNuc), rend: nuc.rend }] : [])];
  const spyUsd = spy ? R.usd[1].at(-1) : null, nucUsd = nuc ? R.usd[2].at(-1) : null;
  const reservaPct = real.total_usd > 0 ? real.emergencia_usd / real.total_usd : null;
  const misma = per === 'todo' ? 'tus mismos aportes' : 'la misma plata';
  const comparacion = spy ? {
    titulo: `Con SPY y ${misma}`,
    cuentas: [{ titulo: esHoy(e, pn.f) ? 'En dólares, hoy' : `En dólares, al ${fechaCorta(pn.f, e.hoy)}`, filas: [{ etq: `SPY con ${misma}`, valor: spyUsd, unidad: 'usd' }, { etq: 'Tu cartera', valor: pn.v, unidad: 'usd', op: '−' }], total: { etq: spyUsd >= pn.v ? 'SPY, más que vos' : 'SPY, menos que vos', valor: spyUsd - pn.v, unidad: 'usd', abs: true } }],
    lineas: [...(nuc ? [[`${filasPct.at(-1).nombre} con ${misma}`, fmt.usd(nucUsd)]] : []),
      ...(per === 'todo' ? [] : filasPct.map(f => [`${f.nombre}, por tiempo`, fmt.pctSigno(f.rend, 1)])),
      ...(reservaPct != null ? [['Reserva de emergencia, del total', fmt.pct(reservaPct, 0)]] : [])],
    nota: `SPY y el núcleo ideal simulan ${per === 'todo' || cero ? 'comprar CEDEARs con cada aporte tuyo' : 'arrancar con lo mismo que vos y comprar CEDEARs con cada aporte tuyo'}, el mismo día, y reinvertir los dividendos, sin costos. Tu cartera incluye la reserva de emergencia, que no está para competir con SPY.${per === 'todo' ? '' : lp != null
      ? ' "Por tiempo" es cuánto rindió cada dólar sin importar cuándo pusiste la plata; el largo plazo deja afuera la reserva.'
      : ' "Por tiempo" es cuánto rindió cada dólar sin importar cuándo pusiste la plata; acá, con la reserva (hay días estimados, sin registro diario, y no se puede separar).'}`,
  } : null;

  const porBloque = modeloPorBloque(e, R, B, puente);
  const versus = vosContraSpy(R, historia, per);
  const conReal = yo.ganancia_real != null;
  return {
    per, periodo, f0: R.f0, fin: pn.f, porBloque, puente, cero,
    frase: { texto: periodo.texto, verbo: yo.ganancia < 0 ? 'perdiste' : 'ganaste', ganancia: yo.ganancia, usd: Math.abs(yo.ganancia), rend: yo.rend,
      real: conReal ? yo.ganancia_real : null, realPct: conReal ? yo.real_plata : null },
    // Lo de arriba, igual en los tres períodos: lo que tenías, lo que pusiste, lo que tenés, el resultado (y descontando inflación) y vos contra SPY.
    resumen: { inicio: puente.cero ? null : puente.inicio, pusiste: R.pusiste, tenes: pn.v, resultado: yo.ganancia, rend: yo.rend, real: conReal ? yo.ganancia_real : null, realPct: conReal ? yo.real_plata : null,
      etqValor: esHoy(e, pn.f) ? 'Valor hoy' : `Valor al ${fechaCorta(pn.f, e.hoy)}`, spy: spyUsd, nucleo: nucUsd, reservaPct, versus },
    contra: spy ? { filas: filasPct, largoPlazo: lp != null, spy: spyUsd, nucleo: nucUsd, difUsd: spyUsd - pn.v, reservaPct } : null,
    hojas: { resultado, ...(comparacion ? { comparacion } : {}), ...(versus?.hojaAnual ? { por_anio: versus.hojaAnual } : {}), ...Object.fromEntries(puente.pasos.filter(p => p.hoja).map(p => ['puente_' + p.id, p.hoja])),
      ...(porBloque ? { bloques: porBloque.total.hoja, ...Object.fromEntries(porBloque.filas.map(b => ['bloque_' + b.id, b.hoja])) } : {}) },
    saltos: avisosDeSalto(e, R, saltos),
    // lo que ya está en la cuenta como "sin explicar" no se repite en "Revisar"
    revisar: puente.avisos.length ? null : cosasPorRevisar(null, avisosDeSalto(e, R, saltos)),
    explicables: [
      { id: 'ganancia', valor: yo.ganancia, unidad: 'usd', hoja: 'resultado' },
      ...(yo.rend != null ? [{ id: 'rendimiento', valor: yo.rend, unidad: 'pct', hoja: 'resultado' }] : []),
      ...puente.pasos.filter(p => p.hoja?.cuentas?.length && p.hoja.cuentas[0].total).map(p => ({ id: 'puente_' + p.id, valor: p.valor, unidad: 'usd', hoja: 'puente_' + p.id })),
      ...(porBloque ? [...porBloque.filas.map(b => ({ id: 'bloque_' + b.id, valor: b.ganancia, unidad: 'usd', hoja: 'bloque_' + b.id })), { id: 'bloques_total', valor: yo.ganancia, unidad: 'usd', hoja: 'bloques' }] : []),
    ],
  };
}

// ---------- Por bloque (ronda 8; ronda 9 con todos los bloques) ----------
// Lo que ganó o perdió cada bloque en el período, en dólares (bloquesDelPeriodo, js/finanzas.js), y al final lo sin explicar (o, si es chico o
// dijiste «No», la caja y las diferencias de precio). Todo suma exacto el resultado de arriba.
export function modeloPorBloque(e, R, B, puente) {
  const yo = R.filas?.[0];
  if (!yo || !B) return null;
  const resultado = g => g < 0 ? 'Perdiste' : 'Ganaste';
  const filaDe = b => {
    const cuenta = { titulo: 'En dólares', filas: [
      { etq: 'Valía al cerrar', valor: b.cierre, unidad: 'usd' },
      ...(Math.abs(b.cobrado) > 0.005 ? [{ etq: 'Cobraste (dividendos y cupones)', valor: b.cobrado, unidad: 'usd', op: '+' }] : []),
      ...(Math.abs(b.vendido) > 0.005 ? [{ etq: 'Resultado de lo vendido', valor: b.vendido, unidad: 'usd', op: '+' }] : []),
      ...(Math.abs(b.inicio) > 0.005 ? [{ etq: `Valía al ${fmt.fecha(B.f0)}`, valor: b.inicio, unidad: 'usd', op: '−' }] : []),
      ...(Math.abs(b.compras) > 0.005 ? [{ etq: 'Compraste en el período', valor: b.compras, unidad: 'usd', op: '−' }] : []),
    ], total: { etq: resultado(b.ganancia), valor: b.ganancia, unidad: 'usd', abs: true } };
    const origen = b.precio == null || !(Math.abs(b.dolar) > 0.5) ? [] : [{ titulo: 'De dónde vino', filas: [{ etq: 'Precio de tus papeles', valor: b.precio, unidad: 'usd' }, { etq: 'Dólar de los CEDEAR', valor: b.dolar, unidad: 'usd', op: '+' }], total: { etq: resultado(b.ganancia), valor: b.ganancia, unidad: 'usd', abs: true } }];
    return { id: b.id, nombre: b.nombre, ganancia: b.ganancia, precio: b.precio, dolar: b.dolar, texto: Math.abs(b.ganancia) < 0.5 ? fmt.usd(0) : fmt.usdSigno(b.ganancia),
      hoja: { titulo: b.nombre, cuentas: [cuenta, ...origen], lineas: [], nota: 'Mide solo los papeles de este bloque en el período. «Dólar de los CEDEAR» es lo que sumó o restó el canje (el CCL contra el MEP); «Precio de tus papeles», todo lo demás.' } };
  };
  const filas = B.bloques.map(filaDe);
  const sinExplicar = puente?.sinExplicar || 0, caja = yo.ganancia - B.inversiones - sinExplicar;
  const estimado = !!R.puntos[0].rec && !(R.inicio === 0);
  if (Math.abs(caja) >= 0.5) filas.push({ id: 'caja', nombre: estimado ? 'Caja y diferencias de lo estimado' : 'Caja y diferencias de precio', ganancia: caja, precio: null, dolar: null, texto: fmt.usdSigno(caja),
    hoja: { titulo: 'Caja y diferencias de precio', cuentas: [{ filas: [{ etq: 'Ganancia de tus inversiones', valor: yo.ganancia - sinExplicar, unidad: 'usd' }, { etq: 'Suma de los bloques', valor: B.inversiones, unidad: 'usd', op: '−' }], total: { etq: 'Caja y diferencias', valor: caja, unidad: 'usd' } }],
      nota: estimado
        ? `Lo que no sale de un papel. El ${fmt.fecha(R.f0)} es un valor estimado (no hay registro diario): incluye la plata en caja que el tablero calcula que tenías y que después usaste para comprar, y la diferencia entre lo estimado y los precios de cada bloque.`
        : 'Lo que no sale de un papel: la plata en la caja y lo que difiere entre lo que guardó tu cuenta (o el resumen de Balanz) y los precios con que el tablero mide cada bloque ese día.' } });
  if (sinExplicar) filas.push({ id: 'sin_explicar', nombre: 'Sin explicar', ganancia: sinExplicar, precio: null, dolar: null, texto: fmt.usdSigno(sinExplicar), alerta: true, hoja: puente.pasos.find(p => p.id === 'sin_explicar').hoja });
  const total = { etq: 'Total', ganancia: yo.ganancia, texto: fmt.usdSigno(yo.ganancia),
    hoja: { titulo: 'Por bloque', cuentas: [
      { titulo: 'Los bloques suman tu resultado', filas: filas.map((b, i) => ({ etq: b.nombre, valor: b.ganancia, unidad: 'usd', ...(i ? { op: '+' } : {}) })), total: { etq: resultado(yo.ganancia), valor: yo.ganancia, unidad: 'usd', abs: true } }],
      lineas: [], nota: 'Cada bloque mide el mismo período que el resultado de arriba.' } };
  return { filas, total, f0: B.f0, fin: B.fin };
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
    puntos: R.puntos, nombres, usd: R.usd, pct: (R.pct_puesto || R.pct).map(serie => serie.map(x => x == null ? null : x * 100)),
    sobreLoPuesto: !!R.pct_puesto, // Desde el inicio: el mismo % que "Resultado"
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
    // Ronda 9: siempre en total desde la compra (USD y %), sin mezclar con tasas por año en la misma lista
    const anual = false;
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
  R6: r => { const m = /: ([A-ZÁÉÍÓÚ][\w.]*) /.exec(r.detalle || ''); return m ? `${m[1]} en ${r.valor}, arriba del tope por empresa` : `una empresa arriba de su tope (${r.valor})`; },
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
    nota: 'Es lo que guardó el registro diario de ese día. El resto del largo plazo incluye los satélites, la renta fija y la caja.',
  };
}

// Los tramos del período y su tabla: en Mes, una fila por registro diario; en Año y Desde el inicio, una por mes. La última fila suma y coincide con la frase.
export function tramosDelPeriodo(e, R, historia, per) {
  const yo = R.filas[0], porMes = per !== 'mes', filas = tramosHistoria(historia, R.k, porMes);
  // Ronda 9: la cuenta simple no suma lo estimado (compras sin aporte cargado, el salto de la historia). Si hace falta, una fila más lo pone en
  // su lugar, así la tabla sigue sumando lo de la frase.
  const dif = yo.ganancia - filas.reduce((a, f) => a + f.ganancia, 0);
  if (filas.length && Math.abs(dif) > 0.5) filas.push({ desde: filas.at(-1).f, f: filas.at(-1).f, valia: filas.at(-1).valor, valor: filas.at(-1).valor, entro: -dif, ganancia: dif, capital: null, rend: null, estimado: true, salto: 0, ajuste: true });
  const entro = filas.reduce((a, f) => a + f.entro, 0), ganancia = filas.reduce((a, f) => a + f.ganancia, 0), salto = filas.reduce((a, f) => a + f.salto, 0);
  const total = { desde: filas[0]?.desde, f: filas.at(-1)?.f, valia: filas[0]?.valia, valor: filas.at(-1)?.valor, entro, ganancia, rend: yo.rend };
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
        filas: filas.map(f => ({ celdas: celdas(f.ajuste ? 'Estimado o sin aporte cargado' : porMes ? fmt.mesCorto(f.f).replace(/ 20(\d\d)$/, ' $1') : fechaCorta(f.f, e.hoy), f), estimado: f.estimado })),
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
