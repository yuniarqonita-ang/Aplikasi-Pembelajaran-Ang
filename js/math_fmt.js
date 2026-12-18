/* ============================================================================
   MATH_FMT.JS — Universal Textbook Math Typography Engine (v44.0)
   100% Client-Side & Offline-First (Zero CDN Dependency!)
   Mengubah SEMUA penulisan matematika di seluruh website menjadi format buku teks:
   1. Pecahan vertikal atas-bawah (Donald Knuth Math Axis): 3/4, 2 1/2, (a × b)/100,
      (tA × tB)/(tA + tB), n(n−1)/2, 1/A + 1/B, (6x^3 y^2)/(9x y^4), Jarak/Waktu!
   2. Pangkat / Eksponen asli rapi (superscript seragam): x^2, 10^-4, 7^2026,
      (-1)^g, 2^(n-1), n², 3ⁿ, cm², m/s²!
   3. Subskrip variabel rapi: v_searah, p_target, v₁, d₂, Uₙ, Sₙ!
   4. Akar kuadrat dengan garis atas (vinculum): √144, √(a + b), √(2026² − 2025²)!
   5. Proteksi cerdas: TIDAK merusak tanggal (17/08/1945), tahun (2026/2027),
      satuan (km/jam, m/s, Rp/kg), kata (dan/atau, TWK/TIU), URL, atau kode!
   ============================================================================ */

(function () {
  'use strict';

  const SUP_MAP = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁺': '+', '⁻': '−', 'ⁿ': 'n', 'ˣ': 'x', 'ʸ': 'y',
    'ⁱ': 'i', 'ᵃ': 'a', 'ᵇ': 'b', 'ᵏ': 'k', 'ᵐ': 'm'
  };

  const SUB_MAP = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
    '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    'ₙ': 'n', 'ᵢ': 'i', 'ⱼ': 'j', 'ₐ': 'a', 'ₑ': 'e',
    'ₒ': 'o', 'ₓ': 'x'
  };

  const SLASH_SENTINEL = '\uE00F';

  // Common Indonesian/English/Physics unit denominators & abbreviations whose slash must stay horizontal
  const UNIT_NUM_RE = '(?:km|m|cm|mm|dm|hm|dam|mil|mi|ft|in|kg|g|gr|mg|ton|ons|lb|l|lt|liter|ml|cc|rp|idr|usd|rb|jt|mb|gb|kb|tb|bps|kbps|mbps|kata|buah|bh|orang|org|pekerja|siswa|anak|unit|butir|ekor|paket|soal|hal|halaman|baris|huruf|detik|dtk|menit|mnt|jam|hari|hr|minggu|mgg|bulan|bln|tahun|thn|item|pcs|calon|persen)';
  const UNIT_DEN_RE = '(?:jam|j|h|hr|hari|menit|mnt|min|detik|dtk|d|s|sec|minggu|mgg|bulan|bln|tahun|thn|kg|g|gr|ons|ton|l|lt|liter|ml|m|cm|mm|m2|m3|m²|m³|cm2|cm3|cm²|cm³|orang|org|anak|siswa|pekerja|unit|buah|bh|pcs|soal|item|paket|km|s2|s²|gb|mb|kb|baris|hal)';

  const UNIT_SLASH_REGEX = new RegExp(
    '(^|[^a-zA-Z0-9_])((?:\\d+(?:[.,]\\d+)?\\s*)?' + UNIT_NUM_RE + ')\\s*\\/\\s*((?:\\d+(?:[.,]\\d+)?\\s*)?' + UNIT_DEN_RE + ')(?=$|[^a-zA-Z0-9_])',
    'gi'
  );

  // Known Indonesian math formula word pairs that SHOULD become stacked vertical fractions!
  const FORMULA_WORD_PAIRS = [
    ['Sisa Beban', 'Sisa Hari Aktual'],
    ['Sisa Beban', 'Sisa Hari'],
    ['Sisa Jarak', 'Waktu'],
    ['Total Jarak', 'Total Waktu'],
    ['Jarak Peta', 'Jarak Sebenarnya'],
    ['Jarak', 'Waktu'],
    ['Jarak', 'Kecepatan'],
    ['Untung', 'Harga Beli'],
    ['Untung', 'Beli'],
    ['Untung', 'Modal'],
    ['Rugi', 'Harga Beli'],
    ['Rugi', 'Beli'],
    ['Rugi', 'Modal'],
    ['Diskon', 'Harga Awal'],
    ['Selisih', 'Harga Awal'],
    ['Selisih', 'Awal'],
    ['Selisih', 'n2'],
    ['Selisih', 'n₂'],
    ['Jumlah Data', 'Banyak Data'],
    ['Jumlah Nilai', 'Banyak Data'],
    ['Jumlah Nilai', 'Banyak Siswa'],
    ['Jumlah', 'Banyak'],
    ['Beban', 'Sisa Hari'],
    ['JP', 'JS'],
    ['JS', 'Skala']
  ];

  function protectNonMathSlashes(str) {
    let out = str;

    // 1. URLs & paths (http://, https://, www.)
    out = out.replace(/(?:https?:\/\/|www\.)\S+/gi, (m) => m.replace(/\//g, SLASH_SENTINEL));

    // 2. Full dates: 17/08/1945, 11/12/2026, 1/2/25
    out = out.replace(/\b\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{2,4}\b/g, (m) => m.replace(/\//g, SLASH_SENTINEL));

    // 3. Consecutive academic/calendar years: 2024/2025, 2026/2027, 1998/1999 (diff <= 5)
    out = out.replace(/\b((?:19|20)\d{2})\s*\/\s*((?:19|20)\d{2})\b/g, (m, y1, y2) => {
      if (Math.abs(Number(y2) - Number(y1)) <= 5) {
        return m.replace(/\//g, SLASH_SENTINEL);
      }
      return m;
    });

    // 4. Zero-padded 4-digit syllabus/exam codes: 0580 / 0862
    out = out.replace(/\b0\d{3}\s*\/\s*0\d{3}\b/g, (m) => m.replace(/\//g, SLASH_SENTINEL));

    // 4b. Indonesian legal/regulation/decree numbers: UU 23/2019, UU No. 23/2014, KepmenPAN-RB 674/2026, Perpres No. 12/2025
    out = out.replace(
      /\b(?:UU|PP|Perpres|Permen[A-Za-z-]*|Kepmen[A-Za-z-]*|Keppres|Inpres|Perda|Perban|Perka|Permendik[A-Za-z-]*|SK|SE|TAP\s+MPR|Nomor|No\.?)\s+(?:No\.?\s*)?\d{1,4}\s*\/\s*(?:19|20)\d{2}\b/gi,
      (m) => m.replace(/\//g, SLASH_SENTINEL)
    );

    // 5. Explicit date prefix: tgl 10/08, tanggal 17/08
    out = out.replace(/\b(tgl\.?|tanggal)\s+(\d{1,2})\s*\/\s*(\d{1,2})\b/gi, (m) => m.replace(/\//g, SLASH_SENTINEL));

    // 6. UI / progress / score / page counters: Soal 1/110, Peta 1/110, Hal 12/54, Skor 80/100, Ujian (0/27)
    out = out.replace(
      /\b(Soal|Peta|No\.?|Nomor|Hal\.?|Halaman|Skor|Benar|Salah|Progress|Selesai|Paket|Bab|Nilai|Level|Tantangan|Tahap|Bagian|Part|Ujian|Terjawab|Dijawab|Tuntas|Lulus)\s*\(?\s*(\d+)\s*\/\s*(\d+)\b/gi,
      (m) => m.replace(/\//g, SLASH_SENTINEL)
    );

    // 7. Standard Indonesian / English slash abbreviations: s/d, a/n, d/h, u/p, c/q, n/a, w/o, b/c, c/o, i/o, a/c, d/c, b/w
    out = out.replace(/\b(s\/d|a\/n|d\/h|u\/p|c\/q|q\/q|n\/a|w\/o|b\/c|c\/o|p\/a|i\/o|a\/c|d\/c|b\/w)\b/gi, (m) =>
      m.replace(/\//g, SLASH_SENTINEL)
    );

    // 8. Chained multi-word alternatives with 2+ slashes (e.g., TWK/TIU/TKP, A/B/C/D, MP4/WebM/MOV, 16:9/9:16/1:1)
    out = out.replace(/\b[A-Za-z0-9:]+(?:\/[A-Za-z0-9:]+){2,}\b/g, (m) => m.replace(/\//g, SLASH_SENTINEL));

    // 9. Unit ratios: km/jam, m/s, m/s², g/cm³, Rp/kg, 580rb/40kg, orang/hari, dtk/soal, MB/GB
    out = out.replace(UNIT_SLASH_REGEX, (m, pre) => pre + m.slice(pre.length).replace(/\//g, SLASH_SENTINEL));

    // 10. Explicit price/rate patterns like 580rb/40kg, Rp50.000/jam, 60 km/jam
    out = out.replace(/\b\d+(?:[.,]\d+)?(?:rb|jt|k|gr|kg|ml|cm|mm|km)\s*\/\s*\d*(?:[.,]\d+)?(?:kg|gr|g|l|ml|jam|hari|bln|thn|org|bh|pcs|m|cm)\b/gi, (m) =>
      m.replace(/\//g, SLASH_SENTINEL)
    );

    return out;
  }

  function stripOuterParens(s) {
    let t = s.trim();
    while (t.length >= 2 && t[0] === '(' && t[t.length - 1] === ')') {
      let depth = 0;
      let wrapsAll = true;
      for (let i = 0; i < t.length; i++) {
        if (t[i] === '(') depth++;
        else if (t[i] === ')') depth--;
        if (depth === 0 && i < t.length - 1) {
          wrapsAll = false;
          break;
        }
      }
      if (wrapsAll && depth === 0) {
        t = t.slice(1, -1).trim();
      } else {
        break;
      }
    }
    return t;
  }

  // Find matching closing paren index starting from openIdx
  function findMatchingParen(str, openIdx, openCh, closeCh) {
    let depth = 0;
    for (let i = openIdx; i < str.length; i++) {
      if (str[i] === openCh) depth++;
      else if (str[i] === closeCh) {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  // Format exponents, subscripts, square roots, & math symbols inside a plain-text math atom (no raw HTML tags inside)
  function formatMathAtom(raw, isInsideFrac) {
    if (!raw) return '';
    let s = raw;

    // 1. Clean '*' -> '×' inside explicit fractions
    if (isInsideFrac) {
      s = s.replace(/\s*\*\s*/g, ' × ');
      s = s.replace(/\s+-\s+/g, ' − ');
    }

    // 2. Replace balanced √(...) and ∛(...) with textbook vinculum radical!
    let outRad = '';
    for (let i = 0; i < s.length; ) {
      const ch = s[i];
      if ((ch === '√' || ch === '∛') && s[i + 1] === '(') {
        const end = findMatchingParen(s, i + 1, '(', ')');
        if (end !== -1) {
          const inner = s.slice(i + 2, end);
          outRad += '<span class="math-sqrt"><span class="math-rad">' + ch + '</span><span class="math-rad-body">' + formatMathAtom(inner, true) + '</span></span>';
          i = end + 1;
          continue;
        }
      }
      outRad += ch;
      i++;
    }
    s = outRad;

    // 3. Replace simple √144, √72, √x, √a, √x², √2x (outside already-built spans)
    s = transformOutsideHtmlTags(s, function (seg) {
      return seg.replace(/([√∛])(\d+(?:[.,]\d+)?|[a-zA-Z](?:_[a-zA-Z0-9]+|[0-9₀₁₂₃₄₅₆₇₈₉ₙ]+)?(?:(?:\^-?\d+)|[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)?)/g, function (m, rad, body) {
        return '<span class="math-sqrt"><span class="math-rad">' + rad + '</span><span class="math-rad-body">' + formatPowersAndSubs(body) + '</span></span>';
      });
    });

    // 4. Format all exponents (^ and Unicode) & subscripts (_ and Unicode) outside HTML tags
    s = transformOutsideHtmlTags(s, formatPowersAndSubs);

    return s;
  }

  function formatPowersAndSubs(seg) {
    if (!seg) return '';
    let s = seg;

    // 4a. Caret powers with braces: base^{exp}
    s = s.replace(/([0-9a-zA-Z)\]])\^\{([^}]+)\}/g, function (m, base, exp) {
      const cleanExp = formatPowersAndSubs(exp.replace(/-/g, '−'));
      return base + '<sup class="math-sup">' + cleanExp + '</sup>';
    });

    // 4b. Caret powers with balanced parentheses: base^(exp)
    let outPow = '';
    for (let i = 0; i < s.length; ) {
      if (s[i] === '^' && s[i + 1] === '(' && i > 0 && /[0-9a-zA-Z)\]]/.test(s[i - 1])) {
        const end = findMatchingParen(s, i + 1, '(', ')');
        if (end !== -1) {
          const expInner = s.slice(i + 2, end).replace(/-/g, '−');
          outPow += '<sup class="math-sup">' + formatPowersAndSubs(expInner) + '</sup>';
          i = end + 1;
          continue;
        }
      }
      outPow += s[i];
      i++;
    }
    s = outPow;

    // 4c. Caret powers with signed integer/decimal or short variable: 10^-4, 7^2026, x^2, (-1)^g, 3^n, n^n
    s = s.replace(/([0-9a-zA-Z)\]])\^(-?\d+(?:[.,]\d+)?|[a-zA-Z](?:[0-9+-][a-zA-Z0-9]*)?)(?![a-zA-Z0-9_])/g, function (m, base, exp) {
      return base + '<sup class="math-sup">' + exp.replace(/-/g, '−') + '</sup>';
    });

    // 4d. Unicode superscripts -> uniform crisp <sup class="math-sup">! (e.g., n², 7²⁰²⁶, 3ⁿ, (x+y)², 10⁻⁴, cm²)
    s = s.replace(/([0-9a-zA-Z)\]])([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸⁱᵃᵇᵏᵐ]+)/g, function (m, base, sups) {
      let mapped = '';
      for (let i = 0; i < sups.length; i++) mapped += (SUP_MAP[sups[i]] || sups[i]);
      return base + '<sup class="math-sup">' + mapped + '</sup>';
    });

    // 4e. Unicode subscripts -> crisp <sub class="math-sub"> (e.g., v₁, d₂, Uₙ, Sₙ)
    s = s.replace(/([0-9a-zA-Z)\]])([₀₁₂₃₄₅₆₇₈₉ₙᵢⱼₐₑₒₓ]+)/g, function (m, base, subs) {
      let mapped = '';
      for (let i = 0; i < subs.length; i++) mapped += (SUB_MAP[subs[i]] || subs[i]);
      return base + '<sub class="math-sub">' + mapped + '</sub>';
    });

    // 4f. Math variable underscore subscripts: v_searah, v_lawan, p_target, P_awal, t_isi1, t_buang, U_n, x_1
    s = s.replace(/(^|[^a-zA-Z0-9_])([a-zA-Z])_([a-zA-Z0-9]{1,10})(?![a-zA-Z0-9_])/g, function (m, pre, base, sub) {
      return pre + base + '<sub class="math-sub">' + sub + '</sub>';
    });

    return s;
  }

  function transformOutsideHtmlTags(htmlStr, fn) {
    const parts = htmlStr.split(/(<[^>]+>)/g);
    let skipDepth = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p) continue;
      if (p[0] === '<') {
        if (/^<(?:sup|sub)\b/i.test(p)) skipDepth++;
        else if (/^<\/(?:sup|sub)\b/i.test(p)) skipDepth = Math.max(0, skipDepth - 1);
      } else if (skipDepth === 0) {
        parts[i] = fn(p);
      }
    }
    return parts.join('');
  }

  function makeFracHtml(numRaw, denRaw) {
    const numClean = formatMathAtom(stripOuterParens(numRaw), true);
    const denClean = formatMathAtom(stripOuterParens(denRaw), true);
    return '<span class="math-fraction"><span class="num">' + numClean + '</span><span class="den">' + denClean + '</span></span>';
  }

  // Check if a token is a valid algebraic/numeric monomial for stacking (not a prose word like "kemampuan" or "TWK")
  function isValidMathAtom(tok) {
    const t = tok.trim();
    if (!t) return false;
    // Pure number (with optional negative sign, decimal, thousand separator, %, or power)
    if (/^-?\d+(?:[.,]\d+)?%?(?:\^(?:\{[^}]+\}|\([^)]+\)|-?\d+|[a-zA-Z])|[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+)?$/.test(t)) return true;
    // Coefficient + 1..4 variables with optional middle-dot/subscripts/powers: 2x, 3x^2, 6x^3, 9xy^4, 2·v₁·v₂, 2πr
    if (/^-?\d*(?:[.,]\d+)?(?:[·×]?[a-zA-Zπ](?:_[a-zA-Z0-9]{1,8}|[0-9₀₁₂₃₄₅₆₇₈₉ₙ]{1,2}|[A-Z])?(?:\^(?:\{[^}]+\}|\([^)]+\)|-?\d+|[a-zA-Z])|[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+)?){1,3}$/.test(t)) {
      // Reject plain 2+ letter non-subscript words (e.g. "kemampuan", "TWK", "Untung")
      if (/^[a-zA-Z]{2,}$/.test(t) && !/^[a-z][A-Z]$/.test(t)) return false;
      return true;
    }
    // Radical atom: √2, √3, √x, √a
    if (/^[√∛](?:\d+|[a-zA-Z])$/.test(t)) return true;
    return false;
  }

  // Format a pure plain-text segment (guaranteed to contain NO HTML tags!)
  function formatPlainTextSegment(text) {
    if (!text) return '';
    // Quick exit if segment has zero math indicators (/, ^, √, ∛, unicode sup/sub, single-letter_sub)
    if (!/[\/^√∛⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸⁱ₀₁₂₃₄₅₆₇₈₉ₙ_]/.test(text)) {
      return text;
    }

    let s = protectNonMathSlashes(text);
    const held = [];
    function hold(html) {
      const idx = held.length;
      held.push(html);
      return '\uE010' + idx + '\uE011';
    }

    // PASS A: Mixed Numbers: "2 3/4", "3 1/2", "-1 2/5" (proper fraction part num < den so list items like "1 5/2" aren't corrupted)
    s = s.replace(/(^|[\s(=+×÷−\-:,;])(-?\d{1,4})\s+(\d{1,4})\s*\/\s*(\d{1,4})(?![a-zA-Z0-9_\/.,])/g, function (m, pre, whole, num, den) {
      if (Number(den) === 0 || Number(num) >= Number(den)) return m;
      return pre + hold('<span class="math-expr"><span class="math-whole">' + whole + '</span>' + makeFracHtml(num, den) + '</span>');
    });

    // PASS B: Parenthesized / Function-call Fractions:
    // B1: (expr) / (expr) or fn(expr) / fn(expr) — e.g. (tA × tB)/(tA + tB), n(A)/n(S), (6x^3 y^2)/(9x y^4)
    s = s.replace(
      /((?:[a-zA-Z0-9]+(?:\s*[×·*]\s*)?)?\([^()]{1,75}\)(?:\^(?:\([^)]+\)|-?\d+|[a-zA-Z])|[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)?)\s*\/\s*((?:[a-zA-Z0-9]+)?\([^()]{1,75}\)(?:\^(?:\([^)]+\)|-?\d+|[a-zA-Z])|[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)?)/g,
      function (m, num, den) {
        return hold(makeFracHtml(num, den));
      }
    );

    // B2: (expr) / atom — e.g. (a × b)/100, n(n - 1)/2, n × (n - 1)/2, (y + 7)/3, (p * l)/sisa
    s = s.replace(
      /((?:[a-zA-Z0-9]+(?:\s*[×·*]\s*)?)?\([^()]{1,75}\)(?:\^(?:\([^)]+\)|-?\d+|[a-zA-Z])|[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)?)\s*\/\s*(-?[0-9a-zA-Zπ√∛_.,%⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉^+-]{1,18})(?![a-zA-Z0-9_\/])/g,
      function (m, num, den) {
        if (isValidMathAtom(den) || /^(?:sisa|waktu|banyak|total|awal|beli|modal|n2|n₂)$/i.test(den.trim())) {
          return hold(makeFracHtml(num, den));
        }
        return m;
      }
    );

    // B3: atom (or short Indonesian formula head) / fn?(expr) — e.g. 1/(x+1), 1/n(n+1), 2·v₁·v₂/(v₁+v₂), Objek/(Subjek × Waktu)
    s = s.replace(
      /(^|[\s(=+×÷−\-:,;])((?:Sisa\s+Jarak|Total\s+Jarak|Sisa\s+Beban|Jarak|Untung|Rugi|Selisih|Jumlah|Objek|Subjek|Hasil|Modal|Beban)|(?:-?[0-9a-zA-Zπ√∛_.,·⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉^+-]{1,18}))\s*\/\s*((?:[a-zA-Z0-9]+)?\([^()]{1,75}\)(?:\^(?:\([^)]+\)|-?\d+|[a-zA-Z])|[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)?)/g,
      function (m, pre, num, den) {
        if (isValidMathAtom(num) || /^(?:Sisa\s+Jarak|Total\s+Jarak|Sisa\s+Beban|Jarak|Untung|Rugi|Selisih|Jumlah|Objek|Subjek|Hasil|Modal|Beban)$/i.test(num.trim())) {
          return pre + hold(makeFracHtml(num, den));
        }
        return m;
      }
    );

    // PASS C: Known Indonesian Formula Word-Fractions (e.g. Jarak / Waktu, Sisa Beban / Sisa Hari Aktual, Untung / Harga Beli)
    for (let k = 0; k < FORMULA_WORD_PAIRS.length; k++) {
      const [wNum, wDen] = FORMULA_WORD_PAIRS[k];
      const rePair = new RegExp(
        '(^|[\\s(=+×÷−\\-:,;])(' + wNum.replace(/\s+/g, '\\s+') + ')\\s*\\/\\s*(' + wDen.replace(/\s+/g, '\\s+') + ')(?=$|[^a-zA-Z0-9_])',
        'gi'
      );
      s = s.replace(rePair, function (m, pre, nPart, dPart) {
        return pre + hold(makeFracHtml(nPart, dPart));
      });
    }

    // PASS D: Numeric & Algebraic Monomial Fractions (3/4, 11 / 12, 674/2026, 1/A, 1/tA, 1/t_isi1, a/b, X/Y, 3x/4, 2x^2/3)
    s = s.replace(
      /(^|[\s(=+×÷−\-:,;\[{])(-?(?:[0-9]+(?:[.,][0-9]+)?|[√∛](?:\d+|[a-zA-Z])|[0-9]*[a-zA-Zπ](?:_[a-zA-Z0-9]{1,8}|[0-9₀₁₂₃₄₅₆₇₈₉ₙ]{1,2}|[A-Z])?)(?:\^(?:\{[^}]+\}|\([^)]+\)|-?\d+|[a-zA-Z])|[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+)?)\s*\/\s*(-?(?:[0-9]+(?:[.,][0-9]+)?|[√∛](?:\d+|[a-zA-Z])|[0-9]*[a-zA-Zπ](?:_[a-zA-Z0-9]{1,8}|[0-9₀₁₂₃₄₅₆₇₈₉ₙ]{1,2}|[A-Z])?)(?:\^(?:\{[^}]+\}|\([^)]+\)|-?\d+|[a-zA-Z])|[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+)?)(?=$|[^a-zA-Z0-9_\/])/g,
      function (m, pre, num, den) {
        if (!isValidMathAtom(num) || !isValidMathAtom(den)) return m;
        // Extra safety: prevent accidental stacking of identical uppercase letter acronyms like "I/O" or two 2-letter prose tokens
        if (/^[A-Z]{2}$/.test(num) && /^[A-Z]{2}$/.test(den)) return m;
        // Prevent single-letter non-math slash pairs surrounded by prose letters (e.g. "pilihan A/B" -> keep unless math!)
        // Note: "A/B" in "1/A + 1/B" has digit on one side, "a/b" & "x/y" & "X/Y" & "m/n" & "S/t" & "B/A" ARE math!
        if (/^[A-E]$/.test(num) && /^[A-E]$/.test(den) && !/[=<>+\-×÷]/.test(text)) {
          return m;
        }
        return pre + hold(makeFracHtml(num, den));
      }
    );

    // PASS E: Format remaining standalone roots, exponents (^ and Unicode), & subscripts outside held fractions!
    s = formatMathAtom(s, false);

    // PASS F: Restore held fraction HTML & protected slashes!
    if (held.length > 0) {
      s = s.replace(/\uE010(\d+)\uE011/g, function (m, idx) {
        return held[Number(idx)] || '';
      });
    }
    if (s.indexOf(SLASH_SENTINEL) !== -1) {
      s = s.split(SLASH_SENTINEL).join('/');
    }
    return s;
  }

  // ==========================================================================
  // PUBLIC API 1: HTML-SAFE UNIVERSAL MATH FORMATTER
  // ==========================================================================
  window.formatMathHtml = function (html) {
    if (html == null) return '';
    const str = String(html);
    if (!str) return '';
    // Quick exit if no math triggers at all
    if (!/[\/^√∛⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸⁱ₀₁₂₃₄₅₆₇₈₉ₙ_]/.test(str)) return str;

    const tokens = str.split(/(<[^>]+>)/g);
    let skipDepth = 0;
    const skipStack = [];

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!tok) continue;
      if (tok[0] === '<') {
        const openM = tok.match(/^<([a-zA-Z0-9]+)\b([^>]*)>/);
        const closeM = tok.match(/^<\/([a-zA-Z0-9]+)\s*>/);
        if (openM && !/\/>$/.test(tok)) {
          const tag = openM[1].toLowerCase();
          const attrs = openM[2] || '';
          const isSkipTag =
            tag === 'script' || tag === 'style' || tag === 'svg' ||
            tag === 'textarea' || tag === 'input' || tag === 'option' ||
            tag === 'pre' || tag === 'sup' || tag === 'sub' ||
            (tag === 'code' && !/exp-math-chip|math-code/i.test(attrs)) ||
            /data-no-math|math-fraction|math-sqrt|math-expr/i.test(attrs);
          if (isSkipTag) {
            skipDepth++;
            skipStack.push(tag);
          }
        } else if (closeM) {
          const tag = closeM[1].toLowerCase();
          if (skipStack.length > 0 && skipStack[skipStack.length - 1] === tag) {
            skipStack.pop();
            skipDepth = Math.max(0, skipDepth - 1);
          }
        }
      } else if (skipDepth === 0) {
        tokens[i] = formatPlainTextSegment(tok);
      }
    }
    return tokens.join('');
  };

  // Upgrade & unify legacy window.formatMathFractions to use the full textbook engine!
  window.formatMathFractions = window.formatMathHtml;

  // ==========================================================================
  // PUBLIC API 2: DOM TREE-WALKER FOR ALREADY-RENDERED CONTAINERS
  // ==========================================================================
  const SKIP_NODE_TAGS = new Set([
    'SCRIPT', 'STYLE', 'SVG', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
    'PRE', 'SUP', 'SUB', 'CANVAS', 'VIDEO', 'AUDIO', 'IFRAME'
  ]);

  const SKIP_SELECTOR = [
    '.no-math',
    '.math-fraction',
    '.math-sqrt',
    '.math-expr',
    '.cpns-q-num-pill',
    '.cpns-map-toggle-btn',
    '.cpns-exam-dock-footer',
    '.cpns-rt-telemetry',
    '.cpns-rt-timer-box',
    '.cpns-nav-drawer-head',
    '.cpns-nav-grid',
    '.cpns-hero-pill',
    '.cpns-pdf-dl-btn',
    '.cpns-sn-pdf-btn',
    '.cpns-sn-pdf-pill',
    '.cpns-pkg-badge',
    '.cpns-stat-pill',
    '.cpns-kpi-card'
  ].join(',');

  window.formatMathInElement = function (rootEl) {
    if (!rootEl || typeof document === 'undefined') return;
    const textNodes = [];
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        const val = node.nodeValue;
        if (!val || !/[\/^√∛⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸⁱ₀₁₂₃₄₅₆₇₈₉ₙ_]/.test(val)) {
          return NodeFilter.FILTER_REJECT;
        }
        let p = node.parentElement;
        while (p && p !== rootEl) {
          if (SKIP_NODE_TAGS.has(p.tagName)) return NodeFilter.FILTER_REJECT;
          if (p.tagName === 'CODE' && !p.classList.contains('exp-math-chip') && !p.classList.contains('math-code')) {
            return NodeFilter.FILTER_REJECT;
          }
          if (p.matches && p.matches(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
          p = p.parentElement;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    let cur;
    while ((cur = walker.nextNode())) {
      textNodes.push(cur);
    }

    for (let i = 0; i < textNodes.length; i++) {
      const tn = textNodes[i];
      const raw = tn.nodeValue;
      const escaped = raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const formatted = formatPlainTextSegment(escaped);
      if (formatted !== escaped && tn.parentNode) {
        const tpl = document.createElement('template');
        tpl.innerHTML = formatted;
        tn.parentNode.replaceChild(tpl.content, tn);
      }
    }
  };
})();
