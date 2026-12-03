/* Liquidación — PROTOTIPO de interfaz. Datos inventados. Ver DISENO.md para lo que escribe cada campo en el modelo real. */
(function () {
  'use strict';
  var D = window.Datos, HOY = D.HOY, fmt = D.fmt, corto = D.corto;
  var marco = /vista=iphone/.test(location.search);
  if (marco) document.body.classList.add('marco');
  var PC = function () { return !marco && window.matchMedia('(min-width:1000px)').matches; };
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var num = function (v) { return parseInt(String(v == null ? '' : v).replace(/\D/g, ''), 10) || 0; };
  var TIPO = { fija: 'Cuotas fijas', interes: 'Solo interés', intcap: 'Interés + capital' };
  var st = { tab: 'hoy', filtro: 'debe', sel: null, fich: null, pago: null, undo: [], off: false, err: false, vacio: false, carga: true, pend: 0, more: false, dejar: {}, contado: '', fc: null, tm: null };

  var clientes = function () { return st.vacio ? [] : D.db.clientes; };
  var cliente = function (id) { return D.db.clientes.filter(function (c) { return c.id === id; })[0]; };
  var credito = function (c, id) { return c.creditos.filter(function (x) { return x.id === id; })[0] || c.creditos[0]; };
  var activos = function (c) { return c.creditos.filter(function (x) { return !D.estado(x).cancelado; }); };

  function estCli(c) {
    var cs = c.creditos.map(function (cr) { return { cr: cr, e: D.estado(cr) }; });
    var act = cs.filter(function (x) { return !x.e.cancelado; });
    var o = { cs: cs, act: act, debe: 0, atras: 0, pago: 0, falt: 0, reag: null, ref: c.refHoy || null, cancelado: cs.length > 0 && act.length === 0 && !c.refHoy };
    cs.forEach(function (x) {
      o.pago += x.e.pagoHoy || 0;
      if (!x.e.cancelado) { o.debe += x.e.minimo; o.atras += x.e.atrasN; o.falt += x.e.faltHoy || 0; if (x.e.reag) o.reag = x.e.reag; }
    });
    return o;
  }
  function faltan(c) { var f = []; if (!c.tel) f.push('tel'); if (!c.dir) f.push('dir'); return f; }
  var ETQ = { tel: 'teléfono', dir: 'dirección' };

  /* ---------- cambios con deshacer ---------- */
  function cambio(msg, fn) {
    if (st.err) { render(); return false; }
    st.undo.push({ msg: msg, snap: JSON.stringify(D.db) });
    if (st.undo.length > 20) st.undo.shift();
    fn(); D.guardar();
    if (st.off) st.pend++;
    toast(msg, true);
    return true;
  }
  function deshacer() {
    var u = st.undo.pop(); if (!u) return toast('Nada que deshacer');
    D.restaurar(u.snap); st.sel = null; st.pago = null; toast('Deshecho: ' + u.msg); render();
  }
  function toast(msg, undo) {
    var t = $('#toast'); t.innerHTML = '<span>' + esc(msg) + '</span>' + (undo && st.undo.length ? '<button data-a="undo">Deshacer</button>' : '');
    t.classList.remove('hide'); clearTimeout(st.tm); st.tm = setTimeout(function () { t.classList.add('hide'); }, 7000);
  }

  /* ---------- totales ---------- */
  function totales() {
    var e = 0, s = 0, n = 0;
    D.db.clientes.forEach(function (c) { c.creditos.forEach(function (cr) { (cr.pagos || []).forEach(function (p) { if (p.fecha === HOY) { n++; s += (p.s || 0); e += p.monto - (p.s || 0); } }); }); });
    var g = D.db.gastos.reduce(function (a, x) { return a + x.monto; }, 0), x2 = D.db.extras.reduce(function (a, x) { return a + x.monto; }, 0);
    return { e: e, s: s, n: n, g: g, x: x2, caja: (D.db.base || 0) + e + x2 - g };
  }

  /* ---------- cabecera, banner, tabs ---------- */
  function cab() {
    $('#fecha').textContent = 'Mié 02/12/2026';
    var b = $('#banner');
    if (st.err) b.innerHTML = '<div class="banner b-err">⛔ No se pudo guardar. Tus datos siguen como estaban. <button data-a="reintentar">Reintentar</button></div>';
    else if (st.off) b.innerHTML = '<div class="banner b-off">📵 Sin conexión · todo se guarda en el teléfono' + (st.pend ? ' · ' + st.pend + ' cambio(s) por sincronizar' : '') + '</div>';
    else b.innerHTML = '';
    document.querySelectorAll('.tabs button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-t') === st.tab); });
  }

  /* ---------- HOY ---------- */
  function resumen() {
    var t = totales(), L = clientes(), por = 0, n = 0;
    L.forEach(function (c) { var e = estCli(c); if (e.debe > 0) { n++; por += e.debe; } });
    return '<div class="res"><div class="kpi"><small>Cobrado hoy</small><b>' + fmt(t.e + t.s) + '</b><small>efectivo ' + fmt(t.e) + ' · SINPE ' + fmt(t.s) + '</small></div>' +
      '<div class="kpi"><small>Por cobrar hoy</small><b>' + fmt(por) + '</b><small>' + n + ' cliente(s)</small></div></div>';
  }
  function filtros() {
    var L = clientes(), c1 = 0, c2 = 0;
    L.forEach(function (c) { var e = estCli(c); if (e.debe > 0) c1++; if (e.pago > 0) c2++; });
    var f = function (k, t, n) { return '<button class="chip' + (st.filtro === k ? ' on' : '') + '" data-a="filtro" data-f="' + k + '">' + t + (n != null ? ' · ' + n : '') + '</button>'; };
    return '<div class="chips">' + f('debe', 'Debe hoy', c1) + f('pago', 'Ya pagaron', c2) + f('todos', 'Todos', L.length) + '</div>';
  }
  function pill(c, e) {
    if (e.ref) return '<span class="pill p-av">Refinanciado hoy</span>';
    if (e.debe > 0) return '<span class="pill p-mal">' + (e.pago > 0 ? 'Pagó ' + fmt(e.pago) + ' · ' : '') + 'debe ' + fmt(e.debe) + '</span>';
    if (e.pago > 0) return '<span class="pill p-ok">Pagó ' + fmt(e.pago) + '</span>';
    if (e.reag) return '<span class="pill p-av">Reagendado ' + corto(e.reag.hasta) + '</span>';
    if (e.cancelado) return '<span class="pill p-n">Cancelado</span>';
    return '<span class="pill p-n">Al día</span>';
  }
  function sub(c, e) {
    var p = [];
    if (e.cs.length > 1) p.push(e.cs.length + ' créditos'); else p.push(TIPO[e.cs[0].cr.tipo]);
    if (e.atras > 0) p.push(e.atras + ' atrasada' + (e.atras > 1 ? 's' : ''));
    if (e.falt > 0) p.push('⚠ faltante ' + fmt(e.falt));
    if (faltan(c).length) p.push('faltan datos');
    return p.join(' · ');
  }
  function fila(c) {
    var e = estCli(c), abierto = st.sel === c.id;
    return '<div class="fila' + (abierto && !PC() ? ' open' : '') + '"><button class="fh' + (abierto && PC() ? ' sel' : '') + '" data-a="sel" data-id="' + c.id + '"><div class="fn"><b>' + esc(c.nombre) + '</b><small>' + esc(sub(c, e)) + '</small></div>' + pill(c, e) + '</button>' +
      (abierto && !PC() ? formPago(c) : '') + '</div>';
  }
  function listaFiltrada() {
    var L = clientes();
    var F = L.filter(function (c) { var e = estCli(c); return st.filtro === 'todos' || (st.filtro === 'debe' ? e.debe > 0 : e.pago > 0); });
    if (!L.length) return '<div class="vacio"><b>Aún no hay clientes</b>Crea el primero con su crédito. Podrás completar teléfono y dirección después.<br><button class="prim" data-a="nuevoCred">+ Crédito nuevo</button></div>';
    if (!F.length) return '<div class="vacio"><b>' + (st.filtro === 'debe' ? 'Nadie debe en este momento 🎉' : 'Todavía no hay pagos hoy') + '</b>Cambia el filtro para ver todos.</div>';
    var out = '', z = '';
    F.slice().sort(function (a, b) { return a.zona < b.zona ? -1 : a.zona > b.zona ? 1 : 0; }).forEach(function (c) {
      if (c.zona !== z) { z = c.zona; out += '<div class="zona">— ' + esc(z) + ' —</div>'; }
      out += fila(c);
    });
    return out;
  }
  function colLista() {
    return '<div class="col">' + resumen() + filtros() + listaFiltrada() + '<button class="sec" data-a="nuevoCred">+ Crédito / cliente nuevo</button></div>';
  }

  /* ---------- Ficha previa al cobro + formulario de pago ---------- */
  function ficha(c, cr, es) {
    var h = '<div class="ficha">';
    if (cr.tipo === 'fija') {
      h += '<div class="big"><small>Saldo</small><b>' + fmt(es.saldo) + '</b></div>' +
        '<div><small>Cuota diaria</small><b>' + fmt(cr.cuota) + '</b></div>' +
        '<div><small>Cuotas pendientes</small><b class="' + (es.atrasN > 1 ? 'mal' : '') + '">' + es.atrasN + ' · ' + fmt(es.minimo) + '</b></div>';
    } else {
      h += '<div class="big"><small>Deuda para cancelar hoy</small><b>' + fmt(es.cancelarMonto) + '</b></div>' +
        '<div><small>Cuota de hoy</small><b>' + (es.hoyC > 0 ? 'interés ' + fmt(es.interesCuota) + (cr.tipo === 'intcap' && es.capPact ? ' + cap. ' + fmt(es.capPact) : '') : 'No vence hoy') + '</b></div>' +
        '<div><small>Atrasadas</small><b class="' + (es.atrasN ? 'mal' : '') + '">' + (es.atrasN ? es.atrasN + ' desde ' + corto(es.atrasDesde) + ' · ' + fmt(es.atrasMonto) : 'Ninguna') + '</b></div>' +
        (es.deuda > 0 ? '<div><small>Faltante (deuda)</small><b class="mal">' + fmt(es.deuda) + '</b></div>' : '') +
        '<div><small>Próxima cuota</small><b>' + (es.proxima ? corto(es.proxima.fecha) + ' · ' + fmt(es.proxima.monto) : '—') + '</b></div>' +
        '<div><small>Capital</small><b>' + fmt(es.capital) + '</b></div>';
    }
    h += '<div class="big rs"><small>Resultado previo</small><b>' + esc(c.resPrev || 'Sin resultados') + '</b></div></div>';
    return h;
  }
  function abrirPago(id) {
    var c = cliente(id); if (!c) return;
    st.sel = id; st.more = false;
    var crId;
    if (c.refHoy) crId = c.refHoy.anterior;
    else { var e = estCli(c); var x = e.act.filter(function (y) { return y.e.minimo > 0; })[0] || e.act[0] || e.cs[0]; crId = x.cr.id; }
    cargarPago(c, crId);
  }
  function cargarPago(c, crId) {
    var cr = credito(c, crId), hoy = (cr.pagos || []).filter(function (p) { return p.fecha === HOY; })[0];
    var ed = hoy && !c.refHoy;
    st.pago = { cli: c.id, cr: cr.id, monto: ed ? String(hoy.monto) : '', via: hoy && hoy.s ? 's' : 'e', adel: !!(ed && hoy.adelanto), just: ed && hoy.just ? hoy.just : '', ref: false, prev: ed ? hoy.monto : 0, cambia: false };
  }
  function formPago(c) {
    var p = st.pago; if (!p || p.cli !== c.id) return '';
    var e = estCli(c), cr = credito(c, p.cr), es = D.estado(cr);
    var h = '<div class="pf" data-pf="' + c.id + '">';
    if (c.refHoy) {
      h += '<div class="aviso a-av"><b>Hoy refinanciaste a ' + esc(c.nombre) + '.</b> El «Recibí» de ' + fmt(c.refHoy.recibi) + ' ya cuenta como pago de hoy en el crédito anterior. ¿Hay además otro abono?' +
        (p.ref ? '' : '<div class="row"><button data-a="refSi">Sí, otro abono</button><button data-a="refNo">No, solo el Recibí</button></div>') + '</div>';
      if (p.ref) {
        h += '<div><label class="l" for="monto">Abono adicional (se suma al Recibí: un solo pago del día)</label><div class="inp"><span>₡</span><input id="monto" inputmode="numeric" autocomplete="off" value="' + esc(p.monto) + '"></div></div>';
        h += viaSeg(p) + '<div id="rep"></div><button id="bg" class="prim" data-a="guardar">Guardar abono</button>';
      }
      return h + '</div>';
    }
    if (e.act.length > 1) h += '<div class="seg sm" style="margin-top:10px">' + e.act.map(function (x, i) { return '<button class="' + (x.cr.id === cr.id ? 'on' : '') + '" data-a="cr" data-id="' + x.cr.id + '">Crédito ' + (i + 1) + ' · ' + TIPO[x.cr.tipo] + '</button>'; }).join('') + '</div>';
    if (faltan(c).length && !st.dejar[c.id]) {
      var campo = faltan(c)[0];
      h += '<div class="aviso a-ac"><b>Falta ' + ETQ[campo] + '.</b> Complétalo ahora o después, no bloquea el cobro.<div style="display:flex;gap:8px;margin-top:8px"><input class="t" id="falta-in" placeholder="' + ETQ[campo] + '" data-campo="' + campo + '" style="flex:1"><button class="sec" data-a="faltaOk">Guardar</button><button class="sec" data-a="faltaLuego">Después</button></div></div>';
    }
    h += ficha(c, cr, es);
    if (es.cancelado) {
      return h + '<div class="aviso a-ok">✔ Crédito cancelado. Si vuelve a pedir, créalo como Nuevo en esta misma tarjeta.</div><button class="sec" data-a="nuevoCredCli" data-id="' + c.id + '">+ Crédito nuevo para ' + esc(c.nombre) + '</button></div>';
    }
    if (p.prev) h += '<div class="aviso a-ac">Ya hay un pago de hoy: <b>' + fmt(p.prev) + '</b>. Estás editando ese pago; guardar lo reemplaza.</div>';
    h += '<div><label class="l" for="monto">Monto recibido</label><div class="inp"><span>₡</span><input id="monto" inputmode="numeric" autocomplete="off" value="' + esc(p.monto) + '"></div></div>';
    h += viaSeg(p);
    var q = '';
    if (es.minimo > 0) q += '<button data-a="quick" data-m="' + es.minimo + '">Mínimo ' + fmt(es.minimo) + '</button>';
    if (cr.tipo === 'intcap' && es.capPact && es.hoyC > 0) q += '<button data-a="quick" data-m="' + (es.minimo + es.capPact) + '">Cuota + capital ' + fmt(es.minimo + es.capPact) + '</button>';
    if (es.cancelarMonto > 0) q += '<button data-a="quick" data-m="' + es.cancelarMonto + '">Cancelar ' + fmt(es.cancelarMonto) + '</button>';
    h += '<div class="qk">' + q + '</div><div id="rep"></div><div id="adelw"></div><div id="justw"></div>';
    h += '<button id="bg" class="prim" data-a="guardar">Guardar pago</button><div id="why" class="why"></div>';
    h += '<div class="more"><button data-a="res" data-r="No dio">No dio</button><button data-a="res" data-r="No estaba">No estaba</button><button data-a="res" data-r="Prometió pago">Prometió pago</button>' +
      (cr.tipo !== 'fija' ? '<button data-a="reag" data-id="' + cr.id + '">Reagendar…</button>' : '') + '<button data-a="cancelCred" data-id="' + cr.id + '">Cancelar crédito…</button></div></div>';
    return h;
  }
  function viaSeg(p) { return '<div class="seg"><button class="' + (p.via === 'e' ? 'on' : '') + '" data-a="via" data-v="e">Efectivo</button><button class="' + (p.via === 's' ? 'on' : '') + '" data-a="via" data-v="s">SINPE</button></div>'; }

  function repHtml(pr, cr, m) {
    var r = function (l, v, cls) { return v > 0 ? '<div class="' + (cls || '') + '"><span>' + l + '</span><b>' + fmt(v) + '</b></div>' : ''; };
    var h = '';
    if (cr.tipo === 'fija') {
      h += '<div class="rp">' + '<div class="t"><span>Saldo después del pago</span><b>' + fmt(pr.saldo) + '</b></div></div>';
    } else if (pr.rep) {
      var x = pr.rep;
      h += '<div class="rp">' + r('Interés de la cuota', x.interes) + r('Cuotas atrasadas', x.atras) + r('Deuda por faltante', x.deuda) + r('Adelanto', x.adelanto) + r('Capital', x.capital) +
        '<div class="t"><span>Capital después</span><b>' + fmt(pr.capital) + '</b></div></div>';
    }
    if (pr.falt > 0) h += '<div class="aviso a-mal">⚠ Faltan <b>' + fmt(pr.falt) + '</b> del interés de hoy. Queda como deuda y pide justificación.</div>';
    if (pr.exceso > 0) h += '<div class="aviso a-av">⚠ El monto supera la deuda total en <b>' + fmt(pr.exceso) + '</b>. Solo es un aviso: revisa que no sobre un cero.</div>';
    if (pr.cancelo) h += '<div class="aviso a-ok">✔ Con este pago el crédito queda <b>cancelado</b>.</div>';
    return h;
  }
  function actualizar() {
    var rp = $('#rep'); if (!rp || !st.pago) return;
    var c = cliente(st.pago.cli), p = st.pago, m = num(p.monto), bg = $('#bg'), why = $('#why');
    if (c.refHoy) {
      rp.innerHTML = m > 0 ? '<div class="rp"><div><span>Recibí ya registrado</span><b>' + fmt(c.refHoy.recibi) + '</b></div><div><span>Abono adicional</span><b>' + fmt(m) + '</b></div><div class="t"><span>Pago del día de este cliente</span><b>' + fmt(c.refHoy.recibi + m) + '</b></div></div>' : '';
      bg.disabled = m <= 0; return;
    }
    var cr = credito(c, p.cr), sin = D.previsualizar(cr, m, false), con = D.previsualizar(cr, m, true);
    var cambia = cr.tipo !== 'fija' && m > 0 && JSON.stringify(sin.rep) !== JSON.stringify(con.rep);
    if (!cambia) p.adel = false;
    p.cambia = cambia;
    var pr = p.adel ? con : sin;
    rp.innerHTML = m > 0 ? repHtml(pr, cr, m) : '';
    var aw = $('#adelw');
    aw.innerHTML = cambia ? '<label class="tg"><input type="checkbox" id="adel"' + (p.adel ? ' checked' : '') + '><span>Adelantar próximas cuotas<small>Cambia el reparto: capital ' + fmt(sin.rep.capital) + ' → ' + fmt(con.rep.capital) + '</small></span></label>' : '';
    var jw = $('#justw');
    if (pr.falt > 0) {
      if (!$('#just')) jw.innerHTML = '<label class="l" for="just">Justificación obligatoria</label><textarea class="t" id="just" rows="2" placeholder="¿Por qué no alcanzó el interés?">' + esc(p.just) + '</textarea>';
    } else jw.innerHTML = '';
    var falta = pr.falt > 0 && !p.just.trim();
    bg.disabled = m <= 0 || falta;
    why.textContent = m <= 0 ? 'Escribe el monto' : falta ? 'Escribe la justificación para guardar' : '';
  }
  function guardarPago() {
    var p = st.pago; if (!p) return; var c = cliente(p.cli), m = num(p.monto); if (m <= 0) return;
    if (c.refHoy) {
      var old = credito(c, c.refHoy.anterior);
      var ok = cambio('Abono ' + fmt(m) + ' sumado al Recibí de ' + c.nombre, function () {
        var pg = old.pagos.filter(function (x) { return x.fecha === HOY; })[0];
        pg.monto += m; if (p.via === 's') pg.s = (pg.s || 0) + m; else pg.e = (pg.e || 0) + m;
      });
      if (ok) { st.sel = null; st.pago = null; } render(); return;
    }
    var cr = credito(c, p.cr), pr = D.previsualizar(cr, m, p.adel);
    if (pr.falt > 0 && !p.just.trim()) return;
    var ok2 = cambio('Pago ' + fmt(m) + ' de ' + c.nombre + ' guardado', function () {
      cr.pagos = (cr.pagos || []).filter(function (x) { return x.fecha !== HOY; });
      var o = { fecha: HOY, monto: m }; if (p.via === 's') o.s = m; else o.e = m;
      if (p.adel && p.cambia) o.adelanto = true;
      if (pr.falt > 0) o.just = p.just.trim();
      if (pr.cancelo) o.cancelo = true;
      cr.pagos.push(o); delete c.resHoy;
    });
    if (ok2) { st.sel = null; st.pago = null; } render();
  }

  /* ---------- CLIENTES ---------- */
  function vistaClientes() {
    if (st.fich) { var c = cliente(st.fich); if (c) return '<button class="back" data-a="atras">‹ Clientes</button>' + fichaCliente(c); }
    return '<input class="t" id="busq" placeholder="Buscar cliente" autocomplete="off"><div id="lcli">' + listaClientes('') + '</div><button class="prim" data-a="nuevoCred">+ Crédito / cliente nuevo</button>';
  }
  function listaClientes(q) {
    q = (q || '').toLowerCase();
    var L = clientes().filter(function (c) { return c.nombre.toLowerCase().indexOf(q) >= 0; });
    if (!L.length) return '<div class="vacio"><b>' + (clientes().length ? 'Sin resultados' : 'Aún no hay clientes') + '</b></div>';
    return '<div class="col">' + L.map(function (c) { var e = estCli(c); return '<div class="fila"><button class="fh" data-a="ficha" data-id="' + c.id + '"><div class="fn"><b>' + esc(c.nombre) + '</b><small>' + esc(sub(c, e)) + '</small></div>' + pill(c, e) + '</button></div>'; }).join('') + '</div>';
  }
  function fichaCliente(c) {
    var n = activos(c).length;
    var h = '<div class="card"><h3>' + esc(c.nombre) + ' <span class="mut" style="font-weight:400">· ' + esc(c.zona) + '</span></h3>' +
      '<div>' + (c.tel ? '<a href="tel:' + esc(c.tel) + '">📞 ' + esc(c.tel) + '</a>' : '<span class="mal">Sin teléfono</span>') + '</div>' +
      '<div class="mut">' + (esc(c.dir) || '<span class="mal">Sin dirección</span>') + '</div>';
    var f = faltan(c);
    if (f.length && !st.dejar[c.id]) h += '<div class="aviso a-ac" style="margin-top:10px"><b>Falta ' + ETQ[f[0]] + '</b> (' + f.length + ' dato' + (f.length > 1 ? 's' : '') + ' por completar)<div style="display:flex;gap:8px;margin-top:8px"><input class="t" id="falta-in" placeholder="' + ETQ[f[0]] + '" data-campo="' + f[0] + '" style="flex:1"><button class="sec" data-a="faltaOk">Guardar</button><button class="sec" data-a="faltaLuego">Después</button></div></div>';
    h += '</div>';
    c.creditos.forEach(function (cr, i) {
      var es = D.estado(cr), hs = D.repartos(cr).slice(-3).reverse();
      h += '<div class="card"><h4 style="margin:0 0 4px;display:flex;justify-content:space-between"><span>Crédito ' + (i + 1) + ' · ' + TIPO[cr.tipo] + '</span>' + (es.cancelado ? '<span class="pill p-n">' + (cr.cerrado === 'refinanciado' ? 'Refinanciado' : 'Cancelado') + '</span>' : es.minimo > 0 ? '<span class="pill p-mal">debe ' + fmt(es.minimo) + '</span>' : '<span class="pill p-ok">Al día</span>') + '</h4>';
      if (!es.cancelado) {
        h += '<div class="mut" style="font-size:14px">' + (cr.tipo === 'fija' ? 'Saldo ' + fmt(es.saldo) + ' · cuota ' + fmt(cr.cuota) : 'Capital ' + fmt(es.capital) + ' · ' + cr.pct + '% ' + (cr.tipo === 'intcap' ? 'mensual' : 'semanal') + ' · interés ' + fmt(es.interesCuota) + (cr.tipo === 'intcap' && es.capPact ? ' · cap. pactado ' + fmt(es.capPact) : '') + ' · ' + cr.frecuencia) + '</div>';
      } else h += '<div class="mut" style="font-size:14px">Sin saldo. ' + (cr.cerrado === 'refinanciado' ? 'Se refinanció hoy.' : '') + '</div>';
      if (hs.length) h += '<div class="hist">' + hs.map(function (x) { return '<div>' + corto(x.fecha) + ' · ' + fmt(x.monto) + (x.rep ? ' [int ' + fmt(x.rep.interes + x.rep.atras + x.rep.deuda) + ' · cap ' + fmt(x.rep.capital) + (x.rep.adelanto ? ' · adel ' + fmt(x.rep.adelanto) : '') + ']' : '') + (x.falt ? ' <span class="mal">⚠ faltante ' + fmt(x.falt) + (x.just ? ' — ' + esc(x.just) : ' sin justificar') + '</span>' : '') + '</div>'; }).join('') + '</div>';
      if (!es.cancelado) {
        var ult = (cr.recalculos || []).slice(-1)[0], ultC = (cr.cambiosCap || []).slice(-1)[0];
        h += '<div class="more" style="margin-top:10px">';
        if (cr.tipo === 'interes') h += '<button data-a="recalc" data-id="' + cr.id + '">Recalcular interés</button>';
        if (cr.tipo === 'intcap') h += '<button data-a="capact" data-id="' + cr.id + '">Capital pactado…</button>';
        h += '<button data-a="refi" data-id="' + cr.id + '">Refinanciar…</button><button data-a="cancelCred" data-id="' + cr.id + '">Cancelar…</button>';
        if (ult && ult.fecha === HOY) h += '<button data-a="undoRec" data-id="' + cr.id + '">↩ Quitar recálculo de hoy</button>';
        if (ultC && ultC.fecha === HOY) h += '<button data-a="undoCap" data-id="' + cr.id + '">↩ Quitar cambio de hoy</button>';
        h += '</div>';
      }
      h += '</div>';
    });
    h += n >= 3 ? '<button class="sec" disabled>Máximo 3 créditos activos</button>' : '<button class="sec" data-a="nuevoCredCli" data-id="' + c.id + '">+ Crédito para ' + esc(c.nombre) + ' (' + n + '/3)</button>';
    return h;
  }

  /* ---------- DÍA ---------- */
  function chequeo() {
    var sinRes = [], sinJust = [];
    clientes().forEach(function (c) {
      var e = estCli(c);
      if (e.debe > 0 && e.pago === 0 && !c.resHoy && !e.reag && !e.ref) sinRes.push(c);
      c.creditos.forEach(function (cr) { D.repartos(cr).forEach(function (x) { if (x.fecha === HOY && x.falt > 0 && !x.just) sinJust.push(c); }); });
    });
    return { sinRes: sinRes, sinJust: sinJust };
  }
  function reporte() {
    var t = totales(), L = ['LIQUIDACIÓN 02/12/2026', 'Base: ' + fmt(D.db.base || 0), '', 'PAGOS'], notas = [];
    clientes().forEach(function (c) {
      c.creditos.forEach(function (cr) {
        D.repartos(cr).forEach(function (x) {
          if (x.fecha !== HOY) return;
          var pg = cr.pagos.filter(function (q) { return q.fecha === HOY; })[0], via = pg && pg.s ? 'SINPE' : 'efe';
          var l = '- ' + c.nombre + ' ' + fmt(x.monto) + ' ' + via;
          if (x.rep) { l += ' [int ' + fmt(x.rep.interes + x.rep.atras + x.rep.deuda) + ' · cap ' + fmt(x.rep.capital) + (x.rep.adelanto ? ' · adelanto ' + fmt(x.rep.adelanto) : '') + ']'; }
          var es = D.estado(cr); if (pg && (pg.cancelo || pg.c) || (es.cancelado && !cr.cerrado && x.rep && x.rep.capital > 0)) l += ' CANCELÓ';
          if (x.falt) { l += ' ⚠'; notas.push(c.nombre + ': faltante de interés ' + fmt(x.falt) + (x.just ? ' — ' + x.just : ' — SIN JUSTIFICAR')); }
          L.push(l);
        });
      });
    });
    L.push('', 'GASTOS'); D.db.gastos.forEach(function (g) { L.push('- ' + g.concepto + ' ' + fmt(g.monto)); });
    if (D.db.extras.length) { L.push('', 'EXTRAS'); D.db.extras.forEach(function (g) { L.push('- ' + g.concepto + ' ' + fmt(g.monto)); }); }
    if (notas.length) { L.push('', 'NOTAS'); notas.forEach(function (n) { L.push('- ' + n); }); }
    L.push('', 'Efectivo ' + fmt(t.e) + ' · SINPE ' + fmt(t.s), 'CAJA FINAL ' + fmt(t.caja));
    return L.join('\n');
  }
  function vistaDia() {
    var t = totales(), ck = chequeo(), cont = num(st.contado), dif = st.contado === '' ? null : cont - t.caja;
    var h = '<div class="card"><h3>Caja del día</h3><div class="rp"><div><span>Base</span><b>' + fmt(D.db.base || 0) + '</b></div><div><span>+ Efectivo cobrado</span><b>' + fmt(t.e) + '</b></div><div><span>+ Extras</span><b>' + fmt(t.x) + '</b></div><div><span>− Gastos</span><b>' + fmt(t.g) + '</b></div><div class="t"><span>Caja final (efectivo)</span><b>' + fmt(t.caja) + '</b></div><div><span>SINPE cobrado</span><b>' + fmt(t.s) + '</b></div></div>' +
      '<div class="g2" style="margin-top:10px"><button class="sec" data-a="gasto">+ Gasto</button><button class="sec" data-a="extra">+ Ingreso extra</button></div></div>';
    h += '<div class="card"><h3>Antes de cerrar (solo avisos)</h3>';
    h += ck.sinRes.length ? '<button class="chk" data-a="irSinRes"><span class="pill p-av">⚠ ' + ck.sinRes.length + '</span> sin pago ni resultado: ' + esc(ck.sinRes.map(function (c) { return c.nombre; }).join(', ')) + '</button>' : '<div class="chk ok">✔ Todos tienen pago o resultado</div>';
    h += ck.sinJust.length ? '<div class="chk mal">⚠ ' + ck.sinJust.length + ' pago(s) con faltante sin justificar: ' + esc(ck.sinJust.map(function (c) { return c.nombre; }).join(', ')) + '</div>' : '<div class="chk ok">✔ Sin faltantes sin justificar</div>';
    h += '<label class="l" for="contado" style="margin-top:6px">Efectivo contado en mano (opcional)</label><div class="inp"><span>₡</span><input id="contado" inputmode="numeric" value="' + esc(st.contado) + '"></div><div id="dif">' + difHtml(dif) + '</div></div>';
    h += '<div class="card"><h3>Reporte para WhatsApp</h3><pre class="rtxt">' + esc(reporte()) + '</pre><button class="prim" style="margin-top:10px" data-a="copiar">Copiar reporte</button></div>';
    return h;
  }
  function difHtml(d) { if (d === null) return ''; return d === 0 ? '<div class="aviso a-ok" style="margin-top:6px">✔ La caja cuadra</div>' : '<div class="aviso a-av" style="margin-top:6px">⚠ Diferencia de <b>' + fmt(d) + '</b> contra la caja calculada. Puedes copiar el reporte igual.</div>'; }
  function colDia() { return '<div class="col">' + vistaDia() + '</div>'; }

  /* ---------- centro (PC) ---------- */
  function colCentro() {
    var c = st.sel && cliente(st.sel);
    if (!c) return '<div class="col"><div class="vacio"><b>Elige un cliente</b>o escribe arriba «marta 6000» y pulsa <kbd>Enter</kbd> dos veces.<br><br><kbd>Alt+L</kbd> registro · <kbd>Alt+G</kbd> gasto · <kbd>Alt+X</kbd> extra<br><kbd>Alt+3/4</kbd> nuevo · <kbd>Alt+5/6</kbd> refinanciado · <kbd>Ctrl+Z</kbd> deshacer</div></div>';
    return '<div class="col"><div class="card"><h3>Cobrar a ' + esc(c.nombre) + '</h3>' + formPago(c) + '</div>' + fichaCliente(c) + '</div>';
  }

  /* ---------- render ---------- */
  function render() {
    cab();
    var m = $('#main');
    if (st.carga) { m.innerHTML = '<div class="col"><div class="sk"></div><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>'; return; }
    if (PC()) m.innerHTML = colLista() + colCentro() + colDia();
    else m.innerHTML = '<div class="col">' + (st.tab === 'hoy' ? resumen() + filtros() + listaFiltrada() + '<button class="sec" data-a="nuevoCred">+ Crédito / cliente nuevo</button>' : st.tab === 'cli' ? vistaClientes() : vistaDia()) + '</div>';
    actualizar();
    if (st.foco) { var f = $(st.foco); if (f) { f.focus(); var v = f.value; f.value = ''; f.value = v; } st.foco = null; }
  }

  /* ---------- hojas ---------- */
  function hoja(html) { $('#sheet').innerHTML = html; $('#ov').classList.remove('hide'); }
  function cerrar() { $('#ov').classList.add('hide'); st.fc = null; }
  var X = '<button class="x" data-a="cerrar" aria-label="Cerrar">✕</button>';

  function hojaReag(crId) {
    var c = cliente(st.sel), cr = credito(c, crId), es = D.estado(cr), sug = D.sinDomingo(D.suma(HOY, 3));
    hoja('<h2>Reagendar cuota' + X + '</h2><div class="mut">' + esc(c.nombre) + ' · próxima cuota ' + (es.proxima ? corto(es.proxima.fecha) : '—') + '</div>' +
      '<div><label class="l">Nueva fecha (no domingo)</label><input class="t" type="date" id="rg-f" min="' + D.suma(HOY, 1) + '" value="' + sug + '"></div>' +
      '<div><label class="l">Motivo</label><select class="t" id="rg-m"><option>Compromiso de pago</option><option>Plazo de pago</option><option>Prórroga</option><option value="otro">Otro…</option></select></div>' +
      '<div id="rg-o" class="hide"><input class="t" id="rg-ot" placeholder="Escribe el motivo"></div>' +
      '<div id="rg-2" class="hide"><div class="aviso a-av">La fecha llega a la próxima cuota: escribe una segunda justificación.</div><textarea class="t" id="rg-j" rows="2" style="margin-top:8px"></textarea></div><div id="rg-e" class="err"></div>' +
      '<button class="prim" data-a="reagOk" data-id="' + crId + '">Reagendar</button>');
    var tg = function () {
      $('#rg-o').classList.toggle('hide', $('#rg-m').value !== 'otro');
      $('#rg-2').classList.toggle('hide', !(es.proxima && $('#rg-f').value >= es.proxima.fecha));
    };
    $('#rg-m').onchange = tg; $('#rg-f').onchange = tg; tg();
  }
  function reagOk(crId) {
    var c = cliente(st.sel), cr = credito(c, crId), es = D.estado(cr), f = $('#rg-f').value, err = '';
    if (!f || f <= HOY) err = 'Elige una fecha futura.'; else if (D.dsem(f) === 0) err = 'Domingo no se cobra: elige otro día.';
    else if ($('#rg-m').value === 'otro' && !$('#rg-ot').value.trim()) err = 'Escribe el motivo.';
    else if (es.proxima && f >= es.proxima.fecha && !$('#rg-j').value.trim()) err = 'Falta la segunda justificación.';
    if (err) { $('#rg-e').textContent = err; return; }
    var motivo = $('#rg-m').value === 'otro' ? $('#rg-ot').value.trim() : $('#rg-m').value;
    cambio('Cuota de ' + c.nombre + ' reagendada al ' + corto(f), function () { cr.reag = { hasta: f, motivo: motivo, cuota: es.cuotaVigente && es.cuotaVigente <= HOY ? es.cuotaVigente : HOY }; });
    cerrar(); st.sel = null; st.pago = null; render();
  }
  function hojaCancel(crId) {
    var c = cliente(st.sel || st.fich), cr = credito(c, crId), es = D.estado(cr);
    hoja('<h2>Cancelar crédito' + X + '</h2><div class="mut">' + esc(c.nombre) + ' · ' + TIPO[cr.tipo] + '</div><div class="rp">' +
      (cr.tipo === 'fija' ? '<div class="t"><span>Saldo a cancelar</span><b>' + fmt(es.cancelarMonto) + '</b></div>' :
        '<div><span>Capital</span><b>' + fmt(es.capital) + '</b></div><div><span>Deuda por faltante</span><b>' + fmt(es.deuda) + '</b></div><div><span>Cuotas vencidas</span><b>' + fmt(es.atrasMonto) + '</b></div><div class="t"><span>Total a cancelar hoy (incluye interés de la semana en curso)</span><b>' + fmt(es.cancelarMonto) + '</b></div>') + '</div>' +
      '<div class="aviso a-ac">Se registra un pago de hoy por ese monto y el crédito queda cancelado. Sin interés futuro. Puedes deshacerlo.</div>' +
      '<button class="prim" data-a="cancelOk" data-id="' + crId + '" data-cli="' + c.id + '">Registrar ' + fmt(es.cancelarMonto) + ' y cancelar</button>');
  }
  function cancelOk(crId, cliId) {
    var c = cliente(cliId), cr = credito(c, crId), es = D.estado(cr), prev = (cr.pagos || []).filter(function (p) { return p.fecha === HOY; })[0];
    cambio('Crédito de ' + c.nombre + ' cancelado', function () {
      var m = es.cancelarMonto + (prev ? prev.monto : 0);
      cr.pagos = (cr.pagos || []).filter(function (p) { return p.fecha !== HOY; }); cr.pagos.push({ fecha: HOY, monto: m, e: m, cancelo: true });
    });
    cerrar(); st.sel = null; st.pago = null; render();
  }
  function hojaRecalc(crId) {
    var c = cliente(st.fich || st.sel), cr = credito(c, crId), es = D.estado(cr), nuevo = Math.round(es.capital * cr.pct / 100);
    hoja('<h2>Recalcular interés' + X + '</h2><div class="mut">' + esc(c.nombre) + '</div><div class="rp"><div><span>Capital actual</span><b>' + fmt(es.capital) + '</b></div><div><span>Interés por cuota hoy</span><b>' + fmt(es.interesCuota) + '</b></div><div class="t"><span>Interés nuevo (' + cr.pct + '%)</span><b>' + fmt(nuevo) + '</b></div></div>' +
      '<div class="aviso a-ac">No mueve dinero. Rige desde la siguiente cuota sin abono. Puedes quitarlo hoy.</div><button class="prim" data-a="recalcOk" data-id="' + crId + '" data-cli="' + c.id + '">Recalcular</button>');
  }
  function hojaCap(crId) {
    var c = cliente(st.fich || st.sel), cr = credito(c, crId), es = D.estado(cr);
    hoja('<h2>Capital pactado' + X + '</h2><div class="mut">' + esc(c.nombre) + ' · hoy ' + fmt(es.capPact) + ' por cuota (informativo)</div><div><label class="l">Nuevo capital pactado por cuota</label><div class="inp"><span>₡</span><input id="cap-v" inputmode="numeric" value="' + es.capPact + '"></div></div><button class="prim" data-a="capOk" data-id="' + crId + '" data-cli="' + c.id + '">Guardar</button>');
  }
  function hojaGE(tipo) {
    hoja('<h2>' + (tipo === 'gasto' ? 'Nuevo gasto' : 'Ingreso extra') + X + '</h2><div><label class="l">Concepto</label><input class="t" id="ge-c" placeholder="' + (tipo === 'gasto' ? 'Gasolina, almuerzo…' : 'Concepto') + '"></div><div><label class="l">Monto</label><div class="inp"><span>₡</span><input id="ge-m" inputmode="numeric"></div></div><div id="ge-e" class="err"></div><button class="prim" data-a="geOk" data-t="' + tipo + '">Guardar</button>');
    setTimeout(function () { var f = $('#ge-c'); if (f) f.focus(); }, 50);
  }
  function hojaDemo() {
    var t = function (k, l, v) { return '<label class="tg"><input type="checkbox" data-demo="' + k + '"' + (v ? ' checked' : '') + '><span>' + l + '</span></label>'; };
    hoja('<h2>Estados de demostración' + X + '</h2>' + t('off', 'Sin conexión', st.off) + t('err', 'Error al guardar', st.err) + t('vacio', 'Primer uso: sin clientes', st.vacio) +
      '<button class="sec" data-a="cargar">Ver estado «cargando»</button><button class="sec" data-a="resetDatos">Restablecer datos inventados</button>' +
      '<div class="mut" style="font-size:13px">Casos a probar: <b>Marta</b> pagar 6000 (faltante) · <b>Jorge</b> pagar 25000 (adelanto) · <b>Lucía</b> (3 créditos) · <b>Carlos</b> (refinanciado hoy, doble conteo) · <b>Pedro</b> (cancelado, en Todos) · <b>Ana</b> (faltan datos) · <b>Sofía</b> (reagendada) · <b>Diego</b> (faltante sin justificar).</div>');
  }

  /* ---------- formulario único de crédito ---------- */
  function hojaCredito(o) {
    o = o || {};
    var tipo = o.tipo || 'interes';
    st.fc = { cli: o.cli || '', tipo: tipo, modo: o.modo || 'nuevo', frecuencia: 'semanal', pct: tipo === 'intcap' ? '20' : '10', base: '', cuota: '', cap: '', primera: D.primeraDefecto(tipo, 'semanal'), recibi: '', nombre: '', tel: '', dir: '', zona: 'Centro', ent: '' };
    pintaCredito();
  }
  function pintaCredito() {
    var f = st.fc, c = f.cli && f.cli !== '__nuevo' ? cliente(f.cli) : null, nuevoCli = f.cli === '__nuevo' || (!f.cli && !clientes().length);
    var h = '<h2>Crédito nuevo' + X + '</h2>';
    h += '<div><label class="l">Cliente</label><select class="t" data-f="cli" data-full="1"><option value="">Elegir…</option><option value="__nuevo"' + (nuevoCli ? ' selected' : '') + '>+ Cliente nuevo</option>' +
      D.db.clientes.map(function (x) { var n = activos(x).length; return '<option value="' + x.id + '"' + (f.cli === x.id ? ' selected' : '') + (n >= 3 ? ' disabled' : '') + '>' + esc(x.nombre) + ' (' + n + '/3)' + (n >= 3 ? ' — máximo' : '') + '</option>'; }).join('') + '</select></div>';
    if (nuevoCli) h += '<div class="g2"><div><label class="l">Nombre completo *</label><input class="t" data-f="nombre" value="' + esc(f.nombre) + '"></div><div><label class="l">Teléfono *</label><input class="t" data-f="tel" inputmode="tel" value="' + esc(f.tel) + '"></div></div><div class="g2"><div><label class="l">Dirección *</label><input class="t" data-f="dir" value="' + esc(f.dir) + '"></div><div><label class="l">Zona *</label><select class="t" data-f="zona"><option' + (f.zona === 'Centro' ? ' selected' : '') + '>Centro</option><option' + (f.zona === 'Norte' ? ' selected' : '') + '>Norte</option></select></div></div>';
    var act = c ? activos(c) : [];
    if (c && act.length) h += '<div><label class="l">¿Es nuevo o refinancia uno actual?</label><select class="t" data-f="modo" data-full="1"><option value="nuevo"' + (f.modo === 'nuevo' ? ' selected' : '') + '>Nuevo adicional (se suma a sus créditos)</option>' + act.map(function (x) { return '<option value="' + x.id + '"' + (f.modo === x.id ? ' selected' : '') + '>Refinanciar: ' + TIPO[x.tipo] + ' · deuda ' + fmt(D.estado(x).cancelarMonto) + '</option>'; }).join('') + '</select></div>';
    h += '<div><label class="l">Tipo de crédito</label><div class="seg">' + ['interes', 'intcap', 'fija'].map(function (k) { return '<button class="' + (f.tipo === k ? 'on' : '') + '" data-a="ftipo" data-v="' + k + '">' + TIPO[k] + '</button>'; }).join('') + '</div></div>';
    h += '<div><label class="l">Monto prestado (base) *</label><div class="inp"><span>₡</span><input data-f="base" inputmode="numeric" value="' + esc(f.base) + '"></div></div>';
    if (f.tipo === 'fija') h += '<div class="g2"><div><label class="l">Cuota diaria *</label><div class="inp"><span>₡</span><input data-f="cuota" inputmode="numeric" value="' + esc(f.cuota) + '"></div></div><div><label class="l">Primera cuota</label><input class="t" type="date" data-f="primera" value="' + f.primera + '"></div></div>';
    else {
      h += '<div class="g2"><div><label class="l">% ' + (f.tipo === 'intcap' ? 'mensual' : 'semanal') + ' *</label><input class="t" data-f="pct" inputmode="decimal" value="' + esc(f.pct) + '"></div><div><label class="l">Frecuencia</label><select class="t" data-f="frecuencia" data-full="1"><option value="semanal"' + (f.frecuencia === 'semanal' ? ' selected' : '') + '>Semanal</option><option value="quincenal"' + (f.frecuencia === 'quincenal' ? ' selected' : '') + '>Quincenal</option></select></div></div>';
      h += '<div class="g2"><div><label class="l">Primera cuota</label><input class="t" type="date" data-f="primera" value="' + f.primera + '"></div>' + (f.tipo === 'intcap' ? '<div><label class="l">Capital pactado por cuota</label><div class="inp"><span>₡</span><input data-f="cap" inputmode="numeric" value="' + esc(f.cap) + '"></div></div>' : '') + '</div>';
    }
    if (f.modo !== 'nuevo') h += '<div><label class="l">Recibí (reduce la deuda del crédito anterior)</label><div class="inp"><span>₡</span><input data-f="recibi" inputmode="numeric" value="' + esc(f.recibi) + '"></div></div>';
    h += '<div id="fc-prev"></div><div id="fc-err" class="err"></div><button class="prim" data-a="credOk">Guardar crédito</button>';
    hoja(h); prevCredito();
  }
  function prevCredito() {
    var f = st.fc, p = $('#fc-prev'); if (!p) return;
    var base = num(f.base), h = '<div class="rp">';
    if (f.tipo === 'fija') h += '<div><span>Cuotas aprox.</span><b>' + (num(f.cuota) ? Math.ceil(base / num(f.cuota)) : '—') + '</b></div>';
    else h += '<div><span>Interés por cuota</span><b>' + fmt(D.interesDe({ tipo: f.tipo, base: base, pct: parseFloat(f.pct) || 0, frecuencia: f.frecuencia })) + '</b></div>';
    if (f.modo !== 'nuevo') {
      var c = cliente(f.cli), cr = credito(c, f.modo), deuda = Math.max(0, D.estado(cr).cancelarMonto - num(f.recibi));
      h += '<div><span>Deuda anterior (− Recibí)</span><b>' + fmt(deuda) + '</b></div><div class="t"><span>Entregado al cliente</span><b class="' + (base - deuda < 0 ? 'mal' : '') + '">' + fmt(base - deuda) + '</b></div>';
    } else h += '<div class="t"><span>Entregado al cliente</span><b>' + fmt(base) + '</b></div>';
    p.innerHTML = h + '</div>';
  }
  function credOk() {
    var f = st.fc, err = '', c = f.cli && f.cli !== '__nuevo' ? cliente(f.cli) : null, nuevoCli = !c;
    if (nuevoCli && !(f.nombre.trim() && f.tel.trim() && f.dir.trim())) err = 'Cliente nuevo: nombre, teléfono y dirección son obligatorios.';
    else if (nuevoCli && D.db.clientes.some(function (x) { return x.nombre.toLowerCase() === f.nombre.trim().toLowerCase(); })) err = 'Ya existe ese nombre: agrega un distintivo.';
    else if (c && activos(c).length >= 3 && f.modo === 'nuevo') err = 'Ese cliente ya tiene 3 créditos activos.';
    else if (!num(f.base)) err = 'Falta el monto prestado.';
    else if (f.tipo === 'fija' && !num(f.cuota)) err = 'Falta la cuota diaria.';
    else if (f.tipo !== 'fija' && !(parseFloat(f.pct) > 0)) err = 'Falta el porcentaje.';
    else if (D.dsem(f.primera) === 0) err = 'La primera cuota cae en domingo: elige otro día.';
    if (err) { $('#fc-err').textContent = err; return; }
    var nom = nuevoCli ? f.nombre.trim() : c.nombre;
    cambio('Crédito de ' + nom + ' guardado', function () {
      if (nuevoCli) { c = { id: 'k' + Date.now(), nombre: f.nombre.trim(), zona: f.zona, tel: f.tel.trim(), dir: f.dir.trim(), creditos: [] }; D.db.clientes.push(c); }
      var cr = f.tipo === 'fija' ? { id: 'c' + Date.now(), tipo: 'fija', saldoInicial: num(f.base), cuota: num(f.cuota), frecuencia: 'diario', desde: HOY, pagos: [] } :
        { id: 'c' + Date.now(), tipo: f.tipo, base: num(f.base), pct: parseFloat(f.pct), frecuencia: f.frecuencia, primera: f.primera, desde: HOY, pagos: [], recalculos: [], cambiosCap: [], capCuota: num(f.cap) };
      if (f.modo !== 'nuevo') {
        var old = credito(c, f.modo), rec = num(f.recibi), esO = D.estado(old);
        old.cerrado = 'refinanciado'; old.pagos = (old.pagos || []).filter(function (p) { return p.fecha !== HOY; });
        if (rec > 0) old.pagos.push({ fecha: HOY, monto: rec, e: rec, recibi: true });
        c.refHoy = { recibi: rec, anterior: old.id, entregado: num(f.base) - Math.max(0, esO.cancelarMonto - rec) };
      }
      c.creditos.push(cr);
    });
    cerrar(); st.fich = null; render();
  }

  /* ---------- eventos ---------- */
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a'), id = b.getAttribute('data-id');
    switch (a) {
      case 'tab': st.tab = b.getAttribute('data-t'); st.sel = null; st.fich = null; st.pago = null; render(); window.scrollTo(0, 0); break;
      case 'filtro': st.filtro = b.getAttribute('data-f'); st.sel = null; st.pago = null; render(); break;
      case 'sel': if (st.sel === id) { st.sel = null; st.pago = null; } else abrirPago(id); st.foco = '#monto'; render(); if (!PC()) { var o = document.querySelector('.fila.open'); if (o) o.scrollIntoView({ block: 'nearest' }); } break;
      case 'cr': cargarPago(cliente(st.pago.cli), id); st.foco = '#monto'; render(); break;
      case 'via': st.pago.via = b.getAttribute('data-v'); render(); break;
      case 'quick': st.pago.monto = b.getAttribute('data-m'); st.foco = '#monto'; render(); break;
      case 'guardar': guardarPago(); break;
      case 'undo': deshacer(); break;
      case 'refSi': st.pago.ref = true; st.foco = '#monto'; render(); break;
      case 'refNo': st.sel = null; st.pago = null; toast('Nada que guardar: el Recibí ya cuenta como pago de hoy'); render(); break;
      case 'res': var cc = cliente(st.sel); cambio(cc.nombre + ': ' + b.getAttribute('data-r'), function () { cc.resHoy = b.getAttribute('data-r'); }); st.sel = null; st.pago = null; render(); break;
      case 'reag': hojaReag(id); break;
      case 'reagOk': reagOk(id); break;
      case 'cancelCred': hojaCancel(id); break;
      case 'cancelOk': cancelOk(id, b.getAttribute('data-cli')); break;
      case 'cerrar': cerrar(); break;
      case 'ficha': st.fich = id; st.sel = id; if (PC()) abrirPago(id); render(); window.scrollTo(0, 0); break;
      case 'atras': st.fich = null; render(); break;
      case 'nuevoCred': hojaCredito({}); break;
      case 'nuevoCredCli': hojaCredito({ cli: id || b.getAttribute('data-id') }); break;
      case 'ftipo': st.fc.tipo = b.getAttribute('data-v'); st.fc.pct = st.fc.tipo === 'intcap' ? '20' : '10'; st.fc.primera = D.primeraDefecto(st.fc.tipo, st.fc.frecuencia); pintaCredito(); break;
      case 'credOk': credOk(); break;
      case 'refi': var cl = cliente(st.fich || st.sel); hojaCredito({ cli: cl.id, modo: id }); break;
      case 'recalc': hojaRecalc(id); break;
      case 'recalcOk': var c1 = cliente(b.getAttribute('data-cli')), cr1 = credito(c1, id); cambio('Interés de ' + c1.nombre + ' recalculado', function () { cr1.recalculos.push({ fecha: HOY }); }); cerrar(); render(); break;
      case 'capact': hojaCap(id); break;
      case 'capOk': var c2 = cliente(b.getAttribute('data-cli')), cr2 = credito(c2, id), v = num($('#cap-v').value); cambio('Capital pactado de ' + c2.nombre + ': ' + fmt(v), function () { cr2.cambiosCap.push({ fecha: HOY, valor: v }); }); cerrar(); render(); break;
      case 'undoRec': var c3 = cliente(st.fich || st.sel), cr3 = credito(c3, id); cambio('Recálculo de hoy quitado', function () { cr3.recalculos.pop(); }); render(); break;
      case 'undoCap': var c4 = cliente(st.fich || st.sel), cr4 = credito(c4, id); cambio('Cambio de capital quitado', function () { cr4.cambiosCap.pop(); }); render(); break;
      case 'faltaOk': var inp = $('#falta-in'), cf = cliente(st.fich || st.sel); if (inp && inp.value.trim()) { cambio('Dato de ' + cf.nombre + ' completado', function () { cf[inp.getAttribute('data-campo')] = inp.value.trim(); }); st.foco = '#monto'; render(); } break;
      case 'faltaLuego': st.dejar[st.fich || st.sel] = 1; render(); break;
      case 'gasto': case 'extra': hojaGE(a); break;
      case 'geOk': var cn = $('#ge-c').value.trim(), mo = num($('#ge-m').value); if (!cn || !mo) { $('#ge-e').textContent = 'Concepto y monto.'; break; } cambio((b.getAttribute('data-t') === 'gasto' ? 'Gasto ' : 'Extra ') + fmt(mo) + ' guardado', function () { D.db[b.getAttribute('data-t') === 'gasto' ? 'gastos' : 'extras'].push({ concepto: cn, monto: mo }); }); cerrar(); render(); break;
      case 'irSinRes': st.tab = 'hoy'; st.filtro = 'debe'; render(); break;
      case 'copiar': copiar(); break;
      case 'demo': hojaDemo(); break;
      case 'cargar': cerrar(); st.carga = true; render(); setTimeout(function () { st.carga = false; render(); }, 1200); break;
      case 'resetDatos': D.reset(); st.undo = []; st.sel = null; st.fich = null; st.pago = null; st.pend = 0; st.dejar = {}; cerrar(); render(); toast('Datos inventados restablecidos'); break;
      case 'reintentar': st.err = false; render(); toast('Listo, ya se puede guardar'); break;
    }
  });
  function copiar() {
    var t = reporte();
    var ok = function () { toast('Reporte copiado: pégalo en WhatsApp'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fb); else fb();
    function fb() { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('No se pudo copiar; selecciona el texto'); } ta.remove(); }
  }
  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.id === 'monto') { st.pago.monto = t.value.replace(/[^\d]/g, ''); if (t.value !== st.pago.monto) t.value = st.pago.monto; actualizar(); }
    else if (t.id === 'just') { st.pago.just = t.value; actualizar(); }
    else if (t.id === 'busq') $('#lcli').innerHTML = listaClientes(t.value);
    else if (t.id === 'contado') { st.contado = t.value.replace(/\D/g, ''); $('#dif').innerHTML = difHtml(st.contado === '' ? null : num(st.contado) - totales().caja); }
    else if (t.id === 'cmd') sugerir(t.value);
    else if (t.getAttribute && t.getAttribute('data-f')) { st.fc[t.getAttribute('data-f')] = t.value; if (!t.getAttribute('data-full')) prevCredito(); }
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.id === 'adel') { st.pago.adel = t.checked; actualizar(); }
    else if (t.getAttribute && t.getAttribute('data-demo')) {
      var k = t.getAttribute('data-demo'); st[k] = t.checked; if (k === 'off' && !t.checked) st.pend = 0; render();
      toast(k === 'err' && t.checked ? 'Ahora guardar fallará' : 'Estado actualizado');
    } else if (t.getAttribute && t.getAttribute('data-full')) {
      var k2 = t.getAttribute('data-f'); st.fc[k2] = t.value;
      if (k2 === 'frecuencia') st.fc.primera = D.primeraDefecto(st.fc.tipo, t.value);
      if (k2 === 'cli') st.fc.modo = 'nuevo';
      pintaCredito();
    }
  });

  /* ---------- PC: barra "Cliente monto" y atajos ---------- */
  function parseCmd(v) {
    var m = v.trim().match(/^(.*?)\s+([\d.]+)$/); return { q: (m ? m[1] : v).trim().toLowerCase(), monto: m ? m[2].replace(/\./g, '') : '' };
  }
  function sugerir(v) {
    var s = $('#sug'), p = parseCmd(v);
    if (!p.q) { s.style.display = 'none'; return; }
    var L = clientes().filter(function (c) { return c.nombre.toLowerCase().indexOf(p.q) >= 0; }).slice(0, 6);
    s.innerHTML = L.map(function (c) { return '<button data-pick="' + c.id + '">' + esc(c.nombre) + ' <span class="mut">· ' + esc(c.zona) + '</span></button>'; }).join('');
    s.style.display = L.length ? 'block' : 'none';
  }
  function elegir(id, monto) {
    $('#sug').style.display = 'none'; $('#cmd').value = '';
    abrirPago(id); if (monto) st.pago.monto = monto; st.foco = '#monto'; render();
  }
  document.addEventListener('mousedown', function (ev) { var b = ev.target.closest('[data-pick]'); if (b) { ev.preventDefault(); elegir(b.getAttribute('data-pick'), parseCmd($('#cmd').value).monto); } });
  document.addEventListener('keydown', function (ev) {
    var tag = document.activeElement && document.activeElement.tagName;
    if (ev.target.id === 'cmd' && ev.key === 'Enter') {
      var p = parseCmd(ev.target.value), L = clientes().filter(function (c) { return c.nombre.toLowerCase().indexOf(p.q) >= 0; });
      if (L.length === 1) elegir(L[0].id, p.monto); else if (L.length > 1) toast('Hay ' + L.length + ' coincidencias: elige una de la lista'); else toast('No hay un cliente que coincida');
      ev.preventDefault(); return;
    }
    if (ev.target.id === 'monto' && ev.key === 'Enter') { ev.preventDefault(); if (!$('#bg').disabled) guardarPago(); return; }
    if (ev.key === 'Escape') { cerrar(); $('#sug').style.display = 'none'; return; }
    if (ev.altKey) {
      var k = ev.key.toLowerCase();
      if (k === 'l') { var c = $('#cmd'); if (c && PC()) { c.focus(); ev.preventDefault(); } }
      else if (k === 'g') { hojaGE('gasto'); ev.preventDefault(); }
      else if (k === 'x') { hojaGE('extra'); ev.preventDefault(); }
      else if ('123456'.indexOf(k) >= 0 && k) {
        var tipo = { 1: 'interes', 2: 'interes', 3: 'interes', 4: 'intcap', 5: 'interes', 6: 'intcap' }[k], refi = k === '1' || k === '5' || k === '6';
        var cl = st.sel && cliente(st.sel), modo = 'nuevo';
        if (refi && cl) { var ac = activos(cl); if (ac.length) modo = ac[0].id; }
        hojaCredito({ cli: cl ? cl.id : '', tipo: tipo, modo: modo }); ev.preventDefault();
      }
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && tag !== 'INPUT' && tag !== 'TEXTAREA') { deshacer(); ev.preventDefault(); }
  });
  window.matchMedia('(min-width:1000px)').addEventListener('change', function () { st.sel = null; st.pago = null; render(); });

  render();
  setTimeout(function () { st.carga = false; render(); }, 700);
})();
