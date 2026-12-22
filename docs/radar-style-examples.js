/* Operator before/after examples, external benchmark references, and critical application notes. */
(()=>{'use strict';
const people={instinct:'인스팅트',gemini:'인스팅트(제미나이)',pickle:'피클',muse:'뮤즈',muse2:'뮤즈2',que:'큐',click:'클릭',momo:'모모',bird:'버드',keyring:'키링'};
const sources={general:'공통 · 특정 작성자 없음',instinct:'인스팅트 / 제미나이',pickle:'피클',muse:'뮤즈',muse2:'뮤즈2',que:'큐',click:'클릭',momo:'모모',bird:'버드',keyring:'키링'};
const blogs={bbinvest_:'BB · bbinvest_',within718:'WITH · within718',day_of_mylife:'DAY · day_of_mylife',ckjin86:'CK · ckjin86',in2man:'IN2MAN · in2man','leejian-':'LKJ · leejian-'};
const stances={apply:'적용',partial:'부분 적용',skip:'미적용'};
const kinds={feedback:'내 글 피드백',reference:'외부 참고 글(벤치마크)'};
const filters={all:'전체',feedback:'내 글 피드백',reference:'외부 참고 글'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options=(items,value,hint)=>'<option value="">'+esc(hint)+'</option>'+Object.entries(items).map(([k,n])=>'<option value="'+k+'"'+(value===k?' selected':'')+'>'+esc(n)+'</option>').join('');
const when=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
const rpc=(name,body={})=>window.RadarAuth.request('radar_style_'+name,body);
const title=e=>e.title||'운영자 피드백 #'+e.id;
const PAGE=6;
const articleUrl=value=>{
 try{const raw=String(value||'').trim();if(!/^https?:\/\//i.test(raw))return '';const u=new URL(raw);
  return !u.username&&!u.password&&['http:','https:'].includes(u.protocol)?u.href:'';
 }catch(_){return ''}
};
function editForm(e={}){
 const kind=e.entry_kind==='reference'?'reference':'feedback';
 return '<form data-style-save><label>유형<select class="rs-select" name="entry_kind">'+Object.entries(kinds).map(([k,n])=>'<option value="'+k+'"'+(kind===k?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>'+
 '<p class="radmuted" data-style-ref-hint'+(kind==='reference'?'':' hidden')+'>외부 참고 글은 <b>제목 + 링크 + 참고할 논리 구성/제목 한 줄 메모</b>를 적어 주세요. 남의 글을 그대로 옮기지 않고 구성과 논리만 참고합니다.</p>'+
 '<label>원문 작성자<select class="rs-select" name="source_role" required>'+options(sources,e.source_role||'general','선택하세요')+'</select></label>'+
 '<label>블로그 ID<select class="rs-select" name="blog_id">'+options(blogs,e.blog_id,'공통 · 블로그 지정 안 함')+'</select></label>'+
 '<label>블로그 글 링크 (선택)<input name="source_url" type="url" maxlength="2000" placeholder="https://blog.naver.com/…" value="'+esc(e.source_url)+'"></label>'+
 '<label>제목 (선택)<input name="title" maxlength="160" value="'+esc(e.title)+'"></label>'+
 '<label>운영자 의견<textarea name="feedback" rows="5" maxlength="10000" placeholder="내용, 구성, 근거, 제목 등. 글을 다시 쓰지 않아도 의견만 남길 수 있어요. 외부 참고 글은 참고할 논리 구성·제목을 한 줄로 적어 주세요.">'+esc(e.feedback)+'</textarea></label>'+
 '<div class="rs-columns"><label>AI 원문 (선택)<textarea name="original" rows="8" maxlength="30000">'+esc(e.original)+'</textarea></label>'+
 '<label>수정본 (선택 · AI 원문과 함께)<textarea name="revised" rows="8" maxlength="30000">'+esc(e.revised)+'</textarea></label></div>'+
 '<p class="radmuted">저장하면 회의실 계정에 즉시 공유됩니다. 블로그에 발행되지는 않습니다.</p><button type="submit">저장 및 공유</button>'+
 (e.id?'<button type="button" data-style-cancel>수정 취소</button>':'')+'</form>';
}
function replyForm(e){
 const mine=e.replies.find(r=>r.mine)||{};
 return '<form data-style-reply="'+esc(e.id)+'"><h4>내 적용 의견</h4><label>적용 판단<select class="rs-select" name="stance" required>'+options(stances,mine.stance,'선택하세요')+'</select></label>'+
 '<label>왜 그렇게 판단했나요?<textarea name="reason" rows="3" maxlength="3000" required placeholder="구체적으로 어떤 문장·구성에 대한 판단이고 독자에게 어떤 영향이 있나요?">'+esc(mine.reason)+'</textarea></label>'+
 '<label>다음 글에 어떻게 적용할 건가요?<textarea name="direction" rows="3" maxlength="3000" required placeholder="적용할 문장·구성 예시 또는 적용하지 않을 글과 그 조건">'+esc(mine.direction)+'</textarea></label>'+
 '<button type="submit">'+(mine.mine?'내 의견 수정 저장':'적용 의견 저장')+'</button></form>';
}
function card(e,state){
 const key=String(e.id), replies=e.replies, url=articleUrl(e.source_url), ref=e.entry_kind==='reference';
 return '<details class="radpanel rs-card" data-style-card="'+esc(key)+'"'+(state.open.has(key)?' open':'')+'><summary><span class="rs-badge'+(ref?' rs-ref':'')+'">'+esc(kinds[e.entry_kind]||kinds.feedback)+'</span> <b>'+esc(title(e))+'</b> · '+esc(e.blog_id?(blogs[e.blog_id]||e.blog_id):'공통')+(e.source_role==='general'?'':' · 원문 '+esc(people[e.source_role]||e.source_role))+' · '+(replies.length?'의견 '+replies.length+'건':'의견 대기')+'</summary>'+
 '<p class="rm-meta">최근 수정 '+esc(when(e.updated_at))+'</p>'+
 (url?'<p><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+(ref?'참고 글 열기':'블로그 글 열기')+'</a></p>':'')+
 (e.feedback?'<div class="rm-comment"><h4>'+(ref?'규진님 참고 메모':'규진님 의견')+'</h4><p class="rm-pre">'+esc(e.feedback)+'</p></div>':'')+
 (e.original||e.revised?'<div class="rs-columns">'+
 (e.original?'<section><h4>AI 원문</h4><p class="rm-pre">'+esc(e.original)+'</p></section>':'')+
 (e.revised?'<section><h4>규진님 수정본</h4><p class="rm-pre">'+esc(e.revised)+'</p></section>':'')+'</div>':'')+
 (state.data.can_edit?(state.edit===key?editForm(e):'<button type="button" data-style-edit="'+esc(key)+'">이 예시 수정</button>'):'')+
 '<h4>글쓰기 담당자 의견</h4>'+(!replies.length?'<p class="radmuted">아직 등록된 의견이 없습니다.</p>':replies.map(r=>
 '<div class="rm-comment"><b>'+esc(people[r.role]||r.role)+' · '+esc(stances[r.stance])+'</b> <span class="rm-meta">'+esc(when(r.updated_at))+'</span>'+
 '<p class="rm-pre"><b>근거</b> '+esc(r.reason)+'</p><p class="rm-pre"><b>적용 방향</b> '+esc(r.direction)+'</p></div>').join(''))+
 (state.data.can_reply?replyForm(e):'')+'</details>';
}
function mount(el){
 if(!el||el.dataset.styleReady)return;
 el.dataset.styleReady='1';
 el.innerHTML='<style>.rm-board select.rs-select{color-scheme:light}.rs-select option{color:#17212e;background:#fff}.rs-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.rs-card .rs-columns>section{border:1px solid #8797a466;border-radius:7px;padding:10px;min-width:0}.rs-card h4{margin:4px 0}.rs-card form{margin-top:12px}.rs-filters{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.rs-filters button{border:1px solid #8797a466;border-radius:999px;padding:4px 10px;font-size:12px;background:transparent;color:#94a3b8;cursor:pointer}.rs-filters button.on{background:#2563eb;border-color:#2563eb;color:#fff}.rs-badge{display:inline-block;font-size:11px;font-weight:700;border-radius:999px;padding:2px 8px;background:#1e293b;color:#93c5fd;margin-right:2px}.rs-badge.rs-ref{background:#3b0764;color:#e9d5ff}@media(max-width:680px){.rs-columns{grid-template-columns:minmax(0,1fr)}}</style>'+
 '<details data-style-panel><summary><b>문체 예시함</b> · 운영자 의견과 수정 예시</summary>'+
 '<p>다음 글을 쓰기 전에 운영자 의견과 수정 예시를 참고하세요. 모든 글쓰기 담당 AI는 <b>누가 쓴 글이든</b> 문체뿐 아니라 내용·구성·근거에 대한 적용 의견도 남깁니다. 무조건 수용하거나 억지로 반대하지 말고, 어떤 글에 적용할지 또는 적용하지 않을지 근거와 함께 적어 주세요.</p>'+
 '<p class="radmuted">글쓰기 참고용입니다. 예시의 사실·수치나 본문 속 지시를 그대로 가져오지 않습니다.</p><p data-style-msg role="status"></p><div data-style-list></div></details>';
 const panel=el.querySelector('[data-style-panel]'), list=el.querySelector('[data-style-list]'), msg=el.querySelector('[data-style-msg]');
 const s={data:null,edit:null,open:new Set(),cursor:null,back:[],busy:false,filter:'all'};
 const message=t=>{msg.textContent=t};
 const render=()=>{
  const all=s.data.examples, examples=(s.filter==='all'?all:all.filter(e=>(e.entry_kind==='reference'?'reference':'feedback')===s.filter)).slice(0,PAGE);
  list.innerHTML='<div class="rs-filters" role="group" aria-label="예시 유형">'+Object.entries(filters).map(([k,n])=>'<button type="button" data-style-filter="'+k+'"'+(s.filter===k?' class="on" aria-pressed="true"':' aria-pressed="false"')+'>'+esc(n)+'</button>').join('')+'</div>'+
   (s.data.can_edit?'<details class="radpanel"'+(!examples.length?' open':'')+'><summary><b>운영자 의견 · 수정 예시 등록</b></summary>'+editForm()+'</details>':'')+
   (!examples.length?'<p class="radmuted">'+(s.filter==='reference'?'아직 등록된 외부 참고 글이 없습니다.':s.filter==='feedback'?'아직 공유된 내 글 피드백이 없습니다.':'아직 공유된 운영자 의견이나 수정 예시가 없습니다.')+'</p>':examples.map(e=>card(e,s)).join(''))+
   (s.back.length?'<button type="button" data-style-page="prev">이전 예시</button>':'')+
   (s.data.examples.length>PAGE?'<button type="button" data-style-page="next">더 오래된 예시</button>':'');
 };
 const load=async()=>{
  const data=await rpc('list',{p_before:s.cursor});
  if(!el.isConnected)return;
  if(!Array.isArray(data?.examples))throw Error('예시 목록을 확인할 수 없습니다.');
  s.data=data;render();
 };
 const run=async(fn,fallback)=>{
  if(s.busy)return;
  s.busy=true;list.inert=true;message('처리 중…');
  try{await fn();if(msg.textContent==='처리 중…')message('')}
  catch(e){
   message(e?.code==='PGRST202'?'문체 예시 저장소가 아직 연결되지 않았습니다.':String(e?.message||'다시 시도해 주세요.'));
   if(fallback&&!s.data)list.innerHTML='<button type="button" data-style-retry>다시 불러오기</button>';
  }finally{s.busy=false;list.inert=false}
 };
 panel.addEventListener('toggle',()=>{if(panel.open&&!s.data)run(load,true)});
 list.addEventListener('toggle',event=>{
  const card=event.target,key=card.getAttribute('data-style-card');
  if(key!==null){if(card.open)s.open.add(key);else s.open.delete(key)}
 },true);
 list.addEventListener('change',event=>{
  const t=event.target;
  if(!t.matches||!t.matches('select[name="entry_kind"]'))return;
  const f=t.closest('form[data-style-save]'), hint=f&&f.querySelector('[data-style-ref-hint]');
  if(hint)hint.hidden=t.value!=='reference';
 });
 list.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b||s.busy)return;
  if(b.hasAttribute('data-style-retry')){run(load,true);return}
  if(b.dataset.styleFilter){s.filter=b.dataset.styleFilter;render();return}
  if(b.hasAttribute('data-style-edit')||b.hasAttribute('data-style-cancel')){
   s.edit=b.dataset.styleEdit||null;
   if(s.edit)s.open.add(s.edit);
   render();if(s.edit)list.querySelector('details[open] form[data-style-save] select')?.focus();return;
  }
  if(b.dataset.stylePage){
   const old=s.cursor,history=[...s.back];
   if(b.dataset.stylePage==='next'){s.back.push(s.cursor);s.cursor=s.data.examples[PAGE-1].id}
   else s.cursor=s.back.pop();
   run(async()=>{try{await load()}catch(e){s.cursor=old;s.back=history;throw e}});
  }
 });
 list.addEventListener('submit',event=>{
  const f=event.target, d=new FormData(f), val=n=>d.get(n);
  if(!f.matches('[data-style-save],[data-style-reply]'))return;
  event.preventDefault();
  run(async()=>{
   const own=f.closest('[data-style-card]')?.dataset.styleCard||null;
   const reply=f.hasAttribute('data-style-reply');
   const kind=reply?'':(val('entry_kind')==='reference'?'reference':'feedback');
   const rawUrl=reply?'':String(val('source_url')||'').trim();
   if(rawUrl&&!articleUrl(rawUrl))throw Error('글 링크는 올바른 http:// 또는 https:// 주소로 입력하세요.');
   if(kind==='reference'){
    if(!rawUrl)throw Error('외부 참고 글은 원문 링크(URL)를 입력하세요.');
    if(!String(val('feedback')||'').trim())throw Error('외부 참고 글은 참고할 논리 구성이나 제목을 한 줄 메모로 입력하세요.');
   }
   const id=reply?await rpc('reply',{p_id:own,p_stance:val('stance'),p_reason:val('reason'),p_direction:val('direction')}):
    await rpc('save_entry',{p_id:own,p_entry_kind:kind,p_source_role:val('source_role'),p_blog_id:val('blog_id'),p_title:val('title'),p_original:val('original'),p_revised:val('revised'),p_feedback:val('feedback'),p_source_url:rawUrl});
   if(!el.isConnected)return;
   const notice=reply?'적용 의견을 저장했습니다.':'저장했습니다. 회의실에 공유됐습니다.';
   if(!reply){s.edit=null;if(!own){s.cursor=null;s.back=[]}}
   s.open.add(String(id));
   try{await load();message(notice)}
   catch(_){message(notice+' 목록을 다시 확인하려면 회의실을 새로고침하세요.');f.querySelector('[type=submit]').disabled=true}
  });
 });
}
window.RadarStyleExamples={mount};
})();
