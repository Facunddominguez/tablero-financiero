// Satélites contra su banda, con el objetivo de cada uno (% de LP) y si recibe aportes, editables desde la app.
import { nombreRegla } from '../ideas.js';
import { h, fmt, aNumero, poner } from '../util.js';
import { cambiosDeObjetivos } from '../motor.js';
import { tabla, boton, aviso, signoClase } from './comun.js';

const mostrar = v => { const x = Math.round(v * 1e4) / 100; return fmt.num(x, Number.isInteger(x) ? 0 : Number.isInteger(x * 10) ? 1 : 2); };
const color = (n, txt) => h('span.' + (signoClase(n) || 'plano'), txt);

export function tablaSatelites(ctx) {
  const e = ctx.estado, d = e.datos, R5 = d.reglas.find(r => r.id === 'R5');
  const sat = e.posiciones.filter(p => p.grupo === 'satelite' || p.grupo === 'ypf').sort((a, b) => b.pct_lp - a.pct_lp);
  const campos = new Map(); // ticker → { objetivo, recibe }
  const salida = h('div.salida-objetivos');
  const leer = () => Object.fromEntries([...campos].map(([t, c]) => [t, {
    objetivo: c.objetivo.value.trim() === '' ? null : aNumero(c.objetivo.value) / 100, recibe: c.recibe.checked,
  }]));
  const revisar = () => {
    const edits = leer();
    if (Object.values(edits).some(x => x.objetivo != null && !Number.isFinite(x.objetivo))) return { error: 'Hay un objetivo que no es un número.' };
    return cambiosDeObjetivos(e, edits);
  };
  const resumen = () => {
    const r = revisar();
    poner(salida, h('p.nota', r.suma != null ? `Los objetivos de los satélites suman ${fmt.pct(r.suma)} de LP${r.maximo != null ? ` (el objetivo de ${nombreRegla(e, 'R5')} es ${fmt.pct(r.maximo, 0)})` : ''}.` : ''), r.error ? aviso(r.error, 'alerta') : null);
  };
  const celdaObjetivo = p => {
    if (p.grupo === 'ypf') return d.reglas.find(r => r.id === 'R6')?.objetivo != null ? `${fmt.pct(d.reglas.find(r => r.id === 'R6').objetivo, 0)} (${nombreRegla(e, 'R6')})` : '—';
    const o = d.objetivos_por_activo?.[p.ticker]?.objetivo;
    const f = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: o > 0 ? mostrar(o) : '', placeholder: '—', 'aria-label': `Objetivo de ${p.ticker}, % de LP`, oninput: resumen });
    return f;
  };
  const columnas = [
    { titulo: 'Activo', celda: p => h('strong.num', p.ticker) },
    { titulo: '% LP', num: 1, celda: p => fmt.pct(p.pct_lp) },
    { titulo: 'Objetivo %', num: 1, celda: p => {
      const x = celdaObjetivo(p);
      if (typeof x === 'string') return x;
      campos.set(p.ticker, { objetivo: x });
      return x;
    } },
    { titulo: 'Recibe aportes', celda: p => {
      if (p.grupo === 'ypf') return h('span.desglose', `No: sale por dilución (${nombreRegla(e, 'R6')})`);
      const f = h('input', { type: 'checkbox', checked: d.objetivos_por_activo?.[p.ticker]?.recibe_aportes !== false, 'aria-label': `${p.ticker} recibe aportes`, onchange: resumen });
      campos.get(p.ticker).recibe = f;
      return h('label.casilla.chica', f);
    } },
    { titulo: 'Banda', num: 1, celda: p => { const b = d.objetivos_por_activo?.[p.ticker]?.banda; return b ? `${fmt.pct(b[0], 0)}–${fmt.pct(b[1], 1)}` : '—'; } },
    { titulo: 'Resultado', num: 1, celda: p => p.pnl_pct == null ? '—' : color(p.pnl_pct, fmt.pctSigno(p.pnl_pct)) },
    { titulo: 'Acción', celda: p => d.objetivos_por_activo?.[p.ticker]?.accion || (p.grupo === 'ypf' ? `Regla ${nombreRegla(e, 'R6')}` : '—') },
  ];
  const guardar = async () => {
    const r = revisar();
    if (r.error) { resumen(); return; }
    if (!r.cambios.length) { poner(salida, h('p.nota', 'No cambiaste nada.')); return; }
    const frase = c => `${c.ticker}${'objetivo' in c ? `: objetivo ${c.objetivo == null ? 'sin cargar' : fmt.pct(c.objetivo)} de LP` : ''}${'recibe_aportes' in c ? `${'objetivo' in c ? ', ' : ': '}${c.recibe_aportes ? 'recibe aportes' : 'no recibe aportes'}` : ''}`;
    await ctx.registrar(...r.cambios.map(c => ({ tipo: 'objetivo_activo', fecha: e.hoy, ticker: c.ticker, ...('objetivo' in c ? { objetivo: c.objetivo } : {}), ...('recibe_aportes' in c ? { recibe_aportes: c.recibe_aportes } : {}) })),
      { tipo: 'decision', fecha: e.hoy, texto: `Satélites: ${r.cambios.map(frase).join('; ')}` });
  };
  const t = tabla(columnas, sat, { clase: 'compacta tabla-satelites' });
  resumen();
  return [
    t, salida,
    h('p.nota', 'Si el núcleo está en su objetivo, el aporte se reparte con los satélites que tienen objetivo, están abajo de él y reciben aportes. No se vende nada para llegar.'),
    h('div.acciones.izq.no-imprimir', boton('Guardar objetivos', guardar, 'chico')),
  ];
}
