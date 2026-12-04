-- Dec 5–7 (inclusive), 2026 KST pilot. Only changes the decision checkpoint.
-- Keep the matching selected-date UI cutoff in docs/production/video-pd.js in sync.
-- Does not modify review intake, existing records, function privileges, or production report hours.
begin;
create or replace function public.production_v4_video_pd_decide(p_review bigint,p_decision text,p_reason text,p_action text)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=production_private.video_pd_role(); v production_private.video_pd_reviews%rowtype; l production_private.video_pd_links%rowtype; x production_private.video_pd_reports%rowtype; last_id bigint; n bigint; kst_today date:=production_private.video_pd_today(); opens time;
begin
 select * into v from production_private.video_pd_reviews where id=p_review;
 if not found then raise exception 'review missing'; end if;
 select * into l from production_private.video_pd_links where id=v.link_id;
 select * into x from production_private.video_pd_reports where id=l.report_id;
 if r is distinct from x.pd_role then raise exception 'original assigned PD required' using errcode='42501'; end if;
 -- The slot's own KST review date determines its checkpoint; prior-day decisions remain available.
 opens:=case when l.review_date between date '2026-12-05' and date '2026-12-07' then time '08:30' else time '08:00' end;
 if kst_today<l.review_date or (kst_today=l.review_date and production_private.video_pd_time()<opens) then
  raise exception 'decisions open % KST',left(opens::text,5);
 end if;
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
commit;
