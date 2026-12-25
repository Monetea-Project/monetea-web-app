import { DateField } from "@/components/Picker";
import { Roll } from "../Roll";
import { TabMark } from "../TabMark";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { DetailRow, HoverDetail, usePhone } from "@/components/finance/HoverDetail";
import { T } from "@/components/i18n/LangProvider";
import { balanceCandles, shiftYm, type BalanceCandle, type FinanceTx } from "@/lib/finance";
import { DICT, LANG_HTML } from "@/lib/i18n";
import { useChartGrain, useChartShade, useChartStyle } from "@/lib/chart-style";
import { isReducedMotion } from "@/lib/motion";
import { useSignal } from "@/lib/signal-color";

// Diagram dashboard. JENIS dipilih di Pengaturan → Diagram:
//  · GARIS       — pemasukan vs pengeluaran, satu titik per periode.
//  · AREA        — sama dengan garis, tetapi kurva halus + isian gradasi di bawah pemasukan, pengeluaran putus-putus.
//  · CANDLESTICK — gaya diagram trading: lilin SALDO (open = saldo awal periode · close = saldo akhir ·
//                  sumbu atas/bawah = saldo tertinggi/terendah selama periode) + panel bawah batang pemasukan/pengeluaran.
// HITUNGAN dipilih di Pengaturan → Diagram (useChartGrain):
//  · "period" (bawaan) — 3 / 6 / 12 bulan → satu titik per BULAN · 3 / 5 / 10 tahun → per TAHUN; sumbu tegak dibulatkan rapi.
//  · "daily"           — 3 / 6 / 12 bulan → satu titik per HARI · 3 / 5 / 10 tahun → per MINGGU (Senin–Minggu), seperti grafik
//                        harga di Pantau Pasar; ujung kanan dipotong di hari ini; sumbu tegak menempel ke puncak data;
//                        label sumbu bawah hanya di titik `tick` (awal bulan / awal tahun) supaya tidak berdesakan.
// Rentang dihitung MUNDUR dari bulan terpilih di kalender (`month`); periode tanpa transaksi = 0 / lilin datar.


type Range = { id: string; unit: "month" | "year"; n: number; short: { en: string; id: string }; full: { en: string; id: string } };
const RANGES: Range[] = [
  { id: "1m", unit: "month", n: 1, short: { en: "1M", id: "1B" }, full: { en: "This month (per day)", id: "Bulan ini (per hari)" } },
  { id: "3m", unit: "month", n: 3, short: { en: "3M", id: "3B" }, full: { en: "Quarter (last 3 months)", id: "Triwulan (3 bulan terakhir)" } },
  { id: "6m", unit: "month", n: 6, short: { en: "6M", id: "6B" }, full: { en: "Half-year (last 6 months)", id: "Semester (6 bulan terakhir)" } },
  { id: "12m", unit: "month", n: 12, short: { en: "1Y", id: "12B" }, full: { en: "Last 12 months", id: "12 bulan terakhir" } },
  { id: "3y", unit: "year", n: 3, short: { en: "3Y", id: "3T" }, full: { en: "Last 3 years", id: "3 tahun terakhir" } },
  { id: "5y", unit: "year", n: 5, short: { en: "5Y", id: "5T" }, full: { en: "Last 5 years", id: "5 tahun terakhir" } },
  { id: "10y", unit: "year", n: 10, short: { en: "10Y", id: "10T" }, full: { en: "Last 10 years", id: "10 tahun terakhir" } },
];
const CUSTOM = "custom";
const KEY = "finance-chart-range";
const CUSTOM_KEY = "finance-chart-custom";
const DEFAULT_RANGE = "12m";
const initialRange = () => {
  try { const v = localStorage.getItem(KEY); return v === CUSTOM || RANGES.some((r) => r.id === v) ? (v as string) : DEFAULT_RANGE; } catch { return DEFAULT_RANGE; }
};
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
const initialCustom = (): { from: string; to: string } | null => {
  try { const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? "null"); return v && YM.test(v.from) && YM.test(v.to) ? v : null; } catch { return null; }
};
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
/** Rentang sendiri sampai segini bulan → per HARI; lebih panjang → per MINGGU. */
const CUSTOM_MONTHLY_MAX = 24;
/** Sampai segini titik: tiap titik diberi label & bisa difokus dengan Tab. Lebih rapat → label di titik `tick` saja. */
const ALL_LABELS_MAX = 31;

const DAY = 86_400_000;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
/** hari ini (zona waktu perangkat) sebagai "YYYY-MM-DD" */
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** Lilin: label nilai penutupan di atas lilin hanya bila lilinnya tidak terlalu rapat. */
const LABEL_MAX = 12;

type Period = { key: string; label: string; full: string; from: string; to: string; /** label sumbu ditampilkan di titik ini saat rapat */ tick: boolean };
type L10n = (v: { en: string; id: string }) => string;

/** Formatter angka mengikuti bahasa antarmuka. */
function useFmt() {
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  return {
    lang,
    loc,
    L: ((v) => (lang === "id" ? v.id : v.en)) as L10n,
    compact: new Intl.NumberFormat(loc, { notation: "compact", maximumFractionDigits: 1 }),
    money: new Intl.NumberFormat(loc, { style: "currency", currency: "IDR", maximumFractionDigits: 0 }),
  };
}

export function FinanceChart({ txs, month }: { txs: FinanceTx[]; /** bulan terpilih "YYYY-MM": ujung kanan rentang */ month: string }) {
  const { lang, loc, L, money } = useFmt();
  const { pos: INCOME, neg: EXPENSE } = useSignal();
  const [style] = useChartStyle();
  const [grain] = useChartGrain();
  const [shade] = useChartShade();
  const fine = grain === "daily";
  const [rangeId, setRangeId] = useState(initialRange);
  const [customSaved, setCustomSaved] = useState(initialCustom);
  const isCustom = rangeId === CUSTOM;
  // rentang sendiri: bawaan 12 bulan s.d. bulan terpilih; dari > sampai ditukar otomatis (dan ditandai)
  const rawCustom = customSaved ?? { from: shiftYm(month, -11), to: month };
  const swapped = monthsBetween(rawCustom.from, rawCustom.to) < 0;
  const custom = swapped ? { from: rawCustom.to, to: rawCustom.from } : rawCustom;
  const customMonths = monthsBetween(custom.from, custom.to) + 1;
  const customMonthly = customMonths <= CUSTOM_MONTHLY_MAX;
  const range = RANGES.find((r) => r.id === rangeId) ?? RANGES.find((r) => r.id === DEFAULT_RANGE)!;
  const daySeries = fine || (!isCustom && range.id === "1m");
  const monthName = new Intl.DateTimeFormat(loc, { month: "short", timeZone: "UTC" });

  const monthLong = new Intl.DateTimeFormat(loc, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayShort = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", timeZone: "UTC" });
  const dayLong = new Intl.DateTimeFormat(loc, { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const dayYear = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  const periods: Period[] = (() => {
    // 1B selalu per HARI (per bulan hanya jadi satu titik), apa pun hitungan di Pengaturan
    if (!fine && !(!isCustom && range.id === "1m")) {
      // hitungan semula: per bulan / per tahun
      const unit = isCustom ? (customMonthly ? "month" : "year") : range.unit;
      const count = isCustom ? (customMonthly ? customMonths : Number(custom.to.slice(0, 4)) - Number(custom.from.slice(0, 4)) + 1) : range.n;
      const end = isCustom ? custom.to : month;
      if (unit === "month") {
        return Array.from({ length: count }, (_, i) => {
          const ym = shiftYm(end, i - (count - 1));
          const [y, m] = ym.split("-").map(Number);
          // tahun ditulis di bulan pertama rentang dan tiap Januari supaya pergantian tahun terlihat
          const label = `${monthName.format(Date.UTC(y, m - 1, 1))}${i === 0 || m === 1 ? ` ${String(y).slice(2)}` : ""}`;
          return { key: ym, label, full: monthLong.format(Date.UTC(y, m - 1, 1)), from: `${ym}-01`, to: `${shiftYm(ym, 1)}-01`, tick: true };
        });
      }
      const endYear = Number(end.slice(0, 4));
      return Array.from({ length: count }, (_, i) => {
        const y = endYear - (count - 1) + i;
        return { key: String(y), label: String(y), full: String(y), from: `${y}-01-01`, to: `${y + 1}-01-01`, tick: true };
      });
    }
    const daily = isCustom ? customMonthly : range.unit === "month";
    const endYm = isCustom ? custom.to : month;
    // ujung kanan: akhir bulan terpilih, tetapi tidak melewati hari ini
    const today = todayIso();
    const monthEnd = isoDay(dayMs(`${shiftYm(endYm, 1)}-01`) - DAY);
    const last = monthEnd > today && `${endYm}-01` <= today ? today : monthEnd;
    const startYm = isCustom ? custom.from : shiftYm(endYm, -((range.unit === "month" ? range.n : range.n * 12) - 1));
    const first = `${startYm}-01`;
    const out: Period[] = [];
    if (daily) {
      for (let t = dayMs(first); t <= dayMs(last); t += DAY) {
        const iso = isoDay(t);
        const d = Number(iso.slice(8)), m = Number(iso.slice(5, 7));
        // label: awal tiap bulan (tahun ditulis di Januari & titik pertama)
        const label = d === 1 ? `${monthName.format(t)}${out.length === 0 || m === 1 ? ` ${iso.slice(2, 4)}` : ""}` : dayShort.format(t);
        out.push({ key: iso, label, full: dayLong.format(t), from: iso, to: isoDay(t + DAY), tick: d === 1 });
      }
      return out;
    }
    // per minggu: Senin–Minggu; minggu pertama mulai di Senin pada/sebelum awal rentang
    const f = dayMs(first);
    const years = Number(last.slice(0, 4)) - Number(first.slice(0, 4)) + 1;
    let prevYm = "";
    for (let t = f - ((new Date(f).getUTCDay() + 6) % 7) * DAY; t <= dayMs(last); t += 7 * DAY) {
      const iso = isoDay(t), ym = iso.slice(0, 7), m = Number(iso.slice(5, 7));
      // label: minggu pertama tiap Januari (rentang panjang) atau tiap Jan/Jul (≤ 5 tahun)
      const tick = ym !== prevYm && (m === 1 || (years <= 6 && m === 7));
      prevYm = ym;
      const endW = Math.min(t + 6 * DAY, dayMs(last));
      out.push({
        key: iso,
        label: `${monthName.format(t)} ${iso.slice(2, 4)}`,
        full: `${dayShort.format(t)} – ${dayYear.format(endW)}`,
        from: iso < first ? first : iso,
        to: isoDay(endW + DAY),
        tick,
      });
    }
    return out;
  })();
  // satu perhitungan untuk kedua jenis diagram: lilin saldo sekaligus total pemasukan/pengeluaran per periode
  const candles = balanceCandles(txs, periods);

  const pick = (id: string) => {
    setRangeId(id);
    try { localStorage.setItem(KEY, id); } catch { /* penyimpanan tidak tersedia */ }
  };
  const setCustom = (next: { from: string; to: string }) => {
    setCustomSaved(next);
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(next)); } catch { /* penyimpanan tidak tersedia */ }
  };
  const rangeLabel = isCustom ? `${custom.from} → ${custom.to}` : L(range.full);
  const aria = `${DICT[lang]["fin.chart"]} — ${rangeLabel}`;
  const unitWord = style === "candle" ? { en: "candle", id: "lilin" } : { en: "point", id: "titik" };

  // judul tetap; jenis diagram (garis / area / candlestick) + isinya disebut di bawah judul
  const title = { en: "Balance Movement Chart", id: "Grafik Pergerakan Saldo" };
  const kindName =
    style === "candle"
      ? { en: "Candlestick chart · opening → closing balance per period, with income & expense bars below", id: "Grafik candlestick · saldo awal → akhir tiap periode, dengan batang pemasukan & pengeluaran di bawahnya" }
      : style === "area"
        ? { en: "Area chart · income vs expenses per period", id: "Grafik area · pemasukan vs pengeluaran tiap periode" }
        : { en: "Line chart · income vs expenses per period", id: "Grafik garis · pemasukan vs pengeluaran tiap periode" };
  // ringkasan rentang terpilih: total, selisih, rasio (chip di kanan judul + legenda bertotal)
  const tIn = candles.reduce((s, p) => s + p.income, 0);
  const tOut = candles.reduce((s, p) => s + p.expense, 0);
  const tNet = tIn - tOut;
  const ratio = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 });
  const pctFmt = (x: number) => new Intl.NumberFormat(loc, { style: "percent", maximumFractionDigits: 1 }).format(x);
  const chip = "text-sm text-umber";

  return (
    <section>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-fog pb-2 max-md:mb-2 max-md:gap-y-1.5">
      <div>
        <h2 className="font-display text-xl font-semibold">{L(title)}</h2>
        <p className="mt-0.5 text-xs text-umber max-md:hidden">{L(kindName)}</p>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 max-md:grid max-md:w-full max-md:grid-cols-2 max-md:gap-0">
        <span className={`${chip} max-md:flex max-md:flex-col max-md:items-center max-md:rounded-none max-md:border-r max-md:border-fog max-md:bg-transparent max-md:p-0`}>{L({ en: "Difference", id: "Selisih" })} <b className={`font-semibold tabular-nums max-md:text-lg max-md:font-semibold ${tNet > 0 ? "text-olive" : tNet < 0 ? "text-red-800" : "text-ink"}`}><HoverDetail title={L({ en: "Difference", id: "Selisih" })} detail={
          <>
            <span className="mb-1 block text-[0.68rem] text-umber">{L({ en: "Total over", id: "Total selama" })} {rangeLabel}</span>
            <DetailRow label={L({ en: "Income", id: "Pemasukan" })} value={money.format(tIn)} />
            <DetailRow label={`− ${L({ en: "Expenses", id: "Pengeluaran" })}`} value={money.format(tOut)} />
            <DetailRow strong label={L({ en: "Difference", id: "Selisih" })} value={`${tNet > 0 ? "+" : tNet < 0 ? "−" : ""}${money.format(Math.abs(tNet))}`} />
          </>
        }>{tNet > 0 ? "+" : tNet < 0 ? "−" : ""}{money.format(Math.abs(tNet))}</HoverDetail></b></span>
        <span className={`${chip} max-md:flex max-md:flex-col max-md:items-center max-md:bg-transparent max-md:p-0`}>{L({ en: "Ratio", id: "Rasio" })} <b className="font-semibold tabular-nums text-ink max-md:whitespace-nowrap max-md:text-lg max-md:font-semibold"><HoverDetail title={L({ en: "Ratio", id: "Rasio" })} detail={
          <>
            <span className="mb-1 block text-[0.68rem] text-umber">{L({ en: "Income ÷ expenses, total over", id: "Pemasukan ÷ pengeluaran, total selama" })} {rangeLabel}</span>
            <DetailRow label={L({ en: "Income", id: "Pemasukan" })} value={money.format(tIn)} />
            <DetailRow label={`÷ ${L({ en: "Expenses", id: "Pengeluaran" })}`} value={money.format(tOut)} />
            <DetailRow strong label={L({ en: "Ratio", id: "Rasio" })} value={tOut > 0 ? `${ratio.format(tIn / tOut)} : 1` : "—"} />
            <span className="mt-1.5 block leading-relaxed text-umber">
              {tOut <= 0
                ? L({ en: "No expenses in this range yet.", id: "Belum ada pengeluaran di rentang ini." })
                : L({
                    en: `For every Rp 1 spent, Rp ${ratio.format(tIn / tOut)} came in — ${tIn > tOut ? `income is ${pctFmt(tIn / tOut - 1)} above expenses` : tIn < tOut ? `expenses are ${pctFmt(1 - tIn / tOut)} above income` : "break-even"}. Above 1 = surplus, below 1 = deficit.`,
                    id: `Tiap Rp 1 keluar, masuk Rp ${ratio.format(tIn / tOut)} — ${tIn > tOut ? `pemasukan ${pctFmt(tIn / tOut - 1)} lebih besar dari pengeluaran` : tIn < tOut ? `pemasukan ${pctFmt(1 - tIn / tOut)} lebih kecil dari pengeluaran` : "impas"}. Di atas 1 = surplus, di bawah 1 = defisit.`,
                  })}
            </span>
          </>
        }>{tOut > 0 ? `${ratio.format(tIn / tOut)} : 1` : "—"}</HoverDetail></b></span>
      </div>
    </div>
    <figure className="border border-fog p-4 max-md:flex max-md:flex-col max-md:border-0 max-md:p-0">
      <div className={`mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 max-md:contents ${style === "candle" ? "justify-center" : "justify-between"}`}>
      {style !== "candle" && (
        <figcaption className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] max-md:order-1 max-md:w-full max-md:justify-between max-md:gap-x-3 max-md:text-xs">
          <span className="flex items-center gap-2"><i aria-hidden className="inline-block size-[7px] rounded-full" style={{ background: INCOME }} /><T k="home.finance.income" /> <b className="font-semibold tabular-nums" style={{ color: INCOME }}><Roll>{money.format(tIn)}</Roll></b></span>
          <span className="flex items-center gap-2 text-umber"><i aria-hidden className="inline-block size-[7px] rounded-full" style={{ background: EXPENSE }} /><T k="home.finance.expense" /> <b className="font-semibold tabular-nums" style={{ color: EXPENSE }}><Roll>{money.format(tOut)}</Roll></b></span>
        </figcaption>
      )}
      <div role="tablist" aria-label={lang === "id" ? "Rentang diagram" : "Chart range"} className="flex items-center justify-center gap-0.5 max-md:order-3 max-md:mt-3 max-md:w-full max-md:justify-between max-md:border-t max-md:border-fog max-md:pt-2 md:flex-wrap md:gap-1">
        {RANGES.map((r, i) => (
          <span key={r.id} className="flex items-center gap-0.5 md:gap-1">
            {r.id === "3y" && <span aria-hidden className="mx-0.5 h-4 w-px bg-fog md:mx-1" />}
            <button
              type="button"
              role="tab"
              aria-selected={r.id === rangeId}
              title={L(r.full)}
              onClick={() => pick(r.id)}
              className={`rounded px-3 py-1 text-[13px] max-md:px-1.5 max-md:py-1 max-md:text-xs transition-colors duration-150 ${r.id === rangeId ? "relative isolate font-semibold text-on-brass max-md:rounded-none max-md:border-b-2 max-md:border-transparent max-md:text-ink" : "text-umber hover:bg-hover hover:text-ink max-md:rounded-none max-md:border-b-2 max-md:border-transparent"}`}
            >
              {r.id === rangeId && <TabMark group="chart-range" lineOnPhone />}
              {L(r.short)}
            </button>
          </span>
        ))}
        <span aria-hidden className="mx-0.5 h-4 w-px bg-fog md:mx-1" />
        <button
          type="button"
          role="tab"
          aria-selected={isCustom}
          title={L({ en: "Pick your own start and end month", id: "Pilih sendiri bulan awal dan akhir" })}
          onClick={() => pick(CUSTOM)}
          className={`rounded px-3 py-1 text-[13px] max-md:px-1.5 max-md:py-1 max-md:text-xs transition-colors duration-150 ${isCustom ? "relative isolate font-semibold text-on-brass max-md:rounded-none max-md:border-b-2 max-md:border-transparent max-md:text-ink" : "text-umber hover:bg-hover hover:text-ink max-md:rounded-none max-md:border-b-2 max-md:border-transparent"}`}
        >
          {isCustom && <TabMark group="chart-range" lineOnPhone />}
          <span className="md:hidden">{L({ en: "Custom", id: "Kustom" })}</span><span className="max-md:hidden">{L({ en: "Custom", id: "Rentang sendiri" })}</span>
        </button>
      </div>
      </div>
      {/* selalu dirender: tinggi + transparansi bergeser halus (tanpa blur / morph); inert saat tertutup supaya tidak bisa difokus */}
      <div
        aria-hidden={!isCustom}
        inert={!isCustom}
        className={`max-md:order-4 grid transition-[grid-template-rows,opacity,transform] duration-300 ease-out motion-reduce:transition-none ${isCustom ? "grid-rows-[1fr] translate-y-0 opacity-100" : "grid-rows-[0fr] -translate-y-1 opacity-0"}`}
      >
       <div className="min-h-0 overflow-hidden">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-1 pt-1 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-umber">{L({ en: "From", id: "Dari" })}</span>
            <DateField type="month" required className="field !w-auto !py-1" value={rawCustom.from} max={rawCustom.to} onChange={(e) => YM.test(e.target.value) && setCustom({ ...rawCustom, from: e.target.value })} />
          </label>
          <label className="flex items-center gap-2">
            <span className="text-umber">{L({ en: "To", id: "Sampai" })}</span>
            <DateField type="month" required className="field !w-auto !py-1" value={rawCustom.to} min={rawCustom.from} onChange={(e) => YM.test(e.target.value) && setCustom({ ...rawCustom, to: e.target.value })} />
          </label>
          <span className="text-xs text-umber">
            {fine
              ? customMonthly
                ? L({ en: `${customMonths} months · one ${unitWord.en} per day`, id: `${customMonths} bulan · satu ${unitWord.id} per hari` })
                : L({ en: `${customMonths} months · one ${unitWord.en} per week`, id: `${customMonths} bulan · satu ${unitWord.id} per minggu` })
              : customMonthly
                ? L({ en: `${customMonths} months · one ${unitWord.en} per month`, id: `${customMonths} bulan · satu ${unitWord.id} per bulan` })
                : L({ en: `${customMonths} months · one ${unitWord.en} per year (full years)`, id: `${customMonths} bulan · satu ${unitWord.id} per tahun (tahun penuh)` })}
          </span>
          {swapped && <span className="text-xs text-red-800">{L({ en: "Start was after end — swapped.", id: "Awal setelah akhir — ditukar." })}</span>}
        </div>
       </div>
      </div>
      <div className="max-md:order-2 max-md:-mx-1">
        {style === "candle" ? (
          <CandleView candles={candles} periods={periods} empty={txs.length === 0} ariaLabel={aria} />
        ) : (
          <LineView candles={candles} periods={periods} empty={txs.length === 0} ariaLabel={aria} area={style === "area"} shade={shade} fit={daySeries} />
        )}
      </div>
    </figure>
    </section>
  );
}

/** HP: viewBox selebar layar supaya tulisan tidak ikut mengecil; label sumbu diselang, dihitung dari yang terakhir. */
const PHONE_W = 380;
const phoneLabel = (i: number, n: number, slot: number) => (n - 1 - i) % Math.ceil(38 / slot) === 0;

type ViewProps = { candles: BalanceCandle[]; periods: Period[]; empty: boolean; ariaLabel: string };

/** Pesan "belum ada transaksi" di TENGAH area plot (di atas garis bantu). Persen dihitung dari viewBox. */
function EmptyNote({ W, H, left, top, bottom }: { W: number; H: number; left: number; top: number; bottom: number }) {
  const { lang } = useLang();
  return (
    <div className="pointer-events-none absolute flex items-center justify-center" style={{ left: `${(left / W) * 100}%`, right: 0, top: `${(top / H) * 100}%`, bottom: `${((H - bottom) / H) * 100}%` }}>
      <p className="bg-paper/85 px-4 py-2 text-center text-sm text-umber">{DICT[lang]["fin.empty"]}</p>
    </div>
  );
}

/** Sumbu tegak menempel ke puncak data: atas = puncak + 8% ruang; garis bantu di kelipatan rapi (1 · 2 · 2,5 · 5 × 10^n)
 *  sebanyak ±4 di bawahnya. Jadi puncak 4,2 jt → sumbu ±4,5 jt dengan garis 1 · 2 · 3 · 4 jt (bukan dibulatkan ke 8 jt). */
function fitAxis(top: number, n = 4) {
  if (!(top > 0)) return { max: 10_000_000, ticks: [0, 2_500_000, 5_000_000, 7_500_000, 10_000_000] };
  const max = top * 1.08;
  const raw = top / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
  const ticks: number[] = [];
  for (let v = 0; v <= max + 1e-6; v += step) ticks.push(v);
  return { max, ticks };
}

/** Skala sumbu yang rapi (hitungan per bulan/tahun): langkah 1 · 2 · 2,5 · 5 × 10^n, `n` langkah dari 0 sampai ≥ puncak. */
function niceAxis(top: number, n = 4) {
  if (!(top > 0)) return { max: 10_000_000, ticks: [0, 2_500_000, 5_000_000, 7_500_000, 10_000_000] };
  const raw = top / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
  return { max: step * n, ticks: Array.from({ length: n + 1 }, (_, k) => step * k) };
}

/** Kurva halus melewati semua titik (monotone cubic / Fritsch–Carlson): tidak melampaui titik di antaranya,
 *  jadi kurva tidak turun di bawah 0 atau naik melebihi puncak sebenarnya. */
function smoothPath(pts: (readonly [number, number])[]) {
  const n = pts.length;
  if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : "";
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const sl = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / dx[i]);
  const m = pts.map((_, i) => (i === 0 ? sl[0] : i === n - 1 ? sl[n - 2] : sl[i - 1] * sl[i] <= 0 ? 0 : (sl[i - 1] + sl[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (sl[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / sl[i], b = m[i + 1] / sl[i];
    const s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * sl[i]; m[i + 1] = t * b * sl[i]; }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + m[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - m[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

type Pair = { income: number; expense: number };
const ZERO: Pair = { income: 0, expense: 0 };
const EASE_OUT = "cubic-bezier(0.33, 1, 0.68, 1)"; // melambat halus di akhir
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Nilai yang DITAMPILKAN diagram garis, dianimasikan menuju `target`:
 *  · pertama kali diagram terlihat di layar → semua titik naik dari Rp 0, bergelombang kiri→kanan (~0,8 dtk)
 *  · data berubah sesudahnya (ganti rentang, transaksi baru) → bergeser dari bentuk lama ke bentuk baru (~0,4 dtk)
 *  · "kurangi animasi" (Pengaturan → Animasi, atau setelan perangkat) → langsung nilai akhir.
 */
function useGrowValues(target: Pair[], box: RefObject<HTMLElement | null>) {
  const reduce = isReducedMotion();
  const [shown, setShown] = useState<Pair[]>(() => (reduce ? target : target.map(() => ZERO)));
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const played = useRef(!!reduce);
  const sig = target.map((p) => `${p.income}:${p.expense}`).join("|");

  useEffect(() => {
    if (reduce) { setShown(target); return; }
    let raf = 0;
    let io: IntersectionObserver | undefined;
    const run = (grow: boolean) => {
      const from = target.map((_, i) => (grow ? ZERO : shownRef.current[i] ?? shownRef.current[shownRef.current.length - 1] ?? ZERO));
      const dur = grow ? 650 : 400;
      const gap = grow ? Math.min(30, 350 / Math.max(1, target.length)) : 0; // jeda antar titik (gelombang), total ≤ 0,35 dtk
      const t0 = performance.now();
      const tick = (now: number) => {
        let done = true;
        const next = target.map((to, i) => {
          const t = Math.min(1, Math.max(0, (now - t0 - i * gap) / dur));
          if (t < 1) done = false;
          const e = easeOut(t);
          return { income: from[i].income + (to.income - from[i].income) * e, expense: from[i].expense + (to.expense - from[i].expense) * e };
        });
        setShown(next);
        if (!done) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    if (played.current) run(false);
    else if (!box.current || typeof IntersectionObserver === "undefined") { played.current = true; run(true); }
    else {
      // tunggu sampai diagram benar-benar terlihat (mis. baru di-scroll ke bawah)
      io = new IntersectionObserver((es) => {
        if (es.some((e) => e.isIntersecting)) { io?.disconnect(); played.current = true; run(true); }
      }, { threshold: 0.3 });
      io.observe(box.current);
    }
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sig` mewakili isi `target`
  }, [sig, reduce]);

  return shown.length === target.length ? shown : target.map((_, i) => shown[i] ?? ZERO);
}

/** GARIS / AREA: pemasukan vs pengeluaran, satu titik per periode. Angka TIDAK ditulis di titik — arahkan kursor (atau Tab)
 *  ke satu periode → garis vertikal + cincin di kedua garis + tooltip (pemasukan, pengeluaran, selisih).
 *  AREA = kurva halus, isian gradasi di bawah pemasukan, pengeluaran putus-putus. */
function LineView({ candles, periods, empty, ariaLabel, area = false, shade = false, fit = false }: ViewProps & { area?: boolean; /** gradasi di bawah kedua garis (diagram Garis) */ shade?: boolean; /** sumbu menempel ke puncak (hitungan harian) */ fit?: boolean }) {
  const { L, compact, money } = useFmt();
  const { pos: INCOME, neg: EXPENSE } = useSignal();
  // `at` tetap menyimpan titik terakhir supaya tooltip bisa memudar keluar di tempatnya; `glide` = pindah dari titik lain, bukan baru muncul
  const [tip, setTip] = useState({ at: 0, on: false, glide: false });
  const setHover = (i: number | null) => setTip((t) => (i == null ? { ...t, on: false } : { at: i, on: true, glide: t.on }));
  const gradId = `fin-area-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const boxRef = useRef<HTMLDivElement>(null);
  // nilai yang digambar (beranimasi); skala sumbu & tooltip tetap pakai angka asli
  const shown = useGrowValues(candles, boxRef);
  const phone = usePhone();
  const W = phone ? PHONE_W : 1000, H = phone ? 240 : 280, PAD_L = phone ? 44 : 64, PAD_B = 34, PAD_T = 14;
  const peak = Math.max(...candles.flatMap((p) => [p.income, p.expense]), 0);
  const { max, ticks } = fit ? fitAxis(peak) : niceAxis(peak);
  const innerH = H - PAD_B - PAD_T;
  const slot = (W - PAD_L) / candles.length;
  const xOf = (i: number) => PAD_L + slot * i + slot / 2;
  const yOf = (v: number) => PAD_T + innerH - (v / max) * innerH;
  const pts = (k: "income" | "expense") => shown.map((p, i) => [xOf(i), yOf(p[k])] as const);
  const dense = candles.length > 12;
  const sparse = candles.length <= ALL_LABELS_MAX;
  const at = Math.min(tip.at, candles.length - 1);
  const h = tip.on ? at : null;
  const hp = candles[at];
  const fade = { opacity: tip.on ? 1 : 0, transition: `opacity 180ms ${EASE_OUT}` };
  const move = (transform: string) => ({ transform, transition: tip.glide ? `transform 320ms ${EASE_OUT}` : "none" });
  // tooltip di kanan garis; di seperempat kanan diagram pindah ke kiri supaya tidak terpotong
  const flip = xOf(at) > W * 0.72;
  const net = hp.income - hp.expense;

  return (
    <div ref={boxRef} className="relative overflow-x-clip" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={ariaLabel}>
        {ticks.map((v, k) => {
          const y = yOf(v);
          return (
            <g key={k}>
              <line x1={PAD_L} x2={W} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.14} strokeDasharray="4 5" />
              <text x={PAD_L - 10} y={y + 4} textAnchor="end" fontSize={phone ? 11 : 12} fill="currentColor" opacity={0.6}>{compact.format(v)}</text>
            </g>
          );
        })}
        <g style={fade}><line x1={0} x2={0} y1={PAD_T} y2={H - PAD_B} stroke="currentColor" strokeOpacity={0.45} style={move(`translateX(${xOf(at)}px)`)} /></g>
        {area && (
          <defs>
            <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={INCOME} stopOpacity={0.32} />
              <stop offset="100%" stopColor={INCOME} stopOpacity={0.02} />
            </linearGradient>
          </defs>
        )}
        {/* GARIS + gradasi (Pengaturan → Diagram → Gradasi warna): isian di bawah pengeluaran lalu pemasukan, garis lurus */}
        {!area && shade && candles.length > 1 && (
          <>
            <defs>
              {(["income", "expense"] as const).map((k) => (
                <linearGradient key={k} id={`${gradId}-${k}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={k === "income" ? INCOME : EXPENSE} stopOpacity={k === "income" ? 0.28 : 0.18} />
                  <stop offset="100%" stopColor={k === "income" ? INCOME : EXPENSE} stopOpacity={0.01} />
                </linearGradient>
              ))}
            </defs>
            {(["expense", "income"] as const).map((k) => (
              <path key={k} d={`M${pts(k).map((p) => p.join(",")).join(" L")} L${xOf(candles.length - 1)},${yOf(0)} L${xOf(0)},${yOf(0)} Z`} fill={`url(#${gradId}-${k})`} />
            ))}
          </>
        )}
        {area && candles.length > 1 && (
          <path d={`${smoothPath(pts("income"))} L${xOf(candles.length - 1)},${yOf(0)} L${xOf(0)},${yOf(0)} Z`} fill={`url(#${gradId})`} />
        )}
        {(["expense", "income"] as const).map((k) => (
          <path
            key={k}
            d={area ? smoothPath(pts(k)) : `M${pts(k).map((p) => p.join(",")).join(" L")}`}
            fill="none"
            stroke={k === "income" ? INCOME : EXPENSE}
            strokeWidth={k === "income" ? 2.5 : 2.25}
            strokeDasharray={area && k === "expense" ? "6 6" : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        <g style={fade}>
          <circle r={5.5} className="fill-paper" stroke={EXPENSE} strokeWidth={2.5} style={move(`translate(${xOf(at)}px, ${yOf(shown[at].expense)}px)`)} />
          <g style={move(`translate(${xOf(at)}px, ${yOf(shown[at].income)}px)`)}>
            <circle r={11} fill={INCOME} fillOpacity={0.15} />
            <circle r={6.5} className="fill-paper" stroke={INCOME} strokeWidth={3} />
          </g>
        </g>
        {periods.map((p, i) =>
          (sparse ? !phone || phoneLabel(i, candles.length, slot) : p.tick) || (h === i && !phone) ? (
            <text key={p.key} x={xOf(i)} y={H - 10} textAnchor={sparse ? "middle" : i === 0 ? "start" : "middle"} fontSize={dense || phone ? 11 : 13} fontWeight={h === i ? 700 : 500} fill="currentColor" opacity={h === i ? 1 : 0.7}>{p.label}</text>
          ) : null,
        )}
        {/* area hover per periode — juga bisa difokus dengan Tab (pembaca layar membaca nilainya) */}
        {candles.map((p, i) => (
          <rect
            key={p.key}
            x={PAD_L + slot * i}
            y={0}
            width={slot}
            height={H}
            fill="transparent"
            tabIndex={sparse ? 0 : undefined}
            aria-label={`${periods[i].full}: ${L({ en: "income", id: "pemasukan" })} ${money.format(p.income)}, ${L({ en: "expenses", id: "pengeluaran" })} ${money.format(p.expense)}`}
            className="cursor-crosshair outline-none focus-visible:stroke-brass"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          />
        ))}
      </svg>
      {/* tiga lapis: letak di diagram · sisi kiri/kanan garis · muncul-hilang */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1 z-10" style={move(`translateX(${(xOf(at) / W) * 100}%)`)}>
      <div className="w-max" style={move(flip ? "translateX(calc(-100% - 14px))" : "translateX(14px)")}>
        <div
          data-chart-tip
          className="min-w-52 rounded-lg border border-white/10 bg-[#18181b] px-3 py-2.5 text-xs text-zinc-200 shadow-xl"
          style={{ opacity: tip.on ? 1 : 0, transform: tip.on ? "none" : "translateY(6px) scale(0.97)", transition: `opacity 180ms ${EASE_OUT}, transform 260ms ${EASE_OUT}` }}
        >
          <p className="mb-2 text-[11px] text-zinc-400">{periods[at].full}</p>
          <p className="flex justify-between gap-5"><span className="flex items-center gap-2"><i className="inline-block h-3 w-[3px] rounded-sm" style={{ background: INCOME }} />{L({ en: "Income", id: "Pemasukan" })}</span><b className="font-semibold tabular-nums text-white">{money.format(hp.income)}</b></p>
          <p className="mt-1 flex justify-between gap-5"><span className="flex items-center gap-2"><i className="inline-block h-3 w-[3px] rounded-sm" style={{ background: EXPENSE }} />{L({ en: "Expenses", id: "Pengeluaran" })}</span><b className="font-semibold tabular-nums text-white">{money.format(hp.expense)}</b></p>
          <hr className="my-2 border-white/10" />
          <p className="flex justify-between gap-5"><span className="text-zinc-400">{L({ en: "Difference", id: "Selisih" })}</span><b className={`font-semibold tabular-nums ${net > 0 ? "text-emerald-400" : net < 0 ? "text-rose-400" : "text-white"}`}>{net > 0 ? "+" : net < 0 ? "−" : ""}{money.format(Math.abs(net))}</b></p>
        </div>
      </div>
      </div>
      {empty && <EmptyNote W={W} H={H} left={PAD_L} top={PAD_T} bottom={H - PAD_B} />}
    </div>
  );
}

/** CANDLESTICK: lilin saldo per periode + panel bawah batang pemasukan/pengeluaran; arahkan kursor → rincian OHLC. */
function CandleView({ candles, periods, empty, ariaLabel }: ViewProps) {
  const { lang, L, compact, money } = useFmt();
  const { pos: INCOME, neg: EXPENSE } = useSignal();
  // dua panel: atas = lilin saldo, bawah = batang pemasukan/pengeluaran; label bulan/tahun di paling bawah
  const phone = usePhone();
  const W = phone ? PHONE_W : 1000, H = phone ? 300 : 360, PAD_L = phone ? 44 : 64;
  const P_TOP = 28, P_BOT = phone ? 196 : 246; // panel lilin
  const V_TOP = P_BOT + 16, V_BOT = H - 40; // panel volume
  const LABEL_Y = H - 12;

  // skala saldo: rentang low..high semua lilin + 8% ruang; datar/kosong → diberi ruang bawaan supaya sumbu tetap rapi
  let lo = Math.min(...candles.map((c) => c.low));
  let hi = Math.max(...candles.map((c) => c.high));
  const pad = hi - lo < 1 ? Math.max(Math.abs(hi) * 0.1, 5_000_000) : (hi - lo) * 0.08;
  lo -= pad;
  hi += pad;
  const yOf = (v: number) => P_TOP + ((hi - v) / (hi - lo)) * (P_BOT - P_TOP);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + (hi - lo) * t);

  const volMax = Math.max(...candles.flatMap((c) => [c.income, c.expense]), 1);
  const vOf = (v: number) => ((V_BOT - V_TOP) * v) / volMax;

  const slot = (W - PAD_L) / candles.length;
  const bodyW = Math.min(slot * 0.55, 44);
  const barW = Math.min(slot * 0.26, 20);
  const dense = candles.length > 6;
  // HP: lebih dari 6 lilin → hanya nilai terakhir yang ditulis
  const showLabel = (i: number) => candles.length <= (phone ? 6 : LABEL_MAX) || (phone && i === candles.length - 1);
  const cx = (i: number) => PAD_L + slot * i + slot / 2;

  const tip = (c: BalanceCandle, p: Period) =>
    [
      p.full,
      `${L({ en: "Open", id: "Buka" })}: ${money.format(c.open)}`,
      `${L({ en: "High", id: "Tertinggi" })}: ${money.format(c.high)}`,
      `${L({ en: "Low", id: "Terendah" })}: ${money.format(c.low)}`,
      `${L({ en: "Close", id: "Tutup" })}: ${money.format(c.close)}`,
      `${DICT[lang]["home.finance.income"] ?? "Income"}: ${money.format(c.income)}`,
      `${DICT[lang]["home.finance.expense"] ?? "Expense"}: ${money.format(c.expense)}`,
    ].join("\n");

  return (
    <>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto" role="img" aria-label={ariaLabel}>
          {ticks.map((v, i) => {
            const y = yOf(v);
            return (
              <g key={i}>
                <line x1={PAD_L} x2={W} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.14} strokeDasharray="4 5" />
                <text x={PAD_L - 8} y={y + 4} textAnchor="end" fontSize={phone ? 11 : 12} fill="currentColor" opacity={0.7}>{compact.format(v)}</text>
              </g>
            );
          })}
          {/* saldo nol ikut terlihat bila rentang melewati nol (saldo pernah minus) */}
          {lo < 0 && hi > 0 && <line x1={PAD_L} x2={W} y1={yOf(0)} y2={yOf(0)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="4 4" />}
          {/* pemisah panel volume */}
          <line x1={PAD_L} x2={W} y1={V_BOT} y2={V_BOT} stroke="currentColor" strokeOpacity={0.15} />

          {candles.map((c, i) => {
            const x = cx(i);
            const up = c.close >= c.open;
            const col = up ? INCOME : EXPENSE;
            const yTop = yOf(Math.max(c.open, c.close));
            const bodyH = Math.max(yOf(Math.min(c.open, c.close)) - yTop, 1.5); // datar (doji) tetap terlihat
            const hIn = vOf(c.income), hOut = vOf(c.expense);
            return (
              <g key={c.key}>
                <line x1={x} x2={x} y1={yOf(c.high)} y2={yOf(c.low)} stroke={col} strokeWidth={slot < 4 ? 1 : 1.5} />
                <rect x={x - bodyW / 2} y={yTop} width={bodyW} height={bodyH} rx={1.5} fill={col} />
                {showLabel(i) && <text x={x} y={yOf(c.high) - 8} textAnchor={phone && i === candles.length - 1 && candles.length > 6 ? "end" : "middle"} fontSize={dense ? 11 : 12} fill="currentColor">{compact.format(c.close)}</text>}
                {hIn > 0 && <rect x={x - barW - 1} y={V_BOT - hIn} width={barW} height={hIn} rx={1} fill={INCOME} opacity={0.75} />}
                {hOut > 0 && <rect x={x + 1} y={V_BOT - hOut} width={barW} height={hOut} rx={1} fill={EXPENSE} opacity={0.75} />}
                {(candles.length <= ALL_LABELS_MAX ? !phone || phoneLabel(i, candles.length, slot) : periods[i].tick) && (
                  <text x={x} y={LABEL_Y} textAnchor={candles.length > ALL_LABELS_MAX && i === 0 ? "start" : "middle"} fontSize={dense || phone ? 11 : 13} fontWeight={500} fill="currentColor">{periods[i].label}</text>
                )}
                {/* area sorot selebar slot: arahkan kursor → rincian OHLC + pemasukan/pengeluaran */}
                <rect x={x - slot / 2} y={P_TOP - 20} width={slot} height={V_BOT - P_TOP + 20} fill="currentColor" className="opacity-0 transition-opacity duration-100 hover:opacity-[0.06]">
                  <title>{tip(c, periods[i])}</title>
                </rect>
              </g>
            );
          })}
        </svg>
        {empty && <EmptyNote W={W} H={H} left={PAD_L} top={P_TOP} bottom={P_BOT} />}
      </div>
      <figcaption className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-umber max-md:gap-x-2.5 max-md:text-[11px]">
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-2 rounded-[1px]" style={{ background: INCOME }} />{L({ en: "Balance up", id: "Saldo naik" })}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-2 rounded-[1px]" style={{ background: EXPENSE }} />{L({ en: "Balance down", id: "Saldo turun" })}</span>
        <span aria-hidden className="h-3 w-px bg-fog max-md:hidden" />
        <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-3 opacity-75" style={{ background: INCOME }} /><T k="home.finance.income" /></span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-3 opacity-75" style={{ background: EXPENSE }} /><T k="home.finance.expense" /></span>
      </figcaption>
    </>
  );
}
