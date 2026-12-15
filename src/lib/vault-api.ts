// Pemanggil API vault (server/vault.ts) + jembatan desktop (electron/preload.ts).
import { BRAND } from "@/lib/brand";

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

export const vaultApi = {
  state: async (): Promise<VaultState> => {
    const j = (await (await fetch("/api/vault")).json()) as Res<VaultState>;
    if (!j.ok) throw new Error(j.message);
    return j;
  },
  open: (path: string) => post<{ current: Vault }>("/vault/open", { path }),
  create: (parent: string, name: string) => post<{ current: Vault }>("/vault/create", { parent, name }),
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

export type GDriveStatus = { hasClient: boolean; connected: boolean; email: string; lastBackupAt: string; clientId?: string; builtin?: boolean };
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
};

/** Versi web (`vite --mode web`): server lokal diganti src/web/api.ts, vault dibaca lewat File System Access API. */
export const isWeb = import.meta.env.MODE === "web";

// ── jembatan desktop: hanya ada di aplikasi Electron ──
type Bridge = { pickFolder: (title?: string) => Promise<string | null>; revealFolder: (dir: string) => Promise<void>; setTitleBar?: (theme: "light" | "dark") => Promise<void> };
export const desktop: Bridge | null = (globalThis as { monetea?: Bridge }).monetea ?? null;
