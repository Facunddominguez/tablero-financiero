// Radar de directivos en pantalla: compras con puntaje, accionables aparte del resto, y ventas en grupo.
import { h, fmt } from '../util.js';
import { tabla, chip, aviso } from './comun.js';
import { botonFantasma } from './diario.js';
import { comprasPuntuadas, ventasDestacadas, umbralRadar, porEmpresa, usdCorto, NOMBRE_RUTINA, NOMBRE_PARTE } from '../directivos.js';
import { tickersPropios } from '../estado.js';

const externo = (url, texto) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, texto);

// El puntaje y, al tocarlo, cuánto aportó cada parte.
function puntaje(x, umbral) {
  return h('details.puntaje',
    h('summary', h('strong.num' + (x.puntaje >= umbral ? '.alto' : ''), fmt.num(x.puntaje))),
    h('ul', Object.entries(x.partes || {}).map(([k, v]) => h('li', `${NOMBRE_PARTE[k] || k}: ${v == null ? 'sin dato' : fmt.pct(v, 0)}`))));
}

// Tres columnas para que entre en el celular: el puntaje primero, que es lo que ordena.
function tablaCompras(ctx, filas, umbral) {
  return tabla([
    { titulo: 'Puntaje', celda: x => puntaje(x, umbral) },
    { titulo: 'Empresa', celda: x => [h('strong.num', x.t), h('span.empresa', x.empresa),
      h('span.marcas', x.propio ? chip(x.propio === x.t ? 'En tu cartera' : `En tu cartera (${x.propio})`, 'acento') : null, x.cedear ? chip('Hay CEDEAR', 'ok') : null, x.puntaje >= umbral && x.accionable ? chip('Señal', 'alerta') : null),
      botonFantasma(ctx, 'radar', x.t)] },
    { titulo: 'Compra', celda: x => [h('span.num', x.monto == null ? 'USD —' : fmt.usd(x.monto)),
      h('small.desglose', `${x.dueno} · ${x.cargo}`),
      h('small.desglose', [NOMBRE_RUTINA[x.rutina] || 'historia sin mirar', x.aumento == null ? '' : `tenencia ${x.aumento >= 1 ? 'nueva o duplicada' : '+' + fmt.pct(x.aumento, 0)}`, x.plan ? 'plan prefijado' : ''].filter(Boolean).join(' · ')),
      h('small.desglose', externo(x.url, `${fmt.fecha(x.fecha)} ↗`))] },
  ], filas, { clase: 'compacta.directivos-tabla' });
}

function filaEmpresa(ctx, g, umbral) {
  return h('details.empresa-fila',
    h('summary',
      h('span.empresa-nombre', h('strong.num', g.t), h('span.empresa', g.empresa)),
      h('span.empresa-datos', `${g.directivos === 1 ? '1 directivo' : `${g.directivos} directivos`} · ${g.monto ? usdCorto(g.monto) : 'monto sin dato'}${g.sinMonto && g.monto ? '+' : ''}`),
      h('strong.num.empresa-puntaje' + (g.mejor >= umbral ? '.alto' : ''), { title: 'Mejor puntaje, de 0 a 100' }, fmt.num(g.mejor)),
      h('span.marcas', g.propio ? chip(g.propio === g.t ? 'En tu cartera' : `En tu cartera (${g.propio})`, 'acento') : null, g.cedear ? chip('Hay CEDEAR', 'ok') : null, g.senal ? chip('Señal', 'alerta') : null)),
    tablaCompras(ctx, g.compras, umbral));
}

const filas = (ctx, compras, umbral) => h('div.empresas', porEmpresa(compras, umbral).map(g => filaEmpresa(ctx, g, umbral)));

// Lo que sigue o tenés (con CEDEAR): una fila por empresa, y las ventas de empresas que tenés.
export function seccionDirectivos(ctx) {
  const e = ctx.estado, d = e.directivos;
  if (!d || (d.aviso && !(d.compras || []).length)) return d?.aviso ? h('section', h('h2', 'Compras de directivos con puntaje'), aviso(`${d.aviso}: sin eso no se pueden leer los formularios de la SEC.`, 'alerta')) : null;
  const { accionables } = comprasPuntuadas(e), umbral = umbralRadar(e), mios = tickersPropios(e.posiciones);
  const ventas = ventasDestacadas(e).filter(v => mios.has(v.t));
  return h('section.directivos',
    h('h2', 'Compras de directivos · 30 días'),
    d.stale ? aviso('La última lectura de la SEC falló: se muestra el dato anterior.', 'alerta') : null,
    accionables.length ? filas(ctx, accionables, umbral) : h('p.nota', 'No hay compras de directivos en lo que seguís ni en empresas con CEDEAR.'),
    ventas.length ? [h('h3', 'Ventas de 3 o más directivos en lo que tenés'), listaVentas(ventas)] : null,
    h('p.nota', { style: 'margin-top:.5rem' }, `Puntaje de 0 a 100 (criterio propio). Tocá una empresa para ver cada compra; desde ${fmt.num(umbral)} se sigue como fantasma.${d.pendientes ? ` Quedan ${fmt.num(d.pendientes)} lecturas.` : ''}`));
}

const listaVentas = ventas => h('ul.lista-simple', ventas.map(v => h('li', h('strong.num', v.t + ' '), `${v.vendedores} directivos vendieron${v.monto ? ` por ${fmt.usd(v.monto)}` : ''} entre el ${fmt.fecha(v.desde)} y el ${fmt.fecha(v.hasta)}. `, externo(v.url, 'Ver un formulario ↗'))));

// Para "Ver más señales": las compras de empresas sin CEDEAR que no tenés y las ventas de empresas que no tenés.
export function masSenalesDirectivos(ctx) {
  const e = ctx.estado, d = e.directivos;
  if (!d) return [];
  const { otras } = comprasPuntuadas(e), umbral = umbralRadar(e), mios = tickersPropios(e.posiciones);
  const ventas = ventasDestacadas(e).filter(v => !mios.has(v.t));
  return [
    otras.length ? h('div', h('h3', `Compras de directivos en empresas sin CEDEAR (${new Set(otras.map(x => x.t)).size})`), filas(ctx, otras, umbral)) : null,
    ventas.length ? h('div', h('h3', `Ventas de 3 o más directivos en empresas que no tenés (${ventas.length})`), listaVentas(ventas)) : null,
  ].filter(Boolean);
}
