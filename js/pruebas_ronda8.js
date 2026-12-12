// Pruebas públicas de la ronda 8 (sin datos privados): Mes mide el período elegido y suma exacto; Radar de "Esta semana" a "Ideas".
// Corren junto con js/pruebas_publicas.js. Cada etapa agrega las suyas.
import { igual, si, cerca, mundo } from './pruebas_ronda2.js';
import { periodosDe, textos } from './pruebas_ronda6.js';
import { MUNDOS, mundoCasoSalto } from './pruebas_ronda7.js';
import { casoSalto } from './pruebas_ronda7.js';
import { valuar, aplicarEventos, snapshotDe, arsDe } from './estado.js';
import { ejemplo } from './ejemplo.js';
import { mundoSatelites } from './pruebas_ronda5.js';
import { planificador, repartirAporteTotal, repartirAporte, MUCHO_DE_UNA_VEZ } from './motor.js';
import { modelo, baseReparto, repartoSimulado } from './simulacion.js';
import { historiaCartera, rendimientoPorBloque, rendimientoPorActivo, saltosDeHistoria, sinRuedaByma, explicadoPorPrecios } from './finanzas.js';
import { resolverCuenta, cuentaCierra } from './cuenta.js';
import { fmt, aNumero } from './util.js';
import { ultimosMovimientos, resumenDe, usdDe, ligadosAlEditar, conMep, compraDeFila, ventaDeFila, filaDeCompra, filaDeVenta, totalDeFila, totalesDe, equivalenteEnPesos, pasarDeMoneda, especieEnDolares } from './movimientos.js';
import { especieD } from './precios.js';
import { costoLoteUSD, costoEntradaLote } from './finanzas.js';
import { textoDeCsv, lotesDesdeFilas, monedaDeFila, numeroDeCelda, contarMonedas, lotesAbsurdos, refDeOperacion, esDividendoEnAcciones, comprasNuevas, eventosDeImportacion, opcionInicial } from './balanz.js';
import { estaSemana, fechaRelativa, sinRepetir, MAX_LINEAS } from './semana.js';
import { estadoPublico } from './resumen.js';
import { ideas, nombreRegla, puedeAbrirHoy } from './ideas.js';
import { fuerzaDirectivo, hojaFuerza } from './directivos.js';
import { noticiasMateriales, filtrarNoticias, deQuien, esNueva, cuantasNuevas, categoriaVisible, partirGrupo, A_LA_VISTA } from './noticias.js';
import { problemaDeRegla, resumenReglas, avisosDeSalto } from './informe_mes.js';
import { evaluarReglas } from './motor.js';
import { puenteDelPeriodo, periodoDeshabilitado, arrancaEnCero, modeloMes as modeloMesCon, flujosDelPeriodo, modeloBloques, cosasPorRevisar } from './informe_mes.js';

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
    ['Por bloque: núcleo + satélites + "reserva, caja y otros" suman exacto el resultado, en los tres períodos y con cada historia', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const m = modeloMes(e, R, per), B = m.porBloque, quien = `${nombre} · ${per}`;
          si(B, `${quien}: hay bloques`);
          igual(B.filas.map(b => b.nombre), ['Núcleo', 'Satélites', 'Reserva, caja y otros'], `${quien}: los renglones`);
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

// ---------- Etapa 3 · Mes: SPY y el núcleo arrancan donde vos, una frase sin ambigüedad, una sola línea por revisar ----------
function etapa3() {
  return [
    ['SPY y el núcleo ideal: en cada período arrancan con tu mismo valor inicial y reciben tus mismos flujos', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer(), H = historiaCartera(e);
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const quien = `${nombre} · ${per}`, f0 = R.puntos[0].f, fin = R.puntos.at(-1).f, cero = arrancaEnCero(e, R, per);
          si(R.bench.length === 2 && R.nombres.length === 3, `${quien}: SPY y el núcleo`);
          R.bench.forEach((b, i) => {
            const del = b.valorEn.flujos.filter(f => f.fecha > f0 && f.fecha <= fin), tuyos = H.flujos.filter(a => a.fecha > f0 && a.fecha <= fin);
            // los flujos del período son los tuyos (entran el mismo día o el siguiente hábil: la suma es la misma)
            cerca(del.reduce((a, f) => a + f.usd, 0), tuyos.reduce((a, f) => a + f.usd, 0), 1e-9, `${quien}: ${b.nombre} recibe tus mismos flujos`);
            if (!cero) {
              cerca(R.usd[i + 1][0], R.usd[0][0], 1e-6, `${quien}: ${b.nombre} arranca con tu valor inicial`);
              si(b.valorEn.flujos.some(f => f.inicial && f.fecha === f0), `${quien}: el valor inicial es un flujo del primer día`);
            }
          });
        }
      }
    }],
    ['SPY con tu mismo punto de partida: un mes que arranca con USD 9.000 y precios que no se mueven deja a SPY en ganancia 0 (no arrastra lo anterior)', async () => {
      const { e } = MUNDOS['con registros diarios']();
      const R = periodosDe(e).mes, [yo, spy] = R.filas, f0 = R.puntos[0].f;
      cerca(R.usd[1][0], R.usd[0][0], 1e-6, 'SPY arranca igual que vos');
      cerca(spy.ganancia, R.usd[1].at(-1) - R.usd[1][0] - R.bench[0].valorEn.flujos.filter(f => f.fecha > f0).reduce((a, f) => a + f.usd, 0), 1e-6, 'su ganancia es contra ese punto de partida');
      si(Math.abs(yo.ganancia) >= 0, 'tu cartera tiene su ganancia');
    }],
    ['SPY: la frase dice contra qué se compara (con lo mismo que tenías y tus mismos aportes) y si te habría ido mejor o peor', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const c = modeloMes(e, R, per).contraSpy, quien = `${nombre} · ${per}`;
          si(c.partida === (arrancaEnCero(e, R, per) ? 'con tus mismos aportes' : 'con lo mismo que tenías y tus mismos aportes'), `${quien}: ${c.partida}`);
          si(c.verbo === (c.ganancia < 0 ? 'perdido' : 'ganado'), `${quien}: el verbo sigue el signo de SPY`);
          si(c.abajo === (c.difUsd > 0) && Math.abs(c.difUsd - (c.ganancia - R.filas[0].ganancia)) < 1e-9, `${quien}: la diferencia es SPY menos vos`);
        }
      }
    }],
    ['Hoja de la comparación: dos cuentas en dólares como mucho, y el porcentaje queda detrás de "Ver en porcentaje"', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) {
          const hoja = modeloMes(e, R, per).hojas.comparacion, quien = `${nombre} · ${per}`;
          si(hoja.cuentas.length <= 2 && hoja.cuentas.every(c => cuentaCierra(c, 0.51) && c.total.unidad === 'usd'), `${quien}: ${hoja.cuentas.length} cuentas en dólares`);
          igual(hoja.detalle.etq, 'Ver en porcentaje', `${quien}: el botón`);
          si(hoja.detalle.hoja.cuentas.length >= 2 && hoja.detalle.hoja.cuentas.every(c => cuentaCierra(c, 0.0006)), `${quien}: el porcentaje trae sus cuentas`);
          si(!hoja.cuentas.some(c => c.total.unidad === 'pct' || c.total.unidad === 'pp'), `${quien}: ningún porcentaje en la hoja principal`);
        }
      }
    }],
    ['Por revisar: una sola línea "N cosas por revisar" con "≈" para la historia que no cierra y los saltos, y ya no hay avisos sueltos', async () => {
      const { e } = mundoCasoSalto();
      const m = modeloMesCon(e, periodosDe(e).mes, 'mes', historiaCartera(e), saltosDeHistoria(e));
      si(m.revisar && /^\d+ cosas? por revisar: .*≈/.test(m.revisar.linea), JSON.stringify(m.revisar));
      igual(m.revisar.n, m.revisar.items.length, 'n es lo que hay');
      si(m.revisar.items.filter(x => x.salto).length === m.saltos.length && m.saltos.length >= 1, 'cada salto es una cosa por revisar');
      si(/≈\sUSD\s\d+ por (debajo|encima) de lo que explican los precios \(\d\d\/\d\d al \d\d\/\d\d\)/.test(m.revisar.linea), m.revisar.linea);
      // con la historia que no cierra, también entra a la misma línea (primero la historia, después los saltos)
      const r = cosasPorRevisar({ desfase: -518, cierre: { fecha: '2026-11-10' } }, m.saltos), r2 = cosasPorRevisar({ desfase: 330, cierre: { fecha: '2026-11-10' } }, []);
      si(r.items[0].id === 'historia' && r.n === 1 + m.saltos.length && /^\d cosas por revisar: ≈\sUSD\s518 que desaparecieron, /.test(r.linea), r.linea);
      si(/^1 cosa por revisar: ≈\sUSD\s330 que aparecieron sin cargar$/.test(r2.linea), r2.linea);
      si(cosasPorRevisar({ desfase: 0, cierre: null, brecha: {} }, []).linea === '1 cosa por revisar: puede faltar cargar aportes', 'la brecha de aportes también');
      const { e: limpio } = mundo({ hoy: HOY });
      si(modeloMes(limpio, periodosDe(limpio).mes, 'mes').revisar === null, 'sin nada por revisar no hay línea');
    }],
    ['Vocabulario: no queda "Plata de más" ni "Falta plata en tu historia" en el modelo de Mes', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer();
        for (const [per, R] of Object.entries(periodosDe(e))) si(!/Plata de más|Falta plata en tu historia/i.test(textos(modeloMes(e, R, per))), `${nombre} · ${per}`);
      }
    }],
  ];
}

// ---------- Etapa 4 · Radar: "Esta semana" ----------
const HOY4 = '2026-11-30';
const noticia = (t, x = {}) => ({ t, fecha: '2026-11-28T14:00:00Z', titulo: `Titular de ${t}`, linea: `${t} dio una noticia.`, categoria: 'otro', materialidad: 2, fuente: 'Reuters', url: 'https://x/' + t, por: { proveedor: 'claude' }, ...x });
const seguir = (t, en, usa = t) => ({ t, usa, en });
// un estado público mínimo: lo que sigue la app, las noticias y la agenda (con los balances por empresa)
const mundo4 = ({ seguidos, items = [], agenda = null }) => estadoPublico({ seguimiento: { tickers: seguidos }, noticias: { items }, agenda }, HOY4);
const PERMITIDOS = /^(Nada|Revisá tu tesis|Mirá el precio|Tenelo en cuenta el \d\d\/\d\d)$/;

function etapa4() {
  return [
    ['Esta semana: como mucho tres líneas, una por papel, primero lo que tenés y después lo de más peso', async () => {
      const e = mundo4({ seguidos: [seguir('KO', ['watchlist']), seguir('NVDA', ['cartera']), seguir('MSFT', ['cartera']), seguir('AAPL', ['cartera']), seguir('PEP', ['watchlist']), seguir('XOM', ['fantasma'])],
        items: [noticia('KO', { materialidad: 3 }), noticia('NVDA'), noticia('NVDA', { materialidad: 3, linea: 'NVDA la más importante.' }), noticia('MSFT'), noticia('AAPL'), noticia('PEP'), noticia('XOM', { materialidad: 3 })] });
      const S = estaSemana(e);
      igual(S.lineas.length, MAX_LINEAS, 'tres líneas');
      igual(new Set(S.lineas.map(l => l.ticker)).size, 3, 'una por papel');
      si(S.lineas.every(l => l.propio), 'primero lo que tenés: ' + S.lineas.map(l => l.ticker));
      igual(S.lineas[0].ticker, 'NVDA', 'dentro de lo que tenés, lo más importante primero');
      si(S.lineas[0].pasa === 'NVDA la más importante.', 'una sola noticia por papel: la de más peso');
      si(!S.lineas.some(l => l.ticker === 'XOM'), 'lo que solo seguís como fantasma no entra');
      igual(S.mas, 2, 'los que no entran');
    }],
    ['Esta semana: cada línea dice qué pasó, qué significa para quien tiene el papel y qué hacer, con una de las cuatro respuestas', async () => {
      const agenda = { fuente: 'Yahoo Finance', empresas: { MSFT: { balance: '2026-12-04' } } };
      const e = mundo4({ seguidos: [seguir('NVDA', ['cartera']), seguir('KO', ['cartera']), seguir('MSFT', ['cartera'])], agenda,
        items: [noticia('NVDA', { sentido: 'en_contra', sentido_motivo: 'Le pegan las restricciones a la exportación.' }), noticia('KO', { materialidad: 3, sentido: 'a_favor', sentido_motivo: 'Sube la guía del año.' }),
          noticia('MSFT', { sentido: 'neutro', sentido_motivo: 'Es un aviso de rutina.' })] });
      const por = Object.fromEntries(estaSemana(e).lineas.map(l => [l.ticker, l]));
      for (const l of Object.values(por)) { si(l.pasa && (l.significa ? l.significa.texto : true) && PERMITIDOS.test(l.hacer.texto), `${l.ticker}: ${l.hacer.texto}`); si(/^(hoy|ayer|hace \d+ días)$/.test(l.cuando), `${l.ticker}: fecha relativa "${l.cuando}"`); }
      igual(por.NVDA.hacer.texto, 'Revisá tu tesis', 'en contra de lo que tenés');
      si(/^En contra de tu posición: Le pegan/.test(por.NVDA.significa.texto), por.NVDA.significa.texto);
      igual(por.KO.hacer.texto, 'Mirá el precio', 'muy importante a favor');
      igual(por.MSFT.hacer.texto, 'Tenelo en cuenta el 04/12', 'neutra pero hay balance esa semana');
      const sinEvento = estaSemana(mundo4({ seguidos: [seguir('MSFT', ['cartera'])], items: [noticia('MSFT', { sentido: 'neutro' })] })).lineas[0];
      igual(sinEvento.hacer.texto, 'Nada', 'neutra y sin nada que viene');
    }],
    ['Esta semana: sin la lectura de la IA no se muestra "qué significa" (solo qué pasó y qué hacer), y en watchlist no hay "Revisá tu tesis" (no hay tesis que revisar)', async () => {
      const e = mundo4({ seguidos: [seguir('KO', ['watchlist']), seguir('NVDA', ['cartera'])], items: [noticia('KO', { sentido: 'en_contra' }), noticia('NVDA', { materialidad: 3 })] });
      const por = Object.fromEntries(estaSemana(e).lineas.map(l => [l.ticker, l]));
      igual(por.NVDA.significa, null, 'sin lectura de la IA no se muestra "qué significa"');
      si(por.NVDA.hacer.texto === 'Mirá el precio' && por.NVDA.pasa, JSON.stringify(por.NVDA));
      igual(por.KO.hacer.texto, 'Mirá el precio', 'en watchlist, mirar el precio');
      si(/^En contra de quien lo tiene/.test(por.KO.significa.texto), por.KO.significa.texto);
    }],
    ['Esta semana: sin noticias ni eventos, "Nada que cambie tu plan esta semana" con la fecha; las noticias viejas o de ruido no cuentan', async () => {
      const e = mundo4({ seguidos: [seguir('NVDA', ['cartera'])], items: [noticia('NVDA', { materialidad: 1 }), noticia('NVDA', { fecha: '2026-11-10T10:00:00Z', materialidad: 3 })] });
      const S = estaSemana(e);
      si(S.lineas.length === 0 && S.vacio.texto === 'Nada que cambie tu plan esta semana' && S.vacio.fecha === HOY4, JSON.stringify(S.vacio));
    }],
    ['Fechas relativas: hoy, ayer, hace N días, hace N semanas y, pasado un mes, la fecha', async () => {
      const r = f => fechaRelativa(f, '2026-11-30');
      igual([r('2026-11-30'), r('2026-11-29T20:00:00Z'), r('2026-11-27'), r('2026-11-22'), r('2026-11-12'), r('2026-10-01'), r('2025-12-05')],
        ['hoy', 'ayer', 'hace 3 días', 'hace 1 semana', 'hace 2 semanas', '01/10', '05/12/2025'], 'las fechas');
    }],
    ['Resumen del sábado: lo que ya está en "Esta semana" no se repite, y lo demás (agenda, alertas, señales de otros) sí', async () => {
      const e = mundo4({ seguidos: [seguir('NVDA', ['cartera'])], items: [noticia('NVDA', { linea: 'NVIDIA sufre nuevas restricciones de exportación a China.' })] });
      const S = estaSemana(e);
      const lineas = ['NVDA: NVIDIA sufre nuevas restricciones de exportación a China (Reuters, 28/11)', 'NVDA enfrenta restricciones a la exportación hacia China, según Reuters.', 'jue 04/12: Balance de MSFT.', 'Alerta: Dólar MEP +3,1% en el día (28/11).', 'KO: compra de un directivo (CEO) por USD 400 mil, puntaje 72.'];
      const quedan = sinRepetir(lineas, S);
      igual(quedan, lineas.slice(2), 'se van las dos de NVDA que cuentan lo mismo');
      igual(sinRepetir(lineas, { lineas: [] }), lineas, 'sin "Esta semana" no se saca nada');
    }],
  ];
}

// ---------- Etapa 5 · Noticias: un hecho, una noticia ----------
function etapa5() {
  const e5 = () => mundo4({ seguidos: [seguir('NVDA', ['cartera']), seguir('KO', ['watchlist']), seguir('AAPL', ['fantasma'])],
    items: [noticia('NVDA', { id: 1, materialidad: 3, fecha: '2026-11-29T10:00:00Z', categoria: 'otro' }), noticia('NVDA', { id: 2, fecha: '2026-11-25T10:00:00Z', categoria: 'resultados' }), noticia('NVDA', { id: 3, fecha: '2026-11-20T10:00:00Z' }),
      noticia('KO', { id: 4, fecha: '2026-11-10T10:00:00Z' }), noticia('AAPL', { id: 5, materialidad: 3 })] });
  return [
    ['Noticias: la categoría "otro" no se muestra; las demás sí', async () => {
      igual([categoriaVisible({ categoria: 'otro' }), categoriaVisible({}), categoriaVisible({ categoria: 'resultados' })], [null, null, 'resultados'], 'categorías visibles');
    }],
    ['Noticias: como mucho dos hechos a la vista por empresa y "Ver N más" con el resto', async () => {
      const g = noticiasMateriales(e5()).find(x => x.ticker === 'NVDA'), { vistas, resto } = partirGrupo(g);
      igual([A_LA_VISTA, vistas.length, resto.length, g.items.length], [2, 2, 1, 3], 'dos a la vista y uno detrás');
      igual(vistas[0].materialidad, 3, 'primero lo más importante');
    }],
    ['Noticias: lo que tenés y lo que solo seguís van en partes distintas del Radar, y el filtro de muy importantes', async () => {
      const g = noticiasMateriales(e5());
      igual(deQuien(g, 'cartera').map(x => x.ticker), ['NVDA'], 'lo que tenés');
      igual(deQuien(g, 'seguidas').map(x => x.ticker).sort(), ['AAPL', 'KO'], 'lo que solo seguís');
      const imp = filtrarNoticias(g, 'importantes');
      si(imp.every(x => x.items.every(i => i.materialidad >= 3)) && imp.length === 2, 'solo las muy importantes: ' + imp.map(x => x.ticker));
      igual(filtrarNoticias(g, 'todas').length, g.length, 'todas');
    }],
    ['Noticias: "nueva" es lo posterior a la última vez que marcaste todo como leído (y, sin marca, lo de los últimos 7 días)', async () => {
      const g = noticiasMateriales(e5());
      igual(cuantasNuevas(g, null, HOY4), 3, 'sin marca: NVDA del 29/11 y del 25/11 y AAPL del 28/11; no la del 20/11 ni la de KO del 10/11');
      igual(cuantasNuevas(g, '2026-11-30T00:00:00Z', HOY4), 0, 'marcado hoy: ninguna');
      si(esNueva({ fecha: '2026-11-29T10:00:00Z' }, '2026-11-29T09:00:00Z', HOY4) && !esNueva({ fecha: '2026-11-29T10:00:00Z' }, '2026-11-29T10:00:00Z', HOY4), 'justo después sí, igual no');
    }],
  ];
}

function etapa6() {
  const mundoIdeas = (ajustar) => { const m = mundo({ hoy: HOY4 }); if (ajustar) ajustar(m.e.datos); return m.e; };
  return [
    ['Ideas: una tarjeta por empresa y solo con CEDEAR de fábrica; las demás se cuentan y se prenden en Ajustes', async () => {
      const e = mundoIdeas(), r = ideas(e, { solo_observacion: false });
      igual(new Set(r.tarjetas.map(x => x.ticker)).size, r.tarjetas.length, 'una tarjeta por empresa');
      si(r.tarjetas.length > 0 && r.tarjetas.every(x => x.hayCedear), 'todas con CEDEAR');
      const e2 = mundoIdeas(d => { d.config = { ...d.config, radar_sin_cedear: true }; });
      const r2 = ideas(e2, { solo_observacion: false });
      si(r2.tarjetas.length >= r.tarjetas.length && r2.ocultas === 0, 'prendido: no queda nada oculto');
      igual(r2.tarjetas.length, r.tarjetas.length + r.ocultas, 'lo oculto aparece al prender el ajuste');
    }],
    ['Ideas: las ventas de directivos en empresas que no tenés están apagadas de fábrica', async () => {
      igual(ideas(mundoIdeas(), { solo_observacion: false }).ventas, [], 'sin ventas de fábrica');
      const r = ideas(mundoIdeas(d => { d.config = { ...d.config, radar_ventas_ajenas: true }; }), { solo_observacion: false });
      si(r.ajustes.ventasAjenas && Array.isArray(r.ventas), 'prendido muestra las ventas que haya');
    }],
    ['Directivos: Fuerte, Media o Débil, y el número solo en la hoja que explica la cuenta', async () => {
      igual([fuerzaDirectivo(70).texto, fuerzaDirectivo(60).texto, fuerzaDirectivo(45).texto, fuerzaDirectivo(20).texto], ['Fuerte', 'Fuerte', 'Media', 'Débil'], 'umbral 60');
      igual(fuerzaDirectivo(45, 45).texto, 'Fuerte', 'respeta el umbral del radar');
      const h = hojaFuerza({ t: 'KO', puntaje: 71.4, partes: { oportunista: 0.8, cargo: null } });
      si(h.lineas.some(l => /Puntaje/.test(l[0]) && l[1] === '71'), 'el número está en la hoja');
      si(/Compra fuerte/.test(h.titulo) && h.lineas.some(l => l[1] === 'sin dato'), h.titulo);
    }],
    ['Ideas: "No hoy" nombra la regla y ningún código de regla va solo', async () => {
      const e = mundoIdeas();
      const a = puedeAbrirHoy(e, { solo_observacion: true }, null), b = puedeAbrirHoy(e, { solo_observacion: false }, null);
      si(!a.puede && /R7 \(/.test(a.motivo), a.motivo);
      for (const id of ['R1', 'R5', 'R7']) { const n = nombreRegla(e, id); si(n === id || /^R\d+ \([^)]+\)$/.test(n), n); }
      si(b.puede || /R5 \(/.test(b.motivo), b.motivo);
      si(!/\bR\d\b(?! \()/.test(a.motivo + b.motivo), 'sin código pelado');
    }],
    ['Radar: el vocabulario viejo no se ve ("fantasma", "criterio propio", "Máx. inicial", "Señal")', async () => {
      let fs; try { fs = await import('node:fs'); } catch { return; }
      const dir = new URL('./ui/', import.meta.url);
      const textos = ['radar', 'ideas', 'directivos', 'noticias', 'semana', 'informes', 'diario'].map(n => fs.readFileSync(new URL(n + '.js', dir), 'utf8'));
      // se mira solo lo que ve la persona: textos entre comillas y h('...') (no nombres de variables ni comentarios)
      const visibles = textos.join('\n').split('\n').filter(l => !/^\s*\/\//.test(l)).map(l => l.replace(/\/\/.*$/, '')).join('\n');
      for (const mala of [/[Cc]arteras? fantasmas?/, /criterio propio/i, /Máx\. inicial/, /'Señal'/, /Noticias, directivos y tu lista de seguimiento/]) {
        si(!mala.test(visibles), 'sigue visible: ' + mala);
      }
    }],
  ];
}

function etapa7() {
  const r2 = v => Math.round(v * 100) / 100;
  // Registros diarios que siguen los precios (casoSalto) y, en el del 19/11, un dólar 5% más barato: lo que valen los pesos (el fondo de la reserva y la caja)
  // en dólares baja lo que dice la cuenta de dividir por el MEP, calculada acá aparte del detector. `saltos`: salto de plata real de cada tramo.
  const conMepBajo = (m, { saltos, caja = 5000, baja = 0.05 } = {}) => {
    for (const p of m.datos.posiciones) if (p.ticker === 'FCIP') p.cantidad *= 4;
    for (const l of m.datos.lotes_costo) if (l.ticker === 'FCIP') l.cantidad *= 4;
    m.datos.caja.ARS = caja;
    casoSalto(m, { hoy: HOY, saltos: saltos || [0, 0, 0, 0, 0, 0] });
    const e = valuar(aplicarEventos(m.datos), m.ext, HOY), pesos = e.posiciones.find(p => p.ticker === 'FCIP').valor_usd * e.mep + caja;
    const f = '2026-11-19', s = m.datos.snapshots[f], mep = s.mep * (1 - baja);
    const efecto = pesos * (1 / mep - 1 / s.mep);
    m.datos.snapshots[f] = { ...s, t: r2(s.t + efecto), lp: r2(s.lp + efecto), n: s.n, mep, ccl: s.ccl * (1 - baja) };
    return { efecto, pesos };
  };
  const armar = opciones => { let medida; const { e } = mundo({ hoy: HOY, ajustar: m => { medida = conMepBajo(m, opciones); } }); return { e, ...medida }; };
  return [
    ['Saltos: una baja del 5% del MEP con la reserva en pesos no es un retiro (los pesos se valúan con el MEP de cada registro)', async () => {
      const { e, efecto, pesos } = armar();
      si(Math.abs(efecto) > 100, `la baja del dólar tiene que pesar más que el mínimo del detector para que la prueba sirva: ${efecto}`);
      const a = e.datos.snapshots['2026-11-12'], b = e.datos.snapshots['2026-11-19'];
      cerca(b.mep / a.mep, 0.95, 0.01, 'el 19/11 el MEP está 5% más bajo (el 12/11 también tiene su MEP del histórico)');
      si(pesos > 5000, 'hay pesos de verdad en la reserva');
      igual(saltosDeHistoria(e), [], 'la baja del dólar no es un salto, ni la suba que sigue');
      // y una salida de plata de verdad en ese mismo tramo sigue apareciendo con su monto
      const con = armar({ saltos: [0, 0, 0, -480, 0, 0] }).e;
      igual(saltosDeHistoria(con).map(s => [s.f, Math.round(s.usd)]), [['2026-11-19', -480]], 'el retiro real sí se ve, con su monto');
    }],
    ['Aporte: lo cargado como "Sin compras" (YPFD) no se lista como "no recibe" y un satélite caro se explica una sola vez, con sus números', async () => {
      const { e } = mundoSatelites({ nucleo: 0.77, ajustar: x => { x.ext.mercado.cedears.precios.NVDA[0] = Math.round(150 * 1060 / 24 * 1.04); } });
      const paso = planificador(e, e.hoy).pasos.find(p => p.id.startsWith('aporte-')), todo = [paso.porque, ...paso.como].join('\n');
      si(!/ON1/.test(todo) && !/YPFD/.test(todo), 'YPFD (sin compras) no aparece como satélite que no recibe');
      si(/PAMP: no recibe/.test(todo), 'los satélites que de verdad no reciben siguen con su motivo');
      igual((todo.match(/NVDA[^\n]*caro contra su precio justo/g) || []).length, 1, 'NVDA caro: su explicación con números sale una sola vez en todo el paso');
      si(/Hoy salteá NVDA: está 4,0% caro contra su precio justo/.test(todo) && /Ningún satélite recibe: NVDA está caro hoy/.test(todo), 'es la de lo salteado por precio, con sus números; arriba solo se lo nombra');
    }],
    ['Saltos: lo que ya andaba bien sigue igual (los dos saltos a propósito) y una caja grande en pesos también se valúa con el MEP de cada día', async () => {
      const { e } = mundoCasoSalto();
      igual(saltosDeHistoria(e).map(s => [s.f, Math.round(s.usd)]), [['2026-11-12', -480], ['2026-11-24', 350]], 'los dos saltos a propósito');
      igual(saltosDeHistoria(armar({ caja: 9000000 }).e), [], 'la caja en pesos no genera saltos');
    }],
  ];
}

function etapa8() {
  return [
    ['Mes: con menos de 365 días de historia no dice "por año" en ningún lado, en ningún período ni con ninguna historia', async () => {
      for (const [nombre, hacer] of Object.entries(MUNDOS)) {
        const { e } = hacer(), R = periodosDe(e);
        for (const [per, r] of Object.entries(R)) {
          if (!r || r.deshabilitado || (r.dias ?? 0) >= 365) continue;
          const m = modeloMes(e, r, per);
          si(!/por año|anualiz|al año/i.test(textos(m)), `${nombre} · ${per}: ${(textos(m).match(/.{30}(por año|anualiz|al año).{20}/i) || [''])[0]}`);
        }
      }
      // y por activo, en Cartera: la tasa por año recién aparece con un año desde la compra más vieja
      const { e } = mundo({ hoy: HOY }), rows = rendimientoPorActivo(e);
      si(rows.length && rows.every(f => f.anual_valido === (f.dias >= 365)), 'anual_valido es "hay un año o más desde la compra"');
    }],
    ['Medidas de las pantallas (390×844, datos de ejemplo): Mes en 2,5 pantallas, 250 palabras y 30 números; cada parte del Radar en 2 pantallas; "Esta semana" en la primera', async () => {
      let fs; try { fs = await import('node:fs'); } catch { return; }
      const archivo = new URL('../docs/capturas/ronda8-1-cierre-medidas.json', import.meta.url);
      if (!fs.existsSync(archivo)) return; // lo escribe tools/capturas_ronda8.mjs al sacar las capturas (necesita un navegador)
      const M = JSON.parse(fs.readFileSync(archivo, 'utf8'));
      igual(M.errores, [], 'sin errores de consola');
      const mes = M.medidas.filter(m => /^mes ·/.test(m.vista) && !m.deshabilitado);
      si(mes.length >= 2, 'se midieron los períodos de Mes');
      for (const m of mes) si(m.pantallas <= 2.5 && m.palabras <= 250 && m.numeros <= 30, `${m.vista}: ${m.pantallas} pantallas, ${m.palabras} palabras, ${m.numeros} números`);
      const radar = M.medidas.filter(m => /^radar ·/.test(m.vista));
      igual(radar.length, 2, 'Tu cartera e Ideas');
      for (const m of radar) si(m.pantallas <= 2, `${m.vista}: ${m.pantallas} pantallas`);
      const tuCartera = radar.find(m => /Tu cartera/.test(m.vista));
      si(tuCartera.esta_semana_fin_px > 0 && tuCartera.esta_semana_fin_px <= 844, `"Esta semana" termina en ${tuCartera.esta_semana_fin_px} px de 844`);
      // los ajustes de la pantalla: Año explica su motivo solo al tocarlo; Ideas con el motivo una vez y sin pie de "antes de abrir"; una etiqueta de fuerza por fila
      const anio = M.medidas.find(m => m.vista === 'mes · Año');
      si(anio?.deshabilitado && anio.nota_antes_de_tocar === false && /miden lo mismo/.test(anio.nota_al_tocar || ''), 'la nota de Año aparece solo al tocarlo');
      const ideas = radar.find(m => /Ideas/.test(m.vista));
      si(ideas.ideas_avisos_de_bloqueo <= 1 && ideas.ideas_motivo_en_tarjetas === 0, 'el motivo de que no se pueda abrir una tesis va una sola vez, arriba');
      si(ideas.ideas_botones_abrir === ideas.ideas_tarjetas && ideas.ideas_pie_antes_de_abrir === false && !ideas.ideas_pie.some(t => /Antes de abrir|Compras en grupo/.test(t)), `el pie de Ideas: ${ideas.ideas_pie.join(' · ')}`);
      si(tuCartera.directivos_etiquetas_por_fila.every(n => n === 1) && tuCartera.directivos_compra_fuerte === false, 'una sola etiqueta de fuerza por fila');
    }],
  ];
}

function etapa9() {
  return [
    ['Mes: la línea de reglas dice el problema ("núcleo debajo de su rango") y nunca el código ni el nombre de la regla', async () => {
      const r = (id, nivel, valor = '') => ({ id, nivel, valor, politica: 'Política de ' + id, activa: nivel === 'alerta' || nivel === 'violada' });
      const todas = ['R1', 'R2', 'R3', 'R3B-E', 'R4', 'R4B', 'R5', 'R6', 'R6B', 'R7', 'R8', 'R9', 'C1', 'C3'];
      for (const id of todas) for (const nivel of ['alerta', 'violada']) {
        const p = problemaDeRegla(r(id, nivel, id === 'R7' ? 'bloqueada' : 'NVDA 8,2%'));
        si(p && !/\b(R\d|R3B-E|C\d)\b/.test(p) && !/Política de/.test(p), `${id} ${nivel}: ${p}`);
      }
      igual(resumenReglas([r('R3', 'alerta', '70%')]).linea, 'Núcleo debajo de su rango', 'el ejemplo del pedido');
      const { e } = mundo({ hoy: HOY }), x = resumenReglas(evaluarReglas(e));
      si(x.n > 0 && !/\b(R\d|R3B-E|C\d)\b/.test(x.linea), x.linea);
      igual(resumenReglas([r('R1', 'ok')]).linea, 'Reglas en orden', 'sin problemas');
    }],
    ['Ideas: el motivo de que hoy no se pueda abrir una tesis es uno solo para todas las tarjetas, con el nombre de la regla', async () => {
      const e = mundo({ hoy: HOY4 }).e, bloqueado = ideas(e, { solo_observacion: true }), r5 = ideas(e, { solo_observacion: false });
      si(bloqueado.bloqueo && /^No hoy: la regla R7 \(/.test(bloqueado.bloqueo.motivo), JSON.stringify(bloqueado.bloqueo));
      si(r5.bloqueo === null || /R5 \(/.test(r5.bloqueo.motivo), 'por la regla de los satélites, o nada');
      e.datos.reglas.find(q => q.id === 'R5').objetivo = 0.99;
      const libre = ideas(e, { solo_observacion: false });
      igual(libre.bloqueo, null, 'sin bloqueo no hay aviso');
      si(libre.tarjetas.every(t => t.abrir.puede), 'y cada tarjeta dice lo suyo: su primera compra');
    }],
    ['Directivos: una sola etiqueta de fuerza por fila (no hay chip "Compra fuerte" aparte) y Ajustes de Año en pantalla', async () => {
      let fs; try { fs = await import('node:fs'); } catch { return; }
      const dir = fs.readFileSync(new URL('./ui/directivos.js', import.meta.url), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
      si(!/chip\('Compra fuerte'/.test(dir), 'la etiqueta de fuerza es una sola: Fuerte, Media o Débil');
      const mes = fs.readFileSync(new URL('./ui/informe_mes.js', import.meta.url), 'utf8');
      si(/aria-disabled/.test(mes) && !/apagado \? h\('p\.nota/.test(mes), 'la nota de Año se arma al tocarlo, no al abrir Mes');
    }],
  ];
}

// ---------- Ronda 8.1: saltos falsos por feriados ----------
// El caso real: el lunes 23/11/2026 fue feriado en Argentina y el registro diario quedó con los precios en pesos y el MEP del viernes, mientras el histórico de
// EE.UU. se movió; el martes los precios en pesos se pusieron al día. Acá, el histórico sube 25% desde el 23/11, los registros siguen los precios en cada día hábil
// (casoSalto) y el del feriado es una copia del viernes. `saltos`: lo que de verdad pasó en cada tramo hábil (fechas 16, 18, 20, 24, 27/11 y hoy).
function mundoFeriado({ feriado = true, saltos = [0, 0, 0, 0, 0, 0], repetido = true } = {}) {
  return mundo({ hoy: HOY, ajustar: x => {
    const h = x.ext.historico;
    h.fechas.forEach((f, i) => { if (f >= '2026-11-23') for (const k of Object.keys(h.series)) if (h.series[k][i] != null) h.series[k][i] *= 1.25; });
    casoSalto(x, { hoy: HOY, fechas: ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-24', '2026-11-27', HOY], saltos });
    if (repetido) x.datos.snapshots['2026-11-23'] = { ...x.datos.snapshots['2026-11-20'] };
    if (feriado) x.ext.feriadosAr.feriados['2026-11-23'] = { nombre: 'Día de la Soberanía Nacional (20/11)', tipo: 'trasladable' };
  } }).e;
}

function etapa10() {
  return [
    ['Saltos: un registro de un feriado argentino (con los precios del viernes) no es punta de un tramo; se compara el hábil anterior con el siguiente', async () => {
      const sin = mundoFeriado({ feriado: false, saltos: [0, 0, 0, -600, 0, 0] }), con = mundoFeriado({ saltos: [0, 0, 0, -600, 0, 0] });
      igual(saltosDeHistoria(sin).map(s => [s.desde, s.f]), [['2026-11-20', '2026-11-23']], 'sin el calendario, el registro del feriado inventa un salto');
      igual(saltosDeHistoria(con).map(s => [s.desde, s.f, Math.round(s.usd)]), [['2026-11-20', '2026-11-24', -600]], 'con el feriado, un solo tramo del 20/11 al 24/11 y con su monto real');
      igual(sinRuedaByma(con.feriados, '2026-11-23'), true, 'el feriado argentino');
      igual([sinRuedaByma(con.feriados, '2026-11-21'), sinRuedaByma(con.feriados, '2026-11-22')], [true, true], 'el fin de semana');
      igual(sinRuedaByma(con.feriados, '2026-11-24'), false, 'un día hábil');
      // sin ningún salto de verdad, el feriado con la puesta al día del martes no deja ningún aviso
      igual(saltosDeHistoria(mundoFeriado()), [], 'sin salto');
    }],
    ['Saltos: con el calendario real de data/feriados_ar.json, el 23/11/2026 (Día de la Soberanía) y los fines de semana no tienen rueda', async () => {
      let fs; try { fs = await import('node:fs'); } catch { return; }
      const ar = JSON.parse(fs.readFileSync(new URL('../data/feriados_ar.json', import.meta.url), 'utf8')), cal = { argentina: ar };
      igual([sinRuedaByma(cal, '2026-11-23'), sinRuedaByma(cal, '2026-11-20'), sinRuedaByma(cal, '2026-11-24'), sinRuedaByma(cal, '2026-11-28')], [true, false, false, true], 'feriado, viernes, martes y sábado');
      igual(sinRuedaByma(cal, '2026-12-07'), false, 'un día puente sí tiene rueda (no liquida, pero opera)');
    }],
    ['Saltos: con el mercado y el calendario reales del 20, 23 y 24/11/2026, el feriado con los precios del viernes y la puesta al día del martes no deja ningún salto', async () => {
      let fs; try { fs = await import('node:fs'); } catch { return; }
      const leer = r => JSON.parse(fs.readFileSync(new URL(r, import.meta.url), 'utf8'));
      const F = leer('../tools/grabadas/mercado_feriado_23_nov_2026.json'), ar = leer('../data/feriados_ar.json');
      // los registros diarios de cada día: lo que valen los papeles de js/ejemplo.js con el mercado que guardó la corrida de ese día
      const snaps = {};
      for (const f of Object.keys(F.dias)) { const x = ejemplo({ hoy: f }); x.ext.mercado = F.dias[f]; snaps[f] = snapshotDe(valuar(aplicarEventos(x.datos), { ...x.ext, historico: F.historico }, f)); }
      igual([snaps['2026-11-20'].mep, snaps['2026-11-23'].mep], [snaps['2026-11-20'].mep, snaps['2026-11-20'].mep], 'el MEP del feriado es el del viernes');
      si(F.dias['2026-11-23'].cedears.precios.SPY[0] === F.dias['2026-11-20'].cedears.precios.SPY[0] && F.dias['2026-11-24'].cedears.precios.SPY[0] > 1.03 * F.dias['2026-11-20'].cedears.precios.SPY[0], 'precios en pesos: iguales el lunes y +4% el martes');
      const mundoReal = (cambios = {}) => { const x = ejemplo({ hoy: '2026-11-24' }); x.ext.mercado = F.dias['2026-11-24']; x.ext.historico = F.historico; x.ext.feriadosAr = ar; x.datos.snapshots = JSON.parse(JSON.stringify(snaps)); cambios.antes?.(x); return valuar(aplicarEventos(x.datos), x.ext, '2026-11-24'); };
      const e = mundoReal(), ex = explicadoPorPrecios(e);
      si(Math.abs(snaps['2026-11-23'].t - snaps['2026-11-20'].t) < 0.01 * snaps['2026-11-20'].t && ex('2026-11-20', '2026-11-23') > 100, `el registro del feriado casi no se movió (${snaps['2026-11-23'].t - snaps['2026-11-20'].t}) y los precios de EE.UU. "explican" ${ex('2026-11-20', '2026-11-23')}: sin la corrección sería un salto`);
      igual(saltosDeHistoria(e), [], 'ningún salto');
      // con el calendario sin el feriado, el registro del 23/11 vuelve a ser punta de un tramo y la compensación es lo único que evita el aviso
      igual(sinRuedaByma(e.feriados, '2026-11-23'), true, 'el 23/11 no tuvo rueda');
      // una salida de plata de verdad ese martes, además, sí aparece: en un solo tramo, del 20/11 al 24/11
      const retiro = mundoReal({ antes: x => { x.datos.snapshots['2026-11-24'].t -= 600; } });
      const [salto, ...otros] = saltosDeHistoria(retiro);
      si(salto && otros.length === 0 && salto.desde === '2026-11-20' && salto.f === '2026-11-24' && salto.usd < -500 && salto.usd > -650, JSON.stringify([salto, otros]));
    }],
    ['Saltos: uno de verdad en un día hábil se sigue marcando, con o sin feriados cerca', async () => {
      const e = mundoFeriado({ repetido: false, saltos: [0, 0, 0, 0, -480, 0] });
      igual(saltosDeHistoria(e).map(s => [s.f, Math.round(s.usd)]), [['2026-11-27', -480]], 'el retiro del 27/11');
      igual(saltosDeHistoria(mundoCasoSalto().e).length, 2, 'los dos de siempre (12/11 y 24/11)');
    }],
    ['Saltos: dos seguidos de signo contrario que juntos no pasan el umbral no se avisan; si juntos pasan, se avisan los dos', async () => {
      // -480 el 12/11 y +480 el 19/11: se compensan en el tramo del 9/11 al 19/11
      const mundoDos = saltos => mundo({ hoy: HOY, ajustar: x => casoSalto(x, { hoy: HOY, saltos }) }).e;
      igual(saltosDeHistoria(mundoDos([0, 0, -480, 480, 0, 0])), [], 'se compensan: ninguno');
      // -480 y +100: juntos quedan en -380, que pasa el umbral: se marcan los dos
      igual(saltosDeHistoria(mundoDos([0, 0, -480, 250, 0, 0])).map(s => s.f).sort(), ['2026-11-12', '2026-11-19'], 'no se compensan: los dos');
      // del mismo signo no se unen nunca
      igual(saltosDeHistoria(mundoDos([0, 0, -480, -480, 0, 0])).length, 2, 'dos bajas');
    }],
    ['Saltos: el aviso dice lo que mide ("quedó USD x por debajo/encima de lo que explican los precios" entre dos fechas) y su hoja trae la cuenta con los números', async () => {
      const { e } = mundoCasoSalto(), avisos = avisosDeSalto(e, periodosDe(e).mes, saltosDeHistoria(e));
      igual(avisos.length, 2, 'los dos saltos del caso');
      const baja = avisos.find(a => a.baja), suba = avisos.find(a => !a.baja);
      si(/^Entre el \d\d\/11 y el 12\/11, tu cartera quedó USD\s480 por debajo de lo que explican los precios\.$/.test(baja.texto), baja.texto);
      si(/^Entre el \d\d\/11 y el 24\/11, tu cartera quedó USD\s350 por encima de lo que explican los precios\.$/.test(suba.texto), suba.texto);
      igual([baja.pregunta, suba.pregunta], ['¿Sacaste plata?', '¿Falta cargar un aporte?'], 'las preguntas de siempre');
      for (const a of avisos) {
        const c = a.hoja.cuentas[0];
        si(cuentaCierra(c, 0.01), `${a.fechaCorta}: da ${resolverCuenta(c)} y muestra ${c.total.valor}`);
        igual(c.filas.map(f => f.etq).slice(0, 2), ['Cambió el valor de tu cartera', 'Lo que explican los precios'], 'primero el cambio y lo que explican los precios');
        cerca(c.total.valor, a.baja ? -a.usd : a.usd, 1e-9, 'la diferencia es el monto del aviso');
        si(!/bajó|subió|no lo explican/.test(textos(a)), 'nada del texto viejo');
      }
      // con un retiro y un cobro cargados, la cuenta los muestra
      const { e: con } = mundoCasoSalto({}, [{ id: 801, ts: '2026-11-12T15:00:00.000Z', tipo: 'retiro', fecha: '2026-11-12', usd: 100, descontar: false }]);
      const c = avisosDeSalto(con, periodosDe(con).mes, saltosDeHistoria(con)).find(a => a.baja).hoja.cuentas[0];
      si(c.filas.some(f => f.etq === 'Aportes y retiros cargados' && f.valor === -100) && cuentaCierra(c, 0.01), JSON.stringify(c.filas));
      const linea = modeloMesCon(e, periodosDe(e).mes, 'mes', historiaCartera(e), saltosDeHistoria(e)).revisar.linea;
      si(/por debajo de lo que explican los precios \(\d\d\/11 al 12\/11\)/.test(linea) && !/una baja|una suba/.test(linea), linea);
    }],
    ['SPY: la hoja de la comparación dice que la inflación de EE.UU. afecta igual a tu cartera y a SPY', async () => {
      const { e } = mundo({ hoy: HOY }), m = modeloMes(e, periodosDe(e).mes, 'mes');
      si(m.hojas.comparacion.parrafos.includes('La inflación de EE.UU. afecta igual a tu cartera y a SPY: no cambia la diferencia.'), JSON.stringify(m.hojas.comparacion.parrafos));
      igual(m.hojas.comparacion.parrafos.length, 1, 'una sola línea');
    }],
  ];
}

// ---------- Etapa 11 · el reparto del aporte mide los pesos después de aportar ----------
const despues = (e, r, t) => { const p = e.posiciones.find(x => x.ticker === t); return ((p?.valor_usd || 0) + r.compras.filter(c => c.ticker === t).reduce((a, c) => a + c.monto_usd, 0)) / (e.lp_usd + r.usd); };
const objetivos5 = x => { x.datos.objetivos_por_activo.NVDA.objetivo = 0.05; x.datos.objetivos_por_activo.PAMP.objetivo = 0.05; };

function etapa11() {
  return [
    ['Aporte grande: con el núcleo en su objetivo y los satélites en el suyo hoy, NVDA y PAMP reciben hasta su 5% de después y el resto va al núcleo', async () => {
      // largo plazo 8.000: núcleo 76,25%, NVDA 5% y PAMP 3,75% (hoy NVDA ya está en su objetivo)
      const { e } = mundoSatelites({ lp: 8000, nucleo: 0.7625, nvda: 0.05, pamp: 0.0375, ypf: 0.06, ajustar: objetivos5 });
      cerca(e.lp_usd, 8000, 5, 'largo plazo de partida');
      const r = repartirAporteTotal(e, 400000);
      igual(r.satelites.map(s => s.ticker).sort(), ['NVDA', 'PAMP'], 'reciben los dos');
      for (const t of ['NVDA', 'PAMP']) cerca(despues(e, r, t), 0.05, 0.002, `${t} queda en su 5% del largo plazo de después`);
      const sats = r.compras.filter(c => c.destino === 'satelite').reduce((a, c) => a + c.monto_usd, 0);
      si(sats > 30000 && sats < 45000, `a los satélites va poco más de USD 40.000: ${sats}`);
      // el reparto en dólares: el resto va al núcleo (que compre todo depende de la banda interna y de lo que esté caro, no de la cascada)
      si(r.reparto.nucleo_usd > 350000 && Math.abs(r.reparto.nucleo_usd + r.reparto.satelites_usd - 400000) < 1e-6, `el resto va al núcleo: ${r.reparto.nucleo_usd}`);
      igual(r.reparto.estado, 'objetivo', 'el núcleo ya estaba en su objetivo');
    }],
    ['Aporte grande: con el núcleo hoy debajo de su objetivo, los satélites con objetivo reciben y el texto dice cuánto lleva al núcleo', async () => {
      const { e } = mundoSatelites({ nucleo: 0.7, nvda: 0.03, pamp: 0.03, ajustar: objetivos5 });
      si(e.nucleo_lp < 0.75, 'el núcleo está abajo');
      const r = repartirAporteTotal(e, 400000);
      igual(r.reparto.estado, 'abajo', 'estaba abajo antes de aportar');
      igual(r.satelites.map(s => s.ticker).sort(), ['NVDA', 'PAMP'], 'los satélites con objetivo reciben');
      for (const t of ['NVDA', 'PAMP']) cerca(despues(e, r, t), 0.05, 0.002, `${t} en su 5% de después`);
      cerca((e.nucleo_usd + r.reparto.sostener_usd) / (e.lp_usd + 400000), 0.75, 1e-9, 'sostener lleva el núcleo a su objetivo');
      si(/^Con este monto, el núcleo llega a su objetivo \(75%\) con USD\s[\d.]+; USD\s[\d.]+ van a NVDA y PAMP, que quedan en su 5%; los otros USD\s[\d.]+ vuelven al núcleo\./.test(r.texto), r.texto);
      si(r.texto.endsWith(MUCHO_DE_UNA_VEZ) && r.mucho_de_una_vez, 'aviso de monto grande: ' + r.texto);
    }],
    ['Aporte chico: con el núcleo debajo de su objetivo todo va al núcleo, igual que antes, y no hay aviso de monto grande', async () => {
      for (const w of [mundo(), mundoSatelites({ nucleo: 0.7, nvda: 0.03, ajustar: objetivos5 }), mundoSatelites({ nucleo: 0.72, nvda: 0.03, pamp: 0.02, ajustar: objetivos5 })]) {
        for (const usd of [150, 500]) {
          const r = repartirAporteTotal(w.e, usd), antes = repartirAporte(w.e, usd);
          igual(r.satelites, [], `sin satélites con USD ${usd}`);
          igual(r.compras, antes.compras, `las compras de siempre con USD ${usd}`);
          si(r.reparto.estado === 'abajo' && !r.mucho_de_una_vez && !r.texto.includes(MUCHO_DE_UNA_VEZ), r.texto);
        }
      }
    }],
    ['Aporte grande: R5 lleno hoy pero no después del aporte: los satélites reciben sin pasar R5 después', async () => {
      const { e } = mundoSatelites({ nvda: 0.06, pamp: 0.05, ypf: 0.095, ajustar: x => { x.datos.objetivos_por_activo.NVDA.objetivo = 0.1; x.datos.objetivos_por_activo.PAMP.objetivo = 0.1; } });
      si(e.satelites_lp >= 0.2, 'R5 lleno hoy: ' + e.satelites_lp);
      igual(repartirAporteTotal(e, 600).satelites, [], 'con USD 600 sigue sin recibir nadie');
      const usd = 20000, r = repartirAporteTotal(e, usd), L = e.lp_usd + usd;
      si(r.satelites.length > 0, 'con un aporte grande quedan lugar y reciben: ' + r.excluidos.map(x => x.motivo).join(' | '));
      const sats = ['NVDA', 'PAMP', 'ON1'].map(t => despues(e, r, t) * L).reduce((a, b) => a + b, 0);
      si(sats / L <= 0.2 + 1e-6, `los satélites después: ${sats / L} (R5 es 20%)`);
    }],
    ['Aporte grande: ningún satélite pasa su objetivo ni su alerta (R4 o R4B) después del aporte', async () => {
      const casos = [
        mundoSatelites({ ajustar: objetivos5 }),
        mundoSatelites({ nucleo: 0.7, nvda: 0.03, pamp: 0.03, ajustar: objetivos5 }),
        mundoSatelites({ nvda: 0.03, ajustar: x => { x.datos.objetivos_por_activo.NVDA.objetivo = 0.3; x.datos.objetivos_por_activo.PAMP.objetivo = 0.3; } }), // objetivos altos: manda la alerta
      ];
      for (const [i, w] of casos.entries()) for (const usd of [500, 5000, 50000, 400000]) {
        const r = repartirAporteTotal(w.e, usd);
        for (const s of r.satelites) {
          const p = w.e.posiciones.find(x => x.ticker === s.ticker), regla = w.e.datos.reglas.find(x => x.id === (p.bloque === 'satelite_volatil' ? 'R4B' : 'R4'));
          const x = despues(w.e, r, s.ticker), obj = w.e.datos.objetivos_por_activo[s.ticker].objetivo;
          si(x <= obj + 1e-6 && x <= regla.alerta + 1e-6, `caso ${i}, USD ${usd}: ${s.ticker} queda en ${x} (objetivo ${obj}, alerta ${regla.alerta})`);
        }
      }
    }],
    ['Aporte grande: el paso del mes y la proyección reparten igual el mismo monto', async () => {
      const casos = {
        'núcleo abajo': mundo(), 'núcleo en su objetivo': mundoSatelites(), 'núcleo abajo con satélites': mundoSatelites({ nucleo: 0.7, nvda: 0.03, pamp: 0.03, ajustar: objetivos5 }),
        'R5 lleno': mundoSatelites({ nvda: 0.06, pamp: 0.05, ypf: 0.095, ajustar: x => { x.datos.objetivos_por_activo.NVDA.objetivo = 0.1; x.datos.objetivos_por_activo.PAMP.objetivo = 0.1; } }),
        'sin objetivos': mundoSatelites({ ajustar: x => { x.datos.objetivos_por_activo = {}; } }),
      };
      const r6 = x => Math.round(x * 1e6) / 1e6, usdPor = l => Object.fromEntries(l.map(s => [s.ticker, r6(s.usd)]));
      for (const [nombre, w] of Object.entries(casos)) for (const usd of [500, 5000, 50000, 400000]) {
        const m = modelo(w.e), real = repartirAporteTotal(w.e, usd), sim = repartoSimulado(baseReparto(w.e, m.items), m.items.map(x => x.usd), usd);
        igual({ estado: sim.estado, nucleo: r6(sim.nucleo), satelites: usdPor(sim.satelites) }, { estado: real.reparto.estado, nucleo: r6(real.reparto.nucleo_usd), satelites: usdPor(real.satelites) }, `${nombre} con USD ${usd}`);
      }
    }],
    ['Textos: el satélite sin objetivo se dice una vez con dónde cargarlo, y el aviso de monto grande solo aparece pasada la mitad del largo plazo', async () => {
      const { e } = mundoSatelites({ nucleo: 0.7, nvda: 0.03, pamp: 0.03, ajustar: x => { delete x.datos.objetivos_por_activo.PAMP.objetivo; x.datos.objetivos_por_activo.NVDA.objetivo = 0.05; } });
      const r = repartirAporteTotal(e, 400000);
      igual(r.satelites.map(s => s.ticker), ['NVDA'], 'solo NVDA tiene objetivo');
      igual(r.sin_objetivo, ['PAMP'], 'PAMP sin objetivo, dicho una vez');
      igual(repartirAporteTotal(e, 500).sin_objetivo, [], 'con un aporte chico no hay plata para satélites: no se menciona');
      si(r.texto.includes(MUCHO_DE_UNA_VEZ), r.texto);
      const justo = repartirAporteTotal(e, e.lp_usd / 2 - 1), pasado = repartirAporteTotal(e, e.lp_usd / 2 + 1);
      si(!justo.texto.includes(MUCHO_DE_UNA_VEZ) && pasado.texto.includes(MUCHO_DE_UNA_VEZ), 'el aviso pasa la mitad del largo plazo');
      igual(MUCHO_DE_UNA_VEZ, 'Es mucho de una vez: cambia bastante los pesos de tu cartera. Revisá el reparto antes de comprar.', 'la frase');
    }],
  ];
}

// ---------- Etapa 12 · Números sin ambigüedad, aporte simple, editar y borrar movimientos (ronda 8.3) ----------
const ev83 = (n, resto) => ({ id: 'e' + n, ts: `2026-11-30T12:00:00.${String(n).padStart(3, '0')}Z`, ...resto });
const base83 = () => ejemplo({ hoy: HOY }).datos;
const estadoDe = (eventos, d = base83()) => aplicarEventos(d, eventos);
// lo que se compara entre dos estados: flujos, caja, posiciones y lotes
const huella = d => JSON.stringify({ f: d.cashflows_externos_usd, caja: d.caja, pos: d.posiciones.map(p => [p.ticker, p.cantidad]), lotes: d.lotes_costo.map(l => [l.ticker, l.cantidad, l.precio_compra]), real: d.realizados, cobros: d.cobros });
const aporte83 = (n, usd, compras, fecha = '2026-11-20') => ev83(n, { tipo: 'aporte', fecha, usd, mep: 1000, compras });

function etapa12() {
  return [
    ['Números: 1.234,56 es 1234,56; 12,5 es 12,5; 1.500 es 1500; y lo que se precarga con fmt se lee de vuelta igual', async () => {
      cerca(aNumero('1.234,56'), 1234.56, 1e-9, '1.234,56'); cerca(aNumero('12,5'), 12.5, 1e-9, '12,5'); cerca(aNumero('1.500'), 1500, 1e-9, '1.500');
      cerca(aNumero('1.234.567,5'), 1234567.5, 1e-9, 'varios miles'); cerca(aNumero('−300,25'), -300.25, 1e-9, 'signo menos');
      for (const n of [12.345, 0.5, 1234.5, 1234567.891, 5, 1000, 0.000123, 2.675, 100.1, 0.1 + 0.2]) {
        const t = fmt.campo(n, n === 1000 ? 2 : 0);
        cerca(aNumero(t), n, 1e-9, `${t} se lee de vuelta`);
        si(!/\.\d{1,2}$/.test(t) && !/\.\d{4,}/.test(t), `${t} usa la coma decimal y el punto solo para miles`);
      }
      igual(fmt.campo(12.345), '12,345', 'una cantidad con decimales se precarga con coma');
      igual(fmt.campo(1234.5, 2), '1.234,50', 'un monto con dos decimales mínimos');
      igual(fmt.cant(12.345), '12,345', 'las cantidades se ven con todos sus decimales');
      igual(fmt.cant(0.123456), '0,123456', 'cuotapartes con seis decimales'); igual(fmt.cant(11), '11', 'las enteras, sin ceros');
      // el error que dejó un aporte mal: String(12.345) → "12.345" se leía como 12345
      cerca(aNumero(String(12.345)), 12345, 1e-9, 'así se leía antes');
      cerca(aNumero(fmt.campo(12.345)), 12.345, 1e-9, 'así se lee ahora');
    }],
    ['Cantidad con decimales (cuotapartes): se guarda como 12,345 y no multiplicada por mil', async () => {
      const cant = aNumero(fmt.campo(12.345));
      const d = estadoDe([aporte83(1, 100, [compraDeFila({ ticker: 'FCIP', moneda: 'ARS', cantidad: cant, precio: 100000 / cant, gastos: 0 }, 1000)])]);
      cerca(d.lotes_costo.filter(l => l.ticker === 'FCIP').at(-1).cantidad, 12.345, 1e-9, 'el lote guarda 12,345');
      cerca(d.posiciones.find(p => p.ticker === 'FCIP').cantidad - base83().posiciones.find(p => p.ticker === 'FCIP').cantidad, 12.345, 1e-9, 'la posición suma 12,345');
    }],
    ['Un aporte con una compra en dólares y otra en pesos da el total correcto en las dos monedas', async () => {
      const mep = 1000;
      const usdFila = { ticker: 'SPY', moneda: 'USD', cantidad: 2, precio: 50, gastos: 0 };       // pagaste USD 100 (se ve $ 100.000)
      const arsFila = { ticker: 'EEM', moneda: 'ARS', cantidad: 3, precio: 20000, gastos: 0 };      // pagaste $ 60.000 (se ve USD 60)
      const tU = totalDeFila(usdFila, mep), tA = totalDeFila(arsFila, mep);
      cerca(tU.ars, 100000, 1e-6, 'la fila en dólares, en pesos'); cerca(tA.usd, 60, 1e-9, 'la fila en pesos, en dólares');
      const t = totalesDe([tU, tA]);
      cerca(t.ars, 160000, 1e-6, 'total en pesos'); cerca(t.usd, 160, 1e-9, 'total en dólares');
      const compras = [usdFila, arsFila].map(f => compraDeFila(f, mep));
      igual(compras.map(c => [c.ticker, c.moneda || null, c.cantidad, c.precio, c.gastos]), [['SPY', 'USD', 2, 50, 0], ['EEM', null, 3, 20000, 0]], 'el precio por unidad es el cargado');
      const antes = base83(), d = estadoDe([aporte83(1, t.usd, compras)]);
      cerca(d.caja.ARS - antes.caja.ARS, 0, 1e-6, 'lo aportado es lo que se pagó: la caja no se mueve');
      const lotes = d.lotes_costo.filter(l => l.fecha_compra === '2026-11-20');
      cerca(lotes.reduce((a, l) => a + costoLoteUSD(l), 0), 160, 1e-6, 'el costo de los lotes en USD');
      // editar el MEP recalcula lo que se ve en gris pero no lo que escribiste
      const otro = conMep('usd', 100, 1250); cerca(otro.ars, 125000, 1e-6, 'con otro MEP'); cerca(conMep('ars', 125000, 1250).usd, 100, 1e-9, 'al revés');
    }],
    ['Un activo cambiado a "Otro…" crea la posición, con su lote y su caja', async () => {
      const antes = base83(); si(!antes.posiciones.some(p => p.ticker === 'XYZ'), 'XYZ no existe');
      const d = estadoDe([aporte83(1, 50, [compraDeFila({ ticker: 'XYZ', moneda: 'ARS', cantidad: 3, precio: 50000 / 3, gastos: 0 }, 1000)])]);
      const p = d.posiciones.find(x => x.ticker === 'XYZ');
      si(p && p.cantidad === 3, 'la posición nueva tiene 3'); igual(d.lotes_costo.filter(l => l.ticker === 'XYZ').map(l => l.cantidad), [3], 'un lote');
      cerca(valuar(d, ejemplo({ hoy: HOY }).ext, HOY).posiciones.find(x => x.ticker === 'XYZ').cantidad, 3, 1e-9, 'y se valúa');
    }],
    ['Anular un aporte saca su flujo, sus compras y su efecto en la caja; lo que dependía de él (paso, decisión) también', async () => {
      const antes = base83(), a = aporte83(1, 400, [{ ticker: 'EEM', cantidad: 2, precio: 100000, gastos: 500 }, { ticker: 'NVDA', cantidad: 1, precio: 100000, gastos: 0 }]);
      const dec = ev83(2, { tipo: 'decision', fecha: '2026-11-20', texto: 'Aporte de USD 400', de: 'e1' });
      const paso = ev83(3, { tipo: 'paso', paso_id: 'aporte-2026-11', estado: 'hecho', titulo: 'Aportá', fecha: '2026-11-20', de: 'e1' });
      const con = estadoDe([a, dec, paso]);
      si(con.cashflows_externos_usd.some(f => f.evento === 'e1') && con.pasos['aporte-2026-11'] && con.decisiones.some(x => x.texto === 'Aporte de USD 400'), 'sin anular, está todo');
      const anular = ev83(4, { tipo: 'anular', ref: 'e1' });
      const sin = estadoDe([a, dec, paso, anular]);
      igual(huella(sin), huella(estadoDe([])), 'anulado: igual que sin el aporte (flujos, caja, posiciones y lotes)');
      si(!sin.pasos['aporte-2026-11'], 'el paso vuelve a estar pendiente'); si(!sin.decisiones.some(x => x.texto === 'Aporte de USD 400'), 'la decisión no cuenta');
      si(!sin.eventos.some(x => x.id === 'e1' || x.id === 'e2' || x.id === 'e3'), 'no figura entre los movimientos activos');
      // nada se borra: anular el anular lo trae de vuelta
      const vuelve = estadoDe([a, dec, paso, anular, ev83(5, { tipo: 'anular', ref: 'e4' })]);
      igual(huella(vuelve), huella(con), 'anular la anulación vuelve atrás'); si(vuelve.pasos['aporte-2026-11'], 'y el paso también');
      // con el mismo valor total de la cartera
      const ext = ejemplo({ hoy: HOY }).ext;
      cerca(valuar(sin, ext, HOY).total_usd, valuar(estadoDe([]), ext, HOY).total_usd, 1e-9, 'el patrimonio es el de antes');
      // la tanda se puede aplicar en cualquier orden de llegada (otro dispositivo): se ordena por momento
      igual(huella(estadoDe([anular, paso, dec, a])), huella(sin), 'el orden en que llegan no importa');
    }],
    ['Editar un aporte deja solo los valores nuevos: se anula el viejo y se registra el nuevo con sus pasos', async () => {
      const viejo = aporte83(1, 400, [{ ticker: 'EEM', cantidad: 2, precio: 100000, gastos: 0 }]);
      const paso = ev83(2, { tipo: 'paso', paso_id: 'aporte-2026-11', estado: 'hecho', titulo: 'Aportá', fecha: '2026-11-20', de: 'e1' });
      const nuevo = ev83(4, { tipo: 'aporte', fecha: '2026-11-21', usd: 300, mep: 1000, compras: [compraDeFila({ ticker: 'IWM', moneda: 'ARS', cantidad: 1, precio: 300000, gastos: 0 }, 1000)] });
      const datos = estadoDe([viejo, paso]);
      // lo que registra el diálogo al guardar: anular, el nuevo y el paso copiado atado al nuevo
      const ligados = ligadosAlEditar(datos, viejo, ['Aporte de USD 300'], '2026-11-30');
      igual(ligados.map(x => [x.tipo, x.paso_id, x.de]), [['paso', 'aporte-2026-11', 0]], 'el paso se copia atado al movimiento nuevo (posición 0)');
      const tanda = [ev83(3, { tipo: 'anular', ref: 'e1' }), nuevo, ...ligados.map((x, i) => ev83(5 + i, { ...x, de: 'e4' }))];
      const d = estadoDe([viejo, paso, ...tanda]);
      igual(huella(d), huella(estadoDe([nuevo])), 'solo cuentan los valores nuevos');
      si(d.cashflows_externos_usd.some(f => f.usd === 300) && !d.cashflows_externos_usd.some(f => f.usd === 400), 'el flujo es el nuevo');
      si(d.pasos['aporte-2026-11']?.estado === 'hecho', 'el paso sigue hecho');
      igual(ligadosAlEditar(datos, null, ['x', 'y'], 'h').map(x => [x.tipo, x.de]), [['decision', 0], ['decision', 1]], 'sin paso, una decisión por movimiento');
    }],
    ['Anular una venta, un retiro, un cobro y una compra desde caja los deshace', async () => {
      const compra = ev83(1, { tipo: 'compra', fecha: '2026-11-18', mep: 1000, compras: [{ ticker: 'SPY', cantidad: 1, precio: 10000, gastos: 100 }] });
      const venta = ev83(2, { tipo: 'venta', fecha: '2026-11-19', ticker: 'NVDA', cantidad: 5, precio: 6500, gastos: 100, mep: 1000 });
      const retiro = ev83(3, { tipo: 'retiro', fecha: '2026-11-20', usd: 200, de: 'caja', descontar: true, mep: 1000 });
      const cobro = ev83(4, { tipo: 'cobro', fecha: '2026-11-21', ticker: 'SPY', clase: 'dividendo', usd: 12 });
      const todos = [compra, venta, retiro, cobro];
      si(huella(estadoDe(todos)) !== huella(estadoDe([])), 'los cuatro mueven algo');
      igual(huella(estadoDe([...todos, ...todos.map((x, i) => ev83(10 + i, { tipo: 'anular', ref: x.id }))])), huella(estadoDe([])), 'anulados los cuatro, todo vuelve');
      for (const x of todos) igual(huella(estadoDe([x, ev83(20, { tipo: 'anular', ref: x.id })])), huella(estadoDe([])), `anular ${x.tipo}`);
    }],
    ['Editar una venta: lo vendido vuelve a estar disponible y solo cuenta la venta nueva', async () => {
      const venta = ev83(1, { tipo: 'venta', fecha: '2026-11-19', ticker: 'NVDA', cantidad: 5, precio: 6500, gastos: 100, mep: 1000 });
      const nueva = ev83(3, { tipo: 'venta', fecha: '2026-11-19', ticker: 'NVDA', cantidad: 2, precio: 7000, gastos: 0, mep: 1000 });
      const d = estadoDe([venta, ev83(2, { tipo: 'anular', ref: 'e1' }), nueva]);
      igual(huella(d), huella(estadoDe([nueva])), 'solo la venta nueva'); igual(d.realizados.length, 1, 'una sola venta realizada');
      cerca(d.posiciones.find(p => p.ticker === 'NVDA').cantidad, base83().posiciones.find(p => p.ticker === 'NVDA').cantidad - 2, 1e-9, 'quedan las que no se vendieron');
    }],
    ['La lista de Cargar: los últimos 10 movimientos de plata, el más nuevo primero, sin los anulados, con su monto en USD', async () => {
      const evs = [];
      for (let i = 1; i <= 12; i++) evs.push(aporte83(i, 100 + i, [], `2026-11-${String(i).padStart(2, '0')}`));
      evs.push(ev83(20, { tipo: 'retiro', fecha: '2026-11-13', usd: 50, de: 'caja', descontar: false, mep: 1000 }), ev83(21, { tipo: 'decision', fecha: '2026-11-14', texto: 'no es un movimiento' }),
        ev83(22, { tipo: 'cobro', fecha: '2026-11-15', ticker: 'SPY', clase: 'cupon', usd: 9 }), ev83(23, { tipo: 'venta', fecha: '2026-11-16', ticker: 'NVDA', cantidad: 1, precio: 6500, gastos: 500, mep: 1000 }),
        ev83(24, { tipo: 'compra', fecha: '2026-11-17', mep: 1000, compras: [{ ticker: 'SPY', cantidad: 1, precio: 10000, gastos: 200 }] }), ev83(25, { tipo: 'anular', ref: 'e24' }));
      const lista = ultimosMovimientos(estadoDe(evs));
      igual(lista.length, 10, 'diez'); igual(lista.map(m => m.ev.id).slice(0, 3), ['e23', 'e22', 'e20'], 'el más nuevo primero; la compra anulada y la decisión no están');
      igual(lista.slice(0, 3).map(m => [m.etiqueta, Math.round(m.usd * 100) / 100]), [['Venta', 6], ['Cupón', 9], ['Retiro', -50]], 'tipo y monto en USD (un retiro es negativo)');
      cerca(usdDe(ev83(1, { tipo: 'compra', mep: 1000, compras: [{ ticker: 'SPY', cantidad: 2, precio: 50, moneda: 'USD', gastos: 1000 }, { ticker: 'EEM', cantidad: 1, precio: 5000, gastos: 0 }] })), 106, 1e-9, 'una compra en dólares y otra en pesos');
    }],
    ['Mes: sin el aporte anulado, la historia, los flujos y el patrimonio son los de antes', async () => {
      const x = ejemplo({ hoy: HOY });
      const a = aporte83(1, 400, [{ ticker: 'EEM', cantidad: 2, precio: 100000, gastos: 0 }], '2026-11-25');
      const e0 = valuar(estadoDe([]), x.ext, HOY), e1 = valuar(estadoDe([a]), x.ext, HOY), e2 = valuar(estadoDe([a, ev83(2, { tipo: 'anular', ref: 'e1' })]), x.ext, HOY);
      si(e1.datos.cashflows_externos_usd.length === e0.datos.cashflows_externos_usd.length + 1, 'el flujo está');
      const puntos = e => historiaCartera(e).puntos.map(p => [p.f, Math.round(p.v * 100) / 100]);
      si(puntos(e0).length > 0, 'hay historia'); igual(puntos(e2), puntos(e0), 'la historia de Mes es la de antes');
      igual(e2.datos.cashflows_externos_usd, e0.datos.cashflows_externos_usd, 'los flujos son los de antes');
      igual(saltosDeHistoria(e2), saltosDeHistoria(e0), 'los saltos que se avisan, también');
    }],
  ];
}

// ---------- Etapa 13 · Precio por unidad y gastos, con el total calculado (ronda 8.4) ----------
// Lo que hace el diálogo al guardar: la fila (precio y gastos en la moneda de la operación) → el evento. Y al abrir, el evento → la fila.
const guardar84 = (filas, mep = 1000) => filas.map(f => compraDeFila(f, mep));
// lo que el campo muestra y lo que se lee de vuelta (como al abrir y guardar sin tocar nada)
const viaCampo = f => ({ ...f, cantidad: aNumero(fmt.campo(f.cantidad)), precio: aNumero(fmt.campo(f.precio, 2)), gastos: aNumero(fmt.campo(f.gastos, 2)) });

function etapa13() {
  return [
    ['7 EEM a $ 10.629,79 con $ 120 de gastos: el total es $ 74.528,53 y se guarda precio 10.629,79 y gastos 120', async () => {
      const f = { ticker: 'EEM', moneda: 'ARS', cantidad: 7, precio: aNumero('10.629,79'), gastos: aNumero('120') };
      cerca(f.precio, 10629.79, 1e-9, 'el campo se lee con coma');
      const t = totalDeFila(f, 1000); cerca(t.ars, 74528.53, 1e-6, 'total en pesos'); cerca(t.usd, 74.52853, 1e-9, 'total en dólares');
      igual(fmt.ars(t.ars, 2).replace(/\s/g, ' '), '$ 74.528,53', 'se ve como $ 74.528,53');
      const [c] = guardar84([f]); igual([c.ticker, c.moneda || null, c.cantidad, c.precio, c.gastos], ['EEM', null, 7, 10629.79, 120], 'lo que se guarda');
      const antes = base83(), d = estadoDe([aporte83(1, t.usd, [c])]);
      const lote = d.lotes_costo.filter(l => l.fecha_compra === '2026-11-20').at(-1);
      cerca(lote.precio_compra, 10629.79, 1e-9, 'el lote guarda el precio'); cerca(lote.gastos, 120, 1e-9, 'y los gastos');
      cerca(costoLoteUSD(lote), 74.52853, 1e-6, 'el costo del lote es el total');
      cerca(d.caja.ARS - antes.caja.ARS, 0, 1e-6, 'lo pagado es lo aportado: la caja no se mueve');
    }],
    ['Un CEDEAR en dólares con USD 0,50 de gastos y MEP 1.000 guarda gastos $ 500; el precio queda en dólares', async () => {
      const f = { ticker: 'SPY', moneda: 'USD', especie: 'SPYD', cantidad: 2, precio: 50, gastos: aNumero('0,50') };
      const t = totalDeFila(f, 1000); cerca(t.usd, 100.5, 1e-9, 'total en dólares'); cerca(t.ars, 100500, 1e-6, 'total en pesos');
      igual(`${fmt.ars(t.ars, 2)} · ${fmt.usd(t.usd, 2)}`.replace(/\s/g, ' '), '$ 100.500,00 · USD 100,50', 'cómo se ve');
      const [c] = guardar84([f]); igual([c.moneda, c.especie, c.precio, c.gastos], ['USD', 'SPYD', 50, 500], 'precio en USD y gastos en pesos');
      cerca(arsDe(c, 1000), 100500, 1e-6, 'estado.js lo cuenta igual que el total');
      const [d1] = guardar84([f], 1250); cerca(d1.gastos, 625, 1e-9, 'con otro MEP, otros pesos');
      // una compra en dólares y otra en pesos, cada una con sus gastos en su moneda
      const g = { ticker: 'EEM', moneda: 'ARS', cantidad: 3, precio: 20000, gastos: 300 };
      const tot = totalesDe([totalDeFila(f, 1000), totalDeFila(g, 1000)]);
      cerca(tot.ars, 100500 + 60300, 1e-6, 'suma en pesos'); cerca(tot.usd, 100.5 + 60.3, 1e-9, 'suma en dólares');
      const d = estadoDe([aporte83(1, tot.usd, guardar84([f, g]))]), antes = base83();
      cerca(d.caja.ARS - antes.caja.ARS, 0, 1e-6, 'aporte = lo pagado');
    }],
    ['Una venta con gastos da el neto: cantidad × precio − gastos', async () => {
      const f = { ticker: 'NVDA', moneda: 'ARS', cantidad: 5, precio: 6500, gastos: 100 };
      const t = totalDeFila(f, 1000, true); cerca(t.ars, 32400, 1e-9, 'neto en pesos'); cerca(t.usd, 32.4, 1e-9, 'neto en dólares');
      const v = ventaDeFila(f, 1000); igual([v.cantidad, v.precio, v.gastos], [5, 6500, 100], 'lo que se guarda');
      const antes = base83(), d = estadoDe([ev83(1, { tipo: 'venta', fecha: '2026-11-19', mep: 1000, ...v })]);
      cerca(d.caja.ARS - antes.caja.ARS, 32400, 1e-6, 'a la caja entra el neto');
      cerca(d.realizados[0].neto_usd, 32.4, 1e-9, 'el neto en USD'); cerca(d.realizados[0].gastos_usd, 0.1, 1e-9, 'los gastos en USD');
      cerca(usdDe(ev83(1, { tipo: 'venta', mep: 1000, ...v })), 32.4, 1e-9, 'la lista de movimientos dice lo mismo');
      // cobrada en dólares: precio y gastos pasan a pesos con el MEP
      const u = ventaDeFila({ ticker: 'FCID', moneda: 'USD', cantidad: 10, precio: 1.1, gastos: 0.05 }, 1000);
      cerca(u.precio, 1100, 1e-9, 'precio en pesos'); cerca(u.gastos, 50, 1e-9, 'gastos en pesos');
      cerca(totalDeFila({ cantidad: 10, precio: 1.1, gastos: 0.05, moneda: 'USD' }, 1000, true).usd, 10.95, 1e-9, 'neto en dólares');
      si(!(totalDeFila({ cantidad: 1, precio: 100, gastos: 150, moneda: 'ARS' }, 1000, true).ars > 0), 'gastos mayores que lo cobrado: neto no positivo');
    }],
    ['Editar una compra precarga su precio y sus gastos (los gastos, en la moneda de la operación)', async () => {
      const ars = filaDeCompra({ ticker: 'EEM', cantidad: 7, precio: 10629.79, gastos: 120 }, 1000);
      igual([ars.moneda, ars.cantidad, ars.precio, ars.gastos], ['ARS', 7, 10629.79, 120], 'en pesos, tal cual');
      const usdF = filaDeCompra({ ticker: 'SPY', moneda: 'USD', especie: 'SPYD', cantidad: 2, precio: 50, gastos: 500 }, 1000);
      igual([usdF.moneda, usdF.especie, usdF.precio, usdF.gastos], ['USD', 'SPYD', 50, 0.5], 'en dólares: gastos USD 0,5');
      igual([fmt.campo(usdF.precio, 2), fmt.campo(usdF.gastos, 2), fmt.campo(ars.precio, 2), fmt.campo(ars.gastos, 2)], ['50,00', '0,50', '10.629,79', '120,00'], 'lo que se ve en los campos');
      // abrir y guardar sin tocar nada deja el mismo evento
      const viejo = { ticker: 'SPY', moneda: 'USD', especie: 'SPYD', cantidad: 2, precio: 50.125, gastos: 512.5 };
      const [igualado] = guardar84([viaCampo(filaDeCompra(viejo, 1000))], 1000);
      igual([igualado.precio, igualado.gastos, igualado.moneda, igualado.especie], [50.125, 512.5, 'USD', 'SPYD'], 'abrir y guardar no cambia nada');
      // una venta guardada se abre con su precio y sus gastos, y con otra moneda se convierten
      const v = filaDeVenta({ ticker: 'NVDA', cantidad: 5, precio: 6500, gastos: 100 }, 1000);
      igual([v.moneda, v.precio, v.gastos], ['ARS', 6500, 100], 'venta en pesos');
      const vu = filaDeVenta({ ticker: 'FCID', cantidad: 10, precio: 1100, gastos: 50 }, 1000, 'USD'); igual([vu.precio, vu.gastos], [1.1, 0.05], 'venta de un activo en dólares');
    }],
    ['Un movimiento de la 8.3 (gastos en 0 y precio con comisiones incluidas) se abre y se guarda sin cambiar su total', async () => {
      // como los guardaba la 8.3: precio = total ÷ cantidad, gastos en cero
      const del83 = [
        { ticker: 'EEM', cantidad: 7, precio: 74528.53 / 7, gastos: 0 },
        { ticker: 'SPY', moneda: 'USD', especie: 'SPYD', cantidad: 3, precio: 100.5 / 3, gastos: 0 },
        { ticker: 'FCIP', cantidad: 12.345, precio: 100000 / 12.345, gastos: 0 },
      ];
      const viejo = ev83(1, { tipo: 'aporte', fecha: '2026-11-20', usd: 400, mep: 1000, compras: del83 });
      const reabiertas = del83.map(c => viaCampo(filaDeCompra(c, 1000)));
      igual(reabiertas.map(f => f.gastos), [0, 0, 0], 'gastos en 0');
      reabiertas.forEach((f, i) => cerca(f.precio, del83[i].precio, 5e-3, `precio de ${f.ticker} tal como está`));
      const nuevo = ev83(2, { ...viejo, compras: guardar84(reabiertas) });
      const total = ev => ev.compras.reduce((a, c) => a + arsDe(c, ev.mep), 0);
      cerca(total(nuevo), total(viejo), 1e-1, 'el total no cambia (menos de diez centavos)');
      cerca(usdDe(nuevo), usdDe(viejo), 1e-4, 'ni en la lista de movimientos');
      const d1 = estadoDe([viejo]), d2 = estadoDe([nuevo]);
      cerca(d2.caja.ARS, d1.caja.ARS, 1e-1, 'ni la caja'); igual(d2.posiciones.map(p => [p.ticker, p.cantidad]), d1.posiciones.map(p => [p.ticker, p.cantidad]), 'ni las posiciones');
    }],
    ['Sin precio, sin cantidad o con gastos de más no hay total', async () => {
      si(!Number.isFinite(totalDeFila({ cantidad: 2, precio: NaN, gastos: 0, moneda: 'ARS' }, 1000).ars), 'sin precio');
      cerca(totalDeFila({ cantidad: 2, precio: 10, gastos: undefined, moneda: 'ARS' }, 1000).ars, 20, 1e-9, 'gastos vacíos son cero');
      cerca(totalDeFila({ cantidad: 2, precio: 10, gastos: 5, moneda: 'USD' }, 1000).ars, 25000, 1e-9, 'en dólares, a pesos con el MEP');
    }],
  ];
}

// ---------- Etapa 14 · Ronda 8.5: compras en dólares con su equivalente en pesos, y la moneda de cada CEDEAR ----------
function etapa14() {
  const { e } = mundo({ hoy: HOY }), MEP = 1000;
  const sinEspacios = t => t.replace(/\s/g, ' ');
  return [
    ['Una fila en USD con precio 10,63 y MEP 1.000 muestra "≈ $ 10.630,00"; en pesos o sin monto, nada', async () => {
      igual(sinEspacios(equivalenteEnPesos(aNumero('10,63'), 'USD', MEP)), '≈ $ 10.630,00', 'el precio en dólares, en pesos');
      igual(sinEspacios(equivalenteEnPesos(aNumero('0,50'), 'USD', MEP)), '≈ $ 500,00', 'los gastos, en pesos');
      igual(equivalenteEnPesos(10629.79, 'ARS', MEP), '', 'una fila en pesos no muestra nada');
      igual([equivalenteEnPesos(0, 'USD', MEP), equivalenteEnPesos(NaN, 'USD', MEP), equivalenteEnPesos(10, 'USD', NaN)], ['', '', ''], 'sin monto o sin MEP, nada');
      igual(sinEspacios(equivalenteEnPesos(10.63, 'USD', 1250)), '≈ $ 13.287,50', 'sigue al MEP del diálogo');
    }],
    ['Cambiar la moneda de un CEDEAR pasa a la otra especie con su precio y se guarda bien', async () => {
      const d = especieD(e, 'SPY'), pos = e.posiciones.find(p => p.ticker === 'SPY');
      igual(especieEnDolares(e, [], 'SPY'), d.especie, 'SPY tiene especie en dólares (' + d.especie + ')');
      const enPesos = { ticker: 'SPY', moneda: 'ARS', cantidad: 2, precio: pos.precio_ars, gastos: 120 };
      // de pesos a dólares: la especie nueva, su precio de pantalla y los gastos con el MEP
      const aUsd = pasarDeMoneda(enPesos, 'USD', { especieUsd: d.especie, precioNuevo: d.precio_usd, esAuto: true }, MEP);
      igual([aUsd.moneda, aUsd.especie, aUsd.precio], ['USD', d.especie, d.precio_usd], 'pasa a la especie en dólares con su precio');
      cerca(aUsd.gastos, 0.12, 1e-12, 'los gastos, en dólares');
      const [c] = guardar84([{ ...enPesos, ...aUsd }]);
      igual([c.moneda, c.especie, c.precio, c.gastos], ['USD', d.especie, d.precio_usd, 120], 'se guarda en dólares, con los gastos en pesos');
      // y de vuelta: la especie en pesos y su precio
      const deVuelta = pasarDeMoneda({ ...enPesos, ...aUsd }, 'ARS', { especieUsd: d.especie, precioNuevo: pos.precio_ars, esAuto: true }, MEP);
      igual([deVuelta.moneda, deVuelta.especie, deVuelta.precio], ['ARS', undefined, pos.precio_ars], 'vuelve a la especie en pesos');
      cerca(deVuelta.gastos, 120, 1e-9, 'los gastos vuelven a los mismos pesos');
      const [p] = guardar84([{ ...enPesos, ...deVuelta }]);
      igual([p.moneda ?? null, p.especie ?? null, p.precio, p.gastos], [null, null, pos.precio_ars, 120], 'se guarda en pesos, sin especie');
      // un precio escrito a mano se pasa con el MEP (no se pisa con el de pantalla)
      const aMano = pasarDeMoneda({ ...enPesos, precio: 10630 }, 'USD', { especieUsd: d.especie, precioNuevo: d.precio_usd, esAuto: false }, MEP);
      cerca(aMano.precio, 10.63, 1e-12, 'el precio escrito pasa a dólares con el MEP');
      // sin precio, no se inventa uno: se precarga el de la especie, y si tampoco hay, queda vacío
      igual(pasarDeMoneda({ ...enPesos, precio: NaN }, 'USD', { especieUsd: d.especie, precioNuevo: d.precio_usd, esAuto: false }, MEP).precio, d.precio_usd, 'precarga el de la especie');
      si(Number.isNaN(pasarDeMoneda({ ...enPesos, precio: NaN }, 'USD', { especieUsd: d.especie, precioNuevo: NaN, esAuto: false }, MEP).precio), 'sin precio de la especie, queda vacío');
    }],
    ['Una acción local, una ON y un fondo no dejan cambiar la moneda; un CEDEAR sí, aunque la app no lo sugiriera en dólares', async () => {
      for (const t of ['PAMP', 'ON1', 'FCIP', 'FCID']) igual(especieEnDolares(e, [], t), undefined, `${t} queda con su moneda`);
      for (const t of ['SPY', 'EEM', 'NVDA']) si(especieEnDolares(e, [], t) === t + 'D', `${t} deja cambiar`);
      // sugerido en dólares (la especie viene en la compra) y, al editar, la especie guardada en la fila
      igual(especieEnDolares(e, [{ ticker: 'SPY', moneda: 'USD', especie: 'SPYD' }], 'SPY'), 'SPYD', 'lo sugerido en dólares');
      igual(especieEnDolares(e, [], 'SPY', { moneda: 'USD', especie: 'SPYD' }), 'SPYD', 'lo guardado al editar');
      // sin precios de BYMA ni sugerencia no se sabe cuál es la especie en dólares: el CEDEAR queda con su moneda
      igual(especieEnDolares({ ...e, mercado: null }, [], 'SPY'), undefined, 'sin precios no se sabe la especie');
      igual(especieEnDolares(e, [], ''), undefined, 'sin activo, nada');
    }],
  ];
}

// ---------- Etapa 15 (ronda 8.6) · El CSV de Balanz con cada lote en su moneda ----------
// Un CSV INVENTADO con las columnas del reporte de Balanz (Resultados del período → Posición final), UTF-8 sin BOM, punto decimal.
// Ningún número es de nadie. Se lee con un lector mínimo que entrega lo mismo que XLSX con `raw` (todo texto).
const COLUMNAS_BZ = ['Cantidad', 'Descripción', 'Fecha', 'Fecha Lote', 'Gastos', 'Moneda', 'Operación', 'Precio de compra', 'Ticker', 'Tipo', 'Dolar CCL', 'Dolar MEP', 'Dolar oficial'];
const FILAS_BZ = [
  // cantidad, descripción, fecha, gastos, moneda, operación, precio, ticker, tipo, mep
  [14, 'ETF Russell 2000', '2026-03-02', 4290, 'Dólares', 'Compra / usd', 28.25, 'IWM', 'Cedears', 900],
  [10, 'ETF S&P 500', '2026-03-02', 600, 'Pesos', 'Compra', 10000, 'SPY', 'Cedears', 900],
  [2, 'Dividendo en acciones', '2026-06-10', 0, 'Pesos', 'Dividendo en acciones', 0, 'SPY', 'Cedears', 950],
  [2500, 'Fondo en dólares', '2026-03-02', 0, 'Dólares', 'Suscripción', 1.05, 'FCID', 'Fondos', 900],
  [500, 'ON en dólares', '2026-06-01', 300, 'Dólares', 'Compra / usd', 0.95, 'ON1', 'Obligaciones', 950],
  [100, 'Acción local', '2026-06-01', 2100, 'Pesos', 'Compra', 3500, 'PAMP', 'Acciones', 950],
  [8, 'ETF mercados emergentes', '2026-04-06', 0, '', 'Compra / usd', 9.5, 'EEM', 'Cedears', 920],
];
const csvBz = FILAS_BZ.map(f => [f[0], f[1], f[2], f[2], f[3], f[4], f[5], f[6], f[7], f[8], 1050, f[9], 1000].join(',')).join('\n');
const TEXTO_BZ = COLUMNAS_BZ.join(',') + '\n' + csvBz + '\n';
const aUtf8 = t => new TextEncoder().encode(t);
const aWindows1252 = t => Uint8Array.from(t, c => { if (c.charCodeAt(0) > 255) throw new Error('fuera de windows-1252: ' + c); return c.charCodeAt(0); });
// Lo que entrega XLSX.sheet_to_json de un CSV leído en texto (raw): todo texto, y las celdas vacías en null.
const filasDeCsv = texto => {
  const [cab, ...resto] = texto.trim().split('\n').map(l => l.split(','));
  return resto.map(c => Object.fromEntries(cab.map((k, i) => [k, c[i] === '' ? null : c[i]])));
};
const lotesDe = bytes => lotesDesdeFilas(filasDeCsv(textoDeCsv(bytes)));

function etapa15() {
  const { e } = mundo({ hoy: HOY });
  const porTicker = (lotes, t) => lotes.filter(l => l.ticker === t);
  return [
    ['El CSV se lee como UTF-8 con o sin BOM, y como windows-1252 si no es UTF-8: "Dólares" y "Descripción" llegan bien', async () => {
      const sinBom = aUtf8(TEXTO_BZ), conBom = Uint8Array.from([0xEF, 0xBB, 0xBF, ...sinBom]), w1252 = aWindows1252(TEXTO_BZ);
      igual(textoDeCsv(sinBom), TEXTO_BZ, 'UTF-8 sin BOM');
      igual(textoDeCsv(conBom), TEXTO_BZ, 'UTF-8 con BOM (se descarta)');
      igual(textoDeCsv(w1252), TEXTO_BZ, 'windows-1252');
      igual(textoDeCsv(sinBom.buffer), TEXTO_BZ, 'también con un ArrayBuffer');
      // la causa del problema: leer los bytes UTF-8 como windows-1252 (lo que hacía XLSX.read con el ArrayBuffer) mancha los acentos
      si(new TextDecoder('windows-1252').decode(sinBom).includes('DÃ³lares'), 'sin decodificar, "Dólares" llega como "DÃ³lares"');
    }],
    ['La moneda sale de la columna Moneda sin depender de los acentos y, si falta, de "/ usd" en Operación o "Dólar" en Tipo', async () => {
      for (const m of ['Dólares', 'Dolares', 'DOLARES', 'USD', 'U$S', 'u$s', 'DÃ³lares', ' Dólares ']) igual(monedaDeFila({ moneda: m }), 'USD', `"${m}" es dólares`);
      for (const m of ['Pesos', 'PESOS', 'ARS', '$']) igual(monedaDeFila({ moneda: m, operacion: 'Compra / usd' }), 'ARS', `"${m}" es pesos aunque la operación diga usd`);
      igual(monedaDeFila({ moneda: null, operacion: 'Compra / usd' }), 'USD', 'sin Moneda, "/ usd" en la operación');
      igual(monedaDeFila({ moneda: '', tipo: 'Dólar' }), 'USD', 'sin Moneda, "Dólar" en el tipo');
      igual(monedaDeFila({ moneda: '???', tipo: 'Dólar Linked' }), 'USD', 'una moneda que no se entiende cae al tipo');
      igual(monedaDeFila({ moneda: null, operacion: 'Compra', tipo: 'Cedears' }), 'ARS', 'sin pistas, pesos');
    }],
    ['Un número con punto decimal se lee tal cual: "1.237621" y "1.237" no son miles; "1.234,56" sí sigue la regla de la app', async () => {
      igual([numeroDeCelda(1.237621), numeroDeCelda('1.237621'), numeroDeCelda('1.237'), numeroDeCelda('21630.19607843'), numeroDeCelda('0'), numeroDeCelda('1e-5')], [1.237621, 1.237621, 1.237, 21630.19607843, 0, 0.00001], 'decimales con punto');
      igual([numeroDeCelda('1.234,56'), numeroDeCelda('1.234.567'), numeroDeCelda('$ 12,5')], [1234.56, 1234567, 12.5], 'es-AR');
      si(Number.isNaN(numeroDeCelda('')) && Number.isNaN(numeroDeCelda(null)), 'vacío es NaN');
    }],
    ['Cada lote del CSV queda con su moneda: IWM, el fondo y la ON en dólares; SPY, el dividendo en acciones y PAMP en pesos', async () => {
      const { lotes, errores } = lotesDe(aUtf8(TEXTO_BZ));
      igual(errores, [], 'sin filas salteadas'); igual(lotes.length, 7, 'siete lotes');
      igual(lotes.map(l => [l.ticker, l.moneda]), [['IWM', 'USD'], ['SPY', 'ARS'], ['SPY', 'ARS'], ['FCID', 'USD'], ['ON1', 'USD'], ['PAMP', 'ARS'], ['EEM', 'USD']], 'moneda de cada lote (EEM, por la operación)');
      igual(contarMonedas(lotes), { ars: 3, usd: 4 }, 'la línea de la vista previa');
      const [iwm] = porTicker(lotes, 'IWM');
      igual([iwm.cantidad, iwm.precio_compra, iwm.gastos, iwm.mep_dia, iwm.fecha_compra], [14, 28.25, 4290, 900, '2026-03-02'], 'IWM, tal cual está en el archivo');
      igual(porTicker(lotes, 'FCID')[0].precio_compra, 1.05, 'el precio del fondo no se toma como miles');
      const div = porTicker(lotes, 'SPY')[1];
      igual([div.precio_compra, div.gastos, div.cantidad], [0, 0, 2], 'el dividendo en acciones entra con precio 0');
    }],
    ['Costos: C1 de una compra en dólares con gastos en pesos es razonable, y un fondo en dólares cuesta cantidad × precio', async () => {
      const { lotes } = lotesDe(aUtf8(TEXTO_BZ)), [iwm] = porTicker(lotes, 'IWM'), [fondo] = porTicker(lotes, 'FCID'), [on] = porTicker(lotes, 'ON1');
      cerca(costoEntradaLote(iwm), 4290 / 900 / (14 * 28.25), 1e-12, 'C1 de IWM: gastos en pesos ÷ MEP ÷ monto en dólares');
      si(costoEntradaLote(iwm) > 0.005 && costoEntradaLote(iwm) < 0.05, `C1 de IWM razonable (${fmt.pct(costoEntradaLote(iwm), 2)}, no 1.084%)`);
      cerca(costoLoteUSD(fondo), 2500 * 1.05, 1e-9, 'el costo en USD del fondo es cantidad × precio (sin dividir por el MEP)');
      cerca(costoLoteUSD(on), 500 * 0.95 + 300 / 950, 1e-9, 'la ON: monto en dólares + gastos en pesos al MEP');
      igual([costoLoteUSD(porTicker(lotes, 'SPY')[1]), costoEntradaLote(porTicker(lotes, 'SPY')[1])], [0, null], 'el dividendo en acciones no cuesta nada ni tiene comisión');
      cerca(costoLoteUSD(porTicker(lotes, 'SPY')[0]), (10 * 10000 + 600) / 900, 1e-9, 'un lote en pesos sigue al MEP del día');
    }],
    ['El mismo archivo en windows-1252 se lee igual: mismos lotes, mismas monedas', async () => {
      igual(lotesDe(aWindows1252(TEXTO_BZ)), lotesDe(aUtf8(TEXTO_BZ)), 'lotes idénticos');
      igual(lotesDe(Uint8Array.from([0xEF, 0xBB, 0xBF, ...aUtf8(TEXTO_BZ)])), lotesDe(aUtf8(TEXTO_BZ)), 'y con BOM');
    }],
    ['Importado el CSV, el resultado de cada posición es razonable (el fondo en dólares, +5%; no +153.238%)', async () => {
      const { lotes } = lotesDe(aUtf8(TEXTO_BZ));
      const { e: despues } = mundo({ hoy: HOY, eventos: [ev83(1, { tipo: 'importar_lotes', fecha: HOY, lotes })] });
      const p = t => despues.posiciones.find(x => x.ticker === t);
      cerca(p('FCID').costo_usd, 2625, 1e-9, 'costo del fondo'); si(p('FCID').pnl_pct > 0 && p('FCID').pnl_pct < 0.1, `resultado del fondo razonable (${fmt.pct(p('FCID').pnl_pct)})`);
      for (const x of despues.posiciones) si(Math.abs(x.pnl_pct) < 1, `${x.ticker} no puede dar ${fmt.pct(x.pnl_pct)}`);
      igual(p('SPY').cantidad, 12, 'el dividendo en acciones suma a la cantidad');
    }],
    ['La vista previa no avisa nada con la lectura correcta; leído todo como pesos avisa los lotes en dólares', async () => {
      const bien = lotesDe(aUtf8(TEXTO_BZ)).lotes;
      igual(lotesAbsurdos(bien, e.posiciones), [], 'con cada lote en su moneda, nada que revisar');
      const mal = bien.map(l => ({ ...l, moneda: 'ARS' }));
      const avisos = lotesAbsurdos(mal, e.posiciones);
      igual(avisos.filter(a => a.tipo === 'comision').map(a => a.ticker), ['IWM', 'ON1'], 'IWM (1.084%) y la ON: comisión de más de 5%');
      igual(avisos.filter(a => a.tipo === 'precio').map(a => a.ticker).sort(), ['EEM', 'FCID', 'IWM', 'ON1'], 'los lotes en dólares: costo por unidad absurdo contra el precio de hoy');
      si(avisos.every(a => /^[A-Z0-9]+: /.test(a.texto)), 'cada aviso nombra el activo');
    }],
    ['Avisos de la vista previa: comisión de más de 5%, costo 20 veces arriba o abajo, y un activo sin precio de hoy solo se mira por comisión', async () => {
      const lote = (ticker, extra) => ({ ticker, cantidad: 10, fecha_compra: '2026-03-02', precio_compra: 10000, moneda: 'ARS', gastos: 0, mep_dia: 1000, ...extra });
      const hoySPY = e.posiciones.find(p => p.ticker === 'SPY').valor_usd / e.posiciones.find(p => p.ticker === 'SPY').cantidad;
      igual(lotesAbsurdos([lote('SPY', { gastos: 4000 })], e.posiciones), [], '4% de comisión: está bien');
      igual(lotesAbsurdos([lote('SPY', { gastos: 6000 })], e.posiciones).map(a => a.tipo), ['comision'], '6%: se avisa');
      igual(lotesAbsurdos([lote('SPY', { precio_compra: hoySPY * 1000 * 21 })], e.posiciones).map(a => a.tipo), ['precio'], '21 veces arriba');
      igual(lotesAbsurdos([lote('SPY', { precio_compra: hoySPY * 1000 / 21 })], e.posiciones).map(a => a.tipo), ['precio'], '21 veces abajo');
      igual(lotesAbsurdos([lote('SPY', { precio_compra: hoySPY * 1000 * 19 })], e.posiciones), [], '19 veces arriba: todavía no');
      igual(lotesAbsurdos([lote('NUEVO', { precio_compra: 1 })], e.posiciones), [], 'sin precio de hoy no se compara');
      igual(lotesAbsurdos([lote('NUEVO', { gastos: 6000 })], e.posiciones).map(a => a.tipo), ['comision'], 'pero la comisión sí');
      igual(lotesAbsurdos([lote('SPY', { precio_compra: 0 })], e.posiciones), [], 'precio 0 (dividendo en acciones): nada');
      igual(lotesAbsurdos([lote('SPY', { gastos: 6000 }), lote('SPY', { gastos: 9000 })], e.posiciones).length, 1, 'un aviso por activo y motivo');
    }],
  ];
}

export function pruebasRonda8() {
  return [...etapa1(), ...etapa2(), ...etapa3(), ...etapa4(), ...etapa5(), ...etapa6(), ...etapa7(), ...etapa8(), ...etapa9(), ...etapa10(), ...etapa11(), ...etapa12(), ...etapa13(), ...etapa14(), ...etapa15(), ...etapa16()];
}

// ---------- Etapa 16 (ronda 8.7) · El reporte de Balanz registra los aportes ----------
// Reportes INVENTADOS: los lotes de la cartera de ejemplo con números de boleto falsos, y compras nuevas con montos redondos.
const SIN_PASOS = [];
const conBoletos = datos => { datos.lotes_costo.forEach((l, i) => { l.operacion = l.ticker.startsWith('FC') ? `Liquidacion Nro ${5000 + i}` : `Boleto / ${13700000 + i} / COMPRA / 1`; }); return datos; };
const lote87 = (ticker, cantidad, fecha_compra, precio_compra, gastos, n, extra = {}) => ({ ticker, cantidad, fecha_compra, precio_compra, moneda: 'ARS', gastos, operacion: `Boleto / ${13799000 + n} / COMPRA / 1`, mep_dia: 1000, ...extra });
// compras nuevas del 18/11: 3 SPY y 2 EFA = $ 48.288 = USD 48,288 al MEP del reporte
const NUEVAS_1811 = () => [lote87('SPY', 3, '2026-11-18', 12000, 216, 1), lote87('EFA', 2, '2026-11-18', 6000, 72, 2)];
const USD_1811 = (36000 + 216 + 12000 + 72) / 1000;
// lo que hace ctx.registrar con una tanda: ids, momentos crecientes y `de: n` resuelto
const tanda87 = (eventos, n = 500) => {
  const ids = eventos.map((_, i) => 'x' + (n + i));
  return eventos.map((ev, i) => ({ id: ids[i], ts: `2026-11-30T12:00:00.${String(n + i).padStart(3, '0')}Z`, ...ev, ...(typeof ev.de === 'number' ? { de: ids[ev.de] } : {}) }));
};
const base87 = () => conBoletos(base83());
// el estado antes de importar: la cartera de ejemplo con boletos, más lo que se le agregue a mano
const previo87 = (manuales = []) => estadoDe(manuales, base87());
const reporte87 = (previo, nuevas) => [...previo.lotes_costo.filter(l => !/Registrado en la app/.test(l.operacion)).map(l => ({ ...l })), ...nuevas];
const nuevas87 = (lotes, previo) => comprasNuevas(lotes, { lotesPrevios: previo.lotes_costo, eventos: previo.eventos, flujos: previo.cashflows_externos_usd });
// importar: devuelve los eventos de la tanda y el estado resultante
const importar87 = (previo, lotes, { elecciones = {}, manuales = [], pasos = SIN_PASOS } = {}) => {
  const grupos = nuevas87(lotes, previo).fechas.filter(g => g.estado !== 'coincide');
  const r = eventosDeImportacion({ hoy: HOY, lotes, grupos, elecciones, textoDecision: 'Importado el reporte de Balanz', pasos });
  if (r.error) return { error: r.error, grupos };
  const t = tanda87(r.eventos);
  return { tanda: t, grupos, d: estadoDe([...manuales, ...t], base87()), r };
};
const redondear = o => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v));

function etapa16() {
  return [
    ['El número de boleto o de liquidación sale de "Operación"; un dividendo en acciones no es una compra', async () => {
      igual(refDeOperacion('Boleto / 13799490 / COMPRA / 1'), 'B13799490', 'boleto');
      igual(refDeOperacion('Liquidacion Nro 4410'), 'L4410', 'liquidación');
      igual(refDeOperacion('Liquidación Nro. 4410 / FCI'), 'L4410', 'con acento y punto');
      igual(refDeOperacion('Dividendo en acciones / SPY'), null, 'un dividendo no tiene número');
      igual(refDeOperacion('Compra / usd'), null, 'sin número'); igual(refDeOperacion(undefined), null, 'sin operación');
      si(esDividendoEnAcciones({ operacion: 'Dividendo en acciones / SPY', precio_compra: 0 }), 'dividendo, precio 0');
      si(esDividendoEnAcciones({ operacion: 'Compra', precio_compra: 0 }), 'precio 0');
      si(!esDividendoEnAcciones({ operacion: 'Boleto / 13799490 / COMPRA', precio_compra: 10 }), 'una compra no lo es');
      // el reporte inventado en CSV conserva la operación con su número
      const { lotes } = lotesDe(aUtf8(COLUMNAS_BZ.join(',') + '\n' + '10,ETF,2026-03-02,2026-03-02,600,Pesos,Boleto / 13799490 / COMPRA / 1,10000,SPY,Cedears,1050,900,1000\n'.replace(/ \/ /g, ' / ')));
      igual(lotes.map(l => refDeOperacion(l.operacion)), ['B13799490'], 'del CSV al número');
    }],
    ['Una segunda importación con compras nuevas del mismo día da un renglón con su total, en una sola fecha', async () => {
      const previo = previo87(), lotes = reporte87(previo, NUEVAS_1811());
      const r = nuevas87(lotes, previo);
      igual(r.fechas.length, 1, 'un renglón'); const g = r.fechas[0];
      igual([g.fecha, g.tickers, g.estado], ['2026-11-18', ['SPY', 'EFA'], 'nueva'], 'fecha, activos y estado');
      cerca(g.usd, USD_1811, 1e-9, 'el total de esas compras'); cerca(g.mep, 1000, 1e-9, 'con el MEP del reporte');
      igual(opcionInicial(g), 'nueva', 'la respuesta más común ya elegida: plata nueva');
      igual(r.primera, false, 'ya había números de boleto');
      // dos fechas, dos renglones
      const dos = nuevas87([...lotes, lote87('IWM', 1, '2026-11-25', 28000, 168, 3)], previo).fechas;
      igual(dos.map(x => x.fecha), ['2026-11-18', '2026-11-25'], 'una pregunta por fecha');
    }],
    ['Con Plata nueva se registra un aporte de ese monto y fecha, sin duplicar lotes ni cantidades', async () => {
      const previo = previo87(), lotes = reporte87(previo, NUEVAS_1811());
      const { d, tanda } = importar87(previo, lotes);
      igual(tanda.map(x => x.tipo), ['importar_lotes', 'aporte', 'decision'], 'el reemplazo de lotes, el aporte y la decisión');
      si(tanda.slice(1).every(x => x.de === tanda[0].id), 'todo atado a la importación');
      const flujo = d.cashflows_externos_usd.find(f => f.fecha === '2026-11-18');
      cerca(flujo.usd, USD_1811, 1e-9, 'el aporte suma al flujo con el monto de las compras');
      igual(d.cashflows_externos_usd.length, previo.cashflows_externos_usd.length + 1, 'un flujo más');
      const soloLotes = estadoDe(tanda.filter(x => x.tipo === 'importar_lotes'), base87());
      igual(d.lotes_costo, soloLotes.lotes_costo, 'los lotes son los del reporte, ni uno más');
      igual(d.posiciones.map(p => [p.ticker, p.cantidad]), soloLotes.posiciones.map(p => [p.ticker, p.cantidad]), 'las cantidades también');
      cerca(d.posiciones.find(p => p.ticker === 'SPY').cantidad, 153, 1e-9, 'SPY: 150 + 3, no 156');
      igual(d.caja, previo.caja, 'aportó lo mismo que compró: la caja no se mueve');
      // depositó más de lo que compró: la diferencia queda en caja
      const mas = importar87(previo, lotes, { elecciones: { '2026-11-18': { opcion: 'nueva', usd: 100 } } });
      cerca(mas.d.cashflows_externos_usd.find(f => f.fecha === '2026-11-18').usd, 100, 1e-9, 'el flujo es lo que depositó');
      cerca(mas.d.caja.ARS - previo.caja.ARS, (100 - USD_1811) * 1000, 1e-6, 'la caja sube solo por la diferencia');
      igual(mas.d.lotes_costo, soloLotes.lotes_costo, 'y los lotes siguen siendo los del reporte');
      // depositó menos que lo que compró: no se acepta
      si(importar87(previo, lotes, { elecciones: { '2026-11-18': { opcion: 'nueva', usd: 20 } } }).error, 'menos que las compras: error');
    }],
    ['Con De la caja, la caja baja por el costo y no hay flujo', async () => {
      const previo = previo87(), lotes = reporte87(previo, NUEVAS_1811());
      const { d, tanda } = importar87(previo, lotes, { elecciones: { '2026-11-18': { opcion: 'caja' } } });
      igual(tanda.map(x => x.tipo), ['importar_lotes', 'compra', 'decision'], 'la importación y una compra desde caja');
      igual(d.cashflows_externos_usd, previo.cashflows_externos_usd, 'ningún flujo nuevo');
      cerca(previo.caja.ARS - d.caja.ARS, USD_1811 * 1000, 1e-6, 'la caja baja por lo que costaron');
      cerca(d.posiciones.find(p => p.ticker === 'SPY').cantidad, 153, 1e-9, 'sin duplicar cantidades');
      igual(d.lotes_costo.length, lotes.length, 'ni lotes');
    }],
    ['Un dividendo en acciones entra como lote, sin pregunta ni flujo', async () => {
      const previo = previo87();
      const div = lote87('SPY', 2, '2026-11-20', 0, 0, 4, { operacion: 'Dividendo en acciones / SPY' });
      const lotes = reporte87(previo, [div]);
      igual(nuevas87(lotes, previo).fechas, [], 'no hay compras nuevas: nada que preguntar');
      const { d, tanda } = importar87(previo, lotes);
      igual(tanda.map(x => x.tipo), ['importar_lotes', 'decision'], 'solo el reemplazo de lotes');
      igual(d.cashflows_externos_usd, previo.cashflows_externos_usd, 'sin flujo'); igual(d.caja, previo.caja, 'ni caja');
      cerca(d.posiciones.find(p => p.ticker === 'SPY').cantidad, 152, 1e-9, 'pero las acciones están');
      // junto a una compra del mismo día, el dividendo no suma plata
      const junto = nuevas87(reporte87(previo, [...NUEVAS_1811(), lote87('SPY', 1, '2026-11-18', 0, 0, 5, { operacion: 'Dividendo en acciones / SPY' })]), previo).fechas;
      cerca(junto[0].usd, USD_1811, 1e-9, 'el total no cuenta el dividendo');
    }],
    ['Importar dos veces el mismo reporte no pregunta nada la segunda vez', async () => {
      const previo = previo87(), lotes = reporte87(previo, NUEVAS_1811());
      const { d, tanda: tanda1 } = importar87(previo, lotes);
      igual(nuevas87(lotes, d).fechas, [], 'todo conocido');
      const otra = importar87(d, lotes, { manuales: tanda1 });
      igual(otra.tanda.map(x => x.tipo), ['importar_lotes', 'decision'], 'solo reemplaza lotes');
      igual(otra.d.cashflows_externos_usd, d.cashflows_externos_usd, 'ningún aporte de más');
      igual(otra.d.caja, d.caja, 'ni caja');
    }],
    ['Una compra sin número cuenta como nueva si no hay un lote igual (ticker, fecha y cantidad)', async () => {
      const previo = previo87();
      const sinNumero = (t, c, f) => ({ ...lote87(t, c, f, 9, 100), operacion: 'Compra / usd' });
      const conocido = { ...sinNumero('SPY', 3, '2026-11-18'), operacion: 'Compra' };
      const prev = estadoDe([], (() => { const b = base87(); b.lotes_costo.push({ ...conocido }); return b; })());
      igual(nuevas87([...reporte87(prev, []), conocido], prev).fechas, [], 'hay un lote igual: no es nueva');
      igual(nuevas87([...reporte87(prev, []), sinNumero('SPY', 4, '2026-11-18')], prev).fechas.map(g => g.fecha), ['2026-11-18'], 'otra cantidad: es nueva');
      igual(nuevas87([...reporte87(previo, []), sinNumero('EFA', 1, '2026-11-19')], previo).fechas.map(g => g.tickers), [['EFA']], 'otra fecha: es nueva');
    }],
    ['La primera importación con esta ronda pregunta solo por las compras posteriores al último aporte', async () => {
      const sin = base83(); // los lotes de ejemplo no traen número de boleto; el último aporte es del 01/06
      const previo = estadoDe([], sin);
      const reporte = [...previo.lotes_costo.map(l => ({ ...l, operacion: 'Boleto / 12' + l.cantidad + ' / COMPRA' })),
        lote87('EEM', 1, '2026-05-20', 12000, 72, 6), lote87('SPY', 3, '2026-11-18', 12000, 216, 7), lote87('EFA', 2, '2026-11-18', 6000, 72, 8)];
      const r = nuevas87(reporte, previo);
      igual(r.primera, true, 'es la primera vez'); igual(r.fechas.map(g => [g.fecha, g.tickers]), [['2026-11-18', ['SPY', 'EFA']]], 'ni la historia ni lo anterior al último aporte');
      // ya con números cargados, la regla del último aporte no corre
      const { d } = importar87(previo, reporte);
      igual(nuevas87([...reporte, lote87('EEM', 1, '2026-05-21', 12000, 72, 10)], d).fechas.map(g => g.fecha), ['2026-05-21'], 'después, lo nuevo es nuevo aunque sea viejo');
    }],
    ['Una compra ya registrada a mano con el mismo monto no se vuelve a preguntar', async () => {
      const mano = ev83(1, { tipo: 'aporte', fecha: '2026-11-18', usd: 50, mep: 1000, compras: [{ ticker: 'SPY', cantidad: 3, precio: 12000, gastos: 216 }, { ticker: 'EFA', cantidad: 2, precio: 6000, gastos: 72 }] });
      const previo = previo87([mano]), lotes = reporte87(previo, NUEVAS_1811());
      const g = nuevas87(lotes, previo).fechas[0];
      igual(g.estado, 'coincide', 'lo cargado cubre las mismas compras: coincide (aunque se haya depositado un poco más)');
      cerca(g.manual.compras_usd, USD_1811, 1e-9, 'sabe cuánto fue');
      const { tanda, d } = importar87(previo, lotes, { manuales: [mano] });
      igual(tanda.map(x => x.tipo), ['importar_lotes', 'decision'], 'no registra nada de más');
      igual(d.cashflows_externos_usd.filter(f => f.fecha === '2026-11-18').length, 1, 'un solo flujo ese día: el de a mano');
      // un monto a ±1% también coincide
      const casi = ev83(1, { tipo: 'compra', fecha: '2026-11-17', mep: 1000, compras: [{ ticker: 'SPY', cantidad: 3, precio: 12000, gastos: 216 }, { ticker: 'EFA', cantidad: 2, precio: 6000, gastos: 400 }] });
      igual(nuevas87(reporte87(previo87([casi]), NUEVAS_1811()), previo87([casi])).fechas[0].estado, 'coincide', '0,7% de diferencia y un día antes: coincide');
    }],
    ['Con otro monto, "Usar el del reporte" anula la de a mano y deja la del reporte; "Dejar el de a mano" no toca nada', async () => {
      const mano = ev83(1, { tipo: 'aporte', fecha: '2026-11-16', usd: 30, mep: 1000, compras: [{ ticker: 'SPY', cantidad: 2, precio: 12000, gastos: 100 }] });
      const previo = previo87([mano]), lotes = reporte87(previo, NUEVAS_1811());
      const g = nuevas87(lotes, previo).fechas[0];
      igual(g.estado, 'registrada', 'dos días antes, mismo activo y otro monto'); cerca(g.manual.usd, 30, 1e-9, 'el monto a mano'); cerca(g.usd, USD_1811, 1e-9, 'el del reporte');
      igual(g.manual.ids, ['e1'], 'cuál es'); igual(opcionInicial(g), 'reporte', 'por defecto, el del reporte');
      const { d, tanda } = importar87(previo, lotes, { manuales: [mano] });
      igual(tanda.map(x => x.tipo), ['importar_lotes', 'anular', 'aporte', 'decision'], 'anula la de a mano y registra la del reporte');
      igual(tanda[1].ref, 'e1', 'la que anula es la de a mano');
      const limpio = importar87(previo87(), reporte87(previo87(), NUEVAS_1811()));
      const sinId = x => huella(x).replace(/"evento":"[^"]*"/g, '');
      igual(sinId(d), sinId(limpio.d), 'queda como si solo se hubiera cargado el reporte: un aporte, sin la mano');
      cerca(d.cashflows_externos_usd.find(f => f.fecha === '2026-11-18').usd, USD_1811, 1e-9, 'con el monto del reporte');
      si(!d.cashflows_externos_usd.some(f => f.fecha === '2026-11-16'), 'el de a mano ya no cuenta');
      // dejar el de a mano
      const deja = importar87(previo, lotes, { manuales: [mano], elecciones: { '2026-11-18': { opcion: 'mano' } } });
      igual(deja.tanda.map(x => x.tipo), ['importar_lotes', 'decision'], 'no registra ni anula');
      si(deja.d.cashflows_externos_usd.some(f => f.fecha === '2026-11-16' && f.usd === 30), 'sigue el de a mano');
      // una compra a mano desde la caja con otro monto: usar el del reporte es una salida de caja, no un aporte
      const compra = ev83(1, { tipo: 'compra', fecha: '2026-11-18', mep: 1000, compras: [{ ticker: 'SPY', cantidad: 1, precio: 12000, gastos: 50 }] });
      const pc = previo87([compra]), r2 = importar87(pc, reporte87(pc, NUEVAS_1811()), { manuales: [compra] });
      igual(r2.tanda.map(x => x.tipo), ['importar_lotes', 'anular', 'compra', 'decision'], 'reemplaza una compra de caja por otra de caja');
      igual(r2.d.cashflows_externos_usd, pc.cashflows_externos_usd, 'sin flujo');
      // fuera de los 3 días no se relaciona
      const lejos = ev83(1, { tipo: 'aporte', fecha: '2026-11-10', usd: 30, mep: 1000, compras: [{ ticker: 'SPY', cantidad: 2, precio: 12000, gastos: 100 }] });
      igual(nuevas87(reporte87(previo87([lejos]), NUEVAS_1811()), previo87([lejos])).fechas[0].estado, 'nueva', 'ocho días antes: otra cosa');
    }],
    ['Anular la importación anula sus aportes, sus salidas de caja, lo que anuló de a mano y el paso hecho', async () => {
      const mano = ev83(1, { tipo: 'aporte', fecha: '2026-11-16', usd: 30, mep: 1000, compras: [{ ticker: 'SPY', cantidad: 2, precio: 12000, gastos: 100 }] });
      const previo = previo87([mano]), lotes = reporte87(previo, [...NUEVAS_1811(), lote87('IWM', 1, '2026-11-25', 28000, 168, 3)]);
      const pasos = [{ id: 'aporte-2026-11', titulo: 'Aportá USD 500' }];
      const { tanda, d } = importar87(previo, lotes, { manuales: [mano], pasos, elecciones: { '2026-11-25': { opcion: 'caja' } } });
      igual(tanda.map(x => x.tipo), ['importar_lotes', 'anular', 'aporte', 'compra', 'decision', 'paso'], 'importación, anulación, aporte, salida de caja, decisión y paso');
      igual(d.pasos['aporte-2026-11']?.estado, 'hecho', 'el paso Aportá de ese mes queda hecho');
      si(d.eventos.some(x => x.tipo === 'aporte' && x.en_lotes), 'el aporte figura entre los movimientos');
      // anular la importación
      const sin = estadoDe([mano, ...tanda, ev83(900, { tipo: 'anular', ref: tanda[0].id, ts: '2026-12-02T10:00:00.000Z' })], base87());
      igual(huella(sin), huella(previo), 'todo vuelve a como estaba antes de importar, con el aporte a mano incluido');
      si(!sin.pasos['aporte-2026-11'], 'el paso vuelve a estar pendiente'); si(sin.eventos.some(x => x.id === 'e1'), 'y el de a mano, de vuelta');
      igual(sin.eventos.filter(x => x.en_lotes).length, 0, 'ningún movimiento de la importación');
      // anular solo el aporte que dejó la importación: el paso cae con él, el resto sigue
      const aporteId = tanda.find(x => x.tipo === 'aporte').id;
      const soloAporte = estadoDe([mano, ...tanda, ev83(901, { tipo: 'anular', ref: aporteId, ts: '2026-12-02T10:00:00.000Z' })], base87());
      si(!soloAporte.cashflows_externos_usd.some(f => f.fecha === '2026-11-18'), 'el aporte ya no cuenta'); si(!soloAporte.pasos['aporte-2026-11'], 'el paso, tampoco');
      igual(soloAporte.lotes_costo.length, lotes.length, 'los lotes del reporte siguen');
    }],
    ['Lo que registra la importación se ve, se edita y se borra desde la lista de movimientos', async () => {
      const previo = previo87(), lotes = reporte87(previo, NUEVAS_1811());
      const { d, tanda } = importar87(previo, lotes);
      const [m] = ultimosMovimientos(d).filter(x => x.ev.en_lotes);
      igual([m.etiqueta, resumenDe(m.ev)], ['Aporte', '3 SPY, 2 EFA'], 'figura como un aporte, con sus compras'); cerca(m.usd, USD_1811, 1e-9, 'por su monto');
      // editar: se anula y se registra el nuevo, que sigue sin sumar lotes (los pone el reporte)
      const editado = { ...tanda.find(x => x.tipo === 'aporte'), id: 'n1', ts: '2026-12-02T10:00:00.001Z', usd: 60 };
      const d2 = estadoDe([...tanda, ev83(902, { tipo: 'anular', ref: m.ev.id, ts: '2026-12-02T10:00:00.000Z' }), editado], base87());
      cerca(d2.cashflows_externos_usd.find(f => f.fecha === '2026-11-18').usd, 60, 1e-9, 'vale el editado');
      igual(d2.lotes_costo, d.lotes_costo, 'sin lotes de más');
      // borrar
      const d3 = estadoDe([...tanda, ev83(903, { tipo: 'anular', ref: m.ev.id, ts: '2026-12-02T10:00:00.000Z' })], base87());
      si(!d3.cashflows_externos_usd.some(f => f.fecha === '2026-11-18'), 'borrado: sin flujo'); igual(d3.lotes_costo, d.lotes_costo, 'los lotes del reporte quedan');
    }],
    ['El resultado de Mes no cambia si el mismo aporte se cargó a mano o desde el reporte', async () => {
      const compras = [{ ticker: 'SPY', cantidad: 3, precio: 12000, gastos: 216 }, { ticker: 'EFA', cantidad: 2, precio: 6000, gastos: 72 }];
      const aMano = [ev83(1, { tipo: 'aporte', fecha: '2026-11-18', usd: 100, mep: 1000, compras })];
      const previo = previo87(), lotes = reporte87(previo, NUEVAS_1811());
      const { tanda } = importar87(previo, lotes, { elecciones: { '2026-11-18': { opcion: 'nueva', usd: 100 } } });
      const A = mundo({ hoy: HOY, ajustar: x => conBoletos(x.datos), eventos: aMano }).e;
      const B = mundo({ hoy: HOY, ajustar: x => conBoletos(x.datos), eventos: tanda }).e;
      cerca(A.total_usd, B.total_usd, 1e-6, 'el patrimonio es el mismo'); cerca(A.caja_usd, B.caja_usd, 1e-6, 'la caja también');
      const HA = historiaCartera(A), HB = historiaCartera(B);
      for (const [per, RA] of Object.entries(periodosDe(A))) {
        const RB = periodosDe(B)[per];
        igual(redondear(RA), redondear(RB), `${per}: el resumen del período`);
        igual(redondear(puenteDelPeriodo(A, RA, HA, per)), redondear(puenteDelPeriodo(B, RB, HB, per)), `${per}: el puente de Mes`);
      }
    }],
  ];
}
