# Liquidación — ESTADO (07/12/2026)

- **Versión publicada y confirmada por el usuario:** `liq-v32` (fase 9d). Rama y último commit: no verificables desde aquí (sin acceso al repo).
- **Cómo se trabaja:** el usuario pega el código; Claude no puede ejecutar nada en la máquina del usuario. Lo que Claude prueba (Node, Chrome headless sobre maquetas) se dice siempre aparte de lo que solo el usuario puede probar (app real, iPhone real, sin señal real).

## Estado general
App en uso real. El rediseño de experiencia (DISENO.md) está implementado en lo funcional: tres vistas (Hoy / Clientes / Día), registro desde la fila, deshacer, cierre del día con avisos, tema claro/oscuro, avisos de conexión y almacenamiento, resumen y filtros, PC en tres paneles y ficha de cliente. Queda el **cierre del rediseño**: retirar los botones temporales de carga histórica cuando ya no hagan falta, y pulir detalles menores (ver pendientes).

## Fases terminadas (todas publicadas y confirmadas por el usuario)
- **1–8:** arreglos puntuales (tarjeta #3, conservar `_id` al editar), ficha previa, registro con panel sin `confirm`/`prompt`, registrar desde la lista del día, deshacer y cierre, formulario único de crédito, navegación de 3 pestañas, y el cierre del día con avisos. Módulos: `ficha.js`, `ficha-lista.js`, `deshacer.js`, `cierre.js`, `credito-form.js`, `navegacion.js`, `faltan.js`.
- **9a (liq-v25):** `tema.css` (paleta del prototipo, modo oscuro, campos de 16 px y botones de 44 px, barra inferior en iPhone).
- **9b-1:** índice de rendimiento para `delCliente`. **Descartado** (decisión 50): medido, `delCliente` es ~9–14 % del render.
- **9b-2a:** `resumen.js` (Cobrado / Por cobrar hoy, filtros Debe hoy · Ya pagaron · Todos).
- **9b-2b (liq-v30):** `avisos.js` (sin conexión, sincronización en pausa o con error, almacenamiento al 60 % y 88 %, error al guardar con `save()`).
- **9c (liq-v31):** PC en tres paneles desde 1200 px (lista y cobro a la izquierda, «+ Crédito» y registro rápido al centro, el día a la derecha). Entre 1000 y 1199 px sigue la navegación de 3 botones. `navegacion.js` mueve solo 2 secciones al centro y las devuelve al salir.
- **9d (liq-v32):** `ficha-cliente.js`: tarjeta de solo lectura en la pestaña Clientes (llamar, WhatsApp con 506 para números de 8 dígitos, ruta con el enlace de Maps, dirección, últimos 5 pagos).

## Pruebas
- **Playwright (`pruebas-e2e/`, `npm test`):** última corrida completa reportada tras 9c: 71 pasaron, 6 omitidos, 0 fallas (con `app.spec.js` fijado a 1100 px de ancho por el `beforeEach` de 9c, y `rejilla.spec.js` para la grilla). Tras 9d el usuario confirmó la fase.
- **Node:** `motor`, `motor-interes`, `prueba-fase1/3/4/5/6/7/9b2a/9b2b/9c/9d.js`, `prueba-faltante.js`.
- **Límites:** WebKit con emulación de iPhone no es un iPhone real; el e2e de 9d (`ficha-cliente.spec.js`) usa datos sembrados y bloquea toda red que no sea localhost.
- **Pendiente de endurecer:** `rejilla.spec.js` no bloquea la red externa (con datos vacíos no hay riesgo, pero conviene agregar el mismo `page.route`).

## Rendimiento y almacenamiento (medido)
- ~150 clientes / 64 días: sin problema. WebKit sin problema hasta 300 clientes / 1 año con datos inventados.
- `localStorage`: total ≈ 178 mil caracteres frente a un tope conservador de 2,5 M; crecimiento de ~13 mil por día en una muestra (puede incluir cargas masivas). Avisos en 1,5 M (amarillo) y 2,2 M (rojo).
- «Liberar espacio» (archivar historial) es una fase futura.

## Errores conocidos
1. «Borrar datos» (alta existente) no borra los pagos ya cargados.
2. `Entregado` no se recalcula si se corrige un pago anterior.
3. Errores de consola en producción por peticiones a Supabase sin conexión: ruido normal de la sincronización (se manejan), no se silencian sin tocar `nube.js`.
(Corregidos según el plan: tarjeta #3, `_id` al editar, repregunta de adelanto/justificación al editar un pago, doble conteo del «Recibí».)

## Pendientes por prioridad
**P0 (del usuario)**
1. Terminar la carga histórica de clientes existentes: **todavía faltan clientes**. Hasta que «Faltan datos» llegue a 0 se conservan «Completar», «Activar existente» e «Interés…» (decisión 57).
2. Desactivar el registro público en Supabase.
**P1**
3. Probar en PC `Alt+1`, `Alt+2` y `Ctrl+Z` tras un pago (pueden seguir apuntando a los formularios viejos escondidos).
4. Medir `localStorage` de nuevo tras una semana de uso normal.
5. Columna izquierda de PC más ancha (400 px desde 1400 px): solo CSS, a decidir tras cobrar unos días.
**P2**
6. GitHub Actions que corra `npm test` en cada push.
7. «Liberar espacio» cuando el almacenamiento llegue al amarillo.
8. Optimización preventiva de `Interes.estado` (con perfil y pruebas de salida idéntica) solo si hace falta.
9. Prueba de restauración periódica; aviso de `VERSION` vieja del service worker.
10. Selector de crédito en el panel de cobro cuando el cliente tiene varios (hoy: `#1/#2` y una protección que avisa); estado «Cargando»; editar teléfono/dirección desde la ficha (hoy solo lectura).
11. Multas (preguntar reglas), elegir qué cuota cubre un pago, etiqueta «paz y salvo», Exportar parcial.

## En desarrollo ahora
Nada abierto. Siguiente: cierre del rediseño (retirar botones temporales cuando la carga histórica termine) y, si el usuario lo decide, la fase 9e (ensanchar la columna izquierda).

## Próximo paso recomendado
Que el usuario pruebe los atajos de PC y siga la carga de clientes. Archivos necesarios para el cierre: `index.html`, `creditos.js`, `credito-form.js`, `navegacion.js`, `sw.js`.
