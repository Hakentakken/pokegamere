-- Protect anonymous ratings from direct Data API access and cap their storage.
-- Apply after add-ratings.sql. The gateway token itself is stored only as a
-- Cloudflare Worker secret; this migration stores its SHA-256 digest.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- A tiny per-hack summary keeps reads independent of the number of vote rows.
create table if not exists private.hack_stats_summary (
  hack_id uuid primary key references public.hacks(id) on delete cascade,
  rating_count integer not null default 0,
  rating_sum integer not null default 0,
  love_count integer not null default 0,
  enjoy_count integer not null default 0,
  meh_count integer not null default 0,
  dislike_count integer not null default 0
);

insert into private.hack_stats_summary (
  hack_id, rating_count, rating_sum, love_count, enjoy_count, meh_count, dislike_count
)
select
  h.id,
  coalesce(r.rating_count, 0),
  coalesce(r.rating_sum, 0),
  coalesce(x.love_count, 0),
  coalesce(x.enjoy_count, 0),
  coalesce(x.meh_count, 0),
  coalesce(x.dislike_count, 0)
from public.hacks h
left join (
  select hack_id, count(*)::integer as rating_count, sum(rating)::integer as rating_sum
  from public.hack_ratings group by hack_id
) r on r.hack_id = h.id
left join (
  select hack_id,
    count(*) filter (where reaction = 'love')::integer as love_count,
    count(*) filter (where reaction = 'enjoy')::integer as enjoy_count,
    count(*) filter (where reaction = 'meh')::integer as meh_count,
    count(*) filter (where reaction = 'dislike')::integer as dislike_count
  from public.hack_reactions group by hack_id
) x on x.hack_id = h.id
on conflict (hack_id) do update set
  rating_count = excluded.rating_count,
  rating_sum = excluded.rating_sum,
  love_count = excluded.love_count,
  enjoy_count = excluded.enjoy_count,
  meh_count = excluded.meh_count,
  dislike_count = excluded.dislike_count;

create or replace function private.track_rating_summary()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into private.hack_stats_summary (hack_id, rating_count, rating_sum)
    values (new.hack_id, 1, new.rating)
    on conflict (hack_id) do update set
      rating_count = private.hack_stats_summary.rating_count + 1,
      rating_sum = private.hack_stats_summary.rating_sum + excluded.rating_sum;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.hack_id = new.hack_id then
      update private.hack_stats_summary
      set rating_sum = rating_sum - old.rating + new.rating
      where hack_id = new.hack_id;
    else
      update private.hack_stats_summary
      set rating_count = greatest(0, rating_count - 1), rating_sum = rating_sum - old.rating
      where hack_id = old.hack_id;
      insert into private.hack_stats_summary (hack_id, rating_count, rating_sum)
      values (new.hack_id, 1, new.rating)
      on conflict (hack_id) do update set
        rating_count = private.hack_stats_summary.rating_count + 1,
        rating_sum = private.hack_stats_summary.rating_sum + excluded.rating_sum;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    update private.hack_stats_summary
    set rating_count = greatest(0, rating_count - 1), rating_sum = rating_sum - old.rating
    where hack_id = old.hack_id;
    return old;
  end if;
  return null;
end;
$$;

create or replace function private.track_reaction_summary()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hack uuid;
  new_reaction text;
begin
  if tg_op = 'INSERT' then
    target_hack := new.hack_id;
    new_reaction := new.reaction;
  elsif tg_op = 'UPDATE' then
    if old.hack_id <> new.hack_id then
      update private.hack_stats_summary set
        love_count = greatest(0, love_count - case when old.reaction = 'love' then 1 else 0 end),
        enjoy_count = greatest(0, enjoy_count - case when old.reaction = 'enjoy' then 1 else 0 end),
        meh_count = greatest(0, meh_count - case when old.reaction = 'meh' then 1 else 0 end),
        dislike_count = greatest(0, dislike_count - case when old.reaction = 'dislike' then 1 else 0 end)
      where hack_id = old.hack_id;
      target_hack := new.hack_id;
      new_reaction := new.reaction;
    else
      update private.hack_stats_summary set
        love_count = greatest(0, love_count - case when old.reaction = 'love' then 1 else 0 end + case when new.reaction = 'love' then 1 else 0 end),
        enjoy_count = greatest(0, enjoy_count - case when old.reaction = 'enjoy' then 1 else 0 end + case when new.reaction = 'enjoy' then 1 else 0 end),
        meh_count = greatest(0, meh_count - case when old.reaction = 'meh' then 1 else 0 end + case when new.reaction = 'meh' then 1 else 0 end),
        dislike_count = greatest(0, dislike_count - case when old.reaction = 'dislike' then 1 else 0 end + case when new.reaction = 'dislike' then 1 else 0 end)
      where hack_id = new.hack_id;
      return new;
    end if;
  elsif tg_op = 'DELETE' then
    update private.hack_stats_summary set
      love_count = greatest(0, love_count - case when old.reaction = 'love' then 1 else 0 end),
      enjoy_count = greatest(0, enjoy_count - case when old.reaction = 'enjoy' then 1 else 0 end),
      meh_count = greatest(0, meh_count - case when old.reaction = 'meh' then 1 else 0 end),
      dislike_count = greatest(0, dislike_count - case when old.reaction = 'dislike' then 1 else 0 end)
    where hack_id = old.hack_id;
    return old;
  else
    return null;
  end if;

  insert into private.hack_stats_summary (
    hack_id, love_count, enjoy_count, meh_count, dislike_count
  ) values (
    target_hack,
    case when new_reaction = 'love' then 1 else 0 end,
    case when new_reaction = 'enjoy' then 1 else 0 end,
    case when new_reaction = 'meh' then 1 else 0 end,
    case when new_reaction = 'dislike' then 1 else 0 end
  )
  on conflict (hack_id) do update set
    love_count = private.hack_stats_summary.love_count + excluded.love_count,
    enjoy_count = private.hack_stats_summary.enjoy_count + excluded.enjoy_count,
    meh_count = private.hack_stats_summary.meh_count + excluded.meh_count,
    dislike_count = private.hack_stats_summary.dislike_count + excluded.dislike_count;
  return new;
end;
$$;

drop trigger if exists hack_ratings_summary on public.hack_ratings;
create trigger hack_ratings_summary
after insert or update or delete on public.hack_ratings
for each row execute function private.track_rating_summary();

drop trigger if exists hack_reactions_summary on public.hack_reactions;
create trigger hack_reactions_summary
after insert or update or delete on public.hack_reactions
for each row execute function private.track_reaction_summary();

-- Exact hard row caps are enforced under a single-row transaction lock. The
-- counters are seeded from existing data and change only on insert/delete.
create table if not exists private.vote_row_usage (
  singleton boolean primary key default true check (singleton),
  rating_rows bigint not null default 0,
  reaction_rows bigint not null default 0
);

insert into private.vote_row_usage (singleton, rating_rows, reaction_rows)
select true,
  (select count(*) from public.hack_ratings),
  (select count(*) from public.hack_reactions)
on conflict (singleton) do update set
  rating_rows = excluded.rating_rows,
  reaction_rows = excluded.reaction_rows;

create or replace function private.enforce_vote_row_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  count_column text;
begin
  count_column := case when tg_table_name = 'hack_ratings' then 'rating_rows' else 'reaction_rows' end;
  if tg_op = 'INSERT' then
    if count_column = 'rating_rows' then
      update private.vote_row_usage set rating_rows = rating_rows + 1
      where singleton and rating_rows < 10000;
    else
      update private.vote_row_usage set reaction_rows = reaction_rows + 1
      where singleton and reaction_rows < 10000;
    end if;
    if not found then raise exception 'Vote storage limit reached.' using errcode = 'P0001'; end if;
    return new;
  elsif tg_op = 'DELETE' then
    if count_column = 'rating_rows' then
      update private.vote_row_usage set rating_rows = greatest(0, rating_rows - 1) where singleton;
    else
      update private.vote_row_usage set reaction_rows = greatest(0, reaction_rows - 1) where singleton;
    end if;
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists hack_ratings_row_cap on public.hack_ratings;
create trigger hack_ratings_row_cap
after insert or delete on public.hack_ratings
for each row execute function private.enforce_vote_row_cap();

drop trigger if exists hack_reactions_row_cap on public.hack_reactions;
create trigger hack_reactions_row_cap
after insert or delete on public.hack_reactions
for each row execute function private.enforce_vote_row_cap();

create or replace view public.hack_stats as
select
  h.id as hack_id,
  coalesce(s.rating_count, 0)::integer as rating_count,
  case when coalesce(s.rating_count, 0) = 0 then null
    else round(s.rating_sum::numeric / s.rating_count, 2) end as rating_avg,
  coalesce(s.love_count, 0)::integer as love_count,
  coalesce(s.enjoy_count, 0)::integer as enjoy_count,
  coalesce(s.meh_count, 0)::integer as meh_count,
  coalesce(s.dislike_count, 0)::integer as dislike_count
from public.hacks h
left join private.hack_stats_summary s on s.hack_id = h.id;

-- Remove every direct vote-table/view permission from public API roles. RLS
-- remains enabled, but grants are removed as a second independent barrier.
alter table public.hack_ratings enable row level security;
alter table public.hack_reactions enable row level security;
revoke all on table public.hack_ratings, public.hack_reactions, public.hack_stats from public, anon, authenticated;
-- Public pages ship a static catalogue snapshot. Anonymous browser keys do not
-- need direct access to any exposed public table; authenticated admin queries
-- retain their existing grants.
revoke all on all tables in schema public from public, anon;
revoke all on all sequences in schema public from public, anon;
revoke all on all functions in schema public from public, anon;
drop policy if exists "ratings are public" on public.hack_ratings;
drop policy if exists "visitors can rate" on public.hack_ratings;
drop policy if exists "visitors can change their rating" on public.hack_ratings;
drop policy if exists "visitors can remove their rating" on public.hack_ratings;
drop policy if exists "reactions are public" on public.hack_reactions;
drop policy if exists "visitors can react" on public.hack_reactions;
drop policy if exists "visitors can change their reaction" on public.hack_reactions;
drop policy if exists "visitors can remove their reaction" on public.hack_reactions;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

-- This hash corresponds to the 256-bit token configured as a Cloudflare
-- Worker secret. PostgREST forwards it in a private header, not in RPC args.
drop function if exists public.ratings_gateway_stats(text);
drop function if exists public.ratings_gateway_vote(text, text, uuid, uuid, integer, text);

create or replace function public.ratings_gateway_stats()
returns setof public.hack_stats
language plpgsql
security definer
set search_path = ''
as $$
declare
  gateway_secret text;
begin
  gateway_secret := (pg_catalog.current_setting('request.headers', true)::json ->> 'x-vote-gateway-secret');
  if gateway_secret is null or
     pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(gateway_secret, 'UTF8')), 'hex') <> '6f034ac48add685cfd9159e4b18af41bd4dbcbd8d8cd464e04a46b9930208a49' then
    raise exception 'Forbidden.' using errcode = '42501';
  end if;
  return query select * from public.hack_stats order by hack_id;
end;
$$;

create or replace function public.ratings_gateway_vote(
  p_action text,
  p_hack_id uuid,
  p_voter_id uuid,
  p_rating integer default null,
  p_reaction text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_row public.hack_stats%rowtype;
  gateway_secret text;
begin
  gateway_secret := (pg_catalog.current_setting('request.headers', true)::json ->> 'x-vote-gateway-secret');
  if gateway_secret is null or
     pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(gateway_secret, 'UTF8')), 'hex') <> '6f034ac48add685cfd9159e4b18af41bd4dbcbd8d8cd464e04a46b9930208a49' then
    raise exception 'Forbidden.' using errcode = '42501';
  end if;
  if p_hack_id is null or p_voter_id is null or not exists (
    select 1 from public.hacks where id = p_hack_id
  ) then
    raise exception 'Invalid vote target.' using errcode = '22023';
  end if;

  if p_action = 'rating' then
    if p_rating is null or p_rating < 1 or p_rating > 5 or p_reaction is not null then
      raise exception 'Invalid rating.' using errcode = '22023';
    end if;
    insert into public.hack_ratings (hack_id, voter_id, rating, updated_at)
    values (p_hack_id, p_voter_id, p_rating, pg_catalog.now())
    on conflict (hack_id, voter_id) do update set
      rating = excluded.rating,
      updated_at = pg_catalog.now();
  elsif p_action = 'reaction' then
    if p_rating is not null or (p_reaction is not null and p_reaction not in ('love', 'enjoy', 'meh', 'dislike')) then
      raise exception 'Invalid reaction.' using errcode = '22023';
    end if;
    if p_reaction is null then
      delete from public.hack_reactions where hack_id = p_hack_id and voter_id = p_voter_id;
    else
      insert into public.hack_reactions (hack_id, voter_id, reaction, updated_at)
      values (p_hack_id, p_voter_id, p_reaction, pg_catalog.now())
      on conflict (hack_id, voter_id) do update set
        reaction = excluded.reaction,
        updated_at = pg_catalog.now();
    end if;
  else
    raise exception 'Invalid vote action.' using errcode = '22023';
  end if;

  select * into result_row from public.hack_stats where hack_id = p_hack_id;
  return pg_catalog.to_jsonb(result_row);
end;
$$;

revoke all on function public.ratings_gateway_stats() from public, authenticated;
revoke all on function public.ratings_gateway_vote(text, uuid, uuid, integer, text) from public, authenticated;
grant execute on function public.ratings_gateway_stats() to anon;
grant execute on function public.ratings_gateway_vote(text, uuid, uuid, integer, text) to anon;

commit;
