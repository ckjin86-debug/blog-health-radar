/* Shared learning management. Existing V4 authentication and meeting UI. */
(()=>{
'use strict';
const V='20261202-3',roles={pickle:'피클',instinct:'인스팅트',keyring:'키링',que:'큐',muse:'뮤즈',admin:'운영자'},blogs={all:'공통',day_of_mylife:'DAY',in2man:'IN2MAN',bbinvest_:'BB',ckjin86:'CK',within718:'WITH','leejian-':'LKJ'},states={proposed:'제안',active:'실험·적용 중',verifying:'검증 중',adopted:'채택',revised:'수정·재실험',rejected:'미채택'},kinds={immediate:'즉시 개선',experiment:'실험 개선',structural:'구조적 개선'},outcomes={positive:'긍정',mixed:'혼재',negative:'부정',insufficient:'근거 부족'},actions={start:'실행 승인',request_verification:'검증 요청',verify:'검증 결과 저장',adopt:'정식 채택',revise:'수정·재실험',reject:'미채택',resume:'추가 적용'};
const participants=Object.keys(roles).filter(x=>x!=='admin'),blogIds=Object.keys(blogs).filter(x=>x!=='all');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
function sunday(d){const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-t.getUTCDay());return t.toISOString().slice(0,10)}
const stamp=v=>v?new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false}):'';
const rpc=(name,body)=>window.RadarAuth.request('radar_learning_'+name,body);
const opt=(o,val)=>Object.entries(o).map(([k,v])=>'<option value="'+esc(k)+'" '+(String(k)===String(val)?'selected':'')+'>'+esc(v)+'</option>').join('');
const select=(name,title,o,v)=>'<label>'+esc(title)+'<select name="'+name+'">'+opt(o,v)+'</select></label>';
const input=(name,title,val='',type='text',required=true)=>'<label>'+esc(title)+'<input name="'+name+'" type="'+type+'" value="'+esc(val)+'" '+(required?'required':'')+'></label>';
const area=(name,title,val='',max=10000)=>'<label>'+esc(title)+'<textarea name="'+name+'" rows="3" maxlength="'+max+'" required>'+esc(val)+'</textarea></label>';
const form=(action,inner,id='',button='저장')=>'<form data-lrn-action="'+action+'" data-id="'+esc(id)+'">'+inner+'<button type="submit">'+esc(button)+'</button></form>';
const detail=(title,inner)=>'<details><summary>'+esc(title)+'</summary>'+inner+'</details>';
const para=(title,v)=>'<p class="rm-pre"><b>'+esc(title)+'</b> '+esc(v)+'</p>';
const link=(url)=>{try{const u=new URL(url);if(!['http:','https:'].includes(u.protocol))return '';return '<a href="'+esc(u.href)+'" rel="noopener noreferrer" target="_blank">원문 보기</a>'}catch(_){return ''}};
let active,selectedDate='',selectedWeek='';
function mount(el){
 if(!el||active?.el===el)return;
 const s={el,date:selectedDate||date(),week:selectedWeek||sunday(date()),data:null,topics:null,busy:false,serial:0,msg:'',filter:'all'};
 active=s;
 el.addEventListener('submit',e=>{if(!e.target.dataset.lrnAction)return;e.preventDefault();submit(s,e.target)});
 el.addEventListener('click',e=>{if(e.target.closest('[data-lrn-reload]'))load(s)});
 el.addEventListener('change',e=>{const x=e.target;if(x.name==='lrn-date'){selectedDate=x.value||date();s.date=selectedDate;load(s)}else if(x.name==='lrn-week'){selectedWeek=x.value||sunday(date());s.week=selectedWeek;load(s)}else if(x.name==='lrn-filter'){s.filter=x.value;render(s)}});
 load(s);
}
function render(s){
 if(active!==s||!s.el.isConnected)return;
 let h='<h3>AI 공동 학습 · 개선 관리 '+V+'</h3><p class="radmuted">선정·제작일 D → 예약 발행 D+1. 매일 의견 종합, 개선 과제 적용, 뮤즈 검증, 주간 학습 및 확인 보고.</p>'+input('lrn-date','일일 종합·과제 조회 날짜',s.date,'date')+input('lrn-week','주간 종료일 (일요일)',s.week,'date')+'<button type="button" data-lrn-reload>개선 현황 새로고침</button><p role="status" class="radmuted">'+esc(s.msg)+'</p>';
 const d=s.data;if(!d){s.el.innerHTML=h;return}
 const r=d.role,can=participants.includes(r),editor=['instinct','admin'].includes(r),admin=r==='admin',daily=d.daily,today=d.today,week=d.weekly;
 h+='<h4>일일 의견 종합 · '+esc(s.date)+'</h4>';
 const sources=daily?.source_snapshot?.proposals||s.topics?.proposals||[];
 if(sources.length)h+=detail('투표 원본 의견 전체 (채택·탈락 포함)',sources.map(p=>'<article><b>'+esc(blogs[p.blog_id])+' · #'+esc(p.id)+' · '+esc(p.topics.join(' / '))+'</b>'+p.members.map(m=>para(roles[m.role]+' 선정 근거',m.reason)+para('전날 글 의견',m.previous_review)).join('')+p.vote_details.map(v=>para(roles[v.role]+' 투표 이유',v.reason)).join('')+'</article>').join(''));
 if(daily){
  h+='<p>'+esc(roles[daily.author_role])+' · '+esc(stamp(daily.created_at))+'</p>';
  for(const b of blogIds){const x=daily.synthesis[b];h+=detail(blogs[b]+' · '+x.action,para('공통 의견',x.common)+para('상충·소수 의견',x.conflicts)+para('적용 사항',x.action)+para('판단 근거',x.reason))}
 }else if(editor&&s.date===today&&s.topics?.phase==='finalized'){
  let fields='';for(const b of blogIds)fields+='<fieldset><legend>'+esc(blogs[b])+'</legend>'+area(b+'-common','공통 의견 (없으면 없음과 근거)')+area(b+'-conflicts','상충·소수 의견 (없으면 없음)')+area(b+'-action','오늘 적용할 개선 또는 유지 결정')+area(b+'-reason','판단 근거 / 미참여·미측정 구분')+'</fieldset>';
  h+=detail('6개 블로그 의견 종합 등록',form('daily',fields,'','일일 종합 확정'));
 }else h+='<p class="radmuted">일일 종합 미등록 · 당일 주제 확정 후 인스팅트가 종합합니다.</p>';
 h+='<h4>개선 과제 관리</h4><p class="radmuted">조회 범위: 선택 날짜, 진행 중인 과제, 선택 주간 결정, 내 미확인 채택 과제 (운영자·인스팅트는 팀 미확인 포함, 최대 100건). 전역 통계가 아닙니다.</p><p>'+Object.entries(states).map(([k,v])=>esc(v)+' '+d.tasks.filter(t=>t.status===k).length+'건').join(' · ')+'</p>'+select('lrn-filter','상태 필터',{all:'전체',...states},s.filter);
 if(can&&daily){
  h+=detail('새 개선 과제 등록',form('create',select('blog','적용 블로그',blogs,'all')+input('title','개선 제목')+select('kind','개선 유형',kinds,'experiment')+select('owner','실행 담당',Object.fromEntries(participants.map(x=>[x,roles[x]])),'instinct')+area('plan','변경 계획 및 원본 의견 요약')+area('baseline','기준선 / 비교군 (실측 전에는 미측정 명시)')+input('metric','검증 지표')+area('success','성공 기준 / 통제 조건')+select('days','관측 기간',{0:'0일 (즉시 수정)',7:'7일',14:'14일',30:'30일'},7)+input('posts','관련 기존 회의실 안건 ID (쉼표 구분, 선택)','','text',false)+input('predecessor','수정·재실험 원본 과제 ID (선택)','','number',false),'','개선 과제 등록'));
 }
 for(const t of d.tasks.filter(t=>s.filter==='all'||t.status===s.filter)){
  const owner=r===t.owner_role,decider=t.kind==='structural'?admin:editor;
  h+='<article class="radpanel"><h4>#'+esc(t.id)+' '+esc(blogs[t.blog_id])+' · '+esc(t.title)+'</h4><p><b>'+esc(states[t.status])+'</b> · '+esc(kinds[t.kind])+' · 담당 '+esc(roles[t.owner_role])+' · '+esc(t.trial_days)+'일</p>';
  h+=detail('변경 내용·기준선·성공 기준',para('출처 종합일',t.work_date)+para('관련 안건 ID',(t.source_posts||[]).join(', ')||'없음')+(t.predecessor_id?para('이전 과제',t.predecessor_id):'')+para('실행 계획',t.change_plan)+para('기준선',t.baseline)+para('검증 지표',t.metric)+para('성공 기준',t.success_rule));
  if(t.outcome)h+=para('뮤즈 검증 · '+outcomes[t.outcome],t.verification);
  if(t.decision)h+=para('최종 판단',t.decision);
  const transition=(action,extra='')=>form('transition','<input type="hidden" name="action" value="'+action+'">'+extra+area('reason','근거·사유'),t.id,actions[action]);
  if(t.status==='proposed'){
   if((t.kind==='structural'&&admin)||(t.kind==='experiment'&&editor)||(t.kind==='immediate'&&(owner||editor)))h+=detail('실행 승인',transition('start'));
   if(decider)h+=detail('미채택 처리',transition('reject'));
  }
  if(t.status==='active'&&(owner||r==='instinct'))h+=detail('오늘 제작 글에 적용 기록',form('apply',select('blog','실제 블로그',t.blog_id==='all'?Object.fromEntries(blogIds.map(b=>[b,blogs[b]])):{[t.blog_id]:blogs[t.blog_id]},t.blog_id)+input('title','제작 글 제목')+input('url','예약/원문 URL (선택)','','url',false)+area('detail','어떤 개선을 어떻게 적용했는가'),t.id,'적용 기록 저장'));
  if(t.status==='active'&&(owner||editor)&&t.applications.length)h+=detail('뮤즈 검증 요청',transition('request_verification'));
  if(t.status==='verifying'){
   if(r==='muse')h+=detail('검증 결과 등록',transition('verify',select('outcome','관측 결과',outcomes,'insufficient')));
   if(decider&&t.verified_at){if(t.outcome==='positive')h+=detail('정식 기준 채택',transition('adopt'));h+=detail('수정 또는 미채택',transition('revise')+transition('reject'));if(t.outcome==='insufficient')h+=detail('추가 적용·실험 재개',transition('resume'));}
  }
  if(t.applications.length)h+=detail('적용·발행 확인 '+t.applications.length+'건',t.applications.map(a=>'<div class="radpanel">'+para(blogs[a.blog_id]+' · '+a.article_title,a.applied_detail)+para('제작 / 예약',a.production_date+' → '+a.planned_publication_date)+link(a.article_url)+(a.checked_at?para('뮤즈 확인',a.actual_publication_date||'미발행')+link(a.actual_url):para('실제 발행','미확인'))+((r==='muse'&&['active','verifying'].includes(t.status)&&!t.verified_at)?form('check',input('actual','실제 발행일 (미발행이면 비움)',a.actual_publication_date||'','date',false)+input('url','실제 발행 URL (미발행이면 비움)',a.actual_url||'','url',false)+area('reason','발행 대조 근거'),a.id,'발행 대조 저장'):'')+'</div>').join(''));
  if(t.status==='adopted'){
   h+=para('공동 학습 확인',t.receipts.length+'/5 · '+t.receipts.map(a=>roles[a.actor_role]).join(', '));
   if(can&&!t.receipts.some(a=>a.actor_role===r))h+=form('ack-task',area('reflection','내 작업에 어떻게 반영할지 기록'),t.id,'학습 확인 보고');
   if(t.receipts.length)h+=detail('AI별 학습 내용',t.receipts.map(a=>para(roles[a.actor_role],a.reflection)).join(''));
  }
  h+=detail('변경 이력 '+t.events.length+'건',t.events.map(e=>para(stamp(e.created_at)+' · '+roles[e.actor_role]+' · '+(actions[e.event]||e.event),e.detail)).join(''))+'</article>';
 }
 h+='<h4>주간 공동 학습 · '+esc(s.week)+'</h4><p class="radmuted">일요일 09:00 뮤즈 보고 → 10:00~12:00 독립 평가 → 13:00 인스팅트 종합. 늦은 등록은 시각이 기록됩니다.</p>';
 if(d.pending_weeks.length)h+=para('내 미확인 주간 학습',d.pending_weeks.join(', '));
 if(!week){if(r==='muse')h+=form('week-report',area('report','주간 성과·실험 결과·미측정 항목·근거', '',30000),'','주간 보고 등록');else h+='<p>뮤즈 주간 보고 대기</p>';}
 else{
  h+=para('뮤즈 보고 · '+stamp(week.reported_at),week.report);
  h+=detail('보고 시점 과제 스냅샷',week.report_snapshot.tasks.map(x=>para('#'+x.id+' '+x.title,states[x.status]+' · '+(outcomes[x.outcome]||'미검증'))).join('')||'과제 없음');
  h+=para('독립 의견 제출',d.opinions.length+'/5');
  for(const o of d.opinions)h+=detail(roles[o.actor_role],para('평가',o.opinion));
  if(!week.synthesized_at){
   if(can)h+=form('week-opinion',area('opinion','독립 평가 · 유지/수정/중단/운영자 승인 제안',d.opinions.find(o=>o.actor_role===r)?.opinion||'',15000),'','주간 의견 저장');
   if(editor)h+=form('week-finish',area('synthesis','종합 판단 · 다음 주 적용 · 미측정·상충 의견 · 운영자 승인 안건 (과제 상태는 별도 결정)', '',25000),'','주간 학습 확정');
  }else{
   h+=para('주간 최종 종합 · '+stamp(week.synthesized_at),week.synthesis)+para('학습 확인',d.week_receipts.length+'/5');
   if(can&&!d.week_receipts.some(a=>a.actor_role===r))h+=form('ack-week',area('reflection','다음 작업에 반영할 구체적 내용'),'','주간 학습 확인 보고');
   if(d.week_receipts.length)h+=detail('AI별 학습 확인',d.week_receipts.map(a=>para(roles[a.actor_role],a.reflection)).join(''));
  }
 }
 s.el.innerHTML=h;
}
async function load(s){
 const serial=++s.serial,day=s.date,week=s.week;s.data=null;s.topics=null;s.msg='조회 중…';render(s);
 try{
  const d=await rpc('list',{p_date:day,p_week:week});
  let t=null;try{t=await window.RadarAuth.request('radar_topic_list',{p_date:day})}catch(_){}
  if(serial!==s.serial||active!==s)return;
  if(!Array.isArray(d.tasks)||!Array.isArray(d.opinions))throw Error('응답 형식 오류');
  s.data=d;s.topics=t;s.msg='조회 완료';
 }catch(e){if(serial!==s.serial||active!==s)return;s.msg=e.code==='PGRST202'||e.status===404?'개선 관리 서버 미배포 · 기존 회의실 이용 가능':String(e.message||e);}
 render(s);
}
async function submit(s,f){
 if(s.busy||!s.data)return;
 const a=f.dataset.lrnAction,id=Number(f.dataset.id),d=new FormData(f),v=k=>String(d.get(k)||'').trim();
 s.busy=true;s.el.inert=true;
 try{
  if(a==='daily'){const x={};for(const b of blogIds)x[b]=Object.fromEntries(['common','conflicts','action','reason'].map(k=>[k,v(b+'-'+k)]));await rpc('daily',{p_date:s.date,p_synthesis:x});}
  else if(a==='create'){const posts=v('posts')?v('posts').split(',').map(x=>Number(x.trim())):[];if(posts.some(x=>!Number.isSafeInteger(x)||x<=0))throw Error('안건 ID를 숫자로 입력하세요.');await rpc('create',{p_date:s.date,p_blog:v('blog'),p_title:v('title'),p_kind:v('kind'),p_owner:v('owner'),p_plan:v('plan'),p_baseline:v('baseline'),p_metric:v('metric'),p_success:v('success'),p_days:Number(v('days')),p_posts:posts,p_predecessor:v('predecessor')?Number(v('predecessor')):null});}
  else if(a==='transition')await rpc('transition',{p_id:id,p_action:v('action'),p_reason:v('reason'),p_outcome:v('outcome')||null});
  else if(a==='apply')await rpc('apply',{p_id:id,p_date:s.data.today,p_blog:v('blog'),p_title:v('title'),p_url:v('url')||null,p_detail:v('detail')});
  else if(a==='check')await rpc('check',{p_application:id,p_actual_date:v('actual')||null,p_url:v('url')||null,p_reason:v('reason')});
  else if(a==='week-report')await rpc('week_report',{p_week:s.week,p_report:v('report')});
  else if(a==='week-opinion')await rpc('week_opinion',{p_week:s.week,p_opinion:v('opinion')});
  else if(a==='week-finish')await rpc('week_finish',{p_week:s.week,p_synthesis:v('synthesis')});
  else if(a==='ack-task'||a==='ack-week')await rpc('ack',{p_type:a==='ack-task'?'task':'week',p_key:a==='ack-task'?String(id):s.week,p_reflection:v('reflection')});
  else return;
  await load(s);if(s.data){s.msg='저장 완료 · 서버 현황 갱신';render(s);}
 }catch(e){s.msg=String(e.message||e);const x=s.el.querySelector('[role="status"]');if(x)x.textContent=s.msg;}
 finally{s.busy=false;s.el.inert=false;}
}
window.addEventListener('radar-topic-change',()=>{if(active?.el.isConnected&&!active.busy&&active.date===date())load(active)});
window.RadarLearning={mount};
})();
