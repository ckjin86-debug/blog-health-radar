(function () {
  "use strict";

  const STORAGE_CREDS = "bb_radar_kw_creds_v1";
  const STORAGE_SAVED = "bb_radar_kw_saved_v1";
  const DEFAULT_PROXY_URL = "https://bb-keyword-proxy.ckjin86.workers.dev";

  const CATEGORIES = [
    { key: "REALTIME", label: "🔥 실시간 종합", seeds: ["환율", "미국증시", "한국은행 금리", "연말정산", "청약홈", "코스피", "국민연금", "엔비디아", "디딤돌대출", "넷플릭스추천", "독감예방접종", "난방비절약", "아이폰16", "물가상승"] },
    { key: "NEWS", label: "📰 실시간 뉴스", seeds: ["국민연금 개편", "기준금리 동결", "엔비디아 실적", "부동산 디딤돌대출", "코스피 증시 전망", "환율 변동성", "청약 제도 개편", "소비자물가 동향", "정부 예산안 발표", "초겨울 날씨 전망"] },
    { key: "INTERIOR", label: "🏠 생활/인테리어", seeds: ["원룸인테리어", "수납정리", "조명인테리어", "식탁추천", "러그인테리어", "셀프인테리어", "주방정리", "암막커튼", "모듈가구", "로봇청소기비교", "음식물처리기", "매트리스추천", "공기청정기추천", "공간배치"] },
    { key: "SHOPPING", label: "🛍️ 쇼핑/패션", seeds: ["경량패딩", "가습기", "수분크림", "온열매트", "텀블러", "무선이어폰", "겨울니트", "어그부츠", "핸드크림", "수면잠옷", "코트", "백팩"] },
    { key: "TASTE", label: "🍷 와인/위스키/향/티", seeds: ["니치향수", "남자향수추천", "딥디크", "조말론", "르라보", "싱글몰트", "발베니", "맥캘란", "하이볼위스키", "레드와인추천", "화이트와인", "보이차", "얼그레이", "홍차추천"] },
    { key: "TECH", label: "💻 IT/테크", seeds: ["아이폰16", "로봇청소기", "맥북에어", "스마트워치", "무선이어폰", "기계식키보드", "외장SSD", "빔프로젝터", "보조배터리", "모니터암", "태블릿추천"] },
    { key: "LIFE", label: "☕ 라이프/여행", seeds: ["일본여행", "제주도여행", "후쿠오카", "오사카", "캠핑용품", "호캉스", "글램핑", "대형카페", "브런치카페", "국내여행지추천"] },
    { key: "FINANCE", label: "💰 금융/재테크", seeds: ["미국주식", "환율", "비트코인", "연말정산", "파킹통장", "ISA계좌", "퇴직연금", "배당주", "CMA통장", "공모주청약", "금시세", "금리인하"] }
  ];

  const BLOGS = [
    { key: "within718", label: "🏠 이모저모 (생활/인테리어)", sub: ["집꾸미기", "공간배치", "생활가전", "생활선택", "A vs B"], seeds: ["원룸인테리어", "공간배치", "생활가전", "수납정리", "조명추천", "소파추천", "주방수납", "암막커튼", "로봇청소기", "식탁추천", "모듈가구", "샤워헤드교체"] },
    { key: "bbinvest_", label: "📈 향기로운 돈 이야기 (기업/시장)", sub: ["기업", "산업", "시장", "돈의 흐름", "이슈 해석"], seeds: ["반도체", "로봇", "전력기기", "데이터센터", "금리인하", "기업실적", "엔비디아", "AI인프라", "2차전지", "미국주식", "환율전망", "HBM메모리"] },
    { key: "in2man", label: "🍷 AFTER NOTE (향/와인/위스키/차)", sub: ["향수 후기", "향수 비교·추천", "차 리뷰", "와인 리뷰", "위스키 리뷰"], seeds: ["니치향수", "남자향수추천", "딥디크", "조말론", "르라보", "싱글몰트", "발베니", "맥캘란", "산토리위스키", "레드와인추천", "보이차", "얼그레이"] },
    { key: "leejian-", label: "🌱 이지안 (인생2막/습관)", sub: ["다시 시작", "일과 돈", "관계", "나를 위한 시간", "앞으로의 삶"], seeds: ["퇴사준비", "은퇴자금", "중년취미", "재취업", "노후생활", "모닝루틴", "습관형성", "1인기업", "부업추천", "국민연금수령"] },
    { key: "ckjin86", label: "⚖️ 차이의 기준 (비교/선택)", sub: ["스펙 비교", "가성비", "실사용 차이", "구매 가이드", "체크리스트"], seeds: ["로봇청소기비교", "공기청정기비교", "식기세척기추천", "매트리스비교", "노트북비교", "커피머신추천", "음식물처리기비교", "가습기추천"] },
    { key: "day_of_mylife", label: "🤝 떠나고 싶은 날 (관계/심리/여행)", sub: ["인간관계", "말과 행동", "혼자와 함께", "심리", "여행 기록"], seeds: ["인간관계", "대화법", "말투의힘", "혼자만의시간", "자존감높이기", "직장스트레스", "감정조절", "제주도여행", "일본여행", "호캉스"] }
  ];

  const EXPAND_SUFFIXES = ["추천", "비교", "후기", "가격", "단점", "가성비", "선택 기준", "총정리", "순위", "사용법"];

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function fmtNum(n) {
    return Number.isFinite(n) ? Math.round(n).toLocaleString("ko-KR") : "—";
  }

  function loadCreds() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_CREDS) || "{}");
      const merged = Object.assign({ proxyUrl: DEFAULT_PROXY_URL, adKey: "", adSecret: "", customerId: "", hubId: "", hubSecret: "" }, saved);
      if (!merged.proxyUrl) merged.proxyUrl = DEFAULT_PROXY_URL;
      return merged;
    } catch (_) {
      return { proxyUrl: DEFAULT_PROXY_URL, adKey: "", adSecret: "", customerId: "", hubId: "", hubSecret: "" };
    }
  }

  function saveCreds(c) {
    localStorage.setItem(STORAGE_CREDS, JSON.stringify(c));
  }

  function loadSaved() {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_SAVED) || "[]");
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function saveSaved(list) {
    localStorage.setItem(STORAGE_SAVED, JSON.stringify(list));
  }

  function parseCount(v) {
    if (typeof v === "number") return v;
    const s = String(v || "").trim();
    if (!s) return 0;
    if (s.startsWith("<")) return 5;
    const n = parseInt(s.replace(/[^0-9]/g, ""), 10);
    return Number.isFinite(n) ? n : 0;
  }

  async function hmacSha256Base64(secret, message) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
    const bytes = new Uint8Array(sig);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  async function proxyFetch(proxyUrl, targetUrl, method, headers, body) {
    const base = proxyUrl.replace(/\/+$/, "");
    const res = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: targetUrl, method: method || "GET", headers: headers || {}, body: body || null })
    });
    const text = await res.text();
    if (!res.ok) throw new Error("프록시 오류 (" + res.status + "): " + text.slice(0, 140));
    return JSON.parse(text);
  }

  async function fetchSearchAd(keyword, creds) {
    if (!creds.adKey || !creds.adSecret || !creds.customerId) return null;
    const uri = "/keywordstool";
    const ts = String(Date.now());
    const sig = await hmacSha256Base64(creds.adSecret, ts + ".GET." + uri);
    const cleanHint = keyword.replace(/\s+/g, "");
    const url = "https://api.searchad.naver.com" + uri + "?hintKeywords=" + encodeURIComponent(cleanHint) + "&showDetail=1";
    const data = await proxyFetch(creds.proxyUrl, url, "GET", {
      "X-Timestamp": ts,
      "X-API-KEY": creds.adKey,
      "X-Customer": creds.customerId,
      "X-Signature": sig
    });
    const list = Array.isArray(data.keywordList) ? data.keywordList : [];
    const norm = s => String(s || "").replace(/\s+/g, "").toLowerCase();
    const targetNorm = norm(keyword);
    const mapped = list.map(item => {
      const pc = parseCount(item.monthlyPcQcCnt);
      const mob = parseCount(item.monthlyMobileQcCnt);
      return {
        keyword: item.relKeyword || "",
        pc,
        mobile: mob,
        total: pc + mob,
        comp: item.compIdx || "—"
      };
    });
    let root = mapped.find(x => norm(x.keyword) === targetNorm) || mapped[0] || { keyword, pc: 0, mobile: 0, total: 0, comp: "—" };
    const related = mapped.filter(x => norm(x.keyword) !== targetNorm).sort((a, b) => b.total - a.total).slice(0, 20);
    return { root, related };
  }

  async function fetchNaverBlog(keyword, creds) {
    if (!creds.hubId || !creds.hubSecret) return null;
    const url = "https://openapi.naver.com/v1/search/blog.json?query=" + encodeURIComponent(keyword) + "&display=50&sort=sim";
    const data = await proxyFetch(creds.proxyUrl, url, "GET", {
      "X-Naver-Client-Id": creds.hubId,
      "X-Naver-Client-Secret": creds.hubSecret
    });
    const items = Array.isArray(data.items) ? data.items : [];
    const cutoff = Date.now() - 30 * 86400000;
    let recent30 = 0;
    let exactHits = 0;
    const kwNorm = keyword.replace(/\s+/g, "").toLowerCase();
    items.forEach(it => {
      const title = String(it.title || "").replace(/<[^>]+>/g, "");
      if (title.replace(/\s+/g, "").toLowerCase().includes(kwNorm)) exactHits++;
      const d = String(it.postdate || "");
      if (/^\d{8}$/.test(d)) {
        const dt = Date.parse(d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8));
        if (Number.isFinite(dt) && dt >= cutoff) recent30++;
      }
    });
    return { total: Number(data.total || 0), sampleSize: items.length, recent30, exactHits };
  }

  async function fetchTrend90d(keyword, creds) {
    if (!creds.hubId || !creds.hubSecret) return null;
    const end = new Date();
    const start = new Date(Date.now() - 89 * 86400000);
    const iso = d => d.toISOString().slice(0, 10);
    const body = JSON.stringify({
      startDate: iso(start),
      endDate: iso(end),
      timeUnit: "date",
      keywordGroups: [{ groupName: keyword, keywords: [keyword] }]
    });
    const data = await proxyFetch(creds.proxyUrl, "https://openapi.naver.com/v1/datalab/search", "POST", {
      "X-Naver-Client-Id": creds.hubId,
      "X-Naver-Client-Secret": creds.hubSecret,
      "Content-Type": "application/json"
    }, body);
    const pts = (data.results && data.results[0] && Array.isArray(data.results[0].data)) ? data.results[0].data : [];
    const ratios = pts.map(p => Number(p.ratio || 0));
    function delta(days) {
      if (ratios.length < days * 2) return null;
      const recent = ratios.slice(-days).reduce((a, b) => a + b, 0) / days;
      const prev = ratios.slice(-days * 2, -days).reduce((a, b) => a + b, 0) / days;
      return prev > 0 ? ((recent - prev) / prev) * 100 : null;
    }
    return { points: pts, ratios, d3: delta(3), d7: delta(7), d14: delta(14) };
  }

  function evaluateGolden(vol, docs) {
    if (!vol && !docs) return { grade: "분석 대기", color: "var(--tx2)", ratio: null, note: "API 프록시 설정 시 검색량·문서량 기반 등급이 자동 계산됩니다." };
    const ratio = vol > 0 ? (docs / vol) : 999;
    if (vol >= 3000 && ratio < 1.5) return { grade: "👑 황금 키워드 (최상)", color: "var(--green)", ratio, note: "검색 수요 대비 블로그 문서 경쟁이 매우 낮아 상위 노출 유리" };
    if (vol >= 1000 && ratio < 4.0) return { grade: "✨ 우수 키워드 (추천)", color: "var(--green)", ratio, note: "적정 검색량과 관리 가능한 경쟁도" };
    if (vol >= 500 && ratio < 10.0) return { grade: "⚡ 틈새/세부 공략", color: "var(--yellow)", ratio, note: "롱테일·경험형 제목으로 차별화 권장" };
    return { grade: "🔥 고경쟁 / 대형 키워드", color: "var(--orange)", ratio, note: "단일 키워드보다 의도별 세부 키워드 조합 권장" };
  }

  function buildSparklineSvg(ratios) {
    if (!ratios || ratios.length < 2) return "";
    const w = 320, h = 68, pad = 6;
    const max = Math.max(...ratios, 1);
    const min = Math.min(...ratios, 0);
    const span = Math.max(max - min, 1);
    const step = (w - pad * 2) / (ratios.length - 1);
    const coords = ratios.map((v, i) => [
      pad + i * step,
      h - pad - ((v - min) / span) * (h - pad * 2)
    ]);
    const line = coords.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    const area = line + " L " + coords[coords.length - 1][0].toFixed(1) + " " + (h - pad) + " L " + pad + " " + (h - pad) + " Z";
    const last = coords[coords.length - 1];
    return (
      '<svg viewBox="0 0 ' + w + " " + h + '" class="kw-spark" role="img" aria-label="90일 검색 추이">' +
      '<defs><linearGradient id="kwg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#34d399" stop-opacity="0.32"/><stop offset="100%" stop-color="#34d399" stop-opacity="0.02"/></linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#kwg)"/>' +
      '<path d="' + line + '" fill="none" stroke="#34d399" stroke-width="2" stroke-linejoin="round"/>' +
      '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3.5" fill="#60a5fa"/>' +
      "</svg>"
    );
  }

  function buildHandoffText(keyword, result, memo, blogKey) {
    const blog = BLOGS.find(b => b.key === blogKey);
    const volLine = result && result.ad ? (fmtNum(result.ad.root.total) + "회 (PC " + fmtNum(result.ad.root.pc) + " / 모바일 " + fmtNum(result.ad.root.mobile) + ")") : "미측정";
    const docLine = result && result.blog ? (fmtNum(result.blog.total) + "건 (최근 30일 표본 " + result.blog.recent30 + "/" + result.blog.sampleSize + ")") : "미측정";
    const relLine = result && result.ad && result.ad.related.length
      ? result.ad.related.slice(0, 8).map(r => r.keyword + "(" + fmtNum(r.total) + ")").join(", ")
      : EXPAND_SUFFIXES.slice(0, 6).map(s => keyword + " " + s).join(", ");
    return [
      "[BB WRITING ROUTER]",
      "KEYWORD: " + keyword,
      "BLOG: " + (blog ? blog.label : "미지정"),
      "MONTHLY_SEARCH: " + volLine,
      "BLOG_DOCS: " + docLine,
      "RELATED_KEYWORDS: " + relLine,
      memo ? "USER_MEMO: " + memo : "",
      "",
      "요청: 위 키워드를 바탕으로 네이버 검색 의도와 차별화 포인트(Answer Gap)를 반영한 블로그 글 제목 5안과 H2/H3 목차, 도입부 초안을 작성해줘."
    ].filter(Boolean).join("\n");
  }

  function injectStyles() {
    if (document.getElementById("radar-kw-style")) return;
    const style = document.createElement("style");
    style.id = "radar-kw-style";
    style.textContent = `
      .kw-wrap{display:flex;flex-direction:column;gap:14px}
      .kw-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px}
      .kw-card h3{margin:0 0 10px;font-size:14.5px;font-weight:800;display:flex;align-items:center;justify-content:space-between;gap:8px}
      .kw-search-row{display:flex;gap:8px;flex-wrap:wrap}
      .kw-input{flex:1;min-width:180px;background:var(--bg);color:var(--tx);border:1px solid var(--line2);border-radius:10px;padding:10px 12px;font-size:15px;font-family:inherit;outline:none}
      .kw-input:focus{border-color:var(--accent)}
      .kw-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
      .kw-chip{background:var(--bg2);color:var(--tx2);border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:12px;cursor:pointer;transition:all .15s}
      .kw-chip:hover{border-color:var(--accent);color:var(--tx)}
      .kw-chip.active{background:var(--green-bg);border-color:var(--green);color:var(--green);font-weight:700}
      .kw-shortcuts{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
      .kw-shortcuts a{display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:6px 10px;border-radius:8px;background:var(--bg2);border:1px solid var(--line);color:var(--tx2)}
      .kw-shortcuts a:hover{border-color:var(--accent);color:var(--tx)}
      .kw-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:10px}
      .kw-kpi{background:var(--bg2);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
      .kw-kpi span{display:block;font-size:11px;color:var(--tx3)}
      .kw-kpi strong{display:block;font-size:17px;margin-top:2px;font-weight:800}
      .kw-kpi small{display:block;font-size:11px;color:var(--tx2);margin-top:2px}
      .kw-spark{width:100%;max-width:420px;height:68px;display:block;margin-top:6px}
      .kw-settings{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
      .kw-field label{display:block;font-size:11px;color:var(--tx3);margin-bottom:4px}
      .kw-field input{width:100%;background:var(--bg);color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font-size:12.5px;font-family:inherit}
      .kw-rel-table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:8px}
      .kw-rel-table th,.kw-rel-table td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:left}
      .kw-rel-table th{color:var(--tx3);font-size:11px;font-weight:600}
      .kw-rel-table tr:hover td{background:rgba(96,165,250,.06)}
      .kw-note{font-size:12px;color:var(--tx2);background:var(--bg2);border:1px dashed var(--line2);border-radius:10px;padding:10px 12px;margin-top:10px;line-height:1.55}
      .kw-memo{width:100%;min-height:66px;background:var(--bg);color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit;resize:vertical}
      .kw-saved-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:var(--bg2);border:1px solid var(--line);border-radius:10px;margin-top:6px;flex-wrap:wrap}
      .kw-badge{font-size:11px;padding:2px 7px;border-radius:999px;background:var(--green-bg);color:var(--green);font-weight:700}
      .kw-err{color:var(--red);font-size:12px;margin-top:8px}
    `;
    document.head.appendChild(style);
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._kwTimer);
    el._kwTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function mount(host) {
    if (!host) return;
    injectStyles();

    const state = {
      keyword: "",
      activeCat: "REALTIME",
      activeBlog: "within718",
      exploreMode: "cat",
      showSettings: false,
      loading: false,
      error: "",
      result: null,
      memo: ""
    };

    function render() {
      const creds = loadCreds();
      const saved = loadSaved();
      const hasProxy = Boolean(creds.proxyUrl);
      const hasLocalKeys = Boolean(creds.adKey || creds.hubId);
      const kw = state.keyword.trim();
      const encKw = encodeURIComponent(kw || "인테리어");
      const isSaved = kw && saved.some(x => x.keyword.toLowerCase() === kw.toLowerCase());

      let html = '<div class="kw-wrap">';

      // 1. 검색 카드
      html += '<section class="kw-card">';
      html += '<h3><span>⚡ 키워드 검색 · 분석</span><span style="display:flex;gap:6px;align-items:center">';
      html += hasLocalKeys
        ? '<span class="kw-badge">API 연동됨</span>'
        : '<span class="kw-badge" style="background:rgba(96,165,250,.14);color:var(--accent)">프록시 연결됨</span>';
      html += '<button type="button" data-kw-toggle-settings>' + (state.showSettings ? "설정 닫기" : "⚙️ API 설정") + "</button>";
      html += "</span></h3>";

      html += '<form class="kw-search-row" id="kw-search-form">';
      html += '<input type="text" id="kw-input" class="kw-input" placeholder="키워드를 입력하고 Enter (예: 로봇청소기, 원룸인테리어, 발베니)" value="' + esc(state.keyword) + '" />';
      html += '<button type="submit" class="primary" ' + (state.loading ? "disabled" : "") + ">" + (state.loading ? "분석 중…" : "⚡ 분석") + "</button>";
      if (kw) {
        html += '<button type="button" data-kw-save>' + (isSaved ? "★ 보관됨" : "⭐ 저장") + "</button>";
      }
      html += "</form>";

      // 외부 1-Tap 바로가기
      html += '<div class="kw-shortcuts">';
      html += '<a href="https://m.search.naver.com/search.naver?where=m&query=' + encKw + '" target="_blank" rel="noopener">🔍 네이버 통합</a>';
      html += '<a href="https://m.search.naver.com/search.naver?where=blog&query=' + encKw + '" target="_blank" rel="noopener">📝 네이버 블로그</a>';
      html += '<a href="https://m.search.naver.com/search.naver?where=m_kin&query=' + encKw + '" target="_blank" rel="noopener">💡 지식iN</a>';
      html += '<a href="https://search.shopping.naver.com/search/all?query=' + encKw + '" target="_blank" rel="noopener">🛒 쇼핑</a>';
      html += '<a href="https://m.search.naver.com/search.naver?where=m_news&query=' + encKw + '" target="_blank" rel="noopener">📰 뉴스</a>';
      html += '<a href="https://datalab.naver.com/keyword/trendSearch.naver" target="_blank" rel="noopener">📈 데이터랩</a>';
      html += "</div>";

      if (state.error) {
        html += '<div class="kw-err">⚠️ ' + esc(state.error) + "</div>";
      }

      // API 설정 패널 (접이식)
      if (state.showSettings) {
        html += '<div class="kw-settings">';
        html += '<div class="kw-field" style="grid-column:1/-1"><label>Cloudflare Worker 프록시 URL (실시간 검색량/블로그량 조회용 · 선택)</label><input id="kw-s-proxy" placeholder="https://bb-keyword-proxy.yourname.workers.dev" value="' + esc(creds.proxyUrl) + '"/></div>';
        html += '<div class="kw-field"><label>SearchAd API Key</label><input id="kw-s-adkey" value="' + esc(creds.adKey) + '"/></div>';
        html += '<div class="kw-field"><label>SearchAd Secret Key</label><input type="password" id="kw-s-adsec" value="' + esc(creds.adSecret) + '"/></div>';
        html += '<div class="kw-field"><label>SearchAd Customer ID</label><input id="kw-s-cust" value="' + esc(creds.customerId) + '"/></div>';
        html += '<div class="kw-field"><label>Naver OpenAPI Client ID</label><input id="kw-s-hubid" value="' + esc(creds.hubId) + '"/></div>';
        html += '<div class="kw-field"><label>Naver OpenAPI Client Secret</label><input type="password" id="kw-s-hubsec" value="' + esc(creds.hubSecret) + '"/></div>';
        html += '<div style="grid-column:1/-1;display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap">';
        html += '<span style="font-size:11.5px;color:var(--tx3)">모든 키는 이 브라우저(localStorage)에만 저장됩니다.</span>';
        html += '<button type="button" class="primary" data-kw-save-creds>설정 저장</button>';
        html += "</div></div>";
      }
      html += "</section>";

      // 2. 분석 결과 카드 (키워드가 입력되었을 때)
      if (kw) {
        const res = state.result && state.result.keyword === kw ? state.result : null;
        html += '<section class="kw-card">';
        html += '<h3><span>📊 "' + esc(kw) + '" 분석 결과</span>';
        html += '<span style="display:flex;gap:6px"><button type="button" data-kw-copy-handoff>📋 HANDOFF 복사</button><button type="button" class="primary" data-kw-chatgpt>🚀 ChatGPT</button></span></h3>';

        if (res && (res.ad || res.blog)) {
          const vol = res.ad ? res.ad.root.total : 0;
          const docs = res.blog ? res.blog.total : 0;
          const mobPct = vol > 0 ? ((res.ad.root.mobile / vol) * 100).toFixed(1) + "%" : "—";
          const g = evaluateGolden(vol, docs);

          html += '<div class="kw-grid">';
          html += '<div class="kw-kpi"><span>월간 검색량</span><strong>' + (res.ad ? fmtNum(vol) + "회" : "—") + '</strong><small>' + (res.ad ? "PC " + fmtNum(res.ad.root.pc) + " · 모바일 " + fmtNum(res.ad.root.mobile) + " (" + mobPct + ")" : "SearchAd 미설정") + "</small></div>";
          html += '<div class="kw-kpi"><span>블로그 문서량</span><strong>' + (res.blog ? fmtNum(docs) + "건" : "—") + '</strong><small>' + (res.blog ? "최근 30일 표본 " + res.blog.recent30 + "/" + res.blog.sampleSize + " · 제목일치 " + res.blog.exactHits : "OpenAPI 미설정") + "</small></div>";
          html += '<div class="kw-kpi"><span>황금 키워드 등급</span><strong style="font-size:14.5px;color:' + g.color + '">' + esc(g.grade) + '</strong><small>' + esc(g.note) + "</small></div>";
          if (res.trend && res.trend.ratios.length) {
            const fmtD = v => v == null ? "—" : (v >= 0 ? "+" : "") + v.toFixed(1) + "%";
            html += '<div class="kw-kpi"><span>최근 추이 (3/7/14일)</span><strong style="font-size:14px">' + fmtD(res.trend.d3) + " / " + fmtD(res.trend.d7) + " / " + fmtD(res.trend.d14) + "</strong>" + buildSparklineSvg(res.trend.ratios) + "</div>";
          }
          html += "</div>";

          if (res.ad && res.ad.related.length) {
            html += '<div style="margin-top:14px"><div style="font-size:12.5px;font-weight:700;color:var(--green);margin-bottom:4px">🔥 고수요 연관 검색어 (' + res.ad.related.length + '개) — 클릭 시 즉시 전환</div>';
            html += '<div style="overflow-x:auto"><table class="kw-rel-table"><thead><tr><th>연관 키워드</th><th>월간 합계</th><th>PC</th><th>모바일</th><th>경쟁도</th></tr></thead><tbody>';
            res.ad.related.forEach(r => {
              html += '<tr><td><button type="button" class="ghost" style="padding:2px 6px;border:0;color:var(--tx);font-weight:700" data-kw-pick="' + esc(r.keyword) + '">' + esc(r.keyword) + "</button></td>" +
                "<td><b>" + fmtNum(r.total) + "</b></td><td>" + fmtNum(r.pc) + "</td><td>" + fmtNum(r.mobile) + "</td><td>" + esc(r.comp) + "</td></tr>";
            });
            html += "</tbody></table></div></div>";
          }
        } else {
          html += '<div class="kw-note">💡 <b>바로가기 모드</b>로 실행 중입니다. 위 네이버 통합/블로그/쇼핑 버튼으로 즉시 검색 결과를 확인하거나, 아래 <b>의도별 확장 키워드</b>와 <b>HANDOFF 복사</b>를 바로 활용하세요.<br/>실시간 월간 검색량·연관검색어·90일 추이까지 웹에서 직접 보려면 우측 상단 <b>[⚙️ API 설정]</b>에 Cloudflare Worker 프록시 URL과 네이버 API 키를 입력하면 됩니다.</div>';
        }

        // 의도별 확장 롱테일 키워드
        html += '<div style="margin-top:12px"><div style="font-size:12px;color:var(--tx3);margin-bottom:4px">💡 의도별 확장 롱테일 키워드 (클릭 시 검색 전환)</div><div class="kw-chips">';
        EXPAND_SUFFIXES.forEach(s => {
          const longTail = kw + " " + s;
          html += '<button type="button" class="kw-chip" data-kw-pick="' + esc(longTail) + '">' + esc(longTail) + "</button>";
        });
        html += "</div></div>";

        // 간단 메모
        html += '<div style="margin-top:12px"><div style="font-size:12px;color:var(--tx3);margin-bottom:4px">📝 빠른 메모 (저장 시 보관함에 함께 기록)</div>';
        html += '<textarea id="kw-memo" class="kw-memo" placeholder="글 방향, 타겟 독자, 차별화 포인트 메모...">' + esc(state.memo) + "</textarea></div>";
        html += "</section>";
      }

      // 3. 카테고리 & 내 블로그별 추천 탐색 카드
      html += '<section class="kw-card">';
      html += '<h3><span>🧭 추천 키워드 탐색</span><span style="display:flex;gap:6px">';
      html += '<button type="button" class="' + (state.exploreMode === "cat" ? "primary" : "") + '" data-kw-emode="cat">카테고리별</button>';
      html += '<button type="button" class="' + (state.exploreMode === "blog" ? "primary" : "") + '" data-kw-emode="blog">내 블로그 6곳별</button>';
      html += "</span></h3>";

      if (state.exploreMode === "cat") {
        html += '<div class="kw-chips">';
        CATEGORIES.forEach(c => {
          html += '<button type="button" class="kw-chip ' + (state.activeCat === c.key ? "active" : "") + '" data-kw-cat="' + c.key + '">' + esc(c.label) + "</button>";
        });
        html += "</div>";
        const curCat = CATEGORIES.find(c => c.key === state.activeCat) || CATEGORIES[0];
        html += '<div class="kw-chips" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)">';
        curCat.seeds.forEach(s => {
          html += '<button type="button" class="kw-chip" data-kw-pick="' + esc(s) + '">⚡ ' + esc(s) + "</button>";
        });
        html += "</div>";
      } else {
        html += '<div class="kw-chips">';
        BLOGS.forEach(b => {
          html += '<button type="button" class="kw-chip ' + (state.activeBlog === b.key ? "active" : "") + '" data-kw-blog="' + b.key + '">' + esc(b.label) + "</button>";
        });
        html += "</div>";
        const curBlog = BLOGS.find(b => b.key === state.activeBlog) || BLOGS[0];
        html += '<div style="margin-top:8px;font-size:11.5px;color:var(--tx3)">소분류: ' + curBlog.sub.map(esc).join(" · ") + "</div>";
        html += '<div class="kw-chips" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">';
        curBlog.seeds.forEach(s => {
          html += '<button type="button" class="kw-chip" data-kw-pick="' + esc(s) + '">⚡ ' + esc(s) + "</button>";
        });
        html += "</div>";
      }
      html += "</section>";

      // 4. 간단 키워드 보관함
      html += '<section class="kw-card">';
      html += '<h3><span>📂 키워드 보관함 (' + saved.length + ')</span><span style="display:flex;gap:6px">';
      if (saved.length) {
        html += '<button type="button" data-kw-export>📤 JSON 복사</button>';
      }
      html += '<button type="button" data-kw-import>📥 가져오기</button></span></h3>';

      if (!saved.length) {
        html += '<div style="font-size:12.5px;color:var(--tx3)">저장된 키워드가 없습니다. 키워드 검색 후 [⭐ 저장]을 눌러 보관하세요.</div>';
      } else {
        saved.forEach((item, idx) => {
          html += '<div class="kw-saved-item">';
          html += '<div><b style="font-size:14px">' + esc(item.keyword) + "</b>" +
            (item.volume ? ' <span class="kw-badge">월 ' + fmtNum(item.volume) + "</span>" : "") +
            (item.memo ? '<div style="font-size:12px;color:var(--tx2);margin-top:2px">📝 ' + esc(item.memo) + "</div>" : "") +
            "</div>";
          html += '<div style="display:flex;gap:6px">';
          html += '<button type="button" data-kw-pick="' + esc(item.keyword) + '">분석</button>';
          html += '<button type="button" style="color:var(--red)" data-kw-del="' + idx + '">삭제</button>';
          html += "</div></div>";
        });
      }
      html += "</section>";

      html += "</div>";
      host.innerHTML = html;

      // 이벤트 바인딩
      const form = host.querySelector("#kw-search-form");
      if (form) {
        form.addEventListener("submit", e => {
          e.preventDefault();
          const val = (host.querySelector("#kw-input")?.value || "").trim();
          if (!val) { showToast("키워드를 입력해 주세요."); return; }
          state.keyword = val;
          runAnalyze(val);
        });
      }
      const memoEl = host.querySelector("#kw-memo");
      if (memoEl) {
        memoEl.addEventListener("input", () => { state.memo = memoEl.value; });
      }
    }

    async function runAnalyze(kw) {
      const creds = loadCreds();
      state.error = "";
      const existing = loadSaved().find(x => x.keyword.toLowerCase() === kw.toLowerCase());
      if (existing && !state.memo) state.memo = existing.memo || "";

      const proxy = (creds.proxyUrl || DEFAULT_PROXY_URL).replace(/\/+$/, "");
      state.loading = true;
      render();
      try {
        const resp = await fetch(proxy + "/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            keyword: kw,
            creds: {
              adKey: creds.adKey || "",
              adSecret: creds.adSecret || "",
              customerId: creds.customerId || "",
              hubId: creds.hubId || "",
              hubSecret: creds.hubSecret || ""
            }
          })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || ("서버 응답 오류 (" + resp.status + ")"));
        }
        if (Array.isArray(data.errors) && data.errors.length) {
          const visibleErrors = data.errors.filter(msg => !String(msg).startsWith("DataLab 401"));
          if (visibleErrors.length) state.error = visibleErrors.join(" / ");
        }
        if (!data.ad && !data.blog) {
          state.result = null;
          if (!state.error) state.error = "네이버 API 키가 아직 설정되지 않았습니다. [⚙️ API 설정]에 키를 입력해 주세요.";
        } else {
          state.result = { keyword: kw, ad: data.ad || null, blog: data.blog || null, trend: data.trend || null };
        }
      } catch (e) {
        state.result = null;
        state.error = String(e.message || e);
      } finally {
        state.loading = false;
        render();
      }
    }

    host.addEventListener("click", async e => {
      const btn = e.target.closest("button");
      if (!btn) return;

      if (btn.hasAttribute("data-kw-toggle-settings")) {
        state.showSettings = !state.showSettings;
        render();
        return;
      }
      if (btn.hasAttribute("data-kw-save-creds")) {
        saveCreds({
          proxyUrl: (host.querySelector("#kw-s-proxy")?.value || "").trim(),
          adKey: (host.querySelector("#kw-s-adkey")?.value || "").trim(),
          adSecret: (host.querySelector("#kw-s-adsec")?.value || "").trim(),
          customerId: (host.querySelector("#kw-s-cust")?.value || "").trim(),
          hubId: (host.querySelector("#kw-s-hubid")?.value || "").trim(),
          hubSecret: (host.querySelector("#kw-s-hubsec")?.value || "").trim()
        });
        state.showSettings = false;
        showToast("API 설정이 저장되었습니다.");
        render();
        return;
      }
      if (btn.dataset.kwEmode) {
        state.exploreMode = btn.dataset.kwEmode;
        render();
        return;
      }
      if (btn.dataset.kwCat) {
        state.activeCat = btn.dataset.kwCat;
        render();
        return;
      }
      if (btn.dataset.kwBlog) {
        state.activeBlog = btn.dataset.kwBlog;
        render();
        return;
      }
      if (btn.dataset.kwPick) {
        state.keyword = btn.dataset.kwPick;
        state.memo = "";
        runAnalyze(state.keyword);
        return;
      }
      if (btn.hasAttribute("data-kw-save")) {
        const kw = state.keyword.trim();
        if (!kw) return;
        const list = loadSaved();
        const idx = list.findIndex(x => x.keyword.toLowerCase() === kw.toLowerCase());
        const vol = state.result && state.result.ad ? state.result.ad.root.total : 0;
        const item = { keyword: kw, volume: vol, memo: (state.memo || "").trim(), updatedAt: new Date().toISOString() };
        if (idx >= 0) {
          list[idx] = item;
          showToast("보관함 메모를 업데이트했습니다.");
        } else {
          list.unshift(item);
          showToast("보관함에 저장했습니다.");
        }
        saveSaved(list);
        render();
        return;
      }
      if (btn.dataset.kwDel != null) {
        const list = loadSaved();
        list.splice(Number(btn.dataset.kwDel), 1);
        saveSaved(list);
        showToast("삭제되었습니다.");
        render();
        return;
      }
      if (btn.hasAttribute("data-kw-copy-handoff")) {
        const txt = buildHandoffText(state.keyword.trim(), state.result, state.memo, state.activeBlog);
        try { await navigator.clipboard.writeText(txt); showToast("HANDOFF를 복사했습니다."); }
        catch (_) { showToast("클립보드 복사 실패"); }
        return;
      }
      if (btn.hasAttribute("data-kw-chatgpt")) {
        const txt = buildHandoffText(state.keyword.trim(), state.result, state.memo, state.activeBlog);
        try { await navigator.clipboard.writeText(txt); } catch (_) {}
        showToast("HANDOFF 복사 완료! ChatGPT를 엽니다.");
        window.open("https://chatgpt.com", "_blank", "noopener");
        return;
      }
      if (btn.hasAttribute("data-kw-export")) {
        const json = JSON.stringify({ format: "BB_RADAR_KW", version: 1, items: loadSaved() }, null, 2);
        try { await navigator.clipboard.writeText(json); showToast("보관함 JSON을 복사했습니다."); }
        catch (_) { showToast("복사 실패"); }
        return;
      }
      if (btn.hasAttribute("data-kw-import")) {
        const raw = prompt("백업 JSON을 붙여넣으세요:");
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw);
          const arr = Array.isArray(parsed.items) ? parsed.items : Array.isArray(parsed.topics) ? parsed.topics : [];
          const list = loadSaved();
          arr.forEach(it => {
            if (!it || !it.keyword) return;
            if (!list.some(x => x.keyword.toLowerCase() === String(it.keyword).toLowerCase())) {
              list.push({ keyword: String(it.keyword), volume: Number(it.volume || 0), memo: String(it.memo || ""), updatedAt: it.updatedAt || new Date().toISOString() });
            }
          });
          saveSaved(list);
          showToast(arr.length + "개 항목을 가져왔습니다.");
          render();
        } catch (err) {
          showToast("JSON 형식이 올바르지 않습니다.");
        }
      }
    });

    render();
  }

  window.RadarKeywordSearch = { mount };
})();
