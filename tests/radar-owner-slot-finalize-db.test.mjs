import {PGlite} from '@electric-sql/pglite';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

// 2026-12-28: owner-by-owner slot finalize (each channel owner finalizes their OWN slot; ties are picked by
// the owner). A slot with its own cycle_results row is decided immediately while cycle_days.finalized_at is
// stamped only when all 18 slots have results. Blocked/skipped slots (e.g. click's LKJ has no candidates)
// never block other owners from finalizing theirs.
const ids={admin:'00000000-0000-4000-a000-000000000001',instinct:'00000000-0000-4000-a000-000000000002',gemini:'00000000-0000-4000-a000-000000000003',
  muse:'00000000-0000-4000-a000-000000000004',keyring:'00000000-0000-4000-a000-000000000005',pickle:'00000000-0000-4000-a000-000000000006',
  que:'00000000-0000-4000-a000-000000000007',click:'00000000-0000-4000-a000-000000000008',momo:'dcde6f9f-fb6b-4b48-999d-23baa2e0a2f5'};
const D='2026-12-19';
const OWNER={'bbinvest_':'instinct','ckjin86':'instinct','within718':'muse','day_of_mylife':'keyring','in2man':'pickle','leejian-':'click'}; // 20261229: LKJ reverted momo -> click

test('owner-by-owner slot finalize: own slot only, owner tie pick, partial decide, 18-slot finalized_at, propose/production consistency', async()=>{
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
  alter table production_private.members add constraint members_role_check check(role in ('admin','pickle','muse','instinct','gemini','keyring','que','click','momo'));
  insert into production_private.members(user_id,role) values ${Object.entries(ids).map(([r,id])=>`('${id}','${r}')`).join(',')} on conflict (user_id) do update set role=excluded.role;
  create or replace function radar_meeting_private.slot_now() returns timestamp language sql stable set search_path='' as $$ select current_setting('test.clock')::timestamp $$;`);
  await db.exec(read('supabase/migrations/20261223_radar_cycle_hub.sql','utf8'));
  await db.exec(`create or replace function production_private.video_pd_owner(p text) returns text language sql immutable as $$ select p $$;`);
  for(const f of ['20261224_add_momo_lkj.sql','20261225_instinct_gemini_unify.sql','20261226_instinct_fill_empty_slot.sql',
   '20261227_switch_lkj_to_momo.sql','20261229_revert_lkj_to_click.sql','20261228_owner_slot_finalize.sql']) await db.exec(read('supabase/migrations/'+f,'utf8'));

  const role=async(name,clock)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false),set_config('test.clock',$2,false)",[ids[name],clock]);await db.exec('set role authenticated');};
  const call=async(fn,args=[])=>(await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
  const write=(action,data={},date=D)=>call('radar_cycle_write',[date,action,JSON.stringify(data)]);
  const board=(date=D)=>call('radar_cycle_board',[date]);
  const pulse=(date=D)=>call('radar_cycle_pulse',[date]);
  const slotOf=(bd,b,k,s)=>bd.slots.find(x=>x.blog_id===b&&x.kind===k&&x.slot===s);
  const twoCands=async(name,blog,opt={})=>{
   await role(name,'2026-12-19 04:30');
   const blogCells=opt.singleCandBlog2?[[1,1],[1,2],[2,1]]:[[1,1],[1,2],[2,1],[2,2]];
   for(const [i,cn] of blogCells) await write('propose',{kind:'blog',blog,slot:i,cand_no:cn,topic:`${blog} 글${i}-${cn}`});
   const videoCells=opt.singleCandVideo?[1]:[1,2];
   for(const cn of videoCells) await write('propose',{kind:'video',blog,slot:1,cand_no:cn,topic:`${blog} 영상${cn}`});
  };

  // --- 04:30 registration: every owner registers own blog; click (LKJ) registers NOTHING ---
  await twoCands('instinct','bbinvest_');
  await twoCands('instinct','ckjin86');
  await twoCands('muse','within718');
  await twoCands('keyring','day_of_mylife',{singleCandBlog2:true,singleCandVideo:true}); // blog2 cand2 & video cand2 empty
  await twoCands('pickle','in2man');

  // --- 05:10 voting: every non-owner votes cand 1 on every slot with candidates (LKJ skipped) ---
  for(const voter of ['gemini','muse','keyring','pickle','que','click','instinct']){
   await role(voter,'2026-12-19 05:12');
   const bd=await board();
   for(const s of bd.slots){
    if(s.owner===voter||!s.candidates.length) continue;
    await write('vote',{candidate_id:s.candidates.find(c=>c.cand_no===1).id});
   }
  }
  // within718 blog slot 2 becomes a 3-3 tie: gemini·keyring·pickle switch to cand 2 (que·click·instinct stay 1)
  for(const voter of ['gemini','keyring','pickle']){
   await role(voter,'2026-12-19 05:13');
   const s=slotOf(await board(),'within718','blog',2);
   await write('vote',{candidate_id:s.candidates.find(c=>c.cand_no===2).id});
  }

  // --- before 05:30: owners cannot finalize yet ---
  await role('muse','2026-12-19 05:20');
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:1}),/05:30/);
  await role('pickle','2026-12-19 05:20');
  await assert.rejects(write('finalize',{blog:'in2man',kind:'video',slot:1}),/05:30/);

  // --- 05:35: permissions — own slot only; instinct no longer bulk-finalizes; admin is the operator fallback ---
  await role('pickle','2026-12-19 05:35');
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:1}),/본인 담당 슬롯만/);
  await role('instinct','2026-12-19 05:35');
  await assert.rejects(write('finalize',{}),/일괄 확정은 운영자/);
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:1}),/본인 담당 슬롯만/);
  await role('muse','2026-12-19 05:35');
  await assert.rejects(write('finalize',{blog:'in2man',kind:'blog',slot:1}),/본인 담당 슬롯만/);

  // --- pickle finalizes ONLY in2man (1편·2편·영상) — nothing about other blogs is needed ---
  await role('pickle','2026-12-19 05:35');
  await assert.rejects(write('finalize',{blog:'in2man',kind:'blog',slot:1,cand_no:2}),/최다 득표 후보만/);
  let r=await write('finalize',{blog:'in2man',kind:'blog',slot:1});
  assert.equal(r.ok,true); assert.equal(r.candidate_no,1); assert.equal(r.reason,'단독 최다 득표'); assert.equal(r.items,1);
  assert.equal(r.decided,1); assert.equal(r.finalized,false);
  let pu=await pulse();
  assert.equal(pu.finalized,false);
  assert.equal(pu.slots.in2man.blog1.decided,'in2man 글1-1'); // decided immediately on partial finalize
  assert.ok(pu.todo.some(t=>t.type==='update_production'&&t.blog==='in2man'&&t.total===1));
  await write('production',{blog:'in2man',kind:'blog',slot:1,stage:'topic_fixed'});
  pu=await pulse();
  assert.ok(pu.todo.some(t=>t.type==='update_production'&&t.blog==='in2man')); // topic_fixed alone does not clear the production todo
  await write('production',{blog:'in2man',kind:'blog',slot:1,stage:'ready_uploaded'});
  pu=await pulse();
  assert.equal(pu.todo.some(t=>t.type==='update_production'&&t.blog==='in2man'),false);
  // a decided slot cannot be proposed/changed even while finalized_at is null; production stays open
  await assert.rejects(write('propose',{kind:'blog',blog:'in2man',slot:1,cand_no:1,topic:'확정 후 수정'}),/이미 확정된 항목/);
  await write('production',{blog:'in2man',kind:'blog',slot:1,stage:'ready_uploaded'});
  r=await write('finalize',{blog:'in2man',kind:'blog',slot:2});
  assert.equal(r.ok,true); assert.equal(r.decided,2);
  r=await write('finalize',{blog:'in2man',kind:'video',slot:1});
  assert.equal(r.ok,true); assert.equal(r.decided,3); assert.equal(r.finalized,false);
  let bd=await board();
  assert.equal(bd.phase,'awaiting_finalization'); assert.equal(bd.finalized_at,null);
  assert.equal(bd.slots.filter(s=>s.result).length,3);

  // --- muse finalizes within718: unique top auto, tie picked by the owner ---
  await role('muse','2026-12-19 05:35');
  r=await write('finalize',{blog:'within718',kind:'blog',slot:1});
  assert.equal(r.ok,true); assert.equal(r.reason,'단독 최다 득표');
  const tieSlot=slotOf(await board(),'within718','blog',2);
  assert.equal(tieSlot.candidates[0].votes,3); assert.equal(tieSlot.candidates[1].votes,3);
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:2}),/확정 후보를 선택/);
  const otherSlotCand=slotOf(await board(),'within718','video',1).candidates[0].id;
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:2,candidate_id:otherSlotCand,reason:'다른 슬롯 후보'}),/최다 득표 후보 중에서만/);
  r=await write('finalize',{blog:'within718',kind:'blog',slot:2,cand_no:2,reason:'원장 중복이 적은 쪽으로 선택'});
  assert.equal(r.ok,true); assert.equal(r.candidate_no,2); assert.equal(r.reason,'원장 중복이 적은 쪽으로 선택'); assert.equal(r.votes,3);
  r=await write('finalize',{blog:'within718',kind:'video',slot:1});
  assert.equal(r.ok,true); assert.equal(r.decided,6);
  // re-finalizing an already decided slot is rejected (no silent overwrite)
  await assert.rejects(write('finalize',{blog:'within718',kind:'blog',slot:2,cand_no:1,reason:'번복'}),/이미 확정된 항목/);
  await assert.rejects(write('propose',{kind:'blog',blog:'within718',slot:1,cand_no:2,topic:'확정 슬롯 수정'}),/이미 확정된 항목/);

  // --- keyring finalizes day_of_mylife; instinct may still fill EMPTY cells of an undecided slot ---
  await role('keyring','2026-12-19 05:35');
  r=await write('finalize',{blog:'day_of_mylife',kind:'blog',slot:1});
  assert.equal(r.ok,true); assert.equal(r.decided,7);
  r=await write('finalize',{blog:'day_of_mylife',kind:'blog',slot:2}); // single candidate, uniquely top
  assert.equal(r.ok,true); assert.equal(r.candidate_no,1);
  await role('instinct','2026-12-19 05:36');
  // blank cell inside an already decided slot -> blocked
  await assert.rejects(write('propose',{kind:'blog',blog:'day_of_mylife',slot:2,cand_no:2,topic:'확정 슬롯 빈칸 보충'}),/이미 확정된 항목/);
  // blank cell of the still-undecided video slot -> allowed even though other slots are already decided
  r=await write('propose',{kind:'video',blog:'day_of_mylife',slot:1,cand_no:2,topic:'인스팅트 빈칸 보충 영상2'});
  assert.equal(r.ok,true);
  await role('keyring','2026-12-19 05:36');
  r=await write('finalize',{blog:'day_of_mylife',kind:'video',slot:1});
  assert.equal(r.ok,true); assert.equal(r.candidate_no,1); assert.equal(r.votes,6); // cand1 6 votes vs instinct's supplement 0

  // --- instinct finalizes its OWN blogs (bbinvest_·ckjin86) slot by slot ---
  await role('instinct','2026-12-19 05:37');
  for(const b of ['bbinvest_','ckjin86']) for(const [k,s] of [['blog',1],['blog',2],['video',1]]){
   const rr=await write('finalize',{blog:b,kind:k,slot:s});
   assert.equal(rr.ok,true);
  }
  bd=await board();
  assert.equal(bd.slots.filter(s=>s.result).length,15);
  assert.equal(bd.finalized_at,null); // 15/18 — still not finalized
  assert.equal(bd.phase,'awaiting_finalization');
  // other owners' undecided/empty slots never blocked pickle·muse·keyring·instinct above
  assert.ok(bd.slots.filter(s=>s.blog_id==='leejian-').every(s=>s.result===null));

  // pulse: click sees finalize_own on LKJ; admin sees pending bulk finalize
  await role('click','2026-12-19 05:38');
  pu=await pulse();
  assert.deepEqual(pu.my_blogs,['leejian-']);
  assert.ok(pu.todo.some(t=>t.type==='finalize_own'&&t.pending===3));
  assert.equal(pu.slots['leejian-'].blog1.candidates,0);
  await role('admin','2026-12-19 05:38');
  pu=await pulse();
  assert.ok(pu.todo.some(t=>t.type==='finalize'&&t.pending===3));
  // admin bulk compat: skipped the 15 decided slots and stopped on LKJ's empty candidates
  await assert.rejects(write('finalize',{}),/후보가 없는 항목이 있습니다: leejian-/);

  // --- instinct fills LKJ empty cells (blank-only rule); click finalizes own LKJ slots (0-0 tie -> '담당자 선택') ---
  await role('instinct','2026-12-19 05:40');
  for(const [k,s,cn] of [['blog',1,1],['blog',1,2],['blog',2,1],['blog',2,2],['video',1,1],['video',1,2]]){
   const rr=await write('propose',{kind:k,blog:'leejian-',slot:s,cand_no:cn,topic:`LKJ ${k}${s}-${cn}`});
   assert.equal(rr.ok,true);
  }
  await role('click','2026-12-19 05:41');
  await assert.rejects(write('finalize',{blog:'leejian-',kind:'blog',slot:1}),/확정 후보를 선택/);
  r=await write('finalize',{blog:'leejian-',kind:'blog',slot:1,cand_no:1});
  assert.equal(r.ok,true); assert.equal(r.reason,'담당자 선택'); assert.equal(r.votes,0);
  r=await write('finalize',{blog:'leejian-',kind:'blog',slot:2,cand_no:2,reason:'1편과 주제 중복을 피함'});
  assert.equal(r.ok,true); assert.equal(r.decided,17); assert.equal(r.finalized,false);
  bd=await board();
  assert.equal(bd.finalized_at,null); // 17/18 — still null
  // admin bulk compat: 17 already decided are kept, the last slot (video) is filled from choices
  await role('admin','2026-12-19 05:42');
  r=await write('finalize',{choices:{'leejian-|video|1':{cand_no:2,reason:'운영자 마지막 항목 확정'}}});
  assert.equal(r.ok,true); assert.equal(r.items,1); assert.equal(r.decided,18); assert.equal(r.finalized,true);
  bd=await board();
  assert.equal(bd.phase,'finalized'); assert.ok(bd.finalized_at);
  assert.equal(bd.slots.filter(s=>s.result).length,18);
  assert.equal(slotOf(bd,'leejian-','video',1).result.candidate_no,2);
  // fully finalized: propose blocked with '확정된 회차', finalize blocked
  await role('pickle','2026-12-19 05:45');
  await assert.rejects(write('propose',{kind:'video',blog:'in2man',slot:1,cand_no:1,topic:'확정 후'}),/확정된 회차/);
  await assert.rejects(write('finalize',{blog:'in2man',kind:'blog',slot:1}),/이미 확정된 회차/);

  // --- admin may single-finalize any slot (operator fallback) on the next cycle ---
  await role('pickle','2026-12-20 04:10');
  await write('propose',{kind:'blog',blog:'in2man',slot:1,cand_no:1,topic:'다음날 후보 1-'},'2026-12-20');
  await role('admin','2026-12-20 05:35');
  r=await write('finalize',{blog:'in2man',kind:'blog',slot:1},'2026-12-20');
  assert.equal(r.ok,true); assert.equal(r.candidate_no,1); assert.equal(r.reason,'담당자 선택'); assert.equal(r.finalized,false);
  const bdNext=await board('2026-12-20');
  assert.equal(slotOf(bdNext,'in2man','blog',1).result.topic,'다음날 후보 1-');

  // --- grants: anon cannot call ---
  await db.exec('reset role; set role anon;');
  await assert.rejects(call('radar_cycle_pulse',[D]));
 } finally { await db.close(); }
});
