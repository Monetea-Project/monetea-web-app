import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { BRAND } from "../src/lib/brand.ts";
import { CHANGED_MEANWHILE, type SyncLink } from "../src/lib/sync.ts";

// ── VAULT ──
// Satu vault = satu FOLDER berisi semua data satu buku keuangan → backup cukup menyalin folder itu.
//   <vault>/kasbook.json   penanda vault (id, nama, versi, tanggal dibuat)
//   <vault>/finance.json   semua data keuangan (format sama seperti sebelumnya)
//   <vault>/settings.json  pengaturan milik vault (mis. saran kategori)
//   <vault>/backups/       salinan otomatis finance.json, satu per hari, 14 terakhir disimpan
// Konfigurasi APLIKASI (daftar vault terakhir, buka-otomatis) ada di luar vault: <config>/config.json.
//   config = env MONETEA_CONFIG_DIR, atau nama lama KASBOOK_CONFIG_DIR (Electron: folder userData = %APPDATA%\Finance)
//            · bawaan dev: <proyek>/.monetea (atau <proyek>/.kasbook bila folder lama itu yang sudah ada)
// MIGRASI: folder data lama (env FINANCE_DATA_DIR / <proyek>/data) yang berisi finance.json dijadikan vault pertama
// (hanya menambah kasbook.json; tidak ada berkas yang dipindah atau dihapus).

// KOMPATIBILITAS: nama berkas penanda SENGAJA tetap "kasbook.json" walau aplikasi sudah bernama Monetea.
// Semua vault buatan Kasbook berisi berkas ini, dan backup .zip lama juga menyimpannya. Mengganti namanya berarti
// vault lama tidak dikenali lagi (atau harus dimigrasi). Isinya (app, nama vault) boleh berubah; NAMA BERKASNYA JANGAN.
export const MARKER = "kasbook.json";
export const DATA = "finance.json";
export const SETTINGS = "settings.json";
const BACKUPS = "backups";
/** berkas invoice (struk/nota) yang diunggah dari form transaksi: <vault>/invoices/<nama> */
export const INVOICES = "invoices";
const KEEP_BACKUPS = 14;
const VERSION = 1;

export type VaultInfo = { id: string; name: string; path: string };
type Recent = { path: string; name: string; openedAt: string };
// renameNoticeSeen: sambutan "Kasbook sekarang bernama Monetea" sudah dilihat (atau tidak perlu: pemasangan baru)
// gdrive: sambungan Google Drive (server/gdrive.ts); disimpan di konfigurasi APLIKASI, bukan di vault, supaya token tidak ikut ter-zip
export type GDriveConfig = { clientId?: string; clientSecret?: string; refreshToken?: string; email?: string; name?: string; photo?: string; lastBackupAt?: string; sync?: Record<string, SyncLink>; readScope?: boolean; snapshot?: boolean; applied?: Record<string, string[]> };
type Config = { recent: Recent[]; autoOpenLast: boolean; migrated?: boolean; renameNoticeSeen?: boolean; gdrive?: GDriveConfig };

/** Folder konfigurasi aplikasi. Env baru MONETEA_CONFIG_DIR; nama lama KASBOOK_CONFIG_DIR tetap diterima (KOMPATIBILITAS).
 *  Mode dev tanpa env: <proyek>/.monetea, kecuali folder lama <proyek>/.kasbook sudah ada dan .monetea belum. */
export function configDir(): string {
  const env = process.env.MONETEA_CONFIG_DIR || process.env.KASBOOK_CONFIG_DIR;
  if (env) return env;
  const dev = path.join(process.cwd(), ".monetea");
  const devOld = path.join(process.cwd(), ".kasbook");
  return !existsSync(dev) && existsSync(devOld) ? devOld : dev;
}
const configFile = () => path.join(configDir(), "config.json");
const legacyDir = () => process.env.FINANCE_DATA_DIR ?? path.join(process.cwd(), "data");

function readConfig(): Config {
  try {
    const c = JSON.parse(readFileSync(configFile(), "utf-8"));
    return {
      recent: Array.isArray(c.recent) ? c.recent.filter((r: Recent) => r && typeof r.path === "string") : [],
      autoOpenLast: c.autoOpenLast !== false,
      migrated: !!c.migrated,
      ...(typeof c.renameNoticeSeen === "boolean" ? { renameNoticeSeen: c.renameNoticeSeen } : {}),
      ...(c.gdrive && typeof c.gdrive === "object" && (typeof c.gdrive.clientId === "string" || typeof c.gdrive.refreshToken === "string") ? { gdrive: c.gdrive as GDriveConfig } : {}),
    };
  } catch {
    return { recent: [], autoOpenLast: true };
  }
}
/** Tulis ke berkas sementara lalu ganti nama: listrik mati di tengah penulisan tidak meninggalkan berkas setengah jadi. */
export function writeSafe(file: string, text: string) {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, text, { flush: true });
  try { renameSync(tmp, file); } catch {
    // Windows menolak ganti nama bila berkas sedang dibuka program lain (antivirus, OneDrive) → tulis langsung
    writeFileSync(file, text);
    rmSync(tmp, { force: true });
  }
}
function writeConfig(c: Config) {
  mkdirSync(configDir(), { recursive: true });
  writeSafe(configFile(), JSON.stringify(c, null, 2) + "\n");
}

export const readGDrive = (): GDriveConfig | null => readConfig().gdrive ?? null;
export function writeGDrive(g: GDriveConfig | null) {
  const c = readConfig();
  if (g) c.gdrive = g; else delete c.gdrive;
  writeConfig(c);
}

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const cleanName = (s: unknown) => (typeof s === "string" ? s.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) : "");

function readMarker(dir: string): { id: string; name: string } | null {
  try {
    const m = JSON.parse(readFileSync(path.join(dir, MARKER), "utf-8"));
    return typeof m.id === "string" ? { id: m.id, name: typeof m.name === "string" && m.name ? m.name : path.basename(dir) } : null;
  } catch {
    return null;
  }
}
function writeMarker(dir: string, name: string) {
  const m = { app: BRAND, version: VERSION, id: newId(), name, createdAt: new Date().toISOString() };
  writeFileSync(path.join(dir, MARKER), JSON.stringify(m, null, 2) + "\n");
  return m;
}

/** Path absolut yang dirapikan; selain absolut ditolak (klien harus mengirim path lengkap). */
function absDir(p: unknown): string {
  if (typeof p !== "string" || !p.trim()) throw new Error("Lokasi folder kosong.");
  const s = p.trim();
  if (!path.isAbsolute(s)) throw new Error(`Tulis lokasi folder lengkap, mis. D:\\${BRAND}\\Pribadi.`);
  return path.resolve(s);
}

// ── vault aktif ──
let current: VaultInfo | null = null;
let started = false;

/** Dipanggil sekali saat server pertama melayani: migrasi data lama + buka otomatis vault terakhir. */
function boot() {
  if (started) return;
  started = true;
  // pemakai lama = config.json sudah ada (ditulis Kasbook) atau ada folder data lama yang dimigrasi → perlu sambutan rebrand
  let existingUser = existsSync(configFile());
  const c = readConfig();
  if (!c.migrated) {
    const old = legacyDir();
    if (existsSync(path.join(old, DATA))) {
      existingUser = true;
      const m = readMarker(old) ?? writeMarker(old, BRAND);
      if (!c.recent.some((r) => path.resolve(r.path) === path.resolve(old))) c.recent.unshift({ path: old, name: m.name, openedAt: new Date().toISOString() });
    }
    c.migrated = true;
    writeConfig(c);
  }
  if (!existingUser && c.renameNoticeSeen === undefined) {
    c.renameNoticeSeen = true; // pemasangan baru: tidak pernah memakai Kasbook
    writeConfig(c);
  }
  if (c.autoOpenLast && c.recent[0]) {
    try { openVault(c.recent[0].path); } catch { /* folder hilang → tampil di halaman utama */ }
  }
}

export function vaultState() {
  boot();
  const c = readConfig();
  return {
    current,
    autoOpenLast: c.autoOpenLast,
    renameNotice: c.renameNoticeSeen !== true,
    recent: c.recent.map((r) => ({ ...r, missing: !existsSync(path.join(r.path, MARKER)) })),
    defaultParent: path.join(os.homedir(), "Documents", BRAND),
    sep: path.sep,
  };
}

function remember(v: VaultInfo) {
  const c = readConfig();
  c.recent = [{ path: v.path, name: v.name, openedAt: new Date().toISOString() }, ...c.recent.filter((r) => path.resolve(r.path) !== path.resolve(v.path))].slice(0, 12);
  writeConfig(c);
}

export function openVault(p: unknown): VaultInfo {
  const dir = absDir(p);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error("Folder tidak ditemukan.");
  let m = readMarker(dir);
  if (!m) {
    // folder data lama (ada finance.json tanpa penanda) boleh dibuka → dijadikan vault
    if (!existsSync(path.join(dir, DATA))) throw new Error(`Folder ini belum berisi vault ${BRAND} (tidak ada kasbook.json maupun finance.json). Coba pilih folder vault-nya langsung.`);
    m = writeMarker(dir, path.basename(dir));
  }
  current = { id: m.id, name: m.name, path: dir };
  remember(current);
  return current;
}

export function createVault(parent: unknown, rawName: unknown): VaultInfo {
  const name = cleanName(rawName);
  if (!name) throw new Error("Nama vault kosong.");
  const dir = path.join(absDir(parent), name);
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error("Folder itu sudah ada dan tidak kosong. Pilih nama atau lokasi lain.");
  mkdirSync(dir, { recursive: true });
  writeMarker(dir, name);
  writeFileSync(path.join(dir, DATA), JSON.stringify({ transactions: [], balances: [], budget: [], spelling: [], dues: [], goals: [] }, null, 2) + "\n");
  return openVault(dir);
}

/** Daftar vault terakhir: entri folder `old` kini bernama/berlokasi `v`; sambungan sinkron Drive (berkunci lokasi) ikut pindah. */
function relocate(old: string, v: VaultInfo) {
  const c = readConfig();
  c.recent = c.recent.map((r) => (path.resolve(r.path) === path.resolve(old) ? { ...r, path: v.path, name: v.name } : r));
  const link = c.gdrive?.sync?.[old];
  if (link && old !== v.path) {
    c.gdrive!.sync![v.path] = link;
    delete c.gdrive!.sync![old];
  }
  writeConfig(c);
  current = v;
}

/** Ganti nama vault aktif. Nama FOLDER tetap: folder sinkron di Drive dikenali dari nama folder. */
export function renameVault(rawName: unknown): VaultInfo {
  const name = cleanName(rawName);
  if (!name) throw new Error("Nama vault kosong.");
  const dir = vaultDir(), marker = path.join(dir, MARKER);
  writeSafe(marker, JSON.stringify({ ...JSON.parse(readFileSync(marker, "utf-8")), name }, null, 2) + "\n");
  relocate(dir, { ...current!, name });
  return current!;
}

function copyChecked(from: string, to: string) {
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) { copyChecked(a, b); continue; }
    copyFileSync(a, b);
    if (!readFileSync(a).equals(readFileSync(b))) throw new Error(`Salinan ${e.name} tidak sama dengan aslinya. Vault tidak dipindah.`);
  }
}

/** Pindahkan folder vault aktif ke dalam `parent`. Beda drive: disalin, dicocokkan, baru folder lama dihapus.
 *  `leftover` = folder lama yang tidak bisa dihapus (isinya sudah aman di tempat baru). */
export function moveVault(parent: unknown): { current: VaultInfo; leftover?: string } {
  const from = vaultDir(), base = absDir(parent), to = path.join(base, path.basename(from));
  if (!path.basename(from)) throw new Error("Vault ini tepat di akar drive, jadi foldernya tidak bisa dipindah.");
  if (!existsSync(base) || !statSync(base).isDirectory()) throw new Error("Folder tujuan tidak ditemukan.");
  const rel = path.relative(from, to);
  if (!rel) throw new Error("Vault sudah ada di folder itu.");
  if (!path.isAbsolute(rel) && rel.split(path.sep)[0] !== "..") throw new Error("Folder tujuan ada di dalam vault ini sendiri. Pilih folder lain.");
  if (existsSync(to)) {
    if (!statSync(to).isDirectory() || readdirSync(to).length > 0) throw new Error(`Di folder tujuan sudah ada “${path.basename(from)}”. Pilih folder lain.`);
    rmdirSync(to); // kosong
  }
  let copied = false;
  try { renameSync(from, to); } catch {
    // beda drive, atau ada berkas yang sedang dibuka program lain
    try { copyChecked(from, to); } catch (e) { rmSync(to, { recursive: true, force: true }); throw e; }
    copied = true;
  }
  relocate(from, { ...current!, path: to });
  if (copied) try { rmSync(from, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch { /* dilaporkan di bawah */ }
  return { current: current!, ...(copied && existsSync(from) ? { leftover: from } : {}) };
}

export function closeVault() {
  current = null;
}

export function forgetVault(p: unknown) {
  const dir = absDir(p);
  const c = readConfig();
  c.recent = c.recent.filter((r) => path.resolve(r.path) !== dir);
  writeConfig(c);
}

/** Sambutan rebrand sudah dilihat → tidak muncul lagi. */
export function dismissRenameNotice() {
  const c = readConfig();
  c.renameNoticeSeen = true;
  writeConfig(c);
}

export function setAutoOpen(v: unknown) {
  const c = readConfig();
  c.autoOpenLast = v === true;
  writeConfig(c);
}

/** Folder vault aktif; tanpa vault → galat ber-kode supaya klien kembali ke halaman utama. */
export function vaultDir(): string {
  boot();
  if (!current) throw Object.assign(new Error("Belum ada vault yang dibuka."), { noVault: true });
  if (!existsSync(path.join(current.path, MARKER))) {
    current = null;
    throw Object.assign(new Error("Folder vault tidak ditemukan lagi (dipindah atau dihapus?)."), { noVault: true });
  }
  return current.path;
}

/** Salinan harian: sebelum penulisan pertama tiap hari, finance.json lama disalin ke backups/; simpan 14 terakhir. */
export function dailyBackup(dir: string) {
  const src = path.join(dir, DATA);
  if (!existsSync(src)) return;
  const bdir = path.join(dir, BACKUPS);
  const today = new Date().toISOString().slice(0, 10);
  const dest = path.join(bdir, `finance-${today}.json`);
  if (existsSync(dest)) return;
  mkdirSync(bdir, { recursive: true });
  copyFileSync(src, dest);
  const old = readdirSync(bdir).filter((f) => /^finance-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse().slice(KEEP_BACKUPS);
  for (const f of old) rmSync(path.join(bdir, f), { force: true });
}

// ── pengaturan milik vault ──
export function readVaultSettings(): Record<string, unknown> {
  try { return JSON.parse(readFileSync(path.join(vaultDir(), SETTINGS), "utf-8")); } catch (e) { if ((e as { noVault?: boolean }).noVault) throw e; return {}; }
}
export function writeVaultSettings(raw: unknown) {
  // GABUNG dengan pengaturan yang ada: tiap pemanggil hanya mengirim bagiannya (catPrefs dari saran kategori, debtMode dari Buku Kas, nickname dari Profil)
  const prev = readVaultSettings() as { catPrefs?: unknown; debtMode?: unknown; nickname?: unknown };
  const r = { ...prev, ...((raw ?? {}) as object) } as { catPrefs?: { hideDefaults?: unknown; hidden?: unknown }; debtMode?: unknown; nickname?: unknown };
  // nama panggilan untuk sapaan di Dasbor (Pengaturan → Profil); spasi dirapikan, maks 40 karakter, kosong = tidak disimpan
  const nickname = typeof r.nickname === "string" ? r.nickname.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  const hidden = Array.isArray(r.catPrefs?.hidden) ? r.catPrefs.hidden.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 60)).slice(0, 500) : [];
  const clean = {
    catPrefs: { hideDefaults: r.catPrefs?.hideDefaults === true, hidden },
    // cara hitung utang: "pay" (saat bayar, bawaan) · "buy" (saat belanja, cara lama)
    ...(r.debtMode === "pay" || r.debtMode === "buy" ? { debtMode: r.debtMode } : {}),
    ...(nickname ? { nickname } : {}),
  };
  writeSafe(path.join(vaultDir(), SETTINGS), JSON.stringify(clean, null, 2) + "\n");
  return clean;
}

// ── berkas invoice ──
/** jenis berkas yang diterima (gambar struk & PDF) → Content-Type saat dibuka */
export const INVOICE_MIME: Record<string, string> = {
  ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
};
const INVOICE_MAX = 10_000_000; // 10 MB per berkas
/** nama aman: hanya huruf/angka/._- , tanpa folder; ekstensi harus dikenal */
const safeInvoiceName = (n: string) => path.basename(n).replace(/[^\w.-]+/g, "_").replace(/^\.+/, "").slice(-80);

/** Simpan berkas invoice (base64) ke <vault>/invoices/ → nama berkas yang disimpan (unik). */
export function saveInvoice(base64: unknown, rawName: unknown): string {
  if (typeof base64 !== "string" || !base64) throw new Error("Berkas kosong.");
  const orig = safeInvoiceName(typeof rawName === "string" ? rawName : "") || "invoice";
  const ext = path.extname(orig).toLowerCase();
  if (!INVOICE_MIME[ext]) throw new Error("Jenis berkas tidak didukung (PDF, PNG, JPG, WEBP, GIF).");
  const buf = Buffer.from(base64, "base64");
  if (!buf.length) throw new Error("Berkas kosong.");
  if (buf.length > INVOICE_MAX) throw new Error("Berkas terlalu besar (maks. 10 MB).");
  const dir = path.join(vaultDir(), INVOICES);
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
  const base = path.basename(orig, path.extname(orig)).slice(0, 50);
  let name = `${stamp}-${base}${ext}`;
  for (let i = 2; existsSync(path.join(dir, name)); i++) name = `${stamp}-${base}-${i}${ext}`;
  writeFileSync(path.join(dir, name), buf);
  return name;
}

/** Jalur berkas invoice di vault aktif, atau null bila nama tidak sah / tidak ada. */
export function invoicePath(rawName: unknown): string | null {
  if (typeof rawName !== "string" || !rawName || safeInvoiceName(rawName) !== rawName) return null;
  if (!INVOICE_MIME[path.extname(rawName).toLowerCase()]) return null;
  const f = path.join(vaultDir(), INVOICES, rawName);
  return existsSync(f) && statSync(f).isFile() ? f : null;
}

// ── backup .zip & pulihkan ──
// KOMPATIBILITAS: backup buatan Kasbook berisi kasbook.json + finance.json (+ settings.json, invoices/). Pemulihan hanya
// mewajibkan finance.json dan selalu menulis penanda baru, jadi backup lama dan baru sama-sama bisa dipulihkan.
const ZIP_FILES = [MARKER, DATA, SETTINGS];

/** Awalan nama berkas backup vault aktif ("<nama>-backup-..."): dipakai riwayat backup untuk backup lama tanpa tanda vault. */
export const backupPrefix = (): string => cleanName(current?.name) || BRAND;

export async function backupZip(): Promise<{ name: string; buf: Buffer }> {
  const dir = vaultDir();
  const zip = new JSZip();
  for (const f of ZIP_FILES) if (existsSync(path.join(dir, f))) zip.file(f, readFileSync(path.join(dir, f)));
  // berkas invoice ikut dibackup (invoices/<nama>)
  const inv = path.join(dir, INVOICES);
  if (existsSync(inv)) for (const f of readdirSync(inv)) if (invoicePath(f)) zip.file(`${INVOICES}/${f}`, readFileSync(path.join(inv, f)));
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { name: `${cleanName(current?.name) || BRAND}-backup-${stamp}.zip`, buf };
}

export async function restoreZip(base64: unknown, parent: unknown, rawName: unknown): Promise<VaultInfo> {
  if (typeof base64 !== "string" || !base64) throw new Error("Berkas backup kosong.");
  const name = cleanName(rawName);
  if (!name) throw new Error("Nama vault kosong.");
  const zip = await JSZip.loadAsync(Buffer.from(base64, "base64"));
  const data = zip.file(DATA);
  if (!data) throw new Error(`Berkas ini bukan backup ${BRAND} atau Kasbook (tidak ada finance.json di dalamnya).`);
  const json = await data.async("string");
  try { JSON.parse(json); } catch { throw new Error("finance.json di dalam backup rusak."); }
  const dir = path.join(absDir(parent), name);
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error("Folder tujuan sudah ada dan tidak kosong. Pilih nama atau lokasi lain.");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, DATA), json);
  const settings = zip.file(SETTINGS);
  if (settings) writeFileSync(path.join(dir, SETTINGS), await settings.async("string"));
  // berkas invoice: hanya nama yang sah, langsung di invoices/ (tanpa sub-folder / "..")
  for (const e of Object.values(zip.files)) {
    const m = /^invoices\/([^/]+)$/.exec(e.name);
    if (e.dir || !m || safeInvoiceName(m[1]) !== m[1] || !INVOICE_MIME[path.extname(m[1]).toLowerCase()]) continue;
    mkdirSync(path.join(dir, INVOICES), { recursive: true });
    writeFileSync(path.join(dir, INVOICES, m[1]), await e.async("nodebuffer"));
  }
  writeMarker(dir, name); // id baru: hasil pulihan = vault tersendiri
  return openVault(dir);
}

/** Sidik jari finance.json vault aktif (pembanding sinkronisasi). Kosong bila berkas belum ada. */
export function dataRev(): string {
  const f = path.join(vaultDir(), DATA);
  return existsSync(f) ? createHash("sha1").update(readFileSync(f)).digest("hex") : "";
}

/** Timpa isi vault AKTIF dengan isi sebuah backup/sinkron .zip (penanda vault tidak diubah). Dipakai "Ambil dari Drive".
 *  `rev` = dataRev() saat proses dimulai: data lokal sudah berubah sejak itu → batal. */
export async function applyZipInPlace(buf: Buffer, rev: string): Promise<void> {
  const zip = await JSZip.loadAsync(buf);
  const data = zip.file(DATA);
  if (!data) throw new Error("Berkas dari Drive bukan data Monetea (tidak ada finance.json).");
  const json = await data.async("string");
  try { JSON.parse(json); } catch { throw new Error("finance.json dari Drive rusak. Data lokal tidak diubah."); }
  const dir = vaultDir();
  if (dataRev() !== rev) throw new Error(CHANGED_MEANWHILE);
  writeSafe(path.join(dir, DATA), json);
  const settings = zip.file(SETTINGS);
  if (settings) writeSafe(path.join(dir, SETTINGS), await settings.async("string"));
  for (const e of Object.values(zip.files)) {
    const m = /^invoices\/([^/]+)$/.exec(e.name);
    if (e.dir || !m || safeInvoiceName(m[1]) !== m[1] || !INVOICE_MIME[path.extname(m[1]).toLowerCase()]) continue;
    mkdirSync(path.join(dir, INVOICES), { recursive: true });
    writeFileSync(path.join(dir, INVOICES, m[1]), await e.async("nodebuffer"));
  }
}
