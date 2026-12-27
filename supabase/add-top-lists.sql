-- Creates the public.top_lists table for the Top 5/10 curated rankings page.
-- Run this once in Supabase -> SQL Editor.
--
-- Security model:
--   - Anonymous & signed-in visitors can only SELECT rows where is_published = true.
--   - Signed-in admins (authenticated role) can create, edit, view drafts, and delete.

create table if not exists public.top_lists (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(trim(title)) > 0),
  slug text not null unique check (char_length(trim(slug)) > 0),
  period_label text not null default '',
  description text not null default '',
  cover_image text not null default '',
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  is_published boolean not null default true
);

create index if not exists top_lists_published_created_idx
  on public.top_lists (is_published, created_at desc);

-- Keep updated_at current on every update.
create or replace function public.set_top_lists_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists top_lists_set_updated_at on public.top_lists;
create trigger top_lists_set_updated_at
  before update on public.top_lists
  for each row execute function public.set_top_lists_updated_at();

alter table public.top_lists enable row level security;

revoke all on table public.top_lists from public;
grant select on table public.top_lists to anon;
grant select, insert, update, delete on table public.top_lists to authenticated;

drop policy if exists "Public can read published top lists" on public.top_lists;
create policy "Public can read published top lists"
  on public.top_lists
  for select
  to anon, authenticated
  using (is_published = true);

drop policy if exists "Authenticated can read all top lists" on public.top_lists;
create policy "Authenticated can read all top lists"
  on public.top_lists
  for select
  to authenticated
  using (true);

drop policy if exists "Authenticated can insert top lists" on public.top_lists;
create policy "Authenticated can insert top lists"
  on public.top_lists
  for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated can update top lists" on public.top_lists;
create policy "Authenticated can update top lists"
  on public.top_lists
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated can delete top lists" on public.top_lists;
create policy "Authenticated can delete top lists"
  on public.top_lists
  for delete
  to authenticated
  using (true);
