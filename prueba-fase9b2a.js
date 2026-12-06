const assert = require('assert');
const M = require('./motor.js'), I = require('./motor-interes.js'), F = require('./ficha.js'), R = require('./resumen.js');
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
const HOY = '2026-12-02', cli = { id: 'k1', name: 'Marta' };
const dBase = { motor: MT, situacion, norm: s => s.toLowerCase(), nombre: c => c.name };
const por = (x, S) => F.porCobrar(S || { days: {} }, cli, HOY, HOY, { ...dBase, delCliente: () => x ? [x] : [], conCredito: () => new Set(['k1']) });
const conPago = (x, monto) => ({ ...x, motor: { ...x.motor, pagos: [{ fecha: HOY, monto, c: false, adelanto: false, just: '' }] } });
const marta = { id: 'b', inicio: '2026-11-20', desde: '2026-11-20', ref: null, motor: { tipo: 'interes', frecuencia: 'semanal', modo: 'cada15', diasFijos: [], base: 1000, pct: 10, primera: '2026-11-25', capCuota: 0, cambiosCap: [], recalculos: [], pagos: [], reagendas: [], cierre: null } };
const rosa = { id: 'f', inicio: '2026-11-20', desde: '2026-11-20', ref: null, motor: { frecuencia: 'diario', modo: 'cada15', diasFijos: [], cuota: 10, saldoInicial: 100, num: 10, primera: '2026-11-26', pagos: [], reagendas: [], cierre: null } };

// 1. solo interés: cuota de hoy 100 + atrasada 100
assert.strictEqual(por(marta).v, 200);
assert.strictEqual(por(conPago(marta, 250)).v, 0);        // cubre todo y algo de capital
assert.strictEqual(por(conPago(marta, 150)).v, 50);       // cuota de hoy + la mitad de la atrasada: faltan 50
assert.strictEqual(por(conPago(marta, 60)).v, 100);       // faltan 40 de la cuota de hoy: es deuda y NO se suma; queda la atrasada
assert.strictEqual(por(conPago(marta, 1300)).v, 0);       // cancela el crédito
assert.strictEqual(por(conPago(marta, 1300)).motivo, 'sin');
// 2. cuotas fijas: 5 atrasadas de 10 + la de hoy
assert.strictEqual(por(rosa).v, 60);
assert.strictEqual(por(conPago(rosa, 60)).v, 0);
assert.strictEqual(por(conPago(rosa, 30)).v, 30);         // paga hoy + 2 atrasadas: quedan 3
assert.strictEqual(por(conPago(rosa, 100)).v, 0);         // cancela
// 3. casos sin nada por cobrar, y errores
assert.strictEqual(por(null).v, 0); assert.strictEqual(por(null).motivo, 'sin');
const ref = { days: { [HOY]: { ref: [{ cr: { cli: 'k1' }, n: 'Marta' }] } } };
assert.deepStrictEqual(por(marta, ref), { v: 0, motivo: 'ref' });
const malo = F.porCobrar({ days: {} }, cli, HOY, HOY, { ...dBase, delCliente: () => { throw new Error('boom') }, conCredito: () => new Set() });
assert.strictEqual(malo.v, 0); assert.strictEqual(malo.motivo, 'error');
// 4. base(): sin la opción nueva se comporta como siempre (excluye el pago de hoy y calcula cancelar)
const b0 = F.base(conPago(marta, 250), HOY, HOY, dBase);
assert.strictEqual(b0.cancelar, 1200); assert.strictEqual(b0.deber, 200);
assert.strictEqual(F.base(marta, HOY, HOY, dBase, { liviano: true }).cancelar, 0);

// 5. etiquetas y filtros
assert.strictEqual(R.tokens(false, null), 'calc'); assert.strictEqual(R.tokens(true, null), 'pago calc');
assert.strictEqual(R.tokens(true, 0), 'pago otro'); assert.strictEqual(R.tokens(true, 50), 'pago debe');
assert.strictEqual(R.tokens(false, 100), 'debe'); assert.strictEqual(R.tokens(false, 0), 'otro');
assert(R.visibleFila('debe', 'debe')); assert(R.visibleFila('calc', 'debe')); assert(!R.visibleFila('otro', 'debe')); assert(!R.visibleFila('pago otro', 'debe'));
assert(R.visibleFila('pago otro', 'pago')); assert(!R.visibleFila('calc', 'pago')); assert(!R.visibleFila('debe', 'pago'));
['debe', 'pago otro', 'calc', 'otro'].forEach(t => assert(R.visibleFila(t, 'todos')));
const it = [{ enc: true, tk: '' }, { enc: false, tk: 'debe' }, { enc: false, tk: 'otro' }, { enc: true, tk: '' }, { enc: false, tk: 'otro' }, { enc: true, tk: '' }, { enc: false, tk: 'pago otro' }];
assert.deepStrictEqual(R.ocultarEncabezados(it, 'debe'), [true, true, false, false, false, false, false]);
assert.deepStrictEqual(R.ocultarEncabezados(it, 'pago'), [false, false, false, false, false, true, true]);
assert.deepStrictEqual(R.ocultarEncabezados(it, 'todos'), [true, true, true, true, true, true, true]);
assert.deepStrictEqual(R.contar(it), { debe: 1, pago: 1, todos: 4, calc: 0 });
assert.strictEqual(R.contar([{ enc: false, tk: 'pago calc' }, { enc: false, tk: 'calc' }]).calc, 2);
// 6. texto
let h = R.htmlKpis(320, 250, 70, 170, 3, false, 'Por cobrar hoy');
assert(h.includes('Cobrado hoy')); assert(h.includes('<b>320</b>')); assert(h.includes('efectivo 250 · SINPE 70')); assert(h.includes('<b>170</b>')); assert(h.includes('3 cliente(s)')); assert(h.includes('sin faltantes'));
assert(R.htmlKpis(0, 0, 0, 12.5, 1, true, 'Por cobrar').includes('12.5 …'));
h = R.htmlChips('debe', { debe: 3, pago: 1, todos: 5, calc: 2 });
assert(h.includes('Debe hoy · 3…')); assert(h.includes('Ya pagaron · 1')); assert(h.includes('Todos · 5')); assert(/class="on" data-rsf="debe"/.test(h));
assert(R.mensajeVacio('debe').includes('Nadie debe')); assert(R.mensajeVacio('pago').includes('Todavía no hay pagos'));
console.log('Fase 9b-2a: OK');