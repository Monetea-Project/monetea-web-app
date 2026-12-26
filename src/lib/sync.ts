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

/** Data lokal berubah di antara dibaca dan ditimpa (mis. transaksi dicatat saat Pull berjalan) → batal, tidak ada yang ditimpa. */
export const CHANGED_MEANWHILE = "Data di perangkat ini berubah saat proses berjalan, jadi prosesnya dibatalkan supaya catatan terbaru tidak hilang. Tidak ada yang ditimpa. Ulangi sekali lagi.";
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

// ── Halaman Google Drive: perbandingan lengkap data lokal vs Drive ──
export type CompareKey = "transactions" | "balances" | "budget" | "dues" | "goals" | "other" | "settings" | "invoices";
/** local/remote = jumlah baris (null bila tidak berlaku, mis. settings). */
export type CompareSection = { key: CompareKey; local: number | null; remote: number | null; same: boolean };
export type VaultCompare = {
  exists: boolean;
  same: boolean;
  sections: CompareSection[];
  diff: FinanceDiff;
  invoices: { onlyLocal: string[]; onlyRemote: string[] };
  remote?: { at: string; device: string };
};
const FIN_LISTS = ["balances", "budget", "dues", "goals"] as const;
const count = (d: Row | null, k: string): number | null => (d ? rows(d, k).length : null);

/** Bandingkan isi vault lokal dengan Drive. remoteFin null = vault belum ada di Drive. Invoice dibandingkan berdasarkan nama berkas. */
export function compareVault(localFin: Row, remoteFin: Row | null, localSettings: unknown, remoteSettings: unknown, invLocal: string[], invRemote: string[]): VaultCompare {
  const rset = new Set(invRemote), lset = new Set(invLocal);
  const invoices = { onlyLocal: invLocal.filter((n) => !rset.has(n)).sort(), onlyRemote: invRemote.filter((n) => !lset.has(n)).sort() };
  const diff = remoteFin ? diffFinance(localFin, remoteFin) : { added: [], removed: rows(localFin, "transactions").map(rowText), modified: [], sections: [...FIN_LISTS] };
  const otherKeys = (d: Row) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== "transactions" && !(FIN_LISTS as readonly string[]).includes(k)));
  const sections: CompareSection[] = [
    { key: "transactions", local: count(localFin, "transactions"), remote: count(remoteFin, "transactions"), same: !!remoteFin && !diff.added.length && !diff.removed.length && !diff.modified.length },
    ...FIN_LISTS.map((k): CompareSection => ({ key: k, local: count(localFin, k), remote: count(remoteFin, k), same: !!remoteFin && !diff.sections.includes(k) })),
    { key: "other", local: null, remote: null, same: !!remoteFin && stable(otherKeys(localFin)) === stable(otherKeys(remoteFin)) },
    { key: "settings", local: null, remote: null, same: !!remoteFin && stable(localSettings ?? null) === stable(remoteSettings ?? null) },
    { key: "invoices", local: invLocal.length, remote: remoteFin ? invRemote.length : null, same: !!remoteFin && !invoices.onlyLocal.length && !invoices.onlyRemote.length },
  ];
  return { exists: !!remoteFin, same: sections.every((s) => s.same), sections, diff, invoices };
}

// ── Riwayat backup per vault ──
export type BackupFile = { id: string; name: string; size: number; createdTime: string; device: string };
type DriveBackup = { id: string; name?: string; size?: string; createdTime?: string; appProperties?: { vault?: string; device?: string } };
/** Backup milik vault ini: ditandai appProperties.vault, atau (backup lama tanpa tanda) nama berawalan "<prefix>-backup-". Terbaru dulu. */
export function vaultBackups(files: DriveBackup[], vault: string, prefix: string): BackupFile[] {
  const v = vault.toLowerCase(), p = `${prefix}-backup-`.toLowerCase();
  return files
    .filter((f) => (f.appProperties?.vault ? f.appProperties.vault.toLowerCase() === v : (f.name ?? "").toLowerCase().startsWith(p)))
    .map((f) => ({ id: f.id, name: f.name ?? f.id, size: Number(f.size ?? 0), createdTime: f.createdTime ?? "", device: f.appProperties?.device ?? "" }))
    .sort((a, b) => b.createdTime.localeCompare(a.createdTime));
}

// ── Tes koneksi ──
export type CheckStatus = "ok" | "warn" | "fail" | "info";
export type ConnCheck = { id: "session" | "scope" | "quota" | "folders" | "write"; status: CheckStatus; title: string; detail: string };
