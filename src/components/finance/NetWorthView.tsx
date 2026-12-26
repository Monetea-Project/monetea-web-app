import type { ReactNode } from "react";
import { LANG_HTML, type DictKey } from "@/lib/i18n";
import { useLang } from "@/components/i18n/lang-context";
import type { NwChange } from "@/lib/finance-networth";
import { DetailRow, HoverDetail } from "./HoverDetail";

/** a/l null = bulan itu belum ada pos (titik kosong, garis terputus) */
type Point = { m: string; a: number | null; l: number | null };
type LinePt = { key: string; v: number | null; faded?: boolean; detail: ReactNode };

/**
 * Grafik garis sederhana: sumbu-x = kolom sama lebar, sumbu-y = rentang nilai (+ruang 12%), garis nol putus-putus bila
 * rentangnya melewati nol. Titik hijau/merah per tanda nilai; hover/tap kolom untuk rinciannya. Nilai null = garis terputus.
 * Angka tertinggi & terendah ada di tepi kiri, di luar jalur garis.
 */
function LineTrend({ pts, labels, h, money, empty }: { pts: LinePt[]; labels: string[]; h: number; money: (n: number) => string; /** keterangan selama datanya belum cukup */ empty: string }) {
  const { lang } = useLang();
  const compact = new Intl.NumberFormat(LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang], { notation: "compact", maximumFractionDigits: 1 });
  const vals = pts.flatMap((x) => (x.v === null ? [] : [x.v]));
  // satu titik belum bisa jadi garis: tampilkan angkanya, bukan sumbu kosong
  if (vals.length < 2) return (
    <div className="grid place-content-center gap-1 rounded-xl bg-fog/20 px-4 text-center" style={{ height: h }}>
      {vals.length === 1 && <strong className={`text-xl tabular-nums ${vals[0] < 0 ? "text-red-800" : ""}`}>{money(vals[0])}</strong>}
      <span className="text-xs text-umber">{empty}</span>
    </div>
  );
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
    <div className="pl-16">
    <div className="relative" style={{ height: h }}>
      {(min === max ? [max] : [max, min]).map((v) => (
        <span key={v} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-fog/60" style={{ top: `${y(v)}%` }}>
          <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-2 text-xs tabular-nums text-umber">{compact.format(v)}</span>
        </span>
      ))}
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {lo < 0 && hi > 0 && <line x1={0} x2={100} y1={y(0)} y2={y(0)} stroke="currentColor" className="text-umber/50" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        <path d={d} fill="none" stroke="currentColor" className="text-olive" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute inset-0 flex">
        {pts.map((p, i) => (
          <div key={p.key} className="relative min-w-0 flex-1">
            {p.v !== null && (
              <>
                <HoverDetail bare detail={p.detail}>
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
      {/* sempit: label selang-seling, dihitung dari yang terakhir */}
      <div className="mt-1 flex">
        {pts.map((p, i) => (
          <span key={p.key} className={`flex min-w-0 flex-1 justify-center whitespace-nowrap text-xs ${p.v === null ? "text-umber/50" : "text-umber"} ${(pts.length - 1 - i) % 2 ? "@max-5xl:invisible" : ""}`}>{labels[i]}</span>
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
  const { t, change: c } = p;
  const minus = (n: number, f: (x: number) => string) => (n < 0 ? "−" : "") + f(Math.abs(n));
  const money = (n: number) => minus(n, p.money);
  const pct = (n: number) => minus(n, p.pct);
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
      <span className="mt-2 block text-xs text-umber">{t["fin.nw.txNote"]}</span>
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
      value: solv === null ? "—" : pct(solv),
      tone: solv === null ? "" : solv < 0 ? "text-red-800" : solv < 0.5 ? "text-brass" : "text-olive",
      note: t["fin.nw.solvNote"],
      detail: <><DetailRow label={t["fin.netWorth"]} value={money(nw)} /><DetailRow label={`÷ ${t["fin.assets"]}`} value={money(p.assets)} /><DetailRow strong label={t["fin.nw.solv"]} value={solv === null ? "—" : pct(solv)} /></>,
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
      note: old ? t["fin.nw.growthNote"].replace("{month}", p.monthLabel(old.m)) : t["fin.nw.growthNone"],
      detail: old ? <><DetailRow label={`${t["fin.netWorth"]} · ${p.monthLabel(p.month)}`} value={money(nw)} /><DetailRow label={`− ${p.monthLabel(old.m)}`} value={money(old.a - old.l)} /><DetailRow strong label={t["fin.nw.growth"]} value={growth === null ? "—" : signed(growth)} /></> : "—",
    },
  ];

  return (
    <div className="@container">
      <p className="text-xs text-umber">{t["fin.nw.equity"]}</p>

      {/* satu grid 2 × 2, jadi tepi kolom dan tinggi kartu tiap baris selalu sama. 1. dua grafik garis: 12 bulan · 10 tahun (angka lengkap di tooltip) */}
      <div className="mt-4 grid gap-4 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="min-w-0 border border-fog p-4 rounded-2xl">
          <h2 className="text-sm font-semibold">{t["fin.nw.trend"]}</h2>
          <div className="mt-3">
            <LineTrend pts={monthPts} labels={p.trend.map((x, i) => p.monthShort(x.m) + (i === 0 || x.m.endsWith("-01") ? ` ${x.m.slice(2, 4)}` : ""))} h={180} money={money} empty={t["fin.nw.trendEmpty"]} />
          </div>
          {monthPts.filter((x) => x.v !== null).length > 1 && <p className="mt-2 text-xs text-umber">{t["fin.nw.trendNote"]}</p>}
        </section>

        <section className="min-w-0 border border-fog p-4 rounded-2xl">
          <h2 className="text-sm font-semibold">{t["fin.nw.yearly"]}</h2>
          <div className="mt-3">
            <LineTrend pts={yearPts} labels={years.map((x) => x.y + (x.partial ? "*" : ""))} h={180} money={money} empty={t["fin.nw.yearOne"]} />
          </div>
          {withData > 1 && <p className="mt-2 text-xs text-umber">{t["fin.nw.yearlyNote"]}</p>}
        </section>

        {/* 2. laporan perubahan kekayaan bersih (= perubahan ekuitas) */}
        <section className="flex min-w-0 flex-col border border-fog p-4 rounded-2xl">
          <h2 className="text-sm font-semibold">{t["fin.nw.change"].replace("{month}", p.monthLabel(p.month))}</h2>
          <dl className="mt-3 flex flex-1 flex-col text-sm tabular-nums">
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
            <div className="flex items-baseline justify-between gap-3 mt-auto border-t-[3px] border-double border-umber pt-2 font-semibold">
              <dt>{t["fin.nw.end"]}</dt>
              <dd className={c.end < 0 ? "text-red-800" : ""}>{money(c.end)}</dd>
            </div>
          </dl>
        </section>

        {/* 3. rasio kesehatan neraca */}
        <section className="min-w-0 border border-fog p-4 rounded-2xl">
          <h2 className="text-sm font-semibold">{t["fin.nw.ratios"]}</h2>
          <dl className="mt-2 divide-y divide-fog text-sm">
            {ratios.map((r) => (
              <div key={r.k} className="flex items-baseline justify-between gap-6 py-2">
                <dt className="min-w-0">{t[r.k]}<span className="block text-xs text-umber">{r.note}</span></dt>
                <dd className={`shrink-0 text-base font-medium tabular-nums ${r.tone}`}><HoverDetail title={t[r.k]} detail={r.detail}>{r.value}</HoverDetail></dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
