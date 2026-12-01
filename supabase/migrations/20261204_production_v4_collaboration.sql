-- V4.7 separate Clip/cardnews deliverables and peer feedback with decision audit.
begin;
alter table production_private.reports drop constraint if exists reports_kind_check;
alter table production_private.reports add constraint reports_kind_check check(kind in ('stage','instruction','publication','deliverable'));
create or replace function public.production_v4_save_deliverables(expected_version bigint,task_day date,channel_id text,clip_done boolean,cardnews_done boolean,result_text text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=production_private.current_role(); cfg production_private.config%rowtype; a jsonb; c jsonb; own text; n bigint;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 select * into cfg from production_private.config where id for share;
 if cfg.version is distinct from expected_version then raise exception 'configuration changed; reload'; end if;
 if task_day is null or task_day>(now() at time zone 'Asia/Seoul')::date then raise exception 'invalid date'; end if;
 a:=production_private.assigned(cfg.payload,task_day,channel_id); own:=a->>'owner';
 select value into c from jsonb_array_elements(cfg.payload->'channels') where value->>'id'=channel_id;
 if a is null or c is null or coalesce((a->>'skip')::boolean,false) or not production_private.can_read(r,own) then raise exception 'not assigned' using errcode='42501'; end if;
 if coalesce(c->>'clip','')='' or clip_done is null or cardnews_done is null or (cardnews_done and own not in ('pickle','instinct','gemini')) then raise exception 'invalid deliverable'; end if;
 if length(coalesce(result_text,''))>6000 or ((clip_done or cardnews_done) and length(trim(coalesce(result_text,'')))=0) then raise exception 'completion requires result or evidence'; end if;
 insert into production_private.reports(task_date,channel,owner,kind,payload,actor)
 values(task_day,channel_id,own,'deliverable',jsonb_build_object('clip_done',clip_done,'cardnews_done',cardnews_done,'result',trim(coalesce(result_text,''))),auth.uid()) returning id into n;
 return n;
end $$;
create table if not exists production_private.peer_feedback(
 id bigint generated always as identity primary key,
 report_id bigint references production_private.reports(id) on delete restrict,
 review_id bigint references production_private.performance_reviews(id) on delete restrict,
 author_role text not null, actor uuid not null references auth.users(id),
 category text not null check(category in ('suggestion','question','evidence','good')),
 body text not null check(length(trim(body)) between 1 and 4000),
 created_at timestamptz not null default now(),
 check(num_nonnulls(report_id,review_id)=1)
);
create table if not exists production_private.peer_decisions(
 id bigint generated always as identity primary key,
 feedback_id bigint not null references production_private.peer_feedback(id) on delete restrict,
 decision text not null check(decision in ('accepted','deferred','rejected','implemented')),
 reason text not null check(length(trim(reason)) between 1 and 4000),
 action_text text not null default '' check(length(action_text)<=4000),
 author_role text not null, actor uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists peer_report_idx on production_private.peer_feedback(report_id);
create index if not exists peer_review_idx on production_private.peer_feedback(review_id);
create index if not exists peer_decision_idx on production_private.peer_decisions(feedback_id,id desc);
alter table production_private.peer_feedback enable row level security;
alter table production_private.peer_decisions enable row level security;
revoke all on production_private.peer_feedback,production_private.peer_decisions from public,anon,authenticated;
create or replace function public.production_v4_add_feedback(target_type text,target_id bigint,category_id text,body_text text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=production_private.current_role(); n bigint; target_actor uuid;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 if target_type='report' then select actor into target_actor from production_private.reports where id=target_id;
 elsif target_type='review' then select actor into target_actor from production_private.performance_reviews where id=target_id;
 else raise exception 'invalid target'; end if;
 if target_actor is null then raise exception 'target missing'; end if;
 if target_actor=auth.uid() then raise exception 'use own report or learning record instead of self feedback'; end if;
 if category_id is null or category_id not in ('suggestion','question','evidence','good') or length(trim(coalesce(body_text,''))) not between 1 and 4000 then raise exception 'invalid feedback'; end if;
 insert into production_private.peer_feedback(report_id,review_id,author_role,actor,category,body)
 values(case when target_type='report' then target_id end,case when target_type='review' then target_id end,r,auth.uid(),category_id,trim(body_text)) returning id into n;
 return n;
end $$;
create or replace function public.production_v4_decide_feedback(feedback_id bigint,decision_id text,reason_text text,action_text text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=production_private.current_role(); f production_private.peer_feedback%rowtype; own text; latest text; n bigint;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 select * into f from production_private.peer_feedback where id=feedback_id for update;
 if not found then raise exception 'feedback missing'; end if;
 if f.report_id is not null then
  select owner into own from production_private.reports where id=f.report_id;
  if not production_private.can_read(r,own) then raise exception 'only responsible owner or supervisor may decide' using errcode='42501'; end if;
 else
  select author_role into own from production_private.performance_reviews where id=f.review_id;
  if r<>'admin' and r is distinct from own then raise exception 'only review author may decide' using errcode='42501'; end if;
 end if;
 if decision_id is null or decision_id not in ('accepted','deferred','rejected','implemented') or length(trim(coalesce(reason_text,''))) not between 1 and 4000 or length(coalesce(action_text,''))>4000 or (decision_id in ('accepted','implemented') and length(trim(coalesce(action_text,'')))=0) then raise exception 'decision requires reason and accepted/implemented action'; end if;
 select d.decision into latest from production_private.peer_decisions d where d.feedback_id=f.id order by d.id desc limit 1;
 if decision_id='implemented' and latest is distinct from 'accepted' then raise exception 'accept before marking implemented'; end if;
 insert into production_private.peer_decisions(feedback_id,decision,reason,action_text,author_role,actor)
 values(f.id,decision_id,trim(reason_text),trim(coalesce(action_text,'')),r,auth.uid()) returning id into n;
 return n;
end $$;
create or replace function public.production_v4_feedback(from_date date,to_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role(); result jsonb;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 if from_date is null or to_date is null or to_date<from_date or to_date-from_date>92 then raise exception 'invalid date range'; end if;
 select coalesce(jsonb_agg(to_jsonb(z) order by z.created_at desc,z.id desc),'[]'::jsonb) into result from (
 select f.id,case when f.report_id is not null then 'report' else 'review' end as target_type,coalesce(f.report_id,f.review_id) as target_id,
 coalesce(p.channel,v.channel) as channel,coalesce(p.owner,v.author_role) as target_owner,coalesce(p.task_date,v.week_start) as target_date,
 case when p.id is not null then coalesce(nullif(p.payload->>'topic',''),nullif(p.payload->>'result',''),p.kind) else left(v.body,160) end as target_title,
 f.author_role,f.category,f.body,f.created_at,coalesce(d.decision,'pending') as status,
 coalesce(h.history,'[]'::jsonb) as history,
 case when p.id is not null then production_private.can_read(r,p.owner) else r='admin' or r=v.author_role end as can_decide
 from production_private.peer_feedback f
 left join production_private.reports p on p.id=f.report_id
 left join production_private.performance_reviews v on v.id=f.review_id
 left join lateral (select x.decision from production_private.peer_decisions x where x.feedback_id=f.id order by x.id desc limit 1) d on true
 left join lateral (select jsonb_agg(jsonb_build_object('decision',x.decision,'reason',x.reason,'action',x.action_text,'author_role',x.author_role,'created_at',x.created_at) order by x.id) as history from production_private.peer_decisions x where x.feedback_id=f.id) h on true
 where coalesce(p.task_date,v.week_start) between from_date and to_date
 order by f.id desc limit 3000) z;
 return result;
end $$;
revoke all on function public.production_v4_save_deliverables(bigint,date,text,boolean,boolean,text),public.production_v4_add_feedback(text,bigint,text,text),public.production_v4_decide_feedback(bigint,text,text,text),public.production_v4_feedback(date,date) from public,anon,authenticated;
grant execute on function public.production_v4_save_deliverables(bigint,date,text,boolean,boolean,text),public.production_v4_add_feedback(text,bigint,text,text),public.production_v4_decide_feedback(bigint,text,text,text),public.production_v4_feedback(date,date) to authenticated;
commit;
