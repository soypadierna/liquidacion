# Liquidación — CONTEXTO técnico (actualizado 02/12/2026)

> Léelo junto con `ESTADO.md` (qué está hecho y qué sigue) y `DECISIONES.md` (por qué). Este archivo documenta lo que HAY y las reglas de negocio. Lo marcado **[no verificado]** no se pudo comprobar con el código disponible.

## 0. Cómo trabajar con el usuario
- Español, corto y directo. Crítico y proactivo; sin soluciones "empresariales". Presupuesto cero.
- El usuario pega/reemplaza el código: entregar archivo completo (o bloque con dónde va y qué reemplaza). Pedir los archivos actuales antes de proponer código; no asumir su contenido.
- Si una regla no está clara, preguntar. **La agenda de cobros no se puede equivocar.**
- No pedir datos reales, contraseñas ni la clave secreta. Probar con datos inventados y decir qué se probó y qué no.
- Un cambio a la vez. Por cada cambio: archivo/dónde/qué reemplaza; pruebas si hay lógica nueva; confirmar que los datos nuevos se sincronizan (`aplanar`/`aplicar`) y entran al respaldo; recordar subir `VERSION` en `sw.js`; avisar si cambia `nube.js` (hay copia en el repo de respaldo); recordar exportar respaldo antes de cambios importantes y cómo volver atrás (revertir commit y subir `VERSION` a un número NUEVO, nunca al anterior).
- Entregar al final: `git add/commit/push` y qué cambiar en CONTEXTO/ESTADO/DECISIONES. No afirmar que algo está publicado sin confirmación del usuario.
- La app está en uso real: nunca romper ni perder datos.

## 1. Descripción
App web de cobros por ruta (registro rápido, clientes, créditos, lista del día, reporte para WhatsApp). La usa una sola persona (asesor), en PC y en iPhone (app instalada en pantalla de inicio). Empezó a usarla el **19/11/2026**; lo anterior está en papel.

## 2. Tecnologías
HTML/JS sin framework ni build. localStorage. Supabase (Postgres + Auth + RLS + RPC) en plan gratis. GitHub Pages (repo público, solo código). GitHub Actions para respaldo diario en un repo privado aparte. Service worker (caché primero). Node solo para pruebas (`assert`).

## 3. Arquitectura
- Estado global `S` en `index.html`: `{clients, days, altas, reagendas, zonas}`. Se guarda completo en `localStorage.liq` en cada cambio (`save()`).
- Los módulos son scripts que **envuelven funciones globales** (`render`, `saveForm`, `edit`, `form`, `calc`, `commit`, `rep`, `day`); el orden de carga importa.
- No se guardan saldos ni atrasos: se calculan siempre del historial.
- Los módulos de cálculo (`motor.js`, `motor-interes.js`) son puros y se prueban en Node (`module.exports` si hay `module`).
- **Despacho de motores:** `Creditos.motor(m)` devuelve `Interes` si `m.tipo` existe y `Motor` si no. Todo consumidor nuevo de estado/agenda/reagendar debe usarlo.

## 4. Archivos y responsabilidad
| Archivo | Rol | Pruebas |
|---|---|---|
| `index.html` | App original: `S`, `render`, `day`, `rep` (reporte), `saveForm`, `edit`, `sug`, `commit`, `splitCard`, registro rápido, formularios, pestaña Pagos (`pagos()`) | ninguna automática |
| `motor.js` (`window.Motor`) | Calendario y agenda de créditos de **cuotas fijas** | `prueba-motor.js`: 14 |
| `motor-interes.js` (`window.Interes`) | Motor de tipos `interes` e `intcap` | `prueba-interes.js`: 23 |
| `creditos.js` (`window.Creditos`) | Pestaña Créditos, "Faltan datos", historial, `delCliente`, `situacion`; expone `delCliente, situacion, conCredito, motor, reparto, repartoTexto`; recalcular interés, capital pactado; `rep` envuelto (reparto en el reporte) | ninguna del usuario; 40 pruebas del agente con DOM simulado (no conservadas) |
| `creditos-interes.js` | Formularios de tipos nuevos: Nuevo (Alt+3/4), Refinanciado (Alt+5/6), completar existente (botón "Interés…"), pagos de tipos nuevos en el registro rápido (`commit` envuelto). **Activo para todos desde liq-v11 [no publicado/no verificado]** | `prueba-form-interes.js`: 11; `prueba-existente-interes.js`: 18 |
| `lista.js` | Lista del día, zonas, orden, resultados, reagendas, notas; usa `Creditos.motor` | ninguna |
| `config.js` | URL y clave publicable de Supabase | — |
| `nube.js` (`window.Nube`) | Sincronización, `aplanar`/`aplicar`, hash, conflictos | ninguna automática |
| `sw.js` | Caché primero; `VERSION` y `ARCHIVOS` | — |
| `supabase.sql` | Tabla `registros`, RLS por usuario, función `guardar` (lote atómico con control de versión) | revisado a mano |
| Repo privado | `.github/workflows/respaldo.yml` (cron 04:17 UTC diario + manual), `respaldar.js`, **copia de `nube.js`**, `respaldos/liquidacion-FECHA.json` | corrida en verde (reportado) |

## 5. Orden de carga
Confirmado en el `index.html` entregado el 02/12/2026: `motor.js, motor-interes.js, creditos.js, creditos-interes.js, lista.js, config.js, nube.js`. `motor-interes.js` va después de `motor.js` (reutiliza su calendario); `creditos-interes.js` después de `creditos.js` y `motor-interes.js`; `lista.js` después de ambos.
`sw.js`: un archivo nuevo se agrega a `ARCHIVOS` solo cuando ya está subido (si no, el SW falla al instalar).

## 6. Modelo de datos
- **Cliente** (`S.clients[]`): `id, name, card ('' | '1'|'2'|'3'), route, phone, addr, loc, inactivo, zona, orden`. Cada tarjeta es un registro independiente. No hay nombres iguales (se exige distintivo).
- **Día** (`S.days[YYYY-MM-DD]`): `{base, km, e[], ref[], nue[], gas[], ext[], notas, res?}`.
  - `e[]` pagos: `{id (cliente), nm, e (efectivo), s (SINPE), k:'p', c (1=cancela)}` — **un solo pago por cliente y día**. En créditos de tipo nuevo pueden llevar `adelanto:true` y `just:'texto'`.
  - `ref[]` refinanciados y `nue[]` nuevos: con `_id`; si traen `cr:{id, cli}` generan crédito. Los de tipo nuevo agregan `tipo, pct, fr, cap`, y opcionales `recalculos:[{fecha}]` y `cambiosCap:[{fecha,valor}]`; además `pc, df, jr`. Los campos `q`, `t`, `p`, `i` se llenan por compatibilidad con el formulario base y no los usa el motor nuevo.
  - `res`: resultados de la lista ("no dio", etc.); solo historial.
- **Créditos**: derivan de `S.altas[]` + registros `nue`/`ref` con `cr` (`Creditos.delCliente`).
  - Normales: `{id, cli, desde, cuota, saldoInicial, ...}` (ver `motor.js`).
  - Nuevos: `{id, cli, desde, tipo:'interes'|'intcap', frecuencia:'semanal'|'quincenal', modo:'cada15'|'fijas', diasFijos[], base, pct, primera, capCuota, recalculos:[{fecha}], cambiosCap:[{fecha,valor}]}`. **No llevan** `cuota`/`saldoInicial`: ponerlos produciría atrasos falsos silenciosos.
- **Reagendas**: `S.reagendas` (`credito` = id del crédito). **Zonas**: `S.zonas`.
- Motor nuevo — crédito: `{tipo, frecuencia, modo, diasFijos, base, pct, primera, capCuota, cambiosCap, fechas, pagos, reagendas, recalculos, cierre}`; pago: `{fecha, monto, c, just, adelanto}`. `estado()` devuelve cuotas, cierre, aplicados (reparto por pago), `capital, deuda, saldo, cuotaMinima, pactado`. API: `calendario, estado, agenda, reagendar, previsualizar, cancelarMonto, pactado, interesInicial, nota`.

## 7. localStorage
`liq` (estado), `liq_nube` (copia de lo sincronizado, para detectar cambios), `liq_sesion` (sesión Supabase), `liq_antes_creditos` (copia completa que crea `creditos.js` antes de unir repetidos), `liq_interes` (flag antiguo de pruebas: ya no se lee desde liq-v11; puede quedar guardado sin efecto). Cuota ~5 MB: si se llena, `save()` lanza error y deja de guardar. **[riesgo no medido]**

## 8. Supabase y sincronización
- `Nube.aplanar(S)` parte los datos en registros: `cliente|`, `alta|`, `reagenda|`, `zonas|`, `dia|fecha|base/km/notas`, `e|fecha|id`, `res|`, `ref|nue|gas|ext|fecha|_id`. `aplicar` hace lo inverso. **Un tipo de dato nuevo debe agregarse a ambos o no se sincroniza ni se respalda.** Campos nuevos dentro de `alta`/`e`/`nue`/`ref` viajan solos porque se guarda el objeto completo (verificado leyendo `nube.js` y por round-trip en pruebas).
- Sincroniza cada 30 s y refresca pendientes cada 3 s. Hash/canon para detectar cambios. Se pausa si hay formulario abierto: `editando()` mira `.f:not(.hide), #lform:not(.hide), #cralta:not(.hide)` (por eso `creditos-interes.js` reutiliza `#cralta`).
- Escritura por RPC `guardar()` (lote atómico con versión). RLS por usuario verificada (revisión de `supabase.sql`). Conflicto: una sola elección para todo lo conflictivo.
- Pendiente del usuario: desactivar registro público en Supabase.
- Clave secreta solo en secretos de GitHub Actions.

## 9. Respaldos y restauración
- Diario automático (workflow verde, reportado por el usuario). `respaldar.js` usa la copia de `nube.js` del repo privado: si cambia el formato o `nube.js`, **actualizar esa copia** (si no, falla en rojo en vez de guardar incompleto). Los cambios 3c y 3b no tocaron `nube.js`.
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
- Si no alcanza el interés vigente: si la cuota vence ese día, el faltante se resta de lo abonado a capital (capital sube) y exige justificación; si no hay capital abonado queda como `deuda`. Una atrasada parcial sigue pendiente/atrasada y no es reagendable.
- Recalcular (botón "Recalcular interés" en Créditos): lo pide el asesor, sin mover dinero, rige desde la siguiente cuota sin abono; se procesa después de los pagos de ese día. No es refinanciación.
- Cancelar = capital + deuda + intereses vencidos + interés completo de la semana en curso (`Interes.cancelarMonto`). Sin interés futuro.
- **Refinanciar:** deuda = `cancelarMonto` − "Recibí"; entregado = base nueva − deuda. Se puede disminuir con "Recibí". El crédito nuevo puede ser de cualquier tipo.
### B) Interés + capital (`intcap`)
- Interés = base × % mensual (≈20) ÷ 4 (semanal) o ÷ 2 (quincenal); fijo hasta refinanciar (es la cuota mínima). `capCuota` (capital pactado por cuota) es informativo y se cambia con "Capital pactado…" (`cambiosCap`); no es refinanciación. No admite recálculos.
- Mismo orden de pago y misma regla de faltante/adelanto que A. Ej.: interés 30, pago 40 → 30 interés + 10 capital; 2 cuotas atrasadas de 30 y pago 60 → cubre el interés de ambas.
- Sin número fijo de cuotas. Refinanciar: igual que A.
### Para ambos
- Cada abono se reparte interés/capital y la pantalla lo muestra antes de guardar (diálogo del registro rápido, `Interes.estado`). Justificación escrita cuando el pago es menor al interés del día.
- Abonos históricos (antes del 19/11 o ya cargados) son **pagos comunes** en `S.days[fecha].e`: afectan caja y reporte de su día. Sin comparación "con y sin".
- Los resultados de la lista no van al reporte de WhatsApp.

## 12. Pagos, atrasos, refinanciaciones, reagendas
- Atraso = cuota con fecha < hoy no cubierta, calculado del historial. En tipos nuevos una atrasada parcial cuenta como atrasada.
- Refinanciado: el día del refinanciado los pagos van al crédito anterior; el nuevo recibe pagos desde el día siguiente. "Recibí" se suma como pago al crédito anterior; **no** debe registrarse además en el registro rápido (nada lo impide hoy → doble conteo posible). Entregado = base nueva − deuda − multas.
- Reagendas (semanal/quincenal, también tipos nuevos): varios clientes a la vez; motivo de lista u "otro"; fecha exacta; solo se mueve la cuota elegida; si la fecha ≥ próxima cuota exige segunda justificación; desaparece hasta la nueva fecha (salvo otras pendientes); si incumple vuelve a salir a diario. Nota del día: nombre, tipo (compromiso de pago, plazo de pago, prórroga) y solo la próxima fecha.

## 13. Reportes
- Reporte WhatsApp (`rep`): totales y caja final del día. Para pagos de tipos nuevos la línea lleva `[int X · cap Y]` (y `adelanto Z` si hubo), "CANCELÓ" sale automático al llegar a capital 0, y el faltante con su justificación va a NOTAS (decisión 28, pendiente de confirmar).
- Pestaña Pagos y lista del día muestran el reparto de los pagos de tipos nuevos.
- Base del día: el usuario decidió base en 0 en días nuevos (`base: ''`); el `index.html` del 02/12 lo trae así — publicado: **[no verificado]**.
- Lista del día: por ruta, copiable; formato fecha, base, `— Zona —`, `- [x] Nombre (resultado)`, gastos al final; atrasados con cuántas cuotas y desde cuándo.

## 14. PC, iPhone y sin conexión
- PC e iPhone (app instalada). Campos ≥16 px en iPhone para evitar zoom. Sin conexión: SW caché primero; Supabase nunca se cachea. **No probados en detalle**: modo sin señal, iPhone, botones de copiar, sincronización tras trabajar offline.
- Atajos de PC: Alt+L (registro rápido), Alt+G (gasto), Alt+X (ingreso extra), Alt+1 Refinanciado, Alt+2 Nuevo, Alt+3 Nuevo solo interés, Alt+4 Nuevo interés + capital, Alt+5 Refinanciado a solo interés, Alt+6 Refinanciado a interés + capital. En iPhone se usan los botones.
- Los pagos de tipos nuevos usan diálogos del navegador (`confirm`/`prompt`): **[no probado en iPhone]**.

## 15. Restricciones que NO deben modificarse
- No guardar saldos/atrasos. Un pago por cliente y día. No agregar `cuota`/`saldoInicial` a créditos de tipos nuevos.
- Todo tipo de dato nuevo → `aplanar`/`aplicar` y respaldo. Cambiar `nube.js` → actualizar copia del repo de respaldo.
- Subir `VERSION` en cada publicación; archivo nuevo a `ARCHIVOS` solo si ya está subido.
- Clave secreta solo en GitHub Secrets. No reescribir las reglas de pago sin preguntar.
- Los abonos cargados nunca sobrescriben un día con pago: todo o nada.
- Todo consumidor de estado/agenda/reagendar de un crédito pasa por `Creditos.motor(m)`.

## 16. Riesgos conocidos
- Rendimiento (sospecha): `pendientes()` copia y hashea todo cada 3 s; `save()` serializa todo por tecla; `reparto()`, `conTipo()` y `delCliente` recalculan en cada render y en cada reporte.
- Cuota de localStorage.
- Editar un Nuevo/Refinanciado pierde su `_id` (la nube lo ve como borrar + crear).
- Sobrante de pago en créditos normales: regla por confirmar (futuras primero, parcial anterior al final).
- Doble conteo en refinanciado (ver §12).
- "Borrar datos" no elimina pagos ya cargados → repetir una carga de prueba da días ocupados.
- Dispositivos con código viejo (SW sin actualizar) no entienden los créditos de tipo nuevo: actualizar todos antes de usarlos con datos reales.
- Pagos de tipos nuevos por diálogos del navegador: editar un pago repregunta adelanto y justificación.

## 17. Limitaciones actuales
- `Entregado` no se recalcula si se corrige un pago anterior.
- Crear créditos/clientes offline en dos equipos puede romper el máximo o duplicar nombres.
- **Tarjeta #3:** `index.html` (`splitCard`, registro masivo) solo reconoce `#1` y `#2` (regex `[12]`) aunque `creditos.js` permite 3. Contradicción confirmada en el código; preguntar al usuario antes de corregir.
- Registrar desde la lista del día (campo por fila) y resultados de la lista en el historial Pagos: no existen aún.
- Ninguna prueba automática cubre pantallas reales; las pruebas del agente usaron DOM simulado y datos inventados.

## Anexo: prompt para agente de diseño
El prompt vigente (02/12/2026) se entrega aparte; guárdalo como `PROMPT_DISENO.md`. Restricciones que lo rigen: HTML/JS sin framework, presupuesto cero, offline, no cambiar reglas de dinero ni modelo de datos sin preguntar, iPhone con campos ≥16 px y una mano, PC con atajos.