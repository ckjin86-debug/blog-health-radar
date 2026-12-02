-- V4 PD-led daily video review. Additive; no existing tables/functions/config changes.
begin;
create table production_private.video_pd_reports(
 id bigint generated always as identity primary key,
 production_date date not null, channel text not null, channel_name text not null,
 producer_role text not null, pd_role text not null, has_youtube boolean not null, has_clip boolean not null,
 config_version bigint not null, topic text not null, direction text not null, rationale text not null, improvement text not null,
 actor uuid not null references auth.users(id), created_at timestamptz not null default now(),
 unique(production_date,channel), check(has_youtube or has_clip)
);
create table production_private.video_pd_links(
 id bigint generated always as identity primary key, report_id bigint not null references production_private.video_pd_reports(id),
 platform text not null check(platform in ('youtube','clip')), state text not null check(state in ('posted','missing')),
 video_url text, published_date date, review_date date, note text not null,
 actor uuid not null references auth.users(id), created_at timestamptz not null default now(),
 unique(report_id,platform), unique(platform,video_url),
 check((state='posted' and video_url is not null and published_date is not null and review_date is not null)
 or (state='missing' and video_url is null and published_date is null and review_date is null))
);
create table production_private.video_pd_reviews(
 id bigint generated always as identity primary key, link_id bigint not null references production_private.video_pd_links(id),
 author_role text not null, actor uuid not null references auth.users(id),
 access_level text not null check(access_level in ('full','partial','unavailable')),
 observed text not null, opinion text not null, suggestion text not null, created_at timestamptz not null default now(),
 unique(link_id,author_role), unique(link_id,actor)
);
create table production_private.video_pd_decisions(
 id bigint generated always as identity primary key, review_id bigint not null references production_private.video_pd_reviews(id),
 decision text not null check(decision in ('accepted','partial','rejected','deferred','noted')),
 reason text not null, action_text text not null, author_role text not null, actor uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create table production_private.video_pd_applications(
 id bigint generated always as identity primary key, report_id bigint not null references production_private.video_pd_reports(id),
 decision_id bigint not null unique references production_private.video_pd_decisions(id),
 state text not null check(state in ('applied','not_applied')), detail text not null,
 actor_role text not null, actor uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table production_private.video_pd_link_events(
 id bigint generated always as identity primary key, link_id bigint not null references production_private.video_pd_links(id),
 old_value jsonb, new_value jsonb not null, actor uuid not null references auth.users(id), actor_role text not null, created_at timestamptz not null default now()
);
alter table production_private.video_pd_reports enable row level security;
alter table production_private.video_pd_links enable row level security;
alter table production_private.video_pd_reviews enable row level security;
alter table production_private.video_pd_decisions enable row level security;
alter table production_private.video_pd_applications enable row level security;
alter table production_private.video_pd_link_events enable row level security;
revoke all on production_private.video_pd_reports,production_private.video_pd_links,production_private.video_pd_reviews,production_private.video_pd_decisions,production_private.video_pd_applications,production_private.video_pd_link_events from public,anon,authenticated;
revoke all on sequence production_private.video_pd_reports_id_seq,production_private.video_pd_links_id_seq,production_private.video_pd_reviews_id_seq,production_private.video_pd_decisions_id_seq,production_private.video_pd_applications_id_seq,production_private.video_pd_link_events_id_seq from public,anon,authenticated;
create index video_pd_reports_channel_idx on production_private.video_pd_reports(channel,production_date desc);
create index video_pd_links_date_idx on production_private.video_pd_links(review_date);
create index video_pd_decisions_review_idx on production_private.video_pd_decisions(review_id,id desc);
create index video_pd_applications_report_idx on production_private.video_pd_applications(report_id);
create function production_private.video_pd_role() returns text language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role();
begin if r is null or auth.uid() is null then raise exception 'access denied' using errcode='42501'; end if; return r; end $$;
create function production_private.video_pd_text(t text,m integer) returns text language plpgsql immutable set search_path='' as $$
begin if t is null or t !~ '[^[:space:]]' or char_length(t)>m then raise exception 'required text missing or too long'; end if; return btrim(t); end $$;
create function production_private.video_pd_today() returns date language sql stable set search_path='' as $$
 select (statement_timestamp() at time zone 'Asia/Seoul')::date
$$;
create function production_private.video_pd_time() returns time language sql stable set search_path='' as $$
 select (statement_timestamp() at time zone 'Asia/Seoul')::time
$$;
-- Gemini is a delegated producer in existing V4; Instinct is the accountable PD.
create function production_private.video_pd_owner(p_owner text) returns text language sql immutable set search_path='' as $$
 select case when p_owner='gemini' then 'instinct' else p_owner end
$$;
create function production_private.video_pd_lock(p_channel text) returns void language sql set search_path='' as $$
 select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_channel,20261202))
$$;
-- Latest unconsumed accepted/partial actions for earlier reports on the same channel.
create function production_private.video_pd_pending(p_channel text,p_date date) returns table(decision_id bigint,review_id bigint,source_report_id bigint,platform text,action_text text,reason text)
language sql stable security definer set search_path='' as $$
 select d.id,v.id,r.id,l.platform,d.action_text,d.reason
 from production_private.video_pd_reports r
 join production_private.video_pd_links l on l.report_id=r.id
 join production_private.video_pd_reviews v on v.link_id=l.id
 join lateral (select x.* from production_private.video_pd_decisions x where x.review_id=v.id order by x.id desc limit 1) d on true
 where r.channel=p_channel and r.production_date<p_date and d.decision in ('accepted','partial')
 and not exists(select 1 from production_private.video_pd_applications a where a.decision_id=d.id)
$$;
-- Save a completed daily report; accepted changes must be accounted for, not silently dropped.
create function public.production_v4_video_pd_report(p_version bigint,p_date date,p_channel text,p_topic text,p_direction text,p_reason text,p_improvement text,p_applications jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=production_private.video_pd_role(); cfg production_private.config%rowtype; a jsonb; ch jsonb; own text; pd text; n bigint; item record; obj jsonb; k text;
begin
 if p_date is null or p_date<>production_private.video_pd_today() or production_private.video_pd_time()<time '08:00' then raise exception 'today after 08:00 KST required'; end if;
 if p_channel is null then raise exception 'channel required'; end if;
 select * into cfg from production_private.config where id for share;
 if not found or cfg.version is distinct from p_version then raise exception 'configuration changed; reload'; end if;
 a:=production_private.assigned(cfg.payload,p_date,p_channel);
 select value into ch from jsonb_array_elements(cfg.payload->'channels') where value->>'id'=p_channel;
 own:=a->>'owner'; pd:=production_private.video_pd_owner(own);
 if a is null or ch is null or own is null or coalesce((a->>'skip')::boolean,false) or r is distinct from pd or r='admin' then raise exception 'assigned PD required' using errcode='42501'; end if;
 if coalesce(ch->>'youtube','')='' and coalesce(ch->>'clip','')='' then raise exception 'no video platform'; end if;
 perform production_private.video_pd_lock(p_channel);
 if exists(select 1 from production_private.video_pd_reports x join production_private.video_pd_links l on l.report_id=x.id join production_private.video_pd_reviews v on v.link_id=l.id where x.channel=p_channel and x.production_date<p_date and l.review_date<=p_date and not exists(select 1 from production_private.video_pd_decisions d where d.review_id=v.id)) then raise exception 'previous PD decisions outstanding for this channel'; end if;
 if jsonb_typeof(p_applications) is distinct from 'object' then raise exception 'application object required'; end if;
 for k in select jsonb_object_keys(p_applications) loop
  if not exists(select 1 from production_private.video_pd_pending(p_channel,p_date) x where x.decision_id::text=k) then raise exception 'invalid application decision %',k; end if;
 end loop;
 for item in select * from production_private.video_pd_pending(p_channel,p_date) loop
  obj:=p_applications->item.decision_id::text;
  if jsonb_typeof(obj) is distinct from 'object' or coalesce(obj->>'state','') not in ('applied','not_applied') then raise exception 'record accepted action %',item.decision_id; end if;
  perform production_private.video_pd_text(obj->>'detail',6000);
 end loop;
 insert into production_private.video_pd_reports(production_date,channel,channel_name,producer_role,pd_role,has_youtube,has_clip,config_version,topic,direction,rationale,improvement,actor)
 values(p_date,p_channel,coalesce(nullif(ch->>'name',''),p_channel),own,pd,coalesce(ch->>'youtube','')<>'',coalesce(ch->>'clip','')<>'',cfg.version,production_private.video_pd_text(p_topic,500),production_private.video_pd_text(p_direction,8000),production_private.video_pd_text(p_reason,8000),production_private.video_pd_text(p_improvement,8000),auth.uid()) returning id into n;
 for item in select * from production_private.video_pd_pending(p_channel,p_date) loop
  obj:=p_applications->item.decision_id::text;
  insert into production_private.video_pd_applications(report_id,decision_id,state,detail,actor_role,actor)
  values(n,item.decision_id,obj->>'state',production_private.video_pd_text(obj->>'detail',6000),r,auth.uid());
 end loop;
 return n;
end $$;
-- Publication is reported by the PD of the original production report, from 06:00 D+1.
-- Late links after 07:00 enter the following morning review queue. Already reviewed links are locked.
create function public.production_v4_video_pd_link(p_id bigint,p_platform text,p_state text,p_url text,p_published date,p_note text)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=production_private.video_pd_role(); x production_private.video_pd_reports%rowtype; oldrow production_private.video_pd_links%rowtype; newrow production_private.video_pd_links%rowtype; rd date; n bigint; d date:=production_private.video_pd_today(); t time:=production_private.video_pd_time();
begin
 select * into x from production_private.video_pd_reports where id=p_id for update;
 if not found or r is distinct from x.pd_role then raise exception 'original assigned PD required' using errcode='42501'; end if;
 if d<x.production_date+1 or t<time '06:00' then raise exception '06:00 KST next day or later required'; end if;
 if p_platform is null or p_platform not in ('youtube','clip') or (p_platform='youtube' and not x.has_youtube) or (p_platform='clip' and not x.has_clip) then raise exception 'unsupported platform'; end if;
 p_note:=production_private.video_pd_text(p_note,6000);
 if p_state='posted' then
  if p_url is null or char_length(p_url)>2000 or p_url ~ '[[:space:]]' or p_published is null or p_published<x.production_date or p_published>d then raise exception 'actual URL and publication date required'; end if;
  if p_platform='youtube' and p_url !~ '^https://((www[.]|m[.])?youtube[.]com/(shorts/[A-Za-z0-9_-]+|watch[?]v=[A-Za-z0-9_-]+|live/[A-Za-z0-9_-]+)|youtu[.]be/[A-Za-z0-9_-]+)([?&#/].*)?$' then raise exception 'direct YouTube video URL required'; end if;
  if p_platform='clip' and p_url !~ '^https://((([A-Za-z0-9-]+[.])*naver[.]com|naver[.]me)/[^[:space:]]+)$' then raise exception 'Naver Clip URL required'; end if;
  rd:=case when t<time '07:00' then d else d+1 end;
 elsif p_state='missing' then
  if p_url is not null or p_published is not null then raise exception 'missing requires no URL/date'; end if;
  rd:=null;
 else raise exception 'invalid link state'; end if;
 select * into oldrow from production_private.video_pd_links where report_id=p_id and platform=p_platform for update;
 if oldrow.id is not null and exists(select 1 from production_private.video_pd_reviews where link_id=oldrow.id) then raise exception 'reviewed link is locked'; end if;
 if oldrow.id is not null and oldrow.state='posted' and p_state='posted' and oldrow.video_url=p_url and oldrow.published_date=p_published and oldrow.review_date>=d then rd:=oldrow.review_date; end if;
 insert into production_private.video_pd_links(report_id,platform,state,video_url,published_date,review_date,note,actor)
 values(p_id,p_platform,p_state,p_url,p_published,rd,p_note,auth.uid())
 on conflict(report_id,platform) do update set state=excluded.state,video_url=excluded.video_url,published_date=excluded.published_date,review_date=excluded.review_date,note=excluded.note,actor=excluded.actor,created_at=now()
 returning * into newrow;
 insert into production_private.video_pd_link_events(link_id,old_value,new_value,actor,actor_role) values(newrow.id,case when oldrow.id is not null then to_jsonb(oldrow)-'actor' end,to_jsonb(newrow)-'actor',auth.uid(),r);
 return newrow.id;
end $$;
create function public.production_v4_video_pd_review(p_link bigint,p_access text,p_observed text,p_opinion text,p_suggestion text)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=production_private.video_pd_role(); l production_private.video_pd_links%rowtype; x production_private.video_pd_reports%rowtype; n bigint; report_id bigint;
begin
 if r='admin' then raise exception 'AI reviewer required' using errcode='42501'; end if;
 select v.report_id into report_id from production_private.video_pd_links v where v.id=p_link;
 if not found then raise exception 'link missing'; end if;
 select * into x from production_private.video_pd_reports where id=report_id;
 if not found then raise exception 'report missing'; end if;
 perform production_private.video_pd_lock(x.channel);
 select * into x from production_private.video_pd_reports where id=report_id for update;
 select * into l from production_private.video_pd_links where id=p_link for update;
 if r in (x.pd_role,x.producer_role) then raise exception 'other AI reviewer required' using errcode='42501'; end if;
 if l.state<>'posted' or l.review_date is distinct from production_private.video_pd_today() or (clock_timestamp() at time zone 'Asia/Seoul')::time<time '07:00' or (clock_timestamp() at time zone 'Asia/Seoul')::time>=time '08:00' then raise exception 'posted video review window 07:00-08:00 KST required'; end if;
 if p_access is null or p_access not in ('full','partial','unavailable') then raise exception 'access level required'; end if;
 insert into production_private.video_pd_reviews(link_id,author_role,actor,access_level,observed,opinion,suggestion)
 values(p_link,r,auth.uid(),p_access,production_private.video_pd_text(p_observed,6000),production_private.video_pd_text(p_opinion,8000),production_private.video_pd_text(p_suggestion,8000)) returning id into n;
 return n;
end $$;
-- Decisions are append-only. A decision already accounted for in later production cannot be rewritten.
create function public.production_v4_video_pd_decide(p_review bigint,p_decision text,p_reason text,p_action text)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=production_private.video_pd_role(); v production_private.video_pd_reviews%rowtype; l production_private.video_pd_links%rowtype; x production_private.video_pd_reports%rowtype; last_id bigint; n bigint;
begin
 select * into v from production_private.video_pd_reviews where id=p_review;
 if not found then raise exception 'review missing'; end if;
 select * into l from production_private.video_pd_links where id=v.link_id;
 select * into x from production_private.video_pd_reports where id=l.report_id;
 if r is distinct from x.pd_role then raise exception 'original assigned PD required' using errcode='42501'; end if;
 if production_private.video_pd_today()<l.review_date or (production_private.video_pd_today()=l.review_date and production_private.video_pd_time()<time '08:00') then raise exception 'decisions open 08:00 KST'; end if;
 perform production_private.video_pd_lock(x.channel);
 select d.id into last_id from production_private.video_pd_decisions d where d.review_id=p_review order by d.id desc limit 1;
 if exists(select 1 from production_private.video_pd_applications where decision_id=last_id) then raise exception 'decision already applied/accounted; use new review'; end if;
 if p_decision is null or p_decision not in ('accepted','partial','rejected','deferred','noted') then raise exception 'invalid decision'; end if;
 if p_decision in ('accepted','partial') then p_action:=production_private.video_pd_text(p_action,8000);
 else if char_length(coalesce(p_action,''))>8000 then raise exception 'action too long'; end if; p_action:=coalesce(p_action,''); end if;
 insert into production_private.video_pd_decisions(review_id,decision,reason,action_text,author_role,actor)
 values(p_review,p_decision,production_private.video_pd_text(p_reason,8000),p_action,r,auth.uid()) returning id into n;
 return n;
end $$;
-- Shared review view exposes only new video review records and limited assignment metadata, not private instructions/config.
create function public.production_v4_video_pd_list(p_date date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.video_pd_role(); cfg production_private.config%rowtype; d date:=production_private.video_pd_today(); assignments jsonb; result jsonb;
begin
 if p_date is null or p_date>d or p_date<d-366 then raise exception 'date range invalid'; end if;
 select * into cfg from production_private.config where id;
 if not found then raise exception 'configuration unavailable'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('channel',ch->>'id','name',ch->>'name','producer_role',a->>'owner','pd_role',production_private.video_pd_owner(a->>'owner'),'youtube',coalesce(ch->>'youtube','')<>'','clip',coalesce(ch->>'clip','')<>'',
 'existing_topic',case when r=production_private.video_pd_owner(a->>'owner') then (select nullif(y.payload->>'topic','') from production_private.reports y where y.task_date=p_date and y.channel=ch->>'id' and y.owner=a->>'owner' and y.kind='stage' and coalesce(y.payload->>'topic','')<>'' order by y.id desc limit 1) end,
 'outstanding_reviews',(select count(*) from production_private.video_pd_reports xr join production_private.video_pd_links xl on xl.report_id=xr.id join production_private.video_pd_reviews xv on xv.link_id=xl.id where xr.channel=ch->>'id' and xr.production_date<p_date and xl.review_date<=p_date and not exists(select 1 from production_private.video_pd_decisions xd where xd.review_id=xv.id)),
 'pending',coalesce((select jsonb_agg(to_jsonb(p) order by p.decision_id) from production_private.video_pd_pending(ch->>'id',p_date) p),'[]'::jsonb)) order by ch->>'id'),'[]'::jsonb) into assignments
 from jsonb_array_elements(cfg.payload->'channels') ch cross join lateral (select production_private.assigned(cfg.payload,p_date,ch->>'id') a) x
 where a is not null and a->>'owner' is not null and not coalesce((a->>'skip')::boolean,false) and (coalesce(ch->>'youtube','')<>'' or coalesce(ch->>'clip','')<>'');
 select coalesce(jsonb_agg(to_jsonb(q)-'actor' order by q.production_date desc,q.id desc),'[]'::jsonb) into result from (
 select x.*,
 coalesce((select jsonb_agg(to_jsonb(l)-'actor'||jsonb_build_object(
 'reviews',coalesce((select jsonb_agg(to_jsonb(v)-'actor'||jsonb_build_object('decisions',coalesce((select jsonb_agg(to_jsonb(z)-'actor'||jsonb_build_object('application',(select jsonb_build_object('report_id',a.report_id,'state',a.state,'detail',a.detail,'created_at',a.created_at) from production_private.video_pd_applications a where a.decision_id=z.id)) order by z.id) from production_private.video_pd_decisions z where z.review_id=v.id),'[]'::jsonb)) order by v.id) from production_private.video_pd_reviews v where v.link_id=l.id),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(to_jsonb(e)-'actor' order by e.id) from production_private.video_pd_link_events e where e.link_id=l.id),'[]'::jsonb)) order by l.platform) from production_private.video_pd_links l where l.report_id=x.id),'[]'::jsonb) links,
 coalesce((select jsonb_agg(to_jsonb(a)-'actor' order by a.id) from production_private.video_pd_applications a where a.report_id=x.id),'[]'::jsonb) applications
 from production_private.video_pd_reports x
 where x.production_date between p_date-1 and p_date
 or exists(select 1 from production_private.video_pd_links l where l.report_id=x.id and l.review_date=p_date)
 or (p_date=d and (exists(select 1 from production_private.video_pd_links l join production_private.video_pd_reviews v on v.link_id=l.id where l.report_id=x.id and not exists(select 1 from production_private.video_pd_decisions z where z.review_id=v.id)) or (x.pd_role=r and x.production_date>=d-7 and ((select count(*) from production_private.video_pd_links l where l.report_id=x.id and l.state='posted')<(x.has_youtube::int+x.has_clip::int)))))
 order by x.production_date desc,x.id desc limit 100) q;
 return jsonb_build_object('role',r,'today',d,'time',production_private.video_pd_time(),'date',p_date,'config_version',cfg.version,'reviewer_roles',coalesce((select jsonb_agg(m.role order by m.role) from (select distinct role from production_private.members where enabled and role<>'admin') m),'[]'::jsonb),'assignments',assignments,'reports',result);
end $$;
revoke all on function production_private.video_pd_role(),production_private.video_pd_text(text,integer),production_private.video_pd_today(),production_private.video_pd_time(),production_private.video_pd_owner(text),production_private.video_pd_lock(text),production_private.video_pd_pending(text,date) from public,anon,authenticated;
revoke all on function public.production_v4_video_pd_report(bigint,date,text,text,text,text,text,jsonb),public.production_v4_video_pd_link(bigint,text,text,text,date,text),public.production_v4_video_pd_review(bigint,text,text,text,text),public.production_v4_video_pd_decide(bigint,text,text,text),public.production_v4_video_pd_list(date) from public,anon,authenticated;
grant execute on function public.production_v4_video_pd_report(bigint,date,text,text,text,text,text,jsonb),public.production_v4_video_pd_link(bigint,text,text,text,date,text),public.production_v4_video_pd_review(bigint,text,text,text,text),public.production_v4_video_pd_decide(bigint,text,text,text),public.production_v4_video_pd_list(date) to authenticated;
commit;
