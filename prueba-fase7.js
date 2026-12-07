const assert = require('assert'), N = require('./navegacion.js'), Fa = require('./faltan.js');

// 1. qué muestra cada vista
assert.strictEqual(N.plan('nada'), null);
let p = N.plan('hoy');
assert.deepStrictEqual(Object.keys(p.cont).sort(), ['cli', 'cre', 'liq', 'lis', 'pag']);
assert(p.cont.liq.visible && p.cont.lis.visible && !p.cont.cli.visible && !p.cont.pag.visible && !p.cont.cre.visible);
assert(p.cont.liq.orden < p.cont.lis.orden);
assert.deepStrictEqual(N.SECCIONES.filter(k => p.sec[k]), ['reg', 'cred']); assert.strictEqual(p.legado, 'lis');
p = N.plan('clientes');
assert.deepStrictEqual(N.CONT.filter(k => p.cont[k].visible).sort((a, b) => p.cont[a].orden - p.cont[b].orden), ['liq', 'cre', 'cli', 'pag']);
assert.deepStrictEqual(N.SECCIONES.filter(k => p.sec[k]), ['cred']); assert.strictEqual(p.legado, 'cre');
p = N.plan('dia');
assert.deepStrictEqual(N.CONT.filter(k => p.cont[k].visible), ['liq']);
assert.deepStrictEqual(N.SECCIONES.filter(k => p.sec[k]), ['base', 'ref', 'nue', 'gas', 'notas', 'rep']); assert.strictEqual(p.legado, 'liq');
// 2. ninguna función queda sin acceso: cada contenedor y cada sección se ve en alguna vista
const secs = new Set(), conts = new Set();
Object.keys(N.VISTAS).forEach(v => { const q = N.plan(v); N.SECCIONES.forEach(k => q.sec[k] && secs.add(k)); N.CONT.forEach(k => q.cont[k].visible && conts.add(k)) });
assert.strictEqual(secs.size, N.SECCIONES.length); assert.strictEqual(conts.size, N.CONT.length);
// 3. atajos y etiqueta de Clientes
assert.strictEqual(N.atajo('KeyL'), 'hoy'); assert.strictEqual(N.atajo('KeyG'), 'dia'); assert.strictEqual(N.atajo('KeyX'), 'dia');
assert.strictEqual(N.atajo('KeyA'), null); assert.strictEqual(N.atajo(undefined), null);
assert.strictEqual(N.contarFaltan('Créditos (faltan 12)'), 12); assert.strictEqual(N.contarFaltan('Créditos'), 0); assert.strictEqual(N.contarFaltan(''), 0); assert.strictEqual(N.contarFaltan(null), 0);
// 4. formularios abiertos con texto
assert.strictEqual(N.conTexto([{ tipo: 'text', valor: '', defecto: '' }]), false);
assert.strictEqual(N.conTexto([{ tipo: 'text', valor: '  ', defecto: '' }]), false);
assert.strictEqual(N.conTexto([{ tipo: 'text', valor: 'abc', defecto: '' }]), true);
assert.strictEqual(N.conTexto([{ tipo: 'textarea', valor: 'a' }]), true);
assert.strictEqual(N.conTexto([{ tipo: 'text', valor: '0', defecto: '0' }]), false);        // valor por defecto: no cuenta
assert.strictEqual(N.conTexto([{ tipo: 'text', valor: '5', defecto: '0' }]), true);
assert.strictEqual(N.conTexto([{ tipo: 'select-one', valor: 'compromiso de pago' }, { tipo: 'checkbox', valor: 'on' }]), false);

// 5. «Faltan datos» por campo: teléfono, dirección, ruta
const c = { id: 'k1', name: 'Marta', phone: '', addr: '', route: '' };
assert.deepStrictEqual(Fa.faltantes(c), ['phone', 'addr', 'route']);
assert.strictEqual(Fa.siguiente(c), 'phone');
c.phone = '8888'; assert.strictEqual(Fa.siguiente(c), 'addr');
c.addr = '  Barrio Norte '; assert.strictEqual(Fa.siguiente(c), 'route');
assert.deepStrictEqual(Fa.faltantes({ id: 'x' }), ['phone', 'addr', 'route']);               // campos ausentes también faltan
c.route = 'Ruta 1'; assert.strictEqual(Fa.siguiente(c), null);
assert.strictEqual(Fa.siguiente({ id: 'k2', phone: '', inactivo: true }), null);
assert.strictEqual(Fa.siguiente({ id: 'k3', phone: '' }, new Set(['k3'])), null);            // «Después»
assert.strictEqual(Fa.siguiente({ id: 'k4', phone: '' }, new Set(['k3'])), 'phone');
assert.strictEqual(Fa.siguiente(null), null);
// 6. guardar el dato
const d = { id: 'k5', name: 'Ana', phone: '', addr: '', route: '' };
assert.strictEqual(Fa.aplicarDato(d, 'phone', '  8888   1111 '), true); assert.strictEqual(d.phone, '8888 1111');
assert.strictEqual(Fa.aplicarDato(d, 'addr', '   '), false); assert.strictEqual(d.addr, '');
assert.strictEqual(Fa.aplicarDato(d, 'addr', ''), false); assert.strictEqual(Fa.aplicarDato(d, 'addr', null), false);
assert.strictEqual(Fa.aplicarDato(d, 'name', 'Otro'), false); assert.strictEqual(d.name, 'Ana'); // solo los 3 campos
assert.strictEqual(Fa.aplicarDato(d, 'route', 'Ruta 2'), true); assert.strictEqual(d.route, 'Ruta 2');
assert.strictEqual(Fa.aplicarDato(null, 'phone', 'x'), false);
assert.deepStrictEqual(Object.keys(d).sort(), ['addr', 'id', 'name', 'phone', 'route']);        // no se agregó ningún campo
// 7. texto del aviso
let h = Fa.htmlAviso({ id: 'k"1', name: 'M' }, 'phone', '82 <b>', 3, '');
assert(h.includes('Falta teléfono')); assert(h.includes('data-id="k&quot;1"')); assert(h.includes('data-campo="phone"')); assert(h.includes('data-total="3"'));
assert(h.includes('82 &lt;b&gt;')); assert(h.includes('inputmode="tel"')); assert(!h.includes('list="fd-rutas"')); assert(h.includes('3 datos por completar'));
assert(h.includes('data-fd="ok"') && h.includes('data-fd="luego"') && h.includes('font-size:16px') && h.includes('min-height:44px'));
h = Fa.htmlAviso({ id: 'k2' }, 'route', '', 1, 'Escribe el dato o toca Después.');
assert(h.includes('Falta ruta')); assert(h.includes('list="fd-rutas"')); assert(h.includes('1 dato por completar')); assert(h.includes('Escribe el dato o toca Después.'));
assert(Fa.htmlAviso({ id: 'k3' }, 'addr', '', 2, '').includes('Falta dirección'));
console.log('Fase 7: OK');