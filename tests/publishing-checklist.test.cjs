const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require(process.env.JSDOM_MODULE || 'jsdom');

const html = readFileSync('docs/index.html', 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const data = JSON.parse(readFileSync('docs/data.json', 'utf8'));

async function radar(today, storage = {}) {
  const dom = new JSDOM(html, { url:'https://radar.test/', runScripts:'outside-only' });
  const { window } = dom;
  window.Date.now = () => Date.parse(today + 'T12:00:00+09:00');
  Object.entries(storage).forEach(([key, value]) => window.localStorage.setItem(key, value));
  window.fetch = async () => ({ ok:true, json:async () => data });
  window.eval(script);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(window.document.querySelectorAll('.publish-plan').length, 2);
  return dom;
}

test('Naver rows have an independent manual reservation checkbox, preserved on reload only for that plan date', async () => {
  function boxes(dom) {
    const [naver, blogspot] = dom.window.document.querySelectorAll('.publish-plan');
    assert.equal(blogspot.querySelectorAll('input[type=checkbox]').length, 0);
    return Array.from(naver.querySelectorAll('.pub-slot input[type=checkbox]'));
  }
  const site = await radar('2026-12-03');
  const first = boxes(site);
  assert.equal(first.length, 10);
  assert.equal(first.filter(box => box.checked).length, 0);
  first[0].click();
  first[7].click();
  assert.equal(first.filter(box => box.checked).length, 2);
  assert.match(site.window.document.querySelector('.pub-timeline').textContent, /2\/10/);
  const same = await radar('2026-12-03', {...site.window.localStorage});
  const saved = boxes(same);
  assert.deepEqual(saved.map(box => box.checked), first.map(box => box.checked));
  saved[0].click();
  const reopened = await radar('2026-12-03', {...same.window.localStorage});
  assert.equal(boxes(reopened).filter(box => box.checked).length, 1);
  const next = await radar('2026-12-04', {...reopened.window.localStorage});
  assert.equal(boxes(next).filter(box => box.checked).length, 0);
  for (const dom of [site, same, reopened, next]) dom.window.close();
});

test('Naver uses ten-minute slots, preserving global and same-channel spacing even with Blogspot mixed in', () => {
  const sandbox = { localStorage:{ getItem:() => null } };
  const harness = script.replace(/  document.getElementById\("reload"\)[\s\S]*?\n\}\)\(\);/, 'globalThis.plan = publishingPlan;\n})();');
  vm.runInNewContext(harness, sandbox);
  const source = [...data.naver_channels.map(ch => ({...ch,platform:'네이버'})), ...data.blogspot_channels.map(ch => ({...ch,platform:'블로그스팟'}))];
  for (let day = 1; day <= 31; day++) {
    const date = '2026-12-' + String(day).padStart(2,'0');
    const plan = sandbox.plan(source,date);
    assert.equal(plan.error, '');
    assert.equal(plan.slots.length, 13);
    const last = new Map();
    for (const [i, slot] of plan.slots.entries()) {
      assert.ok(slot.minute >= 390 && slot.minute <= 1125);
      if (slot.platform === '네이버') assert.equal(slot.minute % 10, 0, date+' '+slot.name);
      if (i) assert.ok(slot.minute - plan.slots[i-1].minute >= 60);
      if (last.has(slot.id)) assert.ok(slot.minute - last.get(slot.id) >= 300);
      last.set(slot.id, slot.minute);
    }
  }
  const specific = sandbox.plan(source,'2026-12-04');
  // Owner's 06:35/15:45 examples and unchanged 09:40 one.
  const naver = specific.slots.filter(slot => slot.platform === '네이버');
  assert.deepEqual(Array.from(naver, slot => slot.minute),
    [390,450,510,580,760,820,940,1000,1060,1120]);
});
