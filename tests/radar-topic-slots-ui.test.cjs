const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
test('ownership and one-candidate inputs are rendered per slot, not per blog bundle', ()=>{
 const c={window:{}};vm.runInNewContext(fs.readFileSync('docs/radar-topic-slots.js','utf8'),c);
 const slots=[{blog_id:'bbinvest_',slot:1,owner:'instinct',proposals:[]},{blog_id:'bbinvest_',slot:2,owner:'pickle',proposals:[]}];
 const html=c.window.RadarTopicSlots.render({role:'muse',phase:'registration',slots},true);
 assert.match(html,/BB.*1편.*인스팅트/);
 assert.match(html,/BB.*2편.*피클/);
 assert.equal((html.match(/name="topic"/g)||[]).length,2);
 assert.doesNotMatch(html,/name="count"/);
 assert.match(html,/드라이브/);
});
