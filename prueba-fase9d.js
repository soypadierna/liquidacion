// Fase 9d: lógica pura de ficha-cliente.js. Ejecutar: node prueba-fase9d.js
const assert = require('assert'), F = require('./ficha-cliente.js');
let n = 0; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++ };
// teléfono
eq(F.linkTel('8888-0000'), 'tel:88880000'); eq(F.linkTel('+506 8888 0000'), 'tel:+50688880000'); eq(F.linkTel('123'), null); eq(F.linkTel(''), null); eq(F.linkTel(undefined), null);
// WhatsApp: 8 dígitos → 506; con prefijo se respeta
eq(F.linkWa('8888-0000'), 'https://wa.me/50688880000'); eq(F.linkWa('+506 8888 0000'), 'https://wa.me/50688880000');
eq(F.linkWa('00506 88880000'), 'https://wa.me/50688880000'); eq(F.linkWa('573001234567'), 'https://wa.me/573001234567'); eq(F.linkWa('12345'), null);
// ruta: enlace de Maps tal cual; nunca javascript:; sin enlace → coordenadas o dirección
eq(F.linkRuta('https://maps.app.goo.gl/abc', 'x'), 'https://maps.app.goo.gl/abc');
eq(F.linkRuta('maps.app.goo.gl/abc', ''), 'https://maps.app.goo.gl/abc');
eq(F.linkRuta('javascript:alert(1)', ''), null);
eq(F.linkRuta('javascript:alert(1)', 'Barrio Norte'), 'https://www.google.com/maps/search/?api=1&query=Barrio%20Norte');
eq(F.linkRuta('9.93, -84.08', ''), 'https://www.google.com/maps/search/?api=1&query=9.93%2C-84.08');
eq(F.linkRuta('', ''), null); eq(F.linkRuta(undefined, undefined), null);
// método
eq(F.metodo({ e: 5, s: 0 }), 'efectivo'); eq(F.metodo({ e: 0, s: 5 }), 'SINPE'); eq(F.metodo({ e: 3, s: 2 }), 'efectivo + SINPE');
// índice de pagos: más recientes primero, máximo N, solo k='p', agrupado por cliente
const days = {};
for (let i = 1; i <= 8; i++) days['2026-11-0' + i] = { e: [{ id: 'a', k: 'p', e: i, s: 0 }, { id: 'b', k: 'x', e: 0, s: 0 }] };
days['2026-11-09'] = { e: [{ id: 'a', k: 'p', e: 0, s: 7.5, c: 1 }, { id: 'b', k: 'p', e: 1, s: 1 }] };
const ix = F.indicePagos(days, 5);
eq(ix.get('a').length, 5); eq(ix.get('a')[0], { fecha: '2026-11-09', monto: 7.5, e: 0, s: 7.5, c: true, adelanto: false }); eq(ix.get('a')[4].fecha, '2026-11-05');
eq(ix.get('b').length, 1, 'la marca x no es pago'); eq(ix.get('b')[0].monto, 2); eq(F.indicePagos(undefined, 5).size, 0);
// HTML: escapa y avisa de lo que falta
const h = F.html({ route: 'R<1>', zona: 'Norte', card: '2', phone: '', addr: 'Casa "azul"', loc: '' }, []);
assert.ok(h.includes('R&lt;1&gt;') && h.includes('tarjeta #2') && h.includes('Sin teléfono') && h.includes('Casa &quot;azul&quot;') && h.includes('Sin pagos registrados')); n++;
assert.ok(!h.includes('<1>') && h.includes('maps/search')); n++;
const h2 = F.html({ route: 'R1', phone: '8888-0000', addr: '', loc: 'https://maps.app.goo.gl/abc' }, [{ fecha: '2026-11-21', monto: 5, e: 0, s: 5, c: false, adelanto: false }]);
assert.ok(h2.includes('href="tel:88880000"') && h2.includes('wa.me/50688880000') && h2.includes('21/11 · <b>5</b> · SINPE') && h2.includes('rel="noopener noreferrer"')); n++;
console.log('prueba-fase9d: ' + n + ' comprobaciones OK');
