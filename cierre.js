// Fase 5: «Antes de cerrar» sobre el reporte. SOLO AVISOS: copiar siempre funciona.
// Se carga DESPUÉS de lista.js y deshacer.js. El efectivo contado vive en memoria (no se guarda).
(function (root) {
    const enNode = typeof module !== 'undefined';
    const r2 = x => Math.round(x * 100) / 100;
    const fmt = x => String(r2(x));
    const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const ROJO = '#d6453d', AMB = '#c27a00', VERDE = '#0f9d6b';

    // ---------- lógica pura (se prueba en Node) ----------
    function parseContado(v) {
        const t = String(v == null ? '' : v).trim().replace(',', '.');
        if (t === '') return null;
        const x = Number(t);
        return isFinite(x) && x >= 0 ? x : null;
    }
    function lista(nombres, max) {
        max = max || 8;
        const t = nombres.slice(0, max).join(', ');
        return nombres.length > max ? t + ` y ${nombres.length - max} más` : t;
    }
    // filas = [{nombre, sinDatos, listo}] de la lista del día (null si no está disponible)
    // pagos = [{nm, sobra, sinJustificar}] de los pagos del día
    function avisos(filas, pagos, caja, contado) {
        return {
            sinRes: filas ? filas.filter(f => !f.sinDatos && !f.listo).map(f => f.nombre) : null,
            sinJust: pagos.filter(p => p.sinJustificar).map(p => p.nm),
            supera: pagos.filter(p => p.sobra > 0).map(p => ({ nm: p.nm, v: p.sobra })),
            dif: contado === null ? null : r2(contado - caja)
        };
    }
    const contar = r => (r.sinRes && r.sinRes.length ? 1 : 0) + (r.sinJust.length ? 1 : 0) + (r.supera.length ? 1 : 0) + (r.dif !== null && r.dif !== 0 ? 1 : 0);
    const li = (col, t) => `<div style="margin-top:4px;color:${col}">${t}</div>`;
    function htmlAvisos(r) {
        return (r.sinRes === null ? '' : r.sinRes.length ? li(AMB, `⚠ ${r.sinRes.length} sin pago ni resultado: ${esc(lista(r.sinRes))}`) : li(VERDE, '✔ Todos los de la lista tienen pago o resultado')) +
            (r.sinJust.length ? li(ROJO, `⚠ ${r.sinJust.length} pago(s) con faltante sin justificar: ${esc(lista(r.sinJust))}`) : li(VERDE, '✔ Sin faltantes sin justificar')) +
            (r.supera.length ? li(AMB, `⚠ ${r.supera.length} pago(s) superan la deuda (el sobrante no baja capital, pero entra a caja): ${esc(lista(r.supera.map(s => s.nm + ' +' + fmt(s.v))))}`) : '');
    }
    function htmlDif(r, caja) {
        if (r.dif === null) return '';
        return r.dif === 0 ? li(VERDE, '✔ La caja cuadra') : li(AMB, `⚠ Diferencia de ${fmt(r.dif)} contra la caja calculada (${fmt(caja)}). Puedes copiar el reporte igual.`);
    }

    if (enNode) { module.exports = { parseContado, lista, avisos, contar, htmlAvisos, htmlDif }; return }
    const copy = document.getElementById('copy');
    if (!copy || !root.Creditos || typeof render !== 'function') return console.warn('cierre.js: falta el reporte o creditos.js');

    // ---------- pantalla ----------
    const box = document.createElement('div');
    box.id = 'cierre';
    box.style.cssText = 'margin:8px 0;padding:8px 10px;border:1px solid var(--bd);border-radius:6px';
    box.innerHTML = '<b>Antes de cerrar</b> <span class="mut">(solo avisos; copiar siempre funciona)</span><div id="cierre-av"></div>' +
        '<label class="mut" style="display:block;margin-top:8px">Efectivo contado en mano (opcional, no se guarda)<input id="cierre-contado" inputmode="decimal" autocomplete="off" style="width:100%;font-size:16px;min-height:44px"></label>' +
        '<div id="cierre-dif"></div><div id="cierre-copia" class="mut" style="margin-top:4px"></div>';
    copy.before(box);

    function calcular() {
        const Li = root.Lista;
        const filas = Li ? Li.filas().map(f => ({ nombre: cname(f.c), sinDatos: !!f.sinDatos, listo: Li.texto(f).listo })) : null;
        const d = S.days[date];
        const pagos = (d ? d.e : []).filter(x => x.k === 'p').map(x => {
            const a = Creditos.reparto(x.id, date);
            return { nm: x.nm, sobra: a ? a.sobra : 0, sinJustificar: a ? !!a.sinJustificar : false };
        });
        const caja = T(day()).caja;
        return { r: avisos(filas, pagos, caja, parseContado($('#cierre-contado').value)), caja };
    }
    let tAv = null;
    function pintar(forzar) {
        clearTimeout(tAv); tAv = null;
        try {
            if (!forzar && $('#liq').classList.contains('hide')) return 0; // solo se calcula con el reporte a la vista
            const x = calcular();
            $('#cierre-av').innerHTML = htmlAvisos(x.r); $('#cierre-dif').innerHTML = htmlDif(x.r, x.caja);
            return contar(x.r);
        } catch (e) { console.warn('cierre.js:', e); return 0 }
    }
    const programar = ms => { clearTimeout(tAv); tAv = setTimeout(pintar, ms) };
    const renderPrev = render;
    render = function () { renderPrev(); programar(800) };
    const nav = document.querySelector('nav');
    if (nav) nav.addEventListener('click', () => programar(200));
    box.addEventListener('input', ev => {
        if (ev.target.id !== 'cierre-contado') return;
        try {
            const caja = T(day()).caja, c = parseContado(ev.target.value);
            $('#cierre-dif').innerHTML = htmlDif({ dif: c === null ? null : r2(c - caja) }, caja);
        } catch (e) { console.warn('cierre.js:', e) }
    });
    // El copiado original ya corrió (su onclick se registró antes); aquí solo se informa
    copy.addEventListener('click', () => {
        const n = pintar(true), t = $('#cierre-copia');
        t.style.color = n ? AMB : VERDE;
        t.textContent = n ? `Copiado con ${n} aviso(s): revísalos arriba.` : 'Copiado sin avisos.';
    });
    programar(1000);
})(this);