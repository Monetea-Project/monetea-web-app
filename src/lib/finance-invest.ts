import type { FinanceTx, Position } from "./finance";
import type { FundBook, FundMonth } from "./finance-fund";
import { moneyWeighted, type CashFlow, type Performance } from "./money-weighted";

// Tab INVESTASI — dihitung murni dari posisi berantai (wealthSeries), kelompok "investment" (Aset Investasi).
// Pos investasi adalah kelompok KAS: yang dicatat hanya saldonya, tanpa nilai beli. Karena itu:
//  · MODAL  = saldo pertama kali tercatat + setoran − pencairan (mutasi transaksi Dari/Ke pos itu)
//  · HASIL  = jumlah penyesuaian saldo (rekonsiliasi: saldo akhir yang diketik ≠ saldo berjalan) = naik/turun nilai
//  · NILAI  = modal + hasil = saldo akhir bulan
// Pos REKSADANA (punya buku unit, finance-fund.ts) berbeda: MODAL = biaya rata-rata unit yang masih dipegang + dana diproses,
// HASIL = untung/rugi belum terealisasi (sama dengan aplikasi reksadana); yang sudah terealisasi ada di fund.now.realized.

/** Satu bulan untuk satu pos (atau total portofolio). */
export type InvestPoint = {
  ym: string;
  value: number;
  capital: number;
  /** setoran bersih bulan itu (+ setor, − cair) */
  flow: number;
  /** naik/turun nilai bulan itu (penyesuaian saldo) */
  gain: number;
};

export type InvestRow = {
  pid: string;
  name: string;
  sub: string;
  /** jenis investasi = Kategori pos ("" bila kosong) */
  category: string;
  value: number;
  capital: number;
  gain: number;
  /** hasil ÷ modal (null bila modal ≤ 0) */
  gainPct: number | null;
  /** porsi terhadap total nilai investasi (0–1) */
  share: number;
  monthFlow: number;
  monthGain: number;
  /** bulan pertama tercatat sebagai investasi */
  since: string;
  /** riwayat bulanan s.d. bulan aktif (urut naik) */
  history: InvestPoint[];
  /** dividen, kupon, bagi hasil yang sudah diterima s.d. bulan aktif */
  income: number;
  monthIncome: number;
  /** jatuh tempo "YYYY-MM-DD" ("" = tidak ada) & imbal hasil persen per tahun (0 = tidak ada) */
  matures: string;
  rate: number;
  /** hasil yang memperhitungkan kapan uang disetor (money-weighted.ts), sejak pos dicatat */
  perf: Performance | null;
  /** hanya pos reksadana: buku unit + keadaan akhir bulan aktif */
  fund?: FundBook & { now: FundMonth };
};

export type InvestSlice = { category: string; value: number; share: number; count: number };

/** Setoran / pencairan dari transaksi yang memilih pos investasi di Dari/Ke. */
export type InvestMove = { id: string; date: string; pid: string; dir: "in" | "out"; amount: number; other?: string; note: string };

/** Satu pemasukan dari pos investasi (transaksi masuk dengan `yieldOf`). */
export type InvestYield = { id: string; date: string; pid: string; amount: number; to?: string; note: string };

export type InvestReport = {
  /** hasil yang sudah jadi uang, termasuk dari pos yang sudah ditutup: diterima (dividen dll.) dan untung/rugi penjualan */
  income: number;
  monthIncome: number;
  realized: number;
  perf: Performance | null;
  yields: InvestYield[];
  rows: InvestRow[];
  value: number;
  capital: number;
  gain: number;
  gainPct: number | null;
  deposit: number;
  withdraw: number;
  monthGain: number;
  /** hasil bulan ini ÷ nilai awal bulan */
  monthGainPct: number | null;
  /** porsi investasi terhadap kekayaan bersih (null bila kekayaan bersih ≤ 0) */
  ofNetWorth: number | null;
  allocation: InvestSlice[];
  /** riwayat total portofolio s.d. bulan aktif (urut naik) */
  history: InvestPoint[];
  /** transaksi setor/cair s.d. akhir bulan aktif, terbaru dulu */
  moves: InvestMove[];
};

const isInvest = (p: Position) => p.kind === "asset" && p.group === "investment";
const pct = (a: number, b: number) => (b > 0 ? a / b : null);

/** `series` = hasil wealthSeries dari bulan catatan pertama (FinancePage memanggil dengan fromYm "0000-00"). */
export function investReport(series: Map<string, Position[]>, txs: FinanceTx[], month: string, funds: Map<string, FundBook> = new Map(), today = ""): InvestReport {
  const keys = [...series.keys()].filter((m) => m <= month).sort();
  const cap = new Map<string, number>();
  const hist = new Map<string, InvestPoint[]>();
  const since = new Map<string, string>();
  const total: InvestPoint[] = [];
  // arus uang per pos: nilai saat mulai dicatat, setor/cair, hasil diterima (pos yang ditutup = nilainya keluar)
  const cash = new Map<string, CashFlow[]>();
  const flowOf = (pid: string, date: string, amount: number) => void (amount && cash.set(pid, [...(cash.get(pid) ?? []), { date, amount }]));
  let held = new Map<string, number>();
  const alive = new Set<string>();

  for (const m of keys) {
    const t: InvestPoint = { ym: m, value: 0, capital: 0, flow: 0, gain: 0 };
    for (const p of series.get(m)!.filter(isInvest)) {
      const first = !cap.has(p.pid);
      if (first) { cap.set(p.pid, p.opening); since.set(p.pid, m); } // saldo pertama = modal awal
      const book = funds.get(p.pid);
      const fm = book?.months.find((x) => x.ym === m);
      // reksadana yang mulai dari nol: selisih NAB di bulan pertama sudah hasil; yang dicatat saat sudah dipegang: bukan hasil bulan itu
      const gain = !first ? p.adjust : book?.start === m && !book.startUnits ? p.opening : 0;
      cap.set(p.pid, fm ? fm.cost + fm.pending : cap.get(p.pid)! + p.flow);
      const pt: InvestPoint = { ym: m, value: p.amount, capital: cap.get(p.pid)!, flow: p.flow, gain };
      hist.set(p.pid, [...(hist.get(p.pid) ?? []), pt]);
      t.value += pt.value; t.capital += pt.capital; t.flow += pt.flow; t.gain += pt.gain;
    }
    if (total.length || t.value || t.capital) total.push(t);
    const here = new Map(series.get(m)!.filter(isInvest).map((p) => [p.pid, p]));
    for (const p of here.values()) {
      alive.add(`${m} ${p.pid}`);
      const book = funds.get(p.pid);
      if (!held.has(p.pid) && !(book?.start === m && !book.startUnits)) flowOf(p.pid, `${m}-01`, -p.opening);
    }
    for (const [pid, v] of held) if (!here.has(pid)) flowOf(pid, `${m}-01`, v);
    held = new Map([...here].map(([pid, p]) => [pid, p.amount]));
  }

  const yields: InvestYield[] = txs.filter((t) => t.type === "in" && t.yieldOf && cap.has(t.yieldOf) && t.date <= `${month}-31`).map((t) => ({ id: t.id, date: t.date, pid: t.yieldOf!, amount: t.amount, to: t.to, note: t.note || t.category })).sort((a, b) => b.date.localeCompare(a.date));
  const got = (pid?: string, ym = "") => yields.reduce((s, y) => s + ((!pid || y.pid === pid) && y.date.startsWith(ym) ? y.amount : 0), 0);

  for (const t of txs) {
    const m = t.date.slice(0, 7);
    if (t.from === t.to) continue;
    if (t.to && alive.has(`${m} ${t.to}`)) flowOf(t.to, t.date, -t.amount);
    if (t.from && alive.has(`${m} ${t.from}`)) flowOf(t.from, t.date, t.amount);
  }
  for (const y of yields) flowOf(y.pid, y.date, y.amount);
  // nilai akhir berlaku per hari ini, atau per akhir bulan untuk bulan yang sudah lewat
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const asOf = today && today < lastDay ? today : lastDay;

  const pos = series.get(month) ?? [];
  const inv = pos.filter(isInvest);
  const value = inv.reduce((s, p) => s + p.amount, 0);
  const rows: InvestRow[] = inv
    .map((p) => {
      const h = hist.get(p.pid) ?? [];
      const last = h.at(-1);
      const capital = last?.capital ?? p.amount;
      const g = p.amount - capital;
      const book = funds.get(p.pid);
      const fm = book?.months.find((x) => x.ym === month);
      return {
        pid: p.pid, name: p.name, sub: p.sub, category: p.category.trim(),
        value: p.amount, capital, gain: g, gainPct: pct(g, capital),
        share: value > 0 ? Math.max(0, p.amount) / value : 0,
        monthFlow: last?.ym === month ? last.flow : 0,
        monthGain: last?.ym === month ? last.gain : 0,
        since: since.get(p.pid) ?? month,
        history: h,
        income: got(p.pid), monthIncome: got(p.pid, month), matures: p.matures ?? "", rate: p.rate ?? 0,
        perf: moneyWeighted(cash.get(p.pid) ?? [], p.amount, asOf),
        ...(book && fm ? { fund: { ...book, now: fm } } : {}),
      };
    })
    .sort((a, b) => b.value - a.value);

  const capital = rows.reduce((s, r) => s + r.capital, 0);
  const slices = new Map<string, InvestSlice>();
  for (const r of rows) {
    const k = r.category.toLowerCase();
    const s = slices.get(k) ?? { category: r.category, value: 0, share: 0, count: 0 };
    s.value += r.value;
    s.count += 1;
    slices.set(k, s);
  }
  const allocation = [...slices.values()].map((s) => ({ ...s, share: value > 0 ? Math.max(0, s.value) / value : 0 })).sort((a, b) => b.value - a.value);

  const netWorth = pos.reduce((s, p) => s + (p.kind === "asset" ? p.amount : -p.amount), 0);
  const monthGain = rows.reduce((s, r) => s + r.monthGain, 0);
  const startValue = value - monthGain - rows.reduce((s, r) => s + r.monthFlow, 0);

  const ids = new Set(hist.keys());
  const rawIn = rows.reduce((s, r) => s + Math.max(0, r.monthFlow), 0), rawOut = rows.reduce((s, r) => s + Math.max(0, -r.monthFlow), 0);
  // pindah produk = uang tetap di dalam investasi, jadi bukan setoran dan bukan pencairan
  const inside = Math.min(rawIn, rawOut, txs.reduce((s, t) => s + (t.date.startsWith(month) && t.from !== t.to && ids.has(t.from ?? "") && ids.has(t.to ?? "") ? t.amount : 0), 0));
  const end = `${month}-31`;
  const moves: InvestMove[] = [];
  for (const t of txs) {
    if (t.date > end) continue;
    const toInv = !!t.to && ids.has(t.to);
    const fromInv = !!t.from && ids.has(t.from);
    if (toInv && !fromInv) moves.push({ id: t.id, date: t.date, pid: t.to!, dir: "in", amount: t.amount, other: t.from, note: t.note || t.category });
    else if (fromInv && !toInv) moves.push({ id: t.id, date: t.date, pid: t.from!, dir: "out", amount: t.amount, other: t.to, note: t.note || t.category });
  }
  moves.sort((a, b) => b.date.localeCompare(a.date));

  return {
    rows, value, capital,
    gain: value - capital,
    income: got(), monthIncome: got(undefined, month), yields,
    perf: moneyWeighted([...cash.values()].flat(), value, asOf),
    realized: [...funds.values()].reduce((s, b) => s + (b.months.findLast((m) => m.ym <= month)?.realized ?? 0), 0),
    gainPct: pct(value - capital, capital),
    deposit: rawIn - inside,
    withdraw: rawOut - inside,
    monthGain,
    monthGainPct: pct(monthGain, startValue),
    ofNetWorth: netWorth > 0 ? value / netWorth : null,
    allocation,
    history: total,
    moves,
  };
}
