// Radar → "Esta semana": de una a tres líneas, una por papel que tenés o que está en tu watchlist. Cada línea dice qué pasó, qué significa
// para quien tiene el papel y qué hacer ("Nada", "Revisá tu tesis", "Tenelo en cuenta el 05/12" o "Mirá el precio"). Puro e informativo:
// no genera tareas ni órdenes. El "qué significa" lo escribe la IA en la clasificación que ya existe (campos `sentido` y `sentido_motivo`).
import { fechas, fmt } from './util.js';
import { seguidosPorSubyacente, comoLoSeguis, agendaProxima } from './calendario.js';

export const DIAS_SEMANA = 7;
export const MAX_LINEAS = 3;
export const NOMBRE_SENTIDO = { a_favor: 'A favor', en_contra: 'En contra', neutro: 'Neutro' };

// "hoy", "ayer", "hace 3 días", "hace 2 semanas" y, de un mes para atrás, la fecha ("14/10"). `f`: AAAA-MM-DD o ISO.
export function fechaRelativa(f, hoy) {
  const d = fechas.dias(String(f).slice(0, 10), hoy);
  if (d <= 0) return 'hoy';
  if (d === 1) return 'ayer';
  if (d < 7) return `hace ${d} días`;
  if (d < 14) return 'hace 1 semana';
  if (d < 30) return `hace ${Math.floor(d / 7)} semanas`;
  return fmt.fecha(String(f).slice(0, 10)).slice(0, String(f).slice(0, 4) === hoy.slice(0, 4) ? 5 : 10);
}

const dm = f => `${f.slice(8, 10)}/${f.slice(5, 7)}`;

// Qué significa la noticia para quien tiene el papel. Sin la lectura de la IA (clasificada por reglas), lo dice.
function significa(x, propio) {
  const quien = propio ? 'tu posición' : 'quien lo tiene';
  if (x.sentido === 'a_favor') return { sentido: 'a_favor', texto: `A favor de ${quien}${x.sentido_motivo ? `: ${x.sentido_motivo}` : '.'}` };
  if (x.sentido === 'en_contra') return { sentido: 'en_contra', texto: `En contra de ${quien}${x.sentido_motivo ? `: ${x.sentido_motivo}` : '.'}` };
  if (x.sentido === 'neutro') return { sentido: 'neutro', texto: `No cambia ${propio ? 'tu posición' : 'el panorama'}${x.sentido_motivo ? `: ${x.sentido_motivo}` : '.'}` };
  return { sentido: null, texto: 'Todavía sin lectura de la IA: no sabemos si juega a favor o en contra.' };
}

// Qué hacer, en cuatro respuestas. Primero lo que más pesa: una noticia en contra de lo que tenés, después una muy importante a favor, después
// un evento de la empresa que viene (balance o ex dividendo) y, si no, nada.
function queHacer(x, propio, proximo) {
  if (x?.sentido === 'en_contra' && propio) return { id: 'tesis', texto: 'Revisá tu tesis' };
  if (x && (x.sentido === 'en_contra' || (x.sentido === 'a_favor' && (x.materialidad >= 3 || x.recomendacion === 'compra')) || (!x.sentido && x.materialidad >= 3))) return { id: 'precio', texto: 'Mirá el precio' };
  if (proximo) return { id: 'fecha', texto: `Tenelo en cuenta el ${dm(proximo.fecha)}`, fecha: proximo.fecha };
  return { id: 'nada', texto: 'Nada' };
}

// { lineas: [...], vacio: null | { texto, fecha } }. Una línea por empresa; hasta tres: primero lo que tenés, después lo de más peso y más nuevo.
// Sin noticias importantes de la semana ni eventos próximos: "Nada que cambie tu plan esta semana" con la fecha.
export function estaSemana(e, { hoy = e.hoy } = {}) {
  const seguidos = seguidosPorSubyacente(e), desde = fechas.sumar(hoy, -DIAS_SEMANA);
  const mio = s => s.en.includes('cartera'), mirado = s => s && (mio(s) || s.en.includes('watchlist'));
  const eventos = new Map();
  for (const ev of agendaProxima(e, DIAS_SEMANA, hoy)) if ((ev.tipo === 'balance' || ev.tipo === 'ex_dividendo') && ev.ticker && !eventos.has(ev.ticker)) eventos.set(ev.ticker, ev);

  const mejor = new Map();
  for (const x of e.noticias?.items || []) {
    const s = seguidos.get(x.t);
    if (!mirado(s) || !(x.materialidad >= 2) || x.fecha.slice(0, 10) <= desde || x.fecha.slice(0, 10) > hoy) continue;
    const y = mejor.get(x.t);
    if (!y || x.materialidad > y.materialidad || (x.materialidad === y.materialidad && x.fecha > y.fecha)) mejor.set(x.t, x);
  }
  const lineas = [...mejor.entries()].map(([t, x]) => {
    const s = seguidos.get(t), propio = mio(s);
    return { ticker: t, nombre: comoLoSeguis(t, s), propio, cuando: fechaRelativa(x.fecha, hoy), fecha: x.fecha.slice(0, 10), pasa: x.linea || x.titulo, noticia: x,
      significa: significa(x, propio), hacer: queHacer(x, propio, eventos.get(t)) };
  });
  // un evento que viene en la semana de un papel sin noticias también merece su línea
  for (const [t, ev] of eventos) {
    const s = seguidos.get(t);
    if (!mirado(s) || mejor.has(t)) continue;
    const propio = mio(s);
    lineas.push({ ticker: t, nombre: comoLoSeguis(t, s), propio, cuando: `el ${dm(ev.fecha)}`, fecha: ev.fecha, evento: ev, pasa: ev.tipo === 'balance' ? 'Presenta balance.' : 'Ex dividendo.',
      significa: { sentido: null, texto: ev.movimiento != null ? `Las opciones descuentan un movimiento de ±${fmt.pct(ev.movimiento)}.` : ev.tipo === 'balance' ? 'Puede mover el precio.' : 'Desde ese día cotiza sin el dividendo.' },
      hacer: queHacer(null, propio, ev) });
  }
  lineas.sort((a, b) => (b.propio - a.propio) || ((b.noticia?.materialidad || 0) - (a.noticia?.materialidad || 0)) || (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.ticker.localeCompare(b.ticker)));
  const quedan = lineas.slice(0, MAX_LINEAS);
  return { lineas: quedan, mas: lineas.length - quedan.length, vacio: quedan.length ? null : { texto: 'Nada que cambie tu plan esta semana', fecha: hoy } };
}

const sinTildes = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const palabras = t => new Set(sinTildes(t).split(/[^a-z0-9]+/).filter(p => p.length > 3));

// El resumen del sábado no repite lo de "Esta semana": una línea se descarta si habla de un papel que ya tiene su línea arriba y comparte con
// ella la mayoría de las palabras (o la contiene). Lo que no es de esos papeles (agenda, alertas, señales de otros) se queda.
export function sinRepetir(lineasResumen, semana) {
  const arriba = (semana?.lineas || []).map(l => ({ t: l.ticker, p: palabras(l.pasa), texto: sinTildes(l.pasa) }));
  return (lineasResumen || []).filter(linea => {
    const plano = sinTildes(linea), pal = palabras(linea);
    return !arriba.some(a => plano.includes(a.t.toLowerCase()) && (plano.includes(a.texto) || (a.p.size > 0 && [...a.p].filter(p => pal.has(p)).length / a.p.size >= 0.5)));
  });
}
