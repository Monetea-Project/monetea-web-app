// Uji murni usulan perubahan dari Claude (src/lib/changes.ts). Jalankan: npm run test:changes
import { cleanFinance } from "../server/finance-clean.ts";
import { addId, readChangeText, applyOps, checkOps, describeOp, parseChangeFile, posNames, type ChangeOp } from "../src/lib/changes.ts";
import type { FinanceTx } from "../src/lib/finance.ts";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  → ${detail}`}`);
};

const txs: FinanceTx[] = [
  { id: "a1", date: "2026-12-01", type: "out", category: "Makan", amount: 20000, note: "sarapan" },
  { id: "a2", date: "2026-12-02", type: "in", category: "Gaji", amount: 5000000, note: "" },
  { id: "d1", date: "2026-12-03", type: "debt", category: "Paylater", amount: 100000, note: "", from: "L1", credit: { cls: "consumptive" } },
];
const pids = new Set(["P1", "P2", "L1"]);
const one = (raw: unknown) => checkOps([raw], txs, { pids })[0];

// kerangka berkas
check("berkas sah diterima", typeof parseChangeFile({ app: "monetea", kind: "changes", version: 1, id: "x", vault: "V", ops: [{}] }) === "object");
check("bukan berkas Monetea ditolak", typeof parseChangeFile({ foo: 1 }) === "string");
check("versi asing ditolak", typeof parseChangeFile({ app: "monetea", kind: "changes", version: 9, id: "x", vault: "V", ops: [{}] }) === "string");
check("ops kosong ditolak", typeof parseChangeFile({ app: "monetea", kind: "changes", version: 1, id: "x", vault: "V", ops: [] }) === "string");

// addTx
const add = one({ op: "addTx", tx: { date: "2026-12-14", type: "out", amount: 50000.4, category: " Makan ", note: "siang" } });
check("addTx sah; jumlah dibulatkan, teks dirapikan", !!add.op && add.op.op === "addTx" && add.op.tx.amount === 50000 && add.op.tx.category === "Makan");
check("tanggal nyata saja (30 Feb ditolak)", !!one({ op: "addTx", tx: { date: "2026-02-30", type: "out", amount: 1, category: "X" } }).error);
check("jumlah 0 ditolak", !!one({ op: "addTx", tx: { date: "2026-12-14", type: "out", amount: 0, category: "X" } }).error);
check("jumlah teks ditolak", !!one({ op: "addTx", tx: { date: "2026-12-14", type: "out", amount: "5", category: "X" } }).error);
check("jenis debt tidak boleh dibuat", !!one({ op: "addTx", tx: { date: "2026-12-14", type: "debt", amount: 5, category: "X" } }).error);
check("kategori kosong ditolak", !!one({ op: "addTx", tx: { date: "2026-12-14", type: "in", amount: 5, category: "  " } }).error);
check("transfer tanpa from/to ditolak", !!one({ op: "addTx", tx: { date: "2026-12-14", type: "transfer", amount: 5, category: "T" } }).error);
check("transfer dengan pos sah diterima", !one({ op: "addTx", tx: { date: "2026-12-14", type: "transfer", amount: 5, category: "T", from: "P1", to: "P2" } }).error);
check("pos tidak dikenal ditolak", !!one({ op: "addTx", tx: { date: "2026-12-14", type: "transfer", amount: 5, category: "T", from: "P1", to: "ZZ" } }).error);

// updateTx / deleteTx
check("updateTx sah", !one({ op: "updateTx", id: "a1", set: { amount: 25000, note: "sarapan+kopi" } }).error);
check("updateTx id tak ada ditolak", !!one({ op: "updateTx", id: "nope", set: { amount: 1 } }).error);
check("updateTx set kosong ditolak", !!one({ op: "updateTx", id: "a1", set: {} }).error);
check("updateTx kolom terlarang (id) ditolak", !!one({ op: "updateTx", id: "a1", set: { id: "z" } }).error);
check("updateTx jumlah negatif ditolak", !!one({ op: "updateTx", id: "a1", set: { amount: -5 } }).error);
check("transaksi utang terkunci (ubah)", !!one({ op: "updateTx", id: "d1", set: { note: "x" } }).error);
check("transaksi utang terkunci (hapus)", !!one({ op: "deleteTx", id: "d1" }).error);
const seq = checkOps([{ op: "deleteTx", id: "a1" }, { op: "updateTx", id: "a1", set: { amount: 1 } }], txs, { pids });
check("ubah setelah dihapus pada usulan sebelumnya ditolak", !seq[0].error && !!seq[1].error);
check("jenis usulan asing ditolak", !!one({ op: "dropTable" }).error);

// applyOps
const good = checkOps([
  { op: "addTx", tx: { date: "2026-12-14", type: "out", amount: 50000, category: "Makan", note: "siang" } },
  { op: "updateTx", id: "a1", set: { amount: 25000 } },
  { op: "deleteTx", id: "a2" },
], txs, { pids }).map((c) => c.op!) as ChangeOp[];
let n = 0;
const next = applyOps(txs, good, { newId: () => `n${++n}`, now: () => "2026-12-15T00:00:00.000Z" });
check("masukan tidak diubah", txs.length === 3 && txs[0].amount === 20000);
check("tambah: id dibuat app, ts terisi", next.some((t) => t.id === "n1" && t.ts === "2026-12-15T00:00:00.000Z" && t.amount === 50000));
check("ubah diterapkan", next.find((t) => t.id === "a1")?.amount === 25000);
check("hapus diterapkan", !next.some((t) => t.id === "a2"));
check("transaksi utang tetap utuh", !!next.find((t) => t.id === "d1")?.credit);
const cleaned = cleanFinance({ transactions: next }).transactions;
check("hasil lolos cleanFinance tanpa ada yang terbuang", cleaned.length === next.length, `${cleaned.length} vs ${next.length}`);
check("pratinjau terbaca", describeOp(good[0], txs, "id").includes("Tambah pengeluaran") && describeOp(good[2], txs, "id").startsWith("Hapus pemasukan"));
const names = posNames([{ pid: "P1", name: "BCA" }, { id: "P2", name: "Jago" }, { pid: "X" }]);
check("posNames: pid/id → nama, tanpa nama dilewati", names.get("P1") === "BCA" && names.get("P2") === "Jago" && !names.has("X"));
check("pratinjau memuat nama pos (pemasukan → ke BCA)", describeOp({ op: "addTx", tx: { date: "2026-12-15", type: "in", amount: 1000000, category: "Gaji", note: "", to: "P1" } }, txs, "id", names).includes("ke BCA"));
check("pratinjau memuat nama pos (pengeluaran ← dari Jago)", describeOp({ op: "addTx", tx: { date: "2026-12-15", type: "out", amount: 500000, category: "Jajan", note: "", from: "P2" } }, txs, "id", names).includes("dari Jago"));
check("pratinjau menandai pemasukan/pengeluaran tanpa pos", describeOp({ op: "addTx", tx: { date: "2026-12-15", type: "in", amount: 1, category: "Gaji", note: "" } }, txs, "id", names).includes("tanpa pos"));
check("pratinjau tanpa peta pos memakai pid apa adanya", describeOp({ op: "addTx", tx: { date: "2026-12-15", type: "out", amount: 1, category: "X", note: "", from: "P2" } }, txs, "id").includes("dari P2"));

// usulan yang sama tidak tercatat dua kali (id transaksi dihitung dari usulannya)
const twice = [{ op: "addTx", tx: { date: "2026-12-14", type: "out", amount: 15000, category: "Kopi", note: "" } }, { op: "addTx", tx: { date: "2026-12-14", type: "out", amount: 15000, category: "Kopi", note: "" } }];
const run = (list: FinanceTx[], changeId: string) => applyOps(list, checkOps(twice, list, { pids, changeId }).flatMap((c) => (c.op ? [c.op] : [])), { newId: () => "acak", now: () => "2026-12-15T00:00:00.000Z" });
const once = run(txs, "usulan-1");
check("dua transaksi kembar dalam satu usulan tetap dua", once.length === txs.length + 2 && new Set(once.map((t) => t.id)).size === once.length);
check("usulan yang sama diterapkan lagi: ditolak semua", checkOps(twice, once, { pids, changeId: "usulan-1" }).every((c) => c.error?.startsWith("Sudah pernah")) && run(once, "usulan-1").length === once.length);
check("usulan lain dengan isi sama tetap diterima", run(once, "usulan-2").length === once.length + 2);
check("id dikenali setelah cleanFinance", cleanFinance({ transactions: once }).transactions.some((t) => t.id === addId("usulan-1", 0, twice[0].tx as never)));
check("teks berpagar kode dan berkalimat terbaca", (readChangeText('Ini usulannya:\n```json\n{"app":"monetea"}\n```\nSemoga cocok.') as { app: string }).app === "monetea");
const fails = (s: string) => { try { readChangeText(s); return false; } catch { return true; } };
check("tanggal tidak nyata (bulan 13) ditolak tanpa menggagalkan yang lain", !!one({ op: "addTx", tx: { date: "2026-13-40", type: "out", amount: 1, category: "X" } }).error);
check("teks kosong / terpotong ditolak", fails("") && fails("halo") && fails('{"app":"monetea","ops":[{"op"'));

console.log(`\n${pass} lulus, ${fail} gagal`);
if (fail) process.exit(1);
