const fs = require('fs'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync('index.html', 'utf8');
const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const el = () => new Proxy(function () { }, {
  get: (t, k) => typeof k === 'symbol' ? undefined : ['value', 'innerHTML', 'textContent'].includes(k) ? '' : k === 'dataset' ? {} : k === 'length' ? 0 : k === 'classList' ? { add() { }, remove() { }, contains: () => false, toggle() { } } : el(),
  set: () => true, apply: () => el()
});
const ctx = { document: el(), localStorage: {}, alert: m => { throw new Error('alert: ' + m) }, confirm: () => true, prompt: () => '', console };
vm.createContext(ctx);
vm.runInContext(src + ';globalThis.__t={splitCard,saveForm,day};', ctx);
const T = ctx.__t;

// 1. splitCard
assert.deepStrictEqual({ ...T.splitCard('Marta Pérez #3') }, { name: 'Marta Pérez', card: '3' });
assert.deepStrictEqual({ ...T.splitCard('Marta (#3)') }, { name: 'Marta', card: '3' });
assert.strictEqual(T.splitCard('Marta #1').card, '1');
assert.strictEqual(T.splitCard('Marta #2').card, '2');
assert.deepStrictEqual({ ...T.splitCard('Marta #4') }, { name: 'Marta #4', card: '' });
assert.deepStrictEqual({ ...T.splitCard('Marta') }, { name: 'Marta', card: '' });
// 2. no queda la regex vieja (splitCard y masivo)
assert(!/\[12\]/.test(src), 'queda un [12]');
assert(/#\(\[123\]\)\$/.test(src), 'falta el masivo con [123]');

// 3. editar conserva _id
const campos = { n: 'Marta', b: '5000', i: '20', q: '250', t: '6000', p: '24d' };
const form = ed => ({ dataset: { kind: 'nue', ...(ed !== undefined ? { ed } : {}) }, classList: { add() { } },
  querySelector: s => ({ value: campos[s.match(/data-k=(\w+)/)[1]] || '' }) });
const viejo = { _id: 'abc123', n: 'Marta', b: { m: 5000, e: 5000, s: 0, c: 'e' }, i: '20', q: '250', t: '6000', nq: 24, pu: 'd' };
T.day().nue.push(viejo);
T.saveForm(form('0'));
assert.strictEqual(T.day().nue.length, 1);
assert.strictEqual(T.day().nue[0]._id, 'abc123');
assert.notStrictEqual(T.day().nue[0], viejo); // se reemplazó, pero con el mismo _id
// registro viejo sin _id: sigue sin _id (aplanar le asigna uno luego)
T.day().nue[0] = { n: 'Marta', b: { m: 5000, e: 5000, s: 0, c: 'e' }, i: '20', q: '250', t: '6000', nq: 24, pu: 'd' };
T.saveForm(form('0'));
assert.strictEqual(T.day().nue[0]._id, undefined);
// registro nuevo: se agrega
T.saveForm(form());
assert.strictEqual(T.day().nue.length, 2);
console.log('Fase 1: OK');