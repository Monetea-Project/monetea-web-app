// BELANJA DENGAN UTANG & BAYAR UTANG — operasi murni atas buku (transaksi + pos Wealth). Dipakai FinancePage.tsx dan
// skrip uji scripts/test-finance-credit.ts (supaya yang diuji = yang dijalankan aplikasi). Aturan pengeluaran: expenseParts (finance.ts).
import { creditPlan, customPlan, isPurchase, planPayments, type AssetGroup, type BalanceItem, type CreditCls, type CreditInfo, type FinanceTx, type LiabilityGroup, type PaySplit, type SchedItem } from "./finance";
// Catatan: pembelian LAMA (sebelum 0.1.4) punya pos utang khusus (credit.ownLiab) — tetap didukung oleh deleteTx/editPurchase.

export type Books = { txs: FinanceTx[]; balances: BalanceItem[] };
export type CreditError = "short" | "needCat" | "needAmount" | "needSource" | "needCls" | "needPlan" | "delBlocked" | "assetUsed" | "notFound";
export type Result = Books | { error: CreditError };
export const failed = (r: Result): r is { error: CreditError } => "error" in r;

/** golongan kewajiban menurut sumber utang: Bank → Utang, lainnya → Paylater & pinjaman daring */
export const liabGroupOf = (source: string): LiabilityGroup => (/^bank(\s|$)/i.test(source.trim()) ? "debt" : "paylater");

/** baris definisi (bulan pertama) sebuah pos */
const bornYm = (bal: BalanceItem[], pid: string) => bal.filter((b) => b.pid === pid).reduce((m, b) => (b.ym < m ? b.ym : m), "9999-99");

export type PurchaseInput = {
  id: string;
  ts?: string;
  date: string;
  source: string;
  cls: CreditCls | "";
  category: string;
  note: string;
  principal: number;
  installment: number;
  tenor: number;
  firstDue: string;
  /** JADWAL TIDAK RATA (tanggal & jumlah tiap cicilan). Bila diisi, installment/tenor/firstDue diabaikan. */
  schedule?: SchedItem[];
  assetGroup: AssetGroup;
  /** POS UTANG YANG SUDAH ADA (mis. "Kredivo"): belanja menambah utang di pos itu; tidak membuat pos baru. */
  liabPid?: string;
  /** golongan pos utang BARU (tanpa liabPid). Kosong → menurut sumber (Bank → Utang, lainnya → Paylater). */
  liabGroup?: LiabilityGroup;
  /** kolom jurnal lain (qty, invoice, platform) */
  extra?: Partial<FinanceTx>;
};

/** true = tenor, cicilan & tanggal pertama semuanya kosong (belanja utang tanpa jadwal cicilan) */
export const noSchedule = (installment: number, tenor: number, firstDue: string) => !(installment > 0) && !(tenor > 0) && !firstDue;

/** Field jadwal untuk `credit`: TIDAK RATA (schedule, diurutkan per tanggal) · RATA (cicilan × tenor) · tanpa jadwal ({}). */
function scheduleFields(principal: number, installment: number, tenor: number, firstDue: string, schedule?: SchedItem[]): { error: CreditError } | { fields: Pick<CreditInfo, "tenor" | "installment" | "firstDue" | "schedule"> } {
  if (schedule?.length) {
    const sorted = [...schedule].sort((a, b) => a.due.localeCompare(b.due));
    const p = customPlan(principal, sorted);
    if (p.shortfall) return { error: "short" };
    if (!p.ok) return { error: "needPlan" };
    return { fields: { tenor: sorted.length, firstDue: sorted[0].due, schedule: sorted.map((x) => ({ due: x.due, amount: x.amount })) } };
  }
  if (noSchedule(installment, tenor, firstDue)) return { fields: {} };
  // diisi sebagian (mis. hanya tenor) = belum lengkap, bukan "kurang dari pokok"
  if (!(installment > 0) || !(tenor >= 1) || !firstDue) return { error: "needPlan" };
  const plan = creditPlan(principal, installment, tenor);
  if (plan.shortfall) return { error: "short" };
  if (!plan.ok) return { error: "needPlan" };
  return { fields: { tenor, installment, firstDue } };
}

/** Jadwal cicilan sebuah PINJAMAN TUNAI (pokok = uang diterima); undefined = tanpa jadwal atau isian belum lengkap. */
export function loanCredit(principal: number, installment: number, tenor: number, firstDue: string, schedule?: SchedItem[]): CreditInfo | undefined {
  const s = scheduleFields(principal, installment, tenor, firstDue, schedule);
  return "error" in s || !s.fields.tenor ? undefined : { cls: "consumptive", ...s.fields };
}

/**
 * Catat belanja dengan utang (kas tidak berubah). Pos utang: `liabPid` = pos yang sudah ada (utang di pos itu +pokok), atau
 * pos BARU bernama sumber. Produktif → aset tertaut (nilai +pokok). Jadwal cicilan opsional: kosong semua = tanpa jadwal;
 * diisi sebagian = ditolak. Bunga tidak dicatat di sini (dicatat saat cicilan dibayar).
 */
export function addPurchase(b: Books, i: PurchaseInput, newId: () => string): Result {
  const existing = i.liabPid ? b.balances.find((x) => x.pid === i.liabPid && x.kind === "liability") : undefined;
  if (i.liabPid && !existing) return { error: "needSource" };
  const source = existing ? (b.balances.filter((x) => x.pid === i.liabPid && x.name).at(-1)?.name ?? "").trim() || i.source.trim() : i.source.trim();
  if (!source) return { error: "needSource" };
  if (i.cls !== "consumptive" && i.cls !== "productive") return { error: "needCls" };
  if (i.cls === "consumptive" && !i.category.trim()) return { error: "needCat" };
  if (!(i.principal > 0)) return { error: "needAmount" };
  const sch = scheduleFields(i.principal, i.installment, i.tenor, i.firstDue, i.schedule);
  if ("error" in sch) return sch;
  const ym = i.date.slice(0, 7);
  // pos utang: yang sudah ada, atau pos umum baru (dipakai lagi oleh belanja berikutnya → bukan milik satu pembelian)
  const lid = existing ? existing.pid : newId();
  const aid = i.cls === "productive" ? newId() : undefined;
  const label = i.note.trim() || i.category.trim() || source;
  const balances: BalanceItem[] = [
    ...b.balances,
    ...(existing ? [] : [{ id: lid, pid: lid, ym, kind: "liability" as const, group: i.liabGroup ?? liabGroupOf(source), name: source, sub: "", category: "", total: 0, paid: 0 }]),
    ...(aid ? [{ id: aid, pid: aid, ym, kind: "asset" as const, group: i.assetGroup, name: label, sub: source, category: i.category.trim(), amount: 0, purchase: i.principal }] : []),
  ];
  const tx: FinanceTx = {
    ...i.extra,
    id: i.id,
    ...(i.ts ? { ts: i.ts } : {}),
    date: i.date,
    type: "debt",
    from: lid,
    ...(aid ? { to: aid } : {}),
    category: i.category.trim(),
    amount: i.principal,
    note: i.note.trim(),
    credit: {
      source,
      cls: i.cls,
      ...sch.fields,
      ...(aid ? { assetPid: aid } : {}),
      ...(existing ? {} : { madeLiab: true }),
    },
  };
  return { txs: [...b.txs, tx], balances };
}

export type PaymentInput = { id: string; ts?: string; date: string; from: string; to: string; principal: number; interest: number; fee: number; planTx?: string; category: string; note: string; extra?: Partial<FinanceTx> };
/** Transaksi bayar utang: kas turun sebesar pokok + bunga + denda; utang turun sebesar pokok; bunga + denda = "Biaya utang". */
export function makePayment(i: PaymentInput): FinanceTx {
  const split: PaySplit = { principal: i.principal, interest: i.interest, fee: i.fee };
  return {
    ...i.extra,
    id: i.id,
    ...(i.ts ? { ts: i.ts } : {}),
    date: i.date,
    type: "debt",
    from: i.from,
    to: i.to,
    category: i.category,
    amount: i.principal + i.interest + i.fee,
    note: i.note,
    ...(i.interest + i.fee > 0 ? { split } : {}),
    ...(i.planTx ? { planTx: i.planTx } : {}),
  };
}

/**
 * Hapus transaksi. Pembelian dengan utang & pinjaman tunai: ditolak bila sudah ada cicilan dibayar; bila belum, pos utang khusus & aset tertaut
 * ikut dihapus (selama tidak dipakai transaksi lain). Bayar utang & lainnya: dihapus biasa (sisa, cicilan ke-x & jatuh tempo
 * dihitung ulang dari transaksi yang tersisa).
 */
export function deleteTx(b: Books, id: string): Result {
  const x = b.txs.find((y) => y.id === id);
  if (!x) return { error: "notFound" };
  const rest = b.txs.filter((y) => y.id !== id);
  if (planPayments(x, b.txs).length) return { error: "delBlocked" };
  if (!isPurchase(x)) return { txs: rest, balances: b.balances };
  const used = (pid: string) => rest.some((y) => y.from === pid || y.to === pid);
  const drop = new Set<string>();
  if ((x.credit?.ownLiab || x.credit?.madeLiab) && x.from && !used(x.from)) drop.add(x.from);
  if (x.credit?.assetPid && !used(x.credit.assetPid)) drop.add(x.credit.assetPid);
  return { txs: rest, balances: drop.size ? b.balances.filter((bb) => !drop.has(bb.pid)) : b.balances };
}

export type PurchaseEdit = { cls: CreditCls; source: string; category: string; note: string; amount: number; installment?: number; tenor?: number; firstDue?: string; schedule?: SchedItem[]; assetGroup: AssetGroup };
/** true = pembelian sudah punya cicilan dibayar → pokok, cicilan, tenor & tanggal cicilan pertama dikunci */
export const purchaseLocked = (b: Books, id: string) => {
  const x = b.txs.find((y) => y.id === id);
  return !!x && planPayments(x, b.txs).length > 0;
};
/** true = simpan edit ini akan menghapus aset tertaut (keluar dari produktif) → UI meminta konfirmasi dulu */
export const editDropsAsset = (b: Books, id: string, cls: CreditCls) => {
  const x = b.txs.find((y) => y.id === id);
  return !!x?.credit?.assetPid && cls !== "productive";
};

/**
 * Ubah pembelian dengan utang. Sudah ada cicilan dibayar → pokok/cicilan/tenor/tanggal pertama TETAP (nilai di `d` diabaikan).
 * Konsumtif/belum ⇄ produktif membuat / menghapus aset tertaut (bisa dibolak-balik; angka kembali seperti semula).
 */
export function editPurchase(b: Books, id: string, d: PurchaseEdit, newId: () => string): Result {
  const x = b.txs.find((y) => y.id === id);
  if (!x || !x.credit) return { error: "notFound" };
  const locked = planPayments(x, b.txs).length > 0;
  const amount = locked ? x.amount : d.amount;
  const category = d.category.trim();
  const source = d.source.trim();
  if (!(amount > 0)) return { error: "needAmount" };
  if (d.cls === "consumptive" && !category) return { error: "needCat" };
  // jadwal: terkunci = tetap seperti tersimpan · tidak rata = schedule · rata = cicilan + tenor (tanggal pertama boleh menyusul)
  let sched: Pick<CreditInfo, "tenor" | "installment" | "firstDue" | "schedule">;
  if (locked) sched = { tenor: x.credit.tenor, installment: x.credit.installment, firstDue: x.credit.firstDue, schedule: x.credit.schedule };
  else if (d.schedule?.length) {
    const r = scheduleFields(amount, 0, 0, "", d.schedule);
    if ("error" in r) return r;
    sched = r.fields;
  } else {
    const installment = d.installment || undefined, tenor = d.tenor || undefined, firstDue = d.firstDue || undefined;
    if (installment || tenor) {
      const p = creditPlan(amount, installment ?? 0, tenor ?? 0);
      if (p.shortfall) return { error: "short" };
      if (!p.ok) return { error: "needPlan" };
    }
    sched = { installment, tenor, firstDue };
  }
  const installment = sched.installment;
  const ym = x.date.slice(0, 7);
  const label = d.note.trim() || category || source;
  let bal = b.balances;
  let to = x.to;
  let assetPid = x.credit.assetPid;
  if (d.cls === "productive" && !assetPid) {
    const aid = newId();
    bal = [...bal, { id: aid, pid: aid, ym, kind: "asset", group: d.assetGroup, name: label, sub: source, category, amount: 0, purchase: amount }];
    to = aid;
    assetPid = aid;
  } else if (d.cls !== "productive" && assetPid) {
    const pid = assetPid;
    if (b.txs.some((y) => y.id !== x.id && (y.from === pid || y.to === pid))) return { error: "assetUsed" };
    bal = bal.filter((bb) => bb.pid !== pid);
    to = undefined;
    assetPid = undefined;
  } else if (assetPid) {
    // aset tertaut tetap: nilai beli & golongan mengikuti pembelian
    const pid = assetPid;
    const born = bornYm(bal, pid);
    bal = bal.map((bb) => (bb.pid === pid && bb.ym === born ? { ...bb, purchase: amount, group: d.assetGroup } : bb));
  }
  if (x.credit.ownLiab && x.from) {
    const pid = x.from;
    const born = bornYm(bal, pid);
    bal = bal.map((bb) => (bb.pid === pid && bb.ym === born ? { ...bb, name: source || bb.name, group: liabGroupOf(source || bb.name || ""), sub: label, installment } : bb));
  }
  const credit: CreditInfo = { ...x.credit, cls: d.cls, assetPid };
  delete credit.installment; delete credit.tenor; delete credit.firstDue; delete credit.schedule;
  for (const [k, v] of Object.entries(sched)) if (v !== undefined) (credit as Record<string, unknown>)[k] = v;
  if (source) credit.source = source;
  else delete credit.source;
  const next: FinanceTx = { ...x, amount, category, note: d.note.trim(), credit };
  if (to) next.to = to;
  else delete next.to;
  return { txs: b.txs.map((y) => (y.id === x.id ? next : y)), balances: bal };
}
