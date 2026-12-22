-- 2 · Los pedidos los monta el servidor.
-- Solo añade funciones: la carta publicada sigue funcionando igual al ejecutarlo. Se puede repetir.
begin;

-- El cliente manda qué platos y cuántos; nombre, precio, total, código y hora los pone el servidor.
-- p_id lo genera el móvil: si se repite el envío por mala cobertura, no se duplica el pedido.
-- p_items: [{"id":"<plato>","qty":2}, …]
create or replace function public.crear_pedido(
  p_id text, p_restaurante uuid, p_mesa integer, p_items jsonb, p_notas text default '')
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
  if p_mesa is null or p_mesa not between 1 and 300 then
    raise exception 'Revisa el número de mesa.';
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

-- Cocina marca o desmarca líneas. Cada pedido se cambia en una sola operación,
-- así dos pantallas a la vez no se pisan. Las reglas de acceso deciden quién puede.
-- p_marcas: {"<pedido>": [0, 2], …} (posición de cada línea)
create or replace function public.marcar_servido(p_marcas jsonb, p_servido boolean)
returns void
language sql security invoker set search_path = '' as $$
  update public.pedidos o
  set data = o.data || coalesce((
    select jsonb_object_agg('sv_' || l.n,
      case when not p_servido then 0
           when coalesce((o.data->>('sv_' || l.n))::bigint, 0) > 0 then (o.data->>('sv_' || l.n))::bigint
           else (extract(epoch from now()) * 1000)::bigint end)
    from (select distinct e::int as n from jsonb_array_elements_text(p_marcas -> o.id) e) l
    where l.n >= 0 and l.n < jsonb_array_length(o.data->'items')), '{}'::jsonb)
  where o.id in (select jsonb_object_keys(p_marcas))
    and o.data->>'estado' <> 'entregado'
$$;

-- Cierra pedidos, pero solo los que siguen con todo servido
-- (si otra pantalla ha deshecho una marca, ese pedido no se cierra).
create or replace function public.cerrar_pedidos(p_ids text[])
returns void
language sql security invoker set search_path = '' as $$
  update public.pedidos o
  set data = o.data || jsonb_build_object('estado', 'entregado', 'entregado', (extract(epoch from now()) * 1000)::bigint)
  where o.id = any(p_ids)
    and o.data->>'estado' <> 'entregado'
    and not exists (select 1 from generate_series(0, jsonb_array_length(o.data->'items') - 1) n
                    where coalesce((o.data->>('sv_' || n))::bigint, 0) = 0)
$$;

revoke execute on function public.crear_pedido(text, uuid, integer, jsonb, text) from public;
revoke execute on function public.marcar_servido(jsonb, boolean) from public, anon;
revoke execute on function public.cerrar_pedidos(text[]) from public, anon;
grant execute on function public.crear_pedido(text, uuid, integer, jsonb, text) to anon, authenticated;
grant execute on function public.marcar_servido(jsonb, boolean) to authenticated;
grant execute on function public.cerrar_pedidos(text[]) to authenticated;

commit;
