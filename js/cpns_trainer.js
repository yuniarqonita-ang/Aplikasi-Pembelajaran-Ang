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

  const cpnsState = window.cpnsState = {
    view: "hub", // 'hub' | 'exam' | 'result' | 'materials'
    fontStyle: localStorage.getItem(STORAGE_FONT_KEY) || "combo", // 'combo' | 'comic' | 'calligraphy' | 'modern'
    history: [],
    seenIds: [],

    // Active exam session
    activeExam: null, // { id, title, subtitle, isAdaptive, adaptiveRound, targetTopics, prevTopicAcc, questions, answers, flagged, currentIndex, durationSec, remainingSec, timerHandle, startedAt, showConfirmModal, navFilter }

    // Last graded result
    lastResult: null,
    reviewFilter: "wrong", // 'all' | 'wrong' | 'correct' | 'TWK' | 'TIU' | 'TKP'
    showAllMaterialsInResult: false,
    materialSubtestFilter: "all",
    materialSearch: "",
    adaptiveSize: 15
  };

  // Load saved history & seen question IDs
  try {
    const savedHist = JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) || "[]");
    if (Array.isArray(savedHist)) cpnsState.history = savedHist;
    const savedSeen = JSON.parse(localStorage.getItem(STORAGE_SEEN_KEY) || "[]");
    if (Array.isArray(savedSeen)) cpnsState.seenIds = savedSeen;
  } catch (e) {
    console.warn("CPNS storage load warning:", e);
  }

  function saveCpnsStorage() {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(cpnsState.history.slice(-20)));
      localStorage.setItem(STORAGE_SEEN_KEY, JSON.stringify(cpnsState.seenIds.slice(-600)));
      localStorage.setItem(STORAGE_FONT_KEY, cpnsState.fontStyle);
    } catch (e) {
      console.warn("CPNS storage save warning:", e);
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = n => String(n).padStart(2, "0");
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
  }

  function stopExamTimer() {
    if (cpnsState.activeExam && cpnsState.activeExam.timerHandle) {
      clearInterval(cpnsState.activeExam.timerHandle);
      cpnsState.activeExam.timerHandle = null;
    }
  }

  function startExamTimer() {
    stopExamTimer();
    if (!cpnsState.activeExam) return;
    cpnsState.activeExam.timerHandle = setInterval(() => {
      if (!cpnsState.activeExam || cpnsState.view !== "exam") {
        stopExamTimer();
        return;
      }
      cpnsState.activeExam.remainingSec -= 1;
      const timerEl = document.getElementById("cpns-timer-clock");
      if (timerEl) {
        timerEl.textContent = formatTime(cpnsState.activeExam.remainingSec);
        if (cpnsState.activeExam.remainingSec <= 300) {
          timerEl.classList.add("cpns-timer-urgent");
        }
      }
      if (cpnsState.activeExam.remainingSec <= 0) {
        stopExamTimer();
        window.cpnsFinishAndGrade(true);
      }
    }, 1000);
  }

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
    const bank = window.CPNS_QUESTION_BANK || [];
    const pkg = (window.CPNS_PACKAGES || []).find(p => p.id === packageId);
    if (!pkg) return;

    const pkgQs = bank.filter(q => q.packageId === packageId);
    let selected = [];
    let durationMin = pkg.durationFull;
    let modeLabel = "Simulasi Full CAT BKN";

    if (mode === "full") {
      selected = pkgQs.slice();
      durationMin = pkg.durationFull;
      modeLabel = `Simulasi Full CAT (${selected.length} Soal)`;
    } else if (mode === "mini") {
      selected = pickBalancedMini(pkgQs, 10);
      durationMin = 30;
      modeLabel = `Mini Tryout Cepat (${selected.length} Soal: 10 TWK, 10 TIU, 10 TKP)`;
    } else if (mode === "TWK" || mode === "TIU" || mode === "TKP") {
      selected = pkgQs.filter(q => q.subtest === mode);
      durationMin = Math.max(20, Math.round(selected.length * 0.95));
      modeLabel = `Fokus Subtes ${mode} (${selected.length} Soal)`;
    }

    if (!selected.length) return;

    cpnsState.activeExam = {
      id: `exam-${Date.now()}`,
      packageId,
      title: pkg.title,
      subtitle: modeLabel,
      isAdaptive: false,
      adaptiveRound: 0,
      targetTopics: [],
      prevTopicAcc: {},
      questions: selected,
      answers: {},
      flagged: {},
      currentIndex: 0,
      durationSec: durationMin * 60,
      remainingSec: durationMin * 60,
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

  // POINT PENTING: REALTIME ADAPTIVE TRYOUT GENERATOR!
  window.cpnsLaunchAdaptiveTryout = function() {
    if (window.sfx) sfx.playSuccess();
    const res = cpnsState.lastResult;
    if (!res) return;

    const targetCount = cpnsState.adaptiveSize || 15;
    const bank = window.CPNS_QUESTION_BANK || [];
    const seenSet = new Set(cpnsState.seenIds || []);

    // Identify weak topics (sorted weakest first)
    const weakTopics = res.topicStats
      .filter(ts => ts.status !== "strong")
      .map(ts => ts.topic);

    // If user nailed everything (all strong!), pick lowest-scoring 4 topics to push to 100%
    const focusTopics = weakTopics.length > 0
      ? weakTopics
      : res.topicStats.slice(0, Math.min(4, res.topicStats.length)).map(ts => ts.topic);

    const prevTopicAcc = {};
    res.topicStats.forEach(ts => { prevTopicAcc[ts.topic] = ts.pct; });

    const picked = [];
    const pickedIds = new Set();

    // Pass 1: Pull UNSEEN questions from the 355-question bank matching focusTopics (round-robin weakest first!)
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
        // For TWK/TKP when all unseen questions in that topic are exhausted, pick least-recently-seen with freshly shuffled options!
        const candidates = shuffleArray(bank.filter(q => q.topic === t && !pickedIds.has(q.id)));
        if (candidates.length > 0) {
          const freshClone = buildShuffledQuestion(candidates[0]);
          freshClone.id = `${candidates[0].id}-adapt-${Date.now()}-${dynSeq}`;
          picked.push(freshClone);
          pickedIds.add(candidates[0].id);
        }
      }
    }

    // Pass 3: If still short, fill from any unseen bank questions in same subtests
    if (picked.length < targetCount) {
      const remainingUnseen = shuffleArray(bank.filter(q => !seenSet.has(q.id) && !pickedIds.has(q.id)));
      for (const q of remainingUnseen) {
        if (picked.length >= targetCount) break;
        picked.push(q);
        pickedIds.add(q.id);
      }
    }

    // Sort cleanly by subtest order TWK -> TIU -> TKP
    const subOrder = { TWK: 1, TIU: 2, TKP: 3 };
    picked.sort((a, b) => (subOrder[a.subtest] || 9) - (subOrder[b.subtest] || 9));

    const nextRound = (res.adaptiveRound || 0) + 1;
    const durationMin = Math.max(12, Math.round(picked.length * 1.1));

    cpnsState.activeExam = {
      id: `adaptive-${Date.now()}`,
      packageId: "adaptive",
      title: `🚀 Tryout Adaptif Realtime — Putaran #${nextRound}`,
      subtitle: `Soal BARU khusus menguatkan ${focusTopics.length} materi yang belum dikuasai (${picked.length} Soal)`,
      isAdaptive: true,
      adaptiveRound: nextRound,
      targetTopics: focusTopics,
      prevTopicAcc,
      questions: picked,
      answers: {},
      flagged: {},
      currentIndex: 0,
      durationSec: durationMin * 60,
      remainingSec: durationMin * 60,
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

  // ===================================================================
  // INTERAKSI SELAMA UJIAN (TANPA KUNCI JAWABAN!)
  // ===================================================================
  window.cpnsSelectOption = function(letter) {
    if (!cpnsState.activeExam) return;
    if (window.sfx) sfx.playClick();
    const q = cpnsState.activeExam.questions[cpnsState.activeExam.currentIndex];
    if (!q) return;
    cpnsState.activeExam.answers[q.id] = letter;
    renderCpnsStudio();
  };

  window.cpnsToggleFlag = function() {
    if (!cpnsState.activeExam) return;
    if (window.sfx) sfx.playClick();
    const q = cpnsState.activeExam.questions[cpnsState.activeExam.currentIndex];
    if (!q) return;
    cpnsState.activeExam.flagged[q.id] = !cpnsState.activeExam.flagged[q.id];
    renderCpnsStudio();
  };

  window.cpnsJumpTo = function(idx) {
    if (!cpnsState.activeExam) return;
    if (idx < 0 || idx >= cpnsState.activeExam.questions.length) return;
    if (window.sfx) sfx.playClick();
    cpnsState.activeExam.currentIndex = idx;
    renderCpnsStudio();
  };

  window.cpnsSetNavFilter = function(sub) {
    if (!cpnsState.activeExam) return;
    if (window.sfx) sfx.playClick();
    cpnsState.activeExam.navFilter = sub;
    renderCpnsStudio();
  };

  window.cpnsOpenConfirmFinish = function() {
    if (!cpnsState.activeExam) return;
    if (window.sfx) sfx.playClick();
    cpnsState.activeExam.showConfirmModal = true;
    renderCpnsStudio();
  };

  window.cpnsCloseConfirmFinish = function() {
    if (!cpnsState.activeExam) return;
    if (window.sfx) sfx.playClick();
    cpnsState.activeExam.showConfirmModal = false;
    renderCpnsStudio();
  };

  window.cpnsExitExam = function() {
    stopExamTimer();
    cpnsState.activeExam = null;
    cpnsState.view = "hub";
    renderCpnsStudio();
  };

  // ===================================================================
  // PENILAIAN RESMI & ANALISIS DIAGNOSTIK REALTIME
  // ===================================================================
  window.cpnsFinishAndGrade = function(autoTimeout) {
    const ex = cpnsState.activeExam;
    if (!ex) return;
    stopExamTimer();

    const subStats = {
      TWK: { count: 0, correct: 0, score: 0, maxScore: 0, pg: 0, passed: true },
      TIU: { count: 0, correct: 0, score: 0, maxScore: 0, pg: 0, passed: true },
      TKP: { count: 0, correct: 0, score: 0, maxScore: 0, pg: 0, passed: true }
    };

    const topicMap = {};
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

      if (!topicMap[q.topic]) {
        topicMap[q.topic] = {
          topic: q.topic,
          subtest: q.subtest,
          count: 0,
          perfect: 0,
          score: 0,
          maxScore: 0
        };
      }
      topicMap[q.topic].count++;
      topicMap[q.topic].score += earned;
      topicMap[q.topic].maxScore += 5;
      if (isPerfect) topicMap[q.topic].perfect++;

      details.push({
        index: idx,
        question: q,
        userAns,
        earned,
        isPerfect
      });

      // Mark question ID as seen so Adaptive Engine picks FRESH unseen questions!
      if (!cpnsState.seenIds.includes(q.id)) {
        cpnsState.seenIds.push(q.id);
      }
    });

    // Proportional Passing Grade (Official KemenPAN-RB: TWK 65/150, TIU 80/175, TKP 166/225)
    subStats.TWK.pg = subStats.TWK.count > 0 ? Math.round((65 / 150) * subStats.TWK.maxScore) : 0;
    subStats.TIU.pg = subStats.TIU.count > 0 ? Math.round((80 / 175) * subStats.TIU.maxScore) : 0;
    subStats.TKP.pg = subStats.TKP.count > 0 ? Math.round((166 / 225) * subStats.TKP.maxScore) : 0;

    subStats.TWK.passed = subStats.TWK.count === 0 || subStats.TWK.score >= subStats.TWK.pg;
    subStats.TIU.passed = subStats.TIU.count === 0 || subStats.TIU.score >= subStats.TIU.pg;
    subStats.TKP.passed = subStats.TKP.count === 0 || subStats.TKP.score >= subStats.TKP.pg;

    const totalScore = subStats.TWK.score + subStats.TIU.score + subStats.TKP.score;
    const totalMax = subStats.TWK.maxScore + subStats.TIU.maxScore + subStats.TKP.maxScore;
    const overallPassed = subStats.TWK.passed && subStats.TIU.passed && subStats.TKP.passed;

    const topicStats = Object.values(topicMap).map(ts => {
      const pct = ts.maxScore > 0 ? Math.round((ts.score / ts.maxScore) * 100) : 0;
      const status = pct < 60 ? "weak" : (pct < 80 ? "medium" : "strong");
      const prevPct = ex.prevTopicAcc && ex.prevTopicAcc[ts.topic] !== undefined ? ex.prevTopicAcc[ts.topic] : null;
      return {
        ...ts,
        pct,
        status,
        prevPct,
        delta: prevPct !== null ? pct - prevPct : null
      };
    }).sort((a, b) => a.pct - b.pct);

    const timeSpentSec = Math.max(1, ex.durationSec - ex.remainingSec);

    const resultObj = {
      id: ex.id,
      timestamp: Date.now(),
      title: ex.title,
      subtitle: ex.subtitle,
      isAdaptive: ex.isAdaptive,
      adaptiveRound: ex.adaptiveRound,
      autoTimeout: !!autoTimeout,
      timeSpentSec,
      totalScore,
      totalMax,
      totalPct: totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0,
      overallPassed,
      subStats,
      topicStats,
      details
    };

    cpnsState.lastResult = resultObj;
    cpnsState.history.push({
      id: resultObj.id,
      timestamp: resultObj.timestamp,
      title: resultObj.title,
      subtitle: resultObj.subtitle,
      isAdaptive: resultObj.isAdaptive,
      adaptiveRound: resultObj.adaptiveRound,
      totalScore,
      totalMax,
      totalPct: resultObj.totalPct,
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
    cpnsState.reviewFilter = "wrong";
    cpnsState.showAllMaterialsInResult = false;
    cpnsState.view = "result";
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ===================================================================
  // HELPER CONTROLS (FONT SWITCHER, FILTERS, NAVIGATION)
  // ===================================================================
  window.cpnsSetFont = function(styleKey) {
    if (window.sfx) sfx.playClick();
    cpnsState.fontStyle = styleKey;
    saveCpnsStorage();
    renderCpnsStudio();
  };

  window.cpnsGoView = function(viewName) {
    if (window.sfx) sfx.playClick();
    if (viewName !== "exam") stopExamTimer();
    cpnsState.view = viewName;
    renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.cpnsSetReviewFilter = function(f) {
    if (window.sfx) sfx.playClick();
    cpnsState.reviewFilter = f;
    renderCpnsStudio();
  };

  window.cpnsToggleAllMaterialsResult = function() {
    if (window.sfx) sfx.playClick();
    cpnsState.showAllMaterialsInResult = !cpnsState.showAllMaterialsInResult;
    renderCpnsStudio();
  };

  window.cpnsSetMaterialFilter = function(sub) {
    if (window.sfx) sfx.playClick();
    cpnsState.materialSubtestFilter = sub;
    renderCpnsStudio();
  };

  window.cpnsSearchMaterials = function(val) {
    cpnsState.materialSearch = val;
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
  // RENDER COMPONENT: COLORFUL STUDY MATERIAL CARD
  // ===================================================================
  function renderMaterialCard(topicName, mat, diagnosticStat) {
    if (!mat) return "";
    const statusBadge = diagnosticStat
      ? (diagnosticStat.status === "weak"
          ? `<span class="cpns-mat-priority red">🔴 Prioritas Utama (${diagnosticStat.pct}%)</span>`
          : diagnosticStat.status === "medium"
            ? `<span class="cpns-mat-priority yellow">🟡 Perlu Diasah (${diagnosticStat.pct}%)</span>`
            : `<span class="cpns-mat-priority green">🟢 Sudah Kuat (${diagnosticStat.pct}%)</span>`)
      : `<span class="cpns-mat-priority info">${mat.subtest}</span>`;

    const hlClasses = ["cpns-hl-yellow", "cpns-hl-pink", "cpns-hl-mint", "cpns-hl-cyan"];

    return `
      <div class="cpns-material-card theme-${mat.colorTheme || 'sky'}">
        <div class="cpns-mat-header">
          <div class="cpns-mat-title-wrap">
            <span class="cpns-mat-icon">${mat.icon}</span>
            <div>
              <div class="cpns-mat-subtag">${mat.subtest} • Ringkasan & Hafalan Wajib</div>
              <h4 class="cpns-mat-title">${escapeHtml(mat.title)}</h4>
            </div>
          </div>
          ${statusBadge}
        </div>

        <div class="cpns-mat-body">
          <div class="cpns-mat-block">
            <div class="cpns-mat-block-label">📌 Konsep Inti (Ringkas & Jelas)</div>
            <p class="cpns-mat-prose">${escapeHtml(mat.ringkasan)}</p>
          </div>

          <div class="cpns-mat-block hafalan-block">
            <div class="cpns-mat-block-label">🌟 POIN WAJIB HAFAL! (Highlight Penting)</div>
            <ul class="cpns-hafalan-list">
              ${(mat.wajibHafal || []).map((pt, i) => {
                const colonIdx = pt.indexOf(":");
                const hlCls = hlClasses[i % hlClasses.length];
                if (colonIdx > 0 && colonIdx < 65) {
                  const head = escapeHtml(pt.slice(0, colonIdx + 1));
                  const tail = escapeHtml(pt.slice(colonIdx + 1));
                  return `<li><mark class="${hlCls}">${head}</mark>${tail}</li>`;
                }
                return `<li><mark class="${hlCls}">${escapeHtml(pt)}</mark></li>`;
              }).join("")}
            </ul>
          </div>

          <div class="cpns-mat-two-col">
            <div class="cpns-tip-box carcep">
              <div class="cpns-tip-head">⚡ Trik Cepat (Carcep CAT)</div>
              <p>${escapeHtml(mat.carcep)}</p>
            </div>
            <div class="cpns-tip-box trap">
              <div class="cpns-tip-head">⚠️ Jebakan yang Harus Dihindari</div>
              <p>${escapeHtml(mat.jebakan)}</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ===================================================================
  // VIEW 1: DASHBOARD HUB CPNS
  // ===================================================================
  function renderHubView() {
    const packages = window.CPNS_PACKAGES || [];
    const bank = window.CPNS_QUESTION_BANK || [];
    const history = cpnsState.history || [];

    return `
      <!-- HERO BANNER -->
      <div class="cpns-hero-banner">
        <div class="cpns-hero-top">
          <span class="cpns-hero-pill">🏛️ SIMULASI CAT BKN • KISI-KISI KEMENPAN-RB 2026/2027</span>
          ${renderFontBar()}
        </div>
        <h2 class="cpns-calligraphy-title">✨ Gerbang Sukses SKD CPNS 2026/2027 ✨</h2>
        <p class="cpns-hero-desc">
          Latihan Tryout CAT berbasis <strong>355 Soal HOTS Asli</strong> (Arsip Bab 28, 29, 30 &amp; E-Book Sukses CPNS JadiASN)
          <strong>tanpa bocoran kunci selama ujian</strong>, dilanjutkan <strong>Penilaian Passing Grade Realtime</strong>,
          <strong>Materi &amp; Hafalan Warna-Warni</strong> sesuai kelemahanmu, dan <strong>Generator Tryout Adaptif Otomatis</strong>!
        </p>

        <div class="cpns-pg-strip">
          <div class="cpns-pg-chip twk">
            <span class="pg-tag">🇮🇩 TWK</span>
            <strong>PG ≥ 65</strong>
            <small>30 Soal • Benar +5</small>
          </div>
          <div class="cpns-pg-chip tiu">
            <span class="pg-tag">🧠 TIU</span>
            <strong>PG ≥ 80</strong>
            <small>35 Soal • Benar +5</small>
          </div>
          <div class="cpns-pg-chip tkp">
            <span class="pg-tag">🤝 TKP</span>
            <strong>PG ≥ 166</strong>
            <small>45 Soal • Skor 1–5</small>
          </div>
          <div class="cpns-pg-chip total">
            <span class="pg-tag">🏆 MAKSIMAL</span>
            <strong>550 Poin</strong>
            <small>Durasi 100 Menit</small>
          </div>
        </div>

        <div class="cpns-hero-actions">
          <button type="button" class="cpns-cta-rainbow" onclick="cpnsGoView('materials')">
            🌈 Buka Pustaka Materi &amp; Hafalan Warna-Warni (21 Topik)
          </button>
          ${cpnsState.lastResult ? `
            <button type="button" class="cpns-cta-secondary" onclick="cpnsGoView('result')">
              📊 Lihat Rapor &amp; Tryout Adaptif Terakhir
            </button>
          ` : ""}
        </div>
      </div>

      <!-- ALUR BELAJAR PINTAR -->
      <div class="cpns-flow-banner">
        <div class="cpns-flow-step s1"><span>1️⃣</span><div><strong>Kerjakan Tryout CAT</strong><small>Murni tanpa kunci jawaban</small></div></div>
        <div class="cpns-flow-arrow">➔</div>
        <div class="cpns-flow-step s2"><span>2️⃣</span><div><strong>Dinilai &amp; Analisis</strong><small>Cek PG &amp; peta kelemahan</small></div></div>
        <div class="cpns-flow-arrow">➔</div>
        <div class="cpns-flow-step s3"><span>3️⃣</span><div><strong>Materi Warna-Warni</strong><small>Hafalan &amp; trik tepat sasaran</small></div></div>
        <div class="cpns-flow-arrow">➔</div>
        <div class="cpns-flow-step s4"><span>4️⃣</span><div><strong>Tryout Adaptif Baru!</strong><small>Soal baru khusus topik lemah</small></div></div>
      </div>

      <!-- PILIHAN PAKET TRYOUT -->
      <div class="cpns-section-heading">
        <h3>📝 Pilih Paket Simulasi Tryout SKD CPNS (${bank.length} Soal Tervalidasi)</h3>
        <p>Tersedia mode <strong>Full CAT 110 Soal</strong>, <strong>Mini Tryout Cepat 30 Soal</strong>, hingga latihan fokus per subtes TWK / TIU / TKP!</p>
      </div>

      <div class="cpns-packages-grid">
        ${packages.map(pkg => {
          const isFull110 = pkg.id !== "paket-jadasn";
          return `
            <div class="cpns-package-card">
              <div class="cpns-pkg-head" style="background: ${pkg.color};">
                <div class="cpns-pkg-icon">${pkg.icon}</div>
                <div class="cpns-pkg-meta">
                  <span class="cpns-pkg-badge">${pkg.badge}</span>
                  <h4>${escapeHtml(pkg.title)}</h4>
                  <p>${escapeHtml(pkg.subtitle)}</p>
                </div>
              </div>
              <div class="cpns-pkg-body">
                <div class="cpns-pkg-specs">
                  <span>⏱️ ${pkg.durationFull} Menit</span>
                  <span>🎯 PG: ${pkg.passingGrade.TWK} / ${pkg.passingGrade.TIU} / ${pkg.passingGrade.TKP}</span>
                  <span>🔒 Tanpa Kunci Saat Ujian</span>
                </div>

                <div class="cpns-pkg-primary-btns">
                  <button type="button" class="cpns-btn-start full" onclick="cpnsStartPackage('${pkg.id}', 'full')">
                    🏛️ ${isFull110 ? 'Mulai Full CAT (110 Soal)' : 'Mulai Tryout (25 Soal)'}
                  </button>
                  ${isFull110 ? `
                    <button type="button" class="cpns-btn-start mini" onclick="cpnsStartPackage('${pkg.id}', 'mini')">
                      ⚡ Mini Tryout (30 Soal • 30 Mnt)
                    </button>
                  ` : ""}
                </div>

                ${isFull110 ? `
                  <div class="cpns-subtest-quick-row">
                    <span class="sub-quick-label">Atau latihan per subtes:</span>
                    <button type="button" class="cpns-sub-pill twk" onclick="cpnsStartPackage('${pkg.id}', 'TWK')">🇮🇩 TWK (30)</button>
                    <button type="button" class="cpns-sub-pill tiu" onclick="cpnsStartPackage('${pkg.id}', 'TIU')">🧠 TIU (35)</button>
                    <button type="button" class="cpns-sub-pill tkp" onclick="cpnsStartPackage('${pkg.id}', 'TKP')">🤝 TKP (45)</button>
                  </div>
                ` : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <!-- RIWAYAT & PERKEMBANGAN SKOR -->
      ${history.length > 0 ? `
        <div class="cpns-history-card">
          <div class="cpns-history-head">
            <h3>📈 Jejak Perkembangan Skormu (${history.length} Sesi Selesai)</h3>
            <span class="cpns-hist-badge">Tersimpan Otomatis</span>
          </div>
          <div class="cpns-history-list">
            ${history.slice().reverse().slice(0, 8).map(h => `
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
        </div>
      ` : ""}
    `;
  }

  // ===================================================================
  // VIEW 2: RUANG UJIAN CAT BKN (STRICT — ZERO ANSWER KEY!)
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

    const subColors = { TWK: "twk", TIU: "tiu", TKP: "tkp" };
    const subCls = subColors[q.subtest] || "twk";

    const filteredIndices = ex.questions
      .map((item, idx) => ({ item, idx }))
      .filter(x => ex.navFilter === "ALL" || x.item.subtest === ex.navFilter);

    return `
      <!-- STICKY EXAM TOP BAR -->
      <div class="cpns-exam-topbar">
        <div class="cpns-exam-title-area">
          <span class="cpns-exam-mode-tag ${ex.isAdaptive ? 'adaptive' : ''}">
            ${ex.isAdaptive ? `🚀 ADAPTIF PUTARAN #${ex.adaptiveRound}` : '🏛️ UJIAN CAT BKN'}
          </span>
          <div>
            <h4>${escapeHtml(ex.title)}</h4>
            <small>${escapeHtml(ex.subtitle)} • 🔒 Kunci &amp; Pembahasan dibuka setelah selesai dinilai</small>
          </div>
        </div>

        <div class="cpns-exam-controls-right">
          <div class="cpns-timer-box">
            <span>⏱️</span>
            <strong id="cpns-timer-clock" class="${ex.remainingSec <= 300 ? 'cpns-timer-urgent' : ''}">${formatTime(ex.remainingSec)}</strong>
          </div>
          <div class="cpns-progress-chip">
            ✅ <strong>${answeredCount}</strong> / ${total}
          </div>
          <button type="button" class="cpns-btn-finish" onclick="cpnsOpenConfirmFinish()">
            📊 Selesai &amp; Nilai
          </button>
          <button type="button" class="cpns-btn-exit" onclick="cpnsExitExam()" title="Kembali ke Dashboard CPNS">
            ✕
          </button>
        </div>
      </div>

      <!-- EXAM WORKSPACE (2 COLUMNS: QUESTION LEFT + NAVIGATOR RIGHT) -->
      <div class="cpns-exam-layout">
        <!-- LEFT: ACTIVE QUESTION CARD -->
        <div class="cpns-question-card">
          <div class="cpns-q-meta-bar">
            <span class="cpns-q-num-pill">Soal ${ex.currentIndex + 1} dari ${total}</span>
            <span class="cpns-q-sub-badge ${subCls}">${q.subtest}</span>
            <span class="cpns-q-topic-badge">📌 ${escapeHtml(q.topic)}</span>
            ${q.isDynamic ? `<span class="cpns-q-dyn-badge">✨ Soal Baru Realtime</span>` : ""}
            <span class="cpns-q-diff-badge">${escapeHtml(q.difficulty || (q.subtest === 'TKP' ? 'Skor 1–5' : 'HOTS'))}</span>
          </div>

          <div class="cpns-q-stem">
            ${escapeHtml(q.question)}
          </div>

          ${renderCpnsDiagram(q.diagramId, q.dynamicSpec)}

          <!-- OPTIONS A - E (NO KEY / NO RIGHT-WRONG REVEALED!) -->
          <div class="cpns-options-list">
            ${q.options.map((optText, oi) => {
              const letter = LETTERS[oi];
              const isChosen = currentAns === letter;
              return `
                <button type="button"
                        class="cpns-option-btn ${isChosen ? 'selected' : ''}"
                        onclick="cpnsSelectOption('${letter}')">
                  <span class="cpns-opt-letter">${letter}</span>
                  <span class="cpns-opt-text">${escapeHtml(optText)}</span>
                  ${isChosen ? `<span class="cpns-opt-chosen-dot">● Dipilih</span>` : ""}
                </button>
              `;
            }).join("")}
          </div>

          <!-- BOTTOM ACTION BAR -->
          <div class="cpns-q-footer">
            <button type="button" class="cpns-nav-btn" onclick="cpnsJumpTo(${ex.currentIndex - 1})" ${ex.currentIndex === 0 ? 'disabled' : ''}>
              ◀ Soal Sebelumnya
            </button>

            <button type="button" class="cpns-flag-btn ${isFlagged ? 'active' : ''}" onclick="cpnsToggleFlag()">
              🚩 ${isFlagged ? 'Ditandai Ragu-Ragu' : 'Tandai Ragu-Ragu'}
            </button>

            ${ex.currentIndex < total - 1 ? `
              <button type="button" class="cpns-nav-btn primary" onclick="cpnsJumpTo(${ex.currentIndex + 1})">
                Soal Berikutnya ▶
              </button>
            ` : `
              <button type="button" class="cpns-nav-btn finish" onclick="cpnsOpenConfirmFinish()">
                ✅ Selesai &amp; Nilai Sekarang!
              </button>
            `}
          </div>
        </div>

        <!-- RIGHT: QUESTION NUMBER NAVIGATOR -->
        <aside class="cpns-navigator-panel">
          <div class="cpns-nav-panel-head">
            <h4>🗺️ Peta Nomor Soal</h4>
            <div class="cpns-nav-filter-row">
              ${["ALL", "TWK", "TIU", "TKP"].map(sf => `
                <button type="button" class="cpns-nav-filter-btn ${ex.navFilter === sf ? 'active' : ''}" onclick="cpnsSetNavFilter('${sf}')">
                  ${sf === "ALL" ? "Semua" : sf}
                </button>
              `).join("")}
            </div>
          </div>

          <div class="cpns-nav-grid">
            ${filteredIndices.map(({ item, idx }) => {
              const isCurr = idx === ex.currentIndex;
              const isAns = !!ex.answers[item.id];
              const isFlg = !!ex.flagged[item.id];
              let cls = "cpns-num-tile";
              if (isCurr) cls += " current";
              else if (isFlg) cls += " flagged";
              else if (isAns) cls += " answered";
              return `
                <button type="button" class="${cls}" onclick="cpnsJumpTo(${idx})" title="Soal ${idx + 1} (${item.subtest})">
                  ${idx + 1}
                </button>
              `;
            }).join("")}
          </div>

          <div class="cpns-nav-legend">
            <span><i class="lg-dot current"></i> Aktif</span>
            <span><i class="lg-dot answered"></i> Dijawab (${answeredCount})</span>
            <span><i class="lg-dot flagged"></i> Ragu</span>
            <span><i class="lg-dot empty"></i> Kosong (${unansweredCount})</span>
          </div>

          <div class="cpns-exam-reminder">
            🔒 <strong>Mode CAT BKN Asli:</strong> Kunci jawaban, analisis kelemahan, materi warna-warni, &amp; tryout adaptif langsung muncul begitu kamu klik <em>Selesai &amp; Nilai</em>!
          </div>
        </aside>
      </div>

      <!-- CONFIRM SUBMIT MODAL -->
      ${ex.showConfirmModal ? `
        <div class="cpns-modal-backdrop">
          <div class="cpns-confirm-modal">
            <div class="cpns-modal-emoji">📊</div>
            <h3>Selesai &amp; Nilai Tryout Sekarang?</h3>
            <p>
              Kamu telah menjawab <strong>${answeredCount} dari ${total} soal</strong>.
              ${unansweredCount > 0 ? `<br><span class="cpns-warn-txt">⚠️ Masih ada <strong>${unansweredCount} soal belum dijawab</strong> (bernilai 0).</span>` : "<br>🎉 Semua soal sudah terisi lengkap!"}
            </p>
            <p class="cpns-modal-sub">
              Setelah dinilai, kamu akan langsung mendapatkan <strong>Skor Passing Grade</strong>, <strong>Peta Kelemahan Materi</strong>, <strong>Materi &amp; Hafalan Warna-Warni Realtime</strong>, <strong>Kunci &amp; Pembahasan Lengkap</strong>, dan <strong>Tryout Adaptif Baru</strong>!
            </p>
            <div class="cpns-modal-actions">
              <button type="button" class="cpns-nav-btn" onclick="cpnsCloseConfirmFinish()">◀ Kembali Cek Soal</button>
              <button type="button" class="cpns-btn-finish" onclick="cpnsFinishAndGrade(false)">✅ Ya, Nilai Sekarang!</button>
            </div>
          </div>
        </div>
      ` : ""}
    `;
  }

  // ===================================================================
  // VIEW 3: RAPOR DIAGNOSTIK + ARAHAN + MATERI WARNA-WARNI + TRYOUT ADAPTIF + PEMBAHASAN
  // ===================================================================
  function renderResultView() {
    const res = cpnsState.lastResult;
    if (!res) return renderHubView();

    const materials = window.CPNS_STUDY_MATERIALS || {};
    const weakTopics = res.topicStats.filter(t => t.status === "weak");
    const mediumTopics = res.topicStats.filter(t => t.status === "medium");
    const strongTopics = res.topicStats.filter(t => t.status === "strong");

    // Topics to showcase in Realtime Study Material section
    const priorityStats = [...weakTopics, ...mediumTopics];
    const displayStats = cpnsState.showAllMaterialsInResult
      ? res.topicStats
      : (priorityStats.length > 0 ? priorityStats : res.topicStats.slice(0, 4));

    // Adaptive progress comparison (if adaptive round)
    const improvedTopics = res.topicStats.filter(t => t.delta !== null);

    // Filter review items
    const filteredReview = res.details.filter(d => {
      if (cpnsState.reviewFilter === "wrong") return !d.isPerfect;
      if (cpnsState.reviewFilter === "correct") return d.isPerfect;
      if (["TWK", "TIU", "TKP"].includes(cpnsState.reviewFilter)) return d.question.subtest === cpnsState.reviewFilter;
      return true;
    });

    // Build personalized coaching directions
    const directions = [];
    ["TWK", "TIU", "TKP"].forEach(sub => {
      const st = res.subStats[sub];
      if (st.count > 0 && !st.passed) {
        const gap = st.pg - st.score;
        directions.push(`🎯 <strong>Prioritas Passing Grade ${sub}:</strong> Skor ${sub} kamu saat ini <strong>${st.score}</strong> (butuh <strong>+${gap} poin lagi</strong> untuk tembus ambang batas ${st.pg}).`);
      }
    });
    if (weakTopics.length > 0) {
      directions.push(`🔴 <strong>Fokus Zona Merah (${weakTopics.length} Materi):</strong> Pelajari dan hafalkan poin stabilo pada topik <em>${weakTopics.map(t => t.topic).join(", ")}</em> terlebih dahulu sebelum lanjut tryout adaptif.`);
    }
    if (mediumTopics.length > 0) {
      directions.push(`🟡 <strong>Asah Zona Kuning (${mediumTopics.length} Materi):</strong> Kamu sudah paham dasarnya di <em>${mediumTopics.map(t => t.topic).join(", ")}</em> — cukup latih trik cepat (Carcep) dan hindari jebakan soal.`);
    }
    if (weakTopics.length === 0 && mediumTopics.length === 0) {
      directions.push(`🏆 <strong>Luar Biasa! Semua Materi Sudah Hijau!</strong> Pertahankan ketajamanmu dengan mengambil Tryout Adaptif HOTS atau paket Bab berikutnya agar makin siap menghadapi CAT BKN 2026!`);
    } else {
      directions.push(`🚀 <strong>Langkah Wajib Berikutnya:</strong> Setelah membaca ringkasan materi warna-warni di bawah selama 5–10 menit, langsung klik tombol <strong>"Buat Tryout Adaptif Baru"</strong> agar sistem menguji ulang topik lemahmu dengan soal-soal BARU!`);
    }

    return `
      <!-- TOP BAR -->
      <div class="cpns-result-topbar">
        <button type="button" class="cpns-nav-btn" onclick="cpnsGoView('hub')">⬅️ Kembali ke Hub CPNS</button>
        ${renderFontBar()}
      </div>

      <!-- A. SCOREBOARD BANNER -->
      <div class="cpns-score-hero ${res.overallPassed ? 'passed' : 'needs-work'}">
        <div class="cpns-score-badge-top">
          ${res.overallPassed ? '🎉 SELAMAT! LULUS AMBANG BATAS (PASSING GRADE)!' : '💪 TERUS SEMANGAT! AYO PERBAIKI ZONA MERAHMU SEKARANG!'}
        </div>
        <h2 class="cpns-calligraphy-title">
          ${res.isAdaptive ? `Hasil Tryout Adaptif Putaran #${res.adaptiveRound}` : `Rapor Hasil ${escapeHtml(res.title)}`}
        </h2>
        <p class="cpns-score-subtitle">
          ${escapeHtml(res.subtitle)} • ⏱️ Waktu Pengerjaan: <strong>${formatTime(res.timeSpentSec)}</strong>
          ${res.autoTimeout ? ' • (Waktu Habis Otomatis)' : ''}
        </p>

        <div class="cpns-score-cards-row">
          <div class="cpns-score-tile total">
            <span class="st-label">🏆 SKOR TOTAL</span>
            <div class="st-big">${res.totalScore} <span>/ ${res.totalMax}</span></div>
            <div class="st-sub">Akurasi Keseluruhan: <strong>${res.totalPct}%</strong></div>
          </div>

          ${["TWK", "TIU", "TKP"].map(sub => {
            const st = res.subStats[sub];
            if (st.count === 0) return "";
            const pct = Math.round((st.score / st.maxScore) * 100);
            return `
              <div class="cpns-score-tile ${sub.toLowerCase()} ${st.passed ? 'pg-ok' : 'pg-low'}">
                <span class="st-label">${sub === 'TWK' ? '🇮🇩 TWK' : (sub === 'TIU' ? '🧠 TIU' : '🤝 TKP')} (${st.count} Soal)</span>
                <div class="st-big">${st.score} <span>/ ${st.maxScore}</span></div>
                <div class="st-pg-bar">
                  <div class="st-pg-fill" style="width: ${pct}%;"></div>
                </div>
                <div class="st-sub">
                  Target PG: <strong>${st.pg}</strong> •
                  <strong class="${st.passed ? 'txt-ok' : 'txt-fail'}">${st.passed ? '✅ LULUS PG' : '❌ BELUM PG'}</strong>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- ADAPTIVE GROWTH COMPARISON (SHOWN AFTER ADAPTIVE ROUND!) -->
      ${res.isAdaptive && improvedTopics.length > 0 ? `
        <div class="cpns-growth-card">
          <h3>📈 Bukti Perkembanganmu di Putaran Adaptif #${res.adaptiveRound}!</h3>
          <p>Perbandingan penguasaan materimu pada topik yang sebelumnya masih kurang:</p>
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

      <!-- B. DIAGNOSTIK KELEMAHAN PER SUB-MATERI -->
      <div class="cpns-diagnostic-card">
        <div class="cpns-card-header-flex">
          <div>
            <h3>🔍 Analisis Kelemahan &amp; Kekuatan Per Materi</h3>
            <p>Diurutkan otomatis dari materi yang <strong>paling perlu kamu kuatkan (Zona Merah 🔴)</strong> hingga yang sudah kuat (Zona Hijau 🟢):</p>
          </div>
          <div class="cpns-zone-pills">
            <span class="zp red">🔴 Lemah: ${weakTopics.length}</span>
            <span class="zp yellow">🟡 Cukup: ${mediumTopics.length}</span>
            <span class="zp green">🟢 Kuat: ${strongTopics.length}</span>
          </div>
        </div>

        <div class="cpns-topic-bars-grid">
          ${res.topicStats.map(ts => {
            const zoneLabel = ts.status === "weak" ? "🔴 Perlu Belajar Ulang" : (ts.status === "medium" ? "🟡 Perlu Latihan Trik" : "🟢 Sudah Kuat");
            return `
              <div class="cpns-topic-bar-item zone-${ts.status}">
                <div class="tbi-top">
                  <span class="tbi-name">
                    <span class="tbi-sub">${ts.subtest}</span> ${escapeHtml(ts.topic)}
                  </span>
                  <span class="tbi-val">${ts.score}/${ts.maxScore} (${ts.pct}%)</span>
                </div>
                <div class="tbi-track">
                  <div class="tbi-fill zone-${ts.status}" style="width: ${ts.pct}%;"></div>
                </div>
                <div class="tbi-foot">
                  <span>${zoneLabel}</span>
                  <span>${ts.subtest === 'TKP' ? `Skor 5: ${ts.perfect}/${ts.count} soal` : `Benar: ${ts.perfect}/${ts.count} soal`}</span>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- C. ARAHAN BELAJAR PERSONAL REALTIME -->
      <div class="cpns-roadmap-card">
        <h3>🧭 Arahan Belajar Kedepannya (Rencana Aksi Personalmu)</h3>
        <ul class="cpns-roadmap-list">
          ${directions.map(d => `<li>${d}</li>`).join("")}
        </ul>
      </div>

      <!-- D. MATERI & HAFALAN CERIA WARNA-WARNI REALTIME -->
      <div class="cpns-realtime-materials-section">
        <div class="cpns-card-header-flex">
          <div>
            <h3 class="cpns-calligraphy-sub">🌈 Ringkasan Materi &amp; Poin Wajib Hafal (Dibuat Realtime Untukmu!)</h3>
            <p>
              ${priorityStats.length > 0 && !cpnsState.showAllMaterialsInResult
                ? `Menampilkan <strong>${displayStats.length} modul materi warna-warni</strong> khusus topik yang masih di Zona Merah &amp; Kuning hasil tryoutmu barusan!`
                : `Menampilkan seluruh <strong>${displayStats.length} modul materi</strong> dari tryout ini!`}
            </p>
          </div>
          ${priorityStats.length > 0 && priorityStats.length < res.topicStats.length ? `
            <button type="button" class="cpns-cta-secondary" onclick="cpnsToggleAllMaterialsResult()">
              ${cpnsState.showAllMaterialsInResult ? '🎯 Tampilkan Hanya Topik Lemah' : `📚 Lihat Semua ${res.topicStats.length} Topik`}
            </button>
          ` : ""}
        </div>

        <div class="cpns-materials-grid">
          ${displayStats.map(ts => renderMaterialCard(ts.topic, materials[ts.topic], ts)).join("")}
        </div>
      </div>

      <!-- E. BINTANG UTAMA: GENERATOR TRYOUT ADAPTIF REALTIME! -->
      <div class="cpns-adaptive-launch-card">
        <div class="cpns-adapt-sparkle">🚀✨🎯</div>
        <h3 class="cpns-calligraphy-sub">Siap Naik Level Sekarang? Buat Tryout Adaptif Baru!</h3>
        <p class="cpns-adapt-desc">
          Sudah baca materi &amp; poin hafalan warna-warni di atas? Klik tombol di bawah — sistem akan
          <strong>langsung meracik Tryout BARU secara realtime</strong> dengan <strong>soal-soal yang BERBEDA</strong>
          (diambil dari bank soal belum pernah kamu lihat + generator soal baru otomatis) yang
          <strong>100% menargetkan materi kelemahanmu tadi!</strong>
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

      <!-- F. KUNCI JAWABAN & PEMBAHASAN LENGKAP (BARU TERBUKA SETELAH DINILAI!) -->
      <div class="cpns-review-section">
        <div class="cpns-card-header-flex">
          <div>
            <h3>🔑 Kunci Jawaban &amp; Pembahasan Lengkap</h3>
            <p>Pelajari alasan logis setiap soal agar tidak mengulangi kesalahan yang sama!</p>
          </div>
          <div class="cpns-review-filters">
            ${[
              { k: "wrong", lbl: `❌ Perlu Diperbaiki (${res.details.filter(d => !d.isPerfect).length})` },
              { k: "correct", lbl: `✅ Sempurna (${res.details.filter(d => d.isPerfect).length})` },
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

        <div class="cpns-review-list">
          ${filteredReview.length === 0 ? `
            <div class="cpns-empty-review">🎉 Tidak ada soal pada filter ini! Mantap sekali!</div>
          ` : filteredReview.map(d => {
            const q = d.question;
            const isTkp = q.subtest === "TKP";
            return `
              <div class="cpns-review-item ${d.isPerfect ? 'rev-ok' : 'rev-wrong'}">
                <div class="rev-head">
                  <span class="rev-num">Soal #${d.index + 1}</span>
                  <span class="cpns-q-sub-badge ${q.subtest.toLowerCase()}">${q.subtest}</span>
                  <span class="rev-topic">${escapeHtml(q.topic)}</span>
                  <span class="rev-score-tag ${d.isPerfect ? 'ok' : 'bad'}">
                    ${d.isPerfect ? `✅ +${d.earned} Poin` : `❌ Dapat +${d.earned} / 5 Poin`}
                  </span>
                </div>

                <div class="rev-question">${escapeHtml(q.question)}</div>
                ${renderCpnsDiagram(q.diagramId, q.dynamicSpec)}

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
                    return `
                      <div class="${cls}">
                        <span class="rev-opt-ltr">${ltr}</span>
                        <span class="rev-opt-txt">${escapeHtml(optTxt)}</span>
                        <span class="rev-opt-tags">
                          ${isTkp ? `<em class="tkp-pts p${tkpVal}">Skor ${tkpVal}</em>` : ""}
                          ${isKey ? `<strong class="tag-key">✓ Kunci${isTkp ? ' (5)' : ''}</strong>` : ""}
                          ${isUser ? `<strong class="tag-you">👈 Jawabanmu</strong>` : ""}
                        </span>
                      </div>
                    `;
                  }).join("")}
                </div>

                <div class="rev-explanation">
                  <strong>💡 Pembahasan:</strong> ${escapeHtml(q.explanation)}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  // ===================================================================
  // VIEW 4: PUSTAKA LENGKAP 21 MATERI & HAFALAN WARNA-WARNI
  // ===================================================================
  function renderMaterialsView() {
    const materials = window.CPNS_STUDY_MATERIALS || {};
    const q = (cpnsState.materialSearch || "").toLowerCase().trim();
    const subF = cpnsState.materialSubtestFilter || "all";

    const entries = Object.entries(materials).filter(([k, m]) => {
      const matchSub = subF === "all" || m.subtest === subF;
      const matchQ = !q ||
        m.title.toLowerCase().includes(q) ||
        m.ringkasan.toLowerCase().includes(q) ||
        (m.wajibHafal || []).some(w => w.toLowerCase().includes(q));
      return matchSub && matchQ;
    });

    return `
      <div class="cpns-result-topbar">
        <button type="button" class="cpns-nav-btn" onclick="cpnsGoView('hub')">⬅️ Kembali ke Hub Tryout CPNS</button>
        ${renderFontBar()}
      </div>

      <div class="cpns-hero-banner compact">
        <h2 class="cpns-calligraphy-title">🌈 Pustaka Ringkasan Materi &amp; Hafalan CPNS 2026/2027</h2>
        <p class="cpns-hero-desc">
          Disusun ceria penuh warna &amp; highlight stabilo dari gabungan E-Book <strong>Sukses CPNS 2026/2027 (JadiASN)</strong>
          dan <strong>Arsip HOTS Bab 28–30</strong> agar poin-poin penting langsung nempel di ingatan!
        </p>

        <div class="cpns-mat-toolbar">
          <div class="cpns-mat-filter-pills">
            ${[
              { k: "all", lbl: "🌈 Semua (21)" },
              { k: "TWK", lbl: "🇮🇩 TWK (8)" },
              { k: "TIU", lbl: "🧠 TIU (7)" },
              { k: "TKP", lbl: "🤝 TKP (6)" }
            ].map(p => `
              <button type="button" class="cpns-rev-pill ${subF === p.k ? 'active' : ''}" onclick="cpnsSetMaterialFilter('${p.k}')">
                ${p.lbl}
              </button>
            `).join("")}
          </div>
          <input type="text"
                 class="cpns-mat-search"
                 placeholder="🔍 Cari pasal UUD, pecahan istimewa, towew, EYD, TKP..."
                 value="${escapeHtml(cpnsState.materialSearch || '')}"
                 oninput="cpnsSearchMaterials(this.value)" />
        </div>
      </div>

      <div class="cpns-materials-grid">
        ${entries.length > 0
          ? entries.map(([topicName, mat]) => renderMaterialCard(topicName, mat, null)).join("")
          : `<div class="cpns-empty-review">Tidak ada materi yang cocok dengan pencarianmu.</div>`}
      </div>
    `;
  }

  // ===================================================================
  // MAIN RENDER ENTRYPOINT
  // ===================================================================
  window.renderCpnsStudio = function() {
    const container = document.getElementById("cpns-content-area");
    if (!container) return;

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
