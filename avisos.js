// Fase 9b-2b: avisos de conexión, sincronización, error al guardar y almacenamiento.
// Se carga DESPUÉS de resumen.js. No toca nube.js: lee el texto del botón ☁ (#nube) y navigator.onLine.
// El aviso de «no se pudo guardar» viene de save() en index.html (window.__liqSaveErr y los eventos liq-no-guardado / liq-guardado).
// Los umbrales usan el tope MÁS BAJO de los navegadores (~2,5 millones de caracteres); el real está entre 2,5 y 5 M.
(function (root) {
    const enNode = typeof module !== 'undefined';
    const TOPE = 2500000, AMARILLO = 1500000, ROJO = 2200000;
    const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // ---------- lógica pura (se prueba en Node) ----------
    const humano = n => n < 1000 ? String(n) : n < 1e6 ? Math.round(n / 1000) + ' mil' : (n / 1e6).toFixed(1).replace('.', ',') + ' M';
    const pctUso = n => Math.round(n / TOPE * 100);
    const nivelUso = n => n >= ROJO ? 'rojo' : n >= AMARILLO ? 'amarillo' : 'ok';
    const largo = p => String(p[0]).length + String(p[1] == null ? '' : p[1]).length;
    const usoTotal = pares => pares.reduce((s, p) => s + largo(p), 0);
    function desglose(pares) {
        const d = { datos: 0, nube: 0, otros: 0 };
        pares.forEach(p => { if (p[0] === 'liq') d.datos += largo(p); else if (p[0] === 'liq_nube') d.nube += largo(p); else d.otros += largo(p) });
        return d;
    }
    // Estado de la nube según el texto del botón ☁ (nube.js) y navigator.onLine. Prioridad: pausa > sin conexión > error.
    function estadoNube(texto, enLinea) {
        const t = String(texto || ''), m = /(\d+)\s+por subir/.exec(t), pend = m ? Number(m[1]) : 0;
        let tipo = 'ok';
        if (/Pausada/.test(t)) tipo = 'pausa';
        else if (/Sin señal/.test(t) || enLinea === false) tipo = 'offline';
        else if (/Error/.test(t)) tipo = 'error';
        return { tipo, pend };
    }
    // Avisos a mostrar, del más grave al menos grave. nivel: mal (rojo) | av (ámbar)
    function bannerList(o) {
        const l = [], uso = o.uso || 0, nv = nivelUso(uso), n = o.nube || { tipo: 'ok', pend: 0 };
        if (o.guardadoErr) l.push({ nivel: 'mal', accion: 'exportar', texto: '⛔ No se pudo guardar: el almacenamiento del navegador está lleno. Lo último que hiciste NO está guardado en este dispositivo. Exporta un respaldo ya.' });
        if (nv === 'rojo') l.push({ nivel: 'mal', accion: 'exportar', texto: `⚠ Almacenamiento casi lleno: ${humano(uso)} de ~2,5 M de caracteres (${pctUso(uso)} %). Exporta un respaldo y libera espacio pronto.` });
        else if (nv === 'amarillo') l.push({ nivel: 'av', accion: 'exportar', texto: `⚠ Almacenamiento al ${pctUso(uso)} %: ${humano(uso)} de ~2,5 M de caracteres. Conviene exportar un respaldo y planear liberar espacio.` });
        if (n.tipo === 'offline') l.push({ nivel: 'av', accion: null, texto: '📵 Sin conexión · todo se guarda en este dispositivo' + (n.pend ? ' · ' + n.pend + ' cambio(s) por sincronizar' : '') });
        else if (n.tipo === 'pausa') l.push({ nivel: 'av', accion: null, texto: '⏸ Sincronización en pausa: revisa que la app no esté abierta en otra pestaña. Tus datos siguen guardados aquí.' });
        else if (n.tipo === 'error') l.push({ nivel: 'av', accion: 'reintentar', texto: '☁ No se pudo sincronizar. Tus datos siguen guardados aquí.' });
        return l;
    }
    const htmlBanner = b => '<div class="av-b av-' + b.nivel + '" role="alert"><span>' + esc(b.texto) + '</span>' +
        (b.accion ? '<button type="button" data-av="' + b.accion + '">' + (b.accion === 'exportar' ? 'Exportar' : 'Reintentar') + '</button>' : '') + '</div>';
    const textoUso = (total, d) => 'Almacenamiento: ' + humano(total) + ' de ~2,5 M de caracteres (' + pctUso(total) + ' %) · datos ' + humano(d.datos) + ' · sincronización ' + humano(d.nube) + ' · otros ' + humano(d.otros);

    if (enNode) { module.exports = { TOPE, AMARILLO, ROJO, humano, pctUso, nivelUso, usoTotal, desglose, estadoNube, bannerList, htmlBanner, textoUso }; return }
    const doc = root.document, header = doc && doc.querySelector('header');
    if (!header) return console.warn('avisos.js: falta index.html');

    // ---------- pantalla ----------
    const box = doc.createElement('div'); box.id = 'avisos'; header.after(box);
    const mq = root.matchMedia ? root.matchMedia('(min-width:1000px)') : null;
    let ultimo = '', usoMs = 0, uso = 0, desg = { datos: 0, nube: 0, otros: 0 };
    // El uso se muestra también en la caja del cierre (Día)
    const cierre = doc.getElementById('cierre');
    if (cierre) { const u = doc.createElement('div'); u.id = 'av-uso'; u.className = 'mut'; u.style.cssText = 'margin-top:6px;font-size:13px'; cierre.appendChild(u) }

    function leerUso() {
        try {
            const pares = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); pares.push([k, localStorage.getItem(k)]) }
            uso = usoTotal(pares); desg = desglose(pares); usoMs = Date.now();
            const u = doc.getElementById('av-uso'); if (u) u.textContent = textoUso(uso, desg);
        } catch (e) { console.warn('avisos.js:', e) }
    }
    function actualizar(forzar) {
        try {
            if (forzar || Date.now() - usoMs > 20000) leerUso();
            const b = doc.getElementById('nube');
            const h = bannerList({ guardadoErr: root.__liqSaveErr, uso, nube: estadoNube(b ? b.textContent : '', root.navigator.onLine) }).map(htmlBanner).join('');
            if (h !== ultimo) { box.innerHTML = h; ultimo = h }
            box.style.top = (mq && mq.matches ? header.offsetHeight : 0) + 'px'; // en PC la cabecera queda fija arriba
            doc.documentElement.style.setProperty('--nv-top', (mq && mq.matches ? header.offsetHeight + box.offsetHeight : 0) + 'px'); // fase 9c
        } catch (e) { console.warn('avisos.js:', e) }
    }
    box.addEventListener('click', ev => {
        const b = ev.target.closest ? ev.target.closest('[data-av]') : null; if (!b) return;
        try {
            if (b.dataset.av === 'exportar') { const e = doc.getElementById('exp'); if (e) e.click() }
            else if (b.dataset.av === 'reintentar' && root.Nube && root.Nube.sincronizar) root.Nube.sincronizar();
        } catch (e) { console.warn('avisos.js:', e) }
    });
    root.addEventListener('liq-no-guardado', () => actualizar(true));
    root.addEventListener('liq-guardado', () => actualizar(true));
    root.addEventListener('online', () => actualizar());
    root.addEventListener('offline', () => actualizar());
    root.addEventListener('resize', () => actualizar());
    function iniciar() {
        const b = doc.getElementById('nube'); // nube.js lo crea al cargar, y se carga después de este archivo
        if (b) new MutationObserver(() => actualizar()).observe(b, { childList: true, characterData: true, subtree: true });
        actualizar(true);
    }
    setInterval(() => actualizar(), 3000); // navigator.onLine y el texto de ☁ no siempre avisan por evento
    if (doc.getElementById('nube')) iniciar(); else { actualizar(true); root.addEventListener('load', iniciar) }
})(this);