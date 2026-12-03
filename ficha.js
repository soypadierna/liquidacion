// Fase 2: ficha previa del cobro, SOLO LECTURA, sobre el registro rápido.
// Se carga DESPUÉS de lista.js. No guarda nada y no toca el modelo de datos ni nube.js.
// Estado y reparto salen siempre de Creditos.motor / Creditos.situacion (decisión 22).
(function (root) {
    const enNode = typeof module !== 'undefined';
    const sumar = (f, d) => { const x = new Date(f + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10) };
    const r2 = x => Math.round(x * 100) / 100;
    const fmt = x => String(r2(x));
    const corta = f => f.slice(8) + '/' + f.slice(5, 7);
    const esc = x => String(x).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const porFecha = (a, b) => a.fecha.localeCompare(b.fecha) || a.n - b.n;
    const TIPO = { interes: 'Solo interés', intcap: 'Interés + capital', fija: 'Cuotas fijas' };
    const ROJO = '#d6453d', AMB = '#c27a00', VERDE = '#0f9d6b', AZUL = '#2f7de1';

    // ---------- lógica pura (se prueba en Node) ----------
    // deps = { motor(m), situacion(x, f), delCliente(id), conCredito(), norm(s), nombre(c) }

    // Resultado del último día anterior en que el cliente tuvo pago, "no dio", Andrés o resultado de la lista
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
    // Registro que el cliente ya tiene en la fecha de trabajo (un solo registro por cliente y día)
    function existenteHoy(S, id, f) {
        const x = ((S.days[f] || {}).e || []).find(z => z.id === id);
        if (!x) return null;
        if (x.k === 'p') return 'pago de hoy: ' + [x.e ? 'efectivo ' + fmt(x.e) : '', x.s ? 'sinpe ' + fmt(x.s) : ''].filter(Boolean).join(' + ') + (x.c ? ' (cancela)' : '');
        return x.k === 'x' ? 'marcado «no pagó»' : x.k === 'a' ? 'marcado «pagó a Andrés»' : null;
    }
    // ¿Se refinanció a este cliente en la fecha de trabajo?
    function refHoy(S, c, f, deps) {
        return ((S.days[f] || {}).ref || []).find(o => o.cr ? o.cr.cli === c.id : deps.norm(o.n) === deps.norm(deps.nombre(c))) || null;
    }
    // Crédito abierto del cliente sin contar el pago que ya tenga ese día (se va a reemplazar). Mismo criterio que creditos.js
    function abiertoDe(lista, f, deps) {
        const l = lista.filter(c => c.desde <= f || c.inicio <= f);
        for (let i = l.length - 1; i >= 0; i--) {
            const x = l[i], m = { ...x.motor, pagos: x.motor.pagos.filter(p => p.fecha !== f) };
            if (!deps.situacion({ ...x, motor: m }, f).cerrado) return x;
        }
        return null;
    }
    // Estado del crédito ANTES del pago de hoy. null si está cerrado.
    function base(x, f, hoy, deps) {
        const mb = { ...x.motor, pagos: x.motor.pagos.filter(p => p.fecha !== f) };
        const s = deps.situacion({ ...x, motor: mb }, f);
        if (s.cerrado) return null;
        const MT = deps.motor(mb), e = s.e, limite = f > hoy ? sumar(hoy, 1) : f;
        const cuotas = e.cuotas.slice().sort(porFecha);
        if (mb.tipo) {
            const atr = cuotas.filter(q => q.fecha < limite && !q.cerrada), delDia = cuotas.filter(q => q.fecha === f);
            const hoyQ = delDia.find(q => !q.cerrada), prox = cuotas.find(q => q.fecha > f && !q.cerrada);
            const atrMonto = atr.reduce((t, q) => t + q.interes - q.pagado, 0) / 100, hoyInt = hoyQ ? (hoyQ.interes - hoyQ.pagado) / 100 : 0;
            return {
                mb, tipo: mb.tipo, capital: e.capital, deuda: e.deuda, cancelar: MT.cancelarMonto(mb, f), cuotaInteres: e.cuotaMinima,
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
    // Cómo se repartiría un pago de "monto" hoy (sin adelanto). c = marca de cancelar.
    function previsualizar(b, f, monto, c, deps) {
        const mm = { ...b.mb, pagos: [...b.mb.pagos, { fecha: f, monto, c: !!c }] };
        const est = deps.motor(mm).estado(mm, f);
        if (b.tipo === 'fija') return { saldoDespues: r2(est.saldo), exceso: est.saldo < 0 ? r2(-est.saldo) : 0, cancelo: !!c || est.saldo <= 0, diferencia: c && est.saldo > 0 ? r2(est.saldo) : 0 };
        const a = est.aplicados.find(z => z.i === mm.pagos.length - 1);
        if (!a) return { cerrado: true };
        return {
            interes: a.interes, deuda: a.deuda, capital: a.capital, faltante: a.faltante, aDeuda: a.aDeuda, desdeCapital: a.desdeCapital,
            sobra: a.sobra, cancelo: a.cancelo, diferencia: a.diferencia, capitalDespues: est.capital, deudaDespues: est.deuda
        };
    }
    // Todo lo de un cliente en la fecha de trabajo. Nunca lanza: un error se muestra en la ficha y el registro sigue igual.
    function datos(S, c, f, hoy, deps) {
        const out = { previo: resultadoPrevio(S, c.id, f), existente: existenteHoy(S, c.id, f), refHoy: false, sinDatos: false, base: null, error: '' };
        try {
            if (refHoy(S, c, f, deps)) { out.refHoy = true; return out }
            const x = abiertoDe(deps.delCliente(c.id), f, deps);
            if (!x) { out.sinDatos = !deps.conCredito().has(c.id); return out }
            out.base = base(x, f, hoy, deps);
        } catch (e) { out.error = e.message }
        return out;
    }

    // ---------- texto de la ficha ----------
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
            fila('Interés (cuota y atrasadas)', pv.interes) + fila('Deuda por faltante', pv.deuda) + fila('Capital', pv.capital) +
            `<div style="display:flex;justify-content:space-between"><span class="mut">Capital después</span><b>${fmt(pv.capitalDespues)}</b></div>` +
            (pv.deudaDespues > 0 ? `<div style="display:flex;justify-content:space-between"><span class="mut">Deuda después</span><b>${fmt(pv.deudaDespues)}</b></div>` : '') + '</div>';
        if (pv.faltante > 0) h += aviso(`⚠ Faltan ${fmt(pv.faltante)} del interés de hoy${pv.aDeuda ? `: quedan como deuda ${fmt(pv.aDeuda)}` : ''}${pv.desdeCapital ? ` · salen de capital ${fmt(pv.desdeCapital)}` : ''}. Pedirá justificación.`, ROJO);
        if (pv.sobra > 0) h += aviso(`⚠ El pago supera la deuda total en ${fmt(pv.sobra)}. Por ahora el registro rápido lo rechaza.`, AMB);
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

    if (enNode) { module.exports = { resultadoPrevio, existenteHoy, refHoy, abiertoDe, base, previsualizar, datos, html }; return }
    if (!root.Creditos || !root.document) return console.warn('ficha.js: falta cargar creditos.js antes');

    // ---------- pantalla ----------
    // Envuelve paint (sugerencias del registro rápido) y render. Todo en try/catch: si falla, el registro queda como hoy.
    const cache = new Map(), hoyReal = () => new Date().toLocaleDateString('en-CA');
    const deps = () => ({ motor: Creditos.motor, situacion: Creditos.situacion, delCliente: Creditos.delCliente, conCredito: Creditos.conCredito, norm, nombre: cname });
    function panel() {
        let el = document.getElementById('ficha');
        if (!el) {
            el = document.createElement('div'); el.id = 'ficha'; el.className = 'hide';
            el.style.cssText = 'margin-top:8px;padding:8px 10px;border:1px solid var(--bd);border-radius:6px;font-size:14px';
            $('#sug').after(el);
        }
        return el;
    }
    function mostrar() {
        let el; try { el = panel() } catch (e) { return console.warn('ficha.js:', e) }
        try {
            const c = cand[idx];
            if (!c || c.nuevo) { el.classList.add('hide'); return }
            const f = date, hoy = hoyReal(), p = parseEntry($('#in').value), key = f + '|' + c.id;
            let d = cache.get(key);
            if (!d) { d = datos(S, c, f, hoy, deps()); cache.set(key, d) }
            const monto = p.k === 'p' ? r2((p.e || 0) + (p.s || 0)) : 0;
            const pv = monto > 0 && d.base ? previsualizar(d.base, f, monto, p.c, deps()) : null;
            el.innerHTML = html(cname(c), d, pv, monto);
            el.classList.remove('hide');
        } catch (e) { el.classList.add('hide'); console.warn('ficha.js:', e) }
    }
    const paintPrev = paint;
    paint = function () { paintPrev(); mostrar() };
    const renderPrev = render;
    render = function () { cache.clear(); renderPrev(); mostrar() };
})(this);