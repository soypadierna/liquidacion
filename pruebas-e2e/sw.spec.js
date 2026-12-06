const fs = require('fs'), path = require('path');
const { test, expect, RAIZ, archivosDeSw } = require('./ayudas');

test('sw.js: todos los archivos de ARCHIVOS existen', () => {
  const { version, archivos } = archivosDeSw();
  expect(version).toMatch(/^liq-v\d+$/);
  archivos.filter(a => a !== './').forEach(a => expect(fs.existsSync(path.join(RAIZ, a)), `falta ${a}`).toBe(true));
});
test('sw.js: todos los scripts y hojas de estilo de index.html están en ARCHIVOS', () => {
  const { archivos } = archivosDeSw();
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m => m[1]);
  const estilos = [...html.matchAll(/<link\b[^>]*>/g)].map(m => m[0]).filter(t => /rel=["']stylesheet["']/.test(t)).map(t => (/href=["']([^"']+)["']/.exec(t) || [])[1]).filter(Boolean);
  expect(scripts.length).toBeGreaterThan(10);
  [...scripts, ...estilos].forEach(s => expect(archivos, `${s} no está en ARCHIVOS (sin señal no cargaría)`).toContain(s));
  expect(archivos).toContain('index.html');
});