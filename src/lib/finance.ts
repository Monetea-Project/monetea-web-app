// Helper murni untuk statistik keuangan (tanpa data; data pribadi hanya dibaca dari API dev).
import type { Aside } from "./finance-aside";
/**
 * Satu transaksi (dicatat di tab Buku Kas/Ledger). Kolom opsional mengikuti FORMAT JURNAL pemilik (tab Jurnal Transaksi):
 * Timestamp · Tanggal · Kuantitas · Jumlah · Kategori · Keterangan Lainnya (note) · Jenis (type) · Rekening Transaksi (account) ·
 * Kantong Bank Jago (jagoPocket) · Upload Invoice (invoice = tautan) · Platform Transaksi (platform) · Rekening BSI (bsiAccount).
 * `ts` = waktu pencatatan (ISO, diisi otomatis). Transaksi rekap lama tidak punya kolom tambahan.
 */
export type FinanceTx = {
  id: string;
  date: string;
  /** in = pemasukan · out = pengeluaran · transfer = pindah antar-pos (menabung, tarik tunai) · debt = PERGERAKAN UTANG:
   *  belanja paylater (`from` = kewajiban → utang bertambah) atau bayar utang (`to` = kewajiban → utang berkurang).
   *  Keputusan pemilik: transaksi utang tetap DICATAT, tetapi nilainya hanya mengubah utang — transfer & debt TIDAK dihitung
   *  di laporan pemasukan/pengeluaran (semua laporan hanya menjumlah in/out). */
  type: "in" | "out" | "transfer" | "debt";
  /** pos Wealth (pid) sumber & tujuan → saldo pos ikut bergeser (lihat wealthSeries). */
  from?: string;
  to?: string;
  category: string;
  amount: number;
  note: string;
  ts?: string;
  qty?: number;
  account?: string;
  jagoPocket?: string;
  invoice?: string;
  platform?: string;
  bsiAccount?: string;
  /** BELANJA DENGAN UTANG (type "debt", `from` = pos utang, amount = POKOK). Lihat expenseParts. */
  credit?: CreditInfo;
  /** BAYAR UTANG: pecahan pembayaran. amount = pokok + bunga + denda (kas berkurang sebesar itu); sisa utang hanya
   *  berkurang sebesar `principal`; bunga + denda = pengeluaran "Biaya utang". Tanpa split = seluruh amount pokok (data lama). */
  split?: PaySplit;
  /** REKSADANA: unit yang dibeli / dijual (lihat finance-fund.ts). Tidak ada = masih diproses. */
  units?: number;
  /** PINDAH PRODUK (kedua sisi dihitung per satuan): `units` = yang KELUAR dari pos asal, `unitsIn` = yang MASUK ke pos tujuan. */
  unitsIn?: number;
  /** HASIL INVESTASI (dividen, kupon, bagi hasil): pid pos investasi yang memberi pemasukan ini. */
  yieldOf?: string;
  /** BAYAR UTANG: id transaksi pembelian yang dicicil (untuk "cicilan ke-x" & jatuh tempo berikutnya). */
  planTx?: string;
  /** DISISIHKAN (hanya transfer antar-pos): untuk baris anggaran `line` (key rantai). `back` = diambil kembali dari pos asal.
   *  Tetap bukan pengeluaran; lihat finance-aside.ts. */
  aside?: { line: string; back?: true };
};

/** konsumtif = pokok dihitung pengeluaran saat belanja · produktif = pokok jadi aset tertaut (bukan pengeluaran) ·
 *  unclassified = data lama "Belanja Paylater" → dihitung seperti konsumtif sampai diklasifikasikan. */
export type CreditCls = "consumptive" | "productive" | "unclassified";
export const CREDIT_CLS: CreditCls[] = ["consumptive", "productive", "unclassified"];
export type CreditInfo = {
  source?: string;
  cls: CreditCls;
  /** jadwal cicilan RATA (opsional): cicilan × tenor, mulai firstDue lalu tiap bulan */
  tenor?: number;
  installment?: number;
  firstDue?: string;
  /** jadwal cicilan TIDAK RATA: tanggal & jumlah (pokok + bunga) tiap cicilan; bila ada, menggantikan installment.
   *  tenor = jumlah baris, firstDue = tanggal baris pertama (diisi juga, untuk tampilan & data lama). */
  schedule?: SchedItem[];
  /** pos aset tertaut (hanya produktif) */
  assetPid?: string;
  /** DATA LAMA: pos utang dibuat KHUSUS untuk pembelian ini (dihapus bersama transaksinya; ikut diubah saat edit) */
  ownLiab?: boolean;
  /** pos utang UMUM dibuat saat pembelian ini (mis. "Kredivo" baru) — dihapus bersama transaksinya bila belum dipakai transaksi lain */
  madeLiab?: boolean;
};
export type PaySplit = { principal: number; interest: number; fee: number };
/** Sumber utang bawaan; selain ini boleh diketik sendiri. Bank → golongan Utang, lainnya → Paylater. */
export const DEBT_SOURCES = ["Bank", "Kredivo", "SPayLater", "GoPayLater"];
export const DEBT_COST_CAT = "Biaya utang";
export const UNCATEGORIZED = "Belum dikategorikan";

export const isPurchase = (t: FinanceTx) => t.type === "debt" && !!t.credit;
export const isDebtPay = (t: FinanceTx) => t.type === "debt" && !t.credit;
/** PINJAM UANG yang punya jadwal cicilan: transfer DARI pos utang KE kas, amount = uang yang diterima (pokok), `credit` = jadwalnya */
export const isLoan = (t: FinanceTx) => t.type === "transfer" && !!t.credit;
/** transaksi yang bisa punya jadwal cicilan: belanja dengan utang atau pinjaman tunai */
export const isPlanned = (t: FinanceTx) => isPurchase(t) || isLoan(t);

// ── CARA HITUNG UTANG (pengaturan vault, bisa dipindah kapan saja; data tidak berubah) ──
// "pay"  = SAAT BAYAR (bawaan): belanja paylater hanya menambah utang; yang jadi pengeluaran = uang yang dibayar (pokok + bunga + denda).
//          Pengecualian pokok (tetap BUKAN pengeluaran, karena uangnya tidak dipakai belanja lewat utang):
//          · cicilan belanja PRODUKTIF (planTx → belanja produktif) — pokoknya jadi aset
//          · pengembalian PINJAMAN TUNAI — uangnya sudah dihitung saat dibelanjakan: pembayaran yang tertaut ke pinjamannya (planTx),
//            atau pembayaran tanpa tautan ke pos utang yang punya Pinjam uang tanpa jadwal dan tidak punya belanja
// "buy"  = SAAT BELANJA (cara lama): pokok belanja konsumtif = pengeluaran di tanggal belanja; bayar utang = bunga + denda saja.
export type DebtMode = "pay" | "buy";
export const DEBT_MODES: DebtMode[] = ["pay", "buy"];
let debtMode: DebtMode = "pay";
let productivePlans = new Set<string>();
let loanPids = new Set<string>();
let loanIds = new Set<string>();
export const getDebtMode = () => debtMode;
/** Dipanggil SEBELUM menghitung apa pun (halaman Keuangan tiap render, skrip uji). `liabPids` = semua pos kewajiban. */
export function configureDebt(mode: DebtMode, txs: FinanceTx[], liabPids: Set<string>) {
  debtMode = mode;
  productivePlans = new Set(txs.filter((t) => isPurchase(t) && t.credit!.cls === "productive").map((t) => t.id));
  const loans = txs.filter((t) => t.type === "transfer" && t.from && liabPids.has(t.from));
  loanIds = new Set(loans.map((t) => t.id));
  // pinjaman berjadwal dikenali lewat tautan planTx, jadi tidak mengubah arti pembayaran lama ke pos yang sama
  const borrowed = new Set(loans.filter((t) => !isLoan(t)).map((t) => t.from!));
  const bought = new Set(txs.filter((t) => isPurchase(t) && t.from).map((t) => t.from!));
  loanPids = new Set([...borrowed].filter((p) => !bought.has(p)));
}
const payPrincipal = (t: FinanceTx) => (t.split ? t.split.principal : t.amount);
/** Mode "pay": pokok pembayaran ini dihitung pengeluaran? (lihat pengecualian di atas) */
const principalIsExpense = (t: FinanceTx) =>
  !(t.planTx && (productivePlans.has(t.planTx) || loanIds.has(t.planTx))) && !(!t.planTx && t.to && loanPids.has(t.to));

/**
 * SATU-SATUNYA aturan pengeluaran (semua laporan memakai ini → tidak ada hitungan ganda). Mengikuti getDebtMode():
 * out = jumlahnya · in/transfer = 0 · bunga + denda bayar utang = "Biaya utang" (kedua mode).
 * "buy": belanja utang konsumtif/belum diklasifikasikan = POKOK pada tanggal belanja · produktif = 0 · pokok bayar utang = 0.
 * "pay": belanja utang = 0 · pokok bayar utang = pengeluaran (kategori transaksi, bawaan nama pos utang) kecuali pengecualian.
 */
export function expenseParts(t: FinanceTx): { amount: number; category: string }[] {
  if (t.type === "out") return [{ amount: t.amount, category: t.category }];
  if (t.type !== "debt") return [];
  if (t.credit) return debtMode === "pay" || t.credit.cls === "productive" ? [] : [{ amount: t.amount, category: t.category || UNCATEGORIZED }];
  const parts: { amount: number; category: string }[] = [];
  const principal = payPrincipal(t);
  if (debtMode === "pay" && principal > 0 && principalIsExpense(t)) parts.push({ amount: principal, category: t.category || UNCATEGORIZED });
  const cost = (t.split?.interest ?? 0) + (t.split?.fee ?? 0);
  if (cost > 0) parts.push({ amount: cost, category: DEBT_COST_CAT });
  return parts;
}
/** Transaksi ini ditampilkan sebagai PENGELUARAN (−, merah) di daftar? Bayar utang yang hanya berbiaya bunga tetap ⇄. */
export const isSpend = (t: FinanceTx) =>
  t.type === "out" ||
  (isPurchase(t) && debtMode === "buy" && t.credit!.cls !== "productive") ||
  (isDebtPay(t) && debtMode === "pay" && payPrincipal(t) > 0 && principalIsExpense(t));
export const expenseOf = (t: FinanceTx) => expenseParts(t).reduce((s, p) => s + p.amount, 0);
export const incomeOf = (t: FinanceTx) => (t.type === "in" ? t.amount : 0);
/** jumlah satu jenis ("in" pemasukan / "out" pengeluaran) dari satu transaksi */
export const flowOf = (t: FinanceTx, type: "in" | "out") => (type === "in" ? incomeOf(t) : expenseOf(t));

/** Bagi `total` rata ke `n` bagian bulat; selisih pembulatan masuk ke bagian TERAKHIR. */
export function splitEven(total: number, n: number): number[] {
  if (n < 1) return [];
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - base * (n - 1) : base));
}
/** Tanggal jatuh tempo cicilan ke-k (0 = pertama): tanggal sama tiap bulan; tak ada di bulan itu → hari terakhir bulan. */
export function dueDate(firstDue: string, k: number): string {
  const [y, m, d] = firstDue.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + k, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
/** Hitungan rencana cicilan. `error` = cicilan × tenor < pokok (ditolak). */
export function creditPlan(principal: number, installment: number, tenor: number) {
  const totalPay = installment * tenor;
  const totalInterest = totalPay - principal;
  const ok = tenor >= 1 && Number.isInteger(tenor) && principal > 0 && installment > 0 && totalInterest >= 0;
  return {
    ok,
    shortfall: totalInterest < 0,
    totalPay,
    totalInterest,
    principalParts: ok ? splitEven(principal, tenor) : [],
    interestParts: ok ? splitEven(totalInterest, tenor) : [],
  };
}
/** Pembayaran yang tertaut ke satu pembelian (urut tanggal). Pos utang khusus pembelian ini: pembayaran tanpa planTx ke pos itu ikut. */
export function planPayments(purchase: FinanceTx, txs: FinanceTx[]): FinanceTx[] {
  const own = purchase.credit?.ownLiab && purchase.from;
  return txs
    .filter((t) => isDebtPay(t) && (t.planTx === purchase.id || (!!own && !t.planTx && t.to === purchase.from)))
    .sort((a, b) => (a.date + (a.ts ?? "")).localeCompare(b.date + (b.ts ?? "")));
}
export type SchedItem = { due: string; amount: number };
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Rencana cicilan TIDAK RATA (jadwal per baris). Total bunga = total bayar − pokok, dibagi SEBANDING jumlah tiap cicilan
 * dengan pembulatan kumulatif → tiap bagian bunga 0..jumlah cicilan itu, totalnya pas. Pokok cicilan = jumlah − bunganya.
 */
export function customPlan(principal: number, schedule: SchedItem[]) {
  const amounts = schedule.map((s) => s.amount);
  const totalPay = amounts.reduce((s, a) => s + a, 0);
  const totalInterest = totalPay - principal;
  const ok =
    schedule.length >= 1 && schedule.length <= 600 && principal > 0 && totalInterest >= 0 &&
    schedule.every((s) => DAY_RE.test(s.due) && Number.isInteger(s.amount) && s.amount > 0);
  const interestParts: number[] = [];
  let cum = 0;
  let prev = 0;
  if (ok) for (const a of amounts) { cum += a; const upto = Math.floor((totalInterest * cum) / totalPay); interestParts.push(upto - prev); prev = upto; }
  return {
    ok,
    shortfall: totalInterest < 0,
    totalPay,
    totalInterest,
    principalParts: ok ? amounts.map((a, k) => a - interestParts[k]) : [],
    interestParts: ok ? interestParts : [],
    dues: schedule.map((s) => s.due),
  };
}
/** Jadwal rata sebagai baris: dipakai pinjaman tunai supaya tiap tagihan PAS sebesar cicilannya. (Belanja memakai creditPlan, yang
 *  membulatkan pokok & bunga terpisah: selisih 1–2 rupiah per cicilan. Tidak diubah agar cicilan yang sudah lunas tetap lunas.) */
export const evenSchedule = (installment: number, tenor: number, firstDue: string): SchedItem[] =>
  Array.from({ length: Math.min(600, tenor) }, (_, k) => ({ due: dueDate(firstDue, k), amount: installment }));
/** true = belanja ini punya jadwal cicilan (rata atau tidak rata) */
export const hasSchedule = (c?: CreditInfo) => !!c && (!!c.schedule?.length || (!!c.tenor && !!c.installment && !!c.firstDue));
/** SATU-SATUNYA sumber jadwal sebuah belanja: tidak rata (credit.schedule) atau rata (installment × tenor). null = tanpa jadwal. */
export function planOf(purchase: FinanceTx) {
  const c = purchase.credit;
  if (!c) return null;
  if (c.schedule?.length) return customPlan(purchase.amount, c.schedule);
  if (c.tenor && c.installment && c.firstDue) {
    const fd = c.firstDue;
    if (isLoan(purchase)) return customPlan(purchase.amount, evenSchedule(c.installment, c.tenor, fd));
    return { ...creditPlan(purchase.amount, c.installment, c.tenor), dues: Array.from({ length: c.tenor }, (_, k) => dueDate(fd, k)) };
  }
  return null;
}
/**
 * Tiap cicilan sebuah belanja + yang SUDAH TERBAYAR (pokok + bunga pembayaran tertaut s.d. `until`, "9999-12-31" = semua),
 * dialokasikan ke cicilan paling awal dulu. Dasar planStatus (cicilan ke-x, isi otomatis Bayar utang) & planDueRows.
 */
export function planProgress(purchase: FinanceTx, txs: FinanceTx[], until = "9999-12-31") {
  const p = planOf(purchase);
  if (!p?.ok) return null;
  let pool = planPayments(purchase, txs)
    .filter((t) => t.date <= until)
    .reduce((s, t) => s + (t.split ? t.split.principal + t.split.interest : t.amount), 0);
  return p.dues.map((due, k) => {
    const amount = p.principalParts[k] + p.interestParts[k];
    const paid = Math.min(pool, amount);
    pool -= paid;
    return { k, due, amount, principal: p.principalParts[k], interest: p.interestParts[k], paid };
  });
}
/** Status cicilan satu pembelian: x dari n LUNAS (menurut jumlah uang, bukan jumlah transaksi), cicilan berikutnya = cicilan
 *  pertama yang belum lunas, dengan SISA pokok/bunganya (bunga dulu), & jatuh temponya. */
export function planStatus(purchase: FinanceTx, txs: FinanceTx[]) {
  const rows = planProgress(purchase, txs);
  if (!rows) return { paid: planPayments(purchase, txs).length, tenor: undefined, next: null as null | { k: number; principal: number; interest: number; due: string } };
  const open = rows.find((r) => r.paid < r.amount);
  const intRem = open ? Math.max(0, open.interest - open.paid) : 0;
  const next = open ? { k: open.k, principal: open.amount - open.paid - intRem, interest: intRem, due: open.due } : null;
  return { paid: rows.filter((r) => r.paid >= r.amount).length, tenor: rows.length, next };
}

/**
 * CATATAN POS WEALTH (disimpan di private/finance.json `balances`). Satu pos = satu `pid` tetap lintas bulan.
 * Baris PERTAMA sebuah pos (ym terkecil) = definisi + SALDO AWAL bulan itu. Baris lain dengan pid sama di bulan sesudahnya =
 * PERUBAHAN mulai bulan itu, hanya kolom yang diisi (nama, kategori, saldo minimum, …). Nilai (amount/total/paid) di baris
 * perubahan = saldo AWAL bulan itu hasil rekonsiliasi → memutus rantai untuk kolom itu saja. `removed` = pos ditutup mulai bulan itu.
 * Bulan tanpa baris = saldo akhir bulan lalu TERBAWA otomatis, lalu digeser transaksi Buku Kas yang punya Dari/Ke.
 * `amount` aset kas = saldo; aset bernilai = NILAI JUAL (keputusan pemilik). Kewajiban: total & terbayar → sisa.
 */
export type BalanceItem = {
  id: string;
  pid: string;
  ym: string;
  kind: "asset" | "liability";
  group?: BalanceGroup;
  name?: string;
  sub?: string;
  category?: string;
  amount?: number;
  purchase?: number;
  current?: number;
  locked?: number;
  total?: number;
  installment?: number;
  paid?: number;
  /** piutang: tanggal janji bayar ("" = dihapus) */
  due?: string;
  /** REKSADANA (finance-fund.ts): kode produk, status syariah (tidak ada = belum diketahui), unit & modal AWAL bulan, NAB + tanggalnya */
  fund?: string;
  sharia?: boolean;
  units?: number;
  cost?: number;
  nav?: number;
  navDate?: string;
  /** DEPOSITO, SUKUK: tanggal jatuh tempo ("" = dihapus) dan imbal hasil persen per tahun (0 = dihapus) */
  matures?: string;
  rate?: number;
  removed?: boolean;
};

/** Posisi satu pos pada AKHIR bulan (hasil hitungan). Kewajiban: amount/opening/flow = SISA utang. */
export type Position = {
  pid: string;
  kind: "asset" | "liability";
  group: BalanceGroup;
  name: string;
  sub: string;
  category: string;
  amount: number;
  /** saldo awal bulan (sesudah rekonsiliasi) */
  opening: number;
  /** mutasi dari transaksi bulan ini */
  flow: number;
  /** penyesuaian rekonsiliasi = saldo awal − saldo akhir bulan lalu */
  adjust: number;
  purchase?: number;
  current?: number;
  locked?: number;
  installment?: number;
  due?: string;
  /** pos reksadana: saldonya dihitung dari unit × NAB, jangan diketik */
  fund?: string;
  matures?: string;
  rate?: number;
  total: number;
  paid: number;
  totalFlow: number;
  paidFlow: number;
};

/** Data lama: pengeluaran yang menyentuh pos kewajiban (belanja paylater / bayar utang) → jenis "debt". */
export function normalizeTxs(txs: FinanceTx[], liabPids: Set<string>): FinanceTx[] {
  return txs.map((t0) => {
    const t: FinanceTx = t0.type === "out" && ((t0.from && liabPids.has(t0.from)) || (t0.to && liabPids.has(t0.to))) ? { ...t0, type: "debt" } : t0;
    // belanja paylater lama (sumber = utang, tujuan bukan utang) → klasifikasi "Belum diklasifikasikan" (hanya MENAMBAH field)
    if (t.type === "debt" && !t.credit && t.from && liabPids.has(t.from) && !(t.to && liabPids.has(t.to))) return { ...t, credit: { cls: "unclassified" } };
    return t;
  });
}

/** Golongan aset (urutan tampil) — mengikuti sheet Wealth System pemilik; "Aset Tetap" digabung ke Tidak Lancar. */
/** PIUTANG ("receivable") = uang yang dipinjamkan / ditalangi, satu pos per orang. Bukan kas (tidak ikut Sisa aman), tetap aset.
 *  Pinjamkan = transfer kas → piutang · dibayar kembali = transfer piutang → kas · tidak dibayar = pengeluaran DARI pos piutang. */
export const ASSET_GROUPS = ["current", "investment", "noncurrent", "productive", "personal", "receivable"] as const;
/** Golongan kewajiban: utang/tunggakan · paylater & pinjaman daring · DANA TITIPAN (uang milik orang/lembaga lain yang dipegang
 *  di kas sendiri, mis. uang kas sekolah). Titipan BUKAN utang: tidak masuk ringkasan/ramalan/tagihan utang, tetapi tetap
 *  mengurangi kekayaan bersih dan "Sisa aman" (uangnya bukan milik Anda). Terima = transfer DARI pos titipan KE kas;
 *  pakai/kembalikan = transfer DARI kas KE pos titipan (transfer tidak pernah dihitung pemasukan/pengeluaran). */
export const LIABILITY_GROUPS = ["debt", "paylater", "trust"] as const;
export type AssetGroup = (typeof ASSET_GROUPS)[number];
export type LiabilityGroup = (typeof LIABILITY_GROUPS)[number];
export type BalanceGroup = AssetGroup | LiabilityGroup;

export const groupOf = (b: { kind: "asset" | "liability"; group?: BalanceGroup }): BalanceGroup =>
  b.group && (b.kind === "asset" ? (ASSET_GROUPS as readonly string[]) : (LIABILITY_GROUPS as readonly string[])).includes(b.group)
    ? b.group
    : b.kind === "asset"
      ? "current"
      : "debt";
/** Pos dana titipan? (lihat LIABILITY_GROUPS) */
export const isReceivable = (b: { kind: "asset" | "liability"; group?: BalanceGroup }) => b.kind === "asset" && groupOf(b) === "receivable";
export const isTrust = (b: { kind: "asset" | "liability"; group?: BalanceGroup }) => b.kind === "liability" && groupOf(b) === "trust";
/**
 * PERBAIKAN DATA 2.5.2–2.5.4: validasi simpan lama membuang golongan "trust", jadi pos Dana titipan tersimpan tanpa golongan
 * (terbaca sebagai utang). Pos kewajiban yang SEMUA transaksinya transfer berkategori "Titipan" (hanya dibuat oleh
 * Terima/Pakai titipan) dan tidak punya golongan lain dikembalikan ke "trust" di baris definisinya. Pos lain tidak disentuh.
 */
export function repairTrust(balances: BalanceItem[], txs: FinanceTx[]): BalanceItem[] {
  const pids = new Set(balances.filter((b) => b.kind === "liability").map((b) => b.pid));
  const fix = new Set<string>();
  for (const pid of pids) {
    const rows = balances.filter((b) => b.pid === pid);
    if (rows.some((b) => b.group)) continue;
    const used = txs.filter((t) => t.from === pid || t.to === pid);
    if (used.length && used.every((t) => t.type === "transfer" && t.category === "Titipan")) fix.add(pid);
  }
  if (!fix.size) return balances;
  const born = new Map<string, BalanceItem>();
  for (const b of balances) if (fix.has(b.pid) && (!born.has(b.pid) || b.ym < born.get(b.pid)!.ym)) born.set(b.pid, b);
  const heads = new Set(born.values());
  return balances.map((b) => (heads.has(b) ? { ...b, group: "trust" } : b));
}
/** Golongan berformat kas (saldo + saldo minimum); selainnya berformat nilai beli / kini / jual. */
export const isCashGroup = (g: BalanceGroup) => g === "current" || g === "investment";
/** Saldo yang benar-benar bisa dipakai (di atas saldo minimum). */
export const usableOf = (p: { amount: number; locked?: number }) => Math.max(0, p.amount - (p.locked ?? 0));
const remaining = (total: number, paid: number) => Math.max(0, total - paid);

type Work = Omit<Position, "opening" | "flow" | "adjust" | "totalFlow" | "paidFlow" | "group"> & { group?: BalanceGroup };
const META = ["group", "name", "sub", "category", "purchase", "current", "locked", "installment", "due", "fund", "matures", "rate"] as const;

/**
 * Posisi akhir tiap bulan dari `fromYm` s.d. `toYm` ("YYYY-MM"), dihitung berantai mulai bulan catatan pertama.
 * Efek transaksi (hanya yang punya from/to): `from` aset −jumlah · `to` aset +jumlah · `from` kewajiban = utang baru
 * (total +jumlah, mis. belanja paylater) · `to` kewajiban = pembayaran (terbayar +jumlah).
 */
export function wealthSeries(items: BalanceItem[], txs: FinanceTx[], fromYm: string, toYm: string): Map<string, Position[]> {
  const out = new Map<string, Position[]>();
  if (!items.length) return out;
  const first = items.reduce((m, b) => (b.ym < m ? b.ym : m), items[0].ym);
  const rowsBy = new Map<string, BalanceItem[]>();
  for (const b of items) rowsBy.set(b.ym, [...(rowsBy.get(b.ym) ?? []), b]);
  const txBy = new Map<string, FinanceTx[]>();
  for (const t of txs) if (t.from || t.to) txBy.set(t.date.slice(0, 7), [...(txBy.get(t.date.slice(0, 7)) ?? []), t]);
  const state = new Map<string, Work>();
  const value = (w: { kind: string; amount: number; total: number; paid: number }) => (w.kind === "asset" ? w.amount : remaining(w.total, w.paid));
  for (let m = first; m <= toYm; m = shiftYm(m, 1)) {
    const prev = new Map([...state].map(([k, w]) => [k, value(w)]));
    for (const r of rowsBy.get(m) ?? []) {
      if (r.removed) {
        state.delete(r.pid);
        continue;
      }
      const w: Work = state.get(r.pid) ?? { pid: r.pid, kind: r.kind, name: "", sub: "", category: "", amount: 0, total: 0, paid: 0 };
      for (const k of META) if (r[k] !== undefined) (w as Record<string, unknown>)[k] = r[k];
      if (r.amount !== undefined) w.amount = r.amount;
      if (r.total !== undefined) w.total = r.total;
      if (r.paid !== undefined) w.paid = r.paid;
      state.set(r.pid, w);
    }
    const base = new Map([...state].map(([k, w]) => [k, { amount: w.amount, total: w.total, paid: w.paid }]));
    const move = (pid: string | undefined, sign: 1 | -1, a: number) => {
      const w = pid ? state.get(pid) : undefined;
      if (!w) return;
      if (w.kind === "asset") w.amount += sign * a;
      else if (sign < 0) w.total += a;
      else w.paid += a;
    };
    for (const t of txBy.get(m) ?? []) {
      move(t.from, -1, t.amount);
      // bayar utang berpecahan: kas turun sebesar total, utang hanya berkurang sebesar POKOK
      move(t.to, 1, t.split ? t.split.principal : t.amount);
    }
    if (m >= fromYm) {
      out.set(
        m,
        [...state.values()].map((w) => {
          const b = base.get(w.pid)!;
          const opening = value({ kind: w.kind, ...b });
          const amount = value(w);
          const before = prev.get(w.pid);
          return { ...w, group: groupOf(w), amount, opening, flow: amount - opening, adjust: before === undefined ? 0 : opening - before, totalFlow: w.total - b.total, paidFlow: w.paid - b.paid };
        }),
      );
    }
  }
  return out;
}

/** Satu lilin SALDO (akumulasi pemasukan − pengeluaran) untuk satu periode. */
export type BalanceCandle = { key: string; open: number; high: number; low: number; close: number; income: number; expense: number };

/**
 * Lilin saldo per periode untuk diagram candlestick. `periods` harus BERURUTAN dan BERSAMBUNG
 * (`to` periode ini = `from` periode berikutnya; `to` eksklusif, format "YYYY-MM-DD").
 * open = saldo sebelum periode · close = saldo di akhir · high/low = saldo berjalan tertinggi/terendah
 * (urut tanggal, lalu `ts`) · saldo = Σ pemasukan − pengeluaran sejak transaksi pertama (sama dengan balanceSheet).
 */
export function balanceCandles(txs: FinanceTx[], periods: { key: string; from: string; to: string }[]): BalanceCandle[] {
  const moves = txs
    .map((t) => ({ date: t.date, ts: t.ts ?? "", inc: incomeOf(t), exp: expenseOf(t) }))
    .filter((m) => m.inc || m.exp)
    .sort((a, b) => a.date.localeCompare(b.date) || a.ts.localeCompare(b.ts));
  let i = 0;
  let bal = 0;
  const first = periods[0]?.from ?? "";
  for (; i < moves.length && moves[i].date < first; i++) bal += moves[i].inc - moves[i].exp;
  return periods.map((p) => {
    const open = bal;
    let high = bal, low = bal, income = 0, expense = 0;
    for (; i < moves.length && moves[i].date < p.to; i++) {
      bal += moves[i].inc - moves[i].exp;
      income += moves[i].inc;
      expense += moves[i].exp;
      if (bal > high) high = bal;
      if (bal < low) low = bal;
    }
    return { key: p.key, open, high, low, close: bal, income, expense };
  });
}

/** Total aset / kewajiban per bulan (Jan–Des = 0–11) dari wealthSeries; bulan sesudah `lastYm` (masa depan) = 0. */
export function monthlyWealth(series: Map<string, Position[]>, year: number, kind: "asset" | "liability", lastYm: string): number[] {
  return Array.from({ length: 12 }, (_, i) => {
    const m = `${year}-${String(i + 1).padStart(2, "0")}`;
    return m > lastYm ? 0 : (series.get(m) ?? []).reduce((s, p) => (p.kind === kind ? s + p.amount : s), 0);
  });
}

export function yearlyTotals(txs: FinanceTx[]): { year: string; income: number; expense: number }[] {
  const by = new Map<string, { income: number; expense: number }>();
  for (const t of txs) {
    const y = t.date.slice(0, 4);
    const r = by.get(y) ?? { income: 0, expense: 0 };
    r.income += incomeOf(t);
    r.expense += expenseOf(t);
    by.set(y, r);
  }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([year, r]) => ({ year, ...r }));
}

/** Jumlah per bulan (Jan–Des = indeks 0–11) untuk satu jenis transaksi di satu tahun. */
export function monthlyTotals(txs: FinanceTx[], year: number, type: "in" | "out"): number[] {
  const out = Array<number>(12).fill(0);
  const y = String(year);
  for (const t of txs) if (t.date.startsWith(y)) out[Number(t.date.slice(5, 7)) - 1] += flowOf(t, type);
  return out;
}

/** Total satu jenis transaksi pada bulan "YYYY-MM". */
export function monthTotal(txs: FinanceTx[], ym: string, type: "in" | "out"): number {
  return txs.reduce((s, t) => (t.date.startsWith(ym) ? s + flowOf(t, type) : s), 0);
}

/**
 * PEMINDAHAN DANA sebulan (BUKAN pemasukan/pengeluaran):
 * debt = pinjaman tunai diterima (transfer DARI pos utang) + pokok utang yang dibayar (bunga + denda sudah masuk
 * pengeluaran "Biaya utang", jadi tidak dihitung di sini) · transfer = pindah antar-pos kekayaan (menabung, tarik tunai, dst).
 */
export function monthMoves(txs: FinanceTx[], ym: string, liabPids: Set<string>): { debt: number; transfer: number } {
  let debt = 0;
  let transfer = 0;
  for (const t of txs) {
    if (!t.date.startsWith(ym)) continue;
    if (t.type === "transfer") {
      if (t.from && liabPids.has(t.from)) debt += t.amount;
      else transfer += t.amount;
    }
    // pokok yang dibayar: hanya yang BUKAN pengeluaran (mode "pay": pokok umumnya sudah masuk pengeluaran)
    else if (isDebtPay(t) && !(debtMode === "pay" && principalIsExpense(t))) debt += payPrincipal(t);
  }
  return { debt, transfer };
}

/** Gerak utang sebulan (kartu Utang / Paylater di Buku Kas): utang BARU (belanja dengan utang + pinjaman tunai diterima)
 *  dan pokok yang DIBAYAR. Bunga & denda tidak mengubah sisa utang, jadi tidak ikut. */
export function debtFlow(txs: FinanceTx[], ym: string, liabPids: Set<string>): { added: number; paid: number } {
  let added = 0;
  let paid = 0;
  for (const t of txs) {
    if (!t.date.startsWith(ym)) continue;
    if (isPurchase(t)) added += t.amount;
    else if (t.type === "transfer" && t.from && liabPids.has(t.from)) added += t.amount;
    else if (isDebtPay(t)) paid += payPrincipal(t);
  }
  return { added, paid };
}

/**
 * Persentase perubahan tiap bulan dibanding bulan sebelumnya (Januari dibanding Desember tahun lalu).
 * Bila bulan sebelumnya 0 → 0 (permintaan pemilik: awal pencatatan dianggap 0%).
 */
export function monthlyChange(values: number[], prevDecember: number): number[] {
  return values.map((v, i) => {
    const prev = i === 0 ? prevDecember : values[i - 1];
    return prev === 0 ? 0 : (v - prev) / prev;
  });
}

/** Saldo akumulatif per bulan (neraca saldo): saldo awal, masuk, keluar, saldo akhir. Saldo awal Januari = selisih semua transaksi sebelum tahun itu. */
export function balanceSheet(txs: FinanceTx[], year: number) {
  const before = txs.reduce((s, t) => (t.date >= `${year}-01-01` ? s : s + incomeOf(t) - expenseOf(t)), 0);
  const inc = monthlyTotals(txs, year, "in");
  const exp = monthlyTotals(txs, year, "out");
  let open = before;
  return inc.map((income, i) => {
    const expense = exp[i];
    const row = { opening: open, income, expense, closing: open + income - expense };
    open = row.closing;
    return row;
  });
}

/**
 * Baca jumlah Rupiah yang diketik/ditempel: "Rp12.500,00" · "12.500" · "12500" · "12,500.50" → 12500.
 * Pemisah (titik/koma) yang diikuti 1–2 angka di AKHIR = desimal (dibuang, dibulatkan); pemisah lain = ribuan.
 */
export function parseRupiah(s: string): number {
  if (s.trim().startsWith("=")) return formula(s) ?? 0;
  return Math.round(readNumber(s.replace(/[^\d.,]/g, "")));
}
function readNumber(t: string): number {
  const m = /^(.*)[.,](\d{1,2})$/.exec(t);
  const int = Number((m ? m[1] : t).replace(/[.,]/g, "") || 0);
  return m ? int + Number(`0.${m[2]}`) : int;
}

/** Hitungan ala Excel di isian jumlah: "=5600+59500" → 65100. Mengenal + - * / ( ) dan persen. Belum lengkap, salah tulis, atau hasil minus → null. */
export function formula(s: string): number | null {
  const src = s.trim().slice(1).replace(/\s/g, "").replace(/[×x]/gi, "*").replace(/[÷:]/g, "/").replace(/−/g, "-");
  const tok = src.match(/[\d.,]+|[-+*/()%]/g) ?? [];
  if (tok.join("") !== src) return null;
  let i = 0;
  const atom = (): number => {
    const t = tok[i++];
    if (t === "-") return -atom();
    let v = NaN;
    if (t === "(") { v = sum(); if (tok[i++] !== ")") return NaN; }
    else if (t && /\d/.test(t)) v = /^0[.,]\d+$/.test(t) ? Number(t.replace(",", ".")) : readNumber(t); // 0,125 = desimal, 1.250 = ribuan
    while (tok[i] === "%") { i++; v /= 100; }
    return v;
  };
  const product = (): number => { let v = atom(); while (tok[i] === "*" || tok[i] === "/") v = tok[i++] === "*" ? v * atom() : v / atom(); return v; };
  const sum = (): number => { let v = product(); while (tok[i] === "+" || tok[i] === "-") v = tok[i++] === "+" ? v + product() : v - product(); return v; };
  const v = sum();
  return i === tok.length && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
}

/** Baca bilangan desimal (kuantitas): koma atau titik = pemisah desimal ("1,5" → 1.5). Tak terbaca → NaN. */
export function parseDecimal(s: string): number {
  const t = s.trim().replace(",", ".");
  return t === "" ? NaN : Number(t);
}

/** "YYYY-MM" digeser n bulan. */
export function shiftYm(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// ── MONTHLY CASH FLOW (anggaran vs aktual) ──
// Struktur mengikuti sheet pemilik: Incomes (Active · Other) dan Expenses (Fixed · Variable · Discretionary).
// Tiap baris anggaran: Item, Sub-item, Projected/D (jatuh tempo, opsional), Q, P → T = Q × P.
// ACTUAL tidak diketik: diambil otomatis dari transaksi Ledger bulan itu (jenis sesuai bagian, Kategori = Item,
// dan bila Sub-item diisi: Keterangan memuat Sub-item). Variance = Actual − Projected/T.
export const CF_SECTIONS = ["active", "other", "fixed", "variable", "discretionary"] as const;
export type CfSection = (typeof CF_SECTIONS)[number];
export const cfType = (s: CfSection): "in" | "out" => (s === "active" || s === "other" ? "in" : "out");
export type BudgetLine = { id: string; ym: string; section: CfSection; item: string; sub: string; due?: string; qty: number; price: number; /** pos (pid) yang membiayai baris ini: rencana saja, tidak mengubah Aktual */ pos?: string; key?: string; removed?: boolean; ack?: boolean };

// ── ANGGARAN BERANTAI (projected otomatis tiap bulan) ──
// `budget` tersimpan JARANG: baris di bulan M hanya ada bila diubah/ditambah/dihapus di bulan itu. Baris yang sama di bulan-bulan
// berikutnya diwarisi otomatis (rantai `key`; baris lama tanpa key → key = id). Bulan tanpa baris sendiri = salinan bulan terakhir
// ≤ bulan itu. Hapus = baris penanda `removed` (menyimpan nilai terakhir); di bulan berikutnya muncul sebagai "hantu" bertanda
// sampai dipilih Masukkan lagi (baris biasa) atau Hapus juga (`ack`).
export type BudgetRow = BudgetLine & { from?: string };
const bKey = (l: BudgetLine) => l.key ?? l.id;
const newId = () => Math.random().toString(36).slice(2, 14);
/** Tanggal jatuh tempo digeser ke bulan `ym` (hari sama, dipotong ke akhir bulan). */
const shiftDue = (due: string | undefined, ym: string) => {
  if (!due) return undefined;
  const last = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
  return `${ym}-${String(Math.min(Number(due.slice(8, 10)), last)).padStart(2, "0")}`;
};
const chains = (budget: BudgetLine[]) => {
  const m = new Map<string, BudgetLine[]>();
  for (const b of budget) m.set(bKey(b), [...(m.get(bKey(b)) ?? []), b]);
  for (const v of m.values()) v.sort((a, b) => a.ym.localeCompare(b.ym));
  return m;
};
/** Baris anggaran efektif bulan `ym` (id = key rantai, stabil) + "hantu" baris yang dihapus di bulan sebelumnya. */
export function budgetAt(budget: BudgetLine[], ym: string): { lines: BudgetRow[]; ghosts: BudgetLine[] } {
  const lines: BudgetRow[] = [];
  const ghosts: BudgetLine[] = [];
  for (const [key, rows] of chains(budget)) {
    const row = [...rows].reverse().find((r) => r.ym <= ym);
    if (!row) continue;
    if (row.removed) {
      if (!row.ack && row.ym === shiftYm(ym, -1)) ghosts.push(row);
      continue;
    }
    lines.push({ ...row, id: key, key, ym, due: shiftDue(row.due, ym), ...(row.ym !== ym ? { from: row.ym } : {}) });
  }
  return { lines, ghosts };
}
const stored = (l: BudgetLine, ym: string, extra: Partial<BudgetLine>): BudgetLine => {
  const rest = { ...l } as BudgetRow;
  delete rest.from;
  return { ...rest, ...extra, id: newId(), key: bKey(l), ym };
};
/** Ubah satu baris di bulan `ym` (rantai `key`): ubah baris bulan itu, atau cabangkan baris baru di bulan itu. */
export function budgetPatch(budget: BudgetLine[], ym: string, key: string, patch: Partial<BudgetLine>): BudgetLine[] {
  const own = budget.find((b) => bKey(b) === key && b.ym === ym);
  if (own) return budget.map((b) => (b === own ? { ...b, ...patch } : b));
  const base = budgetAt(budget, ym).lines.find((l) => l.id === key);
  return base ? [...budget, stored(base, ym, patch)] : budget;
}
/** Hapus baris di bulan `ym`: baris baru bulan itu hilang begitu saja; baris warisan diberi penanda `removed`. */
export function budgetRemove(budget: BudgetLine[], ym: string, key: string): BudgetLine[] {
  const rows = budget.filter((b) => bKey(b) === key);
  const earlier = rows.some((b) => b.ym < ym);
  const own = rows.find((b) => b.ym === ym);
  if (own && !earlier) return budget.filter((b) => b !== own);
  const base = own ?? budgetAt(budget, ym).lines.find((l) => l.id === key);
  if (!base) return budget;
  const mark = stored(base, ym, { removed: true, ack: undefined });
  return [...budget.filter((b) => b !== own), mark];
}
/** Konfirmasi baris warisan: salin nilainya jadi baris tersimpan di bulan `ym` (tidak lagi mengikuti perubahan bulan lebih awal). */
export function budgetConfirm(budget: BudgetLine[], ym: string, keys: string[]): BudgetLine[] {
  const eff = budgetAt(budget, ym).lines;
  const add = keys.flatMap((k) => {
    const base = eff.find((l) => l.id === k && l.from);
    return base ? [stored(base, ym, {})] : [];
  });
  return add.length ? [...budget, ...add] : budget;
}
/** Pilihan atas "hantu": `keep` = masukkan lagi (baris biasa mulai bulan ini); `drop` = hapus juga (tanda `ack`). */
export function budgetGhost(budget: BudgetLine[], ym: string, ghost: BudgetLine, action: "keep" | "drop"): BudgetLine[] {
  const rest = budget.filter((b) => !(bKey(b) === bKey(ghost) && b.ym === ym));
  return [...rest, action === "keep" ? stored({ ...ghost, due: shiftDue(ghost.due, ym) }, ym, { removed: undefined, ack: undefined }) : stored(ghost, ym, { removed: true, ack: true })];
}

/**
 * Bagi transaksi bulan `ym` ke baris anggaran: per transaksi, cari baris dengan Item = Kategori (menurut Kamus Ejaan: tanpa beda huruf
 * besar/kecil, spasi, tanda hubung, atau alias terdaftar) di
 * bagian yang jenisnya cocok; utamakan baris yang Sub-item-nya ada di Keterangan, lalu baris tanpa Sub-item, lalu (bila Item itu
 * hanya punya satu baris dan baris itu berjatuh tempo) baris tagihan tunggal itu. Tiap transaksi
 * dihitung SEKALI. Yang tak cocok dengan baris mana pun = "tidak teranggarkan" (per jenis).
 */
export function allocateActuals(lines: BudgetLine[], txs: FinanceTx[], ym: string, dict: SpellEntry[] = []) {
  const actual = new Map<string, number>();
  /** transaksi → baris yang cocok (dipakai setAside) */
  const hits: { txId: string; lineId: string; amount: number }[] = [];
  const unbudgeted = { in: 0, out: 0 };
  /** rincian "tidak teranggarkan" per Kategori (digabung menurut Kamus Ejaan; label = ejaan baku), urut terbesar dulu */
  const unByKey = { in: new Map<string, { category: string; amount: number }>(), out: new Map<string, { category: string; amount: number }>() };
  // pembanding = Kamus Ejaan (beda huruf besar/kecil, spasi, tanda hubung, atau alias terdaftar = sama)
  const sp = makeSpeller(dict);
  const mine = lines.filter((l) => l.ym === ym);
  for (const t of txs) {
    if (!t.date.startsWith(ym)) continue;
    // bagian yang dihitung: pemasukan, atau tiap bagian pengeluaran dari expenseParts (belanja utang, biaya utang)
    const parts = t.type === "in" ? [{ type: "in" as const, amount: t.amount, category: t.category }] : expenseParts(t).map((p) => ({ type: "out" as const, ...p }));
    const note = looseKey(t.note);
    for (const { type, amount, category } of parts) {
      const cands = mine.filter((l) => cfType(l.section) === type && l.item.trim() && sp.key(l.item) === sp.key(category));
      const bySub = cands.find((l) => l.sub.trim() && sp.variants(l.sub).some((v) => note.includes(v)));
      // Tagihan tunggal: bila Item itu hanya punya SATU baris dan baris itu punya tanggal jatuh tempo (= tagihan, mis.
      // "Tagihan Internet · Biznet"), pembayaran dengan Kategori sama dianggap untuknya walau Keterangan tak menyebut Sub-item.
      // Baris tanpa jatuh tempo (mis. "Lainnya · Hibah") TIDAK — kategori serba-guna jangan tersedot.
      const lone = cands.length === 1 && cands[0].due ? cands[0] : null;
      const line = bySub ?? cands.find((l) => !l.sub.trim()) ?? lone;
      if (line) {
        actual.set(line.id, (actual.get(line.id) ?? 0) + amount);
        hits.push({ txId: t.id, lineId: line.id, amount });
      } else {
        unbudgeted[type] += amount;
        const label = sp.canon(category) || UNCATEGORIZED;
        const k = sp.key(label);
        const cur = unByKey[type].get(k);
        unByKey[type].set(k, { category: cur?.category ?? label, amount: (cur?.amount ?? 0) + amount });
      }
    }
  }
  const sorted = (m: Map<string, { category: string; amount: number }>) => [...m.values()].sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
  const unbudgetedBy = { in: sorted(unByKey.in), out: sorted(unByKey.out) };
  return { actual, unbudgeted, unbudgetedBy, hits };
}

/** Saran angka anggaran bulan `ym` = aktual bulan sebelumnya, hanya untuk baris terbawa yang belum dikonfirmasi dan yang angkanya memang berbeda. */
export function budgetSuggest(budget: BudgetLine[], txs: FinanceTx[], ym: string, dict: SpellEntry[] = []) {
  const prev = shiftYm(ym, -1);
  const { actual } = allocateActuals(budgetAt(budget, prev).lines, txs, prev, dict);
  return new Map(budgetAt(budget, ym).lines.flatMap((l) => {
    const a = actual.get(l.id) ?? 0;
    return l.from && a > 0 && a !== l.qty * l.price ? [[l.id, a] as const] : [];
  }));
}

/** Terpakai vs anggaran. Baris beranggaran 0 dipisah ke `extra`: kalau ikut dibagi, persennya melonjak padahal anggarannya tidak dilewati. */
export function budgetUse(lines: BudgetLine[], actual: Map<string, number>) {
  const r = { budget: 0, used: 0, extra: 0 };
  for (const l of lines) {
    const p = l.qty * l.price, a = actual.get(l.id) ?? 0;
    r.budget += p;
    if (p > 0) r.used += a;
    else r.extra += a;
  }
  return r;
}

// ── TAGIHAN UTANG BERJADWAL (Cash Flow → "Debt payments") ──
// Tagihan per pos utang (mis. detail paylater Kredivo): tanggal jatuh tempo + jumlah. Muncul OTOMATIS di Cash Flow bulan yang memuat
// tanggalnya. Tagihannya sendiri BUKAN pengeluaran; yang dihitung = transaksi Bayar utang (lihat expenseParts & cara hitung utang).
export type DebtDue = { id: string; pid: string; due: string; amount: number };
export type DueState = "paid" | "partial" | "open" | "overdue";
/** Status tiap tagihan: pokok yang sudah dibayar ke pos itu (transaksi Bayar utang, s.d. akhir bulan ym) dialokasikan ke tagihan
 *  berurutan tanggal (yang paling awal lunas dulu). overdue = belum lunas & lewat `today` (YYYY-MM-DD, kosong = tidak dinilai). */
export function dueStatus(dues: DebtDue[], txs: FinanceTx[], ym: string, today: string): { due: DebtDue; paid: number; state: DueState }[] {
  const out: { due: DebtDue; paid: number; state: DueState }[] = [];
  /** pinjaman tunai TANPA jadwal: tagihannya manual, jadi pembayaran yang tertaut ke sana tetap melunasi tagihan manual */
  const free = new Set(txs.filter((t) => t.type === "transfer" && !hasSchedule(t.credit)).map((t) => t.id));
  for (const pid of new Set(dues.map((d) => d.pid))) {
    // pembayaran yang tertaut ke jadwal cicilan sebuah belanja (planTx) dihitung di planDueRows, bukan di tagihan manual
    let pool = txs
      .filter((t) => t.type === "debt" && !t.credit && (!t.planTx || free.has(t.planTx)) && t.to === pid && t.date <= `${ym}-31`)
      .reduce((s, t) => s + (t.split ? t.split.principal : t.amount), 0);
    for (const d of dues.filter((x) => x.pid === pid).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id))) {
      const paid = Math.min(pool, d.amount);
      pool -= paid;
      out.push({ due: d, paid, state: d.amount > 0 && paid >= d.amount ? "paid" : paid > 0 ? "partial" : today && d.due < today ? "overdue" : "open" });
    }
  }
  return out;
}

/** Baris tagihan OTOMATIS dari jadwal cicilan belanja dengan utang & pinjaman tunai: satu baris per cicilan (id "plan:<tx>:<k>", pid = pos utang),
 *  jumlah = cicilan (pokok + bunga). Terbayar = pokok + bunga pembayaran yang tertaut ke belanja itu (planPayments, s.d. akhir
 *  bulan ym), dialokasikan ke cicilan paling awal dulu. Tidak disimpan di berkas — selalu dihitung dari transaksi. */
export function planDueRows(txs: FinanceTx[], ym: string, today: string): { due: DebtDue; paid: number; state: DueState; planTx: string; k: number; tenor: number }[] {
  const out: { due: DebtDue; paid: number; state: DueState; planTx: string; k: number; tenor: number }[] = [];
  for (const p of txs) {
    if (!isPlanned(p) || !p.from) continue;
    const rows = planProgress(p, txs, `${ym}-31`);
    if (!rows) continue;
    for (const r of rows) {
      out.push({ due: { id: `plan:${p.id}:${r.k}`, pid: p.from, due: r.due, amount: r.amount }, paid: r.paid, state: r.paid >= r.amount ? "paid" : r.paid > 0 ? "partial" : today && r.due < today ? "overdue" : "open", planTx: p.id, k: r.k, tenor: rows.length });
    }
  }
  return out;
}
/** Pecahan pembayaran `n` untuk cicilan ke-k sebuah belanja: bunga cicilan itu dulu (yang belum terbayar), sisanya pokok. */
export function planPaySplit(purchase: FinanceTx, k: number, alreadyPaid: number, n: number): { principal: number; interest: number } {
  const plan = planOf(purchase);
  const intK = plan?.ok ? plan.interestParts[k] ?? 0 : 0;
  const interest = Math.min(n, Math.max(0, intK - alreadyPaid));
  return { principal: n - interest, interest };
}

/** Ringkasan baris Pembayaran Utang (lihat debtPaySummary). */
export type DebtPaySummary = {
  /** anggaran = tagihan bulan ini yang pembayarannya DIHITUNG pengeluaran */
  projected: number;
  /** seluruh pengeluaran dari Bayar utang bulan ini (= scheduled + Σ unscheduled) */
  actual: number;
  /** bagian aktual untuk pos/belanja yang punya tagihan (terhitung) bulan ini → dibandingkan dengan `projected` */
  scheduled: number;
  /** pembayaran ke pos yang TIDAK punya tagihan terhitung bulan ini (mis. utang tanpa jadwal), per pos utang, terbesar dulu */
  unscheduled: { pid: string; amount: number }[];
};

/**
 * Mode "pay": ringkasan Cash Flow memuat baris PEMBAYARAN UTANG di bawah Pengeluaran.
 *  · Anggaran = tagihan bulan `ym` (tabel Pembayaran Utang: tagihan manual + cicilan otomatis), KECUALI tagihan yang pokoknya
 *               memang bukan pengeluaran di mode ini (pengembalian pinjaman tunai, cicilan belanja produktif) — supaya sejalan dengan Aktual.
 *  · Aktual   = seluruh pengeluaran dari transaksi Bayar utang bulan itu (pokok yang dihitung pengeluaran + bunga + denda),
 *               APA PUN kategorinya — jadi tidak perlu Item anggaran "Kredivo" dst. dan salah kategori tidak membuatnya hilang.
 *               Dipisah: `scheduled` (pos/belanja yang punya tagihan terhitung) vs `unscheduled` (sisanya, per pos) supaya selisih
 *               terhadap tagihan tetap jujur.
 * Transaksi itu dikeluarkan dari pencocokan Item (lihat cfBudgetTxs) → tidak masuk "Tidak teranggarkan" dan tidak terhitung dua kali.
 * Mode "buy": null — pokok bukan pengeluaran; bunga/denda tetap lewat Item "Biaya utang" seperti biasa.
 */
export function debtPaySummary(dues: DebtDue[], txs: FinanceTx[], ym: string): DebtPaySummary | null {
  if (debtMode !== "pay") return null;
  const manual = dueStatus(dues, txs, ym, "").filter((s) => s.due.due.startsWith(ym) && !loanPids.has(s.due.pid));
  const plans = planDueRows(txs, ym, "").filter((s) => s.due.due.startsWith(ym) && !productivePlans.has(s.planTx) && !loanIds.has(s.planTx));
  const projected = [...manual, ...plans].reduce((s, x) => s + x.due.amount, 0);
  const billPids = new Set(manual.map((s) => s.due.pid));
  const billPlans = new Set(plans.map((s) => s.planTx));
  let scheduled = 0;
  const off = new Map<string, number>();
  for (const t of txs) {
    if (!t.date.startsWith(ym) || !isDebtPay(t)) continue;
    const amount = expenseOf(t);
    if (amount <= 0) continue;
    const hasBill = t.planTx ? billPlans.has(t.planTx) || (!!t.to && billPids.has(t.to)) : !!t.to && billPids.has(t.to);
    if (hasBill) scheduled += amount;
    else off.set(t.to ?? "", (off.get(t.to ?? "") ?? 0) + amount);
  }
  const unscheduled = [...off].map(([pid, amount]) => ({ pid, amount })).sort((a, b) => b.amount - a.amount);
  return { projected, actual: scheduled + unscheduled.reduce((s, u) => s + u.amount, 0), scheduled, unscheduled };
}
/** Transaksi yang dicocokkan ke Item anggaran (allocateActuals): mode "pay" tanpa Bayar utang (punya baris sendiri, debtPaySummary). */
export const cfBudgetTxs = (txs: FinanceTx[]) => (debtMode === "pay" ? txs.filter((t) => !isDebtPay(t)) : txs);

/** Satu tagihan yang belum lunas di bulan itu: tagihan utang (pid; `planTx` bila cicilan otomatis) atau baris anggaran berjatuh tempo (lineId). */
export type OutlookBill = { key: string; date: string; left: number; pid?: string; planTx?: string; lineId?: string };
/**
 * KEADAAN BULAN `ym` (dipakai panel ringkasan Arus Kas & Saran untukmu — satu hitungan, angka selalu sama):
 *  · bills      = tagihan bulan itu yang belum lunas: tagihan utang (manual + cicilan otomatis) + baris anggaran Pengeluaran
 *                 yang punya tanggal jatuh tempo di bulan itu dan aktualnya belum mencapai anggaran; urut tanggal
 *  · cash       = uang yang bisa dipakai di pos kas (isCashGroup, setelah saldo minimum) DIKURANGI sisa dana titipan (trustHeld:
 *                 uang orang lain yang ada di kas Anda). Bisa minus bila titipan sudah terpakai untuk keperluan pribadi.
 *  · billsLeft  = sisa tagihan utang bulan itu · budgetLeft = sisa anggaran Pengeluaran yang belum terpakai
 *  · safe       = cash − billsLeft − budgetLeft (Sisa Aman Dibelanjakan) · daysLeft = sisa hari termasuk hari ini (0 bila bukan bulan berjalan)
 *  · uang yang DISISIHKAN (`aside`, finance-aside.ts) tetap dicadangkan: yang masih di kas ikut budgetLeft sampai dibelanjakan;
 *    yang sudah di luar kas (mis. Aset Lancar → pos lain, atau di bawah saldo minimum) tidak dipotong dari kas untuk kedua kalinya
 * `actual` = hasil allocateActuals untuk `lines`; `positions` = posisi Wealth bulan itu.
 */
export function monthOutlook(o: { ym: string; today: string; txs: FinanceTx[]; dues: DebtDue[]; lines: BudgetLine[]; actual: Map<string, number>; positions: Position[]; aside?: Aside }) {
  const { ym, today, txs, dues, lines, actual, positions, aside } = o;
  const T = (l: BudgetLine) => l.qty * l.price;
  const rows = [...dueStatus(dues, txs, ym, today), ...planDueRows(txs, ym, today)].filter((s) => s.due.due.startsWith(ym));
  const outLines = lines.filter((l) => cfType(l.section) === "out");
  const bills: OutlookBill[] = [
    ...rows
      .filter((s) => s.due.amount - s.paid > 0)
      .map((s) => ({ key: s.due.id, date: s.due.due, left: s.due.amount - s.paid, pid: s.due.pid, planTx: "planTx" in s ? (s.planTx as string) : undefined })),
    ...outLines
      .filter((l) => l.due?.startsWith(ym) && T(l) - (actual.get(l.id) ?? 0) > 0)
      .map((l) => ({ key: l.id, date: l.due!, left: T(l) - (actual.get(l.id) ?? 0), lineId: l.id })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
  const cashPos = positions.filter((p) => p.kind === "asset" && isCashGroup(p.group));
  const cashOwn = cashPos.reduce((s, p) => s + usableOf(p), 0);
  /** sisa dana titipan (pos kewajiban golongan "trust") = bagian kas yang bukan milik Anda */
  const trustItems = positions.filter((p) => isTrust(p) && p.amount > 0).map((p) => ({ pid: p.pid, amount: p.amount }));
  const trustHeld = trustItems.reduce((s, p) => s + p.amount, 0);
  const cash = cashOwn - trustHeld;
  const billsLeft = rows.reduce((s, x) => s + Math.max(0, x.due.amount - x.paid), 0);
  const isNow = !!today && today.startsWith(ym);
  const [y, m] = ym.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysLeft = isNow ? daysInMonth - Number(today.slice(8, 10)) + 1 : 0;
  // ── rincian (tooltip panel Sisa Aman & panel Anggaran Tertutupi Kas) ──
  /** per pos kas: saldo, saldo minimum, yang bisa dipakai (hanya yang bersaldo) */
  const cashItems = cashPos.filter((p) => p.amount !== 0 || usableOf(p) > 0).map((p) => ({ pid: p.pid, amount: p.amount, locked: p.locked ?? 0, usable: usableOf(p) }));
  /** per tagihan utang yang belum lunas; `covered` = bagian yang tertutup kas (kas dipakai untuk utang dulu, urut jatuh tempo) */
  let debtPool = Math.max(0, cash);
  const debtItems = rows
    .filter((s) => s.due.amount - s.paid > 0)
    .map((s) => ({ key: s.due.id, date: s.due.due, left: s.due.amount - s.paid, pid: s.due.pid, planTx: "planTx" in s ? (s.planTx as string) : undefined }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key))
    .map((b) => {
      const c = Math.max(0, Math.min(debtPool, b.left));
      debtPool -= c;
      return { ...b, covered: c };
    });
  /** per baris anggaran Pengeluaran yang masih bersisa */
  const outIds = new Set(outLines.map((l) => l.id));
  const budgetAll = [
    ...outLines.map((l) => ({ lineId: l.id, due: l.due, budget: T(l), used: actual.get(l.id) ?? 0 })),
    // baris yang sudah dihapus tetapi uangnya masih disisihkan
    ...[...(aside?.keys() ?? [])].filter((k) => !outIds.has(k)).map((k) => ({ lineId: k, due: undefined as string | undefined, budget: 0, used: 0 })),
  ].map((b) => {
    const need = Math.max(0, b.budget - b.used);
    const a = aside?.get(b.lineId);
    const held = a ? a.current + a.invest : 0;
    return { ...b, /** sisihan yang masih di kas */ held, left: Math.max(held, need - ((a?.held ?? 0) - held)), leftCurrent: Math.max(a?.current ?? 0, need - ((a?.held ?? 0) - (a?.current ?? 0))) };
  });
  const budgetLeft = budgetAll.reduce((s, b) => s + b.left, 0);
  /** sama, bila kasnya hanya Aset Lancar (Tujuan tanpa Investasi) */
  const budgetLeftCurrent = budgetAll.reduce((s, b) => s + b.leftCurrent, 0);
  const budgetItems = budgetAll.filter((b) => b.left > 0);
  /** Kewajiban Bulan Ini (anggaran): kas dipakai dulu untuk tagihan utang, sisanya dibagi ke anggaran —
   *  yang sudah disisihkan dulu, lalu yang berjatuh tempo (tanggal terdekat), lalu urutan tabel anggaran. */
  let pool = Math.max(0, cash - billsLeft);
  const ready = new Map(budgetItems.map((b) => {
    const c = Math.min(pool, b.held);
    pool -= c;
    return [b.lineId, c] as const;
  }));
  const covered = budgetItems
    .map((b, i) => ({ b, i }))
    .sort((p, q) => (p.b.due && q.b.due ? p.b.due.localeCompare(q.b.due) : p.b.due ? -1 : q.b.due ? 1 : 0) || p.i - q.i)
    .map(({ b }) => {
      const r = ready.get(b.lineId) ?? 0;
      const c = Math.min(pool, b.left - r);
      pool -= c;
      return { ...b, covered: r + c };
    });
  return {
    bills, cash, billsLeft, budgetLeft, budgetLeftCurrent, safe: cash - billsLeft - budgetLeft, isNow, daysLeft, daysInMonth, hasDebtBills: rows.length > 0,
    cashItems, debtItems, budgetItems, covered, cashOwn, trustHeld, trustItems,
  };
}

// ── KAMUS EJAAN (tab Dictionary) ──
// Daftar ejaan BAKU untuk Item, Sub-item, Kategori, dan nama pos. Dua tulisan dianggap SAMA bila kuncinya sama: huruf kecil,
// tanpa tanda baca/spasi/tanda hubung/diakritik ("Self-care" = "selfcare" = "Self care"); `aliases` = varian lain yang juga
// dianggap sama (mis. salah ketik atau sinonim, "Freelance" → "Pendapatan Freelance"). Dipakai untuk: mencocokkan Kategori
// transaksi dengan Item anggaran (allocateActuals), merapikan isian saat diketik, dan tombol "Seragamkan" di tab Kamus.
export type SpellEntry = { id: string; word: string; aliases: string[]; note?: string };

/** Kunci longgar sebuah tulisan (lihat atas). */
export const looseKey = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Pembaku: canon(s) = ejaan baku bila s terdaftar (lewat kunci atau alias), selain itu s apa adanya (dirapikan spasinya). */
export function makeSpeller(entries: SpellEntry[]) {
  const map = new Map<string, string>();
  for (const e of entries) {
    if (!e.word.trim()) continue;
    map.set(looseKey(e.word), e.word.trim());
    for (const a of e.aliases) if (looseKey(a)) map.set(looseKey(a), e.word.trim());
  }
  const canon = (s: string) => {
    const tidy = s.replace(/\s+/g, " ").trim();
    return map.get(looseKey(tidy)) ?? tidy;
  };
  /** kunci pembanding: dua tulisan sama ⇔ key sama */
  const key = (s: string) => looseKey(canon(s));
  /** semua kunci yang dianggap sama dengan s (untuk mencari di Keterangan) */
  const variants = (s: string) => {
    const k = key(s);
    return [...new Set([k, ...[...map.entries()].filter(([, w]) => looseKey(w) === k).map(([v]) => v)])].filter(Boolean);
  };
  return { canon, key, variants };
}

/** Tempat sebuah tulisan dipakai di data keuangan (untuk tab Kamus). */
export type SpellField = "item" | "sub" | "category" | "pos";
export type SpellUse = { text: string; field: SpellField; count: number };

/** Semua tulisan yang dipakai di data: Item & Sub-item anggaran, Kategori transaksi, nama & sub-nama pos Wealth. */
export function spellingUses(budget: BudgetLine[], txs: FinanceTx[], balances: BalanceItem[]): SpellUse[] {
  const m = new Map<string, SpellUse>();
  const add = (text: string | undefined, field: SpellField) => {
    const v = (text ?? "").trim();
    if (!v) return;
    const k = `${field}\u0000${v}`;
    const u = m.get(k);
    if (u) u.count++;
    else m.set(k, { text: v, field, count: 1 });
  };
  for (const b of budget) {
    add(b.item, "item");
    add(b.sub, "sub");
  }
  for (const t of txs) add(t.category, "category");
  for (const b of balances) {
    add(b.name, "pos");
    add(b.sub, "pos");
  }
  return [...m.values()];
}

/** Seragamkan ejaan seluruh data menurut kamus: tulisan yang dianggap sama dengan entri kamus tetapi berbeda ejaan diganti
 *  ejaan baku. Mengembalikan data baru + jumlah penggantian. Keterangan (note) tidak diubah. */
export function applySpelling(entries: SpellEntry[], data: { budget: BudgetLine[]; txs: FinanceTx[]; balances: BalanceItem[] }) {
  const { canon } = makeSpeller(entries);
  let changed = 0;
  const fix = <T extends string | undefined>(v: T): T => {
    if (!v) return v;
    const c = canon(v);
    if (c !== v) changed++;
    return c as T;
  };
  const budget = data.budget.map((b) => ({ ...b, item: fix(b.item), sub: fix(b.sub) }));
  const txs = data.txs.map((t) => ({ ...t, category: fix(t.category) }));
  const balances = data.balances.map((b) => ({ ...b, ...(b.name !== undefined ? { name: fix(b.name) } : {}), ...(b.sub !== undefined ? { sub: fix(b.sub) } : {}) }));
  return { budget, txs, balances, changed };
}
