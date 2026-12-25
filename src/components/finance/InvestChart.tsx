import { useId, useRef, useState, useEffect, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LANG_HTML } from "@/lib/i18n";
import { TabMark } from "../TabMark";

type Txt = { en: string; id: string };
/** jumlah bulan; 0 = semua */
export type Range = 1 | 3 | 6 | 12 | 0;
const RANGES: [Range, Txt][] = [[1, { en: "1M", id: "1B" }], [3, { en: "3M", id: "3B" }], [6, { en: "6M", id: "6B" }], [12, { en: "1Y", id: "1T" }], [0, { en: "All", id: "Semua" }]];
/** 1B = akhir bulan lalu → akhir bulan ini (2 titik), supaya perubahan sebulan tetap tergambar */
export const lastOf = <T,>(all: T[], r: Range) => (r ? all.slice(-(r === 1 ? 2 : r)) : all);

export function RangePicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const { lang } = useLang();
  return (
    <div role="group" aria-label={lang === "id" ? "Rentang" : "Range"} className="flex gap-1">
      {RANGES.map(([k, lab]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`rounded px-3 py-1 text-[13px] transition-colors duration-150 max-md:py-2 ${value === k ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}>
          {value === k && <TabMark group="invest-range" />}
          {lang === "id" ? lab.id : lab.en}
        </button>
      ))}
    </div>
  );
}

/** angka sumbu yang bulat, dari sedikit di bawah nilai terkecil sampai sedikit di atas yang terbesar */
function axis(lo: number, hi: number) {
  const raw = (hi - lo || Math.abs(hi) || 1) / 3, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw)! * p;
  const from = Math.floor(lo / step), to = Math.max(from + 1, Math.ceil(hi / step));
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}

export type Series = { key: string; name: string; color: string; vals: (number | null)[]; dash?: boolean };
const EASE_OUT = "cubic-bezier(0.33, 1, 0.68, 1)";
const TIP_W = 208, L = 52, R = 10, T = 12, B = 26;

/**
 * Grafik garis per akhir bulan. `gap` = warnai jarak antara garis pertama (nilai) dan kedua (modal): hijau untung, merah rugi.
 * Lebarnya diukur, bukan diskalakan, supaya tulisan tetap terbaca di HP. Kursor, sentuhan, atau panah kiri/kanan memilih bulan.
 */
export function InvestChart({ months, series, label, monthLabel, money, gap, zero, focus, onFocus, foot }: {
  months: string[];
  series: Series[];
  label: string;
  monthLabel: (ym: string) => string;
  money: (n: number) => string;
  gap?: boolean;
  /** sumbu mulai dari nol */
  zero?: boolean;
  focus?: string | null;
  onFocus?: (key: string | null) => void;
  /** baris terakhir kotak rincian untuk bulan ke-i */
  foot?: (i: number) => ReactNode;
}) {
  const { lang } = useLang();
  const compact = new Intl.NumberFormat(lang === "en" ? "en-GB" : LANG_HTML[lang], { notation: "compact", maximumFractionDigits: 2 });
  const id = useId().replace(/:/g, "");
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  // `at` menyimpan bulan terakhir supaya kotak rincian memudar di tempatnya; `glide` = pindah dari bulan lain, bukan baru muncul
  const [tip, setTip] = useState({ at: 0, on: false, glide: false });
  const n = months.length;
  const show = (i: number | null) => setTip((t) => (i == null ? { ...t, on: false } : { at: Math.max(0, Math.min(n - 1, i)), on: true, glide: t.on }));

  const H = w < 480 ? 200 : 260;
  const nums = series.flatMap((s) => s.vals.filter((v): v is number => v != null));
  const ticks = axis(Math.min(...(nums.length ? nums : [0]), ...(zero ? [0] : [])), Math.max(...(nums.length ? nums : [0]), ...(zero ? [0] : [])));
  const lo = ticks[0], hi = ticks.at(-1)!;
  const x = (i: number) => L + ((w - L - R) * i) / Math.max(1, n - 1);
  const y = (v: number) => T + (H - T - B) * ((hi - v) / (hi - lo));
  const path = (vals: (number | null)[]) => vals.map((v, i) => (v == null ? "" : `${i && vals[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join("");
  const every = Math.ceil(n / Math.max(2, Math.floor((w - L - R) / 64)));
  const at = Math.min(tip.at, n - 1);
  const fade = { opacity: tip.on ? 1 : 0, transition: `opacity 180ms ${EASE_OUT}` };
  const move = (transform: string) => ({ transform, transition: tip.glide ? `transform 320ms ${EASE_OUT}` : "none" });
  const tipX = Math.max(0, Math.min(w - TIP_W, x(at) > w / 2 ? x(at) - TIP_W - 14 : x(at) + 14));

  const pick = (e: PointerEvent) => show(Math.round(((e.clientX - box.current!.getBoundingClientRect().left - L) / (w - L - R)) * (n - 1)));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && tip.on) return show(null);
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    show(tip.on ? at + (e.key === "ArrowRight" ? 1 : -1) : n - 1);
  };
  const base = gap ? path(series[1].vals) : "";
  const right = x(n - 1), left = x(0);

  return (
    <div
      ref={box} role="group" aria-label={label} tabIndex={0} className="relative touch-pan-y overflow-x-clip rounded outline-offset-4"
      onPointerDown={pick} onPointerMove={pick} onPointerCancel={() => show(null)}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") show(null); }}
      onKeyDown={onKey} onBlur={() => show(null)}
    >
      <svg aria-hidden width={w} height={H} viewBox={`0 0 ${w} ${H}`} className="block max-w-full">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke="currentColor" className="text-fog" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize={11} className="fill-umber tabular-nums">{compact.format(v)}</text>
          </g>
        ))}
        {months.map((m, i) => (n - 1 - i) % every === 0 && (
          <text key={m} x={x(i)} y={H - 6} textAnchor={i === n - 1 ? "end" : "middle"} fontSize={11} className="fill-umber">{monthLabel(m)}</text>
        ))}
        {gap && (
          <>
            <clipPath id={`${id}u`}><path d={`${base}L${right} 0L${left} 0Z`} /></clipPath>
            <clipPath id={`${id}d`}><path d={`${base}L${right} ${H}L${left} ${H}Z`} /></clipPath>
            {([["u", H, "text-olive"], ["d", 0, "text-red-800"]] as const).map(([k, edge, cls]) => (
              <path key={k} clipPath={`url(#${id}${k})`} d={`${path(series[0].vals)}L${right} ${edge}L${left} ${edge}Z`} fill="currentColor" fillOpacity={0.28} className={cls} />
            ))}
          </>
        )}
        <g style={fade}><line y1={T} y2={H - B} stroke="currentColor" strokeOpacity={0.5} className="text-umber" style={move(`translateX(${x(at)}px)`)} /></g>
        {series.map((s) => {
          const d = path(s.vals), last = s.vals.findLastIndex((v) => v != null), on = focus === s.key;
          return (
            <g key={s.key} opacity={focus && !on ? 0.2 : 1} className="transition-opacity duration-150">
              {onFocus && <path d={d} fill="none" stroke="transparent" strokeWidth={12} onPointerEnter={() => onFocus(s.key)} onPointerLeave={() => onFocus(null)} />}
              <path d={d} fill="none" stroke={s.color} strokeWidth={s.dash ? 1.5 : on ? 2.75 : 2} strokeDasharray={s.dash ? "5 5" : undefined} strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />
              {!s.dash && last >= 0 && <circle cx={x(last)} cy={y(s.vals[last]!)} r={4} fill={gap ? "var(--color-brass)" : s.color} pointerEvents="none" />}
              {s.vals[at] != null && <g style={fade} pointerEvents="none"><circle r={4.5} className="fill-paper" stroke={s.color} strokeWidth={2} style={move(`translate(${x(at)}px, ${y(s.vals[at]!)}px)`)} /></g>}
            </g>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute left-0 top-1 z-10" style={{ width: TIP_W, ...move(`translateX(${tipX}px)`) }}>
        <div
          role="status" data-chart-tip className="rounded-lg border border-fog bg-paper px-3 py-2.5 text-xs shadow-xl"
          style={{ opacity: tip.on ? 1 : 0, transform: tip.on ? "none" : "translateY(6px) scale(0.97)", transition: `opacity 180ms ${EASE_OUT}, transform 260ms ${EASE_OUT}` }}
        >
          {tip.on || tip.glide ? (
            <>
              <p className="mb-1.5 text-umber">{monthLabel(months[at])}</p>
              {series.filter((s) => s.vals[at] != null).sort((a, b) => (gap ? 0 : b.vals[at]! - a.vals[at]!)).map((s) => (
                <p key={s.key} className={`flex items-center gap-2 py-0.5 ${focus && focus !== s.key ? "opacity-40" : ""}`}>
                  <span aria-hidden className={`w-3 shrink-0 border-t-2 ${s.dash ? "border-dashed" : ""}`} style={{ borderColor: s.color }} />
                  <span className="min-w-0 flex-1 truncate text-umber">{s.name}</span>
                  <span className="tabular-nums text-ink">{money(s.vals[at]!)}</span>
                </p>
              ))}
              {foot?.(at)}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
