// Fase 9d: ficha de cliente en la pestaña Clientes (solo lectura).
// Se carga DESPUÉS de creditos.js (que crea #crl) y navegacion.js. No escribe nada: ni S, ni localStorage, ni el motor.
// creditos.js reconstruye #crl con innerHTML en cada render: un MutationObserver vuelve a poner las tarjetas (idempotente).
// Si algo falla, no se pinta la tarjeta y la pestaña queda como siempre. Para volver atrás: quitar este archivo y su <script>.
(function (root) {
    const enNode = typeof module !== 'undefined';
    const r2 = x => Math.round(x * 100) / 100;
    const fmt = x => String(r2(x));
    const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const corta = f => f.slice(8) + '/' + f.slice(5, 7);
    const digitos = t => String(t == null ? '' : t).replace(/\D/g, '');

    // ---------- lógica pura (se prueba en Node) ----------
    // Enlace para llamar. Sin teléfono usable (menos de 7 dígitos) → null.
    function linkTel(t) {
        const raw = String(t == null ? '' : t).trim(), d = digitos(raw);
        if (d.length < 7) return null;
        return 'tel:' + (raw.charAt(0) === '+' ? '+' : '') + d;
    }
    // WhatsApp: 8 dígitos = número de Costa Rica → antepone 506. Con prefijo (00…, +…, más de 8 dígitos) se respeta.
    function linkWa(t) {
        let d = digitos(t); if (d.length < 8) return null;
        if (d.slice(0, 2) === '00') d = d.slice(2);
        if (d.length === 8) d = '506' + d;
        return 'https://wa.me/' + d;
    }
    // Ruta: el enlace de Google Maps guardado (solo http/https). Si no hay, coordenadas o dirección en la búsqueda de Maps.
    function linkRuta(loc, addr) {
        const l = String(loc == null ? '' : loc).trim(), a = String(addr == null ? '' : addr).trim();
        const buscar = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
        if (/^https?:\/\/\S+$/i.test(l)) return l;
        if (/^(www\.)?(maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)\S*$/i.test(l)) return 'https://' + l;
        if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(l)) return buscar(l.replace(/\s+/g, ''));
        return a ? buscar(a) : null;
    }
    function metodo(p) { return p.e && p.s ? 'efectivo + SINPE' : p.s ? 'SINPE' : 'efectivo' }
    // Una sola pasada por el historial: id de cliente → sus últimos `max` pagos, del más reciente al más antiguo.
    function indicePagos(days, max) {
        const m = new Map(), ks = Object.keys(days || {}).sort().reverse();
        ks.forEach(k => ((days[k] && days[k].e) || []).forEach(x => {
            if (!x || x.k !== 'p') return;
            const l = m.get(x.id) || []; if (l.length >= max) return;
            l.push({ fecha: k, monto: r2((x.e || 0) + (x.s || 0)), e: x.e || 0, s: x.s || 0, c: !!x.c, adelanto: !!x.adelanto });
            m.set(x.id, l);
        }));
        return m;
    }
    function html(c, pagos) {
        const tel = linkTel(c.phone), wa = linkWa(c.phone), ruta = linkRuta(c.loc, c.addr);
        const meta = [c.route, c.zona, c.card ? 'tarjeta #' + c.card : ''].filter(Boolean).map(esc).join(' · ');
        const b = (href, txt, ext) => '<a class="fc-b" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + txt + '</a>';
        const acciones = [
            tel ? b(tel, '📞 Llamar ' + esc(String(c.phone).trim())) : '<span class="mut">Sin teléfono</span>',
            wa ? b(wa, 'WhatsApp', true) : '',
            ruta ? b(ruta, '🗺 Ruta', true) : '<span class="mut">Sin ubicación</span>'
        ].filter(Boolean).join('');
        const lp = (pagos || []).map(p => '<li>' + corta(p.fecha) + ' · <b>' + fmt(p.monto) + '</b> · ' + metodo(p) + (p.c ? ' · canceló' : '') + (p.adelanto ? ' · adelanto' : '') + '</li>').join('');
        return (meta ? '<div class="mut">' + meta + '</div>' : '') +
            '<div class="fc-a">' + acciones + '</div>' +
            (c.addr ? '<div>📍 ' + esc(c.addr) + '</div>' : '') +
            '<div class="mut" style="margin-top:6px">Últimos pagos</div>' +
            (lp ? '<ul class="fc-p">' + lp + '</ul>' : '<div class="mut">Sin pagos registrados</div>');
    }

    if (enNode) { module.exports = { linkTel, linkWa, linkRuta, metodo, indicePagos, html, corta }; return }
    const doc = root.document, host = doc && doc.getElementById('crl');
    if (!host) return console.warn('ficha-cliente.js: falta cargar creditos.js antes');

    // ---------- pantalla ----------
    const css = doc.createElement('style');
    css.textContent =
        '.fc{margin:6px 0 8px;padding:10px 12px;border:1px solid var(--bd);border-radius:var(--r,14px);background:var(--card);font-size:15px}' +
        '.fc-a{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}' +
        '.fc-b{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:12px;background:var(--sec,var(--bg));border:1px solid var(--bd);color:var(--fg);text-decoration:none;font-weight:600}' +
        '.fc-p{margin:2px 0 0;padding-left:18px}';
    doc.head.appendChild(css);

    function inyectar() {
        try {
            const idx = indicePagos(S.days, 5);
            host.querySelectorAll(':scope > div').forEach(blq => {
                if (blq.querySelector(':scope > [data-fc]')) return;
                const ren = blq.querySelector(':scope > button[data-a=ren]'); if (!ren) return;
                const c = S.clients.find(x => x.id === ren.dataset.id); if (!c) return;
                const t = doc.createElement('div'); t.className = 'fc'; t.dataset.fc = c.id; t.innerHTML = html(c, idx.get(c.id) || []);
                const fila = [...blq.children].find(z => z.tagName === 'DIV');
                if (fila) blq.insertBefore(t, fila); else blq.appendChild(t);
            });
        } catch (e) { console.warn('ficha-cliente.js:', e) }
    }
    new MutationObserver(inyectar).observe(host, { childList: true });
    inyectar();
})(this);
