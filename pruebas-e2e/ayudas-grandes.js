// Datos inventados grandes y costo de la sincronización (aproximado, en Node).
const path = require('path');
const N = require(path.join(__dirname, '..', 'nube.js'));
const HOY = '2026-12-02';
const sumar = (f, d) => { const x = new Date(f + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10) };
const dow = f => new Date(f + 'T12:00:00Z').getUTCDay();
const dif = (a, b) => Math.round((new Date(a + 'T12:00:00Z') - new Date(b + 'T12:00:00Z')) / 864e5);
function rng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 }

// 70 % de créditos de solo interés / interés + capital (sin plazo: un pago por período durante todo el historial)
// 30 % de cuotas fijas de 30 días (nacieron hace poco; las anteriores ya salieron de la agenda)
function grande({ clientes, dias, seed = 7 }) {
  const R = rng(seed), clients = [], altas = [], days = {};
  const dia = f => days[f] || (days[f] = { base: '', km: '', e: [], ref: [], nue: [], gas: [], ext: [], notas: '' });
  for (let i = 0; i < clientes; i++) {
    const id = 'k' + i, nombre = 'Cliente ' + String(i).padStart(4, '0'), t = i % 10;
    clients.push({ id, name: nombre, card: '', route: 'Ruta ' + (1 + i % 4), phone: '88' + String(100000 + i), addr: 'Barrio ' + (i % 30) + ', casa ' + i, loc: '', zona: 'Zona ' + (i % 6) });
    let desde = sumar(HOY, -(dias - 1) + Math.floor(R() * 4)), paga;
    if (t < 7) {
      const ic = t < 4, quin = !ic && i % 2 === 1, base = 1000 + (i % 5) * 200, pct = ic ? 10 : 20, paso = quin ? 15 : 7;
      const primera = sumar(desde, paso), cuota = ic ? base * pct / 100 : Math.round(base * pct / 100 / (quin ? 2 : 4));
      altas.push({ id: 'a' + i, cli: id, desde, tipo: ic ? 'interes' : 'intcap', frecuencia: quin ? 'quincenal' : 'semanal', modo: 'cada15', diasFijos: [], base, pct, primera, capCuota: ic ? 0 : 20, recalculos: [], cambiosCap: [] });
      paga = f => { const n = dif(f, primera); return n >= 0 && n % paso === 0 && R() < .85 ? cuota + (R() < .3 ? 20 : 0) : 0 };
    } else {
      desde = sumar(HOY, -Math.min(dias - 1, 8 + (i % 20)));
      altas.push({ id: 'a' + i, cli: id, desde, frecuencia: 'diario', modo: 'cada15', diasFijos: [], cuota: 10, saldoInicial: 300, primera: sumar(desde, 1), atrasadas: 0 });
      paga = () => R() < .85 ? 10 : 0;
    }
    for (let f = sumar(desde, 1); f <= HOY; f = sumar(f, 1)) {
      const m = dow(f) === 0 ? 0 : paga(f);
      if (m > 0) dia(f).e.push({ id, nm: nombre, e: m, s: 0, k: 'p', c: 0 });
    }
  }
  return { clients, altas, reagendas: [], zonas: {}, days };
}

// Copia de canon y hash de nube.js: lo que hace pendientes() cada 3 s con la sesión abierta
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
function hash(t) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(16) + '-' + (a >>> 0).toString(16) + '-' + t.length
}
function costoNube(S) {
  const copia = JSON.parse(JSON.stringify(S)), a = process.hrtime.bigint();
  const m = N.aplanar(copia); let n = 0, base = 0;
  m.forEach((v, k) => { hash(canon(v)); n++; base += k.length + 45 }); // liq_nube guarda por registro: clave + {v, h}
  return { ms: Math.round(Number(process.hrtime.bigint() - a) / 1e5) / 10, registros: n, liqNube: base };
}
module.exports = { grande, costoNube };