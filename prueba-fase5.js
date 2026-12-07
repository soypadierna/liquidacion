const assert = require('assert'), D = require('./deshacer.js'), C = require('./cierre.js');
const clon = o => JSON.parse(JSON.stringify(o));
const F = '2026-12-02';
const mk = () => ({
  clients: [{ id: 'k1', name: 'Marta', card: '' }, { id: 'k2', name: 'Pedro', card: '2' }],
  altas: [{ id: 'a1', cli: 'k2', desde: '2026-11-18', tipo: 'interes', recalculos: [{ fecha: '2026-12-01' }], cambiosCap: [] }],
  reagendas: [], zonas: {},
  days: {
    [F]: { base: '', km: '', notas: 'nota', e: [{ id: 'k1', nm: 'Marta', e: 5, s: 0, k: 'p', c: 0 }], ref: [],
      nue: [{ _id: 'n1', n: 'Luis', b: { m: 100 }, cr: { id: 'c1', cli: 'k3' }, tipo: 'interes', recalculos: [{ fecha: F }], cambiosCap: [] }], gas: [], ext: [] },
    '2026-12-03': { base: '5', km: '', notas: '', e: [], ref: [], nue: [], gas: [], ext: [] } // vacío: no cuenta
  }
});
const vacio = (base, e) => ({ base, km: '', notas: '', e: e || [], ref: [], nue: [], gas: [], ext: [] });
const pagoM = { id: 'k1', nm: 'Marta', e: 1, s: 0, k: 'p', c: 0 };

// 1. proyectar: sin base/km/notas ni días vacíos
let S = mk(), p = D.proyectar(S);
assert(!('2026-12-03' in p.days));
assert(!('base' in p.days[F]) && !('km' in p.days[F]) && !('notas' in p.days[F]));
assert.strictEqual(p.days[F].e.length, 1);

// 2. firma: ignora base/km/notas, _id y días vacíos; detecta un pago cambiado
const f0 = D.firma(D.proyectar(S));
S.days[F].notas = 'otra'; S.days[F].base = '9'; S.days[F].nue[0]._id = 'zzz'; S.days['2026-12-04'] = vacio('');
assert.strictEqual(D.firma(D.proyectar(S)), f0);
S.days[F].e[0].e = 6;
assert.notStrictEqual(D.firma(D.proyectar(S)), f0);

// 3. restaurar: vuelve al estado anterior y conserva lo escrito en base/notas
S = mk();
const foto0 = D.foto(D.proyectar(S)), f1 = D.firma(D.proyectar(S));
S.days[F].e.push({ id: 'k2', nm: 'Pedro #2', e: 7, s: 0, k: 'p', c: 0 });
S.days[F].nue = [];
S.days[F].gas.push({ t: 'Gasolina', m: 3, ch: 'e' });
S.days[F].notas = 'escrita después'; S.days[F].base = '77';
S.days['2026-12-05'] = vacio('', [pagoM]);
S.days['2026-12-06'] = vacio('9', [pagoM]);
S.reagendas.push({ id: 'r1' }); S.clients.push({ id: 'k9', name: 'Nuevo', card: '' });
D.restaurar(S, foto0);
assert.strictEqual(D.firma(D.proyectar(S)), f1);
assert.strictEqual(S.days[F].notas, 'escrita después'); assert.strictEqual(S.days[F].base, '77');
assert(!S.days['2026-12-05']);                                                    // día creado por la acción: se borra
assert.strictEqual(S.days['2026-12-06'].e.length, 0); assert.strictEqual(S.days['2026-12-06'].base, '9'); // con base escrita: se conserva, sin movimientos
assert.strictEqual(S.reagendas.length, 0); assert.strictEqual(S.clients.length, 2);
S = mk(); const foto1 = D.foto(D.proyectar(S)); delete S.days[F]; D.restaurar(S, foto1);   // día borrado: se recrea
assert.strictEqual(S.days[F].e.length, 1); assert.strictEqual(S.days[F].base, '');

// 4. _id: un registro que no tenía _id en la copia recupera el que tiene ahora
S = mk(); delete S.days[F].nue[0]._id;
const foto2 = D.foto(D.proyectar(S));
S.days[F].nue[0]._id = 'n9';
S.days[F].e.push({ id: 'k2', nm: 'Pedro #2', e: 7, s: 0, k: 'p', c: 0 });
D.restaurar(S, foto2);
assert.strictEqual(S.days[F].nue[0]._id, 'n9'); assert.strictEqual(S.days[F].e.length, 1);

// 5. describir
const lab = mut => { const s = mk(), a = clon(D.proyectar(s)); mut(s); return D.describir(a, clon(D.proyectar(s))) };
const pedro = k => ({ id: 'k2', nm: 'Pedro #2', e: k === 'p' ? 7 : 0, s: 0, k, c: 0 });
assert.strictEqual(lab(() => { }), 'Cambio guardado');
assert.strictEqual(lab(s => s.days[F].e.push(pedro('p'))), 'Pago de Pedro #2 guardado');
assert.strictEqual(lab(s => { s.days[F].e[0].e = 6 }), 'Pago de Marta cambiado');
assert.strictEqual(lab(s => { s.days[F].e = [] }), 'Registro de Marta borrado');
assert.strictEqual(lab(s => s.days[F].e.push(pedro('x'))), 'Pedro #2: no pagó');
assert.strictEqual(lab(s => s.days[F].e.push(pedro('a'))), 'Pedro #2: pagó a Andrés');
assert.strictEqual(lab(s => { s.days[F].res = { k1: 'no dio' } }), 'Resultado de Marta: no dio');
assert.strictEqual(lab(s => s.days[F].gas.push({ t: 'Gasolina', m: 3, ch: 'e' })), 'Gasto guardado: Gasolina');
assert.strictEqual(lab(s => s.days[F].ext.push({ t: 'Venta', m: 3, ch: 'e' })), 'Ingreso extra guardado: Venta');
assert.strictEqual(lab(s => s.days[F].nue.push({ n: 'Ana', b: { m: 50 } })), 'Nuevo guardado: Ana');
assert.strictEqual(lab(s => { s.days[F].nue[0].recalculos = [] }), 'Recálculo de interés quitado');
assert.strictEqual(lab(s => s.days[F].nue[0].recalculos.push({ fecha: '2026-12-03' })), 'Recálculo de interés guardado');
assert.strictEqual(lab(s => { s.days[F].nue[0].cambiosCap = [{ fecha: F, valor: 5 }] }), 'Capital pactado cambiado');
assert.strictEqual(lab(s => s.altas[0].recalculos.pop()), 'Recálculo de interés quitado');
assert.strictEqual(lab(s => { s.altas[0].cambiosCap = [{ fecha: F, valor: 5 }] }), 'Capital pactado cambiado');
assert.strictEqual(lab(s => s.reagendas.push({ id: 'r1' })), 'Reagenda guardada');
assert.strictEqual(lab(s => s.clients.push({ id: 'k9', name: 'Nuevo', card: '' })), 'Cliente agregado');
assert.strictEqual(lab(s => { s.clients[0].zona = 'Norte' }), 'Cliente actualizado');
assert.strictEqual(lab(s => { s.zonas.R1 = ['A'] }), 'Zonas cambiadas');

// 6. quitar recálculo / cambio de capital de hoy (también en créditos de Refinanciado)
S = mk();
assert.strictEqual(D.hayDeHoy(S, 'a1', 'recalculos', '2026-12-01'), true);
assert.strictEqual(D.hayDeHoy(S, 'a1', 'recalculos', F), false);
assert.strictEqual(D.hayDeHoy(S, 'c1', 'recalculos', F), true);   // Nuevo
assert.strictEqual(D.hayDeHoy(S, 'zz', 'recalculos', F), false);
S.days[F].ref.push({ tipo: 'intcap', cr: { id: 'c9', cli: 'k1' }, cambiosCap: [{ fecha: '2026-11-20', valor: 3 }, { fecha: F, valor: 5 }] });
assert.strictEqual(D.hayDeHoy(S, 'c9', 'cambiosCap', F), true);   // Refinanciado
assert.strictEqual(D.quitarDeHoy(S, 'c9', 'cambiosCap', F), true);
assert.deepStrictEqual(S.days[F].ref[0].cambiosCap, [{ fecha: '2026-11-20', valor: 3 }]);
assert.strictEqual(D.quitarDeHoy(S, 'c9', 'cambiosCap', F), false); // el de otro día no se toca
assert.strictEqual(D.quitarDeHoy(S, 'a1', 'recalculos', F), false); assert.strictEqual(S.altas[0].recalculos.length, 1);
assert.strictEqual(D.quitarDeHoy(S, 'a1', 'recalculos', '2026-12-01'), true); assert.strictEqual(S.altas[0].recalculos.length, 0);

// 7. cierre: avisos
assert.strictEqual(C.parseContado(''), null); assert.strictEqual(C.parseContado('480'), 480);
assert.strictEqual(C.parseContado('480,5'), 480.5); assert.strictEqual(C.parseContado('abc'), null);
assert.strictEqual(C.lista(['a', 'b', 'c']), 'a, b, c');
assert.strictEqual(C.lista(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']), '1, 2, 3, 4, 5, 6, 7, 8 y 2 más');
const r = C.avisos([{ nombre: '<b>Marta</b>', sinDatos: false, listo: false }, { nombre: 'Ana', sinDatos: true, listo: false }, { nombre: 'Luis', sinDatos: false, listo: true }],
  [{ nm: 'Pedro', sobra: 0, sinJustificar: true }, { nm: 'Rosa', sobra: 100, sinJustificar: false }], 500, 480);
assert.deepStrictEqual(r.sinRes, ['<b>Marta</b>']);   // «Faltan datos» no cuenta
assert.deepStrictEqual(r.sinJust, ['Pedro']); assert.deepStrictEqual(r.supera, [{ nm: 'Rosa', v: 100 }]); assert.strictEqual(r.dif, -20);
const h = C.htmlAvisos(r);
assert(h.includes('1 sin pago ni resultado: &lt;b&gt;Marta')); assert(h.includes('1 pago(s) con faltante sin justificar: Pedro'));
assert(h.includes('superan la deuda')); assert(h.includes('Rosa +100'));
assert.strictEqual(C.contar(r), 4); assert(C.htmlDif(r, 500).includes('Diferencia de -20'));
const ok = C.avisos([{ nombre: 'Luis', sinDatos: false, listo: true }], [], 500, 500);
assert.strictEqual(C.contar(ok), 0); assert(C.htmlAvisos(ok).includes('✔ Todos')); assert(C.htmlDif(ok, 500).includes('✔ La caja cuadra'));
assert.strictEqual(C.avisos(null, [], 0, null).sinRes, null);
assert.strictEqual(C.htmlDif(C.avisos([], [], 500, null), 500), '');
assert.strictEqual(C.avisos([], [], 500, 500.5).dif, 0.5);
console.log('Fase 5: OK');