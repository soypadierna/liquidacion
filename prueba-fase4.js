const assert = require('assert'), L = require('./ficha-lista.js');
// Copia de amt y parseEntry de index.html
const amt = t => { const tk = String(t).trim().replace(',', '.').split(/\s+/); let e = 0, s = 0; for (const w of tk) { const m = w.match(/^(s)?(\d+(?:\.\d+)?)$/i); if (!m) return null; m[1] ? s += +m[2] : e += +m[2] } return (e || s) ? { m: e + s, e, s, c: s && !e ? 's' : 'e' } : null };
function parseEntry(t) {
  const tk = t.trim().split(/\s+/), r = { e: 0, s: 0, k: null, c: 0 }; let i = tk.length;
  while (i > 0) { const w = tk[i - 1].toLowerCase(); if (w === 'x' || w === 'a') { r.k = w; i-- } else if (w === 'c') { r.c = 1; i-- } else { const a = amt(w); if (a) { r[a.c] += a.m; r.k = 'p'; i-- } else break } }
  r.q = tk.slice(0, i).join(' '); return r
}
// 1. textoDe
assert.strictEqual(L.textoDe(null), '');
assert.strictEqual(L.textoDe({ k: 'p', e: 30, s: 20, c: 0 }), '30 s20');
assert.strictEqual(L.textoDe({ k: 'p', e: 0, s: 15, c: 0 }), 's15');
assert.strictEqual(L.textoDe({ k: 'p', e: 5, s: 0, c: 1 }), '5 c');
assert.strictEqual(L.textoDe({ k: 'x' }), 'x'); assert.strictEqual(L.textoDe({ k: 'a', c: 0 }), 'a');
// 2. interpretar
let i = L.interpretar('5', parseEntry);
assert.strictEqual(i.tipo, 'pago'); assert.strictEqual(i.monto, 5); assert.strictEqual(i.p.e, 5);
i = L.interpretar('5 s3', parseEntry); assert.strictEqual(i.monto, 8); assert.strictEqual(i.p.e, 5); assert.strictEqual(i.p.s, 3);
i = L.interpretar('s3', parseEntry); assert.strictEqual(i.tipo, 'pago'); assert.strictEqual(i.p.s, 3);
i = L.interpretar('5 c', parseEntry); assert.strictEqual(i.tipo, 'pago'); assert.strictEqual(i.p.c, 1);
assert.strictEqual(L.interpretar('x', parseEntry).tipo, 'marca'); assert.strictEqual(L.interpretar('a', parseEntry).tipo, 'marca');
assert.strictEqual(L.interpretar('c', parseEntry).tipo, 'invalido');       // falta el monto
assert.strictEqual(L.interpretar('marta 5', parseEntry).tipo, 'invalido'); // aquí no se escribe el nombre
assert.strictEqual(L.interpretar('0', parseEntry).tipo, 'invalido');
assert.strictEqual(L.interpretar('', parseEntry).tipo, 'vacio'); assert.strictEqual(L.interpretar('   ', parseEntry).tipo, 'vacio');
// 3. editar: lo guardado vuelve a leerse igual
for (const x of [{ k: 'p', e: 30, s: 20, c: 1 }, { k: 'p', e: 5, s: 0, c: 0 }, { k: 'p', e: 0, s: 15, c: 0 }, { k: 'p', e: 12.5, s: 0, c: 0 }]) {
  const r = L.interpretar(L.textoDe(x), parseEntry);
  assert.strictEqual(r.tipo, 'pago'); assert.strictEqual(r.p.e, x.e); assert.strictEqual(r.p.s, x.s); assert.strictEqual(r.p.c, x.c);
}
// 4. rápidos
assert.deepStrictEqual(L.rapidos({ base: { tipo: 'interes', deber: 200, cancelar: 1200 } }), [{ t: 'Mínimo', v: 200 }, { t: 'Cancelar', v: 1200 }]);
assert.deepStrictEqual(L.rapidos({ base: { tipo: 'fija', deber: 60, saldo: 100 } }), [{ t: 'Mínimo', v: 60 }, { t: 'Cancelar', v: 100 }]);
assert.deepStrictEqual(L.rapidos({ base: { tipo: 'intcap', deber: 0, cancelar: 500 } }), [{ t: 'Cancelar', v: 500 }]);
assert.deepStrictEqual(L.rapidos({ refHoy: true, base: null }), []);
assert.deepStrictEqual(L.rapidos({ base: null }), []);
assert.deepStrictEqual(L.rapidos(null), []);
// 5. x / a: mismo e[] que commit, uno por cliente y día
const d = { e: [{ id: 'k1', nm: 'Marta', e: 5, s: 0, k: 'p', c: 0 }, { id: 'k2', nm: 'Pedro', e: 7, s: 0, k: 'p', c: 0 }] };
const o = L.registrarMarca(d, { id: 'k1' }, 'Marta', parseEntry('x'));
assert.strictEqual(d.e.length, 2); assert.strictEqual(d.e[0].id, 'k2'); assert.strictEqual(d.e[1], o);
assert.deepStrictEqual({ ...o }, { id: 'k1', nm: 'Marta', e: 0, s: 0, k: 'x', c: 0 });
assert.strictEqual(L.registrarMarca(d, { id: 'k1' }, 'Marta', parseEntry('a')).k, 'a'); assert.strictEqual(d.e.length, 2);
// 6. resultados rápidos: mismo d.res que el select
const dia = {}; L.ponerResultado(dia, 'k1', 'no dio'); L.ponerResultado(dia, 'k2', 'no está');
assert.deepStrictEqual(dia.res, { k1: 'no dio', k2: 'no está' });
L.ponerResultado(dia, 'k1', 'no contestó'); assert.strictEqual(dia.res.k1, 'no contestó'); assert.strictEqual(dia.res.k2, 'no está');
console.log('Fase 4: OK');