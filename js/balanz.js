// Lectura del reporte de Balanz ("Resultados del período → Posición final"): del archivo a los lotes, y qué revisar antes de reemplazar.
// Todo puro (sin DOM ni XLSX), para poder probarlo en Node con un archivo inventado.
import { aNumero, fmt } from './util.js';
import { costoLoteUSD, costoEntradaLote } from './finanzas.js';

// Una comisión de más de 5% del monto operado, o un costo por unidad a más de 20 veces del precio de hoy (arriba o abajo), merece una mirada.
export const COMISION_MAXIMA = 0.05;
export const DESVIO_MAXIMO = 20;

export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const minusculas = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Un .csv es texto: se decodifica como UTF-8 (con BOM o sin él; TextDecoder descarta el BOM). Si trae caracteres de reemplazo
// no era UTF-8 y se prueba windows-1252 (el "guardar como CSV" de Excel en Windows). Pasarle los bytes a XLSX.read sin decodificar
// los lee como windows-1252 aunque el archivo sea UTF-8 ("Dólares" llega como "DÃ³lares").
export function textoDeCsv(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const texto = new TextDecoder('utf-8').decode(bytes);
  return texto.includes('�') ? new TextDecoder('windows-1252').decode(bytes) : texto;
}

export function fechaExcel(v) {
  if (v instanceof Date) return new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())).toISOString().slice(0, 10);
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  return m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

// Un número de celda. Si ya viene como número, se usa tal cual. Un texto con punto decimal ("1.237621", "21630.19607843",
// y también "1.237") es un decimal, no miles; el resto de los textos ("1.234,56", "1.234.567") los lee aNumero con la regla de la app.
export function numeroDeCelda(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  return /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(s) ? Number(s) : aNumero(s);
}

const RE_DOLARES = /usd|u\$s|dolar|d\S{0,2}lar/, RE_PESOS = /^(pesos?|ars|\$|peso argentino)$/;
// La moneda de una fila, sin depender de los acentos: la columna Moneda ("Pesos", "Dólares", "USD", "U$S");
// si falta o no se entiende, "/ usd" en Operación o "Dólar" en Tipo. Sin ninguna pista, pesos.
export function monedaDeFila(c) {
  const m = minusculas(c.moneda);
  if (RE_DOLARES.test(m)) return 'USD';
  if (RE_PESOS.test(m)) return 'ARS';
  return /\/\s*usd/.test(minusculas(c.operacion)) || /dolar|d\S{0,2}lar/.test(minusculas(c.tipo)) ? 'USD' : 'ARS';
}

export function lotesDesdeFilas(filas) {
  const lotes = [], errores = [];
  filas.forEach((f, i) => {
    const c = Object.fromEntries(Object.entries(f).map(([k, v]) => [norm(k), v]));
    const ticker = String(c.ticker ?? '').trim().toUpperCase();
    if (!ticker) return;
    const l = {
      ticker, cantidad: numeroDeCelda(c.cantidad), fecha_compra: fechaExcel(c.fecha), precio_compra: numeroDeCelda(c.preciocompra ?? c.preciodecompra),
      moneda: monedaDeFila(c), gastos: numeroDeCelda(c.gastos) || 0, operacion: c.operacion ? String(c.operacion) : 'Excel de Balanz', mep_dia: numeroDeCelda(c.dolarmep),
    };
    if (!(l.cantidad > 0) || !l.fecha_compra || !(l.precio_compra >= 0) || !(l.mep_dia > 0)) errores.push(`Fila ${i + 2} (${ticker}): faltan datos`);
    else lotes.push(l);
  });
  return { lotes, errores };
}

export const contarMonedas = lotes => ({ ars: lotes.filter(l => l.moneda !== 'USD').length, usd: lotes.filter(l => l.moneda === 'USD').length });

// Lotes que conviene mirar antes de reemplazar: [{ ticker, tipo: 'comision' | 'precio', peor, texto }], uno por activo y motivo (el peor lote).
// `posiciones`: las valuadas (valor_usd y cantidad de hoy); un activo sin precio de hoy solo se revisa por comisión.
export function lotesAbsurdos(lotes, posiciones = []) {
  const hoy = Object.fromEntries(posiciones.filter(p => p.cantidad > 0 && p.valor_usd > 0).map(p => [p.ticker, p.valor_usd / p.cantidad]));
  const peores = new Map();
  const anotar = (l, tipo, peor, texto) => { const k = l.ticker + '|' + tipo; if (!(peores.get(k)?.peor >= peor)) peores.set(k, { ticker: l.ticker, tipo, peor, texto }); };
  for (const l of lotes) {
    const com = costoEntradaLote(l);
    if (com > COMISION_MAXIMA) anotar(l, 'comision', com, `${l.ticker}: una comisión de ${fmt.pct(com)} del monto en un lote en ${l.moneda === 'USD' ? 'dólares' : 'pesos'}`);
    const costo = costoLoteUSD(l) / l.cantidad, precio = hoy[l.ticker];
    if (costo > 0 && precio) {
      const veces = costo / precio, desvio = Math.max(veces, 1 / veces);
      if (desvio > DESVIO_MAXIMO) anotar(l, 'precio', desvio, `${l.ticker}: el costo por unidad está a más de ${DESVIO_MAXIMO} veces ${veces > 1 ? 'por encima' : 'por debajo'} del precio de hoy`);
    }
  }
  return [...peores.values()];
}
