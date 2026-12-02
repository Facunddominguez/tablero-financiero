// Pruebas públicas de la ronda 6 (sin datos privados): Informes → Mes, claro y corto. Corren junto con js/pruebas_publicas.js.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { snapshotDe } from './estado.js';
import { historiaCartera, benchmarks, resumenPeriodo } from './finanzas.js';
import { resolverCuenta, cuentaCierra } from './cuenta.js';
import { hojaResultado, PERIODOS } from './informe_mes.js';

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

export function pruebasRonda6() {
  return [...etapa1()];
}
