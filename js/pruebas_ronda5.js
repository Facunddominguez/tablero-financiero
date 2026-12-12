// Pruebas públicas de la ronda 5 (sin datos privados): qué pasa con los aportes cuando el núcleo llega a su objetivo.
// Corren junto con js/pruebas_publicas.js.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { simular, modelo, baseReparto, repartoSimulado } from './simulacion.js';
import { repartirAporte, repartirAporteTotal, cascadaAporte, planificador, evaluarReglas, accionesPorActivo, satelitesHabilitados, cambiosDeObjetivos } from './motor.js';

// Ajusta la cartera de ejemplo ({ datos, ext }) para que el núcleo, los satélites (YPFD es uno) y la ON de YPF (renta fija) pesen lo que se pida (fracción de LP);
// lo que falta para completar `lp` queda en la caja. El resto del ejemplo no cambia. También lo usan las capturas (tools/sitio_ejemplo.mjs).
export function ajustarSatelites(x, { lp = 6000, nucleo = 0.752, nvda = 0.035, pamp = 0.025, ypf = 0.08, on = 0, hoy = '2026-11-30' } = {}) {
  const base = mundo({ hoy });
  const precio = t => base.e.posiciones.find(p => p.ticker === t).precio_ars;
  const cantidad = (t, usd) => Math.max(1, Math.round(usd * base.e.mep / precio(t)));
  const q = Object.fromEntries([...Object.entries(base.datos.nucleo.pesos_internos).map(([t, w]) => [t, cantidad(t, nucleo * lp * w)]), ['NVDA', cantidad('NVDA', nvda * lp)], ['PAMP', cantidad('PAMP', pamp * lp)], ['YPFD', cantidad('YPFD', ypf * lp)], ['ON1', cantidad('ON1', on * lp)]]);
  for (const p of x.datos.posiciones) if (q[p.ticker] != null) p.cantidad = q[p.ticker];
  for (const p of x.datos.posiciones) if (p.ticker === 'FCIP') p.riesgo_ar = false; // para que R6B no tape lo demás
  // lo que no es núcleo, satélites ni la ON queda en la caja (el largo plazo es `lp` en total)
  x.datos.caja.USD_MEP = Math.max(0, lp * (1 - nucleo - nvda - pamp - ypf - on) - x.datos.caja.ARS / base.e.mep);
  return x;
}
// Mundo de ejemplo ya valuado con esos pesos. `ajustar` puede tocar datos y archivos después; `eventos` se aplican encima.
export function mundoSatelites({ ajustar, eventos = [], hoy = '2026-11-30', ...pesos } = {}) {
  return mundo({ hoy, eventos, ajustar: x => { ajustarSatelites(x, { ...pesos, hoy }); ajustar?.(x); } });
}
const usdDe = (rep, t) => rep.compras.filter(c => c.ticker === t).reduce((a, c) => a + c.monto_usd, 0);

function etapa1() {
  return [
    ['Aporte en cascada: con el núcleo abajo de su objetivo, todo va al núcleo y el reparto es el de siempre', async () => {
      const { e } = mundo(); // el ejemplo: núcleo 65,8% de LP, objetivo 75%
      si(e.nucleo_lp < 0.75, 'el ejemplo tiene el núcleo abajo');
      const antes = repartirAporte(e, 500), ahora = repartirAporteTotal(e, 500);
      for (const k of ['compras', 'salteados', 'invertido_usd', 'costo_usd', 'sobrante_usd', 'pesos_antes', 'pesos_despues', 'habilitados']) igual(ahora[k], antes[k], k);
      si(ahora.reparto.estado === 'abajo' && ahora.satelites.length === 0 && ahora.reparto.nucleo_usd === 500, JSON.stringify(ahora.reparto));
      const { e: e2 } = mundoSatelites({ nucleo: 0.7, nvda: 0.03 }); // un satélite abajo de su objetivo, pero el núcleo todavía no llegó
      igual(repartirAporteTotal(e2, 400).compras, repartirAporte(e2, 400).compras, 'núcleo abajo con un satélite habilitado');
    }],
    ['Aporte en cascada: con el núcleo en su objetivo y NVDA abajo del suyo, parte va a NVDA y el núcleo queda en su objetivo', async () => {
      const { e } = mundoSatelites({ nvda: 0.03 }); // NVDA 2 puntos abajo de su 5%
      cerca(e.nucleo_lp, 0.75, 0.003, 'núcleo de partida');
      const r = repartirAporteTotal(e, 600);
      igual(r.satelites.map(s => s.ticker), ['NVDA'], 'quién recibe');
      si(r.reparto.estado === 'objetivo' && r.reparto.satelites_usd > 0 && r.reparto.nucleo_usd > 0, JSON.stringify(r.reparto));
      cerca(r.reparto.nucleo_usd + r.reparto.satelites_usd, 600, 1e-6, 'se reparte todo');
      // NVDA recibe lo que le falta para su 5% (con el aporte adentro) o lo que queda, lo que sea menos
      const tope = 0.05 * (e.lp_usd + 600) - e.posiciones.find(p => p.ticker === 'NVDA').valor_usd;
      cerca(r.reparto.satelites_usd, Math.min(tope, 600 - r.reparto.sostener_usd), 1e-6, 'monto a NVDA');
      si(r.compras.some(c => c.ticker === 'NVDA' && c.destino === 'satelite') && r.compras.some(c => ['SPY', 'EFA', 'EEM', 'IWM'].includes(c.ticker)), 'compras de los dos lados');
      // el núcleo queda en su objetivo (con la tolerancia de las unidades enteras)
      const nucleoDespues = e.nucleo_usd + r.compras.filter(c => ['SPY', 'EFA', 'EEM', 'IWM'].includes(c.ticker)).reduce((a, c) => a + c.monto_usd, 0);
      cerca(nucleoDespues / (e.lp_usd + 600), 0.75, 0.01, 'núcleo después del aporte');
      // el texto dice por qué
      si(/^El núcleo está en su objetivo \(75%\): USD\s\d+ van al núcleo para sostenerlo y USD\s\d+ a NVDA, que está 2,0 puntos abajo del suyo\./.test(r.texto), r.texto);
    }],
  ];
}

// Quiénes reciben y quiénes no (con el motivo), para un aporte.
const recibe = r => r.satelites.map(s => s.ticker).sort();
const motivoDe = (r, t) => r.excluidos.find(x => x.ticker === t)?.motivo || '';

function etapa1b() {
  return [
    ['Aporte en cascada: un satélite en alerta de su regla de tope (R4 o R4B) no recibe, y los demás sí', async () => {
      // PAMP en R4 (alerta desde 10%) y NVDA en R4B (alerta desde 6%): los dos abajo de su objetivo, pero en alerta
      const c = mundoSatelites({ pamp: 0.12, ypf: 0.02, ajustar: x => { x.datos.objetivos_por_activo.PAMP.objetivo = 0.15; } });
      igual(c.e.posiciones.find(p => p.ticker === 'PAMP').pct_lp > 0.1, true, 'PAMP en alerta');
      let r = repartirAporteTotal(c.e, 600);
      igual(recibe(r), ['NVDA'], 'NVDA sí, PAMP no');
      si(/en alerta de R4 /.test(motivoDe(r, 'PAMP')), motivoDe(r, 'PAMP'));
      const v = mundoSatelites({ nvda: 0.07, ajustar: x => { x.datos.objetivos_por_activo.NVDA.objetivo = 0.12; x.datos.objetivos_por_activo.PAMP.objetivo = 0.1; } });
      r = repartirAporteTotal(v.e, 600);
      si(!recibe(r).includes('NVDA') && /en alerta de R4B/.test(motivoDe(r, 'NVDA')), motivoDe(r, 'NVDA'));
      si(recibe(r).includes('PAMP'), 'PAMP sigue habilitado: su regla está en orden');
    }],
    ['Aporte en cascada: con los satélites en su objetivo total (R5), nadie recibe', async () => {
      const { e } = mundoSatelites({ nvda: 0.06, pamp: 0.05, ypf: 0.095, ajustar: x => { x.datos.objetivos_por_activo.NVDA.objetivo = 0.1; x.datos.objetivos_por_activo.PAMP.objetivo = 0.1; } }); // 20% en total
      si(e.satelites_lp >= 0.2, 'partimos de R5 lleno: ' + e.satelites_lp);
      const r = repartirAporteTotal(e, 600);
      igual(r.satelites, [], 'nadie');
      si(/R5/.test(motivoDe(r, 'NVDA')) && /R5/.test(motivoDe(r, 'PAMP')), r.excluidos.map(x => x.motivo).join(' | '));
      si(/Ningún satélite recibe/.test(r.texto), r.texto);
      igual(satelitesHabilitados(e), [], 'ninguno habilitado');
    }],
    ['Aporte en cascada: el reparto no pasa el objetivo de R5', async () => {
      const { e } = mundoSatelites({ nvda: 0.035, pamp: 0.025, ypf: 0.125, ajustar: x => { x.datos.objetivos_por_activo.NVDA.objetivo = 0.1; x.datos.objetivos_por_activo.PAMP.objetivo = 0.1; } }); // 18,5%: quedan 1,5 puntos
      const A = 1000, r = repartirAporteTotal(e, A);
      const sats = e.satelites_usd + r.reparto.satelites_usd;
      si(r.reparto.satelites_usd > 0 && sats / (e.lp_usd + A) <= 0.2 + 1e-9, `satélites después: ${sats / (e.lp_usd + A)}`);
    }],
    ['Aporte en cascada: YPFD (sin compras) y la ON de YPF (renta fija) nunca reciben, ni abajo de un objetivo', async () => {
      const { e } = mundoSatelites({ ypf: 0.05, on: 0.03, ajustar: x => { x.datos.objetivos_por_activo.YPFD = { objetivo: 0.1, accion: 'Sin compras', recibe_aportes: false }; x.datos.objetivos_por_activo.ON1 = { objetivo: 0.1 }; } });
      si(e.posiciones.find(p => p.ticker === 'YPFD').pct_lp < 0.1, 'YPFD abajo de su objetivo');
      const r = repartirAporteTotal(e, 600);
      si(!recibe(r).includes('YPFD') && !recibe(r).includes('ON1'), 'ninguno recibe: ' + recibe(r));
      si(/Recibe aportes/.test(motivoDe(r, 'YPFD')) && r.excluidos.find(x => x.ticker === 'YPFD').sin_compras, 'YPFD: por qué no, y marcado "sin compras"');
      si(!r.excluidos.some(x => x.ticker === 'ON1'), 'la ON es renta fija: no es un satélite que "no recibe"');
      si(r.compras.every(c => c.ticker !== 'ON1' && c.ticker !== 'YPFD'), 'sin compras de la acción ni de la ON');
    }],
    ['Aporte en cascada: una acción con riesgo_ar no recibe si R6B no está en ok, ni pasa el objetivo de R6B', async () => {
      const { e } = mundoSatelites({ ajustar: x => { x.datos.posiciones.find(p => p.ticker === 'FCIP').riesgo_ar = true; x.datos.objetivos_por_activo.PAMP.objetivo = 0.05; } });
      si(evaluarReglas(e).find(r => r.id === 'R6B').nivel !== 'ok', 'R6B tiene que estar en alerta');
      let r = repartirAporteTotal(e, 600);
      si(!recibe(r).includes('PAMP') && /R6B/.test(motivoDe(r, 'PAMP')), motivoDe(r, 'PAMP'));
      si(recibe(r).includes('NVDA'), 'NVDA no es argentina: recibe');
      // R6B en ok, pero la compra lo llevaría arriba de su objetivo: recibe solo hasta ahí
      const x = mundoSatelites({ ajustar: y => { y.datos.objetivos_por_activo.PAMP.objetivo = 0.05; y.datos.config.aporte_minimo_satelite_usd = 10; const r6b = y.datos.reglas.find(q => q.id === 'R6B'); r6b.objetivo = 0.09; } });
      igual(evaluarReglas(x.e).find(q => q.id === 'R6B').nivel, 'ok', 'R6B en ok');
      r = repartirAporteTotal(x.e, 600);
      const arg = x.e.argentina_usd + r.satelites.filter(s => s.ticker === 'PAMP').reduce((a, s) => a + s.monto_usd, 0);
      si(recibe(r).includes('PAMP') && arg / (x.e.invertible_usd + 600) <= 0.09 + 1e-6, `riesgo argentino después: ${arg / (x.e.invertible_usd + 600)}`);
    }],
    ['Aporte en cascada: si a un satélite le toca menos del mínimo, esa parte va al núcleo', async () => {
      const a = mundoSatelites({ nvda: 0.045 }); // le faltan 0,5 punto: ~USD 33
      let r = repartirAporteTotal(a.e, 600);
      igual(recibe(r), [], 'menos de USD 100: nadie');
      si(/menos del mínimo de USD 100/.test(motivoDe(r, 'NVDA')), motivoDe(r, 'NVDA'));
      cerca(r.reparto.nucleo_usd, 600, 1e-9, 'todo al núcleo');
      igual(r.compras.map(c => c.ticker).includes('NVDA'), false, 'sin orden de NVDA');
      const b = mundoSatelites({ nvda: 0.045, ajustar: x => { x.datos.config.aporte_minimo_satelite_usd = 20; } });
      r = repartirAporteTotal(b.e, 600);
      si(recibe(r).includes('NVDA'), 'con mínimo de USD 20 sí');
    }],
    ['Aporte en cascada: "Recibe aportes" en no y el interruptor general mandan todo al núcleo', async () => {
      const a = mundoSatelites({ ajustar: x => { x.datos.objetivos_por_activo.NVDA.recibe_aportes = false; } });
      let r = repartirAporteTotal(a.e, 600);
      si(!recibe(r).includes('NVDA') && /Recibe aportes/.test(motivoDe(r, 'NVDA')), motivoDe(r, 'NVDA'));
      const b = mundoSatelites({ ajustar: x => { x.datos.config.aportes_a_satelites = false; } });
      r = repartirAporteTotal(b.e, 600);
      igual(recibe(r), [], 'apagado');
      igual(r.compras, repartirAporte(b.e, 600).compras, 'igual que repartirAporte');
      si(/apagados/.test(r.texto), r.texto);
      const c = mundoSatelites({ ajustar: x => { delete x.datos.config.aportes_a_satelites; } });
      igual(recibe(repartirAporteTotal(c.e, 600)), ['NVDA'], 'sin la clave, prendido');
    }],
    ['Aporte en cascada: sin objetivos cargados, una línea con el motivo y todo al núcleo', async () => {
      const { e } = mundoSatelites({ ajustar: x => { x.datos.objetivos_por_activo = {}; } });
      const r = repartirAporteTotal(e, 600);
      igual(recibe(r), [], 'nadie');
      si(/Ningún satélite recibe: ningún satélite tiene objetivo cargado\.$/.test(r.texto), r.texto);
      igual(r.compras, repartirAporte(e, 600).compras, 'igual que antes');
    }],
    ['Aporte en cascada: el paso de Hoy y la acción por activo de Cartera usan el mismo reparto', async () => {
      const { e } = mundoSatelites();
      const paso = planificador(e, e.hoy).pasos.find(p => p.id.startsWith('aporte-'));
      si(/El núcleo está en su objetivo \(75%\)/.test(paso.porque) && /a NVDA/.test(paso.porque), paso.porque);
      si(paso.accion.compras.some(c => c.ticker === 'NVDA') && /NVDA/.test(paso.compacto.principal), paso.compacto.principal);
      si(!paso.como.some(c => /^(ON1|YPFD): no recibe/.test(c)), 'YPFD (sin compras) no se lista como "no recibe" (ronda 8)');
      si(paso.como.some(c => /^[A-Z0-9]+: no recibe/.test(c)), 'el detalle dice quién no recibe');
      const acc = accionesPorActivo(e);
      si(/Recibe aportes hasta 5,0%/.test(acc.NVDA) && /Sostener/.test(acc.SPY), JSON.stringify(acc));
      // con el núcleo abajo de su objetivo, la tabla dice lo de siempre
      const abajo = accionesPorActivo(mundo().e);
      si(abajo.SPY === 'Recibe los aportes' && abajo.NVDA === mundo().e.datos.objetivos_por_activo.NVDA.accion || abajo.NVDA === 'Mantener', JSON.stringify(abajo));
    }],
  ];
}

// ---------- etapa 2 · el techo del núcleo ----------
const r3 = e => evaluarReglas(e).find(r => r.id === 'R3');

function etapa2() {
  return [
    ['R3: con el núcleo arriba del máximo del rango es información, no alerta, y no va a Hoy', async () => {
      const { e } = mundoSatelites({ nucleo: 0.88, nvda: 0.03, pamp: 0.02, ypf: 0.05 });
      si(e.nucleo_lp > e.datos.nucleo.rango_LP[1], 'el núcleo pasa el máximo: ' + e.nucleo_lp);
      const r = r3(e);
      igual([r.nivel, r.activa], ['info', false], 'nivel');
      const plan = planificador(e, e.hoy);
      si(!plan.vigentes.some(x => x.id === 'R3') && !plan.pasos.some(p => /R3/.test(p.porque || '') && !p.id.startsWith('aporte-')), 'R3 no va a Hoy');
      igual(r3(mundoSatelites({ nucleo: 0.8 }).e).nivel, 'ok', 'dentro del rango: ok');
      igual(r3(mundo().e).nivel, 'alerta', 'abajo del mínimo: alerta como siempre');
    }],
    ['R3: arriba del máximo, el texto dice si los aportes ya van a los satélites o si ninguno puede recibirlos', async () => {
      const con = r3(mundoSatelites({ nucleo: 0.88, nvda: 0.03, pamp: 0.02, ypf: 0.05 }).e);
      si(/^El núcleo es 8\d,\d% de LP, arriba del máximo de 85%\. No hace falta vender: los aportes ya van a los satélites que están abajo de su objetivo\.$/.test(con.detalle), con.detalle);
      const sin = r3(mundoSatelites({ nucleo: 0.88, nvda: 0.03, pamp: 0.02, ypf: 0.05, ajustar: x => { x.datos.objetivos_por_activo = {}; } }).e);
      si(/arriba del máximo de 85%\. Ningún satélite puede recibir aportes\. Para volver al rango: cargá objetivos, abrí una tesis o subí el rango del núcleo\.$/.test(sin.detalle), sin.detalle);
      const apagado = r3(mundoSatelites({ nucleo: 0.88, nvda: 0.03, pamp: 0.02, ypf: 0.05, ajustar: x => { x.datos.config.aportes_a_satelites = false; } }).e);
      si(/Ningún satélite puede recibir aportes/.test(apagado.detalle), 'con el interruptor apagado tampoco hay satélites habilitados');
      si(con.explicar && sin.explicar, 'Informes muestra la frase');
    }],
  ];
}

// ---------- etapa 3 · el objetivo de cada satélite, desde la app ----------
const evento = (id, resto) => ({ id, ts: `2026-11-30T12:00:00.${String(id).padStart(3, '0')}Z`, ...resto });

function etapa3() {
  return [
    ['Objetivo de un satélite: el evento cifrado lo carga, lo cambia y lo saca, y recibe_aportes se prende y se apaga', async () => {
      const sin = mundoSatelites({ ajustar: x => { x.datos.objetivos_por_activo = {}; } });
      igual(recibe(repartirAporteTotal(sin.e, 600)), [], 'sin objetivos, nadie');
      const eventos = [evento(1, { tipo: 'objetivo_activo', fecha: '2026-11-30', ticker: 'NVDA', objetivo: 0.05 })];
      const con = mundoSatelites({ ajustar: x => { x.datos.objetivos_por_activo = {}; }, eventos });
      igual(con.e.datos.objetivos_por_activo.NVDA, { objetivo: 0.05 }, 'objetivo cargado');
      igual(recibe(repartirAporteTotal(con.e, 600)), ['NVDA'], 'ahora recibe');
      const apagado = mundoSatelites({ eventos: [evento(1, { tipo: 'objetivo_activo', fecha: '2026-11-30', ticker: 'NVDA', recibe_aportes: false })] });
      igual(apagado.e.datos.objetivos_por_activo.NVDA, { objetivo: 0.05, banda: [0.03, 0.07], recibe_aportes: false }, 'conserva lo demás');
      igual(recibe(repartirAporteTotal(apagado.e, 600)), [], 'sin recibir');
      const otra = mundoSatelites({ eventos: [evento(1, { tipo: 'objetivo_activo', fecha: '2026-11-30', ticker: 'NVDA', recibe_aportes: false }), evento(2, { tipo: 'objetivo_activo', fecha: '2026-11-30', ticker: 'NVDA', recibe_aportes: true, objetivo: 0.04 })] });
      igual(otra.e.datos.objetivos_por_activo.NVDA, { objetivo: 0.04, banda: [0.03, 0.07] }, 'el evento nuevo reemplaza');
      const sacado = mundoSatelites({ eventos: [evento(1, { tipo: 'objetivo_activo', fecha: '2026-11-30', ticker: 'NVDA', objetivo: null })] });
      si(sacado.e.datos.objetivos_por_activo.NVDA.objetivo === undefined, 'objetivo sacado');
      // el estado base no se toca
      igual(mundoSatelites().datos.objetivos_por_activo.NVDA.objetivo, 0.05, 'base intacta');
    }],
    ['Objetivo de un satélite: la suma de los objetivos no puede pasar el de R5 y, si lo pasa, no se guarda nada', async () => {
      const { e } = mundoSatelites(); // NVDA 5% y PAMP 3%; R5 = 20%
      let r = cambiosDeObjetivos(e, { NVDA: { objetivo: 0.1, recibe: true }, PAMP: { objetivo: 0.03, recibe: true } });
      si(!r.error && r.cambios.length === 1 && r.cambios[0].objetivo === 0.1, JSON.stringify(r)); // 10% + 3% = 13%
      r = cambiosDeObjetivos(e, { NVDA: { objetivo: 0.15 }, PAMP: { objetivo: 0.06 } }); // 21%
      si(/suman 21,0% de LP y el objetivo de R5 es 20%/.test(r.error), r.error);
      cerca(r.suma, 0.21, 1e-9, 'suma');
      r = cambiosDeObjetivos(e, { NVDA: { objetivo: 0.2 } }); // 20% + 3% = 23%: cuenta lo que ya tenía PAMP
      si(r.error, 'cuenta también lo que no se tocó');
      r = cambiosDeObjetivos(e, { NVDA: { objetivo: 0.17 } }); // 17% + 3% = justo 20%
      si(!r.error, 'justo en el objetivo de R5 se puede');
      si(cambiosDeObjetivos(e, { NVDA: { objetivo: 1.5 } }).error, 'más de 100%');
      igual(cambiosDeObjetivos(e, { NVDA: { objetivo: 0.05, recibe: true } }).cambios, [], 'sin cambios');
      igual(cambiosDeObjetivos(e, { NVDA: { recibe: false } }).cambios, [{ ticker: 'NVDA', recibe_aportes: false }], 'solo recibe_aportes');
      igual(cambiosDeObjetivos(e, { NVDA: { objetivo: null } }).cambios, [{ ticker: 'NVDA', objetivo: null }], 'sacar el objetivo');
    }],
  ];
}

// ---------- etapa 4 · la proyección usa el mismo reparto ----------
// Los dólares que la cascada manda a cada lado, en el aporte del mes y en la proyección, con los mismos valores de hoy.
const reparto = (e, usd) => {
  const m = modelo(e), real = repartirAporteTotal(e, usd), sim = repartoSimulado(baseReparto(e, m.items), m.items.map(x => x.usd), usd);
  const r6 = x => Math.round(x * 1e6) / 1e6, usdPor = l => Object.fromEntries(l.map(s => [s.ticker, r6(s.usd)]));
  return { real: { estado: real.reparto.estado, nucleo: r6(real.reparto.nucleo_usd), satelites: usdPor(real.satelites) }, sim: { estado: sim.estado, nucleo: r6(sim.nucleo), satelites: usdPor(sim.satelites) } };
};
const SIN_VOLATILIDAD = { escala_volatilidad: 0 };

function etapa4() {
  return [
    ['Proyección: el reparto del mes simulado es el del aporte del mes, en los casos de la etapa 1', async () => {
      const casos = {
        'núcleo abajo': mundo(),
        'núcleo en su objetivo': mundoSatelites(),
        'núcleo arriba del máximo': mundoSatelites({ nucleo: 0.88, nvda: 0.03, pamp: 0.02, ypf: 0.05 }),
        'R4 en alerta': mundoSatelites({ pamp: 0.11, ypf: 0.02, ajustar: x => { x.datos.objetivos_por_activo.PAMP.objetivo = 0.15; } }),
        'R5 lleno': mundoSatelites({ nvda: 0.06, pamp: 0.05, ypf: 0.095, ajustar: x => { x.datos.objetivos_por_activo.NVDA.objetivo = 0.1; x.datos.objetivos_por_activo.PAMP.objetivo = 0.1; } }),
        'R6B en alerta': mundoSatelites({ ajustar: x => { x.datos.posiciones.find(p => p.ticker === 'FCIP').riesgo_ar = true; x.datos.objetivos_por_activo.PAMP.objetivo = 0.05; } }),
        'tope de R6B': mundoSatelites({ ajustar: y => { y.datos.objetivos_por_activo.PAMP.objetivo = 0.05; y.datos.config.aporte_minimo_satelite_usd = 10; y.datos.reglas.find(q => q.id === 'R6B').objetivo = 0.09; } }),
        'mínimo por satélite': mundoSatelites({ nvda: 0.045 }),
        'recibe_aportes en no': mundoSatelites({ ajustar: x => { x.datos.objetivos_por_activo.NVDA.recibe_aportes = false; } }),
        'interruptor apagado': mundoSatelites({ ajustar: x => { x.datos.config.aportes_a_satelites = false; } }),
        'sin objetivos': mundoSatelites({ ajustar: x => { x.datos.objetivos_por_activo = {}; } }),
      };
      for (const [nombre, w] of Object.entries(casos)) for (const usd of [150, 500, 2000]) {
        const r = reparto(w.e, usd);
        igual(r.sim, r.real, `${nombre} con USD ${usd}`);
      }
      si(Object.keys(reparto(casos['núcleo en su objetivo'].e, 500).sim.satelites).length > 0, 'el caso de la cascada reparte de verdad');
    }],
    ['Proyección: con el núcleo abajo de su objetivo no va nada a los satélites; en su objetivo, sí', async () => {
      const quieto = x => { x.datos.supuestos = SIN_VOLATILIDAD; x.ext.calendario = { flujos: [] }; };
      const en = simular(mundoSatelites({ ajustar: quieto }).e, { escenarios: 4 });
      si(en.a_satelites.usd > 0 && en.a_satelites.meses === 60, 'NVDA recibe: ' + JSON.stringify(en.a_satelites));
      si(en.a_satelites.usd <= en.aporte * 60 * 0.25 + 1e-6, 'a los satélites va, como mucho, lo que no sostiene al núcleo');
      const apagado = simular(mundoSatelites({ ajustar: x => { quieto(x); x.datos.config.aportes_a_satelites = false; } }).e, { escenarios: 4 });
      igual(apagado.a_satelites.usd, 0, 'apagado: nada');
      // con el núcleo lejos de su objetivo, durante el primer año todo va al núcleo (la cuenta es la de siempre)
      const abajo = simular(mundo({ ajustar: x => { quieto(x); x.datos.perfil.ingreso_mensual_usd = 600; } }).e, { escenarios: 4, horizonte: 12 });
      igual(abajo.a_satelites.usd, 0, 'núcleo abajo: nada');
    }],
    ['Proyección: hito "núcleo en su objetivo" con su fecha, entre los de siempre', async () => {
      const sim = simular(mundo({ ajustar: x => { x.datos.supuestos = SIN_VOLATILIDAD; x.ext.calendario = { flujos: [] }; } }).e, { escenarios: 5 });
      igual(Object.keys(sim.hitos), ['nucleo', 'nucleo_objetivo', 'satelites', 'tesis'], 'los hitos de siempre más uno');
      const h = sim.hitos.nucleo_objetivo;
      si(!h.cumplida && h.regla === 'R3' && /Núcleo en su objetivo \(75%\)/.test(h.meta), JSON.stringify(h));
      si(h.m50 > sim.hitos.nucleo.m50 && /^\d{4}-\d{2}-\d{2}$/.test(h.f50), 'llega al objetivo después de entrar al rango: ' + JSON.stringify(h));
      si(simular(mundoSatelites().e, { escenarios: 5 }).hitos.nucleo_objetivo.cumplida, 'si ya está, "ya se cumple"');
    }],
  ];
}

export function pruebasRonda5() {
  return [...etapa1(), ...etapa1b(), ...etapa2(), ...etapa3(), ...etapa4()];
}
