# Liquidación — ESTADO (30/11/2026)

> Este documento registra el avance del proyecto. Para arquitectura y reglas de negocio, consultar `CONTEXTO.md`. Para decisiones técnicas y funcionales, consultar `DECISIONES.md`.

## Último commit y publicación

- **Último commit / rama:** no verificable (no tengo acceso al repositorio).
- **Publicado:** liq-v4, según el usuario. El usuario reportó que no falló nada; el flag permaneció apagado.
- **Preparado, sin publicar:** liq-v5, correspondiente al cambio 3a-2.
- **Base de comparación:** los archivos disponibles son un snapshot anterior (`sw.js` = `liq-v2`, `index.html` sin `motor-interes.js`, con `base: String(prevCaja()...)`). Los cambios publicados posteriormente se conocen únicamente por lo informado por el usuario.

## Estado general

La aplicación está en uso real con créditos de cuotas fijas funcionando.

Los tipos nuevos (`interes` e `intcap`) cuentan con motor de cálculo probado y formularios para crear créditos y completar clientes existentes.

La interfaz de los tipos nuevos está detrás de un flag. Ya se muestran en agenda, lista y pestaña Créditos, pero todavía falta completar y verificar su integración funcional.

**Los tipos nuevos no deben utilizarse con datos reales hasta completar las tareas P0, realizar las pruebas necesarias y autorizar su activación.**

## Terminado (verificado)

- Motor `motor.js`: 14 pruebas Node pasan.
- Motor `motor-interes.js`: 23 pruebas Node pasan.
- Respaldo diario al repositorio privado: workflow en verde, reportado por el usuario.
- Restauración en perfil limpio: reportada como correcta por el usuario, sin detalles adicionales.

## Implementado, probado solo en Node (no en pantalla)

- **3a — `creditos-interes.js`:** formulario "Nuevo" para tipos nuevos. 11 pruebas pasan. Publicado en liq-v4 según el usuario. El usuario reportó que no falló nada; el flag estaba apagado.
- **3a-2 — `creditos-interes.js`:** completar cliente existente, abonos en bloque, recálculos y adelanto. 18 pruebas pasan, incluyendo round-trip `aplanar`/`aplicar`. La interfaz no se ha probado en navegador porque faltaban los archivos actuales `index.html` y `creditos.js`. Código entregado, sin publicar.

## Implementado, no verificado

- **Cambio 1:** base en 0 en días nuevos, mediante `day()` en `index.html`. El usuario iba a publicarlo con liq-v3; no se ha comprobado en el código actual.
- Inclusión de `motor-interes.js` y `creditos-interes.js` en `index.html` y en `ARCHIVOS` de `sw.js` del repositorio real.
- Desactivar el registro público en Supabase: pendiente del usuario.
- Integración funcional completa de los tipos nuevos en agenda, lista y pestaña Créditos: requiere verificar que los consumidores utilicen correctamente `Creditos.motor(m)`.

## Errores conocidos

1. Tarjeta #3 no reconocida por `splitCard` en `index.html`. Preguntar antes de corregir.
2. "Borrar datos" no elimina pagos cargados.
3. Posible doble conteo en el día de un refinanciado.

## Pendientes por prioridad

### P0 — Antes de utilizar tipos nuevos con datos reales

1. **Publicar liq-v5 (3a-2).**
   - Realizar respaldo previo.
   - Publicar los cambios.
   - Probar en un perfil limpio, sin nube y con el flag activo.
   - Verificar creación y edición de créditos de tipos nuevos.

2. **3c-1 — Integración con Créditos, agenda y lista.**
   - Los consumidores deben utilizar `Creditos.motor(m)` para seleccionar `Interes` o `Motor`.
   - No modificar ni parchear el objeto global `Motor`.
   - Revisar `Creditos.delCliente` para conservar correctamente `adelanto` y `just`.
   - Verificar el comportamiento de créditos nuevos en Créditos, agenda y lista.
   - Resolver el error conocido relacionado con el uso del motor normal para créditos nuevos.

3. **3c-2 — Registro de pagos de tipos nuevos.**
   - Registrar pagos desde lista y registro rápido.
   - Mostrar el reparto entre interés y capital antes de guardar.
   - Exigir justificación cuando exista faltante de interés.
   - Incorporar casilla de adelanto.
   - Verificar persistencia y sincronización.

4. **3c-3 — Reportes e historial de pagos.**
   - Mostrar interés y capital cobrados en el reporte.
   - Incorporar historial de Pagos.
   - Mostrar "Canceló" automáticamente cuando el capital llegue a 0.

5. **3c-4 — Operaciones posteriores.**
   - Recalcular interés.
   - Cambiar capital pactado.
   - Gestionar reagendas.

6. **3b — Refinanciación de tipos nuevos.**
   - Estado: bloqueado por `alert`; requiere resolver ese bloqueo antes de implementarlo.
   - Permitir disminución del crédito cuando corresponda, registrando el dinero recibido mediante "Recibí".
   - La deuda debe calcularse como capital pendiente + intereses vencidos.
   - No implementar hasta resolver y verificar el flujo.

7. **Activación de tipos nuevos.**
   - Quitar el flag únicamente después de completar las tareas P0 y sus verificaciones.
   - No activar para uso real antes de comprobar los flujos financieros.

### P1 — Mejoras funcionales

8. Registrar pagos desde la lista del día mediante un campo por fila (`5`, `s3`, `x`, `a`, `c`).
9. Incorporar resultados de la lista en el historial Pagos.
10. Tarjeta #3: consultar primero con el usuario antes de corregir.

### P2 — Mejoras posteriores

11. Elegir qué cuota cubre un pago mediante `pago.orden` y permitir cambiar manualmente la fecha de una cuota.
12. Crear diálogo de Exportar parcial. Definir primero qué sucede al importar.
13. Incorporar etiqueta "paz y salvo".
14. Probar en iPhone y sin conexión.
15. Rediseño visual (prompt preparado).
16. Multas: consultar y definir las reglas con el usuario antes de implementar.

## Cambios recientes

- `motor-interes.js` v2 con el orden de pago confirmado por el usuario.
- 3a: formulario Nuevo para tipos nuevos.
- 3a-2: completar clientes existentes, abonos en bloque, recálculos y adelanto.
- `CONTEXTO.md` actualizado con arquitectura, motores, reglas y limitaciones.
- Decisión técnica: utilizar `Creditos.motor(m)` para seleccionar el motor correspondiente, sin modificar el objeto global `Motor`.

## En desarrollo ahora

- 3a-2 está terminado en código y probado en Node.
- Falta que el usuario publique liq-v5 y pruebe la interfaz en navegador.
- Siguiente tarea: 3c-1, verificando primero la integración actual y respetando la decisión de utilizar `Creditos.motor(m)`.

## Próximo paso recomendado

1. Realizar respaldo completo.
2. Publicar liq-v5.
3. Probar 3a-2 con un cliente inventado en perfil limpio, sin nube y con el flag activo.
4. Revisar los archivos actuales para comenzar 3c-1.

### Archivos necesarios para 3c-1

- `creditos.js`
- `lista.js`
- `motor.js`
- `motor-interes.js`
- `creditos-interes.js`
- `index.html` (scripts y funciones que llaman a `Motor`)
- `sw.js`
- `nube.js`

## Pruebas ejecutadas

### Automáticas (Node)

| Componente | Pruebas | Resultado |
|---|---:|---|
| `motor.js` | 14 | Pasan |
| `motor-interes.js` | 23 | Pasan |
| `creditos-interes.js` 3a | 11 | Pasan |
| `creditos-interes.js` 3a-2 | 18 | Pasan |
| **Total** | **66** | **Pasan** |

Las pruebas de formularios utilizan DOM simulado. Las 18 pruebas de 3a-2 incluyen round-trip `aplanar`/`aplicar`.

### Manuales

- Workflow de respaldo: reportado en verde por el usuario.
- Restauración en perfil limpio: reportada como correcta por el usuario.
- Publicación liq-v4: el usuario reportó que no falló nada, con el flag apagado.

### Pendientes de verificación

- Pruebas de interfaz en navegador para 3a y 3a-2.
- Publicación y prueba de liq-v5.
- Integración funcional de tipos nuevos en Créditos, agenda y lista.
- Registro real de pagos de tipos nuevos.
- Reportes e historial de Pagos.
- Pruebas en iPhone y sin conexión.

**Importante:** las 66 pruebas Node no demuestran que toda la aplicación funcione correctamente en navegador ni autorizan el uso de tipos nuevos con datos reales.