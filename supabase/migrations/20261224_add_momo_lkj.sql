-- 2026-12-18 KST: Add 'momo' member and assign leejian- (LKJ blog + jian video) from 2026-12-20 (keep click through 2026-12-19).
begin;

alter table production_private.members drop constraint if exists members_role_check;
alter table production_private.members add constraint members_role_check
  check (role in ('admin','pickle','muse','instinct','gemini','keyring','que','click','momo'));

alter table production_private.reports drop constraint if exists reports_owner_check;
alter table production_private.reports add constraint reports_owner_check
  check (owner in ('pickle','muse','instinct','gemini','keyring') or (owner in ('que','click','momo') and channel='jian'));

insert into production_private.members (user_id, role, enabled)
values ('b9a6fbb5-72ae-447a-bb42-46fc17266009', 'momo', true)
on conflict (user_id) do update set role='momo', enabled=true;

create or replace function radar_meeting_private.topic_actor(p_participate boolean default true)
returns text language plpgsql stable set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
  if p_participate and r not in ('pickle','instinct','keyring','que','muse','click','momo') then
    raise exception 'participant required' using errcode='42501';
  end if;
  return r;
end $$;

create or replace function radar_meeting_private.slot_owner_at(d date, b text, j integer)
returns text language sql immutable set search_path='' as $$
 select case
   when d<date '2026-12-09' then radar_meeting_private.slot_owner(b,j)
   when b='day_of_mylife' and d>=date '2026-12-12' then 'keyring'
   when b in ('bbinvest_','day_of_mylife','ckjin86') then 'gemini'
   when b='within718' then 'muse'
   when b='leejian-' and d>=date '2026-12-20' then 'momo'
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
       when p_date>=date '2026-12-20' then 'momo'
       when p_date>=date '2026-12-13' then 'click'
       else 'que'
     end
   else production_private.video_pd_owner(p_default)
 end
$$;

commit;
