import JSZip from "jszip";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { BRAND } from "../src/lib/brand.ts";
import { CAPS, runConnTest, writeCaps, type WriteCaps } from "../src/lib/drive-checks.ts";
import { explainDriveError, networkError, type DriveErrorBody } from "../src/lib/drive-error.ts";
import os from "node:os";
import path from "node:path";
import { applyOps, checkOps, CHANGE_FILE_PREFIX, describeOp, parseChangeFile, posNames, type ChangeOp } from "../src/lib/changes.ts";
import type { FinanceTx } from "../src/lib/finance.ts";
import { CHANGED_MEANWHILE, compareVault, decideSync, diffFinance, vaultBackups, type BackupFile, type ConnCheck, type FinanceDiff, type RemoteInfo, type SyncChoice, type SyncLink, type SyncResult, type SyncStatus, type VaultCompare } from "../src/lib/sync.ts";
import { cleanFinance } from "./finance-clean.ts";
import { applyZipInPlace, backupPrefix, backupZip, dataRev, INVOICES, readGDrive, restoreZip, SETTINGS, vaultDir, writeGDrive, writeSafe, type GDriveConfig, type VaultInfo } from "./vault.ts";

// Backup vault ke Google Drive pengguna. OAuth 2.0 "Desktop app" + PKCE, redirect loopback ke server lokal ini.
// Scope drive.file: aplikasi hanya bisa menyentuh berkas/folder buatannya sendiri. Token disimpan di config aplikasi.
// Izin BACA Drive (untuk usulan perubahan dari Claude) hanya diminta bila pengguna memakai Client ID SENDIRI.
// Client ID bawaan tidak meminta izin ini karena scope "restricted" butuh verifikasi Google bila dipublikasikan.
const SCOPE = "https://www.googleapis.com/auth/drive.file openid email";
const READ_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const FOLDER = "Backup"; // di dalam folder "Monetea": Monetea/Backup dan Monetea/Sync
const KEEP = 14;
const b64u = (b: Buffer) => b.toString("base64url");

// Client ID & secret desktop bawaan: disuntikkan saat build Electron (scripts/build-electron.mjs) atau dibaca dari env saat dev.
// Bila keduanya terisi, pengguna tidak perlu mengisi Client ID / Client secret sendiri.
declare const __GOOGLE_DESKTOP_CLIENT_ID__: string | undefined;
declare const __GOOGLE_DESKTOP_CLIENT_SECRET__: string | undefined;
const builtinId = () => (typeof __GOOGLE_DESKTOP_CLIENT_ID__ === "string" && __GOOGLE_DESKTOP_CLIENT_ID__ ? __GOOGLE_DESKTOP_CLIENT_ID__ : process.env.GOOGLE_DESKTOP_CLIENT_ID ?? "").trim();
const builtinSecret = () => (typeof __GOOGLE_DESKTOP_CLIENT_SECRET__ === "string" && __GOOGLE_DESKTOP_CLIENT_SECRET__ ? __GOOGLE_DESKTOP_CLIENT_SECRET__ : process.env.GOOGLE_DESKTOP_CLIENT_SECRET ?? "").trim();
const hasBuiltin = () => !!(builtinId() && builtinSecret());
function resolveClient(g: GDriveConfig | null): { clientId: string; clientSecret: string; builtin: boolean } | null {
  if (hasBuiltin()) return { clientId: builtinId(), clientSecret: builtinSecret(), builtin: true };
  if (g?.clientId && g?.clientSecret) return { clientId: g.clientId, clientSecret: g.clientSecret, builtin: false };
  return null;
}

type Pending = { verifier: string; redirect: string; at: number };
const pending = new Map<string, Pending>(); // state → data login yang sedang berjalan (10 menit)

export function gdriveStatus() {
  const g = readGDrive();
  const c = resolveClient(g);
  return { hasClient: !!c, builtin: hasBuiltin(), connected: !!g?.refreshToken, email: g?.email ?? "", name: g?.name ?? "", photo: g?.photo ?? "", lastBackupAt: g?.lastBackupAt ?? "", canReadChanges: !!g?.readScope, snapshot: !!g?.snapshot };
}

export function gdriveSaveClient(clientId: unknown, clientSecret: unknown) {
  const id = typeof clientId === "string" ? clientId.trim() : "";
  const secret = typeof clientSecret === "string" ? clientSecret.trim() : "";
  if (!id || !secret) throw new Error("Client ID dan Client secret wajib diisi.");
  // ganti klien = sambungan lama tidak berlaku lagi
  writeGDrive({ clientId: id, clientSecret: secret });
}

export function gdriveAuthUrl(origin: string): string {
  const c = resolveClient(readGDrive());
  if (!c) throw new Error("Isi Client ID dan Client secret dulu.");
  const now = Date.now();
  for (const [k, v] of pending) if (now - v.at > 600_000) pending.delete(k);
  const verifier = b64u(randomBytes(32));
  const state = b64u(randomBytes(16));
  const redirect = `${origin}/api/gdrive/callback`;
  pending.set(state, { verifier, redirect, at: now });
  const q = new URLSearchParams({
    client_id: c.clientId, redirect_uri: redirect, response_type: "code", scope: c.builtin ? SCOPE : `${SCOPE} ${READ_SCOPE}`, state,
    code_challenge: b64u(createHash("sha256").update(verifier).digest()), code_challenge_method: "S256",
    access_type: "offline", prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function tokenCall(params: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; id_token?: string; scope?: string }> {
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; id_token?: string; scope?: string; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google menolak: ${j.error_description ?? j.error ?? r.status}`);
  return j as { access_token: string; refresh_token?: string; id_token?: string; scope?: string };
}

export async function gdriveCallback(code: string, state: string) {
  const g = readGDrive();
  const c = resolveClient(g);
  const p = pending.get(state);
  pending.delete(state);
  if (!c || !p || Date.now() - p.at > 600_000) throw new Error("Sesi login kedaluwarsa. Ulangi dari tombol Masuk dengan Google.");
  const t = await tokenCall({ code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: p.redirect, grant_type: "authorization_code", code_verifier: p.verifier });
  if (!t.refresh_token) throw new Error("Google tidak memberi izin akses offline. Ulangi dan setujui semua izin.");
  let email = "";
  try { email = (JSON.parse(Buffer.from((t.id_token ?? "").split(".")[1] ?? "", "base64url").toString()) as { email?: string }).email ?? ""; } catch { /* email hanya tampilan */ }
  // nama lengkap & foto akun (hanya tampilan profil)
  let prof: { name?: string; photo?: string } = {};
  try {
    const r = await fetch("https://www.googleapis.com/drive/v3/about?fields=user(displayName,photoLink)", { headers: { Authorization: `Bearer ${t.access_token}` } });
    const u = r.ok ? ((await r.json()) as { user?: { displayName?: string; photoLink?: string } }).user : undefined;
    prof = { name: u?.displayName, photo: u?.photoLink };
  } catch { /* hanya tampilan */ }
  const next: GDriveConfig = {
    ...(c.builtin ? {} : { clientId: c.clientId, clientSecret: c.clientSecret }),
    refreshToken: t.refresh_token,
    email,
    ...(prof.name ? { name: prof.name } : {}),
    ...(prof.photo ? { photo: prof.photo } : {}),
    readScope: (t.scope ?? "").includes("drive.readonly"),
    ...(g?.sync ? { sync: g.sync } : {}),
    ...(g?.applied ? { applied: g.applied } : {}),
    ...(g?.snapshot ? { snapshot: true } : {}),
  };
  writeGDrive(next);
}

/** Hanya di perangkat ini. Jangan cabut token di Google: itu memutus SEMUA Client ID di project yang sama (web, HP, desktop). */
export function gdriveDisconnect() {
  const g = readGDrive();
  if (!g) return;
  if (hasBuiltin()) writeGDrive(null);
  else writeGDrive({ clientId: g.clientId, clientSecret: g.clientSecret });
}

async function accessToken(g: GDriveConfig): Promise<string> {
  if (!g.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  const c = resolveClient(g);
  if (!c) throw new Error("Isi Client ID dan Client secret dulu.");
  try {
    return (await tokenCall({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: g.refreshToken, grant_type: "refresh_token" })).access_token;
  } catch (e) {
    throw new Error(`Sambungan Google Drive berakhir atau izinnya dicabut (mis. Client ID diganti, akses aplikasi dihapus di akun Google, atau Putuskan ditekan di perangkat lain yang masih memakai Monetea 3.0.0 ke bawah). Putuskan lalu masuk dengan Google lagi. (${e instanceof Error ? e.message : e})`);
  }
}

async function drive<T>(tok: string, url: string, init: RequestInit = {}, step = ""): Promise<T> {
  let r: Response;
  try { r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${tok}`, ...(init.headers as Record<string, string> | undefined) } }); } catch (e) { throw new Error(networkError(step, e)); }
  if (!r.ok) throw new Error(explainDriveError(r.status, (await r.json().catch(() => null)) as DriveErrorBody, step));
  return (r.status === 204 ? {} : await r.json()) as T;
}

async function findOrCreate(tok: string, name: string, parent?: string): Promise<string> {
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${name}' and trashed=false${parent ? ` and '${parent}' in parents` : ""}`);
  const found = await drive<{ files: { id: string }[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`, {}, `mencari folder “${name}” di Drive`);
  if (found.files[0]) return found.files[0].id;
  const made = await drive<{ id: string }>(tok, "https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", ...(parent ? { parents: [parent] } : {}) }),
  }, `membuat folder “${name}” di Drive`);
  return made.id;
}

/** Folder kerja di Drive: "Monetea/<folder>" (Backup atau Sync). Folder induk "Monetea" dibuat bila belum ada. */
async function folderId(tok: string, folder = FOLDER): Promise<string> {
  return findOrCreate(tok, folder, await findOrCreate(tok, BRAND));
}

let running = false;
/** Unggah backup .zip vault aktif ke Drive, lalu sisakan KEEP berkas terbaru. Mengembalikan nama berkas. */
export async function gdriveBackupNow(): Promise<string> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  if (running) throw new Error("Backup ke Google Drive sedang berjalan.");
  running = true;
  try {
    const tok = await accessToken(g);
    const parent = await folderId(tok);
    const { name, buf } = await backupZip();
    const boundary = `m${randomBytes(8).toString("hex")}`;
    const meta = JSON.stringify({ name, parents: [parent], appProperties: { vault: vaultName(), device: os.hostname() } });
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/zip\r\n\r\n`),
      buf,
      Buffer.from(`\r\n--${boundary}--`),
    ]);
    await drive(tok, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
      method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body,
    }, `mengunggah berkas backup ${name}`);
    // rapikan: hanya KEEP backup terbaru MILIK VAULT INI (backup vault lain di folder yang sama tidak disentuh)
    for (const f of (await listBackups(tok, parent)).slice(KEEP)) await drive(tok, `https://www.googleapis.com/drive/v3/files/${f.id}`, { method: "DELETE" }).catch(() => {});
    writeGDrive({ ...(readGDrive() ?? g), lastBackupAt: new Date().toISOString() });
    return name;
  } finally {
    running = false;
  }
}

/** Dipanggil saat data ditulis: bila terhubung dan belum ada backup hari ini → unggah di latar (gagal = diam). */
export function gdriveAutoDaily() {
  const g = readGDrive();
  if (!g?.refreshToken || running) return;
  if (g.lastBackupAt && g.lastBackupAt.slice(0, 10) === new Date().toISOString().slice(0, 10)) return;
  void gdriveBackupNow().catch((e) => console.warn("[gdrive] backup otomatis gagal:", e instanceof Error ? e.message : e));
}

// ── Sinkronisasi dua arah (model Dapodik) ──
// Satu FOLDER per vault: "Monetea/Sync/<nama vault> Sync/" berisi berkas data apa adanya (finance.json, settings.json, invoices/...).
// Berkasnya diperbarui di tempat (bukan dibuat baru tiap sinkron), jadi folder tetap rapi dan Claude bisa membaca finance.json langsung.
// finance.json membawa `dataRev` (sidik jari isinya) di appProperties dan diunggah TERAKHIR, jadi unggahan yang terputus tidak dianggap lengkap.
// Aturan keputusan ada di src/lib/sync.ts. Konflik tidak pernah diselesaikan diam-diam: pengguna memilih.
const SYNC_FOLDER = "Sync";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DATA_FILE = "finance.json";
const syncFolderName = () => `${path.basename(vaultDir())} Sync`;
type DriveFile = { id: string; name?: string; mimeType?: string; modifiedTime?: string; appProperties?: { dataRev?: string; device?: string } };
const FIELDS = "id,name,mimeType,modifiedTime,appProperties";
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

const readLink = (): SyncLink | null => readGDrive()?.sync?.[vaultDir()] ?? null;
function writeLink(link: SyncLink) {
  const g = readGDrive();
  if (g) writeGDrive({ ...g, sync: { ...g.sync, [vaultDir()]: link } });
}

async function children(tok: string, parent: string): Promise<DriveFile[]> {
  const q = encodeURIComponent(`'${parent}' in parents and trashed=false`);
  return (await drive<{ files: DriveFile[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&fields=files(${FIELDS})`, {}, "membaca isi folder sinkron di Drive")).files;
}

async function makeFolder(tok: string, parent: string, name: string): Promise<string> {
  return (await drive<{ id: string }>(tok, "https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parent] }),
  }, `membuat folder “${name}” di Drive`)).id;
}

/** Cari folder sinkron vault ini + info revisi dari finance.json di dalamnya. Folder tanpa finance.json dianggap belum lengkap (remote = null). */
async function findRemote(tok: string, parent: string, link: SyncLink | null): Promise<{ folder: string | null; remote: RemoteInfo | null }> {
  let folder: string | null = null;
  if (link) {
    try {
      const f = await drive<DriveFile & { trashed?: boolean; parents?: string[] }>(tok, `https://www.googleapis.com/drive/v3/files/${link.fileId}?fields=${FIELDS},trashed,parents`);
      if (!f.trashed && f.mimeType === FOLDER_MIME && f.parents?.includes(parent)) folder = f.id; // folder di lokasi lama (mis. "Monetea Sync" lama) diabaikan
    } catch { /* folder hilang di Drive → cari lagi berdasarkan nama */ }
  }
  if (!folder) {
    const q = encodeURIComponent(`'${parent}' in parents and name='${esc(syncFolderName())}' and mimeType='${FOLDER_MIME}' and trashed=false`);
    folder = (await drive<{ files: DriveFile[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1&fields=files(id)`)).files[0]?.id ?? null;
  }
  if (!folder) return { folder: null, remote: null };
  const fin = (await children(tok, folder)).find((k) => k.name === DATA_FILE);
  return { folder, remote: fin ? { fileId: folder, dataRev: fin.appProperties?.dataRev ?? "", modifiedTime: fin.modifiedTime ?? "", device: fin.appProperties?.device ?? "" } : null };
}

async function putFile(tok: string, parent: string, name: string, content: Buffer, existingId: string | undefined, appProperties?: Record<string, string>): Promise<DriveFile> {
  const boundary = `m${randomBytes(8).toString("hex")}`;
  const meta = JSON.stringify({ ...(existingId ? {} : { name, parents: [parent] }), ...(appProperties ? { appProperties } : {}) });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${name.endsWith(".json") ? "application/json" : "application/octet-stream"}\r\n\r\n`),
    content,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&fields=${FIELDS}`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}`;
  return drive<DriveFile>(tok, url, { method: existingId ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }, existingId ? `menimpa berkas ${name} di Drive` : `membuat berkas ${name} di Drive`);
}

/** Unggah isi vault ke folder sinkron (membuatnya bila belum ada). Berkas lama ditimpa di tempat; invoice yang sudah ada dilewati. */
async function upload(tok: string, parent: string, folder: string | null): Promise<RemoteInfo> {
  const rev = dataRev();
  const dir = folder ?? (await makeFolder(tok, parent, syncFolderName()));
  const zip = await JSZip.loadAsync((await backupZip()).buf);
  const byName = new Map((await children(tok, dir)).map((f) => [f.name ?? "", f]));
  const entries = Object.values(zip.files).filter((e) => !e.dir && e.name !== "kasbook.json"); // penanda vault bersifat lokal; tidak perlu di Drive
  let invDir = "";
  let invNames = new Set<string>();
  let fin: DriveFile | null = null;
  for (const e of [...entries.filter((x) => x.name !== DATA_FILE), ...entries.filter((x) => x.name === DATA_FILE)]) {
    const content = await e.async("nodebuffer");
    if (e.name.startsWith("invoices/")) {
      if (!invDir) {
        invDir = byName.get("invoices")?.id ?? (await makeFolder(tok, dir, "invoices"));
        invNames = new Set((await children(tok, invDir)).map((f) => f.name ?? ""));
      }
      const n = e.name.slice("invoices/".length);
      if (!invNames.has(n)) await putFile(tok, invDir, n, content, undefined);
    } else if (e.name === DATA_FILE) {
      fin = await putFile(tok, dir, e.name, content, byName.get(e.name)?.id, { dataRev: rev, device: os.hostname() });
    } else {
      await putFile(tok, dir, e.name, content, byName.get(e.name)?.id);
    }
  }
  if (!fin) throw new Error("Gagal mengirim: vault ini belum punya finance.json, jadi tidak ada data untuk disinkronkan. Simpan minimal satu data dulu.");
  return { fileId: dir, dataRev: rev, modifiedTime: fin.modifiedTime ?? "", device: os.hostname() };
}

async function download(tok: string, fileId: string, name = ""): Promise<Buffer> {
  const step = `mengunduh berkas${name ? ` ${name}` : ""} dari Drive`;
  let r: Response;
  try { r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${tok}` } }); } catch (e) { throw new Error(networkError(step, e)); }
  if (!r.ok) throw new Error(explainDriveError(r.status, (await r.json().catch(() => null)) as DriveErrorBody, step));
  return Buffer.from(await r.arrayBuffer());
}

/** Ambil isi folder sinkron lalu rangkai jadi zip di memori, agar bisa dipasang lewat applyZipInPlace (validasi yang sama dengan pemulihan backup). */
async function pullFolder(tok: string, folder: string): Promise<Buffer> {
  const zip = new JSZip();
  for (const k of await children(tok, folder)) {
    if (k.mimeType !== FOLDER_MIME) zip.file(k.name ?? k.id, await download(tok, k.id, k.name));
    else if (k.name === "invoices") for (const i of await children(tok, k.id)) if (i.mimeType !== FOLDER_MIME) zip.file(`invoices/${i.name ?? i.id}`, await download(tok, i.id, `invoices/${i.name ?? ""}`));
  }
  return zip.generateAsync({ type: "nodebuffer" });
}

// ── Halaman awal: ambil vault dari Drive (sama dengan versi web, tapi tujuannya folder di komputer ini) ──
export type RemoteVault = { folderId: string; name: string; modifiedTime: string; device: string };
/** Folder sinkron "Monetea/Sync/<vault> Sync" yang berisi finance.json, terbaru dulu. Tidak butuh vault yang terbuka. */
export async function gdriveRemoteVaults(): Promise<RemoteVault[]> {
  const tok = await session();
  const out: RemoteVault[] = [];
  for (const f of await children(tok, await folderId(tok, SYNC_FOLDER))) {
    if (f.mimeType !== FOLDER_MIME || !f.name?.endsWith(" Sync")) continue;
    const fin = (await children(tok, f.id)).find((k) => k.name === DATA_FILE);
    if (fin) out.push({ folderId: f.id, name: f.name.slice(0, -" Sync".length), modifiedTime: fin.modifiedTime ?? "", device: fin.appProperties?.device ?? "" });
  }
  return out.sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
}
/**
 * Buat vault baru di `parent/<name>` dari folder sinkron Drive `folder` (validasi sama dengan Pulihkan dari backup: folder tujuan
 * harus belum ada / kosong), buka, lalu tautkan ke folder Drive itu supaya Sinkronisasi berikutnya langsung "sudah sinkron".
 */
export async function gdriveImportRemote(folder: string, rawName: unknown, parent: unknown): Promise<VaultInfo> {
  if (!folder) throw new Error("Vault Drive belum dipilih.");
  const tok = await session();
  const remote = (await children(tok, folder)).find((k) => k.name === DATA_FILE);
  if (!remote) throw new Error("Folder itu tidak berisi finance.json.");
  const buf = await pullFolder(tok, folder);
  const v = await restoreZip(buf.toString("base64"), parent, rawName);
  const rev = dataRev();
  writeLink({ fileId: folder, localRev: rev, remoteRev: remote.appProperties?.dataRev ?? rev, at: new Date().toISOString() });
  return v;
}

/** Pratinjau Pull: unduh finance.json dari Drive (tanpa mengubah apa pun) lalu bandingkan dengan data lokal. */
export type PullPreview = { exists: boolean; diff?: FinanceDiff; changes: PendingChange[]; canReadChanges: boolean; changesError?: string };
/** mode "push": dipakai sebelum Push (daftar apa yang akan dikirim; arah diff dibalik, usulan Claude tidak diperiksa). */
export async function gdrivePullPreview(lang: "id" | "en" = "id", mode: "pull" | "push" = "pull"): Promise<PullPreview> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  const tok = await accessToken(g);
  let raw: Record<string, unknown> | null = null;
  const { folder, remote } = await findRemote(tok, await folderId(tok, SYNC_FOLDER), readLink());
  const fin = folder && remote ? (await children(tok, folder)).find((k) => k.name === DATA_FILE) : undefined;
  if (fin) {
    try { raw = JSON.parse((await download(tok, fin.id, DATA_FILE)).toString("utf-8")) as Record<string, unknown>; } catch (e) { throw e instanceof Error && e.message.startsWith("Gagal") ? e : new Error("finance.json di Drive rusak (bukan JSON yang sah), jadi tidak bisa dibaca. Lakukan Push dari perangkat yang datanya benar untuk menimpanya."); }
  }
  // usulan Claude (berkas monetea-perubahan-*.json) diperiksa terhadap data yang AKAN menjadi data lokal (= data Drive bila ada)
  let changes: PendingChange[] = [];
  let changesError: string | undefined;
  if (mode === "pull" && g.readScope) { try { changes = await gdriveChanges(lang, raw ?? undefined); } catch (e) { changesError = e instanceof Error ? e.message : String(e); } }
  return { exists: !!raw, ...(raw ? { diff: mode === "push" ? diffFinance(raw, readFinanceFile()) : diffFinance(readFinanceFile(), raw) } : {}), changes, canReadChanges: !!g.readScope, ...(changesError ? { changesError } : {}) };
}

export async function gdriveSyncStatus(): Promise<SyncStatus> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  const tok = await accessToken(g);
  const link = readLink();
  const { remote } = await findRemote(tok, await folderId(tok, SYNC_FOLDER), link);
  const state = decideSync(dataRev(), link, remote);
  return { state, ...(remote ? { remote: { at: remote.modifiedTime, device: remote.device } } : {}), ...(link ? { lastSyncAt: link.at } : {}) };
}

let syncing = false;
/** Jalankan sinkron. Bila konflik dan `choice` belum diberikan → kembalikan action "conflict" tanpa mengubah apa pun. */
async function syncCore(choice?: SyncChoice, force?: "push" | "pull"): Promise<SyncResult> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  if (syncing) throw new Error("Sinkronisasi sedang berjalan.");
  syncing = true;
  try {
    const tok = await accessToken(g);
    const parent = await folderId(tok, SYNC_FOLDER);
    const link = readLink();
    const { folder, remote } = await findRemote(tok, parent, link);
    const rev = dataRev();
    const state = decideSync(rev, link, remote);
    const now = () => new Date().toISOString();
    const push = async () => {
      const r = await upload(tok, parent, folder);
      // versi yang DIUNGGAH, bukan versi sekarang: catatan yang disimpan selama unggah harus tetap terhitung belum terkirim
      writeLink({ fileId: r.fileId, localRev: r.dataRev, remoteRev: r.dataRev, at: now() });
      return { action: "uploaded" as const, at: now() };
    };
    const pull = async () => {
      if (!remote) throw new Error("Gagal mengambil: vault ini belum ada di Drive (folder sinkron atau finance.json-nya tidak ditemukan). Lakukan Push dari perangkat yang punya datanya dulu.");
      const buf = await pullFolder(tok, remote.fileId);
      await gdriveBackupNow(); // pengaman: salinan data lokal masuk ke folder backup sebelum ditimpa
      await applyZipInPlace(buf, rev);
      writeLink({ fileId: remote.fileId, localRev: dataRev(), remoteRev: remote.dataRev, at: now() });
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

/** Sinkron + (bila diaktifkan) perbarui snapshot teks untuk Claude. Kegagalan snapshot tidak menggagalkan sinkron. */
export async function gdriveSync(choice?: SyncChoice, force?: "push" | "pull"): Promise<SyncResult> {
  const r = await syncCore(choice, force);
  if (r.action !== "conflict" && readGDrive()?.snapshot) await gdriveSnapshotNow().catch((e) => console.warn("[gdrive] snapshot gagal:", e instanceof Error ? e.message : e));
  return r;
}

// ── Perubahan yang diusulkan Claude (src/lib/changes.ts) ──
// Claude MEMBUAT berkas "monetea-perubahan-*.json" di Drive pengguna; app hanya membaca, memvalidasi, menampilkan pratinjau,
// dan menerapkan yang disetujui pengguna. Berkas yang sudah diproses dicatat di config aplikasi (bukan di vault).
const SNAPSHOT_MAX_TX = 400;
const readFinanceFile = (): Record<string, unknown> => {
  const f = path.join(vaultDir(), "finance.json");
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf-8")) as Record<string, unknown>) : { transactions: [] };
};
const appliedIds = (): string[] => readGDrive()?.applied?.[vaultDir()] ?? [];
function markApplied(fileIds: string[]) {
  const g = readGDrive();
  if (!g) return;
  const cur = appliedIds();
  writeGDrive({ ...g, applied: { ...g.applied, [vaultDir()]: [...new Set([...cur, ...fileIds])].slice(-500) } });
}
const posIds = (d: Record<string, unknown>): Set<string> =>
  new Set(((Array.isArray(d.balances) ? d.balances : []) as { pid?: unknown; id?: unknown }[]).map((b) => String(b.pid ?? b.id ?? "")).filter(Boolean));

export type PendingChange = { fileId: string; name: string; id: string; note: string; createdAt: string; error?: string; items: { index: number; text: string; error?: string }[] };

async function downloadText(tok: string, fileId: string): Promise<string> {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${tok}` } });
  if (!r.ok) throw new Error(`Google Drive: gagal membaca berkas (${r.status}).`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 500_000) throw new Error("Berkas perubahan terlalu besar.");
  return buf.toString("utf-8");
}

/** Cari berkas perubahan yang belum diproses untuk vault aktif, sudah divalidasi. */
export async function gdriveChanges(lang: "id" | "en" = "id", base?: Record<string, unknown>): Promise<PendingChange[]> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  if (!g.readScope) throw new Error("Izin membaca Drive belum diberikan. Putuskan lalu hubungkan ulang.");
  const tok = await accessToken(g);
  const q = encodeURIComponent(`name contains '${CHANGE_FILE_PREFIX}' and trashed=false and mimeType!='application/vnd.google-apps.folder'`);
  const list = await drive<{ files: { id: string; name: string }[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=30&fields=files(id,name)`);
  const done = new Set(appliedIds());
  const data = base ?? readFinanceFile(); // base = data Drive yang akan menjadi data lokal setelah Pull
  const txs = (Array.isArray(data.transactions) ? data.transactions : []) as FinanceTx[];
  const vaultName = path.basename(vaultDir()).toLowerCase();
  const out: PendingChange[] = [];
  for (const f of list.files) {
    if (done.has(f.id) || !f.name.toLowerCase().endsWith(".json")) continue;
    let raw: unknown;
    try { raw = JSON.parse(await downloadText(tok, f.id)); } catch (e) {
      out.push({ fileId: f.id, name: f.name, id: "", note: "", createdAt: "", error: e instanceof Error ? e.message : "Berkas tidak terbaca.", items: [] });
      continue;
    }
    const pf = parseChangeFile(raw);
    if (typeof pf === "string") { out.push({ fileId: f.id, name: f.name, id: "", note: "", createdAt: "", error: pf, items: [] }); continue; }
    if (pf.vault.toLowerCase() !== vaultName) continue; // untuk vault lain
    const checks = checkOps(pf.ops, txs, { pids: posIds(data), changeId: pf.id });
    out.push({
      fileId: f.id, name: f.name, id: pf.id, note: pf.note, createdAt: pf.createdAt,
      items: checks.map((c) => ({ index: c.index, text: c.op ? describeOp(c.op, txs, lang, posNames(data.balances)) : `#${c.index + 1}`, ...(c.error ? { error: c.error } : {}) })),
    });
  }
  return out;
}

/** Terapkan usulan yang DISETUJUI (per berkas: indeks usulan). Berkas dari `dismiss` hanya ditandai selesai. Validasi diulang dari nol. */
export async function gdriveApplyChanges(approved: { fileId: string; indexes: number[] }[], dismiss: string[]): Promise<{ applied: number; sync: SyncResult | null; syncError?: string }> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  const tok = await accessToken(g);
  const rev = dataRev();
  const data = readFinanceFile();
  const txs = (Array.isArray(data.transactions) ? data.transactions : []) as FinanceTx[];
  const pids = posIds(data);
  const ops: ChangeOp[] = [];
  const done = new Set(appliedIds());
  const processed: string[] = [...dismiss];
  for (const a of approved) {
    if (done.has(a.fileId)) continue;
    const pf = parseChangeFile(JSON.parse(await downloadText(tok, a.fileId)));
    if (typeof pf === "string") throw new Error(pf);
    if (pf.vault.toLowerCase() !== path.basename(vaultDir()).toLowerCase()) throw new Error("Berkas perubahan ini untuk vault lain.");
    const pick = new Set(a.indexes);
    for (const c of checkOps(pf.ops, txs, { pids, changeId: pf.id })) if (pick.has(c.index) && c.op) ops.push(c.op);
    processed.push(a.fileId);
  }
  if (ops.length) {
    // validasi ulang sebagai satu rangkaian (usulan antar-berkas bisa saling bertabrakan)
    const final = checkOps(ops, txs, { pids });
    const bad = final.find((c) => c.error);
    if (bad) throw new Error(`Usulan bertabrakan: ${bad.error}`);
    await gdriveBackupNow(); // pengaman: data lokal tersimpan di folder backup sebelum diubah
    const next = applyOps(txs, ops, { newId: () => randomUUID().slice(0, 12), now: () => new Date().toISOString() });
    if (dataRev() !== rev) throw new Error(CHANGED_MEANWHILE);
    writeSafe(path.join(vaultDir(), DATA_FILE), JSON.stringify(cleanFinance({ ...data, transactions: next }), null, 2) + "\n");
  }
  markApplied(processed);
  if (!ops.length) return { applied: 0, sync: null };
  try { return { applied: ops.length, sync: await gdriveSync() }; } catch (e) { return { applied: ops.length, sync: null, syncError: e instanceof Error ? e.message : String(e) }; }
}

/** Unggah/perbarui snapshot teks (untuk dibaca Claude). Hanya data yang perlu: tanpa token dan pengaturan. */
export async function gdriveSnapshotNow(): Promise<void> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  const tok = await accessToken(g);
  const parent = await folderId(tok, SYNC_FOLDER);
  const d = readFinanceFile();
  const name = `monetea-snapshot-${path.basename(vaultDir())}.json`;
  const latest = new Map<string, Record<string, unknown>>();
  for (const b of (Array.isArray(d.balances) ? d.balances : []) as Record<string, unknown>[]) {
    const k = String(b.pid ?? b.id);
    const cur = latest.get(k);
    if (!cur || String(b.ym) >= String(cur.ym)) latest.set(k, b);
  }
  const txs = ((Array.isArray(d.transactions) ? d.transactions : []) as FinanceTx[]).slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, SNAPSHOT_MAX_TX);
  const snap = {
    app: "monetea", kind: "snapshot", version: 1, vault: path.basename(vaultDir()), generatedAt: new Date().toISOString(),
    howTo: `Hanya baca. Untuk mengusulkan perubahan, BUAT berkas baru bernama ${CHANGE_FILE_PREFIX}-<waktu>.json (lihat docs/CLAUDE-PERUBAHAN.md). Pakai id dari "transactions" untuk updateTx/deleteTx dan pid dari "positions" untuk from/to.`,
    categories: [...new Set(txs.map((t) => t.category).filter(Boolean))].sort(),
    positions: [...latest.values()], transactions: txs, dues: d.dues ?? [], goals: d.goals ?? [],
  };
  const q = encodeURIComponent(`'${parent}' in parents and name='${name.replace(/'/g, "\\'")}' and trashed=false`);
  const found = await drive<{ files: { id: string }[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1&fields=files(id)`);
  const existing = found.files[0]?.id;
  const boundary = `m${randomBytes(8).toString("hex")}`;
  const meta = JSON.stringify(existing ? {} : { name, parents: [parent] });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n`),
    Buffer.from(JSON.stringify(snap, null, 2)),
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const url = existing ? `https://www.googleapis.com/upload/drive/v3/files/${existing}?uploadType=multipart&fields=id` : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
  await drive(tok, url, { method: existing ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }, `${existing ? "menimpa" : "membuat"} berkas snapshot di Drive`);
}

export async function gdriveSetSnapshot(on: boolean): Promise<void> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  writeGDrive({ ...g, snapshot: on });
  if (on) await gdriveSnapshotNow();
}

// ── Halaman Google Drive: riwayat backup, perbandingan, tes koneksi ──
const vaultName = () => path.basename(vaultDir());
const BACKUP_FIELDS = "id,name,size,createdTime,parents,appProperties";
type DriveBackupMeta = { id: string; name?: string; size?: string; createdTime?: string; parents?: string[]; appProperties?: { vault?: string; device?: string } };

async function listBackups(tok: string, parent: string): Promise<BackupFile[]> {
  const q = encodeURIComponent(`'${parent}' in parents and trashed=false`);
  const all = (await drive<{ files: DriveBackupMeta[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&fields=files(${BACKUP_FIELDS})`, {}, "membaca daftar backup di Drive")).files;
  return vaultBackups(all, vaultName(), backupPrefix());
}
async function session(): Promise<string> {
  const g = readGDrive();
  if (!g?.refreshToken) throw new Error("Belum terhubung ke Google Drive. Hubungkan dulu di bagian Akun Google Drive.");
  return accessToken(g);
}
/** Pastikan id adalah backup vault ini (bukan berkas sembarang di Drive). */
async function ownBackup(tok: string, id: string): Promise<BackupFile> {
  const b = (await listBackups(tok, await folderId(tok))).find((x) => x.id === id);
  if (!b) throw new Error("Backup itu tidak ditemukan di folder Monetea/Backup untuk vault ini (mungkin sudah dihapus). Muat ulang daftar riwayat.");
  return b;
}

export async function gdriveBackups(): Promise<BackupFile[]> {
  const tok = await session();
  return listBackups(tok, await folderId(tok));
}
export async function gdriveBackupDownload(id: string): Promise<{ name: string; buf: Buffer }> {
  const tok = await session();
  const b = await ownBackup(tok, id);
  return { name: b.name, buf: await download(tok, b.id, b.name) };
}
/** Pulihkan vault dari backup: data sekarang dibackup dulu, lalu isi backup dipasang (validasi sama dengan pemulihan .zip). */
export async function gdriveBackupRestore(id: string): Promise<{ name: string; safety: string }> {
  if (syncing) throw new Error("Sinkronisasi sedang berjalan. Tunggu sampai selesai, lalu ulangi.");
  const tok = await session();
  const b = await ownBackup(tok, id);
  const rev = dataRev();
  const buf = await download(tok, b.id, b.name);
  const safety = await gdriveBackupNow();
  await applyZipInPlace(buf, rev);
  return { name: b.name, safety };
}
export async function gdriveBackupDelete(id: string): Promise<string> {
  const tok = await session();
  const b = await ownBackup(tok, id);
  await drive(tok, `https://www.googleapis.com/drive/v3/files/${b.id}`, { method: "DELETE" }, `menghapus backup ${b.name}`);
  return b.name;
}

const localInvoices = (): string[] => { const d = path.join(vaultDir(), INVOICES); return existsSync(d) ? readdirSync(d) : []; };
const readJsonFile = (f: string): unknown => { try { return existsSync(f) ? JSON.parse(readFileSync(f, "utf-8")) : null; } catch { return null; } };

export async function gdriveCompare(): Promise<VaultCompare> {
  const tok = await session();
  const { folder, remote } = await findRemote(tok, await folderId(tok, SYNC_FOLDER), readLink());
  const local = readFinanceFile();
  const localSettings = readJsonFile(path.join(vaultDir(), SETTINGS));
  if (!folder || !remote) return compareVault(local, null, localSettings, null, localInvoices(), []);
  const kids = await children(tok, folder);
  const get = async (n: string) => { const f = kids.find((k) => k.name === n); return f ? (await download(tok, f.id, n)).toString("utf-8") : null; };
  let remoteFin: Record<string, unknown>;
  try { remoteFin = JSON.parse((await get(DATA_FILE)) ?? "{}") as Record<string, unknown>; } catch { throw new Error("finance.json di Drive rusak (bukan JSON yang sah), jadi tidak bisa dibandingkan. Lakukan Push dari perangkat yang datanya benar untuk menimpanya."); }
  let remoteSettings: unknown = null;
  try { const t = await get(SETTINGS); remoteSettings = t ? JSON.parse(t) : null; } catch { remoteSettings = "(settings.json di Drive rusak)"; }
  const invDir = kids.find((k) => k.name === "invoices" && k.mimeType === FOLDER_MIME);
  const invRemote = invDir ? (await children(tok, invDir.id)).map((k) => k.name ?? "") : [];
  return { ...compareVault(local, remoteFin, localSettings, remoteSettings, localInvoices(), invRemote), remote: { at: remote.modifiedTime, device: remote.device } };
}

export async function gdriveTest(): Promise<ConnCheck[]> {
  let tok = "";
  return runConnTest({
    about: async () => {
      tok = await session();
      const a = await drive<{ user?: { emailAddress?: string }; storageQuota?: { limit?: string; usage?: string } }>(tok, "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress),storageQuota(limit,usage)", {}, "menghubungi Google Drive");
      return { email: a.user?.emailAddress ?? "", limit: a.storageQuota?.limit ? Number(a.storageQuota.limit) : undefined, usage: Number(a.storageQuota?.usage ?? 0) };
    },
    scopes: async () => {
      let scope = "";
      try { const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(tok)}`); if (r.ok) scope = ((await r.json()) as { scope?: string }).scope ?? ""; } catch { /* pakai catatan saat login */ }
      const builtin = hasBuiltin();
      if (!scope) return { write: true, read: !!readGDrive()?.readScope, ...(builtin ? { builtin: true } : {}) };
      return { write: scope.includes("auth/drive.file") || /auth\/drive(\s|$)/.test(scope), read: scope.includes("drive.readonly") || /auth\/drive(\s|$)/.test(scope), ...(builtin ? { builtin: true } : {}) };
    },
    folders: async () => {
      const find = async (name: string, parent?: string) => {
        const q = encodeURIComponent(`mimeType='${FOLDER_MIME}' and name='${esc(name)}' and trashed=false${parent ? ` and '${parent}' in parents` : ""}`);
        return (await drive<{ files: { id: string }[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1&fields=files(id)`, {}, `mencari folder “${name}” di Drive`)).files[0]?.id ?? null;
      };
      const root = await find(BRAND);
      const backup = root ? await find(FOLDER, root) : null;
      const sync = root ? await find(SYNC_FOLDER, root) : null;
      const vf = sync ? await find(syncFolderName(), sync) : null;
      return { backup: !!backup, sync: !!vf, syncName: syncFolderName() };
    },
    syncFiles: async () => {
      const { folder } = await findRemote(tok, await folderId(tok, SYNC_FOLDER), readLink());
      if (!folder) return null;
      const q = encodeURIComponent(`'${folder}' in parents and trashed=false`);
      const kids = (await drive<{ files: WriteCaps[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&fields=files(${CAPS})`, {}, "memeriksa hak tulis folder sinkron")).files;
      const self = await drive<WriteCaps>(tok, `https://www.googleapis.com/drive/v3/files/${folder}?fields=${CAPS}`, {}, "memeriksa hak tulis folder sinkron");
      return writeCaps(self, kids);
    },
  });
}
