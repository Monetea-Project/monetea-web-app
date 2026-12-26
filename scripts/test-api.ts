// Uji server lokal versi desktop (server/api.ts lewat electron/server.ts): asal permintaan, ukuran data, penulisan berkas.
// Memakai folder sementara. Jalankan: npm run test:api
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { startServer } from "../electron/server.ts";
import { createVault, moveVault, readGDrive, renameVault, vaultDir, vaultState, writeGDrive, writeSafe } from "../server/vault.ts";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  → ${detail}`}`);
};

const tmp = mkdtempSync(path.join(os.tmpdir(), "monetea-api-"));
process.env.MONETEA_CONFIG_DIR = path.join(tmp, "cfg");
process.env.KASBOOK_CONFIG_DIR = "";
process.env.FINANCE_DATA_DIR = path.join(tmp, "legacy-kosong");
vaultState();
createVault(path.join(tmp, "vaults"), "Uji");
if (!path.resolve(vaultDir()).startsWith(path.resolve(tmp))) { console.error("DIBATALKAN: vault aktif di luar folder sementara."); process.exit(2); }

const { port } = await startServer(path.join(tmp, "dist"));
// http.request, bukan fetch: fetch tidak mengizinkan header Host diganti
const call = (method: string, headers: Record<string, string>, body?: string) => new Promise<{ status: number; data: any }>((resolve) => {
  const req = http.request({ host: "127.0.0.1", port, path: "/api/finance", method, headers }, (res) => {
    let s = "";
    res.on("data", (d) => (s += d));
    res.on("end", () => resolve({ status: res.statusCode ?? 0, data: JSON.parse(s) }));
  });
  req.on("error", (e) => resolve({ status: 0, data: { message: e.message } }));
  req.end(body);
});

for (const host of [`127.0.0.1:${port}`, "localhost:4110"]) check(`Host ${host.split(":")[0]} diterima`, (await call("GET", { Host: host })).status === 200);
for (const host of [`situs-lain.example:${port}`, "127.0.0.1.situs-lain.example", "localhost.situs-lain.example:4110"]) {
  const r = await call("GET", { Host: host });
  check(`Host ${host} ditolak`, r.status === 403 && !r.data.transactions, JSON.stringify(r).slice(0, 120));
}

const rev = (await call("GET", {})).data.rev as string;
const transactions = Array.from({ length: 20_000 }, (_, i) => ({ id: `tx${i}`, date: "2026-12-15", type: "out", category: "Makan & minum", amount: 25000, note: "Makan siang di kantor", ts: "2026-12-15T05:00:00.000Z" }));
const saved = await call("PUT", { "Content-Type": "application/json" }, JSON.stringify({ transactions, baseRev: rev }));
check("20.000 transaksi tersimpan", saved.data.ok === true && JSON.parse(readFileSync(path.join(vaultDir(), "finance.json"), "utf-8")).transactions.length === 20_000, JSON.stringify(saved));
check("tidak meninggalkan berkas sementara", !existsSync(path.join(vaultDir(), "finance.json.tmp")));

const f = path.join(tmp, "a.json");
writeSafe(f, "lama");
writeFileSync(`${f}.tmp`, "setengah ja"); // sisa penulisan yang terputus
check("penulisan terputus: isi lama utuh", readFileSync(f, "utf-8") === "lama");
writeSafe(f, "baru");
check("penulisan berikutnya normal", readFileSync(f, "utf-8") === "baru" && !existsSync(`${f}.tmp`));
mkdirSync(path.join(tmp, "d.json")); // ganti nama ke folder pasti gagal → jalur cadangan ikut gagal, galatnya harus sampai ke pemanggil
let err = false;
try { writeSafe(path.join(tmp, "d.json"), "x"); } catch { err = true; }
check("gagal tulis dilaporkan, bukan didiamkan", err);

// ganti nama & pindah folder vault
const threw = (fn: () => unknown) => { try { fn(); return ""; } catch (e) { return (e as Error).message || "galat"; } };
const asal = vaultDir(), isi = readFileSync(path.join(asal, "finance.json"), "utf-8");
mkdirSync(path.join(asal, "invoices"));
writeFileSync(path.join(asal, "invoices", "struk é.pdf"), "struk");
writeGDrive({ clientId: "x", clientSecret: "y", sync: { [asal]: { fileId: "folder-drive", localRev: "a", remoteRev: "a", at: "" } } });
const id = vaultState().current!.id;
check("ganti nama: nama baru, folder dan id tetap", renameVault("  Keluarga: Baru ").name === "Keluarga Baru" && vaultDir() === asal && JSON.parse(readFileSync(path.join(asal, "kasbook.json"), "utf-8")).id === id);
check("ganti nama ikut di daftar vault", vaultState().recent.some((r) => r.path === asal && r.name === "Keluarga Baru"));
check("nama kosong ditolak", !!threw(() => renameVault("  ")) && vaultState().current!.name === "Keluarga Baru");
check("pindah ke tempat yang sama / ke dalam dirinya / ke folder yang tidak ada ditolak", [path.dirname(asal), path.join(asal, "invoices"), asal, path.join(tmp, "tidak-ada")].every((p) => threw(() => moveVault(p))) && vaultDir() === asal);
const penuh = path.join(tmp, "penuh");
mkdirSync(path.join(penuh, "Uji"), { recursive: true });
writeFileSync(path.join(penuh, "Uji", "milik-orang.txt"), "jangan ditimpa");
check("tujuan yang sudah berisi ditolak dan tidak disentuh", !!threw(() => moveVault(penuh)) && readdirSync(path.join(penuh, "Uji")).join() === "milik-orang.txt" && vaultDir() === asal);
const utuh = (d: string) => readFileSync(path.join(d, "finance.json"), "utf-8") === isi && readFileSync(path.join(d, "invoices", "struk é.pdf"), "utf-8") === "struk";
const baru = path.join(tmp, "baru");
mkdirSync(baru);
const r1 = moveVault(baru);
check("pindah folder: isi utuh, folder lama hilang", r1.current.path === path.join(baru, "Uji") && !r1.leftover && utuh(r1.current.path) && !existsSync(asal));
check("pindah folder: daftar vault dan sambungan Drive ikut", vaultState().recent.length === 1 && vaultState().recent[0].path === r1.current.path && readGDrive()!.sync![r1.current.path]?.fileId === "folder-drive" && !readGDrive()!.sync![asal]);
check("setelah pindah tetap bisa dibaca lewat API", (await call("GET", {})).data.transactions.length === 20_000);
// berkas sedang dibuka program lain: Windows menolak memindah langsung → jalur salin (sama seperti beda drive)
const fd = openSync(path.join(r1.current.path, "finance.json"), "r"), lain = path.join(tmp, "lain");
mkdirSync(lain);
const r2 = moveVault(lain);
closeSync(fd);
check("berkas sedang dibuka: tetap pindah dengan isi utuh", vaultDir() === path.join(lain, "Uji") && utuh(vaultDir()), JSON.stringify(r2));
console.log("      jalur salin:", existsSync(r1.current.path) || !!r2.leftover ? "ya, folder lama dilaporkan" : "folder lama bersih");

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
