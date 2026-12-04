-- Independent two-slot votes for the Dec 5–7 KST pilot; legacy data is untouched.
begin;
create function radar_meeting_private.slot_now() returns timestamp
language sql stable set search_path='' as $$ select statement_timestamp() at time zone 'Asia/Seoul' $$;
create function radar_meeting_private.slot_active(d date) returns boolean
language sql immutable set search_path='' as $$ select coalesce(d between date '2026-12-05' and date '2026-12-07',false) $$;
create table radar_meeting_private.slot_days(
 session_date date primary key check (session_date between date '2026-12-05' and date '2026-12-07'),
 finalized_at timestamptz, finalized_role text, finalized_by uuid, results jsonb not null default '{}'
);
create table radar_meeting_private.slot_candidates(
 id bigint generated always as identity primary key, session_date date not null references radar_meeting_private.slot_days,
 blog_id text not null, slot integer not null check (slot in (1,2)),
 topic text not null, topic_key text not null, created_at timestamptz not null default now(),
 unique(session_date,blog_id,topic_key), unique(id,session_date,blog_id,slot)
);
create table radar_meeting_private.slot_members(
 proposal_id bigint not null, session_date date not null, blog_id text not null, slot integer not null,
 actor uuid not null, author_role text not null, reason text not null, review text not null, created_at timestamptz not null default now(),
 primary key(session_date,blog_id,slot,author_role), unique(session_date,blog_id,slot,actor),
 foreign key(proposal_id,session_date,blog_id,slot) references radar_meeting_private.slot_candidates(id,session_date,blog_id,slot)
);
create table radar_meeting_private.slot_ballots(
 proposal_id bigint not null, session_date date not null, blog_id text not null, slot integer not null,
 actor uuid not null, voter_role text not null, reason text not null, created_at timestamptz not null default now(),
 primary key(session_date,blog_id,slot,voter_role), unique(session_date,blog_id,slot,actor),
 foreign key(proposal_id,session_date,blog_id,slot) references radar_meeting_private.slot_candidates(id,session_date,blog_id,slot)
);
alter table radar_meeting_private.slot_days enable row level security;
alter table radar_meeting_private.slot_candidates enable row level security;
alter table radar_meeting_private.slot_members enable row level security;
alter table radar_meeting_private.slot_ballots enable row level security;
revoke all on radar_meeting_private.slot_days,radar_meeting_private.slot_candidates,radar_meeting_private.slot_members,radar_meeting_private.slot_ballots from public,anon,authenticated;
revoke all on sequence radar_meeting_private.slot_candidates_id_seq from public,anon,authenticated;

create function radar_meeting_private.slot_phase(d date,f timestamptz) returns text
language plpgsql stable set search_path='' as $$
declare k timestamp:=radar_meeting_private.slot_now();
begin
 if f is not null then return 'finalized'; end if;
 if d>k::date then return 'scheduled'; end if;
 if d<k::date then return 'awaiting_finalization'; end if;
 if k::time<time '06:00' then return 'scheduled';
 elsif k::time<time '07:00' then return 'registration';
 elsif k::time<time '08:00' then return 'registration_closed';
 elsif k::time<time '08:50' then return 'voting';
 elsif k::time<time '09:00' then return 'voting_closed';
 else return 'awaiting_finalization'; end if;
end $$;

create function radar_meeting_private.slot_owner(b text,j integer) returns text language sql immutable set search_path='' as $$
 select case when b in ('within718','day_of_mylife') then 'gemini'
 when b in ('bbinvest_','leejian-') and j=1 then 'instinct'
 else 'pickle' end
$$;

-- Legacy clients are read-compatible, but cannot write an undifferentiated bundle during the pilot.
create or replace function radar_meeting_private.topic_lock(p_date date,p_phase text) returns radar_meeting_private.topic_vote_sessions
language plpgsql security definer set search_path='' as $$
declare s radar_meeting_private.topic_vote_sessions%rowtype;
begin
 if p_date is null or p_date<>(statement_timestamp() at time zone 'Asia/Seoul')::date then raise exception 'current KST date required'; end if;
 if radar_meeting_private.slot_active(p_date) then raise exception '편별 시범 회차입니다. 레이더를 새로고침해 슬롯별 등록·투표를 이용해 주세요.'; end if;
 if p_phase='registration' and radar_meeting_private.topic_phase(p_date,'registration')='registration' then
  insert into radar_meeting_private.topic_vote_sessions(session_date) values(p_date) on conflict do nothing; end if;
 select * into s from radar_meeting_private.topic_vote_sessions where session_date=p_date for update;
 if not found then raise exception 'session not found'; end if;
 if radar_meeting_private.topic_phase(p_date,s.status)<>p_phase then raise exception 'operation outside allowed KST phase'; end if;
 return s;
end $$;

alter function public.radar_topic_list(date) rename to radar_topic_list_legacy;
revoke all on function public.radar_topic_list_legacy(date) from public,anon,authenticated;
create function public.radar_topic_list(p_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(false); d radar_meeting_private.slot_days%rowtype; payload jsonb;
begin
 if not radar_meeting_private.slot_active(p_date) then return public.radar_topic_list_legacy(p_date); end if;
 select * into d from radar_meeting_private.slot_days where session_date=p_date;
 select jsonb_agg(jsonb_build_object(
  'blog_id',b,'slot',j,'owner',radar_meeting_private.slot_owner(b,j),
  'result',d.results->b->'slots'->(j-1),
  'proposals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'topic',p.topic,'topics',array[p.topic],
   'members',coalesce((select jsonb_agg(jsonb_build_object('role',m.author_role,'mine',m.actor=auth.uid(),'reason',m.reason,'previous_review',m.review) order by m.created_at) from radar_meeting_private.slot_members m where m.proposal_id=p.id),'[]'),
   'votes',(select count(*) from radar_meeting_private.slot_ballots v where v.proposal_id=p.id),
   'vote_details',coalesce((select jsonb_agg(jsonb_build_object('role',v.voter_role,'mine',v.actor=auth.uid(),'reason',v.reason) order by v.created_at) from radar_meeting_private.slot_ballots v where v.proposal_id=p.id),'[]')
   ) order by p.id) from radar_meeting_private.slot_candidates p where p.session_date=p_date and p.blog_id=b and p.slot=j),'[]')
 ) order by ord,j) into payload from unnest(radar_meeting_private.topic_blogs()) with ordinality ids(b,ord) cross join generate_series(1,2) j;
 return jsonb_build_object('role',r,'date',p_date,'phase',radar_meeting_private.slot_phase(p_date,d.finalized_at),
  'session_exists',d.session_date is not null,'finalized_at',d.finalized_at,'finalized_role',d.finalized_role,
  'blogs',to_jsonb(radar_meeting_private.topic_blogs()),'results',coalesce(d.results,'{}'),'proposals','[]'::jsonb,'history','[]'::jsonb,'slots',payload);
end $$;

create function public.radar_topic_slot_write(p_date date,p_action text,p_blog text,p_slot integer,p_data jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(p_action is distinct from 'finalize'); d radar_meeting_private.slot_days%rowtype; ph text;
 own radar_meeting_private.slot_members%rowtype; c radar_meeting_private.slot_candidates%rowtype;
 n bigint; k text; title text; why text; rv text; b text; j integer; f jsonb; chosen jsonb;
 allresult jsonb:='{}'; sr jsonb; topics text[]; total integer; votes bigint; best bigint; ties bigint;
begin
 if p_action='finalize' then r:=radar_meeting_private.topic_actor(false); end if;
 if not radar_meeting_private.slot_active(p_date) or p_date<>radar_meeting_private.slot_now()::date then raise exception 'current KST pilot date required'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'slot details required'; end if;
 if p_action not in ('propose','join','vote','finalize') or p_action is null then raise exception 'invalid slot action'; end if;
 if p_action<>'finalize' and (p_blog is null or not(p_blog=any(radar_meeting_private.topic_blogs())) or p_slot is null or p_slot not in (1,2)) then raise exception 'invalid slot'; end if;
 if p_action in ('propose','join') and radar_meeting_private.slot_phase(p_date,null)='registration' then
  insert into radar_meeting_private.slot_days(session_date) values(p_date) on conflict do nothing;
 end if;
 select * into d from radar_meeting_private.slot_days where session_date=p_date for update;
 if not found then raise exception 'slot session not found'; end if;
 ph:=radar_meeting_private.slot_phase(p_date,d.finalized_at);
 if p_action in ('propose','join') then
  if ph<>'registration' then raise exception 'registration closed'; end if;
  why:=radar_meeting_private.topic_text(p_data->>'reason',10000); rv:=radar_meeting_private.topic_text(p_data->>'review',10000);
  select * into own from radar_meeting_private.slot_members where session_date=p_date and blog_id=p_blog and slot=p_slot and author_role=r;
  if own.actor is not null and own.actor<>auth.uid() then raise exception 'same role account required' using errcode='42501'; end if;
  if p_action='join' then
   n:=(p_data->>'proposal_id')::bigint;
   if not exists(select 1 from radar_meeting_private.slot_candidates where id=n and session_date=p_date and blog_id=p_blog and slot=p_slot) then raise exception 'invalid candidate'; end if;
  else
   title:=radar_meeting_private.topic_text(p_data->>'topic',300); k:=lower(regexp_replace(title,'[[:space:]]+',' ','g'));
   select * into c from radar_meeting_private.slot_candidates where session_date=p_date and blog_id=p_blog and topic_key=k;
   if c.id is not null then
    if c.slot<>p_slot then raise exception 'duplicate topic in another slot'; end if;
    n:=c.id;
   elsif own.proposal_id is not null then
    n:=own.proposal_id;
    if (select count(*) from radar_meeting_private.slot_members where proposal_id=n)<>1 then raise exception 'shared candidate is locked'; end if;
    update radar_meeting_private.slot_candidates set topic=title,topic_key=k where id=n;
   else
    insert into radar_meeting_private.slot_candidates(session_date,blog_id,slot,topic,topic_key) values(p_date,p_blog,p_slot,title,k) returning id into n;
   end if;
  end if;
  if own.proposal_id is not null and own.proposal_id<>n then raise exception 'one proposal per slot'; end if;
  insert into radar_meeting_private.slot_members(proposal_id,session_date,blog_id,slot,actor,author_role,reason,review)
  values(n,p_date,p_blog,p_slot,auth.uid(),r,why,rv)
  on conflict(session_date,blog_id,slot,author_role) do update set reason=excluded.reason,review=excluded.review;
  return n;
 elsif p_action='vote' then
  if ph<>'voting' then raise exception 'outside voting window'; end if;
  n:=(p_data->>'proposal_id')::bigint;
  if not exists(select 1 from radar_meeting_private.slot_candidates where id=n and session_date=p_date and blog_id=p_blog and slot=p_slot) then raise exception 'invalid candidate'; end if;
  if exists(select 1 from radar_meeting_private.slot_members where proposal_id=n and (actor=auth.uid() or author_role=r)) then raise exception 'self or co-proposal vote denied' using errcode='42501'; end if;
  why:=radar_meeting_private.topic_text(p_data->>'reason',2000);
  insert into radar_meeting_private.slot_ballots(proposal_id,session_date,blog_id,slot,actor,voter_role,reason)
  values(n,p_date,p_blog,p_slot,auth.uid(),r,why);
  return n;
 end if;
 if r not in ('instinct','admin') then raise exception 'finalizer required' using errcode='42501'; end if;
 if ph<>'awaiting_finalization' or jsonb_typeof(p_data->'choices') is distinct from 'object' then raise exception 'finalization phase and choices required'; end if;
 foreach b in array radar_meeting_private.topic_blogs() loop
  sr:='[]'; topics:=array[]::text[];
  for j in 1..2 loop
   f:=p_data->'choices'->(b||'|'||j);
   if jsonb_typeof(f) is distinct from 'object' then raise exception 'slot choice missing: % %',b,j; end if;
   n:=nullif(f->>'proposal_id','')::bigint;
   if n is null then
    why:=radar_meeting_private.topic_text(f->>'reason',10000);
    chosen:=jsonb_build_object('slot',j,'status','unfilled','reason',why,'owner',radar_meeting_private.slot_owner(b,j));
   else
    select * into c from radar_meeting_private.slot_candidates where id=n and session_date=p_date and blog_id=b and slot=j;
    if not found then raise exception 'invalid final candidate'; end if;
    with score as (select p.id,count(v.proposal_id) as v from radar_meeting_private.slot_candidates p
      left join radar_meeting_private.slot_ballots v on v.proposal_id=p.id where p.session_date=p_date and p.blog_id=b and p.slot=j group by p.id)
    select (select max(s.v) from score s),(select s.v from score s where id=n),
      (select count(*) from score s where s.v=(select max(x.v) from score x)) into best,votes,ties;
    if votes<>best then raise exception 'candidate is not top voted'; end if;
    why:=case when best=0 or ties>1 then radar_meeting_private.topic_text(f->>'reason',10000)
      else radar_meeting_private.topic_text(coalesce(nullif(btrim(f->>'reason'),''),'단독 최다 득표'),10000) end;
    topics:=array_append(topics,c.topic);
    chosen:=jsonb_build_object('slot',j,'status','confirmed','reason',why,'owner',radar_meeting_private.slot_owner(b,j),
     'proposal_id',n,'topic',c.topic,'votes',votes,'ledger_id',p_date::text||'|'||b||'|'||j);
   end if;
   sr:=sr||jsonb_build_array(chosen);
  end loop;
  total:=cardinality(topics);
  allresult:=jsonb_set(allresult,array[b],jsonb_build_object('topics',topics,'confirmed_count',total,'current_count',total,'slots',sr));
 end loop;
 update radar_meeting_private.slot_days set results=allresult,finalized_at=now(),finalized_role=r,finalized_by=auth.uid() where session_date=p_date;
 return null;
end $$;
revoke all on function radar_meeting_private.slot_phase(date,timestamptz),radar_meeting_private.slot_now(),radar_meeting_private.slot_active(date),radar_meeting_private.slot_owner(text,integer) from public,anon,authenticated;
revoke all on function public.radar_topic_list(date),public.radar_topic_slot_write(date,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.radar_topic_list(date),public.radar_topic_slot_write(date,text,text,integer,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
