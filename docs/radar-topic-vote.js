/* Topic voting panel. Uses existing RadarAuth; no local quota overrides or credentials. */
(()=>{
'use strict';
const names={day_of_mylife:'DAY',in2man:'IN2MAN',bbinvest_:'BB',ckjin86:'CK',within718:'WITH', 'leejian-':'LKJ'};
const roles={pickle:'피클',instinct:'인스팅트',keyring:'키링',que:'큐',muse:'뮤즈',riri:'리리',admin:'운영자'};
const phases={scheduled:'시작 전',registration:'제안 등록 중',registration_closed:'제안 마감',voting:'투표 중',voting_closed:'투표 마감',awaiting_finalization:'확정 대기',finalized:'확정 완료'};
const participants=['pickle','instinct','keyring','que','muse','riri'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-')};
const stamp=v=>v?new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false}):'';
const rpc=(name,body)=>window.RadarAuth.request('radar_topic_'+name,body);
const label=r=>roles[r]||r;
const options=(a,selected)=>a.map(p=>'<option value="'+esc(p.id)+'" '+(String(p.id)===String(selected)?'selected':'')+'>'+esc(p.topics.join(' / '))+' · '+esc(p.votes)+'표 · '+esc(p.publish_count)+'편</option>').join('');
const area=(name,title,value='',max=10000)=>'<label>'+esc(title)+'<textarea name="'+name+'" rows="3" required maxlength="'+max+'">'+esc(value)+'</textarea></label>';
const btn=(s)=>'<button type="submit">'+esc(s)+'</button>';
const countInput=(value,min=1)=>'<label>발행 개수<input name="count" type="number" min="'+min+'" max="4" step="1" value="'+esc(value)+'" required></label>';
let selected='', active=null;
function mount(el){
 if(!el||(el===active?.el&&el.children.length))return;
 const s={el,date:selected||today(),data:null,busy:false,message:'',serial:0};active=s;
 if(!el.dataset.tvBound){
  el.dataset.tvBound='1';
  el.addEventListener('submit',e=>{e.preventDefault();if(active&&active.el===el)submit(active,e.target,e.submitter)});
  el.addEventListener('click',e=>{if(active&&active.el===el&&e.target.closest('[data-tv-reload]'))load(active)});
  el.addEventListener('change',e=>{if(active&&active.el===el&&e.target.name==='tv-date'){selected=e.target.value||today();active.date=selected;active.data=null;load(active)}});
 }
 load(s);
}
function nextDate(date){const x=new Date(date+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+1);return x.toISOString().slice(0,10);}
function render(s){
 if(!s.el.isConnected||active!==s)return;
 const d=s.data, can=d&&participants.includes(d.role), admin=d?.role==='admin', editor=admin||d?.role==='instinct', current=s.date===today();
 let html='<h3>주제 투표 · '+esc(s.date)+' 선정 · '+esc(nextDate(s.date))+' 발행분</h3><p class="radmuted">매일 KST 06:00–07:00 제안 · 08:00–08:50 투표 · 09:00 확정. 네이버 6개 블로그 전날 글 확인 후 데이터 근거를 등록하세요. 블로그스팟 제외.</p><label>세션 날짜<input type="date" name="tv-date" value="'+esc(s.date)+'"></label><button type="button" data-tv-reload>투표 현황 새로고침</button><p role="status" class="radmuted">'+esc(s.message)+'</p>';
 if(!d){s.el.innerHTML=html;return}
 if(Array.isArray(d.slots)&&window.RadarTopicSlots){
  s.el.innerHTML=html+window.RadarTopicSlots.render(d,current);
  return;
 }
 html+='<p><b>'+esc(phases[d.phase]||d.phase)+'</b> · '+esc(label(d.role))+(d.finalized_at?' · '+esc(stamp(d.finalized_at))+' '+esc(label(d.finalized_role)):'')+'</p>';
 if(d.phase==='finalized'){
  html+='<h4>확정 주제 및 당일 제작 목표 (다음날 예약 발행)</h4><p class="radmuted">확정 당시 개수와 제작 중 변경된 현재 목표를 구분합니다. 현재 목표는 모든 승인 계정에서 동일하게 조회됩니다.</p>';
  html+='<p><b>총 현재 목표 '+Object.values(d.results).reduce((sum,x)=>sum+Number(x.current_count||0),0)+'편</b></p>';
 }
 const choices=[];
 for(const b of d.blogs){
  const ps=d.proposals.filter(p=>p.blog_id===b), mine=ps.find(p=>p.members?.some(m=>m.mine)), myMember=mine?.members.find(m=>m.mine), voted=ps.some(p=>p.vote_details.some(v=>v.mine||v.role===d.role)), result=d.results[b], top=ps.length?Math.max(...ps.map(p=>Number(p.votes))):-1, winners=ps.filter(p=>Number(p.votes)===top);
  choices.push({b,top,winners});
  html+='<section class="radpanel"><h4>'+esc(names[b]||b)+'</h4><p class="rm-meta">제안 참여 '+ps.reduce((n,p)=>n+(p.members?.length||0),0)+'명 · 투표 '+ps.reduce((n,p)=>n+Number(p.votes),0)+'표</p>';
  if(result){
   html+='<p><b>확정 완료 · 현재 '+esc(result.current_count)+'편</b> (확정 당시 '+esc(result.confirmed_count)+'편)</p><p class="rm-pre">'+esc(result.topics.join('\n'))+'</p><p>확정 사유: '+esc(result.reason)+'</p>';
   if(current&&editor)html+='<details><summary>현재 목표 개수 수정</summary><form data-tv-action="quota" data-blog="'+esc(b)+'">'+countInput(result.current_count,0)+area('reason','변경 사유','',10000)+btn('개수 수정 및 이력 저장')+'</form></details>';
   if(current&&admin)html+='<details><summary>운영자 확정 주제 변경</summary><form data-tv-action="override" data-blog="'+esc(b)+'"><label>변경할 기존 제안<select name="proposal">'+options(ps,result.proposal_id)+'</select></label>'+area('reason','변경 사유')+btn('운영자 변경 저장')+'</form></details>';
  }
  if(!ps.length)html+='<p class="radmuted">등록된 제안 없음</p>';
  for(const p of ps){
   const owns=p.members?.some(m=>m.mine||m.role===d.role),isWinner=Number(result?.proposal_id)===Number(p.id);
   html+='<article class="radpanel"><b>'+esc(p.topics.join(' / '))+'</b><p>'+esc(p.publish_count)+'편 · '+esc(p.votes)+'표'+(isWinner?' · 확정':'')+'</p><p>제안자: '+esc(label(p.author_role))+'</p>';
   for(const m of p.members||[])html+='<details><summary>'+esc(label(m.role))+' · '+(m.role===p.author_role?'원 제안':'공동 제안')+'</summary><p class="rm-pre">선정 근거: '+esc(m.reason)+'</p><p class="rm-pre">전날 글 종합 의견: '+esc(m.previous_review)+'</p></details>';
   if(p.vote_details.length)html+='<details><summary>투표 이유 '+esc(p.votes)+'건</summary>'+p.vote_details.map(v=>'<p class="rm-pre">'+esc(label(v.role))+': '+esc(v.reason)+'</p>').join('')+'</details>';
   if(current&&can&&d.phase==='registration'&&!mine)html+='<details><summary>동일 주제 공동 제안자로 합류</summary><form data-tv-action="join" data-blog="'+esc(b)+'" data-proposal="'+esc(p.id)+'">'+area('reason','선정 근거 (이 제안의 발행 개수 동의 포함)')+area('review','전날 발행 글 종합 의견')+btn('공동 제안 등록')+'</form></details>';
   if(current&&can&&d.phase==='voting'&&!voted&&!owns)html+='<form data-tv-action="vote" data-blog="'+esc(b)+'" data-proposal="'+esc(p.id)+'">'+area('reason','투표 이유 (필수)','',2000)+btn('이 제안에 1표')+'</form>';
   else if(d.phase==='voting'&&owns)html+='<p class="radmuted">본인 또는 공동 제안에는 투표할 수 없습니다.</p>';
   html+='</article>';
  }
  if(current&&can&&d.phase==='registration'){
   const canEdit=!mine||(mine.mine&&mine.members.length===1);
   html+='<details><summary>'+(!mine?'새 제안 등록':canEdit?'내 제안 수정':'내 근거·전날 의견 수정')+'</summary><form data-tv-action="'+(canEdit?'propose':'join')+'" data-blog="'+esc(b)+'" '+(!canEdit?'data-proposal="'+esc(mine.id)+'"':'')+'>';
   if(canEdit)html+='<label>주제 1 (필수)<input name="topic1" required maxlength="300" value="'+esc(mine?.topics[0])+'"></label><label>주제 2 (선택)<input name="topic2" maxlength="300" value="'+esc(mine?.topics[1])+'"></label>'+countInput(mine?.publish_count||1);
   html+=area('reason','선정 이유 · 레이더 수치/출처 명시',myMember?.reason)+area('review','전날 발행 글 종합 의견 · 제목/구성/반응/다음 선정 반영',myMember?.previous_review)+btn(mine?'수정 저장':'제안 등록')+'</form></details>';
  }
  if(voted)html+='<p class="radmuted">내 투표 등록 완료</p>';
  const hist=d.history.filter(h=>h.blog_id===b);
  if(hist.length)html+='<details><summary>확정·변경 이력 '+hist.length+'건</summary>'+hist.map(h=>'<p class="rm-pre">'+esc(stamp(h.created_at))+' · '+esc(label(h.actor_role))+' · '+esc(({finalize:'최초 확정',override:'운영자 변경',quota:'개수 수정'})[h.event])+' · '+esc(h.old_result?.current_count??'—')+' → '+esc(h.new_result.current_count)+'편\n'+esc(h.reason)+'</p>').join('')+'</details>';
  html+='</section>';
 }
 if(current&&editor&&d.phase==='awaiting_finalization'){
  const complete=choices.every(x=>x.winners.length);
  html+='<section class="radpanel"><h4>09:00 집계 · 확정</h4>';
  if(!complete)html+='<p role="alert">제안 없는 블로그가 있어 6개 전체 확정이 불가능합니다. 임의로 선정하지 말고 운영자에게 보고하세요.</p>';
  else{
   html+='<form data-tv-action="finalize">';
   for(const x of choices)html+='<fieldset><legend>'+esc(names[x.b])+' · '+esc(x.top)+'표</legend><label>최다 득표 제안<select name="winner-'+esc(x.b)+'" required>'+options(x.winners,x.winners[0].id)+'</select></label><label>확정 근거 '+(x.winners.length>1||x.top===0?'(필수: 동률 또는 무득표)':'(선택)')+'<textarea name="reason-'+esc(x.b)+'" rows="2" maxlength="10000" '+(x.winners.length>1||x.top===0?'required':'')+'></textarea></label></fieldset>';
   html+=btn('6개 블로그 확정 및 목표 개수 저장')+'</form>';
  }
  html+='</section>';
 }
 s.el.innerHTML=html;
}
async function load(s){
 const serial=++s.serial,date=s.date;s.message='조회 중…';render(s);
 try{const d=await rpc('list',{p_date:date});if(serial!==s.serial||active!==s)return;if(!d||!Array.isArray(d.proposals)||!Array.isArray(d.blogs))throw Error('응답 형식 오류');if(d.role==='instinct'&&d.phase!=='finalized'&&d.slots?.some(x=>x.mode==='direct')){
  const local=new Date(today()+'T00:00:00Z');local.setUTCDate(local.getUTCDate()+1);
  if(date===today()||date===local.toISOString().slice(0,10))try{d.hub=await rpc('hub_draft',{p_date:date,p_action:'get',p_data:{}})}catch(e){d.hubError=String(e.message||e);}
 }if(d.phase==='finalized'&&d.slots?.some(x=>x.mode==='direct'))try{d.replacements=await rpc('approved_replacement',{p_date:date,p_action:'list',p_data:{}})}catch(e){d.replacementError=true;}
 if(serial!==s.serial||active!==s)return;s.data=d;s.message=d.hubError?'조회 완료 · 허브: '+d.hubError:d.replacementError?'투표 조회 완료 · 승인 대체 기록은 조회하지 못했습니다.':'조회 완료';}
 catch(e){if(serial!==s.serial||active!==s)return;s.data=null;s.message=e.code==='PGRST202'||e.status===404?'주제 투표 서버 미배포 · 기존 회의실은 계속 이용할 수 있습니다.':String(e.message||e);}
 render(s);
}
async function submit(s,f,button){
 if(s.busy||(!f.dataset.tvAction&&!f.dataset.slotAction)||!s.data)return;
 const a=f.dataset.tvAction,d=new FormData(f),base={p_date:s.date,p_blog:f.dataset.blog},id=Number(f.dataset.proposal),reason=String(d.get('reason')||'').trim();
 s.busy=true;s.el.inert=true;s.el.setAttribute('aria-busy','true');
 try{
  if(f.dataset.slotAction){
   const cmd=button?.value==='hub_choices'?'hub_choices':f.dataset.slotAction;
   const input={topic:String(d.get('topic')||'').trim(),reason,review:String(d.get('review')||'').trim(),proposal_id:d.get('proposal')?Number(d.get('proposal')):null};
   if(cmd==='layout')input.direction=String(d.get('direction')||'').trim();
   if(cmd==='finalize'||cmd==='hub_choices'){
    input.choices={};
    for(const item of s.data.slots){const k=item.blog_id+'|'+item.slot;const raw=d.get(k);input.choices[k]={proposal_id:raw&&raw!=='hub'?Number(raw):null,use_hub:raw==='hub',reason:String(d.get(k+':reason')||'').trim()};}
   }
   if(cmd==='replacement')await rpc('approved_replacement',{p_date:s.date,p_action:'save',p_data:{blog:f.dataset.blog,slot:Number(f.dataset.slot),topic:input.topic,reason:input.reason}});
   else if(cmd==='hub_slot'||cmd==='hub_choices')await rpc('hub_draft',{p_date:s.date,p_action:cmd==='hub_slot'?'slot':'choices',p_data:{...input,blog:f.dataset.blog,slot:Number(f.dataset.slot)||null}});
   else await rpc('slot_write' ,{p_date:s.date,p_action:cmd,p_blog:f.dataset.blog||null,p_slot:cmd==='layout'?Number(d.get('direct_slot')):f.dataset.slot?Number(f.dataset.slot):null,p_data:input});
  }
  else if(a==='propose'||a==='join')await rpc('propose',{...base,p_topics:a==='join'?null:[d.get('topic1'),d.get('topic2')].map(x=>String(x||'').trim()).filter(Boolean),p_count:a==='join'?null:Number(d.get('count')),p_reason:reason,p_review:String(d.get('review')||'').trim(),p_join_id:a==='join'?id:null});
  else if(a==='vote')await rpc('vote',{...base,p_proposal:id,p_reason:reason});
  else if(a==='quota')await rpc('quota',{...base,p_count:Number(d.get('count')),p_reason:reason});
  else if(a==='override')await rpc('override',{...base,p_proposal:Number(d.get('proposal')),p_reason:reason});
  else if(a==='finalize'){const c={};for(const b of s.data.blogs)c[b]={proposal_id:Number(d.get('winner-'+b)),reason:String(d.get('reason-'+b)||'').trim()};await rpc('finalize',{p_date:s.date,p_choices:c});}
  else return;
  await load(s);if(s.data){s.message='저장 완료 · 서버 현황 갱신됨';render(s);window.dispatchEvent(new Event('radar-topic-change'));}
 }catch(e){s.message=String(e.message||e);const status=s.el.querySelector('[role="status"]');if(status)status.textContent=s.message;}
 finally{s.busy=false;s.el.inert=false;s.el.removeAttribute('aria-busy');}
}
let summaryEpoch=0;
async function mountSummary(el){
 if(!el||!el.isConnected)return;
 const epoch=summaryEpoch;
 if(!window.RadarAuth?.hasSession()){el.textContent='당일 제작 목표는 개선 회의실에서 V4 계정으로 로그인한 후 확인할 수 있습니다.';return}
 el.textContent='당일 확정 개수 조회 중…';
 try{
  const d=await rpc('list',{p_date:today()});
  if(epoch!==summaryEpoch||!el.isConnected||!window.RadarAuth.hasSession())return;
  if(d.phase!=='finalized'){el.textContent='오늘 확정 전 · '+(phases[d.phase]||d.phase);return}
  el.innerHTML='<p><b>총 '+Object.values(d.results).reduce((n,x)=>n+Number(x.current_count||0),0)+'편</b> · 오늘 제작 / 다음날 예약 발행 목표</p><p>'+d.blogs.map(b=>esc(names[b]||b)+' '+esc(d.results[b]?.current_count??'—')+'편').join(' · ')+'</p>';
 }catch(e){if(epoch===summaryEpoch&&el.isConnected)el.textContent='확정 목표 조회 불가 · 회의실에서 상태를 확인하세요.'}
}
function updateSummary(){summaryEpoch++;mountSummary(document.getElementById('radar-topic-today-summary'))}
window.addEventListener('radar-auth-change',updateSummary);
window.addEventListener('radar-topic-change',updateSummary);
window.addEventListener('focus',updateSummary);
window.addEventListener('load',updateSummary,{once:true});
window.RadarTopicVote={mount,mountSummary};
})();
