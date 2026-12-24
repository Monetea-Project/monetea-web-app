import { useEffect, useRef, useState, type ReactNode } from "react";

/** Lingkaran tampil minimal selama ini, supaya proses yang sangat cepat tidak hanya berkedip. */
const MIN_MS = 700;

/**
 * Tombol yang menyusut jadi lingkaran loading selama `onRun` berjalan, lalu melebar lagi ke ukuran semula.
 * Salinan labelnya yang tak terlihat menjaga tempat tombol, jadi isi di sekitarnya tidak ikut bergeser.
 */
export function BusyButton({ onRun, disabled = false, className, children }: { onRun: () => Promise<unknown>; disabled?: boolean; className: string; children: ReactNode }) {
  const [on, setOn] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const click = async () => {
    if (on || !btn.current) return;
    btn.current.style.setProperty("--h", `${btn.current.offsetHeight}px`);
    let settled = false;
    const t0 = performance.now();
    const job = onRun().catch(() => {}).finally(() => { settled = true; });
    setOn(true);
    // selesai seketika = dibatalkan di kotak konfirmasi → tidak perlu lingkaran
    await new Promise((r) => setTimeout(r));
    if (!settled) {
      await job;
      await new Promise((r) => setTimeout(r, MIN_MS - (performance.now() - t0)));
    }
    if (alive.current) setOn(false);
  };

  return (
    <span className={`busy-slot ${className.includes("max-md:w-full") ? "max-md:w-full" : ""}`}>
      <span aria-hidden className={`${className} busy-size`}>{children}</span>
      <button ref={btn} type="button" disabled={disabled && !on} aria-disabled={on || undefined} aria-busy={on || undefined} data-busy={on || undefined} onClick={() => void click()} className={`${className} busy-btn`}>
        <span className="busy-label">{children}</span>
        <span aria-hidden className="busy-spin">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="12" cy="12" r="9" opacity="0.25" /><path d="M21 12a9 9 0 0 0-9-9" /></svg>
        </span>
      </button>
    </span>
  );
}
