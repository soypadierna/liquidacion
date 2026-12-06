// Fases 2-3: ficha previa del cobro y panel de pago del registro rápido.
// Se carga DESPUÉS de lista.js. No agrega campos: adelanto y just ya existen en e[].
// Estado y reparto salen siempre de Creditos.motor / Creditos.situacion (decisión 22).
(function (root) {
    const enNode = typeof module !== 'undefined';
    const sumar = (f, d) => { const x = new Date(f + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10) };
    const r2 = x => Math.round(x * 100) / 100;
    const fmt = x => String(r2(x));
    const corta = f => f.slice(8) + '/' + f.slice(5, 7);
    const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const porFecha = (a, b) => a.fecha.localeCompare(b.fecha) || a.n - b.n;
    const TIPO = { interes: 'Solo interés', intcap: 'Interés + capital', fija: 'Cuotas fijas' };
    const ROJO = '#d6453d', AMB = '#c27a00', VERDE = '#0f9d6b', AZUL = '#2f7de1';

    // ---------- lógica pura (se prueba en Node) ----------
    // deps = { motor(m), situacion(x, f), delCliente(id), conCredito(), norm(s), nombre(c) }

    function resultadoPrevio(S, id, f) {
        const ks = Object.keys(S.days).filter(k => k < f).sort().reverse();
        for (const k of ks) {
            const d = S.days[k], x = (d.e || []).find(z => z.id === id);
            if (x) {
                if (x.k === 'p') return `Pagó ${fmt((x.e || 0) + (x.s || 0))} (${corta(k)})${x.c ? ' · canceló' : ''}`;
                if (x.k === 'x') return `No dio (${corta(k)})`;
                if (x.k === 'a') return `Andrés (${corta(k)})`;
            }
            const r = d.res && d.res[id];
            if (r) return `${r} (${corta(k)})`;
        }
        return '';
    }
    function existenteHoy(S, id, f) {
        const x = ((S.days[f] || {}).e || []).find(z => z.id === id);
        if (!x) return null;
        if (x.k === 'p') return 'pago de hoy: ' + [x.e ? 'efectivo ' + fmt(x.e) : '', x.s ? 'sinpe ' + fmt(x.s) : ''].filter(Boolean).join(' + ') + (x.c ? ' (cancela)' : '');
        return x.k === 'x' ? 'marcado «no pagó»' : x.k === 'a' ? 'marcado «pagó a Andrés»' : null;
    }
    // Lo marcado en el pago que el cliente ya tiene hoy: el panel arranca con eso (editar no repregunta)
    function estadoInicial(S, id, f) {
        const x = ((S.days[f] || {}).e || []).find(z => z.id === id);
        return x && x.k === 'p' ? { adel: !!x.adelanto, just: x.just || '' } : { adel: false, just: '' };
    }
    function refHoy(S, c, f, deps) {
        return ((S.days[f] || {}).ref || []).find(o => o.cr ? o.cr.cli === c.id : deps.norm(o.n) === deps.norm(deps.nombre(c))) || null;
    }
    function abiertoDe(lista, f, deps, conHoy) {
        const l = lista.filter(c => c.desde <= f || c.inicio <= f);
        for (let i = l.length - 1; i >= 0; i--) {
            const x = l[i], m = conHoy ? x.motor : { ...x.motor, pagos: x.motor.pagos.filter(p => p.fecha !== f) };
            if (!deps.situacion({ ...x, motor: m }, f).cerrado) return x;
        }
        return null;
    }
    function base(x, f, hoy, deps, op) {
        op = op || {};
        const mb = { ...x.motor, pagos: op.conHoy ? x.motor.pagos.slice() : x.motor.pagos.filter(p => p.fecha !== f) };
        const s = deps.situacion({ ...x, motor: mb }, f);
        if (s.cerrado) return null;
        const MT = deps.motor(mb), e = s.e, limite = f > hoy ? sumar(hoy, 1) : f;
        const cuotas = e.cuotas.slice().sort(porFecha);
        if (mb.tipo) {
            const atr = cuotas.filter(q => q.fecha < limite && !q.cerrada), delDia = cuotas.filter(q => q.fecha === f);
            const hoyQ = delDia.find(q => !q.cerrada), prox = cuotas.find(q => q.fecha > f && !q.cerrada);
            const atrMonto = atr.reduce((t, q) => t + q.interes - q.pagado, 0) / 100, hoyInt = hoyQ ? (hoyQ.interes - hoyQ.pagado) / 100 : 0;
            return {
                mb, tipo: mb.tipo, capital: e.capital, deuda: e.deuda, cancelar: op.liviano ? 0 : MT.cancelarMonto(mb, f), cuotaInteres: e.cuotaMinima,
                pactado: mb.tipo === 'intcap' ? e.pactado : 0, hoyInt, hoyCubierta: !hoyQ && delDia.length > 0,
                atrasadas: atr.length, desde: atr.length ? atr[0].fecha : null, atrMonto: r2(atrMonto), deber: r2(e.deuda + atrMonto + hoyInt),
                proxima: prox ? { fecha: prox.fecha, monto: (prox.interes - prox.pagado) / 100 } : null
            };
        }
        const atr = cuotas.filter(q => q.fecha < limite && !q.pagado), hoyQ = cuotas.filter(q => q.fecha === f && !q.pagado);
        const prox = cuotas.find(q => q.fecha > f && q.pagado < q.monto);
        const atrMonto = atr.reduce((t, q) => t + q.monto, 0) / 100, hoyMonto = hoyQ.reduce((t, q) => t + q.monto, 0) / 100;
        return {
            mb, tipo: 'fija', saldo: e.saldo, cuota: mb.cuota, hoyMonto, atrasadas: atr.length, desde: atr.length ? atr[0].fecha : null,
            atrMonto: r2(atrMonto), deber: r2(atrMonto + hoyMonto),
            proxima: prox ? { fecha: prox.fecha, monto: (prox.monto - prox.pagado) / 100 } : null,
            plazoVencido: e.saldo > 0 && cuotas.every(q => q.fecha < limite)
        };
    }
    // Reparto de un pago de "monto" hoy. c = marca de cancelar. adelanto = el asesor lo marcó (solo tipos nuevos).
    function previsualizar(b, f, monto, c, deps, adelanto) {
        const pago = { fecha: f, monto, c: !!c };
        if (adelanto && b.tipo !== 'fija') pago.adelanto = true;
        const mm = { ...b.mb, pagos: [...b.mb.pagos, pago] };
        const est = deps.motor(mm).estado(mm, f);
        if (b.tipo === 'fija') return { saldoDespues: r2(est.saldo), exceso: est.saldo < 0 ? r2(-est.saldo) : 0, cancelo: !!c || est.saldo <= 0, diferencia: c && est.saldo > 0 ? r2(est.saldo) : 0 };
        const a = est.aplicados.find(z => z.i === mm.pagos.length - 1);
        if (!a) return { cerrado: true };
        return {
            interes: a.interes, deuda: a.deuda, capital: a.capital, adelanto: a.adelanto, faltante: a.faltante, aDeuda: a.aDeuda, desdeCapital: a.desdeCapital,
            sobra: a.sobra, cancelo: a.cancelo, diferencia: a.diferencia, capitalDespues: est.capital, deudaDespues: est.deuda
        };
    }
    // Solo tipos nuevos. est = { adel, just } (lo marcado en el panel).
    // El adelanto solo cuenta si cambia el reparto (decisión 25); la justificación solo con faltante.
    function planPago(b, f, monto, c, est, deps) {
        const sin = previsualizar(b, f, monto, c, deps, false);
        if (sin.cerrado) return { cerrado: true };
        const con = previsualizar(b, f, monto, c, deps, true);
        const cambia = !con.cerrado && (con.interes !== sin.interes || con.capital !== sin.capital);
        const adel = cambia && !!est.adel, pv = adel ? con : sin, falta = pv.faltante > 0;
        const just = falta ? String(est.just || '').trim() : '';
        return { sin, con, pv, cambia, adel, descartaAdel: !cambia && !!est.adel, falta, just, supera: pv.sobra > 0, listo: !falta || !!just };
    }
    const firmaDe = (monto, c, plan) => [monto, c ? 1 : 0, plan.adel ? 1 : 0].join('|');
    // Qué hace Enter / «Guardar». «Supera la deuda» no bloquea: pide un segundo toque sobre el mismo pago.
    function accion(plan, est, firma) {
        if (plan.cerrado) return 'cerrado';
        if (!plan.listo) return 'justificar';
        if (plan.supera && est.conf !== firma) return 'confirmar';
        return 'guardar';
    }
    // Mismo e[] que el commit de index.html; adelanto y just solo si aplican. Un solo registro por cliente y día.
    function registrarPago(d, c, nm, p, adel, just) {
        d.e = d.e.filter(x => x.id !== c.id);
        const o = { id: c.id, nm, e: p.e, s: p.s, k: 'p', c: p.c };
        if (adel) o.adelanto = true;
        if (just) o.just = just;
        d.e.push(o);
        return o;
    }
    function datos(S, c, f, hoy, deps) {
        const out = { previo: resultadoPrevio(S, c.id, f), existente: existenteHoy(S, c.id, f), refHoy: false, recibi: 0, sinDatos: false, base: null, error: '' };
        try {
            const r = refHoy(S, c, f, deps);
            if (r) { out.refHoy = true; out.recibi = r.rc && r.rc.m ? r.rc.m : 0; return out }
            const x = abiertoDe(deps.delCliente(c.id), f, deps);
            if (!x) { out.sinDatos = !deps.conCredito().has(c.id); return out }
            out.base = base(x, f, hoy, deps);
        } catch (e) { out.error = e.message }
        return out;
    }

        // Lo que falta por cobrar hoy de un cliente: cuota de hoy + atrasadas, DESPUÉS de los pagos de hoy. Sin la deuda por faltante.
    // Un refinanciado hoy, un cliente sin crédito abierto o uno que ya canceló no tienen nada por cobrar. Nunca lanza.
    function porCobrar(S, c, f, hoy, deps) {
        try {
            if (refHoy(S, c, f, deps)) return { v: 0, motivo: 'ref' };
            const x = abiertoDe(deps.delCliente(c.id), f, deps, true);
            if (!x) return { v: 0, motivo: 'sin' };
            const b = base(x, f, hoy, deps, { conHoy: true, liviano: true });
            if (!b) return { v: 0, motivo: 'cerrado' };
            return { v: r2(b.atrMonto + (b.tipo === 'fija' ? b.hoyMonto : b.hoyInt)), motivo: 'ok', tipo: b.tipo };
        } catch (e) { return { v: 0, motivo: 'error', error: e.message } }
    }

    // ---------- texto ----------
    const celda = (t, v, mal) => `<div><span class="mut">${t}</span><br><b${mal ? ` style="color:${ROJO}"` : ''}>${v}</b></div>`;
    const aviso = (t, col) => `<div style="margin-top:6px;color:${col}">${t}</div>`;
    const fila = (t, v) => v > 0 ? `<div style="display:flex;justify-content:space-between"><span>${t}</span><b>${fmt(v)}</b></div>` : '';
    function htmlPreview(b, pv, monto) {
        if (pv.cerrado) return aviso('El crédito ya está cerrado: ese pago no se puede calcular.', ROJO);
        if (b.tipo === 'fija') {
            return `<div style="margin-top:6px;border-top:1px solid var(--bd);padding-top:4px">Saldo después del pago de ${fmt(monto)}: <b>${fmt(Math.max(0, pv.saldoDespues))}</b></div>` +
                (pv.exceso > 0 ? aviso(`⚠ El pago supera el saldo en ${fmt(pv.exceso)}. Solo es un aviso: revisa que no sobre un cero.`, AMB) : '') +
                (pv.cancelo ? aviso('✔ Con este pago el crédito queda cancelado' + (pv.diferencia ? ` (diferencia ${fmt(pv.diferencia)})` : '') + '.', VERDE) : '');
        }
        let h = `<div style="margin-top:6px;border-top:1px solid var(--bd);padding-top:4px"><div class="mut">Reparto del pago de ${fmt(monto)}</div>` +
            fila('Interés (cuota y atrasadas)', pv.interes) + (pv.adelanto > 0 ? `<div class="mut">El interés incluye adelanto de cuotas: ${fmt(pv.adelanto)}</div>` : '') +
            fila('Deuda por faltante', pv.deuda) + fila('Capital', pv.capital) +
            `<div style="display:flex;justify-content:space-between"><span class="mut">Capital después</span><b>${fmt(pv.capitalDespues)}</b></div>` +
            (pv.deudaDespues > 0 ? `<div style="display:flex;justify-content:space-between"><span class="mut">Deuda después</span><b>${fmt(pv.deudaDespues)}</b></div>` : '') + '</div>';
        if (pv.faltante > 0) h += aviso(`⚠ Faltan ${fmt(pv.faltante)} del interés de hoy${pv.aDeuda ? `: quedan como deuda ${fmt(pv.aDeuda)}` : ''}${pv.desdeCapital ? ` · salen de capital ${fmt(pv.desdeCapital)}` : ''}. Necesita justificación.`, ROJO);
        if (pv.sobra > 0) h += aviso(`⚠ El pago supera la deuda total en ${fmt(pv.sobra)}. Solo es un aviso: revisa que no sobre un cero.`, AMB);
        if (pv.cancelo) h += aviso('✔ Con este pago el crédito queda cancelado' + (pv.diferencia ? ` (diferencia ${fmt(pv.diferencia)})` : '') + '.', VERDE);
        return h;
    }
    function html(nombre, d, pv, monto) {
        let h = `<b>${esc(nombre)}</b>`;
        if (d.error) return h + ` <span class="mut">· no se pudo calcular la ficha (${esc(d.error)}); el registro funciona igual</span>`;
        const b = d.base;
        if (b) {
            const g = [];
            if (b.tipo === 'fija') {
                g.push(`<div style="grid-column:1/-1"><span class="mut">Saldo</span><br><b style="font-size:20px">${fmt(b.saldo)}</b></div>`,
                    celda('Cuota', fmt(b.cuota)), celda('Debe hoy (mínimo)', fmt(b.deber)),
                    celda('Cuota de hoy', b.hoyMonto > 0 ? fmt(b.hoyMonto) : 'No vence hoy'),
                    celda('Atrasadas', b.atrasadas ? `${b.atrasadas} desde ${corta(b.desde)} · ${fmt(b.atrMonto)}` : 'Ninguna', b.atrasadas > 0));
            } else {
                g.push(`<div style="grid-column:1/-1"><span class="mut">Deuda para cancelar hoy</span><br><b style="font-size:20px">${fmt(b.cancelar)}</b></div>`,
                    celda('Debe hoy (mínimo)', fmt(b.deber)),
                    celda('Cuota de hoy', b.hoyInt > 0 ? 'interés ' + fmt(b.hoyInt) + (b.pactado ? ' + cap. ' + fmt(b.pactado) : '') : b.hoyCubierta ? 'Cubierta' : 'No vence hoy'),
                    celda('Atrasadas', b.atrasadas ? `${b.atrasadas} desde ${corta(b.desde)} · ${fmt(b.atrMonto)}` : 'Ninguna', b.atrasadas > 0));
                if (b.deuda > 0) g.push(celda('Faltante (deuda)', fmt(b.deuda), true));
                g.push(celda('Capital', fmt(b.capital)));
            }
            g.push(celda('Próxima cuota', b.proxima ? `${corta(b.proxima.fecha)} · ${fmt(b.proxima.monto)}` : '—'), celda('Resultado previo', esc(d.previo || 'Sin resultados')));
            h += ` <span class="mut">· ${TIPO[b.tipo]}</span><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 12px;margin-top:6px">${g.join('')}</div>`;
            if (b.plazoVencido) h += aviso('Plazo vencido: queda saldo después de la última cuota.', AMB);
        } else {
            h += d.refHoy ? aviso('Hoy se refinanció a este cliente: el pago de hoy cuenta en el crédito anterior (ya saldado). La ficha no calcula reparto este día.', AMB)
                : aviso(d.sinDatos ? 'Sin datos de crédito: complétalos en la pestaña Créditos.' : 'Sin crédito abierto (cancelado o saldado).', AMB);
            h += `<div class="mut" style="margin-top:4px">Resultado previo: ${esc(d.previo || 'Sin resultados')}</div>`;
        }
        if (d.existente) h += aviso(`Ya hay un registro hoy: ${esc(d.existente)}. Al guardar se reemplaza.`, AZUL);
        if (b && pv) h += htmlPreview(b, pv, monto);
        return h;
    }
    // Controles del panel (tipos nuevos): adelanto solo si cambia el reparto, justificación solo con faltante
    function htmlControles(plan, est, firma) {
        if (plan.cerrado) return aviso('El crédito ya está cerrado: ese pago no se puede guardar.', ROJO);
        let h = '';
        if (plan.cambia) h += `<label style="display:flex;gap:10px;align-items:flex-start;margin-top:8px;min-height:44px"><input type="checkbox" data-f="adel"${plan.adel ? ' checked' : ''} style="width:26px;height:26px;margin:0;flex:none"><span>Adelantar próximas cuotas<br><span class="mut">Cambia el reparto: capital ${fmt(plan.sin.capital)} → ${fmt(plan.con.capital)}</span></span></label>`;
        else if (plan.descartaAdel) h += aviso('El adelanto marcado se descartó: con este monto ya no cambia el reparto.', AMB);
        if (plan.falta) h += `<label class="mut" style="display:block;margin-top:8px">Justificación obligatoria<input data-f="just" value="${esc(est.just || '')}" placeholder="¿Por qué no alcanzó el interés?" autocomplete="off" style="width:100%;font-size:16px;min-height:44px"></label>`;
        const conf = plan.supera && est.conf === firma;
        const hint = !plan.listo ? 'Escribe la justificación para guardar' : plan.supera && !conf ? 'Supera la deuda: otro toque la guarda igual' : '';
        return h + `<button data-f="guardar"${plan.listo ? '' : ' disabled'} style="margin-top:8px;width:100%;min-height:48px;font-size:17px${conf ? ';background:' + AMB : ''}">${conf ? 'Guardar de todos modos' : 'Guardar pago'}</button><div data-f="hint" class="mut" style="text-align:center;min-height:18px">${hint}</div>`;
    }
    // Cliente refinanciado hoy con Recibí: el Recibí ya cuenta; ¿este monto es otro abono?
    function htmlRef(recibi, monto) {
        return `<div style="margin-top:8px;padding:8px;border:1px solid ${AMB};border-radius:6px">El Recibí de <b>${fmt(recibi)}</b> ya cuenta como pago de hoy. ¿Los <b>${fmt(monto)}</b> que escribiste son un abono adicional?` +
            `<div style="display:flex;gap:8px;margin-top:8px"><button data-f="refsi" style="flex:1;min-height:48px">Sí, otro abono</button><button class="g" data-f="refno" style="flex:1;min-height:48px">No, es el Recibí</button></div></div>`;
    }

    if (enNode) { module.exports = { resultadoPrevio, existenteHoy, estadoInicial, refHoy, abiertoDe, base, previsualizar, planPago, firmaDe, accion, registrarPago, datos, porCobrar, html, htmlControles, htmlRef }; return }
    if (!root.Creditos || !root.document) return console.warn('ficha.js: falta cargar creditos.js antes');

    // ---------- pantalla ----------
    // Envuelve paint, render y commit. Si algo falla antes de guardar, commit pasa a la capa de abajo (los diálogos de siempre).
    const cache = new Map(), estado = new Map(), hoyReal = () => new Date().toLocaleDateString('en-CA');
    let guardado = false;
    const deps = () => ({ motor: Creditos.motor, situacion: Creditos.situacion, delCliente: Creditos.delCliente, conCredito: Creditos.conCredito, norm, nombre: cname });
    const estadoDe = (c, f) => { const k = f + '|' + c.id; if (!estado.has(k)) estado.set(k, { ...estadoInicial(S, c.id, f), conf: '' }); return estado.get(k) };

    function contexto() {
        const c = cand[idx]; if (!c || c.nuevo) return null;
        const f = date, p = parseEntry($('#in').value), key = f + '|' + c.id;
        let d = cache.get(key);
        if (!d) { d = datos(S, c, f, hoyReal(), deps()); cache.set(key, d) }
        return { c, f, p, d, monto: p.k === 'p' ? r2((p.e || 0) + (p.s || 0)) : 0 };
    }
    function panel() {
        let el = document.getElementById('ficha');
        if (el) return el;
        el = document.createElement('div'); el.id = 'ficha'; el.className = 'hide';
        el.style.cssText = 'margin-top:8px;padding:8px 10px;border:1px solid var(--bd);border-radius:6px;font-size:14px';
        $('#sug').after(el);
        el.addEventListener('click', ev => {
            const t = ev.target.closest ? ev.target.closest('[data-f]') : null; if (!t) return;
            const a = t.dataset.f;
            try {
                guardado = false;
                if (a === 'guardar') { const x = contexto(); if (x && x.d.base) intentarGuardar(x); if (guardado) $('#in').focus() }
                else if (a === 'refsi') { const x = contexto(); if (x && x.d.refHoy && x.p.k === 'p' && x.monto > 0) { guardar(x, false, ''); $('#in').focus() } }
                else if (a === 'refno') { estado.clear(); $('#in').value = ''; cand = []; idx = 0; paint(); $('#in').focus() }
            } catch (e) { console.warn('ficha.js:', e) }
        });
        el.addEventListener('input', ev => {
            const t = ev.target; if (!t.dataset || t.dataset.f !== 'just') return;
            const x = contexto(); if (!x) return;
            estadoDe(x.c, x.f).just = t.value; // sin repintar: no se pierde el cursor
            const ok = t.value.trim() !== '', b = el.querySelector('[data-f=guardar]'), h = el.querySelector('[data-f=hint]');
            if (b) b.disabled = !ok; if (h) h.textContent = ok ? '' : 'Escribe la justificación para guardar';
        });
        el.addEventListener('change', ev => {
            const t = ev.target; if (!t.dataset || t.dataset.f !== 'adel') return;
            const x = contexto(); if (!x) return;
            const est = estadoDe(x.c, x.f); est.adel = t.checked; est.conf = ''; mostrar();
        });
        el.addEventListener('keydown', ev => {
            if (ev.key !== 'Enter' || !ev.target.dataset || ev.target.dataset.f !== 'just') return;
            ev.preventDefault();
            try { guardado = false; const x = contexto(); if (x && x.d.base) intentarGuardar(x); if (guardado) $('#in').focus() } catch (e) { console.warn('ficha.js:', e) }
        });
        return el;
    }
    function mostrar() {
        let el; try { el = panel() } catch (e) { return console.warn('ficha.js:', e) }
        try {
            const x = contexto();
            if (!x) { estado.clear(); el.classList.add('hide'); return }
            const { c, f, p, d, monto } = x, b = d.base;
            let pv = null, extra = '';
            if (monto > 0) {
                if (d.refHoy) { if (d.recibi > 0) extra = htmlRef(d.recibi, monto) }
                else if (b && b.tipo === 'fija') pv = previsualizar(b, f, monto, p.c, deps());
                else if (b) {
                    const est = estadoDe(c, f), plan = planPago(b, f, monto, p.c, est, deps());
                    pv = plan.cerrado ? { cerrado: true } : plan.pv;
                    extra = htmlControles(plan, est, plan.cerrado ? '' : firmaDe(monto, p.c, plan));
                }
            }
            el.innerHTML = html(cname(c), d, pv, monto) + extra;
            el.classList.remove('hide');
        } catch (e) { el.classList.add('hide'); console.warn('ficha.js:', e) }
    }
    function guardar(x, adel, just) {
        registrarPago(day(), x.c, cname(x.c), x.p, adel, just);
        guardado = true;
        estado.clear();
        $('#in').value = ''; cand = []; idx = 0; paint(); render();
        return true;
    }
    function intentarGuardar(x) {
        const est = estadoDe(x.c, x.f), plan = planPago(x.d.base, x.f, x.monto, x.p.c, est, deps());
        const a = accion(plan, est, plan.cerrado ? '' : firmaDe(x.monto, x.p.c, plan));
        if (a === 'guardar') return guardar(x, plan.adel, plan.just);
        if (a === 'confirmar') est.conf = firmaDe(x.monto, x.p.c, plan);
        mostrar();
        if (a === 'justificar') { const i = document.querySelector('#ficha [data-f=just]'); if (i) i.focus() }
        return true;
    }
    // true = lo manejó la ficha (aunque solo muestre el panel); false = que siga el commit de siempre
    function manejar() {
        const x = contexto();
        if (!x || x.p.k !== 'p' || !x.p.q || !(x.monto > 0) || x.d.error) return false;
        if (x.d.refHoy) {
            if (x.d.recibi > 0) { mostrar(); return true } // espera la respuesta del panel
            return guardar(x, false, '');                  // sin Recibí: abono normal del crédito anterior
        }
        if (!x.d.base || x.d.base.tipo === 'fija') return false;
        return intentarGuardar(x);
    }

    const paintPrev = paint;
    paint = function () { paintPrev(); mostrar() };
    const renderPrev = render;
    render = function () { cache.clear(); renderPrev(); mostrar() };
    const commitPrev = commit;
    commit = function () {
        guardado = false;
        let r = false;
        try { r = manejar() } catch (e) { console.warn('ficha.js:', e); if (guardado) return }
        if (!r) return commitPrev();
    };
    root.Ficha = { datos, porCobrar, planPago, accion, firmaDe, registrarPago, previsualizar, estadoInicial, html, htmlControles, htmlRef, deps, hoyReal };
})(this);