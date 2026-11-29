// Pruebas públicas de la ronda 4 (sin datos privados): qué se muestra y dónde. Corren junto con js/pruebas_publicas.js.
import { fuentesDe } from './noticias.js';
import { igual, si } from './pruebas_ronda2.js';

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

export function pruebasRonda4() {
  return [...etapa1()];
}
