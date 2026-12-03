/* ============================================================================
   FIREBASE_AUTH_VIP.JS — Akun Privat, Kode Voucher VIP & Admin Panel Cloud
   Mendukung 2 Mode Otomatis:
     1. Cloud Realtime (Firebase Spark Plan GRATIS — Auth Google/Email + Firestore)
     2. Mode Lokal Instan (jika firebaseConfig belum diisi, langsung bisa dicoba 100%!)
   ============================================================================ */

(function () {
  "use strict";

  const LOCAL_USERS_KEY = "kodi_local_users_v1";
  const LOCAL_VOUCHERS_KEY = "kodi_local_vouchers_v1";
  const LOCAL_SESSION_KEY = "kodi_local_session_v1";
  const LOCAL_CONFIG_OVERRIDE_KEY = "kodi_fb_config_override_v1";
  const LOCAL_SETTINGS_OVERRIDE_KEY = "kodi_vip_settings_override_v1";

  const FIREBASE_SDK_URLS = [
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js",
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js",
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js"
  ];

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function getEffectiveFirebaseConfig() {
    const base = window.KODI_FIREBASE_CONFIG || {};
    const ov = loadJson(LOCAL_CONFIG_OVERRIDE_KEY, null);
    if (ov && ov.apiKey && ov.projectId) return ov;
    return base;
  }

  function isFirebaseConfigured(cfg) {
    const c = cfg || getEffectiveFirebaseConfig();
    return !!(c && typeof c.apiKey === "string" && c.apiKey.trim().length > 8 && c.projectId && c.projectId.trim().length > 2);
  }

  function getVipSettings() {
    const base = window.KODI_VIP_SETTINGS || {
      adminEmails: ["yuniarqonita@gmail.com"],
      vipGateEnabled: true,
      freePackageIds: ["paket-28", "paket-jadasn"],
      freeSmartNotesLimit: 10,
      whatsappNumber: "",
      proPriceLabel: "Akses VIP Penuh (9 Paket CAT • 905 Soal • 10 PDF)",
      promoNote: "Punya kode voucher dari teman/admin? Tukarkan langsung agar akunmu berubah jadi 👑 VIP Gratis!"
    };
    const ov = loadJson(LOCAL_SETTINGS_OVERRIDE_KEY, {});
    return { ...base, ...ov };
  }

  function saveVipSettingsOverride(partial) {
    const curr = loadJson(LOCAL_SETTINGS_OVERRIDE_KEY, {});
    const merged = { ...curr, ...partial };
    saveJson(LOCAL_SETTINGS_OVERRIDE_KEY, merged);
    if (state.mode === "firebase" && state.db && isCurrentUserAdmin()) {
      state.db.collection("settings").doc("appConfig").set(merged, { merge: true }).catch(() => {});
    }
    refreshAppViews();
  }

  // Ensure default vouchers exist in local registry
  function getLocalVouchers() {
    let list = loadJson(LOCAL_VOUCHERS_KEY, null);
    if (!Array.isArray(list) || !list.length) {
      list = (window.KODI_DEFAULT_VOUCHERS || []).map(v => ({ ...v, usedBy: Array.isArray(v.usedBy) ? [...v.usedBy] : [] }));
      saveJson(LOCAL_VOUCHERS_KEY, list);
    }
    return list;
  }

  function getLocalUsers() {
    const users = loadJson(LOCAL_USERS_KEY, {});
    return (users && typeof users === "object" && !Array.isArray(users)) ? users : {};
  }

  const state = window.kodiVipState = {
    mode: "local", // 'local' | 'firebase'
    sdkReady: false,
    auth: null,
    db: null,
    user: null, // { uid, email, displayName, plan: 'free'|'vip'|'pro'|'admin', voucherUsed, totalTryouts, lastScore, lastActive }
    adminSubView: "users", // 'users' | 'vouchers' | 'setup'
    cloudUsersCache: [],
    cloudVouchersCache: [],
    loadingCloudAdmin: false,
    modalOpen: false,
    modalTab: "voucher", // 'auth' | 'voucher' | 'info'
    authFormMode: "login", // 'login' | 'register'
    statusMsg: null, // { type: 'ok'|'err'|'info', text: '' }
    lastError: ""
  };

  function isCurrentUserAdmin() {
    // Also recognize Master Admin Panel teacher session!
    if (typeof window.isTeacherLoggedIn === "function" && window.isTeacherLoggedIn()) {
      return true;
    }
    if (!state.user) return false;
    if (state.user.plan === "admin") return true;
    const admins = (getVipSettings().adminEmails || []).map(e => String(e).toLowerCase().trim());
    return !!(state.user.email && admins.includes(state.user.email.toLowerCase().trim()));
  }

  function hasVipAccess() {
    const cfg = getVipSettings();
    if (!cfg.vipGateEnabled) return true;
    if (isCurrentUserAdmin()) return true;
    if (!state.user) return false;
    return ["vip", "pro", "admin"].includes(state.user.plan);
  }

  window.kodiHasVipAccess = hasVipAccess;
  window.kodiIsAdminUser = isCurrentUserAdmin;

  window.kodiCanAccessPackage = function (pkgId) {
    if (hasVipAccess()) return true;
    const freeIds = getVipSettings().freePackageIds || ["paket-28", "paket-jadasn"];
    return freeIds.includes(pkgId);
  };

  window.kodiCanAccessSmartNote = function (pageNum) {
    if (hasVipAccess()) return true;
    const lim = getVipSettings().freeSmartNotesLimit || 10;
    return Number(pageNum || 1) <= lim;
  };

  window.kodiGetActiveUser = function () {
    return state.user;
  };

  window.kodiGetUserStoragePrefix = function () {
    if (state.user && state.user.uid) {
      return `u_${state.user.uid}_`;
    }
    return "";
  };

  function refreshAppViews() {
    if (typeof window.renderCpnsStudio === "function") {
      try { window.renderCpnsStudio(); } catch (_) {}
    }
    if (typeof window.renderAdminPanelPage === "function" && document.getElementById("tab-admin-panel")?.classList.contains("active")) {
      try { window.renderAdminPanelPage(); } catch (_) {}
    }
    renderAuthModalDOM();
  }

  // =========================================================================
  // DYNAMIC FIREBASE SDK LOADER (ONLY LOADS WHEN CONFIGURED!)
  // =========================================================================
  function loadScriptOnce(url) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${url}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = url;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Gagal memuat SDK: " + url));
      document.head.appendChild(s);
    });
  }

  async function initFirebaseIfConfigured() {
    const cfg = getEffectiveFirebaseConfig();
    if (!isFirebaseConfigured(cfg)) {
      state.mode = "local";
      restoreLocalSession();
      refreshAppViews();
      return;
    }

    try {
      for (const url of FIREBASE_SDK_URLS) {
        await loadScriptOnce(url);
      }
      if (!window.firebase) throw new Error("Firebase SDK tidak tersedia.");
      if (!window.firebase.apps || !window.firebase.apps.length) {
        window.firebase.initializeApp(cfg);
      }
      state.auth = window.firebase.auth();
      state.db = window.firebase.firestore();
      state.mode = "firebase";
      state.sdkReady = true;

      // Load global appConfig from Firestore if present
      state.db.collection("settings").doc("appConfig").get().then(doc => {
        if (doc.exists) {
          saveJson(LOCAL_SETTINGS_OVERRIDE_KEY, doc.data());
          refreshAppViews();
        }
      }).catch(() => {});

      state.auth.onAuthStateChanged(async (fbUser) => {
        if (fbUser) {
          await hydrateFirebaseUser(fbUser);
        } else {
          state.user = null;
          if (typeof window.cpnsReloadUserScope === "function") {
            window.cpnsReloadUserScope(null);
          }
          refreshAppViews();
        }
      });
    } catch (err) {
      console.warn("Firebase init fallback to local mode:", err);
      state.mode = "local";
      state.lastError = String(err.message || err);
      restoreLocalSession();
      refreshAppViews();
    }
  }

  async function hydrateFirebaseUser(fbUser) {
    const admins = (getVipSettings().adminEmails || []).map(e => e.toLowerCase().trim());
    const isAdm = !!(fbUser.email && admins.includes(fbUser.email.toLowerCase().trim()));
    const userRef = state.db.collection("users").doc(fbUser.uid);

    let profile = {
      uid: fbUser.uid,
      email: fbUser.email || "",
      displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split("@")[0] : "Pejuang CPNS"),
      plan: isAdm ? "admin" : "free",
      voucherUsed: "",
      totalTryouts: 0,
      lastScore: null,
      createdAt: new Date().toISOString(),
      lastActive: new Date().toISOString()
    };

    try {
      const snap = await userRef.get();
      if (snap.exists) {
        const data = snap.data() || {};
        profile = {
          ...profile,
          ...data,
          uid: fbUser.uid,
          email: fbUser.email || data.email || "",
          displayName: fbUser.displayName || data.displayName || profile.displayName,
          plan: isAdm ? "admin" : (data.plan || "free"),
          lastActive: new Date().toISOString()
        };
        await userRef.set({
          email: profile.email,
          displayName: profile.displayName,
          lastActive: profile.lastActive
        }, { merge: true });
      } else {
        await userRef.set(profile);
      }

      state.user = profile;
      if (typeof window.cpnsReloadUserScope === "function") {
        window.cpnsReloadUserScope({
          uid: profile.uid,
          history: Array.isArray(profile.cpnsHistory) ? profile.cpnsHistory : null,
          mastery: (profile.cpnsMastery && typeof profile.cpnsMastery === "object") ? profile.cpnsMastery : null,
          seenIds: Array.isArray(profile.cpnsSeenIds) ? profile.cpnsSeenIds : null
        });
      }
      if (isCurrentUserAdmin()) {
        loadCloudAdminData();
      }
    } catch (err) {
      console.warn("Firestore profile read warning:", err);
      state.user = profile;
    }
    refreshAppViews();
  }

  // Sync user's CPNS progress privately to Firestore (or local user slot)
  window.kodiSyncCpnsProgress = function (payload) {
    if (!state.user || !state.user.uid) return;
    const hist = Array.isArray(payload.history) ? payload.history.slice(-25) : [];
    const lastEntry = hist.length ? hist[hist.length - 1] : null;
    const summaryPatch = {
      totalTryouts: hist.length,
      lastScore: lastEntry ? `${lastEntry.totalScore}/${lastEntry.totalMax} (${lastEntry.totalPct}%)` : null,
      lastActive: new Date().toISOString(),
      cpnsHistory: hist,
      cpnsMastery: payload.mastery || {},
      cpnsSeenIds: Array.isArray(payload.seenIds) ? payload.seenIds.slice(-700) : []
    };

    state.user.totalTryouts = summaryPatch.totalTryouts;
    state.user.lastScore = summaryPatch.lastScore;
    state.user.lastActive = summaryPatch.lastActive;

    if (state.mode === "firebase" && state.db) {
      state.db.collection("users").doc(state.user.uid).set(summaryPatch, { merge: true }).catch(e => {
        console.warn("Firestore sync warning:", e);
      });
    } else {
      const users = getLocalUsers();
      if (users[state.user.uid]) {
        users[state.user.uid] = { ...users[state.user.uid], ...summaryPatch };
        saveJson(LOCAL_USERS_KEY, users);
      }
    }
  };

  // =========================================================================
  // LOCAL MODE SESSION HELPERS (SEAMLESS FALLBACK BEFORE FIREBASE KEYS ADDED)
  // =========================================================================
  function restoreLocalSession() {
    const sessUid = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!sessUid) {
      state.user = null;
      return;
    }
    const users = getLocalUsers();
    if (users[sessUid]) {
      state.user = users[sessUid];
      if (typeof window.cpnsReloadUserScope === "function") {
        window.cpnsReloadUserScope({
          uid: state.user.uid,
          history: Array.isArray(state.user.cpnsHistory) ? state.user.cpnsHistory : null,
          mastery: (state.user.cpnsMastery && typeof state.user.cpnsMastery === "object") ? state.user.cpnsMastery : null,
          seenIds: Array.isArray(state.user.cpnsSeenIds) ? state.user.cpnsSeenIds : null
        });
      }
    } else {
      state.user = null;
    }
  }

  // =========================================================================
  // AUTH ACTIONS (GOOGLE + EMAIL LOGIN / REGISTER + LOGOUT)
  // =========================================================================
  window.kodiLoginWithGoogle = async function () {
    if (state.mode !== "firebase" || !state.auth) {
      state.statusMsg = { type: "info", text: "Login Google aktif otomatis setelah Firebase gratis dihubungkan di Admin Panel. Untuk sekarang, silakan login/daftar pakai Email di bawah!" };
      renderAuthModalDOM();
      return;
    }
    try {
      state.statusMsg = { type: "info", text: "⏳ Membuka jendela Login Google..." };
      renderAuthModalDOM();
      const provider = new window.firebase.auth.GoogleAuthProvider();
      await state.auth.signInWithPopup(provider);
      state.statusMsg = { type: "ok", text: "✅ Berhasil masuk dengan Google!" };
      state.modalOpen = false;
      refreshAppViews();
    } catch (err) {
      state.statusMsg = { type: "err", text: "❌ Gagal login Google: " + (err.message || err) };
      renderAuthModalDOM();
    }
  };

  window.kodiSubmitEmailAuth = async function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const email = (document.getElementById("kodi-auth-email")?.value || "").trim().toLowerCase();
    const pass = (document.getElementById("kodi-auth-pass")?.value || "").trim();
    const name = (document.getElementById("kodi-auth-name")?.value || "").trim();

    if (!email || !email.includes("@")) {
      state.statusMsg = { type: "err", text: "Masukkan alamat email yang valid." };
      renderAuthModalDOM();
      return;
    }
    if (pass.length < 6) {
      state.statusMsg = { type: "err", text: "Kata sandi minimal 6 karakter." };
      renderAuthModalDOM();
      return;
    }

    if (state.mode === "firebase" && state.auth) {
      try {
        state.statusMsg = { type: "info", text: "⏳ Memproses akun di Firebase..." };
        renderAuthModalDOM();
        if (state.authFormMode === "register") {
          const cred = await state.auth.createUserWithEmailAndPassword(email, pass);
          if (name && cred.user) {
            await cred.user.updateProfile({ displayName: name });
          }
          state.statusMsg = { type: "ok", text: "🎉 Akun berhasil dibuat! Sekarang kamu bisa tukar Kode Voucher VIP." };
        } else {
          await state.auth.signInWithEmailAndPassword(email, pass);
          state.statusMsg = { type: "ok", text: "✅ Berhasil masuk ke akunmu!" };
        }
        state.modalTab = hasVipAccess() ? "info" : "voucher";
        refreshAppViews();
      } catch (err) {
        state.statusMsg = { type: "err", text: "❌ " + (err.message || "Gagal autentikasi Firebase.") };
        renderAuthModalDOM();
      }
      return;
    }

    // Local Mode Account Registry (100% functional before Firebase keys are pasted!)
    const users = getLocalUsers();
    const uid = "loc_" + btoa(unescape(encodeURIComponent(email))).replace(/[^a-zA-Z0-9]/g, "").slice(0, 20);
    const admins = (getVipSettings().adminEmails || []).map(e => e.toLowerCase().trim());
    const isAdm = admins.includes(email);

    if (state.authFormMode === "register") {
      if (users[uid]) {
        state.statusMsg = { type: "err", text: "Email ini sudah terdaftar di perangkat ini. Silakan pindah ke tab Masuk." };
        renderAuthModalDOM();
        return;
      }
      users[uid] = {
        uid,
        email,
        displayName: name || email.split("@")[0],
        passHash: btoa(pass),
        plan: isAdm ? "admin" : "free",
        voucherUsed: "",
        totalTryouts: 0,
        lastScore: null,
        createdAt: new Date().toISOString(),
        lastActive: new Date().toISOString(),
        cpnsHistory: [],
        cpnsMastery: {},
        cpnsSeenIds: []
      };
      saveJson(LOCAL_USERS_KEY, users);
    } else {
      if (!users[uid]) {
        // Friendly auto-register option message
        state.statusMsg = { type: "err", text: "Akun belum terdaftar. Klik 'Daftar Akun Baru' di atas untuk membuat akun!" };
        renderAuthModalDOM();
        return;
      }
      if (users[uid].passHash && users[uid].passHash !== btoa(pass)) {
        state.statusMsg = { type: "err", text: "Kata sandi tidak cocok." };
        renderAuthModalDOM();
        return;
      }
      users[uid].lastActive = new Date().toISOString();
      if (isAdm) users[uid].plan = "admin";
      saveJson(LOCAL_USERS_KEY, users);
    }

    localStorage.setItem(LOCAL_SESSION_KEY, uid);
    state.user = users[uid];
    if (typeof window.cpnsReloadUserScope === "function") {
      window.cpnsReloadUserScope({
        uid: state.user.uid,
        history: state.user.cpnsHistory || [],
        mastery: state.user.cpnsMastery || {},
        seenIds: state.user.cpnsSeenIds || []
      });
    }
    state.statusMsg = { type: "ok", text: `✅ Halo, ${state.user.displayName}! Akun aktif — riwayat belajarmu sekarang privat.` };
    state.modalTab = hasVipAccess() ? "info" : "voucher";
    refreshAppViews();
  };

  window.kodiLogoutUser = async function () {
    if (window.sfx) sfx.playClick();
    if (state.mode === "firebase" && state.auth) {
      await state.auth.signOut().catch(() => {});
    }
    localStorage.removeItem(LOCAL_SESSION_KEY);
    state.user = null;
    state.statusMsg = null;
    if (typeof window.cpnsReloadUserScope === "function") {
      window.cpnsReloadUserScope(null);
    }
    refreshAppViews();
  };

  // =========================================================================
  // VOUCHER REDEMPTION ENGINE (ATOMIC IN FIRESTORE + INSTANT IN LOCAL MODE)
  // =========================================================================
  window.kodiRedeemVoucher = async function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const inputEl = document.getElementById("kodi-voucher-input");
    const rawCode = (inputEl ? inputEl.value : "").trim().toUpperCase().replace(/\s+/g, "");
    if (!rawCode) {
      state.statusMsg = { type: "err", text: "Masukkan kode voucher terlebih dahulu (contoh: TEMAN-ANG-2026)." };
      renderAuthModalDOM();
      return;
    }

    if (!state.user) {
      state.statusMsg = { type: "info", text: "Silakan Masuk / Daftar akun terlebih dahulu (10 detik) agar status 👑 VIP tersimpan permanen di akunmu!" };
      state.modalTab = "auth";
      renderAuthModalDOM();
      return;
    }

    if (state.mode === "firebase" && state.db) {
      try {
        state.statusMsg = { type: "info", text: "⏳ Memeriksa keabsahan kode voucher di Firebase..." };
        renderAuthModalDOM();
        const vRef = state.db.collection("vouchers").doc(rawCode);
        const uRef = state.db.collection("users").doc(state.user.uid);

        await state.db.runTransaction(async (tx) => {
          const vSnap = await tx.get(vRef);
          if (!vSnap.exists) throw new Error("Kode voucher tidak ditemukan. Periksa kembali ejaan huruf/angka!");
          const vd = vSnap.data();
          if (!vd.active) throw new Error("Kode voucher ini sudah dinonaktifkan oleh admin.");
          if ((vd.usedCount || 0) >= (vd.maxUses || 1)) throw new Error("Kuota kode voucher ini sudah habis.");
          const usedBy = Array.isArray(vd.usedBy) ? vd.usedBy : [];
          if (usedBy.includes(state.user.email || state.user.uid)) {
            throw new Error("Akunmu sudah pernah menukarkan voucher ini.");
          }
          tx.update(vRef, {
            usedCount: (vd.usedCount || 0) + 1,
            usedBy: [...usedBy, state.user.email || state.user.uid]
          });
          tx.set(uRef, {
            plan: vd.plan || "vip",
            voucherUsed: rawCode,
            vipActivatedAt: new Date().toISOString()
          }, { merge: true });
        });

        state.user.plan = "vip";
        state.user.voucherUsed = rawCode;
        if (window.sfx) sfx.playSuccess();
        state.statusMsg = { type: "ok", text: `🎉 SELAMAT! Kode ${rawCode} berhasil ditukar! Seluruh 9 Paket CAT (905 Soal) & 10 PDF sekarang TERBUKA PENUH!` };
        refreshAppViews();
      } catch (err) {
        state.statusMsg = { type: "err", text: "❌ " + (err.message || "Gagal menukar kode voucher.") };
        renderAuthModalDOM();
      }
      return;
    }

    // Local Mode Redemption
    const vouchers = getLocalVouchers();
    const v = vouchers.find(item => item.code.toUpperCase() === rawCode);
    if (!v) {
      state.statusMsg = { type: "err", text: "❌ Kode voucher tidak ditemukan. Pastikan huruf besar/tanda hubung sudah benar!" };
      renderAuthModalDOM();
      return;
    }
    if (!v.active) {
      state.statusMsg = { type: "err", text: "❌ Kode voucher ini sudah dinonaktifkan admin." };
      renderAuthModalDOM();
      return;
    }
    if ((v.usedCount || 0) >= (v.maxUses || 1)) {
      state.statusMsg = { type: "err", text: "❌ Kuota kode voucher ini sudah penuh." };
      renderAuthModalDOM();
      return;
    }
    const actor = state.user.email || state.user.uid;
    v.usedBy = Array.isArray(v.usedBy) ? v.usedBy : [];
    if (!v.usedBy.includes(actor)) {
      v.usedBy.push(actor);
      v.usedCount = (v.usedCount || 0) + 1;
    }
    saveJson(LOCAL_VOUCHERS_KEY, vouchers);

    const users = getLocalUsers();
    if (users[state.user.uid]) {
      users[state.user.uid].plan = v.plan || "vip";
      users[state.user.uid].voucherUsed = rawCode;
      users[state.user.uid].vipActivatedAt = new Date().toISOString();
      saveJson(LOCAL_USERS_KEY, users);
      state.user = users[state.user.uid];
    } else {
      state.user.plan = v.plan || "vip";
      state.user.voucherUsed = rawCode;
    }
    if (window.sfx) sfx.playSuccess();
    state.statusMsg = { type: "ok", text: `🎉 SELAMAT! Kode ${rawCode} berhasil aktif! Semua 9 Paket CAT (905 Soal), Tryout Adaptif & 10 PDF sekarang TERBUKA PENUH!` };
    refreshAppViews();
  };

  // =========================================================================
  // MODAL UI (LOGIN, DAFTAR, TUKAR VOUCHER VIP, INFO AKSES)
  // =========================================================================
  window.openKodiAuthModal = function (tab) {
    if (window.sfx) sfx.playClick();
    state.modalOpen = true;
    state.modalTab = tab || (state.user ? "voucher" : "auth");
    state.statusMsg = null;
    renderAuthModalDOM();
  };

  window.closeKodiAuthModal = function () {
    state.modalOpen = false;
    renderAuthModalDOM();
  };

  window.setKodiModalTab = function (tab) {
    state.modalTab = tab;
    state.statusMsg = null;
    renderAuthModalDOM();
  };

  window.setKodiAuthFormMode = function (m) {
    state.authFormMode = m;
    state.statusMsg = null;
    renderAuthModalDOM();
  };

  function ensureModalRoot() {
    let el = document.getElementById("kodi-auth-vip-modal-root");
    if (!el) {
      el = document.createElement("div");
      el.id = "kodi-auth-vip-modal-root";
      document.body.appendChild(el);
    }
    return el;
  }

  function renderAuthModalDOM() {
    const root = ensureModalRoot();
    if (!state.modalOpen) {
      root.innerHTML = "";
      return;
    }
    const cfg = getVipSettings();
    const u = state.user;
    const isVip = hasVipAccess();
    const waNum = (cfg.whatsappNumber || "").replace(/[^0-9]/g, "");
    const waText = encodeURIComponent(`Halo Admin! Saya ingin meminta kode voucher VIP CPNS untuk akun saya (${u ? u.email : "belum login"}).`);
    const waUrl = waNum ? `https://wa.me/${waNum}?text=${waText}` : "";

    root.innerHTML = `
      <div class="kvip-backdrop" onclick="if(event.target===this) closeKodiAuthModal()">
        <div class="kvip-modal">
          <div class="kvip-modal-head">
            <div>
              <span class="kvip-mode-chip ${state.mode === 'firebase' ? 'cloud' : 'local'}">
                ${state.mode === 'firebase' ? '☁️ Cloud Firebase Aktif' : '⚡ Akun & Voucher VIP'}
              </span>
              <h3>${state.modalTab === 'voucher' ? '🎟️ Tukar Kode Voucher VIP' : (state.modalTab === 'auth' ? '👤 Akun Privat Pejuang CPNS' : '👑 Akses Penuh VIP CPNS')}</h3>
            </div>
            <button type="button" class="kvip-close-btn" onclick="closeKodiAuthModal()">✕</button>
          </div>

          <div class="kvip-tabs">
            <button type="button" class="kvip-tab ${state.modalTab === 'auth' ? 'active' : ''}" onclick="setKodiModalTab('auth')">
              👤 ${u ? 'Profil Akun' : 'Masuk / Daftar'}
            </button>
            <button type="button" class="kvip-tab ${state.modalTab === 'voucher' ? 'active' : ''}" onclick="setKodiModalTab('voucher')">
              🎟️ Kode Voucher
            </button>
            <button type="button" class="kvip-tab ${state.modalTab === 'info' ? 'active' : ''}" onclick="setKodiModalTab('info')">
              👑 Manfaat VIP
            </button>
          </div>

          ${state.statusMsg ? `
            <div class="kvip-alert ${state.statusMsg.type}">${esc(state.statusMsg.text)}</div>
          ` : ""}

          ${state.modalTab === "auth" ? (
            u ? `
              <div class="kvip-profile-box">
                <div class="kvip-avatar">${esc((u.displayName || "U")[0].toUpperCase())}</div>
                <div class="kvip-prof-info">
                  <strong>${esc(u.displayName)}</strong>
                  <span>${esc(u.email)}</span>
                  <div class="kvip-plan-row">
                    <span class="kvip-plan-badge ${isVip ? 'vip' : 'free'}">
                      ${isCurrentUserAdmin() ? '🛡️ ADMIN VIP PENUH' : (isVip ? '👑 AKUN VIP AKTIF' : '🆓 AKUN GRATIS (FREE)')}
                    </span>
                    ${u.voucherUsed ? `<small>Voucher: <strong>${esc(u.voucherUsed)}</strong></small>` : ""}
                  </div>
                </div>
              </div>
              <p class="kvip-note">
                🔒 Riwayat tryout &amp; statistik belajar tersimpan <strong>privat khusus akun ini</strong>. Mereset riwayat di sini tidak memengaruhi akun orang lain.
              </p>
              <div class="kvip-actions-row">
                ${!isVip ? `<button type="button" class="kvip-btn primary" onclick="setKodiModalTab('voucher')">🎟️ Punya Kode Voucher?</button>` : ""}
                <button type="button" class="kvip-btn danger" onclick="kodiLogoutUser()">🚪 Keluar Akun</button>
              </div>
            ` : `
              <div class="kvip-sub-switch">
                <button type="button" class="${state.authFormMode === 'login' ? 'active' : ''}" onclick="setKodiAuthFormMode('login')">Masuk Akun</button>
                <button type="button" class="${state.authFormMode === 'register' ? 'active' : ''}" onclick="setKodiAuthFormMode('register')">Daftar Akun Baru</button>
              </div>

              ${state.mode === "firebase" ? `
                <button type="button" class="kvip-google-btn" onclick="kodiLoginWithGoogle()">
                  <span>🔵</span> Masuk Cepat 1-Klik dengan Google
                </button>
                <div class="kvip-or-sep"><span>atau pakai Email</span></div>
              ` : ""}

              <form onsubmit="kodiSubmitEmailAuth(event)" class="kvip-form">
                ${state.authFormMode === "register" ? `
                  <label>Nama Lengkap / Panggilan</label>
                  <input type="text" id="kodi-auth-name" placeholder="Contoh: Rina Pejuang CPNS" required />
                ` : ""}
                <label>Alamat Email</label>
                <input type="email" id="kodi-auth-email" placeholder="nama@email.com" required />
                <label>Kata Sandi (min. 6 karakter)</label>
                <input type="password" id="kodi-auth-pass" placeholder="Minimal 6 karakter" minlength="6" required />
                <button type="submit" class="kvip-btn primary full">
                  ${state.authFormMode === 'register' ? '✨ Daftar & Buat Akun Privat' : '🔑 Masuk Sekarang'}
                </button>
              </form>
            `
          ) : state.modalTab === "voucher" ? `
            <div class="kvip-voucher-hero">
              <p>${esc(cfg.promoNote)}</p>
              ${!u ? `
                <div class="kvip-alert info">
                  💡 <strong>Langkah 1:</strong> Masuk/Daftar akun dulu supaya status 👑 VIP menempel di akunmu!
                  <button type="button" class="kvip-inline-link" onclick="setKodiModalTab('auth')">Klik Masuk/Daftar ▸</button>
                </div>
              ` : ""}
              <form onsubmit="kodiRedeemVoucher(event)" class="kvip-form">
                <label>Masukkan Kode Voucher VIP</label>
                <input type="text" id="kodi-voucher-input" placeholder="Contoh: TEMAN-ANG-2026" style="text-transform: uppercase; font-weight: 800; letter-spacing: 1px;" required />
                <button type="submit" class="kvip-btn gold full">
                  👑 Aktifkan Akses VIP Sekarang!
                </button>
              </form>
              ${waUrl ? `
                <div style="margin-top: 12px; text-align: center;">
                  <a href="${esc(waUrl)}" target="_blank" rel="noopener" class="kvip-wa-btn">
                    💬 Belum punya kode? Hubungi Admin via WhatsApp
                  </a>
                </div>
              ` : ""}
            </div>
          ` : `
            <div class="kvip-compare-grid">
              <div class="kvip-comp-card">
                <h4>🆓 Akun Gratis (Free)</h4>
                <ul>
                  <li>✅ Paket Tryout 1 (110 Soal) &amp; Paket 4 (25 Soal)</li>
                  <li>✅ Mini Tryout &amp; Timer CAT Realtime</li>
                  <li>✅ Smart Notes Hal. 1–10</li>
                  <li>✅ Studio PDF 1.000 Gambar (100% Gratis!)</li>
                </ul>
              </div>
              <div class="kvip-comp-card vip">
                <h4>👑 Akun VIP (Pakai Kode Voucher!)</h4>
                <ul>
                  <li>🌟 Buka <strong>SEMUA 9 Paket CAT (905 Soal!)</strong></li>
                  <li>🌟 Tryout Adaptif Realtime Tanpa Batas</li>
                  <li>🌟 Smart Notes Lengkap <strong>36 Halaman Utuh</strong></li>
                  <li>🌟 Download <strong>Semua 10 File PDF</strong> (Materi + Tryout)</li>
                </ul>
              </div>
            </div>
            <div class="kvip-actions-row" style="margin-top: 12px;">
              <button type="button" class="kvip-btn gold full" onclick="setKodiModalTab('voucher')">
                🎟️ Tukar Kode Voucher VIP Sekarang ▶
              </button>
            </div>
          `}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // COMPACT USER & VOUCHER STRIP INSIDE CPNS HUB
  // =========================================================================
  window.renderCpnsAccountBar = function () {
    const u = state.user;
    const isVip = hasVipAccess();
    const isAdm = isCurrentUserAdmin();
    const gateOn = getVipSettings().vipGateEnabled;

    return `
      <div class="cpns-account-bar">
        <div class="cab-left">
          <span class="cab-badge ${isAdm ? 'adm' : (isVip ? 'vip' : 'free')}">
            ${isAdm ? '🛡️ ADMIN VIP' : (isVip ? '👑 VIP AKTIF' : (u ? '🆓 FREE' : '👋 TAMU'))}
          </span>
          <span class="cab-who">
            ${u
              ? `<strong>${esc(u.displayName)}</strong> <small>(${esc(u.email)})</small>`
              : `<strong>Mode Tamu</strong> <small>• Masuk agar riwayat privat &amp; bisa tukar voucher VIP</small>`}
          </span>
        </div>
        <div class="cab-right">
          ${!isVip && gateOn ? `
            <button type="button" class="cab-btn voucher" onclick="openKodiAuthModal('voucher')">
              🎟️ Tukar Voucher VIP
            </button>
          ` : ""}
          <button type="button" class="cab-btn account" onclick="openKodiAuthModal('auth')">
            ${u ? '👤 Akun Saya' : '🔑 Masuk / Daftar'}
          </button>
          ${isAdm ? `
            <button type="button" class="cab-btn admin" onclick="if(window.setAdminSubTab) setAdminSubTab('firebase_vip'); switchTab('admin-panel');">
              🛠️ Kelola Voucher &amp; User
            </button>
          ` : ""}
        </div>
      </div>
    `;
  };

  // =========================================================================
  // ADMIN PANEL MODULE: LAPORAN USER + GENERATOR VOUCHER + SETUP FIREBASE GRATIS
  // =========================================================================
  async function loadCloudAdminData() {
    if (state.mode !== "firebase" || !state.db) return;
    state.loadingCloudAdmin = true;
    try {
      const [uSnap, vSnap] = await Promise.all([
        state.db.collection("users").get(),
        state.db.collection("vouchers").get()
      ]);
      state.cloudUsersCache = uSnap.docs.map(d => ({ uid: d.id, ...d.data() }));
      state.cloudVouchersCache = vSnap.docs.map(d => ({ code: d.id, ...d.data() }));
    } catch (e) {
      console.warn("Cloud admin fetch warning:", e);
    }
    state.loadingCloudAdmin = false;
    refreshAppViews();
  }

  window.kodiAdminRefreshData = function () {
    if (state.mode === "firebase") {
      loadCloudAdminData();
    } else {
      refreshAppViews();
    }
  };

  window.kodiSetAdminVipSubView = function (v) {
    state.adminSubView = v;
    if (state.mode === "firebase" && (v === "users" || v === "vouchers")) {
      loadCloudAdminData();
    }
    refreshAppViews();
  };

  window.kodiAdminCreateVoucher = async function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const code = (document.getElementById("adm-v-code")?.value || "").trim().toUpperCase().replace(/[^A-Z0-9\-_]/g, "");
    const label = (document.getElementById("adm-v-label")?.value || "Voucher VIP Khusus").trim();
    const maxUses = Math.max(1, parseInt(document.getElementById("adm-v-max")?.value || "20", 10));
    if (!code || code.length < 4) {
      alert("Kode voucher minimal 4 karakter (huruf, angka, atau tanda strip).");
      return;
    }

    const newVoucher = {
      code,
      label,
      plan: "vip",
      maxUses,
      usedCount: 0,
      usedBy: [],
      active: true,
      createdAt: new Date().toISOString().slice(0, 10)
    };

    if (state.mode === "firebase" && state.db) {
      try {
        await state.db.collection("vouchers").doc(code).set(newVoucher);
        await loadCloudAdminData();
        alert(`✅ Kode Voucher "${code}" (kuota ${maxUses} orang) berhasil dibuat di Firebase!`);
      } catch (e) {
        alert("❌ Gagal simpan ke Firebase: " + (e.message || e));
      }
      return;
    }

    const list = getLocalVouchers().filter(v => v.code !== code);
    list.unshift(newVoucher);
    saveJson(LOCAL_VOUCHERS_KEY, list);
    refreshAppViews();
    alert(`✅ Kode Voucher "${code}" (kuota ${maxUses} orang) siap dibagikan!`);
  };

  window.kodiAdminToggleVoucher = async function (code) {
    if (state.mode === "firebase" && state.db) {
      const target = state.cloudVouchersCache.find(v => v.code === code);
      if (!target) return;
      await state.db.collection("vouchers").doc(code).update({ active: !target.active }).catch(e => alert(e.message));
      await loadCloudAdminData();
      return;
    }
    const list = getLocalVouchers();
    const v = list.find(i => i.code === code);
    if (v) {
      v.active = !v.active;
      saveJson(LOCAL_VOUCHERS_KEY, list);
      refreshAppViews();
    }
  };

  window.kodiAdminDeleteVoucher = async function (code) {
    if (!confirm(`Hapus kode voucher "${code}"?`)) return;
    if (state.mode === "firebase" && state.db) {
      await state.db.collection("vouchers").doc(code).delete().catch(e => alert(e.message));
      await loadCloudAdminData();
      return;
    }
    const list = getLocalVouchers().filter(i => i.code !== code);
    saveJson(LOCAL_VOUCHERS_KEY, list);
    refreshAppViews();
  };

  window.kodiAdminSeedDefaultVouchersToCloud = async function () {
    if (state.mode !== "firebase" || !state.db) {
      alert("Hubungkan Firebase terlebih dahulu di sub-tab 'Setup Firebase Gratis'.");
      return;
    }
    try {
      for (const v of (window.KODI_DEFAULT_VOUCHERS || [])) {
        await state.db.collection("vouchers").doc(v.code).set(v, { merge: true });
      }
      await loadCloudAdminData();
      alert("✅ Voucher bawaan (TEMAN-ANG-2026 & VIP-CPNS-2027) berhasil disinkronkan ke Firestore!");
    } catch (e) {
      alert("❌ Gagal seed voucher: " + (e.message || e));
    }
  };

  window.kodiAdminSetUserPlan = async function (uid, newPlan) {
    if (state.mode === "firebase" && state.db) {
      await state.db.collection("users").doc(uid).set({
        plan: newPlan,
        updatedByAdminAt: new Date().toISOString()
      }, { merge: true }).catch(e => alert(e.message));
      await loadCloudAdminData();
      return;
    }
    const users = getLocalUsers();
    if (users[uid]) {
      users[uid].plan = newPlan;
      saveJson(LOCAL_USERS_KEY, users);
      if (state.user && state.user.uid === uid) state.user.plan = newPlan;
      refreshAppViews();
    }
  };

  window.kodiAdminToggleVipGate = function (enabled) {
    saveVipSettingsOverride({ vipGateEnabled: !!enabled });
  };

  window.kodiAdminSaveWaSettings = function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const wa = (document.getElementById("adm-wa-num")?.value || "").trim();
    const adminMail = (document.getElementById("adm-admin-email")?.value || "").trim().toLowerCase();
    const patch = { whatsappNumber: wa };
    if (adminMail && adminMail.includes("@")) {
      const existing = getVipSettings().adminEmails || [];
      patch.adminEmails = Array.from(new Set([...existing, adminMail]));
    }
    saveVipSettingsOverride(patch);
    alert("✅ Pengaturan admin & WhatsApp tersimpan!");
  };

  window.kodiAdminSaveFirebaseConfig = function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const raw = (document.getElementById("adm-fb-json")?.value || "").trim();
    if (!raw) return;
    try {
      // Accept either pure JSON or JS object snippet copied straight from Firebase Console!
      const extract = (key) => {
        const m = raw.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`));
        return m ? m[1].trim() : "";
      };
      const parsed = {
        apiKey: extract("apiKey"),
        authDomain: extract("authDomain"),
        projectId: extract("projectId"),
        storageBucket: extract("storageBucket"),
        messagingSenderId: extract("messagingSenderId"),
        appId: extract("appId")
      };
      if (!parsed.apiKey || !parsed.projectId) {
        throw new Error("apiKey atau projectId tidak ditemukan. Pastikan salin blok firebaseConfig lengkap dari Firebase Console.");
      }
      saveJson(LOCAL_CONFIG_OVERRIDE_KEY, parsed);
      alert(`✅ Konfigurasi Firebase (${parsed.projectId}) tersimpan! Halaman akan dimuat ulang untuk menyambungkan ke Cloud Firestore Gratis.`);
      window.location.reload();
    } catch (err) {
      alert("❌ " + (err.message || err));
    }
  };

  window.kodiAdminClearFirebaseOverride = function () {
    if (!confirm("Putuskan konfigurasi Firebase lokal dan kembali ke Mode Lokal?")) return;
    localStorage.removeItem(LOCAL_CONFIG_OVERRIDE_KEY);
    window.location.reload();
  };

  window.kodiCopyText = function (txt, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => alert(`📋 ${label || "Teks"} berhasil disalin!`));
    } else {
      prompt("Salin kode berikut:", txt);
    }
  };

  window.renderFirebaseAdminTab = function () {
    const cfg = getVipSettings();
    const fbCfg = getEffectiveFirebaseConfig();
    const isCloud = state.mode === "firebase";
    const usersList = isCloud ? state.cloudUsersCache : Object.values(getLocalUsers());
    const vouchersList = isCloud ? state.cloudVouchersCache : getLocalVouchers();
    const sub = state.adminSubView || "users";

    const vipCount = usersList.filter(u => ["vip", "pro", "admin"].includes(u.plan)).length;
    const totalTryouts = usersList.reduce((acc, u) => acc + (Number(u.totalTryouts) || 0), 0);
    const activeVouchers = vouchersList.filter(v => v.active).length;

    return `
      <div class="fadm-wrap">
        <!-- STATUS BAR KONEKSI FIREBASE GRATIS -->
        <div class="fadm-status-banner ${isCloud ? 'cloud' : 'local'}">
          <div>
            <span class="fadm-dot"></span>
            <strong>${isCloud ? `☁️ TERHUBUNG KE FIREBASE GRATIS (${esc(fbCfg.projectId)})` : '⚡ MODE LOKAL SIAP PAKAI (Siap Disambungkan ke Firebase Spark Plan Rp0!)'}</strong>
            <p>${isCloud
              ? 'Semua akun user, riwayat privat antar-HP, dan penukaran kode voucher tersinkron realtime di Cloud Firestore.'
              : 'Kamu sudah bisa tes buat kode voucher, tukar kode, & lihat daftar user di perangkat ini. Untuk laporan antar-HP (semua teman), tinggal tempel 6 baris Firebase gratis di tab "3. Setup Firebase Gratis"!'}</p>
          </div>
          <div class="fadm-status-actions">
            <label class="fadm-gate-toggle">
              <input type="checkbox" ${cfg.vipGateEnabled ? "checked" : ""} onchange="kodiAdminToggleVipGate(this.checked)" />
              <span>🔒 Kunci Paket 2–9 Pakai Voucher VIP</span>
            </label>
            <button type="button" class="kvip-btn primary" onclick="kodiAdminRefreshData()">🔄 Refresh Data</button>
          </div>
        </div>

        <!-- 4 KARTU KPI -->
        <div class="fadm-kpi-grid">
          <div class="fadm-kpi"><span>👥 Total Pengguna</span><strong>${usersList.length}</strong><small>${isCloud ? 'Semua perangkat (Cloud)' : 'Tercatat lokal'}</small></div>
          <div class="fadm-kpi vip"><span>👑 Pengguna VIP/Pro</span><strong>${vipCount}</strong><small>Buka 9 Paket &amp; 10 PDF</small></div>
          <div class="fadm-kpi"><span>🎟️ Voucher Aktif</span><strong>${activeVouchers} / ${vouchersList.length}</strong><small>Siap dibagikan ke teman</small></div>
          <div class="fadm-kpi"><span>📝 Total Sesi Tryout</span><strong>${totalTryouts}</strong><small>Akumulasi seluruh user</small></div>
        </div>

        <!-- 3 SUB-NAV -->
        <div class="fadm-subtabs">
          <button type="button" class="fadm-subtab ${sub === 'users' ? 'active' : ''}" onclick="kodiSetAdminVipSubView('users')">📊 1. Laporan Pengguna (${usersList.length})</button>
          <button type="button" class="fadm-subtab ${sub === 'vouchers' ? 'active' : ''}" onclick="kodiSetAdminVipSubView('vouchers')">🎟️ 2. Kode Voucher VIP (${vouchersList.length})</button>
          <button type="button" class="fadm-subtab ${sub === 'setup' ? 'active' : ''}" onclick="kodiSetAdminVipSubView('setup')">🔥 3. Setup Firebase Gratis (3 Menit)</button>
        </div>

        ${sub === "users" ? `
          <div class="fadm-panel">
            <h4>📊 Daftar Pengguna Website &amp; Kontrol Akses VIP 1-Klik</h4>
            <p class="fadm-desc">Lihat siapa saja yang memakai website-mu, status Free/VIP, voucher yang dipakai, jumlah tryout, &amp; beri akses VIP gratis dalam 1 klik!</p>
            ${usersList.length === 0 ? `
              <div class="fadm-empty">
                Belum ada pengguna terdaftar. Coba klik tombol <strong>🔑 Masuk / Daftar</strong> di Studio CPNS untuk menguji pendaftaran akun pertama!
              </div>
            ` : `
              <div class="fadm-table-scroll">
                <table class="fadm-table">
                  <thead>
                    <tr>
                      <th>Nama &amp; Email</th>
                      <th>Status</th>
                      <th>Voucher</th>
                      <th>Tryout &amp; Skor</th>
                      <th>Terakhir Aktif</th>
                      <th>Aksi 1-Klik</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${usersList.sort((a, b) => String(b.lastActive || "").localeCompare(String(a.lastActive || ""))).map(u => `
                      <tr>
                        <td><strong>${esc(u.displayName || "Pengguna")}</strong><br><small>${esc(u.email || u.uid)}</small></td>
                        <td><span class="kvip-plan-badge ${['vip','pro','admin'].includes(u.plan) ? 'vip' : 'free'}">${esc((u.plan || 'free').toUpperCase())}</span></td>
                        <td><code>${esc(u.voucherUsed || "-")}</code></td>
                        <td><strong>${u.totalTryouts || 0}×</strong>${u.lastScore ? `<br><small>${esc(u.lastScore)}</small>` : ""}</td>
                        <td><small>${u.lastActive ? esc(String(u.lastActive).slice(0, 16).replace("T", " ")) : "-"}</small></td>
                        <td class="fadm-row-acts">
                          ${u.plan !== "vip" && u.plan !== "admin"
                            ? `<button type="button" class="fadm-mini-btn ok" onclick="kodiAdminSetUserPlan('${esc(u.uid)}','vip')">🎁 Beri VIP Gratis</button>`
                            : (u.plan !== "admin" ? `<button type="button" class="fadm-mini-btn warn" onclick="kodiAdminSetUserPlan('${esc(u.uid)}','free')">⬇️ Set Free</button>` : `<small>Admin</small>`)}
                        </td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        ` : sub === "vouchers" ? `
          <div class="fadm-panel">
            <div class="fadm-split-head">
              <div>
                <h4>🎟️ Buat &amp; Kelola Kode Voucher VIP</h4>
                <p class="fadm-desc">Buat kode khusus untuk teman-temanmu (gratis!) atau pembeli paket. Atur kuota pemakaian agar kode tidak tersebar bebas.</p>
              </div>
              ${isCloud ? `<button type="button" class="fadm-mini-btn ok" onclick="kodiAdminSeedDefaultVouchersToCloud()">☁️ Sinkron Voucher Bawaan ke Cloud</button>` : ""}
            </div>

            <form onsubmit="kodiAdminCreateVoucher(event)" class="fadm-voucher-form">
              <input type="text" id="adm-v-code" placeholder="Kode Baru (misal: SAHABAT-ANG26)" style="text-transform: uppercase; font-weight: 800;" required />
              <input type="text" id="adm-v-label" placeholder="Keterangan (misal: Gratis teman kampus)" />
              <input type="number" id="adm-v-max" value="20" min="1" max="5000" title="Kuota Maksimal Orang" />
              <button type="submit" class="kvip-btn gold">➕ Buat Kode Voucher</button>
            </form>

            <div class="fadm-vouchers-grid">
              ${vouchersList.map(v => {
                const used = v.usedCount || 0;
                const max = v.maxUses || 1;
                const pct = Math.min(100, Math.round((used / max) * 100));
                return `
                  <div class="fadm-v-card ${v.active ? '' : 'inactive'}">
                    <div class="fvc-top">
                      <code class="fvc-code">${esc(v.code)}</code>
                      <span class="fvc-state ${v.active ? 'on' : 'off'}">${v.active ? '● AKTIF' : '● NONAKTIF'}</span>
                    </div>
                    <p class="fvc-lbl">${esc(v.label || "Voucher VIP")}</p>
                    <div class="fvc-bar"><div style="width:${pct}%;"></div></div>
                    <div class="fvc-meta">
                      <span>Terpakai: <strong>${used} / ${max} orang</strong></span>
                      <span>Dibuat: ${esc(v.createdAt || "-")}</span>
                    </div>
                    ${Array.isArray(v.usedBy) && v.usedBy.length ? `
                      <div class="fvc-usedby">Dipakai oleh: ${v.usedBy.slice(-4).map(esc).join(", ")}</div>
                    ` : ""}
                    <div class="fvc-acts">
                      <button type="button" class="fadm-mini-btn info" onclick="kodiCopyText('${esc(v.code)}', 'Kode ${esc(v.code)}')">📋 Salin Kode</button>
                      <button type="button" class="fadm-mini-btn warn" onclick="kodiAdminToggleVoucher('${esc(v.code)}')">${v.active ? '🚫 Nonaktifkan' : '✅ Aktifkan'}</button>
                      <button type="button" class="fadm-mini-btn del" onclick="kodiAdminDeleteVoucher('${esc(v.code)}')">🗑️</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        ` : `
          <div class="fadm-panel">
            <h4>🔥 Panduan 3 Menit Hubungkan Database Firebase GRATIS (Spark Plan Rp0/bulan)</h4>
            <ol class="fadm-steps">
              <li>Buka <a href="https://console.firebase.google.com/" target="_blank" rel="noopener">console.firebase.google.com</a> ➔ klik <strong>Create a Project</strong> (otomatis <strong>Spark Plan GRATIS</strong>: 50.000 login/bulan &amp; 1 GB Firestore!).</li>
              <li>Di menu kiri <strong>Build ➔ Authentication ➔ Sign-in method</strong>: aktifkan <strong>Google</strong> dan <strong>Email/Password</strong>, lalu di <em>Settings ➔ Authorized domains</em> tambahkan domain GitHub Pages kamu (<code>yuniarqonita-ang.github.io</code>).</li>
              <li>Di menu <strong>Build ➔ Firestore Database</strong>: klik <strong>Create database</strong> (pilih region <code>asia-southeast2 (Jakarta)</code>), lalu buka tab <strong>Rules</strong> dan tempel isi file <code>firestore.rules</code> dari proyek ini ➔ <strong>Publish</strong>.</li>
              <li>Buka ikon gerigi <strong>Project Settings ➔ Your apps ➔ Web (&lt;/&gt;)</strong> ➔ salin objek <code>firebaseConfig</code> lalu tempel ke kotak di bawah (untuk tes langsung) atau ke file <code>js/firebase_config.js</code> (agar aktif untuk semua pengunjung GitHub Pages!).</li>
            </ol>

            <form onsubmit="kodiAdminSaveFirebaseConfig(event)" class="fadm-setup-form">
              <label>📋 Tempel Blok <code>firebaseConfig</code> dari Firebase Console:</label>
              <textarea id="adm-fb-json" rows="6" placeholder='{
  apiKey: "AIzaSy...",
  authDomain: "proyekmu.firebaseapp.com",
  projectId: "proyekmu",
  storageBucket: "proyekmu.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456:web:abcdef"
}'></textarea>
              <div class="fadm-setup-btns">
                <button type="submit" class="kvip-btn primary">🔥 Simpan &amp; Sambungkan Firebase</button>
                ${isCloud ? `<button type="button" class="kvip-btn danger" onclick="kodiAdminClearFirebaseOverride()">Putuskan Koneksi Lokal</button>` : ""}
              </div>
            </form>

            <hr class="fadm-hr" />

            <form onsubmit="kodiAdminSaveWaSettings(event)" class="fadm-wa-form">
              <div>
                <label>📱 Nomor WhatsApp Admin (opsional, untuk tombol minta voucher):</label>
                <input type="text" id="adm-wa-num" value="${esc(cfg.whatsappNumber || "")}" placeholder="6281234567890" />
              </div>
              <div>
                <label>📧 Tambah Email Google Admin Utama:</label>
                <input type="email" id="adm-admin-email" value="${esc((cfg.adminEmails || [])[0] || "")}" placeholder="emailkamu@gmail.com" />
              </div>
              <button type="submit" class="kvip-btn gold">💾 Simpan Pengaturan</button>
            </form>
          </div>
        `}
      </div>
    `;
  };

  // Auto-initialize once DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(initFirebaseIfConfigured, 40));
  } else {
    setTimeout(initFirebaseIfConfigured, 40);
  }
})();
