// Fase 7: «Faltan datos» por campo. Un aviso con el siguiente dato que falta (teléfono, dirección, ruta) en los dos paneles de cobro:
// el de la fila de Hoy (ficha-lista.js) y el del registro rápido (ficha.js). No bloquea el cobro.
// Escribe clients[].phone / addr / route, campos que ya existen. «Después» lo oculta solo en memoria.
(function (root) {
    const enNode = typeof module !== 'undefined';
    const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const CAMPOS = [['phone', 'teléfono'], ['addr', 'dirección'], ['route', 'ruta']];
    const ETQ = { phone: 'teléfono', addr: 'dirección', route: 'ruta' };

    // ---------- lógica pura (se prueba en Node) ----------
    const vacio = v => String(v == null ? '' : v).trim() === '';
    function faltantes(c) { return CAMPOS.map(x => x[0]).filter(k => vacio(c[k])) }
    // El siguiente campo que falta; null si no hace falta avisar (nada falta, cliente inactivo o ya se pulsó «Después»)
    function siguiente(c, dejar) {
        if (!c || c.inactivo || (dejar && dejar.has(c.id))) return null;
        const f = faltantes(c); return f.length ? f[0] : null;
    }
    function aplicarDato(c, campo, valor) {
        if (!c || !ETQ[campo]) return false;
        const v = String(valor == null ? '' : valor).trim().replace(/\s+/g, ' ');
        if (!v) return false;
        c[campo] = v; return true;
    }
    function htmlAviso(c, campo, valor, total, err) {
        const et = ETQ[campo];
        return '<div data-fd="aviso" data-id="' + esc(c.id) + '" data-campo="' + campo + '" data-total="' + total + '" style="margin:6px 0;padding:8px 10px;border-radius:6px;background:rgba(47,125,225,.12)">' +
            '<b>Falta ' + et + '</b> <span class="mut">(' + total + ' dato' + (total > 1 ? 's' : '') + ' por completar). Complétalo ahora o después; no bloquea el cobro.</span>' +
            '<div style="display:flex;gap:8px;margin-top:6px"><input data-fd="in" ' + (campo === 'route' ? 'list="fd-rutas" ' : '') + 'inputmode="' + (campo === 'phone' ? 'tel' : 'text') + '" value="' + esc(valor) + '" placeholder="' + et + '" autocomplete="off" style="flex:1;font-size:16px;min-height:44px">' +
            '<button type="button" data-fd="ok" style="min-height:44px">Guardar</button><button type="button" class="g" data-fd="luego" style="min-height:44px">Después</button></div>' +
            (err ? '<div style="color:#d6453d;margin-top:4px">' + esc(err) + '</div>' : '') + '</div>';
    }

    if (enNode) { module.exports = { CAMPOS, faltantes, siguiente, aplicarDato, htmlAviso }; return }
    const doc = root.document;
    if (!doc || !doc.getElementById('in')) return console.warn('faltan.js: falta index.html');

    // ---------- pantalla ----------
    // Los dos paneles se repintan con innerHTML (cada tecla, cada render): un MutationObserver vuelve a poner el aviso.
    // Lo escrito vive en memoria (valores) y el foco se recupera.
    const dejar = new Set(), valores = {}, errores = {};
    let foco = '';
    const clave = (c, campo) => c.id + '|' + campo;
    function listaRutas() {
        let d = doc.getElementById('fd-rutas');
        if (!d) { d = doc.createElement('datalist'); d.id = 'fd-rutas'; doc.body.appendChild(d) }
        d.innerHTML = [...new Set(S.clients.map(c => c.route).filter(Boolean))].sort().map(r => '<option value="' + esc(r) + '">').join('');
    }
    function nodo(c, campo, total) {
        const k = clave(c, campo), d = doc.createElement('div');
        d.innerHTML = htmlAviso(c, campo, valores[k] || '', total, errores[k] || '');
        return d.firstElementChild;
    }
    function poner(panel, c) {
        const p = panel.firstElementChild, ya = p && p.dataset && p.dataset.fd === 'aviso' ? p : null;
        const campo = siguiente(c, dejar);
        if (!campo) { if (ya) ya.remove(); return }
        const total = faltantes(c).length;
        if (ya && ya.dataset.id === c.id && ya.dataset.campo === campo && ya.dataset.total === String(total)) return; // ya está: no se toca (conserva el cursor)
        if (campo === 'route') listaRutas();
        const n = nodo(c, campo, total);
        if (ya) ya.replaceWith(n); else panel.insertBefore(n, panel.firstChild);
        if (foco === clave(c, campo)) { const i = n.querySelector('[data-fd=in]'); if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length) } catch (e) { } } }
    }
    function guardarDato(a) {
        const idc = a.dataset.id, campo = a.dataset.campo, k = idc + '|' + campo, c = S.clients.find(x => x.id === idc);
        if (!c) return;
        const i = a.querySelector('[data-fd=in]'); valores[k] = i ? i.value : '';
        if (!aplicarDato(c, campo, valores[k])) { errores[k] = 'Escribe el dato o toca Después.'; a.replaceWith(nodo(c, campo, faltantes(c).length)); return }
        delete valores[k]; delete errores[k]; foco = '';
        try { if (campo === 'route') routes(); clients() } catch (e) { console.warn('faltan.js:', e) }
        render(); // guarda, repinta y queda como un cambio que se puede deshacer
    }
    doc.addEventListener('click', ev => {
        const b = ev.target.closest ? ev.target.closest('[data-fd=ok],[data-fd=luego]') : null; if (!b) return;
        const a = b.closest('[data-fd=aviso]'); if (!a) return;
        try {
            if (b.dataset.fd === 'luego') { dejar.add(a.dataset.id); a.remove() } else guardarDato(a);
        } catch (e) { console.warn('faltan.js:', e) }
    });
    doc.addEventListener('input', ev => {
        const t = ev.target; if (!t.dataset || t.dataset.fd !== 'in') return;
        const a = t.closest('[data-fd=aviso]'); if (!a) return;
        const k = a.dataset.id + '|' + a.dataset.campo; valores[k] = t.value; delete errores[k];
    });
    doc.addEventListener('focusin', ev => {
        const t = ev.target, a = t.dataset && t.dataset.fd === 'in' && t.closest ? t.closest('[data-fd=aviso]') : null;
        foco = a ? a.dataset.id + '|' + a.dataset.campo : '';
    });
    doc.addEventListener('keydown', ev => {
        const t = ev.target; if (ev.key !== 'Enter' || !t.dataset || t.dataset.fd !== 'in') return;
        const a = t.closest('[data-fd=aviso]'); if (!a) return;
        ev.preventDefault();
        try { guardarDato(a) } catch (e) { console.warn('faltan.js:', e) }
    });

    // Panel del registro rápido (#ficha, lo crea ficha.js al mostrar el primer cliente)
    function enganchaFicha() {
        const el = doc.getElementById('ficha'); if (!el || el.dataset.fdObs) return;
        el.dataset.fdObs = '1';
        const act = () => {
            if (el.classList.contains('hide')) return;
            const c = typeof cand !== 'undefined' ? cand[idx] : null;
            if (c && !c.nuevo) { try { poner(el, c) } catch (e) { console.warn('faltan.js:', e) } }
        };
        new MutationObserver(act).observe(el, { childList: true });
        act();
    }
    const sec = doc.getElementById('in').closest('section');
    if (sec) new MutationObserver(enganchaFicha).observe(sec, { childList: true });
    enganchaFicha();
    // Panel de la fila expandida de la lista del día (lo crea ficha-lista.js)
    const cont = doc.getElementById('lfilas');
    if (cont) {
        const act = () => {
            const p = cont.querySelector('[data-fl-panel]'); if (!p) return;
            const c = S.clients.find(x => x.id === p.dataset.flPanel);
            if (c) { try { poner(p, c) } catch (e) { console.warn('faltan.js:', e) } }
        };
        new MutationObserver(act).observe(cont, { childList: true, subtree: true });
        act();
    }
})(this);