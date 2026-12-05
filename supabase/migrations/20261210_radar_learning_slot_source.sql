-- Daily learning must use the authoritative topic source for the same date.
-- Replacing this function preserves its existing owner and grants. No rows are changed.
begin;
create or replace function public.radar_learning_daily(p_date date,p_synthesis jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); b text; src jsonb; day_status text; slot_finalized_at timestamptz; slot_results jsonb; is_slot boolean;
begin
 if r not in ('instinct','admin') then raise exception 'synthesis owner required' using errcode='42501'; end if;
 if p_date is null or p_date<>radar_meeting_private.learning_today() or (statement_timestamp() at time zone 'Asia/Seoul')::time<time '09:00' then raise exception 'today after 09:00 KST required'; end if;
 is_slot:=radar_meeting_private.slot_active(p_date);
 if is_slot then
  select finalized_at,results into slot_finalized_at,slot_results
  from radar_meeting_private.slot_days where session_date=p_date for update;
  if slot_finalized_at is null then raise exception 'finalize topics first'; end if;
 else
  select status into day_status from radar_meeting_private.topic_vote_sessions where session_date=p_date for update;
  if day_status is distinct from 'finalized' then raise exception 'finalize topics first'; end if;
 end if;
 if jsonb_typeof(p_synthesis) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_synthesis))<>6 then raise exception 'six blog synthesis required'; end if;
 foreach b in array radar_meeting_private.topic_blogs() loop
  if jsonb_typeof(p_synthesis->b) is distinct from 'object' then raise exception 'missing blog synthesis %',b; end if;
  perform radar_meeting_private.learning_text(p_synthesis->b->>'common',10000);
  perform radar_meeting_private.learning_text(p_synthesis->b->>'conflicts',10000);
  perform radar_meeting_private.learning_text(p_synthesis->b->>'action',10000);
  perform radar_meeting_private.learning_text(p_synthesis->b->>'reason',10000);
 end loop;
 if is_slot then
  select jsonb_build_object('results',slot_results,'proposals',coalesce(jsonb_agg(
    jsonb_build_object('id',p.id,'blog_id',p.blog_id,'slot',p.slot,'topics',jsonb_build_array(p.topic),
     'members',coalesce((select jsonb_agg(jsonb_build_object('role',m.author_role,'reason',m.reason,'previous_review',m.review)
       order by m.created_at,m.author_role) from radar_meeting_private.slot_members m where m.proposal_id=p.id),'[]'::jsonb),
     'vote_details',coalesce((select jsonb_agg(jsonb_build_object('role',v.voter_role,'reason',v.reason)
       order by v.created_at,v.voter_role) from radar_meeting_private.slot_ballots v where v.proposal_id=p.id),'[]'::jsonb))
    order by p.blog_id,p.slot,p.id),'[]'::jsonb)) into src
  from radar_meeting_private.slot_candidates p where p.session_date=p_date;
 else
  select jsonb_build_object('results',s.results,'proposals',coalesce((
   select jsonb_agg(jsonb_build_object('id',p.id,'blog_id',p.blog_id,'topics',p.topics,'publish_count',p.publish_count,'author_role',p.author_role,
    'members',coalesce((select jsonb_agg(jsonb_build_object('role',m.author_role,'reason',m.reason,'previous_review',m.previous_review) order by m.joined_at) from radar_meeting_private.topic_proposal_members m where m.proposal_id=p.id),'[]'::jsonb),
    'vote_details',coalesce((select jsonb_agg(jsonb_build_object('role',v.voter_role,'reason',v.reason) order by v.created_at) from radar_meeting_private.topic_votes v where v.proposal_id=p.id),'[]'::jsonb)) order by p.id)
   from radar_meeting_private.topic_proposals p where p.session_date=p_date),'[]'::jsonb)) into src
  from radar_meeting_private.topic_vote_sessions s where s.session_date=p_date;
 end if;
 -- Store actual source records, without user-relative flags or identity IDs.
 insert into radar_meeting_private.learning_daily(work_date,author_id,author_role,synthesis,source_snapshot)
 values(p_date,auth.uid(),r,p_synthesis,jsonb_build_object('proposals',src->'proposals','results',src->'results'));
end $$;

commit;
