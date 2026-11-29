// Qué se cuenta en Hoy además de los pasos: "Para saber" en tres líneas como máximo, y cuándo mostrar el semáforo argentino y
// el clima de mercado. Puro: no cambia ningún cálculo, solo decide qué se muestra y dónde queda el resto.
import { fechas, fmt } from './util.js';
import { aporteExtra } from './clima.js';
import { agendaProxima, fechaCorta, DIAS_HOY } from './calendario.js';
import { avisoIA } from './noticias.js';

export const MAXIMO_LINEAS = 3;
export const DIA_SEMANAL = 1; // si siguen en rojo, se recuerda una vez por semana: los lunes

const diaSemana = f => new Date(f + 'T12:00:00Z').getUTCDay();
const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// Una oración: hasta el primer punto seguido de espacio y mayúscula (o el final), sin pasar de `max` caracteres.
export function unaOracion(texto, max = 150) {
  const t = String(texto || '').replace(/\s+/g, ' ').trim();
  const corte = t.search(/[.!?](\s+[A-ZÁÉÍÓÚÑ¿¡]|$)/);
  const una = corte >= 0 ? t.slice(0, corte + 1) : t;
  return una.length <= max ? una : una.slice(0, max - 1).replace(/[\s,;:(]+\S*$/, '') + '…';
}

// ---------- semáforo y clima: solo cuando cambian ----------
const ALERTA = { semaforo: 'rojo', clima: 'tenso' };

// El registro diario que escribe el Action (data/semaforo.json) dice qué color tenía cada día. Se muestra el día que cambia de
// color (y el siguiente, por si no se abrió) o, si sigue en rojo (tenso, en el clima), una vez por semana.
// → { semaforo, clima }: cada uno null o { valor, antes, motivo, tipo: 'cambio' | 'semanal', desde }.
export function lecturasParaHoy(e, hoy = e.hoy) {
  const dias = Object.entries(e.semaforo_dias || {}).filter(([f]) => f <= hoy).sort(([a], [b]) => a < b ? -1 : 1);
  const salida = { semaforo: null, clima: null };
  for (const campo of ['semaforo', 'clima']) {
    const serie = dias.filter(([, x]) => x?.[campo]).map(([f, x]) => ({ f, v: x[campo], motivo: x.motivo }));
    const ultimo = serie.at(-1);
    if (!ultimo) continue;
    let desde = null, antes = null;
    for (let i = 1; i < serie.length; i++) if (serie[i].v !== serie[i - 1].v) { desde = serie[i].f; antes = serie[i - 1].v; }
    const reciente = desde && fechas.dias(desde, hoy) <= 1;
    if (reciente) salida[campo] = { valor: ultimo.v, antes, motivo: ultimo.motivo || null, tipo: 'cambio', desde };
    else if (ultimo.v === ALERTA[campo] && diaSemana(hoy) === DIA_SEMANAL) salida[campo] = { valor: ultimo.v, antes: null, motivo: ultimo.motivo || null, tipo: 'semanal', desde: null };
  }
  return salida;
}

const sinPunto = t => String(t || '').replace(/[.\s]+$/, '');
export function textoSemaforoHoy(l) {
  const causa = l.motivo ? sinPunto(l.motivo.replace(/^Argentina en \w+(: )?/, '')) : '';
  if (l.tipo === 'cambio') return `El semáforo argentino pasó de ${l.antes} a ${l.valor}${causa ? `: ${causa}` : ''}.`;
  return `El semáforo argentino sigue en ${l.valor}${causa ? `: ${causa}` : ''}.`;
}
export const textoClimaHoy = l => l.tipo === 'cambio' ? `El clima de mercado pasó de ${l.antes} a ${l.valor}.` : `El clima de mercado sigue ${l.valor}.`;
const COLOR_SEMAFORO = { verde: 'ok', amarillo: 'alerta', rojo: 'mal' }, COLOR_CLIMA = { tranquilo: 'ok', atento: 'alerta', tenso: 'mal' };

// ---------- resumen del sábado ----------
// Cuántas novedades de la cartera y cuántas señales trae: de los hechos con que se armó; sin ellos, de las líneas del texto.
export function contarResumen(r) {
  const c = r?.hechos?.cartera, s = r?.hechos?.senales;
  if (c && s) return { cartera: (c.noticias?.length || 0) + (c.agenda?.length || 0) + (c.alertas?.length || 0) + (c.semaforo?.cambios?.length || 0), senales: (s.directivos?.length || 0) + (s.analistas?.length || 0) };
  const util = l => (l || []).filter(x => !/^(sin |no hay )/i.test(x)).length;
  return { cartera: util(r?.secciones?.cartera), senales: util(r?.secciones?.senales) };
}
const plural = (n, uno, varios) => `${fmt.num(n)} ${n === 1 ? uno : varios}`;

// ---------- las líneas ----------
// Todo lo que hay para saber, en orden de importancia: { clave, color, texto (una oración), destino }.
export function lineasParaSaber(e, plan, { resumen = null } = {}) {
  const l = [];
  if (resumen) {
    const n = contarResumen(resumen);
    l.push({ clave: 'resumen', color: 'acento', texto: `Resumen del sábado: ${plural(n.cartera, 'novedad', 'novedades')} de tu cartera y ${plural(n.senales, 'señal', 'señales')}.`, destino: '#radar/resumen' });
  }
  const violadas = (plan?.reglas || []).filter(r => r.nivel === 'violada');
  if (violadas.length) l.push({
    clave: 'reglas', color: 'mal', destino: '#informes/trimestral',
    texto: violadas.length === 1 ? `Regla ${violadas[0].id} incumplida: ${sinPunto(violadas[0].politica || violadas[0].detalle).toLowerCase()}.` : `${violadas.length} reglas incumplidas: ${violadas.map(r => r.id).join(', ')}.`,
  });
  const avisos = (plan?.pasos || []).filter(p => p.informativo);
  if (avisos.length) l.push({
    clave: 'avisos', color: 'alerta', destino: '#hoy/saber',
    texto: avisos.length === 1 ? `${unaOracion(avisos[0].titulo).replace(/[.]$/, '')}.` : `${avisos.length} avisos: ${unaOracion(avisos[0].titulo).replace(/[.]$/, '')} y más.`,
  });
  const h = lecturasParaHoy(e);
  if (h.semaforo) l.push({ clave: 'semaforo', color: COLOR_SEMAFORO[h.semaforo.valor], texto: textoSemaforoHoy(h.semaforo), destino: '#informes/trimestral' });
  if (h.clima) l.push({ clave: 'clima', color: COLOR_CLIMA[h.clima.valor], texto: textoClimaHoy(h.clima), destino: '#informes/trimestral' });
  const extra = aporteExtra(e);
  if (extra) l.push({ clave: 'aporte_extra', color: 'acento', texto: unaOracion(extra.texto), destino: '#aportar' });
  const agenda = agendaProxima(e, DIAS_HOY);
  if (agenda.length) l.push({
    clave: 'calendario', color: 'acento', destino: '#informes/calendario',
    texto: `Próximo evento: ${sinPunto(agenda[0].titulo)} (${fechaCorta(agenda[0])})${agenda.length > 1 ? `; son ${agenda.length} en ${DIAS_HOY} días` : ''}.`,
  });
  const ia = avisoIA(e);
  if (ia) l.push({ clave: 'ia', color: 'alerta', texto: `Las noticias del ${fmt.fecha(ia.fecha.slice(0, 10))} se clasificaron sin IA.`, destino: '#hoy/saber' });
  return l;
}

// Las que entran en Hoy: tres como máximo. Si hay más, la tercera dice cuántas quedan y lleva a la lista completa.
export function paraSaber(lineas, maximo = MAXIMO_LINEAS) {
  if (lineas.length <= maximo) return lineas;
  const quedan = lineas.length - (maximo - 1);
  return [...lineas.slice(0, maximo - 1), { clave: 'mas', color: 'neutro', texto: `Y ${plural(quedan, 'cosa más', 'cosas más')} para saber.`, destino: '#hoy/saber' }];
}

export const diaDeLaSemana = f => NOMBRE_DIA[diaSemana(f)];
