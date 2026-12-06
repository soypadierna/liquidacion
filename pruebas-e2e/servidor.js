// Servidor estático local para las pruebas. Sirve la carpeta de la app y reemplaza config.js por uno vacío:
// las pruebas nunca hablan con Supabase ni usan tu clave.
const http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.resolve(__dirname, '..'), PUERTO = Number(process.env.PUERTO || 4173);
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  const fin = (c, t, b) => { res.writeHead(c, { 'Content-Type': t || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(b) };
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (p === '/favicon.ico') return fin(204);
    if (p === '/config.js') return fin(200, TIPOS['.js'], 'window.LIQ_CONFIG = {};');
    if (p.endsWith('/')) p += 'index.html';
    const f = path.resolve(RAIZ, '.' + p), rel = path.relative(RAIZ, f).split(path.sep);
    if (rel[0] === '..' || ['pruebas-e2e', 'node_modules', '.git', 'respaldos'].includes(rel[0])) return fin(404, null, 'no existe');
    fs.readFile(f, (e, d) => e ? fin(404, null, 'no existe') : fin(200, TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream', d));
  } catch (e) { fin(400, null, 'mala petición') }
}).listen(PUERTO, '127.0.0.1', () => console.log('Servidor de pruebas en http://127.0.0.1:' + PUERTO));