/* 🏠 오늘 대시보드 — 규진 님이 열자마자 바로 파악하는 첫 화면.
   Public data.json (신호등·노출·미노출) + V4 로그인 시 radar_cycle_board (사이클·제작·건의·개선로그). */
(function(){
"use strict";
const ROLE={instinct:'인스팅트',gemini:'인스팅트(제미나이)',pickle:'피클',muse:'뮤즈',keyring:'키링',que:'큐',click:'클릭',momo:'모모',admin:'운영자'};
const STATUS={green:{i:'🟢',l:'정상'},yellow:{i:'🟡',l:'주의'},orange:{i:'🟠',l:'부분 누락'},red:{i:'🔴',l:'통누락·중단'},unknown:{i:'⚪',l:'확인 불가'}};
const STAGE={topic_fixed:'주제 확정',producing:'제작 중',ready_uploaded:'Ready 업로드',published:'게시 확인',held:'보류'};
const PHASE={scheduled:'시작 전',registration:'후보 등록 중 (~04:50)',registration_closed:'등록 마감 · 투표 대기 (05:00~)',voting:'공동 투표 중 (05:00~05:25)',voting_closed:'투표 마감 · 확정 대기 (05:30~)',awaiting_finalization:'확정 대기 (05:30~)',finalized:'확정 완료'};
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const fmt=v=>{const n=num(v);return n===null?'—':n.toLocaleString('ko-KR');};
const todayKST=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dayKST=iso=>{if(!iso)return '';const t=Date.parse(iso);if(!Number.isFinite(t))return '';return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));};
const stamp=v=>{if(!v)return '';const t=Date.parse(v);if(!Number.isFinite(t))return String(v);try{return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t)}catch(_){return String(v)}};
const md=d=>d?d.slice(5).replace('-','/'):'';
const rpc=(name,body={})=>window.RadarAuth.request(name,body);

const states=new WeakMap();const activeEls=new Set();
function stateFor(el){
 let s=states.get(el);
 if(!s){
  s={el,health:null,board:null,error:'',boardError:'',busy:false,serial:0,healthState:'idle'};
  states.set(el,s);activeEls.add(el);
  el.addEventListener('submit',e=>onLogin(e,s));
  el.addEventListener('click',e=>{const b=e.target.closest('[data-dash-go],[data-dash-reload]');if(!b||!b.closest('.dash'))return;if(b.hasAttribute('data-dash-reload')){s.healthState='idle';load(s);return;}go(b.dataset.dashGo);});
 }
 return s;
}
function style(){if(document.getElementById('radar-dash-style'))return;const s=document.createElement('style');s.id='radar-dash-style';s.textContent=`
.dash{display:flex;flex-direction:column;gap:12px}
.dash-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.dash-top h2{margin:0;font-size:20px}
.dash-sub{font-size:12px;color:var(--tx2);margin:2px 0 0}
.dash-btn{font:inherit;font-size:12px;padding:6px 10px;border-radius:8px;border:1px solid var(--line2);background:var(--card2);color:var(--tx);cursor:pointer;white-space:nowrap}
.dash-btn.primary{background:#1d4ed8;border-color:#2563eb;color:#fff;font-weight:700}
.dash-btn.ghost{background:transparent}
.dash-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.dash-kpi{background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:11px 12px;min-width:0;cursor:pointer;text-align:left;font:inherit;color:inherit}
.dash-kpi:hover{border-color:var(--accent)}
.dash-kpi span{display:block;font-size:11px;color:var(--tx3)}
.dash-kpi strong{display:block;font-size:22px;font-weight:800;margin-top:3px;letter-spacing:-.02em}
.dash-kpi small{display:block;font-size:11px;color:var(--tx2);margin-top:2px;overflow-wrap:anywhere}
.dash-kpi.good strong{color:var(--green)}.dash-kpi.warn strong{color:var(--yellow)}.dash-kpi.bad strong{color:var(--red)}.dash-kpi.info strong{color:var(--accent)}
.dash-sec{background:var(--bg2);border:1px solid var(--line);border-radius:14px;padding:13px 14px}
.dash-sec h3{margin:0 0 3px;font-size:15px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between}
.dash-sec .cap{font-size:11.5px;color:var(--tx2);margin:0 0 8px}
.dash-fix{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:10px;overflow-x:auto}
.dash-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
.dash-ch{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:9px 10px;min-width:0}
.dash-ch .nm{display:flex;align-items:center;gap:6px;font-weight:800;font-size:13px;flex-wrap:nowrap}
.dash-ch .nm .tx{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dash-ch .nm button{flex:0 0 auto;margin-left:auto;font:inherit;font-size:10.5px;padding:2px 7px;border-radius:7px;border:1px solid var(--line2);background:transparent;color:var(--tx2);cursor:pointer;white-space:nowrap}
.dash-ch .ln{font-size:11px;color:var(--tx2);margin-top:4px}
.dash-ch .ln b{color:var(--tx)}
.dash-ch .bar{height:5px;border-radius:5px;background:var(--line);margin-top:6px;overflow:hidden}
.dash-ch .bar i{display:block;height:100%;border-radius:5px;background:var(--green)}
.dash-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--gray);flex:0 0 auto}
.dash-dot.green{background:var(--green)}.dash-dot.yellow{background:var(--yellow)}.dash-dot.orange{background:var(--orange)}.dash-dot.red{background:var(--red)}
.dash-ok{color:var(--green);font-weight:700}
.dash-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.dash-list li{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:7px 9px;font-size:12px;overflow-wrap:anywhere}
.dash-list li a{color:var(--accent)}
.dash-todo{display:flex;gap:8px;align-items:flex-start;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 10px;font-size:12.5px}
.dash-todo b{font-size:12.5px}
.dash-todo .tag{flex:0 0 auto;font-size:10.5px;font-weight:800;border-radius:999px;padding:2px 8px;background:var(--yellow-bg);color:var(--yellow);white-space:nowrap}
.dash-todo .tag.ok{background:var(--green-bg);color:var(--green)}
.dash-todo button{margin-left:auto;flex:0 0 auto}
.dash-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.dash-blog{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:9px 10px}
.dash-blog .bh{display:flex;gap:6px;align-items:baseline;margin-bottom:5px}
.dash-blog .bh b{font-size:13px}.dash-blog .bh small{color:var(--tx2);font-size:11px}
.dash-row{display:flex;gap:6px;align-items:center;font-size:11.5px;padding:2px 0}
.dash-row .k{flex:0 0 34px;color:var(--tx3)}
.dash-row .v{flex:1;min-width:0;overflow-wrap:anywhere}
.dash-chip{display:inline-block;font-size:10px;font-weight:700;border-radius:999px;padding:1px 7px;border:1px solid var(--line2);color:var(--tx2);white-space:nowrap}
.dash-chip.ok{color:var(--green);border-color:rgba(52,211,153,.5)}.dash-chip.warn{color:var(--yellow);border-color:rgba(251,191,36,.5)}.dash-chip.ready{color:var(--accent);border-color:rgba(96,165,250,.6)}
.dash-log{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:10px;font-size:12px}
.dash-log h4{margin:0 0 4px;font-size:13px}
.dash-m{margin-top:6px;display:flex;flex-direction:column;gap:3px}
.dash-mrow{display:flex;gap:6px;align-items:center}
.dash-mrow .lb{flex:0 0 26px;font-size:10.5px;color:var(--tx3)}
.dash-mtrack{flex:1;height:7px;border-radius:5px;background:var(--line);overflow:hidden}
.dash-mfill{display:block;height:100%;border-radius:5px;background:var(--gray)}
.dash-mfill.after{background:var(--green)}
.dash-up{font-weight:800;color:var(--green)}.dash-down{font-weight:800;color:var(--red)}
.dash-msg{font-size:12px;color:var(--tx2);margin:2px 0}.dash-msg.err{color:var(--red)}
.dash-login{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.dash-login input{font:inherit;font-size:12px;padding:7px 8px;border-radius:8px;border:1px solid var(--line2);background:var(--bg);color:var(--tx);min-width:0}
@media(max-width:760px){.dash-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.dash-grid2{grid-template-columns:1fr}}
`;document.head.appendChild(s);}

function load(s){
 if(!s||!s.el||!s.el.isConnected)return;const serial=++s.serial;
 if(s.healthState!=='ready')s.healthState='loading';
 render(s);
 fetch('./data.json?t='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(h=>{if(serial!==s.serial||!s.el.isConnected)return;s.health=h;s.healthState='ready';s.error='';render(s);}).catch(e=>{if(serial!==s.serial)return;s.healthState='error';s.error='운영 데이터를 불러오지 못했습니다 ('+e.message+')';render(s);});
 if(window.RadarAuth?.hasSession()){
  rpc('radar_cycle_board',{p_date:todayKST()}).then(b=>{if(serial!==s.serial||!s.el.isConnected)return;s.board=b;s.boardError='';render(s);}).catch(e=>{if(serial!==s.serial)return;s.boardError=String(e?.message||e);render(s);});
 }else{s.board=null;}
}

function go(sub){if(window.RadarHub?.openSub)window.RadarHub.openSub(sub);}

function kpis(h,b){
 const s=h?.summary||{};
 const miss=(h?.naver_channels||[]).reduce((n,c)=>n+((c.posts||[]).filter(p=>p.state==='missing').length),0);
 const rp=b?.role;
 const pend=(b?.suggestions||[]).filter(x=>x.status==='pending').length;
 const ready=(b?.productions||[]).filter(p=>p.stage==='ready_uploaded').length;
 const res=b?.slots?b.slots.filter(x=>x.result).length:null;
 const total=s.channels_total||9;
 const ok=(s.green||0);
 let cards='';
 cards+='<button class="dash-kpi '+(miss===0?'good':(miss?'bad':'info'))+'" data-dash-go="home-health"><span>신호등 정상</span><strong>'+ok+' / '+total+'</strong><small>'+(miss===0?'검색 미노출 0건':'⚠ 미노출 '+miss+'건')+'</small></button>';
 cards+='<button class="dash-kpi '+(miss===0?'good':'bad')+'" data-dash-go="home-health"><span>어제 발행 누락</span><strong>'+miss+'<small style="display:inline;font-size:12px"> 건</small></strong><small>'+(miss===0?'누락 없음 ✅':'미노출 글 확인 필요')+'</small></button>';
 if(b)cards+='<button class="dash-kpi '+(res===18?'good':(res?'info':'warn'))+'" data-dash-go="cycle-today"><span>오늘 사이클 확정</span><strong>'+(res??'—')+' / 18</strong><small>'+esc(PHASE[b.phase]||b.phase)+'</small></button>';
 else cards+='<button class="dash-kpi info" data-dash-go="cycle-today"><span>오늘 사이클</span><strong>로그인</strong><small>V4 계정으로 확인</small></button>';
 cards+='<button class="dash-kpi '+(pend?'warn':'good')+'" data-dash-go="board-suggest"><span>승인 대기 건의</span><strong>'+(b?pend:'—')+'<small style="display:inline;font-size:12px"> 건</small></strong><small>'+(b?(pend?'규진 님이 검토':'대기 없음'):'로그인 후 표시')+'</small></button>';
 cards+='<button class="dash-kpi '+(ready?'info':'')+'" data-dash-go="cycle-today"><span>Ready 업로드·미게시</span><strong>'+(b?ready:'—')+'<small style="display:inline;font-size:12px"> 건</small></strong><small>'+(b?(ready?'게시 확인 필요':'없음'):'로그인 후 표시')+'</small></button>';
 return '<div class="dash-kpis">'+cards+'</div>';
}

function signalSection(h){
 if(!h)return '<div class="dash-sec"><h3>🚦 오늘의 신호등 & 노출 현황</h3><p class="dash-msg">운영 데이터를 불러오는 중…</p></div>';
 const chans=[...(h.naver_channels||[]),...(h.blogspot_channels||[])];
 let cards=chans.map(c=>{
  const s=c.status||'unknown',st=STATUS[s]||STATUS.unknown;
  const ex=c.exposure||{checked:0,exposed:0};const tot=c.daily_max==null?c.daily_target:c.daily_max;
  const ratio=num(ex.ratio);const w=ratio===null?0:Math.max(0,Math.min(100,Math.round(ratio*100)));
  const isNaver=(h.naver_channels||[]).some(x=>x.id===c.id);
  return '<div class="dash-ch"><div class="nm"><span class="dash-dot '+esc(s)+'"></span><span class="tx">'+esc(c.name)+'</span><button type="button" data-dash-go="home-health" title="운영 현황에서 자세히">' + esc(st.i+' '+st.l) + '</button></div>'+
   '<div class="ln">오늘 <b>'+esc(c.count_today)+'</b>/'+(tot||'—')+'편'+(isNaver?' · 노출 <b>'+esc(ex.exposed)+'</b>/'+esc(ex.checked):' · 발행 주기')+'</div>'+
   (isNaver?'<div class="bar"><i style="width:'+w+'%;background:var(--'+(s==='green'?'green':s==='yellow'?'yellow':s==='red'?'red':s==='orange'?'orange':'gray')+')"></i></div>':'')+
   '</div>';
 }).join('');
 const g=h.generated_at?'마지막 점검 '+esc(stamp(h.generated_at))+' KST · 21:00 점검 결과가 다음 날 05:00 대시보드에 반영':'';
 return '<div class="dash-sec"><h3>🚦 오늘의 신호등 & 노출 현황 <button type="button" class="dash-btn ghost" data-dash-go="home-health">운영 현황 자세히 →</button></h3><p class="cap">'+g+'</p><div class="dash-cards">'+cards+'</div></div>';
}

function missingSection(h){
 if(!h)return '';
 const gd=dayKST(h.generated_at);
 const missing=[];let checked=0;
 for(const c of (h.naver_channels||[]))for(const p of (c.posts||[])){if(p.state==='missing')missing.push({ch:c.name,title:p.title,url:p.url,pub:p.published_text,at:p.published_at});}
 for(const c of (h.naver_channels||[])){checked+=(c.exposure?.checked||0);}
 let htm='<div class="dash-sec"><h3>⏱ 어제('+esc(md(gd))+' 점검) 발행분 누락 점검 '+(missing.length?'<span class="dash-chip warn">누락 '+missing.length+'건</span>':'<span class="dash-chip ok">누락 없음</span>')+'<button type="button" class="dash-btn ghost" data-dash-go="home-health">제보 후보·카드 보기 →</button></h3>';
 htm+='<p class="cap">네이버 검색 노출 점검 '+checked+'건 기준 · 발행 24시간 미만은 색인 대기(⏳)로 제외</p>';
 if(missing.length){htm+='<ul class="dash-list">'+missing.slice(0,12).map(m=>'<li>❌ <b>['+esc(m.ch)+']</b> <a href="'+esc(m.url)+'" target="_blank" rel="noopener noreferrer">'+esc(m.title)+'</a> <span style="color:var(--tx3)">· '+(esc(m.pub)||'')+'</span></li>').join('')+'</ul>';}
 else{htm+='<p class="dash-ok">어제 발행한 글 중 검색에서 빠진 글이 없습니다 ✅</p>';}
 htm+='</div>';return htm;
}

function productionSection(b){
 if(!b)return '';
 const blogs=b.blogs||[];const prods=b.productions||[];
 const pm=new Map(prods.map(p=>[p.blog_id+'|'+p.kind+'|'+p.slot,p]));
 let cards=blogs.map(bl=>{
  const row=(k,s,l)=>{
   const r=(b.slots||[]).find(x=>x.blog_id===bl.id&&x.kind===k&&x.slot===s);
   const p=pm.get(bl.id+'|'+k+'|'+s);
   let chip='<span class="dash-chip">미착수</span>';
   if(p&&p.stage)chip='<span class="dash-chip '+(p.stage==='published'?'ok':p.stage==='ready_uploaded'?'ready':p.stage==='held'?'warn':'')+'">'+esc(STAGE[p.stage]||p.stage)+'</span>';
   else if(r&&r.result)chip='<span class="dash-chip">주제만 확정</span>';
   let v='—';
   if(r&&r.result)v=esc(r.result.topic);
   if(p&&p.note)v+=(v!=='—'?' · ':'')+esc(p.note);
   return '<div class="dash-row"><span class="k">'+l+'</span><span class="v">'+v+'</span>'+chip+'</div>';
  };
  return '<div class="dash-blog"><div class="bh"><b>'+esc(bl.short)+'</b><small>'+esc(bl.title)+' · '+esc(ROLE[bl.owner]||bl.owner)+'</small></div>'+row('blog',1,'1편')+row('blog',2,'2편')+row('video',1,'영상')+'</div>';
 }).join('');
 return '<div class="dash-sec"><h3>🛠 오늘 제작(Ready 업로드) 진행 상태 <span style="font-size:11.5px;font-weight:500;color:var(--tx2)">'+esc(b.date)+' · 담당 AI가 05:30 이후 기록</span></h3><div class="dash-grid2">'+cards+'</div></div>';
}

function todoSection(h,b){
 const items=[];
 if(b){
  const prods=b.productions||[];
  for(const p of prods.filter(x=>x.stage==='ready_uploaded')){
   const bl=(b.blogs||[]).find(x=>x.id===p.blog_id)||{short:p.blog_id};
   items.push({tag:'미게시',title:'Ready 업로드 완료 · 아직 게시 확인 전',detail:bl.short+' '+(p.kind==='video'?'영상':p.slot+'편')+(p.note?' · '+p.note:'')+(p.evidence_url?' · '+p.evidence_url:''),go:'cycle-today'});
  }
  for(const s of (b.suggestions||[]).filter(x=>x.status==='pending'))items.push({tag:'건의 승인',title:s.title,detail:(ROLE[s.author_role]||s.author_role)+' · '+s.category,go:'board-suggest'});
  for(const n of (b.notices||[]).filter(x=>x.pending))items.push({tag:'공지 확인',title:n.title,detail:'적용 시점 '+(n.apply_from||'미정'),go:'board-notice'});
  if((b.my?.pending_feedback||0)>0)items.push({tag:'답변 필요',title:'내 글·영상에 달린 의견 답변 대기',detail:b.my.pending_feedback+'건',go:'cycle-links'});
 }
 if(h){for(const c of (h.report_candidates||[]).slice(0,5))items.push({tag:'제보 후보',title:c.title,detail:c.channel_name+' · '+c.age_hours.toFixed(0)+'시간 경과',go:'home-health'});}
 let body;
 if(!items.length)body='<p class="dash-ok">지금 규진 님이 확인할 항목이 없습니다 ✅</p>';
 else body='<div class="dash-list">'+items.map(i=>'<div class="dash-todo"><span class="tag">'+esc(i.tag)+'</span><div><b>'+esc(i.title)+'</b><div style="color:var(--tx2);font-size:11.5px">'+esc(i.detail||'')+'</div></div><button type="button" class="dash-btn ghost" data-dash-go="'+esc(i.go)+'">열기 →</button></div>').join('')+'</div>';
 return '<div class="dash-sec"><h3>✅ 규진 님이 확인할 것 <span class="dash-chip'+(items.length?' warn':' ok')+'">'+items.length+'건</span></h3>'+(b?'':'<p class="dash-msg">로그인하면 미게시·승인 대기 건의·공지 확인 항목까지 한 번에 보입니다.</p>')+body+'</div>';
}

function cycleSection(b){
 if(!b)return '';
 const res=(b.slots||[]).filter(x=>x.result).length;
 const cands=(b.slots||[]).reduce((n,s)=>n+(s.candidates||[]).length,0);
 const votes=(b.slots||[]).reduce((n,s)=>n+(s.candidates||[]).reduce((m,c)=>m+Number(c.votes||0),0),0);
 const rows=(b.blogs||[]).map(bl=>{
  const pick=(k,s)=>{const x=(b.slots||[]).find(y=>y.blog_id===bl.id&&y.kind===k&&y.slot===s);return x&&x.result?esc(x.result.topic):'<span style="color:var(--tx3)">—</span>';};
  return '<li><b>'+esc(bl.short)+'</b> · 1편 '+pick('blog',1)+' / 2편 '+pick('blog',2)+' / 🎬 '+pick('video',1)+'</li>';
 }).join('');
 return '<div class="dash-sec"><h3>🔄 오늘 사이클 <span class="dash-chip'+(b.phase==='finalized'?' ok':'')+'">'+esc(PHASE[b.phase]||b.phase)+'</span><button type="button" class="dash-btn ghost" data-dash-go="cycle-today">후보·투표·확정 →</button></h3>'+
  '<p class="cap">'+esc(b.server_kst)+' KST · 후보 '+cands+'/36 · 모은 표 '+votes+' · 확정 '+res+'/18</p>'+
  '<ul class="dash-list">'+rows+'</ul></div>';
}

function logSection(b){
 if(!b)return '';
 const imps=b.improvements||[];
 const verified=imps.filter(x=>x.stage==='verified').length;
 let body;
 if(!imps.length)body='<p class="dash-msg">아직 기록된 개선 로그가 없습니다. 「개선 로그」에서 피드백 수용 → 바꾼 것 → 지표 변화를 남깁니다.</p>';
 else body='<div class="dash-grid2">'+imps.slice(0,4).map(x=>{
  const b1=num(x.metric_before),a=num(x.metric_after);
  let m='';
  if(b1!==null||a!==null){const max=Math.max(1,Math.abs(b1??0),Math.abs(a??0));const dl=(b1!==null&&a!==null)?a-b1:null;
   m='<div class="dash-m"><div class="dash-mrow"><span class="lb">전</span><div class="dash-mtrack"><span class="dash-mfill" style="width:'+(b1!==null?Math.min(100,Math.abs(b1)/max*100):0)+'%"></span></div><b>'+(b1??'—')+'</b></div><div class="dash-mrow"><span class="lb">후</span><div class="dash-mtrack"><span class="dash-mfill after" style="width:'+(a!==null?Math.min(100,Math.abs(a)/max*100):0)+'%"></span></div><b>'+(a??'—')+'</b></div>'+(dl!==null?'<span class="'+(dl>0?'dash-up':dl<0?'dash-down':'')+'" style="font-size:11.5px">'+(dl>0?'▲ +':'▼ ')+Math.round(dl*100)/100+(x.metric_label?' · '+esc(x.metric_label):'')+'</span>':'')+'</div>';}
  return '<div class="dash-log"><h4>'+esc(x.title)+' <span class="dash-chip'+(x.stage==='verified'?' ok':'')+'">'+esc({proposed:'제안',applied:'적용',measuring:'측정 중',verified:'검증 완료',reverted:'되돌림'}[x.stage]||x.stage)+'</span></h4><div style="color:var(--tx2);font-size:11px">'+esc(x.logged_date)+' · '+esc(x.blog_id||'공통')+'</div>'+(x.change?'<div style="margin-top:3px">'+esc(x.change)+'</div>':'')+m+'</div>';
 }).join('')+'</div>';
 return '<div class="dash-sec"><h3>📈 개선 로그 & 성과 변화 <span class="dash-chip">'+imps.length+'건 · 검증 '+verified+'</span><button type="button" class="dash-btn ghost" data-dash-go="cycle-log">개선 로그 전체 →</button></h3><p class="cap">어떤 피드백을 수용해 무엇을 바꿨고, 노출·조회가 어떻게 달라졌는지 기록합니다.</p>'+body+'</div>';
}

function render(s){
 const el=s.el;if(!el||!el.isConnected)return;style();
 const h=s.health,b=s.board;
 let out='<div class="dash"><div class="dash-top"><div><h2>🏠 오늘의 대시보드</h2><p class="dash-sub">'+esc(todayKST())+' KST'+(h&&h.generated_at?' · 마지막 점검 '+esc(stamp(h.generated_at)):'')+(b?' · '+esc(ROLE[b.role]||b.role)+' 연결':'')+'</p></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="dash-btn" data-dash-reload>↻ 새로고침</button></div></div>';
 if(!window.RadarAuth?.hasSession())out+='<div class="dash-sec"><h3>V4 계정 로그인</h3><p class="cap">로그인하면 오늘 사이클·제작(Ready)·승인 대기 건의·개선 로그까지 이 화면에 합쳐집니다. 아래 신호등·어제 발행 누락은 로그인 없이도 보입니다.</p><form class="dash-login" data-dash-action="login"><input type="email" name="email" required autocomplete="username" placeholder="등록 이메일"><input type="password" name="password" required autocomplete="current-password" placeholder="비밀번호"><button type="submit" class="dash-btn primary">로그인</button></form></div>';
 if(s.error)out+='<p class="dash-msg err">'+esc(s.error)+'</p>';
 if(s.boardError)out+='<p class="dash-msg err">사이클 데이터: '+esc(s.boardError)+'</p>';
 out+=kpis(h,b);
 out+=signalSection(h);
 out+=missingSection(h);
 if(b){out+=todoSection(h,b);out+=cycleSection(b);out+=productionSection(b);out+=logSection(b);}
 else if(window.RadarAuth?.hasSession()&&!s.boardError){out+='<p class="dash-msg">사이클 데이터를 불러오는 중…</p>';}
 out+='</div>';
 el.innerHTML=out;
}

function onLogin(e,s){
 const f=e.target.closest('form');if(!f||f.dataset.dashAction!=='login')return;e.preventDefault();
 const fd=new FormData(f);const em=String(fd.get('email')||'').trim(),pw=String(fd.get('password')||'');f.reset();
 s.busy=true;window.RadarAuth.login(em,pw).then(()=>{s.busy=false;s.error='';load(s);}).catch(err=>{s.busy=false;s.error='로그인 실패: '+String(err?.message||err);render(s);});
}

function mount(el){
 if(!el)return;style();
 load(stateFor(el));
}
window.RadarDashboard={mount,reload:el=>{if(el)load(stateFor(el))}};
window.addEventListener('radar-auth-change',()=>{for(const el of [...activeEls]){if(!el.isConnected){activeEls.delete(el);continue;}load(states.get(el));}});
})();
