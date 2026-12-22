// Ubah balasan galat Google Drive API jadi pesan yang jelas: apa yang gagal, kenapa, dan apa yang harus dilakukan.
// Dipakai versi web (src/web/gdrive.ts) dan desktop (server/gdrive.ts). Pesan dikirim ke tampilan apa adanya.

export type DriveErrorBody = { error?: { code?: number; message?: string; errors?: { reason?: string; message?: string }[] } } | null;

/** Teks langkah yang sedang dikerjakan, mis. "menulis berkas settings.json". Kosong = tidak disebut. */
export function explainDriveError(status: number, body: DriveErrorBody, step = ""): string {
  const reason = body?.error?.errors?.[0]?.reason ?? "";
  const raw = body?.error?.message ?? "";
  const where = step ? ` saat ${step}` : "";
  const tail = raw ? `\n\nPesan asli Google (${status}${reason ? `, ${reason}` : ""}): ${raw}` : `\n\n(Kode ${status}${reason ? `, ${reason}` : ""})`;
  let why: string;
  if (reason === "appNotAuthorizedToFile" || /has not granted the app .* access to the file/i.test(raw)) {
    why = "Google menolak karena berkas ini dibuat oleh Client ID Google yang lain (project Google Cloud berbeda), misalnya oleh versi desktop yang memakai Client ID berbeda dari versi web. "
      + "Aplikasi hanya boleh menulis berkas buatan project Client ID-nya sendiri.\n\n"
      + "Cara memperbaiki: (1) pakai Client ID dari project Google Cloud yang sama di versi web dan desktop; "
      + "(2) di Google Drive, pindahkan atau hapus folder “Monetea/Sync/<nama vault> Sync”; (3) lakukan Push sekali agar berkasnya dibuat ulang.";
  } else if (status === 401 || reason === "authError") {
    why = "Sesi Google sudah berakhir atau izinnya dicabut. Masuk/Hubungkan ke Google lagi, lalu ulangi.";
  } else if (reason === "insufficientPermissions" || reason === "insufficientScopes" || /insufficient authentication scopes/i.test(raw)) {
    why = "Izin yang diberikan saat masuk Google tidak lengkap. Putuskan sambungan, hubungkan lagi, dan centang semua izin Google Drive yang diminta.";
  } else if (reason === "insufficientFilePermissions" || reason === "forbidden") {
    why = "Akun Google ini tidak punya hak mengubah berkas tersebut (mungkin milik akun lain atau hanya dibagikan untuk dilihat). Periksa pemilik berkas di Google Drive.";
  } else if (reason === "storageQuotaExceeded" || (reason === "quotaExceeded" && /storage/i.test(raw))) {
    why = "Penyimpanan Google Drive Anda penuh. Kosongkan ruang (termasuk Sampah) atau tambah kuota, lalu ulangi.";
  } else if (reason === "userRateLimitExceeded" || reason === "rateLimitExceeded" || reason === "dailyLimitExceeded" || status === 429) {
    why = "Terlalu banyak permintaan ke Google Drive dalam waktu singkat. Tunggu satu-dua menit, lalu ulangi.";
  } else if (status === 404 || reason === "notFound") {
    why = "Berkas atau folder yang dicari tidak ada lagi di Drive (mungkin dihapus, dipindah, atau ada di Sampah). Ulangi; aplikasi akan mencarinya lagi atau membuat yang baru.";
  } else if (reason === "accessNotConfigured" || /has not been used in project|is disabled/i.test(raw)) {
    why = "Google Drive API belum diaktifkan di project Google Cloud untuk Client ID ini. Aktifkan “Google Drive API” di Google Cloud Console, tunggu beberapa menit, lalu ulangi.";
  } else if (status >= 500) {
    why = "Server Google Drive sedang bermasalah. Ini bukan kesalahan aplikasi atau data Anda; ulangi beberapa saat lagi.";
  } else {
    why = "Google Drive menolak permintaan ini.";
  }
  return `Gagal${where}. ${why}${tail}`;
}

/** Galat jaringan (fetch gagal sebelum ada balasan). */
export function networkError(step = "", e?: unknown): string {
  return `Gagal${step ? ` saat ${step}` : ""}. Tidak bisa menghubungi Google Drive. Periksa koneksi internet, lalu ulangi.${e instanceof Error && e.message ? `\n\n(${e.message})` : ""}`;
}
