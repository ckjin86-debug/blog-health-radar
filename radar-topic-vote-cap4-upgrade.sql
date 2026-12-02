-- Topic vote publish-count cap raise 2 -> 4 (operator decision 2026-12-02). One-time.
begin;
alter table radar_meeting_private.topic_proposals drop constraint topic_proposals_publish_count_check;
alter table radar_meeting_private.topic_proposals add constraint topic_proposals_publish_count_check check(publish_count between 1 and 4);
create or replace function public.radar_topic_propose(p_date date,p_blog text,p_topics text[],p_count integer,p_reason text,p_review text,p_join_id bigint default null)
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
create or replace function public.radar_topic_quota(p_date date,p_blog text,p_count integer,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.topic_actor(false); s radar_meeting_private.topic_vote_sessions; old_item jsonb; item jsonb;
begin
 if r not in ('instinct','admin') then raise exception 'quota editor required' using errcode='42501'; end if;
 s:=radar_meeting_private.topic_lock(p_date,'finalized');
 p_reason:=radar_meeting_private.topic_text(p_reason,10000); old_item:=s.results->p_blog;
 if old_item is null or p_count is null or p_count not between 0 and 4 then raise exception 'invalid quota'; end if;
 if (old_item->>'current_count')::integer=p_count then raise exception 'no count change'; end if;
 item:=jsonb_set(old_item,'{current_count}',to_jsonb(p_count),false);
 update radar_meeting_private.topic_vote_sessions set results=jsonb_set(results,array[p_blog],item,false) where session_date=p_date;
 insert into radar_meeting_private.topic_result_history(session_date,blog_id,actor_id,actor_role,event,old_result,new_result,reason) values(p_date,p_blog,auth.uid(),r,'quota',old_item,item,p_reason);
end $$;
commit;
