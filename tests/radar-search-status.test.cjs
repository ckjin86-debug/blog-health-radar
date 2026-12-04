const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const html = readFileSync('docs/index.html', 'utf8');
const start = html.indexOf('  function rankActual()');
const before = html.lastIndexOf('  function rankObservationStamp(', start);
const end = html.indexOf('  function benchmarkView()', start);
const rankCode = html.slice(before < 0 ? start : before, end);
const helper = (name, next) => html.slice(html.indexOf('  function ' + name + '(', html.indexOf('<script>', html.indexOf('</script>'))), html.indexOf('  function ' + next + '(', html.indexOf('<script>', html.indexOf('</script>'))));
const url = 'https://blog.naver.com/bbinvest_/224453533926';

function render(posts) {
  const ctx = {
    URL, rankPosts: {posts, generatedAt:'2026-12-03T14:11:00+09:00'}, rankFilter:'전체', rankText:'', rankLimit:20,
    head:()=>'', empty:x=>x, syncStatus:x=>x,
    syncTime:()=> '동기화 14:21',
    block:(_title,_subtitle,content)=>content,
    bars:items=>items.map(({label,value})=>label+'='+value).join(' | '),
    metric:(label,value)=>label+'='+value,
    table:(_headers,rows)=>rows.join('\n'),
    row: cells=>cells.join(' | '),
  };
  return vm.runInNewContext(helper('esc','pct')+helper('instant','day')+helper('naverURL','metric')+rankCode+'rankActual()',ctx);
}

test('unlinked, unmeasured and observed misses never share one search status',()=>{
  const rows=render([
    {title:'미연결 글',status:'발행대기'},
    {title:'미측정 글',logNo:'123',ranking:{d1:0}},
    {title:'제목 관측 글',postUrl:url,latestObservation:{result:'TITLE_SEARCH_NOT_FOUND',checkedAt:46359.57847222222}},
    {title:'쿼리 관측 글',postUrl:url,latestObservation:{result:'QUERY_NOT_RANKED',checkedAt:'2026-12-03T12:00:00+09:00'}},
    {title:'검색면 누락 글',postUrl:url,latestObservation:{result:'POST_NOT_FOUND'}},
    {title:'순위 글',postUrl:url,latestObservation:{result:'RANKED',integratedSearch:{positionInSurface:3}},ranking:{d1:3}},
    {title:'미확인 글',postUrl:url,latestObservation:{result:'<unknown>'}},
  ]);
  assert.match(rows,/미추적 · 글 미연결=1/);
  assert.match(rows,/미측정=1/);
  assert.match(rows,/제목 미발견=1/);
  assert.match(rows,/키워드 순위 밖=1/);
  assert.match(rows,/미노출 \(해당 검색면\)=1/);
  assert.match(rows,/최신 순위 확인=1/);
  assert.match(rows,/최신 TOP3=1/);
  assert.match(rows,/원본 상태: 발행대기/);
  assert.match(rows,/2026-12-03 13:53 \(원본 표 시각\)/);
  assert.match(rows,/2026\. 12\. 03\. 12:00/);
  assert.match(rows,/원본 생성.*14:11.*레이더 갱신.*14:21/);
  assert.doesNotMatch(rows,/\| 0(?:\s|$)/);
  assert.doesNotMatch(rows,/<unknown>/);
});
