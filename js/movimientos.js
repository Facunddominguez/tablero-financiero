// Movimientos de plata ya cargados (aportes, retiros, compras, ventas y cobros): la lista de Cargar, su detalle y lo que se vuelve a registrar al editar.
// Puro: no toca DOM ni red. Borrar un movimiento es un evento `anular` que lo saltea (js/estado.js): los datos no se pierden.
import { fmt } from './util.js';
import { arsDe } from './estado.js';
import { especieD } from './precios.js';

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
// Escribís el aporte en una moneda y la otra se calcula con el MEP.
export const conMep = (fuente, valor, mep) => fuente === 'ars' ? { ars: valor, usd: valor / mep } : { usd: valor, ars: valor * mep };
// Una fila { cantidad, precio, gastos, moneda } con el precio por unidad y los gastos en la moneda de la operación ('USD' o pesos).
// El total es cantidad × precio + gastos en una compra y cantidad × precio − gastos en una venta; sale en pesos y en dólares con el MEP.
export function totalDeFila({ cantidad, precio, gastos, moneda }, mep, venta = false) {
  const g = gastos || 0, total = cantidad * precio + (venta ? -g : g);
  return moneda === 'USD' ? { usd: total, ars: total * mep } : { ars: total, usd: total / mep };
}
// Lo que vale en pesos un precio o unos gastos en dólares, para leerlo sin hacer la cuenta: "≈ $ 10.630,00". En pesos, o sin monto, no dice nada.
export const equivalenteEnPesos = (valor, moneda, mep) => moneda === 'USD' && valor > 0 && mep > 0 ? `≈ ${fmt.ars(valor * mep, 2)}` : '';
// La especie en dólares de un CEDEAR, si la hay: es lo que deja cambiar la moneda de su fila. Una acción local, una ON o un fondo no tienen
// y quedan con su moneda. Sale de la fila misma (al editar), de lo sugerido o de los precios de BYMA.
export function especieEnDolares(e, compras, ticker, op = {}) {
  const p = e.posiciones.find(x => x.ticker === ticker), c = compras.find(x => x.ticker === ticker && x.especie);
  return ticker && (p?.tipo === 'cedear' || c || op.especie) ? op.especie || c?.especie || especieD(e, ticker)?.especie : undefined;
}
// Pasar una fila de un CEDEAR de la especie en pesos a la de dólares (o al revés). Devuelve la moneda, la especie, el precio y los gastos de la fila nueva.
//   precioNuevo: el precio de pantalla de la especie a la que se pasa; se usa si el precio de la fila estaba vacío o era el precargado (`esAuto`).
//   Si el precio lo escribió el dueño, se pasa con el MEP: sigue siendo lo mismo, en la otra moneda. Los gastos también.
export function pasarDeMoneda({ moneda, precio, gastos }, a, { especieUsd, precioNuevo, esAuto }, mep) {
  const aOtra = x => a === moneda ? x : a === 'USD' ? x / mep : x * mep;
  const sinPrecio = !(precio > 0);
  return {
    moneda: a, especie: a === 'USD' ? especieUsd : undefined,
    precio: (sinPrecio || esAuto) && precioNuevo > 0 ? precioNuevo : sinPrecio ? NaN : aOtra(precio),
    gastos: aOtra(gastos || 0),
  };
}
const aPesos = (x, moneda, mep) => moneda === 'USD' ? x * mep : x;
const enMoneda = (x, moneda, mep) => moneda === 'USD' ? x / mep : x;
// La fila → la compra que se guarda: el precio por unidad como se cargó (en dólares si la compra fue en dólares) y los gastos en pesos, como espera estado.js.
export const compraDeFila = (f, mep) => ({
  ticker: f.ticker, ...(f.moneda === 'USD' ? { moneda: 'USD', especie: f.especie } : {}),
  cantidad: f.cantidad, precio: f.precio, gastos: aPesos(f.gastos || 0, f.moneda, mep),
});
// La fila → lo que guarda una venta: precio por unidad y gastos en pesos (cobrar en dólares se pasa a pesos con el MEP).
export const ventaDeFila = (f, mep) => ({ ticker: f.ticker, cantidad: f.cantidad, precio: aPesos(f.precio, f.moneda, mep), gastos: aPesos(f.gastos || 0, f.moneda, mep) });
// Al revés, para abrir un movimiento guardado: su precio y sus gastos en la moneda de la operación (los gastos se guardan en pesos).
export const filaDeCompra = (c, mep) => {
  const moneda = c.moneda === 'USD' ? 'USD' : 'ARS';
  return { ticker: c.ticker, moneda, especie: c.especie, cantidad: c.cantidad, precio: c.precio, gastos: enMoneda(c.gastos || 0, moneda, mep) };
};
export const filaDeVenta = (v, mep, moneda = 'ARS') => ({ ticker: v.ticker, moneda, cantidad: v.cantidad, precio: enMoneda(v.precio, moneda, mep), gastos: enMoneda(v.gastos || 0, moneda, mep) });
export const totalesDe = filas => ({ ars: filas.reduce((a, f) => a + (f.ars || 0), 0), usd: filas.reduce((a, f) => a + (f.usd || 0), 0) });
