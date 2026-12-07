const { test, expect } = require('./ayudas');
const { grande, costoNube } = require('./ayudas-grandes');
const CPU = Number(process.env.CPU || 4), ESTRICTO = !!process.env.PERF_ESTRICTO;
const ESCENARIOS = [['hoy (14 días, 120 clientes)', 120, 14], ['6 meses (180 días, 250 clientes)', 250, 180], ['1 año (365 días, 300 clientes)', 300, 365]];
// ms que consideramos aceptables en el teléfono (el procesador de Chromium va frenado ×CPU)
const PRESUPUESTO = { carga: 5000, render: 300, save: 200, stringify: 150, lista: 250, cierre: 400, tipeoFrio: 150, tipeoCaliente: 80, datosTodos: 400, delCliente: 250, nubeNode: 400 };

for (const [nombre, clientes, dias] of ESCENARIOS) {
  test(`@rendimiento ${nombre}`, async ({ app, browserName }) => {
    test.setTimeout(240000);
    const { page } = app, S = grande({ clientes, dias });
    if (browserName === 'chromium') { try { await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: CPU }) } catch (e) { } }
    const t0 = Date.now(); await app.abrir(S); const carga = Date.now() - t0;
    const g = await page.evaluate(() => ({ clientes: S.clients.length, dias: Object.keys(S.days).length, chars: (localStorage.getItem('liq') || '').length }));
    expect(g.clientes, 'el navegador no pudo guardar estos datos en localStorage (cuota llena)').toBe(clientes);
    const m = await page.evaluate(() => {
      const med = x => { x.sort((p, q) => p - q); return Math.round(x[x.length >> 1] * 10) / 10 };
      const t = (f, n = 5) => { const x = []; for (let i = 0; i < n; i++) { const a = performance.now(); f(); x.push(performance.now() - a) } return med(x) };
      const C = window.Creditos, r = {};
      r.stringify = t(() => JSON.stringify(S));
      r.save = t(() => save());
      r.render = t(() => render());
      r.lista = t(() => { window.Lista.filas().forEach(f => window.Lista.texto(f)) }, 3);
      r.cierre = t(() => { window.Lista.filas().forEach(f => window.Lista.texto(f)); ((S.days[date] || {}).e || []).filter(x => x.k === 'p').forEach(x => C.reparto(x.id, date)) }, 3);
      const hoy = window.Ficha.hoyReal(), deps = window.Ficha.deps();
      r.datosTodos = t(() => S.clients.forEach(c => window.Ficha.datos(S, c, date, hoy, deps)), 3);
      r.porCobrarTodos = typeof window.Ficha.porCobrar === 'function' ? t(() => S.clients.forEach(c => window.Ficha.porCobrar(S, c, date, hoy, deps)), 3) : -1;
      // delCliente: con el índice de la 9b-1 instalado se compara con la versión original; si no, solo se mide
      r.hayIndice = typeof C.delClienteLento === 'function';
      r.delCliente = t(() => { if (C.reiniciarIndice) C.reiniciarIndice(); S.clients.forEach(c => C.delCliente(c.id)) }, 3);
      r.delLento = r.hayIndice ? t(() => S.clients.forEach(c => C.delClienteLento(c.id)), 3) : 0;
      r.difs = r.hayIndice ? S.clients.filter(c => JSON.stringify(C.delCliente(c.id)) !== JSON.stringify(C.delClienteLento(c.id))).length : 0;
      // dónde se va el tiempo: calcular el estado de cada crédito, por tipo
      const est = pred => t(() => S.clients.forEach(c => C.delCliente(c.id).forEach(x => { if (pred(x.motor)) { try { C.motor(x.motor).estado(x.motor, date) } catch (e) { } } })), 3);
      r.estFijas = est(mo => !mo.tipo); r.estInteres = est(mo => mo.tipo === 'interes'); r.estIntcap = est(mo => mo.tipo === 'intcap');
      r.creditos = { fijas: 0, interes: 0, intcap: 0, pagosFijas: 0, pagosInteres: 0 };
      S.clients.forEach(c => C.delCliente(c.id).forEach(x => { const k = x.motor.tipo || 'fijas'; r.creditos[k]++; if (k === 'fijas') r.creditos.pagosFijas += x.motor.pagos.length; else r.creditos.pagosInteres += x.motor.pagos.length }));
      $('#in').value = 'Cliente 0001 150';
      r.tipeoCaliente = t(() => sug());
      const fr = []; for (let i = 0; i < 4; i++) { render(); const a = performance.now(); sug(); fr.push(performance.now() - a) } r.tipeoFrio = med(fr);
      $('#in').value = ''; sug();
      return r;
    });
    if (m.hayIndice) expect(m.difs, 'delCliente (índice) distinto del original en la cartera grande').toBe(0);
    const nube = costoNube(S);
    const v = { carga, ...m, nubeNode: nube.ms };
    const kb = g.chars / 1024, porDia = (g.chars + nube.liqNube) / dias, restan = Math.max(0, Math.floor((2500000 - g.chars - nube.liqNube) / porDia));
    const lentos = Object.keys(PRESUPUESTO).filter(k => v[k] > PRESUPUESTO[k]);
    console.log(`\n=== ${nombre} · ${browserName}${browserName === 'chromium' ? ' (procesador ×' + CPU + ' más lento)' : ''} ===\n` +
      `datos: ${g.clientes} clientes · ${g.dias} días · liq ${(kb / 1024).toFixed(2)} MB + liq_nube ~${(nube.liqNube / 1048576).toFixed(2)} MB · ~${(porDia / 1024).toFixed(1)} KB/día · con el tope conservador (2,5 M de caracteres) quedan ~${restan} días\n` +
      `créditos: ${m.creditos.fijas} fijas (${m.creditos.pagosFijas} pagos) · ${m.creditos.interes + m.creditos.intcap} de interés (${m.creditos.pagosInteres} pagos) · sincronización: ${nube.registros} registros\n` +
      Object.keys(PRESUPUESTO).map(k => `${k.padEnd(14)} ${String(v[k]).padStart(8)} ms  (límite ${PRESUPUESTO[k]})  ${v[k] > PRESUPUESTO[k] ? 'LENTO' : 'ok'}`).join('\n') +
      `\npor cobrar (todos, no bloquea la pantalla): ${m.porCobrarTodos} ms · estado de créditos: fijas ${m.estFijas} ms · solo interés ${m.estInteres} ms · interés + capital ${m.estIntcap} ms` +
      (m.hayIndice ? `\ndelClienteLento ${String(m.delLento).padStart(8)} ms  (original; el índice es ×${(m.delLento / Math.max(m.delCliente, 0.1)).toFixed(1)}) · equivalencia: ${m.difs === 0 ? 'OK' : m.difs + ' clientes distintos'}` : '\níndice de créditos (9b-1): NO instalado, delCliente es el original') +
      `\nresumen: ${lentos.length ? 'LENTO en ' + lentos.join(', ') : 'todo dentro del límite'}\n`);
    await test.info().attach('rendimiento', { body: JSON.stringify({ nombre, browserName, cpu: CPU, ...g, ...v, restan }, null, 2), contentType: 'application/json' });
    if (ESTRICTO) expect(lentos, 'operaciones lentas').toEqual([]);
  });
}