begin;

alter table public.hacks add column if not exists updated_at timestamptz;
-- Historical edit times were not recorded. Use the known creation timestamp
-- as the baseline, never the migration/export/deployment time.
update public.hacks set updated_at = created_at where updated_at is null;
alter table public.hacks alter column updated_at set default now();

create or replace function public.set_hack_content_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.updated_at = coalesce(new.created_at, statement_timestamp());
  elsif row(new.title, new.author, new.description, new.base_game, new.platform,
      new.status, new.cover_image, new.patch_file, new.download_link,
      new.download_links, new.screenshots, new.features)
    is distinct from
    row(old.title, old.author, old.description, old.base_game, old.platform,
      old.status, old.cover_image, old.patch_file, old.download_link,
      old.download_links, old.screenshots, old.features) then
    new.updated_at = statement_timestamp();
  else
    new.updated_at = old.updated_at;
  end if;
  return new;
end;
$$;

drop trigger if exists hacks_content_updated_at on public.hacks;
create trigger hacks_content_updated_at before insert or update on public.hacks
  for each row execute function public.set_hack_content_updated_at();

commit;
