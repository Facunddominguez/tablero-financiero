Ronda 9 · Números claros, YPF como un papel más
Cada etapa con pruebas que usen los números de esta revisión (11/12/2026) como casos, con una copia de los datos y del mercado de ese día guardada para las pruebas (sin la clave en el repo).

Etapa 1 (datos):
- Revaluar el registro base del 05/11/2026 con el MEP de mercado de ese día (1.580,90, no 1.549,95): debe dar USD 16.404,67.
- Guardar el registro del día solo si los precios son de ese día. Al cargar un movimiento con fecha de un día que ya tiene registro, rehacer ese registro.
- Mover el aporte de USD 4.014 al 10/12 (los boletos son de ese día) y rehacer el registro del 10/12.

Etapa 2 (fórmulas de Informes):
- "Desde el inicio" y "Año": cada compra entra a lo que pagaste. Sacar la "diferencia por lo estimado" de "pusiste". Con los datos del 11/12, Desde el inicio tiene que dar −USD 213, igual que Cartera y Contador.
- El porcentaje principal es resultado ÷ lo que pusiste (o lo que tenías al arrancar más lo que pusiste). Sacar "% de tu plata" sobre la plata promedio en períodos de más de un mes.
- Trimestral → Benchmark: misma cuenta que Informes, no el rendimiento por tiempo.
- explicadoPorPrecios: valuar los fondos con su cuotaparte de cada día (guardarla en el registro diario).
- bloquesDelPeriodo: con el período en cero, los lotes del primer día son compras al costo; sumar los realizados del período a su bloque.
- inicioDelPeriodo: si el punto anterior al día 1 es estimado y hay un registro real en los primeros 5 días, arrancar ahí.

Etapa 3 (pantalla de Mes y resumen):
- Selector ‹ mes ›; del 1 al 5 abre el mes anterior.
- Arriba de Desde el inicio, un resumen de 4 renglones: Pusiste · Tenés · Resultado (USD y %) · Descontando inflación de EE.UU. (USD y %), y una línea: "Con SPY y los mismos aportes tendrías USD X".
- Mes: frase "Tus inversiones ganaron/perdieron USD X (+Y%)" y la cuenta vertical Tenías · Pusiste · Ganancia · Sin explicar · Tenés. "Sin explicar" con botones Cargar retiro / Ver cuenta / No; "No" lo pasa a la ganancia.
- Mes y Año comparan el largo plazo en % contra SPY y el núcleo ideal. Desde el inicio compara la cartera entera y aclara cuánto es reserva.
- Cartera → Desde cada compra: todo en total desde la compra (USD y %), sin mezclar con % por año.
- Núcleo y satélites siempre como % del largo plazo, en todas las pantallas.

Etapa 4 (YPF como un papel más):
- YPFD pasa a Satélites (Argentina) y YM43O a Renta fija; el grupo "Renta fija ARS" se llama "Renta fija". Sacar el grupo ypf (estado, motor, simulación, riesgo, Hoy, Cartera, Informes, Trimestral, Proyección).
- R6 pasa a límite por empresa: ninguna empresa fuera del núcleo arriba del 10% del largo plazo, sumando acciones y bonos (hoy YPF: 12,4%, alerta). "Sin compras" de YPFD e YM43O va a objetivos_por_activo.
- R5 cuenta solo los satélites (con YPFD): hoy 14,7%.
- R6B: las ON argentinas cuentan como riesgo argentino por tipo.
- Hoy: el tercer medidor pasa a Satélites contra el objetivo de R5.

Etapa 5 (resto):
- Resumen del sábado: abrir la hoja una sola vez por navegación.
- util.h no entiende "main#principal": crea una etiqueta inválida. Usar h('main', { id: 'principal' }) o agregar soporte de #id.
- Poner al día tools/humo.mjs y sumarlo a pruebas.yml.
