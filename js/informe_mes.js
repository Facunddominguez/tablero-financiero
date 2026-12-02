// Informes → Mes: lo que se muestra y la cuenta detrás de cada número. Puro (sin DOM): la pantalla (js/ui/informes.js)
// solo lo dibuja y las pruebas (js/pruebas_ronda6.js) lo comprueban. No calcula nada nuevo: ordena lo que ya devuelven
// js/finanzas.js y js/estado.js y arma, renglón por renglón, la cuenta de cada número.
import { fmt, fechas } from './util.js';
import { porGrupo } from './estado.js';
import { brechaAportes } from './finanzas.js';

export const PERIODOS = [['mes', 'Mes'], ['anio', 'Año'], ['todo', 'Desde el inicio']];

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

// La hoja del resultado de tu cartera en el período: en dólares y en porcentaje.
// R: resumenPeriodo(...) con al menos dos puntos; historia: historiaCartera(e).
export function hojaResultado(e, R, historia) {
  const yo = R.filas[0], p0 = R.puntos[0], pn = R.puntos[R.puntos.length - 1];
  // la ganancia es lo que vale hoy menos lo que valía menos lo que entró menos el salto de la historia: lo que entró es lo que queda
  const ajuste = ajusteDelPeriodo(historia, R), flujo = pn.v - p0.v - yo.ganancia - ajuste;
  const usd = {
    titulo: 'En dólares',
    filas: [
      { etq: pn.f === e.hoy ? 'Vale hoy' : `Vale el ${fechaCorta(pn.f, e.hoy)}`, valor: pn.v, unidad: 'usd' },
      { etq: `Valía el ${fechaCorta(p0.f, e.hoy)}`, valor: p0.v, unidad: 'usd', op: '−' },
      { etq: 'Plata que entró', valor: flujo, unidad: 'usd', op: '−' },
      // el salto entre lo estimado y el primer registro diario no cuenta como ganancia (es el aviso de "plata de más o de menos").
      // Siempre con el monto en positivo: si el salto resta, "− Ajuste"; si suma, "+ Ajuste" (restar un salto negativo es sumar).
      ...(Math.abs(ajuste) > 0.5 ? [{ etq: 'Ajuste de tu historia', valor: Math.abs(ajuste), unidad: 'usd', op: ajuste > 0 ? '−' : '+' }] : []),
    ],
    total: { etq: yo.ganancia < 0 ? 'Perdiste' : 'Ganaste', valor: yo.ganancia, unidad: 'usd', abs: true },
  };
  const pct = yo.activos != null
    ? { titulo: 'En porcentaje', filas: [{ etq: 'Precio de tus papeles', valor: yo.activos, unidad: 'pct' }, { etq: 'Dólar de los CEDEAR', valor: yo.efecto_canje, unidad: 'pct', op: '+' }], total: { etq: 'Rendimiento', valor: yo.rend, unidad: 'pct' } }
    : { titulo: 'En porcentaje', filas: [{ etq: 'Rendimiento del período', valor: yo.rend, unidad: 'pct' }], total: { etq: 'Rendimiento', valor: yo.rend, unidad: 'pct' } };
  const lineas = [
    R.dias >= 365 && yo.anual != null ? ['Por año', fmt.pctSigno(yo.anual)] : null,
    R.inflacion && yo.real != null ? [`Descontando inflación (IPC de EE.UU. hasta ${fmt.mes(R.inflacion.hasta)})`, fmt.pctSigno(yo.real)] : null,
  ].filter(Boolean);
  return {
    titulo: 'Tu resultado', cuentas: [usd, pct], lineas,
    nota: 'Los aportes no cuentan como ganancia: el porcentaje encadena la variación de cada día, sin la plata que entró.',
  };
}

// ---------- Etapa 2: un solo informe con selector de período ----------
// Cómo se llama el período en la frase. Si los datos empiezan adentro del período (todavía no hay un punto anterior a su inicio),
// se dice desde cuándo se mide en lugar de "en noviembre".
export function nombrePeriodo(e, R, per) {
  const inicio = per === 'mes' ? e.hoy.slice(0, 7) + '-01' : e.hoy.slice(0, 4) + '-01-01';
  const parcial = per !== 'todo' && R.f0 >= inicio;
  const texto = per === 'todo' || parcial ? `Desde el ${fmt.fecha(R.f0)}` : per === 'mes' ? `En ${fmt.mes(e.hoy).split(' de ')[0]}` : `En ${e.hoy.slice(0, 4)}`;
  return { texto, parcial, inicio };
}

const nombreNucleo = nombre => nombre.replace(/^Núcleo /, 'núcleo ideal ');

// Todo lo de arriba de Mes, para un período. R: resumenPeriodo(...) con al menos dos puntos.
// `explicables`: cada número subrayado con su hoja y su valor, para comprobar que la cuenta da el número tocado.
export function modeloMes(e, R, per, historia) {
  const d = e.datos, mes = fechas.mes(e.hoy);
  const [yo, spy, nuc] = R.filas, dif = spy ? yo.rend - spy.rend : null, difN = nuc ? yo.rend - nuc.rend : null;
  const periodo = nombrePeriodo(e, R, per);
  const resultado = hojaResultado(e, R, historia), aportesPeriodo = flujosDelPeriodo(historia, R, per);

  // contra SPY (y, en la hoja, contra el núcleo ideal)
  const contra = (otro, titulo) => ({
    titulo, filas: [{ etq: 'Tu cartera', valor: yo.rend, unidad: 'pct' }, { etq: otro.nombre, valor: otro.rend, unidad: 'pct', op: '−' }],
    total: { etq: yo.rend < otro.rend ? 'Quedaste abajo' : 'Le ganaste', valor: yo.rend - otro.rend, unidad: 'pp', abs: true },
  });
  const de = (otro, titulo) => otro.activos != null
    ? { titulo, filas: [{ etq: 'Precio de sus papeles', valor: otro.activos, unidad: 'pct' }, { etq: 'Dólar de los CEDEAR', valor: otro.efecto_canje, unidad: 'pct', op: '+' }], total: { etq: otro.nombre, valor: otro.rend, unidad: 'pct' } }
    : { titulo, filas: [{ etq: 'Rendimiento del período', valor: otro.rend, unidad: 'pct' }], total: { etq: otro.nombre, valor: otro.rend, unidad: 'pct' } };
  const comparacion = spy ? {
    titulo: 'Contra SPY y el núcleo ideal',
    cuentas: [de(spy, 'SPY con tus mismos aportes'), contra(spy, 'Tu cartera contra SPY'), ...(nuc ? [de(nuc, `El ${nombreNucleo(nuc.nombre)} con tus mismos aportes`), contra(nuc, `Tu cartera contra el ${nombreNucleo(nuc.nombre)}`)] : [])],
    nota: 'SPY y el núcleo ideal simulan comprar CEDEARs con cada aporte tuyo, el mismo día, y reinvertir los dividendos, sin costos.',
  } : null;

  const patrimonio = {
    titulo: 'Tu patrimonio',
    cuentas: [{ titulo: 'Hoy, en dólares', filas: porGrupo(e).filter(g => Math.abs(g.usd) > 0.005).map((g, i) => ({ etq: g.nombre, valor: g.usd, unidad: 'usd', op: '+' })), total: { etq: 'Patrimonio', valor: e.total_usd, unidad: 'usd' } }],
    nota: 'Todo lo que tenés, en dólares MEP: inversiones, reserva de emergencia y caja.',
  };
  const aportes = {
    titulo: 'Aportes del período',
    cuentas: [{ titulo: per === 'todo' ? `Desde el ${fmt.fecha(R.f0)}` : `Del ${fmt.fecha(R.f0)} a hoy`, filas: aportesPeriodo.length ? aportesPeriodo.map(a => ({ etq: `${fechaCorta(a.fecha, e.hoy)}${a.implicito ? ' · compra sin aporte cargado' : ''}`, valor: a.usd, unidad: 'usd', op: '+' })) : [{ etq: 'Ninguno', valor: 0, unidad: 'usd' }], total: { etq: 'Aportes', valor: R.aportado, unidad: 'usd' } }],
    nota: 'La plata que pusiste desde afuera. No cuenta como ganancia.',
  };
  // Tasa de ahorro: solo en Mes, del mes de hoy (si ya lo cargaste)
  const m = per === 'mes' ? d.meses?.[mes] : null;
  const tasa = m?.ingreso > 0 ? (m.ingreso - m.gasto) / m.ingreso : null;
  const ahorro = tasa == null ? null : {
    titulo: 'Tasa de ahorro del mes',
    cuentas: [
      { titulo: 'Lo que ahorraste', filas: [{ etq: 'Ingreso', valor: m.ingreso, unidad: 'num' }, { etq: 'Gasto', valor: m.gasto, unidad: 'num', op: '−' }], total: { etq: 'Ahorro', valor: m.ingreso - m.gasto, unidad: 'num' } },
      { titulo: 'Sobre lo que ingresó', filas: [{ etq: 'Ahorro', valor: m.ingreso - m.gasto, unidad: 'num' }, { etq: 'Ingreso', valor: m.ingreso, unidad: 'num', op: '÷' }], total: { etq: 'Tasa de ahorro', valor: tasa, unidad: 'porc', dec: 0 } },
    ],
    lineas: d.perfil?.meta_tasa_ahorro != null ? [['Tu meta', fmt.pct(d.perfil.meta_tasa_ahorro, 0)]] : [],
    nota: 'Cuánto de lo que ganaste en el mes no lo gastaste.',
  };

  const origen = origenResultado(R);
  return {
    per, periodo, f0: R.f0, fin: R.puntos[R.puntos.length - 1].f, origen,
    frase: { texto: periodo.texto, verbo: yo.ganancia < 0 ? 'perdiste' : 'ganaste', ganancia: yo.ganancia, usd: Math.abs(yo.ganancia), rend: yo.rend },
    contraSpy: spy ? { nombre: spy.nombre, rend: spy.rend, dif, abajo: dif < 0 } : null,
    nucleo: nuc ? { nombre: nombreNucleo(nuc.nombre), rend: nuc.rend, dif: difN } : null,
    patrimonio: e.total_usd, aportado: R.aportado, tasaAhorro: tasa,
    hojas: { resultado, comparacion, patrimonio, aportes, ahorro, origen: origen?.hoja ?? null },
    explicables: [
      { id: 'ganancia', valor: yo.ganancia, unidad: 'usd', hoja: 'resultado' },
      { id: 'rendimiento', valor: yo.rend, unidad: 'pct', hoja: 'resultado' },
      ...(spy ? [{ id: 'spy', valor: spy.rend, unidad: 'pct', hoja: 'comparacion' }, { id: 'dif_spy', valor: dif, unidad: 'pp', hoja: 'comparacion' }] : []),
      { id: 'patrimonio', valor: e.total_usd, unidad: 'usd', hoja: 'patrimonio' },
      { id: 'aportes', valor: R.aportado, unidad: 'usd', hoja: 'aportes' },
      ...(ahorro ? [{ id: 'ahorro', valor: tasa, unidad: 'porc', hoja: 'ahorro' }] : []),
      // las dos partes del resultado: son renglones de la cuenta (el resultado es su suma)
      ...(origen ? [{ id: 'precio', valor: origen.precio, unidad: 'pct', hoja: 'origen', componente: true }, { id: 'dolar', valor: origen.dolar, unidad: 'pct', hoja: 'origen', componente: true }] : []),
    ],
  };
}

// ---------- Etapa 3: de dónde vino el resultado ----------
// El resultado de una cartera (tu cartera o lo que cubra R) partido en dos: el precio de tus papeles y el dólar de los CEDEAR.
// Las dos partes suman el total. null si todavía no hay datos del canje.
export function origenResultado(R) {
  const yo = R.filas?.[0];
  if (!yo || yo.activos == null) return null;
  const c = R.canje;
  return {
    precio: yo.activos, dolar: yo.efecto_canje, total: yo.rend, canje: c,
    hoja: {
      titulo: 'De dónde vino el resultado',
      cuentas: [{ filas: [{ etq: 'Precio de tus papeles', valor: yo.activos, unidad: 'pct' }, { etq: 'Dólar de los CEDEAR', valor: yo.efecto_canje, unidad: 'pct', op: '+' }], total: { etq: 'Resultado', valor: yo.rend, unidad: 'pct' } }],
      lineas: c ? [['Dólar de los CEDEAR (CCL) contra el MEP', `de ${fmt.pctSigno(c.desde)} a ${fmt.pctSigno(c.hasta)}`]] : [],
      nota: 'Los CEDEAR siguen al dólar contado con liqui (CCL) y no al MEP: si el CCL sube contra el MEP, valen más en dólares MEP aunque la acción no se mueva. «Dólar de los CEDEAR» es lo que eso sumó o restó; «Precio de tus papeles», todo lo demás.',
    },
  };
}

// ---------- Etapa 4: gráfico y bloques ----------
// Las series del gráfico: tu cartera contra SPY y, apagado de entrada, el núcleo ideal. En USD o en %.
export function seriesGrafico(R) {
  const nombres = R.nombres.map(n => n.replace(/^Núcleo /, 'Núcleo ideal '));
  return {
    puntos: R.puntos, nombres, usd: R.usd, pct: R.pct.map(serie => serie.map(x => x * 100)),
    visibles: nombres.map((n, i) => i < 2), // el núcleo ideal se prende desde la leyenda
    ultimoRec: R.puntos.reduce((m, p, i) => p.rec ? i : m, -1), // hasta acá la línea de tu cartera es estimada (va punteada)
  };
}

// Una fila por bloque, desde cada compra y solo con lo que hoy tenés. `filas`: rendimientoPorBloque(e).
export function modeloBloques(filas) {
  return filas.map(f => {
    const nombre = f.nombre.replace(/ \(todo\)$/, '');
    const tasa = f.reciente ? null : f.xirr;
    const leGano = !f.reciente && f.xirr != null && f.xirr_spy != null ? f.xirr >= f.xirr_spy : null;
    const resultado = { titulo: 'Cuánto ganaste o perdiste', filas: [{ etq: 'Vale hoy', valor: f.valor, unidad: 'usd' }, { etq: 'Costó', valor: f.costo, unidad: 'usd', op: '−' }], total: { etq: f.ganancia < 0 ? 'Perdiste' : 'Ganaste', valor: f.ganancia, unidad: 'usd', abs: true } };
    const anual = f.reciente || f.xirr == null ? null : f.xirr_activos != null
      ? { titulo: 'Tasa anual desde cada compra', filas: [{ etq: 'Precio de tus papeles', valor: f.xirr_activos, unidad: 'pct' }, { etq: 'Dólar de los CEDEAR', valor: f.xirr - f.xirr_activos, unidad: 'pct', op: '+' }], total: { etq: 'Tasa anual', valor: f.xirr, unidad: 'pct' } }
      : { titulo: 'Tasa anual desde cada compra', filas: [{ etq: 'Tasa anual', valor: f.xirr, unidad: 'pct' }], total: { etq: 'Tasa anual', valor: f.xirr, unidad: 'pct' } };
    const lineas = [['Antigüedad media', `${fmt.num(f.meses, 0)} ${Math.round(f.meses) === 1 ? 'mes' : 'meses'}`],
      ...(f.reciente ? [['Tasa anual', 'todavía no dice nada']] : [['La misma plata en el núcleo', f.xirr_nucleo == null ? '—' : fmt.pctSigno(f.xirr_nucleo)], ['La misma plata en SPY', f.xirr_spy == null ? '—' : fmt.pctSigno(f.xirr_spy)]])];
    return {
      nombre, ganancia: f.ganancia, tasa, leGano, reciente: f.reciente,
      etiqueta: `${nombre}: ${f.ganancia < 0 ? 'perdiste' : 'ganaste'} USD ${fmt.num(Math.abs(f.ganancia))}${tasa == null ? '' : `, ${fmt.pctSigno(tasa, 1)} por año`}${leGano == null ? '' : leGano ? ', le ganó a SPY' : ', no le ganó a SPY'}`,
      hoja: { titulo: nombre, cuentas: [resultado, ...(anual ? [anual] : [])], lineas, nota: f.reciente ? 'Con menos de tres meses de antigüedad media, la tasa anual todavía no dice nada.' : 'La tasa anual cuenta cada compra desde su fecha y la compara con haber puesto esa misma plata, esos mismos días, en el núcleo o en SPY con CEDEAR.' },
      explicables: [{ id: 'ganancia', valor: f.ganancia, unidad: 'usd', cuenta: 0 }, ...(anual ? [{ id: 'tasa', valor: f.xirr, unidad: 'pct', cuenta: 1 }] : [])],
    };
  });
}

// ---------- Etapa 5: sacar lo repetido ----------
// Las reglas fuera de rango, en una línea (la tabla completa está en Informes → Trimestral).
export function resumenReglas(reglas) {
  const fuera = reglas.filter(r => r.activa).sort((a, b) => (b.nivel === 'violada') - (a.nivel === 'violada'));
  const nombre = r => { const t = /^[A-Z]{2,6}\b/.exec(String(r.valor)); return `${r.id} ${t ? t[0] : r.politica.toLowerCase()}`; };
  const n = fuera.length, vistas = fuera.slice(0, 2).map(nombre);
  return {
    n, ids: fuera.map(r => r.id),
    linea: !n ? 'Reglas en orden' : `${n} ${n === 1 ? 'regla fuera de rango' : 'reglas fuera de rango'}: ${vistas.join(', ')}${n > 2 ? ` y ${n - 2} más` : ''}`,
  };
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

// Las dos partes de la barra: cada una con su texto, su color (gris si redondea a 0,0%) y si se dibuja (no se dibuja si redondea a 0,0%).
export function partesOrigen(o) {
  return [['precio', 'Precio de tus papeles', o.precio], ['dolar', 'Dólar de los CEDEAR', o.dolar]].map(([id, etq, valor]) => {
    const cero = fmt.esCero(valor, 1);
    return { id, etq, valor, texto: fmt.pctSigno(valor, 1), cero, signo: cero ? 'plano' : valor < 0 ? 'baja' : 'sube', dibuja: !cero };
  });
}

// "Falta plata en tu historia: USD 330": el aviso, en una línea, y lo que dice al abrirlo. null si la historia cierra.
// `historia`: historiaCartera(e).
export function avisoHistoria(e, historia) {
  const cierre = historia.cierre, desfase = cierre ? cierre.registrado - cierre.estimado : 0;
  const br = brechaAportes(e);
  const cierraMal = cierre && Math.abs(desfase) > Math.max(50, 0.05 * cierre.registrado);
  if (!cierraMal && !br.relevante) return null;
  const linea = cierraMal ? `${desfase > 0 ? 'Falta cargar plata' : 'Hay plata de más'} en tu historia: ${fmt.usd(Math.abs(desfase))}` : 'Puede faltar cargar aportes';
  return { linea, cierre: cierraMal ? cierre : null, desfase, brecha: br.relevante ? br : null };
}
