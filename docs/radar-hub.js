(function () {
  "use strict";

  // 1기능 = 1위치 (중복 메뉴 0개)
  const GROUPS = [
    {
      id: "home",
      label: "🏠 오늘의 홈",
      defaultSub: "overview",
      subs: [
        { id: "overview", label: "종합 대시보드", kind: "rad", radtab: "overview" }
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
      id: "keyword",
      label: "⚡ 키워드·투표",
      defaultSub: "kw-vote",
      subs: [
        { id: "kw-vote", label: "🗳️ 주제 선정·투표", kind: "vote" },
        { id: "kw-search", label: "⚡ 키워드 검색", kind: "rad", radtab: "keyword" }
      ]
    },
    {
      id: "radar",
      label: "🚦 블로그 레이더",
      defaultSub: "rad-health",
      subs: [
        { id: "rad-health", label: "운영 현황", kind: "rad", radtab: "health" },
        { id: "rad-home", label: "홈판 분석", kind: "rad", radtab: "home" },
        { id: "rad-stats", label: "블로그 내부 통계", kind: "rad", radtab: "stats" },
        { id: "rad-rank", label: "검색 순위", kind: "rad", radtab: "rank" },
        { id: "rad-benchmark", label: "경쟁 블로그", kind: "rad", radtab: "benchmark" },
        { id: "rad-bench-channels", label: "🏆 벤치마킹 채널", kind: "bench" }
      ]
    },
    {
      id: "video",
      label: "🎬 영상·클립 성과",
      defaultSub: "vid-perf",
      subs: [
        { id: "vid-perf", label: "영상·클립 통합 성과", kind: "prod", prodTab: "performance" }
      ]
    },
    {
      id: "ai",
      label: "🤖 AI 소통·개선실",
      defaultSub: "ai-ideas",
      subs: [
        { id: "ai-ideas", label: "💬 제작물 개선·공지·문체", kind: "rad", radtab: "ideas" },
        { id: "ai-review", label: "📝 블로그 콘텐츠 리뷰", kind: "rad", radtab: "review" },
        { id: "ai-videopd", label: "🎬 영상 공동 검수·PD", kind: "prod", prodTab: "videoPD" },
        { id: "ai-digest", label: "⚡ AI 토큰 절약 브리핑", kind: "digest" }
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
      .hubnav button{flex:0 0 auto;border:1px solid var(--line2);background:var(--card);color:var(--tx2);border-radius:10px;padding:9px 14px;cursor:pointer;font:inherit;font-size:13.5px;font-weight:750;white-space:nowrap;transition:all .15s}
      .hubnav button:hover{border-color:var(--accent);color:var(--tx)}
      .hubnav button[aria-selected="true"]{background:rgba(52,211,153,.14);border-color:var(--green);color:var(--green)}
      .hubsub{display:flex;gap:6px;overflow-x:auto;padding:8px 0 12px;scrollbar-width:thin;align-items:center}
      .hubsub:empty{display:none}
      .hubsub button{flex:0 0 auto;border:1px solid var(--line);background:var(--bg2);color:var(--tx2);border-radius:999px;padding:6px 12px;cursor:pointer;font:inherit;font-size:12px;font-weight:650;white-space:nowrap}
      .hubsub button:hover{border-color:var(--accent);color:var(--tx)}
      .hubsub button[aria-selected="true"]{background:rgba(96,165,250,.15);border-color:var(--accent);color:var(--tx)}
      .hub-ext{margin-left:auto;font-size:11.5px;color:var(--tx3);white-space:nowrap;padding:4px 8px;border-radius:8px;border:1px solid var(--line)}
      .hub-ext:hover{color:var(--accent);border-color:var(--accent)}
      #hub-prod-pane,#hub-digest-pane,#hub-vote-pane,#hub-bench-pane{margin-bottom:18px}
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

    const prodPane = document.createElement("section");
    prodPane.id = "hub-prod-pane";
    prodPane.hidden = true;

    const digestPane = document.createElement("section");
    digestPane.id = "hub-digest-pane";
    digestPane.hidden = true;

    const votePane = document.createElement("section");
    votePane.id = "hub-vote-pane";
    votePane.hidden = true;

    const benchPane = document.createElement("section");
    benchPane.id = "hub-bench-pane";
    benchPane.hidden = true;

    radnav.parentNode.insertBefore(hubNav, radnav);
    radnav.parentNode.insertBefore(hubSub, radnav);
    radextra.parentNode.insertBefore(prodPane, radextra);
    radextra.parentNode.insertBefore(digestPane, radextra);
    radextra.parentNode.insertBefore(votePane, radextra);
    radextra.parentNode.insertBefore(benchPane, radextra);

    let activeGroup = "home";
    let activeSub = "overview";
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
          '<h3>🗳️ 주제 선정·투표</h3><p class="radmuted">직접 선정 1편 + 공동 투표 1편. 절차는 블로그별 슬롯 표시를 확인하세요.</p>' +
          '<p class="radmuted">V4 계정으로 한 번만 로그인하면 주제 투표 · 제작 배정 · AI 소통실이 모두 자동 연결됩니다.</p>' +
          '<form id="hub-vote-login" style="max-width:400px">' +
          '<label>이메일<input type="email" id="hv-email" required autocomplete="username" placeholder="등록 이메일"></label>' +
          '<label>비밀번호<input type="password" id="hv-pass" required autocomplete="current-password" placeholder="비밀번호"></label>' +
          '<button type="submit" class="primary">로그인하고 투표 열기</button>' +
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
        if (Number.isFinite(h) && h > 300 && h < 12000) {
          prodFrame.style.height = h + "px";
        }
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
      if (activeGroup === "production" || activeGroup === "video") {
        subHtml += '<a class="hub-ext" href="./production/secure.html" target="_blank" rel="noopener">제작관리 새창 ↗</a>';
      } else if (activeSub === "rad-bench-channels") {
        subHtml += '<a class="hub-ext" href="./benchmark-channels.html" target="_blank" rel="noopener">벤치마킹 새창 ↗</a>';
      }
      hubSub.innerHTML = subHtml;
    }

    function hideAllExtra() {
      prodPane.hidden = true;
      digestPane.hidden = true;
      votePane.hidden = true;
      benchPane.hidden = true;
    }

    function activateSub(groupId, subId) {
      const group = GROUPS.find(g => g.id === groupId) || GROUPS[0];
      const sub = group.subs.find(s => s.id === subId) || group.subs[0];
      activeGroup = group.id;
      activeSub = sub.id;
      renderBars();
      hideAllExtra();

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
        if (window.RadarAiDigest) {
          window.RadarAiDigest.mount(digestPane);
        }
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
      }
    }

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
      if (target === "clips") {
        activateSub("video", "vid-perf");
        return;
      }
      for (const g of GROUPS) {
        const found = g.subs.find(s => s.kind === "rad" && s.radtab === target);
        if (found) {
          activeGroup = g.id;
          activeSub = found.id;
          hideAllExtra();
          renderBars();
          break;
        }
      }
    });

    const h = location.hash || "";
    if (/^#review-[1-9]/.test(h)) {
      activateSub("ai", "ai-review");
    } else if (h === "#production") {
      activateSub("production", "prod-owners");
    } else if (h === "#vote") {
      activateSub("keyword", "kw-vote");
    } else if (h === "#keyword") {
      activateSub("keyword", "kw-search");
    } else if (h === "#brief" || h === "#digest") {
      activateSub("ai", "ai-digest");
    } else {
      renderBars();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
