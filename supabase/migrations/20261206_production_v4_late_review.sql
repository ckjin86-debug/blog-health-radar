-- Keep 08:00 as the PD decision checkpoint, not a same-day submission cutoff.
begin;
create or replace function public.production_v4_video_pd_review(p_link bigint,p_access text,p_observed text,p_opinion text,p_suggestion text)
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
 if l.state<>'posted' or l.review_date is distinct from production_private.video_pd_today() or production_private.video_pd_time()<time '07:00' then raise exception 'posted video review date and 07:00 KST start required'; end if;
 if p_access is null or p_access not in ('full','partial','unavailable') then raise exception 'access level required'; end if;
 insert into production_private.video_pd_reviews(link_id,author_role,actor,access_level,observed,opinion,suggestion)
 values(p_link,r,auth.uid(),p_access,production_private.video_pd_text(p_observed,6000),production_private.video_pd_text(p_opinion,8000),production_private.video_pd_text(p_suggestion,8000)) returning id into n;
 return n;
end $$;
commit;
