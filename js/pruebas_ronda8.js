// Pruebas públicas de la ronda 8 (sin datos privados): Mes mide el período elegido y suma exacto; Radar de "Esta semana" a "Ideas".
// Corren junto con js/pruebas_publicas.js. Cada etapa agrega las suyas.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { periodosDe } from './pruebas_ronda6.js';
import { MUNDOS } from './pruebas_ronda7.js';
import { historiaCartera } from './finanzas.js';
import { resolverCuenta, cuentaCierra } from './cuenta.js';
import { fmt } from './util.js';
import { puenteDelPeriodo, periodoDeshabilitado, arrancaEnCero, modeloMes as modeloMesCon, flujosDelPeriodo } from './informe_mes.js';

export const HOY = '2026-11-30';
const modeloMes = (e, R, per) => modeloMesCon(e, R, per, historiaCartera(e));

// ---------- Etapa 1 · Mes: el puente y los períodos ----------
function etapa1() {
  return [
    ['Puente: tenías + pusiste + sin cargar + resultado = tenés, en los tres períodos y con cada historia', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer(), H = historiaCartera(e);
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const P = puenteDelPeriodo(e, R, H, per), quien = `${nombre} · ${per}`;
          cerca(P.inicio + P.puso + P.ajuste + P.resultado, P.fin, 1e-9, `${quien}: suma exacto`);
          si(cuentaCierra(P.cuenta, 1e-9), `${quien}: la cuenta del puente cierra`);
          cerca(P.resultado, R.filas[0].ganancia, 1e-9, `${quien}: el resultado es el de la frase`);
          cerca(P.fin, R.puntos.at(-1).v, 1e-9, `${quien}: tenés es el último punto`);
          // "pusiste" es lo que descontó el encadenado: contra los aportes de la lista, con la diferencia de lo estimado en su renglón
          const hojaPuso = P.pasos.find(p => p.id === 'puso').hoja.cuentas[0];
          si(cuentaCierra(hojaPuso, 1e-6), `${quien}: la hoja de lo que pusiste suma lo que muestra`);
          igual(P.pasos.map(p => p.id), P.ajuste ? ['inicio', 'puso', 'ajuste', 'resultado', 'fin'] : ['inicio', 'puso', 'resultado', 'fin'], `${quien}: los pasos`);
          si(P.pasos.every(p => p.hoja), `${quien}: cada paso trae su hoja`);
          const M = modeloMes(e, R, per);
          si(M.puente.texto.startsWith('Tenías'), 'el puente se lee de corrido: ' + M.puente.texto);
        }
      }
    }],
    ['Puente: Desde el inicio arranca en USD 0 y cuenta toda la plata como "pusiste"; Año arranca en lo del 1/1 o en 0 si los datos empiezan después', async () => {
      const { e } = MUNDOS['con registros diarios'](), H = historiaCartera(e), P = periodosDe(e);
      const todo = puenteDelPeriodo(e, P.todo, H, 'todo');
      igual(todo.inicio, 0, 'Desde el inicio: tenías USD 0');
      const entradas = H.entradas.filter(x => x.f > P.todo.f0 && x.f <= P.todo.puntos.at(-1).f).reduce((a, x) => a + x.usd, 0);
      cerca(todo.puso, P.todo.puntos[0].v + entradas, 0.51, 'Desde el inicio: pusiste el primer punto más lo que entró después');
      // los datos del ejemplo empiezan el 2/3/2026: Año arranca en cero y mide lo mismo que Desde el inicio
      const anio = puenteDelPeriodo(e, P.anio, H, 'anio');
      si(arrancaEnCero(e, P.anio, 'anio'), 'Año arranca en cero si los datos empiezan después del 1/1');
      igual([anio.inicio, anio.puso, anio.resultado, anio.fin], [todo.inicio, todo.puso, todo.resultado, todo.fin], 'Año y Desde el inicio dan lo mismo cuando cubren lo mismo');
      // el mes arranca con lo que valía el último punto anterior
      const mes = puenteDelPeriodo(e, P.mes, H, 'mes');
      cerca(mes.inicio, P.mes.puntos[0].v, 1e-9, 'el mes arranca en lo que valía');
      si(!arrancaEnCero(e, P.mes, 'mes'), 'el mes del ejemplo tiene un punto anterior');
    }],
    ['Puente: con datos de más de un año, Año arranca en lo que había el 1/1 y sigue habilitado; si no, Año queda deshabilitado con su motivo', async () => {
      const { e } = MUNDOS['con registros diarios'](), H = historiaCartera(e);
      const motivo = periodoDeshabilitado(e, H);
      si(motivo?.anio && /02\/03\/2026/.test(motivo.anio) && /miden lo mismo/.test(motivo.anio), 'con datos que empiezan en marzo, Año se deshabilita y dice por qué: ' + JSON.stringify(motivo));
      // los mismos datos, pero mirados desde 2027: el año empieza adentro de los datos
      const e2 = { ...e, hoy: '2027-03-15' };
      const pts = historiaCartera(e).puntos;
      const fake = { ...H, puntos: [{ f: '2026-12-31', v: 9000 }, ...pts.filter(p => p.f > '2026-12-31'), { f: '2027-03-15', v: 9100 }] };
      si(periodoDeshabilitado(e2, fake) === null, 'con un punto anterior al 1/1, Año sigue habilitado');
    }],
    ['Puente: con ajuste de la historia aparece como un paso más, con su hoja que dice qué hacer, y la cuenta cierra', async () => {
      const { e } = MUNDOS['con pérdida'](), H = historiaCartera(e), P = periodosDe(e);
      for (const per of ['mes', 'anio', 'todo']) {
        const puente = puenteDelPeriodo(e, P[per], H, per);
        si(Math.abs(puente.ajuste) > 1, `${per}: el mundo de prueba cruza el primer registro diario`);
        const paso = puente.pasos.find(p => p.id === 'ajuste');
        si(paso, `${per}: el ajuste es un paso`);
        si(/^(sin cargar|desapareció)$/.test(paso.etq) && /^[+−]USD\s\d/.test(paso.texto), `${per}: "${paso.etq} ${paso.texto}"`);
        const hoja = paso.hoja;
        si(/cargá|revisá/.test(hoja.parrafos.join(' ')), `${per}: la hoja dice qué hacer`);
        si(hoja.acciones.some(a => a.id === 'aporte_viejo'), `${per}: ofrece cargar el aporte viejo`);
        si(/Plata que (apareció sin cargar|desapareció)/.test(hoja.titulo), `${per}: ${hoja.titulo}`);
        for (const c of hoja.cuentas) si(cuentaCierra(c, 1e-6), `${per}: la cuenta de la hoja cierra`);
        cerca(paso.valor, puente.ajuste, 1e-9, `${per}: el paso es el ajuste`);
      }
    }],
  ];
}

export function pruebasRonda8() {
  return [...etapa1()];
}
