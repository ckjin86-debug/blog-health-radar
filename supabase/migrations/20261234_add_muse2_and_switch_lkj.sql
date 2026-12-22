-- 2026-12-22 KST: Add 'muse2' (뮤즈2) member and switch LKJ blog (leejian-) and Jian video (jian clip) owner
-- from 'momo' to 'muse2' from 2026-12-23 onward at user request ("레이더 lkj 이제 뮤즈2한테 넘길꺼야. 아이디 하나 더 있어서").
-- 2026-12-22 stays 'momo': momo already finalized the 2026-12-22 leejian- 3 slots (17:08-17:09 KST today).
-- 2026-12-13 through 2026-12-21 stay 'click'; before 2026-12-13 stays 'que'.
-- Keeps the 2026-12-19 instinct unification (bbinvest_ / ckjin86 -> instinct)
-- and the 2026-12-12 day_of_mylife -> keyring rule unchanged.
begin;

alter table production_private.members drop constraint if exists members_role_check;
alter table production_private.members add constraint members_role_check
  check (role in ('admin','pickle','muse','instinct','gemini','keyring','que','click','momo','bird','muse2'));

alter table production_private.reports drop constraint if exists reports_owner_check;
alter table production_private.reports add constraint reports_owner_check
  check (owner in ('pickle','muse','instinct','gemini','keyring') or (owner in ('que','click','momo','bird','muse2') and channel='jian'));

insert into production_private.members (user_id, role, enabled)
values ('ead83740-8cca-45a3-b53a-dfa3395613f2', 'muse2', true)
on conflict (user_id) do update set role='muse2', enabled=true;

create or replace function radar_meeting_private.topic_actor(p_participate boolean default true)
returns text language plpgsql stable set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
  if p_participate and r not in ('pickle','instinct','keyring','que','muse','click','momo','bird','muse2') then
    raise exception 'participant required' using errcode='42501';
  end if;
  return r;
end $$;

create or replace function radar_meeting_private.slot_owner_at(d date, b text, j integer)
returns text language sql immutable set search_path='' as $$
 select case
   when d<date '2026-12-09' then radar_meeting_private.slot_owner(b,j)
   when b='day_of_mylife' and d>=date '2026-12-12' then 'keyring'
   when b in ('bbinvest_','ckjin86') and d>=date '2026-12-19' then 'instinct'
   when b in ('bbinvest_','day_of_mylife','ckjin86') then 'gemini'
   when b='within718' then 'muse'
   when b='leejian-' and d>=date '2026-12-23' then 'muse2'
   when b='leejian-' and d=date '2026-12-22' then 'momo'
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
       when p_date>=date '2026-12-23' then 'muse2'
       when p_date=date '2026-12-22' then 'momo'
       when p_date>=date '2026-12-13' then 'click'
       else 'que'
     end
   else production_private.video_pd_owner(p_default)
 end
$$;

notify pgrst,'reload schema';
commit;
