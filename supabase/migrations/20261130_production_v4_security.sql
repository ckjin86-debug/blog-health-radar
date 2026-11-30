-- V4 security foundation. Apply to a dedicated Supabase project.
-- No public schedules, user credentials, or service role keys belong in this file.
begin;
create schema if not exists production_private;
revoke all on schema production_private from public, anon, authenticated;
create table production_private.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','pickle','muse','instinct','gemini','keyring')),
  enabled boolean not null default true
);
create table production_private.config (
  id boolean primary key default true check(id),
  version bigint not null default 1,
  payload jsonb not null check(jsonb_typeof(payload)='object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
create table production_private.reports (
  id bigint generated always as identity primary key,
  task_date date not null,
  channel text not null,
  owner text not null check(owner in ('pickle','muse','instinct','gemini','keyring')),
  kind text not null check(kind in ('stage','instruction','publication')),
  payload jsonb not null check(jsonb_typeof(payload)='object'),
  actor uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index reports_task_idx on production_private.reports(task_date,channel,owner,id);
alter table production_private.members enable row level security;
alter table production_private.config enable row level security;
alter table production_private.reports enable row level security;
revoke all on all tables in schema production_private from public, anon, authenticated;

create function production_private.current_role() returns text
language sql stable security definer set search_path = ''
as $$ select role from production_private.members where user_id=auth.uid() and enabled $$;
create function production_private.can_read(r text, owner_id text) returns boolean
language sql immutable set search_path = ''
as $$ select coalesce(r='admin' or r=owner_id or (r='instinct' and owner_id='gemini'),false) $$;

create function production_private.assigned(p jsonb, d date, cid text) returns jsonb
language sql immutable set search_path=''
as $$ select case when d < (p->>'effectiveFrom')::date then null
else coalesce(p->'overrides'->d::text->cid, p->'weekly'->(extract(isodow from d)::int-1)->cid) end $$;

-- Only authenticated, enabled members can invoke the following endpoints.
create function public.production_v4_me() returns jsonb
language plpgsql stable security definer set search_path=''
as $$ declare r text:=production_private.current_role(); begin
if r is null then raise exception 'access denied' using errcode='42501'; end if;
return jsonb_build_object('role',r,'user_id',auth.uid());
end $$;

create function public.production_v4_tasks(from_date date, to_date date) returns jsonb
language plpgsql stable security definer set search_path=''
as $$ declare r text:=production_private.current_role(); cfg production_private.config%rowtype; result jsonb;
begin
if r is null then raise exception 'access denied' using errcode='42501'; end if;
if from_date is null or to_date is null or to_date<from_date or to_date-from_date>31 then raise exception 'invalid date range'; end if;
select * into cfg from production_private.config where id;
if not found then raise exception 'configuration not initialized'; end if;
select coalesce(jsonb_agg(jsonb_build_object(
'date',d.dt,'channel',ch,'assignment',a.value,'blog',cfg.payload->'blogs'->(a.value->>'source'),
'owner_rule',cfg.payload->'owners'->(a.value->>'owner')
) order by d.dt, ch->>'id'),'[]'::jsonb) into result
from (select from_date+i as dt from generate_series(0,to_date-from_date) as g(i)) d
cross join lateral jsonb_array_elements(cfg.payload->'channels') ch
cross join lateral (select production_private.assigned(cfg.payload,d.dt,ch->>'id') as value) a
where a.value is not null and coalesce((a.value->>'skip')::boolean,false)=false
and production_private.can_read(r,a.value->>'owner');
return jsonb_build_object('version',cfg.version,'updated_at',cfg.updated_at,'common',cfg.payload->>'common','tasks',result);
end $$;

create function public.production_v4_get_config() returns jsonb
language plpgsql stable security definer set search_path=''
as $$ declare result jsonb; begin
if production_private.current_role() is distinct from 'admin' then raise exception 'access denied' using errcode='42501'; end if;
select jsonb_build_object('version',version,'payload',payload,'updated_at',updated_at) into result from production_private.config where id;
return result;
end $$;

create function public.production_v4_save_config(expected_version bigint,new_payload jsonb) returns bigint
language plpgsql security definer set search_path=''
as $$ declare v bigint; begin
if production_private.current_role() is distinct from 'admin' then raise exception 'access denied' using errcode='42501'; end if;
if new_payload is null or jsonb_typeof(new_payload) is distinct from 'object'
or jsonb_typeof(new_payload->'weekly') is distinct from 'array'
or jsonb_array_length(new_payload->'weekly')<>7
or jsonb_typeof(new_payload->'channels') is distinct from 'array'
or jsonb_typeof(new_payload->'owners') is distinct from 'object'
or jsonb_typeof(new_payload->'blogs') is distinct from 'object'
or jsonb_typeof(new_payload->'overrides') is distinct from 'object'
or new_payload->>'effectiveFrom' is null
then raise exception 'invalid configuration'; end if;
perform (new_payload->>'effectiveFrom')::date;
update production_private.config set payload=new_payload,version=version+1,updated_at=now(),updated_by=auth.uid()
where id and version=expected_version returning version into v;
if not found then raise exception 'configuration changed; reload before saving'; end if;
return v;
end $$;

create function public.production_v4_reports(from_date date,to_date date) returns jsonb
language plpgsql stable security definer set search_path=''
as $$ declare r text:=production_private.current_role(); result jsonb; begin
if r is null then raise exception 'access denied' using errcode='42501'; end if;
if from_date is null or to_date is null or to_date<from_date or to_date-from_date>31 then raise exception 'invalid date range'; end if;
select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'date',x.task_date,'channel',x.channel,'owner',x.owner,'kind',x.kind,'payload',x.payload,'created_at',x.created_at) order by x.id),'[]'::jsonb)
into result from production_private.reports x
where x.task_date between from_date and to_date and production_private.can_read(r,x.owner);
return result;
end $$;

create function public.production_v4_report(expected_version bigint,task_day date,channel_id text,kind_id text,body jsonb) returns bigint
language plpgsql security definer set search_path=''
as $$ declare r text:=production_private.current_role(); cfg production_private.config%rowtype; a jsonb; owner_id text; ch jsonb; report_id bigint; st text;
begin
if r is null then raise exception 'access denied' using errcode='42501'; end if;
select * into cfg from production_private.config where id for share;
if not found or cfg.version is distinct from expected_version then raise exception 'configuration changed; reload before reporting'; end if;
if task_day is null or task_day > (now() at time zone 'Asia/Seoul')::date then raise exception 'invalid report date'; end if;
a:=production_private.assigned(cfg.payload,task_day,channel_id);
owner_id:=a->>'owner';
select value into ch from jsonb_array_elements(cfg.payload->'channels') where value->>'id'=channel_id;
if a is null or ch is null or coalesce((a->>'skip')::boolean,false) or not production_private.can_read(r,owner_id) then raise exception 'not assigned' using errcode='42501'; end if;
if body is null or jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>40000 then raise exception 'invalid report'; end if;
if kind_id='instruction' then
 if owner_id is distinct from 'gemini' or r not in ('admin','instinct') then raise exception 'instruction permission denied' using errcode='42501'; end if;
 if jsonb_typeof(body->'issued') is distinct from 'boolean' then raise exception 'invalid instruction'; end if;
elsif kind_id='stage' then
 st:=body->>'stage';
 if st is null or st not in ('주제선정','제작중','제작완료','검수완료','보류') then raise exception 'invalid stage'; end if;
 if r='gemini' and st='검수완료' then raise exception 'review permission denied' using errcode='42501'; end if;
 if st in ('제작완료','검수완료') and (coalesce(trim(body->>'topic'),'')='' or (coalesce(trim(body->>'result'),'')='' and coalesce(trim(body->>'note'),'')='')) then raise exception 'completion requires title and result or note'; end if;
elsif kind_id='publication' then
 if r='gemini' then raise exception 'publication report permission denied' using errcode='42501'; end if;
 if coalesce(body->>'youtube','')='' and coalesce(body->>'clip','')='' then raise exception 'publication URL required'; end if;
 if coalesce(body->>'youtube','')<>'' and (coalesce(ch->>'youtube','')='' or body->>'youtube' !~ '^https://') then raise exception 'invalid YouTube URL'; end if;
 if coalesce(body->>'clip','')<>'' and (coalesce(ch->>'clip','')='' or body->>'clip' !~ '^https://') then raise exception 'invalid Clip URL'; end if;
else raise exception 'invalid report kind';
end if;
insert into production_private.reports(task_date,channel,owner,kind,payload,actor) values(task_day,channel_id,owner_id,kind_id,body,auth.uid()) returning id into report_id;
return report_id;
end $$;

revoke all on function public.production_v4_me() from public,anon,authenticated;
revoke all on function public.production_v4_tasks(date,date) from public,anon,authenticated;
revoke all on function public.production_v4_get_config() from public,anon,authenticated;
revoke all on function public.production_v4_save_config(bigint,jsonb) from public,anon,authenticated;
revoke all on function public.production_v4_reports(date,date) from public,anon,authenticated;
revoke all on function public.production_v4_report(bigint,date,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.production_v4_me(),public.production_v4_tasks(date,date),public.production_v4_get_config(),public.production_v4_save_config(bigint,jsonb),public.production_v4_reports(date,date),public.production_v4_report(bigint,date,text,text,jsonb) to authenticated;
commit;
-- After authentication users are created, add approved user IDs and roles via an admin SQL session.
-- Seed config privately from the latest V3 configuration, then migrate validated reports.
-- Never grant anon access; never embed service_role credentials in a frontend.
-- Do not claim historical GitHub data is confidential: prior public commits may remain accessible.
