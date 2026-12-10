// Piezas de interfaz compartidas: diálogos, campos, medidores y el registro de compras.
import { h, fmt, fechas, aNumero, suma, poner } from '../util.js';
import { frescuraPrecios, avisoPrecioJusto } from '../precios.js';
import { textoValor } from '../cuenta.js';

export function dialogo(titulo, cuerpo, { ancho, clase } = {}) {
  const d = h('dialog.dialogo' + (clase ? '.' + clase : ''), ancho ? { style: `max-width:${ancho}` } : null,
    h('header.dialogo-cab', h('h2', titulo), h('button.icono', { type: 'button', 'aria-label': 'Cerrar', onclick: () => d.close() }, '×')),
    h('div.dialogo-cuerpo', cuerpo));
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', ev => { if (ev.target === d) d.close(); });
  document.body.append(d);
  d.showModal();
  return d;
}

// ---------- Número que se explica ----------
// hoja = { titulo, cuentas: [cuenta de js/cuenta.js], lineas?: [[etiqueta, texto]], nota?: una o dos oraciones }
const claseSigno = n => n > 0 ? 'sube' : n < 0 ? 'baja' : '';
// El total de una cuenta: gris si es cero (un porcentaje que redondea a 0,0% también).
const claseTotal = t => (['pct', 'porc', 'pp'].includes(t.unidad) ? fmt.esCero(t.valor, t.dec ?? 1) : t.valor === 0) ? 'plano' : claseSigno(t.valor) || 'plano';
// `plano`: sin números que se tocan (el anexo del PDF no los necesita).
export function cuentaNodo(c, { plano = false } = {}) {
  const fila = (op, etq, val, clase = '') => h('p.cuenta-fila' + (clase ? '.' + clase : ''), h('span.cuenta-op', op), h('span.cuenta-etq', etq), h('strong.cuenta-val', val));
  return h('div.cuenta',
    c.titulo ? h('p.cuenta-titulo', c.titulo) : null,
    // un renglón puede traer su propia hoja (de qué estaba hecho ese valor): el número se toca
    c.filas.map((f, i) => fila(i === 0 ? '' : f.op || '+', f.etq, f.hoja && !plano ? explicable(textoValor(f.valor, f.unidad, f), f.hoja, { etiqueta: `${f.etq}, ${textoValor(f.valor, f.unidad, f)}` }) : textoValor(f.valor, f.unidad, f))),
    h('p.cuenta-fila.cuenta-total.' + claseTotal(c.total), h('span.cuenta-op', '='), h('span.cuenta-etq', c.total.etq), h('strong.cuenta-val', textoValor(c.total.valor, c.total.unidad, c.total))));
}
// Una tabla de una hoja: { columnas, filas: [{ celdas, estimado }], pie }. Una celda es un texto o { t, signo } (signo: 'sube' | 'baja' | 'plano').
export function tablaHoja(t) {
  const celda = (c, i, tag) => { const o = typeof c === 'object' ? c : { t: c }; return h(`${tag}${i ? '.num' : ''}${o.signo ? '.' + o.signo : ''}`, o.t); };
  return h('div.tabla-caja', h('table.tabla.compacta.tabla-tramos',
    h('thead', h('tr', t.columnas.map((c, i) => h('th' + (i ? '.num' : ''), c)))),
    h('tbody', t.filas.map(f => h('tr' + (f.estimado ? '.estimado' : ''), f.celdas.map((c, i) => celda(c, i, 'td'))))),
    t.pie ? h('tfoot', h('tr', t.pie.map((c, i) => celda(c, i, 'td')))) : null));
}
// `completa`: en el PDF las hojas van con su tabla a la vista, no detrás de un botón.
export function cuerpoHoja(hoja, { completa = false } = {}) {
  return h('div.hoja', (hoja.cuentas || []).map(c => cuentaNodo(c, { plano: completa })),
    hoja.oracion ? h('p.hoja-oracion', hoja.oracion) : null,
    (hoja.parrafos || []).map(t => h('p', t)),
    hoja.tabla ? tablaHoja(hoja.tabla) : null,
    hoja.lineas?.length ? h('dl.hoja-lineas', hoja.lineas.map(([e, t]) => [h('dt', e), h('dd', t)])) : null,
    hoja.nota ? h('p.nota', hoja.nota) : null,
    // botones que hacen algo (cargar un aporte, ver una lista): `ejecutar` lo pone la pantalla; sin él no se dibuja el botón (el PDF no los trae)
    (hoja.acciones || []).some(a => a.ejecutar) && !completa ? h('div.acciones.izq.no-imprimir', hoja.acciones.filter(a => a.ejecutar).map(a => boton(a.etq, ev => { ev.target.closest('dialog')?.close(); a.ejecutar(); }, a.clase || 'chico'))) : null,
    // al pie de la hoja, un tercer nivel de detalle: se abre desde un botón (y en el PDF se imprime entero)
    hoja.detalle ? [
      h('div.hoja-pie.no-imprimir', h('button.boton.chico.fantasma', { type: 'button', onclick: () => abrirHoja(hoja.detalle.hoja) }, hoja.detalle.etq)),
      completa ? h('div.solo-imprimir', h('p.cuenta-titulo', hoja.detalle.hoja.titulo), cuerpoHoja(hoja.detalle.hoja)) : null,
    ] : null);
}
// Abre la hoja desde abajo (el diálogo de siempre). Devuelve el diálogo.
export const abrirHoja = hoja => dialogo(hoja.titulo, cuerpoHoja(hoja), { clase: 'hoja-abajo' });

// El número se ve subrayado con puntos; al tocarlo se abre la hoja con la cuenta. Es un botón con su nombre completo para lectores de pantalla.
// `etiqueta`: lo que lee un lector de pantalla si el contenido no es un número suelto (una fila entera, por ejemplo).
export function explicable(valor, hoja, { clase = '', etiqueta } = {}) {
  const texto = etiqueta || (typeof valor === 'string' || typeof valor === 'number' ? String(valor) : valor.textContent);
  return h('button.explicable' + (clase ? '.' + clase : ''), { type: 'button', 'aria-label': `${texto}, ver cómo se calcula`, onclick: () => abrirHoja(hoja) }, valor);
}

// La primera vez que se abre Informes → Mes: una línea con una cruz. Se recuerda en el dispositivo; si el navegador no deja guardar, no pasa nada.
const CLAVE_AYUDA = 'tablero.ayuda_explicable';
export function ayudaExplicable() {
  try { if (localStorage.getItem(CLAVE_AYUDA)) return null; } catch { /* sin almacenamiento: se muestra y listo */ }
  const caja = h('p.ayuda-explicable.no-imprimir', h('span', 'Tocá un número subrayado para ver de dónde sale'),
    h('button.icono', { type: 'button', 'aria-label': 'Cerrar este aviso', onclick: () => { try { localStorage.setItem(CLAVE_AYUDA, '1'); } catch { /* idem */ } caja.remove(); } }, '×'));
  return caja;
}

export const campo = (etiqueta, control, ayuda) => h('label.campo', h('span.campo-etq', etiqueta), control, ayuda ? h('small', ayuda) : null);
// Campo de texto. Los numéricos (inputmode decimal o numeric) se reescriben al salir con el formato de la app ("1.234,56"):
// así se ve cómo se interpretó lo escrito. `dec`: decimales mínimos al reescribir (2 para montos); sin él, los que se escribieron.
export function entrada({ dec = 0, ...attrs } = {}) {
  const el = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', ...attrs });
  if (['decimal', 'numeric'].includes(el.getAttribute('inputmode'))) el.addEventListener('change', () => reescribir(el, dec));
  return el;
}
export function reescribir(el, dec = 0) {
  const n = aNumero(el.value);
  if (el.value.trim() !== '' && Number.isFinite(n)) el.value = fmt.campo(n, dec);
}
export const boton = (texto, onclick, clase = '') => h('button.boton' + (clase ? '.' + clase : ''), { type: 'button', onclick }, texto);
export const chip = (texto, clase = '') => h('span.chip' + (clase ? '.' + clase : ''), texto);
export const NIVEL = { ok: ['En orden', 'ok'], alerta: ['Activa', 'alerta'], violada: ['Incumplida', 'mal'], sin_datos: ['Sin datos', 'neutro'], info: ['Informativa', 'neutro'] };

export function aviso(texto, clase = '') { return h('p.aviso' + (clase ? '.' + clase : ''), texto); }

// Medidor horizontal: valor contra un objetivo, con un rango aceptable opcional. Todo en fracción de `max`.
export function medidor({ valor, objetivo, rango, max, estado }) {
  const pc = x => Math.max(0, Math.min(100, x / max * 100)) + '%';
  return h('div.medidor', { role: 'img', 'aria-label': `valor ${fmt.num(valor, 1)}, objetivo ${fmt.num(objetivo, 1)}` },
    rango ? h('span.medidor-rango', { style: `left:${pc(rango[0])};width:calc(${pc(rango[1])} - ${pc(rango[0])})` }) : null,
    h('span.medidor-valor.' + (estado || 'ok'), { style: `width:${pc(valor)}` }),
    h('span.medidor-obj', { style: `left:${pc(objetivo)}` }));
}

// Una sección plegada que arma su contenido recién cuando se abre (así no se calcula ni se dibuja lo que nadie mira).
// `construir` puede devolver una promesa (por ejemplo, si antes hay que bajar un archivo). `abierto`: arranca abierta.
export function plegable(titulo, construir, { clase = 'otra-forma', abierto = false } = {}) {
  const cuerpo = h('div.plegable-cuerpo');
  const d = h('details.' + clase, h('summary', titulo), cuerpo);
  let armado = false;
  const armar = () => {
    if (!d.open || armado) return;
    armado = true;
    poner(cuerpo, h('p.cargando', 'Cargando…'));
    Promise.resolve().then(construir).then(x => poner(cuerpo, x), () => poner(cuerpo, h('p.error', 'No se pudo armar esta sección. Probá de nuevo.'))).catch(() => {});
  };
  d.addEventListener('toggle', armar);
  if (abierto) { d.open = true; armar(); }
  return d;
}

export function tabla(columnas, filas, { clase = '', pie } = {}) {
  return h('div.tabla-caja', h('table.tabla' + (clase ? '.' + clase : ''),
    h('thead', h('tr', columnas.map(c => h('th' + (c.num ? '.num' : ''), c.titulo)))),
    h('tbody', filas.map(f => h('tr', columnas.map(c => h('td' + (c.num ? '.num' : '') + (c.clase ? '.' + c.clase : ''), c.celda(f)))))),
    pie ? h('tfoot', h('tr', pie.map((p, i) => h('td' + (columnas[i]?.num ? '.num' : ''), p)))) : null));
}

// Qué comprar: unidades y precio de la orden. Si hay precio justo, el precio de la orden es el límite y debajo va
// el de pantalla con cuán caro o barato está.
export function tablaCompras(compras) {
  const usd = c => c.moneda === 'USD';
  const precio = (c, v) => usd(c) ? `USD ${fmt.num(v, 2)}` : `$ ${fmt.num(v)}`;
  const pantalla = c => !c.limite ? null : h('span.desglose', h('span', `hoy ${precio(c, c.precio)}`),
    c.prima == null || usd(c) ? null : h('span', `${fmt.pct(Math.abs(c.prima))} ${c.prima >= 0 ? 'caro' : 'barato'}`));
  return tabla([
    { titulo: 'Comprá', celda: c => [h('strong.num', c.especie || c.ticker), usd(c) ? h('small.desglose', 'en dólares') : null] },
    { titulo: 'Unidades', num: 1, celda: c => fmt.cant(c.cantidad) },
    { titulo: compras.some(c => c.limite) ? 'Precio límite' : 'Precio', num: 1, celda: c => [precio(c, c.limite || c.precio), pantalla(c)] },
    { titulo: 'USD', num: 1, celda: c => fmt.num(c.monto_usd, 2) },
  ], compras, { pie: ['Total', '', '', fmt.num(suma(compras, c => c.monto_usd), 2)] });
}

// De cuándo son los precios con los que se calculó el límite y, si tienen más de una hora con la ventana abierta,
// la sugerencia de actualizarlos antes de operar. null sin precios de mercado o sin precio justo posible.
export function notaPrecios(ctx, alTerminar) {
  const e = ctx.estado, f = e.ratios ? frescuraPrecios(e) : null;
  const hayPrecioJusto = f && !avisoPrecioJusto(e);
  if (!f || (!f.sugerir && !hayPrecioJusto)) return null;
  return h('div.nota-precios',
    hayPrecioJusto ? h('p.nota', `Precio justo y límite calculados con precios ${f.hora}.`) : null,
    f.sugerir ? h('div.aviso.alerta',
      h('p', `Esos precios tienen ${f.minutos < 120 ? `${f.minutos} minutos` : `más de ${Math.floor(f.minutos / 60)} horas`} y la ventana está abierta: tocá "Actualizar ahora" antes de operar.`),
      ctx.permiso ? botonPrecios(ctx, alTerminar) : h('small', 'Para pedirlos desde acá, activá la sincronización (⋯ → Sincronizar).')) : null);
}

// Pide precios nuevos a GitHub. El texto lo mantiene al día app.js (data-precios) mientras dura el pedido.
export function botonPrecios(ctx, alTerminar) {
  const p = ctx.precios;
  return h('button.linea-sync.' + (p.clase || 'neutro'), {
    type: 'button', dataset: { precios: '1' }, disabled: !p.puede, title: 'Pedir a GitHub los precios de este momento (tarda alrededor de un minuto)',
    onclick: () => ctx.actualizarPrecios().then(() => alTerminar?.()).catch(() => {}),
  }, p.texto);
}

export const signoClase = n => n > 0 ? 'sube' : n < 0 ? 'baja' : '';
export const parteRiesgo = x => fmt.pct(Math.abs(x) < 5e-4 ? 0 : x); // que no se lea "−0,0%"

// Diálogo para registrar compras ejecutadas (un aporte nuevo o una reinversión desde caja).
// Prellenado con lo sugerido; el usuario corrige cantidad, precio y gastos reales.
export function dialogoCompras(ctx, { titulo, compras, usd, externo, paso }) {
  const e = ctx.estado;
  const fFecha = entrada({ type: 'date', inputmode: null, value: e.hoy, max: e.hoy });
  const fUsd = entrada({ value: fmt.num(usd, 2) });
  const fMep = entrada({ value: fmt.num(e.mep, 2) });
  const filas = compras.map(c => ({
    ticker: c.ticker, moneda: c.moneda, especie: c.especie,
    cant: entrada({ value: fmt.campo(c.cantidad) }),
    precio: entrada({ value: fmt.num(c.precio, 2) }),
    gastos: entrada({ value: fmt.num(c.gastos, 2) }),
  }));
  const hayDolares = filas.some(f => f.moneda === 'USD');
  const error = h('p.error', { role: 'alert' });
  const form = h('form.formulario', {
    onsubmit: async ev => {
      ev.preventDefault();
      const mep = aNumero(fMep.value), monto = aNumero(fUsd.value);
      const lista = filas.map(f => ({ ticker: f.ticker, ...(f.moneda ? { moneda: f.moneda, especie: f.especie } : {}), cantidad: aNumero(f.cant.value), precio: aNumero(f.precio.value), gastos: aNumero(f.gastos.value) || 0 })).filter(c => c.cantidad > 0);
      if (!(mep > 0) || (externo && !(monto > 0)) || lista.some(c => !(c.precio > 0))) { error.textContent = 'Revisá los números: hay algún campo vacío o en cero.'; return; }
      const gastado = suma(lista, c => c.cantidad * c.precio * (c.moneda === 'USD' ? mep : 1) + c.gastos) / mep;
      if (externo && gastado > monto * 1.02) { error.textContent = `Las compras suman ${fmt.usd(gastado, 2)} y el aporte es de ${fmt.usd(monto, 2)}. Corregí el monto aportado.`; return; }
      const ev1 = externo
        ? { tipo: 'aporte', fecha: fFecha.value, usd: monto, mep, compras: lista }
        : { tipo: 'compra', fecha: fFecha.value, mep, compras: lista };
      const extra = paso ? [{ tipo: 'paso', paso_id: paso.id, estado: 'hecho', titulo: paso.titulo, fecha: e.hoy }] : [{ tipo: 'decision', fecha: e.hoy, texto: `${externo ? 'Aporte' : 'Compra desde caja'} de ${fmt.usd(externo ? monto : gastado, 2)}: ${lista.map(c => `${c.cantidad} ${c.ticker}`).join(', ')}` }];
      await ctx.registrar(ev1, ...extra);
      d.close();
    },
  },
    h('p.nota', `Cargá lo que realmente se ejecutó. Los precios son por unidad, en pesos${hayDolares ? ' (en dólares donde dice USD)' : ''}; los gastos, en pesos: comisión más derechos e IVA.`),
    h('div.fila-campos', campo('Fecha', fFecha), externo ? campo('Aportaste (USD)', fUsd) : null, campo('Dólar MEP', fMep)),
    h('div.tabla-caja', h('table.tabla.compacta',
      h('thead', h('tr', h('th', 'Activo'), h('th.num', 'Cantidad'), h('th.num', hayDolares ? 'Precio' : 'Precio $'), h('th.num', 'Gastos $'))),
      h('tbody', filas.map(f => h('tr', h('td', h('strong', f.ticker), f.moneda === 'USD' ? h('small', ` ${f.especie || ''} · USD`) : null), h('td.num', f.cant), h('td.num', f.precio), h('td.num', f.gastos)))))),
    error,
    h('div.acciones', boton('Cancelar', () => d.close(), 'fantasma'), h('button.boton.primario', { type: 'submit' }, 'Registrar')));
  const d = dialogo(titulo, form, { ancho: '34rem' });
  return d;
}

// Bibliotecas externas: se bajan, se comprueba su huella (SHA-384) y recién entonces se ejecutan.
// Si el archivo del CDN cambiara, aunque sea un byte, no se carga.
export const CDN = {
  chart: ['https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js', 'bs/nf9FbdNouRbMiFcrcZfLXYPKiPaGVGplVbv7dLGECccEXDW+S3zjqSKR5ZEaD'],
  xlsx: ['https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js', 'EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT'],
  pdf: ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', '/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e'],
  pdfWorker: ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js', 'SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2'],
};
const verificados = {};
// Devuelve una URL local (blob:) con el contenido ya verificado.
export function bajarVerificado([url, huella]) {
  return verificados[url] || (verificados[url] = (async () => {
    const r = await fetch(url, { credentials: 'omit' });
    if (!r.ok) throw new Error('No se pudo bajar ' + url);
    const buf = await r.arrayBuffer();
    const dig = new Uint8Array(await crypto.subtle.digest('SHA-384', buf));
    let bin = ''; for (const b of dig) bin += String.fromCharCode(b);
    if (btoa(bin) !== huella) throw new Error('La biblioteca descargada no coincide con la versión verificada: no se ejecuta.');
    return URL.createObjectURL(new Blob([buf], { type: 'text/javascript' }));
  })().catch(err => { delete verificados[url]; throw err; }));
}
const cargados = {};
export function cargarScript(lib) {
  return cargados[lib[0]] || (cargados[lib[0]] = bajarVerificado(lib).then(src => new Promise((ok, mal) => {
    const s = h('script', { src });
    s.onload = ok; s.onerror = () => mal(new Error('No se pudo ejecutar ' + lib[0]));
    document.head.append(s);
  })).catch(err => { delete cargados[lib[0]]; throw err; }));
}

// Colores de series leídos de las variables CSS (cambian con el tema).
export function coloresSeries() {
  const cs = getComputedStyle(document.documentElement);
  const v = n => cs.getPropertyValue(n).trim();
  return { series: [1, 2, 3, 4, 5, 6].map(i => v('--serie-' + i)), tinta: v('--tinta'), tinta2: v('--tinta-2'), linea: v('--linea'), superficie: v('--superficie'), num: v('--f-num') };
}

export const proximaFecha = f => `${fmt.fechaLarga(f)}${fechas.anio(f) !== fechas.anio(fechas.hoy()) ? ' de ' + fechas.anio(f) : ''}`;
