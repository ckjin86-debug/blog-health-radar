-- V4.5: separate delegated collector capability from production and analysis roles.
-- Apply only after 20261201_production_v4_performance.sql.
begin;
create table if not exists production_private.performance_collectors (
 user_id uuid primary key references production_private.members(user_id) on delete cascade,
 enabled boolean not null default true,
 granted_at timestamptz not null default now()
);
alter table production_private.performance_collectors enable row level security;
revoke all on production_private.performance_collectors from public,anon,authenticated;
-- Grant only the existing enabled Muse account; no administrator promotion.
do $$
declare target uuid; count_targets integer;
begin
 select count(*) into count_targets from production_private.members where role='muse' and enabled;
 if count_targets<>1 then raise exception 'Expected exactly one enabled Muse member, got %',count_targets; end if;
 select user_id into target from production_private.members where role='muse' and enabled;
 insert into production_private.performance_collectors(user_id,enabled) values(target,true)
 on conflict(user_id) do update set enabled=true;
end $$;
create or replace function production_private.can_collect_performance() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(production_private.current_role()='admin' or exists(
 select 1 from production_private.performance_collectors c
 join production_private.members m on m.user_id=c.user_id
 where c.user_id=auth.uid() and c.enabled and m.enabled and m.role='muse'),false)
$$;
revoke all on function production_private.can_collect_performance() from public,anon,authenticated;
create or replace function public.production_v4_me() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role(); begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 return jsonb_build_object('role',r,'user_id',auth.uid(),'performance_collector',production_private.can_collect_performance());
end $$;
create or replace function public.production_v4_save_performance(items jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare x jsonb; n integer:=0; cfg jsonb; cid text; p text; u text; k text; s date; e date; pub date; obs date; m jsonb;
begin
 if not production_private.can_collect_performance() then raise exception 'access denied' using errcode='42501'; end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)>500 or octet_length(items::text)>1500000 then raise exception 'invalid batch'; end if;
 select payload into cfg from production_private.config where id;
 for x in select value from jsonb_array_elements(items) loop
  cid:=x->>'channel'; p:=x->>'platform'; u:=x->>'video_url'; k:=x->>'video_key'; m:=x->'metrics';
  s:=(x->>'period_start')::date; e:=(x->>'period_end')::date; pub:=nullif(x->>'published_on','')::date;
  obs:=(now() at time zone 'Asia/Seoul')::date;
  if not exists(select 1 from jsonb_array_elements(cfg->'channels') c where c->>'id'=cid and coalesce(c->>p,'')<>'')
   or p not in ('youtube','clip') or u is null
   or (p='youtube' and u !~ '^https://(www[.]youtube[.]com/(watch[?]v=|shorts/)|youtu[.]be/)')
   or (p='clip' and u !~ '^https://(clip[.]naver[.]com/|naver[.]me/)')
   or k is null or length(k) not between 1 and 300 or coalesce(length(x->>'title'),0) not between 1 and 1000
   or s is null or e is null or e<s or e>obs or (pub is not null and pub>obs)
   or jsonb_typeof(m) is distinct from 'object' or octet_length(m::text)>30000
   or (p='youtube' and x->>'source' is distinct from 'youtube_studio')
   or (p='clip' and x->>'source' is distinct from 'clip_creators')
  then raise exception 'invalid performance item: % / %',cid,k; end if;
  insert into production_private.performance(channel,platform,video_key,video_url,title,published_on,period_start,period_end,observed_on,metrics,source,actor)
  values(cid,p,k,u,x->>'title',pub,s,e,obs,m,x->>'source',auth.uid())
  on conflict(channel,platform,video_key,period_start,period_end,observed_on) do update
  set video_url=excluded.video_url,title=excluded.title,published_on=excluded.published_on,metrics=excluded.metrics,source=excluded.source,actor=excluded.actor,collected_at=now();
  n:=n+1;
 end loop;
 return n;
end $$;

create or replace function public.production_v4_performance(from_date date,to_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role(); result jsonb;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 if from_date is null or to_date is null or to_date<from_date or to_date-from_date>92 then raise exception 'invalid date range'; end if;
 select coalesce(jsonb_agg(to_jsonb(z) order by z.period_end desc,z.observed_on desc,z.channel,z.platform,z.video_key),'[]'::jsonb) into result
 from (
 select p.id,p.channel,p.platform,p.video_key,p.video_url,p.title,p.published_on,p.period_start,p.period_end,p.observed_on,p.collected_at,p.metrics,p.source,
  case when production_private.can_read_channel(r,p.channel) then pr.owner end as producer,case when production_private.can_read_channel(r,p.channel) then pr.task_date end as task_date,case when production_private.can_read_channel(r,p.channel) then st.payload->>'article' end as article
 from production_private.performance p
 left join lateral (select x.owner,x.task_date,x.id from production_private.reports x where x.channel=p.channel and x.kind='publication' and (x.payload->>p.platform)=p.video_url order by x.id desc limit 1) pr on true
 left join lateral (select x.payload from production_private.reports x where x.channel=p.channel and x.owner=pr.owner and x.task_date=pr.task_date and x.kind='stage' order by x.id desc limit 1) st on true
 where p.period_end between from_date and to_date and (production_private.can_read_channel(r,p.channel) or production_private.can_collect_performance())
 order by p.period_end desc,p.observed_on desc,p.id desc limit 10000
 ) z;
 return result;
end $$;

-- Existing review read/write, configuration and production RPCs are unchanged.
-- Revoke Muse capability by setting enabled=false on her row in performance_collectors.
revoke all on function public.production_v4_me(),public.production_v4_save_performance(jsonb),public.production_v4_performance(date,date) from public,anon,authenticated;
grant execute on function public.production_v4_me(),public.production_v4_save_performance(jsonb),public.production_v4_performance(date,date) to authenticated;
commit;
