-- Exercise the production trigger against temporary rows; leave no data behind.
begin;
create temporary table hack_date_test (like public.hacks including defaults);
create trigger test_content_dates before insert or update on hack_date_test
  for each row execute function public.set_hack_content_updated_at();
insert into hack_date_test
select (jsonb_populate_record(null::public.hacks, to_jsonb(h) ||
  jsonb_build_object('id', gen_random_uuid(), 'created_at', '2020-01-01T00:00:00Z'))).*
from public.hacks h limit 1;
do $$
declare baseline timestamptz; changed timestamptz;
begin
  select updated_at into baseline from hack_date_test;
  if baseline is distinct from '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'Insert did not preserve the creation baseline';
  end if;
  update hack_date_test set title = title, rating = 4, updated_at = now();
  if (select updated_at from hack_date_test) is distinct from baseline then
    raise exception 'No-op/rating/explicit timestamp update changed content date';
  end if;
  update hack_date_test set description = 'Changed content';
  select updated_at into changed from hack_date_test;
  if changed <= baseline then raise exception 'Content edit did not advance timestamp'; end if;
  update hack_date_test set description = description;
  if (select updated_at from hack_date_test) is distinct from changed then
    raise exception 'Repeated save changed timestamp';
  end if;
end;
$$;
rollback;
