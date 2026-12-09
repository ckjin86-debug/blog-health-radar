const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const html=readFileSync('docs/index.html','utf8');
const data=JSON.parse(readFileSync('docs/data.json','utf8'));
const config=JSON.parse(readFileSync('config/blogs.json','utf8'));
function planner(){
  const c={data,publishingSettings:{},esc:x=>String(x)};
  vm.createContext(c);
  vm.runInContext(html.slice(html.indexOf('  function fixedPublishingQuota('),html.indexOf('  function publishingText(')),c);
  return c;
}
test('WITH and LKJ get two required Naver slots despite cached one-post settings; earlier plans and Blogspot are unchanged',()=>{
  const c=planner();
  const settings={'naver:within718':{status:'trial',count:1},'naver:leejian-':{status:'active',count:1}};
  const prev=c.tomorrowPlan('2026-12-09',settings);
  const next=c.tomorrowPlan('2026-12-10',settings);
  assert.equal(next.error,'');
  assert.equal(next.naver.baseCount,12);
  for(const id of ['within718','leejian-']){
    assert.equal(prev.naver.entries.find(e=>e.id===id).slots.length,1);
    assert.equal(next.naver.entries.find(e=>e.id===id).slots.length,2);
    assert.equal(next.naver.entries.find(e=>e.id===id).status,'active');
    const item=config.naver.channels.find(e=>e.id===id);
    assert.deepEqual([item.daily_target,item.daily_max,item.quota_label],[2,2,'하루 2편']);
  }
  assert.equal(next.blogspot.baseCount,3);
});
test('IN2MAN shows different requirements in both slots; WITH no longer offers a second household post from Dec 10',()=>{
  const c={window:{}};vm.runInNewContext(readFileSync('docs/radar-topic-slots.js','utf8'),c);
  const render=c.window.RadarTopicSlots.render;
  const view=(date,blog_id,slot)=>render({date,role:'riri',phase:'registration',slots:[{blog_id,slot,proposals:[]}]},true);
  assert.match(view('2026-12-10','in2man',1),/향수 또는 위스키 후기형/);
  assert.doesNotMatch(view('2026-12-10','in2man',1),/채택 의무는 아닙니다/);
  assert.match(view('2026-12-10','in2man',2),/시계·만년필/);
  assert.match(view('2026-12-10','within718',2),/생활 해결로 대체하지 않습니다/);
  assert.match(view('2026-12-09','within718',2),/생활 해결로 대체/);
  const final=render({date:'2026-12-10',role:'admin',phase:'awaiting_finalization',slots:[{blog_id:'within718',slot:2,proposals:[]}]},true);
  assert.match(final.split('<fieldset>')[1],/실용 인테리어 비교/);
});
