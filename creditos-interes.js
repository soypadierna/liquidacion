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

    if (enNode) { module.exports = { preparar }; return }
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
})(this);
