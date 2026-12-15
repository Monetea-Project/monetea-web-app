// Logika murni sinkronisasi Google Drive (dipakai server desktop dan versi web).
// Model ala Dapodik: Drive = "pusat". Setiap vault punya satu berkas di folder "Monetea Sync".
// Berkas itu membawa `dataRev` (sidik jari finance.json saat diunggah). Perangkat mengingat pasangan revisi
// terakhir yang sudah sinkron (SyncLink). Dari situ ketahuan siapa yang berubah sejak sinkron terakhir.

/** Kondisi hasil perbandingan. */
export type SyncState =
  | "unlinked"   // belum ada berkas di Drive untuk vault ini → unggah pertama
  | "synced"     // sama-sama tidak berubah
  | "local"      // hanya lokal yang berubah → kirim ke Drive
  | "remote"     // hanya Drive yang berubah → ambil dari Drive
  | "conflict";  // keduanya berubah (atau vault ini belum pernah ditautkan padahal Drive sudah punya data)

/** Ingatan perangkat tentang sinkron terakhir untuk satu vault. */
export type SyncLink = { fileId: string; localRev: string; remoteRev: string; at: string };

/** Info berkas sinkron di Drive. */
export type RemoteInfo = { fileId: string; dataRev: string; modifiedTime: string; device: string };

export type SyncStatus = {
  state: SyncState;
  remote?: { at: string; device: string };
  lastSyncAt?: string;
};

export function decideSync(localRev: string, link: SyncLink | null, remote: RemoteInfo | null): SyncState {
  if (!remote) return "unlinked";
  if (!link || link.fileId !== remote.fileId) return "conflict";
  const localChanged = link.localRev !== localRev;
  const remoteChanged = link.remoteRev !== remote.dataRev;
  if (localChanged && remoteChanged) return "conflict";
  if (localChanged) return "local";
  if (remoteChanged) return "remote";
  return "synced";
}

/** Hasil menjalankan sinkron. `conflict` = butuh keputusan pengguna (ulangi dengan choice). */
export type SyncResult =
  | { action: "uploaded" | "downloaded" | "none"; at: string }
  | { action: "conflict"; remote: { at: string; device: string } };

export type SyncChoice = "local" | "remote";
