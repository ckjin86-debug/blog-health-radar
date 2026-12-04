const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const migration='supabase/migrations/20261208_radar_slot_vote_pilot.sql';
test('separate slots allow independent candidates and ballots, preserve legacy, and finalize only eligible candidates',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
 grant usage on schema auth to authenticated;
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
 for(const f of ['supabase/migrations/20261130_production_v4_security.sql','radar-meeting-setup.sql','radar-topic-vote-upgrade.sql','radar-topic-vote-cap4-upgrade.sql'])await db.exec(fs.readFileSync(f,'utf8'));
 if(fs.existsSync(migration))await db.exec(fs.readFileSync(migration,'utf8'));
 await db.exec(`create or replace function radar_meeting_private.slot_now() returns timestamp language sql stable set search_path='' as $$ select current_setting('test.slot_kst')::timestamp $$;`);
 const roles=['muse','keyring','instinct','pickle','admin','gemini'];
 const ids=Object.fromEntries(roles.map((r,i)=>[r,'00000000-0000-0000-0000-00000000000'+(i+1)]));
 for(const r of roles){await db.query("insert into auth.users values ($1)",[ids[r]]);await db.query("insert into production_private.members(user_id,role) values ($1,$2)",[ids[r],r]);}
 const as=async r=>{await db.exec('reset role; set role '+(r==='anon'?'anon':'authenticated'));await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[r]||'']);};
 const now=t=>db.query("select set_config('test.slot_kst',$1,false)",['2026-12-05 '+t]);
 const result=async (sql,q=[])=> (await db.query(sql,q)).rows[0]?.v;
 const q=(a,b,s,p)=>result("select public.radar_topic_slot_write('2026-12-05',$1,$2,$3,$4) as v",[a,b,s,p]);
 const list=()=>result("select public.radar_topic_list('2026-12-05') as v");
 await as('muse');await now('06:21');
 assert.equal((await list()).slots.length,12);
 assert.equal((await result("select public.radar_topic_list('2026-12-04') as v")).slots,undefined);
 const a=await q('propose','bbinvest_',1,{topic:'독자 질문 A',reason:'중복 확인',review:'기존 글 비교'});
 const b=await q('propose','bbinvest_',2,{topic:'독자 질문 B',reason:'중복 확인',review:'기존 글 비교'});
 assert.notEqual(a,b);
 await assert.rejects(q('propose','bbinvest_',2,{topic:'독자 질문 A',reason:'근거',review:'검토'}),/duplicate topic/);
 await as('gemini');await assert.rejects(q('propose','bbinvest_',1,{topic:'C',reason:'근거',review:'검토'}),/participant required/);
 await as('keyring');await now('08:10');
 await assert.rejects(q('vote','bbinvest_',1,{proposal_id:b,reason:'잘못된 슬롯'}),/invalid candidate/);
 await q('vote','bbinvest_',1,{proposal_id:a,reason:'제안 A'});
 await q('vote','bbinvest_',2,{proposal_id:b,reason:'제안 B'});
 await assert.rejects(q('vote','bbinvest_',2,{proposal_id:b,reason:'두번째 투표'}),/duplicate/);
 await as('muse');await assert.rejects(q('vote','bbinvest_',1,{proposal_id:a,reason:'본인 표'}),/self/);
 await as('instinct');await now('09:01');
 const choices=Object.fromEntries((await list()).slots.map(x=>[x.blog_id+'|'+x.slot,{reason:'후보 없음'}]));
 choices['bbinvest_|1']={proposal_id:a};choices['bbinvest_|2']={proposal_id:b};
 await q('finalize',null,null,{choices});
 const completed=await list();
 assert.equal(completed.results.bbinvest_.current_count,2);
 assert.deepEqual(completed.results.bbinvest_.topics,['독자 질문 A','독자 질문 B']);
 assert.equal(completed.slots.find(x=>x.blog_id==='bbinvest_'&&x.slot===1).result.ledger_id,completed.date+'|bbinvest_|1');
 assert.equal(completed.results.within718.current_count,0);
 await as('anon');await assert.rejects(list(),/permission denied/);
 }finally{await db.close()}
});
