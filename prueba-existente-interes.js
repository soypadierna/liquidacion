const assert = require('assert'), F = require('./creditos-interes.js'), N = require('./nube.js');
let n = 0; const t = (nombre, f) => { f(); n++; console.log('ok', nombre) };
// Crédito iniciado el sábado 14/11/2026; las cuotas caen los sábados 21/11, 28/11, 5/12... Hoy = sábado 5/12/2026.
const HOY = '2026-12-05', INI = '2026-11-14';
const si = (x = {}) => ({ tipo: 'interes', base: 1000, pct: '10', fr: '', cap: '', df: '', pc: '', inicio: INI, recalculos: '', abonos: '', ...x });
const ic = (x = {}) => ({ tipo: 'intcap', base: 600, pct: '20', fr: 's', cap: '20', df: '', pc: '', inicio: INI, recalculos: '', abonos: '', ...x });
const ok = (d, ocup, prev) => { const r = F.prepararExistente(d, HOY, ocup, prev); assert.ok(r.ok, r.error); return r };
const err = (d, texto, ocup, prev) => { const r = F.prepararExistente(d, HOY, ocup, prev); assert.ok(r.error, 'debía fallar'); if (texto) assert.ok(r.error.includes(texto), r.error); return r };

t('solo interés: reconstruye capital con los abonos; sin atrasos', () => {
  const r = ok(si({ abonos: '2026-11-21 ; 100\n2026-11-28 ; 150' })), s = r.resumen;
  assert.equal(s.capital, 950); assert.equal(s.atrasadas, 0); assert.equal(s.proxima, '2026-12-05'); assert.equal(s.cuotaMinima, 100);
  assert.deepStrictEqual([s.interes, s.capitalPagado, s.efectivo, s.sinpe, s.abonosNuevos, s.abonosPrevios], [200, 50, 250, 0, 2, 0]);
  assert.deepStrictEqual(r.alta, { desde: INI, tipo: 'interes', frecuencia: 'semanal', modo: 'cada15', diasFijos: [], base: 1000, pct: 10, primera: '2026-11-21', capCuota: 0, recalculos: [] });
  assert.deepStrictEqual(r.pagos.map(p => [p.fecha, p.e, p.s]), [['2026-11-21', 100, 0], ['2026-11-28', 150, 0]]);
});
t('sin abonos de una cuota: sale atrasada desde su fecha (no se inventan meses)', () => {
  const s = ok(si({ abonos: '2026-11-21 ; 100' })).resumen;
  assert.equal(s.atrasadas, 1); assert.equal(s.desde, '2026-11-28'); assert.equal(s.capital, 1000);
  const todo = ok(si()).resumen; assert.equal(todo.atrasadas, 2); assert.equal(todo.desde, '2026-11-21'); // sin abonos: así se vería el atraso falso
});
t('pagos ya registrados cuentan en la reconstrucción y bloquean su día', () => {
  const prev = [{ fecha: '2026-11-28', e: 100, s: 0 }], ocup = ['2026-11-28'];
  const r = ok(si({ abonos: '2026-11-21 ; 100' }), ocup, prev);
  assert.equal(r.resumen.atrasadas, 0); assert.equal(r.resumen.abonosPrevios, 1); assert.equal(r.pagos.length, 1); // los previos no se vuelven a guardar
  err(si({ abonos: '2026-11-21 ; 100\n2026-11-28 ; 50' }), '2026-11-28', ocup, prev);
  assert.equal(ok(si(), [], [{ fecha: '2026-11-01', e: 999, s: 0 }]).resumen.abonosPrevios, 0); // anteriores al inicio no cuentan
});
t('un día con "no pagó" o "Andrés" (ocupado sin pago) también bloquea', () => {
  const r = err(si({ abonos: '2026-11-21 ; 100' }), 'No se guardó nada', ['2026-11-21']); assert.ok(r.error.includes('2026-11-21'));
});
t('interés + capital: 40 y 60 con interés 30 = capital 560', () => {
  const r = ok(ic({ abonos: '2026-11-21 ; 40\n2026-11-28 ; 60' })), s = r.resumen;
  assert.equal(s.capital, 560); assert.deepStrictEqual([s.interes, s.capitalPagado, s.cuotaMinima, s.pactado, s.atrasadas], [60, 40, 30, 20, 0]);
  assert.equal(r.alta.capCuota, 20); assert.equal(r.alta.frecuencia, 'semanal');
});
t('recálculo con fecha: el interés baja desde la siguiente cuota; sin él quedaría faltante', () => {
  const r = ok(si({ abonos: '2026-11-21 ; 300\n2026-11-28 ; 80', recalculos: '2026-11-21' })), s = r.resumen;
  assert.equal(s.capital, 800); assert.equal(s.cuotaMinima, 80); assert.equal(s.faltantes, 0); assert.deepStrictEqual(r.alta.recalculos, [{ fecha: '2026-11-21' }]);
  const sin = ok(si({ abonos: '2026-11-21 ; 300\n2026-11-28 ; 80' }));
  assert.equal(sin.resumen.faltantes, 20); assert.equal(sin.resumen.capital, 820); assert.deepStrictEqual(sin.resumen.sinJustificar, ['2026-11-28']);
});
t('recálculos: solo en solo interés, entre inicio y hoy, sin repetir', () => {
  err(ic({ recalculos: '2026-11-21' }), 'solo interés'); err(si({ recalculos: '2026-11-13' }), 'Recálculo'); err(si({ recalculos: '2026-12-06' }), 'Recálculo');
  err(si({ recalculos: '2026-11-21\n2026-11-21' }), 'repetidas'); err(si({ recalculos: 'ayer' }), 'Recálculo');
  assert.equal(ok(si({ recalculos: '2026-11-28, 2026-11-21' })).alta.recalculos[0].fecha, '2026-11-21'); // se ordenan
});
t('columna adelanto: con la marca adelanta la siguiente cuota', () => {
  const r = ok(ic({ abonos: '2026-11-21 ; 90 ; adelanto' })), s = r.resumen;
  assert.deepStrictEqual([s.capital, s.interes, s.capitalPagado, s.adelanto, s.atrasadas], [570, 60, 30, 30, 0]); assert.equal(r.pagos[0].adelanto, true);
  assert.equal(ok(ic({ abonos: '2026-11-21 ; 90 ; si' })).pagos[0].adelanto, true);
  assert.equal(ok(ic({ abonos: '2026-11-21 ; 90' })).pagos[0].adelanto, false);
  err(ic({ abonos: '2026-11-21 ; 90 ; quizas' }), 'adelanto');
});
t('justificación opcional: sin ella avisa; con ella (aun con ;) no avisa', () => {
  const con = ok(si({ abonos: '2026-11-21 ; 200\n2026-11-28 ; 60 ; ; enfermo; viajó' }));
  assert.equal(con.pagos[1].just, 'enfermo; viajó'); assert.deepStrictEqual(con.avisos, []); assert.equal(con.resumen.capital, 940);
  const sin = ok(si({ abonos: '2026-11-21 ; 200\n2026-11-28 ; 60' }));
  assert.equal(sin.avisos.length, 1); assert.ok(sin.avisos[0].includes('2026-11-28')); assert.equal(sin.pagos[1].just, '');
});
t('líneas: vacías se saltan, tabulador sirve, errores dicen la línea', () => {
  assert.equal(ok(si({ abonos: '\n2026-11-21\t100\n\n' })).pagos.length, 1);
  err(si({ abonos: '2026-11-21 ; 100\n2026-11-28 ; abc' }), 'Línea 2'); err(si({ abonos: '2026-11-21' }), 'Línea 1');
  err(si({ abonos: '2026-11-13 ; 5' }), 'anterior'); err(si({ abonos: '2026-12-06 ; 5' }), 'posterior a hoy'); err(si({ abonos: '21/11/2026 ; 5' }), 'AAAA-MM-DD');
  err(si({ abonos: '2026-11-21 ; 5\n2026-11-21 ; 5' }), 'repetida'); err(si({ abonos: '2026-11-21 ; 0' }), 'monto');
});
t('abono en domingo se permite pero avisa', () => {
  const r = ok(si({ abonos: '2026-11-22 ; 50' })); assert.ok(r.avisos.some(a => a.includes('domingo') && a.includes('2026-11-22')));
});
t('abono que supera lo debido o que cancela el crédito se bloquea', () => {
  err(si({ abonos: '2026-11-21 ; 5000' }), 'supera'); err(si({ abonos: '2026-11-21 ; 1100' }), 'cancelado');
});
t('errores de inicio y de datos del crédito', () => {
  err(si({ inicio: '2026-12-06' }), 'futura'); err(si({ inicio: '14/11/2026' }), 'AAAA-MM-DD'); err(si({ inicio: '' }), 'inicio');
  err(si({ pct: '' }), 'Interés'); err(ic({ cap: '' }), 'Capital'); err(si({ base: NaN }), 'base'); err(si({ pc: '2026-11-14' }), 'Primera');
});
t('primera cuota manual (pasada) y quincena fija', () => {
  assert.equal(ok(si({ pc: '2026-11-18' })).alta.primera, '2026-11-18');
  const q = ok(ic({ fr: 'q', cap: '50', df: '15,30', inicio: '2026-11-10' }));
  assert.equal(q.alta.modo, 'fijas'); assert.deepStrictEqual(q.alta.diasFijos, [15, 30]); assert.equal(q.alta.primera, '2026-11-15'.replace('15', '14')); // domingo 15 -> sábado 14
});
t('parseMonto reparte igual que amt() del registro rápido', () => {
  const amt = t => { const tk = String(t).trim().replace(',', '.').split(/\s+/); let e = 0, s = 0; for (const w of tk) { const m = w.match(/^(s)?(\d+(?:\.\d+)?)$/i); if (!m) return null; m[1] ? s += +m[2] : e += +m[2] } return (e || s) ? { m: e + s, e, s, c: s && !e ? 's' : 'e' } : null };
  for (const x of ['5', 's3', '5 s3', '5,5', 'S3', 's3 5', ' 7 ', '5,5 s3,5', 'abc', '', '0', 's', '5 s', '1.25 s0.5', '-3'])
    { const a = amt(x), b = F.parseMonto(x); assert.deepStrictEqual(b, a ? { e: a.e, s: a.s } : null, JSON.stringify(x)) }
});
t('guardar: crea días con estructura completa, agrega pagos y alta, y respeta lo existente', () => {
  const r = ok(si({ abonos: '2026-11-21 ; 100\n2026-11-28 ; 5 s3 ; adelanto ; viajó' }));
  const cli = { id: 'k1', name: 'Ana Prueba', card: '', route: '', phone: '', addr: '', loc: '', inactivo: true };
  const otro = { id: 'k2', nm: 'Otro', e: 7, s: 0, k: 'p', c: 0 };
  const S = { clients: [cli], altas: [], reagendas: [], zonas: {}, days: { '2026-11-21': { base: '10', km: '', e: [otro], ref: [], nue: [], gas: [], ext: [], notas: '' } } };
  F.aplicarExistente(S, cli, 'Ana Prueba', r, 'a1', 'Ruta 1');
  assert.deepStrictEqual(Object.keys(S.days['2026-11-28']).sort(), ['base', 'e', 'ext', 'gas', 'km', 'notas', 'nue', 'ref']);
  assert.equal(S.days['2026-11-28'].base, ''); assert.equal(S.days['2026-11-21'].base, '10'); assert.deepStrictEqual(S.days['2026-11-21'].e[0], otro);
  assert.deepStrictEqual(S.days['2026-11-21'].e[1], { id: 'k1', nm: 'Ana Prueba', e: 100, s: 0, k: 'p', c: 0 });
  assert.deepStrictEqual(S.days['2026-11-28'].e[0], { id: 'k1', nm: 'Ana Prueba', e: 5, s: 3, k: 'p', c: 0, adelanto: true, just: 'viajó' });
  assert.equal(S.altas.length, 1); assert.equal(S.altas[0].id, 'a1'); assert.equal(S.altas[0].cli, 'k1'); assert.equal(cli.route, 'Ruta 1'); assert.equal(cli.inactivo, false);
  // todo o nada: repetir la misma carga no cambia nada
  const antes = JSON.stringify(S); assert.throws(() => F.aplicarExistente(S, cli, 'Ana Prueba', r, 'a2', 'Ruta 1')); assert.equal(JSON.stringify(S), antes);
});
t('los datos nuevos se sincronizan y entran al respaldo (aplanar/aplicar)', () => {
  const r = ok(ic({ abonos: '2026-11-21 ; 90 ; adelanto ; viajó' }));
  const cli = { id: 'k1', name: 'Ana Prueba', card: '', route: '', phone: '', addr: '', loc: '' };
  const S = { clients: [cli], altas: [], reagendas: [], zonas: {}, days: {} };
  F.aplicarExistente(S, cli, 'Ana Prueba', r, 'a1', 'Ruta 1');
  const m = N.aplanar(S), T = N.base0(); m.forEach((v, k) => N.aplicar(T, k, v));
  assert.deepStrictEqual(T.altas, S.altas); assert.deepStrictEqual(T.days['2026-11-21'].e, S.days['2026-11-21'].e);
  assert.equal(T.altas[0].tipo, 'intcap'); assert.equal(T.altas[0].capCuota, 20); assert.equal(T.days['2026-11-21'].e[0].adelanto, true);
  assert.equal(N.aplanar(T).size, m.size); // lo que respaldaría respaldar.js coincide
});
t('el texto de confirmación trae los datos que se comparan con el papel', () => {
  const x = F.textoResumen('Ana', ok(si({ abonos: '2026-11-21 ; 100\n2026-11-28 ; 150' })));
  for (const s of ['Capital actual: 950', 'Al día', 'Próxima cuota: 2026-12-05', '2 nuevos + 0 ya registrados', 'efectivo 250']) assert.ok(x.includes(s), s);
  const y = F.textoResumen('Ana', ok(si({ abonos: '2026-11-21 ; 100' }))); assert.ok(y.includes('ATRASADAS: 1 desde 2026-11-28'));
});
console.log(n, 'pruebas correctas');
