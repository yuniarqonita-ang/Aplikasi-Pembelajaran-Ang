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
  const LOCAL_PAYMENT_OVERRIDE_KEY = "kodi_payment_config_override_v1";

  function formatRupiah(num) {
    const n = Math.max(0, Number(num) || 0);
    return "Rp" + n.toLocaleString("id-ID");
  }

  function getPaymentConfig() {
    const base = window.KODI_PAYMENT_CONFIG || {
      vipPrice: 29000,
      vipNormalPrice: 99000,
      pdfSinglePrice: 10000,
      smartNotesPdfPrice: 15000,
      bankName: "",
      bankAccount: "",
      bankHolder: "",
      ewalletInfo: "",
      qrisImageSrc: "",
      paymentNote: "Sekali bayar TANPA langganan bulanan! Setelah transfer / scan QRIS, kirim bukti ke WhatsApp Admin agar langsung mendapat Kode Voucher VIP."
    };
    const ov = loadJson(LOCAL_PAYMENT_OVERRIDE_KEY, {});
    return { ...base, ...ov };
  }

  function savePaymentConfigOverride(partial) {
    const curr = loadJson(LOCAL_PAYMENT_OVERRIDE_KEY, {});
    const merged = { ...curr, ...partial };
    saveJson(LOCAL_PAYMENT_OVERRIDE_KEY, merged);
    if (state.mode === "firebase" && state.db && isCurrentUserAdmin()) {
      state.db.collection("settings").doc("paymentConfig").set(merged, { merge: true }).catch(() => {});
    }
    refreshAppViews();
  }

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
      proPriceLabel: "Akses VIP Penuh (10 Paket CAT • 1.015 Soal • 11 PDF)",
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
    modalTab: "payment", // 'payment' | 'voucher' | 'auth' | 'info'
    selectedPayPlan: "vip", // 'vip' | 'single'
    requestedItemTitle: "",
    requestedItemPrice: 10000,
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

  window.kodiCanDownloadPdf = function () {
    const cfg = getVipSettings();
    if (cfg.gateAllPdfDownloads === false) return true;
    return hasVipAccess();
  };

  window.kodiGetPaymentSummary = function () {
    return getPaymentConfig();
  };

  window.kodiOpenPaymentForPdf = function (itemTitle, singlePrice) {
    if (window.sfx) sfx.playClick();
    const pCfg = getPaymentConfig();
    state.modalOpen = true;
    state.modalTab = "payment";
    state.selectedPayPlan = "vip";
    state.requestedItemTitle = itemTitle || "File PDF CPNS Lengkap";
    state.requestedItemPrice = Number(singlePrice) || pCfg.pdfSinglePrice || 10000;
    state.statusMsg = null;
    renderAuthModalDOM();
  };

  window.kodiSelectPayPlan = function (planKey) {
    if (window.sfx) sfx.playClick();
    state.selectedPayPlan = planKey === "single" ? "single" : "vip";
    renderAuthModalDOM();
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

      // Load global appConfig & paymentConfig from Firestore if present
      state.db.collection("settings").doc("appConfig").get().then(doc => {
        if (doc.exists) {
          saveJson(LOCAL_SETTINGS_OVERRIDE_KEY, doc.data());
          refreshAppViews();
        }
      }).catch(() => {});
      state.db.collection("settings").doc("paymentConfig").get().then(doc => {
        if (doc.exists) {
          saveJson(LOCAL_PAYMENT_OVERRIDE_KEY, doc.data());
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
        // Auto-seed default vouchers (TEMAN-ANG-2026, VIP-CPNS-2027) once into Firestore if missing
        (async () => {
          try {
            const defaults = window.KODI_DEFAULT_VOUCHERS || [];
            for (const dv of defaults) {
              const ref = state.db.collection("vouchers").doc(dv.code);
              const snap = await ref.get();
              if (!snap.exists) {
                await ref.set({ ...dv, usedBy: Array.isArray(dv.usedBy) ? dv.usedBy : [] });
              }
            }
          } catch (_) {}
          loadCloudAdminData();
        })();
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
        state.statusMsg = { type: "ok", text: `🎉 SELAMAT! Kode ${rawCode} berhasil ditukar! Seluruh 10 Paket CAT (1.015 Soal), 39 Hal Smart Notes & 11 PDF sekarang TERBUKA PENUH!` };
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
    state.modalTab = tab || (state.user ? "payment" : "auth");
    if (tab !== "payment") state.requestedItemTitle = "";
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
    const pCfg = getPaymentConfig();
    const u = state.user;
    const isVip = hasVipAccess();
    const pkgCount = (window.CPNS_PACKAGES || []).length || 10;
    const totalQ = (window.CPNS_QUESTION_BANK || []).length || 1015;
    const notesCount = Object.keys(window.CPNS_STUDY_MATERIALS || {}).length || 39;
    const totalPdfs = pkgCount + 1;

    const selPlan = state.selectedPayPlan || "vip";
    const singleItem = state.requestedItemTitle || "1 File PDF Tryout / Smart Notes";
    const singleAmt = state.requestedItemTitle ? (state.requestedItemPrice || pCfg.pdfSinglePrice || 10000) : (pCfg.pdfSinglePrice || 10000);
    const chosenLabel = selPlan === "single"
      ? `Eceran ${singleItem} (${formatRupiah(singleAmt)})`
      : `Paket VIP ALL-IN Selamanya — ${pkgCount} Paket CAT + ${totalPdfs} PDF (${formatRupiah(pCfg.vipPrice || 29000)})`;
    const chosenAmt = selPlan === "single" ? singleAmt : (pCfg.vipPrice || 29000);

    const waNum = (cfg.whatsappNumber || "").replace(/[^0-9]/g, "");
    const waPayText = encodeURIComponent(
      `Halo Admin! Saya ingin aktivasi ${chosenLabel}.\nEmail akun saya: ${u ? u.email : "(belum login)"}\nNominal transfer: ${formatRupiah(chosenAmt)}\nBerikut saya lampirkan bukti transfer/QRIS ya:`
    );
    const waVoucherText = encodeURIComponent(`Halo Admin! Saya ingin meminta kode voucher VIP CPNS untuk akun saya (${u ? u.email : "belum login"}).`);
    const waPayUrl = waNum ? `https://wa.me/${waNum}?text=${waPayText}` : "";
    const waVoucherUrl = waNum ? `https://wa.me/${waNum}?text=${waVoucherText}` : "";

    const hasBank = !!(pCfg.bankAccount && pCfg.bankAccount.trim());
    const hasEwallet = !!(pCfg.ewalletInfo && pCfg.ewalletInfo.trim());
    const hasQris = !!(pCfg.qrisImageSrc && pCfg.qrisImageSrc.trim());

    const modalTitle =
      state.modalTab === "payment" ? "💳 Pembayaran & Akses PDF / VIP" :
      state.modalTab === "voucher" ? "🎟️ Tukar Kode Voucher VIP" :
      state.modalTab === "auth" ? "👤 Akun Privat Pejuang CPNS" :
      "👑 Manfaat Akun VIP CPNS";

    root.innerHTML = `
      <div class="kvip-backdrop" onclick="if(event.target===this) closeKodiAuthModal()">
        <div class="kvip-modal">
          <div class="kvip-modal-head">
            <div>
              <span class="kvip-mode-chip ${state.mode === 'firebase' ? 'cloud' : 'local'}">
                ${state.mode === 'firebase' ? '☁️ Cloud Firebase Aktif' : '⚡ Pembayaran, Akun & Voucher VIP'}
              </span>
              <h3>${modalTitle}</h3>
            </div>
            <button type="button" class="kvip-close-btn" onclick="closeKodiAuthModal()">✕</button>
          </div>

          <div class="kvip-tabs four">
            <button type="button" class="kvip-tab ${state.modalTab === 'payment' ? 'active' : ''}" onclick="setKodiModalTab('payment')">
              💳 Beli VIP
            </button>
            <button type="button" class="kvip-tab ${state.modalTab === 'voucher' ? 'active' : ''}" onclick="setKodiModalTab('voucher')">
              🎟️ Voucher
            </button>
            <button type="button" class="kvip-tab ${state.modalTab === 'auth' ? 'active' : ''}" onclick="setKodiModalTab('auth')">
              👤 ${u ? 'Akun' : 'Masuk'}
            </button>
            <button type="button" class="kvip-tab ${state.modalTab === 'info' ? 'active' : ''}" onclick="setKodiModalTab('info')">
              👑 Manfaat
            </button>
          </div>

          ${state.statusMsg ? `
            <div class="kvip-alert ${state.statusMsg.type}">${esc(state.statusMsg.text)}</div>
          ` : ""}

          ${state.modalTab === "payment" ? `
            <div class="kvip-pay-wrap">
              ${state.requestedItemTitle ? `
                <div class="kvip-pay-context">
                  📥 Kamu memilih: <strong>${esc(state.requestedItemTitle)}</strong>
                </div>
              ` : ""}

              <div class="kvip-pay-plans">
                <button type="button" class="kvip-plan-card best ${selPlan === 'vip' ? 'selected' : ''}" onclick="kodiSelectPayPlan('vip')">
                  <span class="kpc-ribbon">⭐ PALING HEMAT • REKOMENDASI</span>
                  <strong>👑 VIP ALL-IN SELAMANYA</strong>
                  <div class="kpc-price-row">
                    <span class="kpc-strike">${formatRupiah(pCfg.vipNormalPrice || 99000)}</span>
                    <span class="kpc-price">${formatRupiah(pCfg.vipPrice || 29000)}</span>
                  </div>
                  <small>Buka <strong>SEMUA ${pkgCount} Paket CAT (${totalQ.toLocaleString("id-ID")} Soal)</strong>, <strong>${notesCount} Hal Smart Notes</strong>, &amp; <strong>Download SEMUA ${totalPdfs} PDF</strong> (sekali bayar!)</small>
                </button>

                <button type="button" class="kvip-plan-card ${selPlan === 'single' ? 'selected' : ''}" onclick="kodiSelectPayPlan('single')">
                  <span class="kpc-ribbon sub">📥 ECERAN 1 PDF</span>
                  <strong>${esc(state.requestedItemTitle ? "File PDF Pilihan Ini" : "Download 1 File PDF")}</strong>
                  <div class="kpc-price-row">
                    <span class="kpc-price">${formatRupiah(singleAmt)}</span>
                  </div>
                  <small>Khusus 1 file PDF pilihanmu. Tambah sedikit saja sudah dapat <strong>SEMUA ${totalPdfs} PDF + ${pkgCount} Tryout CAT</strong> di paket VIP!</small>
                </button>
              </div>

              <div class="kvip-pay-method-box">
                <div class="kpm-head">🏦 Metode Pembayaran (Semua E-Wallet &amp; Bank)</div>

                ${hasQris ? `
                  <div class="kpm-qris-card">
                    <div class="kpm-qris-lbl">📱 Scan QRIS (GoPay • DANA • OVO • ShopeePay • M-Banking)</div>
                    <img src="${esc(pCfg.qrisImageSrc)}" alt="QRIS Pembayaran Resmi" class="kpm-qris-img" />
                    <small>Nominal transfer: <strong>${formatRupiah(chosenAmt)}</strong></small>
                  </div>
                ` : ""}

                ${hasBank ? `
                  <div class="kpm-bank-row">
                    <div>
                      <span class="kpm-bank-name">🏦 Transfer Bank ${esc(pCfg.bankName || "Resmi")}</span>
                      <strong class="kpm-bank-acc">${esc(pCfg.bankAccount)}</strong>
                      <small>a.n. <strong>${esc(pCfg.bankHolder || "Admin Akademi Kodi")}</strong> • Nominal: <strong>${formatRupiah(chosenAmt)}</strong></small>
                    </div>
                    <button type="button" class="kvip-copy-btn" onclick="kodiCopyText('${esc(pCfg.bankAccount)}', 'No. Rekening ${esc(pCfg.bankName)}')">📋 Salin</button>
                  </div>
                ` : ""}

                ${hasEwallet ? `
                  <div class="kpm-ewallet-row">
                    <span>📱 <strong>E-Wallet:</strong> ${esc(pCfg.ewalletInfo)}</span>
                  </div>
                ` : ""}

                ${(!hasQris && !hasBank && !hasEwallet) ? `
                  <div class="kvip-alert info" style="margin-bottom:0;">
                    💳 <strong>Pembayaran via QRIS &amp; Transfer Rekening siap digunakan!</strong><br>
                    Admin belum mengisi nomor rekening / QRIS di halaman ini. Silakan hubungi Admin untuk info rekening atau tukarkan <strong>Kode Voucher VIP</strong> jika kamu sudah punya!
                  </div>
                ` : ""}
              </div>

              <p class="kvip-pay-note">${esc(pCfg.paymentNote)}</p>

              <div class="kvip-pay-actions">
                ${waPayUrl ? `
                  <a href="${esc(waPayUrl)}" target="_blank" rel="noopener" class="kvip-wa-btn full">
                    💬 Kirim Bukti Transfer (${formatRupiah(chosenAmt)}) via WhatsApp Admin
                  </a>
                ` : `
                  <button type="button" class="kvip-btn primary full" onclick="alert('Silakan simpan bukti transfer sebesar ${formatRupiah(chosenAmt)} dan kirimkan ke Admin untuk mendapatkan Kode Voucher VIP!')">
                    ✅ Saya Sudah Transfer ${formatRupiah(chosenAmt)} (Konfirmasi ke Admin)
                  </button>
                `}
                <button type="button" class="kvip-btn gold full" onclick="setKodiModalTab('voucher')">
                  🎟️ Sudah Punya Kode Voucher Gratis/VIP? Tukar di Sini ▶
                </button>
              </div>
            </div>
          ` : state.modalTab === "auth" ? (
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
                ${!isVip ? `<button type="button" class="kvip-btn gold" onclick="setKodiModalTab('payment')">💳 Upgrade VIP (${formatRupiah(pCfg.vipPrice || 29000)})</button>` : ""}
                ${!isVip ? `<button type="button" class="kvip-btn primary" onclick="setKodiModalTab('voucher')">🎟️ Tukar Voucher</button>` : ""}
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
              <div style="margin-top: 10px; display: flex; flex-direction: column; gap: 8px; align-items: center;">
                <button type="button" class="kvip-btn primary full" onclick="setKodiModalTab('payment')">
                  💳 Belum punya kode? Beli VIP All-In (${formatRupiah(pCfg.vipPrice || 29000)}) ▶
                </button>
                ${waVoucherUrl ? `
                  <a href="${esc(waVoucherUrl)}" target="_blank" rel="noopener" class="kvip-wa-btn">
                    💬 Hubungi Admin via WhatsApp
                  </a>
                ` : ""}
              </div>
            </div>
          ` : `
            <div class="kvip-compare-grid">
              <div class="kvip-comp-card">
                <h4>🆓 Akun Gratis (Free)</h4>
                <ul>
                  <li>✅ Latihan Online Paket 1 (110 Soal) &amp; Paket 4 (25 Soal)</li>
                  <li>✅ Mini Tryout &amp; Timer CAT Realtime</li>
                  <li>✅ Smart Notes Hal. 1–10 Online</li>
                  <li>✅ Studio PDF &amp; 1.000 Foto (100% Gratis!)</li>
                </ul>
              </div>
              <div class="kvip-comp-card vip">
                <h4>👑 Akun VIP (${formatRupiah(pCfg.vipPrice || 29000)} / Voucher!)</h4>
                <ul>
                  <li>🌟 Buka <strong>SEMUA ${pkgCount} Paket CAT (${totalQ.toLocaleString("id-ID")} Soal!)</strong></li>
                  <li>🌟 Tryout Adaptif Realtime Tanpa Batas</li>
                  <li>🌟 Smart Notes Lengkap <strong>${notesCount} Halaman Utuh</strong></li>
                  <li>🌟 Download <strong>Semua ${totalPdfs} File PDF</strong> (Materi + Tryout)</li>
                </ul>
              </div>
            </div>
            <div class="kvip-actions-row" style="margin-top: 12px;">
              <button type="button" class="kvip-btn primary full" onclick="setKodiModalTab('payment')">
                💳 Beli VIP All-In (${formatRupiah(pCfg.vipPrice || 29000)}) ▶
              </button>
              <button type="button" class="kvip-btn gold full" onclick="setKodiModalTab('voucher')">
                🎟️ Tukar Kode Voucher VIP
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
            <button type="button" class="cab-btn pay" onclick="openKodiAuthModal('payment')">
              💳 Beli VIP (${formatRupiah(getPaymentConfig().vipPrice || 29000)})
            </button>
            <button type="button" class="cab-btn voucher" onclick="openKodiAuthModal('voucher')">
              🎟️ Tukar Voucher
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

  window.kodiAdminTogglePdfGate = function (enabled) {
    saveVipSettingsOverride({ gateAllPdfDownloads: !!enabled });
  };

  window.kodiAdminSavePaymentSettings = function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const vipPrice = Math.max(1000, parseInt(document.getElementById("adm-pay-vip")?.value || "29000", 10));
    const pdfSinglePrice = Math.max(1000, parseInt(document.getElementById("adm-pay-single")?.value || "10000", 10));
    const smartNotesPdfPrice = Math.max(1000, parseInt(document.getElementById("adm-pay-sn")?.value || "15000", 10));
    const bankName = (document.getElementById("adm-pay-bank")?.value || "").trim();
    const bankAccount = (document.getElementById("adm-pay-acc")?.value || "").trim();
    const bankHolder = (document.getElementById("adm-pay-holder")?.value || "").trim();
    const ewalletInfo = (document.getElementById("adm-pay-ewallet")?.value || "").trim();
    const waNum = (document.getElementById("adm-pay-wa")?.value || "").trim();
    savePaymentConfigOverride({ vipPrice, pdfSinglePrice, smartNotesPdfPrice, bankName, bankAccount, bankHolder, ewalletInfo });
    if (waNum !== undefined) saveVipSettingsOverride({ whatsappNumber: waNum });
    alert("✅ Pengaturan Harga, Rekening & WhatsApp pembayaran berhasil disimpan!");
  };

  window.kodiAdminUploadQris = function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      const img = new Image();
      img.onload = function () {
        const maxSide = 440;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const cv = document.createElement("canvas");
        cv.width = Math.round(img.width * scale);
        cv.height = Math.round(img.height * scale);
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        const dataUrl = cv.toDataURL("image/png");
        savePaymentConfigOverride({ qrisImageSrc: dataUrl });
        alert("✅ Gambar QRIS berhasil diunggah & langsung tampil di layar pembayaran!");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.kodiAdminClearQris = function () {
    if (!confirm("Hapus gambar QRIS saat ini?")) return;
    savePaymentConfigOverride({ qrisImageSrc: "" });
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
    const pCfg = getPaymentConfig();
    const fbCfg = getEffectiveFirebaseConfig();
    const isCloud = state.mode === "firebase";
    const usersList = isCloud ? state.cloudUsersCache : Object.values(getLocalUsers());
    const vouchersList = isCloud ? state.cloudVouchersCache : getLocalVouchers();
    const sub = state.adminSubView || "users";
    const pkgCount = (window.CPNS_PACKAGES || []).length || 10;
    const totalPdfs = pkgCount + 1;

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
              : 'Kamu sudah bisa tes pembayaran, buat kode voucher, tukar kode, & lihat daftar user di perangkat ini. Untuk laporan antar-HP (semua teman), tempel 6 baris Firebase gratis di tab "4. Setup Firebase"!'}</p>
          </div>
          <div class="fadm-status-actions">
            <label class="fadm-gate-toggle">
              <input type="checkbox" ${cfg.vipGateEnabled ? "checked" : ""} onchange="kodiAdminToggleVipGate(this.checked)" />
              <span>🔒 Kunci Paket 2–${pkgCount} (VIP)</span>
            </label>
            <label class="fadm-gate-toggle">
              <input type="checkbox" ${cfg.gateAllPdfDownloads !== false ? "checked" : ""} onchange="kodiAdminTogglePdfGate(this.checked)" />
              <span>📥 Kunci Semua Download PDF (Bayar/VIP)</span>
            </label>
            <button type="button" class="kvip-btn primary" onclick="kodiAdminRefreshData()">🔄 Refresh</button>
          </div>
        </div>

        <!-- 4 KARTU KPI -->
        <div class="fadm-kpi-grid">
          <div class="fadm-kpi"><span>👥 Total Pengguna</span><strong>${usersList.length}</strong><small>${isCloud ? 'Semua perangkat (Cloud)' : 'Tercatat lokal'}</small></div>
          <div class="fadm-kpi vip"><span>👑 Pengguna VIP/Pro</span><strong>${vipCount}</strong><small>Buka ${pkgCount} Paket &amp; ${totalPdfs} PDF</small></div>
          <div class="fadm-kpi"><span>🎟️ Voucher Aktif</span><strong>${activeVouchers} / ${vouchersList.length}</strong><small>Siap dibagikan ke teman</small></div>
          <div class="fadm-kpi"><span>💳 Harga VIP All-In</span><strong>${formatRupiah(pCfg.vipPrice || 29000)}</strong><small>Eceran PDF ${formatRupiah(pCfg.pdfSinglePrice || 10000)}</small></div>
        </div>

        <!-- 4 SUB-NAV -->
        <div class="fadm-subtabs">
          <button type="button" class="fadm-subtab ${sub === 'users' ? 'active' : ''}" onclick="kodiSetAdminVipSubView('users')">📊 1. Laporan Pengguna (${usersList.length})</button>
          <button type="button" class="fadm-subtab ${sub === 'vouchers' ? 'active' : ''}" onclick="kodiSetAdminVipSubView('vouchers')">🎟️ 2. Kode Voucher VIP (${vouchersList.length})</button>
          <button type="button" class="fadm-subtab ${sub === 'payment' ? 'active' : ''}" onclick="kodiSetAdminVipSubView('payment')">💳 3. Pembayaran, Rekening &amp; QRIS</button>
          <button type="button" class="fadm-subtab ${sub === 'setup' ? 'active' : ''}" onclick="kodiSetAdminVipSubView('setup')">🔥 4. Setup Firebase Gratis</button>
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
        ` : sub === "payment" ? `
          <div class="fadm-panel">
            <h4>💳 Pengaturan Harga Ramah Kantong, Rekening Bank &amp; QRIS</h4>
            <p class="fadm-desc">Semua dana dari pembeli masuk <strong>100% langsung ke rekeningmu (0% potongan!)</strong>. Dengan 1 gambar QRIS (GoPay Merchant / DANA Bisnis / BCA / BRImo), pembeli bisa bayar lewat e-wallet &amp; bank apa saja!</p>

            <form onsubmit="kodiAdminSavePaymentSettings(event)" class="fadm-pay-form">
              <div class="fadm-pay-grid">
                <div>
                  <label>👑 Harga VIP ALL-IN (Rp):</label>
                  <input type="number" id="adm-pay-vip" value="${Number(pCfg.vipPrice || 29000)}" min="1000" step="1000" />
                </div>
                <div>
                  <label>📥 Harga PDF Tryout Satuan (Rp):</label>
                  <input type="number" id="adm-pay-single" value="${Number(pCfg.pdfSinglePrice || 10000)}" min="1000" step="1000" />
                </div>
                <div>
                  <label>📓 Harga PDF Smart Notes (Rp):</label>
                  <input type="number" id="adm-pay-sn" value="${Number(pCfg.smartNotesPdfPrice || 15000)}" min="1000" step="1000" />
                </div>
                <div>
                  <label>🏦 Nama Bank (BCA / BRI / Mandiri / SeaBank):</label>
                  <input type="text" id="adm-pay-bank" value="${esc(pCfg.bankName || "")}" placeholder="Contoh: BCA / SeaBank / BRI" />
                </div>
                <div>
                  <label>🔢 Nomor Rekening:</label>
                  <input type="text" id="adm-pay-acc" value="${esc(pCfg.bankAccount || "")}" placeholder="Contoh: 1234567890" />
                </div>
                <div>
                  <label>👤 Atas Nama Rekening:</label>
                  <input type="text" id="adm-pay-holder" value="${esc(pCfg.bankHolder || "")}" placeholder="Contoh: Yuniar Qonita" />
                </div>
                <div>
                  <label>📱 E-Wallet (DANA / GoPay / ShopeePay):</label>
                  <input type="text" id="adm-pay-ewallet" value="${esc(pCfg.ewalletInfo || "")}" placeholder="Contoh: DANA/GoPay: 0812-3456-7890" />
                </div>
                <div>
                  <label>💬 Nomor WhatsApp Konfirmasi Bukti Bayar:</label>
                  <input type="text" id="adm-pay-wa" value="${esc(cfg.whatsappNumber || "")}" placeholder="6281234567890 (tanpa +)" />
                </div>
              </div>
              <div style="margin-top: 12px; display: flex; gap: 10px; flex-wrap: wrap;">
                <button type="submit" class="kvip-btn gold">💾 Simpan Pengaturan Pembayaran</button>
                <button type="button" class="kvip-btn primary" onclick="kodiOpenPaymentForPdf('Contoh Preview PDF Tryout', ${Number(pCfg.pdfSinglePrice || 10000)})">👁️ Preview Layar Pembayaran</button>
              </div>
            </form>

            <hr class="fadm-hr" />

            <div class="fadm-qris-upload-box">
              <div>
                <h5 style="margin:0 0 4px;">📱 Upload Gambar QRIS Resmi (Opsional — Semua Bank &amp; E-Wallet!)</h5>
                <p class="fadm-desc" style="margin-bottom:8px;">Belum punya QRIS? Daftar gratis di aplikasi <strong>GoPay Merchant / DANA Bisnis / BRImo / BCA Merchant</strong> pakai KTP + nomor rekeningmu (gratis, MDR 0% transaksi ≤ Rp500rb!), lalu unggah gambar QRIS-nya di sini:</p>
                <input type="file" accept="image/*" onchange="kodiAdminUploadQris(this)" />
                ${pCfg.qrisImageSrc ? `<button type="button" class="fadm-mini-btn del" style="margin-left:8px;" onclick="kodiAdminClearQris()">🗑️ Hapus QRIS</button>` : ""}
              </div>
              ${pCfg.qrisImageSrc ? `<img src="${esc(pCfg.qrisImageSrc)}" alt="Preview QRIS" class="fadm-qris-prev" />` : ""}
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
