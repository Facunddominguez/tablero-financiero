// Pantalla Radar, en dos partes: «Tu cartera» (esta semana, noticias y directivos de lo que tenés) e «Ideas» (empresas que todavía no tenés).
import { h, fmt, poner } from '../util.js';
import { tabla, aviso, boton, plegable } from './comun.js';
import { botonFantasma, nuevaPrediccion } from './diario.js';
import { proyeccion } from '../motor.js';
import { simular, textoHito } from '../simulacion.js';
import { tickersPropios } from '../estado.js';
import { ajustesRadar, nombreRegla } from '../ideas.js';
import { conCedear } from '../directivos.js';
import { seccionIdeas } from './ideas.js';
import { compararFantasmas } from '../diario.js';
import { seccionNoticias } from './noticias.js';
import { seccionDirectivos } from './directivos.js';
import { seccionResumen } from './resumen.js';
import { seccionSemana } from './semana.js';
import { estaSemana } from '../semana.js';
import { seccionPredicciones, seccionSeguidas } from './informes.js';

// Cuándo se podría abrir una tesis nueva, con rango (misma simulación que Informes → Proyección).
function cuandoTesis(e) {
  const sim = simular(e), t = sim?.hitos.tesis, R7 = e.datos.reglas.find(r => r.id === 'R7');
  if (!t) return null;
  const llena = R7?.max_tesis != null && e.tesis_activas >= R7.max_tesis ? ` Además, hoy tenés ${e.tesis_activas} tesis y el máximo es ${R7.max_tesis}: habría que cerrar una.` : '';
  return h('p.nota.cuando-tesis',
    h('strong', 'Cuándo se podría abrir una tesis: '),
    t.cumplida ? `el núcleo y los satélites ya lo permiten.${llena}`
      : `${textoHito(t, sim.horizonte)}. Chance de que pase antes de 12 meses: ${fmt.pct(t.en12, 0)}; antes de 24: ${fmt.pct(t.en24, 0)}.${llena} `,
    t.cumplida ? null : h('a', { href: '#informes/proyeccion' }, 'Ver la proyección →'));
}

// Compras en grupo de la semana (OpenInsider): dentro de Ideas, plegado. Sin CEDEAR no se muestran salvo que se prenda en Configuración.
function comprasEnGrupo(ctx) {
  const e = ctx.estado, ins = e.insiders || { filas: [] }, aj = ajustesRadar(e), hay = conCedear(e), cedears = e.mercado?.cedears?.precios || {};
  const mios = tickersPropios(e.posiciones);
  const filas = (ins.filas || []).filter(f => !mios.has(f.ticker) && (aj.sinCedear || cedears[f.ticker] || hay.has(f.ticker))).sort((a, b) => b.monto - a.monto);
  return h('div',
    filas.length ? tabla([
      // La empresa y su marca van juntas: así se ve en el celular sin deslizar la tabla.
      { titulo: 'Empresa', celda: f => [h('strong.num', f.ticker), h('span.empresa', f.empresa), botonFantasma(ctx, 'radar', f.ticker)] },
      { titulo: 'Directivos', num: 1, celda: f => fmt.num(f.insiders) },
      { titulo: 'Monto USD', num: 1, celda: f => fmt.num(f.monto) },
      { titulo: 'Fecha', num: 1, celda: f => fmt.fecha(f.fecha) },
    ], filas) : h('p.nota', 'No hay compras en grupo que cumplan el filtro esta semana.'),
    h('p.nota', { style: 'margin-top:.5rem' },
      `Fuente: OpenInsider (3 o más directivos comprando, por más de USD 400 mil). ${ins.actualizado ? 'Actualizado ' + fmt.hace(ins.actualizado) + '.' : ''}${ins.stale ? ' El último intento falló: se muestra el dato anterior.' : ''} `,
      ins.url ? h('a', { href: ins.url, target: '_blank', rel: 'noopener noreferrer' }, 'Ver el filtro original') : null));
}

// Cuánto cabe en la cartera y cuándo se podría abrir una tesis: lo que antes explicaba la tabla de la lista de seguimiento.
async function cuantoCabe(ctx) {
  await ctx.cargar('argentina'); // la simulación de "cuándo se podría abrir una tesis" usa la historia de fondos y tasas
  const e = ctx.estado, d = e.datos;
  const R5 = d.reglas.find(r => r.id === 'R5'), R7 = d.reglas.find(r => r.id === 'R7'), pr = proyeccion(e);
  const total = (d.watchlist || []).reduce((a, w) => a + (w.max_inicial || 0), 0), enSpy = (d.watchlist || []).filter(w => /SPY/i.test(w.solapamiento || '')).length;
  const partes = [`Abrir toda la lista sumaría ${fmt.pct(total, 0)} de tu largo plazo; el objetivo para todos los satélites juntos es ${fmt.pct(R5?.objetivo ?? 0, 0)} y hoy son ${fmt.pct(e.satelites_lp)}.`];
  if (pr.satelites_alerta) partes.push(pr.satelites_alerta.texto);
  if (R7?.max_tesis != null && e.tesis_activas >= R7.max_tesis) partes.push(`Hay ${e.tesis_activas} tesis abiertas y el máximo es ${R7.max_tesis}: para abrir una hay que cerrar otra.`);
  if (enSpy) partes.push(`${enSpy} de los ${d.watchlist.length} nombres ya están dentro de SPY.`);
  return [
    h('p.nota', `La primera compra de cada nombre tiene un tope, en % de tu largo plazo, para cuando la regla ${nombreRegla(e, 'R7')} lo permita. `, partes.join(' ')),
    cuandoTesis(e)];
}

function antesDeUnaTesis(ctx) {
  const e = ctx.estado, d = e.datos;
  return [
    d.reglas_tesis ? [
      h('p.nota', `Esperar ${d.reglas_tesis.espera_horas} horas desde que la escribís (${d.reglas_tesis.espera_cambio_estrategico_horas} si cambia la estrategia). La pérdida prevista si sale mal no puede pasar de ${fmt.pct(d.reglas_tesis.riesgo_normal, 1)} del patrimonio (${fmt.usd(e.total_usd * d.reglas_tesis.riesgo_normal)} hoy); nunca más de ${fmt.pct(d.reglas_tesis.riesgo_max, 0)}.`),
      h('ol.pasos-ayuda', d.reglas_tesis.checklist.map(x => h('li', x))),
      h('p.nota', `Nunca: ${d.reglas_tesis.prohibido.map(x => x.toLowerCase()).join('; ')}.`),
    ] : null,
    h('p.nota', 'Escribí qué tiene que pasar para que la tesis esté bien, y qué te haría cambiar de idea.'),
    h('div.acciones.izq', boton('Anotar la predicción', () => nuevaPrediccion(ctx), 'chico'))];
}

// "Tu cartera": lo que pasa con lo que tenés. "Esta semana" entra entera en la primera pantalla.
function parteCartera(ctx, sub) {
  const e = ctx.estado;
  return [
    ctx.plan.solo_observacion ? aviso(`Nuevas tesis bloqueadas por la regla ${nombreRegla(e, 'R7')}: solo observación.`, 'alerta.fijo') : null,
    seccionSemana(e),
    seccionResumen(ctx, { abierto: sub === 'resumen', semana: estaSemana(e) }),
    seccionNoticias(e, { de: 'cartera' }),
    seccionDirectivos(ctx),
    h('div.plegables', plegable('Predicciones', () => seccionPredicciones(ctx), { abierto: sub === 'diario' }))];
}

// "Ideas": empresas que todavía no tenés, una tarjeta por empresa.
function parteIdeas(ctx) {
  const n = compararFantasmas(ctx.estado).grupos.length;
  return [
    seccionIdeas(ctx),
    h('div.plegables',
      plegable('Noticias de lo que seguís', () => seccionNoticias(ctx.estado, { de: 'seguidas' })),
      plegable('Compras en grupo de la semana', () => comprasEnGrupo(ctx)),
      plegable(`Seguidas sin comprar · ${n}`, () => seccionSeguidas(ctx)),
      plegable('Cuánto cabe y cuándo', () => cuantoCabe(ctx)),
      plegable('Antes de abrir una tesis nueva', () => antesDeUnaTesis(ctx)))];
}

export function vistaRadar(ctx, sub) {
  let parte = sub === 'ideas' ? 'ideas' : 'cartera';
  const cuerpo = h('div.radar-cuerpo');
  const PARTES = [['cartera', 'Tu cartera'], ['ideas', 'Ideas']];
  const botones = PARTES.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === parte), onclick: () => { parte = k; pintar(); } }, t));
  const pintar = () => {
    botones.forEach((b, i) => b.setAttribute('aria-pressed', String(PARTES[i][0] === parte)));
    poner(cuerpo, parte === 'ideas' ? parteIdeas(ctx) : parteCartera(ctx, sub));
  };
  pintar();
  return h('div.vista.radar',
    h('header.vista-cab', h('h1', 'Radar'), h('div.conmutador.chico', { role: 'group', 'aria-label': 'Radar' }, botones)),
    cuerpo);
}
