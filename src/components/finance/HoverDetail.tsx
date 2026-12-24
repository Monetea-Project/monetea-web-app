import { Roll } from "../Roll";
import type { ReactNode } from "react";

/**
 * Angka yang bisa di-hover (desktop) atau di-tap (layar sentuh: elemen bisa difokus) untuk melihat rinciannya.
 * Kotak rincian muncul di bawah, rata kanan dengan angkanya.
 */
export function HoverDetail({ children, detail, className = "", align = "right", bare = false }: { children: ReactNode; detail: ReactNode; className?: string; align?: "left" | "right"; /** tanpa garis titik-titik, tampil sebagai blok (mis. batang grafik) */ bare?: boolean }) {
  return (
    <span className={`group relative ${bare ? "block" : "inline-block"} ${className}`}>
      <span tabIndex={0} className={`outline-none focus-visible:ring-1 focus-visible:ring-brass ${bare ? "block cursor-default" : "cursor-help border-b border-dotted border-umber/60"}`}>
        <Roll>{children}</Roll>
      </span>
      <span
        role="tooltip"
        className={`pointer-events-none invisible absolute ${align === "left" ? "left-0" : "right-0"} top-full z-30 mt-1 w-72 max-w-[85vw] rounded-md border border-fog bg-chrome-2 p-3 text-left text-xs font-normal text-ink opacity-0 shadow-xl transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100`}
      >
        {detail}
      </span>
    </span>
  );
}

/** Satu baris rincian: label kiri (terpotong bila panjang), nilai kanan, keterangan kecil opsional di bawah label. */
export function DetailRow({ label, value, note, strong = false }: { label: ReactNode; value: ReactNode; note?: ReactNode; strong?: boolean }) {
  return (
    <span className={`flex items-baseline justify-between gap-3 py-0.5 ${strong ? "mt-1 border-t border-fog pt-1.5 font-semibold" : ""}`}>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {note && <span className="block text-[0.68rem] text-umber">{note}</span>}
      </span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </span>
  );
}
