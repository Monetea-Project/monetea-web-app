// Uji wajib fitur "Belanja dengan utang" (lihat CLAUDE.md → Finance). Menguji fungsi yang SAMA dengan yang dipakai FinancePage:
// src/lib/finance.ts (aturan pengeluaran, saldo berantai), src/lib/finance-credit.ts (operasi buku), server/finance-clean.ts (validasi simpan).
// Jalankan: npm run test:finance   (data uji buatan; TIDAK menyentuh private/finance.json)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanFinance } from "../server/finance-clean.ts";
import { buildTips, generalTips, LEVEL_ORDER } from "../src/lib/tips.ts";
import { debtCostYear, debtForecast, monthDebtBills, openDues, planInterest } from "../src/lib/finance-debt.ts";
import { accountLedger, netWorthChange } from "../src/lib/finance-networth.ts";
import { addPurchase, deleteTx, editPurchase, failed, loanCredit, makePayment, type Books, type Result } from "../src/lib/finance-credit.ts";
import { posNeeds, setAside } from "../src/lib/finance-aside";
import { type Position, formula, parseRupiah, allocateActuals, budgetAt, budgetConfirm, budgetPatch, budgetRemove, budgetSuggest, budgetUse, groupOf, isTrust, repairTrust, balanceCandles, cfBudgetTxs, configureDebt, customPlan, debtPaySummary, monthOutlook, type DebtDue, debtFlow, dueDate, dueStatus, expenseOf, expenseParts, incomeOf, isSpend, monthMoves, normalizeTxs, planDueRows, planPaySplit, planStatus, splitEven, wealthSeries, type BalanceItem, type BudgetLine, type FinanceTx } from "../src/lib/finance.ts";

// Uji 0–12 menguji cara hitung LAMA ("buy" = utang dihitung saat belanja). Cara "pay" (saat bayar) diuji di Uji 13.
configureDebt("buy", [], new Set());

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  → ${detail}`}`);
};
/** JSON dengan kunci objek terurut → perbandingan nilai, tidak peka urutan kunci (server menyusun ulang urutan kolom) */
const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
const eq = (name: string, got: unknown, want: unknown) => check(name, canon(got) === canon(want), `dapat ${canon(got)}, harusnya ${canon(want)}`);
const must = (r: Result): Books => {
  if (failed(r)) throw new Error("operasi gagal: " + r.error);
  return r;
};
let n = 0;
const newId = () => `id${++n}`;

/** Buku awal: dua pos kas (BCA 10 jt, Jago 2 jt) dibuka Nov 2026 + satu pengeluaran biasa. */
const start = (): Books => ({
  balances: [
    { id: "bca", pid: "bca", ym: "2026-11", kind: "asset", group: "current", name: "BCA", sub: "", category: "", amount: 10_000_000 },
    { id: "jago", pid: "jago", ym: "2026-11", kind: "asset", group: "current", name: "Jago", sub: "", category: "", amount: 2_000_000 },
  ],
  txs: [{ id: "makan", date: "2026-11-02", type: "out", from: "bca", category: "Makan", amount: 50_000, note: "" }],
});
/** Potret akhir bulan `ym`: saldo tiap pos kas, total aset, kewajiban, kekayaan bersih, dan total pengeluaran sampai bulan itu. */
const snap = (b: Books, ym: string) => {
  const pos = wealthSeries(b.balances, b.txs, ym, ym).get(ym) ?? [];
  const cash = Object.fromEntries(pos.filter((p) => p.group === "current").map((p) => [p.pid, p.amount]));
  const assets = pos.filter((p) => p.kind === "asset").reduce((s, p) => s + p.amount, 0);
  const liab = pos.filter((p) => p.kind === "liability").reduce((s, p) => s + p.amount, 0);
  const expense = b.txs.filter((t) => t.date.slice(0, 7) <= ym).reduce((s, t) => s + expenseOf(t), 0);
  const debtCost = b.txs.filter((t) => t.date.slice(0, 7) <= ym).flatMap(expenseParts).filter((p) => p.category === "Biaya utang").reduce((s, p) => s + p.amount, 0);
  return { cash, assets, liab, nw: assets - liab, expense, debtCost, pos };
};
const laptop = (cls: "productive" | "consumptive") => ({
  id: "laptop", date: "2026-11-26", source: "SPayLater", cls, category: cls === "consumptive" ? "Elektronik" : "Peralatan Kerja",
  note: "Laptop", principal: 3_000_000, installment: 1_050_000, tenor: 3, firstDue: "2026-12-26", assetGroup: "productive" as const,
});
/** Bayar cicilan berikutnya persis seperti form (isi otomatis dari jadwal). */
const payNext = (b: Books, id: string): Books => {
  const plan = b.txs.find((t) => t.id === "laptop")!;
  const st = planStatus(plan, b.txs);
  if (!st.next) throw new Error("tidak ada cicilan berikutnya");
  const tx = makePayment({ id, date: st.next.due, from: "bca", to: plan.from!, principal: st.next.principal, interest: st.next.interest, fee: 0, planTx: plan.id, category: "SPayLater", note: "" });
  return { ...b, txs: [...b.txs, tx] };
};
const PAY_MONTHS = ["2026-12", "2027-01", "2027-02"];

// ── 0. aturan dasar ──
console.log("\n# Aturan dasar");
eq("pembulatan: sisa masuk ke bagian terakhir", splitEven(100, 3), [33, 33, 34]);
eq("jatuh tempo tgl 31 → akhir Februari", dueDate("2027-01-31", 1), "2027-02-28");
eq("jatuh tempo tahun kabisat", dueDate("2028-01-31", 1), "2028-02-29");
eq("jatuh tempo kembali ke tgl 31 di Maret", dueDate("2027-01-31", 2), "2027-03-31");

// ── 1. PRODUKTIF ──
console.log("\n# Uji 1 — Produktif (laptop Rp3.000.000, SPayLater, Rp1.050.000 × 3)");
{
  const b0 = start();
  const before = snap(b0, "2026-11");
  let b = must(addPurchase(b0, laptop("productive"), newId));
  const after = snap(b, "2026-11");
  eq("aset +3.000.000", after.assets - before.assets, 3_000_000);
  eq("liabilitas +3.000.000", after.liab - before.liab, 3_000_000);
  eq("pengeluaran +0", after.expense - before.expense, 0);
  eq("kas tidak berubah (tiap pos)", after.cash, before.cash);
  eq("kekayaan bersih tetap", after.nw, before.nw);
  let prev = after;
  PAY_MONTHS.forEach((m, i) => {
    b = payNext(b, `pay${i + 1}`);
    const s = snap(b, m);
    eq(`cicilan ${i + 1}: kas BCA −1.050.000`, s.cash.bca - prev.cash.bca, -1_050_000);
    eq(`cicilan ${i + 1}: liabilitas −1.000.000`, s.liab - prev.liab, -1_000_000);
    eq(`cicilan ${i + 1}: Biaya utang +50.000`, s.debtCost - prev.debtCost, 50_000);
    eq(`cicilan ${i + 1}: pengeluaran total +50.000 saja`, s.expense - prev.expense, 50_000);
    eq(`cicilan ${i + 1}: kekayaan bersih −50.000`, s.nw - prev.nw, -50_000);
    prev = s;
  });
  const lid = b.txs.find((t) => t.id === "laptop")!.from!;
  const liabPos = prev.pos.find((p) => p.pid === lid)!;
  check("setelah 3 kali bayar: status Lunas (sisa 0, total > 0)", liabPos.amount === 0 && liabPos.total > 0, JSON.stringify(liabPos));
  eq("total bunga tercatat 150.000", prev.debtCost, 150_000);
  eq("tidak ada cicilan berikutnya", planStatus(b.txs.find((t) => t.id === "laptop")!, b.txs).next, null);
}

// ── 2. KONSUMTIF ──
console.log("\n# Uji 2 — Konsumtif (laptop yang sama)");
{
  const b0 = start();
  const before = snap(b0, "2026-11");
  let b = must(addPurchase(b0, laptop("consumptive"), newId));
  const after = snap(b, "2026-11");
  eq("pengeluaran +3.000.000 saat belanja", after.expense - before.expense, 3_000_000);
  eq("kategori pengeluaran = Elektronik", expenseParts(b.txs.find((t) => t.id === "laptop")!), [{ amount: 3_000_000, category: "Elektronik" }]);
  eq("tidak ada aset baru", after.assets - before.assets, 0);
  eq("liabilitas +3.000.000", after.liab - before.liab, 3_000_000);
  eq("TAMBAHAN: kas tidak berubah di pos mana pun", after.cash, before.cash);
  eq("kekayaan bersih −3.000.000 (barang habis dipakai)", after.nw - before.nw, -3_000_000);
  let prev = after;
  PAY_MONTHS.forEach((m, i) => {
    b = payNext(b, `pay${i + 1}`);
    const s = snap(b, m);
    eq(`cicilan ${i + 1}: kas −1.050.000, liabilitas −1.000.000, pengeluaran +50.000`, [s.cash.bca - prev.cash.bca, s.liab - prev.liab, s.expense - prev.expense], [-1_050_000, -1_000_000, 50_000]);
    prev = s;
  });
  eq("tidak dobel: total pengeluaran = pokok + bunga (+ makan 50.000)", prev.expense - before.expense, 3_150_000);
  const lid = b.txs.find((t) => t.id === "laptop")!.from!;
  check("Lunas setelah 3 kali bayar", prev.pos.find((p) => p.pid === lid)!.amount === 0);
  // Cash Flow: pengeluaran konsumtif & biaya utang masuk ke Actual sesuai kategori
  const lines = [
    { id: "L1", ym: "2026-11", section: "variable" as const, item: "Elektronik", sub: "", qty: 1, price: 3_000_000 },
    { id: "L2", ym: "2026-12", section: "fixed" as const, item: "Biaya utang", sub: "", qty: 1, price: 50_000 },
  ];
  eq("Cash Flow: Actual Elektronik Nov = 3.000.000", allocateActuals(lines, b.txs, "2026-11").actual.get("L1"), 3_000_000);
  eq("Cash Flow: Actual Biaya utang Des = 50.000", allocateActuals(lines, b.txs, "2026-12").actual.get("L2"), 50_000);
}

// ── 3. VALIDASI ──
console.log("\n# Uji 3 — Validasi");
{
  const r = addPurchase(start(), { ...laptop("consumptive"), installment: 900_000 }, newId);
  eq("cicilan × tenor < pokok ditolak", failed(r) ? r.error : "diterima", "short");
  const z = addPurchase(start(), { ...laptop("consumptive"), installment: 1_000_000 }, newId);
  check("bunga 0 boleh", !failed(z));
  const c = addPurchase(start(), { ...laptop("consumptive"), category: "" }, newId);
  eq("konsumtif tanpa kategori ditolak", failed(c) ? c.error : "diterima", "needCat");
}

// ── 4. DATA LAMA "Belanja Paylater" ──
console.log("\n# Uji 4 — Data lama");
{
  const old: Books = {
    balances: [
      ...start().balances,
      { id: "spl", pid: "spl", ym: "2026-11", kind: "liability", group: "paylater", name: "SPayLater", sub: "", category: "", total: 0, paid: 0 },
    ],
    txs: [...start().txs, { id: "lama", date: "2026-11-10", type: "out", from: "spl", category: "", amount: 500_000, note: "Sepatu" }],
  };
  const liab = new Set(["spl"]);
  const b: Books = { ...old, txs: normalizeTxs(old.txs, liab) };
  const lama = b.txs.find((t) => t.id === "lama")!;
  eq("klasifikasi awal = Belum diklasifikasikan", lama.credit, { cls: "unclassified" });
  eq("tanpa diubah: langsung dihitung pengeluaran (Belum dikategorikan)", expenseParts(lama), [{ amount: 500_000, category: "Belum dikategorikan" }]);
  check("data lama tidak diubah selain field baru", JSON.stringify({ ...lama, credit: undefined, type: "out" }) === JSON.stringify({ ...old.txs[1], credit: undefined }));
  const s0 = snap(b, "2026-11");
  const prod = must(editPurchase(b, "lama", { cls: "productive", source: "SPayLater", category: "", note: "Sepatu", amount: 500_000, assetGroup: "personal" }, newId));
  const s1 = snap(prod, "2026-11");
  eq("ke Produktif: keluar dari pengeluaran", s1.expense - s0.expense, -500_000);
  eq("ke Produktif: aset tertaut +500.000", s1.assets - s0.assets, 500_000);
  eq("ke Produktif: liabilitas tetap", s1.liab, s0.liab);
  const back = must(editPurchase(prod, "lama", { cls: "consumptive", source: "SPayLater", category: "Belum dikategorikan", note: "Sepatu", amount: 500_000, assetGroup: "personal" }, newId));
  const s2 = snap(back, "2026-11");
  eq("kembali ke Konsumtif: angka kembali seperti semula", { e: s2.expense, a: s2.assets, l: s2.liab, nw: s2.nw, cash: s2.cash }, { e: s0.expense, a: s0.assets, l: s0.liab, nw: s0.nw, cash: s0.cash });
  eq("aset tertaut terhapus", back.balances.length, b.balances.length);
  // tenor diisi belakangan: hanya pembayaran BERIKUTNYA yang dipecah
  const payOld: FinanceTx = { id: "bayarLama", date: "2026-11-20", type: "debt", from: "bca", to: "spl", category: "SPayLater", amount: 100_000, note: "" };
  const withPay = { ...back, txs: [...back.txs, payOld] };
  const later = must(editPurchase(withPay, "lama", { cls: "consumptive", source: "SPayLater", category: "Fashion", note: "Sepatu", amount: 500_000, installment: 110_000, tenor: 5, firstDue: "2026-12-10", assetGroup: "personal" }, newId));
  eq("pembayaran lama tetap utuh (tanpa split)", later.txs.find((t) => t.id === "bayarLama"), payOld);
  const st = planStatus(later.txs.find((t) => t.id === "lama")!, later.txs);
  eq("cicilan berikutnya dipecah pokok/bunga sesuai jadwal", st.next && [st.next.principal, st.next.interest], [100_000, 10_000]);
}

// ── 5. HAPUS BAYAR UTANG ──
console.log("\n# Uji 5 — Hapus pembayaran yang tertaut");
{
  let b = must(addPurchase(start(), laptop("productive"), newId));
  b = payNext(b, "pay1");
  const afterOne = snap(b, "2027-01");
  const st1 = planStatus(b.txs.find((t) => t.id === "laptop")!, b.txs);
  b = payNext(b, "pay2");
  const del = must(deleteTx(b, "pay2"));
  const s = snap(del, "2027-01");
  const st = planStatus(del.txs.find((t) => t.id === "laptop")!, del.txs);
  const lid = del.txs.find((t) => t.id === "laptop")!.from!;
  eq("sisa pokok kembali 2.000.000", s.pos.find((p) => p.pid === lid)!.amount, 2_000_000);
  eq("cicilan ke-x kembali 1 dari 3", [st.paid, st.tenor], [1, 3]);
  eq("jatuh tempo berikutnya kembali", st.next?.due, st1.next?.due);
  eq("kas & pengeluaran kembali", [s.cash.bca, s.expense], [afterOne.cash.bca, afterOne.expense]);
}

// ── 6. HAPUS & EDIT PEMBELIAN ──
console.log("\n# Uji 6 — Hapus / edit pembelian");
{
  const fresh = must(addPurchase(start(), laptop("productive"), newId));
  const gone = must(deleteTx(fresh, "laptop"));
  eq("belum dicicil: hapus ikut membuang pos utang & aset tertaut", gone.balances, start().balances);
  const paid = payNext(fresh, "pay1");
  const blocked = deleteTx(paid, "laptop");
  eq("sudah dicicil: hapus ditolak", failed(blocked) ? blocked.error : "dihapus", "delBlocked");
  const edited = must(editPurchase(paid, "laptop", { cls: "productive", source: "Kredivo", category: "Kantor", note: "Laptop kerja", amount: 9_999_999, installment: 1, tenor: 12, firstDue: "2030-01-01", assetGroup: "productive" }, newId));
  const tx = edited.txs.find((t) => t.id === "laptop")!;
  eq("terkunci: pokok/cicilan/tenor/tanggal tetap", [tx.amount, tx.credit!.installment, tx.credit!.tenor, tx.credit!.firstDue], [3_000_000, 1_050_000, 3, "2026-12-26"]);
  eq("tetap boleh: sumber/kategori/keterangan berubah", [tx.credit!.source, tx.category, tx.note], ["Kredivo", "Kantor", "Laptop kerja"]);
  const freshEdit = must(editPurchase(fresh, "laptop", { cls: "productive", source: "SPayLater", category: "Kantor", note: "Laptop", amount: 3_300_000, installment: 1_150_000, tenor: 3, firstDue: "2026-12-26", assetGroup: "productive" }, newId));
  eq("belum dicicil: pokok boleh diubah", freshEdit.txs.find((t) => t.id === "laptop")!.amount, 3_300_000);
}

// ── 7. SIMPAN–MUAT ──
console.log("\n# Uji 7 — Simpan & muat ulang (cleanFinance = validasi saveFinance)");
{
  let b = must(addPurchase(start(), laptop("productive"), newId));
  b = payNext(b, "pay1");
  const withFee = { ...b, txs: b.txs.map((t) => (t.id === "pay1" ? { ...t, amount: t.amount + 25_000, split: { ...t.split!, fee: 25_000 } } : t)) };
  const dir = mkdtempSync(join(tmpdir(), "fin-test-"));
  const file = join(dir, "finance.json");
  writeFileSync(file, JSON.stringify(cleanFinance(JSON.parse(JSON.stringify({ transactions: withFee.txs, balances: withFee.balances, budget: [], spelling: [] })))));
  const loaded = JSON.parse(readFileSync(file, "utf8")) as { transactions: FinanceTx[]; balances: BalanceItem[] };
  const liab = new Set(loaded.balances.filter((x) => x.kind === "liability").map((x) => x.pid));
  const txs = normalizeTxs(loaded.transactions, liab);
  const get = (list: FinanceTx[], id: string) => list.find((t) => t.id === id)!;
  eq("credit utuh", get(txs, "laptop").credit, get(withFee.txs, "laptop").credit);
  eq("split utuh (termasuk denda)", get(txs, "pay1").split, { principal: 1_000_000, interest: 50_000, fee: 25_000 });
  eq("planTx utuh", get(txs, "pay1").planTx, "laptop");
  eq("from/to utuh", [get(txs, "laptop").from, get(txs, "laptop").to, get(txs, "pay1").from, get(txs, "pay1").to], [get(withFee.txs, "laptop").from, get(withFee.txs, "laptop").to, "bca", get(withFee.txs, "laptop").from]);
  eq("pos Wealth utuh", loaded.balances, withFee.balances);
  eq("hasil hitungan sama setelah dimuat", snap({ txs, balances: loaded.balances }, "2026-12").nw, snap(withFee, "2026-12").nw);
}

// ── Uji 8 — Tagihan utang berjadwal (Cash Flow → Debt payments) ──
console.log("\n# Uji 8 — Tagihan utang berjadwal");
{
  const dues = [
    { id: "a", pid: "kdv", due: "2026-11-05", amount: 100 },
    { id: "b", pid: "kdv", due: "2026-11-12", amount: 200 },
    { id: "c", pid: "kdv", due: "2026-11-25", amount: 300 },
  ];
  const pay = (id: string, date: string, principal: number): FinanceTx => ({ id, date, type: "debt", to: "kdv", from: "bca", category: "", amount: principal, note: "", split: { principal, interest: 0, fee: 0 } });
  const st = (txs: FinanceTx[], today: string) => dueStatus(dues, txs, "2026-11", today).map((x) => `${x.due.id}:${x.state}:${x.paid}`);
  eq("tanpa pembayaran: lewat hari ini = overdue, sisanya open", st([], "2026-11-20"), ["a:overdue:0", "b:overdue:0", "c:open:0"]);
  eq("bayar 150: tagihan awal lunas, kedua sebagian (FIFO)", st([pay("p1", "2026-11-06", 150)], "2026-11-20"), ["a:paid:100", "b:partial:50", "c:open:0"]);
  eq("bayar 600: semua lunas", st([pay("p1", "2026-11-06", 600)], "2026-11-20"), ["a:paid:100", "b:paid:200", "c:paid:300"]);
  eq("tagihan baru Rp0 belum dianggap lunas", dueStatus([{ id: "z", pid: "kdv", due: "2026-11-30", amount: 0 }], [], "2026-11", "2026-11-20").map((x) => x.state), ["open"]);
  eq("tanpa today (prerender): tidak ada overdue", st([], ""), ["a:open:0", "b:open:0", "c:open:0"]);
  const cleaned = cleanFinance({ transactions: [], dues: [...dues, { id: "x", pid: "kdv", due: "bukan-tanggal", amount: 5 }, { id: "y", pid: "kdv", due: "2026-11-30", amount: -1 }] });
  eq("validasi simpan: hanya tagihan sah yang lolos", (cleaned as { dues: unknown[] }).dues, dues);
}

// ── Uji 9 — Pengeluaran "Bayar pakai: Utang" ke POS UTANG YANG SUDAH ADA (0.1.4) ──
console.log("\n# Uji 9 — Belanja utang ke pos yang sudah ada / tanpa jadwal / pos baru");
{
  // seperti vault pemilik: satu pos per penyedia (Kredivo sisa 885.750)
  const withKredivo = (): Books => ({
    ...start(),
    balances: [...start().balances, { id: "kdv", pid: "kdv", ym: "2026-11", kind: "liability", group: "paylater", name: "Kredivo", sub: "Paylater", category: "", total: 885_750, paid: 0 }],
  });
  const base = { id: "sepatu", date: "2026-11-20", source: "", cls: "consumptive" as const, category: "Belanja", note: "Sepatu", principal: 200_000, installment: 0, tenor: 0, firstDue: "", assetGroup: "personal" as const };
  const b0 = withKredivo();
  const s0 = snap(b0, "2026-11");
  const b = must(addPurchase(b0, { ...base, liabPid: "kdv" }, newId));
  const s1 = snap(b, "2026-11");
  const tx = b.txs.find((t) => t.id === "sepatu")!;
  eq("tidak membuat pos baru", b.balances.length, b0.balances.length);
  eq("utang Kredivo +200.000", s1.pos.find((p) => p.pid === "kdv")!.amount - s0.pos.find((p) => p.pid === "kdv")!.amount, 200_000);
  eq("pengeluaran +200.000 (konsumtif)", s1.expense - s0.expense, 200_000);
  eq("kas tidak berubah", s1.cash, s0.cash);
  eq("sumber = nama pos", tx.credit!.source, "Kredivo");
  check("tanpa jadwal: tenor/cicilan/tanggal kosong, bukan pos khusus", tx.credit!.tenor === undefined && tx.credit!.installment === undefined && !tx.credit!.ownLiab && !tx.credit!.madeLiab, JSON.stringify(tx.credit));
  eq("jadwal diisi sebagian ditolak", (() => { const r = addPurchase(b0, { ...base, liabPid: "kdv", tenor: 3 }, newId); return failed(r) ? r.error : "diterima"; })(), "needPlan");
  eq("pos utang tidak dikenal ditolak", (() => { const r = addPurchase(b0, { ...base, liabPid: "tidakada" }, newId); return failed(r) ? r.error : "diterima"; })(), "needSource");
  const del = must(deleteTx(b, "sepatu"));
  eq("hapus belanja: pos Kredivo TETAP ada & angka kembali", [del.balances.length, snap(del, "2026-11").liab], [b0.balances.length, s0.liab]);
  // dua pembelian berjadwal di pos yang sama: cicilan dihitung per pembelian (planTx)
  const hp = { ...base, id: "hp", principal: 1_000_000, installment: 350_000, tenor: 3, firstDue: "2026-12-20", liabPid: "kdv" };
  const tv = { ...base, id: "tv", principal: 600_000, installment: 200_000, tenor: 3, firstDue: "2026-12-25", liabPid: "kdv" };
  let two = must(addPurchase(must(addPurchase(b0, hp, newId)), tv, newId));
  const sHp = planStatus(two.txs.find((t) => t.id === "hp")!, two.txs).next!;
  two = { ...two, txs: [...two.txs, makePayment({ id: "bayarHp", date: sHp.due, from: "bca", to: "kdv", principal: sHp.principal, interest: sHp.interest, fee: 0, planTx: "hp", category: "Kredivo", note: "" })] };
  // pembayaran Kredivo lain tanpa planTx (mis. tagihan lama) tidak dihitung sebagai cicilan pembelian mana pun
  two = { ...two, txs: [...two.txs, makePayment({ id: "bayarLain", date: "2026-12-01", from: "bca", to: "kdv", principal: 100_000, interest: 0, fee: 0, category: "Kredivo", note: "" })] };
  eq("cicilan HP 1 dari 3, TV 0 dari 3", [planStatus(two.txs.find((t) => t.id === "hp")!, two.txs).paid, planStatus(two.txs.find((t) => t.id === "tv")!, two.txs).paid], [1, 0]);
  // produktif ke pos yang ada: aset tertaut, bukan pengeluaran
  const prod = must(addPurchase(b0, { ...base, id: "monitor", cls: "productive", category: "", liabPid: "kdv", assetGroup: "productive" }, newId));
  const sp = snap(prod, "2026-11");
  eq("produktif: aset +200.000, pengeluaran +0, utang +200.000", [sp.assets - s0.assets, sp.expense - s0.expense, sp.liab - s0.liab], [200_000, 0, 200_000]);
  // pos utang BARU dari form (+ Pos baru): golongan pilihan pengguna, dihapus bersama belanja bila belum dipakai
  const nb = must(addPurchase(start(), { ...base, source: "Budi", liabGroup: "debt" }, newId));
  const budi = nb.balances.find((x) => x.name === "Budi")!;
  eq("pos baru: golongan Utang & Tunggakan, tanpa sub-item", [budi.kind, budi.group, budi.sub], ["liability", "debt", ""]);
  check("pos baru ditandai madeLiab", nb.txs.find((t) => t.id === "sepatu")!.credit!.madeLiab === true);
  eq("hapus belanja yang membuat pos (belum dipakai): pos ikut hilang", must(deleteTx(nb, "sepatu")).balances, start().balances);
  const used = { ...nb, txs: [...nb.txs, makePayment({ id: "bayarBudi", date: "2026-11-25", from: "bca", to: budi.pid, principal: 50_000, interest: 0, fee: 0, category: "Budi", note: "" })] };
  check("pos baru yang sudah dipakai transaksi lain TIDAK ikut dihapus", must(deleteTx(used, "sepatu")).balances.some((x) => x.pid === budi.pid));
  const saved = cleanFinance(JSON.parse(JSON.stringify({ transactions: nb.txs, balances: nb.balances })));
  check("simpan–muat: madeLiab utuh", (saved.transactions as FinanceTx[]).find((t) => t.id === "sepatu")!.credit!.madeLiab === true);
}

// ── Uji 10 — Pinjam uang (Utang → Pinjam: pos utang → kas) & mengembalikan ──
console.log("\n# Uji 10 — Pinjam uang dari orang lain");
{
  const b0: Books = { ...start(), balances: [...start().balances, { id: "budi", pid: "budi", ym: "2026-11", kind: "liability", group: "debt", name: "Budi", sub: "", category: "", total: 0, paid: 0 }] };
  const s0 = snap(b0, "2026-11");
  const loan: FinanceTx = { id: "pinjam", date: "2026-11-10", type: "transfer", from: "budi", to: "jago", category: "Pinjaman", amount: 1_000_000, note: "" };
  const b1: Books = { ...b0, txs: normalizeTxs([...b0.txs, loan], new Set(["budi"])) };
  const s1 = snap(b1, "2026-11");
  eq("kas Jago +1.000.000, utang +1.000.000, kekayaan bersih tetap", [s1.cash.jago - s0.cash.jago, s1.liab - s0.liab, s1.nw - s0.nw], [1_000_000, 1_000_000, 0]);
  eq("bukan pemasukan & bukan pengeluaran", [b1.txs.reduce((s, t) => s + incomeOf(t), 0) - b0.txs.reduce((s, t) => s + incomeOf(t), 0), s1.expense - s0.expense], [0, 0]);
  check("data tidak diubah normalizeTxs", JSON.stringify(b1.txs.find((t) => t.id === "pinjam")) === JSON.stringify(loan));
  eq("kartu Pemindahan Dana: masuk Hutang/Paylater", monthMoves(b1.txs, "2026-11", new Set(["budi"])), { debt: 1_000_000, transfer: 0 });
  const back = makePayment({ id: "kembali", date: "2026-11-28", from: "jago", to: "budi", principal: 1_000_000, interest: 50_000, fee: 0, category: "Budi", note: "" });
  const b2: Books = { ...b1, txs: [...b1.txs, back] };
  const s2 = snap(b2, "2026-11");
  eq("kembalikan + bunga: utang lunas, kas −1.050.000, pengeluaran +50.000 saja", [s2.liab - s0.liab, s2.cash.jago - s1.cash.jago, s2.expense - s1.expense], [0, -1_050_000, 50_000]);
  eq("Pemindahan Dana bulan itu: pinjam + pokok kembali", monthMoves(b2.txs, "2026-11", new Set(["budi"])).debt, 2_000_000);
}

// ── Uji 11 — Cicilan otomatis di Pembayaran Utang (planDueRows) ──
console.log("\n# Uji 11 — Cicilan belanja otomatis jadi tagihan");
{
  const b0: Books = { ...start(), balances: [...start().balances, { id: "kdv", pid: "kdv", ym: "2026-11", kind: "liability", group: "paylater", name: "Kredivo", sub: "", category: "", total: 0, paid: 0 }] };
  const hp = { id: "hp", date: "2026-11-20", source: "", cls: "consumptive" as const, category: "Elektronik", note: "HP", principal: 300_000, installment: 110_000, tenor: 3, firstDue: "2026-12-10", assetGroup: "personal" as const, liabPid: "kdv" };
  let b = must(addPurchase(b0, hp, newId));
  const rows = (ym: string, today = "") => planDueRows(b.txs, ym, today).map((r) => `${r.due.due}:${r.due.amount}:${r.paid}:${r.state}`);
  eq("3 cicilan, tiap 110.000 (pokok 100.000 + bunga 10.000)", planDueRows(b.txs, "2027-02", "").map((r) => [r.due.due, r.due.amount, r.k]), [["2026-12-10", 110_000, 0], ["2027-01-10", 110_000, 1], ["2027-02-10", 110_000, 2]]);
  eq("lewat jatuh tempo tanpa bayar = overdue", rows("2026-12", "2026-12-15")[0], "2026-12-10:110000:0:overdue");
  // bayar sebagian 50.000 → bunga cicilan itu dulu
  eq("pecahan bayar 50.000: bunga 10.000 dulu, pokok 40.000", planPaySplit(b.txs.find((t) => t.id === "hp")!, 0, 0, 50_000), { principal: 40_000, interest: 10_000 });
  b = { ...b, txs: [...b.txs, makePayment({ id: "c1a", date: "2026-12-09", from: "bca", to: "kdv", principal: 40_000, interest: 10_000, fee: 0, planTx: "hp", category: "Kredivo", note: "" })] };
  eq("sesudah 50.000: cicilan 1 sebagian", rows("2026-12", "2026-12-09")[0], "2026-12-10:110000:50000:partial");
  eq("sisa 60.000: bunga sudah lunas → semua pokok", planPaySplit(b.txs.find((t) => t.id === "hp")!, 0, 50_000, 60_000), { principal: 60_000, interest: 0 });
  b = { ...b, txs: [...b.txs, makePayment({ id: "c1b", date: "2026-12-10", from: "bca", to: "kdv", principal: 60_000, interest: 0, fee: 0, planTx: "hp", category: "Kredivo", note: "" })] };
  eq("cicilan 1 lunas, cicilan 2 belum", [rows("2027-01", "2027-01-01")[0], rows("2027-01", "2027-01-01")[1]], ["2026-12-10:110000:110000:paid", "2027-01-10:110000:0:open"]);
  // tagihan manual di pos yang sama TIDAK ikut terhitung lunas oleh pembayaran cicilan
  const manual = dueStatus([{ id: "m", pid: "kdv", due: "2026-12-20", amount: 100_000 }], b.txs, "2026-12", "2026-12-21");
  eq("tagihan manual tidak dilunasi pembayaran cicilan (planTx)", manual.map((x) => [x.paid, x.state]), [[0, "overdue"]]);
  const noPlan = { ...b, txs: [...b.txs, makePayment({ id: "lain", date: "2026-12-20", from: "bca", to: "kdv", principal: 100_000, interest: 0, fee: 0, category: "Kredivo", note: "" })] };
  eq("pembayaran tanpa planTx melunasi tagihan manual, bukan cicilan", [dueStatus([{ id: "m", pid: "kdv", due: "2026-12-20", amount: 100_000 }], noPlan.txs, "2026-12", "2026-12-21")[0].state, planDueRows(noPlan.txs, "2027-01", "").map((r) => r.paid)], ["paid", [110_000, 0, 0]]);
  eq("belanja tanpa jadwal tidak menghasilkan cicilan", planDueRows(must(addPurchase(b0, { ...hp, id: "x", installment: 0, tenor: 0, firstDue: "" }, newId)).txs, "2027-12", ""), []);
}

// ── Uji 12 — JADWAL TIDAK RATA (jumlah/tanggal tiap cicilan berbeda) ──
console.log("\n# Uji 12 — Jadwal cicilan tidak rata");
{
  const b0: Books = { ...start(), balances: [...start().balances, { id: "kdv", pid: "kdv", ym: "2026-11", kind: "liability", group: "paylater", name: "Kredivo", sub: "", category: "", total: 0, paid: 0 }] };
  // pokok 700.000; bayar 450.000 lalu 150.000 × 2 = 750.000 → bunga 50.000
  const schedule = [{ due: "2027-01-05", amount: 150_000 }, { due: "2026-12-05", amount: 450_000 }, { due: "2027-02-05", amount: 150_000 }];
  const tv = { id: "tv", date: "2026-11-20", source: "", cls: "consumptive" as const, category: "Elektronik", note: "TV", principal: 700_000, installment: 0, tenor: 0, firstDue: "", schedule, assetGroup: "personal" as const, liabPid: "kdv" };
  let b = must(addPurchase(b0, tv, newId));
  const c = b.txs.find((t) => t.id === "tv")!.credit!;
  eq("tersimpan urut tanggal, tenor = 3, tanggal pertama = baris pertama, tanpa cicilan rata", [c.schedule!.map((r) => r.amount), c.tenor, c.firstDue, c.installment], [[450_000, 150_000, 150_000], 3, "2026-12-05", undefined]);
  const plan = customPlan(700_000, c.schedule!);
  eq("bunga 50.000 dibagi sebanding: 30.000 / 10.000 / 10.000", plan.interestParts, [30_000, 10_000, 10_000]);
  eq("pokok per cicilan: 420.000 / 140.000 / 140.000 (total pas 700.000)", [plan.principalParts, plan.principalParts.reduce((s, x) => s + x, 0)], [[420_000, 140_000, 140_000], 700_000]);
  const odd = customPlan(1_000, [{ due: "2026-12-01", amount: 333 }, { due: "2027-01-01", amount: 333 }, { due: "2027-02-01", amount: 335 }]);
  check("pembulatan: tiap bunga 0..jumlah, total bunga & pokok pas", odd.ok && odd.interestParts.every((x, k) => x >= 0 && x <= [333, 333, 335][k]) && odd.interestParts.reduce((s, x) => s + x, 0) === 1 && odd.principalParts.reduce((s, x) => s + x, 0) === 1_000, JSON.stringify(odd));
  eq("Pembayaran Utang: 3 tagihan sesuai jadwal", planDueRows(b.txs, "2027-02", "").map((r) => [r.due.due, r.due.amount]), [["2026-12-05", 450_000], ["2027-01-05", 150_000], ["2027-02-05", 150_000]]);
  eq("Bayar utang (isi otomatis) cicilan 1: pokok 420.000 + bunga 30.000", planStatus(b.txs.find((t) => t.id === "tv")!, b.txs).next, { k: 0, principal: 420_000, interest: 30_000, due: "2026-12-05" });
  // bayar cicilan 1 SEBAGIAN dua kali (200.000 + 250.000) → baru 1 cicilan lunas (bukan 2)
  const pay = (id: string, date: string, n: number, k: number, already: number) => { const sp = planPaySplit(b.txs.find((t) => t.id === "tv")!, k, already, n); return makePayment({ id, date, from: "bca", to: "kdv", principal: sp.principal, interest: sp.interest, fee: 0, planTx: "tv", category: "Kredivo", note: "" }); };
  b = { ...b, txs: [...b.txs, pay("p1", "2026-12-03", 200_000, 0, 0)] };
  eq("sesudah 200.000: 0 cicilan lunas, sisa cicilan 1 = 250.000 (semua pokok, bunga sudah)", [planStatus(b.txs.find((t) => t.id === "tv")!, b.txs).paid, planStatus(b.txs.find((t) => t.id === "tv")!, b.txs).next], [0, { k: 0, principal: 250_000, interest: 0, due: "2026-12-05" }]);
  b = { ...b, txs: [...b.txs, pay("p2", "2026-12-05", 250_000, 0, 200_000)] };
  const st = planStatus(b.txs.find((t) => t.id === "tv")!, b.txs);
  eq("dua pembayaran sebagian = 1 cicilan lunas; berikutnya cicilan 2 (140.000 + 10.000)", [st.paid, st.next], [1, { k: 1, principal: 140_000, interest: 10_000, due: "2027-01-05" }]);
  const s = snap(b, "2026-12");
  eq("Wealth: utang Kredivo berkurang tepat 420.000 (pokok), Biaya utang 30.000", [s.pos.find((p) => p.pid === "kdv")!.amount, s.debtCost], [700_000 - 420_000, 30_000]);
  // validasi
  eq("jadwal tidak rata kurang dari pokok ditolak", (() => { const r = addPurchase(b0, { ...tv, schedule: [{ due: "2026-12-05", amount: 300_000 }] }, newId); return failed(r) ? r.error : "diterima"; })(), "short");
  eq("baris tanpa tanggal / jumlah 0 ditolak", (() => { const r = addPurchase(b0, { ...tv, schedule: [{ due: "", amount: 700_000 }] }, newId); return failed(r) ? r.error : "diterima"; })(), "needPlan");
  // edit: rata → tidak rata → rata (belum dicicil)
  const flat = must(addPurchase(b0, { ...tv, id: "flat", schedule: undefined, installment: 250_000, tenor: 3, firstDue: "2026-12-05" }, newId));
  const toCustom = must(editPurchase(flat, "flat", { cls: "consumptive", source: "Kredivo", category: "Elektronik", note: "TV", amount: 700_000, schedule, assetGroup: "personal" }, newId));
  const c2 = toCustom.txs.find((t) => t.id === "flat")!.credit!;
  eq("ubah rata → tidak rata: schedule terisi, cicilan rata dihapus", [c2.schedule?.length, c2.installment, c2.tenor], [3, undefined, 3]);
  const back = must(editPurchase(toCustom, "flat", { cls: "consumptive", source: "Kredivo", category: "Elektronik", note: "TV", amount: 700_000, installment: 250_000, tenor: 3, firstDue: "2026-12-05", assetGroup: "personal" }, newId));
  eq("ubah kembali ke rata: schedule hilang", [back.txs.find((t) => t.id === "flat")!.credit!.schedule, back.txs.find((t) => t.id === "flat")!.credit!.installment], [undefined, 250_000]);
  const lockedEdit = must(editPurchase(b, "tv", { cls: "consumptive", source: "Kredivo", category: "Elektronik", note: "TV", amount: 999, installment: 1, tenor: 1, firstDue: "2030-01-01", assetGroup: "personal" }, newId));
  eq("sudah dicicil: jadwal tidak rata terkunci", lockedEdit.txs.find((t) => t.id === "tv")!.credit!.schedule, c.schedule);
  // simpan–muat
  const saved = cleanFinance(JSON.parse(JSON.stringify({ transactions: [...b.txs, { ...b.txs.find((t) => t.id === "tv")!, id: "kotor", credit: { ...c, schedule: [...c.schedule!, { due: "bukan", amount: 5 }, { due: "2027-03-05", amount: -1 }] } }], balances: b.balances })));
  const ts = saved.transactions as FinanceTx[];
  eq("simpan–muat: schedule utuh", ts.find((t) => t.id === "tv")!.credit!.schedule, c.schedule);
  eq("simpan–muat: baris jadwal tidak sah dibuang", ts.find((t) => t.id === "kotor")!.credit!.schedule, c.schedule);
}

// ── Uji 13 — Cara hitung "pay": utang dihitung pengeluaran SAAT BAYAR ──
console.log("\n# Uji 13 — Utang dihitung saat bayar");
{
  const liab = (pid: string, name: string, group: "paylater" | "debt", amount = 0): BalanceItem =>
    ({ id: pid, pid, ym: "2026-11", kind: "liability", group, name, sub: "", category: "", total: amount, paid: 0 });
  const b0: Books = { ...start(), balances: [...start().balances, liab("kdv", "Kredivo", "paylater"), liab("budi", "Budi", "debt"), liab("gpl", "GPay Later", "paylater", 200_000)] };
  const liabs = new Set(["kdv", "budi", "gpl"]);
  // belanja konsumtif HP 300.000 di Kredivo (3 × 110.000), laptop produktif di pos baru, pinjam tunai dari Budi
  let b = must(addPurchase(b0, { id: "hp", date: "2026-11-20", source: "", cls: "consumptive", category: "Elektronik", note: "HP", principal: 300_000, installment: 110_000, tenor: 3, firstDue: "2026-12-10", assetGroup: "personal", liabPid: "kdv" }, newId));
  b = must(addPurchase(b, laptop("productive"), newId));
  b = { ...b, txs: normalizeTxs([...b.txs, { id: "pinjam", date: "2026-11-10", type: "transfer", from: "budi", to: "jago", category: "Pinjaman", amount: 1_000_000, note: "" }], liabs) };
  const cfg = () => configureDebt("pay", b.txs, new Set([...liabs, b.txs.find((t) => t.id === "laptop")!.from!]));
  cfg();
  eq("belanja paylater konsumtif: BUKAN pengeluaran", expenseParts(b.txs.find((t) => t.id === "hp")!), []);
  check("belanja paylater: tanda ⇄ (bukan −)", !isSpend(b.txs.find((t) => t.id === "hp")!));
  eq("Nov: pengeluaran hanya makan 50.000", snap(b, "2026-11").expense, 50_000);
  // bayar cicilan HP 110.000 = pokok 100.000 + bunga 10.000
  const hpPay = makePayment({ id: "hp1", date: "2026-12-10", from: "bca", to: "kdv", principal: 100_000, interest: 10_000, fee: 0, planTx: "hp", category: "Kredivo", note: "" });
  // laptop produktif: cicilan 1.050.000 = pokok 1.000.000 + bunga 50.000
  const lapPay = makePayment({ id: "lap1", date: "2026-12-26", from: "bca", to: b.txs.find((t) => t.id === "laptop")!.from!, principal: 1_000_000, interest: 50_000, fee: 0, planTx: "laptop", category: "SPayLater", note: "" });
  // kembalikan pinjaman Budi 1.000.000 + bunga 20.000
  const budiPay = makePayment({ id: "budi1", date: "2026-12-15", from: "jago", to: "budi", principal: 1_000_000, interest: 20_000, fee: 0, category: "Budi", note: "" });
  // tagihan GPay Later dari saldo awal (tanpa belanja tercatat), dibayar tanpa pecahan
  const gplPay: FinanceTx = { id: "gpl1", date: "2026-12-01", type: "debt", from: "bca", to: "gpl", category: "GPay Later", amount: 134_198, note: "" };
  b = { ...b, txs: [...b.txs, hpPay, lapPay, budiPay, gplPay] };
  cfg();
  eq("bayar cicilan konsumtif: pokok = pengeluaran \"Kredivo\", bunga = Biaya utang", expenseParts(hpPay), [{ amount: 100_000, category: "Kredivo" }, { amount: 10_000, category: "Biaya utang" }]);
  check("bayar cicilan konsumtif: tanda −", isSpend(hpPay));
  eq("cicilan belanja PRODUKTIF: hanya bunga (pokok jadi aset)", expenseParts(lapPay), [{ amount: 50_000, category: "Biaya utang" }]);
  eq("kembalikan PINJAMAN TUNAI: hanya bunga (uangnya sudah dihitung saat dibelanjakan)", expenseParts(budiPay), [{ amount: 20_000, category: "Biaya utang" }]);
  check("kembalikan pinjaman tunai: tanda ⇄", !isSpend(budiPay));
  eq("utang dari saldo awal, tanpa pecahan: seluruhnya pengeluaran", expenseParts(gplPay), [{ amount: 134_198, category: "GPay Later" }]);
  eq("Des: total pengeluaran = 110.000 + 50.000 + 20.000 + 134.198", snap(b, "2026-12").expense - snap(b, "2026-11").expense, 314_198);
  eq("Pemindahan Dana Des: hanya pokok yang bukan pengeluaran (laptop + Budi)", monthMoves(b.txs, "2026-12", liabs).debt, 1_000_000 + 1_000_000);
  eq("gerak utang Nov: utang baru = HP + laptop + pinjaman", debtFlow(b.txs, "2026-11", liabs), { added: 300_000 + 3_000_000 + 1_000_000, paid: 0 });
  eq("gerak utang Des: pokok dibayar", debtFlow(b.txs, "2026-12", liabs).paid, 100_000 + 1_000_000 + 1_000_000 + 134_198);
  eq("Wealth tidak berubah oleh cara hitung: kas & utang sama di kedua mode", (() => { const p = snap(b, "2026-12"); configureDebt("buy", b.txs, liabs); const q = snap(b, "2026-12"); cfg(); return [p.cash, p.liab] .map(canon).join() === [q.cash, q.liab].map(canon).join(); })(), true);
  // anggaran: baris "Kredivo" di Pengeluaran Tetap terisi otomatis
  const lines = [{ id: "K", ym: "2026-12", section: "fixed" as const, item: "Kredivo", sub: "", qty: 1, price: 110_000 }];
  eq("Cash Flow: Actual \"Kredivo\" Des = pokok yang dibayar", allocateActuals(lines, b.txs, "2026-12").actual.get("K"), 100_000);
  // pindah balik ke cara lama = angka lama lagi (data sama)
  configureDebt("buy", b.txs, liabs);
  eq("dibalik ke \"buy\": belanja HP kembali jadi pengeluaran", expenseOf(b.txs.find((t) => t.id === "hp")!), 300_000);
  eq("dibalik ke \"buy\": bayar cicilan HP hanya bunga", expenseParts(hpPay), [{ amount: 10_000, category: "Biaya utang" }]);
}

// ── Uji 14: ringkasan Arus Kas, candlestick, Sisa Aman & Saran untukmu (mode "pay") ──
{
  console.log("\n— Uji 14: Pembayaran Utang, tidak teranggarkan, candlestick, Sisa Aman, Saran untukmu —");
  const tx = (o: Partial<FinanceTx>): FinanceTx => ({ id: newId(), date: "2026-12-01", type: "out", category: "", amount: 0, note: "", ...o }) as FinanceTx;
  const pos = (pid: string, kind: "asset" | "liability", o: Partial<BalanceItem>): BalanceItem => ({ id: pid, pid, ym: "2026-12", kind, group: kind === "asset" ? "current" : "paylater", name: pid, sub: "", category: "", ...o }) as BalanceItem;
  const balances = [pos("bca", "asset", { amount: 1_000_000 }), pos("kdv", "liability", { total: 500_000, paid: 0 }), pos("stifin", "liability", { group: "debt", total: 300_000, paid: 0 }), pos("budi", "liability", { group: "debt", total: 0, paid: 0 })];
  const liabs = new Set(["kdv", "stifin", "budi"]);
  const txs: FinanceTx[] = [
    tx({ type: "in", to: "bca", amount: 2_000_000, category: "Gaji", date: "2026-12-01" }),
    tx({ type: "out", from: "bca", amount: 100_000, category: "Makan", date: "2026-12-02" }),
    tx({ type: "out", from: "bca", amount: 30_000, category: "jajan", date: "2026-12-02" }),
    tx({ type: "out", from: "bca", amount: 20_000, category: "Jajan", date: "2026-12-03" }),
    tx({ type: "debt", from: "bca", to: "kdv", amount: 200_000, category: "Lainnya", date: "2026-12-03" }), // ada tagihan
    tx({ type: "debt", from: "bca", to: "stifin", amount: 102_500, category: "Lainnya", date: "2026-12-03", split: { principal: 100_000, interest: 0, fee: 2_500 } }), // tanpa tagihan
    tx({ type: "transfer", from: "budi", to: "bca", amount: 400_000, category: "Pinjaman", date: "2026-11-20" }), // pinjaman tunai
    tx({ type: "debt", from: "bca", to: "budi", amount: 400_000, category: "Budi", date: "2026-12-04" }), // pengembalian pinjaman tunai
  ];
  const dues: DebtDue[] = [
    { id: "d1", pid: "kdv", due: "2026-12-01", amount: 200_000 }, // lunas
    { id: "d2", pid: "kdv", due: "2026-12-05", amount: 150_000 }, // 1 hari lagi
    { id: "d3", pid: "budi", due: "2026-12-04", amount: 400_000 }, // pinjaman tunai → tidak masuk anggaran
  ];
  configureDebt("pay", txs, liabs);
  const lines = [{ id: "M", ym: "2026-12", section: "variable" as const, item: "Makan", sub: "", qty: 1, price: 600_000 }];
  // Pembayaran Utang
  const d = debtPaySummary(dues, txs, "2026-12")!;
  eq("Pembayaran Utang: anggaran = tagihan kecuali pinjaman tunai", d.projected, 350_000);
  eq("Pembayaran Utang: sesuai tagihan = bayar ke Kredivo", d.scheduled, 200_000);
  eq("Pembayaran Utang: STIFIn (tanpa tagihan) dirinci terpisah, termasuk biaya", d.unscheduled, [{ pid: "stifin", amount: 102_500 }]);
  eq("Pembayaran Utang: pengembalian pinjaman tunai bukan pengeluaran", d.actual, 302_500);
  // tidak teranggarkan per kategori (Jajan/jajan digabung) & bayar utang tidak ikut
  const al = allocateActuals(lines, cfBudgetTxs(txs), "2026-12", []);
  eq("Tidak teranggarkan: Jajan + jajan digabung, bayar utang tidak ikut", al.unbudgetedBy.out, [{ category: "jajan", amount: 50_000 }]);
  // candlestick saldo
  eq("Candlestick: buka/tertinggi/terendah/tutup Des", balanceCandles(txs, [{ key: "12", from: "2026-12-01", to: "2027-01-01" }]).map((c) => [c.open, c.high, c.low, c.close]), [[0, 2_000_000, 0, 1_547_500]]); // terendah = saldo awal 0 (sebelum gaji masuk)
  // Sisa Aman (4 Des): kas (saldo BCA Des + mutasi Des) − sisa tagihan (Kredivo 150rb; Budi lunas) − sisa anggaran Makan (500rb)
  const positions = wealthSeries(balances, txs, "2026-12", "2026-12").get("2026-12")!;
  const o = monthOutlook({ ym: "2026-12", today: "2026-12-04", txs, dues, lines, actual: al.actual, positions });
  eq("Sisa Aman: kas − tagihan − anggaran", [o.cash, o.billsLeft, o.budgetLeft, o.safe, o.daysLeft], [1_000_000 + 2_000_000 - 150_000 - 200_000 - 102_500 - 400_000, 150_000, 500_000, 2_147_500 - 150_000 - 500_000, 28]); // pinjaman Nov sebelum saldo BCA dicatat (Des) → tidak ikut
  // rincian tooltip menjumlah ke angka panel
  eq("Rincian Sisa Aman: jumlah per pos/tagihan/anggaran = total", [o.cashItems.reduce((s, c) => s + c.usable, 0), o.debtItems.reduce((s, b) => s + b.left, 0), o.budgetItems.reduce((s, b) => s + b.left, 0)], [o.cash, o.billsLeft, o.budgetLeft]);
  eq("Anggaran Tertutupi Kas: kas cukup → semua tertutup", o.covered.map((c) => c.covered), o.budgetItems.map((b) => b.left));
  // kas kurang: hanya 300rb sesudah tagihan → yang berjatuh tempo dulu, lalu urutan tabel
  {
    const L3: BudgetLine[] = [
      { id: "a", ym: "2026-12", section: "variable", item: "A", sub: "", qty: 1, price: 200_000 },
      { id: "b", ym: "2026-12", section: "variable", item: "B", sub: "", qty: 1, price: 150_000, due: "2026-12-20" },
      { id: "c", ym: "2026-12", section: "variable", item: "C", sub: "", qty: 1, price: 100_000, due: "2026-12-10" },
    ] as BudgetLine[];
    const cashP = positions.filter((p) => p.kind === "asset").map((p) => ({ ...p, amount: 0, locked: 0 }));
    cashP[0] = { ...cashP[0], amount: 300_000 };
    const o3 = monthOutlook({ ym: "2026-12", today: "2026-12-04", txs: [], dues: [], lines: L3, actual: new Map(), positions: cashP });
    eq("Anggaran Tertutupi Kas: urutan jatuh tempo dulu, lalu tabel; sisa sebagian", o3.covered.map((c) => [c.lineId, c.covered]), [["c", 100_000], ["b", 150_000], ["a", 50_000]]);
    // kas 100rb < tagihan Kredivo 150rb → utang tertutup sebagian, anggaran tidak kebagian
    cashP[0] = { ...cashP[0], amount: 100_000 };
    const o4 = monthOutlook({ ym: "2026-12", today: "2026-12-04", txs, dues, lines, actual: al.actual, positions: cashP });
    eq("Kewajiban: kas dipakai untuk tagihan utang dulu", [o4.debtItems.map((b) => [b.left, b.covered]), o4.covered.map((c) => c.covered)], [[[150_000, 100_000]], [0]]);
  }
  // Saran untukmu
  const tips = buildTips({ lang: "id", today: "2026-12-04", txs, dues, budget: lines, dict: [], positions, money: (n) => `Rp${n}`, dayMonth: (s) => s.slice(8), monthName: (m) => m, billName: (b) => b.pid ?? "?" });
  const ids = tips.map((t) => t.id.split(":")[0]);
  eq("Saran: tagihan Kredivo 1 hari lagi", ids.includes("soon"), true);
  eq("Saran: tidak ada tagihan terlambat", ids.includes("late"), false);
  eq("Saran: urut terpenting dulu", tips.map((t) => LEVEL_ORDER.indexOf(t.level)).every((v, i, a) => !i || a[i - 1] <= v), true);
  const late = buildTips({ lang: "id", today: "2026-12-07", txs, dues, budget: lines, dict: [], positions, money: (n) => `Rp${n}`, dayMonth: (s) => s.slice(8), monthName: (m) => m, billName: (b) => b.pid ?? "?" });
  eq("Saran: lewat jatuh tempo → terlambat (penting)", late[0]?.level === "urgent" && late[0].id.startsWith("late:"), true);
  const short = buildTips({ lang: "id", today: "2026-12-04", txs, dues, budget: [{ ...lines[0], price: 5_000_000 }], dict: [], positions, money: (n) => `Rp${n}`, dayMonth: (s) => s, monthName: (m) => m, billName: () => "?" });
  eq("Saran: sisa aman minus → peringatan penting", short.some((t) => t.id.startsWith("short:") && t.level === "urgent"), true);
  eq("Saran: tips umum bergilir 3 per hari", generalTips("id", "2026-12-04").length, 3);
  // Tagihan tunggal: baris berjatuh tempo menerima pembayaran berkategori sama walau Keterangan tak menyebut Sub-item
  const bill = [
    { id: "NET", ym: "2026-12", section: "fixed" as const, item: "Tagihan Internet", sub: "Biznet Home 0D", due: "2026-12-17", qty: 1, price: 166_500 },
    { id: "HIB", ym: "2026-12", section: "other" as const, item: "Lainnya", sub: "Hibah", qty: 1, price: 40_000 },
  ];
  const billTx = [
    tx({ type: "out", from: "bca", amount: 166_500, category: "Tagihan Internet", note: "bayar wifi", date: "2026-12-10" }),
    tx({ type: "in", to: "bca", amount: 1_839, category: "Lainnya", note: "Sisa Saldo BCA", date: "2026-12-01" }),
  ];
  const ab = allocateActuals(bill, billTx, "2026-12", []);
  eq("Tagihan tunggal: bayar wifi masuk ke baris Biznet", ab.actual.get("NET"), 166_500);
  eq("Tagihan tunggal: baris tanpa jatuh tempo (Hibah) tidak menyedot kategori serba-guna", [ab.actual.get("HIB"), ab.unbudgeted.in], [undefined, 1_839]);
}

// ── Tab Kewajiban: proyeksi sisa cicilan per pos (debtForecast) ──
{
  configureDebt("pay", [], new Set());
  const liab = (pid: string, amount: number, installment?: number): Position => ({ pid, kind: "liability", group: "paylater", name: pid, sub: "", category: "", amount, opening: amount, flow: 0, adjust: 0, installment, total: amount, paid: 0, totalFlow: 0, paidFlow: 0 });
  // beberapa pembelian dalam satu pos: tenggat terbuka urut tanggal, tanggal sama digabung, yang lunas hilang
  const b1: FinanceTx = { id: "o1", date: "2026-12-12", type: "debt", from: "kdv", category: "Belanja", amount: 100_000, note: "", credit: { cls: "consumptive", source: "Kredivo", tenor: 2, installment: 50_000, firstDue: "2027-01-12" } };
  const b2: FinanceTx = { ...b1, id: "o2", amount: 30_000, credit: { ...b1.credit!, tenor: 1, installment: 30_000 } };
  const bp = makePayment({ id: "op", date: "2027-01-12", from: "bca", to: "kdv", principal: 30_000, interest: 0, fee: 0, planTx: "o2", category: "", note: "" });
  eq("tenggat terbuka: digabung per tanggal", openDues("kdv", [b1, b2], []), [{ due: "2027-01-12", left: 80_000 }, { due: "2027-02-12", left: 50_000 }]);
  eq("tenggat terbuka: yang sudah dibayar hilang", openDues("kdv", [b1, b2, bp], [{ id: "m", pid: "kdv", due: "2027-03-01", amount: 5_000 }, { id: "z", pid: "lain", due: "2027-01-01", amount: 9 }]), [{ due: "2027-01-12", left: 50_000 }, { due: "2027-02-12", left: 50_000 }, { due: "2027-03-01", left: 5_000 }]);
  const est = debtForecast({ positions: [liab("stf", 550_000, 50_000)], txs: [], dues: [], fromYm: "2026-12" }).lines[0];
  eq("Kewajiban: tanpa jadwal → perkiraan dari kolom Cicilan", [est.estimated, est.values, est.lastYm], [true, [...Array(11).fill(50_000), 0], "2027-10"]);
  const paidNow: FinanceTx = { id: "p0", date: "2026-12-03", type: "debt", to: "stf", category: "STIFIn", amount: 50_000, note: "" };
  const est2 = debtForecast({ positions: [liab("stf", 500_000, 50_000)], txs: [paidNow], dues: [], fromYm: "2026-12" }).lines[0];
  eq("Kewajiban: cicilan bulan ini sudah dibayar → mulai bulan depan", [est2.values[0], est2.values[1], est2.lastYm], [0, 50_000, "2027-10"]);
  const buy: FinanceTx = { id: "buy", date: "2026-10-25", type: "debt", from: "kdv", category: "Belanja", amount: 200_000, note: "", credit: { cls: "consumptive", tenor: 3, installment: 70_000, firstDue: "2026-11-20" } };
  const pay1: FinanceTx = { id: "pay1", date: "2026-11-19", type: "debt", to: "kdv", category: "Kredivo", amount: 70_000, note: "", planTx: "buy", split: { principal: 66_667, interest: 3_333, fee: 0 } };
  const pl = debtForecast({ positions: [liab("kdv", 133_333)], txs: [buy, pay1], dues: [], fromYm: "2026-12" }).lines[0];
  eq("Kewajiban: jadwal cicilan → sisa per bulan, lunas, jatuh tempo berikutnya", [pl.estimated, pl.values.slice(0, 3), pl.lastYm, pl.nextDue], [false, [69_998, 70_002, 0], "2027-01", "2026-12-20"]);
  const due: DebtDue = { id: "d1", pid: "sek", due: "2026-11-15", amount: 30_000 };
  const od = debtForecast({ positions: [liab("sek", 100_000)], txs: [], dues: [due], fromYm: "2026-12" }).lines[0];
  eq("Kewajiban: tagihan lewat jatuh tempo masuk bulan pertama; jadwal kurang → lunas tak diketahui", [od.values[0], od.lastYm], [30_000, null]);
  eq("Kewajiban: tagihan bulan ini (cicilan otomatis)", monthDebtBills([buy, pay1], [], "2026-12"), { amount: 69_999, paid: 1 });
  eq("Kewajiban: bunga & denda tahun berjalan", debtCostYear([buy, pay1], "2026-12"), 3_333);
}

// ── Tab Kekayaan Bersih: laporan perubahan kekayaan bersih (netWorthChange) ──
{
  const items: BalanceItem[] = [
    { id: "bca", pid: "bca", ym: "2026-11", kind: "asset", group: "current", name: "BCA", sub: "", category: "", amount: 1_000_000 },
    { id: "pc", pid: "pc", ym: "2026-11", kind: "asset", group: "productive", name: "PC", sub: "", category: "", amount: 5_000_000 },
    { id: "kdv", pid: "kdv", ym: "2026-11", kind: "liability", group: "paylater", name: "Kredivo", sub: "", category: "", total: 0, paid: 0 },
    { id: "bca2", pid: "bca", ym: "2026-12", kind: "asset", amount: 1_010_000 },
    { id: "pc2", pid: "pc", ym: "2026-12", kind: "asset", amount: 4_800_000 },
    { id: "emas", pid: "emas", ym: "2026-12", kind: "asset", group: "investment", name: "Emas", sub: "", category: "", amount: 50_000 },
  ];
  const nwTx: FinanceTx[] = [
    { id: "i1", date: "2026-12-01", type: "in", to: "bca", category: "Gaji", amount: 500_000, note: "" },
    { id: "o1", date: "2026-12-02", type: "out", from: "bca", category: "Makan", amount: 200_000, note: "" },
    { id: "c1", date: "2026-12-03", type: "debt", from: "kdv", category: "Belanja", amount: 300_000, note: "", credit: { cls: "consumptive" } },
    { id: "p1", date: "2026-12-04", type: "debt", from: "bca", to: "kdv", category: "Kredivo", amount: 110_000, note: "", split: { principal: 100_000, interest: 10_000, fee: 0 } },
  ];
  const ser = wealthSeries(items, nwTx, "2026-11", "2026-12");
  const ch = netWorthChange(ser.get("2026-11")!, ser.get("2026-12")!, nwTx, "2026-12");
  eq("Kekayaan bersih: awal & akhir", [ch.start, ch.end], [6_000_000, 5_850_000]);
  eq("Kekayaan bersih: rincian transaksi (bayar pokok netral, hanya bunga)", ch.tx, { income: 500_000, expense: -200_000, debtNew: -300_000, debtCost: -10_000, other: 0, total: -10_000 });
  eq("Kekayaan bersih: koreksi saldo, perubahan nilai, pos baru", [ch.cashFix, ch.revalue, ch.debtFix, ch.added, ch.closed], [10_000, -200_000, 0, 50_000, 0]);
  eq("Kekayaan bersih: awal + semua baris = akhir", ch.start + ch.tx.total + ch.cashFix + ch.revalue + ch.debtFix + ch.added + ch.closed, ch.end);
  const closedSer = wealthSeries([...items, { id: "x", pid: "pc", ym: "2026-12", kind: "asset", removed: true }], nwTx, "2026-11", "2026-12");
  const ch2 = netWorthChange(closedSer.get("2026-11")!, closedSer.get("2026-12")!, nwTx, "2026-12");
  eq("Kekayaan bersih: pos ditutup = nilai terakhirnya hilang", [ch2.closed, ch2.start + ch2.tx.total + ch2.cashFix + ch2.revalue + ch2.debtFix + ch2.added + ch2.closed === ch2.end], [-5_000_000, true]);
  // buku besar per pos: saldo akhir bulan lalu → koreksi → transaksi → saldo akhir (selalu sama dengan posisi)
  const dec = ser.get("2026-12")!;
  const at = (pid: string) => dec.find((x) => x.pid === pid)!;
  const bcaL = accountLedger(at("bca"), false, nwTx, "2026-12");
  eq("Buku besar: kas (koreksi, masuk, keluar, bayar utang penuh)", [bcaL.start, bcaL.lines.map((l) => [l.kind, l.delta, l.balance]), bcaL.end, bcaL.up, bcaL.down],
    [1_000_000, [["adjust", 10_000, 1_010_000], ["tx", 500_000, 1_510_000], ["tx", -200_000, 1_310_000], ["tx", -110_000, 1_200_000]], 1_200_000, 510_000, 310_000]);
  const kdvL = accountLedger(at("kdv"), false, nwTx, "2026-12");
  eq("Buku besar: utang (belanja menambah sisa, bayar hanya pokok)", [kdvL.start, kdvL.lines.map((l) => [l.kind, l.delta, l.balance]), kdvL.end], [0, [["tx", 300_000, 300_000], ["tx", -100_000, 200_000]], 200_000]);
  const emasL = accountLedger(at("emas"), true, nwTx, "2026-12");
  eq("Buku besar: pos baru mulai dari saldo awalnya, tanpa koreksi", [emasL.start, emasL.lines.length, emasL.end], [50_000, 0, 50_000]);
  const over = wealthSeries(items, [...nwTx, { id: "p2", date: "2026-12-05", type: "debt", from: "bca", to: "kdv", category: "Kredivo", amount: 500_000, note: "" }], "2026-11", "2026-12");
  const overL = accountLedger(over.get("2026-12")!.find((x) => x.pid === "kdv")!, false, nwTx.concat({ id: "p2", date: "2026-12-05", type: "debt", from: "bca", to: "kdv", category: "Kredivo", amount: 500_000, note: "" }), "2026-12");
  eq("Buku besar: lebih bayar dipotong ke sisa 0 lewat baris selisih", [overL.lines.at(-1)!.kind, overL.lines.at(-1)!.balance, overL.end], ["rest", 0, 0]);
}

// ── Uji PIUTANG: aset di luar kas, bukan pengeluaran/pemasukan ──
{
  configureDebt("pay", [], new Set());
  const budi: BalanceItem = { id: "bud", pid: "bud", ym: "2026-11", kind: "asset", group: "receivable", name: "Budi", sub: "", category: "", amount: 0, due: "2026-11-20" };
  const b0: Books = { ...start(), balances: [...start().balances, budi] };
  const tx = (id: string, type: "transfer" | "out", from: string, to: string | undefined, amount: number): FinanceTx => ({ id, date: "2026-11-05", type, from, to, category: "Piutang", amount, note: "" });
  const b1: Books = { ...b0, txs: [...b0.txs, tx("p1", "transfer", "bca", "bud", 500_000)] };
  const b2: Books = { ...b1, txs: [...b1.txs, tx("p2", "transfer", "bud", "bca", 200_000)] };
  const b3: Books = { ...b2, txs: [...b2.txs, tx("p3", "out", "bud", undefined, 300_000)] };
  const [s0, s1, s2, s3] = [b0, b1, b2, b3].map((b) => snap(b, "2026-11"));
  const posOf = (b: Books, m = "2026-11") => wealthSeries(b.balances, b.txs, "2026-11", m).get(m)!;
  const left = (b: Books) => posOf(b).find((p) => p.pid === "bud")!.amount;
  const safe = (b: Books) => monthOutlook({ ym: "2026-11", today: "2026-11-12", txs: [], dues: [], lines: [], actual: new Map(), positions: posOf(b) }).safe;
  eq("Pinjamkan: kas −500 rb, piutang 500 rb, kekayaan & pengeluaran tetap, sisa aman −500 rb", [s1.cash.bca - s0.cash.bca, left(b1), s1.nw - s0.nw, s1.expense - s0.expense, safe(b1) - safe(b0)], [-500_000, 500_000, 0, 0, -500_000]);
  eq("Dibayar sebagian: kas +200 rb, sisa 300 rb, bukan pemasukan", [s2.cash.bca - s1.cash.bca, left(b2), s2.nw - s1.nw, incomeOf(b2.txs.at(-1)!)], [200_000, 300_000, 0, 0]);
  eq("Tidak jadi dibayar: kas tetap, sisa 0, jadi pengeluaran", [s3.cash.bca - s2.cash.bca, left(b3), s3.nw - s2.nw, s3.expense - s2.expense], [0, 0, -300_000, 300_000]);
  eq("Janji bayar terbawa ke bulan berikutnya", posOf(b2, "2026-12").find((p) => p.pid === "bud")!.due, "2026-11-20");
  const saved = (due: unknown) => (cleanFinance({ transactions: [], budget: [], balances: [{ ...budi, due }] } as never) as unknown as { balances: BalanceItem[] }).balances[0];
  eq("Simpan: golongan & janji bayar tetap, tanggal rusak dibuang", [saved("2026-11-20").group, saved("2026-11-20").due, saved("").due, saved("besok").due], ["receivable", "2026-11-20", "", undefined]);
  const lent = (b: Books, today: string) => buildTips({ lang: "id", today, txs: [], dues: [], budget: [], dict: [], positions: posOf(b), money: (n) => `Rp${n}`, dayMonth: (d) => d.slice(8), monthName: (m) => m, billName: (x) => x.pid ?? "?" }).some((t) => t.id.startsWith("lent:"));
  eq("Saran: muncul mulai tanggal janji, hilang bila lunas", [lent(b2, "2026-11-19"), lent(b2, "2026-11-20"), lent(b3, "2026-11-25")], [false, true, false]);
  // menalangi pakai paylater: belanja dengan utang yang asetnya di golongan Piutang
  const pl = must(addPurchase(start(), { ...laptop("productive"), id: "tiket", note: "Tiket Budi", assetGroup: "receivable" }, newId));
  eq("Talangi pakai paylater: masuk Piutang, bukan pengeluaran", [posOf(pl).filter((p) => p.group === "receivable").map((p) => p.amount), snap(pl, "2026-11").expense - snap(start(), "2026-11").expense], [[3_000_000], 0]);
}

// ── Uji DANA TITIPAN (mis. uang sekolah di rekening sendiri): kewajiban "trust", bukan utang, bukan pemasukan/pengeluaran ──
{
  configureDebt("pay", [], new Set()); // cara "pay": titipan tetap bukan pengeluaran karena dicatat sebagai transfer
  const sekolah: BalanceItem = { id: "skl", pid: "skl", ym: "2026-11", kind: "liability", group: "trust", name: "Uang sekolah", sub: "", category: "", total: 0, paid: 0 };
  const b0: Books = { ...start(), balances: [...start().balances, sekolah] };
  const s0 = snap(b0, "2026-11");
  const terima: FinanceTx = { id: "ti", date: "2026-11-05", type: "transfer", from: "skl", to: "bca", category: "Titipan", amount: 1_000_000, note: "" };
  const b1: Books = { ...b0, txs: [...b0.txs, terima] };
  const s1 = snap(b1, "2026-11");
  eq("Titipan diterima: kas +1 jt, titipan 1 jt, kekayaan bersih tetap", [s1.cash.bca - s0.cash.bca, s1.liab, s1.nw - s0.nw], [1_000_000, 1_000_000, 0]);
  eq("Titipan diterima: bukan pemasukan", incomeOf(terima), 0);
  const pakai: FinanceTx = { id: "to", date: "2026-11-10", type: "transfer", from: "bca", to: "skl", category: "Titipan", amount: 400_000, note: "" };
  const b2: Books = { ...b1, txs: [...b1.txs, pakai] };
  const s2 = snap(b2, "2026-11");
  eq("Titipan dipakai: kas −400 rb, sisa titipan 600 rb, pengeluaran tetap", [s2.cash.bca - s1.cash.bca, s2.liab, s2.expense - s1.expense, s2.nw - s1.nw], [-400_000, 600_000, 0, 0]);
  eq("Titipan dipakai: bukan pengeluaran", expenseParts(pakai), []);
  const pos2 = wealthSeries(b2.balances, b2.txs, "2026-11", "2026-11").get("2026-11")!;
  const pos0 = wealthSeries(b0.balances, b0.txs, "2026-11", "2026-11").get("2026-11")!;
  const oo = (positions: Position[]) => monthOutlook({ ym: "2026-11", today: "2026-11-12", txs: [], dues: [], lines: [], actual: new Map(), positions });
  const o0 = oo(pos0), o2 = oo(pos2);
  eq("Sisa aman: kas naik 600 rb tapi titipan 600 rb dikurangkan → sisa aman sama", [o2.cashOwn - o0.cashOwn, o2.trustHeld, o2.safe - o0.safe, o2.cash], [600_000, 600_000, 0, o2.cashOwn - 600_000]);
  eq("Rincian Sisa Aman: pos kas − titipan = kas", o2.cashItems.reduce((s, c) => s + c.usable, 0) - o2.trustHeld, o2.cash);
  // sudah ada di rekening: pos titipan dengan saldo awal 500 rb, tanpa transaksi
  const lama: Books = { ...start(), balances: [...start().balances, { ...sekolah, total: 500_000 }] };
  const sl = snap(lama, "2026-11"), sb = snap(start(), "2026-11");
  const posL = wealthSeries(lama.balances, lama.txs, "2026-11", "2026-11").get("2026-11")!;
  const posB = wealthSeries(start().balances, start().txs, "2026-11", "2026-11").get("2026-11")!;
  eq("Sudah di rekening: kas tetap, kekayaan bersih −500 rb, sisa aman −500 rb", [sl.cash.bca - sb.cash.bca, sl.nw - sb.nw, oo(posL).safe - oo(posB).safe], [0, -500_000, -500_000]);
  const lama2: Books = { ...lama, txs: [...lama.txs, { ...pakai, id: "to2", amount: 200_000 }] };
  const sl2 = snap(lama2, "2026-11");
  eq("Sudah di rekening, pakai 200 rb: pengeluaran 0, sisa titipan 300 rb", [sl2.expense - sl.expense, sl2.liab], [0, 300_000]);
  // tidak dihitung sebagai utang bila memakai himpunan kewajiban tanpa titipan (seperti FinancePage)
  const liabNoTrust = new Set(b2.balances.filter((x) => x.kind === "liability" && !isTrust(x)).map((x) => x.pid));
  eq("Titipan bukan gerak utang", debtFlow(b2.txs, "2026-11", liabNoTrust), { added: 0, paid: 0 });
  eq("Titipan bukan Pemindahan Dana utang", monthMoves(b2.txs, "2026-11", liabNoTrust).debt, 0);
  eq("Golongan kewajiban: trust dikenali, tak dikenal → debt", [groupOf(sekolah), groupOf({ kind: "liability", group: "xyz" as never }), isTrust({ kind: "liability", group: "xyz" as never })], ["trust", "debt", false]);
  // saran: titipan lebih besar dari kas → peringatan
  const bigTrust = posL.map((p) => (p.pid === "skl" ? { ...p, amount: 50_000_000 } : p));
  const tipsT = buildTips({ lang: "id", today: "2026-11-12", txs: [], dues: [], budget: [], dict: [], positions: bigTrust, money: (n) => `Rp${n}`, dayMonth: (d) => d.slice(8), monthName: (m) => m, billName: (b) => b.pid ?? "?" });
  check("Saran: titipan melebihi kas", tipsT.some((t) => t.id.startsWith("trust:")));
  // simpan (validasi server) tidak boleh membuang golongan titipan
  const cleaned = cleanFinance({ transactions: b2.txs, balances: b2.balances, budget: [] } as never) as unknown as { balances: BalanceItem[] };
  eq("Simpan: golongan Dana titipan tetap tersimpan", cleaned.balances.find((x) => x.pid === "skl")?.group, "trust");
  // pemulihan data 2.5.2–2.5.4: pos titipan yang kehilangan golongan → kembali "trust"; pinjaman biasa tidak disentuh
  {
    const lost = b2.balances.map((x) => (x.pid === "skl" ? { ...x, group: undefined } : x));
    const pinjam: BalanceItem = { id: "bd", pid: "bd", ym: "2026-11", kind: "liability", name: "Budi", sub: "", category: "", total: 0, paid: 0 };
    const txsR: FinanceTx[] = [...b2.txs, { id: "pj", date: "2026-11-11", type: "transfer", from: "bd", to: "bca", category: "Pinjaman", amount: 100_000, note: "" }];
    const rep = repairTrust([...lost, pinjam], txsR);
    eq("Pemulihan: pos titipan kembali trust, pinjaman tetap", [rep.find((x) => x.pid === "skl")!.group, rep.find((x) => x.pid === "bd")!.group], ["trust", undefined]);
    check("Pemulihan: data sehat tidak diubah", repairTrust(b2.balances, b2.txs) === b2.balances);
  }
  // baris perubahan bulan berikutnya TANPA group (koreksi saldo / "sudah ada di rekening") → pos tetap golongan titipan
  const ubah: BalanceItem[] = [...b2.balances, { id: "skl2", pid: "skl", ym: "2026-12", kind: "liability", total: 1_500_000 }];
  const posU = wealthSeries(ubah, b2.txs, "2026-12", "2026-12").get("2026-12")!;
  const sklU = posU.find((p) => p.pid === "skl")!;
  eq("Koreksi titipan bulan berikutnya: tetap golongan titipan, sisa = 1,5 jt − 400 rb", [sklU.group, isTrust(sklU), sklU.amount], ["trust", true, 1_100_000]);
  // saran "selisih catatan vs uang nyata": uang titipan tidak boleh menutupi pengeluaran yang belum dicatat
  {
    const real: Books = { balances: [{ id: "k", pid: "k", ym: "2026-11", kind: "asset", group: "current", name: "Kas", sub: "", category: "", amount: 0 }, { ...sekolah }], txs: [
      { id: "g", date: "2026-11-01", type: "in", to: "k", category: "Gaji", amount: 2_000_000, note: "" },
      { id: "t", date: "2026-11-02", type: "transfer", from: "skl", to: "k", category: "Titipan", amount: 1_000_000, note: "" },
    ] };
    // 600 rb dibelanjakan tapi lupa dicatat → kas nyata dikoreksi jadi 2,4 jt (3 jt − 600 rb) lewat baris saldo bulan itu
    const posR = wealthSeries([...real.balances, { id: "k2", pid: "k", ym: "2026-12", kind: "asset", amount: 2_400_000 }], real.txs, "2026-12", "2026-12").get("2026-12")!;
    const balR = [...real.balances, { id: "k2", pid: "k", ym: "2026-12", kind: "asset", amount: 2_400_000 } as BalanceItem];
    const tipsOf = (balances: BalanceItem[], txs: FinanceTx[]) => buildTips({ lang: "id", today: "2026-12-05", txs, dues: [], budget: [], dict: [], positions: wealthSeries(balances, txs, "2026-12", "2026-12").get("2026-12")!, balances, money: (n) => `Rp${n}`, dayMonth: (d) => d.slice(8), monthName: (m) => m, billName: (b) => b.pid ?? "?" });
    const tipsR = tipsOf(balR, real.txs);
    check("Saran selisih: pengeluaran tak tercatat terdeteksi walau ada titipan di kas", tipsR.some((t) => t.id === "gap:2026-12:600"));
    check("Saran selisih: teks menyebut kas seharusnya 3 jt, diisi 2,4 jt", tipsR.some((t) => t.id.startsWith("gap:") && t.text.includes("Rp3000000") && t.text.includes("Rp2400000")));
    // tanpa koreksi manual: saldo awal, titipan "sudah ada di rekening", dan transfer ke aset non-kas BUKAN selisih
    const clean: BalanceItem[] = [
      { id: "k", pid: "k", ym: "2026-11", kind: "asset", group: "current", name: "Kas", sub: "", category: "", amount: 500_000 },
      { id: "e", pid: "e", ym: "2026-11", kind: "asset", group: "productive", name: "Emas", sub: "", category: "", amount: 0 },
      { id: "s", pid: "s", ym: "2026-11", kind: "liability", group: "trust", name: "Sekolah", sub: "", category: "", total: 250_000, paid: 0 },
    ];
    const txC: FinanceTx[] = [
      { id: "g", date: "2026-11-01", type: "in", to: "k", category: "Gaji", amount: 2_000_000, note: "" },
      { id: "b", date: "2026-11-03", type: "transfer", from: "k", to: "e", category: "Investasi", amount: 1_500_000, note: "" },
    ];
    check("Saran selisih: saldo awal + titipan + beli emas tidak memicu peringatan", !tipsOf(clean, txC).some((t) => t.id.startsWith("gap:")));
  }
  configureDebt("buy", [], new Set());
}

// ── kecepatan belanja: baris tanpa anggaran tidak ikut dibagi ──
{
  const l = (id: string, price: number) => ({ id, pid: id, ym: "2026-12", section: "variable" as const, item: id, sub: "", qty: 1, price });
  eq("Terpakai vs anggaran: belanja tanpa anggaran dipisah", budgetUse([l("makan", 198_000), l("hobi", 0)], new Map([["makan", 279_100], ["hobi", 1_106_663]])), { budget: 198_000, used: 279_100, extra: 1_106_663 });
  eq("Terpakai vs anggaran: tanpa anggaran sama sekali", budgetUse([l("hobi", 0)], new Map([["hobi", 5]])), { budget: 0, used: 0, extra: 5 });
}

// ── saran anggaran bulan baru dari aktual bulan lalu ──
{
  const l = (id: string, price: number) => ({ id, key: id, ym: "2026-12", section: "discretionary" as const, item: id, sub: "", qty: 1, price });
  const b = [l("hobi", 0), l("kopi", 50_000), l("buku", 70_000)];
  const tx = (category: string, amount: number, date = "2026-12-20"): FinanceTx => ({ id: category + date, date, type: "out", category, amount, note: "" });
  const txs = [tx("hobi", 1_106_663), tx("kopi", 50_000), tx("hobi", 9, "2027-01-02")];
  const got = (x: typeof b, ym = "2027-01") => Object.fromEntries(budgetSuggest(x, txs, ym));
  eq("Saran anggaran: hanya yang angkanya beda dari bulan lalu", got(b), { hobi: 1_106_663 });
  eq("Saran anggaran: tidak ada di bulan baris itu dibuat", got(b, "2026-12"), {});
  eq("Saran anggaran: hilang setelah diikuti", got(budgetPatch(b, "2027-01", "hobi", { qty: 1, price: 1_106_663 }) as typeof b), {});
  eq("Saran anggaran: hilang setelah dikonfirmasi", got(budgetConfirm(b, "2027-01", ["hobi"]) as typeof b), {});
}

// ── Uji 15 — Pinjaman tunai berjadwal (Pinjam uang + tenor) ──
console.log("\n# Uji 15 — Pinjaman tunai berjadwal");
{
  const kdv: BalanceItem = { id: "kdv", pid: "kdv", ym: "2026-11", kind: "liability", group: "paylater", name: "Kredivo", sub: "", category: "", total: 0, paid: 0 };
  const liabs = new Set(["kdv"]);
  const credit = loanCredit(1_000_000, 380_000, 3, "2027-01-31")!;
  eq("jadwal pinjaman", credit, { cls: "consumptive", tenor: 3, installment: 380_000, firstDue: "2027-01-31" });
  eq("tanpa jadwal / cicilan kurang dari uang diterima → tanpa credit", [loanCredit(1_000_000, 0, 0, ""), loanCredit(1_000_000, 300_000, 3, "2027-01-31")], [undefined, undefined]);
  const loan: FinanceTx = { id: "loan", date: "2026-12-31", type: "transfer", from: "kdv", to: "bca", category: "Pinjaman", amount: 1_000_000, note: "", credit };
  // pos yang sama juga dipakai belanja paylater (pos campuran)
  let b = must(addPurchase({ ...start(), balances: [...start().balances, kdv] }, { id: "hp", date: "2026-12-01", source: "", cls: "consumptive", category: "Elektronik", note: "HP", principal: 300_000, installment: 110_000, tenor: 3, firstDue: "2027-01-10", assetGroup: "personal", liabPid: "kdv" }, newId));
  b = { ...b, txs: [...b.txs, loan] };
  configureDebt("pay", b.txs, liabs);
  eq("pinjaman: bukan pemasukan & bukan pengeluaran", [incomeOf(loan), expenseOf(loan)], [0, 0]);
  eq("tagihan: 3 × 380.000, akhir bulan disesuaikan", planDueRows(b.txs, "2027-03", "").filter((r) => r.planTx === "loan").map((r) => [r.due.due, r.due.amount]), [["2027-01-31", 380_000], ["2027-02-28", 380_000], ["2027-03-31", 380_000]]);
  const nx = planStatus(loan, b.txs).next!;
  eq("isi otomatis cicilan 1: pokok + bunga = 380.000", [nx.principal, nx.interest], [333_334, 46_666]);
  const pay = makePayment({ id: "l1", date: "2027-01-31", from: "bca", to: "kdv", principal: nx.principal, interest: nx.interest, fee: 0, planTx: "loan", category: "Kredivo", note: "" });
  const hp1 = makePayment({ id: "h1", date: "2027-01-10", from: "bca", to: "kdv", principal: 100_000, interest: 10_000, fee: 0, planTx: "hp", category: "Kredivo", note: "" });
  b = { ...b, txs: [...b.txs, pay, hp1] };
  configureDebt("pay", b.txs, liabs);
  eq("pos campuran: bayar pinjaman hanya bunga yang jadi pengeluaran (tidak dobel)", expenseParts(pay), [{ amount: nx.interest, category: "Biaya utang" }]);
  eq("pos campuran: cicilan belanja tetap pengeluaran", expenseOf(hp1), 110_000);
  eq("anggaran Pembayaran Utang tidak memuat pokok pinjaman", debtPaySummary([], b.txs, "2027-01")!.projected, 110_000);
  eq("cicilan maju", planStatus(loan, b.txs).paid, 1);
  eq("pinjaman yang sudah dicicil tidak bisa dihapus", deleteTx(b, "loan"), { error: "delBlocked" });
  // pinjaman lama tanpa jadwal: pembayaran tertaut bukan pengeluaran, dan tetap melunasi tagihan manual
  const old: FinanceTx = { ...loan, id: "old", credit: undefined };
  const oldPay: FinanceTx = { ...pay, id: "o1", planTx: "old", amount: 200_000, split: undefined };
  const mix = [...b.txs.filter((t) => t.id !== "loan" && t.id !== "l1"), old, oldPay];
  configureDebt("pay", mix, liabs);
  eq("pinjaman tanpa jadwal di pos campuran: pokok bukan pengeluaran", expenseOf(oldPay), 0);
  eq("… dan tagihan manualnya lunas", dueStatus([{ id: "m", pid: "kdv", due: "2027-01-31", amount: 200_000 }], mix, "2027-01", "")[0].state, "paid");
  // pinjaman berjadwal tidak mengubah arti pembayaran lama ke pos yang sama
  const prior: FinanceTx = { id: "p0", date: "2026-12-05", type: "debt", from: "bca", to: "kdv", category: "Kredivo", amount: 50_000, note: "" };
  configureDebt("pay", [prior, loan], liabs);
  eq("pembayaran utang lama tetap pengeluaran sesudah meminjam di pos itu", expenseOf(prior), 50_000);
  // tabel utang: total termasuk bunga (KrediFazz 470.000 → 3 × 179.670 = 539.010)
  const kf: FinanceTx = { ...loan, id: "kf", amount: 470_000, credit: loanCredit(470_000, 179_670, 3, "2027-01-31") };
  eq("bunga terjadwal: 69.010, belum dibayar", planInterest("kdv", [kf]), { total: 69_010, paid: 0 });
  const k1 = planStatus(kf, [kf]).next!;
  const kp = makePayment({ id: "k1", date: "2027-01-31", from: "bca", to: "kdv", principal: k1.principal, interest: k1.interest, fee: 0, planTx: "kf", category: "", note: "" });
  eq("sesudah 1 cicilan: sisa = 2 × 179.670", 470_000 - k1.principal + 69_010 - planInterest("kdv", [kf, kp]).paid, 359_340);
  const early = makePayment({ id: "k2", date: "2027-02-01", from: "bca", to: "kdv", principal: 470_000 - k1.principal, interest: 0, fee: 0, planTx: "kf", category: "", note: "" });
  eq("dilunasi lebih cepat: sisa bunga tidak ditagih", planInterest("kdv", [kf, kp, early]), { total: k1.interest, paid: k1.interest });
  eq("pos tanpa jadwal: tanpa bunga", planInterest("kdv", [old]), { total: 0, paid: 0 });
  const saved = cleanFinance({ transactions: b.txs, balances: b.balances }).transactions as FinanceTx[];
  eq("simpan–muat: jadwal pinjaman utuh", saved.find((t) => t.id === "loan")!.credit, credit);
}

// ── DISISIHKAN: transfer bertanda baris anggaran ──
{
  configureDebt("pay", [], new Set());
  const bal = [
    { id: "m", pid: "main", ym: "2027-01", kind: "asset", group: "current", name: "BCA", amount: 1_000_000 },
    { id: "s", pid: "self", ym: "2027-01", kind: "asset", group: "current", name: "Self-care", amount: 0 },
    { id: "d", pid: "depo", ym: "2027-01", kind: "asset", group: "noncurrent", name: "Luar kas", amount: 0 },
  ] as BalanceItem[];
  const bud = [
    { id: "SK", ym: "2027-01", section: "variable", item: "Self-care", sub: "Skin-care", qty: 1, price: 90_000 },
    { id: "HR", ym: "2027-01", section: "variable", item: "Self-care", sub: "Hair-care", qty: 1, price: 90_000 },
  ] as BudgetLine[];
  let n = 0;
  const mv = (date: string, from: string, to: string, amount: number, aside?: FinanceTx["aside"]): FinanceTx => ({ id: "a" + ++n, date, type: "transfer", from, to, category: "Transfer", amount, note: "", ...(aside ? { aside } : {}) });
  const buy = (date: string, from: string, amount: number, note = "Skin-care"): FinanceTx => ({ id: "a" + ++n, date, type: "out", from, category: "Self-care", amount, note });
  const at = (txs: FinanceTx[], ym = "2027-01", budget = bud) => {
    const positions = wealthSeries(bal, txs, ym, ym).get(ym)!;
    const lines = budgetAt(budget, ym).lines;
    const { actual } = allocateActuals(lines, txs, ym, []);
    const aside = setAside(budget, txs, ym, positions, []);
    const o = monthOutlook({ ym, today: ym + "-10", txs, dues: [], lines, actual, positions, aside });
    return { a: actual.get("SK") ?? 0, held: aside.get("SK")?.held ?? 0, saved: aside.get("SK")?.fromSaved ?? 0, safe: o.safe, o };
  };
  const pick = (r: ReturnType<typeof at>) => [r.a, r.held, r.saved, r.safe];
  const put = mv("2027-01-02", "main", "self", 90_000, { line: "SK" });
  eq("Disisihkan: awal bulan", pick(at([])), [0, 0, 0, 820_000]);
  eq("Disisihkan: transfer bertanda bukan Aktual, Sisa Aman tetap", pick(at([put])), [0, 90_000, 0, 820_000]);
  eq("Disisihkan: transfer biasa tetap netral", pick(at([mv("2027-01-02", "main", "self", 90_000)])), [0, 0, 0, 820_000]);
  eq("Disisihkan: belanja dari pos itu tidak dobel", pick(at([put, buy("2027-01-03", "self", 60_000)])), [60_000, 30_000, 0, 820_000]);
  eq("Disisihkan: hari yang sama, belanja tercatat lebih dulu", pick(at([buy("2027-01-02", "self", 60_000), put])), [60_000, 30_000, 0, 820_000]);
  eq("Disisihkan: belanja dari pos lain tidak mengurangi", pick(at([put, buy("2027-01-03", "main", 60_000)])).slice(0, 2), [60_000, 90_000]);
  eq("Disisihkan: belanja baris lain dari pos itu dibatasi saldo", at([put, buy("2027-01-03", "self", 50_000, "Hair-care")]).held, 40_000);
  eq("Disisihkan: diambil kembali", pick(at([put, mv("2027-01-04", "self", "main", 90_000, { line: "SK", back: true })])), [0, 0, 0, 820_000]);
  eq("Disisihkan: uangnya dipindah tanpa tanda → tidak dihitung lagi", pick(at([put, mv("2027-01-04", "self", "main", 90_000)])), [0, 0, 0, 820_000]);
  eq("Disisihkan: di luar kas tidak dipotong dua kali", pick(at([mv("2027-01-02", "main", "depo", 90_000, { line: "SK" })])), [0, 90_000, 0, 820_000]);
  eq("Disisihkan: melebihi anggaran → semuanya dicadangkan", pick(at([mv("2027-01-02", "main", "self", 200_000, { line: "SK" })])), [0, 200_000, 0, 710_000]);
  eq("Bulan depan: terbawa, belanjanya ditandai dari simpanan", pick(at([put, buy("2027-02-03", "self", 60_000)], "2027-02")), [60_000, 30_000, 60_000, 820_000]);
  const gone = at([put], "2027-02", budgetRemove(bud, "2027-02", "SK"));
  eq("Baris dihapus: uangnya tetap dicadangkan", [gone.held, gone.safe], [90_000, 820_000]);
  const r = at([put]).o;
  eq("Rincian anggaran = total", [r.budgetItems.reduce((s, b) => s + b.left, 0), r.covered.every((c) => c.covered === c.left)], [r.budgetLeft, true]);
  const back = mv("2027-01-04", "self", "main", 1, { line: "SK", back: true });
  // pos yang membiayai baris: kebutuhan per pos
  const fund = bud.map((l) => ({ ...l, pos: "self" }));
  const needs = (txs: FinanceTx[], b: BudgetLine[], ym = "2027-01") => {
    const positions = wealthSeries(bal, txs, ym, ym).get(ym)!, lines = budgetAt(b, ym).lines;
    return posNeeds(lines, allocateActuals(lines, txs, ym, []).actual, setAside(b, txs, ym, positions, []), positions).map((n) => [n.pid, n.need, n.balance, n.short]);
  };
  eq("Pos anggaran: Aktual, Disisihkan, Sisa Aman tidak berubah", pick(at([put, buy("2027-01-03", "main", 60_000)], "2027-01", fund)), pick(at([put, buy("2027-01-03", "main", 60_000)])));
  eq("Kebutuhan per pos: tanpa pos = kosong", needs([], bud), []);
  eq("Kebutuhan per pos: dijumlahkan lalu dibandingkan satu saldo", needs([put], fund), [["self", 180_000, 90_000, 90_000]]);
  eq("Kebutuhan per pos: turun sesudah belanja", needs([put, buy("2027-01-03", "self", 60_000)], fund), [["self", 120_000, 30_000, 90_000]]);
  eq("Kebutuhan per pos: sisihan di pos lain tidak perlu ditransfer lagi", needs([mv("2027-01-02", "main", "depo", 90_000, { line: "SK" })], fund), [["self", 90_000, 0, 90_000]]);
  eq("Kebutuhan per pos: sisihan baris lain ikut memakai saldo", needs([put], [bud[0], { ...bud[1], pos: "self" }]), [["self", 180_000, 90_000, 90_000]]);
  eq("Pos anggaran terbawa ke bulan depan, bisa dikosongkan", [budgetAt(fund, "2027-02").lines.map((l) => l.pos), budgetAt(budgetPatch(fund, "2027-02", "SK", { pos: undefined }), "2027-03").lines.map((l) => l.pos ?? null)], [["self", "self"], [null, "self"]]);
  eq("simpan–muat: pos anggaran utuh", (cleanFinance({ budget: fund }).budget as BudgetLine[]).map((l) => l.pos), ["self", "self"]);
  eq("simpan–muat: tanda disisihkan utuh", (cleanFinance({ transactions: [put, back] }).transactions as FinanceTx[]).map((t) => t.aside), [{ line: "SK" }, { line: "SK", back: true }]);
}

// ── hitungan di isian jumlah ──
for (const [s, want] of [
  ["=5600+59500", 65100], ["=5.600 + 59.500", 65100], ["=(10000+5000)*2", 30000], ["=100000-10000*2", 80000], ["=100000/3", 33333], ["=2,5x10.000", 25000],
  ["=100000*11%", 11000], ["=1000×0,125", 125], ["=-500+1500", 1000], ["=65100", 65100],
  ["=", null], ["=5600+", null], ["=(5600", null], ["=5/0", null], ["=100-500", null], ["=12abc", null], ["=5600 59500*", null],
] as const) check(`Hitungan ${s} → ${want}`, formula(s) === want && parseRupiah(s) === (want ?? 0));
check("Jumlah biasa tetap terbaca sama", parseRupiah("Rp12.500,00") === 12500 && parseRupiah("12,500.50") === 12501 && parseRupiah("5600+59500") === 560059500);

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
