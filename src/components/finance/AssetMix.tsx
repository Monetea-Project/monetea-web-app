import { Roll } from "../Roll";
import { Caret } from "../Fold";
import { useState, type CSSProperties } from "react";

// Kekayaan → Aset: KOMPOSISI ASET. Kiri = diagram donat per golongan aset (nilai jual); kanan = ringkasan tiap golongan
// (nilai, porsi, jumlah pos). Arahkan kursor ke irisan / baris untuk menyorot pasangannya; klik baris = rincian pos di bawahnya.

export type MixItem = { key: string; label: string; value: number; color: string; /** pos di golongan ini */ items: { key: string; label: string; value: number }[] };

export function AssetMix({ title, note, items, total, money, pct, posLabel, totalLabel }: {
  title: string;
  note: string;
  items: MixItem[];
  total: number;
  money: (n: number) => string;
  /** 0–1 → "46,4%" */
  pct: (n: number) => string;
  /** 3 → "3 pos" */
  posLabel: (n: number) => string;
  totalLabel: string;
}) {
  const [on, setOn] = useState<string | null>(null);
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (key: string) => setOpen((o) => (o.includes(key) ? o.filter((k) => k !== key) : [...o, key]));
  const R = 88, SW = 18, C = 2 * Math.PI * R;
  const GAP = items.length > 1 ? 2 : 0; // celah tipis antar irisan (px di keliling)
  let acc = 0;
  const arcs = items.map((x) => {
    const share = total > 0 ? x.value / total : 0;
    const len = share * C;
    const a = { x, share, dash: `${Math.max(0, len - GAP)} ${C}`, offset: -acc };
    acc += len;
    return a;
  });
  const hot = items.find((x) => x.key === on);

  return (
    <div className="@container border border-fog p-4 rounded-2xl">
      <h2 className="flex items-baseline justify-between gap-4 text-sm font-semibold">{title}<span className="text-xs font-normal text-umber">{note}</span></h2>
      <div className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] items-start justify-center gap-6 @xl:grid-cols-[15rem_minmax(0,32rem)] @xl:gap-10 @4xl:grid-cols-[20rem_minmax(0,32rem)] @4xl:gap-14">
        <div className="relative mx-auto self-center aspect-square w-full max-w-64 @4xl:max-w-80">
          <svg viewBox="0 0 200 200" className="size-full -rotate-90" role="img" aria-label={title}>
            <circle cx={100} cy={100} r={R} fill="none" stroke="currentColor" strokeWidth={SW} className="text-fog/40" />
            {arcs.map(({ x, dash, offset }) => (
              <circle
                key={x.key}
                cx={100} cy={100} r={R} fill="none"
                stroke={x.color}
                strokeWidth={on === x.key ? SW + 4 : SW}
                strokeDasharray={dash}
                strokeDashoffset={offset}
                opacity={on && on !== x.key ? 0.3 : 1}
                className="cursor-pointer transition-[opacity,stroke-width] duration-200 ease-out"
                onPointerEnter={() => setOn(x.key)}
                onPointerLeave={() => setOn(null)}
              >
                <title>{`${x.label}: ${money(x.value)} (${pct(total > 0 ? x.value / total : 0)})`}</title>
              </circle>
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
            <span key={on} className="swap-in text-xs text-umber @4xl:text-sm">{hot ? hot.label : totalLabel}</span>
            <span className="text-lg font-semibold tabular-nums @4xl:text-2xl"><Roll>{money(hot ? hot.value : total)}</Roll></span>
            <span className="text-xs tabular-nums text-umber @4xl:text-sm"><Roll>{pct(total > 0 ? (hot ? hot.value / total : 1) : 0)}</Roll></span>
          </div>
        </div>

        {/* sejajar tengah lingkaran selagi tertutup; ada rincian terbuka = merapat ke atas */}
        <ul className={`divide-y divide-fog text-sm transition-[margin-top] duration-[460ms] ease-[cubic-bezier(0.2,0,0,1)] ${open.length ? "" : "@xl:mt-[max(0px,calc((15rem-var(--rows))/2))] @4xl:mt-[max(0px,calc((20rem-var(--rows))/2))]"}`} style={{ "--rows": `${items.length * 2.3125}rem` } as CSSProperties}>
          {arcs.map(({ x, share }) => (
            <li
              key={x.key}
              onMouseEnter={() => setOn(x.key)}
              onMouseLeave={() => setOn(null)}
              className={`tabular-nums transition-opacity ${on && on !== x.key ? "opacity-45" : ""}`}
            >
              <button type="button" aria-expanded={open.includes(x.key)} onClick={() => toggle(x.key)} className="flex w-full items-baseline gap-3 py-2 text-left max-md:gap-2 max-md:py-2.5">
                <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: x.color }} />
                <span className="min-w-0 flex-1 truncate max-md:whitespace-normal">{x.label} <span className="whitespace-nowrap text-umber">· {posLabel(x.items.length)}</span></span>
                <span className="whitespace-nowrap font-medium">{money(x.value)}</span>
                <span className="w-12 text-right text-xs text-umber max-md:w-10">{pct(share)}</span>
                <Caret open={open.includes(x.key)} className="w-3 self-center text-umber" />
              </button>
              {/* selalu terpasang: tingginya bertambah sedikit demi sedikit, jadi lingkaran di sebelahnya ikut bergeser ke tengah */}
              <div inert={!open.includes(x.key)} className="mix-more" data-open={open.includes(x.key) || undefined}>
                <div>
                  {x.items.map((p, i) => (
                    <div key={p.key} style={{ "--k": Math.min(i, 12) } as CSSProperties} className="flex items-baseline gap-3 py-1.5 pl-[1.375rem] pr-6 text-sm text-umber last:pb-3 max-md:gap-2 max-md:pl-[1.125rem] max-md:pr-5">
                      <span className="min-w-0 flex-1 truncate">{p.label}</span>
                      <span className="whitespace-nowrap text-ink">{money(p.value)}</span>
                      <span className="w-12 text-right text-xs max-md:w-10">{pct(x.value > 0 ? p.value / x.value : 0)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
