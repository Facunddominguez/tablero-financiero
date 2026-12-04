// Radar → Ideas: una tarjeta por empresa que todavía no tenés, con por qué está, CEDEAR y precio, si las reglas dejan abrir una tesis hoy y dos botones.
import { h, fmt } from '../util.js';
import { chip, boton, plegable } from './comun.js';
import { ideas } from '../ideas.js';
import { botonFantasma, nuevaPrediccion } from './diario.js';
import { usdCorto } from '../directivos.js';

const externo = (url, texto) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, texto);

function tarjeta(ctx, x) {
  const sigue = x.seguida;
  return h('li.idea', { dataset: { ticker: x.ticker } },
    h('div.idea-cab', h('strong.num', x.ticker), x.empresa ? h('span.empresa', x.empresa) : null,
      h('span.marcas', x.hayCedear ? chip('Hay CEDEAR', 'ok') : chip('Sin CEDEAR', 'neutro'), x.solapa ? chip('Solapa: ' + x.solapa, 'alerta') : null)),
    h('p.idea-porque', h('span.idea-etq', 'Por qué está acá: '), x.razones.join(' ')),
    h('p.idea-precio', h('span.idea-etq', 'CEDEAR: '), x.cedearArs != null ? `${fmt.ars(x.cedearArs)} por CEDEAR` : x.hayCedear ? 'hay, todavía sin precio' : 'no hay'),
    h('p.idea-hoy.' + (x.abrir.puede ? 'ok' : 'no'), h('span.idea-etq', 'Abrir hoy: '), x.abrir.motivo),
    h('div.acciones.izq.idea-acciones',
      sigue ? h('small.desglose', `Seguida sin comprar desde el ${fmt.fecha(sigue)}`) : botonFantasma(ctx, 'radar', x.ticker),
      x.abrir.puede ? boton('Abrir una tesis', () => nuevaPrediccion(ctx, x.ticker), 'chico primario') : h('button.boton.chico', { type: 'button', disabled: true, title: x.abrir.motivo }, 'Abrir una tesis')));
}

export function seccionIdeas(ctx) {
  const e = ctx.estado, I = ideas(e, ctx.plan);
  return h('section.ideas',
    h('h2', 'Ideas'),
    h('p.nota', 'Empresas que todavía no tenés: las de tu lista de seguimiento y las que compran directivos con fuerza.'),
    I.tarjetas.length ? h('ul.ideas-lista', I.tarjetas.map(x => tarjeta(ctx, x))) : h('p.nota', 'No hay ideas con CEDEAR por ahora.'),
    I.ocultas ? h('p.nota', `Hay ${I.ocultas} ${I.ocultas === 1 ? 'idea más, sin CEDEAR' : 'ideas más, sin CEDEAR'}: se muestran si lo prendés en Más → Configuración.`) : null,
    I.ventas.length ? [h('h3', 'Ventas de 3 o más directivos en empresas que no tenés'), h('ul.lista-simple', I.ventas.map(v => h('li', h('strong.num', v.t + ' '), `${v.vendedores} directivos vendieron${v.monto ? ` por ${usdCorto(v.monto)}` : ''} entre el ${fmt.fecha(v.desde)} y el ${fmt.fecha(v.hasta)}. `, externo(v.url, 'Ver un formulario ↗'))))] : null);
}
