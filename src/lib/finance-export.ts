// EKSPOR KEUANGAN (/finance, mode admin). Modul murni: menyusun isi tab terpilih untuk periode terpilih menjadi
// "lembar" (judul + kolom bertipe + baris). Lembar yang sama dipakai tiga format:
//   CSV & MD → dibuat di browser (toCsvFile, toMarkdownFile),
//   XLSX → server/finance-export.ts (exceljs; satu worksheet per lembar),
//   PDF  → server/finance-export.ts (pdfkit; tabel per lembar, A4 mendatar).
// Angka dikirim MENTAH (Rupiah bulat, persen = pecahan, tanggal = "YYYY-MM-DD"); format tampilan diurus tiap format.
import { allocateActuals, budgetAt, cfBudgetTxs, debtPaySummary, CF_SECTIONS, expenseOf, expenseParts, incomeOf, isCashGroup, isDebtPay, isPurchase, monthTotal, usableOf, wealthSeries, type BalanceGroup, type BalanceItem, type BudgetLine, type CfSection, type DebtDue, type FinanceTx, type SpellEntry } from "./finance";
import type { DICT, Lang } from "./i18n";

export const EXPORT_TABS = ["dashboard", "cashflow", "wealth", "journal", "ledger"] as const;
export type ExportTab = (typeof EXPORT_TABS)[number];
export type ExportFormat = "csv" | "md" | "xlsx" | "pdf";

export type ColKind = "text" | "money" | "number" | "pct" | "date";
export type ExportCol = { label: string; kind: ColKind };
export type ExportCell = string | number | null;
export type ExportSheet = { name: string; title: string; subtitle?: string; columns: ExportCol[]; rows: ExportCell[][]; total?: ExportCell[] };
/** Dokumen yang dikirim ke server untuk XLSX/PDF. `labels` = teks kecil yang dicetak server (sudah diterjemahkan). */
export type ExportDoc = { title: string; period: string; generated: string; sheets: ExportSheet[]; labels: { generated: string; period: string; page: string } };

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
  t: Dict;
  monthName: (ym: string) => string;
  money: (n: number) => string;
  kindLabel: (x: FinanceTx) => string;
  flowText: (x: FinanceTx) => string;
  stamp: (ts?: string) => string;
  groupLabel: (g: BalanceGroup) => string;
  sectionLabel: (s: CfSection) => string;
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
const sum = (rows: ExportCell[][], i: number) => rows.reduce((s, r) => s + (typeof r[i] === "number" ? (r[i] as number) : 0), 0);

export function buildFinanceExport(x: ExportInput): ExportSheet[] {
  const { t, months, txs } = x;
  const first = months[0];
  const last = months[months.length - 1];
  const inPeriod = (date: string) => date.slice(0, 7) >= first && date.slice(0, 7) <= last;
  const periodTxs = txs.filter((tx) => inPeriod(tx.date)).sort((a, b) => a.date.localeCompare(b.date) || (a.ts ?? "").localeCompare(b.ts ?? "") || a.id.localeCompare(b.id));
  const series = wealthSeries(x.balances, txs, first, last);
  const sheets: ExportSheet[] = [];

  for (const tab of x.tabs) {
    if (tab === "dashboard") {
      const rows = months.map((m) => {
        const [y, mo] = m.split("-").map(Number);
        const prev = `${mo === 1 ? y - 1 : y}-${String(mo === 1 ? 12 : mo - 1).padStart(2, "0")}`;
        const inc = monthTotal(txs, m, "in");
        const out = monthTotal(txs, m, "out");
        const pIn = monthTotal(txs, prev, "in");
        const pOut = monthTotal(txs, prev, "out");
        const opening = txs.reduce((s, tx) => (tx.date < `${m}-01` ? s + incomeOf(tx) - expenseOf(tx) : s), 0);
        const pos = series.get(m) ?? [];
        const A = pos.filter((p) => p.kind === "asset").reduce((s, p) => s + p.amount, 0);
        const L = pos.filter((p) => p.kind === "liability").reduce((s, p) => s + p.amount, 0);
        const net = inc - out;
        return [
          x.monthName(m), inc, pIn ? (inc - pIn) / pIn : 0, out, pOut ? (out - pOut) / pOut : 0, net,
          t[net > 0 ? "fin.surplus" : net < 0 ? "fin.deficit" : "fin.balanced"], opening, opening + net,
          pos.length ? A : null, pos.length ? L : null, pos.length ? A - L : null,
        ] as ExportCell[];
      });
      sheets.push({
        name: t["fin.tab.dashboard"],
        title: t["fin.tab.dashboard"],
        subtitle: t["fin.balanceSheetNote"],
        columns: [
          col(t["fin.month"]), col(t["fin.in"], "money"), col(t["fin.changeRow"], "pct"), col(t["fin.out"], "money"), col(t["fin.changeRow"], "pct"),
          col(t["fin.net"], "money"), col(t["fin.status"]), col(t["fin.opening"], "money"), col(t["fin.closing"], "money"),
          col(t["fin.assets"], "money"), col(t["fin.liabilities"], "money"), col(t["fin.netWorth"], "money"),
        ],
        rows,
        total: [t["fin.total"], sum(rows, 1), null, sum(rows, 3), null, sum(rows, 5), null, null, null, null, null, null],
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
          rows.push([x.monthName(m), x.sectionLabel(l.section), n, l.item, l.sub, l.due ?? null, l.qty, l.price, T, a, a - T]);
        }
        if (debt && (debt.projected > 0 || debt.actual > 0)) {
          // sub-baris saja (tanpa baris total) supaya kolom Aktual tidak terhitung dua kali bila dijumlahkan
          if (debt.projected > 0 || debt.scheduled > 0) rows.push([x.monthName(m), t["fin.cf.expenses"], null, t["fin.dd.title"], t["fin.cf.debtSched"], null, null, null, debt.projected, debt.scheduled, debt.scheduled - debt.projected]);
          for (const u of debt.unscheduled) rows.push([x.monthName(m), t["fin.cf.expenses"], null, t["fin.dd.title"], t["fin.cf.debtOff"].replace("{n}", pidLabel(u.pid)), null, null, null, null, u.amount, null]);
        }
        for (const k of ["in", "out"] as const) {
          // tidak teranggarkan: satu baris per Kategori (Sub-item = Kategori), terbesar dulu
          for (const u of unbudgetedBy[k]) rows.push([x.monthName(m), t[k === "in" ? "fin.cf.incomes" : "fin.cf.expenses"], null, t["fin.cf.unbudgeted"], u.category, null, null, null, null, u.amount, null]);
        }
        summary.push([x.monthName(m), tot.in.p, tot.in.a, tot.in.a - tot.in.p, tot.out.p, tot.out.a, tot.out.a - tot.out.p, tot.in.a - tot.out.a]);
      }
      sheets.push({
        name: t["fin.tab.cashflow"],
        title: t["fin.tab.cashflow"],
        subtitle: t["fin.cf.note"],
        columns: [
          col(t["fin.month"]), col(t["fin.x.section"]), col(t["fin.cf.no"], "number"), col(t["fin.cf.item"]), col(t["fin.cf.sub"]), col(t["fin.date"], "date"),
          col("Q", "number"), col("P", "money"), col(`T (${t["fin.cf.projected"]})`, "money"), col(t["fin.cf.actual"], "money"), col(t["fin.variance"], "money"),
        ],
        rows,
      });
      const inc = t["fin.cf.incomes"];
      const exp = t["fin.cf.expenses"];
      sheets.push({
        name: t["fin.x.cfSummary"],
        title: t["fin.x.cfSummary"],
        columns: [
          col(t["fin.month"]), col(`${inc} · ${t["fin.cf.projected"]}`, "money"), col(`${inc} · ${t["fin.cf.actual"]}`, "money"), col(`${inc} · ${t["fin.variance"]}`, "money"),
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
              x.monthName(m), x.groupLabel(p.group), p.name, p.sub, p.total, p.installment ?? null, p.paid, p.flow || null, p.amount,
              p.total === 0 ? "—" : t[p.amount === 0 ? "fin.w.settled" : "fin.w.ongoing"],
            ]);
          }
        }
        const A = pos.filter((p) => p.kind === "asset").reduce((s, p) => s + p.amount, 0);
        const L = pos.filter((p) => p.kind === "liability").reduce((s, p) => s + p.amount, 0);
        const usable = pos.filter((p) => p.kind === "asset" && p.group === "current").reduce((s, p) => s + usableOf(p), 0);
        if (pos.length) summary.push([x.monthName(m), A, L, A - L, A > 0 ? L / A : null, usable]);
      }
      sheets.push({
        name: t["fin.x.wealthSummary"],
        title: t["fin.x.wealthSummary"],
        subtitle: t["fin.w.note"],
        columns: [col(t["fin.month"]), col(t["fin.assets"], "money"), col(t["fin.liabilities"], "money"), col(t["fin.netWorth"], "money"), col(t["fin.debtRatio"], "pct"), col(t["fin.w.usable"], "money")],
        rows: summary,
      });
      sheets.push({
        name: t["fin.assets"],
        title: `${t["fin.tab.wealth"]} · ${t["fin.assets"]}`,
        columns: [
          col(t["fin.month"]), col(t["fin.x.group"]), col(t["fin.cf.item"]), col(t["fin.cf.sub"]), col(t["fin.category"]), col(t["fin.w.opening"], "money"),
          col(t["fin.w.adjust"], "money"), col(t["fin.w.flow"], "money"), col(t["fin.x.value"], "money"), col(t["fin.w.locked"], "money"),
          col(t["fin.w.usableCol"], "money"), col(t["fin.w.purchase"], "money"), col(t["fin.w.current"], "money"),
        ],
        rows: assets,
      });
      sheets.push({
        name: t["fin.liabilities"],
        title: `${t["fin.tab.wealth"]} · ${t["fin.liabilities"]}`,
        columns: [
          col(t["fin.month"]), col(t["fin.x.group"]), col(t["fin.w.creditor"]), col(t["fin.cf.sub"]), col(t["fin.w.totalDebt"], "money"), col(t["fin.w.installment"], "money"),
          col(t["fin.w.paid"], "money"), col(t["fin.w.flow"], "money"), col(t["fin.w.remaining"], "money"), col(t["fin.w.status"]),
        ],
        rows: liabs,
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
          tx.account ?? "", tx.jagoPocket ?? "", tx.invoice ?? "", tx.platform ?? "", tx.bsiAccount ?? "",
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
        columns: [col(t["fin.type"]), col(t["fin.category"]), col(t["fin.amountRow"], "money"), col(t["fin.x.share"], "pct")],
        rows: byCat,
      });
    }
  }
  return sheets;
}

/** CSV (UTF-8 + BOM, koma). Satu lembar = tabel polos (format jurnal pemilik bila hanya Jurnal);
 *  beberapa lembar = berurutan, tiap tabel diawali baris judul dan dipisah baris kosong. */
export function toCsvFile(sheets: ExportSheet[]): string {
  const cell = (v: ExportCell, kind: ColKind) => {
    if (v == null) return "";
    if (kind === "pct" && typeof v === "number") return `${Math.round(v * 1000) / 10}%`;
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
    if (kind === "pct" && typeof v === "number") return `${Math.round(v * 1000) / 10}%`;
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
