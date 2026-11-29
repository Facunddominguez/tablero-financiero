// "Desde la última vez": el resumen del sábado en Hoy, hasta que lo marcás leído. Informativo.
import { h, fmt, fechas } from '../util.js';
import { boton } from './comun.js';
import { contarResumen } from '../hoy.js';

export const DIAS_VIGENTE = 14;

// El resumen publicado, si es reciente y todavía no lo marcaste leído.
export function resumenSinLeer(e) {
  const r = e.resumen;
  if (!r?.id || !r.secciones || fechas.dias(r.id, e.hoy) > DIAS_VIGENTE) return null;
  return !e.datos.resumen_leido || r.id > e.datos.resumen_leido ? r : null;
}

const lista = l => h('ul.lista-simple', (l || []).map(x => h('li', x)));

// Arriba de Radar: plegado con el título del resumen; abierto si se llega desde la línea de Hoy (#radar/resumen).
export function seccionResumen(ctx, { abierto = false } = {}) {
  const r = resumenSinLeer(ctx.estado);
  if (!r) return null;
  const s = r.secciones, n = contarResumen(r);
  return h('details.resumen-semana', { 'aria-label': 'Desde la última vez', open: abierto },
    h('summary', h('strong', `Resumen del sábado ${fmt.fecha(r.id).slice(0, 5)}`), h('span.nota', ` · ${n.cartera} de tu cartera, ${n.senales} ${n.senales === 1 ? 'señal' : 'señales'}`)),
    h('h3', 'Tu cartera'), lista(s.cartera),
    h('h3', 'Señales explícitas'), lista(s.senales),
    h('p.resumen-contexto', s.contexto),
    (r.avisos || []).map(a => h('p.nota', a)),
    h('p.nota', r.por === 'plantilla' ? 'Armado con plantillas, sin IA, a partir de los datos públicos del tablero.' : `Redactado por ${r.por} con los datos públicos del tablero; los números se controlan contra esos datos.`),
    h('div.acciones.izq', boton('Marcar como leído', () => ctx.registrar({ tipo: 'resumen_leido', resumen: r.id, fecha: ctx.estado.hoy }), 'chico')));
}
