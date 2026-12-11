/* ============================================================================
   FIREBASE_CONFIG.JS — Konfigurasi Database Gratis Firebase + Pembayaran & QRIS
   Cara Mengaktifkan Cloud Realtime Antar-HP dalam 3 Menit:
   1. Buka https://console.firebase.google.com/ -> Add Project (Paket Spark / GRATIS)
   2. Aktifkan: Authentication (Google & Email/Password) + Firestore Database
   3. Project Settings -> Your Apps (Web </>) -> salin 6 baris firebaseConfig di bawah ini!
   4. Tempel isi file firestore.rules ke tab Firestore -> Rules -> Publish!
   ============================================================================ */

window.KODI_FIREBASE_CONFIG = {
  // Kredensial proyek Firebase Spark Plan GRATIS (aplikasi-pembelajaran-ang • Asia-Southeast2 Jakarta):
  apiKey: "AIzaSyBUrXZ_bSsMVIMBzPCOEF2JEQOXCUe6aMA",
  authDomain: "aplikasi-pembelajaran-ang.firebaseapp.com",
  projectId: "aplikasi-pembelajaran-ang",
  storageBucket: "aplikasi-pembelajaran-ang.firebasestorage.app",
  messagingSenderId: "1052836693173",
  appId: "1:1052836693173:web:ea3493a8c29a74f918eafc"
};

window.KODI_VIP_SETTINGS = {
  // Daftar email Google/Email Admin yang otomatis mendapat akses penuh & Laporan Pengguna:
  adminEmails: [
    "yuniarqonita@gmail.com"
  ],

  // Aktifkan gerbang Voucher VIP untuk Paket 2, 3, 5, 6, 7, 8, 9, 10 (Paket 1 & 4 online selalu GRATIS!):
  vipGateEnabled: true,

  // Kunci SEMUA tombol Download PDF (termasuk PDF Paket 1 & 4 + Master Smart Notes & ekspor Studio PDF Pro)!
  gateAllPdfDownloads: true,

  // Kunci tombol proses/unduh di Studio PDF Pro (1.000 Gambar -> PDF, Kompres, Gabung, Edit PDF) untuk non-VIP:
  gatePdfStudioTools: true,

  // Kunci modul pembelajaran lengkap lainnya (English/IELTS/TOEFL, SQL, Coding, Excel/Word, IT Tech, MTK) untuk non-VIP:
  fullAppVipGate: true,

  // Paket yang SELALU GRATIS untuk latihan CAT online (bahkan tanpa voucher):
  freePackageIds: ["paket-28", "paket-jadasn"],

  // Jumlah halaman Smart Notes yang gratis dibaca online tanpa VIP (VIP buka seluruh 39 halaman + Download 11 PDF!):
  freeSmartNotesLimit: 10,

  // Nomor WhatsApp Admin (opsional, dikosongkan agar pembeli tidak perlu kirim bukti ke WA!):
  whatsappNumber: "",
  // Email Admin penerima notifikasi pembayaran otomatis:
  notificationEmail: "yuniarqonita@gmail.com",
  proPriceLabel: "Akses VIP Penuh (12 Paket CAT • 1.205 Soal • 48 Smart Notes • 13 PDF • Klinik AI 2026)",
  promoNote: "Punya kode voucher dari teman atau dari pembelian otomatis Lynk.id? Tukarkan langsung agar akunmu berubah jadi 👑 VIP!"
};

// Pengaturan Pembayaran Otomatis Lynk.id (QRIS/E-Wallet/Bank 24 Jam) + Rekening SeaBank & Notif Email
window.KODI_PAYMENT_CONFIG = {
  vipPrice: 29000,           // Harga Promo VIP ALL-IN (Sekali bayar selamanya!)
  vipNormalPrice: 99000,     // Harga coret pembanding
  pdfSinglePrice: 10000,     // Harga eceran 1 PDF Tryout (110 Soal + Pembahasan Rumus Cepat)
  smartNotesPdfPrice: 15000, // Harga eceran 1 Master PDF Ringkasan Smart Notes (39 Halaman Utuh)
  lynkVipUrl: "https://lynk.id/yuniarang/n927v4r0gp27",       // Link Produk Langsung Lynk.id (VIP ALL-IN Rp29.000 — Otomatis 24 Jam!)
  lynkSingleUrl: "https://lynk.id/yuniarang/n927v4r0gp27",    // Link Checkout Otomatis Lynk.id
  bankName: "SeaBank",       // Bank penerima cadangan (0% potongan, tanpa WA -> upload bukti di web + notif email!)
  bankAccount: "901442864654",
  bankHolder: "YUNIAR QONITA",
  ewalletInfo: "",
  qrisImageSrc: "",
  notifyEmail: "yuniarqonita@gmail.com",
  paymentNote: "⚡ Pilih Bayar Otomatis via Lynk.id (QRIS, DANA, GoPay, OVO, ShopeePay, Transfer Bank) agar kode akses langsung terkirim otomatis 24 jam ke emailmu TANPA kirim bukti ke WA! Atau unggah bukti transfer SeaBank langsung di bawah ini."
};

// Kode Voucher VIP Bawaan (otomatis di-sync ke Cloud Firestore saat Admin login!)
window.KODI_DEFAULT_VOUCHERS = [
  {
    code: "VIP-LYNK-2026",
    label: "Kode Aktivasi Otomatis Pembeli Lynk.id (VIP ALL-IN)",
    plan: "vip",
    maxUses: 1000,
    usedCount: 0,
    usedBy: [],
    active: true,
    createdAt: "2026-12-03"
  },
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
