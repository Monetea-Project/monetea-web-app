// Uji reksadana: unit × NAB, modal rata-rata, transaksi diproses, jual, cocokkan, simpan, dan pengaman versi lama.
// Jalankan: npm run test:fund   (data buatan; tidak menyentuh vault mana pun)
import { cleanFinance } from "../server/finance-clean.ts";
import { wealthSeries, type BalanceItem } from "../src/lib/finance.ts";
import { investReport } from "../src/lib/finance-invest.ts";
import { buildFinanceExport, toCsvFile } from "../src/lib/finance-export.ts";
import { DICT } from "../src/lib/i18n.ts";
import { moneyWeighted } from "../src/lib/money-weighted.ts";
import { netWorthChange } from "../src/lib/finance-networth.ts";
import { readFunds, readNavs } from "../src/lib/fund-source.ts";
import { addPlain, addYield, applyNav, buyFund, confirmUnits, editMove, editOpening, fundBackup, fundBook, fundFailed, holdFund, matchedAfter, matchUnits, opening, parseUnits, redeemPlain, restoreFunds, revalueFunds, sellFund, setPrice, setTerms, switchFund, type FundBooks, type FundResult } from "../src/lib/finance-fund.ts";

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
/** baris laporan tanpa transaksi mentahnya (urutan kolomnya berubah saat disimpan) */
const flat = (r: ReturnType<typeof report>["rows"][number]) => ({ ...r, fund: r.fund && { ...r.fund, moves: r.fund.moves.map((m) => [m.tx.id, m.units]) } });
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
eq("emas lolos validasi simpan", flat(report({ balances: gs.balances, txs: gs.transactions }).rows[0]), flat(report(g2).rows[0]));

console.log("— Koreksi & pindah produk");
const c1 = buy(start, "c1", "2026-11-05", 1_000_000, 100);
const now = (x: FundBooks, pid = "rd") => { const m = fundBook(x.balances, x.txs, pid, NOW)!.months.at(-1)!; return [m.units, m.cost, m.pending, m.realized]; };
eq("unit salah ketik diubah langsung", now(settle(must(editMove(c1, { txId: "c1", pid: "rd", units: 1000, amount: 1_000_000 })))), [1000, 1_000_000, 0, 0]);
eq("nominal ikut diubah, kas menyesuaikan", posOf(settle(must(editMove(c1, { txId: "c1", pid: "rd", units: 900, amount: 900_000 }))), NOW, "bca")?.amount, 9_100_000);
const c2 = settle(must(sellFund(must(editMove(c1, { txId: "c1", pid: "rd", units: 1000, amount: 1_000_000 })), { id: "s", ts: "z", pid: "rd", date: "2026-12-01", to: "bca", amount: 660_000, units: 600, note: "" })));
eq("koreksi yang membuat unit minus ditolak", editMove(c2, { txId: "c1", pid: "rd", units: 500, amount: 1_000_000 }), { error: "tooMany" });
eq("koreksi penjualan melebihi unit ditolak", editMove(c2, { txId: "s", pid: "rd", units: 1001, amount: 660_000 }), { error: "tooMany" });
eq("koreksi penjualan", now(settle(must(editMove(c2, { txId: "s", pid: "rd", units: 500, amount: 550_000 })))), [500, 500_000, 0, 50_000]);
const mt = settle(must(matchUnits(c1, "rd", NOW, 120)));
eq("bulan cocokan sesudahnya ketahuan", [matchedAfter(mt.balances, "rd", "2026-11"), matchedAfter(c1.balances, "rd", "2026-11")], [NOW, undefined]);
const o1 = settle(must(holdFund(start, { newPid: "rd", product, ym: NOW, units: 10, cost: 5_000 })));
eq("angka awal dibaca & diubah", [opening(o1, "rd"), now(settle(must(editOpening(o1, { pid: "rd", units: 12, cost: 11_000 }))))], [{ ym: NOW, units: 10, cost: 5_000, within: 0 }, [12, 11_000, 0, 0]]);
const withTx: FundBooks = { balances: [...start.balances, { id: "old", pid: "old", ym: "2026-10", kind: "asset", group: "investment", name: "Lama", sub: "", category: "", amount: 0 }], txs: [{ id: "w", date: "2026-12-02", type: "transfer", from: "bca", to: "old", category: "Transfer", amount: 300_000, note: "" }] };
const o2 = settle(must(holdFund(withTx, { pid: "old", newPid: "", product, ym: NOW, units: 500, cost: 500_000 })));
eq("angka awal pos lama memuat setoran bulan itu", [opening(o2, "old")?.cost, now(settle(must(editOpening(o2, { pid: "old", units: 500, cost: 450_000 }))), "old")], [500_000, [500, 450_000, 0, 0]]);
const base2 = nav(buy(start, "b", "2026-11-05", 1_000_000, 1000), "rd", [["2026-12-20", 1100]]);
const other = { id: "RD99", name: "Contoh Saham", category: "Reksadana Saham", nav: 2000, navDate: "2026-12-20" };
const sw = (x?: number) => settle(must(switchFund(base2, { id: "sw", ts: "z", pid: "rd", newPid: "rs", product: other, date: "2026-12-21", amount: 440_000, units: 400, unitsIn: x, note: "Pindah" })));
eq("pindah: unit keluar & masuk terpisah", [now(sw(220)), now(sw(220), "rs")], [[600, 600_000, 0, 40_000], [220, 440_000, 0, 0]]);
eq("pindah: kas & kekayaan tidak berubah", [posOf(sw(220), NOW, "bca")?.amount, report(sw(220)).value], [9_000_000, 1_100_000]);
eq("pindah: bukan setoran atau pencairan", [report(sw(220)).deposit, report(sw(220)).withdraw], [0, 0]);
eq("pindah: unit tujuan menunggu", [now(sw(), "rs"), fundBook(sw().balances, sw().txs, "rs", NOW)!.waiting.length, fundBook(sw().balances, sw().txs, "rd", NOW)!.waiting.length], [[0, 0, 440_000, 0], 1, 0]);
eq("pindah: isi unit tujuan tidak mengubah unit asal", [now(settle(must(confirmUnits(sw(), "sw", 220, "rs"))), "rs"), now(settle(must(confirmUnits(sw(), "sw", 220, "rs"))))], [[220, 440_000, 0, 0], [600, 600_000, 0, 40_000]]);
eq("pindah melebihi unit / ke diri sendiri ditolak", [switchFund(base2, { id: "x", ts: "", pid: "rd", newPid: "rs", product: other, date: "2026-12-21", amount: 1, units: 1001, note: "" }), switchFund(base2, { id: "x", ts: "", pid: "rd", toPid: "rd", newPid: "", date: "2026-12-21", amount: 1, units: 1, note: "" })], [{ error: "tooMany" }, { error: "product" }]);
eq("cocokkan setelah pindah", now(settle(must(matchUnits(sw(220), "rs", NOW, 221))), "rs")[0], 221);
const sc = cleanFinance({ transactions: sw(220).txs, balances: sw(220).balances }) as unknown as { transactions: FundBooks["txs"]; balances: BalanceItem[] };
eq("pindah lolos validasi simpan", now({ balances: sc.balances, txs: sc.transactions }, "rs"), [220, 440_000, 0, 0]);
const cut = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([k]) => !["fund", "sharia", "units", "unitsIn", "cost", "nav", "navDate"].includes(k))) as T;
eq("pindah dipulihkan dari versi lama", now(settle(restoreFunds({ balances: sw(220).balances.map(cut), txs: sw(220).txs.map(cut) }, fundBackup(sw(220)))), "rs"), [220, 440_000, 0, 0]);
// pos lama yang dulu mentransfer ke reksadana, baru kemudian dihubungkan
const late: FundBooks = { balances: withTx.balances.map((r) => (r.pid === "old" ? { ...r, amount: 900_000 } : r)), txs: [] };
const l1 = settle(must(buyFund(late, { id: "l", ts: "", newPid: "rd", product, date: "2026-12-03", from: "old", amount: 200_000, units: 200, note: "" })));
const l2 = settle(must(holdFund(l1, { pid: "old", newPid: "", product: other, ym: NOW, units: 350, cost: 600_000 })));
eq("asal dihubungkan belakangan: unit tujuan tetap", [now(l2), now(l2, "old")], [[200, 200_000, 0, 0], [350, 600_000, 0, 0]]);

console.log("— Hasil diterima & jatuh tempo");
const dep = settle(must(addPlain(start, { ...plain, from: "bca", matures: "2027-06-05", rate: 6.25 })));
const y1 = must(addYield(dep, { id: "y", ts: "", pid: "dep", date: "2026-12-20", to: "bca", amount: 10_000, category: "Hasil Investasi", note: "Bagi hasil" }));
eq("hasil diterima: kas naik, nilai & modal pos tetap", [posOf(y1, NOW, "bca")?.amount, report(y1).rows[0].value, report(y1).capital, report(y1).rows[0].income, report(y1).income, report(y1).monthIncome], [8_010_000, 2_000_000, 2_000_000, 10_000, 10_000, 10_000]);
eq("hasil diterima bukan setoran", [report(y1).deposit, report(y1).withdraw, report(y1).moves.length], [2_000_000, 0, 1]);
eq("jatuh tempo & imbal hasil terbaca", [report(dep).rows[0].matures, report(dep).rows[0].rate], ["2027-06-05", 6.25]);
const ext = must(setTerms(dep, { pid: "dep", ym: NOW, matures: "2027-12-05", rate: 6 }));
eq("diperpanjang tanpa mengubah saldo", [report(ext).rows[0].matures, report(ext).rows[0].rate, report(ext).value], ["2027-12-05", 6, 2_000_000]);
const red = must(redeemPlain(dep, { id: "r", yieldId: "ry", ts: "", pid: "dep", date: "2026-12-28", to: "bca", amount: 2_000_000, gain: 50_000, all: true, category: "Hasil Investasi", note: "Cair", gainNote: "Bagi hasil" }));
eq("cair penuh dengan hasil", [posOf(red, NOW, "bca")?.amount, posOf(red, NOW, "dep")?.amount, posOf(red, NOW, "dep")?.matures, report(red).income], [10_050_000, 0, "", 50_000]);
eq("hasil sebelum posnya ada & tanpa kas ditolak", [addYield(dep, { id: "y", ts: "", pid: "dep", date: "2026-11-20", to: "bca", amount: 1, category: "", note: "" }), addYield(dep, { id: "y", ts: "", pid: "dep", date: "2026-12-20", to: "", amount: 1, category: "", note: "" })], [{ error: "date" }, { error: "cash" }]);
eq("cair tidak berlaku untuk pos per unit", redeemPlain(c1, { id: "r", yieldId: "", ts: "", pid: "rd", date: "2026-12-28", to: "bca", amount: 1, gain: 0, all: false, category: "", note: "", gainNote: "" }), { error: "gone" });
const dvd = must(addYield(sw(220), { id: "y", ts: "", pid: "rd", date: "2026-12-29", to: "bca", amount: 7_000, category: "Hasil Investasi", note: "Dividen" }));
eq("untung penjualan + dividen terpisah dari nilai", [report(dvd).realized, report(dvd).income, report(dvd).gain], [40_000, 7_000, 60_000]);
const yc = cleanFinance({ transactions: y1.txs, balances: y1.balances }) as unknown as { transactions: FundBooks["txs"]; balances: BalanceItem[] };
eq("lolos validasi simpan", [report({ balances: yc.balances, txs: yc.transactions }).income, report({ balances: yc.balances, txs: yc.transactions }).rows[0].rate], [10_000, 6.25]);
const old2 = { balances: y1.balances.map(({ matures: _m, rate: _r, ...r }) => r), txs: y1.txs.map(({ yieldOf: _y, ...t }) => t) };
eq("dipulihkan dari versi lama walau tanpa reksadana", [report(restoreFunds(old2, fundBackup(y1))).income, report(restoreFunds(old2, fundBackup(y1))).rows[0].matures], [10_000, "2027-06-05"]);

console.log("— Hasil per tahun (tertimbang waktu setor)");
const pc = (p: { rate: number; annual: boolean; days: number } | null) => p && [Math.round(p.rate * 10000) / 100, p.annual, p.days];
eq("setahun penuh 10%", pc(moneyWeighted([{ date: "2025-01-01", amount: -1_000_000 }], 1_100_000, "2026-01-01")), [10, true, 365]);
eq("dua tahun 21% = 10% per tahun", pc(moneyWeighted([{ date: "2025-01-01", amount: -1_000_000 }], 1_210_000, "2027-01-01")), [10, true, 730]);
// contoh XIRR di dokumentasi Excel: 37,34%
eq("sama dengan XIRR Excel", pc(moneyWeighted([{ date: "2008-01-01", amount: -10000 }, { date: "2008-03-01", amount: 2750 }, { date: "2008-10-30", amount: 4250 }, { date: "2009-02-15", amount: 3250 }, { date: "2009-04-01", amount: 2750 }], 0, "2009-06-01")), [37.34, true, 456]);
eq("di bawah setahun tidak disetahunkan", pc(moneyWeighted([{ date: "2026-12-01", amount: -1_000_000 }], 1_010_000, "2026-12-31")), [1, false, 30]);
const lateIn = moneyWeighted([{ date: "2025-01-01", amount: -1_000_000 }, { date: "2025-12-31", amount: -9_000_000 }], 10_100_000, "2026-01-01")!;
eq("setoran yang baru masuk tidak mengecilkan hasil", lateIn.rate > 0.095 && lateIn.rate < 0.1, true);
eq("rugi, habis total, dan belum sehari", [pc(moneyWeighted([{ date: "2025-01-01", amount: -1000 }], 800, "2026-01-01")), pc(moneyWeighted([{ date: "2025-01-01", amount: -1000 }], 0, "2026-01-01")), moneyWeighted([{ date: "2026-01-01", amount: -1000 }], 1000, "2026-01-01")], [[-20, true, 365], [-100, true, 365], null]);
const perfOf = (b: FundBooks) => { const s = wealthSeries(b.balances, b.txs, "0000-00", NOW); return investReport(s, b.txs, NOW, new Map([...new Set(b.balances.filter((x) => x.fund).map((x) => x.pid))].map((p) => [p, fundBook(b.balances, b.txs, p, NOW)!])), "2026-12-30"); };
eq("dividen ikut dihitung", pc(perfOf(y1).rows[0].perf), [0.5, false, 25]);
eq("pindah produk tidak mengubah hasil portofolio", perfOf(sw(220)).perf !== null && Math.abs(perfOf(sw(220)).perf!.rate) < 0.2, true);

console.log("— Ekspor investasi");
const sheets = (b: FundBooks, months: string[]) => buildFinanceExport({ tabs: ["invest"], months, txs: b.txs, balances: b.balances, budget: [], today: "2026-12-30", t: DICT.id, monthName: (m) => m, money: String, kindLabel: () => "", flowText: () => "", stamp: () => "", groupLabel: String, sectionLabel: String });
const [xh, xr, xm] = sheets(dvd, ["2026-10", "2026-11", "2026-12"]);
const rdRep = report(dvd).rows.find((r) => r.pid === "rd")!, rdRow = xh.rows.filter((r) => r[0] === NOW).find((r) => r[7] === rdRep.value)!;
eq("unit, harga, modal sama dengan halaman", [rdRow[2], rdRow[4], rdRow[6]], [rdRep.fund!.now.units, rdRep.fund!.now.nav, rdRep.capital]);
eq("jumlah hasil sama dengan halaman", xr.total!.slice(2, 6), [report(dvd).gain, 40_000, 7_000, report(dvd).gain + 47_000]);
eq("pindah produk = dua baris, dividen satu baris", [xm.rows.filter((r) => String(r[2]).startsWith("Pindah")).length, xm.rows.filter((r) => r[2] === "Hasil diterima").length], [2, 1]);
eq("CSV memuat tiga tabel", ["Posisi investasi", "Hasil investasi", "Transaksi investasi"].every((s) => toCsvFile([xh, xr, xm]).includes(s)), true);
eq("tanpa investasi tidak gagal", sheets(start, [NOW]).map((s) => s.rows.length), [0, 0, 0]);

console.log("— Simpan & versi lama");
const saved = cleanFinance({ transactions: b.txs, balances: b.balances }) as unknown as { transactions: FundBooks["txs"]; balances: BalanceItem[] };
const sb = { balances: saved.balances, txs: saved.transactions };
eq("lolos validasi simpan tanpa kehilangan unit", flat(report(sb).rows[0]), flat(report(b).rows[0]));
eq("status syariah ikut tersimpan", saved.balances.find((r) => r.fund)?.sharia, true);
const strip = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([k]) => !["fund", "sharia", "units", "cost", "nav", "navDate", "unitsIn"].includes(k))) as T;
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
