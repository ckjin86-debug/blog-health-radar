import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
const path='../supabase/migrations/20261215_radar_style_examples.sql';
test('optional article links preserve old posts and reject unsafe links',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated;
    create schema auth; create schema radar_meeting_private;
    revoke all on schema radar_meeting_private from public,anon,authenticated;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create function radar_meeting_private.member_role() returns text language plpgsql stable security definer set search_path='' as $$
    declare r text:=current_setting('test.person',true); begin if auth.uid() is null or r in ('disabled','outsider') then raise exception 'access denied' using errcode='42501'; end if; return r; end $$;`);
  await db.exec(await readFile(new URL(path,import.meta.url),'utf8'));
  const people=['admin','instinct','gemini','muse','pickle','que','keyring','riri','disabled','outsider','anon'];
  const as=async who=>{
   await db.exec('reset role');
   await db.query("select set_config('test.uid',$1,false),set_config('test.person',$2,false)",[who==='anon'?'':'00000000-0000-4000-8000-'+String(people.indexOf(who)+1).padStart(12,'0'),who]);
   await db.exec(who==='anon'?'set role anon':'set role authenticated');
  };
  const q=async (rpc,args=[]) => (await db.query('select public.radar_style_'+rpc+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as data',args)).rows[0].data;
  const draft='  AI 초안\n<script>text only</script>\n', revised='고친 글\n둘째 줄';
  const denied=e=>e.code==='42501';
  for(const who of ['anon','disabled','outsider','riri']){await as(who);await assert.rejects(q('list'),denied)}
  await as('admin');
  await assert.rejects(q('save',[null,'bad','제목',draft,revised]),/작성자/);
  await assert.rejects(q('save',[null,'instinct','제목',draft,' \n ']),/비울 수/);
  await assert.rejects(q('save',[null,'muse','제목',draft,'가'.repeat(30001)]),/30,000/);
  const ids={};
  for(const who of ['instinct','muse','pickle','que']) ids[who]=await q('save',[null,who,'제목 '+who,draft,revised]);
  await assert.rejects(q('reply',[ids.que,'apply','근거','대신 댓글']),denied);
  for(const who of ['instinct','gemini','muse','pickle','que','keyring']){
   await as(who);let own=ids[who==='gemini'?'instinct':who];
   const rows=(await q('list')).examples;
   assert.equal(rows.length,4);assert.equal(rows[0].original,draft);assert.equal(rows[0].revised,revised);
   assert.equal(rows[0].operator_id,undefined);
   await assert.rejects(q('save',[null,'que','제목',draft,revised]),denied);
   await assert.rejects(db.query('select * from radar_meeting_private.style_examples'),denied);
   if(!own)await assert.rejects(q('reply',[ids.que,'apply','근거','해당 없음']),denied);
   if(own){
    await assert.rejects(q('reply',[ids.instinct,'apply','  ','방향']),/비울 수/);
    await q('reply',[ids.instinct,'apply','독자 질문에 바로 답합니다.','첫 문단에서 결론을 먼저 씁니다.']);
    await q('reply',[ids.instinct,'partial','비교 글에는 예외도 필요합니다.','다음 글 첫 문단에서 결론을 먼저 씁니다.']);
   }
  }
  await db.exec('reset role');
  const migration='../supabase/migrations/20261216_radar_style_editor_feedback.sql';
  await db.exec(await readFile(new URL(migration,import.meta.url),'utf8'));
  await as('admin');
  const older=(await q('list')).examples.find(x=>x.id===ids.instinct);
  assert.equal(older.original,draft);assert.equal(older.replies.length,5);assert.equal(older.feedback,'');
  const arg=(id,who,original,revised,opinion,blog='')=>[id,who,blog,'제목',original,revised,opinion];
  const save=(...x)=>q('save_feedback',arg(...x));
  const opinion='첫 문단에 답을 쓰고, 예외 조건을 덧붙이면 좋겠어요.';
  const note=await save(null,'general','','',opinion);
  const mix=await save(null,'pickle',draft,revised,opinion,'in2man');
  await assert.rejects(save(null,'general','','',opinion,'unknown'),/블로그 ID/);
  const pair=await save(null,'muse',draft,revised,'');
  const noteWithOriginal=await save(null,'que',draft,'',opinion);
  await assert.rejects(save(null,'general','','','  '),/입력/);
  await assert.rejects(save(null,'muse','','수정본',opinion),/원문/);
  await assert.rejects(save(null,'muse',draft,'',''),/입력/);
  await q('save',[mix,'pickle','예전 탭으로 수정',draft,revised]);
  let list=(await q('list')).examples;
  assert.equal(list.find(x=>x.id===mix).feedback,opinion);assert.equal(list.find(x=>x.id===mix).blog_id,'in2man');
  assert.equal(list.find(x=>x.id===noteWithOriginal).original,draft);
  assert.equal(list.find(x=>x.id===pair).feedback,'');
  await save(note,'general','','','업데이트한 의견');
  await as('muse');
  await assert.rejects(save(note,'general','','','타인 수정'),denied);
  await q('reply',[note,'partial','근거','다른 글에만 적용']);
  list=(await q('list')).examples;
  assert.equal(list.find(x=>x.id===note).feedback,'업데이트한 의견');assert.equal(list.find(x=>x.id===note).blog_id,'');
  assert.equal(list.find(x=>x.id===note).replies[0].role,'muse');
  await as('anon');await assert.rejects(q('list'),denied);
  await db.exec('reset role');
  const linkMigration='../supabase/migrations/20261217_radar_style_article_url.sql';
  await db.exec(await readFile(new URL(linkMigration,import.meta.url),'utf8'));
  const url='https://blog.naver.com/in2man/224505069983?from=radar#article';
  const saveLink=(id,link)=>q('save_feedback_link',[id,'pickle','in2man','블로그 의견','','','링크와 함께 의견',link]);
  await as('admin');
  assert.equal((await q('list')).examples.find(x=>x.id===mix).source_url,'');
  await saveLink(mix,'  '+url+'  ');
  assert.equal((await q('list')).examples.find(x=>x.id===mix).source_url,url);
  await save(mix,'pickle',draft,revised,opinion,'in2man');
  assert.equal((await q('list')).examples.find(x=>x.id===mix).source_url,url);
  for(const bad of ['javascript:alert(0)','data:text/html,x','//blog.naver.com','https://name@blog.naver.com','https://blog.naver.com/bad path','https://bad.example'+String.fromCharCode(92)+'@example.com','https://']){
   await assert.rejects(saveLink(mix,bad),/블로그 글 링크/);
  }
  await as('muse');
  await assert.rejects(saveLink(mix,url),denied);
  assert.equal((await q('list')).examples.find(x=>x.id===mix).source_url,url);
  await as('admin');
  await saveLink(mix,'');
  assert.equal((await q('list')).examples.find(x=>x.id===mix).source_url,'');
 }finally{await db.close()}
});
