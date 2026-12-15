import { createHash, randomBytes } from "node:crypto";
import { BRAND } from "../src/lib/brand.ts";
import { backupZip, readGDrive, writeGDrive, type GDriveConfig } from "./vault.ts";

// Backup vault ke Google Drive pengguna. OAuth 2.0 "Desktop app" + PKCE, redirect loopback ke server lokal ini.
// Scope drive.file: aplikasi hanya bisa menyentuh berkas/folder buatannya sendiri. Token disimpan di config aplikasi.
const SCOPE = "https://www.googleapis.com/auth/drive.file openid email";
const FOLDER = `${BRAND} Backup`;
const KEEP = 14;
const b64u = (b: Buffer) => b.toString("base64url");

type Pending = { verifier: string; redirect: string; at: number };
const pending = new Map<string, Pending>(); // state → data login yang sedang berjalan (10 menit)

export function gdriveStatus() {
  const g = readGDrive();
  return { hasClient: !!g?.clientId && !!g?.clientSecret, connected: !!g?.refreshToken, email: g?.email ?? "", lastBackupAt: g?.lastBackupAt ?? "" };
}

export function gdriveSaveClient(clientId: unknown, clientSecret: unknown) {
  const id = typeof clientId === "string" ? clientId.trim() : "";
  const secret = typeof clientSecret === "string" ? clientSecret.trim() : "";
  if (!id || !secret) throw new Error("Client ID dan Client secret wajib diisi.");
  // ganti klien = sambungan lama tidak berlaku lagi
  writeGDrive({ clientId: id, clientSecret: secret });
}

export function gdriveAuthUrl(origin: string): string {
  const g = readGDrive();
  if (!g?.clientId) throw new Error("Isi Client ID dan Client secret dulu.");
  const now = Date.now();
  for (const [k, v] of pending) if (now - v.at > 600_000) pending.delete(k);
  const verifier = b64u(randomBytes(32));
  const state = b64u(randomBytes(16));
  const redirect = `${origin}/api/gdrive/callback`;
  pending.set(state, { verifier, redirect, at: now });
  const q = new URLSearchParams({
    client_id: g.clientId, redirect_uri: redirect, response_type: "code", scope: SCOPE, state,
    code_challenge: b64u(createHash("sha256").update(verifier).digest()), code_challenge_method: "S256",
    access_type: "offline", prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function tokenCall(params: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; id_token?: string }> {
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; id_token?: string; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google menolak: ${j.error_description ?? j.error ?? r.status}`);
  return j as { access_token: string; refresh_token?: string; id_token?: string };
}

export async function gdriveCallback(code: string, state: string) {
  const g = readGDrive();
  const p = pending.get(state);
  pending.delete(state);
  if (!g || !p || Date.now() - p.at > 600_000) throw new Error("Sesi login kedaluwarsa. Ulangi dari tombol Hubungkan.");
  const t = await tokenCall({ code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: p.redirect, grant_type: "authorization_code", code_verifier: p.verifier });
  if (!t.refresh_token) throw new Error("Google tidak memberi izin akses offline. Ulangi dan setujui semua izin.");
  let email = "";
  try { email = (JSON.parse(Buffer.from((t.id_token ?? "").split(".")[1] ?? "", "base64url").toString()) as { email?: string }).email ?? ""; } catch { /* email hanya tampilan */ }
  const next: GDriveConfig = { clientId: g.clientId, clientSecret: g.clientSecret, refreshToken: t.refresh_token, email };
  writeGDrive(next);
}

export async function gdriveDisconnect() {
  const g = readGDrive();
  if (g?.refreshToken) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(g.refreshToken)}`, { method: "POST" }).catch(() => {});
  if (g) writeGDrive({ clientId: g.clientId, clientSecret: g.clientSecret });
}

async function accessToken(g: GDriveConfig): Promise<string> {
  if (!g.refreshToken) throw new Error("Belum terhubung ke Google Drive.");
  try {
    return (await tokenCall({ client_id: g.clientId, client_secret: g.clientSecret, refresh_token: g.refreshToken, grant_type: "refresh_token" })).access_token;
  } catch (e) {
    throw new Error(`Sambungan Google Drive berakhir, hubungkan ulang. (${e instanceof Error ? e.message : e})`);
  }
}

async function drive<T>(tok: string, url: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${tok}`, ...(init.headers as Record<string, string> | undefined) } });
  if (!r.ok) {
    const j = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(`Google Drive: ${j?.error?.message ?? r.status}`);
  }
  return (r.status === 204 ? {} : await r.json()) as T;
}

async function folderId(tok: string): Promise<string> {
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${FOLDER}' and trashed=false`);
  const found = await drive<{ files: { id: string }[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`);
  if (found.files[0]) return found.files[0].id;
  const made = await drive<{ id: string }>(tok, "https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: FOLDER, mimeType: "application/vnd.google-apps.folder" }),
  });
  return made.id;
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
    const meta = JSON.stringify({ name, parents: [parent] });
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/zip\r\n\r\n`),
      buf,
      Buffer.from(`\r\n--${boundary}--`),
    ]);
    await drive(tok, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
      method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body,
    });
    // rapikan: hanya KEEP backup terbaru di folder ini
    const q = encodeURIComponent(`'${parent}' in parents and trashed=false`);
    const list = await drive<{ files: { id: string }[] }>(tok, `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=100&fields=files(id)`);
    for (const f of list.files.slice(KEEP)) await drive(tok, `https://www.googleapis.com/drive/v3/files/${f.id}`, { method: "DELETE" }).catch(() => {});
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
