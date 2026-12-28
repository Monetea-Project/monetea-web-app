// Langkah perbaikan untuk galat Google Drive (tombol "Cara memperbaiki" di halaman Google Drive).
// Jenis galat dikenali dari teks pesannya: pesan dibuat oleh src/lib/drive-error.ts, src/lib/drive-checks.ts,
// server/gdrive.ts dan src/web/gdrive.ts, lalu sampai ke tampilan sebagai teks biasa.

export type Fix = { title: string; steps: string[]; link?: { label: string; url: string } };
export type FixEnv = { web: boolean; builtin: boolean };

const reconnect = (env: FixEnv): string[] => env.web
  ? ["Di kartu “Akun Google Drive”, tekan “Masuk dengan Google”.", "Pilih akun Google yang sama seperti sebelumnya.", "Di layar izin Google, centang semua kotak Google Drive lalu tekan Lanjutkan.", "Ulangi aksi yang tadi gagal."]
  : ["Di kartu “Akun Google Drive”, tekan “Putuskan”.", "Tekan “Masuk dengan Google”.", "Selesaikan login di browser: pilih akun yang sama dan centang semua kotak Google Drive.", "Kembali ke aplikasi, lalu ulangi aksi yang tadi gagal."];

const RULES: { test: RegExp; fix: (env: FixEnv) => Fix }[] = [
  {
    test: /Client ID Google (yang )?lain|has not granted the app|appNotAuthorizedToFile/i,
    fix: () => ({
      title: "Berkas di Drive dibuat oleh Client ID lain",
      steps: [
        "Bila data di Drive mungkin lebih baru dari perangkat ini, tekan Pull dulu (membaca masih diizinkan, hanya menimpa yang ditolak).",
        "Buka Google Drive, lalu masuk ke folder Monetea → Sync.",
        "Ganti nama folder “<nama vault> Sync” milik vault ini, mis. tambahkan “ (lama)” di belakangnya. Atau pindahkan folder itu keluar dari folder Sync.",
        "Kembali ke aplikasi, tekan Push. Folder sinkron dibuat ulang oleh Client ID yang sekarang.",
        "Jalankan Tes koneksi lagi: “Hak tulis folder sinkron” seharusnya ✓.",
        "Supaya tidak terulang: pakai Client ID dari project Google Cloud yang SAMA di versi web, aplikasi desktop, dan mode pengembangan (npm run dev). Setelah folder lama tidak dipakai lagi, boleh dihapus.",
      ],
      link: { label: "Buka Google Drive", url: "https://drive.google.com/drive/my-drive" },
    }),
  },
  {
    test: /OAuth client was not found|invalid_client|unauthorized_client/i,
    fix: (env) => ({
      title: "Client ID tidak dikenali Google",
      steps: env.builtin
        ? [
          env.web ? "Client ID bawaan versi web sedang bermasalah. Ini bukan kesalahan Anda." : "Client ID bawaan aplikasi ini sedang bermasalah. Ini bukan kesalahan Anda.",
          env.web ? "Coba lagi beberapa saat; bila tetap gagal, pakai aplikasi desktop sementara waktu." : "Periksa pembaruan aplikasi atau coba lagi beberapa saat.",
        ]
        : [
          "Buka Google Cloud Console → APIs & Services → Credentials.",
          "Pastikan OAuth Client ID yang Anda pakai masih ada (tidak dihapus) dan berada di project yang benar.",
          env.web ? "Salin Client ID itu (tipe Web application)." : "Salin Client ID dan Client secret-nya (tipe Desktop app). Bila secret lupa, buat secret baru.",
          "Di aplikasi: Putuskan, tekan “Ganti Client ID”, isi Client ID" + (env.web ? "" : " dan Client secret") + ", lalu Masuk dengan Google.",
        ],
      link: env.builtin ? undefined : { label: "Buka Google Cloud Console", url: "https://console.cloud.google.com/apis/credentials" },
    }),
  },
  {
    test: /Sesi Google (sudah )?berakhir|Sambungan Google Drive berakhir|Belum terhubung ke Google Drive|Sesi login kedaluwarsa/i,
    fix: (env) => ({ title: "Masuk ke Google lagi", steps: reconnect(env) }),
  },
  {
    test: /Izin menulis ke Drive \(drive\.file\) belum disetujui|Izin yang diberikan saat masuk Google tidak lengkap/i,
    fix: (env) => ({ title: "Lengkapi izin Google Drive", steps: [...reconnect(env).slice(0, -1), "Jangan hapus centang mana pun di layar izin Google, lalu ulangi aksinya."] }),
  },
  {
    test: /\(drive\.readonly\) belum disetujui/i,
    fix: (env) => ({ title: "Izinkan aplikasi membaca Drive", steps: ["Ini hanya perlu bila Anda memakai usulan perubahan dari Claude. Backup, Pull, dan Push tetap jalan tanpa izin ini.", ...reconnect(env).slice(0, -1), "Jalankan Tes koneksi lagi: “Izin Google Drive” seharusnya ✓."] }),
  },
  {
    test: /tidak punya hak mengubah berkas/i,
    fix: () => ({ title: "Berkas milik akun lain", steps: ["Buka berkas itu di Google Drive dan lihat pemiliknya (klik kanan → Bagikan).", "Bila milik akun lain, masuk ke aplikasi dengan akun pemiliknya, atau minta pemiliknya memberi akses Editor.", "Atau ganti nama folder sinkron vault ini di Drive, lalu Push agar dibuat ulang di Drive Anda."], link: { label: "Buka Google Drive", url: "https://drive.google.com/drive/my-drive" } }),
  },
  {
    test: /Penyimpanan Google Drive Anda penuh|Drive penuh|hampir habis/i,
    fix: () => ({ title: "Kosongkan ruang Google Drive", steps: ["Buka halaman penyimpanan Google untuk melihat apa yang memakan ruang.", "Kosongkan Sampah Google Drive (berkas di Sampah tetap dihitung).", "Di halaman ini, bagian Riwayat backup: hapus backup lama yang tidak diperlukan.", "Bila masih kurang, hapus berkas besar lain atau tambah kuota Google One.", "Ulangi Backup/Push."], link: { label: "Buka penyimpanan Google", url: "https://one.google.com/storage" } }),
  },
  {
    test: /Terlalu banyak permintaan/i,
    fix: () => ({ title: "Tunggu sebentar", steps: ["Tunggu 1–2 menit tanpa menekan tombol apa pun.", "Ulangi aksinya satu kali.", "Bila masih gagal, tunggu 10 menit lalu coba lagi."] }),
  },
  {
    test: /Google Drive API belum diaktifkan/i,
    fix: () => ({ title: "Aktifkan Google Drive API", steps: ["Buka Google Cloud Console dengan akun pemilik project Client ID.", "Pilih project yang berisi Client ID aplikasi ini.", "Buka APIs & Services → Library, cari “Google Drive API”, lalu tekan Enable.", "Tunggu 2–5 menit, lalu ulangi."], link: { label: "Buka Google Drive API", url: "https://console.cloud.google.com/apis/library/drive.googleapis.com" } }),
  },
  {
    test: /Server Google Drive sedang bermasalah/i,
    fix: () => ({ title: "Gangguan di Google", steps: ["Tidak ada yang perlu diubah di aplikasi atau data Anda.", "Lihat apakah Google Drive sedang gangguan di halaman status Google Workspace.", "Ulangi beberapa menit lagi."], link: { label: "Status Google Workspace", url: "https://www.google.com/appsstatus/dashboard/" } }),
  },
  {
    test: /Tidak bisa menghubungi Google Drive|Gagal memuat skrip login Google|Failed to fetch|fetch failed/i,
    fix: () => ({ title: "Periksa koneksi internet", steps: ["Pastikan perangkat terhubung ke internet (coba buka situs lain).", "Matikan sementara VPN, proxy, atau pemblokir iklan yang mungkin memblokir google.com / googleapis.com.", "Bila memakai Wi-Fi kantor/sekolah, coba jaringan lain (mis. hotspot HP).", "Ulangi aksinya."] }),
  },
  {
    test: /finance\.json di Drive rusak/i,
    fix: () => ({ title: "Data di Drive rusak", steps: ["Buka aplikasi di perangkat yang datanya benar.", "Buka tab Penyimpanan & Pencadangan, tekan Push. finance.json di Drive ditimpa dengan data yang benar.", "Di perangkat lain, tekan Pull."] }),
  },
  {
    test: /belum ada di Drive|tidak ada data untuk diambil/i,
    fix: () => ({ title: "Unggah vault ke Drive dulu", steps: ["Buka aplikasi di perangkat yang punya data vault ini.", "Buka tab Penyimpanan & Pencadangan, tekan Push.", "Pastikan nama vault di kedua perangkat sama persis (huruf besar/kecil tidak masalah).", "Di perangkat ini, tekan Pull."] }),
  },
  {
    test: /tidak ditemukan di folder Monetea\/Backup|tidak ada lagi di Drive/i,
    fix: () => ({ title: "Berkas sudah tidak ada", steps: ["Tekan “Bandingkan ulang” atau muat ulang halaman ini agar daftar diperbarui.", "Bila folder sinkron vault ini terhapus, tekan Push untuk membuatnya lagi.", "Bila backup terhapus, cek Sampah Google Drive; berkas di sana bisa dipulihkan selama 30 hari."], link: { label: "Buka Sampah Google Drive", url: "https://drive.google.com/drive/trash" } }),
  },
  {
    test: /sedang berjalan/i,
    fix: () => ({ title: "Tunggu proses sebelumnya", steps: ["Tunggu sampai proses sebelumnya selesai (tombol tidak lagi menampilkan “…”).", "Ulangi aksinya."] }),
  },
];

/** Langkah perbaikan untuk sebuah pesan galat, atau null bila tidak dikenali. */
export function driveFix(text: string, env: FixEnv): Fix | null {
  const r = RULES.find((x) => x.test.test(text));
  return r ? r.fix(env) : null;
}
