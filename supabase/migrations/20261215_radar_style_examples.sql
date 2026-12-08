-- Operator style examples for authenticated Radar meeting members.
begin;
create table radar_meeting_private.style_examples(
 id bigint generated always as identity primary key,
 operator_id uuid not null,
 source_role text not null check(source_role in ('instinct','pickle','muse','que')),
 title text not null check(char_length(title)<=160),
 original text not null check(char_length(original) between 1 and 30000),
 revised text not null check(char_length(revised) between 1 and 30000),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table radar_meeting_private.style_replies(
 example_id bigint not null references radar_meeting_private.style_examples(id),
 author_id uuid not null, role text not null check(role in ('instinct','gemini','pickle','muse','que')),
 stance text not null check(stance in ('apply','partial','skip')),
 reason text not null check(char_length(reason) between 1 and 3000),
 direction text not null check(char_length(direction) between 1 and 3000),
 updated_at timestamptz not null default now(),
 primary key(example_id,author_id)
);
alter table radar_meeting_private.style_examples enable row level security;
alter table radar_meeting_private.style_replies enable row level security;
revoke all on radar_meeting_private.style_examples,radar_meeting_private.style_replies from public,anon,authenticated;
revoke all on sequence radar_meeting_private.style_examples_id_seq from public,anon,authenticated;

create function radar_meeting_private.style_role() returns text
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
 if r is null or r='riri' then raise exception '회의실 문체 예시 접근 권한이 없습니다.' using errcode='42501'; end if;
 return r;
end $$;

create function public.radar_style_list(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role(); payload jsonb;
begin
 select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc),'[]'::jsonb) into payload from (
  select e.id,e.source_role,e.title,e.original,e.revised,e.created_at,e.updated_at,
   (select coalesce(jsonb_agg(jsonb_build_object('role',c.role,'stance',c.stance,'reason',c.reason,
       'direction',c.direction,'updated_at',c.updated_at,'mine',c.author_id=auth.uid())
       order by c.updated_at,c.author_id),'[]'::jsonb) from radar_meeting_private.style_replies c where c.example_id=e.id) replies
  from radar_meeting_private.style_examples e where p_before is null or e.id<p_before
  order by e.id desc limit 7
 ) z;
 return jsonb_build_object('role',r,'can_edit',r='admin','can_reply',r in ('instinct','gemini','pickle','muse','que'),'examples',payload);
end $$;

create function public.radar_style_save(p_id bigint,p_source_role text,p_title text,p_original text,p_revised text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role(); n bigint;
begin
 if r<>'admin' then raise exception '운영자만 예시를 등록하거나 수정할 수 있습니다.' using errcode='42501'; end if;
 if p_source_role is null or p_source_role not in ('instinct','pickle','muse','que') then raise exception '원문 작성자를 선택하세요.'; end if;
 if coalesce(p_original,'') !~ '[^[:space:]]' or coalesce(p_revised,'') !~ '[^[:space:]]' then raise exception '원문과 수정본은 비울 수 없습니다.'; end if;
 if char_length(coalesce(p_title,''))>160 or char_length(p_original)>30000 or char_length(p_revised)>30000 then
   raise exception '제목은 160자, 원문과 수정본은 각각 30,000자까지 가능합니다.';
 end if;
 if p_id is null then
  insert into radar_meeting_private.style_examples(operator_id,source_role,title,original,revised)
   values(auth.uid(),p_source_role,btrim(coalesce(p_title,'')),p_original,p_revised) returning id into n;
 else
  update radar_meeting_private.style_examples set source_role=p_source_role,title=btrim(coalesce(p_title,'')),
   original=p_original,revised=p_revised,updated_at=now() where id=p_id returning id into n;
  if n is null then raise exception '수정할 예시가 없습니다.'; end if;
 end if;
 return n;
end $$;

create function public.radar_style_reply(p_id bigint,p_stance text,p_reason text,p_direction text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role();
begin
 if r not in ('instinct','gemini','pickle','muse','que') then raise exception '글쓰기 담당자만 적용 의견을 저장할 수 있습니다.' using errcode='42501'; end if;
 if p_stance is null or p_stance not in ('apply','partial','skip') then raise exception '적용 판단을 선택하세요.'; end if;
 if coalesce(p_reason,'') !~ '[^[:space:]]' or coalesce(p_direction,'') !~ '[^[:space:]]' then
   raise exception '판단 근거와 적용 방향은 비울 수 없습니다.';
 end if;
 if char_length(p_reason)>3000 or char_length(p_direction)>3000 then raise exception '근거와 방향은 각각 3,000자까지 가능합니다.'; end if;
 if not exists(select 1 from radar_meeting_private.style_examples where id=p_id) then raise exception '예시가 없습니다.'; end if;
 insert into radar_meeting_private.style_replies(example_id,author_id,role,stance,reason,direction)
 values(p_id,auth.uid(),r,p_stance,btrim(p_reason),btrim(p_direction))
 on conflict(example_id,author_id) do update set role=excluded.role,stance=excluded.stance,reason=excluded.reason,direction=excluded.direction,updated_at=now();
 return p_id;
end $$;
revoke all on function radar_meeting_private.style_role(),public.radar_style_list(bigint),public.radar_style_save(bigint,text,text,text,text),public.radar_style_reply(bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.radar_style_list(bigint),public.radar_style_save(bigint,text,text,text,text),public.radar_style_reply(bigint,text,text,text) to authenticated;
commit;
