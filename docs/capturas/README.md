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

## Ronda 5

Cartera de ejemplo ajustada (`NUCLEO_EN_OBJETIVO=1`): el núcleo pesa 75% de LP y NVDA está 2 puntos abajo de su objetivo. Se sacan con `NODE_PATH=$(npm root -g) node tools/capturas_ronda5.mjs docs/capturas`.

| Archivo | Qué muestra |
|---|---|
| `ronda5-hoy-aporte.png` | Hoy: el paso "Aportá" con el detalle abierto (por qué se reparte así y quién no recibe) |
| `ronda5-aportar.png` | Aportar: el mismo reparto con las compras y la explicación |
| `ronda5-satelites.png` | Informes → Trimestral: tabla de satélites con objetivo y "Recibe aportes" editables |
| `ronda5-satelites-error.png` | Lo mismo con un objetivo que pasa el de R5: avisa y no guarda |

# Capturas de la ronda 6 (Informes → Mes)

Mismo celular y misma cartera de ejemplo. Se sacan con `NODE_PATH=$(npm root -g) node tools/capturas_ronda6.mjs docs/capturas <etiqueta>`
(con `CHART_JS=<chart.umd.js 4.4.1>` se dibujan los gráficos aunque el entorno no llegue al CDN; `PDF=1` también guarda el PDF, que no se versiona).
El script mide cada período, abre cada número subrayado y comprueba que la hoja traiga sus cifras, y revisa la impresión, la línea de ayuda
y las reglas de Trimestral. Sale con error si Mes pasa de 3 pantallas, 300 palabras o 30 números.

| Archivo | Qué muestra |
|---|---|
| `ronda6-antes-mes.png` | Mes antes de la ronda (mensual + rendimiento: 6,44 pantallas, 816 palabras, 139 números) |
| `ronda6-despues-mes.png` | Mes después (2,00 pantallas, 186 palabras, 26 números) |
| `ronda6-despues-hoja.png` | La hoja que abre tocar el resultado |
| `ronda6-despues-trimestral-reglas.png` | Las reglas de Trimestral, un renglón cada una, sin cortes |
| `ronda6-despues-barra-parte-en-cero.png` | La barra de "De dónde vino" cuando una parte redondea a 0,0% (sin segmento y en gris), con las dos partes y con ninguna |
| `ronda6-despues-impresion.png` | La vista de impresión: la vista corta y, al final, el anexo con las cuentas |
| `ronda6-etapa0…5-medidas.json` | Medidas de Mes antes de la ronda y después de cada etapa |
| `ronda6-despues-medidas.json` | Medidas finales por período, las hojas y las comprobaciones en el navegador |

## Ronda 7 · Informes → Mes, que los números cierren

Se sacan con `NODE_PATH=$(npm root -g) node tools/capturas_ronda7.mjs docs/capturas <etiqueta>`; `CASO_REAL=1` arma el mes que sube 6% con poca plata y baja 3% con más plata después de un aporte (ganancia en porcentaje, pérdida en dólares) y `CASO_SALTO=1`, un registro que baja USD 480 y otro que sube USD 350 sin que los precios lo expliquen. Los `*-medidas.json` traen alto, palabras, números y lo que dice cada hoja.

| Archivo | Qué muestra |
|---|---|
| `ronda7-antes-mes-mes.png` / `ronda7-despues-mes.png` | Mes con el ejemplo, antes y después |
| `ronda7-antes-caso-real-mes-mes.png` / `ronda7-despues-caso-real-mes.png` | El caso real: antes decía "perdiste USD 160 (+2,8%)"; después, "(−2,5% de tu plata)" |
| `ronda7-despues-caso-real-hoja-resultado.png` | La hoja del resultado con la oración que explica la diferencia |
| `ronda7-despues-caso-real-hoja-vale-hoy.png` / `…-hoja-valia.png` | De qué estaba hecho un valor |
| `ronda7-despues-caso-real-tramos-mes.png` | Tramo por tramo, un registro por fila |
| `ronda7-despues-tramos-año.png` | Tramo por tramo, un mes por fila, con lo estimado en gris |
| `ronda7-despues-caso-salto-aviso-de-salto.png` | Los dos avisos de salto en Mes |
| `ronda7-despues-caso-salto-formulario-retiro.png` | "Cargar retiro" abre "Saqué plata" ya completado |
| `ronda7-despues-caso-salto-formulario-saque-plata.png` | "Saqué plata" abierto desde el menú |
| `ronda7-despues-caso-salto-mes-despues-del-retiro.png` | Mes después de cargar el retiro: queda un solo aviso |
| `ronda8-3-antes-dialogo-aporte.png` | El diálogo de aporte antes de la ronda 8.3 (precio y gastos en columnas cortadas, párrafo de explicación) |
| `ronda8-3-antes-movimientos.png` | Registrar un movimiento antes: solo el formulario |
| `ronda8-3-despues-dialogo-aporte.png` | El diálogo nuevo: fecha, MEP, Aportaste en $ y USD y una fila por compra |
| `ronda8-3-despues-movimientos.png` | Los últimos movimientos arriba del formulario |
| `ronda8-3-despues-detalle.png` / `ronda8-3-despues-borrar.png` | El detalle de un movimiento y la confirmación de borrar |
| `ronda8-3-despues-venta.png` | Las ventas con la misma tabla ("Cobraste") |
