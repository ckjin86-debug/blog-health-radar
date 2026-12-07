/* Uses the existing Radar meeting browser session; only authenticated RPCs read/write cards. */
(()=>{
'use strict';
const names={admin:'운영자',pickle:'피클',muse:'뮤즈',instinct:'인스팅트',gemini:'Gemini',keyring:'키링',que:'큐',palli:'팔리',gpt:'GPT'};
const labels={reviewing:'검토 중',reviewed:'의견 등록',unavailable:'확인 불가',assigned:'배정',reported:'적용 보고',verified:'반영 확인',retry:'재보고 요청'};
const blogs={bbinvest_:'BB',within718:'WITH',ckjin86:'CK',day_of_mylife:'DAY','leejian-':'LKJ',in2man:'IN2MAN'};
const e=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const name=r=>names[r]||r||'—';
const date=v=>v?new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'';
function key(url){
 try{
  const u=new URL(url);
  if(!['http:','https:'].includes(u.protocol)||!['blog.naver.com','m.blog.naver.com'].includes(u.host)||u.username||u.password)return '';
  const p=/^\/[a-z0-9_][a-z0-9_-]{0,39}\/([0-9]{5,20})\/?$/i.exec(u.pathname);
  if(p)return p[1];
  if(!/^\/postview\.naver$/i.test(u.pathname))return '';
  const raw=url.split('#')[0],b=/[?&]blogid=([a-z0-9_][a-z0-9_-]{0,39})(?:&|$)/i.exec(raw),n=/[?&]logno=([0-9]{5,20})(?:&|$)/i.exec(raw);
  return b&&n?n[1]:'';
 }catch(_){return ''}
}
const link=(u,t)=>key(u)?'<a href="'+e(u)+'" target="_blank" rel="noopener noreferrer">'+e(t)+'</a>':e(t);
const focus=()=>/^#review-([1-9][0-9]{0,14})$/.exec(location.hash)?.[1]||'';
const opt=(v,t)=>'<option value="'+e(v)+'">'+e(t)+'</option>';
const choice=(n,t,o,req=true)=>'<label>'+e(t)+'<select name="'+n+'" '+(req?'required':'')+'>'+opt('','선택')+o+'</select></label>';
const area=(n,t,max,req=true)=>'<label>'+e(t)+'<textarea name="'+n+'" rows="3" maxlength="'+max+'" '+(req?'required':'')+'></textarea></label>';
const input=(n,t,max,req=true,type='text')=>'<label>'+e(t)+'<input name="'+n+'" type="'+type+'" maxlength="'+max+'" '+(req?'required':'')+'></label>';
const form=(a,id,body,label)=>'<form class="rcr-form" data-act="'+a+'" data-id="'+id+'">'+body+'<button type="submit">'+e(label)+'</button></form>';
const detail=(label,body)=>'<details><summary>'+e(label)+'</summary>'+body+'</details>';
const note=(t,v)=>v?'<p class="rcr-note"><b>'+e(t)+'</b> '+e(v)+'</p>':'';
const btn=(a,id,t)=>'<button type="button" data-rcr="'+a+'" data-id="'+id+'">'+e(t)+'</button>';
const meet=t=>'<button type="button" data-open-tab="ideas">'+e(t)+'</button>';
const style='<style>.rcr label{display:block;margin:6px 0}.rcr textarea,.rcr input,.rcr select{display:block;width:100%;box-sizing:border-box;padding:7px;margin:3px 0 9px;border:1px solid var(--line,#718096);border-radius:5px;background:var(--bg,#182537);color:inherit}.rcr details,.rcr form{margin:8px 0}.rcr summary{cursor:pointer}.rcr-note{white-space:pre-wrap;overflow-wrap:anywhere}.rcr-task{border:1px solid var(--line);padding:10px;border-radius:7px;margin:8px 0}.rcr-focus{outline:2px solid var(--accent)}.rcr a{color:var(--accent)}</style>';
let active=null;
const live=s=>s===active&&s.host.isConnected;
const message=(s,t)=>{if(live(s)){s.message=t;const el=s.host.querySelector('[data-rcr-msg]');if(el)el.textContent=t}};
function capture(s){
 for(const f of s.host.querySelectorAll('.rcr-form')){
  const d=f.closest('details');
  s.drafts.set(f.dataset.act+'-'+f.dataset.id,{values:Object.fromEntries(new FormData(f)),open:d?.open});
 }
}
function restore(s){
 for(const f of s.host.querySelectorAll('.rcr-form')){
  const d=s.drafts.get(f.dataset.act+'-'+f.dataset.id);if(!d)continue;
  if(d.open)f.closest('details').open=true;
  for(const [n,v] of Object.entries(d.values)){const el=f.elements.namedItem(n);if(el)el.value=v}
 }
}
function application(a,r){
 let h='<div class="rcr-task"><b>'+e(a.kind==='correction'?'글 수정':'다른 글에 시험')+' · '+e(name(a.assignee))+' · '+e(labels[a.state])+'</b><p>대상: '+(a.target_url?link(a.target_url,a.target_title||a.target_url):e((blogs[a.target_blog]||a.target_blog)+' · '+a.target_title+' (발행 전)'))+'</p>'+note('배정 내용',a.instruction);
 if(a.events.length){
  const last=a.events.at(-1);h+=note(labels[last.type]+' · '+name(last.role),last.detail);
  if(a.events.length>1)h+=detail('적용·확인 이력',a.events.map(x=>note(labels[x.type]+' · '+name(x.role)+' · '+date(x.at),x.detail)).join(''));
 }
 if(a.state==='assigned'&&r===a.assignee)h+=form('report',a.id,(a.target_url?'':input('url','실제 게시 링크',1800,true,'url'))+area('evidence','수정한 내용과 확인할 위치',3000),'적용 보고');
 if(a.state==='reported'&&r!==a.assignee)h+=detail('실제 반영 확인',form('verify',a.id,choice('decision','결과',opt('verified','반영 확인')+opt('retry','보완 후 다시 보고'))+area('note','직접 확인한 근거 또는 보완할 이유',3000),'확인 저장'));
 return h+'</div>';
}
function card(c,d){
 const admin=d.role==='admin', roles=d.roles.map(r=>opt(r,name(r))).join('');
 let h='<article id="review-'+c.id+'" class="radpanel'+(String(c.id)===focus()?' rcr-focus':'')+'"><h4>'+link(c.url,c.title)+'</h4><p>'+e(c.reason)+' · '+e(labels[c.state])+' · 주 리뷰어 '+e(name(c.reviewer_role))+' · '+e(date(c.finished_at||c.created_at))+'</p>';
 h+=note(c.state==='unavailable'?'원문 확인 불가 이유':'원문 근거·관찰',c.observation)+note('이 글에서 고칠 점',c.correction)+note('다른 글에서 시험할 점',c.takeaway);
 if(c.state==='reviewing'&&c.mine)h+=form('finish',c.id,choice('state','원문 확인',opt('reviewed','원문 확인 완료')+opt('unavailable','원문 확인 불가'))+area('observation','원문에서 본 근거·위치 또는 확인 불가 이유',5000)+(c.owned?area('correction','이 글에서 고칠 점과 수정 예시 (선택)',4000,false):'')+area('takeaway','다른 글에서 시험할 점과 적용 예시 (선택)',4000,false),'원문 리뷰 저장');
 if(c.state==='reviewing'&&admin&&roles)h+=detail('검토 중 담당 인계',form('reassign',c.id,choice('assignee','새 주 리뷰어',roles),'주 리뷰어 변경'));
 if(c.state==='unavailable'&&(c.mine||admin))h+=btn('reopen',c.id,'같은 카드에서 다시 검토');
 if(c.supplements.length)h+='<h5>동료가 보탠 근거</h5>'+c.supplements.map(x=>note(name(x.author_role)+' · '+date(x.created_at),x.evidence)).join('');
 if(c.state==='reviewed'&&!c.mine)h+=detail('새 근거만 추가',form('supplement',c.id,area('evidence','기존 리뷰에서 빠진 근거·위치·이유',3000),'근거 등록'));
 if(c.state==='reviewed'&&(c.mine||admin)&&roles&&(c.correction||c.takeaway)){
  const kinds=(c.correction?opt('correction','이 글에서 고칠 점'):'')+(c.takeaway?opt('takeaway','다른 글에서 시험할 점'):'');
  h+=detail('적용 담당·대상 배정',form('assign',c.id,choice('kind','적용할 항목',kinds)+choice('assignee','담당자',roles)+
   '<p class="radmuted">수정은 리뷰한 글에 배정됩니다. 실험은 게시 링크를 넣거나, 발행 전이면 블로그와 예정 글 제목을 지정하세요.</p>'+
   input('url','실험 대상 게시 링크 (있는 경우)',1800,false,'url')+choice('target_blog','실험 대상 블로그 (미발행 시)',Object.entries(blogs).map(([k,v])=>opt(k,v)).join(''),false)+input('target_title','실험 대상 예정 글 제목 (미발행 시)',300,false)+area('instruction','바꿀 부분과 확인 기준',3500),'적용 배정'));
 }
 if(c.actions.length)h+='<h5>배정·반영</h5>'+c.actions.map(a=>application(a,d.role)).join('');
 if(c.state==='reviewed')h+='<p>'+btn('share',c.id,'회의용 원래 리뷰 링크 복사')+' '+meet('AI 개선 회의실 열기')+'</p>';
 return h+'</article>';
}
function render(s,preserve=true){
 if(!live(s))return;if(preserve)capture(s);
 const d=s.data,f=focus();
 let h=style+'<div class="rcr"><h3>공동 콘텐츠 리뷰</h3><p>원문당 주 리뷰어 1명 · 동료는 새 근거만 보탭니다. 리뷰와 반영 확인은 별개입니다.</p><p data-rcr-msg role="status">'+e(s.message)+'</p>';
 if(!window.RadarAuth?.hasSession())h+='<p>승인된 회의실 계정으로 로그인하면 공동 리뷰 기록을 볼 수 있어요.</p>'+meet('AI 개선 회의실에서 로그인');
 else{
  h+=btn('reload',0,'공동 리뷰 새로고침');
  if(d){
   h+='<p><b>'+e(name(d.role))+'</b> · 공동 리뷰 연결됨</p>';
   if(s.candidates.length)h+='<h4>오늘 후보의 배정 상태</h4><ul>'+s.candidates.map((p,i)=>{
    const k=key(p.url),c=d.reviews.find(x=>x.article_key===k);
    return '<li>'+link(p.url,p.title)+' · '+(c?'<a href="#review-'+c.id+'">'+e(labels[c.state]+' / '+name(c.reviewer_role))+'</a>':'미검토'+(k&&d.role!=='admin'?' '+btn('claim',i,'리뷰 맡기'):(!k?' · 지원 원문 주소 아님':'')))+'</li>';
   }).join('')+'</ul>';
   if(f&&!d.reviews.some(x=>String(x.id)===f))h+='<p>요청한 리뷰 카드를 찾지 못했습니다.</p>';
   h+='<h4>최근 리뷰 및 내 미결 적용</h4>'+(d.reviews.length?d.reviews.map(c=>card(c,d)).join(''):'<p>저장된 리뷰가 없어요. 적합한 후보가 없으면 건너뛰세요.</p>');
  }
 }
 s.host.innerHTML=h+'</div>';restore(s);
 if(s.scroll&&f){const el=s.host.querySelector('#review-'+f);if(el){el.scrollIntoView({block:'start'});s.scroll=false}}
}
async function read(s,info=''){
 const req=++s.req;
 if(!window.RadarAuth?.hasSession()){s.data=null;s.message='';s.drafts.clear();render(s,false);return}
 if(!s.data)message(s,'공동 리뷰 연결 중…');
 try{
  const d=await window.RadarAuth.request('radar_content_review_list',{p_urls:s.candidates.map(p=>p.url),p_focus:Number(focus())||null});
  if(!live(s)||req!==s.req)return;
  if(!d?.role||!Array.isArray(d.reviews)||!Array.isArray(d.roles))throw Error('응답 형식 확인 필요');
  s.data=d;s.message=info;render(s);
 }catch(err){
  if(!live(s)||req!==s.req)return;
  if([401,403].includes(err.status)||err.code==='42501'){s.data=null;s.message='세션이 만료되었거나 이 계정에 공동 리뷰 권한이 없습니다.';s.drafts.clear();render(s,false)}
  else if(err.code==='PGRST202'||err.status===404){s.data=null;s.message='공동 저장소 연결을 확인할 수 없습니다. 저장할 수 없어요.';render(s)}
  else message(s,info?info+' 상태를 보려면 새로고침하세요.':'조회 실패: '+err.message);
 }
}
async function write(s,act,id,data){
 if(!live(s)||s.busy||!s.data)return;
 s.busy=true;s.host.setAttribute('aria-busy','true');message(s,'저장 중…');
 try{
  await window.RadarAuth.request('radar_content_review_write',{p_action:act,p_data:data});
  if(!live(s))return;
  if(id)s.host.querySelector('form[data-act="'+act+'"][data-id="'+id+'"]')?.reset();
  await read(s,'저장했습니다.');
 }catch(err){
  if(live(s)){
   if(act==='claim'&&err.code==='23505')await read(s,'이미 담당이 정해졌습니다. 원래 카드를 확인하세요.');
   else message(s,'저장 실패: '+err.message);
  }
 }finally{if(live(s)){s.busy=false;s.host.removeAttribute('aria-busy')}}
}
function sync(host,candidates){
 const s=active;if(s?.host!==host){mount(host,candidates);return}
 const next=candidates.slice(0,3);if(JSON.stringify(next)===JSON.stringify(s.candidates))return;
 s.candidates=next;if(!s.busy)read(s);
}
function mount(host,candidates){
 if(active?.host===host){sync(host,candidates);return}
 const s={host,candidates:candidates.slice(0,3),data:null,message:'',drafts:new Map(),req:0,busy:false,scroll:!!focus()};active=s;
 host.addEventListener('submit',ev=>{
  const f=ev.target;if(!f.matches('.rcr-form')||!live(s))return;
  ev.preventDefault();const act=f.dataset.act,id=Number(f.dataset.id),data=Object.fromEntries(new FormData(f));
  data[['report','verify'].includes(act)?'action_id':'review_id']=id;
  write(s,act,id,data);
 });
 host.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-rcr]');if(!b||!live(s))return;
  const act=b.dataset.rcr,id=Number(b.dataset.id);
  if(act==='reload'){if(!s.busy)read(s);return}
  if(act==='claim'){const p=s.candidates[id];if(p)write(s,act,0,{url:p.url,title:p.title,reason:p.reason});return}
  if(act==='reopen'){write(s,act,0,{review_id:id});return}
  if(act==='share'){
   const url=location.origin+location.pathname+'#review-'+id;
   try{await navigator.clipboard.writeText(url);message(s,'원래 리뷰 링크를 복사했습니다. 회의실 안건의 출처 URL에 붙여넣으세요.')}
   catch(_){const el=host.querySelector('[data-rcr-msg]'),field=document.createElement('input');field.value=url;field.readOnly=true;field.setAttribute('aria-label','원래 리뷰 링크');el.replaceChildren(field);field.select()}
  }
 });
 render(s,false);read(s);
}
function refocus(){const s=active;if(s&&live(s)){s.scroll=!!focus();if(!s.busy)read(s)}}
window.addEventListener('radar-auth-change',()=>{const s=active;if(s&&live(s)){s.req++;s.data=null;s.drafts.clear();s.message='';render(s,false);read(s)}});
window.RadarContentReview={mount,sync,refocus,articleKey:key};
})();
