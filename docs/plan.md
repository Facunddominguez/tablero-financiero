# Plan de trabajo por etapas

## Ronda 8.7 · El reporte de Balanz registra los aportes

El dueño cargaba cada aporte a mano (Aportar → Registrar como ejecutado) y después importaba el reporte de Balanz: dos cargas, y la de a mano con errores. El reporte no trae los depósitos, pero sí cada compra con fecha, cantidad, precio, moneda, gastos, MEP y número de boleto. Ahora se compra, se importa el reporte y se confirma con un toque si las compras nuevas fueron plata nueva o salieron de la caja. Datos reales del dueño: ninguno en el repo; las pruebas y las capturas usan reportes inventados. Un commit por etapa, un solo PR.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Compras nuevas del reporte | Hecha | `comprasNuevas` (`js/balanz.js`, pura): nueva si su boleto o liquidación no estaba (`refDeOperacion`); sin número, si no hay un lote igual; un dividendo en acciones no es una compra; "registrada" con los dos montos si hay un aporte o compra a mano (mismo ticker, ±3 días) y "coincide" si da lo mismo (±1%). En la primera importación, solo lo posterior al último aporte. |
| 2 · Una pregunta por fecha | Hecha | Un renglón por fecha en la vista previa (Plata nueva / De la caja; "Usar el del reporte" / "Dejar el de a mano" si estaba cargada a mano). Al confirmar: `importar_lotes` + por fecha un `aporte` o `compra` con `en_lotes` (no suma lotes; la caja se mueve por la diferencia) + los `anular` de lo de a mano + la decisión + el paso "Aportá", todo atado con `de`. `aplicarEventos` anula en cadena lo atado a algo anulado. |
| 3 · Aportar planifica, el reporte registra | Hecha | Botón principal "Ya compré: cargar el reporte de Balanz"; "Registrar a mano" como enlace. "Reporte de Balanz" en el menú, el diálogo y el paso de Hoy; los pasos con las palabras de Balanz (Resultados del período → Posición final → CSV). |
| 4 · Pruebas y cierre | Hecha | `js/pruebas_ronda8.js` (etapa 16): renglón con su total, aporte sin duplicar lotes, De la caja sin flujo, dividendo sin pregunta, lo de a mano con el mismo monto o con otro, anular la importación, importar dos veces, y Mes igual cargado a mano o desde el reporte. Capturas en `docs/capturas/ronda8-7-*`. |

Decisiones: el aporte del reporte se guarda como un `aporte` normal con `en_lotes: true` (en vez de un tipo nuevo) para que la lista de movimientos, Mes y la edición lo traten como cualquier otro; "Usar el del reporte" conserva la naturaleza de lo que reemplaza (un aporte a mano se reemplaza por un aporte; una compra desde caja, por una salida de caja).

## Ronda 8.6 · El CSV de Balanz reconoce los lotes en dólares

Todos los lotes en dólares del CSV de Balanz ("Resultados del período → Posición final") quedaron como lotes en pesos: C1 de IWM dio 1.084,70% (14 a USD 28,25 con $ 4.290 de gastos, tomado como pesos) y el fondo en dólares y la ON dieron +153.238% y +17.463% (su costo en USD se dividió por el MEP). Causa confirmada con una prueba: `XLSX.read` con el `ArrayBuffer` de un CSV sin BOM lo lee como windows-1252 y "Dólares" llega como "DÃ³lares". Las cantidades y los valores de hoy estaban bien.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Leer bien el CSV | Hecha | Un .csv se decodifica como UTF-8 (`textoDeCsv`: con o sin BOM; windows-1252 si trae caracteres de reemplazo) y se pasa a XLSX como texto (`raw`). La moneda sale de la columna Moneda sin depender de los acentos y, si falta, de "/ usd" en Operación o "Dólar" en Tipo (`monedaDeFila`). Los números con punto decimal se leen tal cual (`numeroDeCelda`). Todo en `js/balanz.js`. |
| 2 · La vista previa avisa antes de reemplazar | Hecha | "N lotes en pesos y M en dólares". Una comisión de más de 5% o un costo por unidad a más de 20 veces del precio de hoy (`lotesAbsurdos`) se avisa con el activo y no deja confirmar sin tildar "Revisé y está bien". |
| 3 · Pruebas y cierre | Hecha | `js/pruebas_ronda8.js` (etapa 15) con un CSV inventado en UTF-8 sin BOM y en windows-1252; cómo bajar el reporte de Balanz en NOTAS.md y en el paso a paso del diálogo. |

### Decisiones tomadas (para confirmar)
- **El CSV se lee en texto (`raw`)**: ni números ni fechas los infiere XLSX. En una prueba con la versión 0.18.5 de npm, `cellDates` corría un día atrás las fechas con la zona horaria de Argentina; en texto no pasa. El .xlsx sigue leyéndose como antes.
- **Un texto con un solo punto es un decimal** ("1.237" = 1,237, no 1237): los números del CSV de Balanz vienen con punto decimal. Los que traen coma o más de un punto siguen la regla de la app.
- **La moneda de una fila explícita manda**: si Moneda dice "Pesos", un "/ usd" en Operación no la cambia; solo se mira Operación y Tipo cuando Moneda falta o no se entiende.
- **No se confirma con avisos sin tildar**, aunque el aviso sea un falso positivo (por ejemplo, un CEDEAR que cambió de ratio): se tilda y sigue.
- **Verificación pendiente**: la CDN de SheetJS (0.20.3, la que usa la app) no está accesible desde donde se desarrolló; la confirmación de la causa y de la lectura en texto se hizo con la 0.18.5 de npm. Conviene probar el CSV real una vez con la app publicada.

## Ronda 8.5 · Compras en dólares, con su equivalente en pesos

Una fila en dólares mostraba el precio y los gastos solo en USD, y el prefijo solo se podía tocar con "Otro…": si el dueño compraba en pesos un CEDEAR que la app sugirió en dólares (o al revés), no había cómo cambiarlo. Sin botones ni párrafos nuevos.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · El equivalente a la vista | Hecha | "≈ $ 10.630,00" en chico y en gris debajo del precio por unidad y de los gastos de una fila en dólares, con el MEP del diálogo y al escribir (`equivalenteEnPesos`). En pesos, nada. |
| 2 · Cambiar de moneda en cualquier fila | Hecha | El prefijo se toca en todo CEDEAR con especie en dólares (`especieEnDolares`): pasa a la otra especie y precarga su precio (`pasarDeMoneda`). Acciones locales, ON y fondos, con su moneda fija. Se guarda en la moneda elegida. |
| 3 · Pruebas y cierre | Hecha | `js/pruebas_ronda8.js` (etapa 14), captura `docs/capturas/ronda8-5-*`, notas y PR. |

### Decisiones tomadas (para confirmar)
- **Gastos en 0 no muestran equivalente** ("≈ $ 0,00" no dice nada); el lugar queda reservado para que la fila no salte al escribir.
- **Al cambiar de moneda, los gastos se pasan con el MEP** (120 $ ↔ 0,12 USD) y un precio escrito a mano también; solo el precio precargado se reemplaza por el de la otra especie. Con "Otro…" sigue sin convertir (decisión de la 8.4).
- **Sin especie en dólares conocida** (sin precios recientes de BYMA ni sugerencia) un CEDEAR queda con su moneda: no se inventa un código de especie.
- **Ventas**: pueden cambiar de especie igual; el evento `venta` sigue guardándose en pesos.

## Ronda 8.4 · Precio por unidad y gastos, con el total calculado

El dueño prefiere cargar el precio por unidad y los gastos como figuran en el boleto, ver el total calculado y no volver a mezclar pesos y dólares en una misma columna. Lo demás de la 8.3 se queda igual.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · La fila de compra o venta | Hecha | Dos renglones por fila: Activo · Cantidad · Precio por unidad, y Gastos · Total. Precio y gastos en la moneda de la operación, con el prefijo "$" o "USD" adentro del campo (lo fija el activo; con "Otro…" se toca para cambiar). Total de solo lectura, "$ … · USD …", y al pie la suma de todas las filas. Se precargan el precio sugerido y gastos en 0. |
| 2 · Lo que se guarda | Hecha | La compra guarda el precio cargado y los gastos en pesos (los de USD, con el MEP del diálogo); al editar se ven el precio y los gastos guardados, con los gastos en la moneda de la operación; lo de la 8.3 se abre igual. `compraDeFila` y `ventaDeFila` se ajustan, `filaDeCompra` y `filaDeVenta` abren lo guardado y `pagoDeCompra` se borró. |
| 3 · Pruebas y cierre | Hecha | `js/pruebas_ronda8.js` (etapa 13): 7 EEM a $ 10.629,79 con $ 120 (total $ 74.528,53), CEDEAR en dólares con USD 0,50 (gastos $ 500), venta con gastos, editar y un movimiento de la 8.3. Capturas `docs/capturas/ronda8-4-*`, notas y PR. |

### Decisiones tomadas (para confirmar)
- **Cambiar de moneda con "Otro…" no convierte** lo escrito: cambia la unidad del precio y de los gastos juntos.
- **Una venta de un activo que cotiza en dólares** se carga en USD y se guarda en pesos con el MEP del diálogo (el evento `venta` es solo en pesos, como siempre).
- **Los gastos de una compra sugerida** arrancan en 0 (antes se sumaba el costo estimado): el total puede quedar un poco abajo del aporte, nunca arriba.
- **Un movimiento de la 8.3** se abre con su precio (total ÷ cantidad) y gastos en 0; al guardarlo el total no cambia. Un campo se reescribe con hasta 8 decimales, así que el precio puede diferir en menos de un centavo.
- **Commits**: las etapas 1 y 2 comparten archivos (`comun.js`, `movimientos.js`, `menu.js`, `styles.css`) y quedaron en un solo commit.

### Medidas
Diálogo de aporte en 390 × 844 con los datos de ejemplo (dos filas): antes, 509 px de alto con cuatro columnas ("Pagaste $" y "Pagaste USD"); ahora, 655 px (dos renglones por fila, con precio, gastos y total), sin desborde horizontal y en una pantalla; con una tercera fila ("Otro…") 812 px. La venta, 769 px. Capturas `ronda8-4-antes-*` y `ronda8-4-despues-*`.

## Ronda 8.3 · Registrar aportes fácil, y editar o borrar movimientos

Problemas que trajo el dueño, verificados en el código: en el diálogo de compras la columna "Precio" estaba en pesos o en dólares según la fila y los gastos siempre en pesos (se mezclaban monedas); solo se podían cargar las filas sugeridas; los campos se precargaban con `fmt.num` ("1.234,56") pero la cantidad con `String()` ("12.345"), y `aNumero` lee "12.345" como 12345, así que una cantidad con decimales se guardaba multiplicada por mil (probablemente lo que dejó mal su último aporte); y un aporte, retiro, compra, venta o cobro mal cargado no se podía editar ni borrar.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Números sin ambigüedad | Hecha | Coma decimal y punto de miles en toda la app. Los campos se precargan con `fmt` (`fmt.campo`) y se reescriben al salir (`entrada`); las cantidades se ven con todos sus decimales; `inputmode="decimal"` en montos y cantidades. |
| 2 · El diálogo de aporte, más simple | Hecha | Fecha, MEP tocable y "Aportaste" en $ y USD; una fila por compra con Activo, Cantidad, Pagaste $ y Pagaste USD (la otra moneda, en gris con el MEP); selector con tus posiciones y "Otro…"; "+ Agregar"; cantidad 0 saca la fila; total y aviso si pasa el aporte en más de 2%. Igual para compra desde caja y ventas ("Cobraste"). |
| 3 · Editar y borrar movimientos | Hecha | Evento `anular` { ref } que `aplicarEventos` saltea con lo que depende de él; lista de los últimos 10 movimientos en ⋯ → Movimientos con su detalle (Editar / Borrar con confirmación). |
| 4 · Pruebas y cierre | Hecha | `js/pruebas_ronda8.js` (etapa 12), capturas `docs/capturas/ronda8-3-*`, notas y PR. |

### Decisiones tomadas (para confirmar)
- **"Pagaste" es el total neto**: el precio por unidad es ese total ÷ cantidad y los gastos quedan en cero. Los costos y el patrimonio no cambian (el costo del lote es el mismo total); lo que se pierde es la separación entre precio y comisión de lo cargado desde ahora. Al editar un movimiento viejo que tenía gastos, se ve su total y se guarda así.
- **Quién manda en cada fila**: la columna de la moneda en que se compró; si escribís en la gris, pasa a mandar esa y la otra se recalcula con el MEP. La moneda de la fila (especie en dólares, activo en dólares o en pesos) la fija la sugerencia o la posición, no la columna.
- **Aviso del 2%**: se muestra en vivo y además no deja registrar (como antes), porque lo gastado por encima de lo aportado no tiene de dónde salir.
- **Borrar es anular**: no se pierde nada, y un `anular` también se puede anular (no hay un botón para eso todavía: "no más botones"). El paso hecho o la decisión anotada con el movimiento se anulan con él, así el paso del mes vuelve a quedar pendiente; al editar, el paso se vuelve a registrar atado al movimiento nuevo.
- **La lista** muestra los últimos 10 por fecha del movimiento (no por cuándo se cargó); incluye "aporte viejo" (`aporte_historico`) porque también es un flujo de plata.
- **"Vendí" abre la tabla de ventas** en lugar del formulario viejo; se sacó la frase "Antes de vender: la ida y vuelta no debería costar más que la regla C2" (el precio justo y el límite siguen arriba de la tabla).
- **Commits**: las etapas 2 y 3 comparten archivos (`comun.js`, `menu.js`, `styles.css`) y quedaron en un solo commit.

### Medidas
Diálogo de aporte en 390 × 844 con los datos de ejemplo: antes, un párrafo de explicación de monedas y gastos, tres campos arriba y tres columnas por fila (Cantidad, Precio, Gastos) con "Precio" y "Gastos" cortados ("10.558,", "789,74"); ahora, sin párrafo, fecha y MEP en una línea, "Aportaste" en $ y USD, y cuatro columnas con los montos completos, todo en una pantalla sin desplazarse. Capturas `ronda8-3-antes-*` y `ronda8-3-despues-*`.

## Ronda 8.2 · El reparto del aporte mide los pesos después de aportar

Con USD 400.000 en Aportar, todo iba al núcleo: `cascadaAporte` medía con el largo plazo de antes del aporte (el freno `abajo` y las condiciones de cada satélite, de R5 y de R4/R4B). Ahora todo se mide con la cartera de después. Con los aportes de siempre (unos USD 500) y el núcleo lejos de su objetivo, el resultado no cambia; las medianas de la proyección con los datos de ejemplo tampoco.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · La cascada mide después del aporte | Hecha | Sin el freno `abajo`: el núcleo toma `min(usd, objetivo × (LP + usd) − núcleo)`; cada satélite, R5 y R6B se miden sobre `LP + usd`. `estado` solo para los textos. La proyección usa la misma función. |
| 2 · Textos | Hecha | "Con este monto, el núcleo llega a su objetivo…", el satélite sin objetivo con el enlace a Informes → Trimestral → Satélites y el aviso "Es mucho de una vez" pasada la mitad del largo plazo. |
| 3 · Pruebas y cierre | Hecha | `js/pruebas_ronda8.js` (etapa 11), notas y PR. |

## Ronda 8.1 · Saltos falsos por feriados (rama `ronda-8-1`, 04/12/2026)

Con datos reales, el detector marcó dos saltos falsos que se compensaban: el 23/11 (feriado argentino, registro con los precios y el MEP del viernes) y el 24/11 (los precios en pesos se pusieron al día de golpe). Era un solo tramo, del 20/11 al 24/11. Además el texto decía "bajó USD 434" cuando ese número es la diferencia contra lo que explican los precios, no cuánto bajó el valor.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Días sin bolsa argentina | Hecha | Un registro de fin de semana o feriado argentino no es punta de un tramo; dos saltos seguidos de signo contrario que juntos no pasan el umbral no se avisan. |
| 2 · Textos que dicen lo que miden | Hecha | "Entre el 20/11 y el 24/11, tu cartera quedó USD 434 por debajo de lo que explican los precios", su hoja con la cuenta y una línea sobre la inflación de EE.UU. en la hoja de SPY. |
| 3 · Pruebas y cierre | Hecha | Pruebas en `js/pruebas_ronda8.js`, capturas `docs/capturas/ronda8-1-*`, notas y PR. |

Mes después de la ronda: 1,90 pantallas · 151 palabras · 23 números (la línea de revisar es un poco más larga; metas 2,5 · 250 · 30). Ningún resultado de Mes cambia.

## Ronda 8 · Rendimiento por período, Radar nuevo y arreglos chicos (rama `ronda-8`, 04/12/2026)

Mes pasa a medir todo en el período elegido y a sumar exacto (puente, por bloque con "reserva, caja y otros", SPY desde tu mismo valor inicial); Radar se parte en **Tu cartera** e **Ideas** con "Esta semana" arriba; más tres arreglos chicos.

> La rama de trabajo del entorno se llama `claude/tablero-ronda-8-int84x` (el entorno no deja empujar a otra); el PR sale de ahí.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Puente de Mes | Hecha | Tenías · Pusiste · Resultado · Tenés; períodos que arrancan en cero; la tasa de ahorro pasa a Aportar. |
| 2 · Por bloque | Hecha | `bloquesDelPeriodo`: núcleo, satélites, YPF y "reserva, caja y otros" suman el resultado; "Desde cada compra" pasa a Cartera. |
| 3 · SPY y revisar | Hecha | SPY y el núcleo parten de tu valor inicial con tus flujos; una sola línea "N cosas por revisar". |
| 4 · Esta semana | Hecha | `js/semana.js`: qué pasó, qué significa, qué hacer; resumen del sábado en una hoja. |
| 5 · Un hecho, una noticia | Hecha | Agrupación en 7 días, fechas relativas, "Ver N más", nuevas y filtro; sin subir el tope de 60 ni agregar llamadas de IA. |
| 6 · Tu cartera / Ideas | Hecha | Selector, tarjetas de ideas, Fuerte/Media/Débil, vocabulario; sin CEDEAR y ventas ajenas apagadas de fábrica. |
| 7 · Arreglos chicos | Hecha | Aporte sin YPF en "no recibe" y satélite caro una vez; saltos con pesos al MEP de cada día. |
| 8 · Pruebas y cierre | Hecha | `js/pruebas_ronda8.js` y `tools/pruebas_senales.py`, capturas antes y después (`docs/capturas/ronda8-*`), estas notas y el PR. |

### Medidas (390 × 844, ejemplo)

| Vista | Pantallas | Palabras | Números | Meta |
|---|---|---|---|---|
| Mes · Mes / Desde el inicio | 1,88 | 145 / 141 | 22 / 23 | 2,5 · 250 · 30 |
| Radar · Tu cartera | 1,94 ("Esta semana" termina en 575 px) | 235 | 19 | 2 por parte · Esta semana en la primera pantalla |
| Radar · Ideas | 1,45 | 161 | 8 | 2 |

### Ajustes posteriores (misma rama y PR)

1. Clasificación: `sentido` y `mismo_que` de las noticias de los últimos 7 días que no los tienen, una sola vez y dentro del tope de 60 (`relleno`); "Esta semana" no muestra "qué significa" sin lectura de la IA.
2. Mes: la línea de reglas dice el problema, no la regla.
3. Ideas: el motivo de que hoy no se pueda abrir una tesis va una vez arriba; "Antes de abrir una tesis nueva" pasa adentro de "Abrir una tesis"; las compras en grupo y las noticias pasan a las tarjetas (en el pie quedan las noticias de otras empresas, las seguidas sin comprar y "Cuánto cabe y cuándo").
4. La nota de Año deshabilitado se ve solo al tocar Año.
5. Directivos: una sola etiqueta de fuerza por fila.

### Decisiones tomadas (para confirmar)

- La IA nunca decide solo qué es "el mismo hecho": con IA manda lo que ella dice; sin IA, reglas fijas (misma empresa, hasta 7 días, mismo tipo y palabras en común).
- Detector de saltos: solo el fondo y la renta fija en pesos y la caja en pesos se valúan con el MEP de cada día; una ON cotizada en pesos no, porque atada al dólar no se mueve con él.
- La caja en pesos se toma con su saldo de hoy en todo el período (no hay historia de la caja): una limitación conocida.
- Los datos siguen llamando `fantasmas` a las "seguidas sin comprar": solo cambió lo que se ve.

## Ronda 7 · Que los números de Informes → Mes cierren (rama `ronda-7`, 02/12/2026)

Caso real: Mes decía "perdiste USD 438 (+0,2%)". Los dólares salen de la suma de lo ganado en cada tramo y el porcentaje, del rendimiento encadenado por tiempo: están bien calculados pero pueden tener distinto signo si se ganó con poca plata y se perdió con más, y la pantalla los ponía juntos como si fueran lo mismo. Además no había cómo cargar un retiro: sacar plata de la reserva o de Balanz contaba como pérdida. Esta ronda **sí agrega cálculos en `js/finanzas.js`**; todo lo que ya existía da lo mismo (se agregaron campos y funciones, no se tocó ninguna cuenta anterior). Un commit por etapa, un solo PR.

> La rama de trabajo del entorno se llama `claude/tablero-ronda-7-informes-mes-c9fvyg` (el entorno no deja empujar a otra); el PR sale de ahí.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Arriba, todo en dólares y con el mismo signo | Hecha | "En noviembre perdiste USD 438 (−4,8% de tu plata)": el porcentaje es la ganancia ÷ la plata promedio (Dietz modificado), siempre con el signo de los dólares (`plataPromedio` en `finanzas.js`). SPY en dólares ("ganabas USD 310 · USD 748 más que vos"). El encadenado pasa a la hoja de la comparación, con su oración. "De dónde vino" en dólares: el dólar de los CEDEAR se acumula tramo por tramo con la cuenta de `sumarCanje` y el precio es el resto: suman exacto. |
| 2 · Hojas que explican y un tercer nivel | Hecha | Oración "Ganaste 6% cuando tenías USD 1.773 y perdiste 3% cuando tenías USD 8.879: en porcentaje ganaste, en dólares perdiste" cuando los signos difieren. "Valía el X" y "Vale hoy" se tocan (núcleo, resto del largo plazo y reserva del registro diario; si es estimado, lo dice). "Ver tramo por tramo": una fila por registro (Mes) o por mes (Año y Desde el inicio); la última fila suma y coincide con la frase; lo estimado en gris. |
| 3 · Retiros y saltos | Hecha | "Saqué plata" (fecha, monto, de dónde): un flujo negativo que cuenta igual que un aporte en la historia, la ganancia, el porcentaje, el XIRR y SPY (que vende lo mismo ese día). Detector de saltos entre registros (`saltosDeHistoria`): una línea por salto en Mes, como mucho dos, con "Cargar retiro" (o "Cargar aporte" si subió) y "Fue otra cosa". |
| 4 · Pruebas y cierre | Hecha | `js/pruebas_ronda7.js` (19 pruebas), capturas y medidas en `docs/capturas/ronda7-*`, estas notas y el PR. |

### Medidas (390 × 844, cartera de `js/ejemplo.js`, `tools/capturas_ronda7.mjs`)

Alto en pantallas (844 px = 1), palabras y números visibles de Informes → Mes sin contar las hojas (los JSON están en `docs/capturas/ronda7-*-medidas.json`).

| Caso | Pantallas | Palabras | Números |
|---|---|---|---|
| Antes de la ronda (ronda 6), Mes · Año | 2,00 · 1,98 | 186 · 182 | 26 · 27 |
| Después, ejemplo, Mes · Año y Desde el inicio | 2,06 · 2,04 | 210 · 206 | 26 · 27 |
| Después, caso real (6% con poca plata, −3% con más), Mes · Año | 1,93 · 1,91 | 180 · 176 | 23 · 24 |
| Después, con dos avisos de salto, Mes · Año | 2,15 · 2,13 | 231 · 227 | 28 · 29 |
| Meta | ≤ 3 | ≤ 300 | ≤ 30 |

Para entrar en 30 números con los dos avisos, la línea de costos pasó de "Costos de 12 meses: USD 33,59 (0,58%; alerta en 1%)" a "Costos del último año: USD 33,59 (0,58%)": los 12 meses y la alerta de la regla C3 siguen en su hoja.

### Decisiones tomadas (para confirmar)

- **La frase**: el porcentaje es ganancia ÷ plata promedio del período. La plata promedio es lo que valía al arrancar más cada entrada ponderada por los días que estuvo (las entradas son las que el encadenado descuenta, con su fecha: un aporte cargado tarde cuenta el día en que apareció en los registros). En "Desde el inicio" lo que valía al arrancar es el primer punto (el primer aporte es el valor de partida). Si la plata promedio no es positiva (retiros enormes), la frase sale sin porcentaje.
- **Trimestral** sigue con el rendimiento encadenado (su checklist compara la cartera con SPY por tiempo) y su "De dónde vino" ahora va en dólares, como el de Mes. Para confirmar si el checklist también pasa a dólares.
- **SPY en dólares**: "ganabas / perdías USD X" y "USD Y más / menos que vos" (si SPY ganó menos que vos). Es la ganancia de `resumenPeriodo` de SPY con tus mismos flujos: lo que valdría − lo que valía − la plata que entró. El núcleo ideal queda en la hoja.
- **Dólar de los CEDEAR en dólares**: en cada tramo, valor de partida × parte expuesta al canje × lo que se movió el canje (la misma `w` y las mismas fechas que `sumarCanje`); el precio de tus papeles es el resto, así suman exacto. La barra se dibuja con los dólares; una parte que redondea a USD 0 no se dibuja. El porcentaje por tiempo (precio + dólar = rendimiento) queda como segunda cuenta de esa hoja.
- **La oración de los signos** usa los tramos por mes (Año y Desde el inicio) y, si por mes un tramo compensa al otro, los registros de cada día; elige el tramo de cada signo que más pesa en dólares. "Cuando tenías USD X" es la plata promedio de ese tramo.
- **Valía / Vale hoy**: el registro diario guarda `n` (núcleo), `lp` (largo plazo: todo menos la reserva) y `t` (total), así que la hoja muestra núcleo, resto del largo plazo —que incluye la caja, que el registro no separa— y reserva de emergencia, y el MEP de ese día. No hay "reserva y caja" por separado.
- **Tramo por tramo**: "Valía" es lo que valía al arrancar cada tramo; "% del tramo" es la ganancia ÷ plata promedio del tramo; la última fila es la frase. El salto entre lo estimado y el primer registro no cuenta (se dice en la nota). El PDF imprime la tabla a la vista.
- **Retiro**: no es una pérdida ni el aporte del mes ni el último aporte; figura en la tabla de aportes del contador (resta en el total). **De dónde**: caja e inversiones (ya vendidas) descuentan de la caja (primero los dólares, el resto en pesos al MEP); la reserva descuenta de sus fondos al precio del último resumen. **Solo si se marca "Restarla ahora de mis saldos"**; si los saldos ya bajaron (el aviso de salto lo abre sin marcar), el retiro solo explica la baja. Si la reserva no alcanza, el resto sale de la caja.
- **SPY con un retiro** vende ese día las unidades equivalentes; no hay tope: si el retiro supera lo que SPY simulado tiene, su valor queda negativo (no pasa con retiros razonables).
- **Detector**: valúa los lotes que había en el registro anterior con el histórico escalado a lo que valen hoy (el mismo de la historia estimada, con el canje) en las dos fechas; suma lo que entró o salió (aportes y retiros cargados) y lo cobrado (dividendos y cupones). Salto: más de USD 100 y más del 2% del valor anterior. No modela lo que se vendió entre los dos registros ni la caja en pesos, así que puede haber falsos avisos: "Fue otra cosa" (evento `salto_descartado`, por la fecha de llegada) los apaga. Se muestran los del período que se mira, los de más plata primero, como mucho dos.
- **Mundos de prueba**: `casoReal` (poca plata que sube 6%, un aporte, mucha plata que baja 3%) y `casoSalto` (registros que siguen los precios salvo una baja de USD 480 y una suba de USD 350) están en `js/pruebas_ronda7.js` y los usan las pruebas y `tools/sitio_ejemplo.mjs` (`CASO_REAL=1`, `CASO_SALTO=1`); `js/ejemplo.js` no cambió. Como los registros del caso real son inventados y no siguen los precios del ejemplo, ese mundo da por revisados ("Fue otra cosa") los saltos que el detector vería.
- **La hoja del anexo del PDF** ya no trae números que se tocan (no sirven en papel) y sí la tabla tramo por tramo.

### Para probar con los datos reales (después de mergear)

1. Informes → Mes: leer la frase y comprobar que "perdiste" o "ganaste" y el signo del porcentaje coinciden; tocar el porcentaje y mirar la plata promedio contra lo que recordás.
2. En un mes donde el encadenado daba otro signo que los dólares (el de USD 438): abrir la hoja del resultado y leer la oración con los dos tramos.
3. Tocar "Vale hoy" y "Valía el …": el núcleo, el resto y la reserva tienen que sumar lo mismo que el broker (la caja está en el resto).
4. "Ver tramo por tramo" en los tres períodos: la última fila tiene que dar lo de la frase.
5. Comparar "Con la misma plata en SPY" con la hoja de la comparación.
6. Cargar un retiro de prueba (⋯ → Registrar un movimiento → Saqué plata) con "Restarla…" marcado y comprobar que baja la caja o la reserva y que Mes no lo cuenta como pérdida; borrarlo después con un respaldo o con un aporte inverso.
7. Si aparece un aviso de salto, mirar que sea un retiro, un aporte, una venta o un movimiento que realmente no cargaste; con ventas grandes entre dos registros puede ser un falso aviso.
8. `tests.html` con la clave (o `node tools/pruebas_node.mjs`).

---

## Ronda 6 · Informes → Mes, claro y corto (rama `ronda-6`, 02/12/2026)

Informes → Mes eran dos informes pegados (mensual y rendimiento): con la cartera de ejemplo en 390 × 844, 6,4 pantallas, 816 palabras y 139 números. Esta ronda **no cambia ningún cálculo de `js/finanzas.js`**: cambia qué se muestra, cómo se llama y dónde se explica. `js/finanzas.js` quedó **idéntico a `main`** (cero líneas de diferencia). Lo que las hojas necesitan (lo que entró en el período, el salto entre lo estimado y lo registrado y la lista de aportes) se saca en `js/informe_mes.js` de lo que ya devuelven `historiaCartera` y `resumenPeriodo`: la ganancia menos lo que valía y lo que vale, y el aviso de la historia (`cierre`). Un commit por etapa, un solo PR.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Número que se explica | Hecha | `explicable(valor, hoja)` (`js/ui/comun.js`): el número se subraya con puntos y abre, desde abajo, la cuenta renglón por renglón y una nota de una o dos oraciones. Botón con `aria-label` ("USD 144, ver cómo se calcula"). Línea de ayuda la primera vez, con cruz, recordada en `localStorage` (con `try/catch`). `js/cuenta.js` (puro) resuelve y escribe cada cuenta. |
| 2 · Un solo informe con selector | Hecha | Selector Mes / Año / Desde el inicio; frase con el resultado ("En noviembre perdiste USD 144 (−1,7%)", sin signo menos en el monto); una comparación con SPY (el núcleo ideal, en la hoja); patrimonio, aportes y tasa de ahorro (solo en Mes); "por año" y "descontando inflación" en la hoja del resultado; el aviso de la historia en una línea con "Ver". |
| 3 · De dónde vino el resultado | Hecha | Barra partida en dos, "Precio de tus papeles" y "Dólar de los CEDEAR", con la explicación del canje una sola vez en su hoja. Los mismos nombres en Mes, Trimestral y el desglose por bloque. |
| 4 · Gráfico y bloques | Hecha | Un gráfico con conmutador USD / % (tu cartera contra SPY; el núcleo ideal, apagado y prendible desde la leyenda). Una fila por bloque con "Ganaste o perdiste", la tasa anual y la marca contra SPY; la hoja trae costó, vale, antigüedad, tasas contra núcleo y SPY, y precio y dólar. |
| 5 · Sacar lo repetido | Hecha | Sin "Qué sigue" ni tabla de reglas (una línea que abre Trimestral); costos en una línea con su hoja; "Qué se hizo" solo si hay algo; las reglas de Trimestral ya no se cortan; el PDF trae la vista corta y un anexo con todas las cuentas. |
| 6 · Pruebas y cierre | Hecha | `js/pruebas_ronda6.js` (17 pruebas), comprobaciones en el navegador (`tools/capturas_ronda6.mjs`), capturas en `docs/capturas/ronda6-*`, estas notas y el PR. |

### Medidas (390 × 844, cartera de `js/ejemplo.js`, `tools/capturas_ronda6.mjs`)

Alto en pantallas (844 px = 1), palabras y números visibles de Informes → Mes, sin contar las hojas (un "número" es cada cifra suelta del texto visible; "R6B" cuenta). Los JSON de cada etapa están en `docs/capturas/ronda6-etapa*-medidas.json`.

| Después de… | Pantallas | Palabras | Números |
|---|---|---|---|
| Antes de la ronda (mensual + rendimiento) | 6,44 | 816 | 139 |
| Etapa 1 (número que se explica) | 6,51 | 826 | 139 |
| Etapa 2 (un informe, un selector) | 4,08 | 392 | 103 |
| Etapa 3 (barra de dónde vino) | 3,82 | 328 | 93 |
| Etapa 4 (un gráfico, una fila por bloque) | 3,29 | 287 | 48 |
| **Etapa 5 (final), Mes** | **2,00** | **186** | **26** |
| Etapa 5, Año y Desde el inicio | 1,98 | 182 | 27 |
| Meta | ≤ 3 | ≤ 300 | ≤ 30 |

Con los datos de ejemplo no hay nada registrado en "Qué se hizo" ni la tasa de ahorro del mes cargada: si los hay, Mes suma una línea y un dato.

### Decisiones tomadas (para confirmar)

- **La cuenta del resultado**: vale hoy − valía al arrancar − plata que entró = ganó o perdió. "Plata que entró" es lo que la historia descuenta de la ganancia (se obtiene como vale hoy − valía − ganancia − salto de la historia); no siempre es igual al dato "Aportes" de arriba (que sigue siendo el de la vista vieja): la historia también cuenta como entrada una compra sin aporte cargado y mueve un aporte cargado con fecha anterior al día en que apareció. Con el ejemplo, en "Año" son USD 1.951 contra USD 1.900.
- **"Ajuste de tu historia"** es un renglón de la cuenta cuando el período cruza el día del primer registro diario: ese salto entre lo estimado y lo registrado nunca contó como ganancia (por eso el aviso de arriba). Sin ese renglón la cuenta no cerraba. El monto va siempre en positivo y el operador lleva el signo: "− Ajuste de tu historia USD X" si el salto resta, "+ Ajuste de tu historia USD X" si suma (restar un salto negativo es sumar), así que nunca hay un doble negativo.
- **Si el último punto de la historia no es de hoy**, la cuenta dice "Vale el 27/11" en lugar de "Vale hoy".
- **"En noviembre" o "Desde el …"**: si los datos empiezan adentro del período (no hay un punto anterior a su inicio), la frase dice desde cuándo se mide en lugar de nombrar el mes o el año.
- **El porcentaje de arriba se explica con "precio + dólar = rendimiento"** (el rendimiento por tiempo no se puede reconstruir con una resta de dólares); sin datos del canje, la hoja trae solo el rendimiento.
- **Los dos nombres**: "Precio de tus papeles" (antes "Activos") y "Dólar de los CEDEAR" (antes "Efecto canje"). Proyección no menciona el canje, así que no hubo qué renombrar. Se **dejaron** los textos de las alertas del teléfono y de los avisos de precio ("el dólar implícito contra el MEP"): son el dólar implícito de cada papel en el día, no el CCL, y sus pruebas en Python y en JS los fijan. Para confirmar si se quieren unificar también.
- **Barra de dónde vino**: el ancho de cada parte es cuánto pesó (en valor absoluto) y el color dice si sumó o restó; las partes están en porcentaje, como las columnas que reemplazan.
- **Por bloque** muestra los cuatro bloques de largo plazo y, si existe, renta fija en pesos; "le ganó a SPY" compara la tasa anual del bloque con la de SPY puesto en las mismas fechas; con menos de tres meses de antigüedad no hay tasa ni marca.
- **Reglas**: cuenta las que están "Activas" o "Incumplida" (no las informativas), las incumplidas primero; nombra las dos primeras (por el ticker si su valor empieza con uno, si no por su política) y "y N más".
- **"Qué se hizo"** sigue al período (las decisiones registradas desde el inicio del período), con las cinco más nuevas.
- **Anexo del PDF**: un bloque que solo se ve al imprimir, con todas las hojas del Mes (resultado, comparación, patrimonio, aportes, ahorro, barra, cada bloque y costos). Los PDF no se versionan (`.gitignore`); la captura `ronda6-despues-impresion.png` muestra la vista de impresión.
- **Reglas de Trimestral**: tabla de cuatro columnas → una lista, un renglón por regla.
- **Capturas**: el entorno de trabajo no llega al CDN de Chart.js; `tools/sitio_ejemplo.mjs` puede servir la biblioteca desde el disco (`CHART_JS`) solo para dibujar los gráficos en las capturas. La app no cambia.

### Para probar con los datos reales (después de mergear)

1. Informes → Mes: leer la frase y tocar cada número subrayado; comparar la cuenta de "Tu resultado" con lo que ves en el broker (vale hoy, valía al arrancar).
2. En un mes con pérdida: que diga "perdiste", en rojo, sin menos en el monto.
3. Cambiar a Año y a Desde el inicio: patrimonio y aportes deben coincidir con lo que mostraba la vista vieja para ese período.
4. Si aparece "Falta cargar plata en tu historia" o "Hay plata de más": "Ver" muestra el mismo detalle de antes; y la hoja del resultado trae ese renglón.
5. Tocar una fila de "Por bloque" y revisar costó, vale y antigüedad contra Cartera.
6. Imprimir o guardar como PDF: la vista corta y, al final, el anexo.
7. Informes → Trimestral: la lista de reglas completa, sin cortes.
8. `tests.html` con la clave (o `node tools/pruebas_node.mjs`).

---

## Ronda 5 · Qué pasa con los aportes cuando el núcleo llega a su objetivo (rama `ronda-5`, 30/11/2026)

Hasta ahora el aporte iba siempre 100% al núcleo, aunque ya estuviera en su objetivo o arriba del rango; los satélites solo crecían con tesis nuevas y se diluían sin aviso. Esta ronda **no cambia nada mientras el núcleo esté abajo de su objetivo** (las pruebas del aporte pasan sin tocarlas). Un commit por etapa, un solo PR.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Una sola función para repartir el aporte | Hecha | `repartirAporteTotal` / `cascadaAporte` (`js/motor.js`): núcleo hasta su objetivo, satélites habilitados, el resto al núcleo. La usan Hoy, Aportar, ¿Cuánto invierto? y Cartera. Interruptor y mínimo en ⋯ → Configuración. |
| 2 · Techo del núcleo | Hecha | R3 arriba del máximo del rango es información (no alerta), con el texto según haya o no satélites habilitados. |
| 3 · Objetivo de cada satélite desde la app | Hecha | Informes → Trimestral: objetivo y "Recibe aportes" por fila, evento cifrado `objetivo_activo`; la suma no puede pasar el objetivo de R5. |
| 4 · La proyección usa el mismo reparto | Hecha | `js/simulacion.js` aplica la cascada cada mes y en cada camino (sin unidades enteras ni precios del día); hito nuevo "núcleo en su objetivo". |
| 5 · Pruebas y cierre | Hecha | `js/pruebas_ronda5.js` (los casos del pedido, con mundos de ejemplo), capturas en `docs/capturas/ronda5-*.png`, estas notas y el PR. |

### Decisiones tomadas (para confirmar)

- **"Abajo de su objetivo" se mide antes del aporte**: con el núcleo en 74,9% todo el aporte va al núcleo, aunque lo pase del 75%; recién con el núcleo en 75% o más se reparte. Como las unidades enteras dejan al núcleo cerca del objetivo, algunos meses van todo al núcleo y otros se reparte. Es lo que dice "mientras el núcleo esté abajo, el aporte no cambia en nada" (y la R3 de siempre: entre el mínimo y el objetivo, los aportes siguen al núcleo).
- **Lo que el núcleo necesita** se calcula con el largo plazo *después* del aporte: `objetivo × (LP + aporte) − núcleo`.
- **R4/R4B se mira por satélite**: un satélite en alerta (más de la alerta de su regla) no recibe; los demás de su regla, sí. Tampoco se le compra más allá de esa alerta.
- **R1 violada y R2 violada**: sus textos dicen que los satélites quedan suspendidos, pero no están en la lista de condiciones del pedido y **no se aplican**. Para confirmar si se suman.
- **Solo CEDEAR y acciones locales ya en cartera** pueden recibir (no ONs ni fondos; un satélite que todavía no tenés es una tesis nueva y va por R7).
- **Cupones y dividendos** (reinversión de caja) siguen yendo al núcleo, como dice R6; en la proyección, igual.
- **Mínimo por satélite** USD 100 (editable). Si a un satélite le toca menos del mínimo o no le alcanza para una unidad, esa parte pasa al siguiente satélite o al núcleo; el sobrante de redondear unidades de un satélite queda en caja.
- **La banda** de un satélite no se mueve cuando se cambia su objetivo.
- **Proyección**: Hoy sigue en 1,48 pantallas con el ejemplo; Informes → Proyección pasó de 3,12 a 3,41 (una fila de hitos y una línea sobre lo que va a los satélites). Con el ejemplo ajustado (núcleo en su objetivo) Hoy mide 1,51.

### Para probar con los datos reales (después de mergear)

1. ⋯ → Configuración: ver "Aportes a los satélites" (prendido) y el mínimo.
2. Informes → Trimestral → "Satélites: banda y objetivo": cargar el objetivo de cada satélite y ver que la suma no pase el de R5.
3. Con el núcleo todavía abajo del 75%: el paso "Aportá" de Hoy tiene que seguir mandando todo al núcleo.
4. Cuando el núcleo llegue a su objetivo: comparar el reparto del paso de Hoy con Aportar; revisar que los satélites sin objetivo, en alerta, de YPF o con `riesgo_ar` con R6B en alerta aparezcan en el detalle como "no recibe".
5. Informes → Proyección: mirar la fecha del hito "núcleo en su objetivo".
6. `tests.html` con la clave (o `node tools/pruebas_node.mjs`).

---

## Ronda 4 · Simplificar el uso diario y corregir el resumen (rama `ronda-4`, 29/11/2026)

El uso diario se había cargado: con la cartera de ejemplo en un celular de 390 × 844, Hoy ocupaba 5 pantallas y Radar casi 5. Esta ronda **no cambia ningún cálculo, umbral ni regla**: cambia qué se muestra y dónde. Nada se borró de los datos; lo que salió de Hoy sigue en otra vista. Un commit por etapa, un solo PR.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Resumen y noticias | Hecha | Señal explícita solo si la empresa seguida es la recomendada; el mismo hecho, una sola noticia con todas sus fuentes; menos noticias entrando; `ia_uso.json` anota cuántas entraron y cuántas se descartaron. |
| 2 · Hoy en una pantalla y media | Hecha | Paso de compra en una línea con "Detalle"; "Para saber" en tres líneas; resumen del sábado en una línea; semáforo y clima solo cuando cambian; indicadores en una fila. |
| 3 · Radar más corto | Hecha | Una fila por empresa en directivos; "Ver más señales"; noticias de a 2; watchlist, tesis y predicciones plegadas. |
| 4 · Informes, menú y carga | Hecha | Informes en 5 pestañas; predicciones y fantasmas en Radar; menú en dos grupos; cuatro archivos grandes se piden al abrir la vista que los usa. |
| 5 · Cierre | Hecha | Capturas antes y después en `docs/capturas/`, estas notas y el PR. |

### Medidas (390 × 844, cartera de `js/ejemplo.js`, `tools/capturas.mjs`)

Alto de cada vista en pantallas (844 px = 1). Hoy y Radar están medidos de tres maneras porque el resumen del sábado (que en el ejemplo no existe) y las noticias reales cambian el alto. Las capturas y el JSON de cada corrida están en `docs/capturas/`.

| Vista | Antes | Después | Meta |
|---|---|---|---|
| Hoy · ejemplo, sin resumen (≈ la medida de partida: 5 pantallas, ~740 palabras) | 5,08 · 783 palabras | **1,48** · 154 palabras | ≤ 1,5 |
| Hoy · con el resumen del sábado sin leer | 6,53 · 1.057 palabras | **1,43** · 142 palabras | ≤ 1,5 |
| Radar · ejemplo, sin resumen | 3,40 | **1,99** | ≤ 2,5 |
| Radar · con las noticias y los formularios 4 reales | 4,32 | **2,17** | ≤ 2,5 |
| Radar · con el resumen abierto (`#radar/resumen`) | — | 3,20 | a pedido |
| Menú ⋯ (alto del diálogo) | 809 px | 782 px, con los dos grupos entra entero | — |
| Datos que baja la app al abrir, copia real | ≈ 873 KB | ≈ 265 KB (−608 KB: noticias 381, directivos 88, argentina 86, clima 68; 70% menos) | — |

Informes (ejemplo): Mes (mensual + rendimiento) 6,44; Proyección 3,12; Trimestral 9,74 (igual que antes); Calendario 2,06; Contador 2,85. Cartera 2,43 y Aportar 2,11 no cambian.

### Decisiones tomadas (para confirmar)

- **Cuándo se muestran el semáforo y el clima**: el día que cambian de color y el siguiente (por si ese día no se abrió); si siguen en rojo (o "tenso" el clima), los lunes. Se lee de `data/semaforo.json`, el registro diario que ya escribe el Action: así Hoy no necesita `argentina.json` ni `clima.json`. Si el registro no existe, no se muestra nada.
- **Hoy sin proyecciones**: los indicadores ya no dicen "llega al 70% en tal fecha" (eso exigía correr la simulación en cada apertura y bajar `argentina.json`); cada indicador lleva a Informes → Proyección, que tiene lo mismo.
- **"Para saber" es una lista corta con desborde**: el orden es resumen, regla incumplida, avisos, semáforo, clima, aporte extra, calendario y aviso de la IA. Con más de tres, la tercera es "Y N cosas más" y abre `#hoy/saber`, donde está todo, los avisos como tarjetas con su "Visto" y las reglas que mandan hoy.
- **Regla incumplida**: una línea con enlace a Informes → Trimestral (la tabla de todas las reglas ya estaba ahí).
- **El resumen en Radar** está plegado y se abre solo si se llega desde la línea de Hoy; marcarlo leído lo saca de los dos lugares.
- **Señales de directivos como carteras fantasma**: se anotan cuando se abre Radar (ahí se baja `directivos.json`), no al abrir la app. La fecha de la señal es la de ese día, así que si pasan varios días sin abrir Radar la medición empieza más tarde.
- **Mes = mensual + rendimiento**: los dos informes, uno debajo del otro.
- **Noticias**: se agrupan por empresa + día + parecido de titulares (mismo idioma) o nombres propios y cifras en común (español e inglés; con la línea de la IA, que siempre está en castellano, se exige más). Es una heurística: puede juntar dos hechos distintos del mismo día (se ven todos los enlaces) o dejar separados dos que eran uno.
- **Tope por empresa y día de Google News**: 3. Las que las reglas o la IA ven relevantes (materialidad 2 o más) no cuentan para el tope.
- **Tickers de 1 o 2 letras**: se busca por el nombre de la empresa y el titular tiene que nombrarla como palabra entera; sin nombre conocido (ni en la configuración ni en la SEC) no se busca. En castellano se agrega "acciones" a la búsqueda (para no traer "visa" de viaje).
- **Cola sin clasificar**: con las noticias del 28/11 (175 sin clasificar de 522) el descarte previo la baja a 102; con tres corridas por día hábil de hasta 60 se vacía en un día. Falta verlo en vivo: depende de cuántas noticias lleguen por corrida.

### Para probar con los datos reales (después de mergear)

1. Abrir el tablero con permiso: debe mostrarse Hoy en una pantalla y media y, en la red, no pedirse `noticias.json`, `directivos.json`, `clima.json` ni `argentina.json` hasta abrir Radar, Cartera o Informes.
2. Correr "Datos de mercado" a mano y mirar en `data/ia_uso.json` los campos nuevos (`entraron`, `descartadas`, `sin_clasificar`) y que `sin_clasificar` baje a cero en una o dos corridas de un día hábil.
3. Revisar en `data/noticias.json` que las dos de JPM sobre Deere y Camden queden con `recomendacion: "ninguna"` y que no aparezcan en el resumen del sábado.
4. Revisar a ojo 10 noticias juntas (`fuentes`) y ver que cuenten el mismo hecho.
5. El lunes siguiente a un día en rojo, ver la línea del semáforo en Hoy.
6. Que "Actualizar ahora" siga trayendo los precios y refresque lo ya abierto.
7. `tests.html` con la clave (o `node tools/pruebas_node.mjs`): la batería completa no se pudo correr acá.

### Pendiente

- Que el Action marque en el resumen cuántas recomendaciones descartó por ser del emisor (hoy solo queda en `ia_uso.json` como `recomendaciones_del_emisor`).
- Ajustar el agrupado de noticias si junta de más o de menos con datos reales.

---

## Sin Allaria (rama `sin-allaria`, 27/11/2026)

Pedido del dueño: sacar Allaria por completo. Se quitaron la cartera modelo de Radar, el informe de contraste, la carga e importación de rotaciones, la marca en las posiciones y el origen de carteras fantasma, con sus pruebas. Las secciones de abajo que la mencionan quedan como historia: nada de eso sigue en la app.

- **Datos viejos**: se abren igual. La cartera modelo, las rotaciones y sus fantasmas se ignoran al leer y se descartan la próxima vez que la app guarde (sincronizar o bajar un respaldo). Las versiones cifradas anteriores siguen en el historial de git.
- **Se conserva** el registro de decisiones, aunque alguna anotación vieja la nombre: es tu historial.
- En el código solo queda lo necesario para reconocer esos datos y descartarlos (`js/estado.js`) y su prueba.

**Para probar con los datos reales**: abrir el tablero con permiso, hacer cualquier cambio (o "Sincronizar ahora") y comprobar que Radar, Informes y Fantasmas ya no muestren nada de eso.

---

## Ronda 3 · Calendario, noticias y señales que se miden solas (rama `ronda-3`, 27/11/2026)

Mergeada el 27/11/2026 (PR 19, con ajustes en el PR 20). Antes del merge se probó con datos inventados (`js/ejemplo.js`), respuestas grabadas y, en el navegador, con una cartera inventada. Después corrió en GitHub con la lista real: SEC, calendario, noticias, formularios 4 y Gemini funcionaron. Falta ver el resumen del sábado en vivo.

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Qué seguir | Hecha | `data/seguimiento.json` al sincronizar (sin cantidades ni montos); mapa ticker → CIK; sus subyacentes entran al histórico. |
| 2 · Calendario | Hecha | Balances, ex dividendo y movimiento de las opciones; eventos fijos con fuente; 14 días en Hoy y 90 en Informes. |
| 3 · Noticias | Hecha | SEC EDGAR y Google News, sin duplicados, 30 días. BYMA/CNV sin acceso público estable: 6-K. |
| 4 · Clasificación con IA | Hecha | Haiku, Gemini en cadena o reglas; JSON validado; topes, uso anotado y aviso si no hubo IA. |
| 5 · Directivos 2.0 | Hecha | Formularios 4 con puntaje de 0 a 100; accionables aparte; fantasmas "radar" automáticas. |
| 6 · Resumen del sábado | Hecha | Workflow nuevo, Haiku con control de números o plantillas, ntfy y "Desde la última vez". |
| 7 · Pendientes de la ronda 2 | Hecha | Cupones en la simulación, NFCI, umbrales por percentiles, referencias y ratios desde la app (el historial de Allaria se sacó después). |
| 8 · Cierre | Hecha | Estas notas y el PR. |

### Decisiones tomadas (para confirmar)

- **Noticias**: los ETF de referencia y de comparación no se buscan en Google News (puro ruido). Los formularios 4 no pasan por la IA. Hasta 40 por empresa.
- **Proveedor**: Gemini (pedido del dueño, 27/11/2026). También redacta el resumen, con los mismos controles; Claude queda de reserva si hay clave. Usa la forma documentada para pedir JSON (`responseFormat`) y, si un modelo la rechaza, la anterior.
- **IA**: "falla" es cada intento, así que un modelo que agota sus reintentos queda descartado en esa corrida. Una noticia clasificada por reglas se vuelve a intentar con IA (hasta 3 corridas si el modelo la devuelve mal); lo que clasificó un modelo no se repite.
- **"Sin IA"**: se avisa si se quiso usar un modelo y ninguno respondió o no hay clave; con `ninguno` no se avisa.
- **Puntaje de directivos**: calculado solo en el Action, con los pesos del archivo (no se editan desde la app); desde la app se cambia el umbral. Lo que falta suma cero. "Rutinaria" mira las presentaciones del directivo en los tres años.
- **Señales fantasma**: una por empresa cada 90 días, con la fecha en que la app la ve.
- **Calendario**: la revisión de MSCI figura como "junio 2027, día a confirmar" (no está publicado).
- **Resumen**: semáforo y puntaje con los umbrales del archivo público. La alerta de "tope duro" no se guarda en `alertas_semana.json` porque revela cuánto pesa una posición.
- **Umbrales por percentiles**: 75 y 90 por defecto; es una propuesta, no cambia nada sola.
- **Workflows**: noticias y señales van en un trabajo aparte para no demorar "Actualizar ahora".

### Para probar con los datos reales (después de mergear)

1. Cargar los secretos `SEC_CONTACTO` (hecho el 27/11) y `GEMINI_API_KEY`. Revisar `ALERTAS_CONFIG`: al 27/11/2026 no estaba cargado, así que no corren las alertas de precio.
2. Abrir el tablero en el dispositivo con permiso: tiene que aparecer el commit "datos: qué seguir". Revisar que `data/seguimiento.json` tenga tus tickers con el subyacente correcto y nada más.
3. Correr "Datos de mercado" a mano y mirar los dos trabajos. En ⋯ → Fuentes y fechas, que SEC, noticias, calendario y formularios 4 no digan "sin actualizar". Es la primera vez que se pide `company_tickers.json`, un 6-K y un formulario 4 reales.
4. Con la clave de Gemini: ver en `data/ia_uso.json` qué modelo respondió ("ok") y sus errores (primera prueba real de la API). Leer 20 noticias en Radar y ver si la materialidad tiene sentido.
5. Calendario: comparar dos fechas de balance y un movimiento de opciones con el broker.
6. Radar de directivos: abrir dos formularios y comparar monto, cargo y puntaje; ver que las señales aparezcan como fantasmas "radar".
7. "Resumen del sábado" → *Run workflow*: que llegue el aviso, que los números coincidan con el tablero y que "Marcar como leído" lo saque de Hoy en todos los dispositivos.
8. En cron-job.org, sumar la tarea del sábado (guía en ⋯ → Fuentes y fechas).
9. ⋯ → Supuestos → proponer umbrales con la historia real y decidir si se adoptan.
10. Proyección: ver que la ON desaparezca en su vencimiento y que el rango de YPF cambie.
11. `tests.html` con la clave (o `node tools/pruebas_node.mjs`).

### Pendiente

- Calibrar los pesos del radar de directivos cuando haya señales fantasma con historia.
- Serie propia para la ON e historia diaria de cuotapartes hacia atrás.
- Parte del ahorro que va a la reserva dentro de la simulación.
- Actualizar solos los retornos esperados y la prima.
- Hechos relevantes de BYMA/CNV, si aparece un acceso público estable.
- Eventos fijos: INDEC del 2.º semestre de 2027, día de MSCI y fechas de 2028.
- Marzo de 2027: horario de BYMA y excepciones de su calendario 2027.

---

## Ronda 2 · Mirar adelante con rangos (rama `ronda-2`, 26/11/2026)

Nada de esto está en `main` hasta que se apruebe el PR. Probado con datos inventados (`js/ejemplo.js`), respuestas grabadas y, en el navegador, con los archivos públicos reales; **no con la cartera real** (no hay clave en el entorno de trabajo).

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Arreglos de la ronda 1 | Hecha | Feriados argentinos en la ventana; hora de los precios y sugerencia de actualizar; precio justo en ventas; editar y borrar predicciones y fantasmas; aviso de cambios de ratio de BYMA. |
| 2 · Datos nuevos | Hecha | Riesgo país, tasa de plazo fijo, cuotapartes históricas, cuatro series de FRED, cierres mensuales desde 2005, elección en Kalshi y Polymarket. |
| 3 · Proyecciones con rangos | Hecha | Simulación de 2.000 caminos; rangos en Hoy y Radar; Informes → Proyección; supuestos editables; objetivos con fecha. |
| 4 · Semáforo y reserva en pesos | Hecha | Semáforo de cuatro indicadores, elección 2027, reserva en pesos mes a mes, interés de los fondos en pesos en el riesgo. |
| 5 · Clima de mercado | Hecha | Cuatro lecturas con historia; aviso opcional de aporte extra. |
| 6 · Cierre | Hecha | Estas notas y el PR. |

De paso se corrigió un error anterior: un campo precargado como "1.200" se leía como 1,2 (Configuración y Aportar con montos de mil o más).

### Decisiones tomadas (para confirmar)

- **Polymarket prendido (decisión del dueño, 26/11/2026).** La justicia porteña ordenó bloquearlo en el país (marzo de 2026) y desde esta computadora no responde; no se esquivó el bloqueo acá: lo lee el Action desde GitHub. No hay respuesta real grabada: la prueba usa el formato de la API con valores inventados, así que la primera corrida en `main` es la que lo confirma.
- **Feriados**: los "puente" y los días no laborables tienen rueda sin liquidación (calendario de BYMA); el 31/12/2026 no tiene rueda aunque no sea feriado.
- **Riesgo país desde 2020; cuotapartes un valor por mes hacia atrás** (a la fuente le faltan días) y diario desde ahora.
- **Simulación**: retornos de Vanguard como compuestos. Las acciones van ancladas a SPY (pedido del dueño antes del merge): promedio = SPY compuesto + vol_SPY²/2 + (beta − 1) × prima, y compuesto = promedio − vol²/2. Ya no se usa la tasa libre más beta × prima, que dejaba a una acción de beta 1 por encima de SPY. Sin cupones, sin amortización de la ON y sin desviar ahorro a la reserva, como la proyección anterior.
- **Chance en 12 y 24 meses** = haberlo logrado al menos una vez antes del plazo.
- **Combinada de la elección** = promedio ponderado por volumen (contratos en Kalshi, dólares en Polymarket); probabilidad de Kalshi = punta media si las puntas distan 10 puntos o menos, si no el último precio. No se usa el mercado de primera vuelta.
- **Umbrales** del semáforo y del clima: criterio propio. Con los datos del 26/11/2026 el semáforo está en **rojo** por YPF y PAM contra SPY (−22,5% en 30 días).
- **Aporte extra**: caída de 15% desde el máximo, la mitad del excedente.

### Para probar con los datos reales

1. Después de mergear, correr una vez "Datos de mercado" y revisar en ⋯ → Fuentes y fechas que nada quede "sin actualizar" (FRED y BYMA se leen desde GitHub).
2. `tests.html` con la clave (o `node tools/pruebas_node.mjs`).
3. **⋯ → Configuración: revisar el ingreso mensual y el gasto.** Si alguna vez se guardó ese formulario con el error de "1.200", pudo quedar en 1,2.
4. Un día con rueda: "Actualizar ahora", comparar precio justo y límite (compra y venta) con la pantalla del broker, y ver que la sugerencia aparezca con precios de más de una hora.
5. El 7/12 (puente: se opera sin liquidar) y el 8/12 (sin rueda; próxima ventana el 9).
6. Informes → Proyección: en "Qué se le supone a cada cosa", que cada posición use la historia que corresponde (lo que diga "supuesto" y tenga cotización se suma a `historico_extra`). Cargar un objetivo.
7. Hoy: comparar el rango de los indicadores con la fecha "si los precios no cambian" de las reglas.
8. Reserva en pesos: comparar el rendimiento mensual de los fondos con el del broker.
9. Cartera y Trimestral → Riesgo: el fondo en pesos de largo plazo debe decir que incluye el interés.
10. Editar y borrar una predicción y un fantasma, sincronizar y verlo en otro dispositivo.
11. Confirmar umbrales y decidir si se prende el aporte extra.
12. Después de la primera corrida, ver en Trimestral → Elecciones que Polymarket traiga candidatos (si dice "sin datos", revisar el registro de la corrida: puede cambiar el nombre del evento en `mercado_config.json`).

### Para la ronda 3

- Cupones, amortización de la ON y la parte del ahorro que va a la reserva dentro de la simulación.
- Serie propia para la ON (sigue con volatilidad fija).
- Calibrar los umbrales del semáforo y del clima con la historia ya guardada; mostrar las condiciones financieras (`NFCI`) o dejar de bajarlas.
- Historia diaria de cuotapartes hacia atrás.
- Actualizar solos los retornos esperados y la prima cuando cambien las fuentes.
- Actualizar los ratios con un botón cuando BYMA cambie alguno.
- Fechas de las rotaciones viejas de Allaria; cambiar referencias desde la app.
- Marzo de 2027: horario de BYMA, y las excepciones de su calendario 2027.

---

## Ronda 1 · Medir bien y comprar mejor (rama `ronda-1`, 26/11/2026)

Nada de esto está en `main` hasta que se apruebe el PR. Probado con datos inventados (`js/ejemplo.js`) y respuestas grabadas; **no con los datos reales** (no hay clave en el entorno de trabajo).

| Etapa | Estado | Qué hace |
|---|---|---|
| 1 · Datos nuevos | Hecha | MEP y contado con liqui diarios en `historico.json`; dólar implícito y precios de EE.UU. del momento en `market.json` (`implicito`); `tools/cedear_ratios.json` (451 ratios de BYMA) con marca "revisar" si difiere más de 5%; SMH y ARGT en el histórico; el registro diario guarda el contado con liqui y lo que está en CEDEARs. |
| 2 · Efecto canje | Hecha | SPY y núcleo simulados con CEDEARs; "Activos" y "Efecto canje" en Rendimiento, Mensual, Trimestral y la tabla por bloque. |
| 3 · Comprar mejor | Hecha | Precio justo y prima; desempate por prima; saltea lo más de 1% caro; límite; ventana de compra con feriados y medias ruedas; especie en dólares. |
| 4 · Riesgo | Hecha | "% del riesgo" en Cartera; bloque "Riesgo" en Trimestral con mes malo y dos escenarios. |
| 5 · Alertas | Hecha | Umbral según la volatilidad de cada activo; explicación EE.UU. / dólar implícito. |
| 6 · Diario | Hecha | Predicciones (Brier y calibración), carteras fantasma contra SPY, satélites contra referencia, rotaciones de Allaria. |
| 7 · Cierre | Hecha | Estas notas y el PR. |

### Decisiones tomadas (para confirmar)

- **Precio justo solo con Wall Street abierto.** Con el mercado de EE.UU. cerrado o sin abrir, compararía contra el cierre de ayer: no saltea ni pone límite. Por eso la primera corrida pasó de 11:20 a 11:40.
- **Dólar de referencia**: mediana de los 30 papeles con más volumen. El `live/ccl` de data912 venía vacío, así que hoy se calcula con los ratios de BYMA.
- **"A igual déficit"** = difieren menos de 0,1 punto. **Límite** = precio justo (o el de pantalla, si es menor) + 1%.
- **Canje**: afecta a CEDEARs y acciones locales; ON, fondos y caja, no. "Efecto canje" = total − activos.
- **Riesgo**: sobre la cartera de largo plazo (sin emergencia), "mes malo" con distribución normal; volatilidad fija 3% (fondos en dólares), 8% (ON) y 35% (sin historia).
- **Umbrales de alerta**: núcleo ×1,25 y **máximo de 1,5 veces el umbral fijo** (aprobado el 26/11/2026: sin máximo, después de saltos grandes el crítico de SPY llegaba a 8,9%). Calibrado sobre dos años (4 ETF, 6 acciones y el MEP): críticos del día 21,5 por año contra 24,2 con los fijos (19,7 sin máximo; con 1,25 veces serían 26,0 y con 1 vez, 32,7). Los escalones acumulados no cambian.
- **Horario de BYMA desde el 14/03/2027**: sin publicar; se asume cierre 17:00.
- **Referencias**: satélite sin referencia propia, contra SPY. La ON no se compara.

### Para probar con los datos reales

1. Correr el workflow "Datos de mercado" una vez y mirar que `market.json` tenga `implicito.usa` e `implicito.ccl`, y `historico.json` las series `MEP`, `CCL`, `SMH` y `ARGT`.
2. `tests.html` con la clave (o `node tools/pruebas_node.mjs`).
3. Con Wall Street abierto, "Actualizar ahora": comparar el precio justo y el límite de SPY, EFA, EEM e IWM con la pantalla del broker, y ver si alguno de los tuyos figura para revisar el ratio.
4. Antes de usar una especie en dólares, confirmar en el broker el código y el precio. Al registrar la primera, revisar que bajen los dólares de la caja y sume al mismo activo.
5. Informes: los números de SPY y núcleo cambian (ahora incluyen el canje). Revisar que "Activos" y "Efecto canje" tengan sentido.
6. Cartera y Trimestral: que cada posición use la serie correcta; sumar a `historico_extra` lo que figure sin historia.
7. Alertas: no hace falta rearmar `ALERTAS_CONFIG`. Mirar unos días cuántos avisos llegan.
8. Anotar una predicción, seguir un fantasma y cargar la próxima rotación de Allaria; sincronizar y verlo en otro dispositivo.
9. En cron-job.org, pasar el minuto de 30 a 40.

### Para la ronda 2 (estado al cerrarla)

Hechos: feriados argentinos, interés de los fondos en pesos, aviso de cambios de ratio (no los actualiza solo), borrar y editar predicciones y fantasmas, y precio justo al vender. Pasan a la ronda 3: serie propia para la ON, fechas de las rotaciones viejas y cambiar referencias desde la app.

---

## Etapas 0 a 6 (rondas anteriores)

Rama: `etapas-0-6` (ya integrada).

Reglas: no perder ni exponer datos; `main` no se toca sin aprobación; cada etapa se valida antes de seguir; si una falla tres veces, se frena y se reporta.

| Etapa | Estado | Qué falta |
|---|---|---|
| 0 · Privacidad y seguridad | Hecha (código en la rama) | Decidir: repo privado, rotar clave, limpiar historial, separar los datos |
| 1 · Auditoría | Hecha | — |
| 2 · Sincronización | Hecha | Probar con un permiso real de GitHub (no se puede simular desde afuera) |
| 3 · Fuentes | Hecha (evaluación + "Fuentes y fechas") | Aprobar qué fuentes nuevas sumar |
| 4 · Cuánto invierto | Hecha | Probar con un extracto real del banco |
| 5 · Reglas e instrucciones | Propuesta | Aprobación punto por punto |
| 6 · Extras | Propuesta priorizada | Elegir cuáles |

Cómo probar todo: `python tools/servidor.py` y abrir http://localhost:8765 (pide la clave; lo que registres ahí queda solo en esa dirección local, no toca los datos publicados). Pruebas: http://localhost:8765/tests.html o `node tools/pruebas_node.mjs` (36 pruebas).

---

## Etapa 0 · Privacidad y seguridad

### Qué puede ver un tercero hoy (evidencia)

| Qué | Dónde | Qué revela |
|---|---|---|
| Código completo | `js/`, `tools/`, `index.html` | Cómo funciona la app y la forma de las reglas (R1–R7, C1–C3). **No** hay montos, cantidades ni tickers propios: los umbrales y las tenencias viven en el archivo cifrado; los valores de control de las pruebas también. |
| Archivo cifrado | `data/cartera.enc.json` (y la URL pública de Pages) | Tamaño (~25 KB), parámetros de cifrado y el texto cifrado. Cualquiera puede bajarlo y probar claves sin límite: **la única barrera es la frase**. |
| Historial de git | commits | Todas las versiones anteriores del archivo cifrado (misma clave) y **cuándo** se sincroniza (fecha y hora de cada commit `datos: sincronización…`). Autor: nombre de pila y mail `noreply` de GitHub. |
| Datos de mercado | `data/market.json`, `insiders.json`, `historico.json` | Listas completas (todos los CEDEARs, acciones, ON), para no delatar tenencias. |
| Pistas indirectas | `tools/mercado_config.json` (filtro de fondos por administradora, 4 ETF de referencia), `data/calendario.json` (una ON puntual), textos de la interfaz (broker, "YPF" como bloque, "Allaria") | Que es un inversor argentino, con qué broker opera, qué ETF usa de referencia y que tiene exposición a esa ON. No montos. |
| Logs del Action | pestaña Actions | Solo `ok`/`FALLA` por fuente. Sin datos privados. |
| Permiso de GitHub | IndexedDB del dispositivo (no viaja) | No es visible desde afuera. Riesgo: código que corra en la misma dirección (`usuario.github.io` es compartido por **todos** los sitios Pages de la cuenta) o una biblioteca externa adulterada. |

No se sube: `privado/`, `CLAUDE.md`, `.claude/`, PDFs, Excel.

### Qué se endureció en la rama

- **Bibliotecas externas verificadas**: Chart.js, SheetJS y pdf.js se bajan, se comprueba su huella SHA-384 y recién entonces se ejecutan. Si el CDN entrega otra cosa, no corre.
- **Política de contenido (CSP)**: la página solo ejecuta código propio o bibliotecas verificadas y solo se conecta a GitHub y a los dos CDN.
- **Guardado local cifrado**: eventos, valores diarios, respaldo importado y el permiso de GitHub se guardan cifrados con la clave de los datos (antes iban en claro en IndexedDB). Límite honesto: si el dispositivo "recuerda" la clave, quien tenga acceso al perfil del navegador puede usarla.
- **Bloqueo por inactividad** (5 / 15 / 60 min / nunca) y **Bloquear ahora**: pide la frase aunque el dispositivo la recuerde.
- **Olvidar este dispositivo**: borra clave, permiso y datos locales (avisa si hay cambios sin sincronizar).
- **Cambio de clave seguro**: exige frase larga (≥ 20 caracteres y ≥ 60 bits estimados), muestra un indicador de fortaleza, propone una frase al azar y solo cambia si la subida del archivo recifrado sale bien (antes se podía cambiar en el dispositivo y dejar el archivo publicado con la clave vieja).
- **Mostrar/Ocultar** la clave al escribirla.

### Decisión pendiente (no se hizo nada de esto)

| Opción | A favor | En contra |
|---|---|---|
| **A. Pasar el repo a privado** | Oculta código, historial y horarios de sincronización. | Con cuenta gratuita, Pages deja de funcionar; con plan pago el sitio sigue siendo público, así que el archivo cifrado se baja igual. No protege lo que importa. El Action pasa a consumir minutos (alcanzan). La lectura "fresca" sin permiso deja de andar. |
| **B. Rotar la clave y limpiar el historial** | Con una frase fuerte, el archivo publicado es inviolable en la práctica. Sacar las versiones viejas elimina lo cifrado con la clave anterior. | Limpiar no garantiza nada sobre copias ya hechas. Reescribir el historial es un `force-push` a `main` (irreversible); lo más limpio es borrar y recrear el repo. Lo ya publicado con la clave anterior hay que considerarlo expuesto a fuerza bruta para siempre. |
| **C. Sacar los datos a un repo privado aparte** | El archivo cifrado deja de ser público (dos barreras: permiso + clave). El permiso ya no puede tocar el código de la app (hoy sí: con escritura sobre este repo, un permiso robado permitiría cambiar la app). | Cada dispositivo nuevo necesita clave **y** permiso (dos minutos). Se pierde "abro el link y listo". Cambio de arquitectura. |

**Recomendación:** B ya (rotar a una frase de 6 palabras al azar desde Seguridad → Cambiar la clave, una vez mergeado esto y activada la sincronización) y C como paso siguiente. A no aporta. La limpieza del historial, solo recreando el repo y solo si se quiere: el repo es nuevo y el riesgo real es bajo, pero no es cero.

### Extractos bancarios

Se leen en el navegador (CSV, Excel, PDF o texto pegado); el archivo no se sube a ningún lado ni se guarda. Lo que queda (movimientos categorizados y totales del mes) va dentro de los datos cifrados: cifrado en IndexedDB y cifrado en el archivo publicado. Nunca en claro ni en el repo.

---

## Etapa 1 · Auditoría de punta a punta

### Fallas

1. **Sincronizar perdía cambios** (detalle en la Etapa 2).
2. Cambiar la clave sin sincronizar dejaba el dispositivo con una clave y el archivo publicado con otra.
3. El respaldo se exporta sin cifrar (queda propuesto cambiarlo en la Etapa 6).
4. La regla R5 figura "Excedida" de forma permanente (cuenta YPF dentro de satélites): ruido constante en rojo. Propuesta en la Etapa 5.
5. El rendimiento anual está probablemente inflado: el costo de lo que hay supera a los aportes cargados. Ya se avisa; depende de cargar los aportes que falten.

### Textos confusos (corregidos en la rama salvo indicación)

- "Sincronizar" decía "abrí Claude Code y decile…": incomprensible para quien usa la app. Reemplazado por una guía de cuatro pasos.
- El punto naranja no decía qué significaba: ahora hay una línea de estado ("2 cambios sin subir", "Sincronizado hace 3 min", "No se pudo sincronizar: …") en Hoy, en el menú y en el diálogo.
- "precios de hace 4 h" no decía de dónde: ahora abre "De dónde sale cada dato".
- Carteles "no es asesoramiento financiero / impositivo" y similares: eliminados de la interfaz, los informes y `NOTAS.md`.
- Pendiente (Etapa 5): siglas sin explicar (LP, R3, XIRR, "Δ tenencia"); "Reglas que mandan hoy" muestra identificadores en vez de frases.

### Pasos innecesarios

- "Cargar el mes" (5 campos a mano) duplicaba lo que ahora hace "Cuánto invierto": se quitó del menú.
- Configuración mezclaba clave, permiso y apariencia: se separó en Configuración (ingreso, día de cobro, apariencia) y Seguridad.
- En Cartera, 11 columnas obligan a deslizar en el celular (sin cambios; propuesta: vista resumida en móvil).

### De dónde sale cada dato

| Dato | Fuente | Alimenta |
|---|---|---|
| MEP, CCL | dolarapi.com | Toda la valuación en USD |
| CEDEARs, acciones, ON (ARS) | data912.com | Valuación, Aportar, Radar ("Hay CEDEAR") |
| Cuotapartes de fondos | argentinadatos.com (CAFCI) | Emergencia, renta fija |
| ETF en USD + histórico | Yahoo Finance (yfinance) | Benchmark, rendimiento del mes |
| MEP promedio mensual | argentinadatos.com | Cuánto invierto (paso 4) |
| Compras de directivos | OpenInsider (SEC, formulario 4) | Radar, avisos de Hoy |
| Cupones de la ON | Suplemento de prospecto (fijo) | Avisos y cobros en Hoy |
| Cantidades, lotes, caja | Resumen del broker (manual) | Todo |
| Aportes | Manual | Rendimiento (XIRR) |
| Cartera modelo | Allaria (manual) | Solo referencia: Radar e informe de contraste |

Dependencias: sin MEP no hay valuación en USD (se usa el del último resumen); sin data912 se usan los precios del resumen; sin yfinance no hay benchmark; el resto degrada sin romper nada.

---

## Etapa 2 · Sincronización

### Causa raíz

- **Sin permiso**: "Sincronizar" solo descargaba un archivo. Nada salía del dispositivo; por eso "no sincronizaba".
- **Con permiso** había un bug de pérdida de datos: al subir, la app **borraba** los cambios locales; pero al recargar leía el archivo de la página publicada, que tarda en actualizarse (`Cache-Control: max-age=600` + el despliegue). Durante ese rato los cambios desaparecían, y si en esa ventana se sincronizaba de nuevo, la subida pisaba el archivo con una base vieja y los primeros cambios **se perdían**. Tampoco se fusionaba con lo que hubiera subido otro dispositivo.

### Arreglo

- Antes de subir se lee el archivo **directo de la API de GitHub** (siempre al día), se **fusiona** (eventos por id, valores diarios) y se sube con control de versión; si otro dispositivo se adelantó, reintenta.
- Los cambios locales **no se borran al subir**: se dan por sincronizados cuando GitHub confirma y se limpian recién cuando el archivo leído ya los contiene.
- Al abrir, la app lee primero la copia fresca de GitHub y cae a la página publicada si no puede.
- Con permiso activo, **cada cambio se sube solo** a los pocos segundos; si falla (sin conexión, permiso vencido), queda el aviso y los cambios siguen en el dispositivo; reintenta al volver la conexión.
- Estado y fecha de la última sincronización siempre visibles.
- Guía del permiso dentro de la app: enlace a GitHub con el permiso precargado, qué marcar, dónde pegar; "Probar y activar" hace una sincronización real y solo guarda el permiso si funcionó.

Probado con GitHub simulado (conflicto, sin red, sin permiso). **No probado** contra GitHub real: hace falta un permiso, que solo puede crear el dueño.

---

## Etapa 3 · Fuentes

Allaria queda solo como referencia: se quitó de Hoy, de Cartera y de las marcas del Radar. Sigue en "Cartera modelo de referencia" (Radar) y en el informe de contraste.

| Fuente | Para qué | Viabilidad (verificado el 11/11/2026) | Licencia / condiciones | Estabilidad | Si falla |
|---|---|---|---|---|---|
| dolarapi.com | MEP, CCL | En uso. Responde sin clave. | Proyecto abierto, sin SLA | Media | data912 `/live/mep` (verificado) o MEP promedio de argentinadatos |
| data912.com | Precios locales | En uso. | Datos "educativos", sin SLA | Media | Precios del último resumen; dato marcado "sin actualizar" |
| argentinadatos.com | Fondos, MEP histórico, inflación | En uso (fondos y MEP mensual). Inflación verificada. | Abierto, sin clave | Media | CAFCI directo (hoy responde 403) |
| yfinance | ETF en USD | En uso. | No oficial; términos de Yahoo | Media-baja | FRED `SP500` (verificado; solo índice de precios, sin dividendos) |
| OpenInsider | Compras de directivos | En uso (se lee la tabla). | Sitio de terceros | Media-baja | SEC EDGAR |
| **SEC EDGAR** `data.sec.gov` | Formulario 4 por empresa (más preciso que el filtro de OpenInsider) | Verificado: responde JSON. | Dominio público. Pide identificar al cliente con un contacto y máx. 10 consultas/seg | Alta | OpenInsider |
| **BCRA** `api.bcra.gob.ar` | Dólar oficial, variables monetarias | Cotizaciones v1.0 responde; estadísticas v3.0 fue dada de baja (410): hay que usar la versión vigente | Datos públicos | Media (cambian versiones) | dolarapi |
| **datos.gob.ar** (series de tiempo) | IPC de INDEC | Verificado. | Datos abiertos (CC BY) | Alta | argentinadatos (inflación) |
| **FRED** | S&P 500, tasas, IPC de EE.UU. | CSV público verificado; la API formal pide clave gratuita | Uso libre citando la fuente | Alta | yfinance |

Propuesta (para aprobar): 1) SEC EDGAR para insiders de lo que hay en cartera y en la watchlist (requiere un contacto en la identificación del script; decidir cuál); 2) inflación (datos.gob.ar + FRED) para mostrar rendimiento real en Informes; 3) FRED como respaldo del benchmark. BCRA no agrega nada que hoy haga falta.

En la app: "⋯ → Fuentes y fechas" (y tocando "precios actualizados…" en Hoy) muestra fuente y fecha de cada dato y marca lo que quedó sin actualizar.

---

## Etapa 4 · Cuánto invierto

**Banco**: no encontré una API ni open banking del banco para clientes particulares en Argentina; lo verificable es la descarga de resúmenes en PDF desde la banca online. Por eso: importación local de PDF, Excel, CSV o texto pegado.

Flujo (Aportar → "¿Cuánto invierto este mes?", o el botón "Calcular con el extracto" del paso Aportá):

1. **Extracto**: archivo o texto pegado (o solo el total). El signo de cada movimiento sale de cómo se mueve el saldo; si el archivo es una tabla y las columnas no coinciden, se eligen a mano.
2. **Gastos**: lista con categoría editable, importe ajustable y "No es gasto". Al corregir una categoría, aprende el comercio y lo aplica a los parecidos y a los próximos meses.
3. **Ingreso**: referencia editable (opcional: guardarla como nueva referencia).
4. **Dólar**: MEP promedio del mes del extracto (sugerido) o MEP de hoy; editable.
5. **Cuánto**: rango entre el piso de ahorro y todo el sobrante, con la justificación (tasa de ahorro, estado del fondo de emergencia); se puede separar plata para objetivos externos; el monto final lo elige la persona.
6. **En qué**: reparto con `repartirAporte` (unidades enteras, primero lo más lejos de su peso).

Al guardar: queda el mes (alimenta la regla de ahorro R2), y el paso "Aportá" de Hoy usa el monto elegido.

**No probado con un extracto real**: los formatos del banco no los pude ver. Probado con tablas, CSV y texto sintéticos (ver pruebas). PDF con contraseña: avisa y pide pegar el texto.

---

## Etapa 5 · Revisión de reglas e instrucciones (propuesta: nada aplicado)

### Reglas del motor

| Regla | Veredicto | Por qué / cambio propuesto |
|---|---|---|
| R1 Emergencia | Se mantiene, con ajuste | Medir los meses con el gasto real promedio de los últimos cierres (hoy usa el gasto "habitual" fijo). |
| R2 Ahorro | Se mantiene | Ahora se alimenta sola con el cierre del mes. |
| R3 Núcleo < 70% | Se mantiene | Es la regla que ordena todo. Agregar la proyección "a este ritmo llegás en N meses". |
| R3B-E Banda ±3 pp | Se mantiene | — |
| R4 / R4B Topes por satélite | Se cambia (precisar) | No está definido hasta dónde vender al pasar el tope duro: hoy la app asume "hasta volver bajo la alerta". Confirmar, y exigir el chequeo de C2 antes de proponer la venta. |
| R5 Satélites totales | Se cambia | Tal como está cuenta YPF y queda "Excedida" permanente. Opciones: excluir YPF (la cubre R6) o marcarla "aceptada transitoriamente" como R6. |
| R6 YPF consolidada | Se mantiene, con ajuste | Falta un umbral para "se pasó de lo aceptado" y una salida esperada (dilución por aportes / vencimiento de la ON). |
| R7 Nuevas tesis | Se mantiene | — |
| C1 Costo de entrada | Se mantiene, con ajuste | El 0,68% estimado es fijo; calcularlo de las últimas compras reales. |
| C2 Ida y vuelta | Se mantiene | Solo informativa; mostrarla al registrar una venta (ya hay una nota). |
| C3 Costo anual | Se mantiene | — |
| Caja mínima para reinvertir (USD 50) | Se mantiene | Evita órdenes mínimas. Es un umbral agregado, confirmar. |
| Aviso "Revisá si falta un aporte" | Se mantiene hasta resolver | Es un control de consistencia, no una regla. |
| Señales de Allaria en Hoy | Eliminada (en la rama) | Pedido de la Etapa 3. |

### Especificación (`CLAUDE.md`, fuera del repo)

Cambios a aprobar: quitar el pie y el cartel impositivo; quitar las señales de Allaria y la columna en Cartera; reemplazar "Cargar el mes" por el flujo nuevo; sincronización automática con permiso en vez de descarga; guardado local cifrado; pdf.js como tercera biblioteca (solo bajo demanda, verificada); fuentes actualizadas (CAFCI y Stooq ya no sirven); lista de pruebas mínimas ampliada; flujo de ramas (abajo).

### `NOTAS.md`

Actualizado en la rama: sin carteles, sincronización nueva, seguridad, fuentes, cierre del mes.

### Flujo de ramas

Propuesta: los cambios de código van siempre por rama + PR y se mergean con aprobación; a `main` solo escriben directo el Action (datos de mercado) y la app (archivo cifrado). Sin protección de rama, porque bloquearía esas dos escrituras.

### Workflow de GitHub Actions

Se mantiene (3 corridas por día hábil, permisos mínimos, sin secretos). Cambios propuestos: fijar la versión de `yfinance` y de las acciones (hoy toma la última, riesgo de cadena de suministro); correr las pruebas en cada PR con datos de ejemplo (hoy necesitan los datos reales descifrados).

---

### Revisión contra el Excel de decisiones (rama `reglas-y-aportes`)

**Aportes.** La hoja de cashflows del Excel tenía un aporte que no estaba cargado. Se agregó como evento (`aporte_historico`). Con eso los aportes cierran contra el costo de la cartera, desaparece el paso "Revisá si falta cargar algún aporte" y el rendimiento anual pasa a un valor realista (antes estaba inflado).

**Reglas: qué cambió y por qué.**

| Regla | Cambio | Origen en el Excel |
|---|---|---|
| R1 Emergencia | Escalones: bajo el mínimo va todo el ahorro; entre mínimo y objetivo, el 25% del ahorro (antes se reponía todo de una vez); más de 12 meses, paso para decidir el destino del excedente. Cuando haya tres cierres de mes, los meses se miden con el gasto real promedio. | R1A, R1B, R1C |
| R5 Satélites totales | Pasar el techo ya no figura como "Excedida": pide un plan de normalización sin ventas, con fecha estimada. | R5A, R5B ("no venta automática") |
| R3 Núcleo | Muestra en cuántos meses de aportes vuelve al rango. | — |
| R6B Argentina total (nueva) | Riesgo argentino (acciones, ON y renta fija en pesos) sobre el patrimonio invertible: objetivo 20%, alerta 25%, techo 30%. | R6C |
| R7 Nuevas tesis | Además del núcleo bajo, bloquea si hay más de 5 tesis abiertas (YPF cuenta como una). | R15 |
| R8 Sin deuda (nueva) | Avisa si la cuenta queda con saldo deudor. | R11 |
| R9 Datos conciliados (nueva) | Avisa si falta un aporte material o hay fechas estimadas: sin eso el rendimiento no se puede leer. | R14 |
| Condiciones para una tesis nueva | En Radar: espera de 24/48 h, riesgo máximo por tesis y checklist V-5. Sin calculadora todavía. | R8A, R8B, R10, R12 |

**No se cambió** (queda a decisión): la definición de satélites sigue incluyendo la ON (en el Excel el "bono de emisor único" va aparte); la reserva sigue contando los dos fondos al 100% (el Excel le aplica un descuento del 10% al fondo en dólares); R4 sigue sin definir hasta dónde vender al pasar el tope duro; la banda de rebalanceo por bloque del Excel (5 pp o 25% relativo) no se usa porque la app no propone ventas.

**Decisiones del ranking** (hoja 01): quedan cubiertas por la app la 1 (seguridad), 2 (ahorro, con el cierre mensual), 4 (asignación), 5 (concentración: YPF y ahora Argentina), 7 (costos), 8 (rebalanceo con aportes), 9 (registro de decisiones) y 10 (medición: flujos completos y benchmark). Pendientes: 3 (objetivos con fecha para lo que está fuera de la cuenta), 6 y 11 (calculadora V-5 y tesis de una página, para cuando se desbloqueen las tesis nuevas).

**Corrección técnica**: confirmar la fecha de un aporte ahora lo identifica por monto y fecha original, no por su posición en la lista.

---

### Alertas de precio y ajustes (rama `alertas-y-ajustes`)

*Desde la ronda 1 el umbral del movimiento del día depende de la volatilidad de cada activo; la tabla de abajo queda para lo que no tiene historia.*

**Alertas de precio.** Dos niveles: *aviso* (se ve en Hoy) y *crítico* (además llega al teléfono). Todo se mide **en dólares**: el movimiento del precio en pesos corregido por lo que se movió el MEP, para que un salto del dólar no dispare todo junto.

| Qué dispara un crítico | Núcleo | Satélites | ON | Dólar MEP |
|---|---|---|---|---|
| Movimiento del día | ±5% | ±10% | ±4% | ±5% |
| Acumulado desde el precio de referencia, por escalones | ±10% | ±25% | ±8% | — |
| Tope duro de la regla de satélites | — | al precio en que la posición lo cruza | — | — |

Avisos en la app (no llegan al teléfono): núcleo ±3%, satélites ±6%, ON ±2%, watchlist ±8%, dólar ±3%.

Calibración con dos años de precios: con estos umbrales salen del orden de cuarenta críticos por año en total (menos de uno por semana, concentrados en semanas movidas). Bajando el núcleo a ±4% o los satélites a ±8% se duplican. Los umbrales están en los datos cifrados (`alertas`) y se pueden cambiar.

Cómo funciona: el Action de mercado (tres veces por día hábil) evalúa los umbrales con `tools/alertas.py` y avisa por ntfy. La lista de activos y sus niveles no está en el repositorio: va en el secreto `ALERTAS_CONFIG`, que arma `tools/alertas_config.py` desde los datos descifrados; el canal va en `NTFY_TOPIC`. El estado público (`data/alertas_estado.json`) solo tiene huellas con sal y contadores; los registros del Action solo dicen cuántos avisos salieron. Límites: la demora puede ser de hasta tres horas; hay que volver a armar el secreto cuando cambian las tenencias; los avisos pasan por ntfy.sh, un servicio de terceros (solo viaja el texto del aviso, no montos).

Cada aviso recuerda la regla: un movimiento de precio no dispara ninguna operación.

**Ajustes.**

- Informes → Rendimiento: tabla "Lo invertido a largo plazo, por bloque" (sin emergencia), comparada con el núcleo y con SPY. La vara principal pasa a ser el núcleo.
- Proyecciones: además del núcleo, cuándo bajan los satélites (techo, alerta y objetivo) y cuándo YPF llega a su objetivo. Cuando haya cierres de mes, usan el ahorro real en lugar del estimado.
- R4: queda escrito hasta dónde reducir si se pasa el tope duro (hasta la alerta) y qué revisar antes (costo de ida y vuelta y 48 horas).
- R6: el exceso de YPF se acepta hasta un máximo; por encima pide revisión. Muestra la fecha estimada de salida por dilución.
- R3: entre el mínimo y el objetivo, los aportes siguen al núcleo; una tesis nueva solo si R5 y R7 lo permiten.
- R1: muestra cuánto de la reserva está en pesos.
- Radar: cuánto sumaría abrir toda la watchlist frente al objetivo de satélites, cuándo sería posible y qué nombres ya están dentro de SPY.

Los valores de R4 (hasta la alerta) y R6 (máximo aceptado) son puntos de partida a confirmar.

---

## Etapa 6 · Extras (priorizados)

Hechos en la rama `mejoras-revision`: 1 (respaldo cifrado), 4 en parte (pruebas sin datos privados en cada PR; la batería completa sigue necesitando la clave), 5 (vencimientos en Cartera). También: Radar reconoce acciones locales por su ADR (PAMP → PAM, YPFD → YPF), Cartera resumida en el celular, rendimiento real con el IPC de EE.UU. (FRED) y `yfinance` acotado a la versión mayor actual. El 7 (repo de datos aparte) queda descartado: los datos no son sensibles para el dueño.

| # | Idea | Valor | Esfuerzo | Nota |
|---|---|---|---|---|
| 1 | Respaldo cifrado | Alto | Chico | Que "Exportar" baje el archivo cifrado; el JSON en claro, solo a pedido explícito. |
| 2 | Histórico de ahorro mensual | Alto | Chico | Los datos ya quedan con cada cierre: gasto, ingreso, tasa y categorías por mes. |
| 3 | Proyección al objetivo | Alto | Chico | "A este ritmo, el núcleo llega al 70% en N meses"; es el rebalanceo sin vender. |
| 4 | Datos de ejemplo + pruebas en cada PR | Medio | Medio | Permite validar cambios sin la clave. |
| 5 | Vencimientos (ON y otros) | Medio | Chico | El calendario de la ON ya existe; falta una vista de fechas. |
| 6 | Alertas de gasto atípico | Medio | Medio | Necesita al menos 3 meses cerrados. |
| 7 | Repo de datos aparte | Alto (seguridad) | Medio | Es la opción C de la Etapa 0. |
| 8 | Resumen semanal | Bajo | Medio | Sin notificaciones push, sería un bloque "desde la última vez". |
