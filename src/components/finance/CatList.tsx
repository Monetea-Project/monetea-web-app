import { DetailRow, HoverDetail } from "@/components/finance/HoverDetail";

/** Daftar "per kategori" di Ringkasan Bulan Ini (Jurnal Umum), dengan garis porsi. Paling banyak MAX baris; sisanya jadi satu baris "+N kategori lain" yang bisa dirinci. */
const MAX = 6;

export function CatList({ rows, total, tone, lang, money }: { rows: [string, number][]; total: number; tone: "in" | "out"; lang: "en" | "id"; money: (n: number) => string }) {
  const shown = rows.length <= MAX ? rows : rows.slice(0, MAX - 1);
  const rest = rows.slice(shown.length);
  const restSum = rest.reduce((s, [, v]) => s + v, 0);
  const bar = tone === "in" ? "bg-olive" : "bg-red-800";
  const id = lang === "id";

  return (
    <ul className="space-y-2">
      {shown.map(([c, v]) => (
        <li key={c}>
          <span className="flex justify-between gap-2"><span className="min-w-0 truncate">{c}</span><span className="tabular-nums">{money(v)}</span></span>
          <span aria-hidden className="mt-1 block h-[3px] rounded-full bg-fog/60"><span className={`block h-full rounded-full ${bar} opacity-70`} style={{ width: `${total > 0 ? Math.max(2, (v / total) * 100) : 0}%` }} /></span>
        </li>
      ))}
      {rest.length > 0 && (
        <li>
          <HoverDetail
            bare
            className="w-full"
            detail={<>{rest.map(([c, v]) => <DetailRow key={c} label={c} value={money(v)} />)}<DetailRow strong label={id ? "Jumlah" : "Sum"} value={money(restSum)} /></>}
          >
            <span className="flex justify-between gap-2 text-umber">
              <span className="min-w-0 truncate border-b border-dotted border-umber/60">{id ? `+${rest.length} kategori lain` : `+${rest.length} more categories`}</span>
              <span className="tabular-nums">{money(restSum)}</span>
            </span>
          </HoverDetail>
        </li>
      )}
      {rows.length === 0 && <li className="text-umber/70">—</li>}
    </ul>
  );
}
