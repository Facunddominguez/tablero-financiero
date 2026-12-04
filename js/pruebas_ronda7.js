// Pruebas públicas de la ronda 7 (sin datos privados): que los números de Informes → Mes cierren. Corren junto con js/pruebas_publicas.js.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { mundoConRegistros, periodosDe, revisarExplicables, textos } from './pruebas_ronda6.js';
import { aplicarEventos, valuar, snapshotDe } from './estado.js';
import { historiaCartera, benchmarks, resumenPeriodo, saltosDeHistoria, explicadoPorPrecios, simularBenchmark, rendimiento, brechaAportes, rendimientoPorBloque } from './finanzas.js';
import { resolverCuenta, cuentaCierra } from './cuenta.js';
import { fmt } from './util.js';
import { modeloMes as modeloMesCon, arrancaEnCero, hojaResultado, origenResultado, hojaComposicion, tramosDelPeriodo, explicacionSignos, avisosDeSalto } from './informe_mes.js';

const HOY = '2026-11-30';
export const modeloMes = (e, R, per) => modeloMesCon(e, R, per, historiaCartera(e));

// ---------- El caso real: ganancia en porcentaje con poca plata, pérdida con más plata después de un aporte ----------
// El MEP y el contado con liqui de cada día, como los guarda el registro diario (los del histórico; hoy, los de la cotización).
const dolarDe = (x, hoy) => f => { const h = x.ext.historico, i = h.fechas.findLastIndex(d => d <= f); return f >= hoy || i < 0 ? [x.ext.mercado.fx.mep, x.ext.mercado.fx.ccl] : [h.series.MEP[i], h.series.CCL[i]]; };
// Mide en dólares y en porcentaje lo mismo de dos maneras que no coinciden en signo: el mes empieza con poca plata (sube 6%), entra un aporte
// grande y después baja 3% con mucha más plata. El rendimiento por tiempo da positivo (1,06 × 0,97 > 1) y los dólares dan negativo.
// Cambia en el mundo `x` los aportes y los registros diarios (el último vale lo que valen hoy las tenencias de ejemplo, así sirve también en el navegador).
export function casoReal(x, { hoy = HOY, aporte = 7000, sube = 0.06, baja = 0.03 } = {}) {
  const hoyUsd = valuar(aplicarEventos(x.datos), x.ext, hoy).total_usd;
  const r = v => Math.round(v * 100) / 100;
  const tras = hoyUsd / (1 - baja), poca = tras - aporte, inicio = poca / (1 + sube);
  const dolar = dolarDe(x, hoy);
  const registro = (t, f) => { const [mep, ccl] = dolar(f); return { t: r(t), lp: r(t * 0.92), n: r(t * 0.55), x: r(t * 0.65), mep, ccl }; };
  // la app guarda un registro el día del resumen base si falta: que sea el primero, para que no agregue otro en el medio
  x.datos.meta = { ...x.datos.meta, fecha_snapshot: '2026-03-02' };
  x.datos.cashflows_externos_usd = [{ fecha: '2026-03-02', usd: r(inicio) }, { fecha: '2026-11-10', usd: aporte }];
  x.datos.snapshots = Object.fromEntries([['2026-03-02', inicio], ['2026-10-30', inicio], ['2026-11-09', poca], ['2026-11-10', tras], [hoy, hoyUsd]].map(([f, t]) => [f, registro(t, f)]));
  // Los registros del caso real son inventados y no siguen los precios del ejemplo: el detector de saltos los marcaría. No es un retiro: se dan por revisados ("Fue otra cosa").
  x.datos.saltos_descartados = saltosDeHistoria(valuar(aplicarEventos(x.datos), x.ext, hoy)).map(s => s.f);
  return x;
}

// ---------- Un salto que los precios no explican, sobre los datos de ejemplo ----------
// Registros diarios que siguen los precios del ejemplo (cada uno vale lo que valía el anterior más lo que explican los precios) salvo dos tramos: uno
// baja USD 480 (el 12/11) y otro sube USD 350 (el 24/11) sin que haya ningún retiro ni aporte cargado (`saltos`: lo no explicado en cada tramo, uno por fecha). Los usa tools/capturas_ronda7.mjs (CASO_SALTO=1) y las pruebas.
export function casoSalto(x, { hoy = HOY, fechas = ['2026-11-02', '2026-11-09', '2026-11-12', '2026-11-19', '2026-11-24', hoy], saltos = [0, 0, -480, 0, 350, 0] } = {}) {
  const r = v => Math.round(v * 100) / 100, dolar = dolarDe(x, hoy);
  // primero los dólares de cada día (el canje cuenta en lo que explican los precios), después los valores
  x.datos.snapshots = Object.fromEntries(fechas.map(f => { const [mep, ccl] = dolar(f); return [f, { t: 0, lp: 0, n: 0, x: 0, mep, ccl }]; }));
  const e = valuar(aplicarEventos(x.datos), x.ext, hoy), explicado = explicadoPorPrecios(e), s = snapshotDe(e);
  // de hoy hacia atrás: lo que valía el registro anterior es lo de después menos lo que explican los precios menos el salto de ese tramo
  const valores = { [fechas.at(-1)]: e.total_usd };
  for (let i = fechas.length - 1; i > 0; i--) valores[fechas[i - 1]] = valores[fechas[i]] - explicado(fechas[i - 1], fechas[i]) - saltos[i];
  x.datos.snapshots = Object.fromEntries(fechas.map(f => [f, { ...s, t: r(valores[f]), lp: r(valores[f] * 0.9), n: r(valores[f] * 0.55), mep: x.datos.snapshots[f].mep, ccl: x.datos.snapshots[f].ccl }]));
  return x;
}
export const mundoCasoSalto = (opciones = {}, eventos = []) => mundo({ hoy: HOY, eventos, ajustar: x => casoSalto(x, { hoy: HOY, ...opciones }) });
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
    ['Caso real: el mes ganó 6% con poca plata y perdió 3% con más: la frase dice "perdiste" con el porcentaje sobre tu plata negativo y la hoja explica la diferencia', async () => {
      const { e } = mundoCasoReal(), R = periodosDe(e).mes, m = modeloMes(e, R, 'mes'), yo = R.filas[0];
      si(yo.rend > 0 && yo.ganancia < 0, `el caso real tiene que tener signos distintos: encadenado ${yo.rend}, dólares ${yo.ganancia}`);
      si(m.frase.verbo === 'perdiste' && m.frase.ganancia < 0 && m.frase.rend < 0, JSON.stringify(m.frase));
      si(m.frase.rendEncadenado > 0 && m.frase.rendEncadenado === yo.rend, 'el encadenado sigue siendo positivo y es el de siempre: va en la hoja de la comparación');
      // y la hoja explica la diferencia: en porcentaje ganaste, en dólares perdiste
      si(/en porcentaje ganaste, en dólares perdiste\.$/.test(m.hojas.resultado.oracion), String(m.hojas.resultado.oracion));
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
        const { e } = hacer(), H = historiaCartera(e);
        for (const per of ['mes', 'anio', 'todo']) {
          const R = resumenPeriodo(e, H, per), B = R.bench, m = modeloMes(e, R, per), [yo, spy] = R.filas, fin = R.puntos.at(-1).f, f0 = R.puntos[0].f;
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
      const { e } = mundoCasoReal(), R = periodosDe(e).mes, m = modeloMes(e, R, 'mes'), hoja = m.hojas.comparacion.detalle.hoja; // ronda 8: va en "Ver en porcentaje"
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
      const { e: est } = mundo({ hoy: HOY }), Rest = periodosDe(est).mes, [uest] = textoDe(est, Rest, 'mes').cuentas;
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
          const [usd] = hoja.cuentas, entro = usd.filas.find(f => /^Plata que (entró|pusiste)$/.test(f.etq)).valor, cero = arrancaEnCero(e, R, per), v0 = cero ? R.puntos[0].v : usd.filas[1].valor;
          cerca(T.total.entro + T.salto, usd.filas[0].valor - v0 - yo.ganancia, 0.51, `${quien}: lo que entró más el salto`);
          cerca(T.total.entro + (cero ? v0 : 0), entro, Math.abs(T.salto) + 0.51, `${quien}: lo que entró es el de la hoja (menos el salto de la historia)`);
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

// ---------- Retiros y saltos que los precios no explican ----------
const retiro = (usd, fecha, resto = {}) => ({ id: 900 + Math.round(usd), ts: `${fecha}T15:00:00.000Z`, tipo: 'retiro', fecha, usd, de: 'caja', descontar: false, ...resto });
// Un mundo con los precios quietos (nada se mueve: ni los ETF, ni el MEP ni el contado con liqui) y registros diarios que se eligen: { fecha: patrimonio }.
export function mundoQuieto(valores, { eventos = [], ajustar } = {}) {
  const base = mundo({ hoy: HOY }), s = snapshotDe(base.e);
  return mundo({ hoy: HOY, eventos, ajustar: x => {
    const h = x.ext.historico;
    for (const [t, serie] of Object.entries(h.series)) h.series[t] = serie.map(() => serie.at(-1));
    h.series.MEP = h.series.MEP.map(() => 1000); h.series.CCL = h.series.CCL.map(() => 1050);
    // el primer registro es el de la primera compra (así no hay historia estimada) y la plata puesta, la de ese día: lo único que se mueve es lo de `valores`
    // y sin lo que no tiene serie de precios (las ON y los fondos suman interés de a poco, y acá todo está quieto)
    x.datos.posiciones = x.datos.posiciones.filter(p => p.tipo === 'cedear' || p.tipo === 'accion_ar');
    x.datos.lotes_costo = x.datos.lotes_costo.filter(l => x.datos.posiciones.some(p => p.ticker === l.ticker));
    const primero = Object.values(valores)[0];
    x.datos.cashflows_externos_usd = [{ fecha: '2026-03-02', usd: primero }];
    x.datos.snapshots = Object.fromEntries(Object.entries({ '2026-03-02': primero, ...valores }).map(([f, t]) => [f, { ...s, t, lp: t * 0.9, n: t * 0.55 }]));
    ajustar?.(x);
  } });
}
// Un mundo de un solo papel (SPY) para saber a mano cuánto explican los precios: los precios de la serie bajan `baja` entre el 10/11 y el 11/11.
export function mundoDeSPY({ baja = 0.03, cantidad = 1500, valores, eventos = [] } = {}) {
  return mundo({ hoy: HOY, eventos, ajustar: x => {
    const spy = x.datos.posiciones.find(p => p.ticker === 'SPY');
    x.datos.posiciones = [{ ...spy, cantidad }];
    x.datos.lotes_costo = [{ ticker: 'SPY', cantidad, fecha_compra: '2026-03-02', precio_compra: 10000, moneda: 'ARS', gastos: 0, mep_dia: 900 }];
    x.datos.caja = { ARS: 0, USD_MEP: 0, USD_cable: 0 };
    x.datos.cashflows_externos_usd = [{ fecha: '2026-03-02', usd: 15000 }];
    const h = x.ext.historico, i = h.fechas.findIndex(f => f > '2026-11-10');
    h.series.SPY = h.fechas.map((_, j) => j < i ? 600 : 600 * (1 - baja));
    h.series.MEP = h.series.MEP.map(() => 1000); h.series.CCL = h.series.CCL.map(() => 1050);
    const v = valuar(aplicarEventos(x.datos), x.ext, HOY).total_usd, s = snapshotDe(valuar(aplicarEventos(x.datos), x.ext, HOY));
    x.datos.snapshots = Object.fromEntries(Object.entries(valores ? valores(v) : { '2026-11-10': v / (1 - baja), '2026-11-20': v, [HOY]: v }).map(([f, t]) => [f, { ...s, t }]));
  } });
}

function etapa3() {
  return [
    ['Retiro: es un flujo negativo; con precios quietos, un retiro de USD 500 cargado da ganancia 0, y sin cargar el detector lo marca', async () => {
      const valores = { '2026-11-10': 9000, '2026-11-20': 8500, [HOY]: 8500 };
      // sin cargar: se ve como una pérdida de 500 y el detector la marca
      const { e: sin } = mundoQuieto(valores), Rs = periodosDe(sin).mes;
      cerca(Rs.filas[0].ganancia, -500, 1e-6, 'sin cargar, la baja cuenta como pérdida');
      const marcados = saltosDeHistoria(sin);
      si(marcados.length === 1 && marcados[0].f === '2026-11-20' && marcados[0].desde === '2026-11-10' && Math.abs(marcados[0].usd + 500) < 40, JSON.stringify(marcados));
      // cargado: ganancia cero, sin aviso
      const { e } = mundoQuieto(valores, { eventos: [retiro(500, '2026-11-20')] }), R = periodosDe(e).mes;
      cerca(R.filas[0].ganancia, 0, 1e-6, 'con el retiro cargado no hay ganancia ni pérdida');
      cerca(R.filas[0].rend_plata, 0, 1e-9, 'ni porcentaje');
      igual(saltosDeHistoria(e), [], 'cargado el retiro, el detector no marca nada');
      igual(e.datos.cashflows_externos_usd.filter(a => a.retiro).map(a => [a.fecha, a.usd, a.de]), [['2026-11-20', -500, 'caja']], 'es un flujo negativo con su fecha y de dónde salió');
      const m = modeloMes(e, R, 'mes');
      si(m.frase.verbo === 'ganaste' && m.frase.usd === 0 && fmt.esCero(m.frase.rend), JSON.stringify(m.frase));
    }],
    ['Retiro: cuenta igual que un aporte en todo (historia, ganancia, porcentaje, XIRR y aportes) y ninguna cuenta supone flujos positivos', async () => {
      const valores = { '2026-11-10': 9000, '2026-11-20': 8500, [HOY]: 8500 };
      const { e: sin } = mundoQuieto(valores), { e } = mundoQuieto(valores, { eventos: [retiro(500, '2026-11-20')] });
      const H = historiaCartera(e), Hs = historiaCartera(sin);
      igual(H.flujos.filter(f => f.usd < 0), [{ fecha: '2026-11-20', usd: -500 }], 'la historia (y SPY) ve el flujo negativo');
      cerca(H.ganancia.at(-1) - Hs.ganancia.at(-1), 500, 1e-6, 'la ganancia de la historia sube lo que salió');
      igual(H.entradas.filter(x => x.usd < 0).map(x => [x.f, x.usd]), [['2026-11-20', -500]], 'la plata que el encadenado descuenta incluye la salida');
      // XIRR: la salida entra con el signo de un cobro, no de un aporte
      cerca(rendimiento(sin).aportado - rendimiento(e).aportado, -(-500), 1e-9, 'lo aportado neto baja lo que salió');
      si(rendimiento(e).cartera.xirr !== rendimiento(sin).cartera.xirr, 'el XIRR cambia con el retiro');
      cerca(brechaAportes(sin).aportado - brechaAportes(e).aportado, 500, 1e-9, 'la brecha de aportes también resta lo retirado');
      // plata promedio: la salida resta por los días que ya no estuvo
      const R = periodosDe(e).mes.filas[0];
      si(R.plata < 9000 && R.plata > 8500, `plata promedio entre lo que había antes y después: ${R.plata}`);
      // y no cambia el rendimiento de nadie más: los bloques salen de los lotes, no de los aportes
      igual(rendimientoPorBloqueNombres(e), rendimientoPorBloqueNombres(sin), 'los bloques no cambian');
      // un retiro no es el aporte del mes
      si(e.datos.cashflows_externos_usd.filter(a => a.usd > 0).every(a => !a.retiro), 'los aportes siguen siendo positivos');
    }],
    ['Detector: una baja del 3% que los precios sí explican no se marca; sin que los precios la expliquen, sí', async () => {
      const { e } = mundoDeSPY({ baja: 0.03 }), regs = e.datos.snapshots;
      const A = regs['2026-11-10'].t, B = regs['2026-11-20'].t;
      cerca(B / A, 0.97, 1e-9, 'el mundo baja 3%');
      si(A - B > 100 && (A - B) > 0.02 * A, 'es una baja que pasaría el umbral si no estuviera explicada');
      igual(saltosDeHistoria(e), [], 'los precios explican la baja');
      // la misma baja con precios quietos no se explica: se marca
      const { e: quieto } = mundoDeSPY({ baja: 0, valores: v => ({ '2026-11-10': v * 1.03, '2026-11-20': v, [HOY]: v }) });
      const s = saltosDeHistoria(quieto);
      si(s.length === 1 && s[0].usd < 0 && Math.abs(s[0].usd / s[0].valorAntes + 0.0291) < 0.002, JSON.stringify(s));
      // por debajo de los umbrales no se marca: menos de USD 100, o menos del 2% del valor
      const { e: chico } = mundoDeSPY({ baja: 0, valores: v => ({ '2026-11-10': v + 60, '2026-11-20': v, [HOY]: v }) });
      igual(saltosDeHistoria(chico), [], 'USD 60 no es un salto');
      const { e: poco } = mundoDeSPY({ baja: 0, valores: v => ({ '2026-11-10': v * 1.01, '2026-11-20': v, [HOY]: v }) });
      igual(saltosDeHistoria(poco), [], 'el 1% no es un salto, aunque pase de USD 100');
      // sin registros diarios o sin histórico no hay nada que comparar
      igual(saltosDeHistoria(mundo({ hoy: HOY }).e), [], 'sin registros diarios');
    }],
    ['Detector: un aporte ya cargado explica una suba; una suba sin aporte pregunta si falta cargarlo; los dividendos cobrados cuentan', async () => {
      const valores = { '2026-11-10': 9000, '2026-11-20': 9700, [HOY]: 9700 };
      const { e } = mundoQuieto(valores), [salto] = saltosDeHistoria(e);
      si(salto && salto.usd > 600 && salto.usd < 740, JSON.stringify(salto));
      const [aviso] = avisosDeSalto(e, periodosDe(e).mes, saltosDeHistoria(e));
      si(/^Entre el 10\/11 y el 20\/11, tu cartera quedó USD\s[\d.]+ por encima de lo que explican los precios\.$/.test(aviso.texto) && aviso.pregunta === '¿Falta cargar un aporte?' && aviso.cargar === 'aporte_historico', JSON.stringify(aviso));
      // con el aporte cargado (en esa fecha) ya no hay salto
      const { e: con } = mundoQuieto(valores, { eventos: [{ id: 901, ts: '2026-11-20T15:00:00.000Z', tipo: 'aporte_historico', fecha: '2026-11-20', usd: 700 }] });
      igual(saltosDeHistoria(con), [], 'el aporte cargado lo explica');
      // un dividendo cobrado entre los dos registros también lo explica
      const { e: cobro } = mundoQuieto(valores, { eventos: [{ id: 902, ts: '2026-11-20T15:00:00.000Z', tipo: 'cobro', fecha: '2026-11-20', ticker: 'SPY', clase: 'dividendo', usd: 700 }] });
      igual(saltosDeHistoria(cobro), [], 'el dividendo cobrado lo explica');
    }],
    ['Mes: una línea por salto, como mucho dos y los de más plata primero; "Fue otra cosa" lo guarda como evento y no vuelve a avisar', async () => {
      const valores = { '2026-11-05': 9000, '2026-11-10': 8700, '2026-11-15': 8000, '2026-11-20': 8350, '2026-11-25': 7000, [HOY]: 7000 };
      const { e } = mundoQuieto(valores), saltos = saltosDeHistoria(e), R = periodosDe(e).mes;
      si(saltos.length >= 3, `hay más de dos saltos: ${saltos.length}`);
      const avisos = avisosDeSalto(e, R, saltos);
      igual(avisos.length, 2, 'como mucho dos');
      si(Math.abs(avisos[0].usd) >= Math.abs(avisos[1].usd) && avisos[0].baja && /^Entre el \d\d\/11 y el \d\d\/11, tu cartera quedó USD\s[\d.]+ por debajo de lo que explican los precios\.$/.test(avisos[0].texto), JSON.stringify(avisos[0]));
      igual(avisos.map(a => [a.pregunta, a.accion]), [['¿Sacaste plata?', 'Cargar retiro'], ['¿Sacaste plata?', 'Cargar retiro']], 'una baja pregunta por un retiro');
      // "Fue otra cosa": se guarda como evento y ese salto no vuelve a avisarse
      const { e: visto } = mundoQuieto(valores, { eventos: [{ id: 903, ts: '2026-11-30T15:00:00.000Z', tipo: 'salto_descartado', fecha: HOY, hasta: avisos[0].fecha }] });
      igual(visto.datos.saltos_descartados, [avisos[0].fecha], 'queda guardado en los datos');
      const otros = avisosDeSalto(visto, periodosDe(visto).mes, saltosDeHistoria(visto));
      si(!otros.some(a => a.fecha === avisos[0].fecha) && otros.length === 2, 'no vuelve: aparece el siguiente');
      // fuera del período no se avisa: en el mes de hoy solo los de este mes
      igual(avisosDeSalto(e, { ...R, f0: '2026-11-26' }, saltos), [], 'solo los saltos del período');
      // el modelo de Mes los trae
      igual(modeloMesCon(e, R, 'mes', historiaCartera(e), saltos).saltos.length, 2, 'el modelo trae los avisos');
    }],
    ['Ejemplo: el caso real no deja avisos (no es un retiro) y el caso con saltos marca una baja y una suba, que cargar el retiro hace desaparecer', async () => {
      const { e: real } = mundoCasoReal();
      si(saltosDeHistoria(real).length === 0 || real.datos.saltos_descartados.length > 0, 'el caso real da por revisado lo que sus registros inventados no explican');
      igual(avisosDeSalto(real, periodosDe(real).mes, saltosDeHistoria(real)), [], 'sin avisos en el caso real');
      const { e } = mundoCasoSalto(), saltos = saltosDeHistoria(e), avisos = avisosDeSalto(e, periodosDe(e).mes, saltos);
      igual(saltos.map(s => [s.f, Math.round(s.usd)]), [['2026-11-12', -480], ['2026-11-24', 350]], 'solo los dos saltos que se pusieron a propósito: lo demás lo explican los precios');
      igual(avisos.map(a => [a.fecha, a.baja, a.pregunta, a.accion]), [['2026-11-12', true, '¿Sacaste plata?', 'Cargar retiro'], ['2026-11-24', false, '¿Falta cargar un aporte?', 'Cargar aporte']], 'una baja pregunta por un retiro y una suba, por un aporte');
      // cargado el retiro de la baja (ya reflejado en los saldos), ese aviso desaparece y queda el otro
      const { e: con } = mundoCasoSalto({}, [retiro(480, '2026-11-12')]);
      igual(saltosDeHistoria(con).map(s => s.f), ['2026-11-24'], 'cargar el retiro lo explica');
      igual(periodosDe(con).mes.filas[0].ganancia - periodosDe(e).mes.filas[0].ganancia, 480, 'y esos 480 dejan de ser una pérdida');
    }],
    ['Saqué plata: de la caja resta de la caja; de la reserva resta de los fondos de la reserva; si ya bajó en tus saldos solo explica la baja', async () => {
      const { e: base } = mundo({ hoy: HOY });
      // de la caja
      const { e: deCaja } = mundo({ hoy: HOY, eventos: [retiro(200, '2026-11-25', { descontar: true, de: 'caja', mep: 1000 })] });
      cerca(base.total_usd - deCaja.total_usd, 200, 0.01, 'la caja baja lo retirado');
      si(deCaja.datos.caja.USD_MEP === 0 && deCaja.datos.caja.ARS < base.datos.caja.ARS, 'primero los dólares de la caja y el resto, en pesos');
      // de la reserva
      const { e: deReserva } = mundo({ hoy: HOY, eventos: [retiro(300, '2026-11-25', { descontar: true, de: 'reserva', mep: 1000 })] });
      cerca(base.total_usd - deReserva.total_usd, 300, 8, 'la reserva baja lo retirado (los fondos, al precio del último resumen)');
      cerca(deReserva.emergencia_usd, base.emergencia_usd - 300, 8, 'y es de la reserva');
      igual(deReserva.datos.caja, base.datos.caja, 'sin tocar la caja');
      // ya reflejado: no toca nada
      const { e: reflejado } = mundo({ hoy: HOY, eventos: [retiro(300, '2026-11-25', { descontar: false })] });
      cerca(reflejado.total_usd, base.total_usd, 1e-9, 'si ya bajó, el retiro solo explica la baja');
      cerca(reflejado.datos.cashflows_externos_usd.at(-1).usd, -300, 0, 'pero igual es un flujo negativo');
    }],
    ['SPY con tus mismos aportes: un retiro lo vende ese día, y SPY y el núcleo usan los mismos flujos que tu cartera', async () => {
      // SPY al doble de precio entre marzo y noviembre: el retiro del 20/11 vende 500 dólares de SPY a su precio de ese día
      const hist = { fechas: ['2026-03-02', '2026-11-19', '2026-11-20', '2026-11-23'], series: { SPY: [100, 200, 200, 220] } };
      const aportes = [{ fecha: '2026-03-02', usd: 7000 }, { fecha: '2026-11-20', usd: -500 }];
      const spy = simularBenchmark(aportes, hist, { SPY: 1 });
      cerca(spy('2026-11-19'), 7000 * 2, 1e-6, 'antes del retiro: 70 unidades a 200');
      cerca(spy('2026-11-20'), 7000 * 2 - 500, 1e-6, 'el 20/11 vende USD 500: el valor baja lo que se retiró');
      cerca(spy('2026-11-23'), (70 - 500 / 200) * 220, 1e-6, 'después, 2,5 unidades menos');
      igual(spy.flujos.map(f => [f.fecha, f.usd]), [['2026-03-02', 7000], ['2026-11-20', -500]], 'los flujos de SPY son los tuyos, con el signo');
      // con el mundo de ejemplo: lo que ganó SPY en el período descuenta la salida
      const { e } = mundoQuieto({ '2026-11-10': 9000, '2026-11-20': 8500, [HOY]: 8500 }, { eventos: [retiro(500, '2026-11-20')] });
      const H = historiaCartera(e), R = resumenPeriodo(e, H, 'mes'), B = R.bench;
      const f0 = R.puntos[0].f, fin = R.puntos.at(-1).f, entro = H.flujos.filter(a => a.fecha > f0 && a.fecha <= fin).reduce((a, x) => a + x.usd, 0);
      cerca(entro, -500, 1e-9, 'lo que entró en el período incluye la salida');
      cerca(R.filas[1].ganancia, B[0].valorEn(fin) - B[0].valorEn(f0) + 500, 1e-6, 'SPY: lo que valdría menos lo que valía menos la plata que entró (negativa)');
      igual(B.map(b => b.valorEn.flujos.filter(f => f.usd < 0).length), [1, 1], 'SPY y el núcleo venden ese día');
      // con precios quietos, SPY con tus mismos aportes y retiro también da ganancia 0
      cerca(R.filas[1].ganancia, 0, 1e-6, 'con precios quietos SPY tampoco gana ni pierde');
    }],
  ];
}
const rendimientoPorBloqueNombres = e => JSON.stringify(rendimientoPorBloque(e).map(f => [f.nombre, f.costo, f.valor]));

export function pruebasRonda7() {
  return [...etapa1(), ...etapa2(), ...etapa3()];
}
