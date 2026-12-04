const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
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

test('pilot fits twelve Naver slots and three unchanged Blogspot slots', async () => {
  const baseline = await radar('2026-12-04');
  const site = await radar('2026-12-05');
  const plan = dom => dom.window.document.querySelectorAll('.publish-plan');
  const times = section => [...section.querySelectorAll('.pub-slot time')].map(x => x.textContent);
  try {
    const doc=site.window.document;
    for(const [p,expect] of [12,3].entries()){
      const section=plan(site)[p];
      assert.equal(section.querySelector('.errbox'),null);
      const entries=[...section.querySelectorAll('.pub-slot')];
      assert.equal(entries.length,expect);
      const lastByBlog=new Map();let last;
      for(const entry of entries) {
        const [h,m]=entry.querySelector('time').textContent.split(':').map(Number);
        const minute=h*60+m, blog=entry.querySelector('span').textContent;
        if(p===0)assert.equal(minute%10,0);
        assert.ok(minute>=390 && minute<=(p===0?1120:1125));
        if(last!==undefined)assert.ok(minute-last>=60);
        if(lastByBlog.has(blog))assert.ok(minute-lastByBlog.get(blog)>=300);
        last=minute;lastByBlog.set(blog,minute);
      }
    }
    assert.equal(times(plan(baseline)[0]).length,10);
    const before=times(plan(site)[1]);
    const s=doc.querySelector('#publishingSettingsForm');
    const withCount=s.elements['naver:within718-count'];
    assert.equal(withCount.value,'2');
    withCount.value='1';
    s.dispatchEvent(new site.window.Event('submit',{bubbles:true,cancelable:true}));
    assert.equal(times(plan(site)[0]).length,11);
    assert.deepEqual(times(plan(site)[1]),before);
  } finally {baseline.window.close();site.window.close();}
});
