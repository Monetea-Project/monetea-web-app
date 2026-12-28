// Uji sinkronisasi folder Google Drive (server/gdrive.ts) dengan Drive PALSU di memori. Tidak menyentuh Drive sungguhan.
// Jalankan: npm run test:gdrive
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gdriveAuthUrl, gdriveCallback, gdriveDisconnect, gdriveStatus, gdriveApplyChanges, gdriveBackupDelete, gdriveBackupNow, gdriveBackupRestore, gdriveBackups, gdriveCompare, gdrivePullPreview, gdriveSync, gdriveSyncStatus, gdriveTest, gdriveRemoteVaults, gdriveImportRemote } from "../server/gdrive.ts";
import { createVault, readGDrive, vaultDir as realVaultDir, vaultState, writeGDrive } from "../server/vault.ts";
import { runConnTest } from "../src/lib/drive-checks.ts";
import { explainDriveError, networkError } from "../src/lib/drive-error.ts";
import { driveFix } from "../src/lib/drive-fix.ts";
import { CHANGED_MEANWHILE } from "../src/lib/sync.ts";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  → ${detail}`}`);
};

// ── Drive palsu ──
type F = { id: string; name: string; mimeType: string; parents: string[]; content: Buffer; appProperties?: Record<string, string>; modifiedTime: string; trashed: boolean; createdTime?: string; foreign?: boolean };
const files = new Map<string, F>();
let seq = 0;
let revoked = 0;
const FOLDER = "application/vnd.google-apps.folder";
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
// foreign = berkas buatan Client ID lain: boleh dibaca, tidak boleh ditimpa (seperti drive.file sungguhan)
const meta = (f: F) => ({ id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents, modifiedTime: f.modifiedTime, createdTime: f.createdTime ?? f.modifiedTime, size: String(f.content.length), appProperties: f.appProperties, trashed: f.trashed, capabilities: { canEdit: !f.foreign, canAddChildren: !f.foreign } });

function parseMultipart(body: Buffer, contentType: string): { meta: Record<string, unknown>; content: Buffer } {
  const boundary = /boundary=(.+)$/.exec(contentType)![1];
  const sep = Buffer.from(`--${boundary}`);
  const parts: Buffer[] = [];
  let pos = body.indexOf(sep);
  while (pos >= 0) {
    const next = body.indexOf(sep, pos + sep.length);
    if (next < 0) break;
    parts.push(body.subarray(pos + sep.length, next));
    pos = next;
  }
  const inner = (p: Buffer) => { const h = p.indexOf("\r\n\r\n"); return p.subarray(h + 4, p.length - 2); }; // buang header & \r\n penutup
  return { meta: JSON.parse(inner(parts[0]).toString()) as Record<string, unknown>, content: Buffer.from(inner(parts[1])) };
}

function listFiles(q: string): F[] {
  const parent = /'([^']+)' in parents/.exec(q)?.[1];
  const name = /name='((?:[^'\\]|\\.)*)'/.exec(q)?.[1]?.replace(/\\(.)/g, "$1");
  const contains = /name contains '([^']+)'/.exec(q)?.[1];
  const mime = /mimeType='([^']+)'/.exec(q)?.[1];
  return [...files.values()].filter((f) => !f.trashed && (!parent || f.parents.includes(parent)) && (name === undefined || f.name === name) && (!contains || f.name.includes(contains)) && (!mime || f.mimeType === mime));
}

globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = new URL(String(input));
  const method = (init.method ?? "GET").toUpperCase();
  if (url.pathname === "/revoke") revoked++;
  if (url.host === "oauth2.googleapis.com") return json(url.pathname === "/token" ? { access_token: "tok", refresh_token: "ref-builtin", scope: "https://www.googleapis.com/auth/drive.file" } : { access_token: "tok" });
  const headers = (init.headers ?? {}) as Record<string, string>;
  const up = /^\/upload\/drive\/v3\/files(?:\/([^/]+))?$/.exec(url.pathname);
  if (up) {
    const { meta: m, content } = parseMultipart(Buffer.from(init.body as Buffer), headers["Content-Type"]);
    const id = up[1];
    if (id) {
      const f = files.get(id);
      if (!f) return json({ error: { message: "not found" } }, 404);
      if (f.foreign) return json({ error: { code: 403, message: `The user has not granted the app 123 write access to the file ${f.id}.`, errors: [{ reason: "appNotAuthorizedToFile" }] } }, 403);
      f.content = content;
      if (m.appProperties) f.appProperties = m.appProperties as Record<string, string>;
      f.modifiedTime = new Date(Date.now() + ++seq).toISOString();
      return json(meta(f));
    }
    const f: F = { id: `f${++seq}`, name: String(m.name), mimeType: "application/octet-stream", parents: (m.parents as string[]) ?? [], content, appProperties: m.appProperties as Record<string, string> | undefined, modifiedTime: new Date(Date.now() + seq).toISOString(), trashed: false };
    files.set(f.id, f);
    return json(meta(f));
  }
  if (url.pathname === "/drive/v3/about") return json({ user: { emailAddress: "uji@contoh.id" }, storageQuota: { limit: String(15 * 1024 ** 3), usage: String(1024 ** 3) } });
  if (url.pathname === "/drive/v3/files" && method === "GET") return json({ files: listFiles(decodeURIComponent(url.searchParams.get("q") ?? "")).map(meta) });
  if (url.pathname === "/drive/v3/files" && method === "POST") {
    const b = JSON.parse(String(init.body)) as { name: string; mimeType: string; parents?: string[] };
    const f: F = { id: `f${++seq}`, name: b.name, mimeType: b.mimeType, parents: b.parents ?? [], content: Buffer.alloc(0), modifiedTime: new Date().toISOString(), trashed: false };
    files.set(f.id, f);
    return json({ id: f.id });
  }
  const one = /^\/drive\/v3\/files\/([^/]+)$/.exec(url.pathname);
  if (one) {
    const f = files.get(one[1]);
    if (!f) return json({ error: { message: "not found" } }, 404);
    if (method === "DELETE") { files.delete(f.id); return new Response(null, { status: 204 }); }
    if (url.searchParams.get("alt") === "media") return new Response(new Uint8Array(f.content));
    return json(meta(f));
  }
  return json({ error: { message: `tak dikenal: ${method} ${url.pathname}` } }, 400);
}) as typeof fetch;

// ── siapkan vault + konfigurasi sementara ──
const tmp = mkdtempSync(path.join(os.tmpdir(), "monetea-gdrive-"));
// PENGAMAN: semua jalur data diarahkan ke folder sementara SEBELUM menyentuh apa pun (jangan sampai vault demo/asli proyek ikut tertimpa).
process.env.MONETEA_CONFIG_DIR = path.join(tmp, "cfg");
process.env.KASBOOK_CONFIG_DIR = "";
process.env.FINANCE_DATA_DIR = path.join(tmp, "legacy-kosong");
delete process.env.GOOGLE_DESKTOP_CLIENT_ID;
delete process.env.GOOGLE_DESKTOP_CLIENT_SECRET;
mkdirSync(process.env.MONETEA_CONFIG_DIR, { recursive: true });
vaultState(); // jalankan boot() sekarang agar tidak membuka vault lain nanti
createVault(path.join(tmp, "vaults"), "Testing");
const vaultDir = () => {
  const d = realVaultDir();
  if (!path.resolve(d).startsWith(path.resolve(tmp))) { console.error(`DIBATALKAN: vault aktif di luar folder sementara (${d}).`); process.exit(2); }
  return d;
};
const fin = () => path.join(vaultDir(), "finance.json");
const tx = (n: number) => JSON.stringify({ transactions: Array.from({ length: n }, (_, i) => ({ id: `t${i}`, date: "2026-12-15", type: "out", category: "Makan", amount: 1000 * (i + 1), note: "" })), balances: [], budget: [], spelling: [], dues: [], goals: [] });
writeFileSync(fin(), tx(1));
writeGDrive({ clientId: "c", clientSecret: "s", refreshToken: "r", readScope: true });

const live = () => [...files.values()].filter((f) => !f.trashed);
const byName = (n: string) => live().filter((f) => f.name === n);
const driveFin = () => byName("finance.json")[0];
const driveTx = () => (JSON.parse(driveFin().content.toString()).transactions as unknown[]).length;
const localTx = () => (JSON.parse(readFileSync(fin(), "utf-8")).transactions as unknown[]).length;
const folders = () => live().filter((f) => f.mimeType === FOLDER).map((f) => f.name).sort();

// 1) unggah pertama
let r = await gdriveSync();
check("sinkron pertama: unggah", r.action === "uploaded", JSON.stringify(r));
check("struktur Monetea/Sync/Testing Sync (+ Backup tidak ikut)", JSON.stringify(folders()) === JSON.stringify(["Monetea", "Sync", "Testing Sync"]), folders().join(","));
const sync = byName("Sync")[0], vf = byName("Testing Sync")[0], root = byName("Monetea")[0];
check("Sync di dalam Monetea; folder vault di dalam Sync", sync.parents[0] === root.id && vf.parents[0] === sync.id);
check("finance.json ada di folder vault", driveFin()?.parents[0] === vf.id && driveTx() === 1);
check("kasbook.json (penanda lokal) TIDAK diunggah", byName("kasbook.json").length === 0);
check("finance.json membawa dataRev", !!driveFin().appProperties?.dataRev);

// 2) sinkron lagi tanpa perubahan
const idFin = driveFin().id, nFiles = live().length;
r = await gdriveSync();
check("tanpa perubahan: tidak ada aksi", r.action === "none", JSON.stringify(r));
check("tidak ada berkas/folder baru", live().length === nFiles);

// 3) ubah lokal → timpa di tempat
writeFileSync(fin(), tx(3));
r = await gdriveSync();
check("perubahan lokal: unggah", r.action === "uploaded", JSON.stringify(r));
check("finance.json ditimpa di tempat (id sama, tidak menumpuk)", driveFin().id === idFin && byName("finance.json").length === 1 && driveTx() === 3);
check("jumlah berkas tetap", live().length === nFiles);

// 4) Drive berubah (perangkat lain) → ambil
const rem = JSON.parse(tx(5));
driveFin().content = Buffer.from(JSON.stringify(rem));
driveFin().appProperties = { dataRev: "rev-perangkat-lain", device: "hp" };
const st = await gdriveSyncStatus();
check("status: remote berubah", st.state === "remote", st.state);
r = await gdriveSync();
check("Drive berubah: ambil", r.action === "downloaded" && localTx() === 5, JSON.stringify(r) + ` lokal=${localTx()}`);
check("backup lokal dibuat dulu di Monetea/Backup", byName("Backup").length === 1 && live().some((f) => f.name.includes("-backup-")));
r = await gdriveSync();
check("setelah pull: sinkron", r.action === "none", JSON.stringify(r));

// 5) konflik
writeFileSync(fin(), tx(6));
driveFin().content = Buffer.from(tx(9));
driveFin().appProperties = { dataRev: "rev-lain-lagi", device: "hp" };
r = await gdriveSync();
check("dua-duanya berubah: konflik, tidak ada yang berubah", r.action === "conflict" && localTx() === 6 && driveTx() === 9, JSON.stringify(r));
r = await gdriveSync("local");
check("pilih perangkat: Drive ditimpa", r.action === "uploaded" && driveTx() === 6, JSON.stringify(r));

// 6) Push / Pull paksa
writeFileSync(fin(), tx(2));
driveFin().content = Buffer.from(tx(8));
driveFin().appProperties = { dataRev: "rev-x", device: "hp" };
r = await gdriveSync(undefined, "push");
check("Push paksa menimpa Drive meski konflik", r.action === "uploaded" && driveTx() === 2, JSON.stringify(r));
driveFin().content = Buffer.from(tx(7));
driveFin().appProperties = { dataRev: "rev-y", device: "hp" };
writeFileSync(fin(), tx(4));
r = await gdriveSync(undefined, "pull");
check("Pull paksa mengambil Drive meski konflik", r.action === "downloaded" && localTx() === 7, JSON.stringify(r) + ` lokal=${localTx()}`);
r = await gdriveSync();
check("setelah Pull: sinkron", r.action === "none", JSON.stringify(r));

// 7) invoice ikut, dan tidak diunggah dua kali
mkdirSync(path.join(vaultDir(), "invoices"), { recursive: true });
writeFileSync(path.join(vaultDir(), "invoices", "20261215-nota.png"), Buffer.from([1, 2, 3, 4]));
writeFileSync(fin(), tx(8));
await gdriveSync();
check("invoice terunggah ke subfolder invoices", live().some((f) => f.name === "20261215-nota.png" && f.parents[0] === byName("invoices")[0]?.id));
writeFileSync(fin(), tx(9));
await gdriveSync();
check("invoice tidak diunggah ulang", byName("20261215-nota.png").length === 1);

// 8) Pull membawa invoice ke vault kosong-invoice
writeFileSync(path.join(vaultDir(), "invoices", "20261215-nota.png"), Buffer.from([9]));
r = await gdriveSync(undefined, "pull");
check("Pull mengembalikan isi invoice dari Drive", r.action === "downloaded" && readFileSync(path.join(vaultDir(), "invoices", "20261215-nota.png")).equals(Buffer.from([1, 2, 3, 4])));

// 8b) Pratinjau Pull (popup "terdapat perubahan data")
const localNow = readFileSync(fin(), "utf-8");
let pv = await gdrivePullPreview();
check("pratinjau: data sama → tidak ada perubahan", pv.exists && !!pv.diff && !pv.diff.added.length && !pv.diff.removed.length && !pv.diff.modified.length && !pv.diff.sections.length, JSON.stringify(pv));
driveFin().content = Buffer.from(tx(12));
pv = await gdrivePullPreview();
check("pratinjau: 3 transaksi baru di Drive", pv.diff?.added.length === 3 && !pv.diff.removed.length, JSON.stringify(pv.diff));
driveFin().content = Buffer.from(tx(7));
pv = await gdrivePullPreview();
check("pratinjau: 2 transaksi hilang dari Drive", pv.diff?.removed.length === 2 && !pv.diff.added.length, JSON.stringify(pv.diff));
const edited = JSON.parse(localNow) as { transactions: { amount: number }[]; goals: unknown[] };
edited.transactions[0].amount += 777;
edited.goals = [{ id: "g1" }];
driveFin().content = Buffer.from(JSON.stringify(edited));
pv = await gdrivePullPreview();
check("pratinjau: transaksi berubah + bagian lain (goals) terdeteksi", pv.diff?.modified.length === 1 && pv.diff.sections.includes("goals"), JSON.stringify(pv.diff));
check("pratinjau tidak mengubah data lokal", readFileSync(fin(), "utf-8") === localNow);
// pratinjau Push: arah dibalik (yang ada di lokal tapi belum di Drive = "terkirim")
driveFin().content = Buffer.from(tx(7));
const pushPv = await gdrivePullPreview("id", "push");
check("pratinjau Push: 2 transaksi lokal akan dikirim, tanpa memeriksa usulan Claude", pushPv.diff?.added.length === 2 && !pushPv.diff.removed.length && !pushPv.changes.length, JSON.stringify(pushPv.diff));
driveFin().content = Buffer.from(localNow);

// 8c) Usulan Claude ikut diperiksa saat Pull (satu popup: data Drive + usulan)
const syncDir = byName("Sync")[0];
const proposal = (name: string, ops: unknown[], vault = "Testing") => files.set(`p${++seq}`, { id: `p${seq}`, name, mimeType: "application/json", parents: [syncDir.id], content: Buffer.from(JSON.stringify({ app: "monetea", kind: "changes", version: 1, id: name, vault, createdAt: "2026-12-15T12:00:00Z", note: "uji", ops })), modifiedTime: new Date().toISOString(), trashed: false });
const before = localTx();
proposal("monetea-perubahan-20261215-1931.json", [
  { op: "addTx", tx: { date: "2026-12-15", type: "in", amount: 1000000, category: "Gaji", note: "" } },
  { op: "addTx", tx: { date: "2026-12-15", type: "out", amount: 500000, category: "Jajan", note: "beli mainan" } },
  { op: "deleteTx", id: "tidak-ada" },
]);
proposal("monetea-perubahan-vault-lain.json", [{ op: "addTx", tx: { date: "2026-12-15", type: "in", amount: 1, category: "X" } }], "Lain");
let pp = await gdrivePullPreview();
const items = pp.changes.flatMap((c) => c.items);
check("usulan Claude terbaca saat pratinjau Pull (2 sah, 1 ditolak)", pp.changes.length === 1 && items.filter((i) => !i.error).length === 2 && items.filter((i) => i.error).length === 1, JSON.stringify(pp.changes));
check("usulan untuk vault lain diabaikan", !pp.changes.some((c) => c.name.includes("vault-lain")));
check("pratinjau usulan tidak mengubah data lokal", localTx() === before);
const good = pp.changes.map((c) => ({ fileId: c.fileId, indexes: c.items.filter((i) => !i.error).map((i) => i.index) }));
const ap = await gdriveApplyChanges(good, []);
check("usulan sah diterapkan ke lokal", ap.applied === 2 && localTx() === before + 2, JSON.stringify(ap) + ` lokal=${localTx()}`);
check("hasil usulan langsung dikirim ke Drive", ap.sync?.action === "uploaded" && driveTx() === before + 2, JSON.stringify(ap.sync));
pp = await gdrivePullPreview();
check("berkas usulan yang sudah diproses tidak muncul lagi", pp.changes.length === 0, JSON.stringify(pp.changes));

// 9) folder dihapus di Drive → mulai dari nol, tanpa error
for (const f of files.values()) f.trashed = true;
writeFileSync(fin(), tx(3));
r = await gdriveSync();
check("folder Drive dihapus: unggah ulang dari nol", r.action === "uploaded" && driveTx() === 3, JSON.stringify(r));
check("folder lama yang dihapus tidak dipakai lagi", live().filter((f) => f.name === "Testing Sync").length === 1);

// 10) backup manual
const nm = await gdriveBackupNow();
check("backup manual masuk Monetea/Backup", live().some((f) => f.name === nm && f.parents[0] === byName("Backup")[0].id));

// 11) halaman Google Drive: perbandingan
writeFileSync(fin(), tx(4));
await gdriveSync(undefined, "push");
let cmp = await gdriveCompare();
check("perbandingan: setelah Push semua bagian sama", cmp.exists && cmp.same && cmp.sections.every((x) => x.same), JSON.stringify(cmp.sections));
writeFileSync(fin(), tx(6));
cmp = await gdriveCompare();
const txRow = cmp.sections.find((x) => x.key === "transactions")!;
check("perbandingan: 2 transaksi hanya di lokal → belum sesuai", !cmp.same && !txRow.same && txRow.local === 6 && txRow.remote === 4 && cmp.diff.removed.length === 2, JSON.stringify(txRow));
writeFileSync(path.join(vaultDir(), "settings.json"), JSON.stringify({ theme: "dark" }));
cmp = await gdriveCompare();
check("perbandingan: settings.json berbeda terdeteksi", cmp.sections.find((x) => x.key === "settings")?.same === false);
await gdriveSync(undefined, "push");
cmp = await gdriveCompare();
check("perbandingan: setelah Push lagi sesuai", cmp.same, JSON.stringify(cmp.sections.filter((x) => !x.same)));

// 12) riwayat backup per vault + pemangkasan per vault
const backupDir = byName("Backup")[0];
for (let i = 0; i < 3; i++) files.set(`ob${i}`, { id: `ob${i}`, name: `Lain-backup-2026010${i}-0000.zip`, mimeType: "application/zip", parents: [backupDir.id], content: Buffer.from("x"), appProperties: { vault: "Lain" }, modifiedTime: "2026-01-01T00:00:00Z", createdTime: "2026-01-01T00:00:00Z", trashed: false });
files.set("old1", { id: "old1", name: "Testing-backup-20250101-0000.zip", mimeType: "application/zip", parents: [backupDir.id], content: Buffer.from("x"), modifiedTime: "2025-01-01T00:00:00Z", createdTime: "2025-01-01T00:00:00Z", trashed: false });
let bl = await gdriveBackups();
check("riwayat: hanya backup vault ini (termasuk backup lama tanpa tanda), terbaru dulu", bl.length >= 2 && bl.every((b) => b.name.startsWith("Testing-")) && bl.some((b) => b.id === "old1") && bl[0].createdTime >= bl[bl.length - 1].createdTime, JSON.stringify(bl.map((b) => b.name)));
for (let i = 0; i < 15; i++) await gdriveBackupNow();
bl = await gdriveBackups();
check("pemangkasan: 14 backup per vault", bl.length === 14, String(bl.length));
check("pemangkasan tidak menghapus backup vault lain", ["ob0", "ob1", "ob2"].every((k) => files.has(k)));
check("backup baru ditandai vault & perangkat", bl.every((b) => b.id === "old1" || !!b.device) && live().filter((f) => f.appProperties?.vault === "Testing").length >= 14);

// 13) pulihkan & hapus
const snapshotTx = localTx();
const target = bl[bl.length - 1];
writeFileSync(fin(), tx(1));
const rs = await gdriveBackupRestore(target.id);
check("pulihkan: data kembali seperti saat backup", localTx() === snapshotTx && !!rs.safety, `lokal=${localTx()}`);
const del = (await gdriveBackups())[0];
await gdriveBackupDelete(del.id);
check("hapus backup: hilang dari riwayat", !(await gdriveBackups()).some((b) => b.id === del.id));
let threw = "";
try { await gdriveBackupDelete("ob0"); } catch (e) { threw = String(e); }
check("hapus backup vault lain ditolak", !!threw && files.has("ob0"), threw);

// 14) tes koneksi: berkas buatan Client ID lain terdeteksi sebelum Push
let checks = await gdriveTest();
check("tes koneksi: semua lulus pada folder milik aplikasi", checks.every((c) => c.status === "ok"), JSON.stringify(checks.map((c) => [c.id, c.status, c.detail])));
const vfNow = live().find((f) => f.name === "Testing Sync")!;
const settingsF = live().find((f) => f.name === "settings.json" && f.parents[0] === vfNow.id)!;
settingsF.foreign = true;
checks = await gdriveTest();
const w = checks.find((c) => c.id === "write");
check("tes koneksi: settings.json buatan Client ID lain → gagal + disebut namanya", w?.status === "fail" && w.detail.includes("settings.json"), JSON.stringify(w));
writeFileSync(fin(), tx(2));
let pushErr = "";
try { await gdriveSync(undefined, "push"); } catch (e) { pushErr = e instanceof Error ? e.message : String(e); }
check("Push ke berkas asing: pesan galat jelas (nama berkas + Client ID lain)", pushErr.includes("settings.json") && pushErr.includes("Client ID"), pushErr);
settingsF.foreign = false;

// 15) "Cara memperbaiki": setiap galat Drive yang dijelaskan punya langkah perbaikan
const envW = { web: true, builtin: true }, envD = { web: false, builtin: false };
const cases: [string, number, string][] = [
  ["Client ID lain", 403, "appNotAuthorizedToFile"], ["sesi", 401, "authError"], ["izin kurang", 403, "insufficientPermissions"],
  ["berkas milik lain", 403, "insufficientFilePermissions"], ["kuota", 403, "storageQuotaExceeded"], ["rate limit", 429, "rateLimitExceeded"],
  ["tidak ada", 404, "notFound"], ["API mati", 403, "accessNotConfigured"], ["server", 503, "backendError"],
];
const noFix = cases.filter(([, st, reason]) => !driveFix(explainDriveError(st, { error: { message: "x", errors: [{ reason }] } }, "menimpa berkas settings.json di Drive"), envD));
check("semua jenis galat Drive punya langkah perbaikan", !noFix.length, noFix.map((c) => c[0]).join(", "));
check("galat jaringan punya langkah perbaikan", !!driveFix(networkError("mengunggah"), envW));
check("OAuth client tidak dikenal → langkah Client ID (bukan sekadar masuk lagi)", driveFix("Sambungan Google Drive berakhir atau izinnya dicabut… (Google menolak: The OAuth client was not found.)", envD)?.title.includes("Client ID") === true);
check("sesi web berakhir → langkah 'Masuk dengan Google'", driveFix("Sesi Google berakhir (login Google di versi web berlaku sekitar 1 jam).", envW)?.steps.some((x) => x.includes("Masuk dengan Google")) === true);
const okDeps = { about: async () => ({ email: "a@b", usage: 0 }), folders: async () => ({ backup: true, sync: true, syncName: "X Sync" }), syncFiles: async () => [] };
let cc = await runConnTest({ ...okDeps, scopes: async () => ({ write: true, read: false, builtin: true }) });
check("web Client ID bawaan tanpa izin baca → info, bukan peringatan", cc.find((c) => c.id === "scope")?.status === "info", JSON.stringify(cc.find((c) => c.id === "scope")));
cc = await runConnTest({ ...okDeps, scopes: async () => ({ write: true, read: false }), syncFiles: async () => [{ name: "settings.json", canEdit: false }], about: async () => ({ email: "a@b", usage: 15 * 1024 ** 3, limit: 15 * 1024 ** 3 }) });
const unfixed = cc.filter((c) => (c.status === "fail" || c.status === "warn") && !driveFix(c.detail, envD));
check("setiap peringatan/gagal Tes koneksi punya tombol Cara memperbaiki", cc.some((c) => c.status === "fail") && !unfixed.length, unfixed.map((c) => c.id).join(", "));

// 15) halaman awal desktop: ambil vault dari Drive ke folder baru di komputer ini
await gdriveSync(undefined, "push");
const remotes = await gdriveRemoteVaults();
const tv = remotes.find((v) => v.name === "Testing");
check("daftar vault Drive: vault yang di-Push muncul", !!tv, JSON.stringify(remotes));
const pushedTx = driveTx();
const got = await gdriveImportRemote(tv!.folderId, "Testing", path.join(tmp, "laptop2"));
check("ambil vault: folder baru dibuat & dibuka", path.resolve(got.path) === path.resolve(path.join(tmp, "laptop2", "Testing")) && path.resolve(vaultDir()) === path.resolve(got.path), got.path);
check("ambil vault: isi transaksi sama dengan Drive", localTx() === pushedTx, `${localTx()} vs ${pushedTx}`);
check("ambil vault: langsung tertaut (sudah sinkron)", (await gdriveSyncStatus()).state === "synced");
let dupErr = "";
try { await gdriveImportRemote(tv!.folderId, "Testing", path.join(tmp, "laptop2")); } catch (e) { dupErr = e instanceof Error ? e.message : String(e); }
check("ambil vault ke folder yang sudah berisi → ditolak (tidak menimpa)", dupErr.includes("tidak kosong"), dupErr);

// 16) catatan yang disimpan SELAMA proses berjalan tidak boleh hilang
/** Jalankan `fn` dengan satu simpan lokal terselip tepat setelah unggahan pertama yang cocok. */
const during = async (match: (body: Buffer) => boolean, edit: () => void, fn: () => Promise<unknown>): Promise<string> => {
  const base = globalThis.fetch;
  let hit = false;
  globalThis.fetch = (async (u: RequestInfo | URL, i?: RequestInit) => {
    const res = await base(u, i);
    if (!hit && String(u).includes("/upload/") && match(Buffer.from(i!.body as Buffer))) { hit = true; edit(); }
    return res;
  }) as typeof fetch;
  try { await fn(); return hit ? "" : "TIDAK TERSELIP"; } catch (e) { return e instanceof Error ? e.message : String(e); } finally { globalThis.fetch = base; }
};
await gdriveSync(undefined, "push");
writeFileSync(fin(), tx(11));
let mid = await during((b) => b.includes('"t10"'), () => writeFileSync(fin(), tx(12)), () => gdriveSync());
check("disimpan saat Push: tetap terhitung belum terkirim", mid === "" && localTx() === 12 && (await gdriveSyncStatus()).state === "local", mid + (await gdriveSyncStatus()).state);
await gdriveSync();
check("Sinkronisasi berikutnya mengirimnya", driveTx() === 12 && (await gdriveSyncStatus()).state === "synced");
const finHere = () => live().find((f) => f.id === driveFin().id)!;
finHere().content = Buffer.from(tx(3));
finHere().appProperties = { dataRev: "rev-hp-baru", device: "hp" };
mid = await during(() => true, () => writeFileSync(fin(), tx(13)), () => gdriveSync());
check("disimpan saat Pull: Pull batal, catatan tetap ada", mid === CHANGED_MEANWHILE && localTx() === 13, `${mid} lokal=${localTx()}`);
check("setelah Pull batal: konflik, pengguna memilih", (await gdriveSyncStatus()).state === "conflict");
const bk = (await gdriveBackups())[0];
mid = await during(() => true, () => writeFileSync(fin(), tx(14)), () => gdriveBackupRestore(bk.id));
check("disimpan saat Pulihkan: batal, catatan tetap ada", mid === CHANGED_MEANWHILE && localTx() === 14, `${mid} lokal=${localTx()}`);

gdriveDisconnect();
await new Promise((r) => setTimeout(r)); // beri waktu bila ada permintaan yang tidak ditunggu
check("Putuskan: perangkat ini keluar, Client ID tetap ada", !gdriveStatus().connected && gdriveStatus().hasClient);
check("Putuskan: izin di Google tidak dicabut (perangkat lain tetap masuk)", revoked === 0);

// 17) Client ID & secret bawaan desktop (disuntikkan saat build / env)
process.env.GOOGLE_DESKTOP_CLIENT_ID = "builtin-desktop-id";
process.env.GOOGLE_DESKTOP_CLIENT_SECRET = "builtin-desktop-secret";
writeGDrive(null);
const stB = gdriveStatus();
check("bawaan desktop: hasClient & builtin aktif walau config kosong", stB.hasClient && stB.builtin && !stB.connected, JSON.stringify(stB));
const authUrl = gdriveAuthUrl("http://127.0.0.1:4110");
const authQ = new URL(authUrl).searchParams;
check("bawaan desktop: auth URL pakai Client ID bawaan tanpa drive.readonly", authQ.get("client_id") === "builtin-desktop-id" && (authQ.get("scope") ?? "").includes("drive.file") && !(authQ.get("scope") ?? "").includes("drive.readonly"), authUrl);
await gdriveCallback("code123", authQ.get("state") ?? "");
const savedB = readGDrive();
check("bawaan desktop: callback tersambung tanpa menulis clientSecret ke config.json", gdriveStatus().connected && !!savedB?.refreshToken && !savedB?.clientSecret && !savedB?.clientId, JSON.stringify(savedB));
gdriveDisconnect();
check("bawaan desktop: Putuskan tetap menyembunyikan form Client ID", !gdriveStatus().connected && gdriveStatus().hasClient && gdriveStatus().builtin);
delete process.env.GOOGLE_DESKTOP_CLIENT_ID;
delete process.env.GOOGLE_DESKTOP_CLIENT_SECRET;

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
