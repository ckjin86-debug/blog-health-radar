(function () {
  "use strict";

  // 1기능 = 1위치 (중복 메뉴 0개) — 2026-12-18 통합 개편: 첫 화면=대시보드, 공지 3분류, 참고자료 통합, 통합 사이클
  const GROUPS = [
    {
      id: "home",
      label: "🏠 오늘",
      defaultSub: "home-dash",
      subs: [
        { id: "home-dash", label: "📊 대시보드", kind: "dash" },
        { id: "home-cycle", label: "🔄 오늘 사이클", kind: "cycle", section: "today" },
        { id: "home-health", label: "🚦 운영 현황", kind: "rad", radtab: "health" }
      ]
    },
    {
      id: "board",
      label: "📢 공지·게시판",
      defaultSub: "board-notice",
      subs: [
        { id: "board-style", label: "① 내 문체 비교", kind: "board", section: "style" },
        { id: "board-suggest", label: "② 운영 방향 건의", kind: "board", section: "suggest" },
        { id: "board-notice", label: "③ 전체 공지", kind: "board", section: "notice" }
      ]
    },
    {
      id: "cycle",
      label: "🔄 통합 사이클",
      defaultSub: "cycle-today",
      subs: [
        { id: "cycle-today", label: "후보·투표·확정", kind: "cycle", section: "today" },
        { id: "cycle-links", label: "발행 링크·피드백", kind: "cycle", section: "links" },
        { id: "cycle-log", label: "개선 로그", kind: "cycle", section: "log" }
      ]
    },
    {
      id: "production",
      label: "📋 제작·배정",
      defaultSub: "prod-owners",
      subs: [
        { id: "prod-owners", label: "담당별 업무", kind: "prod", prodTab: "owners" },
        { id: "prod-ownerweek", label: "담당별 주간", kind: "prod", prodTab: "ownerweek" },
        { id: "prod-rules", label: "제작 지침", kind: "prod", prodTab: "rules" },
        { id: "prod-admin", label: "일정 설정", kind: "prod", prodTab: "admin" }
      ]
    },
    {
      id: "reference",
      label: "📚 참고자료",
      defaultSub: "ref-ledger",
      subs: [
        { id: "ref-ledger", label: "📒 발행 원장", kind: "cycle", section: "ledger" },
        { id: "ref-bench", label: "경쟁 블로그", kind: "rad", radtab: "benchmark" },
        { id: "ref-bench-channels", label: "🏆 벤치마킹 채널", kind: "bench" },
        { id: "ref-home", label: "홈판 분석", kind: "rad", radtab: "home" },
        { id: "ref-stats", label: "블로그 내부 통계", kind: "rad", radtab: "stats" },
        { id: "ref-clips", label: "영상·클립 성과", kind: "prod", prodTab: "performance" },
        { id: "ref-rank", label: "검색 순위", kind: "rad", radtab: "rank" },
        { id: "ref-vote-old", label: "🗳️ 이전 주제 투표(기록)", kind: "vote" }
      ]
    },
    {
      id: "ai",
      label: "🤖 AI 개선·학습",
      defaultSub: "ai-ideas",
      subs: [
        { id: "ai-ideas", label: "💬 AI 개선 회의실", kind: "rad", radtab: "ideas" },
        { id: "ai-review", label: "📝 블로그 콘텐츠 리뷰", kind: "rad", radtab: "review" },
        { id: "ai-videopd", label: "🎬 영상 공동 검수·PD", kind: "prod", prodTab: "videoPD" },
        { id: "ai-digest", label: "⚡ AI 토큰 절약 브리핑", kind: "digest" }
      ]
    },
    {
      id: "keyword",
      label: "⚡ 키워드 검색",
      defaultSub: "kw-search",
      subs: [
        { id: "kw-search", label: "⚡ 키워드 검색", kind: "rad", radtab: "keyword" }
      ]
    }
  ];

  function injectStyles() {
    if (document.getElementById("radar-hub-style")) return;
    const s = document.createElement("style");
    s.id = "radar-hub-style";
    s.textContent = `
      #radnav{display:none!important}
      .hubnav{display:flex;gap:6px;overflow-x:auto;position:sticky;top:0;z-index:6;background:rgba(11,15,20,.96);backdrop-filter:blur(8px);padding:8px 0 6px;border-bottom:1px solid var(--line);scrollbar-width:thin}
      .hubnav button{flex:0 0 auto;border:1px solid var(--line2);background:var(--card);color:#c2d0e2;border-radius:10px;padding:9px 14px;cursor:pointer;font:inherit;font-size:13.5px;font-weight:750;white-space:nowrap;transition:all .15s}
      .hubnav button:hover{border-color:var(--accent);color:var(--tx)}
      .hubnav button[aria-selected="true"]{background:rgba(52,211,153,.14);border-color:var(--green);color:var(--green)}
      .hubsub{display:flex;gap:6px;overflow-x:auto;padding:8px 0 12px;scrollbar-width:thin;align-items:center}
      .hubsub:empty{display:none}
      .hubsub button{flex:0 0 auto;border:1px solid var(--line);background:var(--bg2);color:#b3c3d8;border-radius:999px;padding:7px 13px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:650;white-space:nowrap}
      .hubsub button:hover{border-color:var(--accent);color:var(--tx)}
      .hubsub button[aria-selected="true"]{background:rgba(96,165,250,.18);border-color:var(--accent);color:#fff}
      @media(max-width:600px){.hubnav{gap:5px;padding:7px 0 5px}.hubnav button{font-size:12.5px;padding:8px 11px}.hubsub{padding:6px 0 10px}.hubsub button{font-size:12px;padding:7px 11px}}
      .hub-ext{margin-left:auto;font-size:11.5px;color:var(--tx3);white-space:nowrap;padding:4px 8px;border-radius:8px;border:1px solid var(--line)}
      .hub-ext:hover{color:var(--accent);border-color:var(--accent)}
      #hub-prod-pane,#hub-digest-pane,#hub-vote-pane,#hub-bench-pane,#hub-dash-pane,#hub-cycle-pane,#hub-board-pane{margin-bottom:18px}
      #hub-prod-frame,#hub-bench-frame{width:100%;min-height:760px;border:1px solid var(--line);border-radius:14px;background:var(--bg);display:block}
      .hub-vote-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
      .hub-vote-card input,.hub-vote-card textarea,.hub-vote-card select{width:100%;box-sizing:border-box;margin:5px 0 10px;padding:9px;border:1px solid var(--line2);border-radius:8px;background:var(--bg2);color:var(--tx);font:inherit}
      .hub-vote-card label{display:block;font-weight:600;font-size:13px;margin-top:6px}
      .hub-vote-card .radcard{background:var(--bg2);border:1px solid var(--line);border-radius:11px;padding:13px;margin:10px 0}
      .hub-vote-card button{margin:4px 6px 4px 0}
    `;
    document.head.appendChild(s);
  }

  function init() {
    const radnav = document.getElementById("radnav");
    const radextra = document.getElementById("radextra");
    const app = document.getElementById("app");
    if (!radnav || !radextra || !app) return;

    injectStyles();

    const hubNav = document.createElement("nav");
    hubNav.id = "hubnav";
    hubNav.className = "hubnav";
    hubNav.setAttribute("role", "tablist");
    hubNav.setAttribute("aria-label", "통합 허브 메인 메뉴");

    const hubSub = document.createElement("div");
    hubSub.id = "hubsub";
    hubSub.className = "hubsub";
    hubSub.setAttribute("role", "tablist");
    hubSub.setAttribute("aria-label", "하위 메뉴");

    function pane(id) {
      const el = document.createElement("section");
      el.id = id;
      el.hidden = true;
      return el;
    }
    const prodPane = pane("hub-prod-pane");
    const digestPane = pane("hub-digest-pane");
    const votePane = pane("hub-vote-pane");
    const benchPane = pane("hub-bench-pane");
    const dashPane = pane("hub-dash-pane");
    const cyclePane = pane("hub-cycle-pane");
    const boardPane = pane("hub-board-pane");
    const extraPanes = [prodPane, digestPane, votePane, benchPane, dashPane, cyclePane, boardPane];

    radnav.parentNode.insertBefore(hubNav, radnav);
    radnav.parentNode.insertBefore(hubSub, radnav);
    for (const p of extraPanes) radextra.parentNode.insertBefore(p, radextra);

    let activeGroup = "home";
    let activeSub = "home-dash";
    let prodFrame = null;
    let benchFrame = null;
    let prodLoaded = false;
    let pendingProdTab = null;

    function ensureProdFrame(initialTab) {
      if (prodFrame) return;
      prodFrame = document.createElement("iframe");
      prodFrame.id = "hub-prod-frame";
      prodFrame.title = "콘텐츠 제작·성과 관리";
      prodFrame.src = "./production/secure.html?embed=1&tab=" + encodeURIComponent(initialTab || "owners");
      prodFrame.addEventListener("load", () => {
        prodLoaded = true;
        if (pendingProdTab) {
          try { prodFrame.contentWindow.postMessage({ type: "bb-prod-tab", tab: pendingProdTab }, "*"); } catch (_) {}
          pendingProdTab = null;
        }
      });
      prodPane.appendChild(prodFrame);
    }

    function mountVotePane() {
      if (!window.RadarAuth || !window.RadarAuth.hasSession()) {
        votePane.innerHTML =
          '<div class="hub-vote-card">' +
          '<h3>🗳️ 주제 선정·투표 (이전 회차 기록)</h3><p class="radmuted">2026-12-18 이전 회차의 주제 투표 기록입니다. 지금은 「🔄 통합 사이클」에서 블로그 2편 + 영상 후보를 한 번에 등록·투표합니다. 절차는 블로그별 슬롯 표시를 확인하세요.</p>' +
          '<p class="radmuted">V4 계정으로 한 번만 로그인하면 주제 투표 · 제작 배정 · AI 소통실이 모두 자동 연결됩니다.</p>' +
          '<form id="hub-vote-login" style="max-width:400px">' +
          '<label>이메일<input type="email" id="hv-email" required autocomplete="username" placeholder="등록 이메일"></label>' +
          '<label>비밀번호<input type="password" id="hv-pass" required autocomplete="current-password" placeholder="비밀번호"></label>' +
          '<button type="submit" class="primary">로그인하고 보기</button>' +
          '<p id="hv-err" style="color:var(--red);font-size:12px;margin-top:6px"></p>' +
          "</form></div>";
        const form = votePane.querySelector("#hub-vote-login");
        form?.addEventListener("submit", async e => {
          e.preventDefault();
          const errEl = votePane.querySelector("#hv-err");
          try {
            await window.RadarAuth.login(votePane.querySelector("#hv-email").value.trim(), votePane.querySelector("#hv-pass").value);
            mountVotePane();
          } catch (err) {
            if (errEl) errEl.textContent = "로그인 실패: " + String(err.message || err);
          }
        });
        return;
      }
      votePane.innerHTML = '<div class="hub-vote-card"><div id="hub-vote-inner"></div></div>';
      if (window.RadarTopicVote) {
        window.RadarTopicVote.mount(votePane.querySelector("#hub-vote-inner"));
      }
    }

    window.addEventListener("radar-auth-change", () => {
      if (!votePane.hidden) mountVotePane();
    });

    window.addEventListener("message", e => {
      if (e.data && e.data.type === "bb-prod-height" && prodFrame) {
        const h = Number(e.data.height);
        if (Number.isFinite(h) && h > 300 && h < 12000) prodFrame.style.height = h + "px";
      }
    });

    function renderBars() {
      hubNav.innerHTML = GROUPS.map(g =>
        '<button type="button" role="tab" aria-selected="' + (g.id === activeGroup) + '" data-hub-group="' + g.id + '">' + g.label + "</button>"
      ).join("");

      const group = GROUPS.find(g => g.id === activeGroup) || GROUPS[0];
      if (group.subs.length <= 1 && activeGroup !== "production" && activeGroup !== "video") {
        hubSub.innerHTML = "";
        return;
      }
      let subHtml = group.subs.map(s =>
        '<button type="button" role="tab" aria-selected="' + (s.id === activeSub) + '" data-hub-sub="' + s.id + '">' + s.label + "</button>"
      ).join("");
      if (activeGroup === "production") {
        subHtml += '<a class="hub-ext" href="./production/secure.html" target="_blank" rel="noopener">제작관리 새창 ↗</a>';
      } else if (activeSub === "ref-bench-channels") {
        subHtml += '<a class="hub-ext" href="./benchmark-channels.html" target="_blank" rel="noopener">벤치마킹 새창 ↗</a>';
      }
      hubSub.innerHTML = subHtml;
    }

    function hideAllExtra() {
      for (const p of extraPanes) p.hidden = true;
    }

    function activateSub(groupId, subId) {
      const group = GROUPS.find(g => g.id === groupId) || GROUPS[0];
      const sub = group.subs.find(s => s.id === subId) || group.subs[0];
      activeGroup = group.id;
      activeSub = sub.id;
      renderBars();
      hideAllExtra();
      try { history.replaceState(null, "", location.pathname + location.search + "#" + sub.id); } catch (_) {}

      if (sub.kind === "rad") {
        const origBtn = radnav.querySelector('[data-radtab="' + sub.radtab + '"]');
        if (origBtn) origBtn.click();
      } else if (sub.kind === "prod") {
        radextra.hidden = true;
        app.hidden = true;
        prodPane.hidden = false;
        ensureProdFrame(sub.prodTab);
        if (prodLoaded && prodFrame && prodFrame.contentWindow) {
          try { prodFrame.contentWindow.postMessage({ type: "bb-prod-tab", tab: sub.prodTab }, "*"); } catch (_) {}
        } else {
          pendingProdTab = sub.prodTab;
        }
      } else if (sub.kind === "digest") {
        radextra.hidden = true;
        app.hidden = true;
        digestPane.hidden = false;
        if (window.RadarAiDigest) window.RadarAiDigest.mount(digestPane);
      } else if (sub.kind === "vote") {
        radextra.hidden = true;
        app.hidden = true;
        votePane.hidden = false;
        mountVotePane();
      } else if (sub.kind === "bench") {
        radextra.hidden = true;
        app.hidden = true;
        benchPane.hidden = false;
        if (!benchFrame) {
          benchFrame = document.createElement("iframe");
          benchFrame.id = "hub-bench-frame";
          benchFrame.title = "경쟁 채널 벤치마킹";
          benchFrame.src = "./benchmark-channels.html";
          benchPane.appendChild(benchFrame);
        }
      } else if (sub.kind === "dash") {
        radextra.hidden = true;
        app.hidden = true;
        dashPane.hidden = false;
        if (window.RadarDashboard) window.RadarDashboard.mount(dashPane);
      } else if (sub.kind === "cycle") {
        radextra.hidden = true;
        app.hidden = true;
        cyclePane.hidden = false;
        if (window.RadarCycle) window.RadarCycle.mount(cyclePane, sub.section);
      } else if (sub.kind === "board") {
        radextra.hidden = true;
        app.hidden = true;
        boardPane.hidden = false;
        if (window.RadarBoard) window.RadarBoard.mount(boardPane, sub.section);
      }
    }

    function openSub(subId) {
      for (const g of GROUPS) {
        const found = g.subs.find(s => s.id === subId);
        if (found) { activateSub(g.id, found.id); return true; }
      }
      return false;
    }
    window.RadarHub = { openSub, openGroup: id => { const g = GROUPS.find(x => x.id === id); if (g) activateSub(g.id, g.defaultSub); }, groups: GROUPS };

    hubNav.addEventListener("click", e => {
      const btn = e.target.closest("[data-hub-group]");
      if (!btn) return;
      const g = GROUPS.find(x => x.id === btn.dataset.hubGroup);
      if (g) activateSub(g.id, g.defaultSub);
    });

    hubSub.addEventListener("click", e => {
      const btn = e.target.closest("[data-hub-sub]");
      if (!btn) return;
      activateSub(activeGroup, btn.dataset.hubSub);
    });

    radextra.addEventListener("click", e => {
      const b = e.target.closest("[data-open-tab]");
      if (!b) return;
      const target = b.dataset.openTab;
      if (target === "clips") { openSub("ref-clips"); return; }
      if (target === "overview") { openSub("home-dash"); return; }
      for (const g of GROUPS) {
        const found = g.subs.find(s => s.kind === "rad" && s.radtab === target);
        if (found) { activateSub(g.id, found.id); return; }
      }
    });

    const h = location.hash || "";
    if (/^#review-[1-9]/.test(h)) activateSub("ai", "ai-review");
    else if (h === "#production") activateSub("production", "prod-owners");
    else if (h === "#vote") activateSub("reference", "ref-vote-old");
    else if (h === "#keyword") activateSub("keyword", "kw-search");
    else if (h === "#brief" || h === "#digest") activateSub("ai", "ai-digest");
    else if (h.length > 1 && GROUPS.some(g => g.subs.some(s => s.id === h.slice(1)))) {
      const id = h.slice(1);
      for (const g of GROUPS) { const f = g.subs.find(s => s.id === id); if (f) { activateSub(g.id, f.id); break; } }
    } else activateSub("home", "home-dash");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
