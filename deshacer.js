// Fase 5: deshacer en memoria + «Quitar recálculo / cambio de hoy».
// Se carga DESPUÉS de ficha-lista.js. No guarda nada nuevo: las copias viven solo en memoria y se pierden al cerrar la app.
// No toca nube.js: un deshacer es una edición más (la nube sube las diferencias normales).
(function (root) {
    const enNode = typeof module !== 'undefined';
    const PRES = ['base', 'km', 'notas', 'baseAuto']; // fuera del deshacer: ni se revierten ni se pierden
    const LISTAS = ['e', 'ref', 'nue', 'gas', 'ext'];
    const sinId = (k, v) => k === '_id' ? undefined : v; // nube.js asigna _id con retraso: no cuenta como cambio
    const J = o => JSON.stringify(o, sinId);
    const L = (o, k) => (o && o[k]) || [];
    const conContenido = d => LISTAS.some(l => (d[l] || []).length) || Object.keys(d.res || {}).length > 0;

    // ---------- lógica pura (se prueba en Node) ----------
    // Lo que entra al deshacer: todo menos base/km/notas y los días sin movimientos
    function proyectar(S) {
        const days = {};
        Object.keys(S.days).forEach(f => {
            const d = S.days[f]; if (!conContenido(d)) return;
            const o = {}; Object.keys(d).forEach(k => { if (!PRES.includes(k)) o[k] = d[k] });
            days[f] = o;
        });
        return { clients: S.clients, altas: S.altas || [], reagendas: S.reagendas || [], zonas: S.zonas || {}, days };
    }
    const firma = p => J(p);
    const foto = p => JSON.stringify(p);
    // A los registros de la copia que no traían _id se les devuelve el que tienen ahora (evita «borrar + crear» en la nube)
    function heredarIds(s, S) {
        Object.keys(s.days).forEach(f => {
            const cur = S.days[f]; if (!cur) return;
            ['ref', 'nue', 'gas', 'ext'].forEach(l => {
                const lista = s.days[f][l] || [], usados = new Set(lista.map(o => o._id).filter(Boolean));
                lista.forEach(o => {
                    if (o._id) return;
                    const m = (cur[l] || []).find(c => c._id && !usados.has(c._id) && J(c) === J(o));
                    if (m) { o._id = m._id; usados.add(m._id) }
                });
            });
        });
    }
    // Deja los datos como estaban en la copia. Conserva base/km/notas de cada día.
    function restaurar(S, fotoStr) {
        const s = JSON.parse(fotoStr);
        heredarIds(s, S);
        S.clients = s.clients; S.altas = s.altas; S.reagendas = s.reagendas; S.zonas = s.zonas;
        Object.keys(S.days).forEach(f => {
            const d = S.days[f], sd = s.days[f];
            if (!sd) {
                if (!d.base && !d.km && !d.notas) { delete S.days[f]; return }
                Object.keys(d).forEach(k => { if (!PRES.includes(k)) delete d[k] });
                LISTAS.forEach(l => { d[l] = [] });
                return;
            }
            Object.keys(d).forEach(k => { if (!PRES.includes(k) && !(k in sd)) delete d[k] });
            Object.keys(sd).forEach(k => { d[k] = sd[k] });
        });
        Object.keys(s.days).forEach(f => { if (!S.days[f]) S.days[f] = Object.assign({ base: '', km: '', notas: '' }, s.days[f]) });
    }
    // Texto del aviso: qué cambió entre dos proyecciones (a = antes, b = después)
    function etiquetaCredito(xs, ys) {
        for (let i = 0; i < ys.length; i++) {
            const a = xs[i], b = ys[i], ra = L(a, 'recalculos'), rb = L(b, 'recalculos'), ca = L(a, 'cambiosCap'), cb = L(b, 'cambiosCap');
            if (ra.length !== rb.length) return rb.length > ra.length ? 'Recálculo de interés guardado' : 'Recálculo de interés quitado';
            if (J(ca) !== J(cb)) return cb.length >= ca.length ? 'Capital pactado cambiado' : 'Cambio de capital pactado quitado';
        }
        return '';
    }
    function describir(a, b) {
        const cli = id => { const c = L(b, 'clients').find(z => z.id === id) || L(a, 'clients').find(z => z.id === id); return c ? c.name + (c.card ? ' #' + c.card : '') : '' };
        const dias = [...new Set([...Object.keys(a.days || {}), ...Object.keys(b.days || {})])].sort().reverse();
        for (const f of dias) {
            const x = (a.days || {})[f] || {}, y = (b.days || {})[f] || {};
            for (const o of L(y, 'e')) {
                const p = L(x, 'e').find(z => z.id === o.id);
                if (!p || J(p) !== J(o)) return o.k === 'p' ? `Pago de ${o.nm} ${p ? 'cambiado' : 'guardado'}` : o.k === 'x' ? `${o.nm}: no pagó` : `${o.nm}: pagó a Andrés`;
            }
            for (const p of L(x, 'e')) if (!L(y, 'e').some(z => z.id === p.id)) return `Registro de ${p.nm} borrado`;
            const rx = x.res || {}, ry = y.res || {};
            for (const id of Object.keys(ry)) if (rx[id] !== ry[id]) return `Resultado de ${cli(id)}: ${ry[id]}`;
            if (Object.keys(rx).some(id => !(id in ry))) return 'Resultado quitado';
            for (const [l, t, campo] of [['gas', 'Gasto', 't'], ['ext', 'Ingreso extra', 't'], ['ref', 'Refinanciado', 'n'], ['nue', 'Nuevo', 'n']]) {
                const lx = L(x, l), ly = L(y, l);
                if (ly.length > lx.length) return `${t} guardado: ${ly[ly.length - 1][campo]}`;
                if (ly.length < lx.length) return `${t} borrado`;
                if (J(ly) !== J(lx)) return etiquetaCredito(lx, ly) || `${t} cambiado`;
            }
        }
        const ra = L(a, 'reagendas'), rb = L(b, 'reagendas');
        if (rb.length !== ra.length) return rb.length > ra.length ? 'Reagenda guardada' : 'Reagenda deshecha';
        const aa = L(a, 'altas'), ab = L(b, 'altas');
        if (ab.length !== aa.length) return ab.length > aa.length ? 'Datos de crédito guardados' : 'Datos de crédito borrados';
        if (J(aa) !== J(ab)) return etiquetaCredito(aa, ab) || 'Crédito cambiado';
        const ca = L(a, 'clients'), cb = L(b, 'clients');
        if (cb.length !== ca.length) return cb.length > ca.length ? 'Cliente agregado' : 'Cliente borrado';
        if (J(ca) !== J(cb)) return 'Cliente actualizado';
        if (J(a.zonas) !== J(b.zonas)) return 'Zonas cambiadas';
        return 'Cambio guardado';
    }
    // Registro de un crédito de interés (alta, Nuevo o Refinanciado) por el id del crédito
    function registroDe(S, id) {
        const a = (S.altas || []).find(x => x.id === id); if (a) return a;
        for (const d of Object.values(S.days)) { const o = [...(d.nue || []), ...(d.ref || [])].find(x => x.tipo && x.cr && x.cr.id === id); if (o) return o }
        return null;
    }
    function hayDeHoy(S, id, campo, fecha) {
        const r = registroDe(S, id), l = r && r[campo];
        return !!(l && l.length && l[l.length - 1].fecha === fecha);
    }
    // Quita el último recálculo / cambio de capital solo si es de la fecha de trabajo
    function quitarDeHoy(S, id, campo, fecha) {
        if (!hayDeHoy(S, id, campo, fecha)) return false;
        const r = registroDe(S, id); r[campo] = r[campo].slice(0, -1);
        return true;
    }

    if (enNode) { module.exports = { proyectar, firma, foto, restaurar, describir, registroDe, hayDeHoy, quitarDeHoy }; return }
    if (!root.document || typeof render !== 'function' || typeof load !== 'function') return console.warn('deshacer.js: falta index.html');

    // ---------- pantalla ----------
    // Cada render programa una revisión (300 ms): si los datos cambiaron, guarda la copia anterior (máx. 20) y muestra «Deshacer».
    // load() se usa al sincronizar, importar, mover el día o cambiar de fecha: ahí la pila se vacía (esos cambios no se deshacen).
    let pila = [], firmaUlt = '', fotoUlt = '', fechaUlt = '', timer = null, ocultar = null, restaurando = false, silencio = 0;
    const fijarBase = () => { const p = proyectar(S); firmaUlt = firma(p); fotoUlt = foto(p); fechaUlt = date };
    fijarBase();

    const el = document.createElement('div');
    el.id = 'deshacer'; el.className = 'hide';
    el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;max-width:460px;margin:0 auto;background:#1b222d;color:#fff;border-radius:12px;padding:6px 6px 6px 14px;display:flex;align-items:center;gap:12px;z-index:60;box-shadow:0 6px 20px #0005';
    document.body.appendChild(el);
    function aviso(msg, conBoton) {
        el.innerHTML = '<span style="flex:1"></span>' + (conBoton ? '<button data-u="deshacer" style="min-height:44px;padding:0 12px;background:transparent;color:#8fb8ff;font-weight:700">Deshacer</button>' : '');
        el.firstChild.textContent = msg;
        el.classList.remove('hide');
        clearTimeout(ocultar); ocultar = setTimeout(() => el.classList.add('hide'), 7000);
    }
    function revisar() {
        clearTimeout(timer); timer = null;
        if (Date.now() < silencio) { fijarBase(); return false }
        const p = proyectar(S), f = firma(p);
        if (f === firmaUlt) return false;
        const antes = fotoUlt, ahora = foto(p);
        let msg = 'Cambio guardado';
        try { msg = describir(JSON.parse(antes), JSON.parse(ahora)) } catch (e) { }
        pila.push({ foto: antes, msg }); if (pila.length > 20) pila.shift();
        firmaUlt = f; fotoUlt = ahora;
        aviso(msg, true);
        return true;
    }
    function deshacer() {
        clearTimeout(timer); timer = null;
        revisar(); // registra un cambio que todavía estuviera pendiente
        const u = pila.pop();
        if (!u) return aviso('Nada que deshacer', false);
        restaurando = true;
        try {
            restaurar(S, u.foto);
            save(); routes(); clients();
            try { cand = []; idx = 0; paint() } catch (e) { }
            load();
        } catch (e) { console.warn('deshacer.js:', e); aviso('No se pudo deshacer: ' + e.message, false); return }
        finally { restaurando = false }
        aviso('Deshecho: ' + u.msg, false);
    }

    const renderPrev = render;
    render = function () { renderPrev(); clearTimeout(timer); timer = setTimeout(revisar, 300) };
    const loadPrev = load;
    load = function () {
        loadPrev();
        clearTimeout(timer); timer = null;
        if (!restaurando && (date !== fechaUlt || firma(proyectar(S)) !== firmaUlt)) { pila = []; el.classList.add('hide'); silencio = Date.now() + 1500 }
        fijarBase();
    };
    el.addEventListener('click', ev => { if (ev.target.dataset && ev.target.dataset.u === 'deshacer') deshacer() });
    // Ctrl+Z solo fuera de los campos de texto (no pisa el deshacer del propio campo)
    document.addEventListener('keydown', ev => {
        if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey || String(ev.key).toLowerCase() !== 'z') return;
        const t = ev.target, tag = t && t.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
        ev.preventDefault(); deshacer();
    });

    // ---------- «↩ Quitar recálculo / cambio de capital de hoy» en la pestaña Créditos ----------
    const tabCre = document.getElementById('cre'), crl = document.getElementById('crl');
    if (tabCre && crl) {
        const BT = { 'ri-pct': ['recalculos', '↩ Quitar recálculo de hoy'], 'ri-cap': ['cambiosCap', '↩ Quitar cambio de capital de hoy'] };
        const inyectar = () => {
            try {
                crl.querySelectorAll('[data-a=ri-pct],[data-a=ri-cap]').forEach(b => {
                    const campo = BT[b.dataset.a][0], txt = BT[b.dataset.a][1], sig = b.nextElementSibling;
                    if (!hayDeHoy(S, b.dataset.id, campo, date)) return;
                    if (sig && sig.dataset && sig.dataset.u === 'quitar') return;
                    const x = document.createElement('button');
                    x.className = 'g'; x.dataset.u = 'quitar'; x.dataset.id = b.dataset.id; x.dataset.campo = campo; x.textContent = txt;
                    b.after(x);
                });
            } catch (e) { console.warn('deshacer.js:', e) }
        };
        new MutationObserver(inyectar).observe(crl, { childList: true, subtree: true });
        tabCre.addEventListener('click', ev => {
            const b = ev.target; if (!b.dataset || b.dataset.u !== 'quitar') return;
            try { quitarDeHoy(S, b.dataset.id, b.dataset.campo, date) } catch (e) { console.warn('deshacer.js:', e) }
            render();
        });
        inyectar();
    }
})(this);