const fs = require('fs');
const { test, expect, HOY, medidas } = require('./ayudas');

// 9c: estos tests prueban las tres vistas (Hoy / Clientes / Día), que existen por debajo de 1200 px. La rejilla se prueba en rejilla.spec.js.
test.beforeEach(async ({ page, isMobile }) => { if (!isMobile) await page.setViewportSize({ width: 1100, height: 800 }) });

const VISTA = {
  hoy: { ve: ['#in', '#lfilas', '#uc-abrir'], no: ['#base', '#out', '#crq', '#pf'] },
  clientes: { ve: ['#crq', '#bulk', '#pf', '#uc-abrir'], no: ['#in', '#base', '#out', '#lfilas'] },
  dia: { ve: ['#base', '#km', 'section:has(#cref)', 'section:has(#cnue)', '#gin', '#xin', '#notas', '#out', '#copy', '#cierre'], no: ['#in', '#lfilas', '#crq', '#pf', '#uc-abrir'] }
};
const una = async (app, n) => expect.poll(async () => (await app.pagos()).length).toBe(n);

test.describe('arranque y vistas', () => {
  test('arranca en Hoy con 3 pestañas, sin errores ni diálogos', async ({ app }) => {
    const { page } = app; await app.abrir();
    await expect(page.locator('#nv-bar [data-v]')).toHaveCount(3);
    await expect(page.locator('#nv-bar [data-v=hoy]')).toHaveClass(/on/);
    await expect(page.locator('#in')).toBeVisible();
    await expect(page.locator('#lfilas')).toBeVisible();
    await expect(page.locator('header nav')).toBeHidden();
    await app.verificar();
  });
  test('cada vista muestra lo suyo y nada queda sin acceso', async ({ app }) => {
    const { page } = app; await app.abrir();
    for (const v of ['hoy', 'clientes', 'dia', 'hoy']) {
      await app.vista(v);
      await expect(page.locator(`#nv-bar [data-v=${v}]`)).toHaveClass(/on/);
      for (const s of VISTA[v].ve) await expect(page.locator(s).first(), `${v}: ${s} debía verse`).toBeVisible();
      for (const s of VISTA[v].no) await expect(page.locator(s).first(), `${v}: ${s} debía estar oculto`).toBeHidden();
    }
    await expect(page.locator('#nv-bar [data-nv=cli]')).toHaveText('Clientes (1)'); // Luis, sin datos de crédito
    await app.verificar();
  });
  test('iPhone: barra inferior, campos de 16 px y botones de 44 px', async ({ app, isMobile }) => {
    test.skip(!isMobile, 'solo en el proyecto iPhone');
    const { page } = app; await app.abrir();
    const bar = await page.locator('#nv-bar').boundingBox(), vp = page.viewportSize();
    expect(bar.y + bar.height).toBeGreaterThan(vp.height - 3);
    expect((await medidas(page, '#nv-bar')).alto).toBeGreaterThanOrEqual(44);
    const ok = (m, campos) => { if (campos) { expect(m.campos).toBeGreaterThan(0); expect(m.fuente).toBeGreaterThanOrEqual(16) } expect(m.alto).toBeGreaterThanOrEqual(44) };
    await page.locator('#in').fill('marta 60');
    await expect(page.locator('#ficha [data-f=just]')).toBeVisible();
    ok(await medidas(page, '#ficha'), true);
    await page.locator('#in').fill('ana');
    await expect(page.locator('#ficha [data-fd=aviso]')).toBeVisible();
    ok(await medidas(page, '#ficha [data-fd=aviso]'), true);
    await page.locator('#in').fill('');
    await page.locator('[data-l=reg][data-id=k2]').click();
    await expect(page.locator('[data-fl-panel=k2]')).toBeVisible();
    ok(await medidas(page, '[data-fl-panel]'), true);
    await app.vista('dia');
    const c = await medidas(page, '#cierre'); expect(c.campos).toBeGreaterThan(0); expect(c.fuente).toBeGreaterThanOrEqual(16);
    await app.vista('hoy');
    await page.locator('#uc-abrir').click();
    await expect(page.locator('dialog[open]')).toBeVisible();
    ok(await medidas(page, 'dialog[open]'), true);
    await page.locator('dialog[open] [data-uc=cerrar]').click();
    await app.pagar('marta 250');
    await expect(page.locator('#deshacer')).toBeVisible();
    ok(await medidas(page, '#deshacer'), false);
    await app.verificar();
  });
  test('atajos de PC: Alt+L, Alt+G, Alt+X y Alt+3', async ({ app, isMobile }) => {
    test.skip(isMobile, 'solo PC');
    const { page } = app; await app.abrir();
    await page.keyboard.press('Alt+KeyG');
    await expect(page.locator('#nv-bar [data-v=dia]')).toHaveClass(/on/); await expect(page.locator('#gin')).toBeFocused();
    await page.keyboard.press('Alt+KeyL');
    await expect(page.locator('#nv-bar [data-v=hoy]')).toHaveClass(/on/); await expect(page.locator('#in')).toBeFocused();
    await page.keyboard.press('Alt+KeyX');
    await expect(page.locator('#nv-bar [data-v=dia]')).toHaveClass(/on/); await expect(page.locator('#xin')).toBeFocused();
    await page.keyboard.press('Alt+Digit3');
    const dlg = page.locator('dialog[open]'); await expect(dlg).toBeVisible();
    await expect(dlg.locator('[data-uc=tipo][data-v=interes]')).not.toHaveClass(/\bg\b/);
    await dlg.locator('[data-uc=cerrar]').click(); await expect(dlg).toBeHidden();
    await app.verificar();
  });
  test('cambiar de vista con un formulario abierto pregunta antes de descartar', async ({ app }) => {
    const { page } = app;
    app.permitidos.push({ patron: /formulario abierto con datos/, accion: 'dismiss' });
    await app.abrir(); await app.vista('dia');
    await page.evaluate(() => form('nue'));
    await page.locator('#f-nue [data-k=n]').fill('Zzz');
    await app.vista('hoy');                                              // se responde «no»: se queda
    await expect(page.locator('#nv-bar [data-v=dia]')).toHaveClass(/on/);
    expect(app.dialogos).toHaveLength(1);
    app.permitidos[0].accion = 'accept';
    await app.vista('hoy');                                              // se responde «sí»: cambia y cierra el formulario
    await expect(page.locator('#nv-bar [data-v=hoy]')).toHaveClass(/on/);
    await expect(page.locator('#f-nue')).toBeHidden();
    await app.verificar();
  });
});

test.describe('pagos en el registro rápido', () => {
  test('solo interés: pago normal guarda directo, sin diálogos, con el reparto correcto', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('marta 250');
    await expect(page.locator('#ficha')).toContainText('Reparto del pago de 250');
    await expect(page.locator('#ficha')).toContainText(/Interés \(cuota y atrasadas\)\s*200/);
    await expect(page.locator('#ficha')).toContainText(/Capital después\s*950/);
    await page.locator('#in').press('Enter');
    await una(app, 1);
    const e = (await app.pagos())[0];
    expect(e).toMatchObject({ id: 'k1', e: 250, s: 0, k: 'p', c: 0 });
    expect(e.adelanto).toBeUndefined(); expect(e.just).toBeUndefined();
    await expect(page.locator('#in')).toHaveValue('');
    await app.verificar();
  });
  test('faltante: pide justificación y la deja en NOTAS del reporte', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('marta 60');
    await expect(page.locator('#ficha')).toContainText('Faltan 40 del interés de hoy');
    await expect(page.locator('#ficha [data-f=guardar]')).toBeDisabled();
    await page.locator('#in').press('Enter');                            // no guarda: enfoca la justificación
    await expect(page.locator('#ficha [data-f=just]')).toBeFocused();
    expect(await app.pagos()).toHaveLength(0);
    await page.locator('#ficha [data-f=just]').fill('estaba enfermo');
    await page.locator('#ficha [data-f=just]').press('Enter');
    await una(app, 1);
    expect((await app.pagos())[0].just).toBe('estaba enfermo');
    await app.vista('dia');
    const out = await page.evaluate(() => document.querySelector('#out').value);
    expect(out).toContain('faltó 40 de interés'); expect(out).toContain('estaba enfermo');
    await app.verificar();
  });
  test('adelanto: el interruptor aparece solo si cambia el reparto y se guarda', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('marta 350');
    await expect(page.locator('#ficha [data-f=adel]')).toBeVisible();
    await expect(page.locator('#ficha')).toContainText('capital 150 → 0');
    await page.locator('#ficha [data-f=adel]').click();
    await expect(page.locator('#ficha [data-f=adel]')).toBeChecked();
    await expect(page.locator('#ficha')).toContainText('adelanto de cuotas: 150');
    await page.locator('#in').press('Enter');
    await una(app, 1);
    expect((await app.pagos())[0]).toMatchObject({ id: 'k1', e: 350, adelanto: true });
    await app.verificar();
  });
  test('supera la deuda: avisa, pide un segundo toque y el cierre lo recuerda', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('marta 1300');
    await expect(page.locator('#ficha')).toContainText('supera la deuda total en 100');
    await page.locator('#in').press('Enter');
    await expect(page.locator('#ficha [data-f=guardar]')).toHaveText('Guardar de todos modos');
    expect(await app.pagos()).toHaveLength(0);
    await page.locator('#in').press('Enter');
    await una(app, 1);
    expect((await app.pagos())[0].e).toBe(1300);
    await app.vista('dia');
    await expect(page.locator('#cierre-av')).toContainText('superan la deuda');
    await expect(page.locator('#cierre-av')).toContainText('Marta +100');
    await app.verificar();
  });
  test('editar un pago lo abre con el adelanto cargado y sin diálogos', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('marta 350');
    await page.locator('#ficha [data-f=adel]').click();
    await page.locator('#in').press('Enter');
    await una(app, 1);
    await page.locator('#chips i[data-ed^="e:"]').first().click();
    await expect(page.locator('#in')).toHaveValue(/Marta.*350/);
    await expect(page.locator('#ficha [data-f=adel]')).toBeChecked();
    await app.verificar();
  });
  test('cuotas fijas: ficha de saldo y guardado directo', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('rosa 60');
    await expect(page.locator('#ficha')).toContainText('5 desde 26/11');
    await expect(page.locator('#ficha')).toContainText(/Saldo después del pago de 60:\s*40/);
    await page.locator('#in').press('Enter');
    await una(app, 1);
    expect((await app.pagos())[0]).toMatchObject({ id: 'k2', e: 60, k: 'p' });
    await app.verificar();
  });
  test('refinanciado hoy: pregunta por el Recibí y «Sí» guarda un abono normal', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('pedro 30');
    await page.locator('#in').press('Enter');
    await expect(page.locator('#ficha')).toContainText('El Recibí de 50 ya cuenta');
    expect(await app.pagos()).toHaveLength(0);
    await page.locator('#ficha [data-f=refsi]').click();
    await una(app, 1);
    expect((await app.pagos())[0]).toMatchObject({ id: 'k5', e: 30, k: 'p' });
    expect((await app.S()).days[HOY].ref[0].rc.m).toBe(50);
    await app.verificar();
  });
  test('refinanciado hoy: «No» no guarda nada', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('pedro 30');
    await page.locator('#in').press('Enter');
    await page.locator('#ficha [data-f=refno]').click();
    await expect(page.locator('#in')).toHaveValue('');
    expect(await app.pagos()).toHaveLength(0);
    await app.verificar();
  });
});

test.describe('lista del día', () => {
  test('«Registrar» expande la fila, guarda sin cambiar de vista y los rápidos rellenan', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('[data-l=reg][data-id=k1]').click();
    const panel = page.locator('[data-fl-panel=k1]'); await expect(panel).toBeVisible();
    await expect(panel.locator('[data-fl=in]')).toBeFocused();
    await panel.locator('[data-fl=rap]', { hasText: 'Mínimo' }).click();
    await expect(panel.locator('[data-fl=in]')).toHaveValue('200');
    await panel.locator('[data-fl=rap]', { hasText: 'Cancelar' }).click();
    await expect(panel.locator('[data-fl=in]')).toHaveValue('1200');
    await panel.locator('[data-fl=in]').fill('250');
    await panel.locator('[data-fl=in]').press('Enter');
    await una(app, 1);
    expect((await app.pagos())[0]).toMatchObject({ id: 'k1', e: 250, k: 'p' });
    await expect(page.locator('#lfilas')).toContainText('[x] Marta');
    await expect(page.locator('#nv-bar [data-v=hoy]')).toHaveClass(/on/);
    await app.verificar();
  });
  test('«x», «a» y resultados rápidos desde la fila', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('[data-l=reg][data-id=k2]').click();
    await page.locator('[data-fl-panel=k2] [data-fl=in]').fill('x');
    await page.locator('[data-fl-panel=k2] [data-fl=in]').press('Enter');
    await expect.poll(async () => (await app.pagos()).find(x => x.id === 'k2')).toMatchObject({ k: 'x' });
    await expect(page.locator('#lfilas')).toContainText('Rosa (no dio)');
    await page.locator('[data-l=reg][data-id=k3]').click();
    await page.locator('[data-fl-panel=k3] [data-fl=in]').fill('a');
    await page.locator('[data-fl-panel=k3] [data-fl=in]').press('Enter');
    await expect.poll(async () => (await app.pagos()).find(x => x.id === 'k3')).toMatchObject({ k: 'a' });
    await page.locator('[data-l=reg][data-id=k1]').click();
    await page.locator('[data-fl-panel=k1] [data-fl=res][data-v="no está"]').click();
    await expect.poll(async () => (await app.S()).days[HOY].res).toMatchObject({ k1: 'no está' });
    await app.verificar();
  });
});

test.describe('deshacer y cierre', () => {
  test('deshacer un pago con el aviso y sin tocar base, km ni notas', async ({ app }) => {
    const { page } = app; await app.abrir();
    await app.vista('dia'); await page.locator('#base').fill('100'); await app.vista('hoy');
    await app.pagar('marta 250'); await una(app, 1);
    await expect(page.locator('#deshacer')).toContainText('Pago de Marta guardado');
    await page.locator('#deshacer [data-u=deshacer]').click();
    await una(app, 0);
    await expect(page.locator('#deshacer')).toContainText('Deshecho: Pago de Marta guardado');
    expect((await app.S()).days[HOY].base).toBe('100');
    await app.verificar();
  });
  test('Ctrl+Z deshace fuera de los campos de texto (solo PC)', async ({ app, isMobile }) => {
    test.skip(isMobile, 'solo PC');
    const { page } = app; await app.abrir();
    await app.pagar('marta 250'); await una(app, 1);
    await expect(page.locator('#deshacer')).toBeVisible();
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Control+z');
    await una(app, 0);
    await app.verificar();
  });
  test('el deshacer se vacía al cambiar de fecha (solo PC)', async ({ app, isMobile }) => {
    test.skip(isMobile, 'solo PC');
    const { page } = app; await app.abrir();
    await app.pagar('marta 250'); await una(app, 1);
    await expect(page.locator('#deshacer')).toBeVisible();
    await page.locator('#dt').fill('2026-12-03');
    await expect(page.locator('#deshacer')).toBeHidden();
    await page.locator('#dt').fill(HOY);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Control+z');
    await expect(page.locator('#deshacer')).toContainText('Nada que deshacer');
    await una(app, 1);                                                   // el pago sigue
    await app.verificar();
  });
  test('cierre: avisos (sin contar «Faltan datos»), efectivo contado y copiar', async ({ app }) => {
    const { page } = app; await app.abrir(); await app.vista('dia');
    const av = page.locator('#cierre-av');
    await expect(av).toContainText('sin pago ni resultado');
    for (const n of ['Marta', 'Rosa', 'Ana']) await expect(av).toContainText(n);
    await expect(av).not.toContainText('Luis');                          // sin datos de crédito: no cuenta
    await expect(av).not.toContainText('Pedro');                         // refinanciado hoy: ya tiene resultado
    await page.locator('#cierre-contado').fill('999');
    // La caja del día de prueba es -200 (el refinanciado de Pedro recibió 50 y entregó 250): 999 − (−200) = 1199
    await expect(page.locator('#cierre-dif')).toContainText('Diferencia de 1199');
    await expect(page.locator('#cierre-dif')).toContainText('(-200)');
    await page.locator('#copy').click();
    await expect(page.locator('#cierre-copia')).toContainText(/Copiado con \d+ aviso/);
    await app.verificar();
  });
});

test.describe('créditos y «Faltan datos»', () => {
  test('formulario único: cliente nuevo con crédito de solo interés', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#uc-abrir').click();
    const dlg = page.locator('dialog[open]'); await expect(dlg).toBeVisible();
    await dlg.locator('[data-uc=texto]').fill('Beto Nuevo');
    await expect(dlg.locator('[data-uc=tel]')).toBeVisible();
    await dlg.locator('[data-uc=tel]').fill('8888-1111');
    await dlg.locator('[data-uc=dir]').fill('Centro');
    await dlg.locator('[data-uc=ruta]').fill('Ruta 1');
    await dlg.locator('[data-uc=base]').fill('1000');
    await expect(dlg).toContainText(/Interés por cuota\s*100/);
    await dlg.locator('[data-uc=guardar]').click();
    await expect(dlg).toBeHidden();
    const S = await app.S(), nue = S.days[HOY].nue, c = S.clients.find(x => x.name === 'Beto Nuevo');
    expect(nue).toHaveLength(1);
    expect(nue[0]).toMatchObject({ n: 'Beto Nuevo', tipo: 'interes', pct: 10, fr: 'semanal' });
    expect(c).toMatchObject({ phone: '8888-1111', addr: 'Centro', route: 'Ruta 1' });
    expect(nue[0].cr.cli).toBe(c.id);
    await expect(page.locator('#deshacer')).toContainText('Nuevo guardado: Beto Nuevo');
    await app.verificar();
  });
  test('formulario único: refinanciar a Marta muestra deuda y entregado, y guarda', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#uc-abrir').click();
    const dlg = page.locator('dialog[open]');
    await dlg.locator('[data-uc=texto]').fill('Marta');
    await expect(dlg).toContainText('Cliente existente: Marta');
    await dlg.locator('[data-uc=modo]').selectOption('ref');
    await dlg.locator('[data-uc=base]').fill('2000');
    await dlg.locator('[data-uc=recibi]').fill('100');
    await expect(dlg).toContainText(/Deuda anterior\s*1200/);
    await expect(dlg).toContainText(/Entregado al cliente\s*900/);
    await dlg.locator('[data-uc=guardar]').click();
    await expect(dlg).toBeHidden();
    const r = (await app.S()).days[HOY].ref.find(x => x.n === 'Marta');
    expect(r).toMatchObject({ tipo: 'interes', rc: { m: 100 }, en: { m: 900 }, b: { m: 2000 } });
    await expect(page.locator('#deshacer')).toContainText('Refinanciado guardado: Marta');
    await app.verificar();
  });
  test('«Faltan datos» en el registro rápido: un campo por vez, guardar y «Después»', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('#in').fill('ana');
    const av = () => page.locator('#ficha [data-fd=aviso]');
    await expect(av()).toContainText('Falta teléfono');
    await av().locator('[data-fd=in]').fill('8899-1234');
    await av().locator('[data-fd=ok]').click();
    await expect(av()).toContainText('Falta dirección');
    expect((await app.S()).clients.find(c => c.id === 'k3').phone).toBe('8899-1234');
    await av().locator('[data-fd=luego]').click();
    await expect(av()).toHaveCount(0);
    await app.verificar();
  });
  test('«Faltan datos» en la fila de la lista del día', async ({ app }) => {
    const { page } = app; await app.abrir();
    await page.locator('[data-l=reg][data-id=k3]').click();
    const av = () => page.locator('[data-fl-panel=k3] [data-fd=aviso]');
    await expect(av()).toContainText('Falta teléfono');
    await av().locator('[data-fd=in]').fill('8899-1234');
    await av().locator('[data-fd=in]').press('Enter');
    await expect(av()).toContainText('Falta dirección');
    await app.verificar();
  });
});

test.describe('datos', () => {
  test('lo guardado sobrevive a recargar la página', async ({ app }) => {
    const { page } = app; await app.abrir();
    await app.pagar('marta 250'); await una(app, 1);
    await page.reload(); await page.waitForSelector('#nv-bar');
    await una(app, 1);
    expect((await app.pagos())[0]).toMatchObject({ id: 'k1', e: 250 });
    await app.verificar();
  });
  test('exportar e importar no pierde nada', async ({ app }) => {
    const { page } = app; await app.abrir();
    await app.pagar('marta 250'); await una(app, 1);
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.locator('#exp').click()]);
    const json = fs.readFileSync(await descarga.path(), 'utf8');
    expect(JSON.parse(json)).toEqual(await app.S());
    await page.evaluate(() => { S.days[date].e = []; save() });         // se «pierde» el pago
    await una(app, 0);
    await page.setInputFiles('#imp', { name: 'liq.json', mimeType: 'application/json', buffer: Buffer.from(json) });
    await una(app, 1);
    expect((await app.pagos())[0]).toMatchObject({ id: 'k1', e: 250 });
    expect((await app.S()).clients).toHaveLength(5);
    await app.verificar();
  });
});

test.describe('avisos', () => {
  test('sin conexión: sale el aviso y se va al volver la red', async ({ app, context }) => {
    const { page } = app; await app.abrir();
    await expect(page.locator('#avisos')).toBeHidden();
    await context.setOffline(true);
    await expect(page.locator('#avisos')).toContainText('Sin conexión');
    await context.setOffline(false);
    await expect(page.locator('#avisos')).toBeHidden();
    await app.verificar();
  });
  test('almacenamiento lleno: avisa en rojo, no rompe la pantalla y se recupera', async ({ app }) => {
    test.setTimeout(90000);
    const { page } = app; await app.abrir();
    await page.evaluate(() => { let i = 0; for (const n of [100000, 1000, 10, 1]) { for (;;) { try { localStorage.setItem('r' + (i++), 'x'.repeat(n)) } catch (e) { break } } } });
    await app.pagar('rosa 60');                                          // el pago hace crecer "liq" y ya no cabe
    await expect(page.locator('#avisos')).toContainText('No se pudo guardar');
    expect(await page.evaluate(() => window.__liqSaveErr)).toBeTruthy();
    await una(app, 1);                                                   // en pantalla el pago sí quedó, y la pantalla sigue viva
    await page.evaluate(() => Object.keys(localStorage).filter(k => /^r\d+$/.test(k)).forEach(k => localStorage.removeItem(k)));
    await app.pagar('ana 60');                                           // ahora sí cabe: se guarda todo y el aviso se va
    await expect(page.locator('#avisos')).toBeHidden();
    expect(await page.evaluate(() => window.__liqSaveErr)).toBeFalsy();
    expect(await page.evaluate(f => JSON.parse(localStorage.liq).days[f].e.length, HOY)).toBe(2);
    await app.verificar();
  });
  test('almacenamiento: aviso amarillo y rojo según el uso, y el detalle en Día', async ({ app }) => {
    const { page } = app; await app.abrir();
    const lleno = n => page.evaluate(n => { try { localStorage.setItem('relleno', 'x'.repeat(n)); return true } catch (e) { return false } }, n);
    const forzar = () => page.evaluate(() => window.dispatchEvent(new Event('liq-guardado')));
    expect(await lleno(1600000)).toBe(true); await forzar();
    await expect(page.locator('#avisos .av-av')).toContainText('Almacenamiento al');
    if (await lleno(2250000)) { await forzar(); await expect(page.locator('#avisos .av-mal')).toContainText('casi lleno') }
    await page.evaluate(() => localStorage.removeItem('relleno')); await forzar();
    await expect(page.locator('#avisos')).toBeHidden();
    await app.vista('dia');
    await expect(page.locator('#av-uso')).toContainText('Almacenamiento:');
    await app.verificar();
  });
});