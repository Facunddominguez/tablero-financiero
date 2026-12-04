// Informes → Mes: un solo informe, con selector de período. Dibuja lo que arma js/informe_mes.js (puro).
import { h, fmt, fechas, suma, poner } from '../util.js';
import { costosAnuales, historiaCartera, resumenPeriodo, saltosDeHistoria } from '../finanzas.js';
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
    h('div.grafico.grafico-mes', lienzo)];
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

function contenidoMes(ctx, datos, per) {
  const e = ctx.estado, d = e.datos;
  const R = resumenPeriodo(e, datos.historia, per);
  if (R.puntos.length < 2) return h('p.nota', 'Todavía no hay datos de este período.');
  const M = modeloMes(e, R, per, datos.historia, datos.saltos), hx = M.hojas, F = M.frase;
  const sube = F.ganancia < 0 ? 'baja' : 'sube';
  const spy = M.contraSpy;
  // "En noviembre perdiste USD 438 (−4,8% de tu plata)": los dólares y el porcentaje tienen siempre el mismo signo.
  const frase = h('p.mes-frase.' + sube, `${F.texto} ${F.verbo} `, explicable(`USD ${fmt.num(F.usd)}`, hx.resultado),
    F.rend == null ? null : [' (', explicable(fmt.esCero(F.rend) ? h('span.plano', fmt.pctSigno(F.rend, 1)) : fmt.pctSigno(F.rend, 1), hx.resultado), ' de tu plata)']);
  // "En SPY, con lo mismo que tenías y tus mismos aportes, habrías ganado USD 394: USD 538 mejor que tu cartera"
  const vs = spy ? h('p.mes-vs', `En ${spy.nombre}, ${spy.partida}, habrías ${spy.verbo} `, explicable(fmt.usd(Math.abs(spy.ganancia)), hx.comparacion),
    spy.igual ? ': igual que tu cartera' : [': ', explicable(fmt.usd(Math.abs(spy.difUsd)), hx.comparacion), spy.abajo ? ' mejor que tu cartera' : ' peor que tu cartera']) : h('p.mes-vs', 'Sin datos de SPY para comparar.');
  // el puente: tenías → pusiste → (sin cargar) → resultado → tenés. Cada número se toca.
  const puente = h('p.mes-puente', M.puente.pasos.map((p, i) => [i ? ' → ' : null, `${p.etq} `, explicable(p.id === 'resultado' ? color(p.valor, p.texto) : p.texto, p.hoja)]));
  const ajuste = M.puente.hojaAjuste;
  if (ajuste) for (const a of ajuste.acciones) a.ejecutar = () => { if (a.id === 'aporte_viejo') ctx.menu('movimiento', 'aporte_historico'); else location.hash = 'informes/contador'; };
  const aviso = avisoHistoria(e, datos.historia);

  // ----- lo que no sigue al período: reglas, costos -----
  const reglas = resumenReglas(ctx.plan.reglas), C = costosMes(costosAnuales(e), d.reglas.find(x => x.id === 'C3'));
  const hechos = queSeHizo(e, R);
  const lineaReglas = h('p.mes-linea' + (reglas.n ? '.alerta' : '.ok'), h('span', reglas.linea), reglas.n ? [' ', h('a.enlace', { href: '#informes/trimestral' }, 'Ver')] : null);
  // (la alerta de la regla C3 y los 12 meses están en la hoja: así la línea suma menos números a la pantalla)
  const lineaCostos = h('p.mes-linea', 'Costos del último año: ', explicable(fmt.usd(C.usd, 2), C.hoja), ' (', explicable(fmt.pct(C.pct, 2), C.hoja), ')');
  return [
    frase, puente, vs, lineaRevisar(ctx, M.revisar, aviso),
    sec('Evolución', graficoMes(R)),
    seccionPorBloque(M.porBloque),
    hechos.total ? sec('Qué se hizo', h('ul.lista-simple', hechos.lista.map(x => h('li', `${fmt.fecha(x.fecha)} · ${x.texto}`)))) : null,
    h('div.mes-lineas', lineaReglas, lineaCostos),
    // el PDF imprime esta vista corta y, al final, todas las cuentas de las hojas
    h('section.solo-imprimir.anexo', h('h2', 'Anexo: las cuentas'), hojasAnexo([...Object.values(hx), C.hoja]).map(hoja => h('div.anexo-hoja', h('h3', hoja.titulo), cuerpoHoja(hoja, { completa: true })))),
  ];
}

export function informeMes(ctx) {
  const e = ctx.estado, datos = datosRendimiento(e), apagado = periodoDeshabilitado(e, datos.historia);
  let per = 'mes';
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
  const dibujar = () => poner(cuerpo, contenidoMes(ctx, datos, per));
  dibujar();
  return h('article.informe.informe-mes',
    h('header.informe-cab.solo-imprimir', h('h1', 'Informe del mes'), h('p', `al ${fmt.fecha(e.hoy)}`)),
    ayudaExplicable(),
    h('div.conmutador.chico.no-imprimir', { role: 'group', 'aria-label': 'Período' }, botones),
    nota,
    cuerpo);
}
