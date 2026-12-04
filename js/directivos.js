// Radar de directivos: compras con puntaje (calculado por el Action), cuáles son accionables para vos y cuáles
// pasan a ser carteras fantasma. Puro e informativo: nunca genera órdenes ni tareas.
import { fechas, fmt } from './util.js';
import { tickersPropios } from './estado.js';
import { supuestos } from './supuestos.js';
import { DIAS_ENTRE_SENALES } from './diario.js';

export const VENTANA_DIAS = 30;
export const NOMBRE_RUTINA = { oportunista: 'oportunista', rutinaria: 'rutinaria', sin_historia: 'sin historia de 3 años' };
export const NOMBRE_PARTE = { oportunista: 'No es de rutina', cargo: 'Cargo', tenencia: 'Cuánto sube su tenencia', tamano: 'Monto contra el tamaño', caida: 'Caída previa', cantidad: 'Cuántos compran' };

// Ronda 8: la compra de un directivo se muestra como Fuerte, Media o Débil (el número de 0 a 100 vive en la hoja que explica la cuenta).
// Fuerte desde el umbral del radar (60 de fábrica); Media desde dos tercios del umbral; Débil, menos.
export function fuerzaDirectivo(puntaje, umbral = 60) {
  return puntaje >= umbral ? { id: 'fuerte', texto: 'Fuerte' } : puntaje >= umbral * 2 / 3 ? { id: 'media', texto: 'Media' } : { id: 'debil', texto: 'Débil' };
}
// La hoja de una compra: el puntaje y lo que aportó cada parte.
export function hojaFuerza(x, umbral = 60) {
  const f = fuerzaDirectivo(x.puntaje, umbral);
  return {
    titulo: `Compra ${f.texto.toLowerCase()} de directivos · ${x.t}`,
    lineas: [['Puntaje (de 0 a 100)', String(Math.round(x.puntaje))], ...Object.entries(x.partes || {}).map(([k, v]) => [NOMBRE_PARTE[k] || k, v == null ? 'sin dato' : fmt.pct(v, 0)])],
    nota: `Es una medida del tablero, no de una fuente: suma qué tan fuera de la rutina es la compra, el cargo, cuánto sube su tenencia, el monto contra su tamaño, la caída previa y cuántos compran. Fuerte desde ${fmt.num(umbral)}; Media desde ${fmt.num(Math.round(umbral * 2 / 3))}; Débil, menos.`,
  };
}

export const umbralRadar = e => supuestos(e).radar_directivos?.umbral ?? e.directivos?.umbral ?? 60;

// Subyacentes de EE.UU. que tienen CEDEAR.
export const conCedear = e => new Set(Object.entries(e.ratios || {}).map(([t, i]) => ('usa' in i ? i.usa : t)).filter(Boolean));

// Las compras de los últimos 30 días, con lo que sabe el tablero ahora: { accionables, otras }, por puntaje.
export function comprasPuntuadas(e, hoy = e.hoy) {
  const mios = tickersPropios(e.posiciones), cedears = conCedear(e), desde = fechas.sumar(hoy, -VENTANA_DIAS);
  const lista = (e.directivos?.compras || []).filter(x => x.fecha >= desde).map(x => {
    const propio = mios.get(x.t) || null, cedear = cedears.has(x.t);
    return { ...x, propio, cedear, accionable: !!propio || cedear };
  }).sort((a, b) => b.puntaje - a.puntaje || (a.fecha < b.fecha ? 1 : -1) || a.t.localeCompare(b.t));
  return { accionables: lista.filter(x => x.accionable), otras: lista.filter(x => !x.accionable) };
}

// Ventas de 3 o más directivos de la misma empresa en la ventana.
export const ventasDestacadas = (e, hoy = e.hoy) => (e.directivos?.ventas || []).filter(v => v.destacar && v.hasta >= fechas.sumar(hoy, -VENTANA_DIAS));

// Una señal por empresa: su mejor compra accionable que llega al umbral.
export function senalesRadar(e, hoy = e.hoy) {
  const umbral = umbralRadar(e), por = new Map();
  for (const x of comprasPuntuadas(e, hoy).accionables) if (x.puntaje >= umbral && !por.has(x.t)) por.set(x.t, x);
  return [...por.values()];
}

// Eventos para seguir como fantasma las señales que el tablero ve por primera vez (una por empresa cada 90 días).
export function eventosSenales(e, hoy = e.hoy) {
  const vistas = e.datos.senales_radar || {};
  return senalesRadar(e, hoy).filter(x => !vistas[x.t] || Math.abs(fechas.dias(vistas[x.t], hoy)) >= DIAS_ENTRE_SENALES)
    .map(x => ({ tipo: 'fantasma', origen: 'radar', ticker: x.t, fecha: hoy, senal: x.id, puntaje: x.puntaje }));
}

// Una fila por empresa: cuántos directivos compraron, cuánto en total y el mejor puntaje; al tocarla, cada compra.
export function porEmpresa(compras, umbral) {
  const grupos = new Map();
  for (const x of compras) {
    if (!grupos.has(x.t)) grupos.set(x.t, { t: x.t, empresa: x.empresa, propio: x.propio, cedear: x.cedear, accionable: x.accionable, compras: [] });
    grupos.get(x.t).compras.push(x);
  }
  return [...grupos.values()].map(g => ({
    ...g, directivos: new Set(g.compras.map(x => x.dueno || x.id)).size,
    monto: g.compras.reduce((a, x) => a + (x.monto || 0), 0), sinMonto: g.compras.some(x => x.monto == null),
    mejor: Math.max(...g.compras.map(x => x.puntaje)), senal: g.accionable && g.compras.some(x => x.puntaje >= umbral),
  })).sort((a, b) => b.mejor - a.mejor || a.t.localeCompare(b.t));
}

export const usdCorto = n => n >= 1e6 ? `USD ${fmt.num(n / 1e6, 1)} M` : n >= 1e3 ? `USD ${fmt.num(n / 1e3, 0)} mil` : fmt.usd(n);
