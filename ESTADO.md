# Liquidación — ESTADO (04/12/2026)

- **Último commit / rama:** no verificable (no tengo acceso al repo). Reportado por el usuario: publicadas y probadas las 7 fases del rediseño, hasta liq-v22 (fase 7). liq-v23 = agregar `navegacion.js` y `faltan.js` a `ARCHIVOS` en `sw.js`: **[no verificado]** si ya se subió. Los pasos 2 intermedios (liq-v14, v17, v19, v21: `ficha.js`, `ficha-lista.js`, `deshacer.js` + `cierre.js`, `credito-form.js` en `ARCHIVOS`): **[no verificado]**; el `sw.js` completo entregado el 04/12 los incluye todos.
- **Base de comparación:** el código real del 02/12 (liq-v11) más los archivos entregados por fase. Todo lo posterior lo conozco solo por los parches entregados y aplicados a mano por el usuario.

## Estado general
App en uso real. El rediseño de experiencia (`DISENO.md`) está implementado en sus 7 fases y confirmado por el usuario: pagos con panel y reparto a la vista, registro desde la lista, deshacer, cierre del día, formulario único de crédito, 3 pestañas y "Faltan datos" por campo. Faltan las reglas por resolver, el rendimiento, la limpieza del código viejo y una red de pruebas en navegador real (ver pendientes).

## Terminado
- Respaldo diario a repo privado: workflow en verde (reportado por el usuario). Restauración en perfil limpio: reportada OK (sin detalles).
- `motor.js`: 14 pruebas Node. `motor-interes.js`: 23 pruebas Node. Formularios de tipos nuevos: 11 + 18 pruebas Node.
- Tipos nuevos completos (liq-v6…v11, activación publicada): crear, pagar con reparto, agenda, lista, reporte, Créditos, recalcular, capital pactado, refinanciar.
- **Fase 1 (liq-v12):** tarjeta #3 en `splitCard` y registro masivo; editar Nuevo/Refinanciado conserva `_id`.
- **Fase 2 (liq-v13/14):** `ficha.js`, ficha previa de solo lectura en el registro rápido (deuda, atrasadas, próxima, resultado previo, reparto en vivo, avisos).
- **Fase 3 (liq-v15):** panel de pago sin `confirm`/`prompt` (adelanto solo si cambia el reparto, justificación solo con faltante, "supera la deuda" con segundo toque, pregunta del Recibí del refinanciado). Editar un pago ya no repregunta.
- **Fase 4 (liq-v16/17):** `ficha-lista.js`, registrar desde la lista del día (fila expandible, "Mínimo"/"Cancelar", `x`/`a`, resultados rápidos).
- **Fase 5 (liq-v18/19):** `deshacer.js` (deshacer en memoria, Ctrl+Z, "Quitar recálculo / cambio de capital de hoy"), `cierre.js` ("Antes de cerrar", solo avisos). `lista.js` expone `window.Lista`. `registroInteres` busca también en `ref[]` (antes, Recalcular y Capital pactado no encontraban créditos de Refinanciado).
- **Fase 6 (liq-v20/21):** `credito-form.js`, formulario único de crédito; Alt+1…6 lo abren con tipo y operación preseleccionados.
- **Fase 7 (liq-v22/23):** `navegacion.js` (Hoy / Clientes / Día), `faltan.js` ("Faltan datos" por campo: teléfono, dirección, ruta).

## Verificado solo con pruebas del agente (Node)
- Las 40 pruebas de 3c-1…3b (DOM simulado; scripts no conservados). Cubren lógica y flujos con datos inventados.
- Pruebas entregadas con las fases: `prueba-fase1.js` (**OK reportado por el usuario**), `prueba-ficha.js`, `prueba-fase3.js`, `prueba-fase4.js`, `prueba-fase5.js`, `prueba-fase6.js`, `prueba-fase6-vm.js`, `prueba-fase7.js`. Resultado de ejecución de las demás: **[no reportado]**. Cubren lógica pura; no cubren pantallas, iPhone ni sin señal.

## Implementado, no verificado
- Rendimiento medido en iPhone con el volumen real: no (ver pendientes).
- Que cada paso 2 de publicación (archivo en `ARCHIVOS`) esté subido: **[no verificado]**.
- Cambio 1 (base en 0 en días nuevos, `day()` en `index.html`): si está publicado **[no verificado]**.
- Desactivar registro público en Supabase (pendiente del usuario).

## Errores conocidos
1. "Borrar datos" (alta existente) no borra los pagos cargados.
2. `Entregado` no se recalcula si se corrige un pago anterior.
3. Una tarjeta adicional (crédito nuevo de un cliente existente) no hereda la zona del cliente.
4. Regla del faltante de interés (decisión 6 contra decisión 5) sin resolver: hoy el faltante queda como deuda.
5. Los diálogos viejos de `creditos-interes.js` (pagos) quedan sin uso como respaldo; falta la limpieza.
6. Corregidos y confirmados por el usuario: tarjeta #3 (fase 1), pérdida de `_id` al editar (fase 1), repregunta de adelanto/justificación al editar un pago (fase 3), Recalcular/Capital pactado en créditos de Refinanciado (fase 5). Mitigado: doble conteo del Recibí (pregunta en el panel, fase 3).

## Pendientes por prioridad
**P0**
1. Subir el `sw.js` completo (liq-v23 o v24 según lo último publicado) y comprobar que `ARCHIVOS` tiene los 16 archivos.
2. Desactivar el registro público en Supabase (tarea del usuario, minutos).
3. Prueba de restauración con los datos actuales (respaldo del día → perfil limpio) y confirmar que el workflow de respaldo sigue en verde.
**P1**
4. Red de pruebas en navegador real (Playwright, gratis, motores Chromium y WebKit), con datos inventados: pago normal, faltante, adelanto, refinanciado hoy, deshacer, cambio de vista, modo sin conexión.
5. Medir rendimiento (iPhone, cliente de 100+ días) y optimizar: `pendientes()` cada 3 s, `save()` por tecla, doble cálculo del reparto, serialización del deshacer, `Lista.filas()` del cierre.
6. Regla del faltante (decisión 6 contra 5): necesito la regla del usuario.
7. Resultados de la lista en el historial Pagos.
8. Limpieza: quitar los diálogos viejos de pagos en `creditos-interes.js` y el código sin uso.
9. Corregir "Borrar datos" que no borra pagos, y `Entregado` que no se recalcula.
**P2**
10. Migración dentro del formulario único: "Interés…", "Completar", "Activar existente" (si la carga histórica ya terminó, retirarlos); editar con el formulario único.
11. Diseño no hecho: tres paneles en PC, resumen "Cobrado / Por cobrar", filtros "Debe hoy / Ya pagaron / Todos", ficha de cliente, banners de sin conexión / error al guardar.
12. Zona heredada en tarjeta adicional.
13. Elegir qué cuota cubre un pago (`pago.orden`); cambiar fecha de cuota a mano (`fechas`).
14. Diálogo de Exportar parcial (definir antes qué pasa al importar).
15. Etiqueta "paz y salvo".
16. Multas (preguntar reglas).
17. Confirmar con el usuario: el máximo de 3 créditos cuenta solo los abiertos; qué hacer con el sobrante de un pago (hoy el motor lo descarta y el pago completo entra a caja).

## Cambios recientes
Fases 1–7 (liq-v12…v23), `sw.js` completo y documentación actualizada el 04/12/2026.

## En desarrollo ahora
Nada abierto.

## Próximo paso recomendado
P0 (1–3), luego la red de pruebas en navegador real (P1 #4) antes de seguir cambiando pantallas. Archivos necesarios para la red de pruebas: `index.html` y todos los `.js` actuales.

## Pruebas reales ejecutadas
Automáticas (Node, reportadas): 14 + 23 + 11 + 18 de los módulos y formularios; `prueba-fase1.js` OK. Manuales del usuario: workflow de respaldo, restauración, y "publicada y probada" de cada fase 1–7 (sin detalle de iPhone ni sin señal). Navegador automatizado: ninguna.