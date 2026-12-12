// Fechas (siempre 'AAAA-MM-DD', sin zonas horarias), formato es-AR y un ayudante mínimo de DOM.

const DIA = 86400000;
const aUTC = s => { const [a, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(a, m - 1, d); };
const deUTC = t => new Date(t).toISOString().slice(0, 10);

export const fechas = {
  hoy() { const d = new Date(); return deUTC(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); },
  // Día local (el mismo que usa hoy()) de un momento ISO como '2026-11-14T02:10:00.000Z'.
  deMomento(ts) { const d = new Date(ts); return deUTC(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); },
  dias: (desde, hasta) => Math.round((aUTC(hasta) - aUTC(desde)) / DIA),
  sumar: (f, n) => deUTC(aUTC(f) + n * DIA),
  mes: f => f.slice(0, 7),
  anio: f => +f.slice(0, 4),
  nMes: f => +f.slice(5, 7),
  nDia: f => +f.slice(8, 10),
  // día N del mes de f (acotado al largo del mes)
  diaDelMes(f, n) {
    const a = +f.slice(0, 4), m = +f.slice(5, 7);
    const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
    return deUTC(Date.UTC(a, m - 1, Math.min(n, ultimo)));
  },
  sumarMeses(f, n) {
    const a = +f.slice(0, 4), m = +f.slice(5, 7), d = +f.slice(8, 10);
    const base = new Date(Date.UTC(a, m - 1 + n, 1));
    const ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
    return deUTC(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), Math.min(d, ultimo)));
  },
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nf = (min, max) => new Intl.NumberFormat('es-AR', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' });
const cache = {};
const N = (min, max) => cache[min + '_' + max] || (cache[min + '_' + max] = nf(min, max));
const ok = n => typeof n === 'number' && isFinite(n);

// Lo que redondea a cero con esos decimales (x es una fracción: 0,0004 con 1 decimal de porcentaje es 0,0%).
const redondeaACero = (x, dec) => Math.round(Math.abs(x) * 100 * 10 ** dec) === 0;

export const fmt = {
  num: (n, dec = 0) => ok(n) ? N(dec, dec).format(n).replace('-', '−') : '—',
  usd: (n, dec = 0) => ok(n) ? 'USD ' + fmt.num(n, dec) : '—',
  ars: (n, dec = 0) => ok(n) ? '$ ' + fmt.num(n, dec) : '—',
  // Cantidades: todos sus decimales (cuotapartes de un fondo: 12,345), sin ceros de más.
  cant: n => ok(n) ? N(0, 8).format(n).replace('-', '−') : '—',
  // Lo que se escribe en un campo: coma decimal, punto de miles y todos los decimales que tenga (al menos `dec`).
  campo: (n, dec = 0) => ok(n) ? N(dec, Math.max(dec, 8)).format(n).replace('-', '−') : '',
  // Un porcentaje que redondea a cero se escribe "0,0%", sin signo: nunca "−0,0%" ni "+0,0%".
  esCero: (x, dec = 1) => ok(x) && redondeaACero(x, dec),
  pct: (x, dec = 1) => ok(x) ? fmt.num(redondeaACero(x, dec) ? 0 : x * 100, dec) + '%' : '—',
  signo: (n, dec = 0) => ok(n) ? (n > 0 ? '+' : '') + fmt.num(n, dec) : '—',
  usdSigno: (n, dec = 0) => ok(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + 'USD ' + fmt.num(Math.abs(n), dec) : '—',
  pctSigno: (x, dec = 1) => ok(x) ? (x > 0 && !redondeaACero(x, dec) ? '+' : '') + fmt.num(redondeaACero(x, dec) ? 0 : x * 100, dec) + '%' : '—',
  pp: (x, dec = 1) => ok(x) ? (x > 0 && !redondeaACero(x, dec) ? '+' : '') + fmt.num(redondeaACero(x, dec) ? 0 : x * 100, dec) + ' pp' : '—',
  fecha: f => f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '—',
  fechaLarga: f => f ? `${+f.slice(8, 10)} de ${MESES[+f.slice(5, 7) - 1]}` : '—',
  mes: f => f ? `${MESES[+f.slice(5, 7) - 1]} de ${f.slice(0, 4)}` : '—',
  mesCorto: f => f ? `${MESES[+f.slice(5, 7) - 1].slice(0, 3)} ${f.slice(0, 4)}` : '—',
  hace(iso, ahora = Date.now()) {
    if (!iso) return 'sin fecha';
    const min = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 60000));
    if (min < 2) return 'recién';
    if (min < 90) return `hace ${min} min`;
    const hs = Math.round(min / 60);
    if (hs < 36) return `hace ${hs} h`;
    return `hace ${Math.round(hs / 24)} días`;
  },
};

// Una sola regla en toda la app: coma decimal y punto de miles ("1.234,56"). Un punto seguido de tres cifras separa
// miles, como se escribe acá y como lo muestran los campos ya completados ("1.500" es mil quinientos; 12,345 se escribe con coma).
// Por eso todo campo se precarga con fmt (fmt.campo, fmt.num) y nunca con String(): String(12.345) daría "12.345", que se leería como 12345.
// También acepta "1234.56" (un punto con otra cantidad de cifras) y "1234,56".
export function aNumero(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().replace(/−/g, '-').replace(/[^\d.,\-]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s) || (s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  return Number(s);
}

// h('div.clase', {onclick}, hijo, 'texto', [hijos]) → nodo. Nunca interpreta HTML: los datos externos entran como texto.
export function h(sel, ...resto) {
  const [tagId, ...clases] = sel.split('.');
  const [tag, id] = tagId.split('#');
  const el = document.createElement(tag || 'div');
  if (id) el.id = id;
  if (clases.length) el.className = clases.join(' ');
  for (const r of resto.flat(Infinity)) {
    if (r == null || r === false) continue;
    if (r instanceof Node) el.append(r);
    else if (typeof r === 'object') {
      for (const [k, v] of Object.entries(r)) {
        if (v == null || v === false) continue;
        if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'open' || k === 'selected') el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    } else el.append(String(r));
  }
  return el;
}

// Reemplaza el contenido de un nodo (acepta null, false y listas, igual que h).
export const poner = (el, ...hijos) => el.replaceChildren(...hijos.flat(Infinity).filter(x => x != null && x !== false));

export const suma = (arr, fn = x => x) => arr.reduce((a, x) => a + (fn(x) || 0), 0);
export const clon = o => JSON.parse(JSON.stringify(o));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
