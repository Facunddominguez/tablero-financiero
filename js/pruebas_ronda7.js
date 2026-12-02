// Pruebas públicas de la ronda 7 (sin datos privados): que los números de Informes → Mes cierren. Corren junto con js/pruebas_publicas.js.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { mundoConRegistros, periodosDe, revisarExplicables, textos } from './pruebas_ronda6.js';
import { aplicarEventos, valuar } from './estado.js';
import { historiaCartera, benchmarks, resumenPeriodo } from './finanzas.js';
import { resolverCuenta, cuentaCierra } from './cuenta.js';
import { fmt } from './util.js';
import { modeloMes as modeloMesCon, hojaResultado, origenResultado } from './informe_mes.js';

const HOY = '2026-11-30';
export const modeloMes = (e, R, per) => modeloMesCon(e, R, per, historiaCartera(e));

// ---------- El caso real: ganancia en porcentaje con poca plata, pérdida con más plata después de un aporte ----------
// Mide en dólares y en porcentaje lo mismo de dos maneras que no coinciden en signo: el mes empieza con poca plata (sube 6%), entra un aporte
// grande y después baja 3% con mucha más plata. El rendimiento por tiempo da positivo (1,06 × 0,97 > 1) y los dólares dan negativo.
// Cambia en el mundo `x` los aportes y los registros diarios (el último vale lo que valen hoy las tenencias de ejemplo, así sirve también en el navegador).
export function casoReal(x, { hoy = HOY, aporte = 7000, sube = 0.06, baja = 0.03 } = {}) {
  const hoyUsd = valuar(aplicarEventos(x.datos), x.ext, hoy).total_usd;
  const r = v => Math.round(v * 100) / 100;
  const tras = hoyUsd / (1 - baja), poca = tras - aporte, inicio = poca / (1 + sube);
  // el MEP y el contado con liqui de cada día, como los guarda el registro diario (los del histórico; hoy, los de la cotización)
  const h = x.ext.historico, dolar = f => { let i = h.fechas.findLastIndex(d => d <= f); if (f >= hoy || i < 0) return [x.ext.mercado.fx.mep, x.ext.mercado.fx.ccl]; return [h.series.MEP[i], h.series.CCL[i]]; };
  const registro = (t, f) => { const [mep, ccl] = dolar(f); return { t: r(t), lp: r(t * 0.92), n: r(t * 0.55), x: r(t * 0.65), mep, ccl }; };
  x.datos.cashflows_externos_usd = [{ fecha: '2026-03-02', usd: r(inicio) }, { fecha: '2026-11-10', usd: aporte }];
  x.datos.snapshots = Object.fromEntries([['2026-03-02', inicio], ['2026-10-30', inicio], ['2026-11-09', poca], ['2026-11-10', tras], [hoy, hoyUsd]].map(([f, t]) => [f, registro(t, f)]));
  return x;
}
export const mundoCasoReal = (opciones = {}, eventos = []) => mundo({ hoy: HOY, eventos, ajustar: x => { casoReal(x, { hoy: HOY, ...opciones }); opciones.ajustar?.(x); } });

// Todos los mundos con los que se prueba cada período: con y sin registros diarios, con pérdida y el caso real.
export const MUNDOS = {
  'sin registros diarios (todo estimado)': () => mundo({ hoy: HOY }),
  'con registros diarios': () => mundoConRegistros(),
  'con pérdida': () => mundoConRegistros({ '2026-11-10': 9300, '2026-11-20': 9000, [HOY]: 8613.11 }),
  'caso real': () => mundoCasoReal(),
};

function etapa1() {
  return [
    ['Caso real: el mes ganó 6% con poca plata y perdió 3% con más: la frase dice "perdiste" con el porcentaje sobre tu plata negativo', async () => {
      const { e } = mundoCasoReal(), R = periodosDe(e).mes, m = modeloMes(e, R, 'mes'), yo = R.filas[0];
      si(yo.rend > 0 && yo.ganancia < 0, `el caso real tiene que tener signos distintos: encadenado ${yo.rend}, dólares ${yo.ganancia}`);
      si(m.frase.verbo === 'perdiste' && m.frase.ganancia < 0 && m.frase.rend < 0, JSON.stringify(m.frase));
      si(m.frase.rendEncadenado > 0 && m.frase.rendEncadenado === yo.rend, 'el encadenado sigue siendo positivo y es el de siempre: va en la hoja de la comparación');
      cerca(m.frase.rend, yo.ganancia / yo.plata, 1e-12, 'el porcentaje es la ganancia sobre la plata promedio');
      // la plata promedio: lo que valía al arrancar más el aporte ponderado por los días que estuvo (Dietz modificado)
      const H = historiaCartera(e), [p0] = R.puntos, D = 31, w = (D - 11) / D; // del 30/10 al 30/11, el aporte entró el 10/11
      cerca(yo.plata, p0.v + 7000 * w, 1e-6, 'plata promedio');
      si(textos(m.frase).indexOf('NaN') < 0 && yo.plata > p0.v && yo.plata < p0.v + 7000, 'la plata promedio queda entre lo que había y lo que había más el aporte');
      void H;
    }],
    ['El porcentaje sobre tu plata tiene siempre el mismo signo que los dólares, en todos los períodos y con todas las historias', async () => {
      let signos = new Set();
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const yo = R.filas[0], m = modeloMes(e, R, per);
          si(yo.plata > 0 && yo.rend_plata != null, `${nombre} · ${per}: hay plata promedio`);
          si(Math.sign(yo.rend_plata) === Math.sign(yo.ganancia), `${nombre} · ${per}: ${yo.ganancia} dólares y ${yo.rend_plata} de tu plata`);
          si(Math.sign(m.frase.rend) === Math.sign(m.frase.ganancia) && (m.frase.verbo === 'perdiste') === (m.frase.rend < 0 || (m.frase.rend === 0 && m.frase.ganancia < 0)), `${nombre} · ${per}: la frase`);
          signos.add(Math.sign(yo.ganancia));
        }
      }
      si(signos.has(1) && signos.has(-1), 'se probaron ganancias y pérdidas');
      // un mes sin movimiento: los dos en cero, sin signo
      const { e } = mundoCasoReal({ sube: 0, baja: 0 });
      const yo = periodosDe(e).mes.filas[0];
      cerca(yo.ganancia, 0, 0.02, 'sin movimiento no hay ganancia'); cerca(yo.rend_plata, 0, 1e-5, 'ni porcentaje');
    }],
    ['Mes: precio de tus papeles en dólares más dólar de los CEDEAR en dólares da el total exacto, tramo por tramo, en todos los períodos', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer(), H = historiaCartera(e);
        si(H.gananciaCanje && H.gananciaCanje.length === H.ganancia.length, `${nombre}: hay dólar del canje por punto`);
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const yo = R.filas[0], o = origenResultado(R);
          cerca(o.precio + o.dolar, yo.ganancia, 1e-9, `${nombre} · ${per}: la suma da el total`);
          cerca(yo.ganancia_precio + yo.ganancia_dolar, yo.ganancia, 1e-9, `${nombre} · ${per}: las dos partes de la fila`);
          cerca(resolverCuenta(o.hoja.cuentas[0]), yo.ganancia, 1e-9, `${nombre} · ${per}: la cuenta de la hoja`);
          // el dólar del período es la suma de los dólares de cada tramo (los de la historia, uno por punto)
          cerca(o.dolar, H.gananciaCanje.at(-1) - H.gananciaCanje[R.k], 1e-9, `${nombre} · ${per}: el dólar del período`);
        }
      }
    }],
    ['Mes: el dólar de los CEDEAR en dólares sale del canje (la parte expuesta × lo que se movió); sin canje quieto el precio es todo el resultado', async () => {
      // con el MEP y el contado con liqui quietos, el canje no se mueve: todo el resultado es el precio de tus papeles
      const { e } = mundo({ hoy: HOY, ajustar: x => { const h = x.ext.historico; h.series.CCL = h.series.MEP.map(m => m * 1.05); } });
      for (const [per, R] of Object.entries(periodosDe(e))) {
        const yo = R.filas[0];
        cerca(yo.ganancia_dolar, 0, 1e-6, `${per}: sin movimiento del canje no hay dólar de los CEDEAR`);
        cerca(yo.ganancia_precio, yo.ganancia, 1e-9, `${per}: el precio es todo`);
      }
      // con el canje subiendo sube el dólar de los CEDEAR, y al revés
      const subiendo = mundo({ hoy: HOY, ajustar: x => { const h = x.ext.historico; h.series.CCL = h.series.MEP.map((m, i) => m * (1.02 + 0.0008 * i)); } }).e;
      si(periodosDe(subiendo).anio.filas[0].ganancia_dolar > 0, 'el CCL sube contra el MEP: suma');
      const bajando = mundo({ hoy: HOY, ajustar: x => { const h = x.ext.historico; h.series.CCL = h.series.MEP.map((m, i) => m * (1.2 - 0.0008 * i)); } }).e;
      si(periodosDe(bajando).anio.filas[0].ganancia_dolar < 0, 'el CCL baja contra el MEP: resta');
    }],
    ['Mes: SPY con tus mismos aportes, en dólares: lo que valdría menos lo que valía menos la plata que entró, y la diferencia con vos', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer(), H = historiaCartera(e), B = benchmarks(e, H.flujos);
        for (const per of ['mes', 'anio', 'todo']) {
          const R = resumenPeriodo(e, H, B, per), m = modeloMes(e, R, per), [yo, spy] = R.filas, fin = R.puntos.at(-1).f, f0 = R.puntos[0].f;
          const entro = H.flujos.filter(a => a.fecha > f0 && a.fecha <= fin).reduce((a, x) => a + x.usd, 0);
          cerca(m.contraSpy.ganancia, B[0].valorEn(fin) - B[0].valorEn(f0) - entro, 1e-6, `${nombre} · ${per}: la ganancia de SPY`);
          cerca(m.contraSpy.difUsd, spy.ganancia - yo.ganancia, 1e-9, `${nombre} · ${per}: la diferencia`);
          si(m.contraSpy.abajo === (m.contraSpy.difUsd > 0), `${nombre} · ${per}: abajo`);
          const hoja = m.hojas.comparacion;
          for (const c of hoja.cuentas) si(cuentaCierra(c, c.total.unidad === 'usd' ? 0.51 : 0.0006), `${nombre} · ${per} · ${c.titulo}: no cierra`);
          si(hoja.cuentas[0].filas.every(f => f.unidad === 'usd') && hoja.cuentas[1].total.unidad === 'usd', 'las dos primeras cuentas de la hoja son en dólares');
        }
      }
    }],
    ['Mes: el porcentaje encadenado pasa a la hoja de la comparación, con su nombre y su oración', async () => {
      const { e } = mundoCasoReal(), R = periodosDe(e).mes, m = modeloMes(e, R, 'mes'), hoja = m.hojas.comparacion;
      igual(hoja.lineas.slice(0, 2), [['Rendimiento de tus papeles', fmt.pctSigno(R.filas[0].rend)], ['SPY', fmt.pctSigno(R.filas[1].rend)]], 'las dos líneas');
      si(/sin importar cuándo pusiste la plata\. Es la forma justa de compararte con SPY\./.test(hoja.nota), hoja.nota);
      // y ya no está en la frase
      si(!JSON.stringify(m.frase).includes(fmt.pctSigno(R.filas[0].rend)) || R.filas[0].rend_plata === R.filas[0].rend, 'la frase no lleva el encadenado');
    }],
    ['Mes: todos los números subrayados siguen abriendo una cuenta que da ese número, con el caso real también', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const m = modeloMes(e, R, per);
          revisarExplicables(m, `${nombre} · ${per}`);
          si(m.explicables.some(x => x.id === 'rendimiento') && m.explicables.find(x => x.id === 'spy').unidad === 'usd', `${nombre} · ${per}: la frase y SPY en dólares`);
        }
      }
      const { e } = mundoCasoReal(), R = periodosDe(e).mes;
      const [usd, sobre] = hojaResultado(e, R, historiaCartera(e)).cuentas;
      si(cuentaCierra(usd) && sobre.filas.map(f => f.etq).join() === 'Lo que ganaste o perdiste,Plata promedio que tuviste', 'las dos cuentas de la hoja del resultado');
    }],
  ];
}

export function pruebasRonda7() {
  return [...etapa1()];
}
