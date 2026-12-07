// Fase 9c: lógica pura de navegacion.js para tres paneles. Ejecutar: node prueba-fase9c.js
const assert = require('assert'), N = require('./navegacion.js');
const S = ['base', 'reg', 'cred', 'ref', 'nue', 'gas', 'notas', 'rep'];
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++ };
// sin rejilla: igual que la fase 7
ok(JSON.stringify(Object.keys(N.plan('hoy').sec).filter(k => N.plan('hoy').sec[k])) === '["reg","cred"]', 'hoy sin rejilla');
ok(N.plan('dia').legado === 'liq', 'dia sin rejilla');
// con rejilla: Hoy muestra todas las secciones, Día no existe (equivale a Hoy), Clientes no cambia
ok(S.every(k => N.plan('hoy', true).sec[k]), 'hoy rejilla: todas');
ok(N.plan('dia', true).legado === 'lis' && S.every(k => N.plan('dia', true).sec[k]), 'dia -> hoy en rejilla');
ok(JSON.stringify(N.plan('clientes', true)) === JSON.stringify(N.plan('clientes')), 'clientes igual en rejilla');
ok(N.plan('hoy', true).cont.lis.visible && N.plan('hoy', true).cont.liq.visible && !N.plan('hoy', true).cont.cre.visible, 'contenedores hoy rejilla');
ok(N.plan('zzz', true) === null, 'vista inválida');
console.log('prueba-fase9c: ' + n + ' comprobaciones OK');
