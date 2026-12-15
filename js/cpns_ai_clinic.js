/* ============================================================================
   CPNS_AI_CLINIC.JS — KLINIK AI REALTIME, SIMULATOR RUMUS UNIVERSAL,
   GENERATOR SOAL NUMERIK TAK TERBATAS (ANGKA FRESH), & AI TUTOR CPNS (v37.0)
   ============================================================================ */
(function () {
  "use strict";

  const GEMINI_KEY_STORAGE = "kodi_gemini_free_api_key_v1";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function rInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function fmtNum(n) {
    if (Number.isInteger(n)) return n.toLocaleString("id-ID");
    return Number(n.toFixed(2)).toLocaleString("id-ID");
  }

  function fmtRp(n) {
    return "Rp" + Math.round(n).toLocaleString("id-ID");
  }

  function gcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { const t = a % b; a = b; b = t; }
    return a || 1;
  }

  // ==========================================================================
  // 1. STATE KLINIK AI REALTIME
  // ==========================================================================
  const clinicState = window.cpnsClinicState = {
    activeTopic: "Numerik - Perbandingan Kuantitatif",
    activeMode: "formulas", // 'formulas' | 'drill' | 'chat'
    simSeeds: {},           // formulaId -> live generated example object
    drillTopic: "Numerik - Perbandingan Kuantitatif",
    drillCount: 10,
    drillQuestions: [],
    drillIndex: 0,
    drillAnswers: {},       // idx -> chosenLetter
    drillRevealed: {},      // idx -> true
    chatHistory: [],        // [{ role: 'user'|'ai', html, text }]
    chatBusy: false,
    showGeminiBox: false
  };

  // ==========================================================================
  // 2. KITAB RUMUS SAKTI UNIVERSAL (BERLAKU SEMUA ANGKA!) + SIMULATOR LIVE
  // ==========================================================================
  const FORMULA_LIBRARY = {
    "Numerik - Perbandingan Kuantitatif": {
      subtest: "TIU",
      headline: "Kitab Rumus Sakti Perbandingan Kuantitatif (X vs Y) — Berlaku Semua Angka!",
      intro: "Kunci lolos Perbandingan Kuantitatif bukan menghitung panjang, melainkan mengenali 12 POLA PASTI dan menguji jebakan 'Hubungan X dan Y tidak dapat ditentukan' dalam < 15 detik!",
      traps: [
        "🔥 WAJIB UJI 4 ANGKA SAKTI (0, 1, −2, ½) jika soal cuma bilang 'x > y' atau 'p ≠ 0' tanpa keterangan bilangan bulat positif!",
        "🔥 Awas jebakan kuadrat: jika x² = 16, maka x bisa +4 ATAU −4! Dibandingkan dengan y = 4 ➔ X ≤ Y (atau Tidak Dapat Ditentukan jika opsi hanya X>Y, X<Y, X=Y)!",
        "🔥 Awas perkalian angka negatif: jika a > b lalu dikali bilangan negatif, tanda pertidaksamaan WAJIB DIBALIK!",
        "🔥 Jangan pernah mengasumsikan bangun datar digambar sesuai skala; selalu gunakan rumus luas/keliling atau syarat sisi segitiga (a + b > c)!"
      ],
      formulas: [
        {
          id: "pk-komutatif",
          tag: "POLA 1 • 3 DETIK!",
          title: "Persen Komutatif: a% dari b SELALU SAMA dengan b% dari a",
          formula: "a% × b  =  (a × b) / 100  =  b% × a",
          when: "Setiap kali X dan Y berisi perkalian persen yang angkanya ditukar atau punya hasil kali pembilang sama.",
          simulate() {
            const a = pick([12, 15, 18, 24, 32, 36, 45, 64]);
            const b = pick([25, 35, 50, 75, 80, 125]);
            const mode = pick(["eq", "gt", "lt"]);
            const extra = mode === "eq" ? 0 : pick([2, 4, 5]);
            const b2 = mode === "gt" ? b - extra : (mode === "lt" ? b + extra : b);
            const xVal = (a * b) / 100;
            const yVal = (b2 * a) / 100;
            const rel = xVal === yVal ? "X = Y" : (xVal > yVal ? "X > Y" : "X < Y");
            return {
              soal: `Diketahui X = ${a}% dari ${b} dan Y = ${b2}% dari ${a}. Bagaimana hubungan X dan Y?`,
              steps: `Langsung bandingkan hasil kali angkanya tanpa bagi 100! X ➔ ${a} × ${b} = ${fmtNum(a * b)} (${fmtNum(xVal)}), Y ➔ ${b2} × ${a} = ${fmtNum(b2 * a)} (${fmtNum(yVal)}).`,
              answer: rel
            };
          }
        },
        {
          id: "pk-silang",
          tag: "POLA 2 • KALI SILANG",
          title: "Bandingkan Pecahan Beda Penyebut Tanpa Mengubah ke Desimal!",
          formula: "a/b  vs  c/d   ⟺   (a × d)  vs  (c × b)   [syarat b, d > 0]",
          when: "Membandingkan dua pecahan a/b dan c/d (termasuk pecahan campuran atau pecahan angka besar).",
          simulate() {
            const b = pick([7, 8, 9, 11, 12, 13, 15]);
            const d = pick([6, 9, 10, 11, 14, 16].filter(v => v !== b));
            const a = rInt(2, b - 1);
            const c = rInt(2, d - 1);
            const left = a * d;
            const right = c * b;
            const rel = left > right ? "X > Y" : (left < right ? "X < Y" : "X = Y");
            return {
              soal: `Diketahui X = ${a}/${b} dan Y = ${c}/${d}. Tentukan hubungan X dan Y!`,
              steps: `Trik Kali Silang Kilat: ruas kiri (X) = ${a} × ${d} = ${left}, ruas kanan (Y) = ${c} × ${b} = ${right}. Karena ${left} ${left > right ? ">" : (left < right ? "<" : "=")} ${right}, maka selesai dalam 4 detik!`,
              answer: rel
            };
          }
        },
        {
          id: "pk-tdd",
          tag: "POLA 3 • JEBAKAN MAUT BKN!",
          title: "Trik 4 Angka Sakti Deteksi 'Hubungan X dan Y Tidak Dapat Ditentukan'",
          formula: "Uji dengan { 0,  1,  −2,  ½ }  ➔  Jika 2 uji memberi hasil BEDA (> dan <), PASTI TIDAK DAPAT DITENTUKAN!",
          when: "Soal hanya memberi syarat umum (misal 'a > b', 'x² = k', 'p·q < 0') tanpa batas positif/bulat.",
          simulate() {
            const variant = pick([0, 1, 2]);
            if (variant === 0) {
              const k = pick([4, 5, 6, 7, 9]);
              return {
                soal: `Diketahui x² = ${k * k} dan y = ${k}. Bagaimana hubungan X dan Y?`,
                steps: `AWAS JEBAKAN! x² = ${k * k} memiliki DUA akar: x = +${k} atau x = −${k}. Jika x = +${k} ➔ X = Y; jika x = −${k} ➔ X < Y. Karena ada 2 kemungkinan (X = Y dan X < Y), hubungan tunggal (X>Y / X<Y / X=Y) TIDAK dapat ditentukan (atau X ≤ Y)!`,
                answer: "Tidak Dapat Ditentukan (X ≤ Y)"
              };
            } else if (variant === 1) {
              return {
                soal: `Diketahui a > b (bilangan real). Jika X = a² dan Y = b², bagaimana hubungan X dan Y?`,
                steps: `Uji 2 angka sakti! Uji 1: a = 2, b = 1 ➔ X = 4, Y = 1 (X > Y). Uji 2: a = 1, b = −3 ➔ X = 1, Y = 9 (X < Y). Dua uji menghasilkan tanda berlawanan ➔ PASTI Tidak Dapat Ditentukan!`,
                answer: "Hubungan X dan Y Tidak Dapat Ditentukan"
              };
            } else {
              const m = pick([2, 3, 4]);
              return {
                soal: `Diketahui p > 0 dan q sembarang bilangan real. X = ${m}p + q dan Y = p + ${m}q. Hubungan X dan Y?`,
                steps: `Kurangkan: X − Y = ${m - 1}(p − q). Kita tahu p > 0, tapi q TIDAK diketahui (bisa q = 0 ➔ X > Y, atau q = 100p ➔ X < Y). Hasil berubah-ubah!`,
                answer: "Hubungan X dan Y Tidak Dapat Ditentukan"
              };
            }
          }
        },
        {
          id: "pk-selisih-kuadrat",
          tag: "POLA 4 • ALJABAR KILAT",
          title: "Rumus Selisih Kuadrat (Anti Hitung Ribuan!)",
          formula: "a² − b²  =  (a − b) × (a + b)",
          when: "Muncul pengurangan dua bilangan kuadrat besar (misal 205² − 195² atau 87² − 13²).",
          simulate() {
            const mid = pick([50, 100, 150, 200, 250, 300]);
            const d = pick([2, 3, 4, 5, 6, 8]);
            const a = mid + d;
            const b = mid - d;
            const xVal = (a - b) * (a + b);
            const diff = pick([-200, 0, 200]);
            const yVal = xVal + diff;
            const rel = xVal > yVal ? "X > Y" : (xVal < yVal ? "X < Y" : "X = Y");
            return {
              soal: `Diketahui X = ${a}² − ${b}² dan Y = ${fmtNum(yVal)}. Bagaimana hubungan X dan Y?`,
              steps: `JANGAN kuadratkan manual! Pakai a² − b² = (a − b)(a + b) = (${a} − ${b})(${a} + ${b}) = ${a - b} × ${a + b} = ${fmtNum(xVal)}. Bandingkan dengan Y = ${fmtNum(yVal)}.`,
              answer: rel
            };
          }
        },
        {
          id: "pk-berbalik",
          tag: "POLA 5 • TABEL X vs Y",
          title: "Perbandingan Berbalik Nilai & Senilai dalam Tabel X vs Y",
          formula: "Senilai: X/Y tetap (kali silang)  |  Berbalik Nilai (Pekerja↔Hari, Kecepatan↔Waktu): A₁ × B₁ = A₂ × B₂",
          when: "Soal tabel 2 kolom X & Y menanyakan waktu kerja, jumlah pekerja, kecepatan, atau stok pakan.",
          simulate() {
            const p1 = pick([8, 10, 12, 15, 18, 20]);
            const t1 = pick([6, 9, 12, 15, 18, 24]);
            const prod = p1 * t1;
            const divs = [4, 5, 6, 8, 9, 10, 12, 15, 16, 18, 20, 24, 30].filter(v => v !== p1 && prod % v === 0);
            const p2 = pick(divs.length ? divs : [p1]);
            const xVal = prod / p2;
            const yVal = xVal + pick([-2, 0, 2, 3]);
            const rel = xVal > yVal ? "X > Y" : (xVal < yVal ? "X < Y" : "X = Y");
            return {
              soal: `Proyek selesai oleh ${p1} pekerja dalam ${t1} hari. X = lama pengerjaan jika dikerjakan ${p2} pekerja; Y = ${yVal} hari.`,
              steps: `Makin banyak pekerja ➔ hari makin SEDIKIT (berbalik nilai!). Pakai rumus lurus: P₁ × H₁ = P₂ × H₂ ➔ ${p1} × ${t1} = ${p2} × X ➔ X = ${prod} / ${p2} = ${xVal} hari. Bandingkan dengan Y = ${yVal} hari.`,
              answer: rel
            };
          }
        },
        {
          id: "pk-diskon",
          tag: "POLA 6 • DISKON BERTINGKAT",
          title: "Diskon Ganda d₁% + d₂% SELALU Lebih Kecil dari (d₁ + d₂)%!",
          formula: "Diskon Efektif  =  d₁ + d₂ − (d₁ × d₂) / 100   |   Harga Bayar = Awal × (1 − d₁%) × (1 − d₂%)",
          when: "Membandingkan diskon tunggal (misal 50%) vs diskon bertingkat (misal 30% + 20%) di X vs Y.",
          simulate() {
            const d1 = pick([20, 25, 30, 40]);
            const d2 = pick([10, 20, 25, 30]);
            const eff = d1 + d2 - (d1 * d2) / 100;
            const single = d1 + d2;
            return {
              soal: `Barang harga sama. X = harga bayar setelah diskon tunggal ${single}%; Y = harga bayar setelah diskon ganda ${d1}% + ${d2}%.`,
              steps: `Diskon ganda ${d1}% + ${d2}% = ${d1} + ${d2} − (${d1}×${d2})/100 = ${fmtNum(eff)}% (LEBIH KECIL dari diskon tunggal ${single}%!). Karena potongan Y lebih kecil, harga bayar Y PASTI lebih mahal ➔ X < Y!`,
              answer: "X < Y"
            };
          }
        },
        {
          id: "pk-linier",
          tag: "POLA 7 • SISTEM PERSAMAAN",
          title: "Eliminasi Kilat Nilai X dan Y dari 2 Persamaan Linier",
          formula: "Samakan 1 koefisien ➔ kurangkan/jumlahkan ➔ langsung dapat (X − Y) atau nilai X & Y!",
          when: "Diberikan dua persamaan seperti ax + by = c dan dx + ey = f, lalu diminta hubungan X dan Y.",
          simulate() {
            const x = rInt(3, 12);
            const y = rInt(3, 12);
            const c1 = 2 * x + y;
            const c2 = x + 2 * y;
            const rel = x > y ? "X > Y" : (x < y ? "X < Y" : "X = Y");
            return {
              soal: `Diketahui 2X + Y = ${c1} dan X + 2Y = ${c2}. Bagaimana hubungan X dan Y?`,
              steps: `Trik 3 Detik (Langsung Kurangkan Persamaan 1 − Persamaan 2!): (2X + Y) − (X + 2Y) = ${c1} − ${c2} ➔ X − Y = ${c1 - c2}. ${c1 - c2 > 0 ? "Hasil positif ➔ X > Y!" : (c1 - c2 < 0 ? "Hasil negatif ➔ X < Y!" : "Hasil nol ➔ X = Y!")} (Cek: X=${x}, Y=${y}).`,
              answer: rel
            };
          }
        },
        {
          id: "pk-harga-awal",
          tag: "POLA 8 • UNTUNG/RUGI",
          title: "Cari Harga Awal Sebelum Untung / Rugi / Diskon",
          formula: "Harga Awal  =  Harga Akhir ÷ (1 + %Untung)   atau   Harga Akhir ÷ (1 − %Rugi/Diskon)",
          when: "Diketahui harga jual setelah untung/rugi/diskon lalu dibanding dengan modal X atau Y.",
          simulate() {
            const pct = pick([10, 20, 25]);
            const modal = pick([80000, 100000, 120000, 160000, 200000]);
            const jual = modal * (100 + pct) / 100;
            const yVal = modal + pick([-10000, 0, 10000]);
            const rel = modal > yVal ? "X > Y" : (modal < yVal ? "X < Y" : "X = Y");
            return {
              soal: `Barang dijual ${fmtRp(jual)} dan sudah mendapat untung ${pct}%. X = harga beli (modal) barang; Y = ${fmtRp(yVal)}.`,
              steps: `JANGAN dikurangi ${pct}% dari harga jual! Pakai rumus wajib: Modal = Harga Jual ÷ (100% + ${pct}%) = ${fmtRp(jual)} ÷ ${100 + pct}% = ${fmtRp(modal)}. Bandingkan dengan Y = ${fmtRp(yVal)}.`,
              answer: rel
            };
          }
        },
        {
          id: "pk-linear-bkn",
          tag: "POLA 9 • GAYA ASLI AL FAIZ / BKN!",
          title: "Opsi Pertidaksamaan & Persamaan Linear (2X > 3Y, 3X = 4Y, aX − bY = 0)",
          formula: "Hitung X & Y sederhana dulu (atau kali KPK penyebut bila A = B) ➔ substitusi langsung ke opsi aX vs bY!",
          when: "Opsi jawaban BKN tidak sekadar X > Y / X < Y, melainkan berbentuk 2X = Y, 3X < 2Y, 5A < 3B, atau 55x − 18y = 0!",
          simulate() {
            const x = pick([12, 18, 24, 30, 36]);
            const y = pick([8, 12, 15, 20, 21]);
            const lhs = 2 * x, rhs = 3 * y;
            const rel = lhs > rhs ? "2X > 3Y" : (lhs < rhs ? "2X < 3Y" : "2X = 3Y");
            return {
              soal: `Diketahui setelah disederhanakan diperoleh X = ${x} dan Y = ${y}. Bagaimana hubungan 2X dan 3Y?`,
              steps: `Jangan menebak dari X vs Y saja! Langsung substitusi ke koefisien opsi: 2X = 2 × ${x} = ${lhs}, sedangkan 3Y = 3 × ${y} = ${rhs}. Bandingkan ${lhs} vs ${rhs} ➔ ${rel}!`,
              answer: rel
            };
          }
        },
        {
          id: "pk-3data-2026",
          tag: "POLA 10 • 🆕 KISI-KISI BARU 2026!",
          title: "Perbandingan 3 Data Kuantitatif (X, Y, Z — KepmenPAN-RB 674/2026)",
          formula: "Ubah X, Y, Z ke angka sederhana (persen / selisih kuadrat / kali silang berpasangan) ➔ urutkan terkecil ke terbesar!",
          when: "KepmenPAN-RB No. 674/2026 resmi menyebut 'dua ATAU TIGA data kuantitatif' — tabel berisi 3 kolom X, Y, Z atau P, Q, R!",
          simulate() {
            const p = pick([20, 25, 30, 35, 40]);
            const base = pick([40, 60, 80]);
            const xVal = (p * base) / 100;
            const n = pick([6, 7, 8, 9, 10]);
            const yVal = (n + 1) * (n + 1) - n * n; // = 2n + 1
            const zVal = pick([12, 16, 18, 22, 24]);
            const arr = [{ k: "X", v: xVal }, { k: "Y", v: yVal }, { k: "Z", v: zVal }].sort((a, b) => a.v - b.v);
            const chain = arr.map((it, idx) => idx === 0 ? it.k : (it.v === arr[idx - 1].v ? ` = ${it.k}` : ` < ${it.k}`)).join("");
            return {
              soal: `Tiga kuantitas: X = ${p}% dari ${base}; Y = ${n + 1}² − ${n}²; Z = ${zVal}. Urutkan dari terkecil ke terbesar!`,
              steps: `Hitung kilat tiap kolom: X = ${p}% × ${base} = ${fmtNum(xVal)}; Y = (${n + 1}−${n})(${n + 1}+${n}) = ${yVal}; Z = ${zVal}. Urutkan nilainya (${arr.map(i => `${i.k}=${fmtNum(i.v)}`).join(", ")})!`,
              answer: chain
            };
          }
        },
        {
          id: "pk-xy-tanda",
          tag: "POLA 11 • SANG TUTOR ALJABAR TANDA!",
          title: "Aljabar Tanda (xy < 0 & y < x) + Coret Penambah/Pengurang Sama",
          formula: "xy < 0 dan y < x  ⟹  PASTI x > 0 & y < 0!   |   Angka penambah/pengurang sama di X & Y LANGSUNG CORET!",
          when: "Soal hanya memberi syarat tanda seperti xy < 0 & y < x (P = x − y vs Q = x + y), atau pecahan panjang berawalan angka sama (10 − 1/21 + 1/22).",
          simulate() {
            const x = pick([2, 3, 4, 5, 7]);
            const y = -pick([1, 2, 3, 4, 6]);
            return {
              soal: `Diketahui xy < 0 dan y < x. Bandingkan P = x − y dan Q = x + y! (Contoh uji acak: x = ${x}, y = ${y})`,
              steps: `Karena xy < 0 dan y < x, PASTI x positif & y negatif! Kurangkan P − Q = (x − y) − (x + y) = −2y > 0! Uji x = ${x}, y = ${y}: P = ${x - y} vs Q = ${x + y} ➔ SELALU P > Q!`,
              answer: "P > Q (berlaku untuk SEMUA angka memenuhi syarat!)"
            };
          }
        }
      ]
    },

    "Numerik - Soal Cerita": {
      subtest: "TIU",
      headline: "Kitab Rumus Sakti Soal Cerita Numerik — 100% Berlaku untuk Semua Angka!",
      intro: "Semua soal cerita BKN hanyalah 10 pola klasik yang diganti nama benda & angkanya. Kuasai 10 rumus universal di bawah ini + klik '🎲 Acak Angka Baru' sampai benar-benar nempel di kepala!",
      traps: [
        "🔥 Soal Proyek Terhenti: CEK apakah yang ditanya 'PEKERJA TAMBAHAN' atau 'TOTAL PEKERJA'! Selalu jumlahkan semua hari libur/terhenti!",
        "🔥 Soal Kecepatan Bolak-Balik: Rata-rata kecepatan BUKAN (v₁ + v₂)/2! Wajib pakai 2·v₁·v₂ / (v₁ + v₂)!",
        "🔥 Soal 3 Variabel (Mesin–Barang–Hari): Jangan pusing pakai 2 langkah! Pakai 1 rumus S-O-W: Objek / (Subjek × Waktu) = KONSTAN!",
        "🔥 Soal Umur: Perbandingan umur berubah setiap tahun, TAPI SELISIH UMUR dua orang SELALU TETAP SELAMANYA!"
      ],
      formulas: [
        {
          id: "sc-proyek",
          tag: "RUMUS SAKTI #1 • LANGGANAN BKN!",
          title: "Proyek Terhenti — Pekerja Tambahan",
          formula: "Tambahan Pekerja  =  (P_awal × Hari_Terhenti)  ÷  (Target − Sudah_Kerja − Hari_Terhenti)",
          when: "Pekerjaan dengan P pekerja dan target T hari, sudah jalan S hari lalu terhenti L hari, ingin selesai tepat waktu.",
          simulate() {
            const cases = [
              [18, 30, 12, 6], [20, 40, 10, 6], [24, 50, 14, 12],
              [15, 28, 8, 5], [16, 36, 12, 8], [30, 45, 15, 10], [12, 25, 10, 3]
            ];
            const [p, t, s, l] = pick(cases);
            const sisa = t - s - l;
            const add = (p * l) / sisa;
            return {
              soal: `Suatu proyek direncanakan selesai dalam ${t} hari oleh ${p} pekerja. Setelah dikerjakan ${s} hari, proyek terhenti ${l} hari. Berapa pekerja TAMBAHAN agar selesai tepat waktu?`,
              steps: `Sisa hari kerja = ${t} − ${s} − ${l} = ${sisa} hari. Masukkan rumus sakti: Tambahan = (${p} × ${l}) ÷ ${sisa} = ${p * l} ÷ ${sisa} = ${fmtNum(add)} orang! (Total pekerja = ${p + add} orang).`,
              answer: `${fmtNum(add)} pekerja tambahan`
            };
          }
        },
        {
          id: "sc-kerja-bersama",
          tag: "RUMUS SAKTI #2 • 5 DETIK!",
          title: "Kerja Bersama (2 Orang / 2 Pompa / 2 Mesin)",
          formula: "t_gabung  =  (A × B) ÷ (A + B)    |    3 pekerja:  1/t = 1/A + 1/B + 1/C",
          when: "Si A selesai dalam A jam, si B selesai dalam B jam. Berapa lama jika bekerja bersama-sama?",
          simulate() {
            const pairs = [[6, 3], [12, 4], [15, 10], [20, 5], [30, 20], [24, 8], [18, 9], [12, 6], [60, 20]];
            const [a, b] = pick(pairs);
            const res = (a * b) / (a + b);
            return {
              soal: `Pompa A mengisi kolam penuh dalam ${a} menit, sedangkan Pompa B dalam ${b} menit. Jika dinyalakan bersama, berapa menit kolam penuh?`,
              steps: `Langsung 'Kali dibagi Tambah': t = (${a} × ${b}) ÷ (${a} + ${b}) = ${a * b} ÷ ${a + b} = ${fmtNum(res)} menit! (Hasil PASTI lebih cepat dari pompa tercepat!).`,
              answer: `${fmtNum(res)} menit`
            };
          }
        },
        {
          id: "sc-sow",
          tag: "RUMUS SAKTI #3 • 3 VARIABEL!",
          title: "Rumus S-O-W (Subjek – Objek – Waktu)",
          formula: "Objek₁ ÷ (Subjek₁ × Waktu₁)  =  Objek₂ ÷ (Subjek₂ × Waktu₂)",
          when: "Ada 3 besaran sekaligus: penjahit–baju–hari, mesin–botol–jam, tukang–tembok–hari, sapi–rumput–hari!",
          simulate() {
            const s1 = pick([4, 5, 6, 8]);
            const w1 = pick([3, 4, 5, 6]);
            const rate = pick([2, 3, 4, 5]);
            const o1 = s1 * w1 * rate;
            const s2 = pick([6, 8, 9, 10, 12]);
            const w2 = pick([4, 5, 6, 7]);
            const o2 = s2 * w2 * rate;
            return {
              soal: `${s1} penjahit dapat membuat ${o1} baju dalam ${w1} hari. Berapa baju yang dapat dibuat ${s2} penjahit dalam ${w2} hari?`,
              steps: `Taruh OBJEK (baju) di atas, SUBJEK × WAKTU di bawah! ${o1} / (${s1}×${w1}) = O₂ / (${s2}×${w2}) ➔ ${rate} = O₂ / ${s2 * w2} ➔ O₂ = ${rate} × ${s2 * w2} = ${o2} baju!`,
              answer: `${o2} baju`
            };
          }
        },
        {
          id: "sc-papas",
          tag: "RUMUS SAKTI #4 • KECEPATAN",
          title: "Berpapasan (Berangkat Sama & Berangkat Beda Jam)",
          formula: "t_berpapasan  =  (Jarak_Total − Jarak_Duluan)  ÷  (v₁ + v₂)",
          when: "Dua kendaraan saling mendekat dari kota A dan kota B.",
          simulate() {
            const v1 = pick([40, 45, 50, 55, 60]);
            const v2 = pick([50, 55, 60, 65, 70]);
            const t = pick([2, 3, 4]);
            const dist = (v1 + v2) * t;
            const startH = pick([7, 8, 9]);
            return {
              soal: `Jarak kota A–B adalah ${dist} km. Andi berangkat dari A pukul 0${startH}.00 (${v1} km/jam) dan Budi dari B pukul 0${startH}.00 (${v2} km/jam). Pukul berapa mereka berpapasan?`,
              steps: `Karena berangkat bersama, Jarak_Duluan = 0. Maka t = ${dist} ÷ (${v1} + ${v2}) = ${dist} ÷ ${v1 + v2} = ${t} jam. Pukul papasan = 0${startH}.00 + ${t} jam = ${String(startH + t).padStart(2, "0")}.00!`,
              answer: `Pukul ${String(startH + t).padStart(2, "0")}.00 (${t} jam)`
            };
          }
        },
        {
          id: "sc-susul",
          tag: "RUMUS SAKTI #5 • KECEPATAN",
          title: "Susul-Menyusul (Kendaraan Kedua Lebih Cepat)",
          formula: "t_susul  =  (v_depan × Selisih_Waktu_Berangkat)  ÷  (v_belakang − v_depan)",
          when: "Orang A berangkat lebih dulu, lalu orang B menyusul dari titik yang sama dengan kecepatan lebih tinggi.",
          simulate() {
            const cases = [[40, 60, 1], [45, 60, 1], [50, 75, 1], [40, 50, 0.5], [60, 80, 0.5], [30, 45, 1]];
            const [v1, v2, dt] = pick(cases);
            const t = (v1 * dt) / (v2 - v1);
            return {
              soal: `Motor A berangkat pukul 08.00 dengan kecepatan ${v1} km/jam. Mobil B menyusul ${dt === 0.5 ? "30 menit (0,5 jam)" : "1 jam"} kemudian dengan kecepatan ${v2} km/jam. Berapa jam setelah berangkat Mobil B menyusul?`,
              steps: `Jarak duluan A = ${v1} × ${dt} = ${v1 * dt} km. Selisih kecepatan = ${v2} − ${v1} = ${v2 - v1} km/jam. Maka t_susul = ${v1 * dt} ÷ ${v2 - v1} = ${fmtNum(t)} jam!`,
              answer: `${fmtNum(t)} jam`
            };
          }
        },
        {
          id: "sc-bolak-balik",
          tag: "RUMUS SAKTI #6 • ANTI JEBAKAN!",
          title: "Kecepatan Rata-Rata Bolak-Balik (Jarak Pergi = Pulang)",
          formula: "v_rata-rata  =  (2 × v₁ × v₂)  ÷  (v₁ + v₂)    [BUKAN (v₁ + v₂) ÷ 2!]",
          when: "Kendaraan pergi dengan kecepatan v₁ dan pulang lewat rute/jarak sama dengan kecepatan v₂.",
          simulate() {
            const pairs = [[40, 60], [30, 60], [60, 90], [20, 30], [45, 90], [50, 75]];
            const [v1, v2] = pick(pairs);
            const avg = (2 * v1 * v2) / (v1 + v2);
            return {
              soal: `Raka pergi ke kantor dengan kecepatan ${v1} km/jam dan pulang lewat jalur sama dengan kecepatan ${v2} km/jam. Berapa kecepatan rata-rata pulang-pergi?`,
              steps: `JANGAN pakai (${v1}+${v2})/2 = ${(v1 + v2) / 2}! Wajib pakai rumus harmonik: v_rata = (2 × ${v1} × ${v2}) ÷ (${v1} + ${v2}) = ${2 * v1 * v2} ÷ ${v1 + v2} = ${fmtNum(avg)} km/jam!`,
              answer: `${fmtNum(avg)} km/jam`
            };
          }
        },
        {
          id: "sc-timbangan",
          tag: "RUMUS SAKTI #7 • TRIK TIMBANGAN!",
          title: "Rata-Rata Gabungan (Trik Jungkat-Jungkit / Silang)",
          formula: "n₁ : n₂  =  |R_gab − R₂|  :  |R_gab − R₁|   (Selisih dibalik silang!)",
          when: "Diketahui rata-rata kelas/pria (R₁), wanita (R₂), dan rata-rata gabungan (R_gab) — ditanya rasio atau jumlah orang!",
          simulate() {
            const r1 = pick([70, 72, 74, 75, 76]);
            const r2 = r1 + pick([6, 8, 10, 12]);
            const rg = r1 + pick([2, 3, 4]);
            const d1 = Math.abs(r2 - rg);
            const d2 = Math.abs(rg - r1);
            const g = gcd(d1, d2);
            const a = d1 / g, b = d2 / g;
            const mult = pick([4, 5, 6]);
            const total = (a + b) * mult;
            const n1 = a * mult;
            return {
              soal: `Rata-rata nilai pria = ${r1}, wanita = ${r2}, dan rata-rata gabungan kelas = ${rg}. Jika total siswa = ${total} orang, berapa jumlah siswa pria?`,
              steps: `Trik Timbangan Silang: selisih pria = |${rg} − ${r1}| = ${d2}, selisih wanita = |${r2} − ${rg}| = ${d1}. BALIK SILANG ➔ Pria : Wanita = ${d1} : ${d2} = ${a} : ${b}. Jumlah Pria = (${a}/${a + b}) × ${total} = ${n1} orang!`,
              answer: `${n1} siswa pria`
            };
          }
        },
        {
          id: "sc-peluang",
          tag: "RUMUS SAKTI #8 • KOMBINASI & JABAT TANGAN",
          title: "Jabat Tangan, Pertandingan & Duduk Melingkar",
          formula: "Jabat Tangan / Laga 1× = n(n−1)/2   |   Duduk Melingkar = (n−1)!   |   Pilih r dari n = n! / (r!(n−r)!)",
          when: "Menghitung banyak salaman, pertandingan saling bertemu, susunan meja bundar, atau pemilihan tim.",
          simulate() {
            const n = pick([8, 10, 12, 15, 16, 20]);
            const ans = (n * (n - 1)) / 2;
            return {
              soal: `Dalam sebuah rapat terdapat ${n} peserta. Jika setiap peserta saling berjabat tangan tepat satu kali, berapa total jabat tangan yang terjadi?`,
              steps: `Urutan tidak penting (A–B sama dengan B–A) ➔ pakai rumus sakti n(n−1)/2 = (${n} × ${n - 1}) ÷ 2 = ${n * (n - 1)} ÷ 2 = ${ans} jabat tangan!`,
              answer: `${ans} jabat tangan`
            };
          }
        },
        {
          id: "sc-campuran-pw",
          tag: "RUMUS SAKTI #9 • SANG TUTOR HOTS!",
          title: "Pekerja Campuran (Pria & Wanita / 2 Tipe Mesin Beda Laju)",
          formula: "1) t_P = (P₁ × H₁) ÷ P₂  &  t_W = (W₁ × H₂) ÷ W₂    ➔    2) t_gabung = (t_P × t_W) ÷ (t_P + t_W)",
          when: "Pekerjaan selesai dalam H₁ hari oleh P₁ pria ATAU H₂ hari oleh W₁ wanita. Berapa hari jika dikerjakan P₂ pria DAN W₂ wanita bersama?",
          simulate() {
            const sets = [
              [10, 6, 18, 5, 2, 3],
              [12, 5, 15, 6, 3, 5],
              [8, 9, 12, 6, 3, 2],
              [6, 10, 10, 9, 2, 3],
              [15, 4, 20, 3, 3, 2]
            ];
            const [p1, h1, w1, h2, p2, w2] = pick(sets);
            const tP = (p1 * h1) / p2;
            const tW = (w1 * h2) / w2;
            const ans = (tP * tW) / (tP + tW);
            return {
              soal: `Pekerjaan selesai dalam ${h1} hari oleh ${p1} pria ATAU ${h2} hari oleh ${w1} wanita. Berapa hari jika dikerjakan ${p2} pria DAN ${w2} wanita bersama?`,
              steps: `Langkah 1 (berbalik nilai): ${p2} pria = (${p1}×${h1})÷${p2} = ${fmtNum(tP)} hari; ${w2} wanita = (${w1}×${h2})÷${w2} = ${fmtNum(tW)} hari. Langkah 2 (Kali bagi Tambah): (${fmtNum(tP)} × ${fmtNum(tW)}) ÷ (${fmtNum(tP)} + ${fmtNum(tW)}) = ${fmtNum(ans)} hari!`,
              answer: `${fmtNum(ans)} hari`
            };
          }
        },
        {
          id: "sc-zonawaktu-rata",
          tag: "RUMUS SAKTI #10 • CAT BKN ASLI!",
          title: "Beda Zona Waktu (WIB–WITA–WIT) & Rata-Rata Tambah 1 Data",
          formula: "WITA = WIB+1 • WIT = WIB+2 (Samakan Zona Dulu!)   |   Nilai ke-(n+1) = x̄_baru + n_awal × (x̄_baru − x̄_lama)",
          when: "Soal pesawat lintas zona waktu (Bali/Makassar/Papua ke Jakarta) ATAU nilai rata-rata naik setelah 1 orang baru bergabung.",
          simulate() {
            if (Math.random() < 0.5) {
              const depWita = pick([6, 7, 8, 9]);
              const dur = pick([2, 3, 4, 5]);
              const depWib = depWita - 1;
              const arrWib = depWib + dur;
              const v = pick([350, 375, 400, 450, 500]);
              const s = v * dur;
              return {
                soal: `Pesawat berangkat dari Bali pukul 0${depWita}.00 WITA dan tiba di Jakarta pukul ${arrWib < 10 ? "0" : ""}${arrWib}.00 WIB dengan kecepatan ${v} km/jam. Berapa jarak kedua kota?`,
                steps: `Samakan zona dulu! WITA = WIB + 1 jam ➔ 0${depWita}.00 WITA = 0${depWib}.00 WIB. Lama terbang t = ${arrWib}.00 − 0${depWib}.00 = ${dur} jam (BUKAN ${dur - 1} jam!). Jarak s = ${v} × ${dur} = ${fmtNum(s)} km!`,
                answer: `${fmtNum(s)} km`
              };
            } else {
              const n = pick([4, 5, 6, 8, 9]);
              const avg1 = pick([70, 72, 75, 78, 80]);
              const delta = pick([1, 2, 3]);
              const avg2 = avg1 + delta;
              const valNew = avg2 + n * delta;
              return {
                soal: `Rata-rata nilai ${n} siswa adalah ${avg1}. Setelah siswa ke-${n + 1} bergabung, rata-rata naik menjadi ${avg2}. Berapa nilai siswa ke-${n + 1}?`,
                steps: `Rumus 3 Detik tanpa kali angka besar: x_baru = x̄_baru + (n_awal × kenaikan) = ${avg2} + (${n} × ${delta}) = ${avg2} + ${n * delta} = ${valNew}!`,
                answer: `${valNew}`
              };
            }
          }
        }
      ]
    },

    "Verbal - Analogi": {
      subtest: "TIU",
      headline: "Trik Jembatan Kalimat 1 Arah — Anti Terbalik di Verbal Analogi!",
      intro: "90% kesalahan Analogi terjadi karena TERBALIK arah (A→B disamakan dengan B→A) atau tidak membuat kalimat penghubung yang spesifik!",
      traps: [
        "🔥 WAJIB buat 1 kalimat penghubung spesifik di soal (misal: 'Kertas DIBUAT DARI Kayu'), lalu masukkan kata opsi persis di urutan yang SAMA!",
        "🔥 Hati-hati jenis kata (Kata Benda vs Kata Kerja vs Kata Sifat) — posisi kiri-kanan harus sejajar!",
        "🔥 Jika 2 opsi terasa cocok, PERSEMPIT jembatan kalimatnya (misal: profesi + alat utama vs profesi + tempat kerja)!"
      ],
      formulas: [
        {
          id: "va-jembatan",
          tag: "TRIK #1 • WAJIB!",
          title: "Rumus Jembatan Kalimat 1 Arah (Kiri ➔ Kanan)",
          formula: "[Kata 1]  +  (Kata Hubung Spesifik)  +  [Kata 2]   ==   [Opsi 1]  +  (Hubung SAMA!)  +  [Opsi 2]",
          when: "Berlaku untuk 100% soal Verbal Analogi (2 kata maupun 3 kata!).",
          simulate() {
            const samples = [
              { soal: "DOKTER : STETOSKOP = ... : ...", steps: "Buat kalimat 1 arah: 'DOKTER menggunakan alat utama STETOSKOP'. Uji opsi: 'NELAYAN menggunakan alat utama JALA' (cocok 100%!). Jangan pilih 'PENJARA : POLISI' karena arah terbalik!", answer: "NELAYAN : JALA" },
              { soal: "API : BAKAR : PANAS = ES : ... : ...", steps: "Hubungan 3 kata: '[Benda] menimbulkan efek [Proses] dan bersuhu [Sifat]'. ES menimbulkan BEKU dan bersifat DINGIN!", answer: "BEKU : DINGIN" },
              { soal: "KERING : LEMBAP = GELAP : ...", steps: "Hubungan Antonim (lawan kata langsung): lawan dari KERING adalah LEMBAP, lawan dari GELAP adalah TERANG!", answer: "TERANG" },
              { soal: "MATA : MELIHAT = TELINGA : ...", steps: "Hubungan Organ ➔ Fungsi Utama: MATA berfungsi untuk MELIHAT, maka TELINGA berfungsi untuk MENDENGAR!", answer: "MENDENGAR" }
            ];
            return pick(samples);
          }
        },
        {
          id: "va-10pola",
          tag: "TRIK #2 • PETA HUBUNGAN",
          title: "10 Jenis Hubungan Analogi Paling Sering Keluar di BKN",
          formula: "1) Sinonim  2) Antonim  3) Sebab→Akibat  4) Profesi→Alat  5) Bahan→Produk  6) Bagian→Utuh  7) Tingkatan  8) Tempat  9) Fungsi  10) Klasifikasi",
          when: "Gunakan daftar 10 pola ini untuk langsung menamai hubungan kata dalam 3 detik.",
          simulate() {
            const samples = [
              { soal: "GUNDUL : BOTAK = ... (Tingkatan Intensitas)", steps: "Cek derajat intensitas: HANGAT ➔ PANAS, GERIMIS ➔ BADAI, SENYUM ➔ TAWA!", answer: "GERIMIS : BADAI" },
              { soal: "TEPUNG : ROTI = KAYU : ...", steps: "Hubungan Bahan Baku ➔ Produk Jadi: TEPUNG diolah menjadi ROTI, KAYU diolah menjadi MEJA/KERTAS!", answer: "MEJA" },
              { soal: "BAIT : PUISI = BAB : ...", steps: "Hubungan Bagian ➔ Keseluruhan: beberapa BAIT menyusun PUISI, beberapa BAB menyusun BUKU!", answer: "BUKU" }
            ];
            return pick(samples);
          }
        }
      ]
    },

    "Verbal - Silogisme": {
      subtest: "TIU",
      headline: "3 Rumus Silogisme & Logika Deduktif — Nol Salah di TIU Verbal!",
      intro: "Silogisme punya hukum matematika yang PASTI! Jangan pakai perasaan atau pengetahuan luar — hanya tarik kesimpulan dari 2 premis yang tertulis!",
      traps: [
        "🔥 HUKUM SEBAGIAN: Jika salah satu premis memakai 'Sebagian / Ada / Beberapa', maka kesimpulan WAJIB memakai 'Sebagian / Ada / Beberapa' (JANGAN pilih 'Semua')!",
        "🔥 HUKUM NEGATIF: Jika salah satu premis NEGATIF ('tidak/bukan'), kesimpulan WAJIB NEGATIF!",
        "🔥 JEBAKAN KEBALIKAN: Dari 'Jika P maka Q' dan 'Tidak P', TIDAK BISA disimpulkan 'Tidak Q'! (Yang sah adalah Modus Tollens: '~Q ⟹ ~P'!)"
      ],
      formulas: [
        {
          id: "vs-silog",
          tag: "HUKUM #1 • CORET TENGAH",
          title: "Silogisme Berantai (Coret Istilah yang Sama!)",
          formula: "Premis 1: P ➔ Q   |   Premis 2: Q ➔ R   ⟹   Kesimpulan SAH:  P ➔ R",
          when: "Ada kata penghubung yang muncul di belakang Premis 1 dan di depan Premis 2.",
          simulate() {
            const samples = [
              { soal: "Semua ASN wajib netral. Sebagian peserta seminar adalah ASN.", steps: "Coret 'ASN' + terapkan Hukum Sebagian! Karena ada kata 'Sebagian', kesimpulan WAJIB mulai dengan 'Sebagian': Sebagian peserta seminar wajib netral!", answer: "Sebagian peserta seminar wajib netral" },
              { soal: "Jika hujan deras maka jalan macet. Jika jalan macet maka Rina terlambat.", steps: "Coret bagian tengah 'jalan macet': P ➔ Q dan Q ➔ R menjadi P ➔ R = 'Jika hujan deras maka Rina terlambat'!", answer: "Jika hujan deras maka Rina terlambat" }
            ];
            return pick(samples);
          }
        },
        {
          id: "vs-tollens",
          tag: "HUKUM #2 • MODUS TOLLENS & EKUIVALENSI",
          title: "Modus Tollens (~Q ➔ ~P) & Kalimat Setara Kontraposisi",
          formula: "(P ➔ Q)  ≡  (~Q ➔ ~P)  ≡  (~P ∨ Q)    |    Ingkaran (P ➔ Q)  =  P ∧ ~Q",
          when: "Premis 2 menyangkal akibat (~Q) atau soal menanyakan kalimat yang ekuivalen/negasi.",
          simulate() {
            const samples = [
              { soal: "Jika lulus passing grade, maka lolos SKD. Budi tidak lolos SKD.", steps: "P = lulus PG, Q = lolos SKD. Premis 2 adalah ~Q (tidak lolos SKD). Pakai Modus Tollens (~Q ➔ ~P): Budi tidak lulus passing grade!", answer: "Budi tidak lulus passing grade" },
              { soal: "Ingkaran (negasi) dari: 'Semua siswa rajin belajar'.", steps: "Ingat pasangan negasi sakti: 'Semua A adalah B' ⟺ negasinya 'Ada/Sebagian A yang TIDAK B' (BUKAN 'Semua A tidak B')!", answer: "Ada/Sebagian siswa yang tidak rajin belajar" }
            ];
            return pick(samples);
          }
        },
        {
          id: "vs-pasti-bukan-mungkin",
          tag: "HUKUM #3 • JEBAKAN CAT BKN!",
          title: "Anti-Jebakan Kata 'Mungkin' (Ponens & Tollens = PASTI vs ~P = Tidak Sah!)",
          formula: "P➔Q + P ⟹ PASTI Q   |   P➔Q + ~Q ⟹ PASTI ~P   |   P➔Q + ~P ⟹ TIDAK DAPAT DISIMPULKAN!",
          when: "Opsi jawaban menjebak dengan kata 'mungkin/bisa jadi' pada Modus Ponens/Tollens, atau premis 2 menyangkal sebab (~P).",
          simulate() {
            const samples = [
              { soal: "Jika server gangguan (P), maka peserta tidak tepat waktu (~Q). Faktanya peserta tepat waktu (Q). Kesimpulan?", steps: "Ini Modus Tollens (P➔~Q dan Q)! Kesimpulan deduktif bersifat MUTLAK/PASTI: 'Server PASTI tidak gangguan' — JANGAN pilih opsi 'mungkin tidak gangguan'!", answer: "Server PASTI tidak gangguan (bukan 'mungkin'!)" },
              { soal: "Jika Yuni & Yani bertemu (P), mereka sarapan bersama (Q). Hari ini Yuni tidak bisa menemui Yani (~P). Kesimpulan?", steps: "Hati-hati! Premis 2 adalah ~P (menolak sebab)! Hukum logika: P➔Q dan ~P TIDAK DAPAT DITARIK KESIMPULAN (jangan menebak 'tidak sarapan bersama' atau 'Yani sehat')!", answer: "Tidak dapat ditarik kesimpulan!" }
            ];
            return pick(samples);
          }
        }
      ]
    },

    "Verbal - Penalaran Analitis": {
      subtest: "TIU",
      headline: "Trik Sketsa 10 Detik Penalaran Analitis (Urutan, Meja Bundar & Jadwal)",
      intro: "Jangan pernah mengerjakan Penalaran Analitis di awang-awang! Langsung corat-coret simbol < / > atau slot kotak 1–2–3–4–5 di kertas buram!",
      traps: [
        "🔥 Mulai menggambar dari SYARAT PALING PASTI/MUTLAK (misal: 'A duduk di kursi 1' atau 'C tepat di antara B dan D'), BUKAN dari syarat pertama!",
        "🔥 Untuk soal 'Manakah susunan yang MEMENUHI semua syarat?', JANGAN buat semua kemungkinan — langsung ELIMINASI opsi A–E memakai syarat terpendek!",
        "🔥 Bedakan 'tepat di sebelah' (harus nempel) vs 'di sebelah kiri/lebih tinggi dari' (boleh berjarak)!"
      ],
      formulas: [
        {
          id: "vpa-elim",
          tag: "TRIK #1 • ELIMINASI 5 DETIK",
          title: "Teknik Coret Opsi dari Syarat Terpendek",
          formula: "Baca Syarat 1 ➔ Coret opsi melanggar ➔ Baca Syarat 2 ➔ Coret ➔ Sisa 1 Opsi Benar!",
          when: "Soal menanyakan susunan/penjadwalan/pembagian ruang yang memenuhi semua ketentuan.",
          simulate() {
            return {
              soal: "5 peserta (A, B, C, D, E) antre. Syarat: (1) B selalu tepat di depan C; (2) A bukan pertama & bukan terakhir; (3) D di urutan 1.",
              steps: "Kunci syarat mutlak (3): Slot 1 = D. Lalu paket menempel [B-C] dan A di tengah. Susunan sah: D - A - B - C - E atau D - B - C - A - E! Coret semua opsi yang tidak mulai dari D atau memisahkan B-C!",
              answer: "Mulai dari syarat mutlak (D=1) lalu eliminasi opsi!"
            };
          }
        }
      ]
    },

    "Verbal - Penalaran Induktif": {
      subtest: "TIU",
      headline: "🆕 Penalaran Induktif (Kisi-Kisi Resmi Baru KepmenPAN-RB 674/2026!)",
      intro: "KepmenPAN-RB No. 674/2026 resmi memasukkan Penalaran Induktif: membaca pola tren dari serangkaian fakta atau tabel multi-kolom untuk menarik generalisasi yang paling berpeluang benar!",
      traps: [
        "🔥 Coret opsi yang melompat terlalu ekstrem ('SEMUA di dunia pasti...', 'SATU-SATUNYA faktor...')! Generalisasi induktif selalu proporsional ('cenderung...', 'berperan kuat...').",
        "🔥 Pada soal Tabel Tren (Al Faiz Tema 11), BACA PERTANYAAN DULU — lalu kelompokkan data ke kubu yang ditanya (misal sebelum 08.00 vs setelah 10.00)!",
        "🔥 Jangan pernah memilih opsi yang bertentangan dengan 1 saja fakta yang tertulis di teks/tabel!"
      ],
      formulas: [
        {
          id: "vpi-tabel",
          tag: "TRIK #1 • TABEL & TREN 2026",
          title: "Rumus 15 Detik Generalisasi Data Tabel & Rangkaian Fakta",
          formula: "1) Cek Definisi Kubu di Soal ➔ 2) Total Tiap Kubu / Cek Selisih Maks ➔ 3) Pilih Simpulan Payung Proporsional!",
          when: "Muncul tabel data bulanan/jam atau 3–4 fakta terpisah lalu ditanya kecenderungan / kesimpulan paling berpeluang benar.",
          simulate() {
            const a1 = rInt(15, 30), a2 = rInt(20, 35), b1 = rInt(35, 55), b2 = rInt(40, 60);
            return {
              soal: `Data survei waktu datang: Datang awal (<08.00) = ${a1} + ${a2} orang; Datang siang (>10.00) = ${b1} + ${b2} orang. Kecenderungan induktifnya?`,
              steps: `Jumlahkan kubu awal = ${a1 + a2} orang vs kubu siang = ${b1 + b2} orang. Karena ${b1 + b2} jauh lebih besar dari ${a1 + a2}, responden cenderung datang lebih siang (>10.00)!`,
              answer: `Cenderung datang siang (${b1 + b2} vs ${a1 + a2} orang)`
            };
          }
        }
      ]
    },

    "Numerik - Berhitung": {
      subtest: "TIU",
      headline: "Trik Hitung Kilat Al Faiz — Pecahan Campuran, Coret Ruas & KABATAKU!",
      intro: "Sesuai KepmenPAN-RB 674/2026 (Numerik: Berhitung), soal hitung sederhana sering menjebak lewat pecahan campuran dan urutan operasi! Kuasai 2 trik wajib Al Faiz ini!",
      traps: [
        "🔥 Prioritas KABATAKU: Kurung ➔ Pangkat/Akar ➔ Kali & Bagi urut dari KIRI ➔ Tambah & Kurang! (JANGAN tambah dulu sebelum kali/bagi!)",
        "🔥 Bagi dengan pecahan = KALI BALIK! Contoh: 16 ÷ (1/2) = 16 × 2 = 32 (BUKAN 8)!",
        "🔥 Pasangkan pecahan berpenyebut sama (misal 12½ − 3½ = 9) agar tidak perlu menghitung desimal panjang!"
      ],
      formulas: [
        {
          id: "nb-coret",
          tag: "AL FAIZ HUBUNGAN CINTA",
          title: "Aturan Coret 1 Ruas vs Beda Ruas + Pecahan Senama",
          formula: "1 Ruas: Coret Atas↔Bawah   |   Beda Ruas (a/b = c/d): Coret Atas↔Atas & Bawah↔Bawah!",
          when: "Menyederhanakan pembagian/perkalian pecahan campuran atau perbandingan senilai tanpa kalkulator.",
          simulate() {
            const k = pick([12, 16, 20, 24, 32]);
            const half = pick([2, 4]);
            const m = pick([3, 5, 7]);
            const res = (k * half * m) / 5;
            return {
              soal: `Hitung cepat: ${k} ÷ (1/${half}) × (${m}/5) = ...`,
              steps: `Bagi pecahan = kali balik! Kerjakan dari KIRI: ${k} × ${half} = ${k * half}. Lalu kalikan (${m}/5): (${k * half} × ${m}) ÷ 5 = ${k * half * m} ÷ 5 = ${fmtNum(res)}!`,
              answer: fmtNum(res)
            };
          }
        },
        {
          id: "nb-aljabar-bkn",
          tag: "RUMUS 3 DETIK • CAT BKN ASLI!",
          title: "Pemfaktoran Kelompok (a+b)(c+d), Selisih Kuadrat a²−b² & Cari Digit Hilang",
          formula: "ac+ad+bc+bd = (a+b)(c+d)   |   a²−b² = (a+b)(a−b)   |   Cari digit 6M5 × k = N ➔ langsung N ÷ k!",
          when: "Soal aljabar 4 suku, soal 'diketahui jumlah & selisih, ditanya selisih kuadrat', atau perkalian berhuruf tengah.",
          simulate() {
            const mode = pick(["grp", "sq", "dig"]);
            if (mode === "grp") {
              const cd = pick([12, 14, 15, 16, 18]);
              const ab = pick([5, 6, 7, 8, 9]);
              const prod = ab * cd;
              return {
                soal: `Jika c + d = ${cd} dan ac + ad + bc + bd = ${prod}, maka nilai dari a + b + c + d adalah ...`,
                steps: `Faktorkan 3 detik: ac + ad + bc + bd = (a + b)(c + d) = ${prod}! Maka (a + b) = ${prod} ÷ ${cd} = ${ab}. Jadi a + b + c + d = ${ab} + ${cd} = ${ab + cd}! (Awas jangan berhenti di ${ab}!)`,
                answer: `${ab + cd}`
              };
            } else if (mode === "sq") {
              const diff = pick([4, 6, 8, 10]);
              const sum = pick([24, 28, 32, 36, 40]);
              return {
                soal: `Selisih dua bilangan adalah ${diff}, sedangkan jumlah kedua bilangan itu adalah ${sum}. Berapa selisih kuadrat kedua bilangan tersebut?`,
                steps: `JANGAN cari a dan b satu-satu! Pakai a² − b² = (a + b)(a − b) ➔ langsung KALIKAN: ${sum} × ${diff} = ${fmtNum(sum * diff)} dalam 2 detik!`,
                answer: `${fmtNum(sum * diff)}`
              };
            } else {
              const d1 = pick([4, 5, 6, 7]);
              const m = rInt(2, 8);
              const d3 = pick([3, 5, 7]);
              const k = pick([6, 7, 8, 9]);
              const n3 = d1 * 100 + m * 10 + d3;
              const tot = n3 * k;
              return {
                soal: `Jika ${d1}M${d3} × ${k} = ${fmtNum(tot)}, maka nilai digit M adalah ...`,
                steps: `Langsung BAGI BALIK! ${fmtNum(tot)} ÷ ${k} = ${n3}. Cocokkan dengan ${d1}M${d3} ➔ digit tengah M = ${m}!`,
                answer: `M = ${m}`
              };
            }
          }
        }
      ]
    },

    "Figural & Spasial": {
      subtest: "TIU",
      headline: "🆕 Master Figural 2026 — Penalaran Matriks 3×3 (9 Kotak), Serial & Analogi!",
      intro: "KepmenPAN-RB 674/2026 resmi menetapkan 3 jenis Figural: Serial, Analogi, dan PENALARAN MATRIKS (9 Kotak)! Kuasai 4 Hukum Matriks Al Faiz & Ceklist 5 Detik berikut!",
      traps: [
        "🔥 MATRIKS 3×3 (BARU 2026!): Scan 4 hukum berurutan: (1) Distribusi/Sudoku (tiap baris & kolom 3 simbol beda), (2) Superposisi K1 + K2 = K3, (3) XOR (garis sama HILANG!), (4) Progresi titik/rotasi!",
        "🔥 Cek 1 elemen kecil dulu (panah / titik hitam / warna pusat) — langsung eliminasi 3 dari 5 opsi salah dalam 5 detik!",
        "🔥 Pada Figural Analogi (A : B :: C : ?), cek arah putar 90° Searah (CW) vs Berlawanan (CCW) dan pertukaran bangun dalam↔luar + inversi warna!"
      ],
      formulas: [
        {
          id: "fig-matriks2026",
          tag: "🆕 KISI-KISI 2026 • MATRIKS 9 KOTAK",
          title: "4 Hukum Sakti Penalaran Matriks 3×3 (Al Faiz Tema 8)",
          formula: "1) Sudoku Baris-Kolom  |  2) Gabung K1+K2=K3  |  3) XOR (Sama Hilang!)  |  4) Hitung Titik/Rotasi per Baris",
          when: "Menghadapi soal gambar 9 kotak (matriks 3×3) dengan kotak kanan-bawah bertanda tanya (?).",
          simulate() {
            const samples = [
              { soal: "Matriks 3×3 Domino: Baris 1 (5/6, 4/4, 3/2); Baris 2 (4/5, 3/3, 2/1); Baris 3 (3/5, 2/3, ?).", steps: "Pisahkan hitungan ATAS dan BAWAH! Tiap geser kanan: ATAS berkurang 1 (3 ➔ 2 ➔ 1) dan BAWAH berkurang 2 (5 ➔ 3 ➔ 1)!", answer: "Domino Atas 1, Bawah 1!" },
              { soal: "Matriks 3×3 Garis (XOR): Baris 3 punya Persegi penuh (4 sisi) + bentuk '└' (Kiri & Bawah).", steps: "Hukum XOR: garis yang SAMA saling menghapus! Garis Kiri & Bawah bertumpuk lalu HILANG, menyisakan garis ATAS & KANAN ('┐')!", answer: "Bentuk '┐' (Atas + Kanan)" },
              { soal: "Matriks 3×3 Distribusi: Setiap baris wajib punya (↑, ↓, →/←) dan garis (1, 2, 3). Baris 3 punya (↓, 3) & (→, 2).", steps: "Yang belum muncul di Baris 3 adalah panah ATAS (↑) dan 1 garis bawah — selesai dalam 4 detik tanpa bingung!", answer: "Panah Atas (↑) + 1 Garis" }
            ];
            return pick(samples);
          }
        },
        {
          id: "fig-5cek",
          tag: "SERIAL & ANALOGI 5 DETIK",
          title: "Urutan Scan Mata Wajib untuk Serial & Analogi Figural",
          formula: "1) Rotasi (45°/90°/180° CW/CCW) ➔ 2) Dalam↔Luar ➔ 3) Jumlah Elemen (+1/−1) ➔ 4) Warna Hitam↔Putih",
          when: "Berlaku untuk Figural Serial (4 langkah berurutan) dan Figural Analogi (A : B :: C : ?).",
          simulate() {
            const samples = [
              { soal: "Analogi: Persegi Putih Besar + Segitiga Hitam Kecil ➔ Segitiga Hitam Besar + Persegi Putih Kecil.", steps: "Pola: bangun DALAM membesar jadi bangun LUAR (tetap hitam), bangun LUAR mengecil masuk ke DALAM (tetap putih)! Terapkan persis ke gambar C!", answer: "Tukar Dalam↔Luar + Pertahankan/Inversi Warna!" },
              { soal: "Serial 4 langkah: Panah ↑(1 titik) ➔ →(2 titik) ➔ ↓(3 titik) ➔ ?.", steps: "Lacak 2 elemen: Panah putar 90° searah jarum jam (↑ ➔ → ➔ ↓ ➔ ←), titik +1 (1 ➔ 2 ➔ 3 ➔ 4)!", answer: "Panah ← dengan 4 titik!" }
            ];
            return pick(samples);
          }
        },
        {
          id: "fig-cermin-bkn",
          tag: "TRIK 5 DETIK • CAT BKN ASLI!",
          title: "Deteksi Rotasi 2D vs Pencerminan (Flip) dengan Trik 'Tangan Kiri-Kanan'",
          formula: "Berdiri di Sudut/Pusat menghadap Elemen A ➔ Cek Elemen B ada di KIRI (CCW) atau KANAN (CW)!",
          when: "Soal Figural Ketidaksamaan di mana semua gambar tampak identik namun diputar ke arah berbeda (4 rotasi murni + 1 hasil cermin!).",
          simulate() {
            return {
              soal: "5 sudut lancip memiliki 1 garis Kotak Hitam (■) dan 1 garis Panah Lingkaran (◎→). Bagaimana cari 1 gambar yang BEDA dalam 5 detik?",
              steps: "Berdiri di titik sudut menghadap ke garis Kotak (■)! Di 4 gambar (hasil rotasi biasa), garis Panah (◎→) selalu di sisi KIRI (CCW). Pada 1 gambar hasil CERMIN/FLIP, garis Panah pindah ke sisi KANAN (CW) — itulah jawabannya!",
              answer: "Gambar hasil pencerminan (sisi Kiri↔Kanan terbalik)!"
            };
          }
        }
      ]
    },

    "Pilar Negara (NKRI)": {
      subtest: "TWK",
      headline: "Kupas Tuntas Pilar Negara NKRI — Pasal Kunci, Otonomi Daerah & Batas Laut!",
      intro: "Bank soalmu sebelumnya hanya punya 4 soal NKRI! Sekarang sudah ditambah jadi 19 soal + rangkuman tuntas semua pasal konstitusi NKRI di bawah ini!",
      traps: [
        "🔥 Pasal 37 ayat (5) UUD 1945: Khusus tentang BENTUK NEGARA KESATUAN REPUBLIK INDONESIA TIDAK DAPAT DILAKUKAN PERUBAHAN (tidak bisa diamendemen jadi negara serikat/federal)!",
        "🔥 Bedakan 3 Asas Otonomi Daerah (UU No. 23/2014): Desentralisasi (penyerahan penuh ke pemda), Dekonsentrasi (pelimpahan pusat ke Gubernur sebagai wakil pusat), Tugas Pembantuan (penugasan pusat ke daerah/desa)!",
        "🔥 6 Urusan Absolut PEMERINTAH PUSAT (tidak boleh diurus daerah): Politik Luar Negeri, Pertahanan, Keamanan, Yustisi, Moneter & Fiskal Nasional, Agama (singkatan: PO-PER-KE-YUS-MON-AG)!"
      ],
      formulas: [
        {
          id: "nkri-pasal",
          tag: "PASAL WAJIB HAFAL NKRI",
          title: "4 Pasal Emas NKRI di UUD NRI 1945",
          formula: "Pasal 1(1): Negara Kesatuan berbentuk Republik | Pasal 18: Otonomi Daerah | Pasal 25A: Negara Kepulauan | Pasal 37(5): NKRI Final Tak Bisa Diubah",
          when: "Setiap soal TWK yang menyinggung bentuk negara, pemerintah daerah, kewenangan pusat, atau wilayah laut Nusantara.",
          simulate() {
            const samples = [
              { soal: "Batas wilayah laut Indonesia menurut UNCLOS 1982 & Deklarasi Djuanda 1957:", steps: "Hafalkan 3 angka wajib: (1) Laut Teritorial = 12 mil laut (kedaulatan penuh), (2) Zona Tambahan = 24 mil laut, (3) ZEE (Zona Ekonomi Eksklusif) = 200 mil laut (hak berdaulat eksplorasi SDA)!", answer: "12 mil (Teritorial) • 200 mil (ZEE)" },
              { soal: "Jembatan keledai 6 Urusan Absolut Pemerintah Pusat (UU 23/2014):", steps: "Ingat: 'PO-PER-KE-YUS-MON-AG' = Politik Luar Negeri, Pertahanan, Keamanan, Yustisi (hukum), Moneter & Fiskal, Agama! Selain 6 ini (pendidikan, kesehatan, pasar, sampah) masuk urusan konkuren daerah!", answer: "PO-PER-KE-YUS-MON-AG" }
            ];
            return pick(samples);
          }
        }
      ]
    },

    "Bahasa Indonesia": {
      subtest: "TWK",
      headline: "Trik Kilat Bahasa Indonesia CPNS — EYD V, KBBI Baku, Kalimat Efektif & Ide Pokok!",
      intro: "Soal Bahasa Indonesia di TWK selalu menguji 4 hal ini: Kata Baku KBBI, Kalimat Efektif, Tanda Baca/Kapital EYD V, dan Gagasan Utama/Simpulan!",
      traps: [
        "🔥 ANTI KONJUNGSI GANDA: 'Meskipun ... tetapi ...', 'Walaupun ... namun ...', 'Karena ... maka ...' PASTI SALAH! Pilih salah satu konjungsi saja!",
        "🔥 ANAK KALIMAT MENGGANTUNG: 'Saat meninjau lokasi, kendala ditemukan' SALAH (seolah kendala yang meninjau!). Subjek induk WAJIB pelakunya ('Saat meninjau lokasi, tim menemukan kendala')!",
        "🔥 KAPITAL ARAH MATA ANGIN: 'ke arah selatan' = huruf KECIL! Kapital HANYA jika nama diri geografi ('Sumatra Selatan', 'Asia Tenggara')!"
      ],
      formulas: [
        {
          id: "bi-kbbi",
          tag: "KBBI & EYD V WAJIB",
          title: "Daftar Kata Baku Jebakan & Aturan Koma Emas",
          formula: "Baku: teoretis, praktik, apotek, risiko, analisis, andal, sahih, debitor, kreditor, amendemen, nasihat, asas, konkret",
          when: "Menjawab soal ejaan baku, kalimat efektif, dan pemakaian tanda koma.",
          simulate() {
            const samples = [
              { soal: "Kapan tanda koma (,) WAJIB vs DILARANG?", steps: "WAJIB koma sebelum: 'tetapi, melainkan, sedangkan'. DILARANG koma sebelum: 'karena, bahwa, agar, jika' bila anak kalimat berada DI BELAKANG induk kalimat!", answer: "Koma sebelum 'tetapi/melainkan/sedangkan'!" },
              { soal: "Bedakan paragraf Deduktif, Induktif, & Ineratif dalam 5 detik:", steps: "Deduktif = kalimat umum/utama di AWAL (#1). Induktif = simpulan payung di AKHIR. Ineratif = simpul penghubung sebab→akibat di TENGAH paragraf!", answer: "Awal=Deduktif • Tengah=Ineratif • Akhir=Induktif" }
            ];
            return pick(samples);
          }
        }
      ]
    }
  };

  // Fallback mapping for remaining topics (Pancasila, Bhinneka, Nasionalisme, UUD 1945, Integritas, Bela Negara, Deret, TKP)
  function getClinicProfile(topicName) {
    if (FORMULA_LIBRARY[topicName]) return FORMULA_LIBRARY[topicName];
    const t = String(topicName || "").toLowerCase();
    if (t.includes("induktif")) return FORMULA_LIBRARY["Verbal - Penalaran Induktif"];
    if (t.includes("berhitung")) return FORMULA_LIBRARY["Numerik - Berhitung"];
    if (t.includes("kuantitatif")) return FORMULA_LIBRARY["Numerik - Perbandingan Kuantitatif"];
    if (t.includes("cerita")) return FORMULA_LIBRARY["Numerik - Soal Cerita"];
    if (t.includes("analogi")) return FORMULA_LIBRARY["Verbal - Analogi"];
    if (t.includes("silogisme")) return FORMULA_LIBRARY["Verbal - Silogisme"];
    if (t.includes("analitis")) return FORMULA_LIBRARY["Verbal - Penalaran Analitis"];
    if (t.includes("figural")) return FORMULA_LIBRARY["Figural & Spasial"];
    if (t.includes("nkri")) return FORMULA_LIBRARY["Pilar Negara (NKRI)"];
    if (t.includes("bahasa")) return FORMULA_LIBRARY["Bahasa Indonesia"];

    // Rich auto-built profile for any other TWK / TIU / TKP topic!
    if (t.includes("deret")) {
      return {
        subtest: "TIU",
        headline: "Trik 5 Detik Deret Angka — 6 Pola Wajib BKN!",
        intro: "Jangan langsung menghitung loncatan 1 langkah! Cek 6 pola berurutan: Selisih 1 tingkat ➔ Bertingkat 2 ➔ Loncat 1/2 (Selang-Seling) ➔ Kali/Bagi ➔ Fibonacci ➔ Kuadrat/Kubik!",
        traps: [
          "🔥 Jika deret NAIK-TURUN tidak beraturan ➔ 90% adalah DERET LONCAT 1 atau LONCAT 2 (pisahkan suku ganjil & genap)!",
          "🔥 Jika deret melonjak sangat tajam ➔ cek PERKALIAN (×2, ×3) atau KUADRAT/KUBIK (n² ± 1)!"
        ],
        formulas: [{
          id: "der-pola",
          tag: "6 POLA DERET",
          title: "Ceklist Cepat Identifikasi Pola Deret Angka",
          formula: "1) ±Konstan  2) Bertingkat (+2,+4,+6)  3) Loncat 1/2  4) ×/÷  5) Fibonacci (uₙ = uₙ₋₁+uₙ₋₂)  6) n²±k",
          when: "Berlaku untuk seluruh soal Deret Angka & Pola Tabel Matriks 2×2 / 3×3.",
          simulate() {
            const a = rInt(3, 12);
            const d1 = rInt(2, 5);
            const step = rInt(2, 4);
            const seq = [a];
            for (let i = 0; i < 4; i++) seq.push(seq[seq.length - 1] + d1 + i * step);
            const next = seq[seq.length - 1] + d1 + 4 * step;
            return {
              soal: `Tentukan suku selanjutnya dari deret bertingkat: ${seq.join(", ")}, ...`,
              steps: `Hitung selisih antar suku: +${d1}, +${d1 + step}, +${d1 + 2 * step}, +${d1 + 3 * step}. Selisih bertambah konstan +${step} tiap langkah ➔ berikutnya +${d1 + 4 * step}! Maka ${seq[seq.length - 1]} + ${d1 + 4 * step} = ${next}.`,
              answer: `${next}`
            };
          }
        }]
      };
    }

    if (t.includes("pancasila")) {
      return {
        subtest: "TWK",
        headline: "Peta 5 Sila Pancasila & 3 Tingkatan Nilai — Anti Tertukar Sila 2 vs Sila 5!",
        intro: "Soal HOTS Pancasila paling sering menjebak antara Sila 2 (kemanusiaan/martabat individu) vs Sila 5 (keadilan sosial/hak umum/pemerataan).",
        traps: [
          "🔥 BEDA SILA 2 vs SILA 5: Sila 2 = empati, HAM, martabat pribadi (jangan permalukan/buly/langgar privasi individu); Sila 5 = pemerataan layanan publik, keseimbangan hak-kewajiban, tidak boros/adil untuk masyarakat luas!",
          "🔥 BEDA NILAI PANCASILA: Nilai Dasar (5 sila tetap) ➔ Instrumental (UUD/UU/PP/Perda) ➔ Praksis (perilaku sehari-hari)!"
        ],
        formulas: [{
          id: "twk-panca",
          tag: "PETA 5 SILA",
          title: "Kata Kunci Kilat Sila 1 s.d. 5",
          formula: "Sila 1: Iman & Toleransi | Sila 2: Martabat & Empati | Sila 3: Persatuan & NKRI | Sila 4: Musyawarah & Aspirasi | Sila 5: Keadilan Sosial & Pemerataan",
          when: "Menjawab semua studi kasus pengamalan sila Pancasila.",
          simulate() {
            const samples = [
              { soal: "RT ingin menempel daftar nama warga penunggak iuran di papan pengumuman. Melanggar sila keberapa?", steps: "Menempel nama penunggak di publik merendahkan MARTABAT & privasi manusia ➔ melanggar SILA KE-2 (Kemanusiaan yang Adil dan Beradab)!", answer: "Sila ke-2 Pancasila" },
              { soal: "Dana pemulihan pascabencana dialokasikan prioritas pada kelompok paling mendesak secara proporsional. Cerminan sila keberapa?", steps: "Pembagian sumber daya publik secara adil & proporsional sesuai kebutuhan masyarakat = SILA KE-5 (Keadilan Sosial)!", answer: "Sila ke-5 Pancasila" }
            ];
            return pick(samples);
          }
        }]
      };
    }

    if (t.includes("bhinneka")) {
      return {
        subtest: "TWK",
        headline: "Bhinneka Tunggal Ika — Kesetaraan & Harmoni Tanpa Penyeragaman Paksa!",
        intro: "Prinsip inti Bhinneka Tunggal Ika: merawat kekhasan budaya/agama daerah SAMBIL membangun interaksi setara tanpa diskriminasi & tanpa memaksa seragam.",
        traps: [
          "🔥 Coret opsi yang memaksa penyeragaman budaya ATAU sebaliknya memisahkan/mengkotak-kotakkan kelompok (eksklusivisme)!"
        ],
        formulas: [{
          id: "twk-bhin",
          tag: "KUNCI BHINNEKA",
          title: "Rumus Pilih Opsi Benar Bhinneka Tunggal Ika",
          formula: "Hormati Batas Adat/Keyakinan + Beri Ruang Partisipasi Setara + Tolak Stereotip/Ejekan",
          when: "Semua kasus keberagaman suku, adat, bahasa, dan budaya di sekolah/kantor/masyarakat.",
          simulate() {
            return {
              soal: "Saat festival lintas daerah, ada unsur adat sakral yang dibatasi tokoh adat untuk hiburan. Sikap paling tepat?",
              steps: "Libatkan tokoh adat untuk mengawasi penyajian & ganti unsur terlarang agar makna tradisi tetap terjaga tanpa mengecualikan kelompoknya!",
              answer: "Hormati batas adat + kolaborasi setara"
            };
          }
        }]
      };
    }

    // Generic smart profile for Nasionalisme / UUD / Integritas / Bela Negara / TKP
    const isTkp = ["pelayanan", "jejaring", "sosial", "teknologi", "profesionalisme", "radikalisme"].some(k => t.includes(k));
    return {
      subtest: isTkp ? "TKP" : "TWK",
      headline: `Bedah Cepat ${topicName} — Pola Opsi Benar & Anti-Jebakan BKN`,
      intro: isTkp
        ? "Di TKP tidak ada jawaban salah (skor 1–5), tapi untuk tembus PG ≥ 166 kamu harus konsisten memburu SKOR 5: solutif langsung, taat SOP/aturan, proaktif, kolaboratif & menjaga etika!"
        : "Pada soal TWK HOTS penalaran, JANGAN sekadar menghafal — pilih opsi yang menjunjung kedaulatan NKRI, konstitusi UUD 1945, integritas tanpa kompromi, & solusi rasional-proporsional!",
      traps: isTkp
        ? [
            "🔥 Coret opsi PASIF (diam saja, menyerahkan ke orang lain, menunggu perintah) ➔ itu skor 1–2!",
            "🔥 Coret opsi REAKTIF/EMOSI atau MELANGGAR SOP demi menolong cepat ➔ skor 5 SELALU solutif + taat aturan resmi!"
          ]
        : [
            "🔥 Bedakan Nasionalisme Progresif (utamakan produk/kedaulatan bangsa secara rasional + tetap kerja sama global) vs Chauvinisme (anti-asing ekstrem = SALAH)!",
            "🔥 Dalam Integritas: tolak gratifikasi, tarik diri saat ada konflik kepentingan keluarga, & laporkan penyimpangan lewat saluran resmi!"
          ],
      formulas: [{
        id: "gen-rule",
        tag: isTkp ? "RUMUS SKOR 5 TKP" : "RUMUS PENALARAN TWK",
        title: isTkp ? "4 Kriteria Wajib Opsi Skor 5 TKP" : "3 Filter Cepat Opsi Benar TWK HOTS",
        formula: isTkp
          ? "1) Solutif Detik Itu + 2) Taat SOP/Prosedur + 3) Melibatkan/Memberdayakan + 4) Etis & Empatik"
          : "1) Sesuai Konstitusi UUD 1945 + 2) Utamakan Kepentingan Publik/NKRI + 3) Proporsional (Non-Ekstrem)",
        when: `Berlaku untuk seluruh studi kasus pada materi ${topicName}.`,
        simulate() {
          return {
            soal: `Cara cepat menyaring 5 opsi pada soal ${topicName}:`,
            steps: isTkp
              ? "Langkah 1: Coret 2 opsi pasif/emosional (skor 1–2). Langkah 2: Bandingkan 2 opsi terkuat — pilih yang menyelesaikan akar masalah TANPA melanggar SOP/privasi/aturan instansi!"
              : "Langkah 1: Coret opsi ekstrem/egois/melanggar hukum. Langkah 2: Pilih opsi yang paling konkret menjaga kepentingan negara, integritas, dan persatuan!",
            answer: isTkp ? "Solutif + Taat SOP = Skor 5!" : "Konstitusional + Proporsional = Kunci!"
          };
        }
      }]
    };
  }

  // ==========================================================================
  // 3. GENERATOR SOAL TAK TERBATAS (PROCEDURAL INFINITE DRILL ENGINE!)
  // ==========================================================================
  function shuffleOpts(correctText, distractors) {
    const uniq = [String(correctText)];
    for (const d of distractors) {
      const ds = String(d);
      if (ds && !uniq.includes(ds)) uniq.push(ds);
      if (uniq.length === 5) break;
    }
    let pad = 1;
    while (uniq.length < 5) {
      const cand = String(Number(correctText) ? Number(correctText) + pad * 3 : `Opsi ${uniq.length + 1}`);
      if (!uniq.includes(cand)) uniq.push(cand);
      pad++;
    }
    for (let i = uniq.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [uniq[i], uniq[j]] = [uniq[j], uniq[i]];
    }
    const letters = ["A", "B", "C", "D", "E"];
    return { options: uniq, answer: letters[uniq.indexOf(String(correctText))] };
  }

  const XY_OPTIONS = [
    "X > Y",
    "X < Y",
    "X = Y",
    "2X = Y",
    "Hubungan X dan Y tidak dapat ditentukan"
  ];

  function genPerbandinganKuantitatif(patternIdx) {
    const p = patternIdx != null ? patternIdx % 12 : rInt(0, 11);

    if (p === 0) {
      // Persen komutatif / hampir komutatif
      const a = pick([12, 16, 18, 24, 28, 32, 36, 44, 48]);
      const b = pick([25, 35, 50, 75, 125]);
      const mode = pick(["eq", "gt", "lt"]);
      const delta = mode === "eq" ? 0 : pick([2, 3, 5]);
      const b2 = mode === "gt" ? b - delta : (mode === "lt" ? b + delta : b);
      const ans = mode === "eq" ? "C" : (mode === "gt" ? "A" : "B");
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Berdasarkan nilai pada tabel berikut, manakah hubungan yang benar antara kuantitas X dan Y?`,
        tableData: {
          headers: ["X", "Y"],
          rows: [[`${a}% dari ${b}`, `${b2}% dari ${a}`]]
        },
        options: XY_OPTIONS,
        answer: ans,
        explanation:
          `🎯 Inti Konsep: Sifat komutatif persen (a% dari b = b% dari a).\n` +
          `⚡ Rumus Cepat Umum: Coret '%', langsung bandingkan hasil kali angkanya: (a × b) vs (b₂ × a)!\n` +
          `✅ Langkah & Kunci: X ➔ ${a} × ${b} = ${fmtNum(a * b)} (${fmtNum((a * b) / 100)}), sedangkan Y ➔ ${b2} × ${a} = ${fmtNum(b2 * a)} (${fmtNum((b2 * a) / 100)}). Maka ${XY_OPTIONS["ABCDE".indexOf(ans)]}. Kunci: ${ans}.`
      };
    }

    if (p === 1) {
      // Pecahan kali silang
      const b = pick([7, 8, 9, 11, 12, 13, 15]);
      const d = pick([6, 9, 10, 13, 14, 16].filter(v => v !== b));
      const a = rInt(2, b - 1);
      const c = rInt(2, d - 1);
      const L = a * d, R = c * b;
      const ans = L > R ? "A" : (L < R ? "B" : "C");
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Perhatikan dua pecahan pada tabel berikut. Manakah hubungan yang tepat antara X dan Y?`,
        tableData: {
          headers: ["X", "Y"],
          rows: [[`${a}/${b}`, `${c}/${d}`]]
        },
        options: XY_OPTIONS,
        answer: ans,
        explanation:
          `🎯 Inti Konsep: Perbandingan dua pecahan beda penyebut.\n` +
          `⚡ Rumus Cepat Umum: Trik Kali Silang (a/b vs c/d ⟺ a·d vs c·b, syarat penyebut positif)!\n` +
          `✅ Langkah & Kunci: Ruas kiri (X) = ${a} × ${d} = ${L}; ruas kanan (Y) = ${c} × ${b} = ${R}. Karena ${L} ${L > R ? ">" : (L < R ? "<" : "=")} ${R}, maka ${XY_OPTIONS["ABCDE".indexOf(ans)]}. Kunci: ${ans}.`
      };
    }

    if (p === 2) {
      // JEBAKAN TIDAK DAPAT DITENTUKAN (Kuadrat / tanda tak pasti!)
      const kind = pick([0, 1, 2]);
      if (kind === 0) {
        const k = pick([3, 4, 5, 6, 7, 8, 9]);
        return {
          patternId: p,
          subtest: "TIU",
          topic: "Numerik - Perbandingan Kuantitatif",
          question: `Diketahui x² = ${k * k} dan y = ${k}. Manakah hubungan yang benar antara kuantitas x dan y?`,
          tableData: { headers: ["X", "Y"], rows: [["x", `${k}`]] },
          options: XY_OPTIONS,
          answer: "E",
          explanation:
            `🎯 Inti Konsep: Persamaan kuadrat x² = k² selalu memiliki DUA akar (+k dan −k).\n` +
            `⚡ Rumus Cepat Umum: Jika tidak ada syarat 'x > 0' atau 'bilangan positif', WAJIB uji nilai positif dan negatif!\n` +
            `✅ Langkah & Kunci: Dari x² = ${k * k} didapat x = +${k} (maka X = Y) ATAU x = −${k} (maka X < Y). Karena ada dua hubungan berbeda dan opsi tidak menyediakan X ≤ Y, maka Hubungan X dan Y tidak dapat ditentukan. Kunci: E.`
        };
      } else if (kind === 1) {
        return {
          patternId: p,
          subtest: "TIU",
          topic: "Numerik - Perbandingan Kuantitatif",
          question: `Diketahui a dan b adalah bilangan real dengan syarat a > b. Tentukan hubungan kuantitas X dan Y pada tabel berikut!`,
          tableData: { headers: ["X", "Y"], rows: [["a²", "b²"]] },
          options: XY_OPTIONS,
          answer: "E",
          explanation:
            `🎯 Inti Konsep: Pengaruh bilangan negatif saat mengkuadratkan pertidaksamaan.\n` +
            `⚡ Rumus Cepat Umum: Uji 4 Angka Sakti {0, 1, −2, ½}! Bila dua uji memberi hasil berlawanan, PASTI Tidak Dapat Ditentukan!\n` +
            `✅ Langkah & Kunci: Uji 1: a = 3, b = 1 ➔ X = 9 > Y = 1 (X > Y). Uji 2: a = 1, b = −4 ➔ X = 1 < Y = 16 (X < Y). Hasil berubah-ubah ➔ Hubungan X dan Y tidak dapat ditentukan. Kunci: E.`
        };
      } else {
        const m = pick([2, 3, 4]);
        return {
          patternId: p,
          subtest: "TIU",
          topic: "Numerik - Perbandingan Kuantitatif",
          question: `Diketahui p > 0 dan q adalah sembarang bilangan real. Tentukan hubungan X dan Y berikut!`,
          tableData: { headers: ["X", "Y"], rows: [[`${m}p + q`, `p + ${m}q`]] },
          options: XY_OPTIONS,
          answer: "E",
          explanation:
            `🎯 Inti Konsep: Menguji ketercukupan informasi variabel dalam pertidaksamaan.\n` +
            `⚡ Rumus Cepat Umum: Hitung selisih (X − Y). Jika masih mengandung variabel bebas tanpa batas, uji 2 angka berlawanan!\n` +
            `✅ Langkah & Kunci: X − Y = ${m - 1}(p − q). Jika p = 2, q = 0 ➔ X > Y; namun jika p = 2, q = 10 ➔ X < Y. Karena q bebas, Hubungan X dan Y tidak dapat ditentukan. Kunci: E.`
        };
      }
    }

    if (p === 3) {
      // Selisih kuadrat a^2 - b^2
      const mid = pick([50, 100, 150, 200, 250]);
      const d = pick([2, 3, 4, 5, 6]);
      const a = mid + d, b = mid - d;
      const xVal = (a - b) * (a + b);
      const diff = pick([-100, 0, 100]);
      const yVal = xVal + diff;
      const ans = xVal > yVal ? "A" : (xVal < yVal ? "B" : "C");
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Berdasarkan informasi pada tabel berikut, manakah hubungan yang benar antara X dan Y?`,
        tableData: { headers: ["X", "Y"], rows: [[`${a}² − ${b}²`, `${fmtNum(yVal)}`]] },
        options: XY_OPTIONS,
        answer: ans,
        explanation:
          `🎯 Inti Konsep: Pemfaktoran selisih dua kuadrat.\n` +
          `⚡ Rumus Cepat Umum: a² − b² = (a − b)(a + b) — jauh lebih cepat daripada mengkuadratkan manual!\n` +
          `✅ Langkah & Kunci: X = (${a} − ${b})(${a} + ${b}) = ${a - b} × ${a + b} = ${fmtNum(xVal)}. Dibandingkan Y = ${fmtNum(yVal)}, maka ${XY_OPTIONS["ABCDE".indexOf(ans)]}. Kunci: ${ans}.`
      };
    }

    if (p === 4) {
      // Berbalik nilai dalam tabel X vs Y
      const cases = [[12, 10, 15], [16, 9, 12], [18, 8, 12], [20, 6, 15], [15, 12, 18], [24, 5, 10]];
      const [p1, h1, p2] = pick(cases);
      const xVal = (p1 * h1) / p2;
      const yVal = xVal + pick([-2, 0, 2]);
      const ans = xVal > yVal ? "A" : (xVal < yVal ? "B" : "C");
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Suatu pekerjaan dapat diselesaikan oleh ${p1} pekerja dalam ${h1} hari. Perhatikan tabel perbandingan X dan Y berikut!`,
        tableData: {
          headers: ["X", "Y"],
          rows: [[`Lama hari jika dikerjakan ${p2} pekerja`, `${yVal} hari`]]
        },
        options: XY_OPTIONS,
        answer: ans,
        explanation:
          `🎯 Inti Konsep: Perbandingan berbalik nilai (pekerja vs hari).\n` +
          `⚡ Rumus Cepat Umum: P₁ × H₁ = P₂ × H₂ (kali lurus, bukan kali silang!).\n` +
          `✅ Langkah & Kunci: X = (${p1} × ${h1}) ÷ ${p2} = ${p1 * h1} ÷ ${p2} = ${xVal} hari. Bandingkan dengan Y = ${yVal} hari ➔ ${XY_OPTIONS["ABCDE".indexOf(ans)]}. Kunci: ${ans}.`
      };
    }

    if (p === 5) {
      // Diskon tunggal vs diskon ganda
      const d1 = pick([20, 25, 30, 40]);
      const d2 = pick([10, 20, 25]);
      const eff = d1 + d2 - (d1 * d2) / 100;
      const sum = d1 + d2;
      const askPay = pick([true, false]);
      const ans = askPay ? "B" : "A";
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: askPay
          ? `Sebuah produk memiliki harga awal sama di Toko A dan Toko B. Tentukan hubungan harga BAYAR X dan Y!`
          : `Bandingkan besar TOTAL PERSENTASE DISKON pada tabel X dan Y berikut!`,
        tableData: {
          headers: ["X", "Y"],
          rows: [askPay
            ? [`Harga bayar diskon tunggal ${sum}%`, `Harga bayar diskon ganda ${d1}% + ${d2}%`]
            : [`Total diskon tunggal ${sum}%`, `Total diskon bertingkat ${d1}% + ${d2}%`]]
        },
        options: XY_OPTIONS,
        answer: ans,
        explanation:
          `🎯 Inti Konsep: Diskon bertingkat selalu lebih kecil dari penjumlahan langsungnya.\n` +
          `⚡ Rumus Cepat Umum: Diskon Efektif = d₁ + d₂ − (d₁ × d₂) / 100.\n` +
          `✅ Langkah & Kunci: Diskon bertingkat ${d1}% + ${d2}% = ${sum}% − ${fmtNum((d1 * d2) / 100)}% = ${fmtNum(eff)}% (lebih kecil dari ${sum}%!). ${askPay ? "Karena diskon Y lebih kecil, harga bayar Y lebih mahal ➔ X < Y!" : "Maka total diskon X > Y!"} Kunci: ${ans}.`
      };
    }

    if (p === 6) {
      // Sistem linier 2X+Y dan X+2Y
      const x = rInt(4, 14), y = rInt(4, 14);
      const c1 = 2 * x + y, c2 = x + 2 * y;
      const ans = x > y ? "A" : (x < y ? "B" : "C");
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Diketahui 2X + Y = ${c1} dan X + 2Y = ${c2}. Manakah hubungan yang benar antara kuantitas X dan Y?`,
        tableData: { headers: ["X", "Y"], rows: [["Nilai X", "Nilai Y"]] },
        options: XY_OPTIONS,
        answer: ans,
        explanation:
          `🎯 Inti Konsep: Eliminasi langsung selisih (X − Y) pada persamaan simetris.\n` +
          `⚡ Rumus Cepat Umum: Jika persamaan berbentuk (2X + Y = A) dan (X + 2Y = B), cukup kurangkan langsung: X − Y = A − B!\n` +
          `✅ Langkah & Kunci: (2X + Y) − (X + 2Y) = ${c1} − ${c2} ➔ X − Y = ${c1 - c2}. (Aslinya X = ${x}, Y = ${y}) ➔ ${XY_OPTIONS["ABCDE".indexOf(ans)]}. Kunci: ${ans}.`
      };
    }

    if (p === 7) {
      // Harga awal sebelum untung/diskon
      const pct = pick([10, 20, 25]);
      const modal = pick([80000, 100000, 120000, 160000, 200000]);
      const jual = modal * (100 + pct) / 100;
      const yVal = modal + pick([-15000, 0, 15000]);
      const ans = modal > yVal ? "A" : (modal < yVal ? "B" : "C");
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Seorang pedagang menjual barang seharga ${fmtRp(jual)} dan memperoleh keuntungan ${pct}%. Tentukan hubungan X dan Y berikut!`,
        tableData: { headers: ["X", "Y"], rows: [["Harga beli (modal) barang", fmtRp(yVal)]] },
        options: XY_OPTIONS,
        answer: ans,
        explanation:
          `🎯 Inti Konsep: Mencari harga modal (100%) dari harga jual setelah untung.\n` +
          `⚡ Rumus Cepat Umum: Modal = Harga Jual ÷ (100% + %Untung) — JANGAN dikurangi langsung dari harga jual!\n` +
          `✅ Langkah & Kunci: X = ${fmtRp(jual)} ÷ ${100 + pct}% = ${fmtRp(modal)}. Bandingkan dengan Y = ${fmtRp(yVal)} ➔ ${XY_OPTIONS["ABCDE".indexOf(ans)]}. Kunci: ${ans}.`
      };
    }

    if (p === 8) {
      // Luas Persegi vs Persegi Panjang dengan keliling sama! (Persegi SELALU lebih luas!)
      const s = pick([10, 12, 14, 16, 18, 20]);
      const d = pick([2, 3, 4, 5]);
      const pLen = s + d, lLen = s - d;
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Persegi A bersisi ${s} cm dan Persegi Panjang B berukuran ${pLen} cm × ${lLen} cm (keduanya berkeliling sama ${4 * s} cm). Bandingkan luas X dan Y!`,
        tableData: { headers: ["X", "Y"], rows: [["Luas Persegi A", "Luas Persegi Panjang B"]] },
        options: XY_OPTIONS,
        answer: "A",
        explanation:
          `🎯 Inti Konsep: Sifat geometri luas maksimum pada keliling yang sama.\n` +
          `⚡ Rumus Cepat Umum: Jika keliling sama, Luas Persegi (s²) SELALU > Luas Persegi Panjang ((s+d)(s−d) = s² − d²)!\n` +
          `✅ Langkah & Kunci: X = ${s}² = ${s * s} cm², sedangkan Y = ${pLen} × ${lLen} = ${pLen * lLen} cm² (lebih kecil sebesar d² = ${d * d}). Maka X > Y! Kunci: A.`
      };
    }

    if (p === 9) {
      // Akar √a + √b vs √(a + b) (√a + √b SELALU > √(a + b) untuk a,b > 0!)
      const a = pick([9, 16, 25, 36]);
      const b = pick([16, 25, 36, 49]);
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Tanpa kalkulator, tentukan hubungan kuantitas X dan Y pada tabel berikut!`,
        tableData: { headers: ["X", "Y"], rows: [[`√${a} + √${b}`, `√(${a} + ${b})`]] },
        options: XY_OPTIONS,
        answer: "A",
        explanation:
          `🎯 Inti Konsep: Ketaksamaan penjumlahan bentuk akar.\n` +
          `⚡ Rumus Cepat Umum: Untuk semua bilangan positif a, b > 0, PASTI berlaku √a + √b > √(a + b) (karena jika dikuadratkan, ruas kiri punya tambahan +2√(ab))!\n` +
          `✅ Langkah & Kunci: X = ${Math.sqrt(a)} + ${Math.sqrt(b)} = ${Math.sqrt(a) + Math.sqrt(b)}, sedangkan Y = √${a + b} ≈ ${fmtNum(Math.sqrt(a + b))}. PASTI X > Y! Kunci: A.`
      };
    }

    if (p === 10) {
      // Gaya Al Faiz / BKN: Opsi Pertidaksamaan & Persamaan Linear (2X > 3Y, 3X = 2Y, dsb.)!
      const x1 = pick([12, 16, 18, 24, 30]);
      const addX = pick([4, 6, 8]);
      const xVal = x1 + addX;
      const y1 = pick([10, 12, 15, 18]);
      const subY = pick([2, 3, 4]);
      const yVal = y1 - subY;
      // Compute exact true relation among linear options!
      const lhs2 = 2 * xVal, rhs3 = 3 * yVal;
      const ansText = lhs2 > rhs3 ? "2X > 3Y" : (lhs2 < rhs3 ? "2X < 3Y" : "2X = 3Y");
      const allOpts = ["2X > 3Y", "2X < 3Y", "2X = 3Y", "X = Y", "Hubungan X dan Y tidak dapat ditentukan"];
      const ansIdx = allOpts.indexOf(ansText);
      const ans = "ABCDE"[ansIdx];
      return {
        patternId: p,
        subtest: "TIU",
        topic: "Numerik - Perbandingan Kuantitatif",
        question: `Perhatikan tabel kuantitas X dan Y bergaya CAT BKN / Al Faiz berikut! Manakah hubungan linear yang BENAR?`,
        tableData: { headers: ["X", "Y"], rows: [[`${x1} + ${addX}`, `${y1} − ${subY}`]] },
        options: allOpts,
        answer: ans,
        explanation:
          `🎯 Inti Konsep: Perbandingan Kuantitatif opsi linear (Al Faiz Tema 2 — Gaya Asli CAT BKN!).\n` +
          `⚡ Rumus Cepat Umum: Cari nilai X dan Y dulu, lalu uji langsung ke koefisien opsi (2X vs 3Y)!\n` +
          `✅ Langkah & Kunci: X = ${xVal} dan Y = ${yVal}. Hitung 2X = ${lhs2} dan 3Y = ${rhs3}. Maka ${ansText}! Kunci: ${ans}.`
      };
    }

    // p === 11: 🆕 KISI-KISI 2026: Perbandingan 3 Data Kuantitatif (X, Y, Z)!
    const pct = pick([20, 25, 30, 40]);
    const base = pick([50, 60, 80]);
    const xVal = (pct * base) / 100;
    const nSq = pick([6, 7, 8, 9]);
    const yVal = (nSq + 1) * (nSq + 1) - nSq * nSq; // odd: 13, 15, 17, 19
    let zVal = pick([10, 14, 21, 26]);
    while (zVal === xVal || zVal === yVal) zVal += 2;
    const items = [{ k: "X", v: xVal }, { k: "Y", v: yVal }, { k: "Z", v: zVal }].sort((a, b) => a.v - b.v);
    const correctChain = `${items[0].k} < ${items[1].k} < ${items[2].k}`;
    const perms = ["X < Y < Z", "X < Z < Y", "Y < X < Z", "Y < Z < X", "Z < X < Y", "Z < Y < X"].filter(s => s !== correctChain);
    const sh3 = shuffleOpts(correctChain, perms.slice(0, 4));
    return {
      patternId: p,
      subtest: "TIU",
      topic: "Numerik - Perbandingan Kuantitatif",
      question: `🆕 [Kisi-Kisi 2026: 3 Data Kuantitatif!] Perhatikan nilai X, Y, dan Z pada tabel berikut! Urutan yang benar dari terkecil ke terbesar adalah...`,
      tableData: { headers: ["X", "Y", "Z"], rows: [[`${pct}% dari ${base}`, `${nSq + 1}² − ${nSq}²`, `${zVal}`]] },
      options: sh3.options,
      answer: sh3.answer,
      explanation:
        `🎯 Inti Konsep: Perbandingan 3 Data Kuantitatif (KepmenPAN-RB No. 674/2026!).\n` +
        `⚡ Rumus Cepat Umum: Sederhanakan tiap kolom pakai rumus kilat (persen & selisih kuadrat (a−b)(a+b)), lalu urutkan terkecil ➔ terbesar!\n` +
        `✅ Langkah & Kunci: X = ${fmtNum(xVal)}, Y = (${nSq + 1}−${nSq})(${nSq + 1}+${nSq}) = ${yVal}, Z = ${zVal}. Urutan: ${items.map(i => `${i.k}(${fmtNum(i.v)})`).join(" < ")} ➔ ${correctChain}. Kunci: ${sh3.answer}.`
    };
  }

  function genSoalCerita(patternIdx) {
    const p = patternIdx != null ? patternIdx % 11 : rInt(0, 10);

    if (p === 0) {
      // Proyek terhenti
      const cases = [
        [18, 30, 12, 6], [20, 40, 10, 6], [24, 50, 14, 12],
        [15, 28, 8, 5], [16, 36, 12, 8], [30, 45, 15, 10], [12, 25, 10, 3], [21, 32, 8, 6]
      ];
      const [P, T, S, L] = pick(cases);
      const sisa = T - S - L;
      const ansNum = (P * L) / sisa;
      const sh = shuffleOpts(`${ansNum} orang`, [
        `${ansNum + 2} orang`, `${Math.max(1, ansNum - 2)} orang`, `${P + ansNum} orang`, `${ansNum + 4} orang`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Sebuah proyek jalan ditargetkan selesai dalam ${T} hari oleh ${P} pekerja. Setelah berjalan ${S} hari, pekerjaan terhenti selama ${L} hari karena cuaca ekstrem. Berapa jumlah pekerja TAMBAHAN yang diperlukan agar proyek selesai tepat waktu?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Perbandingan berbalik nilai pada proyek terhenti.\n` +
          `⚡ Rumus Cepat Umum: Tambahan Pekerja = (P_awal × Hari_Terhenti) ÷ (Target − Sudah_Kerja − Hari_Terhenti).\n` +
          `✅ Langkah & Kunci: Sisa hari = ${T} − ${S} − ${L} = ${sisa} hari. Tambahan = (${P} × ${L}) ÷ ${sisa} = ${P * L} ÷ ${sisa} = ${ansNum} orang! (Jangan tertipu total pekerja ${P + ansNum} orang!). Kunci: ${sh.answer}.`
      };
    }

    if (p === 1) {
      // Kerja bersama 2 pompa / pekerja
      const pairs = [[6, 3], [12, 4], [15, 10], [20, 5], [30, 20], [24, 8], [18, 9], [12, 6], [60, 20], [30, 15]];
      const [a, b] = pick(pairs);
      const res = (a * b) / (a + b);
      const sh = shuffleOpts(`${res} menit`, [
        `${res + 2} menit`, `${Math.max(1, res - 1)} menit`, `${Math.round((a + b) / 2)} menit`, `${res + 4} menit`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Mesin cetak A mampu menyelesaikan 1 paket modul dalam ${a} menit, sedangkan Mesin B menyelesaikannya dalam ${b} menit. Jika kedua mesin bekerja bersamaan, berapa menit paket tersebut selesai?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Laju kerja gabungan 2 mesin/pekerja.\n` +
          `⚡ Rumus Cepat Umum: t_gabung = (A × B) ÷ (A + B) ("Kali dibagi Tambah").\n` +
          `✅ Langkah & Kunci: t = (${a} × ${b}) ÷ (${a} + ${b}) = ${a * b} ÷ ${a + b} = ${res} menit. Kunci: ${sh.answer}.`
      };
    }

    if (p === 2) {
      // Rumus S-O-W (3 variabel)
      const s1 = pick([4, 5, 6, 8]);
      const w1 = pick([3, 4, 5, 6]);
      const rate = pick([2, 3, 4, 5]);
      const o1 = s1 * w1 * rate;
      const s2 = pick([6, 8, 9, 10, 12]);
      const w2 = pick([4, 5, 6, 7]);
      const o2 = s2 * w2 * rate;
      const sh = shuffleOpts(`${o2} unit`, [
        `${o2 - rate * 4} unit`, `${o2 + rate * 4} unit`, `${Math.round(o2 * 0.75)} unit`, `${o2 + rate * 8} unit`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Di sebuah pabrik, ${s1} mesin mampu memproduksi ${o1} unit komponen dalam ${w1} jam. Berapa unit komponen yang dapat dihasilkan oleh ${s2} mesin identik dalam ${w2} jam?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Perbandingan majemuk 3 variabel (Subjek–Objek–Waktu).\n` +
          `⚡ Rumus Cepat Umum: Rumus S-O-W ➔ Objek₁ ÷ (Subjek₁ × Waktu₁) = Objek₂ ÷ (Subjek₂ × Waktu₂).\n` +
          `✅ Langkah & Kunci: ${o1} ÷ (${s1} × ${w1}) = O₂ ÷ (${s2} × ${w2}) ➔ ${rate} = O₂ ÷ ${s2 * w2} ➔ O₂ = ${rate} × ${s2 * w2} = ${o2} unit. Kunci: ${sh.answer}.`
      };
    }

    if (p === 3) {
      // Kecepatan berpapasan
      const v1 = pick([40, 45, 50, 55, 60]);
      const v2 = pick([50, 55, 60, 65, 70]);
      const t = pick([2, 3, 4]);
      const dist = (v1 + v2) * t;
      const h0 = pick([7, 8, 9]);
      const ansStr = `Pukul ${String(h0 + t).padStart(2, "0")}.00`;
      const sh = shuffleOpts(ansStr, [
        `Pukul ${String(h0 + t - 1).padStart(2, "0")}.30`,
        `Pukul ${String(h0 + t).padStart(2, "0")}.30`,
        `Pukul ${String(h0 + t + 1).padStart(2, "0")}.00`,
        `Pukul ${String(h0 + t - 1).padStart(2, "0")}.00`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Jarak Kota P ke Kota Q adalah ${dist} km. Pada pukul 0${h0}.00, mobil A berangkat dari P menuju Q (${v1} km/jam), dan pada waktu sama mobil B berangkat dari Q menuju P (${v2} km/jam). Pukul berapa keduanya berpapasan?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Waktu berpapasan dua kendaraan saling mendekat.\n` +
          `⚡ Rumus Cepat Umum: t_papas = (Jarak − Jarak_Duluan) ÷ (v₁ + v₂).\n` +
          `✅ Langkah & Kunci: t = ${dist} ÷ (${v1} + ${v2}) = ${dist} ÷ ${v1 + v2} = ${t} jam. Berangkat 0${h0}.00 + ${t} jam = ${ansStr}. Kunci: ${sh.answer}.`
      };
    }

    if (p === 4) {
      // Susul menyusul
      const cases = [[40, 60, 1], [45, 60, 1], [50, 75, 1], [30, 45, 1], [40, 50, 0.5], [60, 80, 0.5]];
      const [v1, v2, dt] = pick(cases);
      const t = (v1 * dt) / (v2 - v1);
      const ansStr = `${fmtNum(t)} jam`;
      const sh = shuffleOpts(ansStr, [
        `${fmtNum(t + 0.5)} jam`, `${fmtNum(t + 1)} jam`, `${fmtNum(Math.max(0.5, t - 0.5))} jam`, `${fmtNum(t + 1.5)} jam`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Kurir A berangkat dari gudang dengan kecepatan ${v1} km/jam. Sebanyak ${dt === 0.5 ? "30 menit" : "1 jam"} kemudian, Kurir B menyusul lewat jalur sama dengan kecepatan ${v2} km/jam. Berapa jam setelah berangkat Kurir B berhasil menyusul Kurir A?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Waktu susul-menyusul pada lintasan searah.\n` +
          `⚡ Rumus Cepat Umum: t_susul = (v_depan × Δt_selisih) ÷ (v_belakang − v_depan).\n` +
          `✅ Langkah & Kunci: Jarak duluan = ${v1} × ${dt} = ${v1 * dt} km. Selisih kecepatan = ${v2} − ${v1} = ${v2 - v1} km/jam. Maka t = ${v1 * dt} ÷ ${v2 - v1} = ${ansStr}. Kunci: ${sh.answer}.`
      };
    }

    if (p === 5) {
      // Kecepatan rata-rata bolak-balik
      const pairs = [[40, 60], [30, 60], [60, 90], [20, 30], [45, 90], [50, 75]];
      const [v1, v2] = pick(pairs);
      const avg = (2 * v1 * v2) / (v1 + v2);
      const trap = (v1 + v2) / 2;
      const sh = shuffleOpts(`${avg} km/jam`, [
        `${trap} km/jam`, `${avg - 4} km/jam`, `${avg + 4} km/jam`, `${avg + 6} km/jam`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Dina menempuh perjalanan pulang-pergi melalui jalan yang sama. Saat pergi kecepatannya ${v1} km/jam dan saat pulang kecepatannya ${v2} km/jam. Berapa kecepatan rata-rata keseluruhan perjalanannya?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Kecepatan rata-rata harmonik pada jarak pergi = jarak pulang.\n` +
          `⚡ Rumus Cepat Umum: v_rata = (2 × v₁ × v₂) ÷ (v₁ + v₂) — AWAS, BUKAN (v₁ + v₂) ÷ 2 = ${trap}!\n` +
          `✅ Langkah & Kunci: v_rata = (2 × ${v1} × ${v2}) ÷ (${v1} + ${v2}) = ${2 * v1 * v2} ÷ ${v1 + v2} = ${avg} km/jam. Kunci: ${sh.answer}.`
      };
    }

    if (p === 6) {
      // Rata-rata gabungan (Trik Timbangan!)
      const r1 = pick([70, 72, 74, 75, 76]);
      const r2 = r1 + pick([6, 8, 10, 12]);
      const rg = r1 + pick([2, 3, 4]);
      const d1 = Math.abs(r2 - rg), d2 = Math.abs(rg - r1);
      const g = gcd(d1, d2);
      const a = d1 / g, b = d2 / g;
      const mult = pick([4, 5, 6]);
      const total = (a + b) * mult;
      const n1 = a * mult;
      const sh = shuffleOpts(`${n1} orang`, [
        `${total - n1} orang`, `${n1 + 2} orang`, `${Math.max(2, n1 - 2)} orang`, `${n1 + 4} orang`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Dalam sebuah pelatihan berjumlah ${total} peserta, rata-rata skor kelompok A adalah ${r1}, kelompok B adalah ${r2}, dan rata-rata gabungan seluruh peserta adalah ${rg}. Berapa banyak peserta di kelompok A?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Rasio jumlah anggota pada rata-rata gabungan.\n` +
          `⚡ Rumus Cepat Umum: Trik Timbangan Silang ➔ nA : nB = |R_gab − R_B| : |R_gab − R_A|.\n` +
          `✅ Langkah & Kunci: nA : nB = |${rg} − ${r2}| : |${rg} − ${r1}| = ${d1} : ${d2} = ${a} : ${b}. Maka nA = (${a} ÷ ${a + b}) × ${total} = ${n1} orang. Kunci: ${sh.answer}.`
      };
    }

    if (p === 7) {
      // Diskon ganda harga bayar
      const harga = pick([200000, 250000, 300000, 400000, 500000]);
      const d1 = pick([20, 25, 30, 40]);
      const d2 = pick([10, 20]);
      const bayar = harga * (1 - d1 / 100) * (1 - d2 / 100);
      const trap = harga * (1 - (d1 + d2) / 100);
      const sh = shuffleOpts(fmtRp(bayar), [
        fmtRp(trap), fmtRp(bayar + 10000), fmtRp(bayar - 10000), fmtRp(bayar + 20000)
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Sebuah tas berlabel harga ${fmtRp(harga)} mendapat diskon bertingkat ${d1}% + ${d2}%. Berapa rupiah harga akhir yang harus dibayar pembeli?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Harga bayar pada diskon bertingkat (bukan dijumlah langsung!).\n` +
          `⚡ Rumus Cepat Umum: Harga Bayar = Harga Awal × (100% − d₁%) × (100% − d₂%).\n` +
          `✅ Langkah & Kunci: Bayar = ${fmtRp(harga)} × ${100 - d1}% × ${100 - d2}% = ${fmtRp(bayar)} (AWAS jebakan diskon langsung ${d1 + d2}% = ${fmtRp(trap)}!). Kunci: ${sh.answer}.`
      };
    }

    if (p === 8) {
      // Perbandingan umur (selisih umur konstan!)
      const mult = pick([4, 5, 6]);
      const a = 3 * mult, b = 5 * mult;
      const diff = b - a;
      const k = pick([4, 6, 8]);
      const sh = shuffleOpts(`${a + k} tahun`, [
        `${b + k} tahun`, `${a} tahun`, `${a + k + 2} tahun`, `${a + k - 2} tahun`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Perbandingan umur Ani dan Budi saat ini adalah 3 : 5. Jika selisih umur mereka adalah ${diff} tahun, berapakah umur Ani ${k} tahun yang akan datang?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Rasio umur memanfaatkan sifat selisih umur konstan.\n` +
          `⚡ Rumus Cepat Umum: 1 bagian rasio = Selisih Umur ÷ Selisih Rasio; jangan lupa tambahkan +${k} tahun sesuai pertanyaan!\n` +
          `✅ Langkah & Kunci: Selisih rasio = 5 − 3 = 2 bagian = ${diff} tahun ➔ 1 bagian = ${mult} tahun. Umur Ani sekarang = 3 × ${mult} = ${a} tahun ➔ ${k} tahun lagi = ${a} + ${k} = ${a + k} tahun. Kunci: ${sh.answer}.`
      };
    }

    if (p === 9) {
      // Jabat tangan / Kombinasi
      const n = pick([8, 10, 12, 14, 15, 16, 20]);
      const res = (n * (n - 1)) / 2;
      const sh = shuffleOpts(`${res} kali`, [
        `${n * (n - 1)} kali`, `${res + n} kali`, `${res - n} kali`, `${res + 5} kali`
      ]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
        question: `Pada pembukaan rapat koordinasi hadir ${n} kepala divisi. Jika setiap orang saling berjabat tangan tepat satu kali satu sama lain, berapa total jabat tangan yang terjadi?`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Kombinasi 2 unsur C(n, 2) pada kasus jabat tangan/pertandingan.\n` +
          `⚡ Rumus Cepat Umum: Total = n(n − 1) ÷ 2.\n` +
          `✅ Langkah & Kunci: Total = (${n} × ${n - 1}) ÷ 2 = ${n * (n - 1)} ÷ 2 = ${res} kali. Kunci: ${sh.answer}.`
      };
    }

    // p === 10: Pekerja Campuran Pria & Wanita (Sang Tutor HOTS!)
    const sets = [
      [10, 6, 18, 5, 2, 3],
      [12, 5, 15, 6, 3, 5],
      [8, 9, 12, 6, 3, 2],
      [6, 10, 10, 9, 2, 3],
      [15, 4, 20, 3, 3, 2]
    ];
    const [p1, h1, w1, h2, p2, w2] = pick(sets);
    const tP = (p1 * h1) / p2;
    const tW = (w1 * h2) / w2;
    const ans = (tP * tW) / (tP + tW);
    const sh = shuffleOpts(`${fmtNum(ans)} hari`, [
      `${fmtNum(ans + 3)} hari`, `${fmtNum(ans + 6)} hari`, `${fmtNum(Math.max(2, ans - 3))} hari`, `${fmtNum(Math.round((tP + tW) / 2))} hari`
    ]);
    return {
      patternId: p, subtest: "TIU", topic: "Numerik - Soal Cerita",
      question: `Suatu pekerjaan dapat diselesaikan dalam ${h1} hari oleh ${p1} pekerja pria ATAU dalam ${h2} hari oleh ${w1} pekerja wanita. Berapa hari pekerjaan itu selesai jika dikerjakan bersama oleh ${p2} pria DAN ${w2} wanita?`,
      options: sh.options, answer: sh.answer,
      explanation:
        `🎯 Inti Konsep: Pekerja campuran beda produktivitas (Sang Tutor HOTS BKN).\n` +
        `⚡ Rumus Cepat Umum: Cari t_P = (P₁×H₁)÷P₂ dan t_W = (W₁×H₂)÷W₂, lalu gabung pakai (t_P × t_W) ÷ (t_P + t_W)!\n` +
        `✅ Langkah & Kunci: t_P = (${p1}×${h1})÷${p2} = ${fmtNum(tP)} hari; t_W = (${w1}×${h2})÷${w2} = ${fmtNum(tW)} hari. Gabung = (${fmtNum(tP)}×${fmtNum(tW)})÷(${fmtNum(tP)}+${fmtNum(tW)}) = ${fmtNum(ans)} hari! Kunci: ${sh.answer}.`
    };
  }

  function genDeretAngka(patternIdx) {
    const p = patternIdx != null ? patternIdx % 3 : rInt(0, 2);
    if (p === 0) {
      // Bertingkat 2
      const a = rInt(2, 12), d = rInt(2, 5), s = rInt(2, 4);
      const seq = [a];
      for (let i = 0; i < 4; i++) seq.push(seq[seq.length - 1] + d + i * s);
      const ans = seq[seq.length - 1] + d + 4 * s;
      const sh = shuffleOpts(ans, [ans + s, ans - s, ans + 2, ans - 2]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Deret Angka",
        question: `Tentukan bilangan yang tepat untuk melengkapi deret berikut: ${seq.join(", ")}, ...`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Deret aritmetika bertingkat dua.\n` +
          `⚡ Rumus Cepat Umum: Cari selisih tingkat 1, lalu cek pertambahan konstan di tingkat 2 (+${s})!\n` +
          `✅ Langkah & Kunci: Selisih = +${d}, +${d + s}, +${d + 2 * s}, +${d + 3 * s} ➔ berikutnya +${d + 4 * s}. Jadi ${seq[seq.length - 1]} + ${d + 4 * s} = ${ans}. Kunci: ${sh.answer}.`
      };
    } else if (p === 1) {
      // Loncat 1 (2 larik!)
      const a1 = rInt(5, 18), da = rInt(3, 7);
      const b1 = rInt(40, 75), db = rInt(3, 6);
      const seq = [a1, b1, a1 + da, b1 - db, a1 + 2 * da, b1 - 2 * db];
      const ans = a1 + 3 * da;
      const sh = shuffleOpts(ans, [b1 - 3 * db, ans + da, ans - 2, ans + 3]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Deret Angka",
        question: `Angka selanjutnya yang tepat pada deret berikut adalah: ${seq.join(", ")}, ...`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Deret 2 larik (loncat 1 suku — ganjil naik, genap turun).\n` +
          `⚡ Rumus Cepat Umum: Jika deret naik-turun, pisahkan posisi ganjil (#1,#3,#5,#7) dan genap (#2,#4,#6)!\n` +
          `✅ Langkah & Kunci: Larik ganjil (+${da}): ${a1}, ${a1 + da}, ${a1 + 2 * da} ➔ berikutnya ${a1 + 2 * da} + ${da} = ${ans}. Kunci: ${sh.answer}.`
      };
    } else {
      // Fibonacci
      const a = rInt(2, 7), b = rInt(3, 9);
      const seq = [a, b];
      for (let i = 0; i < 4; i++) seq.push(seq[seq.length - 1] + seq[seq.length - 2]);
      const ans = seq[seq.length - 1] + seq[seq.length - 2];
      const sh = shuffleOpts(ans, [ans + 2, ans - 2, ans + 5, ans - 4]);
      return {
        patternId: p, subtest: "TIU", topic: "Numerik - Deret Angka",
        question: `Lanjutkan pola bilangan berikut: ${seq.join(", ")}, ...`,
        options: sh.options, answer: sh.answer,
        explanation:
          `🎯 Inti Konsep: Deret Fibonacci (jumlah 2 suku tepat sebelumnya).\n` +
          `⚡ Rumus Cepat Umum: uₙ = uₙ₋₁ + uₙ₋₂.\n` +
          `✅ Langkah & Kunci: Dua suku terakhir adalah ${seq[seq.length - 2]} dan ${seq[seq.length - 1]} ➔ ${seq[seq.length - 2]} + ${seq[seq.length - 1]} = ${ans}. Kunci: ${sh.answer}.`
      };
    }
  }

  function generateInfiniteDrillSet(topic, count) {
    const out = [];
    const n = Math.max(3, Math.min(20, Number(count) || 10));
    const bank = window.CPNS_QUESTION_BANK || [];

    if (topic === "Numerik - Perbandingan Kuantitatif") {
      for (let i = 0; i < n; i++) out.push(genPerbandinganKuantitatif(i));
      return out;
    }
    if (topic === "Numerik - Soal Cerita") {
      for (let i = 0; i < n; i++) out.push(genSoalCerita(i));
      return out;
    }
    if (topic === "Numerik - Deret Angka") {
      for (let i = 0; i < n; i++) out.push(genDeretAngka(i));
      return out;
    }
    if (topic === "__MIX_NUMERIC__") {
      for (let i = 0; i < n; i++) {
        out.push(i % 2 === 0 ? genPerbandinganKuantitatif(Math.floor(i / 2)) : genSoalCerita(Math.floor(i / 2)));
      }
      return out;
    }

    // For Verbal / Figural / TWK / TKP topics: sample fresh shuffled questions from our huge 1,095-question bank!
    const pool = bank.filter(q => q.topic === topic);
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, n).map(q => ({ ...q, fromBank: true }));
  }

  // ==========================================================================
  // 4. BUILT-IN SMART CPNS AI SOLVER + OPTIONAL LIVE GEMINI AI GRATIS (Rp0!)
  // ==========================================================================
  function solveWithBuiltinAI(promptText) {
    const raw = String(promptText || "").trim();
    const low = raw.toLowerCase();
    const nums = (raw.match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(",", ".")));

    // 1. Proyek terhenti auto-calculator!
    if ((low.includes("proyek") || low.includes("pekerja") || low.includes("terhenti") || low.includes("libur")) && nums.length >= 4) {
      const [a, b, c, d] = nums;
      // Identify largest as target days or pekerja reasonably: allow both orders (P, T, S, L) or (T, P, S, L)
      let P = a, T = b, S = c, L = d;
      if (T <= S + L && a > c + d) { T = a; P = b; }
      const sisa = T - S - L;
      if (sisa > 0) {
        const add = (P * L) / sisa;
        return `🧮 **Kalkulator Rumus Sakti Proyek Terhenti:**\n` +
          `• Diketahui: Pekerja awal = **${P}**, Target = **${T} hari**, Sudah jalan = **${S} hari**, Terhenti = **${L} hari**.\n` +
          `• **Rumus Universal:** \`Tambahan = (P_awal × Hari_Terhenti) ÷ (Target − Sudah_Kerja − Hari_Terhenti)\`\n` +
          `• Sisa hari kerja = \`${T} − ${S} − ${L} = ${sisa} hari\`.\n` +
          `• **Tambahan Pekerja** = \`(${P} × ${L}) ÷ ${sisa} = ${fmtNum(add)} orang\` (Total pekerja = **${fmtNum(P + add)} orang**)!`;
      }
    }

    // 2. Diskon bertingkat auto-calculator!
    if ((low.includes("diskon") || low.includes("potongan")) && nums.length >= 2) {
      const d1 = nums[0], d2 = nums[1];
      if (d1 < 100 && d2 < 100) {
        const eff = d1 + d2 - (d1 * d2) / 100;
        const harga = nums.find(x => x >= 1000);
        let extra = "";
        if (harga) {
          const bayar = harga * (1 - eff / 100);
          extra = `\n• Harga bayar dari ${fmtRp(harga)} = **${fmtRp(bayar)}**!`;
        }
        return `🏷️ **Rumus Sakti Diskon Bertingkat (${d1}% + ${d2}%):**\n` +
          `• **Rumus Universal:** \`Diskon Efektif = d₁ + d₂ − (d₁ × d₂) / 100\`\n` +
          `• Hitung: \`${d1} + ${d2} − (${d1}×${d2})/100 = ${fmtNum(eff)}%\` (LEBIH KECIL dari ${d1 + d2}%!)${extra}`;
      }
    }

    // 3. Kerja bersama 2 pompa / 2 orang!
    if ((low.includes("pompa") || low.includes("bersama") || low.includes("keran")) && nums.length >= 2) {
      const a = nums[0], b = nums[1];
      if (a > 0 && b > 0) {
        const res = (a * b) / (a + b);
        return `⚙️ **Rumus Sakti Kerja Bersama (Kali dibagi Tambah):**\n` +
          `• **Rumus Universal:** \`t_gabung = (A × B) ÷ (A + B)\`\n` +
          `• Hitung: \`(${a} × ${b}) ÷ (${a} + ${b}) = ${fmtNum(a * b)} ÷ ${fmtNum(a + b)} = ${fmtNum(res)}\` (satuan waktu sama dengan soal)!`;
      }
    }

    // 4. Berpapasan auto-calculator!
    if (low.includes("papas") && nums.length >= 3) {
      const sorted = [...nums].sort((x, y) => y - x);
      const S = sorted[0], v1 = sorted[1], v2 = sorted[2];
      const t = S / (v1 + v2);
      return `🚗 **Rumus Sakti Kecepatan Berpapasan:**\n` +
        `• **Rumus Universal:** \`t_papas = (Jarak − Jarak_Duluan) ÷ (v₁ + v₂)\`\n` +
        `• Dengan Jarak = **${S}**, v₁ = **${v1}**, v₂ = **${v2}** ➔ \`t = ${S} ÷ (${v1} + ${v2}) = ${fmtNum(t)} jam\`!`;
    }

    // 5. Bolak-balik kecepatan rata-rata!
    if ((low.includes("bolak") || low.includes("pulang") || low.includes("pergi")) && nums.length >= 2) {
      const v1 = nums[0], v2 = nums[1];
      const avg = (2 * v1 * v2) / (v1 + v2);
      return `🏁 **Rumus Sakti Kecepatan Rata-Rata Bolak-Balik:**\n` +
        `• **Rumus Universal:** \`v_rata = (2 × v₁ × v₂) ÷ (v₁ + v₂)\` *(JANGAN pakai (v₁+v₂)/2!)*\n` +
        `• Hitung: \`(2 × ${v1} × ${v2}) ÷ (${v1} + ${v2}) = ${fmtNum(avg)} km/jam\`!`;
    }

    // 6. Penjelasan X vs Y / Tidak dapat ditentukan!
    if (low.includes("x dan y") || low.includes("x vs y") || low.includes("kuantitatif") || low.includes("tidak dapat ditentukan")) {
      return `⚖️ **Rahasia Menguasai Perbandingan Kuantitatif (X vs Y) dalam 15 Detik:**\n` +
        `1. **Uji 4 Angka Sakti \`{0, 1, −2, ½}\`:** Jika soal hanya memberi huruf/pertidaksamaan umum (misal \`a > b\` atau \`x² = 16\`), masukkan minimal 2 angka (positif & negatif/pecahan). Jika hasilnya berubah dari \`X > Y\` jadi \`X < Y\`, jawabannya **PASTI "Hubungan X dan Y tidak dapat ditentukan"**!\n` +
        `2. **Persen Komutatif:** \`a% dari b\` SELALU SAMA dengan \`b% dari a\`!\n` +
        `3. **Pecahan Beda Penyebut:** Pakai **Kali Silang** (\`a/b vs c/d ⟺ a·d vs c·b\`)!\n` +
        `4. **Selisih Kuadrat:** \`a² − b² = (a − b)(a + b)\`!\n` +
        `5. **Berbalik Nilai (Pekerja↔Hari):** Kali lurus \`P₁·H₁ = P₂·H₂\`!\n\n` +
        `💡 *Tips:* Klik tab **♾️ Generator Soal Tak Terbatas** di atas lalu pilih **Perbandingan Kuantitatif** untuk latihan angka acak tanpa batas!`;
    }

    // 7. Penjelasan NKRI / Silogisme / Analogi / Bahasa Indonesia
    if (low.includes("nkri") || low.includes("otonomi") || low.includes("pasal 18") || low.includes("pasal 37")) {
      return `🇮🇩 **Poin Emas Pilar Negara NKRI (Wajib Hafal TWK!):**\n` +
        `• **Pasal 1(1):** Indonesia adalah Negara Kesatuan yang berbentuk Republik.\n` +
        `• **Pasal 37(5):** Bentuk NKRI **TIDAK DAPAT DIUBAH** (final!).\n` +
        `• **Pasal 25A & Deklarasi Djuanda 1957:** Negara Kepulauan — laut adalah penghubung, bukan pemisah! Batas laut: Teritorial **12 mil**, ZEE **200 mil**.\n` +
        `• **6 Urusan Absolut Pusat (UU 23/2014):** **PO-PER-KE-YUS-MON-AG** (Politik LN, Pertahanan, Keamanan, Yustisi, Moneter/Fiskal, Agama).\n` +
        `• **3 Asas Otonomi:** Desentralisasi (serah penuh ke daerah), Dekonsentrasi (pelimpahan pusat ke Gubernur), Tugas Pembantuan (penugasan ke daerah/desa).`;
    }
    if (low.includes("silogisme") || low.includes("tollens") || low.includes("premis")) {
      return `🧠 **3 Hukum Mutlak Silogisme:**\n` +
        `1. **Coret Tengah:** \`P ➔ Q\` dan \`Q ➔ R\` ⟹ \`P ➔ R\`.\n` +
        `2. **Modus Tollens:** \`P ➔ Q\` dan \`~Q\` ⟹ \`~P\` (AWAS: jika premis 2 adalah \`~P\`, TIDAK bisa disimpulkan \`~Q\`!).\n` +
        `3. **Hukum Sebagian:** Jika ada 1 premis pakai kata *'Sebagian/Ada'*, kesimpulan WAJIB pakai *'Sebagian/Ada'*!`;
    }
    if (low.includes("analogi") || low.includes("padanan")) {
      return `🔗 **Trik Anti-Terbalik Verbal Analogi:**\n` +
        `Buat **1 kalimat jembatan spesifik dari kiri ke kanan** (misal: *"DOKTER bekerja menggunakan alat utama STETOSKOP"*), lalu masukkan kata opsi di urutan yang SAMA persis! Jika masih ada 2 opsi cocok, persempit kalimatnya dan cek jenis kata (benda/kerja/sifat).`;
    }

    // Default helpful response tailored to active topic!
    const prof = getClinicProfile(clinicState.activeTopic);
    return `🤖 **Kodi AI Tutor (${clinicState.activeTopic}):**\n` +
      `${prof.intro}\n\n` +
      `**Rumus/Aturan Kunci:**\n` +
      prof.formulas.slice(0, 3).map((f, i) => `${i + 1}. **${f.title}:** \`${f.formula}\``).join("\n") +
      `\n\n💡 *Kamu juga bisa mengetik soal angka langsung (contoh: "proyek 24 pekerja 40 hari sudah jalan 10 hari terhenti 6 hari" atau "diskon 30% lalu 20% dari 200000") agar aku hitung otomatis — atau sambungkan **Gemini AI Gratis (Rp0)** di tombol ⚙️ atas untuk diskusi bebas tanpa batas!*`;
  }

  async function askGeminiLive(promptText) {
    const apiKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
    if (!apiKey) return null;

    const weakInfo = typeof window.cpnsGetWeakTopicsText === "function" ? window.cpnsGetWeakTopicsText() : clinicState.activeTopic;
    const systemPrompt =
      `Kamu adalah Tutor AI CPNS SKD 2026/2027 yang sabar, ramah, dan jenius matematika/logika berbahasa Indonesia. ` +
      `Fokus kelemahan siswa saat ini: ${weakInfo}. Topik aktif: ${clinicState.activeTopic}. ` +
      `Selalu berikan: (1) Penjelasan super gampang dipahami, (2) RUMUS CEPAT UNIVERSAL yang berlaku untuk SEMUA angka (bukan cuma 1 soal), (3) Langkah hitung ringkas & 1 contoh angka lain. Gunakan format rapi dengan poin & cetak tebal.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: systemPrompt + "\n\nPertanyaan siswa:\n" + promptText }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 900 }
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!txt) throw new Error("Respon kosong dari Gemini");
    return txt;
  }

  function formatAiMarkdown(txt) {
    return esc(txt)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code class='cc-code'>$1</code>")
      .replace(/\n/g, "<br>");
  }

  // ==========================================================================
  // 5. PUBLIC ACTIONS FOR UI
  // ==========================================================================
  window.cpnsOpenAiClinic = function (topicName, mode) {
    if (window.sfx) sfx.playClick();
    if (topicName) {
      clinicState.activeTopic = topicName;
      clinicState.drillTopic = topicName;
    }
    clinicState.activeMode = mode || "formulas";
    if (window.cpnsState) {
      window.cpnsState.view = "hub";
      window.cpnsState.hubTab = "clinic";
    }
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  window.cpnsClinicSetTopic = function (topicName) {
    if (window.sfx) sfx.playClick();
    clinicState.activeTopic = topicName;
    clinicState.drillTopic = topicName;
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
  };

  window.cpnsClinicSetMode = function (mode) {
    if (window.sfx) sfx.playClick();
    clinicState.activeMode = mode;
    if (mode === "drill" && !clinicState.drillQuestions.length) {
      clinicState.drillQuestions = generateInfiniteDrillSet(clinicState.drillTopic, clinicState.drillCount);
      clinicState.drillIndex = 0;
      clinicState.drillAnswers = {};
      clinicState.drillRevealed = {};
    }
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
  };

  window.cpnsClinicRollSim = function (formulaId) {
    if (window.sfx) sfx.playClick();
    const prof = getClinicProfile(clinicState.activeTopic);
    const f = (prof.formulas || []).find(item => item.id === formulaId);
    if (f && typeof f.simulate === "function") {
      clinicState.simSeeds[formulaId] = f.simulate();
    }
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
  };

  window.cpnsClinicGenerateDrill = function (topicOverride, countOverride) {
    if (window.sfx) sfx.playClick();
    if (topicOverride) clinicState.drillTopic = topicOverride;
    if (countOverride) clinicState.drillCount = Number(countOverride);
    clinicState.drillQuestions = generateInfiniteDrillSet(clinicState.drillTopic, clinicState.drillCount);
    clinicState.drillIndex = 0;
    clinicState.drillAnswers = {};
    clinicState.drillRevealed = {};
    clinicState.activeMode = "drill";
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
  };

  window.cpnsClinicAnswerDrill = function (letter) {
    const idx = clinicState.drillIndex;
    const q = clinicState.drillQuestions[idx];
    if (!q || clinicState.drillRevealed[idx]) return;
    clinicState.drillAnswers[idx] = letter;
    clinicState.drillRevealed[idx] = true;
    const ok = letter === q.answer;
    if (window.sfx) ok ? sfx.playSuccess() : sfx.playError();
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
  };

  window.cpnsClinicNextDrill = function (delta) {
    if (window.sfx) sfx.playClick();
    const next = clinicState.drillIndex + delta;
    if (next >= 0 && next < clinicState.drillQuestions.length) {
      clinicState.drillIndex = next;
      if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
    }
  };

  window.cpnsClinicCloneSimilarQuestion = function () {
    if (window.sfx) sfx.playClick();
    const idx = clinicState.drillIndex;
    const q = clinicState.drillQuestions[idx];
    if (!q) return;
    let fresh = null;
    if (q.topic === "Numerik - Perbandingan Kuantitatif" && q.patternId != null) {
      fresh = genPerbandinganKuantitatif(q.patternId);
    } else if (q.topic === "Numerik - Soal Cerita" && q.patternId != null) {
      fresh = genSoalCerita(q.patternId);
    } else if (q.topic === "Numerik - Deret Angka" && q.patternId != null) {
      fresh = genDeretAngka(q.patternId);
    } else {
      fresh = generateInfiniteDrillSet(q.topic, 1)[0];
    }
    if (fresh) {
      clinicState.drillQuestions[idx] = fresh;
      delete clinicState.drillAnswers[idx];
      delete clinicState.drillRevealed[idx];
      if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
    }
  };

  window.cpnsClinicToggleGeminiBox = function () {
    clinicState.showGeminiBox = !clinicState.showGeminiBox;
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
  };

  window.cpnsClinicSaveGeminiKey = function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const val = (document.getElementById("clinic-gemini-key-input")?.value || "").trim();
    if (val) {
      localStorage.setItem(GEMINI_KEY_STORAGE, val);
      clinicState.showGeminiBox = false;
      clinicState.chatHistory.push({
        role: "ai",
        html: formatAiMarkdown("✅ **Gemini AI Live Aktif!** Sekarang kamu bisa bertanya soal apa saja, menempel teks soal CPNS, atau minta dibuatkan variasi soal baru secara realtime!")
      });
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
    }
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
  };

  window.cpnsClinicSendChat = async function (ev, presetPrompt) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const inp = document.getElementById("clinic-chat-input");
    const qText = (presetPrompt || (inp ? inp.value : "") || "").trim();
    if (!qText || clinicState.chatBusy) return;
    if (inp) inp.value = "";

    clinicState.chatHistory.push({ role: "user", html: esc(qText) });
    clinicState.chatBusy = true;
    if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();

    try {
      const liveKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
      let reply = null;
      if (liveKey) {
        try {
          reply = await askGeminiLive(qText);
        } catch (err) {
          reply = `⚠️ *(Gemini Live fallback ke Solver Bawaan: ${err.message})*\n\n` + solveWithBuiltinAI(qText);
        }
      } else {
        reply = solveWithBuiltinAI(qText);
      }
      clinicState.chatHistory.push({ role: "ai", html: formatAiMarkdown(reply) });
    } finally {
      clinicState.chatBusy = false;
      if (typeof window.renderCpnsStudio === "function") window.renderCpnsStudio();
    }
  };

  // ==========================================================================
  // 6. MAIN RENDERER: KLINIK AI & GENERATOR RUMUS CEPAT REALTIME
  // ==========================================================================
  const ALL_CLINIC_TOPICS = [
    "Numerik - Perbandingan Kuantitatif",
    "Numerik - Soal Cerita",
    "Numerik - Berhitung",
    "Numerik - Deret Angka",
    "Verbal - Penalaran Induktif",
    "Verbal - Silogisme",
    "Verbal - Penalaran Analitis",
    "Verbal - Analogi",
    "Figural & Spasial",
    "Pilar Negara (NKRI)",
    "Bahasa Indonesia",
    "Pilar Negara (Pancasila)",
    "Pilar Negara (Bhinneka Tunggal Ika)",
    "Nasionalisme & Wawasan Kebangsaan",
    "Pilar Negara (UUD NRI 1945)",
    "Integritas & Anti-Korupsi",
    "Bela Negara",
    "Pelayanan Publik",
    "Profesionalisme",
    "Jejaring Kerja",
    "Teknologi Informasi & Komunikasi",
    "Sosial Budaya",
    "Anti Radikalisme"
  ];

  window.renderCpnsAiClinicTab = function (masterySummary) {
    const ms = masterySummary || { needStudy: [], luckyWatch: [], all: [] };
    const weakList = [...(ms.needStudy || []), ...(ms.luckyWatch || [])];
    const activeTopic = clinicState.activeTopic || (weakList[0] ? weakList[0].topic : "Numerik - Perbandingan Kuantitatif");
    clinicState.activeTopic = activeTopic;
    const prof = getClinicProfile(activeTopic);
    const statRow = (ms.all || []).find(t => t.topic === activeTopic);
    const hasGeminiKey = !!(localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();

    // Ensure every formula has a live simulated example ready!
    (prof.formulas || []).forEach(f => {
      if (!clinicState.simSeeds[f.id] && typeof f.simulate === "function") {
        clinicState.simSeeds[f.id] = f.simulate();
      }
    });

    const mode = clinicState.activeMode || "formulas";

    // Build mode body HTML
    let modeHtml = "";
    if (mode === "formulas") {
      modeHtml = `
        <div class="cc-intro-box">
          <div class="cc-intro-top">
            <span class="cpns-q-sub-badge ${prof.subtest.toLowerCase()}">${prof.subtest}</span>
            <h4>${esc(prof.headline)}</h4>
          </div>
          <p>${esc(prof.intro)}</p>
          ${statRow ? `
            <div class="cc-diag-strip">
              <span>📊 Statusmu di topik ini: <strong>Penguasaan Sejati ${statRow.truePct}%</strong> (✅ Paham: ${statRow.confidentRight || 0} • 🎲 Nebak: ${statRow.luckyRight || 0} • ❌ Salah: ${statRow.wrong || 0})</span>
              <button type="button" class="cc-mini-go" onclick="cpnsClinicGenerateDrill('${esc(activeTopic).replace(/'/g, "\\'")}', 10)">⚡ Langsung Drill 10 Soal Baru ▸</button>
            </div>
          ` : ""}
        </div>

        <div class="cc-traps-box">
          <strong>⚠️ Ceklist Jebakan BKN di Topik Ini (Wajib Baca Sebelum Hitung!):</strong>
          <ul>${(prof.traps || []).map(tr => `<li>${esc(tr)}</li>`).join("")}</ul>
        </div>

        <div class="cc-formula-grid">
          ${(prof.formulas || []).map(f => {
            const sim = clinicState.simSeeds[f.id] || (f.simulate ? f.simulate() : null);
            return `
              <article class="cc-formula-card">
                <div class="ccf-head">
                  <span class="ccf-tag">${esc(f.tag)}</span>
                  <h5>${esc(f.title)}</h5>
                </div>
                <div class="ccf-eq">${esc(f.formula)}</div>
                <p class="ccf-when"><strong>Kapan dipakai:</strong> ${esc(f.when)}</p>
                ${sim ? `
                  <div class="ccf-sim-box">
                    <div class="ccf-sim-top">
                      <span>🧪 Simulasi Angka Realtime</span>
                      <button type="button" class="ccf-roll-btn" onclick="cpnsClinicRollSim('${esc(f.id)}')">🎲 Acak Angka Baru</button>
                    </div>
                    <p class="ccf-sim-q"><strong>Contoh:</strong> ${esc(sim.soal)}</p>
                    <p class="ccf-sim-step">⚡ ${esc(sim.steps)}</p>
                    <div class="ccf-sim-ans">✅ Hasil Pasti: <strong>${esc(sim.answer)}</strong></div>
                  </div>
                ` : ""}
              </article>
            `;
          }).join("")}
        </div>
      `;
    } else if (mode === "drill") {
      const qs = clinicState.drillQuestions || [];
      const idx = clinicState.drillIndex || 0;
      const cur = qs[idx];
      const answeredCount = Object.keys(clinicState.drillRevealed).length;
      const correctCount = Object.keys(clinicState.drillRevealed).filter(i => clinicState.drillAnswers[i] === qs[i]?.answer).length;
      const letters = ["A", "B", "C", "D", "E"];

      modeHtml = `
        <div class="cc-drill-bar">
          <div class="cc-drill-controls">
            <select id="cc-drill-topic-sel" onchange="cpnsClinicGenerateDrill(this.value, ${clinicState.drillCount})">
              <option value="Numerik - Perbandingan Kuantitatif" ${clinicState.drillTopic === "Numerik - Perbandingan Kuantitatif" ? "selected" : ""}>♾️ Perbandingan Kuantitatif (X vs Y — Angka Fresh!)</option>
              <option value="Numerik - Soal Cerita" ${clinicState.drillTopic === "Numerik - Soal Cerita" ? "selected" : ""}>♾️ Numerik - Soal Cerita (10 Pola — Angka Fresh!)</option>
              <option value="__MIX_NUMERIC__" ${clinicState.drillTopic === "__MIX_NUMERIC__" ? "selected" : ""}>♾️ Campuran X vs Y + Soal Cerita (Angka Fresh!)</option>
              <option value="Numerik - Deret Angka" ${clinicState.drillTopic === "Numerik - Deret Angka" ? "selected" : ""}>♾️ Numerik - Deret Angka (Angka Fresh!)</option>
              ${ALL_CLINIC_TOPICS.filter(t => !t.startsWith("Numerik")).map(t => `<option value="${esc(t)}" ${clinicState.drillTopic === t ? "selected" : ""}>📚 ${esc(t)}</option>`).join("")}
            </select>
            <button type="button" class="cc-gen-btn" onclick="cpnsClinicGenerateDrill(document.getElementById('cc-drill-topic-sel').value, 10)">
              ⚡ Generate 10 Soal Baru!
            </button>
          </div>
          <div class="cc-drill-score">
            <span>Soal <strong>${qs.length ? idx + 1 : 0}/${qs.length}</strong></span>
            <span>✅ Benar: <strong>${correctCount}/${answeredCount}</strong></span>
          </div>
        </div>

        ${cur ? `
          <div class="cc-drill-card">
            <div class="cc-drill-meta">
              <span class="cpns-q-sub-badge ${cur.subtest.toLowerCase()}">${cur.subtest}</span>
              <span class="cc-topic-chip">${esc(cur.topic)}</span>
              ${!cur.fromBank ? `<span class="cc-fresh-chip">✨ Angka Fresh Realtime</span>` : `<span class="cc-fresh-chip">📚 Bank Soal HOTS</span>`}
            </div>
            <p class="cc-drill-q">${esc(cur.question)}</p>
            ${cur.tableData ? `
              <div class="cpns-cat-table-wrap">
                <table class="cpns-cat-table">
                  <thead><tr>${cur.tableData.headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
                  <tbody>${cur.tableData.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
                </table>
              </div>
            ` : ""}
            <div class="cc-drill-opts">
              ${cur.options.map((opt, oi) => {
                const L = letters[oi];
                const rev = !!clinicState.drillRevealed[idx];
                const chosen = clinicState.drillAnswers[idx] === L;
                let cls = "cc-opt-btn";
                if (rev) {
                  if (L === cur.answer) cls += " right";
                  else if (chosen) cls += " wrong";
                }
                return `
                  <button type="button" class="${cls}" onclick="cpnsClinicAnswerDrill('${L}')" ${rev ? "disabled" : ""}>
                    <span class="cc-opt-letter">${L}</span>
                    <span>${esc(opt)}</span>
                  </button>
                `;
              }).join("")}
            </div>

            ${clinicState.drillRevealed[idx] ? `
              <div class="cc-drill-feedback ${clinicState.drillAnswers[idx] === cur.answer ? 'ok' : 'err'}">
                <strong>${clinicState.drillAnswers[idx] === cur.answer ? "🎉 TEPAT! Kamu paham rumusnya!" : `❌ Belum tepat — Kunci yang benar adalah ${cur.answer}`}</strong>
                <div class="cc-drill-expl">${formatAiMarkdown(cur.explanation || "")}</div>
                <div class="cc-drill-fb-acts">
                  <button type="button" class="ccf-roll-btn" onclick="cpnsClinicCloneSimilarQuestion()">🎲 Coba Soal Mirip (Angka Lain!)</button>
                  ${idx + 1 < qs.length
                    ? `<button type="button" class="cc-next-btn" onclick="cpnsClinicNextDrill(1)">Soal Berikutnya ▸</button>`
                    : `<button type="button" class="cc-next-btn" onclick="cpnsClinicGenerateDrill(null, 10)">⚡ Generate 10 Soal Baru Lagi!</button>`}
                </div>
              </div>
            ` : ""}

            <div class="cc-drill-nav">
              <button type="button" class="cpns-nav-btn" onclick="cpnsClinicNextDrill(-1)" ${idx === 0 ? "disabled" : ""}>◂ Sebelumnya</button>
              <button type="button" class="cpns-nav-btn" onclick="cpnsClinicCloneSimilarQuestion()">🎲 Acak Ulang Soal Ini</button>
              <button type="button" class="cpns-nav-btn" onclick="cpnsClinicNextDrill(1)" ${idx + 1 >= qs.length ? "disabled" : ""}>Berikutnya ▸</button>
            </div>
          </div>
        ` : `<div class="cc-empty">Klik tombol <strong>⚡ Generate 10 Soal Baru!</strong> di atas untuk langsung berlatih dengan angka baru.</div>`}
      `;
    } else {
      // AI TUTOR CHAT MODE
      const quickPrompts = [
        "Kenapa di soal X dan Y kadang jawabannya Tidak Dapat Ditentukan?",
        "Hitung: proyek 24 pekerja target 40 hari sudah kerja 10 hari terhenti 6 hari",
        "Hitung: diskon bertingkat 30% + 20% dari harga 250000",
        "Hitung: pompa A 12 menit dan pompa B 24 menit bersama",
        "Jelaskan poin wajib hafal NKRI Pasal 18, 25A & 37 ayat 5",
        "Hitung: pergi 40 km/jam pulang 60 km/jam kecepatan rata-rata"
      ];
      modeHtml = `
        <div class="cc-chat-wrap">
          <div class="cc-chat-head">
            <div>
              <strong>🤖 Asisten AI Tutor CPNS Realtime</strong>
              <span class="cc-ai-badge ${hasGeminiKey ? 'live' : 'local'}">
                ${hasGeminiKey ? "✨ Gemini 2.5 Flash Live Aktif" : "⚡ Smart Solver Rumus Bawaan (Gratis Rp0)"}
              </span>
            </div>
            <button type="button" class="cc-key-btn" onclick="cpnsClinicToggleGeminiBox()">
              ⚙️ ${hasGeminiKey ? "Atur API Key" : "Hubungkan Gemini AI Gratis"}
            </button>
          </div>

          ${clinicState.showGeminiBox ? `
            <form class="cc-gemini-form" onsubmit="cpnsClinicSaveGeminiKey(event)">
              <p>Mau chat bebas seperti ChatGPT/Gemini langsung di sini? Ambil API Key <strong>100% GRATIS</strong> di <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> lalu tempel di bawah (tersimpan privat hanya di browsermu!):</p>
              <div class="cc-gemini-row">
                <input type="password" id="clinic-gemini-key-input" value="${esc(localStorage.getItem(GEMINI_KEY_STORAGE) || "")}" placeholder="AIzaSy... (kosongkan untuk kembali ke Solver Bawaan)" />
                <button type="submit" class="cc-gen-btn">💾 Simpan</button>
              </div>
            </form>
          ` : ""}

          <div class="cc-quick-chips">
            ${quickPrompts.map(qp => `<button type="button" onclick="cpnsClinicSendChat(null, '${esc(qp).replace(/'/g, "\\'")}')">${esc(qp)}</button>`).join("")}
          </div>

          <div class="cc-chat-log">
            ${clinicState.chatHistory.length === 0 ? `
              <div class="cc-bubble ai">
                👋 Halo! Aku <strong>AI Tutor CPNS</strong> siap membantu 24 jam! Kamu bisa ketik soal angka (misal: <em>"proyek 18 pekerja 30 hari sudah jalan 12 hari terhenti 6 hari"</em> atau <em>"diskon 25% + 20% dari 200000"</em>), atau klik salah satu pertanyaan cepat di atas!
              </div>
            ` : clinicState.chatHistory.map(m => `<div class="cc-bubble ${m.role}">${m.html}</div>`).join("")}
            ${clinicState.chatBusy ? `<div class="cc-bubble ai">⏳ Sedang menghitung &amp; merakit penjelasan...</div>` : ""}
          </div>

          <form class="cc-chat-form" onsubmit="cpnsClinicSendChat(event)">
            <input type="text" id="clinic-chat-input" placeholder="Ketik soal angka atau tanyakan rumus apa saja..." autocomplete="off" />
            <button type="submit" class="cc-gen-btn" ${clinicState.chatBusy ? "disabled" : ""}>Kirim 🚀</button>
          </form>
        </div>
      `;
    }

    return `
      <div class="cpns-clinic-root">
        <!-- HERO DIAGNOSTIK REALTIME -->
        <div class="cc-hero">
          <div class="cc-hero-top">
            <div>
              <span class="cpns-hero-pill">🧠 KLINIK AI REALTIME • ANTI BINGUNG RUMUS</span>
              <h3>Bedah Kelemahan, Rumus Universal &amp; Generator Soal Angka Fresh</h3>
              <p>Semua rumus di bawah berlaku untuk <strong>SEMUA ANGKA</strong> — klik <strong>🎲 Acak Angka Baru</strong> untuk uji langsung, atau buka <strong>♾️ Generator Soal</strong> untuk drill tanpa batas!</p>
            </div>
          </div>

          ${weakList.length > 0 ? `
            <div class="cc-weak-strip">
              <span class="cc-weak-lbl">🔴 Terdeteksi Lemah / Nebak dari Tryoutmu (klik untuk langsung dibedah!):</span>
              <div class="cc-weak-pills">
                ${weakList.slice(0, 8).map(w => `
                  <button type="button" class="cc-weak-pill ${activeTopic === w.topic ? 'active' : ''}" onclick="cpnsClinicSetTopic('${esc(w.topic).replace(/'/g, "\\'")}')">
                    ${esc(w.topic)} <strong>${w.truePct}%</strong>
                  </button>
                `).join("")}
              </div>
            </div>
          ` : ""}

          <div class="cc-topic-selector-row">
            <label for="cc-main-topic-sel">📚 Pilih Materi untuk Dibedah:</label>
            <select id="cc-main-topic-sel" onchange="cpnsClinicSetTopic(this.value)">
              ${ALL_CLINIC_TOPICS.map(t => `<option value="${esc(t)}" ${activeTopic === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
            </select>
          </div>

          <div class="cc-mode-tabs">
            <button type="button" class="cc-mode-btn ${mode === 'formulas' ? 'active' : ''}" onclick="cpnsClinicSetMode('formulas')">
              📐 1. Kitab Rumus &amp; Simulasi Angka
            </button>
            <button type="button" class="cc-mode-btn ${mode === 'drill' ? 'active' : ''}" onclick="cpnsClinicSetMode('drill')">
              ♾️ 2. Generator Soal Baru (Tak Terbatas!)
            </button>
            <button type="button" class="cc-mode-btn ${mode === 'chat' ? 'active' : ''}" onclick="cpnsClinicSetMode('chat')">
              🤖 3. Tanya AI Tutor Realtime
            </button>
          </div>
        </div>

        ${modeHtml}
      </div>
    `;
  };
})();
