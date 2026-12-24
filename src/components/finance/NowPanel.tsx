import { Caret } from "../Fold";
import { unfold } from "../../lib/unfold";
import { Roll } from "../Roll";
import { useState, type ReactNode } from "react";
import type { GoalRow } from "@/lib/finance-goals";

// Bagian "keadaan bulan ini" di panel kanan Saran untukmu, di bawah kartu saran:
//  Laju bulan ini → Tagihan 7 hari → Anggaran hampir habis → Tujuan prioritas #1 → Catat cepat.
// Semua angka dihitung di FinancePage (monthOutlook, allocateActuals, planGoals) — komponen ini hanya menampilkan.

export type NowTab = "cashflow" | "goals" | "ledger";

export type NowData = {
  day: number;
  daysInMonth: number;
  daysLeft: number;
  /** total anggaran Pengeluaran bulan ini & yang sudah terpakai */
  budget: number;
  spent: number;
  safe: number;
  income: number;
  expense: number;
  /** tagihan belum lunas sampai 7 hari ke depan (termasuk yang lewat jatuh tempo), urut tanggal */
  bills: { key: string; name: string; date: string; left: number }[];
  /** 3 kategori Pengeluaran dengan persentase terpakai tertinggi */
  cats: { name: string; used: number; budget: number }[];
  goal: GoalRow | null;
  /** sisa dana titipan (uang orang lain di kas, mis. uang sekolah) & uang pribadi = kas − titipan */
  trustHeld?: number;
  cashOwn?: number;
};

type Props = {
  lang: "en" | "id";
  today: string;
  data: NowData;
  money: (n: number) => string;
  monthShort: (iso: string) => string;
  monthLabel: (ym: string) => string;
  onOpen: (tab: NowTab, shot?: string) => void;
  /** form Catat transaksi versi compact (dibuat FinancePage, sama dengan form Jurnal Umum); tanpa = bagian disembunyikan */
  quickForm?: ReactNode;
};

const pctOf = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

// ── BAGIAN PANEL (gaya sidebar kiri: SideSection / widget Pasar) ──
// Tanpa kotak; dipisah garis penuh; judul huruf kapital kecil dengan ▾/▸ untuk melipat. Bagian terlipat diingat per perangkat.
const CLOSED_KEY = "finance-tips-closed";
const readClosed = () => {
  try { return new Set<string>(JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]")); } catch { return new Set<string>(); }
};

export function PanelSection({ id, title, link, onLink, children }: { id: string; title: ReactNode; link?: string; onLink?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(() => !readClosed().has(id));
  const toggle = () => {
    const s = readClosed();
    if (open) s.add(id); else s.delete(id);
    try { localStorage.setItem(CLOSED_KEY, JSON.stringify([...s])); } catch { /* penyimpanan tidak tersedia */ }
    setOpen(!open);
  };
  return (
    <section className={`shrink-0 border-b border-fog text-[13px] ${open ? "pb-3" : ""}`}>
      <h2 className="flex items-center justify-between gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-umber">
        <button type="button" onClick={(e) => { const h = e.currentTarget.closest("h2"); unfold(h, toggle, open && h?.nextElementSibling ? [h.nextElementSibling] : []); }} aria-expanded={open} className="flex min-w-0 items-center gap-1 uppercase tracking-wider hover:text-ink">
          <Caret open={open} className="w-3 shrink-0" />
          <span className="flex min-w-0 items-center gap-1.5 truncate">{title}</span>
        </button>
        {link && onLink && (
          <button type="button" onClick={onLink} className="shrink-0 text-[11px] font-normal normal-case tracking-normal hover:text-ink">{link} →</button>
        )}
      </h2>
      {open && <div className="px-4">{children}</div>}
    </section>
  );
}

/** angka kecil di samping judul bagian */
export const Count = ({ n }: { n: number }) => <span className="rounded-full bg-chrome-2 px-1.5 text-[10px] tracking-normal text-ink">{n}</span>;

function Bar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="mb-1.5 mt-0.5 h-1 overflow-hidden rounded-full bg-fog">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

const Row = ({ label, value, tone = "", small = false }: { label: ReactNode; value: ReactNode; tone?: string; small?: boolean }) => (
  <div className={`flex items-baseline justify-between gap-3 ${small ? "text-[11px]" : "py-px"}`}>
    <span className={`min-w-0 truncate ${small ? "text-umber" : ""}`}>{label}</span>
    <span className={`shrink-0 font-semibold tabular-nums ${tone}`}><Roll>{value}</Roll></span>
  </div>
);

export function NowPanel({ lang, today, data: d, money, monthShort, monthLabel, onOpen, quickForm }: Props) {
  const L = (v: { en: string; id: string }) => (lang === "id" ? v.id : v.en);
  const signed = (n: number) => `${n < 0 ? "−" : ""}${money(Math.abs(n))}`;

  // ── laju ──
  const dayPct = pctOf(d.day, d.daysInMonth);
  const usePct = pctOf(d.spent, d.budget);
  const ahead = usePct - dayPct;
  const tone = !d.budget ? "umber" : ahead > 15 ? "red" : ahead > 0 ? "brass" : "olive";
  const TXT = { umber: "text-umber", red: "text-red-800", brass: "text-brass", olive: "text-olive" }[tone];
  const BG = { umber: "bg-umber", red: "bg-red-800", brass: "bg-brass", olive: "bg-olive" }[tone];
  const perDay = d.daysLeft > 0 ? Math.floor(d.safe / d.daysLeft) : d.safe;
  const verdict = !d.budget
    ? L({ en: "No expense budget this month yet.", id: "Belum ada anggaran Pengeluaran bulan ini." })
    : ahead > 15
      ? L({ en: `Spending is ${ahead} points ahead of the month.`, id: `Belanja ${ahead} poin lebih cepat dari jalannya bulan.` })
      : ahead > 0
        ? L({ en: "Slightly ahead of the month.", id: "Sedikit lebih cepat dari jalannya bulan." })
        : L({ en: "On pace or slower than the month.", id: "Sesuai atau lebih lambat dari jalannya bulan." });

  const pill = "ml-1.5 rounded-full px-1.5 text-[10px] font-semibold";

  return (
    <>
      {/* 1 · LAJU BULAN INI */}
      <PanelSection id="pace" title={`${L({ en: "This month's pace", id: "Laju bulan ini" })} · ${Number(today.slice(8, 10))} ${monthShort(today)}`} link={L({ en: "Cash Flow", id: "Arus Kas" })} onLink={() => onOpen("cashflow", "cf-summary")}>
        <Row label={L({ en: "In", id: "Masuk" })} value={`+${money(d.income)}`} tone="text-olive" />
        <Row label={L({ en: "Out", id: "Keluar" })} value={`−${money(d.expense)}`} tone="text-red-800" />
        <Row label={L({ en: "Safe to spend / day", id: "Sisa aman / hari" })} value={signed(perDay)} tone={perDay < 0 ? "text-red-800" : ""} />
        {!!d.trustHeld && d.trustHeld > 0 && (
          <>
            <Row small label={L({ en: "Held for others (not yours)", id: "Dana titipan (bukan milik Anda)" })} value={money(d.trustHeld)} tone="text-umber" />
            {d.cashOwn != null && <Row small label={L({ en: "Your own money in cash", id: "Uang pribadi di kas" })} value={signed(d.cashOwn - d.trustHeld)} tone={d.cashOwn - d.trustHeld < 0 ? "text-red-800" : ""} />}
          </>
        )}
        <p className="mb-0.5 mt-2 text-[10px] uppercase tracking-wider text-umber">{L({ en: "Days passed vs budget used", id: "Hari berjalan vs anggaran terpakai" })}</p>
        <Row small label={L({ en: `Day ${d.day}/${d.daysInMonth}`, id: `Hari ${d.day}/${d.daysInMonth}` })} value={`${dayPct}%`} />
        <Bar pct={dayPct} color="bg-umber" />
        <Row small label={L({ en: `Used ${money(d.spent)}`, id: `Terpakai ${money(d.spent)}` })} value={`${usePct}%`} tone={TXT} />
        <Bar pct={usePct} color={BG} />
        <p className="text-[11px] text-umber">{verdict}</p>
      </PanelSection>

      {/* 2 · TAGIHAN 7 HARI */}
      <PanelSection id="bills" title={<>{L({ en: "Bills · next 7 days", id: "Tagihan 7 hari" })}{d.bills.length > 0 && <Count n={d.bills.length} />}</>} link={L({ en: "All", id: "Semua" })} onLink={() => onOpen("cashflow", "cf-summary")}>
        {d.bills.length ? (
          <>
            {d.bills.map((b) => {
              const late = b.date < today, now = b.date === today;
              const c = late ? "text-red-800" : now ? "text-brass" : "text-umber";
              return (
                <div key={b.key} className="grid grid-cols-[0.75rem_1fr_auto] items-baseline gap-1.5 py-0.5">
                  <span aria-hidden className={`font-bold ${c}`}>–</span>
                  <span className="min-w-0 truncate" title={b.name}>
                    {Number(b.date.slice(8, 10))} {monthShort(b.date)} · {b.name}
                  </span>
                  <span className={`font-semibold tabular-nums ${late || now ? c : ""}`}>
                    {money(b.left)}
                    {late && <span className={`${pill} bg-red-800/15 text-red-800`}>{L({ en: "late", id: "telat" })}</span>}
                    {now && <span className={`${pill} bg-brass/20 text-brass`}>{L({ en: "today", id: "hari ini" })}</span>}
                  </span>
                </div>
              );
            })}
            <div className="mt-1 border-t border-fog pt-1">
              <Row label={<span className="text-umber">Total</span>} value={money(d.bills.reduce((s, b) => s + b.left, 0))} />
            </div>
          </>
        ) : (
          <p className="text-[11px] text-umber">{L({ en: "No bills in the next 7 days.", id: "Tidak ada tagihan 7 hari ke depan." })}</p>
        )}
      </PanelSection>

      {/* 3 · ANGGARAN HAMPIR HABIS */}
      <PanelSection id="cats" title={L({ en: "Budgets running low", id: "Anggaran hampir habis" })} link={L({ en: "Budget", id: "Anggaran" })} onLink={() => onOpen("cashflow", "cf-sec-fixed")}>
        {d.cats.length ? (
          d.cats.map((c) => {
            const p = pctOf(c.used, c.budget);
            const [txt, bg] = p >= 90 ? ["text-red-800", "bg-red-800"] : p >= 75 ? ["text-brass", "bg-brass"] : ["text-olive", "bg-olive"];
            const rest = c.budget - c.used;
            const hint = rest >= 0
              ? L({ en: `${money(rest)} left of ${money(c.budget)}`, id: `sisa ${money(rest)} dari ${money(c.budget)}` })
              : L({ en: `${money(-rest)} over ${money(c.budget)}`, id: `lewat ${money(-rest)} dari ${money(c.budget)}` });
            return (
              <div key={c.name} title={hint}>
                <Row label={c.name} value={`${p}%`} tone={txt} />
                <Bar pct={p} color={bg} />
              </div>
            );
          })
        ) : (
          <p className="text-[11px] text-umber">{L({ en: "No expense budget yet.", id: "Belum ada anggaran Pengeluaran." })}</p>
        )}
      </PanelSection>

      {/* 4 · TUJUAN #1 */}
      <PanelSection id="goal" title={L({ en: "Top-priority goal", id: "Tujuan prioritas #1" })} link={L({ en: "Goals", id: "Tujuan" })} onLink={() => onOpen("goals")}>
        {d.goal ? (
          (() => {
            const g = d.goal;
            const st =
              g.status === "covered" ? [L({ en: "Covered", id: "Tertutupi" }), "bg-olive/15 text-olive"]
              : g.status === "ontrack" ? [L({ en: "On track", id: "Sesuai jalur" }), "bg-olive/15 text-olive"]
              : g.status === "off" ? [g.late ? L({ en: `${g.late} mo late`, id: `Meleset ${g.late} bln` }) : L({ en: "Off track", id: "Meleset" }), "bg-red-800/15 text-red-800"]
              : [L({ en: "No deadline", id: "Tanpa tenggat" }), "bg-fog/60 text-umber"];
            return (
              <>
                <Row label={<b>{g.goal.name}</b>} value={<span className={`rounded-full px-1.5 text-[10px] ${st[1]}`}>{st[0]}</span>} />
                <Bar pct={g.pct} color="bg-olive" />
                <Row small label={`${money(g.alloc)} / ${money(g.goal.amount)} · ${g.pct}%`} value={<span className="font-normal text-umber">{g.status === "covered" ? L({ en: "now", id: "sekarang" }) : g.eta ? `± ${monthLabel(g.eta)}` : "—"}</span>} />
              </>
            );
          })()
        ) : (
          <p className="text-[11px] text-umber">
            {L({ en: "No goals yet.", id: "Belum ada tujuan." })}{" "}
            <button type="button" className="text-brass hover:underline" onClick={() => onOpen("goals")}>{L({ en: "Add a goal →", id: "Tambah tujuan →" })}</button>
          </p>
        )}
      </PanelSection>

      {/* 5 · CATAT CEPAT — form yang sama dengan Catat transaksi (Jurnal Umum), versi compact; disembunyikan di tab Jurnal Umum */}
      {quickForm && (
        <PanelSection id="quick" title={L({ en: "Quick entry", id: "Catat cepat" })} link={L({ en: "General Journal", id: "Jurnal Umum" })} onLink={() => onOpen("ledger", "ledger-form")}>
          {quickForm}
        </PanelSection>
      )}
    </>
  );
}
