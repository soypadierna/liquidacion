// Fase 7: navegación de 3 pestañas (Hoy / Clientes / Día).
// Se carga DESPUÉS de credito-form.js. No mueve ni reescribe nada: muestra y esconde los contenedores y secciones que ya existen
// y pulsa el botón de pestaña de siempre para que cada módulo se repinte como hoy. No toca nube.js.
// Si algo falla, vuelve sola a la barra de pestañas de siempre.
(function (root) {
    const enNode = typeof module !== 'undefined';
    const CONT = ['liq', 'cli', 'pag', 'cre', 'lis'];
    const SECCIONES = ['base', 'reg', 'cred', 'ref', 'nue', 'gas', 'notas', 'rep'];
    // cont: contenedores visibles, en orden. sec: secciones de #liq visibles. legado: botón de pestaña de siempre que se pulsa.
    const VISTAS = {
        hoy: { legado: 'lis', cont: ['liq', 'lis'], sec: ['reg', 'cred'] },
        clientes: { legado: 'cre', cont: ['liq', 'cre', 'cli', 'pag'], sec: ['cred'] },
        dia: { legado: 'liq', cont: ['liq'], sec: ['base', 'ref', 'nue', 'gas', 'notas', 'rep'] }
    };
    const ATAJOS = { KeyL: 'hoy', KeyG: 'dia', KeyX: 'dia' };

    // ---------- lógica pura (se prueba en Node) ----------
    // rejilla = PC ancho con tres paneles (fase 9c): ahí no existe «Día»; Hoy muestra todas las secciones a la vez.
    function plan(v, rejilla) {
        if (rejilla && v === 'dia') v = 'hoy';
        const V = VISTAS[v]; if (!V) return null;
        const cont = {}, sec = {};
        CONT.forEach(k => { const i = V.cont.indexOf(k); cont[k] = { visible: i >= 0, orden: i >= 0 ? i : 99 } });
        SECCIONES.forEach(k => { sec[k] = (rejilla && v === 'hoy') || V.sec.indexOf(k) >= 0 });
        return { legado: V.legado, cont, sec };
    }
    const atajo = code => ATAJOS[code] || null;
    function contarFaltan(t) { const m = /faltan\s+(\d+)/i.exec(String(t || '')); return m ? Number(m[1]) : 0 }
    // ¿Hay algo escrito en un formulario abierto? Ignora casillas, listas y los valores que traía por defecto.
    function conTexto(campos) {
        return campos.some(c => c.tipo !== 'checkbox' && c.tipo !== 'select-one' && String(c.valor == null ? '' : c.valor).trim() !== '' && c.valor !== c.defecto);
    }

    if (enNode) { module.exports = { VISTAS, CONT, SECCIONES, plan, atajo, contarFaltan, conTexto }; return }
    const doc = root.document;
    if (!doc || !doc.getElementById('liq') || !doc.querySelector('nav [data-t=lis]') || !doc.querySelector('nav [data-t=cre]')) return console.warn('navegacion.js: faltan las pestañas de lista.js o creditos.js');

    // ---------- pantalla ----------
    const id = x => doc.getElementById(x), q = s => doc.querySelector(s);
    const ANCLAS = { base: 'base', reg: 'in', cred: 'uc-abrir', ref: 'cref', nue: 'cnue', gas: 'gin', notas: 'notas', rep: 'out' };
    const seccion = k => { const e = id(ANCLAS[k]); return e ? e.closest('section') : null };
    const nav = q('header nav'), leg = q('nav [data-t=cre]');
    let vista = '';

    const css = doc.createElement('style');
    css.textContent =
        '.nv-h{display:none!important}' +
        '#nv-bar{display:flex;gap:6px;align-items:center}#nv-bar [hidden]{display:none!important}' +
        '#nv-bar button{min-height:44px;padding:0 14px;font-size:15px;border:1px solid var(--bd);border-radius:6px;background:var(--bg);color:var(--fg)}' +
        '#nv-bar button.on{background:var(--ac);border-color:var(--ac);color:#fff}' +
        '@media (max-width:999px){' +
        '#nv-bar{position:fixed;left:0;right:0;bottom:0;z-index:40;gap:0;background:var(--card);border-top:1px solid var(--bd);padding-bottom:env(safe-area-inset-bottom)}' +
        '#nv-bar button{flex:1;min-height:56px;border:0;border-radius:0;background:transparent;color:var(--mut)}' +
        '#nv-bar button.on{background:transparent;color:var(--ac);font-weight:600;box-shadow:inset 0 3px 0 var(--ac)}' +
        'body{padding-bottom:72px}#deshacer{bottom:76px!important}}';
    doc.head.appendChild(css);

    const bar = doc.createElement('div');
    bar.id = 'nv-bar'; bar.setAttribute('role', 'tablist');
    bar.innerHTML = '<button type="button" role="tab" data-v="hoy">Hoy</button><button type="button" role="tab" data-v="clientes" data-nv="cli">Clientes</button><button type="button" role="tab" data-v="dia">Día</button>';
    const mq = root.matchMedia ? root.matchMedia('(min-width:1000px)') : null;
    const mg = root.matchMedia ? root.matchMedia('(min-width:1200px)') : null; // tres paneles (fase 9c)
    function colocar() { const h = q('header'); if (mq && mq.matches && h) h.prepend(bar); else doc.body.appendChild(bar) }
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', colocar); else if (mq.addListener) mq.addListener(colocar) }

    // ---- tres paneles (PC ancho): solo se mueven 2 secciones (Crédito y Registro rápido) a una columna central; se devuelven a su sitio al salir ----
    const c2 = doc.createElement('div'); c2.id = 'nv-c2';
    const marcas = {};
    const puedeRejilla = () => !!(mg && mg.matches && id('liq') && seccion('reg') && seccion('cred') && seccion('reg') !== seccion('cred'));
    function juntar() {
        if (c2.parentNode) return true;
        const L = id('liq'), sr = seccion('reg'), sc = seccion('cred');
        if (!L || !L.parentNode || !sr || !sc) return false;
        marcas.reg = doc.createComment('nv-reg'); sr.replaceWith(marcas.reg);
        marcas.cred = doc.createComment('nv-cred'); sc.replaceWith(marcas.cred);
        L.before(c2); c2.append(sc, sr); // «+ Crédito» arriba, Registro rápido debajo
        return true;
    }
    function separar() {
        if (!c2.parentNode) return;
        const sr = seccion('reg'), sc = seccion('cred');
        if (marcas.cred && sc) marcas.cred.replaceWith(sc);
        if (marcas.reg && sr) marcas.reg.replaceWith(sr);
        c2.remove();
    }

    // Formularios abiertos: nube.js pausa la sincronización mientras haya uno sin esconder, así que no pueden quedar ocultos abiertos
    const abiertos = () => [...doc.querySelectorAll('.f:not(.hide), #lform:not(.hide), #cralta:not(.hide)')].filter(e => e.style.display !== 'none');
    function cerrarAbiertos() {
        const l = abiertos(); if (!l.length) return true;
        const hay = l.some(e => conTexto([...e.querySelectorAll('input,textarea,select')].map(i => ({ tipo: i.type, valor: i.value, defecto: i.defaultValue }))));
        if (hay && !confirm('Hay un formulario abierto con datos escritos. Si cambias de vista se descartará. ¿Seguir?')) return false;
        l.forEach(e => { e.classList.add('hide'); if (e.dataset) delete e.dataset.ed });
        return true;
    }
    function marcar() {
        bar.querySelectorAll('[data-v]').forEach(b => { const on = b.dataset.v === vista; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false') });
    }
    // Aplica la vista actual a la pantalla (mostrar/esconder). No pulsa botones de pestaña.
    function aplicar() {
        const g = puedeRejilla() && vista !== 'clientes' && juntar();
        if (!g) separar();
        if (g && vista === 'dia') vista = 'hoy';
        const p = plan(vista, g);
        CONT.forEach(k => { const e = id(k); if (!e) return; e.classList.toggle('hide', !p.cont[k].visible); e.style.order = String(p.cont[k].orden) });
        SECCIONES.forEach(k => { const s = seccion(k); if (s) s.classList.toggle('nv-h', !p.sec[k]) });
        doc.body.classList.toggle('nv-rejilla', g);
        const d = bar.querySelector('[data-v=dia]'); if (d) d.hidden = g;
        return p;
    }
    // Cambio de ancho de pantalla con la app abierta
    function cambioModo() {
        if (!vista) return;
        const g = puedeRejilla();
        if (g && vista === 'dia') { vista = 'hoy'; const b = q('nav [data-t=lis]'); if (b) { try { b.click() } catch (e) { } } }
        else if (!g && vista === 'hoy' && c2.parentNode && abiertosEnDia()) { vista = 'dia'; const b = q('nav [data-t=liq]'); if (b) { try { b.click() } catch (e) { } } } // no esconder un formulario abierto
        aplicar(); marcar();
    }
    function abiertosEnDia() {
        const dia = ['base', 'ref', 'nue', 'gas', 'notas', 'rep'].map(seccion).filter(Boolean);
        return abiertos().some(e => dia.indexOf(e.closest('section')) >= 0);
    }
    if (mg) { if (mg.addEventListener) mg.addEventListener('change', () => { try { cambioModo() } catch (e) { console.warn('navegacion.js:', e); desactivar() } }); else if (mg.addListener) mg.addListener(() => { try { cambioModo() } catch (e) { desactivar() } }) }
    function ir(v) {
        if (!VISTAS[v]) return false;
        if (v === 'dia' && puedeRejilla()) v = 'hoy'; // en tres paneles no hay Día
        if (v === vista) { if (!(mg && mg.matches)) root.scrollTo(0, 0); return true }
        if (!cerrarAbiertos()) return false;
        vista = v;
        const p0 = plan(v, puedeRejilla()), b = q('nav [data-t=' + p0.legado + ']');
        if (b) { try { b.click() } catch (e) { } } // los módulos se repintan como siempre (pintar / panel)
        aplicar();
        if (v === 'clientes') { try { if (typeof pagos === 'function') pagos(); if (typeof clients === 'function') clients() } catch (e) { } }
        marcar(); root.scrollTo(0, 0);
        return true;
    }
    function desactivar() { // vuelta a la barra de siempre
        try {
            separar(); doc.body.classList.remove('nv-rejilla'); bar.remove(); css.remove();
            if (nav) nav.style.display = '';
            CONT.forEach(k => { const e = id(k); if (e) e.style.order = '' });
            const b = q('nav [data-t=liq]'); if (b) b.click();
        } catch (e) { }
    }
    bar.addEventListener('click', ev => {
        const b = ev.target.closest ? ev.target.closest('[data-v]') : null; if (!b) return;
        try { ir(b.dataset.v) } catch (e) { console.warn('navegacion.js:', e); desactivar() }
    });
    // Alt+L / Alt+G / Alt+X: primero la vista correcta (los atajos de siempre enfocan después)
    root.addEventListener('keydown', ev => {
        if (!ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
        const v = atajo(ev.code); if (!v || doc.querySelector('dialog[open]')) return;
        try {
            if (!ir(v)) { ev.preventDefault(); return }
            const f = id(ev.code === 'KeyL' ? 'in' : ev.code === 'KeyG' ? 'gin' : 'xin');
            if (f) { ev.preventDefault(); f.focus() }
        } catch (e) { console.warn('navegacion.js:', e); desactivar() }
    }, true);
    // «Clientes (N)»: N = clientes sin datos de crédito, que ya cuenta creditos.js en su botón
    const etiqueta = bar.querySelector('[data-nv=cli]');
    const badge = () => { const n = contarFaltan(leg.textContent); etiqueta.textContent = n ? 'Clientes (' + n + ')' : 'Clientes' };
    new MutationObserver(badge).observe(leg, { childList: true, characterData: true, subtree: true });

    try { colocar(); ir('hoy'); badge(); if (nav) nav.style.display = 'none' } catch (e) { console.warn('navegacion.js:', e); desactivar() }
})(this);