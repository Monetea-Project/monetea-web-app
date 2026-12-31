// Tab Kewajiban (Sistem Kekayaan): proyeksi sisa cicilan per pos utang per bulan + ringkasan bulan berjalan.
// Fungsi murni; sumber jadwal SAMA dengan tabel Pembayaran Utang di Arus Kas (tagihan manual + cicilan otomatis dari belanja).
import { dueStatus, isDebtPay, isPlanned, planDueRows, planOf, planPayments, planProgress, shiftYm, type DebtDue, type FinanceTx, type Position } from "./finance";

export type DebtLine = {
  pid: string;
  /** sisa yang harus dibayar di tiap bulan `months` (bulan pertama juga memuat tagihan lama yang belum lunas) */
  values: number[];
  /** bulan cicilan terakhir (YYYY-MM) = perkiraan lunas; null = jadwal tidak menutup seluruh sisa utang */
  lastYm: string | null;
  /** tanggal jatuh tempo terdekat yang belum lunas (YYYY-MM-DD); null = tanpa jadwal */
  nextDue: string | null;
  /** true = tanpa jadwal, diperkirakan dari kolom Cicilan pos (cicilan × bulan sampai sisa habis) */
  estimated: boolean;
};
export type DebtForecast = { months: string[]; lines: DebtLine[] };

const MAX_MONTHS = 600;

/** Tenggat satu pos utang yang BELUM lunas, urut tanggal (tanggal sama digabung): cicilan belanja & pinjaman + tagihan manual. */
export function openDues(pid: string, txs: FinanceTx[], dues: DebtDue[]): { due: string; left: number }[] {
  const by = new Map<string, number>();
  const add = (due: string, left: number) => { if (left > 0) by.set(due, (by.get(due) ?? 0) + left); };
  for (const x of txs) if (isPlanned(x) && x.from === pid) for (const r of planProgress(x, txs) ?? []) add(r.due, r.amount - r.paid);
  for (const s of dueStatus(dues.filter((d) => d.pid === pid), txs, "9999-12", "")) add(s.due.due, s.due.amount - s.paid);
  return [...by].map(([due, left]) => ({ due, left })).sort((a, b) => a.due.localeCompare(b.due));
}

/**
 * Sisa cicilan tiap pos kewajiban yang belum lunas, `n` bulan mulai `fromYm`.
 *  · Berjadwal: cicilan belanja dengan utang (planProgress) + tagihan manual (dueStatus); yang sudah terbayar dikurangi,
 *    tagihan lewat bulan `fromYm` yang belum lunas ikut ditagih di bulan pertama.
 *  · Tanpa jadwal sama sekali tetapi kolom Cicilan diisi: perkiraan = Cicilan tiap bulan sampai sisa utang habis;
 *    bulan pertama dikurangi pembayaran ke pos itu yang sudah ada di bulan `fromYm`.
 * `txs` = transaksi s.d. akhir bulan yang dibuka (pembayaran sesudahnya belum dihitung).
 */
export function debtForecast(o: { positions: Position[]; txs: FinanceTx[]; dues: DebtDue[]; fromYm: string; n?: number }): DebtForecast {
  const n = o.n ?? 12;
  const months = Array.from({ length: n }, (_, i) => shiftYm(o.fromYm, i));
  const lines: DebtLine[] = [];
  for (const p of o.positions) {
    if (p.kind !== "liability" || p.amount <= 0) continue;
    const items = openDues(p.pid, o.txs, o.dues);

    const values = months.map(() => 0);
    const slot = (ym: string) => (ym < o.fromYm ? 0 : months.indexOf(ym));
    if (items.length) {
      for (const it of items) {
        const i = slot(it.due.slice(0, 7));
        if (i >= 0) values[i] += it.left;
      }
      const left = items.reduce((s, it) => s + it.left, 0);
      const last = items[items.length - 1].due.slice(0, 7);
      lines.push({ pid: p.pid, values, lastYm: left >= p.amount ? (last < o.fromYm ? o.fromYm : last) : null, nextDue: items[0].due, estimated: false });
      continue;
    }
    const inst = p.installment ?? 0;
    if (inst <= 0) {
      lines.push({ pid: p.pid, values, lastYm: null, nextDue: null, estimated: false });
      continue;
    }
    const paidNow = o.txs
      .filter((t) => isDebtPay(t) && t.to === p.pid && t.date.startsWith(o.fromYm))
      .reduce((s, t) => s + (t.split ? t.split.principal + t.split.interest : t.amount), 0);
    let rest = p.amount;
    let lastYm = o.fromYm;
    for (let k = 0; rest > 0 && k < MAX_MONTHS; k++) {
      const pay = Math.min(rest, k === 0 ? Math.max(0, inst - paidNow) : inst);
      rest -= pay;
      if (pay > 0) lastYm = shiftYm(o.fromYm, k);
      if (k < n) values[k] = pay;
    }
    lines.push({ pid: p.pid, values, lastYm: rest > 0 ? null : lastYm, nextDue: null, estimated: true });
  }
  return { months, lines };
}

/**
 * BUNGA TERJADWAL satu pos utang (pinjaman & belanja bercicilan) menurut `txs` yang diberikan: `total` dan yang sudah dibayar.
 * Dipakai supaya tabel utang menampilkan seluruh uang yang harus dibayar; saldo pos (kekayaan bersih) tetap pokok saja, karena bunga
 * baru menjadi pengeluaran saat dibayar. Pokok sudah lunas (mis. dilunasi lebih cepat) → bunga yang tersisa tidak ditagih lagi.
 */
export function planInterest(pid: string, txs: FinanceTx[]): { total: number; paid: number } {
  let total = 0, paid = 0;
  for (const x of txs) {
    if (!isPlanned(x) || x.from !== pid) continue;
    const plan = planOf(x);
    if (!plan?.ok) continue;
    const pays = planPayments(x, txs);
    const principal = pays.reduce((s, t) => s + (t.split ? t.split.principal : t.amount), 0);
    const interest = pays.reduce((s, t) => s + (t.split?.interest ?? 0), 0);
    paid += interest;
    total += principal >= x.amount ? interest : Math.max(interest, plan.totalInterest);
  }
  return { total, paid };
}

/** Tagihan utang yang jatuh tempo di bulan `ym` (tagihan manual + cicilan otomatis, sama dengan Arus Kas): jumlah & terbayar. */
export function monthDebtBills(txs: FinanceTx[], dues: DebtDue[], ym: string): { amount: number; paid: number } {
  const rows = [...dueStatus(dues, txs, ym, ""), ...planDueRows(txs, ym, "")].filter((r) => r.due.due.startsWith(ym));
  return { amount: rows.reduce((s, r) => s + r.due.amount, 0), paid: rows.reduce((s, r) => s + Math.min(r.paid, r.due.amount), 0) };
}

/** Bunga + denda yang sudah dibayar sepanjang tahun `ym` sampai akhir bulan `ym` (biaya utang). */
export function debtCostYear(txs: FinanceTx[], ym: string): number {
  const y = ym.slice(0, 4);
  const end = `${ym}-31`;
  return txs.reduce((s, t) => (isDebtPay(t) && t.split && t.date.startsWith(y) && t.date <= end ? s + t.split.interest + t.split.fee : s), 0);
}
