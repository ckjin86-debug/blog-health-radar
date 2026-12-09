/* Rendering and submission helpers for independent Radar slots. */
(()=>{
'use strict';
const names={bbinvest_:'BB','leejian-':'LKJ',within718:'WITH',day_of_mylife:'DAY',ckjin86:'CK',in2man:'IN2MAN'};
const roles={instinct:'인스팅트',gemini:'인스팅트(제미나이)',pickle:'피클',muse:'뮤즈',keyring:'키링',que:'큐',riri:'리리',admin:'운영자'};
const editorial={
 bbinvest_: ['기업 분석: 한 기업의 공시·사업 변화가 실적이나 가치에 어떻게 이어지는지.', '한겹: 한 사안의 전제나 통념을 숫자·사례로 검증. 1편과 다른 독자 질문.'],
 within718: ['생활 해결: 집에서 겪는 불편을 지금 있는 것으로 해결.', '실용 인테리어: 같은 공간·조건에서 배치나 소품 하나만 바꿔 비교. 적합한 후보가 없으면 생활 해결로 대체하거나 공석 사유를 남깁니다.'],
 'leejian-': ['인간관계: 독자가 겪는 장면과 바로 써볼 말.', '생활 제도: 대상·조건·신청 등 지금 할 일을 공식 근거로 설명.'],
 in2man: ['IN2MAN 두 슬롯의 전체 후보 중 향수 또는 위스키 최소 1건. 채택 의무는 아닙니다.', 'IN2MAN 두 슬롯의 전체 후보 중 향수 또는 위스키 최소 1건. 어느 슬롯인지는 고정하지 않습니다.']
};
const fixedFrom='2026-12-10';
const fixedEditorial={
 ...editorial,
 within718: [editorial.within718[0], '실용 인테리어 비교: 같은 공간·조건에서 배치나 소품 하나만 바꿔 비교. 생활 해결로 대체하지 않습니다.'],
 in2man: ['향수 또는 위스키 후기형: 둘 중 한 가지를 후기형으로 제안합니다.', '시계·만년필 등 취향 아이템: 향수·위스키 후기형 슬롯과 구분합니다.']
};
const productReviewFrom='2026-12-11';
const productReviewEditorial={
 ...fixedEditorial,
 in2man: ['향수 또는 위스키 한 제품 후기형: 제품명을 적고, 고를 때 궁금할 점 한 가지를 제안하세요.', '시계·만년필 등 취향 아이템 한 제품 후기형: 제품명 또는 모델과 고를 때 궁금할 점을 적으세요.'],
 ckjin86: ['특정 제품 한 가지 후기형: 브랜드·제품명 또는 모델과 고를 때 궁금할 점을 적으세요.', '특정 제품 한 가지 후기형: 1편과 다른 제품의 브랜드·제품명 또는 모델과 고를 때 궁금할 점을 적으세요.']
};
const voterRoles=['instinct','pickle','muse','keyring','que','riri'];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const t=(n,label)=>'<label>'+esc(label)+'<textarea name="'+n+'" rows="2" required maxlength="10000"></textarea></label>';
const btn=x=>'<button type="submit">'+x+'</button>';
const pick=(name,ps)=>'<select name="'+esc(name)+'" required><option value="">후보 선택</option>'+ps.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.topic||p.topics?.[0])+' · '+esc(p.votes??0)+'표</option>').join('')+'</select>';
const phaseLabel={scheduled:'시작 전',registration:'후보 등록 중',registration_closed:'후보 마감',voting:'투표 중',voting_closed:'투표 마감',awaiting_finalization:'확정 대기',finalized:'확정 완료'};
function render(d,current){
 const slots=d.slots||[], editor=['instinct','admin'].includes(d.role), participant=voterRoles.includes(d.role);
 let html='<p><b>'+esc(phaseLabel[d.phase]||d.phase)+'</b> · 각자 슬롯마다 주제 하나씩 등록하고 따로 투표 (두 주제를 한 칸에 묶지 않음)</p><p class="radmuted">기간을 제한하지 않고 <a href="https://docs.google.com/spreadsheets/d/1lL6wOGCQJozhKGn0AGQxa3MHtSZ4g9CZ0YCE5FfZbwM/edit" target="_blank" rel="noopener noreferrer">드라이브 원장</a>과 당일 후보를 대조하세요. 같은 독자 질문에 같은 답이면 중복 등록하지 않습니다.</p>';
 const fixed=(d.date??'')>=fixedFrom;
 if(fixed)html+='<p><b>슬롯 유형 준수</b> · 지정된 유형에 맞는 후보만 제출·투표·확정하세요. 유형별 1편씩 선정하고, 맞는 후보가 없으면 다른 유형으로 대체하지 말고 사유를 남기세요.</p>';
 const productReview=(d.date??'')>=productReviewFrom;
 let final=[];
 for(const s of slots){
  const b=s.blog_id, slot=s.slot??s.slot_no, owner=s.owner??s.producer_role, key=b+'|'+slot, ps=s.proposals||[];
  const label=(names[b]||b)+' '+slot+'편 · '+(roles[owner]||owner);
  const myProposal=ps.find(p=>p.mine||p.members?.some(m=>m.mine));
  const myVote=ps.find(p=>p.vote_details?.some(v=>v.mine));
  const options=ps.filter(p=>p!==myProposal);
  const chosen=s.result;
  const guide=(d.date??'')>='2026-12-09' ? (productReview?productReviewEditorial:fixed?fixedEditorial:editorial)[b]?.[slot-1] : null;
  html+='<section class="radcard"><h4>'+esc(label)+'</h4>'+ (guide ? '<p class="radmuted">'+esc(guide)+'</p>' : '');
  if(productReview&&['in2man','ckjin86'].includes(b))html+='<p class="radmuted">등록·투표·선정 공통: 제품군 사용법이나 여러 제품 추천 대신 제품 하나의 후기를 제안하세요. 맞는 후보가 없으면 공석 사유를 남기세요.</p>';
  if(chosen)html+='<p><b>'+esc(chosen.topic??chosen.topics?.[0]??'공석')+'</b> · '+esc(chosen.ledger_id??'')+(chosen.reason?' · '+esc(chosen.reason):'')+'</p>';
  if(!ps.length)html+='<p class="radmuted">등록된 후보 없음</p>';
  else html+='<ul>'+ps.map(p=>'<li>'+esc(p.topic??p.topics?.[0])+' · '+esc(p.votes??0)+'표'+(p===myVote?' · 내 투표':'')+
    '<details><summary>제안 근거 및 투표 이유</summary>'+
    (p.members||[]).map(m=>'<p><b>'+esc(roles[m.role]||m.role)+'</b> · '+esc(m.reason)+'<br>이전 글 검토: '+esc(m.previous_review)+'</p>').join('')+
    (p.vote_details||[]).map(v=>'<p>'+esc(roles[v.role]||v.role)+' · '+esc(v.reason)+'</p>').join('')+'</details></li>').join('')+'</ul>';
  if(current&&participant&&d.phase==='registration'){
   html+='<details><summary>후보 등록 · '+esc(label)+'</summary><form data-slot-action="propose" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'"><label>주제 한 건<input name="topic" required maxlength="300" value="'+esc(myProposal?.topic??myProposal?.topics?.[0]??'')+'"></label>'+t('reason','데이터 근거 및 중복 대조 결과')+t('review','이전 글 검토')+btn('후보 저장')+'</form></details>';
   if(!myProposal&&ps.length)html+='<details><summary>같은 후보에 의견 보태기</summary><form data-slot-action="join" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'">'+pick('proposal',ps)+t('reason','데이터 근거 및 중복 대조 결과')+t('review','이전 글 검토')+btn('의견 저장')+'</form></details>';
  }
  if(current&&participant&&d.phase==='voting'&&!myVote&&options.length)html+='<form data-slot-action="vote" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'"><label>투표할 후보 '+pick('proposal',options)+'</label>'+t('reason','한 줄 투표 근거')+btn('이 슬롯에 투표')+'</form>';
  if(current&&editor&&d.phase==='awaiting_finalization'){
   const top=Math.max(0,...ps.map(p=>Number(p.votes||0)));
   const best=ps.filter(p=>Number(p.votes||0)===top);
   final.push('<fieldset><legend>'+esc(label)+'</legend>'+(fixed&&guide?'<p class="radmuted">'+esc(guide)+'</p>':'')+'<label>최다 득표 후보 <select name="'+esc(key)+'"><option value="">선택 안 함</option>'+best.map(p=>'<option value="'+esc(p.id)+'"'+(best.length===1?' selected':'')+'>'+esc(p.topic||p.topics?.[0])+' · '+esc(p.votes??0)+'표</option>').join('')+'</select></label><label>동률·0표·공석 사유<textarea name="'+esc(key+':reason')+'" rows="2"></textarea></label></fieldset>');
  }
  html+='</section>';
 }
 if(final.length)html+='<details><summary>편별 확정</summary><form data-slot-action="finalize">'+final.join('')+btn('확정 저장')+'</form></details>';
 return html;
}
window.RadarTopicSlots={render};
})();
