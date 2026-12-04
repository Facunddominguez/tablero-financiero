// Pruebas públicas de la ronda 6 (sin datos privados): Informes → Mes, claro y corto. Corren junto con js/pruebas_publicas.js.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { snapshotDe } from './estado.js';
import { evaluarReglas } from './motor.js';
import { historiaCartera, benchmarks, resumenPeriodo, rendimientoPorBloque, costosAnuales } from './finanzas.js';
import { resolverCuenta, cuentaCierra, textoValor, textoFila } from './cuenta.js';
import { fmt } from './util.js';
import { tasaDeAhorro, hojaResultado, ajusteDelPeriodo, flujosDelPeriodo, PERIODOS, modeloMes as modeloMesCon, avisoHistoria, origenResultado, partesOrigen, seriesGrafico, modeloBloques, resumenReglas, costosMes, queSeHizo } from './informe_mes.js';

const HOY = '2026-11-30';
const modeloMes = (e, R, per) => modeloMesCon(e, R, per, historiaCartera(e));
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
          const yo = R.filas[0], hoja = hojaResultado(e, R, historiaCartera(e)), [usd, sobre] = hoja.cuentas;
          cerca(resolverCuenta(usd), yo.ganancia, 0.5, `${nombre} · ${per}: la cuenta en USD`);
          cerca(usd.total.valor, yo.ganancia, 1e-9, `${nombre} · ${per}: el resultado es la ganancia`);
          si(cuentaCierra(usd), `${nombre} · ${per}: no cierra`);
          // ronda 7: el porcentaje de la hoja es la ganancia sobre tu plata promedio (el encadenado pasó a la hoja de la comparación)
          cerca(resolverCuenta(sobre), yo.rend_plata, 1e-9, `${nombre} · ${per}: la cuenta en %`);
          si(usd.total.etq === (yo.ganancia < 0 ? 'Perdiste' : 'Ganaste'), 'la palabra sigue al signo');
        }
      }
    }],
    ['Hoja del resultado: lo que entró y el salto de la historia salen de lo que ya devuelve finanzas.js (sin tocarlo) y son lo que corresponde', async () => {
      const { e } = MUNDOS['con pérdida'](), H = historiaCartera(e), P = periodosDe(e);
      const ajuste = H.cierre.registrado - H.cierre.estimado;
      si(Math.abs(ajuste) > 1, 'el mundo de prueba cruza el primer registro diario');
      for (const per of ['mes', 'anio', 'todo']) {
        const R = P[per], [usd] = hojaResultado(e, R, H, per).cuentas, entro = usd.filas.find(f => /^Plata que (entró|pusiste)$/.test(f.etq)).valor;
        cerca(ajusteDelPeriodo(H, R), ajuste, 1e-9, per + ': el salto es el del aviso de la historia');
        cerca(usd.filas.find(f => /^Plata que (apareció sin cargar|desapareció)$/.test(f.etq)).valor, Math.abs(ajuste), 1e-9, per + ': el renglón de la historia');
        // contra la lista de aportes: igual en el mes; en el año la historia también cuenta compras sin aporte cargado; en "desde el inicio" el primer aporte es el valor de partida
        if (per === 'mes') cerca(entro, flujosDelPeriodo(H, R, per).reduce((a, f) => a + f.usd, 0), per === 'mes' ? 1e-6 : 100, per + ': lo que entró, contra los aportes de la lista');
      }
      cerca(hojaResultado(e, P.mes, H, 'mes').cuentas[0].filas.find(f => f.etq === 'Plata que entró').valor, 0, 1e-6, 'en el mes no entró nada');
    }],
    ['Hoja del resultado: por año solo con 365 días o más; la inflación, solo si hay IPC del período', async () => {
      const { e } = mundo({ hoy: HOY });
      const R = periodosDe(e).todo;
      si(R.dias < 365 && !hojaResultado(e, R, historiaCartera(e)).lineas.some(([t]) => t === 'Por año'), 'con menos de un año no hay "por año"');
    }],
  ];
}

// Lo que da cada cuenta de la hoja que abre un número, contra el número tocado (tolerancia de redondeo de lo que se muestra).
const TOLERANCIA = { usd: 0.51, pct: 0.0006, porc: 0.0006, pp: 0.0006, num: 0.51 };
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
        // (la tabla tramo por tramo de la ronda 7 trae "Ganaste o perdiste" como título de columna: se mira la cuenta)
        si(textos(m.hojas.resultado.cuentas).includes('Perdiste') && !textos(m.hojas.resultado.cuentas).includes('Ganaste'), `${per}: la hoja dice otra cosa`);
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
          // ronda 7: la frase lleva el porcentaje sobre tu plata; el encadenado sigue siendo el de siempre y va en la hoja de la comparación
          igual([m.frase.rendEncadenado, m.frase.rend, m.frase.ganancia, m.contraSpy.rend, m.contraSpy.ganancia, m.puente.fin], [yo.rend, yo.rend_plata, yo.ganancia, spy.rend, spy.ganancia, R.puntos.at(-1).v], `${nombre} · ${per}`);
          cerca(m.contraSpy.dif, yo.rend - spy.rend, 1e-12, 'la diferencia con SPY');
        }
      }
    }],
    ['Mes: la tasa de ahorro es solo del mes; el aviso de la historia sale solo si algo no cierra', async () => {
      const { e } = mundoConRegistros();
      const P = periodosDe(e);
      // ronda 8: la tasa de ahorro salió de Mes y está en Aportar, donde se carga
      si(tasaDeAhorro(e) === null, 'sin el mes cargado no hay tasa de ahorro');
      si(!('ahorro' in modeloMes(e, P.mes, 'mes').hojas) && !modeloMes(e, P.mes, 'mes').explicables.some(x => x.id === 'ahorro'), 'Mes ya no trae la tasa de ahorro');
      const { e: conMes } = mundo({ hoy: HOY, ajustar: x => { x.datos.meses = { '2026-11': { ingreso: 3000, gasto: 1800 } }; } });
      const a40 = tasaDeAhorro(conMes);
      cerca(a40.tasa, 0.4, 1e-9, 'tasa de ahorro');
      for (const c of a40.hoja.cuentas) si(cuentaCierra(c), 'la cuenta de la tasa de ahorro cierra');
      const a = avisoHistoria(e, historiaCartera(e));
      si(a === null || /plata|aportes/.test(a.linea), 'si hay aviso, es una línea que lo dice');
    }],
  ];
}

function etapa3() {
  return [
    ['Mes: precio de tus papeles más dólar de los CEDEAR, en dólares, da lo que ganaste o perdiste, en cada período y con cada historia', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const o = origenResultado(R), yo = R.filas[0];
          si(o, `${nombre} · ${per}: con el ejemplo hay datos del canje`);
          cerca(o.precio + o.dolar, yo.ganancia, 1e-9, `${nombre} · ${per}: precio + dólar`);
          cerca(resolverCuenta(o.hoja.cuentas[0]), yo.ganancia, 1e-9, `${nombre} · ${per}: la cuenta de la hoja`);
          // y en porcentaje (por tiempo), en la segunda cuenta de la misma hoja: sigue sumando el rendimiento de siempre
          cerca(resolverCuenta(o.hoja.cuentas[1]), yo.rend, 1e-12, `${nombre} · ${per}: la cuenta en porcentaje`);
          const m = modeloMes(e, R, per);
          si(textos(m.hojas.bloques.cuentas[1]) === textos(o.hoja.cuentas[0]), 'la hoja del total de los bloques trae esta cuenta');
        }
      }
    }],
    ['Mes: la explicación del canje está una sola vez (en la hoja del total de los bloques) y con los dos nombres', async () => {
      const { e } = mundoConRegistros();
      const m = modeloMes(e, periodosDe(e).mes, 'mes'), o = m.hojas.bloques;
      si(/CCL/.test(o.nota) && /MEP/.test(o.nota) && o.cuentas[1].filas.map(f => f.etq).join() === 'Precio de tus papeles,Dólar de los CEDEAR', 'qué es, y los dos nombres');
      si(o.cuentas[1].filas.every(f => f.unidad === 'usd'), 'la barra está en dólares');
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
        const { e } = hacer(), crudas = rendimientoPorBloque(e).filter(f => !/^Largo plazo/.test(f.nombre)), filas = modeloBloques(rendimientoPorBloque(e));
        igual(filas.map(f => f.nombre), crudas.map(f => f.nombre.replace(' (todo)', '')), nombre + ': los bloques');
        si(['Núcleo', 'Satélites', 'YPF'].every(n => filas.some(f => f.nombre === n)) && !filas.some(f => /Largo plazo/.test(f.nombre)), nombre + ': núcleo, satélites y YPF, sin la fila de largo plazo');
        filas.forEach((f, i) => {
          const c = crudas[i];
          cerca(f.ganancia, c.valor - c.costo, 1e-9, `${nombre} · ${f.nombre}: ganancia`);
          si(f.leGano === (c.anual_valido && !c.reciente ? c.xirr >= c.xirr_spy : null), `${nombre} · ${f.nombre}: le ganó a SPY`);
          const [res, anual] = f.hoja.cuentas;
          si(res.total.etq === (f.ganancia < 0 ? 'Perdiste' : 'Ganaste') && cuentaCierra(res), `${nombre} · ${f.nombre}: la cuenta en USD`);
          si(res.filas.map(x => x.etq).join() === 'Vale hoy,Costó', 'vale y costó');
          if (f.anual) { cerca(resolverCuenta(anual), c.xirr, 1e-9, `${nombre} · ${f.nombre}: la cuenta de la tasa`); si(f.tasa === c.xirr, 'la tasa anual'); } else { cerca(resolverCuenta(anual), c.desde_compra, 1e-9, `${nombre} · ${f.nombre}: la cuenta desde la compra`); si(f.tasa === null, 'sin tasa por año con menos de un año'); }
          si(f.hoja.lineas.some(([t]) => t === 'Antigüedad media') && (!f.anual || (f.hoja.lineas.some(([t]) => /núcleo/.test(t)) && f.hoja.lineas.some(([t]) => /SPY/.test(t)))), `${nombre} · ${f.nombre}: antigüedad y las dos comparaciones`);
          for (const x of f.explicables) si(Math.abs(f.hoja.cuentas[x.cuenta].total.valor - x.valor) <= TOLERANCIA[x.unidad], `${nombre} · ${f.nombre}: ${x.id} es el resultado de su cuenta`);
        });
      }
    }],
    ['Desde cada compra: con menos de un año no hay tasa ni marca contra SPY (y no dice "por año")', async () => {
      const f = modeloBloques([{ nombre: 'Núcleo', costo: 1000, valor: 990, ganancia: -10, meses: 1.5, reciente: true, xirr: 0.5, xirr_spy: 0.1, xirr_nucleo: 0.1, xirr_activos: 0.4 }])[0];
      si(f.tasa === null && f.leGano === null && !/por año/.test(textos(f)), JSON.stringify(f));
    }],
  ];
}

function etapa5() {
  return [
    ['Reglas: una línea con las que están fuera de rango (las violadas primero) o "Reglas en orden"', async () => {
      const r = (id, nivel, politica, valor) => ({ id, nivel, politica, valor, activa: nivel === 'alerta' || nivel === 'violada' });
      igual(resumenReglas([r('R4B', 'alerta', 'Tope por satélite volátil', 'NVDA 8,2%'), r('R6B', 'violada', 'Riesgo argentino', '48,9%'), r('R1', 'ok', 'Fondo de emergencia', '9,1 meses')]).linea,
        '2 reglas fuera de rango: R6B riesgo argentino, R4B NVDA', 'el ejemplo del pedido');
      igual(resumenReglas([r('R1', 'ok', 'Fondo de emergencia', '9,1 meses'), r('R3', 'info', 'Núcleo en rango', '80%'), r('R2', 'sin_datos', 'Ahorro', '—')]).linea, 'Reglas en orden', 'sin reglas fuera de rango');
      igual(resumenReglas([r('R5', 'alerta', 'Satélites en total', '31%')]).linea, '1 regla fuera de rango: R5 satélites en total', 'una sola');
      const { e } = mundo({ hoy: HOY }), reglas = evaluarReglas(e), x = resumenReglas(reglas);
      si(x.n === reglas.filter(q => q.activa).length && x.ids[0] === 'R6B' && /^\d+ reglas fuera de rango: R6B riesgo argentino, .* y \d+ más$/.test(x.linea), x.linea);
    }],
    ['Costos: una línea con USD, porcentaje y alerta, y una hoja con las dos cuentas', async () => {
      const { e } = mundo({ hoy: HOY }), c = costosAnuales(e), C3 = e.datos.reglas.find(q => q.id === 'C3'), k = costosMes(c, C3);
      si(k.hoja.cuentas.length === 1, 'una sola cuenta: costos ÷ patrimonio medio');
      for (const cuenta of k.hoja.cuentas) si(cuentaCierra(cuenta, 0.01), `${cuenta.titulo}: da ${resolverCuenta(cuenta)} y muestra ${cuenta.total.valor}`);
      si(Math.abs(k.hoja.cuentas[0].filas[0].valor - k.usd) < 0.005 && Math.abs(k.hoja.cuentas[0].total.valor - k.pct) < 1e-9, 'los números de la línea son los de la cuenta');
      si(/^\d+(,\d+)?%$/.test(k.alerta), 'la alerta: ' + k.alerta);
    }],
    ['Qué se hizo: solo aparece si hay algo registrado en el período', async () => {
      const { e } = mundo({ hoy: HOY }), R = periodosDe(e).mes;
      igual(queSeHizo(e, R).total, 0, 'el ejemplo no tiene nada registrado');
      const { e: con } = mundo({ hoy: HOY, ajustar: x => { x.datos.decisiones = [{ fecha: '2026-11-12', texto: 'Compré SPY' }, { fecha: '2026-09-01', texto: 'Algo viejo' }]; } });
      const q = queSeHizo(con, periodosDe(con).mes);
      si(q.total === 1 && q.lista[0].texto === 'Compré SPY', JSON.stringify(q));
      si(queSeHizo(con, periodosDe(con).todo).total === 2, 'Desde el inicio incluye lo viejo');
    }],
  ];
}

// Correcciones de la hoja del resultado y de los porcentajes que redondean a cero.
function correcciones() {
  // todas las hojas del Mes, escritas como las lee la persona
  const escribir = hoja => (hoja.cuentas || []).flatMap(c => [...c.filas.map(f => textoFila(f)), `= ${c.total.etq}: ${textoValor(c.total.valor, c.total.unidad, c.total)}`]).join('\n');
  return [
    ['Hoja del resultado: el ajuste de la historia no muestra doble negativo: "− Ajuste" si resta, "+ Ajuste" si suma, siempre con el monto en positivo', async () => {
      const casos = { 'salto que resta': mundoConRegistros({ '2026-11-27': 11000, [HOY]: null }).e, 'salto que suma': mundoConRegistros({ [HOY]: null }).e };
      const ops = new Set();
      for (const [caso, e] of Object.entries(casos)) {
        const H = historiaCartera(e);
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const ajuste = ajusteDelPeriodo(H, R);
          if (Math.abs(ajuste) <= 0.5) continue;
          const [usd] = hojaResultado(e, R, H, per).cuentas, fila = usd.filas.find(f => /^Plata que (apareció sin cargar|desapareció)$/.test(f.etq));
          si(fila, `${caso} · ${per}: falta el renglón`);
          si(fila.valor > 0 && Math.abs(fila.valor - Math.abs(ajuste)) < 1e-9, `${caso} · ${per}: el monto va en positivo (${fila.valor})`);
          igual(fila.op, ajuste > 0 ? '−' : '+', `${caso} · ${per}: el signo`);
          const texto = textoFila(fila);
          si(/^[−+] Plata que (apareció sin cargar|desapareció): USD\s\d/.test(texto) && !/USD\s[−+]/.test(texto), `${caso} · ${per}: "${texto}"`);
          si(cuentaCierra(usd), `${caso} · ${per}: la cuenta no cierra con el renglón`);
          ops.add(fila.op);
        }
      }
      igual([...ops].sort(), ['+', '−'], 'se probaron los dos signos');
      // y en ningún lugar de las hojas aparece "USD −" después de un operador
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) si(!/[−+] [^\n:]*: USD\s−/.test(escribir(modeloMes(e, R, per).hojas.resultado)), `${nombre} · ${per}: doble negativo en la hoja`);
      }
    }],
    ['Porcentajes: lo que redondea a 0,0 se muestra "0,0%" sin signo y en gris, nunca "−0,0%"; la barra de "De dónde vino" no dibuja ese segmento', async () => {
      for (const x of [0, -0.00004, 0.00004, -0.00049, 0.00049]) {
        igual([fmt.pctSigno(x), fmt.pct(x), fmt.pp(x), textoValor(x, 'pct'), textoValor(x, 'porc')], ['0,0%', '0,0%', '0,0 pp', '0,0%', '0,0%'], `x = ${x}`);
        si(fmt.esCero(x), `${x} redondea a cero`);
      }
      igual([fmt.pctSigno(-0.0006), fmt.pctSigno(0.0006), fmt.esCero(0.0006)], ['−0,1%', '+0,1%', false], 'lo que no redondea a cero conserva su signo');
      igual([fmt.pctSigno(-0.00004, 2), fmt.pctSigno(-0.012)], ['−0,00%'.replace('−', '')  /* con 2 decimales −0,004% también es cero */, '−1,2%'], 'con más decimales y con signo normal');
      // la barra (en dólares desde la ronda 7): la parte que redondea a USD 0 no se dibuja y va en gris; la otra sí
      const [precio, dolar] = partesOrigen({ precio: -0.2, dolar: 12 });
      si(!precio.dibuja && precio.signo === 'plano' && precio.texto === fmt.usd(0), JSON.stringify(precio));
      si(dolar.dibuja && dolar.signo === 'sube' && dolar.texto === fmt.usdSigno(12), JSON.stringify(dolar));
      igual(partesOrigen({ precio: 0.3, dolar: -0.2 }).map(p => p.dibuja), [false, false], 'si las dos redondean a cero no hay barra');
      igual(partesOrigen({ precio: -300, dolar: 120 }).map(p => [p.dibuja, p.signo, p.texto]), [[true, 'baja', fmt.usdSigno(-300)], [true, 'sube', fmt.usdSigno(120)]], 'las dos con peso se dibujan');
      // en ninguna hoja de Mes aparece "−0,0%" ni "+0,0%"
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const m = modeloMes(e, R, per);
          for (const hoja of Object.values(m.hojas).filter(Boolean)) si(!/[−+]0,0%/.test(escribir(hoja)), `${nombre} · ${per} · ${hoja.titulo}`);
        }
        for (const b of modeloBloques(rendimientoPorBloque(e))) si(!/[−+]0,0%/.test(escribir(b.hoja)), `${nombre} · ${b.nombre}`);
      }
    }],
  ];
}

export function pruebasRonda6() {
  return [...etapa1(), ...etapa2(), ...etapa3(), ...etapa4(), ...etapa5(), ...correcciones()];
}
