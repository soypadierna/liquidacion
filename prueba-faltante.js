const assert = require('assert'), I = require('./motor-interes.js');
const cr = pagos => ({ tipo: 'interes', frecuencia: 'semanal', modo: 'cada15', diasFijos: [], base: 1000, pct: 10, primera: '2026-11-25', capCuota: 0, cambiosCap: [], recalculos: [], reagendas: [], pagos });
const HOY = '2026-12-02', en = (e, f) => e.aplicados.find(x => x.fecha === f);
// Interés por cuota = 100. El 02/12 el cliente paga 60: faltan 40.

// A. Sin capital abonado antes: el faltante queda como deuda
let e = I.estado(cr([{ fecha: HOY, monto: 60 }]), HOY), a = en(e, HOY);
assert.deepStrictEqual([a.interes, a.faltante, a.desdeCapital, a.aDeuda], [60, 40, 0, 40]);
assert.strictEqual(e.deuda, 40); assert.strictEqual(e.capital, 1000);

// B. Había abonado 50 a capital (pago de 150 el 25/11): el faltante sale de ahí, el capital sube y no queda deuda
e = I.estado(cr([{ fecha: '2026-11-25', monto: 150 }, { fecha: HOY, monto: 60 }]), HOY);
a = en(e, '2026-11-25'); assert.deepStrictEqual([a.interes, a.capital], [100, 50]);
a = en(e, HOY); assert.deepStrictEqual([a.interes, a.faltante, a.desdeCapital, a.aDeuda], [60, 40, 40, 0]);
assert.strictEqual(e.capital, 990); assert.strictEqual(e.deuda, 0);

// C. Había abonado solo 20 a capital: sale de ahí lo que alcance y el resto queda como deuda
e = I.estado(cr([{ fecha: '2026-11-25', monto: 120 }, { fecha: HOY, monto: 60 }]), HOY);
a = en(e, HOY); assert.deepStrictEqual([a.faltante, a.desdeCapital, a.aDeuda], [40, 20, 20]);
assert.strictEqual(e.capital, 1000); assert.strictEqual(e.deuda, 20);

// D. Fuera del día de la cuota no hay faltante: el abono queda aplicado al interés de la cuota en curso
e = I.estado(cr([{ fecha: '2026-11-28', monto: 60 }]), '2026-11-28'); a = en(e, '2026-11-28');
assert.deepStrictEqual([a.interes, a.faltante], [60, 0]); assert.strictEqual(e.deuda, 0);

// E. Sobrante: 1300 contra 1200 de deuda total. El motor lo descarta, no baja nada y el crédito queda cancelado
e = I.estado(cr([{ fecha: HOY, monto: 1300 }]), HOY); a = en(e, HOY);
assert.strictEqual(a.sobra, 100); assert.strictEqual(a.cancelo, true);
assert.strictEqual(e.capital, 0); assert.strictEqual(e.deuda, 0); assert(e.cierre);
console.log('Faltante y sobrante: OK');