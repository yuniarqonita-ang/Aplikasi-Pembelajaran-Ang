"""
Auto-Sync CPNS PDF Builder (Akademi Kodi — Studio SKD CPNS 2026/2027)
Setiap kali js/cpns_data.js diperbarui (tambah Try Out baru atau Smart Notes baru),
cukup jalankan script ini untuk memperbarui OTOMATIS:
  1. 1 Master PDF Smart Notes Spiral Notebook Warna-Warni (persis tampilan Web App!)
  2. Seluruh PDF Paket Tryout (Bagian I: Soal & Pilihan A-E dulu -> Bagian II: Kunci & Pembahasan)
"""
import json, os, re, base64, time, socket, struct, subprocess, tempfile, shutil, urllib.request
from pathlib import Path

WORKSPACE = Path(r"d:\Aplikasi Pembelajaran")
CPNS_DATA_JS = WORKSPACE / "js" / "cpns_data.js"
PDF_OUT_DIR = WORKSPACE / "downloads" / "cpns"
PDF_OUT_DIR.mkdir(parents=True, exist_ok=True)
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

PACKAGE_FILENAMES = {
    "paket-28": "Tryout_1_SKD_CPNS_Bab_28_110_Soal.pdf",
    "paket-29": "Tryout_2_SKD_CPNS_Bab_29_110_Soal.pdf",
    "paket-30": "Tryout_3_SKD_CPNS_Bab_30_110_Soal.pdf",
    "paket-jadasn": "Tryout_4_Sukses_CPNS_2026_2027_25_Soal.pdf",
    "paket-skd39": "Tryout_5_Try_Out_SKD_39_110_Soal.pdf",
    "paket-skd40": "Tryout_6_Try_Out_SKD_40_110_Soal.pdf",
    "paket-skd41": "Tryout_7_Try_Out_SKD_41_110_Soal.pdf",
    "paket-skd42": "Tryout_8_Try_Out_SKD_42_110_Soal.pdf",
    "paket-skd43": "Tryout_9_Try_Out_SKD_43_110_Soal.pdf",
    "paket-skd44": "Tryout_10_Try_Out_SKD_44_110_Soal.pdf",
    "paket-drill-master": "Tryout_11_Drill_Intensif_Numerik_Verbal_NKRI_80_Soal.pdf",
    "paket-resmi-2026": "Tryout_12_SKD_Resmi_KepmenPAN_RB_674_2026_110_Soal.pdf",
    "paket-master-2026": "Tryout_13_Master_Sang_Tutor_Big_Bank_SKD_2026_110_Soal.pdf",
    "paket-cat-bkn-2026": "Tryout_14_Simulasi_CAT_BKN_Resmi_110_Soal_dan_Cara_Cepat.pdf",
}

SMART_NOTES_FILENAME = "Ringkasan_Materi_Smart_Notes_CPNS_2026_2027.pdf"

def esc(s):
    return (str(s or "")
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace('"', "&quot;"))

def format_inline_rich_pdf(escaped):
    s = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', escaped)
    s = re.sub(r'`([^`]+)`', r'<code class="pdf-math-chip">\1</code>', s)
    return s

def format_pdf_explanation(raw):
    txt = str(raw or "").strip()
    if not txt:
        return ""
    lines = [ln.strip() for ln in re.split(r'\n+', txt) if ln.strip()]
    is_struct = len(lines) > 1 or bool(re.match(r'^(🎯|⚡|✅|📌|🏆)', lines[0]))
    if not is_struct:
        return f'<div class="expl-body">{format_inline_rich_pdf(esc(txt))}</div>'
    blocks = []
    for ln in lines:
        cls = "eb-info"
        if ln.startswith("🎯"): cls = "eb-concept"
        elif ln.startswith("⚡"): cls = "eb-formula"
        elif ln.startswith("✅") or ln.startswith("🏆"): cls = "eb-apply"
        elif ln.startswith("📌"): cls = "eb-note"
        cidx = ln.find(":")
        if 0 < cidx < 54:
            head = esc(ln[:cidx])
            body = format_inline_rich_pdf(esc(ln[cidx + 1:].strip()))
            blocks.append(f'<div class="expl-blk {cls}"><span class="eb-lbl">{head}:</span> {body}</div>')
        else:
            blocks.append(f'<div class="expl-blk {cls}">{format_inline_rich_pdf(esc(ln))}</div>')
    return f'<div class="expl-structured">{"".join(blocks)}</div>'

def highlight_critical(s):
    e = esc(s)
    pattern = r'\b(TIDAK|JANGAN|WAJIB|SALAH|BUKAN|HARAM|SELALU|PASTI|MAHKAMAH AGUNG|KEADILAN DISTRIBUTIF|DILARANG|KONKUREN|ABSOLUT|SKALA PRIORITAS|INTEGRASI|PROFESI|LITERASI|KEMANDIRIAN|KOLABORASI|PEMERATAAN|CUKUP|MEMPERKUAT|MEMPERLEMAH|TOLAK|SAMA|BAKU|SEGERA|MENGHADAP TENGAH|KELENGKAPAN SOLUSI|MANDIRI|PUTUS|SIMPAN)\b'
    return re.sub(pattern, r'<mark class="sn-mark">\1</mark>', e)

def img_data_uri(rel_path):
    if not rel_path:
        return None
    p = WORKSPACE / rel_path.replace("/", os.sep)
    if not p.exists():
        return None
    b64 = base64.b64encode(p.read_bytes()).decode("ascii")
    ext = p.suffix.lower().lstrip(".")
    mime = "image/svg+xml" if ext == "svg" else ("image/jpeg" if ext in ("jpg", "jpeg") else "image/png")
    return f"data:{mime};base64,{b64}"

def render_pdf_table(td):
    if not td or not td.get("rows"):
        return ""
    headers = td.get("headers") or []
    rows = td.get("rows") or []
    cap = f'<div class="pdf-tbl-cap">{esc(td["caption"])}</div>' if td.get("caption") else ""
    thead = "<thead><tr>" + "".join(f"<th>{esc(h)}</th>" for h in headers) + "</tr></thead>" if headers else ""
    tbody_rows = []
    for r in rows:
        cells = []
        for c in r:
            cs = str(c)
            cls = ' class="unk"' if cs in ("?", "x", "y", "t", "n") else ""
            cells.append(f"<td{cls}>{esc(cs)}</td>")
        tbody_rows.append("<tr>" + "".join(cells) + "</tr>")
    tbody = "<tbody>" + "".join(tbody_rows) + "</tbody>"
    compact_cls = " compact" if td.get("compact") else ""
    return f'<div class="pdf-tbl-box{compact_cls}">{cap}<table class="pdf-tbl">{thead}{tbody}</table></div>'

def render_svg_diagram_for_pdf(diagram_id):
    if not diagram_id:
        return ""
    def tri_box(deg, dots):
        return f'''<svg viewBox="0 0 90 96" width="64" height="68" style="display:inline-block;margin:2px;">
          <rect x="4" y="4" width="82" height="88" rx="8" fill="#ffffff" stroke="#64748b" stroke-width="1.8"/>
          <g transform="translate(45,42) rotate({deg})">
            <polygon points="0,-24 20,16 -20,16" fill="none" stroke="#0f172a" stroke-width="2.2"/>
            <circle cx="0" cy="-24" r="3.8" fill="#e11d48"/>
          </g>
          <text x="45" y="84" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Titik: {dots}</text>
        </svg>'''
    qbox = '''<svg viewBox="0 0 90 96" width="64" height="68" style="display:inline-block;margin:2px;">
      <rect x="4" y="4" width="82" height="88" rx="8" fill="#fefce8" stroke="#d97706" stroke-width="2" stroke-dasharray="5,4"/>
      <text x="45" y="56" text-anchor="middle" font-size="28" font-weight="800" fill="#b45309">?</text>
    </svg>'''
    presets = {
        "b28-q61": [(0,1),(45,2),(90,3),(135,4)],
        "b29-q61": [(0,2),(90,3),(180,5),(270,8)],
        "b30-q61": [(30,1),(60,3),(90,6),(120,10)],
    }
    if diagram_id in presets:
        boxes = "".join(tri_box(d, t) for d, t in presets[diagram_id]) + qbox
        return f'<div class="q-visual-box">{boxes}</div>'
    if diagram_id in ("b28-q62", "b29-q62", "b30-q62"):
        return '<div class="q-visual-box"><div style="font-size:9.5pt;color:#475569;font-weight:600;">[Diagram Jaring-Jaring Kubus — Gunakan orientasi sisi berhadapan]</div></div>'
    return ""

# =========================================================================
# CUTE VECTOR SVG DOODLES — 100% IDENTICAL TO WEBSITE SMART NOTES UI!
# =========================================================================
def svg_left_emblem(sub):
    if sub == "TWK":
        return '''<svg viewBox="0 0 64 64" class="sn-emblem-svg">
          <defs><linearGradient id="snGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde047"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs>
          <path d="M12 20 Q4 26 10 38 Q16 48 24 44 L22 24 Z" fill="url(#snGold)" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M52 20 Q60 26 54 38 Q48 48 40 44 L42 24 Z" fill="url(#snGold)" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round"/>
          <circle cx="32" cy="14" r="7" fill="url(#snGold)" stroke="#451a03" stroke-width="2.2"/>
          <path d="M21 21 L43 21 L41 42 Q32 52 23 42 Z" fill="#fef9c3" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M22 22 L32 22 L32 32 L22 32 Z" fill="#ef4444"/>
          <path d="M32 32 L42 32 L42 42 L32 42 Z" fill="#ef4444"/>
          <polygon points="32,26 33.8,30.5 38.5,30.8 34.8,33.8 36,38.4 32,35.8 28,38.4 29.2,33.8 25.5,30.8 30.2,30.5" fill="#facc15" stroke="#451a03" stroke-width="1.3"/>
          <path d="M18 52 Q32 59 46 52" fill="none" stroke="#451a03" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M20 51 Q32 57 44 51" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
        </svg>'''
    if sub == "TIU":
        return '''<svg viewBox="0 0 64 64" class="sn-emblem-svg">
          <circle cx="32" cy="34" r="22" fill="#e0f2fe" stroke="#1e3a8a" stroke-width="2.4"/>
          <path d="M20 34 C18 24 27 18 32 23 C37 18 46 24 44 34 C47 41 39 48 32 44 C25 48 17 41 20 34 Z" fill="#fbcfe8" stroke="#4c1d95" stroke-width="2.2"/>
          <path d="M32 23 L32 44 M24 30 Q28 33 24 37 M40 30 Q36 33 40 37" fill="none" stroke="#4c1d95" stroke-width="1.8" stroke-linecap="round"/>
          <polygon points="52,10 54,15 59,16 54.5,19 56,24 52,21 48,24 49.5,19 45,16 50,15" fill="#fde047" stroke="#451a03" stroke-width="1.4"/>
        </svg>'''
    return '''<svg viewBox="0 0 64 64" class="sn-emblem-svg">
      <circle cx="32" cy="34" r="22" fill="#dcfce7" stroke="#065f46" stroke-width="2.4"/>
      <path d="M32 47 C20 39 16 31 19 24 C22 18 29 19 32 25 C35 19 42 18 45 24 C48 31 44 39 32 47 Z" fill="#fb7185" stroke="#4c0519" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="26" cy="27" r="2.2" fill="#ffffff"/>
      <polygon points="52,11 54,16 59,17 54.5,20 56,25 52,22 48,25 49.5,20 45,17 50,16" fill="#fde047" stroke="#451a03" stroke-width="1.4"/>
    </svg>'''

def svg_right_doodle(sub):
    if sub == "TWK":
        return '''<svg viewBox="0 0 64 64" class="sn-flag-svg">
          <line x1="16" y1="12" x2="11" y2="56" stroke="#451a03" stroke-width="3" stroke-linecap="round"/>
          <circle cx="16.5" cy="10" r="3.5" fill="#facc15" stroke="#451a03" stroke-width="1.8"/>
          <path d="M16 15 Q32 10 49 17 L46 29 Q30 23 14.5 27 Z" fill="#ef4444" stroke="#451a03" stroke-width="2" stroke-linejoin="round"/>
          <path d="M14.5 27 Q30 23 46 29 L43.5 40 Q28 34 13 38 Z" fill="#ffffff" stroke="#451a03" stroke-width="2" stroke-linejoin="round"/>
          <path d="M40 50 Q48 42 54 46 Q48 54 40 50 Z" fill="#86efac" stroke="#14532d" stroke-width="1.6"/>
        </svg>'''
    if sub == "TIU":
        return '''<svg viewBox="0 0 64 64" class="sn-flag-svg">
          <path d="M32 10 C42 18 45 32 42 44 L22 44 C19 32 22 18 32 10 Z" fill="#7dd3fc" stroke="#1e3a8a" stroke-width="2.2"/>
          <circle cx="32" cy="28" r="6" fill="#fef08a" stroke="#1e3a8a" stroke-width="2"/>
          <path d="M22 38 L14 48 L24 45 Z M42 38 L50 48 L40 45 Z" fill="#f472b6" stroke="#1e3a8a" stroke-width="2" stroke-linejoin="round"/>
          <path d="M27 46 Q32 58 37 46 Z" fill="#fb923c" stroke="#7c2d12" stroke-width="1.8"/>
        </svg>'''
    return '''<svg viewBox="0 0 64 64" class="sn-flag-svg">
      <path d="M18 16 L46 16 L43 33 Q32 44 21 33 Z" fill="#fde047" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M18 20 Q10 21 12 29 Q14 33 20 31 M46 20 Q54 21 52 29 Q50 33 44 31" fill="none" stroke="#451a03" stroke-width="2.2"/>
      <rect x="28" y="40" width="8" height="9" fill="#f59e0b" stroke="#451a03" stroke-width="2"/>
      <rect x="21" y="49" width="22" height="6" rx="3" fill="#4ade80" stroke="#14532d" stroke-width="2"/>
      <polygon points="32,20 34,25 39,25.5 35,28.5 36.2,33 32,30.5 27.8,33 29,28.5 25,25.5 30,25" fill="#ffffff" stroke="#451a03" stroke-width="1.3"/>
    </svg>'''

SVG_CLIP = '''<svg viewBox="0 0 60 22" class="sn-clip-svg">
  <rect x="14" y="6" width="32" height="13" rx="5" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.2"/>
  <circle cx="30" cy="7" r="5" fill="#ffffff" stroke="#1e293b" stroke-width="2.2"/>
  <circle cx="30" cy="7" r="2" fill="#475569"/>
</svg>'''

def svg_books(sub):
    cover = "#ef4444" if sub == "TWK" else ("#3b82f6" if sub == "TIU" else "#10b981")
    spine = "#facc15" if sub == "TWK" else ("#a855f7" if sub == "TIU" else "#f472b6")
    return f'''<svg viewBox="0 0 76 74" class="sn-books-svg">
      <path d="M12 52 L56 44 L66 54 L22 64 Z" fill="#60a5fa" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M12 52 L22 64 L22 70 L12 58 Z" fill="#3b82f6" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M14 40 L58 32 L68 42 L24 52 Z" fill="{spine}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M22 10 L50 6 L58 38 L30 44 Z" fill="{cover}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M22 10 L30 44 L24 45 L16 12 Z" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
      <circle cx="40" cy="24" r="6" fill="#fde047" stroke="#1e293b" stroke-width="1.6"/>
      <path d="M6 34 Q10 26 16 32" fill="none" stroke="#22c55e" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M60 28 Q68 22 70 30" fill="none" stroke="#22c55e" stroke-width="2.4" stroke-linecap="round"/>
    </svg>'''

SVG_BULB = '''<svg viewBox="0 0 56 64" class="sn-bulb-svg">
  <line x1="28" y1="3" x2="28" y2="9" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
  <line x1="10" y1="12" x2="15" y2="16" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
  <line x1="46" y1="12" x2="41" y2="16" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
  <line x1="5" y1="28" x2="11" y2="28" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
  <line x1="51" y1="28" x2="45" y2="28" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M28 13 C18 13 13 21 15 30 C16.5 36 20 39 21 44 L35 44 C36 39 39.5 36 41 30 C43 21 38 13 28 13 Z" fill="#fde047" stroke="#1e293b" stroke-width="2.3" stroke-linejoin="round"/>
  <rect x="21" y="45" width="14" height="5" rx="2" fill="#cbd5e1" stroke="#1e293b" stroke-width="2"/>
  <rect x="23" y="51" width="10" height="4" rx="2" fill="#94a3b8" stroke="#1e293b" stroke-width="2"/>
  <path d="M24 30 Q28 24 32 30" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round"/>
</svg>'''

SVG_WARN = '''<svg viewBox="0 0 52 48" class="sn-warn-svg">
  <path d="M26 4 L49 43 Q50 45 47 45 L5 45 Q2 45 3 43 Z" fill="#fde047" stroke="#1e293b" stroke-width="3" stroke-linejoin="round"/>
  <line x1="26" y1="17" x2="26" y2="30" stroke="#1e293b" stroke-width="4" stroke-linecap="round"/>
  <circle cx="26" cy="37" r="2.6" fill="#1e293b"/>
</svg>'''

def load_cpns_data():
    src = CPNS_DATA_JS.read_text(encoding="utf-8")
    i_pkg = src.index("window.CPNS_PACKAGES = ")
    i_mat = src.index("window.CPNS_STUDY_MATERIALS = ")
    i_bank = src.index("window.CPNS_QUESTION_BANK = ")
    pkgs = json.loads(src[i_pkg + len("window.CPNS_PACKAGES = "):i_mat].strip().rstrip(";"))
    mats = json.loads(src[i_mat + len("window.CPNS_STUDY_MATERIALS = "):i_bank].strip().rstrip(";"))
    bank = json.loads(src[i_bank + len("window.CPNS_QUESTION_BANK = "):].strip().rstrip(";"))
    return pkgs, mats, bank

# =========================================================================
# 1. BUILD MASTER SMART NOTES PDF — 100% IDENTICAL TO SPIRAL NOTEBOOK WEB UI!
# =========================================================================
def build_smart_notes_html(mats, pkgs, total_questions=0):
    ordered = sorted(mats.items(), key=lambda kv: kv[1].get("pageNum", 99))
    clip_colors = ["blue", "amber", "green"]
    flow_colors = ["yellow", "blue", "green"]
    row_colors = ["sky", "indigo", "green", "amber"]
    spiral_rings = "".join('<span class="sn-coil-ring"></span>' for _ in range(13))

    pages_html = []
    for topic_key, mat in ordered:
        sub = mat.get("subtest", "TWK")
        sub_l = sub.lower()
        pnum = mat.get("pageNum", 1)
        ribbon_title = mat.get("ribbonTitle") or mat.get("title") or topic_key
        sec_a_title = mat.get("sectionATitle") or "A. Ringkasan Inti & Konsep Kunci"
        sec_a_intro = mat.get("sectionAIntro") or ""
        ringkasan = mat.get("ringkasan") or ""
        # Combine ringkasan + sectionAIntro if both exist and are distinct so ZERO info is dropped!
        if ringkasan and sec_a_intro and ringkasan[:35].lower() != sec_a_intro[:35].lower():
            full_intro_a = f"{ringkasan} {sec_a_intro}"
        else:
            full_intro_a = sec_a_intro or ringkasan

        clips = mat.get("clipboards") or []
        flow_lbl = mat.get("flowLabel") or "Contoh Penerapan:"
        flows = mat.get("flowSteps") or []
        sec_b_title = mat.get("sectionBTitle") or "B. Poin Wajib Hafal & Trik Cepat"
        sec_b_intro = mat.get("sectionBIntro") or ""
        sec_b_sub = mat.get("sectionBSub") or "Empat Poin Wajib Hafal"
        arrows = mat.get("arrowPoints") or []
        hafalan = mat.get("wajibHafal") or []
        carcep = mat.get("carcep") or ""
        penting_txt = mat.get("penting") or mat.get("jebakan") or ""

        clips_html = "".join(
            f'''<div class="sn-clip-card clip-{clip_colors[i % 3]}">
                  <div class="sn-clip-top">{SVG_CLIP}</div>
                  <div class="sn-clip-title-pill"><span class="sn-mini-rays">✨</span> {esc(c.get("title",""))}</div>
                  <p class="sn-clip-text">{esc(c.get("text",""))}</p>
                  <div class="sn-clip-corner-icon">{c.get("icon","⭐")}</div>
                </div>'''
            for i, c in enumerate(clips[:3])
        )

        flow_items = []
        for i, st in enumerate(flows[:3]):
            flow_items.append(f'''
              <div class="sn-flow-box flow-{flow_colors[i % 3]}">
                <span class="sn-flow-ico">{st.get("icon","📌")}</span>
                <div class="sn-flow-txt">
                  <strong>{esc(st.get("label",""))}</strong>
                  <span>{esc(st.get("text",""))}</span>
                </div>
              </div>
            ''')
            if i < min(len(flows), 3) - 1:
                flow_items.append('<div class="sn-flow-arrow">➜</div>')
        flow_html = "".join(flow_items)

        arrows_html = "".join(
            f'''<div class="sn-arrow-row row-{row_colors[i % 4]}">
                  <span class="sn-row-ico">{a.get("icon","🌟")}</span>
                  <span class="sn-row-pill pill-{row_colors[i % 4]}">{esc(a.get("label",""))}</span>
                  <span class="sn-row-arrow">➜</span>
                  <span class="sn-row-desc">{highlight_critical(a.get("text",""))}</span>
                </div>'''
            for i, a in enumerate(arrows[:4])
        )

        hafal_ul = "".join(f'<li>{highlight_critical(h)}</li>' for h in hafalan)
        hafal_block = ""
        if hafalan or carcep:
            hafal_block = f'''
              <div class="sn-hafal-full-box">
                {f'<div class="sn-hafal-head">📌 Poin Wajib Hafal &amp; Penjelasan Mendalam:</div><ul class="sn-hafal-ul">{hafal_ul}</ul>' if hafalan else ''}
                {f'<div class="sn-carcep-strip"><strong>⚡ Trik Cepat (Carcep):</strong> {highlight_critical(carcep)}</div>' if carcep else ''}
              </div>
            '''

        char_vol = (
            len(full_intro_a)
            + sum(len(str(c.get("text", ""))) for c in clips[:3])
            + sum(len(str(f.get("text", ""))) for f in flows[:3])
            + sum(len(str(a.get("text", ""))) for a in arrows[:4])
            + sum(len(str(h)) for h in hafalan)
            + len(carcep)
            + len(str(mat.get("penting") or ""))
        )
        dense_cls = " dense-page" if char_vol > 2200 else ""

        pages_html.append(f'''
          <section class="sn-pdf-page{dense_cls}">
            <article class="sn-sheet sn-sub-{sub_l}">
              <div class="sn-spiral-rail">{spiral_rings}</div>
              <div class="sn-page-body">
                <!-- TOP HEADER ROW -->
                <div class="sn-top-bar">
                  <div class="sn-top-left">{svg_left_emblem(sub)}</div>
                  <div class="sn-top-center">
                    <div class="sn-pills-row">
                      <span class="sn-pill-brand">SMART NOTES CPNS 2027</span>
                      <span class="sn-pill-sub sn-pill-{sub_l}">SKD – {esc(sub)}</span>
                    </div>
                    <div class="sn-ribbon-wrap">
                      <span class="sn-sparkle">✦</span>
                      <h2 class="sn-ribbon-banner">{esc(ribbon_title)}</h2>
                      <span class="sn-sparkle">✦</span>
                    </div>
                  </div>
                  <div class="sn-top-right">
                    <span class="sn-page-tag">Hal. {pnum}</span>
                    {svg_right_doodle(sub)}
                  </div>
                </div>

                <!-- SECTION A -->
                <div class="sn-section-a">
                  <div class="sn-sec-pill-row">
                    <span class="sn-sec-pill">{esc(sec_a_title)}</span>
                    <span class="sn-rays">彡</span>
                  </div>
                  <div class="sn-intro-bubble">{esc(full_intro_a)}</div>
                  <div class="sn-clipboards-grid">{clips_html}</div>
                  {f'<div class="sn-flow-wrap"><div class="sn-flow-tag">{esc(flow_lbl)}</div><div class="sn-flow-row">{flow_html}</div></div>' if flow_html else ''}
                </div>

                <div class="sn-divider"></div>

                <!-- SECTION B -->
                <div class="sn-section-b">
                  <div class="sn-sec-pill-row center">
                    <span class="sn-rays left">彡</span>
                    <span class="sn-sec-pill">{esc(sec_b_title)}</span>
                    <span class="sn-rays">彡</span>
                  </div>
                  <div class="sn-secb-intro-row">
                    <div class="sn-secb-art">{svg_books(sub)}</div>
                    <div class="sn-secb-intro-text">
                      <p>{esc(sec_b_intro)}</p>
                      <div class="sn-sub-lavender-pill">{esc(sec_b_sub)}</div>
                    </div>
                  </div>
                  <div class="sn-arrow-area">
                    <div class="sn-arrow-rows">{arrows_html}</div>
                    <div class="sn-bulb-wrap">{SVG_BULB}</div>
                  </div>
                </div>

                <!-- FULL WAJIB HAFAL & CARCEP (100% MATERI LENGKAP!) -->
                {hafal_block}

                <!-- BOTTOM PENTING! BOX -->
                <div class="sn-penting-box">
                  <div class="sn-penting-left">
                    {SVG_WARN}
                    <strong>Penting!</strong>
                  </div>
                  <div class="sn-penting-sep"></div>
                  <div class="sn-penting-text">{highlight_critical(penting_txt)}</div>
                </div>
              </div>
            </article>
          </section>
        ''')

    toc_items = "".join(
        f'<div class="toc-chip"><span class="toc-hal">Hal. {m.get("pageNum",i+1)}</span><span class="toc-sub sub-{m["subtest"].lower()}">{m["subtest"]}</span><span class="toc-txt">{esc(m.get("ribbonTitle") or k)}</span></div>'
        for i, (k, m) in enumerate(ordered)
    )

    return f'''<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8"/>
<title>SMART NOTES CPNS 2026/2027 — Edisi Lengkap ({len(ordered)} Halaman)</title>
<style>
  @page {{
    size: A4;
    margin: 6mm 7mm 6mm 8mm;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    font-family: 'Segoe UI', 'Trebuchet MS', Arial, sans-serif;
    color: #0f172a;
    margin: 0;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}

  /* PURE WHITE SPIRAL NOTEBOOK PAGE — SNUG, DENSE, ZERO AWKWARD EMPTY GAPS! */
  .sn-pdf-page {{
    page-break-after: always;
    height: 284mm;
    max-height: 284mm;
    padding-left: 3.5mm;
    display: flex;
    align-items: stretch;
  }}
  .sn-pdf-page:last-child {{ page-break-after: auto; }}

  /* Auto-fit rule for extra-comprehensive Smart Notes pages (>2200 chars) — zero spillover, zero info cut! */
  .sn-pdf-page.dense-page .sn-page-body {{ gap: 5.2px; padding: 8px 13px 8px 11px; }}
  .sn-pdf-page.dense-page .sn-intro-bubble {{ font-size: 7.45pt; line-height: 1.28; padding: 4.5px 9px; margin-bottom: 6px; }}
  .sn-pdf-page.dense-page .sn-clip-card {{ padding: 9.5px 7.5px 12px; }}
  .sn-pdf-page.dense-page .sn-clip-text {{ font-size: 7.2pt; line-height: 1.27; }}
  .sn-pdf-page.dense-page .sn-flow-box {{ padding: 4.5px 7px; }}
  .sn-pdf-page.dense-page .sn-flow-txt {{ font-size: 7.15pt; line-height: 1.25; }}
  .sn-pdf-page.dense-page .sn-secb-intro-row {{ margin-bottom: 4px; }}
  .sn-pdf-page.dense-page .sn-secb-intro-text p {{ font-size: 7.45pt; line-height: 1.28; margin-bottom: 3px; }}
  .sn-pdf-page.dense-page .sn-arrow-rows {{ gap: 3.2px; }}
  .sn-pdf-page.dense-page .sn-arrow-row {{ padding: 3.6px 8px; }}
  .sn-pdf-page.dense-page .sn-row-desc {{ font-size: 7.25pt; line-height: 1.26; }}
  .sn-pdf-page.dense-page .sn-hafal-full-box {{ padding: 5px 9px; }}
  .sn-pdf-page.dense-page .sn-hafal-ul {{ font-size: 7.15pt; line-height: 1.26; }}
  .sn-pdf-page.dense-page .sn-carcep-strip {{ font-size: 7.1pt; line-height: 1.25; padding: 3.8px 8px; margin-top: 3px; }}
  .sn-pdf-page.dense-page .sn-penting-box {{ padding: 5px 9px; }}
  .sn-pdf-page.dense-page .sn-penting-text {{ font-size: 7.3pt; line-height: 1.28; }}

  .sn-sheet {{
    position: relative;
    display: flex;
    width: 100%;
    height: 100%;
    background-color: #ffffff;
    background-image: repeating-linear-gradient(
      to bottom,
      transparent 0px,
      transparent 22px,
      rgba(203, 213, 225, 0.36) 22px,
      rgba(203, 213, 225, 0.36) 23px
    );
    border: 1.8px solid #cbd5e1;
    border-radius: 20px;
    color: #0f172a;
    overflow: visible;
  }}

  /* LEFT SPIRAL BINDER COIL RAIL (CRISP NEUTRAL WHITE-SLATE + PURPLE RINGS!) */
  .sn-spiral-rail {{
    width: 30px;
    flex-shrink: 0;
    border-right: 1.5px solid #e2e8f0;
    background: #f8fafc;
    border-radius: 18px 0 0 18px;
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    align-items: center;
    padding: 12px 0;
    position: relative;
  }}
  .sn-coil-ring {{
    position: relative;
    width: 13px;
    height: 13px;
    border-radius: 50%;
    background: #e2e8f0;
    border: 1.6px solid #6366f1;
  }}
  .sn-coil-ring::before {{
    content: "";
    position: absolute;
    left: -13px;
    top: 1.5px;
    width: 19px;
    height: 7px;
    border-radius: 999px;
    background: linear-gradient(180deg, #ffffff 0%, #c7d2fe 55%, #4f46e5 100%);
    border: 1.3px solid #312e81;
  }}

  .sn-page-body {{
    flex: 1;
    min-width: 0;
    padding: 10px 14px 10px 12px;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: 7.2px;
  }}

  /* TOP BAR */
  .sn-top-bar {{
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 7px;
  }}
  .sn-top-left, .sn-top-right {{
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }}
  .sn-emblem-svg, .sn-flag-svg {{
    width: 42px;
    height: 42px;
  }}
  .sn-top-center {{
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
  }}
  .sn-pills-row {{
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 6px;
  }}
  .sn-pill-brand {{
    background: linear-gradient(135deg, #4338ca, #6d28d9);
    color: #ffffff;
    font-weight: 900;
    font-size: 7.8pt;
    letter-spacing: 0.4px;
    padding: 2.5px 11px;
    border-radius: 999px;
    border: 1.5px solid #312e81;
  }}
  .sn-pill-sub {{
    color: #ffffff;
    font-weight: 900;
    font-size: 7.8pt;
    letter-spacing: 0.4px;
    padding: 2.5px 11px;
    border-radius: 999px;
    border: 1.5px solid #0f172a;
  }}
  .sn-pill-twk {{ background: linear-gradient(135deg, #dc2626, #be123c); }}
  .sn-pill-tiu {{ background: linear-gradient(135deg, #2563eb, #0284c7); }}
  .sn-pill-tkp {{ background: linear-gradient(135deg, #059669, #047857); }}
  .sn-page-tag {{
    background: #ffffff;
    color: #312e81;
    border: 1.6px solid #6366f1;
    border-radius: 999px;
    padding: 1.5px 9px;
    font-size: 7.6pt;
    font-weight: 900;
    white-space: nowrap;
  }}

  /* CRISP INDIGO-LAVENDER RIBBON BANNER */
  .sn-ribbon-wrap {{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
  }}
  .sn-sparkle {{
    color: #eab308;
    font-size: 11.5pt;
    line-height: 1;
    flex-shrink: 0;
  }}
  .sn-ribbon-banner {{
    margin: 0;
    background: linear-gradient(180deg, #e0e7ff 0%, #c7d2fe 100%);
    color: #1e1b4b;
    border: 2px solid #4338ca;
    border-radius: 14px;
    padding: 4.5px 16px;
    font-size: 12pt;
    font-weight: 900;
    text-align: center;
    box-shadow: 0 2.5px 0 #a5b4fc;
    line-height: 1.18;
  }}

  /* SECTION PILLS */
  .sn-sec-pill-row {{
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 4px;
  }}
  .sn-sec-pill-row.center {{ justify-content: center; }}
  .sn-sec-pill {{
    display: inline-block;
    background: linear-gradient(180deg, #fef08a 0%, #fde047 100%);
    color: #1e1b4b;
    border: 1.7px solid #1e1b4b;
    border-radius: 999px;
    padding: 2.5px 13px;
    font-size: 8.8pt;
    font-weight: 900;
    box-shadow: 0 1.5px 0 rgba(245, 158, 11, 0.45);
  }}
  .sn-rays {{
    color: #334155;
    font-size: 9.5pt;
    font-weight: 900;
    line-height: 1;
  }}
  .sn-rays.left {{ transform: scaleX(-1); }}

  /* INTRO BUBBLE (CRISP SOFT SKY-WHITE — ZERO PINKY!) */
  .sn-intro-bubble {{
    background: #f8fafc;
    border: 1.4px solid #cbd5e1;
    border-radius: 11px;
    padding: 5.5px 10px;
    font-size: 8.0pt;
    font-weight: 600;
    line-height: 1.36;
    color: #1e293b;
    margin-bottom: 8px;
  }}

  /* 3 PASTEL CLIPBOARD CARDS (BLUE / AMBER / GREEN — CLEAN WHITE HARMONY!) */
  .sn-clipboards-grid {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 9px;
    margin-bottom: 8px;
  }}
  .sn-clip-card {{
    position: relative;
    border-radius: 13px;
    padding: 11px 8.5px 15px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }}
  .sn-clip-card.clip-blue  {{ background: #f0f9ff; border: 1.8px solid #38bdf8; }}
  .sn-clip-card.clip-amber {{ background: #fffbeb; border: 1.8px solid #fbbf24; }}
  .sn-clip-card.clip-green {{ background: #f0fdf4; border: 1.8px solid #4ade80; }}
  .sn-clip-top {{
    position: absolute;
    top: -10px;
    left: 50%;
    transform: translateX(-50%);
  }}
  .sn-clip-svg {{ width: 42px; height: 16px; }}
  .sn-clip-title-pill {{
    display: inline-block;
    font-weight: 900;
    font-size: 8.4pt;
    color: #0f172a;
    padding: 2.5px 9px;
    border-radius: 8px;
    margin-bottom: 5px;
    line-height: 1.2;
  }}
  .clip-blue .sn-clip-title-pill  {{ background: #bae6fd; }}
  .clip-amber .sn-clip-title-pill {{ background: #fde68a; }}
  .clip-green .sn-clip-title-pill {{ background: #bbf7d0; }}
  .sn-clip-text {{
    margin: 0;
    font-size: 7.55pt;
    line-height: 1.33;
    color: #1e293b;
    font-weight: 600;
    text-align: left;
  }}
  .sn-clip-corner-icon {{
    position: absolute;
    right: 7px;
    bottom: 5px;
    font-size: 12pt;
    line-height: 1;
  }}

  /* FLOW STRIP */
  .sn-flow-wrap {{ display: flex; flex-direction: column; gap: 5px; }}
  .sn-flow-tag {{
    align-self: flex-start;
    background: #e0f2fe;
    color: #0c4a6e;
    border: 1.5px solid #0284c7;
    border-radius: 7px 12px 12px 7px;
    padding: 2.5px 11px;
    font-size: 7.8pt;
    font-weight: 900;
  }}
  .sn-flow-row {{ display: flex; align-items: center; gap: 6px; }}
  .sn-flow-box {{
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 5.5px;
    padding: 5.5px 7.5px;
    border-radius: 10px;
  }}
  .sn-flow-box.flow-yellow {{ background: #fefce8; border: 1.5px solid #eab308; }}
  .sn-flow-box.flow-blue   {{ background: #f0f9ff; border: 1.5px solid #38bdf8; }}
  .sn-flow-box.flow-green  {{ background: #f0fdf4; border: 1.5px solid #4ade80; }}
  .sn-flow-ico {{ font-size: 12pt; flex-shrink: 0; }}
  .sn-flow-txt {{ display: flex; flex-direction: column; font-size: 7.55pt; line-height: 1.32; color: #1e293b; }}
  .sn-flow-txt strong {{ color: #0f172a; font-weight: 800; }}
  .sn-flow-arrow {{ color: #334155; font-size: 10.5pt; font-weight: 900; flex-shrink: 0; }}

  /* DIVIDER */
  .sn-divider {{
    height: 2px;
    border-radius: 999px;
    background: linear-gradient(90deg, transparent 0%, #94a3b8 15%, #6366f1 50%, #94a3b8 85%, transparent 100%);
    margin: 1px 0;
  }}

  /* SECTION B */
  .sn-secb-intro-row {{
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 6px;
  }}
  .sn-books-svg {{ width: 46px; height: 44px; flex-shrink: 0; }}
  .sn-secb-intro-text {{ flex: 1; min-width: 0; }}
  .sn-secb-intro-text p {{
    margin: 0 0 4px;
    font-size: 8.05pt;
    line-height: 1.38;
    color: #1e293b;
    font-weight: 600;
  }}
  .sn-sub-lavender-pill {{
    display: inline-block;
    background: #eef2ff;
    color: #312e81;
    border: 1.4px solid #6366f1;
    border-radius: 999px;
    padding: 2px 12px;
    font-size: 7.8pt;
    font-weight: 900;
  }}

  /* ARROW ROWS (CLEAN CRISP WHITE-FRIENDLY PASTELS!) */
  .sn-arrow-area {{
    display: flex;
    align-items: center;
    gap: 8px;
  }}
  .sn-arrow-rows {{
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4.2px;
  }}
  .sn-arrow-row {{
    display: flex;
    align-items: center;
    gap: 6.5px;
    padding: 4.5px 9px;
    border-radius: 10px;
    border: 1.4px solid;
  }}
  .sn-arrow-row.row-sky    {{ background: #f0f9ff; border-color: #7dd3fc; }}
  .sn-arrow-row.row-indigo {{ background: #eef2ff; border-color: #a5b4fc; }}
  .sn-arrow-row.row-green  {{ background: #f0fdf4; border-color: #86efac; }}
  .sn-arrow-row.row-amber  {{ background: #fffbeb; border-color: #fcd34d; }}
  .sn-row-ico {{
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #ffffff;
    border: 1.4px solid #312e81;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 9.2pt;
    flex-shrink: 0;
  }}
  .sn-row-pill {{
    display: inline-block;
    padding: 2.5px 9px;
    border-radius: 999px;
    font-size: 7.75pt;
    font-weight: 900;
    color: #0f172a;
    white-space: nowrap;
    flex-shrink: 0;
    min-width: 100px;
    text-align: center;
  }}
  .sn-row-pill.pill-sky    {{ background: #bae6fd; }}
  .sn-row-pill.pill-indigo {{ background: #c7d2fe; }}
  .sn-row-pill.pill-green  {{ background: #bbf7d0; }}
  .sn-row-pill.pill-amber  {{ background: #fde68a; }}
  .sn-row-arrow {{ color: #334155; font-size: 9.5pt; font-weight: 900; flex-shrink: 0; }}
  .sn-row-desc {{
    flex: 1;
    min-width: 0;
    font-size: 7.8pt;
    line-height: 1.35;
    color: #1e293b;
    font-weight: 600;
  }}
  .sn-bulb-wrap {{ flex-shrink: 0; }}
  .sn-bulb-svg {{ width: 38px; height: 43px; }}

  /* FULL WAJIB HAFAL + CARCEP BOX (100% MATERI UTUH — TIDAK ADA YANG DIKURANGI!) */
  .sn-hafal-full-box {{
    background: #f8fafc;
    border: 1.5px solid #86efac;
    border-left: 4px solid #059669;
    border-radius: 11px;
    padding: 6.5px 10px;
  }}
  .sn-hafal-head {{
    font-size: 8.1pt;
    font-weight: 900;
    color: #065f46;
    margin-bottom: 3px;
  }}
  .sn-hafal-ul {{
    margin: 0;
    padding-left: 15px;
    font-size: 7.55pt;
    line-height: 1.34;
    color: #0f172a;
    font-weight: 600;
  }}
  .sn-hafal-ul li {{ margin-bottom: 2px; }}
  .sn-carcep-strip {{
    margin-top: 4px;
    padding: 4.5px 8.5px;
    background: #fefce8;
    border: 1.2px solid #facc15;
    border-radius: 7px;
    font-size: 7.5pt;
    line-height: 1.32;
    color: #713f12;
    font-weight: 700;
  }}

  /* YELLOW STABILO HIGHLIGHTER */
  .sn-mark {{
    background: #fde047;
    color: #0f172a;
    padding: 0 3px;
    border-radius: 3px;
    font-weight: 900;
  }}

  /* BOTTOM PENTING! BOX (SNUG RIGHT UNDER HAFALAN — ZERO AWKWARD GAP!) */
  .sn-penting-box {{
    margin-top: 2px;
    display: flex;
    align-items: center;
    gap: 9px;
    background: #ffffff;
    border: 2px dashed #f59e0b;
    border-radius: 12px;
    padding: 6px 10px;
  }}
  .sn-penting-left {{
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }}
  .sn-warn-svg {{ width: 28px; height: 26px; }}
  .sn-penting-left strong {{
    font-size: 9.4pt;
    font-weight: 900;
    color: #0f172a;
  }}
  .sn-penting-sep {{
    width: 1.8px;
    align-self: stretch;
    background: #cbd5e1;
    flex-shrink: 0;
  }}
  .sn-penting-text {{
    font-size: 7.85pt;
    line-height: 1.38;
    color: #1e293b;
    font-weight: 600;
  }}

  /* SPIRAL COVER PAGE (CRISP PURE WHITE, DENSE, ZERO BLANK GAP — FITS 39+ TOC ITEMS ON PAGE 1!) */
  .cover-sheet .sn-page-body {{
    justify-content: flex-start;
    gap: 5.5px;
    padding: 9px 14px;
  }}
  .cover-hero-box {{
    text-align: center;
    padding: 8px 13px;
    border-radius: 14px;
    background: linear-gradient(135deg, #f0f9ff 0%, #eef2ff 52%, #fefce8 100%);
    border: 2px solid #6366f1;
  }}
  .cover-hero-box h1 {{
    margin: 3px 0 2px;
    font-size: 16.5pt;
    font-weight: 900;
    color: #1e1b4b;
    line-height: 1.14;
  }}
  .cover-hero-box p {{
    margin: 0;
    font-size: 8.0pt;
    color: #334155;
    font-weight: 600;
    line-height: 1.32;
  }}
  .cover-pg-grid {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }}
  .cover-pg-card {{
    background: #ffffff;
    border: 1.5px solid #cbd5e1;
    border-top: 3.5px solid #4338ca;
    border-radius: 10px;
    padding: 4.5px 7px;
    text-align: center;
  }}
  .cover-pg-card.twk {{ border-top-color: #dc2626; }}
  .cover-pg-card.tiu {{ border-top-color: #0284c7; }}
  .cover-pg-card.tkp {{ border-top-color: #059669; }}
  .cover-pg-card strong {{ display: block; font-size: 9.4pt; color: #0f172a; margin-bottom: 1px; }}
  .cover-pg-card span {{ font-size: 7.2pt; color: #475569; font-weight: 600; }}
  .toc-grid {{
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 1.4px 5px;
    margin-top: 2px;
  }}
  .toc-chip {{
    display: flex;
    align-items: center;
    gap: 3px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 5px;
    padding: 1.2px 4px;
    font-size: 5.95pt;
    color: #0f172a;
    font-weight: 600;
    line-height: 1.08;
  }}
  .toc-hal {{
    background: #eef2ff;
    color: #312e81;
    font-weight: 900;
    padding: 1px 5px;
    border-radius: 4px;
    white-space: nowrap;
  }}
  .toc-sub {{
    font-weight: 900;
    font-size: 6.9pt;
    padding: 1.5px 5px;
    border-radius: 4px;
    color: #ffffff;
    flex-shrink: 0;
  }}
  .toc-sub.sub-twk {{ background: #dc2626; }}
  .toc-sub.sub-tiu {{ background: #0284c7; }}
  .toc-sub.sub-tkp {{ background: #059669; }}
  .toc-txt {{
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }}
  .cover-foot-strip {{
    margin-top: 4px;
    text-align: center;
    font-size: 8.2pt;
    font-weight: 800;
    color: #312e81;
    padding: 7px 10px;
    background: #f8fafc;
    border: 1.5px dashed #6366f1;
    border-radius: 9px;
  }}
</style>
</head>
<body>
  <!-- COVER SPIRAL NOTEBOOK (PUTIH BERSIH, PADAT & INFORMATIF!) -->
  <section class="sn-pdf-page">
    <article class="sn-sheet cover-sheet">
      <div class="sn-spiral-rail">{spiral_rings}</div>
      <div class="sn-page-body">
        <div class="cover-hero-box">
          <div class="sn-pills-row">
            <span class="sn-pill-brand">SMART NOTES CPNS 2026/2027</span>
            <span class="sn-pill-sub sn-pill-twk">TWK</span>
            <span class="sn-pill-sub sn-pill-tiu">TIU</span>
            <span class="sn-pill-sub sn-pill-tkp">TKP</span>
          </div>
          <h1>✦ Buku Pintar Ringkasan Materi SKD CPNS ✦</h1>
          <p>Edisi Lengkap <strong>{len(ordered)} Halaman Utuh (Tanpa Pemotongan Materi!)</strong> • Mencakup 100% Konsep, Bank Pasal UUD 1945, Rumus Cepat Umum TIU, Poin Wajib Hafal, Trik Carcep &amp; Pola Skor 5 TKP untuk Seluruh <strong>{len(pkgs)} Paket Tryout ({total_questions} Soal)</strong>!</p>
        </div>

        <div class="cover-pg-grid">
          <div class="cover-pg-card twk"><strong>🇮🇩 TWK — 30 Soal</strong><span>PG Umum ≥ 65 • Benar +5, Salah 0</span></div>
          <div class="cover-pg-card tiu"><strong>🧠 TIU — 35 Soal</strong><span>PG Umum ≥ 80 (Cum Laude ≥ 85)</span></div>
          <div class="cover-pg-card tkp"><strong>🤝 TKP — 45 Soal</strong><span>PG Umum ≥ 166 • Skala Bobot 1–5</span></div>
        </div>

        <div>
          <div class="sn-sec-pill-row" style="margin-bottom:5px;">
            <span class="sn-sec-pill">📚 Daftar Isi Lengkap ({len(ordered)} Halaman Materi &amp; Hafalan)</span>
            <span class="sn-rays">彡</span>
          </div>
          <div class="toc-grid">{toc_items}</div>
        </div>

        <div class="cover-foot-strip">
          ✨ Akademi Kodi — Studio SKD CPNS 2026/2027 • Durasi SKD 100 Menit (130 Menit Disabilitas Netra) • KepmenPAN-RB No. 674/2026 ✨
        </div>
      </div>
    </article>
  </section>

  {"".join(pages_html)}
</body>
</html>'''

# =========================================================================
# 2. BUILD CLEAN EDITORIAL TRYOUT PDFs (SOAL+PILIHAN DULU -> PEMBAHASAN!)
# =========================================================================
def build_tryout_html(pkg, questions):
    letters = ["A", "B", "C", "D", "E"]
    twk_cnt = sum(1 for q in questions if q["subtest"] == "TWK")
    tiu_cnt = sum(1 for q in questions if q["subtest"] == "TIU")
    tkp_cnt = sum(1 for q in questions if q["subtest"] == "TKP")

    sub_banners = {
        "TWK": ("BAGIAN A — TES WAWASAN KEBANGSAAN (TWK)", "#9f1239", "#fff1f2"),
        "TIU": ("BAGIAN B — TES INTELEGENSI UMUM (TIU)", "#075985", "#f0f9ff"),
        "TKP": ("BAGIAN C — TES KARAKTERISTIK PRIBADI (TKP)", "#065f46", "#ecfdf5"),
    }

    q_blocks = []
    last_sub = None
    for idx, q in enumerate(questions, 1):
        sub = q["subtest"]
        if sub != last_sub:
            title_s, col_s, bg_s = sub_banners.get(sub, (sub, "#3730a3", "#eef2ff"))
            q_blocks.append(f'<div class="subtest-heading" style="color:{col_s};border-bottom-color:{col_s};background:{bg_s};">{title_s}</div>')
            last_sub = sub

        visual_html = render_svg_diagram_for_pdf(q.get("diagramId"))
        if q.get("tableData"):
            visual_html += f'<div class="pdf-tables-wrap">{render_pdf_table(q["tableData"])}</div>'
        elif q.get("tables"):
            visual_html += f'<div class="pdf-tables-wrap multi">{"".join(render_pdf_table(t) for t in q["tables"])}</div>'
        if q.get("imageSrc"):
            uri = img_data_uri(q["imageSrc"])
            if uri:
                visual_html += f'<div class="q-visual-box"><img src="{uri}" class="q-img"/></div>'

        opt_imgs = q.get("optionImages")
        if opt_imgs:
            opt_items = []
            for oi, o_path in enumerate(opt_imgs):
                uri = img_data_uri(o_path)
                img_tag = f'<img src="{uri}" class="opt-fig-img"/>' if uri else esc(q["options"][oi])
                opt_items.append(f'<div class="opt-fig-cell"><span class="opt-ltr-fig">{letters[oi]}</span>{img_tag}</div>')
            opts_html = f'<div class="opts-fig-grid">{"".join(opt_items)}</div>'
        else:
            opt_items = [f'<div class="opt-row"><span class="opt-ltr">{letters[oi]}.</span><span class="opt-txt">{esc(o_txt)}</span></div>' for oi, o_txt in enumerate(q["options"])]
            opts_html = f'<div class="opts-list">{"".join(opt_items)}</div>'

        q_blocks.append(f'''
          <article class="q-item">
            <div class="q-meta">
              <span class="q-num">{idx:02d}</span>
              <span class="q-sub sub-{sub.lower()}">{sub}</span>
              <span class="q-topic">{esc(q.get("topic",""))}</span>
            </div>
            <div class="q-stem">{esc(q["question"])}</div>
            {visual_html}
            {opts_html}
          </article>
        ''')

    key_cells = []
    for idx, q in enumerate(questions, 1):
        if q["subtest"] == "TKP" and q.get("scores"):
            sc_sorted = sorted(q["scores"].items(), key=lambda kv: -kv[1])
            sc_str = "".join(k for k, _ in sc_sorted)
            key_cells.append(f'<div class="key-cell tkp"><span class="kn">{idx}.</span> <b>{q["answer"]}</b> <small>({sc_str})</small></div>')
        else:
            key_cells.append(f'<div class="key-cell"><span class="kn">{idx}.</span> <b>{q["answer"]}</b></div>')

    expl_blocks = []
    last_sub = None
    for idx, q in enumerate(questions, 1):
        sub = q["subtest"]
        if sub != last_sub:
            title_s, col_s, bg_s = sub_banners.get(sub, (sub, "#3730a3", "#eef2ff"))
            expl_blocks.append(f'<div class="subtest-heading" style="color:{col_s};border-bottom-color:{col_s};background:{bg_s};">PEMBAHASAN — {title_s}</div>')
            last_sub = sub

        ans_badge = f'<span class="ans-tag">Kunci: {q["answer"]}</span>'
        if sub == "TKP" and q.get("scores"):
            sc_parts = " · ".join(f'{L}={q["scores"].get(L,"-")}' for L in letters)
            ans_badge = f'<span class="ans-tag tkp">Skor 5: {q["answer"]}</span><span class="tkp-weights">{sc_parts}</span>'

        expl_img_html = ""
        if q.get("explanationImageSrc"):
            uri = img_data_uri(q["explanationImageSrc"])
            if uri:
                expl_img_html = f'<div class="q-visual-box expl-img"><img src="{uri}" class="q-img"/></div>'

        expl_blocks.append(f'''
          <article class="expl-item">
            <div class="expl-head">
              <span class="q-num">{idx:02d}</span>
              <span class="q-sub sub-{sub.lower()}">{sub}</span>
              {ans_badge}
            </div>
            {expl_img_html}
            {format_pdf_explanation(q.get("explanation",""))}
          </article>
        ''')

    return f'''<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8"/>
<title>{esc(pkg["title"])}</title>
<style>
  @page {{
    size: A4;
    margin: 16mm 15mm 16mm 15mm;
    @bottom-center {{
      content: "Studio SKD CPNS 2026/2027  •  Halaman " counter(page) " / " counter(pages);
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 8.2pt;
      color: #64748b;
    }}
  }}
  * {{ box-sizing: border-box; }}
  body {{
    font-family: 'Segoe UI', 'Calibri', Arial, sans-serif;
    color: #1e293b;
    font-size: 10pt;
    line-height: 1.54;
    margin: 0;
    background: #ffffff;
  }}
  .cover-page {{
    page-break-after: always;
    min-height: 256mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 8mm 6mm;
    border-top: 6px solid #1e3a8a;
    border-bottom: 2px solid #e2e8f0;
  }}
  .cover-kicker {{ font-size: 8.8pt; font-weight: 700; letter-spacing: 1.1px; text-transform: uppercase; color: #1e3a8a; margin-bottom: 14px; }}
  .cover-title {{ font-size: 24pt; font-weight: 800; color: #0f172a; line-height: 1.2; margin: 0 0 10px; }}
  .cover-sub {{ font-size: 11.2pt; color: #475569; margin: 0 0 26px; max-width: 90%; }}
  .cover-stats {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 28px; }}
  .stat-box {{ background: #f8fafc; border: 1px solid #cbd5e1; border-top: 3px solid #1e3a8a; border-radius: 8px; padding: 13px 12px; }}
  .stat-box .big {{ font-size: 15pt; font-weight: 800; color: #0f172a; line-height: 1.2; }}
  .stat-box .lbl {{ font-size: 8.4pt; color: #64748b; margin-top: 4px; font-weight: 600; }}
  .cover-guide {{ border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px 20px; background: #ffffff; }}
  .cover-guide h3 {{ margin: 0 0 10px; font-size: 10.6pt; color: #0f172a; font-weight: 800; }}
  .cover-guide ul {{ margin: 0; padding-left: 18px; color: #334155; font-size: 9.6pt; }}
  .cover-guide li {{ margin-bottom: 7px; }}
  .cover-foot {{ font-size: 8.6pt; color: #64748b; display: flex; justify-content: space-between; padding-top: 10px; border-top: 1px solid #e2e8f0; }}
  .part-header {{ padding: 10px 0; margin-bottom: 14px; border-bottom: 2.5px solid #1e3a8a; }}
  .part-header.pemb {{ page-break-before: always; border-bottom-color: #065f46; }}
  .part-header .part-tag {{ font-size: 8pt; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: #1e3a8a; }}
  .part-header.pemb .part-tag {{ color: #065f46; }}
  .part-header h2 {{ margin: 2px 0 3px; font-size: 14pt; color: #0f172a; }}
  .part-header p {{ margin: 0; font-size: 8.8pt; color: #64748b; }}
  .subtest-heading {{ padding: 6px 12px; border-bottom: 1.5px solid; border-radius: 6px 6px 0 0; font-weight: 800; font-size: 9.6pt; margin: 14px 0 10px; page-break-after: avoid; }}
  .q-item {{ padding: 8px 2px 11px; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid; }}
  .q-meta, .expl-head {{ display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-bottom: 5px; }}
  .q-num {{ font-weight: 800; font-size: 8.6pt; color: #0f172a; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 1px 7px; border-radius: 5px; }}
  .q-sub {{ font-weight: 700; font-size: 7.8pt; padding: 1.5px 7px; border-radius: 4px; }}
  .sub-twk {{ background: #ffe4e6; color: #9f1239; }}
  .sub-tiu {{ background: #e0f2fe; color: #075985; }}
  .sub-tkp {{ background: #d1fae5; color: #065f46; }}
  .q-topic {{ font-size: 8pt; color: #64748b; font-weight: 600; }}
  .q-stem {{ font-size: 9.8pt; color: #0f172a; margin-bottom: 7px; text-align: justify; }}
  .pdf-tables-wrap {{ margin: 8px 0 10px; display: flex; justify-content: center; }}
  .pdf-tables-wrap.multi {{ gap: 18px; flex-wrap: wrap; }}
  .pdf-tbl-box {{ display: inline-block; max-width: 100%; }}
  .pdf-tbl-cap {{ font-size: 8.4pt; font-weight: 700; color: #334155; text-align: center; margin-bottom: 4px; }}
  .pdf-tbl {{ border-collapse: collapse; font-size: 9.2pt; min-width: 220px; }}
  .pdf-tbl-box.compact .pdf-tbl {{ min-width: 130px; }}
  .pdf-tbl th {{ background: #f1f5f9; color: #0f172a; font-weight: 800; padding: 6px 12px; border: 1px solid #94a3b8; text-align: center; }}
  .pdf-tbl td {{ padding: 5px 12px; border: 1px solid #cbd5e1; text-align: center; color: #1e293b; }}
  .pdf-tbl tbody tr:nth-child(even) td {{ background: #f8fafc; }}
  .pdf-tbl td.unk {{ font-weight: 800; color: #b45309; background: #fefce8; }}
  .q-visual-box {{ text-align: center; margin: 7px 0 9px; padding: 6px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; }}
  .q-img {{ max-width: 88%; max-height: 195px; height: auto; display: inline-block; }}
  .opts-list {{ display: flex; flex-direction: column; gap: 3.5px; padding-left: 6px; }}
  .opt-row {{ display: flex; align-items: flex-start; gap: 7px; font-size: 9.4pt; color: #1e293b; }}
  .opt-ltr {{ font-weight: 800; color: #1e3a8a; min-width: 17px; }}
  .opts-fig-grid {{ display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 6px; }}
  .opt-fig-cell {{ border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 4px; text-align: center; background: #ffffff; }}
  .opt-ltr-fig {{ display: block; font-weight: 800; font-size: 8.5pt; color: #1e3a8a; margin-bottom: 3px; }}
  .opt-fig-img {{ max-width: 100%; max-height: 76px; height: auto; }}
  .key-grid {{ display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; margin-bottom: 16px; }}
  .key-cell {{ background: #ffffff; border: 1px solid #e2e8f0; border-radius: 5px; padding: 4px 7px; font-size: 8.5pt; color: #0f172a; }}
  .key-cell .kn {{ color: #64748b; }}
  .key-cell.tkp small {{ color: #065f46; font-size: 7.4pt; }}
  .expl-item {{ padding: 8px 0 10px 12px; border-left: 2.5px solid #059669; border-bottom: 1px solid #f1f5f9; margin-bottom: 7px; page-break-inside: avoid; }}
  .ans-tag {{ background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; font-weight: 800; font-size: 8.3pt; padding: 1.5px 8px; border-radius: 5px; }}
  .tkp-weights {{ font-size: 8pt; color: #475569; font-weight: 600; }}
  .expl-body {{ font-size: 9.4pt; color: #1e293b; text-align: justify; margin-top: 4px; }}
  .expl-structured {{ display: flex; flex-direction: column; gap: 4.5px; margin-top: 5px; }}
  .expl-blk {{ font-size: 9.15pt; line-height: 1.46; color: #1e293b; padding: 4.5px 8px; border-radius: 5px; border-left: 3px solid #64748b; background: #f8fafc; text-align: justify; }}
  .expl-blk .eb-lbl {{ font-weight: 800; color: #0f172a; }}
  .expl-blk.eb-concept {{ background: #f0f9ff; border-left-color: #0284c7; }}
  .expl-blk.eb-concept .eb-lbl {{ color: #0369a1; }}
  .expl-blk.eb-formula {{ background: #fffbeb; border-left-color: #d97706; }}
  .expl-blk.eb-formula .eb-lbl {{ color: #92400e; }}
  .expl-blk.eb-apply {{ background: #ecfdf5; border-left-color: #059669; }}
  .expl-blk.eb-apply .eb-lbl {{ color: #065f46; }}
  .expl-blk.eb-note {{ background: #f5f3ff; border-left-color: #7c3aed; }}
  .expl-blk.eb-note .eb-lbl {{ color: #5b21b6; }}
  .pdf-math-chip {{ font-family: 'Consolas', 'Courier New', monospace; font-size: 8.5pt; font-weight: 700; padding: 0.5px 4px; border-radius: 4px; background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }}
  .expl-img .q-img {{ max-height: 175px; }}
</style>
</head>
<body>
  <section class="cover-page">
    <div>
      <div class="cover-kicker">E-BOOK LATIHAN MANDIRI CAT BKN • KEPMENPAN-RB NO. 674 TAHUN 2026</div>
      <h1 class="cover-title">{esc(pkg["title"])}</h1>
      <p class="cover-sub">{esc(pkg["subtitle"])}</p>
      <div class="cover-stats">
        <div class="stat-box"><div class="big">{len(questions)} Soal</div><div class="lbl">TWK {twk_cnt} · TIU {tiu_cnt} · TKP {tkp_cnt}</div></div>
        <div class="stat-box"><div class="big">{pkg.get("durationFull",100)} Menit</div><div class="lbl">Umum 100m / Netra 130m</div></div>
        <div class="stat-box"><div class="big">PG {pkg["passingGrade"]["TWK"]}/{pkg["passingGrade"]["TIU"]}/{pkg["passingGrade"]["TKP"]}</div><div class="lbl">Nilai Ambang Batas SKD</div></div>
      </div>
      <div class="cover-guide">
        <h3>Susunan Buku Latihan Ini</h3>
        <ul>
          <li><strong>Bagian I — Naskah Soal Lengkap (No. 1 s.d. {len(questions)})</strong>: Seluruh soal, tabel data rapi, diagram figural, serta pilihan A–E disusun <strong>tanpa kunci jawaban</strong> agar bisa dikerjakan mandiri terlebih dahulu.</li>
          <li><strong>Bagian II — Kunci Jawaban &amp; Pembahasan Lengkap</strong>: Dimulai pada halaman baru di bagian belakang, dilengkapi Tabel Ringkasan Kunci, Bobot Skor TKP (5–1), dan pembahasan detail setiap nomor.</li>
          <li><strong>Pembobotan Resmi</strong>: TWK &amp; TIU (Benar = +5, Salah/Kosong = 0), TKP (Skala 1–5, Kosong = 0). Skor Maksimal = {pkg.get("maxScore", 550)}.</li>
        </ul>
      </div>
    </div>
    <div class="cover-foot">
      <span>Akademi Kodi — Studio SKD CPNS 2026/2027</span>
      <span>Edisi Bersih • Nyaman Dibaca &amp; Dicetak</span>
    </div>
  </section>
  <header class="part-header">
    <div class="part-tag">BAGIAN I • NASKAH SOAL MANDIRI</div>
    <h2>Naskah Soal &amp; Pilihan Jawaban ({len(questions)} Soal)</h2>
    <p>Kerjakan terlebih dahulu seluruh soal di bawah ini. Kunci jawaban &amp; pembahasan lengkap berada pada Bagian II di halaman belakang.</p>
  </header>
  {"".join(q_blocks)}
  <header class="part-header pemb">
    <div class="part-tag">BAGIAN II • EVALUASI &amp; PEMBAHASAN</div>
    <h2>Kunci Jawaban &amp; Pembahasan Lengkap ({len(questions)} Soal)</h2>
    <p>Cocokkan jawabanmu pada tabel ringkasan berikut, lalu pahami alasan di balik setiap jawaban benar.</p>
  </header>
  <div class="key-grid">{"".join(key_cells)}</div>
  {"".join(expl_blocks)}
</body>
</html>'''

class SimpleCDP:
    def __init__(self, ws_url):
        host_port, path = ws_url.replace("ws://", "").split("/", 1)
        host, p = host_port.split(":")
        self.sock = socket.create_connection((host, int(p)), timeout=120)
        key = base64.b64encode(b"0123456789abcdef").decode()
        self.sock.sendall(
            f"GET /{path} HTTP/1.1\r\nHost: {host_port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode()
        )
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.buf = buf.split(b"\r\n\r\n", 1)[1]
        self.msg_id = 0

    def _send_frame(self, text):
        data = text.encode("utf-8")
        mask = b"\x12\x34\x56\x78"
        header = bytearray([0x81])
        n = len(data)
        if n < 126: header.append(0x80 | n)
        elif n < 65536: header.append(0x80 | 126); header.extend(struct.pack("!H", n))
        else: header.append(0x80 | 127); header.extend(struct.pack("!Q", n))
        header.extend(mask)
        self.sock.sendall(bytes(header) + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def _recv_exact(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk: raise RuntimeError("Socket closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def _recv_frame(self):
        while True:
            b1, b2 = self._recv_exact(2)
            opcode, length = b1 & 0x0F, b2 & 0x7F
            if length == 126: length = struct.unpack("!H", self._recv_exact(2))[0]
            elif length == 127: length = struct.unpack("!Q", self._recv_exact(8))[0]
            payload = self._recv_exact(length)
            if opcode == 0x8: raise RuntimeError("WS closed")
            if opcode == 0x1: return payload.decode("utf-8")

    def call(self, method, params=None):
        self.msg_id += 1
        cid = self.msg_id
        self._send_frame(json.dumps({"id": cid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self._recv_frame())
            if msg.get("id") == cid:
                if "error" in msg: raise RuntimeError(f"CDP error on {method}: {msg['error']}")
                return msg.get("result", {})

def main():
    pkgs, mats, bank = load_cpns_data()
    print(f"Syncing {len(pkgs)} packages, {len(mats)} Smart Notes, {len(bank)} questions -> PDFs...")

    tmp_dir = Path(tempfile.mkdtemp(prefix="agy_pdfsync_"))
    prof_dir = Path(tempfile.mkdtemp(prefix="agy_chrome_pdfsync_"))
    s = socket.socket(); s.bind(("127.0.0.1", 0)); debug_port = s.getsockname()[1]; s.close()

    proc = subprocess.Popen(
        [CHROME, "--headless=new", f"--remote-debugging-port={debug_port}",
         "--disable-gpu", "--no-first-run", "--no-default-browser-check",
         f"--user-data-dir={prof_dir}", "about:blank"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    ws_url = None
    for _ in range(60):
        try:
            with opener.open(f"http://127.0.0.1:{debug_port}/json/list", timeout=2) as r:
                for t in json.loads(r.read().decode()):
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        ws_url = t["webSocketDebuggerUrl"]
                        break
            if ws_url: break
        except Exception:
            time.sleep(0.25)
    assert ws_url, "Failed to start Chrome"

    try:
        cdp = SimpleCDP(ws_url)
        cdp.call("Page.enable")

        def render_html_to_pdf(html_str, out_pdf_path):
            html_file = tmp_dir / (out_pdf_path.stem + ".html")
            html_file.write_text(html_str, encoding="utf-8")
            cdp.call("Page.navigate", {"url": html_file.as_uri()})
            time.sleep(1.1)
            res = cdp.call("Page.printToPDF", {
                "printBackground": True,
                "preferCSSPageSize": True,
                "displayHeaderFooter": False,
            })
            pdf_bytes = base64.b64decode(res["data"])
            out_pdf_path.write_bytes(pdf_bytes)
            print(f"  [OK] {out_pdf_path.name} ({len(pdf_bytes)//1024} KB)")

        # 1. Master Spiral-Notebook Smart Notes PDF (1 file utuh!)
        render_html_to_pdf(build_smart_notes_html(mats, pkgs, total_questions=len(bank)), PDF_OUT_DIR / SMART_NOTES_FILENAME)

        if "--smart-notes-only" in os.sys.argv:
            return

        # 2. All Tryout PDFs (auto-picks pdfFile basename for any future package!)
        only_pkg = None
        for arg in os.sys.argv[1:]:
            if arg.startswith("--pkg="):
                only_pkg = arg.split("=", 1)[1]
        for pkg in pkgs:
            pid = pkg["id"]
            if only_pkg and pid != only_pkg:
                continue
            fname = PACKAGE_FILENAMES.get(pid) or (Path(pkg["pdfFile"]).name if pkg.get("pdfFile") else f"{pid}.pdf")
            qs = sorted([q for q in bank if q.get("packageId") == pid], key=lambda q: q.get("num", 999))
            if not qs: continue
            render_html_to_pdf(build_tryout_html(pkg, qs), PDF_OUT_DIR / fname)
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except Exception: proc.kill()
        shutil.rmtree(tmp_dir, ignore_errors=True)
        shutil.rmtree(prof_dir, ignore_errors=True)

if __name__ == "__main__":
    main()
