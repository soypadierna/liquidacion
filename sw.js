// Permite abrir la app sin señal. Al cambiar cualquier archivo, sube el número de VERSION.
const VERSION = 'liq-v13';
const ARCHIVOS = ['./', 'index.html', 'motor.js', 'motor-interes.js', 'creditos.js', 'creditos-interes.js', 'lista.js', 'config.js', 'nube.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(x => x.startsWith('liq-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
    const u = new URL(e.request.url);
    if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Supabase nunca se guarda en caché
    e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
