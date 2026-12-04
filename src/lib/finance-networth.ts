// Tab Kekayaan Bersih (Sistem Kekayaan): kekayaan bersih = EKUITAS pribadi = aset − kewajiban.
// Fungsi murni di atas posisi wealthSeries; rincian perubahannya selalu PAS (awal + semua baris = akhir).
import { isDebtPay, isPurchase, type FinanceTx, type Position } from "./finance";

/** aset (+) dikurangi kewajiban (sisa utang) */
export const netOf = (ps: Position[]) => ps.reduce((s, p) => s + (p.kind === "asset" ? p.amount : -p.amount), 0);
const sign = (p: { kind: string }) => (p.kind === "asset" ? 1 : -1);

export type NwChange = {
  start: number;
  end: number;
  /** efek transaksi Buku Kas yang punya Dari/Ke, dipecah per jenis; `total` = jumlah mutasi semua pos */
  tx: { income: number; expense: number; debtNew: number; debtCost: number; other: number; total: number };
  /** saldo awal pos aset lancar yang diubah (koreksi: uang terselip/hilang) */
  cashFix: number;
  /** nilai aset non-lancar yang diubah (naik/turun nilai: investasi, aset produktif, pribadi) */
  revalue: number;
  /** total/terbayar pos utang yang diubah (koreksi; utang naik = kekayaan turun) */
  debtFix: number;
  /** pos yang mulai dicatat bulan ini (saldo awalnya) */
  added: number;
  /** pos yang ditutup bulan ini (nilai terakhirnya hilang dari neraca) */
  closed: number;
};

/**
 * Laporan perubahan kekayaan bersih bulan `ym` (padanan laporan perubahan ekuitas).
 * `prev` = posisi akhir bulan sebelumnya, `now` = posisi akhir bulan `ym` (keduanya dari wealthSeries).
 * Identitas: end = start + tx.total + cashFix + revalue + debtFix + added + closed. Rincian `tx` per jenis transaksi;
 * sisa pembulatan/batas (mis. utang terbayar lebih dari totalnya) masuk `other`, jadi jumlahnya tetap sama dengan mutasi pos.
 */
export function netWorthChange(prev: Position[], now: Position[], txs: FinanceTx[], ym: string): NwChange {
  const before = new Map(prev.map((p) => [p.pid, p]));
  const here = new Map(now.map((p) => [p.pid, p]));
  let cashFix = 0, revalue = 0, debtFix = 0, added = 0, flow = 0;
  for (const p of now) {
    flow += sign(p) * p.flow; // kewajiban: flow = perubahan SISA utang → kekayaan bergerak berlawanan
    if (!before.has(p.pid)) { added += sign(p) * p.opening; continue; }
    const a = sign(p) * p.adjust;
    if (p.kind === "liability") debtFix += a;
    else if (p.group === "current") cashFix += a; // investasi ikut "perubahan nilai" (harga emas, NAB, dst.)
    else revalue += a;
  }
  const closed = prev.filter((p) => !here.has(p.pid)).reduce((s, p) => s - sign(p) * p.amount, 0);

  // efek tiap transaksi terhadap pos yang ada bulan ini (aturan sama dengan wealthSeries: from −jumlah, to +jumlah / +pokok)
  const tx = { income: 0, expense: 0, debtNew: 0, debtCost: 0, other: 0, total: flow };
  for (const t of txs) {
    if (!t.date.startsWith(ym)) continue;
    const f = t.from ? here.get(t.from) : undefined;
    const to = t.to ? here.get(t.to) : undefined;
    // Dari: aset berkurang / utang bertambah → kekayaan turun · Ke: aset bertambah / utang terbayar (pokok) → kekayaan naik
    const e = (f ? -t.amount : 0) + (to ? (t.split ? t.split.principal : t.amount) : 0);
    if (!e) continue;
    if (t.type === "in") tx.income += e;
    else if (t.type === "out") tx.expense += e;
    else if (isPurchase(t)) tx.debtNew += e;
    else if (isDebtPay(t)) tx.debtCost += e;
    else tx.other += e;
  }
  tx.other += flow - (tx.income + tx.expense + tx.debtNew + tx.debtCost + tx.other);
  return { start: netOf(prev), end: netOf(now), tx, cashFix, revalue, debtFix, added, closed };
}
