// Fase 9d: ficha de cliente en la pestaña Clientes. Va en pruebas-e2e/. Datos inventados sembrados en localStorage.
// Se bloquea todo lo que no sea localhost: así la app jamás sincroniza estos datos de prueba con la nube.
const { test, expect } = require('@playwright/test');
const dia = (e) => ({ base: '', km: '', e, ref: [], nue: [], gas: [], ext: [], notas: '' });
const alta = (id, cli) => ({ id, cli, desde: '2026-10-01', frecuencia: 'diario', modo: 'cada15', diasFijos: [], cuota: 10, saldoInicial: 1000, primera: '2026-10-02', atrasadas: 0 });
const SEMILLA = {
    clients: [
        { id: 'c1', name: 'Marta Prueba', card: '', route: 'Ruta 1', zona: 'Norte', phone: '8888-0000', addr: 'Barrio Norte, casa azul', loc: 'https://maps.app.goo.gl/abc123' },
        { id: 'c2', name: 'Luis Prueba', card: '', route: 'Ruta 1', phone: '', addr: '', loc: '' }
    ],
    days: {
        '2026-11-20': dia([{ id: 'c1', nm: 'Marta Prueba', e: 10, s: 0, k: 'p' }]),
        '2026-11-21': dia([{ id: 'c1', nm: 'Marta Prueba', e: 0, s: 5, k: 'p' }])
    },
    altas: [alta('a1', 'c1'), alta('a2', 'c2')], reagendas: [], zonas: {}
};

test('la ficha del cliente muestra llamar, WhatsApp, ruta, dirección y últimos pagos', async ({ page }) => {
    await page.route(u => !['localhost', '127.0.0.1'].includes(new URL(u).hostname), r => r.abort());
    await page.addInitScript(s => { if (!localStorage.liq) localStorage.liq = JSON.stringify(s) }, SEMILLA);
    await page.goto('/');
    await page.locator('#nv-bar [data-v=clientes]').click();
    const fichas = page.locator('#crl [data-fc]');
    await expect(fichas).toHaveCount(2, { timeout: 7000 });

    const marta = page.locator('#crl [data-fc=c1]');
    await expect(marta.locator('a[href="tel:88880000"]')).toBeVisible();
    await expect(marta.locator('a[href="https://wa.me/50688880000"]')).toBeVisible();
    await expect(marta.locator('a[href="https://maps.app.goo.gl/abc123"]')).toBeVisible();
    await expect(marta).toContainText('Barrio Norte, casa azul');
    await expect(marta).toContainText('Norte');
    const pagos = await marta.locator('.fc-p li').allInnerTexts();
    expect(pagos).toEqual(['21/11 · 5 · SINPE', '20/11 · 10 · efectivo']);

    const luis = page.locator('#crl [data-fc=c2]');
    await expect(luis).toContainText('Sin teléfono');
    await expect(luis).toContainText('Sin pagos registrados');

    // solo lectura: abrir la pestaña no cambia los datos guardados
    const guardado = await page.evaluate(() => JSON.parse(localStorage.liq));
    expect(guardado.days['2026-11-20'].e.length).toBe(1);
    expect(guardado.clients.length).toBe(2);
});

test('la ficha no se duplica al repintar y sigue ahí tras buscar', async ({ page }) => {
    await page.route(u => !['localhost', '127.0.0.1'].includes(new URL(u).hostname), r => r.abort());
    await page.addInitScript(s => { if (!localStorage.liq) localStorage.liq = JSON.stringify(s) }, SEMILLA);
    await page.goto('/');
    await page.locator('#nv-bar [data-v=clientes]').click();
    await expect(page.locator('#crl [data-fc]')).toHaveCount(2, { timeout: 7000 });
    await page.locator('#crq').fill('marta');
    await expect(page.locator('#crl [data-fc]')).toHaveCount(1);
    await page.locator('#crq').fill('');
    await expect(page.locator('#crl [data-fc]')).toHaveCount(2);
    await expect(page.locator('#crl [data-fc=c1]')).toHaveCount(1);
});
