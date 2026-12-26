import JSZip from "jszip";
import { BRAND } from "@/lib/brand";
import { explainDriveError, networkError, type DriveErrorBody } from "@/lib/drive-error";
import { applyOps, checkOps, CHANGE_FILE_PREFIX, describeOp, parseChangeFile, posNames, readChangeText, type ChangeOp } from "@/lib/changes";
import type { FinanceTx } from "@/lib/finance";
import { compareVault, decideSync, diffFinance, vaultBackups, type BackupFile, type ConnCheck, type FinanceDiff, type RemoteInfo, type SyncChoice, type SyncLink, type SyncResult, type SyncStatus, type VaultCompare } from "@/lib/sync";
import { CAPS, runConnTest, writeCaps, type WriteCaps } from "@/lib/drive-checks";
import { applyZipInPlace, backupPrefix, backupZip, currentIsDevice, invoiceNames, readSettingsRaw, openExistingDevice, currentVaultKey, currentVaultName, dataRev, lock, readFinanceRaw, restoreZipBuffer, writeFinanceRaw } from "./api";
import { DEVICE_ROOT } from "./idbfs";
import { kv } from "./idb";

// Backup Google Drive versi WEB: login lewat Google Identity Services (token OAuth di browser, tanpa Client secret),
// unggah .zip ke folder "Monetea/Backup" di Drive pengguna (scope drive.file: hanya berkas buatan app ini).
// Token hanya hidup ±1 jam dan ada di memori saja; Client ID, email, dan waktu backup terakhir disimpan di IndexedDB.
/* eslint-disable @typescript-eslint/no-explicit-any */
const SCOPE = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email";
// Izin BACA Drive (untuk usulan perubahan dari Claude) hanya diminta bila pengguna memakai Client ID SENDIRI. Client ID bawaan tidak meminta
// izin ini karena scope "restricted" butuh verifikasi Google bila dipublikasikan.
const READ_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const FOLDER = "Backup"; // di dalam folder "Monetea": Monetea/Backup dan Monetea/Sync
const KEEP = 14;

// Client ID web bawaan (bukan rahasia): diisi saat build lewat VITE_GOOGLE_CLIENT_ID. Bila ada, pengguna tidak perlu mengisi apa pun.
const BUILTIN = ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? "").trim();
type Saved = { clientId: string; email?: string; name?: string; photo?: string; lastBackupAt?: string; sync?: Record<string, SyncLink>; snapshot?: boolean; applied?: Record<string, string[]> };
type Tok = { value: string; exp: number; read: boolean };
// Token disimpan di sessionStorage (hilang saat tab ditutup, berumur ±1 jam) agar Ctrl+R tidak memutus koneksi.
const TOK_KEY = "monetea.gdrive.token";
const readTok = (): Tok | null => {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOK_KEY) ?? "null") as Tok | null;
    return t && typeof t.value === "string" && typeof t.exp === "number" && t.exp > Date.now() + 60_000 ? t : null;
  } catch { return null; }
};
let token: Tok | null = readTok();
const setToken = (t: Tok | null) => {
  token = t;
  try { t ? sessionStorage.setItem(TOK_KEY, JSON.stringify(t)) : sessionStorage.removeItem(TOK_KEY); } catch { /* penyimpanan tak tersedia: tetap di memori */ }
};
let running = false;

const load = async (): Promise<Saved | null> => (await kv.get<Saved>("gdrive")) ?? null;
const save = (s: Saved | null) => (s ? kv.set("gdrive", s) : kv.del("gdrive"));
const valid = () => !!token && token.exp > Date.now() + 60_000;

let gsi: Promise<void> | null = null;
const loadGsi = () => (gsi ??= new Promise<void>((resolve, reject) => {
  if ((window as any).google?.accounts?.oauth2) return resolve();
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client";
  s.async = true;
  s.onload = () => resolve();
  s.onerror = () => { gsi = null; reject(new Error("Gagal memuat skrip login Google. Periksa koneksi internet atau pemblokir iklan.")); };
  document.head.append(s);
}));

/** Nama lengkap & foto akun Google (hanya tampilan profil). Drive "about" boleh dibaca dengan izin drive.file. */
async function fetchProfile(): Promise<{ name?: string; photo?: string }> {
  try {
    const r = await fetch("https://www.googleapis.com/drive/v3/about?fields=user(displayName,photoLink)", { headers: { Authorization: `Bearer ${token!.value}` } });
    if (!r.ok) return {};
    const u = ((await r.json()) as { user?: { displayName?: string; photoLink?: string } }).user;
    return { name: u?.displayName, photo: u?.photoLink };
  } catch { return {}; }
}
let profileTry = false;
export async function status() {
  const s = await load();
  if (s && valid() && !s.name && !profileTry) { profileTry = true; void fetchProfile().then(async (p) => { if (p.name) await save({ ...s, ...p }); }); }
  return { hasClient: !!(BUILTIN || s?.clientId), builtin: !!BUILTIN, connected: valid(), email: s?.email ?? "", name: s?.name ?? "", photo: s?.photo ?? "", lastBackupAt: s?.lastBackupAt ?? "", clientId: s?.clientId ?? "", canReadChanges: valid() && !!token?.read, snapshot: !!s?.snapshot };
}

export async function saveClient(clientId: unknown) {
  const id = typeof clientId === "string" ? clientId.trim() : "";
  if (!id) throw new Error("Client ID wajib diisi.");
  const old = await load();
  await save(old?.clientId === id ? old : { clientId: id });
  if (old?.clientId !== id) setToken(null);
}

/** Jendela login Google (harus dipanggil dari klik pengguna). Selesai setelah token diterima. */
export async function connect() {
  const s: Saved | null = (await load()) ?? (BUILTIN ? { clientId: BUILTIN } : null);
  if (BUILTIN && s) s.clientId = BUILTIN;
  if (!s?.clientId) throw new Error("Isi Client ID dulu.");
  await loadGsi();
  const tok = await new Promise<{ access_token: string; expires_in: number; scope?: string }>((resolve, reject) => {
    const c = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: s.clientId, scope: BUILTIN ? SCOPE : `${SCOPE} ${READ_SCOPE}`,
      // Tanpa ini Google ikut memasukkan izin lama akun ini (mis. drive.readonly dari versi Windows) → muncul peringatan "belum diverifikasi".
      include_granted_scopes: false,
      callback: (r: any) => (r.error ? reject(new Error(`Google menolak: ${r.error_description ?? r.error}`)) : resolve(r)),
      error_callback: (e: any) => reject(new Error(e?.type === "popup_closed" ? "Jendela login ditutup sebelum selesai." : e?.type === "popup_failed_to_open" ? "Jendela login diblokir browser. Izinkan pop-up untuk situs ini." : `Login gagal: ${e?.type ?? "tidak diketahui"}`)),
    });
    c.requestAccessToken({ prompt: s.email ? "" : "consent" });
  });
  setToken({ value: tok.access_token, exp: Date.now() + tok.expires_in * 1000, read: (tok.scope ?? "").includes("drive.readonly") });
  let email = s.email ?? "";
  try {
    const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${token!.value}` } });
    if (r.ok) email = ((await r.json()) as { email?: string }).email ?? email;
  } catch { /* email hanya tampilan */ }
  await save({ ...s, email, ...(await fetchProfile()) });
}

/** Hanya di perangkat ini. Jangan cabut token di Google: itu memutus SEMUA Client ID di project yang sama (web, HP, desktop). */
export async function disconnect() {
  setToken(null);
  const s = await load();
  if (s) await save({ clientId: s.clientId });
}

async function drive<T>(url: string, init: RequestInit = {}, step = ""): Promise<T> {
  if (!valid()) throw new Error("Sesi Google berakhir (login Google di versi web berlaku sekitar 1 jam). Klik “Masuk dengan Google” lagi, lalu ulangi.");
  let r: Response;
  try { r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token!.value}`, ...(init.headers as Record<string, string> | undefined) } }); } catch (e) { throw new Error(networkError(step, e)); }
  if (!r.ok) {
    if (r.status === 401) setToken(null);
    throw new Error(explainDriveError(r.status, (await r.json().catch(() => null)) as DriveErrorBody, step));
  }
  return (r.status === 204 ? {} : await r.json()) as T;
}

async function findOrCreate(name: string, parent?: string): Promise<string> {
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${name}' and trashed=false${parent ? ` and '${parent}' in parents` : ""}`);
  const found = await drive<{ files: { id: string }[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`, {}, `mencari folder “${name}” di Drive`);
  if (found.files[0]) return found.files[0].id;
  return (await drive<{ id: string }>("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", ...(parent ? { parents: [parent] } : {}) }),
  }, `membuat folder “${name}” di Drive`)).id;
}

/** Folder kerja di Drive: "Monetea/<folder>" (Backup atau Sync). Folder induk "Monetea" dibuat bila belum ada. */
async function folderId(folder = FOLDER): Promise<string> {
  return findOrCreate(folder, await findOrCreate(BRAND));
}

/** Unggah backup .zip vault aktif ke Drive, sisakan KEEP terbaru. Mengembalikan nama berkas. */
export async function backupNow(): Promise<string> {
  if (running) throw new Error("Backup ke Google Drive sedang berjalan.");
  running = true;
  try {
    const parent = await folderId();
    const { name, blob } = await backupZip();
    const boundary = `m${Math.random().toString(36).slice(2)}${Date.now()}`;
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent], appProperties: { vault: currentVaultName(), device: navigator.platform || "web" } })}\r\n--${boundary}\r\nContent-Type: application/zip\r\n\r\n`,
      blob, `\r\n--${boundary}--`,
    ]);
    await drive("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }, `mengunggah berkas backup ${name}`);
    // rapikan: hanya KEEP backup terbaru MILIK VAULT INI (backup vault lain di folder yang sama tidak disentuh)
    for (const f of (await listBackups(parent)).slice(KEEP)) await drive(`https://www.googleapis.com/drive/v3/files/${f.id}`, { method: "DELETE" }).catch(() => {});
    const s = await load();
    if (s) await save({ ...s, lastBackupAt: new Date().toISOString() });
    return name;
  } finally {
    running = false;
  }
}

/** Dipanggil setelah data tersimpan: bila sudah masuk Google (token masih berlaku) dan belum ada backup hari ini → unggah di latar. */
export async function autoDaily() {
  if (!valid() || running) return;
  const s = await load();
  if (!s || s.lastBackupAt?.slice(0, 10) === new Date().toISOString().slice(0, 10)) return;
  await backupNow().catch((e) => console.warn("[gdrive] backup otomatis gagal:", e instanceof Error ? e.message : e));
}

// ── Sinkronisasi dua arah (model Dapodik); aturan keputusan di src/lib/sync.ts ──
// Satu FOLDER per vault: "Monetea/Sync/<nama vault> Sync/" berisi berkas data apa adanya, diperbarui di tempat.
// finance.json membawa `dataRev` di appProperties dan diunggah TERAKHIR, jadi unggahan yang terputus tidak dianggap lengkap.
const SYNC_FOLDER = "Sync";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DATA_FILE = "finance.json";
const syncFolderName = () => `${currentVaultName()} Sync`;
type DriveFile = { id: string; name?: string; mimeType?: string; modifiedTime?: string; appProperties?: { dataRev?: string; device?: string } };
const FIELDS = "id,name,mimeType,modifiedTime,appProperties";
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

const readLink = async (): Promise<SyncLink | null> => (await load())?.sync?.[currentVaultKey()] ?? null;
async function writeLink(link: SyncLink) {
  const s = await load();
  if (s) await save({ ...s, sync: { ...s.sync, [currentVaultKey()]: link } });
}

async function children(parent: string): Promise<DriveFile[]> {
  const q = encodeURIComponent(`'${parent}' in parents and trashed=false`);
  return (await drive<{ files: DriveFile[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&fields=files(${FIELDS})`, {}, "membaca isi folder sinkron di Drive")).files;
}

async function makeFolder(parent: string, name: string): Promise<string> {
  return (await drive<{ id: string }>("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parent] }),
  }, `membuat folder “${name}” di Drive`)).id;
}

/** Cari folder sinkron vault ini + info revisi dari finance.json di dalamnya. Folder tanpa finance.json dianggap belum lengkap (remote = null). */
async function findRemote(parent: string, link: SyncLink | null): Promise<{ folder: string | null; remote: RemoteInfo | null }> {
  let folder: string | null = null;
  if (link) {
    try {
      const f = await drive<DriveFile & { trashed?: boolean; parents?: string[] }>(`https://www.googleapis.com/drive/v3/files/${link.fileId}?fields=${FIELDS},trashed,parents`);
      if (!f.trashed && f.mimeType === FOLDER_MIME && f.parents?.includes(parent)) folder = f.id; // folder di lokasi lama (mis. "Monetea Sync" lama) diabaikan
    } catch { /* folder hilang di Drive → cari lagi berdasarkan nama */ }
  }
  if (!folder) {
    const q = encodeURIComponent(`'${parent}' in parents and name='${esc(syncFolderName())}' and mimeType='${FOLDER_MIME}' and trashed=false`);
    folder = (await drive<{ files: DriveFile[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1&fields=files(id)`)).files[0]?.id ?? null;
  }
  if (!folder) return { folder: null, remote: null };
  const fin = (await children(folder)).find((k) => k.name === DATA_FILE);
  return { folder, remote: fin ? { fileId: folder, dataRev: fin.appProperties?.dataRev ?? "", modifiedTime: fin.modifiedTime ?? "", device: fin.appProperties?.device ?? "" } : null };
}

async function putFile(parent: string, name: string, content: Uint8Array, existingId: string | undefined, appProperties?: Record<string, string>): Promise<DriveFile> {
  const boundary = `m${Math.random().toString(36).slice(2)}${Date.now()}`;
  const meta = JSON.stringify({ ...(existingId ? {} : { name, parents: [parent] }), ...(appProperties ? { appProperties } : {}) });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${name.endsWith(".json") ? "application/json" : "application/octet-stream"}\r\n\r\n`,
    content as BlobPart, `\r\n--${boundary}--`,
  ]);
  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&fields=${FIELDS}`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}`;
  return drive<DriveFile>(url, { method: existingId ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }, existingId ? `menimpa berkas ${name} di Drive` : `membuat berkas ${name} di Drive`);
}

/** Unggah isi vault ke folder sinkron (membuatnya bila belum ada). Berkas lama ditimpa di tempat; invoice yang sudah ada dilewati. */
async function upload(parent: string, folder: string | null): Promise<RemoteInfo> {
  const rev = await dataRev();
  const device = navigator.platform || "web";
  const dir = folder ?? (await makeFolder(parent, syncFolderName()));
  const zip = await JSZip.loadAsync(await (await backupZip()).blob.arrayBuffer());
  const byName = new Map((await children(dir)).map((f) => [f.name ?? "", f]));
  const entries = Object.values(zip.files).filter((e) => !e.dir && e.name !== "kasbook.json"); // penanda vault bersifat lokal; tidak perlu di Drive
  let invDir = "";
  let invNames = new Set<string>();
  let fin: DriveFile | null = null;
  for (const e of [...entries.filter((x) => x.name !== DATA_FILE), ...entries.filter((x) => x.name === DATA_FILE)]) {
    const content = await e.async("uint8array");
    if (e.name.startsWith("invoices/")) {
      if (!invDir) {
        invDir = byName.get("invoices")?.id ?? (await makeFolder(dir, "invoices"));
        invNames = new Set((await children(invDir)).map((f) => f.name ?? ""));
      }
      const n = e.name.slice("invoices/".length);
      if (!invNames.has(n)) await putFile(invDir, n, content, undefined);
    } else if (e.name === DATA_FILE) {
      fin = await putFile(dir, e.name, content, byName.get(e.name)?.id, { dataRev: rev, device });
    } else {
      await putFile(dir, e.name, content, byName.get(e.name)?.id);
    }
  }
  if (!fin) throw new Error("Gagal mengirim: vault ini belum punya finance.json, jadi tidak ada data untuk disinkronkan. Simpan minimal satu data dulu.");
  return { fileId: dir, dataRev: rev, modifiedTime: fin.modifiedTime ?? "", device };
}

async function download(fileId: string, name = ""): Promise<ArrayBuffer> {
  if (!valid()) throw new Error("Sesi Google berakhir. Klik “Masuk dengan Google” lagi.");
  const step = `mengunduh berkas${name ? ` ${name}` : ""} dari Drive`;
  let r: Response;
  try { r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${token!.value}` } }); } catch (e) { throw new Error(networkError(step, e)); }
  if (!r.ok) throw new Error(explainDriveError(r.status, (await r.json().catch(() => null)) as DriveErrorBody, step));
  return r.arrayBuffer();
}

/** Ambil isi folder sinkron lalu rangkai jadi zip di memori, agar bisa dipasang lewat applyZipInPlace (validasi yang sama dengan pemulihan backup). */
async function pullFolder(folder: string): Promise<ArrayBuffer> {
  const zip = new JSZip();
  for (const k of await children(folder)) {
    if (k.mimeType !== FOLDER_MIME) zip.file(k.name ?? k.id, await download(k.id, k.name));
    else if (k.name === "invoices") for (const i of await children(k.id)) if (i.mimeType !== FOLDER_MIME) zip.file(`invoices/${i.name ?? i.id}`, await download(i.id, `invoices/${i.name ?? ""}`));
  }
  return zip.generateAsync({ type: "arraybuffer" });
}

/** Pratinjau Pull: unduh finance.json dari Drive (tanpa mengubah apa pun) lalu bandingkan dengan data lokal. */
export type PullPreview = { exists: boolean; diff?: FinanceDiff; changes: PendingChange[]; canReadChanges: boolean; changesError?: string };
export async function pullPreview(lang: "id" | "en" = "id", mode: "pull" | "push" = "pull"): Promise<PullPreview> {
  let raw: Record<string, unknown> | null = null;
  const { folder, remote } = await findRemote(await folderId(SYNC_FOLDER), await readLink());
  const fin = folder && remote ? (await children(folder)).find((k) => k.name === DATA_FILE) : undefined;
  if (fin) {
    try { raw = JSON.parse(new TextDecoder().decode(await download(fin.id, DATA_FILE))) as Record<string, unknown>; } catch (e) { throw e instanceof Error && e.message.startsWith("Gagal") ? e : new Error("finance.json di Drive rusak (bukan JSON yang sah), jadi tidak bisa dibaca. Lakukan Push dari perangkat yang datanya benar untuk menimpanya."); }
  }
  // usulan Claude diperiksa terhadap data yang AKAN menjadi data lokal (= data Drive bila ada); hanya bila izin baca ada (Client ID sendiri)
  const canRead = valid() && !!token?.read;
  let changes: PendingChange[] = [];
  let changesError: string | undefined;
  if (mode === "pull" && canRead) { try { changes = await listChanges(lang, raw ?? undefined); } catch (e) { changesError = e instanceof Error ? e.message : String(e); } }
  return { exists: !!raw, ...(raw ? { diff: mode === "push" ? diffFinance(raw, await readFinanceRaw()) : diffFinance(await readFinanceRaw(), raw) } : {}), changes, canReadChanges: canRead, ...(changesError ? { changesError } : {}) };
}

export async function syncStatus(): Promise<SyncStatus> {
  const link = await readLink();
  const { remote } = await findRemote(await folderId(SYNC_FOLDER), link);
  const state = decideSync(await dataRev(), link, remote);
  return { state, ...(remote ? { remote: { at: remote.modifiedTime, device: remote.device } } : {}), ...(link ? { lastSyncAt: link.at } : {}) };
}


// ── Vault di perangkat (HP): ambil dari Drive + penguncian edit bila Drive lebih baru ──
export type RemoteVault = { folderId: string; name: string; modifiedTime: string; device: string };

/** Folder sinkron di Drive yang bisa diambil jadi vault di perangkat ini. */
export async function remoteVaults(): Promise<RemoteVault[]> {
  const out: RemoteVault[] = [];
  for (const f of await children(await folderId(SYNC_FOLDER))) {
    if (f.mimeType !== FOLDER_MIME || !f.name?.endsWith(" Sync")) continue;
    const fin = (await children(f.id)).find((k) => k.name === DATA_FILE);
    if (fin) out.push({ folderId: f.id, name: f.name.slice(0, -" Sync".length), modifiedTime: fin.modifiedTime ?? "", device: fin.appProperties?.device ?? "" });
  }
  return out.sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
}

/** Buat vault di perangkat ini dari sebuah folder sinkron Drive, lalu tautkan agar sinkron berikutnya berjalan normal. */
export async function importRemote(folder: string, rawName: string): Promise<{ id: string; name: string; path: string }> {
  const remote = (await children(folder)).find((k) => k.name === DATA_FILE);
  if (!remote) throw new Error("Folder itu tidak berisi finance.json.");
  const existing = await openExistingDevice(rawName); // sudah ada di perangkat: buka saja (data lokal tidak ditimpa); sinkron lewat Pull/Push
  if (existing) return existing;
  const buf = await pullFolder(folder);
  const v = await restoreZipBuffer(buf, DEVICE_ROOT, rawName);
  const rev = await dataRev();
  await writeLink({ fileId: folder, localRev: rev, remoteRev: remote.appProperties?.dataRev ?? rev, at: new Date().toISOString() });
  return v;
}

/**
 * Vault perangkat: cek apakah Drive lebih baru. Bila ya (atau konflik), edit dikunci sampai Pull. Tanpa sesi Google tidak bisa dicek → tidak mengunci.
 * Mengembalikan status sinkron (null bila tidak berlaku / tidak bisa dicek).
 */
export async function guardDevice(): Promise<SyncStatus | null> {
  if (!currentIsDevice()) { lock.reason = ""; return null; }
  if (!valid()) return null; // tanpa sesi Google status tidak bisa dicek: kunci yang sudah ada dibiarkan
  // Jangan kosongkan kunci sebelum hasil cek datang: simpan otomatis yang berjalan di sela-sela cek ini harus tetap ditolak.
  const st = await syncStatus();
  lock.reason = st.state === "remote" || st.state === "conflict" ? "Drive punya data yang lebih baru. Tarik dulu lewat tab Penyimpanan & Pencadangan (ikon awan) → Pull, baru ubah data." : "";
  return st;
}

let syncing = false;
/** Jalankan sinkron. Bila konflik dan `choice` belum diberikan → kembalikan action "conflict" tanpa mengubah apa pun. */
async function syncCore(choice?: SyncChoice, force?: "push" | "pull"): Promise<SyncResult> {
  if (syncing) throw new Error("Sinkronisasi sedang berjalan.");
  syncing = true;
  try {
    const parent = await folderId(SYNC_FOLDER);
    const link = await readLink();
    const { folder, remote } = await findRemote(parent, link);
    const rev = await dataRev();
    const state = decideSync(rev, link, remote);
    const now = () => new Date().toISOString();
    const push = async () => {
      const r = await upload(parent, folder);
      // versi yang DIUNGGAH, bukan versi sekarang: catatan yang disimpan selama unggah harus tetap terhitung belum terkirim
      await writeLink({ fileId: r.fileId, localRev: r.dataRev, remoteRev: r.dataRev, at: now() });
      return { action: "uploaded" as const, at: now() };
    };
    const pull = async () => {
      if (!remote) throw new Error("Gagal mengambil: vault ini belum ada di Drive (folder sinkron atau finance.json-nya tidak ditemukan). Lakukan Push dari perangkat yang punya datanya dulu.");
      const buf = await pullFolder(remote.fileId);
      await backupNow(); // pengaman: salinan data lokal masuk ke folder backup sebelum ditimpa
      await applyZipInPlace(buf, rev);
      await writeLink({ fileId: remote.fileId, localRev: await dataRev(), remoteRev: remote.dataRev, at: now() });
      return { action: "downloaded" as const, at: now() };
    };
    if (force === "push") return await push(); // Push: paksa kirim ke Drive, menimpa isi Drive
    if (force === "pull") return await pull(); // Pull: paksa ambil dari Drive (backup lokal dibuat dulu)
    if (state === "synced") return { action: "none", at: link?.at ?? now() };
    if (state === "unlinked" || state === "local") return await push();
    if (state === "remote") return await pull();
    if (choice === "local") return await push();
    if (choice === "remote") return await pull();
    return { action: "conflict", remote: { at: remote?.modifiedTime ?? "", device: remote?.device ?? "" } };
  } finally {
    syncing = false;
  }
}

/** Router /api/gdrive/* untuk versi web (dipanggil dari boot.ts). */
export async function gdriveRoute(p: string, method: string, body: any): Promise<unknown> {
  if (p === "/gdrive/status" && method === "GET") return { ok: true, ...(await status()) };
  if (p === "/gdrive/config" && method === "POST") { if (!BUILTIN) await saveClient(body?.clientId); return { ok: true }; }
  if (p === "/gdrive/connect" && method === "POST") { await connect(); return { ok: true, url: "" }; }
  if (p === "/gdrive/backup" && method === "POST") return { ok: true, name: await backupNow() };
  if (p === "/gdrive/pull/preview" && method === "POST") return { ok: true, ...(await pullPreview(body?.lang === "en" ? "en" : "id", body?.mode === "push" ? "push" : "pull")) };
  if (p === "/gdrive/sync/status" && method === "GET") return { ok: true, status: (await guardDevice()) ?? (await syncStatus()) };
  if (p === "/gdrive/remote/list" && method === "GET") return { ok: true, vaults: await remoteVaults() };
  if (p === "/gdrive/remote/import" && method === "POST") return { ok: true, current: await importRemote(String(body?.folder ?? ""), String(body?.name ?? "")) };
  if (p === "/gdrive/sync" && method === "POST") return { ok: true, result: await sync(body?.choice === "local" || body?.choice === "remote" ? body.choice : undefined, body?.mode === "push" || body?.mode === "pull" ? body.mode : undefined) };
  if (p === "/gdrive/changes" && method === "GET") return { ok: true, changes: await listChanges(body?.lang === "en" ? "en" : "id") };
  if (p === "/gdrive/changes/apply" && method === "POST") {
    const items = ((body?.items ?? []) as { fileId?: unknown; indexes?: unknown }[]).filter((i) => typeof i.fileId === "string" && Array.isArray(i.indexes)).map((i) => ({ fileId: i.fileId as string, indexes: (i.indexes as unknown[]).filter((n): n is number => Number.isInteger(n)) }));
    const dismiss = ((body?.dismiss ?? []) as unknown[]).filter((x): x is string => typeof x === "string");
    return { ok: true, ...(await applyChanges(items, dismiss)) };
  }
  if (p === "/gdrive/changes/text" && method === "POST") return { ok: true, change: await previewText(String(body?.text ?? ""), body?.lang === "en" ? "en" : "id") };
  if (p === "/gdrive/changes/text/apply" && method === "POST") return { ok: true, ...(await applyText(String(body?.text ?? ""), ((body?.indexes ?? []) as unknown[]).filter((n): n is number => Number.isInteger(n)))) };
  if (p === "/gdrive/snapshot" && method === "POST") { await setSnapshot(body?.on === true); return { ok: true }; }
  if (p === "/gdrive/disconnect" && method === "POST") { await disconnect(); return { ok: true }; }
  if (p === "/gdrive/backups" && method === "GET") return { ok: true, backups: await backups() };
  if (p === "/gdrive/backups/download" && method === "GET") {
    const { name, buf } = await backupDownload(String(body?.id ?? ""));
    return new Response(buf, { status: 200, headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } });
  }
  if (p === "/gdrive/backups/restore" && method === "POST") return { ok: true, ...(await backupRestore(String(body?.id ?? ""))) };
  if (p === "/gdrive/backups/delete" && method === "POST") return { ok: true, name: await backupDelete(String(body?.id ?? "")) };
  if (p === "/gdrive/compare" && method === "GET") return { ok: true, compare: await compare() };
  if (p === "/gdrive/test" && method === "POST") return { ok: true, checks: await connTest() };
  return { ok: false, message: "Endpoint tidak ditemukan." };
}

/** Sinkron + (bila diaktifkan) perbarui snapshot teks untuk Claude. Kegagalan snapshot tidak menggagalkan sinkron. */
export async function sync(choice?: SyncChoice, force?: "push" | "pull"): Promise<SyncResult> {
  const r = await syncCore(choice, force);
  if (r.action !== "conflict") lock.reason = ""; // setelah Pull/Push berhasil Drive dan lokal sama lagi
  if (r.action !== "conflict" && (await load())?.snapshot && token?.read) await snapshotNow().catch((e) => console.warn("[gdrive] snapshot gagal:", e instanceof Error ? e.message : e));
  return r;
}

// ── Perubahan yang diusulkan Claude (src/lib/changes.ts); hanya bila memakai Client ID sendiri ──
const SNAPSHOT_MAX_TX = 400;
const needRead = () => {
  if (!valid()) throw new Error("Sesi Google berakhir. Klik “Masuk dengan Google” lagi.");
  if (!token?.read) throw new Error("Fitur ini hanya tersedia bila memakai Client ID sendiri, lalu masuk dan setujui izin baca Drive.");
};
const posIds = (d: Record<string, unknown>): Set<string> =>
  new Set(((Array.isArray(d.balances) ? d.balances : []) as { pid?: unknown; id?: unknown }[]).map((b) => String(b.pid ?? b.id ?? "")).filter(Boolean));
const appliedIds = async (): Promise<string[]> => (await load())?.applied?.[currentVaultKey()] ?? [];
async function markApplied(fileIds: string[]) {
  const s = await load();
  if (!s) return;
  await save({ ...s, applied: { ...s.applied, [currentVaultKey()]: [...new Set([...(await appliedIds()), ...fileIds])].slice(-500) } });
}

export type PendingChange = { fileId: string; name: string; id: string; note: string; createdAt: string; error?: string; items: { index: number; text: string; error?: string }[] };

async function downloadText(fileId: string): Promise<string> {
  const buf = await download(fileId);
  if (buf.byteLength > 500_000) throw new Error("Berkas perubahan terlalu besar.");
  return new TextDecoder().decode(buf);
}

export async function listChanges(lang: "id" | "en" = "id", base?: Record<string, unknown>): Promise<PendingChange[]> {
  needRead();
  const q = encodeURIComponent(`name contains '${CHANGE_FILE_PREFIX}' and trashed=false and mimeType!='application/vnd.google-apps.folder'`);
  const list = await drive<{ files: { id: string; name: string }[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=30&fields=files(id,name)`);
  const done = new Set(await appliedIds());
  const data = base ?? (await readFinanceRaw()); // base = data Drive yang akan menjadi data lokal setelah Pull
  const txs = (Array.isArray(data.transactions) ? data.transactions : []) as FinanceTx[];
  const out: PendingChange[] = [];
  for (const f of list.files) {
    if (done.has(f.id) || !f.name.toLowerCase().endsWith(".json")) continue;
    let raw: unknown;
    try { raw = JSON.parse(await downloadText(f.id)); } catch (e) {
      out.push({ fileId: f.id, name: f.name, id: "", note: "", createdAt: "", error: e instanceof Error ? e.message : "Berkas tidak terbaca.", items: [] });
      continue;
    }
    const pf = parseChangeFile(raw);
    if (typeof pf === "string") { out.push({ fileId: f.id, name: f.name, id: "", note: "", createdAt: "", error: pf, items: [] }); continue; }
    if (pf.vault.toLowerCase() !== currentVaultName().toLowerCase()) continue; // untuk vault lain
    const checks = checkOps(pf.ops, txs, { pids: posIds(data), changeId: pf.id });
    out.push({ fileId: f.id, name: f.name, id: pf.id, note: pf.note, createdAt: pf.createdAt, items: checks.map((c) => ({ index: c.index, text: c.op ? describeOp(c.op, txs, lang, posNames(data.balances)) : `#${c.index + 1}`, ...(c.error ? { error: c.error } : {}) })) });
  }
  return out;
}

/** Terapkan usulan yang DISETUJUI. Validasi diulang dari nol; data lokal dibackup ke Drive dulu. */
export async function applyChanges(approved: { fileId: string; indexes: number[] }[], dismiss: string[]): Promise<{ applied: number; sync: SyncResult | null; syncError?: string }> {
  needRead();
  const rev = await dataRev();
  const data = await readFinanceRaw();
  const txs = (Array.isArray(data.transactions) ? data.transactions : []) as FinanceTx[];
  const pids = posIds(data);
  const ops: ChangeOp[] = [];
  const done = new Set(await appliedIds());
  const processed: string[] = [...dismiss];
  for (const a of approved) {
    if (done.has(a.fileId)) continue;
    const pf = parseChangeFile(JSON.parse(await downloadText(a.fileId)));
    if (typeof pf === "string") throw new Error(pf);
    if (pf.vault.toLowerCase() !== currentVaultName().toLowerCase()) throw new Error("Berkas perubahan ini untuk vault lain.");
    const pick = new Set(a.indexes);
    for (const c of checkOps(pf.ops, txs, { pids, changeId: pf.id })) if (pick.has(c.index) && c.op) ops.push(c.op);
    processed.push(a.fileId);
  }
  if (ops.length) await writeOps(data, txs, ops, rev);
  await markApplied(processed);
  return afterOps(ops.length);
}

async function writeOps(data: Record<string, unknown>, txs: FinanceTx[], ops: ChangeOp[], rev: string): Promise<void> {
  const bad = checkOps(ops, txs, { pids: posIds(data) }).find((c) => c.error);
  if (bad) throw new Error(`Usulan bertabrakan: ${bad.error}`);
  await backupNow(); // pengaman: data lokal tersimpan di folder backup sebelum diubah
  const next = applyOps(txs, ops, { newId: () => crypto.randomUUID().slice(0, 12), now: () => new Date().toISOString() });
  await writeFinanceRaw({ ...data, transactions: next }, rev);
}
async function afterOps(n: number): Promise<{ applied: number; sync: SyncResult | null; syncError?: string }> {
  if (!n) return { applied: 0, sync: null };
  try { return { applied: n, sync: await sync() }; } catch (e) { return { applied: n, sync: null, syncError: e instanceof Error ? e.message : String(e) }; }
}

// ── Usulan yang DITEMPEL atau dipilih sendiri oleh pengguna: tidak butuh izin baca Drive, jadi jalan juga dengan Client ID bawaan ──
async function openText(input: string) {
  const st = (await guardDevice()) ?? (await syncStatus()); // data harus terbaru, supaya usulan diperiksa terhadap data yang benar
  if (st.state === "remote" || st.state === "conflict") throw new Error("Drive punya data yang lebih baru atau berbeda. Lakukan Pull dulu, lalu periksa usulannya lagi.");
  const pf = parseChangeFile(readChangeText(input));
  if (typeof pf === "string") throw new Error(pf);
  if (pf.vault.toLowerCase() !== currentVaultName().toLowerCase()) throw new Error(`Usulan ini untuk vault “${pf.vault}”, sedangkan yang terbuka “${currentVaultName()}”.`);
  const rev = await dataRev();
  const data = await readFinanceRaw();
  const txs = (Array.isArray(data.transactions) ? data.transactions : []) as FinanceTx[];
  return { pf, data, rev, txs, checks: checkOps(pf.ops, txs, { pids: posIds(data), changeId: pf.id }) };
}
export async function previewText(input: string, lang: "id" | "en"): Promise<PendingChange> {
  const { pf, data, txs, checks } = await openText(input);
  return { fileId: "", name: "", id: pf.id, note: pf.note, createdAt: pf.createdAt, items: checks.map((c) => ({ index: c.index, text: c.op ? describeOp(c.op, txs, lang, posNames(data.balances)) : `#${c.index + 1}`, ...(c.error ? { error: c.error } : {}) })) };
}
export async function applyText(input: string, indexes: number[]): Promise<{ applied: number; sync: SyncResult | null; syncError?: string }> {
  const { data, rev, txs, checks } = await openText(input);
  const ops = checks.filter((c) => c.op && indexes.includes(c.index)).map((c) => c.op!);
  if (ops.length !== indexes.length) throw new Error("Data berubah sejak usulan diperiksa. Periksa usulannya sekali lagi.");
  if (ops.length) await writeOps(data, txs, ops, rev);
  return afterOps(ops.length);
}

/** Unggah/perbarui snapshot teks (untuk dibaca Claude). Tanpa token dan pengaturan. */
export async function snapshotNow(): Promise<void> {
  needRead();
  const parent = await folderId(SYNC_FOLDER);
  const d = await readFinanceRaw();
  const name = `monetea-snapshot-${currentVaultName()}.json`;
  const latest = new Map<string, Record<string, unknown>>();
  for (const b of (Array.isArray(d.balances) ? d.balances : []) as Record<string, unknown>[]) {
    const k = String(b.pid ?? b.id);
    const cur = latest.get(k);
    if (!cur || String(b.ym) >= String(cur.ym)) latest.set(k, b);
  }
  const txs = ((Array.isArray(d.transactions) ? d.transactions : []) as FinanceTx[]).slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, SNAPSHOT_MAX_TX);
  const snap = {
    app: "monetea", kind: "snapshot", version: 1, vault: currentVaultName(), generatedAt: new Date().toISOString(),
    howTo: `Hanya baca. Untuk mengusulkan perubahan, BUAT berkas baru bernama ${CHANGE_FILE_PREFIX}-<waktu>.json (lihat docs/CLAUDE-PERUBAHAN.md). Pakai id dari "transactions" untuk updateTx/deleteTx dan pid dari "positions" untuk from/to.`,
    categories: [...new Set(txs.map((t) => t.category).filter(Boolean))].sort(),
    positions: [...latest.values()], transactions: txs, dues: d.dues ?? [], goals: d.goals ?? [],
  };
  const q = encodeURIComponent(`'${parent}' in parents and name='${name.replace(/'/g, "\\'")}' and trashed=false`);
  const found = await drive<{ files: { id: string }[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1&fields=files(id)`);
  const existing = found.files[0]?.id;
  const boundary = `m${Math.random().toString(36).slice(2)}${Date.now()}`;
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(existing ? {} : { name, parents: [parent] })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n`, JSON.stringify(snap, null, 2), `\r\n--${boundary}--`]);
  const url = existing ? `https://www.googleapis.com/upload/drive/v3/files/${existing}?uploadType=multipart&fields=id` : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
  await drive(url, { method: existing ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }, `${existing ? "menimpa" : "membuat"} berkas ${name} di Drive`);
}

export async function setSnapshot(on: boolean): Promise<void> {
  const s = await load();
  if (!s) throw new Error("Belum terhubung ke Google Drive.");
  if (on) needRead();
  await save({ ...s, snapshot: on });
  if (on) await snapshotNow();
}

// ── Halaman Google Drive: riwayat backup, perbandingan, tes koneksi ──
type DriveBackupMeta = { id: string; name?: string; size?: string; createdTime?: string; appProperties?: { vault?: string; device?: string } };
async function listBackups(parent: string): Promise<BackupFile[]> {
  const q = encodeURIComponent(`'${parent}' in parents and trashed=false`);
  const all = (await drive<{ files: DriveBackupMeta[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&fields=files(id,name,size,createdTime,appProperties)`, {}, "membaca daftar backup di Drive")).files;
  return vaultBackups(all, currentVaultName(), backupPrefix());
}
/** Pastikan id adalah backup vault ini (bukan berkas sembarang di Drive). */
async function ownBackup(id: string): Promise<BackupFile> {
  const b = (await listBackups(await folderId())).find((x) => x.id === id);
  if (!b) throw new Error("Backup itu tidak ditemukan di folder Monetea/Backup untuk vault ini (mungkin sudah dihapus). Muat ulang daftar riwayat.");
  return b;
}
export async function backups(): Promise<BackupFile[]> { return listBackups(await folderId()); }
export async function backupDownload(id: string): Promise<{ name: string; buf: ArrayBuffer }> {
  const b = await ownBackup(id);
  return { name: b.name, buf: await download(b.id, b.name) };
}
/** Pulihkan vault dari backup: data sekarang dibackup dulu, lalu isi backup dipasang (validasi sama dengan pemulihan .zip). */
export async function backupRestore(id: string): Promise<{ name: string; safety: string }> {
  if (syncing) throw new Error("Sinkronisasi sedang berjalan. Tunggu sampai selesai, lalu ulangi.");
  const b = await ownBackup(id);
  const rev = await dataRev();
  const buf = await download(b.id, b.name);
  const safety = await backupNow();
  await applyZipInPlace(buf, rev);
  return { name: b.name, safety };
}
export async function backupDelete(id: string): Promise<string> {
  const b = await ownBackup(id);
  await drive(`https://www.googleapis.com/drive/v3/files/${b.id}`, { method: "DELETE" }, `menghapus backup ${b.name}`);
  return b.name;
}

export async function compare(): Promise<VaultCompare> {
  const { folder, remote } = await findRemote(await folderId(SYNC_FOLDER), await readLink());
  const local = await readFinanceRaw();
  const localSettings = await readSettingsRaw();
  if (!folder || !remote) return compareVault(local, null, localSettings, null, await invoiceNames(), []);
  const kids = await children(folder);
  const get = async (n: string) => { const f = kids.find((k) => k.name === n); return f ? new TextDecoder().decode(await download(f.id, n)) : null; };
  let remoteFin: Record<string, unknown>;
  try { remoteFin = JSON.parse((await get(DATA_FILE)) ?? "{}") as Record<string, unknown>; } catch { throw new Error("finance.json di Drive rusak (bukan JSON yang sah), jadi tidak bisa dibandingkan. Lakukan Push dari perangkat yang datanya benar untuk menimpanya."); }
  let remoteSettings: unknown = null;
  try { const t = await get("settings.json"); remoteSettings = t ? JSON.parse(t) : null; } catch { remoteSettings = "(settings.json di Drive rusak)"; }
  const invDir = kids.find((k) => k.name === "invoices" && k.mimeType === FOLDER_MIME);
  const invRemote = invDir ? (await children(invDir.id)).map((k) => k.name ?? "") : [];
  return { ...compareVault(local, remoteFin, localSettings, remoteSettings, await invoiceNames(), invRemote), remote: { at: remote.modifiedTime, device: remote.device } };
}

export async function connTest(): Promise<ConnCheck[]> {
  return runConnTest({
    about: async () => {
      const a = await drive<{ user?: { emailAddress?: string }; storageQuota?: { limit?: string; usage?: string } }>("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress),storageQuota(limit,usage)", {}, "menghubungi Google Drive");
      return { email: a.user?.emailAddress ?? "", limit: a.storageQuota?.limit ? Number(a.storageQuota.limit) : undefined, usage: Number(a.storageQuota?.usage ?? 0) };
    },
    scopes: async () => {
      let scope = "";
      try { const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token!.value)}`); if (r.ok) scope = ((await r.json()) as { scope?: string }).scope ?? ""; } catch { /* pakai catatan saat login */ }
      if (!scope) return { write: true, read: !!token?.read, builtin: !!BUILTIN };
      return { write: scope.includes("auth/drive.file") || /auth\/drive(\s|$)/.test(scope), read: scope.includes("drive.readonly") || /auth\/drive(\s|$)/.test(scope), builtin: !!BUILTIN };
    },
    folders: async () => {
      const find = async (name: string, parent?: string) => {
        const q = encodeURIComponent(`mimeType='${FOLDER_MIME}' and name='${esc(name)}' and trashed=false${parent ? ` and '${parent}' in parents` : ""}`);
        return (await drive<{ files: { id: string }[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1&fields=files(id)`, {}, `mencari folder “${name}” di Drive`)).files[0]?.id ?? null;
      };
      const root = await find(BRAND);
      const backup = root ? await find(FOLDER, root) : null;
      const sync = root ? await find(SYNC_FOLDER, root) : null;
      const vf = sync ? await find(syncFolderName(), sync) : null;
      return { backup: !!backup, sync: !!vf, syncName: syncFolderName() };
    },
    syncFiles: async () => {
      const { folder } = await findRemote(await folderId(SYNC_FOLDER), await readLink());
      if (!folder) return null;
      const q = encodeURIComponent(`'${folder}' in parents and trashed=false`);
      const kids = (await drive<{ files: WriteCaps[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&fields=files(${CAPS})`, {}, "memeriksa hak tulis folder sinkron")).files;
      const self = await drive<WriteCaps>(`https://www.googleapis.com/drive/v3/files/${folder}?fields=${CAPS}`, {}, "memeriksa hak tulis folder sinkron");
      return writeCaps(self, kids);
    },
  });
}
