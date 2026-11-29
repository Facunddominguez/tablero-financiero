// Qué archivos grandes usa cada vista y cómo se llaman las pestañas viejas. Puro.
// Los cuatro archivos de DIFERIDOS (js/sync.js) no se piden al arrancar: se piden la primera vez que una vista los usa.

// id de la vista, o id → { subvista: [...] }. Hoy no usa ninguno: el semáforo y el clima salen de data/semaforo.json y
// las noticias, los directivos y la historia argentina no se muestran ahí.
export const NECESITA = { cartera: ['argentina'], informes: { proyeccion: ['argentina'], trimestral: ['argentina', 'clima'] }, radar: ['noticias', 'directivos'] };
export const necesidades = (id, sub) => { const n = NECESITA[id]; return Array.isArray(n) ? n : (n && n[sub]) || []; };

// Nombres viejos de pestañas: siguen abriendo lo que corresponde.
export const ALIAS = { 'informes/mensual': 'informes/mes', 'informes/rendimiento': 'informes/mes', 'informes/anual': 'informes/contador', 'informes/diario': 'radar/diario' };
