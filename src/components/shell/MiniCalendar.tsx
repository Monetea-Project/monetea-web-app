import { LineIcon } from "@/components/LineIcon";
import { TabMark } from "../TabMark";
import { useId, useMemo } from "react";

/** Kalender bulan di sidebar. Panah ‹ › = ganti bulan, « » = ganti tahun. Klik tanggal = pilih tanggal (dipakai form Buku Kas). */
export function MiniCalendar({
  month, locale, todayIso, selected, marked, onMonth, onPick, labels, big,
}: {
  /** di lembar pemilih tanggal: tombol lebih besar, tanpa tautan "Bulan ini" */
  big?: boolean;
  month: string; // "YYYY-MM"
  locale: string;
  todayIso: string; // "YYYY-MM-DD"
  selected: string; // "YYYY-MM-DD" atau ""
  marked: Set<string>; // tanggal "YYYY-MM-DD" yang punya transaksi
  onMonth: (ym: string) => void;
  onPick: (iso: string) => void;
  labels: { prevYear: string; nextYear: string; prevMonth: string; nextMonth: string };
}) {
  const mark = useId(); // kalender sidebar dan pemilih tanggal bisa tampil bersamaan
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1;
  const shift = (dm: number) => {
    const d = new Date(Date.UTC(y, m + dm, 1));
    onMonth(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  };
  const title = useMemo(() => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, m, 1)), [locale, y, m]);
  const weekdays = useMemo(() => {
    const f = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
    return [0, 1, 2, 3, 4, 5, 6].map((i) => f.format(Date.UTC(2024, 0, 1 + i))); // 1 Jan 2024 = Senin
  }, [locale]);
  const cells = useMemo(() => {
    const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7; // Senin = 0
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  }, [y, m]);
  const iso = (d: number) => `${month}-${String(d).padStart(2, "0")}`;
  const nav = `${big ? "h-10 w-10" : "h-6 w-6"} grid place-items-center rounded text-umber hover:bg-hover hover:text-ink`;

  return (
    <div className={`select-none ${big ? "" : "px-3"}`} data-calendar={month} data-day={selected}>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex">
          <button type="button" className={nav} aria-label={labels.prevYear} title={labels.prevYear} onClick={() => shift(-12)}><LineIcon name="left2" /></button>
          <button type="button" className={nav} aria-label={labels.prevMonth} title={labels.prevMonth} onClick={() => shift(-1)}><LineIcon name="left" /></button>
        </div>
        <span className={`${big ? "text-base" : "text-[13px]"} font-semibold capitalize`}>{title}</span>
        <div className="flex">
          <button type="button" className={nav} aria-label={labels.nextMonth} title={labels.nextMonth} onClick={() => shift(1)}><LineIcon name="right" /></button>
          <button type="button" className={nav} aria-label={labels.nextYear} title={labels.nextYear} onClick={() => shift(12)}><LineIcon name="right2" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-umber">
        {weekdays.map((w, i) => <span key={i} className="py-1">{w}</span>)}
      </div>
      <div role="group" aria-label={title} data-days className={`grid grid-cols-7 gap-y-0.5 text-center ${big ? "text-sm" : "text-xs"}`}>
        {cells.map((d, i) =>
          d == null ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => onPick(iso(d))}
              aria-label={iso(d)}
              data-autofocus={iso(d) === selected || undefined}
              aria-current={iso(d) === todayIso ? "date" : undefined}
              className={`relative isolate mx-auto grid ${big ? "h-10 w-10" : "h-7 w-7"} place-items-center rounded-full tabular-nums ${
                iso(d) === selected ? "text-on-brass" : iso(d) === todayIso ? "border border-brass text-ink hover:bg-hover" : "hover:bg-hover"
              }`}
            >
              {iso(d) === selected && <TabMark group={mark} tone="rounded-full bg-brass" />}
              {d}
              {marked.has(iso(d)) && <span aria-hidden className={`absolute bottom-0.5 h-1 w-1 rounded-full ${iso(d) === selected ? "bg-white" : "bg-olive"}`} />}
            </button>
          ),
        )}
      </div>
      {!big && month !== todayIso.slice(0, 7) && (
        <button type="button" className="text-btn mt-2 w-full justify-center" onClick={() => onMonth(todayIso.slice(0, 7))}><span className="inline-block first-letter:uppercase">{new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(0, "month")}</span></button>
      )}
    </div>
  );
}
