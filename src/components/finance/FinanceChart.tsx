import { useState } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { T } from "@/components/i18n/LangProvider";
import { balanceCandles, shiftYm, type BalanceCandle, type FinanceTx } from "@/lib/finance";
import { DICT, LANG_HTML } from "@/lib/i18n";
import { useChartStyle } from "@/lib/chart-style";

// Diagram dashboard. JENIS dipilih di Pengaturan → Diagram:
//  · GARIS       — pemasukan vs pengeluaran, satu titik per periode.
//  · CANDLESTICK — gaya diagram trading: lilin SALDO (open = saldo awal periode · close = saldo akhir ·
//                  sumbu atas/bawah = saldo tertinggi/terendah selama periode) + panel bawah batang pemasukan/pengeluaran.
// Rentang dipilih di atas diagram: 3 / 6 / 12 bulan → per BULAN · 3 / 5 / 10 tahun → per TAHUN.
// Rentang dihitung MUNDUR dari bulan terpilih di kalender (`month`); periode tanpa transaksi = 0 / lilin datar.

const INCOME = "#059669";
const EXPENSE = "#e11d48";

type Range = { id: string; unit: "month" | "year"; n: number; short: { en: string; id: string }; full: { en: string; id: string } };
const RANGES: Range[] = [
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
/** Rentang sendiri sampai segini bulan → per BULAN; lebih panjang → per TAHUN. */
const CUSTOM_MONTHLY_MAX = 24;
/** Lilin: label nilai penutupan di atas lilin hanya bila lilinnya tidak terlalu rapat. */
const LABEL_MAX = 12;

type Period = { key: string; label: string; full: string; from: string; to: string };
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
  const { lang, loc, L } = useFmt();
  const [style] = useChartStyle();
  const [rangeId, setRangeId] = useState(initialRange);
  const [customSaved, setCustomSaved] = useState(initialCustom);
  const isCustom = rangeId === CUSTOM;
  // rentang sendiri: bawaan 12 bulan s.d. bulan terpilih; dari > sampai ditukar otomatis (dan ditandai)
  const rawCustom = customSaved ?? { from: shiftYm(month, -11), to: month };
  const swapped = monthsBetween(rawCustom.from, rawCustom.to) < 0;
  const custom = swapped ? { from: rawCustom.to, to: rawCustom.from } : rawCustom;
  const customMonths = monthsBetween(custom.from, custom.to) + 1;
  const customMonthly = customMonths <= CUSTOM_MONTHLY_MAX;
  const range = RANGES.find((r) => r.id === rangeId) ?? RANGES[2];
  const monthName = new Intl.DateTimeFormat(loc, { month: "short", timeZone: "UTC" });
  const monthLong = new Intl.DateTimeFormat(loc, { month: "long", year: "numeric", timeZone: "UTC" });

  const periods: Period[] = (() => {
    const unit = isCustom ? (customMonthly ? "month" : "year") : range.unit;
    const count = isCustom ? (customMonthly ? customMonths : Number(custom.to.slice(0, 4)) - Number(custom.from.slice(0, 4)) + 1) : range.n;
    const end = isCustom ? custom.to : month;
    if (unit === "month") {
      return Array.from({ length: count }, (_, i) => {
        const ym = shiftYm(end, i - (count - 1));
        const [y, m] = ym.split("-").map(Number);
        // tahun ditulis di bulan pertama rentang dan tiap Januari supaya pergantian tahun terlihat
        const label = `${monthName.format(Date.UTC(y, m - 1, 1))}${i === 0 || m === 1 ? ` ${String(y).slice(2)}` : ""}`;
        return { key: ym, label, full: monthLong.format(Date.UTC(y, m - 1, 1)), from: `${ym}-01`, to: `${shiftYm(ym, 1)}-01` };
      });
    }
    const endYear = Number(end.slice(0, 4));
    return Array.from({ length: count }, (_, i) => {
      const y = endYear - (count - 1) + i;
      return { key: String(y), label: String(y), full: String(y), from: `${y}-01-01`, to: `${y + 1}-01-01` };
    });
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

  return (
    <figure className="rounded-md border border-fog p-4">
      <div role="tablist" aria-label={lang === "id" ? "Rentang diagram" : "Chart range"} className="mb-3 flex flex-wrap items-center justify-center gap-1">
        {RANGES.map((r, i) => (
          <span key={r.id} className="flex items-center gap-1">
            {i === 3 && <span aria-hidden className="mx-1 h-4 w-px bg-fog" />}
            <button
              type="button"
              role="tab"
              aria-selected={r.id === rangeId}
              title={L(r.full)}
              onClick={() => pick(r.id)}
              className={`rounded px-3 py-1 text-[13px] transition-colors duration-150 ${r.id === rangeId ? "bg-brass font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}
            >
              {L(r.short)}
            </button>
          </span>
        ))}
        <span aria-hidden className="mx-1 h-4 w-px bg-fog" />
        <button
          type="button"
          role="tab"
          aria-selected={isCustom}
          title={L({ en: "Pick your own start and end month", id: "Pilih sendiri bulan awal dan akhir" })}
          onClick={() => pick(CUSTOM)}
          className={`rounded px-3 py-1 text-[13px] transition-colors duration-150 ${isCustom ? "bg-brass font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}
        >
          {L({ en: "Custom", id: "Rentang sendiri" })}
        </button>
      </div>
      {/* selalu dirender: tinggi + transparansi bergeser halus (tanpa blur / morph); inert saat tertutup supaya tidak bisa difokus */}
      <div
        aria-hidden={!isCustom}
        inert={!isCustom}
        className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-out motion-reduce:transition-none ${isCustom ? "grid-rows-[1fr] translate-y-0 opacity-100" : "grid-rows-[0fr] -translate-y-1 opacity-0"}`}
      >
       <div className="min-h-0 overflow-hidden">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-1 pt-1 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-umber">{L({ en: "From", id: "Dari" })}</span>
            <input type="month" className="field !w-auto !py-1" value={rawCustom.from} max={rawCustom.to} onChange={(e) => YM.test(e.target.value) && setCustom({ ...rawCustom, from: e.target.value })} />
          </label>
          <label className="flex items-center gap-2">
            <span className="text-umber">{L({ en: "To", id: "Sampai" })}</span>
            <input type="month" className="field !w-auto !py-1" value={rawCustom.to} min={rawCustom.from} onChange={(e) => YM.test(e.target.value) && setCustom({ ...rawCustom, to: e.target.value })} />
          </label>
          <span className="text-xs text-umber">
            {customMonthly
              ? L({ en: `${customMonths} months · one ${unitWord.en} per month`, id: `${customMonths} bulan · satu ${unitWord.id} per bulan` })
              : L({ en: `${customMonths} months · one ${unitWord.en} per year (full years)`, id: `${customMonths} bulan · satu ${unitWord.id} per tahun (tahun penuh)` })}
          </span>
          {swapped && <span className="text-xs text-red-800">{L({ en: "Start was after end — swapped.", id: "Awal setelah akhir — ditukar." })}</span>}
        </div>
       </div>
      </div>
      {style === "candle" ? (
        <CandleView candles={candles} periods={periods} empty={txs.length === 0} ariaLabel={aria} />
      ) : (
        <LineView candles={candles} periods={periods} empty={txs.length === 0} ariaLabel={aria} />
      )}
    </figure>
  );
}

type ViewProps = { candles: BalanceCandle[]; periods: Period[]; empty: boolean; ariaLabel: string };

/** Pesan "belum ada transaksi" di TENGAH area plot (di atas garis bantu). Persen dihitung dari viewBox. */
function EmptyNote({ W, H, left, top, bottom }: { W: number; H: number; left: number; top: number; bottom: number }) {
  const { lang } = useLang();
  return (
    <div className="pointer-events-none absolute flex items-center justify-center" style={{ left: `${(left / W) * 100}%`, right: 0, top: `${(top / H) * 100}%`, bottom: `${((H - bottom) / H) * 100}%` }}>
      <p className="rounded-md bg-paper/85 px-4 py-2 text-center text-sm text-umber">{DICT[lang]["fin.empty"]}</p>
    </div>
  );
}

/** GARIS: pemasukan vs pengeluaran, satu titik per periode, nilai tertulis di tiap titik. */
function LineView({ candles, periods, empty, ariaLabel }: ViewProps) {
  const { compact } = useFmt();
  // PAD_T memberi ruang label nilai di atas titik tertinggi; PAD_B memberi ruang label nilai DI BAWAH titik + label sumbu
  const W = 1000, H = 300, PAD_L = 64, PAD_B = 58, PAD_T = 30;
  // sumbu kosong (belum ada nilai) diberi skala bawaan 10 jt supaya angka sumbunya rapi
  const top = Math.max(...candles.flatMap((p) => [p.income, p.expense]), 0);
  const max = top > 0 ? top : 10_000_000;
  const innerH = H - PAD_B - PAD_T;
  const slot = (W - PAD_L) / candles.length;
  const yOf = (v: number) => PAD_T + innerH - (v / max) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const dense = candles.length > 6; // banyak titik → huruf label sedikit lebih kecil

  return (
    <>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto" role="img" aria-label={ariaLabel}>
          {ticks.map((t) => {
            const y = yOf(max * t);
            return (
              <g key={t}>
                <line x1={PAD_L} x2={W} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.15} />
                <text x={PAD_L - 8} y={y + 4} textAnchor="end" fontSize={12} fill="currentColor" opacity={0.7}>{compact.format(max * t)}</text>
              </g>
            );
          })}
          {(["income", "expense"] as const).map((k) => {
            const col = k === "income" ? INCOME : EXPENSE;
            const pts = candles.map((p, i) => [PAD_L + slot * i + slot / 2, yOf(p[k])] as const);
            return (
              <g key={k}>
                <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={col} strokeWidth={2.5} strokeLinejoin="round" />
                {candles.map((p, i) => (
                  <g key={p.key}>
                    <circle cx={pts[i][0]} cy={pts[i][1]} r={dense ? 3.5 : 4.5} fill={col} />
                    {/* nilai yang lebih tinggi di titik itu → label di atas; yang lebih rendah → di bawah (tidak saling tumpuk) */}
                    <text x={pts[i][0]} y={pts[i][1] + ((k === "income" ? p.income >= p.expense : p.expense > p.income) ? -12 : 21)} textAnchor="middle" fontSize={dense ? 11 : 12} fill="currentColor">{compact.format(p[k])}</text>
                  </g>
                ))}
              </g>
            );
          })}
          {periods.map((p, i) => (
            <text key={p.key} x={PAD_L + slot * i + slot / 2} y={H - 8} textAnchor="middle" fontSize={dense ? 11 : 13} fontWeight={600} fill="currentColor">{p.label}</text>
          ))}
        </svg>
        {empty && <EmptyNote W={W} H={H} left={PAD_L} top={PAD_T} bottom={H - PAD_B} />}
      </div>
      <figcaption className="mt-2 flex justify-center gap-6 text-xs text-umber">
        <span className="flex items-center gap-1.5"><i className="inline-block h-0.5 w-5" style={{ background: INCOME }} /><T k="home.finance.income" /></span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-0.5 w-5" style={{ background: EXPENSE }} /><T k="home.finance.expense" /></span>
      </figcaption>
    </>
  );
}

/** CANDLESTICK: lilin saldo per periode + panel bawah batang pemasukan/pengeluaran; arahkan kursor → rincian OHLC. */
function CandleView({ candles, periods, empty, ariaLabel }: ViewProps) {
  const { lang, L, compact, money } = useFmt();
  // dua panel: atas = lilin saldo, bawah = batang pemasukan/pengeluaran; label bulan/tahun di paling bawah
  const W = 1000, H = 360, PAD_L = 64;
  const P_TOP = 28, P_BOT = 246; // panel lilin
  const V_TOP = 262, V_BOT = 320; // panel volume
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
  const showLabels = candles.length <= LABEL_MAX;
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
                <line x1={PAD_L} x2={W} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.15} />
                <text x={PAD_L - 8} y={y + 4} textAnchor="end" fontSize={12} fill="currentColor" opacity={0.7}>{compact.format(v)}</text>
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
                <line x1={x} x2={x} y1={yOf(c.high)} y2={yOf(c.low)} stroke={col} strokeWidth={1.5} />
                <rect x={x - bodyW / 2} y={yTop} width={bodyW} height={bodyH} rx={1.5} fill={col} />
                {showLabels && <text x={x} y={yOf(c.high) - 8} textAnchor="middle" fontSize={dense ? 11 : 12} fill="currentColor">{compact.format(c.close)}</text>}
                {hIn > 0 && <rect x={x - barW - 1} y={V_BOT - hIn} width={barW} height={hIn} rx={1} fill={INCOME} opacity={0.75} />}
                {hOut > 0 && <rect x={x + 1} y={V_BOT - hOut} width={barW} height={hOut} rx={1} fill={EXPENSE} opacity={0.75} />}
                <text x={x} y={LABEL_Y} textAnchor="middle" fontSize={dense ? 11 : 13} fontWeight={600} fill="currentColor">{periods[i].label}</text>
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
      <figcaption className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-umber">
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-2 rounded-[1px]" style={{ background: INCOME }} />{L({ en: "Balance up", id: "Saldo naik" })}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-2 rounded-[1px]" style={{ background: EXPENSE }} />{L({ en: "Balance down", id: "Saldo turun" })}</span>
        <span aria-hidden className="h-3 w-px bg-fog" />
        <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-3 opacity-75" style={{ background: INCOME }} /><T k="home.finance.income" /></span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-3 opacity-75" style={{ background: EXPENSE }} /><T k="home.finance.expense" /></span>
      </figcaption>
    </>
  );
}
