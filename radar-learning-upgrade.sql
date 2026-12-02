-- Additive learning management. Run AFTER radar-topic-vote-upgrade.sql; one-time migration.
begin;
create table radar_meeting_private.learning_daily(
 work_date date primary key references radar_meeting_private.topic_vote_sessions(session_date),
 author_id uuid not null, author_role text not null,
 synthesis jsonb not null, source_snapshot jsonb not null, created_at timestamptz not null default now()
);
create table radar_meeting_private.learning_tasks(
 id bigint generated always as identity primary key,
 work_date date not null references radar_meeting_private.learning_daily(work_date),
 blog_id text not null check(blog_id in ('all','day_of_mylife','in2man','bbinvest_','ckjin86','within718','leejian-')),
 title text not null, kind text not null check(kind in ('immediate','experiment','structural')),
 owner_role text not null check(owner_role in ('pickle','instinct','keyring','que','muse')),
 author_id uuid not null, author_role text not null,
 change_plan text not null, baseline text not null, metric text not null, success_rule text not null,
 trial_days integer not null check(trial_days in (0,7,14,30)),
 source_posts bigint[] not null default '{}', predecessor_id bigint references radar_meeting_private.learning_tasks(id),
 status text not null default 'proposed' check(status in ('proposed','active','verifying','adopted','revised','rejected')),
 approved_at timestamptz, started_at timestamptz, verified_at timestamptz,
 outcome text check(outcome in ('positive','mixed','negative','insufficient')),
 verification text, decision text, decided_at timestamptz,
 created_at timestamptz not null default now()
);
create table radar_meeting_private.learning_applications(
 id bigint generated always as identity primary key,
 task_id bigint not null references radar_meeting_private.learning_tasks(id),
 production_date date not null, planned_publication_date date not null,
 blog_id text not null check(blog_id in ('day_of_mylife','in2man','bbinvest_','ckjin86','within718','leejian-')),
 article_title text not null, article_url text, applied_detail text not null,
 author_id uuid not null, author_role text not null, created_at timestamptz not null default now(),
 actual_publication_date date, actual_url text, checked_at timestamptz, checked_by uuid,
 check(planned_publication_date=production_date+1),
 unique(task_id,production_date,blog_id,article_title)
);
create table radar_meeting_private.learning_events(
 id bigint generated always as identity primary key, task_id bigint not null references radar_meeting_private.learning_tasks(id),
 event text not null, from_status text, to_status text, detail text not null,
 actor_id uuid not null, actor_role text not null, created_at timestamptz not null default now()
);
create table radar_meeting_private.learning_weeks(
 week_end date primary key check(extract(isodow from week_end)=7),
 report text not null, report_snapshot jsonb not null, reporter_id uuid not null, reported_at timestamptz not null default now(),
 synthesis text, synthesis_id uuid, synthesized_at timestamptz
);
create table radar_meeting_private.learning_week_opinions(
 week_end date not null references radar_meeting_private.learning_weeks(week_end),
 actor_role text not null, actor_id uuid not null, opinion text not null, created_at timestamptz not null default now(),
 primary key(week_end,actor_role), unique(week_end,actor_id)
);
create table radar_meeting_private.learning_receipts(
 item_type text not null check(item_type in ('task','week')),
 item_key text not null, actor_role text not null, actor_id uuid not null,
 reflection text not null, created_at timestamptz not null default now(),
 primary key(item_type,item_key,actor_role), unique(item_type,item_key,actor_id)
);
alter table radar_meeting_private.learning_daily enable row level security;
alter table radar_meeting_private.learning_tasks enable row level security;
alter table radar_meeting_private.learning_applications enable row level security;
alter table radar_meeting_private.learning_events enable row level security;
alter table radar_meeting_private.learning_weeks enable row level security;
alter table radar_meeting_private.learning_week_opinions enable row level security;
alter table radar_meeting_private.learning_receipts enable row level security;
revoke all on radar_meeting_private.learning_daily,radar_meeting_private.learning_tasks,radar_meeting_private.learning_applications,radar_meeting_private.learning_events,radar_meeting_private.learning_weeks,radar_meeting_private.learning_week_opinions,radar_meeting_private.learning_receipts from public,anon,authenticated;
revoke all on sequence radar_meeting_private.learning_tasks_id_seq,radar_meeting_private.learning_applications_id_seq,radar_meeting_private.learning_events_id_seq from public,anon,authenticated;
create index learning_tasks_status_idx on radar_meeting_private.learning_tasks(status,work_date);
create index learning_apps_task_idx on radar_meeting_private.learning_applications(task_id,planned_publication_date);
create index learning_events_task_idx on radar_meeting_private.learning_events(task_id,id);
create function radar_meeting_private.learning_today() returns date language sql stable set search_path='' as $$ select (statement_timestamp() at time zone 'Asia/Seoul')::date $$;
create function radar_meeting_private.learning_text(p_text text,p_max integer) returns text
language plpgsql immutable set search_path='' as $$
begin
 if p_text is null or p_text !~ '[^[:space:]]' or char_length(p_text)>p_max then raise exception 'required text missing or too long'; end if;
 return btrim(p_text);
end $$;
create function radar_meeting_private.learning_event(p_id bigint,p_event text,p_from text,p_to text,p_detail text,p_role text)
returns void language sql security definer set search_path='' as $$
 insert into radar_meeting_private.learning_events(task_id,event,from_status,to_status,detail,actor_id,actor_role) values(p_id,p_event,p_from,p_to,p_detail,auth.uid(),p_role)
$$;
-- Capture ALL independent contributions, not just winning proposals. No client-authored source attribution.
create function public.radar_learning_daily(p_date date,p_synthesis jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); b text; src jsonb; day_status text;
begin
 if r not in ('instinct','admin') then raise exception 'synthesis owner required' using errcode='42501'; end if;
 if p_date is null or p_date<>radar_meeting_private.learning_today() or (statement_timestamp() at time zone 'Asia/Seoul')::time<time '09:00' then raise exception 'today after 09:00 KST required'; end if;
 select status into day_status from radar_meeting_private.topic_vote_sessions where session_date=p_date for update;
 if day_status is distinct from 'finalized' then raise exception 'finalize topics first'; end if;
 if jsonb_typeof(p_synthesis) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_synthesis))<>6 then raise exception 'six blog synthesis required'; end if;
 foreach b in array radar_meeting_private.topic_blogs() loop
  if jsonb_typeof(p_synthesis->b) is distinct from 'object' then raise exception 'missing blog synthesis %',b; end if;
  perform radar_meeting_private.learning_text(p_synthesis->b->>'common',10000);
  perform radar_meeting_private.learning_text(p_synthesis->b->>'conflicts',10000);
  perform radar_meeting_private.learning_text(p_synthesis->b->>'action',10000);
  perform radar_meeting_private.learning_text(p_synthesis->b->>'reason',10000);
 end loop;
 select jsonb_build_object('results',s.results,'proposals',coalesce((
  select jsonb_agg(jsonb_build_object('id',p.id,'blog_id',p.blog_id,'topics',p.topics,'publish_count',p.publish_count,'author_role',p.author_role,
   'members',coalesce((select jsonb_agg(jsonb_build_object('role',m.author_role,'reason',m.reason,'previous_review',m.previous_review) order by m.joined_at) from radar_meeting_private.topic_proposal_members m where m.proposal_id=p.id),'[]'::jsonb),
   'vote_details',coalesce((select jsonb_agg(jsonb_build_object('role',v.voter_role,'reason',v.reason) order by v.created_at) from radar_meeting_private.topic_votes v where v.proposal_id=p.id),'[]'::jsonb)) order by p.id)
  from radar_meeting_private.topic_proposals p where p.session_date=p_date),'[]'::jsonb)) into src
 from radar_meeting_private.topic_vote_sessions s where s.session_date=p_date;
 -- Store actual source records, without user-relative flags or identity IDs.
 insert into radar_meeting_private.learning_daily(work_date,author_id,author_role,synthesis,source_snapshot)
 values(p_date,auth.uid(),r,p_synthesis,jsonb_build_object('proposals',src->'proposals','results',src->'results'));
end $$;

create function public.radar_learning_create(p_date date,p_blog text,p_title text,p_kind text,p_owner text,p_plan text,p_baseline text,p_metric text,p_success text,p_days integer,p_posts bigint[] default '{}',p_predecessor bigint default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(true); n bigint; prev radar_meeting_private.learning_tasks%rowtype;
begin
 if p_date is null or p_date>radar_meeting_private.learning_today() then raise exception 'invalid source date'; end if;
 if not exists(select 1 from radar_meeting_private.learning_daily where work_date=p_date) then raise exception 'daily synthesis required'; end if;
 if p_kind is null or p_kind not in ('immediate','experiment','structural') or p_days is null or (p_kind='immediate' and p_days<>0) or (p_kind<>'immediate' and p_days not in (7,14,30)) then raise exception 'invalid kind/window'; end if;
 if p_owner is null or p_owner not in ('pickle','instinct','keyring','que','muse') then raise exception 'invalid owner'; end if;
 if coalesce(cardinality(p_posts),0)>30 or exists(select 1 from unnest(coalesce(p_posts,'{}'::bigint[])) u(id) where not exists(select 1 from radar_meeting_private.posts p where p.id=u.id)) then raise exception 'invalid meeting post reference'; end if;
 if p_predecessor is not null then
  select * into prev from radar_meeting_private.learning_tasks where id=p_predecessor;
  if not found or prev.status<>'revised' or prev.blog_id<>p_blog then raise exception 'invalid revised predecessor'; end if;
 end if;
 insert into radar_meeting_private.learning_tasks(work_date,blog_id,title,kind,owner_role,author_id,author_role,change_plan,baseline,metric,success_rule,trial_days,source_posts,predecessor_id)
 values(p_date,p_blog,radar_meeting_private.learning_text(p_title,160),p_kind,p_owner,auth.uid(),r,radar_meeting_private.learning_text(p_plan,10000),radar_meeting_private.learning_text(p_baseline,5000),radar_meeting_private.learning_text(p_metric,2000),radar_meeting_private.learning_text(p_success,5000),p_days,coalesce(p_posts,'{}'),p_predecessor) returning id into n;
 perform radar_meeting_private.learning_event(n,'create',null,'proposed',p_plan,r);
 return n;
end $$;
-- Role/state transition: routine corrections by owner; experiments by Instinct; structural changes by admin only.
create function public.radar_learning_transition(p_id bigint,p_action text,p_reason text,p_outcome text default null)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); t radar_meeting_private.learning_tasks%rowtype; next_status text; first_day date; last_day date; pending bigint;
begin
 select * into t from radar_meeting_private.learning_tasks where id=p_id for update;
 if not found then raise exception 'task not found'; end if;
 p_reason:=radar_meeting_private.learning_text(p_reason,15000);
 next_status:=t.status;
 if p_action='start' and t.status='proposed' then
  if not ((t.kind='structural' and r='admin') or (t.kind='experiment' and r in ('instinct','admin')) or (t.kind='immediate' and r in (t.owner_role,'instinct','admin'))) then raise exception 'start/approval denied' using errcode='42501'; end if;
  next_status:='active';
  update radar_meeting_private.learning_tasks set approved_at=now(),started_at=now() where id=p_id;
 elsif p_action='request_verification' and t.status='active' then
  if r not in (t.owner_role,'instinct','admin') then raise exception 'owner required' using errcode='42501'; end if;
  if not exists(select 1 from radar_meeting_private.learning_applications where task_id=p_id) then raise exception 'application evidence required'; end if;
  next_status:='verifying';
 elsif p_action='verify' and t.status='verifying' then
  if r<>'muse' then raise exception 'Muse verification required' using errcode='42501'; end if;
  if p_outcome is null or p_outcome not in ('positive','mixed','negative','insufficient') then raise exception 'invalid outcome'; end if;
  select min(actual_publication_date),max(actual_publication_date),count(*) filter(where checked_at is null) into first_day,last_day,pending from radar_meeting_private.learning_applications where task_id=p_id;
  if p_outcome<>'insufficient' and (first_day is null or pending>0 or radar_meeting_private.learning_today()<last_day+t.trial_days or radar_meeting_private.learning_today()<=last_day) then raise exception 'publication checks and observation period incomplete'; end if;
  update radar_meeting_private.learning_tasks set outcome=p_outcome,verification=p_reason,verified_at=now() where id=p_id;
 elsif p_action in ('adopt','revise','reject') and t.status='verifying' then
  if (t.kind='structural' and r<>'admin') or (t.kind<>'structural' and r not in ('instinct','admin')) then raise exception 'decision denied' using errcode='42501'; end if;
  if t.verified_at is null then raise exception 'Muse verification required'; end if;
  if p_action='adopt' and t.outcome<>'positive' then raise exception 'positive evidence required for adoption'; end if;
  next_status:=case p_action when 'adopt' then 'adopted' when 'revise' then 'revised' else 'rejected' end;
  update radar_meeting_private.learning_tasks set decision=p_reason,decided_at=now() where id=p_id;
 elsif p_action='reject' and t.status='proposed' then
  if (t.kind='structural' and r<>'admin') or (t.kind<>'structural' and r not in ('instinct','admin')) then raise exception 'decision denied' using errcode='42501'; end if;
  next_status:='rejected';
  update radar_meeting_private.learning_tasks set decision=p_reason,decided_at=now() where id=p_id;
 elsif p_action='resume' and t.status='verifying' and t.outcome='insufficient' then
  if r not in ('instinct','admin') or (t.kind='structural' and r<>'admin') then raise exception 'resume denied' using errcode='42501'; end if;
  next_status:='active';
  update radar_meeting_private.learning_tasks set outcome=null,verification=null,verified_at=null where id=p_id;
 else raise exception 'invalid transition';
 end if;
 update radar_meeting_private.learning_tasks set status=next_status where id=p_id;
 perform radar_meeting_private.learning_event(p_id,p_action,t.status,next_status,p_reason||case when p_action='verify' then E'\nOutcome: '||p_outcome else '' end,r);
end $$;

create function public.radar_learning_apply(p_id bigint,p_date date,p_blog text,p_title text,p_url text,p_detail text)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(true); t radar_meeting_private.learning_tasks%rowtype; n bigint;
begin
 select * into t from radar_meeting_private.learning_tasks where id=p_id for update;
 if not found or t.status<>'active' then raise exception 'active task required'; end if;
 if r not in (t.owner_role,'instinct') then raise exception 'application owner required' using errcode='42501'; end if;
 if p_date is null or p_date<>radar_meeting_private.learning_today() or p_date<t.work_date or p_date<(t.started_at at time zone 'Asia/Seoul')::date then raise exception 'current production date required'; end if;
 if p_blog is null or not(p_blog=any(radar_meeting_private.topic_blogs())) or (t.blog_id<>'all' and t.blog_id<>p_blog) then raise exception 'invalid blog'; end if;
 if p_url is not null and (char_length(p_url)>2000 or p_url !~ '^https?://[^[:space:]]+$') then raise exception 'invalid URL'; end if;
 insert into radar_meeting_private.learning_applications(task_id,production_date,planned_publication_date,blog_id,article_title,article_url,applied_detail,author_id,author_role)
 values(p_id,p_date,p_date+1,p_blog,radar_meeting_private.learning_text(p_title,300),p_url,radar_meeting_private.learning_text(p_detail,10000),auth.uid(),r) returning id into n;
 perform radar_meeting_private.learning_event(p_id,'apply',t.status,t.status,p_blog||' / '||p_title||' / planned '||(p_date+1)::text,r); return n;
end $$;
-- Muse records observed publication or confirmed non-publication after the planned day is over.
create function public.radar_learning_check(p_application bigint,p_actual_date date,p_url text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); a radar_meeting_private.learning_applications%rowtype; t radar_meeting_private.learning_tasks%rowtype; n bigint;
begin
 if r<>'muse' then raise exception 'Muse required' using errcode='42501'; end if;
 select task_id into n from radar_meeting_private.learning_applications where id=p_application;
 if not found then raise exception 'application not found'; end if;
 select * into t from radar_meeting_private.learning_tasks where id=n for update;
 select * into a from radar_meeting_private.learning_applications where id=p_application for update;
 if t.status not in ('active','verifying') or t.verified_at is not null then raise exception 'closed verification'; end if;
 if p_actual_date is null then
  if radar_meeting_private.learning_today()<=a.planned_publication_date or p_url is not null then raise exception 'nonpublication not yet checkable or invalid URL'; end if;
 else
  if p_actual_date<a.production_date or p_actual_date>radar_meeting_private.learning_today() or p_url is null or char_length(p_url)>2000 or p_url !~ '^https?://[^[:space:]]+$' then raise exception 'actual date/URL required'; end if;
 end if;
 p_reason:=radar_meeting_private.learning_text(p_reason,10000);
 update radar_meeting_private.learning_applications set actual_publication_date=p_actual_date,actual_url=p_url,checked_at=now(),checked_by=auth.uid() where id=p_application;
 perform radar_meeting_private.learning_event(n,'publication_check',t.status,t.status,'#'||p_application||' / '||coalesce(p_actual_date::text,'not published')||' / '||p_reason,r);
end $$;

-- Weekly asynchronous report; Sunday report >=09, opinions >=10, synthesis >=13. Late completion allowed and visible.
create function public.radar_learning_week_report(p_week date,p_report text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); src jsonb;
begin
 if r<>'muse' then raise exception 'Muse required' using errcode='42501'; end if;
 if p_week is null or extract(isodow from p_week)<>7 or p_week>radar_meeting_private.learning_today() or (p_week=radar_meeting_private.learning_today() and (statement_timestamp() at time zone 'Asia/Seoul')::time<time '09:00') then raise exception 'Sunday 09:00 or later required'; end if;
 select jsonb_build_object('daily_dates',coalesce((select jsonb_agg(work_date order by work_date) from radar_meeting_private.learning_daily where work_date between p_week-6 and p_week),'[]'::jsonb),'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'status',t.status,'outcome',t.outcome,'verification',t.verification) order by t.id) from radar_meeting_private.learning_tasks t where t.work_date<=p_week and (t.work_date>=p_week-6 or t.decided_at is null or (t.decided_at at time zone 'Asia/Seoul')::date>=p_week-6)),'[]'::jsonb)) into src;
 insert into radar_meeting_private.learning_weeks(week_end,report,report_snapshot,reporter_id) values(p_week,radar_meeting_private.learning_text(p_report,30000),src,auth.uid());
end $$;
create function public.radar_learning_week_opinion(p_week date,p_opinion text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(true); w radar_meeting_private.learning_weeks%rowtype;
begin
 select * into w from radar_meeting_private.learning_weeks where week_end=p_week for update;
 if not found or w.synthesized_at is not null then raise exception 'weekly report not open'; end if;
 if p_week=radar_meeting_private.learning_today() and (statement_timestamp() at time zone 'Asia/Seoul')::time<time '10:00' then raise exception 'opinions open at 10:00 KST'; end if;
 insert into radar_meeting_private.learning_week_opinions as existing(week_end,actor_role,actor_id,opinion) values(p_week,r,auth.uid(),radar_meeting_private.learning_text(p_opinion,15000))
 on conflict(week_end,actor_role) do update set opinion=excluded.opinion,created_at=now() where existing.actor_id=auth.uid();
 if not found then raise exception 'opinion belongs to another account' using errcode='42501'; end if;
end $$;
create function public.radar_learning_week_finish(p_week date,p_synthesis text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); w radar_meeting_private.learning_weeks%rowtype; missing text;
begin
 if r not in ('instinct','admin') then raise exception 'synthesis owner required' using errcode='42501'; end if;
 select * into w from radar_meeting_private.learning_weeks where week_end=p_week for update;
 if not found or w.synthesized_at is not null then raise exception 'weekly report not open'; end if;
 if p_week=radar_meeting_private.learning_today() and (statement_timestamp() at time zone 'Asia/Seoul')::time<time '13:00' then raise exception 'weekly synthesis opens at 13:00 KST'; end if;
 select string_agg(x.role,', ' order by x.role) into missing from unnest(array['pickle','instinct','keyring','que','muse']) x(role) where not exists(select 1 from radar_meeting_private.learning_week_opinions o where o.week_end=p_week and o.actor_role=x.role);
 update radar_meeting_private.learning_weeks set synthesis=radar_meeting_private.learning_text(p_synthesis,25000)||E'\n미제출 역할: '||coalesce(missing,'없음'),synthesis_id=auth.uid(),synthesized_at=now() where week_end=p_week;
end $$;
create function public.radar_learning_ack(p_type text,p_key text,p_reflection text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(true);
begin
 if p_type='task' then
  if not exists(select 1 from radar_meeting_private.learning_tasks where id=p_key::bigint and status='adopted') or p_key is distinct from (p_key::bigint)::text then raise exception 'adopted task required'; end if;
 elsif p_type='week' then
  if not exists(select 1 from radar_meeting_private.learning_weeks where week_end=p_key::date and synthesized_at is not null) or p_key is distinct from (p_key::date)::text then raise exception 'finished week required'; end if;
 else raise exception 'invalid receipt type'; end if;
 insert into radar_meeting_private.learning_receipts(item_type,item_key,actor_role,actor_id,reflection) values(p_type,p_key,r,auth.uid(),radar_meeting_private.learning_text(p_reflection,10000));
end $$;

-- Bounded, date-focused view plus active tasks and pending learning receipts. No account identifiers.
create function public.radar_learning_list(p_date date,p_week date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
 if p_date is null or p_week is null or extract(isodow from p_week)<>7 then raise exception 'valid date and Sunday required'; end if;
 return jsonb_build_object('role',r,'today',radar_meeting_private.learning_today(),'date',p_date,'week',p_week,
 'daily',(select to_jsonb(d)-'author_id' from radar_meeting_private.learning_daily d where work_date=p_date),
 'tasks',coalesce((select jsonb_agg(to_jsonb(q)-'author_id' order by q.id desc) from (
 select t.*,
 coalesce((select jsonb_agg(to_jsonb(a)-'author_id'-'checked_by' order by a.id) from radar_meeting_private.learning_applications a where a.task_id=t.id),'[]'::jsonb) applications,
 coalesce((select jsonb_agg(to_jsonb(e)-'actor_id' order by e.id) from radar_meeting_private.learning_events e where e.task_id=t.id),'[]'::jsonb) events,
 coalesce((select jsonb_agg(to_jsonb(a)-'actor_id' order by a.actor_role) from radar_meeting_private.learning_receipts a where a.item_type='task' and a.item_key=t.id::text),'[]'::jsonb) receipts
 from radar_meeting_private.learning_tasks t where t.work_date=p_date or t.status in ('proposed','active','verifying') or (t.decided_at at time zone 'Asia/Seoul')::date between p_week-6 and p_week or (t.status='adopted' and r in ('pickle','instinct','keyring','que','muse') and not exists(select 1 from radar_meeting_private.learning_receipts a where a.item_type='task' and a.item_key=t.id::text and a.actor_role=r)) or (t.status='adopted' and r in ('instinct','admin') and (select count(*) from radar_meeting_private.learning_receipts a where a.item_type='task' and a.item_key=t.id::text)<5)
 order by (t.status in ('proposed','active','verifying')) desc,t.id desc limit 100) q),'[]'::jsonb),
 'weekly',(select to_jsonb(w)-'reporter_id'-'synthesis_id' from radar_meeting_private.learning_weeks w where week_end=p_week),
 'opinions',coalesce((select jsonb_agg(to_jsonb(o)-'actor_id' order by o.actor_role) from radar_meeting_private.learning_week_opinions o where week_end=p_week),'[]'::jsonb),
 'week_receipts',coalesce((select jsonb_agg(to_jsonb(a)-'actor_id' order by a.actor_role) from radar_meeting_private.learning_receipts a where item_type='week' and item_key=p_week::text),'[]'::jsonb),
 'pending_weeks',coalesce((select jsonb_agg(w.week_end order by w.week_end desc) from radar_meeting_private.learning_weeks w where w.synthesized_at is not null and r in ('pickle','instinct','keyring','que','muse') and not exists(select 1 from radar_meeting_private.learning_receipts a where a.item_type='week' and a.item_key=w.week_end::text and a.actor_role=r)),'[]'::jsonb));
end $$;
revoke all on function radar_meeting_private.learning_today(),radar_meeting_private.learning_text(text,integer),radar_meeting_private.learning_event(bigint,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.radar_learning_daily(date,jsonb),public.radar_learning_create(date,text,text,text,text,text,text,text,text,integer,bigint[],bigint),public.radar_learning_transition(bigint,text,text,text),public.radar_learning_apply(bigint,date,text,text,text,text),public.radar_learning_check(bigint,date,text,text),public.radar_learning_week_report(date,text),public.radar_learning_week_opinion(date,text),public.radar_learning_week_finish(date,text),public.radar_learning_ack(text,text,text),public.radar_learning_list(date,date) from public,anon,authenticated;
grant execute on function public.radar_learning_daily(date,jsonb),public.radar_learning_create(date,text,text,text,text,text,text,text,text,integer,bigint[],bigint),public.radar_learning_transition(bigint,text,text,text),public.radar_learning_apply(bigint,date,text,text,text,text),public.radar_learning_check(bigint,date,text,text),public.radar_learning_week_report(date,text),public.radar_learning_week_opinion(date,text),public.radar_learning_week_finish(date,text),public.radar_learning_ack(text,text,text),public.radar_learning_list(date,date) to authenticated;
commit;
