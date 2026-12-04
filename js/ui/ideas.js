// Radar → Ideas: una tarjeta por empresa que todavía no tenés, con por qué está, CEDEAR y precio, si las reglas dejan abrir una tesis hoy y dos botones.
import { h, fmt } from '../util.js';
import { chip, boton, aviso, dialogo } from './comun.js';
import { ideas } from '../ideas.js';
import { botonFantasma, nuevaPrediccion } from './diario.js';
import { usdCorto } from '../directivos.js';
import { noticiasMateriales } from '../noticias.js';
import { noticiasDeEmpresa } from './noticias.js';

const externo = (url, texto) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, texto);

// "Abrir una tesis": antes de anotarla, lo que hay que tener a mano (espera, pérdida máxima, lista de control). Es lo que antes estaba en el pie de Ideas.
export function abrirUnaTesis(ctx, ticker) {
  const e = ctx.estado, d = e.datos;
  const d1 = dialogo(`Abrir una tesis${ticker ? ' · ' + ticker : ''}`, [
    d.reglas_tesis ? [
      h('p.nota', `Esperar ${d.reglas_tesis.espera_horas} horas desde que la escribís (${d.reglas_tesis.espera_cambio_estrategico_horas} si cambia la estrategia). La pérdida prevista si sale mal no puede pasar de ${fmt.pct(d.reglas_tesis.riesgo_normal, 1)} del patrimonio (${fmt.usd(e.total_usd * d.reglas_tesis.riesgo_normal)} hoy); nunca más de ${fmt.pct(d.reglas_tesis.riesgo_max, 0)}.`),
      h('ol.pasos-ayuda', d.reglas_tesis.checklist.map(x => h('li', x))),
      h('p.nota', `Nunca: ${d.reglas_tesis.prohibido.map(x => x.toLowerCase()).join('; ')}.`),
    ] : null,
    h('p.nota', 'Escribí qué tiene que pasar para que la tesis esté bien, y qué te haría cambiar de idea.'),
    h('div.acciones', boton('Cancelar', () => d1.close(), 'fantasma'), boton('Anotar la predicción', () => { d1.close(); nuevaPrediccion(ctx, ticker); }, 'primario'))], { ancho: '34rem' });
  return d1;
}

function tarjeta(ctx, x, I, noticias) {
  const sigue = x.seguida, e = ctx.estado, grupo = noticias.get(x.ticker);
  return h('li.idea', { dataset: { ticker: x.ticker } },
    h('div.idea-cab', h('strong.num', x.ticker), x.empresa ? h('span.empresa', x.empresa) : null,
      h('span.marcas', x.hayCedear ? chip('Hay CEDEAR', 'ok') : chip('Sin CEDEAR', 'neutro'), x.solapa ? chip('Solapa: ' + x.solapa, 'alerta') : null)),
    h('p.idea-porque', h('span.idea-etq', 'Por qué está acá: '), x.razones.join(' ')),
    h('p.idea-precio', h('span.idea-etq', 'CEDEAR: '), x.cedearArs != null ? `${fmt.ars(x.cedearArs)} por CEDEAR` : x.hayCedear ? 'hay, todavía sin precio' : 'no hay'),
    // el motivo de que hoy no se pueda abrir va arriba, una vez; acá solo lo que es de esta empresa
    !I.bloqueo && x.abrir.hasta != null ? h('p.idea-hoy.ok', h('span.idea-etq', 'Primera compra: '), `hasta ${fmt.pct(x.abrir.hasta, 0)} de tu largo plazo (≈ ${fmt.usd(x.abrir.hastaUsd)})`) : null,
    grupo ? noticiasDeEmpresa(e, grupo) : null,
    h('div.acciones.izq.idea-acciones',
      sigue ? h('small.desglose', `Seguida sin comprar desde el ${fmt.fecha(sigue)}`) : botonFantasma(ctx, 'radar', x.ticker),
      I.bloqueo ? h('button.boton.chico', { type: 'button', disabled: true, title: I.bloqueo.motivo }, 'Abrir una tesis') : boton('Abrir una tesis', () => abrirUnaTesis(ctx, x.ticker), 'chico primario')));
}

export function seccionIdeas(ctx) {
  const e = ctx.estado, I = ideas(e, ctx.plan), noticias = new Map(noticiasMateriales(e).map(g => [g.ticker, g]));
  return h('section.ideas',
    h('h2', 'Ideas'),
    h('p.nota', 'Empresas que todavía no tenés: las de tu lista de seguimiento y las que compran directivos con fuerza.'),
    I.bloqueo ? aviso(I.bloqueo.motivo, 'alerta.fijo') : null,
    I.tarjetas.length ? h('ul.ideas-lista', I.tarjetas.map(x => tarjeta(ctx, x, I, noticias))) : h('p.nota', 'No hay ideas con CEDEAR por ahora.'),
    I.ocultas ? h('p.nota', `Hay ${I.ocultas} ${I.ocultas === 1 ? 'idea más, sin CEDEAR' : 'ideas más, sin CEDEAR'}: se muestran si lo prendés en Más → Configuración.`) : null,
    I.ventas.length ? [h('h3', 'Ventas de 3 o más directivos en empresas que no tenés'), h('ul.lista-simple', I.ventas.map(v => h('li', h('strong.num', v.t + ' '), `${v.vendedores} directivos vendieron${v.monto ? ` por ${usdCorto(v.monto)}` : ''} entre el ${fmt.fecha(v.desde)} y el ${fmt.fecha(v.hasta)}. `, externo(v.url, 'Ver un formulario ↗'))))] : null);
}
