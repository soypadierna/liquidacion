const assert = require('assert');
const M = require('./motor.js'), I = require('./motor-interes.js'), F = require('./ficha.js');
const MT = m => m.tipo ? I : M;
// Copia de Creditos.situacion (creditos.js), sin los textos
function situacion(c, f) {
  const m = c.motor, e = MT(m).estado(m, f);
  if (c.ref && c.ref.inicio <= f) return { cerrado: 'Saldado por refinanciación', saldo: 0, e };
  if (m.tipo) {
    if (e.cierre) return { cerrado: 'Cancelado', saldo: 0, e };
    if (m.cierre && m.cierre.fecha < f) return { cerrado: 'Reemplazado', saldo: 0, e };
    return { cerrado: null, saldo: e.saldo, e };
  }
  if (m.pagos.some(p => p.c && p.fecha <= f)) return { cerrado: 'Cancelado', saldo: 0, e };
  if (e.saldo <= 0) return { cerrado: 'Pagado', saldo: 0, e };
  if (m.cierre && m.cierre.fecha < f) return { cerrado: 'Reemplazado', saldo: 0, e };
  return { cerrado: null, saldo: e.saldo, e };
}
const deps = { motor: MT, situacion, norm: s => s.toLowerCase(), nombre: c => c.name };
const HOY = '2026-12-02';

// --- solo interés: base 1000 al 10%, semanal desde 25/11 => interés 100 por cuota
const interes = { id: 'b', inicio: '2026-11-20', desde: '2026-11-20', ref: null, motor: { tipo: 'interes', frecuencia: 'semanal', modo: 'cada15', diasFijos: [], base: 1000, pct: 10, primera: '2026-11-25', capCuota: 0, cambiosCap: [], recalculos: [], pagos: [], reagendas: [], cierre: null } };
const b = F.base(interes, HOY, HOY, deps);
assert.strictEqual(b.capital, 1000);
assert.strictEqual(b.cancelar, 1200);          // capital + atrasada 100 + cuota de hoy 100
assert.strictEqual(b.cuotaInteres, 100);
assert.strictEqual(b.atrasadas, 1);
assert.strictEqual(b.desde, '2026-11-25');
assert.strictEqual(b.atrMonto, 100);
assert.strictEqual(b.hoyInt, 100);
assert.strictEqual(b.deber, 200);
assert.deepStrictEqual(b.proxima, { fecha: '2026-12-09', monto: 100 });

let pv = F.previsualizar(b, HOY, 250, false, deps);  // 100 + 100 + 50 a capital
assert.strictEqual(pv.interes, 200); assert.strictEqual(pv.capital, 50); assert.strictEqual(pv.capitalDespues, 950); assert.strictEqual(pv.sobra, 0);
pv = F.previsualizar(b, HOY, 150, false, deps);       // 100 vigente + 50 de la atrasada (sigue pendiente)
assert.strictEqual(pv.interes, 150); assert.strictEqual(pv.capital, 0); assert.strictEqual(pv.capitalDespues, 1000);
pv = F.previsualizar(b, HOY, 60, false, deps);        // faltan 40 del interés de hoy: deuda
assert.strictEqual(pv.interes, 60); assert.strictEqual(pv.faltante, 40); assert.strictEqual(pv.aDeuda, 40); assert.strictEqual(pv.deudaDespues, 40);
pv = F.previsualizar(b, HOY, 1300, false, deps);      // supera lo que se debe en 100
assert.strictEqual(pv.sobra, 100); assert.strictEqual(pv.cancelo, true); assert.strictEqual(pv.capitalDespues, 0);

// pago ya existente hoy: la ficha lo excluye (mismos números) y no modifica los datos
const conPago = { ...interes, motor: { ...interes.motor, pagos: [{ fecha: HOY, monto: 300, c: false, adelanto: false, just: '' }] } };
const b2 = F.base(conPago, HOY, HOY, deps);
assert.strictEqual(b2.cancelar, 1200); assert.strictEqual(b2.deber, 200);
assert.strictEqual(conPago.motor.pagos.length, 1);

// --- cuotas fijas: 100 en 10 cuotas diarias de 10 desde 26/11
const fijo = { id: 'f', inicio: '2026-11-20', desde: '2026-11-20', ref: null, motor: { frecuencia: 'diario', modo: 'cada15', diasFijos: [], cuota: 10, saldoInicial: 100, num: 10, primera: '2026-11-26', pagos: [], reagendas: [], cierre: null } };
const bf = F.base(fijo, HOY, HOY, deps);
assert.strictEqual(bf.saldo, 100); assert.strictEqual(bf.atrasadas, 5); assert.strictEqual(bf.atrMonto, 50);
assert.strictEqual(bf.hoyMonto, 10); assert.strictEqual(bf.deber, 60); assert.strictEqual(bf.plazoVencido, false);
assert.deepStrictEqual(bf.proxima, { fecha: '2026-12-03', monto: 10 });
assert.strictEqual(F.previsualizar(bf, HOY, 60, false, deps).saldoDespues, 40);
const pf = F.previsualizar(bf, HOY, 120, false, deps);
assert.strictEqual(pf.exceso, 20); assert.strictEqual(pf.cancelo, true);
const pc = F.previsualizar(bf, HOY, 60, true, deps);
assert.strictEqual(pc.cancelo, true); assert.strictEqual(pc.diferencia, 40);

// --- crédito abierto: salta uno cancelado
const cancelado = { id: 'a', inicio: '2026-11-01', desde: '2026-11-01', ref: null, motor: { frecuencia: 'diario', modo: 'cada15', diasFijos: [], cuota: 10, saldoInicial: 100, num: 10, primera: '2026-11-03', pagos: [{ fecha: '2026-11-05', monto: 20, c: true }], reagendas: [], cierre: { fecha: '2026-11-19' } } };
assert.strictEqual(F.abiertoDe([cancelado, interes], HOY, deps).id, 'b');
assert.strictEqual(F.abiertoDe([cancelado], HOY, deps), null);

// --- historial
const S = { days: {
  '2026-11-25': { e: [{ id: 'k1', k: 'p', e: 100, s: 0 }] },
  '2026-11-30': { e: [], res: { k1: 'no dio' } },
  '2026-12-01': { e: [{ id: 'k1', k: 'x' }] },
  '2026-12-02': { e: [{ id: 'k1', k: 'p', e: 30, s: 20 }], ref: [] } } };
assert.strictEqual(F.resultadoPrevio(S, 'k1', '2026-12-02'), 'No dio (01/12)');
assert.strictEqual(F.resultadoPrevio(S, 'k1', '2026-12-01'), 'no dio (30/11)');
assert.strictEqual(F.resultadoPrevio(S, 'k1', '2026-11-30'), 'Pagó 100 (25/11)');
assert.strictEqual(F.resultadoPrevio(S, 'k1', '2026-11-25'), '');
assert.strictEqual(F.existenteHoy(S, 'k1', HOY), 'pago de hoy: efectivo 30 + sinpe 20');
assert.strictEqual(F.existenteHoy(S, 'k2', HOY), null);

// --- datos: refinanciado hoy no calcula reparto; un error no se propaga
const cli = { id: 'k1', name: 'Marta' };
const Sref = { days: { [HOY]: { e: [], ref: [{ cr: { cli: 'k1' }, n: 'Marta' }] } } };
const noLlamar = { ...deps, delCliente: () => { throw new Error('no debía llamarse') } };
const dr = F.datos(Sref, cli, HOY, HOY, noLlamar);
assert.strictEqual(dr.refHoy, true); assert.strictEqual(dr.base, null); assert.strictEqual(dr.error, '');
const de = F.datos({ days: {} }, cli, HOY, HOY, noLlamar);
assert.strictEqual(de.error, 'no debía llamarse');
const dd = F.datos({ days: {} }, cli, HOY, HOY, { ...deps, delCliente: () => [interes], conCredito: () => new Set(['k1']) });
assert.strictEqual(dd.base.cancelar, 1200);
const ds = F.datos({ days: {} }, cli, HOY, HOY, { ...deps, delCliente: () => [], conCredito: () => new Set() });
assert.strictEqual(ds.sinDatos, true);

// --- texto
const h = F.html('Marta <b>', dd, F.previsualizar(dd.base, HOY, 1300, false, deps), 1300);
assert(h.includes('&lt;b&gt;')); assert(h.includes('Deuda para cancelar hoy')); assert(h.includes('1200')); assert(/supera la deuda total en 100/.test(h));
assert(F.html('X', dr, null, 0).includes('refinanció'));
assert(F.html('X', de, null, 0).includes('no se pudo calcular'));
console.log('Ficha: OK');