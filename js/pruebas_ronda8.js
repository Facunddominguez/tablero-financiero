// Pruebas públicas de la ronda 8 (sin datos privados): Mes mide el período elegido y suma exacto; Radar de "Esta semana" a "Ideas".
// Corren junto con js/pruebas_publicas.js. Cada etapa agrega las suyas.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { periodosDe, textos } from './pruebas_ronda6.js';
import { MUNDOS } from './pruebas_ronda7.js';
import { historiaCartera, rendimientoPorBloque, rendimientoPorActivo } from './finanzas.js';
import { resolverCuenta, cuentaCierra } from './cuenta.js';
import { fmt } from './util.js';
import { puenteDelPeriodo, periodoDeshabilitado, arrancaEnCero, modeloMes as modeloMesCon, flujosDelPeriodo, modeloBloques } from './informe_mes.js';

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

// ---------- Etapa 2 · Mes: por bloque en el mismo período; "desde cada compra" se va a Cartera ----------
function etapa2() {
  return [
    ['Por bloque: núcleo + satélites + YPF + "reserva, caja y otros" suman exacto el resultado, en los tres períodos y con cada historia', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const m = modeloMes(e, R, per), B = m.porBloque, quien = `${nombre} · ${per}`;
          si(B, `${quien}: hay bloques`);
          igual(B.filas.map(b => b.nombre), ['Núcleo', 'Satélites', 'YPF', 'Reserva, caja y otros'], `${quien}: los renglones`);
          cerca(B.filas.reduce((a, b) => a + b.ganancia, 0), R.filas[0].ganancia, 1e-9, `${quien}: suman el resultado`);
          cerca(resolverCuenta(m.hojas.bloques.cuentas[0]), R.filas[0].ganancia, 1e-9, `${quien}: la cuenta del total`);
          for (const b of B.filas) {
            for (const c of b.hoja.cuentas) si(cuentaCierra(c, 1e-6), `${quien} · ${b.nombre}: la cuenta cierra (${c.titulo})`);
            if (b.precio != null) cerca(b.precio + b.dolar, b.ganancia, 1e-9, `${quien} · ${b.nombre}: precio + dólar`);
          }
          const resto = B.filas.at(-1);
          cerca(resto.hoja.cuentas[0].filas.reduce((a, f) => a + f.valor, 0), resto.ganancia, 1e-9, `${quien}: las partes del resto suman el resto`);
          si(/Caja, lo vendido y diferencias/.test(textos(resto.hoja)), `${quien}: lo que no se puede atribuir tiene nombre`);
          si(!/Largo plazo/.test(textos(m.porBloque)), `${quien}: no hay fila de largo plazo`);
        }
      }
    }],
    ['Por bloque: en Mes no aparece "por año" ni "desde cada compra" (con menos de un año de datos); el período lo mide todo', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const m = modeloMes(e, R, per);
          si(!/por año|desde cada compra|Desde cada compra/.test(textos({ ...m, porBloque: m.porBloque, hojas: { bloques: m.hojas.bloques } })), `${nombre} · ${per}: no hay medidas de otro período`);
          // el núcleo del período vale lo que valía al arrancar más lo comprado más lo que ganó: se ve en su hoja
          const nuc = m.porBloque.filas[0].hoja.cuentas[0];
          cerca(resolverCuenta(nuc), m.porBloque.filas[0].ganancia, 1e-9, `${nombre} · ${per}: la cuenta del núcleo`);
        }
      }
    }],
    ['Cartera: "desde cada compra" por bloque y por activo; con menos de un año dice "desde la compra" y no "por año"', async () => {
      const { e } = mundo({ hoy: HOY });
      const bloques = modeloBloques(rendimientoPorBloque(e)), activos = modeloBloques(rendimientoPorActivo(e));
      si(bloques.length >= 3 && !bloques.some(b => /Largo plazo/.test(b.nombre)), 'bloques sin la fila de largo plazo');
      const crudos = rendimientoPorActivo(e);
      igual(activos.map(a => a.nombre), crudos.map(c => c.nombre), 'una fila por activo');
      si(!crudos.some(c => c.nombre === 'FCIP' && e.posiciones.find(p => p.ticker === 'FCIP')?.grupo === 'emergencia'), 'la reserva no entra');
      for (const f of [...bloques, ...activos]) {
        if (!f.anual) si(/desde la compra/.test(f.detalle) && !/por año/.test(textos(f)), `${f.nombre}: ${f.detalle}`);
        else si(/por año/.test(f.detalle), `${f.nombre}: ${f.detalle}`);
      }
      const anual = modeloBloques([{ nombre: 'Núcleo', costo: 1000, valor: 1200, ganancia: 200, meses: 14, reciente: false, dias: 500, anual_valido: true, desde_compra: 0.2, xirr: 0.15, xirr_spy: 0.1, xirr_nucleo: 0.12 }])[0];
      si(anual.anual && anual.tasa === 0.15 && anual.leGano === true && /por año/.test(anual.detalle), 'con más de un año sí dice "por año"');
      const joven = modeloBloques([{ nombre: 'Núcleo', costo: 1000, valor: 1200, ganancia: 200, meses: 14, reciente: false, dias: 300, anual_valido: false, desde_compra: 0.2, xirr: 0.3, xirr_spy: 0.1 }])[0];
      si(!joven.anual && joven.tasa === null && !/por año/.test(textos(joven)) && /20,0%.*desde la compra/.test(joven.detalle), 'con menos de 365 días, no: ' + joven.detalle);
      for (const f of activos) cerca(f.desdeCompra, rendimientoPorActivo(e).find(c => c.nombre === f.nombre).valor / rendimientoPorActivo(e).find(c => c.nombre === f.nombre).costo - 1, 1e-12, `${f.nombre}: desde la compra`);
    }],
  ];
}

export function pruebasRonda8() {
  return [...etapa1(), ...etapa2()];
}
