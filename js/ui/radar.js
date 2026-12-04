// Pantalla Radar, en dos partes: «Tu cartera» (esta semana, noticias y directivos de lo que tenés) e «Ideas» (empresas que todavía no tenés).
import { h, fmt, poner } from '../util.js';
import { aviso, plegable } from './comun.js';
import { proyeccion } from '../motor.js';
import { simular, textoHito } from '../simulacion.js';
import { ideas, nombreRegla } from '../ideas.js';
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

// "Ideas": empresas que todavía no tenés, una tarjeta por empresa (con sus noticias y sus compras de directivos). En el pie, lo que no es de una sola empresa.
function parteIdeas(ctx) {
  const n = compararFantasmas(ctx.estado).grupos.length, conTarjeta = new Set(ideas(ctx.estado, ctx.plan).tarjetas.map(x => x.ticker));
  return [
    seccionIdeas(ctx),
    h('div.plegables',
      plegable('Noticias de otras empresas que seguís', () => seccionNoticias(ctx.estado, { de: 'seguidas', salvo: conTarjeta })),
      plegable(`Seguidas sin comprar · ${n}`, () => seccionSeguidas(ctx)),
      plegable('Cuánto cabe y cuándo', () => cuantoCabe(ctx)))];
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
