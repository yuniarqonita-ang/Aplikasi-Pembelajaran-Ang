/* ============================================================================
   VIDEO_STUDIO.JS — Studio Video AI & Penghapus Logo Tanpa Batas (v42.0)
   100% Client-Side di Browser (0 Batas Menit • 0 Batas Server • 100% Privat!)
   Fitur:
   1. 🪄 Penghapus Logo/Ikon/Watermark AI (Kuas Arsir & Kotak Multi-Area,
      Rentang Waktu Sepanjang Video/Custom, 3 Mode: AI Inpaint Difusi 8-Arah
      + Harmonic Laplace + Micro-Grain, Smart Clone Tekstur + Lighting Match,
      & Haluskan Adaptif Cepat) + Tahan Bandingkan Sebelum/Sesudah!
   2. 📐 Seimbangkan & Potong (Luruskan Horizon -15°..+15° + Auto-Zoom Anti
      Sudut Hitam + Grid Bantu, Putar 90°, Flip H/V, Rasio 16:9/9:16/1:1/4:5,
      Trim Mulai-Akhir, Kecepatan 0.5x–2.0x)
   3. 🎨 Seimbangkan Warna & Cahaya (Auto AI Balance Histogram + Preset +
      Kecerahan, Kontras, Saturasi, Suhu Hangat/Dingin, Vinyet)
   4. 🔊 Editor & Pengubah Audio (Volume Asli 0–200%/Mute, Ganti atau Gabung
      Audio/Musik Baru MP3/WAV/M4A, Auto-Normalizer Compressor & Equalizer!)
   5. ⚡ Mode Turbo GPU (WebCodecs + MP4Box + Mp4Muxer) — Ekspor MP4 5×–15×
      Lebih Cepat dari Real-Time + Lossless Audio Passthrough / OfflineAudioMix
      + Fallback MediaRecorder Anti-Macet & Auto-Unduh Otomatis!
   ============================================================================ */

(function () {
  'use strict';

  // ==========================================================================
  // 1. GLOBAL STATE
  // ==========================================================================
  const vs = window.videoStudioState = {
    initialized: false,
    activeTool: 'logo', // 'logo' | 'balance' | 'color' | 'audio' | 'export'

    // Media source
    videoFile: null,
    videoUrl: '',
    videoName: '',
    videoSize: 0,
    videoWidth: 1280,
    videoHeight: 720,
    duration: 0,
    currentTime: 0,
    isPlaying: false,
    isDemo: false,

    // Trim & speed
    trimStart: 0,
    trimEnd: 0,
    speed: 1.0,

    // Logo / Watermark Removal Masks
    // Each mask: { id, name, type:'brush'|'box', strokes:[{sizeNorm, pts:[{x,y}]}], box:{x,y,w,h}, startTime:0, endTime:null, enabled:true }
    masks: [],
    drawMode: 'brush', // 'brush' | 'box' | 'none'
    brushSizePx: 26,   // visual brush diameter on display canvas
    inpaintMode: 'ai-inpaint', // 'ai-inpaint' | 'smart-clone' | 'smooth'
    cloneDir: 'auto', // 'auto' | 'top' | 'bottom' | 'left' | 'right'
    featherPx: 4,
    inpaintIterations: 3,
    showOriginalHold: false,
    showMaskOverlay: true,
    showGrid: false,

    // Active pointer drawing state
    isDrawing: false,
    draftStroke: null,
    draftBox: null,

    // Balance & Transform
    tiltDeg: 0,          // -15 to +15 fine horizon leveling
    autoZoomTilt: true,  // auto-scale to avoid black triangles when tilting
    rotate90: 0,         // 0, 90, 180, 270
    flipH: false,
    flipV: false,
    aspectRatio: 'orig', // 'orig' | '16:9' | '9:16' | '1:1' | '4:5'
    fitMode: 'cover',    // 'cover' | 'contain'
    cropEdgePct: 0,      // 0..15% quick edge zoom/crop

    // Color Balance
    colorPreset: 'normal',
    brightness: 100, // 50..150
    contrast: 100,   // 50..150
    saturate: 100,   // 0..200
    warmth: 0,       // -40..+40
    vignette: 0,     // 0..70

    // Audio Editor
    origVolume: 100,    // 0..200%
    origMuted: false,
    musicFile: null,
    musicUrl: '',
    musicName: '',
    musicVolume: 85,    // 0..200%
    musicOffset: 0,     // seconds
    musicReplace: false,// true = mute original & use new audio
    audioNormalize: false,
    eqPreset: 'normal', // 'normal' | 'voice' | 'bass' | 'soft'

    // Text Overlay
    overlayText: '',
    overlayColor: '#ffffff',
    overlayBg: true,
    overlaySize: 34,
    overlayPos: 'bottom', // 'top' | 'center' | 'bottom'

    // Export
    exportRes: 'orig', // 'orig' | '1080' | '720' | '480'
    exportFps: 30,
    exportBitrateMbps: 5.0,
    autoDownload: true,
    isExporting: false,
    cancelExport: false,
    exportProgressPct: 0,
    exportStatusText: '',
    exportEngineUsed: '',
    exportResult: null, // { url, name, size, origSize, savedPct, outDims, mime, durationSec, elapsedSec, engineLabel, speedRatio }

    // Smart Video Compressor (Shrink MB/GB while locking Original Resolution & High Visual Quality!)
    compressPreset: 'balanced', // 'quality' | 'balanced' | 'max' | 'custom'
    compressTargetMb: 25,
    compressKeepRes: true,
    compressHighProfile: true,
    compressAudio96k: true,
    compressCap30Fps: false
  };

  // Persistent hidden DOM media & Web Audio nodes (created once, reused cleanly!)
  let videoEl = null;
  let musicEl = null;
  let audioCtx = null;
  let videoAudioSrc = null;
  let musicAudioSrc = null;
  let origGainNode = null;
  let musicGainNode = null;
  let eqBassNode = null;
  let eqMidNode = null;
  let eqTrebleNode = null;
  let compNode = null;
  let masterGainNode = null;
  let exportAudioDest = null;

  let rafId = null;
  let solverCache = new Map(); // cacheKey -> precomputed mask pixel solver
  let workCanvas = null;
  let workCtx = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = Math.floor(s % 60);
    const ms = Math.floor((s % 1) * 10);
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}.${ms}`;
  }

  function fmtSize(bytes) {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024 * 1024) return (b / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(2) + ' MB';
    if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
    return b + ' B';
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // ==========================================================================
  // 2. WEB AUDIO API GRAPH (LIVE PREVIEW + EXPORT SYNC)
  // ==========================================================================
  function ensureMediaElements() {
    if (!videoEl) {
      videoEl = document.createElement('video');
      videoEl.id = 'vs-hidden-video';
      videoEl.playsInline = true;
      videoEl.setAttribute('playsinline', '');
      videoEl.crossOrigin = 'anonymous';
      videoEl.preload = 'auto';
      videoEl.style.display = 'none';
      document.body.appendChild(videoEl);

      videoEl.addEventListener('loadedmetadata', () => {
        vs.videoWidth = videoEl.videoWidth || 1280;
        vs.videoHeight = videoEl.videoHeight || 720;
        vs.duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
        vs.trimStart = 0;
        vs.trimEnd = vs.duration;
        vs.currentTime = 0;
        solverCache.clear();
        resizePreviewCanvas();
        if (vs.duration > 0) {
          videoEl.currentTime = Math.min(0.05, vs.duration * 0.02);
        }
        renderVideoStudio();
      });

      videoEl.addEventListener('seeked', () => {
        vs.currentTime = videoEl.currentTime || 0;
        if (!vs.isExporting) renderOneFrameToPreview();
        updateTimelineUI();
      });

      videoEl.addEventListener('ended', () => {
        if (!vs.isExporting) {
          vs.isPlaying = false;
          if (musicEl) try { musicEl.pause(); } catch (_) {}
          updatePlayButtonsUI();
        }
      });
    }

    if (!musicEl) {
      musicEl = document.createElement('audio');
      musicEl.id = 'vs-hidden-music';
      musicEl.crossOrigin = 'anonymous';
      musicEl.loop = true;
      musicEl.preload = 'auto';
      musicEl.style.display = 'none';
      document.body.appendChild(musicEl);
    }

    if (!workCanvas) {
      workCanvas = document.createElement('canvas');
      workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
    }
  }

  function ensureAudioGraph() {
    ensureMediaElements();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      audioCtx = new AC();
      origGainNode = audioCtx.createGain();
      musicGainNode = audioCtx.createGain();

      eqBassNode = audioCtx.createBiquadFilter();
      eqBassNode.type = 'lowshelf';
      eqBassNode.frequency.value = 180;

      eqMidNode = audioCtx.createBiquadFilter();
      eqMidNode.type = 'peaking';
      eqMidNode.frequency.value = 1800;
      eqMidNode.Q.value = 1.0;

      eqTrebleNode = audioCtx.createBiquadFilter();
      eqTrebleNode.type = 'highshelf';
      eqTrebleNode.frequency.value = 5500;

      compNode = audioCtx.createDynamicsCompressor();
      compNode.threshold.value = -20;
      compNode.knee.value = 24;
      compNode.ratio.value = 5;
      compNode.attack.value = 0.004;
      compNode.release.value = 0.18;

      masterGainNode = audioCtx.createGain();
      masterGainNode.gain.value = 1.0;

      exportAudioDest = audioCtx.createMediaStreamDestination();

      try {
        videoAudioSrc = audioCtx.createMediaElementSource(videoEl);
        videoAudioSrc.connect(origGainNode);
      } catch (e) {
        console.warn('Video audio source connect note:', e);
      }
      try {
        musicAudioSrc = audioCtx.createMediaElementSource(musicEl);
        musicAudioSrc.connect(musicGainNode);
      } catch (e) {
        console.warn('Music audio source connect note:', e);
      }

      origGainNode.connect(eqBassNode);
      musicGainNode.connect(eqBassNode);
      eqBassNode.connect(eqMidNode);
      eqMidNode.connect(eqTrebleNode);
      eqTrebleNode.connect(compNode);
      compNode.connect(masterGainNode);
      masterGainNode.connect(audioCtx.destination);
      masterGainNode.connect(exportAudioDest);
    }
    applyAudioParams();
    return audioCtx;
  }

  function applyAudioParams() {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const effOrig = (vs.origMuted || (vs.musicReplace && vs.musicUrl)) ? 0 : (vs.origVolume / 100);
    const effMusic = vs.musicUrl ? (vs.musicVolume / 100) : 0;
    if (origGainNode) origGainNode.gain.setTargetAtTime(effOrig, now, 0.02);
    if (musicGainNode) musicGainNode.gain.setTargetAtTime(effMusic, now, 0.02);

    // EQ Presets
    let bass = 0, mid = 0, treble = 0;
    if (vs.eqPreset === 'voice') { bass = -4; mid = 6; treble = 2; }
    else if (vs.eqPreset === 'bass') { bass = 7; mid = 0; treble = 1; }
    else if (vs.eqPreset === 'soft') { bass = 1; mid = 1; treble = -6; }
    if (eqBassNode) eqBassNode.gain.setTargetAtTime(bass, now, 0.02);
    if (eqMidNode) eqMidNode.gain.setTargetAtTime(mid, now, 0.02);
    if (eqTrebleNode) eqTrebleNode.gain.setTargetAtTime(treble, now, 0.02);

    // Auto-leveling compressor
    if (compNode) {
      compNode.threshold.setTargetAtTime(vs.audioNormalize ? -22 : -1, now, 0.02);
      compNode.ratio.setTargetAtTime(vs.audioNormalize ? 6 : 1, now, 0.02);
    }
  }

  // ==========================================================================
  // 3. PRECOMPUTED MULTI-PASS AI LOGO/WATERMARK INPAINTING ENGINE
  //    Runs ONLY on tight mask bounding box -> 60+ FPS even on 1080p HD!
  // ==========================================================================
  function getActiveMasksAtTime(t) {
    return vs.masks.filter(m => {
      if (!m.enabled) return false;
      const st = Number(m.startTime) || 0;
      const et = (m.endTime == null || m.endTime === '') ? Infinity : Number(m.endTime);
      return t >= st - 0.05 && t <= et + 0.05;
    });
  }

  function maskSignature(m, W, H) {
    const base = m.type === 'box'
      ? `b:${m.box.x.toFixed(4)},${m.box.y.toFixed(4)},${m.box.w.toFixed(4)},${m.box.h.toFixed(4)}`
      : `s:${m.strokes.length}:${m.strokes.reduce((a, s) => a + s.pts.length, 0)}:${m.strokes[0]?.sizeNorm?.toFixed(4) || 0}`;
    return `${m.id}|${W}x${H}|${vs.featherPx}|${base}`;
  }

  function buildMaskSolver(m, W, H) {
    const key = maskSignature(m, W, H);
    if (solverCache.has(key)) return solverCache.get(key);

    // 1. Compute tight normalized bounds
    let minX = 1, minY = 1, maxX = 0, maxY = 0, maxR = 0.02;
    if (m.type === 'box' && m.box) {
      minX = Math.min(m.box.x, m.box.x + m.box.w);
      maxX = Math.max(m.box.x, m.box.x + m.box.w);
      minY = Math.min(m.box.y, m.box.y + m.box.h);
      maxY = Math.max(m.box.y, m.box.y + m.box.h);
      maxR = 0.005;
    } else if (m.strokes && m.strokes.length) {
      for (const st of m.strokes) {
        const r = (st.sizeNorm || 0.03) * 0.55;
        if (r > maxR) maxR = r;
        for (const p of st.pts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
      }
    } else {
      return null;
    }

    const feather = clamp(Math.round(vs.featherPx * (W / 640)), 2, 14);
    const pad = Math.max(12, feather + 8);
    const rPx = Math.ceil(maxR * W);
    const bx = clamp(Math.floor(minX * W) - rPx - pad, 0, W - 2);
    const by = clamp(Math.floor(minY * H) - rPx - pad, 0, H - 2);
    const bx2 = clamp(Math.ceil(maxX * W) + rPx + pad, bx + 2, W);
    const by2 = clamp(Math.ceil(maxY * H) + rPx + pad, by + 2, H);
    const bw = bx2 - bx;
    const bh = by2 - by;
    if (bw < 4 || bh < 4) return null;

    // 2. Rasterize mask onto local tight offscreen canvas
    const mc = document.createElement('canvas');
    mc.width = bw;
    mc.height = bh;
    const mctx = mc.getContext('2d', { willReadFrequently: true });
    mctx.fillStyle = '#ffffff';
    mctx.strokeStyle = '#ffffff';
    mctx.lineCap = 'round';
    mctx.lineJoin = 'round';

    if (m.type === 'box' && m.box) {
      const rx = Math.round(Math.min(m.box.x, m.box.x + m.box.w) * W) - bx;
      const ry = Math.round(Math.min(m.box.y, m.box.y + m.box.h) * H) - by;
      const rw = Math.max(2, Math.round(Math.abs(m.box.w) * W));
      const rh = Math.max(2, Math.round(Math.abs(m.box.h) * H));
      mctx.fillRect(rx, ry, rw, rh);
    } else {
      for (const st of m.strokes) {
        const lw = Math.max(4, (st.sizeNorm || 0.03) * W);
        mctx.lineWidth = lw;
        if (st.pts.length === 1) {
          mctx.beginPath();
          mctx.arc(st.pts[0].x * W - bx, st.pts[0].y * H - by, lw / 2, 0, Math.PI * 2);
          mctx.fill();
        } else {
          mctx.beginPath();
          mctx.moveTo(st.pts[0].x * W - bx, st.pts[0].y * H - by);
          for (let i = 1; i < st.pts.length; i++) {
            mctx.lineTo(st.pts[i].x * W - bx, st.pts[i].y * H - by);
          }
          mctx.stroke();
        }
      }
    }

    const raw = mctx.getImageData(0, 0, bw, bh).data;
    const N = bw * bh;
    const maskBin = new Uint8Array(N); // 1 = masked interior, 0 = clean outside
    const insideIdxList = [];
    let sumX = 0, sumY = 0;

    for (let i = 0; i < N; i++) {
      if (raw[i * 4 + 3] > 80) {
        maskBin[i] = 1;
        insideIdxList.push(i);
        sumX += (i % bw);
        sumY += Math.floor(i / bw);
      }
    }
    if (insideIdxList.length === 0) return null;

    // 3. Dilate slightly for outer clean reference ring (2-5px outside mask) & inward feather alpha
    const distIn = new Int16Array(N);
    distIn.fill(-1);
    const queue = new Int32Array(N);
    let qHead = 0, qTail = 0;
    const borderRing = []; // clean pixels adjacent to mask (for lighting/grain stats)

    for (let y = 0; y < bh; y++) {
      const row = y * bw;
      for (let x = 0; x < bw; x++) {
        const idx = row + x;
        if (maskBin[idx] === 0) {
          distIn[idx] = 0;
          queue[qTail++] = idx;
          // Check if touches mask
          if ((x > 0 && maskBin[idx - 1]) || (x < bw - 1 && maskBin[idx + 1]) ||
              (y > 0 && maskBin[idx - bw]) || (y < bh - 1 && maskBin[idx + bw])) {
            borderRing.push(idx);
          }
        }
      }
    }

    // BFS inward distance for feathering + outer-to-inner ordering!
    const orderedInside = [];
    const dirs4 = [-1, 1, -bw, bw];
    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % bw;
      const cy = (cur - cx) / bw;
      const cd = distIn[cur];
      for (let d = 0; d < 4; d++) {
        const nx = cx + (d === 0 ? -1 : d === 1 ? 1 : 0);
        const ny = cy + (d === 2 ? -1 : d === 3 ? 1 : 0);
        if (nx < 0 || nx >= bw || ny < 0 || ny >= bh) continue;
        const ni = cur + dirs4[d];
        if (distIn[ni] === -1) {
          distIn[ni] = cd + 1;
          queue[qTail++] = ni;
          if (maskBin[ni]) orderedInside.push(ni);
        }
      }
    }

    // Feather alpha per pixel (soft ramp from outer edge inward)
    const alphaArr = new Float32Array(N);
    for (let k = 0; k < orderedInside.length; k++) {
      const idx = orderedInside[k];
      alphaArr[idx] = Math.min(1.0, distIn[idx] / Math.max(1, feather));
    }

    // 4. Precompute 8-Ray Boundary Anchors for EVERY masked pixel!
    //    For each pixel i in orderedInside, cast 4 axis-pairs (Left/Right, Up/Down, TL/BR, TR/BL)
    //    to find exact first clean outside pixels & distances.
    //    Store packed Int32Array of 8 anchor pixel indices + Float32Array of 8 inverse-square weights!
    const M = orderedInside.length;
    const anchorIdx = new Int32Array(M * 8);
    const anchorW = new Float32Array(M * 8);
    const rayDirs = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-1, -1], [1, 1], [-1, 1], [1, -1]
    ];

    for (let k = 0; k < M; k++) {
      const idx = orderedInside[k];
      const x0 = idx % bw;
      const y0 = (idx - x0) / bw;
      let wSum = 0;
      const base = k * 8;
      for (let r = 0; r < 8; r++) {
        const dx = rayDirs[r][0], dy = rayDirs[r][1];
        let x = x0 + dx, y = y0 + dy, steps = 1;
        let hit = -1;
        while (x >= 0 && x < bw && y >= 0 && y < bh) {
          const ni = y * bw + x;
          if (maskBin[ni] === 0) {
            // Step 1 extra pixel outward if available to avoid logo anti-alias fringe!
            const ex = x + dx, ey = y + dy;
            if (ex >= 0 && ex < bw && ey >= 0 && ey < bh && maskBin[ey * bw + ex] === 0) {
              hit = ey * bw + ex;
            } else {
              hit = ni;
            }
            break;
          }
          x += dx; y += dy; steps++;
        }
        if (hit !== -1) {
          const distScale = (r >= 4 ? 1.414 : 1.0) * steps;
          // Sharp 1 / d^2.2 weighting preserves sharp linear edges & gradients cleanly!
          const w = 1.0 / Math.pow(distScale, 2.2);
          anchorIdx[base + r] = hit * 4; // pre-multiplied byte offset for branchless inner loop!
          anchorW[base + r] = w;
          wSum += w;
        } else {
          anchorIdx[base + r] = 0;
          anchorW[base + r] = 0;
        }
      }
      if (wSum > 0) {
        const inv = 1.0 / wSum;
        for (let r = 0; r < 8; r++) anchorW[base + r] *= inv;
      }
    }

    // Mask tight interior bounding box inside [0..bw, 0..bh] + compact interior diffusion index list!
    let iminX = bw, iminY = bh, imaxX = 0, imaxY = 0;
    const innerDiffuseList = [];
    for (let k = 0; k < M; k++) {
      const idx = orderedInside[k];
      const x = idx % bw, y = (idx - x) / bw;
      if (x < iminX) iminX = x;
      if (x > imaxX) imaxX = x;
      if (y < iminY) iminY = y;
      if (y > imaxY) imaxY = y;
      if (x > 0 && x < bw - 1 && y > 0 && y < bh - 1) {
        innerDiffuseList.push(idx);
      }
    }

    const solver = {
      bx, by, bw, bh,
      maskBin,
      orderedInside: new Int32Array(orderedInside),
      innerDiffuseIdx: new Int32Array(innerDiffuseList),
      borderRing: new Int32Array(borderRing),
      alphaArr,
      anchorIdx,
      anchorW,
      inW: imaxX - iminX + 1,
      inH: imaxY - iminY + 1,
      iminX, iminY, imaxX, imaxY,
      bufR: new Float32Array(N),
      bufG: new Float32Array(N),
      bufB: new Float32Array(N)
    };
    if (solverCache.size > 24) solverCache.clear();
    solverCache.set(key, solver);
    return solver;
  }

  function applyMaskRemoval(ctx, W, H, t) {
    if (vs.showOriginalHold) return;
    const active = getActiveMasksAtTime(t);
    if (!active.length) return;

    const mode = vs.inpaintMode || 'ai-inpaint';

    for (const m of active) {
      const s = buildMaskSolver(m, W, H);
      if (!s) continue;

      const { bx, by, bw, bh, orderedInside, innerDiffuseIdx, borderRing, alphaArr, anchorIdx, anchorW, bufR, bufG, bufB } = s;
      const M = orderedInside.length;

      if (mode === 'smart-clone') {
        // SMART CLONE TEXTURE + SEAMLESS LIGHTING ALIGNMENT!
        const margin = 4;
        const candidates = [];
        if (vs.cloneDir === 'auto' || vs.cloneDir === 'top') {
          if (by + s.iminY - s.inH - margin >= 0) candidates.push({ dx: 0, dy: -(s.inH + margin) });
        }
        if (vs.cloneDir === 'auto' || vs.cloneDir === 'bottom') {
          if (by + s.imaxY + s.inH + margin < H) candidates.push({ dx: 0, dy: (s.inH + margin) });
        }
        if (vs.cloneDir === 'auto' || vs.cloneDir === 'left') {
          if (bx + s.iminX - s.inW - margin >= 0) candidates.push({ dx: -(s.inW + margin), dy: 0 });
        }
        if (vs.cloneDir === 'auto' || vs.cloneDir === 'right') {
          if (bx + s.imaxX + s.inW + margin < W) candidates.push({ dx: (s.inW + margin), dy: 0 });
        }

        if (candidates.length > 0) {
          const dstImg = ctx.getImageData(bx, by, bw, bh);
          const dst = dstImg.data;
          let tR = 0, tG = 0, tB = 0;
          const bLen = Math.max(1, borderRing.length);
          for (let i = 0; i < borderRing.length; i++) {
            const p = borderRing[i] * 4;
            tR += dst[p]; tG += dst[p + 1]; tB += dst[p + 2];
          }
          tR /= bLen; tG /= bLen; tB /= bLen;

          let bestCand = candidates[0], bestScore = Infinity, bestDonor = null, bestShift = [0, 0, 0];
          for (const c of candidates) {
            const sx = clamp(bx + c.dx, 0, W - bw);
            const sy = clamp(by + c.dy, 0, H - bh);
            const dImg = ctx.getImageData(sx, sy, bw, bh).data;
            let dR = 0, dG = 0, dB = 0;
            for (let i = 0; i < borderRing.length; i++) {
              const p = borderRing[i] * 4;
              dR += dImg[p]; dG += dImg[p + 1]; dB += dImg[p + 2];
            }
            dR /= bLen; dG /= bLen; dB /= bLen;
            const diff = Math.abs(tR - dR) + Math.abs(tG - dG) + Math.abs(tB - dB);
            if (diff < bestScore) {
              bestScore = diff;
              bestCand = c;
              bestDonor = dImg;
              bestShift = [tR - dR, tG - dG, tB - dB];
            }
          }

          if (bestDonor) {
            const [sR, sG, sB] = bestShift;
            for (let k = 0; k < M; k++) {
              const idx = orderedInside[k];
              const p = idx * 4;
              const a = alphaArr[idx];
              const nr = clamp(bestDonor[p] + sR * 0.85, 0, 255);
              const ng = clamp(bestDonor[p + 1] + sG * 0.85, 0, 255);
              const nb = clamp(bestDonor[p + 2] + sB * 0.85, 0, 255);
              dst[p]     = dst[p]     + (nr - dst[p])     * a;
              dst[p + 1] = dst[p + 1] + (ng - dst[p + 1]) * a;
              dst[p + 2] = dst[p + 2] + (nb - dst[p + 2]) * a;
            }
            ctx.putImageData(dstImg, bx, by);
            continue;
          }
        }
      }

      // AI INPAINT DIFUSI (8-RAY DIRECTIONAL GRADIENT + HARMONIC LAPLACE + NATURAL MICRO-GRAIN!)
      const imgData = ctx.getImageData(bx, by, bw, bh);
      const data = imgData.data;
      const N = bw * bh;

      // Copy clean exterior into float working buffers
      for (let i = 0; i < N; i++) {
        const p = i * 4;
        bufR[i] = data[p];
        bufG[i] = data[p + 1];
        bufB[i] = data[p + 2];
      }

      // Pass 1: Unrolled Branchless 8-Ray Directional Edge-Preserving Seed Interpolation
      for (let k = 0; k < M; k++) {
        const idx = orderedInside[k];
        const base = k * 8;
        const p0 = anchorIdx[base],     w0 = anchorW[base];
        const p1 = anchorIdx[base + 1], w1 = anchorW[base + 1];
        const p2 = anchorIdx[base + 2], w2 = anchorW[base + 2];
        const p3 = anchorIdx[base + 3], w3 = anchorW[base + 3];
        const p4 = anchorIdx[base + 4], w4 = anchorW[base + 4];
        const p5 = anchorIdx[base + 5], w5 = anchorW[base + 5];
        const p6 = anchorIdx[base + 6], w6 = anchorW[base + 6];
        const p7 = anchorIdx[base + 7], w7 = anchorW[base + 7];
        bufR[idx] = data[p0]*w0 + data[p1]*w1 + data[p2]*w2 + data[p3]*w3 + data[p4]*w4 + data[p5]*w5 + data[p6]*w6 + data[p7]*w7;
        bufG[idx] = data[p0+1]*w0 + data[p1+1]*w1 + data[p2+1]*w2 + data[p3+1]*w3 + data[p4+1]*w4 + data[p5+1]*w5 + data[p6+1]*w6 + data[p7+1]*w7;
        bufB[idx] = data[p0+2]*w0 + data[p1+2]*w1 + data[p2+2]*w2 + data[p3+2]*w3 + data[p4+2]*w4 + data[p5+2]*w5 + data[p6+2]*w6 + data[p7+2]*w7;
      }

      // Pass 2: Fast Harmonic Laplace Diffusion (Gauss-Seidel 4-neighbor in-place -> 2x faster C1 smoothness!)
      const iters = mode === 'smooth' ? 8 : clamp(vs.inpaintIterations || 3, 2, 14);
      const D = innerDiffuseIdx.length;
      for (let it = 0; it < iters; it++) {
        for (let k = 0; k < D; k++) {
          const idx = innerDiffuseIdx[k];
          const l = idx - 1, ri = idx + 1, u = idx - bw, dn = idx + bw;
          bufR[idx] = (bufR[l] + bufR[ri] + bufR[u] + bufR[dn]) * 0.25;
          bufG[idx] = (bufG[l] + bufG[ri] + bufG[u] + bufG[dn]) * 0.25;
          bufB[idx] = (bufB[l] + bufB[ri] + bufB[u] + bufB[dn]) * 0.25;
        }
      }

      // Pass 3: Estimate local natural film grain from borderRing (only in ai-inpaint mode)
      let grainAmp = 0;
      if (mode === 'ai-inpaint' && borderRing.length > 8) {
        let sumDiff = 0, cnt = 0;
        for (let i = 1; i < borderRing.length; i++) {
          const p1 = borderRing[i] * 4, p2 = borderRing[i - 1] * 4;
          sumDiff += Math.abs(data[p1] - data[p2]);
          cnt++;
        }
        grainAmp = clamp((sumDiff / Math.max(1, cnt)) * 0.22, 0, 4.5);
      }

      // Pass 4: Write back with feathered boundary blend (zero boxy seams!)
      let seed = (Math.floor(t * 30) * 2654435761) >>> 0;
      for (let k = 0; k < M; k++) {
        const idx = orderedInside[k];
        const p = idx * 4;
        const a = alphaArr[idx];
        let gr = 0;
        if (grainAmp > 0.4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          gr = (((seed >>> 24) / 255) - 0.5) * 2 * grainAmp * a;
        }
        const nr = clamp(bufR[idx] + gr, 0, 255);
        const ng = clamp(bufG[idx] + gr, 0, 255);
        const nb = clamp(bufB[idx] + gr, 0, 255);
        data[p]     = data[p]     + (nr - data[p])     * a;
        data[p + 1] = data[p + 1] + (ng - data[p + 1]) * a;
        data[p + 2] = data[p + 2] + (nb - data[p + 2]) * a;
      }

      ctx.putImageData(imgData, bx, by);
    }
  }

  // ==========================================================================
  // 4. FULL VIDEO RENDER PIPELINE (LOGO REMOVAL + BALANCE + COLOR + TEXT)
  // ==========================================================================
  function getOutputDimensions(maxLongEdge) {
    let sw = vs.videoWidth || 1280;
    let sh = vs.videoHeight || 720;
    if (vs.rotate90 === 90 || vs.rotate90 === 270) {
      const tmp = sw; sw = sh; sh = tmp;
    }
    let ow = sw, oh = sh;
    if (vs.aspectRatio === '16:9') { oh = Math.round(ow * 9 / 16); }
    else if (vs.aspectRatio === '9:16') { ow = Math.round(oh * 9 / 16); }
    else if (vs.aspectRatio === '1:1') { const s = Math.min(ow, oh); ow = s; oh = s; }
    else if (vs.aspectRatio === '4:5') { ow = Math.round(oh * 4 / 5); }

    if (maxLongEdge && Math.max(ow, oh) > maxLongEdge) {
      const sc = maxLongEdge / Math.max(ow, oh);
      ow = Math.round(ow * sc);
      oh = Math.round(oh * sc);
    }
    // Ensure even dimensions for H.264 / VP9 encoders
    ow = Math.max(2, ow - (ow % 2));
    oh = Math.max(2, oh - (oh % 2));
    return { ow, oh };
  }

  function getTransformParams(outW, outH, wW, wH) {
    const totalDeg = vs.showOriginalHold ? 0 : ((vs.rotate90 || 0) + (vs.tiltDeg || 0));
    const rad = (totalDeg * Math.PI) / 180;
    const sx = (!vs.showOriginalHold && vs.flipH) ? -1 : 1;
    const sy = (!vs.showOriginalHold && vs.flipV) ? -1 : 1;
    const effSrcW = (vs.rotate90 === 90 || vs.rotate90 === 270) ? wH : wW;
    const effSrcH = (vs.rotate90 === 90 || vs.rotate90 === 270) ? wW : wH;
    let baseScale = vs.fitMode === 'contain'
      ? Math.min(outW / effSrcW, outH / effSrcH)
      : Math.max(outW / effSrcW, outH / effSrcH);
    if (!vs.showOriginalHold && vs.autoZoomTilt && Math.abs(vs.tiltDeg) > 0.05) {
      const tr = Math.abs((vs.tiltDeg * Math.PI) / 180);
      const r = outW / outH;
      baseScale *= Math.max(Math.cos(tr) + Math.sin(tr) * r, Math.cos(tr) + Math.sin(tr) / r);
    }
    if (!vs.showOriginalHold && vs.cropEdgePct > 0) {
      baseScale *= (1 / (1 - (vs.cropEdgePct * 2) / 100));
    }
    return { rad, sx, sy, baseScale };
  }

  function previewNormToSourceNorm(nx, ny, outW, outH) {
    const wW = vs.videoWidth || 1280;
    const wH = vs.videoHeight || 720;
    const { rad, sx, sy, baseScale } = getTransformParams(outW, outH, wW, wH);
    const px = nx * outW - outW / 2;
    const py = ny * outH - outH / 2;
    const cos = Math.cos(-rad), sin = Math.sin(-rad);
    const rx = (px * cos - py * sin) / (sx * baseScale);
    const ry = (px * sin + py * cos) / (sy * baseScale);
    return {
      x: clamp((rx + wW / 2) / wW, 0, 1),
      y: clamp((ry + wH / 2) / wH, 0, 1)
    };
  }

  function sourceNormToPreviewPx(nx, ny, outW, outH) {
    const wW = vs.videoWidth || 1280;
    const wH = vs.videoHeight || 720;
    const { rad, sx, sy, baseScale } = getTransformParams(outW, outH, wW, wH);
    const lx = (nx * wW - wW / 2) * sx * baseScale;
    const ly = (ny * wH - wH / 2) * sy * baseScale;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    return {
      x: outW / 2 + lx * cos - ly * sin,
      y: outH / 2 + lx * sin + ly * cos
    };
  }

  function buildCssFilterString() {
    const filt = [];
    if (vs.brightness !== 100) filt.push(`brightness(${vs.brightness}%)`);
    if (vs.contrast !== 100) filt.push(`contrast(${vs.contrast}%)`);
    if (vs.saturate !== 100) filt.push(`saturate(${vs.saturate}%)`);
    if (vs.colorPreset === 'bw') filt.push('grayscale(100%)');
    if (vs.warmth > 0) filt.push(`sepia(${Math.min(45, vs.warmth)}%)`);
    if (vs.warmth < 0) filt.push(`hue-rotate(${Math.max(-25, Math.round(vs.warmth * 0.6))}deg)`);
    return filt.length ? filt.join(' ') : 'none';
  }

  function renderProcessedSource(srcDrawable, rawW, rawH, targetCtx, outW, outH, t, drawOverlayGuides) {
    const hasGeoTransform = !vs.showOriginalHold && (
      (vs.rotate90 && vs.rotate90 !== 0) ||
      Math.abs(vs.tiltDeg || 0) > 0.01 ||
      vs.flipH || vs.flipV ||
      vs.aspectRatio !== 'orig' ||
      (vs.cropEdgePct && vs.cropEdgePct > 0)
    );
    const filterStr = vs.showOriginalHold ? 'none' : buildCssFilterString();

    if (!hasGeoTransform) {
      // FAST IN-PLACE PATH: Draw directly onto targetCtx (eliminates redundant full-frame workCanvas copy!)
      if (filterStr !== 'none') {
        targetCtx.save();
        targetCtx.filter = filterStr;
        targetCtx.drawImage(srcDrawable, 0, 0, outW, outH);
        targetCtx.restore();
      } else {
        targetCtx.drawImage(srcDrawable, 0, 0, outW, outH);
      }
      // Apply AI Logo Removal directly in-place ONLY on the tight logo bounding box!
      applyMaskRemoval(targetCtx, outW, outH, t);
    } else {
      // GEOMETRY TRANSFORM PATH: Inpaint in un-rotated source space so masks stay pixel-locked!
      const workScale = Math.min(1.0, Math.max(outW / rawW, outH / rawH) * 1.05);
      const wW = Math.max(2, Math.round(rawW * workScale));
      const wH = Math.max(2, Math.round(rawH * workScale));
      if (workCanvas.width !== wW || workCanvas.height !== wH) {
        workCanvas.width = wW;
        workCanvas.height = wH;
      }
      workCtx.drawImage(srcDrawable, 0, 0, wW, wH);
      applyMaskRemoval(workCtx, wW, wH, t);

      targetCtx.save();
      targetCtx.fillStyle = '#020617';
      targetCtx.fillRect(0, 0, outW, outH);
      targetCtx.filter = filterStr;
      targetCtx.translate(outW / 2, outH / 2);

      const totalDeg = vs.showOriginalHold ? 0 : ((vs.rotate90 || 0) + (vs.tiltDeg || 0));
      if (totalDeg !== 0) targetCtx.rotate((totalDeg * Math.PI) / 180);

      const sx = (!vs.showOriginalHold && vs.flipH) ? -1 : 1;
      const sy = (!vs.showOriginalHold && vs.flipV) ? -1 : 1;
      const effSrcW = (vs.rotate90 === 90 || vs.rotate90 === 270) ? wH : wW;
      const effSrcH = (vs.rotate90 === 90 || vs.rotate90 === 270) ? wW : wH;
      let baseScale = vs.fitMode === 'contain'
        ? Math.min(outW / effSrcW, outH / effSrcH)
        : Math.max(outW / effSrcW, outH / effSrcH);

      if (!vs.showOriginalHold && vs.autoZoomTilt && Math.abs(vs.tiltDeg) > 0.05) {
        const rad = Math.abs((vs.tiltDeg * Math.PI) / 180);
        const r = outW / outH;
        baseScale *= Math.max(Math.cos(rad) + Math.sin(rad) * r, Math.cos(rad) + Math.sin(rad) / r);
      }
      if (!vs.showOriginalHold && vs.cropEdgePct > 0) {
        baseScale *= (1 / (1 - (vs.cropEdgePct * 2) / 100));
      }

      targetCtx.scale(sx * baseScale, sy * baseScale);
      targetCtx.drawImage(workCanvas, -wW / 2, -wH / 2, wW, wH);
      targetCtx.restore();
    }

    // Subtle vignette (not in showOriginalHold)
    if (!vs.showOriginalHold && vs.vignette > 0) {
      const grad = targetCtx.createRadialGradient(
        outW / 2, outH / 2, Math.min(outW, outH) * 0.28,
        outW / 2, outH / 2, Math.max(outW, outH) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${(vs.vignette / 100) * 0.75})`);
      targetCtx.fillStyle = grad;
      targetCtx.fillRect(0, 0, outW, outH);
    }

    // Optional Text Watermark / Credit Overlay
    if (!vs.showOriginalHold && vs.overlayText && vs.overlayText.trim()) {
      const txt = vs.overlayText.trim();
      const fSize = Math.max(14, Math.round((vs.overlaySize || 34) * (outW / 960)));
      targetCtx.save();
      targetCtx.font = `800 ${fSize}px 'Segoe UI', Arial, sans-serif`;
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      const yPos = vs.overlayPos === 'top' ? outH * 0.11 : (vs.overlayPos === 'center' ? outH * 0.5 : outH * 0.89);
      const tw = targetCtx.measureText(txt).width;
      if (vs.overlayBg) {
        const px = Math.round(fSize * 0.55), py = Math.round(fSize * 0.34);
        targetCtx.fillStyle = 'rgba(15, 23, 42, 0.68)';
        const rx = outW / 2 - tw / 2 - px;
        const ry = yPos - fSize / 2 - py;
        targetCtx.beginPath();
        if (targetCtx.roundRect) targetCtx.roundRect(rx, ry, tw + px * 2, fSize + py * 2, 10);
        else targetCtx.rect(rx, ry, tw + px * 2, fSize + py * 2);
        targetCtx.fill();
      }
      targetCtx.fillStyle = vs.overlayColor || '#ffffff';
      targetCtx.shadowColor = 'rgba(0,0,0,0.6)';
      targetCtx.shadowBlur = 4;
      targetCtx.fillText(txt, outW / 2, yPos);
      targetCtx.restore();
    }

    // Optional Grid Guides (ONLY on preview, NEVER exported!)
    if (drawOverlayGuides && vs.showGrid) {
      targetCtx.save();
      targetCtx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      targetCtx.lineWidth = 1;
      targetCtx.setLineDash([5, 5]);
      for (let i = 1; i <= 2; i++) {
        targetCtx.beginPath(); targetCtx.moveTo((outW * i) / 3, 0); targetCtx.lineTo((outW * i) / 3, outH); targetCtx.stroke();
        targetCtx.beginPath(); targetCtx.moveTo(0, (outH * i) / 3); targetCtx.lineTo(outW, (outH * i) / 3); targetCtx.stroke();
      }
      targetCtx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      targetCtx.setLineDash([]);
      targetCtx.beginPath(); targetCtx.moveTo(0, outH / 2); targetCtx.lineTo(outW, outH / 2); targetCtx.stroke();
      targetCtx.restore();
    }

    // Original comparison badge
    if (drawOverlayGuides && vs.showOriginalHold) {
      targetCtx.save();
      targetCtx.fillStyle = 'rgba(239, 68, 68, 0.88)';
      targetCtx.fillRect(12, 12, 138, 28);
      targetCtx.fillStyle = '#ffffff';
      targetCtx.font = '800 13px Segoe UI, sans-serif';
      targetCtx.fillText('👁️ VIDEO ASLI', 22, 31);
      targetCtx.restore();
    }
  }

  function renderProcessedFrame(targetCtx, outW, outH, t, drawOverlayGuides) {
    if (!videoEl || !vs.videoUrl || videoEl.readyState < 2) {
      targetCtx.fillStyle = '#0f172a';
      targetCtx.fillRect(0, 0, outW, outH);
      return;
    }
    renderProcessedSource(videoEl, vs.videoWidth || 1280, vs.videoHeight || 720, targetCtx, outW, outH, t, drawOverlayGuides);
  }

  function resizePreviewCanvas() {
    const prev = document.getElementById('vs-preview-canvas');
    const ov = document.getElementById('vs-mask-canvas');
    if (!prev || !ov) return;
    const { ow, oh } = getOutputDimensions(860);
    prev.width = ow;
    prev.height = oh;
    ov.width = ow;
    ov.height = oh;
  }

  function renderMaskOverlayCanvas() {
    const ov = document.getElementById('vs-mask-canvas');
    if (!ov) return;
    const ctx = ov.getContext('2d');
    const W = ov.width, H = ov.height;
    ctx.clearRect(0, 0, W, H);
    if (!vs.showMaskOverlay || vs.showOriginalHold) return;

    const t = vs.currentTime || 0;
    const active = getActiveMasksAtTime(t);

    // Draw existing masks as soft neon outlines so user sees where they brushed without hiding result!
    for (const m of active) {
      ctx.save();
      if (m.type === 'box' && m.box) {
        const x1 = Math.min(m.box.x, m.box.x + m.box.w);
        const y1 = Math.min(m.box.y, m.box.y + m.box.h);
        const x2 = Math.max(m.box.x, m.box.x + m.box.w);
        const y2 = Math.max(m.box.y, m.box.y + m.box.h);
        const c1 = sourceNormToPreviewPx(x1, y1, W, H);
        const c2 = sourceNormToPreviewPx(x2, y1, W, H);
        const c3 = sourceNormToPreviewPx(x2, y2, W, H);
        const c4 = sourceNormToPreviewPx(x1, y2, W, H);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c4.x, c4.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (m.strokes && m.strokes.length) {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.38)';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const st of m.strokes) {
          ctx.lineWidth = Math.max(4, (st.sizeNorm || 0.03) * W);
          const p0 = sourceNormToPreviewPx(st.pts[0].x, st.pts[0].y, W, H);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          for (let i = 1; i < st.pts.length; i++) {
            const pi = sourceNormToPreviewPx(st.pts[i].x, st.pts[i].y, W, H);
            ctx.lineTo(pi.x, pi.y);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Draw active in-progress brush stroke / box
    if (vs.isDrawing && vs.draftStroke && vs.draftStroke.pts.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(4, vs.draftStroke.sizeNorm * W);
      const p0 = sourceNormToPreviewPx(vs.draftStroke.pts[0].x, vs.draftStroke.pts[0].y, W, H);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < vs.draftStroke.pts.length; i++) {
        const pi = sourceNormToPreviewPx(vs.draftStroke.pts[i].x, vs.draftStroke.pts[i].y, W, H);
        ctx.lineTo(pi.x, pi.y);
      }
      ctx.stroke();
      ctx.restore();
    } else if (vs.isDrawing && vs.draftBox) {
      ctx.save();
      const b = vs.draftBox;
      const x1 = Math.min(b.x, b.x + b.w), y1 = Math.min(b.y, b.y + b.h);
      const x2 = Math.max(b.x, b.x + b.w), y2 = Math.max(b.y, b.y + b.h);
      const c1 = sourceNormToPreviewPx(x1, y1, W, H);
      const c2 = sourceNormToPreviewPx(x2, y1, W, H);
      const c3 = sourceNormToPreviewPx(x2, y2, W, H);
      const c4 = sourceNormToPreviewPx(x1, y2, W, H);
      ctx.strokeStyle = '#f43f5e';
      ctx.fillStyle = 'rgba(244, 63, 94, 0.26)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c4.x, c4.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderOneFrameToPreview() {
    const prev = document.getElementById('vs-preview-canvas');
    if (!prev) return;
    const ctx = prev.getContext('2d', { willReadFrequently: true });
    renderProcessedFrame(ctx, prev.width, prev.height, videoEl ? videoEl.currentTime : 0, true);
    renderMaskOverlayCanvas();
  }

  function startPreviewLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    const step = () => {
      if (!vs.isPlaying || vs.isExporting) {
        rafId = null;
        return;
      }
      if (videoEl) {
        if (vs.trimEnd > 0 && videoEl.currentTime >= vs.trimEnd) {
          videoEl.currentTime = vs.trimStart;
          if (musicEl && vs.musicUrl) {
            try { musicEl.currentTime = vs.musicOffset || 0; } catch (_) {}
          }
        }
        vs.currentTime = videoEl.currentTime;
        renderOneFrameToPreview();
        updateTimelineUI();
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }

  function updateTimelineUI() {
    const sc = document.getElementById('vs-scrubber');
    const lbl = document.getElementById('vs-time-label');
    if (sc && vs.duration > 0) sc.value = ((vs.currentTime / vs.duration) * 1000).toFixed(0);
    if (lbl) lbl.textContent = `${fmtTime(vs.currentTime)} / ${fmtTime(vs.duration)}`;
  }

  function updatePlayButtonsUI() {
    const btn = document.getElementById('vs-play-btn');
    if (btn) btn.innerHTML = vs.isPlaying ? '⏸️ Jeda' : '▶️ Putar';
  }

  // ==========================================================================
  // 5. POINTER DRAWING ON MASK OVERLAY (MOUSE + TOUCH SUPPORT!)
  // ==========================================================================
  function bindMaskPointerEvents() {
    const ov = document.getElementById('vs-mask-canvas');
    if (!ov || ov.dataset.bound === '1') return;
    ov.dataset.bound = '1';

    function getNormPt(e) {
      const rect = ov.getBoundingClientRect();
      const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const ny = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      const src = previewNormToSourceNorm(nx, ny, ov.width || 640, ov.height || 360);
      return { x: src.x, y: src.y, rectW: rect.width || 600 };
    }

    ov.addEventListener('pointerdown', (e) => {
      if (!vs.videoUrl || vs.isExporting || vs.drawMode === 'none') return;
      if (vs.activeTool !== 'logo') return;
      e.preventDefault();
      ov.setPointerCapture(e.pointerId);
      const p = getNormPt(e);
      vs.isDrawing = true;
      if (vs.drawMode === 'brush') {
        vs.draftStroke = {
          sizeNorm: clamp(vs.brushSizePx / p.rectW, 0.012, 0.22),
          pts: [{ x: p.x, y: p.y }]
        };
      } else if (vs.drawMode === 'box') {
        vs.draftBox = { x: p.x, y: p.y, w: 0, h: 0 };
      }
      renderMaskOverlayCanvas();
    });

    ov.addEventListener('pointermove', (e) => {
      if (!vs.isDrawing) return;
      e.preventDefault();
      const p = getNormPt(e);
      if (vs.drawMode === 'brush' && vs.draftStroke) {
        const last = vs.draftStroke.pts[vs.draftStroke.pts.length - 1];
        if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.004) {
          vs.draftStroke.pts.push({ x: p.x, y: p.y });
          renderMaskOverlayCanvas();
        }
      } else if (vs.drawMode === 'box' && vs.draftBox) {
        vs.draftBox.w = p.x - vs.draftBox.x;
        vs.draftBox.h = p.y - vs.draftBox.y;
        renderMaskOverlayCanvas();
      }
    });

    function finishDraw(e) {
      if (!vs.isDrawing) return;
      vs.isDrawing = false;
      try { ov.releasePointerCapture(e.pointerId); } catch (_) {}
      const idxNum = vs.masks.length + 1;
      if (vs.drawMode === 'brush' && vs.draftStroke && vs.draftStroke.pts.length > 0) {
        vs.masks.push({
          id: 'mask-' + Date.now() + '-' + Math.floor(Math.random() * 999),
          name: `Arsir Logo #${idxNum}`,
          type: 'brush',
          strokes: [vs.draftStroke],
          startTime: 0,
          endTime: null,
          enabled: true
        });
      } else if (vs.drawMode === 'box' && vs.draftBox && Math.abs(vs.draftBox.w) > 0.01 && Math.abs(vs.draftBox.h) > 0.01) {
        vs.masks.push({
          id: 'mask-' + Date.now() + '-' + Math.floor(Math.random() * 999),
          name: `Kotak Logo #${idxNum}`,
          type: 'box',
          box: {
            x: Math.min(vs.draftBox.x, vs.draftBox.x + vs.draftBox.w),
            y: Math.min(vs.draftBox.y, vs.draftBox.y + vs.draftBox.h),
            w: Math.abs(vs.draftBox.w),
            h: Math.abs(vs.draftBox.h)
          },
          startTime: 0,
          endTime: null,
          enabled: true
        });
      }
      vs.draftStroke = null;
      vs.draftBox = null;
      solverCache.clear();
      renderOneFrameToPreview();
      renderMasksListOnly();
    }

    ov.addEventListener('pointerup', finishDraw);
    ov.addEventListener('pointercancel', finishDraw);
  }

  // ==========================================================================
  // 6. AUTO COLOR BALANCE (HISTOGRAM ANALYSIS) & BUILT-IN DEMO VIDEO GENERATOR
  // ==========================================================================
  window.vsAutoColorBalance = function () {
    if (!videoEl || !vs.videoUrl || videoEl.readyState < 2) return;
    const sc = document.createElement('canvas');
    sc.width = 160; sc.height = 90;
    const sctx = sc.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(videoEl, 0, 0, 160, 90);
    const d = sctx.getImageData(0, 0, 160, 90).data;
    let sumL = 0, sumL2 = 0, sumSat = 0;
    const n = 160 * 90;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      sumL += lum;
      sumL2 += lum * lum;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      sumSat += mx > 0 ? (mx - mn) / mx : 0;
    }
    const meanL = sumL / n;
    const stdL = Math.sqrt(Math.max(1, sumL2 / n - meanL * meanL));
    const meanSat = sumSat / n;

    // Aim for pleasant balanced luminance (~126), lively contrast (~56), crisp saturation (~0.36)
    vs.brightness = clamp(Math.round(100 + (126 - meanL) * 0.45), 75, 130);
    vs.contrast = clamp(Math.round(100 + (56 - stdL) * 0.55), 85, 135);
    vs.saturate = clamp(Math.round(100 + (0.38 - meanSat) * 85), 85, 145);
    vs.colorPreset = 'auto';
    if (window.sfx && sfx.playSuccess) sfx.playSuccess();
    renderVideoStudio();
  };

  function drawDemoScene(ctx, W, H, p) {
    // Smooth animated sky + sunset hills gradient
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0ea5e9');
    grad.addColorStop(0.55, '#38bdf8');
    grad.addColorStop(1, '#fde68a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Animated moving sun & soft hills
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(W * (0.22 + p * 0.56), H * (0.32 - Math.sin(p * Math.PI) * 0.1), H * 0.095, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.72);
    const step = Math.max(20, Math.round(W / 16));
    for (let x = 0; x <= W; x += step) {
      ctx.lineTo(x, H * 0.69 + Math.sin(x * (11.5 / W) + p * 6) * (H * 0.05));
    }
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.83);
    for (let x = 0; x <= W; x += step) {
      ctx.lineTo(x, H * 0.85 + Math.cos(x * (14.0 / W) + p * 8) * (H * 0.04));
    }
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    // Bright static corner logo watermark to test AI eraser!
    const lx = Math.round(W * (465 / 640));
    const ly = Math.round(H * (22 / 360));
    const lw = Math.round(W * (150 / 640));
    const lh = Math.round(H * (44 / 360));
    ctx.fillStyle = 'rgba(239, 68, 68, 0.92)';
    ctx.fillRect(lx, ly, lw, lh);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(H * 0.05)}px Segoe UI, sans-serif`;
    ctx.fillText('★ DEMO LOGO', lx + Math.round(lw * 0.085), ly + Math.round(lh * 0.64));
  }

  window.vsGenerateDemoVideo = async function () {
    ensureMediaElements();
    const btn = document.getElementById('vs-demo-btn');
    const btn2 = document.getElementById('vs-demo-btn-empty');
    if (btn) { btn.disabled = true; btn.textContent = '⚡ Membuat Video Demo MP4 HD...'; }
    if (btn2) { btn2.disabled = true; btn2.textContent = '⚡ Membuat Video Demo MP4 HD...'; }

    try {
      // FAST PATH (v42.0): Generate a real 6-second 720p MP4 with WebCodecs + Mp4Muxer in < 0.5s!
      if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined' && window.Mp4Muxer) {
        try {
          const W = 1280, H = 720, fps = 25, durSec = 6.0;
          const totalFrames = Math.round(fps * durSec);
          const vCfg = await pickH264EncoderConfig(W, H, fps, 3000000);
          if (vCfg) {
            const aCfg = await pickAudioEncoderConfig(48000, 2);
            const target = new window.Mp4Muxer.ArrayBufferTarget();
            const muxer = new window.Mp4Muxer.Muxer({
              target,
              video: { codec: 'avc', width: W, height: H },
              audio: aCfg ? { codec: aCfg.muxerCodec, numberOfChannels: 2, sampleRate: 48000 } : undefined,
              fastStart: 'in-memory',
              firstTimestampBehavior: 'offset'
            });

            // Optional gentle ambient audio track
            if (aCfg) {
              const aEnc = new AudioEncoder({
                output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
                error: (e) => console.warn('Demo audio encode warn:', e)
              });
              aEnc.configure(aCfg.encConfig);
              const sr = 48000;
              const totalSamples = Math.round(sr * durSec);
              const stepSamples = aCfg.muxerCodec === 'opus' ? 960 : 1024;
              for (let off = 0; off < totalSamples; off += stepSamples) {
                const n = Math.min(stepSamples, totalSamples - off);
                const buf = new Float32Array(n * 2);
                for (let i = 0; i < n; i++) {
                  const t = (off + i) / sr;
                  const env = Math.min(1, t * 4, (durSec - t) * 4);
                  const val = (Math.sin(2 * Math.PI * 261.63 * t) * 0.06 + Math.sin(2 * Math.PI * 329.63 * t) * 0.04) * env;
                  buf[i] = val;
                  buf[n + i] = val;
                }
                const ad = new AudioData({
                  format: 'f32-planar',
                  sampleRate: sr,
                  numberOfFrames: n,
                  numberOfChannels: 2,
                  timestamp: Math.round((off / sr) * 1e6),
                  data: buf
                });
                aEnc.encode(ad);
                ad.close();
              }
              await aEnc.flush();
              aEnc.close();
            }

            const vEnc = new VideoEncoder({
              output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
              error: (e) => { throw e; }
            });
            vEnc.configure(vCfg);

            const c = document.createElement('canvas');
            c.width = W; c.height = H;
            const ctx = c.getContext('2d');
            const durUs = Math.round(1e6 / fps);
            for (let i = 0; i < totalFrames; i++) {
              if (vEnc.encodeQueueSize > 16) {
                await new Promise((resolve) => {
                  const done = () => { vEnc.ondequeue = null; resolve(); };
                  vEnc.ondequeue = () => { if (vEnc.encodeQueueSize <= 8) done(); };
                  setTimeout(done, 20);
                });
              }
              drawDemoScene(ctx, W, H, i / Math.max(1, totalFrames - 1));
              const vf = new VideoFrame(c, { timestamp: i * durUs, duration: durUs });
              vEnc.encode(vf, { keyFrame: i % 50 === 0 });
              vf.close();
            }
            await vEnc.flush();
            vEnc.close();
            muxer.finalize();

            const mp4Blob = new Blob([target.buffer], { type: 'video/mp4' });
            const demoFile = new File([mp4Blob], 'Demo_Video_Berlogo.mp4', { type: 'video/mp4' });
            vs.isDemo = true;
            loadVideoFile(demoFile);
            return;
          }
        } catch (turboDemoErr) {
          console.warn('WebCodecs MP4 demo fallback to MediaRecorder:', turboDemoErr);
        }
      }

      // FALLBACK: MediaRecorder WebM Demo (older browsers without WebCodecs)
      const c = document.createElement('canvas');
      c.width = 640; c.height = 360;
      const ctx = c.getContext('2d');
      const stream = c.captureStream(25);

      const AC = window.AudioContext || window.webkitAudioContext;
      let dCtx = null, osc = null;
      if (AC) {
        dCtx = new AC();
        const dest = dCtx.createMediaStreamDestination();
        osc = dCtx.createOscillator();
        const g = dCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 261.63;
        g.gain.value = 0.08;
        osc.connect(g);
        g.connect(dest);
        osc.start();
        const at = dest.stream.getAudioTracks()[0];
        if (at) stream.addTrack(at);
      }

      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : (MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : '');
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

      const doneP = new Promise((resolve) => {
        rec.onstop = () => resolve(new Blob(chunks, { type: mime || 'video/webm' }));
      });

      rec.start();
      const totalMs = 3600;
      const startTs = performance.now();

      await new Promise((resolve) => {
        function drawDemo(now) {
          const el = now - startTs;
          const p = Math.min(1, el / totalMs);
          drawDemoScene(ctx, 640, 360, p);
          if (el < totalMs) requestAnimationFrame(drawDemo);
          else resolve();
        }
        requestAnimationFrame(drawDemo);
      });

      rec.stop();
      if (osc) try { osc.stop(); } catch (_) {}
      if (dCtx) try { dCtx.close(); } catch (_) {}
      const blob = await doneP;
      const demoFile = new File([blob], 'Demo_Video_Berlogo.webm', { type: blob.type });
      vs.isDemo = true;
      loadVideoFile(demoFile);
    } catch (err) {
      alert('Gagal membuat video demo: ' + err.message);
      if (btn) { btn.disabled = false; btn.textContent = '🎬 Coba Video Demo (Ada Logo Uji)'; }
      if (btn2) { btn2.disabled = false; btn2.textContent = '🧪 Atau Uji Pakai Video Demo Berlogo'; }
    }
  };

  // ==========================================================================
  // 7. UNLIMITED CLIENT-SIDE EXPORT:
  //    A) ⚡ MODE TURBO GPU (WebCodecs + MP4Box + Mp4Muxer) -> 5x–15x Real-Time!
  //    B) 🎞️ MODE STANDAR (MediaRecorder Anti-Macet) -> Fallback non-MP4/lama!
  // ==========================================================================
  function sleepMs(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function fmtEta(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    if (s < 60) return `~${s} dtk`;
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `~${m} mnt ${r} dtk`;
  }

  function hasWebCodecsRuntime() {
    return (
      typeof VideoDecoder !== 'undefined' &&
      typeof VideoEncoder !== 'undefined' &&
      typeof EncodedVideoChunk !== 'undefined' &&
      typeof VideoFrame !== 'undefined' &&
      typeof window.MP4Box !== 'undefined' &&
      typeof window.Mp4Muxer !== 'undefined'
    );
  }

  function isMp4FileSync(file) {
    if (!file) return false;
    const nm = String(file.name || '').toLowerCase();
    const tp = String(file.type || '').toLowerCase();
    return /\.(mp4|m4v|mov)$/i.test(nm) || tp.includes('mp4') || tp.includes('quicktime');
  }

  async function isMp4HeaderMatch(file) {
    if (!file) return false;
    if (isMp4FileSync(file)) return true;
    try {
      const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (head.length >= 8) {
        const tag = String.fromCharCode(head[4], head[5], head[6], head[7]);
        if (tag === 'ftyp') return true;
      }
    } catch (_) {}
    return false;
  }

  function canUseTurboWebCodecsSync(file) {
    return hasWebCodecsRuntime() && isMp4FileSync(file);
  }

  async function pickH264EncoderConfig(width, height, fps, bitrate, opts) {
    if (typeof VideoEncoder === 'undefined') return null;
    const highEff = !!(opts && opts.highEfficiency);
    const px = width * height;
    // In Compression mode, prefer High Profile (avc1.64xxxx CABAC = ~25% better quality per Mbps!) + VBR!
    // In standard Turbo mode, prefer fast L4.0/L4.2 avoiding Windows MediaFoundation L3.1 choke!
    const codecs = highEff
      ? (px <= 2088960
          ? ['avc1.640028', 'avc1.64002a', 'avc1.4d002a', 'avc1.420028', 'avc1.42001f']
          : ['avc1.640033', 'avc1.4d0033', 'avc1.420033'])
      : (px <= 2088960
          ? ['avc1.420028', 'avc1.640028', 'avc1.42002a', 'avc1.4d002a', 'avc1.42001f']
          : ['avc1.420033', 'avc1.640033', 'avc1.4d0033']);

    const attempts = highEff
      ? [
          { hw: 'prefer-hardware', lat: 'realtime', bm: 'variable' },
          { hw: 'prefer-hardware', lat: 'quality',  bm: 'variable' },
          { hw: 'prefer-hardware', lat: 'realtime', bm: null },
          { hw: 'no-preference',   lat: 'realtime', bm: 'variable' },
          { hw: 'no-preference',   lat: 'quality',  bm: null }
        ]
      : [
          { hw: 'prefer-hardware', lat: 'realtime', bm: null },
          { hw: 'prefer-hardware', lat: 'quality',  bm: null },
          { hw: 'no-preference',   lat: 'realtime', bm: null },
          { hw: 'no-preference',   lat: 'quality',  bm: null }
        ];

    for (const a of attempts) {
      for (const codec of codecs) {
        const cfg = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          hardwareAcceleration: a.hw,
          latencyMode: a.lat,
          avc: { format: 'avc' }
        };
        if (a.bm) cfg.bitrateMode = a.bm;
        try {
          const sup = await VideoEncoder.isConfigSupported(cfg);
          if (sup && sup.supported) return cfg;
        } catch (_) {}
      }
    }
    return null;
  }

  async function pickAudioEncoderConfig(sampleRate, channels, audioBitrate) {
    if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
    const br = clamp(Number(audioBitrate) || 128000, 64000, 256000);
    const candidates = [
      {
        muxerCodec: 'aac',
        encConfig: { codec: 'mp4a.40.2', sampleRate, numberOfChannels: channels, bitrate: br }
      },
      {
        muxerCodec: 'opus',
        encConfig: { codec: 'opus', sampleRate: 48000, numberOfChannels: channels, bitrate: br }
      }
    ];
    for (const c of candidates) {
      try {
        const sup = await AudioEncoder.isConfigSupported(c.encConfig);
        if (sup && sup.supported) return c;
      } catch (_) {}
    }
    return null;
  }

  function getMp4VideoDescription(mp4boxFile, trackId) {
    try {
      const trak = mp4boxFile.getTrackById(trackId);
      const entries = trak && trak.mdia && trak.mdia.minf && trak.mdia.minf.stbl && trak.mdia.minf.stbl.stsd && trak.mdia.minf.stbl.stsd.entries;
      const DS = window.DataStream || (window.MP4Box && window.MP4Box.DataStream);
      if (!entries || !DS) return undefined;
      for (const entry of entries) {
        const box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
        if (box) {
          const stream = new DS(undefined, 0, DS.BIG_ENDIAN);
          box.write(stream);
          return new Uint8Array(stream.buffer, 8);
        }
      }
    } catch (e) {
      console.warn('getMp4VideoDescription note:', e);
    }
    return undefined;
  }

  function buildAacAudioSpecificConfig(sampleRate, channels) {
    const freqs = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
    let fIdx = freqs.indexOf(sampleRate);
    if (fIdx < 0) fIdx = 3; // 48000 Hz default
    const ch = clamp(channels || 2, 1, 6);
    const objType = 2; // AAC-LC
    return new Uint8Array([
      ((objType << 3) | (fIdx >> 1)) & 0xff,
      (((fIdx & 1) << 7) | (ch << 3)) & 0xff
    ]);
  }

  function getMp4AudioDescription(mp4boxFile, trackId, sampleRate, channels) {
    try {
      const trak = mp4boxFile.getTrackById(trackId);
      const entries = trak && trak.mdia && trak.mdia.minf && trak.mdia.minf.stbl && trak.mdia.minf.stbl.stsd && trak.mdia.minf.stbl.stsd.entries;
      if (entries) {
        for (const entry of entries) {
          if (entry.esds && entry.esds.esd && entry.esds.esd.descs) {
            const d0 = entry.esds.esd.descs[0];
            if (d0 && d0.descs && d0.descs[0] && d0.descs[0].data && d0.descs[0].data.length >= 2) {
              return new Uint8Array(d0.descs[0].data);
            }
          }
        }
      }
    } catch (_) {}
    return buildAacAudioSpecificConfig(sampleRate, channels);
  }

  function getMp4TrackRotationDeg(mp4boxFile, trackId) {
    try {
      const trak = mp4boxFile.getTrackById(trackId);
      const m = trak && trak.tkhd && trak.tkhd.matrix;
      if (!m || m.length < 6) return 0;
      const a = m[0] / 65536;
      const b = m[1] / 65536;
      const angle = Math.round(Math.atan2(b, a) * (180 / Math.PI));
      const norm = ((angle % 360) + 360) % 360;
      if (norm === 90 || norm === 180 || norm === 270) return norm;
    } catch (_) {}
    return 0;
  }

  function isAudioEdited() {
    if (vs.musicFile) return true;
    if (vs.origMuted) return true;
    if (Math.abs((vs.origVolume != null ? vs.origVolume : 100) - 100) >= 1) return true;
    if (vs.eqPreset && vs.eqPreset !== 'normal') return true;
    if (vs.audioNormalize) return true;
    if (Math.abs((vs.speed || 1.0) - 1.0) >= 0.01) return true;
    return false;
  }

  async function renderMixedAudioOffline(hasOrigAudio, startSec, endSec, speed, sampleRate, channels) {
    const OfflineAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!OfflineAC || !AC) return null;

    const spanSec = Math.max(0.1, endSec - startSec);
    const outDurSec = Math.max(0.1, spanSec / (speed || 1));
    const totalFrames = Math.max(1024, Math.ceil(outDurSec * sampleRate));

    const decCtx = new AC();
    let origBuf = null;
    let musicBuf = null;

    try {
      const wantOrig = hasOrigAudio && !vs.origMuted && !(vs.musicReplace && vs.musicFile);
      if (wantOrig) {
        // Avoid decoding giant >250MB files into one ArrayBuffer (let MediaRecorder handle edited giant audio safely)
        if (vs.videoFile.size > 250 * 1024 * 1024) return null;
        const arr = await vs.videoFile.arrayBuffer();
        origBuf = await decCtx.decodeAudioData(arr.slice(0));
      }
      if (vs.musicFile) {
        const marr = await vs.musicFile.arrayBuffer();
        musicBuf = await decCtx.decodeAudioData(marr.slice(0));
      }
    } catch (e) {
      console.warn('Offline audio decode fallback:', e);
      return null;
    } finally {
      try { await decCtx.close(); } catch (_) {}
    }

    if (!origBuf && !musicBuf) return null;

    const off = new OfflineAC(channels, totalFrames, sampleRate);
    const eqBass = off.createBiquadFilter();
    eqBass.type = 'lowshelf'; eqBass.frequency.value = 180;
    const eqMid = off.createBiquadFilter();
    eqMid.type = 'peaking'; eqMid.frequency.value = 1800; eqMid.Q.value = 1.0;
    const eqTreble = off.createBiquadFilter();
    eqTreble.type = 'highshelf'; eqTreble.frequency.value = 5500;

    let bass = 0, mid = 0, treble = 0;
    if (vs.eqPreset === 'voice') { bass = -4; mid = 6; treble = 2; }
    else if (vs.eqPreset === 'bass') { bass = 7; mid = 0; treble = 1; }
    else if (vs.eqPreset === 'soft') { bass = 1; mid = 1; treble = -6; }
    eqBass.gain.value = bass;
    eqMid.gain.value = mid;
    eqTreble.gain.value = treble;

    eqBass.connect(eqMid);
    eqMid.connect(eqTreble);

    if (vs.audioNormalize) {
      const comp = off.createDynamicsCompressor();
      comp.threshold.value = -22;
      comp.knee.value = 24;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;
      eqTreble.connect(comp);
      comp.connect(off.destination);
    } else {
      eqTreble.connect(off.destination);
    }

    if (origBuf) {
      const src = off.createBufferSource();
      src.buffer = origBuf;
      src.playbackRate.value = speed || 1.0;
      const g = off.createGain();
      g.gain.value = (vs.origVolume != null ? vs.origVolume : 100) / 100;
      src.connect(g);
      g.connect(eqBass);
      const safeStart = clamp(startSec, 0, Math.max(0, origBuf.duration - 0.05));
      src.start(0, safeStart, Math.min(spanSec, Math.max(0.05, origBuf.duration - safeStart)));
    }

    if (musicBuf) {
      const msrc = off.createBufferSource();
      msrc.buffer = musicBuf;
      msrc.loop = true;
      const mg = off.createGain();
      mg.gain.value = (vs.musicVolume != null ? vs.musicVolume : 85) / 100;
      msrc.connect(mg);
      mg.connect(eqBass);
      const mOff = musicBuf.duration > 0 ? ((Number(vs.musicOffset) || 0) % musicBuf.duration) : 0;
      msrc.start(0, mOff, outDurSec);
    }

    return await off.startRendering();
  }

  async function encodeAudioBufferToMuxer(audioBuffer, aCfg, muxer) {
    let aErr = null;
    const aEnc = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (e) => { aErr = e; }
    });
    aEnc.configure(aCfg.encConfig);

    const sr = audioBuffer.sampleRate;
    const ch = Math.min(2, audioBuffer.numberOfChannels);
    const total = audioBuffer.length;
    const step = aCfg.muxerCodec === 'opus' ? 960 : 1024;
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = ch > 1 ? audioBuffer.getChannelData(1) : ch0;

    for (let off = 0; off < total; off += step) {
      if (aErr || vs.cancelExport) break;
      while (aEnc.encodeQueueSize > 16) await sleepMs(2);
      const n = Math.min(step, total - off);
      const planar = new Float32Array(n * 2);
      planar.set(ch0.subarray(off, off + n), 0);
      planar.set(ch1.subarray(off, off + n), n);
      const ad = new AudioData({
        format: 'f32-planar',
        sampleRate: sr,
        numberOfFrames: n,
        numberOfChannels: 2,
        timestamp: Math.round((off / sr) * 1e6),
        data: planar
      });
      aEnc.encode(ad);
      ad.close();
    }
    if (!aErr) await aEnc.flush();
    try { aEnc.close(); } catch (_) {}
    if (aErr) throw aErr;
  }

  function computeSmartCompressPlan() {
    const startSec = clamp(vs.trimStart || 0, 0, Math.max(0, (vs.duration || 1) - 0.1));
    const endSec = (vs.trimEnd && vs.trimEnd > startSec) ? Math.min(vs.trimEnd, vs.duration || startSec + 1) : (vs.duration || 1);
    const dur = Math.max(0.5, (endSec - startSec) / (vs.speed || 1));
    const fullDur = Math.max(0.5, vs.duration || dur);
    const origSize = Math.max(1024, vs.videoSize || 0);
    const origSpanBytes = origSize * Math.min(1, dur / fullDur);
    const origTotalBps = (origSpanBytes * 8) / dur;
    const origVideoBps = Math.max(250000, origTotalBps - 128000);

    const pixels = (vs.videoWidth || 1280) * (vs.videoHeight || 720);
    // High-Profile H.264 CABAC reference bitrates that preserve crisp visual quality at original resolution
    const refSharpBps = pixels >= 7000000 ? 10500000  // 4K UHD
                      : pixels >= 3000000 ? 5500000   // 1440p QHD
                      : pixels >= 1800000 ? 3000000   // 1080p Full HD
                      : pixels >= 800000  ? 1650000   // 720p HD
                      : 900000;                       // 480p / SD

    let targetVideoBps;
    let audioBps = vs.origMuted ? 0 : (vs.compressAudio96k ? 96000 : 128000);
    let keyframeSec = 4;
    let qualityNote = '🟢 Kualitas Sangat Tajam — Hampir Tak Terbedakan dari Asli!';
    let qualityTier = 'high';

    if (vs.compressPreset === 'quality') {
      // Visually lossless: keep sharp high-profile bitrate while eliminating camera/recorder bloat!
      targetVideoBps = Math.min(origVideoBps * 0.56, Math.max(refSharpBps * 0.92, origVideoBps * 0.45));
      targetVideoBps = Math.max(260000, Math.min(targetVideoBps, origVideoBps * 0.72));
      keyframeSec = 4;
      qualityNote = '🟢 Kualitas Maksimal — Detail & ketajaman hampir identik dengan asli!';
      qualityTier = 'high';
    } else if (vs.compressPreset === 'balanced') {
      // Sweet spot: huge MB/GB savings while preserving crisp text, faces, & exact original resolution!
      targetVideoBps = Math.min(origVideoBps * 0.36, refSharpBps * 0.72);
      targetVideoBps = Math.max(200000, Math.min(targetVideoBps, origVideoBps * 0.48));
      keyframeSec = 5;
      qualityNote = '🟢 Seimbang Pro — Hemat besar (50%–75%) dengan gambar tetap tajam!';
      qualityTier = 'high';
    } else if (vs.compressPreset === 'max') {
      // Maximum MB/GB reduction while STILL keeping original resolution locked!
      targetVideoBps = Math.min(origVideoBps * 0.22, refSharpBps * 0.42);
      targetVideoBps = Math.max(160000, Math.min(targetVideoBps, origVideoBps * 0.30));
      audioBps = vs.origMuted ? 0 : 96000;
      keyframeSec = 6;
      qualityNote = '🟡 Hemat Maksimal — Ukuran paling kecil dengan resolusi tetap asli!';
      qualityTier = 'med';
    } else {
      // Custom Target MB (exact bitrate calculator for WhatsApp/Drive/Telegram/Upload limits!)
      const defaultMb = Math.max(0.5, Number(((origSpanBytes / (1024 * 1024)) * 0.4).toFixed(1)));
      const targetMb = Math.max(0.2, Number(vs.compressTargetMb) || defaultMb);
      const targetBytes = targetMb * 1024 * 1024;
      const targetTotalBps = (targetBytes * 8 * 0.92) / dur; // 8% MP4 overhead + VBR safety margin
      audioBps = vs.origMuted ? 0 : (targetTotalBps < 550000 ? 64000 : (vs.compressAudio96k ? 96000 : 112000));
      targetVideoBps = Math.max(140000, targetTotalBps - audioBps);
      keyframeSec = 5;
      const ratioToRef = targetVideoBps / refSharpBps;
      if (ratioToRef >= 0.70) {
        qualityNote = '🟢 Sangat Tajam — Target ukuran sangat ideal untuk resolusi video ini!';
        qualityTier = 'high';
      } else if (ratioToRef >= 0.32) {
        qualityNote = '🟡 Tajam Efisien — Gambar tetap jelas di resolusi asli!';
        qualityTier = 'med';
      } else {
        qualityNote = '🟠 Kompresi Sangat Ketat — Naikkan sedikit target MB jika ingin detail lebih halus.';
        qualityTier = 'tight';
      }
    }

    const estTotalBps = targetVideoBps + audioBps;
    const estOutBytes = Math.round((estTotalBps * dur / 8) * 1.05);
    const estSavingsPct = origSpanBytes > 0 ? clamp(((origSpanBytes - estOutBytes) / origSpanBytes) * 100, -40, 96) : 0;

    return {
      origSpanBytes,
      origTotalBps,
      targetVideoBps: Math.round(targetVideoBps),
      audioBps,
      keyframeSec,
      estOutBytes,
      estSavingsPct,
      qualityNote,
      qualityTier,
      dur
    };
  }

  async function exportWithWebCodecsTurbo(ow, oh, startSec, endSec, fps, bps, startWall, opts) {
    if (!hasWebCodecsRuntime() || !vs.videoFile) return null;
    if (!(await isMp4HeaderMatch(vs.videoFile))) return null;

    const exOpts = opts || {};
    const spanSec = Math.max(0.2, endSec - startSec);
    const speed = vs.speed || 1.0;
    const outDurSec = spanSec / speed;

    vs.exportStatusText = '⚡ Mode Turbo GPU: Membaca struktur MP4...';
    vs.exportProgressPct = 1;
    updateExportProgressUI();

    const mp4boxFile = window.MP4Box.createFile();
    let readyInfo = null;
    let mp4Err = null;
    mp4boxFile.onReady = (info) => { readyInfo = info; };
    mp4boxFile.onError = (e) => { mp4Err = e; };

    // Phase 1: Stream 4 MB chunks until MP4Box parses moov header (1 chunk for fastStart MP4s!)
    const CHUNK_SIZE = 4 * 1024 * 1024;
    const fileSize = vs.videoFile.size;
    let offset = 0;
    while (offset < fileSize && !readyInfo && !mp4Err && !vs.cancelExport) {
      const sliceBuf = await vs.videoFile.slice(offset, Math.min(fileSize, offset + CHUNK_SIZE)).arrayBuffer();
      sliceBuf.fileStart = offset;
      mp4boxFile.appendBuffer(sliceBuf);
      offset += sliceBuf.byteLength;
      if (offset < fileSize && !readyInfo) await sleepMs(0);
    }

    if (vs.cancelExport) return { cancelled: true };
    if (mp4Err || !readyInfo || !readyInfo.videoTracks || !readyInfo.videoTracks.length) {
      console.warn('Turbo GPU: No MP4 video track found, falling back to MediaRecorder.');
      return null;
    }

    const vTrack = readyInfo.videoTracks[0];
    const aTrack = (readyInfo.audioTracks && readyInfo.audioTracks.length) ? readyInfo.audioTracks[0] : null;

    // Build & verify VideoDecoder config
    const rawCodec = (vTrack.codec && vTrack.codec !== 'avc1') ? vTrack.codec : 'avc1.42001f';
    const vDesc = getMp4VideoDescription(mp4boxFile, vTrack.id);
    const decConfig = {
      codec: rawCodec,
      codedWidth: vTrack.video ? vTrack.video.width : (vTrack.track_width || vs.videoWidth),
      codedHeight: vTrack.video ? vTrack.video.height : (vTrack.track_height || vs.videoHeight)
    };
    if (vDesc) decConfig.description = vDesc;

    let decSup = null;
    try { decSup = await VideoDecoder.isConfigSupported(decConfig); } catch (_) {}
    if (!decSup || !decSup.supported) {
      console.warn('Turbo GPU: VideoDecoder unsupported for codec:', rawCodec);
      return null;
    }

    // Build & verify H.264 VideoEncoder config (High Profile + VBR when compressing!)
    const encConfig = await pickH264EncoderConfig(ow, oh, fps, bps, { highEfficiency: !!exOpts.highEfficiency });
    if (!encConfig) {
      console.warn('Turbo GPU: H.264 VideoEncoder unsupported.');
      return null;
    }

    // Decide Audio Strategy: 'none' | 'passthrough' | 'offline-encode'
    const muteAll = (vs.origMuted && !vs.musicFile) || (!aTrack && !vs.musicFile) || (vs.musicReplace && !vs.musicFile);
    const editedAudio = isAudioEdited();
    const srcAudioBps = (aTrack && aTrack.bitrate) ? aTrack.bitrate : 128000;
    const wantShrinkAudio = !!(exOpts.forceReencodeAudio && exOpts.targetAudioBps && srcAudioBps > exOpts.targetAudioBps + 14000);
    let audioMode = 'none';
    let passthroughAudioDesc = null;
    let passthroughSampleRate = 48000;
    let passthroughChannels = 2;
    let offlineAudioBuf = null;
    let offlineAudioCfg = null;

    if (!muteAll) {
      const aCodecLower = String((aTrack && aTrack.codec) || '').toLowerCase();
      if (!editedAudio && !wantShrinkAudio && aTrack && aCodecLower.startsWith('mp4a')) {
        audioMode = 'passthrough';
        passthroughSampleRate = (aTrack.audio && aTrack.audio.sample_rate) || 48000;
        passthroughChannels = (aTrack.audio && aTrack.audio.channel_count) || 2;
        passthroughAudioDesc = getMp4AudioDescription(mp4boxFile, aTrack.id, passthroughSampleRate, passthroughChannels);
      } else {
        offlineAudioCfg = await pickAudioEncoderConfig(48000, 2, exOpts.targetAudioBps || 128000);
        if (!offlineAudioCfg) {
          console.warn('Turbo GPU: AudioEncoder unsupported for edited audio, falling back.');
          return null;
        }
        vs.exportStatusText = exOpts.isCompressMode
          ? '🗜️ Mengoptimalkan jalur audio super hemat...'
          : '⚡ Mode Turbo GPU: Meracik audio & equalizer super cepat...';
        vs.exportProgressPct = 3;
        updateExportProgressUI();
        offlineAudioBuf = await renderMixedAudioOffline(!!aTrack, startSec, endSec, speed, 48000, 2);
        if (!offlineAudioBuf) {
          // If shrinking audio failed to decode, fallback safely to passthrough if AAC untouched!
          if (!editedAudio && aTrack && aCodecLower.startsWith('mp4a')) {
            audioMode = 'passthrough';
            passthroughSampleRate = (aTrack.audio && aTrack.audio.sample_rate) || 48000;
            passthroughChannels = (aTrack.audio && aTrack.audio.channel_count) || 2;
            passthroughAudioDesc = getMp4AudioDescription(mp4boxFile, aTrack.id, passthroughSampleRate, passthroughChannels);
          } else {
            console.warn('Turbo GPU: Offline audio render failed, falling back to MediaRecorder.');
            return null;
          }
        } else {
          audioMode = 'offline-encode';
        }
      }
    }

    // Initialize Mp4Muxer
    const muxTarget = new window.Mp4Muxer.ArrayBufferTarget();
    const muxAudioOpt = audioMode === 'passthrough'
      ? { codec: 'aac', numberOfChannels: passthroughChannels, sampleRate: passthroughSampleRate }
      : (audioMode === 'offline-encode'
          ? { codec: offlineAudioCfg.muxerCodec, numberOfChannels: 2, sampleRate: 48000 }
          : undefined);

    const muxer = new window.Mp4Muxer.Muxer({
      target: muxTarget,
      video: { codec: 'avc', width: ow, height: oh },
      audio: muxAudioOpt,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset'
    });

    // If offline-encoded audio, encode it immediately (~50–150 ms!)
    if (audioMode === 'offline-encode' && offlineAudioBuf) {
      await encodeAudioBufferToMuxer(offlineAudioBuf, offlineAudioCfg, muxer);
      if (vs.cancelExport) return { cancelled: true };
    }

    // Direct CPU-backed canvas avoids synchronous GPU->CPU flush stalls during tight logo-box getImageData!
    const expCanvas = document.createElement('canvas');
    expCanvas.width = ow;
    expCanvas.height = oh;
    const expCtx = expCanvas.getContext('2d', { willReadFrequently: true, alpha: false });

    const trackRotDeg = getMp4TrackRotationDeg(mp4boxFile, vTrack.id);
    let rotCanvas = null, rotCtx = null;
    if (trackRotDeg !== 0) {
      rotCanvas = document.createElement('canvas');
      rotCanvas.width = vs.videoWidth || ow;
      rotCanvas.height = vs.videoHeight || oh;
      rotCtx = rotCanvas.getContext('2d');
    }

    const prevCanvas = document.getElementById('vs-preview-canvas');
    const prevCtx = prevCanvas ? prevCanvas.getContext('2d') : null;

    // Estimate total frames in trim range for crisp progress + ETA
    const estSourceFps = (vTrack.nb_samples && vTrack.duration && vTrack.timescale)
      ? clamp(vTrack.nb_samples / (vTrack.duration / vTrack.timescale), 10, 120)
      : fps;
    const shouldDownsampleFps = estSourceFps > fps * 1.15;
    const minFrameGapSec = shouldDownsampleFps ? (1 / fps) * 0.88 : 0;
    const effOutFps = shouldDownsampleFps ? fps : estSourceFps;
    const estTotalFrames = Math.max(1, Math.round(spanSec * effOutFps));
    const kfSec = clamp(Number(exOpts.keyframeSec) || 2, 1, 8);
    const keyInterval = Math.max(15, Math.round(effOutFps * kfSec));

    let fatalErr = null;
    let encodedFrames = 0;
    let lastEncodedTsUs = -1;
    let lastKeptSrcTimeSec = -999;
    let lastUiUpdateMs = 0;
    const encodeStartWall = performance.now();

    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        try { muxer.addVideoChunk(chunk, meta); } catch (e) { fatalErr = e; }
      },
      error: (e) => { fatalErr = e; }
    });
    encoder.configure(encConfig);

    const decoder = new VideoDecoder({
      output: (frame) => {
        try {
          const frameTimeSec = (frame.timestamp || 0) / 1e6;
          if (vs.cancelExport || fatalErr || frameTimeSec < startSec - 0.008 || frameTimeSec > endSec + 0.025) {
            frame.close();
            return;
          }
          if (minFrameGapSec > 0 && (frameTimeSec - lastKeptSrcTimeSec) < minFrameGapSec) {
            frame.close();
            return;
          }
          lastKeptSrcTimeSec = frameTimeSec;

          let drawSrc = frame;
          let srcW = frame.displayWidth || vs.videoWidth || ow;
          let srcH = frame.displayHeight || vs.videoHeight || oh;

          if (trackRotDeg !== 0 && rotCanvas && rotCtx) {
            const rw = rotCanvas.width, rh = rotCanvas.height;
            rotCtx.save();
            rotCtx.clearRect(0, 0, rw, rh);
            rotCtx.translate(rw / 2, rh / 2);
            rotCtx.rotate((trackRotDeg * Math.PI) / 180);
            if (trackRotDeg === 90 || trackRotDeg === 270) {
              rotCtx.drawImage(frame, -rh / 2, -rw / 2, rh, rw);
            } else {
              rotCtx.drawImage(frame, -rw / 2, -rh / 2, rw, rh);
            }
            rotCtx.restore();
            drawSrc = rotCanvas;
            srcW = rw;
            srcH = rh;
          }

          renderProcessedSource(drawSrc, srcW, srcH, expCtx, ow, oh, frameTimeSec, false);
          frame.close();

          const rawOutTsUs = Math.max(0, Math.round(((frameTimeSec - startSec) / speed) * 1e6));
          const outTsUs = lastEncodedTsUs < 0 ? rawOutTsUs : Math.max(lastEncodedTsUs + 1, rawOutTsUs);
          lastEncodedTsUs = outTsUs;

          const frameDurUs = frame.duration
            ? Math.max(1000, Math.round(frame.duration / speed))
            : Math.round(1e6 / estSourceFps);

          const outFrame = new VideoFrame(expCanvas, { timestamp: outTsUs, duration: frameDurUs });
          encoder.encode(outFrame, { keyFrame: (encodedFrames % keyInterval === 0) });
          outFrame.close();

          encodedFrames++;

          // Throttle preview mirror & progress DOM writes for maximum GPU speed!
          const nowMs = performance.now();
          if (encodedFrames === 1 || encodedFrames % 10 === 0 || nowMs - lastUiUpdateMs >= 110) {
            lastUiUpdateMs = nowMs;
            if (prevCtx && prevCanvas) {
              prevCtx.drawImage(expCanvas, 0, 0, prevCanvas.width, prevCanvas.height);
            }
            const frac = clamp((frameTimeSec - startSec) / spanSec, 0, 0.99);
            const pct = 4 + frac * 94;
            const elapsedSec = Math.max(0.05, (nowMs - encodeStartWall) / 1000);
            const processedVidSec = Math.max(0.01, frameTimeSec - startSec);
            const speedX = processedVidSec / elapsedSec;
            const remSec = frac > 0.02 ? (elapsedSec * (1 - frac) / frac) : (spanSec / Math.max(1, speedX));
            vs.exportProgressPct = pct;
            vs.exportStatusText = `⚡ Mode Turbo GPU (${speedX.toFixed(1)}×) • Frame ${encodedFrames}/${estTotalFrames} • ${pct.toFixed(1)}% • Sisa ${fmtEta(remSec)}`;
            updateExportProgressUI();
          }
        } catch (err) {
          try { frame.close(); } catch (_) {}
          fatalErr = err;
        }
      },
      error: (e) => { fatalErr = e; }
    });
    decoder.configure(decConfig);

    // Phase 2: Stream MP4 samples with keyframe-safe trimming & backpressure!
    const videoQueue = [];
    let audioAddedFirst = false;
    let lastAudioTsUs = -1;
    let reachedEndLimit = false;
    let startedDecoding = false;
    let gopBuffer = [];

    mp4boxFile.onSamples = (trackId, user, samples) => {
      if (!samples || !samples.length) return;
      if (trackId === vTrack.id) {
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          videoQueue.push({
            data: s.data,
            is_sync: !!s.is_sync,
            cts: s.cts,
            dts: s.dts,
            duration: s.duration,
            timescale: s.timescale
          });
        }
        try { mp4boxFile.releaseUsedSamples(trackId, samples[samples.length - 1].number); } catch (_) {}
      } else if (audioMode === 'passthrough' && aTrack && trackId === aTrack.id) {
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          const sSec = s.cts / s.timescale;
          if (sSec < startSec - 0.025 || sSec > endSec + 0.025) continue;
          const rawTsUs = Math.max(0, Math.round((sSec - startSec) * 1e6));
          const tsUs = lastAudioTsUs < 0 ? rawTsUs : Math.max(lastAudioTsUs + 1, rawTsUs);
          lastAudioTsUs = tsUs;
          const durUs = Math.max(1000, Math.round((s.duration / s.timescale) * 1e6));
          const meta = !audioAddedFirst
            ? {
                decoderConfig: {
                  codec: aTrack.codec || 'mp4a.40.2',
                  numberOfChannels: passthroughChannels,
                  sampleRate: passthroughSampleRate,
                  description: passthroughAudioDesc
                }
              }
            : undefined;
          audioAddedFirst = true;
          try {
            muxer.addAudioChunkRaw(s.data, 'key', tsUs, durUs, meta);
          } catch (e) {
            fatalErr = e;
          }
        }
        try { mp4boxFile.releaseUsedSamples(trackId, samples[samples.length - 1].number); } catch (_) {}
      }
    };

    function waitForPipelineRoom() {
      if (fatalErr || vs.cancelExport || (decoder.decodeQueueSize <= 18 && encoder.encodeQueueSize <= 14)) {
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          decoder.ondequeue = null;
          encoder.ondequeue = null;
          clearTimeout(timer);
          resolve();
        };
        const check = () => {
          if (fatalErr || vs.cancelExport || (decoder.decodeQueueSize <= 10 && encoder.encodeQueueSize <= 8)) {
            finish();
          }
        };
        decoder.ondequeue = check;
        encoder.ondequeue = check;
        const timer = setTimeout(finish, 25);
      });
    }

    async function drainVideoQueue() {
      let idx = 0;
      while (idx < videoQueue.length && !fatalErr && !vs.cancelExport && !reachedEndLimit) {
        const s = videoQueue[idx++];
        const ctsSec = s.cts / s.timescale;
        const dtsSec = s.dts / s.timescale;

        // Stop early once safely past trimEnd (even accounting for B-frame reorder window!)
        if (dtsSec > endSec + 1.5 && ctsSec > endSec + 1.5) {
          reachedEndLimit = true;
          break;
        }

        if (!startedDecoding) {
          if (startSec <= 0.01) {
            if (!s.is_sync) continue;
            startedDecoding = true;
          } else {
            if (s.is_sync) gopBuffer = [s];
            else if (gopBuffer.length > 0) gopBuffer.push(s);

            if (ctsSec >= startSec - 0.01 && gopBuffer.length > 0) {
              startedDecoding = true;
              for (const gs of gopBuffer) {
                if (decoder.decodeQueueSize > 18 || encoder.encodeQueueSize > 14) {
                  await waitForPipelineRoom();
                }
                if (fatalErr || vs.cancelExport) break;
                decoder.decode(new EncodedVideoChunk({
                  type: gs.is_sync ? 'key' : 'delta',
                  timestamp: Math.round((gs.cts / gs.timescale) * 1e6),
                  duration: Math.max(1, Math.round((gs.duration / gs.timescale) * 1e6)),
                  data: gs.data
                }));
              }
              gopBuffer = [];
            }
            continue;
          }
        }

        if (decoder.decodeQueueSize > 18 || encoder.encodeQueueSize > 14) {
          await waitForPipelineRoom();
        }
        if (fatalErr || vs.cancelExport) break;

        decoder.decode(new EncodedVideoChunk({
          type: s.is_sync ? 'key' : 'delta',
          timestamp: Math.round((s.cts / s.timescale) * 1e6),
          duration: Math.max(1, Math.round((s.duration / s.timescale) * 1e6)),
          data: s.data
        }));
      }
      videoQueue.length = 0;
    }

    mp4boxFile.setExtractionOptions(vTrack.id, 'video', { nbSamples: 60 });
    if (audioMode === 'passthrough' && aTrack) {
      mp4boxFile.setExtractionOptions(aTrack.id, 'audio', { nbSamples: 120 });
    }
    mp4boxFile.start();
    await drainVideoQueue();

    // Stream remaining chunks from file (if moov was at front, offset < fileSize)
    while (offset < fileSize && !fatalErr && !vs.cancelExport && !reachedEndLimit) {
      const sliceBuf = await vs.videoFile.slice(offset, Math.min(fileSize, offset + CHUNK_SIZE)).arrayBuffer();
      sliceBuf.fileStart = offset;
      mp4boxFile.appendBuffer(sliceBuf);
      offset += sliceBuf.byteLength;
      await drainVideoQueue();
    }

    if (!fatalErr && !vs.cancelExport) {
      mp4boxFile.flush();
      await drainVideoQueue();
      vs.exportProgressPct = 98.5;
      vs.exportStatusText = '⚡ Mode Turbo GPU: Menyelesaikan pengemasan MP4 HD...';
      updateExportProgressUI();
      await decoder.flush();
      await encoder.flush();
    }

    try { decoder.close(); } catch (_) {}
    try { encoder.close(); } catch (_) {}

    if (vs.cancelExport) return { cancelled: true };
    if (fatalErr || encodedFrames === 0) {
      console.warn('Turbo GPU fell back to MediaRecorder:', fatalErr || '0 frames encoded');
      return null;
    }

    muxer.finalize();
    const outBlob = new Blob([muxTarget.buffer], { type: 'video/mp4' });
    const totalElapsed = Math.max(0.05, (performance.now() - startWall) / 1000);
    const achievedSpeed = spanSec / totalElapsed;

    return {
      blob: outBlob,
      ext: 'mp4',
      engineLabel: '⚡ Mode Turbo GPU (WebCodecs MP4)',
      speedRatio: achievedSpeed,
      durationSec: outDurSec,
      elapsedSec: totalElapsed.toFixed(1)
    };
  }

  async function exportWithMediaRecorder(ow, oh, startSec, endSec, fps, bps, startWall) {
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Browser ini belum mendukung perekaman video (MediaRecorder). Gunakan Chrome, Edge, atau Safari terbaru!');
    }

    const ac = ensureAudioGraph();
    if (ac && ac.state === 'suspended') {
      try { await ac.resume(); } catch (_) {}
    }

    const expCanvas = document.createElement('canvas');
    expCanvas.width = ow;
    expCanvas.height = oh;
    const expCtx = expCanvas.getContext('2d', { willReadFrequently: true, alpha: false });

    const vStream = expCanvas.captureStream(fps);
    const combined = new MediaStream();
    vStream.getVideoTracks().forEach(tr => combined.addTrack(tr));
    if (exportAudioDest && exportAudioDest.stream) {
      exportAudioDest.stream.getAudioTracks().forEach(tr => combined.addTrack(tr));
    }

    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    let chosenMime = '';
    for (const m of mimeCandidates) {
      if (MediaRecorder.isTypeSupported(m)) { chosenMime = m; break; }
    }
    const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';

    let recorder;
    try {
      recorder = chosenMime
        ? new MediaRecorder(combined, { mimeType: chosenMime, videoBitsPerSecond: bps })
        : new MediaRecorder(combined, { videoBitsPerSecond: bps });
    } catch (_) {
      recorder = new MediaRecorder(combined);
    }

    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const spanSec = Math.max(0.2, endSec - startSec);

    // FIXED v42.0: Never hang at 0% if videoEl.currentTime is ALREADY equal to startSec!
    if (Math.abs((videoEl.currentTime || 0) - startSec) > 0.03) {
      await new Promise((res) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          videoEl.removeEventListener('seeked', done);
          clearTimeout(timer);
          res();
        };
        const timer = setTimeout(done, 1500);
        videoEl.addEventListener('seeked', done);
        try { videoEl.currentTime = startSec; } catch (_) { done(); }
      });
    }

    if (musicEl && vs.musicUrl) {
      try { musicEl.currentTime = Math.max(0, Number(vs.musicOffset) || 0); } catch (_) {}
    }

    videoEl.playbackRate = vs.speed || 1.0;
    if (musicEl && vs.musicUrl) musicEl.playbackRate = 1.0;
    applyAudioParams();

    renderProcessedFrame(expCtx, ow, oh, videoEl.currentTime, false);

    const stopPromise = new Promise((resolve) => {
      recorder.onstop = () => resolve();
    });

    recorder.start(1000);
    try { await videoEl.play(); } catch (_) {}
    if (musicEl && vs.musicUrl) { try { await musicEl.play(); } catch (_) {} }

    const prevCanvas = document.getElementById('vs-preview-canvas');
    const prevCtx = prevCanvas ? prevCanvas.getContext('2d') : null;
    const recStartWall = performance.now();

    // FIXED v42.0: Bind 'ended' + 250ms safety watchdog so export can NEVER stall at 99%!
    await new Promise((resolve) => {
      let finished = false;
      let frameTicks = 0;
      const finish = () => {
        if (finished) return;
        finished = true;
        videoEl.removeEventListener('ended', finish);
        clearInterval(watchdog);
        resolve();
      };

      videoEl.addEventListener('ended', finish);
      const watchdog = setInterval(() => {
        if (vs.cancelExport || videoEl.ended || videoEl.currentTime >= endSec - 0.03) {
          finish();
        }
      }, 250);

      function pump() {
        if (finished) return;
        if (vs.cancelExport || videoEl.ended || videoEl.currentTime >= endSec - 0.03) {
          finish();
          return;
        }
        renderProcessedFrame(expCtx, ow, oh, videoEl.currentTime, false);
        frameTicks++;
        if (prevCtx && prevCanvas && (frameTicks % 3 === 1)) {
          prevCtx.drawImage(expCanvas, 0, 0, prevCanvas.width, prevCanvas.height);
        }
        const curRel = Math.max(0, videoEl.currentTime - startSec);
        const pct = clamp((curRel / spanSec) * 100, 0, 99.5);
        const remSec = Math.max(0, (endSec - videoEl.currentTime) / (vs.speed || 1));
        vs.exportProgressPct = pct;
        vs.exportStatusText = `🎞️ Mode Standar (1×) • ${fmtTime(curRel)} / ${fmtTime(spanSec)} (${pct.toFixed(1)}%) • Sisa ${fmtEta(remSec)}`;
        updateExportProgressUI();

        if (typeof videoEl.requestVideoFrameCallback === 'function') {
          videoEl.requestVideoFrameCallback(() => pump());
        } else {
          requestAnimationFrame(pump);
        }
      }
      pump();
    });

    videoEl.pause();
    if (musicEl) try { musicEl.pause(); } catch (_) {}

    if (recorder.state !== 'inactive') recorder.stop();
    await stopPromise;
    vStream.getTracks().forEach(tr => tr.stop());

    if (vs.cancelExport || chunks.length === 0) return { cancelled: true };

    const outBlob = new Blob(chunks, { type: chosenMime || 'video/webm' });
    const totalElapsed = Math.max(0.1, (performance.now() - startWall) / 1000);
    return {
      blob: outBlob,
      ext,
      engineLabel: '🎞️ Mode Standar (MediaRecorder)',
      speedRatio: spanSec / totalElapsed,
      durationSec: spanSec / (vs.speed || 1),
      elapsedSec: totalElapsed.toFixed(1)
    };
  }

  function triggerAutoDownload(url, filename) {
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { try { a.remove(); } catch (_) {} }, 150);
    } catch (_) {}
  }

  async function runUnifiedExport(customOpts) {
    if (!videoEl || !vs.videoUrl || vs.isExporting) return;
    const opts = customOpts || {};
    const isCompress = !!opts.isCompressMode;

    // Pause preview first
    vs.isPlaying = false;
    videoEl.pause();
    if (musicEl) try { musicEl.pause(); } catch (_) {}
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }

    vs.isExporting = true;
    vs.cancelExport = false;
    vs.exportProgressPct = 0;
    vs.exportEngineUsed = '';
    vs.exportStatusText = isCompress
      ? '🗜️ Menyiapkan kompresi cerdas (menjaga resolusi asli)...'
      : 'Menyiapkan mesin ekspor HD...';
    if (vs.exportResult && vs.exportResult.url) {
      try { URL.revokeObjectURL(vs.exportResult.url); } catch (_) {}
      vs.exportResult = null;
    }
    renderVideoStudio();

    const effRes = (isCompress && vs.compressKeepRes) ? 'orig' : vs.exportRes;
    const maxEdge = effRes === '1080' ? 1920 : (effRes === '720' ? 1280 : (effRes === '480' ? 854 : 0));
    const { ow, oh } = getOutputDimensions(maxEdge);
    const fps = isCompress
      ? (vs.compressCap30Fps ? 30 : 60)
      : clamp(Number(vs.exportFps) || 30, 15, 60);
    const bps = isCompress && opts.targetVideoBps
      ? Math.round(opts.targetVideoBps)
      : Math.round((Number(vs.exportBitrateMbps) || 5.0) * 1000000);
    const startWall = performance.now();
    const startSec = clamp(vs.trimStart || 0, 0, Math.max(0, vs.duration - 0.1));
    const endSec = (vs.trimEnd && vs.trimEnd > startSec) ? Math.min(vs.trimEnd, vs.duration) : vs.duration;

    try {
      // 1) Try ⚡ Mode Turbo GPU (WebCodecs + MP4Box + Mp4Muxer) first for MP4/MOV!
      let res = null;
      try {
        res = await exportWithWebCodecsTurbo(ow, oh, startSec, endSec, fps, bps, startWall, opts);
      } catch (turboErr) {
        console.warn('Turbo GPU exception -> fallback to MediaRecorder:', turboErr);
        res = null;
      }

      // 2) Graceful seamless fallback to Fixed MediaRecorder for WebM / older browsers!
      if (!res && !vs.cancelExport) {
        vs.exportStatusText = isCompress
          ? '🗜️ Mengompres dengan Mode Standar Anti-Macet...'
          : '🎞️ Beralih ke Mode Standar Anti-Macet...';
        updateExportProgressUI();
        res = await exportWithMediaRecorder(ow, oh, startSec, endSec, Math.min(fps, 30), bps, startWall);
      }

      if (res && !res.cancelled && res.blob && res.blob.size > 0) {
        const cleanBase = (vs.videoName || 'Video_Studio_AI').replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_\- ]/g, '_');
        const outUrl = URL.createObjectURL(res.blob);
        const hasActiveMasks = vs.masks.some(m => m.enabled);
        const suffix = isCompress
          ? (hasActiveMasks ? 'Bersih_Kompres' : 'Kompres_HD')
          : 'Bersih_AI';
        const outName = `${cleanBase}_${suffix}.${res.ext}`;
        const origBytes = vs.videoSize || 0;
        const savedPct = origBytes > 0 ? (((origBytes - res.blob.size) / origBytes) * 100) : 0;
        vs.exportEngineUsed = res.engineLabel;
        vs.exportResult = {
          url: outUrl,
          name: outName,
          size: res.blob.size,
          origSize: origBytes,
          savedPct,
          outDims: `${ow}×${oh}`,
          isCompress,
          mime: res.blob.type,
          durationSec: res.durationSec,
          elapsedSec: res.elapsedSec,
          engineLabel: res.engineLabel,
          speedRatio: res.speedRatio
        };
        vs.exportProgressPct = 100;
        vs.exportStatusText = isCompress && savedPct > 0
          ? `✅ Berhasil dikompres! ${fmtSize(origBytes)} ➔ ${fmtSize(res.blob.size)} (Hemat ${savedPct.toFixed(1)}%)`
          : `✅ Selesai dalam ${res.elapsedSec} dtk (${res.speedRatio.toFixed(1)}×) • ${fmtSize(res.blob.size)}`;
        if (window.sfx && sfx.playSuccess) sfx.playSuccess();
        if (vs.autoDownload) {
          triggerAutoDownload(outUrl, outName);
        }
      } else {
        vs.exportStatusText = 'Proses ekspor dibatalkan.';
      }
    } catch (err) {
      console.error('Export error:', err);
      alert('Gagal memproses video: ' + (err && err.message ? err.message : err));
      vs.exportStatusText = 'Gagal memproses video.';
    }

    vs.isExporting = false;
    vs.cancelExport = false;
    renderVideoStudio();
  }

  window.vsStartExport = async function () {
    return runUnifiedExport({ isCompressMode: false });
  };

  window.vsStartCompress = async function () {
    const plan = computeSmartCompressPlan();
    return runUnifiedExport({
      isCompressMode: true,
      highEfficiency: !!vs.compressHighProfile,
      keyframeSec: plan.keyframeSec,
      targetVideoBps: plan.targetVideoBps,
      targetAudioBps: plan.audioBps,
      forceReencodeAudio: !!vs.compressAudio96k || vs.compressPreset === 'max' || vs.compressPreset === 'custom'
    });
  };

  window.vsSetCompressPreset = function (preset) {
    vs.compressPreset = preset;
    if (preset === 'custom' && vs.videoSize > 0) {
      const defMb = Math.max(0.5, Number(((vs.videoSize / (1024 * 1024)) * 0.4).toFixed(1)));
      if (!vs.compressTargetMb || vs.compressTargetMb >= vs.videoSize / (1024 * 1024)) {
        vs.compressTargetMb = defMb;
      }
    }
    if (preset === 'quality') vs.compressAudio96k = false;
    else if (preset === 'balanced' || preset === 'max') vs.compressAudio96k = true;
    renderVideoStudio();
  };

  window.vsCancelExport = function () {
    vs.cancelExport = true;
  };

  function updateExportProgressUI() {
    const bar = document.getElementById('vs-exp-bar');
    const txt = document.getElementById('vs-exp-txt');
    if (bar) bar.style.width = `${vs.exportProgressPct.toFixed(1)}%`;
    if (txt) txt.textContent = vs.exportStatusText;
  }

  // ==========================================================================
  // 8. PUBLIC UI ACTIONS
  // ==========================================================================
  function loadVideoFile(file) {
    if (!file) return;
    ensureMediaElements();
    if (vs.videoUrl) {
      try { URL.revokeObjectURL(vs.videoUrl); } catch (_) {}
    }
    if (vs.exportResult && vs.exportResult.url) {
      try { URL.revokeObjectURL(vs.exportResult.url); } catch (_) {}
      vs.exportResult = null;
    }
    vs.videoFile = file;
    vs.videoName = file.name || 'video.mp4';
    vs.videoSize = file.size || 0;
    vs.videoUrl = URL.createObjectURL(file);
    vs.masks = [];
    vs.isPlaying = false;
    solverCache.clear();
    videoEl.src = vs.videoUrl;
    videoEl.load();
    renderVideoStudio();
  }

  window.vsHandleVideoUpload = function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    vs.isDemo = false;
    loadVideoFile(file);
  };

  window.vsHandleMusicUpload = function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    ensureMediaElements();
    if (vs.musicUrl) {
      try { URL.revokeObjectURL(vs.musicUrl); } catch (_) {}
    }
    vs.musicFile = file;
    vs.musicName = file.name || 'audio.mp3';
    vs.musicUrl = URL.createObjectURL(file);
    musicEl.src = vs.musicUrl;
    musicEl.load();
    ensureAudioGraph();
    applyAudioParams();
    renderVideoStudio();
  };

  window.vsRemoveMusic = function () {
    if (vs.musicUrl) try { URL.revokeObjectURL(vs.musicUrl); } catch (_) {}
    vs.musicFile = null; vs.musicUrl = ''; vs.musicName = '';
    if (musicEl) { musicEl.pause(); musicEl.removeAttribute('src'); }
    applyAudioParams();
    renderVideoStudio();
  };

  window.vsTogglePlay = async function () {
    if (!videoEl || !vs.videoUrl || vs.isExporting) return;
    const ac = ensureAudioGraph();
    if (ac && ac.state === 'suspended') {
      try { await ac.resume(); } catch (_) {}
    }
    if (vs.isPlaying) {
      vs.isPlaying = false;
      videoEl.pause();
      if (musicEl) try { musicEl.pause(); } catch (_) {}
    } else {
      if (vs.trimEnd > 0 && videoEl.currentTime >= vs.trimEnd - 0.05) {
        videoEl.currentTime = vs.trimStart;
      }
      videoEl.playbackRate = vs.speed || 1.0;
      applyAudioParams();
      vs.isPlaying = true;
      try { await videoEl.play(); } catch (_) {}
      if (musicEl && vs.musicUrl) {
        try {
          musicEl.currentTime = Math.max(0, (vs.musicOffset || 0) + (videoEl.currentTime - (vs.trimStart || 0)));
          await musicEl.play();
        } catch (_) {}
      }
      startPreviewLoop();
    }
    updatePlayButtonsUI();
  };

  window.vsSeekScrubber = function (val) {
    if (!videoEl || !vs.duration) return;
    const t = (Number(val) / 1000) * vs.duration;
    videoEl.currentTime = clamp(t, 0, vs.duration);
    vs.currentTime = videoEl.currentTime;
    updateTimelineUI();
  };

  window.vsNudgeTime = function (delta) {
    if (!videoEl || !vs.duration) return;
    videoEl.currentTime = clamp((videoEl.currentTime || 0) + delta, 0, vs.duration);
    vs.currentTime = videoEl.currentTime;
    updateTimelineUI();
  };

  window.vsSetTool = function (tool) {
    if (window.sfx && sfx.playClick) sfx.playClick();
    vs.activeTool = tool;
    renderVideoStudio();
  };

  window.vsSetDrawMode = function (mode) {
    vs.drawMode = mode;
    renderVideoStudio();
  };

  window.vsUndoMask = function () {
    if (!vs.masks.length) return;
    vs.masks.pop();
    solverCache.clear();
    renderOneFrameToPreview();
    renderVideoStudio();
  };

  window.vsClearMasks = function () {
    vs.masks = [];
    solverCache.clear();
    renderOneFrameToPreview();
    renderVideoStudio();
  };

  window.vsDeleteMask = function (id) {
    vs.masks = vs.masks.filter(m => m.id !== id);
    solverCache.clear();
    renderOneFrameToPreview();
    renderVideoStudio();
  };

  window.vsToggleMask = function (id) {
    const m = vs.masks.find(x => x.id === id);
    if (!m) return;
    m.enabled = !m.enabled;
    renderOneFrameToPreview();
    renderMasksListOnly();
  };

  window.vsUpdateMaskTime = function (id, field, val) {
    const m = vs.masks.find(x => x.id === id);
    if (!m) return;
    if (field === 'all') {
      m.startTime = 0; m.endTime = null;
      renderMasksListOnly();
    } else if (field === 'start') {
      m.startTime = Math.max(0, Number(val) || 0);
    } else if (field === 'end') {
      m.endTime = val === '' ? null : Math.max(0, Number(val) || 0);
    }
    renderOneFrameToPreview();
  };

  window.vsSetOriginalHold = function (flag) {
    vs.showOriginalHold = !!flag;
    renderOneFrameToPreview();
  };

  window.vsSetParam = function (key, val, needResize, needReRender) {
    vs[key] = val;
    if (key === 'featherPx') solverCache.clear();
    if (key === 'speed' && videoEl) videoEl.playbackRate = Number(val) || 1.0;
    if (['origVolume', 'origMuted', 'musicVolume', 'musicReplace', 'audioNormalize', 'eqPreset'].includes(key)) {
      applyAudioParams();
    }
    if (needResize) resizePreviewCanvas();
    renderOneFrameToPreview();
    if (needReRender) renderVideoStudio();
  };

  window.vsRotateStep = function (deg) {
    vs.rotate90 = ((vs.rotate90 || 0) + deg + 360) % 360;
    resizePreviewCanvas();
    renderOneFrameToPreview();
    renderVideoStudio();
  };

  window.vsApplyColorPreset = function (preset) {
    vs.colorPreset = preset;
    if (preset === 'normal') { vs.brightness = 100; vs.contrast = 100; vs.saturate = 100; vs.warmth = 0; vs.vignette = 0; }
    else if (preset === 'vivid') { vs.brightness = 106; vs.contrast = 112; vs.saturate = 128; vs.warmth = 4; vs.vignette = 0; }
    else if (preset === 'cinema') { vs.brightness = 96; vs.contrast = 118; vs.saturate = 92; vs.warmth = 12; vs.vignette = 32; }
    else if (preset === 'warm') { vs.brightness = 104; vs.contrast = 104; vs.saturate = 115; vs.warmth = 24; vs.vignette = 10; }
    else if (preset === 'cool') { vs.brightness = 102; vs.contrast = 108; vs.saturate = 106; vs.warmth = -22; vs.vignette = 8; }
    else if (preset === 'bw') { vs.brightness = 104; vs.contrast = 122; vs.saturate = 0; vs.warmth = 0; vs.vignette = 20; }
    renderVideoStudio();
  };

  window.vsResetTransform = function () {
    vs.tiltDeg = 0; vs.rotate90 = 0; vs.flipH = false; vs.flipV = false;
    vs.aspectRatio = 'orig'; vs.fitMode = 'cover'; vs.cropEdgePct = 0; vs.speed = 1.0;
    if (videoEl) videoEl.playbackRate = 1.0;
    resizePreviewCanvas();
    renderVideoStudio();
  };

  window.vsSetTrimHere = function (which) {
    if (!videoEl) return;
    const t = Number((videoEl.currentTime || 0).toFixed(1));
    if (which === 'start') {
      vs.trimStart = Math.min(t, Math.max(0, (vs.trimEnd || vs.duration) - 0.2));
    } else {
      vs.trimEnd = Math.max(t, (vs.trimStart || 0) + 0.2);
    }
    renderVideoStudio();
  };

  // ==========================================================================
  // 9. UI RENDERING
  // ==========================================================================
  function renderMasksListOnly() {
    const box = document.getElementById('vs-masks-list');
    if (!box) return;
    if (!vs.masks.length) {
      box.innerHTML = `<div class="vs-empty-mini">Belum ada area logo yang diarsir. Seret jari/mouse langsung di atas logo pada video untuk langsung menghapusnya!</div>`;
      return;
    }
    box.innerHTML = vs.masks.map(m => `
      <div class="vs-mask-item ${m.enabled ? '' : 'muted'}">
        <div class="vs-mi-top">
          <label class="vs-mi-chk">
            <input type="checkbox" ${m.enabled ? 'checked' : ''} onchange="vsToggleMask('${m.id}')"/>
            <strong>${m.type === 'box' ? '⬜' : '🖌️'} ${esc(m.name)}</strong>
          </label>
          <span class="vs-mi-badge">${m.endTime == null ? '♾️ Sepanjang Video' : `${fmtTime(m.startTime)} – ${fmtTime(m.endTime)}`}</span>
          <button type="button" class="vs-mi-del" onclick="vsDeleteMask('${m.id}')" title="Hapus area ini">✕</button>
        </div>
        <div class="vs-mi-time">
          <span>Aktif detik:</span>
          <input type="number" min="0" step="0.5" value="${m.startTime || 0}" onchange="vsUpdateMaskTime('${m.id}','start',this.value)"/>
          <span>s.d.</span>
          <input type="number" min="0" step="0.5" placeholder="Akhir" value="${m.endTime == null ? '' : m.endTime}" onchange="vsUpdateMaskTime('${m.id}','end',this.value)"/>
          <button type="button" class="vs-mini-btn" onclick="vsUpdateMaskTime('${m.id}','all')">♾️ Sampai Akhir</button>
        </div>
      </div>
    `).join('');
  }

  function renderToolPanelHtml() {
    if (vs.activeTool === 'logo') {
      return `
        <div class="vs-panel">
          <div class="vs-panel-head">
            <h4>🪄 Penghapus Logo / Ikon AI (Otomatis Sampai Video Berakhir!)</h4>
            <p>Cukup <strong>arsir dengan kuas</strong> atau <strong>tarik kotak</strong> tepat menutupi logo di layar video atas — AI langsung merekonstruksi latar &amp; menghapusnya di semua frame!</p>
          </div>

          <div class="vs-btn-row">
            <button type="button" class="vs-chip-btn ${vs.drawMode === 'brush' ? 'active' : ''}" onclick="vsSetDrawMode('brush')">🖌️ Kuas Arsir</button>
            <button type="button" class="vs-chip-btn ${vs.drawMode === 'box' ? 'active' : ''}" onclick="vsSetDrawMode('box')">⬜ Kotak Logo</button>
            <button type="button" class="vs-chip-btn" onclick="vsUndoMask()" ${vs.masks.length ? '' : 'disabled'}>↩️ Undo</button>
            <button type="button" class="vs-chip-btn danger" onclick="vsClearMasks()" ${vs.masks.length ? '' : 'disabled'}>🗑️ Hapus Semua</button>
          </div>

          ${vs.drawMode === 'brush' ? `
            <div class="vs-slider-row">
              <label>🖌️ Ukuran Kuas Arsir: <strong id="vs-lbl-brush">${vs.brushSizePx} px</strong></label>
              <input type="range" min="8" max="64" value="${vs.brushSizePx}" oninput="vs.brushSizePx=Number(this.value); document.getElementById('vs-lbl-brush').textContent=this.value+' px';"/>
            </div>
          ` : ''}

          <div class="vs-field-group">
            <label class="vs-sub-lbl">🧠 Pilih Mesin Penghapus AI (Coba Ganti untuk Hasil Paling Bersih!):</label>
            <div class="vs-mode-grid">
              <button type="button" class="vs-mode-card ${vs.inpaintMode === 'ai-inpaint' ? 'active' : ''}" onclick="vsSetParam('inpaintMode','ai-inpaint',false,true)">
                <strong>🧠 AI Inpaint Difusi</strong>
                <span>8-Arah gradien + Laplace + tekstur grain alami (Terbaik untuk langit, gradasi, &amp; video umum)</span>
              </button>
              <button type="button" class="vs-mode-card ${vs.inpaintMode === 'smart-clone' ? 'active' : ''}" onclick="vsSetParam('inpaintMode','smart-clone',false,true)">
                <strong>🎯 Smart Clone Latar</strong>
                <span>Salin tekstur sekitar + samakan cahaya otomatis (Terbaik untuk dinding, rumput, slide &amp; pola!)</span>
              </button>
              <button type="button" class="vs-mode-card ${vs.inpaintMode === 'smooth' ? 'active' : ''}" onclick="vsSetParam('inpaintMode','smooth',false,true)">
                <strong>🌫️ Haluskan Cepat</strong>
                <span>Paling ringan untuk video durasi panjang di HP RAM kecil</span>
              </button>
            </div>
          </div>

          ${vs.inpaintMode === 'smart-clone' ? `
            <div class="vs-btn-row">
              <span class="vs-inline-lbl">Arah Sampel Latar:</span>
              ${[['auto','✨ Otomatis'],['top','⬆️ Atas'],['bottom','⬇️ Bawah'],['left','⬅️ Kiri'],['right','➡️ Kanan']].map(([k, lb]) =>
                `<button type="button" class="vs-mini-pill ${vs.cloneDir === k ? 'active' : ''}" onclick="vsSetParam('cloneDir','${k}',false,true)">${lb}</button>`
              ).join('')}
            </div>
          ` : ''}

          <div class="vs-two-col">
            <div class="vs-slider-row">
              <label>✨ Kehalusan Tepi (Anti-Batas Kotak): <strong id="vs-lbl-feather">${vs.featherPx} px</strong></label>
              <input type="range" min="1" max="12" value="${vs.featherPx}" oninput="document.getElementById('vs-lbl-feather').textContent=this.value+' px'; vsSetParam('featherPx',Number(this.value),false,false);"/>
            </div>
            <div class="vs-toggle-row">
              <label class="vs-chk-label">
                <input type="checkbox" ${vs.showMaskOverlay ? 'checked' : ''} onchange="vsSetParam('showMaskOverlay',this.checked,false,false)"/>
                <span>Tampilkan Garis Arsir di Preview (Tidak ikut diekspor)</span>
              </label>
            </div>
          </div>

          <div class="vs-field-group">
            <label class="vs-sub-lbl">📋 Daftar Area Logo Aktif (${vs.masks.length} Area — Bisa Tambah Lebih dari 1 Logo!):</label>
            <div id="vs-masks-list" class="vs-masks-list"></div>
          </div>
        </div>
      `;
    }

    if (vs.activeTool === 'compress') {
      const plan = computeSmartCompressPlan();
      const turboReady = canUseTurboWebCodecsSync(vs.videoFile);
      const savedBytes = Math.max(0, plan.origSpanBytes - plan.estOutBytes);
      const origMbps = (plan.origTotalBps / 1000000).toFixed(2);
      const targetMbps = (plan.targetVideoBps / 1000000).toFixed(2);
      return `
        <div class="vs-panel">
          <div class="vs-panel-head">
            <h4>🗜️ Kompres Ukuran MB / GB Video (Jaga Resolusi &amp; Kualitas Gambar!)</h4>
            <p>Kecilkan ukuran file video puluhan MB hingga bergiga-giga menjadi jauh lebih hemat ruang <strong>tanpa menurunkan resolusi layar (${vs.videoWidth}×${vs.videoHeight})</strong> menggunakan kompresi pintar <strong>H.264 High Profile (CABAC + Variable Bitrate)</strong>!</p>
          </div>

          <div class="vs-comp-compare-strip">
            <div class="vs-cc-box orig">
              <span class="vs-cc-lbl">📦 Ukuran Asli</span>
              <strong>${fmtSize(plan.origSpanBytes)}</strong>
              <small>${vs.videoWidth}×${vs.videoHeight} • ~${origMbps} Mbps</small>
            </div>
            <div class="vs-cc-arrow">➔</div>
            <div class="vs-cc-box est">
              <span class="vs-cc-lbl">🗜️ Perkiraan Hasil</span>
              <strong>${fmtSize(plan.estOutBytes)}</strong>
              <small>${vs.compressKeepRes ? `🔒 Tetap ${vs.videoWidth}×${vs.videoHeight}` : 'Ikuti Resolusi Ekspor'} • ~${targetMbps} Mbps</small>
            </div>
            <div class="vs-cc-box save">
              <span class="vs-cc-lbl">✨ Perkiraan Hemat</span>
              <strong>${plan.estSavingsPct > 0 ? `-${plan.estSavingsPct.toFixed(0)}%` : 'Optimal'}</strong>
              <small>${savedBytes > 0 ? `Hemat ~${fmtSize(savedBytes)}` : 'Sudah sangat ringkas'}</small>
            </div>
          </div>

          <div class="vs-field-group">
            <label class="vs-sub-lbl">🎚️ Pilih Level Kompresi Pintar (Semua Menjaga Resolusi Asli!):</label>
            <div class="vs-comp-preset-grid">
              <button type="button" class="vs-mode-card ${vs.compressPreset === 'quality' ? 'active' : ''}" onclick="vsSetCompressPreset('quality')">
                <strong>✨ Jaga Kualitas Maksimal</strong>
                <span>Hemat ~35%–50% • Detail &amp; ketajaman hampir tak terbedakan dari file asli!</span>
              </button>
              <button type="button" class="vs-mode-card ${vs.compressPreset === 'balanced' ? 'active' : ''}" onclick="vsSetCompressPreset('balanced')">
                <strong>⚖️ Seimbang Pro (Rekomendasi)</strong>
                <span>Hemat ~55%–75% • Paling pas untuk video HP/rekaman GB agar jadi MB ringan tapi tetap tajam!</span>
              </button>
              <button type="button" class="vs-mode-card ${vs.compressPreset === 'max' ? 'active' : ''}" onclick="vsSetCompressPreset('max')">
                <strong>📦 Hemat Ruang Maksimal</strong>
                <span>Hemat ~70%–85% • Ukuran sekecil mungkin sambil tetap mempertahankan resolusi asli!</span>
              </button>
              <button type="button" class="vs-mode-card ${vs.compressPreset === 'custom' ? 'active' : ''}" onclick="vsSetCompressPreset('custom')">
                <strong>🎯 Target Ukuran Sendiri (MB)</strong>
                <span>Tentukan sendiri ingin jadi berapa MB (misal 15 MB untuk WA / 50 MB / 200 MB)!</span>
              </button>
            </div>
          </div>

          ${vs.compressPreset === 'custom' ? `
            <div class="vs-audio-card">
              <div class="vs-two-col">
                <div class="vs-slider-row">
                  <label>🎯 Target Ukuran Video Output (dalam MB):</label>
                  <input type="number" min="0.5" max="10000" step="0.5" value="${vs.compressTargetMb}" onchange="vsSetParam('compressTargetMb',Math.max(0.5,Number(this.value)||10),false,true)"/>
                </div>
                <div class="vs-btn-row" style="align-items:flex-end;">
                  ${[10, 25, 50, 100, 250].map(mb =>
                    `<button type="button" class="vs-mini-pill ${Number(vs.compressTargetMb) === mb ? 'active' : ''}" onclick="vsSetParam('compressTargetMb',${mb},false,true)">${mb} MB</button>`
                  ).join('')}
                </div>
              </div>
            </div>
          ` : ''}

          <div class="vs-comp-quality-note tier-${plan.qualityTier}">
            ${plan.qualityNote}
          </div>

          <div class="vs-audio-card">
            <strong style="display:block;margin-bottom:6px;">🛡️ Pengaman Kualitas &amp; Resolusi</strong>
            <div class="vs-two-col">
              <label class="vs-chk-label">
                <input type="checkbox" ${vs.compressKeepRes ? 'checked' : ''} onchange="vsSetParam('compressKeepRes',this.checked,false,true)"/>
                <span>🔒 <strong>Kunci Resolusi Asli (${vs.videoWidth}×${vs.videoHeight})</strong> — Jangan perkecil ukuran layar!</span>
              </label>
              <label class="vs-chk-label">
                <input type="checkbox" ${vs.compressHighProfile ? 'checked' : ''} onchange="vsSetParam('compressHighProfile',this.checked,false,false)"/>
                <span>✨ <strong>H.264 High Profile (CABAC + VBR)</strong> — Gambar lebih tajam di bitrate lebih kecil</span>
              </label>
              <label class="vs-chk-label">
                <input type="checkbox" ${vs.compressAudio96k ? 'checked' : ''} onchange="vsSetParam('compressAudio96k',this.checked,false,true)"/>
                <span>🎧 <strong>Optimalkan Audio ke 96 kbps AAC</strong> — Suara tetap jernih, hemat ekstra MB!</span>
              </label>
              <label class="vs-chk-label">
                <input type="checkbox" ${vs.compressCap30Fps ? 'checked' : ''} onchange="vsSetParam('compressCap30Fps',this.checked,false,false)"/>
                <span>🎞️ <strong>Batasi ke 30 FPS</strong> (Khusus video 60 FPS agar makin hemat &amp; cepat)</span>
              </label>
            </div>
            <label class="vs-chk-label" style="margin-top:8px;">
              <input type="checkbox" ${vs.autoDownload ? 'checked' : ''} onchange="vsSetParam('autoDownload',this.checked,false,false)"/>
              <span>⬇️ Otomatis langsung unduh file hasil kompresi ke perangkat begitu selesai</span>
            </label>
          </div>

          ${vs.masks.some(m => m.enabled) ? `
            <div class="vs-turbo-banner turbo-on" style="margin-bottom:6px;">
              🪄 <strong>Bonus Sekali Jalan:</strong> ${vs.masks.filter(m => m.enabled).length} area arsir logo aktif juga otomatis ikut terhapus bersih saat kompresi!
            </div>
          ` : ''}

          ${vs.isExporting ? `
            <div class="vs-progress-box">
              <div class="vs-progress-track"><div id="vs-exp-bar" class="vs-progress-fill" style="width:${vs.exportProgressPct.toFixed(1)}%"></div></div>
              <div class="vs-progress-meta">
                <span id="vs-exp-txt">${esc(vs.exportStatusText)}</span>
                <button type="button" class="vs-mini-btn danger" onclick="vsCancelExport()">⏹️ Batalkan</button>
              </div>
              <small style="opacity:0.8;">💡 Biarkan tab ini tetap terbuka selama kompresi berlangsung. 100% lokal tanpa upload &amp; tanpa batas GB!</small>
            </div>
          ` : `
            <button type="button" class="vs-export-big-btn vs-compress-big-btn" onclick="vsStartCompress()">
              ${turboReady ? '🗜️⚡ Kompres Ukuran Video Sekarang (Mode Turbo GPU • Jaga Resolusi!)' : '🗜️ Kompres Ukuran Video Sekarang (Jaga Resolusi • Gratis Tanpa Batas!)'}
            </button>
          `}

          ${renderExportResultBoxHtml()}
        </div>
      `;
    }

    if (vs.activeTool === 'balance') {
      return `
        <div class="vs-panel">
          <div class="vs-panel-head">
            <h4>📐 Seimbangkan Video, Luruskan Horizon, Potong &amp; Kecepatan</h4>
            <p>Luruskan video yang miring, aktifkan garis bantu grid, atur rasio layar TikTok/YouTube, potong durasi, atau ubah kecepatan putar!</p>
          </div>

          <div class="vs-slider-row">
            <label>⚖️ Luruskan Kemiringan (Seimbangkan Horizon): <strong id="vs-lbl-tilt">${vs.tiltDeg > 0 ? '+' : ''}${vs.tiltDeg}°</strong></label>
            <input type="range" min="-15" max="15" step="0.5" value="${vs.tiltDeg}" oninput="document.getElementById('vs-lbl-tilt').textContent=(this.value>0?'+':'')+this.value+'°'; vsSetParam('tiltDeg',Number(this.value),false,false);"/>
          </div>

          <div class="vs-two-col">
            <label class="vs-chk-label">
              <input type="checkbox" ${vs.autoZoomTilt ? 'checked' : ''} onchange="vsSetParam('autoZoomTilt',this.checked,false,false)"/>
              <span>🔍 Auto-Zoom Anti Sudut Hitam saat diluruskan</span>
            </label>
            <label class="vs-chk-label">
              <input type="checkbox" ${vs.showGrid ? 'checked' : ''} onchange="vsSetParam('showGrid',this.checked,false,false)"/>
              <span>⊞ Tampilkan Garis Grid Bantu Lurus</span>
            </label>
          </div>

          <div class="vs-btn-row">
            <button type="button" class="vs-chip-btn" onclick="vsRotateStep(-90)">↺ Putar -90°</button>
            <button type="button" class="vs-chip-btn" onclick="vsRotateStep(90)">↻ Putar +90° (${vs.rotate90}°)</button>
            <button type="button" class="vs-chip-btn ${vs.flipH ? 'active' : ''}" onclick="vsSetParam('flipH',!vs.flipH,false,true)">↔ Cermin H</button>
            <button type="button" class="vs-chip-btn ${vs.flipV ? 'active' : ''}" onclick="vsSetParam('flipV',!vs.flipV,false,true)">↕ Cermin V</button>
            <button type="button" class="vs-chip-btn danger" onclick="vsResetTransform()">🔄 Reset</button>
          </div>

          <div class="vs-field-group">
            <label class="vs-sub-lbl">📱 Rasio Layar &amp; Pemotongan Tepi:</label>
            <div class="vs-btn-row">
              ${[['orig','Asli'],['16:9','16:9 YouTube'],['9:16','9:16 TikTok/Reels'],['1:1','1:1 Kotak'],['4:5','4:5 Feed']].map(([k, lb]) =>
                `<button type="button" class="vs-mini-pill ${vs.aspectRatio === k ? 'active' : ''}" onclick="vsSetParam('aspectRatio','${k}',true,true)">${lb}</button>`
              ).join('')}
              <button type="button" class="vs-mini-pill ${vs.fitMode === 'cover' ? 'active' : ''}" onclick="vsSetParam('fitMode', vs.fitMode==='cover'?'contain':'cover', false, true)">
                ${vs.fitMode === 'cover' ? '🖼️ Penuh (Cover)' : '📦 Utuh (Contain)'}
              </button>
            </div>
            <div class="vs-slider-row">
              <label>✂️ Zoom / Potong Pinggiran (Hapus Logo di Ujung Tepi): <strong id="vs-lbl-crop">${vs.cropEdgePct}%</strong></label>
              <input type="range" min="0" max="15" step="1" value="${vs.cropEdgePct}" oninput="document.getElementById('vs-lbl-crop').textContent=this.value+'%'; vsSetParam('cropEdgePct',Number(this.value),false,false);"/>
            </div>
          </div>

          <div class="vs-field-group">
            <label class="vs-sub-lbl">✂️ Potong Durasi Video (Trim) &amp; Kecepatan:</label>
            <div class="vs-trim-grid">
              <div class="vs-trim-box">
                <span>Mulai (detik):</span>
                <input type="number" min="0" max="${vs.duration.toFixed(1)}" step="0.1" value="${(vs.trimStart || 0).toFixed(1)}" onchange="vsSetParam('trimStart',Math.max(0,Number(this.value)||0),false,true)"/>
                <button type="button" class="vs-mini-btn" onclick="vsSetTrimHere('start')">📍 Set di Posisi Ini</button>
              </div>
              <div class="vs-trim-box">
                <span>Akhir (detik):</span>
                <input type="number" min="0" max="${vs.duration.toFixed(1)}" step="0.1" value="${(vs.trimEnd || vs.duration || 0).toFixed(1)}" onchange="vsSetParam('trimEnd',Math.min(vs.duration,Number(this.value)||vs.duration),false,true)"/>
                <button type="button" class="vs-mini-btn" onclick="vsSetTrimHere('end')">📍 Set di Posisi Ini</button>
              </div>
            </div>
            <div class="vs-btn-row" style="margin-top:8px;">
              <span class="vs-inline-lbl">⚡ Kecepatan:</span>
              ${[0.5, 0.75, 1.0, 1.25, 1.5, 2.0].map(sp =>
                `<button type="button" class="vs-mini-pill ${vs.speed === sp ? 'active' : ''}" onclick="vsSetParam('speed',${sp},false,true)">${sp}×</button>`
              ).join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (vs.activeTool === 'color') {
      return `
        <div class="vs-panel">
          <div class="vs-panel-head">
            <h4>🎨 Seimbangkan Warna &amp; Pencahayaan Video (AI Balance)</h4>
            <p>Klik 1 tombol <strong>Auto Seimbangkan Warna</strong> untuk memperbaiki video terlalu gelap/pucat secara otomatis, atau atur manual real-time!</p>
          </div>

          <div class="vs-btn-row">
            <button type="button" class="vs-primary-btn" onclick="vsAutoColorBalance()">✨ Auto Seimbangkan Warna (AI Balance)</button>
            ${[['normal','Normal'],['vivid','✨ Cerah Jernih'],['cinema','🎬 Sinematik'],['warm','☀️ Hangat'],['cool','❄️ Sejuk'],['bw','🖤 Hitam Putih']].map(([k, lb]) =>
              `<button type="button" class="vs-mini-pill ${vs.colorPreset === k ? 'active' : ''}" onclick="vsApplyColorPreset('${k}')">${lb}</button>`
            ).join('')}
          </div>

          <div class="vs-two-col">
            <div class="vs-slider-row">
              <label>☀️ Kecerahan (Brightness): <strong id="vs-lbl-br">${vs.brightness}%</strong></label>
              <input type="range" min="50" max="150" value="${vs.brightness}" oninput="document.getElementById('vs-lbl-br').textContent=this.value+'%'; vsSetParam('brightness',Number(this.value),false,false);"/>
            </div>
            <div class="vs-slider-row">
              <label>🌗 Kontras (Contrast): <strong id="vs-lbl-ct">${vs.contrast}%</strong></label>
              <input type="range" min="50" max="150" value="${vs.contrast}" oninput="document.getElementById('vs-lbl-ct').textContent=this.value+'%'; vsSetParam('contrast',Number(this.value),false,false);"/>
            </div>
            <div class="vs-slider-row">
              <label>🌈 Saturasi Warna: <strong id="vs-lbl-st">${vs.saturate}%</strong></label>
              <input type="range" min="0" max="200" value="${vs.saturate}" oninput="document.getElementById('vs-lbl-st').textContent=this.value+'%'; vsSetParam('saturate',Number(this.value),false,false);"/>
            </div>
            <div class="vs-slider-row">
              <label>🌡️ Suhu Warna (Dingin ↔ Hangat): <strong id="vs-lbl-wm">${vs.warmth > 0 ? '+' : ''}${vs.warmth}</strong></label>
              <input type="range" min="-40" max="40" value="${vs.warmth}" oninput="document.getElementById('vs-lbl-wm').textContent=(this.value>0?'+':'')+this.value; vsSetParam('warmth',Number(this.value),false,false);"/>
            </div>
          </div>

          <div class="vs-slider-row">
            <label>🎞️ Vinyet Sinematik: <strong id="vs-lbl-vg">${vs.vignette}%</strong></label>
            <input type="range" min="0" max="70" value="${vs.vignette}" oninput="document.getElementById('vs-lbl-vg').textContent=this.value+'%'; vsSetParam('vignette',Number(this.value),false,false);"/>
          </div>
        </div>
      `;
    }

    if (vs.activeTool === 'audio') {
      return `
        <div class="vs-panel">
          <div class="vs-panel-head">
            <h4>🔊 Ubah Audio, Tambah Musik &amp; Seimbangkan Suara</h4>
            <p>Bisukan suara asli, perbesar suara pelan hingga 200%, ganti/gabung dengan lagu atau rekaman dubbing baru, serta aktifkan penyeimbang suara otomatis!</p>
          </div>

          <div class="vs-audio-card">
            <div class="vs-ac-head">
              <strong>🎙️ Audio Asli Video</strong>
              <button type="button" class="vs-mini-pill ${vs.origMuted ? 'active' : ''}" onclick="vsSetParam('origMuted',!vs.origMuted,false,true)">
                ${vs.origMuted ? '🔇 Sedang Dibisukan' : '🔊 Aktif (Klik untuk Bisu)'}
              </button>
            </div>
            <div class="vs-slider-row">
              <label>Volume Suara Asli: <strong id="vs-lbl-ovol">${vs.origMuted ? '0% (Bisu)' : vs.origVolume + '%'}</strong></label>
              <input type="range" min="0" max="200" value="${vs.origVolume}" ${vs.origMuted ? 'disabled' : ''} oninput="document.getElementById('vs-lbl-ovol').textContent=this.value+'%'; vsSetParam('origVolume',Number(this.value),false,false);"/>
            </div>
          </div>

          <div class="vs-audio-card">
            <div class="vs-ac-head">
              <strong>🎵 Ganti / Tambah Audio Baru (MP3, WAV, M4A, OGG)</strong>
              ${vs.musicUrl ? `<button type="button" class="vs-mini-btn danger" onclick="vsRemoveMusic()">🗑️ Hapus Audio</button>` : ''}
            </div>
            <label class="vs-upload-inline">
              <input type="file" accept="audio/*" onchange="vsHandleMusicUpload(this)"/>
              <span>📂 ${vs.musicName ? 'Ganti File: ' + esc(vs.musicName) : 'Pilih File Musik / Suara Dubbing dari Perangkat'}</span>
            </label>
            ${vs.musicUrl ? `
              <div class="vs-btn-row" style="margin-top:8px;">
                <button type="button" class="vs-mini-pill ${!vs.musicReplace ? 'active' : ''}" onclick="vsSetParam('musicReplace',false,false,true)">🎧 Gabung (Suara Asli + Musik)</button>
                <button type="button" class="vs-mini-pill ${vs.musicReplace ? 'active' : ''}" onclick="vsSetParam('musicReplace',true,false,true)">🔁 Ganti Total Audio Asli</button>
              </div>
              <div class="vs-two-col" style="margin-top:6px;">
                <div class="vs-slider-row">
                  <label>Volume Audio Baru: <strong id="vs-lbl-mvol">${vs.musicVolume}%</strong></label>
                  <input type="range" min="0" max="200" value="${vs.musicVolume}" oninput="document.getElementById('vs-lbl-mvol').textContent=this.value+'%'; vsSetParam('musicVolume',Number(this.value),false,false);"/>
                </div>
                <div class="vs-slider-row">
                  <label>Mulai Audio Baru dari Detik ke-: <strong>${vs.musicOffset} dtk</strong></label>
                  <input type="number" min="0" step="1" value="${vs.musicOffset}" onchange="vsSetParam('musicOffset',Math.max(0,Number(this.value)||0),false,false)"/>
                </div>
              </div>
            ` : ''}
          </div>

          <div class="vs-audio-card">
            <div class="vs-ac-head">
              <strong>🎚️ Penyeimbang Suara &amp; Equalizer (Web Audio Realtime)</strong>
            </div>
            <label class="vs-chk-label" style="margin-bottom:8px;">
              <input type="checkbox" ${vs.audioNormalize ? 'checked' : ''} onchange="vsSetParam('audioNormalize',this.checked,false,false)"/>
              <span>⚖️ Aktifkan Auto-Normalizer / Compressor (Seimbangkan suara pelan &amp; cegah suara pecah!)</span>
            </label>
            <div class="vs-btn-row">
              ${[['normal','🎚️ Normal'],['voice','🎙️ Suara Jelas (Podcast)'],['bass','🎸 Bass Mantap'],['soft','✨ Kurangi Desis']].map(([k, lb]) =>
                `<button type="button" class="vs-mini-pill ${vs.eqPreset === k ? 'active' : ''}" onclick="vsSetParam('eqPreset','${k}',false,true)">${lb}</button>`
              ).join('')}
            </div>
          </div>
        </div>
      `;
    }

    // Export & Text Overlay tab
    const trimSpan = Math.max(0, ((vs.trimEnd || vs.duration) - (vs.trimStart || 0)) / (vs.speed || 1));
    const turboReady = canUseTurboWebCodecsSync(vs.videoFile);
    return `
      <div class="vs-panel">
        <div class="vs-panel-head">
          <h4>📝 Tambah Teks Sendiri &amp; ⚡ Ekspor Video Turbo Tanpa Batas</h4>
          <p>Semua proses rendering dilakukan langsung di perangkatmu — <strong>tanpa batasan menit, tanpa batas penyimpanan server, &amp; tanpa watermark aplikasi!</strong></p>
        </div>

        <div class="vs-turbo-banner ${turboReady ? 'turbo-on' : 'turbo-std'}">
          ${turboReady
            ? `⚡ <strong>Mode Turbo GPU Aktif (WebCodecs MP4)</strong> — Langsung pakai akselerasi GPU/WebCodecs (jauh lebih cepat dari rekam 1× biasa + audio passthrough instan tanpa re-encode!). <em>Tips: pilih 720p/480p untuk video panjang agar makin ngebut!</em>`
            : `🎞️ <strong>Mode Standar Anti-Macet</strong> — Video ini bukan MP4 (atau browser belum mendukung WebCodecs), jadi dirender real-time 1×. <em>Tips: pakai file .MP4 agar ⚡ Mode Turbo GPU aktif!</em>`
          }
        </div>

        <div class="vs-audio-card">
          <strong style="display:block;margin-bottom:6px;">📝 Teks / Judul Sendiri di Video (Opsional)</strong>
          <div class="vs-two-col">
            <input type="text" class="vs-text-input" value="${esc(vs.overlayText)}" placeholder="Contoh: @NamaChannelKamu (kosongkan jika tidak perlu)" oninput="vsSetParam('overlayText',this.value,false,false)"/>
            <div class="vs-btn-row" style="margin:0;">
              <input type="color" value="${vs.overlayColor}" onchange="vsSetParam('overlayColor',this.value,false,false)" title="Warna Teks" style="height:36px;width:44px;border-radius:8px;border:1px solid #475569;cursor:pointer;"/>
              ${[['top','Atas'],['center','Tengah'],['bottom','Bawah']].map(([k, lb]) =>
                `<button type="button" class="vs-mini-pill ${vs.overlayPos === k ? 'active' : ''}" onclick="vsSetParam('overlayPos','${k}',false,true)">${lb}</button>`
              ).join('')}
            </div>
          </div>
        </div>

        <div class="vs-audio-card">
          <strong style="display:block;margin-bottom:8px;">⚙️ Pengaturan Ekspor Video</strong>
          <div class="vs-three-col">
            <div>
              <label class="vs-small-lbl">Resolusi Output</label>
              <select class="vs-select" onchange="vsSetParam('exportRes',this.value,false,false)">
                <option value="orig" ${vs.exportRes === 'orig' ? 'selected' : ''}>Asli (${vs.videoWidth}×${vs.videoHeight})</option>
                <option value="1080" ${vs.exportRes === '1080' ? 'selected' : ''}>1080p Full HD</option>
                <option value="720" ${vs.exportRes === '720' ? 'selected' : ''}>720p HD (⚡ Cepat &amp; Tajam)</option>
                <option value="480" ${vs.exportRes === '480' ? 'selected' : ''}>480p Ringan (⚡ Super Ngebut)</option>
              </select>
            </div>
            <div>
              <label class="vs-small-lbl">Frame Rate (FPS)</label>
              <select class="vs-select" onchange="vsSetParam('exportFps',Number(this.value),false,false)">
                <option value="30" ${vs.exportFps === 30 ? 'selected' : ''}>30 FPS (Standar Halus)</option>
                <option value="24" ${vs.exportFps === 24 ? 'selected' : ''}>24 FPS (Sinematik Ringan)</option>
                <option value="60" ${vs.exportFps === 60 ? 'selected' : ''}>60 FPS (Ekstra Mulus)</option>
              </select>
            </div>
            <div>
              <label class="vs-small-lbl">Kualitas Video</label>
              <select class="vs-select" onchange="vsSetParam('exportBitrateMbps',Number(this.value),false,false)">
                <option value="8" ${vs.exportBitrateMbps === 8 ? 'selected' : ''}>Tinggi (8 Mbps • Super Tajam)</option>
                <option value="5" ${vs.exportBitrateMbps === 5 ? 'selected' : ''}>Standar HD (5 Mbps)</option>
                <option value="2.5" ${vs.exportBitrateMbps === 2.5 ? 'selected' : ''}>Hemat Memori (2.5 Mbps)</option>
              </select>
            </div>
          </div>

          <label class="vs-chk-label" style="margin-top:8px;">
            <input type="checkbox" ${vs.autoDownload ? 'checked' : ''} onchange="vsSetParam('autoDownload',this.checked,false,false)"/>
            <span>⬇️ Otomatis langsung unduh file video ke perangkat begitu selesai diproses</span>
          </label>

          <div class="vs-summary-strip">
            <span>🪄 Area Logo Dihapus: <strong>${vs.masks.filter(m => m.enabled).length}</strong></span>
            <span>⏱️ Durasi Output: <strong>${fmtTime(trimSpan)}</strong></span>
            <span>🔊 Audio: <strong>${vs.musicUrl ? (vs.musicReplace ? 'Ganti Audio Baru' : 'Mix Asli + Musik') : (vs.origMuted ? 'Bisu' : (isAudioEdited() ? 'Asli + EQ/Vol' : 'Asli Lossless'))}</strong></span>
            <span>🚀 Mesin: <strong>${turboReady ? '⚡ Turbo GPU' : '🎞️ Standar'}</strong></span>
          </div>

          ${vs.isExporting ? `
            <div class="vs-progress-box">
              <div class="vs-progress-track"><div id="vs-exp-bar" class="vs-progress-fill" style="width:${vs.exportProgressPct.toFixed(1)}%"></div></div>
              <div class="vs-progress-meta">
                <span id="vs-exp-txt">${esc(vs.exportStatusText)}</span>
                <button type="button" class="vs-mini-btn danger" onclick="vsCancelExport()">⏹️ Batalkan</button>
              </div>
              <small style="opacity:0.8;">💡 Biarkan tab ini tetap terbuka selama proses render agar akselerasi GPU berjalan maksimal.</small>
            </div>
          ` : `
            <button type="button" class="vs-export-big-btn" onclick="vsStartExport()">
              ${turboReady ? '⚡ Proses &amp; Simpan Video Bersih (Mode Turbo GPU!)' : '🎬 Proses &amp; Simpan Video Bersih Sekarang (Gratis Tanpa Batas!)'}
            </button>
          `}

          ${renderExportResultBoxHtml()}
        </div>
      </div>
    `;
  }

  function renderExportResultBoxHtml() {
    if (!vs.exportResult) return '';
    const r = vs.exportResult;
    const showSavings = r.origSize > 0 && r.savedPct > 1;
    return `
      <div class="vs-result-box">
        <div class="vs-res-head">
          <strong>
            ${r.isCompress ? '🗜️ Video Berhasil Dikompres!' : '✅ Video Bersih Berhasil Dibuat!'}
            ${showSavings ? `<span class="vs-save-pill">📉 Hemat ${r.savedPct.toFixed(1)}% (${fmtSize(r.origSize)} ➔ ${fmtSize(r.size)})</span>` : ''}
            ${r.speedRatio >= 1.5 ? `<span class="vs-speed-pill">⚡ ${r.speedRatio.toFixed(1)}× Lebih Cepat!</span>` : ''}
          </strong>
          <span>${esc(r.engineLabel || '')} • Resolusi <strong>${esc(r.outDims || `${vs.videoWidth}×${vs.videoHeight}`)}</strong> • ${fmtSize(r.size)} • Durasi ${fmtTime(r.durationSec)} • Selesai dalam <strong>${r.elapsedSec} dtk</strong></span>
        </div>
        <video src="${r.url}" controls playsinline class="vs-result-player"></video>
        <a href="${r.url}" download="${esc(r.name)}" class="vs-download-btn">
          ⬇️ Unduh Video (${esc(r.name)})
        </a>
      </div>
    `;
  }

  window.renderVideoStudio = function () {
    ensureMediaElements();
    const root = document.getElementById('video-studio-content-area');
    if (!root) return;

    const hasVideo = !!vs.videoUrl;

    root.innerHTML = `
      <div class="vs-shell">
        <!-- HERO HEADER -->
        <header class="vs-hero">
          <div class="vs-hero-left">
            <span class="vs-badge-pill">✨ 100% LOKAL DI PERANGKAT • 0 BATAS MENIT • 0 BATAS PENYIMPANAN</span>
            <h2>🎬 Studio Video AI, Kompres MB/GB &amp; Penghapus Logo</h2>
            <p>Arsir logo/ikon dengan kuas ➔ hilang bersih sepanjang video + <strong>kompres ukuran MB/GB tanpa menurunkan resolusi &amp; ketajaman</strong> + edit audio, luruskan video miring, warna AI &amp; ekspor Turbo GPU!</p>
          </div>
          <div class="vs-hero-actions">
            <label class="vs-upload-main-btn">
              <input type="file" accept="video/*" onchange="vsHandleVideoUpload(this)"/>
              <span>📂 ${hasVideo ? 'Ganti Video Lain' : 'Pilih Video dari Perangkat'}</span>
            </label>
            <button type="button" id="vs-demo-btn" class="vs-demo-btn" onclick="vsGenerateDemoVideo()">
              🎬 Coba Video Demo (Ada Logo Uji)
            </button>
          </div>
        </header>

        ${!hasVideo ? `
          <div class="vs-drop-empty">
            <div class="vs-de-ico">🎬✨</div>
            <h3>Pilih Video Apa Saja (MP4, WebM, MOV) — Berapa Pun Durasinya!</h3>
            <p>File video kamu diproses langsung di browser perangkat sendiri (tidak pernah diupload ke internet), jadi <strong>tidak ada batasan menit, tidak ada kuota penyimpanan cloud, &amp; 100% menjaga privasi</strong>.</p>
            <div class="vs-feat-pills">
              <span>🪄 Arsir Logo ➔ Hilang Sepanjang Video</span>
              <span>🗜️ Kompres MB/GB Jaga Resolusi &amp; Kualitas</span>
              <span>⚡ Ekspor Mode Turbo GPU (WebCodecs MP4)</span>
              <span>🔊 Ganti / Gabung Audio &amp; Equalizer</span>
              <span>📐 Luruskan Horizon &amp; Rasio 9:16 / 16:9</span>
              <span>🎨 Auto Seimbangkan Warna AI</span>
            </div>
            <div class="vs-de-btns">
              <label class="vs-export-big-btn" style="display:inline-flex;align-items:center;justify-content:center;width:auto;padding:13px 26px;cursor:pointer;">
                <input type="file" accept="video/*" style="display:none;" onchange="vsHandleVideoUpload(this)"/>
                📂 Pilih Video Sekarang
              </label>
              <button type="button" id="vs-demo-btn-empty" class="vs-demo-btn" onclick="vsGenerateDemoVideo()">
                🧪 Atau Uji Pakai Video Demo Berlogo
              </button>
            </div>
          </div>
        ` : `
          <!-- FILE INFO BAR -->
          <div class="vs-file-strip">
            <span>🎞️ <strong>${esc(vs.videoName)}</strong> (${fmtSize(vs.videoSize)} • ${vs.videoWidth}×${vs.videoHeight} • ${fmtTime(vs.duration)})</span>
            <span class="vs-fs-hint">${vs.activeTool === 'logo' ? '💡 Seret jari/mouse langsung di atas logo pada video untuk mengarsir!' : '💡 Perubahan tampil real-time di layar preview!'}</span>
          </div>

          <!-- LIVE VIDEO CANVAS STAGE -->
          <div class="vs-stage-wrap">
            <div class="vs-canvas-box ${vs.activeTool === 'logo' && vs.drawMode !== 'none' ? 'drawing-active' : ''}">
              <canvas id="vs-preview-canvas"></canvas>
              <canvas id="vs-mask-canvas"></canvas>
            </div>

            <!-- PLAYBACK & COMPARE CONTROLS -->
            <div class="vs-transport">
              <button type="button" id="vs-play-btn" class="vs-t-btn primary" onclick="vsTogglePlay()">
                ${vs.isPlaying ? '⏸️ Jeda' : '▶️ Putar'}
              </button>
              <button type="button" class="vs-t-btn" onclick="vsNudgeTime(-5)" title="Mundur 5 detik">⏪ -5d</button>
              <button type="button" class="vs-t-btn" onclick="vsNudgeTime(5)" title="Maju 5 detik">+5d ⏩</button>
              <input id="vs-scrubber" type="range" min="0" max="1000" value="${vs.duration ? Math.round((vs.currentTime / vs.duration) * 1000) : 0}" oninput="vsSeekScrubber(this.value)" class="vs-scrubber"/>
              <span id="vs-time-label" class="vs-time-lbl">${fmtTime(vs.currentTime)} / ${fmtTime(vs.duration)}</span>
              <button type="button" class="vs-t-btn compare"
                onpointerdown="vsSetOriginalHold(true)" onpointerup="vsSetOriginalHold(false)" onpointerleave="vsSetOriginalHold(false)"
                title="Tahan tombol ini untuk membandingkan video asli vs hasil hapus logo">
                👁️ Tahan Lihat Asli
              </button>
            </div>
          </div>

          <!-- 6-TAB STUDIO TOOLBAR -->
          <nav class="vs-tool-tabs" aria-label="Alat Studio Video AI">
            <button type="button" class="vs-ttab ${vs.activeTool === 'logo' ? 'active' : ''}" onclick="vsSetTool('logo')">
              🪄 Hapus Logo AI ${vs.masks.length ? `<span class="vs-cnt">${vs.masks.length}</span>` : ''}
            </button>
            <button type="button" class="vs-ttab compress-tab ${vs.activeTool === 'compress' ? 'active' : ''}" onclick="vsSetTool('compress')">
              🗜️ Kompres MB/GB
            </button>
            <button type="button" class="vs-ttab ${vs.activeTool === 'balance' ? 'active' : ''}" onclick="vsSetTool('balance')">
              📐 Seimbangkan &amp; Potong
            </button>
            <button type="button" class="vs-ttab ${vs.activeTool === 'color' ? 'active' : ''}" onclick="vsSetTool('color')">
              🎨 Warna AI
            </button>
            <button type="button" class="vs-ttab ${vs.activeTool === 'audio' ? 'active' : ''}" onclick="vsSetTool('audio')">
              🔊 Audio &amp; Musik
            </button>
            <button type="button" class="vs-ttab accent ${vs.activeTool === 'export' ? 'active' : ''}" onclick="vsSetTool('export')">
              💾 Teks &amp; Ekspor
            </button>
          </nav>

          ${renderToolPanelHtml()}
        `}
      </div>
    `;

    if (hasVideo) {
      resizePreviewCanvas();
      bindMaskPointerEvents();
      renderMasksListOnly();
      renderOneFrameToPreview();
    }
  };
})();
