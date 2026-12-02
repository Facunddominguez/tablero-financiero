// Pruebas públicas de la ronda 6 (sin datos privados): Informes → Mes, claro y corto. Corren junto con js/pruebas_publicas.js.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { snapshotDe } from './estado.js';
import { historiaCartera, benchmarks, resumenPeriodo, rendimientoPorBloque } from './finanzas.js';
import { resolverCuenta, cuentaCierra } from './cuenta.js';
import { hojaResultado, PERIODOS, modeloMes, avisoHistoria, origenResultado, seriesGrafico, modeloBloques } from './informe_mes.js';

const HOY = '2026-11-30';
// El mundo de ejemplo tal como lo ve la app: con registros diarios (la app guarda uno cada día que se abre). `valores`: { fecha: patrimonio }.
export function mundoConRegistros(valores = { '2026-11-27': 9103.56, [HOY]: null }) {
  const base = mundo({ hoy: HOY });
  const s = snapshotDe(base.e);
  const snapshots = Object.fromEntries(Object.entries(valores).map(([f, t]) => [f, { ...s, t: t ?? s.t }]));
  return mundo({ hoy: HOY, ajustar: x => { x.datos.snapshots = snapshots; } });
}
export const periodosDe = e => {
  const historia = historiaCartera(e), bench = benchmarks(e, historia.flujos);
  return Object.fromEntries(PERIODOS.map(([k]) => [k, resumenPeriodo(e, historia, bench, k)]));
};
const MUNDOS = { 'sin registros diarios (todo estimado)': () => mundo({ hoy: HOY }), 'con registros diarios': () => mundoConRegistros(), 'con pérdida': () => mundoConRegistros({ '2026-11-10': 9300, '2026-11-20': 9000, [HOY]: 8613.11 }) };

function etapa1() {
  return [
    ['Hoja del resultado: la cuenta en dólares y la del porcentaje dan el número que se toca, en cada período y con cada historia', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const yo = R.filas[0], hoja = hojaResultado(e, R), [usd, pct] = hoja.cuentas;
          cerca(resolverCuenta(usd), yo.ganancia, 0.5, `${nombre} · ${per}: la cuenta en USD`);
          cerca(usd.total.valor, yo.ganancia, 1e-9, `${nombre} · ${per}: el resultado es la ganancia`);
          si(cuentaCierra(usd), `${nombre} · ${per}: no cierra`);
          cerca(resolverCuenta(pct), yo.rend, 1e-9, `${nombre} · ${per}: la cuenta en %`);
          si(usd.total.etq === (yo.ganancia < 0 ? 'Perdiste' : 'Ganaste'), 'la palabra sigue al signo');
        }
      }
    }],
    ['Hoja del resultado: por año solo con 365 días o más; la inflación, solo si hay IPC del período', async () => {
      const { e } = mundo({ hoy: HOY });
      const R = periodosDe(e).todo;
      si(R.dias < 365 && !hojaResultado(e, R).lineas.some(([t]) => t === 'Por año'), 'con menos de un año no hay "por año"');
    }],
  ];
}

// Lo que da cada cuenta de la hoja que abre un número, contra el número tocado (tolerancia de redondeo de lo que se muestra).
const TOLERANCIA = { usd: 0.51, pct: 0.0006, pp: 0.0006, num: 0.51 };
export function revisarExplicables(modelo, que) {
  for (const x of modelo.explicables) {
    const hoja = modelo.hojas[x.hoja];
    si(hoja?.cuentas?.length, `${que} · ${x.id}: la hoja "${x.hoja}" no trae ninguna cuenta`);
    for (const c of hoja.cuentas) si(cuentaCierra(c, TOLERANCIA[c.total.unidad] ?? 0.5), `${que} · ${hoja.titulo}: la cuenta "${c.titulo || c.total.etq}" da ${resolverCuenta(c)} y muestra ${c.total.valor}`);
    const dan = c => [c.total.valor, ...(x.componente ? c.filas.map(f => f.valor) : [])];
    si(hoja.cuentas.some(c => dan(c).some(v => Math.abs(Math.abs(v) - Math.abs(x.valor)) <= TOLERANCIA[x.unidad])), `${que} · ${x.id}: ninguna cuenta de la hoja "${hoja.titulo}" da ${x.valor}`);
  }
}
// Todo texto que muestra el modelo, para buscar frases que no tienen que aparecer.
export const textos = o => JSON.stringify(o);

function etapa2() {
  return [
    ['Mes: con pérdida el texto dice "perdiste", sin signo menos en el monto, y no hay "−" delante de "ganancia" en ninguna parte', async () => {
      const { e } = MUNDOS['con pérdida']();
      for (const [per, R] of Object.entries(periodosDe(e))) {
        const m = modeloMes(e, R, per);
        si(m.frase.ganancia < 0 && m.frase.verbo === 'perdiste' && m.frase.usd === -m.frase.ganancia && m.frase.usd > 0, `${per}: ${JSON.stringify(m.frase)}`);
        si(!/−[^"]{0,14}ganancia/i.test(textos(m)), `${per}: un menos delante de "ganancia"`);
        si(textos(m.hojas.resultado).includes('Perdiste') && !textos(m.hojas.resultado).includes('Ganaste'), `${per}: la hoja dice otra cosa`);
      }
      const { e: ganando } = mundo({ hoy: HOY });
      const m = modeloMes(ganando, periodosDe(ganando).mes, 'mes');
      si(m.frase.verbo === 'ganaste' && m.frase.ganancia > 0, 'con ganancia dice "ganaste"');
    }],
    ['Mes: cada número subrayado abre una hoja con una cuenta cuyo resultado es ese número, en cada período y con cada historia', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const m = modeloMes(e, R, per);
          si(m.explicables.length >= 5, `${nombre} · ${per}: faltan números explicables`);
          revisarExplicables(m, `${nombre} · ${per}`);
        }
      }
    }],
    ['Mes: los números son los de siempre (resumen del período) y el patrimonio es el de Hoy', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer(), historia = historiaCartera(e), bench = benchmarks(e, historia.flujos);
        for (const per of ['mes', 'anio', 'todo']) {
          const R = resumenPeriodo(e, historia, bench, per), m = modeloMes(e, R, per), [yo, spy] = R.filas;
          igual([m.frase.rend, m.frase.ganancia, m.contraSpy.rend, m.aportado, m.patrimonio], [yo.rend, yo.ganancia, spy.rend, R.aportado, e.total_usd], `${nombre} · ${per}`);
          cerca(m.contraSpy.dif, yo.rend - spy.rend, 1e-12, 'la diferencia con SPY');
        }
      }
    }],
    ['Mes: la tasa de ahorro es solo del mes; el aviso de la historia sale solo si algo no cierra', async () => {
      const { e } = mundoConRegistros();
      const P = periodosDe(e);
      si(modeloMes(e, P.anio, 'anio').hojas.ahorro === null && modeloMes(e, P.todo, 'todo').tasaAhorro === null, 'en Año y Desde el inicio no hay tasa de ahorro');
      const { e: conMes } = mundo({ hoy: HOY, ajustar: x => { x.datos.meses = { '2026-11': { ingreso: 3000, gasto: 1800 } }; } });
      const m = modeloMes(conMes, periodosDe(conMes).mes, 'mes');
      cerca(m.tasaAhorro, 0.4, 1e-9, 'tasa de ahorro');
      revisarExplicables(m, 'con el mes cargado');
      si(m.explicables.some(x => x.id === 'ahorro'), 'la tasa de ahorro es explicable');
      const a = avisoHistoria(e, historiaCartera(e));
      si(a === null || /plata|aportes/.test(a.linea), 'si hay aviso, es una línea que lo dice');
    }],
  ];
}

function etapa3() {
  return [
    ['Mes: precio de tus papeles más dólar de los CEDEAR da el resultado del período, en cada período y con cada historia', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const o = origenResultado(R), yo = R.filas[0];
          si(o, `${nombre} · ${per}: con el ejemplo hay datos del canje`);
          cerca(o.precio + o.dolar, yo.rend, 1e-12, `${nombre} · ${per}: precio + dólar`);
          cerca(resolverCuenta(o.hoja.cuentas[0]), yo.rend, 1e-12, `${nombre} · ${per}: la cuenta de la hoja`);
          const m = modeloMes(e, R, per);
          si(m.hojas.origen === o.hoja || textos(m.hojas.origen) === textos(o.hoja), 'la hoja de la barra es la del modelo');
        }
      }
    }],
    ['Mes: la explicación del canje está una sola vez (en la hoja de la barra) y con los dos nombres', async () => {
      const { e } = mundoConRegistros();
      const m = modeloMes(e, periodosDe(e).mes, 'mes'), o = m.hojas.origen;
      si(/CCL/.test(o.nota) && /MEP/.test(o.nota) && o.cuentas[0].filas.map(f => f.etq).join() === 'Precio de tus papeles,Dólar de los CEDEAR', 'qué es, y los dos nombres');
      si(/^de [+−]?\d/.test(o.lineas[0][1]) && / a [+−]?\d/.test(o.lineas[0][1]), 'de cuánto a cuánto pasó: ' + o.lineas[0][1]);
      for (const k of ['resultado', 'comparacion', 'patrimonio', 'aportes']) si(!/contado con liqui/.test(textos(m.hojas[k])), `la explicación del canje no se repite en "${k}"`);
      si(!/Efecto canje|Activos/.test(textos(m)), 'los nombres viejos no aparecen');
    }],
  ];
}

function etapa4() {
  return [
    ['Gráfico: un solo gráfico con tu cartera y SPY a la vista y el núcleo ideal apagado, en USD y en %', async () => {
      const { e } = mundoConRegistros();
      for (const [per, R] of Object.entries(periodosDe(e))) {
        const S = seriesGrafico(R);
        igual(S.nombres, ['Tu cartera', 'SPY', 'Núcleo ideal 50/30/10/10'], per + ': nombres');
        igual(S.visibles, [true, true, false], per + ': el núcleo ideal arranca apagado');
        si(S.usd.length === 3 && S.pct.length === 3 && S.usd.every(x => x.length === S.puntos.length) && S.pct.every(x => x.length === S.puntos.length), per + ': mismas series en USD y en %');
        cerca(S.pct[0].at(-1), R.filas[0].rend * 100, 1e-9, per + ': el último punto en % es el rendimiento');
        cerca(S.usd[0].at(-1), R.puntos.at(-1).v, 1e-9, per + ': el último punto en USD es lo que vale');
      }
    }],
    ['Por bloque: una fila por bloque con ganaste o perdiste, la tasa anual y si le ganó a SPY; la hoja trae costó, vale, antigüedad y tasas', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer(), crudas = rendimientoPorBloque(e), filas = modeloBloques(crudas);
        igual(filas.map(f => f.nombre), crudas.map(f => f.nombre.replace(' (todo)', '')), nombre + ': los bloques');
        si(['Largo plazo', 'Núcleo', 'Satélites', 'YPF'].every(n => filas.some(f => f.nombre === n)), nombre + ': largo plazo, núcleo, satélites y YPF');
        filas.forEach((f, i) => {
          const c = crudas[i];
          cerca(f.ganancia, c.valor - c.costo, 1e-9, `${nombre} · ${f.nombre}: ganancia`);
          si(f.leGano === (c.reciente ? null : c.xirr >= c.xirr_spy), `${nombre} · ${f.nombre}: le ganó a SPY`);
          const [res, anual] = f.hoja.cuentas;
          si(res.total.etq === (f.ganancia < 0 ? 'Perdiste' : 'Ganaste') && cuentaCierra(res), `${nombre} · ${f.nombre}: la cuenta en USD`);
          si(res.filas.map(x => x.etq).join() === 'Vale hoy,Costó', 'vale y costó');
          if (!f.reciente) { cerca(resolverCuenta(anual), c.xirr, 1e-9, `${nombre} · ${f.nombre}: la cuenta de la tasa`); si(f.tasa === c.xirr, 'la tasa anual'); }
          si(f.hoja.lineas.some(([t]) => t === 'Antigüedad media') && (f.reciente || (f.hoja.lineas.some(([t]) => /núcleo/.test(t)) && f.hoja.lineas.some(([t]) => /SPY/.test(t)))), `${nombre} · ${f.nombre}: antigüedad y las dos comparaciones`);
          for (const x of f.explicables) si(Math.abs(f.hoja.cuentas[x.cuenta].total.valor - x.valor) <= TOLERANCIA[x.unidad], `${nombre} · ${f.nombre}: ${x.id} es el resultado de su cuenta`);
        });
      }
    }],
    ['Por bloque: un bloque con menos de tres meses no muestra tasa ni marca contra SPY', async () => {
      const f = modeloBloques([{ nombre: 'Núcleo', costo: 1000, valor: 990, ganancia: -10, meses: 1.5, reciente: true, xirr: 0.5, xirr_spy: 0.1, xirr_nucleo: 0.1, xirr_activos: 0.4 }])[0];
      si(f.tasa === null && f.leGano === null && f.hoja.cuentas.length === 1 && /todavía no dice nada/.test(textos(f.hoja)), JSON.stringify(f));
    }],
  ];
}

export function pruebasRonda6() {
  return [...etapa1(), ...etapa2(), ...etapa3(), ...etapa4()];
}
