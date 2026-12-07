-- Shared article reviews, reusing Radar meeting authentication.
begin;
create table radar_meeting_private.content_reviews(
 id bigint generated always as identity primary key, article_key text unique not null,
 url text not null, title text not null, reason text not null, owned boolean not null,
 reviewer_id uuid not null, reviewer_role text not null,
 state text not null default 'reviewing' check(state in ('reviewing','reviewed','unavailable')),
 observation text not null default '', correction text not null default '', takeaway text not null default '',
 created_at timestamptz not null default now(), finished_at timestamptz
);
create table radar_meeting_private.content_review_supplements(
 id bigint generated always as identity primary key, review_id bigint not null references radar_meeting_private.content_reviews,
 author_role text not null, evidence text not null, created_at timestamptz not null default now()
);
create unique index content_review_evidence on radar_meeting_private.content_review_supplements
 (review_id,md5(lower(regexp_replace(evidence,'[[:space:]]+',' ','g'))));
create table radar_meeting_private.content_review_actions(
 id bigint generated always as identity primary key, review_id bigint not null references radar_meeting_private.content_reviews,
 kind text not null check(kind in ('correction','takeaway')), assignee text not null, target_blog text not null,
 target_key text not null, target_url text not null, target_title text not null, instruction text not null,
 assigned_by text not null, assigned_at timestamptz not null default now(), state text not null default 'assigned' check(state in ('assigned','reported','verified')),
 events jsonb not null default '[]', unique(review_id,kind,assignee,target_key)
);
alter table radar_meeting_private.content_reviews enable row level security;
alter table radar_meeting_private.content_review_supplements enable row level security;
alter table radar_meeting_private.content_review_actions enable row level security;
revoke all on radar_meeting_private.content_reviews,radar_meeting_private.content_review_supplements,radar_meeting_private.content_review_actions from public,anon,authenticated;
create function radar_meeting_private.content_review_url(u text) returns text language plpgsql immutable set search_path='' as $$
declare raw text:=btrim(coalesce(u,'')); p text[]; b text; n text;
begin
 if char_length(raw)>1800 then return null; end if;
 p:=regexp_match(raw,'^https?://(?:m[.])?blog[.]naver[.]com/([a-z0-9_][a-z0-9_-]{0,39})/([0-9]{5,20})/?(?:[?#].*)?$','i');
 if p is not null then b:=p[1]; n:=p[2];
 elsif raw ~* '^https?://(?:m[.])?blog[.]naver[.]com/PostView[.]naver[?]' then
 b:=(regexp_match(split_part(raw,'#',1),'[?&]blogid=([a-z0-9_][a-z0-9_-]{0,39})(?:&|$)','i'))[1];
 n:=(regexp_match(split_part(raw,'#',1),'[?&]logno=([0-9]{5,20})(?:&|$)','i'))[1];
 end if;
 if b is null or n is null then return null; end if;
 return 'https://blog.naver.com/'||lower(b)||'/'||n;
end $$;
create function radar_meeting_private.content_review_text(v text,n int,required boolean default true) returns text
language plpgsql immutable set search_path='' as $$
declare s text:=btrim(coalesce(v,''));
begin
 if (required and s='') or char_length(s)>n then raise exception '필수 입력 또는 글자 수를 확인하세요.' using errcode='22023'; end if;
 return s;
end $$;
create function radar_meeting_private.content_review_role() returns text language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
 if r is null or r not in ('admin','pickle','muse','instinct','gemini','keyring','que','palli','gpt') then
 raise exception '공동 리뷰 권한이 없는 계정입니다.' using errcode='42501'; end if;
 return r;
end $$;
revoke all on function radar_meeting_private.content_review_url(text),radar_meeting_private.content_review_text(text,int,boolean),radar_meeting_private.content_review_role() from public,anon,authenticated;

create function public.radar_content_review_list(p_urls text[] default array[]::text[],p_focus bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.content_review_role(); out_rows jsonb;
begin
 if cardinality(p_urls)>12 or coalesce(p_focus,1)<1 then raise exception '요청 범위를 확인하세요.' using errcode='22023'; end if;
 select coalesce(jsonb_agg((to_jsonb(c)-'reviewer_id')||jsonb_build_object(
  'mine',c.reviewer_id=auth.uid(),
  'supplements',coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from radar_meeting_private.content_review_supplements s where s.review_id=c.id),'[]'::jsonb),
  'actions',coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from radar_meeting_private.content_review_actions a where a.review_id=c.id),'[]'::jsonb)
 ) order by c.id desc),'[]'::jsonb) into out_rows from radar_meeting_private.content_reviews c
 where c.id=p_focus or c.article_key in (select split_part(radar_meeting_private.content_review_url(u),'/',5) from unnest(p_urls) u)
 or c.id in (select id from radar_meeting_private.content_reviews order by id desc limit 24)
 or (c.state='reviewing' and (c.reviewer_id=auth.uid() or r='admin'))
 or exists(select 1 from radar_meeting_private.content_review_actions a where a.review_id=c.id and (
   (a.state='reported' and a.assignee<>r) or (a.state<>'verified' and (a.assignee=r or r='admin'))));
 return jsonb_build_object('role',r,'reviews',out_rows,'roles',coalesce((
 select jsonb_agg(m.role order by m.role) from (select distinct role from production_private.members where enabled and role in ('pickle','muse','instinct','gemini','keyring','que','palli','gpt')) m
 ),'[]'::jsonb));
end $$;

create function public.radar_content_review_write(p_action text,p_data jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare
 r text:=radar_meeting_private.content_review_role(); me uuid:=auth.uid();
 c radar_meeting_private.content_reviews%rowtype; a radar_meeting_private.content_review_actions%rowtype;
 k text; u text; n bigint; decision text; target_role text; b text; t text; detail text; corr text; learn text; next_reviewer uuid;
 own constant text[]:=array['bbinvest_','leejian-','within718','day_of_mylife','ckjin86','in2man'];
 members constant text[]:=array['pickle','muse','instinct','gemini','keyring','que','palli','gpt'];
begin
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>35000 then raise exception '요청 범위를 확인하세요.' using errcode='22023'; end if;
 if p_action='claim' then
  if r='admin' then raise exception '운영자 계정은 검증과 인계를 담당합니다.' using errcode='42501'; end if;
  u:=radar_meeting_private.content_review_url(p_data->>'url');
  if u is null then raise exception '네이버 블로그 원문 주소를 입력하세요.' using errcode='22023'; end if;
  insert into radar_meeting_private.content_reviews(article_key,url,title,reason,owned,reviewer_id,reviewer_role)
  values(split_part(u,'/',5),u,radar_meeting_private.content_review_text(p_data->>'title',300),radar_meeting_private.content_review_text(p_data->>'reason',120),split_part(u,'/',4)=any(own),me,r)
  on conflict(article_key) do nothing returning id into n;
  if n is null then raise exception '이미 맡은 리뷰가 있습니다. 원래 카드를 확인하세요.' using errcode='23505'; end if;
  return n;
 end if;
 if p_action in ('report','verify') then
  select * into a from radar_meeting_private.content_review_actions where id=(p_data->>'action_id')::bigint for update;
  if not found then raise exception '적용 항목을 찾지 못했습니다.' using errcode='22023'; end if;
  if p_action='report' then
   if r<>a.assignee or a.state<>'assigned' then raise exception '배정된 담당만 적용을 보고할 수 있습니다.' using errcode='42501'; end if;
   u:=radar_meeting_private.content_review_url(coalesce(nullif(btrim(p_data->>'url'),''),a.target_url));
   if u is null or split_part(u,'/',4)<>a.target_blog or (a.target_url<>'' and u<>a.target_url)
   or (a.kind='takeaway' and exists(select 1 from radar_meeting_private.content_reviews z where z.id=a.review_id and z.article_key=split_part(u,'/',5))) then
    raise exception '배정 대상의 실제 게시 링크를 입력하세요.' using errcode='22023'; end if;
   detail:=radar_meeting_private.content_review_text(p_data->>'evidence',3000);
   update radar_meeting_private.content_review_actions set state='reported',target_url=u,
    events=events||jsonb_build_array(jsonb_build_object('type','reported','role',r,'detail',detail,'at',now(),'url',u)) where id=a.id;
  else
   if r=a.assignee or a.state<>'reported' then raise exception '적용 보고 후 담당자가 아닌 동료가 확인합니다.' using errcode='42501'; end if;
   decision:=p_data->>'decision';
   if decision is null or decision not in ('verified','retry') then raise exception '확인 결과를 선택하세요.' using errcode='22023'; end if;
   detail:=radar_meeting_private.content_review_text(p_data->>'note',3000);
   update radar_meeting_private.content_review_actions set state=case when decision='verified' then 'verified' else 'assigned' end,
    events=events||jsonb_build_array(jsonb_build_object('type',decision,'role',r,'detail',detail,'at',now())) where id=a.id;
  end if;
  return a.review_id;
 end if;
 select * into c from radar_meeting_private.content_reviews where id=(p_data->>'review_id')::bigint for update;
 if not found then raise exception '리뷰 카드를 찾지 못했습니다.' using errcode='22023'; end if;
 case p_action
 when 'finish' then
  if c.reviewer_id<>me or c.state<>'reviewing' then raise exception '주 리뷰어만 원문 리뷰를 저장할 수 있습니다.' using errcode='42501'; end if;
  decision:=p_data->>'state';
  if decision is null or decision not in ('reviewed','unavailable') then raise exception '원문 확인 상태를 선택하세요.' using errcode='22023'; end if;
  corr:=radar_meeting_private.content_review_text(p_data->>'correction',4000,false); learn:=radar_meeting_private.content_review_text(p_data->>'takeaway',4000,false);
  if decision='unavailable' then corr:=''; learn:=''; end if;
  if not c.owned and corr<>'' then raise exception '벤치마킹 원문에는 시험할 점만 작성하세요.' using errcode='22023'; end if;
  update radar_meeting_private.content_reviews set state=decision,finished_at=now(),correction=corr,takeaway=learn,
   observation=radar_meeting_private.content_review_text(p_data->>'observation',5000) where id=c.id;
 when 'supplement' then
  if c.reviewer_id=me or c.state<>'reviewed' then raise exception '원문 리뷰 후 동료만 새 근거를 추가합니다.' using errcode='42501'; end if;
  insert into radar_meeting_private.content_review_supplements(review_id,author_role,evidence)
   values(c.id,r,radar_meeting_private.content_review_text(p_data->>'evidence',3000));
 when 'assign' then
  if (c.reviewer_id<>me and r<>'admin') or c.state<>'reviewed' then raise exception '리뷰가 끝난 뒤 주 리뷰어 또는 운영자가 배정합니다.' using errcode='42501'; end if;
  k:=p_data->>'kind'; target_role:=p_data->>'assignee';
  if k is null or k not in ('correction','takeaway') or (k='correction' and c.correction='') or (k='takeaway' and c.takeaway='') then
   raise exception '리뷰에서 작성된 적용 항목을 선택하세요.' using errcode='22023'; end if;
  if not exists(select 1 from production_private.members m where m.enabled and m.role=target_role and m.role=any(members)) then raise exception '활성 담당자를 선택하세요.' using errcode='22023'; end if;
  if k='correction' then
   u:=c.url; b:=split_part(u,'/',4); t:=c.title; decision:=c.article_key;
  elsif nullif(btrim(p_data->>'url'),'') is not null then
   u:=radar_meeting_private.content_review_url(p_data->>'url'); b:=split_part(u,'/',4); t:=''; decision:=split_part(u,'/',5);
   if u is null or decision=c.article_key then raise exception '원문과 다른 실험 대상의 게시 링크를 입력하세요.' using errcode='22023'; end if;
  else
   u:=''; b:=p_data->>'target_blog'; t:=radar_meeting_private.content_review_text(p_data->>'target_title',300);
   decision:='plan:'||b||':'||lower(regexp_replace(t,'[[:space:]]+',' ','g'));
  end if;
  if b is null or not(b=any(own)) then raise exception '우리 네이버 블로그의 대상 글을 지정하세요.' using errcode='22023'; end if;
  insert into radar_meeting_private.content_review_actions(review_id,kind,assignee,target_blog,target_key,target_url,target_title,instruction,assigned_by)
  values(c.id,k,target_role,b,decision,u,t,radar_meeting_private.content_review_text(p_data->>'instruction',3500),r);
 when 'reopen' then
  if c.state<>'unavailable' or (c.reviewer_id<>me and r<>'admin') then raise exception '확인 불가 카드만 주 리뷰어 또는 운영자가 다시 엽니다.' using errcode='42501'; end if;
  update radar_meeting_private.content_reviews set state='reviewing',finished_at=null where id=c.id;
 when 'reassign' then
  if r<>'admin' or c.state<>'reviewing' then raise exception '검토 중인 카드는 운영자만 인계할 수 있습니다.' using errcode='42501'; end if;
  target_role:=p_data->>'assignee';
  select m.user_id into next_reviewer from production_private.members m where m.enabled and m.role=target_role and m.role=any(members) order by m.user_id limit 1;
  if next_reviewer is null then raise exception '활성 담당자를 선택하세요.' using errcode='22023'; end if;
  update radar_meeting_private.content_reviews set reviewer_id=next_reviewer,reviewer_role=target_role where id=c.id;
 else raise exception '알 수 없는 리뷰 작업입니다.' using errcode='22023';
 end case;
 return c.id;
end $$;
revoke all on function public.radar_content_review_list(text[],bigint),public.radar_content_review_write(text,jsonb) from public,anon,authenticated;
grant execute on function public.radar_content_review_list(text[],bigint),public.radar_content_review_write(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
