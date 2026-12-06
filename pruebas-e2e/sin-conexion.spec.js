const { test, expect, HOY, archivosDeSw } = require('./ayudas');
test.use({ serviceWorkers: 'allow' });

test('sin conexión: abre desde la caché, guarda un pago y sigue ahí al recargar', async ({ app, context, page }) => {
  await app.abrir();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const { archivos } = archivosDeSw();
  await expect.poll(() => page.evaluate(async () => {
    const ks = (await caches.keys()).filter(k => k.startsWith('liq-')); if (!ks.length) return 0;
    return (await (await caches.open(ks[0])).keys()).length;
  })).toBeGreaterThanOrEqual(archivos.length);                           // todos los archivos de sw.js quedaron en caché
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#in')).toBeVisible();
  await app.pagar('marta 250');
  await expect.poll(async () => (await app.pagos()).length).toBe(1);
  await page.reload();
  await expect(page.locator('#in')).toBeVisible();
  expect((await app.S()).days[HOY].e[0]).toMatchObject({ id: 'k1', e: 250 });
  await context.setOffline(false);
  await app.verificar();
});