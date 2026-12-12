// Pantalla Hoy: patrimonio, próximos pasos, tres líneas para saber y los indicadores en una fila. Lo demás está en otra vista.
import { h, fmt, fechas, aNumero } from '../util.js';
import { dialogo, campo, entrada, boton, chip, medidor, dialogoCompras, signoClase, NIVEL, proximaFecha, botonPrecios } from './comun.js';
import { marcarPrediccion } from './diario.js';
import { lineasParaSaber, paraSaber, unaOracion } from '../hoy.js';
import { resumenSinLeer } from './resumen.js';
import { avisoPrecioJusto, frescuraPrecios } from '../precios.js';

function antiguedad(e) {
  if (e.precios.origen === 'archivo') return `precios del resumen del ${fmt.fecha(e.precios.fecha_archivo)}`;
  const partes = [`precios actualizados ${fmt.hace(e.precios.generado)}`];
  if (e.precios.viejos.length) partes.push(`sin actualizar: ${e.precios.viejos.join(', ')}`);
  return partes.join(' · ');
}

function estadoLinea(ctx) {
  const e = ctx.estado;
  return h('section.estado',
    h('p.estado-etq', 'Patrimonio'),
    h('p.estado-total', h('span.moneda', 'USD'), fmt.num(e.total_usd)),
    h('p.estado-detalle',
      h('span.' + (signoClase(e.var_dia_usd) || 'plano'), `${fmt.usdSigno(e.var_dia_usd)} hoy (${fmt.pctSigno(e.var_dia_pct, 2)})`),
      h('span.sep', '·'), h('span', `${fmt.ars(e.total_ars)} a MEP ${fmt.num(e.mep, 2)}`)),
    h('p.estado-fuente',
      h('button.enlace', { type: 'button', title: 'Ver de dónde sale cada dato', onclick: () => ctx.menu('fuentes') }, antiguedad(e)),
      h('span.sep', ' · '),
      ctx.permiso ? [botonPrecios(ctx), h('span.sep', ' · ')] : null,
      h('button.linea-sync.' + ctx.sync.clase, { type: 'button', dataset: { sync: '1' }, onclick: () => ctx.menu('sincronizar') }, ctx.sync.texto)));
}

// --- acciones de un paso ---
function hecho(ctx, paso) {
  const e = ctx.estado, a = paso.accion || {};
  const marcar = (nota) => ctx.registrar({ tipo: 'paso', paso_id: paso.id, estado: 'hecho', titulo: paso.titulo, fecha: e.hoy, nota });
  if (a.tipo === 'aporte' || a.tipo === 'compra')
    return dialogoCompras(ctx, { titulo: a.tipo === 'aporte' ? 'Registrar el aporte' : 'Registrar la reinversión', compras: a.compras, usd: a.usd, externo: a.tipo === 'aporte', paso });
  if (a.tipo === 'importar') return ctx.menu('importar');
  if (a.tipo === 'prediccion') return marcarPrediccion(ctx, paso);
  if (a.tipo === 'cobro' || a.tipo === 'suscripcion' || a.tipo === 'fecha_aporte') {
    const fFecha = entrada({ type: 'date', inputmode: null, value: a.tipo === 'fecha_aporte' ? a.fecha : e.hoy, max: e.hoy });
    const fUsd = entrada({ value: fmt.num(a.usd, 2) });
    const pos = e.posiciones.find(p => p.ticker === a.ticker);
    const error = h('p.error', { role: 'alert' });
    const titulo = { cobro: 'Registrar el cobro', suscripcion: 'Registrar la suscripción', fecha_aporte: 'Fecha del aporte' }[a.tipo];
    const d = dialogo(titulo, h('form.formulario', {
      onsubmit: async ev => {
        ev.preventDefault();
        const usd = aNumero(fUsd.value), fecha = fFecha.value;
        if (!fecha || (a.tipo !== 'fecha_aporte' && !(usd > 0))) { error.textContent = 'Completá la fecha y el monto.'; return; }
        const evento = a.tipo === 'cobro' ? { tipo: 'cobro', fecha, ticker: a.ticker, clase: a.clase, usd, ref: a.ref }
          : a.tipo === 'suscripcion' ? { tipo: 'aporte', fecha, usd, mep: e.mep, compras: [{ ticker: a.ticker, cantidad: usd / pos.precio, precio: pos.precio, moneda: pos.moneda, gastos: 0 }] }
            : { tipo: 'fecha_aporte', indice: a.indice, fecha, usd: a.usd, fecha_original: a.fecha };
        await ctx.registrar(evento, { tipo: 'paso', paso_id: paso.id, estado: 'hecho', titulo: paso.titulo, fecha: e.hoy, de: 0 });
        d.close();
      },
    },
      h('div.fila-campos', campo(a.tipo === 'fecha_aporte' ? 'Fecha exacta de la transferencia' : 'Fecha', fFecha),
        a.tipo === 'fecha_aporte' ? null : campo(a.tipo === 'cobro' ? 'Te acreditaron (USD)' : 'Suscribiste (USD)', fUsd)),
      error, h('div.acciones', boton('Cancelar', () => d.close(), 'fantasma'), h('button.boton.primario', { type: 'submit' }, 'Guardar'))));
    return d;
  }
  return marcar();
}

function posponer(ctx, paso) {
  const e = ctx.estado;
  const hasta = dias => ctx.registrar({ tipo: 'paso', paso_id: paso.id, estado: 'pospuesto', hasta: fechas.sumar(e.hoy, dias), titulo: paso.titulo, fecha: e.hoy }).then(() => d.close());
  const d = dialogo('Posponer', h('div.formulario', h('p.nota', paso.titulo),
    h('div.acciones.apiladas', boton('Hasta mañana', () => hasta(1)), boton('Tres días', () => hasta(3)), boton('Una semana', () => hasta(7)))), { ancho: '22rem' });
}

function descartar(ctx, paso) {
  const nota = entrada({ inputmode: 'text', placeholder: 'Motivo (opcional)' });
  const d = dialogo('Descartar este paso', h('form.formulario', {
    onsubmit: async ev => { ev.preventDefault(); await ctx.registrar({ tipo: 'paso', paso_id: paso.id, estado: 'descartado', titulo: paso.titulo, fecha: ctx.estado.hoy, nota: nota.value.trim() || undefined }); d.close(); },
  }, h('p.nota', `"${paso.titulo}" no vuelve a aparecer. Queda anotado en el registro de decisiones.`), campo('¿Por qué?', nota),
    h('div.acciones', boton('Cancelar', () => d.close(), 'fantasma'), h('button.boton.primario', { type: 'submit' }, 'Descartar'))), { ancho: '26rem' });
}

// Acepta el ratio que publicó BYMA: desde ahí el precio justo y el límite usan el nuevo.
async function aceptarRatio(ctx, paso) {
  const a = paso.accion, num = v => fmt.num(v, Number.isInteger(v) ? 0 : 3);
  if (!confirm(`¿Usar ${num(a.ratio)} como ratio de ${a.ticker} (antes ${num(a.anterior)})? Cambia el precio justo y el límite. Si BYMA cambió el ratio, revisá en tu broker cuántos CEDEAR tenés ahora.`)) return;
  await ctx.registrar({ tipo: 'ratio_aceptado', ticker: a.ticker, ratio: a.ratio, anterior: a.anterior, fecha: ctx.estado.hoy },
    { tipo: 'decision', fecha: ctx.estado.hoy, texto: `Ratio de ${a.ticker}: acepté el de BYMA del ${fmt.fecha(a.lista)}, ${num(a.ratio)} (antes ${num(a.anterior)})` });
}

// El paso en dos renglones: título y una línea principal; el resto (por qué, cómo, precio justo, hora de los precios y papeles
// salteados) queda detrás de "Detalle".
function tarjetaPaso(ctx, paso, n) {
  const visto = () => ctx.registrar({ tipo: 'paso', paso_id: paso.id, estado: 'descartado', titulo: paso.titulo, fecha: ctx.estado.hoy, nota: 'visto' });
  const principal = paso.compacto?.principal || unaOracion(paso.porque, 170);
  const resto = paso.compacto ? [paso.porque ? h('p.paso-porque', paso.porque) : null] : [paso.porque && paso.porque !== principal ? h('p.paso-porque', paso.porque.slice(principal.length).trim()) : null];
  const hayDetalle = resto.some(Boolean) || paso.como.length || (paso.usaPrecios && ctx.estado.ratios);
  return h('li.paso' + (paso.informativo ? '.informativo' : ''),
    h('span.paso-n', { 'aria-hidden': 'true' }, paso.informativo ? '·' : n),
    h('div.paso-cuerpo',
      paso.etiqueta ? chip(paso.etiqueta, 'neutro') : null,
      h('h3', paso.titulo),
      principal ? h('p.paso-principal', principal) : null,
      h('div.paso-botones',
        paso.informativo ? [paso.accion?.tipo === 'ratio' ? boton('Usar el ratio nuevo', () => aceptarRatio(ctx, paso), 'chico') : null, boton('Visto', visto, 'chico')]
          : [boton('Hecho', () => hecho(ctx, paso), 'primario.chico'),
            paso.accion?.tipo === 'ir' ? h('a.boton.chico', { href: paso.accion.destino }, paso.accion.etiqueta) : null,
            paso.accion?.extra ? h('a.boton.chico', { href: paso.accion.extra.destino }, paso.accion.extra.etiqueta) : null,
            paso.accion?.tipo === 'menu' ? boton(paso.accion.etiqueta, () => ctx.menu(paso.accion.seccion, paso.accion.arg), 'chico') : null,
            boton('Posponer', () => posponer(ctx, paso), 'fantasma.chico'), boton('Descartar', () => descartar(ctx, paso), 'fantasma.chico')]),
      hayDetalle ? h('details.paso-detalle', h('summary', 'Detalle'),
        resto,
        paso.como.length ? h('ol.paso-como', paso.como.map(c => h('li', c))) : null,
        paso.usaPrecios ? notaPreciosDetalle(ctx) : null) : null));
}

// Con la ventana abierta y los precios viejos, lo único que importa antes de operar va a la vista, una sola vez para todos los pasos.
function alertaPrecios(ctx, tareas) {
  const e = ctx.estado, f = e.ratios && tareas.some(p => p.usaPrecios) ? frescuraPrecios(e) : null;
  if (!f?.sugerir || avisoPrecioJusto(e)) return null;
  return h('p.paso-alerta', `Los precios de los límites tienen ${f.minutos < 120 ? `${f.minutos} minutos` : `más de ${Math.floor(f.minutos / 60)} horas`}: actualizalos antes de operar.`,
    ctx.permiso ? [' ', botonPrecios(ctx)] : null);
}

// La hora de los precios y, con la ventana abierta y precios viejos, el botón para pedirlos.
function notaPreciosDetalle(ctx) {
  const e = ctx.estado, f = e.ratios ? frescuraPrecios(e) : null;
  if (!f) return null;
  return h('div.nota-precios',
    !avisoPrecioJusto(e) ? h('p.nota', `Precio justo y límite calculados con precios ${f.hora}.`) : null,
    f.sugerir ? h('div.aviso.alerta', ctx.permiso ? botonPrecios(ctx) : h('small', 'Para pedir precios nuevos desde acá, activá la sincronización (⋯ → Sincronizar).')) : null);
}

// Núcleo, emergencia y satélites en una fila. Las fechas estimadas de cada objetivo están en Informes → Proyección.
function indicadores(e) {
  const d = e.datos, [nMin, nMax] = d.nucleo.rango_LP, R5 = d.reglas.find(r => r.id === 'R5'), objSat = R5?.objetivo ?? 0.2;
  const ind = (titulo, valor, meta, med) => h('a.indicador', { href: '#informes/proyeccion', title: 'Ver cuándo llega cada objetivo (Informes → Proyección)' }, h('p.indicador-etq', titulo), h('p.indicador-valor', valor), med, h('p.indicador-meta', meta));
  return h('section.indicadores.compactos', { 'aria-label': 'Indicadores' },
    ind('Núcleo', fmt.pct(e.nucleo_lp), `objetivo ${fmt.pct(d.nucleo.peso_en_LP_objetivo, 0)}`,
      medidor({ valor: e.nucleo_lp, objetivo: d.nucleo.peso_en_LP_objetivo, rango: [nMin, nMax], max: 1, estado: e.nucleo_lp < nMin ? 'alerta' : 'ok' })),
    ind('Emergencia', `${fmt.num(e.meses_emergencia, 1)} m`, `objetivo ${d.emergencia.meses_obj} meses`,
      medidor({ valor: e.meses_emergencia, objetivo: d.emergencia.meses_obj, rango: [d.emergencia.meses_min, d.emergencia.meses_obj * 4 / 3], max: d.emergencia.meses_obj * 4 / 3, estado: e.meses_emergencia < d.emergencia.meses_min ? 'mal' : 'ok' })),
    ind('Satélites', fmt.pct(e.satelites_lp), `objetivo ${fmt.pct(objSat, 0)}`,
      medidor({ valor: e.satelites_lp, objetivo: objSat, max: Math.max(0.3, (R5?.techo ?? 0) * 1.2), estado: e.satelites_lp > (R5?.alerta ?? objSat) ? 'alerta' : 'ok' })));
}

const PUNTO = { ok: 'ok', alerta: 'alerta', mal: 'mal', acento: 'acento', neutro: 'neutro' };
function lineaSaber(x) {
  return h('li.linea-contexto', h('span.punto.' + (PUNTO[x.color] || 'neutro'), { 'aria-hidden': 'true' }),
    h('p', x.texto, x.destino ? [' ', h('a', { href: x.destino }, 'Ver →')] : null));
}

// Todo lo que hay para saber, con los avisos como tarjetas (con su "Visto") y las reglas vigentes.
function vistaSaber(ctx) {
  const e = ctx.estado, plan = ctx.plan, avisos = plan.pasos.filter(p => p.informativo);
  const lineas = lineasParaSaber(e, plan, { resumen: resumenSinLeer(e) });
  return h('div.vista.hoy.saber',
    h('header.vista-cab', h('a.enlace', { href: '#hoy' }, '← Hoy'), h('h1', 'Para saber'), h('p.nota', 'Nada de esto es una tarea.')),
    lineas.length ? h('ul.lineas-contexto', lineas.map(lineaSaber)) : h('p.nota', 'No hay nada para saber hoy.'),
    avisos.length ? [h('h2.sub', 'Avisos'), h('ol.lista-pasos', avisos.map(p => tarjetaPaso(ctx, p)))] : null,
    plan.vigentes.length ? h('section.vigentes',
      h('h2', 'Reglas que mandan hoy'),
      h('p.nota', 'No son tareas: ya están aplicadas en los pasos de Hoy y en la calculadora de aportes. El estado de todas está en Informes → Trimestral.'),
      h('ul', plan.vigentes.map(r => h('li',
        h('span.regla-id', r.id), h('div', h('p.regla-accion', r.accion || r.politica), h('p.regla-detalle', r.detalle)),
        chip(NIVEL[r.nivel][0], NIVEL[r.nivel][1]))))) : null);
}

export function vistaHoy(ctx, sub) {
  if (sub === 'saber') return vistaSaber(ctx);
  const e = ctx.estado, plan = ctx.plan;
  const tareas = plan.pasos.filter(p => !p.informativo);
  const saber = paraSaber(lineasParaSaber(e, plan, { resumen: resumenSinLeer(e) }));
  let n = 0;
  return h('div.vista.hoy',
    estadoLinea(ctx),
    h('section.pasos',
      h('h2', 'Próximos pasos'),
      alertaPrecios(ctx, tareas),
      tareas.length
        ? h('ol.lista-pasos', tareas.map(p => tarjetaPaso(ctx, p, ++n)))
        : h('div.todo-en-orden', h('p.todo-titulo', 'Todo en orden.'),
          plan.proxima ? h('p', `Próxima acción: ${proximaFecha(plan.proxima.fecha)}, ${plan.proxima.texto}.`) : null),
      saber.length ? [h('h2.sub', 'Para saber'), h('ul.lineas-contexto', saber.map(lineaSaber))] : null),
    indicadores(e));
}
