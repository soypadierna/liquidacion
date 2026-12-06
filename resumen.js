// Fase 9b-2a: resumen «Cobrado / Por cobrar», filtros de la lista del día y estados vacíos.
// Se carga DESPUÉS de faltan.js. No guarda nada ni toca el modelo de datos. Si falla, la lista queda como estaba.
// Por cobrar = cuota de hoy + atrasadas, DESPUÉS de los pagos de hoy, de los clientes de la lista. Sin la deuda por faltante.
(function (root) {
    const enNode = typeof module !== 'undefined';
    const r2 = x => Math.round(x * 100) / 100;
    const fmt = x => String(r2(x));
    const FILTROS = [['debe', 'Debe hoy'], ['pago', 'Ya pagaron'], ['todos', 'Todos']];

    // ---------- lógica pura (se prueba en Node) ----------
    // pago: ¿el cliente tiene un pago hoy?  v: lo que falta por cobrar (null = aún calculando)
    function tokens(pago, v) { return (pago ? 'pago ' : '') + (v == null ? 'calc' : v > 0 ? 'debe' : 'otro') }
    function visibleFila(tk, filtro) {
        const t = String(tk).split(' ');
        if (filtro === 'todos') return true;
        if (filtro === 'pago') return t.includes('pago');
        return t.includes('debe') || t.includes('calc'); // mientras se calcula, no se esconde a nadie
    }
    // items = [{enc, tk}] en el orden de la lista. Un encabezado de zona se ve si alguna fila suya se ve.
    function ocultarEncabezados(items, filtro) {
        const vis = items.map(it => it.enc ? false : visibleFila(it.tk, filtro));
        for (let i = 0; i < items.length; i++) {
            if (!items[i].enc) continue;
            for (let j = i + 1; j < items.length && !items[j].enc; j++) if (vis[j]) { vis[i] = true; break }
        }
        return vis;
    }
    function contar(items) {
        const c = { debe: 0, pago: 0, todos: 0, calc: 0 };
        items.forEach(it => {
            if (it.enc) return;
            const t = it.tk.split(' '); c.todos++;
            if (t.includes('debe')) c.debe++; if (t.includes('pago')) c.pago++; if (t.includes('calc')) c.calc++;
        });
        return c;
    }
    function htmlKpis(cobrado, efe, sinpe, por, nCli, pendiente, etiqueta) {
        return '<div class="rs-kpis"><div class="rs-kpi"><small>Cobrado hoy</small><b>' + fmt(cobrado) + '</b><small>efectivo ' + fmt(efe) + ' · SINPE ' + fmt(sinpe) + '</small></div>' +
            '<div class="rs-kpi"><small>' + etiqueta + '</small><b>' + fmt(por) + (pendiente ? ' …' : '') + '</b><small>' + nCli + ' cliente(s) · cuotas de hoy y atrasadas, sin faltantes</small></div></div>';
    }
    function htmlChips(filtro, c) {
        return '<div class="rs-chips">' + FILTROS.map(f => '<button type="button" class="' + (filtro === f[0] ? 'on' : '') + '" data-rsf="' + f[0] + '">' + f[1] + ' · ' +
            (f[0] === 'debe' ? c.debe : f[0] === 'pago' ? c.pago : c.todos) + (f[0] === 'debe' && c.calc ? '…' : '') + '</button>').join('') + '</div>';
    }
    const mensajeVacio = filtro => filtro === 'debe'
        ? '<b>Nadie debe en este momento 🎉</b>Cambia el filtro para ver a todos.'
        : '<b>Todavía no hay pagos hoy</b>Cambia el filtro para ver a todos.';

    if (enNode) { module.exports = { tokens, visibleFila, ocultarEncabezados, contar, htmlKpis, htmlChips, mensajeVacio }; return }
    const lis = document.getElementById('lis'), cont = document.getElementById('lfilas');
    if (!lis || !cont || !root.Ficha || typeof root.Ficha.porCobrar !== 'function' || typeof T !== 'function') return console.warn('resumen.js: falta lista.js o ficha.js');

    // ---------- pantalla ----------
    // La lista se reconstruye con innerHTML en cada pintar(): un MutationObserver vuelve a etiquetar las filas.
    // El «por cobrar» se calcula por tandas de ~12 ms (nunca bloquea la pantalla); mientras tanto no se esconde a nadie.
    const F = root.Ficha;
    const sec = document.createElement('section'); sec.id = 'rs-res'; lis.prepend(sec);
    const vacio = document.createElement('div'); vacio.id = 'rs-vacio'; vacio.className = 'rs-vacio hide'; cont.after(vacio);
    let filtro = 'todos', corrida = 0, timer = null, fechaCache = '';
    const cache = new Map();

    const filasDom = () => [...cont.querySelectorAll('[data-l=reg],[data-zona]')].map(e => ({ id: e.dataset.id || e.dataset.zona, row: e.closest('.row') })).filter(x => x.id && x.row);
    function pagosDeHoy() {
        const s = new Set(), d = S.days[date];
        if (d) { (d.e || []).forEach(x => { if (x.k === 'p') s.add(x.id) }); (d.ref || []).forEach(o => { if (o.rc && o.rc.m > 0 && o.cr) s.add(o.cr.cli) }) }
        return s;
    }
    function items() {
        return [...cont.children].filter(e => !e.hasAttribute('data-fl-panel')).map(e =>
            e.dataset && e.dataset.rs ? { el: e, enc: false, tk: e.dataset.rs } : e.querySelector('h3') ? { el: e, enc: true, tk: '' } : null).filter(Boolean);
    }
    function etiquetar() {
        const pg = pagosDeHoy();
        filasDom().forEach(x => { const r = cache.get(x.id); x.row.dataset.rs = tokens(pg.has(x.id), r ? r.v : null) });
        const it = items(), vis = ocultarEncabezados(it, filtro), c = contar(it);
        it.forEach((x, i) => x.el.classList.toggle('rs-oculto', !vis[i]));
        const hay = it.some(x => !x.enc), ve = it.some((x, i) => !x.enc && vis[i]);
        if (hay && !ve && c.calc === 0 && filtro !== 'todos') { vacio.innerHTML = mensajeVacio(filtro); vacio.classList.remove('hide') } else vacio.classList.add('hide');
        return c;
    }
    function pintar() {
        try {
            const c = etiquetar(), d = Object.assign({ base: '', km: '', e: [], ref: [], nue: [], gas: [], ext: [], notas: '' }, S.days[date] || {}), t = T(d);
            let suma = 0, n = 0, pend = 0;
            filasDom().forEach(x => { const r = cache.get(x.id); if (!r) pend++; else if (r.v > 0) { suma += r.v; n++ } });
            sec.innerHTML = htmlKpis(t.te + t.ts, t.te, t.ts, suma, n, pend > 0, date === F.hoyReal() ? 'Por cobrar hoy' : 'Por cobrar') + htmlChips(filtro, c);
        } catch (e) { console.warn('resumen.js:', e) }
    }
    function recalcular() {
        clearTimeout(timer); const mi = ++corrida;
        if (fechaCache !== date) { cache.clear(); fechaCache = date }
        const ids = filasDom().map(x => x.id), hoy = F.hoyReal(), deps = F.deps(), porId = new Map(S.clients.map(c => [c.id, c]));
        let i = 0;
        const paso = () => {
            if (mi !== corrida) return;
            try {
                const t0 = performance.now();
                while (i < ids.length && performance.now() - t0 < 12) {
                    const c = porId.get(ids[i++]); if (c) cache.set(c.id, { v: F.porCobrar(S, c, date, hoy, deps).v });
                }
                pintar();
            } catch (e) { console.warn('resumen.js:', e); return }
            if (i < ids.length) setTimeout(paso, 0);
        };
        paso();
    }
    const programar = ms => { clearTimeout(timer); timer = setTimeout(recalcular, ms) };

    sec.addEventListener('click', ev => {
        const b = ev.target.closest ? ev.target.closest('[data-rsf]') : null; if (!b) return;
        filtro = b.dataset.rsf; pintar();
    });
    new MutationObserver(() => { pintar(); if (filasDom().some(x => !cache.has(x.id))) programar(200) }).observe(cont, { childList: true, subtree: true });
    const renderPrev = render;
    render = function () { renderPrev(); programar(800) };
    try { pintar(); programar(1000) } catch (e) { console.warn('resumen.js:', e) }
})(this);