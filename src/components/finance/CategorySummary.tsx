import { LineIcon } from "@/components/LineIcon";
import { Roll } from "../Roll";
import { useMemo, useState } from "react";
import type { DictKey } from "@/lib/i18n";
import type { FinanceTx, SpellEntry } from "@/lib/finance";
import { categoryBreakdown, type CatBreakdown, type CatRow } from "@/lib/finance-categories";

// Dasbor → RINGKASAN PEMASUKAN & PENGELUARAN: dua panel (pemasukan · pengeluaran) per kategori untuk bulan terpilih —
// jumlah, porsi, perbandingan dengan rata-rata 3 bulan sebelumnya, dan tren mini 6 bulan — lalu Sorotan pengeluaran
// yang paling naik / turun. Hitungan: src/lib/finance-categories.ts.

type Props = {
  t: Record<DictKey, string>;
  txs: FinanceTx[];
  ym: string;
  dict: SpellEntry[];
  locale: string;
  money: (n: number) => string;
  /** "YYYY-MM" → "Okt 2026" */
  monthLabel: (ym: string) => string;
};

const TOP = 6;

export function CategorySummary({ t, txs, ym, dict, locale, money, monthLabel }: Props) {
  const inc = useMemo(() => categoryBreakdown(txs, ym, "in", dict, t["fin.noCat"]), [txs, ym, dict, t]);
  const out = useMemo(() => categoryBreakdown(txs, ym, "out", dict, t["fin.noCat"]), [txs, ym, dict, t]);
  const pct = useMemo(() => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }), [locale]);

  // sorotan: pengeluaran yang paling naik / turun dibanding rata-rata (abaikan perubahan < 10% atau tanpa riwayat)
  const moved = out.rows.filter((r) => r.deltaPct != null && Math.abs(r.deltaPct) >= 0.1);
  const ups = moved.filter((r) => r.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 3);
  const downs = moved.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 3);
  const fresh = out.rows.filter((r) => r.deltaPct == null && r.amount > 0 && out.histMonths.length > 0).slice(0, 3);
  const histN = out.histMonths.length;

  return (
    <section className="mt-10" data-shot="dash-categories">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-fog pb-2">
        <h2 className="type-title-lg font-display">{t["fin.ieSummary"]}</h2>
        <p className="text-sm text-umber">
          {histN ? t["fin.ie.lead"].replace("{month}", monthLabel(ym)).replace("{n}", String(histN)) : t["fin.ie.leadNoHist"].replace("{month}", monthLabel(ym))}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel type="in" data={inc} t={t} money={money} pct={pct} monthLabel={monthLabel} />
        <Panel type="out" data={out} t={t} money={money} pct={pct} monthLabel={monthLabel} />
      </div>

      {(ups.length > 0 || downs.length > 0 || fresh.length > 0) && (
        <div className="mt-5 border border-fog p-4">
          <p className="kicker !text-[0.62rem]">{t["fin.ie.highlights"]}</p>
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            <Highlight title={t["fin.ie.up"]} tone="text-red-800" items={ups.map((r) => ({ key: r.key, name: r.name, text: `+${money(r.delta)} (+${pct.format(r.deltaPct!)})` }))} />
            <Highlight title={t["fin.ie.down"]} tone="text-olive" items={downs.map((r) => ({ key: r.key, name: r.name, text: `−${money(-r.delta)} (${pct.format(r.deltaPct!)})` }))} />
            <Highlight title={t["fin.ie.fresh"]} tone="text-link" items={fresh.map((r) => ({ key: r.key, name: r.name, text: money(r.amount) }))} />
          </div>
        </div>
      )}
    </section>
  );
}

function Highlight({ title, tone, items }: { title: string; tone: string; items: { key: string; name: string; text: string }[] }) {
  if (!items.length) return <div />;
  return (
    <div>
      <p className="text-xs font-semibold text-umber">{title}</p>
      <ul className="mt-1.5 space-y-1 text-sm">
        {items.map((x) => (
          <li key={x.key} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">{x.name}</span>
            <span className={`shrink-0 tabular-nums text-xs font-semibold ${tone}`}>{x.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Panel({ type, data, t, money, pct, monthLabel }: { type: "in" | "out"; data: CatBreakdown; t: Record<DictKey, string>; money: (n: number) => string; pct: Intl.NumberFormat; monthLabel: (ym: string) => string }) {
  const [all, setAll] = useState(false);
  const good = (d: number) => (type === "in" ? d > 0 : d < 0); // naiknya pemasukan baik; naiknya pengeluaran buruk
  const tone = type === "in" ? "text-olive" : "text-red-800";
  const fill = type === "in" ? "bg-olive" : "bg-red-800";
  const rows = all ? data.rows : data.rows.slice(0, TOP);
  const d = data.total - data.avgTotal;
  const hasHist = data.histMonths.length > 0;
  return (
    <div className="border border-fog p-4">
      <p className="kicker !text-[0.62rem]">{t[type === "in" ? "fin.ie.income" : "fin.ie.expense"]}</p>
      <p className={`mt-1 font-display text-2xl font-black tabular-nums ${tone}`}><Roll>{money(data.total)}</Roll></p>
      {hasHist && data.avgTotal > 0 && (
        <p className="mt-0.5 text-xs text-umber">
          {t["fin.ie.vsAvgTotal"].replace("{x}", money(Math.round(data.avgTotal)))} ·{" "}
          <span className={Math.abs(d) < data.avgTotal * 0.01 ? "" : good(d) ? "text-olive" : "text-red-800"}>
            {d >= 0 ? "+" : "−"}{money(Math.abs(Math.round(d)))} ({d >= 0 ? "+" : ""}{pct.format(d / data.avgTotal)})
          </span>
        </p>
      )}

      {data.rows.length === 0 ? (
        <p className="mt-4 text-sm text-umber">{t[type === "in" ? "fin.ie.noneIn" : "fin.ie.noneOut"]}</p>
      ) : (
        <>
          <div className="mt-3 flex justify-end gap-3 text-[11px] text-umber">
            <span className="w-24 text-right">{hasHist ? t["fin.ie.vsAvg"].replace("{n}", String(data.histMonths.length)) : ""}</span>
            <span className="w-[4.5rem] text-right">{t["fin.ie.trend"].replace("{n}", String(data.trendMonths.length))}</span>
          </div>
          <ul className="mt-1">
            {rows.map((r) => (
              <li key={r.key} className="border-t border-fog py-2.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium" title={r.name}>{r.name}</span>
                  <span className={`shrink-0 tabular-nums font-semibold ${r.amount ? "" : "text-umber"}`}>{money(r.amount)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fog" title={pct.format(r.share)}>
                    <div className={`h-full ${fill}`} style={{ width: `${r.share * 100}%` }} />
                  </div>
                  <span className="w-9 text-right text-xs tabular-nums text-umber">{pct.format(r.share)}</span>
                  <span className="w-24 text-right">{hasHist && <Delta r={r} good={good} t={t} money={money} pct={pct} />}</span>
                  <Spark series={r.series} months={data.trendMonths} fill={fill} money={money} monthLabel={monthLabel} label={t["fin.ie.trend"].replace("{n}", String(data.trendMonths.length))} />
                </div>
              </li>
            ))}
          </ul>
          {data.rows.length > TOP && (
            <button type="button" className="text-btn mt-1" onClick={() => setAll((v) => !v)}>
              {all ? t["fin.ie.showLess"] : t["fin.ie.showAll"].replace("{n}", String(data.rows.length))}
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** perubahan terhadap rata-rata: ▲/▼ persen (warna = baik/buruk), "Baru" bila belum ada riwayat, ≈ bila < 1% */
function Delta({ r, good, t, money, pct }: { r: CatRow; good: (d: number) => boolean; t: Record<DictKey, string>; money: (n: number) => string; pct: Intl.NumberFormat }) {
  const tip = t["fin.ie.avgTip"].replace("{x}", money(Math.round(r.avg)));
  if (r.deltaPct == null) return <span className="rounded bg-brass/15 px-1.5 py-0.5 text-[11px] font-semibold text-link">{t["fin.ie.new"]}</span>;
  if (Math.abs(r.deltaPct) < 0.01) return <span title={tip} className="text-xs text-umber">≈ {pct.format(0)}</span>;
  return (
    <span title={tip} className={`text-xs font-semibold tabular-nums ${good(r.delta) ? "text-olive" : "text-red-800"}`}>
      <LineIcon name={r.delta > 0 ? "up" : "down"} size="0.75em" className="align-baseline!" /> {pct.format(Math.abs(r.deltaPct))}
    </span>
  );
}

/** tren mini: satu batang per bulan, bulan terpilih (paling kanan) berwarna */
function Spark({ series, months, fill, money, monthLabel, label }: { series: number[]; months: string[]; fill: string; money: (n: number) => string; monthLabel: (ym: string) => string; label: string }) {
  const max = Math.max(...series, 1);
  return (
    <div role="img" aria-label={`${label}: ${series.map((v, i) => `${monthLabel(months[i])} ${money(v)}`).join(", ")}`} className="flex h-5 w-[4.5rem] shrink-0 items-end gap-[3px]">
      {series.map((v, i) => (
        <div
          key={months[i]}
          title={`${monthLabel(months[i])}: ${money(v)}`}
          className={`flex-1 rounded-[1px] ${i === series.length - 1 ? fill : "bg-umber/35"}`}
          style={{ height: v > 0 ? `${Math.max(8, (v / max) * 100)}%` : "2px", opacity: v > 0 ? 1 : 0.5 }}
        />
      ))}
    </div>
  );
}
