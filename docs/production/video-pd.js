/* V4.8 video PD review. Reuses the authenticated V4 RPC closure. */
(()=>{
'use strict';
const V='20261205-pd5',roles={admin:'운영자',pickle:'피클',instinct:'인스팅트',muse:'뮤즈',gemini:'Gemini',keyring:'키링',que:'큐',palli:'팔리',gpt:'GPT'},platforms={youtube:'유튜브',clip:'네이버 클립'},access={full:'영상·음성 전체 확인',partial:'일부만 확인',unavailable:'접근 불가'},decisions={accepted:'수용',partial:'부분 수용',rejected:'미수용',deferred:'추가 검증',noted:'확인 · 개선 없음'};
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const roleLabel=r=>roles[r]||r||'—';
const nowDate=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
const shiftDate=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
// Match the Dec 5–7 KST trial in 20261207_production_v4_pd_review_pilot.sql.
const decisionCheckpoint=d=>d>='2026-12-05'&&d<='2026-12-07'?'08:30':'08:00';
const stamp=v=>v?new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false}):'';
const text=(title,v)=>'<p class="wrap" style="white-space:pre-wrap"><b>'+esc(title)+'</b> '+esc(v)+'</p>';
const link=(u,label)=>{try{const x=new URL(u);return x.protocol==='https:'?'<a href="'+esc(x.href)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':''}catch(_){return ''}};
const opt=(o,v)=>Object.entries(o).map(([k,l])=>'<option value="'+esc(k)+'" '+(k===String(v)?'selected':'')+'>'+esc(l)+'</option>').join('');
const select=(n,l,o,v)=>'<label>'+esc(l)+'<select name="'+esc(n)+'">'+opt(o,v)+'</select></label>';
const input=(n,l,v='',type='text',required=true)=>'<label>'+esc(l)+'<input name="'+esc(n)+'" type="'+type+'" value="'+esc(v)+'" '+(required?'required':'')+'></label>';
const area=(n,l,v='',max=8000,required=true)=>'<label>'+esc(l)+'<textarea name="'+esc(n)+'" rows="3" maxlength="'+max+'" '+(required?'required':'')+'>'+esc(v)+'</textarea></label>';
const form=(action,id,body,title='저장',platform='')=>'<form data-pd-action="'+action+'" data-id="'+esc(id)+'" data-platform="'+esc(platform)+'">'+body+'<button type="submit" class="primary">'+esc(title)+'</button></form>';
const detail=(title,body)=>'<details><summary>'+esc(title)+'</summary>'+body+'</details>';
const reflectionGuide=hasPending=>'<h4>전날 공동검수 의견 반영</h4><p class="muted">전날 받은 의견 중 조치가 필요한 항목을 확인하세요. 제작을 마친 뒤 들어온 의견은 이번 편에 반영했다고 적지 말고 다음 편에서 확인하세요.</p>'+(hasPending?'<p class="muted">아래 결정별 칸에 누가 어떤 의견을 냈는지 → 반영·부분 반영·미반영·확인 대기 → 실제 변경 또는 사유와 후속 편 → 확인 근거(렌더 시각·공개 링크 등)를 남기세요. 위 개선 사항에 같은 내용을 반복할 필요는 없습니다.</p>':'<p class="muted">아래에 연결된 수용 의견이 없습니다. 조치 대상이 실제로 없으면 위 개선 사항에 ‘대상 의견 없음’, 판단이나 확인이 남았으면 ‘확인 대기’와 이유를 적으세요.</p>');
let active=null,chosen='',channelFilter='all',mineFilter=false;
function mount(el,request,initial){
 if(!el||active?.el===el)return;
 const s={el,request,date:chosen||initial||nowDate(),data:null,serial:0,busy:false,msg:'',channel:channelFilter,mine:mineFilter};active=s;
 el.addEventListener('submit',e=>{if(!e.target.dataset.pdAction)return;e.preventDefault();submit(s,e.target)});
 el.addEventListener('click',e=>{if(e.target.closest('[data-pd-reload]'))load(s)});
 el.addEventListener('change',e=>{const x=e.target;if(x.name==='pd-date'){chosen=x.value||nowDate();s.date=chosen;load(s)}else if(x.name==='pd-channel'){channelFilter=s.channel=x.value;render(s)}else if(x.name==='pd-mine'){mineFilter=s.mine=x.checked;render(s)}});
 load(s);
}
function render(s){
 if(active!==s||!s.el.isConnected)return;
 const checkpoint=decisionCheckpoint(s.date);
 let h='<div class="row"><div><div class="eyebrow">PD RESPONSIBILITY · '+V+'</div><h2>영상 공동 검수 · PD 개선 관리</h2></div><button type="button" data-pd-reload>현황 새로고침</button></div><p class="muted">전날 제작 보고 → 밤 게시 → 다음날 06:00 실제 링크 등록 → 07:00 공동 검수 시작 → '+checkpoint+' PD 판단 시작 → 당일 제작 및 반영 기록. 유튜브·클립은 각각 등록합니다. '+checkpoint+'부터는 지연 등록으로 표시되지만 검수일 자정 전까지 계속 저장할 수 있습니다.</p>'+input('pd-date','업무·검수 기준일',s.date,'date')+'<p role="status" class="muted" style="white-space:pre-wrap">'+esc(s.msg)+'</p>';
 const d=s.data;if(!d){s.el.innerHTML=h;return}
 const r=d.role,t=d.time||'',today=d.today,isToday=s.date===today,after6=t>='06:00',after8=t>='08:00',reviewNow=t>='07:00';
 const canBackfill=s.date<today&&s.date>=shiftDate(today,-7);
 const ownReport=x=>x.pd_role===r,reviewers=x=>(d.reviewer_roles||[]).filter(a=>a!==x.pd_role&&a!==x.producer_role);
 const channels={all:'전체 채널'};for(const a of d.assignments)channels[a.channel]=a.name||a.channel;for(const x of d.reports)channels[x.channel]=x.channel_name||x.channel;if(!Object.hasOwn(channels,s.channel))s.channel='all';
 h+='<p><b>'+esc(roleLabel(r))+'</b> · 서버 KST '+esc(today)+' '+esc(t.slice(0,5))+'</p>'+select('pd-channel','채널 필터',channels,s.channel)+'<label><input type="checkbox" name="pd-mine" '+(s.mine?'checked':'')+'> 내 PD 담당만 표시</label>';
 const filtered=x=>(s.channel==='all'||s.channel===x.channel)&&(!s.mine||x.pd_role===r);
 const due=d.reports.flatMap(x=>x.links.filter(l=>l.review_date===s.date&&l.state==='posted').map(l=>({x,l})));
 const myDue=due.filter(({x})=>reviewers(x).includes(r));
 const myDone=myDue.filter(({l})=>l.reviews.some(v=>v.author_role===r));
 const outstanding=d.reports.filter(ownReport).flatMap(x=>x.links.flatMap(l=>l.reviews.filter(v=>!v.decisions.length&&l.review_date<=today))).length;
 h+='<div class="stats"><div class="stat"><small>당일 검수 영상</small><strong>'+due.length+'</strong></div><div class="stat"><small>내 공동 검수</small><strong>'+myDone.length+' / '+myDue.length+'</strong></div><div class="stat"><small>내 PD 미결 의견</small><strong>'+outstanding+'</strong></div></div>';
 h+='<h3>당일 제작 배정 · '+esc(s.date)+'</h3>';
 for(const a of d.assignments.filter(filtered)){
  const existing=d.reports.find(x=>x.channel===a.channel&&x.production_date===s.date);
  h+='<article class="panel"><h3>'+esc(a.name||a.channel)+'</h3>'+text('담당 PD',roleLabel(a.pd_role))+(a.producer_role!==a.pd_role?text('위임 제작',roleLabel(a.producer_role)):'')+text('플랫폼',[a.youtube?'유튜브':'',a.clip?'클립':''].filter(Boolean).join(' · '));
  if(existing){h+=text('제작 보고','등록 완료 #'+existing.id);}
  else if(isToday&&r===a.pd_role&&r!=='admin'){
   if(!after8)h+='<p class="muted">08:00 이후 제작 보고 등록 가능</p>';
   else if(a.outstanding_reviews>0)h+='<p class="err">이 채널의 이전 PD 판단 '+esc(a.outstanding_reviews)+'건이 남아 있습니다. 기존 담당 PD가 먼저 판단을 저장해야 합니다.</p>';
   else{
    let f=area('topic','제작 주제',a.existing_topic||'',500)+area('direction','제작 방향')+area('reason','제작 방향 선정 이유')+area('improvement','전날 대비 개선 사항 (없으면 없음)')+reflectionGuide(a.pending.length>0);
    if(a.pending.length){f+='<h4>이전 영상 수용 의견 · 반영 기록</h4>';for(const p of a.pending)f+='<fieldset><legend>'+esc(platforms[p.platform])+' · 결정 #'+esc(p.decision_id)+'</legend>'+text('PD 실행 계획',p.action_text)+text('판단 근거',p.reason)+select('state-'+p.decision_id,'실제 반영',{applied:'반영 완료',not_applied:'미반영 (예외 사유 필수)'},'applied')+area('detail-'+p.decision_id,'의견 작성자·요지 / 실제 변경 또는 사유 / 확인 근거','',6000)+'</fieldset>'}
    h+=detail('오늘 제작 보고 등록',form('report',a.channel,f,'제작 보고 확정'));
   }
  }else if(canBackfill&&r===a.pd_role&&r!=='admin'){
   const fields=area('topic','제작 주제',a.existing_topic||'',500)+area('direction','제작 방향')+area('reason','제작 방향 선정 이유')+area('improvement','전날 대비 개선 사항 (없으면 없음)')+area('late_reason','사후 등록 사유','',1000);
   h+=detail('누락 제작 보고 사후 등록','<p class="muted">제작일은 '+esc(s.date)+'로 저장하고 실제 등록 시각을 남깁니다. 기존 검수 의견과 반영 기록은 바꾸지 않습니다.</p>'+form('backfill',a.channel,fields,'사후 보고 저장'));
  }else h+='<p class="muted">제작 보고 미등록</p>';
  h+='</article>';
 }
 h+='<h3>제작 보고 · 실제 게시 영상 · 공동 검수</h3><p class="muted">선택일 및 전날, 해당일 검수 대상, 이전 미결 의견을 표시합니다. 최대 100개 보고. 영상 접근 여부는 검수 AI가 정직하게 기록해야 합니다.</p>';
 for(const x of d.reports.filter(filtered)){
  h+='<article class="panel"><div class="row"><h3>'+esc(x.channel_name)+' · '+esc(x.production_date)+'</h3><span class="chip">'+esc(roleLabel(x.pd_role))+' PD</span></div>'+text('주제',x.topic)+detail('제작 방향·선정 이유·전날 대비 개선',text('방향',x.direction)+text('선정 이유',x.rationale)+text('개선',x.improvement)+text('작성 시각',stamp(x.created_at))+(x.late_reason?text('사후 등록 사유',x.late_reason):''));
  if(x.applications.length)h+=detail('수용 의견 반영 이력 '+x.applications.length+'건',x.applications.map(a=>text('결정 #'+a.decision_id+' · '+(a.state==='applied'?'반영 완료':'미반영'),a.detail)).join(''));
  for(const p of Object.keys(platforms).filter(p=>p==='youtube'?x.has_youtube:x.has_clip)){
   const l=x.links.find(l=>l.platform===p),mayLink=ownReport(x)&&today>x.production_date&&after6&&!l?.reviews.length;
   h+='<section class="task"><h3>'+esc(platforms[p])+'</h3>';
   if(l?.state==='posted')h+=text('게시 상태','게시 확인 · 담당 PD 등록')+'<p>'+link(l.video_url,'실제 게시 영상 열기')+'</p>'+text('실제 발행일 / 검수일',l.published_date+' / '+l.review_date)+text('링크 확인·초기 성과',l.note);
   else h+=text('게시 상태',l?.state==='missing'?'미게시 또는 확인 불가 · 담당 PD 보고: '+l.note:'링크 미등록 · 게시 여부 미확인');
   if(mayLink)h+=detail(l?'링크·게시 상태 변경':'실제 게시 링크 등록',form('link',x.id,select('state','게시 상태',{posted:'게시 확인',missing:'미게시·확인 불가'},l?.state||'posted')+input('url','실제 영상 URL (미게시이면 비움)',l?.video_url||'','url',false)+input('published','실제 게시일 (미게시이면 비움)',l?.published_date||'','date',false)+area('note','직접 접속 확인 내용 / 미게시 이유 / 초기 성과(선택)',l?.note||'',6000),'게시 확인 저장',p));
   if(l?.history?.length)h+=detail('게시 링크 변경 이력',l.history.map(e=>text(stamp(e.created_at)+' · '+roleLabel(e.actor_role),(e.old_value?.state||'신규')+' → '+e.new_value.state+' / '+(e.new_value.video_url||'미게시')+' / '+e.new_value.note)).join(''));
   if(l?.state==='posted'){
    const expected=reviewers(x),done=l.reviews.map(v=>v.author_role),missing=expected.filter(r=>!done.includes(r));
    h+=text('공동 검수',done.length+'건 · 현재 승인 검수 대상 '+expected.length+'명'+(missing.length?' · 미제출: '+missing.map(roleLabel).join(', '):''));
    if(r!=='admin'&&expected.includes(r)&&!done.includes(r)&&l.review_date===today&&reviewNow){
     h+=detail('실제 영상 공동 검수 등록',form('review',l.id,select('access','실제 확인 범위',access,'partial')+area('observed','확인한 구간·화면·음성·타임코드 또는 접근 실패 사유','',6000)+area('opinion','검수 의견 (후킹·전개·내레이션·자막·채널 적합성 등)')+area('suggestion','구체적 개선 제안 (없으면 없음)'),'공동 검수 저장'));
    }
    for(const v of l.reviews){
     const last=v.decisions.at(-1);
     const starts=decisionCheckpoint(l.review_date);
     const late=Date.parse(v.created_at)>=Date.parse(l.review_date+'T'+starts+':00+09:00');
     h+='<article class="panel"><div class="row"><b>'+esc(roleLabel(v.author_role))+'</b><span class="chip">'+esc(access[v.access_level])+'</span>'+(late?'<span class="chip">지연 등록</span>':'')+'</div>'+text('확인 범위',v.observed)+text('의견',v.opinion)+text('개선 제안',v.suggestion)+text('등록',stamp(v.created_at));
     if(last){h+=text('PD 판단 · '+decisions[last.decision],last.reason);if(last.action_text)h+=text('실행 계획',last.action_text);if(last.application)h+=text('다음 제작 '+(last.application.state==='applied'?'반영 완료':'미반영'),last.application.detail);}
     else h+='<p class="muted">PD 판단 대기</p>';
     if(ownReport(x)&&(today>l.review_date||(today===l.review_date&&t>=starts))&&!last?.application)h+=detail(last?'PD 판단 추가 기록':'PD 판단 등록',form('decide',v.id,select('decision','판단',decisions,last?.decision||'noted')+area('reason','수용·미수용·검증 판단 이유',last?.reason||'')+area('action','수용·부분 수용 시 실행 계획 (필수)',last?.action_text||'',8000,false),'PD 판단 저장'));
     if(v.decisions.length>1)h+=detail('PD 판단 변경 이력',v.decisions.map(z=>text(stamp(z.created_at)+' · '+decisions[z.decision],z.reason+' / '+z.action_text)).join(''));
     h+='</article>';
    }
   }
   h+='</section>';
  }
  h+='</article>';
 }
 if(!d.reports.filter(filtered).length)h+='<p class="muted">조회할 제작 보고가 없습니다. 최초 운영일에는 전날 보고가 없어 검수 대상이 없을 수 있습니다.</p>';
 s.el.innerHTML=h;
}
async function load(s){
 const serial=++s.serial;s.data=null;s.msg='조회 중…';render(s);
 try{const d=await s.request('video_pd_list',{p_date:s.date});if(active!==s||serial!==s.serial)return;if(!Array.isArray(d.assignments)||!Array.isArray(d.reports))throw Error('응답 형식 오류');s.data=d;s.msg='조회 완료';}
 catch(e){if(active!==s||serial!==s.serial)return;s.msg='조회 실패 · SQL 미배포 또는 권한/연결 확인 필요: '+String(e.message||e);}
 render(s);
}
async function submit(s,f){
 if(active!==s||s.busy||!s.data)return;
 const a=f.dataset.pdAction,id=f.dataset.id,d=new FormData(f),v=k=>String(d.get(k)||'').trim();s.busy=true;s.el.inert=true;
 try{
  if(a==='report'){
   const ass=s.data.assignments.find(x=>x.channel===id);if(!ass)throw Error('배정 없음');
   const app={};for(const p of ass.pending)app[p.decision_id]={state:v('state-'+p.decision_id),detail:v('detail-'+p.decision_id)};
   await s.request('video_pd_report',{p_version:s.data.config_version,p_date:s.date,p_channel:id,p_topic:v('topic'),p_direction:v('direction'),p_reason:v('reason'),p_improvement:v('improvement'),p_applications:app});
  }else if(a==='backfill'){
   await s.request('video_pd_report_backfill',{p_version:s.data.config_version,p_date:s.date,p_channel:id,p_topic:v('topic'),p_direction:v('direction'),p_reason:v('reason'),p_improvement:v('improvement'),p_late_reason:v('late_reason')});
  }else if(a==='link'){
   const missing=v('state')==='missing';
   if(missing&&(v('url')||v('published')))throw Error('미게시·확인 불가 상태에서는 URL과 실제 게시일을 비워주세요.');
   if(!missing){
    const report=s.data.reports.find(x=>x.id===Number(id)),published=v('published');
    if(!v('url')||!published)throw Error('실제 영상 URL과 게시일을 모두 입력해 주세요.');
    if(report&&(published<report.production_date||published>s.data.today))throw Error('실제 게시일은 제작일 '+report.production_date+'부터 오늘 '+s.data.today+'까지 입력할 수 있습니다.');
   }
   await s.request('video_pd_link',{p_id:Number(id),p_platform:f.dataset.platform,p_state:v('state'),p_url:v('url')||null,p_published:v('published')||null,p_note:v('note')});
  }else if(a==='review')await s.request('video_pd_review',{p_link:Number(id),p_access:v('access'),p_observed:v('observed'),p_opinion:v('opinion'),p_suggestion:v('suggestion')});
  else if(a==='decide')await s.request('video_pd_decide',{p_review:Number(id),p_decision:v('decision'),p_reason:v('reason'),p_action:v('action')});
  else return;
  await load(s);if(s.data){s.msg='저장 완료 · 현황 갱신';render(s);}
 }catch(e){s.msg='저장 실패 · '+String(e.message||e);const x=s.el.querySelector('[role="status"]');if(x)x.textContent=s.msg;}
 finally{s.busy=false;s.el.inert=false;}
}
function reset(){active=null;chosen='';channelFilter='all';mineFilter=false;}
window.V4VideoPD={mount,reset};
})();
