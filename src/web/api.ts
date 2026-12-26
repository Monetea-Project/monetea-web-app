import { exportFile } from "./export";
import JSZip from "jszip";
import { cleanFinance } from "../../server/finance-clean.ts";
import { BRAND } from "@/lib/brand";
import { CHANGED_MEANWHILE } from "@/lib/sync";
import { kv } from "./idb";
import { getMarket } from "./market";
import { getMarketHistory, getMarketWatch } from "./market-watch";
import { DEVICE_ROOT, deviceHandle, deviceRoot, deviceStoreAvailable, isDeviceKey, requestPersist } from "./idbfs";

// Versi WEB: pengganti server lokal (server/api.ts + server/vault.ts). Vault tetap sebuah FOLDER dengan isi yang sama
// (kasbook.json · finance.json · settings.json · backups/ · invoices/), dibaca & ditulis lewat File System Access API
// (Chrome/Edge/Opera). Folder yang dibuat di desktop bisa dibuka di web dan sebaliknya.
// "path" vault di web = nama folder yang dipilih (browser tidak memberi path lengkap); pegangannya disimpan di IndexedDB.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Dir = any; // FileSystemDirectoryHandle
const MARKER = "kasbook.json"; // nama berkas penanda sengaja sama dengan desktop (kompatibilitas vault lama)
const DATA = "finance.json";
const SETTINGS = "settings.json";
const BACKUPS = "backups";
const INVOICES = "invoices";
const KEEP_BACKUPS = 14;
const INVOICE_MAX = 10_000_000;
const INVOICE_MIME: Record<string, string> = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };

/** Pengait: dipanggil setelah data keuangan tersimpan (boot.ts memasang backup otomatis Google Drive). */
export const hooks = { saved: () => {} };

export const webSupported = typeof window !== "undefined" && "showDirectoryPicker" in window;
/** Tanpa File System Access API (HP): vault disimpan di cache browser (IndexedDB), Drive jadi penyimpanan utama. */
// Untuk uji di PC: buka alamat web dengan ?device=1 agar berperilaku seperti HP.
const deviceOnly = !webSupported || (typeof location !== "undefined" && new URLSearchParams(location.search).has("device"));
export const isDeviceVault = (key: string) => isDeviceKey(key);

type Recent = { path: string; name: string; openedAt: string };
type Config = { recent: Recent[]; autoOpenLast: boolean; renameNoticeSeen: boolean };
type VaultInfo = { id: string; name: string; path: string };

const fail = (message: string, noVault = false) => Object.assign(new Error(message), { noVault });
const cleanName = (s: unknown) => (typeof s === "string" ? s.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) : "");
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ── konfigurasi aplikasi ──
async function readConfig(): Promise<Config> {
  const c = await kv.get<Partial<Config>>("config");
  return { recent: Array.isArray(c?.recent) ? c!.recent : [], autoOpenLast: c?.autoOpenLast !== false, renameNoticeSeen: true };
}
const writeConfig = (c: Config) => kv.set("config", c);

// ── pegangan folder ──
const handles = new Map<string, Dir>();
async function getHandle(key: string): Promise<Dir | null> {
  if (isDeviceKey(key)) return deviceHandle(key);
  return handles.get(key) ?? (await kv.get<Dir>(`h:${key}`)) ?? null;
}
async function putHandle(key: string, h: Dir) {
  if (isDeviceKey(key)) return; // handle vault perangkat dibentuk dari kuncinya
  handles.set(key, h);
  await kv.set(`h:${key}`, h);
}
async function permit(h: Dir, ask: boolean): Promise<boolean> {
  const o = { mode: "readwrite" };
  if ((await h.queryPermission(o)) === "granted") return true;
  return ask && (await h.requestPermission(o)) === "granted";
}

/** Jendela pilih folder (jembatan `window.monetea.pickFolder`): mengembalikan "path" = nama folder (unik). */
export async function pickFolder(): Promise<string | null> {
  if (deviceOnly) return DEVICE_ROOT; // HP: tidak ada jendela pilih folder, lokasinya selalu "Perangkat ini"
  let h: Dir;
  try { h = await (window as any).showDirectoryPicker({ mode: "readwrite" }); } catch { return null; }
  for (let i = 1; ; i++) {
    const key = i === 1 ? h.name : `${h.name} (${i})`;
    const old = await getHandle(key);
    if (!old || (await old.isSameEntry(h))) { await putHandle(key, h); return key; }
  }
}

/** Versi web tidak bisa membuka Explorer/Finder, jadi yang dibuka jendela berkas browser yang langsung berada di folder itu. Pilihannya diabaikan. */
export async function revealFolder(key: string): Promise<void> {
  const h = await getHandle(key);
  if (h) await (window as any).showOpenFilePicker({ startIn: h }).catch(() => {});
}

// ── berkas ──
async function subdir(root: Dir, name: string, create = false): Promise<Dir | null> {
  try { return await root.getDirectoryHandle(name, { create }); } catch { return null; }
}
async function readFile(dir: Dir, name: string): Promise<File | null> {
  try { return await (await dir.getFileHandle(name)).getFile(); } catch { return null; }
}
const readText = async (dir: Dir, name: string) => (await readFile(dir, name))?.text() ?? null;
async function writeFile(dir: Dir, name: string, data: string | Blob | Uint8Array) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(data);
  await w.close();
}
async function names(dir: Dir): Promise<string[]> {
  const out: string[] = [];
  for await (const [n, e] of dir.entries()) if (e.kind === "file") out.push(n);
  return out;
}
async function isEmpty(dir: Dir) {
  for await (const _ of dir.keys()) return false; // eslint-disable-line @typescript-eslint/no-unused-vars
  return true;
}
const sha1 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function readMarker(dir: Dir): Promise<{ id: string; name: string } | null> {
  try {
    const m = JSON.parse((await readText(dir, MARKER)) ?? "");
    return typeof m.id === "string" ? { id: m.id, name: typeof m.name === "string" && m.name ? m.name : dir.name } : null;
  } catch { return null; }
}
async function writeMarker(dir: Dir, name: string) {
  const m = { app: BRAND, version: 1, id: newId(), name, createdAt: new Date().toISOString() };
  await writeFile(dir, MARKER, JSON.stringify(m, null, 2) + "\n");
  return m;
}

// ── vault aktif ──
let current: (VaultInfo & { dir: Dir }) | null = null;
let boot: Promise<void> | null = null;
const vault = (): Dir => { if (!current) throw fail("Belum ada vault yang dibuka.", true); return current.dir; };

async function remember(v: VaultInfo) {
  const c = await readConfig();
  c.recent = [{ path: v.path, name: v.name, openedAt: new Date().toISOString() }, ...c.recent.filter((r) => r.path !== v.path)].slice(0, 12);
  await writeConfig(c);
}

async function openVault(path: unknown, ask = true): Promise<VaultInfo> {
  if (path === DEVICE_ROOT) throw fail("“Perangkat ini” adalah tempat penyimpanan, bukan vault. Pilih vault yang tersimpan di perangkat ini dari daftar Terakhir, atau buat/ambil dari Drive.");
  const h = typeof path === "string" ? await getHandle(path) : null;
  if (!h) throw fail("Folder tidak ditemukan. Pilih folder vault lagi lewat tombol Telusuri/Buka.");
  if (!(await permit(h, ask))) throw fail("Izin akses folder ditolak. Klik lagi dan pilih “Izinkan”.");
  let m = await readMarker(h);
  if (!m) {
    if (!(await readFile(h, DATA))) throw fail(`Folder ini belum berisi vault ${BRAND} (tidak ada kasbook.json maupun finance.json). Coba pilih folder vault-nya langsung.`);
    m = await writeMarker(h, h.name);
  }
  current = { id: m.id, name: m.name, path: path as string, dir: h };
  lock.reason = "";
  if (isDeviceKey(path as string)) void requestPersist();
  const info = { id: m.id, name: m.name, path: path as string };
  await remember(info);
  return info;
}

async function createVault(parent: unknown, rawName: unknown): Promise<VaultInfo> {
  const name = cleanName(rawName);
  if (!name) throw fail("Nama vault kosong.");
  const ph = typeof parent === "string" ? await getHandle(parent) : null;
  if (!ph) throw fail("Klik Telusuri dulu untuk memilih folder lokasi vault (versi web tidak bisa menerima path ketikan).");
  if (!(await permit(ph, true))) throw fail("Izin akses folder ditolak.");
  const dir = await ph.getDirectoryHandle(name, { create: true });
  if (!(await isEmpty(dir))) throw fail(isDeviceKey(String(parent)) ? `Vault “${name}” sudah ada di perangkat ini. Pilih nama lain, atau buka lewat “Ambil dari Google Drive”.` : "Folder itu sudah ada dan tidak kosong. Pilih nama atau lokasi lain.");
  await writeMarker(dir, name);
  await writeFile(dir, DATA, JSON.stringify({ transactions: [], balances: [], budget: [], spelling: [], dues: [], goals: [] }, null, 2) + "\n");
  const key = `${parent}/${name}`;
  await putHandle(key, dir);
  return openVault(key);
}

/** Entri daftar terakhir `old` kini bernama/berlokasi `v`; sambungan sinkron Drive (berkunci lokasi, src/web/gdrive.ts) ikut pindah. */
async function relocate(old: string, v: VaultInfo) {
  const c = await readConfig();
  c.recent = c.recent.map((r) => (r.path === old ? { ...r, path: v.path, name: v.name } : r));
  await writeConfig(c);
  const g = await kv.get<{ sync?: Record<string, unknown> }>("gdrive");
  if (g?.sync?.[old] && old !== v.path) {
    const { [old]: link, ...rest } = g.sync;
    await kv.set("gdrive", { ...g, sync: { ...rest, [v.path]: link } });
  }
}

/** Ganti nama vault aktif; nama foldernya tetap (server/vault.ts renameVault). */
const renameVault = (rawName: unknown) => exclusive(async () => {
  const name = cleanName(rawName);
  if (!name) throw fail("Nama vault kosong.");
  const dir = vault();
  await writeFile(dir, MARKER, JSON.stringify({ ...JSON.parse((await readText(dir, MARKER)) ?? "{}"), name }, null, 2) + "\n");
  current = { ...current!, name };
  const info = { id: current.id, name, path: current.path };
  await relocate(info.path, info);
  return info;
});

async function copyChecked(from: Dir, to: Dir) {
  for await (const [n, e] of from.entries()) {
    if (e.kind === "directory") { await copyChecked(e, await to.getDirectoryHandle(n, { create: true })); continue; }
    await writeFile(to, n, await e.getFile());
    const [a, b] = await Promise.all([e, await to.getFileHandle(n)].map(async (h: any) => new Uint8Array(await (await h.getFile()).arrayBuffer())));
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) throw fail(`Salinan ${n} tidak sama dengan aslinya. Vault tidak dipindah.`);
  }
}

/** Pindahkan folder vault aktif ke dalam `parent`: disalin, dicocokkan, baru folder lama dihapus (server/vault.ts moveVault). */
const moveVault = (parent: unknown) => exclusive(async () => {
  const from = vault(), old = current!.path, name = from.name;
  if (isDeviceKey(old)) throw fail("Vault ini tersimpan di dalam browser, jadi tidak punya folder untuk dipindah.");
  const ph = typeof parent === "string" && !isDeviceKey(parent) ? await getHandle(parent) : null;
  if (!ph) throw fail("Folder tujuan tidak ditemukan.");
  if (!(await permit(ph, true))) throw fail("Izin akses folder ditolak.");
  if (await from.resolve(ph)) throw fail("Folder tujuan ada di dalam vault ini sendiri. Pilih folder lain.");
  const to = await ph.getDirectoryHandle(name, { create: true });
  if (await to.isSameEntry(from)) throw fail("Vault sudah ada di folder itu.");
  if (!(await isEmpty(to))) throw fail(`Di folder tujuan sudah ada “${name}”. Pilih folder lain.`);
  try { await copyChecked(from, to); } catch (e) { await ph.removeEntry(name, { recursive: true }).catch(() => {}); throw e; }
  const info = { id: current!.id, name: current!.name, path: `${parent}/${name}` };
  await putHandle(info.path, to);
  await relocate(old, info);
  current = { ...info, dir: to };
  try { await from.remove({ recursive: true }); } catch { return { current: info, leftover: old }; } // browser lama tidak bisa menghapus folder yang dipilih
  handles.delete(old);
  await kv.del(`h:${old}`);
  return { current: info };
});

/** Vault yang tersimpan di cache perangkat (folder berisi finance.json/kasbook.json di bawah "Perangkat ini"), walau entrinya sudah hilang dari daftar terakhir. */
async function deviceVaults(): Promise<{ path: string; name: string }[]> {
  if (!deviceStoreAvailable()) return [];
  const out: { path: string; name: string }[] = [];
  try {
    for await (const [n, e] of deviceRoot().entries()) {
      if (e.kind !== "directory") continue;
      const d = e as unknown as Dir;
      if ((await readFile(d, DATA)) || (await readFile(d, MARKER))) out.push({ path: `${DEVICE_ROOT}/${n}`, name: (await readMarker(d))?.name ?? n });
    }
  } catch { /* cache tak terbaca → daftar terakhir saja */ }
  return out;
}

/** Buka vault terakhir, sekali per muat halaman. Semua panggilan API menunggunya: tanpa itu, muat ulang di Dasbor meminta
 *  data sebelum vault terbuka dan pengguna terlempar ke halaman awal. */
export const autoOpen = () => (boot ??= (async () => {
  const c = await readConfig();
  // buka otomatis hanya bila izin folder masih berlaku (tanpa jendela izin; yang belum → klik di daftar terakhir)
  // ?home=1 / ?device=1 di alamat: lewati buka-otomatis supaya selalu berhenti di halaman awal (memudahkan memilih vault saat uji)
  const skip = typeof location !== "undefined" && ["home", "device"].some((k) => new URLSearchParams(location.search).has(k));
  const h = c.autoOpenLast && !skip && c.recent[0] ? await getHandle(c.recent[0].path) : null;
  if (h && (await permit(h, false))) await openVault(c.recent[0].path, false);
})().catch(() => {}));

async function state() {
  const c = await readConfig();
  return {
    current: current ? { id: current.id, name: current.name, path: current.path } : null,
    autoOpenLast: c.autoOpenLast, renameNotice: false,
    // HP: vault di cache perangkat yang tak ada di daftar terakhir ikut ditampilkan (supaya tetap bisa dibuka)
    recent: [
      ...c.recent.map((r) => ({ ...r, missing: false })),
      ...(deviceOnly ? (await deviceVaults()).filter((v) => !c.recent.some((r) => r.path === v.path)).map((v) => ({ ...v, openedAt: "", missing: false })) : []),
    ],
    defaultParent: deviceOnly ? DEVICE_ROOT : "", sep: "/",
  };
}

// ── data keuangan ──
async function dailyBackup(dir: Dir) {
  const src = await readFile(dir, DATA);
  if (!src) return;
  const b = await subdir(dir, BACKUPS, true);
  const dest = `finance-${new Date().toISOString().slice(0, 10)}.json`;
  if (!b || (await readFile(b, dest))) return;
  await writeFile(b, dest, await src.text());
  const old = (await names(b)).filter((f) => /^finance-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse().slice(KEEP_BACKUPS);
  for (const f of old) await b.removeEntry(f).catch(() => {});
}

async function getFinance() {
  const text = (await readText(vault(), DATA)) ?? "";
  return { ...(text ? JSON.parse(text) : { transactions: [] }), rev: text ? await sha1(text) : "" };
}
/** Dikunci bila Drive punya data lebih baru (vault perangkat): edit ditolak sampai Pull. Diatur oleh src/web/gdrive.ts. */
export const lock = { reason: "" };
export const currentIsDevice = () => !!current && isDeviceKey(current.path);

/** Periksa-lalu-tulis finance.json satu per satu, juga antar-tab. */
const exclusive = <T,>(fn: () => Promise<T>): Promise<T> => navigator.locks.request("monetea-finance", fn) as Promise<T>;

const putFinance = (raw: unknown) => exclusive(async () => {
  if (lock.reason && currentIsDevice()) return { ok: false, message: lock.reason };
  const dir = vault();
  const text = (await readText(dir, DATA)) ?? "";
  const base = (raw as { baseRev?: unknown } | null)?.baseRev;
  if (typeof base !== "string" || base !== (text ? await sha1(text) : "")) {
    return { ok: false, stale: true, message: "Berkas keuangan sudah berubah sejak halaman ini dimuat. Muat ulang halaman supaya data terbaru tidak tertimpa." };
  }
  await dailyBackup(dir);
  const out = JSON.stringify(cleanFinance(raw), null, 2) + "\n";
  await writeFile(dir, DATA, out);
  hooks.saved();
  return { ok: true, message: "Keuangan tersimpan.", rev: await sha1(out) };
});

// ── pengaturan vault ──
async function readSettings(): Promise<Record<string, unknown>> {
  const dir = vault();
  try { return JSON.parse((await readText(dir, SETTINGS)) ?? "{}"); } catch { return {}; }
}
async function writeSettings(raw: unknown) {
  const prev = (await readSettings()) as { catPrefs?: unknown; debtMode?: unknown; nickname?: unknown };
  const r = { ...prev, ...((raw ?? {}) as object) } as { catPrefs?: { hideDefaults?: unknown; hidden?: unknown }; debtMode?: unknown; nickname?: unknown };
  const nickname = typeof r.nickname === "string" ? r.nickname.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  const hidden = Array.isArray(r.catPrefs?.hidden) ? r.catPrefs.hidden.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 60)).slice(0, 500) : [];
  const clean = {
    catPrefs: { hideDefaults: r.catPrefs?.hideDefaults === true, hidden },
    ...(r.debtMode === "pay" || r.debtMode === "buy" ? { debtMode: r.debtMode } : {}),
    ...(nickname ? { nickname } : {}),
  };
  await writeFile(vault(), SETTINGS, JSON.stringify(clean, null, 2) + "\n");
  return clean;
}

// ── invoice ──
const safeInvoiceName = (n: string) => (n.split(/[\\/]/).pop() ?? "").replace(/[^\w.-]+/g, "_").replace(/^\.+/, "").slice(-80);
const extOf = (n: string) => { const i = n.lastIndexOf("."); return i < 0 ? "" : n.slice(i).toLowerCase(); };

async function saveInvoice(base64: unknown, rawName: unknown): Promise<string> {
  if (typeof base64 !== "string" || !base64) throw fail("Berkas kosong.");
  const orig = safeInvoiceName(typeof rawName === "string" ? rawName : "") || "invoice";
  const ext = extOf(orig);
  if (!INVOICE_MIME[ext]) throw fail("Jenis berkas tidak didukung (PDF, PNG, JPG, WEBP, GIF).");
  const bin = atob(base64);
  const buf = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  if (!buf.length) throw fail("Berkas kosong.");
  if (buf.length > INVOICE_MAX) throw fail("Berkas terlalu besar (maks. 10 MB).");
  const dir = (await subdir(vault(), INVOICES, true))!;
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
  const base = orig.slice(0, orig.length - ext.length).slice(0, 50);
  let name = `${stamp}-${base}${ext}`;
  for (let i = 2; await readFile(dir, name); i++) name = `${stamp}-${base}-${i}${ext}`;
  await writeFile(dir, name, buf);
  return name;
}

// ── backup .zip & pulihkan ──
export async function backupZip(): Promise<{ name: string; blob: Blob }> {
  const dir = vault();
  const zip = new JSZip();
  for (const f of [MARKER, DATA, SETTINGS]) { const file = await readFile(dir, f); if (file) zip.file(f, await file.arrayBuffer()); }
  const inv = await subdir(dir, INVOICES);
  if (inv) for (const f of await names(inv)) if (safeInvoiceName(f) === f && INVOICE_MIME[extOf(f)]) zip.file(`${INVOICES}/${f}`, await (await readFile(inv, f))!.arrayBuffer());
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  return { name: `${cleanName(current?.name) || BRAND}-backup-${stamp}.zip`, blob: await zip.generateAsync({ type: "blob", compression: "DEFLATE" }) };
}

// ── sinkronisasi (dipakai src/web/gdrive.ts) ──
/** Data keuangan vault aktif apa adanya (untuk usulan perubahan). */
export async function readFinanceRaw(): Promise<Record<string, unknown>> {
  try { return JSON.parse((await readText(vault(), DATA)) ?? "") as Record<string, unknown>; } catch { return { transactions: [] }; }
}
/** Tulis data keuangan (dirapikan cleanFinance) setelah pengguna menyetujui usulan. `rev` = dataRev() saat data dibaca: sudah berubah sejak itu → batal. */
export const writeFinanceRaw = (data: unknown, rev: string): Promise<void> => exclusive(async () => {
  const dir = vault();
  if ((await dataRev()) !== rev) throw fail(CHANGED_MEANWHILE);
  await dailyBackup(dir);
  await writeFile(dir, DATA, JSON.stringify(cleanFinance(data), null, 2) + "\n");
});
export const currentVaultKey = () => current?.path ?? "";
/** Nama untuk Drive = nama folder (sama dengan versi desktop), jadi ganti nama vault tidak memutus sinkron dan riwayat backup. */
export const currentVaultName = (): string => current?.dir.name ?? "";
/** Awalan nama backup vault aktif ("<nama>-backup-…"), untuk mengenali backup lama tanpa tanda vault. */
export const backupPrefix = () => cleanName(current?.name) || BRAND;
/** settings.json vault aktif apa adanya (null bila tidak ada / rusak), untuk perbandingan dengan Drive. */
export async function readSettingsRaw(): Promise<unknown> {
  try { const t = await readText(vault(), SETTINGS); return t ? JSON.parse(t) : null; } catch { return null; }
}
/** Nama berkas invoice di vault aktif. */
export async function invoiceNames(): Promise<string[]> {
  const inv = await subdir(vault(), INVOICES);
  return inv ? names(inv) : [];
}

/** Sidik jari finance.json vault aktif (pembanding sinkronisasi). Kosong bila berkas belum ada. */
export async function dataRev(): Promise<string> {
  const f = await readFile(vault(), DATA);
  if (!f) return "";
  const h = await crypto.subtle.digest("SHA-1", await f.arrayBuffer());
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Timpa isi vault AKTIF dengan isi sebuah .zip (penanda vault tidak diubah). `rev` = dataRev() saat proses dimulai: sudah berubah sejak itu → batal. */
export async function applyZipInPlace(buf: ArrayBuffer, rev: string): Promise<void> {
  const zip = await JSZip.loadAsync(buf);
  const data = zip.file(DATA);
  if (!data) throw fail("Berkas dari Drive bukan data Monetea (tidak ada finance.json).");
  const json = await data.async("string");
  try { JSON.parse(json); } catch { throw fail("finance.json dari Drive rusak. Data lokal tidak diubah."); }
  const dir = vault();
  await exclusive(async () => {
    if ((await dataRev()) !== rev) throw fail(CHANGED_MEANWHILE);
    await writeFile(dir, DATA, json);
  });
  const settings = zip.file(SETTINGS);
  if (settings) await writeFile(dir, SETTINGS, await settings.async("string"));
  for (const e of Object.values(zip.files)) {
    const m = /^invoices\/([^/]+)$/.exec(e.name);
    if (e.dir || !m || safeInvoiceName(m[1]) !== m[1] || !INVOICE_MIME[extOf(m[1])]) continue;
    await writeFile((await subdir(dir, INVOICES, true))!, m[1], await e.async("uint8array"));
  }
}

async function restoreZip(base64: unknown, parent: unknown, rawName: unknown): Promise<VaultInfo> {
  if (typeof base64 !== "string" || !base64) throw fail("Berkas backup kosong.");
  return restoreFromZip(await JSZip.loadAsync(base64, { base64: true }), parent, rawName);
}

/** Vault di perangkat dengan nama ini sudah ada (mis. entrinya terhapus dari daftar)? Buka saja tanpa menimpa; kalau tidak ada → null. */
export async function openExistingDevice(rawName: string): Promise<VaultInfo | null> {
  const name = cleanName(rawName);
  if (!name) return null;
  try { await (await getHandle(DEVICE_ROOT))!.getDirectoryHandle(name); } catch { return null; }
  return openVault(`${DEVICE_ROOT}/${name}`);
}

/** Buat vault baru dari isi sebuah zip (dipakai pemulihan backup dan "Ambil dari Drive" di HP). */
export async function restoreZipBuffer(buf: ArrayBuffer, parent: string, rawName: string): Promise<VaultInfo> {
  return restoreFromZip(await JSZip.loadAsync(buf), parent, rawName);
}

async function restoreFromZip(zip: JSZip, parent: unknown, rawName: unknown): Promise<VaultInfo> {
  const name = cleanName(rawName);
  if (!name) throw fail("Nama vault kosong.");
  const data = zip.file(DATA);
  if (!data) throw fail(`Berkas ini bukan backup ${BRAND} atau Kasbook (tidak ada finance.json di dalamnya).`);
  const json = await data.async("string");
  try { JSON.parse(json); } catch { throw fail("finance.json di dalam backup rusak."); }
  const ph = typeof parent === "string" ? await getHandle(parent) : null;
  if (!ph) throw fail("Klik Telusuri dulu untuk memilih folder lokasi vault.");
  if (!(await permit(ph, true))) throw fail("Izin akses folder ditolak.");
  const dir = await ph.getDirectoryHandle(name, { create: true });
  if (!(await isEmpty(dir))) throw fail("Folder tujuan sudah ada dan tidak kosong. Pilih nama atau lokasi lain.");
  await writeFile(dir, DATA, json);
  const settings = zip.file(SETTINGS);
  if (settings) await writeFile(dir, SETTINGS, await settings.async("string"));
  for (const e of Object.values(zip.files)) {
    const m = /^invoices\/([^/]+)$/.exec(e.name);
    if (e.dir || !m || safeInvoiceName(m[1]) !== m[1] || !INVOICE_MIME[extOf(m[1])]) continue;
    await writeFile((await subdir(dir, INVOICES, true))!, m[1], await e.async("uint8array"));
  }
  await writeMarker(dir, name);
  const key = `${parent}/${name}`;
  await putHandle(key, dir);
  return openVault(key);
}

// ── router ──
const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const NA = (what: string) => json({ ok: false, message: `${what} belum tersedia di versi web.` });

/** Menjawab satu panggilan /api/... di browser (dipakai pemasang fetch di boot.ts). */
export async function webApi(p: string, method: string, body: any, query: URLSearchParams): Promise<Response> {
  try {
    if (!webSupported && !deviceStoreAvailable()) throw fail("Browser ini tidak mendukung penyimpanan lokal. Pakai Chrome, Edge, Safari, atau Firefox versi terbaru.");
    if (p === "/vault" && method === "GET") return json({ ok: true, ...(await state()) });
    if (p === "/vault/open" && method === "POST") return json({ ok: true, current: await openVault(body?.path) });
    if (p === "/vault/create" && method === "POST") return json({ ok: true, current: await createVault(body?.parent, body?.name) });
    if (p === "/vault/rename" && method === "POST") return json({ ok: true, current: await renameVault(body?.name) });
    if (p === "/vault/move" && method === "POST") return json({ ok: true, ...(await moveVault(body?.parent)) });
    if (p === "/vault/close" && method === "POST") { current = null; lock.reason = ""; return json({ ok: true }); }
    if (p === "/vault/forget" && method === "POST") {
      const c = await readConfig();
      c.recent = c.recent.filter((r) => r.path !== body?.path);
      await writeConfig(c);
      return json({ ok: true });
    }
    if (p === "/vault/rename-notice" && method === "POST") return json({ ok: true });
    if (p === "/vault/auto-open" && method === "POST") { const c = await readConfig(); c.autoOpenLast = body?.value === true; await writeConfig(c); return json({ ok: true }); }
    if (p === "/vault/settings" && method === "GET") return json({ ok: true, settings: await readSettings() });
    if (p === "/vault/settings" && method === "PUT") return json({ ok: true, settings: await writeSettings(body) });
    if (p === "/vault/restore" && method === "POST") return json({ ok: true, current: await restoreZip(body?.zip, body?.parent, body?.name) });
    if (p === "/vault/backup" && method === "GET") {
      const { name, blob } = await backupZip();
      return new Response(blob, { status: 200, headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } });
    }
    if (p === "/invoice" && method === "POST") return json({ ok: true, file: await saveInvoice(body?.data, body?.name) });
    if (p === "/invoice" && method === "GET") {
      const name = query.get("f") ?? "";
      const inv = await subdir(vault(), INVOICES);
      const f = safeInvoiceName(name) === name && INVOICE_MIME[extOf(name)] && inv ? await readFile(inv, name) : null;
      if (!f) return json({ ok: false, message: "Berkas tidak ditemukan." });
      return new Response(f, { status: 200, headers: { "Content-Type": INVOICE_MIME[extOf(name)] } });
    }
    if (p === "/finance" && method === "GET") return json(await getFinance());
    if (p === "/finance" && method === "PUT") return json(await putFinance(body));
    if (p === "/finance/export" && method === "POST") return new Response(await exportFile(body?.format === "pdf" ? "pdf" : "xlsx", body?.doc));
    if (p === "/market" && method === "GET") return json(await getMarket(query.has("refresh")));
    if (p === "/market/watch" && method === "GET") return json(await getMarketWatch(query.has("refresh")));
    if (p === "/market/history" && method === "GET") return json(await getMarketHistory(query.get("id") ?? "", query.get("range") ?? "12m"));
    if (p.startsWith("/market")) return NA("Data pasar");
    return new Response(JSON.stringify({ ok: false, message: "Endpoint tidak ditemukan." }), { status: 404, headers: { "Content-Type": "application/json" } });
  } catch (err) {
    return json({ ok: false, noVault: (err as { noVault?: boolean })?.noVault === true, message: err instanceof Error ? err.message : String(err) });
  }
}
