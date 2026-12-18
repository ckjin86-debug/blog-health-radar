import {PGlite} from '@electric-sql/pglite';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const BLOGS=['bbinvest_','ckjin86','within718','day_of_mylife','in2man','leejian-'];
const OWNER={bbinvest_:'gemini',ckjin86:'gemini',within718:'muse',day_of_mylife:'keyring',in2man:'pickle','leejian-':'click'};
const ids={admin:'00000000-0000-4000-a000-000000000001',instinct:'00000000-0000-4000-a000-000000000002',gemini:'00000000-0000-4000-a000-000000000003',
  muse:'00000000-0000-4000-a000-000000000004',keyring:'00000000-0000-4000-a000-000000000005',pickle:'00000000-0000-4000-a000-000000000006',
  que:'00000000-0000-4000-a000-000000000007',click:'00000000-0000-4000-a000-000000000008'};
const D='2026-12-19';

test('unified cycle: registration, vote, finalize, publications, feedback, improvements, 3-way board, pulse and batch', async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
  insert into auth.users values ${Object.values(ids).map(x=>`('${x}')`).join(',')};`);
  for(const f of ['supabase/migrations/20261130_production_v4_security.sql','radar-meeting-setup.sql','radar-topic-vote-upgrade.sql',
   'radar-topic-vote-cap4-upgrade.sql','supabase/migrations/20261208_radar_slot_vote_pilot.sql','supabase/migrations/20261209_radar_blog_ownership.sql',
   'supabase/migrations/20261212_radar_riri_vote_member.sql','supabase/migrations/20261213_radar_restore_topic_slots.sql','radar-meeting-notices-upgrade.sql',
   'supabase/migrations/20261218_radar_direct_and_vote_pilot.sql','supabase/migrations/20261219_radar_direct_and_vote_permanent.sql',
   'supabase/migrations/20261220_radar_day_keyring.sql']) await db.exec(read(f,'utf8'));
  await db.exec(`alter table production_private.members drop constraint members_role_check;
  alter table production_private.members add constraint members_role_check check(role in ('admin','pickle','muse','instinct','gemini','keyring','que','click'));
  insert into production_private.members(user_id,role) values ${Object.entries(ids).map(([r,id])=>`('${id}','${r}')`).join(',')};
  create or replace function radar_meeting_private.slot_now() returns timestamp language sql stable set search_path='' as $$ select current_setting('test.clock')::timestamp $$;`);
  await db.exec(read('supabase/migrations/20261223_radar_cycle_hub.sql','utf8'));
  await db.exec(read('supabase/migrations/20261228_owner_slot_finalize.sql','utf8'));

  const role=async(name,clock)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false),set_config('test.clock',$2,false)",[ids[name],clock]);await db.exec('set role authenticated');};
  const call=async(fn,args=[])=>(await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
  const write=(action,data={},date=D)=>call('radar_cycle_write',[date,action,JSON.stringify(data)]);
  const board=()=>call('radar_cycle_board',[D]);
  const pulse=()=>call('radar_cycle_pulse',[D]);

  // --- 04:30 registration: only owner role may propose; 4 blog + 2 video each ---
  await role('gemini','2026-12-19 04:30');
  for(const [i,cn] of [[1,1],[1,2],[2,1],[2,2]]) await write('propose',{kind:'blog',blog:'bbinvest_',slot:i,cand_no:cn,topic:`bb ${i}-${cn}`});
  await write('propose',{kind:'video',blog:'bbinvest_',slot:1,cand_no:1,topic:'bb video 1'});
  await write('propose',{kind:'video',blog:'bbinvest_',slot:1,cand_no:2,topic:'bb video 2'});
  await write('propose',{kind:'blog',blog:'ckjin86',slot:1,cand_no:1,topic:'ck 1-1'});
  await write('propose',{kind:'blog',blog:'ckjin86',slot:1,cand_no:2,topic:'ck 1-2'});
  await write('propose',{kind:'blog',blog:'ckjin86',slot:2,cand_no:1,topic:'ck 2-1'});
  await write('propose',{kind:'blog',blog:'ckjin86',slot:2,cand_no:2,topic:'ck 2-2'});
  await write('propose',{kind:'video',blog:'ckjin86',slot:1,cand_no:1,topic:'ck video 1'});
  await write('propose',{kind:'video',blog:'ckjin86',slot:1,cand_no:2,topic:'ck video 2'});
  await assert.rejects(write('propose',{kind:'blog',blog:'within718',slot:1,cand_no:1,topic:'남의 블로그'}),/본인 담당/);

  for(const b of BLOGS.filter(b=>OWNER[b]!=='gemini')){
   const roleName=OWNER[b];
   await role(roleName,'2026-12-19 04:40');
   for(const [i,cn] of [[1,1],[1,2],[2,1],[2,2]]) await write('propose',{kind:'blog',blog:b,slot:i,cand_no:cn,topic:`${b} t${i}-${cn}`});
   await write('propose',{kind:'video',blog:b,slot:1,cand_no:1,topic:`${b} v1`});
   await write('propose',{kind:'video',blog:b,slot:1,cand_no:2,topic:`${b} v2`});
  }

  // pulse before registration complete: muse owns within718 and sees a voting-style todo later; at 04:40 sees only missing links
  await role('muse','2026-12-19 04:45');
  let p=await pulse();
  assert.equal(p.role,'muse');
  assert.deepEqual(p.my_blogs,['within718']);
  assert.ok(p.todo.some(t=>t.type==='register_publication'&&t.kind==='blog'));
  assert.equal(p.todo.some(t=>t.type==='propose_blog'),false);
  assert.equal(p.slots.within718.blog1.candidates,2);

  // --- proposal closes before 05:30; voting only 05:00~05:25 ---
  await role('muse','2026-12-19 04:59');
  await assert.rejects(write('vote',{candidate_id:(await board()).slots[0].candidates[0].id}),/투표는 05:00/);
  await role('muse','2026-12-19 05:10');
  const b0=await board();
  assert.equal(b0.slots.length,18);
  const bb1=b0.slots.find(s=>s.blog_id==='bbinvest_'&&s.kind==='blog'&&s.slot===1);
  assert.equal(bb1.candidates.length,2);
  // own-feedback: muse cannot vote its own within718; gemini cannot vote bbinvest_
  await role('gemini','2026-12-19 05:10');
  await assert.rejects(write('vote',{candidate_id:bb1.candidates[0].id}),/본인 담당/);
  await role('muse','2026-12-19 05:10');
  await write('vote',{candidate_id:bb1.candidates[0].id,reason:'근거 충분'});
  let p2=await pulse();
  assert.ok(p2.todo.some(t=>t.type==='vote'&&t.kind==='blog'&&t.done===1));

  // every non-owner votes for every item (cand_no 1 mostly, one tie later)
  for(const voter of ['gemini','muse','keyring','pickle','que','click','instinct']){
   await role(voter,'2026-12-19 05:12');
   const bd=await board();
   for(const s of bd.slots){
    if(s.owner===voter) continue;
    const cand=s.candidates.find(c=>c.cand_no===1)||s.candidates[0];
    await write('vote',{candidate_id:cand.id});
   }
   // second voter makes a tie on within718 blog slot 2 / video
  }
  // make within718 blog slot 2 a 3-3 tie: gemini·keyring·pickle switch to cand 2 (que·click·instinct stay on cand 1)
  for(const voter of ['gemini','keyring','pickle']){
   await role(voter,'2026-12-19 05:13');
   const s=(await board()).slots.find(x=>x.blog_id==='within718'&&x.kind==='blog'&&x.slot===2);
   await write('vote',{candidate_id:s.candidates.find(c=>c.cand_no===2).id});
  }
  // 2026-12-28: each owner finalizes their own slots; instinct no longer bulk-finalizes.
  await role('muse','2026-12-19 05:20');
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:1}),/05:30/);
  await role('instinct','2026-12-19 05:35');
  await assert.rejects(write('finalize',{}),/일괄 확정은 운영자/);
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:1}),/본인 담당 슬롯만/);

  // --- 05:35 owner-by-owner finalize: tie on within718 blog slot 2 is picked by its owner (muse) ---
  await role('muse','2026-12-19 05:35');
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:2}),/확정 후보를 선택/);
  let res=await write('finalize',{blog:'within718',kind:'blog',slot:1});
  assert.equal(res.ok,true); assert.equal(res.reason,'단독 최다 득표'); assert.equal(res.finalized,false);
  res=await write('finalize',{blog:'within718',kind:'blog',slot:2,cand_no:2,reason:'동률 — 최신성·원장 중복 없음으로 결정'});
  assert.equal(res.ok,true); assert.equal(res.candidate_no,2);
  res=await write('finalize',{blog:'within718',kind:'video',slot:1});
  assert.equal(res.ok,true);
  // partial finalize: within718 has decided slots while cycle_days.finalized_at is still null
  let bdPart=await board();
  assert.equal(bdPart.phase,'awaiting_finalization');
  assert.equal(bdPart.finalized_at,null);
  assert.equal(bdPart.slots.filter(s=>s.blog_id==='within718'&&s.result).length,3);
  await assert.rejects(write('propose',{kind:'blog',blog:'within718',slot:1,cand_no:1,topic:'확정 후 수정'}),/이미 확정된 항목/);
  await write('production',{blog:'within718',kind:'blog',slot:1,stage:'topic_fixed'});

  for(const [owner,blog] of [['gemini','bbinvest_'],['gemini','ckjin86'],['keyring','day_of_mylife'],['pickle','in2man'],['click','leejian-']]){
   await role(owner,'2026-12-19 05:35');
   for(const [k,s] of [['blog',1],['blog',2],['video',1]]){
    const r=await write('finalize',{blog,kind:k,slot:s});
    assert.equal(r.ok,true);
   }
  }
  const bdFin=await board();
  assert.equal(bdFin.phase,'finalized');
  assert.equal(bdFin.slots.find(s=>s.blog_id==='within718'&&s.kind==='blog'&&s.slot===2).result.candidate_no,2);
  assert.equal(bdFin.slots.filter(s=>s.result&&s.result.topic).length,18);
  await role('muse','2026-12-19 05:40');
  await assert.rejects(write('propose',{kind:'blog',blog:'within718',slot:1,cand_no:1,topic:'확정 후 수정'}),/확정된 회차/);

  // --- 05:40 publication links (blog: D-2 produced -> D-1 published; video: D-1 produced) ---
  await write('publication',{blog:'within718',kind:'blog',produced_date:'2026-12-17',published_date:'2026-12-18',url:'https://blog.naver.com/within718/111111111111',title:'어제 발행 글',direction:'수납 비교 각도',note:'조회 1,200'});
  await assert.rejects(write('publication',{blog:'within718',kind:'blog',produced_date:'2026-12-18',published_date:'2026-12-18',url:'https://blog.naver.com/within718/222222222222'}),/제작일은 발행일보다 앞서야/);
  await write('publication',{blog:'within718',kind:'video',produced_date:'2026-12-18',published_date:'2026-12-18',url:'https://youtube.com/shorts/abc',title:'어제 영상',direction:'첫 3초 훅'});
  const pub=bdFin? (await board()).publications.find(x=>x.blog_id==='within718'&&x.kind==='blog'):null;
  assert.ok(pub && pub.id);
  // pickle gives an opinion about muse's publication
  await role('pickle','2026-12-19 05:45');
  await write('opinion',{publication_id:pub.id,body:'도입부가 길어요. 첫 문장을 결론으로.'});
  let pm=await pulse(); // pickle pulse: my_new_opinions none
  assert.equal(pm.my_new_opinions.length,0);
  // muse sees new opinion in pulse; pickle cannot answer as feedback
  await role('muse','2026-12-19 05:46');
  pm=await pulse();
  assert.equal(pm.my_new_opinions.length,1);
  assert.match(pm.my_new_opinions[0].body,/도입부/);
  assert.ok(pm.todo.some(t=>t.type==='reply_feedback'));
  await role('pickle','2026-12-19 05:47');
  await assert.rejects(write('feedback',{opinion_id:pm.my_new_opinions[0].opinion_id,accepted:false,response:'남의 글에 답변'}),/내 글/);
  await role('muse','2026-12-19 05:48');
  await assert.rejects(write('feedback',{opinion_id:pm.my_new_opinions[0].opinion_id,accepted:true,response:''}),/내용을 입력/);
  await write('feedback',{opinion_id:pm.my_new_opinions[0].opinion_id,accepted:true,response:'첫 문장을 결론으로 바꾸겠습니다.'});
  const bdFb=await board();
  assert.equal(bdFb.publications.find(p=>p.id===pub.id).opinions[0].feedback.accepted,true);

  // --- improvement log + update ---
  await role('muse','2026-12-19 05:50');
  const imp=await write('improvement',{blog:'within718',title:'도입부 결론 선배치',stage:'measuring',feedback:'첫 문장을 결론으로',change:'첫 2문장을 결론·요약으로 교체',metric_label:'검색 노출률(%)',metric_before:'62',metric_after:'75',result_note:'발행 후 24시간 관찰'});
  assert.ok(imp.id);
  await write('improvement_update',{id:imp.id,stage:'verified',metric_after:'81'});
  await role('pickle','2026-12-19 05:51');
  await assert.rejects(write('improvement_update',{id:imp.id,stage:'reverted'}),/작성자/);

  // --- operating suggestions: AI writes, only admin decides ---
  await role('pickle','2026-12-19 05:52');
  const sug=await write('suggestion',{title:'주제 후보에 키워드 지수 필수 입력',body:'등록 폼에 지수 칸이 늘 보이면 좋겠습니다.',category:'사이트'});
  await role('admin','2026-12-19 05:53');
  let pa=await pulse();
  assert.ok(pa.pending_suggestions.some(s=>s.id===sug.id));
  await assert.rejects(write('suggestion_decide',{id:sug.id,status:'rejected'}),/사유/);
  await write('suggestion_decide',{id:sug.id,status:'approved',decision:'12/20 적용'});
  const bdSug=await board();
  assert.equal(bdSug.suggestions.find(s=>s.id===sug.id).status,'approved');

  // --- structured notice (admin/instinct only), receipts, report ---
  await role('pickle','2026-12-19 05:54');
  await assert.rejects(write('notice',{title:'권한 없음',body:'x',apply_from:'2026-12-20'}),/인스팅트만/);
  await role('instinct','2026-12-19 05:55');
  await assert.rejects(write('notice',{title:'적용일 누락',body:'x'}),/apply_from/);
  const nt=await write('notice',{title:'05:00 통합 사이클 시행',body:'04:50 후보 등록, 05:00 투표, 05:30 확정으로 통일합니다.',apply_from:'2026-12-20',changed_rules:'블로그 1·2편 모두 공동 투표(후보 각 2개)',retired_rules:'1편 직접 선정·07:15 선제작 폐기',url:'https://example.com/notice'});
  assert.ok(nt.post_id);
  await role('muse','2026-12-19 05:56');
  let pn=await pulse();
  assert.ok(pn.notices.some(n=>n.id===nt.post_id&&n.changed_rules.includes('공동 투표')&&n.retired_rules.includes('폐기')));
  assert.ok(pn.todo.some(t=>t.type==='confirm_notices'));
  await write('notice_read',{post_id:nt.post_id});
  await write('notice_report',{post_id:nt.post_id,body:'04:50까지 후보 4개+영상 2개 등록, 05:00 투표로 반영하겠습니다.'});
  pn=await pulse();
  assert.equal(pn.notices.some(n=>n.id===nt.post_id),false);
  const bN=await board();
  const noticeRow=bN.notices.find(n=>n.id===nt.post_id);
  assert.equal(noticeRow.apply_from,'2026-12-20');
  assert.equal(noticeRow.pending,false);

  // --- production stage (Ready upload status) ---
  await role('muse','2026-12-19 05:57');
  await write('production',{blog:'within718',kind:'blog',slot:1,stage:'ready_uploaded',note:'.nbp Ready 업로드 완료'});
  await assert.rejects(write('production',{blog:'bbinvest_',kind:'blog',slot:1,stage:'ready_uploaded'}),/본인 담당/);

  // --- batch: next-day (12-20) proposals for within718 in a single call ---
  await role('muse','2026-12-19 06:00');
  const batch=await call('radar_cycle_write',[ '2026-12-20','batch',JSON.stringify({actions:[
    {action:'propose',data:{kind:'blog',blog:'within718',slot:1,cand_no:1,topic:'배치 후보 1'}},
    {action:'propose',data:{kind:'blog',blog:'within718',slot:1,cand_no:2,topic:'배치 후보 2'}}]})]);
  assert.equal(batch.ok,true); assert.equal(batch.count,2);
  const bdNext=await call('radar_cycle_board',['2026-12-20']);
  assert.equal(bdNext.slots.find(s=>s.blog_id==='within718'&&s.kind==='blog'&&s.slot===1).candidates.length,2);

  // --- grants: anon cannot call ---
  await db.exec('reset role; set role anon;');
  await assert.rejects(call('radar_cycle_pulse',[D]));
 } finally { await db.close(); }
});
