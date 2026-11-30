const assert = require('assert'), I = require('./motor-interes.js');
let n = 0; const t = (nombre, f) => { f(); n++; console.log('ok', nombre) };
// Noviembre 2026: sábado 21 y 28, lunes 23, miércoles 25. Diciembre: sábado 5, domingo 6, lunes 7.
const D = d => '2026-11-' + d, X = d => '2026-12-' + String(d).padStart(2, '0');
const sol = (x = {}) => ({ tipo: 'interes', frecuencia: 'semanal', base: 1000, pct: 10, primera: D(21), pagos: [], reagendas: [], recalculos: [], ...x });
const ic = (x = {}) => ({ tipo: 'intcap', frecuencia: 'semanal', base: 600, pct: 20, capCuota: 20, primera: D(21), pagos: [], reagendas: [], ...x });
const ap = (cr, f, i) => I.estado(cr, f).aplicados[i];

t('solo interés: da 150 el día de cobro = 100 interés + 50 capital', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 150 }] }), e = I.estado(c, D(21));
  assert.equal(e.aplicados[0].interes, 100); assert.equal(e.aplicados[0].capital, 50);
  assert.equal(e.capital, 950); assert.equal(e.saldo, 950); assert.equal(e.cuotas[1].interes / 100, 100); // el interés no cambia solo
});
t('solo interés: entre cobros paga primero el interés de la semana en curso, luego capital', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 100 }, { fecha: D(23), monto: 60 }, { fecha: D(25), monto: 70 }] });
  const e = I.estado(c, D(25));
  assert.deepStrictEqual([e.aplicados[1].interes, e.aplicados[1].capital], [60, 0]);   // 60 de los 100 del 28
  assert.deepStrictEqual([e.aplicados[2].interes, e.aplicados[2].capital], [40, 30]);  // completa 40 y 30 a capital
  assert.equal(e.capital, 970);
  const a = I.agenda(c, D(28)); assert.ok(a.adelantado); assert.equal(a.debe, 0);
});
t('solo interés: interés de la semana ya pagado, pago entre cobros va todo a capital', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 100 }, { fecha: D(23), monto: 100 }, { fecha: D(25), monto: 50 }] });
  assert.deepStrictEqual([ap(c, D(25), 2).interes, ap(c, D(25), 2).capital], [0, 50]);
});
t('faltante con capital abonado: se resta del capital abonado y exige justificación', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 200 }, { fecha: D(28), monto: 60 }] }), a = ap(c, D(28), 1);
  assert.equal(a.interes, 60); assert.equal(a.faltante, 40); assert.equal(a.desdeCapital, 40); assert.equal(a.aDeuda, 0);
  assert.equal(I.estado(c, D(28)).capital, 940); assert.equal(a.sinJustificar, true);
  c.pagos[1].just = 'estaba enfermo'; assert.equal(ap(c, D(28), 1).sinJustificar, false);
  assert.equal(I.agenda(c, D(30)), null); // el 28 quedó cumplida: nada atrasado
});
t('faltante sin capital abonado: queda como deuda y el siguiente pago la cubre primero', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 60 }, { fecha: D(28), monto: 150 }] }), e = I.estado(c, D(28));
  assert.equal(e.aplicados[0].aDeuda, 40);
  assert.deepStrictEqual([e.aplicados[1].deuda, e.aplicados[1].interes, e.aplicados[1].capital], [40, 100, 10]);
  assert.equal(e.deuda, 0); assert.equal(e.capital, 990);
  assert.equal(I.estado(sol({ pagos: [{ fecha: D(21), monto: 60 }] }), D(21)).saldo, 1040); // capital 1000 + deuda 40
});
t('atrasos: primero la cuota del día, luego la atrasada más antigua; lo que falta sigue pendiente', () => {
  const a0 = I.agenda(sol(), X(5), X(5)); assert.equal(a0.atrasadas, 2); assert.equal(a0.debe, 3); assert.equal(a0.desde, D(21));
  const c = sol({ pagos: [{ fecha: X(5), monto: 150 }] }), e = I.estado(c, X(5));
  assert.deepStrictEqual([e.aplicados[0].interes, e.aplicados[0].capital, e.aplicados[0].faltante], [150, 0, 0]);
  assert.ok(e.cuotas[2].cerrada); assert.equal(e.cuotas[0].pagado, 5000); assert.ok(!e.cuotas[0].cerrada); assert.equal(e.cuotas[1].pagado, 0);
  const a = I.agenda(c, X(7), X(7)); assert.equal(a.atrasadas, 2); assert.equal(a.desde, D(21)); assert.equal(a.resto, 50);
  const c2 = sol({ pagos: [{ fecha: X(5), monto: 200 }] }), b = I.agenda(c2, X(7), X(7));
  assert.equal(b.atrasadas, 1); assert.equal(b.desde, D(28));
});
t('el interés vigente va antes que la deuda por faltante', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 60 }, { fecha: D(28), monto: 100 }] }), e = I.estado(c, D(28));
  assert.equal(e.aplicados[1].deuda, 0); assert.equal(e.aplicados[1].interes, 100); assert.equal(e.deuda, 0.4 * 100);
  const c2 = sol({ pagos: [{ fecha: D(21), monto: 60 }, { fecha: D(28), monto: 150 }] });
  assert.deepStrictEqual([ap(c2, D(28), 1).interes, ap(c2, D(28), 1).deuda, ap(c2, D(28), 1).capital], [100, 40, 10]);
});
t('adelanto (interés + capital): con la marca, el sobrante adelanta la siguiente cuota; sin marca va a capital', () => {
  const sin = ic({ pagos: [{ fecha: D(21), monto: 90 }] }), a = ap(sin, D(21), 0);
  assert.deepStrictEqual([a.interes, a.capital, a.adelanto], [30, 60, 0]);
  const con = ic({ pagos: [{ fecha: D(21), monto: 90, adelanto: true }] }), e = I.estado(con, D(21)), b = e.aplicados[0];
  assert.deepStrictEqual([b.interes, b.adelanto, b.capital], [60, 30, 30]); assert.equal(e.capital, 570); assert.ok(e.cuotas[1].cerrada);
  assert.ok(I.agenda(con, D(28)).adelantado);
});
t('recálculo: el nuevo interés rige desde la siguiente cuota sin abono', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 300 }, { fecha: D(28), monto: 80 }], recalculos: [{ fecha: D(21) }] }), e = I.estado(c, D(28));
  assert.equal(e.cuotas[0].interes / 100, 100); assert.equal(e.cuotas[1].interes / 100, 80);
  assert.deepStrictEqual([e.aplicados[1].interes, e.aplicados[1].capital], [80, 0]); assert.equal(e.capital, 800);
});
t('recálculo no toca una cuota que ya tiene abono adelantado', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 200 }, { fecha: D(23), monto: 100 }], recalculos: [{ fecha: D(23) }] }), e = I.estado(c, D(23));
  assert.equal(e.cuotas[1].interes / 100, 100); assert.equal(e.cuotas[2].interes / 100, 90); // capital 900 → 90
});
t('capital 0 cierra solo y dice que canceló; cancelarMonto = capital + interés de la semana', () => {
  const base = sol({ pagos: [{ fecha: D(21), monto: 200 }] });
  assert.equal(I.cancelarMonto(base, D(24)), 1000); // 900 + 100 de la semana en curso
  const c = sol({ pagos: [{ fecha: D(21), monto: 200 }, { fecha: D(24), monto: 1000 }] }), e = I.estado(c, D(24));
  assert.equal(e.capital, 0); assert.equal(e.aplicados[1].cancelo, true); assert.equal(e.cierre.motivo, 'cancelo');
  assert.ok(I.agenda(c, D(24))); assert.equal(I.agenda(c, D(28)), null);
});
t('cancelar con c y diferencia', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 150, c: true }] }), a = ap(c, D(21), 0);
  assert.equal(a.cancelo, true); assert.equal(a.diferencia, 950); assert.equal(I.agenda(c, D(28)), null);
});
t('interés + capital: 30 de interés y da 40 → 30 interés + 10 capital', () => {
  const c = ic({ pagos: [{ fecha: D(21), monto: 40 }] }), e = I.estado(c, D(21));
  assert.equal(I.interesInicial(c), 3000); assert.deepStrictEqual([e.aplicados[0].interes, e.aplicados[0].capital], [30, 10]);
  assert.equal(e.capital, 590); assert.equal(e.cuotaMinima, 30); assert.equal(e.cuotas[1].interes / 100, 30); // no cambia hasta refinanciar
});
t('interés + capital: quincenal divide en 2; el % es mensual', () => {
  assert.equal(I.interesInicial(ic({ frecuencia: 'quincenal' })), 6000);
  assert.equal(I.interesInicial(ic({ base: 1000 })), 5000);
});
t('interés + capital: con 2 cuotas atrasadas, 60 cubre el interés de ambas y nada de capital', () => {
  const c = ic({ pagos: [{ fecha: D(28), monto: 60 }] }), e = I.estado(c, D(28));
  assert.deepStrictEqual([e.aplicados[0].interes, e.aplicados[0].capital], [60, 0]);
  assert.ok(e.cuotas[0].cerrada && e.cuotas[1].cerrada); assert.equal(e.capital, 600);
});
t('interés + capital: menos del interés → faltante a deuda (sin capital abonado)', () => {
  const a = ap(ic({ pagos: [{ fecha: D(21), monto: 20 }] }), D(21), 0);
  assert.equal(a.faltante, 10); assert.equal(a.aDeuda, 10); assert.equal(a.sinJustificar, true);
});
t('interés + capital: capital pactado cambia en medio del crédito sin afectar el reparto', () => {
  const c = ic({ cambiosCap: [{ fecha: D(28), valor: 50 }] });
  assert.equal(I.pactado(c, D(25)), 20); assert.equal(I.pactado(c, D(28)), 50);
});
t('interés + capital: pagar todo el capital más el interés cancela', () => {
  const c = ic({ base: 100, pagos: [{ fecha: D(21), monto: 105 }] }), e = I.estado(c, D(21));
  assert.equal(I.interesInicial(c), 500); assert.equal(e.capital, 0); assert.equal(e.cierre.motivo, 'cancelo');
});
t('previsualizar reparte igual que el pago real', () => {
  const c = sol({ pagos: [{ fecha: D(21), monto: 100 }] });
  const p = I.previsualizar(c, D(28), 150); assert.deepStrictEqual([p.interes, p.capital], [100, 50]);
  const r = I.previsualizar(c, D(28), 40); assert.equal(r.faltante, 60); assert.equal(r.sinJustificar, true);
  assert.equal(c.pagos.length, 1); // no modifica el crédito
});
t('sin registro sigue saliendo, nunca domingo; atrasos de meses se cuentan', () => {
  const c = sol();
  for (const d of [21, 23, 24, 25, 26, 27, 28]) assert.ok(I.agenda(c, D(d), D(d)), d);
  assert.equal(I.agenda(c, D(22), D(22)), null); assert.equal(I.agenda(c, D(29), D(29)), null);
  assert.equal(I.agenda(c, '2027-05-29', '2027-05-29').atrasadas, 27);
});
t('vista futura no inventa atrasos', () => {
  assert.equal(I.agenda(sol({ primera: D(30) }), X(2), D(28)), null);
});
t('reagenda semanal: desaparece, vuelve y exige segunda justificación si alcanza la próxima cuota', () => {
  const c = sol(), r = I.reagendar(c, { fecha: D(23), n: 1, nueva: D(27), motivo: 'viaje' });
  c.reagendas.push(r);
  assert.equal(I.agenda(c, D(24), D(24)), null); assert.ok(I.agenda(c, D(27), D(27)));
  assert.equal(I.agenda(c, D(28), D(28)).atrasadas, 1);
  assert.throws(() => I.reagendar(sol(), { fecha: D(23), n: 1, nueva: D(28), motivo: 'viaje' }), e => e.requiereSegunda);
  assert.throws(() => I.reagendar(sol(), { fecha: D(23), n: 1, nueva: D(29), motivo: 'viaje' }));
  assert.throws(() => I.reagendar(sol({ pagos: [{ fecha: D(21), monto: 100 }] }), { fecha: D(23), n: 1, nueva: D(27), motivo: 'viaje' }));
});
t('validaciones', () => {
  assert.throws(() => I.estado(sol({ tipo: 'otro' }), D(21)));
  assert.throws(() => I.estado(sol({ frecuencia: 'quincenal' }), D(21)));
  assert.throws(() => I.estado(sol({ pct: 0 }), D(21)));
  assert.throws(() => I.estado(sol({ primera: '' }), D(21)));
});
console.log(n, 'pruebas correctas');
