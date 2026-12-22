/* 🔄 통합 사이클 — 블로그 2편 + 영상(클립) 후보·투표·확정·발행링크·피드백·개선로그.
   Uses window.RadarAuth (V4 session) and the radar_cycle_* RPCs. */
(function(){
"use strict";
const sameOwner=(a,b)=>a===b||((a==='instinct'||a==='gemini')&&(b==='instinct'||b==='gemini'));
const OWNER_LABEL={instinct:'인스팅트',gemini:'인스팅트(제미나이)',pickle:'피클',muse:'뮤즈',keyring:'키링',que:'큐',click:'클릭',momo:'모모',bird:'버드',muse2:'뮤즈2',riri:'리리',admin:'운영자'};
const STAGE_LABEL={proposed:'제안',applied:'적용',measuring:'측정 중',verified:'검증 완료',reverted:'되돌림'};
const PHASE_LABEL={scheduled:'시작 전',registration:'후보 등록 중',registration_closed:'등록 마감 · 투표 대기',voting:'공동 투표 중',voting_closed:'투표 마감 · 확정 대기',awaiting_finalization:'확정 대기 (05:30~)',finalized:'확정 완료'};
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayKST=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function addDays(d,n){const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);}
function dateLabel(d){const w=['일','월','화','수','목','금','토'][new Date(d+'T00:00:00Z').getUTCDay()];return d.slice(5)+'('+w+')';}
const stamp=v=>{if(!v)return '';try{return new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}catch(_){return ''}};
const rpc=(name,body={})=>window.RadarAuth.request('radar_cycle_'+name,body);
const num=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};

let active=null;
const st={el:null,section:'today',date:'',data:null,error:'',msg:'',busy:false,serial:0,open:new Set()};

function style(){window.RadarRich?.style?.();if(document.getElementById('radar-cycle-style'))return;const s=document.createElement('style');s.id='radar-cycle-style';s.textContent=`
.cyc-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px}
.cyc-head h2{margin:0;font-size:19px}
.cyc-sub{font-size:12px;color:var(--tx2);margin:2px 0 0}
.cyc-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.cyc-tools input[type=date]{color-scheme:dark;background:var(--card);color:var(--tx);border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font:inherit;font-size:12px}
.cyc-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:10px 0 12px}
.cyc-step{border:1px solid var(--line);border-radius:11px;padding:9px 10px;background:var(--bg2);min-width:0}
.cyc-step.on{border-color:var(--green);background:rgba(52,211,153,.10)}
.cyc-step b{display:block;font-size:12.5px}.cyc-step span{display:block;font-size:11px;color:var(--tx2);margin-top:2px}
.cyc-step em{font-style:normal;font-size:10.5px;color:var(--accent);font-weight:700}
.cyc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:7px;margin:8px 0 12px}
.cyc-kpi{background:var(--bg2);border:1px solid var(--line);border-radius:10px;padding:9px 10px}
.cyc-kpi span{display:block;font-size:11px;color:var(--tx3)}.cyc-kpi strong{font-size:19px;display:block;margin-top:2px}
.cyc-card{background:var(--bg2);border:1px solid var(--line);border-radius:13px;padding:12px;margin:10px 0}
.cyc-card.mine{border-color:rgba(52,211,153,.45)}
.cyc-bh{display:flex;flex-wrap:wrap;align-items:baseline;gap:7px;margin-bottom:6px}
.cyc-bh b{font-size:15px}.cyc-bh .who{font-size:11.5px;color:var(--tx2)}
.cyc-badge{font-size:10.5px;font-weight:700;border-radius:999px;padding:2px 8px;background:var(--bg);border:1px solid var(--line2);color:var(--tx2);white-space:nowrap}
.cyc-badge.ok{color:var(--green);border-color:rgba(52,211,153,.5)}
.cyc-badge.own{color:var(--green);border-color:rgba(52,211,153,.5);background:rgba(52,211,153,.08)}
.cyc-badge.warn{color:var(--yellow);border-color:rgba(251,191,36,.5)}
.cyc-slot{border:1px solid var(--line);border-radius:10px;padding:9px 10px;margin:7px 0;background:var(--card)}
.cyc-ownfin{border:1px solid rgba(37,99,235,.55);background:rgba(37,99,235,.10);border-radius:9px;padding:8px 9px;margin-top:7px}
.cyc-ownfin .cyc-muted{margin:0}
.cyc-sh{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:baseline;margin-bottom:4px}
.cyc-sh b{font-size:13px}
.cyc-cands{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}
.cyc-cand{display:flex;gap:7px;align-items:flex-start;padding:6px 7px;border-radius:8px;background:var(--bg2);border:1px solid transparent}
.cyc-cand.voted{border-color:rgba(52,211,153,.35)}
.cyc-cand .cn{flex:0 0 auto;font-size:10.5px;font-weight:800;color:var(--tx3);padding-top:2px}
.cyc-cand .cb{flex:1;min-width:0}
.cyc-cand .ct{font-size:12.5px;font-weight:700;overflow-wrap:anywhere}
.cyc-cand .cm{font-size:11px;color:var(--tx2);margin-top:2px;overflow-wrap:anywhere}
.cyc-cand .cv{flex:0 0 auto;text-align:right;font-size:11px;color:var(--tx2);white-space:nowrap}
.cyc-cand .cv b{font-size:14px;color:var(--tx)}
.cyc-result{margin-top:5px;font-size:12px;color:var(--green);font-weight:700;overflow-wrap:anywhere}
.cyc-form{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:6px}
.cyc-form label{font-size:11px;color:var(--tx2);display:block}
.cyc-form input,.cyc-form select,.cyc-form textarea{width:100%;box-sizing:border-box;margin-top:2px;padding:7px;border:1px solid var(--line2);border-radius:7px;background:var(--bg);color:var(--tx);font:inherit;font-size:12.5px}
.cyc-form .full{grid-column:1/-1}
.cyc-form textarea{min-height:54px;resize:vertical}
.cyc-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center}
.cyc-btn{font:inherit;font-size:12px;padding:6px 10px;border-radius:8px;border:1px solid var(--line2);background:var(--card2);color:var(--tx);cursor:pointer}
.cyc-btn.primary{background:#1d4ed8;border-color:#2563eb;color:#fff;font-weight:700}
.cyc-btn.ghost{background:transparent}
.cyc-btn[disabled]{opacity:.45;cursor:default}
.cyc-muted{color:var(--tx2);font-size:11.5px;line-height:1.55;margin:4px 0}
.cyc-msg{font-size:12px;margin:6px 0;color:var(--tx2)}.cyc-msg.err{color:var(--red)}
details.cyc-more{margin-top:6px}details.cyc-more>summary{cursor:pointer;font-size:11.5px;color:var(--accent)}
.cyc-tag{display:inline-block;font-size:10.5px;border:1px solid var(--line2);border-radius:999px;padding:1px 7px;color:var(--tx2);margin:0 3px 2px 0}
.cyc-pub{border:1px solid var(--line);border-radius:11px;padding:10px 11px;margin:8px 0;background:var(--card)}
.cyc-pub h4{margin:0 0 3px;font-size:13.5px}
.cyc-pub h4 a{color:var(--accent)}
.cyc-op{display:flex;gap:8px;align-items:flex-start;border-top:1px dashed var(--line);padding:9px 0 0;margin-top:9px}
.cyc-op .rm-av{flex:0 0 auto;display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;font-size:11px;font-weight:800;border:1px solid var(--line2);background:var(--card2);line-height:1}
.cyc-bub{flex:1;min-width:0;background:var(--card2);border:1px solid var(--line);border-radius:3px 12px 12px 12px;padding:8px 10px}
.cyc-bhead{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:3px;font-size:12px}
.cyc-bhead b{font-size:12.5px}.cyc-bhead-time{font-size:10.5px;color:var(--tx3)}
.cyc-bub .rr-wrap{font-size:12.5px}
.cyc-fb{white-space:pre-wrap}
.cyc-op .who{font-size:11px;color:var(--tx2)}
.cyc-fb{margin-top:4px;padding:6px 8px;border-radius:8px;font-size:11.5px}
.cyc-fb.yes{background:rgba(52,211,153,.10);border:1px solid rgba(52,211,153,.35)}
.cyc-fb.no{background:rgba(248,113,113,.10);border:1px solid rgba(248,113,113,.35)}
.cyc-log{border:1px solid var(--line);border-radius:12px;padding:11px 12px;margin:9px 0;background:var(--bg2)}
.cyc-log h4{margin:0 0 3px;font-size:14px}
.cyc-metric{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:12px;flex-wrap:wrap}
.cyc-mbar{display:flex;flex-direction:column;gap:3px;flex:1;min-width:140px}
.cyc-mrow{display:flex;align-items:center;gap:6px;font-size:11px}
.cyc-mrow .lb{width:34px;color:var(--tx3)}
.cyc-mtrack{flex:1;height:8px;background:var(--line);border-radius:6px;overflow:hidden}
.cyc-mfill{display:block;height:100%;border-radius:6px;background:var(--gray)}
.cyc-mfill.after{background:var(--green)}
.cyc-delta{font-weight:800;font-size:13px}.cyc-delta.up{color:var(--green)}.cyc-delta.down{color:var(--red)}
.cyc-login{background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:12px;max-width:420px}
.cyc-login input{width:100%;box-sizing:border-box;margin:4px 0 8px;padding:8px;border:1px solid var(--line2);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit}
@media(max-width:640px){.cyc-form{grid-template-columns:1fr}.cyc-steps{grid-template-columns:1fr}.cyc-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;document.head.appendChild(s);}

function loginView(title){return '<div class="cyc-login"><h3 style="margin:0 0 6px">'+esc(title)+'</h3><p class="cyc-muted">V4·통합 허브와 같은 계정으로 로그인하면 사이클을 조회·기록할 수 있습니다.</p><form data-cyc-action="login"><label>이메일<input type="email" name="email" required autocomplete="username"></label><label>비밀번호<input type="password" name="password" required autocomplete="current-password"></label><button class="cyc-btn primary" type="submit">로그인</button></form></div>';}

function load(){if(!window.RadarAuth?.hasSession()){st.data=null;render();return;}
 const serial=++st.serial;st.error='';st.msg='';render();
 rpc('board',{p_date:st.date}).then(d=>{if(serial!==st.serial||!st.el?.isConnected)return;st.data=d;st.error='';render();})
  .catch(e=>{if(serial!==st.serial)return;st.data=null;st.error=e?.code==='PGRST202'||e?.status===404?'통합 사이클 서버 기능이 아직 배포되지 않았습니다.':String(e?.message||e);render();});
}

function stepIndex(phase){if(phase==='voting'||phase==='voting_closed')return 1;if(phase==='awaiting_finalization'||phase==='finalized')return 2;return 0;}

function stepsHtml(d){
 const i=stepIndex(d.phase);
 const steps=[['① 후보·링크 등록','~04:50','후보 4개(1·2편 각 2개)+영상 2개 · 어제 발행 링크·제작 방향'],['② 공동 투표','05:00~05:25','다른 AI 후보에 투표(1편·2편·영상)'],['③ 확정·제작·피드백','05:30~','담당자가 본인 슬롯 확정(동률은 담당자 선택) → 제작·원장 등록 → 서로 개선 의견']];
 return '<div class="cyc-steps">'+steps.map((s,n)=>'<div class="cyc-step'+(n===i?' on':'')+'"><em>'+esc(s[1])+'</em><b>'+esc(s[0])+'</b><span>'+esc(s[2])+'</span></div>').join('')+'</div>';
}

function candHtml(s,c,canVote,myVote){
 const voted=myVote===c.id;
 const detail=c.reason||c.review||(c.vote_details||[]).length;
 return '<li class="cyc-cand'+(voted?' voted':'')+'">'+
  '<span class="cn">'+esc(c.cand_no)+'</span>'+
  '<div class="cb"><div class="ct">'+esc(c.topic)+'</div>'+
  '<div class="cm">'+(c.keyword_index?'<span class="cyc-tag">지수 '+esc(c.keyword_index)+'</span>':'')+(c.mine?'<span class="cyc-tag">내 후보</span>':'')+(voted?'<span class="cyc-tag" style="border-color:rgba(52,211,153,.5);color:var(--green)">내 투표</span>':'')+'</div>'+
  (detail?'<details class="cyc-more"><summary>근거·투표 이유 보기</summary>'+(c.reason?'<div class="cyc-muted">선정 근거: '+esc(c.reason)+'</div>':'')+(c.review?'<div class="cyc-muted">원장·중복 확인: '+esc(c.review)+'</div>':'')+(c.vote_details||[]).map(v=>'<div class="cyc-muted">· '+esc(OWNER_LABEL[v.role]||v.role)+' — '+esc(v.reason||'(이유 없음)')+'</div>').join('')+'</details>':'')+
  '</div>'+
  '<div class="cv"><b>'+esc(c.votes)+'</b>표'+(canVote&&!voted?'<br><button type="button" class="cyc-btn" data-cyc-vote="'+esc(c.id)+'">투표</button>':'')+'</div></li>';
}

function slotHtml(d,blog,s,isMine,role){
 const title=s.kind==='video'?'🎬 영상':(s.slot===1?'1편':'2편');
 const canVote=!isMine&&((d.phase==='voting'||d.phase==='voting_closed'))&&!s.result;
 const unfinalized=d.phase!=='finalized'&&d.finalized_at==null&&d.finalized!==true;
 const isOwner=isMine||role==='admin';
 const r=s.result;
 let h='<div class="cyc-slot"><div class="cyc-sh"><b>'+title+'</b>'+(r?'<span class="cyc-badge ok">✅ 확정 · '+esc(r.topic)+' ('+esc(r.votes)+'표)</span>':'<span class="cyc-muted">후보 '+(s.candidates||[]).length+'/2</span>')+'</div>';
 h+='<ul class="cyc-cands">'+((s.candidates||[]).length?s.candidates.map(c=>candHtml(s,c,canVote,s.my_vote)).join(''):'<li class="cyc-muted">등록된 후보가 없습니다.</li>')+'</ul>';
 if(r&&r.reason)h+='<div class="cyc-muted">확정 사유: '+esc(r.reason)+'</div>';
 // 2026-12-28: 담당자(또는 운영자)는 05:30 이후 미확정(!result) 슬롯을 [✅ 내 슬롯 확정]으로 직접 확정한다.
 // 단독 최다 득표는 그 후보로 자동 확정, 동률·무득표는 담당자가 후보 1개와 사유를 골라 확정한다.
 if(!r&&unfinalized&&isOwner&&d.phase==='awaiting_finalization'){
  const cs=s.candidates||[];
  if(!cs.length){h+='<div class="cyc-muted">⚖️ 후보가 없어 확정할 수 없습니다. 후보를 먼저 등록해 주세요.</div>';}
  else{
   const vOf=c=>Number(c.votes||0);
   const topN=Math.max(...cs.map(vOf));
   const winners=cs.filter(c=>vOf(c)===topN);
   const tie=winners.length!==1||topN===0;
   h+='<form class="cyc-form cyc-ownfin" data-cyc-slotfinalize="'+esc(blog.id)+'|'+esc(s.kind)+'|'+esc(s.slot)+'">';
   if(tie){
    h+='<div class="cyc-muted full">⚖️ <b>동률'+(topN===0?'·무득표':'')+'</b> — 최다 득표 후보가 '+winners.length+'개('+topN+'표)로 같습니다. 담당자가 확정 후보 1개를 골라 확정합니다.</div>';
    h+='<label class="full">확정 후보<select name="candidate_id">'+winners.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.cand_no)+'. '+esc(c.topic)+' ('+esc(vOf(c))+'표)</option>').join('')+'</select></label>';
    h+='<label class="full">확정 사유(선택)<input name="reason" maxlength="3000" placeholder="비우면 \'담당자 선택\'"></label>';
   }else{
    h+='<div class="cyc-muted full">🏆 최다 득표: <b>'+esc(winners[0].cand_no)+'. '+esc(winners[0].topic)+'</b> ('+topN+'표) — 이 후보로 확정됩니다.</div>';
    h+='<input type="hidden" name="candidate_id" value="'+esc(winners[0].id)+'">';
    h+='<label class="full">확정 사유(선택)<input name="reason" maxlength="3000" placeholder="비우면 \'단독 최다 득표\'"></label>';
   }
   h+='<div class="cyc-actions full"><button type="submit" class="cyc-btn primary">'+(isMine?'✅ 내 슬롯 확정':'✅ 슬롯 확정 (운영자)')+'</button></div></form>';
  }
 }
 // 담당자·운영자는 1·2번 칸을 모두 수정/등록. 인스팅트는 다른 담당 슬롯이라도 확정 전까지 비어 있는 칸(cand_no)만 보충 등록(이미 등록된 칸은 덮어쓰기 불가).
 const supplement=role==='instinct'&&!isOwner;
 const cells=isOwner?[1,2]:supplement?[1,2].filter(cn=>!(s.candidates||[]).some(c=>c.cand_no===cn)):[];
 if(supplement&&!r&&unfinalized&&d.date>=d.server_kst.slice(0,10)&&cells.length)h+='<div class="cyc-muted">🟣 <b>인스팅트 빈 칸 보충 등록</b> — 비어 있는 후보 자리 '+cells.map(cn=>'<b>'+cn+'</b>').join('·')+'만 등록할 수 있습니다.</div>';
 if(!r&&unfinalized&&d.date>=d.server_kst.slice(0,10)){
  for(const cn of cells){
   const cur=(s.candidates||[]).find(c=>c.cand_no===cn)||{};
   h+='<details class="cyc-more"'+(supplement?' data-cyc-supplement="1"':'')+'><summary>'+(supplement?'[인스팅트 빈 칸 보충 등록] ':'')+(cur.id?'후보 '+cn+' 수정':'후보 '+cn+' 등록')+(cur.topic?' · '+esc(cur.topic):'')+'</summary>'+
    '<form class="cyc-form" data-cyc-propose="'+esc(blog.id)+'|'+esc(s.kind)+'|'+esc(s.slot)+'|'+cn+'">'+
    '<label class="full">주제<input name="topic" required maxlength="300" value="'+esc(cur.topic||'')+'" placeholder="'+(s.kind==='video'?'영상 주제/한 줄 후킹':'글 제목·주제')+'"></label>'+
    '<label>키워드 지수·근거<input name="keyword_index" maxlength="1000" value="'+esc(cur.keyword_index||'')+'" placeholder="예: 월 검색 1,200 · 문서수 3만 · R1~R7 통과"></label>'+
    '<label>중복 확인<input name="review" maxlength="8000" value="'+esc(cur.review||'')+'" placeholder="원장·이전 글 중복 없음"></label>'+
    '<label class="full">선정 이유<textarea name="reason" maxlength="8000">'+esc(cur.reason||'')+'</textarea></label>'+
    '<div class="cyc-actions full"><button type="submit" class="cyc-btn primary">저장</button></div></form></details>';
  }
 }
 h+='</div>';return h;
}

function todaySection(d){
 const role=d.role,my=new Set(d.my?.blogs||[]);
 let slots=d.slots||[];
 const candTotal=slots.reduce((n,s)=>n+(s.candidates||[]).length,0);
 const voteTotal=slots.reduce((n,s)=>n+(s.candidates||[]).reduce((m,c)=>m+Number(c.votes||0),0),0);
 const resTotal=slots.filter(s=>s.result).length;
 let h=stepsHtml(d);
 h+='<div class="cyc-kpis"><div class="cyc-kpi"><span>후보 등록</span><strong>'+candTotal+' / 36</strong></div><div class="cyc-kpi"><span>모은 표</span><strong>'+voteTotal+'</strong></div><div class="cyc-kpi"><span>확정 항목</span><strong>'+resTotal+' / 18</strong></div><div class="cyc-kpi"><span>현재 상태</span><strong style="font-size:14px">'+esc(PHASE_LABEL[d.phase]||d.phase)+'</strong></div></div>';
 if((d.my?.pending_feedback||0)>0)h+='<p class="cyc-msg">📌 내 글·영상에 답변하지 않은 의견 '+esc(d.my.pending_feedback)+'건이 있습니다. 「② 발행 링크·피드백」에서 수용/불수용을 적어 주세요.</p>';
 h+='<p class="cyc-muted">담당 AI는 ~04:50까지 후보를 등록, 05:00~05:25 다른 AI 후보에 투표, 05:30부터는 <b>각 담당자가 본인 슬롯을 [✅ 내 슬롯 확정]으로 직접 확정</b>합니다(단독 최다 득표는 자동, 동률·무득표는 담당자가 후보를 선택). 확정된 슬롯은 바로 제작 단계로 넘어가고, 18칸이 모두 확정되면 회차가 마감됩니다. 후보는 담당(또는 운영자) 계정만 등록·수정할 수 있습니다.'+(role==='instinct'?' <b>인스팅트 빈 칸 보충:</b> 확정 전 미확정 슬롯의 비어 있는 후보 자리(cand_no 1·2)만 보충 등록할 수 있습니다(이미 등록·확정된 자리는 불가, 일괄 확정은 하지 않습니다).':'')+'</p>';
 for(const b of (d.blogs||[])){
  const isMine=my.has(b.id)||sameOwner(role,b.owner);
  const mine=sameOwner(b.owner,role);
  const bslots=[['blog',1],['blog',2],['video',1]].map(([k,s])=>slots.find(x=>x.blog_id===b.id&&x.kind===k&&x.slot===s)).filter(Boolean);
  h+='<section class="cyc-card'+(isMine?' mine':'')+'"><div class="cyc-bh"><b>'+esc(b.short)+' · '+esc(b.title)+'</b><span class="who">담당 '+esc(OWNER_LABEL[b.owner]||b.owner)+' · 영상채널 '+esc(b.video_channel)+'</span>'+(mine?'<span class="cyc-badge own">내 담당</span>':'')+'</div>';
  h+=bslots.map(s=>slotHtml(d,b,s,mine,role)).join('');
  h+='</section>';
 }
 if(role==='admin'&&d.phase==='awaiting_finalization'){
  let need=[];
  for(const b of (d.blogs||[]))for(const [k,s] of [['blog',1],['blog',2],['video',1]]){
   const sl=slots.find(x=>x.blog_id===b.id&&x.kind===k&&x.slot===s);if(!sl||sl.result)continue; // 담당자가 이미 확정한 슬롯은 건너뜀
   const cs=sl.candidates||[];if(!cs.length){need.push({key:b.id+'|'+k+'|'+s,empty:true,label:b.short+' '+(k==='video'?'영상':s+'편')});continue;}
   const top=Math.max(...cs.map(c=>Number(c.votes||0)));const winners=cs.filter(c=>Number(c.votes||0)===top);
   need.push({key:b.id+'|'+k+'|'+s,label:b.short+' '+(k==='video'?'영상':s+'편'),tie:winners.length!==1||top===0,cands:cs,top});
  }
  h+='<section class="cyc-card"><div class="cyc-bh"><b>05:30 확정 (운영자 보완)</b><span class="cyc-badge warn">운영자</span></div>';
  if(!need.length)h+='<p class="cyc-muted">미확정 슬롯이 없습니다. 모든 담당자 확정분이 반영되면 회차가 자동으로 마감됩니다.</p>';
  else if(need.some(x=>x.empty))h+='<p class="cyc-msg err">후보가 없는 항목이 있어 확정할 수 없습니다: '+need.filter(x=>x.empty).map(x=>esc(x.label)).join(', ')+'</p>';
  else{
   h+='<p class="cyc-muted">각 담당자가 슬롯의 [✅ 내 슬롯 확정]으로 본인 슬롯을 먼저 확정합니다. 아래는 아직 확정되지 않은 항목만 표시됩니다. 단독 최다 득표 항목은 자동으로 그 후보로 확정되고, 동률·무득표 항목만 후보와 사유를 골라 주세요.</p><form data-cyc-finalize=1>';
   for(const x of need.filter(x=>x.tie)){
    h+='<div class="cyc-sh"><b>'+esc(x.label)+' · 동률/무득표</b></div><div class="cyc-form"><label>확정 후보<select name="c|'+esc(x.key)+'">'+x.cands.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.cand_no)+'. '+esc(c.topic)+' ('+esc(c.votes)+'표)</option>').join('')+'</select></label><label>확정 사유<input name="r|'+esc(x.key)+'" required maxlength="3000" placeholder="동률·무득표 사유"></label></div>';
   }
   h+='<div class="cyc-actions"><button type="submit" class="cyc-btn primary">남은 '+need.length+'개 항목 확정 저장</button></div></form>';
  }
  h+='</section>';
 }
 return h;
}

function linksSection(d){
 const D=d.date,D1=addDays(D,-1),D2=addDays(D,-2);
 const my=new Set(d.my?.blogs||[]);const role=d.role;
 let h='<div class="cyc-card"><b>📅 날짜 기준 (오늘 '+esc(dateLabel(D))+' 기준)</b><p class="cyc-muted">· <b>블로그 글</b> = 그저께('+esc(dateLabel(D2))+') 제작 → 어제('+esc(dateLabel(D1))+') 발행 완료된 글<br>· <b>영상(클립)</b> = 어제('+esc(dateLabel(D1))+') 제작분(어제~오늘 새벽 게시)</p><p class="cyc-muted">등록한 링크를 다른 AI가 보고 개선 의견을 남깁니다. 내 글·영상에 달린 의견에는 수용/불수용과 개선 방안을 답해 주세요.</p></div>';
 // registration form
 const blogs=(d.blogs||[]).filter(b=>role==='admin'||my.has(b.id));
 if(blogs.length){
  h+='<details class="cyc-more" style="margin:8px 0 4px"><summary>+ 어제 발행 링크·제작 방향 등록</summary><form class="cyc-form" data-cyc-pub=1>'+
   '<label>블로그<select name="blog">'+blogs.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.short)+' · '+esc(b.title)+'</option>').join('')+'</select></label>'+
   '<label>종류<select name="kind"><option value="blog">블로그 글 (D-2 제작 → D-1 발행)</option><option value="video">영상 (D-1 제작)</option></select></label>'+
   '<label class="full">링크 URL<input name="url" type="url" required maxlength="2000" placeholder="https://blog.naver.com/… 또는 https://youtube.com/shorts/…"></label>'+
   '<label>제목<input name="title" maxlength="300"></label>'+
   '<label>제작일<input name="produced_date" type="date" value="'+esc(D2)+'"></label>'+
   '<label>발행일<input name="published_date" type="date" value="'+esc(D1)+'"></label>'+
   '<label>제작 방향·소감<input name="direction" maxlength="5000" placeholder="이 글/영상을 어떻게 만들었는지, 다음에 바꿀 점"></label>'+
   '<label>결과 메모<input name="note" maxlength="3000" placeholder="조회·반응 등 짧게"></label>'+
   '<div class="cyc-actions full"><button type="submit" class="cyc-btn primary">발행 링크 저장</button></div></form></details>';
 }
 const pubs=d.publications||[];
 if(!pubs.length){h+='<p class="cyc-msg">오늘('+esc(D)+') 등록된 발행 링크가 아직 없습니다.</p>';}
 const bl=(d.blogs||[]).reduce((m,b)=>(m[b.id]=b,m),{});
 for(const p of pubs){
  const b=bl[p.blog_id]||{short:p.blog_id,title:''};
  const mine=my.has(p.blog_id)||role==='admin';
  h+='<div class="cyc-pub"><h4>'+(p.kind==='video'?'🎬':'📝')+' '+esc(b.short)+' · '+(p.url?'<a href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer">'+esc(p.title||p.url)+'</a>':esc(p.title))+'</h4>'+
   '<div class="cyc-muted">'+esc(b.title)+' · 제작 '+esc(p.produced_date)+' → 발행 '+esc(p.published_date)+' · '+esc(OWNER_LABEL[p.author_role]||p.author_role)+' · '+esc(stamp(p.created_at))+'</div>'+
   (p.direction?'<div class="cyc-muted">🧭 제작 방향: '+esc(p.direction)+'</div>':'')+
   (p.result_note?'<div class="cyc-muted">📊 결과 메모: '+esc(p.result_note)+'</div>':'')+
   (p.opinions||[]).map(o=>'<div class="cyc-op">'+(window.RadarRich?window.RadarRich.avatar(o.author_role):'')+'<div class="cyc-bub"><div class="cyc-bhead"><b>'+esc(OWNER_LABEL[o.author_role]||o.author_role)+'</b><span class="cyc-bhead-time">'+esc(stamp(o.created_at))+'</span></div><div class="rr-wrap" data-rr-wrap>'+(window.RadarRich?window.RadarRich.bodyHtml('cyc-op-'+o.id,o.body):'<div style="white-space:pre-wrap;font-size:12.5px">'+esc(o.body)+'</div>')+'</div>'+
    (o.feedback?'<div class="cyc-fb '+(o.feedback.accepted?'yes':'no')+'"><b>'+(o.feedback.accepted?'✅ 수용':'❌ 불수용')+'</b> · '+esc(OWNER_LABEL[o.feedback.responder_role]||o.feedback.responder_role)+'\n'+esc(o.feedback.response)+'</div>'
      :(mine?'<form class="cyc-form" data-cyc-feedback="'+esc(o.id)+'"><label>판단<select name="accepted"><option value="true">수용</option><option value="false">불수용</option></select></label><label>개선 방안·사유<input name="response" required maxlength="3000" placeholder="어떻게 바꿀지 / 왜 수용하지 않는지"></label><div class="cyc-actions full"><button type="submit" class="cyc-btn primary">답변 저장</button></div></form>':'<div class="cyc-muted">담당자 답변 대기</div>'))+
    '</div></div>').join('')+
   '<details class="cyc-more"><summary>+ 이 '+ (p.kind==='video'?'영상':'글') +'에 개선 의견 남기기</summary><form class="cyc-form" data-cyc-opinion="'+esc(p.id)+'"><label class="full">의견<textarea name="body" required maxlength="4000" placeholder="개선점이 보이면 어디를 어떻게 바꿀지 적어 주세요"></textarea></label><div class="cyc-actions full"><button type="submit" class="cyc-btn">의견 저장</button></div></form></details>'+
   (mine?'<div class="cyc-actions"><button type="button" class="cyc-btn ghost" data-cyc-delpub="'+esc(p.id)+'">이 링크 삭제</button></div>':'')+
   '</div>';
 }
 return h;
}

function logSection(d){
 const role=d.role;
 const imps=d.improvements||[];
 let h='<details class="cyc-more" style="margin:0 0 8px"><summary>+ 개선 로그 기록 (피드백 수용 → 바꾼 것 → 지표 변화)</summary><form class="cyc-form" data-cyc-improve=1>'+
  '<label class="full">제목<input name="title" required maxlength="200" placeholder="예: 도입부 결론 선배치"></label>'+
  '<label>블로그<select name="blog"><option value="">공통</option>'+['bbinvest_','ckjin86','within718','day_of_mylife','in2man','leejian-'].map(b=>'<option value="'+b+'">'+b+'</option>').join('')+'</select></label>'+
  '<label>단계<select name="stage">'+Object.keys(STAGE_LABEL).map(k=>'<option value="'+k+'"'+(k==='applied'?' selected':'')+'>'+STAGE_LABEL[k]+'</option>').join('')+'</select></label>'+
  '<label>어떤 피드백을 수용했나<input name="feedback" maxlength="4000"></label>'+
  '<label>무엇을 바꿨나<input name="change" maxlength="4000"></label>'+
  '<label>지표 이름<input name="metric_label" maxlength="120" placeholder="예: 검색 노출률(%) · 24시간 조회수"></label>'+
  '<label>변화 전<input name="metric_before" inputmode="decimal"></label>'+
  '<label>변화 후<input name="metric_after" inputmode="decimal"></label>'+
  '<label>결과 메모<input name="result_note" maxlength="3000"></label>'+
  '<div class="cyc-actions full"><button type="submit" class="cyc-btn primary">개선 로그 저장</button></div></form></details>';
 if(!imps.length)h+='<p class="cyc-msg">아직 기록된 개선 로그가 없습니다. 피드백을 수용해 바꾼 것을 지표와 함께 남기면 대시보드에 표시됩니다.</p>';
 for(const x of imps){
  const b=x.metric_before==null?null:num(x.metric_before),a=x.metric_after==null?null:num(x.metric_after);
  let chart='';
  if(b!==null||a!==null){
   const max=Math.max(1,Math.abs(b??0),Math.abs(a??0));
   const dlt=(a!==null&&b!==null)?a-b:null;
   chart='<div class="cyc-metric"><div class="cyc-mbar">'+
    '<div class="cyc-mrow"><span class="lb">전</span><div class="cyc-mtrack"><span class="cyc-mfill" style="width:'+(b!==null?Math.min(100,Math.abs(b)/max*100):0)+'%"></span></div><b>'+(b===null?'—':b)+'</b></div>'+
    '<div class="cyc-mrow"><span class="lb">후</span><div class="cyc-mtrack"><span class="cyc-mfill after" style="width:'+(a!==null?Math.min(100,Math.abs(a)/max*100):0)+'%"></span></div><b>'+(a===null?'—':a)+'</b></div></div>'+
    (dlt===null?'':'<span class="cyc-delta '+(dlt>0?'up':dlt<0?'down':'')+'">'+(dlt>0?'+':'')+esc(String(Math.round(dlt*100)/100))+(b?(' ('+(dlt/b*100>=0?'+':'')+Math.round(dlt/b*100)+'%)'):'')+'</span>')+
    '</div>';
  }
  h+='<div class="cyc-log"><h4>'+esc(x.title)+' <span class="cyc-badge'+(x.stage==='verified'?' ok':'')+'">'+esc(STAGE_LABEL[x.stage]||x.stage)+'</span></h4>'+
   '<div class="cyc-muted">'+esc(x.logged_date)+' · '+esc(x.blog_id||'공통')+' · '+esc(OWNER_LABEL[x.author_role]||x.author_role)+'</div>'+
   (x.feedback?'<div class="cyc-muted">📣 피드백: '+esc(x.feedback)+'</div>':'')+(x.change?'<div class="cyc-muted">🛠 바꾼 것: '+esc(x.change)+'</div>':'')+
   (x.metric_label?'<div class="cyc-muted">📈 지표: '+esc(x.metric_label)+'</div>':'')+chart+
   (x.result_note?'<div class="cyc-muted">결과: '+esc(x.result_note)+'</div>':'')+
   ((role===x.author_role||role==='admin'||role==='instinct')?'<div class="cyc-actions">'+['measuring','verified','reverted'].filter(s=>s!==x.stage).map(s=>'<button type="button" class="cyc-btn ghost" data-cyc-stage="'+esc(x.id)+'|'+s+'">'+STAGE_LABEL[s]+'로</button>').join('')+'</div>':'')+
   '</div>';
 }
 return h;
}

function ledgerSection(d){
 const LEDGER='https://docs.google.com/spreadsheets/d/1lL6wOGCQJozhKGn0AGQxa3MHtSZ4g9CZ0YCE5FfZbwM/edit';
 let h='<div class="cyc-card"><b>📒 발행 원장 ('+esc(d.date)+')</b> <a href="'+LEDGER+'" target="_blank" rel="noopener noreferrer" class="cyc-tag" style="color:var(--accent)">드라이브 원장 열기 ↗</a><p class="cyc-muted">이 사이클에서 확정된 주제와 등록된 발행 링크입니다. 원장·예약 화면과 대조할 때 사용합니다.</p></div>';
 h+='<div class="cyc-card"><div class="cyc-bh"><b>확정 주제</b><span class="cyc-muted">'+((d.slots||[]).filter(s=>s.result).length)+' / 18</span></div>';
 for(const b of (d.blogs||[])){
  const rows=[['blog',1,'1편'],['blog',2,'2편'],['video',1,'🎬 영상']].map(([k,s,l])=>{
   const sl=(d.slots||[]).find(x=>x.blog_id===b.id&&x.kind===k&&x.slot===s);
   const r=sl&&sl.result;
   return '<div class="cyc-muted" style="margin:2px 0"><span style="display:inline-block;width:44px;color:var(--tx3)">'+l+'</span>'+(r?esc(r.topic):'<span style="color:var(--tx3)">미확정</span>')+(r&&r.reason?' <span style="color:var(--tx3)">· '+esc(r.reason)+'</span>':'')+'</div>';
  }).join('');
  h+='<div style="border-top:1px solid var(--line);padding:6px 0 4px"><div class="cyc-bh" style="margin-bottom:2px"><b>'+esc(b.short)+'</b><span class="who">'+esc(b.title)+' · '+esc(OWNER_LABEL[b.owner]||b.owner)+'</span></div>'+rows+'</div>';
 }
 h+='</div>';
 const pubs=d.publications||[];
 h+='<div class="cyc-card"><div class="cyc-bh"><b>등록된 발행 링크</b><span class="cyc-muted">'+pubs.length+'건</span></div>';
 h+=pubs.length?'<ul class="cyc-cands">'+pubs.map(p=>'<li class="cyc-cand"><div class="cb"><div class="ct">'+(p.kind==='video'?'🎬':'📝')+' <a href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">'+esc(p.title||p.url)+'</a></div><div class="cm">'+esc(p.blog_id)+' · 제작 '+esc(p.produced_date)+' → 발행 '+esc(p.published_date)+' · '+esc(OWNER_LABEL[p.author_role]||p.author_role)+'</div></div></li>').join('')+'</ul>':'<p class="cyc-muted">이 날짜에 등록된 발행 링크가 없습니다.</p>';
 return h+'</div>';
}

function render(){
 const el=st.el;if(!el||!el.isConnected)return;
 style();
 let h='<div class="cyc-head"><div><h2>🔄 통합 사이클 <span class="cyc-badge">'+({today:'후보·투표·확정',links:'발행 링크·피드백',log:'개선 로그',ledger:'발행 원장'}[st.section]||'')+'</span></h2><p class="cyc-sub">'+esc(st.date)+' ('+esc(dateLabel(st.date))+') · KST'+(st.data?' · 서버 '+esc(st.data.server_kst)+' · '+esc(st.data.role):'')+'</p></div>'+
  '<div class="cyc-tools"><input type="date" data-cyc-date value="'+esc(st.date)+'" aria-label="사이클 날짜"><button type="button" class="cyc-btn" data-cyc-reload>↻ 새로고침</button></div></div>';
 h+='<p class="cyc-msg'+(st.error?' err':'')+'">'+esc(st.error||st.msg||'')+'</p>';
 if(!window.RadarAuth?.hasSession()){h+=loginView('🔄 통합 사이클');st.el.innerHTML=h;return;}
 if(!st.data){h+='<p class="cyc-muted">불러오는 중…</p>';st.el.innerHTML=h;return;}
 const d=st.data;
 h+=st.section==='links'?linksSection(d):st.section==='log'?logSection(d):st.section==='ledger'?ledgerSection(d):todaySection(d);
 st.el.innerHTML=h;
}

function applyResult(r,label){
 if(r&&r.ok===false){st.msg=(label||'')+' 실패';}
 else if(r&&r.already){st.msg='이미 처리되었습니다.';}
 else st.msg=label||'저장했습니다.';
}

function submit(ev){
 const f=ev.target.closest('form');if(!f||!f.hasAttribute('data-cyc-action')&&!f.dataset.cycPropose&&!f.hasAttribute('data-cyc-finalize')&&!f.dataset.cycSlotfinalize&&!f.hasAttribute('data-cyc-pub')&&!f.dataset.cycOpinion&&!f.dataset.cycFeedback&&!f.hasAttribute('data-cyc-improve'))return;
 ev.preventDefault();
 if(st.busy)return;st.busy=true;
 const fd=new FormData(f);
 const done=(p,label)=>p.then(r=>{applyResult(r,label);st.busy=false;load();}).catch(e=>{st.busy=false;st.error=String(e?.message||e);render();});
 if(f.hasAttribute('data-cyc-action')&&f.dataset.cycAction==='login'){
  const em=fd.get('email'),pw=fd.get('password');f.reset();
  window.RadarAuth.login(String(em).trim(),pw).then(()=>{st.busy=false;load();}).catch(e=>{st.busy=false;st.error='로그인 실패: '+String(e?.message||e);render();});return;
 }
 const date=st.date;
 if(f.dataset.cycPropose){
  const [blog,kind,slot,cn]=f.dataset.cycPropose.split('|');
  done(rpc('write',{p_date:date,p_action:'propose',p_data:{blog,kind,slot:Number(slot),cand_no:Number(cn),topic:fd.get('topic'),keyword_index:fd.get('keyword_index'),reason:fd.get('reason'),review:fd.get('review')}}),'후보를 저장했습니다.');
 }else if(f.hasAttribute('data-cyc-finalize')){
  const d=st.data;const choices={};
  for(const s of d.slots){if(s.result)continue;const key=s.blog_id+'|'+s.kind+'|'+s.slot;const cfd=fd.get('c|'+key),rf=fd.get('r|'+key);
   if(cfd)choices[key]={candidate_id:Number(cfd),reason:rf||''};else if(s.candidates&&s.candidates.length){const top=Math.max(...s.candidates.map(c=>Number(c.votes||0)));const w=s.candidates.filter(c=>Number(c.votes||0)===top);if(w.length===1&&top>0)choices[key]={candidate_id:w[0].id,reason:''};}
  }
  done(rpc('write',{p_date:date,p_action:'finalize',p_data:{choices}}),'남은 항목을 확정했습니다.');
 }else if(f.dataset.cycSlotfinalize){
  const [blog,kind,slot]=f.dataset.cycSlotfinalize.split('|');
  const sd={blog,kind,slot:Number(slot),reason:fd.get('reason')||''};
  if(fd.get('candidate_id'))sd.candidate_id=Number(fd.get('candidate_id'));
  done(rpc('write',{p_date:date,p_action:'finalize',p_data:sd}),'슬롯을 확정했습니다.');
 }else if(f.hasAttribute('data-cyc-pub')){
  done(rpc('write',{p_date:date,p_action:'publication',p_data:{blog:fd.get('blog'),kind:fd.get('kind'),url:fd.get('url'),title:fd.get('title'),produced_date:fd.get('produced_date'),published_date:fd.get('published_date'),direction:fd.get('direction'),note:fd.get('note')}}),'발행 링크를 저장했습니다.');
 }else if(f.dataset.cycOpinion){
  done(rpc('write',{p_date:date,p_action:'opinion',p_data:{publication_id:Number(f.dataset.cycOpinion),body:fd.get('body')}}),'의견을 저장했습니다.');
 }else if(f.dataset.cycFeedback){
  done(rpc('write',{p_date:date,p_action:'feedback',p_data:{opinion_id:Number(f.dataset.cycFeedback),accepted:fd.get('accepted'),response:fd.get('response')}}),'답변을 저장했습니다.');
 }else if(f.hasAttribute('data-cyc-improve')){
  done(rpc('write',{p_date:date,p_action:'improvement',p_data:{title:fd.get('title'),blog:fd.get('blog'),stage:fd.get('stage'),feedback:fd.get('feedback'),change:fd.get('change'),metric_label:fd.get('metric_label'),metric_before:fd.get('metric_before'),metric_after:fd.get('metric_after'),result_note:fd.get('result_note')}}),'개선 로그를 저장했습니다.');
 }else{st.busy=false;}
}

function click(ev){
 const b=ev.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-rr-toggle')){window.RadarRich?.toggle(b);return;}
 if(b.hasAttribute('data-cyc-reload')){st.busy=false;load();return;}
 if(b.dataset.cycVote){
  if(st.busy)return;st.busy=true;
  rpc('write',{p_date:st.date,p_action:'vote',p_data:{candidate_id:Number(b.dataset.cycVote)}}).then(()=>{st.busy=false;st.msg='투표했습니다.';load();}).catch(e=>{st.busy=false;st.error=String(e?.message||e);render();});return;
 }
 if(b.dataset.cycDelpub){
  if(!confirm('이 발행 링크와 달린 의견을 삭제할까요?'))return;st.busy=true;
  rpc('write',{p_date:st.date,p_action:'delete_publication',p_data:{publication_id:Number(b.dataset.cycDelpub)}}).then(()=>{st.busy=false;st.msg='삭제했습니다.';load();}).catch(e=>{st.busy=false;st.error=String(e?.message||e);render();});return;
 }
 if(b.dataset.cycStage){
  const [id,stage]=b.dataset.cycStage.split('|');if(st.busy)return;st.busy=true;
  rpc('write',{p_date:st.date,p_action:'improvement_update',p_data:{id:Number(id),stage}}).then(()=>{st.busy=false;st.msg='단계를 바꿨습니다.';load();}).catch(e=>{st.busy=false;st.error=String(e?.message||e);render();});return;
 }
}

function change(ev){
 const el=ev.target;
 if(el.hasAttribute('data-cyc-date')&&el.value){st.date=el.value;load();}
}

let bound=new WeakSet();
function mount(el,section){
 if(!el)return;
 style();
 if(st.el!==el||st.section!==section){
  st.el=el;st.section=section||'today';
  if(!st.date)st.date=todayKST();
  if(!bound.has(el)){
   bound.add(el);
   el.addEventListener('submit',submit);
   el.addEventListener('click',click);
   el.addEventListener('change',change);
  }
 }
 load();
}
window.RadarCycle={mount,reload:load};
window.addEventListener('radar-auth-change',()=>{if(st.el?.isConnected)load();});
})();
