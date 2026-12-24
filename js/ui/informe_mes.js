// Informes → Mes: un solo informe, con selector de período. Dibuja lo que arma js/informe_mes.js (puro).
import { h, fmt, fechas, suma, poner } from '../util.js';
import { costosAnuales, historiaCartera, historiaHasta, resumenPeriodo, saltosDeHistoria } from '../finanzas.js';
import { chip, boton, NIVEL, cargarScript, CDN, coloresSeries, signoClase, explicable, ayudaExplicable, dialogo, cuerpoHoja, abrirHoja } from './comun.js';
import { PERIODOS, modeloMes, periodoDeshabilitado, avisoHistoria, origenResultado, partesOrigen, seriesGrafico, resumenReglas, costosMes, queSeHizo, hojasAnexo } from '../informe_mes.js';

const color = (n, txt) => h('span.' + (signoClase(n) || 'plano'), txt);
const sec = (titulo, ...c) => h('section', h('h2', titulo), c);
const dato = (etq, valor, sub) => h('div', h('p.dato-etq', etq), h('p.dato-valor', valor), sub ? h('p.dato-sub', sub) : null);

// Historia de la cartera y benchmarks con la misma plata: una sola vez por pantalla (el selector solo recorta).
export function datosRendimiento(e) {
  const historia = historiaCartera(e);
  return { historia, saltos: saltosDeHistoria(e) };
}

// Las reglas, una por renglón (en el celular una tabla de cuatro columnas se cortaba a la derecha).
export const tablaReglas = reglas => h('ul.reglas', reglas.map(r => h('li.regla',
  h('div.regla-cab', h('strong.regla-clave', r.id), h('span.regla-pol', r.politica), chip(NIVEL[r.nivel][0], NIVEL[r.nivel][1])),
  h('p.regla-valor', r.valor, r.explicar ? h('small.desglose', r.detalle) : null))));

// ---------- De dónde vino el resultado ----------
// Una barra partida en dos, cada parte con su ancho según cuánto pesó en dólares (el color dice si sumó o restó) y su número debajo.
// La explicación del canje vive una sola vez: en la hoja de esta barra.
export function barraOrigen(o) {
  const partes = partesOrigen(o), dibujadas = partes.filter(p => p.dibuja); // lo que redondea a USD 0 no dibuja segmento
  const total = dibujadas.reduce((a, p) => a + Math.abs(p.valor), 0) || 1;
  const ancho = p => Math.max(Math.abs(p.valor) / total * 100, 8); // en fr sobre 100: así llenan el ancho
  return h('div.origen',
    dibujadas.length ? h('div.origen-barra', { role: 'img', 'aria-label': partes.map(p => `${p.etq} ${p.texto}`).join(', '), style: `grid-template-columns:${dibujadas.map(p => ancho(p) + 'fr').join(' ')}` },
      dibujadas.map(p => h('span.' + p.signo, { dataset: { parte: p.id } }))) : null,
    h('div.origen-partes', partes.map(p => h('div.origen-parte', h('span.origen-etq', p.etq), explicable(p.texto, o.hoja, { clase: 'origen-num ' + p.signo })))));
}
export function seccionOrigen(R, titulo = 'De dónde vino el resultado') {
  const o = origenResultado(R);
  return sec(titulo, o ? barraOrigen(o) : h('p.nota', 'Todavía no hay datos del dólar de los CEDEAR: aparecen cuando se actualicen los precios.'));
}

// ---------- Gráfico ----------
// Un solo gráfico, en USD o en %. Tu cartera contra SPY; el núcleo ideal arranca apagado y se prende desde la leyenda.
function graficoMes(R) {
  const S = seriesGrafico(R);
  if (R.puntos.length < 3) return h('p.nota', 'El gráfico aparece a partir del tercer día con datos del período.');
  let unidad = 'usd', chart = null;
  const visibles = [...S.visibles];
  const lienzo = h('canvas', { role: 'img', 'aria-label': 'Evolución de tu cartera contra SPY' });
  const dibujar = () => cargarScript(CDN.chart).then(() => {
    if (!lienzo.isConnected) return;
    chart?.destroy();
    const c = coloresSeries(), pct = unidad === 'pct', series = pct ? S.pct : S.usd, p = S.puntos;
    chart = new Chart(lienzo, {
      type: 'line',
      data: { labels: p.map(x => `${x.f.slice(8, 10)}/${x.f.slice(5, 7)}/${x.f.slice(2, 4)}`), datasets: series.map((data, i) => ({ label: S.nombres[i], data, hidden: !visibles[i], borderColor: c.series[i], backgroundColor: c.series[i], borderWidth: 2, pointRadius: p.length > 40 ? 0 : 2.5, pointHoverRadius: 5, tension: 0, ...(i === 0 && S.ultimoRec >= 0 ? { segment: { borderDash: g => g.p1DataIndex <= S.ultimoRec ? [5, 4] : undefined } } : {}) })) },
      options: {
        animation: false, responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => ` ${x.dataset.label}: ${pct ? fmt.pctSigno(x.parsed.y / 100, 1) : fmt.usd(x.parsed.y)}` }, bodyFont: { family: c.num } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: c.tinta2, maxTicksLimit: 5, font: { family: c.num, size: 11 } }, border: { color: c.linea } },
          y: { grid: { color: pct ? (g => g.tick.value === 0 ? c.tinta2 : c.linea) : c.linea }, ticks: { color: c.tinta2, font: { family: c.num, size: 11 }, callback: v => pct ? fmt.num(v, 0) + '%' : fmt.num(v) }, border: { display: false } },
        },
      },
    });
  }).catch(() => {});
  const unidades = [['usd', 'USD'], ['pct', '%']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === unidad), onclick: () => { unidad = k; unidades.forEach((b, i) => b.setAttribute('aria-pressed', String(['usd', 'pct'][i] === unidad))); dibujar(); } }, t));
  const leyenda = S.nombres.map((n, i) => {
    const b = h('button.leyenda-btn', { type: 'button', 'aria-pressed': String(visibles[i]), onclick: () => {
      visibles[i] = !visibles[i]; b.setAttribute('aria-pressed', String(visibles[i]));
      if (chart) { chart.setDatasetVisibility(i, visibles[i]); chart.update(); }
    } }, h('i', { style: `background:var(--serie-${i + 1})` }), n);
    return b;
  });
  dibujar();
  return [
    h('div.grafico-cab', h('div.leyenda-linea', leyenda, S.ultimoRec >= 0 ? h('span', h('i.punteada'), 'estimado') : null), h('div.conmutador.chico.no-imprimir', { role: 'group', 'aria-label': 'Unidad del gráfico' }, unidades)),
    h('div.grafico.grafico-mes', lienzo),
    S.sobreLoPuesto ? h('p.nota', 'En %: tu ganancia sobre lo que habías puesto hasta cada día.') : null];
}

// ---------- Por bloque ----------
// Una fila por bloque con lo que ganó o perdió en el período, en dólares, y debajo una barra partida en precio de los papeles y dólar de los CEDEAR
// (el largo de la barra sigue cuánto pesó el bloque). La última fila es "Reserva, caja y otros": lo que no se puede atribuir a un papel. Todo suma el resultado.
function seccionPorBloque(B) {
  if (!B) return null;
  const mayor = Math.max(...B.filas.map(b => Math.abs(b.ganancia)), 1);
  const clase = v => Math.round(Math.abs(v)) === 0 ? 'plano' : v < 0 ? 'baja' : 'sube';
  const barra = b => {
    const partes = b.precio == null ? [['total', b.ganancia]] : [['precio', b.precio], ['dolar', b.dolar]];
    const dib = partes.filter(([, v]) => Math.round(Math.abs(v)) > 0);
    if (!dib.length) return null;
    const suma = dib.reduce((a, [, v]) => a + Math.abs(v), 0), largo = Math.max(Math.abs(b.ganancia) / mayor * 100, 6);
    return h('div.origen-barra.bloque-barra', { role: 'img', 'aria-label': partes.map(([k, v]) => `${k === 'precio' ? 'Precio de tus papeles' : k === 'dolar' ? 'Dólar de los CEDEAR' : 'Total'} ${fmt.usdSigno(v)}`).join(', '),
      style: `width:${Math.min(largo, 100)}%;grid-template-columns:${dib.map(([, v]) => Math.max(Math.abs(v) / suma * 100, 12) + 'fr').join(' ')}` },
      dib.map(([k, v]) => h('span.' + clase(v), { dataset: { parte: k } })));
  };
  return sec('Por bloque',
    h('ul.bloques', B.filas.map(b => h('li.bloque-fila', { dataset: { bloque: b.id } },
      h('span.bloque-nombre', b.nombre), explicable(b.texto, b.hoja, { clase: 'bloque-res ' + clase(b.ganancia) }), barra(b)))),
    h('p.bloque-total', h('span', 'Total'), explicable(B.total.texto, B.total.hoja, { clase: 'bloque-res ' + clase(B.total.ganancia) })));
}

// ---------- Aviso de la historia ----------
// El detalle de "plata que apareció sin cargar / que desapareció" en tu historia, con qué hacer.
function detalleHistoria(ctx, a, cerrar) {
  const { cierre, desfase, brecha } = a;
  const f = cierre && fmt.fecha(cierre.fecha), dif = fmt.usd(Math.abs(desfase)), falta = desfase > 0;
  return h('div.aviso-cierre',
    cierre ? [
      h('p', falta
        ? `El ${f} tu cuenta valía ${fmt.usd(cierre.registrado)}. Con los aportes y compras que cargaste, debería haber valido ${fmt.usd(cierre.estimado)}. Esos ${dif} entraron a tu cuenta antes del ${f} y el tablero no sabe cuándo.`
        : `El ${f} tu cuenta valía ${fmt.usd(cierre.registrado)}, pero con lo que cargaste debería haber valido ${fmt.usd(cierre.estimado)}.`),
      h('p', h('strong', 'Qué hacer: '), falta
        ? 'en Balanz, buscá los depósitos (pesos o dólares) anteriores a esa fecha que no estén en tu lista de aportes, y cargá cada uno con su fecha y monto. Si sumando todo falta poco, puede ser la ganancia de alguna venta vieja.'
        : 'revisá en tu lista de aportes si alguno está repetido o con un monto mayor al real.'),
    ] : null,
    brecha ? h('p', `Lo que hoy tenés costó ${fmt.usd(brecha.costo)} y los aportes cargados suman ${fmt.usd(brecha.aportado)}: si falta cargar algún aporte, lo anterior a tus registros diarios es menos preciso.`) : null,
    h('div.acciones.izq',
      falta || brecha ? boton('Cargar un aporte viejo', () => { cerrar(); ctx.menu('movimiento', 'aporte_historico'); }, 'chico.primario') : null,
      boton('Ver mis aportes cargados', () => { cerrar(); location.hash = 'informes/contador'; }, 'chico.fantasma')),
    h('p.nota', 'Mientras tanto, tu patrimonio de hoy y "Mes" están bien. "Año" y "Desde el inicio" son aproximados.'));
}
// Todo lo que conviene revisar, en una sola línea; "Revisar" abre una hoja con cada cosa y qué hacer.
// Un salto que los precios no explican pregunta por un retiro (o por un aporte que falta); "Fue otra cosa" lo descarta para siempre.
function detalleSalto(ctx, s, cerrar) {
  return h('div.revisar-item', { dataset: { salto: s.fecha } },
    h('p', h('strong', s.texto), ' ', s.pregunta, ' ', h('button.enlace', { type: 'button', onclick: () => abrirHoja(s.hoja) }, 'Ver la cuenta')),
    h('div.acciones.izq',
      boton(s.accion, () => { cerrar(); ctx.menu('movimiento', s.cargar === 'retiro' ? { tipo: 'retiro', fecha: s.fecha, usd: s.usd, descontar: false } : { tipo: 'aporte_historico', fecha: s.fecha, usd: s.usd }); }, 'chico.primario'),
      boton('Fue otra cosa', () => { cerrar(); ctx.registrar({ tipo: 'salto_descartado', fecha: ctx.estado.hoy, hasta: s.fecha }); }, 'chico.fantasma')));
}
function lineaRevisar(ctx, R, aviso) {
  if (!R) return null;
  const abrir = () => {
    const d = dialogo('Cosas por revisar', h('div.revisar',
      aviso ? [h('h3', 'Tu historia'), detalleHistoria(ctx, aviso, () => d.close())] : null,
      R.items.filter(x => x.salto).map(x => detalleSalto(ctx, x.salto, () => d.close()))), { clase: 'hoja-abajo' });
  };
  return h('p.aviso-linea.alerta.por-revisar', h('span', R.linea), ' ', h('button.enlace', { type: 'button', onclick: abrir }, 'Revisar'));
}

// ---------- Lo que sigue al período ----------
function celda(etq, valor) { return h('div', h('p.dato-etq', etq), h('p.dato-valor', valor)); }

// Ronda 9: la cuenta del período, en una columna (Tenías · Pusiste · Ganancia de tus inversiones · Sin explicar · Tenés). Cada número se toca.
// "Sin explicar" trae qué hacer: cargar el retiro (o el aporte), ver la cuenta o decir que no (pasa a la ganancia).
function cuentaPeriodo(ctx, M) {
  const P = M.puente;
  const filas = P.pasos.map(p => h('div.mes-cuenta-fila' + (p.total ? '.total' : '') + (p.alerta ? '.alerta' : ''), { dataset: { paso: p.id } },
    h('span.mes-cuenta-etq', p.etq),
    p.hoja ? explicable(p.id === 'resultado' || p.id === 'sin_explicar' ? color(p.valor, p.texto) : p.texto, p.hoja, { clase: 'mes-cuenta-num' }) : h('span.mes-cuenta-num', p.texto)));
  const resto = P.pasos.find(p => p.id === 'sin_explicar');
  // «Cargar retiro» (o aporte) con el salto más grande; «No» dice que ninguno fue plata que moviste (cada salto queda descartado y pasa a la ganancia).
  const mayor = P.avisos[0];
  const acciones = resto ? h('div.mes-sin-explicar.no-imprimir',
    h('p', resto.valor < 0 ? `Entre dos registros tu cuenta bajó ${fmt.usd(Math.abs(resto.valor))} más de lo que explican los precios. ¿Sacaste plata?` : `Entre dos registros tu cuenta subió ${fmt.usd(resto.valor)} más de lo que explican los precios. ¿Pusiste plata sin cargarla?`),
    h('div.acciones.izq',
      boton(mayor.accion, () => ctx.menu('movimiento', mayor.cargar === 'retiro' ? { tipo: 'retiro', fecha: mayor.fecha, usd: mayor.usd, descontar: false } : { tipo: 'aporte_historico', fecha: mayor.fecha, usd: mayor.usd }), 'chico.primario'),
      boton('Ver la cuenta', () => abrirHoja(resto.hoja), 'chico.fantasma'),
      boton('No', () => ctx.registrar(...P.avisos.map(x => ({ tipo: 'salto_descartado', fecha: ctx.estado.hoy, hasta: x.fecha }))), 'chico.fantasma'))) : null;
  return [h('div.mes-cuenta', { role: 'group', 'aria-label': 'La cuenta del período' }, filas), acciones];
}

// "Desde el inicio": cuatro renglones (pusiste, tenés, resultado, descontando inflación) y vos contra SPY.
function resumenInicio(M) {
  const r = M.resumen, hx = M.hojas;
  const pct = x => x == null ? '' : ` (${fmt.pctSigno(x, 1)})`;
  return h('div.mes-resumen',
    h('div.mes-cuenta',
      h('div.mes-cuenta-fila', h('span.mes-cuenta-etq', 'Pusiste'), explicable(fmt.usd(r.pusiste), hx.puente_puso, { clase: 'mes-cuenta-num' })),
      h('div.mes-cuenta-fila', h('span.mes-cuenta-etq', 'Tenés hoy'), explicable(fmt.usd(r.tenes), hx.puente_fin, { clase: 'mes-cuenta-num' })),
      h('div.mes-cuenta-fila.total', h('span.mes-cuenta-etq', 'Resultado'), explicable(color(r.resultado, fmt.usdSigno(r.resultado) + pct(r.rend)), hx.resultado, { clase: 'mes-cuenta-num' })),
      r.real != null ? h('div.mes-cuenta-fila', h('span.mes-cuenta-etq', 'Descontando inflación de EE.UU.'), explicable(color(r.real, fmt.usdSigno(r.real) + pct(r.realPct)), hx.resultado, { clase: 'mes-cuenta-num' })) : null),
    r.versus ? vosYSpy(r, hx) : null);
}

// Vos contra SPY: la misma plata, los mismos días. Una tabla chica, sin texto alrededor.
function vosYSpy(r, hx) {
  const v = r.versus, fila = (etq, [vos, spy], hoja, pinta) => h('tr', h('th', { scope: 'row' }, etq), [vos, spy].map(x => h('td', explicable(pinta(x), hoja))));
  const signo = x => color(x, fmt.pctSigno(x, 1));
  return h('div.mes-versus',
    h('table',
      h('caption', 'Si hubieras puesto lo mismo en SPY'),
      h('thead', h('tr', h('td'), h('th', { scope: 'col' }, 'Vos'), h('th', { scope: 'col' }, 'SPY'))),
      h('tbody',
        fila('Valor hoy', v.usd, hx.comparacion, x => fmt.usd(x)),
        h('tr', h('th', { scope: 'row' }, 'Ganancia'), v.pct.map((x, i) => h('td', i ? signo(x) : explicable(signo(x), hx.resultado)))),
        v.anual ? fila('Por año (XIRR)', v.anual, hx.por_anio, signo) : null)),
    r.reservaPct > 0 ? h('p.nota', `Lo tuyo incluye la reserva de emergencia (${fmt.pct(r.reservaPct, 0)}).`) : null);
}

// Mes y Año: tu largo plazo contra SPY y el núcleo ideal, en porcentaje, los mismos días.
function contraSpy(M) {
  const c = M.contra;
  if (!c || M.per === 'todo') return null;
  return h('div.mes-contra',
    h('p.dato-etq', c.largoPlazo ? 'Tu largo plazo contra SPY, los mismos días' : 'Tu cartera contra SPY, los mismos días'),
    h('div.mes-cuenta', c.filas.map((f, i) => h('div.mes-cuenta-fila' + (i ? '' : '.total'), h('span.mes-cuenta-etq', f.nombre),
      explicable(color(f.rend, fmt.pctSigno(f.rend, 1)), M.hojas.comparacion, { clase: 'mes-cuenta-num' })))));
}

// El mes que se mira: el de hoy o uno que ya cerró. Para uno cerrado, la historia se corta en su último día y la fecha de "hoy" pasa a ser esa.
const finDeMes = mes => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
function datosDelPeriodo(ctx, datos, per, mes) {
  const real = ctx.estado;
  if (per !== 'mes' || !mes || mes === real.hoy.slice(0, 7)) return { e: real, historia: datos.historia };
  const fin = finDeMes(mes);
  return { e: { ...real, hoy: fin, mesCerrado: true }, historia: historiaHasta(datos.historia, fin) };
}

function contenidoMes(ctx, datos, per, mes) {
  const real = ctx.estado, d = real.datos, { e, historia } = datosDelPeriodo(ctx, datos, per, mes);
  const R = resumenPeriodo(e, historia, per);
  if (R.puntos.length < 2) return h('p.nota', 'Todavía no hay datos de este período.');
  const M = modeloMes(e, R, per, historia, datos.saltos, { real }), hx = M.hojas, F = M.frase;
  const sube = F.ganancia < 0 ? 'baja' : 'sube';
  // "En noviembre perdiste USD 186 (−1,1%)": la cuenta simple, tenés − tenías − pusiste; el porcentaje, en la hoja.
  const frase = M.per === 'todo' ? null : h('p.mes-frase.' + sube, `${F.texto} ${F.verbo} `, explicable(`USD ${fmt.num(F.usd)}`, hx.resultado),
    F.rend == null ? null : [' (', explicable(fmt.esCero(F.rend) ? h('span.plano', fmt.pctSigno(F.rend, 1)) : fmt.pctSigno(F.rend, 1), hx.resultado), ')']);
  const inflacion = M.per === 'todo' || F.real == null ? null : h('p.mes-vs', 'Descontando inflación de EE.UU.: ', explicable(color(F.real, `${fmt.usdSigno(F.real)} (${fmt.pctSigno(F.realPct, 1)})`), hx.resultado));

  // ----- lo que no sigue al período: reglas, costos -----
  const reglas = resumenReglas(ctx.plan.reglas), C = costosMes(costosAnuales(real), d.reglas.find(x => x.id === 'C3'));
  const hechos = queSeHizo(e, R);
  const lineaReglas = h('p.mes-linea' + (reglas.n ? '.alerta' : '.ok'), h('span', reglas.linea), reglas.n ? [' ', h('a.enlace', { href: '#informes/trimestral' }, 'Ver')] : null);
  const lineaCostos = h('p.mes-linea', 'Costos del último año: ', explicable(fmt.usd(C.usd, 2), C.hoja), ' (', explicable(fmt.pct(C.pct, 2), C.hoja), ')');
  return [
    M.per === 'todo' ? resumenInicio(M) : [frase, inflacion, cuentaPeriodo(ctx, M), contraSpy(M)],
    lineaRevisar(ctx, M.revisar, null),
    sec('Evolución', graficoMes(R)),
    seccionPorBloque(M.porBloque),
    hechos.total ? sec('Qué se hizo', h('ul.lista-simple', hechos.lista.map(x => h('li', `${fmt.fecha(x.fecha)} · ${x.texto}`)))) : null,
    h('div.mes-lineas', lineaReglas, lineaCostos),
    // el PDF imprime esta vista corta y, al final, todas las cuentas de las hojas
    h('section.solo-imprimir.anexo', h('h2', 'Anexo: las cuentas'), hojasAnexo([...Object.values(hx), C.hoja]).map(hoja => h('div.anexo-hoja', h('h3', hoja.titulo), cuerpoHoja(hoja, { completa: true })))),
  ];
}

// Los meses que se pueden mirar (del primer dato a hoy) y el de entrada: del 1 al 5 de cada mes, el anterior (el que se quiere revisar).
export function mesesDelInforme(hoy, primero) {
  const meses = [];
  for (let m = primero.slice(0, 7); m <= hoy.slice(0, 7); m = fechas.mes(fechas.sumar(m + '-28', 5))) meses.push(m);
  const actual = hoy.slice(0, 7), anterior = meses[meses.length - 2];
  return { meses, inicial: Number(hoy.slice(8, 10)) <= 5 && anterior ? anterior : actual };
}

export function informeMes(ctx) {
  const e = ctx.estado, datos = datosRendimiento(e), apagado = periodoDeshabilitado(e, datos.historia);
  const { meses, inicial } = mesesDelInforme(e.hoy, datos.historia.puntos[0]?.f || e.hoy);
  let per = 'mes', mes = inicial;
  const cuerpo = h('div.mes-cuerpo');
  // Año deshabilitado (mide lo mismo que Desde el inicio): no hace nada al tocarlo y la nota con el motivo aparece recién entonces.
  const nota = h('p.nota.no-imprimir.periodo-apagado', { role: 'status', hidden: true });
  const botones = PERIODOS.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === per), 'aria-disabled': k === 'anio' && !!apagado ? 'true' : null, onclick: () => {
    if (k === 'anio' && apagado) { nota.textContent = apagado.anio; nota.hidden = false; return; }
    nota.hidden = true;
    per = k;
    botones.forEach((b, i) => b.setAttribute('aria-pressed', String(PERIODOS[i][0] === per)));
    dibujar();
  } }, t));
  // ‹ noviembre de 2026 ›: solo en Mes
  const nombreMes = m => { const t = fmt.mes(m + '-01'); return t[0].toUpperCase() + t.slice(1); };
  const etqMes = h('span.selector-mes-etq', { 'aria-live': 'polite' });
  const mover = paso => { const i = meses.indexOf(mes) + paso; if (i >= 0 && i < meses.length) { mes = meses[i]; dibujar(); } };
  const antes = h('button.icono', { type: 'button', 'aria-label': 'Mes anterior', onclick: () => mover(-1) }, '‹');
  const despues = h('button.icono', { type: 'button', 'aria-label': 'Mes siguiente', onclick: () => mover(1) }, '›');
  const selector = h('div.selector-mes.no-imprimir', antes, etqMes, despues);
  const dibujar = () => {
    selector.hidden = per !== 'mes';
    etqMes.textContent = nombreMes(mes);
    antes.disabled = meses.indexOf(mes) <= 0; despues.disabled = meses.indexOf(mes) >= meses.length - 1;
    poner(cuerpo, contenidoMes(ctx, datos, per, mes));
  };
  dibujar();
  return h('article.informe.informe-mes',
    h('header.informe-cab.solo-imprimir', h('h1', 'Informe del mes'), h('p', `al ${fmt.fecha(e.hoy)}`)),
    ayudaExplicable(),
    h('div.conmutador.chico.no-imprimir', { role: 'group', 'aria-label': 'Período' }, botones),
    selector,
    nota,
    cuerpo);
}
