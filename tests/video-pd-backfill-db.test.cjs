const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const read = (file) => fs.readFileSync('supabase/migrations/'+file,'utf8');
const ids={instinct:'00000000-0000-0000-0000-000000000001',gemini:'00000000-0000-0000-0000-000000000002',admin:'00000000-0000-0000-0000-000000000003',muse:'00000000-0000-0000-0000-000000000004'};

test('backfill saves the actual date and reason without weakening normal reports or assignment', async () => {
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key); grant usage on schema auth to authenticated;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;`);
  await db.exec(read('20261130_production_v4_security.sql'));
  await db.exec(read('20261202_production_v4_video_pd_review.sql'));
  if(fs.existsSync('supabase/migrations/20261205_production_v4_pd_backfill.sql')) await db.exec(read('20261205_production_v4_pd_backfill.sql'));
  await db.exec(`create or replace function production_private.video_pd_today() returns date language sql stable set search_path='' as $$ select date '2026-12-03' $$;
  create or replace function production_private.video_pd_time() returns time language sql stable set search_path='' as $$ select coalesce(nullif(current_setting('test.kst_time',true),'')::time, time '06:30') $$;`);
  for(const [role,id] of Object.entries(ids)){
   await db.query('insert into auth.users values ($1)',[id]);
   await db.query('insert into production_private.members(user_id,role) values ($1,$2)',[id,role]);
  }
  const weekly=Array.from({length:7},()=>({bb:{owner:'gemini'},daily:{owner:'gemini'},jian:{owner:'instinct'},skip:{owner:'instinct',skip:true}}));
  await db.query('insert into production_private.config(payload) values ($1)',[{effectiveFrom:'2026-01-01',weekly,channels:[{id:'bb',name:'BB',youtube:'y',clip:'c'},{id:'daily',name:'꼼꼼',clip:'c'},{id:'jian',name:'이지안',youtube:'y'},{id:'skip',clip:'c'}]}]);
  const as=async(role)=>{await db.exec('reset role; set role '+(role==='anon'?'anon':'authenticated'));await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[role]||'']);};
  const late=(date='2026-12-02',channel='bb',reason='등록 누락',version=1)=>db.query("select public.production_v4_video_pd_report_backfill($1,$2,$3,'실제 주제','방향','근거','없음',$4)",[version,date,channel,reason]);
  const today=()=>db.query("select public.production_v4_video_pd_report(1,'2026-12-03','bb','오늘 주제','방향','근거','없음')");
  await as('instinct');
  await late();
  for(const channel of ['daily','jian']) await late('2026-12-02',channel);
  await late('2026-11-26');
  for(const date of [null,'2026-12-03','2026-12-04','2026-11-25']) await assert.rejects(late(date),/backfill date/);
  await assert.rejects(late('2026-12-01','bb','   '),/required text/);
  await assert.rejects(late('2026-12-01','bb','사유',999),/configuration changed/);
  await assert.rejects(late('2026-12-02','skip'),/assigned PD/);
  await assert.rejects(late(),/duplicate/);
  const {rows:[row]}=await db.query("select public.production_v4_video_pd_list('2026-12-02') as value");
  const record=row.value.reports.find(x=>x.channel==='bb');
  assert.equal(record.production_date,'2026-12-02');
  assert.equal(record.late_reason,'등록 누락');
  assert.equal(record.producer_role,'gemini');
  assert.equal(record.pd_role,'instinct');
  assert.ok(record.created_at);
  assert.deepEqual(record.applications,[]);
  await assert.rejects(today(),/today after 08:00/);
  await db.exec("set test.kst_time = '08:00'");
  await today();
  for(const role of ['gemini','admin','muse']){
   await as(role); await assert.rejects(late('2026-12-01'),/assigned PD/);
  }
  await db.exec("reset role; update production_private.members set enabled=false where role='instinct'");
  await as('instinct'); await assert.rejects(late('2026-12-01'),/access denied/);
  await as('anon'); await assert.rejects(late('2026-12-01'),/permission denied/);
 }finally{await db.close()}
});
