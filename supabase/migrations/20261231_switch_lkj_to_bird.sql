-- 2026-12-19 KST: Switch LKJ blog (leejian-) and Jian video (jian clip) owner from 'click' to 'bird'
-- from 2026-12-20 onward at user request (trial of new AI 'bird').
-- (2026-12-19 is kept as 'click' because click already produced that day's output.)
-- Keeps the 2026-12-19 instinct unification (bbinvest_ / ckjin86 -> instinct)
-- and the 2026-12-12 day_of_mylife -> keyring rule unchanged.
begin;

create or replace function radar_meeting_private.slot_owner_at(d date, b text, j integer)
returns text language sql immutable set search_path='' as $$
 select case
   when d<date '2026-12-09' then radar_meeting_private.slot_owner(b,j)
   when b='day_of_mylife' and d>=date '2026-12-12' then 'keyring'
   when b in ('bbinvest_','ckjin86') and d>=date '2026-12-19' then 'instinct'
   when b in ('bbinvest_','day_of_mylife','ckjin86') then 'gemini'
   when b='within718' then 'muse'
   when b='leejian-' and d>=date '2026-12-20' then 'bird'
   when b='leejian-' and d>=date '2026-12-13' then 'click'
   when b='leejian-' then 'que'
   when b='in2man' then 'pickle'
 end
$$;

create or replace function production_private.video_pd_assigned_owner(p_channel text, p_date date, p_config jsonb, p_default text)
returns text language sql immutable set search_path='' as $$
 select case
   when p_channel='jian' and p_date>=date '2026-12-07' and coalesce(p_config->>'youtube','')='' and coalesce(p_config->>'clip','')<>'' then
     case
       when p_date>=date '2026-12-20' then 'bird'
       when p_date>=date '2026-12-13' then 'click'
       else 'que'
     end
   else production_private.video_pd_owner(p_default)
 end
$$;

commit;
