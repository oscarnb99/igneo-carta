// El mismo servicio de mesa, pero con el backend: la carta habla con las funciones de
// supabase/migrations en un Postgres local, con los permisos de cada uno.
const path = require('path');
const { test, expect } = require('@playwright/test');
const { crearBD, ID } = require('./bd-local');

let bd, cortar;
const RPC = {
  crear_pedido: ['p_id', 'p_restaurante', 'p_mesa', 'p_items', 'p_notas', 'p_codigo'],
  codigos_mesas: ['p_restaurante'], cambiar_codigo: ['p_restaurante', 'p_mesa'],
  marcar_servido: ['p_marcas', 'p_servido'], cerrar_pedidos: ['p_ids'],
  mis_pedidos: ['ids'], mi_acceso: [], limpiar: [],
};
const JSONB = ['p_items', 'p_marcas'];
const seguro = s => { if (!/^[a-z_, *]+$/.test(s)) throw new Error('nombre raro: ' + s); return s; };

async function atender({ email, fn, args, q }) {
  try {
    if (fn) {
      const v = RPC[fn].map(k => JSONB.includes(k) ? JSON.stringify(args[k]) : args[k] === undefined ? null : args[k]);
      const rows = await bd.como(email, `select ${fn}(${v.map((_, i) => '$' + (i + 1)).join(',')}) as r`, v);
      // el pedido se guarda, pero la respuesta no llega al móvil
      if (cortar === fn) { cortar = null; return { error: { message: 'Failed to fetch' } }; }
      return { data: fn === 'mis_pedidos' ? rows.map(x => x.r) : rows[0].r };
    }
    let sql = `select ${seguro(q.columnas)} from ${seguro(q.tabla)}`;
    if (q.donde.length) sql += ' where ' + q.donde.map(([c], i) => `${seguro(c)} = $${i + 1}`).join(' and ');
    if (q.orden) sql += ` order by ${seguro(q.orden[0])} ${q.orden[1] ? 'asc' : 'desc'}`;
    if (q.limite) sql += ` limit ${+q.limite}`;
    const rows = await bd.como(email, sql, q.donde.map(d => d[1]));
    return { data: q.uno ? rows[0] || null : rows };
  } catch (e) { return { error: { message: e.message, code: e.code } }; }
}

test.beforeEach(async ({ context }) => {
  bd = await crearBD();
  cortar = null;
  await context.exposeFunction('__bd', atender);
  await context.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'window.SUPA={url:"https://local.test",key:"x"}' }));
  await context.route('**/npm/@supabase/**', r => r.fulfill({ contentType: 'text/javascript', path: path.join(__dirname, 'supabase-falso.js') }));
});

async function abrir(context, mesa) {
  const p = await context.newPage();
  await p.goto(`/?r=prueba#mesa-${mesa}`);
  await p.locator('#go').click();
  return p;
}
async function llenar(p, platos) {
  for (const x of platos) await p.getByRole('button', { name: `Añadir ${x}`, exact: true }).click();
  await p.locator('#bag').click();
}
async function cocinaDe(context) {
  const c = await context.newPage();
  await c.goto('/?r=prueba#cocina');
  await c.locator('#lge').fill('cocina@test.es');
  await c.locator('#lgp').fill('clave-de-prueba');
  await c.locator('#lgb').click();
  await expect(c.locator('#kds')).toBeVisible();
  return c;
}
const pedidos = async () => (await bd.db.query('select data from pedidos order by creado')).rows.map(r => r.data);

test('servicio completo con dos pantallas de cocina', async ({ context }) => {
  const a = await abrir(context, 4), b = await abrir(context, 4);
  await llenar(a, ['Bravas', 'Chuletón']);
  await a.locator('#osend').click();
  await expect(a.locator('#sheet')).toContainText('54,50');
  await llenar(b, ['Bravas']);
  await b.locator('#osend').click();
  await expect(b.locator('#sheet')).toContainText('¡Pedido enviado!');

  const c1 = await cocinaDe(context), c2 = await cocinaDe(context);
  const linea = (c, t) => c.locator('.ln', { hasText: t });
  await expect(linea(c1, 'Bravas')).toContainText('2×');
  await expect(linea(c2, 'Chuletón')).toBeVisible();
  // las dos pantallas marcan a la vez: no se pierde ninguna marca
  await Promise.all([linea(c1, 'Bravas').click(), linea(c2, 'Chuletón').click()]);
  for (const c of [c1, c2]) await expect(c.locator('.tb')).toHaveCount(0, { timeout: 15000 });
  await expect.poll(async () => (await pedidos()).map(o => o.estado)).toEqual(['entregado', 'entregado']);
});

test('si cambia el precio con la carta abierta, vale el del servidor', async ({ context }) => {
  const p = await abrir(context, 4);
  await bd.db.exec(`update platos set precio = 7 where id = '${ID.bravas}'`);
  await llenar(p, ['Bravas']);
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('7,00');
  await expect(p.locator('#sheet')).toContainText('ha cambiado');
});

test('si un plato se agota con la carta abierta, lo dice y no pierde el pedido', async ({ context }) => {
  const p = await abrir(context, 4);
  await bd.db.exec(`update platos set agotado = true where id = '${ID.bravas}'`);
  await llenar(p, ['Bravas', 'Brownie']);
  await p.locator('#onotas').fill('Alergia a los frutos secos');
  await p.locator('#osend').click();
  await expect(p.locator('#oerr')).toContainText('Ya no queda: Bravas');
  await p.locator(`[data-q="${ID.bravas}"][data-n="-1"]`).click();
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('¡Pedido enviado!');
  expect((await pedidos()).map(o => o.total)).toEqual([7.25]);
  expect((await pedidos())[0].notas).toBe('Alergia a los frutos secos');
});

test('si se corta la conexión y se reenvía, llega un solo pedido', async ({ context }) => {
  const p = await abrir(context, 4);
  cortar = 'crear_pedido';
  await llenar(p, ['Bravas']);
  await p.locator('#osend').click();
  await expect(p.locator('#oerr')).toContainText('Comprueba la conexión');
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('¡Pedido enviado!');
  expect(await pedidos()).toHaveLength(1);
});

test('si se escribe una mesa que no existe, avisa y no envía nada', async ({ context }) => {
  const p = await context.newPage();
  await p.goto('/?r=prueba#mesa-120'); // un QR de una mesa que no existe no fija la mesa
  await p.locator('#go').click();
  await expect(p.locator('#mesaChip')).toBeHidden();
  await llenar(p, ['Bravas']);
  await p.locator('#omesa').fill('120');
  await p.locator('#osend').click();
  await expect(p.getByText('las mesas van de la 1 a la 12')).toBeVisible();
  expect(await pedidos()).toHaveLength(0);
  // el restaurante quita mesas con la carta ya abierta: lo explica el servidor
  await bd.db.exec(`update restaurantes set ajustes = '{"mesas":8}'`);
  await p.locator('#omesa').fill('10');
  await p.locator('#osend').click();
  await expect(p.locator('#oerr')).toContainText('van de la 1 a la 8');
  await p.locator('#omesa').fill('8');
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('¡Pedido enviado!');
  expect((await pedidos()).map(o => o.mesa)).toEqual([8]);
});

test('la mesa no se arrastra a la carta de otro restaurante', async ({ context }) => {
  const p = await abrir(context, 4);
  await expect(p.locator('#mesaChip')).toHaveText('Mesa 4');
  await p.goto('/?r=otro');
  await expect(p).toHaveTitle(/Otro/);
  await expect(p.locator('#mesaChip')).toBeHidden();
  await p.goto('/?r=prueba'); // al volver, sigue siendo la suya
  await expect(p.locator('#mesaChip')).toHaveText('Mesa 4');
});

test('con código en los QR: se imprime, se escanea, se pide y se cambia', async ({ context }) => {
  await bd.db.exec(`update restaurantes set ajustes = '{"mesas":6,"funciones":{"codigo_qr":true}}'`);
  const c = await context.newPage();
  await c.goto('/?r=prueba#mesas');
  await c.locator('#lge').fill('cocina@test.es');
  await c.locator('#lgp').fill('clave-de-prueba');
  await c.locator('#lgb').click();
  await expect(c.locator('#qgrid figure')).toHaveCount(6);
  const enlace = async n => new URL(await c.locator('#qgrid figure').nth(n - 1).getAttribute('data-url')).hash;
  const viejo = await enlace(4);
  expect(viejo).toMatch(/^#mesa-4-[0-9a-f]{10}$/);

  // sin escanear, o con un enlace de mesa sin código, no se puede enviar
  const fuera = await abrir(context, 4);
  await llenar(fuera, ['Bravas']);
  await expect(fuera.locator('#sheet')).toContainText('Escanea el QR de tu mesa');
  await expect(fuera.locator('#osend')).toHaveCount(0);

  const p = await context.newPage();
  await p.goto('/?r=prueba' + viejo);
  await p.locator('#go').click();
  await expect(p.locator('#mesaChip')).toHaveText('Mesa 4');
  await llenar(p, ['Bravas']);
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('¡Pedido enviado!');
  await p.locator('#okclose').click();

  // el personal cambia el código: el QR viejo deja de servir y el nuevo funciona
  c.on('dialog', d => d.accept());
  await c.locator('[data-newcode="4"]').click();
  await expect.poll(() => enlace(4)).not.toBe(viejo);
  await llenar(p, ['Brownie']);
  await p.locator('#osend').click();
  await expect(p.locator('#oerr')).toContainText('Este QR ya no sirve');
  await p.goto('/?r=prueba&otra=1' + await enlace(4));
  await p.locator('#go').click();
  await llenar(p, ['Brownie']);
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('¡Pedido enviado!');
  expect((await pedidos()).map(o => o.items[0].name)).toEqual(['Bravas', 'Brownie']);
  await c.emulateMedia({ media: 'print' }); // el botón no sale en el papel
  await expect(c.locator('.newcode').first()).toBeHidden();
});
