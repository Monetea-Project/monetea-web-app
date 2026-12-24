import { Roll } from "../Roll";
import { useState } from "react";

// Kekayaan → Aset: KOMPOSISI ASET. Kiri = diagram donat per golongan aset (nilai jual); kanan = ringkasan tiap golongan
// (nilai, porsi, jumlah pos, keterangan singkat). Arahkan kursor ke irisan / baris untuk menyorot pasangannya.

export type MixItem = { key: string; label: string; desc: string; value: number; count: number; color: string };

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
  const R = 72, SW = 30, C = 2 * Math.PI * R;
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
    <div className="border border-fog p-4 max-md:p-3">
      <p className="kicker !text-[0.62rem] flex justify-between"><span>{title}</span><span className="normal-case tracking-normal">{note}</span></p>
      <div className="mt-3 grid min-w-0 items-center gap-6 max-md:mt-2 max-md:gap-3 md:grid-cols-[auto_1fr]">
        <div className="relative mx-auto aspect-square w-[clamp(14.25rem,calc((100svh-30rem)*0.889),32rem)] max-w-full max-md:w-44">
          <svg viewBox="0 0 200 200" className="size-full -rotate-90" role="img" aria-label={title}>
            <circle cx={100} cy={100} r={R} fill="none" stroke="currentColor" strokeWidth={SW} className="text-fog/40" />
            {arcs.map(({ x, dash, offset }) => (
              <circle
                key={x.key}
                cx={100} cy={100} r={R} fill="none"
                stroke={x.color}
                strokeWidth={on === x.key ? SW + 6 : SW}
                strokeDasharray={dash}
                strokeDashoffset={offset}
                opacity={on && on !== x.key ? 0.3 : 1}
                className="cursor-pointer transition-all duration-150"
                onPointerEnter={() => setOn(x.key)}
                onPointerLeave={() => setOn(null)}
              >
                <title>{`${x.label}: ${money(x.value)} (${pct(total > 0 ? x.value / total : 0)})`}</title>
              </circle>
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center max-md:px-8">
            <span className="text-base leading-tight text-umber max-md:text-xs">{hot ? hot.label : totalLabel}</span>
            <span className="mt-1 text-2xl font-bold tabular-nums max-md:text-base">{hot ? money(hot.value) : <Roll>{money(total)}</Roll>}</span>
            {hot && <span className="text-base tabular-nums text-umber">{pct(total > 0 ? hot.value / total : 0)}</span>}
          </div>
        </div>

        <ul className="divide-y divide-fog/70">
          {arcs.map(({ x, share }) => (
            <li
              key={x.key}
              onMouseEnter={() => setOn(x.key)}
              onMouseLeave={() => setOn(null)}
              className={`grid grid-cols-[auto_1fr_auto] gap-x-3 py-2.5 transition-opacity max-md:items-center max-md:py-1.5 first:pt-0 last:pb-0 ${on && on !== x.key ? "opacity-45" : ""}`}
            >
              <span aria-hidden className="mt-1 size-2.5 max-md:mt-0 rounded-sm" style={{ background: x.color }} />
              <div className="min-w-0">
                <p className="text-sm font-semibold max-md:truncate">
                  {x.label} <span className="font-normal text-umber">· {posLabel(x.count)}</span>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-umber max-md:hidden">{x.desc}</p>
              </div>
              <div className="whitespace-nowrap text-right tabular-nums">
                <p className="text-sm font-bold">{money(x.value)}</p>
                <p className="text-xs text-umber">{pct(share)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
