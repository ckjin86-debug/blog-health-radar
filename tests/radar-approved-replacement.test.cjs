const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const c={window:{}};vm.runInNewContext(read('docs/radar-topic-slots.js'),c);
const render=c.window.RadarTopicSlots.render;
const fixture={date:'2026-12-13',role:'admin',phase:'finalized',replacements:{'leejian-|2':[{topic:'<월세>',reason:'마감 후 승인',approved_at:'2026-12-13T02:02:00Z',approved_by:'운영자'}]},slots:[
 {blog_id:'leejian-',slot:2,owner:'click',mode:'direct',result:{reason:'등록 마감'},proposals:[]},
 {blog_id:'day_of_mylife',slot:1,owner:'keyring',mode:'direct',proposals:[]},
 {blog_id:'day_of_mylife',slot:2,owner:'keyring',mode:'vote',proposals:[{id:1,mine:true,topic:'내 안'},{id:2,members:[{mine:true}],topic:'공동 안'},{id:3,topic:'동료 안'}]}]};
test('production replacement is separate from original vacant result and escaped',()=>{
 const h=render(fixture,true);
 assert.match(h,/운영자 승인 대체/); assert.match(h,/&lt;월세&gt;/); assert.match(h,/공석.*등록 마감/);
 assert.match(h,/data-slot-action="replacement"/);
 assert.doesNotMatch(render({...fixture,role:'instinct'},true),/data-slot-action="replacement"/);
 assert.doesNotMatch(render({...fixture,phase:'voting'},true),/data-slot-action="replacement"/);
});
test('own and co-proposed candidates stay visible but are unvotable',()=>{
 const h=render({...fixture,role:'keyring',phase:'voting'},true);
 assert.match(h,/내 안.*본인 제안 · 투표 불가/); assert.match(h,/공동 안.*공동 제안 · 투표 불가/);
 assert.doesNotMatch(h,/<option value="[12]">/); assert.match(h,/<option value="3">/);
});
test('labels distinguish round date, slot method, and planned pause',()=>{
 assert.doesNotMatch(read('docs/radar-topic-vote.js'),/주제 투표 · '\+VERSION/);
 assert.match(read('docs/radar-hub.js'),/절차는 블로그별 슬롯 표시/);
 assert.match(read('docs/index.html'),/계획상 중단/);
});
