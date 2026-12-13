-- Private preparation for the existing Instinct role. No change to voting or finalized rounds.
begin;
create table radar_meeting_private.hub_topic_drafts (
 session_date date not null, blog_id text not null, slot integer not null check(slot in(1,2)),
 topic text not null, reason text not null, review text not null,
 updated_by uuid not null, updated_at timestamptz not null default now(),
 primary key(session_date,blog_id,slot)
);
create table radar_meeting_private.hub_final_drafts (
 session_date date primary key, choices jsonb not null,
 updated_by uuid not null, updated_at timestamptz not null default now()
);
alter table radar_meeting_private.hub_topic_drafts enable row level security;
alter table radar_meeting_private.hub_final_drafts enable row level security;
revoke all on radar_meeting_private.hub_topic_drafts,radar_meeting_private.hub_final_drafts from public,anon,authenticated;

create function public.radar_topic_hub_draft(p_date date,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t date:=radar_meeting_private.slot_now()::date;
 b text; j integer; k text; v jsonb; c jsonb:='{}'::jsonb;
begin
 if radar_meeting_private.member_role() is distinct from 'instinct' then
  raise exception '인스팅트 허브 전용입니다.' using errcode='42501';
 end if;
 if p_date is null or p_date not between t and t+1 or p_date<date '2026-12-13'
    or not radar_meeting_private.slot_split_pilot(p_date) then
  raise exception '허브는 오늘 또는 다음 회차만 이용할 수 있습니다.';
 end if;
 if p_action='get' then
  return jsonb_build_object(
   'slots',coalesce((select jsonb_object_agg(blog_id||'|'||slot,jsonb_build_object('topic',topic,'reason',reason,'review',review))
      from radar_meeting_private.hub_topic_drafts where session_date=p_date),'{}'::jsonb),
   'choices',coalesce((select choices from radar_meeting_private.hub_final_drafts where session_date=p_date),'{}'::jsonb));
 end if;
 perform pg_catalog.pg_advisory_xact_lock(9241213,p_date-date '2000-01-01');
 if exists(select 1 from radar_meeting_private.slot_days where session_date=p_date and finalized_at is not null) then
  raise exception '이미 확정된 회차는 수정할 수 없습니다.';
 end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>200000 then raise exception '허브 입력을 확인해 주세요.'; end if;
 if p_action='slot' then
  b:=p_data->>'blog'; j:=(p_data->>'slot')::int;
  if b is null or not(b=any(radar_meeting_private.topic_blogs())) or j is null or j not in (1,2) then raise exception '잘못된 블로그 또는 슬롯입니다.'; end if;
  if exists(select 1 from radar_meeting_private.slot_candidates where session_date=p_date and blog_id=b and slot=j) then
   raise exception '이미 등록된 주제는 허브에서 수정할 수 없습니다.';
  end if;
  insert into radar_meeting_private.hub_topic_drafts(session_date,blog_id,slot,topic,reason,review,updated_by)
  values(p_date,b,j,radar_meeting_private.topic_text(p_data->>'topic',300),
    radar_meeting_private.topic_text(p_data->>'reason',10000),radar_meeting_private.topic_text(p_data->>'review',10000),auth.uid())
  on conflict(session_date,blog_id,slot) do update set topic=excluded.topic,reason=excluded.reason,review=excluded.review,updated_by=excluded.updated_by,updated_at=now();
 elsif p_action='choices' then
  if jsonb_typeof(p_data->'choices') is distinct from 'object' then raise exception '확정안을 확인해 주세요.'; end if;
  for k,v in select key,value from jsonb_each(p_data->'choices') loop
   if not (split_part(k,'|',1)=any(radar_meeting_private.topic_blogs())) or split_part(k,'|',2) not in ('1','2')
    or k<>split_part(k,'|',1)||'|'||split_part(k,'|',2) or jsonb_typeof(v) is distinct from 'object'
    or coalesce(v->>'proposal_id','') !~ '^[0-9]{0,16}$' or coalesce(v->>'use_hub','false') not in ('true','false')
    or char_length(coalesce(v->>'reason',''))>10000 then raise exception '확정안 슬롯을 확인해 주세요.'; end if;
   c:=jsonb_set(c,array[k],jsonb_build_object('proposal_id',nullif(v->>'proposal_id','')::bigint,'use_hub',coalesce((v->>'use_hub')::boolean,false),'reason',coalesce(v->>'reason','')));
  end loop;
  insert into radar_meeting_private.hub_final_drafts(session_date,choices,updated_by) values(p_date,c,auth.uid())
  on conflict(session_date) do update set choices=excluded.choices,updated_by=excluded.updated_by,updated_at=now();
 else
  raise exception '지원하지 않는 허브 작업입니다.';
 end if;
 return jsonb_build_object('saved',true);
end $$;
revoke all on function public.radar_topic_hub_draft(date,text,jsonb) from public,anon,authenticated;
grant execute on function public.radar_topic_hub_draft(date,text,jsonb) to authenticated;

do $mig$
declare f text:=pg_get_functiondef('public.radar_topic_slot_write(date,text,text,integer,jsonb)'::regprocedure);
 a text; patch text; i int:=0;
begin
 for a,patch in values
 ($a$ if p_action='finalize' and radar_meeting_private.slot_split_pilot(p_date) and r in ('instinct','admin')$a$,
  $p$ if p_action='finalize' and r in ('instinct','admin') and radar_meeting_private.slot_split_pilot(p_date) and p_date>=date '2026-12-13' then
     perform pg_catalog.pg_advisory_xact_lock(9241213,p_date-date '2000-01-01');
   end if;
   if p_action='finalize' and radar_meeting_private.slot_split_pilot(p_date) and r in ('instinct','admin')$p$),
 ($a$   f:=p_data->'choices'->(b||'|'||j);$a$,
  $p$   f:=p_data->'choices'->(b||'|'||j);
   if f->>'use_hub'='true' then
    if r<>'instinct' or p_date<date '2026-12-13' or not radar_meeting_private.slot_split_pilot(p_date) then
     raise exception '인스팅트 허브 전용입니다.' using errcode='42501';
    end if;
    if exists(select 1 from radar_meeting_private.slot_candidates where session_date=p_date and blog_id=b and slot=j) then
     raise exception '이미 등록된 주제 또는 표가 있는 슬롯은 허브 보완으로 바꿀 수 없습니다.';
    end if;
    select topic,review into title,rv from radar_meeting_private.hub_topic_drafts where session_date=p_date and blog_id=b and slot=j;
    if not found then raise exception '먼저 허브 보완안을 저장하세요.'; end if;
    if exists(select 1 from radar_meeting_private.slot_candidates where session_date=p_date and blog_id=b and topic_key=lower(regexp_replace(title,'[[:space:]]+',' ','g'))) then
     raise exception '같은 블로그에 중복 주제가 있습니다.';
    end if;
    if exists(select 1 from radar_meeting_private.hub_topic_drafts h where h.session_date=p_date and h.blog_id=b and h.slot<>j
       and p_data->'choices'->(b||'|'||h.slot)->>'use_hub'='true'
       and lower(regexp_replace(h.topic,'[[:space:]]+',' ','g'))=lower(regexp_replace(title,'[[:space:]]+',' ','g'))) then
     raise exception '같은 블로그의 허브 보완안이 중복됩니다.';
    end if;
    why:=radar_meeting_private.topic_text(coalesce(nullif(btrim(f->>'reason'),''),(select reason from radar_meeting_private.hub_topic_drafts where session_date=p_date and blog_id=b and slot=j)),10000);
    topics:=array_append(topics,title);
    chosen:=jsonb_build_object('slot',j,'status','confirmed','method','hub','reason','허브 공석 보완(투표 미실시) · '||why,
      'owner',radar_meeting_private.slot_owner_at(p_date,b,j),'topic',title,'votes',0,'review',rv,'ledger_id',p_date::text||'|'||b||'|'||j);
    sr:=sr||jsonb_build_array(chosen);
    continue;
   end if;$p$)
 loop
  i:=i+1;
  if length(f)-length(replace(f,a,''))<>length(a) then raise exception 'Unexpected Hub deployment anchor %',i; end if;
  f:=replace(f,a,patch);
 end loop;
 execute f;
end $mig$;
notify pgrst,'reload schema';
commit;
