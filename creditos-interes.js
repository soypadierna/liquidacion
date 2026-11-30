// Cambio 3a: formulario "Nuevo" para créditos de solo interés e interés + capital.
// Se carga DESPUÉS de creditos.js y de motor-interes.js.
// Hasta conectar la pantalla completa (cambio 3c) está INACTIVO: solo corre en un navegador de prueba con
//   localStorage.liq_interes = '1'
// Los créditos normales no cambian: sus formularios y botones siguen igual.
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
            ok: true, interes, fechas: cuotas.slice(0, 4).map(q => q.fecha),
            extras: { tipo, pct, fr: frecuencia, cap },
            compat: { q: String(interes), t: String(d.base), p: nq + pu }
        };
    }


    // ---------- cliente existente (cambio 3a-2) ----------
    const r2 = x => Math.round(x * 100) / 100;
    // Mismo reparto que amt() de index.html: 5 · s3 · 5 s3 · 5,5 (la prueba lo compara con el amt real)
    function parseMonto(t) {
        const tk = String(t).trim().replace(',', '.').split(/\s+/); let e = 0, s = 0;
        for (const w of tk) { const m = w.match(/^(s)?(\d+(?:\.\d+)?)$/i); if (!m) return null; m[1] ? s += +m[2] : e += +m[2] }
        return (e || s) ? { m: e + s, e, s } : null;
    }
    const lineas = t => String(t || '').split(/\r?\n/).map((x, i) => ({ n: i + 1, t: x.trim() })).filter(x => x.t);
    const SI = ['adelanto', 'si', 'sí', 'a', '1'], NO = ['', 'no', '0'];
    // Fechas en que el cliente ya tiene una entrada en S.days[f].e (pago, no pagó, Andrés)
    const ocupadosDe = (S, id) => Object.keys(S.days).filter(k => (S.days[k].e || []).some(x => x.id === id)).sort();

    // d = { cli:{id,nm,repetido,tarjetas,desdes}, altaId, tipo, base, pct, fr, cap, df, ruta, inicio, pc, recalculos (texto), abonos (texto) }
    // ocupados = fechas ya usadas por el cliente. No toca ningún dato: devuelve { error } o { ok, alta, pagos, resumen, avisos, ruta }.
    function prepararExistente(d, hoy, ocupados) {
        const cli = d.cli || {}, inicio = String(d.inicio || '').trim(), errs = [];
        if (!cli.id || !cli.nm) return { error: 'Falta el cliente' };
        if (cli.repetido) return { error: 'Primero une o renombra los registros repetidos de este cliente' };
        if ((cli.tarjetas || 1) > 3) return { error: 'Máximo 3 créditos por cliente' };
        if (!fechaOk(inicio)) return { error: 'Fecha de inicio: usa AAAA-MM-DD' };
        if (inicio > hoy) return { error: 'La fecha de inicio no puede ser futura' };
        if ((cli.desdes || []).some(x => x >= inicio)) return { error: 'Ya hay un crédito desde esa fecha o después' };
        if (!String(d.ruta || '').trim()) return { error: 'Falta la ruta' };
        const base = num(d.base);
        const r = preparar({ tipo: d.tipo, base, pct: d.pct, fr: d.fr, cap: d.cap, df: d.df, pc: d.pc }, inicio);
        if (r.error) return { error: r.error };
        const fr = r.extras.fr, fijos = dias(d.df), modo = fr === 'quincenal' && fijos.length ? 'fijas' : 'cada15';
        const pc = String(d.pc || '').trim(), primera = pc || M.primeraCuota(inicio, fr, modo, fijos);

        // recálculos (solo solo-interés)
        const rec = [], vistos = {}, lr = lineas(d.recalculos);
        if (lr.length && d.tipo !== 'interes') errs.push('Los recálculos son solo del crédito de solo interés');
        else lr.forEach(({ n, t }) => {
            if (!fechaOk(t)) errs.push(`Recálculo, línea ${n}: fecha inválida (usa AAAA-MM-DD)`);
            else if (t < inicio || t > hoy) errs.push(`Recálculo, línea ${n}: debe estar entre el inicio (${inicio}) y hoy (${hoy})`);
            else if (vistos[t]) errs.push(`Recálculo, línea ${n}: fecha repetida (${t}, ya en la línea ${vistos[t]})`);
            else { vistos[t] = n; rec.push({ fecha: t }) }
        });

        // abonos: fecha ; monto ; adelanto ; justificación
        const ab = [], vistas = {}, oc = new Set(ocupados || []);
        lineas(d.abonos).forEach(({ n, t }) => {
            // separa solo los 3 primeros ; o tabuladores: la justificación puede llevar ; y se guarda tal cual
            const p = [], le = []; let resto = t;
            for (let k = 0; k < 3 && resto !== null; k++) { const i = resto.search(/;|\t/); if (i < 0) { p.push(resto.trim()); resto = null } else { p.push(resto.slice(0, i).trim()); resto = resto.slice(i + 1) } }
            if (resto !== null) p.push(resto.trim());
            if (p.length < 2) return errs.push(`Abono, línea ${n}: usa fecha ; monto ; adelanto ; justificación`);
            const f = p[0], ad = (p[2] || '').toLowerCase(), just = (p[3] || '').replace(/[;\s]+$/, ''), m = parseMonto(p[1]);
            if (!fechaOk(f)) le.push(`Abono, línea ${n}: fecha inválida (usa AAAA-MM-DD)`);
            else if (f < inicio) le.push(`Abono, línea ${n}: ${f} es anterior al inicio (${inicio})`);
            else if (f > hoy) le.push(`Abono, línea ${n}: ${f} es posterior a hoy (${hoy})`);
            else if (vistas[f]) le.push(`Abono, línea ${n}: fecha repetida (${f}, ya en la línea ${vistas[f]}); un cliente tiene un solo registro por día`);
            if (!m) le.push(`Abono, línea ${n}: monto inválido (ej. 5, s3, 5 s3)`);
            if (!SI.includes(ad) && !NO.includes(ad)) le.push(`Abono, línea ${n}: adelanto debe ser vacío o: adelanto, si, a, 1`);
            if (le.length) return errs.push(...le);
            vistas[f] = n; ab.push({ fecha: f, e: m.e, s: m.s, adelanto: SI.includes(ad), just })
        });
        const dup = ab.filter(a => oc.has(a.fecha)).map(a => a.fecha);
        if (dup.length) errs.push('Estos días ya tienen una entrada de este cliente (no se sobrescribe nada): ' + dup.join(', '));
        if (errs.length) return { error: errs.slice(0, 10).join('\n') + (errs.length > 10 ? `\n... y ${errs.length - 10} errores más` : '') };

        ab.sort((a, b) => a.fecha.localeCompare(b.fecha));
        const cr = {
            tipo: d.tipo, frecuencia: fr, modo, diasFijos: fijos, base, pct: r.extras.pct, primera, capCuota: r.extras.cap, recalculos: rec, reagendas: [],
            pagos: ab.map(a => ({ fecha: a.fecha, monto: r2(a.e + a.s), c: false, just: a.just, adelanto: a.adelanto }))
        };
        let est, ag;
        try { est = I.estado(cr, hoy); ag = I.agenda(cr, hoy, hoy) } catch (e) { return { error: 'El motor no pudo calcular el crédito: ' + e.message } }
        const sobra = est.aplicados.filter(a => a.sobra > 0).map(a => a.fecha);
        if (sobra.length) return { error: 'Hay abonos que sobran (más de lo que debe el crédito) en: ' + sobra.join(', ') + '. Revisa los montos y el capital inicial.' };
        if (est.cierre || est.capital <= 0) return { error: `El crédito quedaría cancelado (capital 0)${est.cierre ? ' el ' + est.cierre.fecha : ''}. Revisa los montos y el capital inicial.` };
        if (est.aplicados.length !== cr.pagos.length) return { error: 'El motor no aplicó todos los abonos' };

        const sum = k => r2(est.aplicados.reduce((s, a) => s + a[k], 0));
        const atr = est.cuotas.filter(q => q.fecha < hoy && !q.cerrada), prox = est.cuotas.find(q => q.fecha >= hoy && !q.cerrada);
        const totE = r2(ab.reduce((s, a) => s + a.e, 0)), totS = r2(ab.reduce((s, a) => s + a.s, 0));
        const resumen = {
            capital: est.capital, deuda: est.deuda, cuotaMinima: est.cuotaMinima, primera,
            atrasadas: ag ? ag.atrasadas : atr.length, desde: ag ? ag.desde : (atr[0] ? atr[0].fecha : null), proxima: prox ? prox.fecha : null,
            abonos: ab.length, totE, totS, total: r2(totE + totS),
            interes: r2(sum('interes') + sum('deuda')), capitalAbonado: sum('capital'), desdeCapital: sum('desdeCapital'), adelanto: sum('adelanto'),
            sinJustificar: est.aplicados.filter(a => a.sinJustificar).map(a => a.fecha)
        };
        const avisos = [];
        const doms = ab.filter(a => dom(a.fecha)).map(a => a.fecha);
        if (doms.length) avisos.push('Abonos en domingo: ' + doms.join(', '));
        if (resumen.sinJustificar.length) avisos.push('Abonos con faltante sin justificación: ' + resumen.sinJustificar.join(', '));
        return {
            ok: true, ruta: String(d.ruta).trim(), resumen, avisos,
            alta: { id: d.altaId, cli: cli.id, desde: inicio, tipo: d.tipo, frecuencia: fr, modo, diasFijos: fijos, base, pct: r.extras.pct, primera, capCuota: r.extras.cap, recalculos: rec },
            pagos: ab.map(a => {
                const entrada = { id: cli.id, nm: cli.nm, e: a.e, s: a.s, k: 'p', c: 0 };
                if (a.adelanto) entrada.adelanto = true;
                if (a.just) entrada.just = a.just;
                return { fecha: a.fecha, entrada }
            })
        };
    }
    // Guarda el resultado de prepararExistente. Todo o nada: si algún día ya tiene al cliente, lanza antes de tocar nada.
    // No usa day() (solo opera sobre la fecha abierta) y no toca la base de ningún día.
    function aplicarExistente(S, r) {
        const choca = r.pagos.filter(p => ((S.days[p.fecha] || {}).e || []).some(x => x.id === p.entrada.id)).map(p => p.fecha);
        if (choca.length) throw new Error('Días ocupados: ' + choca.join(', '));
        S.altas = S.altas || []; S.altas.push(r.alta);
        r.pagos.forEach(p => {
            const d = S.days[p.fecha] = S.days[p.fecha] || { base: '', km: '', e: [], ref: [], nue: [], gas: [], ext: [], notas: '' };
            d.e.push(p.entrada)
        })
    }

    if (enNode) { module.exports = { preparar, prepararExistente, aplicarExistente, ocupadosDe, parseMonto }; return }
    let activo = false; try { activo = localStorage.liq_interes === '1' } catch (e) { }
    if (!activo) return;
    if (!I) return console.warn('creditos-interes.js: falta cargar motor-interes.js antes');

    // ---------- pantalla (solo navegador de prueba) ----------
    const el = () => $('#f-nue');
    const primero = f => f.querySelector('.grid input');
    const hayTexto = f => [...f.querySelectorAll('.grid input')].some(i => i.value.trim());
    const descartar = f => !f.classList.contains('hide') && hayTexto(f) && !confirm('Se descartará lo escrito en el formulario abierto. ¿Seguir?');

    function abrir(tipo, forzar) {
        const f = el();
        if (!forzar && !f.classList.contains('hide')) {
            if (f.dataset.tipo === tipo && !f.dataset.ed) return primero(f).focus();
            if (descartar(f)) return;
        }
        delete f.dataset.ed; f.dataset.kind = 'nue'; f.dataset.tipo = tipo;
        const ic = tipo === 'intcap';
        const campos = FN.filter(([x]) => !['q', 'p', 't'].includes(x) && !(x === 'df' && !ic)).flatMap(([x, l]) => x === 'i'
            ? [['i', ic ? 'Interés % por MES (ej. 20)' : 'Interés % por semana (ej. 10)'], ...(ic ? [['fr', 'Frecuencia: s semanal · q quincenal'], ['cap', 'Capital por cuota']] : [])]
            : [[x, l]]);
        // q, p, t (y df en solo interés) existen ocultos porque el formulario base los lee
        const ocultos = ['p', 'q', 't', ...(ic ? [] : ['df'])];
        f.innerHTML = `<div class="hide">${ocultos.map(x => `<input data-k="${x}">`).join('')}</div><div class="grid">${campos.map(([x, l]) => `<label class="mut">${l}<input data-k="${x}" style="width:100%" autocomplete="off" ${x === 'n' ? 'list="cl"' : ''}></label>`).join('')}</div><div class="mut">${TIPOS[tipo]} · Enter = siguiente · último Enter = guarda · Esc = cancela.</div>`;
        f.classList.remove('hide'); primero(f).focus()
    }

    // El formulario normal siempre se abre limpio, aunque el de interés estuviera abierto
    const formPrev = form;
    form = function (k, force) {
        const f = $('#f-' + k);
        if (k === 'nue' && f.dataset.tipo) { if (descartar(f)) return; delete f.dataset.tipo; return formPrev(k, true) }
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
        const ed = f.dataset.ed, lista = day().nue, pos = ed !== undefined ? +ed : lista.length;
        guardarPrev(f);
        if (!f.classList.contains('hide')) return; // no se guardó (hubo un aviso)
        Object.assign(lista[pos], r.extras)
    };

    const editarPrev = edit;
    edit = function (k, i) {
        const o = k === 'nue' ? day().nue[i] : null;
        if (!o || !o.tipo) return editarPrev(k, i);
        abrir(o.tipo, true);
        const f = el(); f.dataset.ed = i;
        const ch = a => { if (!a) return ''; const z = es(a); return [z.e ? n(z.e) : '', z.s ? 's' + n(z.s) : ''].filter(Boolean).join(' ') };
        Object.entries({ n: o.n, b: ch(o.b), i: o.i, fr: o.fr === 'quincenal' ? 'q' : o.fr === 'semanal' ? 's' : '', cap: o.cap || '', tel: o.tel, dir: o.dir, ub: o.ub, r1: o.r1, r2: o.r2, nota: o.nota, pc: o.pc, df: o.df })
            .forEach(([x, val]) => { const c = f.querySelector(`[data-k=${x}]`); if (c && val) { c.value = val; if (x === 'i') c.dataset.m = 1 } })
    };

    const b1 = document.createElement('button'), b2 = document.createElement('button');
    b1.className = b2.className = 'g'; b1.textContent = '+ Solo interés (Alt+3)'; b2.textContent = '+ Interés + capital (Alt+4)';
    b1.onclick = () => abrir('interes'); b2.onclick = () => abrir('intcap');
    $('#bnue').after(b1, b2);
    document.addEventListener('keydown', e => {
        if (!e.altKey) return;
        if (e.code === 'Digit3') { e.preventDefault(); abrir('interes') }
        if (e.code === 'Digit4') { e.preventDefault(); abrir('intcap') }
    });

    // ---------- completar cliente existente (3a-2) ----------
    // Botón junto a cada "Completar" / "Activar existente" de la pestaña Créditos. Usa el <section id="cralta"> y
    // solo clics con data-a "ai-*" (los de creditos.js dispararían guardarAlta).
    (function () {
        const cre = $('#cre'), raiz = $('#cralta');
        if (!cre || !raiz || !window.Creditos) return console.warn('creditos-interes.js: falta la pestaña Créditos');
        const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const nk = s => norm(String(s)).replace(/\s+/g, ' ').trim();
        const hoyReal = () => new Date().toLocaleDateString('en-CA');
        const q = x => raiz.querySelector(`[name=ai-${x}]`), val = x => q(x).value.trim();

        // Un solo botón nuevo por botón de creditos.js; el observador no crea bucles porque revisa antes de insertar
        function inyectar() {
            document.querySelectorAll('#crf button[data-a="alta"], #crl button[data-a="alta"]').forEach(b => {
                const s = b.nextElementSibling; if (s && s.dataset.a === 'ai-abrir') return;
                const x = document.createElement('button'); x.className = 'g'; x.dataset.a = 'ai-abrir'; x.dataset.id = b.dataset.id;
                x.textContent = 'Completar (interés)'; b.after(x)
            })
        }
        const mo = new MutationObserver(inyectar);
        ['#crf', '#crl'].forEach(s => mo.observe($(s), { childList: true })); inyectar();

        const refrescarCampos = () => { const t = val('tipo'); raiz.querySelectorAll('[data-ai-solo]').forEach(x => x.classList.toggle('hide', x.dataset.aiSolo !== t)) };
        function abrir(id) {
            const c = S.clients.find(x => x.id === id); if (!c) return;
            if (!raiz.classList.contains('hide') && !confirm('Hay un formulario abierto en Créditos; se descartará lo escrito. ¿Seguir?')) return;
            raiz.classList.remove('hide'); raiz.dataset.id = c.id; raiz.dataset.ai = '1';
            raiz.innerHTML = `<h3>Completar ${esc(cname(c))} (crédito de interés ya en curso)</h3><div class="grid">
<label class="mut">Tipo<select name="ai-tipo" style="width:100%"><option value="">Elegir...</option><option value="interes">Solo interés (semanal)</option><option value="intcap">Interés + capital</option></select></label>
<label class="mut">Capital INICIAL del crédito<input name="ai-base" inputmode="decimal" style="width:100%"></label>
<label class="mut">Interés % (semana en solo interés · mes en interés + capital)<input name="ai-pct" inputmode="decimal" style="width:100%"></label>
<label class="mut" data-ai-solo="intcap">Frecuencia: s semanal · q quincenal<input name="ai-fr" style="width:100%"></label>
<label class="mut" data-ai-solo="intcap">Capital pactado por cuota<input name="ai-cap" inputmode="decimal" style="width:100%"></label>
<label class="mut" data-ai-solo="intcap">Quincena fija: 15,30 (vacío = cada 15)<input name="ai-df" style="width:100%"></label>
<label class="mut">Ruta<input name="ai-ruta" style="width:100%"></label>
<label class="mut">Fecha de inicio REAL<input name="ai-inicio" type="date" style="width:100%"></label>
<label class="mut">Primera cuota (vacío = automática desde el inicio)<input name="ai-pc" type="date" style="width:100%"></label></div>
<label class="mut" data-ai-solo="interes">Recálculos del interés: una fecha por línea (AAAA-MM-DD, entre el inicio y hoy)<textarea name="ai-rec" rows="3"></textarea></label>
<label class="mut">Abonos, una línea por abono: fecha ; monto ; adelanto ; justificación (monto: 5 · s3 · 5 s3 · 5,5 · adelanto: adelanto/si/a/1, opcional)<textarea name="ai-abonos" rows="8" placeholder="2026-10-12 ; 100&#10;2026-10-19 ; 150 ; ; &#10;2026-10-26 ; 60 ; ; no alcanzó, pagó mitad"></textarea></label>
<button data-a="ai-guardar">Guardar</button> <button class="g" data-a="ai-cerrar">Cancelar</button>`;
            q('ruta').value = c.route || ''; refrescarCampos(); raiz.scrollIntoView()
        }
        function guardar() {
            const c = S.clients.find(x => x.id === raiz.dataset.id); if (!c || !raiz.dataset.ai) return;
            const tipo = val('tipo'), ic = tipo === 'intcap', hoy = hoyReal();
            const g = {}; S.clients.forEach(x => (g[nk(x.name) + '|' + x.card] = g[nk(x.name) + '|' + x.card] || []).push(x));
            const cli = {
                id: c.id, nm: cname(c), repetido: Object.values(g).some(l => l.length > 1 && l.includes(c)),
                tarjetas: S.clients.filter(x => nk(x.name) === nk(c.name)).length, desdes: Creditos.delCliente(c.id).map(x => x.desde)
            };
            const r = prepararExistente({
                cli, altaId: uid(), tipo, base: val('base'), pct: val('pct'), fr: ic ? val('fr') : '', cap: ic ? val('cap') : '', df: ic ? val('df') : '',
                ruta: val('ruta'), inicio: val('inicio'), pc: val('pc'), recalculos: ic ? '' : q('rec').value, abonos: q('abonos').value
            }, hoy, ocupadosDe(S, c.id));
            if (r.error) return alert(r.error);
            const m = r.resumen, nd = new Set(r.pagos.map(p => p.fecha)).size;
            const txt = `${cname(c)} · ${TIPOS[tipo]}\nInicio ${r.alta.desde} · primera cuota ${m.primera}\n\nCapital actual: ${n(m.capital)} (inicial ${n(r.alta.base)})\nDeuda por faltante: ${n(m.deuda)}\nCuota mínima: ${n(m.cuotaMinima)}\nAtrasadas: ${m.atrasadas ? m.atrasadas + ' desde ' + m.desde : 'ninguna'}\nPróxima cuota: ${m.proxima}\n\nAbonos: ${m.abonos} · total ${n(m.total)} (efectivo ${n(m.totE)} + SINPE ${n(m.totS)})\nAplicado a interés: ${n(m.interes)} · a capital: ${n(m.capitalAbonado)}${m.desdeCapital ? ' (faltantes devueltos al capital: ' + n(m.desdeCapital) + ')' : ''}${r.avisos.length ? '\n\n⚠ ' + r.avisos.join('\n⚠ ') : ''}\n\nSe crearán pagos reales en ${nd} día(s) (caja y reporte de esos días). ¿Guardar?`;
            if (!confirm(txt)) return;
            try { aplicarExistente(S, r) } catch (e) { return alert(e.message) }
            c.route = r.ruta; c.inactivo = false; raiz.classList.add('hide'); delete raiz.dataset.ai;
            save(); routes(); clients();
            try { render() } catch (e) { console.error(e); alert('Guardado. La pestaña Créditos mostró un error al refrescar (esperado hasta el cambio 3c): ' + e.message) }
        }
        cre.addEventListener('click', ev => {
            const a = ev.target.dataset && ev.target.dataset.a; if (!a || a.slice(0, 3) !== 'ai-') return;
            if (a === 'ai-abrir') abrir(ev.target.dataset.id);
            if (a === 'ai-cerrar') { raiz.classList.add('hide'); delete raiz.dataset.ai }
            if (a === 'ai-guardar') guardar()
        });
        cre.addEventListener('change', ev => { if (ev.target.name === 'ai-tipo') refrescarCampos() })
    })();
})(this);