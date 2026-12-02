// Pruebas públicas de la ronda 7 (sin datos privados): que los números de Informes → Mes cierren. Corren junto con js/pruebas_publicas.js.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { mundoConRegistros, periodosDe, revisarExplicables, textos } from './pruebas_ronda6.js';
import { aplicarEventos, valuar } from './estado.js';
import { historiaCartera, benchmarks, resumenPeriodo } from './finanzas.js';
import { resolverCuenta, cuentaCierra } from './cuenta.js';
import { fmt } from './util.js';
import { modeloMes as modeloMesCon, hojaResultado, origenResultado, hojaComposicion, tramosDelPeriodo, explicacionSignos } from './informe_mes.js';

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
  // la app guarda un registro el día del resumen base si falta: que sea el primero, para que no agregue otro en el medio
  x.datos.meta = { ...x.datos.meta, fecha_snapshot: '2026-03-02' };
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


function etapa2() {
  const textoDe = (e, R, per) => hojaResultado(e, R, historiaCartera(e), per);
  return [
    ['Hoja del resultado: si el porcentaje por tiempo y los dólares tienen distinto signo, una oración con tus números lo explica (y solo entonces)', async () => {
      const { e } = mundoCasoReal(), R = periodosDe(e).mes, hoja = textoDe(e, R, 'mes');
      si(/^Ganaste 6% cuando tenías USD\s[\d.]+ y perdiste 3% cuando tenías USD\s[\d.]+: en porcentaje ganaste, en dólares perdiste\.$/.test(hoja.oracion), String(hoja.oracion));
      // los números son los de los tramos: poca plata antes del aporte, mucha después
      const [a, , b] = tramosDelPeriodo(e, R, historiaCartera(e), 'mes').filas;
      si(hoja.oracion.includes(fmt.usd(a.capital)) && hoja.oracion.includes(fmt.usd(b.capital)) && a.capital < 2500 && b.capital > 8000, hoja.oracion);
      // Año y Desde el inicio: por mes, y también lo explica
      for (const per of ['anio', 'todo']) si(/^Ganaste .*perdiste.*en porcentaje ganaste, en dólares perdiste\.$/.test(textoDe(e, periodosDe(e)[per], per).oracion), `${per}: ${textoDe(e, periodosDe(e)[per], per).oracion}`);
      // al revés: pierde con poca plata y gana con más: en porcentaje perdiste, en dólares ganaste
      const { e: al } = mundoCasoReal({ sube: -0.06, baja: -0.03 }), Ral = periodosDe(al).mes;
      si(Ral.filas[0].ganancia > 0 && Ral.filas[0].rend < 0, 'el mundo al revés tiene signos distintos');
      si(/^Perdiste 6% cuando tenías .* y ganaste 3% cuando tenías .*: en porcentaje perdiste, en dólares ganaste\.$/.test(textoDe(al, Ral, 'mes').oracion), String(textoDe(al, Ral, 'mes').oracion));
      // si dicen lo mismo, no hay oración
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e: x } = hacer();
        for (const [per, Rx] of Object.entries(periodosDe(x))) {
          const yo = Rx.filas[0], dicen = Math.sign(yo.rend) === Math.sign(yo.ganancia) || fmt.esCero(yo.rend);
          si(dicen === !textoDe(x, Rx, per).oracion || !dicen, `${nombre} · ${per}: la oración sale solo con signos distintos`);
          if (dicen) si(!textoDe(x, Rx, per).oracion, `${nombre} · ${per}: no hay nada que explicar`);
        }
      }
      igual(explicacionSignos({ ganancia: 10, rend: 0.02 }, []), null, 'sin tramos no inventa');
    }],
    ['Hoja del resultado: "Valía el …" y "Vale hoy" se tocan y muestran de qué estaba hecho el valor con lo que guarda el registro diario', async () => {
      const { e } = mundoCasoReal(), R = periodosDe(e).mes, [usd] = textoDe(e, R, 'mes').cuentas;
      const valia = usd.filas.find(f => /^Valía el/.test(f.etq)), vale = usd.filas.find(f => f.etq === 'Vale hoy');
      for (const f of [valia, vale]) {
        si(f.hoja?.cuentas?.length === 1, `${f.etq}: abre una hoja`);
        const c = f.hoja.cuentas[0], reg = e.datos.snapshots[f.etq === 'Vale hoy' ? HOY : '2026-10-30'];
        cerca(resolverCuenta(c), f.valor, 0.51, `${f.etq}: las partes suman el valor`);
        igual(c.filas.map(x => x.etq), ['Núcleo', 'Resto del largo plazo', 'Reserva de emergencia'], `${f.etq}: de qué está hecho`);
        cerca(c.filas[0].valor, reg.n, 1e-9, 'el núcleo del registro'); cerca(c.filas[1].valor, reg.lp - reg.n, 1e-9, 'el resto del largo plazo'); cerca(c.filas[2].valor, reg.t - reg.lp, 1e-9, 'la reserva');
        si(f.hoja.lineas[0][0] === 'Dólar MEP de ese día' && f.hoja.lineas[0][1] === fmt.num(reg.mep, 2), `${f.etq}: el MEP de ese día`);
        si(cuentaCierra(c, 0.51), `${f.etq}: la cuenta cierra`);
      }
      // un valor estimado (antes del primer registro diario) lo dice en una oración
      const { e: est } = mundo({ hoy: HOY }), Rest = periodosDe(est).anio, [uest] = textoDe(est, Rest, 'anio').cuentas;
      const viejo = uest.filas.find(f => /^Valía el/.test(f.etq));
      si(viejo.hoja.cuentas.length === 0 && /Es un valor estimado/.test(viejo.hoja.nota) && /no hay detalle/.test(viejo.hoja.nota), JSON.stringify(viejo.hoja));
      si(hojaComposicion(est, { f: '2026-05-01', rec: true, v: 5000 }, 'x').nota.includes('estimado'), 'un punto estimado lo dice');
    }],
    ['Tramo por tramo: en Mes una fila por registro, en Año y Desde el inicio una por mes; la última fila suma y coincide con la frase, en los tres períodos', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer(), H = historiaCartera(e);
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const T = tramosDelPeriodo(e, R, H, per), yo = R.filas[0], hoja = textoDe(e, R, per), t = hoja.detalle.hoja.tabla;
          const quien = `${nombre} · ${per}`;
          // una fila por registro (Mes) o por mes (Año y Desde el inicio)
          const esperadas = per === 'mes' ? R.puntos.length - 1 : new Set(R.puntos.slice(1).map(p => p.f.slice(0, 7))).size;
          igual(T.filas.length, esperadas, `${quien}: cantidad de filas`);
          igual(t.filas.length, esperadas, `${quien}: filas de la tabla`);
          // la última fila suma lo de la frase
          cerca(T.total.ganancia, yo.ganancia, 1e-6, `${quien}: la ganancia total`);
          cerca(T.filas.reduce((a, f) => a + f.ganancia, 0), yo.ganancia, 1e-6, `${quien}: las filas suman la ganancia de la frase`);
          const [usd] = hoja.cuentas, entro = usd.filas.find(f => f.etq === 'Plata que entró').valor;
          cerca(T.total.entro + T.salto, usd.filas[0].valor - usd.filas[1].valor - yo.ganancia, 0.51, `${quien}: lo que entró más el salto`);
          cerca(T.total.entro, entro, Math.abs(T.salto) + 0.51, `${quien}: lo que entró es el de la hoja (menos el salto de la historia)`);
          cerca(T.total.rend, yo.rend_plata, 1e-12, `${quien}: el porcentaje de la última fila es el de la frase`);
          const frase = modeloMes(e, R, per).frase;
          si(t.pie[3].t === (Math.abs(frase.ganancia) < 0.5 ? '0' : fmt.signo(frase.ganancia)) && t.pie[4].t === fmt.pctSigno(frase.rend, 1), `${quien}: el pie de la tabla es la frase: ${JSON.stringify(t.pie)}`);
          igual(t.columnas, ['Fecha', 'Valía', 'Entró o salió', 'Ganaste o perdiste', '% del tramo'], `${quien}: columnas`);
          // las filas se pegan: cada una arranca donde terminó la anterior
          T.filas.forEach((f, i) => { if (i) igual(f.desde, T.filas[i - 1].f, `${quien}: fila ${i}`); });
          igual(t.filas.map(f => !!f.estimado), T.filas.map(f => f.estimado), `${quien}: lo estimado va en gris`);
        }
      }
    }],
    ['Tramo por tramo: lo estimado (antes del primer registro diario) va marcado y lo registrado no; el caso real da el 6%, el aporte y el −3% que explican la oración', async () => {
      const { e } = mundo({ hoy: HOY }), R = periodosDe(e).todo, T = tramosDelPeriodo(e, R, historiaCartera(e), 'todo');
      si(T.filas.every(f => f.estimado), 'sin registros diarios todo es estimado');
      const { e: c } = mundoCasoReal(), Tc = tramosDelPeriodo(c, periodosDe(c).mes, historiaCartera(c), 'mes');
      si(Tc.filas.every(f => !f.estimado), 'con registros no hay nada estimado');
      igual(Tc.filas.map(f => [fmt.pctSigno(f.rend, 0), Math.round(f.entro)]), [[fmt.pctSigno(0.06, 0), 0], [fmt.pctSigno(0, 0), 7000], [fmt.pctSigno(-0.03, 0), 0]], 'tres tramos: sube 6%, entra el aporte, baja 3%');
      const { e: m } = mundoConRegistros({ '2026-11-10': 9300, '2026-11-20': 9000, [HOY]: 8613.11 }), Tm = tramosDelPeriodo(m, periodosDe(m).anio, historiaCartera(m), 'anio');
      si(Tm.filas.some(f => f.estimado) && Tm.filas.some(f => !f.estimado) || Tm.filas.at(-1).estimado, 'el mes con el primer registro mezcla estimado y registrado');
    }],
  ];
}

export function pruebasRonda7() {
  return [...etapa1(), ...etapa2()];
}
