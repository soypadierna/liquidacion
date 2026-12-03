# Liquidación — Diseño de experiencia (02/12/2026)

Prototipo: abrir `prototipo.html` con doble clic (necesita `liq-datos.js`, `liq-app.js`, `liq-estilos.css` en la misma carpeta).
- **iPhone:** ábrelo en el teléfono, o en PC agrega `?vista=iphone` a la dirección para verlo en marco de 390 px.
- **PC:** ventana ≥ 1000 px de ancho (tres paneles + atajos).
- Botón **⋯** (arriba a la derecha): sin conexión, error al guardar, primer uso vacío, cargando, restablecer datos.
- El reparto del prototipo es una **réplica de demostración** del orden de la decisión 5. No sustituye a `motor-interes.js`. Al implementar, se usa siempre `Creditos.motor(m)`.

## 0. Respuestas tuyas y qué se hizo

| # | Tu respuesta | Diseño |
|---|---|---|
| 1 | Corregir tarjeta #3 | Fase 1 (ver §5). |
| 2 | Decisión 28 confirmada | Faltante y justificación a NOTAS del reporte, y la línea del cliente lleva «⚠». |
| 3 | Confirmar si van los dos abonos | Al abrir un cliente refinanciado hoy sale la pregunta «¿hay además otro abono?». Si dice **Sí**, el abono se **suma al Recibí** y queda **un solo pago del día** (respeta «un pago por cliente y día»). Si dice **No**, no se guarda nada. |
| 4 | Deshacer recálculo/capital solo el mismo día | Botón «↩ Quitar recálculo de hoy» (hace `pop()` del último `recalculos`/`cambiosCap` con fecha de hoy). |
| 5 | Solo indicador si supera la deuda | Aviso ámbar «supera la deuda total en ₡X». **No bloquea ni rechaza.** |
| 6 | Registrar desde la misma lista | La fila se expande **en el sitio**: monto → Guardar. Sin hoja aparte, sin cambiar de pestaña. |
| 7 | Avisar, no bloquear | «Antes de cerrar» solo muestra avisos. Copiar reporte siempre funciona. |
| 8 | Conservar `_id` al editar | Fase 1. |

### Contradicciones: lo que decidí (más conveniente para el usuario)
- **`confirm`/`prompt` (decisión 24) contra campos ≥16 px y una mano:** se reemplazan por el formulario dentro de la fila. El adelanto y la justificación aparecen solo cuando hacen falta (decisión 25).
- **Atajos Alt+N no existen en iPhone:** en iPhone todo se hace con botones. En PC los atajos se conservan y abren el mismo formulario único con el tipo preseleccionado.
- **liq-v11 ya está publicada (lo confirmaste):** no hay que esperar. Actualiza `ESTADO.md` (decía «preparada»). Sigue siendo prudente que todos los dispositivos tengan v10+.
- **Tarjeta #3:** `creditos.js` permite 3 y `index.html` reconoce 2. Se corrige a favor de 3.

### Contradicción que no resolví (necesito tu regla)
- **Faltante de interés (decisión 6 contra decisión 5):** si el interés vigente se paga primero, un pago menor al interés **nunca llega a capital**, así que «se resta de lo abonado a capital» no puede ocurrir en ese caso. El prototipo hace lo único coherente: el faltante queda como `deuda` con justificación. Dime en qué caso real se resta de capital (¿tras un recálculo?, ¿con pago grande y atrasadas?).

---

## 1. Análisis

### Fricciones (por riesgo de dinero)
Los toques son **estimados** (no tengo `index.html`). Dame el archivo y los afino.

1. **Diálogos del navegador en cadena** para adelanto y justificación; no probados en iPhone; no muestran el reparto de forma estable.
2. **Doble conteo del «Recibí»** en refinanciados; nada lo previene.
3. **Saldo, atrasadas e interés se ven después de teclear**, no antes.
4. **Siete entradas para crear crédito**, y el tipo se elige antes de ver los datos.
5. **Registro ambiguo:** varios créditos, nombres parecidos, tarjeta #3.
6. **El cliente vive en cuatro sitios** (Registro, Lista, Créditos, Pagos).
7. **La lista del día no permite registrar.**
8. **No hay deshacer** (recalcular, capital pactado, pago mal puesto).
9. **Editar un Nuevo/Refinanciado pierde `_id`** (la nube ve borrar + crear).
10. **«Faltan datos» pide todo de golpe.**
11. **Cierre sin chequeo:** nada avisa de clientes sin resultado ni faltantes sin justificar.
12. **Al editar un pago se repregunta adelanto y justificación** (error 5).

### Tareas críticas
| Tarea | Hoy (est.) | Meta | Cómo en el prototipo |
|---|---|---|---|
| Pago normal | ~8 | **3** (fila, monto, Guardar) | Fila expandida; Enter en PC |
| Pago con faltante | ~12 + 2 `prompt` | **4** | La justificación aparece sola; Guardar se activa al escribirla |
| Pago con adelanto | ~12 | **4** | El interruptor aparece solo si cambia el reparto, con el antes/después del capital |
| Quién debe hoy | 2 pestañas | **0** | «Hoy» es la pantalla de inicio |
| Reagendar | ~10 | **5** | «Reagendar…» en la fila; fecha, motivo, Guardar |
| Cliente nuevo con crédito | ~25 campos | **1 formulario** | «+ Crédito»: campos según el tipo |
| Refinanciar | ~15 | **6** | Modo «Refinanciar» en el mismo formulario; muestra deuda y entregado |
| Cancelar | ~6 | **3** | Hoja con el desglose y un botón |
| Completar existente | todo de golpe | **1 campo** | Aviso en la ficha, con «Después» |
| Recalcular interés | ~6, sin deshacer | **3** + deshacer | Hoja con interés nuevo |
| Cerrar el día | ~5 | **2** | Pestaña Día: chequeo, Copiar |

### Qué se ve antes de cobrar (dentro de la fila, sobre el monto)
Deuda para cancelar hoy (grande) · cuota de hoy (interés, y capital pactado si es `intcap`) · atrasadas con cantidad, desde cuándo y monto · faltante como deuda · próxima cuota · capital · resultado previo · selector de crédito si hay más de uno · avisos de «Faltan datos» y de pago ya existente.

### Prevención de errores de dinero
- Reparto en vivo mientras se teclea (interés / atrasadas / deuda / adelanto / capital / capital después).
- Faltante: aviso rojo y justificación obligatoria. Guardar queda desactivado hasta escribirla.
- Monto mayor que la deuda: solo aviso, sin bloqueo.
- Pago ya existente hoy: el formulario **se abre con ese pago cargado** (monto, vía, adelanto, justificación) y lo dice. Esto arregla el error 5.
- Refinanciado hoy: pregunta explícita de doble conteo.
- «Este pago cancela el crédito» en verde.
- Deshacer (toast de 7 s, botón y Ctrl+Z): última acción, hasta 20 en memoria.

### Primer uso y datos incompletos
Aviso azul con **un solo campo** (el siguiente que falta), «Guardar» o «Después». No bloquea el cobro. Un crédito nuevo de cliente existente sigue pidiendo todos sus datos (CONTEXTO §10). Primer uso sin clientes: estado vacío con «+ Crédito nuevo».

---

## 2. Mapa de pantallas

### iPhone (3 pestañas, antes 5)
- **Hoy** = Registro + Lista + Pagos. Resumen (cobrado / por cobrar), filtros (Debe hoy · Ya pagaron · Todos), filas por zona. Tocar una fila la expande con ficha + pago. Dentro: resultados rápidos, Reagendar, Cancelar crédito.
- **Clientes** = Créditos + Faltan datos. Buscar → ficha del cliente → créditos con historial reparto, Recalcular, Capital pactado, Refinanciar, Cancelar, «+ Crédito».
- **Día** = reporte + gastos + extras. Caja, «Antes de cerrar», efectivo contado, reporte, Copiar.

### PC (≥ 1000 px)
Tres paneles: **Hoy** (izquierda) · **Cobro + ficha** (centro) · **Día** (derecha, siempre visible). Barra superior `Cliente monto`.

| Atajo | Acción |
|---|---|
| `Alt+L` | Foco en la barra. `marta 6000` + `Enter` selecciona y precarga; `Enter` en el monto guarda |
| `Alt+G` / `Alt+X` | Gasto / ingreso extra |
| `Alt+1…6` | Mismo formulario de crédito con tipo y modo preseleccionados (se conserva el significado actual) |
| `Ctrl+Z` | Deshacer |
| `Esc` | Cerrar hoja |

### Se une / se elimina
- **Se unen:** Registro rápido + Lista del día + Pagos → **Hoy**. Los 7 puntos de entrada de crédito → **un formulario**.
- **Se elimina:** `confirm`/`prompt` en pagos; la distinción «Nuevo/Refinanciado/Interés…/Completar/Activar existente» como botones separados. Sigue existiendo como **modo** dentro del formulario.
- **Se conserva:** `Cliente monto` como atajo de PC; no se toca el modelo.

---

## 3. Flujos

### 3.1 Pago normal / de interés
1. Hoy → tocar la fila (el cliente con más deuda queda preseleccionado).
2. La ficha muestra deuda, cuota, atrasadas y próxima. El campo de monto ya tiene el foco.
3. Escribir el monto, o tocar «Mínimo» / «Cuota + capital» / «Cancelar».
4. El reparto se actualiza en vivo. Elegir Efectivo o SINPE.
5. Guardar → toast con Deshacer; la fila se cierra.

**Errores:** monto 0 (Guardar desactivado) · supera la deuda (aviso, se puede guardar) · ya hay pago (edición con datos cargados) · faltante (ver 3.2).

### 3.2 Pago con faltante
Igual que 3.1. Al faltar interés del día aparece «⚠ Faltan ₡X» y el campo **Justificación obligatoria**. Guardar se activa al escribirla. El pago guarda `just`. El faltante queda como deuda y sale en NOTAS del reporte con «⚠».

### 3.3 Pago con adelanto
Si el reparto cambia al adelantar, aparece «Adelantar próximas cuotas — capital X → Y». Marcado, se guarda `adelanto:true`. Si el reparto no cambia, no se pregunta (decisión 25).

### 3.4 Refinanciado hoy
Aviso «¿hay además otro abono?». Sí: el abono se suma al pago existente (Recibí) y se muestra el total del día. No: no se guarda nada.

### 3.5 Reagendar
Fila → Reagendar… → fecha (sin domingo) → motivo (lista u «Otro») → si la fecha ≥ próxima cuota, segunda justificación → Reagendar. El cliente sale de «Debe hoy» hasta esa fecha (salvo otras pendientes).
**Errores:** fecha pasada, domingo, motivo vacío, segunda justificación vacía. No se ofrece en cuotas fijas diarias.

### 3.6 Cancelar
Fila o ficha → Cancelar… → desglose (capital, deuda, vencidas, interés de la semana en curso) → «Registrar ₡X y cancelar». Se guarda un pago de hoy por ese total (suma lo ya pagado hoy) con marca de cancelado.

### 3.7 Crédito nuevo / refinanciar
«+ Crédito» → cliente (existente o nuevo) → si tiene créditos activos, **modo**: Nuevo adicional o Refinanciar uno → tipo → campos del tipo → vista previa (interés por cuota, deuda anterior, entregado) → Guardar. Los clientes con 3 créditos activos aparecen deshabilitados. **Errores:** nombre repetido, cliente nuevo sin datos, 3 créditos, primera cuota en domingo, entregado negativo (se muestra en rojo).

### 3.8 Recalcular interés / capital pactado
Ficha → botón → hoja con interés nuevo (o campo de capital) → confirmar. Hasta el fin del día: «↩ Quitar recálculo de hoy».

### 3.9 Completar cliente existente
Aviso con un campo → Guardar o Después. «Después» lo oculta en la sesión.

### 3.10 Cerrar el día
Día → revisar «Antes de cerrar» (clientes sin pago ni resultado, faltantes sin justificar, efectivo contado contra caja) → Copiar reporte. Tocar un aviso lleva a la lista.

---

## 4. Especificación de formularios

**Convención:** *real* = dato actual al que escribe, sin cambiar el modelo. El prototipo guarda los pagos dentro del crédito solo por simplicidad; en la app real siguen en `S.days[f].e`.

### 4.1 Pago (fila de Hoy / panel central)
| Campo | Tipo | Oblig. | Defecto | Validación | Ayuda | Escribe a |
|---|---|---|---|---|---|---|
| Cliente | fila elegida | sí | — | existe | — | `e[].id`, `e[].nm` |
| Crédito | selector (solo si >1) | sí | el que tiene deuda | activo | «Crédito 1 · Solo interés» | crédito al que se aplica (hoy se indica igual con varios) |
| Monto recibido | número, `inputmode=numeric`, 24 px | sí | vacío, o el pago de hoy si existe | > 0, solo dígitos | — | `e[].e` o `e[].s` |
| Vía | Efectivo / SINPE | sí | Efectivo | — | — | `e[].e` o `e[].s` |
| Adelantar | casilla, solo si cambia el reparto | no | desmarcada (o la del pago de hoy) | — | «capital X → Y» | `e[].adelanto` |
| Justificación | texto, solo con faltante | sí si falta interés del día | la del pago de hoy | no vacío | «¿Por qué no alcanzó?» | `e[].just` |
| Resultado | botones (No dio, No estaba, Prometió pago) | no | — | — | — | `days[f].res` |
| (refinanciado) otro abono | sí/no + monto | no | No | > 0 | «se suma al Recibí» | suma al `e[]` del crédito anterior |

### 4.2 Crédito (formulario único)
| Campo | Tipo | Oblig. | Defecto | Validación | Ayuda | Escribe a |
|---|---|---|---|---|---|---|
| Cliente | selector / «+ nuevo» | sí | — | máx. 3 activos | «(2/3)» | `cli` del crédito |
| Nombre | texto | sí (nuevo) | — | único | «agrega un distintivo» | `clients[].name` |
| Teléfono | tel | sí (nuevo) | — | no vacío | — | `clients[].phone` |
| Dirección | texto | sí (nuevo) | — | no vacío | — | `clients[].addr` |
| Zona | selector | sí (nuevo) | Centro | — | — | `clients[].zona` |
| Modo | selector (solo si hay activos) | sí | Nuevo | — | «Refinanciar: Solo interés · deuda ₡X» | `nue[]` o `ref[]` |
| Tipo | 3 botones | sí | Solo interés | — | — | `tipo` (`interes`/`intcap`) o crédito de cuotas fijas |
| Monto prestado | número | sí | — | > 0 | — | `base` (nuevos) / `saldoInicial` (fijas) |
| % | decimal | sí (interés) | 10 semanal / 20 mensual | > 0 | «semanal» o «mensual» | `pct` |
| Frecuencia | selector | sí | Semanal | — | — | `frecuencia` |
| Primera cuota | fecha | sí | hoy + 7 / + 14 (domingo → sábado) | no domingo | — | `primera` |
| Capital pactado | número (solo `intcap`) | no | vacío | ≥ 0 | «informativo» | `capCuota` |
| Cuota diaria | número (solo fijas) | sí | — | > 0 | — | `cuota` |
| Recibí | número (solo refinanciar) | no | vacío | ≥ 0 | reduce la deuda anterior | `pc` del refinanciado |

**Calculados y de solo lectura:** interés por cuota (`base × % ÷ 1/4/2`), deuda anterior (`cancelarMonto − Recibí`), entregado (`base − deuda`). Se muestran, no se escriben. **No se agrega `cuota`/`saldoInicial` a tipos nuevos.** Los campos `q`, `t`, `p`, `i` se siguen llenando internamente.
**Pendiente de mapear:** `modo` (`cada15`/`fijas`) y `diasFijos` no están en el prototipo; se mantienen con su valor por defecto actual.

### 4.3 Reagendar
| Campo | Tipo | Oblig. | Defecto | Validación | Escribe a |
|---|---|---|---|---|---|
| Nueva fecha | fecha | sí | hoy + 3 (sin domingo) | futura, no domingo | `S.reagendas` |
| Motivo | selector + «Otro» | sí | Compromiso de pago | «Otro» exige texto | `S.reagendas` |
| Segunda justificación | texto | solo si fecha ≥ próxima cuota | — | no vacío | `S.reagendas` |

### 4.4 Otros
- **Recalcular interés:** sin campos; confirma. Escribe `recalculos:[{fecha}]`.
- **Capital pactado:** número ≥ 0. Escribe `cambiosCap:[{fecha,valor}]`.
- **Completar dato:** un campo (teléfono o dirección). Escribe `clients[].phone` / `addr`.
- **Gasto / extra:** concepto + monto > 0. Escribe `gas[]` / `ext[]`.

---

## 5. Estados del prototipo

| Estado | Dónde verlo |
|---|---|
| Vacío (primer uso) | ⋯ → «Primer uso: sin clientes» |
| Vacío (filtro) | Hoy → «Ya pagaron» tras restablecer datos, o filtro sin resultados |
| Cargando | Al abrir, y ⋯ → «cargando» |
| Error al guardar | ⋯ → «Error al guardar»; luego intenta guardar un pago |
| Éxito | Toast tras cada guardado, con Deshacer |
| Sin conexión | ⋯ → «Sin conexión» (banner y contador de cambios por sincronizar) |
| Pago con faltante | **Marta**: 6000 · **Diego** ya tiene uno sin justificar |
| Pago con adelanto | **Jorge**: 25000 y marcar «Adelantar» |
| Crédito cancelado | **Pedro** (filtro Todos); **Carlos** (refinanciado) |
| Cliente con 3 créditos | **Lucía** |
| Monto > deuda | **Ana**: 900000 |
| Doble conteo | **Carlos** |
| Faltan datos | **Ana** |
| Reagendada | **Sofía** |

---

## 6. Plan por fases (menor riesgo → mayor)

Cada fase se entrega aparte, con respaldo previo (Exportar), `VERSION` nueva en `sw.js` y sin tocar `aplanar`/`aplicar`. **Volver atrás:** revertir el commit y subir `VERSION` a un número **nuevo**, nunca al anterior.

| Fase | Contenido | Riesgo | Criterio de aceptación |
|---|---|---|---|
| **1. Arreglos puntuales** | `splitCard` reconoce `#3`. Editar un Nuevo/Refinanciado conserva `_id` | Bajo | `Nombre #3 5000` se asigna a la tarjeta 3. Editar un crédito no genera «borrar + crear» en la nube |
| **2. Ficha previa (solo lectura)** | Mostrar deuda, atrasadas, próxima, resultado previo y reparto en vivo sobre el registro rápido actual; aviso «supera la deuda»; aviso de pago ya existente | Bajo | Nada se guarda distinto. Los números coinciden con `Creditos.reparto`/`Interes.estado` |
| **3. Sustituir `confirm`/`prompt`** | Panel con adelanto (solo si cambia) y justificación (solo con faltante); editar un pago lo abre con valores cargados; pregunta de doble conteo del Recibí | Medio | Mismo `e[]` (`adelanto`, `just`) que hoy. Funciona en iPhone sin diálogos. Editar no repregunta |
| **4. Registrar desde la lista** | Fila expandible en la lista del día con el formulario de la fase 3; resultados rápidos | Medio | Se paga sin cambiar de pestaña. El campo por fila de PC sigue funcionando |
| **5. Deshacer y cierre del día** | Snapshot en memoria de la última acción; `pop` de recálculos/capital del mismo día; chequeo antes de copiar | Medio | Deshacer devuelve exactamente el estado previo. Nada nuevo en localStorage ni en la nube |
| **6. Formulario único de crédito** | Reemplaza los 7 accesos; los atajos Alt+N apuntan a él | Alto | Todos los créditos creados coinciden campo a campo con los de los formularios actuales. Prueba de ida y vuelta `aplanar`/`aplicar` |
| **7. Navegación de 3 pestañas** | Hoy / Clientes / Día; «Faltan datos» por campo | Alto | Ninguna función actual queda sin acceso. Probado en iPhone, sin señal |

---

## 7. Riesgos y preguntas abiertas

**Riesgos**
- Reescribir pantallas que **envuelven globales** y se inyectan con `MutationObserver` (decisión 14) es frágil: conviene reemplazar por módulo, no parchear sobre `#cralta`.
- Deshacer en memoria se pierde al cerrar la app. Es intencional (no agrega dato al modelo).
- Rendimiento: el reparto en vivo llama al motor con cada tecla. Probar con el cliente de 100+ días.
- El prototipo **no prueba** iPhone real, sin señal real ni la sincronización.

**Preguntas abiertas**
1. **Faltante** (ver §0): ¿en qué caso se resta de capital?
2. **Pago mayor que la deuda:** el aviso no bloquea. ¿Qué hace el motor con el sobrante? Hoy el prototipo lo ignora; hay que ver qué hace `motor-interes.js`.
3. **Máximo 3 créditos:** ¿cuentan los cancelados? El prototipo cuenta **solo activos** (supuesto).
4. **Doble conteo:** si dices «Sí, otro abono», se suma al Recibí en un solo `e[]`. ¿Es lo que esperas en el reporte (una línea) o prefieres verlo separado?
5. **Varios créditos y un pago por día:** el modelo guarda un pago por cliente y día. ¿Cómo se indica hoy a cuál crédito va?
6. **Dónde está `splitCard`:** no tengo `index.html`. En tu archivo busca el texto `[12]` (la expresión regular que reconoce `#1`/`#2`) y cámbiala a `[123]`. Revisa también el registro masivo, que usa la misma expresión. **Pásame `index.html` y te doy el bloque exacto.**
