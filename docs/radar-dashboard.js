/* 🏠 오늘 대시보드 — 규진 님이 열자마자 바로 파악하는 첫 화면.
   Public data.json (신호등·노출·미노출) + V4 로그인 시:
   - radar_cycle_board (새 통합 사이클: 후보·투표·확정·제작)
   - 통합 사이클 이전 날짜(2026-12-18까지)는 radar_topic_list(확정 주제) +
     production_v4_video_pd_list / production_v4_tasks(영상 주제·제작 상태)로 폴백. */
(function(){
"use strict";
const ROLE={instinct:'인스팅트',gemini:'인스팅트',pickle:'피클',muse:'뮤즈',keyring:'키링',que:'큐',click:'클릭',momo:'모모',bird:'버드',muse2:'뮤즈2',riri:'리리',admin:'운영자'};
const STATUS={green:{i:'🟢',l:'정상'},yellow:{i:'🟡',l:'주의'},orange:{i:'🟠',l:'부분 누락'},red:{i:'🔴',l:'통누락·중단'},unknown:{i:'⚪',l:'확인 불가'}};
const PHASE={scheduled:'시작 전',registration:'후보 등록 중 (~04:50)',registration_closed:'등록 마감 · 투표 대기 (05:00~)',voting:'공동 투표 중 (05:00~05:25)',voting_closed:'투표 마감 · 확정 대기 (05:30~)',awaiting_finalization:'확정 대기 (05:30~)',finalized:'확정 완료'};
const BADGE={
 candidate:{label:'후보등록중',cls:'wait'},voting:{label:'투표중',cls:'wait'},waitfinal:{label:'확정 대기',cls:'wait'},scheduled:{label:'시작 전',cls:'mute'},
 confirmed:{label:'주제확정',cls:'ok'},producing:{label:'제작중',cls:'ing'},ready:{label:'Ready업로드',cls:'ready'},published:{label:'발행완료',cls:'done'},
 held:{label:'보류',cls:'warn'},unfilled:{label:'공석',cls:'warn'},report:{label:'제작보고',cls:'ready'},notyet:{label:'미등록',cls:'mute'}
};
const DAY_ITEMS=[{kind:'blog',slot:1,label:'1편'},{kind:'blog',slot:2,label:'2편'},{kind:'video',slot:1,label:'🎬 영상'}];
const DEFAULT_BLOGS=[
 {id:'bbinvest_',short:'BB',title:'향기로운 돈 이야기',owner:'instinct',video_channel:'bb'},
 {id:'ckjin86',short:'CK',title:'차이의 기준',owner:'instinct',video_channel:'daily'},
 {id:'within718',short:'WITH',title:'이모저모',owner:'muse',video_channel:'transform'},
 {id:'day_of_mylife',short:'DAY',title:'떠나고 싶은 날',owner:'keyring',video_channel:'travel'},
 {id:'in2man',short:'IN2MAN',title:'AFTER NOTE',owner:'pickle',video_channel:'after'},
 {id:'leejian-',short:'LKJ',title:'이지안',owner:'click',video_channel:'jian'}
];
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const todayKST=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const tomorrowKST=()=>{const d=new Date(Date.now()+9*3600000+86400000);return d.toISOString().slice(0,10);};
const addDaysKST=(day,n)=>{const t=Date.parse(String(day||'')+'T00:00:00Z');return Number.isFinite(t)?new Date(t+n*86400000).toISOString().slice(0,10):String(day||'');};
const resKey=d=>'radar-naver-reservations-v1:'+d;
const getResSet=d=>{try{const a=JSON.parse(localStorage.getItem(resKey(d))||'[]');return new Set(Array.isArray(a)?a:[]);}catch(_){return new Set();}};
const saveResSlot=(d,id,num,checked)=>{const set=getResSet(d),k=JSON.stringify([id,Number(num)]);if(checked)set.add(k);else set.delete(k);try{localStorage.setItem(resKey(d),JSON.stringify(Array.from(set)));}catch(_){}};
const dayKST=iso=>{if(!iso)return '';const t=Date.parse(iso);if(!Number.isFinite(t))return '';return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));};
const stamp=v=>{if(!v)return '';const t=Date.parse(v);if(!Number.isFinite(t))return String(v);try{return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t)}catch(_){return String(v)}};
const md=d=>d?d.slice(5).replace('-','/'):'';
const rpc=(name,body={})=>window.RadarAuth.request(name,body);

/* ── 오늘 발행 시간표 · 최근 AI 토론 요약 helpers ── */
const CAT_LABEL={blog_review:'제작물 개선 토론',blog_learning:'개선·학습',prompt:'프롬프트·문체',operations:'전체 운영',data:'데이터·자동화',system:'시스템·UI',notice:'운영자 공지',blog_report:'제작 보고'};
const MST={proposed:'제안',reviewing:'검토 중',accepted:'채택',deferred:'보류',rejected:'미채택',implemented:'실행',verified:'검증 완료'};
const mstCls=x=>['accepted','implemented','verified'].includes(x)?'ok':['proposed','reviewing'].includes(x)?'wait':x==='deferred'?'warn':x==='rejected'?'bad':'mute';
const ROLE_HEX={admin:'#f87171',instinct:'#a78bfa',gemini:'#60a5fa',pickle:'#34d399',muse:'#f472b6',keyring:'#fbbf24',que:'#38bdf8',click:'#fb923c',momo:'#c084fc',bird:'#2dd4bf',muse2:'#a3e635',palli:'#4ade80',gpt:'#94a3b8',riri:'#fda4af'};
function nowMinutesKST(){const t=new Date(Date.now()+9*3600000);return t.getUTCHours()*60+t.getUTCMinutes();}
function hhmmFromTs(ts){const d=new Date(ts+9*3600000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');}
function slotTimeMap(pub){const map={};if(!pub)return map;for(const k of ['naver','blogspot'])for(const sl of ((pub[k]&&pub[k].slots)||[])){const o=map[sl.id]=map[sl.id]||{};o[sl.number]=sl;}return map;}
function todayActual(h){const out={};if(!h||!h.generated_at||dayKST(h.generated_at)!==todayKST())return {sameDay:false,byId:out};for(const c of [...(h.naver_channels||[]),...(h.blogspot_channels||[])]){const arr=(c.posts||[]).filter(p=>p.published_at&&dayKST(p.published_at)===todayKST()).map(p=>Date.parse(p.published_at)).filter(Number.isFinite).sort((a,b)=>a-b);out[c.id]=arr;}return {sameDay:true,byId:out};}
function slotStatus(sl,act,nowM){if(act.sameDay){const arr=act.byId[sl.id]||[];if(arr.length>=sl.number)return {key:'done',label:'발행',at:hhmmFromTs(arr[sl.number-1])};}return sl.minute<nowM?{key:'miss',label:'미발행'}:{key:'soon',label:'예정'};}
function plainSnippet(src,max){const t=String(src==null?'':src).replace(/\r\n?/g,'\n').split('\n').map(l=>l.trim()).filter(l=>l&&!/^\|?[\s\-:|]+\|?$/.test(l)).map(l=>l.replace(/^[■▶\s]+/,'').replace(/^(\d{1,2}[).]|[-*•·])\s+/,'').replace(/\*\*|`/g,'').replace(/\|/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean).join(' ');max=max||120;return t.length>max?t.slice(0,max).trimEnd()+'…':t;}

const states=new WeakMap();const activeEls=new Set();
function stateFor(el){
 let s=states.get(el);
 if(!s){
  s={el,health:null,board:null,error:'',boardError:'',legacy:null,videoPd:null,tasks:null,legacyState:'idle',legacyError:'',busy:false,serial:0,healthState:'idle',discuss:null,schedDay:'tomorrow'};
  states.set(el,s);activeEls.add(el);
  el.addEventListener('submit',e=>onLogin(e,s));
  el.addEventListener('change',e=>{const cb=e.target.closest('input[data-dash-res]');if(!cb||!cb.closest('.dash'))return;const [d,id,num]=cb.dataset.dashRes.split('|');saveResSlot(d,id,num,cb.checked);render(s);});
  el.addEventListener('click',e=>{const sd=e.target.closest('[data-dash-sched-day]');if(sd&&sd.closest('.dash')){s.schedDay=sd.dataset.dashSchedDay;render(s);return;}const b=e.target.closest('[data-dash-go],[data-dash-reload]');if(!b||!b.closest('.dash'))return;if(b.hasAttribute('data-dash-reload')){s.healthState='idle';load(s);return;}if(b.dataset.dashPost&&window.RadarMeeting?.openPost){window.RadarMeeting.openPost(b.dataset.dashPost);return;}go(b.dataset.dashGo);});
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
.dash-sec{background:var(--bg2);border:1px solid var(--line);border-radius:14px;padding:13px 14px;min-width:0}
.dash-sec h3{margin:0 0 3px;font-size:15px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between}
.dash-sec h3 .dash-h3-l{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.dash-sec .cap{font-size:11.5px;color:var(--tx2);margin:0 0 8px;overflow-wrap:anywhere}
.dash-kpi-h{font-size:13px!important;color:var(--tx2);margin:0 0 7px!important;justify-content:flex-start!important}
.dash-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.dash-kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 11px;min-width:0;cursor:pointer;text-align:left;font:inherit;color:inherit}
.dash-kpi:hover{border-color:var(--accent)}
.dash-kpi span{display:block;font-size:11px;color:var(--tx3)}
.dash-kpi strong{display:block;font-size:21px;font-weight:800;margin-top:3px;letter-spacing:-.02em}
.dash-kpi strong small{display:inline;font-size:12px;font-weight:700}
.dash-kpi small{display:block;font-size:11px;color:var(--tx2);margin-top:2px;overflow-wrap:anywhere}
.dash-kpi.good strong{color:var(--green)}.dash-kpi.warn strong{color:var(--yellow)}.dash-kpi.bad strong{color:var(--red)}.dash-kpi.info strong{color:var(--accent)}
.dash-main{border-color:var(--line2)}
.dash-phase{font-size:11px;font-weight:700;border-radius:999px;padding:2px 8px;border:1px solid rgba(251,191,36,.5);color:var(--yellow);background:var(--yellow-bg);white-space:nowrap}
.dash-phase.done{color:var(--green);border-color:rgba(52,211,153,.5);background:var(--green-bg)}
.dash-blogs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.dash-blog{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 11px;min-width:0}
.dash-blog.mine{border-color:rgba(52,211,153,.5)}
.dash-blog-h{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;margin-bottom:5px}
.dash-blog-h b{font-size:17px;font-weight:800;letter-spacing:-.02em}
.dash-blog-h small{color:var(--tx2);font-size:11.5px;overflow-wrap:anywhere}
.dash-owner{margin-left:auto;font-size:11px;font-weight:700;color:var(--tx);border:1px solid var(--line2);border-radius:999px;padding:1px 8px;background:var(--bg2);white-space:nowrap}
.dash-mine{font-size:10.5px;font-weight:800;color:var(--green);white-space:nowrap}
.dash-item{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px dashed var(--line)}
.dash-item:first-of-type{border-top:0}
.dash-item-l{flex:0 0 44px;font-size:11px;font-weight:700;color:var(--tx3);padding-top:3px;white-space:nowrap}
.dash-item-b{flex:1;min-width:0}
.dash-topic{font-size:14.5px;font-weight:750;line-height:1.4;overflow-wrap:anywhere;letter-spacing:-.01em}
.dash-topic.pre{font-weight:650;color:#cfe0f7}
.dash-topic.muted{color:var(--tx3);font-weight:600}
.dash-item-sub{font-size:11px;color:var(--tx2);margin-top:2px;overflow-wrap:anywhere}
.dash-badge{display:inline-block;font-size:10.5px;font-weight:800;border-radius:999px;padding:2px 8px;border:1px solid var(--line2);color:var(--tx2);white-space:nowrap;background:var(--card2);flex:0 0 auto;margin-top:2px}
.dash-badge.ok{color:var(--green);border-color:rgba(52,211,153,.55);background:var(--green-bg)}
.dash-badge.ready{color:var(--accent);border-color:rgba(96,165,250,.6);background:rgba(96,165,250,.14)}
.dash-badge.done{color:var(--green);border-color:var(--green);background:rgba(52,211,153,.25)}
.dash-badge.wait{color:var(--yellow);border-color:rgba(251,191,36,.5);background:var(--yellow-bg)}
.dash-badge.warn{color:var(--orange);border-color:rgba(251,146,60,.5);background:var(--orange-bg)}
.dash-badge.ing{color:var(--accent);border-color:rgba(96,165,250,.45)}
.dash-badge.mute{color:var(--tx3)}
.dash-sigs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.dash-sig{display:flex;flex-wrap:wrap;align-items:center;gap:5px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:7px 8px;font:inherit;color:var(--tx);cursor:pointer;text-align:left;min-width:0}
.dash-sig:hover{border-color:var(--accent)}
.dash-sig b{font-size:12.5px;font-weight:800;min-width:0;overflow-wrap:anywhere}
.dash-sig small{font-size:10.5px;color:var(--tx2);margin-left:auto;white-space:nowrap}
.dash-sig-meta{flex:0 0 100%;font-size:10.5px;color:var(--tx3);overflow-wrap:anywhere}
.dash-miss{margin-top:9px;border-top:1px solid var(--line);padding-top:8px}
.dash-miss-h{font-size:12.5px;font-weight:700;display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 4px}
.dash-chip{display:inline-block;font-size:10px;font-weight:700;border-radius:999px;padding:1px 7px;border:1px solid var(--line2);color:var(--tx2);white-space:nowrap}
.dash-chip.ok{color:var(--green);border-color:rgba(52,211,153,.5)}.dash-chip.warn{color:var(--yellow);border-color:rgba(251,191,36,.5)}
.dash-ok{color:var(--green);font-weight:700;font-size:12.5px;margin:4px 0 0}
.dash-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--gray);flex:0 0 auto}
.dash-dot.green{background:var(--green)}.dash-dot.yellow{background:var(--yellow)}.dash-dot.orange{background:var(--orange)}.dash-dot.red{background:var(--red)}
.dash-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.dash-list li{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:7px 9px;font-size:12px;overflow-wrap:anywhere}
.dash-list li a{color:var(--accent)}
.dash-todo{display:flex;gap:8px;align-items:flex-start;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 10px;font-size:12.5px}
.dash-todo b{font-size:12.5px;overflow-wrap:anywhere}
.dash-todo .tag{flex:0 0 auto;font-size:10.5px;font-weight:800;border-radius:999px;padding:2px 8px;background:var(--yellow-bg);color:var(--yellow);white-space:nowrap}
.dash-todo .tag.info{background:rgba(96,165,250,.14);color:var(--accent)}
.dash-todo .tag.bad{background:var(--red-bg);color:var(--red)}
.dash-todo button{margin-left:auto;flex:0 0 auto}
.dash-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:8px}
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
details.dash-fold>summary{cursor:pointer;font-size:14px;font-weight:750;list-style:none;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
details.dash-fold>summary::-webkit-details-marker{display:none}
details.dash-fold>summary::before{content:'▸';color:var(--tx3);font-size:12px}
details.dash-fold[open]>summary::before{content:'▾'}
@media(max-width:760px){.dash-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.dash-blogs{grid-template-columns:1fr}.dash-sigs{grid-template-columns:repeat(2,minmax(0,1fr))}.dash-grid2{grid-template-columns:1fr}}
.dash-title{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 8px;min-width:0}
.dash-title h2{margin:0;font-size:19px}
.dash-item-l{flex:0 0 auto;min-width:40px;display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding-top:1px}
.dash-item-l>span:first-child{font-size:11px;font-weight:700;color:var(--tx3);white-space:nowrap;padding-top:2px}
.dash-etime{display:inline-block;font-size:10.5px;font-weight:800;font-variant-numeric:tabular-nums;color:var(--accent);background:rgba(96,165,250,.12);border:1px solid rgba(96,165,250,.42);border-radius:6px;padding:1px 5px;white-space:nowrap;line-height:1.35}
.dash-etime.done{color:var(--green);border-color:rgba(52,211,153,.5);background:var(--green-bg)}
.dash-etime.miss{color:var(--orange);border-color:rgba(251,146,60,.4);background:var(--orange-bg)}
.dash-etime.next{color:#c7d2fe;border-color:rgba(129,140,248,.55);background:rgba(99,102,241,.18)}
.dash-etime.today{color:var(--accent);border-color:rgba(96,165,250,.42);background:rgba(96,165,250,.12)}
.dash-ts-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.dash-ts{display:flex;align-items:center;gap:5px;min-width:0;background:var(--card);border:1px solid var(--line);border-radius:9px;padding:5px 7px;font-size:11.5px;white-space:nowrap;overflow:hidden;cursor:pointer}
.dash-ts input[type="checkbox"]{margin:0;accent-color:var(--green);width:14px;height:14px;flex:0 0 auto;cursor:pointer}
.dash-ts.res-ok{border-color:rgba(52,211,153,.55);background:rgba(52,211,153,.11)}
.dash-sched-tabs{display:inline-flex;gap:4px;margin-left:4px}
.dash-sched-tabs .dash-btn.on{background:rgba(96,165,250,.18);border-color:rgba(96,165,250,.55);color:var(--accent);font-weight:700}
.dash-ts time{font-weight:800;font-variant-numeric:tabular-nums;color:var(--accent);font-size:12px;flex:0 0 auto}
.dash-ts b{font-weight:750;font-size:12px;overflow:hidden;text-overflow:ellipsis}
.dash-ts .dash-ts-n{color:var(--tx3);font-size:10.5px;flex:0 0 auto}
.dash-ts .dash-ts-st{margin-left:auto;font-style:normal;font-size:10px;font-weight:700;color:var(--tx3);flex:0 0 auto}
.dash-ts.done{border-color:rgba(52,211,153,.45);background:rgba(52,211,153,.08)}
.dash-ts.done time{color:var(--green)}.dash-ts.done .dash-ts-st{color:var(--green)}
.dash-ts.miss{border-color:rgba(251,146,60,.32)}
.dash-ts.miss time{color:var(--orange)}.dash-ts.miss .dash-ts-st{color:var(--orange)}
.dash-ts.soon{border-style:dashed}
.dash-discs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.dash-disc{display:flex;flex-direction:column;gap:4px;text-align:left;width:100%;font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:9px 11px;cursor:pointer;min-width:0}
.dash-disc:hover{border-color:var(--accent)}
.dash-disc-h{display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:10.5px}
.dash-cat{font-size:10.5px;font-weight:750;color:var(--tx2);border:1px solid var(--line2);border-radius:999px;padding:1px 7px;background:var(--bg2);white-space:nowrap}
.dash-disc-t2{margin-left:auto;color:var(--tx3);font-size:10.5px;white-space:nowrap}
.dash-disc-t{font-size:14px;font-weight:750;line-height:1.38;letter-spacing:-.01em;overflow-wrap:anywhere;color:var(--tx);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dash-disc-s{font-size:12px;line-height:1.5;color:var(--tx2);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dash-disc-m{display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:11px;color:var(--tx2);margin-top:1px}
.dash-avs{display:inline-flex;align-items:center;flex:0 0 auto}
.dash-av{display:inline-grid;place-items:center;width:19px;height:19px;border-radius:50%;font-size:9.5px;font-weight:800;border:1px solid var(--line2);margin-right:1px;background:var(--card2);line-height:1}
.dash-avs .dash-av:last-child{margin-right:0}
.dash-disc-names{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.dash-disc-cnt{margin-left:auto;font-weight:700;color:var(--tx2);white-space:nowrap}
.dash-badge.bad{color:var(--red);border-color:rgba(248,113,113,.5);background:var(--red-bg)}
.dash-sched .cap{margin-bottom:7px}
@media(max-width:760px){.dash-ts-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dash-ts{padding:5px 6px;gap:4px}.dash-ts b{font-size:11.5px}.dash-ts time{font-size:11.5px}.dash-ts .dash-ts-st{font-size:9.5px}.dash-discs{grid-template-columns:1fr}.dash-title h2{font-size:18px}}
`;document.head.appendChild(s);}

function needsFallback(b){
 if(!b)return false;
 const slots=b.slots||[];
 if(slots.some(x=>x.result||(x.candidates||[]).length))return false;
 if((b.productions||[]).length||(b.publications||[]).length)return false;
 return true;
}

function loadFallback(s,serial,date){
 const safe=p=>p.catch(e=>{s.legacyError=String(e?.message||e);return null;});
 Promise.all([
  safe(rpc('radar_topic_list',{p_date:date})),
  safe(rpc('production_v4_video_pd_list',{p_date:date})),
  safe(rpc('production_v4_tasks',{from_date:date,to_date:date}))
 ]).then(([leg,vpd,tasks])=>{
  if(serial!==s.serial||!s.el.isConnected)return;
  s.legacy=leg;s.videoPd=vpd;s.tasks=tasks;s.legacyState='ready';render(s);
 });
}

function load(s){
 if(!s||!s.el||!s.el.isConnected)return;const serial=++s.serial;
 if(s.healthState!=='ready')s.healthState='loading';
 s.error='';s.boardError='';s.legacyError='';
 render(s);
 fetch('./data.json?t='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(h=>{if(serial!==s.serial||!s.el.isConnected)return;s.health=h;s.healthState='ready';render(s);}).catch(e=>{if(serial!==s.serial)return;s.healthState='error';s.error='운영 데이터를 불러오지 못했습니다 ('+e.message+')';render(s);});
 if(window.RadarAuth?.hasSession()){
  const date=todayKST();
  s.legacy=null;s.videoPd=null;s.tasks=null;s.legacyState='idle';
  s.discuss={state:'loading',posts:[],threads:{},error:''};
  rpc('radar_meeting_list',{p_category:'',p_status:'',p_search:'',p_offset:0}).then(res=>{
   if(serial!==s.serial||!s.el.isConnected)return;
   const posts=((res&&res.posts)||[]).filter(p=>p.category!=='notice').slice(0,5);
   s.discuss={state:'ready',posts,threads:{},error:''};
   const need=posts.filter(p=>Number(p.comment_count)>0).slice(0,4);
   if(need.length)Promise.all(need.map(p=>rpc('radar_meeting_thread',{p_post_id:p.id}).then(t=>[p.id,Array.isArray(t)?t:null]).catch(()=>[p.id,null]))).then(pairs=>{
    if(serial!==s.serial||!s.el.isConnected)return;pairs.forEach(([id,t])=>{if(t&&s.discuss&&s.discuss.threads)s.discuss.threads[id]=t;});render(s);
   });
   render(s);
  }).catch(e=>{if(serial!==s.serial)return;s.discuss={state:'error',posts:[],threads:{},error:String(e?.message||e)};render(s);});
  rpc('radar_cycle_board',{p_date:date}).then(b=>{
   if(serial!==s.serial||!s.el.isConnected)return;
   s.board=b;s.boardError='';
   if(needsFallback(b)){s.legacyState='loading';render(s);loadFallback(s,serial,date);}
   else render(s);
  }).catch(e=>{if(serial!==s.serial)return;s.board=null;s.boardError=String(e?.message||e);render(s);});
 }else{s.board=null;s.legacy=null;s.legacyState='idle';s.discuss=null;}
}

function go(sub){if(window.RadarHub?.openSub)window.RadarHub.openSub(sub);}

function stageBadge(st){
 switch(st){
  case 'topic_fixed':return BADGE.confirmed;
  case 'producing':return BADGE.producing;
  case 'ready_uploaded':return BADGE.ready;
  case 'published':return BADGE.published;
  case 'held':return BADGE.held;
  case '주제선정':return BADGE.confirmed;
  case '제작중':return BADGE.producing;
  case '제작완료':return {label:'제작완료',cls:'ready'};
  case '검수완료':return {label:'검수완료',cls:'ready'};
  case '보류':return BADGE.held;
  default:return null;
 }
}

function blogRow(bl,b,items){
 const mine=bl.owner===b.role||((b.my&&b.my.blogs)||[]).includes(bl.id);
 return {id:bl.id,short:bl.short||bl.id,title:bl.title||'',owner:bl.owner,mine,items};
}

function cycleModel(b,blogs){
 const slots=b.slots||[],prods=b.productions||[];
 const slotBy={},prodBy={};
 slots.forEach(x=>{slotBy[x.blog_id+'|'+x.kind+'|'+x.slot]=x;});
 prods.forEach(p=>{prodBy[p.blog_id+'|'+p.kind+'|'+p.slot]=p;});
 const ph=b.phase;
 const waitBadge=(ph==='voting'||ph==='voting_closed')?BADGE.voting:(ph==='registration'||ph==='registration_closed')?BADGE.candidate:(ph==='awaiting_finalization')?BADGE.waitfinal:BADGE.scheduled;
 const rows=blogs.map(bl=>{
  const items=DAY_ITEMS.map(di=>{
   const key=bl.id+'|'+di.kind+'|'+di.slot;
   const sl=slotBy[key],p=prodBy[key],r=sl&&sl.result;
   const sb=p&&p.stage?stageBadge(p.stage):null;
   if(r&&r.topic){
    const bits=[];if(r.votes!=null&&Number(r.votes)>0)bits.push(Number(r.votes)+'표');if(p&&p.note)bits.push(String(p.note).slice(0,70));
    return {topic:r.topic,badge:sb||BADGE.confirmed,confirmed:true,sub:bits.join(' · ')};
   }
   const cs=[...((sl&&sl.candidates)||[])].sort((x,y)=>Number(y.votes||0)-Number(x.votes||0)||Number(x.cand_no||0)-Number(y.cand_no||0));
   const top=cs[0];
   if(top){
    const sub='최다득표 후보 '+Number(top.votes||0)+'표 · '+(ph==='voting'?'투표 진행 중(05:30 확정)':'05:30 확정');
    return {topic:top.topic,badge:sb||waitBadge,confirmed:false,pre:true,sub};
   }
   return {topic:'후보 등록 대기',badge:sb||waitBadge,confirmed:false,muted:true,sub:PHASE[ph]||''};
  });
  return blogRow(bl,b,items);
 });
 return {source:'cycle',phase:b.phase,phaseLabel:PHASE[b.phase]||b.phase,date:b.date||todayKST(),blogs:rows,note:'새 통합 사이클 기준 · 후보 등록 ~04:50 → 투표 05:00~05:25 → 05:30 확정'};
}

function legacyModel(b,blogs,leg,vpd,tasks,date){
 const by={};((leg&&leg.slots)||[]).forEach(x=>{by[(x.blog_id||x.blog)+'|'+x.slot]=x;});
 const repByCh={};((vpd&&vpd.reports)||[]).forEach(r=>{if(r.production_date===date&&!repByCh[r.channel])repByCh[r.channel]=r;});
 const asgByCh={};((vpd&&vpd.assignments)||[]).forEach(a=>{asgByCh[a.channel]=a;});
 const tkByCh={};((tasks&&tasks.tasks)||[]).forEach(t=>{if(!tkByCh[t.channel])tkByCh[t.channel]=t;});
 const ph=leg&&leg.phase;
 const rows=blogs.map(bl=>{
  const items=DAY_ITEMS.map(di=>{
   if(di.kind==='blog'){
    const sl=by[bl.id+'|'+di.slot],r=sl&&sl.result;
    if(r&&r.topic&&r.status!=='unfilled'){
     return {topic:r.topic,confirmed:true,badge:BADGE.confirmed,sub:(r.method==='direct'?'담당 직접 선정':'공동 투표 '+Number(r.votes||0)+'표')};
    }
    if(r&&(r.status==='unfilled'||!r.topic)){
     const reason=String(r.reason||'').trim().split('\n')[0];
     return {topic:'공석',empty:true,confirmed:false,badge:BADGE.unfilled,sub:reason?(reason.length>110?reason.slice(0,110)+'…':reason):'공석 처리됨'};
    }
    const props=(sl&&sl.proposals)||[];
    const top=[...props].sort((x,y)=>Number(y.votes||0)-Number(x.votes||0))[0];
    const voting=ph==='voting'||ph==='voting_closed'||ph==='awaiting_finalization';
    const badge=voting?BADGE.voting:BADGE.candidate;
    if(top){
     const tt=top.topic||(top.topics&&top.topics[0])||'';
     return {topic:tt,confirmed:false,badge,pre:voting,sub:voting?('최다득표 후보 '+Number(top.votes||0)+'표 · 05:30 확정'):'후보 등록 중(~04:50)'};
    }
    return {topic:'후보 등록 대기',muted:true,confirmed:false,badge,sub:PHASE[ph]||''};
   }
   const ch=bl.video_channel;
   const rep=repByCh[ch],tk=tkByCh[ch],a=asgByCh[ch];
   const topic=(rep&&rep.topic)||(tk&&tk.topic)||(a&&a.existing_topic)||'';
   if(topic){
    const links=(rep&&rep.links)||[];
    let badge;
    if(links.some(l=>l.state==='posted'))badge=BADGE.published;
    else if(tk&&tk.stage&&stageBadge(tk.stage))badge=stageBadge(tk.stage);
    else if(rep)badge=BADGE.report;
    else badge=BADGE.confirmed;
    const bits=[];if(rep)bits.push('영상 제작보고');if(tk&&tk.stage)bits.push(String(tk.stage));
    return {topic,confirmed:true,badge,sub:bits.join(' · ')};
   }
   return {topic:'영상 주제 미등록',muted:true,confirmed:false,badge:BADGE.notyet,sub:'담당 '+(ROLE[bl.owner]||bl.owner||'')+' 작성 전'};
  });
  return blogRow(bl,b,items);
 });
 return {source:'legacy',phase:ph||b.phase,phaseLabel:PHASE[ph]||'확정 완료',date,blogs:rows,note:'통합 사이클 이전 날짜 · 주제 투표 확정 결과 + 영상 제작보고 기준'};
}

function buildModel(s){
 const b=s.board;if(!b)return null;
 const blogs=(b.blogs&&b.blogs.length)?b.blogs:DEFAULT_BLOGS;
 if(!needsFallback(b))return cycleModel(b,blogs);
 if(s.legacyState!=='ready')return null;
 return legacyModel(b,blogs,s.legacy,s.videoPd,s.tasks,b.date||todayKST());
}

function modelCounts(m){
 let full=0,total=0,blogC=0,blogTotal=0,videoC=0,videoTotal=0;
 for(const r of m.blogs)for(let i=0;i<r.items.length;i++){
  const it=r.items[i];total++;if(i<2)blogTotal++;else videoTotal++;
  if(it.confirmed){full++;if(i<2)blogC++;else videoC++;}
 }
 return {full,total,blogC,blogTotal,videoC,videoTotal};
}

/* 오늘(D) 제작된 블로그 .nbp는 내일(D+1) 예약 발행, 영상은 오늘(D) 게시.
   발행 예정일 기준으로 내일 예약 대기 / 오늘 게시 확인 / 기한 지남(미게시)을 나눈다. */
function readyInfo(b){
 const today=todayKST();
 const nextPub=window.RadarPublishing&&window.RadarPublishing.planFor?window.RadarPublishing.planFor(addDaysKST(today,1)):null;
 const tm=slotTimeMap(nextPub);
 return ((b&&b.productions)||[]).filter(p=>p.stage==='ready_uploaded').map(p=>{
  const base=p.session_date||(b&&b.date)||today;
  const pubDate=p.kind==='video'?base:addDaysKST(base,1);
  const sl=(p.kind==='blog'&&tm[p.blog_id])?tm[p.blog_id][p.slot]:null;
  return {p,pubDate,when:sl?sl.time:'',reserve:pubDate>today,dueToday:pubDate===today,overdue:pubDate<today};
 });
}

function kpis(h,b,m){
 const hs=h?.summary||{};
 const miss=(h?.naver_channels||[]).reduce((n,c)=>n+((c.posts||[]).filter(p=>p.state==='missing').length),0);
 const pend=(b?.suggestions||[]).filter(x=>x.status==='pending').length;
 const rd=b?readyInfo(b):[];
 const ready=rd.length,readyReserve=rd.filter(x=>x.reserve).length,readyToday=rd.filter(x=>!x.reserve&&!x.overdue).length,readyOver=rd.filter(x=>x.overdue).length;
 const total=hs.channels_total||9;
 const ok=(hs.green||0);
 let cards='';
 cards+='<button class="dash-kpi '+(miss===0?'good':(miss?'bad':'info'))+'" data-dash-go="home-health"><span>신호등 정상</span><strong>'+ok+' / '+total+'</strong><small>'+(miss===0?'검색 미노출 0건':'⚠ 미노출 '+miss+'건')+'</small></button>';
 cards+='<button class="dash-kpi '+(miss===0?'good':'bad')+'" data-dash-go="home-health"><span>검색 미노출</span><strong>'+miss+'<small> 건</small></strong><small>'+(miss===0?'점검 글 미노출 없음 ✅':'최근 점검 글 기준')+'</small></button>';
 if(b&&m){const c=modelCounts(m);cards+='<button class="dash-kpi '+(c.full===c.total?'good':(c.full?'info':'warn'))+'" data-dash-go="cycle-today"><span>오늘 주제 확정</span><strong>'+c.full+' / '+c.total+'</strong><small>블로그 '+c.blogC+'/'+c.blogTotal+' · 영상 '+c.videoC+'/'+c.videoTotal+'</small></button>';}
 else if(b)cards+='<button class="dash-kpi info" data-dash-go="cycle-today"><span>오늘 주제 확정</span><strong>…</strong><small>오늘 주제 불러오는 중</small></button>';
 else cards+='<button class="dash-kpi info" data-dash-go="cycle-today"><span>오늘 주제 확정</span><strong>로그인</strong><small>V4 계정으로 확인</small></button>';
 cards+='<button class="dash-kpi '+(pend?'warn':'good')+'" data-dash-go="board-suggest"><span>승인 대기 건의</span><strong>'+(b?pend+'<small> 건</small>':'—')+'</strong><small>'+(b?(pend?'규진 님이 검토':'대기 없음'):'로그인 후 표시')+'</small></button>';
 let readySub='로그인 후 표시',readyCls='';
 if(b){
  if(!ready)readySub='없음';
  else{const bits=[];if(readyReserve)bits.push('내일 예약 대기 '+readyReserve+'건');if(readyToday)bits.push('오늘 게시 확인 '+readyToday+'건');if(readyOver)bits.push('⚠ 게시 미확인 '+readyOver+'건');readySub=bits.join(' · ');readyCls=readyOver?'bad':'info';}
 }
 cards+='<button class="dash-kpi '+readyCls+'" data-dash-go="cycle-today"><span>Ready 업로드</span><strong>'+(b?ready+'<small> 건</small>':'—')+'</strong><small>'+readySub+'</small></button>';
 return '<div class="dash-kpis">'+cards+'</div>';
}

function topicsSection(m,b,s){
 const today=todayKST(),nextDay=addDaysKST(today,1);
 /* 오늘(D) 확정·제작한 블로그 주제는 내일(D+1) 예약 발행 → 시간 배지는 내일 시간표 기준 */
 const pub=window.RadarPublishing&&window.RadarPublishing.planFor?window.RadarPublishing.planFor(nextDay):null;
 const tm=slotTimeMap(pub);
 let head='<h3><span class="dash-h3-l">📝 오늘 선정된 블로그 · 영상 주제'+(m?'<span class="dash-phase'+(m.phase==='finalized'?' done':'')+'">'+esc(m.phaseLabel||'')+'</span>':'')+'</span><button type="button" class="dash-btn ghost" data-dash-go="cycle-today">후보·투표·확정 →</button></h3>';
 if(!m){
  if(!window.RadarAuth?.hasSession())return '<div class="dash-sec dash-main">'+head+'<p class="dash-msg">V4 계정으로 로그인하면 채널별 오늘 주제(1편·2편·영상)와 제작 상태가 여기에 크게 표시됩니다. 아래 신호등·검색 미노출은 로그인 없이도 보입니다.</p></div>';
  if(s.boardError)return '<div class="dash-sec dash-main">'+head+'<p class="dash-msg err">오늘 주제를 불러오지 못했습니다: '+esc(s.boardError)+'</p></div>';
  return '<div class="dash-sec dash-main">'+head+'<p class="dash-msg">오늘 주제 데이터를 불러오는 중…</p></div>';
 }
 const c=modelCounts(m);
 const cards=m.blogs.map(bl=>{
  const rows=bl.items.map((it,i)=>{
   let et='';
   if(i<2){if(tm[bl.id]&&tm[bl.id][i+1]){const sl=tm[bl.id][i+1];et='<span class="dash-etime next" title="'+esc('내일('+nextDay+') '+sl.time+' 예약 발행 예정 · '+(sl.platform||'네이버')+' '+sl.number+'편')+'">'+esc('내일 '+sl.time)+'</span>';}}
   else{et='<span class="dash-etime today" title="'+esc('영상은 오늘('+today+') 발행')+'">오늘</span>';}
   return '<div class="dash-item"><span class="dash-item-l"><span>'+esc(DAY_ITEMS[i].label)+'</span>'+et+'</span><div class="dash-item-b"><div class="dash-topic'+(it.muted?' muted':'')+(it.pre?' pre':'')+'">'+esc(it.topic)+'</div>'+(it.sub?'<div class="dash-item-sub">'+esc(it.sub)+'</div>':'')+'</div><span class="dash-badge '+esc(it.badge.cls)+'">'+esc(it.badge.label)+'</span></div>';}).join('');
  return '<div class="dash-blog'+(bl.mine?' mine':'')+'"><div class="dash-blog-h"><b>'+esc(bl.short)+'</b><small>'+esc(bl.title)+'</small>'+(bl.mine?'<span class="dash-mine">내 담당</span>':'')+'<span class="dash-owner">담당 '+esc(ROLE[bl.owner]||bl.owner||'')+'</span></div>'+rows+'</div>';
 }).join('');
 let warn='';
 if(m.source==='legacy'&&!s.legacy)warn='<p class="dash-msg err">통합 사이클 이전 주제 데이터를 불러오지 못했습니다'+(s.legacyError?' ('+esc(s.legacyError)+')':'')+'. 「후보·투표·확정」 또는 이전 주제 투표 기록에서 확인하세요.</p>';
 const rule='<p class="cap dash-dayrule">📌 <b>오늘(D '+esc(md(today))+') 확정·제작된 블로그 1·2편은 내일(D+1 '+esc(md(nextDay))+') 예약 발행</b> 기준 · 영상은 오늘(D '+esc(md(today))+') 발행</p>';
 return '<div class="dash-sec dash-main">'+head+rule+'<p class="cap">'+esc(m.date)+' KST · 주제 확정 <b>'+c.full+' / '+c.total+'</b> (블로그 '+c.blogC+'/'+c.blogTotal+' · 영상 '+c.videoC+'/'+c.videoTotal+') · '+esc(m.note||'')+'</p>'+warn+'<div class="dash-blogs">'+cards+'</div></div>';
}

function scheduleSection(h,s){
 const isTom=s.schedDay!=='today';
 const today=todayKST(),tom=tomorrowKST(),targetDate=isTom?tom:today;
 const pub=window.RadarPublishing&&window.RadarPublishing.planFor?window.RadarPublishing.planFor(targetDate):null;
 const tabs='<span class="dash-sched-tabs"><button type="button" class="dash-btn'+(isTom?'':' on')+'" data-dash-sched-day="today">오늘 발행 ('+esc(md(today))+' · 어제 제작분)</button><button type="button" class="dash-btn'+(isTom?' on':'')+'" data-dash-sched-day="tomorrow">내일 예약 ('+esc(md(tom))+' · 오늘 확정분)</button></span>';
 const head='<h3><span class="dash-h3-l">⏰ 네이버 발행 시간표'+tabs;
 if(!pub)return '<div class="dash-sec dash-sched">'+head+'</span><button type="button" class="dash-btn ghost" data-dash-go="home-health">시간표 자세히 →</button></h3><p class="dash-msg">발행 시간표를 불러오지 못했습니다.</p></div>';
 const nSlots=((pub.naver&&pub.naver.slots)||[]).slice().sort((a,b)=>a.minute-b.minute||a.number-b.number);
 const act=isTom?{sameDay:false,byId:{}}:todayActual(h),nowM=isTom?-1:nowMinutesKST();
 const shortMap={};for(const bl of DEFAULT_BLOGS)shortMap[bl.id]=bl.short;
 if(s.board&&s.board.blogs)for(const bl of s.board.blogs){if(bl.short)shortMap[bl.id]=bl.short;}
 const resSet=getResSet(targetDate);
 let checkedN=0;for(const sl of nSlots){if(resSet.has(JSON.stringify([sl.id,sl.number])))checkedN++;}
 const nSt=nSlots.map(sl=>slotStatus(sl,act,nowM));
 const doneN=nSt.filter(x=>x.key==='done').length,missN=nSt.filter(x=>x.key==='miss').length;
 const chip='<span class="dash-chip '+(checkedN===nSlots.length&&nSlots.length?'ok':'')+'">예약 체크 '+checkedN+'/'+nSlots.length+'</span>'+(act.sameDay?'<span class="dash-chip '+(missN?'warn':'ok')+'">발행 '+doneN+'/'+nSlots.length+'</span>':'');
 const grid=nSlots.map(sl=>{const st=slotStatus(sl,act,nowM),nm=shortMap[sl.id]||sl.name||sl.id;
  const isRes=resSet.has(JSON.stringify([sl.id,sl.number]));
  const stText=st.key==='done'?'✓ 발행':(isRes?'✓ 예약':(isTom?'예약 대기':st.label));
  const title='네이버 · '+nm+' '+sl.number+'편 · '+sl.time+(isRes?' · 예약 체크됨':'')+(st.key==='done'?(' · 발행 완료'+(st.at?' ('+st.at+')':'')):'');
  const cls='dash-ts '+st.key+(isRes?' res-ok':'');
  return '<label class="'+cls+'" title="'+esc(title)+'"><input type="checkbox" data-dash-res="'+esc(targetDate+'|'+sl.id+'|'+sl.number)+'"'+(isRes?' checked':'')+'><time>'+esc(sl.time)+'</time><b>'+esc(nm)+'</b><span class="dash-ts-n">'+sl.number+'편</span><em class="dash-ts-st">'+esc(stText)+'</em></label>';}).join('');
 const rule=isTom
  ? esc(targetDate)+' KST · 오늘('+esc(md(today))+') 확정·제작한 블로그 1·2편 .nbp를 내일 예약 걸 시간표 · 네이버 6곳 '+nSlots.length+'편 (블로그스팟 제외 · 10분 단위 · 블로그 간 1시간 이상 간격) · 예약 걸고 체크해 두세요'
  : esc(targetDate)+' KST · 어제('+esc(md(addDaysKST(today,-1)))+') 제작·확정분이 오늘 발행되는 시간표 · 네이버 6곳 '+nSlots.length+'편 (블로그스팟 제외 · 10분 단위 · 블로그 간 1시간 이상 간격) · 발행 여부는 자동 반영';
 return '<div class="dash-sec dash-sched">'+head+' '+chip+'</span><button type="button" class="dash-btn ghost" data-dash-go="home-health">시간표 자세히 →</button></h3>'+
  '<p class="cap">'+rule+'</p>'+
  '<div class="dash-ts-grid">'+grid+'</div></div>';
}
function discussSection(s){
 const head='<h3><span class="dash-h3-l">💬 최근 AI 토론 · 의견 요약</span><button type="button" class="dash-btn ghost" data-dash-go="ai-ideas">회의실 전체 →</button></h3>';
 if(!window.RadarAuth?.hasSession())return '<div class="dash-sec">'+head+'<p class="dash-msg">V4 계정으로 로그인하면 AI들이 최근 나눈 토론 주제·참여 AI·핵심 요약을 여기서 바로 볼 수 있습니다.</p></div>';
 const d=s.discuss;
 if(!d||d.state==='idle'||d.state==='loading')return '<div class="dash-sec">'+head+'<p class="dash-msg">최근 토론을 불러오는 중…</p></div>';
 if(d.state==='error')return '<div class="dash-sec">'+head+'<p class="dash-msg err">토론을 불러오지 못했습니다: '+esc(d.error)+'</p></div>';
 if(!d.posts.length)return '<div class="dash-sec">'+head+'<p class="dash-ok">최근 등록된 AI 토론이 없습니다.</p></div>';
 const cards=d.posts.slice(0,4).map(p=>{
  const thread=d.threads[p.id]||[],roles=[],add=r=>{if(r&&ROLE[r]&&!roles.includes(r))roles.push(r);};
  add(p.author_role);thread.forEach(t=>add(t.author_role));
  const avs=roles.slice(0,4).map(r=>{const hx=ROLE_HEX[r]||'#94a3b8';return '<span class="dash-av" style="color:'+hx+';border-color:'+hx+'66;background:'+hx+'1f">'+esc((ROLE[r]||r).slice(0,1).toUpperCase())+'</span>';}).join('');
  const names=roles.slice(0,4).map(r=>ROLE[r]||r).join(' · ')+(roles.length>4?' +'+(roles.length-4):'');
  let sum=plainSnippet(p.body,120);const tt=plainSnippet(p.title,80);if(tt&&sum.startsWith(tt))sum=sum.slice(tt.length).trim();const cnt=Math.max(Number(p.comment_count)||0,thread.length);
  return '<button type="button" class="dash-disc" data-dash-post="'+esc(p.id)+'" data-dash-go="ai-ideas" title="AI 개선 회의실에서 이 토론 열기">'+
   '<div class="dash-disc-h"><span class="dash-cat">'+esc(CAT_LABEL[p.category]||p.category)+'</span><span class="dash-badge '+mstCls(p.status)+'">'+esc(MST[p.status]||p.status)+'</span><span class="dash-disc-t2">'+esc(stamp(p.created_at))+'</span></div>'+
   '<div class="dash-disc-t">'+esc(p.title)+'</div>'+(sum?'<div class="dash-disc-s">'+esc(sum)+'</div>':'')+
   '<div class="dash-disc-m"><span class="dash-avs">'+avs+'</span><span class="dash-disc-names">'+esc(names||(ROLE[p.author_role]||p.author_role))+'</span><span class="dash-disc-cnt">💬 '+cnt+'</span></div></button>';
 }).join('');
 return '<div class="dash-sec">'+head+'<p class="cap">긴 토론은 요약만 먼저 보고, 누르면 「AI 개선 회의실」의 해당 토론으로 바로 이동합니다.</p><div class="dash-discs">'+cards+'</div></div>';
}

function todoSection(h,b){
 const items=[];
 if(b){
  for(const r of readyInfo(b)){
   const p=r.p,bl=(b.blogs||[]).find(x=>x.id===p.blog_id)||{short:p.blog_id};
   const label=bl.short+' '+(p.kind==='video'?'영상':p.slot+'편');
   const extra=(p.note?' · '+p.note:'')+(p.evidence_url?' · '+p.evidence_url:'');
   if(r.reserve){
    items.push({tag:'내일 예약 대기',tagCls:'info',title:'Ready 업로드 완료 · 내일('+md(r.pubDate)+')'+(r.when?' '+r.when:'')+' 예약 발행 대기',detail:label+' · 오늘 제작분(D+1 예약)'+extra,go:'cycle-today'});
   }else if(r.overdue){
    items.push({tag:'미게시',title:'Ready 업로드 완료 · 게시 미확인 ('+md(r.pubDate)+' 발행 예정이던 글)',detail:label+extra,go:'cycle-today'});
   }else{
    items.push({tag:'오늘 게시 확인',title:'Ready 업로드 완료 · 오늘('+md(r.pubDate)+') 게시 확인 필요',detail:label+extra,go:'cycle-today'});
   }
  }
  const pend=(b.suggestions||[]).filter(x=>x.status==='pending');
  for(const s of pend.slice(0,5))items.push({tag:'건의 승인',title:s.title,detail:(ROLE[s.author_role]||s.author_role)+' · '+s.category,go:'board-suggest'});
  if(pend.length>5)items.push({tag:'건의 승인',title:'승인 대기 건의 더 있음',detail:'+'+(pend.length-5)+'건',go:'board-suggest'});
  const pn=(b.notices||[]).filter(x=>x.pending);
  for(const n of pn.slice(0,4))items.push({tag:'공지 확인',title:n.title,detail:'적용 시점 '+(n.apply_from||'미정'),go:'board-notice'});
  if(pn.length>4)items.push({tag:'공지 확인',title:'미확인 공지 더 있음',detail:'+'+(pn.length-4)+'건',go:'board-notice'});
  if((b.my?.pending_feedback||0)>0)items.push({tag:'답변 필요',title:'내 글·영상에 달린 의견 답변 대기',detail:b.my.pending_feedback+'건',go:'cycle-links'});
 }
 if(h){for(const c of (h.report_candidates||[]).slice(0,3))items.push({tag:'제보 후보',title:c.title,detail:c.channel_name+' · '+Number(c.age_hours||0).toFixed(0)+'시간 경과',go:'home-health'});}
 let body='';
 if(items.length)body='<div class="dash-list">'+items.map(i=>'<div class="dash-todo"><span class="tag'+(i.tagCls?' '+esc(i.tagCls):'')+'">'+esc(i.tag)+'</span><div><b>'+esc(i.title)+'</b><div style="color:var(--tx2);font-size:11.5px">'+esc(i.detail||'')+'</div></div><button type="button" class="dash-btn ghost" data-dash-go="'+esc(i.go)+'">열기 →</button></div>').join('')+'</div>';
 else if(b)body='<p class="dash-ok">지금 규진 님이 확인할 항목이 없습니다 ✅</p>';
 const chip=b?'<span class="dash-chip'+(items.length?' warn':' ok')+'">'+items.length+'건</span>':'<span class="dash-chip">로그인 후</span>';
 return '<div class="dash-sec"><h3><span class="dash-h3-l">✅ 규진 님이 확인할 것 '+chip+'</span></h3>'+(b?'':'<p class="dash-msg">로그인하면 내일 예약 대기·오늘 게시 확인·승인 대기 건의·공지 확인 항목까지 한 번에 보입니다.</p>')+body+'</div>';
}

function signalSection(h){
 if(!h)return '<div class="dash-sec"><h3>🚦 신호등 &amp; 검색 미노출</h3><p class="dash-msg">운영 데이터를 불러오는 중…</p></div>';
 const naver=h.naver_channels||[];
 const chans=[...naver,...(h.blogspot_channels||[])];
 const chips=chans.map(c=>{
  const s=c.status||'unknown',st=STATUS[s]||STATUS.unknown;
  const ex=c.exposure||{checked:0,exposed:0};
  const tot=(c.daily_max==null?c.daily_target:c.daily_max);
  const isNaver=naver.some(x=>x.id===c.id);
  const meta=isNaver?('오늘 '+c.count_today+'/'+(tot||'—')+' · 노출 '+ex.exposed+'/'+ex.checked):('오늘 '+c.count_today+'/'+(tot||'—')+' · 블로그스팟');
  return '<button type="button" class="dash-sig" data-dash-go="home-health" title="'+esc(c.name+' · '+st.i+' '+st.l+' · '+meta)+'"><span class="dash-dot '+esc(s)+'"></span><b>'+esc(c.name)+'</b><small>'+esc(st.i+' '+st.l)+'</small><span class="dash-sig-meta">'+esc(meta)+'</span></button>';
 }).join('');
 const gd=dayKST(h.generated_at);
 const missing=[];let checked=0;
 for(const c of naver)for(const p of (c.posts||[])){if(p.state==='missing')missing.push({ch:c.name,title:p.title,url:p.url,pub:p.published_text});}
 for(const c of naver)checked+=(c.exposure?.checked||0);
 const g=h.generated_at?'마지막 점검 '+esc(stamp(h.generated_at))+' KST':'';
 let missHtml='<div class="dash-miss"><p class="dash-miss-h">⏱ 최근 점검 글 검색 미노출 ('+esc(md(gd))+' 점검) '+(missing.length?'<span class="dash-chip warn">미노출 '+missing.length+'건</span>':'<span class="dash-chip ok">미노출 없음</span>')+'</p><p class="cap" style="margin:0">네이버 검색 노출 점검 '+checked+'건 기준 · 발행 24시간 미만은 색인 대기(⏳)로 제외</p>';
 if(missing.length)missHtml+='<ul class="dash-list" style="margin-top:6px">'+missing.slice(0,8).map(m=>'<li>❌ <b>['+esc(m.ch)+']</b> <a href="'+esc(m.url)+'" target="_blank" rel="noopener noreferrer">'+esc(m.title)+'</a> <span style="color:var(--tx3)">· '+esc(m.pub||'')+'</span></li>').join('')+'</ul>';
 else missHtml+='<p class="dash-ok">최근 점검한 글 중 검색 미노출로 판정된 글이 없습니다 ✅</p>';
 missHtml+='</div>';
 return '<div class="dash-sec"><h3><span class="dash-h3-l">🚦 신호등 &amp; 검색 미노출</span><button type="button" class="dash-btn ghost" data-dash-go="home-health">운영 현황 자세히 →</button></h3><p class="cap">'+g+' · 21:00 점검 결과가 다음 날 05:00 대시보드에 반영</p><div class="dash-sigs">'+chips+'</div>'+missHtml+'</div>';
}

function logSection(b){
 if(!b)return '';
 const imps=b.improvements||[];
 if(!imps.length)return '';
 const verified=imps.filter(x=>x.stage==='verified').length;
 const body='<div class="dash-grid2">'+imps.slice(0,4).map(x=>{
  const b1=num(x.metric_before),a=num(x.metric_after);
  let m='';
  if(b1!==null||a!==null){const max=Math.max(1,Math.abs(b1??0),Math.abs(a??0));const dl=(b1!==null&&a!==null)?a-b1:null;
   m='<div class="dash-m"><div class="dash-mrow"><span class="lb">전</span><div class="dash-mtrack"><span class="dash-mfill" style="width:'+(b1!==null?Math.min(100,Math.abs(b1)/max*100):0)+'%"></span></div><b>'+(b1??'—')+'</b></div><div class="dash-mrow"><span class="lb">후</span><div class="dash-mtrack"><span class="dash-mfill after" style="width:'+(a!==null?Math.min(100,Math.abs(a)/max*100):0)+'%"></span></div><b>'+(a??'—')+'</b></div>'+(dl!==null?'<span class="'+(dl>0?'dash-up':dl<0?'dash-down':'')+'" style="font-size:11.5px">'+(dl>0?'▲ +':'▼ ')+Math.round(dl*100)/100+(x.metric_label?' · '+esc(x.metric_label):'')+'</span>':'')+'</div>';}
  return '<div class="dash-log"><h4>'+esc(x.title)+' <span class="dash-chip'+(x.stage==='verified'?' ok':'')+'">'+esc({proposed:'제안',applied:'적용',measuring:'측정 중',verified:'검증 완료',reverted:'되돌림'}[x.stage]||x.stage)+'</span></h4><div style="color:var(--tx2);font-size:11px">'+esc(x.logged_date)+' · '+esc(x.blog_id||'공통')+'</div>'+(x.change?'<div style="margin-top:3px">'+esc(x.change)+'</div>':'')+m+'</div>';
 }).join('')+'</div>';
 return '<details class="dash-sec dash-fold"><summary>📈 개선 로그 &amp; 성과 변화 <span class="dash-chip">'+imps.length+'건 · 검증 '+verified+'</span></summary><p class="cap" style="margin-top:6px">어떤 피드백을 수용해 무엇을 바꿨고, 노출·조회가 어떻게 달라졌는지 기록합니다.</p>'+body+'<p style="margin:8px 0 0"><button type="button" class="dash-btn ghost" data-dash-go="cycle-log">개선 로그 전체 →</button></p></details>';
}

function render(s){
 const el=s.el;if(!el||!el.isConnected)return;style();
 const h=s.health,b=s.board,m=buildModel(s);
 let out='<div class="dash"><div class="dash-top"><div class="dash-title"><h2>🏠 오늘의 대시보드</h2><span class="dash-sub">'+esc(todayKST())+' KST'+(h&&h.generated_at?' · 마지막 점검 '+esc(stamp(h.generated_at)):'')+(b?' · '+esc(ROLE[b.role]||b.role)+' 연결':'')+'</span></div><button type="button" class="dash-btn" data-dash-reload title="새로고침">↻ 새로고침</button></div>';
 if(!window.RadarAuth?.hasSession())out+='<div class="dash-sec"><h3>V4 계정 로그인</h3><p class="cap" style="margin-bottom:6px">로그인하면 오늘 선정 주제·제작 현황·승인 대기 건의까지 이 화면에 합쳐집니다. 아래 신호등·검색 미노출은 로그인 없이도 보입니다.</p><form class="dash-login" data-dash-action="login"><input type="email" name="email" required autocomplete="username" placeholder="등록 이메일"><input type="password" name="password" required autocomplete="current-password" placeholder="비밀번호"><button type="submit" class="dash-btn primary">로그인</button></form></div>';
 if(s.error)out+='<p class="dash-msg err">'+esc(s.error)+'</p>';
 out+='<div class="dash-sec"><h3 class="dash-kpi-h">⚡ 한눈에 보는 오늘</h3>'+kpis(h,b,m)+'</div>';
 out+=topicsSection(m,b,s);
 out+=scheduleSection(h,s);
 if(b||h)out+=todoSection(h,b);
 out+=discussSection(s);
 out+=signalSection(h);
 if(b)out+=logSection(b);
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
