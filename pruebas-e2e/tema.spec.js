const { test, expect } = require('./ayudas');

test('tema: tema.css se carga y define la paleta del prototipo (claro y oscuro)', async ({ app, page }) => {
  await app.abrir();
  expect(await page.evaluate(() => [...document.styleSheets].filter(s => (s.href || '').includes('tema.css')).length)).toBe(1);
  const v = () => page.evaluate(() => { const s = getComputedStyle(document.documentElement); return { ac: s.getPropertyValue('--ac').trim(), bg: s.getPropertyValue('--bg').trim(), mal: s.getPropertyValue('--mal').trim() } });
  expect(await v()).toEqual({ ac: '#1d5fd6', bg: '#f3f4f6', mal: '#c0262d' });
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await v()).toMatchObject({ ac: '#3d7be8', bg: '#101317' });
  await app.verificar();
});

test('tema: en el iPhone ningún botón visible mide menos de 44 px ni campo menos de 16 px, en las 3 vistas', async ({ app, isMobile }) => {
  test.skip(!isMobile, 'solo iPhone');
  const { page } = app; await app.abrir();
  for (const v of ['hoy', 'clientes', 'dia']) {
    await app.vista(v);
    const malos = await page.evaluate(() => {
      const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' };
      const nom = e => e.id ? '#' + e.id : e.tagName.toLowerCase() + ((e.dataset && (e.dataset.l || e.dataset.a || e.dataset.k || e.dataset.v || e.dataset.t)) ? '[' + (e.dataset.l || e.dataset.a || e.dataset.k || e.dataset.v || e.dataset.t) + ']' : '');
      const out = [];
      document.querySelectorAll('button').forEach(b => { if (vis(b) && b.getBoundingClientRect().height < 43.5) out.push('botón ' + nom(b) + ' ' + Math.round(b.getBoundingClientRect().height) + 'px') });
      document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]),select,textarea').forEach(c => { if (vis(c) && parseFloat(getComputedStyle(c).fontSize) < 16) out.push('campo ' + nom(c) + ' ' + getComputedStyle(c).fontSize) });
      return out;
    });
    expect(malos, `vista ${v}`).toEqual([]);
  }
  await app.verificar();
});