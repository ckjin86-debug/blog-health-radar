-- V4.3: private platform performance snapshots, weekly review and producer learning.
begin;
create table if not exists production_private.performance (
 id bigint generated always as identity primary key,
 channel text not null, platform text not null check(platform in ('youtube','clip')),
 video_key text not null check(length(video_key) between 1 and 300),
 video_url text not null, title text not null, published_on date,
 period_start date not null, period_end date not null,
 observed_on date not null default ((now() at time zone 'Asia/Seoul')::date),
 collected_at timestamptz not null default now(),
 metrics jsonb not null check(jsonb_typeof(metrics)='object'),
 source text not null check(source in ('youtube_studio','clip_creators')),
 actor uuid not null references auth.users(id),
 check(period_end>=period_start),
 unique(channel,platform,video_key,period_start,period_end,observed_on)
);
create table if not exists production_private.performance_reviews (
 id bigint generated always as identity primary key,
 channel text not null, week_start date not null,
 kind text not null check(kind in ('weekly','learning')),
 author_role text not null, body text not null check(length(body) between 1 and 15000),
 actor uuid not null references auth.users(id), created_at timestamptz not null default now(),
 check(extract(isodow from week_start)=1)
);
create index if not exists performance_period_idx on production_private.performance(channel,period_end desc,observed_on desc);
create index if not exists performance_reviews_week_idx on production_private.performance_reviews(channel,week_start desc);
alter table production_private.performance enable row level security;
alter table production_private.performance_reviews enable row level security;
revoke all on production_private.performance,production_private.performance_reviews from public,anon,authenticated;
create or replace function production_private.can_read_channel(r text,cid text) returns boolean
language sql stable security definer set search_path='' as $$
select coalesce(r='admin' or exists(
 select 1 from production_private.config cfg
 cross join lateral jsonb_array_elements(cfg.payload->'weekly') w
 where cfg.id and production_private.can_read(r,w->cid->>'owner')
 and not coalesce((w->cid->>'skip')::boolean,false)
),false)
$$;
revoke all on function production_private.can_read_channel(text,text) from public,anon,authenticated;
-- The admin may ingest actual measurements only. Repeating the same observation is idempotent.
create or replace function public.production_v4_save_performance(items jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare x jsonb; n integer:=0; cfg jsonb; cid text; p text; u text; k text; s date; e date; pub date; obs date; m jsonb;
begin
 if production_private.current_role() is distinct from 'admin' then raise exception 'access denied' using errcode='42501'; end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)>500 or octet_length(items::text)>1500000 then raise exception 'invalid batch'; end if;
 select payload into cfg from production_private.config where id;
 for x in select value from jsonb_array_elements(items) loop
  cid:=x->>'channel'; p:=x->>'platform'; u:=x->>'video_url'; k:=x->>'video_key'; m:=x->'metrics';
  s:=(x->>'period_start')::date; e:=(x->>'period_end')::date; pub:=nullif(x->>'published_on','')::date;
  obs:=(now() at time zone 'Asia/Seoul')::date;
  if not exists(select 1 from jsonb_array_elements(cfg->'channels') c where c->>'id'=cid and coalesce(c->>p,'')<>'')
   or p not in ('youtube','clip') or u is null
   or (p='youtube' and u !~ '^https://(www\\.youtube\\.com/(watch\\?v=|shorts/)|youtu\\.be/)')
   or (p='clip' and u !~ '^https://(clip\\.naver\\.com/|naver\\.me/)')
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
-- Return each snapshot with production attribution only if an actual reported URL matches.
create or replace function public.production_v4_performance(from_date date,to_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role(); result jsonb;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 if from_date is null or to_date is null or to_date<from_date or to_date-from_date>92 then raise exception 'invalid date range'; end if;
 select coalesce(jsonb_agg(to_jsonb(z) order by z.period_end desc,z.observed_on desc,z.channel,z.platform,z.video_key),'[]'::jsonb) into result
 from (
 select p.id,p.channel,p.platform,p.video_key,p.video_url,p.title,p.published_on,p.period_start,p.period_end,p.observed_on,p.collected_at,p.metrics,p.source,
  pr.owner as producer,pr.task_date,st.payload->>'article' as article
 from production_private.performance p
 left join lateral (select x.owner,x.task_date,x.id from production_private.reports x where x.channel=p.channel and x.kind='publication' and (x.payload->>p.platform)=p.video_url order by x.id desc limit 1) pr on true
 left join lateral (select x.payload from production_private.reports x where x.channel=p.channel and x.owner=pr.owner and x.task_date=pr.task_date and x.kind='stage' order by x.id desc limit 1) st on true
 where p.period_end between from_date and to_date and production_private.can_read_channel(r,p.channel)
 order by p.period_end desc,p.observed_on desc,p.id desc limit 10000
 ) z;
 return result;
end $$;
create or replace function public.production_v4_performance_reviews(from_date date,to_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role(); result jsonb;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 if from_date is null or to_date is null or to_date<from_date or to_date-from_date>92 then raise exception 'invalid date range'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'channel',x.channel,'week_start',x.week_start,'kind',x.kind,'author_role',x.author_role,'body',x.body,'created_at',x.created_at) order by x.week_start desc,x.id desc),'[]'::jsonb) into result
 from production_private.performance_reviews x where x.week_start between from_date and to_date and production_private.can_read_channel(r,x.channel);
 return result;
end $$;
create or replace function public.production_v4_save_performance_review(channel_id text,week_day date,kind_id text,body_text text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=production_private.current_role(); n bigint;
begin
 if r is null or not production_private.can_read_channel(r,channel_id) then raise exception 'access denied' using errcode='42501'; end if;
 if kind_id not in ('weekly','learning') or (kind_id='weekly' and r<>'admin') then raise exception 'access denied' using errcode='42501'; end if;
 if week_day is null or extract(isodow from week_day)<>1 or week_day>(now() at time zone 'Asia/Seoul')::date or length(trim(coalesce(body_text,''))) not between 1 and 15000
 or not exists(select 1 from production_private.config cfg cross join lateral jsonb_array_elements(cfg.payload->'channels') c where cfg.id and c->>'id'=channel_id)
 then raise exception 'invalid review'; end if;
 insert into production_private.performance_reviews(channel,week_start,kind,author_role,body,actor) values(channel_id,week_day,kind_id,r,trim(body_text),auth.uid()) returning id into n;
 return n;
end $$;
revoke all on function public.production_v4_save_performance(jsonb),public.production_v4_performance(date,date),public.production_v4_performance_reviews(date,date),public.production_v4_save_performance_review(text,date,text,text) from public,anon,authenticated;
grant execute on function public.production_v4_save_performance(jsonb),public.production_v4_performance(date,date),public.production_v4_performance_reviews(date,date),public.production_v4_save_performance_review(text,date,text,text) to authenticated;
commit;
