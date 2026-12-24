// Cálculos financieros puros: costo de lotes, XIRR y benchmark simulado.
import { fechas, suma } from './util.js';
import { diaByma } from './precios.js';

// Acciones argentinas que cotizan como ADR en EE.UU. con otro ticker. OpenInsider y la SEC usan el del ADR.
export const ADR_DE_LOCAL = {
  PAMP: 'PAM', YPFD: 'YPF', TGSU2: 'TGS', TECO2: 'TEO', CRES: 'CRESY', IRSA: 'IRS',
  GGAL: 'GGAL', BMA: 'BMA', BBAR: 'BBAR', SUPV: 'SUPV', CEPU: 'CEPU', EDN: 'EDN', LOMA: 'LOMA',
};


// Costo de un lote en USD al MEP del día de compra, gastos incluidos (los gastos siempre vienen en ARS).
export function costoLoteUSD(l) {
  const bruto = l.cantidad * l.precio_compra;
  const gastos = l.gastos || 0;
  return l.moneda === 'USD' ? bruto + gastos / l.mep_dia : (bruto + gastos) / l.mep_dia;
}

// Costo de entrada de un lote como fracción del monto operado (para C1). null si no hubo gastos.
export function costoEntradaLote(l) {
  const bruto = l.cantidad * l.precio_compra;
  if (!l.gastos || !bruto) return null;
  return (l.gastos / (l.moneda === 'USD' ? l.mep_dia : 1)) / bruto;
}

// XIRR: flujos [{fecha, monto}] con aportes negativos y el valor final positivo. Devuelve tasa anual o null.
export function xirr(flujos) {
  if (flujos.length < 2 || !flujos.some(f => f.monto > 0) || !flujos.some(f => f.monto < 0)) return null;
  const t0 = flujos.reduce((m, f) => f.fecha < m ? f.fecha : m, flujos[0].fecha);
  const pts = flujos.map(f => ({ a: fechas.dias(t0, f.fecha) / 365, m: f.monto }));
  const van = r => suma(pts, p => p.m / Math.pow(1 + r, p.a));
  let lo = -0.99, hi = 10;
  if (van(lo) * van(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (van(lo) * van(mid) <= 0) hi = mid; else lo = mid;
    if (hi - lo < 1e-9) break;
  }
  return (lo + hi) / 2;
}

// Índice del primer día hábil >= fecha (compras) o del último <= fecha (valuación). -1 si no hay.
function indice(hist, fecha, modo) {
  const f = hist.fechas;
  let lo = 0, hi = f.length - 1, r = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (modo === 'compra') { if (f[mid] >= fecha) { r = mid; hi = mid - 1; } else lo = mid + 1; }
    else { if (f[mid] <= fecha) { r = mid; lo = mid + 1; } else hi = mid - 1; }
  }
  return r;
}

// ---------- Series del histórico ----------
// MEP y CCL son dólares, no activos (además, CCL es el ticker de Carnival): nunca se usan como precio de algo.
const SERIES_DE_DOLAR = ['MEP', 'CCL'];
export const serieDe = (hist, t) => (t && !SERIES_DE_DOLAR.includes(t) ? hist?.series?.[t] || null : null);

// Volatilidad diaria reciente de una serie (promedio móvil exponencial, λ), con los datos anteriores a `hasta`.
// El mismo cálculo que tools/alertas.py. null si hay menos de `minimo` rendimientos.
export function volatilidadReciente(hist, serie, hasta, lambda = 0.94, minimo = 40) {
  const s = serie === 'MEP' ? hist?.series?.MEP : serieDe(hist, serie);
  if (!s) return null;
  const precios = s.filter((v, i) => v > 0 && hist.fechas[i] < hasta);
  const rend = precios.slice(1).map((v, i) => v / precios[i] - 1);
  if (rend.length < minimo) return null;
  const primeros = rend.slice(0, 20);
  let varianza = suma(primeros, r => r * r) / primeros.length;
  for (const r of rend.slice(20)) varianza = lambda * varianza + (1 - lambda) * r * r;
  return Math.sqrt(varianza);
}

// ---------- Canje ----------
// El canje es la diferencia entre el dólar contado con liqui (CCL) y el dólar MEP. Los CEDEARs y las acciones
// locales siguen al CCL: valuados en dólares MEP, suben o bajan con el canje aunque el activo no se mueva.
export const expuestoAlCanje = p => p.tipo === 'cedear' || p.tipo === 'accion_ar';

// Devuelve canje(fecha) = CCL ÷ MEP de ese día (si falta, el último anterior; antes del primer dato, el primero),
// o null si no hay ningún dato. Fuentes: el histórico, los registros diarios de la app y los precios de hoy.
export function canjeDe(estado) {
  const dias = new Map(), hist = estado.historico, mep = hist?.series?.MEP, ccl = hist?.series?.CCL;
  if (mep && ccl) hist.fechas.forEach((f, i) => { if (mep[i] > 0 && ccl[i] > 0) dias.set(f, ccl[i] / mep[i]); });
  for (const [f, s] of Object.entries(estado.datos?.snapshots || {})) if (s.mep > 0 && s.ccl > 0) dias.set(f, s.ccl / s.mep);
  if (estado.precios?.origen === 'mercado' && estado.mep > 0 && estado.ccl > 0) dias.set(estado.hoy, estado.ccl / estado.mep);
  if (!dias.size) return null;
  const fs = [...dias.keys()].sort();
  return fecha => {
    let lo = 0, hi = fs.length - 1, r = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (fs[mid] <= fecha) { r = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return dias.get(fs[r]);
  };
}

// Simula invertir cada aporte en una canasta fija (pesos {ticker: fracción}) sin rebalanceo. Cada aporte se compra
// al cierre del primer día hábil desde su fecha y cuenta desde ese día (un aporte de sábado entra el lunes).
// Con `canje` (de canjeDe) la canasta se compra con CEDEARs: cada precio vale subyacente × (CCL ÷ MEP) del día.
// Devuelve una función valorEn(fecha) → USD, con .flujos: los aportes en la fecha en que entran; null si falta historia.
export function simularBenchmark(aportes, hist, pesos, canje = null) {
  if (!hist?.fechas?.length) return null;
  const compras = [], flujos = [];
  for (const a of aportes) {
    // `inicial`: el valor con el que arranca un período: entra ese mismo día, al último precio hasta esa fecha (no al del próximo día hábil)
    let i = indice(hist, a.fecha, a.inicial ? 'valuacion' : 'compra');
    if (i < 0) i = a.inicial ? 0 : hist.fechas.length - 1;
    const entra = a.inicial || !(hist.fechas[i] > a.fecha) ? a.fecha : hist.fechas[i];
    flujos.push({ fecha: entra, usd: a.usd, ...(a.inicial ? { inicial: true } : {}) });
    for (const [t, w] of Object.entries(pesos)) {
      const serie = serieDe(hist, t);
      if (!serie) return null;
      compras.push({ fecha: entra, t, unidades: a.usd * w / (serie[i] * (canje ? canje(entra) : 1)) });
    }
  }
  const valorEn = fecha => {
    const i = indice(hist, fecha, 'valuacion');
    if (i < 0) return 0;
    return suma(compras, c => c.fecha <= fecha ? c.unidades * hist.series[c.t][i] : 0) * (canje ? canje(fecha) : 1);
  };
  valorEn.flujos = flujos;
  return valorEn;
}

const canastas = pesosNucleo => [['SPY', { SPY: 1 }], ['Núcleo ' + Object.values(pesosNucleo).map(w => Math.round(w * 100)).join('/'), pesosNucleo]];

// SPY y el núcleo simulados con unos flujos dados, como si se compraran con CEDEARs.
// [{ nombre, valorEn, activos }]: `activos` es la misma simulación sin canje (null si no hay datos del canje).
export function benchmarks(estado, flujos) {
  const canje = canjeDe(estado);
  return canastas(estado.datos.nucleo.pesos_internos)
    .map(([nombre, pesos]) => {
      const valorEn = simularBenchmark(flujos, estado.historico, pesos, canje);
      return valorEn && { nombre, valorEn, activos: canje ? simularBenchmark(flujos, estado.historico, pesos) : null };
    })
    .filter(Boolean);
}

// Ronda 8: SPY y el núcleo ideal de un período arrancan con lo mismo que tu cartera (lo que valía al arrancar) y reciben los mismos flujos
// del período. Si el período arranca en cero (Desde el inicio, o un Año que empieza con tus datos) reciben todos los flujos, el primero incluido.
// Es la misma regla del puente de Mes ("tenías → pusiste"): así la comparación con SPY parte del mismo punto.
export function benchmarksDelPeriodo(estado, historia, per) {
  const todos = historia.puntos;
  if (!todos.length) return [];
  const k = inicioDelPeriodo(todos.map(p => p.f), estado.hoy, per, todos.map(p => !!p.rec)), f0 = todos[k].f, inicio = per === 'mes' ? estado.hoy.slice(0, 7) + '-01' : estado.hoy.slice(0, 4) + '-01-01';
  const cero = per === 'todo' || (k === 0 && f0 >= inicio);
  // Ronda 9: con tus mismos aportes, los que cargaste (sin las compras sin aporte, que el tablero estima): como "pusiste" y como Cartera y Contador.
  const cargados = historia.flujos.filter(a => !a.implicito);
  const flujos = cero ? cargados : [{ fecha: f0, usd: todos[k].v, inicial: true }, ...aportesDelPeriodo(historia, f0)];
  return benchmarks(estado, flujos);
}

// Resumen de rendimiento: XIRR de la cartera y de los benchmarks con los mismos aportes en las mismas fechas.
// Factor para llevar dólares de un mes a dólares del último mes con IPC de EE.UU. publicado.
// meses = { 'AAAA-MM': índice }. Si el mes no está, usa el anterior más cercano; si es posterior al último, 1.
export function deflactor(meses) {
  const claves = Object.keys(meses || {}).filter(k => meses[k] > 0).sort();
  if (claves.length < 2) return null;
  const ultimo = claves[claves.length - 1], base = meses[ultimo];
  const factor = fecha => {
    const m = fecha.slice(0, 7);
    if (m >= ultimo) return 1;
    let k = null;
    for (const c of claves) { if (c <= m) k = c; else break; }
    return base / meses[k ?? claves[0]];
  };
  return { factor, ultimo };
}

export function rendimiento(estado) {
  const aportes = estado.datos.cashflows_externos_usd;
  const hoy = estado.hoy;
  const flujos = aportes.map(a => ({ fecha: a.fecha, monto: -a.usd }));
  const aportado = suma(aportes, a => a.usd);
  // Rendimiento real: cada aporte se pasa a dólares de hoy con el IPC de EE.UU. y se recalcula la tasa.
  const def = deflactor(estado.mercado?.cpi_usa?.meses);
  const flujosReales = def ? aportes.map(a => ({ fecha: a.fecha, monto: -a.usd * def.factor(a.fecha) })) : null;
  const fila = (nombre, valor) => ({
    nombre, valor, aportado, ganancia: valor - aportado,
    xirr: xirr([...flujos, { fecha: hoy, monto: valor }]),
    xirr_real: flujosReales ? xirr([...flujosReales, { fecha: hoy, monto: valor }]) : null,
  });
  const primero = aportes[0]?.fecha;
  const out = {
    aportado, cartera: fila('Tu cartera', estado.total_usd), benchmarks: [], valorEn: {},
    inflacion: def && primero ? { hasta: def.ultimo, desde: primero.slice(0, 7), acumulada: def.factor(primero) - 1 } : null,
  };
  for (const b of benchmarks(estado, aportes)) {
    out.benchmarks.push(fila(b.nombre, b.valorEn(hoy)));
    out.valorEn[b.nombre] = b.valorEn;
  }
  return out;
}

// Rendimiento acumulado "por tiempo" (TWR): encadena la variación entre cada par de fechas
// descontando los aportes que entraron en el medio, así un aporte no se confunde con ganancia.
// Dentro de cada tramo pondera el aporte por los días que estuvo invertido (Dietz modificado):
// con un punto por día casi no importa; sirve cuando pasan varios días sin abrir el tablero.
// puntos: [{ f, v }] ordenados; aportes: [{ fecha, usd }]. Devuelve el % acumulado en cada fecha (0 en la primera).
export function curvaPorcentual(puntos, aportes) {
  const out = [];
  let indice = 1;
  puntos.forEach((p, i) => {
    if (i > 0) {
      const ant = puntos[i - 1], largo = Math.max(1, fechas.dias(ant.f, p.f));
      const tramo = aportes.filter(a => a.fecha > ant.f && a.fecha <= p.f);
      const flujo = suma(tramo, a => a.usd);
      const ponderado = suma(tramo, a => a.usd * fechas.dias(a.fecha, p.f) / largo);
      const capital = ant.v + ponderado;
      if (ant.v > 0 && capital > 0 && p.v != null) indice *= 1 + (p.v - ant.v - flujo) / capital;
    }
    out.push(indice - 1);
  });
  return out;
}

// Los flujos de plata (aportes y retiros) en la fecha en que aparecen en los registros diarios: un aporte con compras cargado con
// fecha anterior cuenta el día en que se cargó, que es cuando cambian las tenencias; los demás, en su fecha. Un retiro es un flujo
// negativo: cuenta igual que un aporte, con el signo cambiado.
export function flujosVisibles(estado) {
  const d = estado.datos;
  // En los registros diarios un aporte aparece el día en que se cargó en la app si se cargó con fecha anterior.
  const eventos = d.eventos || [], momentos = new Map(eventos.filter(e => e.tipo === 'aporte' && e.ts).map(e => [e.id, e.ts]));
  // Ronda 9: una edición (anular + el aporte nuevo, en la misma tanda) conserva el momento en que se cargó el original: si no, el aporte
  // "aparecería" el día de la edición y los registros de en medio quedarían corridos.
  for (const an of eventos.filter(e => e.tipo === 'anular' && e.ts && momentos.has(e.ref))) {
    const tanda = an.ts.slice(0, -4), original = momentos.get(an.ref);
    for (const r of eventos) if (r.tipo === 'aporte' && r.id !== an.ref && r.ts?.slice(0, -4) === tanda && original < momentos.get(r.id)) momentos.set(r.id, original);
  }
  // Un aporte que ya se sumó a los registros de su fecha en adelante (al cargarlo se rehicieron, ver app.js) cuenta en su fecha.
  const rehechos = new Set(Object.values(d.snapshots || {}).flatMap(s => s.con || []));
  return (d.cashflows_externos_usd || []).map(a => {
    if (a.evento && rehechos.has(a.evento)) return { fecha: a.fecha, usd: a.usd };
    const ts = a.evento && momentos.get(a.evento), cargado = ts ? fechas.deMomento(ts) : null;
    return { fecha: cargado && cargado > a.fecha ? cargado : a.fecha, usd: a.usd };
  });
}

// ---------- Historia de tu cartera ----------
// Antes del primer registro diario no hay valores guardados: se estiman con los lotes que tenés hoy, cada uno
// desde su fecha de compra, valuados con el precio histórico de su subyacente en EE.UU. (escalado para que hoy
// dé el valor real) o, si no hay serie (ON, FCI), en línea recta entre lo que costó y lo que vale hoy. Se suma
// la caja estimada: aportes, cupones, dividendos y resultados de ventas cargados, menos lo que costaron las compras
// (si una compra no tiene plata cargada que la cubra, se toma como aporte implícito; un aporte cargado después la reemplaza).
// Devuelve { puntos: [{ f, v, rec }], indice, ganancia, indiceCanje, flujos, cierre }:
//   indice/ganancia: factor y USD acumulados (los aportes no cuentan como ganancia);
//   indiceCanje: cuánto de ese factor se debe al canje (null sin datos): en cada tramo, la parte de la cartera
//                en CEDEARs y acciones locales por lo que se movió CCL ÷ MEP;
//   gananciaCanje: lo mismo en dólares acumulados (esa parte del valor de partida de cada tramo × lo que se movió el canje);
//                lo que queda de `ganancia` es lo que se debe al precio de tus papeles;
//   entradas: la plata que el encadenado descontó de la ganancia, con su fecha: [{ f, usd }] (negativa si salió);
//   flujos: aportes cargados en su fecha + implícitos (negativos cuando un aporte posterior los reemplaza);
//   cierre: lo estimado contra el primer registro diario, para avisar si no coinciden.
export function historiaCartera(estado) {
  const d = estado.datos, hoy = estado.hoy;
  const snaps = Object.entries(d.snapshots || {}).sort().map(([f, s]) => ({ f, v: s.t }));
  const primero = snaps.length ? snaps[0].f : hoy;
  const aportes = d.cashflows_externos_usd || [];
  const visibles = flujosVisibles(estado);
  const canje = canjeDe(estado);
  const rec = reconstruir(estado, primero, canje);

  const puntos = [], indice = [], ganancia = [], indiceCanje = [], gananciaCanje = [], entradas = [];
  let I = 1, G = 0, C = 1, GC = 0;
  // Parte del valor expuesta al canje (w) entre dos fechas: cuánto sumó o restó, como factor (C) y en dólares (GC, sobre el valor de partida v).
  const sumarCanje = (w, desde, hasta, v) => { if (canje && w > 0) { const x = canje(hasta) / canje(desde) - 1; C *= 1 + w * x; GC += v * w * x; } };
  if (rec) {
    rec.puntos.forEach((p, k) => {
      if (k > 0) {
        const ant = rec.puntos[k - 1];
        if (ant.v > 0) {
          I *= (p.v - p.entra) / ant.v; G += p.v - ant.v - p.entra; sumarCanje(ant.x / ant.v, ant.f, p.f, ant.v);
          if (p.entra) entradas.push({ f: p.f, usd: p.entra });
        }
      }
      if (p.f < primero) { puntos.push({ f: p.f, v: p.v, rec: true }); indice.push(I); ganancia.push(G); indiceCanje.push(C); gananciaCanje.push(GC); }
    });
  }
  const parte = canje ? parteExpuesta(estado, snaps, canje) : () => 0;
  // Registros diarios: Dietz modificado con los aportes, como curvaPorcentual.
  snaps.forEach((p, k) => {
    if (k > 0) {
      const ant = snaps[k - 1], largo = Math.max(1, fechas.dias(ant.f, p.f));
      const tramo = visibles.filter(a => a.fecha > ant.f && a.fecha <= p.f);
      const flujo = suma(tramo, a => a.usd), pond = suma(tramo, a => a.usd * fechas.dias(a.fecha, p.f) / largo);
      if (ant.v > 0 && ant.v + pond > 0) {
        I *= 1 + (p.v - ant.v - flujo) / (ant.v + pond); G += p.v - ant.v - flujo; sumarCanje(parte(ant.f), ant.f, p.f, ant.v);
        for (const a of tramo) entradas.push({ f: a.fecha, usd: a.usd });
      }
    }
    puntos.push({ f: p.f, v: p.v, rec: false }); indice.push(I); ganancia.push(G); indiceCanje.push(C); gananciaCanje.push(GC);
  });
  const flujos = [...aportes.map(a => ({ fecha: a.fecha, usd: a.usd })), ...(rec ? rec.implicitos : [])]
    .sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
  const fin = rec?.puntos[rec.puntos.length - 1];
  const cierre = rec && snaps.length ? { fecha: primero, estimado: fin.v, registrado: snaps[0].v } : null;
  return { puntos, indice, ganancia, indiceCanje: canje ? indiceCanje : null, gananciaCanje: canje ? gananciaCanje : null, entradas, flujos, cierre };
}

// La plata promedio del período: lo que valía al arrancar más cada entrada ponderada por los días que estuvo adentro
// (Dietz modificado, sobre todo el período). Una salida (un retiro) resta por los días que ya no estuvo. Con ella, la ganancia
// en dólares y el porcentaje "de tu plata" siempre tienen el mismo signo mientras la plata promedio sea positiva.
// Devuelve null si el período no tiene dos puntos o si la plata promedio no es positiva (con retiros enormes puede pasar).
export function plataPromedio(historia, k = 0, hasta = historia.puntos.length - 1) {
  const p = historia.puntos;
  if (hasta - k < 1 || !p[k]) return null;
  const f0 = p[k].f, fin = p[hasta].f, D = Math.max(1, fechas.dias(f0, fin));
  const plata = p[k].v + suma(historia.entradas.filter(a => a.f > f0 && a.f <= fin), a => a.usd * (D - fechas.dias(f0, a.f)) / D);
  return plata > 0 ? plata : null;
}

// La ganancia de un tramo sobre la plata que tenías (la plata promedio del tramo). null si no hay plata o es cero.
export const rendimientoSobrePlata = (ganancia, plata) => plata > 0 ? ganancia / plata : null;

// Los aportes cargados de un período que arranca después del primer día (los posteriores a f0), sin la parte que ya estaba adentro al arrancar:
// una compra anterior a f0 sin su aporte se toma como implícita y ya está en "lo que tenías"; si el aporte figura después (fecha estimada), esa
// plata no se cuenta de nuevo como puesta. Cada uno: { fecha, usd } (ya descontado; `yaAdentro`, lo que se le sacó).
export function aportesDelPeriodo(historia, f0, fin = '9999-12-31') {
  const antes = suma(historia.flujos.filter(a => a.implicito && a.fecha <= f0), a => a.usd);
  const devuelto = -suma(historia.flujos.filter(a => a.implicito && a.usd < 0 && a.fecha > f0 && a.fecha <= fin), a => a.usd);
  let resto = Math.max(0, Math.min(antes, devuelto));
  return historia.flujos.filter(a => !a.implicito && a.fecha > f0 && a.fecha <= fin).map(a => {
    const saca = Math.min(resto, Math.max(0, a.usd));
    resto -= saca;
    return saca > 0 ? { ...a, usd: a.usd - saca, yaAdentro: saca } : a;
  });
}

// Los tramos de la historia desde el punto k: uno por cada par de registros (`porMes` false) o uno por mes (true, cada mes cierra en su último
// registro). Los tramos se pegan sin huecos: la suma de la ganancia y de lo que entró es la del período entero.
// Cada tramo: { desde, f, valia (al arrancar), valor (al cerrar), entro (negativo si salió), ganancia, capital (plata promedio del tramo, Dietz modificado),
//   rend (ganancia ÷ capital: el mismo "de tu plata" de la frase, para ese tramo), estimado (alguno de sus extremos es anterior al primer registro diario),
//   salto (lo que cambió el valor sin ser ganancia ni plata que entró: solo el tramo que cruza el primer registro diario, entre lo estimado y lo registrado) }.
export function tramosHistoria(historia, k = 0, porMes = false) {
  const p = historia.puntos, cortes = [];
  for (let i = k + 1; i < p.length; i++) if (!porMes || i === p.length - 1 || p[i + 1].f.slice(0, 7) !== p[i].f.slice(0, 7)) cortes.push(i);
  let desde = k;
  return cortes.map(i => {
    const a = p[desde], b = p[i], D = Math.max(1, fechas.dias(a.f, b.f));
    const flujos = historia.entradas.filter(x => x.f > a.f && x.f <= b.f), entro = suma(flujos, x => x.usd);
    const ganancia = historia.ganancia[i] - historia.ganancia[desde];
    const capital = a.v + suma(flujos, x => x.usd * (D - fechas.dias(a.f, x.f)) / D);
    const salto = b.v - a.v - entro - ganancia;
    desde = i;
    return { desde: a.f, f: b.f, valia: a.v, valor: b.v, entro, ganancia, capital: capital > 0 ? capital : null, rend: rendimientoSobrePlata(ganancia, capital), estimado: !!(a.rec || b.rec), salto: Math.abs(salto) > 0.5 ? salto : 0 };
  });
}

// ---------- Saltos que los precios no explican ----------
// Entre dos registros diarios seguidos, el valor cambió: parte lo explican los precios (lo que tenías en el registro anterior, valuado a los
// precios de los dos días, con el histórico y las cotizaciones guardadas), parte la plata que entró o salió (aportes y retiros ya cargados) y parte
// lo cobrado (dividendos y cupones). Lo que queda sin explicar es un salto: probablemente un retiro (o un aporte) sin cargar.
// Es un salto si la diferencia pasa de `minimoUsd` y del `minimoPct` del valor anterior. Devuelve, de mayor a menor, [{ desde, f, usd (con signo), cambio, precio,
// cobrado, flujo, valorAntes }]. Límites: lo que se vendió entre los dos registros ya no figura en los lotes (su variación de precio no se explica), y la
// caja en pesos no se valúa: con mucho de eso, un salto puede ser falso y alcanza con tocar "Fue otra cosa".
// Ronda 8.1: un registro diario tomado un día sin rueda de BYMA (fin de semana o feriado argentino) tiene los precios en pesos y el MEP del último día hábil,
// mientras que el histórico de EE.UU. sí se movió: no es punta de un tramo. Se compara el registro hábil anterior con el siguiente. `calendario`: estado.feriados.
export const sinRuedaByma = (calendario, f) => { const d = new Date(f + 'T12:00:00Z').getUTCDay(); return d === 0 || d === 6 || !!diaByma(calendario, f).sinRueda; };

// Dos saltos seguidos de signo contrario que, juntos, no pasan el umbral son un solo tramo que se compensa (los precios en pesos se pusieron al día de golpe,
// el dólar se movió): no se avisa ninguno. Si juntos sí pasan, se avisan los dos.
export function saltosDeHistoria(estado, { minimoUsd = 100, minimoPct = 0.02 } = {}) {
  const d = estado.datos, calendario = estado.feriados;
  const regs = Object.entries(d.snapshots || {}).filter(([f, s]) => s.t > 0 && !sinRuedaByma(calendario, f)).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([f, s]) => ({ f, v: s.t }));
  const explicado = explicadoPorPrecios(estado);
  if (regs.length < 2 || !explicado) return [];
  const flujos = flujosVisibles(estado), cobros = (d.cobros || []).filter(c => c.clase !== 'amortizacion');
  const tramo = (A, B) => {
    const flujo = suma(flujos.filter(a => a.fecha > A.f && a.fecha <= B.f), a => a.usd);
    const cobrado = suma(cobros.filter(c => c.fecha > A.f && c.fecha <= B.f), c => c.usd || 0);
    const precio = explicado(A.f, B.f), cambio = B.v - A.v, sin = cambio - flujo - precio - cobrado;
    return { desde: A.f, f: B.f, usd: sin, cambio, precio, cobrado, flujo, valorAntes: A.v };
  };
  const pasa = t => Math.abs(t.usd) > minimoUsd && Math.abs(t.usd) > minimoPct * t.valorAntes;
  const tramos = [];
  for (let k = 1; k < regs.length; k++) tramos.push(tramo(regs[k - 1], regs[k]));
  const saltos = [];
  for (let k = 0; k < tramos.length; k++) {
    const t = tramos[k], sig = tramos[k + 1];
    if (!pasa(t)) continue;
    if (sig && pasa(sig) && Math.sign(sig.usd) !== Math.sign(t.usd) && !pasa(tramo(regs[k], regs[k + 2]))) { k++; continue; }
    saltos.push(t);
  }
  return saltos.sort((a, b) => Math.abs(b.usd) - Math.abs(a.usd));
}

// Cuánto cambió, por los precios, el valor de lo que tenías en la fecha `desde` entre `desde` y `hasta` (en dólares): los lotes de esa fecha, valuados con el
// histórico de precios escalado a lo que valen hoy (el mismo que usa la historia estimada). null si no hay histórico de precios.
// Ronda 8: lo que está en pesos y no tiene serie de precios (los fondos de la reserva, la renta fija en pesos y la caja en pesos) no cambia en pesos:
// su valor en dólares de cada día es lo mismo dividido por el MEP de ese día (el del registro diario; si falta, el del histórico). Así una baja del
// MEP del 5% con la reserva en pesos no parece un retiro.
// (una ON cotizada en pesos pero atada al dólar no entra: su valor en dólares no depende del MEP)
const enPesosSinSerie = p => p && p.moneda === 'ARS' && (p.tipo === 'fci' || (p.grupo === 'renta_fija' && p.tipo !== 'on'));
export function explicadoPorPrecios(estado) {
  const d = estado.datos, hist = estado.historico;
  if (!hist?.fechas?.length) return null;
  const canje = canjeDe(estado), iHoy = indice(hist, estado.hoy, 'valuacion');
  const lotes = (d.lotes_costo || []).filter(l => l.fecha_compra && l.cantidad > 0);
  const posDe = t => estado.posiciones.find(x => x.ticker === t);
  const enPesos = lotes.map(l => enPesosSinSerie(posDe(l.ticker)));
  const precios = lotes.map((l, j) => enPesos[j] ? null : precioLote(estado, l, iHoy, undefined, canje));
  const guardados = d.snapshots || {}, serie = hist.series?.MEP;
  const mepDe = f => {
    if (f >= estado.hoy && estado.precios?.origen === 'mercado' && estado.mep > 0) return estado.mep;
    if (guardados[f]?.mep > 0) return guardados[f].mep;
    const i = indice(hist, f, 'valuacion');
    return serie && i >= 0 && serie[i] > 0 ? serie[i] : estado.mep;
  };
  const pesosDeLote = lotes.map((l, j) => { const p = enPesos[j] ? posDe(l.ticker) : null; return p && p.cantidad > 0 ? l.cantidad * p.valor_usd * estado.mep / p.cantidad : 0; });
  // Ronda 9: un fondo en pesos crece por su cuotaparte (el interés). Si los dos registros guardaron la cuotaparte (`f`), su valor en pesos de cada
  // día sale de ella; si no, queda como antes (los mismos pesos los dos días).
  const cuota = (t, f) => f >= estado.hoy ? posDe(t)?.precio : guardados[f]?.f?.[t];
  const cajaArs = Math.max(0, d.caja?.ARS || 0);
  return (desde, hasta) => {
    let precio = 0, pesos = cajaArs, fondos = 0;
    lotes.forEach((l, j) => {
      if (l.fecha_compra > desde) return;
      if (precios[j]) { precio += l.cantidad * (precios[j](hasta) - precios[j](desde)); return; }
      const hoy = posDe(l.ticker)?.precio, a = cuota(l.ticker, desde), b = cuota(l.ticker, hasta);
      if (hoy > 0 && a > 0 && b > 0) fondos += pesosDeLote[j] * (b / hoy / mepDe(hasta) - a / hoy / mepDe(desde));
      else pesos += pesosDeLote[j];
    });
    return precio + fondos + (pesos > 0 ? pesos * (1 / mepDe(hasta) - 1 / mepDe(desde)) : 0);
  };
}

// ---------- Por bloque, en el mismo período (ronda 8; ronda 9: todos los bloques y "sin explicar") ----------
// Lo que ganaron o perdieron tus inversiones en el período, en dólares, bloque por bloque: lo que valía al arrancar (los lotes que ya tenías, a los
// precios de ese día, con el mismo `precioLote` que `explicadoPorPrecios`) más lo que compraste en el período, contra lo que vale al cerrar más lo
// cobrado (dividendos y cupones; la amortización devuelve capital y no cuenta) y lo vendido (el resultado de cada venta). Núcleo, satélites,
// renta fija y reserva salen de los lotes; `inversiones` es su suma. `sinExplicar` es lo que queda del resultado (`total`): la caja, plata que
// entró o salió sin cargar y lo que difiere entre los registros diarios y los precios de cada día. Suma exacto: inversiones + sinExplicar = total.
// `cero` (desde el inicio, o un período que empieza con los datos): todo lo que tenés entra a lo que pagaste, también lo del primer día.
// En cada bloque, `dolar` es lo que sumó o restó el canje (CCL contra MEP) a los CEDEAR y las acciones locales; `precio`, el resto (null sin datos del canje).
// null si no hay histórico de precios.
export const BLOQUES_DEL_PERIODO = [['nucleo', 'Núcleo', ['nucleo']], ['satelites', 'Satélites', ['satelite']], ['renta_fija', 'Renta fija', ['renta_fija']], ['reserva', 'Reserva de emergencia', ['emergencia']]];
export function bloquesDelPeriodo(estado, total, f0, fin, { cero = false } = {}) {
  const d = estado.datos, hist = estado.historico;
  if (!hist?.fechas?.length || !(f0 < fin)) return null;
  const canje = canjeDe(estado), iHoy = indice(hist, estado.hoy, 'valuacion');
  const grupoDe = Object.fromEntries(estado.posiciones.map(p => [p.ticker, p.grupo]));
  const lotes = (d.lotes_costo || []).filter(l => l.fecha_compra && l.cantidad > 0 && l.fecha_compra <= fin);
  const conCanje = lotes.map(l => precioLote(estado, l, iHoy, undefined, canje)), sinCanje = lotes.map(l => precioLote(estado, l, iHoy, undefined, null));
  const cobros = (d.cobros || []).filter(c => c.clase !== 'amortizacion' && c.fecha > f0 && c.fecha <= fin);
  // lo vendido en el período: lo que cobraste menos lo que valía al arrancar (o, si arranca en cero o no queda un lote igual para valuarlo, menos lo que costó)
  const ventas = (d.realizados || []).filter(v => v.fecha > f0 && v.fecha <= fin && Number.isFinite(v.neto_usd)).map(v => {
    const molde = !cero && lotes.findIndex(l => l.ticker === v.ticker && l.fecha_compra <= f0), p = molde >= 0 && molde !== false ? conCanje[molde] : null;
    return { ...v, resultado_usd: p ? v.neto_usd - v.cantidad * p(f0) : v.resultado_usd };
  });
  const del = grupos => {
    let inicio = 0, compras = 0, cierre = 0, dolar = 0;
    lotes.forEach((l, k) => {
      if (!grupos.includes(grupoDe[l.ticker])) return;
      const costo = costoLoteUSD(l), p = conCanje[k], q = sinCanje[k], viejo = !cero && l.fecha_compra <= f0, desde = viejo ? f0 : l.fecha_compra;
      const valor = f => p ? l.cantidad * p(f) : costo;
      if (viejo) inicio += valor(f0); else compras += costo;
      cierre += valor(fin);
      if (p && q) dolar += l.cantidad * ((p(fin) - p(desde)) - (q(fin) - q(desde)));
    });
    const cobrado = suma(cobros.filter(c => grupos.includes(grupoDe[c.ticker])), c => c.usd || 0);
    const vendido = suma(ventas.filter(v => grupos.includes(grupoDe[v.ticker] || v.grupo)), v => v.resultado_usd);
    const ganancia = cierre + cobrado + vendido - inicio - compras;
    return { inicio, compras, cierre, cobrado, vendido, ganancia, dolar: canje ? dolar : null, precio: canje ? ganancia - dolar : null };
  };
  const bloques = BLOQUES_DEL_PERIODO.map(([id, nombre, grupos]) => ({ id, nombre, ...del(grupos) })).filter(b => Math.abs(b.inicio) + Math.abs(b.compras) + Math.abs(b.cierre) > 0.005);
  const inversiones = suma(bloques, b => b.ganancia);
  return { f0, fin, total, bloques, inversiones, sinExplicar: total - inversiones };
}

// La historia hasta una fecha (para mirar un mes que ya cerró): los mismos arreglos, cortados en el último punto de ese día o antes.
export function historiaHasta(h, fecha) {
  const n = h.puntos.filter(p => p.f <= fecha).length;
  if (n === h.puntos.length) return h;
  const corte = x => Array.isArray(x) ? x.slice(0, n) : x;
  return { ...h, puntos: h.puntos.slice(0, n), indice: corte(h.indice), ganancia: corte(h.ganancia), indiceCanje: corte(h.indiceCanje), gananciaCanje: corte(h.gananciaCanje),
    entradas: h.entradas.filter(a => a.f <= fecha), flujos: h.flujos.filter(a => a.fecha <= fecha) };
}

// Parte de la cartera en CEDEARs y acciones locales en la fecha de cada registro diario: la guardada en el registro (x);
// si es viejo y no la tiene, la que surge de los lotes de ese día; y si no hay lotes ni precios, la de hoy.
function parteExpuesta(estado, snaps, canje) {
  const guardado = estado.datos.snapshots || {};
  const faltan = snaps.some(s => guardado[s.f]?.x == null);
  const rec = faltan ? reconstruir(estado, estado.hoy, canje) : null;
  const hoy = estado.total_usd > 0 ? suma((estado.posiciones || []).filter(expuestoAlCanje), p => p.valor_usd) / estado.total_usd : 0;
  return fecha => {
    const s = guardado[fecha];
    if (s?.x != null && s.t > 0) return s.x / s.t;
    let p = null;
    for (const q of rec?.puntos || []) { if (q.f <= fecha) p = q; else break; }
    return p && p.v > 0 ? p.x / p.v : hoy;
  };
}

// Puntos diarios (días hábiles de la serie histórica) desde el primer aporte o compra hasta `hasta` inclusive.
// Cada punto: { f, v: tenencias + caja en USD, x: la parte de v expuesta al canje, entra: lo que entró en el tramo y no es ganancia }.
// "entra" = aportes del tramo + aportes implícitos + (valor estimado − costo) de lo comprado en el tramo,
// así la diferencia entre el precio estimado y el que pagaste no se cuenta como ganancia ni pérdida.
// Cupones, dividendos y resultados de ventas suman a la caja como ganancia (las amortizaciones no: devuelven capital).
function reconstruir(estado, hasta, canje) {
  const d = estado.datos, hist = estado.historico, hoy = estado.hoy;
  if (!hist?.fechas?.length) return null;
  const lotes = (d.lotes_costo || []).filter(l => l.fecha_compra && l.fecha_compra < hasta && l.cantidad > 0);
  const aportes = (d.cashflows_externos_usd || []).filter(a => a.fecha < hasta);
  const ganados = [
    ...(d.cobros || []).filter(c => c.fecha < hasta && c.clase !== 'amortizacion').map(c => ({ fecha: c.fecha, usd: c.usd || 0 })),
    ...(d.realizados || []).filter(x => x.fecha < hasta).map(x => ({ fecha: x.fecha, usd: x.resultado_usd || 0 })),
  ];
  if (!lotes.length && !aportes.length) return null;
  const iHoy = indice(hist, hoy, 'valuacion');
  // Ancla: el resumen base tiene el precio real de cada activo el día del primer registro; escalar contra ese
  // precio (y no contra el de hoy) hace que lo estimado empalme con lo registrado.
  const meta = d.meta || {}, mepBase = meta.tc_snapshot?.mep;
  const anclas = new Map();
  if (meta.fecha_snapshot === hasta && mepBase > 0) {
    for (const p of d.posiciones || []) if (p.precio > 0) anclas.set(p.ticker, { fecha: hasta, unit: p.moneda_precio === 'USD' ? p.precio : p.precio / mepBase });
  }
  const precios = lotes.map(l => precioLote(estado, l, iHoy, anclas.get(l.ticker), canje));
  const costos = lotes.map(l => costoLoteUSD(l));
  const expuestos = lotes.map(l => { const p = estado.posiciones.find(x => x.ticker === l.ticker); return !!p && expuestoAlCanje(p); });
  // Dividendos en acciones (lotes de costo cero, como el de YPFD): no son plata que entra. Antes de esa fecha, los
  // lotes previos del mismo activo valen por las acciones que se convirtieron después (así el valor no salta).
  const gratis = lotes.map((l, k) => costos[k] === 0);
  const multiplicador = (k, f) => {
    let m = 1;
    lotes.forEach((e, j) => {
      if (!gratis[j] || e.ticker !== lotes[k].ticker || e.fecha_compra <= f || e.fecha_compra <= lotes[k].fecha_compra) return;
      const antes = suma(lotes.filter(x => x.ticker === e.ticker && x.fecha_compra < e.fecha_compra), x => x.cantidad);
      if (antes > 0) m *= (antes + e.cantidad) / antes;
    });
    return m;
  };
  const desde = [...lotes.map(l => l.fecha_compra), ...aportes.map(a => a.fecha)].sort()[0];
  const dias = hist.fechas.filter(f => f >= desde && f < hasta).concat([hasta]);
  const out = [], implicitos = [];
  let previa = null, implicito = 0;
  for (const f of dias) {
    let tenencia = 0, costoAcum = 0, ajuste = 0, expuesto = 0;
    lotes.forEach((l, k) => {
      if (l.fecha_compra > f) return;
      costoAcum += costos[k];
      const valor = precios[k] ? l.cantidad * multiplicador(k, f) * precios[k](f) : costos[k];
      tenencia += valor;
      if (expuestos[k]) expuesto += valor;
      if (!gratis[k] && (previa === null || l.fecha_compra > previa)) ajuste += valor - costos[k];
    });
    const aportado = suma(aportes.filter(a => a.fecha <= f), a => a.usd);
    const ganado = suma(ganados.filter(g => g.fecha <= f), g => g.usd);
    const tramo = suma(aportes.filter(a => a.fecha <= f && (previa === null || a.fecha > previa)), a => a.usd);
    // Si el aporte que pagó una compra aparece después (pasa con las fechas estimadas), primero devuelve lo que se había tomado como implícito:
    // si no, la misma plata quedaba contada dos veces, como caja que nunca se usó. Solo un aporte lo devuelve: un cupón o una venta quedan en caja.
    const devuelve = Math.min(implicito, Math.max(0, tramo));
    const falta = Math.max(0, costoAcum - aportado - ganado - (implicito - devuelve));
    for (const usd of [-devuelve, falta]) if (Math.abs(usd) > 1e-9) implicitos.push({ fecha: f, usd, implicito: true });
    const entraImplicito = falta - devuelve;
    implicito += entraImplicito;
    const caja = aportado + ganado - costoAcum + implicito;
    out.push({ f, v: tenencia + caja, x: expuesto, entra: tramo + entraImplicito + ajuste });
    previa = f;
  }
  return { puntos: out, implicitos };
}

// Precio unitario en USD de un lote en cualquier fecha posterior a su compra.
// Se escala contra un precio conocido: el del resumen base (el día del primer registro) si lo hay, si no el de hoy.
// Los CEDEARs y las acciones locales además acompañan el canje (CCL ÷ MEP) de cada día.
function precioLote(estado, l, iHoy, ancla, canje) {
  const p = estado.posiciones.find(x => x.ticker === l.ticker);
  if (!p || !(p.cantidad > 0) || !(p.valor_usd > 0)) return null;
  const hist = estado.historico;
  const refFecha = ancla ? ancla.fecha : estado.hoy, hoyUnit = ancla ? ancla.unit : p.valor_usd / p.cantidad;
  if (ancla) iHoy = indice(hist, refFecha, 'valuacion');
  const conSerie = p.tipo !== 'on' && p.tipo !== 'fci';
  const t = conSerie ? [p.ticker_subyacente_usa, p.subyacente, ADR_DE_LOCAL[p.ticker], p.ticker].find(x => serieDe(hist, x)) : null;
  if (t && iHoy >= 0) {
    const s = hist.series[t];
    let j = iHoy; while (j >= 0 && s[j] == null) j--;
    if (j >= 0) {
      const factor = hoyUnit / s[j];
      const c = canje && expuestoAlCanje(p) ? canje : null;
      const base = c ? c(refFecha) : 1;
      return f => {
        let i = indice(hist, f, 'valuacion'); while (i > 0 && s[i] == null) i--;
        return i >= 0 && s[i] != null ? s[i] * factor * (c ? c(f) / base : 1) : hoyUnit;
      };
    }
  }
  // Sin serie: línea recta entre lo que costó y lo que valía en la fecha de referencia.
  const costoUnit = costoLoteUSD(l) / l.cantidad, total = Math.max(1, fechas.dias(l.fecha_compra, refFecha));
  return f => costoUnit + (hoyUnit - costoUnit) * Math.min(1, Math.max(0, fechas.dias(l.fecha_compra, f) / total));
}

// Ronda 10: el % de cada día del gráfico es la misma cuenta que "Resultado" si el período terminara ese día: (lo que valía − lo que tenías al
// arrancar − lo que habías puesto hasta ahí) ÷ la misma base (un mes: tu plata promedio; un año o desde el inicio: lo que tenías más lo que
// pusiste). Así el último punto es el % de "Resultado", en los tres períodos. SPY y el núcleo ideal, igual, con sus flujos. En los días estimados
// una compra sin aporte cargado cuenta como puesta (está en el valor de ese día); en el último punto no, como en "Pusiste". null sin base.
function curvasSobreLoPuesto(estado, historia, per, k, puntos, usd, bench, yaAdentro) {
  const f0 = puntos[0].f, fin = puntos[puntos.length - 1].f, ultimo = puntos.length - 1;
  const delPeriodo = fecha => (per === 'todo' || fecha > f0) && fecha <= fin;
  const total = flujos => suma(flujos, a => a.usd);
  const sobre = (resultado, base) => base > 0.005 ? resultado / base : null;
  // Cada aporte cargado con su fecha y con la fecha en que aparece en los registros diarios (flujosVisibles respeta el orden).
  const visibles = flujosVisibles(estado);
  const cargados = (estado.datos.cashflows_externos_usd || []).map((a, i) => ({ fecha: a.fecha, vista: visibles[i].fecha, usd: a.usd })).filter(a => delPeriodo(a.fecha));
  const implicitos = historia.flujos.filter(a => a.implicito && delPeriodo(a.fecha));
  const puestoHasta = j => {
    const { f, rec } = puntos[j];
    if (j === ultimo) return total(cargados) - yaAdentro;
    return rec ? total(cargados.filter(a => a.fecha <= f)) + total(implicitos.filter(a => a.fecha <= f)) : total(cargados.filter(a => a.vista <= f)) - yaAdentro;
  };
  const inicio = per === 'todo' ? 0 : puntos[0].v;
  const tuya = puntos.map((p, j) => {
    const puesto = puestoHasta(j), promedio = per === 'mes' ? plataPromedio(historia, k, k + j) : null;
    return sobre(usd[0][j] - inicio - puesto, promedio ?? inicio + puesto);
  });
  const deBenchmark = (b, i) => {
    const serie = usd[i + 1], base = per === 'todo' ? 0 : serie[0], flujos = b.valorEn.flujos.filter(a => delPeriodo(a.fecha));
    return puntos.map((p, j) => {
      const hasta = flujos.filter(a => a.fecha <= p.f), puesto = total(hasta), dias = Math.max(1, fechas.dias(f0, p.f));
      const promedio = per === 'mes' ? base + suma(hasta, a => a.usd * (dias - fechas.dias(f0, a.fecha)) / dias) : null;
      return sobre(serie[j] - base - puesto, promedio > 0 ? promedio : base + puesto);
    });
  };
  return [tuya, ...bench.map(deBenchmark)];
}

// Todo lo de un período (mes, año o desde el inicio) para tu cartera y los benchmarks, con una sola vara:
// rendimiento por tiempo (los aportes no cuentan como ganancia), en USD sin ajustar por inflación.
// SPY y el núcleo del período salen de benchmarksDelPeriodo: arrancan con tu mismo valor inicial y reciben tus mismos flujos.
// Cada fila separa `activos` (con el canje quieto) y `efecto_canje` (lo que sumó o restó que cambiara): suman `rend`.
// Devuelve { puntos, k, nombres, usd, pct, filas: [{ nombre, rend, activos, efecto_canje, anual, real, ganancia }],
//            aportado, implicito, inflacion, canje: { desde, hasta }, dias, f0 }.
export function resumenPeriodo(estado, historia, per) {
  const todos = historia.puntos, bench = benchmarksDelPeriodo(estado, historia, per);
  const k = inicioDelPeriodo(todos.map(p => p.f), estado.hoy, per, todos.map(p => !!p.rec));
  const puntos = todos.slice(k);
  if (puntos.length < 2) return { puntos, k };
  const f0 = puntos[0].f, fin = puntos[puntos.length - 1].f, dias = fechas.dias(f0, fin);
  const nombres = ['Tu cartera', ...bench.map(b => b.nombre)];
  const usd = [puntos.map(p => p.v), ...bench.map(b => puntos.map(p => b.valorEn(p.f)))];
  const base = historia.indice[k];
  const pct = [
    historia.indice.slice(k).map(x => x / base - 1),
    ...bench.map((b, i) => curvaPorcentual(puntos.map((p, j) => ({ f: p.f, v: usd[i + 1][j] })), b.valorEn.flujos)),
  ];
  const enTramo = a => a.fecha > f0 && a.fecha <= fin;
  // Inflación de EE.UU. del período: IPC del último mes publicado contra el del mes en que arranca.
  // Si todavía no hay un mes publicado posterior al del inicio, no se puede medir.
  const def = deflactor(estado.mercado?.cpi_usa?.meses);
  const inflacion = def && def.ultimo > f0.slice(0, 7) ? { valor: def.factor(f0) - 1, desde: f0.slice(0, 7), hasta: def.ultimo } : null;
  // Rendimiento con el canje quieto: el de la cartera, sacando lo que se debe al canje; el de cada benchmark, simulado sin él.
  const sinCanje = i => {
    if (i === 0) {
      const c = historia.indiceCanje;
      return c ? (pct[0][pct[0].length - 1] + 1) / (c[c.length - 1] / c[k]) - 1 : null;
    }
    const a = bench[i - 1].activos;
    return a ? curvaPorcentual(puntos.map(p => ({ f: p.f, v: a(p.f) })), a.flujos).at(-1) : null;
  };
  const canje = canjeDe(estado);
  // Aportes: en "desde el inicio" van todos (también el primero); en el mes o el año, los que entraron en el período.
  const delPeriodo = historia.flujos.filter(a => (per === 'todo' || a.fecha > f0) && a.fecha <= fin);
  // Ronda 9: tu cartera se mide con la cuenta simple: resultado = tenés − (lo que tenías al arrancar + lo que pusiste). Cada compra entra a lo que
  // pagaste: lo estimado (el aporte implícito y la diferencia de lo reconstruido) no se suma a "pusiste". El porcentaje es resultado ÷ esa plata.
  const puestos = per === 'todo' ? delPeriodo.filter(a => !a.implicito) : aportesDelPeriodo(historia, f0, fin);
  const pusiste = suma(puestos, a => a.usd), inicio = per === 'todo' ? 0 : puntos[0].v, tenes = puntos[puntos.length - 1].v;
  const resultado = tenes - inicio - pusiste, plataProm = plataPromedio(historia, k);
  // El porcentaje de tu cartera: en un mes, sobre la plata promedio (la que estuvo adentro, contada por días); en un año o desde el inicio,
  // sobre lo que tenías al arrancar más lo que pusiste (la plata promedio de dos años engaña cuando casi todo entró al final).
  const sobreTodo = inicio + pusiste > 0 ? resultado / (inicio + pusiste) : null;
  const rendTuyo = per === 'mes' ? (rendimientoSobrePlata(resultado, plataProm) ?? sobreTodo) : sobreTodo;
  // Descontando la inflación de EE.UU. (en plata, no por tiempo): lo que tenías y cada aporte, llevados a dólares del último IPC publicado.
  const fac = def ? def.factor : null, baseReal = fac ? inicio * fac(f0) + suma(puestos, a => a.usd * fac(a.fecha)) : null;
  const realUsd = fac && def.ultimo > f0.slice(0, 7) ? tenes - baseReal : null;
  const filas = nombres.map((nombre, i) => {
    const rend = i === 0 ? (rendTuyo ?? pct[0][pct[0].length - 1]) : pct[i][pct[i].length - 1];
    const activos = sinCanje(i);
    const ganancia = i === 0
      ? resultado
      : usd[i][usd[i].length - 1] - usd[i][0] - suma(bench[i - 1].valorEn.flujos.filter(enTramo), a => a.usd);
    // Solo para tu cartera: en dólares, cuánto fue el dólar de los CEDEAR (el canje de cada tramo sobre lo expuesto) y cuánto el precio de tus papeles (el resto), y la plata promedio.
    const dolar = i === 0 && historia.gananciaCanje ? historia.gananciaCanje[historia.gananciaCanje.length - 1] - historia.gananciaCanje[k] : null;
    const plata = i === 0 ? plataProm : null;
    return {
      nombre, rend, ganancia, activos, efecto_canje: activos == null ? null : rend - activos,
      ...(i === 0 ? { plata, rend_plata: rendimientoSobrePlata(ganancia, plata), rend_tiempo: pct[0][pct[0].length - 1], ganancia_dolar: dolar, ganancia_precio: dolar == null ? null : ganancia - dolar,
        ganancia_real: realUsd, real_plata: realUsd != null && baseReal > 0 ? realUsd / baseReal : null } : {}),
      anual: dias >= 365 ? Math.pow(1 + rend, 365 / dias) - 1 : null,
      real: inflacion ? (1 + rend) / (1 + inflacion.valor) - 1 : null,
    };
  });
  return {
    puntos, k, nombres, usd, pct, pct_puesto: curvasSobreLoPuesto(estado, historia, per, k, puntos, usd, bench, suma(delPeriodo.filter(a => !a.implicito), a => a.usd) - pusiste), filas, inflacion, dias, f0, bench, pusiste, inicio, tenes,
    canje: canje ? { desde: canje(f0) - 1, hasta: canje(fin) - 1 } : null,
    aportado: suma(delPeriodo, a => a.usd), implicito: suma(delPeriodo.filter(a => a.implicito), a => a.usd),
  };
}

// Índice del primer punto de un período: el último anterior al inicio (así el primer día cuenta) o el primero.
export function inicioDelPeriodo(fechasPuntos, hoy, per, recs = null) {
  if (per === 'todo' || !fechasPuntos.length) return 0;
  const inicio = per === 'mes' ? hoy.slice(0, 7) + '-01' : hoy.slice(0, 4) + '-01-01';
  let k = 0;
  fechasPuntos.forEach((f, i) => { if (f < inicio) k = i; });
  if (fechasPuntos[k] >= inicio) return 0;
  // Ronda 9: si ese punto es estimado y hay un registro real en los primeros 5 días del período, el período arranca en el registro
  // (así noviembre arranca en el resumen de Balanz del 05/11 y no en un valor calculado del 30/10).
  if (recs?.[k]) {
    const tope = fechas.sumar(inicio, 4), j = fechasPuntos.findIndex((f, i) => i > k && !recs[i] && f <= tope);
    if (j > 0 && j < fechasPuntos.length - 1) return j; // (si es el último punto, el período quedaría sin nada que medir)
  }
  return k;
}

// Costos explícitos (gastos de compra y venta) de los últimos 12 meses sobre el patrimonio medio (regla C3).
export function costosAnuales(estado) {
  const desde = fechas.sumar(estado.hoy, -365);
  const compras = suma(estado.datos.lotes_costo, l => l.fecha_compra >= desde ? (l.gastos || 0) / l.mep_dia : 0);
  const ventas = suma(estado.datos.realizados || [], v => v.fecha >= desde ? v.gastos_usd || 0 : 0);
  const snaps = Object.entries(estado.datos.snapshots || {}).filter(([f]) => f >= desde).map(([, s]) => s.t);
  const medio = snaps.length ? (suma(snaps) + estado.total_usd) / (snaps.length + 1) : estado.total_usd;
  return { usd: compras + ventas, patrimonio_medio: medio, pct: medio ? (compras + ventas) / medio : 0 };
}

// Control de consistencia: lo que costaron los lotes actuales no debería superar lo aportado más lo ganado y cobrado.
// Si lo supera, probablemente falte cargar algún aporte externo (y el XIRR queda inflado).
export function brechaAportes(estado) {
  const d = estado.datos;
  const costo = suma(d.lotes_costo, costoLoteUSD);
  const aportado = suma(d.cashflows_externos_usd, a => a.usd);
  const brecha = costo - aportado - suma(d.realizados || [], r => r.resultado_usd) - suma(d.cobros || [], c => c.usd);
  return { costo, aportado, brecha, relevante: brecha > aportado * 0.05 };
}

// Rendimiento de lo que hoy hay en cartera, por bloque, medido desde la compra de cada lote (no incluye lo ya vendido).
// Cada fila se compara con haber puesto esa misma plata, en esas mismas fechas, en el núcleo y en SPY (con CEDEARs).
// Las tasas *_activos son con el canje quieto; la diferencia con la tasa total es el efecto canje.
function rendimientoDesdeCompra(estado, que) {
  const d = estado.datos, hoy = estado.hoy, hist = estado.historico, canje = canjeDe(estado);
  // Valor de hoy de una posición si el canje hubiera quedado como el día de cada compra.
  const valorSinCanje = p => {
    const lotes = d.lotes_costo.filter(l => l.ticker === p.ticker), cantidad = suma(lotes, l => l.cantidad);
    if (!expuestoAlCanje(p) || !(cantidad > 0)) return p.valor_usd;
    return p.valor_usd * suma(lotes, l => l.cantidad / cantidad * canje(l.fecha_compra) / canje(hoy));
  };
  // `pos`: las posiciones de la fila (un bloque o un solo activo); sus lotes son los de esos tickers.
  const filaDe = (nombre, pos) => {
    const tickers = new Set(pos.map(p => p.ticker)), lotes = d.lotes_costo.filter(l => tickers.has(l.ticker));
    const aportes = lotes.map(l => ({ fecha: l.fecha_compra, usd: costoLoteUSD(l) })).filter(a => a.usd > 0);
    const costo = suma(aportes, a => a.usd), valor = suma(pos, p => p.valor_usd);
    if (!(costo > 0)) return null;
    const flujos = aportes.map(a => ({ fecha: a.fecha, monto: -a.usd }));
    const tasa = v => xirr([...flujos, { fecha: hoy, monto: v }]);
    const contra = (pesos, c) => { const sim = simularBenchmark(aportes, hist, pesos, c); return sim ? tasa(sim(hoy)) : null; };
    const meses = suma(aportes, a => a.usd * fechas.dias(a.fecha, hoy)) / costo / 30.44; // antigüedad media, ponderada por costo
    const dias = Math.max(...aportes.map(a => fechas.dias(a.fecha, hoy))); // la compra más vieja
    return {
      nombre, costo, valor, ganancia: valor - costo, meses, reciente: meses < 3,
      // ronda 8: lo que ganaste sobre lo que costó, y si hay un año de compra para hablar de "por año"
      desde_compra: valor / costo - 1, dias, anual_valido: dias >= 365,
      xirr: tasa(valor), xirr_nucleo: contra(d.nucleo.pesos_internos, canje), xirr_spy: contra({ SPY: 1 }, canje),
      xirr_activos: canje ? tasa(suma(pos, valorSinCanje)) : null,
      xirr_nucleo_activos: canje ? contra(d.nucleo.pesos_internos) : null,
      xirr_spy_activos: canje ? contra({ SPY: 1 }) : null,
    };
  };
  const grupos = (nombre, gs) => filaDe(nombre, estado.posiciones.filter(p => gs.includes(p.grupo)));
  if (que === 'activos') return estado.posiciones.filter(p => p.grupo !== 'emergencia').map(p => filaDe(p.ticker, [p])).filter(Boolean);
  return [grupos('Largo plazo (todo)', ['nucleo', 'satelite', 'renta_fija']), grupos('Núcleo', ['nucleo']), grupos('Satélites', ['satelite']), grupos('Renta fija', ['renta_fija'])].filter(Boolean);
}

// Lo mismo, por bloque (como siempre): un arreglo de filas. Ronda 8: además `desde_compra` (ganancia ÷ costo), `dias` (la compra más vieja)
// y `anual_valido` (hay un año o más desde la primera compra: recién ahí la tasa por año dice algo).
export const rendimientoPorBloque = estado => rendimientoDesdeCompra(estado, 'bloques');
// Ronda 8: la misma cuenta, por activo (sin la reserva de emergencia). Vive en Cartera.
export const rendimientoPorActivo = estado => rendimientoDesdeCompra(estado, 'activos');

// ---------- Ronda 9: el largo plazo contra SPY ----------
// Rendimiento por tiempo del largo plazo (sin la reserva de emergencia) entre dos registros diarios, con lo que guarda cada registro (`lp`).
// Lo que entra al largo plazo en cada tramo: los aportes (con la fecha en que se ven, como en la historia) menos lo que se compró para la reserva.
// null si algún día del período no tiene registro con largo plazo (antes del primer registro todo es estimado).
export function rendimientoLargoPlazo(estado, historia, f0, fin) {
  const snaps = estado.datos.snapshots || {}, fs = Object.keys(snaps).filter(f => f >= f0 && f <= fin).sort();
  if (fs[0] !== f0 || fs.at(-1) !== fin || fs.length < 2 || fs.some(f => !(snaps[f].lp > 0))) return null;
  const grupo = Object.fromEntries(estado.posiciones.map(p => [p.ticker, p.grupo]));
  const reserva = (estado.datos.lotes_costo || []).filter(l => grupo[l.ticker] === 'emergencia');
  let I = 1;
  for (let i = 1; i < fs.length; i++) {
    const a = fs[i - 1], b = fs[i];
    const entro = suma(historia.entradas.filter(x => x.f > a && x.f <= b), x => x.usd) - suma(reserva.filter(l => l.fecha_compra > a && l.fecha_compra <= b), costoLoteUSD);
    I *= (snaps[b].lp - entro) / snaps[a].lp;
  }
  return I - 1;
}
