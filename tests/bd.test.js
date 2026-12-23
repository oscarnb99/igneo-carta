// Reglas del servidor: precios, límites y permisos. npm run test:bd
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { crearBD, ID } = require('./bd-local');

const COCINA = 'cocina@test.es', AJENO = 'otro@test.es';
let bd, n;
const nuevoId = () => 'pedido' + String(++n).padStart(20, '0');
const pedir = async (items, { id = nuevoId(), mesa = 4, rest = ID.rest, notas = '', codigo } = {}) =>
  (await bd.como(null, `select crear_pedido($1,$2,$3,$4,$5${codigo === undefined ? '' : ',$6'}) as o`,
    [id, rest, mesa, JSON.stringify(items), notas, ...(codigo === undefined ? [] : [codigo])]))[0].o;
const leer = async id => (await bd.db.query('select data from pedidos where id=$1', [id])).rows[0].data;
const marcar = (email, marcas, si = true) => bd.como(email, 'select marcar_servido($1,$2)', [JSON.stringify(marcas), si]);
const cerrar = (email, ids) => bd.como(email, 'select cerrar_pedidos($1)', [ids]);
const contar = async () => (await bd.db.query('select count(*)::int n from pedidos')).rows[0].n;

beforeEach(async () => { bd = await crearBD(); n = 0; });

test('el servidor pone nombre, precio y total, diga lo que diga el móvil', async () => {
  const o = await pedir([{ id: ID.bravas, qty: 2, price: 0, name: 'Gratis' }, { id: ID.chuleton, qty: 1, price: 0 }], { notas: '  al punto ' });
  assert.deepEqual(o.items.map(i => [i.name, i.qty, i.price]), [['Bravas', 2, 6.5], ['Chuletón', 1, 48]]);
  assert.equal(o.total, 61);
  assert.equal(o.estado, 'nuevo');
  assert.equal(o.notas, 'al punto');
  assert.match(o.codigo, /^[A-Z0-9]{3}$/);
  assert.ok(Math.abs(o.creado - Date.now()) < 60000);
  assert.equal((await leer(o.id)).total, 61);
});

test('un plato repetido se suma en una línea', async () => {
  const o = await pedir([{ id: ID.bravas, qty: 1 }, { id: ID.bravas, qty: 2 }]);
  assert.equal(o.items.length, 1);
  assert.equal(o.items[0].qty, 3);
});

test('reenviar el mismo pedido no lo duplica, y no sirve para leer el de otra mesa', async () => {
  const id = nuevoId();
  const a = await pedir([{ id: ID.bravas, qty: 1 }], { id });
  assert.deepEqual(await pedir([{ id: ID.bravas, qty: 1 }], { id }), a);
  assert.equal(await contar(), 1);
  await assert.rejects(pedir([{ id: ID.bravas, qty: 1 }], { id, mesa: 5 }), /no es válido/);
});

test('no se puede pedir lo agotado, lo oculto ni lo de otro restaurante', async () => {
  await assert.rejects(pedir([{ id: ID.bravas, qty: 1 }, { id: ID.agotado, qty: 1 }]), /Ya no queda: Percebes/);
  for (const id of [ID.oculto, ID.enOculta, ID.deOtro]) await assert.rejects(pedir([{ id, qty: 1 }]), /Ya no queda/);
  assert.equal(await contar(), 0);
});

test('rechaza pedidos mal formados', async () => {
  for (const items of [[], {}, [1], [{ id: 'x', qty: 1 }], [{ id: ID.bravas, qty: 0 }], [{ id: ID.bravas, qty: -3 }],
    [{ id: ID.bravas, qty: 1.5 }], [{ id: ID.bravas, qty: 99 }], [{ id: ID.bravas }], Array(41).fill({ id: ID.bravas, qty: 1 })])
    await assert.rejects(pedir(items), undefined, JSON.stringify(items).slice(0, 60));
  for (const mesa of [0, -1, 301, null]) await assert.rejects(pedir([{ id: ID.bravas, qty: 1 }], { mesa }), /mesa/);
  await assert.rejects(pedir([{ id: ID.bravas, qty: 1 }], { id: "a'b" }), /no es válido/);
  assert.equal(await contar(), 0);
});

test('solo se puede pedir desde las mesas que tiene el restaurante', async () => {
  const una = [{ id: ID.bravas, qty: 1 }];
  // [ajustes, última mesa que vale]: sin configurar o vacío son 12, como en la carta
  for (const [ajustes, ultima] of [[{}, 12], [{ mesas: 0 }, 12], [{ mesas: 20 }, 20], [{ mesas: '8' }, 8],
    [{ reservas: { mesas: 15 } }, 15], [{ mesas: 5, reservas: { mesas: 15 } }, 5], [{ mesas: 999 }, 300]]) {
    await bd.db.query('update restaurantes set ajustes=$1', [JSON.stringify(ajustes)]);
    assert.equal((await pedir(una, { mesa: ultima })).mesa, ultima);
    await assert.rejects(pedir(una, { mesa: ultima + 1 }), new RegExp(`de la 1 a la ${ultima}\\.`));
  }
});

const codigos = async (email, rest = ID.rest) => (await bd.como(email, 'select codigos_mesas($1) c', [rest]))[0].c;
test('con el código activado solo se pide con el QR de esa mesa', async () => {
  const una = [{ id: ID.bravas, qty: 1 }];
  const c = await codigos(COCINA);
  assert.equal(Object.keys(c).length, 12);
  assert.equal(new Set(Object.values(c)).size, 12);
  assert.match(c[4], /^[0-9a-f]{10}$/);
  assert.deepEqual(await codigos(COCINA), c); // volver a abrir la página no cambia los QR impresos
  await pedir(una); // sin activar, los QR antiguos siguen valiendo
  await bd.db.exec(`update restaurantes set ajustes='{"mesas":14,"funciones":{"codigo_qr":true}}'`);
  for (const codigo of [undefined, null, '', 'inventado0', c[5]]) await assert.rejects(pedir(una, { codigo }), /Escanea otra vez/);
  assert.equal((await pedir(una, { codigo: c[4] })).codigo.length, 3);
  // código nuevo: el QR anterior deja de servir, y solo el de esa mesa
  const nuevo = (await bd.como(COCINA, 'select cambiar_codigo($1,4) c', [ID.rest]))[0].c;
  await assert.rejects(pedir(una, { codigo: c[4] }), /Escanea otra vez/);
  await pedir(una, { codigo: nuevo });
  await pedir(una, { mesa: 5, codigo: c[5] });
  // con más mesas se crean las que faltan y las demás no cambian
  const mas = await codigos(COCINA);
  assert.equal(Object.keys(mas).length, 14);
  assert.deepEqual(mas, { ...mas, ...c, 4: nuevo });
});

test('los códigos solo los ve y los cambia el personal del restaurante', async () => {
  await codigos(COCINA);
  await assert.rejects(codigos(null), /permission denied/);
  await assert.rejects(codigos(AJENO), /Sin permiso/);
  await assert.rejects(bd.como(null, 'select cambiar_codigo($1,4)', [ID.rest]), /permission denied/);
  await assert.rejects(bd.como(AJENO, 'select cambiar_codigo($1,4)', [ID.rest]), /Sin permiso/);
  await assert.rejects(bd.como(COCINA, 'select cambiar_codigo($1,99)', [ID.rest]), /no existe/);
  for (const email of [null, COCINA, AJENO]) await assert.rejects(bd.como(email, 'select * from mesas_codigos'), /permission denied/);
  assert.equal(Object.keys(await codigos('admin@test.es')).length, 12);
});

test('no se puede pedir si está suspendido o con los pedidos desactivados', async () => {
  await bd.db.exec(`update restaurantes set ajustes='{"funciones":{"pedidos":false}}'`);
  await assert.rejects(pedir([{ id: ID.bravas, qty: 1 }]), /no se puede pedir/);
  await bd.db.exec(`update restaurantes set ajustes='{}', estado='suspendido'`);
  await assert.rejects(pedir([{ id: ID.bravas, qty: 1 }]), /no se puede pedir/);
});

test('límite de 20 pedidos por mesa cada 10 minutos, sin afectar a las demás', async () => {
  for (let i = 0; i < 20; i++) await pedir([{ id: ID.bravas, qty: 1 }]);
  await assert.rejects(pedir([{ id: ID.bravas, qty: 1 }]), /demasiados pedidos/);
  await pedir([{ id: ID.bravas, qty: 1 }], { mesa: 5 });
  await bd.db.exec('update pedidos set creado = creado - 600001');
  await pedir([{ id: ID.bravas, qty: 1 }]);
});

test('dos pantallas marcan líneas del mismo pedido y no se pisan', async () => {
  const o = await pedir([{ id: ID.bravas, qty: 1 }, { id: ID.chuleton, qty: 1 }]);
  await marcar(COCINA, { [o.id]: [0] });
  const primera = (await leer(o.id)).sv_0;
  await marcar(COCINA, { [o.id]: [1] });
  await marcar(COCINA, { [o.id]: [0, 99, -1] }); // repetir no cambia la hora; las líneas que no existen se ignoran
  const d = await leer(o.id);
  assert.ok(d.sv_0 > 0 && d.sv_1 > 0);
  assert.equal(d.sv_0, primera);
  assert.equal(d.sv_99, undefined);
  await marcar(COCINA, { [o.id]: [1] }, false);
  assert.equal((await leer(o.id)).sv_1, 0);
});

test('solo se cierra un pedido con todo servido', async () => {
  const o = await pedir([{ id: ID.bravas, qty: 1 }, { id: ID.chuleton, qty: 1 }]);
  await marcar(COCINA, { [o.id]: [0] });
  await cerrar(COCINA, [o.id]);
  assert.equal((await leer(o.id)).estado, 'nuevo');
  await marcar(COCINA, { [o.id]: [1] });
  await cerrar(COCINA, [o.id]);
  assert.equal((await leer(o.id)).estado, 'entregado');
});

test('ni un visitante ni el personal de otro restaurante tocan los pedidos', async () => {
  const o = await pedir([{ id: ID.bravas, qty: 1 }]);
  await marcar(AJENO, { [o.id]: [0] });
  await cerrar(AJENO, [o.id]);
  assert.deepEqual(await bd.como(AJENO, 'select * from pedidos'), []);
  const d = await leer(o.id);
  assert.equal(d.sv_0, undefined);
  assert.equal(d.estado, 'nuevo');
  await assert.rejects(marcar(null, { [o.id]: [0] }), /permission denied/);
  await assert.rejects(cerrar(null, [o.id]), /permission denied/);
  for (const sql of ['select * from pedidos', 'truncate pedidos', 'delete from pedidos', "update platos set precio = 0", 'select * from personal', 'select * from admins'])
    await assert.rejects(bd.como(null, sql), /permission denied/, sql);
  await assert.rejects(bd.como(AJENO, 'truncate pedidos'), /permission denied/);
});

const DIRECTO = [`insert into pedidos (id, restaurante_id, data) values ('hecho-a-mano', $1, '{"estado":"nuevo","mesa":4,"total":0,"items":[{"name":"Chuletón","qty":1,"price":0}]}')`, [ID.rest]];
test('la vía antigua sigue abierta tras el paso 2 y queda cerrada tras el 3', async () => {
  bd = await crearBD({ hasta: 2 });
  await bd.como(null, ...DIRECTO); // la carta publicada aún puede pedir…
  await pedir([{ id: ID.bravas, qty: 1 }]); // …y la nueva también
  await bd.aplicar(3);
  await bd.db.exec("delete from pedidos where id='hecho-a-mano'");
  await assert.rejects(bd.como(null, ...DIRECTO), /permission denied/);
  await assert.rejects(bd.como(AJENO, ...DIRECTO), /row-level security/);
  await pedir([{ id: ID.bravas, qty: 1 }]);
  await bd.aplicar(4);
  await assert.rejects(pedir([{ id: ID.bravas, qty: 1 }], { mesa: 13 }), /de la 1 a la 12/);
  await bd.aplicar(2); await bd.aplicar(3); await bd.aplicar(4); await bd.aplicar(5); await bd.aplicar(6); await bd.aplicar(6); // se pueden repetir sin romper nada
  await pedir([{ id: ID.bravas, qty: 1 }]);
});

const GRUPOS = [
  { id: 'g1', nombre: 'Punto', tipo: 'una', opciones: [{ id: 'poco', nombre: 'Poco hecho', precio: 0 }, { id: 'punto', nombre: 'Al punto', precio: 0 }] },
  { id: 'g2', nombre: 'Extras', tipo: 'varias', opciones: [{ id: 'salsa', nombre: 'Salsa', precio: 1.5 }, { id: 'sinsal', nombre: 'Sin sal' }] }];
const conOpciones = () => bd.db.query('update platos set variantes=$1 where id=$2', [JSON.stringify(GRUPOS), ID.chuleton]);

test('las opciones llevan el precio de la carta y cada combinación es una línea', async () => {
  await conOpciones();
  const c = (op, qty = 1) => ({ id: ID.chuleton, qty, op });
  const o = await pedir([c(['salsa', 'punto']), c(['punto', 'salsa', 'salsa'], 2), c(['poco']), { id: ID.bravas, qty: 1 }]);
  assert.deepEqual(o.items.map(i => [i.name, i.qty, i.price, i.op]), [
    ['Chuletón', 3, 49.5, ['Al punto', 'Salsa']], ['Chuletón', 1, 48, ['Poco hecho']], ['Bravas', 1, 6.5, undefined]]);
  assert.equal(o.total, 203);
});

test('rechaza opciones que faltan, sobran o no existen', async () => {
  await conOpciones();
  for (const op of [undefined, [], ['salsa'], ['punto', 'poco'], ['punto', 'inventada']])
    await assert.rejects(pedir([{ id: ID.chuleton, qty: 1, op }]), /opciones de: Chuletón/, JSON.stringify(op));
  await assert.rejects(pedir([{ id: ID.bravas, qty: 1, op: ['salsa'] }]), /opciones de: Bravas/);
  for (const op of ['punto', null, { a: 1 }, ['x'.repeat(2000)]]) await assert.rejects(pedir([{ id: ID.chuleton, qty: 1, op }]), /no es válido/);
  assert.equal(await contar(), 0);
});

const avisar = (tipo, { mesa = 4, codigo = null } = {}) => bd.como(null, 'select avisar($1,$2,$3,$4)', [ID.rest, mesa, tipo, codigo]);
const avisos = async email => (await bd.como(email, 'select mesa, tipo, atendido, creado from avisos order by tipo'));
test('cada aviso funciona solo si el restaurante lo activa', async () => {
  await assert.rejects(avisar('camarero'), /no se puede avisar/);
  await bd.db.exec(`update restaurantes set ajustes='{"funciones":{"pedir_cuenta":true}}'`);
  await assert.rejects(avisar('camarero'), /no se puede avisar/);
  for (const t of ['otro', null]) await assert.rejects(avisar(t), /no se puede avisar/);
  await avisar('cuenta');
  await assert.rejects(avisar('cuenta', { mesa: 13 }), /de la 1 a la 12/);
  await bd.db.exec(`update restaurantes set ajustes='{"funciones":{"pedir_cuenta":true,"codigo_qr":true}}'`);
  await assert.rejects(avisar('cuenta'), /Escanea otra vez/);
  await avisar('cuenta', { mesa: 5, codigo: (await codigos(COCINA))[5] });
  await bd.db.exec("update restaurantes set estado='suspendido'");
  await assert.rejects(avisar('cuenta'), /no se puede avisar/);
});

test('insistir no repite el aviso, y solo lo atiende el personal del restaurante', async () => {
  await bd.db.exec(`update restaurantes set ajustes='{"funciones":{"pedir_cuenta":true,"llamar_camarero":true}}'`);
  await avisar('camarero'); await avisar('cuenta');
  const antes = await avisos(COCINA);
  await avisar('camarero');
  assert.deepEqual(await avisos(COCINA), antes);
  assert.deepEqual(await avisos(AJENO), []);
  await assert.rejects(avisos(null), /permission denied/);
  const atender = email => bd.como(email, "update avisos set atendido=true where mesa=4 and tipo='camarero'");
  await assert.rejects(atender(null), /permission denied/);
  await atender(AJENO);
  assert.deepEqual((await avisos(COCINA)).map(a => a.atendido), [false, false]);
  await atender(COCINA);
  assert.deepEqual((await avisos(COCINA)).map(a => a.atendido), [true, false]);
  await avisar('camarero'); // vuelve a llamar
  assert.deepEqual((await avisos(COCINA)).map(a => a.atendido), [false, false]);
  await assert.rejects(bd.como(COCINA, 'update avisos set mesa=9'), /permission denied/);
});
