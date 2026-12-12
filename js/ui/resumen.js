// "Desde la última vez": el resumen del sábado en Hoy, hasta que lo marcás leído. Informativo.
import { h, fmt, fechas } from '../util.js';
import { boton, dialogo } from './comun.js';
import { sinRepetir } from '../semana.js';

export const DIAS_VIGENTE = 14;

// La hoja se abre sola una sola vez por navegación: un nuevo dibujo de la pantalla (sincronizar, actualizar precios) no la reabre.
let yaAbierto = null;
export const nuevaNavegacion = () => { yaAbierto = null; };
export function abrirUnaVez(id) { if (yaAbierto === id) return false; yaAbierto = id; return true; }

// El resumen publicado, si es reciente y todavía no lo marcaste leído.
export function resumenSinLeer(e) {
  const r = e.resumen;
  if (!r?.id || !r.secciones || fechas.dias(r.id, e.hoy) > DIAS_VIGENTE) return null;
  return !e.datos.resumen_leido || r.id > e.datos.resumen_leido ? r : null;
}

const lista = l => h('ul.lista-simple', (l || []).map(x => h('li', x)));

// Debajo de "Esta semana": una línea, "Resumen del sábado 28/11 · Ver"; la hoja trae el resumen sin repetir lo que ya está arriba.
// Abierta de entrada si se llega desde la línea de Hoy (#radar/resumen).
export function seccionResumen(ctx, { abierto = false, semana = null } = {}) {
  const r = resumenSinLeer(ctx.estado);
  if (!r) return null;
  const s = r.secciones, cartera = sinRepetir(s.cartera, semana), senales = sinRepetir(s.senales, semana);
  const abrir = () => {
    const d = dialogo(`Resumen del sábado ${fmt.fecha(r.id).slice(0, 5)}`, h('div.resumen-semana',
      cartera.length ? [h('h3', 'Tu cartera'), lista(cartera)] : null,
      senales.length ? [h('h3', 'Recomendaciones y compras de directivos'), lista(senales)] : null,
      !cartera.length && !senales.length ? h('p.nota', 'Todo lo que trae este resumen ya está en «Esta semana».') : null,
      h('p.resumen-contexto', s.contexto),
      (r.avisos || []).map(a => h('p.nota', a)),
      h('p.nota', r.por === 'plantilla' ? 'Armado con plantillas, sin IA, a partir de los datos públicos del tablero.' : `Redactado por ${r.por} con los datos públicos del tablero; los números se controlan contra esos datos.`),
      h('div.acciones.izq', boton('Marcar como leído', () => { d.close(); ctx.registrar({ tipo: 'resumen_leido', resumen: r.id, fecha: ctx.estado.hoy }); }, 'chico'))), { clase: 'hoja-abajo' });
  };
  const linea = h('p.resumen-linea', { 'aria-label': 'Resumen del sábado' }, h('strong', `Resumen del sábado ${fmt.fecha(r.id).slice(0, 5)}`), ' · ', h('button.enlace', { type: 'button', onclick: abrir }, 'Ver'));
  if (abierto && abrirUnaVez(r.id)) setTimeout(() => { if (linea.isConnected) abrir(); }, 0);
  return linea;
}
