// ── RINGKASAN PEMASUKAN & PENGELUARAN PER KATEGORI (Dasbor) ──
// Per bulan `ym`: jumlah tiap kategori, porsinya, dan perbandingannya dengan RATA-RATA `hist` bulan sebelumnya (hanya bulan
// sejak transaksi pertama — bulan sebelum ada catatan tidak dihitung sebagai nol). Kategori disatukan lewat Kamus Ejaan
// (makeSpeller), jadi "makan" = "Makan". Pengeluaran memakai expenseParts → ikut cara hitung utang (bunga = "Biaya utang").
import { expenseParts, makeSpeller, shiftYm, type FinanceTx, type SpellEntry } from "@/lib/finance";

export type CatRow = {
  key: string;
  name: string;
  amount: number;
  /** porsi dari total bulan ini (0–1) */
  share: number;
  /** rata-rata bulan pembanding (0 bila belum ada riwayat) */
  avg: number;
  /** amount − avg */
  delta: number;
  /** perubahan relatif terhadap avg; null bila avg = 0 */
  deltaPct: number | null;
  /** jumlah per bulan untuk tren mini, urut lama → `ym` */
  series: number[];
};

export type CatBreakdown = { total: number; avgTotal: number; rows: CatRow[]; histMonths: string[]; trendMonths: string[] };

const partsOf = (t: FinanceTx, type: "in" | "out") => (type === "in" ? (t.type === "in" ? [{ amount: t.amount, category: t.category }] : []) : expenseParts(t));

export function categoryBreakdown(txs: FinanceTx[], ym: string, type: "in" | "out", dict: SpellEntry[], noCat: string, hist = 3, trend = 6): CatBreakdown {
  const sp = makeSpeller(dict);
  const first = txs.length ? txs.reduce((m, t) => (t.date < m ? t.date : m), txs[0].date).slice(0, 7) : ym;
  const trendMonths = Array.from({ length: trend }, (_, i) => shiftYm(ym, i - trend + 1));
  const histMonths = Array.from({ length: hist }, (_, i) => shiftYm(ym, i - hist)).filter((m) => m >= first);
  const months = new Set([...trendMonths, ...histMonths, ym]);

  // kunci kategori → { nama tampilan, jumlah per bulan }
  const by = new Map<string, { name: string; per: Map<string, number> }>();
  for (const t of txs) {
    const m = t.date.slice(0, 7);
    if (!months.has(m)) continue;
    for (const p of partsOf(t, type)) {
      if (!(p.amount > 0)) continue;
      const raw = p.category?.trim() || noCat;
      const k = sp.key(raw) || raw;
      const e = by.get(k) ?? { name: sp.canon(raw), per: new Map<string, number>() };
      e.per.set(m, (e.per.get(m) ?? 0) + p.amount);
      by.set(k, e);
    }
  }

  const total = [...by.values()].reduce((s, e) => s + (e.per.get(ym) ?? 0), 0);
  const avgOf = (per: Map<string, number>) => (histMonths.length ? histMonths.reduce((s, m) => s + (per.get(m) ?? 0), 0) / histMonths.length : 0);
  const rows: CatRow[] = [...by.entries()]
    .map(([key, e]) => {
      const amount = e.per.get(ym) ?? 0;
      const avg = avgOf(e.per);
      return {
        key,
        name: e.name,
        amount,
        share: total > 0 ? amount / total : 0,
        avg,
        delta: amount - avg,
        deltaPct: avg > 0 ? (amount - avg) / avg : null,
        series: trendMonths.map((m) => e.per.get(m) ?? 0),
      };
    })
    // tampil: ada bulan ini, ATAU biasanya ada (rata-rata > 0) tapi bulan ini kosong
    .filter((r) => r.amount > 0 || r.avg > 0)
    .sort((a, b) => b.amount - a.amount || b.avg - a.avg || a.name.localeCompare(b.name));
  const avgTotal = rows.reduce((s, r) => s + r.avg, 0);
  return { total, avgTotal, rows, histMonths, trendMonths };
}
