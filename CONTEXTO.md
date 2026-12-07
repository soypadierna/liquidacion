# Liquidación — CONTEXTO técnico (actualizado 04/12/2026)

> Léelo junto con `ESTADO.md` (qué está hecho y qué sigue) y `DECISIONES.md` (por qué). Este archivo documenta lo que HAY y las reglas de negocio. Lo marcado **[no verificado]** no se pudo comprobar con el código disponible.

## 0. Cómo trabajar con el usuario
- Español, corto y directo. Crítico y proactivo; sin soluciones "empresariales". Presupuesto cero.
- El usuario pega/reemplaza el código: entregar archivo completo (o bloque con dónde va y qué reemplaza). Pedir los archivos actuales antes de proponer código; no asumir su contenido.
- Si una regla no está clara, preguntar. **La agenda de cobros no se puede equivocar.**
- No pedir datos reales, contraseñas ni la clave secreta. Probar con datos inventados y decir qué se probó y qué no.
- Un cambio a la vez, por fases. Antes de escribir código de una fase: (1) archivos que lee y toca, (2) qué global envuelve y cómo se vuelve atrás, (3) riesgos concretos del código real, (4) preguntas (máximo 5, con propuesta). Se implementa solo con la respuesta del usuario. Si el código contradice la documentación, decirlo.
- Por cada cambio: archivo/dónde/qué reemplaza; pruebas si hay lógica nueva; confirmar que los datos nuevos se sincronizan (`aplanar`/`aplicar`) y entran al respaldo; recordar subir `VERSION` en `sw.js`; avisar si cambia `nube.js` (hay copia en el repo de respaldo); recordar exportar respaldo antes de cambios importantes y cómo volver atrás (revertir commit y subir `VERSION` a un número NUEVO, nunca al anterior).
- Entregar al final: `git add/commit/push` y qué cambiar en CONTEXTO/ESTADO/DECISIONES. No afirmar que algo está publicado sin confirmación del usuario.
- La app está en uso real: nunca romper ni perder datos.

## 1. Descripción
App web de cobros por ruta (registro rápido, clientes, créditos, lista del día, reporte para WhatsApp). La usa una sola persona (asesor), en PC y en iPhone (app instalada en pantalla de inicio). Empezó a usarla el **19/11/2026**; lo anterior está en papel.

## 2. Tecnologías
HTML/JS sin framework ni build. localStorage. Supabase (Postgres + Auth + RLS + RPC) en plan gratis. GitHub Pages (repo público, solo código). GitHub Actions para respaldo diario en un repo privado aparte. Service worker (caché primero). Node solo para pruebas (`assert`).

## 3. Arquitectura
- Estado global `S` en `index.html`: `{clients, days, altas, reagendas, zonas}`. Se guarda completo en `localStorage.liq` en cada cambio (`save()`).
- Los módulos son scripts que **envuelven funciones globales** (`render`, `saveForm`, `edit`, `form`, `calc`, `commit`, `rep`, `day`, `paint`, `load`); el orden de carga importa. Los módulos de las fases 2–7 no reescriben pantallas: se enganchan con envoltorios y `MutationObserver`, y si fallan vuelven al comportamiento anterior.
- No se guardan saldos ni atrasos: se calculan siempre del historial.
- Los módulos de cálculo (`motor.js`, `motor-interes.js`) son puros y se prueban en Node (`module.exports` si hay `module`). Los módulos nuevos separan una parte pura (probada en Node) y una parte de pantalla (solo navegador).
- **Despacho de motores:** `Creditos.motor(m)` devuelve `Interes` si `m.tipo` existe y `Motor` si no. Todo consumidor nuevo de estado/agenda/reagendar debe usarlo.
- **Interfaces entre módulos:** `window.Creditos` (`creditos.js`), `window.Ficha` (`ficha.js`, para `ficha-lista.js`), `window.Lista = { filas, texto }` (`lista.js`, para `cierre.js`).

## 4. Archivos y responsabilidad
| Archivo | Rol | Pruebas |
|---|---|---|
| `index.html` | App original: `S`, `render`, `day`, `rep` (reporte), `saveForm`, `edit`, `sug`/`paint`, `commit`, `splitCard` (reconoce `#1`–`#3`), registro rápido, formularios, pestaña Pagos (`pagos()`). `saveForm` conserva el `_id` al editar | `prueba-fase1.js` |
| `motor.js` (`window.Motor`) | Calendario y agenda de créditos de **cuotas fijas** | `prueba-motor.js`: 14 |
| `motor-interes.js` (`window.Interes`) | Motor de tipos `interes` e `intcap` | `prueba-interes.js`: 23 |
| `creditos.js` (`window.Creditos`) | Pestaña Créditos, "Faltan datos" (alta), historial, `delCliente`, `situacion`; expone `delCliente, situacion, conCredito, motor, reparto, repartoTexto`; recalcular interés y capital pactado (`registroInteres` busca en alta, `nue` y `ref`); `rep` envuelto (reparto en el reporte) | ninguna del usuario |
| `creditos-interes.js` | Formularios de tipos nuevos: Nuevo (Alt+3/4), Refinanciado (Alt+5/6), completar existente (botón "Interés…"), `commit` envuelto con diálogos de pago (**ya no se usan para pagos de tipos nuevos desde la fase 3; quedan como respaldo**) | `prueba-form-interes.js`: 11; `prueba-existente-interes.js`: 18 |
| `lista.js` | Lista del día, zonas, orden, resultados, reagendas, notas; usa `Creditos.motor`; expone `window.Lista = { filas, texto }` | ninguna |
| `ficha.js` (`window.Ficha`) | Ficha previa de cobro en el registro rápido (solo lectura) y panel de pago de tipos nuevos: adelanto solo si cambia el reparto, justificación solo con faltante, "supera la deuda" con segundo toque, pregunta del Recibí del refinanciado. Envuelve `paint`, `render`, `commit` | `prueba-ficha.js`, `prueba-fase3.js` |
| `ficha-lista.js` | Fila expandible en la lista del día: ficha + campo `5`, `s3`, `5 s3`, `c`, `x`, `a` + "Mínimo"/"Cancelar" + resultados rápidos (reutiliza `window.Ficha`) | `prueba-fase4.js` |
| `deshacer.js` | Deshacer en memoria (máx. 20, aviso de 7 s, Ctrl+Z) y botones "↩ Quitar recálculo / cambio de capital de hoy". Envuelve `render` y `load` | `prueba-fase5.js` |
| `cierre.js` | "Antes de cerrar" sobre el reporte: avisos (sin pago ni resultado, faltantes sin justificar, pagos que superan la deuda, efectivo contado contra caja). Solo avisos | `prueba-fase5.js` |
| `credito-form.js` | Formulario único de crédito (Nuevo/Refinanciado, 3 tipos). Llena un formulario oculto y llama al `saveForm` de siempre; atajos Alt+1…6; esconde los 6 botones viejos | `prueba-fase6.js`, `prueba-fase6-vm.js` |
| `navegacion.js` | 3 pestañas (Hoy / Clientes / Día): muestra y esconde los contenedores y secciones existentes y pulsa el botón de pestaña de siempre | `prueba-fase7.js` |
| `faltan.js` | "Faltan datos" por campo (teléfono, dirección, ruta) en los dos paneles de cobro | `prueba-fase7.js` |
| `config.js` | URL y clave publicable de Supabase | — |
| `nube.js` (`window.Nube`) | Sincronización, `aplanar`/`aplicar`, hash, conflictos. **Sin cambios desde la fase 4** | ninguna automática |
| `sw.js` | Caché primero; `VERSION` y `ARCHIVOS` | — |
| `supabase.sql` | Tabla `registros`, RLS por usuario, función `guardar` (lote atómico con control de versión) | revisado a mano |
| Repo privado | `.github/workflows/respaldo.yml` (cron 04:17 UTC diario + manual), `respaldar.js`, **copia de `nube.js`**, `respaldos/liquidacion-FECHA.json` | corrida en verde (reportado) |

Las pruebas de las fases 2–7 se entregaron con datos inventados; solo `prueba-fase1.js` tiene resultado reportado por el usuario. Ninguna prueba cubre pantallas reales.

## 5. Orden de carga
`motor.js, motor-interes.js, creditos.js, creditos-interes.js, lista.js, ficha.js, ficha-lista.js, deshacer.js, cierre.js, credito-form.js, navegacion.js, faltan.js, config.js, nube.js`.
- `motor-interes.js` después de `motor.js`; `creditos-interes.js` después de `creditos.js` y `motor-interes.js`; `lista.js` después de ambos.
- `ficha.js` después de `lista.js`; `ficha-lista.js` después de `ficha.js`; `cierre.js` necesita `window.Lista`; `credito-form.js` necesita `saveForm`/`calc` ya envueltos; `navegacion.js` necesita los botones de pestaña de `creditos.js` y `lista.js`.
- `sw.js`: un archivo nuevo se agrega a `ARCHIVOS` solo cuando ya está subido (si no, el SW falla al instalar).

## 6. Modelo de datos
- **Cliente** (`S.clients[]`): `id, name, card ('' | '1'|'2'|'3'), route, phone, addr, loc, inactivo, zona, orden`. Cada tarjeta es un registro independiente. No hay nombres iguales (se exige distintivo). `zona` también se escribe al crear un cliente nuevo con el formulario único (opcional); `phone`, `addr` y `route` se completan con "Faltan datos" por campo.
- **Día** (`S.days[YYYY-MM-DD]`): `{base, km, e[], ref[], nue[], gas[], ext[], notas, res?}`.
  - `e[]` pagos: `{id (cliente), nm, e (efectivo), s (SINPE), k:'p'|'x'|'a', c (1=cancela)}` — **un solo registro por cliente y día**. En créditos de tipo nuevo pueden llevar `adelanto:true` y `just:'texto'`.
  - `ref[]` refinanciados y `nue[]` nuevos: con `_id`; si traen `cr:{id, cli}` generan crédito. Los de tipo nuevo agregan `tipo, pct, fr, cap`, y opcionales `recalculos:[{fecha}]` y `cambiosCap:[{fecha,valor}]`; además `pc, df, jr`. Los campos `q`, `t`, `p`, `i` se llenan por compatibilidad con el formulario base y no los usa el motor nuevo. **El "Recibí" de un refinanciado vive en `ref[].rc` (`{m,e,s}`), no en `e[]`.**
  - `res`: resultados de la lista ("no dio", etc.); solo historial.
- **Créditos**: derivan de `S.altas[]` + registros `nue`/`ref` con `cr` (`Creditos.delCliente`).
  - Normales: `{id, cli, desde, cuota, saldoInicial, ...}` (ver `motor.js`).
  - Nuevos: `{id, cli, desde, tipo:'interes'|'intcap', frecuencia:'semanal'|'quincenal', modo:'cada15'|'fijas', diasFijos[], base, pct, primera, capCuota, recalculos:[{fecha}], cambiosCap:[{fecha,valor}]}`. **No llevan** `cuota`/`saldoInicial`: ponerlos produciría atrasos falsos silenciosos.
- **Reagendas**: `S.reagendas` (`credito` = id del crédito). **Zonas**: `S.zonas`.
- Motor nuevo — crédito: `{tipo, frecuencia, modo, diasFijos, base, pct, primera, capCuota, cambiosCap, fechas, pagos, reagendas, recalculos, cierre}`; pago: `{fecha, monto, c, just, adelanto}`. `estado()` devuelve cuotas, cierre, aplicados (reparto por pago), `capital, deuda, saldo, cuotaMinima, pactado`. API: `calendario, estado, agenda, reagendar, previsualizar, cancelarMonto, pactado, interesInicial, nota`.
- Las fases 1–7 **no agregaron campos ni tipos de dato** al modelo.

## 7. localStorage
`liq` (estado), `liq_nube` (copia de lo sincronizado, para detectar cambios), `liq_sesion` (sesión Supabase), `liq_antes_creditos` (copia completa que crea `creditos.js` antes de unir repetidos), `liq_interes` (flag antiguo de pruebas: ya no se lee; puede quedar guardado sin efecto). Cuota ~5 MB: si se llena, `save()` lanza error y deja de guardar. **[riesgo no medido]** El deshacer, el efectivo contado y los "Después" de "Faltan datos" viven solo en memoria.

## 8. Supabase y sincronización
- `Nube.aplanar(S)` parte los datos en registros: `cliente|`, `alta|`, `reagenda|`, `zonas|`, `dia|fecha|base/km/notas`, `e|fecha|id`, `res|`, `ref|nue|gas|ext|fecha|_id`. `aplicar` hace lo inverso. **Un tipo de dato nuevo debe agregarse a ambos o no se sincroniza ni se respalda.** Campos nuevos dentro de `alta`/`e`/`nue`/`ref` viajan solos porque se guarda el objeto completo.
- Sincroniza cada 30 s y refresca pendientes cada 3 s. Hash/canon para detectar cambios. Se pausa si hay formulario abierto: `editando()` mira `.f:not(.hide), #lform:not(.hide), #cralta:not(.hide)`. `credito-form.js` agrega un `div.f` oculto mientras su formulario está abierto; `navegacion.js` cierra los formularios abiertos al cambiar de vista (con confirmación si tienen texto).
- Un deshacer es una edición más: la nube sube las diferencias normales. Lo que llega de la nube vacía la pila de deshacer.
- Escritura por RPC `guardar()` (lote atómico con versión). RLS por usuario verificada (revisión de `supabase.sql`). Conflicto: una sola elección para todo lo conflictivo.
- Pendiente del usuario: desactivar registro público en Supabase.
- Clave secreta solo en secretos de GitHub Actions.

## 9. Respaldos y restauración
- Diario automático (workflow verde, reportado por el usuario). `respaldar.js` usa la copia de `nube.js` del repo privado: si cambia el formato o `nube.js`, **actualizar esa copia** (si no, falla en rojo en vez de guardar incompleto). Ninguna fase desde la 3c tocó `nube.js`.
- Restauración en perfil limpio: el usuario reportó que salió bien, sin detalles. No se ha repetido con los datos actuales.
- Respaldo manual: botón Exportar (JSON completo). "Importar" **reemplaza todo**; con la nube activa lo ausente se borraría.
- Volver atrás una publicación: revertir commit + `VERSION` nuevo.

## 10. Reglas de negocio generales
- Se cobra lunes a sábado (incluye festivos). Fecha en domingo → sábado (el asesor puede cambiarla); los diarios saltan el domingo.
- Máximo 3 créditos por cliente (los tipos nuevos cuentan); con varios hay que indicar cuál (nombre + `#tarjeta`). Cuentan las tarjetas con crédito abierto; una tarjeta con crédito cancelado se reutiliza.
- "a" (Andrés) solo asigna responsabilidad: no es pago. "x"/no registrar no justifica: sigue saliendo. Días sin abrir la app cuentan como atraso.
- Sale de la agenda con "c" o saldo 0.
- Clientes nuevos: todos los datos desde el inicio. Existentes: se completan poco a poco ("Faltan datos": sin datos de crédito → alta; sin teléfono/dirección/ruta → aviso de un campo).
- Para créditos nuevos de clientes existentes se piden **todos** los datos como en uno nuevo.
- **Cliente que canceló y vuelve:** se registra como Nuevo en su misma tarjeta (no como Refinanciado). El crédito anterior queda "Cancelado"/"Pagado" y el pago del día de la nueva fecha va al nuevo.

## 11. Tipos de crédito
### Cuotas fijas (actuales, `motor.js`)
- Diario, semanal (día fijo), quincenal (cada 15 días o fechas fijas; si el mes no tiene el día, el último). Primera cuota: diario al día siguiente, semanal a una semana. Última cuota = saldo restante.
- Abono < cuota: cuota "cumplida pero no completa"; no es atraso ni reagendable. El resto se paga o se pone a paz y salvo al cancelar/refinanciar.
- Un pago completa: cuota del día → atrasadas desde la más reciente → futuras; sobrante = abono. Pago adelantado cubre futuras y el cliente igual sale en esas fechas. Saldo después del plazo: sale a diario "plazo vencido".
### A) Solo interés (`interes`)
- Interés semanal = capital × % (≈10, varía por cliente) = cuota mínima. Sin plazo; termina con capital 0 (cierre `cancelo` automático, sin `c`).
- **Orden de un pago:** 1) interés vigente (cuota del día; entre cobros, la cuota en curso); 2) pendientes: deuda por faltante, luego atrasadas de la más antigua; 3) adelanto (solo si `pago.adelanto`: primero capital pactado, luego próximas cuotas); 4) capital.
- Pago 150 con interés 100 → 100 interés + 50 capital. Interés fijo hasta recalcular o refinanciar.
- Si no alcanza el interés vigente: si la cuota vence ese día, el faltante se resta de lo abonado a capital y exige justificación; si no hay capital abonado queda como `deuda`. **La regla (decisión 6 contra decisión 5) sigue sin resolver; el código hace lo que dice el motor.** Una atrasada parcial sigue pendiente/atrasada y no es reagendable.
- Recalcular (botón "Recalcular interés" en Créditos): lo pide el asesor, sin mover dinero, rige desde la siguiente cuota sin abono; se procesa después de los pagos de ese día. No es refinanciación. Se puede quitar el de hoy ("↩ Quitar recálculo de hoy").
- Cancelar = capital + deuda + intereses vencidos + interés completo de la semana en curso (`Interes.cancelarMonto`). Sin interés futuro.
- **Refinanciar:** deuda = `cancelarMonto` − "Recibí"; entregado = base nueva − deuda. Se puede disminuir con "Recibí". El crédito nuevo puede ser de cualquier tipo.
### B) Interés + capital (`intcap`)
- Interés = base × % mensual (≈20) ÷ 4 (semanal) o ÷ 2 (quincenal); fijo hasta refinanciar (es la cuota mínima). `capCuota` (capital pactado por cuota) es informativo y se cambia con "Capital pactado…" (`cambiosCap`); no es refinanciación. No admite recálculos. Se puede quitar el cambio de hoy.
- Mismo orden de pago y misma regla de faltante/adelanto que A.
- Sin número fijo de cuotas. Refinanciar: igual que A.
### Para ambos
- Cada abono se reparte interés/capital y la pantalla lo muestra **antes de guardar**: ficha previa y reparto en vivo (registro rápido y fila de la lista). El adelanto solo se ofrece si cambia el reparto; la justificación solo se pide con faltante del día. **Sin diálogos del navegador para pagos.**
- Pago mayor que la deuda total: aviso y segundo toque ("Guardar de todos modos"); no bloquea. El motor descarta el sobrante (no baja capital) pero el pago completo entra a caja y al reporte.
- Abonos históricos (antes del 19/11 o ya cargados) son **pagos comunes** en `S.days[fecha].e`: afectan caja y reporte de su día. Sin comparación "con y sin".
- Los resultados de la lista no van al reporte de WhatsApp.

## 12. Pagos, atrasos, refinanciaciones, reagendas
- Atraso = cuota con fecha < hoy no cubierta, calculado del historial. En tipos nuevos una atrasada parcial cuenta como atrasada.
- Refinanciado: el día del refinanciado los pagos van al crédito anterior; el nuevo recibe pagos desde el día siguiente. El "Recibí" (`ref.rc`) se suma como pago al crédito anterior y **no** debe registrarse además en el registro rápido: al escribir un monto para un cliente refinanciado hoy, el panel pregunta si es un abono adicional. "Sí" crea un `e[]` normal del crédito anterior (reemplaza el de hoy si existe); "No" no guarda nada. La caja suma ambos. Entregado = base nueva − deuda − multas.
- Reagendas (semanal/quincenal, también tipos nuevos): varios clientes a la vez; motivo de lista u "otro"; fecha exacta; solo se mueve la cuota elegida; si la fecha ≥ próxima cuota exige segunda justificación; desaparece hasta la nueva fecha (salvo otras pendientes); si incumple vuelve a salir a diario. Nota del día: nombre, tipo (compromiso de pago, plazo de pago, prórroga) y solo la próxima fecha.

## 13. Reportes
- Reporte WhatsApp (`rep`): totales y caja final del día. Para pagos de tipos nuevos la línea lleva `[int X · cap Y]` (y `adelanto Z` si hubo), "CANCELÓ" sale automático al llegar a capital 0, y el faltante con su justificación va a NOTAS (decisión 28, confirmada).
- "Antes de cerrar" (`cierre.js`), solo avisos, sobre el botón Copiar: clientes de la lista sin pago ni resultado (sin contar "Faltan datos"), faltantes sin justificar, pagos que superan la deuda, diferencia contra el efectivo contado (no se guarda). Copiar siempre funciona.
- Pestaña Pagos y lista del día muestran el reparto de los pagos de tipos nuevos.
- Base del día: el usuario decidió base en 0 en días nuevos (`base: ''`) — publicado: **[no verificado]**.
- Lista del día: por ruta, copiable; formato fecha, base, `— Zona —`, `- [x] Nombre (resultado)`, gastos al final; atrasados con cuántas cuotas y desde cuándo.

## 14. PC, iPhone y sin conexión
- PC e iPhone (app instalada). Campos ≥16 px en iPhone para evitar zoom; objetivos táctiles ≥44 px. Sin conexión: SW caché primero; Supabase nunca se cachea. **No probados en detalle**: modo sin señal, iPhone, botones de copiar, sincronización tras trabajar offline (el usuario confirmó "probado" por fase, sin detalle).
- **Navegación:** 3 pestañas — **Hoy** (registro rápido + lista del día), **Clientes** (Créditos, "Faltan datos" de crédito, registro masivo, Pagos por cliente), **Día** (base/km, refinanciados y nuevos del día, gastos, extras, notas, reporte y cierre). Barra inferior en pantalla angosta, arriba en PC. Las pestañas viejas siguen en el DOM, escondidas, y se manejan por clic.
- Atajos de PC: Alt+L (Hoy + registro rápido), Alt+G / Alt+X (Día + gasto / extra), Alt+1 Refinanciado de cuotas fijas, Alt+2 Nuevo de cuotas fijas, Alt+3 Nuevo solo interés, Alt+4 Nuevo interés + capital, Alt+5 Refinanciado a solo interés, Alt+6 Refinanciado a interés + capital (todos abren el formulario único de crédito con tipo y operación preseleccionados), Ctrl+Z deshacer (fuera de los campos de texto). En iPhone se usan los botones.
- Los pagos ya no usan diálogos del navegador. Los formularios de crédito conservan algunos (`confirm` de entregado distinto del calculado, etc.).

## 15. Restricciones que NO deben modificarse
- No guardar saldos/atrasos. Un pago por cliente y día. No agregar `cuota`/`saldoInicial` a créditos de tipos nuevos.
- Todo tipo de dato nuevo → `aplanar`/`aplicar` y respaldo. Cambiar `nube.js` → actualizar copia del repo de respaldo.
- Subir `VERSION` en cada publicación; archivo nuevo a `ARCHIVOS` solo si ya está subido.
- Clave secreta solo en GitHub Secrets. No reescribir las reglas de pago sin preguntar.
- Los abonos cargados nunca sobrescriben un día con pago: todo o nada.
- Todo consumidor de estado/agenda/reagendar de un crédito pasa por `Creditos.motor(m)`.
- Los módulos nuevos no mueven nodos del DOM de otros módulos (usan eventos delegados en sus contenedores): solo muestran y esconden.
- No dejar formularios abiertos ocultos: `editando()` pausaría la sincronización sin que se note.

## 16. Riesgos conocidos
- Rendimiento (sospecha, no medido): `pendientes()` copia y hashea todo cada 3 s; `save()` serializa todo por tecla; `reparto()`, `conTipo()` y `delCliente` recalculan en cada render; el panel de cobro calcula el reparto dos veces por tecla; el deshacer serializa los datos tras cada acción; el cierre calcula `Lista.filas()`.
- Cuota de localStorage.
- Sobrante de pago en créditos normales: regla por confirmar (futuras primero, parcial anterior al final).
- "Borrar datos" no elimina pagos ya cargados → repetir una carga de prueba da días ocupados.
- Dispositivos con código viejo (SW sin actualizar) no entienden los créditos de tipo nuevo: actualizar todos antes de usarlos con datos reales.
- `credito-form.js` acepta solas dos confirmaciones del código viejo por coincidencia de texto ("Ya existe «X»…" y "¿Es correcto?"); si `creditos.js` cambia esos textos, vuelve el diálogo (falla seguro).
- El deshacer solo cubre lo que cambia los datos; no revierte base/km/notas ni lo que llega de la nube.
- Una pestaña vieja abierta o varias pestañas a la vez pisan datos (nube.js avisa).

## 17. Limitaciones actuales
- `Entregado` no se recalcula si se corrige un pago anterior.
- Crear créditos/clientes offline en dos equipos puede romper el máximo o duplicar nombres.
- Una tarjeta adicional (crédito nuevo de un cliente existente) no hereda su zona.
- "Interés…", "Completar" y "Activar existente" (migración con abonos históricos y atrasadas) siguen como formularios aparte; editar un Nuevo/Refinanciado (chip) sigue con el formulario viejo.
- Resultados de la lista en el historial Pagos: no existen aún.
- No existen: ficha de cliente, resumen "Cobrado / Por cobrar", filtros "Debe hoy / Ya pagaron / Todos", diseño de tres paneles en PC, banners de sin conexión / error al guardar.
- Ninguna prueba automática cubre pantallas reales; las pruebas del agente usaron DOM simulado y datos inventados.

### Fase 9 (tema, navegación, avisos, rejilla, ficha)
- **Archivos nuevos:** `tema.css` (variables --bg --card --fg --mut --bd --ac --ok --mal --av, modo oscuro, campos 16 px, botones 44 px), `resumen.js` (`#rs-res`: Cobrado / Por cobrar hoy y filtros), `avisos.js` (`#avisos`; `#av-uso` en `#cierre`), `ficha-cliente.js` (tarjeta en `#crl`).
- **Orden de carga (parcial):** … `credito-form.js`, `navegacion.js`, `faltan.js`, `ficha-cliente.js`, `resumen.js`, `avisos.js`, `config.js`, `nube.js`. En `sw.js` va todo en `ARCHIVOS`; `VERSION` actual `liq-v32`.
- **Navegación:** vistas Hoy / Clientes / Día con `#nv-bar`; barra inferior en <1000 px, en cabecera en ≥1000 px. ≥1200 px: `body.nv-rejilla` (grilla de tres paneles); `--nv-top` lo publica `avisos.js`.
- **Reglas de reporte:** «Cobrado hoy» no incluye lo faltante; «Por cobrar hoy» excluye la deuda por faltante. El sobrante lo descarta el motor, pero el pago entra completo a la caja.
- **Almacenamiento:** `save()` avisa `liq-no-guardado` / `liq-guardado`. Avisos en 1,5 M y 2,2 M de caracteres (tope conservador 2,5 M). Medido: ≈178 mil en total, ~13 mil por día en una muestra.
- **Rendimiento medido:** ~150 clientes / 64 días sin problema; WebKit sin problema hasta 300 clientes / 1 año. Lo más pesado: `Interes.estado`.
- **Pruebas:** `npm test` (Playwright, `pruebas-e2e/`), `npm run rendimiento` (@rendimiento); WebKit iPhone es emulación, no iPhone real; reloj falso, datos inventados e invariantes. `app.spec.js` corre a 1100 px; `rejilla.spec.js` prueba la grilla; `ficha-cliente.spec.js` siembra datos y bloquea la red externa.

## Anexo: rediseño por fases
`DISENO.md` (02/12/2026) quedó implementado en sus 7 fases (ver `ESTADO.md`). Lo que el diseño pedía y no se hizo está en la sección 17 y en los pendientes de `ESTADO.md`. Sus preguntas abiertas: §7.2 (sobrante) → el motor lo descarta, entra a caja; §7.3 (máximo 3 créditos) → cuentan los abiertos; §7.4 (doble conteo) → `e[]` normal al crédito anterior; §7.5 (varios créditos) → nombre + `#tarjeta`; §7.1 (faltante) sigue abierta.