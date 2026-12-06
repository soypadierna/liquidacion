// Datos inventados, reloj fijo, vigilancia (diálogos, errores, internet) e invariantes de los datos.
const base = require('@playwright/test');
const { expect } = base;
const fs = require('fs'), path = require('path');
const RAIZ = path.resolve(__dirname, '..');
const N = require(path.join(RAIZ, 'nube.js'));
const HOY = '2026-12-02';

// Marta: solo interés (1000 al 10%, semanal; hoy toca cuota y hay una atrasada): deber 200, cancelar 1200.
// Rosa y Ana: cuotas fijas diarias (saldo 100, cuota 10; 5 atrasadas). Ana sin teléfono ni dirección.
// Luis: sin datos de crédito. Pedro: refinanciado hoy con Recibí 50.
function datos() {
  const alta = (id, cli, x) => Object.assign({ id, cli, desde: '2026-11-18' }, x);
  const interes = (b, primera) => ({ tipo: 'interes', frecuencia: 'semanal', modo: 'cada15', diasFijos: [], base: b, pct: 10, primera, capCuota: 0, recalculos: [], cambiosCap: [] });
  const fija = () => ({ frecuencia: 'diario', modo: 'cada15', diasFijos: [], cuota: 10, saldoInicial: 100, primera: '2026-11-26', atrasadas: 0 });
  const cli = (id, name, x) => Object.assign({ id, name, card: '', route: 'Ruta 1', phone: '8800-000' + id.slice(1), addr: 'Barrio ' + name, loc: '' }, x);
  return {
    clients: [cli('k1', 'Marta'), cli('k2', 'Rosa'), cli('k3', 'Ana', { phone: '', addr: '' }), cli('k4', 'Luis'), cli('k5', 'Pedro')],
    altas: [alta('a1', 'k1', interes(1000, '2026-11-25')), alta('a2', 'k2', fija()), alta('a3', 'k3', fija()), alta('a5', 'k5', interes(500, '2026-11-25'))],
    reagendas: [], zonas: {},
    days: { [HOY]: { base: '', km: '', e: [], nue: [], gas: [], ext: [], notas: '', ref: [{
      _id: 'rf1', n: 'Pedro', b: { m: 800, e: 800, s: 0, c: 'e' }, rc: { m: 50, e: 50, s: 0, c: 'e' }, en: { m: 250, e: 250, s: 0, c: 'e' },
      i: '10', q: '', t: '', nq: 30, pu: 's', tipo: 'interes', pct: 10, fr: 'semanal', cap: 0, pc: '', df: '', jr: '', cr: { id: 'c5', cli: 'k5' } }] } }
  };
}
// El reloj de la app sigue corriendo, pero siempre arranca el 02/12/2026 a las 10:00 (hora de Bogotá)
function relojFijo() {
  const R = Date, T0 = new R('2026-12-02T10:00:00-05:00').getTime(), P0 = R.now(), ahora = () => T0 + (R.now() - P0);
  function F(...a) { if (!new.target) return new R(ahora()).toString(); return a.length ? new R(...a) : new R(ahora()) }
  F.prototype = R.prototype; F.now = ahora; F.UTC = R.UTC; F.parse = R.parse;
  window.Date = F;
}
function canon(v) { return Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v) }
// Reglas que ningún flujo puede romper
function invariantes(S) {
  Object.keys(S).forEach(k => expect(['clients', 'days', 'altas', 'reagendas', 'zonas'], 'campo nuevo fuera de aplanar: ' + k).toContain(k));
  Object.entries(S.days).forEach(([f, d]) => {
    Object.keys(d).forEach(k => expect(['base', 'km', 'e', 'ref', 'nue', 'gas', 'ext', 'notas', 'res', 'baseAuto'], `día ${f}: campo nuevo ${k}`).toContain(k));
    const ids = d.e.map(x => x.id);
    expect(new Set(ids).size, `día ${f}: más de un registro por cliente`).toBe(ids.length);
    d.e.forEach(x => expect(S.clients.some(c => c.id === x.id), `día ${f}: pago de un cliente que no existe`).toBe(true));
  });
  const ids = S.clients.map(c => c.id), nom = S.clients.map(c => c.name.toLowerCase() + '|' + c.card);
  expect(new Set(ids).size, 'ids de cliente repetidos').toBe(ids.length);
  expect(new Set(nom).size, 'nombre + tarjeta repetidos').toBe(nom.length);
  const m = N.aplanar(JSON.parse(JSON.stringify(S))), R = N.base0();
  m.forEach((v, k) => N.aplicar(R, k, v));
  const m2 = N.aplanar(R);
  expect([...m2.keys()].sort(), 'ida y vuelta aplanar/aplicar: claves').toEqual([...m.keys()].sort());
  m.forEach((v, k) => expect(canon(m2.get(k)), 'ida y vuelta aplanar/aplicar: ' + k).toBe(canon(v)));
}
function archivosDeSw() {
  const src = fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8');
  return { version: (/const VERSION = '([^']+)'/.exec(src) || [])[1], archivos: JSON.parse(/const ARCHIVOS = (\[[^\]]*\])/.exec(src)[1].replace(/'/g, '"')) };
}
// Tamaños (px) de los campos y botones visibles dentro de "raiz"
const medidas = (page, raiz) => page.$$eval(raiz, rs => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 };
  const campos = rs.flatMap(r => [...r.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]),select,textarea')]).filter(vis);
  const botones = rs.flatMap(r => [...r.querySelectorAll('button')]).filter(vis);
  return { campos: campos.length, botones: botones.length, fuente: Math.min(...campos.map(c => parseFloat(getComputedStyle(c).fontSize)), 99), alto: Math.min(...botones.map(b => b.getBoundingClientRect().height), 999) };
});

const test = base.test.extend({
  app: async ({ page, context }, use) => {
    const app = { page, context, permitidos: [], dialogos: [], inesperados: [], errores: [], externas: [] };
    const local = u => !/^https?:$/.test(u.protocol) || ['127.0.0.1', 'localhost'].includes(u.hostname);
    await context.route(u => !local(u), r => r.abort()); // nada sale a internet
    page.on('request', rq => { try { if (!local(new URL(rq.url()))) app.externas.push(rq.url()) } catch (e) { } });
    page.on('dialog', async d => {
      app.dialogos.push(d.type() + ': ' + d.message());
      const p = app.permitidos.find(x => x.patron.test(d.message()));
      if (!p) { app.inesperados.push(d.type() + ': ' + d.message()); return d.dismiss() }
      return p.accion === 'dismiss' ? d.dismiss() : d.accept();
    });
    page.on('pageerror', e => app.errores.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') app.errores.push('console.error: ' + m.text()) });
    app.abrir = async S => {
      const json = S === null ? '' : JSON.stringify(S || datos());
      await page.addInitScript(relojFijo);
      await page.addInitScript(j => { try { if (!localStorage.getItem('__e2e')) { localStorage.setItem('__e2e', '1'); if (j) localStorage.setItem('liq', j) } } catch (e) { } }, json);
      await page.goto('/');
      await page.waitForSelector('#nv-bar');
    };
    app.S = () => page.evaluate(() => JSON.parse(JSON.stringify(S)));
    app.pagos = async () => (await app.S()).days[HOY].e;
    app.verificar = async () => invariantes(await app.S());
    app.vista = v => page.locator(`#nv-bar [data-v=${v}]`).click();
    app.pagar = async t => { await page.locator('#in').fill(t); await page.locator('#in').press('Enter') };
    await use(app);
    expect(app.inesperados, 'diálogos inesperados').toEqual([]);
    expect(app.externas, 'peticiones a internet').toEqual([]);
    expect(app.errores, 'errores de consola o de la página').toEqual([]);
  }
});
module.exports = { test, expect, HOY, RAIZ, datos, invariantes, archivosDeSw, medidas };