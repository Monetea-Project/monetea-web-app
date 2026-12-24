import { useState, useSyncExternalStore, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { Roll } from "../Roll";
import { Sheet } from "../Sheet";
import { isPhone } from "../../lib/unfold";

const onPhoneChange = (cb: () => void) => {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/**
 * Angka yang bisa dilihat rinciannya. Layar lebar: di-hover atau difokus, kotak rincian muncul di bawah angkanya.
 * HP: diketuk, rincian muncul sebagai lembar dari bawah layar (kotak di dekat angka bisa terpotong).
 */
export function HoverDetail({ children, detail, title, className = "", align = "right", bare = false }: { children: ReactNode; detail: ReactNode; /** judul lembar di HP */ title?: string; className?: string; align?: "left" | "right"; /** tanpa garis titik-titik, tampil sebagai blok (mis. batang grafik) */ bare?: boolean }) {
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  const phone = useSyncExternalStore(onPhoneChange, isPhone, () => false);
  const tap = phone ? {
    role: "button",
    "aria-haspopup": "dialog" as const,
    onClick: () => setOpen(true),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } },
  } : {};
  return (
    <span className={`group relative ${bare ? "block" : "inline-block"} ${className}`}>
      <span tabIndex={0} {...tap} className={`outline-none focus-visible:ring-1 focus-visible:ring-brass max-md:cursor-pointer ${bare ? "block cursor-default" : "cursor-help border-b border-dotted border-umber/60"}`}>
        <Roll>{children}</Roll>
      </span>
      {phone ? open && (
        <Sheet title={title ?? (lang === "id" ? "Rincian" : "Details")} onClose={() => setOpen(false)}>{detail}</Sheet>
      ) : (
        <span
          role="tooltip"
          className={`hover-pop pointer-events-none invisible absolute ${align === "left" ? "left-0 origin-top-left" : "right-0 origin-top-right"} top-full z-30 mt-1 w-72 max-w-[85vw] rounded-md border border-fog bg-chrome-2 p-3 text-left text-xs font-normal text-ink opacity-0 shadow-xl group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100`}
        >
          {detail}
        </span>
      )}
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
