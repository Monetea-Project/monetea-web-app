// REKSADANA — pencatatan unit di atas pos Aset Investasi. Fungsi murni (tanpa I/O), diuji di scripts/test-fund.ts.
//  · Pos reksadana = pos investasi biasa yang salah satu barisnya punya `fund` (kode produk, "manual" = di luar daftar).
//  · UNIT disalin dari aplikasi reksadana (mis. Bibit), tidak dihitung dari nominal. Beli = transfer kas → pos dengan `units`;
//    transfer TANPA `units` = masih diproses (uangnya sudah keluar, unitnya belum masuk).
//  · NILAI = unit × NAB + dana yang masih diproses. Hasilnya DITULIS ke saldo awal pos (`amount`) oleh revalueFunds, jadi
//    halaman Aset, kekayaan bersih, dan ekspor memakai rantai saldo yang sama tanpa hitungan kedua.
//  · MODAL = biaya rata-rata: beli menambah modal; jual mengurangi modal sebanding unit yang dijual, selisihnya untung terealisasi.
import { shiftYm, type BalanceItem, type FinanceTx } from "./finance";

export const MANUAL_FUND = "manual";
// Mesin yang sama dipakai untuk aset lain yang dihitung per satuan; `fund` = salah satu kode ini:
/** emas per gram: harga otomatis dari pasar / harga diketik sendiri (mis. harga jual kembali di BSI) */
export const GOLD_AUTO = "gold", GOLD_OWN = "gold-own";
/** saham per lembar, harga diketik sendiri */
export const STOCK = "stock";
export type HoldingKind = "fund" | "gold" | "stock";
export const kindOf = (id: string | undefined): HoldingKind => (id === GOLD_AUTO || id === GOLD_OWN ? "gold" : id === STOCK ? "stock" : "fund");
/** harganya datang sendiri, tidak diketik */
export const autoPriced = (id: string) => id !== MANUAL_FUND && id !== GOLD_OWN && id !== STOCK;
export type FundBooks = { balances: BalanceItem[]; txs: FinanceTx[] };
export type FundProduct = { id: string; name: string; category: string; /** keterangan pos, mis. "E-mas" */ sub?: string; sharia?: boolean; nav?: number; navDate?: string };
export type Nav = { date: string; nav: number };

/** Keadaan satu pos reksadana pada AKHIR satu bulan. */
export type FundMonth = {
  ym: string;
  units: number;
  /** modal unit yang masih dipegang */
  cost: number;
  /** untung/rugi terealisasi sejak awal dicatat */
  realized: number;
  /** dana dari transaksi yang unitnya belum diisi (beli +, jual −) */
  pending: number;
  /** mutasi rupiah bulan itu */
  flow: number;
  nav?: number;
  navDate?: string;
  /** nilai rupiah = unit × NAB + pending (belum ada NAB → modal + pending) */
  value: number;
};
export type FundBook = { id: string; sharia?: boolean; start: string; /** unit yang sudah dipegang saat mulai dicatat */ startUnits: number; months: FundMonth[]; waiting: FinanceTx[]; /** semua mutasi pos ini beserta unitnya (tidak ada = masih diproses) */ moves: { tx: FinanceTx; units?: number }[] };

const round = (n: number, d: number) => { const k = 10 ** d; return Math.round((n + Number.EPSILON) * k) / k || 0; };
export const roundUnits = (n: number) => round(n, 6);
/** unit di bawah ini dianggap habis / sama (sisa pembulatan) */
export const UNIT_EPS = 0.00005;
const inOrder = (a: FinanceTx, b: FinanceTx) => (a.date + (a.ts ?? "")).localeCompare(b.date + (b.ts ?? ""));
const rowsOf = (balances: BalanceItem[], pid: string) => balances.filter((b) => b.pid === pid).sort((a, b) => a.ym.localeCompare(b.ym));
export const fundPids = (balances: BalanceItem[]) => [...new Set(balances.filter((b) => b.fund).map((b) => b.pid))];

/** Kolom unit milik satu sisi transfer. Pos tujuan memakai `unitsIn` bila pos asalnya juga dihitung per satuan pada bulan itu (pindah produk). */
const keyOf = (balances: BalanceItem[], t: FinanceTx, pid: string): "units" | "unitsIn" =>
  t.to === pid && balances.some((b) => b.pid === t.from && b.fund && b.ym <= t.date.slice(0, 7)) ? "unitsIn" : "units";

/** Hitung satu pos reksadana per bulan, dari bulan unitnya mulai dicatat s.d. `toYm` (berhenti bila pos ditutup). */
export function fundBook(balances: BalanceItem[], txs: FinanceTx[], pid: string, toYm: string): FundBook | null {
  const rows = rowsOf(balances, pid);
  const head = rows.find((r) => r.fund);
  if (!head) return null;
  const mine = txs.filter((t) => (t.from === pid || t.to === pid) && t.from !== t.to && t.date.slice(0, 7) >= head.ym).sort(inOrder);
  const moves = mine.map((tx) => ({ tx, units: tx[keyOf(balances, tx, pid)] }));
  const book: FundBook = { id: head.fund!, start: head.ym, startUnits: head.units ?? 0, months: [], moves, waiting: moves.filter((x) => x.units === undefined).map((x) => x.tx) };
  let units = 0, cost = 0, realized = 0, pending = 0;
  let nav: number | undefined, navDate: string | undefined;
  for (let m = head.ym; m <= toYm; m = shiftYm(m, 1)) {
    const here = rows.filter((r) => r.ym === m);
    if (here.some((r) => r.removed)) break;
    for (const r of here) {
      if (r.fund) book.id = r.fund; // cara harga emas bisa diganti di tengah jalan
      if (r.units !== undefined) units = r.units;
      if (r.cost !== undefined) cost = r.cost;
      if (r.nav !== undefined) { nav = r.nav; navDate = r.navDate; }
      if (r.sharia !== undefined) book.sharia = r.sharia;
    }
    let flow = 0;
    for (const { tx: t, units: n } of moves) {
      if (t.date.slice(0, 7) !== m) continue;
      const buy = t.to === pid;
      flow += buy ? t.amount : -t.amount;
      if (n === undefined) { pending += buy ? t.amount : -t.amount; continue; }
      if (buy) { units += n; cost += t.amount; continue; }
      if (!n) continue; // sudah termasuk dalam unit yang diketik saat pos dihubungkan
      const part = units > 0 ? cost * Math.min(1, n / units) : 0;
      realized += t.amount - part;
      cost -= part;
      units -= n;
    }
    units = roundUnits(units);
    if (Math.abs(units) < UNIT_EPS) units = 0;
    const value = Math.round(nav === undefined ? cost + pending : units * nav + pending) || 0;
    book.months.push({ ym: m, units, cost: Math.round(cost) || 0, realized: Math.round(realized) || 0, pending, flow, nav, navDate, value });
  }
  return book;
}

/** Tambah / ubah baris pos di satu bulan. id-nya tetap (pid + bulan) supaya dua perangkat menghasilkan berkas yang sama. */
function put(balances: BalanceItem[], pid: string, ym: string, patch: Partial<BalanceItem>): BalanceItem[] {
  const i = balances.findIndex((b) => b.pid === pid && b.ym === ym && !b.removed);
  if (i >= 0) return balances.map((b, k) => (k === i ? { ...b, ...patch } : b));
  return [...balances, { id: `${pid}-${ym}`.slice(0, 40), pid, ym, kind: "asset", ...patch }];
}

/**
 * Samakan saldo rupiah semua pos reksadana dengan unit × NAB. Dipanggil setiap data berubah; tidak ada yang berubah →
 * mengembalikan larik yang SAMA (jadi tidak memicu simpan). Baris bulan baru dibuat hanya bila nilainya memang bergeser.
 */
export function revalueFunds(balances: BalanceItem[], txs: FinanceTx[], thisMonth: string): BalanceItem[] {
  let out = balances;
  for (const pid of fundPids(balances)) {
    const last = txs.reduce((m, t) => ((t.from === pid || t.to === pid) && t.date.slice(0, 7) > m ? t.date.slice(0, 7) : m), thisMonth);
    const book = fundBook(balances, txs, pid, last);
    let prev: number | null = null;
    for (const m of book?.months ?? []) {
      const want = m.value - m.flow || 0;
      const row = out.find((b) => b.pid === pid && b.ym === m.ym && !b.removed);
      const now = row?.amount ?? prev;
      if (now !== want) out = put(out, pid, m.ym, { amount: want });
      prev = m.value;
    }
  }
  return out;
}

/** Pasang NAB ke tiap bulan: bulan lalu memakai NAB terakhir bulan itu, bulan ini NAB terbaru. NAB yang lebih baru tidak ditimpa yang lama. */
export function applyNav(balances: BalanceItem[], pid: string, navs: Nav[], thisMonth: string): BalanceItem[] {
  const rows = rowsOf(balances, pid);
  const head = rows.find((r) => r.fund);
  const good = navs.filter((n) => Number.isFinite(n.nav) && n.nav > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!head || !good.length) return balances;
  let out = balances, i = 0;
  let cur: Nav | undefined, best: Nav | undefined;
  for (let m = head.ym; m <= thisMonth; m = shiftYm(m, 1)) {
    const here = rows.filter((r) => r.ym === m);
    if (here.some((r) => r.removed)) break;
    for (const r of here) if (r.nav !== undefined) cur = { nav: r.nav, date: r.navDate ?? "" };
    while (i < good.length && good[i].date.slice(0, 7) <= m) best = good[i++];
    if (!best || (cur && (best.date < cur.date || (best.date === cur.date && best.nav === cur.nav)))) continue;
    out = put(out, pid, m, { nav: best.nav, navDate: best.date });
    cur = best;
  }
  return out;
}

export type FundError = "product" | "date" | "amount" | "cash" | "price" | "units" | "tooMany" | "gone";
export type FundResult = FundBooks | { error: FundError };
export const fundFailed = (r: FundResult): r is { error: FundError } => "error" in r;

const dayOk = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const heldAt = (b: FundBooks, pid: string, ym: string) => fundBook(b.balances, b.txs, pid, ym)?.months.at(-1);

/** Pos tujuan pembelian: yang sudah ada (diperiksa), atau produk baru yang dibuat di bulan `ym`. */
function placeAt(b: FundBooks, p: { pid?: string; newPid: string; product?: FundProduct }, ym: string): { balances: BalanceItem[]; pid: string } | { error: FundError } {
  if (p.pid) {
    const book = fundBook(b.balances, b.txs, p.pid, ym);
    if (!book) return { error: "gone" };
    if (ym < book.start) return { error: "date" };
    return book.months.at(-1)?.ym === ym ? { balances: b.balances, pid: p.pid } : { error: "gone" };
  }
  if (!p.product?.name.trim()) return { error: "product" };
  // pembelian bulan lalu: harga terbaru dipasang di bulannya sendiri, supaya bulan pembelian tidak dinilai dengan harga sekarang
  const { nav, navDate = "" } = p.product, later = !!nav && navDate.slice(0, 7) > ym;
  const balances: BalanceItem[] = [...b.balances, { id: p.newPid, pid: p.newPid, ym, kind: "asset", group: "investment", sub: "", ...headOf(later ? { ...p.product, nav: undefined } : p.product), amount: 0, units: 0, cost: 0 }];
  return { pid: p.newPid, balances: later ? put(balances, p.newPid, navDate.slice(0, 7), { nav, navDate }) : balances };
}

/** BELI: kas → pos reksadana. `units` kosong = masih diproses. Tanpa `pid` = produk baru, posnya dibuat di bulan pembelian. */
export function buyFund(
  b: FundBooks,
  p: { id: string; ts: string; pid?: string; newPid: string; product?: FundProduct; date: string; from: string; account?: string; amount: number; units?: number; note: string },
): FundResult {
  if (!dayOk(p.date)) return { error: "date" };
  if (!p.from) return { error: "cash" };
  if (!(p.amount > 0)) return { error: "amount" };
  if (p.units !== undefined && !(p.units > 0)) return { error: "units" };
  const ym = p.date.slice(0, 7);
  const at = placeAt(b, p, ym);
  if ("error" in at) return at;
  const { balances, pid } = at;
  const tx: FinanceTx = { id: p.id, ts: p.ts, date: p.date, type: "transfer", from: p.from, to: pid, category: "Transfer", amount: Math.round(p.amount), note: p.note, qty: 1, ...(p.account ? { account: p.account } : {}), ...(p.units ? { units: roundUnits(p.units) } : {}) };
  return { balances, txs: [...b.txs, tx] };
}
const headOf = (p: FundProduct): Partial<BalanceItem> => ({
  name: p.name.trim().slice(0, 80), category: p.category, fund: p.id,
  ...(p.sub === undefined ? {} : { sub: p.sub.trim().slice(0, 80) }),
  ...(p.sharia === undefined ? {} : { sharia: p.sharia }),
  ...(p.nav ? { nav: p.nav, navDate: p.navDate ?? "" } : {}),
});

/**
 * SUDAH PUNYA: catat unit + modal seperti yang tampil di aplikasi reksadana, tanpa menyentuh kas. Dengan `pid` = pos investasi
 * lama (hanya saldo rupiah) dihubungkan ke produk mulai bulan `ym`; transfer pos itu di bulan yang sama sudah termasuk di dalam unit.
 */
export function holdFund(b: FundBooks, p: { pid?: string; newPid: string; product: FundProduct; ym: string; units: number; cost: number }): FundResult {
  if (!p.product.name.trim()) return { error: "product" };
  if (!(p.units > 0)) return { error: "units" };
  if (!(p.cost > 0)) return { error: "amount" };
  const units = roundUnits(p.units);
  if (!p.pid) return { ...b, balances: [...b.balances, { id: p.newPid, pid: p.newPid, ym: p.ym, kind: "asset", group: "investment", sub: "", ...headOf(p.product), amount: Math.round(p.cost), units, cost: Math.round(p.cost) }] };
  const rows = rowsOf(b.balances, p.pid);
  if (!rows.length || rows[0].ym > p.ym || rows.some((r) => r.removed && r.ym <= p.ym)) return { error: "gone" };
  const mine = (t: FinanceTx) => t.date.slice(0, 7) >= p.ym && (t.from === p.pid || t.to === p.pid) && t.from !== t.to;
  const bought = b.txs.filter((t) => mine(t) && t.to === p.pid).reduce((s, t) => s + t.amount, 0);
  // lawannya juga dihitung per satuan → jadi pindah produk: unit milik lawan dipindah ke kolomnya, sisi pos ini 0 (sudah termasuk)
  const joined = (t: FinanceTx): FinanceTx => {
    if (t.to === p.pid) return { ...t, [keyOf(b.balances, t, p.pid!)]: 0 };
    const { units: theirs, ...rest } = t;
    return fundPids(b.balances).includes(t.to ?? "") ? { ...rest, units: 0, ...(theirs === undefined ? {} : { unitsIn: theirs }) } : { ...t, units: 0 };
  };
  return {
    balances: put(b.balances, p.pid, p.ym, { ...headOf(p.product), units, cost: Math.round(p.cost) - bought }),
    txs: b.txs.map((t) => (mine(t) ? joined(t) : t)),
  };
}

/** HARGA diketik (atau cara harga emas diganti lewat `id`): berlaku mulai bulan `ym`. */
export function setPrice(b: FundBooks, p: { pid: string; id?: string; nav: number; date: string }): FundResult {
  const ym = p.date.slice(0, 7);
  if (!(p.nav > 0)) return { error: "price" };
  if (heldAt(b, p.pid, ym)?.ym !== ym) return { error: "gone" };
  return { ...b, balances: put(b.balances, p.pid, ym, { nav: p.nav, navDate: p.date, ...(p.id ? { fund: p.id } : {}) }) };
}

/**
 * ASET LAIN (deposito, sukuk, …): hanya saldo rupiah, tanpa satuan. Dengan `from` = dibayar dari kas (transfer); tanpa `from` =
 * sudah dipunya, dicatat langsung sebagai saldo. `pid` = setoran tambahan ke pos yang sudah ada.
 */
export function addPlain(b: FundBooks, p: { id: string; ts: string; pid?: string; newPid: string; name: string; sub: string; category: string; date: string; from?: string; account?: string; amount: number; note: string; matures?: string; rate?: number }): FundResult {
  if (!dayOk(p.date)) return { error: "date" };
  if (!(p.amount > 0)) return { error: "amount" };
  if (p.pid && !p.from) return { error: "cash" };
  const ym = p.date.slice(0, 7), amount = Math.round(p.amount), pid = p.pid ?? p.newPid;
  let { balances } = b;
  if (p.pid) {
    const rows = rowsOf(balances, pid);
    if (!rows.length || rows.some((r) => r.removed && r.ym <= ym)) return { error: "gone" };
    if (rows[0].ym > ym) return { error: "date" };
  } else {
    if (!p.name.trim()) return { error: "product" };
    balances = [...balances, { id: pid, pid, ym, kind: "asset", group: "investment", name: p.name.trim().slice(0, 80), sub: p.sub.trim().slice(0, 80), category: p.category.trim().slice(0, 80), amount: p.from ? 0 : amount, ...(p.matures ? { matures: p.matures } : {}), ...(p.rate ? { rate: p.rate } : {}) }];
  }
  if (!p.from) return { ...b, balances };
  return { balances, txs: [...b.txs, { id: p.id, ts: p.ts, date: p.date, type: "transfer", from: p.from, to: pid, category: "Transfer", amount, note: p.note, qty: 1, ...(p.account ? { account: p.account } : {}) }] };
}

/** HASIL DITERIMA: dividen, kupon, bagi hasil. Pemasukan ke kas yang tetap terhubung ke pos asalnya; nilai dan modal pos tidak berubah. */
export function addYield(b: FundBooks, p: { id: string; ts: string; pid: string; date: string; to: string; account?: string; amount: number; category: string; note: string }): FundResult {
  if (!dayOk(p.date)) return { error: "date" };
  if (!p.to) return { error: "cash" };
  if (!(p.amount > 0)) return { error: "amount" };
  const rows = rowsOf(b.balances, p.pid);
  if (!rows.length) return { error: "gone" };
  if (rows[0].ym > p.date.slice(0, 7)) return { error: "date" };
  return { ...b, txs: [...b.txs, { id: p.id, ts: p.ts, date: p.date, type: "in", to: p.to, category: p.category, amount: Math.round(p.amount), note: p.note, qty: 1, yieldOf: p.pid, ...(p.account ? { account: p.account } : {}) }] };
}

/** CAIRKAN aset bersaldo: pokok kembali ke kas (transfer) dan, bila ada, hasilnya (pemasukan). `all` = habis, jatuh temponya dihapus. */
export function redeemPlain(b: FundBooks, p: { id: string; yieldId: string; ts: string; pid: string; date: string; to: string; account?: string; amount: number; gain: number; all: boolean; category: string; note: string; gainNote: string }): FundResult {
  if (!dayOk(p.date)) return { error: "date" };
  if (!p.to) return { error: "cash" };
  if (!(p.amount > 0)) return { error: "amount" };
  const ym = p.date.slice(0, 7), rows = rowsOf(b.balances, p.pid);
  if (!rows.length || rows.some((r) => r.fund || (r.removed && r.ym <= ym))) return { error: "gone" };
  if (rows[0].ym > ym) return { error: "date" };
  const next: FundBooks = {
    balances: p.all && rows.some((r) => r.matures) ? put(b.balances, p.pid, ym, { matures: "" }) : b.balances,
    txs: [...b.txs, { id: p.id, ts: p.ts, date: p.date, type: "transfer", from: p.pid, to: p.to, category: "Transfer", amount: Math.round(p.amount), note: p.note, qty: 1, ...(p.account ? { account: p.account } : {}) }],
  };
  return p.gain > 0 ? addYield(next, { ...p, id: p.yieldId, amount: p.gain, note: p.gainNote }) : next;
}

/** JATUH TEMPO & IMBAL HASIL, juga untuk memperpanjang. Berlaku mulai bulan `ym`. */
export function setTerms(b: FundBooks, p: { pid: string; ym: string; matures: string; rate: number }): FundResult {
  if (p.matures && !dayOk(p.matures)) return { error: "date" };
  if (!(p.rate >= 0 && p.rate <= 100)) return { error: "units" };
  const rows = rowsOf(b.balances, p.pid);
  if (!rows.length || rows[0].ym > p.ym || rows.some((r) => r.removed && r.ym <= p.ym)) return { error: "gone" };
  return { ...b, balances: put(b.balances, p.pid, p.ym, { matures: p.matures, rate: p.rate }) };
}

/** Isi unit untuk pembelian (atau penjualan) yang masih diproses. */
export function confirmUnits(b: FundBooks, txId: string, units: number, pid?: string): FundResult {
  const t = b.txs.find((x) => x.id === txId);
  return t ? editMove(b, { txId, pid: pid ?? (fundPids(b.balances).includes(t.to ?? "") ? t.to! : t.from ?? ""), units, amount: t.amount }) : { error: "gone" };
}

/** UBAH satu mutasi: unit sisi pos `pid` dan nominalnya. Ditolak bila membuat unit yang dipegang jadi minus di bulan mana pun. */
export function editMove(b: FundBooks, p: { txId: string; pid: string; units: number; amount: number }): FundResult {
  const t = b.txs.find((x) => x.id === p.txId);
  if (!t || !fundPids(b.balances).includes(p.pid) || (t.from !== p.pid && t.to !== p.pid)) return { error: "gone" };
  if (!(p.amount > 0)) return { error: "amount" };
  if (!(p.units > 0)) return { error: "units" };
  const next = { ...b, txs: b.txs.map((x) => (x === t ? { ...x, amount: Math.round(p.amount), [keyOf(b.balances, t, p.pid)]: roundUnits(p.units) } : x)) };
  return short(next, p.pid) ? { error: "tooMany" } : next;
}
/** ada bulan dengan unit minus (terjual lebih banyak dari yang dipegang) */
const short = (b: FundBooks, pid: string) => {
  const last = b.txs.reduce((m, t) => (t.date.slice(0, 7) > m ? t.date.slice(0, 7) : m), b.balances.reduce((m, r) => (r.ym > m ? r.ym : m), ""));
  return !!fundBook(b.balances, b.txs, pid, last)?.months.some((m) => m.units < -UNIT_EPS);
};
/** Bulan pertama SESUDAH `ym` yang unitnya pernah dicocokkan: dari situ unit mengikuti angka cocokan, bukan mutasi sebelumnya. */
export const matchedAfter = (balances: BalanceItem[], pid: string, ym: string) => rowsOf(balances, pid).find((r) => r.ym > ym && r.units !== undefined)?.ym;

/** Yang diketik saat pos mulai dicatat ("Sudah punya" / "Lengkapi detail"): unit dan modal, termasuk setoran bulan itu yang sudah termasuk di dalamnya. */
export function opening(b: FundBooks, pid: string): { ym: string; units: number; cost: number; within: number } | null {
  const head = rowsOf(b.balances, pid).find((r) => r.fund);
  if (!head || !(head.units! > 0)) return null;
  const within = b.txs.filter((t) => t.to === pid && t.date.startsWith(head.ym) && t[keyOf(b.balances, t, pid)] === 0).reduce((s, t) => s + t.amount, 0);
  return { ym: head.ym, units: head.units!, cost: (head.cost ?? 0) + within, within };
}
export function editOpening(b: FundBooks, p: { pid: string; units: number; cost: number }): FundResult {
  const o = opening(b, p.pid);
  if (!o) return { error: "gone" };
  if (!(p.cost > 0)) return { error: "amount" };
  if (!(p.units > 0)) return { error: "units" };
  const next = { ...b, balances: put(b.balances, p.pid, o.ym, { units: roundUnits(p.units), cost: Math.round(p.cost) - o.within }) };
  return short(next, p.pid) ? { error: "tooMany" } : next;
}

/** PINDAH PRODUK (switching): unit keluar dari `pid`, lalu masuk ke produk lain tanpa lewat kas. `unitsIn` kosong = masih diproses.
 *  Pos asal dihitung seperti dijual (untungnya terealisasi), modal pos tujuan = nominal yang pindah. */
export function switchFund(b: FundBooks, p: { id: string; ts: string; pid: string; toPid?: string; newPid: string; product?: FundProduct; date: string; amount: number; units: number; unitsIn?: number; note: string }): FundResult {
  if (!dayOk(p.date)) return { error: "date" };
  if (p.toPid === p.pid) return { error: "product" };
  if (!(p.amount > 0)) return { error: "amount" };
  if (!(p.units > 0) || (p.unitsIn !== undefined && !(p.unitsIn > 0))) return { error: "units" };
  const ym = p.date.slice(0, 7);
  const held = heldAt(b, p.pid, ym);
  if (!held || held.ym !== ym) return { error: "date" };
  if (p.units > held.units + UNIT_EPS) return { error: "tooMany" };
  const at = placeAt(b, { pid: p.toPid, newPid: p.newPid, product: p.product }, ym);
  if ("error" in at) return at;
  const tx: FinanceTx = { id: p.id, ts: p.ts, date: p.date, type: "transfer", from: p.pid, to: at.pid, category: "Transfer", amount: Math.round(p.amount), note: p.note, qty: 1, units: roundUnits(Math.min(p.units, held.units)), ...(p.unitsIn ? { unitsIn: roundUnits(p.unitsIn) } : {}) };
  return { balances: at.balances, txs: [...b.txs, tx] };
}

/** JUAL: pos reksadana → kas. `amount` = uang yang diterima. */
export function sellFund(b: FundBooks, p: { id: string; ts: string; pid: string; date: string; to: string; account?: string; amount: number; units: number; note: string }): FundResult {
  if (!dayOk(p.date)) return { error: "date" };
  if (!p.to) return { error: "cash" };
  if (!(p.amount > 0)) return { error: "amount" };
  if (!(p.units > 0)) return { error: "units" };
  const held = heldAt(b, p.pid, p.date.slice(0, 7));
  if (!held || held.ym !== p.date.slice(0, 7)) return { error: "date" };
  if (p.units > held.units + UNIT_EPS) return { error: "tooMany" };
  return { ...b, txs: [...b.txs, { id: p.id, ts: p.ts, date: p.date, type: "transfer", from: p.pid, to: p.to, category: "Transfer", amount: Math.round(p.amount), note: p.note, qty: 1, ...(p.account ? { account: p.account } : {}), units: roundUnits(Math.min(p.units, held.units)) }] };
}

/** COCOKKAN: unit akhir bulan `ym` disamakan dengan yang tertulis di aplikasi reksadana. Uang yang disetor tidak
 *  berubah, jadi total untung (terealisasi + belum) bergeser persis sebesar selisih unit × NAB. */
export function matchUnits(b: FundBooks, pid: string, ym: string, units: number): FundResult {
  if (!(units >= 0)) return { error: "units" };
  const book = fundBook(b.balances, b.txs, pid, ym);
  const now = book?.months.at(-1);
  if (!book || !now || now.ym !== ym) return { error: "gone" };
  const moved = book.moves.filter((x) => x.tx.date.startsWith(ym)).reduce((s, { tx, units: n = 0 }) => s + (tx.to === pid ? n : -n), 0);
  return { ...b, balances: put(b.balances, pid, ym, { units: roundUnits(units - moved) }) };
}

// ── PENGAMAN VERSI LAMA: Monetea sebelum fitur ini membuang kolom unit saat menyimpan (validasi lama tidak mengenalnya).
// Tiap perangkat menyimpan salinan kolomnya; bila data dibuka lagi dan SEMUA kolom unit hilang, kolom itu dikembalikan.
const ROW_KEYS = ["fund", "sharia", "units", "cost", "nav", "navDate", "matures", "rate"] as const;
const TX_KEYS = ["units", "unitsIn", "yieldOf"] as const;
const has = <T extends object>(o: T, keys: readonly (keyof T)[]) => keys.some((k) => o[k] !== undefined);
const only = <T extends object>(o: T, keys: readonly (keyof T)[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) as Partial<T>;
export type FundBackup = { rows: Record<string, Partial<BalanceItem>>; txs: Record<string, { units?: number; unitsIn?: number; yieldOf?: string; amount: number; from?: string; to?: string }> };
export function fundBackup(b: FundBooks): FundBackup | null {
  if (!b.balances.some((r) => has(r, ROW_KEYS)) && !b.txs.some((t) => has(t, TX_KEYS))) return null;
  const rows: FundBackup["rows"] = {};
  for (const r of b.balances) if (has(r, ROW_KEYS)) rows[r.id] = only(r, ROW_KEYS);
  const txs: FundBackup["txs"] = {};
  for (const t of b.txs) if (has(t, TX_KEYS)) txs[t.id] = { ...only(t, TX_KEYS), amount: t.amount, from: t.from, to: t.to };
  return { rows, txs };
}
export function restoreFunds(b: FundBooks, k: FundBackup | null): FundBooks {
  if (!k?.rows || !k.txs || b.balances.some((r) => has(r, ROW_KEYS)) || b.txs.some((t) => has(t, TX_KEYS))) return b;
  if (!b.balances.some((r) => k.rows[r.id]) && !b.txs.some((t) => k.txs[t.id])) return b;
  return {
    balances: b.balances.map((r) => (k.rows[r.id] ? { ...r, ...k.rows[r.id] } : r)),
    txs: b.txs.map((t) => { const u = k.txs[t.id]; return u && u.amount === t.amount && u.from === t.from && u.to === t.to ? { ...t, ...only(u, TX_KEYS) } : t; }),
  };
}

/**
 * Baca unit/NAB yang disalin dari aplikasi: "1.234,5678" · "1,234.5678" · "812.3456" · "1.234.567". Satu titik diikuti tepat
 * tiga angka = pemisah ribuan ("1.234" → 1234). Hasilnya selalu ditampilkan ulang di bawah isian. Tidak terbaca → NaN.
 */
export function parseUnits(s: string): number {
  const t = s.replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(t)) return NaN;
  const dot = t.lastIndexOf("."), com = t.lastIndexOf(",");
  if (dot >= 0 && com >= 0) return Number(com > dot ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
  if (com >= 0) return Number(t.indexOf(",") === com ? t.replace(",", ".") : t.replace(/,/g, ""));
  if (dot < 0) return Number(t);
  return Number(t.indexOf(".") !== dot || (/\.\d{3}$/.test(t) && !/^0/.test(t)) ? t.replace(/\./g, "") : t);
}
