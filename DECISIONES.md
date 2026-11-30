# Liquidación — DECISIONES a conservar

Formato: **Decisión** · Motivo · Descartado · Consecuencias · Afecta. Donde no se conoce el motivo histórico se dice.

1. **HTML/JS sin framework, módulos que envuelven globales** · App ya existente y publicada; presupuesto cero; el usuario pega archivos. Descartado: no consta. · El orden de carga importa; `creditos.js` tiene funciones privadas. · Todos los `.js`.
2. **Saldos y atrasos nunca se guardan, se calculan del historial** · Que la agenda no pueda desincronizarse ("no se puede equivocar"). · Guardar saldos. · Todo cambio de pago recalcula; hay costo de rendimiento. · `motor*.js`, `lista.js`.
3. **Un pago por cliente y día en `S.days[f].e`** · Modelo existente. · — · La carga histórica es todo o nada y bloquea días ocupados; no sobrescribir. · `creditos-interes.js`, `nube.js`.
4. **Tipos nuevos en `S.altas` con `tipo`; sin `cuota`/`saldoInicial`** · Evitar atrasos falsos silenciosos en el motor normal. · Campos de compatibilidad (descartado explícitamente). · Error visible hasta 3c-1 en vez de dato falso. · `altas`, `Creditos.delCliente`.
5. **Orden de pago en tipos nuevos: interés vigente → deuda/atrasadas (antigua primero) → adelanto (solo si se marca) → capital** · Confirmado por el usuario en varias rondas. · Adelantar automáticamente el sobrante. · Atrasada parcial sigue atrasada y no es reagendable. · `motor-interes.js`.
6. **Faltante de interés** · Si la cuota vence ese día: se resta de lo abonado a capital con justificación; si no hay capital abonado, queda `deuda`. · — · Exige `just`; "sin justificar" se avisa. · motor, formularios.
7. **Capital 0 y deuda 0 = cancelo automático** · El usuario quitó la `c` para estos tipos. · — · `c` sigue permitido (cierre con diferencia). · motor, reporte.
8. **Interés fijo hasta recalcular/refinanciar; recalcular es del mismo crédito** · Regla del usuario; rige desde la siguiente cuota sin abono. · Recalcular cada semana automáticamente. · `recalculos:[{fecha}]`; solo `interes`. · motor, 3c-4.
9. **intcap: interés mensual ÷4 / ÷2, `capCuota` solo informativo** · Regla del usuario. · Forzar el reparto pactado. · El reparto lo decide el orden de pago. · motor.
10. **Máximo 3 créditos por cliente, los nuevos cuentan** · Regla del usuario. · — · `creditos-interes.js` lo valida aparte (la función de `creditos.js` es privada). · `Creditos`.
11. **Abonos históricos = pagos comunes (afectan caja y reporte)** · Decisión del usuario; sin comparación "con y sin". · Mostrar comparación (descartado). · Los abonos del 19/11 en adelante ya existen: se fusionan en la vista previa sin duplicar. · `prepararExistente`.
12. **Cargar abonos en bloque `fecha ; monto ; adelanto ; justificación`, todo o nada** · Hay clientes con 100+ días. · Sobrescribir días / cargar parcial. · Un error rechaza todo con "Línea N". · `creditos-interes.js`.
13. **Tipos nuevos detrás del flag `liq_interes='1'`** · Datos reales en uso. · Publicar activo. · Se quita al activar (3c). · `creditos-interes.js`.
14. **UI nueva inyectada con MutationObserver y `data-a` propios; reutiliza `#cralta`** · Funciones de `creditos.js` son privadas; `editando()` debe pausar la nube. · Editar `creditos.js` (aún). · Frágil si `creditos.js` cambia su HTML. · `creditos-interes.js`.
15. **Sincronización por registros (`aplanar`/`aplicar`), RPC `guardar` atómica con versión, RLS** · Detectar cambios y evitar pérdidas. · — (no consta). · Dato nuevo fuera de `aplanar` no se sincroniza ni respalda. · `nube.js`, `supabase.sql`, repo de respaldo.
16. **Respaldo diario con GitHub Actions a repo privado; copia de `nube.js` allí** · Costo cero; repo de la app es público. · — · Desincronizar la copia hace fallar el workflow (a propósito). · `respaldar.js`.
17. **Service worker caché primero; `VERSION` nueva en cada publicación; rollback con versión nueva** · Funcionar sin señal. · — · Olvidar subir `VERSION` deja usuarios con código viejo; revertir a la versión vieja no refresca cachés. · `sw.js`.
18. **Funcionamiento sin conexión: se guarda local y se sincroniza después** · Poca señal en ruta. · — · Conflictos con una sola elección global. · `nube.js`.
19. **Base en 0 en días nuevos** · Decidido por el usuario (empezar en 0). · Arrastrar `prevCaja()`. · Cambio en `day()`; estado de publicación no verificado. · `index.html`.
20. **Resultados de la lista no van al reporte de WhatsApp** · Solo historial y justificaciones. · — · — · `lista.js`, `rep`.
21. **El orquestador implementa y prueba él mismo** (usuario: "si te paso el código es como si tú lo hicieras") · Ahorro de contexto y tokens. · Delegar a otro agente. · Entregar archivos completos + pruebas. · Proceso.
22. **Despacho por `Creditos.motor(m)` (Interes si `m.tipo`, si no Motor), sin parchear `Motor` global.**

    - Evita tocar `motor.js` y mantiene los motores independientes.
    - Se descarta el shim sobre `Motor.estado/agenda/reagendar`, porque las cuotas de cada motor tienen formas distintas.
    - Todo consumidor nuevo debe utilizar `Creditos.motor`.
    - Archivos afectados: `creditos.js`, `lista.js`.

23. **Refinanciar sobre un crédito de tipo nuevo bloqueado hasta 3b.**

    - La deuda correcta es capital + intereses vencidos, no solamente el saldo.
    - Ubicación: `saveForm`, rama `ref`.
