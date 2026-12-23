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
  avisar: ['p_restaurante', 'p_mesa', 'p_tipo', 'p_codigo'],
  mis_pedidos: ['ids'], mi_acceso: [], limpiar: [],
};
const JSONB = ['p_items', 'p_marcas', 'ajustes', 'variantes', 'extras', 'textos', 'i18n'];
const seguro = s => { if (!/^[a-z0-9_, *]+$/.test(s)) throw new Error('nombre raro: ' + s); return s; };

async function atender({ email, fn, args, q }) {
  try {
    if (fn) {
      const v = RPC[fn].map(k => JSONB.includes(k) ? JSON.stringify(args[k]) : args[k] === undefined ? null : args[k]);
      const rows = await bd.como(email, `select ${fn}(${v.map((_, i) => '$' + (i + 1)).join(',')}) as r`, v);
      // el pedido se guarda, pero la respuesta no llega al móvil
      if (cortar === fn) { cortar = null; return { error: { message: 'Failed to fetch' } }; }
      return { data: fn === 'mis_pedidos' ? rows.map(x => x.r) : rows[0].r };
    }
    if (q.cambios) {
      const ks = Object.keys(q.cambios), v = ks.map(k => JSONB.includes(k) ? JSON.stringify(q.cambios[k]) : q.cambios[k]);
      await bd.como(email, `update ${seguro(q.tabla)} set ${ks.map((k, i) => `${seguro(k)} = $${i + 1}`).join(', ')} where ` +
        q.donde.map(([c], i) => `${seguro(c)} = $${ks.length + i + 1}`).join(' and '), [...v, ...q.donde.map(d => d[1])]);
      return { data: null };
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

async function panel(context, pestana) {
  const a = await context.newPage();
  await a.goto('/admin.html');
  await a.locator('#le').fill('admin@test.es');
  await a.locator('#lp').fill('clave-de-prueba');
  await a.locator('#lb').click();
  await expect(a.getByText('Restaurante de prueba')).toBeVisible();
  await a.goto(`/admin.html#r/${ID.rest}/${pestana}`);
  return a;
}

test('opciones de plato: se crean en el panel, se eligen en la carta y salen en cocina', async ({ context }) => {
  const a = await panel(context, 'carta');
  await a.locator(`[data-dish="${ID.chuleton}"] button[data-dedit]`).click();
  await a.locator('[data-gadd="una"]').click();
  await a.locator('[data-gn="0"]').fill('Punto');
  await a.locator('[data-on="0.0"]').fill('Poco hecho');
  await a.locator('#dk').click();
  await expect(a.locator('#toast')).toContainText('al menos dos opciones');
  await a.locator('[data-on="0.1"]').fill('Al punto');
  await a.locator('[data-gadd="varias"]').click();
  await a.locator('[data-gn="1"]').fill('Extras');
  await a.locator('[data-on="1.0"]').fill('Salsa de queso');
  await a.locator('[data-op="1.0"]').fill('1,50');
  await a.locator('[data-oa="1.0"]').click();
  await a.locator('[data-oal$=".leche"], [data-oal$=".lacteos"]').first().click();
  await a.locator('#dk').click();
  await expect(a.locator('#toast')).toContainText('Plato guardado');

  const p = await abrir(context, 4);
  await p.getByRole('button', { name: 'Añadir Chuletón', exact: true }).click();
  await expect(p.locator('#opts')).toContainText('Leche');
  await p.locator('#optadd').click();
  await expect(p.locator('#opterr')).toHaveText('Falta elegir: Punto');
  await p.getByText('Al punto').click();
  await p.getByText('Salsa de queso').click();
  await expect(p.locator('#optadd')).toContainText('49,50');
  await p.locator('#optadd').click();
  await p.getByRole('button', { name: 'Añadir Chuletón', exact: true }).click();
  await p.getByText('Poco hecho').click();
  await p.locator('#optadd').click();
  await p.locator('#bag').click();
  await expect(p.locator('.line')).toHaveCount(2); // cada combinación, en su línea
  await expect(p.locator('.line').first()).toContainText('Al punto · Salsa de queso');
  await p.locator('.line').first().getByRole('button', { name: 'Añadir uno' }).click();
  await expect(p.locator('.tot')).toContainText('147,00');
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('¡Pedido enviado!');
  await expect(p.locator('#sheet')).toContainText('147,00');

  await a.close(); // el personal entra con su usuario, no con el del administrador
  const c = await cocinaDe(context);
  await expect(c.locator('.ln', { hasText: 'Al punto · Salsa de queso' })).toContainText('2×');
  await expect(c.locator('.ln', { hasText: 'Poco hecho' })).toContainText('1×');

  // se quita una opción con la carta abierta: la carta lo dice y no se envía
  await p.locator('#okclose').click();
  await p.getByRole('button', { name: 'Añadir Chuletón', exact: true }).click();
  await p.getByText('Al punto').click();
  await p.locator('#optadd').click();
  await bd.db.exec(`update platos set variantes = '[]' where id = '${ID.chuleton}'`);
  await p.locator('#bag').click();
  await p.locator('#osend').click();
  await expect(p.locator('#oerr')).toContainText('opciones de: Chuletón');
});

test('avisos: cada botón se activa en el panel, llega a cocina y se atiende', async ({ context }) => {
  const p = await abrir(context, 4);
  await expect(p.locator('#call')).toBeHidden(); // apagados mientras no se activen
  const a = await panel(context, 'funciones');
  await a.locator('label.sw', { hasText: 'Pedir la cuenta' }).click();
  await a.locator('#sbk').click();
  await expect(a.locator('#toast')).toContainText('Guardado');
  await a.close();

  await p.reload();
  await p.locator('#go').click();
  await p.locator('#call').click();
  await expect(p.locator('[data-call]')).toHaveText(['Pedir la cuenta']); // solo el que se ha activado
  await p.locator('[data-call="cuenta"]').click();
  await expect(p.locator('#sheet')).toContainText('Cuenta pedida');

  const c = await cocinaDe(context);
  const fila = c.locator('.callrow', { hasText: 'Mesa 4' });
  await expect(fila).toContainText('Pide la cuenta');
  await fila.locator('[data-attend]').click();
  await expect(c.locator('.callrow')).toHaveCount(0);
  await expect.poll(async () => (await bd.db.query('select atendido from avisos')).rows).toEqual([{ atendido: true }]);
  await c.waitForTimeout(1500);
  await expect(c.locator('.callrow')).toHaveCount(0);
});

test('idiomas: se traduce en el panel, el cliente pide en inglés y a cocina le llega en español', async ({ context, browser }) => {
  await bd.db.query('update platos set variantes=$1 where id=$2', [JSON.stringify([{ id: 'g', nombre: 'Punto', tipo: 'una',
    opciones: [{ id: 'poco', nombre: 'Poco hecho', precio: 0 }, { id: 'medio', nombre: 'Al punto', precio: 0 }] }]), ID.chuleton]);
  const a = await panel(context, 'idiomas');
  await a.locator('label.sw', { hasText: 'Inglés' }).click();
  await a.locator('#txp').click();
  await a.locator('#txj').fill('Aquí tienes:\n```json\n' + JSON.stringify({ en: { Bravas: 'Spicy potatoes', Chuletón: 'Rib steak', Punto: 'Cooking', 'Al punto': 'Medium', 'No está en la carta': 'x' } }) + '\n```');
  await a.locator('#txk').click();
  await expect(a.locator('#toast')).toContainText('4 traducciones');
  await a.locator('.tx', { hasText: 'Brownie' }).locator('textarea').fill('Chocolate brownie');
  await a.locator('#sbk').click();
  await expect(a.locator('#toast')).toContainText('Guardado');
  await a.close();

  // un móvil en inglés abre la carta en inglés; lo que no está traducido sale en español
  const p = await context.newPage();
  await p.addInitScript(() => Object.defineProperty(navigator, 'languages', { get: () => ['en-GB'] }));
  await p.goto('/?r=prueba#mesa-4');
  await p.locator('#go').click();
  await expect(p.locator('#mesaChip')).toHaveText('Table 4');
  await expect(p.locator('#menu')).toContainText('Percebes');
  // en la primera sección, la barra no esconde el botón de idioma
  await p.locator('#menu').evaluate(e => e.scrollIntoView());
  await expect(p.locator('#tabs .on')).toHaveCount(1);
  await p.waitForTimeout(600);
  await expect(p.locator('#langbtn')).toBeInViewport({ ratio: 1 });
  await p.getByRole('button', { name: 'Add Spicy potatoes', exact: true }).click();
  await p.getByRole('button', { name: 'Add Rib steak', exact: true }).click();
  await p.locator('#optadd').click();
  await expect(p.locator('#opterr')).toHaveText('Please choose: Cooking');
  await p.getByText('Medium').click();
  await p.locator('#optadd').click();
  // cambia de idioma con el pedido a medias: no se pierde nada
  await p.locator('#langbtn').click();
  await p.locator('.langlist [data-lang="es"]').click();
  await p.locator('#bag').click();
  await expect(p.locator('#sheet')).toContainText('Tu pedido');
  await expect(p.locator('.line')).toHaveCount(2);
  await p.locator('#scrim').click({ position: { x: 5, y: 5 } });
  await p.locator('#langbtn').click();
  await p.locator('.langlist [data-lang="en"]').click();
  await bd.db.exec(`update platos set agotado = true where id = '${ID.bravas}'`);
  await p.locator('#bag').click();
  await p.locator('#osend').click();
  await expect(p.locator('#oerr')).toHaveText('Sold out: Spicy potatoes. Remove it from your order and send it again.');
  await p.locator(`[data-q="${ID.bravas}"][data-n="-1"]`).click();
  await p.locator('#osend').click();
  await expect(p.locator('#sheet')).toContainText('Order sent!');
  await expect(p.locator('#myOrders')).toContainText('Rib steak (Medium)');
  expect((await pedidos())[0].items.map(i => [i.name, i.op])).toEqual([['Chuletón', ['Al punto']]]);

  // si cambia el texto en español, la traducción antigua deja de usarse
  await bd.db.exec(`update platos set nombre = 'Chuletón de buey' where id = '${ID.chuleton}'`);
  await p.reload();
  await expect(p.locator('#menu')).toContainText('Chuletón de buey');
  await expect(p.locator('#menu')).not.toContainText('Rib steak');
  const c = await cocinaDe(context); // la cocina, siempre en español
  await expect(c.locator('.ln')).toContainText('Al punto');
});

test('todos los textos fijos de la carta están en todos los idiomas', async ({ page }) => {
  const fs = require('fs');
  const usados = ['app.js', 'boot.js', 'ops.js'].flatMap(f => [...fs.readFileSync(f, 'utf8').matchAll(/\bT\('([^']+)'/g)].map(m => m[1]));
  usados.push(...[...fs.readFileSync('index.html', 'utf8').matchAll(/data-ta?="([^"]+)"/g)].map(m => m[1]));
  // los avisos del servidor que puede ver un cliente
  const sql = f => fs.readFileSync('supabase/migrations/' + f, 'utf8');
  const servidor = [...(sql('20261222000200_pedidos_en_servidor.sql') + sql('20261223000100_opciones_y_avisos.sql')).matchAll(/raise exception '([^']+)'/g)]
    .map(m => m[1].replace('%', '{x}')).filter(m => m !== 'Revisa el número de mesa.');
  await page.goto('/');
  const faltan = await page.evaluate(ts => ts.filter(t => !Idioma.D[t] || Idioma.D[t].length !== 4 || Idioma.D[t].some(x => !x)), [...usados, ...servidor, ...await page.evaluate(() => [...ALG, ...DIETAS].map(x => x[1]))]);
  expect(faltan).toEqual([]);
  expect(usados.length).toBeGreaterThan(50);
});
