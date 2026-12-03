// Fase 3: lista del día. Se carga después de motor.js y creditos.js.
(function () {
    S.reagendas = S.reagendas || []; S.zonas = S.zonas || {};
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const hoyReal = () => new Date().toLocaleDateString('en-CA');
    const attr = x => esc(x).replace(/"/g, '&quot;');
    const nk = x => norm(String(x)).replace(/\s+/g, ' ').trim();
    const corta = f => f.slice(8) + '/' + f.slice(5, 7);
    const diaSem = f => DS[new Date(f + 'T12:00:00').getDay()].toLowerCase();
    const nombre = c => c.name + (c.card ? ' #' + c.card : '');
    const vacio = { base: '', e: [], ref: [], nue: [], gas: [] };
    const MOTIVOS = ['No tenía dinero', 'No estaba', 'No contestó', 'Enfermo', 'Viaje', 'No se visitó', 'Otro'];
    const RESULTADOS = ['no dio', 'no está', 'no contestó', 'no fui', 'enfermo'];
    const marcados = new Set(); let organizar = false, conFaltan = true, fechaVista = '';

    // ---------- qué sale en el día ----------
    function filas() {
        const d = S.days[date] || vacio, ruta = $('#ruta').value, con = Creditos.conCredito(), out = [];
        S.clients.forEach(c => {
            if (ruta && c.route !== ruta) return;
            const pago = d.e.find(x => x.id === c.id);
            const es_ = o => o.cr ? o.cr.cli === c.id : nk(o.n) === nk(cname(c));
            const ref = d.ref.find(es_), nue = d.nue.find(es_);
            let ag = null, credito = null, error = '', hoyReag = [], sinDatos = false;
            if (con.has(c.id)) {
                try {
                    const l = Creditos.delCliente(c.id).filter(x => x.inicio <= date);
                    sinDatos = !l.length && !c.inactivo;
                    l.forEach(x => {
                        const a = Creditos.motor(x.motor).agenda(x.motor, date, hoyReal());
                        if (a) { ag = a; credito = x }
                        const r = x.motor.reagendas.filter(r => r.fecha === date);
                        if (r.length) { hoyReag = r; credito = credito || x }
                    })
                } catch (e) { error = e.message } // un error nunca oculta al cliente
            } else sinDatos = !c.inactivo;
            if (ag || hoyReag.length || sinDatos || pago || ref || nue || error) out.push({ c, d, pago, ref, nue, ag, credito, hoyReag, sinDatos, error })
        });
        return out
    }
    function texto(f) {
        const p = [], x = f.pago, manual = (f.d.res || {})[f.c.id];
        const plata = (e, s) => [e ? n(e) : '', s ? `(sinpe ${n(s)})` : ''].filter(Boolean).join(' ');
        let listo = false;
        if (f.ref) { const z = f.ref.rc && es(f.ref.rc); p.push('ref.' + (z ? ' ' + plata(z.e, z.s) : '')); listo = true }
        if (f.nue) { p.push('New. ' + n(f.nue.b.m)); listo = true }
        if (x && x.k === 'p') { const rp = Creditos.reparto(f.c.id, date); p.push(plata(x.e, x.s) + ((x.c || (rp && rp.cancelo)) ? ' (Canceló)' : '')); listo = true }
        if (!listo) {
            if (f.hoyReag.length) { const r = f.hoyReag[f.hoyReag.length - 1]; p.push(`(${r.tipo} ${diaSem(r.nueva)} ${corta(r.nueva)})`); listo = true }
            else if (manual) { p.push(`(${manual})`); listo = true }
            else if (x && x.k === 'x') { p.push('(no dio)'); listo = true }
            else {
                if (x && x.k === 'a') p.push('(Andrés)');
                const a = f.ag;
                if (a && a.atrasadas) p.push(`(debe ${a.debe} ${a.debe === 1 ? 'cuota' : 'cuotas'} · desde ${corta(a.desde)})`);
                else if (a && a.plazoVencido) p.push('(plazo vencido)');
                else if (a && a.adelantado) p.push('(adelantado)')
            }
        }
        return { listo, linea: `- [${listo ? 'x' : ' '}] ${nombre(f.c)}${p.length ? ' ' + p.join(' ') : ''}` }
    }
    const ordenar = (a, b) => (a.c.orden ?? 1e9) - (b.c.orden ?? 1e9) || a.c.name.localeCompare(b.c.name);
    function grupos(l) {
        const rutas = [...new Set(l.map(f => f.c.route || ''))].sort(), out = [], todas = !$('#ruta').value;
        rutas.forEach(r => {
            const de = l.filter(f => (f.c.route || '') === r && !f.sinDatos);
            const zs = [...new Set([...(S.zonas[r] || []), ...de.map(f => f.c.zona).filter(Boolean).sort()])];
            [...zs, ''].forEach(z => {
                const fs = de.filter(f => (f.c.zona || '') === z).sort(ordenar);
                if (fs.length) out.push({ ruta: r, zona: z, titulo: (todas ? (r || 'Sin ruta') + ' · ' : '') + (z || 'Sin ubicar'), filas: fs })
            })
        });
        const sin = l.filter(f => f.sinDatos).sort(ordenar);
        if (sin.length) out.push({ sinDatos: true, titulo: 'Faltan datos', filas: sin });
        return out
    }
    function whatsapp(gs) {
        const d = S.days[date] || vacio, L = [fecha(), '', `Base: ${n(parseFloat(d.base) || 0)}`, ''];
        gs.filter(g => conFaltan || !g.sinDatos).forEach(g => L.push(`— ${g.titulo} —`, ...g.filas.map(f => texto(f).linea), ''));
        if (d.gas.length) L.push('— gastos —', ...d.gas.map(x => `${x.t} ${n(x.m)}`));
        return L.join('\n').trim()
    }

    // ---------- pantalla ----------
    const btn = document.createElement('button'); btn.dataset.t = 'lis'; btn.textContent = 'Lista del día';
    document.querySelector('nav').appendChild(btn);
    const tab = document.createElement('div'); tab.id = 'lis'; tab.className = 'tab hide';
    tab.innerHTML = `<section><div class="row"><b id="lres" style="flex:1"></b><button class="g" data-l="org"></button><button data-l="varios"></button></div></section>
    <section id="lform" class="hide"></section><section id="lfilas"></section>
    <section><label><input type="checkbox" id="lfal" checked> Incluir "Faltan datos" en el texto</label><textarea id="ltxt" rows="18" readonly></textarea><button data-l="copiar">Copiar lista</button></section>
    <datalist id="lzonas"></datalist>`;
    document.querySelector('main').appendChild(tab);

    const pendientes = f => f.ag && f.credito && f.credito.motor.frecuencia !== 'diario' && date <= hoyReal() && !(f.pago && f.pago.k === 'p') ? f.ag.pendientes : [];
    function pintar() {
        if (tab.classList.contains('hide')) return;
        const vista = date + '|' + $('#ruta').value;
        if (vista !== fechaVista) { marcados.clear(); $('#lform').classList.add('hide'); fechaVista = vista }
        const l = filas(), gs = grupos(l), domingo = new Date(date + 'T12:00:00').getDay() === 0;
        const faltan = l.filter(f => !texto(f).listo).length;
        $('#lres').textContent = `${fecha()} · ${l.length} en lista · ${faltan} sin resultado${domingo ? ' · domingo: no se cobra' : ''}${date > hoyReal() ? ' · vista futura' : ''}`;
        tab.querySelector('[data-l=org]').textContent = organizar ? 'Terminar de organizar' : 'Organizar zonas';
        [...marcados].forEach(id => { if (!l.some(f => f.c.id === id && pendientes(f).length)) marcados.delete(id) });
        const v = tab.querySelector('[data-l=varios]'); v.textContent = `Reagendar marcados (${marcados.size})`; v.classList.toggle('hide', !marcados.size);
        $('#lzonas').innerHTML = [...new Set(S.clients.map(c => c.zona).filter(Boolean))].map(z => `<option value="${attr(z)}">`).join('');
        $('#lfilas').innerHTML = gs.map((g, gi) => `<div class="row" style="margin-top:10px"><h3 style="margin:0">— ${esc(g.titulo)} —</h3>${organizar && g.zona ? `<button class="g" data-l="zsube" data-g="${gi}">▲</button><button class="g" data-l="zbaja" data-g="${gi}">▼</button>` : ''}</div>` + g.filas.map((f, fi) => {
            const id = f.c.id, t = texto(f), pend = pendientes(f), manual = (f.d.res || {})[id] || '';
            if (organizar) return `<div class="row" style="margin:4px 0"><span style="flex:1;min-width:130px">${esc(nombre(f.c))}</span>${g.sinDatos ? '' : `<input data-zona="${id}" list="lzonas" placeholder="zona" value="${attr(f.c.zona || '')}" size="12"><button class="g" data-l="sube" data-g="${gi}" data-f="${fi}">▲</button><button class="g" data-l="baja" data-g="${gi}" data-f="${fi}">▼</button>`}</div>`;
            const opciones = manual && !RESULTADOS.includes(manual) ? [...RESULTADOS, manual] : RESULTADOS;
            return `<div class="row" style="margin:4px 0;padding-bottom:4px;border-bottom:1px solid var(--bd)">${pend.length ? `<input type="checkbox" data-m="${id}" ${marcados.has(id) ? 'checked' : ''}>` : ''}<span style="flex:1;min-width:200px">${esc(t.linea.slice(2))}${f.ag && f.ag.resto ? ` <span class="mut">resto ${n(f.ag.resto)}</span>` : ''}${f.error ? ` <b>⚠️ ${esc(f.error)}</b>` : ''}</span>
            ${f.pago && f.pago.k === 'p' ? '' : `<select data-res="${id}"><option value="">resultado...</option>${opciones.map(o => `<option ${o === manual ? 'selected' : ''}>${esc(o)}</option>`).join('')}<option value="__otro">otro...</option></select>`}
            <button class="g" data-l="reg" data-id="${id}">Registrar</button>${pend.length ? `<button class="g" data-l="uno" data-id="${id}">Reagendar</button>` : ''}${f.hoyReag.length ? `<button class="g" data-l="deshacer" data-id="${id}">Deshacer reagenda</button>` : ''}</div>`
        }).join('')).join('') || '<div class="mut">No hay clientes para este día.</div>';
        $('#ltxt').value = whatsapp(gs)
    }

    // ---------- reagendar ----------
    function formulario(ids) {
        const l = filas().filter(f => ids.includes(f.c.id) && pendientes(f).length); if (!l.length) return;
        const el = $('#lform'), uno = l.length === 1; el.dataset.ids = l.map(f => f.c.id).join(); el.classList.remove('hide');
        el.innerHTML = `<h3>Reagendar: ${l.map(f => esc(nombre(f.c))).join(', ')}</h3>
        ${uno ? `<div>Cuotas a mover: ${pendientes(l[0]).map((q, i, a) => `<label><input type="checkbox" data-q="${q.n}" ${i === a.length - 1 ? 'checked' : ''}> cuota ${q.n} del ${corta(q.fecha)}</label>`).join('')}</div>` : '<div class="mut">De cada cliente se mueve solo su cuota pendiente más reciente.</div>'}
        <div class="grid"><label class="mut">Motivo<select name="motivo" style="width:100%"><option value="">Elegir...</option>${MOTIVOS.map(m => `<option>${m}</option>`).join('')}</select></label>
        <label class="mut">Otro motivo<input name="otro" style="width:100%"></label>
        <label class="mut">Tipo de nota<select name="tipo" style="width:100%"><option>compromiso de pago</option><option>plazo de pago</option><option>prórroga</option></select></label>
        <label class="mut">Nueva fecha<input type="date" name="nueva" style="width:100%"></label></div>
        <button data-l="guardar">Guardar reagenda</button> <button class="g" data-l="cerrar">Cancelar</button>`;
        el.scrollIntoView()
    }
    function guardar() {
        const el = $('#lform'), v = x => el.querySelector(`[name=${x}]`).value.trim();
        const motivo = v('motivo') === 'Otro' ? v('otro') : v('motivo'), nueva = v('nueva'), tipo = v('tipo');
        if (!motivo || !nueva) return alert('Elige el motivo (si es "Otro", escríbelo) y la nueva fecha');
        const ids = el.dataset.ids.split(','), l = filas().filter(f => ids.includes(f.c.id) && pendientes(f).length);
        const plan = [];
        l.forEach(f => {
            const pend = pendientes(f);
            const ns = l.length === 1 && ids.length === 1 ? [...el.querySelectorAll('[data-q]:checked')].map(x => +x.dataset.q) : [pend[pend.length - 1].n];
            ns.forEach(num => plan.push({ f, num, quedan: pend.length - ns.length }))
        });
        if (!plan.length) return alert('Marca al menos una cuota');
        const listas = [], segunda = [], errores = [];
        const probar = (p, motivo2) => {
            const r = Creditos.motor(p.f.credito.motor).reagendar(p.f.credito.motor, { fecha: date, n: p.num, nueva, tipo, motivo, motivo2 });
            listas.push({ p, r: { ...r, id: uid(), credito: p.f.credito.id, cli: p.f.c.id } })
        };
        plan.forEach(p => { try { probar(p) } catch (e) { e.requiereSegunda ? segunda.push(p) : errores.push(`${nombre(p.f.c)}: ${e.message}`) } });
        if (errores.length) return alert('No se guardó nada:\n' + errores.join('\n'));
        if (segunda.length) {
            const m2 = (prompt(`La fecha alcanza o pasa la próxima cuota de: ${[...new Set(segunda.map(p => nombre(p.f.c)))].join(', ')}.\nEscribe la segunda justificación:`) || '').trim();
            if (!m2) return alert('No se guardó nada: falta la segunda justificación');
            segunda.forEach(p => probar(p, m2))
        }
        const siguen = [...new Set(listas.filter(x => x.p.quedan > 0).map(x => nombre(x.p.f.c)))];
        if (!confirm(`Mover ${listas.length} cuota(s) al ${diaSem(nueva)} ${corta(nueva)}.${siguen.length ? `\n\nSeguirán saliendo porque deben otras cuotas: ${siguen.join(', ')}` : ''}\n\n¿Guardar?`)) return;
        listas.forEach(x => S.reagendas.push(x.r));
        marcados.clear(); el.classList.add('hide'); render()
    }

    // ---------- orden y zonas ----------
    function mover(g, i, paso) {
        const j = i + paso; if (j < 0 || j >= g.filas.length) return;
        // Se reordena el grupo completo guardado, incluidos los que hoy no salen
        const todos = S.clients.filter(c => (c.route || '') === g.ruta && (c.zona || '') === g.zona).map(c => ({ c })).sort(ordenar).map(x => x.c);
        const a = g.filas[i].c, b = g.filas[j].c;
        todos.splice(todos.indexOf(a), 1); todos.splice(todos.indexOf(b) + (paso > 0 ? 1 : 0), 0, a);
        todos.forEach((c, k) => c.orden = k); render()
    }
    function moverZona(g, paso, gs) {
        const hermanas = gs.filter(x => !x.sinDatos && x.ruta === g.ruta && x.zona).map(x => x.zona);
        const otra = hermanas[hermanas.indexOf(g.zona) + paso]; if (!otra) return;
        const zs = [...new Set([...(S.zonas[g.ruta] || []), ...hermanas, ...S.clients.filter(c => (c.route || '') === g.ruta && c.zona).map(c => c.zona)])];
        const a = zs.indexOf(g.zona), b = zs.indexOf(otra);[zs[a], zs[b]] = [zs[b], zs[a]]; S.zonas[g.ruta] = zs; render()
    }

    tab.addEventListener('click', ev => {
        const a = ev.target.dataset.l; if (!a) return;
        const { id, g, f } = ev.target.dataset, gs = grupos(filas());
        if (a === 'org') { organizar = !organizar; pintar() }
        if (a === 'sube' || a === 'baja') mover(gs[g], +f, a === 'sube' ? -1 : 1);
        if (a === 'zsube' || a === 'zbaja') moverZona(gs[g], a === 'zsube' ? -1 : 1, gs);
        if (a === 'uno') formulario([id]);
        if (a === 'varios') formulario([...marcados]);
        if (a === 'guardar') guardar();
        if (a === 'cerrar') $('#lform').classList.add('hide');
        if (a === 'deshacer' && confirm('¿Deshacer las reagendas ingresadas este día para este cliente? Su nota también se quita.')) { S.reagendas = S.reagendas.filter(r => !(r.cli === id && r.fecha === date)); render() }
        if (a === 'reg') { const c = S.clients.find(x => x.id === id); document.querySelector('nav [data-t=liq]').click(); $('#in').value = nombre(c) + ' '; idx = 0; sug(); $('#in').focus() }
        if (a === 'copiar') { $('#ltxt').select(); document.execCommand('copy'); ev.target.textContent = '¡Copiado!'; setTimeout(() => ev.target.textContent = 'Copiar lista', 1200) }
    });
    tab.addEventListener('change', ev => {
        const t = ev.target;
        if (t.id === 'lfal') { conFaltan = t.checked; pintar() }
        if (t.dataset.m) { t.checked ? marcados.add(t.dataset.m) : marcados.delete(t.dataset.m); pintar() }
        if (t.dataset.zona) { const c = S.clients.find(x => x.id === t.dataset.zona); c.zona = t.value.trim().replace(/\s+/g, ' '); delete c.orden; render() }
        if (t.dataset.res) {
            let v = t.value; if (v === '__otro') v = (prompt('Resultado (ej.: viernes):') || '').trim();
            const d = day(); d.res = d.res || {}; v ? d.res[t.dataset.res] = v : delete d.res[t.dataset.res]; render()
        }
    });
    btn.addEventListener('click', () => setTimeout(pintar));

    // ---------- notas automáticas en el reporte ----------
    function notasDelDia() {
        const vivos = new Set(), out = [];
        S.reagendas.filter(r => r.fecha === date).forEach(r => {
            const c = S.clients.find(x => x.id === r.cli); if (!c) return;
            try { if (!Creditos.delCliente(c.id).some(x => x.id === r.credito)) return } catch (e) { }
            const t = Motor.nota(nombre(c), r); if (!vivos.has(t)) { vivos.add(t); out.push(t) }
        });
        return out
    }
    const repOriginal = rep;
    rep = function () {
        const d = day(), manual = d.notas;
        d.notas = [manual, ...notasDelDia()].join('\n');
        try { return repOriginal() } finally { d.notas = manual }
    };

    // "Mover día" también mueve las reagendas ingresadas ese día
    const moverDia = $('#mv').onclick;
    $('#mv').onclick = function (e) {
        const antes = date; moverDia.call(this, e);
        if (date !== antes) { S.reagendas.forEach(r => { if (r.fecha === antes) r.fecha = date }); render() }
    };

    window.Lista = { filas, texto };
    const renderOriginal = render;
    render = function () { S.reagendas = S.reagendas || []; S.zonas = S.zonas || {}; renderOriginal(); pintar() };
    render()
})();