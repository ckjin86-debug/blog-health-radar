-- Append-only production handoff; original finalization, candidates and ballots stay unchanged.
begin;
create table radar_meeting_private.approved_topic_replacements (
 id bigint generated always as identity primary key,
 session_date date not null references radar_meeting_private.slot_days(session_date),
 blog_id text not null,
 slot integer not null check(slot in (1,2)),
 topic text not null,
 reason text not null,
 recorded_by uuid not null,
 approved_at timestamptz not null default now()
);
create index on radar_meeting_private.approved_topic_replacements(session_date,blog_id,slot,id desc);
alter table radar_meeting_private.approved_topic_replacements enable row level security;
revoke all on radar_meeting_private.approved_topic_replacements from public,anon,authenticated;
revoke all on sequence radar_meeting_private.approved_topic_replacements_id_seq from public,anon,authenticated;
create function public.radar_topic_approved_replacement(p_date date,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
 b text; j int; t text; why text; result jsonb;
begin
 if p_date is null or not radar_meeting_private.slot_split_pilot(p_date) then
  raise exception '1+1 운영 회차를 확인해 주세요.';
 end if;
 if p_action='save' then
  if r is distinct from 'admin' then
   raise exception '운영자만 승인 대체안을 기록할 수 있습니다.' using errcode='42501';
  end if;
  if not exists(select 1 from radar_meeting_private.slot_days where session_date=p_date and finalized_at is not null) then
   raise exception '확정이 끝난 회차에서만 기록할 수 있습니다.';
  end if;
  if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>20000 then raise exception '입력을 확인해 주세요.'; end if;
  b:=p_data->>'blog'; j:=case when p_data->>'slot' in ('1','2') then (p_data->>'slot')::int end;
  if b is null or not (b=any(radar_meeting_private.topic_blogs())) or j is null then raise exception '블로그·슬롯을 확인해 주세요.'; end if;
  t:=radar_meeting_private.topic_text(p_data->>'topic',300);
  why:=radar_meeting_private.topic_text(p_data->>'reason',3000);
  perform pg_catalog.pg_advisory_xact_lock(9241222,p_date-date '2000-01-01');
  if not exists(select 1 from (select topic,reason from radar_meeting_private.approved_topic_replacements
    where session_date=p_date and blog_id=b and slot=j order by id desc limit 1) last
    where last.topic=t and last.reason=why) then
   insert into radar_meeting_private.approved_topic_replacements(session_date,blog_id,slot,topic,reason,recorded_by)
   values(p_date,b,j,t,why,auth.uid());
  end if;
 elsif p_action is distinct from 'list' then
  raise exception '지원하지 않는 요청입니다.';
 end if;
 select coalesce(jsonb_object_agg(k,h),'{}'::jsonb) into result from (
  select blog_id||'|'||slot k,jsonb_agg(jsonb_build_object('topic',topic,'reason',reason,
   'approved_at',approved_at,'approved_by','운영자') order by id desc) h
  from radar_meeting_private.approved_topic_replacements where session_date=p_date
  group by blog_id,slot
 ) grouped;
 return result;
end $$;
revoke all on function public.radar_topic_approved_replacement(date,text,jsonb) from public,anon,authenticated;
grant execute on function public.radar_topic_approved_replacement(date,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
