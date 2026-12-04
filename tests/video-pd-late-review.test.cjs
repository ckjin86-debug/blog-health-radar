const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {PGlite} = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const migration = 'supabase/migrations/20261206_production_v4_late_review.sql';
const day = '2026-12-04';
const ids = {muse:'00000000-0000-0000-0000-000000000001',gemini:'00000000-0000-0000-0000-000000000002',instinct:'00000000-0000-0000-0000-000000000003',admin:'00000000-0000-0000-0000-000000000004'};

test('reviewer can submit after 08:00 on the assigned date and past/early/duplicate/own/admin submissions stay blocked',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth;
   create table auth.users(id uuid primary key);
   grant usage on schema auth to authenticated;
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  for(const file of ['20261130_production_v4_security.sql','20261202_production_v4_video_pd_review.sql']) await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  if(fs.existsSync(migration))await db.exec(fs.readFileSync(migration,'utf8'));
  const pilot='supabase/migrations/20261207_production_v4_pd_review_pilot.sql';
  if(fs.existsSync(pilot))await db.exec(fs.readFileSync(pilot,'utf8'));
  await db.exec(`create or replace function production_private.video_pd_today() returns date language sql stable set search_path='' as $$ select current_setting('test.day')::date $$;
   create or replace function production_private.video_pd_time() returns time language sql stable set search_path='' as $$ select current_setting('test.kst')::time $$;`);
  for(const [role,id] of Object.entries(ids)){
   await db.query('insert into auth.users values ($1)',[id]);
   await db.query('insert into production_private.members(user_id,role) values ($1,$2)',[id,role]);
  }
  await db.query("insert into production_private.video_pd_reports(production_date,channel,channel_name,producer_role,pd_role,has_youtube,has_clip,config_version,topic,direction,rationale,improvement,actor) values ('2026-12-03','bb','BB','gemini','instinct',true,true,1,'topic','dir','why','none',$1)",[ids.instinct]);
  await db.query("insert into production_private.video_pd_links(report_id,platform,state,video_url,published_date,review_date,note,actor) values (1,'youtube','posted','https://youtu.be/example','2026-12-03',$2,'',$1),(1,'clip','posted','https://naver.me/example','2026-12-03','2026-12-03','',$1)",[ids.instinct,day]);
  const as=async r=>{await db.exec('reset role; set role '+(r==='anon'?'anon':'authenticated'));await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[r]||'']);};
  const on=date=>db.query("select set_config('test.day',$1,false)",[date]);
  const at=t=>db.query("select set_config('test.kst',$1,false)",[t]);
  const review=(link=1)=>db.query("select public.production_v4_video_pd_review($1,'full','Observed','Opinion','Suggestion') as id",[link]);
  await as('muse'); await on(day); await at('08:23');
  let res=await review(); assert.equal(Number(res.rows[0].id),1);
  await assert.rejects(review(),/duplicate/);
  await assert.rejects(review(2),/review date/);
  await as('instinct'); await assert.rejects(review(),/other AI reviewer/);
  await as('gemini'); await assert.rejects(review(),/other AI reviewer/);
  await as('admin'); await assert.rejects(review(),/AI reviewer/);
  await as('anon'); await assert.rejects(review(),/permission denied/);
  await as('instinct'); await at('07:59'); await assert.rejects(db.query("select public.production_v4_video_pd_decide(1,'noted','read','')"),/08:00/);
  await at('08:24'); await db.query("select public.production_v4_video_pd_decide(1,'noted','read','')");
  await as('muse'); await at('06:59'); await assert.rejects(review(),/07:00/);
  await db.exec('reset role');
  for(const [i,date] of ['2026-12-05','2026-12-07','2026-12-08'].entries()){
   await db.query("insert into production_private.video_pd_reports(production_date,channel,channel_name,producer_role,pd_role,has_youtube,has_clip,config_version,topic,direction,rationale,improvement,actor) values ($1::date-1,'bb','BB','gemini','instinct',true,false,1,'topic','dir','why','none',$2)",[date,ids.instinct]);
   await db.query("insert into production_private.video_pd_links(report_id,platform,state,video_url,published_date,review_date,note,actor) values ($3,'youtube','posted',$4,$1::date-1,$1,'',$2)",[date,ids.instinct,i+2,'https://youtu.be/case'+i]);
  }
  const decide=id=>db.query("select public.production_v4_video_pd_decide($1,'noted','read','')",[id]);
  for(const [i,date] of ['2026-12-05','2026-12-07','2026-12-08'].entries()){
   await as('muse'); await on(date); await at('08:15');
   const newId=Number((await review(i+3)).rows[0].id);
   await as('instinct'); await at('08:29:59');
   if(i<2){
    await assert.rejects(decide(newId),/08:30/);
    await at('08:30');
   }
   await decide(newId);
   if(i===0){
    await on('2026-12-06');await at('00:01');await decide(newId);
   }
  }
 }finally{await db.close()}
});

async function show(time, role='muse', reviewDate=day, reviews=[], today=day, includeLink=true, linkState='posted'){
 const el={isConnected:true,addEventListener(){}};
 const context={window:{},URL,Date};
 vm.runInNewContext(fs.readFileSync('docs/production/video-pd.js','utf8'),context);
 const links=includeLink?[{id:12,platform:'youtube',state:linkState,video_url:'https://youtu.be/example',review_date:reviewDate,published_date:'2026-12-03',reviews}]:[];
 const reports=[{channel:'bb',channel_name:'BB',id:1,pd_role:'instinct',producer_role:'gemini',has_youtube:true,production_date:'2026-12-03',links,applications:[]}];
 context.window.V4VideoPD.mount(el,async()=>({role,today,time,assignments:[],reports,reviewer_roles:['instinct','gemini','muse']}),today);
 await new Promise(setImmediate);return el.innerHTML;
}
test('review form remains visible on the assigned day after 08:00 and labels late reviews',async()=>{
 assert.match(await show('08:23'),/data-pd-action="review"/);
 assert.match(await show('07:00'),/data-pd-action="review"/);
 assert.doesNotMatch(await show('06:59'),/data-pd-action="review"/);
 assert.doesNotMatch(await show('08:23','muse','2026-12-03'),/data-pd-action="review"/);
 assert.doesNotMatch(await show('08:23','gemini'),/data-pd-action="review"/);
 const entry={author_role:'muse',created_at:'2026-12-03T23:01:00Z',decisions:[]};
 const submitted=await show('08:23','muse',day,[entry]);
 assert.match(submitted,/지연 등록/);
 assert.doesNotMatch(submitted,/data-pd-action="review"/);
});

test('three-day pilot defers PD judgment to 08:30 but accepts reviews and preserves the 08:00 cutoff outside the pilot',async()=>{
 const first='2026-12-05';
 const entry=localTime=>({author_role:'muse',created_at:first+'T'+localTime+':00+09:00',decisions:[]});
 const early=await show('08:20','instinct',first,[entry('08:10')],first);
 assert.match(early,/08:30 PD 판단 시작/);
 assert.doesNotMatch(early,/class="chip">지연 등록/);
 assert.doesNotMatch(early,/data-pd-action="decide"/);
 assert.match(await show('08:20','muse',first,[],first),/data-pd-action="review"/);
 const atBoundary=await show('08:30','instinct',first,[entry('08:30')],first);
 assert.match(atBoundary,/data-pd-action="decide"/);
 assert.match(atBoundary,/class="chip">지연 등록/);
 assert.match(await show('23:59','muse',first,[],first),/data-pd-action="review"/);
 assert.match(await show('08:05','instinct','2026-12-08',[entry('08:20')],'2026-12-08'),/data-pd-action="decide"/);
});
test('publication link absence is not displayed as confirmed non-publication',async()=>{
 assert.match(await show('08:20','instinct',day,[],day,false),/링크 미등록 · 게시 여부 미확인/);
 assert.match(await show('08:20','instinct',day,[],day,true,'missing'),/미게시 또는 확인 불가 · 담당 PD 보고/);
});
