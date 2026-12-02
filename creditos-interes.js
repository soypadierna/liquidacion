// Cambio 3a: formulario "Nuevo" para créditos de solo interés e interés + capital.
// Cambio 3a-2: completar un cliente EXISTENTE con esos tipos (botón "Interés…" en la pestaña Créditos),
//   con sus abonos con fecha (pagos comunes en S.days[fecha].e) y los recálculos del interés.
// Se carga DESPUÉS de creditos.js y de motor-interes.js.
// Hasta conectar la pantalla completa (cambio 3c) está INACTIVO: solo corre en un navegador de prueba con
//   localStorage.liq_interes = '1'
// Los créditos normales no cambian: sus formularios y botones siguen igual.
// ATENCIÓN (hasta el 3c-1): Creditos.delCliente pasa las altas al motor normal, que no entiende estos tipos y
// lanza un error. La lista lo muestra por cliente; la pestaña Créditos puede fallar al dibujar. Es esperado.
(function (root) {
    const enNode = typeof module !== 'undefined';
    const M = enNode ? require('./motor.js') : root.Motor;
    const I = enNode ? require('./motor-interes.js') : root.Interes;
    const C = x => Math.round(x * 100);
    const TIPOS = { interes: 'Solo interés (semanal)', intcap: 'Interés + capital' };
    const num = x => Number(String(x).trim().replace(',', '.'));
    const dias = t => String(t || '').split(/[^0-9]+/).filter(Boolean).map(Number);
    const dom = f => new Date(f + 'T12:00:00Z').getUTCDay() === 0;
    const fechaOk = f => /^\d{4}-\d\d-\d\d$/.test(f) && !isNaN(new Date(f + 'T12:00:00Z')) && new Date(f + 'T12:00:00Z').toISOString().slice(0, 10) === f;

    // ---------- lógica pura (se prueba en Node) ----------
    // d = { tipo, base (número), pct, fr, cap, df, pc } con lo escrito en el formulario; hoy = fecha del crédito.
    // Devuelve { error } o { ok, interes, fechas, extras, compat }.
    // extras = lo que se agrega al registro Nuevo. compat = valores de cuota/total/plazo para que el formulario
    // base y el motor normal vean un crédito plausible (el motor de interés no los usa).
    function preparar(d, hoy) {
        const tipo = d.tipo;
        if (!TIPOS[tipo]) return { error: 'Tipo de crédito no válido' };
        if (!(C(d.base) > 0)) return { error: 'La base debe ser mayor que 0' };
        const pct = num(d.pct);
        if (!(pct > 0) || pct > 100) return { error: 'Interés %: escribe un número entre 0 y 100' };
        const fijos = dias(d.df), fr0 = String(d.fr || '').trim().toLowerCase(), cap0 = String(d.cap || '').trim();
        let frecuencia, cap = 0;
        if (tipo === 'interes') {
            if (fr0 || cap0 || fijos.length) return { error: 'El solo interés es semanal y no usa capital pactado ni días fijos' };
            frecuencia = 'semanal';
        } else {
            frecuencia = fr0 === 's' ? 'semanal' : fr0 === 'q' ? 'quincenal' : null;
            if (!frecuencia) return { error: 'Frecuencia: escribe s (semanal) o q (quincenal)' };
            cap = num(cap0);
            if (!(cap > 0) || cap > d.base) return { error: 'Capital por cuota: debe ser mayor que 0 y no mayor que la base' };
            if (fijos.length && (frecuencia !== 'quincenal' || !fijos.every(x => x >= 1 && x <= 31))) return { error: 'Revisa los días fijos: solo quincenal y de 1 a 31' };
        }
        const pc = String(d.pc || '').trim();
        if (pc && (!fechaOk(pc) || pc <= hoy || dom(pc))) return { error: 'Primera cuota: usa AAAA-MM-DD, posterior a la fecha del crédito y que no sea domingo' };
        const modo = frecuencia === 'quincenal' && fijos.length ? 'fijas' : 'cada15';
        const primera = pc || M.primeraCuota(hoy, frecuencia, modo, fijos);
        const cr = { tipo, frecuencia, modo, diasFijos: fijos, base: d.base, pct, primera, capCuota: cap, pagos: [], reagendas: [], recalculos: [] };
        let cuotas; try { cuotas = I.calendario(cr, hoy) } catch (e) { return { error: e.message } }
        const ic = I.interesInicial(cr);
        if (!(ic > 0)) return { error: 'El interés por cuota da 0: revisa la base y el interés' };
        const interes = ic / 100, nq = Math.max(1, Math.ceil(C(d.base) / ic)), pu = frecuencia === 'quincenal' ? 'q' : 's';
        return {
            ok: true, interes, fechas: cuotas.slice(0, 4).map(q => q.fecha), primera, modo, fijos,
            extras: { tipo, pct, fr: frecuencia, cap },
            compat: { q: String(interes), t: String(d.base), p: nq + pu }
        };
    }

    // ---------- cliente EXISTENTE (3a-2) ----------
    const r2 = x => Math.round(x * 100) / 100;
    const f2 = x => String(r2(x));
    const ADELANTO = new Set(['adelanto', 'si', 'sí', 'a', '1']);
    // Igual que amt() de index.html: 5, s3, 5 s3, coma decimal. null si no es válido.
    function parseMonto(t) {
        const tk = String(t).trim().replace(',', '.').split(/\s+/); let e = 0, s = 0;
        for (const w of tk) { const m = w.match(/^(s)?(\d+(?:\.\d+)?)$/i); if (!m) return null; m[1] ? s += +m[2] : e += +m[2] }
        return (e || s) ? { e, s } : null;
    }
    // d = { tipo, base (número), pct, fr, cap, df, pc, inicio, recalculos (texto), abonos (texto) }
    // hoy = fecha real de hoy. ocupados = fechas en que el cliente ya tiene cualquier registro.
    // previos = pagos del cliente ya registrados [{ fecha, e, s, c, adelanto, just }] (el motor los usa también).
    // Devuelve { error } o { ok, alta, pagos, resumen, avisos, fechas, interes }. No modifica nada.
    function prepararExistente(d, hoy, ocupados, previos) {
        const inicio = String(d.inicio || '').trim();
        if (!fechaOk(inicio)) return { error: 'Fecha de inicio: usa AAAA-MM-DD' };
        if (inicio > hoy) return { error: 'La fecha de inicio no puede ser futura' };
        const p = preparar({ tipo: d.tipo, base: d.base, pct: d.pct, fr: d.fr, cap: d.cap, df: d.df, pc: d.pc }, inicio);
        if (p.error) return p;
        // recálculos del interés (solo solo-interés)
        const rec = String(d.recalculos || '').split(/[\s,;]+/).filter(Boolean);
        if (rec.length && p.extras.tipo !== 'interes') return { error: 'Los recálculos de interés son solo del crédito de solo interés' };
        for (const f of rec) if (!fechaOk(f) || f < inicio || f > hoy) return { error: `Recálculo "${f}": usa AAAA-MM-DD, entre el inicio y hoy` };
        if (new Set(rec).size !== rec.length) return { error: 'Hay fechas de recálculo repetidas' };
        rec.sort();
        // abonos: una línea por abono
        const nuevos = [], vistos = new Set(), domingos = [];
        const lineas = String(d.abonos || '').split(/\r?\n/);
        for (let i = 0; i < lineas.length; i++) {
            if (!lineas[i].trim()) continue;
            const campos = lineas[i].split(/;|\t/).map(x => x.trim()), L = `Línea ${i + 1}`;
            const f = campos[0], m = parseMonto(campos[1] || ''), ad = (campos[2] || '').toLowerCase(), just = campos.slice(3).filter(Boolean).join('; ');
            if (!fechaOk(f)) return { error: `${L}: la fecha debe ser AAAA-MM-DD` };
            if (f < inicio) return { error: `${L}: ${f} es anterior al inicio del crédito (${inicio})` };
            if (f > hoy) return { error: `${L}: ${f} es posterior a hoy` };
            if (!m) return { error: `${L}: monto no válido (usa 5, s3 o 5 s3)` };
            if (ad && !ADELANTO.has(ad)) return { error: `${L}: en la columna adelanto escribe "adelanto" o déjala vacía` };
            if (vistos.has(f)) return { error: `${L}: ${f} está repetida; un cliente tiene un solo registro por día (suma los montos en una sola línea)` };
            vistos.add(f); if (dom(f)) domingos.push(f);
            nuevos.push({ fecha: f, e: m.e, s: m.s, adelanto: !!ad, just });
        }
        const ocup = new Set(ocupados || []), ya = nuevos.map(x => x.fecha).filter(f => ocup.has(f)).sort();
        if (ya.length) return { error: `Ese cliente ya tiene un registro en: ${ya.join(', ')}. No se sobrescribe: quita esas líneas (o borra ese registro del día) y vuelve a intentar. No se guardó nada.` };
        // reconstrucción con el motor: lo ya registrado desde el inicio + los abonos nuevos
        const prev = (previos || []).filter(x => x.fecha >= inicio && x.fecha <= hoy);
        const pagos = [
            ...prev.map(x => ({ fecha: x.fecha, monto: r2((x.e || 0) + (x.s || 0)), c: !!x.c, adelanto: !!x.adelanto, just: x.just || '' })),
            ...nuevos.map(x => ({ fecha: x.fecha, monto: r2(x.e + x.s), adelanto: x.adelanto, just: x.just }))
        ].sort((a, b) => a.fecha.localeCompare(b.fecha));
        const alta = {
            desde: inicio, tipo: p.extras.tipo, frecuencia: p.extras.fr, modo: p.modo, diasFijos: p.fijos,
            base: d.base, pct: p.extras.pct, primera: p.primera, capCuota: p.extras.cap, recalculos: rec.map(fecha => ({ fecha }))
        };
        let est; try { est = I.estado({ ...alta, pagos, reagendas: [] }, hoy) } catch (e) { return { error: e.message } }
        const sob = est.aplicados.find(a => a.sobra > 0);
        if (sob) return { error: `El abono del ${sob.fecha} supera lo que se debía (sobran ${f2(sob.sobra)}). Revisa los montos.` };
        if (est.cierre) return { error: `Con estos abonos el crédito quedaría cancelado el ${est.cierre.fecha} (capital 0): no es un crédito activo.` };
        const cuotas = [...est.cuotas].sort((a, b) => a.fecha.localeCompare(b.fecha));
        const atr = cuotas.filter(q => q.fecha < hoy && !q.cerrada), prox = cuotas.find(q => !q.cerrada && q.fecha >= hoy);
        const suma = k => r2(est.aplicados.reduce((t, a) => t + a[k], 0));
        const sinJust = est.aplicados.filter(a => a.sinJustificar).map(a => a.fecha);
        const tot = { e: 0, s: 0 }; [...prev, ...nuevos].forEach(x => { tot.e += C(x.e || 0); tot.s += C(x.s || 0) });
        const avisos = [];
        if (domingos.length) avisos.push('Abonos en domingo: ' + domingos.join(', '));
        if (sinJust.length) avisos.push('Faltante de interés sin justificación el: ' + sinJust.join(', '));
        return {
            ok: true, alta, pagos: nuevos, avisos, fechas: p.fechas, interes: p.interes,
            resumen: {
                capital: est.capital, deuda: est.deuda, cuotaMinima: est.cuotaMinima, pactado: est.pactado,
                atrasadas: atr.length, desde: atr.length ? atr[0].fecha : null, proxima: prox ? prox.fecha : null,
                abonosNuevos: nuevos.length, abonosPrevios: prev.length, efectivo: tot.e / 100, sinpe: tot.s / 100,
                interes: suma('interes'), capitalPagado: suma('capital'), adelanto: suma('adelanto'), faltantes: suma('faltante'), sinJustificar: sinJust
            }
        };
    }
    // Texto del cuadro de confirmación (el asesor lo compara con el papel)
    function textoResumen(nombre, r) {
        const s = r.resumen, a = r.alta, ic = a.tipo === 'intcap';
        return [
            nombre, `${TIPOS[a.tipo]} · inicio ${a.desde} · capital inicial ${f2(a.base)} · ${f2(a.pct)}%${ic ? ' mensual' : ' por semana'}`,
            `Capital actual: ${f2(s.capital)}${s.deuda ? ` · deuda por faltante: ${f2(s.deuda)}` : ''}`,
            `Interés por cuota: ${f2(s.cuotaMinima)}${ic ? ` · capital pactado: ${f2(a.capCuota)}` : ''}`,
            s.atrasadas ? `ATRASADAS: ${s.atrasadas} desde ${s.desde}` : 'Al día (sin cuotas atrasadas)',
            `Próxima cuota: ${s.proxima || '—'}`,
            `Abonos: ${s.abonosNuevos} nuevos + ${s.abonosPrevios} ya registrados · efectivo ${f2(s.efectivo)} · SINPE ${f2(s.sinpe)}`,
            `Aplicado a interés ${f2(s.interes)} y a capital ${f2(s.capitalPagado)}${s.adelanto ? ` (adelanto ${f2(s.adelanto)})` : ''}`,
            ...(a.recalculos.length ? [`Recálculos del interés: ${a.recalculos.map(x => x.fecha).join(', ')}`] : []),
            ...r.avisos.map(x => '⚠️ ' + x), '', '¿Es correcto? Se guardan los abonos nuevos como pagos de sus días.'
        ].join('\n');
    }
    const diaVacio = () => ({ base: '', km: '', e: [], ref: [], nue: [], gas: [], ext: [], notas: '' });
    // Guarda: crea los días que falten con la estructura completa, agrega los pagos y la alta. Todo o nada.
    function aplicarExistente(S, c, nombre, r, id, ruta) {
        if (r.pagos.some(p => S.days[p.fecha] && S.days[p.fecha].e.some(x => x.id === c.id))) throw new Error('Un día ya tiene un registro de este cliente: no se guardó nada');
        r.pagos.forEach(p => {
            const d = S.days[p.fecha] = S.days[p.fecha] || diaVacio();
            const x = { id: c.id, nm: nombre, e: p.e, s: p.s, k: 'p', c: 0 };
            if (p.adelanto) x.adelanto = true;
            if (p.just) x.just = p.just;
            d.e.push(x);
        });
        S.altas = S.altas || []; S.altas.push({ id, cli: c.id, ...r.alta });
        if (ruta) c.route = ruta;
        c.inactivo = false;
    }

    if (enNode) { module.exports = { preparar, prepararExistente, aplicarExistente, parseMonto, textoResumen }; return }
    let activo = false; try { activo = localStorage.liq_interes === '1' } catch (e) { }
    if (!activo) return;
    if (!I) return console.warn('creditos-interes.js: falta cargar motor-interes.js antes');

    // ---------- pantalla (solo navegador de prueba) ----------
    const el = (k = 'nue') => $('#f-' + k);
    const primero = f => f.querySelector('.grid input');
    const hayTexto = f => [...f.querySelectorAll('.grid input')].some(i => i.value.trim());
    const descartar = f => !f.classList.contains('hide') && hayTexto(f) && !confirm('Se descartará lo escrito en el formulario abierto. ¿Seguir?');

    function abrir(tipo, forzar, kind = 'nue') {
        const f = el(kind);
        if (!forzar && !f.classList.contains('hide')) {
            if (f.dataset.tipo === tipo && !f.dataset.ed) return primero(f).focus();
            if (descartar(f)) return;
        }
        delete f.dataset.ed; f.dataset.kind = kind; f.dataset.tipo = tipo;
        const ic = tipo === 'intcap';
        const campos = (kind === 'ref' ? FR : FN).filter(([x]) => !['q', 'p', 't'].includes(x) && !(x === 'df' && !ic)).flatMap(([x, l]) => x === 'i'
            ? [['i', ic ? 'Interés % por MES (ej. 20)' : 'Interés % por semana (ej. 10)'], ...(ic ? [['fr', 'Frecuencia: s semanal · q quincenal'], ['cap', 'Capital por cuota']] : [])]
            : [[x, l]]);
        // q, p, t (y df en solo interés) existen ocultos porque el formulario base los lee
        const ocultos = ['p', 'q', 't', ...(ic ? [] : ['df'])];
        f.innerHTML = `<div class="hide">${ocultos.map(x => `<input data-k="${x}">`).join('')}</div><div class="grid">${campos.map(([x, l]) => `<label class="mut">${l}<input data-k="${x}" style="width:100%" autocomplete="off" ${x === 'n' ? 'list="cl"' : ''}></label>`).join('')}</div><div class="mut">${kind === 'ref' ? 'Refinanciar a ' : ''}${TIPOS[tipo]} · Enter = siguiente · último Enter = guarda · Esc = cancela.</div>`;
        f.classList.remove('hide'); primero(f).focus()
    }

    // El formulario normal siempre se abre limpio, aunque el de interés estuviera abierto
    const formPrev = form;
    form = function (k, force) {
        const f = $('#f-' + k);
        if ((k === 'nue' || k === 'ref') && f.dataset.tipo) { if (descartar(f)) return; delete f.dataset.tipo; return formPrev(k, true) }
        return formPrev(k, force)
    };
    // El cálculo automático de total/cuota es solo de los créditos normales
    const calcPrev = calc;
    calc = function (f) { if (!f.dataset.tipo) return calcPrev(f) };

    const guardarPrev = saveForm;
    saveForm = function (f) {
        const tipo = f.dataset.tipo; if (!tipo) return guardarPrev(f);
        const inp = x => f.querySelector(`[data-k=${x}]`), v = x => inp(x) ? inp(x).value.trim() : '';
        const base = amt(v('b'));
        if (!v('n') || !base) return alert('Faltan datos: nombre y base');
        if (!inp('i').dataset.m) return alert('Escribe el interés %: en estos créditos no hay valor automático');
        const r = preparar({ tipo, base: base.m, pct: v('i'), fr: v('fr'), cap: v('cap'), df: v('df'), pc: v('pc') }, date);
        if (r.error) return alert(r.error);
        const detalle = tipo === 'intcap' ? ` (${v('i')}% mensual ÷ ${r.extras.fr === 'semanal' ? 4 : 2})\nCapital pactado por cuota: ${n(r.extras.cap)}` : ` (${v('i')}% por semana)`;
        if (!confirm(`${v('n')}\n${TIPOS[tipo]}\nInterés por cuota: ${n(r.interes)}${detalle}\nPrimeras cuotas: ${r.fechas.join(', ')}\n\n¿Es correcto?`)) return;
        inp('q').value = r.compat.q; inp('t').value = r.compat.t; inp('p').value = r.compat.p;
        const kind = f.dataset.kind || 'nue', ed = f.dataset.ed, lista = day()[kind], pos = ed !== undefined ? +ed : lista.length;
        const antes = ed !== undefined ? lista[pos] : null; // recalculos y cambiosCap no están en el formulario: no se pueden perder al editar
        guardarPrev(f);
        if (!f.classList.contains('hide')) return; // no se guardó (hubo un aviso)
        Object.assign(lista[pos], r.extras);
        if (antes) ['recalculos', 'cambiosCap'].forEach(k => { if (antes[k]) lista[pos][k] = antes[k] })
    };

    const editarPrev = edit;
    edit = function (k, i) {
        const o = (k === 'nue' || k === 'ref') ? day()[k][i] : null;
        if (!o || !o.tipo) return editarPrev(k, i);
        abrir(o.tipo, true, k);
        const f = el(k); f.dataset.ed = i;
        const ch = a => { if (!a) return ''; const z = es(a); return [z.e ? n(z.e) : '', z.s ? 's' + n(z.s) : ''].filter(Boolean).join(' ') };
        Object.entries({ n: o.n, rc: ch(o.rc), en: ch(o.en), jr: o.jr, b: ch(o.b), i: o.i, fr: o.fr === 'quincenal' ? 'q' : o.fr === 'semanal' ? 's' : '', cap: o.cap || '', tel: o.tel, dir: o.dir, ub: o.ub, r1: o.r1, r2: o.r2, nota: o.nota, pc: o.pc, df: o.df })
            .forEach(([x, val]) => { const c = f.querySelector(`[data-k=${x}]`); if (c && val) { c.value = val; if (x === 'i') c.dataset.m = 1 } })
    };

    const b1 = document.createElement('button'), b2 = document.createElement('button');
    b1.className = b2.className = 'g'; b1.textContent = '+ Solo interés (Alt+3)'; b2.textContent = '+ Interés + capital (Alt+4)';
    b1.onclick = () => abrir('interes'); b2.onclick = () => abrir('intcap');
    $('#bnue').after(b1, b2);
        const b3 = document.createElement('button'), b4 = document.createElement('button');
    b3.className = b4.className = 'g'; b3.textContent = '↻ Refinanciar a solo interés (Alt+5)'; b4.textContent = '↻ Refinanciar a interés + capital (Alt+6)';
    b3.onclick = () => abrir('interes', false, 'ref'); b4.onclick = () => abrir('intcap', false, 'ref');
    $('#bref').after(b3, b4);
    document.addEventListener('keydown', e => {
        if (!e.altKey) return;
        if (e.code === 'Digit3') { e.preventDefault(); abrir('interes') }
        if (e.code === 'Digit4') { e.preventDefault(); abrir('intcap') }
                if (e.code === 'Digit5') { e.preventDefault(); abrir('interes', false, 'ref') }
        if (e.code === 'Digit6') { e.preventDefault(); abrir('intcap', false, 'ref') }
    });

        // ---------- 3c-2: registrar pagos de tipos nuevos con el reparto a la vista ----------
    // Solo cambia el registro rápido cuando el cliente tiene un crédito ABIERTO de interés y el registro es un pago.
    // Todo lo demás (créditos normales, x, a, clientes nuevos) sigue por el commit original.
    const commitPrev = commit;
    const r2c = x => Math.round(x * 100) / 100;
    // Crédito de interés abierto del cliente, sin contar el pago que ya tenga hoy (se va a reemplazar)
    function abiertoInteres(c) {
        try {
            const l = Creditos.delCliente(c.id).filter(x => x.inicio <= date);
            for (let i = l.length - 1; i >= 0; i--) {
                const x = l[i];
                if (!x.motor.tipo) { if (!Creditos.situacion(x, date).cerrado) return null; continue }
                if (x.ref && x.ref.inicio <= date) continue;
                const m = { ...x.motor, pagos: x.motor.pagos.filter(p => p.fecha !== date) }, e = I.estado(m, date);
                if (e.cierre || (m.cierre && m.cierre.fecha < date)) continue;
                return x
            }
        } catch (e) { }
        return null
    }

    // Reparto del pago de hoy: reemplaza el que el cliente ya tenga hoy
    function simular(x, monto, extra) {
        const m = { ...x.motor, pagos: x.motor.pagos.filter(p => p.fecha !== date) };
        m.pagos.push({ fecha: date, monto, ...extra });
        const est = I.estado(m, date);
        return { est, pv: est.aplicados.find(a => a.i === m.pagos.length - 1) || null }
    }
    function detalle(nombre, monto, s) {
        const a = s.pv, e = s.est;
        return [
            `${nombre} · pago ${n(monto)}`,
            `Interés: ${n(a.interes)}${a.adelanto ? ` (incluye adelanto ${n(a.adelanto)})` : ''}`,
            ...(a.deuda ? [`Deuda por faltante: ${n(a.deuda)}`] : []),
            `Capital abonado: ${n(a.capital)}`,
            ...(a.faltante ? [`Faltó interés del día: ${n(a.faltante)} → de lo abonado a capital ${n(a.desdeCapital)}, a deuda ${n(a.aDeuda)}`] : []),
            a.cancelo ? `CANCELA el crédito${a.diferencia ? ` (diferencia ${n(a.diferencia)})` : ''}` : `Queda: capital ${n(e.capital)}${e.deuda ? ` · deuda ${n(e.deuda)}` : ''} · interés próxima cuota ${n(e.cuotaMinima)}`
        ].join('\n')
    }
    commit = function () {
        const p = parseEntry($('#in').value), c = cand[idx];
        if (!p.k || !p.q || !c || c.nuevo || p.k !== 'p') return commitPrev();
        const x = abiertoInteres(c); if (!x) return commitPrev();
        const monto = r2c((p.e || 0) + (p.s || 0)), base = { c: !!p.c };
        let s = simular(x, monto, base);
        if (!s.pv) return alert('No se puede calcular el pago: el crédito ya está cerrado.');
        if (s.pv.sobra > 0) return alert(`El pago supera lo que se debe en ${n(s.pv.sobra)}. Revisa el monto.`);
        // Adelanto: solo si el asesor lo marca y solo si cambia algo
        let adel = false;
        const s1 = simular(x, monto, { ...base, adelanto: true });
        if (s1.pv && (s1.pv.interes !== s.pv.interes || s1.pv.capital !== s.pv.capital)) {
            adel = confirm(`Hay sobrante después del interés.\n\nSIN adelanto → interés ${n(s.pv.interes)} · capital ${n(s.pv.capital)}\nCON adelanto → interés ${n(s1.pv.interes)} · capital ${n(s1.pv.capital)}\n\nAceptar = ADELANTAR cuotas · Cancelar = todo el sobrante a capital`);
            if (adel) s = s1
        }
        let just = '';
        if (s.pv.faltante > 0) {
            just = (prompt(`El pago no cubre el interés del día (faltan ${n(s.pv.faltante)}).\nEscribe la justificación (obligatoria):`) || '').trim();
            if (!just) return alert('No se guardó: falta la justificación del faltante')
        }
        if (!confirm(detalle(cname(c), monto, s) + (just ? `\nJustificación: ${just}` : '') + '\n\n¿Guardar?')) return;
        commitPrev();
        const y = day().e.find(z => z.id === c.id);
        if (y) { if (adel) y.adelanto = true; if (just) y.just = just; render() }
    };

    // ---------- 3a-2: completar un cliente existente (pestaña Créditos) ----------
    const tabCre = document.getElementById('cre');
    if (!tabCre) return console.warn('creditos-interes.js: falta la pestaña Créditos (creditos.js debe cargarse antes)');
    const uid2 = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const nk2 = x => norm(String(x)).replace(/\s+/g, ' ').trim();
    const hoyReal = () => new Date().toLocaleDateString('en-CA');
    const frm = () => $('#cralta');

    // creditos.js dibuja la lista con innerHTML (también desde el buscador), así que el botón se vuelve a poner
    // cada vez que cambia la lista. Es idempotente: si ya está, no toca nada (no hay bucle).
    function inyectar() {
        tabCre.querySelectorAll('#crf [data-a=alta], #crl [data-a=alta]').forEach(b => {
            const sig = b.nextElementSibling;
            if (sig && sig.dataset.a === 'ai-abrir') return;
            const x = document.createElement('button'); x.className = 'g'; x.dataset.a = 'ai-abrir'; x.dataset.id = b.dataset.id; x.textContent = 'Interés…';
            b.after(x)
        })
    }
    const obs = new MutationObserver(inyectar);
    ['#crf', '#crl'].forEach(s => { const el = $(s); if (el) obs.observe(el, { childList: true, subtree: true }) });
    inyectar();

    function ajustar() {
        const el = frm(), t = el.querySelector('[name=tipo]').value;
        el.querySelectorAll('.ai-ic').forEach(x => { x.classList.toggle('hide', t !== 'intcap'); if (t !== 'intcap') x.querySelectorAll('input,select').forEach(i => i.value = '') });
        el.querySelectorAll('.ai-si').forEach(x => { x.classList.toggle('hide', t !== 'interes'); if (t !== 'interes') x.querySelectorAll('textarea').forEach(i => i.value = '') })
    }
    function abrirForm(id) {
        const c = S.clients.find(x => x.id === id); if (!c) return;
        const el = frm();
        if (!el.classList.contains('hide') && el.dataset.aiCli !== id && !confirm('Se descartará el formulario abierto. ¿Seguir?')) return;
        el.classList.remove('hide'); el.dataset.aiCli = id; delete el.dataset.id;
        el.innerHTML = `<h3>Completar con crédito de interés: ${esc(cname(c))}</h3>
        <div class="mut">Capital INICIAL del crédito, su fecha de inicio real y todos sus abonos. En prueba: no usar con datos reales hasta el cambio 3c.</div>
        <div class="grid">
        <label class="mut">Tipo<select name="tipo" style="width:100%"><option value="">Elegir...</option><option value="interes">Solo interés (semanal)</option><option value="intcap">Interés + capital</option></select></label>
        <label class="mut">Ruta<input name="ruta" style="width:100%"></label>
        <label class="mut">Fecha de inicio real<input name="inicio" type="date" style="width:100%"></label>
        <label class="mut">Capital inicial (base)<input name="base" inputmode="decimal" style="width:100%"></label>
        <label class="mut">Interés % (por semana en solo interés · por MES en interés + capital)<input name="pct" inputmode="decimal" style="width:100%"></label>
        <label class="mut ai-ic hide">Frecuencia<select name="fr" style="width:100%"><option value="">Elegir...</option><option value="s">semanal</option><option value="q">quincenal</option></select></label>
        <label class="mut ai-ic hide">Capital pactado por cuota<input name="cap" inputmode="decimal" style="width:100%"></label>
        <label class="mut ai-ic hide">Quincena fija: 15,30 (vacío = cada 15)<input name="df" style="width:100%"></label>
        <label class="mut">Primera cuota (vacío = automática desde el inicio)<input name="pc" type="date" style="width:100%"></label></div>
        <label class="mut ai-si hide">Fechas en que se recalculó el interés (una por línea, AAAA-MM-DD; vacío = ninguna)<textarea name="recalculos" rows="2"></textarea></label>
        <label class="mut">Abonos, una línea por abono: fecha ; monto ; adelanto ; justificación (los dos últimos son opcionales)<textarea name="abonos" rows="8" placeholder="2026-11-05 ; 100&#10;2026-11-12 ; 5 s3 ; adelanto&#10;2026-11-19 ; 60 ; ; estaba enfermo"></textarea></label>
        <button data-a="ai-guardar">Revisar y guardar</button> <button class="g" data-a="ai-cerrar">Cancelar</button>`;
        el.querySelector('[name=ruta]').value = c.route || '';
        el.querySelector('[name=tipo]').addEventListener('change', ajustar);
        el.scrollIntoView()
    }
    function guardarForm() {
        const el = frm(), c = S.clients.find(x => x.id === el.dataset.aiCli); if (!c) return alert('No se encontró el cliente');
        const v = x => { const i = el.querySelector(`[name=${x}]`); return i ? i.value.trim() : '' };
        if (!v('tipo')) return alert('Elige el tipo de crédito');
        if (!v('ruta')) return alert('Escribe la ruta');
        const grupo = S.clients.filter(x => nk2(x.name) === nk2(c.name));
        if (grupo.filter(x => x.card === c.card).length > 1) return alert('Primero une o renombra los registros repetidos de este cliente');
        if (grupo.length > 3) return alert('Máximo 3 créditos (tarjetas) por cliente');
        const ocupados = [], previos = [];
        Object.keys(S.days).forEach(f => S.days[f].e.forEach(x => {
            if (x.id !== c.id) return; ocupados.push(f);
            if (x.k === 'p') previos.push({ fecha: f, e: x.e || 0, s: x.s || 0, c: !!x.c, adelanto: !!x.adelanto, just: x.just || '' })
        }));
        const r = prepararExistente({ tipo: v('tipo'), base: num(v('base')), pct: v('pct'), fr: v('fr'), cap: v('cap'), df: v('df'), pc: v('pc'), inicio: v('inicio'), recalculos: v('recalculos'), abonos: v('abonos') }, hoyReal(), ocupados, previos);
        if (r.error) return alert(r.error);
        let creditos; try { creditos = Creditos.delCliente(c.id) } catch (e) { return alert(e.message) }
        if (creditos.some(x => x.desde >= r.alta.desde)) return alert('Ya hay un crédito desde esa fecha o después');
        if (!confirm(textoResumen(cname(c), r))) return;
        aplicarExistente(S, c, cname(c), r, uid2(), v('ruta'));
        el.classList.add('hide');
        let aviso = ''; try { routes(); clients(); render() } catch (e) { console.warn(e); aviso = '\n\nLa pestaña Créditos puede mostrar un error para este cliente hasta el cambio 3c-1: es esperado.' }
        alert(`Guardado: ${r.pagos.length} abono(s) nuevo(s) como pagos de sus días.${aviso}`)
    }
    tabCre.addEventListener('click', ev => {
        const a = ev.target.dataset.a;
        if (a === 'ai-abrir') abrirForm(ev.target.dataset.id);
        if (a === 'ai-cerrar') frm().classList.add('hide');
        if (a === 'ai-guardar') guardarForm();
    });
})(this);
