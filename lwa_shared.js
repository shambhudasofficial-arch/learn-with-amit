/* Shared utilities for Learn With am!T:
 * - Page protection (disable right-click, F12, DevTools shortcuts, optional Ctrl+P)
 * - Comfortable light/dark theme sync
 * - AI-powered personalized feedback engine
 * - Crisp inline SVG bar & pie/donut charts
 * - Tiled watermark helper (student results)
 * - Admin-only PDF report generator
 * - Batch matching & exam categorization helpers
 */
(function (global) {
  "use strict";

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec || 0)));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function applyStoredTheme() {
    const saved = localStorage.getItem("lwa_theme") || "light";
    document.body.classList.toggle("dark", saved === "dark");
    document.documentElement.classList.toggle("dark", saved === "dark");
    updateThemeButtons(saved);
    refreshWatermarks();
  }

  function updateThemeButtons(theme) {
    const label = theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";
    const iconSvg = theme === "dark"
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.title = label;
      btn.setAttribute("aria-label", label);
      btn.innerHTML = iconSvg;
    });
  }

  function toggleTheme() {
    const next = document.body.classList.contains("dark") ? "light" : "dark";
    localStorage.setItem("lwa_theme", next);
    document.body.classList.toggle("dark", next === "dark");
    document.documentElement.classList.toggle("dark", next === "dark");
    updateThemeButtons(next);
    refreshWatermarks();
    try {
      document.querySelectorAll("iframe").forEach((f) => {
        try { f.contentWindow?.postMessage({ type: "lwa_theme_sync" }, "*"); } catch {}
      });
    } catch {}
    return next;
  }

  function initProtection(opts = {}) {
    const blockPrint = Boolean(opts.blockPrint);
    document.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      return false;
    });
    document.addEventListener("keydown", (e) => {
      const key = (e.key || "").toLowerCase();
      if (key === "f12" || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c", "k"].includes(key)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if ((e.ctrlKey || e.metaKey) && ["u", "s"].includes(key)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if (blockPrint && (e.ctrlKey || e.metaKey) && key === "p") {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    }, true);
    document.addEventListener("dragstart", (e) => {
      if (e.target && e.target.tagName === "IMG") e.preventDefault();
    });
  }

  function normalizeBatches(val, legacyBatchStr) {
    const out = [];
    if (Array.isArray(val)) {
      val.forEach((b) => {
        const s = String(b || "").trim();
        if (s && !out.includes(s)) out.push(s);
      });
    }
    if (!out.length && legacyBatchStr) {
      String(legacyBatchStr)
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((s) => { if (!out.includes(s)) out.push(s); });
    }
    return out;
  }

  function testVisibleToBatches(assignedBatches, studentBatches) {
    const assigned = Array.isArray(assignedBatches) ? assignedBatches.map((x) => String(x || "").trim()).filter(Boolean) : [];
    if (!assigned.length || assigned.includes("all")) return true;
    const stu = Array.isArray(studentBatches) ? studentBatches.map((x) => String(x || "").trim()).filter(Boolean) : [];
    return assigned.some((b) => stu.includes(b));
  }

  function inferExamCategory(obj) {
    if (!obj) return "practice";
    const raw = String(obj.examCategory || obj.categoryType || "").toLowerCase().trim();
    if (raw === "live_mock" || raw === "live" || raw === "mock") return "live_mock";
    if (raw === "practice" || raw === "practice_exam") return "practice";
    if (obj.isPaid === true || Number(obj.pointsCost || 0) > 0) return "live_mock";
    if (String(obj.testId || obj.id || "").includes("rajbhasha")) return "live_mock";
    return "practice";
  }

  function getTestPlacements(test) {
    if (!test) return { liveMock: false, practice: false };
    const hasExplicit = (typeof test.includeInLiveMock === "boolean") || (typeof test.includeInPractice === "boolean");
    if (hasExplicit) {
      return {
        liveMock: Boolean(test.includeInLiveMock),
        practice: Boolean(test.includeInPractice)
      };
    }
    const cat = inferExamCategory(test);
    return {
      liveMock: cat === "live_mock",
      practice: cat === "practice"
    };
  }

  function computeSectionStats(report) {
    if (Array.isArray(report?.sectionStats) && report.sectionStats.length) {
      return report.sectionStats.map((s) => ({
        name: s.name || "General",
        total: Number(s.total || 0),
        correct: Number(s.correct || 0),
        wrong: Number(s.wrong || 0),
        unattempted: Number(s.unattempted || 0),
        score: Number(s.score || 0),
        maxMarks: Number(s.maxMarks || 0),
        accuracy: Number(s.accuracy ?? 0)
      }));
    }
    const qs = Array.isArray(report?.questions) ? report.questions : [];
    if (qs.length) {
      const map = new Map();
      qs.forEach((q) => {
        const name = q.sectionName || "Overall";
        if (!map.has(name)) map.set(name, { name, total: 0, correct: 0, wrong: 0, unattempted: 0, score: 0, maxMarks: 0 });
        const b = map.get(name);
        b.total++;
        if (q.status === "correct") { b.correct++; b.score += Number(q.awarded ?? 1); b.maxMarks += Number(q.positiveMarks ?? q.awarded ?? 1); }
        else if (q.status === "wrong") { b.wrong++; b.score += Number(q.awarded ?? 0); b.maxMarks += Number(q.positiveMarks ?? 1); }
        else { b.unattempted++; b.maxMarks += Number(q.positiveMarks ?? 1); }
      });
      return Array.from(map.values()).map((b) => {
        const att = b.correct + b.wrong;
        return {
          ...b,
          score: Number(b.score.toFixed(2)),
          maxMarks: Number(b.maxMarks.toFixed(2)),
          accuracy: att ? Number(((b.correct / att) * 100).toFixed(1)) : 0
        };
      });
    }
    return [{
      name: report?.testTitle || "Overall",
      total: Number(report?.correct || 0) + Number(report?.wrong || 0) + Number(report?.unattempted || 0),
      correct: Number(report?.correct || 0),
      wrong: Number(report?.wrong || 0),
      unattempted: Number(report?.unattempted || 0),
      score: Number(report?.score || 0),
      maxMarks: Number(report?.maxMarks || report?.score || 0),
      accuracy: Number(report?.accuracy || 0)
    }];
  }

  function buildAiFeedback(report, studentName) {
    const firstName = String(studentName || "Student").trim().split(/\s+/)[0] || "Student";
    const correct = Number(report?.correct || 0);
    const wrong = Number(report?.wrong || 0);
    const skip = Number(report?.unattempted || 0);
    const total = correct + wrong + skip;
    const attempted = correct + wrong;
    const accuracy = report?.accuracy !== undefined
      ? Number(report.accuracy)
      : (attempted ? Number(((correct / attempted) * 100).toFixed(1)) : 0);
    const sections = computeSectionStats(report);
    const sorted = [...sections].sort((a, b) => a.accuracy - b.accuracy);
    const weakest = sorted[0];
    const strongest = sorted[sorted.length - 1];
    const weakList = sections.filter((s) => s.accuracy < 60);
    const mediumList = sections.filter((s) => s.accuracy >= 60 && s.accuracy < 80);

    let level = "Growing";
    let headline = `Keep going, ${firstName}! Let's build stronger fundamentals.`;
    if (accuracy >= 85 && skip <= Math.max(1, total * 0.15)) {
      level = "Excellent";
      headline = `Outstanding effort, ${firstName}! You're exam-ready.`;
    } else if (accuracy >= 70) {
      level = "Strong";
      headline = `Solid performance, ${firstName}! A little focus will push you to the top.`;
    } else if (accuracy >= 50) {
      level = "Developing";
      headline = `Good attempt, ${firstName}! Targeted revision will boost your score fast.`;
    }

    const negLoss = (Array.isArray(report?.questions) ? report.questions : [])
      .filter((q) => q.status === "wrong" && Number(q.awarded || 0) < 0)
      .reduce((sum, q) => sum + Math.abs(Number(q.awarded || 0)), 0);

    const insights = [];
    if (sections.length > 1 && strongest && weakest && strongest.name !== weakest.name) {
      insights.push(`Your strongest section is **${strongest.name}** (${strongest.accuracy}% accuracy), while **${weakest.name}** (${weakest.accuracy}%) needs the most attention.`);
    } else if (weakest) {
      insights.push(`In **${weakest.name}**, you scored ${weakest.score}${weakest.maxMarks ? ` / ${weakest.maxMarks}` : ""} with ${weakest.accuracy}% accuracy.`);
    }

    if (negLoss > 0) {
      insights.push(`You lost ${Number(negLoss.toFixed(2))} marks to negative marking across ${wrong} wrong answer${wrong === 1 ? "" : "s"}. Reducing guesswork can recover these marks immediately.`);
    } else if (wrong > 0) {
      insights.push(`Review the ${wrong} incorrect question${wrong === 1 ? "" : "s"} below—understanding the concept behind each explanation prevents repeat mistakes.`);
    }

    if (total > 0 && skip / total >= 0.25) {
      insights.push(`You skipped ${skip} of ${total} questions (${Math.round((skip / total) * 100)}%). Practicing under sectional time pressure will help increase safe attempts.`);
    }

    const timeSec = Number(report?.timeTakenSeconds || 0);
    if (timeSec > 0 && attempted > 0) {
      const avg = Math.round(timeSec / attempted);
      insights.push(`Your average pace was about ${avg}s per attempted question (${fmtTime(timeSec)} total).`);
    }

    const weakAreas = weakList.length
      ? weakList.map((s) => `${s.name} (${s.accuracy}%)`)
      : (mediumList.length ? mediumList.map((s) => `${s.name} (${s.accuracy}%)`) : (wrong > 0 ? [`Review ${wrong} missed concept${wrong === 1 ? "" : "s"}`] : ["No critical weak areas detected"]));

    const actions = [];
    if (weakList.length) {
      actions.push(`Dedicate your next 2 practice sessions to **${weakList.map((w) => w.name).join(", ")}** before attempting the next Live Mock.`);
    }
    if (wrong > 0) {
      actions.push(`Filter the review below by **Wrong** and note down the key rule/term for each missed question.`);
    }
    if (skip > 0) {
      actions.push(`Check **Unattempted** questions to separate time-shortage skips from unfamiliar topics.`);
    }
    if (!actions.length) {
      actions.push(`Keep maintaining your streak—attempt a higher-difficulty timed mock to lock in top leaderboard rank!`);
    }

    return {
      level,
      headline,
      accuracy,
      weakAreas,
      insights,
      actions,
      sections
    };
  }

  function renderBarChartSvg(sections, opts = {}) {
    const forPrint = Boolean(opts.forPrint);
    const list = Array.isArray(sections) && sections.length ? sections : [{ name: "Overall", accuracy: 0, score: 0, maxMarks: 0 }];
    const rowH = 38;
    const labelW = 165;
    const chartW = 280;
    const totalW = labelW + chartW + 66;
    const totalH = Math.max(96, list.length * rowH + 28);
    const textCol = forPrint ? "#1e293b" : "var(--text)";
    const mutedCol = forPrint ? "#64748b" : "var(--muted)";
    const trackCol = forPrint ? "#e2e8f0" : "var(--border)";

    const bars = list.map((s, i) => {
      const y = 18 + i * rowH;
      const pct = Math.max(0, Math.min(100, Number(s.accuracy || 0)));
      const barW = Math.round((pct / 100) * chartW);
      const fill = pct >= 75 ? "#0d9488" : (pct >= 50 ? "#d97706" : "#dc2626");
      const rawName = String(s.name || "Section");
      const shortName = rawName.length > 22 ? rawName.slice(0, 21) + "…" : rawName;
      return `
        <text x="${labelW - 10}" y="${y + 16}" text-anchor="end" font-size="12" font-weight="600" fill="${textCol}">${esc(shortName)}</text>
        <rect x="${labelW}" y="${y + 4}" width="${chartW}" height="16" rx="8" fill="${trackCol}" opacity="0.55"></rect>
        <rect x="${labelW}" y="${y + 4}" width="${Math.max(barW, pct > 0 ? 6 : 0)}" height="16" rx="8" fill="${fill}"></rect>
        <text x="${labelW + chartW + 10}" y="${y + 16}" font-size="12" font-weight="800" fill="${fill}">${pct}%</text>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${totalW} ${totalH}" style="width:100%;max-width:${totalW}px;height:auto;display:block;margin:0 auto;" role="img" aria-label="Section-wise accuracy bar chart">
        ${bars}
        <text x="${labelW}" y="${totalH - 4}" font-size="10" fill="${mutedCol}">0%</text>
        <text x="${labelW + chartW / 2}" y="${totalH - 4}" text-anchor="middle" font-size="10" fill="${mutedCol}">50%</text>
        <text x="${labelW + chartW}" y="${totalH - 4}" text-anchor="end" font-size="10" fill="${mutedCol}">100%</text>
      </svg>
    `;
  }

  function renderPieChartSvg(correct, wrong, unattempted, accuracy, opts = {}) {
    const forPrint = Boolean(opts.forPrint);
    const c = Math.max(0, Number(correct || 0));
    const w = Math.max(0, Number(wrong || 0));
    const u = Math.max(0, Number(unattempted || 0));
    const total = c + w + u || 1;
    const r = 56;
    const circ = 2 * Math.PI * r;
    const cLen = (c / total) * circ;
    const wLen = (w / total) * circ;
    const uLen = (u / total) * circ;
    const textCol = forPrint ? "#1e293b" : "var(--text)";
    const mutedCol = forPrint ? "#64748b" : "var(--muted)";
    const trackCol = forPrint ? "#e2e8f0" : "var(--border)";

    return `
      <div style="display:flex;align-items:center;justify-content:center;gap:18px;flex-wrap:wrap;">
        <svg viewBox="0 0 156 156" style="width:146px;height:146px;flex-shrink:0;" role="img" aria-label="Attempt distribution pie chart">
          <g transform="rotate(-90 78 78)">
            <circle cx="78" cy="78" r="${r}" fill="none" stroke="${trackCol}" stroke-width="22"></circle>
            ${c > 0 ? `<circle cx="78" cy="78" r="${r}" fill="none" stroke="#16a34a" stroke-width="22" stroke-dasharray="${cLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="0"></circle>` : ""}
            ${w > 0 ? `<circle cx="78" cy="78" r="${r}" fill="none" stroke="#dc2626" stroke-width="22" stroke-dasharray="${wLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-cLen).toFixed(2)}"></circle>` : ""}
            ${u > 0 ? `<circle cx="78" cy="78" r="${r}" fill="none" stroke="#d97706" stroke-width="22" stroke-dasharray="${uLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-(cLen + wLen)).toFixed(2)}"></circle>` : ""}
          </g>
          <text x="78" y="75" text-anchor="middle" font-size="21" font-weight="900" fill="${textCol}">${Number(accuracy || 0)}%</text>
          <text x="78" y="92" text-anchor="middle" font-size="10" font-weight="700" fill="${mutedCol}">ACCURACY</text>
        </svg>
        <div style="display:flex;flex-direction:column;gap:7px;font-size:12px;">
          <div style="display:flex;align-items:center;gap:7px;"><span style="width:11px;height:11px;border-radius:3px;background:#16a34a;display:inline-block;"></span><span>Correct: <strong>${c}</strong> (${Math.round((c / total) * 100)}%)</span></div>
          <div style="display:flex;align-items:center;gap:7px;"><span style="width:11px;height:11px;border-radius:3px;background:#dc2626;display:inline-block;"></span><span>Wrong: <strong>${w}</strong> (${Math.round((w / total) * 100)}%)</span></div>
          <div style="display:flex;align-items:center;gap:7px;"><span style="width:11px;height:11px;border-radius:3px;background:#d97706;display:inline-block;"></span><span>Unattempted: <strong>${u}</strong> (${Math.round((u / total) * 100)}%)</span></div>
        </div>
      </div>
    `;
  }

  function renderAiFeedbackHtml(report, studentName, opts = {}) {
    const fb = buildAiFeedback(report, studentName);
    const forPrint = Boolean(opts.forPrint);
    const cardBg = forPrint ? "#f8fafc" : "var(--surface-soft)";
    const borderCol = forPrint ? "#cbd5e1" : "var(--border)";
    const accent = forPrint ? "#0f766e" : "var(--teal-dark)";
    const formatInline = (txt) => esc(txt).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

    return `
      <div class="lwa-ai-card" style="background:${cardBg};border:1.5px solid ${borderCol};border-left:5px solid #0d9488;border-radius:14px;padding:16px;margin:14px 0;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <strong style="color:${accent};font-size:1rem;">AI Performance Feedback</strong>
          <span style="font-size:0.74rem;font-weight:800;padding:3px 10px;border-radius:999px;background:rgba(13,148,136,0.14);color:${accent};">${esc(fb.level)}</span>
        </div>
        <p style="font-size:0.93rem;font-weight:700;margin-bottom:8px;">${esc(fb.headline)}</p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
          <span style="font-size:0.78rem;font-weight:700;color:${accent};">Focus / Weak Areas:</span>
          ${fb.weakAreas.map((w) => `<span style="font-size:0.74rem;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(220,38,38,0.12);color:#dc2626;">${esc(w)}</span>`).join("")}
        </div>
        <ul style="margin:0 0 12px 18px;font-size:0.86rem;line-height:1.55;">
          ${fb.insights.map((line) => `<li>${formatInline(line)}</li>`).join("")}
        </ul>
        <div style="font-size:0.82rem;font-weight:800;color:${accent};margin-bottom:4px;">Recommended Next Steps</div>
        <ul style="margin:0 0 14px 18px;font-size:0.85rem;line-height:1.55;">
          ${fb.actions.map((line) => `<li>${formatInline(line)}</li>`).join("")}
        </ul>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;padding-top:12px;border-top:1px dashed ${borderCol};">
          <div>
            <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;letter-spacing:0.03em;margin-bottom:8px;text-align:center;opacity:0.75;">Section-wise Accuracy (Bar Chart)</div>
            ${renderBarChartSvg(fb.sections, opts)}
          </div>
          <div>
            <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;letter-spacing:0.03em;margin-bottom:8px;text-align:center;opacity:0.75;">Attempt Breakdown (Pie Chart)</div>
            ${renderPieChartSvg(report?.correct, report?.wrong, report?.unattempted, fb.accuracy, opts)}
          </div>
        </div>
      </div>
    `;
  }

  const wmCache = new Map();

  function buildWatermarkSvgDataUrl(labelText, opts = {}) {
    const isDark = opts.forPrint ? false : (document.body && document.body.classList.contains("dark"));
    const subRaw = String(labelText || "").trim();
    const sub = subRaw ? subRaw.slice(0, 64) : "Learn With am!T";
    const key = (isDark ? "d:" : "l:") + sub;
    if (wmCache.has(key)) return wmCache.get(key);
    const mainFill = isDark ? "#5eead4" : "#0f766e";
    const mainOp = isDark ? "0.13" : "0.12";
    const subFill = isDark ? "#e2e8f0" : "#0f172a";
    const subOp = isDark ? "0.08" : "0.08";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="190">
      <text x="140" y="92" fill="${mainFill}" fill-opacity="${mainOp}" font-family="Arial,sans-serif" font-size="24" font-weight="900" letter-spacing="1.5" text-anchor="middle" transform="rotate(-24 140 92)">@m!T</text>
      <text x="140" y="114" fill="${subFill}" fill-opacity="${subOp}" font-family="Arial,sans-serif" font-size="10.5" font-weight="600" text-anchor="middle" transform="rotate(-24 140 114)">${esc(sub)}</text>
    </svg>`;
    const url = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
    if (wmCache.size > 24) wmCache.clear();
    wmCache.set(key, url);
    return url;
  }

  function renderWatermarkStyle(labelText, opts = {}) {
    return `background-image:${buildWatermarkSvgDataUrl(labelText, opts)};background-repeat:repeat;background-position:0 0;`;
  }

  function applyWatermark(el, labelText) {
    if (!el) return;
    const lbl = String(labelText || "Learn With am!T").trim();
    el.setAttribute("data-lwa-watermark", "1");
    el.setAttribute("data-lwa-wm-label", lbl);
    el.style.backgroundImage = buildWatermarkSvgDataUrl(lbl);
    el.style.backgroundRepeat = "repeat";
    el.style.backgroundPosition = "0 0";
  }

  function refreshWatermarks() {
    document.querySelectorAll("[data-lwa-watermark='1']").forEach((el) => {
      const lbl = el.getAttribute("data-lwa-wm-label") || "Learn With am!T";
      el.style.backgroundImage = buildWatermarkSvgDataUrl(lbl);
    });
  }

  function ensureResultStyles() {
    if (document.getElementById("lwa-unified-result-css")) return;
    const style = document.createElement("style");
    style.id = "lwa-unified-result-css";
    style.textContent = `
      .rs-card {
        background: var(--surface, #fafcfd); border: 1px solid var(--border, #cbd5e1); border-radius: 14px;
        padding: 18px 20px; margin-bottom: 14px; box-shadow: 0 4px 14px rgba(15,23,42,0.05);
        color: var(--text, #1e293b);
      }
      .rs-stats { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin: 12px 0 10px; }
      @media (max-width: 720px) { .rs-stats { grid-template-columns: repeat(3, 1fr); } }
      @media (max-width: 420px) { .rs-stats { grid-template-columns: repeat(2, 1fr); } }
      .rs-stat {
        background: var(--surface-soft, #f1f5f9); border: 1.5px solid var(--border, #cbd5e1); border-radius: 11px;
        padding: 12px 8px; text-align: center; cursor: pointer; transition: 0.14s ease;
      }
      .rs-stat:hover { border-color: var(--teal, #0d9488); transform: translateY(-1px); }
      .rs-stat.active { border: 2px solid var(--teal, #0d9488); background: var(--teal-tint, rgba(13,148,136,0.11)); box-shadow: 0 2px 10px rgba(13,148,136,0.14); }
      .rs-stat h4 { font-size: 0.78rem; font-weight: 800; color: var(--teal-dark, #0f766e); margin: 0 0 6px; }
      .rs-stat p { font-size: 1.25rem; font-weight: 800; color: var(--text, #1e293b); margin: 0; font-variant-numeric: tabular-nums; }
      .rs-sync-note { font-size: 0.8rem; color: var(--muted, #475569); margin-top: 6px; }

      .rs-qcard {
        background: var(--surface, #fafcfd); border: 1px solid var(--border, #cbd5e1); border-radius: 14px;
        padding: 18px 20px; margin-bottom: 14px; box-shadow: 0 4px 12px rgba(15,23,42,0.045);
        color: var(--text, #1e293b); content-visibility: auto; contain-intrinsic-size: 260px;
      }
      .rs-qlabel { font-size: 0.94rem; font-weight: 800; color: var(--text, #1e293b); margin-bottom: 6px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .rs-sec-pill { font-size: 0.72rem; font-weight: 800; padding: 2px 9px; border-radius: 999px; background: var(--teal-tint, rgba(13,148,136,0.12)); color: var(--teal-dark, #0f766e); }
      .rs-passage { margin: 0 0 10px; padding: 9px 11px; border-radius: 9px; background: var(--surface-soft, #f1f5f9); border: 1px dashed var(--border, #cbd5e1); font-size: 0.84rem; color: var(--muted, #475569); line-height: 1.45; }
      .rs-qtext { font-size: 1rem; font-weight: 700; color: var(--text, #1e293b); line-height: 1.55; margin-bottom: 12px; white-space: pre-wrap; }
      .rs-opt {
        padding: 11px 14px; margin: 7px 0; border-radius: 10px;
        border: 1px solid var(--border, #cbd5e1); background: var(--surface, #fafcfd); color: var(--text, #1e293b);
        font-size: 0.94rem; line-height: 1.45;
      }
      .rs-opt.is-correct { border: 2px solid #16a34a; background: rgba(22, 163, 74, 0.11); }
      .rs-opt.is-wrong { border: 2px solid #dc2626; background: rgba(220, 38, 38, 0.11); }
      .rs-score { margin-top: 12px; font-size: 0.92rem; color: var(--text, #1e293b); }
      .rs-expl {
        margin-top: 10px; padding: 12px 15px; border-radius: 10px;
        background: rgba(14, 165, 233, 0.09); border: 1px solid rgba(14, 165, 233, 0.25);
        border-left: 4px solid var(--teal, #0d9488); font-size: 0.91rem; line-height: 1.55; color: var(--text, #1e293b);
      }
      .rs-expl-title { font-weight: 800; color: var(--teal-dark, #0f766e); margin-bottom: 6px; display: block; }
      .rs-table-wrap { width: 100%; overflow-x: auto; border: 1px solid var(--border, #cbd5e1); border-radius: 12px; margin: 10px 0 12px; }
      .rs-table-wrap table { width: 100%; border-collapse: collapse; font-size: 0.86rem; min-width: 480px; }
      .rs-table-wrap th, .rs-table-wrap td { padding: 9px 12px; text-align: left; border-bottom: 1px solid var(--border, #cbd5e1); }
      .rs-table-wrap th { background: var(--surface-soft, #f1f5f9); color: var(--muted, #475569); font-size: 0.75rem; text-transform: uppercase; font-weight: 800; }
      .rs-table-wrap tr:last-child td { border-bottom: none; }
      .lwa-wm-fixed { position: fixed; inset: 0; pointer-events: none; z-index: 275; background-repeat: repeat; background-position: 0 0; will-change: transform; transform: translateZ(0); contain: strict; }
      body.dark .rs-card, body.dark .rs-qcard { background: var(--surface, #182234); border-color: var(--border, #334155); color: var(--text, #e2e8f0); }
      body.dark .rs-stat { background: var(--surface-soft, #1e293b); border-color: var(--border, #334155); }
      body.dark .rs-stat.active { border-color: var(--teal, #2dd4bf); background: var(--teal-tint, rgba(45,212,191,0.14)); }
      body.dark .rs-opt { background: var(--surface, #182234); border-color: var(--border, #334155); color: var(--text, #e2e8f0); }
      body.dark .rs-expl { background: rgba(45, 212, 191, 0.09); border-color: rgba(45, 212, 191, 0.26); border-left-color: var(--teal, #2dd4bf); color: var(--text, #e2e8f0); }
      body.dark .rs-opt.is-correct { background: rgba(34, 197, 94, 0.16); border-color: #22c55e; }
      body.dark .rs-opt.is-wrong { background: rgba(239, 68, 68, 0.16); border-color: #f87171; }
    `;
    document.head.appendChild(style);
  }

  function buildResultQuestionsHtml(rec, filterMode = "all", opts = {}) {
    const cur = filterMode || "all";
    const allQs = Array.isArray(rec?.questions) ? rec.questions : [];
    const showSecBadge = Boolean(opts.showSectionBadges);
    const numbered = allQs.map((q, origIdx) => ({ ...q, _qNum: origIdx + 1 }));
    const qs = numbered.filter((q) => (cur === "all" ? true : q.status === cur));
    if (!qs.length) {
      return `<div class="rs-card" style="text-align:center;color:var(--muted, #475569);">No questions in this filter. Click <strong>Accuracy</strong> to view all.</div>`;
    }
    return qs.map((q) => {
      const scoreHtml = q.status === "correct"
        ? `<span style="color:var(--success, #16a34a);font-weight:700;">+${q.awarded ?? 1}</span>`
        : (q.status === "wrong"
          ? `<span style="color:var(--danger, #dc2626);font-weight:700;">${Number(q.awarded ?? 0) < 0 ? q.awarded : (Number(q.awarded ?? 0) === 0 ? "0" : "-" + Math.abs(Number(q.awarded ?? 0)))}</span>`
          : `<span style="color:var(--muted, #475569);font-weight:700;">0</span>`);
      const optionsHtml = Array.isArray(q.options) && q.options.length
        ? q.options.map((opt, oi) => {
            const cls = oi === q.correctIdx ? "rs-opt is-correct" : (oi === q.selectedIdx && q.status === "wrong" ? "rs-opt is-wrong" : "rs-opt");
            return `<div class="${cls}">${esc(opt)}</div>`;
          }).join("")
        : `
          <div class="rs-opt is-correct">${esc(q.correctAnswer || "—")}</div>
          ${q.status === "wrong" && q.selected ? `<div class="rs-opt is-wrong">Your answer: ${esc(q.selected)}</div>` : ""}
        `;
      return `
        <div class="rs-qcard">
          <div class="rs-qlabel">
            <span>Q${q._qNum}:</span>
            ${showSecBadge && q.sectionName ? `<span class="rs-sec-pill">${esc(q.sectionName)}</span>` : ""}
          </div>
          ${q.passage ? `<div class="rs-passage"><em>${esc(q.passage)}</em></div>` : ""}
          <div class="rs-qtext">${esc(q.question || "")}</div>
          ${optionsHtml}
          <div class="rs-score"><strong>Score:</strong> ${scoreHtml}</div>
          ${q.explanation ? `<div class="rs-expl"><span class="rs-expl-title">Explanation:</span>${esc(q.explanation)}</div>` : ""}
        </div>`;
    }).join("");
  }

  function buildResultViewHtml(rec, opts = {}) {
    ensureResultStyles();
    const idPrefix = opts.idPrefix || "rstat-";
    const listId = opts.listId || "resultsList";
    const syncId = opts.syncId || "";
    const filterFn = opts.onFilterCall || "setResultFilter";
    const activeFilter = opts.activeFilter || "all";
    const secStats = computeSectionStats(rec);
    const catLabel = inferExamCategory(rec) === "live_mock" ? "Live Mock" : "Practice Exam";
    const studentName = opts.studentName || "Student";
    const subtitle = opts.subtitle !== undefined ? opts.subtitle : `<strong>${esc(rec?.testTitle || "Test")}</strong> • ${catLabel}`;
    const syncNote = opts.syncNote !== undefined ? opts.syncNote : `Saved to student profile attempts. • PDF download is restricted to Admin.`;
    const actionsHtml = opts.actionsHtml || "";

    return `
      <div class="rs-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <div>
            <h2 style="color:var(--teal-dark, #0f766e);font-size:1.25rem;margin:0;">Results Summary</h2>
            ${subtitle ? `<div style="font-size:0.82rem;color:var(--muted, #475569);margin-top:2px;">${subtitle}</div>` : ""}
          </div>
          ${actionsHtml ? `<div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center;">${actionsHtml}</div>` : ""}
        </div>

        <div class="rs-stats">
          <div class="rs-stat ${activeFilter === "correct" ? "active" : ""}" id="${idPrefix}correct" onclick="${filterFn}('correct')"><h4>Correct</h4><p>${rec?.correct ?? 0}</p></div>
          <div class="rs-stat ${activeFilter === "wrong" ? "active" : ""}" id="${idPrefix}wrong" onclick="${filterFn}('wrong')"><h4>Wrong</h4><p>${rec?.wrong ?? 0}</p></div>
          <div class="rs-stat ${activeFilter === "unattempted" ? "active" : ""}" id="${idPrefix}unattempted" onclick="${filterFn}('unattempted')"><h4>Unattempted</h4><p>${rec?.unattempted ?? 0}</p></div>
          <div class="rs-stat ${activeFilter === "all" ? "active" : ""}" id="${idPrefix}all" onclick="${filterFn}('all')"><h4>Accuracy</h4><p>${rec?.accuracy ?? 0}%</p></div>
          <div class="rs-stat" onclick="${filterFn}('all')"><h4>Total Marks</h4><p>${rec?.score ?? 0}</p></div>
          <div class="rs-stat" onclick="${filterFn}('all')"><h4>Time</h4><p>${fmtTime(rec?.timeTakenSeconds || 0)}</p></div>
        </div>
        <div class="rs-sync-note" ${syncId ? `id="${esc(syncId)}"` : ""}>${esc(syncNote)}</div>
      </div>

      <div id="${esc(listId)}">${buildResultQuestionsHtml(rec, activeFilter, { showSectionBadges: secStats.length > 1 })}</div>

      <div class="rs-card" style="margin-top:16px;">
        ${secStats.length > 1 ? `
          <h3 style="color:var(--teal-dark, #0f766e);font-size:0.98rem;margin:0 0 6px;">Section-wise Summary</h3>
          <div class="rs-table-wrap">
            <table>
              <thead><tr><th>Section</th><th>Qs</th><th>Correct</th><th>Wrong</th><th>Skip</th><th>Score</th><th>Accuracy</th></tr></thead>
              <tbody>${secStats.map((s) => `<tr><td><strong>${esc(s.name)}</strong></td><td>${s.total}</td><td style="color:var(--success, #16a34a);font-weight:700;">${s.correct}</td><td style="color:var(--danger, #dc2626);font-weight:700;">${s.wrong}</td><td>${s.unattempted}</td><td><strong>${s.score} / ${s.maxMarks}</strong></td><td>${s.accuracy}%</td></tr>`).join("")}</tbody>
            </table>
          </div>
        ` : ""}
        ${renderAiFeedbackHtml(rec, studentName)}
      </div>
    `;
  }

  function openAdminPdfReport(student, rec) {
    const letters = ["A", "B", "C", "D", "E", "F"];
    const name = student?.name || "Student";
    const email = student?.email || "";
    const enroll = student?.enrollmentNo || "—";
    const batches = normalizeBatches(student?.batches, student?.batch).join(", ") || "—";
    const cat = inferExamCategory(rec) === "live_mock" ? "Live Mock" : "Practice Exam";
    const secStats = computeSectionStats(rec);
    const qs = Array.isArray(rec?.questions) ? rec.questions : [];
    const maxMarks = rec?.maxMarks ?? "—";
    const aiHtml = renderAiFeedbackHtml(rec, name, { forPrint: true });
    // Build a light-mode, standards-compliant SVG watermark strictly for print background (no fixed z-index overlay!)
    const wmSub = String(`${name} • ${enroll}`).slice(0, 64);
    const wmSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="190"><text x="140" y="92" fill="#0f766e" fill-opacity="0.11" font-family="Arial,sans-serif" font-size="24" font-weight="900" letter-spacing="1.5" text-anchor="middle" transform="rotate(-24 140 92)">@m!T</text><text x="140" y="114" fill="#0f172a" fill-opacity="0.075" font-family="Arial,sans-serif" font-size="10.5" font-weight="600" text-anchor="middle" transform="rotate(-24 140 114)">${esc(wmSub)}</text></svg>`;
    const pdfWmBg = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(wmSvg)}")`;

    const html = `<!doctype html>
<html lang="hi">
<head>
  <meta charset="utf-8" />
  <meta name="color-scheme" content="light only" />
  <title>${esc(rec?.testTitle || "Test Report")} — ${esc(name)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    :root, html, body {
      color-scheme: light only !important;
      background-color: #ffffff !important;
      color: #1e293b !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0; padding: 20px 24px;
      font-family: 'Segoe UI', system-ui, Arial, sans-serif;
      background-color: #ffffff !important;
      background-image: ${pdfWmBg};
      background-repeat: repeat;
      background-position: 0 0;
      color: #1e293b !important;
    }
    .report-sheet { max-width: 820px; margin: 0 auto; position: relative; }
    .top { border-bottom: 3px solid #0d9488; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .brand { font-size: 20px; font-weight: 900; color: #0f766e; }
    .meta { font-size: 12px; color: #475569; line-height: 1.6; }
    .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 12px 0 16px; break-inside: avoid; page-break-inside: avoid; }
    .kpi { background: rgba(255,255,255,0.9); border: 1px solid #cbd5e1; border-left: 4px solid #0d9488; border-radius: 8px; padding: 8px 10px; text-align: center; }
    .kpi strong { display: block; font-size: 17px; color: #0f766e; }
    .kpi span { font-size: 11px; color: #64748b; font-weight: 700; }
    h3 { page-break-after: avoid; break-after: avoid; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 12px; background: rgba(255,255,255,0.92); break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; color: #1e293b; }
    th { background: #f1f5f9 !important; font-weight: 800; color: #334155; }
    .lwa-ai-card { break-inside: avoid; page-break-inside: avoid; }
    .q-item { background: rgba(255,255,255,0.92); border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; break-inside: avoid; page-break-inside: avoid; }
    .q-item.correct { border-left: 4px solid #16a34a; }
    .q-item.wrong { border-left: 4px solid #dc2626; }
    .q-item.unattempted { border-left: 4px solid #d97706; }
    .opt { padding: 5px 8px; border-radius: 6px; margin: 4px 0; font-size: 12px; border: 1px solid #e2e8f0; background: #ffffff; color: #1e293b; }
    .opt.ok { background: #dcfce7 !important; border-color: #16a34a; font-weight: 700; }
    .opt.bad { background: #fef2f2 !important; border-color: #dc2626; }
    .expl { margin-top: 6px; font-size: 11.5px; color: #334155; background: #f0f9ff !important; border: 1px solid #bae6fd; border-left: 3px solid #0d9488; padding: 6px 8px; border-radius: 6px; }
    .noprint { margin: 0 auto 14px; max-width: 820px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; }
    .pbtn { background: #0d9488; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-weight: 700; cursor: pointer; font-size: 13px; }
    .cbtn { background: #ffffff; color: #334155; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 14px; font-weight: 700; cursor: pointer; font-size: 13px; }
    @media print {
      .noprint { display: none !important; }
      html, body { padding: 0 !important; margin: 0 !important; background-color: #ffffff !important; }
      .report-sheet { max-width: none !important; }
    }
  </style>
</head>
<body>
  <div class="noprint">
    <span style="font-size:12.5px;color:#475569;font-weight:600;">Choose <strong>Save as PDF</strong> in your print dialog destination.</span>
    <div style="display:flex;gap:8px;">
      <button class="pbtn" onclick="window.print()">Print / Save as PDF</button>
      <button class="cbtn" onclick="window.close()">Close</button>
    </div>
  </div>
  <div class="report-sheet">
    <div class="top">
      <div>
        <div class="brand">Learn With am!T — Official Test Report</div>
        <div style="font-size:15px;font-weight:800;margin-top:4px;color:#1e293b;">${esc(rec?.testTitle || "Test")} (${esc(cat)})</div>
        <div class="meta">Submitted: ${esc(rec?.dateTimeText || "—")} • Time Taken: ${esc(fmtTime(rec?.timeTakenSeconds || 0))}</div>
      </div>
      <div class="meta" style="text-align:right;">
        <strong style="color:#1e293b;">${esc(name)}</strong><br/>
        ${esc(email)}<br/>
        Enroll: <strong style="color:#1e293b;">${esc(enroll)}</strong><br/>
        Batch(es): <strong style="color:#1e293b;">${esc(batches)}</strong>
      </div>
    </div>

    <div class="kpis">
      <div class="kpi"><strong>${esc(rec?.score ?? 0)} / ${esc(maxMarks)}</strong><span>Score</span></div>
      <div class="kpi"><strong>${esc(rec?.accuracy ?? 0)}%</strong><span>Accuracy</span></div>
      <div class="kpi"><strong style="color:#16a34a;">${esc(rec?.correct ?? 0)}</strong><span>Correct</span></div>
      <div class="kpi"><strong style="color:#dc2626;">${esc(rec?.wrong ?? 0)}</strong><span>Wrong</span></div>
      <div class="kpi"><strong style="color:#d97706;">${esc(rec?.unattempted ?? 0)}</strong><span>Unattempted</span></div>
    </div>

    <h3 style="font-size:14px;color:#0f766e;margin:10px 0 4px;">Section-wise Summary</h3>
    <table>
      <thead><tr><th>Section</th><th>Questions</th><th>Correct</th><th>Wrong</th><th>Skip</th><th>Score</th><th>Accuracy</th></tr></thead>
      <tbody>
        ${secStats.map((s) => `
          <tr>
            <td><strong>${esc(s.name)}</strong></td>
            <td>${s.total}</td>
            <td>${s.correct}</td>
            <td>${s.wrong}</td>
            <td>${s.unattempted}</td>
            <td>${s.score} / ${s.maxMarks}</td>
            <td>${s.accuracy}%</td>
          </tr>
        `).join("")}
      </tbody>
    </table>

    ${aiHtml}

    ${qs.length ? `<h3 style="font-size:14px;color:#0f766e;margin:14px 0 8px;">Question-wise Answer Sheet (${qs.length})</h3>` : ""}
    ${qs.map((q, i) => `
      <div class="q-item ${esc(q.status || "unattempted")}">
        <div style="font-size:11px;font-weight:800;color:#0f766e;margin-bottom:3px;">
          Q${i + 1} ${q.sectionName ? `• ${esc(q.sectionName)}` : ""} • ${q.status === "correct" ? `Correct (+${q.awarded ?? 0})` : q.status === "wrong" ? `Wrong (${q.awarded ?? 0})` : "Unattempted (0)"}
        </div>
        <div style="font-weight:700;font-size:13px;margin-bottom:6px;white-space:pre-wrap;color:#1e293b;">${esc(q.question || "")}</div>
        ${Array.isArray(q.options) && q.options.length
          ? q.options.map((opt, oi) => `<div class="opt ${oi === q.correctIdx ? "ok" : (oi === q.selectedIdx && q.status === "wrong" ? "bad" : "")}">${letters[oi] || oi + 1}. ${esc(opt)}</div>`).join("")
          : `<div style="font-size:12px;">Selected: <strong>${esc(q.selected || "Unattempted")}</strong> | Correct: <strong>${esc(q.correctAnswer || "")}</strong></div>`}
        ${q.explanation ? `<div class="expl"><strong>Explanation:</strong> ${esc(q.explanation)}</div>` : ""}
      </div>
    `).join("")}
  </div>
  <script>
    (function () {
      var printed = false;
      function doPrint() {
        if (printed) return;
        printed = true;
        try { window.focus(); } catch (e) {}
        try { window.print(); } catch (e) {}
      }
      if (document.readyState === "complete") {
        requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(doPrint, 350); }); });
      } else {
        window.addEventListener("load", function () {
          requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(doPrint, 350); }); });
        });
      }
    })();
  <\/script>
</body>
</html>`;

    try {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const blobUrl = URL.createObjectURL(blob);
      const w = window.open(blobUrl, "_blank", "width=960,height=780");
      if (w) {
        setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch {} }, 60000);
        return;
      }
      try { URL.revokeObjectURL(blobUrl); } catch {}
    } catch {}

    const w2 = window.open("", "_blank", "width=960,height=780");
    if (!w2) {
      alert("Pop-up blocked! Please allow pop-ups for this site to generate the PDF report.");
      return;
    }
    w2.document.open();
    w2.document.write(html);
    w2.document.close();
  }

  global.LWA = {
    esc,
    fmtTime,
    applyStoredTheme,
    toggleTheme,
    initProtection,
    normalizeBatches,
    testVisibleToBatches,
    inferExamCategory,
    getTestPlacements,
    computeSectionStats,
    buildAiFeedback,
    renderBarChartSvg,
    renderPieChartSvg,
    renderAiFeedbackHtml,
    buildWatermarkSvgDataUrl,
    renderWatermarkStyle,
    applyWatermark,
    refreshWatermarks,
    ensureResultStyles,
    buildResultQuestionsHtml,
    buildResultViewHtml,
    openAdminPdfReport
  };
})(window);
