// Motor: reglas y planificador. Funciones puras que solo leen el estado (los umbrales salen de los datos).
import { fechas, fmt, suma } from './util.js';
import { costoEntradaLote, costosAnuales, brechaAportes, volatilidadReciente, ADR_DE_LOCAL } from './finanzas.js';
import { tickersPropios, SALTO_CANJE } from './estado.js';
import { precioJusto, precioLimite, primaMaxima, conDolares, dolaresEnCaja, textoVentana, ventanaCorta, porQueSeMovio, avisoPrecioJusto, horaPrecios, paraVender, textoPrima } from './precios.js';

const PRIORIDAD = { emergencia: 1, regla: 2, aporte: 3, flujo: 4, datos: 5, trimestral: 6, pendiente: 7, prediccion: 7, anual: 8, aviso: 9, senal: 10 };

// ---------- Reglas ----------
// Devuelve una fila por regla: { id, politica, nivel: ok|alerta|violada|sin_datos|info, activa, valor, detalle, accion }
export function evaluarReglas(e) {
  const d = e.datos;
  const R = Object.fromEntries(d.reglas.map(r => [r.id, r]));
  const out = [];
  const fila = (id, nivel, valor, detalle, accion) => R[id] && out.push({
    id, politica: R[id].politica, nivel, activa: nivel === 'alerta' || nivel === 'violada', valor, detalle, accion: accion ?? R[id].accion ?? null,
  });
  const [nMin, nMax] = d.nucleo.rango_LP;

  // R1 · Emergencia, en escalones: bajo el mínimo, entre mínimo y objetivo, y posible exceso
  const em = d.emergencia, m = e.meses_emergencia, r1 = R.R1 || {};
  const enPesos = suma(e.posiciones.filter(p => p.grupo === 'emergencia' && p.moneda !== 'USD'), p => p.valor_usd);
  const baseR1 = `Cubre ${fmt.num(m, 1)} meses de gasto (mínimo ${em.meses_min}, objetivo ${em.meses_obj}).${enPesos > 1 ? ` De la reserva, ${fmt.usd(enPesos)} están en pesos: esa parte cambia de valor en dólares cuando se mueve el MEP.` : ''}`;
  if (m < em.meses_min) fila('R1', 'violada', fmt.num(m, 1) + ' meses', baseR1);
  else if (e.emergencia_usd < em.objetivo_usd) fila('R1', 'alerta', fmt.num(m, 1) + ' meses', `${baseR1} Faltan ${fmt.usd(em.objetivo_usd - e.emergencia_usd)} para el objetivo de ${fmt.usd(em.objetivo_usd)}.`, r1.accion_bajo_objetivo);
  else if (r1.meses_exceso && m > r1.meses_exceso) fila('R1', 'info', fmt.num(m, 1) + ' meses', `${baseR1} Hay más reserva de la necesaria: ${fmt.usd(e.emergencia_usd - em.objetivo_usd)} por encima del objetivo.`, r1.accion_exceso);
  else fila('R1', 'ok', fmt.num(m, 1) + ' meses', baseR1);

  // R2 · Ahorro (promedio de los últimos 3 meses cargados)
  const meses = Object.entries(d.meses || {}).sort().slice(-3).map(([, m]) => m).filter(m => m.ingreso > 0);
  if (!meses.length) fila('R2', 'sin_datos', '—', 'Todavía no cerraste ningún mes (Aportar → ¿Cuánto invierto este mes?).');
  else {
    const tasa = suma(meses, m => (m.ingreso - m.gasto) / m.ingreso) / meses.length;
    fila('R2', tasa < d.perfil.piso_tasa_ahorro ? 'violada' : 'ok', fmt.pct(tasa, 0),
      `Ahorro promedio de ${meses.length} ${meses.length === 1 ? 'mes' : 'meses'}: ${fmt.pct(tasa, 0)} (meta ${fmt.pct(d.perfil.meta_tasa_ahorro, 0)}, piso ${fmt.pct(d.perfil.piso_tasa_ahorro, 0)}).`);
  }

  // R3 · Núcleo sobre LP: abajo del mínimo es alerta; arriba del máximo es solo información (no se vende: los aportes
  // ya van a los satélites que estén abajo de su objetivo, o hay que cargar objetivos, abrir una tesis o subir el rango).
  const pr = proyeccion(e), arriba = e.nucleo_lp > nMax;
  const detalleR3 = e.nucleo_lp < nMin || !arriba
    ? `El núcleo es ${fmt.pct(e.nucleo_lp)} de la cartera de largo plazo (rango ${fmt.pct(nMin, 0)}–${fmt.pct(nMax, 0)}, objetivo ${fmt.pct(d.nucleo.peso_en_LP_objetivo, 0)}).${e.nucleo_lp < nMin && pr.nucleo ? ` ${pr.nucleo.texto}` : e.nucleo_lp >= nMin && e.nucleo_lp < d.nucleo.peso_en_LP_objetivo && R.R3.accion_en_rango ? ` Entre el mínimo y el objetivo: ${R.R3.accion_en_rango.toLowerCase()}.` : ''}`
    : `El núcleo es ${fmt.pct(e.nucleo_lp)} de LP, arriba del máximo de ${fmt.pct(nMax, 0)}. ${satelitesHabilitados(e).length
      ? 'No hace falta vender: los aportes ya van a los satélites que están abajo de su objetivo.'
      : 'Ningún satélite puede recibir aportes. Para volver al rango: cargá objetivos, abrí una tesis o subí el rango del núcleo.'}`;
  fila('R3', e.nucleo_lp < nMin ? 'alerta' : arriba ? 'info' : 'ok', fmt.pct(e.nucleo_lp), detalleR3);
  if (arriba && e.nucleo_lp >= nMin) out.find(x => x.id === 'R3').explicar = true; // en Informes se lee la frase, no solo el estado

  // R3B-E · Pesos internos del núcleo
  const banda = d.nucleo.banda_interna_pp;
  const desvios = Object.entries(d.nucleo.pesos_internos).map(([t, obj]) => ({ t, dif: (e.pesos_nucleo[t] || 0) - obj }));
  const fuera = desvios.filter(x => Math.abs(x.dif) > banda);
  const bajos = fuera.filter(x => x.dif < 0).sort((a, b) => a.dif - b.dif);
  fila('R3B-E', fuera.length ? 'alerta' : 'ok', fuera.length ? fuera.map(x => `${x.t} ${fmt.pp(x.dif)}`).join(', ') : 'en banda',
    fuera.length ? `Fuera de la banda de ±${fmt.num(banda * 100, 0)} pp: ${fuera.map(x => `${x.t} (${fmt.pp(x.dif)})`).join(', ')}.` : `Los cuatro ETF están dentro de ±${fmt.num(banda * 100, 0)} pp de su peso.`,
    bajos.length ? `El próximo aporte va primero a ${bajos.map(x => x.t).join(' y ')} (no vender)` : undefined);

  // R4 / R4B · Tope por satélite
  const sat = e.posiciones.filter(p => p.grupo === 'satelite');
  for (const [id, lista] of [['R4', sat.filter(p => p.bloque !== 'satelite_volatil')], ['R4B', sat.filter(p => p.bloque === 'satelite_volatil')]]) {
    const r = R[id]; if (!r) continue;
    const duros = lista.filter(p => p.pct_lp > r.duro), alertas = lista.filter(p => p.pct_lp > r.alerta && p.pct_lp <= r.duro);
    const mayor = lista.slice().sort((a, b) => b.pct_lp - a.pct_lp)[0];
    const nombres = l => l.map(p => `${p.ticker} ${fmt.pct(p.pct_lp)}`).join(', ');
    if (duros.length) fila(id, 'violada', nombres(duros), `Supera el tope duro de ${fmt.pct(r.duro, 0)}: ${nombres(duros)}.`, `Reducir hasta ${r.vender_hasta === 'objetivo' ? 'el objetivo' : `la alerta (${fmt.pct(r.alerta, 0)})`}${r.antes_de_vender ? '. Antes: ' + r.antes_de_vender.toLowerCase() : ''}`);
    else if (alertas.length) fila(id, 'alerta', nombres(alertas), `En zona de alerta (${fmt.pct(r.alerta, 0)}–${fmt.pct(r.duro, 0)}): ${nombres(alertas)}.`,
      alertas.map(p => `${p.ticker}: ${d.objetivos_por_activo[p.ticker]?.accion || 'sin compras'}`).join('; '));
    else fila(id, 'ok', mayor ? `máx. ${mayor.ticker} ${fmt.pct(mayor.pct_lp)}` : '—', `Ninguno supera la alerta de ${fmt.pct(r.alerta, 0)}.`);
  }

  // R5 · Satélites totales (YPFD es uno más; los bonos están en la renta fija). Pasar el techo no dispara ventas: pide un plan de normalización con aportes.
  if (R.R5) {
    const sobreTecho = e.satelites_lp > R.R5.techo;
    fila('R5', e.satelites_lp > R.R5.alerta ? 'alerta' : 'ok', fmt.pct(e.satelites_lp),
      `Los satélites suman ${fmt.pct(e.satelites_lp)} de LP; objetivo ${fmt.pct(R.R5.objetivo, 0)}, techo ${fmt.pct(R.R5.techo, 0)}.${sobreTecho && pr.satelites ? ` ${pr.satelites.texto}` : ''}`,
      sobreTecho ? (R.R5.accion_techo || R.R5.accion) : undefined);
  }

  // R6 · Límite por empresa: ninguna empresa fuera del núcleo pasa el tope (10% del largo plazo), sumando sus acciones y sus bonos.
  // No dispara ventas: avisa y deja de comprarle a esa empresa. YPF ya no es un caso aparte.
  if (R.R6) {
    const tope = R.R6.tope ?? 0.10, pasadas = (e.empresas || []).filter(x => x.pct_lp > tope), mayor = (e.empresas || [])[0];
    const nombres = pasadas.map(x => `${x.empresa} ${fmt.pct(x.pct_lp)}${x.tickers.length > 1 ? ` (${x.tickers.join(' + ')})` : ''}`).join(', ');
    if (pasadas.length) fila('R6', 'alerta', fmt.pct(pasadas[0].pct_lp), `Pasa el tope de ${fmt.pct(tope, 0)} del largo plazo por empresa (acciones y bonos juntos): ${nombres}.`, R.R6.accion);
    else fila('R6', 'ok', mayor ? `máx. ${mayor.empresa} ${fmt.pct(mayor.pct_lp)}` : '—', `Ninguna empresa fuera del núcleo supera el ${fmt.pct(tope, 0)} del largo plazo.`);
  }

  // R6B · Argentina total, sobre el patrimonio invertible
  if (R.R6B) {
    const x = e.argentina_pct, r = R.R6B;
    fila('R6B', x > r.techo ? 'violada' : x > r.alerta ? 'alerta' : 'ok', fmt.pct(x),
      `El riesgo argentino (acciones, ON y renta fija en pesos) es ${fmt.pct(x)} del patrimonio invertible: objetivo ${fmt.pct(r.objetivo, 0)}, alerta ${fmt.pct(r.alerta, 0)}, techo ${fmt.pct(r.techo, 0)}.`);
  }

  // R7 · Nuevas tesis: bloqueadas con el núcleo bajo o con demasiadas tesis abiertas
  const maxTesis = R.R7?.max_tesis, nucleoBajo = e.nucleo_lp < nMin, muchas = maxTesis != null && e.tesis_activas > maxTesis;
  fila('R7', nucleoBajo || muchas ? 'alerta' : 'ok', nucleoBajo ? 'bloqueada' : muchas ? `${e.tesis_activas} tesis` : 'habilitada',
    `${nucleoBajo ? `Núcleo por debajo de ${fmt.pct(nMin, 0)}: no se abren tesis nuevas.` : 'Núcleo dentro del rango.'} Tesis activas: ${e.tesis_activas}${maxTesis != null ? ` (máximo ${maxTesis})` : ''}.`,
    nucleoBajo ? undefined : muchas ? R.R7.accion_tope : undefined);

  // R8 · Sin deuda: ni saldo deudor en la cuenta ni apalancamiento
  if (R.R8) {
    const ars = d.caja.ARS, deudaUsd = ars < 0 ? -ars / e.mep : 0, tol = R.R8.tolerancia_usd ?? 0;
    if (e.caja_usd < -tol) fila('R8', 'violada', fmt.usd(e.caja_usd, 2), `La cuenta tiene saldo deudor neto de ${fmt.usd(-e.caja_usd, 2)} (dato del ${fmt.fecha(e.fecha_resumen)}).`);
    else if (deudaUsd > tol) fila('R8', 'alerta', fmt.ars(ars), `Según el resumen del ${fmt.fecha(e.fecha_resumen)}, la cuenta en pesos está en ${fmt.ars(ars)} (≈ ${fmt.usd(deudaUsd, 2)}); hay dólares en cuenta que lo cubren, pero un saldo negativo puede generar intereses.`,
      'Si sigue negativo, cubrilo vendiendo dólares de la cuenta');
    else fila('R8', 'ok', 'sin deuda', 'Sin saldo deudor ni apalancamiento.');
  }

  // R9 · Datos conciliados: sin esto, el rendimiento no se puede leer
  if (R.R9) {
    const br = brechaAportes(e), estimados = d.cashflows_externos_usd.filter(a => a.fecha_estimada).length;
    if (br.relevante) fila('R9', 'alerta', `faltan ${fmt.usd(br.brecha)}`, `Lo que hoy tenés costó ${fmt.usd(br.costo)} y los aportes cargados suman ${fmt.usd(br.aportado)}: puede faltar algún aporte.`);
    else if (estimados) fila('R9', 'alerta', `${estimados} fecha estimada`, `Los aportes cierran contra el costo (${fmt.usd(br.aportado)} contra ${fmt.usd(br.costo)}), pero hay ${estimados} con fecha estimada.`, 'Confirmar la fecha exacta');
    else fila('R9', 'ok', 'conciliados', `Aportes cargados: ${fmt.usd(br.aportado)}, contra ${fmt.usd(br.costo)} de costo de lo que hay en cartera.`);
  }

  // C1 · Costo de entrada (compras del último año)
  if (R.C1) {
    const desde = fechas.sumar(e.hoy, -365);
    const costos = d.lotes_costo.filter(l => l.fecha_compra >= desde).map(l => ({ l, c: costoEntradaLote(l) })).filter(x => x.c != null);
    const peor = costos.sort((a, b) => b.c - a.c)[0];
    if (!peor) fila('C1', 'sin_datos', '—', 'Sin compras con gastos en los últimos 12 meses.');
    else fila('C1', peor.c > R.C1.max ? 'violada' : 'ok', fmt.pct(peor.c, 2), `Compra más cara del último año: ${peor.l.ticker} ${fmt.pct(peor.c, 2)} (máximo ${fmt.pct(R.C1.max, 2)}).`,
      'Revisar comisiones antes de la próxima compra');
  }
  // C2 · Ida y vuelta (solo aplica antes de vender)
  if (R.C2) fila('C2', 'info', `máx. ${fmt.pct(R.C2.max, 2)}`, `Se revisa antes de cualquier venta: ida y vuelta de hasta ${fmt.pct(R.C2.max, 2)} y ${R.C2.regla_extra}.`);
  // C3 · Costo anual
  if (R.C3) {
    const c = costosAnuales(e);
    fila('C3', c.pct > R.C3.auditoria ? 'violada' : c.pct > R.C3.alerta ? 'alerta' : 'ok', fmt.pct(c.pct, 2),
      `Gastos de operaciones de los últimos 12 meses: ${fmt.usd(c.usd, 0)} = ${fmt.pct(c.pct, 2)} del patrimonio medio (alerta ${fmt.pct(R.C3.alerta, 2)}).`, 'Auditar costos: comisiones, cantidad de operaciones y fondos');
  }
  return out;
}

// Proyección sin ventas: cuántos meses de aportes al núcleo hacen falta para volver a los rangos, con precios quietos.
export function proyeccion(e, hoy = e.hoy) {
  const d = e.datos;
  // aporte mensual: el promedio de lo decidido en los últimos cierres; si no hay, ingreso menos gasto habitual
  const cierres = Object.entries(d.meses || {}).filter(([, m]) => m.origen === 'cierre').sort().slice(-3).map(([, m]) => m.aporte || 0);
  const aporte = cierres.length ? suma(cierres) / cierres.length : Math.max(0, d.perfil.ingreso_mensual_usd - d.perfil.gasto_habitual_mensual_usd);
  const nMin = d.nucleo.rango_LP[0], R5 = d.reglas.find(r => r.id === 'R5'), R6 = d.reglas.find(r => r.id === 'R6');
  const armar = (meses, meta) => {
    if (!(aporte > 0) || !isFinite(meses) || meses <= 0) return null;
    const n = Math.ceil(meses), fecha = fechas.sumarMeses(fechas.diaDelMes(hoy, 1), n);
    return { meses: n, fecha, aporte, texto: `Con aportes de ${fmt.usd(aporte)} por mes al núcleo, ${meta} en unos ${n} ${n === 1 ? 'mes' : 'meses'} (${fmt.mes(fecha)}), si los precios no cambian.` };
  };
  const bajo = (usd, tope, meta) => tope && usd / e.lp_usd > tope ? armar((usd / tope - e.lp_usd) / aporte, meta) : null;
  return {
    aporte, real: cierres.length > 0,
    nucleo: e.nucleo_lp < nMin ? armar((nMin * e.lp_usd - e.nucleo_usd) / (aporte * (1 - nMin)), `llega al ${fmt.pct(nMin, 0)}`) : null,
    satelites: R5 ? bajo(e.satelites_usd, R5.techo, `los satélites bajan del ${fmt.pct(R5.techo, 0)}`) : null,
    satelites_alerta: R5 ? bajo(e.satelites_usd, R5.alerta, `los satélites bajan del ${fmt.pct(R5.alerta, 0)}`) : null,
    satelites_objetivo: R5 ? bajo(e.satelites_usd, R5.objetivo, `los satélites llegan a su objetivo de ${fmt.pct(R5.objetivo, 0)}`) : null,
  };
}

// Cuántas veces lo habitual tiene que moverse algo para avisar, y el máximo del umbral (`tope` veces el fijo).
// Editable en los datos (alertas.volatilidad). Los mismos valores que usa el aviso al teléfono (tools/alertas.py).
export const VOLATILIDAD = { lambda: 0.94, aviso: 2.5, critico: 4, grupo: { nucleo: 1.25 }, min_datos: 40, tope: 1.5 };

// Movimientos fuertes de precio del día, en dólares. El umbral de cada activo es un múltiplo de su volatilidad
// reciente, con un máximo sobre el umbral fijo de `alertas`; sin historia (por ejemplo las ON) se usa el fijo.
// { ticker, pct, nivel, umbral, propio, topeado, grupo, porque }
export function movimientosFuertes(e) {
  const al = e.datos.alertas;
  if (!al || e.precios.origen !== 'mercado') return [];
  const par = { ...VOLATILIDAD, ...al.volatilidad, grupo: { ...VOLATILIDAD.grupo, ...al.volatilidad?.grupo } };
  const out = [];
  const revisar = (ticker, pct, grupo, serie, niveles, porque) => {
    const v = serie ? volatilidadReciente(e.historico, serie, e.hoy, par.lambda, par.min_datos) : null;
    for (const nivel of niveles) {
      const fijo = al[nivel]?.dia?.[grupo], propio = v != null ? par[nivel] * (par.grupo[grupo] ?? 1) * v : null;
      const topeado = propio != null && !!par.tope && !!fijo && propio > par.tope * fijo;
      const umbral = propio == null ? fijo : topeado ? par.tope * fijo : propio;
      if (umbral && Math.abs(pct) >= umbral) { out.push({ ticker, pct, nivel, umbral, propio: propio != null, topeado, grupo, porque: porque?.() || '' }); return; }
    }
  };
  for (const p of e.posiciones) {
    const g = p.tipo === 'on' ? 'on' : p.grupo === 'nucleo' ? 'nucleo' : p.grupo === 'satelite' && p.tipo !== 'fci' ? 'satelite' : null;
    if (!g) continue;
    const serie = p.tipo === 'cedear' ? e.ratios?.[p.ticker]?.usa || p.subyacente || p.ticker : p.tipo === 'accion_ar' ? ADR_DE_LOCAL[p.ticker] : null;
    revisar(p.ticker, p.dia_usd_pct, g, serie, ['critico', 'aviso'], p.tipo === 'cedear' ? () => porQueSeMovio(e, p.ticker, p.dia_usd_pct) : null);
  }
  const cedears = e.mercado?.cedears?.precios || {}, mios = new Set(e.posiciones.map(p => p.ticker));
  for (const w of e.datos.watchlist || []) {
    const f = cedears[w.ticker]; if (!f || mios.has(w.ticker)) continue;
    const x = (1 + (f[1] || 0) / 100) / (1 + e.cambio_mep) - 1;
    revisar(w.ticker, x, 'watchlist', e.ratios?.[w.ticker]?.usa || w.ticker, ['aviso'], () => porQueSeMovio(e, w.ticker, x));
  }
  revisar('Dólar MEP', e.cambio_mep, 'mep', 'MEP', ['critico', 'aviso']);
  return out.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

// Acción vigente por activo, para la tabla de Cartera. Los satélites y el núcleo salen del mismo reparto que el aporte del mes.
export function accionesPorActivo(e, reglas = evaluarReglas(e)) {
  const R = Object.fromEntries(reglas.map(r => [r.id, r]));
  const d = e.datos, out = {};
  const c = cascadaAporte(entradaCascada(e, proyeccion(e).aporte));
  const recibe = Object.fromEntries(c.satelites.map(s => [s.ticker, s]));
  for (const p of e.posiciones) {
    if (p.grupo === 'nucleo') out[p.ticker] = c.estado === 'objetivo' ? 'Sostener el objetivo con los aportes' : R.R3?.activa ? 'Recibe los aportes' : 'Aportar según pesos';
    else if (p.grupo === 'emergencia') out[p.ticker] = e.emergencia_usd < d.emergencia.objetivo_usd ? 'Reponer' : 'Reserva: no tocar';
    else if (recibe[p.ticker]) out[p.ticker] = `Recibe aportes hasta ${fmt.pct(recibe[p.ticker].objetivo)} de LP`;
    else out[p.ticker] = d.objetivos_por_activo[p.ticker]?.accion || 'Mantener';
  }
  return out;
}

// Objetivo (% de LP) por activo, para la tabla de Cartera.
export function objetivoDe(e, p) {
  const d = e.datos;
  if (p.grupo === 'nucleo') return d.nucleo.peso_en_LP_objetivo * (d.nucleo.pesos_internos[p.ticker] || 0);
  if (p.grupo === 'emergencia') return null;
  return d.objetivos_por_activo[p.ticker]?.objetivo ?? null;
}

// Objetivos de los satélites cargados desde la app. `edits`: { TICKER: { objetivo, recibe } } con `objetivo` en fracción de LP
// (null: sin objetivo; undefined: no se toca) y `recibe` true o false. Valida que cada objetivo sea razonable y que la suma
// de los objetivos de los satélites no pase el objetivo de R5. Devuelve { cambios: [{ ticker, objetivo?, recibe_aportes? }],
// suma, maximo, error }: con `error` no hay que guardar nada.
export function cambiosDeObjetivos(e, edits) {
  const d = e.datos, R5 = d.reglas.find(r => r.id === 'R5'), maximo = R5?.objetivo ?? null;
  const previo = t => d.objetivos_por_activo?.[t] || {};
  const cambios = [];
  for (const [ticker, x] of Object.entries(edits)) {
    const c = { ticker };
    if (x.objetivo !== undefined && (x.objetivo ?? null) !== (previo(ticker).objetivo ?? null)) c.objetivo = x.objetivo;
    if (x.recibe !== undefined && x.recibe !== (previo(ticker).recibe_aportes !== false)) c.recibe_aportes = x.recibe;
    if (Object.keys(c).length > 1) cambios.push(c);
  }
  const final = Object.fromEntries(Object.entries(d.objetivos_por_activo || {}).map(([t, o]) => [t, o.objetivo ?? null]));
  for (const c of cambios) if ('objetivo' in c) final[c.ticker] = c.objetivo;
  const suma_ = suma(Object.values(final).filter(v => v > 0));
  let error = null;
  for (const c of cambios) if ('objetivo' in c && c.objetivo != null && !(c.objetivo > 0 && c.objetivo <= 1)) error = `El objetivo de ${c.ticker} tiene que estar entre 0 y 100% de LP.`;
  if (!error && maximo != null && suma_ > maximo + 1e-9) error = `Los objetivos de los satélites suman ${fmt.pct(suma_)} de LP y el objetivo de R5 es ${fmt.pct(maximo, 0)}: bajá alguno. No se guardó nada.`;
  return { cambios, suma: suma_, maximo, error };
}

// ---------- Aporte ----------
// Reparte `usd` en unidades enteras entre los activos habilitados (el núcleo), priorizando el más subponderado.
// Entre dos igual de subponderados va primero el que está más barato contra su precio justo, y el que está más
// de un 1% caro se saltea ese día. Sin datos para calcular el precio justo, no cambia nada.
export function repartirAporte(e, usd) {
  const d = e.datos, c = d.config.costo_entrada_estimado, banda = d.nucleo.banda_interna_pp;
  const empate = d.config.empate_deficit ?? 0.001; // déficits que difieren menos que esto se consideran iguales
  const maxPrima = primaMaxima(e);
  const activos = Object.entries(d.nucleo.pesos_internos).map(([t, obj]) => {
    const p = e.posiciones.find(x => x.ticker === t);
    const j = precioJusto(e, t), justo = j && !j.revisar ? j : null;
    return { t, obj, precio: p ? p.precio_ars : null, cant0: p ? p.cantidad : 0, cant: 0, j, justo, caro: !!justo && justo.prima > maxPrima };
  }).filter(a => a.precio > 0);
  const valor = a => (a.cant0 + a.cant) * a.precio;
  const total = () => suma(activos, valor);
  const pesos = () => { const tot = total(); return Object.fromEntries(activos.map(a => [a.t, tot ? valor(a) / tot : 0])); };
  const antes = pesos();
  let ars = Math.max(0, usd) * e.mep;
  const deficit = (a, tot) => a.obj - (tot ? valor(a) / tot : 0);
  // Los salteados por precio: solo los que, de no estar caros, habrían podido recibir algo.
  const tot0 = total();
  const salteados = activos.filter(a => a.caro && a.precio * (1 + c) <= ars && deficit(a, tot0) > -banda).map(a => ({
    ticker: a.t, prima: a.justo.prima, justo_ars: a.justo.justo_ars,
    motivo: `Hoy salteá ${a.t}: está ${fmt.pct(a.justo.prima)} caro contra su precio justo (${fmt.ars(a.justo.justo_ars)}; en pantalla ${fmt.ars(a.precio)}; precios ${horaPrecios(e)}). El máximo es ${fmt.pct(maxPrima)}.`,
  }));
  for (let i = 0; i < 100000; i++) {
    const tot = total();
    const cand = activos.filter(a => !a.caro && a.precio * (1 + c) <= ars)
      .map(a => ({ a, deficit: deficit(a, tot) }))
      .filter(x => x.deficit > -banda) // nunca empujar a un ETF fuera de su banda por arriba
      .sort((x, y) => y.deficit - x.deficit);
    if (!cand.length) break;
    const elegido = cand.filter(x => cand[0].deficit - x.deficit <= empate)
      .sort((x, y) => (x.a.justo?.prima ?? 0) - (y.a.justo?.prima ?? 0))[0].a;
    elegido.cant++;
    ars -= elegido.precio * (1 + c);
  }
  const compras = activos.filter(a => a.cant > 0).map(a => ({
    ticker: a.t, cantidad: a.cant, precio: a.precio, monto_ars: a.cant * a.precio, monto_usd: a.cant * a.precio / e.mep, gastos: Math.round(a.cant * a.precio * c * 100) / 100,
    justo_ars: a.justo?.justo_ars ?? null, prima: a.justo?.prima ?? null, limite: a.justo ? precioLimite(e, a.justo.justo_ars, a.precio) : null,
    hora: a.justo ? horaPrecios(e) : null,
    revisar: !!a.j?.revisar,
  }));
  const invertido = suma(compras, x => x.monto_usd);
  const C1 = d.reglas.find(r => r.id === 'C1');
  return {
    usd, compras, salteados, invertido_usd: invertido, costo_usd: invertido * c, costo_pct: c, supera_c1: C1 ? c > C1.max : false,
    sobrante_usd: ars / e.mep, pesos_antes: antes, pesos_despues: pesos(), objetivo: d.nucleo.pesos_internos,
    habilitados: activos.map(a => a.t),
  };
}

// ---------- Aporte en cascada ----------
// El aporte del mes se reparte en este orden, midiendo todo con la cartera de DESPUÉS del aporte (largo plazo + aporte):
//   1. el núcleo, hasta su objetivo (`peso_en_LP_objetivo`) después del aporte;
//   2. los satélites habilitados, el más lejos de su objetivo primero, cada uno hasta su objetivo, su alerta (R4 o R4B),
//      el lugar que queda en R5 y, si es argentino, en R6B;
//   3. lo que sobre vuelve al núcleo.
// Con un aporte chico y el núcleo lejos de su objetivo, el núcleo se lleva todo (R3), como siempre. Con un aporte grande,
// lo que el núcleo no necesita para llegar a su objetivo les toca a los satélites aunque el núcleo hoy esté debajo.
export const APORTE_MINIMO_SATELITE_USD = 100;
const TOL = 1e-9;
const puntos = x => fmt.num(x * 100, 1);

// El reparto en dólares, sin unidades enteras ni precios: lo usan el aporte del mes y la proyección, con las mismas reglas.
//   usd, lp, nucleo, objNucleo      el aporte, el largo plazo y el núcleo de hoy (USD) y el objetivo del núcleo (fracción de LP)
//   satTotal, objSatTotal           los satélites de hoy (YPFD incluido) y el objetivo de R5 (null: sin regla)
//   arg: { usd, invertible, objetivo, alerta } | null     el riesgo argentino y R6B
//   sats: [{ ticker, valor, objetivo, alerta, regla, argentino, excluir, caro, motivoCaro, unidadUsd }]
//   minimo, apagado                  monto mínimo por satélite; interruptor general
// Devuelve { estado: 'abajo' | 'objetivo', nucleo, sostener, satelites: [{ ticker, usd, pct, objetivo }], excluidos: [{ ticker, motivo }], habilitados }.
// `estado` dice si el núcleo estaba debajo de su objetivo ANTES de aportar (es para los textos). `pct` de cada satélite es su
// peso de hoy (antes de aportar), para los textos. `habilitados` son los que cumplen todo antes de mirar montos, precio del día y mínimo.
export function cascadaAporte({ usd, lp, nucleo, objNucleo, satTotal, objSatTotal = null, arg = null, sats, minimo = APORTE_MINIMO_SATELITE_USD, apagado = false, explicar = true }) {
  usd = Math.max(0, usd || 0);
  const L = lp + usd, pct = v => L > 0 ? v / L : 0;
  const abajo = nucleo < objNucleo * lp - TOL;
  const r5Lleno = objSatTotal != null && satTotal >= objSatTotal * L - TOL;
  const argEnAlerta = !!arg && arg.invertible + usd > 0 && arg.usd > arg.alerta * (arg.invertible + usd) + TOL;
  const argTope = arg ? arg.objetivo * (arg.invertible + usd) - arg.usd : Infinity;
  const excluidos = [], habilitados = [];
  // los motivos son frases: la proyección corre esto miles de veces y no las necesita (explicar: false)
  const sale = (s, motivo, extra = null) => { if (explicar) excluidos.push({ ticker: s.ticker, motivo: typeof motivo === 'function' ? motivo() : motivo, sin_compras: !!s.sinCompras, ...extra }); };
  for (const s of sats) {
    const x = pct(s.valor);
    if (apagado) sale(s, 'los aportes a satélites están apagados');
    else if (s.excluir) sale(s, s.excluir);
    else if (!(s.objetivo > 0)) sale(s, 'no tiene objetivo cargado');
    else if (x >= s.objetivo - TOL) sale(s, () => `ya está en su objetivo (${fmt.pct(x)} de LP; objetivo ${fmt.pct(s.objetivo, 0)})`);
    else if (s.alerta != null && x > s.alerta + TOL) sale(s, () => `está en alerta de ${s.regla} (${fmt.pct(x)} de LP; alerta desde ${fmt.pct(s.alerta, 0)})`);
    else if (r5Lleno) sale(s, () => `los satélites ya están en su objetivo total (R5: ${fmt.pct(pct(satTotal))} de LP; objetivo ${fmt.pct(objSatTotal, 0)})`);
    else if (s.argentino && argEnAlerta) sale(s, () => `R6B no está en orden (riesgo argentino ${fmt.pct(arg.usd / (arg.invertible + usd))} del patrimonio invertible)`);
    else if (s.argentino && argTope <= TOL) sale(s, () => `pasaría el objetivo de R6B (riesgo argentino ${fmt.pct(arg.usd / (arg.invertible + usd))}; objetivo ${fmt.pct(arg.objetivo, 0)})`);
    else habilitados.push(s);
  }
  const sostener = Math.min(usd, Math.max(0, objNucleo * L - nucleo));
  const out = { estado: abajo ? 'abajo' : 'objetivo', nucleo: usd, sostener: usd, satelites: [], excluidos, habilitados: habilitados.map(s => s.ticker) };
  if (!(usd > 0) || sostener >= usd - TOL) return out; // el núcleo se lleva todo el aporte

  let resto = usd - sostener, satLeft = objSatTotal != null ? objSatTotal * L - satTotal : Infinity, argLeft = argTope;
  const orden = habilitados.slice().sort((a, b) => (b.objetivo - pct(b.valor)) - (a.objetivo - pct(a.valor)));
  for (const s of orden) {
    if (s.caro) { sale(s, s.motivoCaro || 'está caro contra su precio justo', { caro: true }); continue; }
    const tope = Math.min(s.objetivo * L - s.valor, s.alerta != null ? s.alerta * L - s.valor : Infinity, satLeft, s.argentino ? argLeft : Infinity);
    const monto = Math.min(resto, tope);
    if (monto < minimo - TOL && satLeft < minimo - TOL) { sale(s, () => `los satélites ya casi están en su objetivo total (R5: quedan USD ${fmt.num(Math.max(0, satLeft), 0)} de lugar; objetivo ${fmt.pct(objSatTotal, 0)} de LP, menos del mínimo de USD ${fmt.num(minimo, 0)} por satélite)`); continue; }
    if (monto < minimo - TOL) { sale(s, () => `le tocarían USD ${fmt.num(Math.max(0, monto), 0)}, menos del mínimo de USD ${fmt.num(minimo, 0)} por satélite`); continue; }
    if (s.unidadUsd > 0 && monto < s.unidadUsd - TOL) { sale(s, () => `con USD ${fmt.num(monto, 0)} no alcanza para una unidad`); continue; }
    out.satelites.push({ ticker: s.ticker, usd: monto, pct: lp > 0 ? s.valor / lp : 0, pct_despues: pct(s.valor + monto), objetivo: s.objetivo });
    resto -= monto; satLeft -= monto; if (s.argentino) argLeft -= monto;
  }
  out.sostener = sostener;
  out.nucleo = usd - out.satelites.reduce((a, s) => a + s.usd, 0);
  return out;
}

// Lo que la cascada necesita saber de la cartera y no cambia de un mes al otro: objetivos, topes y reglas. La proyección
// arma esto una vez y le va poniendo los valores de cada camino; el aporte del mes se lo pone con `entradaCascada`.
// `valor`, `caro` y `unidadUsd` de cada satélite se completan después.
export function plantillaCascada(e) {
  const d = e.datos, R = id => d.reglas.find(r => r.id === id);
  const riesgoAr = new Set(d.posiciones.filter(p => p.riesgo_ar).map(p => p.ticker));
  const sats = e.posiciones.filter(p => p.grupo === 'satelite').map(p => {
    const o = d.objetivos_por_activo?.[p.ticker], regla = p.bloque === 'satelite_volatil' ? 'R4B' : 'R4';
    return {
      ticker: p.ticker, valor: 0, objetivo: o?.objetivo ?? null, alerta: R(regla)?.alerta ?? null, regla, argentino: riesgoAr.has(p.ticker), sinCompras: o?.accion === 'Sin compras',
      excluir: o?.recibe_aportes === false ? 'tiene "Recibe aportes" en no'
          : !['cedear', 'accion_ar'].includes(p.tipo) ? 'solo se compran CEDEAR y acciones locales'
            : !(p.precio_ars > 0) ? 'no tiene precio' : null,
      caro: false, motivoCaro: null, unidadUsd: 0,
    };
  });
  const R5 = R('R5'), R6B = R('R6B');
  return {
    sats, argentinos: [...riesgoAr], objNucleo: d.nucleo.peso_en_LP_objetivo, objSatTotal: R5?.objetivo ?? null,
    r6b: R6B ? { objetivo: R6B.objetivo, alerta: R6B.alerta } : null, restaInvertible: d.emergencia.meses_min * d.perfil.gasto_habitual_mensual_usd,
    minimo: d.config.aporte_minimo_satelite_usd ?? APORTE_MINIMO_SATELITE_USD, apagado: d.config.aportes_a_satelites === false,
  };
}

function entradaCascada(e, usd) {
  const P = plantillaCascada(e), c = e.datos.config.costo_entrada_estimado, maxPrima = primaMaxima(e);
  for (const s of P.sats) {
    const p = e.posiciones.find(x => x.ticker === s.ticker);
    const j = p.tipo === 'cedear' ? precioJusto(e, p.ticker) : null, justo = j && !j.revisar ? j : null;
    s.valor = p.valor_usd; s.caro = !!justo && justo.prima > maxPrima;
    s.motivoCaro = justo ? `está ${fmt.pct(justo.prima)} caro contra su precio justo (el máximo es ${fmt.pct(maxPrima)})` : null;
    s.unidadUsd = p.precio_ars > 0 ? p.precio_ars * (1 + c) / e.mep : 0;
  }
  return {
    usd, lp: e.lp_usd, nucleo: e.nucleo_usd, objNucleo: P.objNucleo, satTotal: e.satelites_usd, objSatTotal: P.objSatTotal,
    arg: P.r6b ? { usd: e.argentina_usd, invertible: e.invertible_usd, ...P.r6b } : null,
    sats: P.sats, minimo: P.minimo, apagado: P.apagado,
  };
}

// Satélites que hoy podrían recibir aportes (sin mirar montos): tienen objetivo, están abajo de él y sus reglas están en orden.
export const satelitesHabilitados = e => cascadaAporte(entradaCascada(e, 0)).habilitados;

// Cómo se van a repartir los aportes en general (sin un monto): para la nota de Aportar y para R3.
// { estado: 'abajo' | 'objetivo', habilitados, motivo (por qué ninguno, o null), texto }
export function situacionAporte(e) {
  const c = cascadaAporte(entradaCascada(e, 0)), obj = fmt.pct(e.datos.nucleo.peso_en_LP_objetivo, 0);
  const motivo = c.habilitados.length ? null : motivoSinSatelites(c);
  const texto = c.estado === 'abajo' ? `El núcleo es ${fmt.pct(e.nucleo_lp)} de LP, abajo de su objetivo (${obj}): los aportes van todos al núcleo, primero a lo que está más lejos de su peso.`
    : c.habilitados.length ? `El núcleo está en su objetivo (${obj}): una parte lo sostiene y el resto va a los satélites que están abajo del suyo (${c.habilitados.join(', ')}); lo que sobre vuelve al núcleo.`
      : `El núcleo está en su objetivo (${obj}), pero ningún satélite puede recibir aportes: ${motivo}. Todo va al núcleo.`;
  return { estado: c.estado, habilitados: c.habilitados, motivo, texto };
}

// En una frase por qué ningún satélite recibe nada.
function motivoSinSatelites(c) {
  const x = c.excluidos.filter(m => !m.sin_compras); // lo que cargaste como "Sin compras" (YPFD) no se explica: ya lo decidiste
  if (!x.length) return 'no hay satélites en la cartera';
  if (x.every(m => m.motivo === 'no tiene objetivo cargado')) return 'ningún satélite tiene objetivo cargado';
  if (x.length > 1 && x.every(m => m.motivo === x[0].motivo)) return `ningún satélite puede recibir: ${x[0].motivo}`;
  // un satélite caro se explica una sola vez, con sus números, en lo salteado por precio: acá solo se nombra
  return x.map(m => m.caro ? `${m.ticker} está caro hoy` : `${m.ticker} ${m.motivo}`).join('; ');
}

// Por qué el aporte se reparte como se reparte, en una o dos oraciones. Si el aporte es más de la mitad del largo plazo, agrega el aviso.
export const MUCHO_DE_UNA_VEZ = 'Es mucho de una vez: cambia bastante los pesos de tu cartera. Revisá el reparto antes de comprar.';
function textoCascada(e, usd, c) {
  const t = textoReparto(e, usd, c);
  return e.lp_usd > 0 && usd > e.lp_usd / 2 ? `${t} ${MUCHO_DE_UNA_VEZ}` : t;
}
function textoReparto(e, usd, c) {
  const d = e.datos, obj = fmt.pct(d.nucleo.peso_en_LP_objetivo, 0), resto = c.nucleo - c.sostener;
  if (c.estado === 'abajo') {
    const base = `El núcleo es ${fmt.pct(e.nucleo_lp)} de LP, abajo de su objetivo (${obj})`;
    if (c.sostener >= usd - 0.5) return `${base}: todo el aporte va al núcleo, primero a lo que está más lejos de su peso.`;
    // el aporte alcanza para llevar el núcleo a su objetivo y todavía sobra
    if (!c.satelites.length) return `${base}, pero con este monto llega a su objetivo y todavía sobra. Ningún satélite recibe: ${motivoSinSatelites(c)}. Todo el aporte va al núcleo.`;
    const mismo = c.satelites.every(s => Math.abs(s.objetivo - c.satelites[0].objetivo) < TOL && s.pct_despues >= s.objetivo - 1e-6);
    const quedan = mismo ? `que quedan en su ${fmt.pct(c.satelites[0].objetivo, 0)}`
      : `que quedan en ${unidos(c.satelites.map(s => `${s.ticker} ${fmt.pct(s.pct_despues)}`))}`;
    return `Con este monto, el núcleo llega a su objetivo (${obj}) con ${fmt.usd(c.sostener)}; ${fmt.usd(c.satelites.reduce((a, s) => a + s.usd, 0))} van a ${unidos(c.satelites.map(s => s.ticker))}, ${quedan}${resto >= 0.5 ? `; los otros ${fmt.usd(resto)} vuelven al núcleo` : ''}.`;
  }
  const arriba = e.nucleo_lp > d.nucleo.peso_en_LP_objetivo + 0.005;
  const estado = arriba ? `El núcleo está arriba de su objetivo (${fmt.pct(e.nucleo_lp)}; objetivo ${obj})` : `El núcleo está en su objetivo (${obj})`;
  if (!c.satelites.length) return `${estado}: todo el aporte va al núcleo para sostenerlo. Ningún satélite recibe: ${motivoSinSatelites(c)}.`;
  const nombre = s => `${s.ticker}${c.satelites.length > 1 ? ` (${puntos(s.objetivo - s.pct)} puntos abajo del suyo)` : `, que está ${puntos(s.objetivo - s.pct)} puntos abajo del suyo`}`;
  const sats = c.satelites.map(s => `${fmt.usd(s.usd)} a ${nombre(s)}`);
  return `${estado}: ${c.sostener >= 0.5 ? `${fmt.usd(c.sostener)} van al núcleo para sostenerlo y ` : ''}${unidos(sats)}.${resto >= 0.5 ? ` Los otros ${fmt.usd(resto)} vuelven al núcleo: ningún otro satélite puede recibirlos hoy.` : ''}`;
}

// Reparte `usd` en unidades enteras entre el núcleo y los satélites habilitados (ver arriba). Mismo formato que
// repartirAporte, más: reparto { estado, nucleo_usd, sostener_usd, satelites_usd }, satelites (los que reciben),
// excluidos (los que no, con el motivo), satelites_habilitados y texto (el por qué).
// Si no hay nada para los satélites, la parte del núcleo es exactamente la de repartirAporte.
export function repartirAporteTotal(e, usd) {
  const d = e.datos, c1 = d.config.costo_entrada_estimado, S = entradaCascada(e, usd), c = cascadaAporte(S);
  const nuc = repartirAporte(e, c.nucleo);
  const compras = nuc.compras.slice(), salteados = nuc.salteados.slice(), satelites = [];
  let sobrante = nuc.sobrante_usd;
  for (const s of c.satelites) {
    const p = e.posiciones.find(x => x.ticker === s.ticker), j = p.tipo === 'cedear' ? precioJusto(e, p.ticker) : null, justo = j && !j.revisar ? j : null;
    const cant = Math.floor(s.usd * e.mep / (p.precio_ars * (1 + c1)) + 1e-9);
    if (cant < 1) { sobrante += s.usd; continue; }
    const monto_ars = cant * p.precio_ars, monto_usd = monto_ars / e.mep;
    compras.push({
      ticker: s.ticker, cantidad: cant, precio: p.precio_ars, monto_ars, monto_usd, gastos: Math.round(monto_ars * c1 * 100) / 100,
      justo_ars: justo?.justo_ars ?? null, prima: justo?.prima ?? null, limite: justo ? precioLimite(e, justo.justo_ars, p.precio_ars) : null,
      hora: justo ? horaPrecios(e) : null, revisar: !!j?.revisar, destino: 'satelite',
    });
    sobrante += s.usd - monto_usd * (1 + c1);
    satelites.push({ ...s, cantidad: cant, monto_usd, pct_antes: s.pct, pct_despues: (p.valor_usd + monto_usd) / (e.lp_usd + usd), abajo_pp: s.objetivo - s.pct });
  }
  // lo que hoy se saltea por caro, con el mismo aviso que el núcleo
  for (const s of S.sats) if (s.caro && c.habilitados.includes(s.ticker) && c.estado === 'objetivo' && usd > 0) {
    const p = e.posiciones.find(x => x.ticker === s.ticker), j = precioJusto(e, s.ticker);
    salteados.push({ ticker: s.ticker, prima: j.prima, justo_ars: j.justo_ars, motivo: `Hoy salteá ${s.ticker}: está ${fmt.pct(j.prima)} caro contra su precio justo (${fmt.ars(j.justo_ars)}; en pantalla ${fmt.ars(p.precio_ars)}; precios ${horaPrecios(e)}). El máximo es ${fmt.pct(primaMaxima(e))}.` });
  }
  const hay = satelites.length > 0, invertido = hay ? suma(compras, x => x.monto_usd) : nuc.invertido_usd;
  return {
    ...nuc, usd, compras, salteados, invertido_usd: invertido, costo_usd: hay ? invertido * c1 : nuc.costo_usd, sobrante_usd: sobrante,
    reparto: { estado: c.estado, nucleo_usd: c.nucleo, sostener_usd: c.sostener, satelites_usd: suma(c.satelites, s => s.usd) },
    satelites, excluidos: c.excluidos, satelites_habilitados: c.habilitados, texto: textoCascada(e, usd, c),
    // los que no reciben por no tener objetivo (solo si hay plata para los satélites): la pantalla dice una vez dónde cargarlo
    sin_objetivo: c.sostener < usd - 0.5 ? c.excluidos.filter(x => x.motivo === 'no tiene objetivo cargado').map(x => x.ticker) : [],
    mucho_de_una_vez: e.lp_usd > 0 && usd > e.lp_usd / 2,
  };
}

// Una línea por compra, con el precio límite que sale del precio justo (o el de pantalla si no se puede calcular).
export function textoCompra(c) {
  const cuando = c.limite && c.hora ? `; precios ${c.hora}` : '';
  if (c.moneda === 'USD') return `Comprá ${fmt.cant(c.cantidad)} ${c.especie} con tus dólares · orden límite a ${c.limite ? '' : '≈ '}USD ${fmt.num(c.limite || c.precio, 2)} · plazo 24 hs (es ${c.ticker} en dólares: no sale más cara que en pesos${cuando})`;
  const base = `Comprá ${fmt.cant(c.cantidad)} ${c.ticker} · orden límite a ${c.limite ? '' : '≈ '}${fmt.ars(c.limite || c.precio)} · plazo 24 hs`;
  if (c.limite) return `${base} (precio justo ${fmt.ars(c.justo_ars)}; en pantalla ${fmt.ars(c.precio)}, ${textoPrima(c.prima)}${cuando})`;
  return c.revisar ? `${base}. Antes revisá el ratio de ${c.ticker}: los precios no cierran y no hay precio justo` : base;
}
// Lo mismo para una venta: ventana, límite desde el precio justo y, si está barato, que conviene esperar.
export function comoVender(e, p, cantidad) {
  const j = paraVender(e, p.ticker), base = `Vendé ${fmt.cant(cantidad)} ${p.ticker} · orden límite a ${j?.limite ? '' : '≈ '}${fmt.ars(j?.limite || p.precio_ars)} · plazo 24 hs`;
  const linea = !j ? base : j.revisar ? `${base}. Antes revisá el ratio de ${p.ticker}: los precios no cierran y no hay precio justo`
    : `${base} (precio justo ${fmt.ars(j.justo_ars)}; en pantalla ${fmt.ars(j.precio_ars)}, ${textoPrima(j.prima)}; precios ${j.hora})`;
  return [textoVentana(e.feriados, e.hoy, { vender: true }), linea,
    j?.barato ? `Hoy ${p.ticker} está ${textoPrima(j.prima)} contra su precio justo: esperá a que se acomode antes de vender` : null,
    p.tipo === 'cedear' ? avisoPrecioJusto(e) : null].filter(Boolean);
}
// La línea principal de un paso de compra o de venta: qué, cuánto, límite y ventana. El precio justo, la hora de los precios
// y lo salteado quedan en el detalle (`como`).
const unidos = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`;
const montoLimite = (c, limite, precio) => `${limite ? '' : '≈ '}${c.moneda === 'USD' ? 'USD ' + fmt.num(limite || precio, 2) : fmt.ars(limite || precio)}`;
export function lineaCompra(e, hoy, rep) {
  const ventana = ventanaCorta(e.feriados, hoy);
  if (!rep.compras.length) return `Hoy conviene esperar${rep.salteados?.length ? `: ${unidos(rep.salteados.map(s => `${s.ticker} está ${fmt.pct(s.prima)} caro contra su precio justo`))}` : ''}. Ventana: ${ventana}.`;
  const que = rep.compras.map(c => `${fmt.cant(c.cantidad)} ${c.moneda === 'USD' ? c.especie : c.ticker} (límite ${montoLimite(c, c.limite, c.precio)})`);
  return `Comprá ${unidos(que)}; ${ventana}.`;
}
export function lineaVenta(e, p, cantidad) {
  const j = paraVender(e, p.ticker);
  return `Vendé ${fmt.cant(cantidad)} ${p.ticker} (límite ${montoLimite(p, j?.limite, p.precio_ars)}); ${ventanaCorta(e.feriados, e.hoy)}.`;
}
// La ventana, las compras, lo salteado por precio y, si no hay precio justo por el horario, por qué.
// Por qué cada satélite que no recibe (solo cuando el núcleo ya está en su objetivo; antes no hay nada que explicar).
// Un satélite caro ya está explicado arriba, en lo salteado por precio: no se explica dos veces.
const detalleSatelites = rep => {
  const sin = rep.sin_objetivo || [];
  const lista = (rep.reparto?.estado === 'objetivo' || rep.satelites?.length)
    ? (rep.excluidos || []).filter(x => !x.sin_compras && !sin.includes(x.ticker) && !(rep.salteados || []).some(s => s.ticker === x.ticker)).map(x => `${x.ticker}: no recibe, ${x.motivo}`) : [];
  return sin.length ? [...lista, `${unidos(sin)} no ${sin.length > 1 ? 'tienen' : 'tiene'} objetivo cargado: cargalo en Informes → Trimestral → Satélites para que ${sin.length > 1 ? 'reciban' : 'reciba'} aportes`] : lista;
};
const comoComprar = (e, hoy, rep) => [textoVentana(e.feriados, hoy), ...rep.compras.map(textoCompra), ...(rep.salteados || []).map(s => s.motivo), avisoPrecioJusto(e)].filter(Boolean);

// Cierre del mes anterior (extracto cargado y monto elegido), si existe.
export function cierreDe(e, mes) {
  const c = e.datos.meses?.[fechas.mes(fechas.sumarMeses(mes + '-01', -1))];
  return c && c.origen === 'cierre' ? c : null;
}

// Monto del aporte del mes: lo decidido al cerrar el mes anterior; si no, lo cargado para el mes;
// si no, una estimación: ingreso − gasto habitual − lo que va a objetivos externos.
export function aporteDelMes(e, mes) {
  const d = e.datos, m = d.meses?.[mes], cierre = cierreDe(e, mes);
  if (cierre) return Math.max(0, cierre.aporte || 0);
  if (m && m.aporte > 0) return m.aporte;
  const externos = m ? (m.vacaciones || 0) + (m.auto || 0) : suma(d.objetivos_externos || [], o => o.aporte_mensual_usd || 0);
  const ingreso = m?.ingreso ?? d.perfil.ingreso_mensual_usd, gasto = m?.gasto ?? d.perfil.gasto_habitual_mensual_usd;
  return Math.max(0, ingreso - gasto - externos);
}

// Parte del ahorro del mes que va a la reserva: todo si está bajo el mínimo; una fracción si está entre el mínimo y el objetivo.
export function paraEmergencia(e, ahorro) {
  const d = e.datos, falta = Math.max(0, d.emergencia.objetivo_usd - e.emergencia_usd);
  if (falta <= 1 || ahorro <= 0) return 0;
  const R1 = d.reglas.find(r => r.id === 'R1') || {};
  const fraccion = e.meses_emergencia < d.emergencia.meses_min ? 1 : (R1.pct_ahorro_bajo_objetivo ?? 1);
  return Math.min(falta, ahorro * fraccion);
}

// Cuánto invertir con el sobrante real del mes. Devuelve un rango y por qué; el monto final lo elige la persona.
export function recomendarAporte(e, { ingreso, gasto, externos = 0 }) {
  const d = e.datos, p = d.perfil;
  const sobrante = ingreso - gasto - externos;
  const tasa = ingreso > 0 ? (ingreso - gasto) / ingreso : 0;
  const disponible = Math.max(0, sobrante);
  const faltaEmergencia = Math.max(0, d.emergencia.objetivo_usd - e.emergencia_usd);
  const aEmergencia = paraEmergencia(e, disponible);
  const maximo = disponible - aEmergencia;
  const minimo = Math.min(maximo, Math.max(0, p.piso_tasa_ahorro * ingreso - aEmergencia));
  const motivos = [];
  if (sobrante <= 0) motivos.push(`Este mes el gasto (${fmt.usd(gasto)}) ${externos ? 'más lo que separaste ' : ''}se llevó todo el ingreso: no queda sobrante para invertir.`);
  else {
    motivos.push(`Ahorraste ${fmt.pct(tasa, 0)} del ingreso (meta ${fmt.pct(p.meta_tasa_ahorro, 0)}, piso ${fmt.pct(p.piso_tasa_ahorro, 0)}).`);
    if (aEmergencia > 0) motivos.push(`Primero van ${fmt.usd(aEmergencia)} al fondo de emergencia, que está ${fmt.usd(faltaEmergencia)} por debajo de su objetivo${e.meses_emergencia < d.emergencia.meses_min ? ' y bajo el mínimo: va todo el ahorro' : ': va una parte del ahorro, el resto se invierte'}.`);
    else motivos.push(`El fondo de emergencia está completo (${fmt.num(e.meses_emergencia, 1)} meses de gasto), así que todo el sobrante puede ir a la cartera.`);
    if (tasa < p.piso_tasa_ahorro) motivos.push(`Ojo: quedaste por debajo del piso de ahorro. Antes de invertir más, conviene revisar el gasto (regla R2).`);
    else if (minimo < maximo) motivos.push(`Como mínimo, ${fmt.usd(minimo)}: es el piso de ahorro. Lo que no inviertas queda en el banco.`);
  }
  return { sobrante, tasa, disponible, a_emergencia: aEmergencia, minimo, maximo, sugerido: maximo, motivos };
}

// ---------- Planificador ----------
// Devuelve { pasos, vigentes, proxima, reglas }. `pasos` ya viene ordenado por prioridad y sin lo hecho, descartado o pospuesto.
export function planificador(e, hoy = e.hoy) {
  const d = e.datos, cfg = d.config, reglas = evaluarReglas(e);
  const R = Object.fromEntries(reglas.map(r => [r.id, r]));
  const mes = fechas.mes(hoy), anio = fechas.anio(hoy), nMes = fechas.nMes(hoy);
  const soloObs = !!R.R7?.activa;
  const pasos = [];
  const agregar = p => {
    const s = d.pasos?.[p.id];
    if (s && (s.estado === 'hecho' || s.estado === 'descartado')) return;
    if (s && s.estado === 'pospuesto' && s.hasta > hoy) return;
    pasos.push({ prioridad: PRIORIDAD[p.tipo] || 9, como: [], ...p });
  };

  // 5 · Emergencia por debajo del objetivo: se repone con el ahorro del mes (todo si está bajo el mínimo; una parte si no)
  const faltaEmergencia = Math.max(0, d.emergencia.objetivo_usd - e.emergencia_usd);
  const ahorroMes = aporteDelMes(e, mes);
  const aReserva = paraEmergencia(e, ahorroMes);
  if (faltaEmergencia > 1) {
    const v = d.emergencia.vehiculos[0], monto = aReserva > 0 ? aReserva : faltaEmergencia;
    agregar({
      id: `emergencia-${mes}`, tipo: 'emergencia', titulo: `Sumá ${fmt.usd(monto)} al fondo de emergencia`,
      porque: `La reserva tiene ${fmt.usd(e.emergencia_usd)} y el objetivo es ${fmt.usd(d.emergencia.objetivo_usd)} (${fmt.num(e.meses_emergencia, 1)} meses de gasto). ${R.R1?.nivel === 'violada' ? 'Regla R1: está bajo el mínimo, así que va todo el ahorro y los satélites quedan suspendidos.' : `Regla R1: ${R.R1?.accion || 'se repone antes de invertir'}.`}`,
      como: [`En Balanz: Fondos → ${v} → Suscribir ${fmt.usd(monto)}`, 'Cuando esté hecho, marcá Hecho y cargá el monto real'],
      accion: { tipo: 'suscripcion', ticker: v, usd: monto },
    });
  }
  if (R.R1?.nivel === 'info') agregar({
    id: `reserva-exceso-${anio}-T${Math.ceil(nMes / 3)}`, tipo: 'pendiente', titulo: `Decidí qué hacer con ${fmt.usd(e.emergencia_usd - d.emergencia.objetivo_usd)} de reserva de más`,
    porque: `Regla R1: ${R.R1.detalle}`, como: ['Si no tiene un destino con fecha (viaje, compra), puede pasar a la cartera de largo plazo', 'No rescates nada sin decidir antes a dónde va'],
  });

  // 2 · Reglas que piden algo concreto ahora (las permanentes van en `vigentes`)
  if (R.R2?.nivel === 'violada') agregar({ id: `r2-${mes}`, tipo: 'regla', titulo: 'Revisá el gasto del mes', porque: `Regla R2: ${R.R2.detalle}`, como: ['Mirá los tres gastos más grandes del mes y decidí cuál recortar', 'Mientras tanto, nada de compras de satélites'] });
  for (const id of ['R4', 'R4B']) if (R[id]?.nivel === 'violada') {
    const r = d.reglas.find(x => x.id === id);
    for (const p of e.posiciones.filter(p => p.grupo === 'satelite' && (id === 'R4B') === (p.bloque === 'satelite_volatil') && p.pct_lp > r.duro)) {
      const hasta = r.vender_hasta === 'objetivo' ? (d.objetivos_por_activo[p.ticker]?.objetivo ?? r.alerta) : r.alerta;
      const vender = Math.ceil((p.valor_usd - hasta * e.lp_usd) / (p.precio_ars / e.mep));
      agregar({
        id: `duro-${p.ticker}-${mes}`, tipo: 'regla', titulo: `Reducí ${p.ticker}: vendé ${fmt.cant(vender)} unidades`,
        porque: `Regla ${id}: ${p.ticker} pesa ${fmt.pct(p.pct_lp)} de LP y el tope duro es ${fmt.pct(r.duro, 0)}. Es la única regla que pide vender.`,
        como: [r.antes_de_vender || 'Revisá el costo de ida y vuelta antes de vender', ...comoVender(e, p, vender), 'Con lo que entre, comprá núcleo (aparece como paso cuando registres la venta)', 'Registrá la venta en ⋯ → Registrar cobro o venta'],
        usaPrecios: true, compacto: { principal: lineaVenta(e, p, vender) },
      });
    }
  }
  if (R.C1?.nivel === 'violada') agregar({ id: `c1-${mes}`, tipo: 'regla', titulo: 'Revisá las comisiones de compra', porque: `Regla C1: ${R.C1.detalle}`, como: ['Compará la comisión del último boleto con el tarifario de Balanz', 'Evitá órdenes chicas: el mínimo por operación sube el costo'] });
  if (R.C3?.activa) agregar({ id: `c3-${anio}-T${Math.ceil(nMes / 3)}`, tipo: 'regla', titulo: 'Auditá los costos del año', porque: `Regla C3: ${R.C3.detalle}`, como: ['Abrí Informes → Rendimiento y mirá el costo acumulado', 'Reducí la cantidad de operaciones o juntá compras'] });

  // 1 · Aporte mensual
  const cobro = fechas.diaDelMes(hoy, cfg.dia_cobro);
  const yaAporto = d.cashflows_externos_usd.some(a => a.usd > 0 && fechas.mes(a.fecha) === mes); // un retiro no es el aporte del mes
  if (hoy >= cobro && !yaAporto) {
    const monto = aporteDelMes(e, mes);
    const paraNucleo = Math.max(0, monto - aReserva);
    if (paraNucleo >= 1) {
      const rep = repartirAporteTotal(e, paraNucleo);
      const cierre = cierreDe(e, mes), mesPrevio = fmt.mes(fechas.sumarMeses(mes + '-01', -1)).split(' de ')[0];
      const motivos = [cierre
        ? `Al cerrar ${mesPrevio} gastaste ${fmt.usd(cierre.gasto)} de ${fmt.usd(cierre.ingreso)} y elegiste invertir ${fmt.usd(monto)}.`
        : `Es una estimación con tu gasto habitual (${fmt.usd(d.perfil.ingreso_mensual_usd)} − ${fmt.usd(d.perfil.gasto_habitual_mensual_usd)})${aReserva > 0 ? `; ${fmt.usd(aReserva)} van a emergencia` : ''}. Con el extracto de ${mesPrevio} sale el número real.`];
      if (R.R3?.activa) motivos.push(`Regla R3: el núcleo es ${fmt.pct(e.nucleo_lp)} de LP (mínimo ${fmt.pct(d.nucleo.rango_LP[0], 0)}), así que todo va al núcleo.`);
      else motivos.push(rep.texto);
      if (R['R3B-E']?.activa) motivos.push(`Regla R3B-E: ${R['R3B-E'].accion}.`);
      agregar({
        id: `aporte-${mes}`, tipo: 'aporte', titulo: `Aportá ${fmt.usd(paraNucleo)}`, porque: motivos.join(' '),
        como: [`Transferí ${fmt.usd(paraNucleo)} a Balanz (≈ ${fmt.ars(paraNucleo * e.mep)})`, ...comoComprar(e, hoy, rep), ...detalleSatelites(rep),
          `Costo estimado ${fmt.usd(rep.costo_usd, 2)} (${fmt.pct(rep.costo_pct, 2)}) · sobran ≈ ${fmt.usd(rep.sobrante_usd, 2)} en caja`],
        accion: { tipo: 'aporte', usd: paraNucleo, compras: rep.compras, extra: cierre ? null : { destino: '#aportar/mes', etiqueta: 'Calcular con el extracto' } },
        usaPrecios: true, compacto: { principal: lineaCompra(e, hoy, rep) },
      });
    }
  }

  // 4 · Flujos: aviso previo, registro del cobro y reinversión de la caja
  for (const f of e.calendario.flujos || []) {
    const p = e.posiciones.find(x => x.ticker === f.ticker);
    if (!p || !p.cantidad) continue;
    const usd = f.por_vn * p.cantidad;
    const que = { cupon: 'el cupón', dividendo: 'el dividendo', amortizacion: 'la devolución de capital' }[f.tipo] || 'el pago';
    const ref = `${f.ticker}-${f.fecha}-${f.tipo}`;
    const cobrado = (d.cobros || []).some(c => c.ref === ref);
    if (hoy >= f.fecha && !cobrado && fechas.dias(f.fecha, hoy) <= 120) agregar({
      id: `cobro-${ref}`, tipo: 'flujo', titulo: `Registrá ${que} de ${f.ticker}: ≈ ${fmt.usd(usd, 2)}`,
      porque: `${f.detalle}. Se pagó el ${fmt.fecha(f.fecha)}${R.R6 ? '; por la regla R6 va al núcleo' : ''}.`,
      como: ['Fijate en Balanz → Movimientos que se haya acreditado', 'Marcá Hecho y cargá el monto que te llegó: después te digo qué comprar'],
      accion: { tipo: 'cobro', ticker: f.ticker, clase: f.tipo, usd, ref, fecha: f.fecha },
    });
    else if (hoy < f.fecha && fechas.dias(hoy, f.fecha) <= cfg.dias_aviso_flujo) agregar({
      id: `aviso-${ref}`, tipo: 'aviso', informativo: true, titulo: `El ${fmt.fechaLarga(f.fecha)} cobrás ${que} de ${f.ticker}: ≈ ${fmt.usd(usd, 2)}`,
      porque: `${f.detalle}. Cuando se acredite, va al núcleo.`, como: ['No hay que hacer nada todavía'],
    });
  }
  if (e.caja_usd >= cfg.caja_minima_reinversion_usd) {
    const rep = conDolares(e, repartirAporte(e, e.caja_usd), dolaresEnCaja(e));
    if (rep.compras.length || rep.salteados.length) agregar({
      // si hoy no conviene nada, marcarlo solo vale por hoy: el paso con las compras vuelve otro día
      id: rep.compras.length ? `reinvertir-${mes}` : `reinvertir-espera-${hoy}`, tipo: 'flujo',
      titulo: rep.compras.length ? `Reinvertí ${fmt.usd(rep.invertido_usd)} de caja en el núcleo` : `Reinvertí ${fmt.usd(e.caja_usd)} de caja: hoy conviene esperar`,
      porque: `Hay ${fmt.usd(e.caja_usd, 2)} sin invertir en la cuenta (cupones, dividendos o sobrantes). Cupones y dividendos van al núcleo.`,
      como: comoComprar(e, hoy, rep), accion: rep.compras.length ? { tipo: 'compra', usd: e.caja_usd, compras: rep.compras } : undefined,
      usaPrecios: true, compacto: { principal: lineaCompra(e, hoy, rep) },
    });
  }

  // 6 · Datos viejos
  const antig = fechas.dias(e.fecha_resumen, hoy);
  if (antig > cfg.dias_resumen_viejo) agregar({
    id: `excel-${e.fecha_resumen}`, tipo: 'datos', titulo: 'Cargá el reporte de Balanz',
    porque: `El último resumen cargado es del ${fmt.fecha(e.fecha_resumen)} (hace ${antig} días). Sin eso, cantidades y costos pueden estar desactualizados.`,
    como: ['En Balanz: "Resultados del período"', 'Período hasta hoy y "Posición final"', 'Acá: menú ⋯ → Reporte de Balanz, y elegí el CSV'],
    accion: { tipo: 'importar' },
  });

  // 7 · Revisión trimestral
  if ([1, 4, 7, 10].includes(nMes)) agregar({
    id: `trimestral-${anio}-T${Math.ceil(nMes / 3)}`, tipo: 'trimestral', titulo: 'Hacé la revisión trimestral',
    porque: 'Enero, abril, julio y octubre: diez minutos para ver si el plan sigue funcionando.',
    como: ['Benchmark: ¿vas igual o mejor que SPY?', 'Costos: ¿debajo de la alerta de C3?', 'Satélites: ¿alguno fuera de su banda?', 'Watchlist: ¿sigue teniendo sentido cada nombre?'],
    accion: { tipo: 'ir', destino: '#informes/trimestral', etiqueta: 'Abrir el informe' },
  });

  // 8 · Pendientes de datos
  d.cashflows_externos_usd.forEach((a, i) => {
    if (a.fecha_estimada) agregar({
      id: `fecha-aporte-${a.usd}-${i}`, tipo: 'pendiente', titulo: `Confirmá la fecha del aporte de ${fmt.usd(a.usd)}`,
      porque: `Está cargado con fecha estimada (${fmt.fecha(a.fecha)}). La fecha exacta cambia el cálculo del rendimiento anual.`,
      como: ['Buscá la transferencia en el home banking o en Balanz → Movimientos', 'Marcá Hecho y cargá la fecha'],
      accion: { tipo: 'fecha_aporte', indice: i, fecha: a.fecha, usd: a.usd },
    });
  });

  const br = brechaAportes(e);
  if (br.relevante) agregar({
    id: 'revisar-aportes', tipo: 'pendiente', titulo: 'Revisá si falta cargar algún aporte',
    porque: `Lo que hoy tenés costó ${fmt.usd(br.costo)} y los aportes cargados suman ${fmt.usd(br.aportado)}: hay ${fmt.usd(br.brecha)} sin explicar. Puede faltar algún aporte, o parte se compró con ganancias de ventas anteriores. Si faltan aportes, el rendimiento anual que muestra Informes está inflado.`,
    como: ['Mirá en Balanz → Movimientos los ingresos de dinero (transferencias desde el banco)', 'Compará con la lista de aportes de Informes → Rendimiento', 'Cargá cada aporte que falte; si está todo bien, descartá este paso'],
    accion: { tipo: 'menu', seccion: 'movimiento', arg: 'aporte_historico', etiqueta: 'Cargar un aporte' },
  });

  // Predicciones vencidas sin marcar
  for (const p of d.predicciones || []) {
    if (typeof p.cumplio === 'boolean' || !(p.vence <= hoy)) continue;
    agregar({
      id: `prediccion-${p.id}`, tipo: 'prediccion', titulo: `¿Se cumplió? ${p.ticker && !p.texto.includes(p.ticker) ? p.ticker + ': ' : ''}${p.texto.length > 70 ? p.texto.slice(0, 70).trimEnd() + '…' : p.texto}`,
      porque: `El ${fmt.fecha(p.fecha)} anotaste, con ${fmt.pct(p.probabilidad, 0)} de probabilidad: "${p.texto}". Venció el ${fmt.fecha(p.vence)}.`,
      como: [p.cambio ? `Dijiste que cambiarías de idea si: ${p.cambio}` : null, 'Marcá Hecho y elegí si se cumplió'].filter(Boolean),
      accion: { tipo: 'prediccion', ref: p.id },
    });
  }

  // 10 · Fin de año
  if (nMes === 12 || nMes === 1) {
    const ej = nMes === 12 ? anio : anio - 1;
    agregar({
      id: `anual-${ej}`, tipo: 'anual', titulo: `Generá el informe ${ej} para Bienes Personales y Ganancias`,
      porque: 'Fin de año: tu contador necesita las tenencias al 31/12, los resultados realizados y lo cobrado.',
      como: ['Abrí Informes → Contador', nMes === 12 ? 'Volvé a generarlo después del 31/12 para tener la valuación de cierre' : 'Imprimilo o guardalo como PDF y mandáselo'],
      accion: { tipo: 'ir', destino: '#informes/contador', etiqueta: 'Abrir el informe' },
    });
  }

  // 9 · Señales externas (solo informativas)
  const propios = tickersPropios(e.posiciones), watch = new Set((d.watchlist || []).map(w => w.ticker));
  const donde = t => propios.has(t) ? (propios.get(t) === t ? 'lo tenés en cartera' : `lo tenés en cartera (como ${propios.get(t)})`) : watch.has(t) ? 'está en tu watchlist' : null;
  const etiqueta = soloObs ? 'Solo observación' : 'Informativo';
  const porTicker = {};
  for (const f of e.insiders.filas || []) if (donde(f.ticker) && fechas.dias(f.fecha, hoy) <= 10) (porTicker[f.ticker] = porTicker[f.ticker] || []).push(f);
  for (const [t, filas] of Object.entries(porTicker)) {
    const f = filas.sort((a, b) => b.monto - a.monto)[0];
    agregar({
      id: `insider-${t}-${f.fecha}`, tipo: 'senal', informativo: true, etiqueta, titulo: `Compras de directivos en ${t}`,
      porque: `${f.insiders} directivos compraron por ${fmt.usd(f.monto)} el ${fmt.fecha(f.fecha)}; ${donde(t)}. Fuente: OpenInsider.${soloObs ? ` La regla R7 (${(R.R7.politica || 'nuevas tesis').toLowerCase()}) está activa: no se abren tesis nuevas.` : ''}`,
    });
  }

  // BYMA publicó otro ratio para algo que usás: se avisa con el valor nuevo; el del tablero no se cambia solo.
  const byma = e.mercado?.ratios_byma;
  if (byma?.cambios) {
    const uso = new Set([...Object.keys(d.nucleo.pesos_internos), ...e.posiciones.filter(p => p.tipo === 'cedear').map(p => p.ticker), ...watch]);
    const num = v => fmt.num(v, Number.isInteger(v) ? 0 : 3);
    for (const [t, [viejo, nuevo]] of Object.entries(byma.cambios)) {
      if (!uso.has(t)) continue;
      agregar({
        id: `ratio-${t}-${nuevo}`, tipo: 'aviso', informativo: true, etiqueta: 'Ratio de CEDEAR',
        titulo: `Cambió el ratio de ${t}: BYMA dice ${num(nuevo)} y el tablero usa ${num(viejo)}`,
        porque: `Según la lista de BYMA del ${fmt.fecha(byma.lista_fecha)}. Mientras no lo aceptes, no pone límite con el precio justo de ${t}. Confirmá en tu broker cuántos CEDEAR tenés.`,
        accion: { tipo: 'ratio', ticker: t, ratio: nuevo, anterior: viejo, lista: byma.lista_fecha },
      });
    }
  }

  // El canje casi no se mueve de un día al otro: un salto puede ser un dato mal (como el MEP del 24/12/2026) y cambia todo lo que está en pesos.
  if (Math.abs(e.cambio_canje || 0) > SALTO_CANJE) {
    agregar({
      id: `canje-${hoy}`, tipo: 'aviso', informativo: true, etiqueta: 'Salto del canje',
      titulo: `El canje se movió ${fmt.num(Math.abs(e.cambio_canje) * 100, 1)} puntos hoy`,
      porque: `Pasó de ${fmt.pct(e.canje_prev)} a ${fmt.pct(e.ccl / e.mep - 1)} (contado con liqui contra MEP). Antes de operar, compará el MEP y el CCL con otra fuente.`,
    });
  }

  for (const mv of movimientosFuertes(e)) {
    const vara = mv.topeado ? `Pasa el máximo de tu umbral (±${fmt.num(mv.umbral * 100, 1)}%).`
      : mv.propio ? `Es mucho para lo que suele moverse (tu umbral hoy es ±${fmt.num(mv.umbral * 100, 1)}%).`
        : `Pasa tu umbral de ±${fmt.num(mv.umbral * 100, 0)}% para ${{ nucleo: 'el núcleo', satelite: 'los satélites', on: 'la ON', watchlist: 'la watchlist', mep: 'el dólar' }[mv.grupo]}.`;
    agregar({
      id: `precio-${mv.ticker}-${hoy}`, tipo: 'aviso', informativo: true, etiqueta: mv.nivel === 'critico' ? 'Movimiento crítico' : 'Movimiento fuerte',
      titulo: `${mv.ticker} ${fmt.pctSigno(mv.pct)} hoy, en dólares`,
      porque: [vara, mv.porque, mv.grupo === 'nucleo' ? 'No cambia nada: el próximo aporte va al núcleo como siempre.' : 'Las reglas no operan por un movimiento de precio; cualquier cambio espera 48 horas.'].filter(Boolean).join(' '),
    });
  }

  pasos.sort((a, b) => a.prioridad - b.prioridad);
  return { pasos, reglas, vigentes: reglas.filter(r => r.activa), proxima: proximaAccion(e, hoy), solo_observacion: soloObs };
}

// La próxima fecha en la que va a aparecer algo para hacer.
export function proximaAccion(e, hoy = e.hoy) {
  const d = e.datos, cfg = d.config, cand = [];
  const cobroEste = fechas.diaDelMes(hoy, cfg.dia_cobro);
  const cobro = cobroEste > hoy ? cobroEste : fechas.diaDelMes(fechas.sumarMeses(fechas.diaDelMes(hoy, 1), 1), cfg.dia_cobro);
  cand.push({ fecha: cobro, texto: `aporte de ${fmt.mes(cobro).split(' de ')[0]}` });
  for (const f of e.calendario.flujos || []) {
    if (f.fecha > hoy && e.posiciones.some(p => p.ticker === f.ticker)) { cand.push({ fecha: f.fecha, texto: `${f.tipo === 'cupon' ? 'cupón' : f.tipo} de ${f.ticker}` }); break; }
  }
  const vence = fechas.sumar(e.fecha_resumen, cfg.dias_resumen_viejo + 1);
  if (vence > hoy) cand.push({ fecha: vence, texto: 'cargar el reporte de Balanz' });
  for (const p of d.predicciones || []) if (typeof p.cumplio !== 'boolean' && p.vence > hoy) cand.push({ fecha: p.vence, texto: 'revisar una predicción' });
  for (let i = 1; i <= 12; i++) {
    const f = fechas.sumarMeses(fechas.diaDelMes(hoy, 1), i);
    if ([1, 4, 7, 10].includes(fechas.nMes(f))) { cand.push({ fecha: f, texto: 'revisión trimestral' }); break; }
  }
  return cand.sort((a, b) => a.fecha < b.fecha ? -1 : 1)[0];
}

// Cupones, dividendos y amortizaciones del calendario para lo que tenés: los próximos y los vencidos sin registrar.
// Puro. Cada uno: { ticker, fecha, tipo, detalle, usd, cobrado, vencido }.
export function proximosFlujos(e, hoy = e.hoy) {
  const cobros = new Set((e.datos.cobros || []).map(c => c.ref));
  const out = [];
  for (const f of e.calendario?.flujos || []) {
    const p = e.posiciones.find(x => x.ticker === f.ticker);
    if (!p || !p.cantidad) continue;
    const cobrado = cobros.has(`${f.ticker}-${f.fecha}-${f.tipo}`);
    if (f.fecha < hoy && cobrado) continue;
    out.push({ ticker: f.ticker, fecha: f.fecha, tipo: f.tipo, detalle: f.detalle, usd: f.por_vn * p.cantidad, cobrado, vencido: f.fecha < hoy });
  }
  return out.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
}
