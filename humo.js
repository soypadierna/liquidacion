// Prueba de humo con jsdom (no es un navegador real). lista.js y config.js no están en la carpeta: se ignoran.
const { JSDOM, VirtualConsole } = require('jsdom'), fs = require('fs');
const vc = new VirtualConsole(); const logs = []; vc.on('jsdomError', e => logs.push('ERR ' + (e.detail && e.detail.message || e.message))); vc.on('error', m => logs.push('console.error ' + m)); vc.on('warn', m => logs.push('warn ' + m));
const dom = new JSDOM(fs.readFileSync('index.html', 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => fs.existsSync(f) ? '<script>' + fs.readFileSync(f, 'utf8').replace(/<\/script>/g, '<\\/script>') + '</script>' : ''), { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) { w.localStorage.liq_interes = '1'; w.localStorage.liq = JSON.stringify({ clients: [{ id: 'k1', name: 'Cliente Prueba', card: '', route: 'R1', phone: '', addr: '', loc: '' }, { id: 'k2', name: 'Otro Cliente', card: '', route: 'R1', phone: '', addr: '', loc: '' }], days: {} });
    const al = []; w.alert = m => al.push(m); w.confirm = m => { al.push('CONFIRM: ' + m); return true }; w.__al = al; w.scrollTo = () => { }; w.Element.prototype.scrollIntoView = () => { } } });
const w = dom.window, d = w.document, esperar = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await esperar(800);
  const out = (x) => console.log(x);
  out('Creditos: ' + typeof w.Creditos + ' · Interes: ' + typeof w.Interes);
  d.querySelector('[data-t=cre]').click(); await esperar(50);
  const bs = [...d.querySelectorAll('#crf button')].map(b => b.dataset.a); out('botones en Faltan datos: ' + bs.join(','));
  w.document.querySelector('#crq').value = 'a'; w.document.querySelector('#crq').dispatchEvent(new w.Event('input')); await esperar(50);
  out('tras buscar (panel reescribe): ' + [...d.querySelectorAll('#crf button')].map(b => b.dataset.a).join(','));
  d.querySelector('#crq').value = ''; d.querySelector('#crq').dispatchEvent(new w.Event('input')); await esperar(50);
  const ai = d.querySelector('#crf button[data-a=ai-abrir]'); ai.click(); await esperar(20);
  const raiz = d.querySelector('#cralta'); out('cralta visible: ' + !raiz.classList.contains('hide') + ' · ai=' + raiz.dataset.ai + ' · campos intcap ocultos: ' + [...raiz.querySelectorAll('[data-ai-solo=intcap]')].every(x => x.classList.contains('hide')));
  const set = (n, v) => { const e = raiz.querySelector(`[name=ai-${n}]`); e.value = v; e.dispatchEvent(new w.Event('change', { bubbles: true })) };
  set('tipo', 'intcap'); out('tras elegir intcap, recálculos oculto: ' + raiz.querySelector('[data-ai-solo=interes]').classList.contains('hide'));
  set('tipo', 'interes'); set('base', '1000'); set('pct', '10'); set('inicio', '2026-10-05');
  set('abonos', '2026-10-12 ; 100\n2026-10-19 ; 150\n2026-10-12 ; 5');
  raiz.querySelector('[data-a=ai-guardar]').click(); out('error esperado (fecha repetida): ' + w.__al.pop().split('\n')[0]);
  set('abonos', '2026-10-12 ; 100\n2026-10-19 ; 150\n2026-10-26 ; s100\n2026-11-02 ; 100');
  const antes = JSON.parse(w.localStorage.liq);
  raiz.querySelector('[data-a=ai-guardar]').click();
  const msgs = w.__al.splice(0); out(msgs.map(m => m.slice(0, 700)).join('\n---\n'));
  const S = JSON.parse(w.localStorage.liq);
  out('guardado: altas=' + S.altas.length + ' días=' + Object.keys(S.days).sort().join(',') + ' · base 10-12=' + JSON.stringify(S.days['2026-10-12'].base));
  out('pago 10-26: ' + JSON.stringify(S.days['2026-10-26'].e[0]));
  out('ai-guardar con #cralta oculto: ' + raiz.classList.contains('hide'));
  out('botones tras guardar: ' + [...d.querySelectorAll('#crf button, #crl button')].map(b => b.dataset.a).join(','));
  out('logs: ' + (logs.filter(l => !/lista.js|config.js|Could not load/.test(l)).join(' | ') || '(sin errores)'));
  w.close();
})();