// Radar → Ideas: una tarjeta por empresa que todavía no tenés. Por qué está, si hay CEDEAR y a qué precio, si las reglas dejan abrir una tesis hoy.
// Lo que no tiene CEDEAR y las ventas de directivos en empresas que no tenés están apagados de fábrica (se prenden en Ajustes → Configuración).
// Puro e informativo: nunca genera órdenes.
import { fmt } from './util.js';
import { tickersPropios } from './estado.js';
import { comprasPuntuadas, ventasDestacadas, umbralRadar, porEmpresa, usdCorto, conCedear, fuerzaDirectivo } from './directivos.js';

export const ajustesRadar = e => ({ sinCedear: !!e.datos.config?.radar_sin_cedear, ventasAjenas: !!e.datos.config?.radar_ventas_ajenas });

// "R7 (nuevas tesis)": ningún código de regla se muestra sin su nombre.
export function nombreRegla(e, id) {
  const r = (e.datos.reglas || []).find(x => x.id === id);
  return r?.politica ? `${id} (${r.politica.toLowerCase()})` : id;
}

// ¿Las reglas dejan abrir una tesis hoy? { puede, motivo }.
export function puedeAbrirHoy(e, plan, w) {
  const R7 = (e.datos.reglas || []).find(r => r.id === 'R7'), R5 = (e.datos.reglas || []).find(r => r.id === 'R5'), max = R7?.max_tesis;
  if (plan?.solo_observacion) {
    const llena = max != null && e.tesis_activas > max;
    return { puede: false, regla: 'R7', motivo: `No hoy: la regla ${nombreRegla(e, 'R7')} bloquea las tesis nuevas${llena ? `; hay ${e.tesis_activas} abiertas y el máximo es ${max}` : ', el núcleo está por debajo de su rango'}.` };
  }
  if (R5?.objetivo != null && e.satelites_lp >= R5.objetivo) return { puede: false, regla: 'R5', motivo: `No hoy: con la regla ${nombreRegla(e, 'R5')} los satélites ya están en su objetivo (${fmt.pct(e.satelites_lp, 0)} de tu largo plazo).` };
  const hasta = w?.max_inicial ?? null;
  return { puede: true, regla: null, hasta, hastaUsd: hasta != null ? e.lp_usd * hasta : null, motivo: hasta != null ? `Sí: primera compra de hasta ${fmt.pct(hasta, 0)} de tu largo plazo (≈ ${fmt.usd(e.lp_usd * hasta)}).` : 'Sí: las reglas lo permiten hoy.' };
}

// { tarjetas, ocultas, ventas, ajustes, bloqueo }: una tarjeta por empresa, primero las que tienen más razones. `ocultas`: las que no tienen CEDEAR (apagadas).
export function ideas(e, plan) {
  const d = e.datos, aj = ajustesRadar(e), mios = tickersPropios(e.posiciones), cedears = e.mercado?.cedears?.precios || {}, hay = conCedear(e);
  const tieneCedear = t => !!cedears[t] || hay.has(t);
  const umbral = umbralRadar(e), fantasmas = d.fantasmas || [];
  const por = new Map();
  const tarjeta = (t, empresa) => { if (!por.has(t)) por.set(t, { ticker: t, empresa: empresa || '', razones: [], maxInicial: null, solapa: null, enWatchlist: false, directivos: null }); return por.get(t); };
  for (const w of d.watchlist || []) {
    if (mios.has(w.ticker)) continue;
    const x = tarjeta(w.ticker, ''), 
      prio = w.prioridad ? ` (prioridad ${w.prioridad})` : '';
    x.razones.push(`Está en tu lista de seguimiento: ${w.tema}${prio}.`); x.enWatchlist = true; x.maxInicial = w.max_inicial ?? null; x.solapa = w.solapamiento || null; x.w = w;
  }
  const { accionables, otras } = comprasPuntuadas(e);
  const compras = [...accionables, ...otras].filter(x => !x.propio);
  for (const g of porEmpresa(compras, umbral)) {
    if (g.mejor < umbral) continue; // la compra débil o media no es una idea
    const x = tarjeta(g.t, g.empresa), f = fuerzaDirectivo(g.mejor, umbral);
    x.empresa = x.empresa || g.empresa;
    x.razones.push(`${g.directivos === 1 ? 'Un directivo compró' : `${g.directivos} directivos compraron`}${g.monto ? ` por ${usdCorto(g.monto)}` : ''}: compra ${f.texto.toLowerCase()}.`);
    x.directivos = { cantidad: g.directivos, monto: g.monto, fuerza: f.id };
  }
  for (const f of e.insiders?.filas || []) {
    const x = tarjeta(f.ticker, f.empresa);
    x.empresa = x.empresa || f.empresa;
    if (!mios.has(f.ticker)) x.razones.push(`Compras en grupo: ${f.insiders} directivos, USD ${fmt.num(f.monto)}.`);
  }
  for (const [t, x] of [...por]) if (mios.has(t) || !x.razones.length) por.delete(t);
  const lista = [...por.values()].map(x => {
    const precio = cedears[x.ticker]?.[0] ?? null, seg = fantasmas.filter(f => f.ticker === x.ticker).map(f => f.fecha).sort().at(-1) || null;
    return { ...x, hayCedear: tieneCedear(x.ticker), cedearArs: precio, seguida: seg, abrir: puedeAbrirHoy(e, plan, x.w) };
  });
  const visibles = lista.filter(x => x.hayCedear || aj.sinCedear);
  visibles.sort((a, b) => b.razones.length - a.razones.length || (b.maxInicial || 0) - (a.maxInicial || 0) || a.ticker.localeCompare(b.ticker));
  const ventas = aj.ventasAjenas ? ventasDestacadas(e).filter(v => !mios.has(v.t)) : [];
  // el motivo por el que hoy no se puede abrir una tesis es el mismo para todas: va una sola vez, arriba de las tarjetas
  const general = puedeAbrirHoy(e, plan, null);
  return { tarjetas: visibles, ocultas: lista.length - visibles.length, ventas, ajustes: aj, bloqueo: general.puede ? null : general };
}
