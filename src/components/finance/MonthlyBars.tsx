import { useLang } from "@/components/i18n/lang-context";
import { DICT, LANG_HTML } from "@/lib/i18n";

/** Dasbor → Aset / Kewajiban: batang 12 nilai bulanan satu tahun. Hanya bulan terakhir yang tercatat yang berwarna. */
export function MonthlyBars({ values, color, title }: { values: number[]; color: string; title: string }) {
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  const compact = new Intl.NumberFormat(loc, { notation: "compact", maximumFractionDigits: 1 });
  const month = new Intl.DateTimeFormat(loc, { month: "short", timeZone: "UTC" });
  const label = DICT[lang]["fin.barChart"].replace("{x}", title);
  const max = Math.max(...values, 1);
  const last = values.findLastIndex((v) => v > 0);
  const name = (i: number) => month.format(Date.UTC(2000, i, 1));
  return (
    <figure role="img" aria-label={`${label}: ${values.map((v, i) => `${name(i)} ${compact.format(v)}`).join(", ")}`}>
      <figcaption className="mb-3 text-sm font-semibold">{label}</figcaption>
      <div className="flex h-40 items-end gap-1.5 border-b border-fog sm:gap-3">
        {values.map((v, i) => (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            {v > 0 && <span className={`mb-1 whitespace-nowrap text-[11px] tabular-nums ${i === last ? "font-medium" : "text-umber max-md:hidden"}`}>{compact.format(v)}</span>}
            {/* 85%: sisa tinggi untuk angka di atas batang tertinggi */}
            <div className={`w-full max-w-14 rounded-t-sm ${i === last ? "" : "bg-umber/35"}`} style={{ height: `${(v / max) * 85}%`, background: i === last ? color : undefined }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 sm:gap-3">
        {values.map((_, i) => <span key={i} className="flex min-w-0 flex-1 justify-center text-[11px] text-umber">{name(i)}</span>)}
      </div>
    </figure>
  );
}
