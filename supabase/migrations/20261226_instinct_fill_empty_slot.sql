-- 2026-12-26 KST: cycle_apply(propose) — instinct may fill EMPTY candidate slots after the 05:30 deadline
-- until the cycle is finalized. Owner/admin rules (incl. 05:30 deadline) and the no-overwrite rule for
-- occupied candidate cells are unchanged. Replaces only radar_meeting_private.cycle_apply (from 20261223).
begin;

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
  if vkind='video' then j:=1; else
   j:=case when p_data->>'slot' in ('1','2') then (p_data->>'slot')::int end;
   if j is null then raise exception '편 번호(1 또는 2)를 확인해 주세요.'; end if;
  end if;
  cn:=case when p_data->>'cand_no' in ('1','2') then (p_data->>'cand_no')::int end;
  if cn is null then raise exception '후보 번호(1 또는 2)를 확인해 주세요.'; end if;
  owner:=radar_meeting_private.slot_owner_at(d,b,1);
  -- 2026-12-26: instinct may fill an EMPTY candidate cell (no row at this slot+cand_no)
  -- after the 05:30 deadline until the cycle is finalized; occupied cells keep the old rule.
  if p_role='instinct' and not exists(
      select 1 from radar_meeting_private.cycle_candidates c
      where c.session_date=d and c.blog_id=b and c.kind=vkind and c.slot=j and c.cand_no=cn) then
   if d<k::date then raise exception '지난 회차는 수정할 수 없습니다.'; end if;
   if fin is not null then raise exception '이미 확정된 회차입니다.'; end if;
  else
   if p_role not in (owner,'admin') then
    if p_role='instinct' then
     raise exception '이미 후보가 있는 자리는 보충 등록할 수 없습니다. 빈 자리에만 등록할 수 있습니다.' using errcode='42501';
    end if;
    raise exception '본인 담당 블로그 후보만 등록할 수 있습니다.' using errcode='42501';
   end if;
   if d<k::date then raise exception '지난 회차는 수정할 수 없습니다.'; end if;
   if fin is not null then raise exception '이미 확정된 회차입니다.'; end if;
   if d=k::date and k::time>=time '05:30' then raise exception '후보 등록 마감(05:30 KST)이 지났습니다.'; end if;
  end if;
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

commit;
