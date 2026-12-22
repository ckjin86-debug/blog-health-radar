import {PGlite} from '@electric-sql/pglite';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

// 2026-12-36: after the 05:30 KST registration deadline, the slot owner, admin and instinct may still
// FILL AN EMPTY candidate cell (no cycle_candidates row at that slot+cand_no) until the cycle is finalized.
// Occupied cells keep the old rule (owner/admin only before 05:30, instinct 42501), and a decided slot /
// past date / finalized cycle stay blocked for everyone.
const ids={admin:'00000000-0000-4000-a000-000000000001',instinct:'00000000-0000-4000-a000-000000000002',gemini:'00000000-0000-4000-a000-000000000003',
  muse:'00000000-0000-4000-a000-000000000004',keyring:'00000000-0000-4000-a000-000000000005',pickle:'00000000-0000-4000-a000-000000000006',
  que:'00000000-0000-4000-a000-000000000007',click:'00000000-0000-4000-a000-000000000008',momo:'dcde6f9f-fb6b-4b48-999d-23baa2e0a2f5',
  bird:'6def579f-1b30-4038-8f19-bf4c7b0d9d61',muse2:'ead83740-8cca-45a3-b53a-dfa3395613f2'};
const D='2026-12-23';
// 20261234: leejian- owner from 2026-12-23 is muse2; in2man= pickle, within718= muse, day_of_mylife= keyring,
// bbinvest_/ckjin86= instinct.

test('after 05:30 the slot owner, admin and instinct can fill an EMPTY candidate cell; occupied/decided/past/finalized stay blocked', async()=>{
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
  insert into production_private.members(user_id,role) values ${Object.entries(ids).filter(([r])=>!['bird','muse2'].includes(r)).map(([r,id])=>`('${id}','${r}')`).join(',')} on conflict (user_id) do update set role=excluded.role;
  create or replace function radar_meeting_private.slot_now() returns timestamp language sql stable set search_path='' as $$ select current_setting('test.clock')::timestamp $$;`);
  await db.exec(read('supabase/migrations/20261223_radar_cycle_hub.sql','utf8'));
  await db.exec(`create or replace function production_private.video_pd_owner(p text) returns text language sql immutable as $$ select p $$;`);
  for(const f of ['20261224_add_momo_lkj.sql','20261225_instinct_gemini_unify.sql','20261226_instinct_fill_empty_slot.sql',
   '20261227_switch_lkj_to_momo.sql','20261229_revert_lkj_to_click.sql','20261228_owner_slot_finalize.sql',
   '20261230_add_bird_member.sql','20261231_switch_lkj_to_bird.sql','20261232_revert_lkj_bird_to_click.sql',
   '20261233_switch_lkj_to_momo.sql','20261234_add_muse2_and_switch_lkj.sql','20261236_owner_admin_fill_empty_slot.sql'])
   await db.exec(read('supabase/migrations/'+f,'utf8'));

  // sanity: 20261236 actually replaced cycle_apply (propose now allows owner/admin empty cells)
  const src=(await db.query("select prosrc from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='radar_meeting_private' and p.proname='cycle_apply'")).rows[0].prosrc;
  assert.ok(src.includes("p_role in ('instinct', owner, 'admin')"));

  const role=async(name,clock)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false),set_config('test.clock',$2,false)",[ids[name],clock]);await db.exec('set role authenticated');};
  const call=async(fn,args=[])=>(await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
  const write=(action,data={},date=D)=>call('radar_cycle_write',[date,action,JSON.stringify(data)]);
  const board=(date=D)=>call('radar_cycle_board',[date]);
  const pulse=(date=D)=>call('radar_cycle_pulse',[date]);
  const slotOf=(bd,b,k,s)=>bd.slots.find(x=>x.blog_id===b&&x.kind===k&&x.slot===s);

  // --- before 05:30: pickle fills in2man blog1 cand1/cand2; keyring fills day_of_mylife blog1 cand1 (occupied cells later) ---
  await role('pickle','2026-12-23 04:30');
  assert.equal((await write('propose',{kind:'blog',blog:'in2man',slot:1,cand_no:1,topic:'in2man 1편 후보1'})).ok,true);
  assert.equal((await write('propose',{kind:'blog',blog:'in2man',slot:1,cand_no:2,topic:'in2man 1편 후보2'})).ok,true);
  await role('keyring','2026-12-23 04:30');
  assert.equal((await write('propose',{kind:'blog',blog:'day_of_mylife',slot:1,cand_no:1,topic:'day 1편 후보1'})).ok,true);

  // --- 05:10: admin may still EDIT an occupied cell before 05:30 (old rule) ---
  await role('admin','2026-12-23 05:10');
  assert.equal((await write('propose',{kind:'blog',blog:'in2man',slot:1,cand_no:1,topic:'in2man 1편 후보1(운영자 수정)'})).ok,true);

  // --- 05:45 (after 05:30): muse2 (leejian- owner from today) fills its EMPTY cells -> allowed ---
  await role('muse2','2026-12-23 05:45');
  let bd=await board();
  assert.equal(slotOf(bd,'leejian-','blog',1).owner,'muse2');
  assert.equal(slotOf(bd,'leejian-','blog',1).candidates.length,0);
  let pu45=await pulse();
  assert.equal(pu45.role,'muse2'); assert.deepEqual(pu45.my_blogs,['leejian-']); assert.equal(pu45.finalized,false);
  assert.equal(pu45.phase,'awaiting_finalization');
  assert.ok(pu45.todo.some(t=>t.type==='finalize_own'&&t.pending===3));
  assert.equal(pu45.slots['leejian-'].blog1.candidates,0);
  let r=await write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:1,topic:'LKJ 1편 후보1'});
  assert.equal(r.ok,true); assert.equal(r.blog,'leejian-'); assert.equal(r.cand_no,1);
  // now that cell is occupied by muse2 itself -> overwriting after 05:30 is blocked (old rule)
  await assert.rejects(write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:1,topic:'LKJ 1편 후보1 수정'}),/후보 등록 마감\(05:30 KST\)이 지났습니다/);
  // other owners' occupied cell -> still 42501 (role check untouched)
  await assert.rejects(write('propose',{kind:'blog',blog:'in2man',slot:1,cand_no:1,topic:'남의 칸 수정'}),/본인 담당 블로그 후보만/);
  // other owners' EMPTY cell -> still 42501
  await assert.rejects(write('propose',{kind:'blog',blog:'within718',slot:1,cand_no:1,topic:'남의 빈 칸'}),/본인 담당 블로그 후보만/);

  // --- occupied cell as owner after 05:30 -> blocked ---
  await role('pickle','2026-12-23 05:45');
  await assert.rejects(write('propose',{kind:'blog',blog:'in2man',slot:1,cand_no:1,topic:'in2man 1편 후보1 덮어쓰기'}),/후보 등록 마감\(05:30 KST\)이 지났습니다/);
  // owner may fill its own EMPTY cell after 05:30
  assert.equal((await write('propose',{kind:'blog',blog:'in2man',slot:2,cand_no:1,topic:'in2man 2편 후보1'})).ok,true);
  assert.equal((await write('propose',{kind:'video',blog:'in2man',slot:1,cand_no:1,topic:'in2man 영상 후보1'})).ok,true);

  // --- admin: empty cell after 05:30 -> allowed; occupied cell after 05:30 -> blocked ---
  await role('admin','2026-12-23 05:45');
  assert.equal((await write('propose',{kind:'blog',blog:'within718',slot:1,cand_no:1,topic:'within718 1편 후보1(운영자)'})).ok,true);
  await assert.rejects(write('propose',{kind:'blog',blog:'within718',slot:1,cand_no:1,topic:'within718 1편 덮어쓰기'}),/후보 등록 마감\(05:30 KST\)이 지났습니다/);
  await assert.rejects(write('propose',{kind:'blog',blog:'in2man',slot:1,cand_no:2,topic:'in2man 덮어쓰기'}),/후보 등록 마감\(05:30 KST\)이 지났습니다/);

  // --- instinct: empty cell after 05:30 -> allowed (existing rule); occupied cell -> 42501 ---
  await role('instinct','2026-12-23 05:45');
  assert.equal((await write('propose',{kind:'blog',blog:'day_of_mylife',slot:1,cand_no:2,topic:'instinct 빈칸 보충'})).ok,true);
  await assert.rejects(write('propose',{kind:'blog',blog:'day_of_mylife',slot:1,cand_no:1,topic:'instinct 덮어쓰기'}),/이미 후보가 있는 자리는 보충 등록할 수 없습니다/);

  // --- a decided slot (cycle_results row) blocks even EMPTY cells of that slot for owner/admin/instinct ---
  await role('muse2','2026-12-23 05:46');
  r=await write('finalize',{blog:'leejian-',kind:'blog',slot:1});
  assert.equal(r.ok,true); assert.equal(r.candidate_no,1); assert.equal(r.reason,'담당자 선택'); assert.equal(r.votes,0);
  await assert.rejects(write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:2,topic:'확정된 슬롯 빈칸'}),/이미 확정된 항목입니다/);
  await role('admin','2026-12-23 05:46');
  await assert.rejects(write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:2,topic:'확정된 슬롯 빈칸(운영자)'}),/이미 확정된 항목입니다/);
  await role('instinct','2026-12-23 05:46');
  await assert.rejects(write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:2,topic:'확정된 슬롯 빈칸(인스팅트)'}),/이미 확정된 항목입니다/);

  // --- muse2 finalizes the single-candidate slot via cand_no pick after filling blog2 empty cells ---
  await role('muse2','2026-12-23 05:47');
  assert.equal((await write('propose',{kind:'blog',blog:'leejian-',slot:2,cand_no:1,topic:'LKJ 2편 후보1'})).ok,true);
  assert.equal((await write('propose',{kind:'blog',blog:'leejian-',slot:2,cand_no:2,topic:'LKJ 2편 후보2'})).ok,true);
  r=await write('finalize',{blog:'leejian-',kind:'blog',slot:2,cand_no:2,reason:'원장 중복이 적은 쪽'});
  assert.equal(r.ok,true); assert.equal(r.candidate_no,2); assert.equal(r.reason,'원장 중복이 적은 쪽'); assert.equal(r.finalized,false);
  assert.equal((await write('propose',{kind:'video',blog:'leejian-',slot:1,cand_no:1,topic:'LKJ 영상 후보1'})).ok,true);
  r=await write('finalize',{blog:'leejian-',kind:'video',slot:1});
  assert.equal(r.ok,true); assert.equal(r.decided,3);

  // --- past date stays blocked for its owner even for an empty cell ---
  await role('momo','2026-12-23 05:47');
  await assert.rejects(write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:1,topic:'지난 회차 빈칸'},'2026-12-22'),/지난 회차는 수정할 수 없습니다/);
  await role('pickle','2026-12-23 05:47');
  await assert.rejects(write('propose',{kind:'blog',blog:'in2man',slot:2,cand_no:2,topic:'지난 회차 빈칸'},'2026-12-22'),/지난 회차는 수정할 수 없습니다/);

  // --- pulse intact: muse2 sees its decided slots and production todo; finalize_own cleared once all 3 are decided ---
  await role('muse2','2026-12-23 05:48');
  const pu=await pulse();
  assert.equal(pu.role,'muse2'); assert.deepEqual(pu.my_blogs,['leejian-']); assert.equal(pu.finalized,false);
  assert.equal(pu.slots['leejian-'].blog1.decided,'LKJ 1편 후보1');
  assert.equal(pu.slots['leejian-'].video.decided,'LKJ 영상 후보1');
  assert.equal(pu.todo.some(t=>t.type==='finalize_own'),false);
  assert.equal((await board()).phase,'awaiting_finalization');

  // --- fully finalized cycle: empty cells stay blocked for everyone ---
  await db.exec(`reset role; update radar_meeting_private.cycle_days set finalized_at=now() where session_date='2026-12-23'`);
  await role('muse2','2026-12-23 05:49');
  await assert.rejects(write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:2,topic:'확정 회차 빈칸'}),/이미 확정된 회차입니다/);
  await role('instinct','2026-12-23 05:49');
  await assert.rejects(write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:2,topic:'확정 회차 빈칸'}),/이미 확정된 회차입니다/);
  await role('admin','2026-12-23 05:49');
  await assert.rejects(write('propose',{kind:'blog',blog:'leejian-',slot:1,cand_no:2,topic:'확정 회차 빈칸'}),/이미 확정된 회차입니다/);

  // --- anon still denied ---
  await db.exec('reset role; set role anon;');
  await assert.rejects(call('radar_cycle_pulse',[D]));
 } finally { await db.close(); }
});
