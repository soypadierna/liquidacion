// Fase 4: sincronización. Primero se guarda en el dispositivo; la nube se actualiza cuando hay señal.
(function (root) {
    // ---------- datos <-> registros separados (también lo usa el respaldo) ----------
    const LISTAS = ['ref', 'nue', 'gas', 'ext'];
    const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
    const limpio = v => JSON.parse(JSON.stringify(v));
    function hash(t) {
        let a = 0xdeadbeef, b = 0x41c6ce57;
        for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
        a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
        b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
        return (b >>> 0).toString(16) + '-' + (a >>> 0).toString(16) + '-' + t.length
    }
    let cuenta = 0;
    const nuevoId = () => Date.now().toString(36) + (cuenta++).toString(36).padStart(5, '0') + Math.random().toString(36).slice(2, 7);
    const conContenido = d => !!(d.e.length || LISTAS.some(l => (d[l] || []).length) || Object.keys(d.res || {}).length || d.km || d.notas);
    const diaVacio = () => ({ base: '', km: '', e: [], ref: [], nue: [], gas: [], ext: [], notas: '' });
    const base0 = () => ({ clients: [], days: {}, altas: [], reagendas: [], zonas: {} });

    function aplanar(S) {
        const m = new Map();
        const poner = (k, v) => { if (m.has(k)) throw new Error('Registro duplicado: ' + k + '. Une los repetidos antes de sincronizar.'); m.set(k, limpio(v)) };
        S.clients.forEach(c => poner('cliente|' + c.id, c));
        (S.altas || []).forEach(a => poner('alta|' + a.id, a));
        (S.reagendas || []).forEach(r => poner('reagenda|' + r.id, r));
        Object.entries(S.zonas || {}).forEach(([r, l]) => poner('zonas|' + r, { l }));
        Object.entries(S.days).forEach(([f, d]) => {
            // La base automática de un día sin movimientos no es un dato todavía
            if (d.base !== '' && d.base != null && (!d.baseAuto || conContenido(d))) poner(`dia|${f}|base`, { v: d.base });
            ['km', 'notas'].forEach(x => { if (d[x]) poner(`dia|${f}|${x}`, { v: d[x] }) });
            d.e.forEach(x => poner(`e|${f}|${x.id}`, x));
            Object.entries(d.res || {}).forEach(([id, v]) => poner(`res|${f}|${id}`, { v }));
            LISTAS.forEach(l => (d[l] || []).forEach(o => { o._id = o._id || nuevoId(); poner(`${l}|${f}|${o._id}`, o) }))
        });
        return m
    }
    function ponerEn(lista, igual, v) {
        const i = lista.findIndex(igual);
        if (v === null) { if (i >= 0) lista.splice(i, 1) } else if (i >= 0) lista[i] = v; else lista.push(v)
    }
    function aplicar(S, clave, v) {
        const p = clave.split('|'), tipo = p[0], resto = clave.slice(tipo.length + 1);
        S.altas = S.altas || []; S.reagendas = S.reagendas || []; S.zonas = S.zonas || {};
        v = v === null ? null : limpio(v);
        if (tipo === 'cliente') return ponerEn(S.clients, x => x.id === resto, v);
        if (tipo === 'alta') return ponerEn(S.altas, x => x.id === resto, v);
        if (tipo === 'reagenda') { ponerEn(S.reagendas, x => x.id === resto, v); return S.reagendas.sort((a, b) => a.id < b.id ? -1 : 1) }
        if (tipo === 'zonas') { if (v) S.zonas[resto] = v.l; else delete S.zonas[resto]; return }
        const f = p[1], id = p.slice(2).join('|');
        if (!S.days[f] && v === null) return;
        const d = S.days[f] = S.days[f] || diaVacio();
        if (tipo === 'dia') { d[id] = v ? v.v : ''; if (id === 'base') delete d.baseAuto; return }
        if (tipo === 'res') { d.res = d.res || {}; if (v) d.res[id] = v.v; else delete d.res[id]; return }
        if (tipo === 'e') return ponerEn(d.e, x => x.id === id, v);
        if (LISTAS.includes(tipo)) { d[tipo] = d[tipo] || []; ponerEn(d[tipo], x => x._id === id, v); d[tipo].sort((a, b) => a._id < b._id ? -1 : 1) }
    }
    if (typeof module !== 'undefined') { module.exports = { aplanar, aplicar, base0 }; return }

    // ---------- navegador ----------
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });

    const cfg = root.LIQ_CONFIG || {};
    const url = String(cfg.url || '').replace(/\/+$/, ''), clave = String(cfg.clave || '');
    const leer = k => { try { return JSON.parse(localStorage[k] || 'null') } catch (e) { return null } };
    let sesion = leer('liq_sesion'), ocupado = false, bloqueado = '', estado = '';

    // La base automática se marca para que no compita con la del otro dispositivo
    const diaOriginal = day;
    day = function () { const nuevo = !S.days[date], d = diaOriginal(); if (nuevo && d.base) d.baseAuto = true; return d };
    const baseOriginal = $('#base').oninput;
    $('#base').oninput = function (e) { delete day().baseAuto; baseOriginal.call(this, e) };

    const btn = document.createElement('button'); btn.className = 'g'; btn.id = 'nube'; $('#exp').before(btn);
    const dlg = document.createElement('dialog');
    dlg.style.cssText = 'background:var(--card);color:var(--fg);border:1px solid var(--bd);border-radius:8px;max-width:340px;width:92%';
    document.body.appendChild(dlg);

    const meta = () => leer('liq_nube');
    const guardarMeta = m => localStorage.liq_nube = JSON.stringify(m);
    function pendientes() {
        const m = meta(); if (!m) return 0;
        const local = aplanar(S); let c = 0;
        local.forEach((v, k) => { if (!m.base[k] || m.base[k].h !== hash(canon(v))) c++ });
        Object.keys(m.base).forEach(k => { if (m.base[k].h && !local.has(k)) c++ });
        return c
    }
    function mostrar(e) {
        if (e !== undefined) estado = e;
        let p = 0; try { p = pendientes() } catch (x) { estado = 'error' }
        btn.textContent = !sesion ? '☁ Conectar' : bloqueado ? '☁ Pausada' : estado === 'sin señal' ? `☁ Sin señal${p ? ' · ' + p + ' por subir' : ''}` : estado === 'error' ? '☁ Error' : p ? `☁ ${p} por subir` : meta() ? '☁ Al día' : '☁ Sin enlazar';
    }

    async function pedir(ruta, op = {}, token) {
        let r;
        try { r = await fetch(url + ruta, { ...op, headers: { apikey: clave, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } }) }
        catch (e) { const x = new Error('Sin señal'); x.red = true; throw x }
        const j = await r.json().catch(() => null);
        if (!r.ok) { const x = new Error((j && (j.message || j.msg || j.error_description)) || 'Error ' + r.status); x.status = r.status; throw x }
        return j
    }
    function abrirSesion(j) {
        sesion = { access: j.access_token, refresh: j.refresh_token, vence: Date.now() + j.expires_in * 1000, user: j.user.id, email: j.user.email };
        localStorage.liq_sesion = JSON.stringify(sesion)
    }
    function cerrarSesion() { sesion = null; delete localStorage.liq_sesion; mostrar('') }
    async function token() {
        if (Date.now() > sesion.vence - 60000) {
            try { abrirSesion(await pedir('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: sesion.refresh }) })) }
            catch (e) { if (e.status === 400 || e.status === 401) cerrarSesion(); throw e }
        }
        return sesion.access
    }
    async function bajar(desde) {
        const filas = [];
        for (; ;) {
            const l = await pedir(`/rest/v1/registros?select=clave,data,borrado,version&user_id=eq.${sesion.user}&version=gt.${desde}&order=version.asc&limit=500`, {}, await token());
            if (!l.length) return filas;
            filas.push(...l); desde = l[l.length - 1].version
        }
    }
    // No tocar los datos mientras hay un formulario abierto
    const editando = () => !!document.querySelector('.f:not(.hide), #lform:not(.hide), #cralta:not(.hide)');
    function descargar(nombre, datos) {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(datos)], { type: 'application/json' })); a.download = nombre; a.click()
    }
    function refrescar() { save(); routes(); clients(); load() }

    async function enlazar() {
        const filas = await bajar(0), m = { url, user: sesion.user, cursor: 0, base: {} };
        const hayLocal = S.clients.length || Object.values(S.days).some(conContenido);
        if (!filas.length) {
            if (!confirm(`La nube está vacía.\n\n¿Subir los datos de ESTE dispositivo (${S.clients.length} clientes)? Hazlo desde el que tiene tus datos buenos.`)) return false;
            guardarMeta(m); return true
        }
        if (hayLocal) {
            descargar(`antes-de-enlazar-${date}.json`, S);
            if (!confirm('La nube ya tiene datos. Los de este dispositivo se REEMPLAZARÁN (se descargó un respaldo). No se mezclan.\n\n¿Reemplazar?')) return false
        }
        S = base0();
        filas.forEach(r => { if (!r.borrado) aplicar(S, r.clave, r.data); m.base[r.clave] = { v: r.version, h: r.borrado ? null : hash(canon(r.data)) }; m.cursor = r.version });
        save(); guardarMeta(m); refrescar(); return true
    }

    async function traer() {
        const filas = await bajar(meta().cursor);
        if (!filas.length) return true;
        if (editando()) return false;
        const m = meta(), local = aplanar(S), choques = []; let cambio = false;
        const poner = r => { aplicar(S, r.clave, r.borrado ? null : r.data); cambio = true };
        filas.forEach(r => {
            const remoto = r.borrado ? null : hash(canon(r.data)), mio = local.has(r.clave) ? hash(canon(local.get(r.clave))) : null, antes = m.base[r.clave] ? m.base[r.clave].h : null;
            if (mio !== remoto) {
                if (mio === antes) poner(r);
                else if (remoto !== antes) choques.push(r)
            }
            m.base[r.clave] = { v: r.version, h: remoto }; m.cursor = r.version
        });
        if (choques.length) {
            const copia = choques.map(r => ({ clave: r.clave, este: local.get(r.clave) || null, nube: r.borrado ? null : r.data }));
            descargar(`conflicto-${date}.json`, copia);
            const detalle = copia.slice(0, 5).map(c => `${c.clave}\n  Este: ${canon(c.este).slice(0, 120)}\n  Nube: ${canon(c.nube).slice(0, 120)}`).join('\n');
            if (!confirm(`${choques.length} dato(s) cambiaron aquí y en el otro dispositivo (se descargó una copia de ambas versiones).\n\n${detalle}\n\nAceptar = conservar lo de ESTE dispositivo\nCancelar = usar lo de la NUBE`)) choques.forEach(poner)
        }
        // Días creados solos y sin movimientos: se vuelven a calcular
        Object.entries(S.days).forEach(([f, d]) => { if (d.baseAuto && !conContenido(d)) delete S.days[f] });
        save(); guardarMeta(m); if (cambio) refrescar();
        return true
    }

    async function subir() {
        const m = meta(), local = aplanar(S), cambios = [];
        save(); // conserva los identificadores recién asignados
        local.forEach((v, k) => { const h = hash(canon(v)); if (!m.base[k] || m.base[k].h !== h) cambios.push({ clave: k, data: v, borrado: false, base: m.base[k] ? m.base[k].v : 0, h }) });
        Object.keys(m.base).forEach(k => { if (m.base[k].h && !local.has(k)) cambios.push({ clave: k, data: null, borrado: true, base: m.base[k].v, h: null }) });
        const borrados = cambios.filter(c => c.borrado).length;
        if (borrados > 20 && !confirm(`⚠️ Se van a BORRAR ${borrados} datos de la nube. Si no borraste tanto (por ejemplo, importaste un archivo viejo), pulsa Cancelar.\n\n¿Borrar?`)) { bloqueado = 'Borrado masivo cancelado. No se subió nada.'; return }
        for (let i = 0; i < cambios.length; i += 500) {
            const lote = cambios.slice(i, i + 500);
            const res = await pedir('/rest/v1/rpc/guardar', { method: 'POST', body: JSON.stringify({ p_cambios: lote.map(({ h, ...c }) => c) }) }, await token());
            const act = meta(), hs = new Map(lote.map(c => [c.clave, c.h]));
            res.forEach(r => act.base[r.clave] = { v: r.version, h: hs.get(r.clave) }); guardarMeta(act)
        }
    }

    async function sincronizar(reintento) {
        if (!sesion || ocupado || bloqueado || editando()) return mostrar();
        ocupado = true;
        try {
            const m = meta();
            if (m && (m.user !== sesion.user || m.url !== url)) { bloqueado = 'Este dispositivo está enlazado a otra cuenta o proyecto.'; return }
            if (!m && !await enlazar()) { cerrarSesion(); return }
            if (await traer()) await subir();
            estado = ''
        } catch (e) {
            if (e.message === 'CONFLICTO' && !reintento) { ocupado = false; return await sincronizar(true) }
            estado = e.red ? 'sin señal' : 'error'; btn.title = e.message
        } finally { ocupado = false; mostrar() }
    }

    btn.onclick = () => {
        const secreta = clave.startsWith('sb_secret_') || (() => { try { return JSON.parse(atob(clave.split('.')[1])).role === 'service_role' } catch (e) { return false } })();
        if (secreta) return alert('⚠️ config.js tiene una clave SECRETA. Quítala, rótala en Supabase y usa la publicable.');
        if (!url || /TU-PROYECTO|PEGA_AQUI/.test(url + clave)) return alert('Completa config.js con la URL y la clave publicable');
        dlg.innerHTML = sesion ? `<p>${esc(sesion.email || '')}</p><p class="mut">${esc(bloqueado || (estado === 'error' ? btn.title : '') || 'Sincroniza solo cada 30 segundos y al recuperar la señal.')}</p><div class="row"><button data-n="ya">Sincronizar ahora</button><button class="g" data-n="salir">Cerrar sesión</button><button class="g" data-n="x">Cerrar</button></div>`
            : `<form class="grid"><input name="correo" type="email" placeholder="correo" required><input name="pass" type="password" placeholder="contraseña" required><button>Entrar</button><button type="button" class="g" data-n="x">Cerrar</button></form>`;
        dlg.showModal();
        const f = dlg.querySelector('form');
        if (f) f.onsubmit = async e => {
            e.preventDefault();
            try { abrirSesion(await pedir('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: f.correo.value, password: f.pass.value }) })); dlg.close(); sincronizar() }
            catch (x) { alert(x.red ? 'Para entrar la primera vez necesitas señal' : x.message) }
        }
    };
    dlg.onclick = e => {
        const a = e.target.dataset.n; if (!a) return; dlg.close();
        if (a === 'salir') cerrarSesion();
        if (a === 'ya') { if (!/otra cuenta/.test(bloqueado) && !/pestaña/.test(bloqueado)) bloqueado = ''; sincronizar() }
    };

    // Dos pestañas a la vez se pisan los datos
    addEventListener('storage', e => { if (e.key === 'liq') { bloqueado = 'La app está abierta en otra pestaña.'; mostrar(); alert('La app está abierta en dos pestañas. Cierra una y recarga la otra antes de seguir registrando.') } });
    addEventListener('online', () => sincronizar());
    addEventListener('offline', () => mostrar('sin señal'));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar() });
    setInterval(() => sincronizar(), 30000);
    setInterval(() => { if (!ocupado) mostrar() }, 3000);
    root.Nube = { sincronizar: () => sincronizar() };
    mostrar(); sincronizar()
})(this);
