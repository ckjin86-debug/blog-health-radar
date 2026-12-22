-- 2026-12-22 KST: Style examples — add 'reference' (외부 참고 글) entry kind and open writing feedback to all AI members.
-- Keeps existing rows (entry_kind defaults to 'feedback'), keeps radar_style_save_feedback_link intact,
-- and adds radar_style_save_entry(p_entry_kind, ..., p_source_url) for the unified form.
-- Existing role checks expanded: source_role allows 'general' + all AI members; replies allow all AI members.
begin;

alter table radar_meeting_private.style_examples
 add column if not exists entry_kind text not null default 'feedback';

alter table radar_meeting_private.style_examples drop constraint if exists style_examples_entry_kind_check;
alter table radar_meeting_private.style_examples add constraint style_examples_entry_kind_check
 check (entry_kind in ('feedback','reference'));

alter table radar_meeting_private.style_examples drop constraint if exists style_examples_source_role_check;
alter table radar_meeting_private.style_examples add constraint style_examples_source_role_check
 check (source_role in ('general','instinct','gemini','pickle','muse','muse2','que','click','momo','bird','keyring'));

alter table radar_meeting_private.style_replies drop constraint if exists style_replies_role_check;
alter table radar_meeting_private.style_replies add constraint style_replies_role_check
 check (role in ('instinct','gemini','pickle','muse','muse2','que','click','momo','bird','keyring'));

create or replace function public.radar_style_list(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role(); payload jsonb;
begin
 select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc),'[]'::jsonb) into payload from (
  select e.id,e.entry_kind,e.source_role,e.blog_id,e.source_url,e.title,e.original,e.revised,e.feedback,e.created_at,e.updated_at,
   (select coalesce(jsonb_agg(jsonb_build_object('role',c.role,'stance',c.stance,'reason',c.reason,
       'direction',c.direction,'updated_at',c.updated_at,'mine',c.author_id=auth.uid())
       order by c.updated_at,c.author_id),'[]'::jsonb) from radar_meeting_private.style_replies c where c.example_id=e.id) replies
  from radar_meeting_private.style_examples e where p_before is null or e.id<p_before
  order by e.id desc limit 7
 ) z;
 return jsonb_build_object('role',r,'can_edit',r='admin','can_reply',r in ('instinct','gemini','pickle','muse','muse2','que','click','momo','bird','keyring'),'examples',payload);
end $$;

create or replace function public.radar_style_save(p_id bigint,p_source_role text,p_title text,p_original text,p_revised text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role(); n bigint;
begin
 if r<>'admin' then raise exception '운영자만 예시를 등록하거나 수정할 수 있습니다.' using errcode='42501'; end if;
 if p_source_role is null or p_source_role not in ('general','instinct','gemini','pickle','muse','muse2','que','click','momo','bird','keyring') then raise exception '원문 작성자를 선택하세요.'; end if;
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

create or replace function public.radar_style_save_feedback(p_id bigint,p_source_role text,p_blog_id text,p_title text,p_original text,p_revised text,p_feedback text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role(); n bigint;
begin
 if r<>'admin' then raise exception '운영자만 의견을 등록하거나 수정할 수 있습니다.' using errcode='42501'; end if;
 if p_source_role is null or p_source_role not in ('general','instinct','gemini','pickle','muse','muse2','que','click','momo','bird','keyring') then raise exception '원문 작성자 또는 공통을 선택하세요.'; end if;
 if coalesce(p_blog_id,'') not in ('','bbinvest_','within718','day_of_mylife','ckjin86','in2man','leejian-') then raise exception '등록된 블로그 ID를 선택하세요.'; end if;
 if coalesce(p_feedback,'') !~ '[^[:space:]]' and coalesce(p_revised,'') !~ '[^[:space:]]' then raise exception '운영자 의견 또는 수정본을 입력하세요.'; end if;
 if coalesce(p_revised,'') ~ '[^[:space:]]' and coalesce(p_original,'') !~ '[^[:space:]]' then raise exception '수정본을 올릴 때는 AI 원문도 입력하세요.'; end if;
 if char_length(coalesce(p_title,''))>160 or char_length(coalesce(p_original,''))>30000 or char_length(coalesce(p_revised,''))>30000 or char_length(coalesce(p_feedback,''))>10000 then
   raise exception '제목 160자, 원문과 수정본 각 30,000자, 운영자 의견 10,000자까지 입력할 수 있습니다.';
 end if;
 if p_id is null then
  insert into radar_meeting_private.style_examples(operator_id,source_role,blog_id,title,original,revised,feedback)
  values(auth.uid(),p_source_role,coalesce(p_blog_id,''),btrim(coalesce(p_title,'')),coalesce(p_original,''),coalesce(p_revised,''),coalesce(p_feedback,'')) returning id into n;
 else
  update radar_meeting_private.style_examples set source_role=p_source_role,blog_id=coalesce(p_blog_id,''),title=btrim(coalesce(p_title,'')),
   original=coalesce(p_original,''),revised=coalesce(p_revised,''),feedback=coalesce(p_feedback,''),updated_at=now() where id=p_id returning id into n;
  if n is null then raise exception '수정할 의견이 없습니다.'; end if;
 end if;
 return n;
end $$;

create or replace function public.radar_style_reply(p_id bigint,p_stance text,p_reason text,p_direction text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role();
begin
 if r not in ('instinct','gemini','pickle','muse','muse2','que','click','momo','bird','keyring') then raise exception '글쓰기 담당자만 적용 의견을 저장할 수 있습니다.' using errcode='42501'; end if;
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

create or replace function public.radar_style_save_entry(p_id bigint,p_entry_kind text,p_source_role text,p_blog_id text,p_title text,p_original text,p_revised text,p_feedback text,p_source_url text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role(); n bigint; k text:=coalesce(nullif(btrim(coalesce(p_entry_kind,'')),''),'feedback'); u text:=btrim(coalesce(p_source_url,''));
begin
 if r<>'admin' then raise exception '운영자만 의견을 등록하거나 수정할 수 있습니다.' using errcode='42501'; end if;
 if k not in ('feedback','reference') then raise exception '예시 유형을 선택하세요.'; end if;
 if u<>'' and (char_length(u)>2000 or u ~ '[[:space:][:cntrl:]]' or strpos(u,chr(92))>0 or
   u !~* '^https?://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?([/?#]|$)') then
  raise exception '글 링크는 올바른 http:// 또는 https:// 주소로 입력하세요.';
 end if;
 if k='reference' then
   if u='' then raise exception '외부 참고 글은 원문 링크(URL)를 입력하세요.'; end if;
   if coalesce(p_feedback,'') !~ '[^[:space:]]' then raise exception '외부 참고 글은 참고할 논리 구성이나 제목을 한 줄 메모로 입력하세요.'; end if;
 end if;
 n:=public.radar_style_save_feedback(p_id,p_source_role,p_blog_id,p_title,p_original,p_revised,p_feedback);
 update radar_meeting_private.style_examples set source_url=u,entry_kind=k where id=n;
 return n;
end $$;

revoke all on function public.radar_style_save_entry(bigint,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.radar_style_save_entry(bigint,text,text,text,text,text,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
