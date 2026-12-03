/* ============================================================================
   FIREBASE_CONFIG.JS — Konfigurasi Database Gratis Firebase (Spark Plan Rp0!)
   Cara Mengaktifkan Cloud Realtime Antar-HP dalam 3 Menit:
   1. Buka https://console.firebase.google.com/ -> Add Project (Paket Spark / GRATIS)
   2. Aktifkan: Authentication (Google & Email/Password) + Firestore Database (Test/Rules)
   3. Project Settings -> Your Apps (Web </>) -> salin 6 baris firebaseConfig di bawah ini!
   4. Tempel isi file firestore.rules ke tab Firestore -> Rules -> Publish!
   ============================================================================ */

window.KODI_FIREBASE_CONFIG = {
  // Tempel kredensial proyek Firebase gratis Anda di sini (kosongkan untuk Mode Lokal otomatis):
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

window.KODI_VIP_SETTINGS = {
  // Daftar email Google/Email Admin yang otomatis mendapat akses penuh & Laporan Pengguna:
  adminEmails: [
    "yuniarqonita@gmail.com"
  ],

  // Aktifkan gerbang Voucher VIP untuk Paket 2, 3, 5, 6, 7, 8, 9 (Paket 1 & 4 selalu GRATIS!):
  vipGateEnabled: true,

  // Paket yang SELALU GRATIS untuk semua pengunjung (bahkan tanpa voucher):
  freePackageIds: ["paket-28", "paket-jadasn"],

  // Jumlah halaman Smart Notes yang gratis dibaca tanpa VIP (VIP buka seluruh 36 halaman + Download PDF!):
  freeSmartNotesLimit: 10,

  // Nomor WhatsApp Admin untuk permintaan kode voucher / konfirmasi akses (format 628xxx):
  whatsappNumber: "",
  proPriceLabel: "Akses VIP Penuh (9 Paket CAT • 905 Soal • 10 PDF)",
  promoNote: "Punya kode voucher dari teman/admin? Tukarkan langsung agar akunmu berubah jadi 👑 VIP Gratis!"
};

// Kode Voucher VIP Bawaan (otomatis bisa dipakai di Mode Lokal & bisa di-sync 1-klik ke Firestore!)
window.KODI_DEFAULT_VOUCHERS = [
  {
    code: "TEMAN-ANG-2026",
    label: "Voucher VIP Gratis Khusus Teman & Sahabat",
    plan: "vip",
    maxUses: 50,
    usedCount: 0,
    usedBy: [],
    active: true,
    createdAt: "2026-12-03"
  },
  {
    code: "VIP-CPNS-2027",
    label: "Voucher Akses Penuh Pejuang CPNS 2026/2027",
    plan: "vip",
    maxUses: 100,
    usedCount: 0,
    usedBy: [],
    active: true,
    createdAt: "2026-12-03"
  }
];
