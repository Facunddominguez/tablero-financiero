// Lectura del reporte de Balanz ("Resultados del período → Posición final"): del archivo a los lotes, y qué revisar antes de reemplazar.
// Todo puro (sin DOM ni XLSX), para poder probarlo en Node con un archivo inventado.
import { aNumero, fmt, fechas } from './util.js';
import { costoLoteUSD, costoEntradaLote } from './finanzas.js';
import { arsDe } from './estado.js';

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
      moneda: monedaDeFila(c), gastos: numeroDeCelda(c.gastos) || 0, operacion: c.operacion ? String(c.operacion) : 'Reporte de Balanz', mep_dia: numeroDeCelda(c.dolarmep),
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

// ---------- Compras nuevas del reporte (ronda 8.7) ----------
// El reporte no trae los depósitos, pero sí cada compra con su número de boleto o de liquidación en "Operación"
// ("Boleto / 13799490 / COMPRA / …", "Liquidacion Nro 4410"). Con eso se sabe qué compras son nuevas y se pregunta una vez por fecha.

// El número de boleto o de liquidación de una operación, o null (un dividendo en acciones o una operación sin número no lo tiene).
export function refDeOperacion(operacion) {
  const t = minusculas(operacion);
  const b = t.match(/boleto\D{0,8}(\d{3,})/), l = t.match(/liquidacion\D{0,8}(\d{3,})/);
  return b ? 'B' + b[1] : l ? 'L' + l[1] : null;
}
// Un "Dividendo en acciones" (precio 0) entra como lote, pero no es una compra: no hubo plata.
export const esDividendoEnAcciones = l => !(l.precio_compra > 0) || /dividendo en acciones/.test(minusculas(l.operacion));

const aMonto = (compras, mep) => compras.reduce((a, c) => a + arsDe(c, mep), 0) / mep;
const compraDeLote = l => ({ ticker: l.ticker, cantidad: l.cantidad, precio: l.precio_compra, moneda: l.moneda === 'USD' ? 'USD' : 'ARS', gastos: l.gastos || 0 });
export const TOLERANCIA_MONTO = 0.01, DIAS_DE_MARGEN = 3;
// ±1% entre dos montos en dólares
const parecidos = (a, b) => b > 0 && Math.abs(a - b) <= b * TOLERANCIA_MONTO + 1e-9;

// Las compras del reporte que todavía no están cargadas, agrupadas por fecha.
//   lotes: los del reporte; lotesPrevios: los que ya hay (datos.lotes_costo); eventos: los vigentes (datos.eventos); flujos: datos.cashflows_externos_usd.
// Una compra es nueva si su número de boleto o de liquidación no estaba entre los lotes que ya hay; sin número, si no hay un lote igual (ticker, fecha y cantidad).
// Si todavía no hay ningún número cargado (primera vez con el reporte), cuentan solo las posteriores al último aporte registrado.
// Cada fecha trae su estado: 'nueva'; 'registrada' (ya hay un aporte o una compra a mano del mismo ticker, ±3 días, con otro monto; trae `manual`);
// o 'coincide' (lo cargado a mano es lo mismo, ±1%: no se pregunta nada).
export function comprasNuevas(lotes, { lotesPrevios = [], eventos = [], flujos = [] } = {}) {
  const conocidos = new Set(lotesPrevios.map(l => refDeOperacion(l.operacion)).filter(Boolean));
  const primera = conocidos.size === 0;
  const ultimoAporte = flujos.filter(f => f.usd > 0).reduce((m, f) => f.fecha > m ? f.fecha : m, '');
  const hay = l => lotesPrevios.some(p => p.ticker === l.ticker && p.fecha_compra === l.fecha_compra && Math.abs(p.cantidad - l.cantidad) < 1e-9);
  const nuevo = l => {
    const ref = refDeOperacion(l.operacion);
    if (primera && ultimoAporte && l.fecha_compra <= ultimoAporte) return false;
    return ref ? !conocidos.has(ref) : !hay(l);
  };
  const compras = lotes.filter(l => !esDividendoEnAcciones(l) && nuevo(l));
  const porFecha = new Map();
  for (const l of compras) porFecha.set(l.fecha_compra, [...(porFecha.get(l.fecha_compra) || []), l]);

  const fechasNuevas = [...porFecha.keys()].sort().map(fecha => {
    const ls = porFecha.get(fecha), cs = ls.map(compraDeLote);
    // el MEP de ese día en el reporte (si hay varios, el ponderado por lo que costó cada lote)
    const pesos = ls.map(costoLoteUSD), total = pesos.reduce((a, x) => a + x, 0);
    const mep = total > 0 ? ls.reduce((a, l, i) => a + l.mep_dia * pesos[i], 0) / total : ls[0].mep_dia;
    return { fecha, tickers: [...new Set(ls.map(l => l.ticker))], compras: cs, mep, usd: aMonto(cs, mep), estado: 'nueva', manual: null };
  });

  // lo que ya se cargó a mano: un aporte o una compra desde la caja con compras (no los que dejó una importación); va a la fecha más cercana donde coincide algún ticker
  const aMano = eventos.filter(ev => (ev.tipo === 'aporte' || ev.tipo === 'compra') && !ev.en_lotes && (ev.compras || []).length);
  for (const ev of aMano) {
    const tickers = new Set(ev.compras.map(c => c.ticker));
    const cerca = fechasNuevas.filter(g => g.tickers.some(t => tickers.has(t)) && Math.abs(fechas.dias(g.fecha, ev.fecha)) <= DIAS_DE_MARGEN)
      .sort((a, b) => Math.abs(fechas.dias(a.fecha, ev.fecha)) - Math.abs(fechas.dias(b.fecha, ev.fecha)) || (a.fecha < b.fecha ? -1 : 1))[0];
    if (!cerca) continue;
    const m = cerca.manual ||= { ids: [], usd: 0, compras_usd: 0, tipo: 'compra' };
    m.ids.push(ev.id); m.usd += ev.tipo === 'aporte' ? ev.usd : aMonto(ev.compras, ev.mep); m.compras_usd += aMonto(ev.compras, ev.mep);
    if (ev.tipo === 'aporte') m.tipo = 'aporte';
  }
  for (const g of fechasNuevas) if (g.manual) g.estado = parecidos(g.manual.usd, g.usd) || parecidos(g.manual.compras_usd, g.usd) ? 'coincide' : 'registrada';
  return { primera, fechas: fechasNuevas };
}

export const OPCIONES = { nueva: 'Plata nueva', caja: 'De la caja', reporte: 'Usar el del reporte', mano: 'Dejar el de a mano' };
// La opción elegida de entrada para cada fecha: plata nueva; si ya estaba cargada con otro monto, usar el del reporte.
export const opcionInicial = g => g.estado === 'registrada' ? 'reporte' : 'nueva';

// Todo lo que se registra al confirmar la importación, atado a ella (`de: 0`): si se anula, se anula todo.
//   elecciones: { [fecha]: { opcion: 'nueva' | 'caja' | 'reporte' | 'mano', usd } } (usd: lo que aportó, con "Plata nueva" o "Usar el del reporte" de un aporte).
//   pasos: los pasos de Hoy que siguen abiertos; el "Aportá" del mes de cada aporte registrado queda hecho.
// Devuelve { eventos } o { error }.
export function eventosDeImportacion({ hoy, lotes, textoDecision, grupos = [], elecciones = {}, pasos = [] }) {
  const eventos = [{ tipo: 'importar_lotes', fecha: hoy, lotes }], extra = [];
  const aportes = [];
  for (const g of grupos) {
    const el = elecciones[g.fecha] || { opcion: opcionInicial(g) };
    if (el.opcion === 'mano') continue;
    const comoAporte = el.opcion === 'nueva' || (el.opcion === 'reporte' && g.manual?.tipo === 'aporte');
    if (el.opcion === 'reporte') for (const id of g.manual?.ids || []) extra.push({ tipo: 'anular', ref: id, de: 0 });
    if (comoAporte) {
      const usd = el.usd ?? g.usd;
      if (!(usd > 0)) return { error: `Escribí cuánto aportaste el ${g.fecha.slice(8, 10)}/${g.fecha.slice(5, 7)}.` };
      if (usd < g.usd * 0.98) return { error: `El ${g.fecha.slice(8, 10)}/${g.fecha.slice(5, 7)} compraste por ${fmt.usd(g.usd)}: no puede ser que aportaste menos (${fmt.usd(usd)}).` };
      aportes.push({ tipo: 'aporte', fecha: g.fecha, usd, mep: g.mep, compras: g.compras, en_lotes: true, de: 0 });
    } else extra.push({ tipo: 'compra', fecha: g.fecha, mep: g.mep, compras: g.compras, en_lotes: true, de: 0 });
  }
  eventos.push(...extra.filter(x => x.tipo === 'anular'));
  const primero = eventos.length;
  eventos.push(...aportes, ...extra.filter(x => x.tipo === 'compra'));
  eventos.push({ tipo: 'decision', fecha: hoy, texto: textoDecision, de: 0 });
  // el paso "Aportá" del mes del aporte, atado a ese aporte
  aportes.forEach((a, i) => {
    const paso = pasos.find(p => p.id === `aporte-${fechas.mes(a.fecha)}`);
    if (paso && !eventos.some(x => x.tipo === 'paso' && x.paso_id === paso.id)) eventos.push({ tipo: 'paso', paso_id: paso.id, estado: 'hecho', titulo: paso.titulo, fecha: hoy, de: primero + i });
  });
  return { eventos, aportes: aportes.length };
}
