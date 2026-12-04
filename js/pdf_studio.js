/* ===================================================================
   PDF_STUDIO.JS — Studio PDF & Gambar All-in-One 100% Gratis & Realtime
   100% Client-Side (Privasi Aman — File Tidak Pernah Diupload ke Server!)
   Fitur:
   1. Gambar ke PDF (Hingga 1.000+ File Gambar — Memory-Safe Streaming + Paginasi)
   2. Kompresor PDF & Kompresor Massal Gambar (Realtime Before/After Savings)
   3. Penggabung PDF (Unlimited Files, Rentang Halaman Custom, Lossless!)
   4. Pengedit PDF Realtime (Teks, Tanda Tangan/Pena, Stabilo, Whiteout,
      Sisip Gambar/Stempel, Putar/Urut/Duplikat/Hapus/Tambah Halaman)
   =================================================================== */

(function () {
  'use strict';

  const IMG_PER_PAGE = 24;
  const MAX_RECOMMENDED_IMAGES = 1500;

  // Configure PDF.js worker safely
  function ensurePdfJsWorker() {
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
      if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js';
      }
    }
  }

  function getPdfJsParams(uint8Array) {
    ensurePdfJsWorker();
    const params = { data: uint8Array.slice ? uint8Array.slice() : uint8Array };
    if (window.location && window.location.protocol === 'file:') {
      params.disableWorker = true;
    }
    return params;
  }

  const pdfStudioState = window.pdfStudioState = {
    activeTool: 'img2pdf', // 'img2pdf' | 'compress' | 'merge' | 'edit'

    // 1. IMAGE -> PDF (Supports 1,000+ images safely!)
    img2pdf: {
      items: [], // { id, file, name, size, lastModified, rotation }
      page: 1,
      thumbUrls: [], // revoked automatically on re-render
      paperSize: 'a4', // 'a4' | 'f4' | 'letter' | 'fit'
      orientation: 'auto', // 'auto' | 'portrait' | 'landscape'
      marginMm: 8, // 0 | 8 | 15
      preset: 'balanced', // 'hd' | 'balanced' | 'light' | 'ultra'
      outputName: 'Dokumen_Gambar_CPNS.pdf',
      busy: false,
      cancelRequested: false,
      progressPct: 0,
      progressText: '',
      result: null // { url, size, pages, name, durationSec }
    },

    // 2. COMPRESSOR (PDF & Batch Images)
    compress: {
      mode: 'pdf', // 'pdf' | 'images'
      // PDF mode
      pdfFile: null,
      pdfName: '',
      pdfSize: 0,
      pdfPages: 0,
      preset: 'balanced', // 'hd' | 'balanced' | 'extreme' | 'custom'
      dpi: 115,
      quality: 65,
      busy: false,
      cancelRequested: false,
      progressPct: 0,
      progressText: '',
      result: null, // { url, size, origSize, savedPct, pages, name, note }
      // Batch image mode
      imgFiles: [],
      imgQuality: 65,
      imgMaxDim: 1400,
      imgFormat: 'image/jpeg',
      imgBusy: false,
      imgProgressPct: 0,
      imgProgressText: '',
      imgResults: [] // { name, origSize, newSize, url, blob }
    },

    // 3. PDF MERGER
    merge: {
      files: [], // { id, file, name, size, pageCount, rangeStr, bytes }
      outputName: 'PDF_Gabungan.pdf',
      busy: false,
      progressPct: 0,
      progressText: '',
      result: null // { url, size, pages, name }
    },

    // 4. REALTIME PDF EDITOR
    edit: {
      loaded: false,
      fileName: '',
      origBytes: null,
      pdfJsDoc: null,
      pages: [], // { id, origIndex (0-based or -1 for blank), rotation (0/90/180/270), widthPt, heightPt, annotations: [] }
      currentPageIdx: 0,
      zoom: 1.0,
      tool: 'select', // 'select' | 'text' | 'draw' | 'highlight' | 'whiteout' | 'rect' | 'image'
      textDraft: 'Teks Baru',
      fontSize: 18,
      color: '#dc2626',
      strokeWidth: 3,
      highlightColor: '#facc15',
      selectedAnnId: null,
      pendingImageDataUrl: null,
      pendingImageRatio: 1,
      busy: false,
      statusMsg: '',
      result: null // { url, size, name }
    }
  };

  // ================= UTILITY HELPERS =================
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function makeUid(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function yieldToUI() {
    return new Promise(resolve => setTimeout(resolve, 0));
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 150);
  }

  function hexToRgb01(hex) {
    const clean = String(hex || '#000000').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map(c => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    return {
      r: ((num >> 16) & 255) / 255,
      g: ((num >> 8) & 255) / 255,
      b: (num & 255) / 255
    };
  }

  function parsePageRange(rangeStr, maxPage) {
    const cleaned = String(rangeStr || '').trim();
    if (!cleaned) {
      return Array.from({ length: maxPage }, (_, i) => i);
    }
    const indices = [];
    const parts = cleaned.split(',');
    for (const raw of parts) {
      const p = raw.trim();
      if (!p) continue;
      if (p.includes('-')) {
        const [aStr, bStr] = p.split('-');
        let a = parseInt(aStr, 10);
        let b = parseInt(bStr, 10);
        if (isNaN(a) || isNaN(b)) continue;
        a = Math.max(1, Math.min(maxPage, a));
        b = Math.max(1, Math.min(maxPage, b));
        const step = a <= b ? 1 : -1;
        for (let k = a; step > 0 ? k <= b : k >= b; k += step) {
          indices.push(k - 1);
        }
      } else {
        const n = parseInt(p, 10);
        if (!isNaN(n) && n >= 1 && n <= maxPage) {
          indices.push(n - 1);
        }
      }
    }
    return indices.length > 0 ? indices : Array.from({ length: maxPage }, (_, i) => i);
  }

  function revokeImgThumbs() {
    const st = pdfStudioState.img2pdf;
    st.thumbUrls.forEach(u => {
      try { URL.revokeObjectURL(u); } catch (e) {}
    });
    st.thumbUrls = [];
  }

  // Decode image file to reusable canvas with downscale + rotation -> JPEG Uint8Array
  async function rasterizeImageFileToJpeg(file, maxDim, quality, rotationDeg, canvas) {
    let bitmap = null;
    let imgEl = null;
    let tempUrl = null;
    let srcW = 0;
    let srcH = 0;

    try {
      if (typeof createImageBitmap === 'function') {
        bitmap = await createImageBitmap(file);
        srcW = bitmap.width;
        srcH = bitmap.height;
      } else {
        tempUrl = URL.createObjectURL(file);
        imgEl = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = tempUrl;
        });
        srcW = imgEl.naturalWidth || imgEl.width;
        srcH = imgEl.naturalHeight || imgEl.height;
      }

      if (!srcW || !srcH) throw new Error('Dimensi gambar tidak valid');

      // Scale down proportionally if larger than maxDim
      const scale = maxDim > 0 && Math.max(srcW, srcH) > maxDim
        ? maxDim / Math.max(srcW, srcH)
        : 1;
      const drawW = Math.max(1, Math.round(srcW * scale));
      const drawH = Math.max(1, Math.round(srcH * scale));
      const rot = ((rotationDeg || 0) % 360 + 360) % 360;
      const swap = rot === 90 || rot === 270;

      canvas.width = swap ? drawH : drawW;
      canvas.height = swap ? drawW : drawH;
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      if (rot) ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(bitmap || imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      const buf = await blob.arrayBuffer();
      return {
        bytes: new Uint8Array(buf),
        width: canvas.width,
        height: canvas.height
      };
    } finally {
      if (bitmap && typeof bitmap.close === 'function') {
        try { bitmap.close(); } catch (e) {}
      }
      if (tempUrl) {
        try { URL.revokeObjectURL(tempUrl); } catch (e) {}
      }
    }
  }

  // ===================================================================
  // TOOL NAVIGATION
  // ===================================================================
  window.pdfStudioSetTool = function (toolKey) {
    if (window.sfx) sfx.playClick();
    pdfStudioState.activeTool = toolKey;
    renderPdfStudio();
  };

  // ===================================================================
  // 1. GAMBAR KE PDF (HINGGA 1.000+ FILE GAMBAR — STREAMING ENGINE)
  // ===================================================================
  const IMG_PRESETS = {
    hd:       { label: 'HD Tajam (90%)',           maxDim: 2000, quality: 0.90 },
    balanced: { label: 'Seimbang (75% • Ideal 1000 Foto)', maxDim: 1500, quality: 0.75 },
    light:    { label: 'Hemat Ukuran (55%)',       maxDim: 1200, quality: 0.55 },
    ultra:    { label: 'Super Ringan (38%)',       maxDim: 960,  quality: 0.38 }
  };

  function isImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith('image/')) return true;
    return /\.(jpe?g|png|webp|bmp|gif|jfif)$/i.test(file.name || '');
  }

  window.pdfImgAddFiles = function (fileList) {
    const st = pdfStudioState.img2pdf;
    if (!fileList || !fileList.length) return;
    const valid = Array.from(fileList).filter(isImageFile);
    if (!valid.length) return;

    const remainingSlots = Math.max(0, MAX_RECOMMENDED_IMAGES - st.items.length);
    const toAdd = valid.slice(0, remainingSlots);
    toAdd.forEach(file => {
      st.items.push({
        id: makeUid('img'),
        file,
        name: file.name || 'gambar.jpg',
        size: file.size || 0,
        lastModified: file.lastModified || 0,
        rotation: 0
      });
    });

    // Clear old result when list changes
    if (st.result && st.result.url) {
      try { URL.revokeObjectURL(st.result.url); } catch (e) {}
      st.result = null;
    }
    if (window.sfx) sfx.playClick();
    renderPdfStudio();
  };

  window.pdfImgSort = function (mode) {
    const st = pdfStudioState.img2pdf;
    if (window.sfx) sfx.playClick();
    if (mode === 'name-asc') {
      st.items.sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' }));
    } else if (mode === 'name-desc') {
      st.items.sort((a, b) => b.name.localeCompare(a.name, 'id', { numeric: true, sensitivity: 'base' }));
    } else if (mode === 'date-asc') {
      st.items.sort((a, b) => a.lastModified - b.lastModified);
    } else if (mode === 'size-desc') {
      st.items.sort((a, b) => b.size - a.size);
    }
    st.page = 1;
    renderPdfStudio();
  };

  window.pdfImgRotate = function (id, delta) {
    const it = pdfStudioState.img2pdf.items.find(x => x.id === id);
    if (!it) return;
    it.rotation = (it.rotation + delta + 360) % 360;
    renderPdfStudio();
  };

  window.pdfImgRotateAll = function (delta) {
    pdfStudioState.img2pdf.items.forEach(it => {
      it.rotation = (it.rotation + delta + 360) % 360;
    });
    renderPdfStudio();
  };

  window.pdfImgMove = function (id, dir) {
    const arr = pdfStudioState.img2pdf.items;
    const idx = arr.findIndex(x => x.id === id);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    renderPdfStudio();
  };

  window.pdfImgRemove = function (id) {
    const st = pdfStudioState.img2pdf;
    st.items = st.items.filter(x => x.id !== id);
    const maxPage = Math.max(1, Math.ceil(st.items.length / IMG_PER_PAGE));
    if (st.page > maxPage) st.page = maxPage;
    renderPdfStudio();
  };

  window.pdfImgClearAll = function () {
    const st = pdfStudioState.img2pdf;
    revokeImgThumbs();
    st.items = [];
    st.page = 1;
    if (st.result && st.result.url) {
      try { URL.revokeObjectURL(st.result.url); } catch (e) {}
    }
    st.result = null;
    renderPdfStudio();
  };

  window.pdfImgSetPage = function (p) {
    const st = pdfStudioState.img2pdf;
    const maxPage = Math.max(1, Math.ceil(st.items.length / IMG_PER_PAGE));
    st.page = Math.max(1, Math.min(maxPage, p));
    renderPdfStudio();
  };

  window.pdfImgUpdateOpt = function (key, val) {
    const st = pdfStudioState.img2pdf;
    st[key] = key === 'marginMm' ? Number(val) : val;
    if (key !== 'outputName') renderPdfStudio();
  };

  window.pdfImgCancelConvert = function () {
    pdfStudioState.img2pdf.cancelRequested = true;
  };

  window.pdfImgConvertToPdf = async function () {
    if (typeof window.kodiCanUsePdfTools === 'function' && !window.kodiCanUsePdfTools()) {
      if (typeof window.kodiOpenPaymentForFeature === 'function') window.kodiOpenPaymentForFeature('Konversi hingga 1.000 Gambar ➔ 1 PDF (Studio PDF Pro)');
      return;
    }
    const st = pdfStudioState.img2pdf;
    if (st.busy || !st.items.length) return;
    if (!window.PDFLib) {
      alert('Engine PDF (pdf-lib) belum selesai dimuat. Coba muat ulang halaman.');
      return;
    }

    st.busy = true;
    st.cancelRequested = false;
    st.progressPct = 0;
    st.progressText = `Menyiapkan konversi ${st.items.length} gambar...`;
    if (st.result && st.result.url) {
      try { URL.revokeObjectURL(st.result.url); } catch (e) {}
      st.result = null;
    }
    renderPdfStudio();

    const startTime = Date.now();
    const preset = IMG_PRESETS[st.preset] || IMG_PRESETS.balanced;
    const paperDims = {
      a4: [595.28, 841.89],
      f4: [612.0, 936.0],
      letter: [612.0, 792.0]
    };
    const marginPt = (st.marginMm || 0) * 2.83465;
    const workCanvas = document.createElement('canvas');

    try {
      const pdfDoc = await window.PDFLib.PDFDocument.create();
      pdfDoc.setCreator('Studio PDF & Gambar Kodi (100% Gratis & Realtime)');
      pdfDoc.setProducer('Kodi PDF Studio');

      const total = st.items.length;
      let processed = 0;

      for (let i = 0; i < total; i++) {
        if (st.cancelRequested) {
          st.busy = false;
          st.progressText = 'Konversi dibatalkan oleh pengguna.';
          renderPdfStudio();
          return;
        }

        const item = st.items[i];
        try {
          const { bytes, width, height } = await rasterizeImageFileToJpeg(
            item.file,
            preset.maxDim,
            preset.quality,
            item.rotation,
            workCanvas
          );

          const jpgImage = await pdfDoc.embedJpg(bytes);

          let pageW, pageH;
          if (st.paperSize === 'fit') {
            // 72 pt per inch scaled gracefully so huge images don't become 5-meter pages
            const fitScale = Math.min(1, 1000 / Math.max(width, height));
            pageW = Math.max(72, width * fitScale) + marginPt * 2;
            pageH = Math.max(72, height * fitScale) + marginPt * 2;
          } else {
            const [pw, ph] = paperDims[st.paperSize] || paperDims.a4;
            const isLandscapeImg = width > height;
            if (st.orientation === 'landscape' || (st.orientation === 'auto' && isLandscapeImg)) {
              pageW = ph;
              pageH = pw;
            } else {
              pageW = pw;
              pageH = ph;
            }
          }

          const page = pdfDoc.addPage([pageW, pageH]);
          const availW = Math.max(10, pageW - marginPt * 2);
          const availH = Math.max(10, pageH - marginPt * 2);
          const drawScale = Math.min(availW / width, availH / height);
          const drawW = width * drawScale;
          const drawH = height * drawScale;
          const x = (pageW - drawW) / 2;
          const y = (pageH - drawH) / 2;

          page.drawImage(jpgImage, { x, y, width: drawW, height: drawH });
        } catch (imgErr) {
          console.warn(`Lewati gambar #${i + 1} (${item.name}):`, imgErr);
        }

        processed++;
        st.progressPct = Math.round((processed / total) * 92);
        st.progressText = `Memproses gambar ${processed} / ${total} (${Math.round((processed / total) * 100)}%) — ${item.name}`;

        // Update DOM live without full re-render overhead (critical for 1,000 images!)
        const barEl = document.getElementById('pdf-img-prog-fill');
        const txtEl = document.getElementById('pdf-img-prog-text');
        if (barEl) barEl.style.width = `${st.progressPct}%`;
        if (txtEl) txtEl.textContent = st.progressText;

        await yieldToUI();
      }

      // Free canvas memory
      workCanvas.width = 1;
      workCanvas.height = 1;

      st.progressPct = 96;
      st.progressText = 'Menyusun berkas PDF akhir...';
      const barEl = document.getElementById('pdf-img-prog-fill');
      const txtEl = document.getElementById('pdf-img-prog-text');
      if (barEl) barEl.style.width = '96%';
      if (txtEl) txtEl.textContent = st.progressText;
      await yieldToUI();

      const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const outUrl = URL.createObjectURL(blob);
      const rawName = (st.outputName || 'Dokumen_Gambar.pdf').trim();
      const finalName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;

      st.result = {
        url: outUrl,
        size: blob.size,
        pages: pdfDoc.getPageCount(),
        name: finalName,
        durationSec: ((Date.now() - startTime) / 1000).toFixed(1)
      };
      st.progressPct = 100;
      st.progressText = `Selesai! ${st.result.pages} halaman berhasil digabung menjadi 1 PDF!`;
      if (window.sfx) sfx.playSuccess();
    } catch (err) {
      console.error('Error converting images to PDF:', err);
      st.progressText = `Gagal mengonversi: ${err.message || err}`;
    } finally {
      st.busy = false;
      renderPdfStudio();
    }
  };

  // ===================================================================
  // 2. KOMPRESOR PDF & GAMBAR REALTIME
  // ===================================================================
  window.pdfCompSetMode = function (mode) {
    if (window.sfx) sfx.playClick();
    pdfStudioState.compress.mode = mode;
    renderPdfStudio();
  };

  window.pdfCompSetPreset = function (preset) {
    const st = pdfStudioState.compress;
    st.preset = preset;
    if (preset === 'hd') { st.dpi = 150; st.quality = 80; }
    else if (preset === 'balanced') { st.dpi = 115; st.quality = 65; }
    else if (preset === 'extreme') { st.dpi = 85; st.quality = 45; }
    renderPdfStudio();
  };

  window.pdfCompSetSlider = function (key, val) {
    const st = pdfStudioState.compress;
    st.preset = 'custom';
    st[key] = Number(val);
    const lbl = document.getElementById(`pdf-comp-lbl-${key}`);
    if (lbl) lbl.textContent = key === 'dpi' ? `${st.dpi} DPI` : `${st.quality}%`;
  };

  window.pdfCompLoadPdf = async function (fileList) {
    const st = pdfStudioState.compress;
    const file = fileList && fileList[0];
    if (!file) return;
    if (st.result && st.result.url) {
      try { URL.revokeObjectURL(st.result.url); } catch (e) {}
      st.result = null;
    }
    st.pdfFile = file;
    st.pdfName = file.name;
    st.pdfSize = file.size;
    st.pdfPages = 0;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      st.pdfPages = doc.getPageCount();
    } catch (e) {
      console.warn('PDF load count fallback:', e);
    }
    if (window.sfx) sfx.playClick();
    renderPdfStudio();
  };

  window.pdfCompCancel = function () {
    pdfStudioState.compress.cancelRequested = true;
  };

  window.pdfCompRunPdf = async function () {
    if (typeof window.kodiCanUsePdfTools === 'function' && !window.kodiCanUsePdfTools()) {
      if (typeof window.kodiOpenPaymentForFeature === 'function') window.kodiOpenPaymentForFeature('Kompres Ukuran PDF Realtime (Studio PDF Pro)');
      return;
    }
    const st = pdfStudioState.compress;
    if (st.busy || !st.pdfFile) return;
    if (!window.pdfjsLib || !window.PDFLib) {
      alert('Library PDF belum siap. Muat ulang halaman.');
      return;
    }

    st.busy = true;
    st.cancelRequested = false;
    st.progressPct = 2;
    st.progressText = 'Membaca struktur PDF asli...';
    if (st.result && st.result.url) {
      try { URL.revokeObjectURL(st.result.url); } catch (e) {}
      st.result = null;
    }
    renderPdfStudio();

    const workCanvas = document.createElement('canvas');
    try {
      const origBuf = await st.pdfFile.arrayBuffer();
      const origBytes = new Uint8Array(origBuf);
      const loadingTask = window.pdfjsLib.getDocument(getPdfJsParams(origBytes));
      const pdfJsDoc = await loadingTask.promise;
      const numPages = pdfJsDoc.numPages;
      st.pdfPages = numPages;

      const outDoc = await window.PDFLib.PDFDocument.create();
      const scale = st.dpi / 72;
      const jpegQ = Math.max(0.18, Math.min(0.95, st.quality / 100));

      for (let p = 1; p <= numPages; p++) {
        if (st.cancelRequested) {
          st.busy = false;
          st.progressText = 'Kompresi dibatalkan.';
          renderPdfStudio();
          return;
        }
        const page = await pdfJsDoc.getPage(p);
        const origVp = page.getViewport({ scale: 1 });
        const renderVp = page.getViewport({ scale });

        workCanvas.width = Math.max(1, Math.round(renderVp.width));
        workCanvas.height = Math.max(1, Math.round(renderVp.height));
        const ctx = workCanvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, workCanvas.width, workCanvas.height);

        await page.render({ canvasContext: ctx, viewport: renderVp }).promise;

        const blob = await new Promise(resolve => workCanvas.toBlob(resolve, 'image/jpeg', jpegQ));
        const jpgBytes = new Uint8Array(await blob.arrayBuffer());
        const jpgImg = await outDoc.embedJpg(jpgBytes);

        const newPage = outDoc.addPage([origVp.width, origVp.height]);
        newPage.drawImage(jpgImg, { x: 0, y: 0, width: origVp.width, height: origVp.height });

        st.progressPct = Math.round((p / numPages) * 92);
        st.progressText = `Mengompres halaman ${p} / ${numPages} (${st.dpi} DPI • Kualitas ${st.quality}%)...`;
        const barEl = document.getElementById('pdf-comp-prog-fill');
        const txtEl = document.getElementById('pdf-comp-prog-text');
        if (barEl) barEl.style.width = `${st.progressPct}%`;
        if (txtEl) txtEl.textContent = st.progressText;
        await yieldToUI();
      }

      workCanvas.width = 1;
      workCanvas.height = 1;

      const compressedBytes = await outDoc.save({ useObjectStreams: true });

      // Also check lossless stream optimization if rasterized file ended up larger (e.g. tiny vector PDF)
      let finalBytes = compressedBytes;
      let note = `Kompresi visual ${st.dpi} DPI • Kualitas ${st.quality}%`;
      if (compressedBytes.byteLength >= origBytes.byteLength) {
        try {
          const cleanDoc = await window.PDFLib.PDFDocument.load(origBytes, { ignoreEncryption: true });
          cleanDoc.setTitle('');
          cleanDoc.setAuthor('');
          cleanDoc.setSubject('');
          cleanDoc.setKeywords([]);
          const optBytes = await cleanDoc.save({ useObjectStreams: true });
          if (optBytes.byteLength < compressedBytes.byteLength) {
            finalBytes = optBytes;
            note = 'PDF ini sudah sangat ringan/vektor — kami terapkan optimasi lossless agar tidak membesar!';
          }
        } catch (e) {}
      }

      const outBlob = new Blob([finalBytes], { type: 'application/pdf' });
      const savedBytes = st.pdfSize - outBlob.size;
      const savedPct = st.pdfSize > 0 ? Math.round((savedBytes / st.pdfSize) * 100) : 0;
      const baseName = st.pdfName.replace(/\.pdf$/i, '');

      st.result = {
        url: URL.createObjectURL(outBlob),
        size: outBlob.size,
        origSize: st.pdfSize,
        savedPct,
        pages: numPages,
        name: `${baseName}_kompres.pdf`,
        note
      };
      st.progressPct = 100;
      st.progressText = 'Kompresi PDF selesai!';
      if (window.sfx) sfx.playSuccess();
    } catch (err) {
      console.error('Compress PDF error:', err);
      st.progressText = `Gagal mengompres PDF: ${err.message || err}`;
    } finally {
      st.busy = false;
      renderPdfStudio();
    }
  };

  // Batch Image Compressor (up to 1,000 images!)
  window.pdfCompLoadImages = function (fileList) {
    const st = pdfStudioState.compress;
    const valid = Array.from(fileList || []).filter(isImageFile);
    if (!valid.length) return;
    st.imgResults.forEach(r => { try { URL.revokeObjectURL(r.url); } catch (e) {} });
    st.imgResults = [];
    st.imgFiles = st.imgFiles.concat(valid).slice(0, MAX_RECOMMENDED_IMAGES);
    if (window.sfx) sfx.playClick();
    renderPdfStudio();
  };

  window.pdfCompClearImages = function () {
    const st = pdfStudioState.compress;
    st.imgResults.forEach(r => { try { URL.revokeObjectURL(r.url); } catch (e) {} });
    st.imgResults = [];
    st.imgFiles = [];
    renderPdfStudio();
  };

  window.pdfCompUpdateImgOpt = function (key, val) {
    const st = pdfStudioState.compress;
    st[key] = (key === 'imgFormat') ? val : Number(val);
    const lbl = document.getElementById(`pdf-comp-img-lbl-${key}`);
    if (lbl) lbl.textContent = key === 'imgQuality' ? `${st.imgQuality}%` : `${st.imgMaxDim}px`;
  };

  window.pdfCompRunImages = async function () {
    if (typeof window.kodiCanUsePdfTools === 'function' && !window.kodiCanUsePdfTools()) {
      if (typeof window.kodiOpenPaymentForFeature === 'function') window.kodiOpenPaymentForFeature('Kompres Gambar Massal (Studio PDF Pro)');
      return;
    }
    const st = pdfStudioState.compress;
    if (st.imgBusy || !st.imgFiles.length) return;
    st.imgBusy = true;
    st.imgResults.forEach(r => { try { URL.revokeObjectURL(r.url); } catch (e) {} });
    st.imgResults = [];
    st.imgProgressPct = 0;
    st.imgProgressText = `Mengompres ${st.imgFiles.length} gambar...`;
    renderPdfStudio();

    const canvas = document.createElement('canvas');
    const q = Math.max(0.15, Math.min(0.95, st.imgQuality / 100));
    const ext = st.imgFormat === 'image/webp' ? 'webp' : 'jpg';

    try {
      for (let i = 0; i < st.imgFiles.length; i++) {
        const file = st.imgFiles[i];
        let bitmap = null;
        try {
          bitmap = await createImageBitmap(file);
          const scale = st.imgMaxDim > 0 && Math.max(bitmap.width, bitmap.height) > st.imgMaxDim
            ? st.imgMaxDim / Math.max(bitmap.width, bitmap.height)
            : 1;
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const ctx = canvas.getContext('2d');
          if (st.imgFormat === 'image/jpeg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, st.imgFormat, q));
          const base = file.name.replace(/\.[^.]+$/, '');
          st.imgResults.push({
            name: `${base}_kompres.${ext}`,
            origSize: file.size,
            newSize: blob.size,
            url: URL.createObjectURL(blob),
            blob
          });
        } finally {
          if (bitmap && bitmap.close) bitmap.close();
        }
        st.imgProgressPct = Math.round(((i + 1) / st.imgFiles.length) * 100);
        st.imgProgressText = `Mengompres gambar ${i + 1} / ${st.imgFiles.length}...`;
        const b = document.getElementById('pdf-comp-img-prog-fill');
        const t = document.getElementById('pdf-comp-img-prog-text');
        if (b) b.style.width = `${st.imgProgressPct}%`;
        if (t) t.textContent = st.imgProgressText;
        await yieldToUI();
      }
      if (window.sfx) sfx.playSuccess();
    } finally {
      canvas.width = 1;
      canvas.height = 1;
      st.imgBusy = false;
      renderPdfStudio();
    }
  };

  window.pdfCompSendCompressedToPdf = function () {
    const st = pdfStudioState.compress;
    if (!st.imgResults.length) return;
    const files = st.imgResults.map(r => new File([r.blob], r.name, { type: r.blob.type || 'image/jpeg' }));
    pdfStudioState.img2pdf.items = [];
    pdfStudioState.img2pdf.page = 1;
    pdfStudioState.activeTool = 'img2pdf';
    window.pdfImgAddFiles(files);
  };

  // ===================================================================
  // 3. PENGGABUNG PDF (PDF MERGER — LOSSLESS & UNLIMITED)
  // ===================================================================
  window.pdfMergeAddFiles = async function (fileList) {
    const st = pdfStudioState.merge;
    if (!fileList || !fileList.length) return;
    const pdfs = Array.from(fileList).filter(f =>
      (f.type && f.type.includes('pdf')) || /\.pdf$/i.test(f.name || '')
    );
    if (!pdfs.length) return;

    if (st.result && st.result.url) {
      try { URL.revokeObjectURL(st.result.url); } catch (e) {}
      st.result = null;
    }

    for (const file of pdfs) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        st.files.push({
          id: makeUid('mrg'),
          file,
          name: file.name,
          size: file.size,
          pageCount: doc.getPageCount(),
          rangeStr: '',
          bytes
        });
      } catch (e) {
        console.warn('Skip unreadable PDF:', file.name, e);
      }
    }
    if (window.sfx) sfx.playClick();
    renderPdfStudio();
  };

  window.pdfMergeMove = function (id, dir) {
    const arr = pdfStudioState.merge.files;
    const idx = arr.findIndex(x => x.id === id);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    renderPdfStudio();
  };

  window.pdfMergeRemove = function (id) {
    pdfStudioState.merge.files = pdfStudioState.merge.files.filter(x => x.id !== id);
    renderPdfStudio();
  };

  window.pdfMergeSetRange = function (id, val) {
    const it = pdfStudioState.merge.files.find(x => x.id === id);
    if (it) it.rangeStr = val;
  };

  window.pdfMergeSort = function (dir) {
    const arr = pdfStudioState.merge.files;
    arr.sort((a, b) => dir === 'asc'
      ? a.name.localeCompare(b.name, 'id', { numeric: true })
      : b.name.localeCompare(a.name, 'id', { numeric: true })
    );
    renderPdfStudio();
  };

  window.pdfMergeClear = function () {
    const st = pdfStudioState.merge;
    if (st.result && st.result.url) {
      try { URL.revokeObjectURL(st.result.url); } catch (e) {}
    }
    st.files = [];
    st.result = null;
    renderPdfStudio();
  };

  window.pdfMergeRun = async function () {
    if (typeof window.kodiCanUsePdfTools === 'function' && !window.kodiCanUsePdfTools()) {
      if (typeof window.kodiOpenPaymentForFeature === 'function') window.kodiOpenPaymentForFeature('Gabung Banyak PDF Lossless (Studio PDF Pro)');
      return;
    }
    const st = pdfStudioState.merge;
    if (st.busy || st.files.length < 2) return;
    st.busy = true;
    st.progressPct = 5;
    st.progressText = 'Memulai penggabungan PDF lossless...';
    if (st.result && st.result.url) {
      try { URL.revokeObjectURL(st.result.url); } catch (e) {}
      st.result = null;
    }
    renderPdfStudio();

    try {
      const mergedDoc = await window.PDFLib.PDFDocument.create();
      for (let i = 0; i < st.files.length; i++) {
        const item = st.files[i];
        const srcDoc = await window.PDFLib.PDFDocument.load(item.bytes, { ignoreEncryption: true });
        const indices = parsePageRange(item.rangeStr, srcDoc.getPageCount());
        const copied = await mergedDoc.copyPages(srcDoc, indices);
        copied.forEach(p => mergedDoc.addPage(p));
        st.progressPct = Math.round(((i + 1) / st.files.length) * 90);
        st.progressText = `Menggabungkan berkas ${i + 1} / ${st.files.length}: ${item.name}`;
        await yieldToUI();
      }

      const outBytes = await mergedDoc.save({ useObjectStreams: true });
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const rawName = (st.outputName || 'PDF_Gabungan.pdf').trim();
      const finalName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;

      st.result = {
        url: URL.createObjectURL(blob),
        size: blob.size,
        pages: mergedDoc.getPageCount(),
        name: finalName
      };
      st.progressPct = 100;
      st.progressText = `Berhasil menggabungkan ${st.files.length} berkas (${st.result.pages} halaman)!`;
      if (window.sfx) sfx.playSuccess();
    } catch (err) {
      console.error('Merge PDF error:', err);
      st.progressText = `Gagal menggabungkan PDF: ${err.message || err}`;
    } finally {
      st.busy = false;
      renderPdfStudio();
    }
  };

  // ===================================================================
  // 4. PENGEDIT PDF REALTIME (LIVE INTERACTIVE CANVAS EDITOR!)
  // ===================================================================
  let editorInteraction = {
    mode: null, // 'draw' | 'box' | 'drag'
    ann: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0
  };

  window.pdfEditLoadFile = async function (fileList) {
    const file = fileList && fileList[0];
    if (!file) return;
    const ed = pdfStudioState.edit;
    ed.busy = true;
    ed.statusMsg = `Membuka ${file.name}...`;
    if (ed.result && ed.result.url) {
      try { URL.revokeObjectURL(ed.result.url); } catch (e) {}
      ed.result = null;
    }
    renderPdfStudio();

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const libDoc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      const jsDoc = await window.pdfjsLib.getDocument(getPdfJsParams(bytes)).promise;

      const pages = [];
      for (let i = 0; i < libDoc.getPageCount(); i++) {
        const p = libDoc.getPage(i);
        const { width, height } = p.getSize();
        pages.push({
          id: makeUid('pg'),
          origIndex: i,
          rotation: 0,
          widthPt: width,
          heightPt: height,
          annotations: []
        });
      }

      ed.loaded = true;
      ed.fileName = file.name;
      ed.origBytes = bytes;
      ed.pdfJsDoc = jsDoc;
      ed.pages = pages;
      ed.currentPageIdx = 0;
      ed.selectedAnnId = null;
      ed.zoom = 1.0;
      ed.statusMsg = `Siap diedit! (${pages.length} halaman dimuat)`;
      if (window.sfx) sfx.playSuccess();
    } catch (err) {
      console.error('Edit PDF load error:', err);
      ed.statusMsg = `Gagal membuka PDF: ${err.message || err}`;
    } finally {
      ed.busy = false;
      renderPdfStudio();
    }
  };

  window.pdfEditCreateBlank = async function () {
    const ed = pdfStudioState.edit;
    if (!window.PDFLib) return;
    const doc = await window.PDFLib.PDFDocument.create();
    doc.addPage([595.28, 841.89]);
    const bytes = await doc.save();
    const file = new File([bytes], 'Dokumen_Baru_Kosong.pdf', { type: 'application/pdf' });
    window.pdfEditLoadFile([file]);
  };

  window.pdfEditSetTool = function (tool) {
    if (window.sfx) sfx.playClick();
    pdfStudioState.edit.tool = tool;
    if (tool !== 'select') pdfStudioState.edit.selectedAnnId = null;
    renderPdfStudio();
  };

  window.pdfEditSetProp = function (key, val) {
    const ed = pdfStudioState.edit;
    ed[key] = (key === 'fontSize' || key === 'strokeWidth') ? Number(val) : val;
    if (key === 'textDraft' && ed.selectedAnnId) {
      const pg = ed.pages[ed.currentPageIdx];
      const ann = pg && pg.annotations.find(a => a.id === ed.selectedAnnId);
      if (ann && ann.type === 'text') {
        ann.text = val;
        drawEditorAnnotationsOnly();
      }
    }
  };

  window.pdfEditPickStampImage = function (fileList) {
    const file = fileList && fileList[0];
    if (!file || !isImageFile(file)) return;
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        const ed = pdfStudioState.edit;
        ed.pendingImageDataUrl = reader.result;
        ed.pendingImageRatio = (im.naturalWidth || 1) / (im.naturalHeight || 1);
        ed.tool = 'image';
        // Immediately drop onto center of current page for instant gratification!
        const pg = ed.pages[ed.currentPageIdx];
        if (pg) {
          const wNorm = 0.28;
          const pageAspect = (pg.widthPt || 595) / (pg.heightPt || 842);
          const hNorm = Math.min(0.45, (wNorm * pageAspect) / ed.pendingImageRatio);
          const ann = {
            id: makeUid('ann'),
            type: 'image',
            x: 0.36,
            y: 0.36,
            w: wNorm,
            h: hNorm,
            dataUrl: reader.result
          };
          pg.annotations.push(ann);
          ed.selectedAnnId = ann.id;
          ed.tool = 'select';
          ed.statusMsg = '🖼️ Gambar/Stempel disisipkan! Geser langsung di halaman untuk mengatur posisi.';
        }
        renderPdfStudio();
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  window.pdfEditSelectPage = function (idx) {
    const ed = pdfStudioState.edit;
    if (idx < 0 || idx >= ed.pages.length) return;
    ed.currentPageIdx = idx;
    ed.selectedAnnId = null;
    renderPdfStudio();
  };

  window.pdfEditZoom = function (delta) {
    const ed = pdfStudioState.edit;
    ed.zoom = Math.max(0.6, Math.min(1.8, Math.round((ed.zoom + delta) * 100) / 100));
    renderPdfStudio();
  };

  window.pdfEditPageAction = function (action) {
    const ed = pdfStudioState.edit;
    if (!ed.pages.length) return;
    const idx = ed.currentPageIdx;
    const pg = ed.pages[idx];
    if (!pg) return;
    if (window.sfx) sfx.playClick();

    if (action === 'rotate') {
      pg.rotation = (pg.rotation + 90) % 360;
      ed.statusMsg = `Halaman ${idx + 1} diputar menjadi ${pg.rotation}°.`;
    } else if (action === 'move-left' && idx > 0) {
      [ed.pages[idx - 1], ed.pages[idx]] = [ed.pages[idx], ed.pages[idx - 1]];
      ed.currentPageIdx = idx - 1;
    } else if (action === 'move-right' && idx < ed.pages.length - 1) {
      [ed.pages[idx + 1], ed.pages[idx]] = [ed.pages[idx], ed.pages[idx + 1]];
      ed.currentPageIdx = idx + 1;
    } else if (action === 'duplicate') {
      const clone = {
        ...pg,
        id: makeUid('pg'),
        annotations: JSON.parse(JSON.stringify(pg.annotations))
      };
      ed.pages.splice(idx + 1, 0, clone);
      ed.currentPageIdx = idx + 1;
      ed.statusMsg = `Halaman ${idx + 1} berhasil diduplikat.`;
    } else if (action === 'add-blank') {
      ed.pages.splice(idx + 1, 0, {
        id: makeUid('pg'),
        origIndex: -1,
        rotation: 0,
        widthPt: pg.widthPt || 595.28,
        heightPt: pg.heightPt || 841.89,
        annotations: []
      });
      ed.currentPageIdx = idx + 1;
      ed.statusMsg = 'Halaman kosong baru ditambahkan!';
    } else if (action === 'delete') {
      if (ed.pages.length <= 1) {
        ed.statusMsg = 'Minimal harus tersisa 1 halaman.';
      } else {
        ed.pages.splice(idx, 1);
        ed.currentPageIdx = Math.max(0, Math.min(idx, ed.pages.length - 1));
        ed.statusMsg = 'Halaman berhasil dihapus.';
      }
    }
    ed.selectedAnnId = null;
    renderPdfStudio();
  };

  window.pdfEditUndo = function () {
    const ed = pdfStudioState.edit;
    const pg = ed.pages[ed.currentPageIdx];
    if (!pg || !pg.annotations.length) return;
    pg.annotations.pop();
    ed.selectedAnnId = null;
    drawEditorAnnotationsOnly();
    const cnt = document.getElementById('pdf-edit-ann-count');
    if (cnt) cnt.textContent = `${pg.annotations.length} anotasi`;
  };

  window.pdfEditDeleteSelected = function () {
    const ed = pdfStudioState.edit;
    const pg = ed.pages[ed.currentPageIdx];
    if (!pg || !ed.selectedAnnId) return;
    pg.annotations = pg.annotations.filter(a => a.id !== ed.selectedAnnId);
    ed.selectedAnnId = null;
    drawEditorAnnotationsOnly();
    renderPdfStudio();
  };

  window.pdfEditScaleSelected = function (factor) {
    const ed = pdfStudioState.edit;
    const pg = ed.pages[ed.currentPageIdx];
    if (!pg || !ed.selectedAnnId) return;
    const ann = pg.annotations.find(a => a.id === ed.selectedAnnId);
    if (!ann) return;
    if (ann.type === 'text') {
      ann.fontSize = Math.max(8, Math.min(72, Math.round((ann.fontSize || 18) * factor)));
    } else if (ann.w && ann.h) {
      ann.w = Math.max(0.04, Math.min(0.95, ann.w * factor));
      ann.h = Math.max(0.03, Math.min(0.95, ann.h * factor));
    }
    drawEditorAnnotationsOnly();
  };

  // Image cache for overlay preview
  const overlayImgCache = {};
  function getCachedImage(dataUrl) {
    if (!overlayImgCache[dataUrl]) {
      const im = new Image();
      im.onload = () => drawEditorAnnotationsOnly();
      im.src = dataUrl;
      overlayImgCache[dataUrl] = im;
    }
    return overlayImgCache[dataUrl];
  }

  let activeEditorRenderTask = null;
  let editorRenderSeq = 0;

  async function renderEditorCanvasAndOverlay() {
    const ed = pdfStudioState.edit;
    if (!ed.loaded || pdfStudioState.activeTool !== 'edit') return;
    const pg = ed.pages[ed.currentPageIdx];
    const pdfCanvas = document.getElementById('pdf-edit-base-canvas');
    const annCanvas = document.getElementById('pdf-edit-ann-canvas');
    if (!pg || !pdfCanvas || !annCanvas) return;

    const mySeq = ++editorRenderSeq;
    if (activeEditorRenderTask) {
      try { activeEditorRenderTask.cancel(); } catch (e) {}
      activeEditorRenderTask = null;
    }

    const baseWidth = Math.round(680 * ed.zoom);
    let drawW = baseWidth;
    let drawH = Math.round(baseWidth * ((pg.heightPt || 842) / (pg.widthPt || 595)));

    if (pg.origIndex >= 0 && ed.pdfJsDoc) {
      const jsPage = await ed.pdfJsDoc.getPage(pg.origIndex + 1);
      if (mySeq !== editorRenderSeq) return;
      const vp1 = jsPage.getViewport({ scale: 1, rotation: pg.rotation });
      const scale = baseWidth / vp1.width;
      const vp = jsPage.getViewport({ scale, rotation: pg.rotation });
      drawW = Math.round(vp.width);
      drawH = Math.round(vp.height);

      pdfCanvas.width = drawW;
      pdfCanvas.height = drawH;
      const ctx = pdfCanvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, drawW, drawH);
      const task = jsPage.render({ canvasContext: ctx, viewport: vp });
      activeEditorRenderTask = task;
      try {
        await task.promise;
      } catch (err) {
        if (err && err.name === 'RenderingCancelledException') return;
        throw err;
      } finally {
        if (activeEditorRenderTask === task) activeEditorRenderTask = null;
      }
      if (mySeq !== editorRenderSeq) return;
    } else {
      const swap = pg.rotation === 90 || pg.rotation === 270;
      const ratio = swap ? (pg.widthPt / pg.heightPt) : (pg.heightPt / pg.widthPt);
      drawH = Math.round(drawW * ratio);
      pdfCanvas.width = drawW;
      pdfCanvas.height = drawH;
      const ctx = pdfCanvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, drawW, drawH);
    }

    annCanvas.width = drawW;
    annCanvas.height = drawH;
    bindEditorPointerEvents(annCanvas);
    drawEditorAnnotationsOnly();
  }

  function drawEditorAnnotationsOnly() {
    const ed = pdfStudioState.edit;
    const pg = ed.pages[ed.currentPageIdx];
    const annCanvas = document.getElementById('pdf-edit-ann-canvas');
    if (!pg || !annCanvas) return;

    const w = annCanvas.width;
    const h = annCanvas.height;
    const ctx = annCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    for (const ann of pg.annotations) {
      ctx.save();
      if (ann.type === 'text') {
        const pxSize = Math.max(10, (ann.fontSize || 18) * (w / (pg.widthPt || 595)));
        ctx.font = `700 ${pxSize}px Helvetica, Arial, sans-serif`;
        ctx.fillStyle = ann.color || '#dc2626';
        ctx.textBaseline = 'top';
        ctx.fillText(ann.text || '', ann.x * w, ann.y * h);
        const tw = ctx.measureText(ann.text || '').width;
        ann._bounds = { x: ann.x, y: ann.y, w: Math.max(0.06, tw / w), h: Math.max(0.03, (pxSize * 1.25) / h) };
      } else if (ann.type === 'highlight') {
        ctx.fillStyle = ann.color || '#facc15';
        ctx.globalAlpha = 0.42;
        ctx.fillRect(ann.x * w, ann.y * h, ann.w * w, ann.h * h);
        ann._bounds = { x: ann.x, y: ann.y, w: ann.w, h: ann.h };
      } else if (ann.type === 'whiteout') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ann.x * w, ann.y * h, ann.w * w, ann.h * h);
        ctx.strokeStyle = 'rgba(148,163,184,0.6)';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(ann.x * w, ann.y * h, ann.w * w, ann.h * h);
        ann._bounds = { x: ann.x, y: ann.y, w: ann.w, h: ann.h };
      } else if (ann.type === 'rect') {
        ctx.strokeStyle = ann.color || '#dc2626';
        ctx.lineWidth = Math.max(2, (ann.strokeWidth || 3) * (w / 680));
        ctx.strokeRect(ann.x * w, ann.y * h, ann.w * w, ann.h * h);
        ann._bounds = { x: ann.x, y: ann.y, w: ann.w, h: ann.h };
      } else if (ann.type === 'draw' && ann.points && ann.points.length > 1) {
        ctx.strokeStyle = ann.color || '#1e293b';
        ctx.lineWidth = Math.max(1.5, (ann.strokeWidth || 3) * (w / 680));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ann.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x * w, pt.y * h);
          else ctx.lineTo(pt.x * w, pt.y * h);
        });
        ctx.stroke();
        const xs = ann.points.map(p => p.x);
        const ys = ann.points.map(p => p.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        ann._bounds = { x: minX, y: minY, w: Math.max(0.03, maxX - minX), h: Math.max(0.03, maxY - minY) };
      } else if (ann.type === 'image' && ann.dataUrl) {
        const im = getCachedImage(ann.dataUrl);
        if (im.complete && im.naturalWidth) {
          ctx.drawImage(im, ann.x * w, ann.y * h, ann.w * w, ann.h * h);
        }
        ann._bounds = { x: ann.x, y: ann.y, w: ann.w, h: ann.h };
      }

      // Draw selection highlight box
      if (ann.id === ed.selectedAnnId && ann._bounds) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        ctx.strokeRect(
          ann._bounds.x * w - 4,
          ann._bounds.y * h - 4,
          ann._bounds.w * w + 8,
          ann._bounds.h * h + 8
        );
      }
      ctx.restore();
    }
  }

  function bindEditorPointerEvents(canvas) {
    if (canvas._pdfBound) return;
    canvas._pdfBound = true;

    const getNormCoords = (ev) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height))
      };
    };

    canvas.addEventListener('pointerdown', (ev) => {
      const ed = pdfStudioState.edit;
      const pg = ed.pages[ed.currentPageIdx];
      if (!pg) return;
      canvas.setPointerCapture(ev.pointerId);
      const { x, y } = getNormCoords(ev);

      if (ed.tool === 'select') {
        // Hit-test topmost annotation
        let hit = null;
        for (let i = pg.annotations.length - 1; i >= 0; i--) {
          const a = pg.annotations[i];
          const b = a._bounds;
          if (b && x >= b.x - 0.015 && x <= b.x + b.w + 0.015 && y >= b.y - 0.015 && y <= b.y + b.h + 0.015) {
            hit = a;
            break;
          }
        }
        ed.selectedAnnId = hit ? hit.id : null;
        if (hit) {
          editorInteraction = {
            mode: 'drag',
            ann: hit,
            startX: x,
            startY: y,
            origX: hit.x || 0,
            origY: hit.y || 0,
            origPoints: hit.points ? hit.points.map(p => ({ ...p })) : null
          };
        } else {
          editorInteraction = { mode: null, ann: null };
        }
        drawEditorAnnotationsOnly();
        return;
      }

      if (ed.tool === 'text') {
        const txt = (ed.textDraft || 'Teks Baru').trim() || 'Teks Baru';
        const ann = {
          id: makeUid('ann'),
          type: 'text',
          x,
          y,
          text: txt,
          fontSize: ed.fontSize || 18,
          color: ed.color || '#dc2626'
        };
        pg.annotations.push(ann);
        ed.selectedAnnId = ann.id;
        editorInteraction = { mode: 'drag', ann, startX: x, startY: y, origX: x, origY: y };
        drawEditorAnnotationsOnly();
        const cnt = document.getElementById('pdf-edit-ann-count');
        if (cnt) cnt.textContent = `${pg.annotations.length} anotasi`;
        return;
      }

      if (ed.tool === 'draw') {
        const ann = {
          id: makeUid('ann'),
          type: 'draw',
          color: ed.color || '#1e293b',
          strokeWidth: ed.strokeWidth || 3,
          points: [{ x, y }]
        };
        pg.annotations.push(ann);
        ed.selectedAnnId = ann.id;
        editorInteraction = { mode: 'draw', ann };
        drawEditorAnnotationsOnly();
        return;
      }

      if (ed.tool === 'highlight' || ed.tool === 'whiteout' || ed.tool === 'rect') {
        const ann = {
          id: makeUid('ann'),
          type: ed.tool,
          x,
          y,
          w: 0.01,
          h: 0.01,
          color: ed.tool === 'highlight' ? (ed.highlightColor || '#facc15') : (ed.color || '#dc2626'),
          strokeWidth: ed.strokeWidth || 3
        };
        pg.annotations.push(ann);
        ed.selectedAnnId = ann.id;
        editorInteraction = { mode: 'box', ann, startX: x, startY: y };
        drawEditorAnnotationsOnly();
      }
    });

    canvas.addEventListener('pointermove', (ev) => {
      if (!editorInteraction.mode || !editorInteraction.ann) return;
      const { x, y } = getNormCoords(ev);
      const ann = editorInteraction.ann;

      if (editorInteraction.mode === 'draw') {
        ann.points.push({ x, y });
        drawEditorAnnotationsOnly();
      } else if (editorInteraction.mode === 'box') {
        ann.x = Math.min(editorInteraction.startX, x);
        ann.y = Math.min(editorInteraction.startY, y);
        ann.w = Math.max(0.01, Math.abs(x - editorInteraction.startX));
        ann.h = Math.max(0.01, Math.abs(y - editorInteraction.startY));
        drawEditorAnnotationsOnly();
      } else if (editorInteraction.mode === 'drag') {
        const dx = x - editorInteraction.startX;
        const dy = y - editorInteraction.startY;
        if (ann.type === 'draw' && editorInteraction.origPoints) {
          ann.points = editorInteraction.origPoints.map(p => ({ x: p.x + dx, y: p.y + dy }));
        } else {
          ann.x = Math.max(0, Math.min(0.95, editorInteraction.origX + dx));
          ann.y = Math.max(0, Math.min(0.95, editorInteraction.origY + dy));
        }
        drawEditorAnnotationsOnly();
      }
    });

    canvas.addEventListener('pointerup', () => {
      if (editorInteraction.mode) {
        const pg = pdfStudioState.edit.pages[pdfStudioState.edit.currentPageIdx];
        const cnt = document.getElementById('pdf-edit-ann-count');
        if (cnt && pg) cnt.textContent = `${pg.annotations.length} anotasi`;
      }
      editorInteraction = { mode: null, ann: null };
    });
  }

  // Export Edited PDF Permanently with pdf-lib!
  window.pdfEditExportPdf = async function () {
    if (typeof window.kodiCanUsePdfTools === 'function' && !window.kodiCanUsePdfTools()) {
      if (typeof window.kodiOpenPaymentForFeature === 'function') window.kodiOpenPaymentForFeature('Simpan & Ekspor Editor PDF Realtime (Studio PDF Pro)');
      return;
    }
    const ed = pdfStudioState.edit;
    if (ed.busy || !ed.loaded || !ed.pages.length) return;
    ed.busy = true;
    ed.statusMsg = 'Menyimpan seluruh editan ke PDF...';
    if (ed.result && ed.result.url) {
      try { URL.revokeObjectURL(ed.result.url); } catch (e) {}
      ed.result = null;
    }
    renderPdfStudio();

    try {
      const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
      const srcDoc = await PDFDocument.load(ed.origBytes, { ignoreEncryption: true });
      const outDoc = await PDFDocument.create();
      const boldFont = await outDoc.embedFont(StandardFonts.HelveticaBold);

      for (let i = 0; i < ed.pages.length; i++) {
        const pg = ed.pages[i];
        let outPage;
        if (pg.origIndex >= 0) {
          const [copied] = await outDoc.copyPages(srcDoc, [pg.origIndex]);
          outPage = outDoc.addPage(copied);
          if (pg.rotation) {
            const curRot = outPage.getRotation().angle || 0;
            outPage.setRotation(degrees((curRot + pg.rotation) % 360));
          }
        } else {
          outPage = outDoc.addPage([pg.widthPt || 595.28, pg.heightPt || 841.89]);
        }

        if (!pg.annotations.length) continue;

        const { width: pW, height: pH } = outPage.getSize();

        // Render freehand drawings to crisp 2x transparent PNG layer so signatures look 100% smooth!
        const drawAnns = pg.annotations.filter(a => a.type === 'draw' && a.points && a.points.length > 1);
        if (drawAnns.length > 0) {
          const dCanvas = document.createElement('canvas');
          dCanvas.width = Math.round(pW * 2);
          dCanvas.height = Math.round(pH * 2);
          const dCtx = dCanvas.getContext('2d');
          drawAnns.forEach(ann => {
            dCtx.strokeStyle = ann.color || '#1e293b';
            dCtx.lineWidth = (ann.strokeWidth || 3) * (dCanvas.width / 680);
            dCtx.lineCap = 'round';
            dCtx.lineJoin = 'round';
            dCtx.beginPath();
            ann.points.forEach((pt, idx) => {
              if (idx === 0) dCtx.moveTo(pt.x * dCanvas.width, pt.y * dCanvas.height);
              else dCtx.lineTo(pt.x * dCanvas.width, pt.y * dCanvas.height);
            });
            dCtx.stroke();
          });
          const pngBlob = await new Promise(resolve => dCanvas.toBlob(resolve, 'image/png'));
          const pngImg = await outDoc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
          outPage.drawImage(pngImg, { x: 0, y: 0, width: pW, height: pH });
        }

        // Bake rectangles, highlights, whiteouts, text, and stamped images
        for (const ann of pg.annotations) {
          if (ann.type === 'highlight') {
            const c = hexToRgb01(ann.color || '#facc15');
            outPage.drawRectangle({
              x: ann.x * pW,
              y: pH - (ann.y + ann.h) * pH,
              width: ann.w * pW,
              height: ann.h * pH,
              color: rgb(c.r, c.g, c.b),
              opacity: 0.42
            });
          } else if (ann.type === 'whiteout') {
            outPage.drawRectangle({
              x: ann.x * pW,
              y: pH - (ann.y + ann.h) * pH,
              width: ann.w * pW,
              height: ann.h * pH,
              color: rgb(1, 1, 1)
            });
          } else if (ann.type === 'rect') {
            const c = hexToRgb01(ann.color || '#dc2626');
            outPage.drawRectangle({
              x: ann.x * pW,
              y: pH - (ann.y + ann.h) * pH,
              width: ann.w * pW,
              height: ann.h * pH,
              borderColor: rgb(c.r, c.g, c.b),
              borderWidth: Math.max(1.5, ann.strokeWidth || 2.5)
            });
          } else if (ann.type === 'text') {
            const c = hexToRgb01(ann.color || '#dc2626');
            const sz = ann.fontSize || 18;
            // Strip non-WinAnsi emojis cleanly so pdf-lib standard font never throws
            const safeTxt = String(ann.text || '').replace(/[^\x20-\xFF]/g, '');
            outPage.drawText(safeTxt || 'Teks', {
              x: ann.x * pW,
              y: pH - ann.y * pH - sz * 0.9,
              size: sz,
              font: boldFont,
              color: rgb(c.r, c.g, c.b)
            });
          } else if (ann.type === 'image' && ann.dataUrl) {
            const resp = await fetch(ann.dataUrl);
            const imgBytes = new Uint8Array(await resp.arrayBuffer());
            const embedded = ann.dataUrl.includes('image/png')
              ? await outDoc.embedPng(imgBytes)
              : await outDoc.embedJpg(imgBytes);
            outPage.drawImage(embedded, {
              x: ann.x * pW,
              y: pH - (ann.y + ann.h) * pH,
              width: ann.w * pW,
              height: ann.h * pH
            });
          }
        }
      }

      const finalBytes = await outDoc.save({ useObjectStreams: true });
      const blob = new Blob([finalBytes], { type: 'application/pdf' });
      const base = (ed.fileName || 'Dokumen.pdf').replace(/\.pdf$/i, '');
      ed.result = {
        url: URL.createObjectURL(blob),
        size: blob.size,
        name: `${base}_diedit.pdf`
      };
      ed.statusMsg = `✅ PDF berhasil disimpan (${formatBytes(blob.size)})!`;
      if (window.sfx) sfx.playSuccess();
    } catch (err) {
      console.error('Export edited PDF error:', err);
      ed.statusMsg = `Gagal menyimpan PDF: ${err.message || err}`;
    } finally {
      ed.busy = false;
      renderPdfStudio();
    }
  };

  // ===================================================================
  // RENDER VIEWS
  // ===================================================================
  function renderImg2PdfView() {
    const st = pdfStudioState.img2pdf;
    revokeImgThumbs();

    const total = st.items.length;
    const totalBytes = st.items.reduce((s, it) => s + (it.size || 0), 0);
    const totalPages = Math.max(1, Math.ceil(total / IMG_PER_PAGE));
    const curPage = Math.max(1, Math.min(totalPages, st.page));
    const startIdx = (curPage - 1) * IMG_PER_PAGE;
    const slice = st.items.slice(startIdx, startIdx + IMG_PER_PAGE);

    const thumbsHtml = slice.map((it, localIdx) => {
      const globalNum = startIdx + localIdx + 1;
      const thumbUrl = URL.createObjectURL(it.file);
      st.thumbUrls.push(thumbUrl);
      return `
        <div class="pdf-thumb-card">
          <div class="pdf-thumb-num">#${globalNum}</div>
          <div class="pdf-thumb-img-wrap">
            <img src="${thumbUrl}" alt="${escapeHtml(it.name)}" style="transform: rotate(${it.rotation}deg);" loading="lazy" />
          </div>
          <div class="pdf-thumb-name" title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</div>
          <div class="pdf-thumb-meta">${formatBytes(it.size)}${it.rotation ? ` • ${it.rotation}°` : ''}</div>
          <div class="pdf-thumb-actions">
            <button type="button" onclick="pdfImgMove('${it.id}', -1)" title="Geser Kiri">◀</button>
            <button type="button" onclick="pdfImgRotate('${it.id}', 90)" title="Putar 90°">↻</button>
            <button type="button" onclick="pdfImgMove('${it.id}', 1)" title="Geser Kanan">▶</button>
            <button type="button" class="danger" onclick="pdfImgRemove('${it.id}')" title="Hapus">✕</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="pdf-tool-card">
        <div class="pdf-card-head">
          <div>
            <h3>🖼️ Konverter Gambar ke PDF (Kapasitas Hingga 1.000+ Gambar!)</h3>
            <p>Ubah puluhan, ratusan, hingga <strong>1.000+ foto/scan (JPG, PNG, WebP)</strong> menjadi <strong>1 file PDF rapi</strong> dengan mesin <em>Memory-Safe Streaming</em> anti-lemot &amp; anti-crash!</p>
          </div>
          <span class="pdf-capacity-pill">📦 ${total} / 1.000+ Gambar (${formatBytes(totalBytes)})</span>
        </div>

        <!-- DROPZONE & MULTI/FOLDER PICKERS -->
        <div class="pdf-dropzone"
             ondragover="event.preventDefault(); this.classList.add('dragover');"
             ondragleave="this.classList.remove('dragover');"
             ondrop="event.preventDefault(); this.classList.remove('dragover'); pdfImgAddFiles(event.dataTransfer.files);">
          <div class="pdf-dz-icon">📸</div>
          <div class="pdf-dz-title">Tarik &amp; Lepas Hingga 1.000+ Gambar ke Sini</div>
          <div class="pdf-dz-sub">Mendukung JPG, JPEG, PNG, WebP, BMP, GIF — Bisa pilih banyak file atau langsung 1 folder penuh!</div>
          <div class="pdf-dz-btns">
            <label class="pdf-btn primary">
              ➕ Pilih Banyak Gambar
              <input type="file" accept="image/*" multiple style="display:none;" onchange="pdfImgAddFiles(this.files); this.value='';" />
            </label>
            <label class="pdf-btn secondary">
              📁 Pilih 1 Folder Penuh (Cocok 100–1000 Foto!)
              <input type="file" webkitdirectory directory multiple accept="image/*" style="display:none;" onchange="pdfImgAddFiles(this.files); this.value='';" />
            </label>
          </div>
        </div>

        <!-- SETTINGS PANEL -->
        <div class="pdf-settings-grid">
          <div class="pdf-field">
            <label>📄 Ukuran Halaman</label>
            <select onchange="pdfImgUpdateOpt('paperSize', this.value)">
              <option value="a4" ${st.paperSize === 'a4' ? 'selected' : ''}>A4 Standar (210 × 297 mm)</option>
              <option value="f4" ${st.paperSize === 'f4' ? 'selected' : ''}>F4 / Folio (215 × 330 mm)</option>
              <option value="letter" ${st.paperSize === 'letter' ? 'selected' : ''}>Letter (US)</option>
              <option value="fit" ${st.paperSize === 'fit' ? 'selected' : ''}>Sesuai Ukuran Asli Gambar (Fit)</option>
            </select>
          </div>
          <div class="pdf-field">
            <label>🧭 Orientasi</label>
            <select onchange="pdfImgUpdateOpt('orientation', this.value)">
              <option value="auto" ${st.orientation === 'auto' ? 'selected' : ''}>Otomatis (Ikuti Gambar)</option>
              <option value="portrait" ${st.orientation === 'portrait' ? 'selected' : ''}>Portrait (Tegak)</option>
              <option value="landscape" ${st.orientation === 'landscape' ? 'selected' : ''}>Landscape (Mendatar)</option>
            </select>
          </div>
          <div class="pdf-field">
            <label>📏 Margin Tepian</label>
            <select onchange="pdfImgUpdateOpt('marginMm', this.value)">
              <option value="0" ${st.marginMm === 0 ? 'selected' : ''}>Tanpa Margin (Full 0 mm)</option>
              <option value="8" ${st.marginMm === 8 ? 'selected' : ''}>Tipis Rapi (8 mm)</option>
              <option value="15" ${st.marginMm === 15 ? 'selected' : ''}>Standar Dokumen (15 mm)</option>
            </select>
          </div>
          <div class="pdf-field">
            <label>🗜️ Kualitas &amp; Ukuran File</label>
            <select onchange="pdfImgUpdateOpt('preset', this.value)">
              ${Object.entries(IMG_PRESETS).map(([k, p]) => `
                <option value="${k}" ${st.preset === k ? 'selected' : ''}>${p.label}</option>
              `).join('')}
            </select>
          </div>
          <div class="pdf-field wide">
            <label>🏷️ Nama File PDF Output</label>
            <input type="text" value="${escapeHtml(st.outputName)}" oninput="pdfImgUpdateOpt('outputName', this.value)" placeholder="Dokumen_Gambar.pdf" />
          </div>
        </div>

        <!-- ACTION TOOLBAR -->
        ${total > 0 ? `
          <div class="pdf-list-toolbar">
            <div class="pdf-sort-group">
              <span>Urutkan:</span>
              <button type="button" class="pdf-chip-btn" onclick="pdfImgSort('name-asc')">🔤 A–Z (1,2,10)</button>
              <button type="button" class="pdf-chip-btn" onclick="pdfImgSort('name-desc')">🔤 Z–A</button>
              <button type="button" class="pdf-chip-btn" onclick="pdfImgSort('date-asc')">📅 Tanggal</button>
              <button type="button" class="pdf-chip-btn" onclick="pdfImgRotateAll(90)">↻ Putar Semua</button>
              <button type="button" class="pdf-chip-btn danger" onclick="pdfImgClearAll()">🗑️ Hapus Semua</button>
            </div>
            <button type="button" class="pdf-btn launch" onclick="pdfImgConvertToPdf()" ${st.busy ? 'disabled' : ''}>
              🚀 Konversi ${total} Gambar ➔ 1 PDF Sekarang!
            </button>
          </div>
        ` : ''}

        <!-- REALTIME PROGRESS BAR -->
        ${st.busy ? `
          <div class="pdf-progress-box">
            <div class="pdf-prog-top">
              <strong id="pdf-img-prog-text">${escapeHtml(st.progressText)}</strong>
              <button type="button" class="pdf-chip-btn danger" onclick="pdfImgCancelConvert()">⏹️ Batalkan</button>
            </div>
            <div class="pdf-prog-track">
              <div id="pdf-img-prog-fill" class="pdf-prog-fill" style="width: ${st.progressPct}%;"></div>
            </div>
          </div>
        ` : ''}

        <!-- RESULT DOWNLOAD CARD -->
        ${st.result ? `
          <div class="pdf-result-banner">
            <div class="pdf-res-info">
              <div class="pdf-res-title">🎉 PDF Siap Diunduh! (${st.result.pages} Halaman)</div>
              <div class="pdf-res-meta">
                Berkas: <strong>${escapeHtml(st.result.name)}</strong> • Ukuran: <strong>${formatBytes(st.result.size)}</strong> • Waktu: <strong>${st.result.durationSec} detik</strong>
              </div>
            </div>
            <a class="pdf-btn download" href="${st.result.url}" download="${escapeHtml(st.result.name)}">
              ⬇️ Unduh PDF (${formatBytes(st.result.size)})
            </a>
          </div>
        ` : ''}

        <!-- PAGINATED MEMORY-SAFE THUMBNAIL GRID -->
        ${total > 0 ? `
          <div class="pdf-pagination-bar">
            <span>Menampilkan gambar <strong>${startIdx + 1}–${Math.min(total, startIdx + IMG_PER_PAGE)}</strong> dari <strong>${total}</strong> (Paginasi hemat RAM)</span>
            <div class="pdf-page-btns">
              <button type="button" class="pdf-chip-btn" onclick="pdfImgSetPage(${curPage - 1})" ${curPage <= 1 ? 'disabled' : ''}>◀ Prev</button>
              <span class="pdf-page-ind">Hal ${curPage} / ${totalPages}</span>
              <button type="button" class="pdf-chip-btn" onclick="pdfImgSetPage(${curPage + 1})" ${curPage >= totalPages ? 'disabled' : ''}>Next ▶</button>
            </div>
          </div>
          <div class="pdf-thumb-grid">${thumbsHtml}</div>
        ` : ''}
      </div>
    `;
  }

  function renderCompressView() {
    const st = pdfStudioState.compress;
    const totalOrigImg = st.imgResults.reduce((s, r) => s + r.origSize, 0);
    const totalNewImg = st.imgResults.reduce((s, r) => s + r.newSize, 0);
    const totalImgSavedPct = totalOrigImg > 0 ? Math.round(((totalOrigImg - totalNewImg) / totalOrigImg) * 100) : 0;

    return `
      <div class="pdf-tool-card">
        <div class="pdf-card-head">
          <div>
            <h3>🗜️ Kompresor PDF &amp; Gambar Massal (Realtime &amp; Gratis!)</h3>
            <p>Perkecil ukuran file PDF atau ratusan gambar secara instan — cocok untuk syarat unggah berkas CPNS, SSCASN, lamaran kerja, &amp; email!</p>
          </div>
          <div class="pdf-submode-pills">
            <button type="button" class="pdf-chip-btn ${st.mode === 'pdf' ? 'active' : ''}" onclick="pdfCompSetMode('pdf')">📄 Kompres PDF</button>
            <button type="button" class="pdf-chip-btn ${st.mode === 'images' ? 'active' : ''}" onclick="pdfCompSetMode('images')">🖼️ Kompres Gambar Massal</button>
          </div>
        </div>

        ${st.mode === 'pdf' ? `
          <div class="pdf-dropzone"
               ondragover="event.preventDefault(); this.classList.add('dragover');"
               ondragleave="this.classList.remove('dragover');"
               ondrop="event.preventDefault(); this.classList.remove('dragover'); pdfCompLoadPdf(event.dataTransfer.files);">
            <div class="pdf-dz-icon">📄</div>
            <div class="pdf-dz-title">${st.pdfFile ? escapeHtml(st.pdfName) : 'Pilih atau Tarik File PDF yang Ingin Dikompres'}</div>
            <div class="pdf-dz-sub">
              ${st.pdfFile
                ? `Ukuran Asli: <strong>${formatBytes(st.pdfSize)}</strong> • Jumlah Halaman: <strong>${st.pdfPages || '?'} halaman</strong>`
                : 'Semua proses berlangsung 100% lokal di perangkatmu tanpa batas ukuran &amp; tanpa watermark!'}
            </div>
            <div class="pdf-dz-btns">
              <label class="pdf-btn primary">
                📂 ${st.pdfFile ? 'Ganti File PDF' : 'Pilih File PDF'}
                <input type="file" accept="application/pdf,.pdf" style="display:none;" onchange="pdfCompLoadPdf(this.files); this.value='';" />
              </label>
            </div>
          </div>

          <div class="pdf-preset-row">
            <button type="button" class="pdf-preset-card ${st.preset === 'hd' ? 'active' : ''}" onclick="pdfCompSetPreset('hd')">
              <strong>🟢 Ringan / Tajam</strong>
              <small>150 DPI • Kualitas 80%</small>
            </button>
            <button type="button" class="pdf-preset-card ${st.preset === 'balanced' ? 'active' : ''}" onclick="pdfCompSetPreset('balanced')">
              <strong>🟡 Seimbang (Rekomendasi)</strong>
              <small>115 DPI • Kualitas 65%</small>
            </button>
            <button type="button" class="pdf-preset-card ${st.preset === 'extreme' ? 'active' : ''}" onclick="pdfCompSetPreset('extreme')">
              <strong>🔴 Ekstrem / Super Kecil</strong>
              <small>85 DPI • Kualitas 45% (Ideal SSCASN)</small>
            </button>
          </div>

          <div class="pdf-sliders-row">
            <div class="pdf-slider-box">
              <div class="pdf-slider-head"><span>Resolusi (DPI):</span><strong id="pdf-comp-lbl-dpi">${st.dpi} DPI</strong></div>
              <input type="range" min="60" max="200" step="5" value="${st.dpi}" oninput="pdfCompSetSlider('dpi', this.value)" />
            </div>
            <div class="pdf-slider-box">
              <div class="pdf-slider-head"><span>Kualitas Gambar:</span><strong id="pdf-comp-lbl-quality">${st.quality}%</strong></div>
              <input type="range" min="20" max="95" step="5" value="${st.quality}" oninput="pdfCompSetSlider('quality', this.value)" />
            </div>
          </div>

          <div class="pdf-center-action">
            <button type="button" class="pdf-btn launch" onclick="pdfCompRunPdf()" ${(!st.pdfFile || st.busy) ? 'disabled' : ''}>
              🗜️ Kompres PDF Sekarang!
            </button>
          </div>

          ${st.busy ? `
            <div class="pdf-progress-box">
              <div class="pdf-prog-top">
                <strong id="pdf-comp-prog-text">${escapeHtml(st.progressText)}</strong>
                <button type="button" class="pdf-chip-btn danger" onclick="pdfCompCancel()">⏹️ Batalkan</button>
              </div>
              <div class="pdf-prog-track"><div id="pdf-comp-prog-fill" class="pdf-prog-fill" style="width: ${st.progressPct}%;"></div></div>
            </div>
          ` : ''}

          ${st.result ? `
            <div class="pdf-result-banner">
              <div class="pdf-res-info">
                <div class="pdf-res-title">
                  🎉 Kompresi Selesai! ${formatBytes(st.result.origSize)} ➔ ${formatBytes(st.result.size)}
                  <span class="pdf-save-badge">${st.result.savedPct >= 0 ? `Hemat ${st.result.savedPct}%` : 'Sudah Optimal'}</span>
                </div>
                <div class="pdf-res-meta">${escapeHtml(st.result.note)} • ${st.result.pages} Halaman</div>
              </div>
              <a class="pdf-btn download" href="${st.result.url}" download="${escapeHtml(st.result.name)}">
                ⬇️ Unduh PDF (${formatBytes(st.result.size)})
              </a>
            </div>
          ` : ''}
        ` : `
          <!-- BATCH IMAGE COMPRESSOR -->
          <div class="pdf-dropzone"
               ondragover="event.preventDefault(); this.classList.add('dragover');"
               ondragleave="this.classList.remove('dragover');"
               ondrop="event.preventDefault(); this.classList.remove('dragover'); pdfCompLoadImages(event.dataTransfer.files);">
            <div class="pdf-dz-icon">🖼️</div>
            <div class="pdf-dz-title">Kompres Massal Hingga 1.000 Gambar Sekaligus</div>
            <div class="pdf-dz-sub">${st.imgFiles.length > 0 ? `Terpilih <strong>${st.imgFiles.length} gambar</strong> siap dikompres!` : 'Pilih banyak gambar atau 1 folder untuk diperkecil ukurannya secara instan.'}</div>
            <div class="pdf-dz-btns">
              <label class="pdf-btn primary">
                ➕ Pilih Gambar
                <input type="file" accept="image/*" multiple style="display:none;" onchange="pdfCompLoadImages(this.files); this.value='';" />
              </label>
              ${st.imgFiles.length > 0 ? `<button type="button" class="pdf-btn secondary" onclick="pdfCompClearImages()">🗑️ Reset</button>` : ''}
            </div>
          </div>

          <div class="pdf-sliders-row">
            <div class="pdf-slider-box">
              <div class="pdf-slider-head"><span>Kualitas Kompresi:</span><strong id="pdf-comp-img-lbl-imgQuality">${st.imgQuality}%</strong></div>
              <input type="range" min="20" max="95" step="5" value="${st.imgQuality}" oninput="pdfCompUpdateImgOpt('imgQuality', this.value)" />
            </div>
            <div class="pdf-slider-box">
              <div class="pdf-slider-head"><span>Dimensi Maksimal:</span><strong id="pdf-comp-img-lbl-imgMaxDim">${st.imgMaxDim}px</strong></div>
              <input type="range" min="600" max="2400" step="200" value="${st.imgMaxDim}" oninput="pdfCompUpdateImgOpt('imgMaxDim', this.value)" />
            </div>
            <div class="pdf-field">
              <label>Format Output</label>
              <select onchange="pdfCompUpdateImgOpt('imgFormat', this.value)">
                <option value="image/jpeg" ${st.imgFormat === 'image/jpeg' ? 'selected' : ''}>JPEG (.jpg — Kompatibel Semua)</option>
                <option value="image/webp" ${st.imgFormat === 'image/webp' ? 'selected' : ''}>WebP (.webp — Paling Kecil)</option>
              </select>
            </div>
          </div>

          <div class="pdf-center-action">
            <button type="button" class="pdf-btn launch" onclick="pdfCompRunImages()" ${(!st.imgFiles.length || st.imgBusy) ? 'disabled' : ''}>
              🗜️ Kompres ${st.imgFiles.length} Gambar Sekarang!
            </button>
          </div>

          ${st.imgBusy ? `
            <div class="pdf-progress-box">
              <strong id="pdf-comp-img-prog-text">${escapeHtml(st.imgProgressText)}</strong>
              <div class="pdf-prog-track"><div id="pdf-comp-img-prog-fill" class="pdf-prog-fill" style="width: ${st.imgProgressPct}%;"></div></div>
            </div>
          ` : ''}

          ${st.imgResults.length > 0 ? `
            <div class="pdf-result-banner">
              <div class="pdf-res-info">
                <div class="pdf-res-title">
                  🎉 ${st.imgResults.length} Gambar Terkompres! ${formatBytes(totalOrigImg)} ➔ ${formatBytes(totalNewImg)}
                  <span class="pdf-save-badge">Hemat ${Math.max(0, totalImgSavedPct)}%</span>
                </div>
                <div class="pdf-res-meta">Kamu bisa unduh satuan di bawah atau langsung gabung semuanya jadi 1 PDF!</div>
              </div>
              <button type="button" class="pdf-btn download" onclick="pdfCompSendCompressedToPdf()">
                📄 Gabung Semua Jadi 1 PDF!
              </button>
            </div>
            <div class="pdf-comp-img-list">
              ${st.imgResults.slice(0, 60).map(r => {
                const pct = r.origSize > 0 ? Math.round(((r.origSize - r.newSize) / r.origSize) * 100) : 0;
                return `
                  <div class="pdf-merge-row">
                    <div>
                      <strong>${escapeHtml(r.name)}</strong>
                      <small>${formatBytes(r.origSize)} ➔ <strong>${formatBytes(r.newSize)}</strong> (Hemat ${pct}%)</small>
                    </div>
                    <a class="pdf-chip-btn active" href="${r.url}" download="${escapeHtml(r.name)}">⬇️ Unduh</a>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        `}
      </div>
    `;
  }

  function renderMergeView() {
    const st = pdfStudioState.merge;
    const totalPages = st.files.reduce((s, f) => s + (f.pageCount || 0), 0);

    return `
      <div class="pdf-tool-card">
        <div class="pdf-card-head">
          <div>
            <h3>🔗 Penggabung PDF (Lossless — Tanpa Penurunan Kualitas!)</h3>
            <p>Gabungkan 2, 10, atau puluhan file PDF menjadi 1 berkas utuh. Teks tetap tajam &amp; bisa disalin, lengkap dengan pengaturan <strong>rentang halaman custom</strong>!</p>
          </div>
          <span class="pdf-capacity-pill">📚 ${st.files.length} PDF (${totalPages} Total Halaman)</span>
        </div>

        <div class="pdf-dropzone"
             ondragover="event.preventDefault(); this.classList.add('dragover');"
             ondragleave="this.classList.remove('dragover');"
             ondrop="event.preventDefault(); this.classList.remove('dragover'); pdfMergeAddFiles(event.dataTransfer.files);">
          <div class="pdf-dz-icon">🔗</div>
          <div class="pdf-dz-title">Tarik &amp; Lepas Beberapa File PDF ke Sini</div>
          <div class="pdf-dz-sub">Atur urutan dan pilih halaman tertentu (opsional) sebelum digabungkan!</div>
          <div class="pdf-dz-btns">
            <label class="pdf-btn primary">
              ➕ Tambah File PDF
              <input type="file" accept="application/pdf,.pdf" multiple style="display:none;" onchange="pdfMergeAddFiles(this.files); this.value='';" />
            </label>
          </div>
        </div>

        ${st.files.length > 0 ? `
          <div class="pdf-list-toolbar">
            <div class="pdf-sort-group">
              <button type="button" class="pdf-chip-btn" onclick="pdfMergeSort('asc')">🔤 Urut A–Z</button>
              <button type="button" class="pdf-chip-btn" onclick="pdfMergeSort('desc')">🔤 Urut Z–A</button>
              <button type="button" class="pdf-chip-btn danger" onclick="pdfMergeClear()">🗑️ Hapus Semua</button>
            </div>
            <div class="pdf-merge-out-wrap">
              <input type="text" class="pdf-inline-input" value="${escapeHtml(st.outputName)}" oninput="pdfStudioState.merge.outputName = this.value" placeholder="PDF_Gabungan.pdf" />
              <button type="button" class="pdf-btn launch" onclick="pdfMergeRun()" ${(st.busy || st.files.length < 2) ? 'disabled' : ''}>
                🔗 Gabungkan ${st.files.length} PDF Sekarang!
              </button>
            </div>
          </div>

          <div class="pdf-merge-list">
            ${st.files.map((item, idx) => `
              <div class="pdf-merge-row">
                <div class="pdf-merge-idx">#${idx + 1}</div>
                <div class="pdf-merge-info">
                  <strong>📄 ${escapeHtml(item.name)}</strong>
                  <small>${formatBytes(item.size)} • <strong>${item.pageCount} halaman</strong></small>
                </div>
                <div class="pdf-merge-range">
                  <input type="text" value="${escapeHtml(item.rangeStr)}" oninput="pdfMergeSetRange('${item.id}', this.value)" placeholder="Semua hal (cth: 1-3, 5)" title="Rentang halaman opsional, contoh: 1-3, 5" />
                </div>
                <div class="pdf-merge-acts">
                  <button type="button" class="pdf-chip-btn" onclick="pdfMergeMove('${item.id}', -1)" ${idx === 0 ? 'disabled' : ''}>▲</button>
                  <button type="button" class="pdf-chip-btn" onclick="pdfMergeMove('${item.id}', 1)" ${idx === st.files.length - 1 ? 'disabled' : ''}>▼</button>
                  <button type="button" class="pdf-chip-btn danger" onclick="pdfMergeRemove('${item.id}')">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        ${st.busy ? `
          <div class="pdf-progress-box">
            <strong>${escapeHtml(st.progressText)}</strong>
            <div class="pdf-prog-track"><div class="pdf-prog-fill" style="width: ${st.progressPct}%;"></div></div>
          </div>
        ` : ''}

        ${st.result ? `
          <div class="pdf-result-banner">
            <div class="pdf-res-info">
              <div class="pdf-res-title">🎉 PDF Gabungan Siap! (${st.result.pages} Halaman)</div>
              <div class="pdf-res-meta">Berkas: <strong>${escapeHtml(st.result.name)}</strong> • Ukuran: <strong>${formatBytes(st.result.size)}</strong></div>
            </div>
            <a class="pdf-btn download" href="${st.result.url}" download="${escapeHtml(st.result.name)}">
              ⬇️ Unduh PDF Gabungan (${formatBytes(st.result.size)})
            </a>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderEditView() {
    const ed = pdfStudioState.edit;
    const curPage = ed.pages[ed.currentPageIdx];

    if (!ed.loaded) {
      return `
        <div class="pdf-tool-card">
          <div class="pdf-card-head">
            <div>
              <h3>✏️ Pengedit PDF Realtime &amp; Gratis (Tanpa Watermark!)</h3>
              <p>Tambah teks, tanda tangan digital, stabilo highlight, tutup teks salah (whiteout), sisipkan stempel/gambar, hingga putar/hapus/duplikat halaman secara langsung di layar!</p>
            </div>
          </div>

          <div class="pdf-dropzone"
               ondragover="event.preventDefault(); this.classList.add('dragover');"
               ondragleave="this.classList.remove('dragover');"
               ondrop="event.preventDefault(); this.classList.remove('dragover'); pdfEditLoadFile(event.dataTransfer.files);">
            <div class="pdf-dz-icon">✏️</div>
            <div class="pdf-dz-title">Buka File PDF untuk Diedit Secara Realtime</div>
            <div class="pdf-dz-sub">Edit langsung di atas halaman PDF (kompatibel Mouse &amp; Layar Sentuh HP/Tablet) lalu unduh hasilnya tanpa watermark!</div>
            <div class="pdf-dz-btns">
              <label class="pdf-btn primary">
                📂 Buka File PDF
                <input type="file" accept="application/pdf,.pdf" style="display:none;" onchange="pdfEditLoadFile(this.files); this.value='';" />
              </label>
              <button type="button" class="pdf-btn secondary" onclick="pdfEditCreateBlank()">
                📄 Buat Lembar PDF Kosong Baru
              </button>
            </div>
          </div>
        </div>
      `;
    }

    const tools = [
      { k: 'select',    lbl: '👆 Pilih/Geser' },
      { k: 'text',      lbl: '📝 Teks' },
      { k: 'draw',      lbl: '✍️ Tanda Tangan / Pena' },
      { k: 'highlight', lbl: '🖍️ Stabilo' },
      { k: 'whiteout',  lbl: '⬜ Tutup Teks' },
      { k: 'rect',      lbl: '🟥 Kotak Bingkai' }
    ];

    return `
      <div class="pdf-tool-card pdf-editor-card">
        <!-- TOP HEADER & SAVE -->
        <div class="pdf-edit-header">
          <div class="pdf-edit-file-info">
            <strong>📄 ${escapeHtml(ed.fileName)}</strong>
            <span id="pdf-edit-ann-count" class="pdf-capacity-pill">${curPage ? curPage.annotations.length : 0} anotasi</span>
            ${ed.statusMsg ? `<small class="pdf-edit-status">${escapeHtml(ed.statusMsg)}</small>` : ''}
          </div>
          <div class="pdf-edit-top-acts">
            <label class="pdf-chip-btn">
              📂 Ganti PDF
              <input type="file" accept="application/pdf,.pdf" style="display:none;" onchange="pdfEditLoadFile(this.files); this.value='';" />
            </label>
            <button type="button" class="pdf-btn launch" onclick="pdfEditExportPdf()" ${ed.busy ? 'disabled' : ''}>
              💾 ${ed.busy ? 'Menyimpan...' : 'Simpan & Unduh PDF Hasil Edit'}
            </button>
          </div>
        </div>

        ${ed.result ? `
          <div class="pdf-result-banner compact">
            <div class="pdf-res-info">
              <div class="pdf-res-title">🎉 PDF Hasil Edit Siap! (${formatBytes(ed.result.size)})</div>
            </div>
            <a class="pdf-btn download" href="${ed.result.url}" download="${escapeHtml(ed.result.name)}">
              ⬇️ Unduh ${escapeHtml(ed.result.name)}
            </a>
          </div>
        ` : ''}

        <!-- REALTIME EDITING TOOLBAR -->
        <div class="pdf-edit-toolbar">
          <div class="pdf-tool-pills">
            ${tools.map(t => `
              <button type="button" class="pdf-chip-btn ${ed.tool === t.k ? 'active' : ''}" onclick="pdfEditSetTool('${t.k}')">
                ${t.lbl}
              </button>
            `).join('')}
            <label class="pdf-chip-btn stamp">
              🖼️ Sisip Gambar/Stempel
              <input type="file" accept="image/*" style="display:none;" onchange="pdfEditPickStampImage(this.files); this.value='';" />
            </label>
          </div>

          <div class="pdf-props-row">
            ${ed.tool === 'text' ? `
              <input type="text" class="pdf-inline-input" value="${escapeHtml(ed.textDraft)}" oninput="pdfEditSetProp('textDraft', this.value)" placeholder="Ketik teks lalu klik di PDF..." />
              <label class="pdf-mini-prop">Ukuran:
                <input type="number" min="8" max="64" value="${ed.fontSize}" onchange="pdfEditSetProp('fontSize', this.value)" style="width:56px;" />
              </label>
            ` : ''}

            ${ed.tool === 'highlight' ? `
              <label class="pdf-mini-prop">Warna Stabilo:
                <input type="color" value="${ed.highlightColor}" onchange="pdfEditSetProp('highlightColor', this.value)" />
              </label>
            ` : `
              <label class="pdf-mini-prop">Warna:
                <input type="color" value="${ed.color}" onchange="pdfEditSetProp('color', this.value)" />
              </label>
            `}

            ${(ed.tool === 'draw' || ed.tool === 'rect') ? `
              <label class="pdf-mini-prop">Tebal:
                <input type="range" min="1" max="10" value="${ed.strokeWidth}" onchange="pdfEditSetProp('strokeWidth', this.value)" style="width:74px;" />
              </label>
            ` : ''}

            <button type="button" class="pdf-chip-btn" onclick="pdfEditUndo()" title="Batalkan coretan terakhir">↩️ Undo</button>
            ${ed.selectedAnnId ? `
              <button type="button" class="pdf-chip-btn" onclick="pdfEditScaleSelected(1.18)" title="Perbesar objek terpilih">➕ Besar</button>
              <button type="button" class="pdf-chip-btn" onclick="pdfEditScaleSelected(0.85)" title="Perkecil objek terpilih">➖ Kecil</button>
              <button type="button" class="pdf-chip-btn danger" onclick="pdfEditDeleteSelected()">🗑️ Hapus Objek</button>
            ` : ''}
            <div class="pdf-zoom-group">
              <button type="button" class="pdf-chip-btn" onclick="pdfEditZoom(-0.15)">🔍-</button>
              <span>${Math.round(ed.zoom * 100)}%</span>
              <button type="button" class="pdf-chip-btn" onclick="pdfEditZoom(0.15)">🔍+</button>
            </div>
          </div>
        </div>

        <!-- PAGE MANAGEMENT BAR -->
        <div class="pdf-page-mgmt-bar">
          <span>Halaman aktif: <strong>${ed.currentPageIdx + 1} / ${ed.pages.length}</strong></span>
          <div class="pdf-page-mgmt-acts">
            <button type="button" class="pdf-chip-btn" onclick="pdfEditPageAction('rotate')">↻ Putar 90°</button>
            <button type="button" class="pdf-chip-btn" onclick="pdfEditPageAction('move-left')" ${ed.currentPageIdx === 0 ? 'disabled' : ''}>⬅️ Geser Kiri</button>
            <button type="button" class="pdf-chip-btn" onclick="pdfEditPageAction('move-right')" ${ed.currentPageIdx >= ed.pages.length - 1 ? 'disabled' : ''}>➡️ Geser Kanan</button>
            <button type="button" class="pdf-chip-btn" onclick="pdfEditPageAction('duplicate')">📑 Duplikat</button>
            <button type="button" class="pdf-chip-btn" onclick="pdfEditPageAction('add-blank')">➕ Hal Kosong</button>
            <button type="button" class="pdf-chip-btn danger" onclick="pdfEditPageAction('delete')" ${ed.pages.length <= 1 ? 'disabled' : ''}>🗑️ Hapus Hal</button>
          </div>
        </div>

        <!-- WORKSPACE: PAGE STRIP LEFT + INTERACTIVE CANVAS CENTER -->
        <div class="pdf-editor-workspace">
          <aside class="pdf-editor-pages-sidebar">
            ${ed.pages.map((p, idx) => `
              <button type="button"
                      class="pdf-ed-page-pill ${idx === ed.currentPageIdx ? 'active' : ''}"
                      onclick="pdfEditSelectPage(${idx})">
                <strong>Hal. ${idx + 1}</strong>
                <small>${p.origIndex >= 0 ? `Asli #${p.origIndex + 1}` : 'Kosong'}${p.rotation ? ` • ${p.rotation}°` : ''}${p.annotations.length ? ` • ✏️${p.annotations.length}` : ''}</small>
              </button>
            `).join('')}
          </aside>

          <div class="pdf-editor-stage">
            <div class="pdf-editor-hint">
              ${ed.tool === 'text' ? '💡 Ketik teks di atas lalu <strong>klik langsung di halaman PDF</strong> untuk menaruhnya!'
                : ed.tool === 'draw' ? '✍️ <strong>Tahan &amp; gores langsung</strong> di halaman PDF untuk menulis tanda tangan / coretan!'
                : ed.tool === 'highlight' ? '🖍️ <strong>Tarik kotak</strong> di atas kalimat untuk memberi stabilo transparan!'
                : ed.tool === 'whiteout' ? '⬜ <strong>Tarik kotak putih</strong> di atas teks yang ingin ditutupi!'
                : ed.tool === 'rect' ? '🟥 <strong>Tarik kotak bingkai</strong> pada area yang ingin ditandai!'
                : '👆 Klik objek di halaman PDF untuk <strong>memilih, menggeser, ubah ukuran, atau menghapus</strong>!'}
            </div>
            <div class="pdf-canvas-stack">
              <canvas id="pdf-edit-base-canvas"></canvas>
              <canvas id="pdf-edit-ann-canvas" class="pdf-ann-overlay tool-${ed.tool}"></canvas>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ===================================================================
  // MAIN STUDIO RENDERER
  // ===================================================================
  window.renderPdfStudio = function () {
    const container = document.getElementById('pdf-studio-content-area');
    if (!container) return;

    const active = pdfStudioState.activeTool;
    const tabs = [
      { key: 'img2pdf',  icon: '🖼️', title: 'Gambar ➔ PDF',       sub: 'Hingga 1.000+ Foto' },
      { key: 'compress', icon: '🗜️', title: 'Kompres PDF & Foto', sub: 'Perkecil Ukuran Instan' },
      { key: 'merge',    icon: '🔗', title: 'Gabung PDF',          sub: 'Lossless Tanpa Batas' },
      { key: 'edit',     icon: '✏️', title: 'Edit PDF Realtime',   sub: 'Teks, TTD, Stabilo, Hal' }
    ];

    let toolBody = '';
    if (active === 'compress') toolBody = renderCompressView();
    else if (active === 'merge') toolBody = renderMergeView();
    else if (active === 'edit') toolBody = renderEditView();
    else toolBody = renderImg2PdfView();

    container.innerHTML = `
      <div class="pdf-studio-wrap">
        <!-- HERO HEADER -->
        <div class="pdf-studio-hero">
          <div class="pdf-privacy-pill">🔒 100% GRATIS • TANPA WATERMARK • PRIVASI AMAN (PROSES LOKAL DI BROWSER — FILE TIDAK DIUPLOAD KE SERVER!)</div>
          <h2>📄 Studio PDF &amp; Gambar Super Lengkap (Realtime)</h2>
          <p>Gabung hingga <strong>1.000+ gambar menjadi 1 PDF</strong>, <strong>kompres PDF &amp; foto</strong> secara realtime, <strong>gabungkan banyak PDF lossless</strong>, dan <strong>edit PDF langsung di layar</strong> (teks, tanda tangan, stabilo, whiteout, stempel, atur halaman) — semuanya GRATIS selamanya!</p>

          <div class="pdf-nav-grid">
            ${tabs.map(t => `
              <button type="button"
                      class="pdf-tool-tab ${active === t.key ? 'active' : ''}"
                      onclick="pdfStudioSetTool('${t.key}')">
                <span class="ptt-ico">${t.icon}</span>
                <span class="ptt-txt">
                  <strong>${t.title}</strong>
                  <small>${t.sub}</small>
                </span>
              </button>
            `).join('')}
          </div>
        </div>

        ${toolBody}
      </div>
    `;

    if (active === 'edit' && pdfStudioState.edit.loaded) {
      setTimeout(() => renderEditorCanvasAndOverlay(), 20);
    }
  };

  // Pre-render on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(() => {
        if (typeof window.renderPdfStudio === 'function') window.renderPdfStudio();
      }, 80);
    });
  } else {
    setTimeout(() => {
      if (typeof window.renderPdfStudio === 'function') window.renderPdfStudio();
    }, 80);
  }
})();
