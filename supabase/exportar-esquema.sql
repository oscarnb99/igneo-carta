-- Exporta el esquema actual del proyecto (solo estructura y reglas, ningún dato).
-- Uso: Supabase › SQL Editor › New query › pega esto › Run.
-- Copia la única celda del resultado y pégala en supabase/esquema-actual.txt
with
t as (
  select 'TABLE ' || c.relname || E'\n' || string_agg(
      '  ' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
      || case when a.attnotnull then ' not null' else '' end
      || coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), ''),
      E'\n' order by a.attnum) as s
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
  where n.nspname = 'public' and c.relkind = 'r'
  group by c.relname),
k as (select 'CONSTRAINT ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) as s
      from pg_constraint where connamespace = 'public'::regnamespace),
r as (select 'RLS ' || relname || ' enabled=' || relrowsecurity as s
      from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'),
p as (select 'POLICY ' || schemaname || '.' || tablename || ' "' || policyname || '" ' || cmd
           || ' to ' || array_to_string(roles, ',')
           || ' using (' || coalesce(qual, '') || ') check (' || coalesce(with_check, '') || ')' as s
      from pg_policies where schemaname in ('public', 'storage')),
f as (select pg_get_functiondef(p.oid) as s
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'),
fg as (select 'FUNCTION GRANTS ' || p.proname || ' ' || coalesce(array_to_string(p.proacl, ','), 'default') as s
       from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'),
g as (select 'GRANT ' || table_name || ' ' || grantee || ' ' || string_agg(privilege_type, ',' order by privilege_type) as s
      from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated')
      group by table_name, grantee),
tr as (select 'TRIGGER ' || pg_get_triggerdef(oid) as s
       from pg_trigger where not tgisinternal and tgrelid::regclass::text not like 'storage.%'
         and tgrelid::regclass::text not like 'auth.%' and tgrelid::regclass::text not like 'realtime.%'),
i as (select 'INDEX ' || indexdef as s from pg_indexes where schemaname = 'public'),
b as (select 'BUCKET ' || id || ' public=' || public as s from storage.buckets),
rt as (select 'REALTIME ' || schemaname || '.' || tablename as s from pg_publication_tables where pubname = 'supabase_realtime'),
cr as (select 'CRON ' || jobname || ' ' || schedule || ' ' || command as s
       from (select null::text jobname, null::text schedule, null::text command where false) x)
select string_agg(s, E'\n\n') as esquema from (
  select s from t union all select s from k union all select s from r union all select s from p
  union all select s from f union all select s from fg union all select s from g
  union all select s from tr union all select s from i union all select s from b
  union all select s from rt union all select s from cr) todo;
