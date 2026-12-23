-- Legacy ratings storage bootstrap. Community ratings are retired; do not run
-- this file on a new project. Existing vote data is preserved by lockdown.

begin;

-- PostgreSQL requires a unique referenced key for the vote-table foreign keys.
create unique index if not exists idx_hacks_id_unique on public.hacks (id);

create table if not exists public.hack_ratings (
  hack_id uuid not null references public.hacks(id) on delete cascade,
  voter_id uuid not null,
  rating integer not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (hack_id, voter_id)
);

create table if not exists public.hack_reactions (
  hack_id uuid not null references public.hacks(id) on delete cascade,
  voter_id uuid not null,
  reaction text not null check (reaction in ('love', 'enjoy', 'meh', 'dislike')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (hack_id, voter_id)
);

create index if not exists idx_hack_ratings_hack on public.hack_ratings (hack_id);
create index if not exists idx_hack_reactions_hack on public.hack_reactions (hack_id);

alter table public.hack_ratings enable row level security;
alter table public.hack_reactions enable row level security;
revoke all on table public.hack_ratings, public.hack_reactions from public, anon, authenticated;

create or replace view public.hack_stats as
select
  h.id as hack_id,
  coalesce(r.rating_count, 0) as rating_count,
  r.rating_avg as rating_avg,
  coalesce(x.love_count, 0) as love_count,
  coalesce(x.enjoy_count, 0) as enjoy_count,
  coalesce(x.meh_count, 0) as meh_count,
  coalesce(x.dislike_count, 0) as dislike_count
from public.hacks h
left join (
  select hack_id, count(*)::integer as rating_count,
    round(avg(rating)::numeric, 2) as rating_avg
  from public.hack_ratings group by hack_id
) r on r.hack_id = h.id
left join (
  select hack_id,
    count(*) filter (where reaction = 'love')::integer as love_count,
    count(*) filter (where reaction = 'enjoy')::integer as enjoy_count,
    count(*) filter (where reaction = 'meh')::integer as meh_count,
    count(*) filter (where reaction = 'dislike')::integer as dislike_count
  from public.hack_reactions group by hack_id
) x on x.hack_id = h.id;

revoke all on table public.hack_stats from public, anon, authenticated;

commit;
