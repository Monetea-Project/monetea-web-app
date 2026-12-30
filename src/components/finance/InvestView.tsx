import { Select } from "@/components/Picker";
import { ScrollX } from "@/components/ScrollX";
import { LineIcon } from "@/components/LineIcon";
import { Caret } from "../Fold";
import { unfoldRows } from "../../lib/unfold";
import { Roll } from "../Roll";
import { TabMark } from "../TabMark";
import { Fragment, useState, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { seriesColor } from "@/components/finance/DebtOverview";
import { InvestChart, lastOf, RangePicker, type Range } from "@/components/finance/InvestChart";
import { FundBar, FundSheet, ShariaTag, useFundText, useNavRefresh, type FundAct, type FundProps } from "@/components/finance/FundDesk";
import { isYieldAct, useDueText, YieldSheet } from "@/components/finance/YieldSheet";
import { Notes } from "@/components/finance/InfoNote";
import { MarketWatch } from "@/components/finance/MarketWatch";
import { GOLD_AUTO, autoPriced, kindOf } from "@/lib/finance-fund";
import type { Performance as Perf } from "@/lib/money-weighted";
import { LANG_HTML } from "@/lib/i18n";
import type { InvestMove, InvestPoint, InvestReport, InvestRow } from "@/lib/finance-invest";

// Tab INVESTASI (di bawah judul halaman). Tiga sub-tab:
//  · IKHTISAR     — nilai, 4 angka ringkas, grafik nilai terhadap modal (seluruh portofolio / satu pos), lalu Aktivitas,
//                   Kinerja bulanan, dan (bila posnya lebih dari satu) Alokasi per jenis + Pos teratas
//  · PORTOFOLIO   — grafik garis nilai per pos (warna = kotak warna di tabel) + tabel semua pos (HP: kartu)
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
  /** data & aksi reksadana (FundDesk.tsx) */
  fund: Omit<FundProps, "money" | "dateLabel" | "nameOf">;
};
/** nama + keterangan: beberapa pos bisa bernama sama, mis. BSI · E-mas dan BSI · Deposito */
const fullName = (x: { name: string; sub: string }) => [x.name || "—", x.sub].filter(Boolean).join(" · ");
type WithAct = { onAct: (a: FundAct) => void };

type Txt = { en: string; id: string };
type SubTab = "overview" | "holdings" | "market";

function useL() {
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  const pct = new Intl.NumberFormat(loc, { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
  return {
    lang,
    L: (v: Txt) => (lang === "id" ? v.id : v.en),
    pctFmt: { format: (n: number) => pct.format(n).replace("-", "−") }, // tanda minus yang sama dengan jumlah uang
    shareFmt: new Intl.NumberFormat(loc, { style: "percent", maximumFractionDigits: 1 }),
  };
}

/** "Hasil per tahun" bila sudah 12 bulan; sebelum itu hasil selama periodenya, tidak disetahunkan */
function usePerf() {
  const { L, pctFmt } = useL();
  return (x: Perf | null): { label: string; value: string; rate: number } | null => x && {
    label: x.annual ? L({ en: "Return per year", id: "Hasil per tahun" }) : L({ en: "Return over {n} days", id: "Hasil selama {n} hari" }).replace("{n}", String(x.days)),
    value: pctFmt.format(x.rate), rate: x.rate,
  };
}

const card = "rounded-xl border border-fog";
/** uang bertanda: +Rp / −Rp */
const signer = (money: (n: number) => string) => (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n))}`;
const tone = (n: number) => (n > 0 ? "text-olive" : n < 0 ? "text-red-800" : "");

export function InvestView(p: Props) {
  const { L } = useL();
  const [sub, setSub] = useState<SubTab>("overview");
  const r = p.report;
  const [act, setAct] = useState<FundAct | null>(null);
  const nav = useNavRefresh(p.fund);
  const desk: FundProps = { ...p.fund, money: p.money, dateLabel: p.dateLabel, nameOf: p.posName };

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

      <div key={sub} className="panel-in">
        {sub === "market" ? <MarketWatch /> : (
          <>
            <FundBar {...desk} nav={nav} onAct={setAct} />
            {!r.rows.length ? <Empty onOpenWealth={p.onOpenWealth} /> : sub === "overview" ? <Overview {...p} onAll={() => setSub("holdings")} /> : <Holdings {...p} onAct={setAct} />}
          </>
        )}
      </div>
      {act && isYieldAct(act) && <YieldSheet {...desk} act={act} onClose={() => setAct(null)} />}
      {act && !isYieldAct(act) && <FundSheet {...desk} act={act} onClose={() => setAct(null)} />}
    </section>
  );
}

function Empty({ onOpenWealth }: { onOpenWealth: () => void }) {
  const { L } = useL();
  return (
    <div className={`${card} px-6 py-12 text-center`}>
      <p className="mx-auto max-w-md text-sm text-umber">
        {L({
          en: "No investment holdings yet. Press Add to portfolio above to record a mutual fund, gold, shares, or something else such as a deposit or sukuk.",
          id: "Belum ada pos investasi. Tekan Tambah portofolio di atas untuk mencatat reksadana, emas, saham, atau yang lain seperti deposito dan sukuk.",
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
  const signed = signer(money);
  const [pick, setPick] = useState<string>(""); // "" = seluruh portofolio
  const sel: InvestRow | undefined = r.rows.find((x) => x.pid === pick);
  const flow = sel ? sel.monthFlow : r.deposit - r.withdraw;
  const now = sel ?? r;
  const start = now.value - now.monthGain - flow; // nilai awal bulan
  const share = sel ? sel.share : r.ofNetWorth;

  // total hasil = yang belum dicairkan + untung/rugi penjualan + dividen, kupon, bagi hasil
  const income = now.income, realized = sel ? sel.fund?.now.realized ?? 0 : r.realized, all = now.gain + income + realized;
  const parts = [
    income ? `${L({ en: "received", id: "diterima" })} ${signed(income)}` : "", realized ? `${L({ en: "from sales", id: "dari penjualan" })} ${signed(realized)}` : "",
  ].filter(Boolean).join(" · ");
  const month = now.monthGain + now.monthIncome;
  const perf = usePerf()(now.perf);
  const stats: { label: Txt; value: string; cls?: string; note?: string }[] = [
    { label: { en: "Capital invested", id: "Modal disetor" }, value: money(now.capital) },
    { label: { en: "Total return", id: "Total hasil" }, value: signed(all), cls: tone(all), note: parts || (now.gain && now.gainPct != null ? pctFmt.format(now.gainPct) : undefined) },
    { label: { en: "Return this month", id: "Hasil bulan ini" }, value: signed(month), cls: tone(month), note: month && start > 0 ? pctFmt.format(month / start) : undefined },
    {
      label: { en: "Net deposits this month", id: "Setoran bersih bulan ini" }, value: signed(flow),
      note: !sel && r.deposit && r.withdraw ? L({ en: "in {a} · out {b}", id: "setor {a} · cair {b}" }).replace("{a}", money(r.deposit)).replace("{b}", money(r.withdraw)) : undefined,
    },
  ];

  return (
    <div className="@container space-y-4">
      <section className={`${card} p-5 max-md:p-4`}>
        {r.rows.length > 1 ? (
          <Select value={pick} onChange={(e) => setPick(e.target.value)} aria-label={L({ en: "Show", id: "Tampilkan" })} className="-mx-2 -my-1 max-w-full rounded-lg px-2 py-1 text-sm text-umber hover:bg-hover max-md:py-2">
            <option value="">{L({ en: "Portfolio value", id: "Nilai portofolio" })}</option>
            {r.rows.map((x) => <option key={x.pid} value={x.pid}>{fullName(x)}</option>)}
          </Select>
        ) : (
          <p className="text-sm text-umber">{L({ en: "Portfolio value", id: "Nilai portofolio" })}</p>
        )}
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="font-display text-3xl font-bold tabular-nums"><Roll>{money(now.value)}</Roll></p>
          {share != null && (
            <p className="text-sm text-umber">
              {(sel ? L({ en: "{x} of the portfolio", id: "{x} dari portofolio" }) : L({ en: "{x} of net worth", id: "{x} dari kekayaan bersih" })).replace("{x}", shareFmt.format(share))}
            </p>
          )}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-fog py-4 @3xl:grid-cols-4">
          {stats.map((k) => (
            <div key={k.label.en} className="min-w-0">
              <dt className="text-xs text-umber">{L(k.label)}</dt>
              <dd className={`mt-1 font-semibold tabular-nums ${k.cls ?? ""}`}><Roll>{k.value}</Roll>{k.note && <span className="block text-xs font-normal @3xl:ml-2 @3xl:inline">{k.note}</span>}</dd>
            </div>
          ))}
        </dl>
        {perf && (
          <p className="mt-3 text-sm text-umber">
            {perf.label} <span className={`font-semibold tabular-nums ${tone(perf.rate) || "text-ink"}`}>{perf.value}</span>, {L({ en: "taking into account when the money went in", id: "sudah memperhitungkan kapan uangnya disetor" })}
          </p>
        )}
        <ValueChart points={sel ? sel.history : r.history} money={money} monthLabel={monthLabel} />
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @3xl:grid-cols-2">
        <Activity key={pick} r={r} pick={sel} money={money} monthLabel={monthLabel} dateLabel={dateLabel} posName={posName} />
        <Performance points={sel ? sel.history : r.history} money={money} monthLabel={monthLabel} />
        {/* satu pos = 100% di keduanya, jadi tidak ada yang bisa dibandingkan */}
        {r.allocation.length > 1 && <Allocation r={r} money={money} />}
        {r.rows.length > 1 && <TopHoldings r={r} money={money} monthLabel={monthLabel} onAll={onAll} />}
      </div>
    </div>
  );
}

const CardHead = ({ title, right }: { title: string; right?: ReactNode }) => (
  <div className="mb-2 flex min-h-6 items-center justify-between gap-3">
    <h2 className="text-sm font-semibold">{title}</h2>
    {right}
  </div>
);

/** Satu baris dua tingkat, sama untuk Aktivitas, Kinerja, dan Pos teratas. */
const Line = ({ a, b, c, d }: { a: ReactNode; b: ReactNode; c: ReactNode; d?: ReactNode }) => (
  <li className="flex items-baseline justify-between gap-4 border-t border-fog py-2.5 first:border-t-0">
    <div className="min-w-0"><p className="text-sm">{a}</p><p className="mt-0.5 text-xs text-umber">{b}</p></div>
    <div className="shrink-0 text-right tabular-nums"><p className="text-sm font-medium">{c}</p>{d && <p className="mt-0.5 text-xs text-umber">{d}</p>}</div>
  </li>
);

/** Nilai terhadap modal: jarak kedua garis = hasil. */
function ValueChart({ points, money, monthLabel }: { points: InvestPoint[]; money: (n: number) => string; monthLabel: (ym: string) => string }) {
  const { L } = useL();
  const [range, setRange] = useState<Range>(12);
  const pts = lastOf(points, range);
  const up = pts.some((x) => x.value - x.capital >= 1), down = pts.some((x) => x.capital - x.value >= 1);
  const value = L({ en: "Value", id: "Nilai" }), capital = L({ en: "Capital", id: "Modal" });
  return (
    <div className="mt-4">
      {pts.length < 2 ? <NoChart /> : (
        <InvestChart
          gap months={pts.map((x) => x.ym)} money={money} monthLabel={monthLabel}
          label={L({ en: "Value against capital per month. Use the left and right arrow keys to read each month", id: "Nilai dan modal per bulan. Pakai panah kiri dan kanan untuk membaca tiap bulan" })}
          series={[
            { key: "value", name: value, color: "var(--color-ink)", vals: pts.map((x) => x.value) },
            { key: "capital", name: capital, color: "var(--color-umber)", dash: true, vals: pts.map((x) => x.capital) },
          ]}
          foot={(i) => {
            const g = pts[i].value - pts[i].capital;
            return <p className="mt-1.5 flex justify-between gap-2 border-t border-fog pt-1.5"><span className="text-umber">{L({ en: "Return", id: "Hasil" })}</span><span className={`font-semibold tabular-nums ${tone(g)}`}>{signer(money)(g)}</span></p>;
          }}
        />
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-umber">
          <span className="flex items-center gap-2"><span aria-hidden className="w-4 border-t-2 border-ink" />{value}</span>
          <span className="flex items-center gap-2"><span aria-hidden className="w-4 border-t-2 border-dashed border-umber" />{capital}</span>
          {up && <span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-sm bg-olive/40" />{L({ en: "Gain", id: "Untung" })}</span>}
          {down && <span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-sm bg-red-800/40" />{L({ en: "Loss", id: "Rugi" })}</span>}
          {!up && !down && pts.length > 1 && <span>{L({ en: "Value equals capital, so the two lines overlap", id: "Nilai sama dengan modal, jadi kedua garis berimpit" })}</span>}
        </p>
        <RangePicker value={range} onChange={setRange} />
      </div>
    </div>
  );
}

function NoChart() {
  const { L } = useL();
  return <p className="grid h-50 place-items-center rounded-lg bg-chrome px-4 text-center text-sm text-umber">{L({ en: "The chart appears after two months of records", id: "Grafik muncul setelah ada catatan dua bulan" })}</p>;
}

const FEW = 6;

/** Setor & cair (dari transaksi) / perubahan nilai (penyesuaian saldo per bulan). */
function Activity({ r, pick, money, monthLabel, dateLabel, posName }: { r: InvestReport; pick?: InvestRow; money: (n: number) => string; monthLabel: (ym: string) => string; dateLabel: (iso: string) => string; posName: (pid: string) => string }) {
  const { L, pctFmt } = useL();
  const [tab, setTab] = useState<"moves" | "value">("moves");
  const [full, setFull] = useState(false);
  const rows = pick ? [pick] : r.rows;
  const many = rows.length > 1;
  const items = tab === "moves"
    ? r.moves.filter((m) => !pick || m.pid === pick.pid).slice(0, 30).map((m) => (
      <Line
        key={m.id}
        a={`${m.dir === "in" ? L({ en: "Deposit", id: "Setor" }) : L({ en: "Withdrawal", id: "Cair" })}${many ? ` · ${posName(m.pid)}` : ""}`}
        b={`${dateLabel(m.date)}${m.other ? ` · ${(m.dir === "in" ? L({ en: "from {x}", id: "dari {x}" }) : L({ en: "to {x}", id: "ke {x}" })).replace("{x}", posName(m.other))}` : ""}`}
        c={`${m.dir === "in" ? "+" : "−"}${money(m.amount)}`}
      />
    ))
    : rows
      .flatMap((x) => x.history.map((h, i) => ({ x, h, base: i ? x.history[i - 1].value : 0 })))
      .filter((c) => c.h.gain !== 0)
      .sort((a, b) => b.h.ym.localeCompare(a.h.ym))
      .slice(0, 30)
      .map(({ x, h, base }) => (
        <Line
          key={`${x.pid}-${h.ym}`}
          a={`${h.gain > 0 ? L({ en: "Value up", id: "Nilai naik" }) : L({ en: "Value down", id: "Nilai turun" })}${many ? ` · ${fullName(x)}` : ""}`}
          b={monthLabel(h.ym)}
          c={<span className={tone(h.gain)}>{signer(money)(h.gain)}</span>}
          d={base > 0 ? pctFmt.format(h.gain / base) : undefined}
        />
      ));

  return (
    <section className={`${card} p-5 max-md:p-4`}>
      <CardHead title={L({ en: "Activity", id: "Aktivitas" })} />
      <div role="tablist" aria-label={L({ en: "Activity", id: "Aktivitas" })} className="grid grid-cols-2 border-b border-fog">
        {([["moves", { en: "Deposits & withdrawals", id: "Setor & cair" }], ["value", { en: "Value changes", id: "Perubahan nilai" }]] as const).map(([k, lab]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setFull(false); }} className={`relative -mb-px pb-2 pt-1 text-sm max-md:pt-2 ${tab === k ? "font-semibold text-ink" : "text-umber hover:text-ink"}`}>
            {tab === k && <TabMark group="invest-activity" line />}
            {L(lab)}
          </button>
        ))}
      </div>
      {items.length ? <ul>{full ? items : items.slice(0, FEW)}</ul> : (
        <p className="py-6 text-sm text-umber">
          {tab === "moves"
            ? L({ en: "No transfers into or out of investments yet", id: "Belum ada setoran atau pencairan investasi" })
            : L({ en: "No value changes yet. Type a new month-end balance on the Wealth page to record one.", id: "Belum ada perubahan nilai. Ketik saldo akhir bulan yang baru di Sistem Kekayaan untuk mencatatnya." })}
        </p>
      )}
      {items.length > FEW && (
        <button type="button" className="text-btn mt-1" onClick={() => setFull(!full)}>
          {full ? L({ en: "Show less", id: "Tampilkan lebih sedikit" }) : L({ en: "Show all ({n})", id: "Tampilkan semua ({n})" }).replace("{n}", String(items.length))}
        </button>
      )}
    </section>
  );
}

function Performance({ points, money, monthLabel }: { points: InvestPoint[]; money: (n: number) => string; monthLabel: (ym: string) => string }) {
  const { L, pctFmt } = useL();
  const year = points.slice(-12);
  const avg = year.reduce((s, x) => s + x.gain, 0) / (year.length || 1);
  const won = year.filter((x) => x.gain > 0).length;
  const signed = signer(money);
  return (
    <section className={`${card} p-5 max-md:p-4`}>
      <CardHead title={L({ en: "Monthly performance", id: "Kinerja bulanan" })} right={<span className="text-xs text-umber">{L({ en: "Month-end value", id: "Nilai akhir bulan" })}</span>} />
      <ul className="border-t border-fog">
        {points.slice(-FEW).reverse().map((x) => {
          const start = x.value - x.gain - x.flow;
          return (
            <Line
              key={x.ym}
              a={monthLabel(x.ym)}
              b={x.flow ? `${x.flow > 0 ? L({ en: "deposit", id: "setor" }) : L({ en: "withdrawal", id: "cair" })} ${money(Math.abs(x.flow))}` : L({ en: "no deposits", id: "tanpa setoran" })}
              c={money(x.value)}
              d={x.gain ? <span className={tone(x.gain)}>{signed(x.gain)}{start > 0 && ` (${pctFmt.format(x.gain / start)})`}</span> : undefined}
            />
          );
        })}
      </ul>
      <p className="border-t border-fog pt-3 text-xs text-umber">
        {year.some((x) => x.gain)
          ? L({ en: "Average return {x} a month, up in {a} of the last {b} months", id: "Rata-rata hasil {x} per bulan, untung di {a} dari {b} bulan terakhir" }).replace("{x}", signed(avg)).replace("{a}", String(won)).replace("{b}", String(year.length))
          : L({ en: "No change in value recorded in the last {b} months", id: "Belum ada perubahan nilai yang tercatat dalam {b} bulan terakhir" }).replace("{b}", String(year.length))}
      </p>
    </section>
  );
}

function Allocation({ r, money }: { r: InvestReport; money: (n: number) => string }) {
  const { L, shareFmt } = useL();
  return (
    <section className={`${card} p-5 max-md:p-4`}>
      <CardHead title={L({ en: "Allocation by type", id: "Alokasi per jenis" })} />
      <ul className="border-t border-fog">
        {r.allocation.map((s) => (
          <li key={s.category || "-"} className="border-t border-fog py-2.5 first:border-t-0">
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="min-w-0">{s.category || L({ en: "No type", id: "Tanpa jenis" })}</span>
              <span className="shrink-0 tabular-nums"><span className="text-xs text-umber">{money(s.value)}</span> <span className="ml-2 font-medium">{shareFmt.format(s.share)}</span></span>
            </div>
            <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-fog"><div className="h-full bg-umber" style={{ width: `${s.share * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TopHoldings({ r, money, monthLabel, onAll }: { r: InvestReport; money: (n: number) => string; monthLabel: (ym: string) => string; onAll: () => void }) {
  const { L, pctFmt } = useL();
  return (
    <section className={`${card} p-5 max-md:p-4`}>
      <CardHead title={L({ en: "Top holdings", id: "Pos teratas" })} right={<button type="button" onClick={onAll} className="text-btn !py-0">{L({ en: "All holdings", id: "Semua pos" })}</button>} />
      <ul className="border-t border-fog">
        {r.rows.slice(0, 4).map((x) => (
          <Line
            key={x.pid}
            a={fullName(x)}
            b={L({ en: "since {m}", id: "sejak {m}" }).replace("{m}", monthLabel(x.since))}
            c={money(x.value)}
            d={x.gain ? <span className={tone(x.gain)}>{x.gain > 0 ? L({ en: "Gain", id: "Untung" }) : L({ en: "Loss", id: "Rugi" })}{x.gainPct != null && ` ${pctFmt.format(x.gainPct)}`}</span> : L({ en: "no return", id: "tanpa hasil" })}
          />
        ))}
      </ul>
    </section>
  );
}

/* ─────────────────────────── PORTOFOLIO ─────────────────────────── */

type SortKey = "name" | "category" | "capital" | "value" | "gain" | "month" | "share";

function Holdings({ report: r, fund, money, monthLabel, dateLabel, posName, onOpenWealth, onAct }: Props & WithAct) {
  const { L, pctFmt, shareFmt } = useL();
  const { units, word } = useFundText();
  const signed = signer(money);
  // HP: tiap baris jadi kartu, judul kolom ditulis di depan angkanya
  const td = "px-3 py-2.5";
  const num = `${td} text-right tabular-nums max-md:flex max-md:items-baseline max-md:justify-between max-md:gap-3 max-md:border-0 max-md:px-0 max-md:py-1 before:text-xs before:font-normal before:text-umber before:content-[attr(data-label)] md:before:hidden`;
  const many = r.rows.length > 1;
  const H = { capital: L({ en: "Capital", id: "Modal" }), value: L({ en: "Value", id: "Nilai" }), gain: L({ en: "Gain / loss", id: "Untung / rugi" }), month: L({ en: "This month", id: "Bulan ini" }) };
  const trCard = "max-md:block max-md:rounded-xl max-md:border max-md:border-fog max-md:p-4";
  const [focus, setFocus] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<{ k: SortKey; desc: boolean }>({ k: "value", desc: true });
  const [cat, setCat] = useState<string>("");
  const [q, setQ] = useState("");
  const [sharia, setSharia] = useState(false); // hanya reksadana yang tercatat syariah

  // warna tetap mengikuti urutan nilai (sama dengan grafik), tidak ikut berubah saat tabel diurutkan/disaring
  const colorOf = new Map(r.rows.map((x, i) => [x.pid, seriesColor(i)]));
  const cats = [...new Set(r.rows.map((x) => x.category || "—"))];
  const toggleHidden = (pid: string) => setHidden((h) => { const n = new Set(h); n.has(pid) ? n.delete(pid) : n.add(pid); return n; });
  const val = (x: InvestRow, k: SortKey): number | string =>
    k === "name" ? `${x.name} ${x.sub}`.toLowerCase() : k === "category" ? (x.category || "").toLowerCase() : k === "capital" ? x.capital : k === "value" ? x.value : k === "gain" ? x.gain : k === "month" ? x.monthGain : x.share;
  const needle = q.trim().toLowerCase();
  const rows = r.rows
    .filter((x) => (!sharia || x.fund?.sharia === true) && (!cat || (x.category || "—") === cat) && (!needle || `${x.name} ${x.sub} ${x.category}`.toLowerCase().includes(needle)))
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
          <span aria-hidden className={`text-xs ${on ? "" : "opacity-0"}`}><LineIcon name={on && !sort.desc ? "up" : "down"} /></span>
        </button>
      </th>
    );
  };

  return (
    <>
    <HoldingsChart r={r} money={money} monthLabel={monthLabel} focus={focus} setFocus={setFocus} hidden={hidden} toggleHidden={toggleHidden} />

    {many && (
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <input
          type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={L({ en: "Search holdings", id: "Cari pos" })} aria-label={L({ en: "Search holdings", id: "Cari pos" })}
          className="h-9 w-52 rounded-lg border border-fog bg-paper px-3 text-sm max-md:w-full"
        />
        {r.rows.some((x) => x.fund && kindOf(x.fund.id) === "fund") && <button type="button" aria-pressed={sharia} onClick={() => setSharia(!sharia)} className={`btn ${sharia ? "btn-brass" : ""}`}>{L({ en: "Sharia funds only", id: "Reksadana syariah saja" })}</button>}
        {cats.length > 1 && (
          <div role="group" aria-label={L({ en: "Type", id: "Jenis" })} className="flex flex-wrap gap-1">
            {["", ...cats].map((c) => (
              <button key={c || "all"} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={`rounded px-3 py-1 text-sm transition-colors duration-150 max-md:py-2 ${cat === c ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}>
                {cat === c && <TabMark group="invest-cat" />}
                {c === "—" ? L({ en: "No type", id: "Tanpa jenis" }) : c || L({ en: "All types", id: "Semua jenis" })}
              </button>
            ))}
          </div>
        )}
      </div>
    )}

    <ScrollX className="mt-3">
      <table className="w-full text-sm max-md:block max-md:border-0 md:min-w-[48rem]">
        <thead className="max-md:hidden">
          <tr className="text-left text-xs text-umber">
            <Th k="name">{L({ en: "Holding", id: "Pos" })}</Th>
            <Th k="category">{L({ en: "Type", id: "Jenis" })}</Th>
            <Th k="capital" right>{H.capital}</Th>
            <Th k="value" right>{H.value}</Th>
            <Th k="gain" right>{H.gain}</Th>
            <Th k="month" right>{H.month}</Th>
            <Th k="share" right>{L({ en: "Share", id: "Porsi" })}</Th>
          </tr>
        </thead>
        <tbody className="max-md:block max-md:space-y-3">
          {!rows.length && (
            <tr className="max-md:block"><td colSpan={7} className="max-md:block max-md:border-0 px-3 py-6 text-center text-umber">{L({ en: "No holding matches", id: "Tidak ada pos yang cocok" })}</td></tr>
          )}
          {rows.map((x) => {
            const isOpen = open === x.pid;
            const off = hidden.has(x.pid);
            return (
              <Fragment key={x.pid}>
                <tr
                  onClick={(e) => unfoldRows(e.currentTarget, () => setOpen(isOpen ? null : x.pid))}
                  onMouseEnter={() => setFocus(x.pid)} onMouseLeave={() => setFocus(null)}
                  className={`cursor-pointer ${trCard} ${focus === x.pid || isOpen ? "bg-hover" : ""}`}
                >
                  <td className={`${td} max-md:block max-md:border-0 max-md:p-0 max-md:pb-2`}>
                    <div className="flex items-start gap-2.5">
                      {many && <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleHidden(x.pid); }}
                        title={off ? L({ en: "Show on chart", id: "Tampilkan di grafik" }) : L({ en: "Hide from chart", id: "Sembunyikan dari grafik" })}
                        aria-label={`${fullName(x)}: ${L({ en: "show on chart", id: "tampilkan di grafik" })}`}
                        aria-pressed={!off}
                        className="relative mt-0.5 size-4 shrink-0 rounded-sm border-2 after:absolute after:-inset-2.5"
                        style={{ borderColor: colorOf.get(x.pid), background: off ? "transparent" : colorOf.get(x.pid) }}
                      />}
                      <div className="min-w-0">
                        <p className="font-medium">
                          <Caret open={isOpen} className="mr-1 w-3 text-umber" />
                          <button type="button" aria-expanded={isOpen} className="text-left hover:underline" onClick={(e) => { e.stopPropagation(); unfoldRows(e.currentTarget, () => setOpen(isOpen ? null : x.pid)); }}>{x.name || "—"}</button>
                          {x.sub && <span className="font-normal text-umber"> · {x.sub}</span>}
                        </p>
                        <p className="pl-4 text-xs text-umber">
                          <span className="md:hidden">{x.category && `${x.category} · `}{shareFmt.format(x.share)} · </span>
                          {L({ en: "since {m}", id: "sejak {m}" }).replace("{m}", monthLabel(x.since))}
                          {x.matures && x.value > 0 && <> · <span className={x.matures < fund.today ? "text-red-800" : ""}>{L({ en: "matures {d}", id: "jatuh tempo {d}" }).replace("{d}", dateLabel(x.matures))}</span></>}
                          {x.fund && <> · <span className="tabular-nums">{units(x.fund.now.units)} {word(kindOf(x.fund.id)).unit}</span>{kindOf(x.fund.id) === "fund" && <> · <ShariaTag value={x.fund.sharia} /></>}</>}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${td} text-umber max-md:hidden`}>{x.category || "—"}</td>
                  <td data-label={H.capital} className={num}>{money(x.capital)}</td>
                  <td data-label={H.value} className={`${num} font-semibold`}>{money(x.value)}</td>
                  <td data-label={H.gain} className={`${num} ${tone(x.gain)}`}>
                    <div>{signed(x.gain)}{x.gain !== 0 && x.gainPct != null && <span className="block text-xs">{pctFmt.format(x.gainPct)}</span>}</div>
                  </td>
                  <td data-label={H.month} className={num}>
                    <div><span className={tone(x.monthGain)}>{x.monthGain ? signed(x.monthGain) : "—"}</span>
                    {x.monthFlow !== 0 && (
                      <span className="block text-xs text-umber">
                        {(x.monthFlow > 0 ? L({ en: "deposit {x}", id: "setor {x}" }) : L({ en: "withdrew {x}", id: "cair {x}" })).replace("{x}", money(Math.abs(x.monthFlow)))}
                      </span>
                    )}</div>
                  </td>
                  <td className={`${td} text-right tabular-nums text-umber max-md:hidden`}>
                    {shareFmt.format(x.share)}
                    <span className="mt-1 ml-auto block h-1 w-16 overflow-hidden rounded-full bg-fog"><span className="block h-full rounded-full" style={{ width: `${x.share * 100}%`, background: colorOf.get(x.pid) }} /></span>
                  </td>
                </tr>
                {isOpen && (
                  <tr data-child className="max-md:block">
                    <td colSpan={7} className="p-0 max-md:block max-md:border-0">
                      <HoldingDetail today={fund.today} opening={fund.opening} x={x} r={r} money={money} monthLabel={monthLabel} dateLabel={dateLabel} posName={posName} onOpenWealth={onOpenWealth} onAct={onAct} onClose={() => setOpen(null)} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
        {many && <tfoot className="max-md:mt-3 max-md:block">
          <tr data-sum className={`font-semibold ${trCard}`}>
            <td className={`${td} max-md:block max-md:border-0 max-md:p-0 max-md:pb-2`} colSpan={2}>
              {filtered ? L({ en: "Total ({n} of {m})", id: "Total ({n} dari {m})" }).replace("{n}", String(rows.length)).replace("{m}", String(r.rows.length)) : L({ en: "Total", id: "Total" })}
            </td>
            <td data-label={H.capital} className={num}>{money(tot.capital)}</td>
            <td data-label={H.value} className={num}>{money(tot.value)}</td>
            <td data-label={H.gain} className={`${num} ${tone(tot.gain)}`}>
              <div>{signed(tot.gain)}{tot.gain !== 0 && tot.capital > 0 && <span className="block text-xs font-normal">{pctFmt.format(tot.gain / tot.capital)}</span>}</div>
            </td>
            <td data-label={H.month} className={`${num} ${tone(tot.month)}`}>{tot.month ? signed(tot.month) : "—"}</td>
            <td className={`${td} text-right tabular-nums max-md:hidden`}>{shareFmt.format(tot.share)}</td>
          </tr>
        </tfoot>}
      </table>
    </ScrollX>
    <Notes>{HOW.map((h) => <p key={h.t.en}><span className="font-semibold text-ink">{L(h.t)}:</span> {L(h.d)}</p>)}</Notes>
    </>
  );
}

/** Rincian satu pos (baris tabel dibuka): riwayat per bulan + setoran/pencairan dari transaksi. */
function HoldingDetail({ x, r, money, monthLabel, dateLabel, posName, today, opening, onOpenWealth, onClose, onAct }: WithAct & { today: string; opening: FundProps["opening"]; x: InvestRow; r: InvestReport; money: (n: number) => string; monthLabel: (ym: string) => string; dateLabel: (iso: string) => string; posName: (pid: string) => string; onOpenWealth: () => void; onClose: () => void }) {
  const { L, pctFmt } = useL();
  const { units, word } = useFundText();
  const f = x.fund;
  const kind = kindOf(f?.id), w = word(kind);
  const signed = signer(money);
  const hist = [...x.history].reverse().slice(0, 12);
  // pos per satuan: mutasi dari bukunya sendiri (termasuk pindah produk), ditambah transfer sebelum unitnya mulai dicatat
  const mine = new Map(f?.moves.map((m) => [m.tx.id, m]));
  const own: InvestMove[] = [...mine.values()].map(({ tx }) => ({ id: tx.id, date: tx.date, pid: x.pid, dir: tx.to === x.pid ? "in" : "out", amount: tx.amount, other: tx.to === x.pid ? tx.from : tx.to, note: tx.note || tx.category }));
  const every = [...own, ...r.moves.filter((m) => m.pid === x.pid && !mine.has(m.id))].sort((a, b) => b.date.localeCompare(a.date));
  const moves = every.slice(0, 12);
  const first = f ? opening(x.pid) : null;
  const due = useDueText();
  const yields = r.yields.filter((y) => y.pid === x.pid).slice(0, 12);
  const deposits = every.reduce((s, m) => s + (m.dir === "in" ? m.amount : -m.amount), 0);
  const full = x.history.slice(f?.start === x.since && !f.startUnits ? 0 : 1); // bulan pertama reksadana baru sudah punya hasil
  const best = full.reduce<InvestPoint | null>((b, h) => (!b || h.gain > b.gain ? h : b), null);
  const worst = full.reduce<InvestPoint | null>((b, h) => (!b || h.gain < b.gain ? h : b), null);
  const c = "px-2 py-1.5";
  const title = "mb-1.5 text-xs font-semibold text-umber";
  const perf = usePerf()(x.perf);
  const all = x.gain + x.income + (f?.now.realized ?? 0);
  const stats: [Txt, ReactNode][] = [
    [{ en: "Total return", id: "Total hasil" }, <span className={tone(all)}>{signed(all)}</span>],
    [{ en: perf?.label ?? "Return per year", id: perf?.label ?? "Hasil per tahun" }, perf ? <span className={tone(perf.rate)}>{perf.value}</span> : "—"],
    [{ en: "Months held", id: "Lama dipegang" }, L({ en: "{n} months", id: "{n} bulan" }).replace("{n}", String(x.history.length))],
    [{ en: "Net deposits", id: "Setoran bersih" }, signed(deposits)],
    [{ en: "Best month", id: "Bulan terbaik" }, best && best.gain > 0 ? <span className="text-olive">{signed(best.gain)} · {monthLabel(best.ym)}</span> : "—"],
    [{ en: "Worst month", id: "Bulan terburuk" }, worst && worst.gain < 0 ? <span className="text-red-800">{signed(worst.gain)} · {monthLabel(worst.ym)}</span> : "—"],
  ];

  // dua kolom sama lebar; semua isi memakai tabel global supaya garis, kepala & tinggi baris seragam
  return (
    <div className="cursor-default px-3 py-4 max-md:px-0" onClick={(e) => e.stopPropagation()}>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <p className={title}>{L({ en: "Month by month", id: "Riwayat per bulan" })}</p>
          <ScrollX><table className="w-full whitespace-nowrap text-sm tabular-nums">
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
                      {h.gain !== 0 && prev ? <span className="ml-1 text-xs">({pctFmt.format(h.gain / prev)})</span> : null}
                    </td>
                    <td className={`${c} text-right font-medium`}>{money(h.value)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></ScrollX>
        </div>

        <div className="grid min-w-0 gap-4">
          <div>
            <p className={title}>{L({ en: "Summary", id: "Ringkasan" })}</p>
            <table className="w-full table-fixed text-sm tabular-nums">
              <tbody>
                {[stats.slice(0, 2), stats.slice(2)].map((pair, i) => (
                  <tr key={i}>
                    {pair.map(([k, v]) => (
                      <td key={k.en} className={c}>
                        <span className="block text-xs text-umber">{L(k)}</span>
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
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-xs">
                  <th className={`${c} w-24`}>{L({ en: "Date", id: "Tanggal" })}</th>
                  <th className={c}>{L({ en: "Note", id: "Keterangan" })}</th>
                  <th className={`${c} text-right`}>{L({ en: "Amount", id: "Jumlah" })}</th>
                </tr>
              </thead>
              <tbody>
                {!moves.length && !first && (
                  <tr><td colSpan={3} className={`${c} text-center text-umber`}>{L({ en: "No transfer into or out of this holding yet.", id: "Belum ada transfer masuk/keluar pos ini." })}</td></tr>
                )}
                {moves.map((m) => (
                  <tr key={m.id}>
                    <td className={`${c} whitespace-nowrap text-umber`}>{dateLabel(m.date)}</td>
                    <td className={c}>
                      {m.note || (m.dir === "in" ? L({ en: "Deposit", id: "Setor" }) : L({ en: "Withdraw", id: "Cair" }))}
                      {m.other && <span className="text-umber"> · {m.dir === "in" ? L({ en: "from", id: "dari" }) : L({ en: "to", id: "ke" })} {posName(m.other)}</span>}
                    </td>
                    <td className={`${c} whitespace-nowrap text-right `}>
                      {m.dir === "in" ? "+" : "−"}{money(m.amount)}
                      {(() => {
                        const u = mine.get(m.id);
                        if (!u) return null;
                        if (u.units === 0) return <span className="block text-xs text-umber">{L({ en: "included in the start", id: "termasuk angka awal" })}</span>;
                        return (
                          <span className="block text-xs text-umber">
                            {u.units === undefined ? L({ en: "waiting for {w}", id: "menunggu {w}" }).replace("{w}", w.unit) : `${units(u.units)} ${w.unit}`}
                            <button type="button" className="text-btn ml-2" onClick={() => onAct(u.units === undefined ? { on: "confirm", pid: x.pid, tx: u.tx } : { on: "edit", pid: x.pid, tx: u.tx, units: u.units })}>{u.units === undefined ? L({ en: "Enter", id: "Isi" }) : L({ en: "Edit", id: "Ubah" })}</button>
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
                {first && (
                  <tr>
                    <td className={`${c} whitespace-nowrap text-umber`}>{monthLabel(first.ym)}</td>
                    <td className={c}>{L({ en: "Starting amount", id: "Angka awal" })}</td>
                    <td className={`${c} whitespace-nowrap text-right`}>
                      {money(first.cost)}
                      <span className="block text-xs text-umber">{units(first.units)} {w.unit}<button type="button" className="text-btn ml-2" onClick={() => onAct({ on: "opening", pid: x.pid })}>{L({ en: "Edit", id: "Ubah" })}</button></span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {f && (
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-fog py-3 text-sm tabular-nums lg:grid-cols-4">
          {([
            [{ en: "Amount held", id: "Jumlah" }, `${units(f.now.units)} ${w.unit}`],
            [{ en: w.price, id: w.price }, f.now.nav ? <>{units(f.now.nav)}{f.now.navDate && <span className="block text-xs font-normal text-umber">{dateLabel(f.now.navDate)}</span>}</> : "—"],
            [{ en: "Average buying price", id: "Harga beli rata-rata" }, f.now.units > 0 ? units(kind === "fund" ? f.now.cost / f.now.units : Math.round(f.now.cost / f.now.units)) : "—"],
            [{ en: "Realised gain / loss", id: "Untung / rugi terealisasi" }, <span className={tone(f.now.realized)}>{signed(f.now.realized)}</span>],
          ] as [Txt, ReactNode][]).map(([k, v]) => <div key={k.en}><dt className="text-xs text-umber">{L(k)}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>)}
        </dl>
      )}

      {!f && (x.matures || x.rate > 0 || x.income > 0) && (
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-fog py-3 text-sm tabular-nums lg:grid-cols-4">
          {([
            [{ en: "Matures on", id: "Jatuh tempo" }, x.matures ? <>{dateLabel(x.matures)}<span className={`block text-xs font-normal ${x.matures < today ? "text-red-800" : "text-umber"}`}>{due(x.matures, today)}</span></> : "—"],
            [{ en: "Return per year", id: "Imbal hasil per tahun" }, x.rate ? `${units(x.rate)}%` : "—"],
            [{ en: "Estimated per year, before tax", id: "Perkiraan setahun, sebelum pajak" }, x.rate ? money(Math.round((x.value * x.rate) / 100)) : "—"],
            [{ en: "Returns received", id: "Hasil diterima" }, <span className={tone(x.income)}>{signed(x.income)}</span>],
          ] as [Txt, ReactNode][]).map(([k, v]) => <div key={k.en}><dt className="text-xs text-umber">{L(k)}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>)}
        </dl>
      )}
      {yields.length > 0 && (
        <div className="mt-4">
          <p className={title}>{L({ en: "Returns received", id: "Hasil diterima" })}</p>
          <ul>
            {yields.map((y) => <Line key={y.id} a={y.note} b={`${dateLabel(y.date)}${y.to ? ` · ${L({ en: "to {x}", id: "ke {x}" }).replace("{x}", posName(y.to))}` : ""}`} c={<span className="text-olive">+{money(y.amount)}</span>} />)}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className="btn">
          {L({ en: "Close", id: "Tutup" })}
        </button>
        {f ? (
          <>
            {(kind === "gold" || !autoPriced(f.id)) && <button type="button" onClick={() => onAct({ on: "nav", pid: x.pid })} className="btn">{f.id === GOLD_AUTO ? L({ en: "Set price", id: "Atur harga" }) : L({ en: "Enter price", id: "Isi harga" })}</button>}
            {kind !== "gold" && <button type="button" onClick={() => onAct({ on: "income", pid: x.pid })} className="btn">{L({ en: "Record dividend", id: "Catat dividen" })}</button>}
            <button type="button" onClick={() => onAct({ on: "match", pid: x.pid })} className="btn">{L({ en: "Match {u}", id: "Cocokkan {u}" }).replace("{u}", w.unit)}</button>
            {kind === "fund" && <button type="button" onClick={() => onAct({ on: "switch", pid: x.pid })} disabled={!f.now.units} className="btn">{L({ en: "Switch fund", id: "Pindah produk" })}</button>}
            <button type="button" onClick={() => onAct({ on: "sell", pid: x.pid })} disabled={!f.now.units} className="btn">{L({ en: "Sell", id: "Jual" })}</button>
            <button type="button" onClick={() => onAct({ on: "buy", pid: x.pid })} className="btn btn-brass">{L({ en: "Buy more", id: "Beli lagi" })}</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => onAct({ on: "add", link: x.pid })} className="btn">{L({ en: "Complete the details", id: "Lengkapi detail" })}</button>
            <button type="button" onClick={() => onAct({ on: "terms", pid: x.pid })} className="btn">{L({ en: "Maturity", id: "Jatuh tempo" })}</button>
            <button type="button" onClick={() => onAct({ on: "redeem", pid: x.pid })} disabled={x.value <= 0} className="btn">{L({ en: "Redeem", id: "Cairkan" })}</button>
            <button type="button" onClick={() => onAct({ on: "income", pid: x.pid })} className="btn">{L({ en: "Record a return", id: "Catat hasil" })}</button>
            <button type="button" onClick={onOpenWealth} className="btn btn-brass">
              {L({ en: "Update balance in Wealth", id: "Perbarui saldo di Sistem Kekayaan" })}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Grafik garis nilai akhir bulan per pos — satu garis per pos, warnanya = kotak warna di tabel (seriesColor(urutan baris)).
 * Arahkan kursor ke baris tabel / garis untuk menyorot satu pos.
 */
function HoldingsChart({ r, money, monthLabel, focus, setFocus, hidden, toggleHidden }: { r: InvestReport; money: (n: number) => string; monthLabel: (ym: string) => string; focus: string | null; setFocus: (pid: string | null) => void; hidden: Set<string>; toggleHidden: (pid: string) => void }) {
  const { L } = useL();
  const [range, setRange] = useState<Range>(12);
  const months = lastOf(r.history.map((h) => h.ym), range);
  const series = r.rows.map((x, i) => {
    const by = new Map(x.history.map((h) => [h.ym, h.value]));
    return { key: x.pid, name: fullName(x), color: seriesColor(i), vals: months.map((m) => by.get(m) ?? null) };
  });
  return (
    <section className={`${card} p-5 max-md:p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold">{L({ en: "Value per holding", id: "Nilai per pos" })}</h2>
        <RangePicker value={range} onChange={setRange} />
      </div>
      {months.length < 2 ? <NoChart /> : (
        <InvestChart
          zero months={months} series={series.filter((s) => !hidden.has(s.key))} money={money} monthLabel={monthLabel} focus={focus} onFocus={setFocus}
          label={L({ en: "Month-end value per holding. Use the left and right arrow keys to read each month", id: "Nilai akhir bulan per pos. Pakai panah kiri dan kanan untuk membaca tiap bulan" })}
        />
      )}
      {series.length > 1 && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {series.map((s) => {
            const off = hidden.has(s.key);
            return (
              <li key={s.key}>
                <button
                  type="button" aria-pressed={!off} onClick={() => toggleHidden(s.key)}
                  onMouseEnter={() => !off && setFocus(s.key)} onMouseLeave={() => setFocus(null)}
                  title={off ? L({ en: "Show on chart", id: "Tampilkan di grafik" }) : L({ en: "Hide from chart", id: "Sembunyikan dari grafik" })}
                  className={`flex items-center gap-2 py-1 transition-opacity max-md:py-2 ${off ? "line-through opacity-40" : focus && focus !== s.key ? "opacity-40" : ""}`}
                >
                  <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
                  {s.name}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const HOW: { t: Txt; d: Txt }[] = [
  {
    t: { en: "Return per year", id: "Hasil per tahun" },
    d: {
      en: "Takes into account when each deposit and withdrawal happened, and includes dividends, coupons, and profit share. It appears after 12 months of records. Before that you see the return for the days recorded so far, because a yearly figure from a short period is misleading. Holdings you already owned are counted from the value when you started recording them, so earlier gains are not included.",
      id: "Memperhitungkan tanggal tiap setoran dan pencairan, termasuk dividen, kupon, dan bagi hasil. Muncul setelah ada catatan 12 bulan. Sebelum itu yang tampil adalah hasil selama hari yang sudah tercatat, karena angka setahun dari waktu yang pendek bisa menyesatkan. Pos yang sudah Anda punya dihitung dari nilainya saat mulai dicatat, jadi untung sebelumnya tidak ikut.",
    },
  },
  {
    t: { en: "Dividends, coupons, and profit share", id: "Dividen, kupon, dan bagi hasil" },
    d: {
      en: "Recorded as income to your cash account and counted in total return. They do not change the holding's value or capital, so the gain or loss column stays value minus capital. Record the amount after tax.",
      id: "Dicatat sebagai pemasukan ke kas dan dihitung di total hasil. Nilai dan modal posnya tidak berubah, jadi kolom untung/rugi tetap nilai dikurangi modal. Catat jumlah yang sudah dipotong pajak.",
    },
  },
  {
    t: { en: "Gold and shares", id: "Emas dan saham" },
    d: {
      en: "Value is grams or shares times the price per gram or share. Gold can follow the world market price, updated once a day, or the price you type in. Banks and gold sellers use their own prices, so type theirs if you want an exact match. Share prices are always typed in.",
      id: "Nilai = gram atau lembar × harganya. Harga emas bisa mengikuti harga pasar dunia, diperbarui sekali sehari, atau diketik sendiri. Bank dan toko emas memakai harga sendiri, jadi ketik harga mereka bila ingin persis sama. Harga saham selalu diketik.",
    },
  },
  {
    t: { en: "Mutual funds", id: "Reksadana" },
    d: {
      en: "Value is units times the latest NAV, plus money still being processed. Capital is the average cost of the units you still hold. NAV comes from Reksadana ID and can be one or two trading days behind; only the fund code is sent. Other holdings follow the rules below.",
      id: "Nilai = unit × NAB terakhir, ditambah dana yang masih diproses. Modal = biaya rata-rata unit yang masih dipegang. NAB berasal dari Reksadana ID dan bisa tertinggal satu-dua hari bursa; yang dikirim hanya kode produk. Pos lain mengikuti aturan di bawah.",
    },
  },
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
