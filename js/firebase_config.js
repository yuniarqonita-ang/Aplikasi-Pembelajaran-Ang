/* ============================================================================
   FIREBASE_CONFIG.JS — Konfigurasi Database Gratis Firebase + Pembayaran & QRIS
   Cara Mengaktifkan Cloud Realtime Antar-HP dalam 3 Menit:
   1. Buka https://console.firebase.google.com/ -> Add Project (Paket Spark / GRATIS)
   2. Aktifkan: Authentication (Google & Email/Password) + Firestore Database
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

  // Aktifkan gerbang Voucher VIP untuk Paket 2, 3, 5, 6, 7, 8, 9, 10 (Paket 1 & 4 online selalu GRATIS!):
  vipGateEnabled: true,

  // Kunci SEMUA tombol Download PDF (termasuk PDF Paket 1 & 4 + Master Smart Notes) dengan layar Pembayaran / VIP!
  gateAllPdfDownloads: true,

  // Paket yang SELALU GRATIS untuk latihan CAT online (bahkan tanpa voucher):
  freePackageIds: ["paket-28", "paket-jadasn"],

  // Jumlah halaman Smart Notes yang gratis dibaca online tanpa VIP (VIP buka seluruh 39 halaman + Download 11 PDF!):
  freeSmartNotesLimit: 10,

  // Nomor WhatsApp Admin untuk konfirmasi bukti transfer & kirim kode voucher (format 628xxx):
  whatsappNumber: "",
  proPriceLabel: "Akses VIP Penuh (10 Paket CAT • 1.015 Soal • 11 PDF)",
  promoNote: "Punya kode voucher dari teman/admin? Tukarkan langsung agar akunmu berubah jadi 👑 VIP Gratis!"
};

// Pengaturan Harga Ramah Kantong Indonesia, Rekening Transfer & QRIS (bisa diubah langsung dari Admin Panel!)
window.KODI_PAYMENT_CONFIG = {
  vipPrice: 29000,           // Harga Promo VIP ALL-IN (Sekali bayar selamanya!)
  vipNormalPrice: 99000,     // Harga coret pembanding
  pdfSinglePrice: 10000,     // Harga eceran 1 PDF Tryout (110 Soal + Pembahasan Rumus Cepat)
  smartNotesPdfPrice: 15000, // Harga eceran 1 Master PDF Ringkasan Smart Notes (39 Halaman Utuh)
  bankName: "",              // Contoh: "BCA" / "BRI" / "Mandiri" / "BNI" / "SeaBank"
  bankAccount: "",           // Contoh: "1234567890"
  bankHolder: "",            // Contoh: "Yuniar Qonita"
  ewalletInfo: "",           // Contoh: "DANA / GoPay / OVO / ShopeePay: 0812-xxxx-xxxx"
  qrisImageSrc: "",          // Contoh: "assets/qris_admin.png" (atau upload langsung dari Admin Panel Tab 5!)
  paymentNote: "Sekali bayar TANPA langganan bulanan! Bisa bayar lewat QRIS (GoPay, DANA, OVO, ShopeePay, M-Banking) atau transfer rekening. Setelah transfer, kirim bukti ke WhatsApp Admin agar langsung dikirim Kode Voucher VIP!"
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
