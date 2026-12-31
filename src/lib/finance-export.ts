// EKSPOR KEUANGAN (/finance, mode admin). Modul murni: menyusun isi tab terpilih untuk periode terpilih menjadi
// "lembar" (judul + kolom bertipe + baris). Lembar yang sama dipakai tiga format:
//   CSV & MD → dibuat di browser (toCsvFile, toMarkdownFile),
//   XLSX → server/finance-export.ts (exceljs; satu worksheet per lembar),
//   PDF  → server/finance-export.ts (pdfkit; laporan formal A4 tegak: daftar isi, bab per tab, tabel bernomor).
// Angka dikirim MENTAH (Rupiah bulat, persen = pecahan, tanggal = "YYYY-MM-DD"); format tampilan diurus tiap format.
import { allocateActuals, budgetAt, cfBudgetTxs, debtPaySummary, CF_SECTIONS, expenseOf, expenseParts, incomeOf, isCashGroup, isDebtPay, isPurchase, monthTotal, shiftYm, usableOf, wealthSeries, type BalanceGroup, type BalanceItem, type BudgetLine, type CfSection, type DebtDue, type FinanceTx, type SpellEntry } from "./finance";
import { setAside } from "./finance-aside";
import type { DICT, Lang } from "./i18n";
import { categoryBreakdown } from "./finance-categories";
import { accountLedger, netWorthChange } from "./finance-networth";
import type { Goal, GoalRow } from "./finance-goals";
import { fundBook, fundPids, kindOf } from "./finance-fund";
import { investReport } from "./finance-invest";
import { invoiceFileName, isInvoiceFile } from "./invoice";

export const EXPORT_TABS = ["dashboard", "cashflow", "wealth", "invest", "goals", "journal", "ledger"] as const;
export type ExportTab = (typeof EXPORT_TABS)[number];
export type ExportFormat = "csv" | "md" | "xlsx" | "pdf";

/** units = jumlah unit/gram/lembar dan harganya (2 sampai 4 desimal) · pct = perubahan bertanda (+12,5%) · share = porsi/progres tanpa tanda (12,5%) */
export type ColKind = "text" | "money" | "number" | "units" | "pct" | "share" | "date";
/** `month`: kolom Bulan — PDF menyembunyikannya bila isinya sama semua (periode satu bulan) */
export type ExportCol = { label: string; kind: ColKind; month?: boolean };
export type ExportCell = string | number | null;
/** `section` = bab (judul tab) untuk daftar isi PDF · `bold` = indeks baris yang ditebalkan (saldo awal/akhir) */
export type ExportSheet = { name: string; title: string; subtitle?: string; section?: string; columns: ExportCol[]; rows: ExportCell[][]; total?: ExportCell[]; bold?: number[] };
/** Dokumen yang dikirim ke server untuk XLSX/PDF. `labels` = teks kecil yang dicetak server (sudah diterjemahkan). */
export type ExportDoc = { title: string; period: string; generated: string; sheets: ExportSheet[]; labels: { generated: string; period: string; page: string; table: string; cont: string; note: string; toc: string } };

type Dict = (typeof DICT)[Lang];

export type ExportInput = {
  tabs: ExportTab[];
  /** bulan "YYYY-MM" berurutan naik (minimal satu) */
  months: string[];
  txs: FinanceTx[];
  balances: BalanceItem[];
  budget: BudgetLine[];
  /** Kamus Ejaan (pencocokan Kategori ↔ Item anggaran) */
  dict?: SpellEntry[];
  /** tagihan utang berjadwal (mode "pay": baris Pembayaran Utang di Cash Flow) */
  dues?: DebtDue[];
  /** hari ini "YYYY-MM-DD" (nilai akhir investasi bulan berjalan berlaku per tanggal ini) */
  today?: string;
  t: Dict;
  monthName: (ym: string) => string;
  money: (n: number) => string;
  kindLabel: (x: FinanceTx) => string;
  flowText: (x: FinanceTx) => string;
  stamp: (ts?: string) => string;
  groupLabel: (g: BalanceGroup) => string;
  sectionLabel: (s: CfSection) => string;
  /** tab Tujuan Keuangan: rencana alokasi saat ini (bukan per periode) */
  goals?: { rows: GoalRow[]; kas: number; surplus: number; asOf: string; sourceOf: (g: Goal) => string };
};

/** Daftar bulan dari `from` s.d. `to` (inklusif). */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

const col = (label: string, kind: ColKind = "text"): ExportCol => ({ label, kind });
const ratioText = (a: number, b: number) => (b > 0 ? `${(a / b).toFixed(2).replace(".", ",")} : 1` : "—");
const sum = (rows: ExportCell[][], i: number) => rows.reduce((s, r) => s + (typeof r[i] === "number" ? (r[i] as number) : 0), 0);

export function buildFinanceExport(x: ExportInput): ExportSheet[] {
  const { t, months, txs } = x;
  const first = months[0];
  const last = months[months.length - 1];
  const inPeriod = (date: string) => date.slice(0, 7) >= first && date.slice(0, 7) <= last;
  const periodTxs = txs.filter((tx) => inPeriod(tx.date)).sort((a, b) => a.date.localeCompare(b.date) || (a.ts ?? "").localeCompare(b.ts ?? "") || a.id.localeCompare(b.id));
  const series = wealthSeries(x.balances, txs, first, last);
  const sheets: ExportSheet[] = [];
  const mcol = (): ExportCol => ({ label: t["fin.month"], kind: "text", month: true });
  // posisi bulan sebelum periode (pembanding bulan pertama: Ekuitas & buku besar)
  const before = wealthSeries(x.balances, txs, shiftYm(first, -1), shiftYm(first, -1)).get(shiftYm(first, -1)) ?? [];
  const posPrev = (m: string) => (m === first ? before : series.get(shiftYm(m, -1)) ?? []);

  for (const tab of x.tabs) {
    const startAt = sheets.length;
    if (tab === "dashboard") {
      const summary: ExportCell[][] = [];
      const position: ExportCell[][] = [];
      for (const m of months) {
        const prev = shiftYm(m, -1);
        const inc = monthTotal(txs, m, "in");
        const out = monthTotal(txs, m, "out");
        const pIn = monthTotal(txs, prev, "in");
        const pOut = monthTotal(txs, prev, "out");
        const opening = txs.reduce((s, tx) => (tx.date < `${m}-01` ? s + incomeOf(tx) - expenseOf(tx) : s), 0);
        const pos = series.get(m) ?? [];
        const A = pos.filter((p) => p.kind === "asset").reduce((s, p) => s + p.amount, 0);
        const L = pos.filter((p) => p.kind === "liability").reduce((s, p) => s + p.amount, 0);
        const net = inc - out;
        summary.push([
          x.monthName(m), inc, pIn ? (inc - pIn) / pIn : null, out, pOut ? (out - pOut) / pOut : null, net,
          t[net > 0 ? "fin.surplus" : net < 0 ? "fin.deficit" : "fin.balanced"], ratioText(inc, out),
        ]);
        position.push([x.monthName(m), opening, inc, out, opening + net, pos.length ? A : null, pos.length ? L : null, pos.length ? A - L : null]);
      }
      const tIn = sum(summary, 1);
      const tOut = sum(summary, 3);
      sheets.push({
        name: t["fin.x.monthSummary"],
        title: t["fin.x.monthSummary"],
        subtitle: t["fin.ratioNote"],
        columns: [mcol(), col(t["fin.in"], "money"), col(t["fin.changeRow"], "pct"), col(t["fin.out"], "money"), col(t["fin.changeRow"], "pct"), col(t["fin.net"], "money"), col(t["fin.status"]), col(t["fin.ratio"])],
        rows: summary,
        total: [t["fin.total"], tIn, null, tOut, null, tIn - tOut, null, ratioText(tIn, tOut)],
      });
      sheets.push({
        name: t["fin.balanceSheet"],
        title: t["fin.balanceSheet"],
        subtitle: t["fin.balanceSheetNote"],
        columns: [mcol(), col(t["fin.opening"], "money"), col(t["fin.in"], "money"), col(t["fin.out"], "money"), col(t["fin.closing"], "money"), col(t["fin.assets"], "money"), col(t["fin.liabilities"], "money"), col(t["fin.netWorth"], "money")],
        rows: position,
      });
      // per kategori vs rata-rata 3 bulan sebelumnya (sama dengan Dasbor → Ringkasan Pemasukan & Pengeluaran)
      const cats: ExportCell[][] = [];
      for (const m of months) {
        for (const type of ["in", "out"] as const) {
          const br = categoryBreakdown(txs, m, type, x.dict ?? [], t["fin.noCat"]);
          for (const r of br.rows) cats.push([x.monthName(m), t[type === "in" ? "fin.in" : "fin.out"], r.name, r.amount, r.share, br.histMonths.length ? r.avg : null, br.histMonths.length ? r.delta : null, r.deltaPct]);
        }
      }
      sheets.push({
        name: t["fin.ieSummary"],
        title: t["fin.ieSummary"],
        subtitle: t["fin.x.catNote"],
        columns: [mcol(), col(t["fin.type"]), col(t["fin.category"]), col(t["fin.amountRow"], "money"), col(t["fin.x.share"], "share"), col(t["fin.x.avg3"], "money"), col(t["fin.variance"], "money"), col(t["fin.changeRow"], "pct")],
        rows: cats,
      });
    }

    if (tab === "cashflow") {
      // nama pos utang (versi terbaru) untuk label "di luar tagihan"
      const pidLabel = (pid: string) => {
        const b = [...x.balances].filter((v) => v.pid === pid && v.name !== undefined).sort((a, c) => a.ym.localeCompare(c.ym)).pop();
        return b ? [b.name, b.sub].filter(Boolean).join(" · ") : "?";
      };
      const rows: ExportCell[][] = [];
      const summary: ExportCell[][] = [];
      for (const m of months) {
        const eff = budgetAt(x.budget, m).lines;
        const lines = eff.sort((a, b) => CF_SECTIONS.indexOf(a.section) - CF_SECTIONS.indexOf(b.section));
        const { actual, unbudgeted, unbudgetedBy } = allocateActuals(eff, cfBudgetTxs(txs), m, x.dict);
        const aside = setAside(x.budget, txs, m, series.get(m) ?? [], x.dict);
        // mode "pay": Pembayaran Utang (anggaran = tagihan bulan itu, aktual = semua Bayar utang) ikut dijumlahkan ke Pengeluaran
        const debt = debtPaySummary(x.dues ?? [], txs, m);
        const tot = { in: { p: 0, a: unbudgeted.in }, out: { p: debt?.projected ?? 0, a: unbudgeted.out + (debt?.actual ?? 0) } };
        const counter = new Map<CfSection, number>();
        for (const l of lines) {
          const n = (counter.get(l.section) ?? 0) + 1;
          counter.set(l.section, n);
          const T = l.qty * l.price;
          const a = actual.get(l.id) ?? 0;
          const k = l.section === "active" || l.section === "other" ? "in" : "out";
          tot[k].p += T;
          tot[k].a += a;
          rows.push([x.monthName(m), x.sectionLabel(l.section), n, l.item, l.sub, l.due ?? null, l.qty, l.price, T, a, a - T, aside.get(l.id)?.held || null, l.pos ? pidLabel(l.pos) : null]);
        }
        if (debt && (debt.projected > 0 || debt.actual > 0)) {
          // sub-baris saja (tanpa baris total) supaya kolom Aktual tidak terhitung dua kali bila dijumlahkan
          if (debt.projected > 0 || debt.scheduled > 0) rows.push([x.monthName(m), t["fin.cf.expenses"], null, t["fin.dd.title"], t["fin.cf.debtSched"], null, null, null, debt.projected, debt.scheduled, debt.scheduled - debt.projected, null, null]);
          for (const u of debt.unscheduled) rows.push([x.monthName(m), t["fin.cf.expenses"], null, t["fin.dd.title"], t["fin.cf.debtOff"].replace("{n}", pidLabel(u.pid)), null, null, null, null, u.amount, null, null, null]);
        }
        for (const k of ["in", "out"] as const) {
          // tidak teranggarkan: satu baris per Kategori (Sub-item = Kategori), terbesar dulu
          for (const u of unbudgetedBy[k]) rows.push([x.monthName(m), t[k === "in" ? "fin.cf.incomes" : "fin.cf.expenses"], null, t["fin.cf.unbudgeted"], u.category, null, null, null, null, u.amount, null, null, null]);
        }
        summary.push([x.monthName(m), tot.in.p, tot.in.a, tot.in.a - tot.in.p, tot.out.p, tot.out.a, tot.out.a - tot.out.p, tot.in.a - tot.out.a]);
      }
      sheets.push({
        name: t["fin.tab.cashflow"],
        title: t["fin.tab.cashflow"],
        subtitle: t["fin.cf.note"],
        columns: [
          mcol(), col(t["fin.x.section"]), col(t["fin.cf.no"], "number"), col(t["fin.cf.item"]), col(t["fin.cf.sub"]), col(t["fin.date"], "date"),
          col("Q", "number"), col("P", "money"), col(`T (${t["fin.cf.projected"]})`, "money"), col(t["fin.cf.actual"], "money"), col(t["fin.variance"], "money"), col(t["fin.as.held"], "money"), col(t["fin.pf.label"]),
        ],
        rows,
      });
      const inc = t["fin.cf.incomes"];
      const exp = t["fin.cf.expenses"];
      sheets.push({
        name: t["fin.x.cfSummary"],
        title: t["fin.x.cfSummary"],
        columns: [
          mcol(), col(`${inc} · ${t["fin.cf.projected"]}`, "money"), col(`${inc} · ${t["fin.cf.actual"]}`, "money"), col(`${inc} · ${t["fin.variance"]}`, "money"),
          col(`${exp} · ${t["fin.cf.projected"]}`, "money"), col(`${exp} · ${t["fin.cf.actual"]}`, "money"), col(`${exp} · ${t["fin.variance"]}`, "money"), col(t["fin.cf.net"], "money"),
        ],
        rows: summary,
        total: [t["fin.total"], ...[1, 2, 3, 4, 5, 6, 7].map((i) => sum(summary, i))],
      });
    }

    if (tab === "wealth") {
      const assets: ExportCell[][] = [];
      const liabs: ExportCell[][] = [];
      const summary: ExportCell[][] = [];
      for (const m of months) {
        const pos = series.get(m) ?? [];
        for (const p of pos) {
          if (p.kind === "asset") {
            const cash = isCashGroup(p.group);
            assets.push([
              x.monthName(m), x.groupLabel(p.group), p.name, p.sub, p.category, p.opening, p.adjust || null, p.flow || null, p.amount,
              cash ? p.locked ?? 0 : null, cash ? usableOf(p) : null, cash ? null : p.purchase ?? null, cash ? null : p.current ?? null,
            ]);
          } else {
            liabs.push([
              x.monthName(m), x.groupLabel(p.group), p.name, p.sub, p.total, p.paid, p.flow || null, p.amount,
              p.total === 0 ? "—" : t[p.amount === 0 ? "fin.w.settled" : "fin.w.ongoing"],
            ]);
          }
        }
        const A = pos.filter((p) => p.kind === "asset").reduce((s, p) => s + p.amount, 0);
        const L = pos.filter((p) => p.kind === "liability").reduce((s, p) => s + p.amount, 0);
        const usable = pos.filter((p) => p.kind === "asset" && p.group === "current").reduce((s, p) => s + usableOf(p), 0);
        const liquid = pos.filter((p) => p.kind === "asset" && isCashGroup(p.group)).reduce((s, p) => s + p.amount, 0);
        const exp = [1, 2, 3].map((k) => monthTotal(txs, shiftYm(m, -k), "out")).filter((v) => v > 0);
        const avgExp = exp.length ? exp.reduce((s, v) => s + v, 0) / exp.length : monthTotal(txs, m, "out");
        const nw = A - L;
        if (pos.length) summary.push([
          x.monthName(m), A, L, nw, A > 0 ? L / A : null, A > 0 ? nw / A : null, nw > 0 ? liquid / nw : null, usable,
          avgExp > 0 ? t["fin.nw.months"].replace("{n}", (usable / avgExp).toFixed(1).replace(".", ",")) : "—",
        ]);
      }
      sheets.push({
        name: t["fin.x.wealthSummary"],
        title: t["fin.x.wealthSummary"],
        subtitle: t["fin.w.note"],
        columns: [
          mcol(), col(t["fin.assets"], "money"), col(t["fin.liabilities"], "money"), col(t["fin.netWorth"], "money"), col(t["fin.debtRatio"], "share"),
          col(t["fin.nw.solv"], "share"), col(t["fin.nw.liquid"], "share"), col(t["fin.w.usable"], "money"), col(t["fin.nw.emerg"]),
        ],
        rows: summary,
      });
      // Ekuitas: laporan perubahan kekayaan bersih per bulan (sama dengan Sistem Kekayaan → Ekuitas)
      const eq: ExportCell[][] = [];
      const eqBold: number[] = [];
      for (const m of months) {
        const now = series.get(m) ?? [];
        const prev = posPrev(m);
        if (!now.length && !prev.length) continue;
        const c = netWorthChange(prev, now, txs, m);
        const tx = t["fin.nw.tx"];
        const parts: [string, number][] = [
          [`${tx} · ${t["fin.nw.income"]}`, c.tx.income], [`${tx} · ${t["fin.nw.expense"]}`, c.tx.expense], [`${tx} · ${t["fin.nw.debtNew"]}`, c.tx.debtNew],
          [`${tx} · ${t["fin.nw.debtCost"]}`, c.tx.debtCost], [`${tx} · ${t["fin.nw.other"]}`, c.tx.other],
          [t["fin.nw.revalue"], c.revalue], [t["fin.nw.cashFix"], c.cashFix], [t["fin.nw.debtFix"], c.debtFix], [t["fin.nw.added"], c.added], [t["fin.nw.closed"], c.closed],
        ];
        eqBold.push(eq.push([x.monthName(m), t["fin.nw.start"], c.start]) - 1);
        for (const [k, v] of parts) if (Math.round(v) !== 0) eq.push([x.monthName(m), k, v]);
        eqBold.push(eq.push([x.monthName(m), t["fin.nw.end"], c.end]) - 1);
      }
      sheets.push({
        name: t["fin.w.equity"],
        title: `${t["fin.w.equity"]} · ${t["fin.x.equity"]}`,
        subtitle: t["fin.nw.txNote"],
        columns: [mcol(), col(t["fin.x.component"]), col(t["fin.amountRow"], "money")],
        rows: eq,
        bold: eqBold,
      });
      sheets.push({
        name: t["fin.assets"],
        title: `${t["fin.tab.wealth"]} · ${t["fin.assets"]}`,
        columns: [
          mcol(), col(t["fin.x.group"]), col(t["fin.cf.item"]), col(t["fin.cf.sub"]), col(t["fin.category"]), col(t["fin.w.opening"], "money"),
          col(t["fin.w.adjust"], "money"), col(t["fin.w.flow"], "money"), col(t["fin.x.value"], "money"), col(t["fin.w.locked"], "money"),
          col(t["fin.w.usableCol"], "money"), col(t["fin.w.purchase"], "money"), col(t["fin.w.current"], "money"),
        ],
        rows: assets,
      });
      sheets.push({
        name: t["fin.liabilities"],
        title: `${t["fin.tab.wealth"]} · ${t["fin.liabilities"]}`,
        columns: [
          mcol(), col(t["fin.x.group"]), col(t["fin.w.creditor"]), col(t["fin.cf.sub"]), col(t["fin.w.totalDebt"], "money"),
          col(t["fin.w.paid"], "money"), col(t["fin.w.flow"], "money"), col(t["fin.w.remaining"], "money"), col(t["fin.w.status"]),
        ],
        rows: liabs,
      });
      // buku besar per pos: saldo akhir bulan lalu → koreksi → tiap transaksi → saldo akhir (Debit/Kredit)
      const bl: ExportCell[][] = [];
      const blBold: number[] = [];
      for (const m of months) {
        const prevIds = new Set(posPrev(m).map((p) => p.pid));
        const now = series.get(m) ?? [];
        const nameOf = (pid: string) => now.find((p) => p.pid === pid)?.name ?? "—";
        for (const p of now) {
          const lg = accountLedger(p, !prevIds.has(p.pid), txs, m);
          if (!lg.lines.length) continue;
          const liab = p.kind === "liability";
          const dc = (d: number): [number | null, number | null] => ((d > 0) !== liab ? [Math.abs(d), null] : [null, Math.abs(d)]);
          const name = [p.name, p.sub].filter(Boolean).join(" · ");
          blBold.push(bl.length);
          bl.push([x.monthName(m), name, null, lg.isNew ? t["fin.bl.newStart"] : t["fin.bl.prevEnd"].replace("{m}", x.monthName(shiftYm(m, -1))), null, null, lg.start]);
          for (const l of lg.lines) {
            const other = l.tx ? (l.tx.from === p.pid ? l.tx.to : l.tx.from) : undefined;
            const desc = l.tx
              ? [l.tx.category, l.tx.note, other ? `${l.tx.from === p.pid ? "→" : "←"} ${nameOf(other)}` : ""].filter(Boolean).join(" · ") || x.kindLabel(l.tx)
              : t[l.kind === "rest" ? "fin.bl.rest" : liab ? "fin.bl.adjDebt" : isCashGroup(p.group) ? "fin.bl.adjCash" : "fin.bl.adjValue"].replace(/\s*\(.*\)$/, "");
            bl.push([x.monthName(m), name, l.tx?.date ?? null, desc, ...dc(l.delta), l.balance]);
          }
          blBold.push(bl.length);
          bl.push([x.monthName(m), name, null, t["fin.bl.end"], null, null, lg.end]);
        }
      }
      sheets.push({
        name: t["fin.x.accLedger"],
        title: `${t["fin.tab.wealth"]} · ${t["fin.x.accLedger"]}`,
        subtitle: t["fin.x.accLedgerNote"],
        columns: [mcol(), col(t["fin.x.account"]), col(t["fin.date"], "date"), col(t["fin.bl.desc"]), col(t["fin.bl.debit"], "money"), col(t["fin.bl.credit"], "money"), col(t["fin.bl.balance"], "money")],
        rows: bl,
        bold: blBold,
      });
    }

    if (tab === "invest") {
      // unit, harga, dan modal per pos; hitungannya sama dengan halaman Investasi
      const books = new Map(fundPids(x.balances).map((pid) => [pid, fundBook(x.balances, txs, pid, last)!]));
      const full = wealthSeries(x.balances, txs, "0000-00", last);
      const label = (p?: { name: string; sub: string }) => (p ? [p.name, p.sub].filter(Boolean).join(" · ") : "") || "—";
      const names = new Map<string, string>();
      for (const list of full.values()) for (const p of list) names.set(p.pid, label(p));
      const unitOf = (id?: string) => (id ? t[`fin.x.unit.${kindOf(id)}`] : null);
      const rep = investReport(full, txs, last, books, x.today);

      const holdings: ExportCell[][] = [];
      for (const m of months) for (const r of (m === last ? rep : investReport(full, txs, m, books, x.today)).rows) {
        const n = r.fund?.now;
        holdings.push([x.monthName(m), label(r), n ? n.units : null, unitOf(r.fund?.id), n?.nav ?? null, n?.navDate || null, r.capital, r.value, r.gain, r.gainPct]);
      }
      sheets.push({
        name: t["fin.x.invHoldings"],
        title: t["fin.x.invHoldings"],
        subtitle: t["fin.x.invHoldingsNote"],
        columns: [mcol(), col(t["fin.x.account"]), col(t["fin.x.invUnits"], "units"), col(t["fin.x.invUnit"]), col(t["fin.x.invPrice"], "units"), col(t["fin.x.invPriceDate"], "date"), col(t["fin.x.invCapital"], "money"), col(t["fin.x.invValue"], "money"), col(t["fin.x.invGain"], "money"), col(`${t["fin.x.invGain"]} (%)`, "pct")],
        rows: holdings,
      });

      const perfText = (p: typeof rep.perf) => (!p ? "—" : t[p.annual ? "fin.x.invPerYear" : "fin.x.invPerDays"].replace("{n}", String(p.days)));
      const results: ExportCell[][] = rep.rows.map((r) => {
        const sold = r.fund?.now.realized ?? 0;
        return [label(r), r.category, r.gain, sold, r.income, r.gain + sold + r.income, r.perf?.rate ?? null, perfText(r.perf), r.matures || null, r.rate ? r.rate / 100 : null];
      });
      // hasil dari pos yang sudah ditutup, supaya jumlahnya sama dengan halaman Investasi
      const goneSold = rep.realized - sum(results, 3), goneIncome = rep.income - sum(results, 4);
      if (goneSold || goneIncome) results.push([t["fin.x.invClosed"], null, null, goneSold, goneIncome, goneSold + goneIncome, null, null, null, null]);
      sheets.push({
        name: t["fin.x.invReturns"],
        title: t["fin.x.invReturns"],
        subtitle: t["fin.x.invReturnsNote"].replace("{m}", x.monthName(last)),
        columns: [col(t["fin.x.account"]), col(t["fin.category"]), col(t["fin.x.invGain"], "money"), col(t["fin.x.invSold"], "money"), col(t["fin.x.invIncome"], "money"), col(t["fin.x.invTotal"], "money"), col(t["fin.x.invPerf"], "pct"), col(t["fin.x.invPerfSpan"]), col(t["fin.x.invMatures"], "date"), col(t["fin.x.invRate"], "share")],
        rows: results,
        total: results.length ? [t["fin.total"], null, rep.gain, rep.realized, rep.income, rep.gain + rep.realized + rep.income, rep.perf?.rate ?? null, perfText(rep.perf), null, null] : undefined,
      });

      const inv = new Set([...full.values()].flat().filter((p) => p.kind === "asset" && p.group === "investment").map((p) => p.pid));
      const moves: ExportCell[][] = [];
      for (const tx of periodTxs) {
        const add = (pid: string, kind: string, units: number | undefined, other?: string) =>
          moves.push([tx.date, names.get(pid) ?? "—", kind, units || null, units ? unitOf(books.get(pid)?.id) : null, units ? Math.round((tx.amount / units) * 10_000) / 10_000 : null, tx.amount, other ? names.get(other) ?? "—" : null, tx.note]);
        if (tx.type === "in" && tx.yieldOf && inv.has(tx.yieldOf)) { add(tx.yieldOf, t["fin.x.invIncome"], undefined, tx.to); continue; }
        if (tx.from === tx.to) continue;
        const both = inv.has(tx.from ?? "") && inv.has(tx.to ?? "");
        const unitsIn = (pid: string) => books.get(pid)?.moves.find((v) => v.tx.id === tx.id)?.units;
        if (tx.from && inv.has(tx.from)) add(tx.from, t[both ? "fin.x.invSwitchOut" : "fin.x.invSell"], unitsIn(tx.from), tx.to);
        if (tx.to && inv.has(tx.to)) add(tx.to, t[both ? "fin.x.invSwitchIn" : "fin.x.invBuy"], unitsIn(tx.to), tx.from);
      }
      sheets.push({
        name: t["fin.x.invMoves"],
        title: t["fin.x.invMoves"],
        columns: [col(t["fin.date"], "date"), col(t["fin.x.account"]), col(t["fin.type"]), col(t["fin.x.invUnits"], "units"), col(t["fin.x.invUnit"]), col(t["fin.x.invPrice"], "units"), col(t["fin.amountRow"], "money"), col(t["fin.x.invOther"]), col(t["fin.note"])],
        rows: moves,
      });
    }

    if (tab === "goals" && x.goals) {
      const g = x.goals;
      const st = (r: GoalRow) => t[`fin.g.s.${r.status}`];
      sheets.push({
        name: t["fin.tab.goals"],
        title: t["fin.tab.goals"],
        subtitle: t["fin.x.goalsNote"].replace("{d}", g.asOf).replace("{k}", x.money(g.kas)).replace("{s}", x.money(g.surplus)),
        columns: [
          col(t["fin.g.col.priority"], "number"), col(t["fin.g.col.goal"]), col(t["fin.g.f.note"]), col(t["fin.g.col.target"], "money"), col(t["fin.x.allocated"], "money"),
          col(t["fin.g.col.progress"], "share"), col(t["fin.g.col.status"]), col(t["fin.g.col.deadline"]), col(t["fin.g.col.eta"]), col(t["fin.g.col.need"], "money"), col(t["fin.g.src"]),
        ],
        rows: g.rows.map((r) => [
          r.rank || null, r.goal.name, r.goal.note ?? "", r.goal.amount, r.alloc, r.pct / 100, st(r),
          r.goal.target ? x.monthName(r.goal.target) : "", r.status === "done" ? (r.goal.doneAt ?? "") : r.eta ? x.monthName(r.eta) : "", r.need ?? null, r.status === "done" ? "" : g.sourceOf(r.goal),
        ]),
        total: [null, t["fin.total"], null, g.rows.filter((r) => r.status !== "done").reduce((s, r) => s + r.goal.amount, 0), g.rows.reduce((s, r) => s + r.alloc, 0), null, null, null, null, null, null],
      });
    }

    if (tab === "journal") {
      const inc = periodTxs.reduce((s, tx) => s + incomeOf(tx), 0);
      const out = periodTxs.reduce((s, tx) => s + expenseOf(tx), 0);
      sheets.push({
        name: t["fin.tab.journal"],
        title: t["fin.tab.journal"],
        subtitle: `${t["fin.inShort"]} ${x.money(inc)} · ${t["fin.outShort"]} ${x.money(out)} · ${t["fin.variance"]} ${x.money(inc - out)}`,
        columns: [
          col(t["fin.j.timestamp"]), col(t["fin.date"], "date"), col(t["fin.qty"], "number"), col(t["fin.amountRow"], "money"), col(t["fin.category"]), col(t["fin.otherNote"]),
          col(t["fin.type"]), col(t["fin.account"]), col(t["fin.jagoPocket"]), col(t["fin.invoiceCol"]), col(t["fin.platform"]), col(t["fin.bsi"]),
          // belanja dengan utang & bayar utang (kolom tambahan)
          col(t["fin.c.source"]), col(t["fin.c.cls"]), col(t["fin.c.tenor"], "number"), col(t["fin.p.principal"], "money"), col(t["fin.p.interest"], "money"), col(t["fin.p.fee"], "money"),
        ],
        rows: periodTxs.map((tx) => [
          x.stamp(tx.ts), tx.date, tx.qty ?? 1, tx.amount, tx.category, tx.note, x.kindLabel(tx),
          tx.account ?? "", tx.jagoPocket ?? "", isInvoiceFile(tx.invoice) ? invoiceFileName(tx.invoice!) : tx.invoice ?? "", tx.platform ?? "", tx.bsiAccount ?? "",
          isPurchase(tx) ? tx.credit!.source ?? "" : "", isPurchase(tx) ? t[`fin.c.cls.${tx.credit!.cls}`] : "", isPurchase(tx) ? tx.credit!.tenor ?? null : null,
          isPurchase(tx) ? tx.amount : isDebtPay(tx) ? tx.split?.principal ?? tx.amount : null, isDebtPay(tx) ? tx.split?.interest ?? 0 : null, isDebtPay(tx) ? tx.split?.fee ?? 0 : null,
        ]),
      });
    }

    if (tab === "ledger") {
      const rows = periodTxs.map((tx) => [
        tx.date, x.kindLabel(tx), tx.category, tx.note, x.flowText(tx),
        incomeOf(tx) || null, expenseOf(tx) || null, tx.type === "in" || tx.type === "out" ? null : tx.amount,
      ] as ExportCell[]);
      sheets.push({
        name: t["fin.tab.ledger"],
        title: t["fin.tab.ledger"],
        columns: [
          col(t["fin.date"], "date"), col(t["fin.type"]), col(t["fin.category"]), col(t["fin.note"]), col(`${t["fin.from"]} → ${t["fin.to"]}`),
          col(t["fin.in"], "money"), col(t["fin.out"], "money"), col(t["fin.x.other"], "money"),
        ],
        rows,
        total: [t["fin.total"], null, null, null, null, sum(rows, 5), sum(rows, 6), sum(rows, 7)],
      });
      const byCat: ExportCell[][] = [];
      for (const type of ["in", "out"] as const) {
        const by = new Map<string, number>();
        for (const tx of periodTxs) for (const p of type === "in" ? (tx.type === "in" ? [{ amount: tx.amount, category: tx.category }] : []) : expenseParts(tx)) by.set(p.category || t["fin.noCat"], (by.get(p.category || t["fin.noCat"]) ?? 0) + p.amount);
        const total = [...by.values()].reduce((s, v) => s + v, 0);
        for (const [c, v] of [...by.entries()].sort((a, b) => b[1] - a[1])) byCat.push([t[type === "in" ? "fin.in" : "fin.out"], c, v, total ? v / total : 0]);
      }
      sheets.push({
        name: `${t["fin.tab.ledger"]} · ${t["fin.x.byCat"]}`,
        title: `${t["fin.tab.ledger"]} · ${t["fin.x.byCat"]}`,
        columns: [col(t["fin.type"]), col(t["fin.category"]), col(t["fin.amountRow"], "money"), col(t["fin.x.share"], "share")],
        rows: byCat,
      });
    }
    for (const sh of sheets.slice(startAt)) sh.section = t[`fin.tab.${tab}`];
  }
  return sheets;
}

/** CSV (UTF-8 + BOM, koma). Satu lembar = tabel polos (format jurnal pemilik bila hanya Jurnal);
 *  beberapa lembar = berurutan, tiap tabel diawali baris judul dan dipisah baris kosong. */
export function toCsvFile(sheets: ExportSheet[]): string {
  const cell = (v: ExportCell, kind: ColKind) => {
    if (v == null) return "";
    if ((kind === "pct" || kind === "share") && typeof v === "number") return `${Math.round(v * 1000) / 10}%`;
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const line = (r: ExportCell[], cols: ExportCol[]) => r.map((v, i) => cell(v, cols[i]?.kind ?? "text")).join(",");
  const blocks = sheets.map((sh) => {
    const head = sh.columns.map((c) => cell(c.label, "text")).join(",");
    const body = [head, ...sh.rows.map((r) => line(r, sh.columns)), ...(sh.total ? [line(sh.total, sh.columns)] : [])];
    return (sheets.length > 1 ? [cell(sh.title, "text"), ...body] : body).join("\r\n");
  });
  return "﻿" + blocks.join("\r\n\r\n") + "\r\n";
}

/** Markdown (client-side): tiap tabel = judul ###, subjudul miring, tabel pipa, baris total tebal. Angka mentah diformat
 *  seperti CSV (persen "12.5%"); sel memakai `|` diganti `\|` dan baris baru diganti spasi supaya tabel tidak rusak. */
export function toMarkdownFile(sheets: ExportSheet[], doc: { title: string; period: string; generated: string }): string {
  const cell = (v: ExportCell, kind: ColKind) => {
    if (v == null || v === "") return "";
    if ((kind === "pct" || kind === "share") && typeof v === "number") return `${Math.round(v * 1000) / 10}%`;
    return String(v).replace(/[|]/g, "\\|").replace(/\r?\n/g, " ");
  };
  const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const table = (sh: ExportSheet) => {
    const head = row(sh.columns.map((c) => cell(c.label, "text")));
    const sep = row(sh.columns.map((c) => (c.kind === "text" ? "---" : "---:")));
    const body = sh.rows.map((r) => row(sh.columns.map((c, i) => cell(r[i], c.kind))));
    const total = sh.total ? [row(sh.columns.map((c, i) => (sh.total![i] == null || sh.total![i] === "" ? "" : `**${cell(sh.total![i], c.kind)}**`)))] : [];
    return [head, sep, ...body, ...total].join("\n");
  };
  const parts = sheets.map((sh) => [`### ${sh.title}`, ...(sh.subtitle ? [`*${sh.subtitle.replace(/\*/g, "")}*`] : []), "", table(sh)].join("\n"));
  return [`# ${doc.title}`, "", `*${doc.period}* · ${doc.generated}`, "", parts.join("\n\n"), ""].join("\n");
}
