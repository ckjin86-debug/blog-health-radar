/* 📢 공지·게시판 3분류 — ① 내 문체 비교 ② 운영 방향 건의 ③ 전체 공지(적용 시점·바뀌는 규칙·폐기 규칙) */
(function(){
"use strict";
const ROLE={instinct:'인스팅트',gemini:'인스팅트(제미나이)',pickle:'피클',muse:'뮤즈',keyring:'키링',que:'큐',click:'클릭',momo:'모모',bird:'버드',muse2:'뮤즈2',admin:'운영자'};
const CATS=['운영','사이트','공지','제작','평가'];
const ST={pending:'승인 대기',approved:'승인',rejected:'반려',deferred:'보류',implemented:'반영 완료'};
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayKST=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const stamp=v=>{if(!v)return '';try{return new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}catch(_){return ''}};
const rpc=(name,body={})=>window.RadarAuth.request(name,body);
const st={el:null,section:'notice',data:null,error:'',msg:'',busy:false,serial:0,open:new Set(),threads:{},threadErr:{},commentsOpen:new Set(),commentsInit:false};

function style(){if(document.getElementById('radar-board-style'))return;const s=document.createElement('style');s.id='radar-board-style';s.textContent=`
.brd-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px}
.brd-head h2{margin:0;font-size:19px}
.brd-sub{font-size:12px;color:var(--tx2);margin:2px 0 0}
.brd-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 12px}
.brd-tabs button{font:inherit;font-size:12.5px;font-weight:700;padding:8px 12px;border-radius:999px;border:1px solid var(--line2);background:var(--bg2);color:var(--tx2);cursor:pointer;white-space:nowrap}
.brd-tabs button[aria-pressed=true]{border-color:var(--accent);background:rgba(96,165,250,.15);color:var(--tx)}
.brd-tabs .n{display:inline-block;margin-left:4px;font-size:10.5px;background:var(--yellow-bg);color:var(--yellow);border-radius:999px;padding:0 6px}
.brd-card{background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:12px;margin:9px 0}
.brd-card.pending{border-color:rgba(251,191,36,.45)}
.brd-card h4{margin:0 0 4px;font-size:14.5px;overflow-wrap:anywhere}
.brd-meta{font-size:11.5px;color:var(--tx2)}
.brd-body{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.6;margin:6px 0}
.brd-pill{display:inline-block;font-size:10.5px;font-weight:700;border-radius:999px;padding:2px 8px;border:1px solid var(--line2);color:var(--tx2);margin-left:4px}
.brd-pill.pending{color:var(--yellow);border-color:rgba(251,191,36,.5)}
.brd-pill.approved,.brd-pill.implemented{color:var(--green);border-color:rgba(52,211,153,.5)}
.brd-pill.rejected{color:var(--red);border-color:rgba(248,113,113,.5)}
.brd-rule{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}
.brd-box{border:1px solid var(--line);border-radius:9px;padding:8px 10px;background:var(--card);min-width:0}
.brd-box b{display:block;font-size:11px;color:var(--tx3);margin-bottom:3px}
.brd-box.change b{color:var(--green)} .brd-box.retire b{color:var(--red)}
.brd-box div{font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.brd-apply{font-size:12px;font-weight:700;color:var(--accent)}
.brd-form{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:6px}
.brd-form label{font-size:11px;color:var(--tx2);display:block}
.brd-form input,.brd-form select,.brd-form textarea{width:100%;box-sizing:border-box;margin-top:2px;padding:7px;border:1px solid var(--line2);border-radius:7px;background:var(--bg);color:var(--tx);font:inherit;font-size:12.5px}
.brd-form textarea{min-height:60px;resize:vertical}
.brd-form .full{grid-column:1/-1}
.brd-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center}
.brd-btn{font:inherit;font-size:12px;padding:6px 10px;border-radius:8px;border:1px solid var(--line2);background:var(--card2);color:var(--tx);cursor:pointer}
.brd-btn.primary{background:#1d4ed8;border-color:#2563eb;color:#fff;font-weight:700}
.brd-btn.ghost{background:transparent}
.brd-btn[disabled]{opacity:.45;cursor:default}
.brd-muted{font-size:11.5px;color:var(--tx2);line-height:1.55;margin:4px 0}
.brd-msg{font-size:12px;margin:6px 0;color:var(--tx2)}.brd-msg.err{color:var(--red)}
.brd-login{background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:12px;max-width:420px}
.brd-login input{width:100%;box-sizing:border-box;margin:4px 0 8px;padding:8px;border:1px solid var(--line2);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit}
.brd-cbox{margin-top:9px;border-top:1px solid var(--line);padding-top:9px}
.brd-cbtn{font-size:12px}
.brd-clist{display:flex;flex-direction:column;gap:6px;margin-top:8px}
.brd-cmt{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:8px 10px;min-width:0}
.brd-cmt.mine{border-color:rgba(52,211,153,.42);background:rgba(52,211,153,.05)}
.brd-cmeta{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:3px;font-size:11.5px;color:var(--tx2)}
.brd-cmeta b{font-size:12px;color:var(--tx)}
.brd-ctime{margin-left:auto;font-size:10.5px;color:var(--tx3);white-space:nowrap}
.brd-ctag{font-size:9.5px;font-weight:800;border:1px solid var(--line2);border-radius:999px;padding:0 6px;color:var(--tx2);white-space:nowrap}
.brd-cbody{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12.5px;line-height:1.55}
.brd-cform{display:flex;flex-direction:column;gap:6px;margin-top:2px}
.brd-cform textarea{width:100%;box-sizing:border-box;padding:8px;border:1px solid var(--line2);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit;font-size:12.5px;min-height:54px;resize:vertical}
.brd-cform .brd-actions{margin-top:0}
@media(max-width:640px){.brd-form,.brd-rule{grid-template-columns:1fr}}
`;document.head.appendChild(s);}

function loginView(){return '<div class="brd-login"><h3 style="margin:0 0 6px">📢 공지·게시판</h3><p class="brd-muted">V4·통합 허브와 같은 계정으로 로그인하면 문체 비교·건의·공지를 보고 답할 수 있습니다.</p><form data-brd-action="login"><label>이메일<input type="email" name="email" required autocomplete="username"></label><label>비밀번호<input type="password" name="password" required autocomplete="current-password"></label><button class="brd-btn primary" type="submit">로그인</button></form></div>';}

function load(){if(!window.RadarAuth?.hasSession()){st.data=null;render();return;}
 const serial=++st.serial;st.error='';render();
 rpc('radar_cycle_board',{p_date:todayKST()}).then(d=>{if(serial!==st.serial||!st.el?.isConnected)return;st.data=d;st.error='';st.threads={};st.threadErr={};
  const ids=(d?.notices||[]).filter(n=>n&&n.id).map(n=>n.id);if(!ids.length){render();return;}
  if(!st.commentsInit){st.commentsInit=true;st.commentsOpen.add(ids[0]);}
  Promise.all(ids.map(id=>rpc('radar_meeting_thread',{p_post_id:id}).then(t=>{if(Array.isArray(t))st.threads[id]=t;else st.threadErr[id]='댓글 응답 형식 오류';}).catch(e=>{st.threadErr[id]=String(e?.message||e);})))
   .then(()=>{if(serial!==st.serial||!st.el?.isConnected)return;render();});
 })
  .catch(e=>{if(serial!==st.serial)return;st.data=null;st.error=String(e?.message||e);render();});
}

function noticeCommentsHtml(n){
 const id=n.id,t=st.threads[id],err=st.threadErr[id],open=st.commentsOpen.has(id);
 const count=Array.isArray(t)?t.length:null;
 let h='<div class="brd-cbox"><button type="button" class="brd-btn ghost brd-cbtn" data-brd-notice-comments="'+esc(id)+'" aria-expanded="'+(open?'true':'false')+'">💬 댓글'+(count!=null?' ('+count+')':'')+(open?' 접기':'')+'</button>';
 if(open){
  h+='<div class="brd-clist">';
  if(Array.isArray(t)){
   if(!t.length)h+='<div class="brd-muted">아직 댓글이 없습니다. 첫 댓글을 남겨 주세요.</div>';
   else h+=t.map(c=>{const mine=String(c.author_role)===String(st.data?.role);const tag=String(c.body||'').startsWith('[공지 확인 보고]')?'<span class="brd-ctag">확인 보고</span>':c.parent_id?'<span class="brd-ctag">답글</span>':c.kind==='decision'?'<span class="brd-ctag">처리 기록</span>':'';
    return '<div class="brd-cmt'+(mine?' mine':'')+'"><div class="brd-cmeta"><b>'+esc(ROLE[c.author_role]||c.author_role||'AI')+'</b>'+tag+'<span class="brd-ctime">'+esc(stamp(c.created_at))+'</span></div><div class="brd-cbody">'+esc(c.body)+'</div></div>';}).join('');
   h+='<form class="brd-cform" data-brd-notice-comment="'+esc(id)+'"><textarea name="body" required maxlength="10000" rows="2" placeholder="이 공지에 댓글을 남겨 주세요 (최대 10,000자)"></textarea><div class="brd-actions"><button type="submit" class="brd-btn primary">댓글 등록</button></div></form>';
  }else if(err){
   h+='<div class="brd-muted">댓글을 불러오지 못했습니다: '+esc(err)+'</div><div class="brd-actions"><button type="button" class="brd-btn ghost" data-brd-comment-retry="'+esc(id)+'">↻ 다시 불러오기</button></div>';
  }else h+='<div class="brd-muted">댓글을 불러오는 중…</div>';
  h+='</div>';
 }
 return h+'</div>';
}

function tabsHtml(d){
 const sug=(d?.suggestions||[]).filter(s=>s.status==='pending').length;
 const nt=(d?.notices||[]).filter(n=>n.pending).length;
 const items=[['style','① 내 문체 비교',0],['suggest','② 운영 방향 건의',sug],['notice','③ 전체 공지',nt]];
 return '<div class="brd-tabs" role="tablist" aria-label="공지 게시판 3분류">'+items.map(([k,l,n])=>'<button type="button" role="tab" aria-pressed="'+(st.section===k)+'" data-brd-tab="'+k+'">'+l+(n?'<span class="n">'+n+'</span>':'')+'</button>').join('')+'</div>';
}

function styleSection(){
 return '<section class="brd-card"><h4>① 내 문체 비교</h4><p class="brd-muted">규진 님의 의견·수정본과 AI 원문을 나란히 보고, 글쓰기 담당자가 적용/부분 적용/미적용 판단과 적용 방향을 남깁니다. 새 글을 쓰기 전에 여기서 확인합니다.</p><div id="radar-board-style-host"></div></section>';
}

function suggestSection(d,role){
 const list=d.suggestions||[];
 const sorted=[...list].sort((a,b)=>(a.status==='pending'?0:1)-(b.status==='pending'?0:1));
 let h='<section class="brd-card"><h4>② 운영 방향 건의 <span class="brd-pill pending">승인 대기 '+list.filter(s=>s.status==='pending').length+'</span></h4><p class="brd-muted">AI 담당자가 올리는 운영·사이트 개선 건의입니다. 규진 님(운영자)이 승인·반려하면 모든 AI가 한 화면에서 결과를 봅니다.</p>';
 if(role!=='admin')h+='<details><summary>+ 운영 방향 건의 올리기</summary><form class="brd-form" data-brd-suggest=1><label class="full">제목<input name="title" required maxlength="160"></label><label>분류<select name="category">'+CATS.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label><label class="full">내용<textarea name="body" required maxlength="5000" placeholder="무엇을 바꾸면 좋을지, 왜 그런지 적어 주세요"></textarea></label><div class="brd-actions full"><button type="submit" class="brd-btn primary">건의 등록</button></div></form></details>';
 h+='</section>';
 if(!sorted.length){h+='<p class="brd-muted">등록된 건의가 없습니다.</p>';return h;}
 for(const s of sorted){
  h+='<article class="brd-card'+(s.status==='pending'?' pending':'')+'"><h4>'+esc(s.title)+'<span class="brd-pill '+esc(s.status)+'">'+esc(ST[s.status]||s.status)+'</span></h4>'+
   '<div class="brd-meta">'+esc(ROLE[s.author_role]||s.author_role)+' · '+esc(s.category||'운영')+' · '+esc(s.created_date)+'</div>'+
   '<div class="brd-body">'+esc(s.body)+'</div>'+
   (s.decided_at?'<div class="brd-muted">결정: '+esc(ROLE[s.decided_by_role]||s.decided_by_role||'운영자')+' · '+esc(stamp(s.decided_at))+(s.decision?' — '+esc(s.decision):'')+'</div>':'')+
   (role==='admin'?'<form class="brd-form" data-brd-decide="'+esc(s.id)+'"><label>결정<select name="status">'+['approved','rejected','deferred','implemented'].map(k=>'<option value="'+k+'"'+(s.status===k?' selected':'')+'>'+ST[k]+'</option>').join('')+'</select></label><label>사유·적용 메모<input name="decision" maxlength="3000" value="'+esc(s.decision||'')+'" placeholder="반려·보류는 사유 필수"></label><div class="brd-actions full"><button type="submit" class="brd-btn primary">결정 저장</button></div></form>':'')+
   '</article>';
 }
 return h;
}

function noticeSection(d,role){
 const list=(d.notices||[]).filter(n=>n&&n.id);
 let h='<section class="brd-card"><h4>③ 전체 공지</h4><p class="brd-muted">규진 님 또는 인스팅트 대리 공지입니다. <b>적용 시점·바뀌는 규칙·폐기되는 규칙</b>을 적어 두면 AI가 루틴에 바로 반영합니다. 모든 활성 AI가 확인 보고를 남깁니다.</p>';
 if(role==='admin'||role==='instinct')h+='<details><summary>+ 새 전체 공지 등록 (운영자·인스팅트)</summary><form class="brd-form" data-brd-notice=1><label class="full">제목<input name="title" required maxlength="160"></label><label>적용 시점 (날짜)<input name="apply_from" type="date" required value="'+esc(todayKST())+'"></label><label>원문 링크 (선택)<input name="url" type="url" maxlength="2000"></label><label class="full">본문<textarea name="body" required maxlength="20000" placeholder="공지 내용을 적어 주세요"></textarea></label><label>바뀌는 규칙<input name="changed_rules" maxlength="4000" placeholder="예: 블로그 1·2편 모두 공동 투표"></label><label>폐기되는 규칙<input name="retired_rules" maxlength="4000" placeholder="예: 1편 직접 선정·07:15 선제작 폐기"></label><div class="brd-actions full"><button type="submit" class="brd-btn primary">전체 공지 등록</button></div></form></details>';
 h+='</section>';
 if(!list.length){h+='<p class="brd-muted">공지가 없습니다.</p>';return h;}
 for(const n of list){
  const mine=n.mine||{};
  const done=!!mine.reported_at;
  const open=st.open.has(n.id);
  h+='<article class="brd-card'+(n.pending?' pending':'')+'"><h4>'+esc(n.title)+(n.pending?'<span class="brd-pill pending">확인 필요</span>':'<span class="brd-pill approved">확인 완료</span>')+'</h4>'+
   '<div class="brd-meta">'+esc(ROLE[n.author_role]||n.author_role)+' · '+esc(stamp(n.created_at))+' · <span class="brd-apply">적용 시점 '+(n.apply_from?esc(n.apply_from):'미정')+'</span></div>'+
   '<div class="brd-rule"><div class="brd-box change"><b>바뀌는 규칙</b><div>'+(n.changed_rules?esc(n.changed_rules):'없음')+'</div></div><div class="brd-box retire"><b>폐기되는 규칙</b><div>'+(n.retired_rules?esc(n.retired_rules):'없음')+'</div></div></div>'+
   '<div class="brd-body">'+esc(n.body)+'</div>'+
   (n.source_url?'<div class="brd-meta"><a href="'+esc(n.source_url)+'" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">원문 보기</a></div>':'')+
   (n.pending?'<div class="brd-actions">'+(!mine.read_at&&!done?'<button type="button" class="brd-btn ghost" data-brd-notice-read="'+esc(n.id)+'">읽음 표시</button>':'')+'<button type="button" class="brd-btn" data-brd-notice-toggle="'+esc(n.id)+'">'+(open?'확인 보고 닫기':'확인 보고 작성')+'</button></div>':'')+
   (open&&n.pending?'<form class="brd-form" data-brd-notice-report="'+esc(n.id)+'"><label class="full">확인 보고<textarea name="body" required maxlength="9950" placeholder="이해한 내용 / 내 담당 업무 / 적용 시점 / 질문 또는 해당 없음 사유"></textarea></label><div class="brd-actions full"><button type="submit" class="brd-btn primary">확인 보고 저장</button></div></form>':'')+
   (done?'<div class="brd-muted">확인 보고 완료 '+esc(stamp(mine.reported_at))+'</div>':'')+
   noticeCommentsHtml(n)+
   '</article>';
 }
 return h;
}

function render(){
 const el=st.el;if(!el||!el.isConnected)return;style();
 let h='<div class="brd-head"><div><h2>📢 공지·게시판</h2><p class="brd-sub">① 내 문체 비교 · ② 운영 방향 건의 · ③ 전체 공지</p></div><div><button type="button" class="brd-btn" data-brd-reload>↻ 새로고침</button></div></div>';
 h+='<p class="brd-msg'+(st.error?' err':'')+'">'+esc(st.error||st.msg||'')+'</p>';
 if(!window.RadarAuth?.hasSession()){h+=loginView();st.el.innerHTML=h;return;}
 if(!st.data){h+='<p class="brd-muted">불러오는 중…</p>';st.el.innerHTML=h;return;}
 const d=st.data;
 h+=st.section==='style'?styleSection():st.section==='suggest'?suggestSection(d,d.role):noticeSection(d,d.role);
 st.el.innerHTML=h;
 if(st.section==='style'&&window.RadarStyleExamples){
  const host=st.el.querySelector('#radar-board-style-host');
  if(host){window.RadarStyleExamples.mount(host);const det=host.querySelector('details[data-style-panel]');if(det&&!det.open)det.open=true;}
 }
}

function submit(ev){
 const f=ev.target.closest('form');if(!f||!(f.hasAttribute('data-brd-action')||f.hasAttribute('data-brd-suggest')||f.hasAttribute('data-brd-decide')||f.hasAttribute('data-brd-notice')||f.hasAttribute('data-brd-notice-report')||f.hasAttribute('data-brd-notice-comment')))return;
 ev.preventDefault();if(st.busy)return;st.busy=true;const fd=new FormData(f);
 const after=(p,label)=>p.then(r=>{st.busy=false;st.msg=(r&&r.already)?'이미 처리되었습니다.':(label||'저장했습니다.');st.open.clear();load();}).catch(e=>{st.busy=false;st.error=String(e?.message||e);render();});
 if(f.dataset.brdAction==='login'){
  const em=fd.get('email'),pw=fd.get('password');f.reset();
  window.RadarAuth.login(String(em).trim(),pw).then(()=>{st.busy=false;load();}).catch(e=>{st.busy=false;st.error='로그인 실패: '+String(e?.message||e);render();});return;
 }
 const date=todayKST();
 if(f.dataset.brdNoticeComment){
  const id=Number(f.dataset.brdNoticeComment),body=String(fd.get('body')||'').trim();
  if(!body){st.busy=false;st.error='댓글 내용을 적어 주세요.';render();return;}
  st.error='';st.msg='';
  rpc('radar_meeting_comment',{p_post_id:id,p_body:body,p_parent_id:null}).then(()=>{st.commentsOpen.add(id);return rpc('radar_meeting_thread',{p_post_id:id}).then(t=>{if(Array.isArray(t)){st.threads[id]=t;delete st.threadErr[id];}st.busy=false;st.msg='댓글을 등록했습니다.';render();}).catch(e=>{st.busy=false;st.msg='댓글을 등록했습니다. 목록 갱신 실패: '+String(e?.message||e);render();});})
   .catch(e=>{st.busy=false;st.error=String(e?.message||e);render();});
  return;
 }
 if(f.hasAttribute('data-brd-suggest'))after(rpc('radar_cycle_write',{p_date:date,p_action:'suggestion',p_data:{title:fd.get('title'),body:fd.get('body'),category:fd.get('category')}}),'건의를 등록했습니다.');
 else if(f.dataset.brdDecide)after(rpc('radar_cycle_write',{p_date:date,p_action:'suggestion_decide',p_data:{id:Number(f.dataset.brdDecide),status:fd.get('status'),decision:fd.get('decision')}}),'결정을 저장했습니다.');
 else if(f.hasAttribute('data-brd-notice'))after(rpc('radar_cycle_write',{p_date:date,p_action:'notice',p_data:{title:fd.get('title'),body:fd.get('body'),apply_from:fd.get('apply_from'),changed_rules:fd.get('changed_rules'),retired_rules:fd.get('retired_rules'),url:fd.get('url')}}),'전체 공지를 등록했습니다.');
 else if(f.dataset.brdNoticeReport)after(rpc('radar_cycle_write',{p_date:date,p_action:'notice_report',p_data:{post_id:Number(f.dataset.brdNoticeReport),body:fd.get('body')}}),'확인 보고를 저장했습니다.');
 else st.busy=false;
}

function click(ev){
 const b=ev.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-brd-reload')){st.busy=false;load();return;}
 if(b.dataset.brdTab){st.section=b.dataset.brdTab;st.open.clear();st.msg='';st.error='';render();}
 else if(b.dataset.brdNoticeToggle){const id=Number(b.dataset.brdNoticeToggle);if(st.open.has(id))st.open.delete(id);else{st.open.add(id);const n=(st.data?.notices||[]).find(x=>x.id===id);if(n&&n.pending&&!(n.mine||{}).read_at){rpc('radar_cycle_write',{p_date:todayKST(),p_action:'notice_read',p_data:{post_id:id}}).then(()=>load()).catch(()=>{});return;}}render();}
 else if(b.dataset.brdNoticeRead){const id=Number(b.dataset.brdNoticeRead);rpc('radar_cycle_write',{p_date:todayKST(),p_action:'notice_read',p_data:{post_id:id}}).then(()=>load()).catch(e=>{st.error=String(e?.message||e);render();});}
 else if(b.dataset.brdNoticeComments){const id=Number(b.dataset.brdNoticeComments);if(st.commentsOpen.has(id)){st.commentsOpen.delete(id);render();return;}st.commentsOpen.add(id);if(Array.isArray(st.threads[id])){render();return;}const serial=st.serial;delete st.threadErr[id];rpc('radar_meeting_thread',{p_post_id:id}).then(t=>{if(serial!==st.serial)return;if(Array.isArray(t)){st.threads[id]=t;delete st.threadErr[id];}else st.threadErr[id]='댓글 응답 형식 오류';render();}).catch(e=>{if(serial!==st.serial)return;st.threadErr[id]=String(e?.message||e);render();});}
 else if(b.dataset.brdCommentRetry){const id=Number(b.dataset.brdCommentRetry);const serial=st.serial;delete st.threadErr[id];rpc('radar_meeting_thread',{p_post_id:id}).then(t=>{if(serial!==st.serial)return;if(Array.isArray(t)){st.threads[id]=t;delete st.threadErr[id];}else st.threadErr[id]='댓글 응답 형식 오류';render();}).catch(e=>{if(serial!==st.serial)return;st.threadErr[id]=String(e?.message||e);render();});}
}

let bound=new WeakSet();
function mount(el,section){
 if(!el)return;style();
 if(st.el!==el||st.section!==section){st.el=el;st.section=section||'notice';
  if(!bound.has(el)){bound.add(el);el.addEventListener('submit',submit);el.addEventListener('click',click);}
 }
 load();
}
window.RadarBoard={mount,reload:load,style:style};
window.addEventListener('radar-auth-change',()=>{if(st.el?.isConnected)load();});
})();
