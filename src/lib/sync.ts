// Logika murni sinkronisasi Google Drive (dipakai server desktop dan versi web).
// Model ala Dapodik: Drive = "pusat". Setiap vault punya satu folder ("<vault> Sync") di folder "Monetea/Sync".
// finance.json di folder itu membawa `dataRev` (sidik jari finance.json saat diunggah). Perangkat mengingat pasangan revisi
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

// ── Pratinjau Pull: apa yang berbeda antara data lokal dan data di Drive ──
type Row = Record<string, unknown>;
export type FinanceDiff = { added: string[]; removed: string[]; modified: string[]; sections: string[] };

const stable = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Row).sort(([a], [b]) => a.localeCompare(b))) : x));
const rowText = (t: Row) => `${String(t.date ?? "")} · ${String(t.category ?? "")} · ${t.type === "in" ? "+" : t.type === "out" ? "-" : ""}${Number(t.amount ?? 0).toLocaleString("id-ID")}${t.note ? ` · ${String(t.note)}` : ""}`;
const rows = (d: Row, k: string): Row[] => (Array.isArray(d[k]) ? (d[k] as Row[]) : []).filter((r) => r && typeof r === "object");

/** Bandingkan finance.json lokal dengan versi Drive. "added" = baru di Drive, "removed" = ada di lokal tapi tidak di Drive. */
export function diffFinance(local: Row, remote: Row): FinanceDiff {
  const l = new Map(rows(local, "transactions").map((t) => [String(t.id), t]));
  const r = new Map(rows(remote, "transactions").map((t) => [String(t.id), t]));
  const added: string[] = [], removed: string[] = [], modified: string[] = [];
  for (const [id, t] of r) { const cur = l.get(id); if (!cur) added.push(rowText(t)); else if (stable(cur) !== stable(t)) modified.push(rowText(t)); }
  for (const [id, t] of l) if (!r.has(id)) removed.push(rowText(t));
  const sections = ["balances", "budget", "dues", "goals"].filter((k) => stable(rows(local, k)) !== stable(rows(remote, k)));
  return { added, removed, modified, sections };
}
