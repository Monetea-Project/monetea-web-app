import { LineIcon } from "@/components/LineIcon";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { motionReduced } from "../lib/stagger";
import { EASE } from "../lib/unfold";

/** Panah buka-tutup yang berputar. */
export const Caret = ({ open, className = "" }: { open: boolean; className?: string }) => (
  <span aria-hidden className={`caret inline-grid place-items-center ${className}`} data-open={open || undefined}><LineIcon name="right" stroke={2.2} /></span>
);

/** Baris judul bagian di sidebar kiri & kanan. */
export const PANEL_H2 = "flex h-10 shrink-0 items-center justify-between gap-2 px-4 text-sm font-semibold";

/** Kelas kartu [data-card] saat memenuhi layar (HP saja). */
export const FULL_CARD = "max-md:fixed! max-md:inset-0! max-md:z-50! max-md:m-0! max-md:content-start max-md:gap-y-4! max-md:overflow-y-auto max-md:overscroll-contain max-md:rounded-none! max-md:border-0! max-md:bg-paper! max-md:px-4! max-md:pt-0! max-md:pb-10! max-md:[&_[data-scrollbar]]:-bottom-10";

/** Kepala kartu saat memenuhi layar: tombol kembali + judul. Escape juga menutup. */
export function CardHead({ title, label, onClose }: { title: ReactNode; label: string; onClose: (el: Element) => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !btn.current?.offsetHeight || document.querySelector("[aria-modal=true]")) return;
      e.preventDefault();
      close.current(btn.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <span className="app-no-drag flex h-14 items-center gap-2">
      <button ref={btn} data-back type="button" aria-label={label} onClick={(e) => onClose(e.currentTarget)} className="-ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink">
        <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
      </button>
      <span className="text-lg font-bold text-ink">{title}</span>
    </span>
  );
}

/** Isi tab yang bergeser masuk dari arah tab yang dipilih; `at` = urutan tab aktif. */
export function SlidePanel({ at, children }: { at: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(at);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = at;
    if (from === at || motionReduced()) return;
    ref.current?.animate([{ opacity: 0, transform: `translateX(${at > from ? 40 : -40}px)` }, { opacity: 1, transform: "none" }], { duration: 380, easing: EASE });
  }, [at]);
  return <div ref={ref}>{children}</div>;
}
