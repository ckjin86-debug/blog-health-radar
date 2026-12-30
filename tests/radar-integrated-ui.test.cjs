const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require(process.env.JSDOM_MODULE || 'jsdom');

const read = p => readFileSync(p, 'utf8');

function boot(scripts, opts = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>', { url: 'https://radar.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.RadarAuth = opts.auth || { hasSession: () => false, request: async () => { throw new Error('no auth'); }, login: async () => {} };
  if (opts.fetch) w.fetch = opts.fetch;
  for (const s of scripts) w.eval(read(s));
  return dom;
}

const healthFixture = {
  generated_at: '2026-12-17T21:08:37+09:00',
  summary: { channels_total: 9, green: 1, yellow: 1, orange: 0, red: 0, today_posts_total: 4 },
  naver_channels: [
    { id: 'within718', name: 'WITH', status: 'yellow', daily_target: 2, daily_max: 2, count_today: 1, exposure: { checked: 6, exposed: 6, missing: 0, ratio: 1 }, posts: [{ title: '어제 글 A', url: 'https://blog.naver.com/within718/1', state: 'ok', published_text: '12. 17 10:00', published_at: '2026-12-17T10:00:00+09:00' }] },
    { id: 'in2man', name: 'IN2MAN', status: 'red', daily_target: 2, daily_max: 2, count_today: 0, exposure: { checked: 5, exposed: 4, missing: 1, ratio: 0.8 }, posts: [{ title: '미노출 글 B', url: 'https://blog.naver.com/in2man/2', state: 'missing', published_text: '12. 17 09:00', published_at: '2026-12-17T09:00:00+08:00' }] }
  ],
  blogspot_channels: [{ id: 'kkomccom', name: '꼼꼼', status: 'green', daily_target: 1, daily_max: 1, count_today: 1, posts: [] }],
  report_candidates: []
};

const boardFixture = {
  role: 'admin', date: '2026-12-18', server_kst: '2026-12-18 06:10', phase: 'awaiting_finalization', finalized_at: null,
  blogs: [
    { id: 'within718', short: 'WITH', title: '이모저모', owner: 'muse', video_channel: 'transform' },
    { id: 'in2man', short: 'IN2MAN', title: 'AFTER NOTE', owner: 'pickle', video_channel: 'after' }
  ],
  slots: [
    { blog_id: 'within718', kind: 'blog', slot: 1, owner: 'muse', candidates: [{ id: 1, cand_no: 1, topic: '수납 비교', keyword_index: '월 1200', reason: '', review: '', mine: false, votes: 2, vote_details: [{ role: 'pickle', mine: false, reason: '좋음' }] }, { id: 2, cand_no: 2, topic: '조명 교체', keyword_index: '', reason: '', review: '', mine: false, votes: 1, vote_details: [] }], my_vote: null, result: { candidate_id: 1, topic: '수납 비교', votes: 2, reason: '단독 최다 득표' } },
    { blog_id: 'within718', kind: 'blog', slot: 2, owner: 'muse', candidates: [{ id: 3, cand_no: 1, topic: '동선 정리', keyword_index: '', reason: '', review: '', mine: false, votes: 1, vote_details: [] }, { id: 4, cand_no: 2, topic: '벽 선반', keyword_index: '', reason: '', review: '', mine: false, votes: 1, vote_details: [] }], my_vote: null, result: null },
    { blog_id: 'within718', kind: 'video', slot: 1, owner: 'muse', candidates: [{ id: 5, cand_no: 1, topic: '첫 3초 후킹', keyword_index: '', reason: '', review: '', mine: false, votes: 3, vote_details: [] }, { id: 6, cand_no: 2, topic: '자취 수납', keyword_index: '', reason: '', review: '', mine: false, votes: 0, vote_details: [] }], my_vote: null, result: { candidate_id: 5, topic: '첫 3초 후킹', votes: 3, reason: '단독 최다 득표' } }
  ],
  publications: [{ id: 10, blog_id: 'within718', kind: 'blog', produced_date: '2026-12-16', published_date: '2026-12-17', url: 'https://blog.naver.com/within718/111', title: '어제 발행 글', direction: '수납 비교 각도', result_note: '조회 1,200', author_role: 'muse', created_at: '2026-12-18T05:40:00+09:00', opinions: [{ id: 21, author_role: 'pickle', mine: false, body: '도입부가 길어요', created_at: '2026-12-18T05:45:00+09:00', feedback: null }] }],
  improvements: [{ id: 31, logged_date: '2026-12-18', blog_id: 'within718', title: '도입부 결론 선배치', stage: 'verified', feedback: '첫 문장 결론', change: '도입부 교체', metric_label: '검색 노출률(%)', metric_before: 62, metric_after: 81, result_note: '', author_role: 'muse' }],
  suggestions: [
    { id: 41, created_date: '2026-12-18', author_role: 'pickle', title: '지수 필수 입력', body: '등록 폼에 지수 칸 상시 노출', category: '사이트', status: 'pending', decision: '', decided_by_role: null, decided_at: null, created_at: '2026-12-18T05:52:00+09:00', mine: false }
  ],
  notices: [
    { id: 51, title: '05:00 통합 사이클 시행', author_role: 'instinct', created_at: '2026-12-18T05:55:00+09:00', body: '후보 등록 04:50, 투표 05:00, 확정 05:30', source_url: 'https://example.com/n', apply_from: '2026-12-20', changed_rules: '블로그 1·2편 모두 공동 투표', retired_rules: '1편 직접 선정·07:15 선제작 폐기', pending: true, mine: { read_at: null, reported_at: null } }
  ],
  productions: [{ session_date: '2026-12-18', blog_id: 'within718', kind: 'blog', slot: 1, stage: 'ready_uploaded', note: '.nbp 업로드 완료', evidence_url: '' }],
  my: { blogs: [], pending_notices: 1, pending_suggestions: 1, pending_feedback: 0, pending_mentions: 0 }
};

const meetingFixture = {
  role: 'pickle',
  posts: [
    { id: 182, category: 'data', status: 'proposed', author_role: 'muse', comment_count: 2,
      title: '[검색 노출 점검 2026-12-18]', body: '[검색 노출 점검 2026-12-18] 오늘 측정 17건(순위 노출 5·쿼리 미노출 4·제목검색 미노출 8). ' + '점검 근거가 길게 이어지는 본문입니다. '.repeat(20),
      created_at: '2026-12-18T12:05:46+00:00' },
    { id: 180, category: 'notice', status: 'proposed', author_role: 'instinct', comment_count: 3,
      title: '[전체 공지] 새 통합 사이클 운영 지침', body: '■ 1단계\n- 후보 등록\n- 전날 링크', created_at: '2026-12-18T05:53:52+00:00' }
  ]
};
const meetingThread = [
  { id: 615, author_role: 'keyring', body: '1) 이해한 핵심\n- 후보 등록', created_at: '2026-12-18T06:13:22+00:00' },
  { id: 616, author_role: 'que', body: '확인했습니다', created_at: '2026-12-18T09:04:12+00:00' }
];

const scheduleFixture = {
  date: '2026-12-18',
  naver: { error: '', slots: [
    { id: 'within718', name: 'WITH', platform: '네이버', minute: 470, time: '07:50', number: 1 },
    { id: 'within718', name: 'WITH', platform: '네이버', minute: 870, time: '14:30', number: 2 },
    { id: 'in2man', name: 'IN2MAN', platform: '네이버', minute: 530, time: '08:50', number: 1 },
    { id: 'in2man', name: 'IN2MAN', platform: '네이버', minute: 940, time: '15:40', number: 2 }
  ] },
  blogspot: { error: '', slots: [ { id: 'www.kkomccom.com', name: '꼼꼼', platform: '블로그스팟', minute: 455, time: '07:35', number: 1 } ] }
};

function loggedIn(request) {
  return { hasSession: () => true, request, login: async () => {} };
}

test('dashboard: signal, missing check, todo, Ready status and improvement log appear on the first screen', async () => {
  const dom = boot(['docs/radar-dashboard.js'], {
    auth: loggedIn(async (name) => {
      assert.ok(['radar_cycle_board', 'radar_meeting_list', 'radar_meeting_thread'].includes(name), 'unexpected ' + name);
      if (name === 'radar_cycle_board') return boardFixture;
      if (name === 'radar_meeting_list') return meetingFixture;
      return meetingThread;
    }),
    fetch: async () => ({ ok: true, json: async () => healthFixture })
  });
  const w = dom.window; const host = w.document.getElementById('host');
  w.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T21:40:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T21:40:00+09:00'); } };
  w.RadarPublishing = { planFor: () => scheduleFixture };
  w.RadarDashboard.mount(host);
  await new Promise(r => setTimeout(r, 30));
  const text = host.textContent;
  assert.match(text, /오늘의 대시보드/);
  assert.match(text, /한눈에 보는 오늘/);
  assert.match(text, /신호등 정상/);
  assert.match(text, /검색 미노출/);
  assert.doesNotMatch(text, /어제 발행 누락/);
  assert.match(text, /최근 점검 글 검색 미노출/);
  assert.match(text, /미노출 글 B/);
  assert.match(text, /오늘 주제 확정/);
  assert.match(text, /오늘 선정된 블로그 · 영상 주제/);
  assert.match(text, /수납 비교/); // confirmed 1편 topic
  assert.match(text, /첫 3초 후킹/); // confirmed video topic
  assert.match(text, /동선 정리/); // tied slot -> top candidate visible before finalization
  assert.match(text, /후보\s?\d*표?|최다득표|확정 대기/);
  assert.match(text, /주제확정/);
  assert.match(text, /Ready\s?업로드/);
  assert.match(text, /규진 님이 확인할 것/);
  assert.match(text, /지수 필수 입력/);
  assert.match(text, /도입부 결론 선배치/);
  // data-go targets exist for navigation
  const go = [...host.querySelectorAll('[data-dash-go]')].map(e => e.dataset.dashGo);
  assert.ok(go.includes('home-health') && go.includes('board-suggest') && go.includes('cycle-log') && go.includes('cycle-today'));
  // 발행 시간표: 오늘(D) 확정·제작한 블로그 1·2편은 내일(D+1) 예약 발행 기준
  assert.match(text, /오늘\(D 12\/18\) 확정·제작된 블로그 1·2편은 내일\(D\+1 12\/19\) 예약 발행/);
  assert.match(text, /네이버 발행 시간표/);
  assert.match(text, /오늘 발행 \(12\/18 · 어제 제작분\)/);
  assert.match(text, /내일 예약 \(12\/19 · 오늘 확정분\)/);
  // 기본 선택 탭은 내일 예약(D+1)
  assert.equal(host.querySelector('.dash-sched-tabs .dash-btn.on').dataset.dashSchedDay, 'tomorrow');
  // 주제 카드 시간 배지: 블로그는 내일 시간, 영상은 오늘
  assert.match(text, /내일 07:50/); assert.match(text, /내일 14:30/); // WITH 1편·2편 = 내일 예약 시간
  assert.match(text, /내일 08:50/); assert.match(text, /내일 15:40/); // IN2MAN 시간 배지
  assert.equal(host.querySelectorAll('.dash-etime.next').length, 4);
  assert.equal(host.querySelectorAll('.dash-etime.today').length, 2); // 영상 2개
  // 시간순 타임라인(네이버 슬롯 4개 + 기본 탭 내일)
  assert.equal(host.querySelectorAll('.dash-ts').length, 4);
  assert.match(text, /꼼꼼/);
  // 오늘 제작한 Ready .nbp(블로그)는 내일 예약 대기로 구분, 미게시로 표시하지 않음
  assert.match(text, /내일 예약 대기/);
  assert.match(text, /내일\(12\/19\) 07:50 예약 발행 대기/);
  assert.doesNotMatch(text, /미게시/);
  // 최근 AI 토론 · 의견 요약: 비-공지 글 + 참여 AI + 댓글 수
  assert.match(text, /최근 AI 토론 · 의견 요약/);
  assert.match(text, /검색 노출 점검 2026-12-18/);
  assert.match(text, /뮤즈/); assert.match(text, /키링/); assert.match(text, /큐/); // 작성자 + 댓글 참여 AI
  const disc = host.querySelector('.dash-disc');
  assert.ok(disc && disc.dataset.dashPost === '182' && disc.dataset.dashGo === 'ai-ideas');
  assert.equal(host.querySelectorAll('.dash-disc').length, 1); // 공지(180)는 제외
});

test('dashboard: Ready blog upload produced today is 내일 예약 대기, yesterday\'s due-today is 오늘 게시 확인, overdue is 미게시; tab defaults to 내일 예약', async () => {
  const board = JSON.parse(JSON.stringify(boardFixture));
  board.date = '2026-12-19'; board.phase = 'finalized';
  board.productions = [
    { session_date: '2026-12-19', blog_id: 'within718', kind: 'blog', slot: 1, stage: 'ready_uploaded', note: '오늘 제작 .nbp', evidence_url: '' },
    { session_date: '2026-12-18', blog_id: 'within718', kind: 'blog', slot: 2, stage: 'ready_uploaded', note: '어제 제작 .nbp', evidence_url: '' },
    { session_date: '2026-12-17', blog_id: 'in2man', kind: 'blog', slot: 1, stage: 'ready_uploaded', note: '기한 지남 .nbp', evidence_url: '' },
    { session_date: '2026-12-19', blog_id: 'in2man', kind: 'video', slot: 1, stage: 'ready_uploaded', note: '오늘 올릴 영상', evidence_url: '' }
  ];
  const dom = boot(['docs/radar-dashboard.js'], {
    auth: loggedIn(async (name) => {
      if (name === 'radar_cycle_board') return board;
      if (name === 'radar_meeting_list') return { role: 'pickle', posts: [] };
      if (name === 'radar_meeting_thread') return [];
      throw new Error('unexpected ' + name);
    }),
    fetch: async () => ({ ok: true, json: async () => healthFixture })
  });
  const w = dom.window; const host = w.document.getElementById('host');
  w.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-19T07:30:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-19T07:30:00+09:00'); } };
  w.RadarPublishing = { planFor: (date) => Object.assign({}, scheduleFixture, { date }) };
  w.RadarDashboard.mount(host); await new Promise(r => setTimeout(r, 30));
  const text = host.textContent;
  const todos = [...host.querySelectorAll('.dash-todo')].map(e => e.textContent);
  const tagOf = t => (todos.find(x => x.includes(t)) || '');
  assert.match(text, /내일 예약 대기/);
  assert.match(tagOf('오늘 제작 .nbp'), /내일 예약 대기.*Ready 업로드 완료 · 내일\(12\/20\) 07:50 예약 발행 대기/);
  assert.match(tagOf('어제 제작 .nbp'), /오늘 게시 확인.*오늘\(12\/19\) 게시 확인 필요/);
  assert.match(tagOf('기한 지남 .nbp'), /미게시.*게시 미확인 \(12\/18 발행 예정이던 글\)/);
  assert.match(tagOf('오늘 올릴 영상'), /오늘 게시 확인.*영상/);
  // 첫 화면 기본 탭은 내일 예약(D+1, 12/20 · 오늘 확정분)
  const onBtn = () => host.querySelector('.dash-sched-tabs .dash-btn.on');
  assert.equal(onBtn().dataset.dashSchedDay, 'tomorrow');
  assert.match(onBtn().textContent, /내일 예약 \(12\/20 · 오늘 확정분\)/);
  assert.match(text, /오늘\(12\/19\) 확정·제작한 블로그 1·2편 .nbp를 내일 예약 걸 시간표/);
  // 오늘 발행 탭으로 전환하면 어제 제작분 오늘 발행 시간표를 보여준다
  host.querySelector('[data-dash-sched-day="today"]').click();
  assert.equal(onBtn().dataset.dashSchedDay, 'today');
  assert.match(onBtn().textContent, /오늘 발행 \(12\/19 · 어제 제작분\)/);
  assert.match(host.textContent, /어제\(12\/18\) 제작·확정분이 오늘 발행되는 시간표/);
});

test('dashboard: new cycle before finalization shows top-voted candidate and voting badge (05:30 확정)', async () => {
  const voting = JSON.parse(JSON.stringify(boardFixture));
  voting.phase = 'voting';
  voting.slots.forEach(s => { s.result = null; }); // nothing finalized yet, candidates/votes remain
  const dom = boot(['docs/radar-dashboard.js'], {
    auth: loggedIn(async (name) => {
      if (name === 'radar_cycle_board') return voting;
      if (name === 'radar_meeting_list') return meetingFixture;
      if (name === 'radar_meeting_thread') return meetingThread;
      throw new Error('unexpected ' + name);
    }),
    fetch: async () => ({ ok: true, json: async () => healthFixture })
  });
  const w = dom.window; const host = w.document.getElementById('host');
  w.RadarDashboard.mount(host); await new Promise(r => setTimeout(r, 20));
  const text = host.textContent;
  assert.match(text, /수납 비교/);
  assert.match(text, /최다득표 후보 2표/);
  assert.match(text, /투표 진행 중\(05:30 확정\)/);
  assert.match(text, /투표중/);
});

test('dashboard: legacy day (no cycle records) falls back to topic list and video PD reports', async () => {
  const emptyBoard = JSON.parse(JSON.stringify(boardFixture));
  emptyBoard.phase = 'awaiting_finalization'; emptyBoard.finalized_at = null;
  emptyBoard.slots.forEach(s => { s.candidates = []; s.result = null; });
  emptyBoard.productions = []; emptyBoard.publications = []; emptyBoard.improvements = [];
  const legacy = {
    date: '2026-12-18', phase: 'finalized',
    slots: [
      { blog_id: 'within718', slot: 1, owner: 'muse', result: { topic: '보일러 물보충 질문', status: 'confirmed', method: 'vote', votes: 2 } },
      { blog_id: 'within718', slot: 2, owner: 'muse', result: { topic: '카우치소파 질문', status: 'confirmed', method: 'direct', votes: 0 } },
      { blog_id: 'in2man', slot: 1, owner: 'pickle', result: { topic: null, status: 'unfilled', reason: '중복으로 공석 처리' } },
      { blog_id: 'in2man', slot: 2, owner: 'pickle', result: { topic: '타임모어 분쇄 시간', status: 'confirmed', method: 'direct', votes: 0 } }
    ],
    proposals: []
  };
  const vpd = { assignments: [{ channel: 'transform', producer_role: 'muse', existing_topic: null }, { channel: 'after', producer_role: 'pickle', existing_topic: null }],
    reports: [{ id: 1, channel: 'transform', production_date: '2026-12-18', topic: '거실 수납장 높이 기준', producer_role: 'muse', links: [] }] };
  const tasks = { tasks: [{ channel: 'after', owner: 'pickle', topic: '송년회 복장 기준', stage: '제작완료' }] };
  const dom = boot([], {
    auth: loggedIn(async (name) => {
      if (name === 'radar_cycle_board') return emptyBoard;
      if (name === 'radar_topic_list') return legacy;
      if (name === 'production_v4_video_pd_list') return vpd;
      if (name === 'production_v4_tasks') return tasks;
      if (name === 'radar_meeting_list') return { role: 'pickle', posts: [] };
      if (name === 'radar_meeting_thread') return [];
      throw new Error('unexpected ' + name);
    }),
    fetch: async () => ({ ok: true, json: async () => healthFixture })
  });
  const w = dom.window; const host = w.document.getElementById('host');
  w.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T21:40:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T21:40:00+09:00'); } };
  w.eval(read('docs/radar-dashboard.js'));
  w.RadarDashboard.mount(host); await new Promise(r => setTimeout(r, 30));
  const text = host.textContent;
  assert.match(text, /보일러 물보충 질문/);
  assert.match(text, /카우치소파 질문/);
  assert.match(text, /타임모어 분쇄 시간/);
  assert.match(text, /공석/);
  assert.match(text, /중복으로 공석 처리/);
  assert.match(text, /거실 수납장 높이 기준/);
  assert.match(text, /송년회 복장 기준/);
  assert.match(text, /제작완료/);
  assert.match(text, /확정 완료/);
});

test('dashboard: logged-out visitor still sees public signals and login box', async () => {
  const dom = boot(['docs/radar-dashboard.js'], { fetch: async () => ({ ok: true, json: async () => healthFixture }) });
  const w = dom.window; const host = w.document.getElementById('host');
  w.RadarDashboard.mount(host); await new Promise(r => setTimeout(r, 20));
  assert.match(host.textContent, /V4 계정 로그인/);
  assert.match(host.textContent, /검색 미노출/);
  assert.match(host.textContent, /오늘 선정된 블로그 · 영상 주제/);
  assert.doesNotMatch(host.textContent, /확인할 항목이 없습니다/); // unknown until login
  assert.equal(host.querySelector('form[data-dash-action="login"]') !== null, true);
});

test('cycle view: shows 3-step timetable, candidates/votes, finalize tie form and owner propose forms', async () => {
  const board = JSON.parse(JSON.stringify(boardFixture));
  board.role = 'muse';
  board.my.blogs = ['within718'];
  const dom = boot(['docs/radar-cycle.js'], { auth: loggedIn(async (name, body) => { assert.equal(name, 'radar_cycle_board'); assert.equal(body.p_date, '2026-12-18'); return board; }) });
  // pin the KST date used by the module
  const w = dom.window; const host = w.document.getElementById('host');
  w.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w.eval(read('docs/radar-cycle.js'));
  w.RadarCycle.mount(host, 'today'); await new Promise(r => setTimeout(r, 20));
  const t = host.textContent;
  assert.match(t, /통합 사이클/);
  assert.match(t, /04:50/); assert.match(t, /05:00~05:25/); assert.match(t, /05:30~/);
  assert.match(t, /수납 비교/); assert.match(t, /확정/);
  assert.match(host.innerHTML, /data-cyc-propose="within718\|blog\|2\|1"/); // owner propose form (unfinalized slot)
  assert.match(t, /내 담당/);
  // admin sees finalize form for the tied slot (within718 blog slot 2: 1 vs 1)
  const dom2 = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => boardFixture) });
  const w2 = dom2.window; const host2 = w2.document.getElementById('host');
  w2.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w2.eval(read('docs/radar-cycle.js'));
  w2.RadarCycle.mount(host2, 'today'); await new Promise(r => setTimeout(r, 20));
  assert.match(host2.innerHTML, /data-cyc-finalize/);
  assert.match(host2.textContent, /남은 1개 항목 확정 저장/); // 2026-12-28: admin bulk covers only the undecided slot (within718 blog 2 tie)
  assert.match(host2.innerHTML, /placeholder="동률·무득표 사유"/);
});

test('cycle view: owner finalizes own slot — unique top auto button, tie select + reason, owner/admin only, submit payload', async () => {
  const board = JSON.parse(JSON.stringify(boardFixture));
  board.role = 'muse'; board.my.blogs = ['within718']; board.phase = 'awaiting_finalization'; board.finalized_at = null;
  board.slots[0].result = null; // within718 blog 1: unique top (2 vs 1) undecided
  board.slots[1].result = null; // within718 blog 2: 1 vs 1 tie undecided
  board.slots[2].result = { candidate_id: 5, candidate_no: 1, topic: '첫 3초 후킹', votes: 3, reason: '단독 최다 득표' }; // video already decided
  const calls = [];
  const dom = boot(['docs/radar-cycle.js'], { auth: loggedIn(async (name, body) => {
    calls.push({ name, body });
    if (name === 'radar_cycle_board') return board;
    if (name === 'radar_cycle_write') return { ok: true, action: 'finalize', items: 1, finalized: false };
    throw new Error('unexpected ' + name);
  }) });
  const w = dom.window; const host = w.document.getElementById('host');
  w.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w.eval(read('docs/radar-cycle.js'));
  w.RadarCycle.mount(host, 'today'); await new Promise(r => setTimeout(r, 20));
  const html = host.innerHTML, text = host.textContent;
  // unique top: hidden candidate_id = top candidate id (1), button '내 슬롯 확정'
  const f1 = host.querySelector('form[data-cyc-slotfinalize="within718|blog|1"]');
  assert.ok(f1);
  assert.equal(f1.querySelector('input[name="candidate_id"]').value, '1');
  assert.match(f1.textContent, /최다 득표/);
  assert.match(f1.textContent, /✅ 내 슬롯 확정/);
  assert.match(f1.innerHTML, /placeholder="비우면 '단독 최다 득표'"/);
  // tie: select limited to tied top candidates (id 3, 4) + optional reason input
  const f2 = host.querySelector('form[data-cyc-slotfinalize="within718|blog|2"]');
  assert.ok(f2);
  assert.deepEqual([...f2.querySelectorAll('select[name="candidate_id"] option')].map(o => o.value), ['3', '4']);
  assert.match(f2.textContent, /동률/);
  assert.match(f2.innerHTML, /placeholder="비우면 '담당자 선택'"/);
  // already decided slots have no finalize form
  assert.equal(host.querySelector('form[data-cyc-slotfinalize="within718|video|1"]'), null);
  assert.match(text, /확정 사유: 단독 최다 득표/);
  // submit tie pick: finalize with blog/kind/slot + chosen candidate_id + reason
  f2.querySelector('select[name="candidate_id"]').value = '4';
  f2.querySelector('input[name="reason"]').value = '원장 중복이 적은 쪽';
  f2.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 30));
  const wr = calls.find(c => c.name === 'radar_cycle_write');
  assert.ok(wr, 'radar_cycle_write called');
  assert.equal(wr.body.p_action, 'finalize');
  assert.deepEqual(JSON.parse(JSON.stringify(wr.body.p_data)), { blog: 'within718', kind: 'blog', slot: 2, reason: '원장 중복이 적은 쪽', candidate_id: 4 });
  assert.equal(wr.body.p_date, '2026-12-18');
  // other roles (not owner, not admin) do not see the owner finalize form
  const other = JSON.parse(JSON.stringify(board)); other.role = 'pickle'; other.my.blogs = [];
  const dom2 = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => other) });
  const w2 = dom2.window; const host2 = w2.document.getElementById('host');
  w2.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w2.eval(read('docs/radar-cycle.js'));
  w2.RadarCycle.mount(host2, 'today'); await new Promise(r => setTimeout(r, 20));
  assert.equal(host2.querySelector('form[data-cyc-slotfinalize]'), null);
  // admin sees the operator-labelled finalize form on any slot
  const dom3 = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => boardFixture) });
  const w3 = dom3.window; const host3 = w3.document.getElementById('host');
  w3.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w3.eval(read('docs/radar-cycle.js'));
  w3.RadarCycle.mount(host3, 'today'); await new Promise(r => setTimeout(r, 20));
  const fa = host3.querySelector('form[data-cyc-slotfinalize="within718|blog|2"]');
  assert.ok(fa);
  assert.match(fa.textContent, /✅ 슬롯 확정 \(운영자\)/);
  // after 05:30 voting is over but before finalize window (voting_closed): no owner finalize form yet
  const early = JSON.parse(JSON.stringify(board)); early.phase = 'voting_closed';
  const dom4 = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => early) });
  const w4 = dom4.window; const host4 = w4.document.getElementById('host');
  w4.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T05:28:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T05:28:00+09:00'); } };
  w4.eval(read('docs/radar-cycle.js'));
  w4.RadarCycle.mount(host4, 'today'); await new Promise(r => setTimeout(r, 20));
  assert.equal(host4.querySelector('form[data-cyc-slotfinalize]'), null);
});

test('cycle view: partial owner finalize does not block instinct blank-cell supplement on undecided slots', async () => {
  const board = JSON.parse(JSON.stringify(boardFixture));
  board.role = 'instinct'; board.my.blogs = []; board.phase = 'awaiting_finalization'; board.finalized_at = null;
  // partial: within718 blog 1 is owner-finalized (result set), blog 2 is still undecided (tie), video undecided
  board.slots[0].result = { candidate_id: 1, candidate_no: 1, topic: '수납 비교', votes: 2, reason: '단독 최다 득표' };
  board.slots[1].result = null;
  board.slots[2].result = null; board.slots[2].candidates = []; // video empty -> 2 blank cells to supplement
  const dom = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => board) });
  const w = dom.window; const host = w.document.getElementById('host');
  w.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w.eval(read('docs/radar-cycle.js'));
  w.RadarCycle.mount(host, 'today'); await new Promise(r => setTimeout(r, 20));
  const html = host.innerHTML;
  assert.match(html, /data-cyc-supplement="1"/);
  assert.match(html, /data-cyc-propose="within718\|video\|1\|1"/);
  assert.match(html, /data-cyc-propose="within718\|video\|1\|2"/);
  // undecided tied slot: both cells are occupied -> no blank-cell supplement
  assert.equal(host.querySelector('form[data-cyc-propose="within718|blog|2|1"]'), null);
  // owner-finalized slot: no supplement, no propose
  assert.equal(host.querySelector('form[data-cyc-propose="within718|blog|1|1"]'), null);
  assert.equal(host.querySelector('form[data-cyc-slotfinalize]'), null); // instinct is not owner/admin -> no finalize form
  assert.equal((html.match(/data-cyc-supplement="1"/g) || []).length, 2);
});

test('cycle view: instinct can fill only empty candidate cells on other owners\' slots until finalized', async () => {
  const board = JSON.parse(JSON.stringify(boardFixture));
  board.role = 'instinct';
  board.my.blogs = [];
  board.phase = 'awaiting_finalization';
  board.finalized_at = null;
  // within718 blog 1: cand_no 1 filled, 2 empty; blog 2: both filled; video: both empty
  board.slots[0].result = null;
  board.slots[0].candidates = [board.slots[0].candidates[0]];
  board.slots[2].result = null;
  board.slots[2].candidates = [];
  const dom = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => board) });
  const w = dom.window; const host = w.document.getElementById('host');
  w.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w.eval(read('docs/radar-cycle.js'));
  w.RadarCycle.mount(host, 'today'); await new Promise(r => setTimeout(r, 20));
  const html = host.innerHTML;
  assert.match(html, /data-cyc-supplement="1"/);
  assert.match(html, /\[인스팅트 빈 칸 보충 등록\]/);
  assert.equal((html.match(/data-cyc-supplement="1"/g) || []).length, 3);
  assert.match(html, /data-cyc-propose="within718\|blog\|1\|2"/); // empty cell is offered
  assert.doesNotMatch(html, /data-cyc-propose="within718\|blog\|1\|1"/); // occupied cell is not overwritable
  assert.doesNotMatch(html, /data-cyc-propose="within718\|blog\|2\|1"/);
  assert.doesNotMatch(html, /data-cyc-propose="within718\|blog\|2\|2"/);
  assert.match(html, /data-cyc-propose="within718\|video\|1\|1"/);
  assert.match(html, /data-cyc-propose="within718\|video\|1\|2"/);
  // finalized cycle: no supplement forms at all
  const closed = JSON.parse(JSON.stringify(board));
  closed.phase = 'finalized'; closed.finalized_at = '2026-12-18T05:40:00+09:00';
  const dom2 = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => closed) });
  const w2 = dom2.window; const host2 = w2.document.getElementById('host');
  w2.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w2.eval(read('docs/radar-cycle.js'));
  w2.RadarCycle.mount(host2, 'today'); await new Promise(r => setTimeout(r, 20));
  assert.doesNotMatch(host2.innerHTML, /data-cyc-propose=/);
  // other non-owner, non-instinct roles still see no forms on someone else's slots
  const other = JSON.parse(JSON.stringify(board));
  other.role = 'pickle'; other.my.blogs = [];
  const dom3 = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => other) });
  const w3 = dom3.window; const host3 = w3.document.getElementById('host');
  w3.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w3.eval(read('docs/radar-cycle.js'));
  w3.RadarCycle.mount(host3, 'today'); await new Promise(r => setTimeout(r, 20));
  assert.doesNotMatch(host3.innerHTML, /data-cyc-propose=/);
});

test('cycle view: links section explains D-2/D-1 date rule and shows opinion/feedback forms', async () => {
  const board = JSON.parse(JSON.stringify(boardFixture));
  board.role = 'muse'; board.my.blogs = ['within718'];
  const dom = boot(['docs/radar-cycle.js'], { auth: loggedIn(async () => board) });
  const w = dom.window; const host = w.document.getElementById('host');
  w.Date = class extends Date { constructor(...a) { if (a.length === 0) super('2026-12-18T06:00:00+09:00'); else super(...a); } static now() { return Date.parse('2026-12-18T06:00:00+09:00'); } };
  w.eval(read('docs/radar-cycle.js'));
  w.RadarCycle.mount(host, 'links'); await new Promise(r => setTimeout(r, 20));
  const t = host.textContent;
  assert.match(t, /그저께\(12-16\(수\)\) 제작 → 어제\(12-17\(목\)\) 발행/);
  assert.match(t, /어제\(12-17\(목\)\) 제작분/);
  assert.match(t, /도입부가 길어요/);
  assert.match(host.innerHTML, /data-cyc-feedback="21"/); // owner can answer
  assert.match(host.innerHTML, /data-cyc-pub/);
});

test('board: 3-way tabs, structured notice fields, pending suggestion decision for admin', async () => {
  const calls=[]; const dom = boot(['docs/radar-board.js'], { auth: loggedIn(async (name) => { calls.push(name); return boardFixture; }) });
  const w = dom.window; const host = w.document.getElementById('host');
  w.RadarBoard.mount(host, 'notice'); await new Promise(r => setTimeout(r, 20));
  let t = host.textContent;
  assert.match(t, /③ 전체 공지/);
  assert.match(t, /적용 시점 2026-12-20/);
  assert.match(t, /바뀌는 규칙/); assert.match(t, /블로그 1·2편 모두 공동 투표/);
  assert.match(t, /폐기되는 규칙/); assert.match(t, /07:15 선제작 폐기/);
  host.querySelector('[data-brd-notice-toggle="51"]').click();
  await new Promise(r => setTimeout(r, 10));
  assert.match(host.innerHTML, /data-brd-notice-report="51"/);
  assert.ok(calls.includes('radar_cycle_board'));
  // switch to suggestions
  w.RadarBoard.mount(host, 'suggest'); await new Promise(r => setTimeout(r, 20));
  t = host.textContent;
  assert.match(t, /지수 필수 입력/);
  assert.match(host.innerHTML, /data-brd-decide="41"/);
  assert.match(t, /승인 대기/);
});

test('hub navigation: dashboard first, 공지 3분류, 참고자료 subs unified', () => {
  const hub = read('docs/radar-hub.js');
  assert.match(hub, /id: "home-dash", label: "📊 대시보드"/);
  assert.match(hub, /id: "board-style", label: "① 내 문체 비교"/);
  assert.match(hub, /id: "board-suggest", label: "② 운영 방향 건의"/);
  assert.match(hub, /id: "board-notice", label: "③ 전체 공지"/);
  assert.match(hub, /label: "📚 참고자료"/);
  for (const s of ['ref-ledger', 'ref-bench-channels', 'ref-home', 'ref-stats', 'ref-clips', 'ref-rank']) assert.match(hub, new RegExp(s));
  assert.match(hub, /경쟁 블로그/); assert.match(hub, /🏆 벤치마킹 채널/); assert.match(hub, /영상·클립 성과/);
  assert.match(hub, /절차는 블로그별 슬롯 표시/);
  const html = read('docs/index.html');
  assert.match(html, /radar-cycle\.js/); assert.match(html, /radar-board\.js/); assert.match(html, /radar-dashboard\.js/);
  assert.match(html, /RadarDashboard\.mount\(root\.querySelector\("#radar-dash-root"\)\)/);
});

test('AI pulse contract documented for radar_hub.py (script exposes pulse/cycle commands)', () => {
  const py = read('/workspace/scripts/radar_hub.py');
  assert.match(py, /radar_cycle_pulse/);
  assert.match(py, /radar_cycle_board/);
  assert.match(py, /radar_cycle_write/);
});
