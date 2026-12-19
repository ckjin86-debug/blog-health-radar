-- 2026-12-19 KST: Add 'bird' (버드) member.
-- Keeps LKJ blog (leejian-) and Jian video (jian clip) on 'click' for now; the user may switch the LKJ owner to 'bird' later.
-- Keeps the 2026-12-19 instinct unification (bbinvest_ / ckjin86 -> instinct) and the 2026-12-12 day_of_mylife -> keyring rule unchanged.
begin;

alter table production_private.members drop constraint if exists members_role_check;
alter table production_private.members add constraint members_role_check
  check (role in ('admin','pickle','muse','instinct','gemini','keyring','que','click','momo','bird'));

alter table production_private.reports drop constraint if exists reports_owner_check;
alter table production_private.reports add constraint reports_owner_check
  check (owner in ('pickle','muse','instinct','gemini','keyring') or (owner in ('que','click','momo','bird') and channel='jian'));

insert into production_private.members (user_id, role, enabled)
values ('6def579f-1b30-4038-8f19-bf4c7b0d9d61', 'bird', true)
on conflict (user_id) do update set role='bird', enabled=true;

create or replace function radar_meeting_private.topic_actor(p_participate boolean default true)
returns text language plpgsql stable set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
  if p_participate and r not in ('pickle','instinct','keyring','que','muse','click','momo','bird') then
    raise exception 'participant required' using errcode='42501';
  end if;
  return r;
end $$;

-- slot_owner_at / video_pd_assigned_owner intentionally left as-is (LKJ stays 'click').

notify pgrst,'reload schema';
commit;
