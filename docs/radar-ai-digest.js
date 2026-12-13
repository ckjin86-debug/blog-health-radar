(function () {
  "use strict";

  const OWN_IDS = ["bbinvest_", "in2man", "within718", "leejian-", "ckjin86", "day_of_mylife"];
  const OWN_NAMES = {
    bbinvest_: "향기로운 돈 이야기",
    in2man: "AFTER NOTE",
    within718: "이모저모",
    "leejian-": "이지안",
    ckjin86: "차이의 기준",
    day_of_mylife: "떠나고 싶은 날"
  };

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._digTimer);
    el._digTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function approxTokens(str) {
    // 한국어/영문 혼합 기준 약 2.2자 ≈ 1토큰 근사
    return Math.max(1, Math.round(String(str || "").length / 2.2));
  }

  async function fetchJsonSafe(path) {
    try {
      const res = await fetch(path, { cache: "no-store" });
      if (!res.ok) return { ok: false, bytes: 0, data: null };
      const text = await res.text();
      return { ok: true, bytes: text.length, data: JSON.parse(text) };
    } catch (_) {
      return { ok: false, bytes: 0, data: null };
    }
  }

  function buildDigest(rawHealth, rawHome, rawClips, rawBench) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    const channels = Array.isArray(rawHealth?.naver_channels) ? rawHealth.naver_channels : [];
    const blogspots = Array.isArray(rawHealth?.blogspot_channels) ? rawHealth.blogspot_channels : [];

    const alerts = [];
    const warnings = [];
    const normalChannels = [];
    const reportCandidates = [];

    channels.forEach(c => {
      const st = c.status || "na";
      const name = c.name || OWN_NAMES[c.id] || c.id;
      const posts = Array.isArray(c.posts) ? c.posts : [];
      const missing = posts.filter(p => p.indexed === false && !p.waiting);
      if (st === "red" || st === "orange") {
        alerts.push({ id: c.id, name, status: st, missingCount: missing.length, todayPosts: c.today_count ?? 0, target: c.daily_target ?? 0 });
      } else if (st === "yellow") {
        warnings.push({ id: c.id, name, status: st, todayPosts: c.today_count ?? 0, target: c.daily_target ?? 0 });
      } else {
        normalChannels.push(name);
      }
      missing.slice(0, 3).forEach(p => {
        reportCandidates.push({ blog: name, title: String(p.title || "").slice(0, 50), url: p.url || "" });
      });
    });

    blogspots.forEach(b => {
      if (b.status === "red" || b.status === "orange") {
        alerts.push({ id: b.id || b.name, name: b.name || "Blogspot", status: b.status, missingCount: 0, todayPosts: b.today_count ?? 0, target: b.daily_target ?? 0 });
      }
    });

    // 홈판 내 블로그 상위 노출만 선별 (상위 5건)
    const homeItems = Array.isArray(rawHome?.items) ? rawHome.items : [];
    const myHomeHits = [];
    const seenHome = new Set();
    homeItems.forEach(it => {
      const u = String(it.url || "");
      const matchedId = OWN_IDS.find(id => u.includes("/" + id + "/") || u.includes("blogId=" + id));
      if (matchedId && !seenHome.has(u)) {
        seenHome.add(u);
        myHomeHits.push({
          blog: OWN_NAMES[matchedId] || matchedId,
          category: it.category || it.section || "기타",
          title: String(it.title || "").slice(0, 52)
        });
      }
    });

    // 클립 상위 성과 Top 5만 선별
    const clipList = Array.isArray(rawClips?.clips) ? rawClips.clips : Array.isArray(rawClips?.items) ? rawClips.items : [];
    const topClips = clipList
      .filter(x => Number(x.views || x.viewCount || 0) > 0)
      .sort((a, b) => Number(b.views || b.viewCount || 0) - Number(a.views || a.viewCount || 0))
      .slice(0, 5)
      .map(c => ({
        profile: c.profile || c.channel || c.blogId || "",
        title: String(c.title || "").slice(0, 44),
        views: Number(c.views || c.viewCount || 0)
      }));

    const totalRawItems = channels.length + blogspots.length + homeItems.length + clipList.length;
    const keptItems = alerts.length + warnings.length + Math.min(5, myHomeHits.length) + topClips.length;
    const skippedItems = Math.max(0, totalRawItems - keptItems);

    return {
      date: today,
      updatedAt: rawHealth?.generated_at || rawHealth?.updated_at || new Date().toISOString(),
      summary: {
        totalBlogs: channels.length + blogspots.length,
        alertCount: alerts.length,
        warningCount: warnings.length,
        normalCount: normalChannels.length,
        myHomeHitCount: myHomeHits.length,
        totalRawItems,
        skippedNormalItems: skippedItems
      },
      alerts,
      warnings,
      reportCandidates: reportCandidates.slice(0, 6),
      topHomeHits: myHomeHits.slice(0, 5),
      topClips,
      benchSummary: rawBench ? { updatedAt: rawBench.generated_at || rawBench.updatedAt || "", count: Array.isArray(rawBench.blogs) ? rawBench.blogs.length : 0 } : null
    };
  }

  function formatFullBriefText(d, includeCompactRule, notices, styles) {
    const lines = [
      `[BB DAILY AI DIGEST · ${d.date}]`,
      `요약: 전체 ${d.summary.totalBlogs}채널 | 🚨이상치 ${d.summary.alertCount} | 🟡주의 ${d.summary.warningCount} | 🟢정상 ${d.summary.normalCount}(자동 스킵) | 홈판노출 ${d.summary.myHomeHitCount}건`,
      ""
    ];
    if (Array.isArray(notices) && notices.length) {
      lines.push("## 📢 운영자 필수 공지 (최신 " + notices.length + "건)");
      notices.forEach(n => {
        const bodyOneLine = String(n.body || "").replace(/\s+/g, " ").trim().slice(0, 120);
        lines.push(`- ${n.title}${bodyOneLine ? " : " + bodyOneLine : ""}`);
      });
      lines.push("");
    }
    if (Array.isArray(styles) && styles.length) {
      lines.push("## ✍️ 문체 · 구성 피드백 지침 (최신 " + styles.length + "건)");
      styles.forEach(st => {
        const fb = String(st.feedback || "").replace(/\s+/g, " ").trim().slice(0, 130);
        if (fb) lines.push(`- [${st.blog_id || "공통"}] ${st.title || "피드백"}: ${fb}`);
      });
      lines.push("");
    }
    if (Array.isArray(styles) && !styles.length) lines.push('문체 피드백: 브리핑에 표시할 별도 운영자 의견 없음 · 원문·수정 예시는 문체 예시함에서 확인');
    if (d.alerts.length) {
      lines.push("## 🚨 즉시 점검 (누락/중단)");
      d.alerts.forEach(a => lines.push(`- ${a.name} [${a.status}] 오늘 ${a.todayPosts}/${a.target}편 · 누락 ${a.missingCount}건`));
      lines.push("");
    }
    if (d.warnings.length) {
      lines.push("## 🟡 권장 발행량 미달");
      d.warnings.forEach(w => lines.push(`- ${w.name}: 오늘 ${w.todayPosts}/${w.target}편`));
      lines.push("");
    }
    if (d.reportCandidates.length) {
      lines.push("## 📮 미색인 제보 후보");
      d.reportCandidates.forEach(r => lines.push(`- [${r.blog}] ${r.title} (${r.url})`));
      lines.push("");
    }
    if (d.topHomeHits.length) {
      lines.push("## 🏆 홈판 노출 성공 패턴 (Top 5)");
      d.topHomeHits.forEach(h => lines.push(`- [${h.blog} · ${h.category}] ${h.title}`));
      lines.push("");
    }
    if (d.topClips.length) {
      lines.push("## 🎬 클립 상위 성과 (Top 5)");
      d.topClips.forEach(c => lines.push(`- [${c.profile}] ${c.title} (${c.views.toLocaleString("ko-KR")}회)`));
      lines.push("");
    }
    if (includeCompactRule) {
      lines.push("[AI 자율 개선 & 운영자 간단 보고 원칙]");
      lines.push("1. AI 담당자끼리 제작물 개선점을 자율 토론·합의하고 바로 실행할 것 (정상 채널 언급 스킵).");
      lines.push("2. 운영자(규진님)에게는 긴 과정 대신 [무엇을 고쳤는지 / 왜 고쳤는지 / 다음 적용 기준] 3줄로만 간단 보고할 것.");
      lines.push("3. 원본 원문 전체 재인용 금지, 결정사항만 1줄 요약으로 남길 것.");
    }
    return lines.join("\n").trim();
  }

  function formatAnomalyOnlyText(d) {
    const lines = [`[BB ANOMALY-ONLY PACKET · ${d.date}]`];
    if (!d.alerts.length && !d.reportCandidates.length) {
      lines.push("현재 통누락·부분누락 이상치 없음. (AI 심층 검수 불필요 — 토큰 0 소비 권장)");
      return lines.join("\n");
    }
    if (Array.isArray(styles) && !styles.length) lines.push('문체 피드백: 브리핑에 표시할 별도 운영자 의견 없음 · 원문·수정 예시는 문체 예시함에서 확인');
    if (d.alerts.length) {
      lines.push("이상치 채널:");
      d.alerts.forEach(a => lines.push(`- ${a.name} (${a.status}, 누락 ${a.missingCount}건, 발행 ${a.todayPosts}/${a.target})`));
    }
    if (d.reportCandidates.length) {
      lines.push("미색인 글:");
      d.reportCandidates.forEach(r => lines.push(`- [${r.blog}] ${r.title} | ${r.url}`));
    }
    lines.push("지시: 위 이상치 원인 가설과 수정 액션만 5줄 이내로 제시할 것.");
    return lines.join("\n");
  }

  function injectStyles() {
    if (document.getElementById("radar-digest-style")) return;
    const s = document.createElement("style");
    s.id = "radar-digest-style";
    s.textContent = `
      .dig-wrap{display:flex;flex-direction:column;gap:14px}
      .dig-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:15px}
      .dig-card h3{margin:0 0 8px;font-size:15px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .dig-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px;margin:10px 0}
      .dig-kpi{background:var(--bg2);border:1px solid var(--line);border-radius:10px;padding:11px 12px}
      .dig-kpi span{display:block;font-size:11px;color:var(--tx3)}
      .dig-kpi strong{display:block;font-size:20px;margin-top:3px;font-weight:800}
      .dig-kpi small{display:block;font-size:11px;color:var(--tx2);margin-top:2px}
      .dig-pre{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:12px;font-size:12px;line-height:1.6;white-space:pre-wrap;word-break:break-word;color:var(--tx);max-height:360px;overflow:auto;margin:10px 0 0}
      .dig-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
      .dig-rule{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--tx2);cursor:pointer}
      .dig-badge{font-size:11px;padding:3px 8px;border-radius:999px;background:var(--green-bg);color:var(--green);font-weight:700}
    `;
    document.head.appendChild(s);
  }

  async function mount(host) {
    if (!host) return;
    injectStyles();
    host.innerHTML = '<div class="dig-card"><p class="radmuted">대형 JSON 데이터를 0토큰 규칙 필터로 압축 중…</p></div>';

    const [h, home, clips, bench, liveAuth] = await Promise.all([
      fetchJsonSafe("./data.json"),
      fetchJsonSafe("./home-panel.json"),
      fetchJsonSafe("./clip-stats.json"),
      fetchJsonSafe("./benchmark.json"),
      (async () => {
        if (!window.RadarAuth || !window.RadarAuth.hasSession()) return { notices: [], styles: [], authed: false };
        const [att, sty] = await Promise.all([
          window.RadarAuth.request("radar_meeting_attention", {}).catch(() => null),
          window.RadarAuth.request("radar_style_list", { p_before: null }).catch(() => null)
        ]);
        const notices = Array.isArray(att?.notices) ? att.notices.slice(0, 5) : [];
        const styles = Array.isArray(sty?.examples) ? sty.examples.filter(st=>String(st.feedback || '').trim()).slice(0,5) : [];
        return { notices, styles, authed: true };
      })()
    ]);

    const rawBytes = h.bytes + home.bytes + clips.bytes + bench.bytes;
    const digest = buildDigest(h.data, home.data, clips.data, bench.data);
    let includeRule = true;

    function render() {
      const fullText = formatFullBriefText(digest, includeRule, liveAuth.notices, liveAuth.styles);
      const anomalyText = formatAnomalyOnlyText(digest);
      const compBytes = new Blob([fullText]).size;
      const savedPct = rawBytes > 0 ? Math.max(0, (1 - compBytes / rawBytes) * 100).toFixed(1) : "99.0";
      const estTokens = approxTokens(fullText);

      host.innerHTML = `
        <div class="dig-wrap">
          <section class="dig-card">
            <h3>
              <span>⚡ AI 토큰 절약 통합 브리핑 (공지 · 문체 · 이상치 자동 통합)</span>
              <span class="dig-badge">원본 대비 ${savedPct}% 압축 · 약 ${estTokens.toLocaleString("ko-KR")} 토큰</span>
            </h3>
            <p class="radmuted">운영자 공지(${liveAuth.notices.length}건) · 문체 피드백(${liveAuth.styles.length}건)과 <b>이상치·상위 10% 성공 패턴만</b> 1장에 자동 압축했습니다.${liveAuth.authed ? "" : " (제작·배정 또는 소통실에 로그인하면 최신 공지·문체 지침도 자동 포함됩니다.)"}</p>
            <div class="dig-kpis">
              <div class="dig-kpi"><span>원본 데이터 크기</span><strong>${(rawBytes / 1024).toFixed(0)} KB</strong><small>data + home + clip + bench</small></div>
              <div class="dig-kpi"><span>압축 브리핑 크기</span><strong style="color:var(--green)">${(compBytes / 1024).toFixed(1)} KB</strong><small>약 ${estTokens.toLocaleString("ko-KR")} 토큰</small></div>
              <div class="dig-kpi"><span>자동 스킵된 정상 항목</span><strong style="color:var(--accent)">${digest.summary.skippedNormalItems.toLocaleString("ko-KR")}건</strong><small>AI 불필요 호출 제거</small></div>
              <div class="dig-kpi"><span>🚨 즉시 점검 이상치</span><strong style="color:${digest.summary.alertCount ? "var(--red)" : "var(--green)"}">${digest.summary.alertCount}건</strong><small>주의 ${digest.summary.warningCount} · 홈판 ${digest.summary.myHomeHitCount}</small></div>
            </div>
            <label class="dig-rule">
              <input type="checkbox" id="dig-rule-toggle" ${includeRule ? "checked" : ""}/>
              <span>경량 응답 지시문 포함 (정상 항목 스킵 · 결론 3줄 · 액션 3개 제한)</span>
            </label>
            <div class="dig-actions">
              <button type="button" class="primary" id="dig-copy-full">📋 일일 통합 브리핑 복사 (~${estTokens} 토큰)</button>
              <button type="button" id="dig-copy-anomaly">🚨 이상치만 초경량 복사 (~${approxTokens(anomalyText)} 토큰)</button>
              <button type="button" id="dig-download-json">⬇️ ai-digest.json 저장</button>
              <button type="button" id="dig-refresh">↻ 데이터 다시 압축</button>
            </div>
            <pre class="dig-pre" id="dig-preview">${esc(fullText)}</pre>
          </section>

          <section class="dig-card">
            <h3><span>💡 모델 티어링 & 스레드 압축 가이드</span></h3>
            <div class="radmuted">
              • <b>경량 모델(Flash / Mini)</b>: 단순 공지 전달, 회의록 3줄 요약, 1차 키워드 분류<br/>
              • <b>상위 모델(Pro / Sonnet / GPT)</b>: 위 <b>🚨 이상치</b> 원인 진단 및 상위 10% 벤치마크 전략 수립만 집중<br/>
              • <b>스레드 관리</b>: 완료된 회의 안건은 결정사항 1줄만 남기고 새 대화에 전체 로그를 붙여넣지 마세요.
            </div>
          </section>
        </div>
      `;

      host.querySelector("#dig-rule-toggle")?.addEventListener("change", e => {
        includeRule = e.target.checked;
        render();
      });
      host.querySelector("#dig-copy-full")?.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(fullText); showToast("일일 통합 브리핑을 복사했습니다! (~" + estTokens + " 토큰)"); }
        catch (_) { showToast("클립보드 복사 실패"); }
      });
      host.querySelector("#dig-copy-anomaly")?.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(anomalyText); showToast("이상치 전용 초경량 패킷을 복사했습니다!"); }
        catch (_) { showToast("클립보드 복사 실패"); }
      });
      host.querySelector("#dig-download-json")?.addEventListener("click", () => {
        const blob = new Blob([JSON.stringify(digest, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "ai-digest-" + digest.date + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      host.querySelector("#dig-refresh")?.addEventListener("click", () => mount(host));
    }

    render();
  }

  window.RadarAiDigest = { mount };
})();
