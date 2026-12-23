-- Legacy setup file retained for existing operator notes. Public pages now use
-- the Cloudflare catalogue snapshot, so never re-open anonymous table reads.
begin;
revoke all on table public.hacks from public, anon;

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
