const assert = require('assert'), A = require('./avisos.js');
// 1. estado de la nube: texto del botón ☁ de nube.js + navigator.onLine
assert.deepStrictEqual(A.estadoNube('☁ Sin señal · 3 por subir', true), { tipo: 'offline', pend: 3 });
assert.deepStrictEqual(A.estadoNube('☁ Sin señal', true), { tipo: 'offline', pend: 0 });
assert.deepStrictEqual(A.estadoNube('☁ Al día', true), { tipo: 'ok', pend: 0 });
assert.deepStrictEqual(A.estadoNube('☁ 5 por subir', true), { tipo: 'ok', pend: 5 });     // en línea y subiendo: sin aviso
assert.deepStrictEqual(A.estadoNube('☁ Conectar', false), { tipo: 'offline', pend: 0 });  // sin sesión, pero sin red
assert.deepStrictEqual(A.estadoNube('☁ Error', true), { tipo: 'error', pend: 0 });
assert.strictEqual(A.estadoNube('☁ Error', false).tipo, 'offline');                        // sin red manda sobre error
assert.strictEqual(A.estadoNube('☁ Pausada', false).tipo, 'pausa');                        // pausa manda sobre todo
assert.deepStrictEqual(A.estadoNube(null, undefined), { tipo: 'ok', pend: 0 });
// 2. uso de almacenamiento
const pares = [['liq', 'aaaa'], ['liq_nube', 'bb'], ['otra', 'c'], ['liq_sesion', 'dd']];
assert.strictEqual(A.usoTotal(pares), 34);
assert.deepStrictEqual(A.desglose(pares), { datos: 7, nube: 10, otros: 17 });
assert.strictEqual(A.usoTotal([]), 0);
assert.strictEqual(A.nivelUso(1499999), 'ok'); assert.strictEqual(A.nivelUso(1500000), 'amarillo');
assert.strictEqual(A.nivelUso(2199999), 'amarillo'); assert.strictEqual(A.nivelUso(2200000), 'rojo');
assert.strictEqual(A.pctUso(1250000), 50); assert.strictEqual(A.pctUso(178087), 7);
assert.strictEqual(A.humano(950), '950'); assert.strictEqual(A.humano(95076), '95 mil');
assert.strictEqual(A.humano(1600000), '1,6 M'); assert.strictEqual(A.humano(2500000), '2,5 M');
const tu = A.textoUso(178087, { datos: 95079, nube: 81796, otros: 1212 });
assert(tu.includes('Almacenamiento: 178 mil de ~2,5 M de caracteres (7 %)')); assert(tu.includes('datos 95 mil · sincronización 82 mil · otros 1 mil'));
// 3. qué avisos salen, del más grave al menos grave
let l = A.bannerList({ guardadoErr: 'QuotaExceededError', uso: 2300000, nube: { tipo: 'offline', pend: 2 } });
assert.deepStrictEqual(l.map(b => b.nivel), ['mal', 'mal', 'av']);
assert(l[0].texto.includes('NO está guardado')); assert.strictEqual(l[0].accion, 'exportar');
assert(l[1].texto.includes('casi lleno') && l[1].texto.includes('92 %') && l[1].texto.includes('2,3 M'));
assert(l[2].texto.includes('Sin conexión') && l[2].texto.includes('2 cambio(s) por sincronizar')); assert.strictEqual(l[2].accion, null);
l = A.bannerList({ guardadoErr: '', uso: 1600000, nube: { tipo: 'ok', pend: 0 } });
assert.strictEqual(l.length, 1); assert.strictEqual(l[0].nivel, 'av'); assert(l[0].texto.includes('Almacenamiento al 64 %'));
assert.deepStrictEqual(A.bannerList({ guardadoErr: '', uso: 178087, nube: { tipo: 'ok', pend: 0 } }), []);
assert.deepStrictEqual(A.bannerList({}), []);
l = A.bannerList({ uso: 0, nube: { tipo: 'error', pend: 0 } });
assert.strictEqual(l.length, 1); assert.strictEqual(l[0].accion, 'reintentar'); assert(l[0].texto.includes('No se pudo sincronizar'));
l = A.bannerList({ uso: 0, nube: { tipo: 'pausa', pend: 0 } }); assert(l[0].texto.includes('en pausa'));
l = A.bannerList({ uso: 0, nube: { tipo: 'offline', pend: 0 } }); assert(!l[0].texto.includes('por sincronizar'));
// 4. texto de los avisos
let h = A.htmlBanner({ nivel: 'av', accion: 'reintentar', texto: 'a<b' });
assert(h.includes('a&lt;b')); assert(h.includes('av-av')); assert(h.includes('data-av="reintentar"')); assert(h.includes('Reintentar'));
h = A.htmlBanner({ nivel: 'mal', accion: 'exportar', texto: 'x' }); assert(h.includes('av-mal') && h.includes('Exportar'));
assert(!A.htmlBanner({ nivel: 'av', accion: null, texto: 'x' }).includes('<button'));
console.log('Fase 9b-2b: OK');