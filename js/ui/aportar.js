// Pantalla Aportar: calculadora de reparto en unidades enteras.
import { h, poner, fmt, fechas, aNumero } from '../util.js';
import { repartirAporte, repartirAporteTotal, aporteDelMes, situacionAporte } from '../motor.js';
import { conDolares, dolaresEnCaja, textoVentana, avisoPrecioJusto } from '../precios.js';
import { dialogoCompras, entrada, boton, aviso, tablaCompras, notaPrecios, explicable } from './comun.js';
import { tasaDeAhorro } from '../informe_mes.js';
import { vistaMes, entradaMes } from './mes.js';

let moneda = 'USD', texto = null, deCaja = false, sugerido = null;

export function vistaAportar(ctx, sub) {
  if (sub === 'mes') return vistaMes(ctx);
  const e = ctx.estado, d = e.datos;
  const delMes = aporteDelMes(e, fechas.mes(e.hoy)), ahorro = tasaDeAhorro(e);
  if (texto == null || delMes !== sugerido) { texto = fmt.num(delMes); sugerido = delMes; }
  const fMonto = entrada({ value: texto, 'aria-label': 'Monto a aportar' });
  const salida = h('div');
  const bMoneda = m => h('button', { type: 'button', 'aria-pressed': String(moneda === m), onclick: () => { moneda = m; pintar(); poner(conm, bMoneda('USD'), bMoneda('ARS')); } }, m === 'USD' ? 'USD' : '$');
  const conm = h('div.conmutador', { role: 'group', 'aria-label': 'Moneda' }, bMoneda('USD'), bMoneda('ARS'));

const sinObjetivo = r => r.sin_objetivo?.length ? h('p.nota', `${r.sin_objetivo.join(', ')} no ${r.sin_objetivo.length > 1 ? 'tienen' : 'tiene'} objetivo cargado y por eso no ${r.sin_objetivo.length > 1 ? 'reciben' : 'recibe'} aportes. Cargalo en `, h('a', { href: '#informes/trimestral' }, 'Informes → Trimestral → Satélites'), '.') : null;
  function pintar() {
    texto = fMonto.value;
    const monto = aNumero(fMonto.value);
    if (!(monto > 0)) { poner(salida, h('p.nota', 'Escribí un monto para ver qué comprar.')); return; }
    const usd = moneda === 'USD' ? monto : monto / e.mep;
    // la plata que ya estaba en la cuenta (cupones, dividendos) va al núcleo; el aporte nuevo, en cascada
    const base = deCaja ? repartirAporte(e, usd) : repartirAporteTotal(e, usd);
    const r = deCaja ? conDolares(e, base, dolaresEnCaja(e)) : base;
    const salteados = r.salteados.map(s => aviso(s.motivo, 'alerta'));
    if (!r.compras.length) { poner(salida, r.texto ? h('p.nota.porque', r.texto) : null, sinObjetivo(r), salteados, aviso(salteados.length ? 'Hoy no conviene comprar nada con ese monto: queda en caja.' : `Con ${fmt.usd(usd, 2)} no alcanza para una unidad de ningún ETF del núcleo. Queda en caja hasta el próximo aporte.`, 'alerta')); return; }
    const dato = (etq, valor, sub) => h('div', h('p.dato-etq', etq), h('p.dato-valor', valor), sub ? h('p.dato-sub', sub) : null);
    poner(salida,
      r.texto ? h('p.nota.porque', r.texto) : null,
      sinObjetivo(r),
      h('p.nota.ventana', [textoVentana(e.feriados, e.hoy), avisoPrecioJusto(e)].filter(Boolean).join(' ')),
      tablaCompras(r.compras),
      notaPrecios(ctx),
      r.compras.some(c => c.revisar) ? aviso(`Revisá el ratio de ${r.compras.filter(c => c.revisar).map(c => c.ticker).join(', ')}: los precios no cierran y no hay precio justo.`, 'alerta') : null,
      salteados,
      h('div.resumen',
        dato('Invertís', fmt.usd(r.invertido_usd, 2), moneda === 'ARS' ? `de ${fmt.ars(monto)}` : `≈ ${fmt.ars(usd * e.mep)}`),
        dato('Costo estimado', fmt.usd(r.costo_usd, 2), `${fmt.pct(r.costo_pct, 2)} del monto`),
        dato('Sobra', fmt.usd(r.sobrante_usd, 2), 'queda en caja')),
      r.supera_c1 ? aviso(`El costo estimado supera el máximo de la regla C1 (${fmt.pct(d.reglas.find(x => x.id === 'C1').max, 2)}). Revisá las comisiones antes de operar.`, 'alerta') : null,
      h('h2', 'Pesos dentro del núcleo'),
      h('div.pesos', Object.entries(r.objetivo).map(([t, obj]) => {
        const max = Math.max(...Object.values(r.objetivo)) * 1.25, pc = x => Math.min(100, x / max * 100) + '%';
        return h('div.peso', h('strong', t),
          h('div.peso-barras', h('span', { style: `width:${pc(r.pesos_antes[t])}` }), h('span.despues', { style: `width:${pc(r.pesos_despues[t])}` }), h('i', { style: `left:${pc(obj)}`, title: `objetivo ${fmt.pct(obj, 0)}` })),
          h('span.peso-txt', `${fmt.pct(r.pesos_antes[t])} → ${fmt.pct(r.pesos_despues[t])} · obj. ${fmt.pct(obj, 0)}`));
      })),
      h('label.casilla', h('input', { type: 'checkbox', checked: deCaja, onchange: ev => { deCaja = ev.target.checked; pintar(); } }), h('span', 'Es plata que ya estaba en la cuenta'), h('small', 'Marcalo si reinvertís un cupón o dividendo: no cuenta como aporte nuevo. Si tenés dólares, te digo cuándo conviene pagar en dólares.')),
      // Aportar planifica y el reporte de Balanz registra: se compra en Balanz, se carga el reporte y se confirma de dónde salió la plata
      h('div.acciones.izq.apiladas-chico', { style: 'margin-top:1.25rem' },
        boton('Ya compré: cargar el reporte de Balanz', () => ctx.menu('importar'), 'primario'),
        h('button.enlace', { type: 'button', onclick: () => dialogoCompras(ctx, { titulo: deCaja ? 'Registrar la compra' : 'Registrar el aporte', compras: r.compras, usd, externo: !deCaja }) }, 'Registrar a mano')));
  }
  fMonto.addEventListener('input', pintar);
  pintar();
  return h('div.vista.aportar',
    h('header.vista-cab', h('h1', 'Aportar'),
      h('p.nota', situacionAporte(e).texto),
      // la tasa de ahorro sale de Informes → Mes y se muestra acá, donde se carga el mes
      ahorro ? h('p.nota.tasa-ahorro', `Tasa de ahorro de ${fmt.mes(e.hoy).split(' de ')[0]}: `, explicable(fmt.pct(ahorro.tasa, 0), ahorro.hoja), ahorro.meta != null ? ` (tu meta: ${fmt.pct(ahorro.meta, 0)})` : null) : null),
    entradaMes(ctx),
    h('div.calc-monto', h('label.campo', h('span.campo-etq', 'Cuánto vas a aportar'), fMonto), conm),
    salida,
    h('p.nota', { style: 'margin-top:2rem' }, `Precios ${e.precios.origen === 'mercado' ? 'actualizados ' + fmt.hace(e.precios.generado) : 'del resumen del ' + fmt.fecha(e.precios.fecha_archivo)} · MEP ${fmt.num(e.mep, 2)}. Usá órdenes límite: el precio puede moverse.`));
}
