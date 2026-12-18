-- A harmless query the site calls once a day so the project never looks inactive. Returns only the time, touches no data.
create or replace function public.keepalive() returns timestamptz
language sql stable security definer set search_path = public as $$ select now() $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
