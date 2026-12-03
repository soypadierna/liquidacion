# Liquidación — ESTADO (02/12/2026)

- **Último commit / rama:** no verificable (no tengo acceso al repo). Reportado por el usuario: probó hasta **liq-v10** (cambio 3b) en navegador ("ya probé"; sin detalle). Preparado y **sin publicar** (sin confirmación): **liq-v11** (activación: quitar el flag `liq_interes`). Que liq-v6…v9 (3c-1…3c-4) estén publicadas: **[no verificado]**; el usuario siguió avanzando tras cada entrega.
- **Base de comparación:** los archivos subidos el 02/12 eran un snapshot en liq-v5 (`creditos.js` y `lista.js` sin los cambios 3c/3b). Todo lo posterior lo conozco solo por los parches entregados y aplicados a mano por el usuario.

## Estado general
App en uso real. Los tipos de crédito nuevos (solo interés, interés + capital) están completos en código: crear (Nuevo, Refinanciado, completar existente), pagar con reparto interés/capital, agenda, lista, reporte, pestaña Créditos, recalcular, capital pactado y refinanciar. Falta publicar la activación (liq-v11) y verificar en pantallas reales (iPhone, sin señal).

## Terminado
- Respaldo diario a repo privado: workflow en verde (reportado por el usuario).
- Restauración en perfil limpio: reportada OK (sin detalles).
- `motor.js`: 14 pruebas Node. `motor-interes.js`: 23 pruebas Node.
- Formularios de tipos nuevos: 11 (3a) + 18 (3a-2, con round-trip `aplanar`/`aplicar`) pruebas Node.
- 3c-1 (liq-v6): Créditos, agenda y lista usan `Interes` para créditos con `tipo` (`Creditos.motor(m)`).
- 3c-2 (liq-v7): pagos de tipos nuevos desde el registro rápido con diálogos: reparto a la vista, adelanto opcional, justificación obligatoria con faltante.
- 3c-3 (liq-v8): reporte WhatsApp con `[int X · cap Y]`, "CANCELÓ" automático, faltante y justificación en NOTAS; historial Pagos y lista con reparto.
- 3c-4 (liq-v9): "Recalcular interés" (solo interés) y "Capital pactado…" (interés + capital) en la pestaña Créditos; editar un Nuevo no pierde `recalculos`/`cambiosCap`.
- 3b (liq-v10): refinanciar con tipos nuevos (formularios Alt+5/Alt+6); deuda = `Interes.cancelarMonto`; cliente que canceló y vuelve usa Nuevo en su misma tarjeta.

## Verificado solo con pruebas del agente (Node, DOM simulado; scripts no conservados)
40 pruebas: 3c-1 (9), 3c-2 (10), 3c-3 (6), 3c-4 (8), 3b (7). Cubren lógica y flujos con datos inventados; **no cubren pantallas reales**, ni el formulario al editar un refinanciado de tipo nuevo, ni los botones y atajos Alt+5/6.

## Implementado, no verificado
- Cambio 1 (base en 0 en días nuevos, `day()` en `index.html`): el `index.html` entregado el 02/12 ya trae `base: ''` en `day()`; si está publicado: **[no verificado]**.
- Publicación real de v6…v11 y que `sw.js` del repo coincida con `ARCHIVOS` actual.
- Desactivar registro público en Supabase (pendiente del usuario).

## Errores conocidos
1. Tarjeta #3 no reconocida por `splitCard` (`index.html`, regex `[12]`). Preguntar antes de corregir.
2. "Borrar datos" (alta existente) no borra los pagos cargados.
3. Doble conteo posible en el día de un refinanciado ("Recibí" y registro rápido).
4. Editar un Nuevo/Refinanciado pierde su `_id` (la nube lo ve como borrar + crear).
5. Al editar un pago de tipo nuevo desde el registro rápido se vuelven a preguntar adelanto y justificación.
6. `Entregado` no se recalcula si se corrige un pago anterior.

## Pendientes por prioridad
**P0**
1. Publicar liq-v11 (activación) con respaldo previo y con todos los dispositivos en liq-v10 o posterior.
2. Pruebas reales en iPhone y sin señal de lo nuevo (pagos con diálogos, Alt+5/6 no aplica en iPhone: usar botones).
**P1**
3. Registrar desde la lista del día (campo por fila `5`, `s3`, `x`, `a`, `c`); definir cómo se comporta con adelanto y justificación de tipos nuevos.
4. Resultados de la lista en historial Pagos.
5. Tarjeta #3 (consultar primero).
6. Confirmar con el usuario la decisión 28 (faltante y justificación en NOTAS del reporte).
**P2**
7. Elegir qué cuota cubre un pago (`pago.orden`); cambiar fecha de cuota a mano (`fechas`).
8. Diálogo de Exportar parcial (definir antes qué pasa al importar).
9. Etiqueta "paz y salvo".
10. Rediseño de experiencia (prompt entregado el 02/12; ver anexo de CONTEXTO).
11. Multas (preguntar reglas).
12. Rendimiento (`pendientes()` cada 3 s, `save()` por tecla, `reparto()`/`delCliente` en cada render).
13. Desactivar registro público en Supabase.

## Cambios recientes
3c-1, 3c-2, 3c-3, 3c-4, 3b (liq-v6…v10) y activación preparada (liq-v11). Documentación actualizada el 02/12.

## En desarrollo ahora
Nada abierto. Preparado: liq-v11 (activación), esperando respaldo y confirmación del usuario.

## Próximo paso recomendado
Publicar liq-v11 y luego P1 #3 (registrar desde la lista). Archivos necesarios: `lista.js`, `creditos.js`, `creditos-interes.js`, `index.html` (registro rápido y `<script>`), `sw.js`.

## Pruebas reales ejecutadas
Automáticas (Node, reportadas hoy): 14 + 23 + 11 + 18 de los módulos y formularios; más 40 del agente con DOM simulado (ver arriba). Manuales del usuario: workflow de respaldo, restauración, liq-v4 sin fallos, "salieron bien" para 3c-1, "ya probé" para 3b. Navegador automatizado de los cambios actuales: ninguna.