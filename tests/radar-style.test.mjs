import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
const path='../supabase/migrations/20261215_radar_style_examples.sql';
test('operators publish examples, all four writers may reply on any example, non-members cannot read',async()=>{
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
  await as('admin');
  let entry=(await q('list')).examples.find(x=>x.source_role==='instinct');
  assert.deepEqual(entry.replies.map(r=>r.role).sort(),['gemini','instinct','muse','pickle','que']);
  assert.ok(entry.replies.every(r=>r.direction.startsWith('다음 글')&&r.stance==='partial'&&r.author_id===undefined));
  await q('save',[ids.instinct,'instinct','제목 수정',draft,'다시 다듬기']);
  entry=(await q('list')).examples.find(x=>x.source_role==='instinct');
  assert.equal(entry.revised,'다시 다듬기');assert.equal(entry.replies.length,5);
 }finally{await db.close()}
});
