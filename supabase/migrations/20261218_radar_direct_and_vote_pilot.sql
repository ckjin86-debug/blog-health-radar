-- Seven KST rounds only; previous and later rounds use the existing ballot.
begin;
create table radar_meeting_private.slot_layout_pilot(
 effective_date date not null,
 blog_id text not null, direct_slot integer not null check (direct_slot in (1,2)),
 direction text not null check (char_length(direction)<=240),
 primary key(effective_date,blog_id)
);
alter table radar_meeting_private.slot_layout_pilot enable row level security;
revoke all on radar_meeting_private.slot_layout_pilot from public,anon,authenticated;

create function radar_meeting_private.slot_split_pilot(d date) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(d between date '2026-12-12' and date '2026-12-18',false)
$$;
create function radar_meeting_private.slot_split_layout(d date,b text) returns jsonb
language sql stable set search_path='' as $$
 select coalesce((select jsonb_build_object('direct_slot',x.direct_slot,'direction',x.direction)
  from radar_meeting_private.slot_layout_pilot x where x.blog_id=b and x.effective_date<=d
  order by x.effective_date desc limit 1),jsonb_build_object('direct_slot',2,'direction',''))
$$;
create function radar_meeting_private.slot_split_owner(d date,b text,j integer,r text) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(r=radar_meeting_private.slot_owner_at(d,b,j)
   or (r='instinct' and radar_meeting_private.slot_owner_at(d,b,j)='gemini'),false)
$$;
revoke all on function radar_meeting_private.slot_split_pilot(date),radar_meeting_private.slot_split_layout(date,text),radar_meeting_private.slot_split_owner(date,text,integer,text) from public,anon,authenticated;

-- Patch the already-installed functions with guarded exact anchors, retaining exposed signatures and ACLs.
do $mig$
declare
 f text;
 a text;
 b text;
 i int;
 anchors text[]:=array[
   $a$'blog_id',b,'slot',j,'owner',radar_meeting_private.slot_owner_at(p_date,b,j),$a$,
   $a$return jsonb_build_object('role',r,'date',p_date,'phase',radar_meeting_private.slot_phase(p_date,d.finalized_at),$a$
 ];
 replacements text[]:=array[
   $r$'blog_id',b,'slot',j,'owner',radar_meeting_private.slot_owner_at(p_date,b,j),
  'mode',case when radar_meeting_private.slot_split_pilot(p_date) then
    case when (radar_meeting_private.slot_split_layout(p_date,b)->>'direct_slot')::int=j then 'direct' else 'vote' end end,
  'direction',case when radar_meeting_private.slot_split_pilot(p_date) and
    (radar_meeting_private.slot_split_layout(p_date,b)->>'direct_slot')::int<>j
    then radar_meeting_private.slot_split_layout(p_date,b)->>'direction' end,
  'can_direct',radar_meeting_private.slot_split_pilot(p_date) and radar_meeting_private.slot_split_owner(p_date,b,j,r),$r$,
   $r$return jsonb_build_object('role',r,'date',p_date,'phase',radar_meeting_private.slot_phase(p_date,d.finalized_at),
  'can_configure_split',radar_meeting_private.slot_split_pilot(p_date) and p_date=radar_meeting_private.slot_now()::date+1,$r$
 ];
begin
 f:=pg_get_functiondef('public.radar_topic_list(date)'::regprocedure);
 for i in 1..cardinality(anchors) loop
  a:=anchors[i]; b:=replacements[i];
  if (length(f)-length(replace(f,a,'')))/length(a)<>1 then raise exception 'unrecognized topic list anchor %',i; end if;
  f:=replace(f,a,b);
 end loop;
 execute f;
 f:=pg_get_functiondef('public.radar_topic_slot_write(date,text,text,integer,jsonb)'::regprocedure);
 anchors:=array[
  $a$ if p_action='finalize' then r:=radar_meeting_private.topic_actor(false); end if;$a$,
  $a$ select * into d from radar_meeting_private.slot_days where session_date=p_date for update;$a$,
  $a$   f:=p_data->'choices'->(b||'|'||j);$a$,
  $a$    if votes<>best then raise exception 'candidate is not top voted'; end if;
    why:=case when best=0 or ties>1 then radar_meeting_private.topic_text(f->>'reason',10000)$a$,
  $a$   sr:=sr||jsonb_build_array(chosen);$a$
 ];
 replacements:=array[
  $r$ if p_action='finalize' then r:=radar_meeting_private.topic_actor(false); end if;
 if p_action='layout' then
  if not radar_meeting_private.slot_split_pilot(p_date) or p_date<>radar_meeting_private.slot_now()::date+1 then
    raise exception '슬롯 배정은 대상 회차 전날만 변경할 수 있습니다.';
  end if;
  if p_blog is null or not(p_blog=any(radar_meeting_private.topic_blogs())) or p_slot is null or p_slot not in (1,2) then raise exception 'invalid layout'; end if;
  if not radar_meeting_private.slot_split_owner(p_date,p_blog,p_slot,r) then raise exception 'slot owner required' using errcode='42501'; end if;
  insert into radar_meeting_private.slot_layout_pilot(effective_date,blog_id,direct_slot,direction)
   values(p_date,p_blog,p_slot,btrim(coalesce(p_data->>'direction','')))
   on conflict(effective_date,blog_id) do update set direct_slot=excluded.direct_slot,direction=excluded.direction;
  return null;
 end if;
 if p_action is distinct from 'finalize' and radar_meeting_private.slot_split_pilot(p_date)
   and p_blog=any(radar_meeting_private.topic_blogs()) and p_slot in (1,2) then
   if (radar_meeting_private.slot_split_layout(p_date,p_blog)->>'direct_slot')::int=p_slot then
    if p_action is distinct from 'direct' then raise exception '직접 선정 슬롯에는 공동 후보나 투표를 등록할 수 없습니다.'; end if;
    if not radar_meeting_private.slot_split_owner(p_date,p_blog,p_slot,r) then raise exception 'slot owner required' using errcode='42501'; end if;
    p_action:='propose';
   elsif p_action='direct' then
    raise exception '공동 투표 슬롯에는 직접 선정 주제를 등록할 수 없습니다.';
   end if;
 end if;$r$,
  $r$ if p_action='finalize' and radar_meeting_private.slot_split_pilot(p_date) and r in ('instinct','admin') and radar_meeting_private.slot_phase(p_date,null)='awaiting_finalization' then
  insert into radar_meeting_private.slot_days(session_date) values(p_date) on conflict do nothing;
 end if;
 select * into d from radar_meeting_private.slot_days where session_date=p_date for update;
 if p_action='propose' and radar_meeting_private.slot_split_pilot(p_date)
   and (radar_meeting_private.slot_split_layout(p_date,p_blog)->>'direct_slot')::int=p_slot
   and exists(select 1 from radar_meeting_private.slot_members m where m.session_date=p_date and m.blog_id=p_blog and m.slot=p_slot
     and (m.actor is distinct from auth.uid() or m.author_role is distinct from r)) then
   raise exception 'direct selection belongs to the account that saved it' using errcode='42501';
 end if;$r$,
  $r$   f:=p_data->'choices'->(b||'|'||j);
   if radar_meeting_private.slot_split_pilot(p_date) and (radar_meeting_private.slot_split_layout(p_date,b)->>'direct_slot')::int=j then
    f:=coalesce((select jsonb_build_object('proposal_id',p.id,'reason',m.reason)
      from radar_meeting_private.slot_candidates p join radar_meeting_private.slot_members m on m.proposal_id=p.id
      where p.session_date=p_date and p.blog_id=b and p.slot=j order by p.id limit 1),
      jsonb_build_object('reason',coalesce(nullif(btrim(f->>'reason'),''),'전담자 직접 선정 주제 미등록')));
   end if;$r$,
  $r$    if votes<>best then raise exception 'candidate is not top voted'; end if;
    why:=case when radar_meeting_private.slot_split_pilot(p_date) and (radar_meeting_private.slot_split_layout(p_date,b)->>'direct_slot')::int=j
      then radar_meeting_private.topic_text(f->>'reason',10000)
      when best=0 or ties>1 then radar_meeting_private.topic_text(f->>'reason',10000)$r$,
  $r$   if radar_meeting_private.slot_split_pilot(p_date) then
     chosen:=chosen||jsonb_build_object('method',case when (radar_meeting_private.slot_split_layout(p_date,b)->>'direct_slot')::int=j then 'direct' else 'vote' end);
   end if;
   sr:=sr||jsonb_build_array(chosen);$r$
 ];
 for i in 1..cardinality(anchors) loop
  a:=anchors[i]; b:=replacements[i];
  if (length(f)-length(replace(f,a,'')))/length(a)<>1 then raise exception 'unrecognized topic writer anchor %',i; end if;
  f:=replace(f,a,b);
 end loop;
 execute f;
end $mig$;
notify pgrst,'reload schema';
commit;
