-- Dedicated Radar voting identity only. No identity is provisioned by this migration.
begin;
create table radar_meeting_private.topic_riri_member(
 singleton boolean primary key default true check (singleton),
 user_id uuid not null unique references auth.users(id),
 enabled boolean not null default true
);
alter table radar_meeting_private.topic_riri_member enable row level security;
revoke all on radar_meeting_private.topic_riri_member from public,anon,authenticated;

create function radar_meeting_private.topic_access(p_participate boolean) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from radar_meeting_private.topic_riri_member where user_id=auth.uid() and enabled)
 then return 'riri'; end if;
 return radar_meeting_private.topic_actor(p_participate);
end $$;
revoke all on function radar_meeting_private.topic_access(boolean) from public,anon,authenticated;

create or replace function public.radar_topic_propose(p_date date,p_blog text,p_topics text[],p_count integer,p_reason text,p_review text,p_join_id bigint default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_access(true); s radar_meeting_private.topic_vote_sessions; existing radar_meeting_private.topic_proposals%rowtype; mine radar_meeting_private.topic_proposal_members%rowtype; n bigint; k text; t text[];
begin
 s:=radar_meeting_private.topic_lock(p_date,'registration');
 if p_blog is null or not(p_blog=any(radar_meeting_private.topic_blogs())) then raise exception 'invalid blog'; end if;
 p_reason:=radar_meeting_private.topic_text(p_reason,10000); p_review:=radar_meeting_private.topic_text(p_review,10000);
 select * into mine from radar_meeting_private.topic_proposal_members where session_date=p_date and blog_id=p_blog and author_role=r;
 if found and mine.author_id<>auth.uid() then raise exception 'membership belongs to another account' using errcode='42501'; end if;
 if p_join_id is not null then
  select * into existing from radar_meeting_private.topic_proposals where id=p_join_id and session_date=p_date and blog_id=p_blog;
  if not found then raise exception 'invalid join target'; end if;
  n:=existing.id;
 else
  if p_topics is null or cardinality(p_topics) not between 1 and 2 or p_count is null or p_count not between 1 and 4 then raise exception '1-2 topics and 1-4 posts required'; end if;
  select array_agg(radar_meeting_private.topic_text(v,300) order by ord) into t from unnest(p_topics) with ordinality u(v,ord);
  select jsonb_agg(z order by z)::text into k from (select distinct lower(regexp_replace(v,'[[:space:]]+',' ','g')) z from unnest(t) u(v)) a;
  if jsonb_array_length(k::jsonb)<>cardinality(t) then raise exception 'duplicate topics'; end if;
  select * into existing from radar_meeting_private.topic_proposals where session_date=p_date and blog_id=p_blog and topic_key=k;
  if found then
   n:=existing.id;
   if p_count<>existing.publish_count and (mine.proposal_id is distinct from n or existing.author_id<>auth.uid() or (select count(*) from radar_meeting_private.topic_proposal_members where proposal_id=n)>1) then raise exception 'matching proposal has different count; review and explicitly join'; end if;
  elsif mine.proposal_id is not null then
   n:=mine.proposal_id;
  else
   insert into radar_meeting_private.topic_proposals(session_date,blog_id,author_id,author_role,topics,topic_key,publish_count,reason,previous_review)
   values(p_date,p_blog,auth.uid(),r,t,k,p_count,p_reason,p_review) returning id into n;
  end if;
 end if;
 if mine.proposal_id is not null and mine.proposal_id<>n then raise exception 'one proposal per blog; cannot move membership'; end if;
 if p_join_id is null and mine.proposal_id=n then
  select * into existing from radar_meeting_private.topic_proposals where id=n;
  if existing.author_id=auth.uid() and (select count(*) from radar_meeting_private.topic_proposal_members where proposal_id=n)=1 then
   update radar_meeting_private.topic_proposals set topics=t,topic_key=k,publish_count=p_count,reason=p_reason,previous_review=p_review,updated_at=now() where id=n;
  elsif existing.topic_key<>k or existing.publish_count<>p_count then raise exception 'shared proposal content is locked';
  end if;
 end if;
 insert into radar_meeting_private.topic_proposal_members(proposal_id,session_date,blog_id,author_id,author_role,reason,previous_review)
 values(n,p_date,p_blog,auth.uid(),r,p_reason,p_review)
 on conflict(session_date,blog_id,author_role) do update set reason=excluded.reason,previous_review=excluded.previous_review;
 return n;
end $$;

create or replace function public.radar_topic_vote(p_date date,p_blog text,p_proposal bigint,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_access(true); s radar_meeting_private.topic_vote_sessions;
begin
 s:=radar_meeting_private.topic_lock(p_date,'voting');
 p_reason:=radar_meeting_private.topic_text(p_reason,2000);
 if not exists(select 1 from radar_meeting_private.topic_proposals where id=p_proposal and session_date=p_date and blog_id=p_blog) then raise exception 'invalid candidate'; end if;
 if exists(select 1 from radar_meeting_private.topic_proposal_members where proposal_id=p_proposal and (author_id=auth.uid() or author_role=r)) then raise exception 'self or co-proposal vote denied' using errcode='42501'; end if;
 insert into radar_meeting_private.topic_votes(session_date,blog_id,voter_id,voter_role,proposal_id,reason)
 values(p_date,p_blog,auth.uid(),r,p_proposal,p_reason);
 update radar_meeting_private.topic_vote_sessions set status='voting' where session_date=p_date;
end $$;

create or replace function public.radar_topic_list_legacy(p_date date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_access(false); s radar_meeting_private.topic_vote_sessions%rowtype;
begin
 if p_date is null then raise exception 'date required'; end if;
 select * into s from radar_meeting_private.topic_vote_sessions where session_date=p_date;
 return jsonb_build_object('role',r,'date',p_date,'phase',radar_meeting_private.topic_phase(p_date,coalesce(s.status,'registration')),
 'session_exists',s.session_date is not null,'finalized_at',s.finalized_at,'finalized_role',s.finalized_role,'blogs',to_jsonb(radar_meeting_private.topic_blogs()),'results',coalesce(s.results,'{}'::jsonb),
 'proposals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'blog_id',p.blog_id,'topics',p.topics,'publish_count',p.publish_count,'author_role',p.author_role,'mine',p.author_id=auth.uid(),'reason',p.reason,'previous_review',p.previous_review,
 'members',(select jsonb_agg(jsonb_build_object('role',m.author_role,'mine',m.author_id=auth.uid(),'reason',m.reason,'previous_review',m.previous_review) order by m.joined_at) from radar_meeting_private.topic_proposal_members m where m.proposal_id=p.id),
 'votes',(select count(*) from radar_meeting_private.topic_votes v where v.proposal_id=p.id),
 'vote_details',coalesce((select jsonb_agg(jsonb_build_object('role',v.voter_role,'reason',v.reason,'mine',v.voter_id=auth.uid()) order by v.created_at) from radar_meeting_private.topic_votes v where v.proposal_id=p.id),'[]'::jsonb)) order by p.id) from radar_meeting_private.topic_proposals p where p.session_date=p_date),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(jsonb_build_object('blog_id',h.blog_id,'actor_role',h.actor_role,'event',h.event,'old_result',h.old_result,'new_result',h.new_result,'reason',h.reason,'created_at',h.created_at) order by h.id desc) from radar_meeting_private.topic_result_history h where h.session_date=p_date),'[]'::jsonb));
end $$;

create or replace function public.radar_topic_list(p_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_access(false); d radar_meeting_private.slot_days%rowtype; payload jsonb;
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

create or replace function public.radar_topic_slot_write(p_date date,p_action text,p_blog text,p_slot integer,p_data jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=case when p_action='finalize' then radar_meeting_private.topic_actor(false) else radar_meeting_private.topic_access(true) end; d radar_meeting_private.slot_days%rowtype; ph text;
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

commit;
