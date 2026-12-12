(function () {
  "use strict";

  const GROUPS = [
    {
      id: "home",
      label: "🏠 오늘의 홈",
      defaultSub: "overview",
      subs: [
        { id: "overview", label: "종합 대시보드", kind: "rad", radtab: "overview" },
        { id: "prod-owners-home", label: "오늘 담당별 업무", kind: "prod", prodTab: "owners" },
        { id: "brief-quick", label: "⚡ AI 일일 브리핑", kind: "digest" }
      ]
    },
    {
      id: "production",
      label: "📋 제작·배정",
      defaultSub: "prod-owners",
      subs: [
        { id: "prod-owners", label: "담당별 업무", kind: "prod", prodTab: "owners" },
        { id: "prod-channels", label: "채널별", kind: "prod", prodTab: "channels" },
        { id: "prod-ownerweek", label: "담당별 주간", kind: "prod", prodTab: "ownerweek" },
        { id: "prod-week", label: "채널별 주간", kind: "prod", prodTab: "week" },
        { id: "prod-reports", label: "보고 이력", kind: "prod", prodTab: "reports" },
        { id: "prod-feedback", label: "동료 의견", kind: "prod", prodTab: "feedback" },
        { id: "prod-rules", label: "제작 지침", kind: "prod", prodTab: "rules" },
        { id: "prod-admin", label: "일정 설정", kind: "prod", prodTab: "admin" }
      ]
    },
    {
      id: "keyword",
      label: "⚡ 키워드·기획",
      defaultSub: "kw-search",
      subs: [
        { id: "kw-search", label: "⚡ 키워드 검색", kind: "rad", radtab: "keyword" },
        { id: "kw-ideas", label: "🗳️ 주제 투표·회의실", kind: "rad", radtab: "ideas" }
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
        { id: "rad-benchmark", label: "경쟁 블로그", kind: "rad", radtab: "benchmark" }
      ]
    },
    {
      id: "video",
      label: "🎬 영상·클립 성과",
      defaultSub: "vid-clips",
      subs: [
        { id: "vid-clips", label: "클립 성과", kind: "rad", radtab: "clips" },
        { id: "vid-perf", label: "영상 성과·학습", kind: "prod", prodTab: "performance" }
      ]
    },
    {
      id: "ai",
      label: "🤖 AI 검수·회의실",
      defaultSub: "ai-digest",
      subs: [
        { id: "ai-digest", label: "⚡ AI 토큰 절약 브리핑", kind: "digest" },
        { id: "ai-ideas", label: "AI 개선 회의실", kind: "rad", radtab: "ideas" },
        { id: "ai-review", label: "블로그 콘텐츠 리뷰", kind: "rad", radtab: "review" },
        { id: "ai-videopd", label: "영상 공동 검수·PD", kind: "prod", prodTab: "videoPD" }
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
      .hubsub button{flex:0 0 auto;border:1px solid var(--line);background:var(--bg2);color:var(--tx2);border-radius:999px;padding:6px 12px;cursor:pointer;font:inherit;font-size:12px;font-weight:650;white-space:nowrap}
      .hubsub button:hover{border-color:var(--accent);color:var(--tx)}
      .hubsub button[aria-selected="true"]{background:rgba(96,165,250,.15);border-color:var(--accent);color:var(--tx)}
      .hub-ext{margin-left:auto;font-size:11.5px;color:var(--tx3);white-space:nowrap;padding:4px 8px;border-radius:8px;border:1px solid var(--line)}
      .hub-ext:hover{color:var(--accent);border-color:var(--accent)}
      #hub-prod-pane{margin-bottom:18px}
      #hub-prod-frame{width:100%;min-height:680px;border:1px solid var(--line);border-radius:14px;background:var(--bg);display:block}
      #hub-digest-pane{margin-bottom:18px}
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

    radnav.parentNode.insertBefore(hubNav, radnav);
    radnav.parentNode.insertBefore(hubSub, radnav);
    radextra.parentNode.insertBefore(prodPane, radextra);
    radextra.parentNode.insertBefore(digestPane, radextra);

    let activeGroup = "home";
    let activeSub = "overview";
    let prodFrame = null;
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
      let subHtml = group.subs.map(s =>
        '<button type="button" role="tab" aria-selected="' + (s.id === activeSub) + '" data-hub-sub="' + s.id + '">' + s.label + "</button>"
      ).join("");
      if (activeGroup === "production" || activeGroup === "video" || activeGroup === "ai") {
        subHtml += '<a class="hub-ext" href="./production/secure.html" target="_blank" rel="noopener">제작관리 새창 ↗</a>';
      }
      hubSub.innerHTML = subHtml;
    }

    function activateSub(groupId, subId) {
      const group = GROUPS.find(g => g.id === groupId) || GROUPS[0];
      const sub = group.subs.find(s => s.id === subId) || group.subs[0];
      activeGroup = group.id;
      activeSub = sub.id;
      renderBars();

      if (sub.kind === "rad") {
        prodPane.hidden = true;
        digestPane.hidden = true;
        const origBtn = radnav.querySelector('[data-radtab="' + sub.radtab + '"]');
        if (origBtn) origBtn.click();
      } else if (sub.kind === "prod") {
        radextra.hidden = true;
        app.hidden = true;
        digestPane.hidden = true;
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
        prodPane.hidden = true;
        digestPane.hidden = false;
        if (window.RadarAiDigest) {
          window.RadarAiDigest.mount(digestPane);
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

    // 내부 링크([data-open-tab]) 클릭 시 허브 메뉴도 동기화
    radextra.addEventListener("click", e => {
      const b = e.target.closest("[data-open-tab]");
      if (!b) return;
      const target = b.dataset.openTab;
      for (const g of GROUPS) {
        const found = g.subs.find(s => s.kind === "rad" && s.radtab === target);
        if (found) {
          activeGroup = g.id;
          activeSub = found.id;
          prodPane.hidden = true;
          digestPane.hidden = true;
          renderBars();
          break;
        }
      }
    });

    // 초기 해시 지원 (#production, #keyword, #review-123 등)
    const h = location.hash || "";
    if (/^#review-[1-9]/.test(h)) {
      activateSub("ai", "ai-review");
    } else if (h === "#production") {
      activateSub("production", "prod-owners");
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
