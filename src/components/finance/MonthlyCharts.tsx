import { useLang } from "@/components/i18n/lang-context";
import { DICT, LANG_HTML } from "@/lib/i18n";

// Dua grafik kecil berdampingan untuk 12 nilai bulanan satu tahun (Aset / Kewajiban di dashboard /finance):
// diagram BATANG (nilai tiap bulan) dan diagram GARIS (arah pertumbuhannya). Bulan tanpa catatan = 0 / titik tidak digambar.
export function MonthlyCharts({ values, color, title }: { values: number[]; color: string; title: string }) {
  const { lang } = useLang();
  const t = DICT[lang];
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  const compact = new Intl.NumberFormat(loc, { notation: "compact", maximumFractionDigits: 1 });
  const month = new Intl.DateTimeFormat(loc, { month: "narrow", timeZone: "UTC" });
  const bar = t["fin.barChart"].replace("{x}", title);
  const line = t["fin.lineChart"].replace("{x}", title);

  const W = 480, H = 200, PAD_L = 48, PAD_B = 26, PAD_T = 12;
  const max = Math.max(...values, 1);
  const innerH = H - PAD_B - PAD_T;
  const slot = (W - PAD_L) / 12;
  const yOf = (v: number) => PAD_T + innerH - (v / max) * innerH;
  const ticks = [0, 0.5, 1];

  const frame = (
    <>
      {ticks.map((k) => (
        <g key={k}>
          <line x1={PAD_L} x2={W} y1={yOf(max * k)} y2={yOf(max * k)} stroke="currentColor" strokeOpacity={0.15} />
          <text x={PAD_L - 6} y={yOf(max * k) + 4} textAnchor="end" fontSize={11} fill="currentColor" opacity={0.7}>{compact.format(max * k)}</text>
        </g>
      ))}
      {values.map((_, i) => (
        <text key={i} x={PAD_L + slot * i + slot / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="currentColor" opacity={0.75}>
          {month.format(Date.UTC(2000, i, 1))}
        </text>
      ))}
    </>
  );

  // garis hanya menyambung bulan yang punya nilai
  const pts = values.map((v, i) => (v > 0 ? `${PAD_L + slot * i + slot / 2},${yOf(v)}` : null)).filter(Boolean) as string[];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <figure>
        <figcaption className="mb-1 text-xs font-semibold text-umber">{bar}</figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={bar}>
          {frame}
          {values.map((v, i) =>
            v > 0 ? <rect key={i} x={PAD_L + slot * i + slot * 0.18} y={yOf(v)} width={slot * 0.64} height={PAD_T + innerH - yOf(v)} fill={color} opacity={0.85} /> : null,
          )}
        </svg>
      </figure>
      <figure>
        <figcaption className="mb-1 text-xs font-semibold text-umber">{line}</figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={line}>
          {frame}
          {pts.length > 1 && <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />}
          {values.map((v, i) => (v > 0 ? <circle key={i} cx={PAD_L + slot * i + slot / 2} cy={yOf(v)} r={4} fill={color} /> : null))}
        </svg>
      </figure>
    </div>
  );
}
