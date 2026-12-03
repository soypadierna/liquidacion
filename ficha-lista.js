// Fase 4: registrar desde la lista del día (fila expandible).
// Se carga DESPUÉS de lista.js y ficha.js. Reutiliza la ficha y el panel de pago de la fase 3 (window.Ficha).
// No agrega campos: escribe el mismo e[] y d.res de siempre. No toca lista.js.
(function (root) {
    const enNode = typeof module !== 'undefined';
    const r2 = x => Math.round(x * 100) / 100;
    const fmt = x => String(r2(x));
    const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const corta = f => f.slice(8) + '/' + f.slice(5, 7);
    // Mismos textos (en minúscula) que el select de lista.js: la lista y el historial los tratan igual
    const RES = [['No dio', 'no dio'], ['No está', 'no está'], ['No contestó', 'no contestó']];

    // ---------- lógica pura (se prueba en Node) ----------
    // Lo que hay que escribir en el campo para volver a registrar el mismo registro del día (editar)
    function textoDe(x) {
        if (!x) return '';
        if (x.k === 'x' || x.k === 'a') return x.k;
        return ((x.e ? fmt(x.e) : '') + (x.s ? ' s' + fmt(x.s) : '')).trim() + (x.c ? ' c' : '');
    }
    // Interpreta lo escrito en la fila con la misma sintaxis del registro rápido (parse = parseEntry de index.html)
    function interpretar(texto, parse) {
        const t = String(texto || '').trim();
        if (!t) return { tipo: 'vacio' };
        const p = parse(t);
        if (p.q) return { tipo: 'invalido', p };
        if (p.k === 'p') { const monto = r2((p.e || 0) + (p.s || 0)); return monto > 0 ? { tipo: 'pago', p, monto } : { tipo: 'invalido', p } }
        if (p.k === 'x' || p.k === 'a') return { tipo: 'marca', p };
        return { tipo: 'invalido', p };
    }
    // Botones que rellenan el campo: lo mínimo de hoy y lo que cuesta cancelar
    function rapidos(d) {
        const b = d && d.base; if (!b || d.refHoy) return [];
        const l = [], cancelar = b.tipo === 'fija' ? b.saldo : b.cancelar;
        if (b.deber > 0) l.push({ t: 'Mínimo', v: b.deber });
        if (cancelar > 0) l.push({ t: 'Cancelar', v: cancelar });
        return l;
    }
    // «x» (no pagó) y «a» (Andrés): mismo e[] que el commit de index.html. Un solo registro por cliente y día.
    function registrarMarca(d, c, nm, p) {
        d.e = d.e.filter(x => x.id !== c.id);
        const o = { id: c.id, nm, e: p.e || 0, s: p.s || 0, k: p.k, c: p.c };
        d.e.push(o);
        return o;
    }
    function ponerResultado(d, id, v) { d.res = d.res || {}; d.res[id] = v }

    if (enNode) { module.exports = { textoDe, interpretar, rapidos, registrarMarca, ponerResultado }; return }
    if (!root.Ficha || !root.document) return console.warn('ficha-lista.js: falta cargar ficha.js antes');
    const tab = document.getElementById('lis'), cont = document.getElementById('lfilas');
    if (!tab || !cont) return console.warn('ficha-lista.js: falta cargar lista.js antes');

    // ---------- pantalla ----------
    // Un solo cliente expandido a la vez. Todo vive en memoria JS, porque pintar() de lista.js reconstruye las filas con innerHTML:
    // un MutationObserver vuelve a poner el panel (como creditos-interes.js con su botón). Si algo falla antes de expandir,
    // no se intercepta el clic y «Registrar» hace lo de siempre.
    const F = root.Ficha;
    let abierto = null, panelEl = null; // abierto = { id, f, texto, est:{adel,just,conf}, d, foco }
    const cliente = id => S.clients.find(x => x.id === id);
    const pagoDe = (id, f) => ((S.days[f] || {}).e || []).find(z => z.id === id);
    const btn = (attrs, txt) => '<button class="g" ' + attrs + ' style="min-height:44px">' + txt + '</button>';

    function ctx() {
        if (!abierto) return null;
        const c = cliente(abierto.id); if (!c) return null;
        const i = interpretar(abierto.texto, parseEntry);
        return { c, f: abierto.f, d: abierto.d, p: i.p, tipo: i.tipo, monto: i.monto || 0 };
    }
    // Parte que cambia con cada tecla: ficha, reparto, controles. El campo de monto no se toca (no pierde el cursor).
    function dinamico() {
        const host = panelEl && panelEl.querySelector('[data-fl=dyn]'); if (!host) return;
        const x = ctx(); if (!x) return;
        const { c, f, d } = x, b = d.base, deps = F.deps();
        let pv = null, extra = '', boton = '', msg = '';
        if (x.tipo === 'pago') {
            if (d.refHoy) { if (d.recibi > 0) extra = F.htmlRef(d.recibi, x.monto); else boton = 'Guardar pago' }
            else if (b && b.tipo === 'fija') { pv = F.previsualizar(b, f, x.monto, x.p.c, deps); boton = 'Guardar pago' }
            else if (b && !d.error) {
                const plan = F.planPago(b, f, x.monto, x.p.c, abierto.est, deps);
                pv = plan.cerrado ? { cerrado: true } : plan.pv;
                extra = F.htmlControles(plan, abierto.est, plan.cerrado ? '' : F.firmaDe(x.monto, x.p.c, plan));
            } else boton = 'Guardar pago';
        } else if (x.tipo === 'marca') boton = x.p.k === 'x' ? 'Guardar «no pagó»' : 'Guardar «pagó a Andrés»';
        else if (x.tipo === 'invalido') msg = 'No entiendo ese valor. Usa 5, s3, 5 s3, c (cancela), x (no pagó) o a (Andrés).';
        host.innerHTML = F.html(cname(c), d, pv, x.monto) + extra +
            (boton ? '<button data-fl="guardar" style="margin-top:8px;width:100%;min-height:48px;font-size:17px">' + boton + '</button>' : '') +
            (msg ? '<div class="mut" style="margin-top:6px">' + msg + '</div>' : '');
    }
    function recuperarFoco() {
        if (!abierto || !panelEl) return;
        const sel = abierto.foco === 'just' ? '[data-f=just]' : abierto.foco === 'in' ? '[data-fl=in]' : null;
        const i = sel && panelEl.querySelector(sel); if (!i) return;
        i.focus(); try { const n = i.value.length; i.setSelectionRange(n, n) } catch (e) { }
    }
    function montar(row) {
        const c = cliente(abierto.id), hoy = F.hoyReal(), ex = pagoDe(c.id, abierto.f);
        abierto.d = F.datos(S, c, abierto.f, hoy, F.deps());
        const rap = rapidos(abierto.d), el = document.createElement('div');
        el.dataset.flPanel = abierto.id;
        el.style.cssText = 'margin:2px 0 10px;padding:8px 10px;border:1px solid var(--bd);border-radius:6px';
        el.innerHTML =
            (abierto.f !== hoy ? '<div class="mut">Fecha de trabajo: ' + corta(abierto.f) + '</div>' : '') +
            '<div style="display:flex;gap:8px;align-items:center"><input data-fl="in" value="' + esc(abierto.texto) + '" placeholder="5 · s3 · 5 s3 · c · x · a" autocomplete="off" autocapitalize="off" style="flex:1;font-size:16px;min-height:48px">' +
            '<button class="g" data-fl="cerrar" aria-label="Cerrar" style="min-height:48px;min-width:48px">✕</button></div>' +
            (rap.length ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">' + rap.map(r => btn('data-fl="rap" data-v="' + esc(fmt(r.v)) + '"', r.t + ' ' + fmt(r.v))).join('') + '</div>' : '') +
            '<div data-fl="dyn"></div>' +
            (ex && ex.k === 'p' ? '' : '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' + RES.map(r => btn('data-fl="res" data-v="' + esc(r[1]) + '"', r[0])).join('') + '</div>');
        row.after(el); panelEl = el;
        dinamico(); recuperarFoco();
    }
    // Pone, deja o quita el panel según "abierto". Es idempotente: el observer la llama también con sus propios cambios.
    function inyectar() {
        try {
            const viejo = cont.querySelector('[data-fl-panel]');
            if (abierto && abierto.f !== date) abierto = null;
            if (!abierto) { if (viejo) viejo.remove(); panelEl = null; return }
            if (viejo && viejo.dataset.flPanel === abierto.id) { panelEl = viejo; return }
            if (viejo) viejo.remove();
            const b = [...cont.querySelectorAll('[data-l=reg]')].find(z => z.dataset.id === abierto.id), row = b && b.closest('.row');
            if (!row) { abierto = null; panelEl = null; return } // el cliente ya no sale en la lista
            montar(row);
        } catch (e) { console.warn('ficha-lista.js:', e) }
    }
    function abrir(id) {
        const c = cliente(id); if (!c) return false;
        abierto = { id, f: date, texto: textoDe(pagoDe(id, date)), est: { ...F.estadoInicial(S, id, date), conf: '' }, d: null, foco: 'in' };
        inyectar();
        if (!panelEl) return false;
        try { panelEl.scrollIntoView({ block: 'nearest' }) } catch (e) { }
        return true;
    }
    function guardar(x, adel, just) { F.registrarPago(day(), x.c, cname(x.c), x.p, adel, just); abierto = null; render() }
    function intentar() {
        if (!abierto) return;
        if (abierto.f !== date) { abierto = null; inyectar(); return }
        const x = ctx(); if (!x) return;
        if (x.tipo === 'marca') { registrarMarca(day(), x.c, cname(x.c), x.p); abierto = null; render(); return }
        if (x.tipo !== 'pago') { dinamico(); return }
        const d = x.d, b = d.base;
        if (d.refHoy && d.recibi > 0) { dinamico(); return } // la pregunta del Recibí ya está a la vista
        if (b && b.tipo !== 'fija' && !d.refHoy && !d.error) {
            const est = abierto.est, plan = F.planPago(b, x.f, x.monto, x.p.c, est, F.deps());
            const firma = plan.cerrado ? '' : F.firmaDe(x.monto, x.p.c, plan), a = F.accion(plan, est, firma);
            if (a === 'guardar') return guardar(x, plan.adel, plan.just);
            if (a === 'confirmar') est.conf = firma;
            dinamico();
            if (a === 'justificar') { abierto.foco = 'just'; recuperarFoco() }
            return;
        }
        guardar(x, false, ''); // cuotas fijas, sin datos, sin Recibí o ficha sin calcular: pago normal, como en el registro rápido
    }

    // «Registrar» expande la fila en vez de saltar de pestaña. Captura: corre antes que el clic de lista.js.
    tab.addEventListener('click', ev => {
        const b = ev.target.closest ? ev.target.closest('[data-l=reg]') : null; if (!b) return;
        try {
            const id = b.dataset.id;
            if (abierto && abierto.id === id) { abierto = null; inyectar(); ev.stopPropagation(); return }
            if (abrir(id)) ev.stopPropagation();
        } catch (e) { console.warn('ficha-lista.js:', e) }
    }, true);
    tab.addEventListener('click', ev => {
        const t = ev.target.closest ? ev.target.closest('[data-fl],[data-f]') : null;
        if (!t || !abierto || !panelEl || !panelEl.contains(t)) return;
        try {
            const a = t.dataset.fl || t.dataset.f;
            if (a === 'cerrar' || a === 'refno') { abierto = null; inyectar() }
            else if (a === 'rap') { abierto.texto = t.dataset.v; abierto.est.conf = ''; const i = panelEl.querySelector('[data-fl=in]'); if (i) i.value = abierto.texto; dinamico() }
            else if (a === 'res') { ponerResultado(day(), abierto.id, t.dataset.v); abierto = null; render() }
            else if (a === 'guardar') intentar();
            else if (a === 'refsi') { const x = ctx(); if (x && x.tipo === 'pago' && x.d.refHoy) guardar(x, false, '') }
        } catch (e) { console.warn('ficha-lista.js:', e) }
    });
    tab.addEventListener('input', ev => {
        const t = ev.target; if (!abierto || !panelEl || !panelEl.contains(t)) return;
        if (t.dataset.fl === 'in') { abierto.texto = t.value; abierto.est.conf = ''; dinamico() }
        else if (t.dataset.f === 'just') { // sin repintar: no se pierde el cursor
            abierto.est.just = t.value;
            const ok = t.value.trim() !== '', g = panelEl.querySelector('[data-f=guardar]'), h = panelEl.querySelector('[data-f=hint]');
            if (g) g.disabled = !ok; if (h) h.textContent = ok ? '' : 'Escribe la justificación para guardar';
        }
    });
    tab.addEventListener('change', ev => {
        const t = ev.target; if (!abierto || !panelEl || !panelEl.contains(t) || t.dataset.f !== 'adel') return;
        abierto.est.adel = t.checked; abierto.est.conf = ''; dinamico();
    });
    tab.addEventListener('keydown', ev => {
        const t = ev.target; if (!abierto || !panelEl || !panelEl.contains(t)) return;
        if (ev.key === 'Enter' && (t.dataset.fl === 'in' || t.dataset.f === 'just')) { ev.preventDefault(); try { intentar() } catch (e) { console.warn('ficha-lista.js:', e) } }
        else if (ev.key === 'Escape') { abierto = null; inyectar() }
    });
    tab.addEventListener('focusin', ev => {
        const t = ev.target; if (!abierto || !panelEl || !panelEl.contains(t)) return;
        abierto.foco = t.dataset.fl === 'in' ? 'in' : t.dataset.f === 'just' ? 'just' : null;
    });
    new MutationObserver(inyectar).observe(cont, { childList: true, subtree: true });
})(this);