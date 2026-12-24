// Arranque: desbloqueo, carga de datos, estado, sincronización y navegación.
import { h, poner, fechas, fmt, uid, clon } from './util.js';
import { db } from './db.js';
import { derivarClave, descifrar, cifrar } from './cripto.js';
import { guardarCifrado, leerCifrado, bloqueo } from './seguridad.js';
import { sincronizar, leerRemoto, repoDeUbicacion, actualizarMercado, leerArchivosMercado, probarActions, publicarSeguimiento, DIFERIDOS } from './sync.js';
import { seguimiento } from './seguimiento.js';
import { eventosSenales } from './directivos.js';
import { expuestoAlCanje } from './finanzas.js';
import { aplicarEventos, valuar, snapshotDe, sinRetirados, eventoRetirado, registroBase, preciosDelDia, registroConMovimiento } from './estado.js';
import { planificador } from './motor.js';
import { vistaHoy } from './ui/hoy.js';
import { vistaCartera } from './ui/cartera.js';
import { vistaAportar } from './ui/aportar.js';
import { vistaInformes } from './ui/informes.js';
import { vistaRadar } from './ui/radar.js';
import { abrirMenu } from './ui/menu.js';
import { nuevaNavegacion } from './ui/resumen.js';
import { necesidades, ALIAS } from './rutas.js';

const VISTAS = [
  { id: 'hoy', nombre: 'Hoy', vista: vistaHoy },
  { id: 'cartera', nombre: 'Cartera', vista: vistaCartera },
  { id: 'aportar', nombre: 'Aportar', vista: vistaAportar },
  { id: 'informes', nombre: 'Informes', vista: vistaInformes },
  { id: 'radar', nombre: 'Radar', vista: vistaRadar },
];
const LOCALES = ['eventos', 'snapshots', 'base_local', 'github', 'sync'];

const S = {
  sobre: null, clave: null, base: null, eventos: [], snaps: {}, ext: {}, estado: null, plan: null,
  gh: null,            // { repo, token }: permiso para guardar en GitHub (en memoria, descifrado)
  localManda: false,   // hay un respaldo importado que todavía no se subió
  sync: { fecha: null, ids: new Set(), error: null, enCurso: false },
  precios: { enCurso: null, etapa: null, error: null }, // pedido de precios nuevos a GitHub
  seguimiento: { error: null }, // lista pública de tickers a seguir
  cargados: new Set(), pidiendo: {}, // archivos grandes que se piden al abrir la vista que los usa (DIFERIDOS)
  aviso: null,
};
const raiz = document.getElementById('app');
const json = (url) => fetch(url, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);

// ---------- tema ----------
export function aplicarTema(t) {
  if (t === 'claro' || t === 'oscuro') document.documentElement.dataset.tema = t; else delete document.documentElement.dataset.tema;
  try { t ? localStorage.setItem('tema', t) : localStorage.removeItem('tema'); } catch { /* sin almacenamiento */ }
}
try { aplicarTema(localStorage.getItem('tema')); } catch { /* sin almacenamiento */ }

// ---------- estado ----------
function recalcular() {
  const datos = aplicarEventos(S.base, S.eventos);
  Object.assign(datos.snapshots, S.snaps);
  S.estado = valuar(datos, S.ext, fechas.hoy());
  S.plan = planificador(S.estado, S.estado.hoy);
}
const persistir = (k, v) => guardarCifrado(k, v, S.clave, S.sobre.salt).catch(() => {});

async function guardarSnapshot() {
  const base = S.base.meta.fecha_snapshot;
  // El registro base se valúa con el MEP de mercado de ese día; si quedó guardado con el del resumen, se rehace.
  const guardado = S.estado.datos.snapshots[base], nuevo = !guardado || S.ext.historico ? registroBase(S.base, S.ext.historico) : null;
  if (nuevo && (!guardado || (S.ext.historico && guardado.mep !== nuevo.mep))) S.snaps[base] = nuevo;
  // Los registros rehechos (data/correcciones.json) reemplazan a los que había en este dispositivo, y así también se sincronizan.
  for (const [f, s] of Object.entries(S.estado.datos.snapshots)) if (s.corregido) S.snaps[f] = s;
  // Solo con precios de ese mismo día: con los del archivo base o los de ayer el punto del día quedaría corrido.
  if (preciosDelDia(S.estado)) S.snaps[S.estado.hoy] = snapshotDe(S.estado);
  S.estado.datos.snapshots = { ...S.estado.datos.snapshots, ...S.snaps };
  await persistir('snapshots', S.snaps);
}

// Lo que ya está en el archivo publicado deja de guardarse aparte en este dispositivo.
function podar() {
  const enArchivo = new Set((S.base.eventos || []).map(e => e.id));
  const antes = S.eventos.length;
  S.eventos = S.eventos.filter(e => !enArchivo.has(e.id));
  return antes !== S.eventos.length;
}

// ---------- sincronización ----------
let temporizador;
function programarSync() {
  if (!S.gh) return;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => ctx.sincronizarAhora().catch(() => {}), 4000);
}

// Reemplaza los datos de mercado si los recibidos son más nuevos que los que hay.
async function usarMercado(nuevos, { forzar = false } = {}) {
  if (!nuevos?.mercado?.generado) return false;
  const actual = S.ext.mercado?.generado || '';
  if (!forzar && nuevos.mercado.generado <= actual) return false;
  S.ext = { ...S.ext, ...Object.fromEntries(Object.entries(nuevos).filter(([, v]) => v)) };
  recalcular(); await guardarSnapshot(); pintar();
  await registrarSenales();
  return true;
}

// Las señales de directivos que se ven por primera vez quedan como carteras fantasma, para medirlas contra SPY.
let anotando = false; // los precios y los datos remotos llegan a la vez: se anota de a una
async function registrarSenales() {
  if (!S.estado || S.localManda || anotando) return;
  const nuevas = eventosSenales(S.estado);
  if (!nuevas.length) return;
  anotando = true;
  try { await ctx.registrar(...nuevas); } finally { anotando = false; }
}

// Publica la lista de tickers a seguir (data/seguimiento.json). Si falla, no frena nada: se reintenta en la próxima.
async function publicarLista() {
  const gh = S.gh;
  // sin los ratios cargados la lista saldría mal (no se sabría el subyacente de cada CEDEAR): mejor la próxima
  if (!gh || !S.estado?.ratios || S.localManda) return;
  try { await publicarSeguimiento(gh, seguimiento(S.estado)); S.seguimiento = { error: null }; }
  catch (err) { S.seguimiento = { error: err.message }; }
}

// Baja un archivo diferido. Con permiso se lee directo de GitHub (siempre al día); si no, de la página publicada.
async function bajarDiferido(k) {
  let valor = null;
  if (S.gh) valor = (await leerArchivosMercado(S.gh, fetch, { extra: [k], soloExtra: true }).catch(() => ({})))[k] || null;
  if (!valor) valor = await json(DIFERIDOS[k]);
  S.ext = { ...S.ext, [k]: valor };
  S.cargados.add(k);
  delete S.pidiendo[k];
  return valor;
}

// Con permiso, los precios se leen directo de GitHub: la página publicada tarda unos minutos en reflejar cada actualización.
async function refrescarMercado() {
  if (!S.gh) return;
  await usarMercado(await leerArchivosMercado(S.gh, fetch, { extra: [...S.cargados] }).catch(() => null));
}

// Trae la copia más nueva directo de GitHub: la página publicada puede tardar varios minutos en actualizarse.
async function refrescarRemoto() {
  const repo = S.gh?.repo || repoDeUbicacion();
  if (!repo || S.localManda) return;
  try {
    const { sobre } = await leerRemoto({ repo, token: S.gh?.token });
    if (sobre.iv === S.sobre.iv || sobre.salt !== S.sobre.salt) return;
    S.base = await descifrar(sobre, S.clave); S.sobre = sobre;
    if (podar()) await persistir('eventos', S.eventos);
    recalcular(); await guardarSnapshot(); pintar();
  } catch (err) { if (err.codigo === 'token') { S.sync.error = err.message; pintarSync(); } }
}

const ctx = {
  get estado() { return S.estado; },
  get plan() { return S.plan; },
  get permiso() { return S.gh ? { repo: S.gh.repo } : null; },
  get errorSeguimiento() { return S.seguimiento.error; },
  get repoSugerido() { return S.gh?.repo || repoDeUbicacion(); },
  // Cambios que solo existen en este dispositivo.
  get pendientes() { const enArchivo = new Set((S.base.eventos || []).map(e => e.id)); return S.eventos.filter(e => !enArchivo.has(e.id) && !S.sync.ids.has(e.id)).length; },
  // Estado de la sincronización en una frase, para mostrar siempre lo mismo en todos lados.
  get sync() {
    const n = ctx.pendientes;
    if (S.sync.enCurso) return { clase: 'neutro', texto: 'Sincronizando…' };
    if (S.sync.error) return { clase: 'mal', texto: `No se pudo sincronizar: ${S.sync.error}`, n };
    if (!S.gh) return n ? { clase: 'alerta', texto: `${n} ${n === 1 ? 'cambio guardado' : 'cambios guardados'} solo en este dispositivo`, n } : { clase: 'neutro', texto: 'Este dispositivo todavía no sincroniza', n };
    if (n) return { clase: 'alerta', texto: `${n} ${n === 1 ? 'cambio' : 'cambios'} sin subir`, n };
    return { clase: 'ok', texto: S.sync.fecha ? `Sincronizado ${fmt.hace(S.sync.fecha)}` : 'Sincronización activada', n };
  },
  // Estado del pedido de precios nuevos, en una frase (se muestra en Hoy y en Fuentes y fechas).
  get precios() {
    const p = S.precios;
    if (!S.gh) return { clase: 'neutro', texto: 'Para actualizar desde acá hace falta activar la sincronización', puede: false };
    if (p.enCurso) return { clase: 'neutro', texto: { pedido: 'Pedido a GitHub…', queued: 'En cola en GitHub…', in_progress: 'Bajando precios…', leyendo: 'Trayendo los precios nuevos…' }[p.etapa] || 'Pidiendo precios…', puede: false };
    if (p.error) return { clase: 'mal', texto: p.error, puede: true };
    return { clase: '', texto: 'Actualizar ahora', puede: true };
  },
  // Lanza la actualización en GitHub, espera el resultado y muestra los precios nuevos. Tarda alrededor de un minuto.
  actualizarPrecios() {
    if (!S.gh) return Promise.reject(new Error('Falta activar la sincronización en este dispositivo.'));
    if (S.precios.enCurso) return S.precios.enCurso;
    const gh = S.gh;
    S.precios = { enCurso: null, etapa: 'pedido', error: null };
    S.precios.enCurso = actualizarMercado(gh, { alAvanzar: etapa => { S.precios.etapa = etapa; pintarPrecios(); }, extra: [...S.cargados] })
      .then(async nuevos => {
        if (!nuevos.mercado) throw new Error('GitHub terminó pero no pude leer los precios nuevos. Recargá la página en un rato.');
        S.precios = { enCurso: null, etapa: null, error: null };
        if (S.gh === gh) await usarMercado(nuevos, { forzar: true }); else pintarPrecios();
        return nuevos.mercado.generado;
      })
      .catch(err => {
        S.precios = { enCurso: null, etapa: null, error: err.codigo === 'demora' ? err.message : `No se pudo actualizar: ${err.message}` };
        pintarPrecios();
        throw err;
      });
    pintarPrecios();
    return S.precios.enCurso;
  },
  // Guarda uno o más eventos en este dispositivo, vuelve a calcular todo y los sube si hay permiso.
  async registrar(...eventos) {
    const ts = new Date().toISOString();
    // `de: n` (un número) liga un evento al que va en la posición n de esta misma tanda: si ese se anula, este no cuenta.
    const ids = eventos.map(() => uid());
    eventos.forEach((e, i) => S.eventos.push({ id: ids[i], ts: ts.slice(0, -1) + String(i).padStart(3, '0') + 'Z', ...e, ...(typeof e.de === 'number' ? { de: ids[e.de] } : {}) }));
    await guardarCifrado('eventos', S.eventos, S.clave, S.sobre.salt);
    recalcular();
    // Un movimiento nuevo con fecha pasada: se rehacen los registros desde esa fecha hasta ayer (el de hoy se rehace solo, con los precios de hoy),
    // y cada uno anota el movimiento en `con` (así el aporte cuenta en su fecha y no el día en que se cargó, ver finanzas.js flujosVisibles).
    // Una edición (anular + el nuevo, en la misma tanda) no rehace nada: los registros ya tenían el movimiento original.
    if (!eventos.some(ev => ev.tipo === 'anular')) {
      const pos = new Map(S.estado.posiciones.map(p => [p.ticker, p]));
      eventos.forEach((ev, i) => {
        if (!['aporte', 'compra', 'retiro'].includes(ev.tipo) || ev.rehecho === false || !ev.fecha || ev.fecha >= S.estado.hoy) return;
        for (const f of Object.keys(S.estado.datos.snapshots).filter(f => f >= ev.fecha && f < S.estado.hoy)) {
          const guardado = S.snaps[f] || S.estado.datos.snapshots[f];
          if (guardado.con?.includes(ids[i])) continue;
          S.snaps[f] = { ...registroConMovimiento(guardado, ev, t => pos.get(t)?.grupo, t => !!pos.get(t) && expuestoAlCanje(pos.get(t))), con: [...(guardado.con || []), ids[i]] };
        }
      });
    }
    recalcular(); await guardarSnapshot(); pintar();
    programarSync();
  },
  // Archivos grandes (DIFERIDOS): se bajan la primera vez que una vista los necesita, no al abrir. Devuelve true si bajó algo nuevo.
  // Quien llama vuelve a dibujar; acá solo se recalcula con lo nuevo. Si no se puede bajar, queda en null y la vista dice que no hay datos.
  faltan: claves => [].concat(claves).filter(k => DIFERIDOS[k] && !S.cargados.has(k)),
  async cargar(claves) {
    const faltan = ctx.faltan(claves);
    if (!faltan.length) return false;
    await Promise.all(faltan.map(k => S.pidiendo[k] || (S.pidiendo[k] = bajarDiferido(k))));
    recalcular();
    if (faltan.includes('directivos')) registrarSenales().catch(() => {});
    return true;
  },
  menu: (seccion, arg) => abrirMenu(ctx, seccion, arg),
  ir: destino => { location.hash = destino; },
  // Estado completo de este dispositivo: base + todos los eventos + valores diarios.
  completo() {
    const d = clon(S.base);
    const vistos = new Set();
    d.eventos = [...(S.base.eventos || []), ...S.eventos].filter(e => !vistos.has(e.id) && vistos.add(e.id));
    d.snapshots = { ...(S.base.snapshots || {}), ...S.snaps };
    d.meta.sincronizado = new Date().toISOString();
    return sinRetirados(d);
  },
  cifrarDatos: datos => cifrar(datos, S.clave, S.sobre.salt, S.sobre.iter),
  // Abre un respaldo cifrado. Con la misma clave de ahora no pide nada; si se cifró con otra, hace falta esa frase.
  // Devuelve null si no se puede abrir con lo que hay.
  async abrirRespaldo(sobre, frase) {
    if (sobre.salt === S.sobre.salt) { const r = await descifrar(sobre, S.clave).catch(() => null); if (r) return r; }
    if (!frase) return null;
    const clave = await derivarClave(frase, sobre.salt, sobre.iter || S.sobre.iter).catch(() => null);
    return clave ? descifrar(sobre, clave).catch(() => null) : null;
  },

  // Lee lo último de GitHub, lo une con lo local y lo sube. Si falla, lo local queda intacto.
  async sincronizarAhora(opciones = {}) {
    if (!S.gh) throw new Error('Falta activar la sincronización en este dispositivo.');
    if (S.sync.enCurso) return null;
    const claveNueva = opciones.claveNueva; // { clave, salt } al cambiar la clave
    S.sync.enCurso = true; pintarSync();
    try {
      const r = await sincronizar({
        gh: S.gh, local: ctx.completo(), localManda: S.localManda,
        abrir: sobre => sobre.salt === S.sobre.salt ? descifrar(sobre, S.clave).catch(() => null) : null,
        cerrar: datos => claveNueva ? cifrar(datos, claveNueva.clave, claveNueva.salt, S.sobre.iter) : cifrar(datos, S.clave, S.sobre.salt, S.sobre.iter),
      });
      if (claveNueva) { S.clave = claveNueva.clave; if (await db.leer('clave').catch(() => null)) await db.guardar('clave', { clave: S.clave, salt: claveNueva.salt }); }
      S.base = r.datos; S.sobre = r.sobre; S.localManda = false;
      S.sync = { fecha: new Date().toISOString(), ids: new Set(r.datos.eventos.map(e => e.id)), error: null, enCurso: false };
      await db.borrar('base_local').catch(() => {});
      await persistir('sync', { fecha: S.sync.fecha, ids: [...S.sync.ids] });
      if (claveNueva) { await persistir('eventos', S.eventos); await persistir('snapshots', S.snaps); await persistir('github', S.gh); }
      if (r.recibidos > 0) { recalcular(); await guardarSnapshot(); pintar(); } else pintarSync();
      publicarLista();
      return r;
    } catch (err) {
      S.sync.enCurso = false; S.sync.error = err.message || 'Error inesperado.'; pintarSync();
      throw err;
    }
  },
  // Prueba el permiso haciendo una sincronización real; solo se guarda si funcionó.
  async guardarPermiso(repo, token) {
    const anterior = S.gh;
    S.gh = { repo, token }; S.sync.error = null;
    try { await ctx.sincronizarAhora(); await guardarCifrado('github', S.gh, S.clave, S.sobre.salt); }
    catch (err) { S.gh = anterior; S.sync.error = null; pintarSync(); throw err; }
    S.precios.error = null; pintarPrecios();
    const sinActions = await probarActions(S.gh);
    return sinActions ? `Sincroniza bien, pero este permiso no deja pedir precios.${sinActions.message.match(/ \(GitHub:.*\)$/)?.[0] || ''} Al crearlo hay que marcar también "Actions: Read and write".` : null;
  },
  async borrarPermiso() { S.gh = null; S.sync.error = null; S.precios.error = null; await db.borrar('github'); pintarSync(); pintarPrecios(); },

  // Reemplaza los datos base por un respaldo en JSON plano (queda en este dispositivo hasta sincronizar).
  async importarPlano(obj) {
    S.base = obj; S.eventos = []; S.snaps = {}; S.localManda = true; S.sync.ids = new Set();
    await guardarCifrado('base_local', { datos: obj, guardado: new Date().toISOString() }, S.clave, S.sobre.salt);
    await persistir('eventos', []); await persistir('snapshots', {});
    recalcular(); await guardarSnapshot(); pintar(); programarSync();
  },
  // Cambia la frase: se vuelve a cifrar todo y se sube en el mismo paso. Si la subida falla, no cambia nada.
  async cambiarClave(frase) {
    if (!S.gh) throw new Error('Para cambiar la clave primero activá la sincronización: el archivo publicado tiene que cambiar en el mismo momento.');
    const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    const clave = await derivarClave(frase, salt, S.sobre.iter);
    await ctx.sincronizarAhora({ claveNueva: { clave, salt } });
  },
  bloquear: motivo => bloquear(motivo),
  // Borra de este dispositivo la clave, el permiso de GitHub y todo lo guardado localmente.
  async olvidarDispositivo() {
    for (const k of ['clave', ...LOCALES]) await db.borrar(k).catch(() => {});
    bloqueo.marcar(false);
    location.hash = ''; location.reload();
  },
  aplicarTema, repintar: () => pintar(),
};

function bloquear(motivo) {
  if (!S.base) return;
  bloqueo.marcar(true);
  clearTimeout(temporizador);
  Object.assign(S, { clave: null, base: null, eventos: [], snaps: {}, estado: null, plan: null, gh: null });
  document.querySelectorAll('dialog').forEach(d => d.close());
  pantallaClave(motivo || 'Bloqueado. Escribí la clave para seguir.');
}

// ---------- pantalla de clave ----------
function pantallaClave(mensaje) {
  const campo = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Clave', 'aria-label': 'Clave', required: true });
  const ver = h('button.fantasma-texto', { type: 'button', onclick: () => { campo.type = campo.type === 'password' ? 'text' : 'password'; ver.textContent = campo.type === 'password' ? 'Mostrar' : 'Ocultar'; } }, 'Mostrar');
  const bloqueado = bloqueo.activo(); // al desbloquear no se toca lo que el dispositivo ya recordaba
  const recordar = h('input', { type: 'checkbox', checked: true });
  const error = h('p.error', { role: 'alert' });
  const btn = h('button.boton.primario', { type: 'submit' }, 'Abrir');
  poner(raiz, h('main.puerta',
    h('form', {
      onsubmit: async ev => {
        ev.preventDefault();
        btn.disabled = true; btn.textContent = 'Abriendo…'; error.textContent = '';
        try {
          const clave = await derivarClave(campo.value, S.sobre.salt, S.sobre.iter);
          S.base = await descifrar(S.sobre, clave);
          S.clave = clave;
          if (!bloqueado) {
            if (recordar.checked) await db.guardar('clave', { clave, salt: S.sobre.salt }).catch(() => {});
            else await db.borrar('clave').catch(() => {});
          }
          bloqueo.marcar(false);
          await cargarTodo(campo.value);
        } catch {
          error.textContent = 'Esa clave no abre los datos. Probá de nuevo.';
          btn.disabled = false; btn.textContent = 'Abrir'; campo.select();
        }
      },
    },
      h('p.puerta-marca', 'Tablero'),
      h('h1', mensaje ? 'Tablero bloqueado' : 'Tus datos están cifrados'),
      h('p.nota', mensaje || 'Escribí la clave para verlos. Se descifran en este dispositivo; la clave no se envía a ningún lado.'),
      h('div.campo-clave', campo, ver),
      bloqueado ? null : h('label.casilla', recordar, h('span', 'Recordar en este dispositivo'), h('small', 'No lo marques si el dispositivo no es tuyo.')),
      error, btn)));
  campo.focus();
}

// ---------- carga ----------
// Lee lo guardado en este dispositivo. Si algo quedó cifrado con una clave anterior, intenta abrirlo con la misma frase.
async function leerLocal(k, frase) {
  let r = await leerCifrado(k, S.clave).catch(() => null);
  if (r?.ilegible && frase && r.salt && r.salt !== S.sobre.salt) {
    const vieja = await derivarClave(frase, r.salt, S.sobre.iter).catch(() => null);
    if (vieja) r = await leerCifrado(k, vieja).catch(() => null);
  }
  if (r?.ilegible) { // no se pudo abrir: se aparta sin borrarlo
    await db.guardar(k + '_sin_abrir', await db.leer(k)).catch(() => {});
    await db.borrar(k).catch(() => {});
    S.aviso = 'En este dispositivo había cambios guardados con una clave anterior y no se pudieron abrir. Quedaron apartados, no se borraron.';
    return null;
  }
  if (r?.enClaro && r.valor != null) await persistir(k, r.valor); // migra el formato viejo
  return r ? r.valor : null;
}

let vigilando = false;
async function cargarTodo(frase) {
  const publicos = { mercado: 'data/market.json', calendario: 'data/calendario.json', insiders: 'data/insiders.json', historico: 'data/historico.json', ratios: 'tools/cedear_ratios.json', feriados: 'data/feriados_eeuu.json', feriadosAr: 'data/feriados_ar.json', largoPlazo: 'data/largo_plazo.json', supuestos: 'data/supuestos.json', agenda: 'data/agenda.json', eventosFijos: 'data/eventos.json', iaUso: 'data/ia_uso.json', resumen: 'data/resumen.json', semaforo: 'data/semaforo.json', correcciones: 'data/correcciones.json' };
  const ext = Object.fromEntries(await Promise.all(Object.entries(publicos).map(async ([k, url]) => [k, await json(url)])));
  const [eventos, snaps, local, gh, sync] = [await leerLocal('eventos', frase), await leerLocal('snapshots', frase), await leerLocal('base_local', frase), await leerLocal('github', frase), await leerLocal('sync', frase)];
  // Un respaldo importado manda hasta que se suba.
  S.localManda = !!(local && (!S.base.meta.sincronizado || S.base.meta.sincronizado < local.guardado));
  if (S.localManda) S.base = local.datos; else if (local) await db.borrar('base_local').catch(() => {});
  // lo de funciones sacadas que haya quedado sin subir no cuenta como cambio pendiente
  S.eventos = (eventos || []).filter(x => !eventoRetirado(x));
  if (S.eventos.length !== (eventos || []).length) await persistir('eventos', S.eventos);
  podar();
  S.snaps = snaps || {};
  S.gh = gh?.token ? gh : null;
  S.sync = { fecha: sync?.fecha || null, ids: new Set(sync?.ids || []), error: null, enCurso: false };
  S.ext = ext;
  S.cargados = new Set(); S.pidiendo = {}; // al desbloquear de nuevo hay que volver a pedir los diferidos
  recalcular();
  await guardarSnapshot();
  armarMarco();
  pintar();
  if (!vigilando) { vigilando = true; bloqueo.vigilar(() => bloquear('Se bloqueó por inactividad. Escribí la clave para seguir.')); }
  // Sin cambios por subir, la lista de seguimiento se revisa al abrir; con cambios, después de sincronizar.
  // Las señales del radar se anotan recién con los datos más nuevos, para no repetir lo que ya anotó otro dispositivo.
  refrescarRemoto().then(registrarSenales).catch(() => {}).then(() => { if (ctx.pendientes) programarSync(); else publicarLista(); });
  refrescarMercado();
}

// ---------- marco y navegación ----------
let principal, nav;
function armarMarco() {
  principal = h('main', { id: 'principal', tabindex: '-1' });
  nav = h('nav.nav', { 'aria-label': 'Secciones' });
  poner(raiz,
    h('header.barra', h('a.marca', { href: '#hoy' }, 'Tablero'), nav,
      h('button.icono.mas', { type: 'button', 'aria-label': 'Más opciones', onclick: () => abrirMenu(ctx) }, '⋯')),
    principal);
}

// Actualiza solo los indicadores de sincronización (sin redibujar la pantalla, para no interrumpir lo que se esté escribiendo).
function pintarSync() {
  if (!S.estado) return;
  const s = ctx.sync, mas = document.querySelector('.mas');
  if (mas) { mas.classList.toggle('con-punto', s.clase === 'alerta' || s.clase === 'mal'); mas.classList.toggle('punto-mal', s.clase === 'mal'); mas.title = s.texto; }
  document.querySelectorAll('[data-sync]').forEach(el => { el.textContent = s.texto; el.className = `linea-sync ${s.clase}`; });
}

// Actualiza solo los indicadores del pedido de precios.
function pintarPrecios() {
  if (!S.estado) return;
  const p = ctx.precios;
  document.querySelectorAll('[data-precios]').forEach(el => { el.textContent = p.texto; el.className = `linea-sync ${p.clase}`; el.disabled = !p.puede; });
}

function pintar() {
  const hash = location.hash.replace('#', '');
  if (ALIAS[hash]) { history.replaceState(null, '', '#' + ALIAS[hash]); return pintar(); }
  const [id, sub] = (hash || 'hoy').split('/');
  const v = VISTAS.find(x => x.id === id) || VISTAS[0];
  poner(nav, ...VISTAS.map(x => h('a', { href: '#' + x.id, 'aria-current': x === v ? 'page' : null }, x.nombre)));
  document.title = v.id === 'hoy' ? 'Tablero' : `${v.nombre} · Tablero`;
  const faltan = ctx.faltan(necesidades(v.id, sub));
  if (faltan.length) {
    poner(principal, h('div.vista', h('p.cargando', 'Cargando…')));
    const hashAntes = location.hash;
    ctx.cargar(faltan).catch(() => {}).then(() => { if (S.estado && location.hash === hashAntes) pintar(); });
    pintarSync(); pintarPrecios();
    return;
  }
  poner(principal, S.aviso ? h('p.aviso.alerta.aviso-global', S.aviso) : null, v.vista(ctx, sub));
  pintarSync(); pintarPrecios();
}
window.addEventListener('hashchange', () => { if (S.estado) { nuevaNavegacion(); pintar(); window.scrollTo(0, 0); } });
window.addEventListener('online', () => { if (S.estado && ctx.pendientes) programarSync(); });

async function iniciar() {
  poner(raiz, h('p.cargando', 'Cargando…'));
  // Primero la copia directa de GitHub (siempre al día); si no se puede, la de la página publicada.
  const repo = repoDeUbicacion();
  if (repo) S.sobre = await Promise.race([leerRemoto({ repo }).then(r => r.sobre), new Promise(ok => setTimeout(() => ok(null), 4000))]).catch(() => null);
  if (!S.sobre) S.sobre = await json('data/cartera.enc.json');
  if (!S.sobre) { poner(raiz, h('main.puerta', h('p.error', 'No se pudieron cargar los datos. Revisá la conexión y recargá la página.'))); return; }
  if (bloqueo.activo()) return pantallaClave('Bloqueado. Escribí la clave para seguir.');
  const guardada = await db.leer('clave').catch(() => null);
  if (guardada && guardada.salt === S.sobre.salt) {
    try { S.base = await descifrar(S.sobre, guardada.clave); S.clave = guardada.clave; } catch { /* la clave guardada ya no sirve */ }
  }
  if (S.base) await cargarTodo(); else pantallaClave();
}

export { ctx, S, iniciar };
if (!globalThis.__SIN_ARRANQUE) iniciar();
