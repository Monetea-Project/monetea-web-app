// Uji reksadana: unit × NAB, modal rata-rata, transaksi diproses, jual, cocokkan, simpan, dan pengaman versi lama.
// Jalankan: npm run test:fund   (data buatan; tidak menyentuh vault mana pun)
import { cleanFinance } from "../server/finance-clean.ts";
import { wealthSeries, type BalanceItem } from "../src/lib/finance.ts";
import { investReport } from "../src/lib/finance-invest.ts";
import { netWorthChange } from "../src/lib/finance-networth.ts";
import { readFunds, readNavs } from "../src/lib/fund-source.ts";
import { addPlain, applyNav, buyFund, confirmUnits, fundBackup, fundBook, fundFailed, holdFund, matchUnits, parseUnits, restoreFunds, revalueFunds, sellFund, setPrice, type FundBooks, type FundResult } from "../src/lib/finance-fund.ts";

let pass = 0, fail = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → dapat ${JSON.stringify(got)}, harusnya ${JSON.stringify(want)}`}`);
};
const must = (r: FundResult): FundBooks => { if (fundFailed(r)) throw new Error("gagal: " + r.error); return r; };
const NOW = "2026-12";
const settle = (b: FundBooks): FundBooks => ({ ...b, balances: revalueFunds(b.balances, b.txs, NOW) });
const nav = (b: FundBooks, pid: string, list: [string, number][]) => settle({ ...b, balances: applyNav(b.balances, pid, list.map(([date, n]) => ({ date, nav: n })), NOW) });
const posOf = (b: FundBooks, ym: string, pid: string) => wealthSeries(b.balances, b.txs, "0000-00", NOW).get(ym)?.find((p) => p.pid === pid);
const report = (b: FundBooks, ym = NOW) => {
  const series = wealthSeries(b.balances, b.txs, "0000-00", NOW);
  return investReport(series, b.txs, ym, new Map([...new Set(b.balances.filter((x) => x.fund).map((x) => x.pid))].map((p) => [p, fundBook(b.balances, b.txs, p, ym)!])));
};
const start: FundBooks = { balances: [{ id: "bca", pid: "bca", ym: "2026-10", kind: "asset", group: "current", name: "BCA", sub: "", category: "", amount: 10_000_000 }], txs: [] };
const product = { id: "RD42", name: "Contoh Pasar Uang Syariah", category: "Reksadana Pasar Uang", sharia: true, nav: 1000, navDate: "2026-10-05" };
const buy = (b: FundBooks, id: string, date: string, amount: number, units?: number, pid?: string) =>
  settle(must(buyFund(b, { id, ts: date + "T03:00:00.000Z", pid, newPid: "rd", product: pid ? undefined : product, date, from: "bca", amount, units, note: "Beli" })));

console.log("— Beli, diproses, lalu unit masuk");
let b = buy(start, "t1", "2026-10-05", 1_000_000);
eq("kas langsung turun", posOf(b, "2026-10", "bca")?.amount, 9_000_000);
eq("nilai selama diproses = uang yang disetor", posOf(b, "2026-10", "rd")?.amount, 1_000_000);
eq("satu transaksi menunggu unit", fundBook(b.balances, b.txs, "rd", NOW)?.waiting.map((t) => t.id), ["t1"]);
eq("tidak ada untung palsu selama diproses", [report(b).rows[0].gain, report(b).rows[0].monthGain], [0, 0]);
b = settle(must(confirmUnits(b, "t1", 1000)));
eq("unit masuk", [fundBook(b.balances, b.txs, "rd", NOW)?.waiting.length, fundBook(b.balances, b.txs, "rd", NOW)?.months.at(-1)?.units], [0, 1000]);

console.log("— NAB per bulan");
b = nav(b, "rd", [["2026-10-30", 1010], ["2026-11-27", 1020], ["2026-12-28", 1030.5]]);
eq("Oktober memakai NAB akhir Oktober", posOf(b, "2026-10", "rd")?.amount, 1_010_000);
eq("November", posOf(b, "2026-11", "rd")?.amount, 1_020_000);
eq("Desember", posOf(b, "2026-12", "rd")?.amount, 1_030_500);
eq("modal, untung, hasil bulan ini", [report(b).rows[0].capital, report(b).rows[0].gain, report(b).rows[0].monthGain], [1_000_000, 30_500, 10_500]);
eq("hasil bulan pertama ikut terhitung", report(b, "2026-10").rows[0].monthGain, 10_000);
eq("jumlah hasil tiap bulan = total untung", report(b).rows[0].history.reduce((s, h) => s + h.gain, 0), 30_500);
eq("hitung ulang tanpa perubahan mengembalikan data yang sama", revalueFunds(b.balances, b.txs, NOW) === b.balances, true);
eq("NAB lama tidak menimpa yang baru", applyNav(b.balances, "rd", [{ date: "2026-12-01", nav: 5 }], NOW) === b.balances, true);
eq("NAB yang sama tidak mengubah apa pun", applyNav(b.balances, "rd", [{ date: "2026-10-30", nav: 1010 }, { date: "2026-11-27", nav: 1020 }, { date: "2026-12-28", nav: 1030.5 }], NOW) === b.balances, true);
const s = wealthSeries(b.balances, b.txs, "0000-00", NOW);
const ch = netWorthChange(s.get("2026-11")!, s.get("2026-12")!, b.txs, "2026-12");
eq("kekayaan bersih naik sebesar naiknya NAB", [ch.end - ch.start, ch.revalue], [10_500, 10_500]);

console.log("— Beli lagi, jual, untung terealisasi");
b = buy(b, "t2", "2026-12-10", 2_061_000, 2000, "rd");
eq("unit & modal bertambah", [report(b).rows[0].fund?.now.units, report(b).rows[0].capital], [3000, 3_061_000]);
eq("nilai = 3000 × 1030,5", report(b).rows[0].value, 3_091_500);
eq("jual melebihi unit ditolak", sellFund(b, { id: "x", ts: "", pid: "rd", date: "2026-12-29", to: "bca", amount: 1, units: 3000.1, note: "" }), { error: "tooMany" });
b = settle(must(sellFund(b, { id: "t3", ts: "2026-12-29T03:00:00.000Z", pid: "rd", date: "2026-12-29", to: "bca", amount: 1_545_750, units: 1500, note: "Jual" })));
eq("setelah jual separuh: unit, modal, nilai", [report(b).rows[0].fund?.now.units, report(b).rows[0].capital, report(b).rows[0].value], [1500, 1_530_500, 1_545_750]);
eq("untung terealisasi", report(b).rows[0].fund?.now.realized, 15_250);
eq("kas menerima uangnya", posOf(b, "2026-12", "bca")?.amount, 10_000_000 - 1_000_000 - 2_061_000 + 1_545_750);
const all = settle(must(sellFund(b, { id: "t4", ts: "2026-12-30T03:00:00.000Z", pid: "rd", date: "2026-12-30", to: "bca", amount: 1_545_750, units: 1500, note: "Jual" })));
eq("jual habis: unit, modal, nilai nol", [report(all).rows[0].fund?.now.units, report(all).rows[0].capital, report(all).rows[0].value], [0, 0, 0]);
const del = settle({ ...b, txs: b.txs.filter((t) => t.id !== "t3") });
eq("transaksi jual dihapus: nilai kembali", report(del).rows[0].value, 3_091_500);

const own0 = () => settle(must(holdFund(start, { newPid: "rd", product, ym: NOW, units: 500, cost: 500_000 })));
console.log("— Cocokkan");
const m = settle(must(matchUnits(b, "rd", NOW, 1500.1234)));
eq("unit sama dengan aplikasi reksadana", report(m).rows[0].fund?.now.units, 1500.1234);
eq("nilai ikut", report(m).rows[0].value, Math.round(1500.1234 * 1030.5));
const totalGain = (x: FundBooks) => report(x).rows[0].gain + report(x).rows[0].fund!.now.realized;
eq("total untung bergeser persis selisih unit × NAB (tidak dobel)", totalGain(m) - totalGain(b), Math.round(0.1234 * 1030.5));
eq("tanpa penjualan bulan itu modal tidak berubah", report(settle(must(matchUnits(own0(), "rd", NOW, 501)))).rows[0].capital, 500_000);
eq("bulan lalu tidak berubah", posOf(m, "2026-11", "rd")?.amount, 1_020_000);

console.log("— Sudah punya & menghubungkan pos lama");
const own = settle(must(holdFund(start, { newPid: "rd", product: { ...product, nav: 1100, navDate: "2026-12-28" }, ym: NOW, units: 500.5, cost: 500_000 })));
eq("nilai, modal, untung", [report(own).rows[0].value, report(own).rows[0].capital, report(own).rows[0].gain], [550_550, 500_000, 50_550]);
eq("untung lama tidak dianggap hasil bulan ini", report(own).rows[0].monthGain, 0);
eq("kas tidak tersentuh", posOf(own, NOW, "bca")?.amount, 10_000_000);
const manual: FundBooks = {
  balances: [...start.balances, { id: "old", pid: "old", ym: "2026-10", kind: "asset", group: "investment", name: "Bibit", sub: "", category: "RDPU", amount: 400_000 }],
  txs: [{ id: "o1", date: "2026-12-03", type: "transfer", from: "bca", to: "old", category: "Transfer", amount: 100_000, note: "" }],
};
const linked = settle(must(holdFund(manual, { pid: "old", newPid: "zz", product: { ...product, nav: 1100, navDate: "2026-12-28" }, ym: NOW, units: 500, cost: 520_000 })));
eq("pos lama terhubung: nilai & modal", [report(linked).rows[0].value, report(linked).rows[0].capital], [550_000, 520_000]);
eq("transfer bulan itu tidak dianggap menunggu unit", report(linked).rows[0].fund?.waiting.length, 0);
eq("riwayat sebelum dihubungkan tetap", posOf(linked, "2026-11", "old")?.amount, 400_000);

console.log("— Batas & galat");
eq("beli sebelum pos ada ditolak", buyFund(b, { id: "x", ts: "", pid: "rd", newPid: "", date: "2026-09-01", from: "bca", amount: 1, note: "" }), { error: "date" });
const blank = { id: "x", ts: "", newPid: "rd", product, date: "2026-12-01", note: "" };
eq("pos kas kosong & nominal kosong punya galat sendiri", [buyFund(start, { ...blank, from: "", amount: 5 }), buyFund(start, { ...blank, from: "bca", amount: 0 })], [{ error: "cash" }, { error: "amount" }]);
eq("unit nol ditolak", confirmUnits(buy(start, "t1", "2026-10-05", 1000), "t1", 0), { error: "units" });
const noNav = settle(must(buyFund(start, { id: "n", ts: "", newPid: "rd", product: { id: "manual", name: "X", category: "" }, date: "2026-12-01", from: "bca", amount: 750_000, units: 700, note: "" })));
eq("tanpa NAB: nilai = modal, bukan nol", report(noNav).rows[0].value, 750_000);
const closed = settle({ ...b, balances: [...b.balances.filter((r) => !(r.pid === "rd" && r.ym >= NOW)), { id: "z", pid: "rd", ym: NOW, kind: "asset", removed: true } as BalanceItem] });
eq("pos ditutup tidak hidup lagi", posOf(closed, NOW, "rd"), undefined);

console.log("— Emas, saham, dan aset lain");
const gold = { id: "gold", name: "BSI", sub: "E-mas", category: "Logam Mulia", nav: 2_100_000, navDate: "2026-12-30" };
const g1 = settle(must(buyFund(start, { id: "g", ts: "", newPid: "au", product: gold, date: "2026-11-10", from: "bca", amount: 1_000_000, units: 0.5, note: "" })));
eq("emas: bulan beli memakai modal, bulan ini harga terbaru", [posOf(g1, "2026-11", "au")?.amount, posOf(g1, NOW, "au")?.amount], [1_000_000, 1_050_000]);
eq("emas: keterangan ikut tersimpan", [report(g1).rows[0].name, report(g1).rows[0].sub], ["BSI", "E-mas"]);
const g2 = settle(must(setPrice(g1, { pid: "au", id: "gold-own", nav: 2_000_000, date: "2026-12-30" })));
eq("emas: ganti ke harga sendiri", [report(g2).rows[0].fund?.id, posOf(g2, NOW, "au")?.amount, report(g2, "2026-11").rows[0].fund?.id], ["gold-own", 1_000_000, "gold"]);
eq("harga nol ditolak", setPrice(g1, { pid: "au", nav: 0, date: "2026-12-30" }), { error: "price" });
const bsi: FundBooks = { ...start, balances: [...start.balances, { id: "bsi", pid: "bsi", ym: NOW, kind: "asset", group: "investment", name: "BSI", sub: "E-mas", category: "Logam Mulia", amount: 49_786 }] };
const g3 = settle(must(holdFund(bsi, { pid: "bsi", newPid: "", product: gold, ym: NOW, units: 0.02, cost: 50_000 })));
eq("emas: pos lama dilengkapi tanpa dobel", [report(g3).rows.length, report(g3).value, report(g3).capital], [1, 42_000, 50_000]);
const plain = { id: "p", ts: "", newPid: "dep", name: "BSI", sub: "Deposito", category: "Deposito", date: "2026-12-05", amount: 2_000_000, note: "" };
const p1 = settle(must(addPlain(start, { ...plain, from: "bca" })));
eq("deposito dari kas: kas turun, kekayaan tetap", [posOf(p1, NOW, "bca")?.amount, posOf(p1, NOW, "dep")?.amount, report(p1).capital, report(p1).rows[0].fund], [8_000_000, 2_000_000, 2_000_000, undefined]);
eq("deposito yang sudah punya: tanpa transaksi", [must(addPlain(start, plain)).txs.length, report(must(addPlain(start, plain))).value], [0, 2_000_000]);
eq("setoran tambahan ke pos lama", posOf(must(addPlain(p1, { ...plain, id: "p2", pid: "dep", from: "bca", amount: 500_000 })), NOW, "dep")?.amount, 2_500_000);
eq("setoran sebelum posnya ada ditolak", addPlain(p1, { ...plain, pid: "dep", from: "bca", date: "2026-11-01" }), { error: "date" });
const gs = cleanFinance({ transactions: g2.txs, balances: g2.balances }) as unknown as { transactions: FundBooks["txs"]; balances: BalanceItem[] };
eq("emas lolos validasi simpan", report({ balances: gs.balances, txs: gs.transactions }).rows[0], report(g2).rows[0]);

console.log("— Simpan & versi lama");
const saved = cleanFinance({ transactions: b.txs, balances: b.balances }) as unknown as { transactions: FundBooks["txs"]; balances: BalanceItem[] };
const sb = { balances: saved.balances, txs: saved.transactions };
eq("lolos validasi simpan tanpa kehilangan unit", report(sb).rows[0], report(b).rows[0]);
eq("status syariah ikut tersimpan", saved.balances.find((r) => r.fund)?.sharia, true);
const strip = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([k]) => !["fund", "sharia", "units", "cost", "nav", "navDate"].includes(k))) as T;
const old = { balances: b.balances.map(strip), txs: b.txs.map(strip) };
eq("versi lama tetap menampilkan nilai yang benar", posOf(old, NOW, "rd")?.amount, 1_545_750);
eq("unit yang dibuang versi lama dipulihkan", report(settle(restoreFunds(old, fundBackup(b)))).rows[0], report(b).rows[0]);
eq("data yang masih punya unit tidak disentuh", restoreFunds(b, fundBackup(m)) === b, true);
eq("salinan milik vault lain tidak dipakai", restoreFunds(start, fundBackup(b)) === start, true);
const edited = { ...old, txs: old.txs.map((t) => (t.id === "t2" ? { ...t, amount: 5 } : t)) };
eq("transaksi yang nominalnya diubah kembali menunggu unit", restoreFunds(edited, fundBackup(b)).txs.find((t) => t.id === "t2")?.units, undefined);

console.log("— Membaca angka & sumber");
eq("format unit", ["1.234,5678", "1,234.5678", "812.3456", "812,3456", "1.234", "1.234.567", "0.123", "1000"].map(parseUnits), [1234.5678, 1234.5678, 812.3456, 812.3456, 1234, 1234567, 0.123, 1000]);
eq("bukan angka", [Number.isNaN(parseUnits("")), Number.isNaN(parseUnits("abc")), Number.isNaN(parseUnits("-5"))], [true, true, true]);
const raw = { id: "A", name: "Satu", other_names: ["Uno"], manager: "M", type: "Saham", currency: "IDR", sharia: null, active: true, nav: 10.5, nav_date: "2026-12-28", sources: { bibit: ["x"] } };
eq("daftar: dolar, nonaktif, dan benchmark dibuang; syariah null dipertahankan", readFunds([raw, { ...raw, id: "B", currency: "USD" }, { ...raw, id: "C", active: false }, { ...raw, id: "D", type: "Benchmark" }]).map((f) => [f.id, f.sharia, f.bibit]), [["A", null, true]]);
eq("CSV NAB", readNavs("date,nav,source\n2026-12-23,1372.05,bareksa\nrusak\n2026-12-28,1372.94,bareksa\n"), [{ date: "2026-12-23", nav: 1372.05 }, { date: "2026-12-28", nav: 1372.94 }]);

console.log(`\n${pass} lolos, ${fail} gagal`);
if (fail) process.exit(1);
