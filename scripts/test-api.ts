// Uji server lokal versi desktop (server/api.ts lewat electron/server.ts): asal permintaan, ukuran data, penulisan berkas.
// Memakai folder sementara. Jalankan: npm run test:api
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { startServer } from "../electron/server.ts";
import { createVault, vaultDir, vaultState, writeSafe } from "../server/vault.ts";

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

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
