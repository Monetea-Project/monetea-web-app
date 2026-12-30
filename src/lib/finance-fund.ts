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
export type FundBook = { id: string; sharia?: boolean; start: string; /** unit yang sudah dipegang saat mulai dicatat */ startUnits: number; months: FundMonth[]; waiting: FinanceTx[] };

const round = (n: number, d: number) => { const k = 10 ** d; return Math.round((n + Number.EPSILON) * k) / k || 0; };
export const roundUnits = (n: number) => round(n, 6);
/** unit di bawah ini dianggap habis / sama (sisa pembulatan) */
export const UNIT_EPS = 0.00005;
const inOrder = (a: FinanceTx, b: FinanceTx) => (a.date + (a.ts ?? "")).localeCompare(b.date + (b.ts ?? ""));
const rowsOf = (balances: BalanceItem[], pid: string) => balances.filter((b) => b.pid === pid).sort((a, b) => a.ym.localeCompare(b.ym));
export const fundPids = (balances: BalanceItem[]) => [...new Set(balances.filter((b) => b.fund).map((b) => b.pid))];

/** Hitung satu pos reksadana per bulan, dari bulan unitnya mulai dicatat s.d. `toYm` (berhenti bila pos ditutup). */
export function fundBook(balances: BalanceItem[], txs: FinanceTx[], pid: string, toYm: string): FundBook | null {
  const rows = rowsOf(balances, pid);
  const head = rows.find((r) => r.fund);
  if (!head) return null;
  const mine = txs.filter((t) => (t.from === pid || t.to === pid) && t.from !== t.to && t.date.slice(0, 7) >= head.ym).sort(inOrder);
  const book: FundBook = { id: head.fund!, start: head.ym, startUnits: head.units ?? 0, months: [], waiting: mine.filter((t) => t.units === undefined) };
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
    for (const t of mine) {
      if (t.date.slice(0, 7) !== m) continue;
      const buy = t.to === pid;
      flow += buy ? t.amount : -t.amount;
      if (t.units === undefined) { pending += buy ? t.amount : -t.amount; continue; }
      if (buy) { units += t.units; cost += t.amount; continue; }
      if (!t.units) continue; // sudah termasuk dalam unit yang diketik saat pos dihubungkan
      const part = units > 0 ? cost * Math.min(1, t.units / units) : 0;
      realized += t.amount - part;
      cost -= part;
      units -= t.units;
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
  let { balances } = b;
  const pid = p.pid ?? p.newPid;
  if (p.pid) {
    const book = fundBook(balances, b.txs, pid, ym);
    if (!book) return { error: "gone" };
    if (ym < book.start) return { error: "date" };
    if (book.months.at(-1)?.ym !== ym) return { error: "gone" };
  } else {
    if (!p.product?.name.trim()) return { error: "product" };
    // pembelian bulan lalu: harga terbaru dipasang di bulannya sendiri, supaya bulan pembelian tidak dinilai dengan harga sekarang
    const { nav, navDate = "" } = p.product, later = !!nav && navDate.slice(0, 7) > ym;
    balances = [...balances, { id: pid, pid, ym, kind: "asset", group: "investment", sub: "", ...headOf(later ? { ...p.product, nav: undefined } : p.product), amount: 0, units: 0, cost: 0 }];
    if (later) balances = put(balances, pid, navDate.slice(0, 7), { nav, navDate });
  }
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
  const mine = (t: FinanceTx) => t.date.slice(0, 7) >= p.ym && (t.from === p.pid || t.to === p.pid) && t.units === undefined;
  const bought = b.txs.filter((t) => mine(t) && t.to === p.pid).reduce((s, t) => s + t.amount, 0);
  return {
    balances: put(b.balances, p.pid, p.ym, { ...headOf(p.product), units, cost: Math.round(p.cost) - bought }),
    txs: b.txs.map((t) => (mine(t) ? { ...t, units: 0 } : t)),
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
export function addPlain(b: FundBooks, p: { id: string; ts: string; pid?: string; newPid: string; name: string; sub: string; category: string; date: string; from?: string; account?: string; amount: number; note: string }): FundResult {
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
    balances = [...balances, { id: pid, pid, ym, kind: "asset", group: "investment", name: p.name.trim().slice(0, 80), sub: p.sub.trim().slice(0, 80), category: p.category.trim().slice(0, 80), amount: p.from ? 0 : amount }];
  }
  if (!p.from) return { ...b, balances };
  return { balances, txs: [...b.txs, { id: p.id, ts: p.ts, date: p.date, type: "transfer", from: p.from, to: pid, category: "Transfer", amount, note: p.note, qty: 1, ...(p.account ? { account: p.account } : {}) }] };
}

/** Isi unit untuk pembelian (atau penjualan) yang masih diproses. */
export function confirmUnits(b: FundBooks, txId: string, units: number): FundResult {
  const t = b.txs.find((x) => x.id === txId);
  if (!t) return { error: "gone" };
  if (!(units > 0)) return { error: "units" };
  if (!fundPids(b.balances).includes(t.to ?? "")) {
    const held = heldAt(b, t.from ?? "", t.date.slice(0, 7));
    if (!held) return { error: "gone" };
    if (units > held.units + UNIT_EPS) return { error: "tooMany" };
  }
  return { ...b, txs: b.txs.map((x) => (x === t ? { ...x, units: roundUnits(units) } : x)) };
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
  const moved = b.txs.filter((t) => t.date.startsWith(ym) && t.units).reduce((s, t) => s + (t.to === pid ? t.units! : t.from === pid ? -t.units! : 0), 0);
  return { ...b, balances: put(b.balances, pid, ym, { units: roundUnits(units - moved) }) };
}

// ── PENGAMAN VERSI LAMA: Monetea sebelum fitur ini membuang kolom unit saat menyimpan (validasi lama tidak mengenalnya).
// Tiap perangkat menyimpan salinan kolomnya; bila data dibuka lagi dan SEMUA kolom unit hilang, kolom itu dikembalikan.
const ROW_KEYS = ["fund", "sharia", "units", "cost", "nav", "navDate"] as const;
export type FundBackup = { rows: Record<string, Partial<BalanceItem>>; txs: Record<string, { units: number; amount: number; from?: string; to?: string }> };
export function fundBackup(b: FundBooks): FundBackup | null {
  if (!b.balances.some((r) => r.fund)) return null;
  const pids = new Set(fundPids(b.balances));
  const rows: FundBackup["rows"] = {};
  for (const r of b.balances) if (pids.has(r.pid) && ROW_KEYS.some((k) => r[k] !== undefined)) rows[r.id] = Object.fromEntries(ROW_KEYS.filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));
  const txs: FundBackup["txs"] = {};
  for (const t of b.txs) if (t.units !== undefined) txs[t.id] = { units: t.units, amount: t.amount, from: t.from, to: t.to };
  return { rows, txs };
}
export function restoreFunds(b: FundBooks, k: FundBackup | null): FundBooks {
  if (!k?.rows || !k.txs || b.balances.some((r) => r.fund) || b.txs.some((t) => t.units !== undefined)) return b;
  if (!b.balances.some((r) => k.rows[r.id]?.fund)) return b;
  return {
    balances: b.balances.map((r) => (k.rows[r.id] ? { ...r, ...k.rows[r.id] } : r)),
    txs: b.txs.map((t) => { const u = k.txs[t.id]; return u && u.amount === t.amount && u.from === t.from && u.to === t.to ? { ...t, units: u.units } : t; }),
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
