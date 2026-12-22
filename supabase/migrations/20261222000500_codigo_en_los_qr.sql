-- 5 · Código secreto en el QR de cada mesa.
-- Solo se exige en los restaurantes que lo activen (panel › Funciones y mesas): al ejecutarlo
-- nada cambia para los demás, y la carta ya publicada sigue pudiendo pedir. Se puede repetir.
-- Si alguna vez se repite la 2 o la 4, hay que volver a ejecutar esta: si no, no se podría pedir.
begin;

-- Nadie lee ni escribe esta tabla directamente: solo las funciones de abajo.
create table if not exists public.mesas_codigos (
  restaurante_id uuid not null references public.restaurantes(id) on delete cascade,
  mesa integer not null check (mesa between 1 and 300),
  codigo text not null,
  primary key (restaurante_id, mesa)
);
alter table public.mesas_codigos enable row level security;
revoke all on public.mesas_codigos from public, anon, authenticated;

-- cuántas mesas hay, con las mismas cuentas que la carta: el ajuste, el antiguo de reservas o 12
create or replace function public.num_mesas(ajustes jsonb) returns integer
language sql immutable set search_path = '' as $$
  select least(300, greatest(1, coalesce(nullif(
    substring(coalesce(ajustes->>'mesas', ajustes #>> '{reservas,mesas}') from '^[0-9]{1,6}')::int, 0), 12)))
$$;

-- Códigos de todas las mesas, para imprimir los QR: {"1":"3fa9…", …}. Crea los que falten.
create or replace function public.codigos_mesas(p_restaurante uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.puede(p_restaurante) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  insert into public.mesas_codigos (restaurante_id, mesa, codigo)
  select r.id, n, left(replace(gen_random_uuid()::text, '-', ''), 10)
  from public.restaurantes r, generate_series(1, public.num_mesas(r.ajustes)) n
  where r.id = p_restaurante
  on conflict do nothing;
  return (select jsonb_object_agg(c.mesa, c.codigo) from public.mesas_codigos c where c.restaurante_id = p_restaurante);
end $$;

-- Código nuevo para una mesa: su QR anterior deja de servir al momento.
create or replace function public.cambiar_codigo(p_restaurante uuid, p_mesa integer) returns text
language plpgsql security definer set search_path = '' as $$
declare nuevo text := left(replace(gen_random_uuid()::text, '-', ''), 10);
begin
  if not public.puede(p_restaurante) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  update public.mesas_codigos set codigo = nuevo where restaurante_id = p_restaurante and mesa = p_mesa;
  if not found then raise exception 'Esa mesa no existe.'; end if;
  return nuevo;
end $$;

-- La función de pedir, ahora con el código. La de antes se quita para que no quede como atajo.
drop function if exists public.crear_pedido(text, uuid, integer, jsonb, text);
create or replace function public.crear_pedido(
  p_id text, p_restaurante uuid, p_mesa integer, p_items jsonb, p_notas text default '', p_codigo text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.restaurantes;
  ya public.pedidos;
  ahora bigint;
  mesas integer;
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
  mesas := public.num_mesas(r.ajustes);
  if p_mesa is null or p_mesa not between 1 and mesas then
    raise exception 'Revisa el número de mesa: van de la 1 a la %.', mesas;
  end if;

  if coalesce(r.ajustes #>> '{funciones,codigo_qr}', '') = 'true' and not exists (
      select 1 from public.mesas_codigos c
      where c.restaurante_id = p_restaurante and c.mesa = p_mesa and c.codigo = p_codigo) then
    raise exception 'Este QR ya no sirve para pedir. Escanea otra vez el de tu mesa o avisa al personal.';
  end if;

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
                or coalesce(x->>'qty', '') !~ '^[0-9]{1,2}$') then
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

  select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.nombre, 'qty', i.qty, 'price', p.precio) order by i.pos),
         sum(p.precio * i.qty)
    into lineas, suma
  from (select (x.v->>'id')::uuid as id, sum((x.v->>'qty')::int) as qty, min(x.n) as pos
        from jsonb_array_elements(p_items) with ordinality x(v, n) group by 1) i
  join public.platos p on p.id = i.id;

  select string_agg(substr('ACDEFGHJKMNPQRTUVWXY34679', 1 + floor(random() * 25)::int, 1), '') into cod
  from generate_series(1, 3);

  d := jsonb_build_object('mesa', p_mesa, 'codigo', cod, 'items', lineas, 'total', suma,
    'notas', left(btrim(coalesce(p_notas, '')), 300), 'estado', 'nuevo', 'creado', ahora);
  insert into public.pedidos (id, restaurante_id, data, creado) values (p_id, p_restaurante, d, ahora);
  return d || jsonb_build_object('id', p_id);
end $$;

revoke execute on function public.num_mesas(jsonb) from public, anon, authenticated;
revoke execute on function public.codigos_mesas(uuid) from public, anon;
revoke execute on function public.cambiar_codigo(uuid, integer) from public, anon;
revoke execute on function public.crear_pedido(text, uuid, integer, jsonb, text, text) from public;
grant execute on function public.codigos_mesas(uuid) to authenticated;
grant execute on function public.cambiar_codigo(uuid, integer) to authenticated;
grant execute on function public.crear_pedido(text, uuid, integer, jsonb, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
