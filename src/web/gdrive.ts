import { BRAND } from "@/lib/brand";
import { backupZip } from "./api";
import { kv } from "./idb";

// Backup Google Drive versi WEB: login lewat Google Identity Services (token OAuth di browser, tanpa Client secret),
// unggah .zip ke folder "Monetea Backup" di Drive pengguna (scope drive.file: hanya berkas buatan app ini).
// Token hanya hidup ±1 jam dan ada di memori saja; Client ID, email, dan waktu backup terakhir disimpan di IndexedDB.
/* eslint-disable @typescript-eslint/no-explicit-any */
const SCOPE = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email";
const FOLDER = `${BRAND} Backup`;
const KEEP = 14;

// Client ID web bawaan (bukan rahasia): diisi saat build lewat VITE_GOOGLE_CLIENT_ID. Bila ada, pengguna tidak perlu mengisi apa pun.
const BUILTIN = ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? "").trim();
type Saved = { clientId: string; email?: string; lastBackupAt?: string };
let token: { value: string; exp: number } | null = null;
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
  return { hasClient: !!(BUILTIN || s?.clientId), builtin: !!BUILTIN, connected: valid(), email: s?.email ?? "", lastBackupAt: s?.lastBackupAt ?? "", clientId: s?.clientId ?? "" };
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
  const tok = await new Promise<{ access_token: string; expires_in: number }>((resolve, reject) => {
    const c = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: s.clientId, scope: SCOPE,
      callback: (r: any) => (r.error ? reject(new Error(`Google menolak: ${r.error_description ?? r.error}`)) : resolve(r)),
      error_callback: (e: any) => reject(new Error(e?.type === "popup_closed" ? "Jendela login ditutup sebelum selesai." : e?.type === "popup_failed_to_open" ? "Jendela login diblokir browser. Izinkan pop-up untuk situs ini." : `Login gagal: ${e?.type ?? "tidak diketahui"}`)),
    });
    c.requestAccessToken({ prompt: s.email ? "" : "consent" });
  });
  token = { value: tok.access_token, exp: Date.now() + tok.expires_in * 1000 };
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

async function folderId(): Promise<string> {
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${FOLDER}' and trashed=false`);
  const found = await drive<{ files: { id: string }[] }>(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`);
  if (found.files[0]) return found.files[0].id;
  return (await drive<{ id: string }>("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: FOLDER, mimeType: "application/vnd.google-apps.folder" }),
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

/** Router /api/gdrive/* untuk versi web (dipanggil dari boot.ts). */
export async function gdriveRoute(p: string, method: string, body: any): Promise<unknown> {
  if (p === "/gdrive/status" && method === "GET") return { ok: true, ...(await status()) };
  if (p === "/gdrive/config" && method === "POST") { if (!BUILTIN) await saveClient(body?.clientId); return { ok: true }; }
  if (p === "/gdrive/connect" && method === "POST") { await connect(); return { ok: true, url: "" }; }
  if (p === "/gdrive/backup" && method === "POST") return { ok: true, name: await backupNow() };
  if (p === "/gdrive/disconnect" && method === "POST") { await disconnect(); return { ok: true }; }
  return { ok: false, message: "Endpoint tidak ditemukan." };
}
