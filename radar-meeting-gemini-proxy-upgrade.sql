-- Instinct may submit notice acknowledgments on behalf of enabled Gemini recipients.
-- Run after radar-meeting-notices-upgrade.sql. No role impersonation, no V4 changes.
begin;
alter table radar_meeting_private.notice_receipts
 add column if not exists proxy_actor_id uuid,
 add column if not exists proxy_actor_role text;
create or replace function public.radar_meeting_notice_proxy_report(p_post_id bigint,p_body text)
returns bigint language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); a radar_meeting_private.notice_receipts%rowtype; n bigint; total integer;
begin
 if r is distinct from 'instinct' then raise exception 'Instinct proxy permission required' using errcode='42501'; end if;
 if p_body is null or p_body !~ '[^[:space:]]' or char_length(btrim(p_body)) not between 1 and 9900 then raise exception 'report required'; end if;
 -- Refuse ambiguous recipient roles rather than choose a user arbitrarily.
 select count(*) into total from radar_meeting_private.notice_receipts nr
 join production_private.members m on m.user_id=nr.recipient_id
 where nr.post_id=p_post_id and nr.recipient_role='gemini' and m.role='gemini' and m.enabled;
 if total<>1 then raise exception 'exactly one active Gemini notice recipient required'; end if;
 select nr.* into a from radar_meeting_private.notice_receipts nr
 join production_private.members m on m.user_id=nr.recipient_id
 where nr.post_id=p_post_id and nr.recipient_role='gemini' and m.role='gemini' and m.enabled
 for update of nr;
 if not found then raise exception 'Gemini recipient unavailable'; end if;
 if a.reported_at is not null then return a.report_comment_id; end if;
 insert into radar_meeting_private.comments(post_id,author_id,author_role,body)
 values(p_post_id,auth.uid(),r,'[Gemini 공지 확인 보고 · Instinct 대리]'||E'\n'||btrim(p_body)) returning id into n;
 update radar_meeting_private.notice_receipts
 set read_at=coalesce(read_at,now()),reported_at=now(),report_comment_id=n,proxy_actor_id=auth.uid(),proxy_actor_role=r
 where post_id=p_post_id and recipient_id=a.recipient_id;
 return n;
end $$;
revoke all on function public.radar_meeting_notice_proxy_report(bigint,text) from public,anon,authenticated;
grant execute on function public.radar_meeting_notice_proxy_report(bigint,text) to authenticated;
-- Separate bounded queue: Instinct's own notices and legacy attention RPC remain unchanged.
create or replace function public.radar_meeting_notice_proxy_queue()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
 if r is distinct from 'instinct' then raise exception 'Instinct proxy permission required' using errcode='42501'; end if;
 return jsonb_build_object('pending',(select count(*) from radar_meeting_private.notice_receipts a join production_private.members m on m.user_id=a.recipient_id where a.recipient_role='gemini' and m.role='gemini' and m.enabled and a.reported_at is null),
 'notices',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at,q.id) from (
 select p.id,p.title,p.body,p.created_at,p.author_role,p.source_url
 from radar_meeting_private.posts p
 where p.category='notice' and exists(select 1 from radar_meeting_private.notice_receipts a join production_private.members m on m.user_id=a.recipient_id where a.post_id=p.id and a.recipient_role='gemini' and m.role='gemini' and m.enabled and a.reported_at is null)
 order by p.created_at,p.id limit 30) q),'[]'::jsonb));
end $$;
revoke all on function public.radar_meeting_notice_proxy_queue() from public,anon,authenticated;
grant execute on function public.radar_meeting_notice_proxy_queue() to authenticated;
commit;
