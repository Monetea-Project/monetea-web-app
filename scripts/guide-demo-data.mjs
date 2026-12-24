// Data CONTOH untuk screenshot Panduan (bukan data siapa pun). Dipakai scripts/capture-guide.mjs:
// skrip itu menulis berkas ini ke folder sementara dan menjalankan server terpisah (port 4111) yang membaca folder itu,
// jadi data/finance.json milik Anda tidak pernah dibaca atau ditulis.
// Periode: Sep–Des 2026; paling rapi bila dijalankan akhir Desember 2026.

let n = 0;
const id = () => `demo${String(++n).padStart(8, "0")}`;

const P = { mandiri: id(), bca: id(), tunai: id(), emas: id(), laptop: id(), bank: id(), spay: id() };

const balances = [
  { id: P.mandiri, pid: P.mandiri, ym: "2025-10", kind: "asset", group: "current", name: "Mandiri", sub: "Tabungan", category: "Bank", amount: 4_000_000, locked: 50_000 },
  { id: P.bca, pid: P.bca, ym: "2025-10", kind: "asset", group: "current", name: "BCA", sub: "", category: "Bank", amount: 1_500_000, locked: 0 },
  { id: P.tunai, pid: P.tunai, ym: "2026-09", kind: "asset", group: "current", name: "Tunai", sub: "Dompet", category: "Kas", amount: 300_000, locked: 0 },
  { id: P.emas, pid: P.emas, ym: "2026-09", kind: "asset", group: "investment", name: "E-mas", sub: "Pegadaian", category: "Emas", amount: 2_000_000, locked: 0 },
  // nilai emas diketik ulang tiap akhir bulan → untung/rugi di tab Investasi
  ...[["2026-10", 4_120_000], ["2026-11", 5_260_000], ["2026-12", 6_430_000]].map(([ym, amount]) => ({ id: id(), pid: P.emas, ym, kind: "asset", group: "investment", name: "E-mas", sub: "Pegadaian", category: "Emas", amount, locked: 0 })),
  { id: P.laptop, pid: P.laptop, ym: "2026-09", kind: "asset", group: "personal", name: "Laptop", sub: "Kerja", category: "Elektronik", purchase: 12_000_000, current: 9_000_000, amount: 8_000_000 },
  { id: P.bank, pid: P.bank, ym: "2026-09", kind: "liability", group: "debt", name: "Pinjaman Bank", sub: "KTA", category: "", total: 6_000_000, installment: 500_000, paid: 1_000_000, amount: 5_000_000 },
  // pos utang milik belanja SPayLater (seperti yang dibuat "Belanja dengan utang")
  { id: P.spay, pid: P.spay, ym: "2026-11", kind: "liability", group: "paylater", name: "SPayLater", sub: "Headphone", category: "", total: 0, paid: 0, installment: 320_000 },
];

const tx = (date, type, o) => ({ id: id(), ts: `${date}T09:00:00.000Z`, date, type, category: "", amount: 0, note: "", qty: 1, ...o });
const months = ["2026-09", "2026-10", "2026-11", "2026-12"];
const transactions = [];
// tahun lalu (agar diagram tahunan punya garis)
["2025-10", "2025-11", "2025-12"].forEach((m, i) => {
  transactions.push(
    tx(`${m}-01`, "in", { to: P.mandiri, category: "Gaji", amount: 7_800_000, note: "Gaji bulanan" }),
    tx(`${m}-02`, "out", { from: P.mandiri, category: "Sewa Kos", amount: 1_400_000, note: "Kos bulan ini" }),
    tx(`${m}-07`, "out", { from: P.bca, category: "Makan", amount: [1_300_000, 1_250_000, 1_600_000][i], note: "harian" }),
    tx(`${m}-20`, "out", { from: P.bca, category: "Hiburan", amount: [300_000, 200_000, 900_000][i], note: "Liburan" }),
  );
});
months.forEach((m, i) => {
  transactions.push(
    tx(`${m}-01`, "in", { to: P.mandiri, category: "Gaji", amount: 8_500_000, note: "Gaji bulanan", platform: "Transfer bank" }),
    tx(`${m}-12`, "in", { to: P.bca, category: "Freelance", amount: [1_500_000, 2_250_000, 1_200_000, 1_750_000][i], note: "Desain logo" }),
    tx(`${m}-02`, "out", { from: P.mandiri, category: "Sewa Kos", amount: 1_500_000, note: "Kos bulan ini" }),
    tx(`${m}-05`, "out", { from: P.mandiri, category: "Tagihan", amount: [350_000, 380_000, 365_000, 340_000][i], note: "Listrik" }),
    tx(`${m}-07`, "out", { from: P.bca, category: "Makan", amount: [1_250_000, 1_100_000, 1_320_000, 980_000][i], note: "harian", platform: "GoFood" }),
    tx(`${m}-09`, "out", { from: P.tunai, category: "Transport", amount: [420_000, 390_000, 450_000, 310_000][i], note: "bensin" }),
    tx(`${m}-18`, "out", { from: P.bca, category: "Hiburan", amount: [250_000, 400_000, 180_000, 220_000][i], note: "Bioskop" }),
    tx(`${m}-03`, "transfer", { from: P.mandiri, to: P.emas, category: "Tabungan", amount: 1_000_000, note: "Nabung emas" }),
    tx(`${m}-08`, "transfer", { from: P.mandiri, to: P.tunai, category: "", amount: 500_000, note: "Tarik tunai" }),
    tx(`${m}-15`, "debt", { from: P.mandiri, to: P.bank, category: "Biaya utang", amount: 520_000, note: "Cicilan KTA", split: { principal: 500_000, interest: 20_000, fee: 0 } }),
  );
});
transactions.push(
  tx("2026-11-10", "debt", { from: P.spay, category: "Belanja", amount: 900_000, note: "Headphone", platform: "Shopee", credit: { source: "SPayLater", cls: "consumptive", tenor: 3, installment: 320_000, firstDue: "2026-12-10", ownLiab: true } }),
  tx("2026-12-01", "out", { from: P.tunai, category: "Makan", amount: 35_000, note: "nasi padang" }),
  tx("2026-12-01", "out", { from: P.tunai, category: "Transport", amount: 20_000, note: "ojek" }),
);

const line = (section, item, sub, due, qty, price) => ({ id: id(), ym: "2026-09", section, item, sub, due, qty, price });
const budget = [
  line("active", "Gaji", "", "2026-09-01", 1, 8_500_000),
  line("other", "Freelance", "", "2026-09-12", 1, 1_500_000),
  line("fixed", "Sewa Kos", "", "2026-09-02", 1, 1_500_000),
  line("fixed", "Tagihan", "Listrik", "2026-09-05", 1, 350_000),
  line("variable", "Makan", "harian", "", 30, 40_000),
  line("variable", "Transport", "bensin", "", 4, 100_000),
  line("discretionary", "Hiburan", "", "", 1, 300_000),
];

const dues = ["2026-10-15", "2026-11-15", "2026-12-15", "2027-01-15"].map((due) => ({ id: id(), pid: P.bank, due, amount: 500_000 }));

const spelling = [
  { id: id(), word: "Gaji", aliases: ["Salary", "Gajian"], note: "Pemasukan utama" },
  { id: id(), word: "Makan", aliases: ["Makanan", "Food"] },
  { id: id(), word: "Transport", aliases: ["Transportasi", "Ojek"] },
  { id: id(), word: "Freelance", aliases: ["Freelans", "Lepas"] },
];

const goals = [
  { id: id(), name: "Dana darurat", amount: 30_000_000, target: "2027-01", createdAt: "2026-09-01T09:00:00.000Z" },
  { id: id(), name: "Laptop baru", note: "Untuk kerja", amount: 18_000_000, target: "2027-06", createdAt: "2026-09-02T09:00:00.000Z" },
  { id: id(), name: "Liburan", amount: 12_000_000, target: "2027-05", createdAt: "2026-10-01T09:00:00.000Z" },
];

export const demoData = { transactions, balances, budget, spelling, dues, goals };
