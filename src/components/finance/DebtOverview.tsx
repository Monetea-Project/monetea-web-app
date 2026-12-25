import { LineIcon } from "@/components/LineIcon";
import { Roll } from "../Roll";
import type { ReactNode } from "react";
import type { DictKey } from "@/lib/i18n";
import type { DebtForecast } from "@/lib/finance-debt";
import type { LiabilityGroup } from "@/lib/finance";
import { LANG_HTML } from "@/lib/i18n";
import { useLang } from "@/components/i18n/lang-context";
import { DetailRow, HoverDetail } from "./HoverDetail";

/** Warna per pos utang (urut tabel); terbaca di tema terang & gelap, beda kecerahan supaya tumpukan tetap terpisah. */
const SERIES = ["#3b82f6", "#d97706", "#8b5cf6", "#0d9488", "#db2777", "#65a30d", "#ea580c", "#64748b"];
export const seriesColor = (i: number) => SERIES[i % SERIES.length];

/**
 * Bagian atas tab Kewajiban: 4 ringkasan (cicilan bulan ini, sudah dibayar, bunga & denda tahun ini, perkiraan bebas utang)
 * + grafik batang bertumpuk sisa cicilan 12 bulan ke depan per pos utang. Hitungan di lib/finance-debt.ts.
 */
export function DebtOverview(p: {
  t: Record<DictKey, string>;
  forecast: DebtForecast;
  /** urutan pos sama dengan tabel → warna konsisten */
  order: string[];
  nameOf: (pid: string) => string;
  groupOf: (pid: string) => LiabilityGroup;
  money: (n: number) => string;
  /** "Des 2026" */
  monthLabel: (ym: string) => string;
  /** "Des" */
  monthShort: (ym: string) => string;
  bills: { amount: number; paid: number };
  paid: number;
  total: number;
  cost: number;
  year: string;
}) {
  const { t, forecast, money } = p;
  const { lang } = useLang();
  const compact = new Intl.NumberFormat(LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang], { notation: "compact", maximumFractionDigits: 1 });
  const color = (pid: string) => seriesColor(Math.max(0, p.order.indexOf(pid)));
  const lines = [...forecast.lines].sort((a, b) => p.order.indexOf(a.pid) - p.order.indexOf(b.pid));
  const cols = forecast.months.map((m, i) => ({ m, parts: lines.filter((l) => l.values[i] > 0).map((l) => ({ pid: l.pid, v: l.values[i] })) }));
  const max = Math.max(1, ...cols.map((c) => c.parts.reduce((s, x) => s + x.v, 0)));
  const H = 180;

  // perkiraan bebas utang: bulan cicilan terakhir paling akhir; satu saja tanpa jadwal lengkap → tidak bisa diperkirakan
  const freeBy = (ls: typeof lines) => (ls.length === 0 ? "" : ls.some((l) => !l.lastYm) ? null : ls.map((l) => l.lastYm!).sort().at(-1)!);
  const pl = freeBy(lines.filter((l) => p.groupOf(l.pid) === "paylater"));
  const all = freeBy(lines);
  const freeText = (v: string | null) => (v === "" ? t["fin.debt.none"] : v === null ? "—" : p.monthLabel(v));

  // penanda turun: pos yang cicilan terakhirnya ada di jendela grafik → bulan sesudahnya bebannya hilang
  const drops = lines
    .map((l) => ({ l, i: l.lastYm ? forecast.months.indexOf(l.lastYm) : -1 }))
    .filter(({ i }) => i >= 0 && i < forecast.months.length - 1)
    .map(({ l, i }) => ({ pid: l.pid, at: forecast.months[i + 1], amount: Math.max(l.values[i], i > 0 ? l.values[i - 1] : 0) }));

  const kpi = (label: string, value: ReactNode, note: ReactNode, tone = "") => (
    <div className="min-w-0 p-4">
      <p className="text-xs text-umber">{label}</p>
      <p className={`text-lg font-medium tabular-nums ${tone}`}><Roll>{value}</Roll></p>
      <p className="mt-1 text-xs text-umber">{note}</p>
    </div>
  );
  const share = p.total > 0 ? p.paid / p.total : 0;
  const left = p.bills.amount - p.bills.paid;

  return (
    <>
      <div className="@container border border-fog bg-chrome max-md:rounded-2xl">
      <div className="grid grid-cols-2 divide-fog @max-3xl:[&>:nth-child(even)]:border-l @max-3xl:[&>:nth-child(n+3)]:border-t @max-3xl:*:border-fog @3xl:grid-cols-4 @3xl:divide-x">
        {kpi(
          t["fin.debt.month"],
          p.bills.amount > 0 ? money(p.bills.amount) : "—",
          p.bills.amount > 0 ? t["fin.debt.monthNote"].replace("{paid}", money(p.bills.paid)).replace("{left}", money(left)) : t["fin.debt.monthNone"],
          left > 0 ? "text-brass" : "",
        )}
        {kpi(
          t["fin.debt.paidShare"],
          `${Math.round(share * 100)}%`,
          t["fin.debt.paidNote"].replace("{paid}", money(p.paid)).replace("{total}", money(p.total)),
        )}
        {kpi(t["fin.debt.cost"].replace("{year}", p.year), money(p.cost), t["fin.debt.costNote"], p.cost > 0 ? "text-red-800" : "")}
        {kpi(
          t["fin.debt.freePl"],
          freeText(pl),
          all === null || pl === null ? t["fin.debt.freeUnknown"] : all === "" ? t["fin.debt.none"] : t["fin.debt.freeAll"].replace("{m}", p.monthLabel(all)),
        )}
      </div>
      </div>

      <section className="mt-4 border border-fog p-4 max-md:rounded-2xl" data-shot="w-debt-chart">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 className="text-sm font-semibold">{t["fin.debt.chart"]}</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-umber">
            {lines.filter((l) => l.values.some((v) => v > 0)).map((l) => (
              <li key={l.pid} className="flex items-center gap-1.5">
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color(l.pid) }} />
                {p.nameOf(l.pid)}{l.estimated && <span>({t["fin.debt.est"]})</span>}
              </li>
            ))}
          </ul>
        </div>
        {cols.every((c) => c.parts.length === 0) ? (
          <p className="mt-4 text-sm text-umber">{t["fin.debt.empty"]}</p>
        ) : (
          <>
            <div className="mt-4 flex items-end gap-1.5 border-b border-fog sm:gap-3" style={{ height: H + 22 }}>
              {cols.map((c, i) => {
                const tot = c.parts.reduce((s, x) => s + x.v, 0);
                return (
                  <div key={c.m} className="flex min-w-0 flex-1 flex-col items-stretch">
                    {tot > 0 ? (
                      <HoverDetail
                        bare
                        detail={
                          <>
                            <span className="mb-1 block font-semibold">{p.monthLabel(c.m)}</span>
                            {c.parts.map((x) => <DetailRow key={x.pid} label={p.nameOf(x.pid)} value={money(x.v)} />)}
                            <DetailRow strong label={t["fin.debt.total"]} value={money(tot)} />
                          </>
                        }
                      >
                        <span className="flex justify-center whitespace-nowrap text-[11px] text-umber max-md:text-[10px]">{compact.format(tot)}</span>
                        <span className="mt-1 flex flex-col-reverse overflow-hidden rounded-t-sm">
                          {c.parts.map((x) => <span key={x.pid} className="block" style={{ height: Math.max(2, Math.round((x.v / max) * H)), background: color(x.pid) }} />)}
                        </span>
                      </HoverDetail>
                    ) : (
                      <span className="block text-center text-[11px] text-umber">—</span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex gap-1.5 sm:gap-3">
              {cols.map((c, i) => (
                <span key={c.m} className="flex min-w-0 flex-1 justify-center whitespace-pre text-[11px] text-umber">
                  {p.monthShort(c.m)}{(i === 0 || c.m.endsWith("-01")) && <span className="max-md:hidden"> {c.m.slice(2, 4)}</span>}
                </span>
              ))}
            </div>
            {drops.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs">
                {drops.map((d) => (
                  <li key={d.pid}>
                    <span className="text-olive"><LineIcon name="down" size="0.75em" className="align-baseline!" /> {p.monthLabel(d.at)}</span>{" "}
                    {t["fin.debt.drop"].replace("{name}", p.nameOf(d.pid)).replace("{amount}", money(d.amount))}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <p className="mt-3 text-xs text-umber">{t["fin.debt.chartNote"]}</p>
      </section>
    </>
  );
}
