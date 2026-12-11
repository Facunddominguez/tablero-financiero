// Piezas de interfaz compartidas: diálogos, campos, medidores y el registro de compras.
import { h, fmt, fechas, aNumero, suma, poner } from '../util.js';
import { frescuraPrecios, avisoPrecioJusto, especieD } from '../precios.js';
import { textoValor } from '../cuenta.js';
import { ligadosAlEditar, conMep, compraDeFila, ventaDeFila, filaDeCompra, filaDeVenta, totalDeFila, totalesDe, equivalenteEnPesos, pasarDeMoneda, especieEnDolares } from '../movimientos.js';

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

// Diálogo para registrar lo que se ejecutó: un aporte (con sus compras), una compra desde caja o una venta.
// Una fila por operación, en dos renglones: Activo · Cantidad · Precio por unidad, y Gastos · Total.
// Precio y gastos van en la moneda de la operación (el prefijo "$" o "USD" está adentro del campo); el total se calcula y se ve en pesos y en dólares:
// cantidad × precio + gastos en una compra, cantidad × precio − gastos en una venta.
//   compras: lo sugerido o, al editar, lo del evento ({ ticker, moneda?, especie?, cantidad, precio, gastos? }, con los gastos en pesos); usd: lo aportado.
//   externo: aporte nuevo; venta: ventas (una por fila); evento: el movimiento que se edita (al guardar, se anula y se registra el nuevo).
//   notaVenta(ticker, repintar): lo que se dice antes de vender (precio justo y límite).
const OTRO = '__otro';
export function dialogoCompras(ctx, { titulo, compras = [], usd, externo, paso, venta = false, evento, mep: mepPrevio, fecha, notaVenta }) {
  const e = ctx.estado, verbo = venta ? 'cobraste' : 'pagaste';
  let mep = mepPrevio > 0 ? mepPrevio : e.mep;
  const fFecha = entrada({ type: 'date', inputmode: null, value: fecha || e.hoy, max: e.hoy });
  const fMep = entrada({ value: fmt.num(mep, 2), dec: 2, 'aria-label': 'Dólar MEP, tocá para corregirlo' });
  const error = h('p.error', { role: 'alert' });
  const exceso = h('p.aviso.alerta', { hidden: true });
  const justo = h('div.nota-precios');
  const tickersPropios = e.posiciones.map(p => p.ticker);
  // La moneda la define el activo: la especie en dólares de un CEDEAR (o un activo que cotiza en dólares) va en USD; el resto, en pesos.
  const sugerida = t => compras.find(x => x.ticker === t);
  const monedaDe = t => {
    const c = sugerida(t), p = e.posiciones.find(x => x.ticker === t);
    return c ? { moneda: c.moneda === 'USD' ? 'USD' : 'ARS', especie: c.especie } : { moneda: p?.moneda === 'USD' ? 'USD' : 'ARS', especie: undefined };
  };
  // el precio que se precarga en la moneda de la fila: el sugerido; si no hay, el de pantalla (de la especie en dólares, si cotiza)
  const monedaC = c => c.moneda === 'USD' ? 'USD' : 'ARS';
  const precioDe = (t, moneda) => {
    const c = compras.find(x => x.ticker === t && monedaC(x) === moneda), p = e.posiciones.find(x => x.ticker === t);
    if (c && !evento) return c.precio;
    if (moneda === 'USD') { const d = especieD(e, t); if (d) return d.precio_usd; }
    if (p) return moneda === 'USD' ? p.precio_ars / mep : p.precio_ars;
    return moneda === 'ARS' ? compras.find(x => x.ticker === t && x.precio_pesos > 0)?.precio_pesos ?? NaN : NaN;
  };
  const especieUsdDe = (t, op) => t === OTRO ? undefined : especieEnDolares(e, compras, t, op);

  // "Aportaste": un par de campos ($ y USD) en que uno manda y el otro se calcula con el MEP.
  const pares = [];
  function par(fuente, etqA, etqU) {
    const A = entrada({ dec: 2, 'aria-label': etqA }), U = entrada({ dec: 2, 'aria-label': etqU });
    const p = { A, U, fuente, ars: NaN, usd: NaN };
    p.calcular = () => {
      const v = aNumero(p.fuente === 'ars' ? A.value : U.value), r = conMep(p.fuente, v, mep);
      p.ars = r.ars; p.usd = r.usd;
      if (p.fuente === 'ars') U.value = Number.isFinite(p.usd) ? fmt.num(p.usd, 2) : ''; else A.value = Number.isFinite(p.ars) ? fmt.num(p.ars, 2) : '';
      A.classList.toggle('derivado', p.fuente !== 'ars'); U.classList.toggle('derivado', p.fuente !== 'usd');
    };
    p.poner = (ars, usd) => { if (p.fuente === 'ars') A.value = fmt.num(ars, 2); else U.value = fmt.num(usd, 2); p.calcular(); };
    A.addEventListener('input', () => { p.fuente = 'ars'; p.calcular(); alCambiar(); });
    U.addEventListener('input', () => { p.fuente = 'usd'; p.calcular(); alCambiar(); });
    pares.push(p);
    return p;
  }
  const conPrefijo = (pref, input) => h('div.con-prefijo', pref instanceof Node ? pref : h('span', pref), input);

  const aporte = externo ? par('usd', 'Aportaste en pesos', 'Aportaste en dólares') : null;
  if (aporte) aporte.poner(usd * mep, usd);

  // Una fila por operación
  const filas = [], lista = h('div.ops');
  const totTexto = h('strong.num');
  const textoTotal = t => `${fmt.ars(t.ars, 2)} · ${fmt.usd(t.usd, 2)}`;
  function fila(op = {}) {
    const ticker = op.ticker, f = { moneda: op.moneda === 'USD' ? 'USD' : 'ARS', especie: op.especie };
    const opciones = [...tickersPropios, ...(ticker && !tickersPropios.includes(ticker) ? [ticker] : [])];
    f.sel = h('select', { 'aria-label': 'Activo' },
      ticker ? null : h('option', { value: '' }, 'Elegí…'),
      opciones.map(t => h('option', { value: t }, t)),
      venta ? null : h('option', { value: OTRO }, 'Otro…'));
    f.sel.value = ticker || '';
    f.otro = h('input', { type: 'text', class: 'ticker-otro', placeholder: 'Ticker', autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Ticker', hidden: true });
    f.cant = entrada({ value: op.cantidad > 0 ? fmt.campo(op.cantidad) : '', 'aria-label': 'Cantidad' });
    f.precio = entrada({ value: op.precio > 0 ? fmt.campo(op.precio, 2) : '', dec: 2 });
    f.gastos = entrada({ value: fmt.campo(op.gastos > 0 ? op.gastos : 0, 2), dec: 2 });
    f.total = h('output.op-total', '—');
    // en una fila en dólares, lo que vale en pesos el precio y los gastos (con el MEP del diálogo)
    f.eq = [0, 1].map(() => h('small.op-eq', { 'aria-live': 'polite' }));
    f.especieUsd = especieUsdDe(ticker, op);
    // el prefijo dice la moneda; se toca para cambiar entre $ y USD con "Otro…" y en un CEDEAR con especie en dólares (en los demás activos la fija el activo)
    f.pref = [0, 1].map(() => h('button.prefijo', { type: 'button', onclick: () => alternar() }));
    const puede = () => f.sel.value === OTRO || !!f.especieUsd;
    const moneda = () => {
      const usdOp = f.moneda === 'USD', nombre = usdOp ? 'en dólares' : 'en pesos';
      const ayuda = !puede() ? '' : f.sel.value === OTRO ? 'Tocá para cambiar entre $ y USD' : usdOp ? 'Tocá para pasar a la especie en pesos' : `Tocá para pasar a ${f.especieUsd}, la especie en dólares`;
      f.pref.forEach(b => { b.textContent = usdOp ? 'USD' : '$'; b.disabled = !puede(); b.title = ayuda; });
      f.precio.setAttribute('aria-label', `Precio por unidad ${nombre}`); f.gastos.setAttribute('aria-label', `Gastos ${nombre}`);
    };
    f.leer = () => ({ cantidad: aNumero(f.cant.value), precio: aNumero(f.precio.value), gastos: f.gastos.value.trim() === '' ? 0 : aNumero(f.gastos.value), moneda: f.moneda, especie: f.especie });
    f.actualizar = () => {
      const x = f.leer(), ok = x.cantidad > 0 && x.precio > 0 && x.gastos >= 0;
      f.t = ok ? totalDeFila(x, mep, venta) : { ars: NaN, usd: NaN };
      f.total.textContent = Number.isFinite(f.t.ars) ? textoTotal(f.t) : '—';
      f.eq[0].textContent = equivalenteEnPesos(x.precio, f.moneda, mep); f.eq[1].textContent = equivalenteEnPesos(x.gastos, f.moneda, mep);
    };
    let autoPrecio = evento ? null : f.precio.value || null; // el precio que se precargó solo (lo sugerido), para cambiarlo si cambia el activo o la moneda
    // `conservar`: se repinta la nota de la venta (precios nuevos) y la moneda que se eligió a mano se queda
    const elegir = (conservar = false) => {
      f.otro.hidden = f.sel.value !== OTRO;
      if (!conservar) {
        f.especieUsd = especieUsdDe(f.sel.value);
        if (f.sel.value !== OTRO) Object.assign(f, monedaDe(f.sel.value)); else Object.assign(f, { moneda: 'ARS', especie: undefined });
      }
      moneda();
      const p = f.sel.value === OTRO ? NaN : precioDe(f.sel.value, f.moneda);
      if (f.precio.value.trim() === '' || f.precio.value === autoPrecio) { autoPrecio = p > 0 ? fmt.campo(p, 2) : ''; f.precio.value = autoPrecio; }
      if (venta && f.sel.value) poner(justo, notaVenta?.(f.sel.value, () => elegir(true)));
    };
    // en un CEDEAR, pasa a la otra especie con su precio; con "Otro…" solo cambia la unidad
    function alternar() {
      if (f.sel.value === OTRO) { f.moneda = f.moneda === 'USD' ? 'ARS' : 'USD'; moneda(); alCambiar(); return; }
      if (!f.especieUsd) return;
      const a = f.moneda === 'USD' ? 'ARS' : 'USD', esAuto = f.precio.value.trim() === '' || f.precio.value === autoPrecio;
      const r = pasarDeMoneda(f.leer(), a, { especieUsd: f.especieUsd, precioNuevo: precioDe(f.sel.value, a), esAuto }, mep);
      f.moneda = r.moneda; f.especie = r.especie; moneda();
      f.precio.value = r.precio > 0 ? fmt.campo(r.precio, 2) : ''; autoPrecio = esAuto ? f.precio.value : null;
      f.gastos.value = fmt.campo(r.gastos > 0 ? r.gastos : 0, 2);
      alCambiar();
    }
    f.sel.addEventListener('change', () => { elegir(); alCambiar(); });
    f.cant.addEventListener('change', () => { if (f.cant.value.trim() !== '' && aNumero(f.cant.value) === 0) quitar(f); });
    for (const c of [f.cant, f.precio, f.gastos]) c.addEventListener('input', alCambiar);
    const etq = (txt, ...hijos) => h('label.op-campo', h('span.campo-etq', txt), ...hijos);
    f.div = h('div.op',
      h('div.op-r1', etq('Activo', f.sel, f.otro), etq('Cantidad', f.cant), etq('Precio por unidad', conPrefijo(f.pref[0], f.precio), f.eq[0])),
      h('div.op-r2', etq('Gastos', conPrefijo(f.pref[1], f.gastos), f.eq[1]), h('div.op-campo', h('span.campo-etq', 'Total'), f.total)));
    filas.push(f); lista.append(f.div);
    moneda(); f.actualizar();
    if (ticker && venta) poner(justo, notaVenta?.(ticker, () => elegir(true)));
    return f;
  }
  const quitar = f => { filas.splice(filas.indexOf(f), 1); f.div.remove(); alCambiar(); };
  const conCantidad = () => filas.filter(f => aNumero(f.cant.value) > 0);
  // al editar se ve lo guardado; lo sugerido llega con los gastos en cero
  for (const c of compras) {
    if (venta) { const m = monedaDe(c.ticker).moneda; fila(filaDeVenta(c, mep, m)); }
    else fila(evento ? filaDeCompra(c, mep) : { ...filaDeCompra(c, mep), gastos: 0 });
  }
  if (venta && !filas.length) fila();

  function alCambiar() {
    filas.forEach(f => f.actualizar());
    const tot = totalesDe(conCantidad().map(f => f.t));
    totTexto.textContent = textoTotal(tot);
    const gastado = tot.usd, monto = aporte?.usd;
    exceso.hidden = !(aporte && monto > 0 && gastado > monto * 1.02);
    exceso.textContent = exceso.hidden ? '' : `Las compras suman ${fmt.usd(gastado, 2)} y el aporte es de ${fmt.usd(monto, 2)}.`;
  }
  fMep.addEventListener('input', () => { const m = aNumero(fMep.value); if (m > 0) { mep = m; pares.forEach(p => p.calcular()); alCambiar(); } });

  const form = h('form.formulario.compras', {
    onsubmit: async ev => {
      ev.preventDefault();
      error.textContent = '';
      pares.forEach(p => p.calcular());
      const fechaOp = fFecha.value;
      if (!fechaOp) { error.textContent = 'Falta la fecha.'; return; }
      if (!(mep > 0)) { error.textContent = 'Revisá el dólar MEP.'; return; }
      if (aporte && !(aporte.usd > 0)) { error.textContent = 'Escribí cuánto aportaste.'; return; }
      const usadas = conCantidad(), items = [];
      for (const f of usadas) {
        const ticker = f.sel.value === OTRO ? f.otro.value.trim().toUpperCase() : f.sel.value, x = f.leer();
        if (!ticker) { error.textContent = 'Elegí el activo de cada fila.'; return; }
        if (!(x.precio > 0)) { error.textContent = `Falta el precio por unidad de ${ticker}.`; return; }
        if (!(x.gastos >= 0)) { error.textContent = `Revisá los gastos de ${ticker}.`; return; }
        if (!(f.t.ars > 0)) { error.textContent = `Los gastos de ${ticker} son más que lo que ${verbo}.`; return; }
        if (venta) {
          // al editar una venta, lo que ya había vendido vuelve a estar disponible
          const tenes = (e.posiciones.find(p => p.ticker === ticker)?.cantidad || 0) + (evento?.tipo === 'venta' && evento.ticker === ticker ? evento.cantidad : 0);
          if (x.cantidad > tenes + 1e-9) { error.textContent = `Tenés ${fmt.cant(tenes)} ${ticker}: no podés vender ${fmt.cant(x.cantidad)}.`; return; }
        }
        items.push({ f, op: { ...x, ticker } });
      }
      if (!items.length && (venta || !externo)) { error.textContent = 'Cargá al menos una fila con su cantidad.'; return; }
      const gastado = suma(items, c => c.f.t.usd);
      if (aporte && gastado > aporte.usd * 1.02) { error.textContent = `Las compras suman ${fmt.usd(gastado, 2)} y el aporte es de ${fmt.usd(aporte.usd, 2)}. Corregí el monto aportado.`; return; }

      const eventos = [], texto = [];
      if (venta) {
        for (const c of items) {
          eventos.push({ tipo: 'venta', fecha: fechaOp, ...ventaDeFila(c.op, mep), mep });
          texto.push(`Venta de ${fmt.cant(c.op.cantidad)} ${c.op.ticker} por ${fmt.ars(c.f.t.ars)}`);
        }
      } else {
        const compras = items.map(c => compraDeFila(c.op, mep));
        // un movimiento que dejó el reporte de Balanz (`en_lotes`) sigue sin sumar lotes: ya vienen del reporte
        const enLotes = evento?.en_lotes ? { en_lotes: true } : {};
        eventos.push(externo ? { tipo: 'aporte', fecha: fechaOp, usd: aporte.usd, mep, compras, ...enLotes } : { tipo: 'compra', fecha: fechaOp, mep, compras, ...enLotes });
        texto.push(`${externo ? 'Aporte' : 'Compra desde caja'} de ${fmt.usd(externo ? aporte.usd : gastado, 2)}: ${items.map(c => `${fmt.cant(c.op.cantidad)} ${c.op.ticker}`).join(', ')}`);
      }
      // Lo que depende de cada movimiento (el paso hecho o la decisión anotada) se anula con él; `de` es la posición del movimiento en esta tanda.
      const dependientes = paso ? [{ tipo: 'paso', paso_id: paso.id, estado: 'hecho', titulo: paso.titulo, fecha: e.hoy, de: 0 }] : ligadosAlEditar(e.datos, evento, texto, e.hoy);
      const desde = evento ? 1 : 0;
      await ctx.registrar(...(evento ? [{ tipo: 'anular', ref: evento.id }] : []), ...eventos, ...dependientes.map(x => ({ ...x, de: x.de + desde })));
      d.close();
    },
  },
    h('div.fila-fecha', campo('Fecha', fFecha), h('label.mep', h('span.campo-etq', 'Dólar MEP'), fMep)),
    aporte ? h('div.campo', h('span.campo-etq', 'Aportaste'), h('div.par-moneda', conPrefijo('$', aporte.A), conPrefijo('USD', aporte.U))) : null,
    venta ? justo : null,
    lista,
    h('p.agregar', h('button.enlace', { type: 'button', onclick: () => { const f = fila(); f.sel.focus(); } }, '+ Agregar')),
    h('div.op-suma', h('span', 'Total'), totTexto),
    exceso, error,
    h('div.acciones', boton('Cancelar', () => d.close(), 'fantasma'), h('button.boton.primario', { type: 'submit' }, evento ? 'Guardar' : 'Registrar')));
  alCambiar();
  const d = dialogo(titulo, form, { ancho: '34rem', clase: 'dialogo-compras' });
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
