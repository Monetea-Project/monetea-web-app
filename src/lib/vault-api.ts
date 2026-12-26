// Pemanggil API vault (server/vault.ts) + jembatan desktop (electron/preload.ts).
import { BRAND } from "@/lib/brand";
import { isDeviceKey } from "@/web/idbfs";
import type { BackupFile, ConnCheck, FinanceDiff, SyncChoice, SyncResult, SyncStatus, VaultCompare } from "@/lib/sync";

export type Vault = { id: string; name: string; path: string };
export type RecentVault = { path: string; name: string; openedAt: string; missing: boolean };
export type VaultState = { current: Vault | null; autoOpenLast: boolean; renameNotice: boolean; recent: RecentVault[]; defaultParent: string; sep: string };
type Res<T> = { ok: true } & T | { ok: false; message: string; noVault?: boolean };

const H = { "Content-Type": "application/json" };

async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const r = await fetch(`/api${path}`, { method: "POST", headers: H, body: JSON.stringify(body) });
  const j = (await r.json()) as Res<T>;
  if (!j.ok) throw new Error(j.message);
  return j as T;
}

async function get<T>(path: string): Promise<T> {
  const j = (await (await fetch(`/api${path}`)).json()) as Res<T>;
  if (!j.ok) throw new Error(j.message);
  return j as T;
}

export const vaultApi = {
  state: async (): Promise<VaultState> => {
    const j = (await (await fetch("/api/vault")).json()) as Res<VaultState>;
    if (!j.ok) throw new Error(j.message);
    return j;
  },
  open: (path: string) => post<{ current: Vault }>("/vault/open", { path }),
  create: (parent: string, name: string) => post<{ current: Vault }>("/vault/create", { parent, name }),
  rename: (name: string) => post<{ current: Vault }>("/vault/rename", { name }),
  /** `leftover` = folder lama yang gagal dihapus */
  move: (parent: string) => post<{ current: Vault; leftover?: string }>("/vault/move", { parent }),
  close: () => post<object>("/vault/close"),
  forget: (path: string) => post<object>("/vault/forget", { path }),
  setAutoOpen: (value: boolean) => post<object>("/vault/auto-open", { value }),
  /** sambutan "Kasbook sekarang bernama Monetea" sudah dilihat → disimpan di konfigurasi aplikasi */
  dismissRenameNotice: () => post<object>("/vault/rename-notice"),
  restore: async (file: File, parent: string, name: string) => {
    const buf = new Uint8Array(await file.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return post<{ current: Vault }>("/vault/restore", { zip: btoa(bin), parent, name });
  },
  /** Unduh backup .zip vault aktif (finance.json + kasbook.json + settings.json). */
  backup: async () => {
    const r = await fetch("/api/vault/backup");
    const type = r.headers.get("Content-Type") ?? "";
    if (!r.ok || !type.includes("zip")) {
      const j = await r.json().catch(() => null);
      throw new Error(j?.message ?? `Backup gagal (${r.status}).`);
    }
    const cd = r.headers.get("Content-Disposition") ?? "";
    const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(cd)?.[1] ?? `${BRAND}-backup.zip`);
    const url = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return name;
  },
};

export type GDriveStatus = { hasClient: boolean; connected: boolean; email: string; name?: string; photo?: string; lastBackupAt: string; clientId?: string; builtin?: boolean; canReadChanges?: boolean; snapshot?: boolean };
export type RemoteVault = { folderId: string; name: string; modifiedTime: string; device: string };
export type PullPreview = { exists: boolean; diff?: FinanceDiff; changes: PendingChange[]; canReadChanges: boolean; changesError?: string };
export type PendingChange = { fileId: string; name: string; id: string; note: string; createdAt: string; error?: string; items: { index: number; text: string; error?: string }[] };
/** Backup ke Google Drive (server/gdrive.ts). */
export const gdriveApi = {
  status: async (): Promise<GDriveStatus> => {
    const j = (await (await fetch("/api/gdrive/status")).json()) as Res<GDriveStatus>;
    if (!j.ok) throw new Error(j.message);
    return j;
  },
  saveClient: (clientId: string, clientSecret: string) => post<object>("/gdrive/config", { clientId, clientSecret }),
  connect: async () => (await post<{ url: string }>("/gdrive/connect")).url,
  backupNow: async () => (await post<{ name: string }>("/gdrive/backup")).name,
  disconnect: () => post<object>("/gdrive/disconnect"),
  pullPreview: async (lang: string, mode: "pull" | "push" = "pull"): Promise<PullPreview> => { const j = await post<PullPreview>(`/gdrive/pull/preview?lang=${lang}&mode=${mode}`, { lang, mode }); return { exists: j.exists, diff: j.diff, changes: j.changes ?? [], canReadChanges: !!j.canReadChanges, changesError: j.changesError }; },
  syncStatus: async (): Promise<SyncStatus> => {
    const j = (await (await fetch("/api/gdrive/sync/status")).json()) as Res<{ status: SyncStatus }>;
    if (!j.ok) throw new Error(j.message);
    return j.status;
  },
  changes: async (lang: string): Promise<PendingChange[]> => {
    const j = (await (await fetch(`/api/gdrive/changes?lang=${lang === "en" ? "en" : "id"}`)).json()) as Res<{ changes: PendingChange[] }>;
    if (!j.ok) throw new Error(j.message);
    return j.changes;
  },
  applyChanges: (items: { fileId: string; indexes: number[] }[], dismiss: string[]) =>
    post<{ applied: number; sync: SyncResult | null; syncError?: string }>("/gdrive/changes/apply", { items, dismiss }),
  /** Versi web: usulan Claude yang ditempel / dipilih sendiri (tanpa izin baca Drive). */
  previewText: async (text: string, lang: string) => (await post<{ change: PendingChange }>("/gdrive/changes/text", { text, lang })).change,
  applyText: (text: string, indexes: number[]) => post<{ applied: number; sync: SyncResult | null; syncError?: string }>("/gdrive/changes/text/apply", { text, indexes }),
  /** Folder sinkron di Drive yang bisa diambil jadi vault di perangkat ini (web: cache browser · desktop: folder pilihan). */
  remoteVaults: async (): Promise<RemoteVault[]> => {
    const j = (await (await fetch("/api/gdrive/remote/list")).json()) as Res<{ vaults: RemoteVault[] }>;
    if (!j.ok) throw new Error(j.message);
    return j.vaults;
  },
  /** `parent` hanya desktop: folder induk tempat vault baru dibuat (web mengabaikannya). */
  importRemote: (folder: string, name: string, parent?: string) => post<{ current: Vault }>("/gdrive/remote/import", { folder, name, parent }),
  setSnapshot: (on: boolean) => post<object>("/gdrive/snapshot", { on }),
  sync: async (choice?: SyncChoice, mode?: "push" | "pull") => (await post<{ result: SyncResult }>("/gdrive/sync", { choice, mode })).result,
  // ── halaman Google Drive ──
  backups: async (): Promise<BackupFile[]> => (await get<{ backups: BackupFile[] }>("/gdrive/backups")).backups,
  /** Unduh satu backup dari Drive ke komputer (berkas .zip). */
  downloadBackup: async (id: string): Promise<string> => {
    const r = await fetch(`/api/gdrive/backups/download?id=${encodeURIComponent(id)}`);
    if (!(r.headers.get("Content-Type") ?? "").includes("zip")) throw new Error(((await r.json().catch(() => null)) as { message?: string } | null)?.message ?? `Unduhan gagal (${r.status}).`);
    const cd = r.headers.get("Content-Disposition") ?? "";
    const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(cd)?.[1] ?? `${BRAND}-backup.zip`);
    const url = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return name;
  },
  restoreBackup: (id: string) => post<{ name: string; safety: string }>("/gdrive/backups/restore", { id }),
  deleteBackup: async (id: string) => (await post<{ name: string }>("/gdrive/backups/delete", { id })).name,
  compare: async (): Promise<VaultCompare> => (await get<{ compare: VaultCompare }>("/gdrive/compare")).compare,
  test: async (): Promise<ConnCheck[]> => (await post<{ checks: ConnCheck[] }>("/gdrive/test")).checks,
};

/** Versi web (`vite --mode web`): server lokal diganti src/web/api.ts, vault dibaca lewat File System Access API. */
export const isWeb = import.meta.env.MODE === "web";
/** Browser tanpa pemilih folder (HP): vault disimpan di dalam browser, bukan di folder. */
export const isBrowserStorage = isWeb && !("showDirectoryPicker" in window);

/** Vault ini berupa folder di komputer (bukan disimpan di dalam browser). */
export const folderVault = (path: string) => !isWeb || !isDeviceKey(path);

// ── jembatan desktop: hanya ada di aplikasi Electron ──
type Bridge = { pickFolder: (title?: string) => Promise<string | null>; revealFolder: (dir: string) => Promise<void>; setTitleBar?: (theme: "light" | "dark") => Promise<void> };
export const desktop: Bridge | null = (globalThis as { monetea?: Bridge }).monetea ?? null;
