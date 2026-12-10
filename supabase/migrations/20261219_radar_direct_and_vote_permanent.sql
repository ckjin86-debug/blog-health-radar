-- Keep one owner-selected slot and one voted slot from the 12/12 KST round.
-- Preserve the original helper's signature and grants and all existing rows.
begin;
create or replace function radar_meeting_private.slot_split_pilot(d date) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(d >= date '2026-12-12',false)
$$;
commit;
