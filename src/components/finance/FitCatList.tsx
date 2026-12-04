import { useLayoutEffect, useRef, useState } from "react";
import { DetailRow, HoverDetail } from "@/components/finance/HoverDetail";

/**
 * Daftar "per kategori" di Ringkasan Bulan Ini (Jurnal Umum), dengan garis porsi.
 * Layar lebar (lg): menampilkan kategori SEBANYAK YANG MUAT di kotak (tinggi kotak ditentukan baris kolom, bukan oleh daftar);
 * sisanya jadi satu baris "+N kategori lain" yang rinciannya muncul saat di-hover. Layar sempit: 5 terbesar.
 */
const GAP = 4; // space-y-1

export function FitCatList({ rows, total, tone, lang, money }: { rows: [string, number][]; total: number; tone: "in" | "out"; lang: "en" | "id"; money: (n: number) => string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const ulRef = useRef<HTMLUListElement>(null);
  const [fit, setFit] = useState(5);

  useLayoutEffect(() => {
    const box = boxRef.current, ul = ulRef.current;
    if (!box || !ul) return;
    const measure = () => {
      // hanya bila daftar "melayang" (lg:absolute): tingginya dibatasi kotak
      if (getComputedStyle(ul).position !== "absolute") return setFit(5);
      const li = ul.querySelector("li");
      const rowH = li ? li.getBoundingClientRect().height : 0;
      if (!rowH) return;
      setFit(Math.max(1, Math.floor((box.clientHeight + GAP) / (rowH + GAP))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [rows.length]);

  // muat semua → tampil semua; tidak muat → (fit − 1) baris + baris "+N kategori lain"
  const shown = rows.length <= fit ? rows : rows.slice(0, Math.max(0, fit - 1));
  const rest = rows.slice(shown.length);
  const restSum = rest.reduce((s, [, v]) => s + v, 0);
  const bar = tone === "in" ? "bg-olive" : "bg-red-800";
  const id = lang === "id";

  return (
    <div ref={boxRef} className="mb-1.5 mt-1 lg:relative lg:min-h-12 lg:flex-1">
      <ul ref={ulRef} className="space-y-1 lg:absolute lg:inset-x-0 lg:top-0">
        {shown.map(([c, v]) => (
          <li key={c}>
            <span className="flex justify-between gap-2"><span className="min-w-0 truncate">{c}</span><b className="font-semibold tabular-nums">{money(v)}</b></span>
            <span aria-hidden className="mt-0.5 block h-[3px] rounded-full bg-fog/60"><span className={`block h-full rounded-full ${bar} opacity-70`} style={{ width: `${total > 0 ? Math.max(2, (v / total) * 100) : 0}%` }} /></span>
          </li>
        ))}
        {rest.length > 0 && (
          <li>
            <HoverDetail
              bare
              className="w-full"
              align="left"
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
    </div>
  );
}
