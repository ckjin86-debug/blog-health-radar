-- Preserve dated source integrity for both vote systems without synthetic vote sessions.
begin;
set local lock_timeout='5s';
do $migration$
declare old_body text; new_body text; current_hash text;
begin
 select pg_get_functiondef(oid),md5(prosrc) into old_body,current_hash
 from pg_proc where oid='public.radar_learning_daily(date,jsonb)'::regprocedure;
 if current_hash is distinct from '3a43aff6af210cb52c7d3b0bd96b6df8' then
  raise exception 'Unexpected daily learning function; inspect migration order';
 end if;
 alter table radar_meeting_private.learning_daily
  add column legacy_source_date date,
  add column slot_source_date date;
 -- Every existing daily row already has a valid legacy source under the old FK.
 update radar_meeting_private.learning_daily set legacy_source_date=work_date;
 alter table radar_meeting_private.learning_daily
  add constraint learning_daily_legacy_source_fk foreign key(legacy_source_date)
   references radar_meeting_private.topic_vote_sessions(session_date),
  add constraint learning_daily_slot_source_fk foreign key(slot_source_date)
   references radar_meeting_private.slot_days(session_date),
  add constraint learning_daily_exact_source_ck check(
   (legacy_source_date is not distinct from work_date and slot_source_date is null)
   or (slot_source_date is not distinct from work_date and legacy_source_date is null)
  ),
  drop constraint learning_daily_work_date_fkey;
 new_body:=replace(old_body,
  'learning_daily(work_date,author_id,author_role,synthesis,source_snapshot)',
  'learning_daily(work_date,author_id,author_role,synthesis,source_snapshot,legacy_source_date,slot_source_date)');
 new_body:=replace(new_body,
  'jsonb_build_object(''proposals'',src->''proposals'',''results'',src->''results''));',
  'jsonb_build_object(''proposals'',src->''proposals'',''results'',src->''results''),case when not is_slot then p_date end,case when is_slot then p_date end);');
 if new_body=old_body or position('case when is_slot then p_date end' in new_body)=0 then
  raise exception 'Could not update the daily learning source references';
 end if;
 execute new_body;
end
$migration$;
commit;
