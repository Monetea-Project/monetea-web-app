import { BRAND } from "@/lib/brand";
import { applyOps, checkOps, CHANGE_FILE_PREFIX, describeOp, parseChangeFile, type ChangeOp } from "@/lib/changes";
import type { FinanceTx } from "@/lib/finance";
import { decideSync, type RemoteInfo, type SyncChoice, type SyncLink, type SyncResult, type SyncStatus } from "@/lib/sync";
import { applyZipInPlace, backupZip, currentVaultKey, currentVaultName, dataRev, readFinanceRaw, writeFinanceRaw } from "./api";
import { kv } from "./idb";

// Backup Google Drive versi WEB: login lewat Google Identity Services (token OAuth di browser, tanpa Client secret),
// unggah .zip ke folder "Monetea Backup" di Drive pengguna (scope drive.file: hanya berkas buatan app ini).
// Token hanya hidup ±1 jam dan ada di memori saja; Client ID, email, dan waktu backup terakhir disimpan di IndexedDB.
/* eslint-disable @typescript-eslint/no-explicit-any */
const SCOPE = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email";
// Izin BACA Drive (untuk usulan perubahan dari Claude) hanya diminta bila pengguna memakai Client ID SENDIRI. Client ID bawaan tidak meminta
// izin ini karena scope "restricted" butuh verifikasi Google bila dipublikasikan.
const READ_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const FOLDER = `${BRAND} Backup`;
const KEEP = 14;

// Client ID web bawaan (bukan rahasia): diisi saat build lewat VITE_GOOGLE_CLIENT_ID. Bila ada, pengguna tidak perlu mengisi apa pun.
const BUILTIN = ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? "").trim();
type Saved = { clientId: string; email?: string; lastBackupAt?: string; sync?: Record<string, SyncLink>; snapshot?: boolean; applied?: Record<string, string[]> };
let token: { value: string; exp: number; read: boolean } | null = null;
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

export async function status() {
  const s = await load();
  return { hasClient: !!(BUILTIN || s?.clientId), builtin: !!BUILTIN, connected: valid(), email: s?.email ?? "", lastBackupAt: s?.lastBackupAt ?? "", clientId: s?.clientId ?? "", canReadChanges: valid() && !!token?.read, snapshot: !!s?.snapshot };
}

export async function saveClient(clientId: unknown) {
  const id = typeof clientId === "string" ? clientId.trim() : "";
  if (!id) throw new Error("Client ID wajib diisi.");
  const old = await load();
  await save(old?.clientId === id ? old : { clientId: id });
  if (old?.clientId !== id) token = null;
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
      callback: (r: any) => (r.error ? reject(new Error(`Google menolak: ${r.error_description ?? r.error}`)) : resolve(r)),
      error_callback: (e: any) => reject(new Error(e?.type === "popup_closed" ? "Jendela login ditutup sebelum selesai." : e?.type === "popup_failed_to_open" ? "Jendela login diblokir browser. Izinkan pop-up untuk situs ini." : `Login gagal: ${e?.type ?? "tidak diketahui"}`)),
    });
    c.requestAccessToken({ prompt: s.email ? "" : "consent" });
  });
  token = { value: tok.access_token, exp: Date.now() + tok.expires_in * 1000, read: (tok.scope ?? "").includes("drive.readonly") };
  let email = s.email ?? "";
  try {
    const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${token.value}` } });
    if (r.ok) email = ((await r.json()) as { email?: string }).email ?? email;
  } catch { /* email hanya tampilan */ }
  await save({ ...s, email });
}

export async function disconnect() {
  const t = token?.value;
  token = null;
  const s = await load();
  if (s) await save({ clientId: s.clientId });
  if (t) await (window as any).google?.accounts?.oauth2?.revoke?.(t, () => {});
}

async function drive<T>(url: string, init: RequestInit = {}): Promise<T> {
  if (!valid()) throw new Error("Sesi Google berakhir. Klik “Masuk dengan Google” lagi.");
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token!.value}`, ...(init.headers as Record<string, string> | undefined) } });
  if (!r.ok) {
    if (r.status === 401) token = null;
    const j = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(`Google Drive: ${j?.error?.message ?? r.status}`);
  }
  return (r.status === 204 ? {} : await r.json()) as T;
}

async function folderId(folder = FOLDER): Promise<string> {
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${folder}' and trashed=false`);
  const found = await drive<{ files: { id: string }[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`);
  if (found.files[0]) return found.files[0].id;
  return (await drive<{ id: string }>("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: folder, mimeType: "application/vnd.google-apps.folder" }),
  })).id;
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
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n--${boundary}\r\nContent-Type: application/zip\r\n\r\n`,
      blob, `\r\n--${boundary}--`,
    ]);
    await drive("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body });
    const q = encodeURIComponent(`'${parent}' in parents and trashed=false`);
    const list = await drive<{ files: { id: string }[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=100&fields=files(id)`);
    for (const f of list.files.slice(KEEP)) await drive(`https://www.googleapis.com/drive/v3/files/${f.id}`, { method: "DELETE" }).catch(() => {});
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
const SYNC_FOLDER = `${BRAND} Sync`;
const syncFileName = () => `${currentVaultName()}.sync.zip`;
type DriveFile = { id: string; modifiedTime?: string; appProperties?: { dataRev?: string; device?: string } };
const FIELDS = "id,modifiedTime,appProperties";
const toRemote = (f: DriveFile): RemoteInfo => ({ fileId: f.id, dataRev: f.appProperties?.dataRev ?? "", modifiedTime: f.modifiedTime ?? "", device: f.appProperties?.device ?? "" });

const readLink = async (): Promise<SyncLink | null> => (await load())?.sync?.[currentVaultKey()] ?? null;
async function writeLink(link: SyncLink) {
  const s = await load();
  if (s) await save({ ...s, sync: { ...s.sync, [currentVaultKey()]: link } });
}

async function findRemote(parent: string, link: SyncLink | null): Promise<RemoteInfo | null> {
  if (link) {
    try {
      const f = await drive<DriveFile & { trashed?: boolean }>(`https://www.googleapis.com/drive/v3/files/${link.fileId}?fields=${FIELDS},trashed`);
      if (!f.trashed) return toRemote(f);
    } catch { /* berkas hilang di Drive → cari lagi berdasarkan nama */ }
  }
  const q = encodeURIComponent(`'${parent}' in parents and name='${syncFileName().replace(/'/g, "\\'")}' and trashed=false`);
  const list = await drive<{ files: DriveFile[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=1&fields=files(${FIELDS})`);
  return list.files[0] ? toRemote(list.files[0]) : null;
}

async function upload(parent: string, existingId: string | null): Promise<RemoteInfo> {
  const rev = await dataRev();
  const { blob } = await backupZip();
  const appProperties = { dataRev: rev, device: navigator.platform || "web" };
  const boundary = `m${Math.random().toString(36).slice(2)}${Date.now()}`;
  const meta = JSON.stringify(existingId ? { appProperties } : { name: syncFileName(), parents: [parent], appProperties });
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/zip\r\n\r\n`, blob, `\r\n--${boundary}--`]);
  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&fields=${FIELDS}`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}`;
  return toRemote(await drive<DriveFile>(url, { method: existingId ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }));
}

async function download(fileId: string): Promise<ArrayBuffer> {
  if (!valid()) throw new Error("Sesi Google berakhir. Klik “Masuk dengan Google” lagi.");
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${token!.value}` } });
  if (!r.ok) throw new Error(`Google Drive: gagal mengambil berkas (${r.status}).`);
  return r.arrayBuffer();
}

export async function syncStatus(): Promise<SyncStatus> {
  const link = await readLink();
  const remote = await findRemote(await folderId(SYNC_FOLDER), link);
  const state = decideSync(await dataRev(), link, remote);
  return { state, ...(remote ? { remote: { at: remote.modifiedTime, device: remote.device } } : {}), ...(link ? { lastSyncAt: link.at } : {}) };
}

let syncing = false;
/** Jalankan sinkron. Bila konflik dan `choice` belum diberikan → kembalikan action "conflict" tanpa mengubah apa pun. */
async function syncCore(choice?: SyncChoice): Promise<SyncResult> {
  if (syncing) throw new Error("Sinkronisasi sedang berjalan.");
  syncing = true;
  try {
    const parent = await folderId(SYNC_FOLDER);
    const link = await readLink();
    const remote = await findRemote(parent, link);
    const state = decideSync(await dataRev(), link, remote);
    const now = () => new Date().toISOString();
    const push = async () => {
      const r = await upload(parent, remote?.fileId ?? null);
      const rev = await dataRev();
      await writeLink({ fileId: r.fileId, localRev: rev, remoteRev: r.dataRev || rev, at: now() });
      return { action: "uploaded" as const, at: now() };
    };
    const pull = async () => {
      if (!remote) throw new Error("Belum ada data di Drive.");
      const buf = await download(remote.fileId);
      await backupNow(); // pengaman: salinan data lokal masuk ke folder backup sebelum ditimpa
      await applyZipInPlace(buf);
      await writeLink({ fileId: remote.fileId, localRev: await dataRev(), remoteRev: remote.dataRev, at: now() });
      return { action: "downloaded" as const, at: now() };
    };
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
  if (p === "/gdrive/sync/status" && method === "GET") return { ok: true, status: await syncStatus() };
  if (p === "/gdrive/sync" && method === "POST") return { ok: true, result: await sync(body?.choice === "local" || body?.choice === "remote" ? body.choice : undefined) };
  if (p === "/gdrive/changes" && method === "GET") return { ok: true, changes: await listChanges(body?.lang === "en" ? "en" : "id") };
  if (p === "/gdrive/changes/apply" && method === "POST") {
    const items = ((body?.items ?? []) as { fileId?: unknown; indexes?: unknown }[]).filter((i) => typeof i.fileId === "string" && Array.isArray(i.indexes)).map((i) => ({ fileId: i.fileId as string, indexes: (i.indexes as unknown[]).filter((n): n is number => Number.isInteger(n)) }));
    const dismiss = ((body?.dismiss ?? []) as unknown[]).filter((x): x is string => typeof x === "string");
    return { ok: true, ...(await applyChanges(items, dismiss)) };
  }
  if (p === "/gdrive/snapshot" && method === "POST") { await setSnapshot(body?.on === true); return { ok: true }; }
  if (p === "/gdrive/disconnect" && method === "POST") { await disconnect(); return { ok: true }; }
  return { ok: false, message: "Endpoint tidak ditemukan." };
}

/** Sinkron + (bila diaktifkan) perbarui snapshot teks untuk Claude. Kegagalan snapshot tidak menggagalkan sinkron. */
export async function sync(choice?: SyncChoice): Promise<SyncResult> {
  const r = await syncCore(choice);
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

export async function listChanges(lang: "id" | "en" = "id"): Promise<PendingChange[]> {
  needRead();
  const q = encodeURIComponent(`name contains '${CHANGE_FILE_PREFIX}' and trashed=false and mimeType!='application/vnd.google-apps.folder'`);
  const list = await drive<{ files: { id: string; name: string }[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=30&fields=files(id,name)`);
  const done = new Set(await appliedIds());
  const data = await readFinanceRaw();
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
    const checks = checkOps(pf.ops, txs, { pids: posIds(data) });
    out.push({ fileId: f.id, name: f.name, id: pf.id, note: pf.note, createdAt: pf.createdAt, items: checks.map((c) => ({ index: c.index, text: c.op ? describeOp(c.op, txs, lang) : `#${c.index + 1}`, ...(c.error ? { error: c.error } : {}) })) });
  }
  return out;
}

/** Terapkan usulan yang DISETUJUI. Validasi diulang dari nol; data lokal dibackup ke Drive dulu. */
export async function applyChanges(approved: { fileId: string; indexes: number[] }[], dismiss: string[]): Promise<{ applied: number; sync: SyncResult | null; syncError?: string }> {
  needRead();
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
    for (const c of checkOps(pf.ops, txs, { pids })) if (pick.has(c.index) && c.op) ops.push(c.op);
    processed.push(a.fileId);
  }
  if (ops.length) {
    const bad = checkOps(ops, txs, { pids }).find((c) => c.error);
    if (bad) throw new Error(`Usulan bertabrakan: ${bad.error}`);
    await backupNow(); // pengaman: data lokal tersimpan di folder backup sebelum diubah
    const next = applyOps(txs, ops, { newId: () => crypto.randomUUID().slice(0, 12), now: () => new Date().toISOString() });
    await writeFinanceRaw({ ...data, transactions: next });
  }
  await markApplied(processed);
  if (!ops.length) return { applied: 0, sync: null };
  try { return { applied: ops.length, sync: await sync() }; } catch (e) { return { applied: ops.length, sync: null, syncError: e instanceof Error ? e.message : String(e) }; }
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
  await drive(url, { method: existing ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body });
}

export async function setSnapshot(on: boolean): Promise<void> {
  const s = await load();
  if (!s) throw new Error("Belum terhubung ke Google Drive.");
  if (on) needRead();
  await save({ ...s, snapshot: on });
  if (on) await snapshotNow();
}
