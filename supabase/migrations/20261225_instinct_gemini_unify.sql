-- 2026-12-19 KST: Unify bbinvest_ / ckjin86 owner from 'gemini' to 'instinct' from 2026-12-19
-- so instinct account can propose candidates, reply feedback, and manage production directly.
begin;

create or replace function radar_meeting_private.slot_owner_at(d date, b text, j integer)
returns text language sql immutable set search_path='' as $$
 select case
   when d<date '2026-12-09' then radar_meeting_private.slot_owner(b,j)
   when b='day_of_mylife' and d>=date '2026-12-12' then 'keyring'
   when b in ('bbinvest_','ckjin86') and d>=date '2026-12-19' then 'instinct'
   when b in ('bbinvest_','day_of_mylife','ckjin86') then 'gemini'
   when b='within718' then 'muse'
   when b='leejian-' and d>=date '2026-12-13' then 'click'
   when b='leejian-' then 'que'
   when b='in2man' then 'pickle'
 end
$$;

commit;
