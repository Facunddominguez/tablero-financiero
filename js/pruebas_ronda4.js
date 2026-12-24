// Pruebas públicas de la ronda 4 (sin datos privados): qué se muestra y dónde. Corren junto con js/pruebas_publicas.js.
import { fuentesDe } from './noticias.js';
import { igual, si, mundo } from './pruebas_ronda2.js';
import { planificador } from './motor.js';
import { ventanaCorta } from './precios.js';
import { comprasPuntuadas, porEmpresa, usdCorto, ventasDestacadas } from './directivos.js';
import { necesidades, ALIAS, NECESITA } from './rutas.js';
import { leerArchivosMercado, DIFERIDOS } from './sync.js';
import { INFORMES } from './ui/informes.js';
import { GRUPOS } from './ui/menu.js';
import { unaOracion, lecturasParaHoy, textoSemaforoHoy, textoClimaHoy, contarResumen, lineasParaSaber, paraSaber, MAXIMO_LINEAS } from './hoy.js';

function etapa1() {
  return [
    ['Noticias: una noticia que juntó el mismo hecho en varios medios los muestra todos; si no, el suyo', async () => {
      const sola = { medio: 'Reuters', url: 'https://x/1', idioma: 'en', fuente: 'Google News' };
      igual(fuentesDe(sola), [{ medio: 'Reuters', url: 'https://x/1', idioma: 'en' }], 'una fuente');
      const junta = { ...sola, fuentes: [{ medio: 'Reuters', url: 'https://x/1', idioma: 'en' }, { medio: 'Infobae', url: 'https://x/2', idioma: 'es' }] };
      igual(fuentesDe(junta).map(f => f.medio), ['Reuters', 'Infobae'], 'todas las fuentes');
      igual(fuentesDe({ ...sola, fuentes: [] }).map(f => f.medio), ['Reuters'], 'sin lista, la propia');
      si(fuentesDe({ fuente: 'SEC', medio: 'SEC EDGAR', url: 'https://sec/1' })[0].medio === 'SEC EDGAR', 'SEC');
    }],
  ];
}

// ---------- etapa 2 · Hoy en una pantalla y media ----------
const dias = (...filas) => Object.fromEntries(filas.map(([f, semaforo, clima, motivo]) => [f, { semaforo, clima, motivo }]));
const con = (e, d, hoy = e.hoy) => ({ ...e, hoy, semaforo_dias: d });

function etapa2() {
  return [
    ['Hoy: el paso de compra lleva una línea principal (qué, cuánto, límite y ventana) y el resto queda en el detalle', async () => {
      const e = mundo().e, plan = planificador(e, e.hoy);
      const aporte = plan.pasos.find(p => p.id.startsWith('aporte-'));
      si(aporte?.compacto?.principal, 'sin línea principal');
      si(/^Comprá \d+ EEM \(límite \$\s[\d.]+\)/.test(aporte.compacto.principal) && /hoy de 11:30 a 17:30\.$/.test(aporte.compacto.principal), aporte.compacto.principal);
      si(!/precio justo|en pantalla|precios de las/.test(aporte.compacto.principal), 'el precio justo y la hora van en el detalle');
      si(aporte.como.some(c => /precio justo/.test(c)) && aporte.como.some(c => /Hoy salteá EFA/.test(c)), 'el detalle conserva todo lo de antes');
      const reinv = plan.pasos.find(p => p.id.startsWith('reinvertir-'));
      si(/^Comprá 6 EEMD \(límite USD 10,63\)/.test(reinv.compacto.principal), reinv.compacto.principal);
    }],
    ['Hoy: si hoy conviene esperar, la línea principal dice por qué sin repetir el detalle', async () => {
      const e = mundo({ hoy: '2026-12-08' }).e, plan = planificador(e, e.hoy);
      const linea = plan.pasos.find(p => p.compacto)?.compacto.principal;
      si(/hoy no se opera \(no opera BYMA \(feriado argentino: Inmaculada/.test(linea) && /miércoles 9 de diciembre, de 11:30 a 17:30/.test(linea), linea);
      si(/^hoy de 11:30 a 17:30$/.test(ventanaCorta(mundo().e.feriados, '2026-11-30')), 'día normal');
    }],
    ['Hoy: una oración por línea', async () => {
      igual(unaOracion('Primera frase. Segunda frase.'), 'Primera frase.', 'corta en la primera');
      igual(unaOracion('Sin punto final'), 'Sin punto final', 'sin cambios');
      igual(unaOracion('Ex dividendo de SPY (en cartera) el jue 03/12'), 'Ex dividendo de SPY (en cartera) el jue 03/12', 'los números con punto no cortan');
      si(unaOracion('palabra '.repeat(40), 60).length <= 60, 'tope de largo');
    }],
    ['Hoy: el semáforo y el clima solo el día que cambian de color, o los lunes si siguen en rojo', async () => {
      const base = mundo({ hoy: '2026-12-02' }).e; // miércoles
      const rojo = 'Argentina en rojo: lo ponen así las acciones argentinas afuera (−21,4%).';
      let l = lecturasParaHoy(con(base, dias(['2026-12-01', 'amarillo', 'atento', rojo], ['2026-12-02', 'rojo', 'atento', rojo])));
      si(l.semaforo?.tipo === 'cambio' && l.semaforo.antes === 'amarillo' && l.semaforo.valor === 'rojo' && !l.clima, JSON.stringify(l));
      igual(textoSemaforoHoy(l.semaforo), 'El semáforo argentino pasó de amarillo a rojo: lo ponen así las acciones argentinas afuera (−21,4%).', 'una oración');
      l = lecturasParaHoy(con(base, dias(['2026-11-26', 'amarillo', 'atento'], ['2026-11-27', 'rojo', 'atento', rojo], ['2026-12-01', 'rojo', 'atento', rojo], ['2026-12-02', 'rojo', 'atento', rojo])));
      si(!l.semaforo && !l.clima, 'siguió en rojo un miércoles: no aparece: ' + JSON.stringify(l));
      const lunes = mundo({ hoy: '2026-11-30' }).e;
      l = lecturasParaHoy(con(lunes, dias(['2026-11-27', 'rojo', 'tenso', rojo], ['2026-11-28', 'rojo', 'tenso', rojo])));
      si(l.semaforo?.tipo === 'semanal' && l.clima?.tipo === 'semanal', 'el lunes se recuerda: ' + JSON.stringify(l));
      igual(textoClimaHoy(l.clima), 'El clima de mercado sigue tenso.', 'clima en tenso');
      l = lecturasParaHoy(con(lunes, dias(['2026-11-27', 'verde', 'tranquilo'], ['2026-11-28', 'verde', 'tranquilo'])));
      si(!l.semaforo && !l.clima, 'verde y tranquilo no se recuerdan');
      l = lecturasParaHoy(con(base, dias(['2026-12-01', 'verde', 'tranquilo'], ['2026-12-02', 'verde', 'atento'])));
      si(!l.semaforo && l.clima?.antes === 'tranquilo' && l.clima.valor === 'atento', 'el clima también');
      si(!lecturasParaHoy(con(base, null)).semaforo, 'sin registro no hay nada');
      // el día después de un cambio todavía se muestra (por si no se abrió ese día), el siguiente ya no
      const cambio = dias(['2026-12-01', 'amarillo', 'atento'], ['2026-12-02', 'rojo', 'atento', rojo]);
      si(lecturasParaHoy(con(base, cambio, '2026-12-03')).semaforo?.tipo === 'cambio' && !lecturasParaHoy(con(base, cambio, '2026-12-04')).semaforo, 'ventana de un día');
    }],
    ['Hoy: "Para saber" son tres líneas como máximo y la tercera lleva al resto', async () => {
      const e = mundo().e, plan = planificador(e, e.hoy);
      const todas = lineasParaSaber(e, plan, { resumen: { id: '2026-11-28', hechos: { cartera: { noticias: [1, 2], agenda: [1], alertas: [], semaforo: { cambios: [] } }, senales: { directivos: [1], analistas: [] } } } });
      igual(todas[0].texto, 'Resumen del sábado: 3 novedades de tu cartera y 1 señal.', 'el resumen en una línea');
      igual(todas[0].destino, '#radar/resumen', 'abre el resumen completo arriba de Radar');
      si(todas.every(x => x.texto && x.destino), 'cada línea con su enlace');
      si(todas.every(x => !/\.\s+[A-ZÁÉÍÓÚ]/.test(x.texto)), 'una oración: ' + todas.map(x => x.texto).join(' | '));
      const cortas = paraSaber(todas);
      si(cortas.length <= MAXIMO_LINEAS, `${cortas.length} líneas`);
      if (todas.length > MAXIMO_LINEAS) si(cortas.at(-1).clave === 'mas' && cortas.at(-1).destino === '#hoy/saber' && new RegExp(`^Y ${todas.length - MAXIMO_LINEAS + 1} `).test(cortas.at(-1).texto), cortas.at(-1).texto);
      igual(paraSaber(todas.slice(0, 3)), todas.slice(0, 3), 'con tres, las tres');
      // las reglas incumplidas son una línea con enlace a Informes; las que cumplen no aparecen
      const regla = todas.find(x => x.clave === 'reglas');
      si(regla && regla.destino === '#informes/trimestral' && /^Regla R6B incumplida/.test(regla.texto), JSON.stringify(regla));
      si(!lineasParaSaber(e, { reglas: [{ id: 'R1', nivel: 'ok' }], pasos: [] }).some(x => x.clave === 'reglas'), 'sin reglas incumplidas no hay línea');
    }],
    ['Hoy: el resumen se cuenta por sus hechos y, sin ellos, por sus líneas', async () => {
      igual(contarResumen({ secciones: { cartera: ['Una noticia.', 'Otra.'], senales: ['Sin señales explícitas esta semana.'] } }), { cartera: 2, senales: 0 }, 'sin hechos');
      igual(contarResumen({ hechos: { cartera: { noticias: [1], agenda: [], alertas: [1, 2], semaforo: { cambios: [1] } }, senales: { directivos: [1, 2], analistas: [1] } } }), { cartera: 4, senales: 3 }, 'con hechos');
    }],
  ];
}

// ---------- etapa 3 · Radar más corto ----------
function etapa3() {
  return [
    ['Radar: una fila por empresa con cuántos directivos, el monto total y el mejor puntaje', async () => {
      const e = mundo().e, { accionables, otras } = comprasPuntuadas(e);
      const filas = porEmpresa(accionables, 60);
      igual(filas.map(f => f.t), ['NVDA', 'KO', 'AAPL'], 'las empresas accionables, la de mejor puntaje primero');
      const nvda = filas[0];
      si(nvda.directivos === 2 && nvda.monto === 300000 && nvda.mejor === 74 && nvda.senal && nvda.compras.length === 2, JSON.stringify({ ...nvda, compras: nvda.compras.length }));
      si(!filas.find(f => f.t === 'AAPL').senal && filas.find(f => f.t === 'KO').senal, 'la señal es de lo accionable que llega al umbral');
      igual(porEmpresa(otras, 60).map(f => [f.t, f.directivos, f.mejor]), [['SINCEDEAR', 1, 88]], 'sin CEDEAR, aparte');
      // un directivo con dos compras cuenta una vez; sin monto no se inventa uno
      const doble = porEmpresa([{ t: 'X', empresa: 'X', dueno: 'A', puntaje: 50, monto: 1000 }, { t: 'X', empresa: 'X', dueno: 'A', puntaje: 70, monto: null }], 60);
      si(doble[0].directivos === 1 && doble[0].monto === 1000 && doble[0].sinMonto && doble[0].mejor === 70, JSON.stringify(doble[0]));
      igual([usdCorto(22931000), usdCorto(48106), usdCorto(950)].map(t => t.replace(/\s/g, ' ')), ['USD 22,9 M', 'USD 48 mil', 'USD 950'], 'montos cortos');
    }],
    ['Radar: las ventas de empresas que no tenés quedan aparte de las de lo que tenés', async () => {
      const e = mundo().e, ventas = ventasDestacadas(e);
      igual(ventas.map(v => v.t), ['NVDA'], 'solo las de 3 o más directivos');
    }],
  ];
}

// ---------- etapa 4 · Informes, menú y carga ----------
function etapa4() {
  return [
    ['Informes: cinco pestañas (Rendimiento, Proyección, Trimestral, Calendario y Contador) y los nombres viejos siguen abriendo lo que corresponde', async () => {
      igual(INFORMES.map(([k]) => k), ['mes', 'proyeccion', 'trimestral', 'calendario', 'contador'], 'pestañas');
      igual(INFORMES.map(([, n]) => n), ['Rendimiento', 'Proyección', 'Trimestral', 'Calendario', 'Contador'], 'nombres');
      for (const [viejo, nuevo] of Object.entries(ALIAS)) si(INFORMES.some(([k]) => 'informes/' + k === nuevo) || nuevo.startsWith('radar'), `${viejo} → ${nuevo}`);
      igual([ALIAS['informes/mensual'], ALIAS['informes/rendimiento'], ALIAS['informes/anual'], ALIAS['informes/diario']], ['informes/mes', 'informes/mes', 'informes/contador', 'radar/diario'], 'alias');
    }],
    ['Menú: dos grupos, Cargar y Ajustes, con lo que pedimos en cada uno y sin repetir ni perder nada', async () => {
      igual(GRUPOS.map(([n]) => n), ['Cargar', 'Ajustes'], 'grupos');
      igual(GRUPOS[0][1], ['importar', 'movimiento', 'decisiones', 'prediccion'], 'Excel de Balanz, movimiento, decisión y predicción');
      igual(GRUPOS[1][1], ['sincronizar', 'configuracion', 'supuestos', 'seguridad', 'respaldo', 'fuentes'], 'sincronizar, configuración, supuestos, seguridad, respaldo y fuentes');
    }],
    ['Carga: noticias, directivos, clima y argentina no se piden al abrir, sino al abrir la vista que los usa', async () => {
      igual(Object.keys(DIFERIDOS), ['noticias', 'directivos', 'clima', 'argentina'], 'los cuatro archivos');
      igual(necesidades('hoy'), [], 'Hoy no necesita ninguno');
      igual(necesidades('aportar'), [], 'Aportar tampoco');
      igual(necesidades('radar'), ['noticias', 'directivos'], 'Radar');
      igual(necesidades('cartera'), ['argentina'], 'Cartera (% del riesgo)');
      igual(necesidades('informes', 'trimestral'), ['argentina', 'clima'], 'Trimestral');
      igual(necesidades('informes', 'proyeccion'), ['argentina'], 'Proyección');
      igual([necesidades('informes', 'mes'), necesidades('informes', 'calendario'), necesidades('informes', 'contador'), necesidades('informes')], [[], [], [], []], 'el resto de Informes');
      si(Object.values(NECESITA).flatMap(v => Array.isArray(v) ? v : Object.values(v).flat()).every(k => DIFERIDOS[k]), 'todo lo que se pide existe');
    }],
    ['Carga con permiso: al abrir se leen de GitHub los archivos de siempre, sin los cuatro grandes salvo los ya bajados', async () => {
      const pedidos = [];
      const fetchFn = async url => { pedidos.push(url.split('/contents/')[1].split('?')[0]); return { ok: true, text: async () => '{"ok":1}' }; };
      const gh = { repo: 'a/b', token: 't' };
      const base = await leerArchivosMercado(gh, fetchFn);
      si(pedidos.length === 9 && !pedidos.some(p => /noticias|directivos|clima|argentina\.json/.test(p)), pedidos.join());
      igual(Object.keys(base).sort(), ['agenda', 'feriadosAr', 'historico', 'insiders', 'iaUso', 'largoPlazo', 'mercado', 'resumen', 'correcciones'].sort(), 'claves');
      pedidos.length = 0;
      const con = await leerArchivosMercado(gh, fetchFn, { extra: ['clima', 'noticias', 'inventado'] });
      si(pedidos.length === 11 && pedidos.includes('data/clima.json') && pedidos.includes('data/noticias.json') && !con.inventado, pedidos.join());
      pedidos.length = 0;
      const sola = await leerArchivosMercado(gh, fetchFn, { extra: ['directivos'], soloExtra: true });
      igual([pedidos, Object.keys(sola)], [['data/directivos.json'], ['directivos']], 'solo el pedido');
    }],
  ];
}

export function pruebasRonda4() {
  return [...etapa1(), ...etapa2(), ...etapa3(), ...etapa4()];
}
