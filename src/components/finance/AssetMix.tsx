import { Roll } from "../Roll";
import { useState } from "react";

// Kekayaan → Aset: KOMPOSISI ASET. Kiri = diagram donat per golongan aset (nilai jual); kanan = ringkasan tiap golongan
// (nilai, porsi, jumlah pos). Arahkan kursor ke irisan / baris untuk menyorot pasangannya.

export type MixItem = { key: string; label: string; value: number; count: number; color: string };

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
    <div className="@container border border-fog p-4 max-md:rounded-2xl">
      <h2 className="flex items-baseline justify-between gap-4 text-sm font-semibold">{title}<span className="text-xs font-normal text-umber">{note}</span></h2>
      <div className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] items-center gap-4 @lg:grid-cols-[12.5rem_minmax(0,36rem)] @lg:gap-10">
        <div className="relative mx-auto size-50">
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
                className="cursor-pointer transition-opacity duration-150"
                onPointerEnter={() => setOn(x.key)}
                onPointerLeave={() => setOn(null)}
              >
                <title>{`${x.label}: ${money(x.value)} (${pct(total > 0 ? x.value / total : 0)})`}</title>
              </circle>
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
            <span className="text-xs text-umber">{hot ? hot.label : totalLabel}</span>
            <span className="text-base font-semibold tabular-nums">{hot ? money(hot.value) : <Roll>{money(total)}</Roll>}</span>
            {hot && <span className="text-xs tabular-nums text-umber">{pct(total > 0 ? hot.value / total : 0)}</span>}
          </div>
        </div>

        <ul className="divide-y divide-fog text-sm">
          {arcs.map(({ x, share }) => (
            <li
              key={x.key}
              onMouseEnter={() => setOn(x.key)}
              onMouseLeave={() => setOn(null)}
              className={`flex items-baseline gap-3 py-2 tabular-nums transition-opacity ${on && on !== x.key ? "opacity-45" : ""}`}
            >
              <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: x.color }} />
              <span className="min-w-0 flex-1 truncate">{x.label} <span className="text-umber">· {posLabel(x.count)}</span></span>
              <span className="whitespace-nowrap font-medium">{money(x.value)}</span>
              <span className="w-12 text-right text-xs text-umber">{pct(share)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
