-- Additive topic voting upgrade. Apply AFTER radar-meeting-setup.sql and only after Muse review.
begin;
create table radar_meeting_private.topic_vote_sessions(
 session_date date primary key,
 status text not null default 'registration' check(status in ('registration','voting','finalized')),
 finalized_by uuid, finalized_role text, finalized_at timestamptz,
 results jsonb not null default '{}'::jsonb
);
create table radar_meeting_private.topic_proposals(
 id bigint generated always as identity primary key,
 session_date date not null references radar_meeting_private.topic_vote_sessions(session_date),
 blog_id text not null check(blog_id in ('day_of_mylife','in2man','bbinvest_','ckjin86','within718','leejian-')),
 author_id uuid not null, author_role text not null,
 topics text[] not null check(cardinality(topics) between 1 and 2),
 topic_key text not null, publish_count integer not null check(publish_count between 1 and 2),
 reason text not null, previous_review text not null, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(session_date,blog_id,topic_key), unique(id,session_date,blog_id)
);
create table radar_meeting_private.topic_proposal_members(
 proposal_id bigint not null, session_date date not null, blog_id text not null,
 author_id uuid not null, author_role text not null,
 reason text not null, previous_review text not null, joined_at timestamptz not null default now(),
 primary key(session_date,blog_id,author_role), unique(session_date,blog_id,author_id),
 foreign key(proposal_id,session_date,blog_id) references radar_meeting_private.topic_proposals(id,session_date,blog_id)
);
create table radar_meeting_private.topic_votes(
 session_date date not null, blog_id text not null, voter_id uuid not null, voter_role text not null,
 proposal_id bigint not null, reason text not null, created_at timestamptz not null default now(),
 primary key(session_date,blog_id,voter_role), unique(session_date,blog_id,voter_id),
 foreign key(proposal_id,session_date,blog_id) references radar_meeting_private.topic_proposals(id,session_date,blog_id)
);
create table radar_meeting_private.topic_result_history(
 id bigint generated always as identity primary key,
 session_date date not null references radar_meeting_private.topic_vote_sessions(session_date),
 blog_id text not null, actor_id uuid not null, actor_role text not null,
 event text not null check(event in ('finalize','override','quota')),
 old_result jsonb, new_result jsonb not null, reason text not null,
 created_at timestamptz not null default now()
);
alter table radar_meeting_private.topic_vote_sessions enable row level security;
alter table radar_meeting_private.topic_proposals enable row level security;
alter table radar_meeting_private.topic_proposal_members enable row level security;
alter table radar_meeting_private.topic_votes enable row level security;
alter table radar_meeting_private.topic_result_history enable row level security;
revoke all on radar_meeting_private.topic_vote_sessions,radar_meeting_private.topic_proposals,radar_meeting_private.topic_proposal_members,radar_meeting_private.topic_votes,radar_meeting_private.topic_result_history from public,anon,authenticated;
revoke all on sequence radar_meeting_private.topic_proposals_id_seq,radar_meeting_private.topic_result_history_id_seq from public,anon,authenticated;
create index topic_votes_proposal_idx on radar_meeting_private.topic_votes(proposal_id);
create index topic_members_proposal_idx on radar_meeting_private.topic_proposal_members(proposal_id);
create index topic_history_day_idx on radar_meeting_private.topic_result_history(session_date,blog_id,id);

create function radar_meeting_private.topic_blogs() returns text[] language sql immutable set search_path='' as $$
 select array['day_of_mylife','in2man','bbinvest_','ckjin86','within718','leejian-']::text[]
$$;
create function radar_meeting_private.topic_phase(p_date date,p_status text) returns text
language plpgsql stable set search_path='' as $$
declare k timestamp:=statement_timestamp() at time zone 'Asia/Seoul';
begin
 if p_status='finalized' then return 'finalized'; end if;
 if p_date>k::date then return 'scheduled'; end if;
 if p_date<k::date then return 'awaiting_finalization'; end if;
 if k::time<time '06:00' then return 'scheduled';
 elsif k::time<time '07:00' then return 'registration';
 elsif k::time<time '08:00' then return 'registration_closed';
 elsif k::time<time '08:50' then return 'voting';
 elsif k::time<time '09:00' then return 'voting_closed';
 else return 'awaiting_finalization'; end if;
end $$;
create function radar_meeting_private.topic_actor(p_participate boolean) returns text
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
 if p_participate and r not in ('pickle','instinct','keyring','que','muse') then
 raise exception 'participant required' using errcode='42501'; end if;
 return r;
end $$;
create function radar_meeting_private.topic_lock(p_date date,p_phase text) returns radar_meeting_private.topic_vote_sessions
language plpgsql security definer set search_path='' as $$
declare s radar_meeting_private.topic_vote_sessions%rowtype;
begin
 if p_date is null or p_date<>(statement_timestamp() at time zone 'Asia/Seoul')::date then raise exception 'current KST date required'; end if;
 if p_phase='registration' and radar_meeting_private.topic_phase(p_date,'registration')='registration' then
 insert into radar_meeting_private.topic_vote_sessions(session_date) values(p_date) on conflict do nothing; end if;
 select * into s from radar_meeting_private.topic_vote_sessions where session_date=p_date for update;
 if not found then raise exception 'session not found'; end if;
 if radar_meeting_private.topic_phase(p_date,s.status)<>p_phase then raise exception 'operation outside allowed KST phase'; end if;
 return s;
end $$;
create function radar_meeting_private.topic_text(p_text text,p_max integer) returns text
language plpgsql immutable set search_path='' as $$
begin
 if char_length(btrim(coalesce(p_text,''))) not between 1 and p_max then raise exception 'required text missing or too long'; end if;
 return btrim(p_text);
end $$;
-- One proposal membership per role/blog/day. Exact normalized topic bundles auto-join.
-- Each co-proposer preserves their independent evidence and review. Cannot silently alter a shared bundle.
create function public.radar_topic_propose(p_date date,p_blog text,p_topics text[],p_count integer,p_reason text,p_review text,p_join_id bigint default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(true); s radar_meeting_private.topic_vote_sessions; existing radar_meeting_private.topic_proposals%rowtype; mine radar_meeting_private.topic_proposal_members%rowtype; n bigint; k text; t text[];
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
  if p_topics is null or cardinality(p_topics) not between 1 and 2 or p_count is null or p_count not between 1 and 2 then raise exception '1-2 topics and 1-2 posts required'; end if;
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
create function public.radar_topic_vote(p_date date,p_blog text,p_proposal bigint,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(true); s radar_meeting_private.topic_vote_sessions;
begin
 s:=radar_meeting_private.topic_lock(p_date,'voting');
 p_reason:=radar_meeting_private.topic_text(p_reason,2000);
 if not exists(select 1 from radar_meeting_private.topic_proposals where id=p_proposal and session_date=p_date and blog_id=p_blog) then raise exception 'invalid candidate'; end if;
 if exists(select 1 from radar_meeting_private.topic_proposal_members where proposal_id=p_proposal and (author_id=auth.uid() or author_role=r)) then raise exception 'self or co-proposal vote denied' using errcode='42501'; end if;
 insert into radar_meeting_private.topic_votes(session_date,blog_id,voter_id,voter_role,proposal_id,reason)
 values(p_date,p_blog,auth.uid(),r,p_proposal,p_reason);
 update radar_meeting_private.topic_vote_sessions set status='voting' where session_date=p_date;
end $$;
create function public.radar_topic_list(p_date date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(false); s radar_meeting_private.topic_vote_sessions%rowtype;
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
-- p_choices: object keyed by blog id, {proposal_id, reason}. Only tied top candidates may be selected.
-- A zero-vote candidate requires explicit reason; missing proposals block finalization.
create function public.radar_topic_finalize(p_date date,p_choices jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(false); s radar_meeting_private.topic_vote_sessions; b text; n bigint; p radar_meeting_private.topic_proposals%rowtype; maxv bigint; v bigint; ties bigint; why text; result jsonb:='{}'; item jsonb;
begin
 if r not in ('instinct','admin') then raise exception 'finalizer required' using errcode='42501'; end if;
 s:=radar_meeting_private.topic_lock(p_date,'awaiting_finalization');
 if jsonb_typeof(p_choices) is distinct from 'object' then raise exception 'choices object required'; end if;
 foreach b in array radar_meeting_private.topic_blogs() loop
  select max(c),count(*) into maxv,ties from (select p0.id,count(v0.proposal_id) c from radar_meeting_private.topic_proposals p0 left join radar_meeting_private.topic_votes v0 on v0.proposal_id=p0.id where p0.session_date=p_date and p0.blog_id=b group by p0.id) q;
  if maxv is null then raise exception 'no proposal for %',b; end if;
  select count(*) into ties from (select p0.id from radar_meeting_private.topic_proposals p0 left join radar_meeting_private.topic_votes v0 on v0.proposal_id=p0.id where p0.session_date=p_date and p0.blog_id=b group by p0.id having count(v0.proposal_id)=maxv) q;
  n:=(p_choices->b->>'proposal_id')::bigint;
  select * into p from radar_meeting_private.topic_proposals where id=n and session_date=p_date and blog_id=b;
  if not found then raise exception 'missing/invalid final candidate for %',b; end if;
  select count(*) into v from radar_meeting_private.topic_votes where proposal_id=n;
  if v<>maxv then raise exception 'candidate is not top voted for %',b; end if;
  why:=case when ties>1 or maxv=0 then radar_meeting_private.topic_text(p_choices->b->>'reason',10000) else coalesce(nullif(btrim(p_choices->b->>'reason'),''),'단독 최다 득표') end;
  why:=radar_meeting_private.topic_text(why,10000);
  item:=jsonb_build_object('proposal_id',n,'topics',p.topics,'confirmed_count',p.publish_count,'current_count',p.publish_count,'votes',v,'tie',ties>1,'reason',why);
  result:=jsonb_set(result,array[b],item,true);
  insert into radar_meeting_private.topic_result_history(session_date,blog_id,actor_id,actor_role,event,new_result,reason) values(p_date,b,auth.uid(),r,'finalize',item,why);
 end loop;
 update radar_meeting_private.topic_vote_sessions set status='finalized',finalized_by=auth.uid(),finalized_role=r,finalized_at=now(),results=result where session_date=p_date;
 return result;
end $$;
-- Operator alone can override the chosen topic after confirmation. Instinct can update current count, never the baseline.
create function public.radar_topic_override(p_date date,p_blog text,p_proposal bigint,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(false); s radar_meeting_private.topic_vote_sessions; p radar_meeting_private.topic_proposals%rowtype; old_item jsonb; item jsonb;
begin
 if r<>'admin' then raise exception 'admin required' using errcode='42501'; end if;
 s:=radar_meeting_private.topic_lock(p_date,'finalized');
 p_reason:=radar_meeting_private.topic_text(p_reason,10000);
 old_item:=s.results->p_blog;
 select * into p from radar_meeting_private.topic_proposals where id=p_proposal and session_date=p_date and blog_id=p_blog;
 if not found or old_item is null then raise exception 'invalid override'; end if;
 item:=jsonb_build_object('proposal_id',p.id,'topics',p.topics,'confirmed_count',p.publish_count,'current_count',p.publish_count,'votes',(select count(*) from radar_meeting_private.topic_votes where proposal_id=p.id),'reason',p_reason,'operator_override',true);
 update radar_meeting_private.topic_vote_sessions set results=jsonb_set(results,array[p_blog],item,false) where session_date=p_date;
 insert into radar_meeting_private.topic_result_history(session_date,blog_id,actor_id,actor_role,event,old_result,new_result,reason) values(p_date,p_blog,auth.uid(),r,'override',old_item,item,p_reason);
end $$;
create function public.radar_topic_quota(p_date date,p_blog text,p_count integer,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(false); s radar_meeting_private.topic_vote_sessions; old_item jsonb; item jsonb;
begin
 if r not in ('instinct','admin') then raise exception 'quota editor required' using errcode='42501'; end if;
 s:=radar_meeting_private.topic_lock(p_date,'finalized');
 p_reason:=radar_meeting_private.topic_text(p_reason,10000); old_item:=s.results->p_blog;
 if old_item is null or p_count is null or p_count not between 0 and 2 then raise exception 'invalid quota'; end if;
 if (old_item->>'current_count')::integer=p_count then raise exception 'no count change'; end if;
 item:=jsonb_set(old_item,'{current_count}',to_jsonb(p_count),false);
 update radar_meeting_private.topic_vote_sessions set results=jsonb_set(results,array[p_blog],item,false) where session_date=p_date;
 insert into radar_meeting_private.topic_result_history(session_date,blog_id,actor_id,actor_role,event,old_result,new_result,reason) values(p_date,p_blog,auth.uid(),r,'quota',old_item,item,p_reason);
end $$;
revoke all on function radar_meeting_private.topic_blogs(),radar_meeting_private.topic_phase(date,text),radar_meeting_private.topic_actor(boolean),radar_meeting_private.topic_lock(date,text),radar_meeting_private.topic_text(text,integer) from public,anon,authenticated;
revoke all on function public.radar_topic_propose(date,text,text[],integer,text,text,bigint),public.radar_topic_vote(date,text,bigint,text),public.radar_topic_list(date),public.radar_topic_finalize(date,jsonb),public.radar_topic_override(date,text,bigint,text),public.radar_topic_quota(date,text,integer,text) from public,anon,authenticated;
grant execute on function public.radar_topic_propose(date,text,text[],integer,text,text,bigint),public.radar_topic_vote(date,text,bigint,text),public.radar_topic_list(date),public.radar_topic_finalize(date,jsonb),public.radar_topic_override(date,text,bigint,text),public.radar_topic_quota(date,text,integer,text) to authenticated;
commit;
