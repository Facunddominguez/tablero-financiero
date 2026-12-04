// Radar de directivos en pantalla: compras con puntaje, accionables aparte del resto, y ventas en grupo.
import { h, fmt } from '../util.js';
import { tabla, chip, aviso, explicable } from './comun.js';
import { botonFantasma } from './diario.js';
import { comprasPuntuadas, ventasDestacadas, umbralRadar, porEmpresa, usdCorto, NOMBRE_RUTINA, fuerzaDirectivo, hojaFuerza } from '../directivos.js';
import { tickersPropios } from '../estado.js';

const externo = (url, texto) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, texto);

// La fuerza de la compra (Fuerte, Media o Débil); al tocarla, el puntaje y cuánto aportó cada parte.
function fuerza(x, umbral) {
  const f = fuerzaDirectivo(x.puntaje, umbral);
  return explicable(f.texto, hojaFuerza(x, umbral), { clase: 'fuerza ' + f.id });
}

// Tres columnas para que entre en el celular: el puntaje primero, que es lo que ordena.
function tablaCompras(ctx, filas, umbral) {
  return tabla([
    { titulo: 'Fuerza', celda: x => fuerza(x, umbral) },
    { titulo: 'Empresa', celda: x => [h('strong.num', x.t), h('span.empresa', x.empresa),
      h('span.marcas', x.propio ? chip(x.propio === x.t ? 'En tu cartera' : `En tu cartera (${x.propio})`, 'acento') : null, x.cedear ? chip('Hay CEDEAR', 'ok') : null, x.puntaje >= umbral && x.accionable ? chip('Compra fuerte', 'alerta') : null),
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
      h('strong.empresa-puntaje.fuerza.' + fuerzaDirectivo(g.mejor, umbral).id, fuerzaDirectivo(g.mejor, umbral).texto),
      h('span.marcas', g.propio ? chip(g.propio === g.t ? 'En tu cartera' : `En tu cartera (${g.propio})`, 'acento') : null, g.cedear ? chip('Hay CEDEAR', 'ok') : null, g.senal ? chip('Compra fuerte', 'alerta') : null)),
    tablaCompras(ctx, g.compras, umbral));
}

const filas = (ctx, compras, umbral) => h('div.empresas', porEmpresa(compras, umbral).map(g => filaEmpresa(ctx, g, umbral)));

// Lo que tenés: una fila por empresa, y las ventas de empresas que tenés. Lo de empresas que no tenés está en Ideas.
export function seccionDirectivos(ctx) {
  const e = ctx.estado, d = e.directivos;
  if (!d || (d.aviso && !(d.compras || []).length)) return d?.aviso ? h('section', h('h2', 'Compras de directivos'), aviso(`${d.aviso}: sin eso no se pueden leer los formularios de la SEC.`, 'alerta')) : null;
  const accionables = comprasPuntuadas(e).accionables.filter(x => x.propio), umbral = umbralRadar(e), mios = tickersPropios(e.posiciones);
  const ventas = ventasDestacadas(e).filter(v => mios.has(v.t));
  return h('section.directivos',
    h('h2', 'Compras de directivos · 30 días'),
    d.stale ? aviso('La última lectura de la SEC falló: se muestra el dato anterior.', 'alerta') : null,
    accionables.length ? filas(ctx, accionables, umbral) : h('p.nota', 'No hay compras de directivos en lo que tenés.'),
    ventas.length ? [h('h3', 'Ventas de directivos en lo que tenés'), listaVentas(ventas)] : null,
    h('p.nota', { style: 'margin-top:.5rem' }, `Tocá la fuerza para ver de dónde sale.${d.pendientes ? ` Quedan ${fmt.num(d.pendientes)} lecturas.` : ''}`));
}

const listaVentas = ventas => h('ul.lista-simple', ventas.map(v => h('li', h('strong.num', v.t + ' '), `${v.vendedores} directivos vendieron${v.monto ? ` por ${usdCorto(v.monto)}` : ''} (${fmt.fecha(v.desde).slice(0, 5)} al ${fmt.fecha(v.hasta).slice(0, 5)}). `, externo(v.url, 'Ver ↗'))));
