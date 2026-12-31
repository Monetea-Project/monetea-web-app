// DISISIHKAN — transfer antar-pos yang ditandai untuk satu baris anggaran. Fungsi murni, diuji di scripts/test-finance-credit.ts.
//  · Transfer TETAP netral: tidak pernah masuk Aktual. Yang bertanda (`aside`) menambah uang yang disisihkan di pos tujuannya.
//  · Belanja DARI pos itu yang cocok dengan baris yang sama (allocateActuals) mengurangi sisihan → tidak terhitung dua kali.
//    Belanja dari pos lain tidak menguranginya: uangnya memang masih di sana.
//  · `back` = diambil kembali dari pos asal. Sisa akhir bulan terbawa; bila dibelanjakan kemudian = `fromSaved` ("dari simpanan").
//  · Sisihan tidak pernah lebih besar dari saldo posnya: uang yang sudah tidak ada di sana tidak dihitung.
import { allocateActuals, budgetAt, shiftYm, usableOf, type BudgetLine, type FinanceTx, type Position, type SpellEntry } from "./finance";

export type AsideLine = {
  /** masih disisihkan pada akhir bulan itu */
  held: number;
  /** bagian `held` yang masih terhitung kas dapat dipakai: di Aset Lancar / di Investasi */
  current: number;
  invest: number;
  /** belanja bulan itu yang dibayar dari sisihan bulan-bulan sebelumnya */
  fromSaved: number;
  /** per pos (pid) */
  by: Map<string, number>;
};
export type Aside = Map<string, AsideLine>;

/** Sisihan tiap baris anggaran (key = id baris dari budgetAt) pada bulan `ym`; `positions` = posisi Wealth bulan itu. */
export function setAside(budget: BudgetLine[], txs: FinanceTx[], ym: string, positions: Position[], dict: SpellEntry[] = []): Aside {
  const out: Aside = new Map();
  const upto = txs.filter((t) => t.date.slice(0, 7) <= ym);
  const tagged = upto.filter((t) => t.type === "transfer" && t.aside && t.from && t.to);
  if (!tagged.length) return out;
  const pockets = new Set(tagged.filter((t) => !t.aside!.back).map((t) => t.to!));
  const spent = upto.filter((t) => t.type === "out" && t.from && pockets.has(t.from));
  const first = tagged.reduce((m, t) => (t.date < m ? t.date : m), tagged[0].date).slice(0, 7);
  /** key → pid → [terbawa dari bulan lalu, disisihkan bulan ini] */
  const pots = new Map<string, Map<string, [number, number]>>();
  const saved = new Map<string, number>();
  const pot = (key: string, pid: string) => {
    const m = pots.get(key) ?? new Map<string, [number, number]>();
    pots.set(key, m);
    const p = m.get(pid) ?? [0, 0];
    m.set(pid, p);
    return p as [number, number];
  };
  // hari yang sama: menyisihkan dihitung lebih dulu daripada belanjanya
  const rank = (t: FinanceTx) => (t.type === "transfer" && !t.aside?.back ? 0 : 1);
  const order = (a: FinanceTx, b: FinanceTx) => a.date.localeCompare(b.date) || rank(a) - rank(b) || (a.ts ?? "").localeCompare(b.ts ?? "");
  for (let m = first; m <= ym; m = shiftYm(m, 1)) {
    for (const by of pots.values()) for (const p of by.values()) { p[0] += p[1]; p[1] = 0; }
    const mine = [...tagged, ...spent].filter((t) => t.date.startsWith(m)).sort(order);
    if (!mine.length) continue;
    const lineOf = new Map(allocateActuals(budgetAt(budget, m).lines, spent, m, dict).hits.map((h) => [h.txId, h]));
    for (const t of mine) {
      if (t.type === "transfer") {
        if (!t.aside!.back) { pot(t.aside!.line, t.to!)[1] += t.amount; continue; }
        const p = pot(t.aside!.line, t.from!);
        const now = Math.min(p[1], t.amount);
        p[1] -= now;
        p[0] -= Math.min(p[0], t.amount - now);
        continue;
      }
      const hit = lineOf.get(t.id);
      if (!hit) continue;
      const p = pot(hit.lineId, t.from!);
      const old = Math.min(p[0], hit.amount);
      p[0] -= old;
      p[1] -= Math.min(p[1], hit.amount - old);
      if (m === ym && old > 0) saved.set(hit.lineId, (saved.get(hit.lineId) ?? 0) + old);
    }
  }
  // batasi ke saldo pos yang sebenarnya; bagian di bawah saldo minimum bukan kas dapat dipakai
  const left = new Map(positions.filter((p) => p.kind === "asset").map((p) => [p.pid, { amount: Math.max(0, p.amount), usable: usableOf(p), group: p.group }]));
  for (const [key, by] of pots) {
    const l: AsideLine = { held: 0, current: 0, invest: 0, fromSaved: saved.get(key) ?? 0, by: new Map() };
    for (const [pid, p] of by) {
      const at = left.get(pid);
      const n = Math.min(p[0] + p[1], at?.amount ?? 0);
      if (!at || n <= 0) continue;
      const cash = Math.min(n, at.usable);
      at.amount -= n;
      at.usable -= cash;
      l.held += n;
      l.by.set(pid, n);
      if (at.group === "current") l.current += cash;
      else if (at.group === "investment") l.invest += cash;
    }
    if (l.held > 0 || l.fromSaved > 0) out.set(key, l);
  }
  return out;
}

/** KEBUTUHAN PER POS: `need` = sisa anggaran semua baris yang dibiayai pos itu + sisihan baris lain di sana, dijumlahkan dulu
 *  baru dibandingkan dengan SATU saldo posnya. Sisihan di pos lain mengurangi kebutuhan. Memilih pos tidak pernah mengubah Aktual. */
export type PosNeed = { pid: string; need: number; balance: number; short: number };
export function posNeeds(lines: BudgetLine[], actual: Map<string, number>, aside: Aside, positions: Position[]): PosNeed[] {
  const need = new Map<string, number>();
  for (const l of lines) if (l.pos) need.set(l.pos, 0);
  if (!need.size) return [];
  const add = (pid: string, n: number) => { if (need.has(pid)) need.set(pid, need.get(pid)! + n); };
  const own = new Map(lines.map((l) => [l.id, l.pos]));
  for (const l of lines) {
    if (!l.pos) continue;
    const here = aside.get(l.id)?.by.get(l.pos) ?? 0;
    add(l.pos, Math.max(here, l.qty * l.price - (actual.get(l.id) ?? 0) - ((aside.get(l.id)?.held ?? 0) - here)));
  }
  for (const [key, a] of aside) for (const [pid, n] of a.by) if (own.get(key) !== pid) add(pid, n);
  return [...need].map(([pid, n]) => {
    const p = positions.find((x) => x.pid === pid);
    const balance = p ? usableOf(p) : 0;
    return { pid, need: n, balance, short: Math.max(0, n - balance) };
  });
}
