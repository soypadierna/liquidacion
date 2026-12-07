// Fase 6: formulario único de crédito (Nuevo o Refinanciado, de cualquier tipo).
// Se carga DESPUÉS de cierre.js. No escribe registros por su cuenta: llena un formulario oculto con los mismos campos
// de los formularios actuales y llama al saveForm de siempre (creditos.js / creditos-interes.js): mismos registros, mismas reglas.
// Editar un registro (chip) sigue con el formulario actual. No toca nube.js.
(function (root) {
    const enNode = typeof module !== 'undefined';
    const r2 = x => Math.round(x * 100) / 100;
    const fmt = x => String(r2(x));
    const num = x => Number(String(x == null ? '' : x).trim().replace(',', '.'));
    const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const dias = t => String(t || '').split(/[^0-9]+/).filter(Boolean).map(Number);
    const TIPOS = { interes: 'Solo interés', intcap: 'Interés + capital', fija: 'Cuotas fijas' };
    // Todos los campos que lee la cadena actual de saveForm: si falta uno, lanza error
    const CLAVES = ['n', 'rc', 'en', 'b', 'i', 'q', 'p', 't', 'pc', 'df', 'jr', 'tel', 'dir', 'ub', 'r1', 'r2', 'nota', 'fr', 'cap'];
    // Mismo significado que los atajos de hoy
    const PRESET = { 1: { modo: 'ref', tipo: 'fija' }, 2: { modo: 'nuevo', tipo: 'fija' }, 3: { modo: 'nuevo', tipo: 'interes' }, 4: { modo: 'nuevo', tipo: 'intcap' }, 5: { modo: 'ref', tipo: 'interes' }, 6: { modo: 'ref', tipo: 'intcap' } };

    // ---------- lógica pura (se prueba en Node) ----------
    function aplicarTipo(st, tipo) {
        if (tipo === st.tipo) return st;
        const antes = st.tipo;
        st.tipo = tipo;
        st.pct = tipo === 'intcap' ? '20' : tipo === 'interes' ? '10' : '';
        if (tipo === 'interes') { st.frec = 's'; st.cap = ''; st.df = '' }
        else if (tipo === 'intcap') st.frec = st.frec === 'q' ? 'q' : 's';
        else if (antes !== 'fija') st.frec = 'd';
        if (tipo !== 'fija') { st.cuotas = ''; st.cuota = ''; st.total = '' }
        return st;
    }
    function nuevoEstado(p, ruta) {
        const st = { texto: '', modo: p && p.modo === 'ref' ? 'ref' : 'nuevo', tipo: '', tel: '', dir: '', ruta: ruta || '', zona: '', base: '', pct: '', frec: 'd', cuotas: '', cuota: '', total: '', cap: '', primera: '', df: '', recibi: '', entregado: '', ub: '', r1: '', r2: '', nota: '', jr: '', mas: false };
        return aplicarTipo(st, (p && p.tipo) || 'interes');
    }
    function aplicarPreset(st, p) { st.modo = p.modo === 'ref' ? 'ref' : 'nuevo'; aplicarTipo(st, p.tipo); return st }

    // Qué cliente es el que se escribió: nuevo, existente (una tarjeta) o ambiguo (varias). dp = { norm, splitCard }
    function resolverCliente(texto, clientes, dp) {
        const t = String(texto || '').trim();
        if (!t) return { tipo: 'vacio' };
        const p = dp.splitCard(t), nk = s => dp.norm(String(s)).replace(/\s+/g, ' ').trim(), nombre = nk(p.name);
        const grupo = clientes.filter(c => nk(c.name) === nombre);
        if (!grupo.length) return { tipo: 'nuevo', grupo };
        if (p.card) {
            const e = grupo.filter(c => c.card === p.card);
            return e.length === 1 ? { tipo: 'existente', c: e[0], grupo } : { tipo: 'ambiguo', grupo, motivo: 'Esa tarjeta no existe para ese cliente: escribe el nombre sin # o elige uno de la lista.' };
        }
        const sin = grupo.filter(c => !c.card); // el nombre sin número es la tarjeta sin número (si hay una sola)
        if (sin.length === 1) return { tipo: 'existente', c: sin[0], grupo };
        if (grupo.length === 1) return { tipo: 'existente', c: grupo[0], grupo };
        return { tipo: 'ambiguo', grupo, motivo: 'Ese nombre tiene varias tarjetas: elige una de la lista (' + grupo.map(c => c.name + (c.card ? ' (#' + c.card + ')' : '')).join(', ') + ').' };
    }
    function validarPrevio(st, r) {
        if (r.tipo === 'vacio') return 'Escribe el nombre del cliente.';
        if (r.tipo === 'ambiguo') return r.motivo || 'Ese nombre tiene varias tarjetas: elige una de la lista.';
        if (st.modo === 'ref' && !(r.tipo === 'existente' && r.ant)) return 'Para refinanciar elige un cliente con crédito abierto (o cambia la operación a «Nuevo»).';
        if (st.tipo === 'fija' && !(st.cuotas.trim() || (st.frec === 'd' && st.modo !== 'ref'))) return 'Escribe el número de cuotas.';
        return '';
    }
    const entStr = x => x > 0 ? fmt(x) : '0';
    // Valores que escribiría el usuario en el formulario actual (kind 'nue' o 'ref'; tipo '' = cuotas fijas).
    // dp = { cname }. pre = resultado de previa() (para el Entregado calculado del refinanciado).
    function camposLegacy(st, r, dp, pre) {
        const kind = st.modo === 'ref' ? 'ref' : 'nue', fija = st.tipo === 'fija', v = {};
        CLAVES.forEach(k => { v[k] = '' });
        v.n = r.tipo === 'nuevo' ? st.texto.trim() : r.c ? (kind === 'ref' ? dp.cname(r.c) : r.c.name) : '';
        if (r.tipo === 'nuevo') { v.tel = st.tel.trim(); v.dir = st.dir.trim() }
        if (kind === 'nue') { v.ub = st.ub.trim(); v.r1 = st.r1.trim(); v.r2 = st.r2.trim(); v.nota = st.nota.trim() }
        else { v.rc = st.recibi.trim(); v.jr = st.jr.trim(); v.en = st.entregado.trim() || (pre && pre.entregado != null ? entStr(pre.entregado) : '') }
        v.b = st.base.trim(); v.pc = st.primera.trim();
        if (fija) {
            const nc = st.cuotas.trim() || (st.frec === 'd' && kind === 'nue' ? '30' : '');
            v.p = nc ? nc + st.frec : '';
            v.i = st.pct.trim(); v.q = st.cuota.trim(); v.t = st.total.trim();
            if (st.frec === 'q') v.df = st.df.trim();
        } else {
            v.i = st.pct.trim();
            if (st.tipo === 'intcap') { v.fr = st.frec === 'q' ? 'q' : 's'; v.cap = st.cap.trim(); if (v.fr === 'q') v.df = st.df.trim() }
        }
        const manual = ['i', 'q', 't'].filter(k => v[k]);
        return { kind, tipo: fija ? '' : st.tipo, vals: v, manual };
    }
    // fab = { div(kind, tipo), input(div, clave, valor, manual) }: en el navegador crea elementos; en las pruebas, simulados
    function armarDiv(cl, fab) {
        const f = fab.div(cl.kind, cl.tipo);
        CLAVES.forEach(k => fab.input(f, k, cl.vals[k] || '', cl.manual.indexOf(k) >= 0));
        return f;
    }
    // Durante una llamada síncrona: los errores se juntan para mostrarlos en el formulario; solo se aceptan solas las preguntas
    // que el formulario ya responde («Ya existe…» y «¿Es correcto?»). Las demás siguen siendo diálogos reales.
    function conDialogos(g, fn, ruta) {
        const A = g.alert, C = g.confirm, P = g.prompt, errores = [];
        g.alert = m => { errores.push(String(m)) };
        g.confirm = m => { const t = String(m); return (/^Ya existe "/.test(t) || /¿Es correcto\?\s*$/.test(t)) ? true : C.call(g, m) };
        g.prompt = (m, d) => /^Ruta del cliente nuevo:/.test(String(m)) ? String(ruta || '') : P.call(g, m, d);
        try { fn() } finally { g.alert = A; g.confirm = C; g.prompt = P }
        return { errores };
    }
    // Vista previa. dp = { amt, date, interesInicial, primeraCuota, calendario, saldoAnterior, calcFija }
    function previa(st, r, dp) {
        const L = [], res = { L, entregado: null, calc: null };
        const base = dp.amt(st.base);
        if (!base) return res;
        if (st.tipo === 'fija') {
            let c = null; try { c = dp.calcFija(st, r) } catch (e) { }
            res.calc = c;
            if (c && c.t) { L.push(['Total a pagar', c.t]); if (c.q) L.push(['Cuota', c.q]); if (c.i !== '' && c.i != null) L.push(['Interés', c.i + '%']) }
        } else {
            const pct = num(st.pct);
            if (pct > 0) {
                const frecuencia = st.tipo === 'interes' || st.frec !== 'q' ? 'semanal' : 'quincenal';
                const ic = dp.interesInicial({ tipo: st.tipo, base: base.m, pct, frecuencia });
                if (ic > 0) {
                    L.push(['Interés por cuota', fmt(ic / 100)]);
                    try {
                        const fijos = dias(st.df), modo = frecuencia === 'quincenal' && fijos.length ? 'fijas' : 'cada15';
                        const primera = st.primera.trim() || dp.primeraCuota(dp.date, frecuencia, modo, fijos);
                        const cuotas = dp.calendario({ tipo: st.tipo, frecuencia, modo, diasFijos: fijos, base: base.m, pct, primera, capCuota: 0, pagos: [], reagendas: [], recalculos: [] }, dp.date);
                        L.push(['Primeras cuotas', cuotas.slice(0, 4).map(q => q.fecha).join(', ')]);
                    } catch (e) { }
                    if (st.tipo === 'intcap' && num(st.cap) > 0) L.push(['Capital pactado por cuota', fmt(num(st.cap))]);
                }
            }
        }
        let hecho = false;
        if (st.modo === 'ref' && r && r.ant) {
            try {
                const saldo = dp.saldoAnterior(r.ant), rc = dp.amt(st.recibi), rcm = rc ? rc.m : 0;
                const deuda = r2(saldo - rcm), calc = r2(base.m - deuda);
                L.push(['Deuda anterior', fmt(saldo)]);
                if (rcm) L.push(['− Recibí', fmt(rcm)]);
                L.push(['Deuda a cancelar', fmt(deuda), deuda < 0]);
                L.push(['Entregado al cliente', fmt(calc), calc < 0]);
                res.entregado = calc; hecho = true;
            } catch (e) { }
        }
        if (!hecho) L.push(['Entregado al cliente', fmt(base.m)]);
        return res;
    }
    function htmlPrev(pre) {
        if (!pre || !pre.L.length) return '';
        return '<div style="margin-top:8px;padding:6px 8px;background:var(--bg);border-radius:6px">' + pre.L.map(l =>
            '<div style="display:flex;justify-content:space-between;gap:8px"><span class="mut">' + esc(l[0]) + '</span><b' + (l[2] ? ' style="color:#d6453d"' : '') + '>' + esc(l[1]) + '</b></div>').join('') + '</div>';
    }

    if (enNode) { module.exports = { PRESET, aplicarTipo, nuevoEstado, aplicarPreset, resolverCliente, validarPrevio, camposLegacy, armarDiv, conDialogos, previa, htmlPrev }; return }
    if (!root.document || !root.Creditos || !root.Interes || !root.Motor || typeof saveForm !== 'function' || typeof calc !== 'function') return console.warn('credito-form.js: falta cargar los módulos de créditos antes');

    // ---------- pantalla ----------
    let st = null, dirty = false;
    const dlg = document.createElement('dialog');
    dlg.style.cssText = 'background:var(--card);color:var(--fg);border:1px solid var(--bd);border-radius:8px;max-width:520px;width:96%;max-height:92vh;overflow:auto;padding:12px';
    document.body.appendChild(dlg);
    // Con el formulario abierto, nube.js pausa la sincronización (editando() mira .f); este div no se ve ni recibe eventos
    const pausa = document.createElement('div'); pausa.className = 'f'; pausa.style.display = 'none';
    const fab = {
        div(kind, tipo) { const f = document.createElement('div'); f.dataset.kind = kind; if (tipo) f.dataset.tipo = tipo; return f },
        input(f, k, v, m) { const i = document.createElement('input'); i.dataset.k = k; i.value = v; if (m) i.dataset.m = '1'; f.appendChild(i) }
    };
    const abiertoDe = c => {
        const l = Creditos.delCliente(c.id).filter(x => x.desde <= date || x.inicio <= date);
        for (let i = l.length - 1; i >= 0; i--) if (!Creditos.situacion(l[i], date).cerrado) return l[i];
        return null;
    };
    const deps = () => ({
        amt, norm, splitCard, cname, date,
        interesInicial: cr => Interes.interesInicial(cr),
        primeraCuota: (a, b, c, d) => Motor.primeraCuota(a, b, c, d),
        calendario: (cr, h) => Interes.calendario(cr, h),
        saldoAnterior: ant => ant.motor.tipo ? Interes.cancelarMonto(ant.motor, date) : Creditos.situacion(ant, date).saldo,
        calcFija: (s, r) => { // el mismo calc de siempre, sobre un formulario oculto
            const f = armarDiv(camposLegacy(s, r || { tipo: 'vacio' }, { cname }, null), fab);
            calc(f);
            const g = k => f.querySelector('[data-k=' + k + ']').value;
            return { i: g('i'), q: g('q'), t: g('t') };
        }
    });
    function resolver() {
        const r = resolverCliente(st.texto, S.clients, { norm, splitCard });
        if (r.tipo === 'existente' && r.c) { try { r.ant = abiertoDe(r.c) } catch (e) { r.ant = null } }
        return r;
    }
    const setErr = m => { const e = dlg.querySelector('[data-uc-r=err]'); if (e) e.textContent = m || '' };

    const campo = (k, label, ph, o) => { o = o || {}; return '<label class="mut" style="display:block">' + label + '<input data-uc="' + k + '" type="' + (o.type || 'text') + '" value="' + esc(st[k]) + '"' + (o.list ? ' list="' + o.list + '"' : '') + (ph ? ' placeholder="' + esc(ph) + '"' : '') + ' autocomplete="off" inputmode="' + (o.im || 'text') + '" style="width:100%;font-size:16px;min-height:44px"></label>' };
    const selec = (k, label, ops) => '<label class="mut" style="display:block">' + label + '<select data-uc="' + k + '" data-full="1" style="width:100%;font-size:16px;min-height:44px">' + ops.map(o => '<option value="' + esc(o[0]) + '"' + (st[k] === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';

    function htmlDep(r, dp) {
        const ref = st.modo === 'ref', fija = st.tipo === 'fija', q = st.frec === 'q';
        let h = '';
        if (r.tipo === 'nuevo') h += '<div class="mut" style="margin-top:6px">Cliente nuevo: teléfono, dirección y ruta son obligatorios.</div><div class="grid" style="margin-top:6px">' + campo('tel', 'Teléfono *', '', { im: 'tel' }) + campo('dir', 'Dirección *') + campo('ruta', 'Ruta *', '', { list: 'uc-rutas' }) + campo('zona', 'Zona (opcional)', '', { list: 'uc-zonas' }) + '</div>';
        else if (r.tipo === 'existente') h += '<div class="mut" style="margin-top:6px">Cliente existente: ' + esc(cname(r.c)) + (r.c.route ? ' · ' + esc(r.c.route) : '') + (r.ant ? ' · con crédito abierto' : ' · sin crédito abierto') + '</div>';
        else if (r.tipo === 'ambiguo') h += '<div style="margin-top:6px;color:#c27a00">' + esc(r.motivo) + '</div>';
        let etiqueta = 'Refinanciar';
        if (r.ant) { try { etiqueta += ': ' + (r.ant.motor.tipo ? TIPOS[r.ant.motor.tipo] : 'Cuotas fijas') + ' · deuda ' + fmt(dp.saldoAnterior(r.ant)) } catch (e) { } }
        h += '<div style="margin-top:8px">' + selec('modo', 'Operación', [['nuevo', 'Nuevo' + (r.tipo === 'existente' ? ' adicional (se suma a sus créditos)' : '')], ['ref', etiqueta]]) + '</div>';
        h += '<div class="row" style="margin-top:8px"><b class="mut" style="width:100%">Tipo de crédito</b>' + ['interes', 'intcap', 'fija'].map(k => '<button type="button" data-uc="tipo" data-v="' + k + '" class="' + (st.tipo === k ? '' : 'g') + '" style="flex:1;min-height:44px">' + TIPOS[k] + '</button>').join('') + '</div>';
        h += '<div class="grid" style="margin-top:8px">' + campo('base', 'Monto prestado *', '5000 · s5000 · 3000 s2000');
        if (st.tipo === 'interes') h += campo('pct', 'Interés % por semana *', '10', { im: 'decimal' });
        else if (st.tipo === 'intcap') h += campo('pct', 'Interés % por MES *', '20', { im: 'decimal' }) + selec('frec', 'Frecuencia', [['s', 'Semanal'], ['q', 'Quincenal']]) + campo('cap', 'Capital pactado por cuota *', '', { im: 'decimal' });
        else h += selec('frec', 'Frecuencia', [['d', 'Diaria'], ['s', 'Semanal'], ['q', 'Quincenal']]) + campo('cuotas', 'Número de cuotas' + (ref ? ' *' : ''), st.frec === 'd' && !ref ? '30' : '', { im: 'numeric' }) + campo('pct', 'Interés % (opcional)', '', { im: 'decimal' }) + campo('cuota', 'Cuota (opcional)', '', { im: 'decimal' }) + campo('total', 'Total deuda (opcional)', '', { im: 'decimal' });
        if (ref) h += campo('recibi', 'Recibí (reduce la deuda anterior)', '5 · s3 · 5 s3') + campo('entregado', 'Entregado (vacío = calculado)', '');
        h += '</div>';
        h += '<details data-uc-d="mas"' + (st.mas ? ' open' : '') + ' style="margin-top:8px"><summary class="mut">Más datos</summary><div class="grid" style="margin-top:6px">' + campo('primera', 'Primera cuota (vacío = automática)', '', { type: 'date' });
        if ((fija || st.tipo === 'intcap') && q) h += campo('df', 'Quincena fija: 15,30 (vacío = cada 15)');
        if (!ref) h += campo('ub', 'Ubicación') + campo('r1', 'Referencia #1: tel - nombre, parentesco') + campo('r2', 'Referencia #2') + campo('nota', 'Nota');
        else h += campo('jr', 'Justificación del refinanciado (opcional)');
        return h + '</div></details>';
    }
    function pintarDep() {
        const host = dlg.querySelector('[data-uc-r=dep]'); if (!host) return;
        try { host.innerHTML = htmlDep(resolver(), deps()) } catch (e) { host.textContent = 'No se pudo mostrar el formulario: ' + e.message; console.warn('credito-form.js:', e) }
    }
    function pintarPrev() {
        const host = dlg.querySelector('[data-uc-r=prev]'); if (!host) return;
        try {
            const pre = previa(st, resolver(), deps());
            host.innerHTML = htmlPrev(pre);
            const ph = (k, v) => { const i = dlg.querySelector('[data-uc=' + k + ']'); if (i && !st[k].trim()) i.placeholder = v == null ? '' : String(v) };
            if (st.tipo === 'fija' && pre.calc) { ph('pct', pre.calc.i); ph('cuota', pre.calc.q); ph('total', pre.calc.t) }
            if (st.modo === 'ref') ph('entregado', pre.entregado != null ? entStr(pre.entregado) : '');
        } catch (e) { host.innerHTML = ''; console.warn('credito-form.js:', e) }
    }
    function construir() {
        const rutas = [...new Set(S.clients.map(c => c.route).filter(Boolean))].sort(), zonas = [...new Set(S.clients.map(c => c.zona).filter(Boolean))].sort();
        dlg.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Crédito</h3><button type="button" class="g" data-uc="cerrar" aria-label="Cerrar" style="min-height:44px;min-width:44px">✕</button></div>' +
            '<label class="mut" style="display:block;margin-top:8px">Cliente (escribe el nombre; si ya existe se usa)<input data-uc="texto" value="' + esc(st.texto) + '" list="cl" autocomplete="off" style="width:100%;font-size:16px;min-height:44px"></label>' +
            '<div data-uc-r="dep"></div><div data-uc-r="prev"></div><div data-uc-r="err" style="margin-top:8px;color:#d6453d;white-space:pre-wrap"></div>' +
            '<button type="button" data-uc="guardar" style="width:100%;min-height:48px;font-size:17px;margin-top:8px">Guardar crédito</button>' +
            '<datalist id="uc-rutas">' + rutas.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist><datalist id="uc-zonas">' + zonas.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>';
        pintarDep(); pintarPrev();
    }
    function abrir(p) {
        try {
            if (dlg.open) { aplicarPreset(st, p); dirty = true; setErr(''); pintarDep(); pintarPrev(); return }
            const h = document.getElementById('ruta');
            st = nuevoEstado(p, h ? h.value : ''); dirty = false;
            construir();
            document.body.appendChild(pausa);
            dlg.showModal();
            const i = dlg.querySelector('[data-uc=texto]'); if (i) i.focus();
        } catch (e) { pausa.remove(); console.warn('credito-form.js:', e); alert('No se pudo abrir el formulario de crédito: ' + e.message) }
    }
    function guardar() {
        setErr('');
        const r = resolver(), dp = deps(), e0 = validarPrevio(st, r);
        if (e0) return setErr(e0);
        let pre = null; try { pre = previa(st, r, dp) } catch (e) { }
        const cl = camposLegacy(st, r, dp, pre), f = armarDiv(cl, fab);
        if (!cl.tipo) { try { calc(f) } catch (e) { } }   // cuota y total de las cuotas fijas: el calc de siempre
        const antes = new Set(S.clients.map(c => c.id)), sel = document.getElementById('ruta'), hdr = sel.value, nuevoCli = r.tipo === 'nuevo', ruta = st.ruta.trim();
        let res = { errores: [] };
        try {
            if (nuevoCli) sel.value = ruta; // un cliente nuevo toma la ruta del filtro de arriba: aquí manda la del formulario
            res = conDialogos(root, () => saveForm(f), ruta);
        } catch (e) { res.errores.push('Error: ' + e.message) }
        finally { if (nuevoCli) sel.value = hdr }
        if (!f.classList.contains('hide')) return setErr(res.errores.join('\n') || 'No se guardó: revisa los datos.');
        if (nuevoCli && st.zona.trim()) {
            const c = S.clients.find(x => !antes.has(x.id));
            if (c) c.zona = st.zona.trim().replace(/\s+/g, ' ');
        }
        dirty = false; dlg.close(); render();
    }

    dlg.addEventListener('input', ev => {
        const t = ev.target, k = t.dataset && t.dataset.uc;
        if (!k || t.tagName === 'SELECT' || typeof st[k] !== 'string') return;
        st[k] = t.value; dirty = true; setErr('');
        if (k === 'texto') pintarDep();
        pintarPrev();
    });
    dlg.addEventListener('change', ev => {
        const t = ev.target; if (!t.dataset || t.dataset.full !== '1') return;
        st[t.dataset.uc] = t.value; dirty = true; setErr('');
        pintarDep(); pintarPrev();
    });
    dlg.addEventListener('click', ev => {
        const b = ev.target.closest ? ev.target.closest('[data-uc]') : null;
        if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
        const a = b.dataset.uc;
        if (a === 'tipo') { aplicarTipo(st, b.dataset.v); dirty = true; setErr(''); pintarDep(); pintarPrev() }
        else if (a === 'cerrar') { if (!dirty || confirm('Se descartará lo escrito. ¿Seguir?')) dlg.close() }
        else if (a === 'guardar') guardar();
    });
    dlg.addEventListener('toggle', ev => { const d = ev.target; if (d && d.dataset && d.dataset.ucD === 'mas') st.mas = d.open }, true);
    dlg.addEventListener('cancel', ev => { if (dirty && !confirm('Se descartará lo escrito. ¿Seguir?')) ev.preventDefault() });
    dlg.addEventListener('close', () => { pausa.remove(); dirty = false });

    // Alt+1…6: mismo significado de siempre, ahora abren este formulario (captura: corre antes que los atajos viejos)
    root.addEventListener('keydown', ev => {
        if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
        const m = /^Digit([1-6])$/.exec(ev.code || ''); if (!m) return;
        ev.preventDefault(); ev.stopImmediatePropagation();
        abrir(PRESET[m[1]]);
    }, true);

    // Un solo botón en lugar de los 6 (se esconden, no se borran: editar un registro sigue usando sus formularios)
    try {
        ['bref', 'bnue'].forEach(id => { const b = document.getElementById(id); if (b) b.classList.add('hide') });
        document.querySelectorAll('button').forEach(b => { if (/^(\+ Solo interés|\+ Interés \+ capital|↻ Refinanciar a)/.test((b.textContent || '').trim())) b.classList.add('hide') });
        const b0 = document.getElementById('bref'), sec = document.createElement('section');
        sec.innerHTML = '<h3>Crédito <span class="mut">(nuevo o refinanciado)</span></h3><button type="button" id="uc-abrir">+ Crédito</button>' +
            (root.matchMedia && root.matchMedia('(pointer:fine)').matches ? ' <span class="mut">Alt+1 Ref. fijas · Alt+2 Nuevo fijas · Alt+3 Nuevo solo interés · Alt+4 Nuevo int.+cap. · Alt+5 Ref. a solo interés · Alt+6 Ref. a int.+cap.</span>' : '');
        const dest = b0 && b0.closest('section'); if (dest) dest.before(sec); else document.querySelector('main').prepend(sec);
        sec.querySelector('#uc-abrir').onclick = () => abrir({ modo: 'nuevo', tipo: 'interes' });
    } catch (e) { console.warn('credito-form.js:', e) }
})(this);