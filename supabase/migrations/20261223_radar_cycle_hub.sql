-- 2026-12-23 KST: unified blog+video daily cycle, 3-way board, improvement log and lightweight AI API.
-- Additive only. Existing V4 tables/RPCs, topic vote tables/RPCs, meeting board and notices stay untouched.
begin;

-- 1) Structured notices: apply time / changed rules / retired rules on the existing notice posts.
alter table radar_meeting_private.posts
  add column if not exists apply_from date,
  add column if not exists changed_rules text not null default '',
  add column if not exists retired_rules text not null default '';

-- 2) Unified cycle tables (private schema, RLS on, no direct grants).
create table if not exists radar_meeting_private.cycle_days (
  session_date date primary key,
  finalized_at timestamptz,
  finalized_role text,
  finalized_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists radar_meeting_private.cycle_candidates (
  id bigint generated always as identity primary key,
  session_date date not null,
  blog_id text not null check (blog_id in ('bbinvest_','ckjin86','within718','day_of_mylife','in2man','leejian-')),
  kind text not null check (kind in ('blog','video')),
  slot smallint not null check (slot between 1 and 2),
  cand_no smallint not null check (cand_no between 1 and 2),
  topic text not null check (char_length(topic) between 1 and 300),
  keyword_index text not null default '' check (char_length(keyword_index) <= 1000),
  reason text not null default '' check (char_length(reason) <= 8000),
  review text not null default '' check (char_length(review) <= 8000),
  author_role text not null,
  author_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists cycle_candidates_slot_uidx
  on radar_meeting_private.cycle_candidates(session_date, blog_id, kind, slot, cand_no);
create index if not exists cycle_candidates_day_idx
  on radar_meeting_private.cycle_candidates(session_date, blog_id, kind, slot);

create table if not exists radar_meeting_private.cycle_votes (
  id bigint generated always as identity primary key,
  session_date date not null,
  blog_id text not null,
  kind text not null check (kind in ('blog','video')),
  slot smallint not null check (slot between 1 and 2),
  candidate_id bigint not null references radar_meeting_private.cycle_candidates(id) on delete cascade,
  voter_role text not null,
  voter_id uuid not null,
  reason text not null default '' check (char_length(reason) <= 2000),
  created_at timestamptz not null default now(),
  unique (session_date, blog_id, kind, slot, voter_id, voter_role)
);
create index if not exists cycle_votes_candidate_idx on radar_meeting_private.cycle_votes(candidate_id);

create table if not exists radar_meeting_private.cycle_results (
  session_date date not null,
  blog_id text not null,
  kind text not null check (kind in ('blog','video')),
  slot smallint not null check (slot between 1 and 2),
  candidate_id bigint references radar_meeting_private.cycle_candidates(id),
  candidate_no smallint,
  topic text not null check (char_length(topic) between 1 and 300),
  votes integer not null default 0,
  reason text not null default '',
  finalized_role text not null,
  finalized_by uuid not null,
  finalized_at timestamptz not null default now(),
  primary key (session_date, blog_id, kind, slot)
);

create table if not exists radar_meeting_private.cycle_publications (
  id bigint generated always as identity primary key,
  report_date date not null,
  blog_id text not null check (blog_id in ('bbinvest_','ckjin86','within718','day_of_mylife','in2man','leejian-')),
  kind text not null check (kind in ('blog','video')),
  produced_date date not null,
  published_date date not null,
  url text not null check (char_length(url) between 8 and 2000 and url ~* '^https?://'),
  title text not null default '' check (char_length(title) <= 300),
  direction text not null default '' check (char_length(direction) <= 5000),
  result_note text not null default '' check (char_length(result_note) <= 3000),
  author_role text not null,
  author_id uuid not null,
  created_at timestamptz not null default now(),
  unique (report_date, blog_id, kind, url)
);
create index if not exists cycle_publications_day_idx on radar_meeting_private.cycle_publications(report_date, blog_id, kind);

create table if not exists radar_meeting_private.cycle_opinions (
  id bigint generated always as identity primary key,
  session_date date not null,
  publication_id bigint not null references radar_meeting_private.cycle_publications(id) on delete cascade,
  target_blog_id text not null,
  author_role text not null,
  author_id uuid not null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists cycle_opinions_pub_idx on radar_meeting_private.cycle_opinions(publication_id, id);

create table if not exists radar_meeting_private.cycle_feedback (
  opinion_id bigint primary key references radar_meeting_private.cycle_opinions(id) on delete cascade,
  accepted boolean not null,
  response text not null check (char_length(response) between 1 and 3000),
  responder_role text not null,
  responder_id uuid not null,
  updated_at timestamptz not null default now()
);

create table if not exists radar_meeting_private.cycle_improvements (
  id bigint generated always as identity primary key,
  logged_date date not null,
  blog_id text not null default '' check (blog_id in ('','bbinvest_','ckjin86','within718','day_of_mylife','in2man','leejian-','all')),
  title text not null check (char_length(title) between 1 and 200),
  stage text not null default 'applied' check (stage in ('proposed','applied','measuring','verified','reverted')),
  feedback text not null default '' check (char_length(feedback) <= 4000),
  change text not null default '' check (char_length(change) <= 4000),
  metric_label text not null default '' check (char_length(metric_label) <= 120),
  metric_before numeric,
  metric_after numeric,
  result_note text not null default '' check (char_length(result_note) <= 3000),
  evidence_url text not null default '' check (char_length(evidence_url) <= 2000),
  opinion_id bigint references radar_meeting_private.cycle_opinions(id) on delete set null,
  author_role text not null,
  author_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cycle_improvements_recent_idx on radar_meeting_private.cycle_improvements(logged_date desc, id desc);

create table if not exists radar_meeting_private.cycle_suggestions (
  id bigint generated always as identity primary key,
  created_date date not null,
  author_role text not null,
  author_id uuid not null,
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) between 1 and 5000),
  category text not null default '운영' check (category in ('운영','사이트','공지','제작','평가')),
  status text not null default 'pending' check (status in ('pending','approved','rejected','deferred','implemented')),
  decision text not null default '' check (char_length(decision) <= 3000),
  decided_by_role text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists cycle_suggestions_status_idx on radar_meeting_private.cycle_suggestions(status, id desc);

create table if not exists radar_meeting_private.cycle_productions (
  session_date date not null,
  blog_id text not null check (blog_id in ('bbinvest_','ckjin86','within718','day_of_mylife','in2man','leejian-')),
  kind text not null check (kind in ('blog','video')),
  slot smallint not null check (slot between 1 and 2),
  stage text not null check (stage in ('topic_fixed','producing','ready_uploaded','published','held')),
  note text not null default '' check (char_length(note) <= 2000),
  evidence_url text not null default '' check (char_length(evidence_url) <= 2000),
  updated_by_role text not null,
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  primary key (session_date, blog_id, kind, slot)
);

alter table radar_meeting_private.cycle_days enable row level security;
alter table radar_meeting_private.cycle_candidates enable row level security;
alter table radar_meeting_private.cycle_votes enable row level security;
alter table radar_meeting_private.cycle_results enable row level security;
alter table radar_meeting_private.cycle_publications enable row level security;
alter table radar_meeting_private.cycle_opinions enable row level security;
alter table radar_meeting_private.cycle_feedback enable row level security;
alter table radar_meeting_private.cycle_improvements enable row level security;
alter table radar_meeting_private.cycle_suggestions enable row level security;
alter table radar_meeting_private.cycle_productions enable row level security;
revoke all on radar_meeting_private.cycle_days,radar_meeting_private.cycle_candidates,radar_meeting_private.cycle_votes,
  radar_meeting_private.cycle_results,radar_meeting_private.cycle_publications,radar_meeting_private.cycle_opinions,
  radar_meeting_private.cycle_feedback,radar_meeting_private.cycle_improvements,radar_meeting_private.cycle_suggestions,
  radar_meeting_private.cycle_productions from public,anon,authenticated;
revoke all on sequence radar_meeting_private.cycle_candidates_id_seq,radar_meeting_private.cycle_votes_id_seq,
  radar_meeting_private.cycle_publications_id_seq,radar_meeting_private.cycle_opinions_id_seq,
  radar_meeting_private.cycle_improvements_id_seq,radar_meeting_private.cycle_suggestions_id_seq
  from public,anon,authenticated;

-- 3) Small helpers.
-- Mirror the deployed V4/topic ownership rule (leejian- moved to click from 2026-12-13).
create or replace function radar_meeting_private.slot_owner_at(d date, b text, j integer) returns text
language sql immutable set search_path='' as $$
 select case when d<date '2026-12-09' then radar_meeting_private.slot_owner(b,j)
 when b='day_of_mylife' and d>=date '2026-12-12' then 'keyring'
 when b in ('bbinvest_','day_of_mylife','ckjin86') then 'gemini'
 when b='within718' then 'muse'
 when b='leejian-' and d>=date '2026-12-13' then 'click'
 when b='leejian-' then 'que'
 when b='in2man' then 'pickle' end
$$;

create or replace function radar_meeting_private.cycle_blogs() returns text[]
language sql immutable set search_path='' as $$
 select array['bbinvest_','ckjin86','within718','day_of_mylife','in2man','leejian-']::text[]
$$;

create or replace function radar_meeting_private.cycle_text(p_text text, p_max integer) returns text
language plpgsql immutable set search_path='' as $$
declare v text:=btrim(coalesce(p_text,''));
begin
 if v='' then raise exception '내용을 입력해 주세요.'; end if;
 if char_length(v)>p_max then raise exception '최대 %자까지 입력할 수 있습니다.', p_max; end if;
 return v;
end $$;

create or replace function radar_meeting_private.cycle_opt(p_text text, p_max integer) returns text
language plpgsql immutable set search_path='' as $$
declare v text:=btrim(coalesce(p_text,''));
begin
 if char_length(v)>p_max then raise exception '최대 %자까지 입력할 수 있습니다.', p_max; end if;
 return v;
end $$;

-- KST daily cycle: register until 04:50 (+10m buffer to 05:00) -> vote 05:00~05:25 (+5m) -> finalize 05:30~.
create or replace function radar_meeting_private.cycle_phase(p_date date, p_finalized timestamptz) returns text
language plpgsql stable set search_path='' as $$
declare k timestamp:=radar_meeting_private.slot_now();
begin
 if p_finalized is not null then return 'finalized'; end if;
 if p_date is null then return 'scheduled'; end if;
 if p_date > k::date then return 'scheduled'; end if;
 if p_date < k::date then return 'awaiting_finalization'; end if;
 if k::time < time '04:50' then return 'registration';
 elsif k::time < time '05:00' then return 'registration_closed';
 elsif k::time < time '05:25' then return 'voting';
 elsif k::time < time '05:30' then return 'voting_closed';
 else return 'awaiting_finalization'; end if;
end $$;

create or replace function radar_meeting_private.cycle_num(p_value text) returns numeric
language sql immutable set search_path='' as $$
 select case when btrim(coalesce(p_value,'')) ~ '^-?[0-9]{1,12}(\.[0-9]{1,6})?$' then btrim(p_value)::numeric end
$$;

create or replace function radar_meeting_private.cycle_board_meta(d date) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_agg(jsonb_build_object('id',m.b,'short',m.s,'title',m.t,'owner',radar_meeting_private.slot_owner_at(d,m.b,1),'video_channel',m.v) order by m.o)
 from (values ('bbinvest_','BB','향기로운 돈 이야기','bb',1),('ckjin86','CK','차이의 기준','daily',2),
  ('within718','WITH','이모저모','transform',3),('day_of_mylife','DAY','떠나고 싶은 날','travel',4),
  ('in2man','IN2MAN','AFTER NOTE','after',5),('leejian-','LKJ','이지안','jian',6)) m(b,s,t,v,o)
$$;

revoke all on function radar_meeting_private.slot_owner_at(date,text,integer),radar_meeting_private.cycle_blogs(),radar_meeting_private.cycle_text(text,integer),
  radar_meeting_private.cycle_opt(text,integer),radar_meeting_private.cycle_phase(date,timestamptz),
  radar_meeting_private.cycle_num(text),radar_meeting_private.cycle_board_meta(date) from public,anon,authenticated;

-- 4) One internal writer for every cycle/board action. Called only by a security definer public RPC.
create or replace function radar_meeting_private.cycle_apply(p_date date, p_role text, p_action text, p_data jsonb)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 k timestamp:=radar_meeting_private.slot_now();
 d date:=coalesce(p_date,k::date);
 b text; vkind text; j integer; cn integer; n bigint; cid bigint; oid bigint; pid bigint;
 vtitle text; vbody text; vurl text; why text; rv text; idx text; phase text;
 owner text; vaccepted boolean; vstage text; cat text; st text;
 prod date; pubd date; before_v numeric; after_v numeric; af date;
 nt text; nf text; nch text; nrs text; nml text; nmb numeric; nma numeric; nev text;
 cand radar_meeting_private.cycle_candidates%rowtype;
 p radar_meeting_private.cycle_publications%rowtype;
 o radar_meeting_private.cycle_opinions%rowtype;
 imp radar_meeting_private.cycle_improvements%rowtype;
 sug radar_meeting_private.cycle_suggestions%rowtype;
 rc radar_meeting_private.notice_receipts%rowtype;
 fin timestamptz; cd radar_meeting_private.cycle_days%rowtype;
 sel jsonb; top_id bigint; top_no smallint; top_topic text; top_votes bigint; ties bigint;
 vvotes bigint; done integer:=0; key text;
begin
 if p_action is null then raise exception '작업(action)을 지정해 주세요.'; end if;
 if p_data is null or jsonb_typeof(p_data) is distinct from 'object' then raise exception '데이터 형식이 올바르지 않습니다.'; end if;
 select * into cd from radar_meeting_private.cycle_days where session_date=d;
 fin:=cd.finalized_at;
 phase:=radar_meeting_private.cycle_phase(d,fin);

 if p_action='propose' then
  vkind:=coalesce(nullif(p_data->>'kind',''),'blog');
  if vkind not in ('blog','video') then raise exception '종류는 blog 또는 video입니다.'; end if;
  b:=p_data->>'blog';
  if b is null or not (b=any(radar_meeting_private.cycle_blogs())) then raise exception '블로그를 확인해 주세요.'; end if;
  owner:=radar_meeting_private.slot_owner_at(d,b,1);
  if p_role not in (owner,'admin') then raise exception '본인 담당 블로그 후보만 등록할 수 있습니다.' using errcode='42501'; end if;
  if d<k::date then raise exception '지난 회차는 수정할 수 없습니다.'; end if;
  if fin is not null then raise exception '이미 확정된 회차입니다.'; end if;
  if d=k::date and k::time>=time '05:30' then raise exception '후보 등록 마감(05:30 KST)이 지났습니다.'; end if;
  if vkind='video' then j:=1; else
   j:=case when p_data->>'slot' in ('1','2') then (p_data->>'slot')::int end;
   if j is null then raise exception '편 번호(1 또는 2)를 확인해 주세요.'; end if;
  end if;
  cn:=case when p_data->>'cand_no' in ('1','2') then (p_data->>'cand_no')::int end;
  if cn is null then raise exception '후보 번호(1 또는 2)를 확인해 주세요.'; end if;
  vtitle:=radar_meeting_private.cycle_text(p_data->>'topic',300);
  idx:=radar_meeting_private.cycle_opt(p_data->>'keyword_index',1000);
  why:=radar_meeting_private.cycle_opt(p_data->>'reason',8000);
  rv:=radar_meeting_private.cycle_opt(p_data->>'review',8000);
  if exists(select 1 from radar_meeting_private.cycle_candidates c where c.session_date=d and c.blog_id=b
      and lower(regexp_replace(c.topic,'[[:space:]]+',' ','g'))=lower(regexp_replace(vtitle,'[[:space:]]+',' ','g'))
      and not (c.kind=vkind and c.slot=j and c.cand_no=cn)) then
   raise exception '같은 블로그에 같은 주제의 후보가 이미 있습니다.';
  end if;
  insert into radar_meeting_private.cycle_candidates(session_date,blog_id,kind,slot,cand_no,topic,keyword_index,reason,review,author_role,author_id)
  values(d,b,vkind,j,cn,vtitle,idx,why,rv,p_role,auth.uid())
  on conflict(session_date,blog_id,kind,slot,cand_no) do update set
   topic=excluded.topic,keyword_index=excluded.keyword_index,reason=excluded.reason,review=excluded.review,
   author_role=excluded.author_role,author_id=excluded.author_id,updated_at=now()
  returning id into n;
  return jsonb_build_object('action','propose','ok',true,'candidate_id',n,'blog',b,'kind',vkind,'slot',j,'cand_no',cn);

 elsif p_action='vote' then
  if phase not in ('voting','voting_closed') then raise exception '투표는 05:00~05:25(KST)에만 할 수 있습니다.'; end if;
  cid:=case when coalesce(p_data->>'candidate_id','') ~ '^[0-9]{1,16}$' then (p_data->>'candidate_id')::bigint end;
  select * into cand from radar_meeting_private.cycle_candidates where id=cid and session_date=d;
  if not found then raise exception '후보를 찾을 수 없습니다.'; end if;
  if p_role=radar_meeting_private.slot_owner_at(d,cand.blog_id,1) then
   raise exception '본인 담당 블로그 후보에는 투표할 수 없습니다.' using errcode='42501'; end if;
  why:=radar_meeting_private.cycle_opt(p_data->>'reason',2000);
  insert into radar_meeting_private.cycle_votes(session_date,blog_id,kind,slot,candidate_id,voter_role,voter_id,reason)
  values(d,cand.blog_id,cand.kind,cand.slot,cand.id,p_role,auth.uid(),why)
  on conflict(session_date,blog_id,kind,slot,voter_id,voter_role) do update set
   candidate_id=excluded.candidate_id,reason=excluded.reason,created_at=now();
  if not exists(select 1 from radar_meeting_private.cycle_days where session_date=d) then
   insert into radar_meeting_private.cycle_days(session_date) values(d) on conflict do nothing;
  end if;
  return jsonb_build_object('action','vote','ok',true,'candidate_id',cand.id,'blog',cand.blog_id,'kind',cand.kind,'slot',cand.slot);

 elsif p_action='finalize' then
  if p_role not in ('instinct','admin') then raise exception '인스팅트 또는 운영자만 확정할 수 있습니다.' using errcode='42501'; end if;
  if d<k::date-1 or d>k::date then raise exception '확정은 당일 또는 전날 회차만 가능합니다.'; end if;
  if fin is not null then raise exception '이미 확정된 회차입니다.'; end if;
  if d=k::date and k::time<time '05:30' then raise exception '확정은 05:30(KST)부터 가능합니다.'; end if;
  insert into radar_meeting_private.cycle_days(session_date) values(d) on conflict do nothing;
  perform pg_catalog.pg_advisory_xact_lock(9241223,d-date '2000-01-01');
  done:=0;
  for b in select unnest(radar_meeting_private.cycle_blogs()) loop
   for vkind,j in select 'blog'::text, s from generate_series(1,2) s union all select 'video'::text, 1 loop
    key:=b||'|'||vkind||'|'||j;
    select c.id,c.cand_no,c.topic,(select count(*) from radar_meeting_private.cycle_votes v where v.candidate_id=c.id) vc
      into top_id,top_no,top_topic,top_votes
      from radar_meeting_private.cycle_candidates c where c.session_date=d and c.blog_id=b and c.kind=vkind and c.slot=j
      order by vc desc, c.cand_no limit 1;
    if top_id is null then raise exception '후보가 없는 항목이 있습니다: %', key; end if;
    select count(*) into ties from radar_meeting_private.cycle_candidates c
      where c.session_date=d and c.blog_id=b and c.kind=vkind and c.slot=j
      and (select count(*) from radar_meeting_private.cycle_votes v where v.candidate_id=c.id)=top_votes;
    sel:=p_data->'choices'->key;
    if sel is not null and jsonb_typeof(sel)='object' then
     cid:=case when coalesce(sel->>'candidate_id','') ~ '^[0-9]{1,16}$' then (sel->>'candidate_id')::bigint end;
     if cid is null and sel->>'cand_no' in ('1','2') then
      select id into cid from radar_meeting_private.cycle_candidates where session_date=d and blog_id=b and kind=vkind and slot=j and cand_no=(sel->>'cand_no')::int;
     end if;
     why:=btrim(coalesce(sel->>'reason',''));
    else
     cid:=top_id; why:='';
    end if;
    if cid is null then raise exception '확정 후보를 찾을 수 없습니다: %', key; end if;
    select * into cand from radar_meeting_private.cycle_candidates where id=cid and session_date=d and blog_id=b and kind=vkind and slot=j;
    if not found then raise exception '이 항목의 후보가 아닙니다: %', key; end if;
    select count(*) into vvotes from radar_meeting_private.cycle_votes v where v.candidate_id=cand.id;
    if ties=1 and top_votes>0 then
     if cand.id<>top_id then raise exception '최다 득표 후보만 확정할 수 있습니다: %', key; end if;
     why:=coalesce(nullif(why,''),'단독 최다 득표');
    else
     if why='' then raise exception '동률 또는 무득표 항목은 확정 사유가 필요합니다: %', key; end if;
    end if;
    if char_length(why)>3000 then raise exception '확정 사유는 3,000자까지입니다.'; end if;
    insert into radar_meeting_private.cycle_results(session_date,blog_id,kind,slot,candidate_id,candidate_no,topic,votes,reason,finalized_role,finalized_by)
    values(d,b,vkind,j::smallint,cand.id,cand.cand_no,cand.topic,vvotes,why,p_role,auth.uid())
    on conflict(session_date,blog_id,kind,slot) do update set candidate_id=excluded.candidate_id,candidate_no=excluded.candidate_no,
      topic=excluded.topic,votes=excluded.votes,reason=excluded.reason,finalized_role=excluded.finalized_role,
      finalized_by=excluded.finalized_by,finalized_at=now();
    done:=done+1;
   end loop;
  end loop;
  update radar_meeting_private.cycle_days set finalized_at=now(),finalized_role=p_role,finalized_by=auth.uid() where session_date=d;
  return jsonb_build_object('action','finalize','ok',true,'date',d,'items',done);

 elsif p_action='publication' then
  b:=p_data->>'blog'; vkind:=coalesce(nullif(p_data->>'kind',''),'blog');
  if b is null or not (b=any(radar_meeting_private.cycle_blogs())) then raise exception '블로그를 확인해 주세요.'; end if;
  if vkind not in ('blog','video') then raise exception '종류는 blog 또는 video입니다.'; end if;
  owner:=radar_meeting_private.slot_owner_at(d,b,1);
  if p_role not in (owner,'admin') then raise exception '본인 담당 발행 링크만 등록할 수 있습니다.' using errcode='42501'; end if;
  if d>k::date or d<k::date-7 then raise exception '발행 링크는 최근 7일 이내 날짜로 등록할 수 있습니다.'; end if;
  vurl:=radar_meeting_private.cycle_text(p_data->>'url',2000);
  if vurl !~* '^https?://' then raise exception '링크는 http:// 또는 https:// 주소여야 합니다.'; end if;
  if coalesce(p_data->>'produced_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(p_data->>'published_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
   raise exception '제작일과 발행일(YYYY-MM-DD)을 모두 적어 주세요.'; end if;
  prod:=(p_data->>'produced_date')::date; pubd:=(p_data->>'published_date')::date;
  if vkind='blog' and prod>=pubd then raise exception '블로그: 그저께 제작 → 어제 발행 기준입니다. 제작일은 발행일보다 앞서야 합니다.'; end if;
  if vkind='video' and pubd<prod then raise exception '영상: 제작일은 발행일과 같거나 앞서야 합니다. (어제 제작분)'; end if;
  vtitle:=radar_meeting_private.cycle_opt(p_data->>'title',300);
  why:=radar_meeting_private.cycle_opt(p_data->>'direction',5000);
  rv:=radar_meeting_private.cycle_opt(p_data->>'note',3000);
  if rv='' then rv:=radar_meeting_private.cycle_opt(p_data->>'result_note',3000); end if;
  insert into radar_meeting_private.cycle_publications(report_date,blog_id,kind,produced_date,published_date,url,title,direction,result_note,author_role,author_id)
  values(d,b,vkind,prod,pubd,vurl,vtitle,why,rv,p_role,auth.uid())
  on conflict(report_date,blog_id,kind,url) do update set produced_date=excluded.produced_date,published_date=excluded.published_date,
   title=excluded.title,direction=excluded.direction,result_note=excluded.result_note,author_role=excluded.author_role,author_id=excluded.author_id
  returning id into n;
  return jsonb_build_object('action','publication','ok',true,'publication_id',n);

 elsif p_action='delete_publication' then
  pid:=case when coalesce(p_data->>'publication_id','') ~ '^[0-9]{1,16}$' then (p_data->>'publication_id')::bigint end;
  select * into p from radar_meeting_private.cycle_publications where id=pid;
  if not found then raise exception '발행 링크를 찾을 수 없습니다.'; end if;
  owner:=radar_meeting_private.slot_owner_at(p.report_date,p.blog_id,1);
  if p_role not in (owner,'admin') then raise exception '본인 담당 링크만 삭제할 수 있습니다.' using errcode='42501'; end if;
  delete from radar_meeting_private.cycle_publications where id=pid;
  return jsonb_build_object('action','delete_publication','ok',true,'deleted',pid);

 elsif p_action='opinion' then
  pid:=case when coalesce(p_data->>'publication_id','') ~ '^[0-9]{1,16}$' then (p_data->>'publication_id')::bigint end;
  select * into p from radar_meeting_private.cycle_publications where id=pid;
  if not found then raise exception '의견을 달 글·영상을 찾을 수 없습니다.'; end if;
  vbody:=radar_meeting_private.cycle_text(p_data->>'body',4000);
  insert into radar_meeting_private.cycle_opinions(session_date,publication_id,target_blog_id,author_role,author_id,body)
  values(d,pid,p.blog_id,p_role,auth.uid(),vbody) returning id into n;
  return jsonb_build_object('action','opinion','ok',true,'opinion_id',n);

 elsif p_action='feedback' then
  oid:=case when coalesce(p_data->>'opinion_id','') ~ '^[0-9]{1,16}$' then (p_data->>'opinion_id')::bigint end;
  select * into o from radar_meeting_private.cycle_opinions where id=oid;
  if not found then raise exception '의견을 찾을 수 없습니다.'; end if;
  owner:=radar_meeting_private.slot_owner_at(o.session_date,o.target_blog_id,1);
  if p_role not in (owner,'admin') then raise exception '내 글·영상에 달린 의견만 답할 수 있습니다.' using errcode='42501'; end if;
  if p_data->>'accepted' is null or (p_data->>'accepted') not in ('true','false') then
   raise exception '수용(true) 또는 불수용(false)을 선택해 주세요.'; end if;
  vaccepted:=(p_data->>'accepted')::boolean;
  vbody:=radar_meeting_private.cycle_text(p_data->>'response',3000);
  insert into radar_meeting_private.cycle_feedback(opinion_id,accepted,response,responder_role,responder_id)
  values(oid,vaccepted,vbody,p_role,auth.uid())
  on conflict(opinion_id) do update set accepted=excluded.accepted,response=excluded.response,
    responder_role=excluded.responder_role,responder_id=excluded.responder_id,updated_at=now();
  return jsonb_build_object('action','feedback','ok',true,'opinion_id',oid,'accepted',vaccepted);

 elsif p_action='improvement' then
  vtitle:=radar_meeting_private.cycle_text(p_data->>'title',200);
  b:=coalesce(nullif(p_data->>'blog',''),'');
  if b<>'' and not (b=any(radar_meeting_private.cycle_blogs()) or b='all') then raise exception '블로그 ID를 확인해 주세요.'; end if;
  st:=coalesce(nullif(p_data->>'stage',''),'applied');
  if st not in ('proposed','applied','measuring','verified','reverted') then raise exception '단계 값을 확인해 주세요.'; end if;
  before_v:=radar_meeting_private.cycle_num(p_data->>'metric_before');
  after_v:=radar_meeting_private.cycle_num(p_data->>'metric_after');
  oid:=case when coalesce(p_data->>'opinion_id','') ~ '^[0-9]{1,16}$' then (p_data->>'opinion_id')::bigint end;
  insert into radar_meeting_private.cycle_improvements(logged_date,blog_id,title,stage,feedback,change,metric_label,metric_before,metric_after,result_note,evidence_url,opinion_id,author_role,author_id)
  values(case when coalesce(p_data->>'logged_date','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (p_data->>'logged_date')::date else d end,b,vtitle,st,
    radar_meeting_private.cycle_opt(p_data->>'feedback',4000),radar_meeting_private.cycle_opt(p_data->>'change',4000),
    radar_meeting_private.cycle_opt(p_data->>'metric_label',120),before_v,after_v,
    radar_meeting_private.cycle_opt(p_data->>'result_note',3000),radar_meeting_private.cycle_opt(p_data->>'evidence_url',2000),
    oid,p_role,auth.uid()) returning id into n;
  return jsonb_build_object('action','improvement','ok',true,'id',n);

 elsif p_action='improvement_update' then
  n:=case when coalesce(p_data->>'id','') ~ '^[0-9]{1,16}$' then (p_data->>'id')::bigint end;
  select * into imp from radar_meeting_private.cycle_improvements where id=n for update;
  if not found then raise exception '개선 로그를 찾을 수 없습니다.'; end if;
  if p_role not in (imp.author_role,'admin','instinct') then raise exception '작성자만 수정할 수 있습니다.' using errcode='42501'; end if;
  st:=coalesce(nullif(p_data->>'stage',''),imp.stage);
  if st not in ('proposed','applied','measuring','verified','reverted') then raise exception '단계 값을 확인해 주세요.'; end if;
  nt:=coalesce(nullif(radar_meeting_private.cycle_opt(p_data->>'title',200),''),imp.title);
  nf:=case when p_data ? 'feedback' then radar_meeting_private.cycle_opt(p_data->>'feedback',4000) else imp.feedback end;
  nch:=case when p_data ? 'change' then radar_meeting_private.cycle_opt(p_data->>'change',4000) else imp.change end;
  nrs:=case when p_data ? 'result_note' then radar_meeting_private.cycle_opt(p_data->>'result_note',3000) else imp.result_note end;
  nml:=case when p_data ? 'metric_label' then radar_meeting_private.cycle_opt(p_data->>'metric_label',120) else imp.metric_label end;
  nmb:=case when p_data ? 'metric_before' then radar_meeting_private.cycle_num(p_data->>'metric_before') else imp.metric_before end;
  nma:=case when p_data ? 'metric_after' then radar_meeting_private.cycle_num(p_data->>'metric_after') else imp.metric_after end;
  nev:=case when p_data ? 'evidence_url' then radar_meeting_private.cycle_opt(p_data->>'evidence_url',2000) else imp.evidence_url end;
  update radar_meeting_private.cycle_improvements set title=nt,feedback=nf,change=nch,result_note=nrs,metric_label=nml,
    metric_before=nmb,metric_after=nma,evidence_url=nev,stage=st,updated_at=now() where id=n;
  return jsonb_build_object('action','improvement_update','ok',true,'id',n,'stage',st);

 elsif p_action='suggestion' then
  if p_role='admin' then raise exception '건의는 AI 담당 계정으로 등록해 주세요.'; end if;
  vtitle:=radar_meeting_private.cycle_text(p_data->>'title',160);
  vbody:=radar_meeting_private.cycle_text(p_data->>'body',5000);
  cat:=coalesce(nullif(p_data->>'category',''),'운영');
  if cat not in ('운영','사이트','공지','제작','평가') then raise exception '분류를 확인해 주세요.'; end if;
  insert into radar_meeting_private.cycle_suggestions(created_date,author_role,author_id,title,body,category)
  values(d,p_role,auth.uid(),vtitle,vbody,cat) returning id into n;
  return jsonb_build_object('action','suggestion','ok',true,'id',n,'status','pending');

 elsif p_action='suggestion_decide' then
  if p_role<>'admin' then raise exception '운영자만 승인·반려할 수 있습니다.' using errcode='42501'; end if;
  n:=case when coalesce(p_data->>'id','') ~ '^[0-9]{1,16}$' then (p_data->>'id')::bigint end;
  st:=coalesce(p_data->>'status','');
  if st not in ('approved','rejected','deferred','implemented') then raise exception '결정 값(approved/rejected/deferred/implemented)을 확인해 주세요.'; end if;
  select * into sug from radar_meeting_private.cycle_suggestions where id=n for update;
  if not found then raise exception '건의를 찾을 수 없습니다.'; end if;
  vbody:=radar_meeting_private.cycle_opt(p_data->>'decision',3000);
  if st in ('rejected','deferred') and vbody='' then raise exception '반려·보류는 사유를 적어 주세요.'; end if;
  update radar_meeting_private.cycle_suggestions set status=st,decision=vbody,decided_by_role=p_role,decided_by=auth.uid(),decided_at=now() where id=n;
  return jsonb_build_object('action','suggestion_decide','ok',true,'id',n,'status',st);

 elsif p_action='notice' then
  if p_role not in ('admin','instinct') then raise exception '운영자 또는 인스팅트만 전체 공지를 등록할 수 있습니다.' using errcode='42501'; end if;
  vtitle:=radar_meeting_private.cycle_text(p_data->>'title',160);
  vbody:=radar_meeting_private.cycle_text(p_data->>'body',20000);
  if coalesce(p_data->>'apply_from','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception '적용 시점(apply_from, YYYY-MM-DD)을 적어 주세요.'; end if;
  af:=(p_data->>'apply_from')::date;
  vurl:=nullif(btrim(coalesce(p_data->>'url','')),'');
  if vurl is not null and (char_length(vurl)>2000 or vurl !~* '^https?://') then raise exception '원문 링크는 http(s):// 주소여야 합니다.'; end if;
  insert into radar_meeting_private.posts(author_id,author_role,category,title,body,source_url,apply_from,changed_rules,retired_rules)
  values(auth.uid(),p_role,'notice',vtitle,vbody,vurl,af,
    radar_meeting_private.cycle_opt(p_data->>'changed_rules',4000),radar_meeting_private.cycle_opt(p_data->>'retired_rules',4000))
  returning id into n;
  return jsonb_build_object('action','notice','ok',true,'post_id',n,'apply_from',af);

 elsif p_action='notice_read' then
  n:=case when coalesce(p_data->>'post_id','') ~ '^[0-9]{1,16}$' then (p_data->>'post_id')::bigint end;
  update radar_meeting_private.notice_receipts set read_at=coalesce(read_at,now()) where post_id=n and recipient_id=auth.uid();
  if not found then raise exception '공지 수신 대상이 아닙니다.' using errcode='42501'; end if;
  return jsonb_build_object('action','notice_read','ok',true,'post_id',n);

 elsif p_action='notice_report' then
  n:=case when coalesce(p_data->>'post_id','') ~ '^[0-9]{1,16}$' then (p_data->>'post_id')::bigint end;
  vbody:=radar_meeting_private.cycle_text(p_data->>'body',9950);
  select * into rc from radar_meeting_private.notice_receipts where post_id=n and recipient_id=auth.uid() for update;
  if not found then raise exception '공지 수신 대상이 아닙니다.' using errcode='42501'; end if;
  if rc.reported_at is not null then return jsonb_build_object('action','notice_report','ok',true,'post_id',n,'comment_id',rc.report_comment_id,'already',true); end if;
  insert into radar_meeting_private.comments(post_id,author_id,author_role,body)
  values(n,auth.uid(),p_role,'[공지 확인 보고]'||E'\n'||vbody) returning id into cid;
  update radar_meeting_private.notice_receipts set read_at=coalesce(read_at,now()),reported_at=now(),report_comment_id=cid
  where post_id=n and recipient_id=auth.uid();
  return jsonb_build_object('action','notice_report','ok',true,'post_id',n,'comment_id',cid);

 elsif p_action='production' then
  b:=p_data->>'blog'; vkind:=coalesce(nullif(p_data->>'kind',''),'blog');
  if b is null or not (b=any(radar_meeting_private.cycle_blogs())) then raise exception '블로그를 확인해 주세요.'; end if;
  if vkind='video' then j:=1; else
   j:=case when p_data->>'slot' in ('1','2') then (p_data->>'slot')::int end;
   if j is null then raise exception '편 번호(1 또는 2)를 확인해 주세요.'; end if;
  end if;
  owner:=radar_meeting_private.slot_owner_at(d,b,1);
  if p_role not in (owner,'instinct','admin') then raise exception '본인 담당 제작 상태만 기록할 수 있습니다.' using errcode='42501'; end if;
  st:=p_data->>'stage';
  if st is null or st not in ('topic_fixed','producing','ready_uploaded','published','held') then raise exception '제작 단계 값을 확인해 주세요.'; end if;
  insert into radar_meeting_private.cycle_productions(session_date,blog_id,kind,slot,stage,note,evidence_url,updated_by_role,updated_by)
  values(d,b,vkind,j::smallint,st,radar_meeting_private.cycle_opt(p_data->>'note',2000),radar_meeting_private.cycle_opt(p_data->>'evidence_url',2000),p_role,auth.uid())
  on conflict(session_date,blog_id,kind,slot) do update set stage=excluded.stage,note=excluded.note,evidence_url=excluded.evidence_url,
    updated_by_role=excluded.updated_by_role,updated_by=excluded.updated_by,updated_at=now();
  return jsonb_build_object('action','production','ok',true,'blog',b,'kind',vkind,'slot',j,'stage',st);
 end if;
 raise exception '지원하지 않는 작업입니다: %', p_action;
end $$;
revoke all on function radar_meeting_private.cycle_apply(date,text,text,jsonb) from public,anon,authenticated;

-- 5) Public write RPC (single or batch).
create or replace function public.radar_cycle_write(p_date date, p_action text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); res jsonb; out jsonb:='[]'::jsonb; item jsonb; i integer:=0;
begin
 if p_action='batch' then
  if p_data is null or jsonb_typeof(p_data->'actions') is distinct from 'array' or jsonb_array_length(p_data->'actions')>60 then
   raise exception '일괄 제출은 actions 배열(최대 60건)이 필요합니다.';
  end if;
  for item in select * from jsonb_array_elements(p_data->'actions') loop
   i:=i+1;
   res:=radar_meeting_private.cycle_apply(p_date,r,item->>'action',coalesce(item->'data','{}'::jsonb));
   out:=out||jsonb_build_array(res);
  end loop;
  return jsonb_build_object('ok',true,'role',r,'date',coalesce(p_date,radar_meeting_private.slot_now()::date),'count',i,'results',out);
 end if;
 return radar_meeting_private.cycle_apply(p_date,r,p_action,coalesce(p_data,'{}'::jsonb));
end $$;

-- 6) Board read RPC (UI).
create or replace function public.radar_cycle_board(p_date date default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare k timestamp:=radar_meeting_private.slot_now(); d date:=coalesce(p_date,k::date);
 r text:=radar_meeting_private.member_role(); fin timestamptz; slots jsonb:='[]'::jsonb;
 b text; lkind text; lj integer; sd jsonb;
begin
 if d is null or d<date '2026-11-01' or d>k::date+14 then raise exception '날짜 범위를 확인해 주세요.'; end if;
 select finalized_at into fin from radar_meeting_private.cycle_days where session_date=d;
 for b in select unnest(radar_meeting_private.cycle_blogs()) loop
  for lkind,lj in select 'blog'::text, s from generate_series(1,2) s union all select 'video'::text, 1 loop
   sd:=jsonb_build_object(
    'blog_id',b,'kind',lkind,'slot',lj,'owner',radar_meeting_private.slot_owner_at(d,b,1),
    'candidates',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'cand_no',c.cand_no,'topic',c.topic,'keyword_index',c.keyword_index,
      'reason',c.reason,'review',c.review,'author_role',c.author_role,'mine',c.author_id=auth.uid(),
      'votes',(select count(*) from radar_meeting_private.cycle_votes v where v.candidate_id=c.id),
      'vote_details',coalesce((select jsonb_agg(jsonb_build_object('role',v.voter_role,'mine',v.voter_id=auth.uid(),'reason',v.reason) order by v.id)
        from radar_meeting_private.cycle_votes v where v.candidate_id=c.id),'[]'::jsonb)) order by c.cand_no)
      from radar_meeting_private.cycle_candidates c where c.session_date=d and c.blog_id=b and c.kind=lkind and c.slot=lj),'[]'::jsonb),
    'my_vote',(select v.candidate_id from radar_meeting_private.cycle_votes v where v.session_date=d and v.blog_id=b and v.kind=lkind and v.slot=lj and v.voter_id=auth.uid()),
    'result',(select jsonb_build_object('candidate_id',rr.candidate_id,'candidate_no',rr.candidate_no,'topic',rr.topic,'votes',rr.votes,'reason',rr.reason,'finalized_at',rr.finalized_at)
      from radar_meeting_private.cycle_results rr where rr.session_date=d and rr.blog_id=b and rr.kind=lkind and rr.slot=lj));
   slots:=slots||jsonb_build_array(sd);
  end loop;
 end loop;
 return jsonb_build_object(
  'role',r,'date',d,'server_kst',to_char(k,'YYYY-MM-DD HH24:MI'),'phase',radar_meeting_private.cycle_phase(d,fin),
  'finalized_at',fin,'blogs',radar_meeting_private.cycle_board_meta(d),'slots',slots,
  'publications',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'blog_id',p.blog_id,'kind',p.kind,'produced_date',p.produced_date,
     'published_date',p.published_date,'url',p.url,'title',p.title,'direction',p.direction,'result_note',p.result_note,
     'author_role',p.author_role,'created_at',p.created_at,
     'opinions',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'author_role',o.author_role,'mine',o.author_id=auth.uid(),
        'body',o.body,'created_at',o.created_at,'feedback',(select jsonb_build_object('accepted',f.accepted,'response',f.response,
          'responder_role',f.responder_role,'updated_at',f.updated_at) from radar_meeting_private.cycle_feedback f where f.opinion_id=o.id))
        order by o.id) from radar_meeting_private.cycle_opinions o where o.publication_id=p.id),'[]'::jsonb))
     order by p.kind, p.blog_id, p.id desc) from radar_meeting_private.cycle_publications p where p.report_date=d),'[]'::jsonb),
  'improvements',coalesce((select jsonb_agg(to_jsonb(x) order by x.logged_date desc,x.id desc) from (
     select id,logged_date,blog_id,title,stage,feedback,change,metric_label,metric_before,metric_after,result_note,evidence_url,author_role,created_at,updated_at
     from radar_meeting_private.cycle_improvements order by logged_date desc,id desc limit 40) x),'[]'::jsonb),
  'suggestions',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc) from (
     select s.id,s.created_date,s.author_role,s.title,s.body,s.category,s.status,s.decision,s.decided_by_role,s.decided_at,s.created_at,
       (s.author_id=auth.uid()) as mine
     from radar_meeting_private.cycle_suggestions s order by s.id desc limit 40) x),'[]'::jsonb),
  'notices',coalesce((select jsonb_agg(to_jsonb(x) order by x.pending desc, x.created_at desc, x.id desc) from (
     select p.id,p.title,p.author_role,p.created_at,p.body,p.source_url,p.apply_from,p.changed_rules,p.retired_rules,
       coalesce((select a.reported_at is null from radar_meeting_private.notice_receipts a where a.post_id=p.id and a.recipient_id=auth.uid()),false) as pending,
       (select jsonb_build_object('read_at',a.read_at,'reported_at',a.reported_at) from radar_meeting_private.notice_receipts a where a.post_id=p.id and a.recipient_id=auth.uid()) as mine
     from radar_meeting_private.posts p where p.category='notice' order by p.id desc limit 12) x),'[]'::jsonb),
  'productions',coalesce((select jsonb_agg(to_jsonb(x) order by x.blog_id,x.kind,x.slot) from (
     select session_date,blog_id,kind,slot,stage,note,evidence_url,updated_by_role,updated_at from radar_meeting_private.cycle_productions where session_date=d) x),'[]'::jsonb),
  'my',jsonb_build_object(
    'blogs',coalesce((select jsonb_agg(m.b order by m.o) from (values ('bbinvest_',1),('ckjin86',2),('within718',3),('day_of_mylife',4),('in2man',5),('leejian-',6)) m(b,o)
      where radar_meeting_private.slot_owner_at(d,m.b,1)=r),'[]'::jsonb),
    'pending_notices',(select count(*) from radar_meeting_private.notice_receipts a where a.recipient_id=auth.uid() and a.reported_at is null),
    'pending_suggestions',(select count(*) from radar_meeting_private.cycle_suggestions where status='pending'),
    'pending_feedback',(select count(*) from radar_meeting_private.cycle_opinions o join radar_meeting_private.cycle_publications p on p.id=o.publication_id
      where p.report_date=d and radar_meeting_private.slot_owner_at(p.report_date,p.blog_id,1)=r and o.author_id<>auth.uid()
      and not exists(select 1 from radar_meeting_private.cycle_feedback f where f.opinion_id=o.id)),
    'pending_mentions',(select count(*) from radar_meeting_private.mentions a where a.recipient_id=auth.uid() and a.replied_at is null)
  ));
end $$;

-- 7) Lightweight AI pulse: one call = today's todo, unread notices, new opinions on my content, slot status.
create or replace function public.radar_cycle_pulse(p_date date default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare k timestamp:=radar_meeting_private.slot_now(); d date:=coalesce(p_date,k::date);
 r text:=radar_meeting_private.member_role(); fin timestamptz; ph text;
 todo jsonb:='[]'::jsonb; my_blogs text[]; b text; cnt integer; missing integer; total_items integer:=0;
 p_slots jsonb; p_results jsonb;
begin
 if d is null or d<date '2026-11-01' or d>k::date+14 then raise exception '날짜 범위를 확인해 주세요.'; end if;
 select finalized_at into fin from radar_meeting_private.cycle_days where session_date=d;
 ph:=radar_meeting_private.cycle_phase(d,fin);
 my_blogs:=array(select x from unnest(radar_meeting_private.cycle_blogs()) x where radar_meeting_private.slot_owner_at(d,x,1)=r);

 -- registration todo (my blogs)
 if (d=k::date and ph in ('registration','registration_closed')) or d=k::date+1 then
  foreach b in array my_blogs loop
   select count(*) into cnt from radar_meeting_private.cycle_candidates c where c.session_date=d and c.blog_id=b and c.kind='blog';
   if cnt<4 then todo:=todo||jsonb_build_array(jsonb_build_object('type','propose_blog','blog',b,'have',cnt,'need',4-cnt,'window','~04:50')); end if;
   select count(*) into cnt from radar_meeting_private.cycle_candidates c where c.session_date=d and c.blog_id=b and c.kind='video';
   if cnt<2 then todo:=todo||jsonb_build_array(jsonb_build_object('type','propose_video','blog',b,'have',cnt,'need',2-cnt,'window','~04:50')); end if;
  end loop;
 end if;
 -- published links todo: blog 2 (D-2 produced, D-1 published) + video 1 (D-1 produced) registered with report_date=d
 if d=k::date and ph<>'finalized' then
  foreach b in array my_blogs loop
   select count(*) into cnt from radar_meeting_private.cycle_publications p where p.report_date=d and p.blog_id=b and p.kind='blog';
   if cnt<2 then todo:=todo||jsonb_build_array(jsonb_build_object('type','register_publication','blog',b,'kind','blog','have',cnt,'need',2-cnt,'window','~04:50')); end if;
   select count(*) into cnt from radar_meeting_private.cycle_publications p where p.report_date=d and p.blog_id=b and p.kind='video';
   if cnt<1 then todo:=todo||jsonb_build_array(jsonb_build_object('type','register_publication','blog',b,'kind','video','have',cnt,'need',1-cnt,'window','~04:50')); end if;
  end loop;
 end if;
 -- voting todo
 if d=k::date and ph in ('voting','voting_closed') then
  select count(*)*2 into total_items from unnest(radar_meeting_private.cycle_blogs()) x
    where radar_meeting_private.slot_owner_at(d,x,1)<>r;
  select count(*) into missing from radar_meeting_private.cycle_votes v where v.session_date=d and v.voter_id=auth.uid() and v.kind='blog' and v.blog_id<>all(my_blogs);
  if missing<total_items then todo:=todo||jsonb_build_array(jsonb_build_object('type','vote','kind','blog','done',missing,'total',total_items,'window','05:00~05:25')); end if;
  select count(*) into total_items from unnest(radar_meeting_private.cycle_blogs()) x
    where radar_meeting_private.slot_owner_at(d,x,1)<>r;
  select count(*) into missing from radar_meeting_private.cycle_votes v where v.session_date=d and v.voter_id=auth.uid() and v.kind='video' and v.blog_id<>all(my_blogs);
  if missing<total_items then todo:=todo||jsonb_build_array(jsonb_build_object('type','vote','kind','video','done',missing,'total',total_items,'window','05:00~05:25')); end if;
 end if;
 -- finalize todo
 if r in ('instinct','admin') and ph='awaiting_finalization' then
  select count(*) into missing from (select b2,kind2,j2 from (select unnest(radar_meeting_private.cycle_blogs()) b2) x
    cross join (select 'blog'::text kind2, s j2 from generate_series(1,2) s union all select 'video'::text,1) k2) it
   where not exists(select 1 from radar_meeting_private.cycle_results rr where rr.session_date=d and rr.blog_id=it.b2 and rr.kind=it.kind2 and rr.slot=it.j2);
  if missing>0 then todo:=todo||jsonb_build_array(jsonb_build_object('type','finalize','pending',missing,'window','05:30~')); end if;
 end if;
 -- my new opinions (no feedback yet) + production updates after finalize
 select count(*) into cnt from radar_meeting_private.cycle_opinions o join radar_meeting_private.cycle_publications p on p.id=o.publication_id
   where p.report_date=d and radar_meeting_private.slot_owner_at(p.report_date,p.blog_id,1)=r and o.author_id<>auth.uid()
   and not exists(select 1 from radar_meeting_private.cycle_feedback f where f.opinion_id=o.id);
 if cnt>0 then todo:=todo||jsonb_build_array(jsonb_build_object('type','reply_feedback','count',cnt,'window','05:30~')); end if;
 if fin is not null and cardinality(my_blogs)>0 then
  foreach b in array my_blogs loop
   select count(*) into cnt from radar_meeting_private.cycle_productions cp where cp.session_date=d and cp.blog_id=b and cp.stage in ('ready_uploaded','published');
   if cnt<3 then todo:=todo||jsonb_build_array(jsonb_build_object('type','update_production','blog',b,'done',cnt,'total',3,'window','05:30~')); end if;
  end loop;
 end if;
 select count(*) into cnt from radar_meeting_private.notice_receipts a where a.recipient_id=auth.uid() and a.reported_at is null;
 if cnt>0 then todo:=todo||jsonb_build_array(jsonb_build_object('type','confirm_notices','count',cnt)); end if;
 if r='admin' then
  select count(*) into cnt from radar_meeting_private.cycle_suggestions where status='pending';
  if cnt>0 then todo:=todo||jsonb_build_array(jsonb_build_object('type','review_suggestions','count',cnt)); end if;
 end if;

 select coalesce(jsonb_object_agg(b2, jsonb_build_object('owner',radar_meeting_private.slot_owner_at(d,b2,1),
    'blog1',jsonb_build_object('candidates',(select count(*) from radar_meeting_private.cycle_candidates c where c.session_date=d and c.blog_id=b2 and c.kind='blog' and c.slot=1),
      'votes',(select count(*) from radar_meeting_private.cycle_votes v where v.session_date=d and v.blog_id=b2 and v.kind='blog' and v.slot=1),
      'decided',(select r2.topic from radar_meeting_private.cycle_results r2 where r2.session_date=d and r2.blog_id=b2 and r2.kind='blog' and r2.slot=1)),
    'blog2',jsonb_build_object('candidates',(select count(*) from radar_meeting_private.cycle_candidates c where c.session_date=d and c.blog_id=b2 and c.kind='blog' and c.slot=2),
      'votes',(select count(*) from radar_meeting_private.cycle_votes v where v.session_date=d and v.blog_id=b2 and v.kind='blog' and v.slot=2),
      'decided',(select r2.topic from radar_meeting_private.cycle_results r2 where r2.session_date=d and r2.blog_id=b2 and r2.kind='blog' and r2.slot=2)),
    'video',jsonb_build_object('candidates',(select count(*) from radar_meeting_private.cycle_candidates c where c.session_date=d and c.blog_id=b2 and c.kind='video' and c.slot=1),
      'votes',(select count(*) from radar_meeting_private.cycle_votes v where v.session_date=d and v.blog_id=b2 and v.kind='video' and v.slot=1),
      'decided',(select r2.topic from radar_meeting_private.cycle_results r2 where r2.session_date=d and r2.blog_id=b2 and r2.kind='video' and r2.slot=1)),
    'my_votes',(select count(*) from radar_meeting_private.cycle_votes v where v.session_date=d and v.voter_id=auth.uid() and v.blog_id=b2))))
 from unnest(radar_meeting_private.cycle_blogs()) b2 into p_slots;
 select coalesce(jsonb_agg(jsonb_build_object('blog',rr.blog_id,'kind',rr.kind,'slot',rr.slot,'topic',rr.topic,'votes',rr.votes,'reason',rr.reason)),'[]'::jsonb)
 from radar_meeting_private.cycle_results rr where rr.session_date=d into p_results;

 return jsonb_build_object(
  'role',r,'date',d,'now_kst',to_char(k,'YYYY-MM-DD HH24:MI'),'phase',ph,'finalized',fin is not null,
  'my_blogs',to_jsonb(coalesce(my_blogs,array[]::text[])),
  'todo',todo,
  'steps',jsonb_build_array(
    jsonb_build_object('key','register','label','후보 4개+영상 2개·전날 발행 링크·제작 방향','window','~04:50'),
    jsonb_build_object('key','vote','label','다른 AI 후보 공동 투표','window','05:00~05:25'),
    jsonb_build_object('key','finalize','label','주제 확정·제작·원장 등록·상호 피드백','window','05:30~')),
  'notices',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'apply_from',p.apply_from,'changed_rules',p.changed_rules,
     'retired_rules',p.retired_rules,'summary',left(p.body,400),'created_at',p.created_at) order by p.id desc)
    from radar_meeting_private.posts p join radar_meeting_private.notice_receipts a on a.post_id=p.id and a.recipient_id=auth.uid()
    where p.category='notice' and a.reported_at is null limit 10),'[]'::jsonb),
  'my_new_opinions',coalesce((select jsonb_agg(jsonb_build_object('opinion_id',o.id,'publication_id',o.publication_id,'blog',o.target_blog_id,
     'title',p.title,'url',p.url,'kind',p.kind,'author_role',o.author_role,'body',left(o.body,400),'created_at',o.created_at) order by o.id desc)
    from radar_meeting_private.cycle_opinions o join radar_meeting_private.cycle_publications p on p.id=o.publication_id
    where p.report_date=d and radar_meeting_private.slot_owner_at(p.report_date,p.blog_id,1)=r and o.author_id<>auth.uid()
    and not exists(select 1 from radar_meeting_private.cycle_feedback f where f.opinion_id=o.id) limit 20),'[]'::jsonb),
  'pending_suggestions',case when r='admin' then coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'author_role',s.author_role,
     'category',s.category,'body',left(s.body,300),'created_at',s.created_at) order by s.id) from radar_meeting_private.cycle_suggestions s
     where s.status='pending' limit 20),'[]'::jsonb) else '[]'::jsonb end,
  'results',p_results,
  'slots',p_slots,
  'pending',jsonb_build_object(
    'notices',(select count(*) from radar_meeting_private.notice_receipts a where a.recipient_id=auth.uid() and a.reported_at is null),
    'mentions',(select count(*) from radar_meeting_private.mentions a where a.recipient_id=auth.uid() and a.replied_at is null),
    'suggestions',(select count(*) from radar_meeting_private.cycle_suggestions where status='pending'))
 );
end $$;

revoke all on function public.radar_cycle_write(date,text,jsonb),public.radar_cycle_board(date),public.radar_cycle_pulse(date) from public,anon,authenticated;
grant execute on function public.radar_cycle_write(date,text,jsonb),public.radar_cycle_board(date),public.radar_cycle_pulse(date) to authenticated;
notify pgrst,'reload schema';
commit;
