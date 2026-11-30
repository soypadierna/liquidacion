# Liquidación — CONTEXTO técnico (actualizado 30/11/2026)

> Léelo junto con `ESTADO.md` (qué está hecho y qué sigue) y `DECISIONES.md` (por qué). Este archivo documenta lo que HAY y las reglas de negocio. Lo marcado **[no verificado]** no se pudo comprobar con el código disponible.

## 0. Cómo trabajar con el usuario

- Español, corto y directo. Crítico y proactivo; sin soluciones "empresariales". Presupuesto cero.
- El usuario pega/reemplaza el código: entregar archivo completo (o bloque con dónde va y qué reemplaza). Pedir los archivos actuales antes de proponer código; no asumir su contenido.
- Si una regla no está clara, preguntar. **La agenda de cobros no se puede equivocar.**
- No pedir datos reales, contraseñas ni la clave secreta. Probar con datos inventados y decir qué se probó y qué no.
- Un cambio a la vez. Por cada cambio: archivo/dónde/qué reemplaza; pruebas si hay lógica nueva; confirmar que los datos nuevos se sincronizan (`aplanar`/`aplicar`) y entran al respaldo; recordar subir `VERSION` en `sw.js`; avisar si cambia `nube.js` (hay copia en el repo de respaldo); explicar cómo exportar respaldo completo (el usuario lo hace y lo guarda; no pedírselo) y cómo volver atrás (revertir commit y subir `VERSION` a un número NUEVO, nunca al anterior).
- La app está en uso real: nunca romper ni perder datos.

## 1. Descripción

App web de cobros por ruta (registro rápido, clientes, créditos, lista del día, reporte para WhatsApp). La usa una sola persona (asesor), en PC y en iPhone (app instalada en pantalla de inicio). Empezó a usarla el **19/11/2026**; lo anterior está en papel.

## 2. Tecnologías

HTML/JS sin framework ni build. localStorage. Supabase (Postgres + Auth + RLS + RPC) en plan gratis. GitHub Pages (repo público, solo código). GitHub Actions para respaldo diario en un repo privado aparte. Service worker (caché primero). Node solo para pruebas (`assert`).

## 3. Arquitectura

- Estado global `S` en `index.html`: `{clients, days, altas, reagendas, zonas}`. Se guarda completo en `localStorage.liq` en cada cambio (`save()`).
- Los módulos son scripts que **envuelven funciones globales** (`render`, `saveForm`, `edit`, `rep`, `day`); el orden de carga importa.
- No se guardan saldos ni atrasos: se calculan siempre del historial.
- Los módulos de cálculo (`motor.js`, `motor-interes.js`) son puros y se prueban en Node (`module.exports` si hay `module`).

## 4. Archivos y responsabilidad

| Archivo | Rol | Pruebas |
|---|---|---|
| `index.html` | App original: `S`, `render`, `day`, `rep` (reporte), `saveForm`, `edit`, `sug`, `splitCard`, registro rápido, formularios | ninguna automática |
| `motor.js` (`window.Motor`) | Calendario y agenda de créditos de **cuotas fijas** | `prueba-motor.js`: 14 |
| `motor-interes.js` (`window.Interes`) | Motor de tipos `interes` e `intcap` | `prueba-interes.js`: 23 |
| `creditos.js` (`window.Creditos`) | Pestaña Créditos, "Faltan datos", historial, `delCliente`, `situacion`. Expone `Creditos.motor(m)`, que selecciona `Interes` cuando el crédito tiene `m.tipo`; en caso contrario, utiliza `Motor` | ninguna automática |
| `creditos-interes.js` | Formularios de tipos nuevos: 3a "Nuevo" y 3a-2 "completar existente" (botón "Interés…"). **Inactivo salvo `localStorage.liq_interes='1'`** | `prueba-form-interes.js`: 11; `prueba-existente-interes.js`: 18 |
| `lista.js` | Lista del día, zonas, orden, resultados, reagendas, notas | ninguna |
| `config.js` | URL y clave publicable de Supabase | — |
| `nube.js` (`window.Nube`) | Sincronización, `aplanar`/`aplicar`, hash, conflictos | ninguna automática (solo round-trips dentro de las pruebas de forms) |
| `sw.js` | Caché primero; `VERSION` y `ARCHIVOS` | — |
| `supabase.sql` | Tabla `registros`, RLS por usuario, función `guardar` (lote atómico con control de versión) | revisado a mano |
| Repo privado | `.github/workflows/respaldo.yml` (cron 04:17 UTC diario + manual), `respaldar.js`, **copia de `nube.js`**, `respaldos/liquidacion-FECHA.json` | corrida en verde (reportado) |

### Despacho de motores

- `Creditos.motor(m)` selecciona el motor adecuado para cada crédito: `Interes` si `m.tipo` está definido; de lo contrario, `Motor`.
- Los motores `Motor` e `Interes` deben mantenerse independientes. No se debe parchear el objeto global `Motor` para incorporar los tipos nuevos.
- Todo consumidor nuevo que necesite consultar el estado, agenda o reagendar un crédito debe utilizar `Creditos.motor(m)`.
- La integración de todos los consumidores existentes con este despacho debe verificarse antes de considerar completa la etapa 3c-1.

## 5. Orden de carga

Publicado/confirmado en el `index.html` que tengo (snapshot viejo): `motor.js, creditos.js, lista.js, config.js, nube.js`.

Previsto/ya publicado según el usuario (liq-v4) **[no verificado, no tengo esos archivos]**: `motor.js, motor-interes.js, creditos.js, creditos-interes.js, lista.js, config.js, nube.js`. `motor-interes.js` debe ir después de `motor.js` (reutiliza su calendario); `creditos-interes.js` después de `creditos.js` y `motor-interes.js`.

`sw.js`: un archivo nuevo se agrega a `ARCHIVOS` solo cuando ya está subido (si no, el SW falla al instalar).

## 6. Modelo de datos

- **Cliente** (`S.clients[]`): `id, name, card ('' | '1'|'2'|'3'), route, phone, addr, loc, inactivo, zona, orden`. Cada tarjeta es un registro independiente. No hay nombres iguales (se exige distintivo).
- **Día** (`S.days[YYYY-MM-DD]`): `{base, km, e[], ref[], nue[], gas[], ext[], notas, res?}`.
  - `e[]` pagos: `{id (cliente), nm, e (efectivo), s (SINPE), k:'p', c (1=cancela)}` — **un solo pago por cliente y día**. Tipos nuevos agregan opcionales `adelanto:true` y `just:'texto'`.
  - `ref[]` refinanciados y `nue[]` nuevos: con `_id`; si traen `cr` generan crédito.
  - `res`: resultados de la lista ("no dio", etc.); solo historial.
- **Créditos**: derivan de `S.altas[]` + registros `nue`/`ref` con `cr`.
  - Normales: `{id, cli, desde, cuota, ...}` (ver `motor.js`).
  - Nuevos: `{id, cli, desde, tipo:'interes'|'intcap', frecuencia:'semanal'|'quincenal', modo:'cada15'|'fijas', diasFijos[], base, pct, primera, capCuota, recalculos:[{fecha}]}`. **No llevan** `cuota`/`saldoInicial`: ponerlos produciría atrasos falsos silenciosos.
- **Reagendas**: `S.reagendas`. **Zonas**: `S.zonas`.
- Motor nuevo — crédito: `{tipo, frecuencia, modo, diasFijos, base, pct, primera, capCuota, cambiosCap, fechas, pagos, reagendas, recalculos, cierre}`; pago: `{fecha, monto, c, just, adelanto}`. `estado()` devuelve cuotas, cierre, aplicados (reparto por pago), `capital, deuda, saldo, cuotaMinima, pactado`. API: `calendario, estado, agenda, reagendar, previsualizar, cancelarMonto, pactado, interesInicial, nota`.

## 7. localStorage

`liq` (estado), `liq_nube` (copia de lo sincronizado, para detectar cambios), `liq_sesion` (sesión Supabase), `liq_antes_creditos` (copia completa que crea `creditos.js` antes de unir repetidos), `liq_interes` (flag de pruebas de tipos nuevos). Cuota ~5 MB: si se llena, `save()` lanza error y deja de guardar. **[riesgo no medido]**

## 8. Supabase y sincronización

- `Nube.aplanar(S)` parte los datos en registros: `cliente|`, `alta|`, `reagenda|`, `zonas|`, `dia|fecha|base/km/notas`, `e|fecha|id`, `res|`, `ref|nue|gas|ext|fecha|_id`. `aplicar` hace lo inverso. **Un tipo de dato nuevo debe agregarse a ambos o no se sincroniza ni se respalda.** Campos nuevos dentro de `alta`/`e` viajan solos (verificado por round-trip en pruebas).
- Sincroniza cada 30 s y refresca pendientes cada 3 s. Hash/canon para detectar cambios. Se pausa si hay formulario abierto: `editando()` mira `.f:not(.hide), #lform:not(.hide), #cralta:not(.hide)` (por eso `creditos-interes.js` reutiliza `#cralta`).
- Escritura por RPC `guardar()` (lote atómico con versión). RLS por usuario verificada (revisión de `supabase.sql`). Conflicto: una sola elección para todo lo conflictivo.
- Pendiente del usuario: desactivar registro público en Supabase.
- Clave secreta solo en secretos de GitHub Actions.

## 9. Respaldos y restauración

- Diario automático (workflow verde, reportado por el usuario). `respaldar.js` usa la copia de `nube.js` del repo privado: si cambia el formato o `nube.js`, **actualizar esa copia** (si no, falla en rojo en vez de guardar incompleto).
- Restauración en perfil limpio: el usuario reportó que salió bien, sin detalles.
- Respaldo manual: botón Exportar (JSON completo). "Importar" **reemplaza todo**; con la nube activa lo ausente se borraría.
- Volver atrás una publicación: revertir commit + `VERSION` nuevo.

## 10. Reglas de negocio generales

- Se cobra lunes a sábado (incluye festivos). Fecha en domingo → sábado (el asesor puede cambiarla); los diarios saltan el domingo.
- Máximo 3 créditos por cliente (los tipos nuevos cuentan); con varios hay que indicar cuál.
- "a" (Andrés) solo asigna responsabilidad: no es pago. "x"/no registrar no justifica: sigue saliendo. Días sin abrir la app cuentan como atraso.
- Sale de la agenda con "c" o saldo 0.
- Clientes nuevos: todos los datos desde el inicio. Existentes: se completan poco a poco ("Faltan datos").
- Para créditos nuevos de clientes existentes se piden **todos** los datos como en uno nuevo.

## 11. Tipos de crédito

### Cuotas fijas (actuales, `motor.js`)

- Diario, semanal (día fijo), quincenal (cada 15 días o fechas fijas; si el mes no tiene el día, el último). Primera cuota: diario al día siguiente, semanal a una semana. Última cuota = saldo restante.
- Abono < cuota: cuota "cumplida pero no completa"; no es atraso ni reagendable. El resto se paga o se pone a paz y salvo al cancelar/refinanciar.
- Un pago completa: cuota del día → atrasadas desde la más reciente → futuras; sobrante = abono. Pago adelantado cubre futuras y el cliente igual sale en esas fechas. Saldo después del plazo: sale a diario "plazo vencido".

### A) Solo interés (`interes`)

- Interés semanal = capital × % (≈10, varía por cliente) = cuota mínima. Sin plazo; termina con capital 0 (cierre `cancelo` automático, sin `c`).
- **Orden de un pago:** 1) interés vigente (cuota del día; entre cobros, la cuota en curso); 2) pendientes: deuda por faltante, luego atrasadas de la más antigua; 3) adelanto (solo si `pago.adelanto`: primero capital pactado, luego próximas cuotas); 4) capital.
- Pago 150 con interés 100 → 100 interés + 50 capital. Interés fijo hasta recalcular o refinanciar.
- Si no alcanza el interés vigente: si la cuota vence ese día, el faltante se resta de lo abonado a capital (capital sube) y exige justificación; si no hay capital abonado queda como `deuda`. Una atrasada parcial sigue pendiente/atrasada y no es reagendable.
- Recalcular: lo pide el asesor, sin mover dinero, rige desde la siguiente cuota sin abono; se procesa después de los pagos de ese día. No es refinanciación.
- Cancelar = capital + deuda + intereses vencidos + interés completo de la semana en curso. Sin interés futuro.
- Refinanciar: deuda = capital pendiente + intereses vencidos; entregado = base nueva − deuda.

### B) Interés + capital (`intcap`)

- Interés = base × % mensual (≈20) ÷ 4 (semanal) o ÷ 2 (quincenal); fijo hasta refinanciar (es la cuota mínima). `capCuota` (capital pactado por cuota) es informativo y puede cambiarse (`cambiosCap`); no es refinanciación. No admite recálculos.
- Mismo orden de pago y misma regla de faltante/adelanto que A. Ej.: interés 30, pago 40 → 30 interés + 10 capital; 2 cuotas atrasadas de 30 y pago 60 → cubre el interés de ambas.
- Sin número fijo de cuotas. Refinanciar: deuda = capital + intereses vencidos; aumentar entrega el adicional; disminuir: el cliente paga la diferencia ("Recibí"; hoy la app lo bloquea y hay que permitirlo); interés recalculado como crédito normal.

### Para ambos

- Cada abono se reparte interés/capital y la pantalla debe mostrarlo antes de guardar (`Interes.previsualizar`). Justificación escrita cuando el pago es menor al interés.
- Abonos históricos (antes del 19/11 o ya cargados) son **pagos comunes** en `S.days[fecha].e`: afectan caja y reporte de su día. Sin comparación "con y sin".
- Los resultados de la lista no van al reporte de WhatsApp.

## 12. Pagos, atrasos, refinanciaciones, reagendas

- Atraso = cuota con fecha < hoy no cubierta, calculado del historial. En tipos nuevos una atrasada parcial cuenta como atrasada.
- Refinanciado: el día del refinanciado los pagos van al crédito anterior; el nuevo recibe pagos desde el día siguiente. "Recibí" no se registra además en el registro rápido (nada lo impide hoy → doble conteo posible). Entregado = base nueva − deuda − multas.
- Reagendas (semanal/quincenal, también tipos nuevos): varios clientes a la vez; motivo de lista u "otro"; fecha exacta; solo se mueve la cuota elegida; si la fecha ≥ próxima cuota exige segunda justificación; desaparece hasta la nueva fecha (salvo otras pendientes); si incumple vuelve a salir a diario. Nota del día: nombre, tipo (compromiso de pago, plazo de pago, prórroga) y solo la próxima fecha.

## 13. Reportes

- Reporte WhatsApp (`rep` en `index.html`): totales y caja final del día. Los tipos nuevos aún **no** aparecen desglosados en interés/capital (pendiente 3c-3).
- Base del día: el `index.html` que tengo calcula `prevCaja()`; el usuario decidió base en 0 en días nuevos (`base: ''`) — **[no verificado que esté publicado]**.
- Lista del día: por ruta, copiable; formato fecha, base, `— Zona —`, `- [x] Nombre (resultado)`, gastos al final; atrasados con cuántas cuotas y desde cuándo.

## 14. PC, iPhone y sin conexión

- PC e iPhone (app instalada). Campos ≥16 px en iPhone para evitar zoom. Sin conexión: SW caché primero; Supabase nunca se cachea. **No probados en detalle**: modo sin señal, iPhone, botones de copiar, sincronización tras trabajar offline.

## 15. Restricciones que NO deben modificarse

- No guardar saldos/atrasos. Un pago por cliente y día. No agregar `cuota`/`saldoInicial` a altas de tipos nuevos.
- Todo tipo de dato nuevo → `aplanar`/`aplicar` y respaldo. Cambiar `nube.js` → actualizar copia del repo de respaldo.
- Subir `VERSION` en cada publicación; archivo nuevo a `ARCHIVOS` solo si ya está subido.
- Clave secreta solo en GitHub Secrets. No reescribir las reglas de pago sin preguntar.
- Los abonos cargados nunca sobrescriben un día con pago: todo o nada.

## 16. Riesgos conocidos

- La integración de los tipos nuevos en todos los consumidores todavía requiere verificación. Aunque existe `Creditos.motor(m)`, no se debe asumir que `delCliente`, la pestaña Créditos, agenda y lista lo utilizan correctamente hasta comprobarlo en el código actual.
- Rendimiento (sospecha): `pendientes()` copia y hashea todo cada 3 s; `save()` serializa todo por tecla.
- Cuota localStorage.
- Editar un Nuevo/Refinanciado pierde su `_id` (nube lo ve como borrar+crear).
- Sobrante de pago en créditos normales: regla por confirmar (futuras primero, parcial anterior al final).
- Doble conteo en refinanciado (ver §12).
- "Borrar datos" no elimina pagos ya cargados → repetir una carga de prueba da días ocupados.

## 17. Limitaciones actuales

- Los tipos nuevos ya se ven en agenda, lista y pestaña Créditos; faltan reporte y Pagos. La integración debe verificarse con el código actual y no implica que el registro de pagos esté terminado.
- La interfaz de las nuevas operaciones requiere pruebas en navegador. Las pruebas 3a y 3a-2 ejecutadas en Node no sustituyen esas pruebas visuales y funcionales.
- `Entregado` no se recalcula si se corrige un pago anterior.
- Crear créditos/clientes offline en dos equipos puede romper el máximo o duplicar nombres.
- **Tarjeta #3:** `index.html` (`splitCard`, registro masivo) solo reconoce `#1` y `#2` (regex `[12]`) aunque `creditos.js` permite 3. Contradicción confirmada en el código disponible; preguntar al usuario antes de corregir.
- Pruebas de navegador de agentes anteriores usaron datos inventados y Supabase simulado; esos scripts no se conservaron. Ninguna prueba automática cubre pantallas.

## Anexo: prompt para agente de diseño (sin usar)

Ver conversación previa / archivo anterior de CONTEXTO (puntos: 5 fricciones, arquitectura de pantallas, flujos iPhone/PC, wireframes de 3 pantallas con estados, mostrar lo crítico del cliente, prevención de errores de dinero, priorización por fases, preguntas). Restricciones: HTML/JS sin framework, presupuesto cero, offline, no cambiar reglas ni modelo de datos, iPhone ≥16 px y una mano, PC con atajos.