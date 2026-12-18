/* ===================================================================
   CPNS_TRAINER.JS — Studio Tryout CAT SKD CPNS 2026/2027 Adaptif Realtime
   Fitur:
   1. 4 Paket Tryout (Bab 28, Bab 29, Bab 30 = 330 Soal + JadiASN 25 Soal)
      dengan mode Full CAT 110 Soal, Mini Tryout 30 Soal, & Per-Subtes
   2. Mode Ujian CAT BKN Ketat TANPA Kunci Jawaban selama mengerjakan
   3. Penilaian Resmi Passing Grade KemenPAN-RB (TWK 65, TIU 80, TKP 166)
   4. Analisis Diagnostik Kelemahan Per Sub-Materi (Zona Merah/Kuning/Hijau)
   5. Arahan Belajar Personal + Ringkasan Materi & Poin Hafalan Warna-Warni Realtime
   6. Mesin Tryout Adaptif Realtime: Membuat Tryout Baru dengan Soal Berbeda
      yang Menargetkan Langsung Topik Lemah User (+ Generator Soal Parametrik!)
   7. Font Unik Ceria: Lucida Calligraphy & Comic (bisa diganti live!)
   =================================================================== */

(function() {
  'use strict';

  const LETTERS = ["A", "B", "C", "D", "E"];
  const STORAGE_HISTORY_KEY = "kodi_cpns_history_v1";
  const STORAGE_SEEN_KEY = "kodi_cpns_seen_ids_v1";
  const STORAGE_FONT_KEY = "kodi_cpns_font_style_v1";
  const STORAGE_FORMASI_KEY = "kodi_cpns_formasi_v1";
  const STORAGE_MASTERY_KEY = "kodi_cpns_mastery_v2";

  // Ketentuan Resmi KEPMENPAN-RB NOMOR 674 TAHUN 2026 (Ditetapkan 20 November 2026)
  // Lampiran I (Durasi SKD 100 menit umum / 130 menit disabilitas sensorik netra)
  // Lampiran II (Nilai Ambang Batas SKD Kebutuhan Umum & Kebutuhan Khusus)
  const CPNS_FORMASI_RULES = window.CPNS_FORMASI_RULES = {
    umum: {
      key: "umum",
      label: "Kebutuhan Umum",
      shortLabel: "Umum (100 Mnt)",
      icon: "🏛️",
      durationFullMin: 100,
      scaleFactor: 1.0,
      ruleType: "per-subtest",
      pgTWK: 65,
      pgTIU: 80,
      pgTKP: 166,
      pgTotal: null,
      summary: "TWK ≥ 65 • TIU ≥ 80 • TKP ≥ 166 | Durasi 100 Menit (Lampiran II Huruf B)"
    },
    cumlaude: {
      key: "cumlaude",
      label: "Cum Laude / Diaspora",
      shortLabel: "Cum Laude / Diaspora (100 Mnt)",
      icon: "🎓",
      durationFullMin: 100,
      scaleFactor: 1.0,
      ruleType: "cumulative-tiu",
      pgTWK: 0,
      pgTIU: 85,
      pgTKP: 0,
      pgTotal: 311,
      summary: "Kumulatif SKD ≥ 311 & TIU ≥ 85 | Durasi 100 Menit (Lampiran II Huruf C.1)"
    },
    disabilitas: {
      key: "disabilitas",
      label: "Disabilitas (Non-Netra) / Putra-Putri Papua",
      shortLabel: "Disabilitas / Papua (100 Mnt)",
      icon: "🤝",
      durationFullMin: 100,
      scaleFactor: 1.0,
      ruleType: "cumulative-tiu",
      pgTWK: 0,
      pgTIU: 60,
      pgTKP: 0,
      pgTotal: 286,
      summary: "Kumulatif SKD ≥ 286 & TIU ≥ 60 | Durasi 100 Menit (Lampiran II Huruf C.2)"
    },
    netra: {
      key: "netra",
      label: "Disabilitas Sensorik Netra",
      shortLabel: "Disabilitas Netra (130 Mnt)",
      icon: "♿",
      durationFullMin: 130,
      scaleFactor: 1.3,
      ruleType: "cumulative-tiu",
      pgTWK: 0,
      pgTIU: 60,
      pgTKP: 0,
      pgTotal: 286,
      summary: "Kumulatif SKD ≥ 286 & TIU ≥ 60 | Durasi Khusus 130 Menit (Lampiran I F.2b & II C.2)"
    },
    olahragawan: {
      key: "olahragawan",
      label: "Olahragawan Berprestasi",
      shortLabel: "Olahragawan (100 Mnt)",
      icon: "🏅",
      durationFullMin: 100,
      scaleFactor: 1.0,
      ruleType: "competitive",
      pgTWK: 0,
      pgTIU: 0,
      pgTKP: 0,
      pgTotal: null,
      summary: "Ambang Batas Kompetitif Pelamar Olahragawan | Durasi 100 Menit (Lampiran II C.3)"
    }
  };

  function getActiveFormasi() {
    return CPNS_FORMASI_RULES[cpnsState.formasiKey] || CPNS_FORMASI_RULES.umum;
  }

  const cpnsState = window.cpnsState = {
    view: "hub", // 'hub' | 'exam' | 'result' | 'materials'
    hubTab: "tryout", // 'tryout' | 'stats' | 'formasi' | 'history'
    resultTab: "summary", // 'summary' | 'notes' | 'adaptive' | 'review'
    navDrawerOpen: false,
    materialPageIdx: 0,
    resultNoteIdx: 0,
    reviewPage: 1,
    fontStyle: localStorage.getItem(STORAGE_FONT_KEY) || "combo", // 'combo' | 'comic' | 'calligraphy' | 'modern'
    formasiKey: localStorage.getItem(STORAGE_FORMASI_KEY) || "umum",
    showRegInfo: true,
    history: [],
    seenIds: [],
    mastery: {}, // { [topic]: { topic, subtest, attempts, confidentRight, luckyRight, wrong, score, maxScore, truePts, lastUpdated } }

    // Active exam session
    activeExam: null,

    // Last graded result
    lastResult: null,
    reviewFilter: "wrong", // 'all' | 'wrong' | 'lucky' | 'correct' | 'TWK' | 'TIU' | 'TKP'
    showAllMaterialsInResult: false,
    materialSubtestFilter: "all",
    materialSearch: "",
    adaptiveSize: 15
  };

  function getScopedStorageKey(baseKey) {
    const pref = (typeof window.kodiGetUserStoragePrefix === "function") ? window.kodiGetUserStoragePrefix() : "";
    return pref ? `${pref}${baseKey}` : baseKey;
  }

  function loadScopedCpnsData(cloudData) {
    try {
      if (cloudData && typeof cloudData === "object") {
        const hasCloudHist = Array.isArray(cloudData.history) && cloudData.history.length > 0;
        const hasCloudMastery = cloudData.mastery && typeof cloudData.mastery === "object" && Object.keys(cloudData.mastery).length > 0;
        const hasCloudSeen = Array.isArray(cloudData.seenIds) && cloudData.seenIds.length > 0;

        const localHist = JSON.parse(localStorage.getItem(getScopedStorageKey(STORAGE_HISTORY_KEY)) || "[]");
        const localSeen = JSON.parse(localStorage.getItem(getScopedStorageKey(STORAGE_SEEN_KEY)) || "[]");
        const localMastery = JSON.parse(localStorage.getItem(getScopedStorageKey(STORAGE_MASTERY_KEY)) || "{}");

        cpnsState.history = hasCloudHist ? cloudData.history : (Array.isArray(localHist) ? localHist : []);
        cpnsState.seenIds = hasCloudSeen ? cloudData.seenIds : (Array.isArray(localSeen) ? localSeen : []);
        cpnsState.mastery = hasCloudMastery ? cloudData.mastery : ((localMastery && typeof localMastery === "object" && !Array.isArray(localMastery)) ? localMastery : {});
      } else {
        const savedHist = JSON.parse(localStorage.getItem(getScopedStorageKey(STORAGE_HISTORY_KEY)) || "[]");
        cpnsState.history = Array.isArray(savedHist) ? savedHist : [];
        const savedSeen = JSON.parse(localStorage.getItem(getScopedStorageKey(STORAGE_SEEN_KEY)) || "[]");
        cpnsState.seenIds = Array.isArray(savedSeen) ? savedSeen : [];
        const savedMastery = JSON.parse(localStorage.getItem(getScopedStorageKey(STORAGE_MASTERY_KEY)) || "{}");
        cpnsState.mastery = (savedMastery && typeof savedMastery === "object" && !Array.isArray(savedMastery)) ? savedMastery : {};
      }
      if (!CPNS_FORMASI_RULES[cpnsState.formasiKey]) cpnsState.formasiKey = "umum";
    } catch (e) {
      console.warn("CPNS storage load warning:", e);
    }
  }

  // Load initial saved history, seen question IDs, & cumulative mastery
  loadScopedCpnsData(null);

  // Called by firebase_auth_vip.js whenever user logs in, switches account, or logs out!
  window.cpnsReloadUserScope = function(cloudData) {
    cpnsState.lastResult = null;
    if (cpnsState.view === "result") cpnsState.view = "hub";
    loadScopedCpnsData(cloudData || null);
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
  };

  function saveCpnsStorage() {
    try {
      const histSlice = cpnsState.history.slice(-25);
      const seenSlice = cpnsState.seenIds.slice(-700);
      const masteryObj = cpnsState.mastery || {};
      localStorage.setItem(getScopedStorageKey(STORAGE_HISTORY_KEY), JSON.stringify(histSlice));
      localStorage.setItem(getScopedStorageKey(STORAGE_SEEN_KEY), JSON.stringify(seenSlice));
      localStorage.setItem(getScopedStorageKey(STORAGE_MASTERY_KEY), JSON.stringify(masteryObj));
      localStorage.setItem(STORAGE_FONT_KEY, cpnsState.fontStyle);
      localStorage.setItem(STORAGE_FORMASI_KEY, cpnsState.formasiKey);
      if (typeof window.kodiSyncCpnsProgress === "function") {
        window.kodiSyncCpnsProgress({
          history: histSlice,
          mastery: masteryObj,
          seenIds: seenSlice
        });
      }
    } catch (e) {
      console.warn("CPNS storage save warning:", e);
    }
  }

  // Hitung poin penguasaan sejati per soal (Anti-Nebak / Anti-Lucky-Guess)
  // Benar + Paham = 5.0 | Benar tapi Nebak/Ragu = 1.75 (35%) | Salah/Parsial TKP
  function computeTruePoints(subtest, earned, isPerfect, isLuckyGuess) {
    if (isPerfect) {
      return isLuckyGuess ? 1.75 : 5.0;
    }
    if (subtest === "TKP") {
      return isLuckyGuess ? Math.min(earned * 0.5, 1.5) : earned * 0.75;
    }
    return 0;
  }

  function classifyTopicZone(rawPct, truePct, luckyCount) {
    if (luckyCount > 0 && rawPct >= 65 && truePct < 80) {
      return "lucky"; // Waspada: skor mentah terlihat oke tapi banyak nebak/ragu!
    }
    if (truePct < 65) return "weak"; // Wajib pelajari lagi
    if (truePct < 80 || luckyCount > 0) return "medium"; // Perlu diasah
    return "strong"; // Sudah kuat & paham!
  }

  function recordCurrentDwell(ex) {
    if (!ex || !ex.questions || !ex.questions.length) return;
    const q = ex.questions[ex.currentIndex];
    if (!q) return;
    if (!ex.timeSpentMs) ex.timeSpentMs = {};
    if (ex.enteredAt && !ex.isPaused) {
      const delta = Math.max(0, Math.min(600000, Date.now() - ex.enteredAt));
      ex.timeSpentMs[q.id] = (ex.timeSpentMs[q.id] || 0) + delta;
    }
    ex.enteredAt = Date.now();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatInlineRich(escaped) {
    const rich = escaped
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code class="exp-math-chip">$1</code>');
    return typeof window.formatMathHtml === 'function' ? window.formatMathHtml(rich) : rich;
  }

  function formatExplanationHtml(raw) {
    const txt = String(raw || "").trim();
    if (!txt) return "";
    const lines = txt.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const hasStructured = lines.length > 1 || /^(🎯|⚡|✅|📌|🏆)/.test(lines[0] || "");
    if (!hasStructured) {
      return `<div class="exp-plain">${formatInlineRich(escapeHtml(txt))}</div>`;
    }
    return `<div class="exp-structured">${lines.map(line => {
      let cls = "exp-block-info";
      if (line.startsWith("🎯")) cls = "exp-block-concept";
      else if (line.startsWith("⚡")) cls = "exp-block-formula";
      else if (line.startsWith("✅") || line.startsWith("🏆")) cls = "exp-block-apply";
      else if (line.startsWith("📌")) cls = "exp-block-note";
      const colonIdx = line.indexOf(":");
      if (colonIdx > 0 && colonIdx < 54) {
        const head = line.slice(0, colonIdx);
        const body = line.slice(colonIdx + 1).trim();
        return `<div class="exp-block ${cls}"><div class="exp-block-head">${escapeHtml(head)}</div><div class="exp-block-body">${formatInlineRich(escapeHtml(body))}</div></div>`;
      }
      return `<div class="exp-block ${cls}"><div class="exp-block-body">${formatInlineRich(escapeHtml(line))}</div></div>`;
    }).join("")}</div>`;
  }

  // Always HH:MM:SS for official CAT BKN realtime display
  function formatTimeHMS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = n => String(n).padStart(2, "0");
    return `${pad(h)}:${pad(m)}:${pad(r)}`;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = n => String(n).padStart(2, "0");
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
  }

  function formatLocalClock() {
    const d = new Date();
    const pad = n => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function stopExamTimer() {
    if (cpnsState.activeExam && cpnsState.activeExam.timerHandle) {
      clearInterval(cpnsState.activeExam.timerHandle);
      cpnsState.activeExam.timerHandle = null;
    }
  }

  function updateRealtimeTimerDOM() {
    const ex = cpnsState.activeExam;
    if (!ex) return;

    if (!ex.isPaused && ex.endTimestamp) {
      const diffMs = ex.endTimestamp - Date.now();
      ex.remainingSec = Math.max(0, Math.ceil(diffMs / 1000));
    }

    const elapsedSec = Math.max(0, ex.durationSec - ex.remainingSec);
    const pctLeft = ex.durationSec > 0 ? Math.max(0, Math.min(100, (ex.remainingSec / ex.durationSec) * 100)) : 0;
    const answeredCount = Object.keys(ex.answers || {}).length;
    const paceSec = answeredCount > 0 ? Math.round(elapsedSec / answeredCount) : 0;

    const timerEl = document.getElementById("cpns-timer-clock");
    if (timerEl) {
      timerEl.textContent = formatTimeHMS(ex.remainingSec);
      timerEl.classList.toggle("cpns-timer-warn", ex.remainingSec <= 900 && ex.remainingSec > 300);
      timerEl.classList.toggle("cpns-timer-urgent", ex.remainingSec <= 300);
    }

    const barEl = document.getElementById("cpns-timer-bar-fill");
    if (barEl) {
      barEl.style.width = `${pctLeft.toFixed(2)}%`;
      barEl.classList.toggle("warn", ex.remainingSec <= 900 && ex.remainingSec > 300);
      barEl.classList.toggle("urgent", ex.remainingSec <= 300);
    }

    const wibEl = document.getElementById("cpns-timer-wib");
    if (wibEl) wibEl.textContent = formatLocalClock();

    const elapsedEl = document.getElementById("cpns-timer-elapsed");
    if (elapsedEl) elapsedEl.textContent = formatTime(elapsedSec);

    const paceEl = document.getElementById("cpns-timer-pace");
    if (paceEl) paceEl.textContent = answeredCount > 0 ? `${paceSec} dtk/soal` : "Belum dijawab";

    const badgeEl = document.getElementById("cpns-timer-status-badge");
    if (badgeEl) {
      if (ex.isPaused) {
        badgeEl.textContent = "⏸️ DIJEDA";
        badgeEl.className = "cpns-rt-badge paused";
      } else if (ex.remainingSec <= 300) {
        badgeEl.textContent = "🚨 SISA < 5 MENIT!";
        badgeEl.className = "cpns-rt-badge urgent";
      } else if (ex.remainingSec <= 900) {
        badgeEl.textContent = "⚠️ SISA < 15 MENIT";
        badgeEl.className = "cpns-rt-badge warn";
      } else {
        badgeEl.textContent = "● LIVE REALTIME";
        badgeEl.className = "cpns-rt-badge live";
      }
    }
  }

  function startExamTimer() {
    stopExamTimer();
    const ex = cpnsState.activeExam;
    if (!ex) return;
    if (!ex.isPaused) {
      ex.endTimestamp = Date.now() + ex.remainingSec * 1000;
    }
    updateRealtimeTimerDOM();
    ex.timerHandle = setInterval(() => {
      if (!cpnsState.activeExam || cpnsState.view !== "exam") {
        stopExamTimer();
        return;
      }
      updateRealtimeTimerDOM();
      if (!cpnsState.activeExam.isPaused && cpnsState.activeExam.remainingSec <= 0) {
        stopExamTimer();
        window.cpnsFinishAndGrade(true);
      }
    }, 250);
  }

  window.cpnsTogglePause = function() {
    const ex = cpnsState.activeExam;
    if (!ex) return;
    if (window.sfx) sfx.playClick();
    if (!ex.isPaused) {
      updateRealtimeTimerDOM();
      ex.isPaused = true;
      ex.endTimestamp = null;
    } else {
      ex.isPaused = false;
      ex.endTimestamp = Date.now() + ex.remainingSec * 1000;
    }
    renderCpnsStudio();
    updateRealtimeTimerDOM();
  };

  window.cpnsSetFormasi = function(formasiKey) {
    if (!CPNS_FORMASI_RULES[formasiKey]) return;
    if (window.sfx) sfx.playClick();
    cpnsState.formasiKey = formasiKey;
    saveCpnsStorage();
    renderCpnsStudio();
  };

  window.cpnsToggleRegInfo = function() {
    if (window.sfx) sfx.playClick();
    cpnsState.showRegInfo = !cpnsState.showRegInfo;
    renderCpnsStudio();
  };

  // ===================================================================
  // SVG FIGURAL DIAGRAMS (6 Diagram Resmi PDF + Dynamic Adaptive Rotations)
  // ===================================================================
  function renderTriangleBox(deg, dotCount, label) {
    return `
      <svg viewBox="0 0 90 96" class="cpns-fig-box">
        <rect x="4" y="4" width="82" height="88" rx="8" fill="#ffffff" stroke="#334155" stroke-width="2"/>
        <g transform="translate(45,42) rotate(${deg})">
          <polygon points="0,-24 20,16 -20,16" fill="none" stroke="#0f172a" stroke-width="2.4"/>
          <circle cx="0" cy="-24" r="4" fill="#ef4444"/>
        </g>
        <text x="45" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#1e293b">Titik: ${dotCount}</text>
      </svg>
    `;
  }

  function renderQuestionBox() {
    return `
      <svg viewBox="0 0 90 96" class="cpns-fig-box">
        <rect x="4" y="4" width="82" height="88" rx="8" fill="#fef9c3" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="6,4"/>
        <text x="45" y="56" text-anchor="middle" font-size="30" font-weight="900" fill="#d97706">?</text>
      </svg>
    `;
  }

  function renderCpnsDiagram(diagramId, dynamicSpec) {
    if (!diagramId && !dynamicSpec) return "";

    if (dynamicSpec && dynamicSpec.kind === "tri-series") {
      const boxes = dynamicSpec.steps.map(s => renderTriangleBox(s.deg, s.dots)).join("");
      return `<div class="cpns-diagram-stage"><div class="cpns-fig-row">${boxes}${renderQuestionBox()}</div></div>`;
    }

    if (diagramId === "b28-q61") {
      return `
        <div class="cpns-diagram-stage">
          <div class="cpns-fig-row">
            ${renderTriangleBox(0, 1)}
            ${renderTriangleBox(45, 2)}
            ${renderTriangleBox(90, 3)}
            ${renderTriangleBox(135, 4)}
            ${renderQuestionBox()}
          </div>
        </div>
      `;
    }

    if (diagramId === "b29-q61") {
      return `
        <div class="cpns-diagram-stage">
          <div class="cpns-fig-row">
            ${renderTriangleBox(0, 2)}
            ${renderTriangleBox(90, 3)}
            ${renderTriangleBox(180, 5)}
            ${renderTriangleBox(270, 8)}
            ${renderQuestionBox()}
          </div>
        </div>
      `;
    }

    if (diagramId === "b30-q61") {
      return `
        <div class="cpns-diagram-stage">
          <div class="cpns-fig-row">
            ${renderTriangleBox(30, 1)}
            ${renderTriangleBox(60, 3)}
            ${renderTriangleBox(90, 6)}
            ${renderTriangleBox(120, 10)}
            ${renderQuestionBox()}
          </div>
        </div>
      `;
    }

    if (diagramId === "b28-q62") {
      const cell = (shape, fill) => {
        const color = fill === "white" ? "#ffffff" : (fill === "gray" ? "#94a3b8" : "#0f172a");
        let svgShape = "";
        if (shape === "circle") svgShape = `<circle cx="32" cy="32" r="18" fill="${color}" stroke="#0f172a" stroke-width="2.2"/>`;
        if (shape === "square") svgShape = `<rect x="14" y="14" width="36" height="36" fill="${color}" stroke="#0f172a" stroke-width="2.2"/>`;
        if (shape === "triangle") svgShape = `<polygon points="32,12 52,48 12,48" fill="${color}" stroke="#0f172a" stroke-width="2.2"/>`;
        if (shape === "q") svgShape = `<text x="32" y="42" text-anchor="middle" font-size="26" font-weight="900" fill="#dc2626">?</text>`;
        return `<svg viewBox="0 0 64 64" class="cpns-matrix-cell"><rect x="2" y="2" width="60" height="60" rx="6" fill="#fff" stroke="#334155" stroke-width="2"/>${svgShape}</svg>`;
      };
      return `
        <div class="cpns-diagram-stage">
          <div class="cpns-matrix-grid">
            ${cell("circle", "white")}${cell("square", "gray")}${cell("triangle", "black")}
            ${cell("square", "black")}${cell("triangle", "white")}${cell("circle", "gray")}
            ${cell("triangle", "gray")}${cell("circle", "black")}${cell("q", "white")}
          </div>
        </div>
      `;
    }

    if (diagramId === "b28-q64") {
      const lineCell = (count, marker) => {
        let linesSvg = "";
        for (let i = 0; i < count; i++) {
          const x = 14 + i * 9;
          linesSvg += `<line x1="${x}" y1="18" x2="${x}" y2="50" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round"/>`;
        }
        let markSvg = "";
        if (marker === "red-dot") markSvg = `<circle cx="52" cy="13" r="4.5" fill="#ef4444"/>`;
        if (marker === "blue-sq") markSvg = `<rect x="47" y="9" width="9" height="9" fill="#2563eb"/>`;
        const content = count === 0
          ? `<text x="32" y="42" text-anchor="middle" font-size="26" font-weight="900" fill="#dc2626">?</text>`
          : linesSvg + markSvg;
        return `<svg viewBox="0 0 64 64" class="cpns-matrix-cell"><rect x="2" y="2" width="60" height="60" rx="6" fill="#fff" stroke="#334155" stroke-width="2"/>${content}</svg>`;
      };
      return `
        <div class="cpns-diagram-stage">
          <div class="cpns-matrix-grid">
            ${lineCell(1, "")}${lineCell(2, "")}${lineCell(3, "")}
            ${lineCell(2, "red-dot")}${lineCell(3, "red-dot")}${lineCell(4, "red-dot")}
            ${lineCell(3, "blue-sq")}${lineCell(4, "blue-sq")}${lineCell(0, "")}
          </div>
        </div>
      `;
    }

    if (diagramId === "b28-q65") {
      const quadCell = (activeQuads) => {
        if (activeQuads === "q") {
          return `<svg viewBox="0 0 64 64" class="cpns-matrix-cell"><rect x="2" y="2" width="60" height="60" rx="6" fill="#fff" stroke="#334155" stroke-width="2"/><text x="32" y="42" text-anchor="middle" font-size="26" font-weight="900" fill="#dc2626">?</text></svg>`;
        }
        const qRect = (key, x, y) => `<rect x="${x}" y="${y}" width="18" height="18" fill="${activeQuads.includes(key) ? '#1d4ed8' : '#ffffff'}" stroke="#0f172a" stroke-width="1.8"/>`;
        return `
          <svg viewBox="0 0 64 64" class="cpns-matrix-cell">
            <rect x="2" y="2" width="60" height="60" rx="6" fill="#fff" stroke="#334155" stroke-width="2"/>
            ${qRect("TL", 14, 14)}${qRect("TR", 32, 14)}
            ${qRect("BL", 14, 32)}${qRect("BR", 32, 32)}
          </svg>
        `;
      };
      return `
        <div class="cpns-diagram-stage">
          <div class="cpns-matrix-grid">
            ${quadCell(["TL"])}${quadCell(["TR"])}${quadCell(["TL", "TR"])}
            ${quadCell(["BL"])}${quadCell(["BR"])}${quadCell(["BL", "BR"])}
            ${quadCell(["TL"])}${quadCell(["BL"])}${quadCell("q")}
          </div>
        </div>
      `;
    }

    return "";
  }

  // ===================================================================
  // MESIN GENERATOR SOAL PARAMETRIK REALTIME (UNTUK TRYOUT ADAPTIF!)
  // ===================================================================
  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildShuffledQuestion(base) {
    const pairs = base.options.map((txt, idx) => ({
      txt,
      isCorrect: LETTERS[idx] === base.answer,
      score: base.scores ? base.scores[LETTERS[idx]] : null
    }));
    const shuffled = base.keepOrder ? pairs : shuffleArray(pairs);
    const newOptions = shuffled.map(p => p.txt);
    const newAnswer = LETTERS[shuffled.findIndex(p => p.isCorrect)];
    const out = Object.assign({}, base, { options: newOptions, answer: newAnswer });
    if (base.scores) {
      const newScores = {};
      shuffled.forEach((p, idx) => { newScores[LETTERS[idx]] = p.score; });
      out.scores = newScores;
    }
    return out;
  }

  function generateDynamicQuestionForTopic(topic, seqId) {
    const uid = `cpns-dyn-${Date.now()}-${seqId}-${randInt(100, 999)}`;

    // 1. Numerik - Deret Angka
    if (topic === "Numerik - Deret Angka") {
      const variant = randInt(1, 3);
      if (variant === 1) {
        // Pola x2 + c atau x2 - c
        const start = randInt(2, 6);
        const delta = randInt(1, 3) * (Math.random() < 0.5 ? 1 : -1);
        const seq = [start];
        for (let i = 0; i < 5; i++) seq.push(seq[seq.length - 1] * 2 + delta);
        const ans = seq[seq.length - 1] * 2 + delta;
        const distractors = [ans - 2, ans + 2, ans - 4, ans + 4];
        return buildShuffledQuestion({
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Tentukan bilangan selanjutnya dari pola deret berikut: ${seq.join(", ")}, ...`,
          options: [String(ans), ...distractors.map(String)],
          answer: "A",
          explanation: `Pola deret ini adalah dikali 2 lalu ${delta > 0 ? "ditambah " + delta : "dikurangi " + Math.abs(delta)} di setiap suku. Suku terakhir ${seq[seq.length - 1]} × 2 ${delta > 0 ? "+ " + delta : "- " + Math.abs(delta)} = ${ans}.`
        });
      } else if (variant === 2) {
        // Pola selisih bertingkat +k, +2k, +3k...
        const start = randInt(5, 18);
        const step = randInt(3, 6);
        const seq = [start];
        for (let i = 1; i <= 5; i++) seq.push(seq[seq.length - 1] + step * i);
        const ans = seq[seq.length - 1] + step * 6;
        return buildShuffledQuestion({
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Tentukan suku berikutnya pada barisan bertingkat: ${seq.join(", ")}, ...`,
          options: [String(ans), String(ans - step), String(ans + step), String(ans - 2), String(ans + 2)],
          answer: "A",
          explanation: `Selisih antarsuku merupakan kelipatan ${step}: +${step}, +${step * 2}, +${step * 3}, +${step * 4}, +${step * 5}, maka berikutnya +${step * 6}. Jadi ${seq[seq.length - 1]} + ${step * 6} = ${ans}.`
        });
      } else {
        // Pola 2 Towew (loncat 1)
        const a1 = randInt(40, 80), da = randInt(6, 12);
        const b1 = randInt(10, 30), db = randInt(5, 11);
        const seq = [a1, b1, a1 - da, b1 + db, a1 - 2 * da, b1 + 2 * db];
        const nextA = a1 - 3 * da;
        const nextB = b1 + 3 * db;
        return buildShuffledQuestion({
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Tentukan dua bilangan berikutnya (Pola 2 Towew): ${seq.join(", ")}, ..., ...`,
          options: [
            `${nextA}, ${nextB}`,
            `${nextA - da}, ${nextB}`,
            `${nextA}, ${nextB + db}`,
            `${nextA + 2}, ${nextB - 2}`,
            `${nextB}, ${nextA}`
          ],
          answer: "A",
          explanation: `Gunakan Konsep 2 Towew (2 larik loncat 1): Larik ganjil berkurang ${da} (${a1 - 2 * da} - ${da} = ${nextA}); Larik genap bertambah ${db} (${b1 + 2 * db} + ${db} = ${nextB}).`
        });
      }
    }

    // 2. Numerik - Perbandingan Kuantitatif
    if (topic === "Numerik - Perbandingan Kuantitatif") {
      const variant = randInt(1, 2);
      if (variant === 1) {
        // Pecahan istimewa comparison
        const fracs = [
          { pct: "33,33%", num: 1, den: 3 },
          { pct: "37,5%", num: 3, den: 8 },
          { pct: "62,5%", num: 5, den: 8 },
          { pct: "16,67%", num: 1, den: 6 },
          { pct: "66,67%", num: 2, den: 3 }
        ];
        const f1 = fracs[randInt(0, fracs.length - 1)];
        const f2 = fracs[randInt(0, fracs.length - 1)];
        const m1 = randInt(20, 60) * f1.den;
        const m2 = randInt(20, 60) * f2.den;
        const valX = (m1 * f1.num) / f1.den;
        const valY = (m2 * f2.num) / f2.den;
        const rel = valX > valY ? "A" : (valX < valY ? "B" : "C");
        return {
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Diketahui X = ${f1.pct} dari ${m1} dan Y = ${f2.pct} dari ${m2}. Hubungan kuantitatif yang benar antara X dan Y adalah...`,
          options: ["X > Y", "X < Y", "X = Y", "X = 2Y", "Hubungan X dan Y tidak dapat ditentukan"],
          answer: rel,
          explanation: `Gunakan hafalan Pecahan Istimewa: ${f1.pct} = ${f1.num}/${f1.den}, sehingga X = (${f1.num}/${f1.den}) × ${m1} = ${valX}. Sedangkan ${f2.pct} = ${f2.num}/${f2.den}, sehingga Y = (${f2.num}/${f2.den}) × ${m2} = ${valY}. Maka hubungan yang tepat adalah ${valX > valY ? "X > Y" : (valX < valY ? "X < Y" : "X = Y")}.`
        };
      } else {
        // Selisih kuadrat a^2 - b^2
        const base = randInt(2020, 2030);
        const val = (base + 1) + base; // (base+1)^2 - base^2
        const yRoot = Math.floor(Math.sqrt(val)) + (Math.random() < 0.5 ? 1 : -1);
        const rel = Math.sqrt(val) > yRoot ? "A" : "B";
        return {
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Diketahui X = √(${base + 1}² - ${base}²) dan Y = ${yRoot}. Hubungan yang tepat antara X dan Y adalah...`,
          options: ["X > Y", "X < Y", "X = Y", "X = Y + 10", "Hubungan X dan Y tidak dapat ditentukan"],
          answer: rel,
          explanation: `Gunakan sifat selisih kuadrat a² - b² = (a - b)(a + b): ${base + 1}² - ${base}² = 1 × (${base + 1} + ${base}) = ${val}. Karena Y² = ${yRoot}² = ${yRoot * yRoot}, maka X = √${val} ${val > yRoot * yRoot ? ">" : "<"} √${yRoot * yRoot} = ${yRoot}. Jadi ${val > yRoot * yRoot ? "X > Y" : "X < Y"}.`
        };
      }
    }

    // 3. Numerik - Soal Cerita
    if (topic === "Numerik - Soal Cerita") {
      const variant = randInt(1, 3);
      if (variant === 1) {
        // Proyek terhenti (Perbandingan berbalik nilai)
        const pekerja = randInt(12, 24);
        const sisaHariAktual = [6, 8, 10, 12][randInt(0, 3)];
        const tambahan = randInt(4, 12);
        // Make sure pekerja * (sisaHariAktual + henti) / sisaHariAktual is integer
        const totalPekerjaBaru = pekerja + tambahan;
        // Let henti such that pekerja * henti is divisible by tambahan -> pick clean preset
        const presets = [
          { p: 15, total: 24, kerja: 8, henti: 4 }, // sisa rencana 16, beban 240, sisa aktual 12 -> butuh 20 (+5)
          { p: 20, total: 36, kerja: 12, henti: 8 }, // sisa rencana 24, beban 480, sisa aktual 16 -> butuh 30 (+10)
          { p: 18, total: 30, kerja: 10, henti: 5 }, // sisa rencana 20, beban 360, sisa aktual 15 -> butuh 24 (+6)
          { p: 24, total: 40, kerja: 10, henti: 6 }  // sisa rencana 30, beban 720, sisa aktual 24 -> butuh 30 (+6)
        ];
        const pr = presets[randInt(0, presets.length - 1)];
        const sisaRencana = pr.total - pr.kerja;
        const sisaAktual = sisaRencana - pr.henti;
        const butuh = (pr.p * sisaRencana) / sisaAktual;
        const add = butuh - pr.p;
        return buildShuffledQuestion({
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Sebuah proyek pembangunan gedung arsip direncanakan selesai dalam ${pr.total} hari oleh ${pr.p} pekerja. Setelah bekerja selama ${pr.kerja} hari, pekerjaan terhenti selama ${pr.henti} hari karena kendala logistik. Agar proyek selesai tepat waktu, berapa banyak pekerja tambahan yang dibutuhkan?`,
          options: [`${add} pekerja`, `${add + 2} pekerja`, `${add + 4} pekerja`, `${Math.max(1, add - 2)} pekerja`, `${butuh} pekerja`],
          answer: "A",
          explanation: `Sisa beban kerja = ${pr.p} × (${pr.total} - ${pr.kerja}) = ${pr.p * sisaRencana} pekerja-hari. Sisa hari aktual = ${sisaRencana} - ${pr.henti} = ${sisaAktual} hari. Total pekerja dibutuhkan = ${pr.p * sisaRencana} / ${sisaAktual} = ${butuh} pekerja. Tambahan pekerja = ${butuh} - ${pr.p} = ${add} pekerja.`
        });
      } else if (variant === 2) {
        // Untung & Rugi
        const lusin = [10, 15, 20, 25][randInt(0, 3)];
        const satuan = [2000, 3000, 4000, 5000][randInt(0, 3)];
        const pct = [20, 25, 30][randInt(0, 2)];
        const totalBuah = lusin * 12;
        const totalBeli = totalBuah * satuan;
        const jual = Math.round(satuan * (100 + pct) / 100);
        return buildShuffledQuestion({
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Koperasi ASN membeli ${lusin} lusin map dokumen seharga Rp${totalBeli.toLocaleString("id-ID")}. Jika seluruh map tersebut dijual kembali dengan target keuntungan ${pct}%, berapakah harga jual per buah map?`,
          options: [
            `Rp${jual.toLocaleString("id-ID")}`,
            `Rp${(jual - 250).toLocaleString("id-ID")}`,
            `Rp${(jual + 250).toLocaleString("id-ID")}`,
            `Rp${(jual + 500).toLocaleString("id-ID")}`,
            `Rp${(satuan + 500).toLocaleString("id-ID")}`
          ],
          answer: "A",
          explanation: `Total map = ${lusin} × 12 = ${totalBuah} buah. Harga beli satuan = Rp${totalBeli.toLocaleString("id-ID")} / ${totalBuah} = Rp${satuan.toLocaleString("id-ID")}. Harga jual (+${pct}%) = Rp${satuan.toLocaleString("id-ID")} × ${(100 + pct) / 100} = Rp${jual.toLocaleString("id-ID")}.`
        });
      } else {
        // Rata-rata gabungan
        const n1 = [10, 12, 15, 20][randInt(0, 3)];
        const avg1 = randInt(76, 84);
        const n2 = 5;
        const avgNew = avg1 + randInt(1, 3);
        const total1 = n1 * avg1;
        const totalAll = (n1 + n2) * avgNew;
        const avg2 = (totalAll - total1) / n2;
        return buildShuffledQuestion({
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Rata-rata nilai simulasi CAT dari ${n1} peserta bimbel adalah ${avg1}. Setelah bergabung ${n2} peserta baru, rata-rata nilai keseluruhan naik menjadi ${avgNew}. Berapakah rata-rata nilai kelima peserta baru tersebut?`,
          options: [String(avg2), String(avg2 - 2), String(avg2 + 2), String(avg2 - 4), String(avg2 + 4)],
          answer: "A",
          explanation: `Total nilai awal = ${n1} × ${avg1} = ${total1}. Total nilai baru (${n1 + n2} peserta) = ${n1 + n2} × ${avgNew} = ${totalAll}. Selisih = ${totalAll} - ${total1} = ${totalAll - total1}. Rata-rata 5 peserta baru = ${totalAll - total1} / 5 = ${avg2}.`
        });
      }
    }

    // 4. Figural & Spasial (Dynamic SVG Series or Mirror Clock)
    if (topic === "Figural & Spasial") {
      if (Math.random() < 0.5) {
        const startDeg = [0, 30, 45][randInt(0, 2)];
        const stepDeg = [45, 60, 90][randInt(0, 2)];
        const d0 = randInt(1, 3);
        const dStep = randInt(2, 4);
        const steps = [];
        for (let i = 0; i < 4; i++) {
          steps.push({ deg: (startDeg + stepDeg * i) % 360, dots: d0 + dStep * i });
        }
        const ansDeg = (startDeg + stepDeg * 4) % 360;
        const ansDots = d0 + dStep * 4;
        return buildShuffledQuestion({
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          dynamicSpec: { kind: "tri-series", steps },
          question: "Perhatikan pola rotasi searah jarum jam dan pertambahan jumlah titik pada rangkaian segitiga berikut. Konfigurasi yang tepat untuk mengisi kotak (?) adalah...",
          options: [
            `Segitiga pada posisi ${ansDeg} derajat searah jarum jam dengan jumlah titik ${ansDots}`,
            `Segitiga pada posisi ${(ansDeg + stepDeg) % 360} derajat searah jarum jam dengan jumlah titik ${ansDots}`,
            `Segitiga pada posisi ${ansDeg} derajat searah jarum jam dengan jumlah titik ${ansDots + 1}`,
            `Segitiga pada posisi ${(ansDeg + 180) % 360} derajat searah jarum jam dengan jumlah titik ${ansDots - 1}`,
            `Segitiga pada posisi ${ansDeg} derajat searah jarum jam dengan jumlah titik ${ansDots + 2}`
          ],
          answer: "A",
          explanation: `Sudut segitiga berotasi konstan +${stepDeg}° searah jarum jam (${steps.map(s => s.deg + "°").join(" ➔ ")} ➔ ${ansDeg}°) dan jumlah titik bertambah tetap +${dStep} (${steps.map(s => s.dots).join(", ")} ➔ ${ansDots}).`
        });
      } else {
        const hh = randInt(1, 10);
        const mm = [10, 15, 20, 25, 35, 40, 45, 50][randInt(0, 7)];
        const mirH = 11 - hh;
        const mirM = 60 - mm;
        const fmt = (h, m) => `${String(h).padStart(2, "0")}.${String(m).padStart(2, "0")}`;
        const ansStr = `Pukul ${fmt(mirH, mirM)}`;
        return buildShuffledQuestion({
          id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
          question: `Sebuah jam dinding analog tanpa angka menunjukkan pukul ${fmt(hh, mm)}. Jika dilihat melalui cermin datar tegak lurus di sampingnya, pukul berapakah yang tampak pada bayangan cermin?`,
          options: [
            ansStr,
            `Pukul ${fmt((mirH + 1) % 12 || 12, mirM)}`,
            `Pukul ${fmt(mirH, (mirM + 20) % 60)}`,
            `Pukul ${fmt(Math.max(1, mirH - 1), mirM)}`,
            `Pukul ${fmt(mirH, Math.abs(mirM - 10))}`
          ],
          answer: "A",
          explanation: `Rumus kilat cermin jam analog: kurangkan dari 11.60! Maka 11.60 - ${fmt(hh, mm)} = ${fmt(mirH, mirM)}.`
        });
      }
    }

    // 5. Verbal - Silogisme
    if (topic === "Verbal - Silogisme") {
      const scenarios = [
        { p: "anggaran pengadaan disetujui", q: "sistem server diperbarui", r: "kecepatan akses portal meningkat 2 kali lipat" },
        { p: "pegawai lulus diklat kepemimpinan", q: "mendapat sertifikat kompetensi", r: "memenuhi syarat promosi jabatan administrator" },
        { p: "curah hujan di dataran tinggi ekstrem", q: "volume waduk melampaui ambang siaga", r: "sirine peringatan dini dibunyikan" }
      ];
      const sc = scenarios[randInt(0, scenarios.length - 1)];
      return buildShuffledQuestion({
        id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
        question: `Jika ${sc.p}, maka ${sc.q}. Jika ${sc.q}, maka ${sc.r}. Faktanya, hari ini ${sc.r} TIDAK terjadi. Simpulan deduktif yang sah adalah...`,
        options: [
          `Tidak benar bahwa ${sc.p}`,
          `${sc.q}, namun ${sc.p} belum tentu terjadi`,
          `${sc.p} secara parsial`,
          `${sc.r} akan terjadi minggu depan`,
          `Tidak dapat ditarik simpulan yang pasti`
        ],
        answer: "A",
        explanation: `Berlaku Modus Tollens berantai: (P → Q) dan (Q → R). Karena fakta adalah ~R, maka pasti ~Q dan ~P (tidak benar bahwa ${sc.p}).`
      });
    }

    // 6. Verbal - Analogi
    if (topic === "Verbal - Analogi") {
      const analogies = [
        { left: "BAROMETER : TEKANAN UDARA", right: "TERMOMETER : SUHU", wrongs: ["ALTIMETER : KEDALAMAN LAUT", "HIGROMETER : KECEPATAN ANGIN", "SEISMOGRAF : CURAH HUJAN", "SPEEDOMETER : JARAK TEMPUH"], exp: "Barometer adalah alat pengukur tekanan udara, sebagaimana termometer adalah alat pengukur suhu." },
        { left: "PROLOG : NOVEL", right: "PEMBUKAAN : KONSTITUSI", wrongs: ["EPILOG : DAFTAR ISI", "INDEKS : PENDAHULUAN", "LAMPIRAN : JUDUL", "ABSTRAK : DAFTAR PUSTAKA"], exp: "Prolog adalah bagian pembuka suatu novel, sebagaimana pembukaan (mukadimah) adalah bagian pembuka suatu konstitusi." },
        { left: "ANTIBIOTIK : BAKTERI", right: "FUNGISIDA : JAMUR", wrongs: ["ANTIBIOTIK : VIRUS", "HERBISIDA : SERANGGA", "ANALGESIK : INFEKSI", "VITAMIN : RACUN"], exp: "Antibiotik berfungsi membasmi/menghambat bakteri, sebagaimana fungisida berfungsi membasmi jamur." }
      ];
      const an = analogies[randInt(0, analogies.length - 1)];
      return buildShuffledQuestion({
        id: uid, subtest: "TIU", topic, difficulty: "Adaptif HOTS", isDynamic: true,
        question: `${an.left} = ... : ...`,
        options: [an.right, ...an.wrongs],
        answer: "A",
        explanation: an.exp
      });
    }

    return null;
  }

  // ===================================================================
  // MEMULAI TRYOUT (FULL CAT / MINI / PER-SUBTES / ADAPTIF REALTIME)
  // ===================================================================
  function pickBalancedMini(pkgQuestions, totalPerSubtest) {
    const out = [];
    ["TWK", "TIU", "TKP"].forEach(sub => {
      const subQs = pkgQuestions.filter(q => q.subtest === sub);
      // Group by topic so all topics are represented!
      const byTopic = {};
      subQs.forEach(q => {
        byTopic[q.topic] = byTopic[q.topic] || [];
        byTopic[q.topic].push(q);
      });
      const topics = Object.keys(byTopic);
      const picked = [];
      let round = 0;
      while (picked.length < totalPerSubtest && picked.length < subQs.length) {
        let addedAny = false;
        for (const t of topics) {
          if (picked.length >= totalPerSubtest) break;
          if (byTopic[t][round]) {
            picked.push(byTopic[t][round]);
            addedAny = true;
          }
        }
        if (!addedAny) break;
        round++;
      }
      out.push(...picked);
    });
    return out;
  }

  window.cpnsStartPackage = function(packageId, mode) {
    if (window.sfx) sfx.playClick();
    if (typeof window.kodiCanAccessPackage === "function" && !window.kodiCanAccessPackage(packageId)) {
      if (typeof window.openKodiAuthModal === "function") window.openKodiAuthModal("voucher");
      return;
    }
    const bank = window.CPNS_QUESTION_BANK || [];
    const pkg = (window.CPNS_PACKAGES || []).find(p => p.id === packageId);
    if (!pkg) return;

    const formasi = getActiveFormasi();
    const pkgQs = bank.filter(q => q.packageId === packageId);
    let selected = [];
    let durationMin = formasi.durationFullMin;
    let modeLabel = "Simulasi Full CAT BKN";

    if (mode === "full") {
      selected = pkgQs.slice();
      durationMin = pkg.id === "paket-jadasn"
        ? Math.round(25 * formasi.scaleFactor)
        : formasi.durationFullMin; // 100 menit umum / 130 menit disabilitas sensorik netra
      modeLabel = `Simulasi Full CAT (${selected.length} Soal • ${durationMin} Menit • ${formasi.shortLabel})`;
    } else if (mode === "mini") {
      selected = pickBalancedMini(pkgQs, 10);
      durationMin = Math.round(28 * formasi.scaleFactor); // proporsional 30/110 dari 100 mnt (~28 mnt) atau 36 mnt netra
      modeLabel = `Mini Tryout Cepat (${selected.length} Soal • ${durationMin} Menit • ${formasi.shortLabel})`;
    } else if (mode === "TWK" || mode === "TIU" || mode === "TKP") {
      selected = pkgQs.filter(q => q.subtest === mode);
      durationMin = Math.max(18, Math.round((selected.length / 110) * formasi.durationFullMin));
      modeLabel = `Fokus Subtes ${mode} (${selected.length} Soal • ${durationMin} Menit • ${formasi.shortLabel})`;
    }

    if (!selected.length) return;

    const durationSec = durationMin * 60;

    cpnsState.activeExam = {
      id: `exam-${Date.now()}`,
      packageId,
      title: pkg.title,
      subtitle: modeLabel,
      formasiKey: formasi.key,
      formasiLabel: formasi.label,
      isAdaptive: false,
      adaptiveRound: 0,
      targetTopics: [],
      prevTopicAcc: {},
      questions: selected,
      answers: {},
      flagged: {},
      guessed: {},
      changes: {},
      timeSpentMs: {},
      enteredAt: Date.now(),
      currentIndex: 0,
      durationSec,
      remainingSec: durationSec,
      endTimestamp: Date.now() + durationSec * 1000,
      isPaused: false,
      timerHandle: null,
      startedAt: Date.now(),
      showConfirmModal: false,
      navFilter: "ALL"
    };

    cpnsState.view = "exam";
    renderCpnsStudio();
    startExamTimer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.cpnsSetAdaptiveSize = function(n) {
    if (window.sfx) sfx.playClick();
    cpnsState.adaptiveSize = n;
    renderCpnsStudio();
  };

  function launchTargetedAdaptiveSession(focusTopics, prevTopicAcc, nextRound, customTitle, targetCountOverride) {
    const formasi = getActiveFormasi();
    const targetCount = targetCountOverride || cpnsState.adaptiveSize || 15;
    const bank = window.CPNS_QUESTION_BANK || [];
    const seenSet = new Set(cpnsState.seenIds || []);

    const picked = [];
    const pickedIds = new Set();

    // Pass 1: Pull UNSEEN questions from the entire question bank matching focusTopics
    const unseenByTopic = {};
    focusTopics.forEach(t => {
      unseenByTopic[t] = shuffleArray(bank.filter(q => q.topic === t && !seenSet.has(q.id)));
    });

    let added = true;
    while (picked.length < targetCount && added) {
      added = false;
      for (const t of focusTopics) {
        if (picked.length >= targetCount) break;
        const nextQ = unseenByTopic[t].shift();
        if (nextQ && !pickedIds.has(nextQ.id)) {
          picked.push(nextQ);
          pickedIds.add(nextQ.id);
          added = true;
        }
      }
    }

    // Pass 2: Generate BRAND-NEW Parametric Dynamic questions in realtime for weak TIU topics!
    let dynSeq = 1;
    let safety = 0;
    while (picked.length < targetCount && safety < 40) {
      safety++;
      const t = focusTopics[(dynSeq - 1) % focusTopics.length];
      const dynQ = generateDynamicQuestionForTopic(t, dynSeq++);
      if (dynQ) {
        picked.push(dynQ);
        pickedIds.add(dynQ.id);
      } else {
        const candidates = shuffleArray(bank.filter(q => q.topic === t && !pickedIds.has(q.id)));
        if (candidates.length > 0) {
          const freshClone = buildShuffledQuestion(candidates[0]);
          freshClone.id = `${candidates[0].id}-adapt-${Date.now()}-${dynSeq}`;
          picked.push(freshClone);
          pickedIds.add(candidates[0].id);
        }
      }
    }

    // Pass 3: If still short, fill from any unseen bank questions
    if (picked.length < targetCount) {
      const remainingUnseen = shuffleArray(bank.filter(q => !seenSet.has(q.id) && !pickedIds.has(q.id)));
      for (const q of remainingUnseen) {
        if (picked.length >= targetCount) break;
        picked.push(q);
        pickedIds.add(q.id);
      }
    }

    const subOrder = { TWK: 1, TIU: 2, TKP: 3 };
    picked.sort((a, b) => (subOrder[a.subtest] || 9) - (subOrder[b.subtest] || 9));

    const durationMin = Math.max(12, Math.round((picked.length / 110) * formasi.durationFullMin * 1.15));
    const durationSec = durationMin * 60;

    cpnsState.activeExam = {
      id: `adaptive-${Date.now()}`,
      packageId: "adaptive",
      title: customTitle || `🚀 Tryout Adaptif Realtime — Putaran #${nextRound}`,
      subtitle: `Soal BARU khusus ${focusTopics.length} materi lemah/nebak (${picked.length} Soal • ${durationMin} Menit • ${formasi.shortLabel})`,
      formasiKey: formasi.key,
      formasiLabel: formasi.label,
      isAdaptive: true,
      adaptiveRound: nextRound,
      targetTopics: focusTopics,
      prevTopicAcc: prevTopicAcc || {},
      questions: picked,
      answers: {},
      flagged: {},
      guessed: {},
      changes: {},
      timeSpentMs: {},
      enteredAt: Date.now(),
      currentIndex: 0,
      durationSec,
      remainingSec: durationSec,
      endTimestamp: Date.now() + durationSec * 1000,
      isPaused: false,
      timerHandle: null,
      startedAt: Date.now(),
      showConfirmModal: false,
      navFilter: "ALL"
    };

    cpnsState.view = "exam";
    renderCpnsStudio();
    startExamTimer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // POINT PENTING: REALTIME ADAPTIVE TRYOUT GENERATOR (MENARGETKAN ZONA MERAH + ZONA NEBAK!)
  window.cpnsLaunchAdaptiveTryout = function() {
    if (window.sfx) sfx.playSuccess();
    const res = cpnsState.lastResult;
    if (!res) return;

    // Prioritize weak + lucky-guess + medium topics (sorted by lowest truePct first)
    const needWork = res.topicStats
      .filter(ts => ts.status !== "strong")
      .map(ts => ts.topic);

    const focusTopics = needWork.length > 0
      ? needWork
      : res.topicStats.slice(0, Math.min(4, res.topicStats.length)).map(ts => ts.topic);

    const prevTopicAcc = {};
    res.topicStats.forEach(ts => { prevTopicAcc[ts.topic] = ts.truePct !== undefined ? ts.truePct : ts.pct; });

    const nextRound = (res.adaptiveRound || 0) + 1;
    launchTargetedAdaptiveSession(focusTopics, prevTopicAcc, nextRound);
  };

  window.cpnsLaunchTopicDrill = function(topicName) {
    if (window.sfx) sfx.playSuccess();
    if (topicName === "__ALL_WEAK_AND_LUCKY__") {
      const stats = getCumulativeMasterySummary();
      const target = [...stats.needStudy, ...stats.luckyWatch].map(t => t.topic);
      if (!target.length) return;
      const prevMap = {};
      [...stats.needStudy, ...stats.luckyWatch].forEach(t => { prevMap[t.topic] = t.truePct; });
      launchTargetedAdaptiveSession(target, prevMap, 1, "🎯 Latihan Fokus: Materi Lemah & Asal Pilih", 15);
      return;
    }
    const rec = (cpnsState.mastery || {})[topicName];
    const prevPct = rec && rec.maxScore > 0 ? Math.round((rec.truePts / rec.maxScore) * 100) : null;
    const prevMap = prevPct !== null ? { [topicName]: prevPct } : {};
    launchTargetedAdaptiveSession([topicName], prevMap, 1, `🎯 Uji Pemahaman: ${topicName}`, 10);
  };

  window.cpnsOpenSmartNoteForTopic = function(topicName) {
    if (window.sfx) sfx.playClick();
    const materials = window.CPNS_STUDY_MATERIALS || {};
    const keys = Object.keys(materials);
    const topicAliases = {
      "Verbal - Penalaran Induktif": "Trik Al Faiz: Kuantitatif Linear, 3 Data & Induktif",
      "Numerik - Berhitung": "Trik Al Faiz: Kuantitatif Linear, 3 Data & Induktif"
    };
    const resolvedKey = materials[topicName] ? topicName : (topicAliases[topicName] || topicName);
    const idx = keys.indexOf(resolvedKey);
    cpnsState.materialSubtestFilter = "all";
    cpnsState.materialSearch = "";
    cpnsState.materialPageIdx = idx >= 0 ? idx : 0;
    cpnsState.view = "materials";
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsResetMasteryStats = function() {
    if (!confirm("Reset semua statistik pencapaian & peta belajar kumulatif?")) return;
    if (window.sfx) sfx.playClick();
    cpnsState.mastery = {};
    saveCpnsStorage();
    renderCpnsStudio();
  };

  // ===================================================================
  // INTERAKSI SELAMA UJIAN (TANPA KUNCI JAWABAN! + DETEKSI ASAL TEBAK)
  // ===================================================================
  window.cpnsSelectOption = function(letter) {
    const ex = cpnsState.activeExam;
    if (!ex) return;
    if (window.sfx) sfx.playClick();
    const q = ex.questions[ex.currentIndex];
    if (!q) return;
    const prev = ex.answers[q.id];
    if (prev && prev !== letter) {
      if (!ex.changes) ex.changes = {};
      ex.changes[q.id] = (ex.changes[q.id] || 0) + 1;
    }
    ex.answers[q.id] = letter;
    renderCpnsStudio();
    updateRealtimeTimerDOM();
  };

  window.cpnsToggleFlag = function() {
    const ex = cpnsState.activeExam;
    if (!ex) return;
    if (window.sfx) sfx.playClick();
    const q = ex.questions[ex.currentIndex];
    if (!q) return;
    ex.flagged[q.id] = !ex.flagged[q.id];
    renderCpnsStudio();
    updateRealtimeTimerDOM();
  };

  window.cpnsToggleGuess = function(forceVal) {
    const ex = cpnsState.activeExam;
    if (!ex) return;
    if (window.sfx) sfx.playClick();
    const q = ex.questions[ex.currentIndex];
    if (!q) return;
    if (!ex.guessed) ex.guessed = {};
    ex.guessed[q.id] = typeof forceVal === "boolean" ? forceVal : !ex.guessed[q.id];
    renderCpnsStudio();
    updateRealtimeTimerDOM();
  };

  window.cpnsJumpTo = function(idx) {
    const ex = cpnsState.activeExam;
    if (!ex) return;
    if (idx < 0 || idx >= ex.questions.length) return;
    if (window.sfx) sfx.playClick();
    recordCurrentDwell(ex);
    ex.currentIndex = idx;
    ex.enteredAt = Date.now();
    cpnsState.navDrawerOpen = false;
    renderCpnsStudio();
    updateRealtimeTimerDOM();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsSetNavFilter = function(sub) {
    if (!cpnsState.activeExam) return;
    if (window.sfx) sfx.playClick();
    cpnsState.activeExam.navFilter = sub;
    renderCpnsStudio();
    updateRealtimeTimerDOM();
  };

  window.cpnsOpenConfirmFinish = function() {
    if (!cpnsState.activeExam) return;
    if (window.sfx) sfx.playClick();
    cpnsState.activeExam.showConfirmModal = true;
    renderCpnsStudio();
    updateRealtimeTimerDOM();
  };

  window.cpnsCloseConfirmFinish = function() {
    if (!cpnsState.activeExam) return;
    if (window.sfx) sfx.playClick();
    cpnsState.activeExam.showConfirmModal = false;
    renderCpnsStudio();
    updateRealtimeTimerDOM();
  };

  window.cpnsExitExam = function() {
    stopExamTimer();
    cpnsState.activeExam = null;
    cpnsState.view = "hub";
    renderCpnsStudio();
  };

  function recomputeResultTopicStats(res) {
    const topicMap = {};
    let confidentCount = 0;
    let luckyCount = 0;
    let wrongCount = 0;
    let totalTruePts = 0;
    let totalMax = 0;

    res.details.forEach(d => {
      const q = d.question;
      const truePts = computeTruePoints(q.subtest, d.earned, d.isPerfect, d.isLuckyGuess);
      d.truePts = truePts;
      totalTruePts += truePts;
      totalMax += 5;

      if (d.isPerfect) {
        if (d.isLuckyGuess) luckyCount++;
        else confidentCount++;
      } else {
        wrongCount++;
      }

      if (!topicMap[q.topic]) {
        topicMap[q.topic] = {
          topic: q.topic,
          subtest: q.subtest,
          count: 0,
          perfect: 0,
          confidentRight: 0,
          luckyRight: 0,
          wrong: 0,
          score: 0,
          truePts: 0,
          maxScore: 0
        };
      }
      const tm = topicMap[q.topic];
      tm.count++;
      tm.score += d.earned;
      tm.truePts += truePts;
      tm.maxScore += 5;
      if (d.isPerfect) {
        tm.perfect++;
        if (d.isLuckyGuess) tm.luckyRight++;
        else tm.confidentRight++;
      } else {
        tm.wrong++;
      }
    });

    res.confidentCount = confidentCount;
    res.luckyCount = luckyCount;
    res.wrongCount = wrongCount;
    res.trueMasteryPct = totalMax > 0 ? Math.round((totalTruePts / totalMax) * 100) : 0;

    const prevMap = res.prevTopicAcc || {};
    res.topicStats = Object.values(topicMap).map(ts => {
      const pct = ts.maxScore > 0 ? Math.round((ts.score / ts.maxScore) * 100) : 0;
      const truePct = ts.maxScore > 0 ? Math.round((ts.truePts / ts.maxScore) * 100) : 0;
      const status = classifyTopicZone(pct, truePct, ts.luckyRight);
      const prevPct = prevMap[ts.topic] !== undefined ? prevMap[ts.topic] : null;
      return {
        ...ts,
        pct,
        truePct,
        status,
        prevPct,
        delta: prevPct !== null ? truePct - prevPct : null
      };
    }).sort((a, b) => a.truePct - b.truePct || b.luckyRight - a.luckyRight);
  }

  function getCumulativeMasterySummary() {
    const m = cpnsState.mastery || {};
    const list = Object.values(m).filter(r => r && r.attempts > 0).map(r => {
      const rawPct = r.maxScore > 0 ? Math.round((r.score / r.maxScore) * 100) : 0;
      const truePct = r.maxScore > 0 ? Math.round((r.truePts / r.maxScore) * 100) : 0;
      const status = classifyTopicZone(rawPct, truePct, r.luckyRight || 0);
      return {
        ...r,
        rawPct,
        truePct,
        status
      };
    }).sort((a, b) => a.truePct - b.truePct || (b.luckyRight || 0) - (a.luckyRight || 0));

    let totalAttempts = 0, totalConfident = 0, totalLucky = 0, totalWrong = 0, sumScore = 0, sumTrue = 0, sumMax = 0;
    list.forEach(r => {
      totalAttempts += r.attempts || 0;
      totalConfident += r.confidentRight || 0;
      totalLucky += r.luckyRight || 0;
      totalWrong += r.wrong || 0;
      sumScore += r.score || 0;
      sumTrue += r.truePts || 0;
      sumMax += r.maxScore || 0;
    });

    const needStudy = list.filter(t => t.status === "weak" || t.status === "medium");
    const luckyWatch = list.filter(t => t.status === "lucky");
    const mastered = list.filter(t => t.status === "strong");

    return {
      all: list,
      needStudy,
      luckyWatch,
      mastered,
      totalAttempts,
      totalConfident,
      totalLucky,
      totalWrong,
      rawPct: sumMax > 0 ? Math.round((sumScore / sumMax) * 100) : 0,
      truePct: sumMax > 0 ? Math.round((sumTrue / sumMax) * 100) : 0
    };
  }

  // Retroactive Honest Toggle in Review: "Tadi Aku Asal Pilih / Belum Paham!"
  window.cpnsToggleReviewLuckyGuess = function(detailIdx) {
    const res = cpnsState.lastResult;
    if (!res || !res.details || !res.details[detailIdx]) return;
    const d = res.details[detailIdx];
    if (!d.isPerfect) return;
    if (window.sfx) sfx.playClick();

    const wasLucky = !!d.isLuckyGuess;
    const nowLucky = !wasLucky;
    d.isLuckyGuess = nowLucky;
    d.guessReasons = nowLucky
      ? ["🎲 Ditandai jujur: Asal pilih / belum paham konsepnya"]
      : [];

    const oldTrue = computeTruePoints(d.question.subtest, d.earned, d.isPerfect, wasLucky);
    const newTrue = computeTruePoints(d.question.subtest, d.earned, d.isPerfect, nowLucky);

    // Sync cumulative mastery storage immediately!
    const t = d.question.topic;
    if (cpnsState.mastery && cpnsState.mastery[t]) {
      const rec = cpnsState.mastery[t];
      if (nowLucky) {
        rec.confidentRight = Math.max(0, (rec.confidentRight || 0) - 1);
        rec.luckyRight = (rec.luckyRight || 0) + 1;
      } else {
        rec.luckyRight = Math.max(0, (rec.luckyRight || 0) - 1);
        rec.confidentRight = (rec.confidentRight || 0) + 1;
      }
      rec.truePts = Math.max(0, (rec.truePts || 0) + (newTrue - oldTrue));
      rec.lastUpdated = Date.now();
    }

    recomputeResultTopicStats(res);
    saveCpnsStorage();
    renderCpnsStudio();
  };

  // ===================================================================
  // PENILAIAN RESMI (KEPMENPAN-RB NO. 674 TAHUN 2026) & ANALISIS DIAGNOSTIK
  // ===================================================================
  window.cpnsFinishAndGrade = function(autoTimeout) {
    const ex = cpnsState.activeExam;
    if (!ex) return;
    recordCurrentDwell(ex);
    updateRealtimeTimerDOM();
    stopExamTimer();

    const formasi = CPNS_FORMASI_RULES[ex.formasiKey] || getActiveFormasi();

    const subStats = {
      TWK: { count: 0, correct: 0, score: 0, maxScore: 0, pg: 0, passed: true },
      TIU: { count: 0, correct: 0, score: 0, maxScore: 0, pg: 0, passed: true },
      TKP: { count: 0, correct: 0, score: 0, maxScore: 0, pg: 0, passed: true }
    };

    const details = [];

    ex.questions.forEach((q, idx) => {
      const userAns = ex.answers[q.id] || null;
      let earned = 0;
      let isPerfect = false;

      if (q.subtest === "TKP") {
        earned = (userAns && q.scores && q.scores[userAns]) ? q.scores[userAns] : 0;
        isPerfect = (earned === 5);
        subStats.TKP.count++;
        subStats.TKP.score += earned;
        subStats.TKP.maxScore += 5;
        if (isPerfect) subStats.TKP.correct++;
      } else {
        isPerfect = (userAns === q.answer);
        earned = isPerfect ? 5 : 0;
        subStats[q.subtest].count++;
        subStats[q.subtest].score += earned;
        subStats[q.subtest].maxScore += 5;
        if (isPerfect) subStats[q.subtest].correct++;
      }

      // Deteksi Anti-Nebak / Lucky Guess (Manual + Heuristik Otomatis!)
      const manualGuessed = !!(ex.guessed && ex.guessed[q.id]);
      const isFlagged = !!(ex.flagged && ex.flagged[q.id]);
      const dwellMs = (ex.timeSpentMs && ex.timeSpentMs[q.id]) || 0;
      const changeCount = (ex.changes && ex.changes[q.id]) || 0;
      const stemLen = (q.question || "").length;
      const tooFastOnLong = !!userAns && dwellMs > 0 && dwellMs < 4000 && stemLen > 120;
      const indecisive = changeCount >= 3;

      const guessReasons = [];
      if (manualGuessed) guessReasons.push("🎲 Ditandai Asal Tebak saat ujian");
      if (isFlagged) guessReasons.push("🚩 Ditandai Ragu-Ragu saat ujian");
      if (indecisive) guessReasons.push(`🔄 Ganti pilihan ${changeCount}× (bimbang)`);
      if (tooFastOnLong) guessReasons.push(`⚡ Dijawab kilat (${(dwellMs / 1000).toFixed(1)} dtk) pada soal panjang`);

      const isLuckyGuess = isPerfect && guessReasons.length > 0;
      const truePts = computeTruePoints(q.subtest, earned, isPerfect, isLuckyGuess);

      // Update cumulative mastery record ONLY for answered questions (skip completely untouched items if user submits early, OR track all if answered)
      if (userAns !== null) {
        if (!cpnsState.mastery[q.topic]) {
          cpnsState.mastery[q.topic] = {
            topic: q.topic,
            subtest: q.subtest,
            attempts: 0,
            confidentRight: 0,
            luckyRight: 0,
            wrong: 0,
            score: 0,
            truePts: 0,
            maxScore: 0,
            lastUpdated: Date.now()
          };
        }
        const rec = cpnsState.mastery[q.topic];
        rec.attempts++;
        rec.score += earned;
        rec.truePts += truePts;
        rec.maxScore += 5;
        if (isPerfect) {
          if (isLuckyGuess) rec.luckyRight++;
          else rec.confidentRight++;
        } else {
          rec.wrong++;
        }
        rec.lastUpdated = Date.now();
      }

      details.push({
        index: idx,
        question: q,
        userAns,
        earned,
        isPerfect,
        isLuckyGuess,
        guessReasons,
        dwellMs,
        changeCount,
        truePts
      });

      // Mark question ID as seen so Adaptive Engine picks FRESH unseen questions!
      if (!cpnsState.seenIds.includes(q.id)) {
        cpnsState.seenIds.push(q.id);
      }
    });

    const totalScore = subStats.TWK.score + subStats.TIU.score + subStats.TKP.score;
    const totalMax = subStats.TWK.maxScore + subStats.TIU.maxScore + subStats.TKP.maxScore;

    // Official KepmenPAN-RB No. 674 Tahun 2026 Lampiran II Passing Grade Logic
    let totalPgTarget = null;
    let overallPassed = false;

    if (formasi.ruleType === "per-subtest") {
      subStats.TWK.pg = subStats.TWK.count > 0 ? Math.round((65 / 150) * subStats.TWK.maxScore) : 0;
      subStats.TIU.pg = subStats.TIU.count > 0 ? Math.round((80 / 175) * subStats.TIU.maxScore) : 0;
      subStats.TKP.pg = subStats.TKP.count > 0 ? Math.round((166 / 225) * subStats.TKP.maxScore) : 0;

      subStats.TWK.passed = subStats.TWK.count === 0 || subStats.TWK.score >= subStats.TWK.pg;
      subStats.TIU.passed = subStats.TIU.count === 0 || subStats.TIU.score >= subStats.TIU.pg;
      subStats.TKP.passed = subStats.TKP.count === 0 || subStats.TKP.score >= subStats.TKP.pg;

      overallPassed = subStats.TWK.passed && subStats.TIU.passed && subStats.TKP.passed;
    } else if (formasi.ruleType === "cumulative-tiu") {
      totalPgTarget = Math.round((formasi.pgTotal / 550) * totalMax);
      subStats.TWK.pg = 0;
      subStats.TKP.pg = 0;
      subStats.TIU.pg = subStats.TIU.count > 0 ? Math.round((formasi.pgTIU / 175) * subStats.TIU.maxScore) : 0;

      subStats.TWK.passed = true;
      subStats.TKP.passed = true;
      subStats.TIU.passed = subStats.TIU.count === 0 || subStats.TIU.score >= subStats.TIU.pg;

      overallPassed = (totalScore >= totalPgTarget) && subStats.TIU.passed;
    } else {
      subStats.TWK.pg = 0;
      subStats.TIU.pg = 0;
      subStats.TKP.pg = 0;
      subStats.TWK.passed = true;
      subStats.TIU.passed = true;
      subStats.TKP.passed = true;
      overallPassed = totalScore > 0;
    }

    const timeSpentSec = Math.max(1, ex.durationSec - ex.remainingSec);
    const avgSecPerQ = ex.questions.length > 0 ? Math.round(timeSpentSec / ex.questions.length) : 0;

    const resultObj = {
      id: ex.id,
      timestamp: Date.now(),
      title: ex.title,
      subtitle: ex.subtitle,
      formasiKey: formasi.key,
      formasiLabel: formasi.label,
      formasiSummary: formasi.summary,
      totalPgTarget,
      isAdaptive: ex.isAdaptive,
      adaptiveRound: ex.adaptiveRound,
      prevTopicAcc: ex.prevTopicAcc || {},
      autoTimeout: !!autoTimeout,
      durationSec: ex.durationSec,
      timeSpentSec,
      avgSecPerQ,
      totalScore,
      totalMax,
      totalPct: totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0,
      overallPassed,
      subStats,
      topicStats: [],
      details
    };

    recomputeResultTopicStats(resultObj);

    cpnsState.lastResult = resultObj;
    cpnsState.history.push({
      id: resultObj.id,
      timestamp: resultObj.timestamp,
      title: resultObj.title,
      subtitle: resultObj.subtitle,
      formasiLabel: formasi.shortLabel,
      isAdaptive: resultObj.isAdaptive,
      adaptiveRound: resultObj.adaptiveRound,
      totalScore,
      totalMax,
      totalPct: resultObj.totalPct,
      trueMasteryPct: resultObj.trueMasteryPct,
      luckyCount: resultObj.luckyCount,
      overallPassed,
      twk: subStats.TWK.score,
      tiu: subStats.TIU.score,
      tkp: subStats.TKP.score
    });
    saveCpnsStorage();

    // Award Kodi Stars!
    if (window.appState) {
      const bonusStars = overallPassed ? 10 : 5;
      window.appState.stars = (window.appState.stars || 0) + bonusStars;
      if (typeof window.saveProgress === "function") window.saveProgress();
      const starEl = document.getElementById("header-stars");
      if (starEl) starEl.textContent = `${window.appState.stars} Bintang`;
    }
    if (window.sfx) {
      if (overallPassed) sfx.playSuccess();
      else sfx.playClick();
    }

    cpnsState.activeExam = null;
    cpnsState.navDrawerOpen = false;
    cpnsState.reviewFilter = "wrong";
    cpnsState.reviewPage = 1;
    cpnsState.resultTab = "summary";
    cpnsState.resultNoteIdx = 0;
    cpnsState.showAllMaterialsInResult = false;
    cpnsState.view = "result";
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  // ===================================================================
  // HELPER CONTROLS (FONT SWITCHER, APP SUB-TABS, BOOK FLIPPER, DRAWER)
  // ===================================================================
  window.cpnsSetFont = function(styleKey) {
    if (window.sfx) sfx.playClick();
    cpnsState.fontStyle = styleKey;
    saveCpnsStorage();
    renderCpnsStudio();
  };

  window.cpnsGoView = function(viewName) {
    if (window.sfx) sfx.playClick();
    if (viewName !== "exam") {
      stopExamTimer();
      cpnsState.navDrawerOpen = false;
    }
    cpnsState.view = viewName;
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsSetHubTab = function(tabKey) {
    if (window.sfx) sfx.playClick();
    cpnsState.hubTab = tabKey;
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsSetResultTab = function(tabKey) {
    if (window.sfx) sfx.playClick();
    cpnsState.resultTab = tabKey;
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsToggleExamNav = function(forceVal) {
    if (window.sfx) sfx.playClick();
    cpnsState.navDrawerOpen = typeof forceVal === "boolean" ? forceVal : !cpnsState.navDrawerOpen;
    renderCpnsStudio();
    updateRealtimeTimerDOM();
  };

  window.cpnsSetReviewFilter = function(f) {
    if (window.sfx) sfx.playClick();
    cpnsState.reviewFilter = f;
    cpnsState.reviewPage = 1;
    renderCpnsStudio();
  };

  window.cpnsSetReviewPage = function(p) {
    if (window.sfx) sfx.playClick();
    cpnsState.reviewPage = Math.max(1, p);
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsToggleAllMaterialsResult = function() {
    if (window.sfx) sfx.playClick();
    cpnsState.showAllMaterialsInResult = !cpnsState.showAllMaterialsInResult;
    cpnsState.resultNoteIdx = 0;
    renderCpnsStudio();
  };

  window.cpnsSetResultNoteIdx = function(idx) {
    if (window.sfx) sfx.playClick();
    cpnsState.resultNoteIdx = Math.max(0, idx);
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsSetMaterialFilter = function(sub) {
    if (window.sfx) sfx.playClick();
    cpnsState.materialSubtestFilter = sub;
    cpnsState.materialPageIdx = 0;
    renderCpnsStudio();
  };

  window.cpnsSetMaterialPage = function(idx) {
    if (window.sfx) sfx.playClick();
    cpnsState.materialPageIdx = Math.max(0, idx);
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsSearchMaterials = function(val) {
    cpnsState.materialSearch = val;
    cpnsState.materialPageIdx = 0;
    renderCpnsStudio();
  };

  // ===================================================================
  // RENDER COMPONENT: FONT BAR
  // ===================================================================
  function renderFontBar() {
    const fonts = [
      { key: "combo", label: "✨ Kaligrafi & Komik" },
      { key: "comic", label: "✏️ Comic Ceria" },
      { key: "calligraphy", label: "📜 Lucida Kaligrafi" },
      { key: "modern", label: "📖 Modern" }
    ];
    return `
      <div class="cpns-font-bar">
        <span class="cpns-font-bar-label">🎨 Gaya Huruf:</span>
        <div class="cpns-font-pills">
          ${fonts.map(f => `
            <button type="button" class="cpns-font-pill ${cpnsState.fontStyle === f.key ? 'active' : ''}" onclick="cpnsSetFont('${f.key}')">
              ${f.label}
            </button>
          `).join("")}
        </div>
      </div>
    `;
  }

  // ===================================================================
  // RENDER COMPONENT: SMART NOTES CPNS 2027 (SPIRAL NOTEBOOK SHEET!)
  // ===================================================================
  function highlightCriticalWords(str) {
    const escaped = escapeHtml(str || "");
    // Highlight emphatic UPPERCASE keywords (TIDAK, JANGAN, WAJIB, SALAH, BUKAN, dll.) with bright yellow stabilo!
    return escaped.replace(
      /\b(TIDAK|JANGAN|WAJIB|SALAH|BUKAN|HARAM|SELALU|PASTI|MAHKAMAH AGUNG|KEADILAN DISTRIBUTIF|DILARANG|KONKUREN|ABSOLUT|SKALA PRIORITAS|INTEGRASI|PROFESI|LITERASI)\b/g,
      '<mark class="sn-mark">$1</mark>'
    );
  }

  function renderSmartNotesLeftEmblem(subtest) {
    if (subtest === "TWK") {
      // Cute Golden Shield / Garuda-inspired Badge SVG
      return `
        <svg viewBox="0 0 64 64" class="sn-emblem-svg" aria-hidden="true">
          <defs>
            <linearGradient id="snGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#fde047"/>
              <stop offset="100%" stop-color="#f59e0b"/>
            </linearGradient>
          </defs>
          <path d="M12 20 Q4 26 10 38 Q16 48 24 44 L22 24 Z" fill="url(#snGold)" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M52 20 Q60 26 54 38 Q48 48 40 44 L42 24 Z" fill="url(#snGold)" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round"/>
          <circle cx="32" cy="14" r="7" fill="url(#snGold)" stroke="#451a03" stroke-width="2.2"/>
          <path d="M21 21 L43 21 L41 42 Q32 52 23 42 Z" fill="#fef9c3" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M22 22 L32 22 L32 32 L22 32 Z" fill="#ef4444"/>
          <path d="M32 32 L42 32 L42 42 L32 42 Z" fill="#ef4444"/>
          <polygon points="32,26 33.8,30.5 38.5,30.8 34.8,33.8 36,38.4 32,35.8 28,38.4 29.2,33.8 25.5,30.8 30.2,30.5" fill="#facc15" stroke="#451a03" stroke-width="1.3"/>
          <path d="M18 52 Q32 59 46 52" fill="none" stroke="#451a03" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M20 51 Q32 57 44 51" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
        </svg>
      `;
    }
    if (subtest === "TIU") {
      // Cute Pastel Brain & Sparkle Stars SVG
      return `
        <svg viewBox="0 0 64 64" class="sn-emblem-svg" aria-hidden="true">
          <circle cx="32" cy="34" r="22" fill="#e0f2fe" stroke="#1e3a8a" stroke-width="2.4"/>
          <path d="M20 34 C18 24 27 18 32 23 C37 18 46 24 44 34 C47 41 39 48 32 44 C25 48 17 41 20 34 Z" fill="#fbcfe8" stroke="#4c1d95" stroke-width="2.2"/>
          <path d="M32 23 L32 44 M24 30 Q28 33 24 37 M40 30 Q36 33 40 37" fill="none" stroke="#4c1d95" stroke-width="1.8" stroke-linecap="round"/>
          <polygon points="52,10 54,15 59,16 54.5,19 56,24 52,21 48,24 49.5,19 45,16 50,15" fill="#fde047" stroke="#451a03" stroke-width="1.4"/>
        </svg>
      `;
    }
    // TKP: Cute Harmony Heart-Shield SVG
    return `
      <svg viewBox="0 0 64 64" class="sn-emblem-svg" aria-hidden="true">
        <circle cx="32" cy="34" r="22" fill="#dcfce7" stroke="#065f46" stroke-width="2.4"/>
        <path d="M32 47 C20 39 16 31 19 24 C22 18 29 19 32 25 C35 19 42 18 45 24 C48 31 44 39 32 47 Z" fill="#fb7185" stroke="#4c0519" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="26" cy="27" r="2.2" fill="#ffffff"/>
        <polygon points="52,11 54,16 59,17 54.5,20 56,25 52,22 48,25 49.5,20 45,17 50,16" fill="#fde047" stroke="#451a03" stroke-width="1.4"/>
      </svg>
    `;
  }

  function renderSmartNotesRightDoodle(subtest) {
    if (subtest === "TWK") {
      // Cute Waving Merah Putih Flag + Leaf Accent SVG
      return `
        <svg viewBox="0 0 64 64" class="sn-flag-svg" aria-hidden="true">
          <line x1="16" y1="12" x2="11" y2="56" stroke="#451a03" stroke-width="3" stroke-linecap="round"/>
          <circle cx="16.5" cy="10" r="3.5" fill="#facc15" stroke="#451a03" stroke-width="1.8"/>
          <path d="M16 15 Q32 10 49 17 L46 29 Q30 23 14.5 27 Z" fill="#ef4444" stroke="#451a03" stroke-width="2" stroke-linejoin="round"/>
          <path d="M14.5 27 Q30 23 46 29 L43.5 40 Q28 34 13 38 Z" fill="#ffffff" stroke="#451a03" stroke-width="2" stroke-linejoin="round"/>
          <path d="M40 50 Q48 42 54 46 Q48 54 40 50 Z" fill="#86efac" stroke="#14532d" stroke-width="1.6"/>
        </svg>
      `;
    }
    if (subtest === "TIU") {
      // Cute Rocket & Lightbulb SVG
      return `
        <svg viewBox="0 0 64 64" class="sn-flag-svg" aria-hidden="true">
          <path d="M32 10 C42 18 45 32 42 44 L22 44 C19 32 22 18 32 10 Z" fill="#7dd3fc" stroke="#1e3a8a" stroke-width="2.2"/>
          <circle cx="32" cy="28" r="6" fill="#fef08a" stroke="#1e3a8a" stroke-width="2"/>
          <path d="M22 38 L14 48 L24 45 Z M42 38 L50 48 L40 45 Z" fill="#f472b6" stroke="#1e3a8a" stroke-width="2" stroke-linejoin="round"/>
          <path d="M27 46 Q32 58 37 46 Z" fill="#fb923c" stroke="#7c2d12" stroke-width="1.8"/>
        </svg>
      `;
    }
    // TKP: Cute Trophy Star SVG
    return `
      <svg viewBox="0 0 64 64" class="sn-flag-svg" aria-hidden="true">
        <path d="M18 16 L46 16 L43 33 Q32 44 21 33 Z" fill="#fde047" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M18 20 Q10 21 12 29 Q14 33 20 31 M46 20 Q54 21 52 29 Q50 33 44 31" fill="none" stroke="#451a03" stroke-width="2.2"/>
        <rect x="28" y="40" width="8" height="9" fill="#f59e0b" stroke="#451a03" stroke-width="2"/>
        <rect x="21" y="49" width="22" height="6" rx="3" fill="#4ade80" stroke="#14532d" stroke-width="2"/>
        <polygon points="32,20 34,25 39,25.5 35,28.5 36.2,33 32,30.5 27.8,33 29,28.5 25,25.5 30,25" fill="#ffffff" stroke="#451a03" stroke-width="1.3"/>
      </svg>
    `;
  }

  function renderClipboardClipSvg() {
    return `
      <svg viewBox="0 0 60 22" class="sn-clip-svg" aria-hidden="true">
        <rect x="14" y="6" width="32" height="13" rx="5" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.2"/>
        <circle cx="30" cy="7" r="5" fill="#ffffff" stroke="#1e293b" stroke-width="2.2"/>
        <circle cx="30" cy="7" r="2" fill="#475569"/>
      </svg>
    `;
  }

  function renderBooksStackSvg(subtest) {
    const cover = subtest === "TWK" ? "#ef4444" : (subtest === "TIU" ? "#3b82f6" : "#10b981");
    const spine = subtest === "TWK" ? "#facc15" : (subtest === "TIU" ? "#a855f7" : "#f472b6");
    return `
      <svg viewBox="0 0 76 74" class="sn-books-svg" aria-hidden="true">
        <path d="M12 52 L56 44 L66 54 L22 64 Z" fill="#60a5fa" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M12 52 L22 64 L22 70 L12 58 Z" fill="#3b82f6" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M14 40 L58 32 L68 42 L24 52 Z" fill="${spine}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M22 10 L50 6 L58 38 L30 44 Z" fill="${cover}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M22 10 L30 44 L24 45 L16 12 Z" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
        <circle cx="40" cy="24" r="6" fill="#fde047" stroke="#1e293b" stroke-width="1.6"/>
        <path d="M6 34 Q10 26 16 32" fill="none" stroke="#22c55e" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M60 28 Q68 22 70 30" fill="none" stroke="#22c55e" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
    `;
  }

  function renderLightbulbSvg() {
    return `
      <svg viewBox="0 0 56 64" class="sn-bulb-svg" aria-hidden="true">
        <line x1="28" y1="3" x2="28" y2="9" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="10" y1="12" x2="15" y2="16" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="46" y1="12" x2="41" y2="16" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="5" y1="28" x2="11" y2="28" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="51" y1="28" x2="45" y2="28" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M28 13 C18 13 13 21 15 30 C16.5 36 20 39 21 44 L35 44 C36 39 39.5 36 41 30 C43 21 38 13 28 13 Z" fill="#fde047" stroke="#1e293b" stroke-width="2.3" stroke-linejoin="round"/>
        <rect x="21" y="45" width="14" height="5" rx="2" fill="#cbd5e1" stroke="#1e293b" stroke-width="2"/>
        <rect x="23" y="51" width="10" height="4" rx="2" fill="#94a3b8" stroke="#1e293b" stroke-width="2"/>
        <path d="M24 30 Q28 24 32 30" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `;
  }

  function renderWarningSvg() {
    return `
      <svg viewBox="0 0 52 48" class="sn-warn-svg" aria-hidden="true">
        <path d="M26 4 L49 43 Q50 45 47 45 L5 45 Q2 45 3 43 Z" fill="#fde047" stroke="#1e293b" stroke-width="3" stroke-linejoin="round"/>
        <line x1="26" y1="17" x2="26" y2="30" stroke="#1e293b" stroke-width="4" stroke-linecap="round"/>
        <circle cx="26" cy="37" r="2.6" fill="#1e293b"/>
      </svg>
    `;
  }

  function renderMaterialCard(topicName, mat, diagnosticStat) {
    if (!mat) return "";

    const pageNum = mat.pageNum || 1;
    const subLower = (mat.subtest || "TWK").toLowerCase();
    const ribbonTitle = mat.ribbonTitle || mat.title;
    const secATitle = mat.sectionATitle || "A. Ringkasan Inti & Konsep Kunci";
    const secAIntro = mat.sectionAIntro || mat.ringkasan;
    const clipboards = (mat.clipboards && mat.clipboards.length)
      ? mat.clipboards
      : (mat.wajibHafal || []).slice(0, 3).map((w, idx) => ({
          title: `Poin Kunci ${idx + 1}`,
          icon: ["⭐", "📜", "🌱"][idx % 3],
          text: w
        }));

    const flowLabel = mat.flowLabel || "Contoh Penerapan:";
    const flowSteps = (mat.flowSteps && mat.flowSteps.length)
      ? mat.flowSteps
      : [
          { icon: "📌", label: "Konsep:", text: (mat.ringkasan || "").slice(0, 58) + "..." },
          { icon: "⚡", label: "Trik Cepat:", text: (mat.carcep || "").slice(0, 62) + "..." },
          { icon: "✅", label: "Target:", text: "Jawab akurat & hemat waktu!" }
        ];

    const secBTitle = mat.sectionBTitle || "B. Poin Wajib Hafal & Trik Cepat";
    const secBIntro = mat.sectionBIntro || mat.carcep || "";
    const secBSub = mat.sectionBSub || "Poin Hafalan Utama";
    const arrowPoints = (mat.arrowPoints && mat.arrowPoints.length)
      ? mat.arrowPoints
      : (mat.wajibHafal || []).map((pt, i) => {
          const ci = pt.indexOf(":");
          return {
            icon: ["🌍", "🎯", "⚙️", "💡"][i % 4],
            label: ci > 0 && ci < 32 ? pt.slice(0, ci) : `Poin ${i + 1}`,
            text: ci > 0 && ci < 32 ? pt.slice(ci + 1).trim() : pt
          };
        });

    const pentingText = mat.penting || mat.jebakan || "";

    const diagRibbon = diagnosticStat
      ? (diagnosticStat.status === "weak"
          ? `<span class="sn-diag-pill red">🔴 Prioritas Belajar (${diagnosticStat.truePct !== undefined ? diagnosticStat.truePct : diagnosticStat.pct}%)</span>`
          : diagnosticStat.status === "lucky"
            ? `<span class="sn-diag-pill orange">🟠 Benar tapi Nebak (${diagnosticStat.truePct}%)</span>`
            : diagnosticStat.status === "medium"
              ? `<span class="sn-diag-pill yellow">🟡 Perlu Diasah (${diagnosticStat.truePct !== undefined ? diagnosticStat.truePct : diagnosticStat.pct}%)</span>`
              : `<span class="sn-diag-pill green">🟢 Sudah Kuat (${diagnosticStat.truePct !== undefined ? diagnosticStat.truePct : diagnosticStat.pct}%)</span>`)
      : "";

    const clipColors = ["blue", "pink", "green"];
    const flowColors = ["yellow", "blue", "green"];
    const rowColors = ["purple", "pink", "green", "sky"];

    // 14 spiral binder rings down the left side
    const spiralRings = Array.from({ length: 14 }, () => `<span class="sn-coil-ring"></span>`).join("");

    return `
      <article class="sn-sheet sn-sub-${subLower}">
        <!-- LEFT SPIRAL COIL BINDER -->
        <div class="sn-spiral-rail" aria-hidden="true">${spiralRings}</div>

        <!-- NOTEBOOK INNER CONTENT -->
        <div class="sn-page-body">
          <!-- TOP HEADER ROW: EMBLEM + SMART NOTES PILLS + HAL. X + FLAG -->
          <div class="sn-top-bar">
            <div class="sn-top-left">
              ${renderSmartNotesLeftEmblem(mat.subtest)}
            </div>

            <div class="sn-top-center">
              <div class="sn-pills-row">
                <span class="sn-pill-brand">SMART NOTES CPNS 2027</span>
                <span class="sn-pill-sub sn-pill-${subLower}">SKD – ${escapeHtml(mat.subtest)}</span>
                ${diagRibbon}
              </div>

              <!-- CURVED LAVENDER RIBBON BANNER -->
              <div class="sn-ribbon-wrap">
                <span class="sn-sparkle left">✦</span>
                <h4 class="sn-ribbon-banner">${escapeHtml(ribbonTitle)}</h4>
                <span class="sn-sparkle right">✦</span>
              </div>
            </div>

            <div class="sn-top-right">
              <span class="sn-page-tag">Hal. ${pageNum}</span>
              ${renderSmartNotesRightDoodle(mat.subtest)}
            </div>
          </div>

          <!-- SECTION A: YELLOW HIGHLIGHTER PILL + INTRO + 3 CLIPBOARD CARDS -->
          <div class="sn-section-a">
            <div class="sn-sec-pill-row">
              <span class="sn-sec-pill">${escapeHtml(secATitle)}</span>
              <span class="sn-rays" aria-hidden="true">彡</span>
            </div>

            <div class="sn-intro-bubble">
              ${escapeHtml(secAIntro)}
            </div>

            <!-- 3 PASTEL CLIPBOARD CARDS (BLUE / PINK / GREEN) -->
            <div class="sn-clipboards-grid">
              ${clipboards.slice(0, 3).map((cb, idx) => `
                <div class="sn-clip-card clip-${clipColors[idx % 3]}">
                  <div class="sn-clip-top">${renderClipboardClipSvg()}</div>
                  <div class="sn-clip-title-pill">
                    <span class="sn-mini-rays">✨</span> ${escapeHtml(cb.title)}
                  </div>
                  <p class="sn-clip-text">${escapeHtml(cb.text)}</p>
                  <div class="sn-clip-corner-icon">${cb.icon || "⭐"}</div>
                </div>
              `).join("")}
            </div>

            <!-- CONTOH PENERAPAN / ALUR CEPAT FLOW STRIP -->
            <div class="sn-flow-wrap">
              <div class="sn-flow-tag">${escapeHtml(flowLabel)}</div>
              <div class="sn-flow-row">
                ${flowSteps.slice(0, 3).map((st, idx) => `
                  <div class="sn-flow-box flow-${flowColors[idx % 3]}">
                    <span class="sn-flow-ico">${st.icon || "📌"}</span>
                    <div class="sn-flow-txt">
                      <strong>${escapeHtml(st.label)}</strong>
                      <span>${escapeHtml(st.text)}</span>
                    </div>
                  </div>
                  ${idx < Math.min(flowSteps.length, 3) - 1 ? `<div class="sn-flow-arrow" aria-hidden="true">➜</div>` : ""}
                `).join("")}
              </div>
            </div>
          </div>

          <!-- PURPLE DOODLE DIVIDER -->
          <div class="sn-divider"></div>

          <!-- SECTION B: YELLOW HIGHLIGHTER PILL + BOOKS DOODLE + HORIZONTAL ARROW ROWS -->
          <div class="sn-section-b">
            <div class="sn-sec-pill-row center">
              <span class="sn-rays left" aria-hidden="true">彡</span>
              <span class="sn-sec-pill">${escapeHtml(secBTitle)}</span>
              <span class="sn-rays" aria-hidden="true">彡</span>
            </div>

            <div class="sn-secb-intro-row">
              <div class="sn-secb-art">${renderBooksStackSvg(mat.subtest)}</div>
              <div class="sn-secb-intro-text">
                <p>${escapeHtml(secBIntro)}</p>
                <div class="sn-sub-lavender-pill">${escapeHtml(secBSub)}</div>
              </div>
            </div>

            <!-- HORIZONTAL ARROW ROWS + GLOWING LIGHTBULB -->
            <div class="sn-arrow-area">
              <div class="sn-arrow-rows">
                ${arrowPoints.map((ap, idx) => `
                  <div class="sn-arrow-row row-${rowColors[idx % rowColors.length]}">
                    <span class="sn-row-ico">${ap.icon || "🌟"}</span>
                    <span class="sn-row-pill pill-${rowColors[idx % rowColors.length]}">${escapeHtml(ap.label)}</span>
                    <span class="sn-row-arrow" aria-hidden="true">➔</span>
                    <span class="sn-row-desc">${highlightCriticalWords(ap.text)}</span>
                  </div>
                `).join("")}
              </div>
              <div class="sn-bulb-wrap" title="Poin Wajib Hafal!">${renderLightbulbSvg()}</div>
            </div>
          </div>

          <!-- FULL WAJIB HAFAL & TRIK CEPAT (CARCEP) — TANPA INFORMASI YANG DIPOTONG! -->
          ${((mat.wajibHafal && mat.wajibHafal.length) || mat.carcep) ? `
            <div class="sn-hafal-full-box">
              ${(mat.wajibHafal && mat.wajibHafal.length) ? `
                <div class="sn-hafal-head">📌 Poin Wajib Hafal &amp; Penjelasan Mendalam:</div>
                <ul class="sn-hafal-ul">
                  ${mat.wajibHafal.map(pt => `<li>${highlightCriticalWords(pt)}</li>`).join("")}
                </ul>
              ` : ""}
              ${mat.carcep ? `
                <div class="sn-carcep-strip">
                  <strong>⚡ Trik Cepat (Carcep):</strong> ${highlightCriticalWords(mat.carcep)}
                </div>
              ` : ""}
            </div>
          ` : ""}

          <!-- BOTTOM DASHED PINK "PENTING!" WARNING BOX -->
          <div class="sn-penting-box">
            <div class="sn-penting-left">
              ${renderWarningSvg()}
              <strong>Penting!</strong>
            </div>
            <div class="sn-penting-sep"></div>
            <div class="sn-penting-text">
              ${highlightCriticalWords(pentingText)}
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function renderSingleCatTable(td) {
    if (!td || !Array.isArray(td.rows)) return "";
    const hasHeaders = Array.isArray(td.headers) && td.headers.length > 0;
    const compactCls = td.compact ? " compact-matrix" : "";
    return `
      <div class="cpns-cat-table-wrap${compactCls}">
        ${td.caption ? `<div class="cpns-cat-table-caption">${escapeHtml(td.caption)}</div>` : ""}
        <table class="cpns-cat-table">
          ${hasHeaders ? `
            <thead>
              <tr>${td.headers.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr>
            </thead>
          ` : ""}
          <tbody>
            ${td.rows.map(row => `
              <tr>${row.map(cell => {
                const cStr = String(cell);
                const isUnknown = cStr === "?" || cStr === "x" || cStr === "y" || cStr === "t" || cStr === "n";
                return `<td class="${isUnknown ? 'cell-unknown' : ''}">${escapeHtml(cStr)}</td>`;
              }).join("")}</tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderQuestionVisual(q) {
    if (!q) return "";
    let out = renderCpnsDiagram(q.diagramId, q.dynamicSpec);
    if (q.tableData) {
      out += `<div class="cpns-tables-stage">${renderSingleCatTable(q.tableData)}</div>`;
    } else if (Array.isArray(q.tables) && q.tables.length > 0) {
      out += `<div class="cpns-tables-stage multi">${q.tables.map(renderSingleCatTable).join("")}</div>`;
    }
    if (q.imageSrc) {
      out += `
        <div class="cpns-diagram-stage cpns-img-stage">
          <img src="${escapeHtml(q.imageSrc)}" alt="Ilustrasi Soal" class="cpns-question-img" loading="lazy" />
        </div>
      `;
    }
    return out;
  }

  function renderStatsSubTab() {
    const stats = getCumulativeMasterySummary();
    const totalTopicsTracked = stats.all.length;
    const masteredPct = totalTopicsTracked > 0 ? Math.round((stats.mastered.length / totalTopicsTracked) * 100) : 0;

    if (stats.totalAttempts === 0) {
      return `
        <div class="cpns-surface-card cpns-stats-empty">
          <div style="font-size: 2.8rem; margin-bottom: 8px;">📊</div>
          <h3 class="cpns-surface-title">Statistik Pencapaian &amp; Detektor "Benar tapi Asal Pilih"</h3>
          <p class="cpns-surface-sub" style="max-width: 560px; margin: 8px auto 16px;">
            Selesaikan minimal 1 sesi Tryout (Full CAT, Mini 30 Soal, atau Per Subtes) untuk memetakan secara otomatis:
            <strong>mana materi yang WAJIB dipelajari lagi</strong>, <strong>mana yang benar tapi masih nebak/ragu</strong>, dan <strong>mana yang sudah dikuasai</strong>!
          </p>
          <button type="button" class="cpns-btn-start full" onclick="cpnsSetHubTab('tryout')" style="max-width: 280px; margin: 0 auto;">
            📝 Mulai Tryout Pertamamu ▶
          </button>
        </div>
      `;
    }

    const needCount = stats.needStudy.length;
    const luckyCount = stats.luckyWatch.length;
    const masterCount = stats.mastered.length;

    const renderTopicActionCard = (t, zoneType) => {
      const badgeTxt = zoneType === "lucky"
        ? `🟠 Benar Nebak (${t.luckyRight}×)`
        : (zoneType === "need" ? `🔴 Wajib Belajar` : `🟢 Sudah Kuat`);
      const safeTopic = escapeHtml(t.topic).replace(/'/g, "\\'");
      return `
        <div class="cpns-stat-topic-card zone-${zoneType}">
          <div class="stc-head">
            <div class="stc-title-wrap">
              <span class="cpns-q-sub-badge ${t.subtest.toLowerCase()}">${t.subtest}</span>
              <strong>${escapeHtml(t.topic)}</strong>
            </div>
            <span class="stc-zone-pill ${zoneType}">${badgeTxt}</span>
          </div>
          <div class="stc-metrics">
            <span>Skor Mentah: <strong>${t.rawPct}%</strong></span>
            <span>Penguasaan Sejati: <strong>${t.truePct}%</strong></span>
            <span>✅ Paham: <strong>${t.confidentRight || 0}</strong></span>
            <span>🎲 Nebak: <strong>${t.luckyRight || 0}</strong></span>
            <span>❌ Salah: <strong>${t.wrong || 0}</strong></span>
          </div>
          <div class="stc-bar-track">
            <div class="stc-bar-raw" style="width: ${t.rawPct}%;" title="Skor Mentah ${t.rawPct}%"></div>
            <div class="stc-bar-true ${zoneType}" style="width: ${t.truePct}%;" title="Penguasaan Sejati ${t.truePct}%"></div>
          </div>
          ${zoneType === "lucky" ? `
            <p class="stc-warn-note">⚠️ Jangan terkecoh skor mentah ${t.rawPct}%! Ada <strong>${t.luckyRight} soal</strong> yang benar tapi ditandai nebak/ragu/belum paham.</p>
          ` : ""}
          <div class="stc-actions">
            <button type="button" class="cpns-mini-act-btn ai" onclick="if(window.cpnsOpenAiClinic) cpnsOpenAiClinic('${safeTopic}', 'formulas')">🧠 Bedah AI &amp; Rumus</button>
            <button type="button" class="cpns-mini-act-btn notes" onclick="cpnsOpenSmartNoteForTopic('${safeTopic}')">📓 Smart Notes</button>
            <button type="button" class="cpns-mini-act-btn drill" onclick="cpnsLaunchTopicDrill('${safeTopic}')">
              ${zoneType === "lucky" ? "🎯 Uji Ulang Biar Paham" : (zoneType === "need" ? "🚀 Latih Topik Ini" : "⚡ Pertajam")}
            </button>
          </div>
        </div>
      `;
    };

    return `
      <!-- HERO RINGKASAN PENCAPAIAN KUMULATIF (ANTI-NEBAK!) -->
      <div class="cpns-surface-card cpns-stats-hero">
        <div class="cpns-stats-hero-top">
          <div>
            <span class="cpns-hero-pill">📊 PENGUASAAN SEJATI • ANTI-NEBAK</span>
            <h3 class="cpns-surface-title" style="margin-top: 6px;">Peta Pencapaian Belajarmu (${totalTopicsTracked} Materi Terukur)</h3>
            <p class="cpns-surface-sub">
              Membedakan <strong>Benar karena Paham (100%)</strong> vs <strong>Benar karena Asal Pilih/Ragu (35%)</strong> agar kamu tahu persis materi mana yang masih wajib diulang!
            </p>
          </div>
          <div class="cpns-stats-hero-btns">
            ${(needCount + luckyCount) > 0 ? `
              <button type="button" class="cpns-btn-launch-adaptive compact" onclick="cpnsLaunchTopicDrill('__ALL_WEAK_AND_LUCKY__')">
                🚀 Latih ${needCount + luckyCount} Materi Lemah &amp; Nebak!
              </button>
            ` : ""}
            <button type="button" class="cpns-nav-btn" onclick="cpnsResetMasteryStats()" title="Reset Statistik Kumulatif">🗑️ Reset</button>
          </div>
        </div>

        <div class="cpns-stats-kpi-grid">
          <div class="cpns-kpi-card">
            <span class="kpi-lbl">📝 Total Soal Dikerjakan</span>
            <strong class="kpi-val">${stats.totalAttempts}</strong>
            <small>${totalTopicsTracked} sub-materi terpetakan</small>
          </div>
          <div class="cpns-kpi-card ok">
            <span class="kpi-lbl">✅ Benar &amp; Paham</span>
            <strong class="kpi-val">${stats.totalConfident}</strong>
            <small>Penguasaan sejati: <strong>${stats.truePct}%</strong></small>
          </div>
          <div class="cpns-kpi-card lucky">
            <span class="kpi-lbl">🎲 Benar tapi Nebak/Ragu</span>
            <strong class="kpi-val">${stats.totalLucky}</strong>
            <small>Skor mentah ${stats.rawPct}% (selisih ${Math.max(0, stats.rawPct - stats.truePct)}%)</small>
          </div>
          <div class="cpns-kpi-card bad">
            <span class="kpi-lbl">❌ Salah / Kurang Tepat</span>
            <strong class="kpi-val">${stats.totalWrong}</strong>
            <small>${masterCount}/${totalTopicsTracked} topik sudah aman (${masteredPct}%)</small>
          </div>
        </div>
      </div>

      <!-- ZONA 1: ORANYE — WASPADA BENAR TAPI ASAL PILIH / BELUM PAHAM -->
      ${luckyCount > 0 ? `
        <div class="cpns-surface-card cpns-zone-section zone-lucky">
          <div class="cpns-zone-sec-head">
            <div>
              <h3>🟠 Waspada: Benar tapi Masih Asal Pilih / Ragu (${luckyCount} Materi)</h3>
              <p>Nilaimu tampak bagus di materi ini, tetapi terdeteksi ada jawaban benar yang asal pilih/ragu. Wajib uji ulang biar benar-benar paham!</p>
            </div>
          </div>
          <div class="cpns-stat-topics-grid">
            ${stats.luckyWatch.map(t => renderTopicActionCard(t, "lucky")).join("")}
          </div>
        </div>
      ` : ""}

      <!-- ZONA 2: MERAH — WAJIB DIPELAJARI LAGI -->
      <div class="cpns-surface-card cpns-zone-section zone-need">
        <div class="cpns-zone-sec-head">
          <div>
            <h3>🔴 Wajib Dipelajari Lagi (${needCount} Materi)</h3>
            <p>Penguasaan sejati masih di bawah 80%. Baca Smart Notes lalu klik "Latih Topik Ini" untuk naik level!</p>
          </div>
        </div>
        ${needCount === 0 ? `
          <div class="cpns-zone-empty-ok">🎉 Keren! Tidak ada materi di zona merah saat ini.</div>
        ` : `
          <div class="cpns-stat-topics-grid">
            ${stats.needStudy.map(t => renderTopicActionCard(t, "need")).join("")}
          </div>
        `}
      </div>

      <!-- ZONA 3: HIJAU — SUDAH KUAT (TIDAK PERLU DIPELAJARI DULU!) -->
      <div class="cpns-surface-card cpns-zone-section zone-master">
        <div class="cpns-zone-sec-head">
          <div>
            <h3>🟢 Sudah Kuat — Tidak Perlu Dipelajari Dulu (${masterCount} Materi)</h3>
            <p>Penguasaan sejati ≥ 80% TANPA tebak-tebakan! Hemat waktumu dan fokuslah pada zona merah &amp; oranye di atas.</p>
          </div>
        </div>
        ${masterCount === 0 ? `
          <div class="cpns-zone-empty-muted">Belum ada materi yang mencapai ≥ 80% Penguasaan Sejati tanpa nebak. Terus berlatih!</div>
        ` : `
          <div class="cpns-mastered-chips-grid">
            ${stats.mastered.map(t => `
              <div class="cpns-mastered-chip">
                <span class="cpns-q-sub-badge ${t.subtest.toLowerCase()}">${t.subtest}</span>
                <div class="mc-info">
                  <strong>${escapeHtml(t.topic)}</strong>
                  <small>Penguasaan Sejati ${t.truePct}% • ${t.confidentRight}/${t.attempts} paham</small>
                </div>
                <span class="mc-check">✅</span>
              </div>
            `).join("")}
          </div>
        `}
      </div>
    `;
  }

  // ===================================================================
  // VIEW 1: DASHBOARD HUB CPNS (APP SUB-TABS — TANPA SCROLL PANJANG!)
  // ===================================================================
  function renderHubView() {
    const packages = window.CPNS_PACKAGES || [];
    const bank = window.CPNS_QUESTION_BANK || [];
    const history = cpnsState.history || [];
    const masterySum = getCumulativeMasterySummary();
    const formasi = getActiveFormasi();
    const miniMin = Math.round(28 * formasi.scaleFactor);
    const activeHub = cpnsState.hubTab || "tryout";

    const hasVip = typeof window.kodiHasVipAccess === "function" ? window.kodiHasVipAccess() : true;
    const canDownloadPdf = typeof window.kodiCanDownloadPdf === "function" ? window.kodiCanDownloadPdf() : hasVip;
    const payCfg = typeof window.kodiGetPaymentSummary === "function" ? window.kodiGetPaymentSummary() : { vipPrice: 29000, pdfSinglePrice: 10000, smartNotesPdfPrice: 15000 };
    const totalNotesCount = Object.keys(window.CPNS_STUDY_MATERIALS || {}).length;
    const fmtRp = n => "Rp" + (Number(n) || 0).toLocaleString("id-ID");

    return `
      <!-- AKUN PRIVAT & KODE VOUCHER VIP BAR -->
      ${typeof window.renderCpnsAccountBar === "function" ? window.renderCpnsAccountBar() : ""}

      <!-- COMPACT APP-STYLE CPNS HEADER STRIP -->
      <div class="cpns-app-top-card">
        <div class="cpns-app-top-row">
          <div class="cpns-app-title-block">
            <span class="cpns-hero-pill">🏛️ CAT BKN • KEPMENPAN-RB 674/2026</span>
            <h2 class="cpns-calligraphy-title compact">✨ Studio SKD CPNS 2026/2027 ✨</h2>
            <p class="cpns-app-subline">
              <strong>${bank.length} Soal HOTS</strong> • Aktif: <strong>${escapeHtml(formasi.shortLabel)}</strong> • 🔒 Kunci dibuka setelah dinilai
            </p>
          </div>
          ${renderFontBar()}
        </div>

        <!-- 6 APP SUB-TABS (KLIK LANGSUNG GANTI HALAMAN, ZERO SCROLL!) -->
        <div class="cpns-subtabs-bar" role="tablist">
          <button type="button" class="cpns-subtab-btn ${activeHub === 'tryout' ? 'active' : ''}" onclick="cpnsSetHubTab('tryout')">
            📝 Paket Tryout (${packages.length})
          </button>
          <button type="button" class="cpns-subtab-btn clinic-pill ${activeHub === 'clinic' ? 'active' : ''}" onclick="cpnsSetHubTab('clinic')">
            🧠 Klinik AI &amp; Rumus Cepat
          </button>
          <button type="button" class="cpns-subtab-btn ${activeHub === 'stats' ? 'active' : ''}" onclick="cpnsSetHubTab('stats')">
            📊 Statistik &amp; Peta Belajar${masterySum.totalLucky > 0 ? ` (🎲${masterySum.totalLucky})` : (masterySum.all.length > 0 ? ` (${masterySum.truePct}%)` : '')}
          </button>
          <button type="button" class="cpns-subtab-btn" onclick="cpnsGoView('materials')">
            📓 Smart Notes (${Object.keys(window.CPNS_STUDY_MATERIALS || {}).length} Hal)
          </button>
          <button type="button" class="cpns-subtab-btn ${activeHub === 'formasi' ? 'active' : ''}" onclick="cpnsSetHubTab('formasi')">
            ⚙️ Formasi (${formasi.durationFullMin}m)
          </button>
          <button type="button" class="cpns-subtab-btn ${activeHub === 'history' ? 'active' : ''}" onclick="cpnsSetHubTab('history')">
            📈 Riwayat (${history.length})
          </button>
          ${cpnsState.lastResult ? `
            <button type="button" class="cpns-subtab-btn highlight" onclick="cpnsGoView('result')">
              🏆 Rapor Terakhir
            </button>
          ` : ""}
        </div>
      </div>

      ${activeHub === "clinic"
        ? (typeof window.renderCpnsAiClinicTab === "function" ? window.renderCpnsAiClinicTab(masterySum) : "")
        : activeHub === "stats" ? renderStatsSubTab() : activeHub === "tryout" ? `
        <!-- PASSING GRADE & QUICK SMART NOTES PDF STRIP -->
        <div class="cpns-pg-mini-bar">
          <span>🇮🇩 TWK: <strong>${formasi.ruleType === "per-subtest" ? "PG ≥ 65" : "Maks 150"}</strong></span>
          <span>🧠 TIU: <strong>${formasi.pgTIU > 0 ? `PG ≥ ${formasi.pgTIU}` : "Kompetitif"}</strong></span>
          <span>🤝 TKP: <strong>${formasi.ruleType === "per-subtest" ? "PG ≥ 166" : "Maks 225"}</strong></span>
          <span>⏱️ Durasi: <strong>${formasi.durationFullMin} Menit</strong></span>
          ${canDownloadPdf ? `
            <a class="cpns-sn-pdf-pill" href="downloads/cpns/Ringkasan_Materi_Smart_Notes_CPNS_2026_2027.pdf" download>
              📥 PDF Ringkasan (${totalNotesCount} Hal)
            </a>
          ` : `
            <button type="button" class="cpns-sn-pdf-pill vip-lock" onclick="if(window.kodiOpenPaymentForPdf) kodiOpenPaymentForPdf('Master PDF Smart Notes (${totalNotesCount} Hal Utuh)', ${Number(payCfg.smartNotesPdfPrice || 15000)})">
              📥 PDF Ringkasan ${totalNotesCount} Hal (${fmtRp(payCfg.smartNotesPdfPrice || 15000)} / VIP)
            </button>
          `}
          <button type="button" class="cpns-mini-link-btn" onclick="cpnsSetHubTab('formasi')">Ganti Formasi ▸</button>
        </div>

        <div class="cpns-packages-grid">
          ${packages.map(pkg => {
            const isFull110 = pkg.id !== "paket-jadasn";
            const fullDur = isFull110 ? formasi.durationFullMin : Math.round(25 * formasi.scaleFactor);
            const canOpen = typeof window.kodiCanAccessPackage === "function" ? window.kodiCanAccessPackage(pkg.id) : true;
            const isFreePkg = ["paket-28", "paket-jadasn"].includes(pkg.id);
            const accessBadge = canOpen
              ? (isFreePkg ? `<span class="cpns-access-tag free">🆓 LATIHAN GRATIS</span>` : `<span class="cpns-access-tag vip-open">👑 VIP TERBUKA</span>`)
              : `<span class="cpns-access-tag vip-locked">🔒 KHUSUS VIP</span>`;
            const safePkgTitle = escapeHtml(pkg.title).replace(/'/g, "\\'");
            return `
              <div class="cpns-package-card ${canOpen ? '' : 'is-vip-locked'}">
                <div class="cpns-pkg-head" style="background: ${pkg.color || 'linear-gradient(135deg, #2563eb, #7c3aed)'};">
                  <div class="cpns-pkg-icon">${pkg.icon || '🏛️'}</div>
                  <div class="cpns-pkg-meta">
                    <div class="cpns-pkg-badge-row">
                      <span class="cpns-pkg-badge">${pkg.badge}</span>
                      ${accessBadge}
                    </div>
                    <h4>${escapeHtml(pkg.title)}</h4>
                    <p>${escapeHtml(pkg.subtitle)}</p>
                  </div>
                </div>
                <div class="cpns-pkg-body">
                  <div class="cpns-pkg-specs">
                    <span>⏱️ ${fullDur} Mnt Realtime</span>
                    <span>🎯 ${formasi.ruleType === "per-subtest" ? `PG: ${pkg.passingGrade.TWK}/${pkg.passingGrade.TIU}/${pkg.passingGrade.TKP}` : (formasi.pgTotal ? `SKD ≥ ${formasi.pgTotal} • TIU ≥ ${formasi.pgTIU}` : "Kompetitif")}</span>
                    <span>🔒 Tanpa Kunci</span>
                  </div>

                  ${canOpen ? `
                    <div class="cpns-pkg-primary-btns">
                      <button type="button" class="cpns-btn-start full" onclick="cpnsStartPackage('${pkg.id}', 'full')">
                        🏛️ ${isFull110 ? `Full CAT (110 Soal • ${fullDur}m)` : `Mulai Tryout (25 Soal • ${fullDur}m)`}
                      </button>
                      ${isFull110 ? `
                        <button type="button" class="cpns-btn-start mini" onclick="cpnsStartPackage('${pkg.id}', 'mini')">
                          ⚡ Mini (30 Soal • ${miniMin}m)
                        </button>
                      ` : ""}
                    </div>

                    ${isFull110 ? `
                      <div class="cpns-subtest-quick-row">
                        <span class="sub-quick-label">Per subtes:</span>
                        <button type="button" class="cpns-sub-pill twk" onclick="cpnsStartPackage('${pkg.id}', 'TWK')">🇮🇩 TWK (30)</button>
                        <button type="button" class="cpns-sub-pill tiu" onclick="cpnsStartPackage('${pkg.id}', 'TIU')">🧠 TIU (35)</button>
                        <button type="button" class="cpns-sub-pill tkp" onclick="cpnsStartPackage('${pkg.id}', 'TKP')">🤝 TKP (45)</button>
                      </div>
                    ` : ""}

                    ${pkg.pdfFile ? (canDownloadPdf ? `
                      <a class="cpns-pdf-dl-btn" href="${escapeHtml(pkg.pdfFile)}" download>
                        <span class="cpns-pdf-dl-ico">📥</span>
                        <span class="cpns-pdf-dl-txt">
                          <strong>Download PDF Paket Ini</strong>
                          <small>Soal &amp; Pilihan A–E dulu ➔ Pembahasan Lengkap di Belakang</small>
                        </span>
                        <span class="cpns-pdf-dl-tag">PDF</span>
                      </a>
                    ` : `
                      <button type="button" class="cpns-pdf-dl-btn vip-pay-gate" onclick="if(window.kodiOpenPaymentForPdf) kodiOpenPaymentForPdf('PDF ${safePkgTitle}', ${Number(payCfg.pdfSinglePrice || 10000)})">
                        <span class="cpns-pdf-dl-ico">📥</span>
                        <span class="cpns-pdf-dl-txt">
                          <strong>Download PDF Paket Ini</strong>
                          <small>Buka lewat VIP All-In ${fmtRp(payCfg.vipPrice || 29000)} (${packages.length + 1} PDF) / Eceran ${fmtRp(payCfg.pdfSinglePrice || 10000)} / Voucher</small>
                        </span>
                        <span class="cpns-pdf-dl-tag gold">🔒 PDF</span>
                      </button>
                    `) : ""}
                  ` : `
                    <div class="cpns-vip-lock-box">
                      <p>👑 Paket 110 Soal CAT + PDF Pembahasan Rumus Cepat ini khusus <strong>VIP</strong>. Buka SEMUA ${packages.length} Paket &amp; ${packages.length + 1} PDF hanya <strong>${fmtRp(payCfg.vipPrice || 29000)}</strong> (sekali bayar) atau pakai Kode Voucher!</p>
                      <div class="cpns-vip-lock-btns">
                        <button type="button" class="cpns-btn-buy-vip" onclick="if(window.kodiOpenPaymentForPdf) kodiOpenPaymentForPdf('${safePkgTitle}', ${Number(payCfg.pdfSinglePrice || 10000)})">
                          💳 Beli VIP (${fmtRp(payCfg.vipPrice || 29000)}) / PDF (${fmtRp(payCfg.pdfSinglePrice || 10000)})
                        </button>
                        <button type="button" class="cpns-btn-unlock-vip" onclick="if(window.openKodiAuthModal) openKodiAuthModal('voucher')">
                          🎟️ Punya Kode Voucher Gratis? Tukar di Sini
                        </button>
                      </div>
                    </div>
                  `}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : activeHub === "formasi" ? `
        <!-- FORMASI & ATURAN KEPMENPAN-RB 674/2026 SUB-PAGE -->
        <div class="cpns-surface-card">
          <h3 class="cpns-surface-title">📜 Pilih Formasi / Jenis Kebutuhan (KepmenPAN-RB No. 674/2026)</h3>
          <p class="cpns-surface-sub">Timer realtime (100 menit / 130 menit) &amp; Nilai Ambang Batas otomatis menyesuaikan pilihanmu di bawah:</p>
          <div class="cpns-formasi-pills">
            ${Object.values(CPNS_FORMASI_RULES).map(f => `
              <button type="button"
                      class="cpns-formasi-pill ${cpnsState.formasiKey === f.key ? 'active' : ''}"
                      onclick="cpnsSetFormasi('${f.key}')">
                ${f.icon} ${escapeHtml(f.shortLabel)}
              </button>
            `).join("")}
          </div>
          <div class="cpns-formasi-active-note">
            ✅ <strong>Aktif: ${escapeHtml(formasi.label)}</strong> — ${escapeHtml(formasi.summary)}
          </div>

          <div class="cpns-reg-grid" style="margin-top: 16px;">
            <div class="cpns-reg-box">
              <strong>⏱️ Durasi Waktu SKD (Lampiran I Huruf F.2)</strong>
              <ul>
                <li><strong>100 Menit (01:40:00)</strong> untuk Umum, Cum Laude, Diaspora, Disabilitas Non-Netra, Putra/Putri Papua, &amp; Olahragawan.</li>
                <li><strong>130 Menit (02:10:00)</strong> khusus pelamar <strong>Disabilitas Sensorik Netra</strong>.</li>
              </ul>
            </div>
            <div class="cpns-reg-box">
              <strong>📝 Jumlah Soal &amp; Pembobotan (110 Soal • Maks 550)</strong>
              <ul>
                <li><strong>TWK (30 soal):</strong> Benar = 5, Salah/Kosong = 0 (Maks 150).</li>
                <li><strong>TIU (35 soal):</strong> Benar = 5, Salah/Kosong = 0 (Maks 175).</li>
                <li><strong>TKP (45 soal):</strong> Skala 1 s.d. 5, Kosong = 0 (Maks 225).</li>
              </ul>
            </div>
            <div class="cpns-reg-box">
              <strong>🎯 Nilai Ambang Batas SKD (Lampiran II)</strong>
              <ul>
                <li><strong>Umum:</strong> TWK ≥ 65, TIU ≥ 80, TKP ≥ 166.</li>
                <li><strong>Cum Laude &amp; Diaspora:</strong> Kumulatif ≥ 311 &amp; TIU ≥ 85.</li>
                <li><strong>Disabilitas &amp; Papua:</strong> Kumulatif ≥ 286 &amp; TIU ≥ 60.</li>
                <li><strong>Olahragawan:</strong> Kompetitif antar pelamar kebutuhan khusus.</li>
              </ul>
            </div>
            <div class="cpns-reg-box">
              <strong>📌 Ketentuan SKB (Lampiran I Huruf G)</strong>
              <ul>
                <li>Durasi SKB CAT BKN: <strong>90 Menit</strong> (Umum) atau <strong>120 Menit</strong> (Disabilitas Netra).</li>
                <li>Jumlah soal: <strong>80 soal</strong> (dominan hitung) atau <strong>100 soal</strong> (non-hitung).</li>
              </ul>
            </div>
          </div>

          <div style="margin-top: 16px; text-align: right;">
            <button type="button" class="cpns-btn-start full" onclick="cpnsSetHubTab('tryout')" style="max-width: 280px;">
              📝 Lanjut Pilih Paket Tryout ▶
            </button>
          </div>
        </div>
      ` : `
        <!-- RIWAYAT NILAI SUB-PAGE -->
        <div class="cpns-history-card">
          <div class="cpns-history-head">
            <h3>📈 Jejak Perkembangan Skormu (${history.length} Sesi Selesai)</h3>
            <span class="cpns-hist-badge">Tersimpan Otomatis</span>
          </div>
          ${history.length === 0 ? `
            <div class="cpns-empty-state">
              <div style="font-size: 2.5rem; margin-bottom: 8px;">🎯</div>
              <p>Belum ada sesi tryout yang diselesaikan. Yuk mulai Tryout pertamamu sekarang!</p>
              <button type="button" class="cpns-btn-start full" onclick="cpnsSetHubTab('tryout')" style="max-width: 260px; margin: 10px auto 0;">
                📝 Pilih Paket Tryout
              </button>
            </div>
          ` : `
            <div class="cpns-history-list">
              ${history.slice().reverse().slice(0, 15).map(h => `
                <div class="cpns-hist-row">
                  <div class="cpns-hist-info">
                    <strong>${escapeHtml(h.title)}</strong>
                    <small>${escapeHtml(h.subtitle)} • ${new Date(h.timestamp).toLocaleString("id-ID")}</small>
                  </div>
                  <div class="cpns-hist-scores">
                    <span class="cpns-mini-score">TWK: ${h.twk}</span>
                    <span class="cpns-mini-score">TIU: ${h.tiu}</span>
                    <span class="cpns-mini-score">TKP: ${h.tkp}</span>
                    <span class="cpns-total-pill ${h.overallPassed ? 'pass' : 'fail'}">
                      ${h.totalScore}/${h.totalMax} (${h.totalPct}%) ${h.overallPassed ? '✅ LULUS PG' : '🔥 LATIH LAGI'}
                    </span>
                  </div>
                </div>
              `).join("")}
            </div>
          `}
        </div>
      `}
    `;
  }

  // ===================================================================
  // VIEW 2: RUANG UJIAN CAT BKN (MOBILE-FIRST APP + SLIDE-OVER PETA SOAL!)
  // ===================================================================
  function renderExamView() {
    const ex = cpnsState.activeExam;
    if (!ex) return renderHubView();

    const q = ex.questions[ex.currentIndex];
    const total = ex.questions.length;
    const answeredCount = Object.keys(ex.answers).length;
    const unansweredCount = total - answeredCount;
    const currentAns = ex.answers[q.id] || null;
    const isFlagged = !!ex.flagged[q.id];
    const isGuessed = !!(ex.guessed && ex.guessed[q.id]);
    const pctLeft = ex.durationSec > 0 ? Math.max(0, Math.min(100, (ex.remainingSec / ex.durationSec) * 100)) : 0;
    const elapsedSec = Math.max(0, ex.durationSec - ex.remainingSec);
    const targetSecPerQ = Math.round(ex.durationSec / Math.max(1, total));
    const paceSec = answeredCount > 0 ? Math.round(elapsedSec / answeredCount) : 0;

    const subColors = { TWK: "twk", TIU: "tiu", TKP: "tkp" };
    const subCls = subColors[q.subtest] || "twk";

    const filteredIndices = ex.questions
      .map((item, idx) => ({ item, idx }))
      .filter(x => ex.navFilter === "ALL" || x.item.subtest === ex.navFilter);

    return `
      <!-- COMPACT STICKY REALTIME CAT TIMER BAR (PAS UNTUK HP, TABLET & PC!) -->
      <div class="cpns-exam-topbar compact-cat">
        <div class="cpns-exam-topbar-main">
          <div class="cpns-exam-left-compact">
            <button type="button" class="cpns-btn-exit" onclick="cpnsExitExam()" title="Keluar ke Hub CPNS">✕</button>
            <div class="cpns-rt-timer-box compact">
              <div class="cpns-rt-digits-row">
                <span id="cpns-timer-status-badge" class="cpns-rt-badge ${ex.isPaused ? 'paused' : (ex.remainingSec <= 300 ? 'urgent' : (ex.remainingSec <= 900 ? 'warn' : 'live'))}">
                  ${ex.isPaused ? "⏸️" : "● LIVE"}
                </span>
                <strong id="cpns-timer-clock" class="${ex.remainingSec <= 300 ? 'cpns-timer-urgent' : (ex.remainingSec <= 900 ? 'cpns-timer-warn' : '')}">${formatTimeHMS(ex.remainingSec)}</strong>
                <button type="button" class="cpns-pause-btn" onclick="cpnsTogglePause()" title="Jeda sementara">${ex.isPaused ? "▶" : "⏸"}</button>
              </div>
            </div>
          </div>

          <div class="cpns-exam-controls-right">
            <button type="button" class="cpns-map-toggle-btn" onclick="cpnsToggleExamNav()" title="Buka Peta Nomor Soal">
              🗺️ Peta <strong>${answeredCount}/${total}</strong>
            </button>
            <button type="button" class="cpns-btn-finish" onclick="cpnsOpenConfirmFinish()">
              ✅ Selesai
            </button>
          </div>
        </div>

        <div class="cpns-rt-bar-track">
          <div id="cpns-timer-bar-fill" class="cpns-rt-bar-fill ${ex.remainingSec <= 300 ? 'urgent' : (ex.remainingSec <= 900 ? 'warn' : '')}" style="width: ${pctLeft.toFixed(2)}%;"></div>
        </div>
        <div class="cpns-rt-telemetry">
          <span>📜 <strong>${escapeHtml(ex.formasiLabel || "Umum")}</strong></span>
          <span>🕒 <strong id="cpns-timer-wib">${formatLocalClock()}</strong></span>
          <span>⏳ <strong id="cpns-timer-elapsed">${formatTime(elapsedSec)}</strong></span>
          <span>⚡ <strong id="cpns-timer-pace">${answeredCount > 0 ? `${paceSec} dtk/soal` : "0 dtk/soal"}</strong> (Target ≤${targetSecPerQ}d)</span>
        </div>
      </div>

      ${ex.isPaused ? `
        <div class="cpns-paused-banner">
          <span>⏸️ <strong>Timer Dijeda</strong> (CAT BKN asli tidak dapat dijeda).</span>
          <button type="button" class="cpns-nav-btn primary" onclick="cpnsTogglePause()">▶️ Lanjutkan</button>
        </div>
      ` : ""}

      <!-- CLEAN FULL-FOCUS QUESTION CARD (NO SIDEBAR CLUTTER ON SCREEN!) -->
      <div class="cpns-exam-focus-stage">
        <div class="cpns-question-card">
          <div class="cpns-q-meta-bar">
            <span class="cpns-q-num-pill">Soal ${ex.currentIndex + 1} / ${total}</span>
            <span class="cpns-q-sub-badge ${subCls}">${q.subtest}</span>
            <span class="cpns-q-topic-badge">📌 ${escapeHtml(q.topic)}</span>
            ${q.isDynamic ? `<span class="cpns-q-dyn-badge">✨ Soal Baru Realtime</span>` : ""}
          </div>

          <div class="cpns-q-stem">
            ${escapeHtml(q.question)}
          </div>

          ${renderQuestionVisual(q)}

          <!-- OPTIONS A - E (BESAR, NYAMAN DI HP & PC, KONTRAS TINGGI!) -->
          <div class="cpns-options-list ${q.optionImages ? 'has-opt-images' : ''}">
            ${q.options.map((optText, oi) => {
              const letter = LETTERS[oi];
              const isChosen = currentAns === letter;
              const optImg = q.optionImages && q.optionImages[oi];
              return `
                <button type="button"
                        class="cpns-option-btn ${isChosen ? 'selected' : ''} ${optImg ? 'with-opt-img' : ''}"
                        onclick="cpnsSelectOption('${letter}')">
                  <span class="cpns-opt-letter">${letter}</span>
                  ${optImg ? `
                    <span class="cpns-opt-img-wrap">
                      <img src="${escapeHtml(optImg)}" alt="Pilihan ${letter}" class="cpns-opt-img" loading="lazy" />
                    </span>
                  ` : `
                    <span class="cpns-opt-text">${escapeHtml(optText)}</span>
                  `}
                  ${isChosen ? `<span class="cpns-opt-chosen-dot">✓</span>` : ""}
                </button>
              `;
            }).join("")}
          </div>

          <!-- ANTI-ASAL-PILIH CONFIDENCE STRIP (1-TAP HONESTY CHECK!) -->
          ${currentAns ? `
            <div class="cpns-confidence-strip ${isGuessed ? 'is-guess' : 'is-sure'}">
              <span class="conf-label">🧠 Kejujuran Pemahaman:</span>
              <div class="conf-chips">
                <button type="button" class="conf-chip sure ${!isGuessed ? 'active' : ''}" onclick="cpnsToggleGuess(false)">
                  💡 Yakin Paham
                </button>
                <button type="button" class="conf-chip guess ${isGuessed ? 'active' : ''}" onclick="cpnsToggleGuess(true)">
                  🎲 Asal Tebak / Belum Paham
                </button>
              </div>
              <small class="conf-hint">${isGuessed ? 'Ditandai! Jika jawaban ini kebetulan benar, tetap masuk materi yang perlu diuji ulang.' : 'Klik "Asal Tebak" jika kamu memilih tanpa yakin paham konsepnya.'}</small>
            </div>
          ` : ""}
        </div>
      </div>

      <!-- STICKY THUMB-FRIENDLY EXAM FOOTER BAR -->
      <div class="cpns-exam-dock-footer">
        <button type="button" class="cpns-nav-btn" onclick="cpnsJumpTo(${ex.currentIndex - 1})" ${ex.currentIndex === 0 ? 'disabled' : ''}>
          ◀ Prev
        </button>

        <button type="button" class="cpns-flag-btn ${isFlagged ? 'active' : ''}" onclick="cpnsToggleFlag()" title="Tandai Ragu-Ragu">
          🚩 Ragu
        </button>

        <button type="button" class="cpns-guess-dock-btn ${isGuessed ? 'active' : ''}" onclick="cpnsToggleGuess()" title="Tandai Asal Pilih / Belum Paham">
          🎲 ${isGuessed ? 'Nebak!' : 'Tebak'}
        </button>

        <button type="button" class="cpns-nav-btn" onclick="cpnsToggleExamNav()">
          🗺️ ${ex.currentIndex + 1}/${total}
        </button>

        ${ex.currentIndex < total - 1 ? `
          <button type="button" class="cpns-nav-btn primary" onclick="cpnsJumpTo(${ex.currentIndex + 1})">
            Next ▶
          </button>
        ` : `
          <button type="button" class="cpns-nav-btn finish" onclick="cpnsOpenConfirmFinish()">
            ✅ Nilai!
          </button>
        `}
      </div>

      <!-- SLIDE-OVER PETA NOMOR SOAL DRAWER (TERSEMBUNYI SAAT MENGERJAKAN, KLIK 🗺️ PETA UNTUK BUKA!) -->
      ${cpnsState.navDrawerOpen ? `
        <div class="cpns-nav-drawer-backdrop" onclick="cpnsToggleExamNav(false)"></div>
        <aside class="cpns-nav-drawer-sheet">
          <div class="cpns-nav-drawer-head">
            <h4>🗺️ Peta Nomor Soal (${answeredCount}/${total})</h4>
            <button type="button" class="drawer-close-btn" onclick="cpnsToggleExamNav(false)">✕</button>
          </div>
          <div class="cpns-nav-filter-row">
            ${["ALL", "TWK", "TIU", "TKP"].map(sf => `
              <button type="button" class="cpns-nav-filter-btn ${ex.navFilter === sf ? 'active' : ''}" onclick="cpnsSetNavFilter('${sf}')">
                ${sf === "ALL" ? "Semua" : sf}
              </button>
            `).join("")}
          </div>
          <div class="cpns-nav-grid drawer-grid">
            ${filteredIndices.map(({ item, idx }) => {
              const isCurr = idx === ex.currentIndex;
              const isAns = !!ex.answers[item.id];
              const isFlg = !!ex.flagged[item.id];
              const isGss = !!(ex.guessed && ex.guessed[item.id]);
              let cls = "cpns-num-tile";
              if (isCurr) cls += " current";
              else if (isGss) cls += " guessed";
              else if (isFlg) cls += " flagged";
              else if (isAns) cls += " answered";
              return `
                <button type="button" class="${cls}" onclick="cpnsJumpTo(${idx})" title="Soal ${idx + 1} (${item.subtest})${isGss ? ' • Asal Tebak' : ''}">
                  ${idx + 1}
                </button>
              `;
            }).join("")}
          </div>
          <div class="cpns-nav-legend">
            <span><i class="lg-dot current"></i> Aktif</span>
            <span><i class="lg-dot answered"></i> Dijawab (${answeredCount})</span>
            <span><i class="lg-dot guessed"></i> Nebak (${Object.values(ex.guessed || {}).filter(Boolean).length})</span>
            <span><i class="lg-dot flagged"></i> Ragu</span>
            <span><i class="lg-dot empty"></i> Kosong (${unansweredCount})</span>
          </div>
        </aside>
      ` : ""}

      <!-- CONFIRM SUBMIT MODAL (HIGH CONTRAST IN BOTH DARK & LIGHT MODE!) -->
      ${ex.showConfirmModal ? `
        <div class="cpns-modal-backdrop" onclick="if(event.target===this) cpnsCloseConfirmFinish()">
          <div class="cpns-confirm-modal">
            <div class="cpns-modal-emoji">📊</div>
            <h3>Selesai &amp; Nilai Tryout Sekarang?</h3>
            <p class="cpns-modal-main-p">
              Kamu telah menjawab <strong>${answeredCount} dari ${total} soal</strong>.
              ${unansweredCount > 0 ? `<br><span class="cpns-warn-txt">⚠️ Masih ada <strong>${unansweredCount} soal belum dijawab</strong> (bernilai 0).</span>` : "<br><span class='cpns-ok-txt'>🎉 Semua soal sudah terisi lengkap!</span>"}
            </p>
            <p class="cpns-modal-sub">
              Setelah dinilai, kamu langsung mendapatkan <strong>Skor Passing Grade</strong>, <strong>Peta Kelemahan</strong>, <strong>Smart Notes Warna-Warni</strong>, <strong>Kunci &amp; Pembahasan</strong>, dan <strong>Tryout Adaptif Baru</strong>!
            </p>
            <div class="cpns-modal-actions">
              <button type="button" class="cpns-nav-btn modal-cancel" onclick="cpnsCloseConfirmFinish()">◀ Kembali Cek Soal</button>
              <button type="button" class="cpns-btn-finish" onclick="cpnsFinishAndGrade(false)">✅ Ya, Nilai Sekarang!</button>
            </div>
          </div>
        </div>
      ` : ""}
    `;
  }

  // ===================================================================
  // VIEW 3: RAPOR DIAGNOSTIK (4 SUB-HALAMAN BERSIH — ZERO SCROLL PANJANG!)
  // ===================================================================
  function renderResultView() {
    const res = cpnsState.lastResult;
    if (!res) return renderHubView();

    const materials = window.CPNS_STUDY_MATERIALS || {};
    const weakTopics = res.topicStats.filter(t => t.status === "weak");
    const luckyTopics = res.topicStats.filter(t => t.status === "lucky");
    const mediumTopics = res.topicStats.filter(t => t.status === "medium");
    const strongTopics = res.topicStats.filter(t => t.status === "strong");

    const priorityStats = [...weakTopics, ...luckyTopics, ...mediumTopics];
    const displayStats = cpnsState.showAllMaterialsInResult
      ? res.topicStats
      : (priorityStats.length > 0 ? priorityStats : res.topicStats.slice(0, 4));

    const improvedTopics = res.topicStats.filter(t => t.delta !== null);
    const activeTab = cpnsState.resultTab || "summary";

    const luckyDetailsCount = res.details.filter(d => d.isLuckyGuess).length;

    // Filter & paginate review items (8 per page — zero endless scroll!)
    const filteredReview = res.details.filter(d => {
      if (cpnsState.reviewFilter === "wrong") return !d.isPerfect;
      if (cpnsState.reviewFilter === "lucky") return !!d.isLuckyGuess;
      if (cpnsState.reviewFilter === "correct") return d.isPerfect;
      if (["TWK", "TIU", "TKP"].includes(cpnsState.reviewFilter)) return d.question.subtest === cpnsState.reviewFilter;
      return true;
    });
    const REV_PER_PAGE = 8;
    const revTotalPages = Math.max(1, Math.ceil(filteredReview.length / REV_PER_PAGE));
    const revCurPage = Math.max(1, Math.min(revTotalPages, cpnsState.reviewPage || 1));
    const revSlice = filteredReview.slice((revCurPage - 1) * REV_PER_PAGE, revCurPage * REV_PER_PAGE);

    const noteIdx = Math.max(0, Math.min(displayStats.length - 1, cpnsState.resultNoteIdx || 0));
    const currentNoteStat = displayStats[noteIdx];

    const directions = [];
    ["TWK", "TIU", "TKP"].forEach(sub => {
      const st = res.subStats[sub];
      if (st.count > 0 && !st.passed) {
        const gap = st.pg - st.score;
        directions.push(`🎯 <strong>Prioritas PG ${sub}:</strong> Skor ${sub} saat ini <strong>${st.score}</strong> (butuh <strong>+${gap} poin lagi</strong> untuk tembus ${st.pg}).`);
      }
    });
    if (luckyDetailsCount > 0) {
      directions.push(`🟠 <strong>Waspada "Benar tapi Nebak" (${luckyDetailsCount} Soal):</strong> Ada jawaban yang kebetulan benar padahal ditandai nebak/ragu${luckyTopics.length > 0 ? ` (terutama pada <em>${luckyTopics.map(t => t.topic).join(", ")}</em>)` : ""}. Jangan terkecoh skor mentah — wajib diuji ulang agar benar-benar paham!`);
    }
    if (weakTopics.length > 0) {
      directions.push(`🔴 <strong>Wajib Pelajari Lagi (${weakTopics.length} Materi):</strong> Baca Smart Notes pada topik <em>${weakTopics.map(t => t.topic).join(", ")}</em> terlebih dahulu.`);
    }
    if (mediumTopics.length > 0) {
      directions.push(`🟡 <strong>Asah Zona Kuning (${mediumTopics.length} Materi):</strong> Latih trik cepat pada <em>${mediumTopics.map(t => t.topic).join(", ")}</em>.`);
    }
    if (strongTopics.length > 0) {
      directions.push(`🟢 <strong>Sudah Kuat — Tidak Perlu Ulang Dulu (${strongTopics.length} Materi):</strong> <em>${strongTopics.map(t => t.topic).join(", ")}</em> sudah mantap tanpa nebak!`);
    }
    directions.push(`💡 <strong>Tips Jujur Anti-Nebak:</strong> Di tab <strong>🔑 Kunci &amp; Pembahasan</strong>, kalau ternyata ada soal benar lain yang tadi kamu cuma asal pilih, klik tombol <strong>"🎲 Jujur: Tadi Asal Pilih"</strong> — statistik &amp; Tryout Adaptif langsung otomatis diperbarui!`);

    return `
      <!-- COMPACT RESULT TOP BAR + 4 CLEAN SUB-TABS -->
      <div class="cpns-app-top-card result-header-bar">
        <div class="cpns-result-topbar" style="margin-bottom: 10px;">
          <button type="button" class="cpns-nav-btn" onclick="cpnsGoView('hub')">⬅️ Hub CPNS</button>
          <span class="cpns-res-status-chip ${res.overallPassed ? 'pass' : 'fail'}">
            ${res.overallPassed ? '🎉 LULUS PG' : '🔥 LATIH LAGI'} • ${res.totalScore}/${res.totalMax} (${res.totalPct}%)
          </span>
          ${renderFontBar()}
        </div>

        <div class="cpns-subtabs-bar">
          <button type="button" class="cpns-subtab-btn ${activeTab === 'summary' ? 'active' : ''}" onclick="cpnsSetResultTab('summary')">
            📊 Nilai &amp; Diagnosa
          </button>
          <button type="button" class="cpns-subtab-btn ${activeTab === 'notes' ? 'active' : ''}" onclick="cpnsSetResultTab('notes')">
            📓 Smart Notes (${displayStats.length})
          </button>
          <button type="button" class="cpns-subtab-btn highlight ${activeTab === 'adaptive' ? 'active' : ''}" onclick="cpnsSetResultTab('adaptive')">
            🚀 Tryout Adaptif Baru
          </button>
          <button type="button" class="cpns-subtab-btn ${activeTab === 'review' ? 'active' : ''}" onclick="cpnsSetResultTab('review')">
            🔑 Kunci &amp; Pembahasan (${res.details.length})
          </button>
        </div>
      </div>

      ${activeTab === "summary" ? `
        <!-- SUB-HALAMAN 1: NILAI, PASSING GRADE, DIAGNOSA & ARAHAN -->
        <div class="cpns-score-hero ${res.overallPassed ? 'passed' : 'needs-work'}">
          <div class="cpns-score-badge-top">
            ${res.overallPassed ? '🎉 SELAMAT! LULUS AMBANG BATAS (PASSING GRADE)!' : '💪 TERUS SEMANGAT! AYO PERBAIKI ZONA MERAHMU SEKARANG!'}
          </div>
          <h2 class="cpns-calligraphy-title compact">
            ${res.isAdaptive ? `Hasil Tryout Adaptif Putaran #${res.adaptiveRound}` : `Rapor ${escapeHtml(res.title)}`}
          </h2>
          <p class="cpns-score-subtitle">
            ⏱️ Waktu: <strong>${formatTime(res.timeSpentSec)}</strong>${res.avgSecPerQ ? ` (⚡ ${res.avgSecPerQ} dtk/soal)` : ""}
            • 📜 ${escapeHtml(res.formasiLabel || "Umum")}
          </p>

          <div class="cpns-score-cards-row">
            <div class="cpns-score-tile total">
              <span class="st-label">🏆 SKOR TOTAL</span>
              <div class="st-big">${res.totalScore} <span>/ ${res.totalMax}</span></div>
              <div class="st-sub">Akurasi: <strong>${res.totalPct}%</strong>${res.totalPgTarget ? ` • Target ≥ ${res.totalPgTarget}` : ""}</div>
            </div>

            ${["TWK", "TIU", "TKP"].map(sub => {
              const st = res.subStats[sub];
              if (st.count === 0) return "";
              const pct = Math.round((st.score / st.maxScore) * 100);
              return `
                <div class="cpns-score-tile ${sub.toLowerCase()} ${st.passed ? 'pg-ok' : 'pg-low'}">
                  <span class="st-label">${sub === 'TWK' ? '🇮🇩 TWK' : (sub === 'TIU' ? '🧠 TIU' : '🤝 TKP')} (${st.count})</span>
                  <div class="st-big">${st.score} <span>/ ${st.maxScore}</span></div>
                  <div class="st-pg-bar"><div class="st-pg-fill" style="width: ${pct}%;"></div></div>
                  <div class="st-sub">
                    ${st.pg > 0
                      ? `PG: <strong>${st.pg}</strong> • <strong class="${st.passed ? 'txt-ok' : 'txt-fail'}">${st.passed ? '✅ LULUS' : '❌ BELUM'}</strong>`
                      : `<strong class="txt-ok">✅ Kumulatif</strong>`}
                  </div>
                </div>
              `;
            }).join("")}
          </div>

          <!-- ANTI-LUCKY-GUESS 4-METRIC MASTERY STRIP -->
          <div class="cpns-mastery-strip">
            <div class="cms-pill ok">✅ Paham &amp; Benar: <strong>${res.confidentCount || 0}</strong></div>
            <div class="cms-pill lucky">🎲 Benar tapi Nebak/Ragu: <strong>${res.luckyCount || 0}</strong></div>
            <div class="cms-pill bad">❌ Salah/Kurang: <strong>${res.wrongCount || 0}</strong></div>
            <div class="cms-pill true">🎯 Penguasaan Sejati: <strong>${res.trueMasteryPct !== undefined ? res.trueMasteryPct : res.totalPct}%</strong> <small>(Skor Mentah ${res.totalPct}%)</small></div>
          </div>

          <div class="cpns-score-quick-ctas">
            <button type="button" class="cpns-cta-rainbow" onclick="cpnsSetResultTab('notes')">
              📓 Pelajari Smart Notes Lemah (${displayStats.length}) ▶
            </button>
            <button type="button" class="cpns-btn-launch-adaptive compact" onclick="cpnsSetResultTab('adaptive')">
              🚀 Buat Tryout Adaptif Baru ▶
            </button>
            <button type="button" class="cpns-nav-btn" onclick="cpnsGoView('hub'); cpnsSetHubTab('stats');">
              📊 Peta Statistik Kumulatif
            </button>
          </div>
        </div>

        ${res.isAdaptive && improvedTopics.length > 0 ? `
          <div class="cpns-growth-card">
            <h3>📈 Perkembanganmu di Putaran Adaptif #${res.adaptiveRound}!</h3>
            <div class="cpns-growth-grid">
              ${improvedTopics.map(t => `
                <div class="cpns-growth-item ${t.delta > 0 ? 'up' : (t.delta === 0 ? 'same' : 'down')}">
                  <div class="gi-topic">${escapeHtml(t.topic)}</div>
                  <div class="gi-nums">
                    <span class="gi-old">${t.prevPct}%</span>
                    <span class="gi-arrow">➔</span>
                    <span class="gi-new">${t.pct}%</span>
                    <span class="gi-delta">${t.delta > 0 ? `🚀 +${t.delta}% NAIK!` : (t.delta === 0 ? '➖ Tetap' : `${t.delta}%`)}</span>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        ` : ""}

        <div class="cpns-roadmap-card">
          <h3>🧭 Arahan Belajar Personalmu</h3>
          <ul class="cpns-roadmap-list">
            ${directions.map(d => `<li>${d}</li>`).join("")}
          </ul>
        </div>

        <div class="cpns-diagnostic-card">
          <div class="cpns-card-header-flex">
            <div>
              <h3>🔍 Peta Kelemahan, Deteksi Nebak &amp; Kekuatan Per Materi</h3>
              <p>Diurutkan otomatis dari Penguasaan Sejati terendah (🔴 Wajib Belajar ➔ 🟠 Benar tapi Nebak ➔ 🟢 Sudah Kuat):</p>
            </div>
            <div class="cpns-zone-pills">
              <span class="zp red">🔴 Wajib Belajar: ${weakTopics.length}</span>
              ${luckyTopics.length > 0 ? `<span class="zp orange">🟠 Benar Nebak: ${luckyTopics.length}</span>` : ""}
              <span class="zp yellow">🟡 Asah: ${mediumTopics.length}</span>
              <span class="zp green">🟢 Aman: ${strongTopics.length}</span>
            </div>
          </div>

          <div class="cpns-topic-bars-grid">
            ${res.topicStats.map(ts => {
              const tp = ts.truePct !== undefined ? ts.truePct : ts.pct;
              const zoneLabel = ts.status === "weak"
                ? "🔴 Wajib Pelajari Lagi"
                : (ts.status === "lucky"
                  ? `🟠 Waspada: ${ts.luckyRight}× Nebak!`
                  : (ts.status === "medium" ? "🟡 Latih Trik" : "🟢 Sudah Kuat (Aman)"));
              return `
                <div class="cpns-topic-bar-item zone-${ts.status}">
                  <div class="tbi-top">
                    <span class="tbi-name"><span class="tbi-sub">${ts.subtest}</span> ${escapeHtml(ts.topic)}</span>
                    <span class="tbi-val">${tp}%${tp !== ts.pct ? ` <small class="tbi-raw-sub">(Mentah ${ts.pct}%)</small>` : ""}</span>
                  </div>
                  <div class="tbi-track"><div class="tbi-fill zone-${ts.status}" style="width: ${tp}%;"></div></div>
                  <div class="tbi-foot">
                    <span>${zoneLabel}</span>
                    <span>✅${ts.confidentRight || 0} • 🎲${ts.luckyRight || 0} • ❌${ts.wrong || 0}</span>
                  </div>
                  ${ts.status !== "strong" ? `
                    <button type="button" class="tbi-ai-jump" onclick="if(window.cpnsOpenAiClinic) cpnsOpenAiClinic('${escapeHtml(ts.topic).replace(/'/g, "\\'")}', 'formulas')">
                      🧠 Bedah Rumus Cepat &amp; Drill Topik Ini ▸
                    </button>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      ` : activeTab === "notes" ? `
        <!-- SUB-HALAMAN 2: SMART NOTES PAGE-FLIPPER (1 HALAMAN PER LAYAR — ZERO SCROLL PANJANG!) -->
        <div class="cpns-sn-pdf-banner">
          <span>📓 <strong>Smart Notes CPNS 2026/2027 Lengkap</strong> — siap dibaca offline &amp; dicetak!</span>
          ${(typeof window.kodiCanDownloadPdf === "function" && !window.kodiCanDownloadPdf()) ? `
            <button type="button" class="cpns-sn-pdf-btn vip-lock" onclick="if(window.kodiOpenPaymentForPdf) kodiOpenPaymentForPdf('Master PDF Smart Notes (${Object.keys(materials).length} Hal Utuh)', (window.kodiGetPaymentSummary ? kodiGetPaymentSummary().smartNotesPdfPrice : 15000))">
              📥 Download 1 PDF Lengkap (${Object.keys(materials).length} Hal • VIP/Bayar)
            </button>
          ` : `
            <a class="cpns-sn-pdf-btn" href="downloads/cpns/Ringkasan_Materi_Smart_Notes_CPNS_2026_2027.pdf" download>
              📥 Download 1 PDF Lengkap (${Object.keys(materials).length} Hal)
            </a>
          `}
        </div>
        <div class="cpns-book-flipper-bar">
          <button type="button" class="cpns-nav-btn" onclick="cpnsSetResultNoteIdx(${noteIdx - 1})" ${noteIdx <= 0 ? 'disabled' : ''}>
            ◀ Materi Sebelumnya
          </button>
          <div class="cpns-flipper-center">
            <strong>Materi ${noteIdx + 1} / ${displayStats.length}</strong>
            <select class="cpns-topic-jump-select" onchange="cpnsSetResultNoteIdx(Number(this.value))">
              ${displayStats.map((ts, i) => `
                <option value="${i}" ${i === noteIdx ? 'selected' : ''}>${i + 1}. [${ts.subtest}] ${escapeHtml(ts.topic)} (${ts.pct}%)</option>
              `).join("")}
            </select>
          </div>
          <button type="button" class="cpns-nav-btn primary" onclick="cpnsSetResultNoteIdx(${noteIdx + 1})" ${noteIdx >= displayStats.length - 1 ? 'disabled' : ''}>
            Materi Berikutnya ▶
          </button>
        </div>

        <div class="sn-sheets-stack">
          ${currentNoteStat ? renderMaterialCard(currentNoteStat.topic, materials[currentNoteStat.topic], currentNoteStat) : ""}
        </div>

        <div class="cpns-book-flipper-bar bottom">
          ${priorityStats.length > 0 && priorityStats.length < res.topicStats.length ? `
            <button type="button" class="cpns-nav-btn" onclick="cpnsToggleAllMaterialsResult()">
              ${cpnsState.showAllMaterialsInResult ? '🎯 Hanya Topik Lemah' : `📚 Semua (${res.topicStats.length})`}
            </button>
          ` : "<span></span>"}
          <button type="button" class="cpns-btn-launch-adaptive compact" onclick="cpnsSetResultTab('adaptive')">
            🚀 Selesai Baca? Mulai Tryout Adaptif Baru! ▶
          </button>
        </div>
      ` : activeTab === "adaptive" ? `
        <!-- SUB-HALAMAN 3: TRYOUT ADAPTIF REALTIME -->
        <div class="cpns-adaptive-launch-card">
          <div class="cpns-adapt-sparkle">🚀✨🎯</div>
          <h3 class="cpns-calligraphy-sub">Siap Naik Level Sekarang? Buat Tryout Adaptif Baru!</h3>
          <p class="cpns-adapt-desc">
            Sistem akan <strong>langsung meracik Tryout BARU secara realtime</strong> dengan <strong>soal-soal BERBEDA</strong>
            (belum pernah kamu kerjakan + generator soal TIU otomatis) yang <strong>100% menargetkan materi kelemahanmu tadi!</strong>
          </p>

          <div class="cpns-adapt-targets">
            <span>🎯 Target Latihan Adaptifmu:</span>
            ${(priorityStats.length > 0 ? priorityStats : res.topicStats.slice(0, 4)).map(t => `
              <span class="cpns-adapt-chip">${escapeHtml(t.topic)} (${t.pct}%)</span>
            `).join("")}
          </div>

          <div class="cpns-adapt-size-row">
            <span>Pilih Jumlah Soal Adaptif:</span>
            ${[12, 15, 25].map(sz => `
              <button type="button" class="cpns-size-pill ${cpnsState.adaptiveSize === sz ? 'active' : ''}" onclick="cpnsSetAdaptiveSize(${sz})">
                ${sz === 12 ? '⚡ 12 Soal Cepat' : (sz === 15 ? '🎯 15 Soal Fokus' : '🔥 25 Soal Intensif')}
              </button>
            `).join("")}
          </div>

          <button type="button" class="cpns-btn-launch-adaptive" onclick="cpnsLaunchAdaptiveTryout()">
            ✨ Buat &amp; Mulai Tryout Adaptif Putaran #${(res.adaptiveRound || 0) + 1} Sekarang! 🚀
          </button>
        </div>
      ` : `
        <!-- SUB-HALAMAN 4: KUNCI JAWABAN & PEMBAHASAN (DENGAN PAGINASI 8 SOAL/HAL!) -->
        <div class="cpns-review-section">
          <div class="cpns-card-header-flex">
            <div>
              <h3>🔑 Kunci Jawaban &amp; Pembahasan (${filteredReview.length} Soal)</h3>
              <p>Halaman <strong>${revCurPage} dari ${revTotalPages}</strong> — klik tombol Prev/Next agar tidak perlu scroll panjang!</p>
            </div>
            <div class="cpns-review-filters">
              ${[
                { k: "wrong", lbl: `❌ Salah (${res.details.filter(d => !d.isPerfect).length})` },
                { k: "lucky", lbl: `🎲 Benar Nebak (${luckyDetailsCount})` },
                { k: "correct", lbl: `✅ Benar (${res.details.filter(d => d.isPerfect).length})` },
                { k: "all", lbl: `📋 Semua (${res.details.length})` },
                { k: "TWK", lbl: "TWK" },
                { k: "TIU", lbl: "TIU" },
                { k: "TKP", lbl: "TKP" }
              ].map(rf => `
                <button type="button" class="cpns-rev-pill ${cpnsState.reviewFilter === rf.k ? 'active' : ''}" onclick="cpnsSetReviewFilter('${rf.k}')">
                  ${rf.lbl}
                </button>
              `).join("")}
            </div>
          </div>

          ${revTotalPages > 1 ? `
            <div class="cpns-book-flipper-bar" style="margin-bottom: 14px;">
              <button type="button" class="cpns-nav-btn" onclick="cpnsSetReviewPage(${revCurPage - 1})" ${revCurPage <= 1 ? 'disabled' : ''}>◀ Hal Sebelumnya</button>
              <strong>Hal ${revCurPage} / ${revTotalPages}</strong>
              <button type="button" class="cpns-nav-btn primary" onclick="cpnsSetReviewPage(${revCurPage + 1})" ${revCurPage >= revTotalPages ? 'disabled' : ''}>Hal Berikutnya ▶</button>
            </div>
          ` : ""}

          <div class="cpns-review-list">
            ${revSlice.length === 0 ? `
              <div class="cpns-empty-review">🎉 Tidak ada soal pada filter ini! Mantap sekali!</div>
            ` : revSlice.map(d => {
              const q = d.question;
              const isTkp = q.subtest === "TKP";
              const itemCls = !d.isPerfect ? "rev-wrong" : (d.isLuckyGuess ? "rev-lucky" : "rev-ok");
              const scoreTagCls = !d.isPerfect ? "bad" : (d.isLuckyGuess ? "lucky" : "ok");
              const scoreTagTxt = !d.isPerfect
                ? `❌ +${d.earned} / 5`
                : (d.isLuckyGuess ? `🎲 Benar tapi Nebak (+${d.earned})` : `✅ Paham & Benar (+${d.earned})`);
              return `
                <div class="cpns-review-item ${itemCls}">
                  <div class="rev-head">
                    <span class="rev-num">Soal #${d.index + 1}</span>
                    <span class="cpns-q-sub-badge ${q.subtest.toLowerCase()}">${q.subtest}</span>
                    <span class="rev-topic">${escapeHtml(q.topic)}</span>
                    <span class="rev-score-tag ${scoreTagCls}">
                      ${scoreTagTxt}
                    </span>
                  </div>

                  ${d.isPerfect ? `
                    <div class="rev-honesty-bar ${d.isLuckyGuess ? 'is-lucky' : ''}">
                      <div class="rh-info">
                        ${d.isLuckyGuess
                          ? `<strong>🟠 Terdeteksi Benar tapi Nebak/Ragu:</strong> ${(d.guessReasons || []).map(escapeHtml).join(" • ")}`
                          : `<span>💡 Yakin paham soal ini? Kalau tadi sebenarnya cuma asal pilih, tandai di sebelah kanan agar masuk latihan ulang!</span>`}
                      </div>
                      <button type="button" class="rev-honesty-btn ${d.isLuckyGuess ? 'active' : ''}" onclick="cpnsToggleReviewLuckyGuess(${d.index})">
                        ${d.isLuckyGuess ? '✅ Sudah Paham Sekarang' : '🎲 Jujur: Tadi Asal Pilih / Belum Paham'}
                      </button>
                    </div>
                  ` : ""}

                  <div class="rev-question">${escapeHtml(q.question)}</div>
                  ${renderQuestionVisual(q)}

                  <div class="rev-options">
                    ${q.options.map((optTxt, oi) => {
                      const ltr = LETTERS[oi];
                      const isKey = ltr === q.answer;
                      const isUser = ltr === d.userAns;
                      const tkpVal = isTkp && q.scores ? q.scores[ltr] : null;
                      let cls = "rev-opt";
                      if (isKey) cls += " is-key";
                      if (isUser && !isKey) cls += " is-user-wrong";
                      if (isUser && isKey) cls += " is-user-right";
                      const optImg = q.optionImages && q.optionImages[oi];
                      return `
                        <div class="${cls}">
                          <span class="rev-opt-ltr">${ltr}</span>
                          ${optImg ? `
                            <span class="cpns-opt-img-wrap rev">
                              <img src="${escapeHtml(optImg)}" alt="Pilihan ${ltr}" class="cpns-opt-img" loading="lazy" />
                            </span>
                          ` : `
                            <span class="rev-opt-txt">${escapeHtml(optTxt)}</span>
                          `}
                          <span class="rev-opt-tags">
                            ${isTkp ? `<em class="tkp-pts p${tkpVal}">Skor ${tkpVal}</em>` : ""}
                            ${isKey ? `<strong class="tag-key">✓ Kunci</strong>` : ""}
                            ${isUser ? `<strong class="tag-you">👈 Kamu</strong>` : ""}
                          </span>
                        </div>
                      `;
                    }).join("")}
                  </div>

                  <div class="rev-explanation">
                    <div class="rev-exp-title">💡 Pembahasan &amp; Rumus Cepat:</div>
                    ${formatExplanationHtml(q.explanation)}
                    ${q.explanationImageSrc ? `
                      <div class="cpns-diagram-stage cpns-img-stage" style="margin-top: 10px;">
                        <img src="${escapeHtml(q.explanationImageSrc)}" alt="Ilustrasi Pembahasan" class="cpns-question-img" loading="lazy" />
                      </div>
                    ` : ""}
                  </div>
                </div>
              `;
            }).join("")}
          </div>

          ${revTotalPages > 1 ? `
            <div class="cpns-book-flipper-bar" style="margin-top: 14px;">
              <button type="button" class="cpns-nav-btn" onclick="cpnsSetReviewPage(${revCurPage - 1})" ${revCurPage <= 1 ? 'disabled' : ''}>◀ Hal Sebelumnya</button>
              <strong>Hal ${revCurPage} / ${revTotalPages}</strong>
              <button type="button" class="cpns-nav-btn primary" onclick="cpnsSetReviewPage(${revCurPage + 1})" ${revCurPage >= revTotalPages ? 'disabled' : ''}>Hal Berikutnya ▶</button>
            </div>
          ` : ""}
        </div>
      `}
    `;
  }

  // ===================================================================
  // VIEW 4: SMART NOTES CPNS 2027 — BUKU CATATAN FLIPPER (1 HALAMAN PER LAYAR!)
  // ===================================================================
  function renderMaterialsView() {
    const materials = window.CPNS_STUDY_MATERIALS || {};
    const q = (cpnsState.materialSearch || "").toLowerCase().trim();
    const subF = cpnsState.materialSubtestFilter || "all";

    const entries = Object.entries(materials).filter(([k, m]) => {
      const matchSub = subF === "all" || m.subtest === subF;
      const matchQ = !q ||
        (m.title || "").toLowerCase().includes(q) ||
        (m.ribbonTitle || "").toLowerCase().includes(q) ||
        (m.ringkasan || "").toLowerCase().includes(q) ||
        (m.penting || "").toLowerCase().includes(q) ||
        (m.wajibHafal || []).some(w => w.toLowerCase().includes(q)) ||
        (m.clipboards || []).some(c => (c.title + " " + c.text).toLowerCase().includes(q)) ||
        (m.arrowPoints || []).some(a => (a.label + " " + a.text).toLowerCase().includes(q));
      return matchSub && matchQ;
    });

    const curIdx = Math.max(0, Math.min(entries.length - 1, cpnsState.materialPageIdx || 0));
    const currentEntry = entries[curIdx];

    const allEntries = Object.entries(materials);
    const cntTWK = allEntries.filter(([, m]) => m.subtest === "TWK").length;
    const cntTIU = allEntries.filter(([, m]) => m.subtest === "TIU").length;
    const cntTKP = allEntries.filter(([, m]) => m.subtest === "TKP").length;

    const hasVip = typeof window.kodiHasVipAccess === "function" ? window.kodiHasVipAccess() : true;
    const canDownloadPdf = typeof window.kodiCanDownloadPdf === "function" ? window.kodiCanDownloadPdf() : hasVip;
    const payCfg = typeof window.kodiGetPaymentSummary === "function" ? window.kodiGetPaymentSummary() : { vipPrice: 29000, smartNotesPdfPrice: 15000 };
    const currentPageNum = currentEntry ? (currentEntry[1].pageNum || (curIdx + 1)) : 1;
    const canReadCurrentNote = typeof window.kodiCanAccessSmartNote === "function" ? window.kodiCanAccessSmartNote(currentPageNum) : true;

    return `
      <div class="cpns-app-top-card">
        <div class="cpns-result-topbar" style="margin-bottom: 10px;">
          <button type="button" class="cpns-nav-btn" onclick="cpnsGoView('hub')">⬅️ Hub CPNS</button>
          <span class="cpns-hero-pill">📓 SMART NOTES CPNS 2027 (${entries.length} Hal)</span>
          ${canDownloadPdf ? `
            <a class="cpns-sn-pdf-btn" href="downloads/cpns/Ringkasan_Materi_Smart_Notes_CPNS_2026_2027.pdf" download>
              📥 Download 1 PDF Lengkap (${allEntries.length} Hal)
            </a>
          ` : `
            <button type="button" class="cpns-sn-pdf-btn vip-lock" onclick="if(window.kodiOpenPaymentForPdf) kodiOpenPaymentForPdf('Master PDF Smart Notes (${allEntries.length} Hal Utuh)', ${Number(payCfg.smartNotesPdfPrice || 15000)})">
              📥 Download PDF ${allEntries.length} Hal (Rp${(Number(payCfg.smartNotesPdfPrice || 15000)).toLocaleString("id-ID")} / VIP)
            </button>
          `}
          ${renderFontBar()}
        </div>

        <div class="cpns-mat-toolbar">
          <div class="cpns-mat-filter-pills">
            ${[
              { k: "all", lbl: `🌈 Semua (${allEntries.length})` },
              { k: "TWK", lbl: `🇮🇩 TWK (${cntTWK})` },
              { k: "TIU", lbl: `🧠 TIU (${cntTIU})` },
              { k: "TKP", lbl: `🤝 TKP (${cntTKP})` }
            ].map(p => `
              <button type="button" class="cpns-rev-pill ${subF === p.k ? 'active' : ''}" onclick="cpnsSetMaterialFilter('${p.k}')">
                ${p.lbl}
              </button>
            `).join("")}
          </div>
          <input type="text"
                 class="cpns-mat-search"
                 placeholder="🔍 Cari Pancasila, pasal UUD, towew, pecahan, TKP..."
                 value="${escapeHtml(cpnsState.materialSearch || '')}"
                 oninput="cpnsSearchMaterials(this.value)" />
        </div>
      </div>

      ${entries.length > 0 ? `
        <!-- BOOK PAGE FLIPPER BAR (BUKA PER HALAMAN SEPERTI BUKU ASLI!) -->
        <div class="cpns-book-flipper-bar">
          <button type="button" class="cpns-nav-btn" onclick="cpnsSetMaterialPage(${curIdx - 1})" ${curIdx <= 0 ? 'disabled' : ''}>
            ◀ Hal. Sebelumnya
          </button>
          <div class="cpns-flipper-center">
            <select class="cpns-topic-jump-select" onchange="cpnsSetMaterialPage(Number(this.value))">
              ${entries.map(([k, m], idx) => {
                const pNum = m.pageNum || (idx + 1);
                const lockedMark = (typeof window.kodiCanAccessSmartNote === "function" && !window.kodiCanAccessSmartNote(pNum)) ? "🔒 " : "";
                return `<option value="${idx}" ${idx === curIdx ? 'selected' : ''}>${lockedMark}Hal. ${pNum} • [${m.subtest}] ${escapeHtml(m.ribbonTitle || m.title)}</option>`;
              }).join("")}
            </select>
          </div>
          <button type="button" class="cpns-nav-btn primary" onclick="cpnsSetMaterialPage(${curIdx + 1})" ${curIdx >= entries.length - 1 ? 'disabled' : ''}>
            Hal. Berikutnya ▶
          </button>
        </div>

        <div class="sn-sheets-stack">
          ${canReadCurrentNote ? renderMaterialCard(currentEntry[0], currentEntry[1], null) : `
            <div class="cpns-surface-card cpns-note-vip-wall">
              <div style="font-size: 3rem; margin-bottom: 8px;">👑🔒</div>
              <h3 class="cpns-surface-title">Smart Notes Hal. ${currentPageNum}: ${escapeHtml(currentEntry[1].ribbonTitle || currentEntry[1].title)}</h3>
              <p class="cpns-surface-sub" style="max-width: 520px; margin: 8px auto 16px;">
                Halaman 1–10 terbuka <strong>GRATIS</strong> untuk semua pengunjung. Untuk membuka seluruh <strong>${allEntries.length} Halaman Smart Notes</strong> beserta PDF siap cetak, aktifkan <strong>Kode Voucher VIP</strong> di akunmu!
              </p>
              <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
                <button type="button" class="cpns-btn-buy-vip" style="max-width: 280px;" onclick="if(window.kodiOpenPaymentForPdf) kodiOpenPaymentForPdf('Smart Notes Lengkap (${allEntries.length} Hal Utuh)', ${Number(payCfg.smartNotesPdfPrice || 15000)})">
                  💳 Beli VIP All-In (Rp${(Number(payCfg.vipPrice || 29000)).toLocaleString("id-ID")})
                </button>
                <button type="button" class="cpns-btn-unlock-vip" style="max-width: 280px;" onclick="if(window.openKodiAuthModal) openKodiAuthModal('voucher')">
                  🎟️ Tukar Kode Voucher VIP
                </button>
              </div>
            </div>
          `}
        </div>
      ` : `<div class="cpns-empty-review">Tidak ada halaman Smart Notes yang cocok dengan pencarianmu.</div>`}
    `;
  }

  // ===================================================================
  // MAIN RENDER ENTRYPOINT
  // ===================================================================
  window.cpnsGetWeakTopicsText = function() {
    const s = getCumulativeMasterySummary();
    const arr = [...(s.needStudy || []), ...(s.luckyWatch || [])];
    return arr.length ? arr.map(t => `${t.topic} (${t.truePct}%)`).join(", ") : "Numerik - Perbandingan Kuantitatif, Numerik - Soal Cerita";
  };

  window.renderCpnsStudio = function() {
    const container = document.getElementById("cpns-content-area");
    if (!container) return;

    const isActiveExam = (cpnsState.view === "exam" && !!cpnsState.activeExam);
    document.body.classList.toggle("cpns-exam-active", isActiveExam);

    let bodyHtml = "";
    if (cpnsState.view === "exam") {
      bodyHtml = renderExamView();
    } else if (cpnsState.view === "result") {
      bodyHtml = renderResultView();
    } else if (cpnsState.view === "materials") {
      bodyHtml = renderMaterialsView();
    } else {
      bodyHtml = renderHubView();
    }

    container.innerHTML = `
      <div class="cpns-studio-wrap cpns-font-${cpnsState.fontStyle}">
        ${bodyHtml}
      </div>
    `;
    if (typeof window.formatMathInElement === "function") {
      window.formatMathInElement(container);
    }
  };

  // Pre-render on DOM ready so tab is always ready immediately
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      setTimeout(() => {
        if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
      }, 60);
    });
  } else {
    setTimeout(() => {
      if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
    }, 60);
  }
})();
