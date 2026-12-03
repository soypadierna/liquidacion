/* Liquidación — PROTOTIPO. Datos inventados y reparto de DEMOSTRACIÓN.
   NO reemplaza motor.js ni motor-interes.js: replica el orden de pago de la decisión 5
   (interés vigente → deuda/atrasadas → adelanto si se marca → capital) solo para poder clicar. */
(function (g) {
  'use strict';
  var HOY = '2026-12-02';
  var U = function (s) { var p = s.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
  var F = function (t) { return new Date(t).toISOString().slice(0, 10); };
  var suma = function (f, n) { return F(U(f) + n * 864e5); };
  var dsem = function (f) { return new Date(U(f)).getUTCDay(); };
  var fmt = function (n) { n = Math.round(n || 0); return (n < 0 ? '-' : '') + '₡' + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  var corto = function (f) { return f.slice(8) + '/' + f.slice(5, 7); };
  var sinDomingo = function (f) { return dsem(f) === 0 ? suma(f, -1) : f; };
  var NOMDIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

  function paso(cr) { return cr.frecuencia === 'quincenal' ? 14 : 7; }
  function interesDe(o) {
    var div = o.tipo === 'intcap' ? (o.frecuencia === 'quincenal' ? 2 : 4) : 1;
    return Math.round((o.base || 0) * (o.pct || 0) / 100 / div);
  }
  function primeraDefecto(tipo, frecuencia) {
    if (tipo === 'fija') return sinDomingo(suma(HOY, 1)) === suma(HOY, 1) ? suma(HOY, 1) : suma(HOY, 2);
    return sinDomingo(suma(HOY, frecuencia === 'quincenal' ? 14 : 7));
  }

  // Reparto de demostración
  function sim(cr, pagos) {
    var pas = paso(cr), intq = interesDe(cr), cuotas = [], f;
    for (f = cr.primera; f <= suma(HOY, 2 * pas); f = suma(f, pas)) cuotas.push({ fecha: f, int: intq, pag: 0 });
    var ev = [];
    pagos.forEach(function (p) { ev.push({ k: 0, f: p.fecha, p: p }); });
    (cr.recalculos || []).forEach(function (r) { ev.push({ k: 1, f: r.fecha }); });
    ev.sort(function (a, b) { return a.f < b.f ? -1 : a.f > b.f ? 1 : a.k - b.k; });
    var capital = cr.base, deuda = 0, reps = [];
    var capPact = function (fe) { var v = cr.capCuota || 0; (cr.cambiosCap || []).forEach(function (c) { if (c.fecha <= fe) v = c.valor; }); return v; };
    ev.forEach(function (x) {
      if (x.k === 1) {
        var ni = Math.round(capital * cr.pct / 100);
        cuotas.forEach(function (c) { if (c.fecha >= x.f && c.pag === 0) c.int = ni; });
        intq = ni; return;
      }
      var p = x.p, rest = p.monto, falt = 0;
      var rep = { interes: 0, atras: 0, deuda: 0, adelanto: 0, capital: 0, exceso: 0 };
      var vig = cuotas.filter(function (c) { return c.fecha >= p.fecha; })[0];
      if (vig) {
        var need = vig.int - vig.pag, t = Math.min(rest, need);
        vig.pag += t; rest -= t; rep.interes = t;
        if (vig.fecha === p.fecha && t < need) { falt = need - t; vig.pag = vig.int; }
      }
      var dd = Math.min(rest, deuda); deuda -= dd; rest -= dd; rep.deuda = dd;
      cuotas.filter(function (c) { return c.fecha < p.fecha && c.int - c.pag > 0; }).forEach(function (c) {
        var t2 = Math.min(rest, c.int - c.pag); c.pag += t2; rest -= t2; rep.atras += t2;
      });
      if (p.adelanto && rest > 0) {
        var cp = Math.min(rest, capPact(p.fecha), capital); capital -= cp; rest -= cp; rep.adelanto += cp;
        cuotas.filter(function (c) { return c.fecha > p.fecha && c !== vig && c.int - c.pag > 0; }).forEach(function (c) {
          var t3 = Math.min(rest, c.int - c.pag); if (t3 > 0) { c.pag += t3; rest -= t3; rep.adelanto += t3; }
        });
      }
      var c2 = Math.min(rest, capital); capital -= c2; rest -= c2; rep.capital = c2; rep.exceso = rest;
      if (falt) deuda += falt;
      reps.push({ fecha: p.fecha, monto: p.monto, rep: rep, falt: falt, just: p.just || '', c: p.c });
    });
    return { cuotas: cuotas, capital: capital, deuda: deuda, reps: reps };
  }

  function sumaPagos(cr, fn) { return (cr.pagos || []).filter(fn || function () { return true; }).reduce(function (a, p) { return a + p.monto; }, 0); }

  function estadoFija(cr) {
    var pag = sumaPagos(cr), saldo = Math.max(0, cr.saldoInicial - pag);
    var esp = 0, f;
    for (f = suma(cr.desde, 1); f <= HOY; f = suma(f, 1)) if (dsem(f)) esp++;
    var atrasTot = Math.max(0, esp - Math.floor(pag / cr.cuota));
    var minimo = Math.min(saldo, atrasTot * cr.cuota);
    var pagoHoy = sumaPagos(cr, function (p) { return p.fecha === HOY; });
    return {
      tipo: 'fija', cancelado: saldo <= 0 || !!cr.cerrado, saldo: saldo, capital: saldo, deuda: 0,
      minimo: saldo <= 0 ? 0 : minimo, atrasN: atrasTot, atrasDesde: null, atrasMonto: atrasTot * cr.cuota,
      hoyC: Math.min(cr.cuota, saldo), interesCuota: 0, capPact: 0, proxima: null, cancelarMonto: saldo,
      pagoHoy: pagoHoy, repHoy: null, faltHoy: 0, reag: null, cuota: cr.cuota
    };
  }

  function estado(cr) {
    var pagoHoy = sumaPagos(cr, function (p) { return p.fecha === HOY; });
    if (cr.cerrado) return { tipo: cr.tipo, cancelado: true, cerrado: cr.cerrado, minimo: 0, atrasN: 0, atrasMonto: 0, cancelarMonto: 0, pagoHoy: pagoHoy, faltHoy: 0, hoyC: 0, interesCuota: 0, capPact: 0, capital: 0, deuda: 0 };
    if (cr.tipo === 'fija') return estadoFija(cr);
    var r = sim(cr, cr.pagos || []), cuotas = r.cuotas;
    var cancelado = r.capital <= 0 && r.deuda <= 0;
    var rg = cr.reag && cr.reag.hasta > HOY ? cr.reag : null;
    var falta = function (c) { return c.int - c.pag; };
    var atras = cuotas.filter(function (c) { return c.fecha < HOY && falta(c) > 0 && !(rg && rg.cuota === c.fecha); });
    var vig = cuotas.filter(function (c) { return c.fecha >= HOY; })[0];
    var hoyC = vig && vig.fecha === HOY && !(rg && rg.cuota === HOY) ? falta(vig) : 0;
    var atrasMonto = atras.reduce(function (a, c) { return a + falta(c); }, 0);
    var minimo = cancelado ? 0 : atrasMonto + r.deuda + hoyC;
    var prox = cuotas.filter(function (c) { return c.fecha > HOY; })[0];
    var vencidas = cuotas.filter(function (c) { return c.fecha < HOY; }).reduce(function (a, c) { return a + falta(c); }, 0);
    var cancelarMonto = cancelado ? 0 : r.capital + r.deuda + vencidas + (vig ? falta(vig) : 0);
    var capPact = cr.capCuota || 0; (cr.cambiosCap || []).forEach(function (c) { if (c.fecha <= HOY) capPact = c.valor; });
    var repHoy = r.reps.filter(function (x) { return x.fecha === HOY; })[0] || null;
    return {
      tipo: cr.tipo, cancelado: cancelado, capital: r.capital, deuda: r.deuda, minimo: minimo,
      atrasN: atras.length, atrasDesde: atras[0] ? atras[0].fecha : null, atrasMonto: atrasMonto,
      hoyC: hoyC, interesCuota: vig ? vig.int : cuotas[cuotas.length - 1].int, capPact: capPact,
      proxima: prox ? { fecha: prox.fecha, monto: prox.int } : null, cancelarMonto: cancelarMonto,
      pagoHoy: pagoHoy, repHoy: repHoy, faltHoy: repHoy ? repHoy.falt : 0, reag: rg,
      cuotaVigente: vig ? vig.fecha : null
    };
  }

  function previsualizar(cr, monto, adelanto) {
    var base = (cr.pagos || []).filter(function (p) { return p.fecha !== HOY; });
    if (cr.tipo === 'fija') {
      var sb = sumaPagos({ pagos: base });
      var restante = Math.max(0, cr.saldoInicial - sb);
      return { rep: null, falt: 0, saldo: Math.max(0, restante - monto), cancelo: monto > 0 && monto >= restante, exceso: Math.max(0, monto - restante) };
    }
    var pagos = monto > 0 ? base.concat([{ fecha: HOY, monto: monto, adelanto: !!adelanto }]) : base;
    var r = sim(cr, pagos), x = r.reps.filter(function (y) { return y.fecha === HOY; })[0];
    return {
      rep: x ? x.rep : null, falt: x ? x.falt : 0, capital: r.capital, deuda: r.deuda,
      cancelo: monto > 0 && r.capital <= 0 && r.deuda <= 0, exceso: x ? x.rep.exceso : 0
    };
  }

  function repartos(cr) {
    if (cr.tipo === 'fija' || cr.cerrado) return (cr.pagos || []).map(function (p) { return { fecha: p.fecha, monto: p.monto, rep: null, falt: 0, just: p.just || '' }; });
    return sim(cr, cr.pagos || []).reps;
  }

  function semilla() {
    var cli = function (id, nombre, zona, tel, dir, creditos, extra) {
      var c = { id: id, nombre: nombre, zona: zona, tel: tel, dir: dir, creditos: creditos };
      for (var k in (extra || {})) c[k] = extra[k];
      return c;
    };
    var ci = function (id, base, pct, primera, pagos, extra) {
      var c = { id: id, tipo: 'interes', base: base, pct: pct, frecuencia: 'semanal', primera: primera, desde: suma(primera, -7), pagos: pagos || [], recalculos: [], cambiosCap: [] };
      for (var k in (extra || {})) c[k] = extra[k];
      return c;
    };
    return {
      base: 0,
      gastos: [{ concepto: 'Gasolina', monto: 4000 }],
      extras: [],
      clientes: [
        cli('k1', 'Marta Rojas', 'Centro', '8811-2201', 'Barrio Lujan, casa verde', [ci('c1', 100000, 10, '2026-12-02')], { resPrev: 'Pagó completo (25/11)' }),
        cli('k2', 'Jorge Salas', 'Centro', '8822-3302', 'Frente a la escuela', [
          ci('c2', 200000, 20, '2026-11-25', [{ fecha: '2026-11-25', monto: 15000, e: 15000 }], { tipo: 'intcap', capCuota: 5000, desde: '2026-11-18' })]),
        cli('k3', 'Lucía Mora', 'Centro', '8833-4403', 'Plaza vieja, local 4', [
          ci('c3', 50000, 10, '2026-11-18'),
          ci('c4', 80000, 20, '2026-11-26', [], { tipo: 'intcap', capCuota: 4000 }),
          ci('c5', 30000, 10, '2026-12-04')], { resPrev: 'No dio (01/12)' }),
        cli('k4', 'Rosa Jiménez', 'Centro', '8844-5504', 'Calle 5, mercado', [
          { id: 'c6', tipo: 'fija', saldoInicial: 50000, cuota: 2500, frecuencia: 'diario', desde: '2026-11-20',
            pagos: [{ fecha: '2026-11-23', monto: 10000, e: 10000 }, { fecha: '2026-11-30', monto: 10000, e: 10000 }, { fecha: HOY, monto: 2500, e: 2500 }] }]),
        cli('k5', 'Carlos Núñez', 'Centro', '8855-6605', 'Villa Hermosa', [
          { id: 'c7', tipo: 'interes', base: 100000, pct: 10, frecuencia: 'semanal', primera: '2026-11-25', desde: '2026-11-18', cerrado: 'refinanciado',
            pagos: [{ fecha: HOY, monto: 15000, e: 15000, recibi: true }], recalculos: [], cambiosCap: [] },
          ci('c8', 120000, 10, '2026-12-09', [], { desde: HOY })], { refHoy: { recibi: 15000, anterior: 'c7' } }),
        cli('k6', 'Elena Brenes', 'Centro', '8866-7706', 'Urbanización Los Pinos', [
          { id: 'c9', tipo: 'fija', saldoInicial: 30000, cuota: 3000, frecuencia: 'diario', desde: '2026-11-24', pagos: [{ fecha: '2026-11-26', monto: 3000, e: 3000 }] }]),
        cli('k7', 'Pedro Vargas', 'Norte', '8877-8807', 'Cruce de San Pablo', [
          ci('c10', 60000, 10, '2026-11-11', [{ fecha: '2026-11-11', monto: 6000, e: 6000 }, { fecha: '2026-11-18', monto: 6000, e: 6000 }, { fecha: '2026-11-25', monto: 66000, e: 66000, c: 1 }])]),
        cli('k8', 'Ana Quesada', 'Norte', '', '', [ci('c11', 40000, 10, '2026-12-02')]),
        cli('k9', 'Sofía Araya', 'Norte', '8899-0009', 'Residencial Sur', [
          ci('c12', 70000, 10, '2026-11-25', [{ fecha: '2026-11-25', monto: 7000, e: 7000 }], { reag: { hasta: '2026-12-05', motivo: 'Compromiso de pago', cuota: '2026-12-02' } })]),
        cli('k10', 'Diego Fallas', 'Norte', '8800-1010', 'Alameda 3', [
          ci('c13', 150000, 20, '2026-12-02', [{ fecha: HOY, monto: 9000, e: 9000 }], { tipo: 'intcap', frecuencia: 'quincenal', capCuota: 10000, desde: '2026-11-18' })])
      ]
    };
  }

  var D = { HOY: HOY, fmt: fmt, corto: corto, suma: suma, dsem: dsem, NOMDIA: NOMDIA, estado: estado, previsualizar: previsualizar,
    repartos: repartos, interesDe: interesDe, primeraDefecto: primeraDefecto, sinDomingo: sinDomingo, db: null };
  D.reset = function () { D.db = semilla(); D.guardar(); };
  D.restaurar = function (snap) { D.db = JSON.parse(snap); D.guardar(); };
  D.guardar = function () { try { localStorage.setItem('proto_liq', JSON.stringify(D.db)); } catch (e) {} };
  try { var s = typeof localStorage !== 'undefined' && localStorage.getItem('proto_liq'); D.db = s ? JSON.parse(s) : semilla(); } catch (e) { D.db = semilla(); }
  if (typeof module !== 'undefined') module.exports = D; else g.Datos = D;
})(typeof window !== 'undefined' ? window : globalThis);
