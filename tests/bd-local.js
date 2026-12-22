// Un Postgres de verdad dentro de Node (PGlite) con lo mínimo de Supabase que usa el proyecto,
// las migraciones aplicadas en orden y un restaurante de ejemplo. No toca la base de datos real.
const fs = require('fs'), path = require('path');
const { PGlite } = require('@electric-sql/pglite');
const DIR = path.join(__dirname, '..', 'supabase', 'migrations');

const U = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ID = { rest: U(1), otro: U(2), sec: U(10), oculta: U(11), secOtro: U(12),
  bravas: U(21), chuleton: U(22), brownie: U(23), agotado: U(24), oculto: U(25), enOculta: U(26), deOtro: U(27) };

const SUPABASE = `
  create role anon; create role authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create publication supabase_realtime;`;

const DATOS = `
  insert into admins values ('admin@test.es');
  insert into restaurantes (id, slug, nombre) values ('${ID.rest}', 'prueba', 'Restaurante de prueba'), ('${ID.otro}', 'otro', 'Otro');
  insert into personal (email, restaurante_id) values ('cocina@test.es', '${ID.rest}'), ('otro@test.es', '${ID.otro}');
  insert into secciones (id, restaurante_id, nombre, visible) values
    ('${ID.sec}', '${ID.rest}', 'Platos', true), ('${ID.oculta}', '${ID.rest}', 'Fuera de carta', false), ('${ID.secOtro}', '${ID.otro}', 'Platos', true);
  insert into platos (id, restaurante_id, seccion_id, nombre, precio, orden, agotado, visible) values
    ('${ID.bravas}', '${ID.rest}', '${ID.sec}', 'Bravas', 6.50, 0, false, true),
    ('${ID.chuleton}', '${ID.rest}', '${ID.sec}', 'Chuletón', 48, 1, false, true),
    ('${ID.brownie}', '${ID.rest}', '${ID.sec}', 'Brownie', 7.25, 2, false, true),
    ('${ID.agotado}', '${ID.rest}', '${ID.sec}', 'Percebes', 30, 3, true, true),
    ('${ID.oculto}', '${ID.rest}', '${ID.sec}', 'Secreto', 1, 4, false, false),
    ('${ID.enOculta}', '${ID.rest}', '${ID.oculta}', 'De invierno', 1, 5, false, true),
    ('${ID.deOtro}', '${ID.otro}', '${ID.secOtro}', 'De otro', 1, 0, false, true);`;

async function crearBD({ hasta = 99 } = {}) {
  const db = await PGlite.create();
  await db.exec(SUPABASE);
  const migraciones = fs.readdirSync(DIR).filter(f => f.endsWith('.sql')).sort();
  const aplicar = n => db.exec(fs.readFileSync(path.join(DIR, migraciones[n - 1]), 'utf8'));
  for (let n = 1; n <= Math.min(hasta, migraciones.length); n++) await aplicar(n);
  await db.exec(DATOS);
  // ejecuta como lo haría la API: visitante (email vacío) o usuario con sesión
  const como = (email, sql, params = []) => db.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email } : {})]);
    await tx.exec(`set local role ${email ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
  return { db, como, aplicar };
}
module.exports = { crearBD, ID };
