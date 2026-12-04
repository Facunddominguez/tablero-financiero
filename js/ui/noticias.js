// Noticias en pantalla: las materiales por empresa (Radar). Una noticia por hecho, fechas relativas, un punto en lo nuevo y filtros.
import { h, fmt, poner } from '../util.js';
import { chip } from './comun.js';
import { noticiasMateriales, usoIA, porReglas, fuentesDe, NOMBRE_MATERIALIDAD, categoriaVisible, filtrarNoticias, deQuien, FILTROS, esNueva, cuantasNuevas, partirGrupo } from '../noticias.js';
import { fechaRelativa } from '../semana.js';

const CLAVE_VISTAS = 'tablero.noticias_vistas';

// Lo que se leyó, en este dispositivo. Si el navegador no deja guardar, no pasa nada: todo vuelve a verse como nuevo.
const leerVistas = () => { try { return localStorage.getItem(CLAVE_VISTAS); } catch { return null; } };
const guardarVistas = iso => { try { localStorage.setItem(CLAVE_VISTAS, iso); } catch { /* sin almacenamiento */ } };

// Un enlace por fuente: una noticia que juntó el mismo hecho en español y en inglés (o en días distintos) lleva todas.
export function enlaceFuente(x) {
  const fuentes = fuentesDe(x);
  return fuentes.map((f, i) => [i ? ', ' : null, h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', title: x.titulo }, `${f.medio || x.fuente} ↗`)]);
}

function noticia(x, e, vistas) {
  const cat = categoriaVisible(x);
  return h('li.noticia' + (esNueva(x, vistas, e.hoy) ? '.nueva' : ''),
    h('p.noticia-linea', esNueva(x, vistas, e.hoy) ? h('span.punto-nuevo', { title: 'Nueva desde la última vez', role: 'img', 'aria-label': 'Nueva' }) : null,
      chip(NOMBRE_MATERIALIDAD[x.materialidad], x.materialidad >= 3 ? 'alerta' : 'acento'), ' ', x.linea || x.titulo),
    h('p.noticia-meta', fechaRelativa(x.fecha, e.hoy), cat ? ` · ${cat}` : null, ' · ', enlaceFuente(x), porReglas(x) ? [' · ', h('span', { title: 'Clasificada sin IA, con ítems del 8-K y palabras clave' }, 'por reglas')] : null));
}

// `de`: 'cartera' (lo que tenés) o 'seguidas' (lo que solo seguís: watchlist y seguidas sin comprar).
// Las noticias de una empresa dentro de otra tarjeta (Ideas): la más importante a la vista y el resto en "Ver N más".
export function noticiasDeEmpresa(e, grupo) {
  const vistas = leerVistas(), [primera, ...resto] = grupo.items;
  return h('div.idea-noticias', h('ul', noticia(primera, e, vistas)),
    resto.length ? h('details.otra-forma', h('summary', `Ver ${resto.length} más`), h('ul', resto.map(x => noticia(x, e, vistas)))) : null);
}

// `salvo`: empresas que ya tienen sus noticias en otra parte (la tarjeta de Ideas). Si no queda nada, no hay sección.
export function seccionNoticias(e, { de = 'cartera', salvo = null } = {}) {
  const todos = deQuien(noticiasMateriales(e), de).filter(g => !salvo?.has(g.ticker)), uso = usoIA(e);
  if (salvo && !todos.length) return null;
  const total = e.noticias?.items?.length || 0;
  const reglas = todos.some(g => g.items.some(porReglas));
  let filtro = 'todas', vistas = leerVistas();
  const cuerpo = h('div.noticias-cuerpo'), chips = h('div.filtros.no-imprimir', { role: 'group', 'aria-label': 'Filtrar noticias' }), marcar = h('p.noticias-leidas.no-imprimir');
  const pintar = () => {
    const grupos = filtrarNoticias(todos, filtro), nuevas = cuantasNuevas(todos, vistas, e.hoy);
    poner(chips, ...FILTROS.map(([k, t]) => h('button.filtro', { type: 'button', 'aria-pressed': String(k === filtro), onclick: () => { filtro = k; pintar(); } }, t)));
    poner(marcar, nuevas ? [h('span', `${nuevas} ${nuevas === 1 ? 'nueva' : 'nuevas'} desde la última vez · `), h('button.enlace', { type: 'button', onclick: () => { vistas = new Date().toISOString(); guardarVistas(vistas); pintar(); } }, 'Marcar todo como leído')] : null);
    poner(cuerpo, ...(grupos.length ? grupos.map(g => { const { vistas: a, resto } = partirGrupo(g); return h('div.noticias-grupo',
      h('h3', g.nombre),
      h('ul', a.map(x => noticia(x, e, vistas))),
      resto.length ? h('details.otra-forma', h('summary', `Ver ${resto.length} más`), h('ul', resto.map(x => noticia(x, e, vistas)))) : null); })
      : [h('p.nota', filtro === 'todas' ? 'No hay noticias relevantes de lo que seguís.' : 'No hay noticias con este filtro.')]));
  };
  pintar();
  return h('section.noticias',
    h('h2', de === 'cartera' ? 'Noticias de lo que tenés · 30 días' : 'Noticias de lo que seguís · 30 días'),
    !e.noticias ? h('p.nota', 'Todavía no hay noticias: aparecen cuando la app publica qué seguir (al sincronizar) y corre la actualización.')
      : [todos.length ? [chips, marcar] : null, cuerpo],
    e.noticias && de === 'cartera' ? h('p.nota', `${reglas ? '«Por reglas»: no la leyó una IA.' : ''}${uso.costo_usd > 0 ? ` IA en 30 días: USD ${fmt.num(uso.costo_usd, 3)}.` : ''}`) : null);
}
