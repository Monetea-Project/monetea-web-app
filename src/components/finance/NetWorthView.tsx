import type { ReactNode } from "react";
import type { DictKey } from "@/lib/i18n";
import type { NwChange } from "@/lib/finance-networth";
import { DetailRow, HoverDetail } from "./HoverDetail";

/** a/l null = bulan itu belum ada pos (titik kosong, garis terputus) */
type Point = { m: string; a: number | null; l: number | null };
type LinePt = { key: string; v: number | null; faded?: boolean; detail: ReactNode };

/**
 * Grafik garis sederhana: sumbu-x = kolom sama lebar, sumbu-y = rentang nilai (+ruang 12%), garis nol putus-putus bila
 * rentangnya melewati nol. Titik hijau/merah per tanda nilai; hover/tap kolom untuk rinciannya. Nilai null = garis terputus.
 */
function LineTrend({ pts, h, money }: { pts: LinePt[]; h: number; money: (n: number) => string }) {
  const vals = pts.flatMap((x) => (x.v === null ? [] : [x.v]));
  if (!vals.length) return null;
  const min = Math.min(...vals), max = Math.max(...vals);
  const pad = (max - min) * 0.12 || Math.abs(max) * 0.12 || 1;
  const lo = min - pad, hi = max + pad;
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
  const x = (i: number) => ((i + 0.5) / pts.length) * 100;
  let d = "", pen = false;
  pts.forEach((p, i) => {
    if (p.v === null) { pen = false; return; }
    d += `${pen ? "L" : "M"}${x(i)} ${y(p.v)} `;
    pen = true;
  });
  return (
    <div className="relative" style={{ height: h }}>
      <span className="pointer-events-none absolute left-0 top-0 text-[10px] tabular-nums text-umber">{money(max)}</span>
      {min !== max && <span className="pointer-events-none absolute bottom-0 left-0 text-[10px] tabular-nums text-umber">{money(min)}</span>}
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {lo < 0 && hi > 0 && <line x1={0} x2={100} y1={y(0)} y2={y(0)} stroke="currentColor" className="text-umber/50" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        <path d={d} fill="none" stroke="currentColor" className="text-olive" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute inset-0 flex">
        {pts.map((p, i) => (
          <div key={p.key} className="relative min-w-0 flex-1">
            {p.v !== null && (
              <>
                <HoverDetail bare align={i < pts.length / 2 ? "left" : "right"} detail={p.detail}>
                  <span className="block rounded-sm hover:bg-fog/20" style={{ height: h }} />
                </HoverDetail>
                <span
                  className={`pointer-events-none absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper ${p.v < 0 ? "bg-red-800" : "bg-olive"} ${p.faded ? "opacity-50" : ""}`}
                  style={{ top: `${y(p.v)}%` }}
                />
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Tab Kekayaan Bersih (= ekuitas pribadi): grafik 12 bulan, laporan perubahan bulan terpilih, dan rasio kesehatan neraca.
 * Semua angka dihitung pemanggil (lib/finance-networth.ts + posisi Wealth); komponen ini hanya menampilkan.
 */
export function NetWorthView(p: {
  t: Record<DictKey, string>;
  money: (n: number) => string;
  pct: (r: number) => string;
  /** "Des 2026" */
  monthLabel: (ym: string) => string;
  monthShort: (ym: string) => string;
  trend: Point[];
  /** posisi akhir tiap tahun (Desember; tahun berjalan = bulan terpilih, partial = belum Desember) */
  yearly: { y: string; m: string; a: number | null; l: number | null; partial: boolean }[];
  change: NwChange;
  month: string;
  assets: number;
  liabilities: number;
  /** kas dapat dipakai (aset lancar − saldo minimum) */
  usable: number;
  /** aset lancar + investasi */
  liquid: number;
  avgExpense: { value: number; months: number };
}) {
  const { t, money, change: c } = p;
  const nw = p.assets - p.liabilities;
  const signed = (v: number) => (v === 0 ? money(0) : (v > 0 ? "+" : "−") + money(Math.abs(v)));
  const tone = (v: number) => (v > 0 ? "text-olive" : v < 0 ? "text-red-800" : "text-umber");

  // ── grafik garis 12 bulan (bulan tanpa data = kosong) ──
  const monthPts: LinePt[] = p.trend.map((x) => ({
    key: x.m,
    v: x.a === null || x.l === null ? null : x.a - x.l,
    detail: x.a === null || x.l === null ? null : (
      <>
        <span className="mb-1 block font-semibold">{p.monthLabel(x.m)}</span>
        <DetailRow label={t["fin.assets"]} value={money(x.a)} />
        <DetailRow label={`− ${t["fin.liabilities"]}`} value={money(x.l)} />
        <DetailRow strong label={t["fin.w.equity"]} value={money(x.a - x.l)} />
      </>
    ),
  }));

  // ── grafik garis tahunan; selisih vs tahun sebelumnya (persen hanya bila tahun lalu positif) ──
  // pembanding = tahun sebelumnya yang punya data (tahun kosong dilewati)
  let last: { y: string; v: number } | null = null;
  const years = p.yearly.map((x) => {
    if (x.a === null || x.l === null) return { ...x, a: 0, l: 0, v: null, prevY: null, d: null, r: null };
    const v = x.a - x.l;
    const prev = last;
    last = { y: x.y, v };
    const d = prev ? v - prev.v : null;
    return { ...x, a: x.a, l: x.l, v, prevY: prev?.y ?? null, d, r: d !== null && prev!.v > 0 ? d / prev!.v : null };
  });
  const withData = years.filter((x) => x.v !== null).length;
  const signedPct = (r: number) => (r > 0 ? "+" : r < 0 ? "−" : "") + p.pct(Math.abs(r));
  const delta = (x: (typeof years)[number]) => (x.d === null ? "" : `${signed(x.d)}${x.r !== null ? ` (${signedPct(x.r)})` : ""}`);
  const yearPts: LinePt[] = years.map((x) => ({
    key: x.y,
    v: x.v,
    faded: x.partial,
    detail: x.v === null ? null : (
      <>
        <span className="mb-1 block font-semibold">{x.partial ? `${x.y} · ${t["fin.nw.ytd"].replace("{month}", p.monthLabel(x.m))}` : p.monthLabel(x.m)}</span>
        <DetailRow label={t["fin.assets"]} value={money(x.a)} />
        <DetailRow label={`− ${t["fin.liabilities"]}`} value={money(x.l)} />
        <DetailRow strong label={t["fin.w.equity"]} value={money(x.v)} />
        {x.d !== null && <DetailRow label={t["fin.nw.vsPrev"].replace("{year}", x.prevY ?? "")} value={delta(x)} />}
      </>
    ),
  }));

  // ── laporan perubahan: baris nol disembunyikan (kecuali transaksi) ──
  const txDetail = (
    <>
      <span className="mb-1 block font-semibold">{t["fin.nw.tx"]}</span>
      {([["fin.nw.income", c.tx.income], ["fin.nw.expense", c.tx.expense], ["fin.nw.debtNew", c.tx.debtNew], ["fin.nw.debtCost", c.tx.debtCost], ["fin.nw.other", c.tx.other]] as [DictKey, number][])
        .filter(([, v]) => v !== 0)
        .map(([k, v]) => <DetailRow key={k} label={t[k]} value={signed(v)} />)}
      <DetailRow strong label={t["fin.debt.total"]} value={signed(c.tx.total)} />
      <span className="mt-2 block text-[0.68rem] text-umber">{t["fin.nw.txNote"]}</span>
    </>
  );
  const lines: [DictKey, number, DictKey | null, ReactNode?][] = [
    ["fin.nw.tx", c.tx.total, null, txDetail],
    ["fin.nw.revalue", c.revalue, "fin.nw.revalueNote"],
    ["fin.nw.cashFix", c.cashFix, "fin.nw.cashFixNote"],
    ["fin.nw.debtFix", c.debtFix, "fin.nw.debtFixNote"],
    ["fin.nw.added", c.added, "fin.nw.addedNote"],
    ["fin.nw.closed", c.closed, "fin.nw.closedNote"],
  ];

  // ── rasio ──
  const solv = p.assets > 0 ? nw / p.assets : null;
  const emerg = p.avgExpense.value > 0 ? p.usable / p.avgExpense.value : null;
  const liq = nw > 0 ? p.liquid / nw : null;
  // pembanding "12 bulan": bulan pertama di jendela yang punya data (bukan bulan terpilih itu sendiri)
  const first = p.trend.find((x) => x.a !== null && x.l !== null && x.m !== p.month);
  const old = first ? { m: first.m, a: first.a!, l: first.l! } : null;
  const growth = old ? nw - (old.a - old.l) : null;
  const ratios: { k: DictKey; value: string; tone: string; note: string; detail: ReactNode }[] = [
    {
      k: "fin.nw.solv",
      value: solv === null ? "—" : p.pct(solv),
      tone: solv === null ? "" : solv < 0 ? "text-red-800" : solv < 0.5 ? "text-brass" : "text-olive",
      note: t["fin.nw.solvNote"],
      detail: <><DetailRow label={t["fin.netWorth"]} value={money(nw)} /><DetailRow label={`÷ ${t["fin.assets"]}`} value={money(p.assets)} /><DetailRow strong label={t["fin.nw.solv"]} value={solv === null ? "—" : p.pct(solv)} /></>,
    },
    {
      k: "fin.nw.emerg",
      value: emerg === null ? "—" : t["fin.nw.months"].replace("{n}", emerg.toFixed(1).replace(".", t["fin.nw.dec"])),
      tone: emerg === null ? "" : emerg < 1 ? "text-red-800" : emerg < 3 ? "text-brass" : "text-olive",
      note: t["fin.nw.emergNote"],
      detail: <><DetailRow label={t["fin.w.usable"]} value={money(p.usable)} /><DetailRow label={`÷ ${t["fin.nw.avgExp"].replace("{n}", String(p.avgExpense.months))}`} value={money(p.avgExpense.value)} /><DetailRow strong label={t["fin.nw.emerg"]} value={emerg === null ? "—" : emerg.toFixed(1)} /></>,
    },
    {
      k: "fin.nw.liquid",
      value: liq === null ? "—" : p.pct(liq),
      tone: liq === null ? "" : liq >= 0.15 ? "text-olive" : "text-brass",
      note: liq === null ? t["fin.nw.negNw"] : t["fin.nw.liquidNote"],
      detail: <><DetailRow label={t["fin.nw.liquidSum"]} value={money(p.liquid)} /><DetailRow label={`÷ ${t["fin.netWorth"]}`} value={money(nw)} /><DetailRow strong label={t["fin.nw.liquid"]} value={liq === null ? "—" : p.pct(liq)} /></>,
    },
    {
      k: "fin.nw.growth",
      value: growth === null ? "—" : signed(growth),
      tone: growth === null ? "" : tone(growth),
      note: old ? t["fin.nw.growthNote"].replace("{month}", p.monthLabel(old.m)) : "—",
      detail: old ? <><DetailRow label={`${t["fin.netWorth"]} · ${p.monthLabel(p.month)}`} value={money(nw)} /><DetailRow label={`− ${p.monthLabel(old.m)}`} value={money(old.a - old.l)} /><DetailRow strong label={t["fin.nw.growth"]} value={growth === null ? "—" : signed(growth)} /></> : "—",
    },
  ];

  return (
    <>
      <p className="text-xs text-umber">{t["fin.nw.equity"]}</p>

      {/* 1. dua grafik garis berdampingan: 12 bulan · 10 tahun (angka lengkap di tooltip) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="border border-fog p-4">
          <h3 className="kicker !text-[0.62rem]">{t["fin.nw.trend"]}</h3>
          <div className="mt-3">
            <LineTrend pts={monthPts} h={110} money={money} />
          </div>
          <div className="mt-1 flex">
            {p.trend.map((x, i) => (
              <span key={x.m} className={`min-w-0 flex-1 truncate text-center text-[10px] ${x.a === null ? "text-umber/50" : "text-umber"}`}>
                {p.monthShort(x.m)}{i === 0 || x.m.endsWith("-01") ? ` ${x.m.slice(2, 4)}` : ""}
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs text-umber">{t["fin.nw.trendNote"]}</p>
        </section>

        <section className="border border-fog p-4">
          <h3 className="kicker !text-[0.62rem]">{t["fin.nw.yearly"]}</h3>
          <div className="mt-3">
            <LineTrend pts={yearPts} h={110} money={money} />
          </div>
          <div className="mt-1 flex">
            {years.map((x) => (
              <span key={x.y} className={`min-w-0 flex-1 truncate text-center text-[10px] ${x.v === null ? "text-umber/50" : x.d === null ? "text-umber" : tone(x.d)}`}>
                {x.y}{x.partial ? "*" : ""}
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs text-umber">
            {t["fin.nw.yearlyNote"]}{withData === 1 ? ` ${t["fin.nw.yearOne"]}` : ""}
          </p>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* 2. laporan perubahan kekayaan bersih (= perubahan ekuitas) */}
        <section className="border border-fog p-4">
          <h3 className="kicker !text-[0.62rem]">{t["fin.nw.change"].replace("{month}", p.monthLabel(p.month))}</h3>
          <dl className="mt-3 text-sm tabular-nums">
            <div className="flex items-baseline justify-between gap-3 py-1">
              <dt>{t["fin.nw.start"]}</dt>
              <dd className={`font-semibold ${c.start < 0 ? "text-red-800" : ""}`}>{money(c.start)}</dd>
            </div>
            {lines.filter(([k, v]) => v !== 0 || k === "fin.nw.tx").map(([k, v, note, detail]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 border-t border-fog/60 py-1.5">
                <dt className="min-w-0">
                  <span className="block">{t[k]}</span>
                  {note && <span className="block text-xs text-umber">{t[note]}</span>}
                </dt>
                <dd className={tone(v)}>{detail ? <HoverDetail detail={detail}>{signed(v)}</HoverDetail> : signed(v)}</dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 border-t-2 border-fog py-1.5 font-bold">
              <dt>{t["fin.nw.end"]}</dt>
              <dd className={c.end < 0 ? "text-red-800" : ""}>{money(c.end)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-umber">{t["fin.nw.changeNote"].replace("{d}", signed(c.end - c.start))}</p>
        </section>

        {/* 3. rasio kesehatan neraca */}
        <section>
          <h3 className="kicker !text-[0.62rem] mb-3">{t["fin.nw.ratios"]}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {ratios.map((r) => (
              <div key={r.k} className="border border-fog p-3">
                <p className="kicker !text-[0.62rem]">{t[r.k]}</p>
                <p className={`mt-1 font-display text-xl font-black tabular-nums ${r.tone}`}>
                  <HoverDetail title={t[r.k]} align="left" detail={r.detail}>{r.value}</HoverDetail>
                </p>
                <p className="mt-0.5 text-xs text-umber">{r.note}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
