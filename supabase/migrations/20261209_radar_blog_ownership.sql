-- 2026-12-05 KST: apply approved blog-level production ownership to the existing slot pilot.
-- Leave slot count, dates, roles/permissions, candidates, ballots and historical results alone.
begin;
create or replace function radar_meeting_private.slot_owner(b text,j integer)
returns text language sql immutable set search_path='' as $$
 select case
   when b in ('bbinvest_','within718','day_of_mylife') then 'gemini'
   when b in ('ckjin86','in2man','leejian-') then 'pickle'
   else null
 end
$$;
do $$
begin
 if exists (
   select 1
   from (values ('bbinvest_','gemini'),('within718','gemini'),('day_of_mylife','gemini'),
                ('ckjin86','pickle'),('in2man','pickle'),('leejian-','pickle')) as plan(blog_id,owner_role)
   cross join generate_series(1,2) as s(slot)
   where radar_meeting_private.slot_owner(plan.blog_id,s.slot) is distinct from plan.owner_role
 ) then
   raise exception 'Unexpected production ownership for a pilot slot';
 end if;
end
$$;
commit;

select plan.blog_id, array_agg(radar_meeting_private.slot_owner(plan.blog_id,s.slot) order by s.slot) as owners
from (values ('bbinvest_'),('within718'),('day_of_mylife'),('ckjin86'),('in2man'),('leejian-')) as plan(blog_id)
cross join generate_series(1,2) as s(slot)
group by plan.blog_id order by plan.blog_id;
