const assert = require('assert'), M = require('./motor.js');
let n = 0; const t = (nombre, f) => { f(); n++; console.log('ok', nombre) };
// Noviembre 2026: lunes 23, miércoles 25, domingo 29
const D = d => '2026-11-' + d;
const diario = (x = {}) => ({ frecuencia: 'diario', primera: D(23), cuota: 5, saldoInicial: 100, pagos: [], ...x });
const sem = (x = {}) => ({ frecuencia: 'semanal', primera: D(18), cuota: 5, saldoInicial: 50, pagos: [], reagendas: [], ...x });
const pag = (cr, f) => M.estado(cr, f).cuotas.map(q => q.pagado / 100);

t('debe lun-mié y paga 12: completa mié y mar, 2 al lunes', () => {
  const c = diario({ pagos: [{ fecha: D(25), monto: 12 }] });
  assert.deepStrictEqual(pag(c, D(25)).slice(0, 4), [2, 5, 5, 0]);
  const a = M.agenda(c, D(26)); assert.equal(a.atrasadas, 0); assert.equal(a.resto, 3);
});
t('al día, paga 7: sobran 2 y la fecha futura sí sale', () => {
  const c = diario({ pagos: [{ fecha: D(23), monto: 7 }] });
  assert.deepStrictEqual(pag(c, D(23)).slice(0, 3), [5, 2, 0]);
  assert.ok(M.agenda(c, D(24), D(23)));
});
t('el resto no se cobra a la fuerza en el siguiente pago', () => {
  const c = diario({ pagos: [{ fecha: D(23), monto: 2 }, { fecha: D(24), monto: 5 }] });
  assert.deepStrictEqual(pag(c, D(24)).slice(0, 3), [2, 5, 0]);
});
t('cuota paga por adelantado sigue saliendo', () => {
  const a = M.agenda(diario({ pagos: [{ fecha: D(23), monto: 10 }] }), D(24));
  assert.ok(a.adelantado); assert.equal(a.debe, 0);
});
t('el asesor elige qué cuota cubrir', () => {
  assert.deepStrictEqual(pag(diario({ pagos: [{ fecha: D(25), monto: 5, orden: [1] }] }), D(25)).slice(0, 3), [5, 0, 0]);
});
t('sin registro sigue saliendo, nunca domingo', () => {
  const c = sem();
  for (const d of [18, 19, 20, 21, 23, 24]) assert.ok(M.agenda(c, D(d)), d);
  assert.equal(M.agenda(c, D(22)), null);
});
t('vista futura no inventa atrasos', () => {
  assert.equal(M.agenda(sem({ primera: D(30) }), '2026-12-02', D(28)), null);
});
t('reagenda: desaparece, vuelve y si incumple sigue', () => {
  const c = sem();
  const r = M.reagendar(c, { fecha: D(19), n: 1, nueva: D(23), motivo: 'viaje' });
  c.reagendas.push(r);
  assert.equal(M.agenda(c, D(20)), null);
  assert.ok(M.agenda(c, D(23))); assert.equal(M.agenda(c, D(24)).atrasadas, 1);
  assert.equal(M.nota('Marta', r), 'Marta: compromiso de pago para el lunes 23/11');
});
t('alcanzar la próxima cuota exige segunda justificación', () => {
  const x = { fecha: D(19), n: 1, nueva: D(25), motivo: 'viaje' };
  assert.throws(() => M.reagendar(sem(), x), e => e.requiereSegunda);
  assert.ok(M.reagendar(sem(), { ...x, motivo2: 'cobra ese día' }));
});
t('validaciones de reagenda', () => {
  const x = { fecha: D(19), n: 1, nueva: D(23), motivo: 'viaje' };
  assert.throws(() => M.reagendar(diario(), x));
  assert.throws(() => M.reagendar(sem(), { ...x, nueva: D(22) }));
  assert.throws(() => M.reagendar(sem(), { ...x, motivo: ' ' }));
  assert.throws(() => M.reagendar(sem({ pagos: [{ fecha: D(18), monto: 5 }] }), x));
});
t('cierre con c, saldo 0 o refinanciado', () => {
  for (const c of [diario({ pagos: [{ fecha: D(23), monto: 3, c: true }] }), diario({ pagos: [{ fecha: D(23), monto: 100 }] }), diario({ cierre: { fecha: D(23), motivo: 'ref' } })]) assert.equal(M.agenda(c, D(24)), null);
});
t('quincena fija: domingo pasa a sábado, fin de mes corto', () => {
  const f = M.calendario({ frecuencia: 'quincenal', modo: 'fijas', diasFijos: [15, 30], primera: D(14), cuota: 5, saldoInicial: 40 }).map(q => q.fecha);
  assert.deepStrictEqual(f.slice(0, 3), [D(14), D(30), '2026-12-15']);
  assert.equal(f[5], '2027-01-30'); assert.equal(f[7], '2027-02-27'); // 28/02/2027 es domingo
});
t('primera cuota', () => {
  assert.equal(M.primeraCuota(D(28), 'diario'), D(30));
  assert.equal(M.primeraCuota(D(23), 'semanal'), D(30));
  assert.equal(M.primeraCuota(D(23), 'quincenal', 'cada15'), '2026-12-08');
});
t('existente con atrasadas y gestión manual de fecha', () => {
  const c = sem({ primera: '2026-12-02', atrasadas: 2 });
  assert.deepStrictEqual(M.calendario(c).slice(0, 3).map(q => q.fecha), [D(18), D(25), '2026-12-02']);
  c.fechas = { 3: '2026-12-03' }; assert.equal(M.calendario(c)[2].fecha, '2026-12-03');
});
console.log(n, 'pruebas correctas');