// Movimientos de plata ya cargados (aportes, retiros, compras, ventas y cobros): la lista de Cargar, su detalle y lo que se vuelve a registrar al editar.
// Puro: no toca DOM ni red. Borrar un movimiento es un evento `anular` que lo saltea (js/estado.js): los datos no se pierden.
import { fmt } from './util.js';
import { arsDe } from './estado.js';

const CLASES_COBRO = { dividendo: 'Dividendo', cupon: 'Cupón', amortizacion: 'Amortización' };
export const TIPOS_DE_PLATA = new Set(['aporte', 'aporte_historico', 'retiro', 'compra', 'venta', 'cobro']);

export function etiquetaDe(ev) {
  if (ev.tipo === 'cobro') return CLASES_COBRO[ev.clase] || 'Cobro';
  return { aporte: 'Aporte', aporte_historico: 'Aporte viejo', retiro: 'Retiro', compra: 'Compra', venta: 'Venta' }[ev.tipo] || ev.tipo;
}

// Lo que movió el evento, en USD y con signo (un retiro es negativo).
export function usdDe(ev) {
  switch (ev.tipo) {
    case 'aporte': case 'aporte_historico': case 'cobro': return ev.usd;
    case 'retiro': return -Math.abs(ev.usd);
    case 'compra': return (ev.compras || []).reduce((a, c) => a + arsDe(c, ev.mep), 0) / ev.mep;
    case 'venta': return (ev.cantidad * ev.precio - (ev.gastos || 0)) / ev.mep;
    default: return 0;
  }
}

// Los últimos n movimientos de plata que cuentan (los anulados ya no están en datos.eventos): primero el de fecha más nueva.
export function ultimosMovimientos(datos, n = 10) {
  return (datos.eventos || []).filter(e => TIPOS_DE_PLATA.has(e.tipo))
    .sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.ts < b.ts ? 1 : -1)
    .slice(0, n).map(ev => ({ ev, etiqueta: etiquetaDe(ev), usd: usdDe(ev) }));
}

// Una línea para decir qué fue ("11 EEM, 5 IWM", "SPY × 3", "de la caja").
export function resumenDe(ev) {
  switch (ev.tipo) {
    case 'aporte': case 'compra': return (ev.compras || []).map(c => `${fmt.cant(c.cantidad)} ${c.ticker}`).join(', ') || 'a la caja';
    case 'venta': return `${fmt.cant(ev.cantidad)} ${ev.ticker}`;
    case 'cobro': return ev.ticker || '';
    case 'retiro': return { caja: 'de la caja', reserva: 'de la reserva', inversiones: 'de las inversiones' }[ev.de] || '';
    default: return '';
  }
}

// Al editar, lo que dependía del movimiento viejo (el paso hecho o la decisión) se vuelve a registrar atado al nuevo.
// `textos`: qué decir en la decisión de cada movimiento nuevo (posición en la tanda). Devuelve eventos con `de` = esa posición.
export function ligadosAlEditar(datos, viejo, textos, hoy) {
  const pasos = viejo ? (datos.eventos || []).filter(x => x.de === viejo.id && x.tipo === 'paso') : [];
  if (pasos.length) return pasos.map(({ id, ts, de, ...resto }) => ({ ...resto, de: 0 }));
  return textos.map((texto, i) => ({ tipo: 'decision', fecha: hoy, texto, de: i }));
}

// ---------- La cuenta del diálogo de compras y ventas (sin DOM, para poder probarla) ----------
// Escribís lo que pagaste en una moneda y la otra se calcula con el MEP.
export const conMep = (fuente, valor, mep) => fuente === 'ars' ? { ars: valor, usd: valor / mep } : { usd: valor, ars: valor * mep };
// Una fila { ticker, moneda?, especie?, cantidad, ars, usd } → la compra que se guarda: "pagaste" es el total neto (comisiones incluidas),
// así que el precio por unidad es ese total en la moneda en que se compró dividido la cantidad y los gastos van en cero.
export const compraDeFila = f => ({
  ticker: f.ticker, ...(f.moneda ? { moneda: f.moneda, especie: f.especie } : {}),
  cantidad: f.cantidad, precio: (f.moneda === 'USD' ? f.usd : f.ars) / f.cantidad, gastos: 0,
});
export const totalesDe = filas => ({ ars: filas.reduce((a, f) => a + (f.ars || 0), 0), usd: filas.reduce((a, f) => a + (f.usd || 0), 0) });
// Lo que ya pagaste de una compra con precio por unidad y gastos (lo sugerido o un evento viejo), en las dos monedas.
export function pagoDeCompra(c, mep) {
  const bruto = c.cantidad * c.precio, gastos = c.gastos || 0, ars = c.moneda === 'USD' ? bruto * mep + gastos : bruto + gastos;
  return { ars, usd: ars / mep };
}
