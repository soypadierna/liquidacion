const assert = require('assert');
const CF = require('./credito-form.js'), M = require('./motor.js'), I = require('./motor-interes.js');
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const splitCard = t => { t = String(t).trim().replace(/\s+/g, ' '); const m = t.match(/\s*(?:\(#([123])\)|#([123]))$/); return m ? { name: t.slice(0, m.index).trim(), card: m[1] || m[2] } : { name: t, card: '' } };
const amt = t => { const tk = String(t).trim().replace(',', '.').split(/\s+/); let e = 0, s = 0; for (const w of tk) { const m = w.match(/^(s)?(\d+(?:\.\d+)?)$/i); if (!m) return null; m[1] ? s += +m[2] : e += +m[2] } return (e || s) ? { m: e + s, e, s, c: s && !e ? 's' : 'e' } : null };
const cname = c => c.name + (c.card ? ' (#' + c.card + ')' : '');
class Inp { constructor(k, v, m) { this.dataset = { k }; if (m) this.dataset.m = '1'; this._v = String(v == null ? '' : v) } get value() { return this._v } set value(x) { this._v = String(x) } }
class Div { constructor(kind, tipo) { this.dataset = { kind }; if (tipo) this.dataset.tipo = tipo; this.inputs = {}; this.classList = { add() { }, contains: () => false, remove() { } } } querySelector(s) { const m = /data-k=(\w+)/.exec(s); return m ? this.inputs[m[1]] || null : null } }
const FAB = { div: (k, t) => new Div(k, t), input: (f, k, v, m) => { f.inputs[k] = new Inp(k, v, m) } };
const E = (p, o) => Object.assign(CF.nuevoEstado(p, 'Ruta 1'), o);
const P = CF.PRESET;

// 1. presets y cambio de tipo
let s = CF.nuevoEstado(P[1], 'R');
assert.strictEqual(s.modo, 'ref'); assert.strictEqual(s.tipo, 'fija'); assert.strictEqual(s.frec, 'd'); assert.strictEqual(s.pct, ''); assert.strictEqual(s.ruta, 'R');
s = CF.nuevoEstado(P[2]); assert(s.modo === 'nuevo' && s.tipo === 'fija');
s = CF.nuevoEstado(P[3]); assert(s.modo === 'nuevo' && s.tipo === 'interes' && s.pct === '10' && s.frec === 's');
s = CF.nuevoEstado(P[4]); assert(s.modo === 'nuevo' && s.tipo === 'intcap' && s.pct === '20' && s.frec === 's');
s = CF.nuevoEstado(P[5]); assert(s.modo === 'ref' && s.tipo === 'interes');
s = CF.nuevoEstado(P[6]); assert(s.modo === 'ref' && s.tipo === 'intcap');
s = CF.nuevoEstado(P[4]); s.frec = 'q'; s.cap = '50'; s.df = '15,30'; s.pct = '25';
CF.aplicarTipo(s, 'intcap'); assert.strictEqual(s.pct, '25');                 // mismo tipo: no borra
CF.aplicarTipo(s, 'interes'); assert(s.frec === 's' && s.cap === '' && s.df === '' && s.pct === '10');
CF.aplicarTipo(s, 'fija'); assert(s.frec === 'd' && s.pct === '');
s.frec = 's'; CF.aplicarTipo(s, 'intcap'); assert(s.frec === 's' && s.pct === '20');
CF.aplicarPreset(s, P[1]); assert(s.modo === 'ref' && s.tipo === 'fija');

// 2. resolver cliente
const cl = [{ id: 'k1', name: 'Marta', card: '' }, { id: 'k2', name: 'Pedro', card: '1' }, { id: 'k3', name: 'Pedro', card: '2' }, { id: 'k4', name: 'José Pérez', card: '' }];
const dp0 = { norm, splitCard, cname, amt };
const R = t => CF.resolverCliente(t, cl, dp0);
assert.strictEqual(R('').tipo, 'vacio'); assert.strictEqual(R('   ').tipo, 'vacio');
assert.strictEqual(R('marta').tipo, 'existente'); assert.strictEqual(R('marta').c.id, 'k1');
assert.strictEqual(R('Jose Perez').c.id, 'k4');
assert.strictEqual(R('Ana').tipo, 'nuevo');
assert.strictEqual(R('Pedro').tipo, 'ambiguo'); assert.strictEqual(R('Pedro').grupo.length, 2);
assert.strictEqual(R('Pedro (#2)').c.id, 'k3'); assert.strictEqual(R('Pedro #1').c.id, 'k2');
assert.strictEqual(R('Pedro #3').tipo, 'ambiguo');
assert.strictEqual(R('Marta #1').tipo, 'ambiguo');

// 3. validación previa
const exist = { tipo: 'existente', c: cl[0], ant: { id: 'x' } }, sinAnt = { tipo: 'existente', c: cl[0], ant: null };
assert(CF.validarPrevio(E(P[3], {}), { tipo: 'vacio' }).includes('nombre'));
assert(CF.validarPrevio(E(P[3], {}), { tipo: 'ambiguo', motivo: 'varias' }) === 'varias');
assert(CF.validarPrevio(E(P[5], {}), sinAnt).includes('refinanciar'));
assert(CF.validarPrevio(E(P[5], {}), { tipo: 'nuevo' }).includes('refinanciar'));
assert.strictEqual(CF.validarPrevio(E(P[5], {}), exist), '');
assert.strictEqual(CF.validarPrevio(E(P[2], {}), { tipo: 'nuevo' }), '');                          // fijas nuevo: 30 diarias por defecto
assert(CF.validarPrevio(E(P[2], { frec: 's' }), { tipo: 'nuevo' }).includes('cuotas'));
assert(CF.validarPrevio(E(P[1], {}), exist).includes('cuotas'));                                    // refinanciar fijas exige las cuotas
assert.strictEqual(CF.validarPrevio(E(P[1], { cuotas: '10' }), exist), '');

// 4. campos del formulario actual
let c1 = CF.camposLegacy(E(P[2], { texto: ' Ana Gómez ', tel: ' 8888 ', dir: 'Norte', base: ' 1000 ', ub: 'u', nota: 'n' }), { tipo: 'nuevo' }, dp0, null);
assert.strictEqual(c1.kind, 'nue'); assert.strictEqual(c1.tipo, '');
assert.deepStrictEqual({ n: c1.vals.n, tel: c1.vals.tel, dir: c1.vals.dir, b: c1.vals.b, p: c1.vals.p, i: c1.vals.i, q: c1.vals.q, t: c1.vals.t, df: c1.vals.df, ub: c1.vals.ub, nota: c1.vals.nota, jr: c1.vals.jr, en: c1.vals.en },
  { n: 'Ana Gómez', tel: '8888', dir: 'Norte', b: '1000', p: '30d', i: '', q: '', t: '', df: '', ub: 'u', nota: 'n', jr: '', en: '' });
assert.deepStrictEqual(c1.manual, []);
c1 = CF.camposLegacy(E(P[2], { texto: 'Ana', tel: '1', dir: '2', base: '100', frec: 's', cuotas: '8', pct: '20', cuota: '15', total: '120' }), { tipo: 'nuevo' }, dp0, null);
assert.strictEqual(c1.vals.p, '8s'); assert.deepStrictEqual(c1.manual, ['i', 'q', 't']); assert.strictEqual(c1.vals.df, '');
c1 = CF.camposLegacy(E(P[2], { texto: 'Ana', tel: '1', dir: '2', base: '100', frec: 'q', cuotas: '4', df: '15,30' }), { tipo: 'nuevo' }, dp0, null);
assert.strictEqual(c1.vals.p, '4q'); assert.strictEqual(c1.vals.df, '15,30');
c1 = CF.camposLegacy(E(P[2], { texto: 'Ana', tel: '1', dir: '2', base: '100', frec: 'd', cuotas: '4', df: '15' }), { tipo: 'nuevo' }, dp0, null);
assert.strictEqual(c1.vals.df, '');                                                                 // quincena fija solo con quincenal
c1 = CF.camposLegacy(E(P[3], { texto: 'Beto', tel: '1', dir: '2', base: '1000' }), { tipo: 'nuevo' }, dp0, null);
assert.strictEqual(c1.tipo, 'interes'); assert.strictEqual(c1.vals.i, '10'); assert.deepStrictEqual(c1.manual, ['i']);
assert(c1.vals.fr === '' && c1.vals.cap === '' && c1.vals.df === '' && c1.vals.p === '');
c1 = CF.camposLegacy(E(P[4], { texto: 'Carla', tel: '1', dir: '2', base: '1000', frec: 'q', cap: '50', df: '15,30' }), { tipo: 'nuevo' }, dp0, null);
assert(c1.tipo === 'intcap' && c1.vals.fr === 'q' && c1.vals.cap === '50' && c1.vals.df === '15,30' && c1.vals.i === '20');
c1 = CF.camposLegacy(E(P[4], { texto: 'Carla', tel: '1', dir: '2', base: '1000', frec: 's', cap: '50', df: '15,30' }), { tipo: 'nuevo' }, dp0, null);
assert(c1.vals.fr === 's' && c1.vals.df === '');
const pedro = { id: 'k3', name: 'Pedro', card: '2' };
c1 = CF.camposLegacy(E(P[5], { texto: 'Pedro #2', base: '2000', recibi: ' 200 ', jr: 'x', tel: 'no' }), { tipo: 'existente', c: pedro }, dp0, { entregado: 430 });
assert(c1.kind === 'ref' && c1.tipo === 'interes' && c1.vals.n === 'Pedro (#2)' && c1.vals.rc === '200' && c1.vals.en === '430' && c1.vals.jr === 'x' && c1.vals.tel === '');
assert.strictEqual(CF.camposLegacy(E(P[5], { base: '1', entregado: '999' }), { tipo: 'existente', c: pedro }, dp0, { entregado: 430 }).vals.en, '999');
assert.strictEqual(CF.camposLegacy(E(P[5], { base: '1' }), { tipo: 'existente', c: pedro }, dp0, { entregado: -5 }).vals.en, '0');
assert.strictEqual(CF.camposLegacy(E(P[5], { base: '1' }), { tipo: 'existente', c: pedro }, dp0, null).vals.en, '');
c1 = CF.camposLegacy(E({ modo: 'nuevo', tipo: 'interes' }, { texto: 'Pedro #2', base: '800', tel: 'no', ub: 'u' }), { tipo: 'existente', c: pedro }, dp0, null);
assert(c1.kind === 'nue' && c1.vals.n === 'Pedro' && c1.vals.tel === '' && c1.vals.ub === 'u');    // adicional: el nombre sin tarjeta

// 5. formulario oculto: siempre todos los campos
const f = CF.armarDiv(c1, FAB);
assert.strictEqual(f.dataset.kind, 'nue'); assert.strictEqual(f.dataset.tipo, 'interes');
['n', 'rc', 'en', 'b', 'i', 'q', 'p', 't', 'pc', 'df', 'jr', 'tel', 'dir', 'ub', 'r1', 'r2', 'nota', 'fr', 'cap'].forEach(k => assert(f.querySelector('[data-k=' + k + ']'), 'falta ' + k));
assert.strictEqual(f.querySelector('[data-k=i]').dataset.m, '1'); assert(!f.querySelector('[data-k=b]').dataset.m);
assert.strictEqual(CF.armarDiv(CF.camposLegacy(E(P[2], { base: '1' }), { tipo: 'nuevo' }, dp0, null), FAB).dataset.tipo, undefined);

// 6. diálogos
const g = { alert: m => 'A', confirm: m => 'C:' + m, prompt: (m, d) => 'P:' + m };
const orig = { a: g.alert, c: g.confirm, p: g.prompt }, visto = {};
const rr = CF.conDialogos(g, () => {
  g.alert('hola'); visto.a = g.confirm('Ya existe "Ana".\n\nAceptar: es la MISMA persona'); visto.b = g.confirm('Ana\nSolo interés\nInterés por cuota: 100\n\n¿Es correcto?');
  visto.c = g.confirm('El cálculo da 5 y escribiste 6. ¿Guardar tu valor?'); visto.d = g.confirm('Deuda pendiente: 70\n\n¿Guardar? (para SINPE, cancela)');
  visto.p = g.prompt('Ruta del cliente nuevo:'); visto.q = g.prompt('Otra cosa:');
}, 'Ruta 9');
assert.deepStrictEqual(rr.errores, ['hola']);
assert.strictEqual(visto.a, true); assert.strictEqual(visto.b, true);
assert(String(visto.c).startsWith('C:El cálculo')); assert(String(visto.d).startsWith('C:Deuda pendiente'));
assert.strictEqual(visto.p, 'Ruta 9'); assert.strictEqual(visto.q, 'P:Otra cosa:');
assert(g.alert === orig.a && g.confirm === orig.c && g.prompt === orig.p);
try { CF.conDialogos(g, () => { throw new Error('boom') }, '') } catch (e) { assert.strictEqual(e.message, 'boom') }
assert(g.alert === orig.a && g.confirm === orig.c && g.prompt === orig.p);                          // se restauran aunque falle

// 7. vista previa con tus motores
const dpP = { amt, date: '2026-12-02', interesInicial: cr => I.interesInicial(cr), primeraCuota: (a, b, c, d) => M.primeraCuota(a, b, c, d), calendario: (cr, h) => I.calendario(cr, h), saldoAnterior: a => a.saldo, calcFija: () => ({ i: '20', q: '40', t: '1200' }) };
const L = pre => Object.fromEntries(pre.L.map(x => [x[0], x[1]]));
let pre = CF.previa(E(P[3], { base: '1000' }), { tipo: 'nuevo' }, dpP);
assert.strictEqual(L(pre)['Interés por cuota'], '100');
assert.strictEqual(L(pre)['Primeras cuotas'], '2026-12-09, 2026-12-16, 2026-12-23, 2026-12-30');
assert.strictEqual(L(pre)['Entregado al cliente'], '1000'); assert.strictEqual(pre.entregado, null);
assert.strictEqual(L(CF.previa(E(P[4], { base: '1000' }), { tipo: 'nuevo' }, dpP))['Interés por cuota'], '50');                    // 20% mensual ÷ 4
assert.strictEqual(L(CF.previa(E(P[4], { base: '1000', frec: 'q' }), { tipo: 'nuevo' }, dpP))['Interés por cuota'], '100');         // ÷ 2
assert.strictEqual(L(CF.previa(E(P[4], { base: '1000', cap: '50' }), { tipo: 'nuevo' }, dpP))['Capital pactado por cuota'], '50');
assert.strictEqual(L(CF.previa(E(P[3], { base: '1000', primera: '2026-12-10' }), { tipo: 'nuevo' }, dpP))['Primeras cuotas'].slice(0, 10), '2026-12-10');
assert.deepStrictEqual(CF.previa(E(P[3], {}), { tipo: 'nuevo' }, dpP).L, []);                       // sin base no hay vista previa
pre = CF.previa(E(P[5], { base: '2000', recibi: '200' }), { tipo: 'existente', ant: { saldo: 1200 } }, dpP);
assert.strictEqual(L(pre)['Deuda anterior'], '1200'); assert.strictEqual(L(pre)['− Recibí'], '200');
assert.strictEqual(L(pre)['Deuda a cancelar'], '1000'); assert.strictEqual(L(pre)['Entregado al cliente'], '1000'); assert.strictEqual(pre.entregado, 1000);
pre = CF.previa(E(P[5], { base: '500' }), { tipo: 'existente', ant: { saldo: 1200 } }, dpP);
assert.strictEqual(pre.entregado, -700); assert.strictEqual(pre.L.find(x => x[0] === 'Entregado al cliente')[2], true);
pre = CF.previa(E(P[2], { base: '1000' }), { tipo: 'nuevo' }, dpP);
assert.strictEqual(L(pre)['Total a pagar'], '1200'); assert.strictEqual(L(pre)['Cuota'], '40'); assert.strictEqual(L(pre)['Interés'], '20%');
assert.doesNotThrow(() => CF.previa(E(P[2], { base: '1000' }), { tipo: 'nuevo' }, { ...dpP, calcFija: () => { throw new Error('x') } }));

// 8. texto
const h = CF.htmlPrev({ L: [['Interés <x>', '5', true]] });
assert(h.includes('&lt;x&gt;')); assert(h.includes('#d6453d')); assert.strictEqual(CF.htmlPrev({ L: [] }), '');
console.log('Fase 6: OK');