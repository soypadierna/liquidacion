const fs = require('fs'), vm = require('vm'), assert = require('assert');
const CF = require('./credito-form.js'), N = require('./nube.js');
const read = f => fs.readFileSync(f, 'utf8');
const inline = read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
const el = () => new Proxy(function () { }, {
  get: (t, k) => typeof k === 'symbol' ? undefined : ['value', 'innerHTML', 'textContent'].includes(k) ? '' : k === 'dataset' ? {} : k === 'length' ? 0 : k === 'classList' ? { add() { }, remove() { }, contains: () => false, toggle() { } } : el(),
  set: () => true, apply: () => el()
});
class Inp { constructor(k, v, m) { this.dataset = { k }; if (m) this.dataset.m = '1'; this._v = String(v == null ? '' : v) } get value() { return this._v } set value(x) { this._v = String(x) } }
class Div { constructor(kind, tipo) { this.dataset = { kind }; if (tipo) this.dataset.tipo = tipo; this.inputs = {}; this._h = false; const t = this; this.classList = { add: c => { if (c === 'hide') t._h = true }, contains: c => c === 'hide' && t._h, remove() { } } } querySelector(s) { const m = /data-k=(\w+)/.exec(s); return m ? this.inputs[m[1]] || null : null } }
const FAB = { div: (k, t) => new Div(k, t), input: (f, k, v, m) => { f.inputs[k] = new Inp(k, v, m) } };
const G = (ctx, n) => vm.runInContext(n, ctx);

function crearCtx() {
  const ctx = { document: el(), localStorage: {}, console: { log() { }, warn() { }, error: console.error }, MutationObserver: class { observe() { } },
    alert: m => { throw new Error('alert inesperado: ' + m) }, confirm: () => true, prompt: () => 'Ruta 1', addEventListener() { } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(inline, ctx, { filename: 'index.html' });
  ['motor.js', 'motor-interes.js', 'creditos.js', 'creditos-interes.js'].forEach(f => vm.runInContext(read(f), ctx, { filename: f }));
  vm.runInContext("date = '2026-12-02'", ctx);
  const S = G(ctx, 'S');
  S.clients.push({ id: 'k1', name: 'Marta', card: '', route: 'Ruta 1', phone: '1', addr: 'x', loc: '' }, { id: 'k2', name: 'Luis', card: '', route: 'Ruta 1', phone: '2', addr: 'y', loc: '' });
  S.altas.push({ id: 'a1', cli: 'k1', desde: '2026-11-18', frecuencia: 'diario', modo: 'cada15', diasFijos: [], cuota: 10, saldoInicial: 100, primera: '2026-11-19', atrasadas: 0 },
    { id: 'a2', cli: 'k2', desde: '2026-11-18', tipo: 'interes', frecuencia: 'semanal', modo: 'cada15', diasFijos: [], base: 1000, pct: 10, primera: '2026-11-25', capCuota: 0, recalculos: [], cambiosCap: [] });
  return ctx;
}
function dpDe(ctx) {
  const date = G(ctx, 'date'), cname = G(ctx, 'cname');
  return { amt: G(ctx, 'amt'), norm: G(ctx, 'norm'), splitCard: G(ctx, 'splitCard'), cname, date,
    interesInicial: cr => ctx.Interes.interesInicial(cr), primeraCuota: (a, b, c, d) => ctx.Motor.primeraCuota(a, b, c, d), calendario: (cr, h) => ctx.Interes.calendario(cr, h),
    saldoAnterior: ant => ant.motor.tipo ? ctx.Interes.cancelarMonto(ant.motor, date) : ctx.Creditos.situacion(ant, date).saldo,
    calcFija: (s, r) => { const f = CF.armarDiv(CF.camposLegacy(s, r || { tipo: 'vacio' }, { cname }, null), FAB); ctx.calc(f); return { i: f.inputs.i.value, q: f.inputs.q.value, t: f.inputs.t.value } } };
}
const abiertoDe = (ctx, c) => { const date = G(ctx, 'date'), l = ctx.Creditos.delCliente(c.id).filter(x => x.desde <= date || x.inicio <= date); for (let i = l.length - 1; i >= 0; i--) if (!ctx.Creditos.situacion(l[i], date).cerrado) return l[i]; return null };

// A = lo que escribiría el usuario en el formulario actual
const KEYS = { nue: ['n', 'tel', 'dir', 'ub', 'r1', 'r2', 'nota', 'b', 'i', 'q', 'p', 't', 'pc', 'df'], ref: ['n', 'rc', 'en', 'b', 'i', 'q', 'p', 't', 'pc', 'df', 'jr'] };
function correrA(ctx, kind, tipo, vals, manual) {
  const f = new Div(kind, tipo), llaves = tipo === 'intcap' ? [...KEYS[kind], 'fr', 'cap'] : KEYS[kind];
  llaves.forEach(k => FAB.input(f, k, vals[k] || '', manual.includes(k)));
  if (!tipo) ctx.calc(f);
  ctx.saveForm(f);
  assert.strictEqual(f.classList.contains('hide'), true, 'A no guardó');
}
// B = el formulario único
function correrB(ctx, st) {
  const S = G(ctx, 'S'), dp = dpDe(ctx), r = CF.resolverCliente(st.texto, S.clients, dp);
  if (r.tipo === 'existente' && r.c) r.ant = abiertoDe(ctx, r.c);
  assert.strictEqual(CF.validarPrevio(st, r), '');
  const pre = CF.previa(st, r, dp), cl = CF.camposLegacy(st, r, dp, pre), f = CF.armarDiv(cl, FAB);
  if (!cl.tipo) ctx.calc(f);
  const res = CF.conDialogos(ctx, () => ctx.saveForm(f), st.ruta);
  assert.strictEqual(f.classList.contains('hide'), true, 'B no guardó: ' + res.errores.join(' | '));
}
function canon(ctx) {
  const S = G(ctx, 'S'), j = JSON.stringify({ clients: S.clients, altas: S.altas, days: S.days }), ids = {}; let n = 0;
  return JSON.parse(j.replace(/"[0-9a-z]{12,}"/g, m => ids[m] || (ids[m] = '"ID' + (++n) + '"')));
}
const E = (p, o) => Object.assign(CF.nuevoEstado(p, 'Ruta 1'), o), P = CF.PRESET;
const casos = [
  ['Alt+2 fijas, cliente nuevo', E(P[2], { texto: 'Ana Gómez', tel: '8888-1111', dir: 'Barrio Norte', base: '1000' }), ['nue', '', { n: 'Ana Gómez', tel: '8888-1111', dir: 'Barrio Norte', b: '1000' }, []]],
  ['Alt+3 solo interés, cliente nuevo', E(P[3], { texto: 'Beto Mora', tel: '8888-2222', dir: 'Centro', base: '1000' }), ['nue', 'interes', { n: 'Beto Mora', tel: '8888-2222', dir: 'Centro', b: '1000', i: '10' }, ['i']]],
  ['Alt+4 interés + capital, quincena fija', E(P[4], { texto: 'Carla Soto', tel: '8888-3333', dir: 'Sur', base: '1000', frec: 'q', cap: '50', df: '15,30' }), ['nue', 'intcap', { n: 'Carla Soto', tel: '8888-3333', dir: 'Sur', b: '1000', i: '20', fr: 'q', cap: '50', df: '15,30' }, ['i']]],
  ['Alt+1 refinanciado fijas (Marta, Recibí 30)', E(P[1], { texto: 'Marta', base: '500', cuotas: '10', pct: '20', recibi: '30', jr: 'prueba' }), ['ref', '', { n: 'Marta', rc: '30', b: '500', i: '20', p: '10d', jr: 'prueba' }, ['i']]],
  ['Alt+5 refinanciar a solo interés (Luis)', E(P[5], { texto: 'Luis', base: '2000' }), ['ref', 'interes', { n: 'Luis', b: '2000', i: '10' }, ['i']]],
  ['Alt+6 refinanciar a interés + capital (Marta)', E(P[6], { texto: 'Marta', base: '500', cap: '50' }), ['ref', 'intcap', { n: 'Marta', b: '500', i: '20', fr: 's', cap: '50' }, ['i']]],
  ['Nuevo adicional solo interés (Marta)', E({ modo: 'nuevo', tipo: 'interes' }, { texto: 'Marta', base: '800' }), ['nue', 'interes', { n: 'Marta', b: '800', i: '10' }, ['i']]]
];
const cj = S => ({ clients: S.clients, altas: S.altas, days: Object.fromEntries(Object.entries(S.days).filter(([, d]) => ['e', 'ref', 'nue', 'gas', 'ext'].some(l => (d[l] || []).length))) });
for (const [nombre, st, A] of casos) {
  const ca = crearCtx(), cb = crearCtx();
  correrA(ca, ...A); correrB(cb, st);
  assert.deepStrictEqual(canon(cb), canon(ca), nombre + ': el registro difiere del formulario actual');
  const S = G(cb, 'S'), dia = S.days['2026-12-02'];
  assert(dia.nue.length + dia.ref.length === 1, nombre + ': debía crear un registro');
  // ida y vuelta de la sincronización
  const m = N.aplanar(S), Rb = N.base0(); m.forEach((v, k) => N.aplicar(Rb, k, v));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cj(Rb))), JSON.parse(JSON.stringify(cj(S))), nombre + ': ida y vuelta aplanar/aplicar');
  console.log('  ok:', nombre);
}
// detalles que no deben variar
const cb = crearCtx(); correrB(cb, casos[3][1]);
const ref = G(cb, 'S').days['2026-12-02'].ref[0];
assert.strictEqual(ref.en.m, 430); assert.strictEqual(ref.rc.m, 30); assert.strictEqual(ref.nq, 10); assert.strictEqual(ref.jr, 'prueba');
console.log('Fase 6 (tuberías): OK');