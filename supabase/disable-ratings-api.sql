-- Public catalogue traffic is served from the Cloudflare snapshot. The browser
-- anon key must not be able to bypass Cloudflare and query public tables or
-- RPCs directly. Authenticated admin grants are preserved.
begin;

revoke all on all tables in schema public from public, anon;
revoke all on all sequences in schema public from public, anon;
revoke all on all functions in schema public from public, anon;

alter default privileges in schema public revoke all on tables from public, anon;
alter default privileges in schema public revoke all on sequences from public, anon;
alter default privileges in schema public revoke all on functions from public, anon;

drop function if exists public.ratings_gateway_stats();
drop function if exists public.ratings_gateway_vote(text, uuid, uuid, integer, text);

-- This project has no Realtime subscriptions; publishing every hack edit only
-- adds WAL/realtime work and serves no client feature.
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'hacks'
  ) then
    execute 'alter publication supabase_realtime drop table public.hacks';
  end if;
end;
$$;

commit;
