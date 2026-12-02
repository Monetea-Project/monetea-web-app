// Jalankan: npx rolldown scripts/make-demo-data.ts -p node -f esm -o node_modules/.cache/make-demo-data.mjs && node node_modules/.cache/make-demo-data.mjs data/finance.json   (tambah --force untuk menimpa berkas berisi data non-demo)
// Data DEMO untuk vault dev (<proyek>/data/finance.json): riwayat 10 TAHUN (Des 2016 – Sep 2026, angka acak ber-seed →
// hasil selalu sama) lalu Okt–Des 2026 terperinci dengan paylater, pinjaman tunai, dan anggaran.
// Dibuat lewat fungsi aplikasi sendiri (addPurchase, makePayment, cleanFinance) supaya formatnya sama dengan input form.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { cleanFinance } from "../server/finance-clean.ts";
import { addPurchase, makePayment, type Books } from "../src/lib/finance-credit.ts";
import { shiftYm, type BudgetLine, type FinanceTx } from "../src/lib/finance.ts";

const out = process.argv[2];
if (!out) throw new Error("Tulis tujuan: node make-demo-data.mjs data/finance.json [--force]");
// PENGAMAN: jangan menimpa berkas yang berisi data BUKAN demo (mis. salinan data asli). Data demo = semua id transaksi berawalan "demo".
// Paksa dengan --force bila memang ingin menimpa.
if (existsSync(out) && !process.argv.includes("--force")) {
  let txs: { id?: unknown }[] = [];
  try { txs = JSON.parse(readFileSync(out, "utf8")).transactions ?? []; } catch { /* berkas rusak/kosong → anggap boleh ditimpa */ }
  const real = txs.filter((t) => !String(t.id ?? "").startsWith("demo")).length;
  if (real > 0) {
    console.error(`DIBATALKAN: ${out} berisi ${real} transaksi yang BUKAN data demo (kemungkinan data asli). Tidak ditimpa.
Backup dulu, lalu jalankan lagi dengan --force bila memang ingin menimpanya.`);
    process.exit(1);
  }
}
let n = 0;
const id = () => `demo${String(++n).padStart(4, "0")}`;
const must = (r: unknown): Books => {
  if ((r as { error?: string }).error) throw new Error((r as { error: string }).error);
  return r as Books;
};

let b: Books = {
  balances: [
    // rekening harian mulai Des 2016 (saldo awal saat mulai kerja); saldo selanjutnya bergerak mengikuti transaksi
    { id: "bca", pid: "bca", ym: "2016-12", kind: "asset", group: "current", name: "BCA", sub: "", category: "", amount: 1_500_000 },
    { id: "jago", pid: "jago", ym: "2016-12", kind: "asset", group: "current", name: "Jago", sub: "", category: "", amount: 300_000 },
    // tempat menyisihkan kelebihan saldo BCA tiap akhir bulan (transfer, bukan pengeluaran)
    { id: "rdn", pid: "rdn", ym: "2016-12", kind: "asset", group: "investment", name: "Reksa Dana", sub: "Pasar uang", category: "", amount: 0 },
    { id: "kdv", pid: "kdv", ym: "2026-10", kind: "liability", group: "paylater", name: "Kredivo", sub: "", category: "", total: 0, paid: 0 },
    // utang lama sebelum mulai mencatat (tanpa transaksi belanja)
    { id: "gpl", pid: "gpl", ym: "2026-10", kind: "liability", group: "paylater", name: "GPay Later", sub: "", category: "", total: 450_000, paid: 0 },
    { id: "budi", pid: "budi", ym: "2026-10", kind: "liability", group: "debt", name: "Budi", sub: "", category: "", total: 0, paid: 0 },
  ],
  txs: [],
};
const tx = (date: string, type: FinanceTx["type"], amount: number, category: string, note: string, from?: string, to?: string): FinanceTx =>
  ({ id: id(), date, type, amount, category, note, ...(from ? { from } : {}), ...(to ? { to } : {}) });
const add = (...t: FinanceTx[]) => { b = { ...b, txs: [...b.txs, ...t] }; };

// ── RIWAYAT 10 TAHUN: Des 2016 – Sep 2026 ──
// Cerita: lulus kuliah → kerja kantoran; gaji naik bertahap, kos pindah/naik, THR tiap Lebaran, freelance sesekali,
// beberapa pengeluaran besar (laptop, motor, liburan, pandemi). Bulan-bulan itu jadi lilin MERAH di diagram.
// Gaji → BCA; belanja harian dari Jago (diisi dari BCA tiap awal bulan); kelebihan BCA di atas 6 jt → Reksa Dana tiap akhir bulan.
{
  // PRNG ber-seed (mulberry32) → data demo identik tiap kali skrip dijalankan
  let seed = 20161201;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (lo: number, hi: number) => Math.round((lo + rnd() * (hi - lo)) / 1000) * 1000;
  const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const GAJI: Record<number, number> = { 2016: 2_600_000, 2017: 2_800_000, 2018: 3_100_000, 2019: 3_400_000, 2020: 3_400_000, 2021: 3_700_000, 2022: 4_000_000, 2023: 4_300_000, 2024: 4_600_000, 2025: 4_800_000, 2026: 5_000_000 };
  const KOS: Record<number, number> = { 2016: 650_000, 2017: 650_000, 2018: 650_000, 2019: 800_000, 2020: 800_000, 2021: 950_000, 2022: 950_000, 2023: 1_050_000, 2024: 1_050_000, 2025: 1_200_000, 2026: 1_200_000 };
  /** bulan Lebaran (perkiraan) → THR + mudik */
  const LEBARAN: Record<number, number> = { 2017: 6, 2018: 6, 2019: 6, 2020: 5, 2021: 5, 2022: 5, 2023: 4, 2024: 4, 2025: 3, 2026: 3 };
  /** pengeluaran besar sekali-sekali: [YYYY-MM, kategori, jumlah, keterangan, dari] */
  const BIG: [string, string, number, string, string][] = [
    ["2017-08", "Elektronik", 3_500_000, "Laptop bekas", "bca"],
    ["2018-12", "Liburan", 3_200_000, "Liburan Bali", "bca"],
    ["2019-03", "Elektronik", 2_500_000, "HP baru", "bca"],
    ["2020-09", "Kesehatan", 1_500_000, "Rawat jalan", "bca"],
    ["2021-07", "Kesehatan", 2_000_000, "Isoman + obat", "bca"],
    ["2022-02", "Kendaraan", 9_000_000, "Motor bekas", "bca"],
    ["2023-10", "Hadiah", 1_000_000, "Kondangan + kado nikah", "jago"],
    ["2023-12", "Liburan", 2_500_000, "Liburan Jogja", "bca"],
    ["2024-06", "Elektronik", 7_000_000, "Laptop kerja", "bca"],
    ["2025-01", "Kendaraan", 1_200_000, "Servis besar motor", "bca"],
    ["2025-08", "Pendidikan", 2_000_000, "Kursus online", "bca"],
    ["2026-07", "Liburan", 3_000_000, "Liburan Lombok", "bca"],
  ];
  // saldo dilacak di sini supaya transfer isi-ulang & penyisihan masuk akal
  let bca = 1_500_000, jago = 300_000, rdn = 0;
  for (let ym = "2016-12"; ym <= "2026-09"; ) {
    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7));
    const bln = `${BULAN[m - 1]} ${y}`;
    const d = (day: number) => `${ym}-${String(day).padStart(2, "0")}`;
    const out: FinanceTx[] = [];
    const spend = (day: number, amount: number, category: string, note: string, from: "bca" | "jago") => {
      out.push(tx(d(day), "out", amount, category, note, from));
      if (from === "bca") bca -= amount; else jago -= amount;
    };
    const earn = (day: number, amount: number, category: string, note: string, to: "bca" | "jago") => {
      out.push(tx(d(day), "in", amount, category, note, undefined, to));
      if (to === "bca") bca += amount; else jago += amount;
    };
    const move = (day: number, amount: number, category: string, note: string, from: string, to: string) => {
      if (amount <= 0) return;
      out.push(tx(d(day), "transfer", amount, category, note, from, to));
    };

    // pengeluaran harian dari Jago (diisi dulu dari BCA supaya Jago ≈ 1 jt di akhir bulan)
    // besaran mengikuti gaji tahun itu (gaya hidup ikut naik) + acak supaya ada bulan boros & bulan hemat
    const S = GAJI[y];
    const makan = between(S * 0.22, S * 0.36);
    const transport = ym >= "2022-02" ? between(S * 0.04, S * 0.07) : between(S * 0.07, S * 0.12); // punya motor → lebih hemat
    const belanja = rnd() < 0.65 ? between(S * 0.04, S * 0.22) : 0;
    const hiburan = rnd() < 0.5 ? between(S * 0.03, S * 0.1) : 0;
    const harian = makan + transport + belanja + hiburan;
    const isi = Math.max(0, harian + 1_000_000 - jago);
    move(2, isi, "", "Isi saldo Jago", "bca", "jago");
    bca -= isi;
    jago += isi;

    spend(1, KOS[y], "Kos", `Kos ${bln}`, "bca");
    if (y >= 2019) spend(3, 55_000, "Langganan", "Spotify", "bca");
    spend(5, between(90_000, 180_000), "Tagihan", "Pulsa & internet", "bca");
    spend(26, Math.round(S * 0.1 / 50_000) * 50_000, "Keluarga", "Kirim ke orang tua", "bca");
    // tak terduga: servis, obat, kondangan, perabot… (≈ 1 dari 4 bulan)
    if (rnd() < 0.25) {
      const [cat, note] = [["Kesehatan", "Berobat"], ["Kendaraan", "Servis"], ["Hadiah", "Kondangan"], ["Rumah", "Perabot kos"], ["Keluarga", "Bantu keluarga"]][Math.floor(rnd() * 5)];
      spend(9 + Math.floor(rnd() * 15), between(S * 0.15, S * 0.5), cat, note, "bca");
    }
    spend(12, makan, "Makan", `Makan ${bln}`, "jago");
    spend(15, transport, "Transport", ym >= "2022-02" ? "Bensin & parkir" : "Ojol & KRL", "jago");
    if (belanja) spend(19, belanja, "Belanja", "Belanja bulanan", "jago");
    if (hiburan) spend(21, hiburan, "Hiburan", "Nonton / nongkrong", "jago");

    // gaji: dipotong 30% Apr–Jun 2020 (pandemi)
    const cut = ym >= "2020-04" && ym <= "2020-06";
    earn(25, Math.round(GAJI[y] * (cut ? 0.7 : 1)), "Gaji", cut ? `Gaji ${bln} (dipotong 30%)` : `Gaji ${bln}`, "bca");
    if (LEBARAN[y] === m) {
      earn(10, GAJI[y], "THR", `THR Lebaran ${y}`, "bca");
      spend(14, between(600_000, 1_200_000), "Transport", "Tiket mudik", "bca");
      spend(16, between(500_000, 1_000_000), "Belanja", "Baju Lebaran", "bca");
      spend(18, between(400_000, 900_000), "Lebaran", "Angpao keluarga", "bca");
    }
    if (m === 12 && y >= 2018 && y !== 2020) earn(20, Math.round(GAJI[y] * (0.5 + rnd() * 0.5) / 1000) * 1000, "Bonus", `Bonus akhir tahun ${y}`, "bca");
    if (y >= 2018 && rnd() < 0.3) earn(8 + Math.floor(rnd() * 15), between(300_000, 2_000_000), "Freelance", "Proyek desain", "bca");
    for (const [when, cat, amt, note, from] of BIG) if (when === ym) spend(8, amt, cat, note, from as "bca" | "jago");

    // akhir bulan: kelebihan BCA di atas 6 jt → Reksa Dana; BCA minus → ambil dari Reksa Dana
    const sisih = Math.floor((bca - 6_000_000) / 100_000) * 100_000;
    if (sisih > 0) { move(28, sisih, "Tabungan", "Sisihkan ke reksa dana", "bca", "rdn"); bca -= sisih; rdn += sisih; }
    if (bca < 500_000 && rdn > 0) {
      const tarik = Math.min(rdn, Math.ceil((1_500_000 - bca) / 100_000) * 100_000);
      move(28, tarik, "Tabungan", "Cairkan reksa dana", "rdn", "bca");
      rdn -= tarik;
      bca += tarik;
    }
    add(...out.sort((a, b) => a.date.localeCompare(b.date)));
    ym = shiftYm(ym, 1);
  }
  console.log(`riwayat 10 tahun: akhir Sep 2026 → BCA ${bca.toLocaleString("id")}, Jago ${jago.toLocaleString("id")}, Reksa Dana ${rdn.toLocaleString("id")}`);
}

// ── Oktober ──
add(
  tx("2026-10-01", "out", 1_200_000, "Kos", "Kos Oktober", "bca"),
  tx("2026-10-12", "out", 600_000, "Makan", "Makan Oktober", "jago"),
  tx("2026-10-25", "in", 5_000_000, "Gaji", "Gaji Oktober", undefined, "bca"),
);
// ── November ──
add(
  tx("2026-11-01", "out", 1_200_000, "Kos", "Kos November", "bca"),
  tx("2026-11-01", "out", 330_000, "Langganan", "Claude", "bca"),
  makePayment({ id: id(), date: "2026-11-03", from: "bca", to: "gpl", principal: 225_000, interest: 0, fee: 0, category: "GPay Later", note: "Tagihan GPay Later" }),
  tx("2026-11-12", "transfer", 1_000_000, "Pinjaman", "Pinjam ke Budi", "budi", "jago"),
  tx("2026-11-14", "out", 650_000, "Makan", "Makan November", "jago"),
  tx("2026-11-20", "out", 300_000, "Transport", "Bensin & ojol", "jago"),
  tx("2026-11-25", "in", 5_000_000, "Gaji", "Gaji November", undefined, "bca"),
);
b = must(addPurchase(b, { id: "hp", date: "2026-11-08", source: "", cls: "consumptive", category: "Elektronik", note: "HP baru", principal: 1_500_000, installment: 550_000, tenor: 3, firstDue: "2026-12-01", assetGroup: "personal", liabPid: "kdv" }, id));
b = must(addPurchase(b, { id: "sepatu", date: "2026-11-18", source: "", cls: "consumptive", category: "Belanja", note: "Sepatu", principal: 300_000, installment: 160_000, tenor: 2, firstDue: "2026-12-02", assetGroup: "personal", liabPid: "kdv" }, id));
// ── Desember (s.d. 2 Des) ──
add(
  tx("2026-12-01", "out", 1_200_000, "Kos", "Kos Desember", "bca"),
  tx("2026-12-01", "out", 330_000, "Langganan", "Claude", "bca"),
  makePayment({ id: id(), date: "2026-12-01", from: "bca", to: "kdv", principal: 500_000, interest: 50_000, fee: 0, planTx: "hp", category: "Kredivo", note: "Cicilan HP 1/3" }),
  makePayment({ id: id(), date: "2026-12-01", from: "bca", to: "gpl", principal: 225_000, interest: 0, fee: 0, category: "GPay Later", note: "Tagihan GPay Later" }),
  makePayment({ id: id(), date: "2026-12-02", from: "bca", to: "kdv", principal: 150_000, interest: 10_000, fee: 0, planTx: "sepatu", category: "Kredivo", note: "Cicilan Sepatu 1/2" }),
  makePayment({ id: id(), date: "2026-12-02", from: "jago", to: "budi", principal: 500_000, interest: 25_000, fee: 0, category: "Budi", note: "Cicil balik pinjaman Budi" }),
  tx("2026-12-02", "out", 120_000, "Makan", "Makan", "jago"),
);

// anggaran berantai mulai November (Desember mewarisi otomatis)
const line = (section: BudgetLine["section"], item: string, price: number, sub = ""): BudgetLine => ({ id: id(), ym: "2026-11", section, item, sub, qty: 1, price });
const budget: BudgetLine[] = [
  line("active", "Gaji", 5_000_000),
  line("fixed", "Kos", 1_200_000),
  line("fixed", "Langganan", 330_000, "Claude"),
  line("fixed", "Kredivo", 710_000),
  line("fixed", "GPay Later", 225_000),
  line("fixed", "Biaya utang", 60_000),
  line("variable", "Makan", 700_000),
  line("variable", "Transport", 300_000),
  line("discretionary", "Belanja", 200_000),
  line("discretionary", "Elektronik", 0),
];
// tagihan manual GPay Later (utang lama)
const dues = [
  { id: id(), pid: "gpl", due: "2026-11-03", amount: 225_000 },
  { id: id(), pid: "gpl", due: "2026-12-01", amount: 225_000 },
];

const clean = cleanFinance({ transactions: b.txs, balances: b.balances, budget, spelling: [], dues });
writeFileSync(out, JSON.stringify(clean, null, 2) + "\n");
console.log(`ditulis: ${clean.transactions.length} transaksi, ${clean.balances.length} pos, ${clean.budget.length} anggaran, ${clean.dues.length} tagihan`);
