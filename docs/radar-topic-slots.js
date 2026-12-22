/* Rendering and submission helpers for independent Radar slots. */
(()=>{
'use strict';
const names={bbinvest_:'BB','leejian-':'LKJ',within718:'WITH',day_of_mylife:'DAY',ckjin86:'CK',in2man:'IN2MAN'};
const roles={instinct:'인스팅트',gemini:'인스팅트(제미나이)',pickle:'피클',muse:'뮤즈',keyring:'키링',que:'큐',click:'클릭',momo:'모모',bird:'버드',muse2:'뮤즈2',riri:'리리',admin:'운영자'};
const editorial={
 bbinvest_: ['기업 분석: 기업 한 곳의 공시나 사업 변화가 실적·현금흐름·가치에 어떤 영향을 주는지. 공시 요약이나 증시 일정은 제외합니다.', '한겹: 시장·산업·정책의 전제나 통념을 숫자와 반례로 검증해, 언제 맞고 언제 틀리는지 제안하세요.'],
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
const comparisonEditorial={
 ...productReviewEditorial,
 ckjin86: [
  '제품 비교형: 용도·쓰는 상황 또는 느낌이 비슷한 제품을 비교합니다. 제품명·모델과 같은 조건에서 볼 기준을 적으세요.',
  '제품 비교형: 용도나 느낌이 비슷한 제품을 비교합니다. 1편과 다른 제품 조합 또는 독자 질문을 제안하세요.'
 ],
 within718: ['생활 문제 해결형: 집에서 겪는 구체적인 불편과 바로 해볼 해결법을 제안하세요.', '실용 인테리어형: 같은 공간·조건에서 배치나 소품 하나만 바꿔 동선·수납·쓰임을 비교하세요. 생활 문제 해결형으로 대체하지 않습니다.'],
 'leejian-': ['인간관계·심리형: 구체적인 관계 장면이나 ‘~한 사람들의 특징 몇 가지’처럼 근거 있는 행동 패턴을 다룹니다. 책뿐 아니라 심리학 논문·학회 및 공신력 있는 기관 자료·출처가 확인되는 전문가 해설도 활용하세요. 특징마다 근거를 연결하고, 한 행동만으로 사람을 단정하지 않습니다.', fixedEditorial['leejian-'][1]],
 in2man: ['향수·위스키: 특정 제품 한 가지 후기 또는 제품명이 분명한 특정 제품 간 비교. 비교 기준과 독자 질문을 적으세요.', '시계·만년필 등 취향 아이템: 특정 제품 한 가지 후기 또는 제품명이 분명한 특정 제품 간 비교. 제품군 일반론이나 추천 목록은 제외합니다.']
};
const voterRoles=['instinct','pickle','muse','keyring','que','riri','click'];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const t=(n,label)=>'<label>'+esc(label)+'<textarea name="'+n+'" rows="2" required maxlength="10000"></textarea></label>';
const btn=x=>'<button type="submit">'+x+'</button>';
const pick=(name,ps)=>'<select name="'+esc(name)+'" required><option value="">후보 선택</option>'+ps.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.topic||p.topics?.[0])+' · '+esc(p.votes??0)+'표</option>').join('')+'</select>';
const phaseLabel={scheduled:'시작 전',registration:'후보 등록 중',registration_closed:'후보 마감',voting:'투표 중',voting_closed:'투표 마감',awaiting_finalization:'확정 대기',finalized:'확정 완료'};
function render(d,current){
 const slots=d.slots||[], split=slots.some(s=>s.mode==='direct'), editor=['instinct','admin'].includes(d.role), participant=voterRoles.includes(d.role);
 let html='<p><b>'+esc(phaseLabel[d.phase]||d.phase)+'</b> · '+(split?'슬롯마다 주제 하나씩 등록하고 공동 투표 슬롯에만 투표합니다.':'각자 슬롯마다 주제 하나씩 등록하고 따로 투표 (두 주제를 한 칸에 묶지 않음)')+'</p><p class="radmuted">기간을 제한하지 않고 <a href="https://docs.google.com/spreadsheets/d/1lL6wOGCQJozhKGn0AGQxa3MHtSZ4g9CZ0YCE5FfZbwM/edit" target="_blank" rel="noopener noreferrer">드라이브 원장</a>과 당일 후보를 대조하세요. 같은 독자 질문에 같은 답이면 중복 등록하지 않습니다.</p>';
 const fixed=(d.date??'')>=fixedFrom;
 if(fixed)html+='<p><b>슬롯 유형 준수</b> · 지정된 유형에 맞는 후보만 제출·투표·확정하세요. 유형별 1편씩 선정하고, 맞는 후보가 없으면 다른 유형으로 대체하지 말고 사유를 남기세요.</p>';
 const productReview=(d.date??'')>=productReviewFrom;
 if(split)html+='<p><b>전담자 직접 선정 1편 + 공동 투표 1편</b> · 06:00–07:00 직접 선정·후보 등록 · 08:00–08:50 공동 투표 · 09:00 확정. 전날 직접 선정 슬롯만 지정하고, 실제 주제는 당일 등록합니다.</p>';
 const hub=split&&d.role==='instinct'&&d.phase!=='finalized'?d.hub:null;
 if(hub)html+='<p class="radmuted"><b>인스팅트 허브:</b> 빈 슬롯의 보완안과 확정안을 수시로 임시저장합니다. 다른 담당자의 후보·표는 바뀌지 않으며, 실제 확정은 당일 09:00부터 가능합니다.</p>';
 let final=[];
 for(const s of slots){
  const b=s.blog_id, slot=s.slot??s.slot_no, owner=s.owner??s.producer_role, key=b+'|'+slot, ps=s.proposals||[];
  const direct=s.mode==='direct', common=s.mode==='vote', canDirect=s.can_direct || (s.can_direct==null&&(d.role===owner||(d.role==='instinct'&&owner==='gemini')));
  const label=(names[b]||b)+' '+slot+'편 · '+(roles[owner]||owner)+(direct?' · 전담자 직접 선정':common?' · 공동 투표':'');
  const own=p=>p.mine||p.members?.some(m=>m.mine);
  const myProposal=ps.find(own);
  const myVote=ps.find(p=>p.vote_details?.some(v=>v.mine));
  const options=ps.filter(p=>!own(p));
  const chosen=s.result, draft=hub?.slots?.[key], decision=hub?.choices?.[key];
  const reasonArea=(fallback='')=>'<label>확정 사유<textarea name="'+esc(key+':reason')+'" rows="2" maxlength="10000">'+esc(decision?.reason||fallback)+'</textarea></label>';
  const hubOpt=draft&&!ps.length?'<option value="hub"'+(decision?.use_hub?' selected':'')+'>허브 보완(투표 없음): '+esc(draft.topic)+'</option>':'';
  const dayGuide=common&&b==='day_of_mylife'?'여행·나들이 장소를 구체적으로 적고, 방문 전 결정할 질문 하나(예약·대기·이동 등)를 제안하세요.':null;
  const guide=dayGuide??((d.date??'')>='2026-12-09' ? (productReview?comparisonEditorial:fixed?fixedEditorial:editorial)[b]?.[slot-1] : null);
  html+='<section class="radcard"><h4>'+esc(label)+'</h4>'+ (guide ? '<p class="radmuted">'+esc(guide)+'</p>' : '');
  if(common&&s.direction)html+='<p style="white-space:pre-wrap"><b>전담자가 받고 싶은 소재 범위: </b>'+esc(s.direction)+'</p>';
  if(d.can_configure_split&&common&&canDirect){
   const active=3-slot;
   html+='<details><summary>다음 회차 슬롯·후보 방향 설정</summary><form data-slot-action="layout" data-blog="'+esc(b)+'"><label>직접 선정 슬롯<select name="direct_slot"><option value="1"'+(active===1?' selected':'')+'>1편</option><option value="2"'+(active===2?' selected':'')+'>2편</option></select></label><label>공동 투표 후보 방향 (선택, 넓게)<textarea name="direction" rows="2" maxlength="240">'+esc(s.direction??'')+'</textarea></label><p class="radmuted">다른 슬롯은 공동 투표입니다. 새로 바꾸기 전까지 다음 회차에도 유지됩니다.</p>'+btn('다음 회차 설정 저장')+'</form></details>';
  }
  if(productReview&&b==='ckjin86')html+='<p class="radmuted">등록·투표·선정 공통: 단품 후기 대신 비슷한 제품을 같은 기준으로 비교해 누구에게 어느 쪽이 맞는지 제안하세요. 맞는 후보가 없으면 공석 사유를 남기세요.</p>';
  if(chosen)html+='<p><b>'+esc(chosen.topic??chosen.topics?.[0]??'공석')+'</b> · '+esc(chosen.ledger_id??'')+(chosen.method==='hub'?' · 허브 보완':'')+(chosen.reason?' · '+esc(chosen.reason):'')+'</p>';
  if(d.phase==='finalized'){
   const history=d.replacements?.[key]||[], latest=history[0];
   const record=x=>esc(x.topic)+' · '+esc(x.approved_by)+' · '+esc(new Date(x.approved_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))+' KST · '+esc(x.reason);
   if(latest)html+='<p><b>제작에 쓸 주제 · 운영자 승인 대체</b><br>'+record(latest)+'</p>'+
    (history.length>1?'<details><summary>이전 대체 기록 '+(history.length-1)+'건</summary><ul>'+history.slice(1).map(x=>'<li>'+record(x)+'</li>').join('')+'</ul></details>':'');
   if(d.role==='admin'&&!d.replacementError)html+='<details><summary>운영자 승인 대체 기록 추가</summary><form data-slot-action="replacement" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'"><p class="radmuted">기존 확정 결과와 투표는 그대로 보존합니다. 원장·예약과 대조한 뒤 기록하세요.</p><label>제작에 쓸 주제<input name="topic" required maxlength="300"></label><label>승인 사유·원장 근거<textarea name="reason" required maxlength="3000" rows="2"></textarea></label>'+btn('대체 기록 저장')+'</form></details>';
  }
  if(hub&&!ps.length){
   html+='<details><summary>허브 공석 보완 · '+esc(label)+(draft?' · 임시저장됨':'')+'</summary><form data-slot-action="hub_slot" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'"><label>보완 주제 한 건<input name="topic" required maxlength="300" value="'+esc(draft?.topic||'')+'"></label>'+
    '<label>선정 이유<textarea name="reason" required maxlength="10000" rows="2">'+esc(draft?.reason||'')+'</textarea></label><label>원장·발행 예정 중복 확인 근거<textarea name="review" required maxlength="10000" rows="2">'+esc(draft?.review||'')+'</textarea></label>'+btn('보완안 임시저장')+'</form></details>';
  }
  if(!ps.length)html+='<p class="radmuted">'+(direct?'직접 선정 주제 미등록':'등록된 후보 없음')+'</p>';
  else html+='<ul>'+ps.map(p=>'<li>'+esc(p.topic??p.topics?.[0])+(direct?' · 전담자 선정':' · '+esc(p.votes??0)+'표'+(p===myVote?' · 내 투표':'')+(own(p)?(p.mine?' · 본인 제안 · 투표 불가':' · 공동 제안 · 투표 불가'):''))+
    '<details><summary>제안 근거 및 투표 이유</summary>'+
    (p.members||[]).map(m=>'<p><b>'+esc(roles[m.role]||m.role)+'</b> · '+esc(m.reason)+'<br>이전 글 검토: '+esc(m.previous_review)+'</p>').join('')+
    (p.vote_details||[]).map(v=>'<p>'+esc(roles[v.role]||v.role)+' · '+esc(v.reason)+'</p>').join('')+'</details></li>').join('')+'</ul>';
  if(current&&direct&&canDirect&&d.phase==='registration'){
   const m=myProposal?.members?.find(x=>x.mine);
   html+='<details><summary>직접 선정 주제 등록</summary><form data-slot-action="direct" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'"><label>주제 한 건<input name="topic" required maxlength="300" value="'+esc(myProposal?.topic??'')+'"></label><label>왜 지금 이 주제인지<textarea name="reason" rows="2" required maxlength="10000">'+esc(m?.reason??'')+'</textarea></label><label>전체 원장·발행 예정 글 중복 확인<textarea name="review" rows="2" required maxlength="10000">'+esc(m?.previous_review??'')+'</textarea></label>'+btn('직접 선정 저장')+'</form></details>';
  }
  if(current&&!direct&&participant&&d.phase==='registration'){
   html+='<details><summary>후보 등록 · '+esc(label)+'</summary><form data-slot-action="propose" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'"><label>주제 한 건<input name="topic" required maxlength="300" value="'+esc(myProposal?.topic??myProposal?.topics?.[0]??'')+'"></label>'+t('reason','데이터 근거 및 중복 대조 결과')+t('review','이전 글 검토')+btn('후보 저장')+'</form></details>';
   if(!myProposal&&ps.length)html+='<details><summary>같은 후보에 의견 보태기</summary><form data-slot-action="join" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'">'+pick('proposal',ps)+t('reason','데이터 근거 및 중복 대조 결과')+t('review','이전 글 검토')+btn('의견 저장')+'</form></details>';
  }
  if(current&&!direct&&participant&&d.phase==='voting'&&!myVote&&options.length)html+='<form data-slot-action="vote" data-blog="'+esc(b)+'" data-slot="'+esc(slot)+'"><label>투표할 후보 '+pick('proposal',options)+'</label>'+t('reason','한 줄 투표 근거')+btn('이 슬롯에 투표')+'</form>';
  if(hub&&direct){
   final.push('<fieldset><legend>'+esc(label)+'</legend>'+(ps[0]?'<p>'+esc(ps[0].topic)+' · 전담자 선정 그대로 반영</p>':'<label>공석 처리<select name="'+esc(key)+'"><option value="">공석 유지</option>'+hubOpt+'</select></label>'+reasonArea(draft?.reason||'전담자 직접 선정 미등록'))+'</fieldset>');
  }else if(current&&editor&&direct&&d.phase==='awaiting_finalization'){
   final.push('<fieldset><legend>'+esc(label)+'</legend>'+(ps[0]?'<p>'+esc(ps[0].topic)+' · 전담자 선정 반영</p>':'<label>직접 선정 공석 사유 (선택)<textarea name="'+esc(key+':reason')+'" rows="2"></textarea></label>')+'</fieldset>');
  }
  if(hub&&!direct){
   const top=Math.max(0,...ps.map(p=>Number(p.votes||0)));
   const best=ps.filter(p=>Number(p.votes||0)===top);
   const selected=best.some(p=>String(p.id)===String(decision?.proposal_id))?decision.proposal_id:best.length===1?best[0].id:null;
   final.push('<fieldset><legend>'+esc(label)+'</legend><label>최다 득표 후보<select name="'+esc(key)+'"><option value="">선택 안 함</option>'+hubOpt+best.map(p=>'<option value="'+esc(p.id)+'"'+(String(p.id)===String(selected)?' selected':'')+'>'+esc(p.topic||p.topics?.[0])+' · '+esc(p.votes??0)+'표</option>').join('')+'</select></label>'+reasonArea(draft&&!ps.length?draft.reason:!ps.length?'공동투표 후보 없음':'')+'</fieldset>');
  }else if(current&&editor&&!direct&&d.phase==='awaiting_finalization'){
   const top=Math.max(0,...ps.map(p=>Number(p.votes||0)));
   const best=ps.filter(p=>Number(p.votes||0)===top);
   final.push('<fieldset><legend>'+esc(label)+'</legend>'+(fixed&&guide?'<p class="radmuted">'+esc(guide)+'</p>':'')+'<label>최다 득표 후보 <select name="'+esc(key)+'"><option value="">선택 안 함</option>'+best.map(p=>'<option value="'+esc(p.id)+'"'+(best.length===1?' selected':'')+'>'+esc(p.topic||p.topics?.[0])+' · '+esc(p.votes??0)+'표</option>').join('')+'</select></label><label>동률·0표·공석 사유<textarea name="'+esc(key+':reason')+'" rows="2"></textarea></label></fieldset>');
  }
  html+='</section>';
 }
 if(final.length)html+='<details><summary>'+(hub?'허브 확정안 / 편별 확정':'편별 확정')+'</summary><form data-slot-action="finalize">'+final.join('')+(hub?'<button type="submit" value="hub_choices">확정안 임시저장</button>':'')+(current&&d.phase==='awaiting_finalization'?btn('확정 저장'):'')+'</form></details>';
 return html;
}
window.RadarTopicSlots={render};
})();
