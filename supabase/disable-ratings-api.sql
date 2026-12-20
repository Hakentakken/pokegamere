-- Remove the public rating RPC endpoints. This preserves existing vote data,
-- tables, and summary triggers while preventing anon callers from executing
-- the functions through PostgREST.
begin;

drop function if exists public.ratings_gateway_stats();
drop function if exists public.ratings_gateway_vote(text, uuid, uuid, integer, text);

commit;
