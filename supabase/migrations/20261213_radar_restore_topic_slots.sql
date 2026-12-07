-- Restore independent ballots from Dec 9 KST without switching the Dec 8 legacy round.
begin;
alter table radar_meeting_private.slot_days drop constraint slot_days_session_date_check;
alter table radar_meeting_private.slot_days add constraint slot_days_session_date_check
 check (session_date between date '2026-12-05' and date '2026-12-07' or session_date >= date '2026-12-09');

create or replace function radar_meeting_private.slot_active(d date) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(d between date '2026-12-05' and date '2026-12-07' or d>=date '2026-12-09',false)
$$;

create function radar_meeting_private.slot_owner_at(d date,b text,j integer) returns text
language sql immutable set search_path='' as $$
 select case when d<date '2026-12-09' then radar_meeting_private.slot_owner(b,j)
 when b in ('bbinvest_','day_of_mylife','ckjin86') then 'gemini'
 when b='within718' then 'muse'
 when b='leejian-' then 'que'
 when b='in2man' then 'pickle' end
$$;
revoke all on function radar_meeting_private.slot_owner_at(date,text,integer) from public,anon,authenticated;

-- Preserve deployed bodies and existing ACLs while making ownership date-aware.
do $$
declare fn record; original text; next_def text; old_call constant text:='radar_meeting_private.slot_owner(b,j)';
begin
 for fn in select * from (values
  ('public.radar_topic_list(date)'::regprocedure,1),
  ('public.radar_topic_slot_write(date,text,text,integer,jsonb)'::regprocedure,2)
 ) f(proc,expected) loop
  original:=pg_get_functiondef(fn.proc);
  next_def:=replace(original,old_call,'radar_meeting_private.slot_owner_at(p_date,b,j)');
  if (length(original)-length(replace(original,old_call,'')))/length(old_call)<>fn.expected then
   raise exception 'unexpected slot ownership call count in %',fn.proc;
  end if;
  if fn.expected=2 then
   next_def:=replace(next_def,'current KST pilot date required','current KST slot date required');
  end if;
  execute next_def;
 end loop;
end $$;

notify pgrst,'reload schema';
commit;
