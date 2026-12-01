-- Radar internal statistics shared read access.
-- Manual deployment after review; no changes to existing V4 or meeting tables.
-- Existing encrypted GitHub artifact remains available during migration.
begin;
create schema radar_stats_private;
revoke all on schema radar_stats_private from public, anon, authenticated;
create table radar_stats_private.latest (
  singleton boolean primary key default true check (singleton),
  payload jsonb not null,
  generated_at timestamptz not null,
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid not null
);
alter table radar_stats_private.latest enable row level security;
revoke all on all tables in schema radar_stats_private from public, anon, authenticated;

create function public.radar_stats_get() returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare r text := production_private.current_role(); result jsonb;
begin
  if auth.uid() is null or r is null then
    raise exception 'access denied' using errcode='42501';
  end if;
  select jsonb_build_object('payload', s.payload, 'generatedAt', s.generated_at,
    'uploadedAt', s.uploaded_at) into result from radar_stats_private.latest s where s.singleton;
  return jsonb_build_object('role',r,'snapshot',result);
end
$$;

create function public.radar_stats_publish(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare r text := production_private.current_role(); ts timestamptz; ids text[]; changed integer;
begin
  if auth.uid() is null or r is null or r not in ('admin','muse') then
    raise exception 'access denied' using errcode='42501';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) is distinct from 'object'
     or p_payload->>'schemaVersion' is distinct from 'internal_stats.v1'
     or jsonb_typeof(p_payload->'blogs') is distinct from 'array'
     or octet_length(p_payload::text)>10485760 then
    raise exception 'invalid snapshot';
  end if;
  if jsonb_array_length(p_payload->'blogs')<>6 then raise exception 'six blogs required'; end if;
  select array_agg(b->>'blogId' order by (b->>'blogId') collate "C") into ids
    from jsonb_array_elements(p_payload->'blogs') b;
  if ids is distinct from array['bbinvest_','ckjin86','day_of_mylife','in2man','leejian-','within718']::text[] then
    raise exception 'invalid blog IDs';
  end if;
  if coalesce(p_payload->>'generatedAt','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' then
    raise exception 'invalid generatedAt';
  end if;
  ts := (p_payload->>'generatedAt')::timestamptz;
  if ts>now()+interval '10 minutes' then raise exception 'future snapshot'; end if;
  insert into radar_stats_private.latest(singleton,payload,generated_at,uploaded_at,uploaded_by)
  values(true,p_payload,ts,now(),auth.uid())
  on conflict(singleton) do update set payload=excluded.payload,generated_at=excluded.generated_at,
    uploaded_at=excluded.uploaded_at,uploaded_by=excluded.uploaded_by
  where radar_stats_private.latest.generated_at < excluded.generated_at;
  get diagnostics changed = row_count;
  return jsonb_build_object('accepted',changed=1,'generatedAt',ts);
end
$$;
revoke all on function public.radar_stats_get(), public.radar_stats_publish(jsonb) from public, anon, authenticated;
grant execute on function public.radar_stats_get(), public.radar_stats_publish(jsonb) to authenticated;
commit;
-- Publish only the existing validated internal_stats.v1 analytics payload, never credentials or keys.
-- Verify anon / non-member denied, approved member read, only Muse/admin publish.
-- Do not remove encrypted artifact or deploy UI until authenticated end-to-end checks pass.
