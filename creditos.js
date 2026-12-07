// Fase 2: créditos. Se carga después del script del HTML y de motor.js.
// Los créditos salen del historial: S.altas (clientes existentes) y los formularios Nuevo / Refinanciado.
(function () {
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const sumar = (f, d) => { const x = new Date(f + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10) };
    const nk = s => norm(String(s)).replace(/\s+/g, ' ').trim();
    const partes = t => { t = String(t).trim().replace(/\s+/g, ' '); const m = t.match(/\s*(?:\(#([123])\)|#([123]))$/); return m ? { name: t.slice(0, m.index).trim(), card: m[1] || m[2] } : { name: t, card: '' } };
    const num = x => Number(String(x).trim().replace(',', '.'));
    const r2 = x => Math.round(x * 100) / 100;
    const FREC = { d: 'diario', s: 'semanal', q: 'quincenal' };
    const dias = t => String(t || '').split(/[^0-9]+/).filter(Boolean).map(Number);
    const diasOk = l => l.every(d => d >= 1 && d <= 31);
    const esFecha = f => /^\d{4}-\d\d-\d\d$/.test(f) && !isNaN(new Date(f + 'T12:00:00Z')) && sumar(f, 0) === f;
    const domingo = f => new Date(f + 'T12:00:00Z').getUTCDay() === 0;
    const MT = m => m.tipo ? window.Interes : Motor; // créditos de interés usan Interes; los demás, Motor

    // Respaldo único antes de tocar los datos
    try { if (!localStorage.liq_antes_creditos && localStorage.liq) localStorage.liq_antes_creditos = localStorage.liq } catch (e) { alert('No se pudo crear el respaldo interno. Usa "Exportar" antes de continuar.') }
    S.altas = S.altas || [];

    // ---------- créditos derivados del historial ----------
    function delCliente(id, omitir) {
        const l = S.altas.filter(a => a.cli === id).map(a => ({ id: a.id, tipo: 'existente', inicio: a.desde, desde: a.desde, datos: a }));
        Object.keys(S.days).forEach(k => ['nue', 'ref'].forEach(t => (S.days[k][t] || []).forEach(o => {
            if (!o.cr || o.cr.cli !== id || o.cr.id === omitir) return;
            const frecuencia = FREC[o.pu], fijos = dias(o.df), modo = frecuencia === 'quincenal' && fijos.length ? 'fijas' : 'cada15';
            l.push({
                id: o.cr.id, tipo: t, inicio: k, desde: t === 'ref' ? sumar(k, 1) : k, form: o,
                datos: o.tipo
                    ? { tipo: o.tipo, frecuencia, modo, diasFijos: fijos, base: o.b.m, pct: num(o.pct), capCuota: num(o.cap) || 0, recalculos: o.recalculos || [], cambiosCap: o.cambiosCap || [], primera: o.pc || Motor.primeraCuota(k, frecuencia, modo, fijos) }
                    : { frecuencia, modo, diasFijos: fijos, cuota: num(o.q), saldoInicial: num(o.t), num: o.nq, primera: o.pc || Motor.primeraCuota(k, frecuencia, modo, fijos) }
            })
        })));
        l.sort((a, b) => a.desde.localeCompare(b.desde));
        return l.map((c, i) => {
            const sig = l[i + 1], pagos = [];
            Object.keys(S.days).sort().forEach(k => {
                if (k < c.desde || (sig && k >= sig.desde)) return;
                S.days[k].e.forEach(x => { if (x.id === id && x.k === 'p') pagos.push({ fecha: k, monto: r2((x.e || 0) + (x.s || 0)), c: !!x.c, adelanto: !!x.adelanto, just: x.just || '' }) })
            });
            const ref = sig && sig.tipo === 'ref' ? sig : null;
            if (ref && ref.form.rc) pagos.push({ fecha: ref.inicio, monto: ref.form.rc.m });
            return { ...c, motor: { ...c.datos, pagos, reagendas: (S.reagendas || []).filter(r => r.credito === c.id), cierre: sig ? { fecha: ref ? ref.inicio : sumar(sig.desde, -1) } : null }, ref }
        })
    }
    function situacion(c, f) {
        const m = c.motor, e = MT(m).estado(m, f);
        if (c.ref && c.ref.inicio <= f) return { cerrado: 'Saldado por refinanciación', saldo: 0, e };
        if (m.tipo) {
            if (e.cierre) return { cerrado: e.cierre.motivo === 'c' && e.saldo > 0 ? `Cancelado (diferencia ${n(e.saldo)})` : 'Cancelado', saldo: 0, e };
            if (m.cierre && m.cierre.fecha < f) return { cerrado: 'Reemplazado', saldo: 0, e };
            return { cerrado: null, saldo: e.saldo, e }
        }
        const canc = m.pagos.some(p => p.c && p.fecha <= f);
        if (canc) return { cerrado: e.saldo > 0 ? `Cancelado (diferencia ${n(e.saldo)})` : 'Cancelado', saldo: 0, e };
        if (e.saldo <= 0) return { cerrado: 'Pagado', saldo: 0, e };
        if (m.cierre && m.cierre.fecha < f) return { cerrado: 'Reemplazado', saldo: 0, e };
        return { cerrado: null, saldo: e.saldo, e }
    }
    function abierto(id, f, omitir) {
        const l = delCliente(id, omitir).filter(c => c.desde <= f || c.inicio <= f);
        for (let i = l.length - 1; i >= 0; i--) if (!situacion(l[i], f).cerrado) return l[i];
        return null
    }
    const conCredito = () => {
        const s = new Set(S.altas.map(a => a.cli));
        Object.values(S.days).forEach(d => [...d.nue, ...d.ref].forEach(o => o.cr && s.add(o.cr.cli))); return s
    };
    const faltan = () => { const s = conCredito(); return S.clients.filter(c => !c.inactivo && !s.has(c.id)) };
    const mismos = nombre => S.clients.filter(c => nk(c.name) === nk(nombre));
    // Tarjeta ocupada: tiene crédito abierto, o es un cliente existente sin datos
    const ocupada = (c, f, con, omitir) => !c.inactivo && (con.has(c.id) ? !!abierto(c.id, f, omitir) : true);

    // ---------- formularios Nuevo / Refinanciado ----------
    FN.push(['pc', 'Primera cuota (vacío = automática · AAAA-MM-DD)'], ['df', 'Quincena fija: 15,30 (vacío = cada 15)']);
    FR.push(['pc', 'Primera cuota (vacío = automática · AAAA-MM-DD)'], ['df', 'Quincena fija: 15,30 (vacío = cada 15)'], ['jr', 'Justificación del ref. (opcional)']);

    const guardarOriginal = saveForm;
    saveForm = function (f) {
        const k = f.dataset.kind, inp = x => f.querySelector(`[data-k=${x}]`), v = x => inp(x).value.trim();
        const ed = f.dataset.ed, previo = ed !== undefined ? day()[k][ed] : null;
        if (previo && !previo.cr) return guardarOriginal(f); // registros anteriores a esta versión
        const pz = parsePz(v('p') || (k === 'nue' ? '30d' : '')), base = amt(v('b'));
        if (!v('n') || !base || !pz || !(num(v('q')) > 0) || !(num(v('t')) > 0)) return alert('Faltan datos: nombre, base, plazo, cuota y total');
        if (v('pc') && (!esFecha(v('pc')) || v('pc') <= date || domingo(v('pc')))) return alert('Primera cuota: usa AAAA-MM-DD, posterior a la fecha del crédito y que no sea domingo');
        if (v('df') && (pz.u !== 'q' || !diasOk(dias(v('df'))))) return alert('Los días fijos son solo para quincenas (plazo con q) y van de 1 a 31');
        const p = partes(v('n')), grupo = mismos(p.name), con = conCredito(), propio = previo && previo.cr.id;
        let destino = previo && S.clients.find(c => c.id === previo.cr.cli);
        if (destino && (nk(destino.name) !== nk(p.name) || (p.card && destino.card !== p.card))) return alert('Para cambiar el cliente, borra este registro y créalo de nuevo');
        let crear = null, numerar = null, entregado = null;

        if (k === 'ref') {
            if (!destino) {
                let op = grupo.filter(c => !p.card || c.card === p.card);
                if (!p.card && op.length > 1) { const sin = op.filter(c => !c.card); if (sin.length === 1) op = sin } // sin número escrito = la tarjeta sin número
                if (!op.length) return alert('Ese cliente no existe. Revisa el nombre o créalo como Nuevo.');
                if (op.length > 1) return alert('Tiene varios créditos. Indica cuál: ' + op.map(cname).join(', '));
                destino = op[0]
            }
            if (delCliente(destino.id, propio).some(c => c.inicio > date)) return alert('Esa tarjeta tiene un crédito con fecha posterior');
            const ant = abierto(destino.id, date, propio), rc = amt(v('rc'));
            if (v('rc') && !rc) return alert('"Recibí" no es válido');
            if (v('en') && !amt(v('en')) && v('en') !== '0') return alert('"Entregado" no es válido');
            if (ant) {
                const saldo = ant.motor.tipo ? window.Interes.cancelarMonto(ant.motor, date) : situacion(ant, date).saldo, deuda = r2(saldo - (rc ? rc.m : 0));
                if (deuda < 0) return alert(`"Recibí" supera la deuda (${n(saldo)})`);
                const calc = r2(base.m - deuda);
                if (calc < 0) return alert(`La base no cubre la deuda pendiente (${n(deuda)})`);
                const puesto = amt(v('en'));
                if (!v('en')) {
                    if (!confirm(`Deuda pendiente: ${n(deuda)}${ant.motor.tipo ? `\n(cancelar el crédito de interés hoy cuesta ${n(saldo)}: capital + deuda + intereses pendientes + interés de la semana en curso)` : ''}\nEntregar: ${n(base.m)} − ${n(deuda)} = ${n(calc)} en EFECTIVO\n\n¿Guardar? (para SINPE, cancela y escribe s${n(calc)} en Entregado)`)) return;
                    entregado = calc ? n(calc) : ''
                } else if (Math.abs((puesto ? puesto.m : 0) - calc) > 0.001 && !confirm(`El cálculo da ${n(calc)} y escribiste ${n(puesto ? puesto.m : 0)}. ¿Guardar tu valor? Puedes explicar el motivo en Justificación.`)) return
            } else if (!v('en')) return alert('No hay datos del crédito anterior: escribe "Entregado" (o 0)')
        } else if (!destino) {
            if (!grupo.length) {
                const ruta = $('#ruta').value || (prompt('Ruta del cliente nuevo:') || '').trim();
                if (!ruta || !v('tel') || !v('dir')) return alert('Un cliente nuevo necesita ruta, teléfono y dirección');
                crear = { id: uid(), name: p.name, card: p.card, route: ruta, phone: v('tel'), addr: v('dir'), loc: v('ub') }
            } else {
                if (!confirm(`Ya existe "${grupo[0].name}".\n\nAceptar: es la MISMA persona (otro crédito)\nCancelar: es otra persona`)) return alert('No puede haber nombres iguales. Agrega un distintivo a este nombre y también al cliente existente (en la pestaña Créditos, botón Renombrar).');
                const ocupadas = grupo.filter(c => ocupada(c, date, con));
                if (ocupadas.length >= 3) return alert('Máximo 3 créditos por cliente');
                destino = grupo.find(c => !ocupadas.includes(c) && (!p.card || c.card === p.card));
                if (!destino) {
                    const usadas = grupo.map(c => c.card);
                    if (grupo.length === 1 && !grupo[0].card) { numerar = grupo[0]; usadas.push('1') }
                    const card = p.card && !usadas.includes(p.card) ? p.card : ['1', '2', '3'].find(x => !usadas.includes(x));
                    if (!card) return alert('No hay tarjeta libre para este cliente');
                    const b = grupo[0]; crear = { id: uid(), name: b.name, card, route: b.route, phone: b.phone, addr: b.addr, loc: b.loc }
                } else if (delCliente(destino.id).some(c => c.inicio > date)) return alert('Esa tarjeta tiene un crédito con fecha posterior')
            }
        }
        if (entregado !== null) inp('en').value = entregado;
        const cli = destino || crear, extra = { pc: v('pc'), df: v('df'), jr: k === 'ref' ? v('jr') : '', cr: { id: propio || uid(), cli: cli.id } };
        const lista = day()[k], pos = ed !== undefined ? +ed : lista.length;
        const previos = new Set(S.clients);
        guardarOriginal(f);
        // Los clientes los administra este módulo: descarta los que haya creado el formulario base
        S.clients = S.clients.filter(c => previos.has(c));
        if (!f.classList.contains('hide')) return;
        Object.assign(lista[pos], extra);
        if (numerar) numerar.card = '1';
        if (crear) S.clients.push(crear);
        else cli.inactivo = false;
        routes(); clients(); render()
    };
    const editarOriginal = edit;
    edit = function (k, i) {
        editarOriginal(k, i); if (k !== 'nue' && k !== 'ref') return;
        const o = day()[k][i]; ['pc', 'df', 'jr'].forEach(x => { const el = $('#f-' + k).querySelector(`[data-k=${x}]`); if (el) el.value = o[x] || '' })
    };

    // ---------- nombres repetidos ----------
    function repetidos() {
        const g = {}; S.clients.forEach(c => (g[nk(c.name) + '|' + c.card] = g[nk(c.name) + '|' + c.card] || []).push(c));
        return Object.values(g).filter(l => l.length > 1)
    }
    function unir() {
        $('#exp').click();
        if (!confirm('Se descargó un respaldo. Se unirán los registros con igual nombre, tarjeta y ruta (o sin ruta). Si un día tiene dos pagos del mismo cliente, se SUMAN. ¿Continuar?')) return;
        const con = conCredito();
        repetidos().forEach(l => {
            l.sort((a, b) => con.has(b.id) - con.has(a.id) || !!b.route - !!a.route);
            const a = l[0];
            l.slice(1).forEach(b => {
                if (con.has(b.id) || (a.route && b.route && a.route !== b.route)) return;
                ['route', 'phone', 'addr', 'loc'].forEach(x => a[x] = a[x] || b[x]);
                Object.values(S.days).forEach(d => {
                    d.e.forEach(x => { if (x.id === b.id) { x.id = a.id; x.nm = cname(a) } });
                    const out = []; d.e.forEach(x => {
                        const y = out.find(o => o.id === x.id); if (!y) return out.push(x);
                        y.e = (y.e || 0) + (x.e || 0); y.s = (y.s || 0) + (x.s || 0); y.c = y.c || x.c; y.k = y.k === 'p' || x.k === 'p' ? 'p' : x.k
                    }); d.e = out
                });
                S.clients = S.clients.filter(c => c !== b)
            })
        });
        save(); routes(); clients(); render()
    }

    // ---------- pestaña Créditos ----------
    const btn = document.createElement('button'); btn.dataset.t = 'cre'; document.querySelector('nav').appendChild(btn);
    const tab = document.createElement('div'); tab.id = 'cre'; tab.className = 'tab hide';
    tab.innerHTML = `<section><input id="crq" placeholder="buscar cliente..." style="width:100%"><div id="crdup"></div></section>
    <section id="cralta" class="hide"></section><section><h3 id="crft"></h3><div id="crf"></div></section><section><h3>Créditos</h3><div id="crl"></div></section>`;
    document.querySelector('main').appendChild(tab);

    function panel() {
        const sin = faltan(); btn.textContent = `Créditos${sin.length ? ` (faltan ${sin.length})` : ''}`;
        if (tab.classList.contains('hide')) return;
        const q = nk($('#crq').value), ruta = $('#ruta').value;
        const ver = c => (!ruta || c.route === ruta) && nk(cname(c)).includes(q);
        const rep = repetidos();
        $('#crdup').innerHTML = rep.length ? `<p>⚠️ Nombres repetidos: ${rep.slice(0, 30).map(l => esc(cname(l[0])) + ' ×' + l.length).join(' · ')}</p><button data-a="unir">Unir repetidos</button> <span class="mut">Los de rutas distintas necesitan distintivo (Renombrar).</span>` : '';
        const fl = sin.filter(ver);
        $('#crft').textContent = `Faltan datos: ${sin.length}`;
        $('#crf').innerHTML = fl.slice(0, 80).map(c => `<div class="row" style="margin:3px 0"><span>${esc(cname(c))} <span class="mut">${esc(c.route || 'sin ruta')}</span></span><button data-a="alta" data-id="${c.id}">Completar</button><button class="g" data-a="ren" data-id="${c.id}">Renombrar</button><button class="g" data-a="sin" data-id="${c.id}">Sin crédito</button></div>`).join('') + (fl.length > 80 ? '<div class="mut">Usa el buscador para ver más.</div>' : '');
        const con = conCredito(), l = S.clients.filter(c => con.has(c.id) && ver(c));
        $('#crl').innerHTML = l.slice(0, 80).map(c => {
            let filas;
            try {
                filas = delCliente(c.id).filter(x => x.inicio <= date).reverse().map(x => {
                    const s = situacion(x, date), quitar = x.tipo === 'existente' ? ` <button class="g" data-a="quitar" data-id="${x.id}">Borrar datos</button>` : '';
                    if (s.cerrado) return `<div class="mut">• ${x.inicio} · ${s.cerrado} · deuda inicial ${n(x.motor.tipo ? x.datos.base : x.datos.saldoInicial)}${x.form && x.form.jr ? ' · ' + esc(x.form.jr) : ''}${quitar}</div>`;
                                        if (x.motor.tipo) {
                        const q2 = s.e.cuotas.slice().sort((a, b) => a.fecha.localeCompare(b.fecha)), at2 = q2.filter(z => z.fecha < date && !z.cerrada), px2 = q2.find(z => z.fecha >= date && !z.cerrada);
                        return `<div>✅ ${x.motor.tipo === 'interes' ? 'solo interés' : 'interés + capital'} ${x.motor.frecuencia} · capital ${n(s.e.capital)}${s.e.deuda ? ` · deuda ${n(s.e.deuda)}` : ''} · interés ${n(s.e.cuotaMinima)}${at2.length ? ` · <b>atrasadas ${at2.length} desde ${at2[0].fecha}</b>` : ''} · próxima ${px2 ? px2.fecha : '—'}${x.motor.tipo === 'interes' ? ` <button class="g" data-a="ri-pct" data-id="${x.id}">Recalcular interés</button>` : ` <button class="g" data-a="ri-cap" data-id="${x.id}">Capital pactado…</button>`}${quitar}</div>`
                    }
                    const qs = s.e.cuotas, atr = qs.filter(z => z.fecha < date && !z.pagado), prox = qs.find(z => z.fecha >= date && z.pagado < z.monto);
                    const resto = qs.filter(z => z.fecha <= date && z.pagado).reduce((a, z) => a + z.monto - z.pagado, 0) / 100;
                    return `<div>✅ ${x.datos.frecuencia} · cuota ${n(x.datos.cuota)} · saldo ${n(s.saldo)}${atr.length ? ` · <b>atrasadas ${atr.length} desde ${atr.map(z => z.fecha).sort()[0]}</b>` : ''}${resto ? ` · resto ${n(resto)}` : ''} · ${prox ? 'próxima ' + prox.fecha : qs.every(z => z.fecha < date) ? 'plazo vencido' : 'sin cuotas por cubrir'}${quitar}</div>`
                }).join('')
            } catch (e) { filas = `<div>⚠️ Datos con error: ${esc(e.message)}</div>` }
            let libre = false; try { libre = !c.inactivo && !abierto(c.id, date) } catch (e) { }
            return `<div style="margin:8px 0"><b>${esc(cname(c))}</b> <span class="mut">${esc(c.route || '')}</span> <button class="g" data-a="ren" data-id="${c.id}">Renombrar</button>${libre ? ` <button class="g" data-a="alta" data-id="${c.id}">Activar existente</button>` : ''}${filas}</div>`
        }).join('') || '<div class="mut">Todavía no hay créditos.</div>'
    }

    function formAlta(c) {
        const el = $('#cralta'); el.classList.remove('hide'); el.dataset.id = c.id;
        el.innerHTML = `<h3>Datos de ${esc(cname(c))} al ${date}</h3><div class="grid">
      <label class="mut">Ruta<input name="ruta" style="width:100%"></label>
      <label class="mut">Frecuencia<select name="frec" style="width:100%"><option value="">Elegir...</option><option>diario</option><option>semanal</option><option>quincenal</option></select></label>
      <label class="mut">Quincena fija: 15,30 (vacío = cada 15)<input name="fijos" style="width:100%"></label>
      <label class="mut">Cuota<input name="cuota" inputmode="decimal" style="width:100%"></label>
      <label class="mut">Saldo actual<input name="saldo" inputmode="decimal" style="width:100%"></label>
      <label class="mut">Próxima fecha (sin contar atrasadas)<input name="primera" type="date" style="width:100%"></label>
      <label class="mut">Cuotas atrasadas<input name="atr" inputmode="numeric" value="0" style="width:100%"></label></div>
      <label><input type="checkbox" name="incluye"> El saldo ya descuenta lo pagado el ${date}</label>
      <button data-a="guardar">Guardar</button> <button class="g" data-a="cerrar">Cancelar</button>`;
        el.querySelector('[name=ruta]').value = c.route || ''; el.scrollIntoView()
    }
    function guardarAlta() {
        const el = $('#cralta'), c = S.clients.find(x => x.id === el.dataset.id), v = x => el.querySelector(`[name=${x}]`).value.trim();
        const inc = el.querySelector('[name=incluye]').checked, desde = inc ? sumar(date, 1) : date;
        const frecuencia = v('frec'), fijos = dias(v('fijos')), atr = Number(v('atr') || 0), primera = v('primera');
        if (!v('ruta') || !frecuencia || !(num(v('cuota')) > 0) || !(num(v('saldo')) > 0) || !primera || !Number.isInteger(atr) || atr < 0) return alert('Completa ruta, frecuencia, cuota, saldo, próxima fecha y atrasadas');
        if (primera < desde || domingo(primera)) return alert(`La próxima fecha debe ser ${desde} o posterior, y no puede ser domingo`);
        if (fijos.length && (frecuencia !== 'quincenal' || !diasOk(fijos))) return alert('Revisa los días fijos');
        if (repetidos().some(l => l.includes(c))) return alert('Primero une o renombra los registros repetidos de este cliente');
        if (delCliente(c.id).some(x => x.desde >= desde)) return alert('Ya hay un crédito desde esa fecha o después');
        const a = { id: uid(), cli: c.id, desde, frecuencia, modo: frecuencia === 'quincenal' && fijos.length ? 'fijas' : 'cada15', diasFijos: fijos, cuota: num(v('cuota')), saldoInicial: num(v('saldo')), primera, atrasadas: atr };
        let q; try { q = Motor.calendario(a) } catch (e) { return alert(e.message) }
        const viejas = q.slice(0, atr).map(x => x.fecha);
        if (viejas.some(f => f > date)) return alert('Con esa próxima fecha, las atrasadas quedan en el futuro. Revisa los datos.');
        if (!confirm(`${cname(c)}\n${atr ? 'Atrasadas: ' + viejas.join(', ') : 'Sin atrasadas'}\nSiguientes: ${q.slice(atr, atr + 4).map(x => x.fecha).join(', ')}\nCuotas pendientes: ${q.length}\n\n¿Es correcto?`)) return;
        S.altas.push(a); c.route = v('ruta'); c.inactivo = false; el.classList.add('hide'); routes(); clients(); render()
    }

        // ---------- 3c-4: recalcular interés y cambiar capital pactado (créditos de interés abiertos) ----------
    // Los datos van en la alta (existente) o en el registro Nuevo de su día; así se sincronizan y respaldan como siempre.
    function registroInteres(id) {
        const a = S.altas.find(x => x.id === id); if (a) return a;
    for (const d of Object.values(S.days)) { const o = [...(d.nue || []), ...(d.ref || [])].find(x => x.tipo && x.cr && x.cr.id === id); if (o) return o }
        return null
    }
    function datosInteres(id) {
        const r = registroInteres(id); if (!r) return {};
        const cli = r.cli || r.cr.cli, x = delCliente(cli).find(z => z.id === id);
        return { r, x, c: S.clients.find(z => z.id === cli) }
    }
    function recalcular(id) {
        const { r, x, c } = datosInteres(id);
        if (!x || x.motor.tipo !== 'interes') return alert('No se encontró el crédito de solo interés');
        if (date < x.inicio) return alert('La fecha de trabajo es anterior al inicio del crédito');
        if ((r.recalculos || []).some(z => z.fecha === date)) return alert('Ya se recalculó el interés en esta fecha');
        const m = { ...x.motor, recalculos: [...(x.motor.recalculos || []), { fecha: date }] }, antes = window.Interes.estado(x.motor, date), des = window.Interes.estado(m, date);
        const nuevo = Math.round(des.capital * 100 * Number(m.pct) / 100) / 100;
        if (!confirm(`${cname(c)}\nCapital actual: ${n(des.capital)}\nInterés por cuota: ${n(antes.cuotaMinima)} → ${n(nuevo)} (${m.pct}% del capital)\nRige desde la siguiente cuota sin abono (después del ${date}).\n\n¿Recalcular?`)) return;
        r.recalculos = [...(r.recalculos || []), { fecha: date }]; render()
    }
    function capitalPactado(id) {
        const { r, x } = datosInteres(id);
        if (!x || x.motor.tipo !== 'intcap') return alert('No se encontró el crédito de interés + capital');
        if (date < x.inicio) return alert('La fecha de trabajo es anterior al inicio del crédito');
        const actual = window.Interes.pactado(x.motor, date), t = prompt(`Capital pactado por cuota (ahora ${n(actual)}), desde el ${date}:`, n(actual));
        if (t === null) return;
        const val = num(t); if (!(val >= 0)) return alert('Valor no válido');
        if (val === actual) return;
        r.cambiosCap = [...(r.cambiosCap || []).filter(z => z.fecha !== date), { fecha: date, valor: val }]; render()
    }

    tab.addEventListener('click', ev => {
        const a = ev.target.dataset.a, id = ev.target.dataset.id, c = S.clients.find(x => x.id === id);
        if (a === 'unir') unir();
        if (a === 'alta') formAlta(c);
        if (a === 'cerrar') $('#cralta').classList.add('hide');
        if (a === 'guardar') guardarAlta();
        if (a === 'ri-pct') recalcular(id);
        if (a === 'ri-cap') capitalPactado(id);
        if (a === 'sin' && confirm(`¿${cname(c)} no tiene ningún crédito activo?`)) { c.inactivo = true; render() }
        if (a === 'quitar' && confirm('¿Borrar los datos de este crédito? Los pagos registrados no se borran.')) { S.altas = S.altas.filter(x => x.id !== id); render() }
        if (a === 'ren') {
            const t = (prompt('Nuevo nombre con distintivo (sin #):', c.name) || '').trim(); if (!t || t.includes('#')) return;
            const grupo = mismos(c.name), todos = grupo.length > 1 && confirm('¿Cambiar el nombre en todas las tarjetas de esta persona? (Cancelar = solo esta)');
            const sel = todos ? grupo : [c];
            if (mismos(t).some(x => !sel.includes(x))) return alert('Ya existe otro cliente con ese nombre');
            sel.forEach(x => { x.name = t; Object.values(S.days).forEach(d => { d.e.forEach(y => { if (y.id === x.id) y.nm = cname(x) });[...d.nue, ...d.ref].forEach(o => { if (o.cr && o.cr.cli === x.id) o.n = cname(x) }) }) });
            clients(); render()
        }
    });
    $('#crq').oninput = panel;
    btn.addEventListener('click', () => setTimeout(panel));

    // ---------- protecciones ----------
    // Con varios créditos, el registro rápido nunca adivina
    window.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.target.id !== 'in') return;
        const p = parseEntry($('#in').value), c = cand[idx];
        if (!p.k || !c || c.nuevo || idx > 0 || /#[123]/.test(p.q)) return;
        const con = conCredito(), op = mismos(c.name).filter(x => ocupada(x, date, con));
        if (op.length > 1) { e.preventDefault(); e.stopPropagation(); alert('Tiene varios créditos. Escribe cuál: ' + op.map(x => x.name + ' #' + x.card).join(' o ')) }
    }, true);
    // No borrar clientes con historial de créditos
    window.addEventListener('click', e => {
        const id = e.target.dataset && e.target.dataset.c;
        if (id && conCredito().has(id)) { e.stopPropagation(); alert('No se puede borrar: tiene historial de créditos') }
    }, true);
    // Sugerencias, por si el campo aún no está conectado
    if (!$('#in').oninput) $('#in').addEventListener('input', () => { idx = 0; sug() });

        // ---------- reparto de pagos de créditos de interés (reporte, historial Pagos, lista) ----------
    const conTipo = () => {
        const s = new Set(S.altas.filter(a => a.tipo).map(a => a.cli));
        Object.values(S.days).forEach(d => (d.nue || []).forEach(o => { if (o.tipo && o.cr) s.add(o.cr.cli) }));
        return s
    };
    // Cómo se repartió el pago de ese cliente en esa fecha (null si no es de un crédito de interés)
    function reparto(id, f) {
        try {
            if (!conTipo().has(id)) return null;
            const c = delCliente(id).find(x => x.motor.tipo && x.motor.pagos.some(p => p.fecha === f));
            return c ? window.Interes.estado(c.motor, f).aplicados.find(a => a.fecha === f) || null : null
        } catch (e) { return null }
    }
    function repartoTexto(id, f, just) {
        const a = reparto(id, f); if (!a) return null;
        const t = [`int ${n(a.interes)}`, `cap ${n(a.capital)}`];
        if (a.adelanto) t.push(`adelanto ${n(a.adelanto)}`);
        if (a.deuda) t.push(`deuda cobrada ${n(a.deuda)}`);
        if (a.faltante) t.push(`faltó interés ${n(a.faltante)}${a.aDeuda ? ` (queda debiendo ${n(a.aDeuda)})` : ''} — ${just || 'sin justificar'}`);
        return { texto: t.join(' · '), cancelo: a.cancelo }
    }
    window.Creditos = { delCliente, situacion, conCredito, motor: MT, reparto, repartoTexto };

    // Reporte de WhatsApp: junto al nombre va el reparto, "CANCELÓ" sale solo al llegar a capital 0 y el faltante pasa a NOTAS
    const repBase = rep;
    rep = function () {
        const d = day(), ids = conTipo(), guardado = [], notas = [], manual = d.notas;
        try {
            d.e.forEach(x => {
                if (x.k !== 'p' || !ids.has(x.id)) return;
                const a = reparto(x.id, date); if (!a) return;
                guardado.push({ x, nm: x.nm, tiene: 'c' in x, c: x.c });
                const t = [`int ${n(a.interes)}`, `cap ${n(a.capital)}`]; if (a.adelanto) t.push(`adelanto ${n(a.adelanto)}`);
                if (a.faltante) notas.push(`${x.nm}: faltó ${n(a.faltante)} de interés${a.aDeuda ? ` (queda debiendo ${n(a.aDeuda)})` : ''} — ${x.just || 'sin justificar'}`);
                x.nm = `${x.nm} [${t.join(' · ')}]`; if (a.cancelo) x.c = 1
            });
            if (notas.length) d.notas = [manual, ...notas].join('\n');
            return repBase()
        } finally {
            guardado.forEach(g => { g.x.nm = g.nm; g.tiene ? g.x.c = g.c : delete g.x.c });
            d.notas = manual
        }
    };

    const renderOriginal = render;
    render = function () { S.altas = S.altas || []; renderOriginal(); panel() };
    render()
})();