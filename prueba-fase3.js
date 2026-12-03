const assert = require('assert');
const M = require('./motor.js'), I = require('./motor-interes.js'), F = require('./ficha.js');
const MT = m => m.tipo ? I : M;
function situacion(c, f) { // copia de Creditos.situacion
  const m = c.motor, e = MT(m).estado(m, f);
  if (c.ref && c.ref.inicio <= f) return { cerrado: 'Saldado por refinanciación', saldo: 0, e };
  if (m.tipo) {
    if (e.cierre) return { cerrado: 'Cancelado', saldo: 0, e };
    if (m.cierre && m.cierre.fecha < f) return { cerrado: 'Reemplazado', saldo: 0, e };
    return { cerrado: null, saldo: e.saldo, e };
  }
  if (m.pagos.some(p => p.c && p.fecha <= f)) return { cerrado: 'Cancelado', saldo: 0, e };
  if (e.saldo <= 0) return { cerrado: 'Pagado', saldo: 0, e };
  return { cerrado: null, saldo: e.saldo, e };
}
const deps = { motor: MT, situacion, norm: s => s.toLowerCase(), nombre: c => c.name };
const HOY = '2026-12-02';
const interes = { id: 'b', inicio: '2026-11-20', desde: '2026-11-20', ref: null, motor: { tipo: 'interes', frecuencia: 'semanal', modo: 'cada15', diasFijos: [], base: 1000, pct: 10, primera: '2026-11-25', capCuota: 0, cambiosCap: [], recalculos: [], pagos: [], reagendas: [], cierre: null } };
const b = F.base(interes, HOY, HOY, deps);
const E = (o = {}) => ({ adel: false, just: '', conf: '', ...o });

// 1. adelanto: 350 = 100 vigente + 100 atrasada + 150 (a capital, o a adelantar cuotas)
let pl = F.planPago(b, HOY, 350, false, E(), deps);
assert.strictEqual(pl.sin.interes, 200); assert.strictEqual(pl.sin.capital, 150); assert.strictEqual(pl.sin.capitalDespues, 850);
assert.strictEqual(pl.con.interes, 350); assert.strictEqual(pl.con.capital, 0); assert.strictEqual(pl.con.adelanto, 150);
assert.strictEqual(pl.cambia, true); assert.strictEqual(pl.adel, false);
assert.deepStrictEqual(pl.pv, pl.sin); assert.strictEqual(pl.listo, true); assert.strictEqual(pl.falta, false);
pl = F.planPago(b, HOY, 350, false, E({ adel: true }), deps);
assert.strictEqual(pl.adel, true); assert.strictEqual(pl.pv.interes, 350); assert.strictEqual(pl.pv.capital, 0);
assert.strictEqual(pl.pv.adelanto, 150); assert.strictEqual(pl.pv.capitalDespues, 1000);

// 2. faltante: 60 no cubre el interés de hoy (100). El adelanto marcado se descarta porque no cambia nada
pl = F.planPago(b, HOY, 60, false, E({ adel: true }), deps);
assert.strictEqual(pl.cambia, false); assert.strictEqual(pl.adel, false); assert.strictEqual(pl.descartaAdel, true);
assert.strictEqual(pl.falta, true); assert.strictEqual(pl.just, ''); assert.strictEqual(pl.listo, false);
assert.strictEqual(F.accion(pl, E(), F.firmaDe(60, false, pl)), 'justificar');
pl = F.planPago(b, HOY, 60, false, E({ just: '  estaba enfermo ' }), deps);
assert.strictEqual(pl.just, 'estaba enfermo'); assert.strictEqual(pl.listo, true);
assert.strictEqual(F.accion(pl, E(), F.firmaDe(60, false, pl)), 'guardar');

// 3. sin faltante ni supera: guarda directo
pl = F.planPago(b, HOY, 250, false, E(), deps);
assert.strictEqual(pl.falta, false); assert.strictEqual(pl.supera, false);
assert.strictEqual(F.accion(pl, E(), F.firmaDe(250, false, pl)), 'guardar');

// 4. supera la deuda: no bloquea, pide un segundo toque sobre el mismo pago
pl = F.planPago(b, HOY, 1300, false, E(), deps);
assert.strictEqual(pl.supera, true);
const firma = F.firmaDe(1300, false, pl);
assert.strictEqual(F.accion(pl, E(), firma), 'confirmar');
assert.strictEqual(F.accion(pl, E({ conf: firma }), firma), 'guardar');
assert.strictEqual(F.accion(pl, E({ conf: F.firmaDe(1200, false, pl) }), firma), 'confirmar'); // cambió el monto: vuelve a pedir
assert.strictEqual(F.accion({ cerrado: true }, E(), ''), 'cerrado');

// 5. registrarPago: mismo e[] de siempre, uno por cliente y día
const d = { e: [{ id: 'k1', nm: 'Marta', e: 5, s: 0, k: 'p', c: 0 }, { id: 'k2', nm: 'Pedro', e: 7, s: 0, k: 'p', c: 0 }] };
const o = F.registrarPago(d, { id: 'k1' }, 'Marta', { e: 30, s: 20, c: 0 }, true, 'enfermo');
assert.strictEqual(d.e.length, 2); assert.strictEqual(d.e[0].id, 'k2'); assert.strictEqual(d.e[1], o);
assert.deepStrictEqual({ ...o }, { id: 'k1', nm: 'Marta', e: 30, s: 20, k: 'p', c: 0, adelanto: true, just: 'enfermo' });
const o2 = F.registrarPago(d, { id: 'k1' }, 'Marta', { e: 10, s: 0, c: 1 }, false, '');
assert(!('adelanto' in o2) && !('just' in o2)); assert.strictEqual(o2.c, 1); assert.strictEqual(d.e.length, 2);

// 6. editar: el panel arranca con lo del pago de hoy
const S = { days: { [HOY]: { e: [{ id: 'k1', k: 'p', e: 1, s: 0, adelanto: true, just: 'x' }, { id: 'k2', k: 'x' }] } } };
assert.deepStrictEqual(F.estadoInicial(S, 'k1', HOY), { adel: true, just: 'x' });
assert.deepStrictEqual(F.estadoInicial(S, 'k2', HOY), { adel: false, just: '' });
assert.deepStrictEqual(F.estadoInicial(S, 'k3', HOY), { adel: false, just: '' });
assert.deepStrictEqual(F.estadoInicial({ days: {} }, 'k1', HOY), { adel: false, just: '' });

// 7. refinanciado hoy: el Recibí viene del ref[]
const cli = { id: 'k1', name: 'Marta' };
const noLlamar = { ...deps, delCliente: () => { throw new Error('no debía llamarse') } };
let dr = F.datos({ days: { [HOY]: { e: [], ref: [{ cr: { cli: 'k1' }, n: 'Marta', rc: { m: 15, e: 15, s: 0 } }] } } }, cli, HOY, HOY, noLlamar);
assert.strictEqual(dr.refHoy, true); assert.strictEqual(dr.recibi, 15); assert.strictEqual(dr.error, '');
dr = F.datos({ days: { [HOY]: { e: [], ref: [{ cr: { cli: 'k1' }, n: 'Marta' }] } } }, cli, HOY, HOY, noLlamar);
assert.strictEqual(dr.refHoy, true); assert.strictEqual(dr.recibi, 0);

// 8. texto de los controles
let h = F.htmlControles(F.planPago(b, HOY, 350, false, E(), deps), E(), 'f');
assert(h.includes('data-f="adel"')); assert(h.includes('capital 150 → 0')); assert(!h.includes('data-f="just"')); assert(!h.includes(' disabled'));
h = F.htmlControles(F.planPago(b, HOY, 60, false, E(), deps), E(), 'f');
assert(h.includes('data-f="just"')); assert(h.includes(' disabled')); assert(h.includes('Escribe la justificación'));
pl = F.planPago(b, HOY, 1300, false, E(), deps);
h = F.htmlControles(pl, E(), F.firmaDe(1300, false, pl));
assert(h.includes('Guardar pago')); assert(h.includes('otro toque'));
h = F.htmlControles(pl, E({ conf: F.firmaDe(1300, false, pl) }), F.firmaDe(1300, false, pl));
assert(h.includes('Guardar de todos modos'));
assert(F.htmlControles({ cerrado: true }, E(), '').includes('cerrado'));
h = F.htmlRef(15, 30);
assert(h.includes('Sí, otro abono')); assert(h.includes('data-f="refsi"')); assert(h.includes('data-f="refno"'));
console.log('Fase 3: OK');