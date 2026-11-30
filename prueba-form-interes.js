const assert = require('assert'), F = require('./creditos-interes.js'), N = require('./nube.js');
let n = 0; const t = (nombre, f) => { f(); n++; console.log('ok', nombre) };
// Lunes 23/11/2026 es la fecha del crédito
const HOY = '2026-11-23';
const si = (x = {}) => ({ tipo: 'interes', base: 1000, pct: '10', fr: '', cap: '', df: '', pc: '', ...x });
const ic = (x = {}) => ({ tipo: 'intcap', base: 600, pct: '20', fr: 's', cap: '20', df: '', pc: '', ...x });
const err = (d, texto) => { const r = F.preparar(d, HOY); assert.ok(r.error, 'debía fallar'); if (texto) assert.ok(r.error.includes(texto), r.error) };

t('solo interés: 10% de 1000 = 100 por cuota, primera a una semana', () => {
  const r = F.preparar(si(), HOY);
  assert.equal(r.ok, true); assert.equal(r.interes, 100);
  assert.deepStrictEqual(r.fechas, ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21']);
  assert.deepStrictEqual(r.extras, { tipo: 'interes', pct: 10, fr: 'semanal', cap: 0 });
  assert.deepStrictEqual(r.compat, { q: '100', t: '1000', p: '10s' });
});
t('interés + capital semanal: 20% mensual de 600 ÷ 4 = 30', () => {
  const r = F.preparar(ic(), HOY);
  assert.equal(r.interes, 30); assert.deepStrictEqual(r.extras, { tipo: 'intcap', pct: 20, fr: 'semanal', cap: 20 });
  assert.deepStrictEqual(r.compat, { q: '30', t: '600', p: '20s' }); assert.equal(r.fechas[0], '2026-11-30');
});
t('interés + capital quincenal: ÷ 2 = 60, primera a 15 días (martes 8/12)', () => {
  const r = F.preparar(ic({ fr: 'q', cap: '50' }), HOY);
  assert.equal(r.interes, 60); assert.equal(r.compat.p, '10q'); assert.equal(r.extras.fr, 'quincenal'); assert.equal(r.fechas[0], '2026-12-08');
});
t('quincena fija 15,30 y primera cuota manual', () => {
  const r = F.preparar(ic({ fr: 'q', df: '15,30' }), HOY);
  assert.deepStrictEqual(r.fechas.slice(0, 2), ['2026-11-30', '2026-12-15']);
  assert.equal(F.preparar(ic({ pc: '2026-12-01' }), HOY).fechas[0], '2026-12-01');
});
t('coma decimal y montos con centavos', () => {
  const r = F.preparar(si({ base: 333, pct: '10,5' }), HOY);
  assert.equal(r.interes, 34.97); assert.equal(r.extras.pct, 10.5); assert.equal(r.compat.p, '10s');
});
t('errores: tipo, base, interés', () => {
  err(si({ tipo: 'otro' }), 'Tipo'); err(si({ base: 0 }), 'base');
  err(si({ pct: '' }), 'Interés'); err(si({ pct: '0' }), 'Interés'); err(si({ pct: 'abc' }), 'Interés'); err(si({ pct: '150' }), 'Interés');
});
t('errores: solo interés no usa frecuencia, capital ni días fijos', () => {
  err(si({ fr: 'q' })); err(si({ cap: '10' })); err(si({ df: '15,30' }));
});
t('errores: interés + capital exige frecuencia y capital válido', () => {
  err(ic({ fr: '' }), 'Frecuencia'); err(ic({ fr: 'x' }), 'Frecuencia');
  err(ic({ cap: '' }), 'Capital'); err(ic({ cap: '0' }), 'Capital'); err(ic({ cap: '700' }), 'Capital');
  err(ic({ df: '15,30' }), 'días fijos'); err(ic({ fr: 'q', df: '15,40' }), 'días fijos');
});
t('errores: primera cuota inválida, pasada o en domingo', () => {
  err(ic({ pc: '2026-11-22' }), 'Primera'); err(ic({ pc: '2026-11-29' }), 'Primera'); err(ic({ pc: '2026-13-01' }), 'Primera'); err(ic({ pc: 'mañana' }), 'Primera');
});
t('interés por cuota que da 0 se rechaza', () => err(si({ base: 0.04 }), 'da 0'));
t('los datos nuevos del registro Nuevo se sincronizan y entran al respaldo (aplanar/aplicar)', () => {
  const r = F.preparar(ic({ fr: 'q', cap: '50' }), HOY);
  const nue = { n: 'Cliente Prueba', b: { m: 600, e: 600, s: 0, c: 'e' }, i: '20', q: r.compat.q, t: r.compat.t, nq: 10, pu: 'q', pc: '', df: '', jr: '', cr: { id: 'c1', cli: 'k1' }, ...r.extras };
  const S = { clients: [{ id: 'k1', name: 'Cliente Prueba', card: '', route: 'R1', phone: '', addr: '', loc: '' }], altas: [], reagendas: [], zonas: {}, days: { [HOY]: { base: '', km: '', e: [], ref: [], nue: [nue], gas: [], ext: [], notas: '' } } };
  const m = N.aplanar(S), T = N.base0();
  m.forEach((v, k) => N.aplicar(T, k, v));
  assert.deepStrictEqual(T.days[HOY].nue[0], S.days[HOY].nue[0]);
  assert.equal(T.days[HOY].nue[0].tipo, 'intcap'); assert.equal(T.days[HOY].nue[0].cap, 50);
});
console.log(n, 'pruebas correctas');
