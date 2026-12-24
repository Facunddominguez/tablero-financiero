# Tablero — notas de uso y de mantenimiento

Herramienta personal de seguimiento de inversiones.

- App: `index.html` + `styles.css` + módulos ES en `js/`. Sin build ni frameworks.
- Los datos privados viajan **cifrados** en `data/cartera.enc.json` (AES-256-GCM, PBKDF2-SHA256 con 600.000 iteraciones) y se descifran en el navegador con la clave. La clave no está en ningún archivo.
- Datos de mercado: un GitHub Action corre `tools/mercado.py` tres veces por día hábil (lo lanza un cron externo; ver "Precios a horario"), y a pedido desde la app. En un trabajo aparte, `tools/senales.py` busca calendario, noticias y compras de directivos.
- Cada sábado, otro workflow arma el resumen de la semana y lo manda al teléfono (ver "Resumen del sábado").
- Plan de trabajo, auditoría y decisiones pendientes: `docs/plan.md`.

## Uso diario

1. Abrí el link. La primera vez en cada dispositivo pide la clave; con "Recordar en este dispositivo" no la vuelve a pedir (salvo que se bloquee por inactividad).
2. **Hoy** entra en una pantalla y media: el patrimonio (con de cuándo son los precios y el estado de la sincronización), **Próximos pasos**, **Para saber** y tres indicadores en una fila.
   - Cada paso tiene Hecho / Posponer / Descartar. Un paso de compra trae **una línea principal** (qué, cuánto, límite y ventana); el precio justo, la hora de los precios y los papeles salteados están detrás de **Detalle**.
   - Si los precios tienen más de una hora con la ventana abierta, arriba de los pasos aparece **Actualizar ahora**.
   - **Para saber** son tres líneas como máximo, de una oración y con su enlace: el resumen del sábado, una regla incumplida, avisos, el semáforo argentino o el clima (solo el día que cambian de color y el siguiente; si siguen en rojo o tenso, los lunes), el aporte extra, el próximo evento del calendario. Si hay más, la tercera dice cuántas quedan y abre **Hoy → Para saber** (`#hoy/saber`) con todo, los avisos como tarjetas con su "Visto" y las reglas que mandan hoy. Nada de eso es una tarea.
3. Una vez por mes: **Aportar → ¿Cuánto invierto este mes?** Cargás el extracto del banco y, en seis pasos, sale cuánto invertir y en qué.
4. Para comprar o vender, mirá la ventana que dice el paso. Si dice que no hay precio justo, o los precios tienen más de una hora, tocá **Actualizar ahora** dentro de la ventana.
5. En **Radar**, debajo de **Esta semana**, la línea **Resumen del sábado 28/11 · Ver** abre el resumen en una hoja (sin repetir lo de Esta semana).
6. **Radar** tiene dos partes, con un selector arriba: **Tu cartera** (Esta semana, noticias de lo que tenés, compras de directivos en lo que tenés y, plegado, lo que solo seguís) e **Ideas** (una tarjeta por empresa que todavía no tenés: por qué está, precio del CEDEAR, la primera compra y sus últimas noticias, y **Abrir una tesis**; si hoy las reglas no dejan abrir, el motivo va **una sola vez** arriba de las tarjetas). Al pie de Ideas solo queda lo que no es de una empresa: noticias de otras empresas que seguís, seguidas sin comprar y cuánto cabe y cuándo. Cada parte entra en dos pantallas.
7. **Informes** tiene cinco pestañas: Rendimiento (antes "Mes"), Proyección, Trimestral (con riesgo, semáforo y clima), Calendario y Contador. Los nombres viejos (Mensual, Rendimiento, Anual, Predicciones y fantasmas) siguen abriendo lo que corresponde.
   - **Rendimiento** se ve igual en **Mes / Este año / Desde el inicio** (ronda 10.1): lo que tenías (si el período no arranca en cero), lo que pusiste, lo que tenés, el **Resultado** en dólares y en porcentaje, descontando inflación de EE.UU. (cuando ya está publicada) y la tabla **Vos contra SPY** con la misma plata; "por año" solo en Desde el inicio y con un año de historia. Debajo, un gráfico en USD o % (termina en el mismo porcentaje que Resultado), una fila por bloque y dos líneas, las reglas fuera de rango y los costos del último año.
   - **Saltos**: si entre dos registros diarios el valor cambió más de lo que explican los precios (más de USD 100 y del 2%), Mes lo dice en una línea, como mucho dos por período: "Entre el 12/11 y el 15/11, tu cartera quedó USD 480 por debajo de lo que explican los precios. ¿Sacaste plata? **Ver la cuenta** · **Cargar retiro** · **Fue otra cosa**". Una suba ("por encima") pregunta si falta cargar un aporte. El número es la **diferencia contra lo que explican los precios**, no cuánto cambió el valor; **Ver la cuenta** muestra cuánto cambió el valor, lo que explican los precios, los aportes o retiros cargados, los cobros y la diferencia. "Fue otra cosa" guarda el aviso como visto y no vuelve.
   - **Todo número subrayado con puntos se toca**: abre desde abajo la cuenta hecha con tus números, renglón por renglón, y una o dos oraciones de qué significa. En la hoja del resultado, **Valía el …** y **Vale hoy** también se tocan (de qué estaba hecho ese valor, con lo que guarda el registro diario) y **Ver tramo por tramo** abre la tabla de cada registro (en Mes) o de cada mes (en Año y Desde el inicio). La primera vez que abrís Mes hay una línea que lo avisa; se cierra con la cruz y no vuelve (se recuerda en el dispositivo).
   - **Imprimir o guardar como PDF** saca la vista corta y, al final, un anexo con todas las cuentas de las hojas.
8. El menú **⋯** tiene dos grupos. **Cargar**: **Reporte de Balanz** (registra las compras y actualiza los lotes), **movimientos** (arriba, los últimos 10 para editar o borrar; abajo, dividendo, cupón, venta, **Saqué plata** o un aporte viejo), decisión y predicción. **Ajustes**: sincronizar, configuración, supuestos, seguridad, respaldo y fuentes.

## Qué seguir

Al sincronizar, la app escribe `data/seguimiento.json`: los tickers de tu cartera, la watchlist y las carteras fantasma, con su tipo, su subyacente en EE.UU. y de qué lista salen. **Es público: nunca lleva cantidades, montos, precios ni fechas.** También lista las referencias que elegiste para los satélites, para bajar su historia. Con eso el Action busca fechas, noticias y formularios de la SEC, y suma esos tickers al histórico de precios (ya no hace falta `historico_extra`). Sin permiso para sincronizar, el archivo no se actualiza.

Una acción local se sigue por su ADR (PAMP → PAM, YPFD → YPF), una ON del bloque YPF por YPF; los fondos no se siguen.

## Calendario

**Informes → Calendario** muestra los próximos 90 días (en **Hoy → Para saber** hay una línea con el próximo evento de los 14 días siguientes): balances y fechas ex dividendo de lo que seguís, reuniones de la Fed, publicación de la inflación de EE.UU. y del INDEC, la revisión anual de MSCI, las elecciones, feriados y cupones.

- Junto a cada balance cercano (45 días o menos) va el **movimiento que descuentan las opciones**: compra y venta de la base más cercana al precio, primer vencimiento posterior al balance, ÷ precio. Solo con puntas válidas: si no las hay, no se muestra. No dice para qué lado.
- Las fechas de balance salen de Yahoo Finance y pueden cambiar. Yahoo no publica la próxima fecha ex dividendo de los ETF.
- Los eventos fijos están en `data/eventos.json`, cada grupo con su fuente. El tablero avisa cuando a un grupo le quedan menos de 90 días cargados.

## Noticias

**Radar → Noticias importantes** muestra, por empresa, las de materialidad 2 o más de los últimos 30 días, con su fuente: dos a la vista y el resto en "Ver más". Cuando varios medios cuentan el mismo hecho (misma empresa y mismo día, en el mismo idioma o en español e inglés), es una sola noticia con todos sus enlaces.

- Fuentes: SEC EDGAR (8-K con sus ítems, 10-Q, 10-K, 6-K de los ADR con un extracto, y formulario 4 agrupado por día) y Google News en español e inglés. Sin duplicados, 30 días, hasta 40 por empresa (`data/noticias.json`). De SPY, EFA, EEM, IWM, SMH y ARGT no se buscan noticias en Google (`noticias.sin_google` en `tools/mercado_config.json`).
- **BYMA y CNV** no tienen un acceso público estable a los hechos relevantes: para las argentinas se usan sus 6-K y Google News.
- **Clasificación**: materialidad 0 a 3, categoría, si un analista recomienda comprar o vender, y una línea en castellano. La IA solo clasifica lo que se le pasa: si la línea trae un número que no está en la noticia, o una recomendación propia, se muestra el título original. "Por reglas" quiere decir que no la leyó una IA.
- **Proveedor** (`ia.proveedor` en `tools/mercado_config.json`): hoy `gemini` (decisión del dueño, 27/11/2026); también `haiku` (`claude-haiku-5-5`) o `ninguno`. Con Gemini: cadena de modelos (`modelos_gemini`), saltea los que ya no existen, 30 s por pedido, 2 reintentos con espera creciente, descarta un modelo tras 3 fallas seguidas, y pasa a Haiku o al filtro por reglas. Los formularios 4 no gastan IA.
- Cada corrida clasifica solo lo nuevo (hasta 60 noticias, 60.000 tokens, 150 s); lo que falta queda para la próxima. Si una corrida termina sin ningún modelo, aparece en "Para saber" y en el resumen.
- **Señal explícita de analista solo si la empresa que seguís es la recomendada**, no la que recomienda: "JPMorgan recomienda comprar Deere" es una señal sobre Deere, no sobre JPM. La IA devuelve el `sujeto` de la recomendación (y se contrasta con la empresa seguida) y un filtro por reglas descarta los titulares donde la empresa es el único banco o analista que nombra el titular; también corrige lo ya guardado. Una recomendación descartada pasa a materialidad 1, como un precio objetivo suelto.
- **Menos noticias, sin subir el tope de 60 por corrida**: Google News busca por el nombre de la empresa cuando el ticker tiene 1 o 2 letras (y solo vale el titular que la nombra; sin nombre conocido no se busca), como mucho 3 por empresa y día de Google News (siempre se conservan las de materialidad 2 o más) y se juntan los duplicados antes de mandarlos a la IA. En `data/ia_uso.json` cada corrida anota `entraron`, `descartadas` (por motivo: repetidas, agrupadas, tope por día, sin la empresa…) y `sin_clasificar`.

## Compras de directivos

**Radar → Compras de directivos**: formularios 4 de los últimos 30 días de lo que seguís y de las empresas del filtro de OpenInsider. Solo compras y ventas en el mercado; las ventas se destacan si son de 3 o más directivos. Hay **una fila por empresa** (cuántos directivos, monto total y mejor puntaje) y, al tocarla, cada compra. Desde la ronda 8, en **Tu cartera** solo están las empresas que tenés; las que no tenés van a **Ideas**. Las empresas sin CEDEAR y las ventas de directivos en empresas que no tenés están **apagadas de fábrica** y se prenden en ⋯ → Ajustes → Configuración (`radar_sin_cedear`, `radar_ventas_ajenas`). La compra se muestra como **Fuerte / Media / Débil**; el número de 0 a 100 está en la hoja que explica la cuenta.

- Puntaje 0 a 100: no rutinaria (30), cargo (20), cuánto sube su tenencia (15), monto contra el tamaño de la empresa (15), caída en los 6 meses previos (10) y cantidad de compradores (10). Pesos y topes en `data/supuestos.json` (`radar_directivos`), **medida del tablero, a calibrar**. Lo que no se puede saber suma cero.
- "Rutinaria" (Cohen, Malloy y Pomorski): operó en ese mismo mes los tres años anteriores. Para ser "oportunista" tiene que haber presentado algo en cada uno de esos tres años; si no, "sin historia" (vale la mitad). Es una aproximación: se miran las presentaciones del directivo, no solo sus operaciones de mercado.
- **Accionable** si hay CEDEAR o la tenés. Cada señal accionable desde el umbral (⋯ → Supuestos, 60) entra sola como cartera fantasma "radar" la primera vez que la app la ve; como mucho una por empresa cada 90 días, y borrarla no la trae de vuelta.

## Resumen del sábado

En **Hoy** es una línea con el conteo y un enlace que lo abre completo arriba de **Radar**. Sábados 12:00 (workflow "Resumen del sábado", también con *Run workflow* o desde cron-job.org: la guía está en ⋯ → Fuentes y fechas). Orden fijo: tu cartera (noticias materiales, eventos de 7 días, alertas y cambios del semáforo), señales explícitas (compras de directivos accionables con buen puntaje y recomendaciones de analistas) y una línea de contexto. Lo redacta el proveedor de IA (Gemini, con Claude de reserva si hay clave, o Claude Haiku) a partir de un JSON de hechos; si trae un número o una empresa que no está en los hechos, o una recomendación, se usa la plantilla. Sin clave, siempre plantilla. Llega por ntfy con el link y queda en `data/resumen.json`.

Es público: no lleva montos ni cantidades tuyas. Usa los umbrales de `data/supuestos.json`, no los que cambiaste en la app (esos están cifrados).

## Secretos del repositorio

| Secreto | Para qué | Sin él |
|---|---|---|
| `NTFY_TOPIC` | Canal de ntfy para alertas y resumen | No llegan avisos al teléfono |
| `ALERTAS_CONFIG` | Alertas de precio (ver más abajo) | No hay alertas de precio ni "alertas de la semana" |
| `SEC_CONTACTO` | Nombre y mail para identificarse ante la SEC | No hay presentaciones, formularios 4 ni puntajes |
| `GEMINI_API_KEY` | Clasificar noticias y redactar el resumen (proveedor actual). Se crea en [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Claude si hay clave; si no, filtro por reglas y plantillas |
| `ANTHROPIC_API_KEY` | Opcional: reserva si Gemini falla, o proveedor `haiku` | Filtro por reglas y plantillas |

Se cargan con `gh secret set NOMBRE` (pide el valor) o en GitHub → Settings → Secrets and variables → Actions. Ninguno se imprime ni se guarda en archivos.

## Costo de la API

Cada corrida anota proveedor, modelo, pedidos, errores, tokens y costo en `data/ia_uso.json` (últimas 60), y Radar muestra el total de 30 días. Con Gemini (proveedor actual) se anotan los tokens pero **el costo no se calcula**: depende de tu plan en Google; si pasás a uno pago, cargá el precio de cada modelo en `ia.precios`. Con Claude Haiku 5.5 (USD 0,10 / 0,50 por millón), estimado sin medir: una corrida normal, menos de USD 0,005; el tope de 60.000 tokens pone un máximo de unos USD 0,03 por corrida; el resumen, alrededor de USD 0,001. Las primeras corridas se ponen al día de a 60 noticias.

## Aportes: núcleo y satélites

El aporte del mes se reparte en cascada (`repartirAporteTotal` en `js/motor.js`; lo usan el paso "Aportá" de Hoy, Aportar, ¿Cuánto invierto? y la columna "Acción vigente" de Cartera; el registro de la compra usa las compras que salen de ahí):

**Todo se mide con la cartera de después del aporte** (largo plazo + aporte), no con la de hoy (ronda 8.2):

1. **El núcleo toma primero** `min(aporte, objetivo × (LP + aporte) − núcleo)` ("para sostenerlo"; objetivo `peso_en_LP_objetivo`, 75%). Con los aportes de siempre y el núcleo lejos de su objetivo eso es todo el aporte, como siempre (primero el ETF más atrasado, salteando los caros).
2. **Lo que quede** va a los **satélites habilitados**, el más lejos de su objetivo primero, cada uno hasta su objetivo; lo que sobre vuelve al núcleo. Con un aporte grande hay resto aunque el núcleo hoy esté debajo de su objetivo.

Un satélite está **habilitado** solo si cumple todo: tiene `objetivo` en `objetivos_por_activo` y no tiene `recibe_aportes: false`; está abajo de su objetivo **después del aporte** (`valor / (LP + aporte)`); su regla de tope (R4, o R4B si es volátil) no está en alerta ni violada; los satélites en total (R5) tienen lugar después del aporte y el reparto no lo pasa; no es del bloque YPF (sale por dilución, R6); si tiene `riesgo_ar`, R6B está en orden y la compra no lo pasa del objetivo de R6B. Solo CEDEAR y acciones locales.

- **Mínimo por satélite**: `config.aporte_minimo_satelite_usd` (100). Si le tocara menos, esa parte va al núcleo, para no hacer órdenes chicas con comisión alta.
- **Precio**: los CEDEAR satélites usan el mismo precio justo y el mismo salteo por caro (más de 1%) que el núcleo; las acciones locales, el precio de pantalla. Unidades enteras: lo que no alcanza para una unidad queda en caja. Un satélite al que no le alcanza para una unidad no recibe (esa parte sigue a otro o al núcleo).
- **Interruptor**: `config.aportes_a_satelites` (prendido de fábrica; ⋯ → Configuración → Aportes a los satélites, que también edita el mínimo). Apagado, todo va al núcleo.
- **Los textos dicen por qué**: "El núcleo está en su objetivo (75%): USD X van al núcleo para sostenerlo y USD Y a NVDA, que está 1,2 puntos abajo del suyo." Si ningún satélite puede recibir, una línea con el motivo; en el detalle del paso de Hoy, quién no recibe y por qué.
- **Aporte grande** (más de la mitad del largo plazo): el texto agrega "Es mucho de una vez: cambia bastante los pesos de tu cartera. Revisá el reparto antes de comprar." Un satélite sin objetivo cargado se nombra una sola vez, con el enlace a Informes → Trimestral → Satélites (`sin_objetivo`, solo si hay plata para los satélites).
- **Cupones y dividendos** (la caja que se reinvierte) siguen yendo al núcleo.
- **Objetivo de cada satélite**: Informes → Trimestral → "Satélites: banda y objetivo" edita el objetivo (% de LP) y "Recibe aportes". Se guarda como evento cifrado `objetivo_activo`. La suma de los objetivos no puede pasar el objetivo de R5: si lo pasa, avisa y no guarda nada. La banda no se mueve sola con el objetivo.
- **R3 y el techo**: con el núcleo arriba del máximo del rango, R3 es solo información (no va a Hoy; se lee en Informes → Trimestral → "Todas las reglas"). No hace falta vender: si hay satélites habilitados, los aportes ya van a ellos; si no, dice qué hacer (cargar objetivos, abrir una tesis o subir el rango).

## Comprar y vender al mejor precio

- **Precio justo** de un CEDEAR = precio en EE.UU. × dólar de referencia ÷ ratio. El dólar de referencia es la mediana del dólar implícito (contado con liqui) de los 30 papeles con más volumen.
- **Prima**: cuánto más caro o barato está contra ese precio. Entre dos ETF igual de atrasados va primero el más barato. El que está **más de 1% caro se saltea** ese día, con el motivo. La banda y los ETF elegibles no cambian.
- **Precio límite**: el precio justo (o el de pantalla, si está más barato) más 1%.
- Solo se calcula con precios tomados **con Wall Street abierto y con rueda en BYMA**, de hoy o de ayer. Si no, no saltea nada ni pone límite.
- La **hora de esos precios** va al lado del precio justo y del límite. Con más de 60 minutos y la ventana abierta, sugiere actualizarlos antes de operar (`config.minutos_precio_viejo`).
- **Ventas** (paso por tope duro y ⋯ → Movimientos → Vendí): la misma lógica al revés. Límite = precio justo (o el de pantalla, si está más caro) menos 1%; si está más de 1% barato, dice que conviene esperar.
- Si el ratio que surge de los precios difiere más de 5% del oficial, pide revisarlo y no usa el precio justo.
- **Cambios de ratio**: el Action lee la lista de BYMA una vez por día. Si cambió el ratio de algo que usás, lo avisa en "Para saber" con el valor nuevo y deja de poner límite para ese papel hasta que toques **Usar el ratio nuevo** (queda en tus datos; el archivo no cambia solo). Después revisá las unidades en el broker.
- **Ventana**: con Wall Street abierto y hasta media hora antes del cierre de BYMA. Avisa feriados y medias ruedas de EE.UU. y **feriados argentinos**: sin rueda en BYMA no se opera y dice cuál es la próxima ventana. Los días "puente" tienen rueda sin liquidación (calendario de BYMA).
- **Dólares en la cuenta**: si la especie en dólares (SPYD, por ejemplo) no es más cara que en pesos, la sugiere. Al registrarla se descuentan los dólares y se suma al mismo activo.

## Riesgo

**Cartera → "% del riesgo"** y **Informes → Trimestral → Riesgo** muestran cuánto de los altibajos de la cartera de largo plazo explica cada cosa, la pérdida de un mes malo (1 de cada 20), y dos escenarios: el peor mes de cada activo a la vez y "crisis argentina" (peor mes de YPF, PAM y el dólar MEP). Sale de la volatilidad y las correlaciones de los últimos dos años. Los fondos en dólares y las ON usan una volatilidad fija, que se muestra como supuesto. Los fondos en pesos se miden con su cuotaparte pasada a dólares MEP, así cuenta el interés (sin cuotapartes, con la tasa de plazo fijo). Un ticker sin historia aparece como tal: si cotiza en EE.UU., se baja sola después de sincronizar.

## Predicciones y seguidas sin comprar (antes "carteras fantasma")

- **Editar y borrar**: cada predicción y cada seguida sin comprar tiene "Editar" y "Borrar" (y "Quitar" para un ticker). En una predicción resuelta se corrige el resultado, no la probabilidad.
- **Predicciones**: ⋯ → Anotar una predicción (o Radar → Ideas → **Abrir una tesis**, que antes de anotar muestra la espera, la pérdida máxima y la lista de control). Cuando vence, aparece en Hoy para marcar si se cumplió. **Radar → Predicciones** (y, al lado, **Seguidas sin comprar**) muestra el puntaje de Brier (0 es perfecto) y el acierto por rango de probabilidad.
- **Seguidas sin comprar** (en los datos y el código siguen llamándose `fantasmas`): "Seguir sin comprar" en Radar, o solas desde el radar de directivos. Se comparan con SPY a 1, 3, 6 y 12 meses. Su historia se baja sola después de sincronizar.
- **Satélites contra su referencia**: en el Trimestral, con **Cambiar las referencias**. Las predeterminadas están en `js/diario.js` (sin referencia propia, SPY).

## Proyección con rangos

**Informes → Proyección** (y "cuándo se podría abrir una tesis" en Radar) simulan 2.000 caminos mensuales con semilla fija: los mismos datos dan el mismo resultado.

- Cada mes entra el aporte de la proyección de siempre (promedio de los últimos cierres; si no hay, ingreso menos gasto habitual), repartido con la misma cascada que el aporte del mes (ver "Aportes: núcleo y satélites"): con el núcleo lejos de su objetivo, todo va al núcleo y primero a lo más atrasado. No se vende nada.
- Para R3, "núcleo en su objetivo", R5, R6 y "lugar para una tesis nueva": la fecha para la que ya se logró en 1, en 5 y en 9 de cada 10 caminos, y la chance antes de 12 y 24 meses. Debajo, cuánto del aporte de los primeros cinco años iría a los satélites (camino del medio).
- Patrimonio a 1, 3 y 5 años (percentiles 10, 50 y 90) con el abanico.
- **Objetivos con fecha**: se cargan ahí mismo (monto y fecha, contra el patrimonio total). Los objetivos externos que tengan monto y fecha se miden aparte, sin simulación.
- Los ETF usan el retorno de Vanguard como retorno compuesto, y la volatilidad y las correlaciones de los cierres mensuales desde 2005. ON, fondos y caja, los supuestos de abajo.
- Las **acciones sueltas** van ancladas a SPY y usan la historia diaria de dos años:
  - retorno promedio = (retorno compuesto de SPY + volatilidad de SPY² / 2) + (beta contra SPY − 1) × prima de mercado;
  - retorno compuesto (el camino del medio) = retorno promedio − volatilidad de la acción² / 2.
  - Con beta 1 y la volatilidad de SPY, la acción tiene la misma mediana que SPY; cuanto más se mueve, más abajo queda. Sin historia de precios se supone beta 1 y 35% de volatilidad.
- Los cupones de la ON salen de su valor y entran al núcleo el mes en que se pagan; al vencer, también el capital. No simula la parte del ahorro que iría a la reserva.

## Semáforo argentino, reserva en pesos y elecciones

En **Informes → Trimestral** y, en **Hoy → Para saber**, una línea solo el día que el semáforo cambia de color (y el siguiente) o, si sigue en rojo, los lunes. Lo lee del registro diario `data/semaforo.json`, así Hoy no necesita bajar el detalle.

- **Semáforo**: riesgo país, canje, brecha MEP contra oficial, e YPF y PAM contra SPY a 30 días. Toma el peor y dice cuál lo puso así. En rojo solo sugiere revisar R6B y la parte en pesos de la reserva.
- **Reserva en pesos**: mes a mes, cuánto tenía que subir el MEP para que el fondo en dólares le ganara a la tasa de plazo fijo, cuánto subió y qué rindieron tus fondos en pesos.
- **Elección 2027**: cuenta regresiva y probabilidad por candidato, ponderada por el volumen de cada mercado; avisa si dos difieren más de 10 puntos. El tablero solo lee.
- **Polymarket está prendido** (decisión del dueño, 26/11/2026). En Argentina está bloqueado por orden judicial (marzo de 2026): el sitio no abre desde acá y el dato lo lee el Action en servidores de GitHub, fuera del país; el tablero muestra solo las probabilidades. Se apaga con `elecciones.polymarket_activado: false` en `tools/mercado_config.json`. La lectura se probó solo con un ejemplo del formato, no con una respuesta real: si falla, dice "sin datos" y el resto sigue igual.

## Clima de mercado y aporte extra

- Informes → Trimestral y, con la misma regla que el semáforo (el día que cambia de lectura o los lunes si sigue "tenso"), una línea en "Para saber": sobretasa de bonos de alto riesgo, curva 10 años contra 3 meses, VIX, SPY contra su promedio de 200 ruedas y condiciones financieras (NFCI), cada uno "tranquilo", "atento" o "tenso", con su historia.
- **Calibrar umbrales**: ⋯ → Supuestos → "Proponer umbrales del semáforo y del clima con la historia". Calcula percentiles (75 y 90, editables) y completa los campos; nada cambia hasta "Guardar".
- **Aporte extra** (⋯ → Configuración), apagado de fábrica: si la reserva tiene excedente (R1) y el núcleo cae más de 15% desde su máximo, sugiere usar la mitad del excedente (los dos valores se cambian). No es un paso y nunca sugiere vender ni frenar aportes. El máximo se mide con la historia diaria disponible (desde junio de 2024).

## Supuestos

Los números que no salen de ningún dato están en `data/supuestos.json`, cada grupo con fuente y fecha. Se cambian en **⋯ → Supuestos**: quedan en tus datos cifrados y mandan sobre el archivo (hay "Volver a los originales").

| Supuesto | Valor | Fuente |
|---|---|---|
| Retorno anual de SPY, EFA, EEM, IWM | 5,8 · 6,3 · 4,7 · 5,8% | Vanguard al 30/09/2026, punto medio (verificado en su página) |
| Prima de mercado (acciones sueltas, ancladas a SPY) | 3,70% | Damodaran, 08/10/2026 |
| ON · fondos en dólares · caja · pesos | 5,29 · 4,2 · 0 · 0% | Criterio propio (ON: FRED `DGS10`; fondos: `DGS3MO`, al 30/09/2026) |
| Semáforo (amarillo y rojo) | riesgo país 800 y 1.500; canje 5 y 10%; brecha 10 y 30%; acciones −7 y −15% | Criterio propio, a confirmar |
| Clima (atento y tenso) | bonos 4 y 6; curva 0,25 y 0; VIX 20 y 30; SPY 0 y −5%; NFCI −0,25 y 0 | Criterio propio, a confirmar |
| Radar de directivos | pesos y topes; señal desde 60 puntos | Criterio propio, a calibrar |

## Sincronizar

Lo que registrás queda guardado, cifrado, en el dispositivo. Para verlo en los demás hay que darle permiso a ese dispositivo para guardar en GitHub, una sola vez:

1. ⋯ → Sincronizar → **Abrir GitHub** (el permiso ya viene armado: "Contents" y "Actions", ambos Read and write).
2. En "Repository access": "Only select repositories" → este repositorio.
3. "Generate token", copiar el texto `github_pat_…` y pegarlo en el tablero → **Probar y activar**.

Desde ahí cada cambio se sube solo. Si no hay conexión o el permiso venció (dura un año), avisa y los cambios quedan en el dispositivo hasta que se pueda.

Cómo funciona: antes de subir lee el archivo directo de la API de GitHub, lo fusiona con lo local (los eventos se unen por identificador) y sube con control de versión; si otro dispositivo guardó al mismo tiempo, reintenta. Nunca borra cambios locales antes de que GitHub confirme.

Sin permiso se puede bajar una copia cifrada (⋯ → Sincronizar → "Otra forma"), que sirve de respaldo.

**Respaldo** (⋯ → Respaldo): baja todo cifrado con la clave; se vuelve a abrir desde ahí mismo o con `tools/cripto.py descifrar`. Si se cifró con una clave anterior, pide esa frase. La copia sin cifrar queda plegada en "Bajar sin cifrar".

## Precios a horario

GitHub atrasa o saltea a veces las corridas programadas (`schedule`): en noviembre de 2026 corría una o dos de las tres por día. Por eso hay dos caminos más, y el workflow evita trabajo repetido:

- **A pedido, desde la app**: en Hoy, al lado de "precios actualizados…", **Actualizar ahora** (también en ⋯ → Fuentes y fechas). Lanza el workflow con `origen: app`, espera la corrida y lee los archivos nuevos directo de la API (sin esperar a que se publique la página). Tarda alrededor de un minuto. Usa el permiso de sincronizar, que necesita **Actions: Read and write** además de Contents: si es un permiso viejo, en GitHub → Settings → Developer settings → Fine-grained tokens → "Tablero (sincronizar)" → Edit → sumar Actions. El texto del permiso no cambia, no hay que volver a pegarlo.
- **A horario, con cron-job.org** (gratis): llama a `workflow_dispatch` con `origen: cron` de lunes a viernes a las 11:40, 14:40 y 17:40 (zona `America/Argentina/Buenos_Aires`). Si estaba configurado en el minuto 30, conviene pasarlo a 40: a las 11:30 Wall Street recién abre y la primera corrida puede quedar sin precio justo. La guía paso a paso, con los valores para copiar, está en ⋯ → Fuentes y fechas → "Que se actualicen solos a horario". Usa un permiso aparte que solo tiene **Actions: Read and write**.
  - URL: `POST https://api.github.com/repos/<usuario>/<repo>/actions/workflows/mercado.yml/dispatches`
  - Encabezados: `Accept: application/vnd.github+json`, `Authorization: Bearer <permiso>`, `X-GitHub-Api-Version: 2022-11-28`, `Content-Type: application/json`
  - Cuerpo: `{"ref":"main","inputs":{"origen":"cron"}}`. Respuesta esperada: `204`.

La corrida programada de GitHub queda como respaldo (minuto 40). Las que llegan con origen `schedule` o `cron` se saltean si `market.json` tiene menos de 40 minutos, así no se duplican commits ni alertas. Las de la app y las manuales corren siempre.

## Seguridad

- **Clave**: de la frase depende todo, porque el archivo cifrado es público. Para cambiarla: ⋯ → Seguridad → Cambiar la clave (exige frase larga, muestra la fortaleza y puede proponer una). Se recifra y se sube en el mismo paso.
- **Bloqueo** por inactividad (15 minutos por defecto) y "Bloquear ahora".
- **Olvidar este dispositivo**: borra clave, permiso y datos locales de ese navegador.
- Lo que se guarda en el dispositivo (cambios, permiso de GitHub) va cifrado con la misma clave.
- Las bibliotecas externas (Chart.js, SheetJS, pdf.js) solo se ejecutan si su huella SHA-384 coincide con la verificada en `js/ui/comun.js`. Para actualizar una versión hay que cambiar ahí la dirección y la huella.
- El extracto del banco se lee en el navegador y no se sube; lo que queda guardado va dentro de los datos cifrados.

## Alertas de precio

Los movimientos fuertes aparecen en Hoy; los críticos además llegan al teléfono por la app **ntfy** (gratuita): se instala, se toca "Suscribirse a un tema" y se pega el nombre del canal. Los umbrales y el detalle están en `docs/plan.md`.

El umbral del día es **un múltiplo de lo que cada activo suele moverse** (volatilidad de las últimas semanas): aviso 2,5 veces, crítico 4 veces; para el núcleo, además ×1,25. Tiene un **máximo de 1,5 veces el umbral fijo** (crítico: 7,5% el núcleo, 15% los satélites, 7,5% el dólar). Lo que no tiene historia (las ON, por ejemplo) usa los umbrales fijos. Los escalones acumulados y el tope duro no cambian. Cada aviso de un CEDEAR dice cuánto fue EE.UU. y cuánto el dólar implícito. Los parámetros del teléfono están en `tools/alertas.py` (`PARAMETROS`) y los de la app en los datos (`alertas.volatilidad`); el secreto `ALERTAS_CONFIG` no cambia de formato.

Después de un salto muy grande la volatilidad queda alta durante algunas semanas: ahí es donde actúa el máximo.

Cuando cambian las tenencias o la watchlist hay que rearmar la configuración privada (con los datos descifrados):

```bash
python tools/alertas_config.py privado/datos_actual.json | gh secret set ALERTAS_CONFIG
```

Pruebas del evaluador: `python tools/pruebas_alertas.py`.

## Cambios de datos a mano

En la carpeta del proyecto, con la clave:

```bash
python tools/cripto.py descifrar data/cartera.enc.json privado/datos_iniciales.json
```

Se edita `privado/datos_iniciales.json` y se vuelve a cifrar con `cifrar` (mismos argumentos, al revés). `privado/` nunca se sube. Al cifrar se conserva el *salt*, así los dispositivos que recuerdan la clave siguen abriendo.

## Cómo funciona por dentro

| Archivo | Qué hace |
|---|---|
| `js/estado.js` | Aplica el registro de eventos sobre los datos base y valúa todo en USD MEP. Puro. |
| `js/balanz.js` | Lee el reporte de Balanz: decodifica el CSV, detecta la moneda de cada lote, arma los lotes y marca los absurdos para la vista previa. Puro. |
| `js/motor.js` | `evaluarReglas`, `planificador`, `repartirAporte` (núcleo), `repartirAporteTotal` y `cascadaAporte` (núcleo y satélites), `recomendarAporte`, avisos de precio. Puros: los umbrales salen de los datos. |
| `js/finanzas.js` | Costo de lotes, XIRR, benchmark con CEDEARs, efecto canje (en porcentaje y en dólares), volatilidad reciente, historia de la cartera y rendimiento por período, plata promedio, tramos de la historia, saltos que los precios no explican, costos anuales. |
| `js/precios.js` | Precio justo y límite (compra y venta), hora y antigüedad de los precios, especie en dólares, ventana con feriados, por qué se movió un CEDEAR. Puro. |
| `js/simulacion.js` | Simulación mensual: rangos de fechas, abanico del patrimonio y objetivos; reparte el aporte con `cascadaAporte`. Puro, con semilla fija. |
| `js/argentina.js` | Semáforo, elección y reserva en pesos. Puro. |
| `js/clima.js` | Clima de mercado, caída del núcleo y aporte extra. Puro. |
| `js/supuestos.js`, `js/series.js` | Supuestos (archivo más lo tuyo) e interpolación de cuotapartes. Puros. |
| `js/riesgo.js` | Aporte de cada cosa al riesgo, mes malo y escenarios. Puro. |
| `js/diario.js` | Puntaje de las predicciones, carteras fantasma y satélites contra su referencia. Puro. |
| `js/ejemplo.js` | Cartera inventada para las pruebas públicas. |
| `js/seguimiento.js` | Qué seguir (la lista pública de tickers). Puro. |
| `js/calendario.js`, `js/noticias.js`, `js/directivos.js` | Calendario, noticias materiales y radar de directivos en la app. Puros. |
| `js/resumen.js` | Hechos, plantillas, pedido a Haiku y control del texto del resumen. Puro. |
| `js/calibrar.js` | Propuesta de umbrales por percentiles. Puro. |
| `js/extracto.js` | Lectura de extractos (tabla, CSV, texto) y categorización de gastos. Puro. |
| `js/sync.js` | Leer, fusionar y subir el archivo cifrado a GitHub; pedir precios nuevos (`actualizarMercado`). |
| `js/seguridad.js` | Fortaleza de la clave, generador de frases, guardado local cifrado, bloqueo. |
| `js/cripto.js`, `js/db.js` | WebCrypto e IndexedDB. |
| `js/hoy.js` | Qué se cuenta en Hoy además de los pasos: las tres líneas de "Para saber", cuándo mostrar el semáforo y el clima, el conteo del resumen. Puro. |
| `js/rutas.js` | Qué archivos grandes usa cada vista y los nombres viejos de las pestañas. Puro. |
| `js/informe_mes.js`, `js/cuenta.js` | Informes → Mes: lo que se muestra y la cuenta detrás de cada número (frase, comparación, partes del resultado, bloques, reglas, costos), y cómo se resuelve y se escribe una cuenta. Puros: ordenan lo que devuelven `finanzas.js` y `estado.js` (la plata promedio, los tramos y los saltos se calculan allá). |
| `js/ui/*.js` | Pantallas, menú y el paso a paso del mes (`mes.js`). `ui/informe_mes.js` dibuja Informes → Mes; `ui/comun.js` trae `explicable` (el número que abre su hoja). |
| `js/pruebas.js` | Pruebas; corren en `tests.html` y con `node tools/pruebas_node.mjs`. |
| `js/pruebas_publicas.js`, `js/pruebas_ronda2.js`, `js/pruebas_ronda3.js`, `js/pruebas_ronda4.js`, `js/pruebas_ronda5.js`, `js/pruebas_ronda6.js`, `js/pruebas_ronda7.js` | Pruebas que no usan datos privados; también corren en cada PR. La ronda 7 trae los mundos de prueba `casoReal` y `casoSalto` (también para las capturas). |
| `tools/mercado.py` | Escribe `data/market.json`, `data/insiders.json`, `data/historico.json` y `data/feriados_ar.json`. Si una fuente falla, conserva el último dato y lo marca `stale`. |
| `tools/contexto.py` | Escribe `data/argentina.json` (riesgo país, tasa, cuotapartes, elección), `data/clima.json` y `data/largo_plazo.json`, con el mismo criterio y un tope de tiempo por corrida. |
| `tools/senales.py` | Corre lo de abajo, cada parte por separado: `sec.py` (SEC y CIK), `calendario.py` (`agenda.json`), `noticias.py` (`noticias.json`), `clasificar.py` (`ia_uso.json`) y `directivos.py` (`directivos.json`). |
| `tools/estado_dia.mjs`, `tools/resumen.mjs` | Semáforo de cada día (`semaforo.json`) y resumen del sábado (`resumen.json`). |
| `data/eventos.json` | Fed, inflación de EE.UU. e INDEC, MSCI y elecciones, con fuente. A mano. |
| `tools/cedear_ratios.json` | Ratios oficiales de BYMA, con fuente y fecha. |
| `tools/grabadas/` | Respuestas grabadas y el histórico congelado para las pruebas de Python. |
| `data/calendario.json` | Cupones y amortización de la ON, por cada 1 de valor nominal. |
| `data/feriados_eeuu.json` | Feriados y medias ruedas de EE.UU. 2026 y 2027, horario de BYMA y excepciones de su calendario. |
| `data/supuestos.json` | Supuestos con fuente y fecha. |

**Eventos** (también `resumen_leido`, `referencias`, `ratio_aceptado` y `fantasma` con `senal` cuando la anota el radar): `aporte`, `compra` (con `moneda: "USD"` y `especie` si se pagó en dólares), `cobro`, `venta`, `mes` (cierre con gastos), `reglas_gasto`, `paso`, `decision`, `config`, `perfil`, `fecha_aporte`, `aporte_historico`, `importar_lotes`, `prediccion`, `prediccion_resultado`, `prediccion_editar`, `prediccion_borrar`, `fantasma`, `fantasma_editar`, `fantasma_borrar`, `supuestos`, `objetivo`, `objetivo_borrar`, `aporte_extra`, `objetivo_activo`, `retiro` (con `de`: reserva, caja o inversiones, y `descontar`) y `salto_descartado` (con `hasta`). Se aplican encima de los datos base; al sincronizar se guarda base + eventos + un valor por día (patrimonio, largo plazo, núcleo, parte en CEDEARs y acciones, MEP y contado con liqui).

Lo de funciones que se sacaron se ignora al leer y no se vuelve a guardar (`sinRetirados` en `js/estado.js`): los datos y respaldos viejos se abren igual.

**Ajustes en los datos** (todos opcionales):

| Clave | Para qué | Por defecto |
|---|---|---|
| `config.prima_maxima` | Cuánto más caro que el precio justo se acepta comprar | 0,01 |
| `config.empate_deficit` | Atrasos que difieren menos que esto cuentan como iguales | 0,001 |
| `config.papeles_liquidos` | Papeles para la mediana del dólar implícito | 30 |
| `riesgo` | `vol_fija` (`fci_usd`, `on`, `sin_serie`), `series`, `percentil`, `ventana_dias`, `sigmas_peor_mes`, `crisis` | 3% · 8% · 35%; 5%; 504; 2,33; YPF, PAM, MEP |
| `alertas.volatilidad` | `aviso`, `critico`, `grupo`, `lambda`, `min_datos`, `tope` (0: sin máximo) | 2,5; 4; núcleo 1,25; 0,94; 40; 1,5 |
| `referencias` | Con qué se compara cada satélite | ver `js/diario.js` |
| `config.minutos_precio_viejo` | Desde cuántos minutos sugiere actualizar antes de operar | 60 |
| `config.aportes_a_satelites` | Repartir el aporte con los satélites cuando el núcleo llega a su objetivo | true |
| `config.aporte_minimo_satelite_usd` | Monto mínimo por satélite (si le toca menos, va al núcleo) | 100 |
| `objetivos_por_activo.TICKER` | `objetivo` (fracción de LP), `banda`, `accion` y `recibe_aportes` (false: no recibe aportes) | — |
| `supuestos` | Lo que cambiaste de `data/supuestos.json` | vacío |
| `objetivos` | Metas de patrimonio con fecha | ninguna |
| `aporte_extra` | `activo`, `caida`, `parte` | apagado; 0,15; 0,5 |

## Mantenimiento

- **Eventos fijos** (`data/eventos.json`): sumar el 2.º semestre de 2027 del INDEC cuando lo publique, el día de la revisión de MSCI y las reuniones y fechas de 2028.
- **Modelos de Gemini** (`ia.modelos_gemini`): si se usa ese proveedor, revisar la lista de vez en cuando.
- **Ratios de CEDEARs**: cambian cuando hay splits o ajustes. El tablero avisa (`market.json` → `ratios_byma.cambios`, y `implicito.revisar_ratios` si los precios no cierran). Para actualizarlos: editar `tools/cedear_ratios.json` (ratios y fecha) con la lista de [BYMA](https://www.byma.com.ar/productos/productos-financieros/cedears).
- **Calendario de BYMA**: los feriados argentinos se bajan solos; las excepciones (`byma.excepciones` en `data/feriados_eeuu.json`) se cargan a mano cuando BYMA publica el calendario de cada año.
- **Supuestos**: revisar cada trimestre el retorno de Vanguard, la tasa y la prima en `data/supuestos.json`.
- **Marzo de 2027**: confirmar el horario de BYMA cuando EE.UU. pase al horario de verano y cargarlo en `data/feriados_eeuu.json` (hoy se asume cierre a las 17:00).
- **Antes de 2028**: sumar los feriados de EE.UU. de ese año.
- **Historia de precios**: lo que seguís y las referencias se bajan solos (`data/seguimiento.json`). `historico_extra` sigue sirviendo para sumar otra cosa.

**Fuentes de mercado** (en la app: ⋯ → Fuentes y fechas):

| Dato | Fuente |
|---|---|
| Presentaciones y formularios 4 | SEC EDGAR: `company_tickers.json`, `data.sec.gov/submissions`, `Archives` (menos de 10 pedidos por segundo, identificados con `SEC_CONTACTO`) |
| Noticias | Google News RSS por empresa, `es-419/AR` y `en-US/US` |
| Balances, ex dividendo, opciones, tamaño y precio previo | Yahoo Finance (yfinance) |
| Clasificación y resumen | API de Gemini (REST) o API de Claude (SDK `anthropic` / `@anthropic-ai/sdk`) |
| Eventos fijos | Reserva Federal (calendario del FOMC), BLS (IPC), INDEC (calendario de difusión), MSCI, Código Electoral |
| MEP, CCL, oficial | dolarapi.com `/v1/dolares` (MEP = promedio compra/venta de "bolsa") |
| CEDEARs, acciones, ON | data912.com `live/arg_cedears`, `arg_stocks`, `arg_corp` (las ON vienen cada 100 VN) |
| Cuotapartes de fondos | api.argentinadatos.com `/v1/finanzas/fci/…/ultimo` (`vcp` viene cada 1.000 cuotapartes) |
| MEP promedio por mes | api.argentinadatos.com `/v1/cotizaciones/dolares/bolsa` |
| MEP y contado con liqui de cada día | api.argentinadatos.com `/v1/cotizaciones/dolares/bolsa` y `/contadoconliqui` (punto medio): series `MEP` y `CCL` en `historico.json` |
| Dólar implícito por papel | data912.com `live/ccl`; si viene vacío (el 26/11/2026 venía vacío), se calcula con precios de data912 y ratios de BYMA. `market.json` → `implicito.ccl` |
| Precios de EE.UU. del momento | data912.com `live/usa_stocks` y `usa_adrs`; los ETF que no trae, yfinance. `market.json` → `implicito.usa` |
| Ratios de CEDEARs | BYMA, "CEDEARs Negociables en BYMA" (19/11/2026) |
| Feriados de EE.UU. y horario de BYMA | NYSE "Holidays & Trading Hours"; BYMA Comunicado 19031 |
| ETF en USD e histórico | yfinance (cierre ajustado diario) |
| Compras de directivos | OpenInsider, tabla del filtro configurado en `tools/mercado_config.json` |
| Inflación de EE.UU. | FRED, serie `CPIAUCSL` (CSV público, sin clave): rendimiento real en Informes |
| Feriados argentinos | api.argentinadatos.com `/v1/feriados/{año}` → `feriados_ar.json` |
| Lista de CEDEARs (para avisar cambios de ratio) | PDF enlazado en la página de CEDEARs de BYMA, leído con `pypdf` → `market.json` `ratios_byma` |
| Riesgo país | api.argentinadatos.com `/v1/finanzas/indices/riesgo-pais` (desde 2020) |
| Tasa de plazo fijo | api.argentinadatos.com `/v1/finanzas/tasas/depositos30Dias` (BCRA, 30 días) |
| Historia de cuotapartes | api.argentinadatos.com `/v1/finanzas/fci/{categoría}/{año}/{mes}/{día}`: un valor cerca de cada fin de mes y el de cada día desde ahora (a la fuente le faltan días) |
| Bonos de riesgo, curva, VIX, condiciones financieras | FRED `BAMLH0A0HYM2` (solo tres años), `T10Y3M`, `VIXCLS`, `NFCI` |
| ETF: cierres mensuales desde 2005 | yfinance → `largo_plazo.json` (cambia una vez por mes) |
| Elección 2027 | Kalshi `/trade-api/v2/events?series_ticker=KXARGENTINAPRES`; Polymarket `gamma-api.polymarket.com/events?slug=…` (solo desde GitHub) |
| Histórico de lo que tenés | Yahoo Finance: `data/seguimiento.json` más `historico_extra` de `tools/mercado_config.json` (solo para reconstruir la evolución de tu cartera antes de los registros diarios; si un ticker falla no frena al resto) |

## Archivos que se piden al abrir una vista

Para que abrir la app baje poco (en la copia real, unos 265 KB en lugar de unos 870 KB), `noticias.json`, `directivos.json`, `clima.json` y `argentina.json` no se piden al arrancar: se piden la primera vez que se abre una vista que los usa (`ctx.cargar` en `js/app.js`; la tabla está en `js/rutas.js`). Hoy y Aportar no usan ninguno. Cartera pide `argentina.json` (para el riesgo); Informes → Proyección, también; Informes → Trimestral, `argentina.json` y `clima.json`; Radar, `noticias.json` y `directivos.json` (y `argentina.json` al abrir la watchlist, por la simulación); ⋯ → Fuentes y fechas y ⋯ → Supuestos, los que necesitan. Con permiso de GitHub se leen directo de la API y se refrescan junto con los precios; sin permiso, de la página publicada. Mientras bajan se ve "Cargando…".

Una consecuencia: las **señales de directivos** que entran solas como carteras fantasma se anotan cuando se abre Radar (que es cuando se baja `directivos.json`), no al abrir la app.

## Probar en la computadora

```bash
python tools/servidor.py
```

y abrir http://localhost:8765. Pruebas: http://localhost:8765/tests.html o `node tools/pruebas_node.mjs` (necesita los datos descifrados en `privado/`).

Sin datos privados (lo mismo que corre GitHub Actions en cada PR, workflow `pruebas.yml`):

```bash
node tools/chequear_modulos.mjs && node tools/pruebas_publicas.mjs
python tools/pruebas_alertas.py && python tools/pruebas_mercado.py
```

En un navegador, con la cartera inventada de `js/ejemplo.js` cifrada con una clave de prueba (nada privado; necesita Playwright, no forma parte de las pruebas públicas):

```bash
NODE_PATH=$(npm root -g) node tools/humo.mjs                 # recorre las vistas, abre lo plegado y el menú, y comprueba la carga diferida
NODE_PATH=$(npm root -g) node tools/capturas.mjs docs/capturas despues   # capturas de 390 x 844 y alto de cada vista
```

`REALES=1` usa las noticias y los formularios 4 reales (públicos) en lugar de los de ejemplo, y `SIN_RESUMEN=1` quita el resumen del sábado. Las capturas de la ronda 4, antes y después, están en `docs/capturas/`; las de la ronda 6 (Informes → Mes: alto, palabras y números visibles, una hoja abierta, la vista de impresión y las comprobaciones en el navegador) salen de `NODE_PATH=$(npm root -g) node tools/capturas_ronda6.mjs docs/capturas ronda6-despues` (con `CHART_JS=<chart.umd.js 4.4.1>` dibuja los gráficos si el entorno no llega al CDN); las de la ronda 5 (`NODE_PATH=$(npm root -g) node tools/capturas_ronda5.mjs docs/capturas`, con `NUCLEO_EN_OBJETIVO=1` en `tools/sitio_ejemplo.mjs`) también. Las de la ronda 7 (la frase en dólares, la hoja del resultado, de qué estaba hecho un valor, la tabla tramo por tramo, el aviso de salto y "Saqué plata") salen de `NODE_PATH=$(npm root -g) node tools/capturas_ronda7.mjs docs/capturas <etiqueta>`; con `CASO_REAL=1` el mes sube 6% con poca plata y baja 3% con más plata después de un aporte (ganancia en porcentaje, pérdida en dólares) y con `CASO_SALTO=1` un registro baja USD 480 y otro sube USD 350 sin que los precios lo expliquen.

Las respuestas grabadas de `tools/grabadas/` que dicen `formato` se armaron a mano con el formato de la fuente (SEC `company_tickers` y 6-K, Gemini y Claude): no hubo clave ni contacto declarado para grabarlas.

El Action de mercado instala `yfinance` desde `tools/requirements.txt` (rango acotado a la versión mayor actual) y deja la versión en el registro de la corrida.

Los cambios de código van por rama y PR; a `main` solo escriben directo el Action de mercado y la sincronización de la app.

## Cómo se mide el rendimiento (Informes)

Todo en USD MEP. La comparación con SPY y con el núcleo, el gráfico en % y Trimestral usan una sola vara: **rendimiento por tiempo**. La frase de Mes y su comparación con SPY van en dólares (ver más abajo). Sin descontar inflación salvo la línea "Descontando inflación" que trae la hoja del resultado (y "Por año", solo con 365 días o más).

- **Tu cartera**: encadena la variación de un punto al siguiente descontando lo que entró (los aportes no cuentan como ganancia). Esa es la vara por tiempo; la frase de Mes usa otra cuenta, en dólares (ver "Lo que dice la frase de Mes").
  - Desde el primer registro diario: los valores guardados cada día que se abre la app (solo con precios de mercado). Un aporte cargado con fecha anterior cuenta el día en que se cargó, que es cuando aparece en los registros.
  - Antes: estimado con los lotes actuales (precio histórico del subyacente en EE.UU. escalado al valor de hoy; ON y FCI en línea recta entre costo y valor actual) más la caja estimada (aportes + cupones + dividendos + resultados de ventas − compras). Una compra sin plata cargada que la cubra es un aporte implícito. El salto entre lo estimado y el primer registro no cuenta; si supera el 5 % se avisa.
- **Lo que dice la frase de Mes** (ronda 7): los **dólares** son la suma de lo ganado en cada tramo (la ganancia en plata); el **porcentaje "de tu plata"** es esa ganancia dividida por la **plata promedio** del período (Dietz modificado: lo que valía al arrancar más cada aporte ponderado por los días que estuvo adentro; un retiro resta por los días que ya no estuvo). Así los dos tienen siempre el mismo signo. El rendimiento por tiempo (encadenado) mide otra cosa —cómo les fue a tus papeles sin importar cuándo pusiste la plata— y va en la hoja de la comparación con SPY, que es donde corresponde compararlo; puede tener el signo contrario si ganaste con poca plata y perdiste con más: la hoja del resultado lo explica con tus dos tramos que más pesan.
- **Retiros**: "Saqué plata" es un flujo negativo y cuenta igual que un aporte en todo: la historia, la ganancia, el porcentaje, el XIRR y SPY y el núcleo (que **venden** lo mismo ese día). Los bloques salen de los lotes y no cambian. Si los saldos ya bajaron (por ejemplo, desde el aviso de salto), el retiro solo explica la baja; si no, "Restarla ahora de mis saldos" la descuenta de la caja o de la reserva (los fondos, al precio del último resumen).
- **Saltos**: entre dos registros diarios seguidos se valúa lo que había en el registro anterior (los lotes) con los precios de los dos días (el histórico escalado a lo que valen hoy, con el canje), se suman la plata que entró o salió y lo cobrado, y lo que queda sin explicar es el salto si pasa de USD 100 y del 2% del valor. Un registro tomado un día **sin rueda de BYMA** (fin de semana, feriado de `data/feriados_ar.json` o excepción de BYMA) no es punta de un tramo —sus precios en pesos y su MEP son los del último día hábil y el histórico de EE.UU. sí se movió—: se compara el registro hábil anterior con el siguiente. Y dos saltos seguidos de signo contrario que juntos no pasan el umbral son un solo tramo que se compensa (los precios en pesos se pusieron al día de golpe): no se avisa ninguno; si juntos sí pasan, se avisan los dos. Límites: no modela lo que se vendió entre los dos registros ni la caja en pesos; si el aviso no corresponde, "Fue otra cosa".
- **SPY y núcleo**: simulan comprar **CEDEARs**, al cierre del primer día hábil, exactamente la plata que entró en tu cartera (aportes cargados + implícitos; un retiro vende lo mismo ese día), con dividendos reinvertidos y sin costos: precio en EE.UU. × (contado con liqui ÷ MEP) del día. En la frase de Mes, SPY va en dólares: lo que valdría menos lo que valía menos la plata que entró (con signo: un retiro resta), la misma cuenta que tu cartera.
- **Precio de tus papeles y dólar de los CEDEAR**: el canje es la diferencia entre el contado con liqui y el MEP. En Mes van **en dólares**: "Dólar de los CEDEAR" es lo que se acumula tramo por tramo (la parte del valor expuesta al canje × lo que se movió el canje, la misma cuenta de `sumarCanje`) y "Precio de tus papeles", el resto: suman exacto la ganancia. En porcentaje (en la hoja, por tiempo) "Precio de tus papeles" es el rendimiento con el canje quieto y "Dólar de los CEDEAR" es el resto. Son los dos nombres en toda la app (la barra de Mes, Trimestral y el desglose por bloque; en `finanzas.js` siguen como `activos` y `efecto_canje`). En tu cartera solo se mueven con el canje los CEDEARs y las acciones locales. Si falta el canje de un día, se usa el último anterior. La explicación vive una sola vez, en la hoja de la barra de Mes.
- **Períodos**: "Mes" y "Año" arrancan en el último punto anterior al día 1; si los datos empiezan adentro del período, la frase dice "Desde el …" en lugar de "En noviembre". "Por año" solo con un año o más. "Descontando inflación" usa el IPC de EE.UU. del último mes publicado contra el del mes de inicio.
- "Por bloque" en Mes (ronda 8) **sí sigue el período**: lo ganado en dólares por núcleo, satélites e YPF, y "reserva, caja y otros" como resto con nombre, de modo que suman el resultado de arriba. La vara de antes (ganancia sobre lo que costó, "desde la compra"; con un año o más, tasa anual) vive en **Cartera → Desde cada compra**.
- **La cuenta de la hoja del resultado**: vale hoy − valía al arrancar − plata que entró = ganó o perdió; abajo, ganó o perdió ÷ plata promedio = el porcentaje "de tu plata". Si el período cruza el día del primer registro diario, hay un renglón más, "Ajuste de tu historia": el salto entre lo estimado y lo registrado, que no cuenta como ganancia (el monto va siempre en positivo: "− Ajuste…" si resta, "+ Ajuste…" si suma). Un porcentaje que redondea a 0,0 se escribe "0,0%", sin signo y en gris, y la barra de "De dónde vino" (en dólares) no dibuja una parte que redondea a USD 0 (es lo mismo que avisa la línea "Ver" de arriba).
- Validación: con un mundo de prueba de verdad conocida (precios reales, caja exacta) los tres períodos coinciden con un cálculo independiente; las pruebas de `js/pruebas_publicas.js` fijan los casos (aporte atrasado, aporte de fin de semana, cupones y ventas, aportes implícitos).

## Ronda 8: rendimiento por período, Radar nuevo y arreglos chicos

- **Mes mide el período elegido y todo suma exacto.** El puente (**Tenías · Pusiste · Resultado · Tenés**) reemplaza a Patrimonio, Aportes y Ahorro; la tasa de ahorro pasó a Aportar. "Desde el inicio" arranca en USD 0; "Año" arranca en lo del 1/1 (o en 0 si los datos empiezan después) y, si mide lo mismo que Desde el inicio, se deshabilita con su motivo. Lo que no se puede atribuir a un bloque va a una fila con nombre, **reserva, caja y otros**.
- **SPY y el núcleo** (`benchmarksDelPeriodo`) arrancan con **tu mismo valor inicial** y reciben **tus mismos flujos** del período (un retiro vende). La frase dice cuánto habrías ganado con lo mismo en SPY y la diferencia contra tu cartera; la hoja trae dos cuentas en dólares y "Ver en porcentaje".
- **Una sola línea por revisar** ("N cosas por revisar · Revisar") junta la historia que no cierra y los saltos; no genera tareas.
- **Esta semana** (primera pantalla de Radar): de una a tres líneas, una por papel que tenés o seguís: qué pasó, qué significa (a favor, en contra o neutro; lo escribe la IA en la clasificación que ya existe) y qué hacer (**Nada**, **Revisá tu tesis**, **Tenelo en cuenta el 05/12** o **Mirá el precio**). Sin nada importante: "Nada que cambie tu plan esta semana" con la fecha. Es información: nunca genera órdenes.
- **Un hecho, una noticia**: `agrupar` junta el mismo hecho de la misma empresa en hasta 7 días; con IA manda lo que ella dice (`mismo_que`), sin IA, las reglas de `mismo_hecho`. Fechas relativas, sin la categoría "otro", dos hechos a la vista por empresa y "Ver N más", punto de nueva y "Marcar todo como leído", filtro de muy importantes. **No se subió el tope de 60 noticias por corrida ni se agregaron llamadas de IA**: lo nuevo (sentido, mismo hecho) viaja en la clasificación existente. Nada se borra de `data/sources`.
- **Aporte**: el bloque YPF no se lista como "no recibe" y un satélite caro se explica una sola vez. **Saltos**: el fondo y la renta fija en pesos y la caja en pesos se valúan con el MEP de cada registro diario, así que una baja del dólar no parece un retiro (una ON en pesos atada al dólar no cuenta como pesos).
- **Vocabulario**: "Seguidas sin comprar" (no "carteras fantasma"), "Primera compra: hasta 3% de tu largo plazo" (no "Máx. inicial"), Fuerte/Media/Débil (no el puntaje), y ningún código de regla sin su nombre ("R7 (nuevas tesis)").

Medidas (390 × 844, cartera de `js/ejemplo.js`, `tools/capturas_ronda8.mjs`; JSON en `docs/capturas/ronda8-*-medidas.json`): Mes 1,88 pantallas · 145 palabras · 22 números (meta 2,5 · 250 · 30); Radar → Tu cartera 1,94 pantallas con "Esta semana" terminando en 575 px de 844; Radar → Ideas 1,45. La prueba de `js/pruebas_ronda8.js` lee `ronda8-1-cierre-medidas.json` y falla si algo pasa de la meta.

Para probar con datos reales: abrir Mes en un mes con un retiro y otro con un aporte grande; mirar que "reserva, caja y otros" no sea grande sin motivo; con la reserva en pesos, que una baja del dólar no dispare "bajó y los precios no lo explican"; en Radar, que "Esta semana" tenga lo que esperás en una semana con balances; y en Ideas, activar "sin CEDEAR" para ver qué se está ocultando.

### Ajustes de la ronda 8 (después del PR)

- **Clasificación, una sola vez**: lo que un modelo clasificó antes de `sentido` y `mismo_que`, de los últimos 7 días, los recibe en las corridas siguientes, en los mismos pedidos y dentro del tope de 60 (primero lo nuevo, con lo que sobra el relleno). Solo completa `sentido`, `sentido_motivo` y `mismo_que`; la materialidad, la categoría y la línea que ya viste no cambian. Queda marcado con `relleno` y no se vuelve a pedir. En "Esta semana", una noticia sin `sentido` no muestra "qué significa": quedan qué pasó y qué hacer.
- **Mes, línea de reglas**: dice el problema ("núcleo debajo de su rango", "riesgo argentino arriba del techo"), no el código ni el nombre de la regla (`problemaDeRegla` en `js/informe_mes.js`).
- **Año deshabilitado**: la nota "miden lo mismo" aparece solo al tocar Año.
- **Directivos**: una sola etiqueta de fuerza por fila (Fuerte, Media o Débil); no hay un chip "Compra fuerte" aparte.

## Ronda 8.1: saltos falsos por feriados

- Caso real: el lunes 23/11/2026 fue feriado en Argentina; el registro de ese día quedó con los precios en pesos y el MEP del viernes mientras el histórico de EE.UU. se movió, y el martes los precios en pesos se pusieron al día de golpe. El detector avisó "bajó ≈ USD 434" y "subió ≈ USD 657" que eran un solo tramo (20/11 → 24/11) y se compensaban.
- **Etapa 1**: `sinRuedaByma` (`js/finanzas.js`, con `diaByma` de `js/precios.js`) saca de `saltosDeHistoria` los registros de días sin rueda; y dos saltos seguidos de signo contrario que juntos no pasan el umbral no se avisan. Lo descartado con "Fue otra cosa" sigue descartado; los avisos viejos del 23/11 y el 24/11 desaparecen solos al recalcular.
- **Etapa 2**: el aviso dice lo que mide ("Entre el 20/11 y el 24/11, tu cartera quedó USD 434 por debajo de lo que explican los precios"), con su cuenta en "Ver la cuenta"; la hoja de la comparación con SPY suma "La inflación de EE.UU. afecta igual a tu cartera y a SPY: no cambia la diferencia." Ningún resultado de Mes cambia.
- **Etapa 3**: pruebas en `js/pruebas_ronda8.js` (el feriado con los precios del viernes y la puesta al día del martes, un retiro real en día hábil, dos saltos que no se compensan, el calendario real y los textos nuevos; y una repetición con el **mercado real** del 20, 23 y 24/11/2026, guardado recortado en `tools/grabadas/mercado_feriado_23_nov_2026.json`: con los papeles de `js/ejemplo.js` el detector anterior daba −216 el 23/11 y +243 el 24/11, el nuevo no da ninguno, y un retiro de verdad de USD 600 ese martes sí aparece, en un solo tramo del 20/11 al 24/11) y capturas en `docs/capturas/ronda8-1-*` (`tools/capturas_ronda8_1.mjs`).
- Para probar con datos reales: abrir Mes de noviembre y confirmar que desaparecieron los avisos del 23/11 y el 24/11; si queda alguno, "Ver la cuenta" muestra qué parte no explican los precios.

## Ronda 8.2: el reparto del aporte mide los pesos después de aportar

- Caso real: con USD 400.000 en Aportar, todo iba al núcleo. `cascadaAporte` medía con el largo plazo de **antes** del aporte: el freno `abajo` (núcleo hoy debajo de su objetivo) mandaba todo al núcleo sin mirar el monto, y las condiciones de cada satélite ("ya está en su objetivo", alerta de R4 o R4B) y "R5 lleno" usaban `valor / LP` de hoy, así que un satélite hoy en su objetivo quedaba afuera aunque después de un aporte grande quedara muy debajo.
- **Etapa 1** (`js/motor.js`): sin el freno `abajo`; el núcleo toma `min(usd, objNúcleo × (LP + usd) − núcleo)`, y cada satélite, R5 y R6B (alerta y tope) se miden sobre `LP + usd` y el invertible de después. `estado` ("abajo" u "objetivo") queda solo para los textos: dice si el núcleo estaba debajo antes de aportar. Cada satélite recibido trae `pct` (peso de hoy, para los textos) y `pct_despues`. La proyección usa la misma función: con los datos de ejemplo las medianas no se movieron (el aporte es de USD 500 y el núcleo está lejos de su objetivo). Si R5 tiene lugar pero menos que el mínimo por satélite, el motivo de exclusión dice R5 (no "menos del mínimo").
- **Etapa 2** (textos): "Con este monto, el núcleo llega a su objetivo (75%) con USD X; USD Y van a NVDA y MELI, que quedan en su 5%; los otros USD Z vuelven al núcleo."; el satélite sin objetivo se dice una vez, con el enlace a Informes → Trimestral → Satélites (Aportar y ¿Cuánto invierto?; en Hoy, como línea del detalle); y, si el aporte pasa la mitad del largo plazo, "Es mucho de una vez…" (`MUCHO_DE_UNA_VEZ`, `mucho_de_una_vez`).
- **Etapa 3**: pruebas en `js/pruebas_ronda8.js` (etapa 11): el ejemplo de USD 400.000 con NVDA y PAMP en su 5% de después, núcleo debajo con satélites que reciben, aporte chico sin cambios, R5 lleno hoy pero no después, ningún satélite pasa su objetivo ni su alerta, y el paso del mes y la proyección reparten igual.
- **Límite que sigue igual**: la cascada reparte en dólares; las compras del núcleo (`repartirAporte`) siguen limitadas por la banda interna de cada ETF y por el salteo de los caros, así que con montos enormes parte puede quedar en caja (en el ejemplo, EFA caro: el núcleo compra poco). No se tocó.

## Ronda 8.3: registrar aportes fácil, y editar o borrar movimientos

- **Una sola regla para los números**: coma decimal y punto de miles (`aNumero` de `js/util.js`). Todo campo se precarga con `fmt` (`fmt.campo(n, dec)`, `fmt.num`), **nunca con `String()`**: `String(12.345)` daba "12.345", que se leía como 12345 y dejó mal un aporte de cuotapartes. Los campos numéricos (`entrada` de `js/ui/comun.js`) se reescriben con el formato al salir, así se ve cómo se interpretó lo escrito. Las cantidades se muestran con todos sus decimales (`fmt.cant`). Los campos de montos y cantidades usan `inputmode="decimal"`.
- **Diálogo de aporte** (`dialogoCompras`): arriba, fecha, el dólar MEP (se corrige tocándolo) y "Aportaste" en $ y en USD lado a lado (escribís en uno y el otro se calcula; el que se calcula se ve en gris). Una fila por compra: **Activo · Cantidad · Pagaste $ · Pagaste USD**. "Pagaste" es el total neto de esa compra, comisiones incluidas, como en el boleto de Balanz; el precio por unidad y los gastos se derivan (`compraDeFila` en `js/movimientos.js`: precio = total en la moneda de compra ÷ cantidad, gastos en cero). El activo es un selector con tus posiciones y **Otro…** (ticker a mano, crea la posición); **+ Agregar** suma una fila y una cantidad en 0 la saca. Abajo, el total en $ y en USD; si las compras pasan el aporte en más de 2%, una línea con los dos montos y no deja registrar. Lo mismo para **Compra desde caja** y para las **ventas** ("Cobraste"; una venta por fila, con el precio justo y el límite arriba). La moneda de cada fila sale de la sugerencia o de la posición (una especie en dólares sigue siendo una compra en dólares aunque escribas en la columna de pesos: se convierte con el MEP).
- **Editar y borrar**: ⋯ → Movimientos muestra, arriba del formulario, los últimos 10 movimientos de plata (aportes, retiros, compras, ventas, cobros y aportes viejos): fecha, tipo y monto en USD. Tocar uno abre su detalle con **Editar** (el mismo diálogo, ya completo; al guardar anula el viejo y registra el nuevo) y **Borrar** (confirma en una línea y anula).
- **Evento `anular` { ref }**: `aplicarEventos` saltea el evento `ref` y todo lo que dependa de él (`de: <id>`: el paso hecho o la decisión que se anotó con el movimiento). No se borra nada de los datos; un `anular` también se puede anular y el movimiento vuelve. `ctx.registrar` acepta `de: n` (un número) para atar un evento al que va en la posición n de la misma tanda. Al editar, el paso se vuelve a registrar atado al movimiento nuevo (si no, el paso quedaría pendiente). `datos.eventos` trae solo los eventos vigentes y `datos.eventos_anulados` cuántos se saltearon. Mes (historia, flujos, saltos) se recalcula solo porque todo sale de `cashflows_externos_usd`.
- Pruebas en `js/pruebas_ronda8.js` (etapa 12) y capturas en `docs/capturas/ronda8-3-*` (`tools/capturas_ronda8_3.mjs`, con `CON_MOVIMIENTOS=1` para tener movimientos cargados).
- Para probar con datos reales: cargar un aporte de un fondo con cantidad decimal (por ejemplo 12,345) y mirar que quede 12,345 y no 12.345; editar ese aporte, borrarlo y mirar que Mes vuelva a lo de antes.

## Ronda 8.4: precio por unidad y gastos, con el total calculado

- **Cada fila del diálogo de compras y ventas, en dos renglones** (cabe en 390 px): **Activo · Cantidad · Precio por unidad** y **Gastos · Total**. Precio y gastos van **en la moneda de la operación**, con el prefijo adentro del campo ("$" o "USD"); no hay texto que lo explique. Reemplaza lo de la 8.3 ("Pagaste $ / Pagaste USD"); el "Aportaste", el selector con "Otro…", "+ Agregar", los números con coma decimal y la lista para editar o borrar no cambiaron.
- **La moneda la define el activo**: la especie en dólares de un CEDEAR (o un activo que cotiza en dólares) va en USD; el resto, en $. Con **Otro…**, tocar el prefijo cambia entre $ y USD (los números escritos no se convierten: cambia la unidad).
- **Total**, solo lectura y al escribir: "$ 74.528,53 · USD 74,53". Compra: cantidad × precio + gastos; venta: cantidad × precio − gastos (`totalDeFila` en `js/movimientos.js`). Al pie, la suma de todas las filas en $ y en USD; el aviso de "las compras pasan el aporte" (más de 2%) sigue igual. Se precargan el precio sugerido (o el de pantalla, si se elige un activo a mano) y gastos en 0.
- **Lo que se guarda**: la compra guarda el precio por unidad **como se cargó** (en dólares si fue en dólares) y los **gastos en pesos** (`compraDeFila(f, mep)`; los gastos en USD se pasan con el MEP del diálogo): USD 0,50 con MEP 1.000 queda en gastos $ 500. La venta guarda precio y gastos en pesos (`ventaDeFila`).
- **Al editar**: el diálogo muestra el precio y los gastos guardados, con los gastos en la moneda de la operación (`filaDeCompra`, `filaDeVenta`). Un movimiento cargado con la 8.3 (gastos en 0 y precio con comisiones incluidas) se abre con ese precio y gastos en 0, y se guarda sin cambiar su total. Se sacó `pagoDeCompra`.
- Pruebas en `js/pruebas_ronda8.js` (etapa 13) y capturas en `docs/capturas/ronda8-4-*` (`tools/capturas_ronda8_4.mjs`; sirve para el antes y el después).
- Para probar con datos reales: cargar una compra de un CEDEAR en dólares con gastos en USD y mirar, en Editar, que vuelvan los mismos USD; y abrir un aporte cargado con la 8.3 y guardarlo sin tocar nada.

## Ronda 8.5: compras en dólares, con su equivalente en pesos

- **El equivalente a la vista**: en una fila en dólares, debajo del precio por unidad y de los gastos va, en chico y en gris, "≈ $ 10.629,79" (`equivalenteEnPesos` en `js/movimientos.js`). Se calcula con el MEP del diálogo y se actualiza al escribir y al corregir el MEP. En una fila en pesos, o con gastos en 0, no se muestra nada. No agrega botones ni párrafos.
- **Cambiar de moneda en cualquier CEDEAR**: el prefijo se toca en toda fila de un CEDEAR con especie en dólares (la sugerida, la que se está editando o la que surge de los precios de BYMA: `especieEnDolares`), no solo con "Otro…". Pasa de la especie en pesos a la de dólares (SPY → SPYD) y al revés, y precarga el precio de pantalla de esa especie. Las acciones locales, las ON y los fondos quedan con su moneda; con "Otro…" sigue cambiando solo la unidad. Lo cargado se guarda en la moneda elegida, como antes.
- **Qué pasa con lo escrito al cambiar** (`pasarDeMoneda`): si el precio era el precargado (o estaba vacío), se pone el de la otra especie; si lo escribiste vos, se pasa con el MEP del diálogo (10.630 $ ↔ 10,63 USD) y no se pisa. Los gastos siempre se pasan con el MEP (120 $ ↔ 0,12 USD), así el total casi no se mueve. Un CEDEAR sin especie en dólares conocida (sin precios de BYMA ni sugerencia) queda con su moneda.
- **Ventas**: la misma regla; la venta se sigue guardando en pesos con el MEP del diálogo. Al actualizar los precios desde la nota de la venta, la moneda que elegiste se queda.
- Pruebas en `js/pruebas_ronda8.js` (etapa 14) y captura en `docs/capturas/ronda8-5-*` (`tools/capturas_ronda8_5.mjs`).
- Para probar con datos reales: en un aporte, tocar el prefijo de una fila de CEDEAR que la app sugirió en pesos, mirar que pase a USD con el precio de la especie D y el "≈ $" debajo, registrar y abrir Editar: tiene que volver en dólares.

## Ronda 8.6: el CSV de Balanz reconoce los lotes en dólares

- **Cómo bajar el reporte**: en Balanz web, **Resultados del período → Posición final**, con el período terminando **hoy**, y descargar el reporte (Excel o CSV). La app lee la hoja `resultados_por_lotes_finales` (o la primera con "lotes") y estas columnas: Cantidad, Fecha, Gastos, Moneda ("Pesos" o "Dólares"), Operación, Precio de compra, Ticker, Tipo y Dolar MEP. Menú **⋯ → Excel de Balanz**.
- **Qué fallaba**: `XLSX.read` con el `ArrayBuffer` de un CSV sin BOM lo lee como windows-1252 aunque sea UTF-8: "Dólares" llegaba como "DÃ³lares", la moneda no se reconocía y todos los lotes en dólares quedaban como lotes en pesos (IWM con C1 de 1.084,70%; el fondo en dólares con +153.238% y la ON con +17.463%, por dividir su costo en USD por el MEP). Las cantidades y los valores de hoy no se veían afectados.
- **Cómo se lee ahora** (`js/balanz.js`, puro y sin DOM): un `.csv` se decodifica como UTF-8 con `TextDecoder` (con BOM o sin él; si trae caracteres de reemplazo, windows-1252) y se le pasa a XLSX como texto con `raw`, sin que infiera números ni fechas (así el punto decimal y el día no dependen de la zona horaria). La **moneda** sale de la columna Moneda sin depender de los acentos ("dólares", "usd", "u$s"); si falta o no se entiende, de "/ usd" en Operación o "Dólar" en Tipo; sin ninguna pista, pesos. Un número con un solo punto ("1.237621", "21630.19607843") es un decimal, no miles; "1.234,56" sigue la regla de la app (`numeroDeCelda`). Los gastos de Balanz vienen siempre en pesos, también en las compras en dólares (`costoLoteUSD` no cambió).
- **La vista previa avisa** antes de "Confirmar y reemplazar": una línea "N lotes en pesos y M en dólares" y, si algún lote da una comisión de más de 5% o un costo por unidad a más de 20 veces del precio de hoy (arriba o abajo), un aviso con el activo (`lotesAbsurdos`); mientras haya avisos, confirmar queda deshabilitado hasta tildar "Revisé y está bien". Un activo sin precio de hoy solo se revisa por comisión; un lote a precio 0 (dividendo en acciones) no se avisa.
- Pruebas en `js/pruebas_ronda8.js` (etapa 15) con un CSV **inventado** (mismas columnas, UTF-8 sin BOM, números falsos): lotes en pesos y en dólares, un fondo en dólares, una ON y un dividendo en acciones a precio 0, y el mismo archivo en windows-1252. No se sube nunca el CSV real ni ningún monto del dueño.
- Para probar con datos reales: importar el CSV, mirar que la vista previa diga cuántos lotes son en dólares y no avise nada, confirmar y comprobar que C1 de IWM sea del orden de 1% y que el fondo en dólares muestre un resultado de pocos puntos.

## Ronda 8.7: el reporte de Balanz registra los aportes

- **Una sola carga.** Se compra en Balanz, se importa el reporte y se confirma con un toque de dónde salió la plata. Ya no hace falta registrar el aporte a mano y después importar. **Aportar** planifica: el botón principal después del plan es **Ya compré: cargar el reporte de Balanz**; **Registrar a mano** quedó como enlace chico debajo.
- **Cómo bajar el reporte** (con las palabras de Balanz): en Balanz, **Resultados del período** → período hasta hoy y **Posición final** → descargar el CSV. Se elige en ⋯ → **Reporte de Balanz** (antes "Excel de Balanz"). El reporte no trae los depósitos, pero cada compra trae fecha, cantidad, precio, moneda, gastos, MEP del día y, en "Operación", el número de boleto ("Boleto / 13799490 / COMPRA / …") o de liquidación ("Liquidacion Nro …", en los fondos).
- **Qué compras son nuevas** (`comprasNuevas` en `js/balanz.js`, puro): una compra es nueva si su número de boleto o de liquidación no está entre los lotes que ya hay (`refDeOperacion`); sin número, si no hay un lote igual (ticker, fecha y cantidad). Un "Dividendo en acciones" (precio 0) entra como lote pero no es una compra: ni pregunta ni flujo. **Primera vez** con esta ronda (ningún lote trae número todavía): cuentan solo las compras posteriores al último aporte registrado, para no preguntar por toda la historia. Importar dos veces el mismo reporte no pregunta nada la segunda vez.
- **Una pregunta por fecha** en la vista previa, debajo de "N lotes en pesos y M en dólares": "10/12 · SPY, EFA, EEM, IWM · USD 1.250" con un selector.
  - **Plata nueva** (elegida de entrada) con "Aportaste USD" precargado con el total de esas compras y su equivalente en $ al MEP del reporte. Si depositó más, lo corrige y la diferencia queda en caja; menos que lo que compró no se acepta.
  - **De la caja**: la salida de caja por el costo de esas compras, sin flujo.
  - Si esa fecha ya estaba cargada a mano (aporte o compra con el mismo ticker, ±3 días) con otro monto, el renglón dice "Cargado a mano: USD 1.180 · reporte: USD 1.250" y las opciones son **Usar el del reporte** (elegida: anula lo de a mano y registra lo del reporte; un aporte a mano se reemplaza por un aporte y una compra desde caja, por una salida de caja) y **Dejar el de a mano**. Si el monto coincide (±1%, contra el aporte o contra el costo de sus compras), no se pregunta nada.
- **Lo que se registra** (`eventosDeImportacion`, todo atado a la importación con `de`): el `importar_lotes` de siempre; por fecha un `aporte` o una `compra` con **`en_lotes: true`**, que `aplicarEventos` trata como el de siempre pero **sin sumar lotes ni cantidades** (ya vienen del reporte): el aporte suma al flujo y mueve la caja solo por la diferencia entre lo aportado y lo comprado; los `anular` de lo cargado a mano; la decisión; y el paso "Aportá" de Hoy del mes de cada aporte (`aporte-AAAA-MM`), atado a ese aporte.
- **Anular la importación anula todo lo atado a ella.** Para eso `aplicarEventos` ahora (1) deja sin efecto un `anular` atado (`de`) a algo anulado (vuelve lo de a mano que la importación había anulado) y (2) anula en cadena lo que depende de algo anulado (el paso atado al aporte atado a la importación).
- **Se edita o se borra desde la lista de movimientos** como lo demás: el aporte o la compra figuran con su monto y sus compras; al editarlos conservan `en_lotes` (los lotes siguen siendo los del reporte).
- Los textos: "Reporte de Balanz" en el menú, el diálogo y el paso de Hoy (**Cargá el reporte de Balanz**); los pasos del diálogo son los de Balanz; "Las cantidades coinciden" y "Al confirmar se reemplazan lotes y cantidades" quedaron en una línea.
- Pruebas en `js/pruebas_ronda8.js` (etapa 16), con reportes inventados. Capturas en `docs/capturas/ronda8-7-*` (`tools/capturas_ronda8_7.mjs`; usa un CSV inventado y sirve para el antes y el después; `XLSX_JS` apunta a una copia local de la biblioteca porque el entorno de las capturas no baja la del CDN).
- Comprobado en el navegador (`tools/mes_ronda8_7.mjs`, cartera inventada en 390 × 844): el mismo aporte de USD 300 cargado a mano o desde el reporte da la **misma lista de movimientos, la misma pantalla de Mes (tenías, pusiste, resultado, tenés) y la misma Cartera**; lo único distinto es el registro de lo hecho (la importación anota su decisión y deja hecho el paso Aportá). Salida en `docs/capturas/mes-comprobaciones.json`.
- Para probar con datos reales: comprar algo en Balanz, bajar el reporte (Resultados del período → Posición final), importarlo y mirar que aparezca un renglón por fecha con lo comprado; dejar "Plata nueva" y confirmar; ⋯ → Movimientos tiene que mostrar un aporte de ese monto y Mes no tiene que cambiar contra cargarlo a mano. Importar el mismo reporte de nuevo no tiene que preguntar nada.

## Ronda 9: números claros y YPF como un papel más

El detalle y las decisiones están en `docs/ronda9.md`. Lo principal:
- **La cuenta simple.** El resultado de cualquier período es lo que tenés − lo que tenías al arrancar − lo que pusiste (los aportes cargados). Lo estimado (compras sin aporte, el salto de la historia) ya no se suma a "pusiste". Desde el inicio da lo mismo en Informes, Cartera, Contador y Trimestral. El % es sobre la plata promedio en un mes y sobre lo que tenías más lo que pusiste en un año o desde el inicio.
- **Informes → Mes:** selector ‹ mes › (del 1 al 5 abre el anterior); la cuenta en una columna (Tenías · Pusiste · Ganancia de tus inversiones · Sin explicar · Tenés); Desde el inicio con un resumen de cuatro renglones (con inflación de EE.UU.) y SPY con tus mismos aportes; Mes y Año con tu largo plazo contra SPY y el núcleo ideal.
- **YPF:** YPFD en Satélites, YM43O en Renta fija; R6 es un tope por empresa (10% del largo plazo, acciones y bonos juntos).
- **Datos:** el registro base se valúa con el MEP de mercado de su día; el registro del día solo se guarda con precios de ese día; los fondos guardan su cuotaparte.
- Pruebas con tu cartera real: `TABLERO_CLAVE=… node tools/pruebas_publicas.mjs` (usa la copia cifrada de `tools/grabadas/dia_2026_12_11/`; sin la variable se saltean).

## Ronda 10: Desde el inicio, más simple

- **Un solo %.** El gráfico en % usa la misma cuenta que "Resultado" (lo que valía ÷ lo que habías puesto hasta ese día − 1), así que su último punto es el mismo número. Antes mostraba el rendimiento por tiempo (TWR), que no coincidía. SPY y el núcleo ideal, igual, con tus aportes.
- **Vos contra SPY** es una tabla de tres renglones (valor hoy, ganancia, por año) en lugar de una frase. "Por año (XIRR)" aparece recién con un año de historia.
- Mes y Año no cambian: su gráfico en % sigue siendo el rendimiento por tiempo.

## Ronda 10.1: Rendimiento, con los tres períodos iguales

- **La pestaña "Mes" se llama "Rendimiento"** y "Año", "Este año". Los enlaces viejos siguen abriendo lo mismo.
- **Mes y Este año tienen el formato de Desde el inicio**: la misma cuenta y la misma tabla contra SPY. Ya no está la frase de arriba ("En noviembre perdiste…").
- **Contra SPY se compara la cartera entera, en dólares, en los tres.** El largo plazo sin la reserva y el núcleo ideal (antes a la vista en Mes y Año) están al tocar "Valor hoy".
- **El gráfico en % usa la cuenta de "Resultado" en los tres** y termina en ese número: un mes, sobre tu plata promedio; un año o desde el inicio, sobre lo que tenías más lo que pusiste.
- **Lo que los precios no explican** ya va dentro del Resultado, con la pregunta debajo (cargar retiro, ver la cuenta o No). Ahora también se pregunta en Desde el inicio.
- **"Este año" nunca queda muerto**: si tus datos empiezan este año, muestra lo de Desde el inicio y lo dice.

## Ronda 10.2: la misma plata, una sola vez

- **El problema:** si un aporte figura con fecha posterior a la compra que pagó (pasa con las fechas estimadas), la reconstrucción anterior al primer registro diario tomaba la compra como aporte implícito y, al llegar el aporte, lo sumaba otra vez. "Este año" mostraba un resultado mucho peor que el real y en "Por bloque" quedaba una diferencia grande en "Caja y diferencias de lo estimado". "Desde el inicio" no se veía afectado.
- **Aporte fechado antes del 1/1:** devuelve el implícito (`reconstruir` en js/finanzas.js), así no queda como caja de más.
- **Aporte fechado después:** esa parte ya está en "lo que tenías" y no se vuelve a contar en "Pusiste" ni en SPY (`aportesDelPeriodo`). La hoja de "Pusiste" lo muestra restando.
- Cambian los valores estimados anteriores al primer registro (gráfico y meses viejos) cuando había este desfase.

## Ronda 10.3: el MEP roto del 24/12/2026

- **Qué pasó:** dolarapi devolvió el MEP con puntas 1.597 / 1.928,80 y se guardó el promedio, 1.762,90. Todo lo que está en pesos (cartera, SPY y núcleo con CEDEARs) "cayó" en dólares. El CCL quedó en 1.750,05, el de la víspera.
- **Control de cada dólar** (`tools/mercado.py`): si las puntas se separan más de 5% o falta el dato, queda el último válido y se marca "sin actualizar: MEP/CCL". Nunca se reemplaza uno por el otro.
- **Aviso de canje:** si el canje se mueve más de 2 puntos en un día, aparece en "Para saber" y llega al teléfono (si las alertas están configuradas).
- **Corregir un día:** agregar la fecha a `data/correcciones.json` (`mep`, `ccl`, `fuente`). La app usa esos valores en los precios del día, en el histórico y rehace el registro diario guardado; el Action hace lo mismo al bajar datos. El registro se rehace con las proporciones en pesos y en dólares de la cartera actual.
