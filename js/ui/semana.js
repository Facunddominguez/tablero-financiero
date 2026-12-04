// Radar → "Esta semana": una línea por papel que tenés o seguís, con qué pasó, qué significa y qué hacer. Entra entera en la primera pantalla.
import { h, fmt } from '../util.js';
import { chip } from './comun.js';
import { estaSemana, NOMBRE_SENTIDO } from '../semana.js';

const COLOR = { a_favor: 'ok', en_contra: 'alerta', neutro: 'neutro' };

export function seccionSemana(e) {
  const S = estaSemana(e);
  return h('section.esta-semana', { 'aria-label': 'Esta semana' },
    h('h2', 'Esta semana'),
    S.vacio
      ? h('p.semana-vacio', `${S.vacio.texto} · al ${fmt.fecha(S.vacio.fecha).slice(0, 5)}`)
      : h('ul.semana', S.lineas.map(l => h('li.semana-linea', { dataset: { ticker: l.ticker } },
        h('p.semana-pasa', h('strong.num', l.ticker), ' ', h('span.semana-cuando', l.cuando), ' · ', l.pasa),
        l.significa ? h('p.semana-significa', l.significa.sentido ? chip(NOMBRE_SENTIDO[l.significa.sentido], COLOR[l.significa.sentido]) : null, ' ', l.significa.texto) : null,
        h('p.semana-hacer', h('span.semana-etq', 'Qué hacer: '), h('strong', l.hacer.texto))))),
    !S.vacio && S.mas > 0 ? h('p.nota', `${S.mas === 1 ? 'Hay 1 papel más' : `Hay ${S.mas} papeles más`} con novedades, en Noticias.`) : null);
}
