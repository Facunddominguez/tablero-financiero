# Capturas de la ronda 4

Celular de 390 × 844, cartera inventada de `js/ejemplo.js` cifrada con una clave de prueba (nada privado). Se sacan con
`NODE_PATH=$(npm root -g) node tools/capturas.mjs docs/capturas <etiqueta>`; `REALES=1` usa las noticias y los formularios 4 reales
(públicos) y `SIN_RESUMEN=1` quita el resumen del sábado. Los `*-medidas.json` traen el alto de cada vista y lo que bajó la app.

| Archivo | Qué muestra |
|---|---|
| `antes-hoy.png` / `despues-hoy.png` | Hoy, con el resumen del sábado sin leer |
| `antes-radar.png` / `despues-radar.png` | Radar con los datos de ejemplo |
| `antes-radar-noticias-reales.png` / `despues-radar-noticias-reales.png` | Radar con las noticias y los directivos reales |
| `despues-radar-resumen-abierto.png` | Radar con el resumen del sábado abierto (desde Hoy) |
| `antes-menu.png` / `despues-menu.png` | Menú ⋯ |

Alto de cada vista, en pantallas de 844 px (ver `docs/plan.md` para la tabla completa y las decisiones):

| Vista | Antes | Después |
|---|---|---|
| Hoy | 6,53 · 1057 palabras | 1,43 · 142 palabras |
| Radar | 3,40 · 533 palabras | 2,10 · 259 palabras |
| Cartera | 2,45 · 260 palabras | 2,43 · 260 palabras |
| Aportar | 2,11 · 258 palabras | 2,11 · 258 palabras |
| Informes → Mensual / Rendimiento (ahora Mes) | 2,68 · 267 palabras | 6,44 · 816 palabras |
| Informes → Rendimiento (suma a Mes) | 4,17 · 574 palabras | — |
| Informes → Proyección | 3,12 · 452 palabras | 3,12 · 445 palabras |
| Informes → Trimestral | 9,74 · 1198 palabras | 9,74 · 1191 palabras |
| Informes → Calendario | 2,06 · 240 palabras | 2,06 · 233 palabras |
| Informes → Predicciones y fantasmas (ahora en Radar) | 1,15 · 103 palabras | — |
| Informes → Anual (ahora Contador) | 2,85 · 323 palabras | 2,85 · 316 palabras |
| Menú ⋯ (alto) | 809 px | 782 px |
| Datos que baja la app al abrir (ejemplo) | 80 KB | 68 KB |
| Datos que baja la app al abrir (con noticias y directivos reales) | 536 KB | 71 KB (visitando todas las vistas: 530 KB) |

Hoy y Radar según el caso:

| Caso | Hoy antes → después | Radar antes → después |
|---|---|---|
| Ejemplo, con el resumen del sábado sin leer | 6,53 → 1,43 | 3,40 → 2,10 |
| Ejemplo, sin resumen (la medida de partida) | 5,08 → 1,48 | 3,40 → 1,99 |
| Noticias y directivos reales, con resumen | 6,53 → 1,43 | 4,32 → 2,17 (con el resumen abierto: 3,20) |
