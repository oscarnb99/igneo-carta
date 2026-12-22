-- 1 · Esquema tal y como estaba en producción el 22/12/2026.
-- Solo para montar un proyecto NUEVO de Supabase. En el proyecto actual ya está aplicado: no ejecutar.

create table public.admins (
  email text primary key
);

create table public.restaurantes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
  nombre text not null check (length(nombre) >= 1 and length(nombre) <= 80),
  estado text not null default 'activo' check (estado in ('activo', 'prueba', 'suspendido')),
  ajustes jsonb not null default '{}' check (octet_length(ajustes::text) < 60000),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create table public.personal (
  email text not null,
  restaurante_id uuid not null references public.restaurantes(id) on delete cascade,
  rol text not null default 'personal',
  primary key (email, restaurante_id)
);

create table public.secciones (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes(id) on delete cascade,
  orden integer not null default 0,
  nombre text not null default '' check (length(nombre) <= 80),
  intro text not null default '' check (length(intro) <= 300),
  visible boolean not null default true,
  i18n jsonb not null default '{}'
);
create index secciones_rest on public.secciones (restaurante_id);

create table public.platos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes(id) on delete cascade,
  seccion_id uuid not null references public.secciones(id) on delete cascade,
  orden integer not null default 0,
  nombre text not null default '' check (length(nombre) <= 80),
  descripcion text not null default '' check (length(descripcion) <= 500),
  precio numeric(8,2) not null default 0 check (precio >= 0),
  racion text not null default '' check (length(racion) <= 40),
  etiqueta text not null default '' check (length(etiqueta) <= 30),
  alergenos text[] not null default '{}',
  dietas text[] not null default '{}',
  variantes jsonb not null default '[]',
  extras jsonb not null default '[]',
  textos jsonb not null default '[]',
  hero numeric(5,2) not null default 3,
  video text not null default '',
  poster text not null default '',
  agotado boolean not null default false,
  visible boolean not null default true,
  i18n jsonb not null default '{}'
);
create index platos_rest on public.platos (restaurante_id);

create table public.pedidos (
  id text primary key,
  data jsonb not null,
  creado bigint not null default (extract(epoch from now()) * 1000)::bigint,
  restaurante_id uuid not null references public.restaurantes(id) on delete cascade
);
create index pedidos_rest on public.pedidos (restaurante_id, creado);

create table public.reservas (
  id text primary key,
  data jsonb not null,
  creado bigint not null default (extract(epoch from now()) * 1000)::bigint,
  restaurante_id uuid not null references public.restaurantes(id) on delete cascade
);
create index reservas_rest on public.reservas (restaurante_id, creado);

-- quién es quién
create function public.abierto(rid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.restaurantes where id = rid and estado <> 'suspendido')
$$;

create function public.es_admin() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.admins where lower(email) = lower(coalesce(auth.jwt()->>'email','')))
$$;

create function public.puede(rid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.es_admin() or exists (select 1 from public.personal
    where restaurante_id = rid and lower(email) = lower(coalesce(auth.jwt()->>'email','')))
$$;

create function public.mi_acceso() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('admin', public.es_admin(),
    'restaurantes', coalesce((select jsonb_agg(restaurante_id) from public.personal
      where lower(email) = lower(coalesce(auth.jwt()->>'email',''))), '[]'::jsonb))
$$;

create function public.mis_pedidos(ids text[]) returns setof jsonb
language sql stable security definer set search_path to 'public' as $$
  select data || jsonb_build_object('id', id) from public.pedidos
  where id = any(ids[1:20]) and creado > (extract(epoch from now())*1000)::bigint - 12*3600*1000
$$;

create function public.limpiar() returns void
language sql security definer set search_path to 'public' as $$
  delete from public.pedidos  where public.puede(restaurante_id) and creado < (extract(epoch from now())*1000)::bigint - 24*3600*1000;
  delete from public.reservas where public.puede(restaurante_id) and (data->>'fecha') < to_char(now() - interval '30 days', 'YYYY-MM-DD');
$$;
revoke execute on function public.limpiar() from public, anon;
grant execute on function public.limpiar() to authenticated;
grant execute on function public.mis_pedidos(text[]) to anon, authenticated;
grant execute on function public.mi_acceso() to authenticated;

-- permisos y reglas de acceso
revoke all on all tables in schema public from anon, authenticated;
grant select on public.restaurantes, public.secciones, public.platos to anon;
grant insert on public.pedidos, public.reservas to anon;
grant select, insert, update, delete on public.restaurantes, public.secciones, public.platos,
  public.pedidos, public.reservas, public.personal to authenticated;

alter table public.admins       enable row level security;
alter table public.restaurantes enable row level security;
alter table public.personal     enable row level security;
alter table public.secciones    enable row level security;
alter table public.platos       enable row level security;
alter table public.pedidos      enable row level security;
alter table public.reservas     enable row level security;

create policy "leer restaurantes"  on public.restaurantes for select to anon, authenticated using (true);
create policy "admin restaurantes" on public.restaurantes for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "leer secciones"     on public.secciones for select to anon, authenticated using (visible or public.puede(restaurante_id));
create policy "admin secciones"    on public.secciones for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "leer platos"        on public.platos for select to anon, authenticated using (visible or public.puede(restaurante_id));
create policy "admin platos"       on public.platos for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "admin personal"     on public.personal for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "personal gestiona pedidos"  on public.pedidos for all to authenticated using (public.puede(restaurante_id)) with check (public.puede(restaurante_id));
create policy "personal gestiona reservas" on public.reservas for all to authenticated using (public.puede(restaurante_id)) with check (public.puede(restaurante_id));
create policy "cliente pide" on public.pedidos for insert to anon, authenticated with check (
  public.abierto(restaurante_id) and data->>'estado' = 'nuevo' and jsonb_typeof(data->'items') = 'array'
  and jsonb_array_length(data->'items') between 1 and 40 and octet_length(data::text) < 8000);
create policy "cliente reserva" on public.reservas for insert to anon, authenticated with check (
  public.abierto(restaurante_id) and data->>'estado' = 'pendiente' and octet_length(data::text) < 3000);

-- fotos, vídeos y música
insert into storage.buckets (id, name, public) values ('medios', 'medios', true) on conflict (id) do nothing;
create policy "admin sube medios"   on storage.objects for insert to authenticated with check (bucket_id = 'medios' and public.es_admin());
create policy "admin cambia medios" on storage.objects for update to authenticated using (bucket_id = 'medios' and public.es_admin());
create policy "admin borra medios"  on storage.objects for delete to authenticated using (bucket_id = 'medios' and public.es_admin());

-- avisos en directo
alter publication supabase_realtime add table public.pedidos, public.reservas, public.restaurantes, public.secciones, public.platos;
