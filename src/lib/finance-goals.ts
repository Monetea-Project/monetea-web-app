// ── TUJUAN KEUANGAN (tab Goals) ──
// Pengguna mencatat tujuan (mau beli apa, berapa, tenggat opsional). Urutan array = PRIORITAS.
// KAS BEBAS (kas dapat dipakai di Aset Lancar − tagihan bulan ini − sisa anggaran Pengeluaran, + Investasi bila diikutkan)
// dialokasikan BERURUTAN: tujuan #1 diisi sampai penuh, sisanya turun ke #2, dst. Kekurangan kumulatif ditutup dari
// rata-rata SURPLUS bulanan (pemasukan − pengeluaran) → perkiraan bulan tercapai & tabungan yang perlu per bulan.
import { monthTotal, shiftYm, type FinanceTx } from "@/lib/finance";

export type Goal = {
  id: string;
  name: string;
  note?: string;
  amount: number;
  /** tenggat "YYYY-MM" (opsional) */
  target?: string;
  /** tanggal ditandai tercapai "YYYY-MM-DD" → keluar dari alokasi */
  doneAt?: string;
  createdAt: string;
};

export type GoalStatus = "covered" | "ontrack" | "off" | "open" | "done";

export type GoalRow = {
  goal: Goal;
  /** prioritas 1-based (0 = sudah tercapai) */
  rank: number;
  alloc: number;
  short: number;
  /** 0–100 */
  pct: number;
  status: GoalStatus;
  /** perkiraan tercapai "YYYY-MM" (tidak ada bila sudah tertutupi atau surplus ≤ 0) */
  eta?: string;
  /** tabungan per bulan yang perlu (termasuk antrean prioritas di atasnya) agar tepat tenggat */
  need?: number;
  /** bulan keterlambatan perkiraan dari tenggat */
  late: number;
};

/** selisih bulan b − a ("YYYY-MM") */
export const ymDiff = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));

/**
 * Rata-rata surplus bulanan dari `n` bulan PENUH terakhir sebelum `thisMonth` — hanya bulan sejak transaksi pertama
 * (bulan sebelum ada catatan tidak dihitung sebagai nol). Tanpa data → avg 0, months kosong.
 */
export function avgSurplus(txs: FinanceTx[], thisMonth: string, n = 6): { avg: number; months: string[]; values: number[] } {
  if (!txs.length || !thisMonth) return { avg: 0, months: [], values: [] };
  const first = txs.reduce((m, t) => (t.date < m ? t.date : m), txs[0].date).slice(0, 7);
  const months: string[] = [];
  for (let k = n; k >= 1; k--) {
    const m = shiftYm(thisMonth, -k);
    if (m >= first) months.push(m);
  }
  if (!months.length) return { avg: 0, months, values: [] };
  const values = months.map((m) => monthTotal(txs, m, "in") - monthTotal(txs, m, "out"));
  const sum = values.reduce((s, v) => s + v, 0);
  return { avg: Math.round(sum / months.length), months, values };
}

/** Alokasi berurutan + proyeksi. `kas` boleh negatif (dianggap 0). */
export function planGoals(goals: Goal[], kas: number, surplus: number, thisMonth: string): GoalRow[] {
  let rem = Math.max(0, kas);
  let cumShort = 0;
  const active = goals.filter((g) => !g.doneAt);
  const rows: GoalRow[] = active.map((goal, i) => {
    const alloc = Math.min(rem, goal.amount);
    rem -= alloc;
    const short = goal.amount - alloc;
    cumShort += short;
    const pct = goal.amount > 0 ? Math.min(100, Math.floor((alloc / goal.amount) * 100)) : 100;
    const eta = short > 0 && surplus > 0 ? shiftYm(thisMonth, Math.ceil(cumShort / surplus)) : undefined;
    let status: GoalStatus;
    let need: number | undefined;
    let late = 0;
    if (short <= 0) status = "covered";
    else if (!goal.target) status = "open";
    else {
      const left = ymDiff(thisMonth, goal.target);
      need = cumShort / Math.max(1, left);
      if (eta && ymDiff(eta, goal.target) >= 0) status = "ontrack";
      else {
        status = "off";
        if (eta) late = ymDiff(goal.target, eta);
      }
    }
    return { goal, rank: i + 1, alloc, short, pct, status, eta, need, late };
  });
  const done: GoalRow[] = goals
    .filter((g) => g.doneAt)
    .sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""))
    .map((goal) => ({ goal, rank: 0, alloc: goal.amount, short: 0, pct: 100, status: "done", eta: goal.doneAt!.slice(0, 7), late: 0 }));
  return [...rows, ...done];
}

/** Pindahkan tujuan aktif `id` satu langkah prioritas (−1 naik, +1 turun); tujuan tercapai tidak ikut dihitung. */
export function moveGoal(goals: Goal[], id: string, dir: -1 | 1): Goal[] {
  const activeIdx = goals.map((g, i) => (g.doneAt ? -1 : i)).filter((i) => i >= 0);
  const pos = activeIdx.findIndex((i) => goals[i].id === id);
  const other = activeIdx[pos + dir];
  if (pos < 0 || other === undefined) return goals;
  const next = [...goals];
  [next[activeIdx[pos]], next[other]] = [next[other], next[activeIdx[pos]]];
  return next;
}
