import { LineIcon } from "@/components/LineIcon";
import { Caret } from "../Fold";
import { unfoldRows } from "../../lib/unfold";
import { Roll } from "../Roll";
import { TabMark } from "../TabMark";
import { Fragment, useId, useState, type PointerEvent, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { seriesColor } from "@/components/finance/DebtOverview";
import { MarketWatch } from "@/components/finance/MarketWatch";
import { LANG_HTML } from "@/lib/i18n";
import type { InvestPoint, InvestReport, InvestRow } from "@/lib/finance-invest";

// Tab INVESTASI (di bawah judul halaman). Tiga sub-tab:
//  · IKHTISAR     — 5 kartu KPI · grafik nilai (seluruh portofolio / satu pos, rentang 3B–Semua) + kartu Aktivitas
//                   (setor & cair / perubahan nilai) · Alokasi per jenis · Kinerja 4 bulan terakhir · Pos teratas
//  · PORTOFOLIO   — grafik garis nilai per pos (warna = kotak warna di tabel) + tabel semua pos
//  · PANTAU PASAR — 5 kategori harga pasar (MarketWatch.tsx ← /api/market/watch, server/market-watch.ts)
// Hitungan murni ada di src/lib/finance-invest.ts.

type Props = {
  report: InvestReport;
  money: (n: number) => string;
  /** "YYYY-MM" → "Feb 26" */
  monthLabel: (ym: string) => string;
  /** "YYYY-MM-DD" → "10 Feb 2026" */
  dateLabel: (iso: string) => string;
  /** nama pos (pid) untuk lawan transaksi */
  posName: (pid: string) => string;
  /** pindah ke tab Sistem Kekayaan (tempat menambah pos investasi) */
  onOpenWealth: () => void;
};

type Txt = { en: string; id: string };
type SubTab = "overview" | "holdings" | "market";
type Range = 1 | 3 | 6 | 12 | 0;

function useL() {
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  return {
    lang,
    L: (v: Txt) => (lang === "id" ? v.id : v.en),
    loc,
    compact: new Intl.NumberFormat(loc, { notation: "compact", maximumFractionDigits: 1 }),
    pctFmt: new Intl.NumberFormat(loc, { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" }),
    shareFmt: new Intl.NumberFormat(loc, { style: "percent", maximumFractionDigits: 1 }),
  };
}

/* gaya panel = halaman keuangan lain (Tujuan Keuangan, Sistem Kekayaan): kotak siku bergaris, tanpa latar/bayangan */
const card = "border border-fog";
const chip = "rounded-md bg-fog/50 px-2.5 py-1 text-xs text-umber"; // = chip di grafik Dasbor (FinanceChart)
const inner = "bg-chrome p-3"; // kotak kecil di dalam panel (= kotak "Cara Menghitung")
const tone = (n: number) => (n > 0 ? "text-olive" : n < 0 ? "text-red-800" : "text-umber");
const Arrow = ({ n }: { n: number }) => (n === 0 ? null : <span aria-hidden>{n > 0 ? "↑" : "↓"}</span>);
const Badge = ({ children }: { children: ReactNode }) => <span className={chip}>{children}</span>;
/** judul bagian (H2 + garis tebal) — sama dengan Tujuan Keuangan & Jurnal Umum */
const H2 = ({ children, first }: { children: ReactNode; first?: boolean }) => (
  <div className={first ? "" : "mt-10"}>
    <div className="mb-3 border-b-2 border-fog pb-1"><h2 className="type-title-lg font-display">{children}</h2></div>
  </div>
);
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "—";

export function InvestView(p: Props) {
  const { L } = useL();
  const [sub, setSub] = useState<SubTab>("overview");
  const r = p.report;

  const tabs: [SubTab, Txt][] = [
    ["overview", { en: "Overview", id: "Ikhtisar" }],
    ["holdings", { en: "Holdings", id: "Portofolio" }],
    ["market", { en: "Market watch", id: "Pantau Pasar" }],
  ];

  return (
    <section>
      <div role="tablist" aria-label={L({ en: "Investments", id: "Investasi" })} className="mb-6 flex gap-6 border-b border-fog max-md:gap-0">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={sub === id}
            onClick={() => setSub(id)}
            className={`-mb-px border-b-2 pb-3 pt-2 text-sm max-md:flex-1 max-md:px-1 ${sub === id ? "relative border-transparent font-semibold text-ink" : "border-transparent text-umber hover:text-ink"}`}
          >
            {sub === id && <TabMark group="invest" line />}
            {L(label)}
          </button>
        ))}
      </div>

      <div key={sub} className="panel-in">{sub === "market" ? <MarketWatch /> : !r.rows.length ? <Empty onOpenWealth={p.onOpenWealth} /> : sub === "overview" ? <Overview {...p} onAll={() => setSub("holdings")} /> : <Holdings {...p} />}</div>
    </section>
  );
}

function Empty({ onOpenWealth }: { onOpenWealth: () => void }) {
  const { L } = useL();
  return (
    <div className={`${card} border-dashed p-8 text-center`}>
      <p className="text-sm text-umber">
        {L({
          en: "No investment holdings yet. Add a holding in the Investment Assets group on the Wealth page — e.g. a mutual fund, gold or a stock account.",
          id: "Belum ada pos investasi. Tambahkan pos di kelompok Aset Investasi pada halaman Sistem Kekayaan — mis. reksa dana, emas, atau rekening saham.",
        })}
      </p>
      <button type="button" onClick={onOpenWealth} className="btn mt-4">
        {L({ en: "Open the Wealth page", id: "Buka Sistem Kekayaan" })}
      </button>
    </div>
  );
}

/* ─────────────────────────── IKHTISAR ─────────────────────────── */

function Overview({ report: r, money, monthLabel, dateLabel, posName, onAll }: Props & { onAll: () => void }) {
  const { L, pctFmt, shareFmt } = useL();
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n))}`;
  const [pick, setPick] = useState<string>(""); // "" = seluruh portofolio
  const sel: InvestRow | undefined = r.rows.find((x) => x.pid === pick);
  const net = r.deposit - r.withdraw;

  const kpis: { label: Txt; value: string; cls?: string; note: ReactNode }[] = [
    {
      label: { en: "Portfolio value", id: "Nilai Portofolio" },
      value: money(r.value),
      note: r.ofNetWorth == null ? <span className="text-umber">—</span> : <><b className="font-medium text-olive">↑ {shareFmt.format(r.ofNetWorth)}</b> {L({ en: "of net worth", id: "dari kekayaan bersih" })}</>,
    },
    {
      label: { en: "Capital invested", id: "Modal Disetor" },
      value: money(r.capital),
      note: L({ en: "{n} holdings · avg {x}", id: "{n} pos · rata-rata {x}" }).replace("{n}", String(r.rows.length)).replace("{x}", money(r.capital / r.rows.length)),
    },
    {
      label: { en: "Total return", id: "Total Hasil" },
      value: signed(r.gain),
      note: r.gainPct == null ? "—" : <><b className={`font-medium ${tone(r.gain)}`}><Arrow n={r.gain} /> {pctFmt.format(r.gainPct)}</b> {L({ en: "gain", id: "hasil" })}</>,
    },
    {
      label: { en: "This month's P/L", id: "Untung/Rugi Bulan Ini" },
      value: signed(r.monthGain),
      note: r.monthGainPct == null ? "—" : <><b className={`font-medium ${tone(r.monthGain)}`}><Arrow n={r.monthGain} /> {pctFmt.format(r.monthGainPct)}</b> {L({ en: "this month", id: "bulan ini" })}</>,
    },
    {
      label: { en: "Net deposits", id: "Setoran Bersih" },
      value: signed(net),
      note: L({ en: "in {a} · out {b}", id: "setor {a} · cair {b}" }).replace("{a}", money(r.deposit)).replace("{b}", money(r.withdraw)),
    },
  ];

  // grafik: seluruh portofolio atau satu pos
  const hist = sel ? sel.history : r.history;
  const now = hist.at(-1);
  const startOfMonth = now ? now.value - now.gain - now.flow : 0;
  const head = { value: sel ? sel.value : r.value, mGain: now?.gain ?? 0, mPct: now && startOfMonth > 0 ? now.gain / startOfMonth : null };

  return (
    <div>
      {/* RINGKAS: KPI = satu panel berisi 5 sel bersekat (bukan 5 kartu); judul bagian H2 dihapus, jarak antarblok gap-4 */}
      {/* sekat antarsel = celah 1px di atas latar fog (rapi di 2, 3, atau 5 kolom) */}
      <div className={`${card} grid grid-cols-2 gap-px bg-fog sm:grid-cols-3 xl:grid-cols-5`}>
        {kpis.map((k, i) => (
          <div key={k.label.en} className={`flex min-w-0 flex-col gap-0.5 bg-paper px-4 py-3 ${i === kpis.length - 1 ? "col-span-2 xl:col-span-1" : ""}`}>
            <p className="truncate text-[11px] font-semibold text-umber">{L(k.label)}</p>
            <p className="truncate text-xl font-bold tabular-nums" title={k.value}><Roll>{k.value}</Roll></p>
            <p className="truncate text-[11px] text-umber">{k.note}</p>
          </div>
        ))}
      </div>

      {/* grafik + aktivitas */}
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <figure className={`${card} p-4`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brass text-[11px] font-bold text-on-brass">{sel ? initials(sel.name) : <TrendGlyph />}</span>
              <div className="min-w-0">
                <select
                  value={pick}
                  onChange={(e) => setPick(e.target.value)}
                  aria-label={L({ en: "Show", id: "Tampilkan" })}
                  className="-ml-1 max-w-full cursor-pointer truncate rounded bg-transparent px-1 text-base font-bold hover:bg-hover"
                >
                  <option value="">{L({ en: "Whole portfolio", id: "Seluruh portofolio" })}</option>
                  {r.rows.map((x) => <option key={x.pid} value={x.pid}>{x.name || "—"}</option>)}
                </select>
                <p className="truncate text-xs text-umber">{sel ? sel.sub || L({ en: "Holding", id: "Pos investasi" }) : L({ en: "{n} holdings", id: "{n} pos" }).replace("{n}", String(r.rows.length))}</p>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs text-umber">{sel ? L({ en: "Type", id: "Jenis" }) : L({ en: "Largest type", id: "Jenis terbesar" })}</p>
              <p className="text-sm font-semibold">{(sel ? sel.category : r.allocation[0]?.category) || "—"}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-2xl font-bold leading-tight tabular-nums"><Roll>{money(head.value)}</Roll></p>
            <p className={`text-xs ${tone(head.mGain)}`}>
              <Arrow n={head.mGain} /> {head.mPct == null ? "" : `${pctFmt.format(head.mPct)} `}({signed(head.mGain)}) {L({ en: "this month", id: "bulan ini" })}
            </p>
          </div>
          <ValueChart points={hist} money={money} monthLabel={monthLabel} />
        </figure>

        <Activity r={r} pick={sel} money={money} monthLabel={monthLabel} dateLabel={dateLabel} posName={posName} onAll={onAll} />
      </div>

      {/* bawah: alokasi · kinerja · pos teratas */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Allocation r={r} money={money} />
        <Performance r={r} money={money} monthLabel={monthLabel} />
        <TopHoldings r={r} money={money} monthLabel={monthLabel} />
      </div>
    </div>
  );
}

const TrendGlyph = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 17l6-6 4 4 8-8" />
    <path d="M15 7h6v6" />
  </svg>
);

function CardHead({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-3">
      <p className="text-sm font-semibold text-ink">{title}</p>
      {right}
    </div>
  );
}

/** Grafik area nilai (+ garis putus-putus modal) dengan pilihan rentang di bawahnya. */
function ValueChart({ points, money, monthLabel }: { points: InvestPoint[]; money: (n: number) => string; monthLabel: (ym: string) => string }) {
  const { L, compact } = useL();
  const gid = useId().replace(/:/g, "");
  const [range, setRange] = useState<Range>(12);
  // titik = akhir bulan; 1B = akhir bulan lalu → akhir bulan ini (2 titik), supaya perubahan sebulan tetap tergambar
  const pts = range ? points.slice(-(range === 1 ? 2 : range)) : points;
  const W = 640, H = 180, PAD_L = 8, PAD_R = 8, PAD_T = 12, PAD_B = 24;
  const all = pts.flatMap((x) => [x.value, x.capital]);
  const top = Math.max(...all, 0);
  const bot = Math.min(...all, top);
  const span = top - bot || Math.abs(top) || 1;
  const hi = top + span * 0.15;
  const lo = Math.max(0, bot - span * 0.25);
  const xOf = (i: number) => PAD_L + ((W - PAD_L - PAD_R) * i) / Math.max(1, pts.length - 1);
  const yOf = (v: number) => PAD_T + (H - PAD_T - PAD_B) * ((hi - v) / (hi - lo || 1));
  const line = (k: "value" | "capital") => pts.map((x, i) => `${i ? "L" : "M"}${xOf(i).toFixed(1)} ${yOf(x[k]).toFixed(1)}`).join("");
  const up = pts.length < 2 || pts.at(-1)!.value >= pts[0].value;
  const step = Math.max(1, Math.ceil(pts.length / 6));
  const ranges: [Range, Txt][] = [[1, { en: "1M", id: "1B" }], [3, { en: "3M", id: "3B" }], [6, { en: "6M", id: "6B" }], [12, { en: "1Y", id: "1T" }], [0, { en: "All", id: "Semua" }]];

  return (
    <div className="mt-3">
      {pts.length < 2 ? (
        <p className="flex aspect-[640/180] items-center justify-center bg-fog/30 px-4 text-center text-sm text-umber">
          {L({ en: "The chart appears after two months of records.", id: "Grafik muncul setelah ada catatan dua bulan." })}
        </p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className={`block h-auto w-full ${up ? "text-olive" : "text-red-800"}`} role="img" aria-label={L({ en: "Value per month", id: "Nilai per bulan" })}>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity={0.18} />
              <stop offset="1" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1={PAD_L} x2={W - PAD_R} y1={PAD_T + (H - PAD_T - PAD_B) * f} y2={PAD_T + (H - PAD_T - PAD_B) * f} stroke="currentColor" className="text-fog" strokeDasharray="2 4" />
          ))}
          <path d={`${line("value")}L${xOf(pts.length - 1)} ${H - PAD_B}L${xOf(0)} ${H - PAD_B}Z`} fill={`url(#${gid})`} />
          <path d={line("capital")} fill="none" stroke="currentColor" className="text-umber" strokeOpacity={0.7} strokeWidth={1.25} strokeDasharray="5 5" />
          <path d={line("value")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {pts.map((x, i) => (
            <g key={x.ym}>
              <circle cx={xOf(i)} cy={yOf(x.value)} r={9} fill="transparent">
                <title>{`${monthLabel(x.ym)} — ${L({ en: "value", id: "nilai" })} ${money(x.value)} · ${L({ en: "capital", id: "modal" })} ${money(x.capital)}`}</title>
              </circle>
              {i % step === (pts.length - 1) % step && (
                <text x={xOf(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} fontSize={11} className="fill-umber">{monthLabel(x.ym)}</text>
              )}
            </g>
          ))}
          <circle cx={xOf(pts.length - 1)} cy={yOf(pts.at(-1)!.value)} r={3.5} fill="currentColor" />
          <text x={W - PAD_R} y={PAD_T + 2} textAnchor="end" fontSize={10} className="fill-umber">{compact.format(hi)}</text>
        </svg>
      )}
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="flex items-center gap-3 text-[11px] text-umber">
          <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 bg-current text-ink" />{L({ en: "Value", id: "Nilai" })}</span>
          <span className="flex items-center gap-1"><span className="inline-block w-4 border-t border-dashed border-umber" />{L({ en: "Capital", id: "Modal" })}</span>
        </p>
        <div role="group" aria-label={L({ en: "Range", id: "Rentang" })} className="flex gap-1">
          {ranges.map(([k, lab]) => (
            <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)} className={`rounded px-3 py-1 text-[13px] transition-colors duration-150 ${range === k ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}>
              {range === k && <TabMark group="invest-range" />}
              {L(lab)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Kartu kanan: setor & cair (dari transaksi) / perubahan nilai (penyesuaian saldo per bulan). */
function Activity({ r, pick, money, monthLabel, dateLabel, posName, onAll }: { r: InvestReport; pick?: InvestRow; money: (n: number) => string; monthLabel: (ym: string) => string; dateLabel: (iso: string) => string; posName: (pid: string) => string; onAll: () => void }) {
  const { L, pctFmt } = useL();
  const [tab, setTab] = useState<"moves" | "value">("moves");
  const rows = pick ? [pick] : r.rows;
  const moves = r.moves.filter((m) => !pick || m.pid === pick.pid).slice(0, 30);
  const changes = rows
    .flatMap((x) => x.history.map((h, i) => ({ x, h, base: i ? x.history[i - 1].value : 0 })))
    .filter((c) => c.h.gain !== 0)
    .sort((a, b) => b.h.ym.localeCompare(a.h.ym))
    .slice(0, 30);
  const item = "py-2";

  return (
    <div className={`${card} flex min-h-0 flex-col p-4 lg:max-h-[26rem]`}>
      <CardHead
        title={L({ en: "Activity", id: "Aktivitas" })}
        right={<button type="button" onClick={onAll} className="text-xs text-link hover:underline">{L({ en: "All holdings", id: "Semua pos" })} →</button>}
      />
      <div role="tablist" className="mb-1 grid grid-cols-2 border-b border-fog">
        {([["moves", { en: "Deposits & withdrawals", id: "Setor & Cair" }], ["value", { en: "Value changes", id: "Perubahan Nilai" }]] as const).map(([k, lab]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 pb-2 pt-1 text-[13px] ${tab === k ? "relative border-transparent font-semibold text-ink" : "border-transparent text-umber hover:text-ink"}`}>
            {tab === k && <TabMark group="invest-activity" line />}
            {L(lab)}
          </button>
        ))}
      </div>
      <ul className="flex min-h-0 flex-1 flex-col divide-y divide-fog/70 overflow-y-auto">
        {tab === "moves" &&
          (moves.length ? moves.map((m) => (
            <li key={m.id} className={item}>
              <p className="text-[13px] leading-snug">
                {(m.dir === "in" ? L({ en: "Deposit to {x}", id: "Setor ke {x}" }) : L({ en: "Withdrawal from {x}", id: "Cair dari {x}" })).replace("{x}", posName(m.pid))}
                <b className={`float-right ml-2 font-semibold tabular-nums ${m.dir === "in" ? "text-olive" : "text-red-800"}`}>{m.dir === "in" ? "+" : "−"}{money(m.amount)}</b>
              </p>
              <p className="mt-1 text-[11px] text-umber">
                <span className={m.dir === "in" ? "text-olive" : "text-red-800"}>●</span> {m.dir === "in" ? L({ en: "Deposit", id: "Setor" }) : L({ en: "Withdrawal", id: "Cair" })} · {dateLabel(m.date)}
                {m.other && ` · ${(m.dir === "in" ? L({ en: "from {x}", id: "dari {x}" }) : L({ en: "to {x}", id: "ke {x}" })).replace("{x}", posName(m.other))}`}
              </p>
            </li>
          )) : <Nothing text={L({ en: "No transfers into or out of investments yet.", id: "Belum ada transfer masuk/keluar pos investasi." })} />)}
        {tab === "value" &&
          (changes.length ? changes.map(({ x, h, base }) => (
            <li key={`${x.pid}-${h.ym}`} className={item}>
              <p className="text-[13px] leading-snug">
                {(h.gain > 0 ? L({ en: "{x} rose in value", id: "Nilai {x} naik" }) : L({ en: "{x} fell in value", id: "Nilai {x} turun" })).replace("{x}", x.name || "—")}
                <b className={`float-right ml-2 font-semibold tabular-nums ${tone(h.gain)}`}>{h.gain > 0 ? "+" : "−"}{money(Math.abs(h.gain))}</b>
              </p>
              <p className="mt-1 text-[11px] text-umber">
                <span className={tone(h.gain)}>●</span> {h.gain > 0 ? L({ en: "Gain", id: "Untung" }) : L({ en: "Loss", id: "Rugi" })} · {monthLabel(h.ym)}
                {base > 0 && ` · ${pctFmt.format(h.gain / base)}`}
              </p>
            </li>
          )) : <Nothing text={L({ en: "No value changes yet. Type a new month-end balance on the Wealth page to record one.", id: "Belum ada perubahan nilai. Ketik saldo akhir bulan yang baru di Sistem Kekayaan untuk mencatatnya." })} />)}
      </ul>
    </div>
  );
}

const Nothing = ({ text }: { text: string }) => <li className="mt-2 bg-chrome px-4 py-6 text-center text-xs leading-relaxed text-umber">{text}</li>;

function Allocation({ r, money }: { r: InvestReport; money: (n: number) => string }) {
  const { L, shareFmt } = useL();
  const months = r.history.slice(-12);
  const avg = months.length ? months.reduce((s, x) => s + x.gain, 0) / months.length : 0;
  const upMonths = months.filter((x) => x.gain > 0).length;
  const stats: [Txt, string][] = [
    [{ en: "Largest holding", id: "Pos terbesar" }, shareFmt.format(r.rows[0]?.share ?? 0)],
    [{ en: "Avg return/mo", id: "Hasil rata²/bln" }, `${avg < 0 ? "−" : ""}${money(Math.abs(avg))}`],
    [{ en: "Up months", id: "Bulan untung" }, `${upMonths}/${months.length}`],
  ];
  return (
    <div className={`${card} flex flex-col p-3.5`}>
      <CardHead title={L({ en: "Allocation by Type", id: "Alokasi per Jenis" })} right={<Badge>{L({ en: "{n} types", id: "{n} jenis" }).replace("{n}", String(r.allocation.length))}</Badge>} />
      <ul className="flex flex-col gap-2">
        {r.allocation.slice(0, 5).map((s, i) => (
          <li key={s.category || "-"} className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3 text-[13px]">
            <span className="truncate" title={money(s.value)}>{s.category || <span className="text-umber">{L({ en: "Uncategorised", id: "Tanpa jenis" })}</span>}</span>
            <span className="h-1 overflow-hidden rounded-full bg-fog"><span className="block h-full rounded-full" style={{ width: `${s.share * 100}%`, background: seriesColor(i) }} /></span>
            <span className="text-right tabular-nums text-umber">{shareFmt.format(s.share)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto grid grid-cols-3 gap-2 pt-3">
        {stats.map(([k, v]) => (
          <div key={k.en} className={inner}>
            <p className="truncate text-[11px] text-umber">{L(k)}</p>
            <p className="mt-0.5 truncate text-sm font-bold tabular-nums" title={v}>{v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Performance({ r, money, monthLabel }: { r: InvestReport; money: (n: number) => string; monthLabel: (ym: string) => string }) {
  const { L, pctFmt, compact } = useL();
  const last = r.history.slice(-4);
  return (
    <div className={`${card} p-3.5`}>
      <CardHead title={L({ en: "Monthly Performance", id: "Kinerja Bulanan" })} right={<Badge>{L({ en: "Last 4 months", id: "4 bulan terakhir" })}</Badge>} />
      {last.length ? (
        <div className="grid grid-cols-2 gap-2">
          {last.map((x) => {
            const start = x.value - x.gain - x.flow;
            return (
              <div key={x.ym} className={inner}>
                <p className="text-[11px] text-umber">{monthLabel(x.ym)}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums" title={money(x.value)}>{compact.format(x.value)}</p>
                <p className="mt-1 text-[11px] text-umber">
                  <b className={`font-medium ${tone(x.gain)}`}><Arrow n={x.gain} /> {start > 0 ? pctFmt.format(x.gain / start) : `${x.gain < 0 ? "−" : ""}${compact.format(Math.abs(x.gain))}`}</b> {L({ en: "value change", id: "perubahan nilai" })}
                </p>
              </div>
            );
          })}
        </div>
      ) : <p className="text-sm text-umber">—</p>}
    </div>
  );
}

function TopHoldings({ r, money, monthLabel }: { r: InvestReport; money: (n: number) => string; monthLabel: (ym: string) => string }) {
  const { L, pctFmt } = useL();
  return (
    <div className={`${card} p-3.5`}>
      <CardHead title={L({ en: "Top Holdings", id: "Pos Teratas" })} />
      <ul className="divide-y divide-fog">
        {r.rows.slice(0, 4).map((x) => (
          <li key={x.pid} className="flex items-start justify-between gap-3 py-2 first:pt-0">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium">{x.name || "—"}</p>
              <p className="text-[11px] text-umber">{L({ en: "since {m}", id: "sejak {m}" }).replace("{m}", monthLabel(x.since))}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[13px] font-semibold tabular-nums">{money(x.value)}</p>
              <span className={`mt-0.5 inline-block rounded-md px-1.5 py-px text-[11px] font-semibold ${x.gain >= 0 ? "bg-olive/10 text-olive" : "bg-red-800/10 text-red-800"}`}>
                {x.gain >= 0 ? L({ en: "Gain", id: "Untung" }) : L({ en: "Loss", id: "Rugi" })}{x.gainPct != null && ` ${pctFmt.format(x.gainPct)}`}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ─────────────────────────── PORTOFOLIO ─────────────────────────── */

type SortKey = "name" | "category" | "capital" | "value" | "gain" | "month" | "share";

function Holdings({ report: r, money, monthLabel, dateLabel, posName, onOpenWealth }: Props) {
  const { L, pctFmt, shareFmt } = useL();
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n))}`;
  const td = "px-3 py-2.5";
  const [focus, setFocus] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<{ k: SortKey; desc: boolean }>({ k: "value", desc: true });
  const [cat, setCat] = useState<string>("");
  const [q, setQ] = useState("");

  // warna tetap mengikuti urutan nilai (sama dengan grafik), tidak ikut berubah saat tabel diurutkan/disaring
  const colorOf = new Map(r.rows.map((x, i) => [x.pid, seriesColor(i)]));
  const cats = [...new Set(r.rows.map((x) => x.category || "—"))];
  const toggleHidden = (pid: string) => setHidden((h) => { const n = new Set(h); n.has(pid) ? n.delete(pid) : n.add(pid); return n; });
  const val = (x: InvestRow, k: SortKey): number | string =>
    k === "name" ? `${x.name} ${x.sub}`.toLowerCase() : k === "category" ? (x.category || "").toLowerCase() : k === "capital" ? x.capital : k === "value" ? x.value : k === "gain" ? x.gain : k === "month" ? x.monthGain : x.share;
  const needle = q.trim().toLowerCase();
  const rows = r.rows
    .filter((x) => (!cat || (x.category || "—") === cat) && (!needle || `${x.name} ${x.sub} ${x.category}`.toLowerCase().includes(needle)))
    .sort((a, b) => {
      const va = val(a, sort.k), vb = val(b, sort.k);
      const c = typeof va === "string" ? va.localeCompare(vb as string) : va - (vb as number);
      return sort.desc ? -c : c;
    });
  const filtered = rows.length !== r.rows.length;
  const sum = (f: (x: InvestRow) => number) => rows.reduce((s, x) => s + f(x), 0);
  const tot = { capital: sum((x) => x.capital), value: sum((x) => x.value), gain: sum((x) => x.gain), month: sum((x) => x.monthGain), share: sum((x) => x.share) };

  const Th = ({ k, children, right }: { k: SortKey; children: ReactNode; right?: boolean }) => {
    const on = sort.k === k;
    return (
      <th className={`px-3 py-2 font-semibold ${right ? "text-right" : ""}`} aria-sort={on ? (sort.desc ? "descending" : "ascending") : "none"}>
        <button type="button" onClick={() => setSort(on ? { k, desc: !sort.desc } : { k, desc: k !== "name" && k !== "category" })} className={`inline-flex items-center gap-1 hover:text-ink ${on ? "text-ink" : ""}`}>
          {children}
          <span aria-hidden className={`text-[10px] ${on ? "" : "opacity-0"}`}><LineIcon name={on && !sort.desc ? "up" : "down"} /></span>
        </button>
      </th>
    );
  };

  return (
    <>
    <H2 first>{L({ en: "Portfolio", id: "Daftar Portofolio" })}</H2>
    <HoldingsChart r={r} money={money} monthLabel={monthLabel} focus={focus} setFocus={setFocus} hidden={hidden} toggleHidden={toggleHidden} />

    <div className="mt-4 flex flex-wrap items-center gap-2">
      <input
        type="search" value={q} onChange={(e) => setQ(e.target.value)}
        placeholder={L({ en: "Search holdings…", id: "Cari pos…" })}
        className="h-8 w-52 border border-fog bg-paper px-2.5 text-sm outline-none placeholder:text-umber focus:border-brass"
      />
      {cats.length > 1 && (
        <div role="group" aria-label={L({ en: "Type", id: "Jenis" })} className="flex flex-wrap gap-1">
          {["", ...cats].map((c) => (
            <button key={c || "all"} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={`rounded px-2.5 py-1 text-[13px] transition-colors duration-150 ${cat === c ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}>
              {cat === c && <TabMark group="invest-cat" />}
              {c || L({ en: "All types", id: "Semua jenis" })}
            </button>
          ))}
        </div>
      )}
      <span className="ml-auto text-xs text-umber">{L({ en: "Click a row for details", id: "Klik baris untuk rincian" })}</span>
    </div>

    <div className={`${card} mt-2 overflow-x-auto`}>
      <table className="w-full min-w-[48rem] text-sm">
        <thead>
          <tr className="border-b-2 border-fog text-left text-xs text-umber">
            <Th k="name">{L({ en: "Holding", id: "Pos" })}</Th>
            <Th k="category">{L({ en: "Type", id: "Jenis" })}</Th>
            <Th k="capital" right>{L({ en: "Capital", id: "Modal" })}</Th>
            <Th k="value" right>{L({ en: "Value", id: "Nilai" })}</Th>
            <Th k="gain" right>{L({ en: "Gain / loss", id: "Untung / rugi" })}</Th>
            <Th k="month" right>{L({ en: "This month", id: "Bulan ini" })}</Th>
            <Th k="share" right>{L({ en: "Share", id: "Porsi" })}</Th>
          </tr>
        </thead>
        <tbody>
          {!rows.length && (
            <tr><td colSpan={7} className="px-3 py-6 text-center text-umber">{L({ en: "No holding matches.", id: "Tidak ada pos yang cocok." })}</td></tr>
          )}
          {rows.map((x) => {
            const isOpen = open === x.pid;
            const off = hidden.has(x.pid);
            return (
              <Fragment key={x.pid}>
                <tr
                  onClick={(e) => unfoldRows(e.currentTarget, () => setOpen(isOpen ? null : x.pid))}
                  onMouseEnter={() => setFocus(x.pid)} onMouseLeave={() => setFocus(null)}
                  className={`cursor-pointer border-b border-fog/70 hover:bg-hover ${focus === x.pid || isOpen ? "bg-hover" : ""}`}
                >
                  <td className={td}>
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleHidden(x.pid); }}
                        title={off ? L({ en: "Show on chart", id: "Tampilkan di grafik" }) : L({ en: "Hide from chart", id: "Sembunyikan dari grafik" })}
                        aria-pressed={!off}
                        className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-sm border-2"
                        style={{ borderColor: colorOf.get(x.pid), background: off ? "transparent" : colorOf.get(x.pid) }}
                      />
                      <div className="min-w-0">
                        <p className="font-medium">
                          <Caret open={isOpen} className="mr-1 w-3 text-umber" />
                          <button type="button" aria-expanded={isOpen} className="text-left hover:underline" onClick={(e) => { e.stopPropagation(); unfoldRows(e.currentTarget, () => setOpen(isOpen ? null : x.pid)); }}>{x.name || "—"}</button>
                          {x.sub && <span className="font-normal text-umber"> · {x.sub}</span>}
                        </p>
                        <p className="pl-4 text-[11px] text-umber">{L({ en: "since {m}", id: "sejak {m}" }).replace("{m}", monthLabel(x.since))}</p>
                      </div>
                    </div>
                  </td>
                  <td className={`${td} text-umber`}>{x.category || "—"}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(x.capital)}</td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{money(x.value)}</td>
                  <td className={`${td} text-right tabular-nums ${tone(x.gain)}`}>
                    {signed(x.gain)}
                    {x.gainPct != null && <span className="block text-xs">{pctFmt.format(x.gainPct)}</span>}
                  </td>
                  <td className={`${td} text-right tabular-nums`}>
                    <span className={tone(x.monthGain)}>{x.monthGain ? signed(x.monthGain) : "—"}</span>
                    {x.monthFlow !== 0 && (
                      <span className="block text-xs text-umber">
                        {(x.monthFlow > 0 ? L({ en: "deposit {x}", id: "setor {x}" }) : L({ en: "withdrew {x}", id: "cair {x}" })).replace("{x}", money(Math.abs(x.monthFlow)))}
                      </span>
                    )}
                  </td>
                  <td className={`${td} text-right tabular-nums text-umber`}>
                    {shareFmt.format(x.share)}
                    <span className="mt-1 ml-auto block h-1 w-16 overflow-hidden rounded-full bg-fog"><span className="block h-full rounded-full" style={{ width: `${x.share * 100}%`, background: colorOf.get(x.pid) }} /></span>
                  </td>
                </tr>
                {isOpen && (
                  <tr data-child className="border-b border-fog/70 bg-fog/10">
                    <td colSpan={7} className="p-0">
                      <HoldingDetail x={x} r={r} money={money} monthLabel={monthLabel} dateLabel={dateLabel} posName={posName} onOpenWealth={onOpenWealth} onClose={() => setOpen(null)} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-fog font-bold">
            <td className={td} colSpan={2}>
              {filtered ? L({ en: "Total ({n} of {m})", id: "Total ({n} dari {m})" }).replace("{n}", String(rows.length)).replace("{m}", String(r.rows.length)) : L({ en: "Total", id: "Total" })}
            </td>
            <td className={`${td} text-right tabular-nums`}>{money(tot.capital)}</td>
            <td className={`${td} text-right tabular-nums`}>{money(tot.value)}</td>
            <td className={`${td} text-right tabular-nums ${tone(tot.gain)}`}>
              {signed(tot.gain)}
              {tot.capital > 0 && <span className="block text-xs font-normal">{pctFmt.format(tot.gain / tot.capital)}</span>}
            </td>
            <td className={`${td} text-right tabular-nums ${tone(tot.month)}`}>{tot.month ? signed(tot.month) : "—"}</td>
            <td className={`${td} text-right tabular-nums`}>{shareFmt.format(tot.share)}</td>
          </tr>
        </tfoot>
      </table>
      <div className="grid gap-4 border-t border-fog bg-chrome p-5 [grid-template-columns:repeat(auto-fit,minmax(16rem,1fr))]">
        {HOW.map((h) => (
          <div key={h.t.en}>
            <p className="text-[13px] font-bold">{L(h.t)}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-umber">{L(h.d)}</p>
          </div>
        ))}
      </div>
    </div>
    </>
  );
}

/** Rincian satu pos (baris tabel dibuka): riwayat per bulan + setoran/pencairan dari transaksi. */
function HoldingDetail({ x, r, money, monthLabel, dateLabel, posName, onOpenWealth, onClose }: { x: InvestRow; r: InvestReport; money: (n: number) => string; monthLabel: (ym: string) => string; dateLabel: (iso: string) => string; posName: (pid: string) => string; onOpenWealth: () => void; onClose: () => void }) {
  const { L, pctFmt } = useL();
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n))}`;
  const hist = [...x.history].reverse().slice(0, 12);
  const moves = r.moves.filter((m) => m.pid === x.pid).slice(0, 12);
  const deposits = r.moves.filter((m) => m.pid === x.pid).reduce((s, m) => s + (m.dir === "in" ? m.amount : -m.amount), 0);
  const best = x.history.slice(1).reduce<InvestPoint | null>((b, h) => (!b || h.gain > b.gain ? h : b), null);
  const worst = x.history.slice(1).reduce<InvestPoint | null>((b, h) => (!b || h.gain < b.gain ? h : b), null);
  const c = "px-2 py-1.5";
  const title = "mb-1.5 text-xs font-semibold text-umber";
  const stats: [Txt, ReactNode][] = [
    [{ en: "Months held", id: "Lama dipegang" }, L({ en: "{n} months", id: "{n} bulan" }).replace("{n}", String(x.history.length))],
    [{ en: "Net deposits", id: "Setoran bersih" }, signed(deposits)],
    [{ en: "Best month", id: "Bulan terbaik" }, best && best.gain > 0 ? <span className="text-olive">{signed(best.gain)} · {monthLabel(best.ym)}</span> : "—"],
    [{ en: "Worst month", id: "Bulan terburuk" }, worst && worst.gain < 0 ? <span className="text-red-800">{signed(worst.gain)} · {monthLabel(worst.ym)}</span> : "—"],
  ];

  // dua kolom sama lebar; semua isi memakai tabel global supaya garis, kepala & tinggi baris seragam
  return (
    <div className="cursor-default px-3 py-3.5" onClick={(e) => e.stopPropagation()}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div>
          <p className={title}>{L({ en: "Month by month", id: "Riwayat per bulan" })}</p>
          <table className="w-full text-[13px] tabular-nums">
            <thead>
              <tr className="text-left text-xs">
                <th className={c}>{L({ en: "Month", id: "Bulan" })}</th>
                <th className={`${c} text-right`}>{L({ en: "Deposit / withdraw", id: "Setor / cair" })}</th>
                <th className={`${c} text-right`}>{L({ en: "Gain / loss", id: "Untung / rugi" })}</th>
                <th className={`${c} text-right`}>{L({ en: "Value", id: "Nilai" })}</th>
              </tr>
            </thead>
            <tbody>
              {hist.map((h, i) => {
                const prev = hist[i + 1]?.value;
                return (
                  <tr key={h.ym}>
                    <td className={c}>{monthLabel(h.ym)}</td>
                    <td className={`${c} text-right text-umber`}>{h.flow ? signed(h.flow) : "—"}</td>
                    <td className={`${c} text-right ${tone(h.gain)}`}>
                      {h.gain ? signed(h.gain) : "—"}
                      {h.gain !== 0 && prev ? <span className="ml-1 text-[11px]">({pctFmt.format(h.gain / prev)})</span> : null}
                    </td>
                    <td className={`${c} text-right font-medium`}>{money(h.value)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-4">
          <div>
            <p className={title}>{L({ en: "Summary", id: "Ringkasan" })}</p>
            <table className="w-full table-fixed text-[13px] tabular-nums">
              <tbody>
                {[stats.slice(0, 2), stats.slice(2)].map((pair, i) => (
                  <tr key={i}>
                    {pair.map(([k, v]) => (
                      <td key={k.en} className={c}>
                        <span className="block text-[11px] text-umber">{L(k)}</span>
                        <span className="block truncate font-semibold">{v}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <p className={title}>{L({ en: "Deposits & withdrawals", id: "Setoran & pencairan" })}</p>
            <table className="w-full text-[13px] tabular-nums">
              <thead>
                <tr className="text-left text-xs">
                  <th className={`${c} w-24`}>{L({ en: "Date", id: "Tanggal" })}</th>
                  <th className={c}>{L({ en: "Note", id: "Keterangan" })}</th>
                  <th className={`${c} text-right`}>{L({ en: "Amount", id: "Jumlah" })}</th>
                </tr>
              </thead>
              <tbody>
                {!moves.length && (
                  <tr><td colSpan={3} className={`${c} text-center text-umber`}>{L({ en: "No transfer into or out of this holding yet.", id: "Belum ada transfer masuk/keluar pos ini." })}</td></tr>
                )}
                {moves.map((m) => (
                  <tr key={m.id}>
                    <td className={`${c} whitespace-nowrap text-umber`}>{dateLabel(m.date)}</td>
                    <td className={`${c} max-w-0 truncate`}>
                      {m.note || (m.dir === "in" ? L({ en: "Deposit", id: "Setor" }) : L({ en: "Withdraw", id: "Cair" }))}
                      {m.other && <span className="text-umber"> · {m.dir === "in" ? L({ en: "from", id: "dari" }) : L({ en: "to", id: "ke" })} {posName(m.other)}</span>}
                    </td>
                    <td className={`${c} whitespace-nowrap text-right ${m.dir === "in" ? "text-olive" : "text-red-800"}`}>{m.dir === "in" ? "+" : "−"}{money(m.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="mt-3.5 flex justify-end gap-2 border-t border-fog pt-3">
        <button type="button" onClick={onClose} className="rounded px-3 py-1.5 text-[13px] text-umber hover:bg-hover hover:text-ink">
          {L({ en: "Close", id: "Tutup" })}
        </button>
        <button type="button" onClick={onOpenWealth} className="rounded bg-brass px-3 py-1.5 text-[13px] font-semibold text-on-brass hover:opacity-90">
          {L({ en: "Update balance in Wealth", id: "Perbarui saldo di Sistem Kekayaan" })}
        </button>
      </div>
    </div>
  );
}

/**
 * Grafik garis nilai akhir bulan per pos — satu garis per pos, warnanya = kotak warna di tabel (seriesColor(urutan baris)).
 * Arahkan kursor ke baris tabel / garis untuk menyorot satu pos; arahkan ke grafik untuk melihat nilai semua pos di bulan itu.
 */
function HoldingsChart({ r, money, monthLabel, focus, setFocus, hidden, toggleHidden }: { r: InvestReport; money: (n: number) => string; monthLabel: (ym: string) => string; focus: string | null; setFocus: (pid: string | null) => void; hidden: Set<string>; toggleHidden: (pid: string) => void }) {
  const { L, compact } = useL();
  const [range, setRange] = useState<Range>(12);
  const [hover, setHover] = useState<number | null>(null);
  const all = r.history.map((h) => h.ym);
  const months = range ? all.slice(-(range === 1 ? 2 : range)) : all;
  const legend = r.rows.map((x, i) => {
    const by = new Map(x.history.map((h) => [h.ym, h.value]));
    return { x, color: seriesColor(i), vals: months.map((m) => by.get(m) ?? null) };
  });
  const series = legend.filter((s) => !hidden.has(s.x.pid));
  const nums = series.flatMap((s) => s.vals.filter((v): v is number => v != null));
  const W = 640, H = 220, PAD_L = 8, PAD_R = 8, PAD_T = 14, PAD_B = 24;
  const max = Math.max(0, ...nums);
  const min = Math.min(0, ...nums);
  const hi = max + (max - min || 1) * 0.1;
  const lo = min < 0 ? min - (max - min) * 0.1 : 0;
  const xOf = (i: number) => PAD_L + ((W - PAD_L - PAD_R) * i) / Math.max(1, months.length - 1);
  const yOf = (v: number) => PAD_T + (H - PAD_T - PAD_B) * ((hi - v) / (hi - lo || 1));
  const path = (vals: (number | null)[]) => {
    let d = "", pen = false;
    vals.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const step = Math.max(1, Math.ceil(months.length / 6));
  const ranges: [Range, Txt][] = [[1, { en: "1M", id: "1B" }], [3, { en: "3M", id: "3B" }], [6, { en: "6M", id: "6B" }], [12, { en: "1Y", id: "1T" }], [0, { en: "All", id: "Semua" }]];
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * W;
    const i = Math.round(((x - PAD_L) / (W - PAD_L - PAD_R)) * (months.length - 1));
    setHover(Math.max(0, Math.min(months.length - 1, i)));
  };
  const tip = hover == null ? null : series.filter((s) => s.vals[hover] != null).sort((a, b) => b.vals[hover]! - a.vals[hover]!);

  return (
    <div className={`${card} p-3.5`}>
      <CardHead
        title={L({ en: "Value per holding", id: "Nilai per pos" })}
        right={
          <div role="group" aria-label={L({ en: "Range", id: "Rentang" })} className="flex gap-1">
            {ranges.map(([k, lab]) => (
              <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)} className={`rounded px-2.5 py-0.5 text-[13px] transition-colors duration-150 ${range === k ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}>
                {range === k && <TabMark group="invest-range" />}
                {L(lab)}
              </button>
            ))}
          </div>
        }
      />
      {months.length < 2 ? (
        <p className="flex aspect-[640/220] items-center justify-center bg-fog/30 px-4 text-center text-sm text-umber">
          {L({ en: "The chart appears after two months of records.", id: "Grafik muncul setelah ada catatan dua bulan." })}
        </p>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-none" role="img" aria-label={L({ en: "Month-end value per holding", id: "Nilai akhir bulan per pos" })} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
            {[0, 0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1={PAD_L} x2={W - PAD_R} y1={PAD_T + (H - PAD_T - PAD_B) * f} y2={PAD_T + (H - PAD_T - PAD_B) * f} stroke="currentColor" className="text-fog" strokeDasharray="2 4" />
            ))}
            <line x1={PAD_L} x2={W - PAD_R} y1={yOf(0)} y2={yOf(0)} stroke="currentColor" className="text-fog" />
            <text x={W - PAD_R} y={PAD_T - 3} textAnchor="end" fontSize={10} className="fill-umber">{compact.format(hi)}</text>
            {hover != null && <line x1={xOf(hover)} x2={xOf(hover)} y1={PAD_T} y2={H - PAD_B} stroke="currentColor" className="text-umber" strokeOpacity={0.5} />}
            {series.map((s) => {
              const dim = focus != null && focus !== s.x.pid;
              const d = path(s.vals);
              const last = s.vals.findLastIndex((v) => v != null);
              return (
                <g key={s.x.pid} opacity={dim ? 0.18 : 1} className="transition-opacity duration-150">
                  <path d={d} fill="none" stroke="transparent" strokeWidth={12} onPointerEnter={() => setFocus(s.x.pid)} onPointerLeave={() => setFocus(null)} />
                  <path d={d} fill="none" stroke={s.color} strokeWidth={focus === s.x.pid ? 2.75 : 2} strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />
                  {s.vals.map((v, i) => v != null && (i === last || i === hover || s.vals[i - 1] == null && s.vals[i + 1] == null) && (
                    <circle key={i} cx={xOf(i)} cy={yOf(v)} r={i === hover ? 3.5 : 3} fill={s.color} pointerEvents="none" />
                  ))}
                </g>
              );
            })}
            {months.map((m, i) => i % step === (months.length - 1) % step && (
              <text key={m} x={xOf(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === months.length - 1 ? "end" : "middle"} fontSize={11} className="fill-umber">{monthLabel(m)}</text>
            ))}
          </svg>
          {tip && hover != null && (
            <div
              className="pointer-events-none absolute top-2 z-10 min-w-44 border border-fog bg-paper px-2.5 py-2 text-xs shadow-sm"
              style={xOf(hover) / W > 0.55 ? { right: `${(1 - xOf(hover) / W) * 100 + 2}%` } : { left: `${(xOf(hover) / W) * 100 + 2}%` }}
            >
              <p className="mb-1 font-semibold text-ink">{monthLabel(months[hover])}</p>
              {tip.map((s) => (
                <p key={s.x.pid} className={`flex items-center gap-2 ${focus && focus !== s.x.pid ? "opacity-40" : ""}`}>
                  <span aria-hidden className="size-2 shrink-0 rounded-sm" style={{ background: s.color }} />
                  <span className="min-w-0 flex-1 truncate text-umber">{s.x.name || "—"}</span>
                  <span className="tabular-nums text-ink">{money(s.vals[hover]!)}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {legend.map((s) => {
          const off = hidden.has(s.x.pid);
          return (
            <li key={s.x.pid}>
              <button
                type="button" aria-pressed={!off} onClick={() => toggleHidden(s.x.pid)}
                onMouseEnter={() => !off && setFocus(s.x.pid)} onMouseLeave={() => setFocus(null)}
                title={off ? L({ en: "Show on chart", id: "Tampilkan di grafik" }) : L({ en: "Hide from chart", id: "Sembunyikan dari grafik" })}
                className={`flex items-center gap-1.5 transition-opacity ${off ? "opacity-40 line-through" : focus && focus !== s.x.pid ? "opacity-40" : ""}`}
              >
                <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
                <span className="text-ink">{s.x.name || "—"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const HOW: { t: Txt; d: Txt }[] = [
  {
    t: { en: "Which holdings count", id: "Pos yang dihitung" },
    d: {
      en: "Every holding in the Investment Assets group on the Wealth page. Its Category is used as the investment type.",
      id: "Semua pos di kelompok Aset Investasi pada halaman Sistem Kekayaan. Kategori pos dipakai sebagai jenis investasi.",
    },
  },
  {
    t: { en: "Capital", id: "Modal" },
    d: {
      en: "The balance when the holding was first recorded, plus transfers into it, minus transfers out of it.",
      id: "Saldo saat pos pertama kali dicatat, ditambah transfer masuk ke pos itu, dikurangi transfer keluar darinya.",
    },
  },
  {
    t: { en: "Gain / loss", id: "Untung / rugi" },
    d: {
      en: "Value − capital. The value changes when you type a new month-end balance (e.g. the latest NAV or gold price); the difference is counted as gain or loss, not as a deposit.",
      id: "Nilai − modal. Nilai berubah saat kamu mengetik saldo akhir bulan yang baru (mis. NAB atau harga emas terbaru); selisihnya dihitung sebagai untung/rugi, bukan setoran.",
    },
  },
];
