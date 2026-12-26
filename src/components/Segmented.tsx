import type { KeyboardEvent, ReactNode } from "react";
import { TabMark } from "./TabMark";

/** Tombol panah di dalam radiogroup: pindah ke pilihan sebelum/sesudahnya (berputar) dan langsung memilihnya. */
export function arrowPick(e: KeyboardEvent<HTMLElement>) {
  const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  if (!step) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const next = all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length];
  e.preventDefault();
  next.focus();
  next.click();
}

/** Pilihan tunggal berjajar. Yang aktif = satu tingkat lebih terang + garis tipis (warna aksen disimpan untuk slider & sakelar). */
export function Segmented<V extends string>({ label, value, options, onChange, full }: { /** selebar wadahnya, tiap pilihan sama lebar */ full?: boolean; label: string; value: V; options: { value: V; label: string; icon?: ReactNode }[]; onChange: (v: V) => void }) {
  return (
    <div className={`${full ? "grid auto-cols-fr grid-flow-col" : "flex w-fit max-w-full"} gap-1 rounded-lg border border-fog p-1`} role="radiogroup" aria-label={label} onKeyDown={arrowPick}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)} className={`relative isolate inline-flex items-center justify-center gap-2 rounded px-3 py-1.5 text-sm transition-colors duration-150 ${on ? "font-medium text-ink" : "text-umber hover:text-ink"}`}>
            {on && <TabMark group={label} tone="rounded bg-hover ring-1 ring-inset ring-umber/40" />}
            {o.icon}{o.label}
          </button>
        );
      })}
    </div>
  );
}
