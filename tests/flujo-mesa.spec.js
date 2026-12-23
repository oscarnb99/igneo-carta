// El servicio de una mesa de principio a fin, en modo demostración:
// dos móviles piden desde el QR de la mesa 4, la cocina lo ve sumado,
// sirve plato a plato, llega «Más pedido» y la mesa desaparece al servirlo todo.
const { test, expect } = require('@playwright/test');

// abre la carta desde el QR de una mesa y pasa la bienvenida
async function abrirMesa(context, mesa) {
  const p = await context.newPage();
  await p.goto(`/#mesa-${mesa}`);
  await p.locator('#go').click();
  await expect(p.locator('#mesaChip')).toHaveText(`Mesa ${mesa}`);
  return p;
}
async function pedir(p, platos) {
  for (const nombre of platos) {
    await p.getByRole('button', { name: `Añadir ${nombre}`, exact: true }).click();
  }
  await p.locator('#bag').click();
  await expect(p.locator('#osend')).toContainText('Mesa 4');
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('¡Pedido enviado!');
  await p.locator('#okclose').click();
}
const linea = (cocina, texto) => cocina.locator('.ln', { hasText: texto });

test('una mesa con varios móviles, de pedir a servido', async ({ context }) => {
  const movilA = await abrirMesa(context, 4);
  const movilB = await abrirMesa(context, 4);

  await pedir(movilA, ['Patatas Bravas', 'Chuletón Brasa & Humo']);
  await pedir(movilB, ['Patatas Bravas', 'Croquetas de Jamón']);

  const cocina = await context.newPage();
  await cocina.goto('/#cocina');
  const mesa = cocina.locator('.tb', { hasText: 'Mesa 4' });
  await expect(mesa).toHaveCount(1);
  await expect(mesa).toContainText('2 pedidos');
  await expect(mesa.locator('.rd').first()).toContainText('2 móviles');
  // las bravas de los dos móviles salen sumadas en una sola línea
  await expect(linea(cocina, 'Patatas Bravas')).toContainText('2×');

  // se sirven las bravas: el cliente lo ve en su pedido
  await linea(cocina, 'Patatas Bravas').click();
  await expect(linea(cocina, 'Patatas Bravas')).toHaveClass(/sv/);
  await movilA.locator('#bag').click();
  await expect(movilA.locator('#myOrders')).toContainText('Sirviéndose');
  await movilA.locator('#scrim').click();

  // piden algo más después: sale aparte como «Más pedido»
  await pedir(movilA, ['Brownie & Caramelo']);
  const mas = mesa.locator('.rd.more');
  await expect(mas).toContainText('Más pedido');
  await expect(mas).toContainText('Brownie & Caramelo');
  await expect(mas.locator('h3 i')).toBeVisible(); // marca «Nuevo»

  // «Deshacer» devuelve lo último marcado
  await mesa.locator('.allsv').click();
  await expect(mesa).toContainText('Mesa servida');
  await mesa.locator('[data-undo]').click();
  await expect(mesa.locator('.allsv')).toBeVisible();
  await expect(linea(cocina, 'Patatas Bravas')).toHaveClass(/sv/);

  // todo servido: la mesa se desvanece sola y los pedidos quedan entregados
  await mesa.locator('.allsv').click();
  await expect(cocina.locator('.tb')).toHaveCount(0, { timeout: 8000 });
  await expect(cocina.locator('#kds')).toContainText('No hay mesas esperando');
  const estados = await cocina.evaluate(() =>
    Object.values(JSON.parse(localStorage.getItem('carta:brasa-y-sal:pedidos') || '{}')).map(o => o.estado));
  expect(estados).toHaveLength(3);
  expect(new Set(estados)).toEqual(new Set(['entregado']));
});

test('dos mesas no se mezclan en cocina', async ({ context }) => {
  const m4 = await abrirMesa(context, 4);
  await pedir(m4, ['Patatas Bravas']);
  const m7 = await context.newPage();
  await m7.goto('/#mesa-7');
  await m7.locator('#go').click();
  await m7.getByRole('button', { name: 'Añadir Negroni', exact: true }).click();
  await m7.locator('#bag').click();
  await m7.locator('#osend').click();
  await expect(m7.locator('#sheet')).toContainText('Mesa 7');

  const cocina = await context.newPage();
  await cocina.goto('/#cocina');
  await expect(cocina.locator('.tb')).toHaveCount(2);
  await expect(cocina.locator('.tb', { hasText: 'Mesa 7' })).toContainText('Negroni');
  await expect(cocina.locator('.tb', { hasText: 'Mesa 7' })).not.toContainText('Patatas Bravas');
});

test('ya no hay reservas y el enlace antiguo lleva a Mesas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-book]')).toHaveCount(0);
  await expect(page.getByText('Reservar', { exact: false })).toHaveCount(0);
  await page.goto('/#reservas');
  await expect(page).toHaveURL(/#mesas$/);
  await expect(page.locator('.st-nav a.on')).toHaveText('Mesas');
  await expect(page.locator('#nmesas')).toHaveValue('12');
  await page.locator('#nmesas').fill('40'); // no se imprimen QR de mesas que no existen
  await expect(page.locator('#qgrid figure')).toHaveCount(12);
});

test('avisos en la demostración: llamar al camarero y pedir la cuenta', async ({ context }) => {
  const p = await abrirMesa(context, 4);
  await p.locator('#call').click();
  await p.locator('[data-call="camarero"]').click();
  await expect(p.locator('#sheet')).toContainText('Camarero avisado');
  await p.locator('[data-call="cuenta"]').click();
  const cocina = await context.newPage();
  await cocina.goto('/#cocina');
  await expect(cocina.locator('.callrow')).toHaveCount(2);
  await cocina.locator('.callrow.camarero [data-attend]').click();
  await expect(cocina.locator('.callrow')).toHaveCount(1);
});
