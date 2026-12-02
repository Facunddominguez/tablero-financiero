// Informes → Mes: un solo informe, con selector de período. Dibuja lo que arma js/informe_mes.js (puro).
import { h, fmt, fechas, suma, poner } from '../util.js';
import { costosAnuales, rendimientoPorBloque, historiaCartera, resumenPeriodo, benchmarks } from '../finanzas.js';
import { tabla, chip, boton, NIVEL, cargarScript, CDN, coloresSeries, signoClase, explicable, ayudaExplicable, dialogo } from './comun.js';
import { PERIODOS, modeloMes, avisoHistoria } from '../informe_mes.js';

const color = (n, txt) => h('span.' + (signoClase(n) || 'plano'), txt);
const sec = (titulo, ...c) => h('section', h('h2', titulo), c);
const dato = (etq, valor, sub) => h('div', h('p.dato-etq', etq), h('p.dato-valor', valor), sub ? h('p.dato-sub', sub) : null);

// Historia de la cartera y benchmarks con la misma plata: una sola vez por pantalla (el selector solo recorta).
export function datosRendimiento(e) {
  const historia = historiaCartera(e);
  return { historia, bench: benchmarks(e, historia.flujos) };
}

export const tablaReglas = reglas => tabla([
  { titulo: 'Regla', celda: r => h('strong.num', r.id) }, { titulo: 'Política', celda: r => r.explicar ? [r.politica, h('small.desglose', r.detalle)] : r.politica },
  { titulo: 'Valor', num: 1, celda: r => r.valor }, { titulo: 'Estado', celda: r => chip(NIVEL[r.nivel][0], NIVEL[r.nivel][1]) },
], reglas);

// ---------- Activos y efecto canje ----------
const EXPLICA_CANJE = 'El canje es la diferencia entre el dólar contado con liqui (CCL) y el dólar bolsa (MEP). Los CEDEARs siguen al primero: si el canje sube, valen más en dólares MEP aunque la acción no se mueva.';
function notaCanje(canje) {
  const paso = canje ? ` En este período pasó de ${fmt.pct(canje.desde)} a ${fmt.pct(canje.hasta)}.` : '';
  return h('p.nota.nota-canje', `${EXPLICA_CANJE}${paso} «Activos» es el rendimiento con el canje quieto; sumado al «Efecto canje» da el total.`);
}
const hayCanje = R => !!R.filas?.some(f => f.activos != null);
const columnasCanje = pc => [
  { titulo: 'Activos', num: 1, celda: f => pc(f.activos) },
  { titulo: 'Efecto canje', num: 1, celda: f => pc(f.efecto_canje) },
];
export function seccionCanje(R, titulo) {
  if (!R.filas) return null;
  if (!hayCanje(R)) return sec(titulo, h('p.nota', 'Todavía no hay datos del canje: aparecen cuando se actualicen los precios.'));
  const pc = x => x == null ? '—' : color(x, fmt.pctSigno(x, 1));
  return sec(titulo,
    h('div.tabla-periodo', tabla([{ titulo: '', celda: f => h('strong', f.nombre) }, { titulo: 'Total', num: 1, celda: f => pc(f.rend) }, ...columnasCanje(pc)], R.filas)),
    notaCanje(R.canje));
}

// ---------- Gráficos ----------
function graficoLineas(puntos, nombres, series, op) {
  const lienzo = h('canvas', { role: 'img', 'aria-label': op.aria });
  cargarScript(CDN.chart).then(() => {
    if (!lienzo.isConnected) return;
    const c = coloresSeries();
    new Chart(lienzo, {
      type: 'line',
      data: { labels: puntos.map(p => `${p.f.slice(8, 10)}/${p.f.slice(5, 7)}/${p.f.slice(2, 4)}`), datasets: series.map((data, i) => ({ label: nombres[i], data, borderColor: c.series[i], backgroundColor: c.series[i], borderWidth: 2, pointRadius: puntos.length > 40 ? 0 : 2.5, pointHoverRadius: 5, tension: 0, ...(i === 0 && op.punteadoHasta >= 0 ? { segment: { borderDash: g => g.p1DataIndex <= op.punteadoHasta ? [5, 4] : undefined } } : {}) })) },
      options: {
        animation: false, responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => ` ${x.dataset.label}: ${op.tip(x.parsed.y)}` }, bodyFont: { family: c.num } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: c.tinta2, maxTicksLimit: 6, font: { family: c.num, size: 11 } }, border: { color: c.linea } },
          y: { grid: { color: op.cero ? (g => g.tick.value === 0 ? c.tinta2 : c.linea) : c.linea }, ticks: { color: c.tinta2, font: { family: c.num, size: 11 }, callback: op.y }, border: { display: false } },
        },
      },
    });
  }).catch(() => {});
  return [h('div.leyenda-linea', nombres.map((n, i) => h('span', h('i', { style: `background:var(--serie-${i + 1})` }), n)),
    op.punteadoHasta >= 0 ? h('span', h('i.punteada'), 'estimado') : null), h('div.grafico', lienzo)];
}

// ---------- Aviso de la historia ----------
// El detalle de "falta o sobra plata en tu historia", con qué hacer.
function detalleHistoria(ctx, a) {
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
      falta || brecha ? boton('Cargar un aporte viejo', () => { ctx.menu('movimiento', 'aporte_historico'); }, 'chico.primario') : null,
      boton('Ver mis aportes cargados', () => { location.hash = 'informes/contador'; }, 'chico.fantasma')),
    h('p.nota', 'Mientras tanto, tu patrimonio de hoy y "Mes" están bien. "Año" y "Desde el inicio" son aproximados.'));
}
function lineaHistoria(ctx, a) {
  const abrir = () => dialogo('Tu historia', detalleHistoria(ctx, a), { clase: 'hoja-abajo' });
  return h('p.aviso-linea.alerta', h('span', a.linea), ' ', h('button.enlace', { type: 'button', onclick: abrir }, 'Ver'));
}

// ---------- Lo que sigue al período ----------
function celda(etq, valor) { return h('div', h('p.dato-etq', etq), h('p.dato-valor', valor)); }

function contenidoMes(ctx, datos, per) {
  const e = ctx.estado, d = e.datos;
  const R = resumenPeriodo(e, datos.historia, datos.bench, per);
  if (R.puntos.length < 2) return h('p.nota', 'Todavía no hay datos de este período.');
  const M = modeloMes(e, R, per), hx = M.hojas, F = M.frase;
  const sube = F.ganancia < 0 ? 'baja' : 'sube';
  const pc = x => x == null ? '—' : color(x, fmt.pctSigno(x, 1));
  const spy = M.contraSpy;
  const frase = h('p.mes-frase.' + sube, `${F.texto} ${F.verbo} `, explicable(`USD ${fmt.num(F.usd)}`, hx.resultado), ' (', explicable(fmt.pctSigno(F.rend, 1), hx.resultado), ')');
  const vs = spy ? h('p.mes-vs', `Con la misma plata en ${spy.nombre}: `, explicable(fmt.pctSigno(spy.rend, 1), hx.comparacion), ' · ',
    Math.abs(spy.dif) < 0.0005 ? 'quedaste igual' : [spy.abajo ? 'quedaste ' : 'le ganaste ', explicable(`${fmt.num(Math.abs(spy.dif) * 100, 1)} puntos`, hx.comparacion), spy.abajo ? ' abajo' : '']) : h('p.mes-vs', 'Sin datos de SPY para comparar.');
  const datosFila = h('div.mes-datos',
    celda('Patrimonio', explicable(fmt.usd(M.patrimonio), hx.patrimonio)),
    celda('Aportes', explicable(fmt.usd(M.aportado), hx.aportes)),
    per === 'mes' ? celda('Ahorro del mes', M.tasaAhorro != null ? explicable(fmt.pct(M.tasaAhorro, 0), hx.ahorro) : h('span.plano', 'sin cargar')) : null);
  const aviso = avisoHistoria(e, datos.historia);

  // ----- lo que todavía no se resumió (etapas 3 a 5) -----
  const C3 = d.reglas.find(x => x.id === 'C3'), c = costosAnuales(e);
  const bloques = rendimientoPorBloque(e);
  const pcPeriodo = R.pct.map(serie => serie.map(x => x * 100));
  const ultimoRec = R.puntos.reduce((m, p, i) => p.rec ? i : m, -1);
  const hechos = (d.decisiones || []).filter(x => fechas.mes(x.fecha) === fechas.mes(e.hoy));
  const tareas = ctx.plan.pasos.filter(p => !p.informativo);
  const tasa = (f, k) => f.reciente || f[k] == null ? '—' : [color(f[k], fmt.pctSigno(f[k])), f[k + '_activos'] == null ? null : h('span.desglose', h('span', `activos ${fmt.pctSigno(f[k + '_activos'])}`), h('span', `canje ${fmt.pctSigno(f[k] - f[k + '_activos'])}`))];
  return [
    frase, vs, datosFila, aviso ? lineaHistoria(ctx, aviso) : null,
    hayCanje(R) ? h('div.tabla-periodo', tabla([{ titulo: '', celda: f => h('strong', f.nombre) }, { titulo: 'En dólares', num: 1, celda: f => pc(f.rend) }, ...columnasCanje(pc), ...(R.dias >= 365 ? [{ titulo: 'Por año', num: 1, celda: f => pc(f.anual) }] : []), ...(R.inflacion ? [{ titulo: 'Descontando inflación', num: 1, celda: f => pc(f.real) }] : [])], R.filas)) : null,
    hayCanje(R) ? notaCanje(R.canje) : null,
    sec('Evolución en USD', R.puntos.length < 3 ? h('p.nota', 'El gráfico aparece a partir del tercer día con datos en el período.') : graficoLineas(R.puntos, R.nombres, R.usd, { aria: 'Evolución del patrimonio contra los benchmarks', y: v => fmt.num(v), tip: v => fmt.usd(v), punteadoHasta: ultimoRec })),
    R.puntos.length < 3 ? null : sec('Evolución en %', graficoLineas(R.puntos, R.nombres, pcPeriodo, { aria: 'Rendimiento acumulado en % contra los benchmarks', y: v => fmt.num(v, 0) + '%', tip: v => fmt.pctSigno(v / 100, 1), cero: true, punteadoHasta: ultimoRec })),
    sec('Por bloque, desde cada compra (tasa anual)', tabla([
      { titulo: '', celda: f => h('strong', f.nombre) }, { titulo: 'Costó', num: 1, celda: f => fmt.num(f.costo) }, { titulo: 'Vale', num: 1, celda: f => fmt.num(f.valor) },
      { titulo: 'Ganancia', num: 1, celda: f => color(f.ganancia, fmt.signo(f.ganancia)) }, { titulo: 'Antigüedad', num: 1, celda: f => `${fmt.num(f.meses, 0)} m` },
      { titulo: 'Anual', num: 1, celda: f => tasa(f, 'xirr') }, { titulo: 'En el núcleo', num: 1, celda: f => tasa(f, 'xirr_nucleo') }, { titulo: 'En SPY', num: 1, celda: f => tasa(f, 'xirr_spy') },
    ], bloques)),
    sec('Cumplimiento de reglas', tablaReglas(ctx.plan.reglas)),
    sec('Qué se hizo', hechos.length ? h('ul.lista-simple', hechos.map(x => h('li', `${fmt.fecha(x.fecha)} · ${x.texto}`))) : h('p.nota', 'Nada registrado este mes.')),
    sec('Qué sigue', tareas.length ? h('ul.lista-simple', tareas.map(p => h('li', p.titulo))) : h('p', `Todo en orden. Próxima acción: ${fmt.fecha(ctx.plan.proxima.fecha)}, ${ctx.plan.proxima.texto}.`)),
    sec('Costos (regla C3)', h('div.resumen', dato('Últimos 12 meses', fmt.usd(c.usd, 2), 'comisiones y gastos de operaciones'), dato('Sobre patrimonio medio', fmt.pct(c.pct, 2), C3 ? `alerta ${fmt.pct(C3.alerta, 2)}` : ''))),
  ];
}

export function informeMes(ctx) {
  const e = ctx.estado, datos = datosRendimiento(e);
  let per = 'mes';
  const cuerpo = h('div.mes-cuerpo');
  const botones = PERIODOS.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === per), onclick: () => {
    per = k;
    botones.forEach((b, i) => b.setAttribute('aria-pressed', String(PERIODOS[i][0] === per)));
    dibujar();
  } }, t));
  const dibujar = () => poner(cuerpo, contenidoMes(ctx, datos, per));
  dibujar();
  return h('article.informe.informe-mes',
    h('header.informe-cab.solo-imprimir', h('h1', 'Informe del mes'), h('p', `al ${fmt.fecha(e.hoy)}`)),
    ayudaExplicable(),
    h('div.conmutador.chico', { role: 'group', 'aria-label': 'Período' }, botones),
    cuerpo);
}
