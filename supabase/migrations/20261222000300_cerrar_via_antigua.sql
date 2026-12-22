-- 3 · Cierra la vía antigua: nadie puede ya escribir pedidos a mano desde fuera.
-- Ejecutar DESPUÉS de publicar la carta nueva; la antigua deja de poder pedir. Se puede repetir.
begin;
drop policy if exists "cliente pide" on public.pedidos;
drop policy if exists "cliente reserva" on public.reservas;
revoke insert on public.pedidos, public.reservas from anon;
-- permisos que la carta no usa nunca (TRUNCATE además se salta las reglas de acceso)
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
commit;
