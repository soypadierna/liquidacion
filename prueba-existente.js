// Pruebas de prepararExistente / aplicarExistente (cambio 3a-2). Datos inventados. Fecha "hoy" fija: lunes 23/11/2026.
const assert = require('assert'), fs = require('fs'), F = require('./creditos-interes.js'), N = require('./nube.js');
let n = 0; const t = (nombre, f) => { f(); n++; console.log('ok', nombre) };
const HOY = '2026-11-23', ID = 'k1';
const cli = (x = {}) => ({ id: ID, nm: 'Cliente Prueba', repetido: false, tarjetas: 1, desdes: [], ...x });
const dat = (x = {}) => ({ cli: cli(), altaId: 'a1', tipo: 'interes', base: '1000', pct: '10', fr: '', cap: '', df: '', ruta: 'R1', inicio: '2026-10-05', pc: '', recalculos: '', abonos: '', ...x });
const ic = (x = {}) => dat({ tipo: 'intcap', base: '600', pct: '20', fr: 's', cap: '20', ...x });
const prep = (d, oc = []) => F.prepararExistente(d, HOY, oc);
const ok = (d, oc) => { const r = prep(d, oc); assert.ok(r.ok, r.error); return r };
const mal = (d, texto, oc) => { const r = prep(d, oc); assert.ok(r.error, 'debía fallar'); if (texto) assert.ok(r.error.includes(texto), r.error); return r };
const ABS = ['2026-10-12 ; 100', '2026-10-19 ; 150', '2026-10-26 ; 100', '2026-11-02 ; 100'].join('\n');

t('parseMonto reparte igual que el amt() real de index.html', () => {
  const linea = fs.readFileSync('index.html', 'utf8').split('\n').find(l => l.includes('const amt = '));
  const amt = new Function(linea.replace('const amt =', 'return ').trim().replace(/;\s*$/, ''))();
  ['5', 's3', '5 s3', 's3 5', '5,5', 's2,5', '10 s0.5', '', 'abc', '5 x', '0', 's0', '5 5'].forEach(x => {
    const a = amt(x), b = F.parseMonto(x);
    if (!a) return assert.strictEqual(b, null, x);
    assert.deepStrictEqual({ m: b.m, e: b.e, s: b.s }, { m: a.m, e: a.e, s: a.s }, x)
  });
});
t('solo interés: capital, atrasos y cuota mínima reconstruidos', () => {
  const r = ok(dat({ abonos: ABS })), m = r.resumen;
  assert.equal(r.alta.primera, '2026-10-12'); assert.equal(m.capital, 950); assert.equal(m.deuda, 0);
  assert.equal(m.cuotaMinima, 100); assert.equal(m.atrasadas, 2); assert.equal(m.desde, '2026-11-09'); assert.equal(m.proxima, '2026-11-23');
  assert.equal(m.abonos, 4); assert.equal(m.total, 450); assert.equal(m.totE, 450); assert.equal(m.totS, 0);
  assert.equal(m.interes, 400); assert.equal(m.capitalAbonado, 50); assert.deepStrictEqual(r.avisos, []);
});
t('solo interés con recálculo con fecha: el interés baja desde la cuota siguiente', () => {
  const r = ok(dat({ abonos: ABS, recalculos: '2026-11-01' })), m = r.resumen;
  assert.deepStrictEqual(r.alta.recalculos, [{ fecha: '2026-11-01' }]);
  assert.equal(m.capital, 945); assert.equal(m.cuotaMinima, 95); assert.equal(m.atrasadas, 2); assert.equal(m.interes, 395); assert.equal(m.capitalAbonado, 55);
});
t('interés + capital semanal (20% de 600 ÷ 4 = 30) con efectivo y SINPE', () => {
  const r = ok(ic({ abonos: '2026-10-12 ; 50\n2026-10-19 ; s30 10\n2026-10-26 ; s30' })), m = r.resumen;
  assert.equal(r.alta.capCuota, 20); assert.equal(m.cuotaMinima, 30); assert.equal(m.capital, 570);
  assert.equal(m.totE, 60); assert.equal(m.totS, 60); assert.equal(m.total, 120); assert.equal(m.interes, 90); assert.equal(m.capitalAbonado, 30);
  assert.equal(r.pagos[1].entrada.e, 10); assert.equal(r.pagos[1].entrada.s, 30);
});
t('interés + capital quincenal con quincena fija 15,30', () => {
  const r = ok(ic({ fr: 'q', cap: '50', df: '15,30', abonos: '2026-10-15 ; 110\n2026-10-30 ; 60' }));
  assert.equal(r.alta.modo, 'fijas'); assert.deepStrictEqual(r.alta.diasFijos, [15, 30]); assert.equal(r.alta.primera, '2026-10-15');
  assert.equal(r.resumen.cuotaMinima, 60); assert.equal(r.resumen.capital, 550); assert.equal(r.resumen.atrasadas, 1); assert.equal(r.resumen.desde, '2026-11-14');
});
t('primera cuota a mano y pasada', () => {
  assert.equal(ok(ic({ pc: '2026-10-06' })).alta.primera, '2026-10-06');
  mal(ic({ pc: '2026-10-05' }), 'Primera'); mal(ic({ pc: '2026-10-11' }), 'Primera'); // = inicio y domingo
});
t('columna adelanto (adelanto, si, a, 1) adelanta cuotas con el sobrante', () => {
  const sin = ok(ic({ abonos: '2026-10-12 ; 90' })).resumen;
  assert.equal(sin.adelanto, 0); assert.equal(sin.capitalAbonado, 60);
  ['adelanto', 'si', 'sí', 'A', '1'].forEach(x => {
    const r = ok(ic({ abonos: `2026-10-12 ; 90 ; ${x}` })), m = r.resumen;
    assert.equal(m.adelanto, 30); assert.equal(m.capitalAbonado, 30); assert.equal(r.pagos[0].entrada.adelanto, true)
  });
  ['', 'no', '0'].forEach(x => assert.equal(ok(ic({ abonos: `2026-10-12 ; 90 ; ${x}` })).pagos[0].entrada.adelanto, undefined));
  mal(ic({ abonos: '2026-10-12 ; 90 ; quizas' }), 'línea 1');
});
t('justificación opcional: faltante sin justificar es aviso, con justificación no', () => {
  const sj = ok(dat({ abonos: '2026-10-12 ; 60' }));
  assert.equal(sj.resumen.deuda, 40); assert.deepStrictEqual(sj.resumen.sinJustificar, ['2026-10-12']); assert.ok(sj.avisos.some(a => a.includes('sin justificación')));
  assert.equal(sj.pagos[0].entrada.just, undefined);
  const cj = ok(dat({ abonos: '2026-10-12 ; 60 ; ; no alcanzó; pagó la mitad' }));
  assert.deepStrictEqual(cj.resumen.sinJustificar, []); assert.equal(cj.pagos[0].entrada.just, 'no alcanzó; pagó la mitad');
  assert.equal(ok(dat({ abonos: '2026-10-12 ; 100' })).pagos[0].entrada.just, undefined);
});
t('el dinero cuadra: abonado = interés + capital', () => {
  [dat({ abonos: ABS + '\n2026-11-09 ; 30' }), ic({ abonos: '2026-10-12 ; 20 s5\n2026-10-19 ; 50' }), dat({ abonos: '2026-10-12 ; 60\n2026-10-19 ; 250' })].forEach(d => {
    const m = ok(d).resumen; assert.equal(Math.round((m.interes + m.capitalAbonado) * 100), Math.round(m.total * 100));
  });
});
t('día ocupado => error y nada cambia', () => {
  const S = { clients: [], altas: [], reagendas: [], zonas: {}, days: { '2026-10-19': { base: '', km: '', e: [{ id: ID, nm: 'x', e: 0, s: 0, k: 'x', c: 0 }], ref: [], nue: [], gas: [], ext: [], notas: '' } } };
  const antes = JSON.stringify(S), oc = F.ocupadosDe(S, ID);
  assert.deepStrictEqual(oc, ['2026-10-19']);
  mal(dat({ abonos: ABS }), '2026-10-19', oc);
  assert.equal(JSON.stringify(S), antes);
  // otro cliente en ese día no bloquea
  assert.deepStrictEqual(F.ocupadosDe(S, 'otro'), []);
});
t('fecha repetida en el bloque', () => mal(dat({ abonos: '2026-10-12 ; 100\n2026-10-19 ; 100\n2026-10-12 ; 50' }), 'línea 3'));
t('fecha antes del inicio, futura o inválida, con número de línea', () => {
  mal(dat({ abonos: '2026-10-12 ; 100\n2026-10-04 ; 100' }), 'línea 2'); mal(dat({ abonos: '2026-11-24 ; 100' }), 'posterior a hoy');
  mal(dat({ abonos: '2026-13-01 ; 100' }), 'fecha inválida'); mal(dat({ abonos: '12/10/2026 ; 100' }), 'línea 1');
  assert.ok(ok(dat({ abonos: '2026-10-05 ; 10\n2026-11-23 ; 100' })).ok); // límites: inicio y hoy valen
});
t('domingo: se permite y se avisa', () => {
  const r = ok(dat({ inicio: '2026-10-01', abonos: '2026-10-11 ; 50\n2026-10-12 ; 100' }));
  assert.deepStrictEqual(r.avisos.filter(a => a.includes('domingo')), ['Abonos en domingo: 2026-10-11']);
});
t('capital 0 => bloqueo; sobra => bloqueo', () => {
  mal(ic({ abonos: '2026-10-12 ; 630' }), 'cancelado');
  mal(dat({ abonos: '2026-10-12 ; 5000' }), 'sobran');
});
t('líneas mal formadas, con número de línea', () => {
  mal(dat({ abonos: '2026-10-12 ; 100\n2026-10-19' }), 'línea 2'); mal(dat({ abonos: '2026-10-12 ; abc' }), 'monto inválido');
  mal(dat({ abonos: '\n\n2026-10-12 ; 0' }), 'línea 3'); mal(dat({ abonos: '2026-10-12 ; s' }), 'línea 1');
  const r = prep(dat({ abonos: '2026-10-12 ; x\n2026-10-19 ; y' })); assert.ok(r.error.includes('línea 1') && r.error.includes('línea 2'));
});
t('abonos en blanco y celdas de Excel (tabuladores)', () => {
  const v = ok(dat({ abonos: '' })); assert.equal(v.resumen.abonos, 0); assert.equal(v.resumen.capital, 1000); assert.equal(v.resumen.atrasadas, 6); assert.equal(v.pagos.length, 0);
  assert.equal(ok(dat({ abonos: '2026-10-12\t100\t\t' })).pagos.length, 1);
});
t('recálculos: solo interés, rango, formato, repetidos', () => {
  mal(ic({ recalculos: '2026-11-01' }), 'solo interés'); mal(dat({ recalculos: '2026-10-04' }), 'línea 1'); mal(dat({ recalculos: '2026-11-24' }), 'hoy');
  mal(dat({ recalculos: '2026-11-01\n2026-11-01' }), 'línea 2'); mal(dat({ recalculos: 'ayer' }), 'inválida');
});
t('reglas del cliente: repetido, 3 tarjetas, crédito posterior, ruta, inicio', () => {
  mal(dat({ cli: cli({ repetido: true }) }), 'repetidos'); mal(dat({ cli: cli({ tarjetas: 4 }) }), 'Máximo 3');
  mal(dat({ cli: cli({ desdes: ['2026-10-05'] }) }), 'desde esa fecha'); mal(dat({ cli: cli({ desdes: ['2026-11-01'] }) }), 'desde esa fecha');
  assert.ok(ok(dat({ cli: cli({ desdes: ['2026-10-04'], tarjetas: 3 }) })).ok);
  mal(dat({ ruta: ' ' }), 'ruta'); mal(dat({ inicio: '2026-11-24' }), 'futura'); mal(dat({ inicio: 'x' }), 'Fecha de inicio');
  mal(dat({ tipo: 'otro' }), 'Tipo'); mal(dat({ base: '' }), 'base'); mal(ic({ cap: '700' }), 'Capital');
});
t('aplicarExistente: días nuevos con estructura completa, sin tocar la base ni otros datos', () => {
  const S = { clients: [{ id: ID, name: 'Cliente Prueba', card: '', route: 'R1', phone: '', addr: '', loc: '' }], altas: [], reagendas: [], zonas: {},
    days: { '2026-10-19': { base: '50', km: '12', e: [{ id: 'otro', nm: 'Otro', e: 5, s: 0, k: 'p', c: 0 }], ref: [], nue: [], gas: [{ t: 'g', m: 1, ch: 'e' }], ext: [], notas: 'hola' } } };
  const r = ok(dat({ abonos: ABS + '\n2026-11-09 ; s20 ; ; ; ' }));
  F.aplicarExistente(S, r);
  const claves = ['base', 'e', 'ext', 'gas', 'km', 'notas', 'nue', 'ref'];
  ['2026-10-12', '2026-10-26', '2026-11-02', '2026-11-09'].forEach(f => { assert.deepStrictEqual(Object.keys(S.days[f]).sort(), claves); assert.equal(S.days[f].base, ''); assert.equal(S.days[f].e.length, 1) });
  const d = S.days['2026-10-19']; assert.equal(d.base, '50'); assert.equal(d.km, '12'); assert.equal(d.notas, 'hola'); assert.equal(d.gas.length, 1);
  assert.deepStrictEqual(d.e.map(x => x.id), ['otro', ID]); assert.equal(S.altas.length, 1); assert.equal(S.altas[0].cli, ID);
  assert.deepStrictEqual(S.days['2026-11-09'].e[0], { id: ID, nm: 'Cliente Prueba', e: 0, s: 20, k: 'p', c: 0 });
});
t('aplicarExistente es todo o nada si un día se ocupó entre la validación y el guardado', () => {
  const S = { clients: [], altas: [], reagendas: [], zonas: {}, days: {} };
  const r = ok(dat({ abonos: ABS }));
  S.days['2026-10-26'] = { base: '', km: '', e: [{ id: ID, nm: 'x', e: 0, s: 0, k: 'a', c: 0 }], ref: [], nue: [], gas: [], ext: [], notas: '' };
  const antes = JSON.stringify(S);
  assert.throws(() => F.aplicarExistente(S, r), /ocupados/); assert.equal(JSON.stringify(S), antes);
});
t('ida y vuelta por aplanar/aplicar de nube.js: alta y pagos con adelanto y just', () => {
  const S = { clients: [{ id: ID, name: 'Cliente Prueba', card: '', route: 'R1', phone: '', addr: '', loc: '' }], altas: [], reagendas: [], zonas: {}, days: {} };
  const r = ok(ic({ abonos: '2026-10-12 ; 90 ; adelanto\n2026-10-19 ; 20 ; ; no alcanzó\n2026-10-26 ; s30 5' }));
  F.aplicarExistente(S, r);
  const m = N.aplanar(S), T = N.base0(); m.forEach((v, k) => N.aplicar(T, k, v));
  assert.deepStrictEqual(T.altas, S.altas); assert.deepStrictEqual(T.altas[0].recalculos, []);
  Object.keys(S.days).forEach(f => assert.deepStrictEqual(T.days[f], S.days[f]));
  assert.equal(T.days['2026-10-12'].e[0].adelanto, true); assert.equal(T.days['2026-10-19'].e[0].just, 'no alcanzó');
  assert.deepStrictEqual(Object.keys(T.days).sort(), Object.keys(S.days).sort());
  const r2_ = ok(dat({ cli: cli({ id: 'k2' }), altaId: 'a2', abonos: '2026-10-12 ; 100', recalculos: '2026-11-01' })); F.aplicarExistente(S, r2_);
  const T2 = N.base0(); N.aplanar(S).forEach((v, k) => N.aplicar(T2, k, v)); assert.deepStrictEqual(T2.altas[1].recalculos, [{ fecha: '2026-11-01' }]);
});
console.log(n, 'pruebas correctas');
