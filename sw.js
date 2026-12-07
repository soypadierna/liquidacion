// Permite abrir la app sin señal. Al cambiar cualquier archivo, sube el número de VERSION.
// Un archivo nuevo se agrega a ARCHIVOS SOLO cuando ya está subido al repo (si no, el service worker falla al instalar).
const VERSION = 'liq-v32';
const ARCHIVOS = ['./', 'index.html', 'tema.css', 'motor.js', 'motor-interes.js', 'creditos.js', 'creditos-interes.js', 'lista.js', 'ficha.js', 'ficha-lista.js', 'deshacer.js', 'cierre.js', 'credito-form.js', 'navegacion.js', 'faltan.js', 'resumen.js', 'avisos.js', 'config.js', 'nube.js', 'ficha-cliente.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(x => x.startsWith('liq-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
    const u = new URL(e.request.url);
    if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Supabase nunca se guarda en caché
    e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});