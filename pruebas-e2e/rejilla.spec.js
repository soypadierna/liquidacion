// Fase 9c: tres paneles en PC ancho y vuelta a Día al achicar. Va en pruebas-e2e/. Usa la app tal cual (sin datos).
const { test, expect } = require('@playwright/test');
const caja = (page, s) => page.locator(s).first().boundingBox();

test.describe('9c: tres paneles (≥1200 px)', () => {
    test.use({ viewport: { width: 1400, height: 600 } });
    test('lista, centro y día en columnas, sin Día ni desbordes', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('body.nv-rejilla')).toHaveCount(1);
        await expect(page.locator('#nv-bar [data-v=dia]')).toBeHidden();
        const l = await caja(page, '#lis'), c = await caja(page, '#nv-c2'), d = await caja(page, '#liq');
        expect(l.x + l.width).toBeLessThanOrEqual(c.x + 1);
        expect(c.x + c.width).toBeLessThanOrEqual(d.x + 1);
        const orden = await page.$$eval('#nv-c2 > section', ls => ls.map(s => !!s.querySelector('#uc-abrir') ? 'cred' : !!s.querySelector('#in') ? 'reg' : '?'));
        expect(orden).toEqual(['cred', 'reg']);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
    test('izquierda y centro quedan fijos al desplazar; la derecha se mueve', async ({ page }) => {
        await page.goto('/');
        const antes = await caja(page, '#liq'), l0 = await caja(page, '#lis');
        await page.evaluate(() => scrollTo(0, 250));
        const y = await page.evaluate(() => scrollY);
        test.skip(y < 50, 'la página no es lo bastante alta para desplazarse con estos datos');
        const despues = await caja(page, '#liq'), l1 = await caja(page, '#lis');
        expect(despues.y).toBeLessThan(antes.y - 40);
        expect(l1.y).toBeGreaterThanOrEqual(0);
        expect(l1.y).toBeLessThan(l0.y);
    });
    test('Alt+G y Alt+X solo enfocan; Alt+L enfoca el registro rápido', async ({ page }) => {
        await page.goto('/');
        await page.keyboard.press('Alt+KeyG'); await expect(page.locator('#gin')).toBeFocused();
        await page.keyboard.press('Alt+KeyX'); await expect(page.locator('#xin')).toBeFocused();
        await page.keyboard.press('Alt+KeyL'); await expect(page.locator('#in')).toBeFocused();
        await expect(page.locator('body.nv-rejilla')).toHaveCount(1);
    });
    test('Clientes sale de la rejilla y Hoy vuelve', async ({ page }) => {
        await page.goto('/');
        await page.locator('#nv-bar [data-v=clientes]').click();
        await expect(page.locator('body.nv-rejilla')).toHaveCount(0);
        await expect(page.locator('#nv-c2')).toHaveCount(0);
        await page.locator('#nv-bar [data-v=hoy]').click();
        await expect(page.locator('body.nv-rejilla')).toHaveCount(1);
        await expect(page.locator('#nv-c2 #in')).toHaveCount(1);
    });
    test('lo escrito en el registro rápido sobrevive a achicar y ensanchar', async ({ page }) => {
        const errores = []; page.on('pageerror', e => errores.push(e.message));
        await page.goto('/');
        await expect(page.locator('#nv-c2 #in')).toHaveCount(1, { timeout: 5000 });
        await page.locator('#in').fill('marta 5');
        await page.setViewportSize({ width: 1100, height: 700 });
        await expect(page.locator('#nv-c2')).toHaveCount(0, { timeout: 5000 });
        await expect(page.locator('#liq #in')).toHaveCount(1);
        await expect(page.locator('#in')).toHaveValue('marta 5');
        await page.setViewportSize({ width: 1400, height: 700 });
        await expect(page.locator('#nv-c2 #in')).toHaveCount(1, { timeout: 5000 });
        await expect(page.locator('#in')).toHaveValue('marta 5');
        await expect(page.locator('#uc-abrir')).toBeVisible();
        expect(errores).toEqual([]);
    });
});
test.describe('9c: por debajo de 1200 px todo sigue como en la fase 7', () => {
    test.use({ viewport: { width: 1100, height: 700 } });
    test('hay tres botones y no hay rejilla', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('body.nv-rejilla')).toHaveCount(0);
        await expect(page.locator('#nv-bar [data-v=dia]')).toBeVisible();
        await page.locator('#nv-bar [data-v=dia]').click();
        await expect(page.locator('#out')).toBeVisible();
    });
});
