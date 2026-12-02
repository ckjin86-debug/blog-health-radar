const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function mount(date, role='instinct', time='06:30', existing=false, outstanding=0) {
  const shown='2026-12-03', events={}, calls=[];
  const el={isConnected:true,addEventListener:(n,f)=>events[n]=f,querySelector:()=>status};
  const status={};
  const assignment={channel:'bb', name:'BB', pd_role:'instinct', producer_role:'gemini', pending:[], youtube:true, outstanding_reviews:outstanding};
  const reports=existing?[{id:1,channel:'bb',channel_name:'BB',production_date:date,pd_role:'instinct',links:[],applications:[]}]:[];
  class Data { constructor(form){this.values=form.values} get(k){return this.values[k]} }
  const vmEnv={window:{},FormData:Data,Date,URL};
  vm.runInNewContext(fs.readFileSync('docs/production/video-pd.js','utf8'),vmEnv);
  vmEnv.window.V4VideoPD.mount(el,async (name,args)=>{calls.push([name,args]);return {reports,assignments:[assignment],today:shown,date,time,role,config_version:42}},date);
  await new Promise(setImmediate);
  return {el,events,calls,status};
}

test('yesterday can be backfilled by the assigned PD before 08:00, with a reason and no retrospective application',async()=>{
  const {el,events,calls}=await mount('2026-12-02','instinct','06:30',false,2);
  assert.match(el.innerHTML,/누락 제작 보고 사후 등록/);
  assert.match(el.innerHTML,/name="late_reason"[^>]*required/);
  events.submit({preventDefault(){},target:{dataset:{pdAction:'backfill',id:'bb'},values:{topic:'실제 제작 주제',late_reason:'등록 누락'}}});
  await new Promise(setImmediate);
  const [endpoint,payload]=calls[1];
  assert.equal(endpoint,'video_pd_report_backfill');
  assert.equal(payload.p_date,'2026-12-02');
  assert.equal(payload.p_late_reason,'등록 누락');
  assert.ok(!('p_applications' in payload));
});
test('age, wrong role, existing row and today rules remain enforced in the UI',async()=>{
  for(const args of [['2026-11-25'],['2026-12-04'],['2026-12-02','gemini'],['2026-12-02','admin'],['2026-12-02','instinct','08:30',true],['2026-12-03','instinct','08:30',false,2]]){
    const {el}=await mount(...args);
    assert.doesNotMatch(el.innerHTML,/data-pd-action="(?:backfill|report)"/);
  }
  assert.match((await mount('2026-11-26')).el.innerHTML,/누락 제작 보고 사후 등록/);
  assert.doesNotMatch((await mount('2026-12-03')).el.innerHTML,/data-pd-action="report"/);
  assert.match((await mount('2026-12-03','instinct','08:00')).el.innerHTML,/data-pd-action="report"/);
});
