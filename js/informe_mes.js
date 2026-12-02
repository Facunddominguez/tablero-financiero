// Informes → Mes: lo que se muestra y la cuenta detrás de cada número. Puro (sin DOM): la pantalla (js/ui/informes.js)
// solo lo dibuja y las pruebas (js/pruebas_ronda6.js) lo comprueban. No calcula nada nuevo: ordena lo que ya devuelven
// js/finanzas.js y js/estado.js y arma, renglón por renglón, la cuenta de cada número.
import { fmt } from './util.js';

export const PERIODOS = [['mes', 'Mes'], ['anio', 'Año'], ['todo', 'Desde el inicio']];

// "30/10" (sin el año si es el de hoy).
export const fechaCorta = (f, hoy) => f.slice(0, 4) === hoy.slice(0, 4) ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : fmt.fecha(f);

// La hoja del resultado de tu cartera en el período: en dólares y en porcentaje.
// R: resumenPeriodo(...) con al menos dos puntos.
export function hojaResultado(e, R) {
  const yo = R.filas[0], p0 = R.puntos[0], pn = R.puntos[R.puntos.length - 1];
  const usd = {
    titulo: 'En dólares',
    filas: [
      { etq: pn.f === e.hoy ? 'Vale hoy' : `Vale el ${fechaCorta(pn.f, e.hoy)}`, valor: pn.v, unidad: 'usd' },
      { etq: `Valía el ${fechaCorta(p0.f, e.hoy)}`, valor: p0.v, unidad: 'usd', op: '−' },
      { etq: 'Plata que entró', valor: R.flujo, unidad: 'usd', op: '−' },
      // el salto entre lo estimado y el primer registro diario no cuenta como ganancia: es el aviso de "plata de más o de menos"
      ...(Math.abs(R.ajuste) > 0.5 ? [{ etq: 'Plata de más o de menos en tu historia', valor: R.ajuste, unidad: 'usd', op: '−' }] : []),
    ],
    total: { etq: yo.ganancia < 0 ? 'Perdiste' : 'Ganaste', valor: yo.ganancia, unidad: 'usd', abs: true },
  };
  const pct = yo.activos != null
    ? { titulo: 'En porcentaje', filas: [{ etq: 'Precio de tus papeles', valor: yo.activos, unidad: 'pct' }, { etq: 'Dólar de los CEDEAR', valor: yo.efecto_canje, unidad: 'pct', op: '+' }], total: { etq: 'Rendimiento', valor: yo.rend, unidad: 'pct' } }
    : { titulo: 'En porcentaje', filas: [{ etq: 'Rendimiento del período', valor: yo.rend, unidad: 'pct' }], total: { etq: 'Rendimiento', valor: yo.rend, unidad: 'pct' } };
  const lineas = [
    R.dias >= 365 && yo.anual != null ? ['Por año', fmt.pctSigno(yo.anual)] : null,
    R.inflacion && yo.real != null ? [`Descontando inflación (IPC de EE.UU. hasta ${fmt.mes(R.inflacion.hasta)})`, fmt.pctSigno(yo.real)] : null,
  ].filter(Boolean);
  return {
    titulo: 'Tu resultado', cuentas: [usd, pct], lineas,
    nota: 'Los aportes no cuentan como ganancia: el porcentaje encadena la variación de cada día, sin la plata que entró.',
  };
}
