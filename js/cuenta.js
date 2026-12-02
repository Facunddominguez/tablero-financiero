// La cuenta que explica un número: renglón por renglón, con el resultado abajo. Puro (sin DOM): lo usan la hoja que abre
// cada número subrayado (js/ui/comun.js), el anexo del PDF y las pruebas.
//
// cuenta = { titulo?, filas: [{ etq, valor, unidad, op? }], total: { etq, valor, unidad, abs? } }
//   unidad: 'usd' | 'pct' (con signo) | 'porc' (sin signo: una tasa o una parte) | 'pp' (diferencia entre dos porcentajes, en puntos) | 'num'
//   dec: decimales a mostrar si no son los de siempre (USD 0, porcentajes 1).
//   op: '+', '−', '×' o '÷' contra lo que va acumulado (el de la primera fila no cuenta).
//   total.abs: se muestra sin signo ("perdiste USD 851"); el signo ya lo dice la palabra.
import { fmt } from './util.js';

// Lo que da la cuenta, sumando renglón por renglón.
export function resolverCuenta(c) {
  let x = null;
  for (const f of c.filas) {
    if (x === null) { x = f.valor; continue; }
    x = f.op === '−' ? x - f.valor : f.op === '×' ? x * f.valor : f.op === '÷' ? x / f.valor : x + f.valor;
  }
  return x;
}

// ¿Cierra la cuenta? El resultado que se muestra coincide con lo que dan los renglones (tolerancia de redondeo).
export function cuentaCierra(c, tolerancia = 0.5) {
  const r = resolverCuenta(c);
  return r != null && Math.abs(r - c.total.valor) <= tolerancia;
}

export function textoValor(v, unidad, { abs = false, dec } = {}) {
  const x = abs ? Math.abs(v) : v;
  switch (unidad) {
    case 'usd': return fmt.usd(x, dec ?? 0);
    case 'pct': return abs ? fmt.pct(x, dec ?? 1) : fmt.pctSigno(x, dec ?? 1);
    case 'porc': return fmt.pct(x, dec ?? 1);
    case 'pp': return `${fmt.num(Math.abs(x) * 100, 1)} puntos`;
    default: return fmt.num(x, Math.abs(x) < 10 && x % 1 ? 2 : 0);
  }
}

// Un renglón de la cuenta como texto, para el anexo impreso y las pruebas: "− Valía el 30/10: USD 8.900".
export const textoFila = f => `${f.op && f.op !== '+' ? f.op + ' ' : f.op === '+' ? '+ ' : ''}${f.etq}: ${textoValor(f.valor, f.unidad, f)}`;
