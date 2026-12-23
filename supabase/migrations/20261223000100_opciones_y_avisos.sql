-- 6 · Opciones de plato (punto, tamaño, extras) y avisos al personal (camarero, cuenta).
-- Al ejecutarlo nada cambia: los platos no tienen opciones hasta que se añaden en el panel, y los
-- avisos vienen apagados en todos los restaurantes. Se puede repetir.
-- Si alguna vez se repiten la 2, la 4 o la 5, hay que volver a ejecutar esta.
begin;

-- platos.variantes guarda los grupos de opciones:
-- [{"id":"…","nombre":"Punto","tipo":"una"|"varias","opciones":[{"id":"…","nombre":"Al punto","precio":0,"alergenos":[]}]}]

-- ¿existe la mesa y, si el restaurante lo exige, el código es el de su QR?
create or replace function public.comprobar_mesa(p_restaurante uuid, p_ajustes jsonb, p_mesa integer, p_codigo text)
returns void language plpgsql stable set search_path = '' as $$
declare mesas integer := public.num_mesas(p_ajustes);
begin
  if p_mesa is null or p_mesa not between 1 and mesas then
    raise exception 'Revisa el número de mesa: van de la 1 a la %.', mesas;
  end if;
  if coalesce(p_ajustes #>> '{funciones,codigo_qr}', '') = 'true' and not exists (
      select 1 from public.mesas_codigos c
      where c.restaurante_id = p_restaurante and c.mesa = p_mesa and c.codigo = p_codigo) then
    raise exception 'Este QR ya no sirve. Escanea otra vez el de tu mesa o avisa al personal.';
  end if;
end $$;

create or replace function public.crear_pedido(
  p_id text, p_restaurante uuid, p_mesa integer, p_items jsonb, p_notas text default '', p_codigo text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.restaurantes;
  ya public.pedidos;
  ahora bigint;
  lineas jsonb;
  suma numeric;
  falta text;
  cod text;
  d jsonb;
begin
  if p_id is null or p_id !~ '^[a-z0-9]{16,40}$' then
    raise exception 'El pedido no es válido.';
  end if;

  select * into r from public.restaurantes where id = p_restaurante;
  if not found or r.estado = 'suspendido' or coalesce(r.ajustes #>> '{funciones,pedidos}', 'true') = 'false' then
    raise exception 'Ahora mismo no se puede pedir desde la carta.';
  end if;
  perform public.comprobar_mesa(p_restaurante, r.ajustes, p_mesa, p_codigo);

  -- de uno en uno por mesa: así el recuento del límite y los reenvíos no se cruzan
  perform pg_advisory_xact_lock(hashtextextended(p_restaurante::text || ':' || p_mesa, 0));

  select * into ya from public.pedidos where id = p_id;
  if found then
    if ya.restaurante_id = p_restaurante and ya.data->>'mesa' = p_mesa::text then
      return ya.data || jsonb_build_object('id', ya.id);
    end if;
    raise exception 'El pedido no es válido.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 40 then
    raise exception 'El pedido está vacío o es demasiado largo.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) x
             where jsonb_typeof(x) <> 'object'
                or coalesce(x->>'id', '') !~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$'
                or coalesce(x->>'qty', '') !~ '^[0-9]{1,2}$'
                or (x ? 'op' and jsonb_typeof(x->'op') <> 'array')
                or octet_length(coalesce(x->>'op', '')) > 1500) then
    raise exception 'El pedido no es válido.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) x
             group by x->>'id' having sum((x->>'qty')::int) not between 1 and 50) then
    raise exception 'Revisa las cantidades del pedido.';
  end if;

  ahora := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  if (select count(*) from public.pedidos
      where restaurante_id = p_restaurante and creado > ahora - 600000 and data->>'mesa' = p_mesa::text) >= 20
     or (select count(*) from public.pedidos
         where restaurante_id = p_restaurante and creado > ahora - 600000) >= 300 then
    raise exception 'Hay demasiados pedidos seguidos. Avisa al personal, por favor.';
  end if;

  -- platos que ya no se pueden pedir (agotados, ocultos, borrados o de otro restaurante)
  select string_agg(distinct coalesce(p.nombre, 'un plato que ya no está en la carta'), ', ') into falta
  from jsonb_array_elements(p_items) x
  left join public.platos p on p.id = (x->>'id')::uuid and p.restaurante_id = p_restaurante and p.visible
  left join public.secciones s on s.id = p.seccion_id
  where p.id is null or p.agotado or not coalesce(s.visible, false);
  if falta is not null then
    raise exception 'Ya no queda: %. Quítalo del pedido y vuelve a enviarlo.', falta;
  end if;

  -- cada línea es un plato con unas opciones concretas; el precio de las opciones también es el de la carta
  with pedido as (
    select l.id, l.op, sum(l.qty) as qty, min(l.n) as pos
    from (select (x.v->>'id')::uuid as id, (x.v->>'qty')::int as qty, x.n,
                 array(select distinct e from jsonb_array_elements_text(coalesce(x.v->'op', '[]')) e order by e) as op
          from jsonb_array_elements(p_items) with ordinality x(v, n)) l
    group by l.id, l.op
  ), linea as (
    select p.id, p.nombre, i.qty, i.pos, o.nombres, p.precio + o.suma as precio,
      -- todas existen, y de cada grupo «elige una» hay exactamente una
      o.cuantas = cardinality(i.op) and not exists (
        select 1 from jsonb_array_elements(p.variantes) g where g->>'tipo' = 'una' and 1 <> (
          select count(*) from jsonb_array_elements(g->'opciones') e where e->>'id' = any(i.op))) as bien
    from pedido i
    join public.platos p on p.id = i.id
    cross join lateral (
      select count(*) as cuantas, jsonb_agg(e.v->>'nombre' order by g.n, e.n) as nombres,
             coalesce(sum(greatest(0, coalesce((e.v->>'precio')::numeric, 0))), 0) as suma
      from jsonb_array_elements(p.variantes) with ordinality g(v, n),
           jsonb_array_elements(g.v->'opciones') with ordinality e(v, n)
      where e.v->>'id' = any(i.op)) o
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', id, 'name', nombre, 'qty', qty, 'price', precio, 'op', nombres)) order by pos),
         sum(precio * qty), string_agg(distinct nombre, ', ') filter (where not bien)
    into lineas, suma, falta
  from linea;
  if falta is not null then
    raise exception 'Hay que elegir otra vez las opciones de: %. Quítalo del pedido y vuelve a añadirlo.', falta;
  end if;

  select string_agg(substr('ACDEFGHJKMNPQRTUVWXY34679', 1 + floor(random() * 25)::int, 1), '') into cod
  from generate_series(1, 3);

  d := jsonb_build_object('mesa', p_mesa, 'codigo', cod, 'items', lineas, 'total', suma,
    'notas', left(btrim(coalesce(p_notas, '')), 300), 'estado', 'nuevo', 'creado', ahora);
  insert into public.pedidos (id, restaurante_id, data, creado) values (p_id, p_restaurante, d, ahora);
  return d || jsonb_build_object('id', p_id);
end $$;

-- Avisos: como mucho uno de cada tipo por mesa, así que insistir no llena la pantalla.
create table if not exists public.avisos (
  restaurante_id uuid not null references public.restaurantes(id) on delete cascade,
  mesa integer not null,
  tipo text not null check (tipo in ('camarero', 'cuenta')),
  creado bigint not null,
  atendido boolean not null default false,
  primary key (restaurante_id, mesa, tipo)
);
alter table public.avisos enable row level security;
revoke all on public.avisos from public, anon, authenticated;
grant select, update (atendido) on public.avisos to authenticated;
drop policy if exists "personal ve avisos" on public.avisos;
drop policy if exists "personal atiende avisos" on public.avisos;
create policy "personal ve avisos" on public.avisos for select to authenticated using (public.puede(restaurante_id));
create policy "personal atiende avisos" on public.avisos for update to authenticated
  using (public.puede(restaurante_id)) with check (public.puede(restaurante_id));

-- El cliente avisa desde su mesa. Cada botón se activa por separado en el panel.
create or replace function public.avisar(p_restaurante uuid, p_mesa integer, p_tipo text, p_codigo text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.restaurantes;
  ahora bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  select * into r from public.restaurantes where id = p_restaurante;
  if not found or r.estado = 'suspendido' or coalesce(r.ajustes #>> array['funciones',
      case p_tipo when 'camarero' then 'llamar_camarero' when 'cuenta' then 'pedir_cuenta' else '-' end], '') <> 'true' then
    raise exception 'Ahora mismo no se puede avisar desde la carta. Llama al personal, por favor.';
  end if;
  perform public.comprobar_mesa(p_restaurante, r.ajustes, p_mesa, p_codigo);
  -- si ya hay uno sin atender, se queda con su hora: así se ve cuánto lleva esperando
  insert into public.avisos as a (restaurante_id, mesa, tipo, creado) values (p_restaurante, p_mesa, p_tipo, ahora)
  on conflict (restaurante_id, mesa, tipo) do update set creado = ahora, atendido = false
    where a.atendido or a.creado < ahora - 12 * 3600 * 1000;
end $$;

revoke execute on function public.comprobar_mesa(uuid, jsonb, integer, text) from public, anon, authenticated;
revoke execute on function public.crear_pedido(text, uuid, integer, jsonb, text, text) from public;
revoke execute on function public.avisar(uuid, integer, text, text) from public;
grant execute on function public.crear_pedido(text, uuid, integer, jsonb, text, text) to anon, authenticated;
grant execute on function public.avisar(uuid, integer, text, text) to anon, authenticated;

-- avisos en directo en la pantalla de cocina
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'avisos') then
    alter publication supabase_realtime add table public.avisos;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
