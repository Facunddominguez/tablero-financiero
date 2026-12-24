// Estado = datos base (descifrados) + registro de eventos locales + precios. Todo puro: no toca red ni DOM.
import { clon, suma, fechas } from './util.js';
import { costoLoteUSD, expuestoAlCanje, ADR_DE_LOCAL } from './finanzas.js';
import { claveFantasma, DIAS_ENTRE_SENALES } from './diario.js';
import { fundir } from './supuestos.js';
export { ADR_DE_LOCAL };

const GRUPO = { nucleo: 'nucleo', satelite: 'satelite', satelite_argentina: 'satelite', satelite_volatil: 'satelite', renta_fija_ars: 'renta_fija', emergencia: 'emergencia' };
export const NOMBRE_GRUPO = { nucleo: 'Núcleo', satelite: 'Satélites', renta_fija: 'Renta fija', emergencia: 'Emergencia', caja: 'Caja' };
// Riesgo argentino por tipo: las ON cuentan siempre (no depende de que estén marcadas); lo demás, según su marca.
export const esRiesgoArgentino = p => !!p.riesgo_ar || p.tipo === 'on';
export const grupoDe = bloque => GRUPO[bloque] || 'satelite';

// ¿Tiene la forma de los datos del tablero (un respaldo sin cifrar)?
export const esRespaldoPlano = o => !!o && Array.isArray(o.posiciones) && Array.isArray(o.reglas) && !!o.meta && !!o.nucleo;


// Todos los tickers con los que puede aparecer algo que ya tenés: el propio, el subyacente del CEDEAR,
// el ADR de una acción local y, para una ON, el de su empresa (`empresa`: YPF para YM43O).
// Devuelve un Map: ticker con que aparece → ticker con que lo tenés (para decir "como PAMP").
export function tickersPropios(posiciones) {
  const m = new Map();
  for (const p of posiciones) {
    for (const t of [p.ticker, p.subyacente, p.ticker_subyacente_usa, ADR_DE_LOCAL[p.ticker]]) if (t && !m.has(t)) m.set(t, p.ticker);
    if (p.empresa && !m.has(p.empresa)) m.set(p.empresa, p.ticker);
  }
  return m;
}

// Lo que quedó de funciones que se sacaron (la cartera modelo de Allaria y sus carteras fantasma): los datos viejos
// que todavía lo traen se abren igual, pero no se usa ni se vuelve a guardar. El registro de decisiones se conserva.
const EVENTOS_RETIRADOS = new Set(['rotacion_allaria', 'historial_allaria']);
export const eventoRetirado = e => EVENTOS_RETIRADOS.has(e.tipo)
  || (e.tipo === 'fantasma' && e.origen === 'allaria')
  || ((e.tipo === 'fantasma_editar' || e.tipo === 'fantasma_borrar') && String(e.clave || '').startsWith('allaria|'));
export function sinRetirados(datos) {
  const { cartera_modelo_allaria, ...d } = datos;
  if (d.fantasmas) d.fantasmas = d.fantasmas.filter(f => f.origen !== 'allaria');
  if (d.eventos) d.eventos = d.eventos.filter(e => !eventoRetirado(e));
  return d;
}

// Una salida de plata ya cargada como retiro que se descuenta de los saldos: de la caja o, si es de la reserva, de sus fondos (primero los vehículos de la reserva).
// Los fondos se descuentan al precio del último resumen (el de la pantalla se conoce recién al valuar): es una aproximación.
function sacarLotes(d, ticker, cantidad) {
  let falta = cantidad;
  for (const l of d.lotes_costo.filter(l => l.ticker === ticker).sort((a, b) => a.fecha_compra < b.fecha_compra ? -1 : 1)) {
    if (falta <= 0) break;
    const usa = Math.min(falta, l.cantidad);
    l.gastos = (l.gastos || 0) * (1 - usa / l.cantidad); l.cantidad -= usa; falta -= usa;
  }
  d.lotes_costo = d.lotes_costo.filter(l => l.cantidad > 1e-9);
}
function tomarDeCaja(d, usd, mep) {
  const dolares = Math.min(Math.max(0, d.caja.USD_MEP), usd);
  d.caja.USD_MEP -= dolares;
  d.caja.ARS -= (usd - dolares) * mep;
}
function descontarRetiro(d, usd, de, mep) {
  mep = mep > 0 ? mep : d.meta.tc_snapshot.mep;
  let falta = usd;
  if (de === 'reserva') {
    const orden = [...new Set([...(d.emergencia?.vehiculos || []), ...d.posiciones.filter(p => p.bloque === 'emergencia').map(p => p.ticker)])];
    for (const t of orden) {
      const pos = d.posiciones.find(p => p.ticker === t);
      if (!pos || falta <= 1e-9) continue;
      const porUnidad = pos.moneda_precio === 'USD' ? pos.precio : pos.precio / mep, q = Math.min(pos.cantidad, falta / porUnidad);
      pos.cantidad -= q; falta -= q * porUnidad; sacarLotes(d, t, q);
      if (pos.cantidad <= 1e-9) d.posiciones = d.posiciones.filter(x => x !== pos);
    }
  }
  if (falta > 1e-9) tomarDeCaja(d, falta, mep); // de la caja (o lo que la reserva no cubrió)
}

export const arsDe = (c, mep) => c.cantidad * c.precio * (c.moneda === 'USD' ? mep : 1) + (c.gastos || 0);

function sumarCompra(d, c, fecha, mep, nota) {
  let pos = d.posiciones.find(p => p.ticker === c.ticker);
  if (!pos) {
    // una compra en la especie en dólares es el mismo activo: la posición se valúa en pesos
    const enUSD = c.moneda === 'USD' && !c.especie;
    pos = { ticker: c.ticker, descripcion: c.ticker, tipo: 'cedear', cantidad: 0, precio: c.especie ? c.precio * mep : c.precio, moneda_precio: enUSD ? 'USD' : 'ARS', bloque: 'satelite', ticker_subyacente_usa: c.ticker };
    d.posiciones.push(pos);
  }
  pos.cantidad += c.cantidad;
  d.lotes_costo.push({ ticker: c.ticker, cantidad: c.cantidad, fecha_compra: fecha, precio_compra: c.precio, moneda: c.moneda || 'ARS', gastos: c.gastos || 0, operacion: nota, mep_dia: mep });
}

// Una empresa: lo que suman sus acciones y sus bonos (R6). Sale de `empresa` si la posición lo trae (una ON), del ADR de la acción local, del subyacente o del ticker.
export const empresaDe = p => p.empresa || ADR_DE_LOCAL[p.ticker] || p.subyacente || p.ticker_subyacente_usa || p.ticker;

// Datos de antes de la ronda 9: YPF era un grupo aparte. Ahora es un papel más: la acción (YPFD) va a Satélites (Argentina) y la ON (YM43O) a Renta fija,
// las dos "sin compras" y atadas a su empresa; R6 pasa a ser un tope por empresa. Se hace al abrir los datos: no hay nada que migrar a mano.
const BLOQUE_VIEJO_YPF = 'satelite_ypf', TOPE_POR_EMPRESA = 0.10;
function sinGrupoYpf(d) {
  for (const p of d.posiciones || []) if (p.bloque === BLOQUE_VIEJO_YPF) {
    p.empresa = p.empresa || 'YPF';
    p.bloque = p.tipo === 'on' ? 'renta_fija_ars' : 'satelite_argentina';
    d.objetivos_por_activo[p.ticker] = { accion: 'Sin compras', recibe_aportes: false, ...(d.objetivos_por_activo[p.ticker] || {}) };
  }
  const r6 = (d.reglas || []).find(r => r.id === 'R6');
  if (r6 && r6.tope == null) {
    Object.assign(r6, { tope: TOPE_POR_EMPRESA, politica: 'Límite por empresa', accion: 'No comprar más de esa empresa (acciones ni bonos)' });
    for (const k of ['objetivo', 'maximo_aceptado', 'accion_maximo']) delete r6[k];
  }
}

// Aplica los eventos (ordenados por momento) sobre una copia de los datos base.
export function aplicarEventos(base, eventosLocales = []) {
  const d = clon(sinRetirados(base));
  d.pasos = d.pasos || {}; d.meses = d.meses || {}; d.decisiones = d.decisiones || [];
  d.cobros = d.cobros || []; d.realizados = d.realizados || []; d.snapshots = d.snapshots || {};
  d.predicciones = d.predicciones || []; d.fantasmas = d.fantasmas || [];
  d.senales_radar = d.senales_radar || {}; // empresa → cuándo se anotó sola su última señal
  d.saltos_descartados = d.saltos_descartados || []; // fechas de saltos del valor que dijiste que no eran un retiro ni un aporte
  d.objetivos_por_activo = d.objetivos_por_activo || {};
  sinGrupoYpf(d);
  const vistos = new Set();
  const cronologicos = [...(base.eventos || []), ...eventosLocales]
    .filter(e => !eventoRetirado(e) && !vistos.has(e.id) && vistos.add(e.id))
    .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  // `anular` { ref }: el evento no se borra, se saltea (y lo que depende de él, `de`: el paso hecho o la decisión anotada con él).
  // Un `anular` también se puede anular (vuelve el evento): se miran del último al primero.
  // Un `anular` atado a algo que se anuló (`de`: lo que anula una importación al reemplazar un registro a mano) tampoco vale.
  const anulados = new Set();
  for (const a of cronologicos.filter(x => x.tipo === 'anular').reverse()) if (!anulados.has(a.id) && !(a.de && anulados.has(a.de))) anulados.add(a.ref);
  // y lo que depende de algo anulado, de lo que depende de algo anulado… (un paso atado a un aporte atado a una importación)
  const fuera = new Set(anulados);
  for (let cambio = true; cambio;) { cambio = false; for (const e of cronologicos) if (e.de && fuera.has(e.de) && !fuera.has(e.id)) { fuera.add(e.id); cambio = true; } }
  const todos = cronologicos.filter(e => !fuera.has(e.id));
  d.eventos = todos;
  d.eventos_anulados = cronologicos.length - todos.length;

  for (const e of todos) {
    switch (e.tipo) {
      case 'aporte': { // plata nueva desde afuera, con sus compras
        d.cashflows_externos_usd.push({ fecha: e.fecha, usd: e.usd, evento: e.id });
        let ars = e.usd * e.mep;
        // `en_lotes`: las compras ya vienen en los lotes del reporte de Balanz (importar_lotes): acá solo mueven la caja
        for (const c of e.compras || []) { if (!e.en_lotes) sumarCompra(d, c, e.fecha, e.mep, 'Registrado en la app'); ars -= arsDe(c, e.mep); }
        d.caja.ARS += ars;
        break;
      }
      case 'retiro': { // plata que salió de tu cuenta: un flujo negativo que cuenta igual que un aporte (historia, ganancia, porcentaje, XIRR, SPY)
        const usd = Math.abs(e.usd);
        d.cashflows_externos_usd.push({ fecha: e.fecha, usd: -usd, evento: e.id, retiro: true, ...(e.de ? { de: e.de } : {}) });
        if (e.descontar) descontarRetiro(d, usd, e.de, e.mep); // solo si tus saldos todavía no la muestran; si ya bajaron, el retiro solo explica la baja
        break;
      }
      case 'salto_descartado': if (!d.saltos_descartados.includes(e.hasta)) d.saltos_descartados.push(e.hasta); break; // "Fue otra cosa": no se vuelve a avisar ese salto
      case 'aporte_historico': d.cashflows_externos_usd.push({ fecha: e.fecha, usd: e.usd, evento: e.id }); break; // aporte viejo que faltaba: no mueve la caja
      case 'compra': // con plata que ya estaba en caja
        for (const c of e.compras || []) {
          if (!e.en_lotes) sumarCompra(d, c, e.fecha, e.mep, 'Registrado en la app (desde caja)');
          if (c.moneda === 'USD') d.caja.USD_MEP -= arsDe(c, e.mep) / e.mep; // se pagó con los dólares de la cuenta
          else d.caja.ARS -= arsDe(c, e.mep);
        }
        break;
      case 'cobro': // cupón, dividendo o amortización
        d.caja.USD_MEP += e.usd;
        d.cobros.push({ fecha: e.fecha, ticker: e.ticker, clase: e.clase, usd: e.usd, ref: e.ref });
        if (e.clase === 'amortizacion') {
          d.posiciones = d.posiciones.filter(p => p.ticker !== e.ticker);
          d.lotes_costo = d.lotes_costo.filter(l => l.ticker !== e.ticker);
        }
        break;
      case 'venta': { // FIFO sobre los lotes
        let falta = e.cantidad, costo = 0;
        for (const l of d.lotes_costo.filter(l => l.ticker === e.ticker).sort((a, b) => a.fecha_compra < b.fecha_compra ? -1 : 1)) {
          if (falta <= 0) break;
          const usa = Math.min(falta, l.cantidad);
          costo += costoLoteUSD(l) * usa / l.cantidad;
          l.gastos = (l.gastos || 0) * (1 - usa / l.cantidad);
          l.cantidad -= usa; falta -= usa;
        }
        d.lotes_costo = d.lotes_costo.filter(l => l.cantidad > 1e-9);
        const pos = d.posiciones.find(p => p.ticker === e.ticker);
        if (pos) { pos.cantidad -= e.cantidad; if (pos.cantidad <= 1e-9) d.posiciones = d.posiciones.filter(p => p !== pos); }
        const netoArs = e.cantidad * e.precio - (e.gastos || 0);
        d.caja.ARS += netoArs;
        d.realizados.push({ fecha: e.fecha, ticker: e.ticker, cantidad: e.cantidad, costo_usd: costo, neto_usd: netoArs / e.mep, resultado_usd: netoArs / e.mep - costo, gastos_usd: (e.gastos || 0) / e.mep });
        break;
      }
      case 'mes': { // cierre de un mes: resumen para las reglas + detalle de gastos
        const { id, ts, tipo, mes, ...resto } = e;
        d.meses[mes] = resto;
        break;
      }
      case 'reglas_gasto': { // lo que aprendió de tus correcciones al categorizar
        d.reglas_gasto = (d.reglas_gasto || []).filter(r => !e.reglas.some(n => n.patron === r.patron)).concat(e.reglas);
        break;
      }
      case 'paso':
        d.pasos[e.paso_id] = { estado: e.estado, hasta: e.hasta, fecha: e.fecha };
        d.decisiones.push({ fecha: e.fecha, texto: `${{ hecho: 'Hecho', pospuesto: 'Pospuesto', descartado: 'Descartado' }[e.estado]}: ${e.titulo}${e.nota ? ' — ' + e.nota : ''}` });
        break;
      case 'decision': d.decisiones.push({ fecha: e.fecha, texto: e.texto }); break;
      case 'prediccion': { // qué esperás que pase, con qué probabilidad y hasta cuándo
        const { tipo, ts, ...p } = e;
        d.predicciones.push(p);
        break;
      }
      case 'prediccion_resultado': {
        const p = d.predicciones.find(x => x.id === e.ref);
        if (p) { p.cumplio = !!e.cumplio; p.resuelta = e.fecha; }
        break;
      }
      case 'prediccion_editar': { // cumplio: null deja la predicción abierta de nuevo
        const p = d.predicciones.find(x => x.id === e.ref);
        if (!p) break;
        const c = e.cambios || {};
        if (c.vence && c.vence !== p.vence || c.cumplio === null) delete d.pasos[`prediccion-${p.id}`]; // vuelve a preguntar
        for (const k of ['texto', 'probabilidad', 'vence', 'cambio']) if (c[k] != null && c[k] !== '') p[k] = c[k];
        if ('ticker' in c) { if (c.ticker) p.ticker = c.ticker; else delete p.ticker; }
        if (c.cumplio === null) { delete p.cumplio; delete p.resuelta; }
        else if (typeof c.cumplio === 'boolean') { p.cumplio = c.cumplio; p.resuelta = p.resuelta || e.fecha; }
        break;
      }
      case 'prediccion_borrar':
        d.predicciones = d.predicciones.filter(x => x.id !== e.ref);
        delete d.pasos[`prediccion-${e.ref}`];
        break;
      case 'fantasma': // algo que no compraste, para ver después cómo le fue contra SPY
        if (e.senal) { // anotada sola por el radar: si otro dispositivo ya la anotó, no se repite; borrarla no la trae de vuelta
          const previa = d.senales_radar[e.ticker];
          if (previa && Math.abs(fechas.dias(previa, e.fecha)) < DIAS_ENTRE_SENALES) break;
          d.senales_radar[e.ticker] = e.fecha;
        }
        if (!d.fantasmas.some(f => f.origen === e.origen && f.ticker === e.ticker && f.fecha === e.fecha && f.grupo === e.grupo)) d.fantasmas.push({ origen: e.origen, ticker: e.ticker, fecha: e.fecha, grupo: e.grupo });
        break;
      case 'fantasma_borrar': // toda la cartera (por su clave) o un solo ticker
        d.fantasmas = d.fantasmas.filter(f => claveFantasma(f) !== e.clave || (e.ticker && f.ticker !== e.ticker));
        break;
      case 'fantasma_editar': { // nombre, fecha y tickers de una cartera fantasma
        const i = d.fantasmas.findIndex(f => claveFantasma(f) === e.clave);
        if (i < 0) break;
        const { origen } = d.fantasmas[i];
        const nuevos = [...new Set(e.tickers)].map(ticker => ({ origen, ticker, fecha: e.fecha, grupo: e.grupo || undefined }));
        const resto = d.fantasmas.filter(f => claveFantasma(f) !== e.clave);
        d.fantasmas = [...resto.slice(0, i), ...nuevos, ...resto.slice(i)];
        break;
      }
      case 'referencias': { // con qué se compara cada satélite; vacío vuelve a la predeterminada
        const r = { ...d.referencias };
        for (const [t, x] of Object.entries(e.cambios || {})) { if (x) r[t] = x; else delete r[t]; }
        d.referencias = r;
        break;
      }
      case 'ratio_aceptado': // aceptaste el ratio nuevo que publicó BYMA
        d.ratios_aceptados = { ...d.ratios_aceptados, [e.ticker]: { ratio: e.ratio, anterior: e.anterior, fecha: e.fecha } };
        break;
      case 'supuestos': // lo que cambiaste de data/supuestos.json; restaurar: volver a los originales
        d.supuestos = e.restaurar ? {} : fundir(d.supuestos || {}, e.cambios || {});
        break;
      case 'objetivo': { // una meta de patrimonio con fecha (un evento nuevo con el mismo objetivo la reemplaza)
        const o = { id: e.objetivo_id, nombre: e.nombre, monto_usd: e.monto_usd, fecha: e.fecha };
        d.objetivos = [...(d.objetivos || []).filter(x => x.id !== o.id), o];
        break;
      }
      case 'objetivo_activo': { // objetivo (fracción de LP) de un satélite y si recibe aportes; un evento nuevo reemplaza lo que ese ticker tenía
        const o = { ...d.objetivos_por_activo[e.ticker] };
        if ('objetivo' in e) { if (e.objetivo > 0) o.objetivo = e.objetivo; else delete o.objetivo; }
        if ('recibe_aportes' in e) { if (e.recibe_aportes === false) o.recibe_aportes = false; else delete o.recibe_aportes; }
        d.objetivos_por_activo[e.ticker] = o;
        break;
      }
      case 'objetivo_borrar': d.objetivos = (d.objetivos || []).filter(x => x.id !== e.ref); break;
      case 'resumen_leido': // el último resumen del sábado que marcaste leído
        if (!d.resumen_leido || e.resumen > d.resumen_leido) d.resumen_leido = e.resumen;
        break;
      case 'aporte_extra': d.aporte_extra = { ...d.aporte_extra, ...e.cambios }; break;
      case 'config': Object.assign(d.config, e.cambios); break;
      case 'perfil': Object.assign(d.perfil, e.cambios); break;
      case 'fecha_aporte': { // se busca por monto y fecha original; el índice queda como respaldo para eventos viejos
        const a = (e.usd != null && d.cashflows_externos_usd.find(x => x.usd === e.usd && x.fecha === e.fecha_original)) || d.cashflows_externos_usd[e.indice];
        if (a) { a.fecha = e.fecha; delete a.fecha_estimada; delete a.nota; }
        break;
      }
      case 'importar_lotes': {
        d.lotes_costo = e.lotes;
        const cant = {};
        for (const l of e.lotes) cant[l.ticker] = (cant[l.ticker] || 0) + l.cantidad;
        for (const p of d.posiciones) p.cantidad = cant[p.ticker] || 0;
        for (const t of Object.keys(cant)) if (!d.posiciones.some(p => p.ticker === t)) {
          const l = e.lotes.find(x => x.ticker === t);
          d.posiciones.push({ ticker: t, descripcion: t, tipo: 'cedear', cantidad: cant[t], precio: l.moneda === 'USD' ? l.precio_compra * l.mep_dia : l.precio_compra, moneda_precio: 'ARS', bloque: 'satelite', ticker_subyacente_usa: t });
        }
        d.posiciones = d.posiciones.filter(p => p.cantidad > 1e-9);
        d.meta.fecha_resumen = e.fecha;
        break;
      }
    }
  }
  d.cashflows_externos_usd.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
  return d;
}

function precioDeMercado(p, m) {
  if (!m) return null;
  if (p.tipo === 'fci') {
    const v = m.fci?.precios?.[p.fci_nombre];
    return v ? { precio: v, variacion: 0, viejo: !!m.fci.stale } : null;
  }
  const tabla = { cedear: m.cedears, accion_ar: m.acciones, on: m.ons }[p.tipo];
  const v = tabla?.precios?.[p.ticker];
  return v ? { precio: v[0], variacion: v[1] || 0, viejo: !!tabla.stale } : null;
}

// Los ratios del archivo con los cambios de BYMA que aceptaste. Si el archivo ya cambió, manda el archivo.
function conRatiosAceptados(datos, ratios, mercado) {
  const aceptados = Object.entries(datos.ratios_aceptados || {});
  if (!ratios || !aceptados.length) return { ratios, mercado };
  const out = { ...ratios };
  for (const [t, a] of aceptados) if (out[t] && (Math.abs(out[t].ratio / a.anterior - 1) < 1e-4 || Math.abs(out[t].ratio / a.ratio - 1) < 1e-4)) out[t] = { ...out[t], ratio: a.ratio };
  // lo ya aceptado deja de avisarse y vuelve a tener precio justo
  const cambios = mercado?.ratios_byma?.cambios;
  if (!cambios) return { ratios: out, mercado };
  const pendientes = Object.fromEntries(Object.entries(cambios).filter(([t, [, nuevo]]) => !(out[t] && Math.abs(out[t].ratio / nuevo - 1) < 1e-4)));
  return { ratios: out, mercado: { ...mercado, ratios_byma: { ...mercado.ratios_byma, cambios: pendientes } } };
}

// ---------- dólar: correcciones y canje ----------
export const SALTO_CANJE = 0.02; // puntos de canje de un día al otro que disparan el aviso (igual en tools/alertas.py)

// Cierres cargados a mano para los días en que la fuente vino mal (data/correcciones.json: { dolar: { 'AAAA-MM-DD': { mep, ccl, fuente } } }).
// Se aplican al dólar de hoy (si el día de los precios es uno corregido) y a las series MEP y CCL del histórico.
export function corregirExt(ext) {
  const c = ext.correcciones?.dolar;
  if (!c || !Object.keys(c).length) return ext;
  let { mercado, historico } = ext;
  const hoy = c[mercado?.fx?.dia];
  if (hoy) {
    const { mep_compra, mep_venta, ccl_compra, ccl_venta, desactualizado, ...fx } = mercado.fx;
    mercado = { ...mercado, fx: { ...fx, mep: hoy.mep, ccl: hoy.ccl, fuente: hoy.fuente, stale: false } };
  }
  if (historico?.series) {
    const series = { ...historico.series };
    for (const n of ['MEP', 'CCL']) if (series[n]) series[n] = series[n].map((v, i) => c[historico.fechas[i]]?.[n.toLowerCase()] ?? v);
    historico = { ...historico, series };
  }
  return { ...ext, mercado, historico };
}

// Un registro diario guardado con un dólar que vino mal se rehace con el cierre corregido: lo que está en pesos vale (MEP guardado ÷ MEP bueno)
// veces lo que decía, el dólar cable además acompaña el canje, y lo que está en dólares no cambia. Las proporciones salen de la cartera de `e`,
// valuada con el dólar bueno (el registro no guarda cuánto había en cada moneda). Se toca solo si el MEP o el CCL difieren más de 1% del bueno.
export function corregirRegistro(s, c, e) {
  const lejos = (a, b) => a > 0 && b > 0 && Math.abs(a / b - 1) > 0.01;
  if (!(s?.mep > 0) || !(lejos(s.mep, c.mep) || lejos(s.ccl, c.ccl))) return s;
  // cuánto más (o menos) daba con el dólar guardado cada peso y cada dólar cable
  const pesos = c.mep / s.mep - 1, canje = s.ccl > 0 ? (s.ccl / s.mep) / (c.ccl / c.mep) - 1 : 0;
  const caja = (e.datos.caja?.ARS || 0) / e.mep, cable = (e.datos.caja?.USD_cable || 0) * e.ccl / e.mep;
  const factor = (filtro, conCaja) => {
    const lista = e.posiciones.filter(filtro), total = suma(lista, p => p.valor_usd) + (conCaja ? caja + cable + (e.datos.caja?.USD_MEP || 0) : 0);
    if (!(total > 0)) return 1;
    const enPesos = suma(lista.filter(p => p.moneda !== 'USD'), p => p.valor_usd) + (conCaja ? caja : 0);
    return 1 / (1 + pesos * enPesos / total + (conCaja ? canje * cable / total : 0));
  };
  const r = (v, f) => v == null ? v : Math.round(v * f * 100) / 100;
  return { ...s, t: r(s.t, factor(() => true, true)), lp: r(s.lp, factor(p => p.grupo !== 'emergencia', true)), n: r(s.n, factor(p => p.grupo === 'nucleo')),
    ...(s.x != null ? { x: r(s.x, factor(expuestoAlCanje)) } : {}), mep: c.mep, ccl: c.ccl, corregido: c.fuente || true };
}

// Canje (CCL ÷ MEP − 1) del día anterior a `dia`: con el cierre de ayer que guarda el Action o, si no está, con el último del histórico
// (de no más de 5 días atrás). null si no hay con qué comparar.
export function canjeAnterior(fx, historico, dia) {
  if (fx?.mep_prev > 0 && fx.ccl_prev > 0) return fx.ccl_prev / fx.mep_prev - 1;
  const { MEP, CCL } = historico?.series || {};
  if (!MEP || !CCL) return null;
  for (let i = historico.fechas.length - 1; i >= 0; i--) {
    if (historico.fechas[i] >= dia || !(MEP[i] > 0 && CCL[i] > 0)) continue;
    return fechas.dias(historico.fechas[i], dia) <= 5 ? CCL[i] / MEP[i] - 1 : null;
  }
  return null;
}

// Valúa todo en USD MEP. ext = { mercado, calendario, insiders, historico, ratios, feriados, agenda, … } (cualquiera puede faltar).
export function valuar(datos, ext = {}, hoy = fechas.hoy()) {
  ext = corregirExt(ext);
  const { ratios, mercado: m } = conRatiosAceptados(datos, ext.ratios?.ratios || null, ext.mercado || null);
  const mep = m?.fx?.mep || datos.meta.tc_snapshot.mep;
  const ccl = m?.fx?.ccl || datos.meta.tc_snapshot.cable_usd;
  const cambioMep = m?.fx?.mep_prev ? m.fx.mep / m.fx.mep_prev - 1 : 0;

  const posiciones = datos.posiciones.map(p => {
    const pm = precioDeMercado(p, m);
    const precio = pm ? pm.precio : p.precio;
    const enUSD = p.moneda_precio === 'USD';
    const valor_usd = p.cantidad * precio / (enUSD ? 1 : mep);
    const variacion = pm ? pm.variacion : 0;
    const lotes = datos.lotes_costo.filter(l => l.ticker === p.ticker);
    const costo_usd = suma(lotes, costoLoteUSD);
    return {
      ticker: p.ticker, descripcion: p.descripcion, tipo: p.tipo, bloque: p.bloque, grupo: grupoDe(p.bloque), empresa: empresaDe(p),
      subyacente: p.ticker_subyacente_usa, cantidad: p.cantidad, precio, moneda: p.moneda_precio,
      precio_ars: enUSD ? precio * mep : precio, valor_usd,
      var_dia_usd: valor_usd - valor_usd / (1 + variacion / 100), var_dia_pct: variacion / 100,
      // movimiento del día medido en dólares: se descuenta lo que se movió el MEP (los fondos no tienen variación diaria)
      dia_usd_pct: pm && p.tipo !== 'fci' ? (1 + variacion / 100) / (1 + cambioMep) - 1 : 0,
      costo_usd, pnl_usd: lotes.length ? valor_usd - costo_usd : null, pnl_pct: costo_usd > 0 ? valor_usd / costo_usd - 1 : null,
      precio_de_mercado: !!pm,
    };
  });

  const caja_usd = datos.caja.ARS / mep + datos.caja.USD_MEP + (datos.caja.USD_cable || 0) * ccl / mep;
  const de = g => suma(posiciones.filter(p => p.grupo === g), p => p.valor_usd);
  const total_usd = suma(posiciones, p => p.valor_usd) + caja_usd;
  const emergencia_usd = de('emergencia');
  const lp_usd = total_usd - emergencia_usd;
  const nucleo_usd = de('nucleo'), satelites_usd = de('satelite');
  for (const p of posiciones) p.pct_lp = p.grupo === 'emergencia' ? null : p.valor_usd / lp_usd;

  const pesos_nucleo = {};
  for (const t of Object.keys(datos.nucleo.pesos_internos)) {
    const p = posiciones.find(x => x.ticker === t);
    pesos_nucleo[t] = nucleo_usd ? (p ? p.valor_usd : 0) / nucleo_usd : 0;
  }
  // Gasto de referencia: el promedio real de los últimos tres cierres de mes; si todavía no hay tres, el habitual.
  const cierres = Object.entries(datos.meses || {}).filter(([, m]) => m.origen === 'cierre' && m.gasto > 0).sort().slice(-3).map(([, m]) => m.gasto);
  const gasto_ref = cierres.length >= 3 ? suma(cierres) / cierres.length : datos.perfil.gasto_habitual_mensual_usd;
  // las ON argentinas cuentan como riesgo argentino por su tipo, estén o no marcadas
  const argentina_usd = suma(datos.posiciones.map((p, i) => esRiesgoArgentino(p) ? posiciones[i].valor_usd : 0));
  // lo que pesa cada empresa fuera del núcleo, sumando acciones y bonos (R6); los fondos y la reserva no son una empresa
  const porEmpresa = new Map();
  for (const p of posiciones) if (p.grupo !== 'nucleo' && p.grupo !== 'emergencia' && p.tipo !== 'fci') {
    const x = porEmpresa.get(p.empresa) || { empresa: p.empresa, usd: 0, tickers: [] };
    x.usd += p.valor_usd; x.tickers.push(p.ticker); porEmpresa.set(p.empresa, x);
  }
  const empresas = [...porEmpresa.values()].map(x => ({ ...x, pct_lp: x.usd / lp_usd })).sort((a, b) => b.usd - a.usd);
  const invertible_usd = total_usd - datos.emergencia.meses_min * datos.perfil.gasto_habitual_mensual_usd;
  const var_dia_usd = suma(posiciones, p => p.var_dia_usd);
  // si solo el MEP o el CCL quedaron con el último válido, se dice cuál
  const viejos = m ? ['fx', 'cedears', 'acciones', 'ons', 'fci'].filter(k => m[k]?.stale)
    .flatMap(k => k === 'fx' && m.fx.desactualizado ? Object.keys(m.fx.desactualizado).map(x => x.toUpperCase()) : [k]) : [];
  const canje_prev = m?.fx ? canjeAnterior(m.fx, ext.historico, m.fx.dia || hoy) : null;
  // registros diarios guardados con un dólar mal (data/correcciones.json)
  const malos = Object.entries(ext.correcciones?.dolar || {}).filter(([f]) => datos.snapshots?.[f]);
  if (malos.length) {
    const cartera = { datos, posiciones, mep, ccl }, rehechos = malos.map(([f, c]) => [f, corregirRegistro(datos.snapshots[f], c, cartera)]);
    datos = { ...datos, snapshots: { ...datos.snapshots, ...Object.fromEntries(rehechos) } };
  }

  return {
    hoy, datos, mep, ccl, posiciones, caja_usd, total_usd, total_ars: total_usd * mep,
    emergencia_usd, lp_usd, nucleo_usd, satelites_usd, renta_fija_usd: de('renta_fija'),
    nucleo_lp: nucleo_usd / lp_usd, satelites_lp: satelites_usd / lp_usd, renta_fija_lp: de('renta_fija') / lp_usd, empresas,
    meses_emergencia: emergencia_usd / gasto_ref, gasto_ref,
    // Riesgo argentino sobre el patrimonio invertible (total menos la emergencia mínima)
    argentina_usd, invertible_usd, argentina_pct: invertible_usd > 0 ? argentina_usd / invertible_usd : 0,
    cambio_mep: cambioMep, canje_prev, cambio_canje: canje_prev == null ? 0 : ccl / mep - 1 - canje_prev,
    tesis_activas: posiciones.filter(p => p.grupo === 'satelite').length,
    pesos_nucleo, var_dia_usd, var_dia_pct: total_usd - var_dia_usd ? var_dia_usd / (total_usd - var_dia_usd) : 0,
    precios: { origen: m ? 'mercado' : 'archivo', generado: m?.generado || null, fecha_archivo: datos.meta.fecha_snapshot, viejos, fecha_fci: m?.fci?.fecha || null },
    fecha_resumen: datos.meta.fecha_resumen || datos.meta.fecha_snapshot,
    mercado: m, calendario: ext.calendario || { flujos: [] }, insiders: ext.insiders || { filas: [] }, historico: ext.historico || null,
    ratios, ratios_fecha: ext.ratios?.fecha || null,
    argentina: ext.argentina || null, clima: ext.clima || null, largo_plazo: ext.largoPlazo || null, supuestos: ext.supuestos || null,
    // balances y dividendos de lo que seguís, y eventos con fecha fija
    agenda: ext.agenda || null, eventos_fijos: ext.eventosFijos || null,
    // noticias de lo que seguís (SEC y Google News), con su clasificación
    noticias: ext.noticias || null, ia_uso: ext.iaUso || null, directivos: ext.directivos || null, resumen: ext.resumen || null,
    semaforo_dias: ext.semaforo?.dias || null,
    // calendario de mercado: EE.UU. y BYMA, más los feriados argentinos que guarda el Action
    feriados: ext.feriados || ext.feriadosAr ? { ...ext.feriados, argentina: ext.feriadosAr || null } : null,
  };
}

// Valores del día para guardar como snapshot (un punto por día en que se abre la app).
// x = lo que está en CEDEARs y acciones locales (lo que se mueve con el canje).
export const snapshotDe = e => {
  const r = v => Math.round(v * 100) / 100;
  // ronda 9: la cuotaparte de cada fondo ese día (`f`), para que el interés de los fondos en pesos no parezca plata sin explicar
  const fondos = Object.fromEntries((e.posiciones || []).filter(p => p.tipo === 'fci' && p.precio > 0).map(p => [p.ticker, p.precio]));
  return { t: r(e.total_usd), lp: r(e.lp_usd), n: r(e.nucleo_usd), x: r(suma((e.posiciones || []).filter(expuestoAlCanje), p => p.valor_usd)), mep: e.mep, ccl: e.ccl,
    ...(Object.keys(fondos).length ? { f: fondos } : {}) };
};

// Rehace el registro de un día en el que se cargó un movimiento después de guardarlo, de la forma más simple: se le suma lo que el movimiento
// agrega ese día, a los precios de ese día (lo que se compró vale lo que costó). Un aporte suma su monto al total y al largo plazo y sus compras
// al núcleo y a lo expuesto al canje; un retiro lo resta. Una compra con la plata de la caja mueve caja → papeles (solo el núcleo y lo expuesto).
export function registroConMovimiento(snap, ev, grupoDe, expuesto = () => false) {
  const r = v => Math.round(v * 100) / 100, out = { ...snap };
  const compras = (ev.compras || []).map(c => ({ ticker: c.ticker, usd: arsDe(c, ev.mep) / ev.mep }));
  if (ev.tipo === 'aporte' || ev.tipo === 'compra') {
    if (ev.tipo === 'aporte') { out.t = r(out.t + ev.usd); out.lp = r(out.lp + ev.usd); }
    out.n = r((out.n || 0) + suma(compras.filter(c => grupoDe(c.ticker) === 'nucleo'), c => c.usd));
    if (out.x != null) out.x = r(out.x + suma(compras.filter(c => expuesto(c.ticker)), c => c.usd));
  } else if (ev.tipo === 'retiro') {
    const usd = Math.abs(ev.usd);
    out.t = r(out.t - usd); if (ev.de !== 'reserva') out.lp = r(out.lp - usd);
  }
  return out;
}

// Dólar MEP de mercado de un día, de la serie diaria del histórico (null si ese día no está).
export function mepDeMercado(historico, fecha) {
  const i = historico?.fechas?.indexOf(fecha);
  const v = i >= 0 ? historico.series?.MEP?.[i] : null;
  return v > 0 ? v : null;
}

// El primer registro diario (el del resumen base): los precios son los del archivo, pero el dólar es el MEP de mercado de ese día y no el que
// puso el broker en el resumen (1.580,90 contra 1.549,95 el 05/11/2026). Sin MEP de ese día en el histórico, queda el del resumen.
export function registroBase(base, historico) {
  const limpio = clon(base); limpio.eventos = [];
  const mep = mepDeMercado(historico, base.meta.fecha_snapshot);
  if (mep) limpio.meta = { ...limpio.meta, tc_snapshot: { ...limpio.meta.tc_snapshot, mep } };
  return snapshotDe(valuar(aplicarEventos(limpio), {}, base.meta.fecha_snapshot));
}

// ¿Los precios de este estado son de su propio día? Solo entonces se guarda el registro del día: con los de ayer (un sábado, o antes de que el
// Action corra) el punto quedaría con la fecha de hoy y los precios de otro día.
export const preciosDelDia = e => e.precios?.origen === 'mercado' && !!e.precios.generado && fechas.deMomento(e.precios.generado) === e.hoy;

// Totales por grupo para el anillo de Cartera.
export function porGrupo(e) {
  const g = {};
  for (const p of e.posiciones) g[p.grupo] = (g[p.grupo] || 0) + p.valor_usd;
  g.caja = e.caja_usd;
  return ['nucleo', 'satelite', 'renta_fija', 'emergencia', 'caja'].map(k => ({ clave: k, nombre: NOMBRE_GRUPO[k], usd: g[k] || 0, pct: (g[k] || 0) / e.total_usd,
    // núcleo, satélites y renta fija se miden siempre contra el largo plazo (la reserva de emergencia queda afuera)
    pct_lp: k === 'emergencia' ? null : (g[k] || 0) / e.lp_usd }));
}
