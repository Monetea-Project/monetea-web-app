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

/** Layar HP (<768px)? Ikut berubah saat lebar jendela berubah. */
export const usePhone = () => useSyncExternalStore(onPhoneChange, isPhone, () => false);

/** Angka yang bisa dilihat rinciannya: diklik, rincian muncul sebagai lembar dari bawah layar. */
export function HoverDetail({ children, detail, title, className = "", bare = false }: { children: ReactNode; detail: ReactNode; /** judul lembar */ title?: string; className?: string; /** tanpa garis titik-titik, tampil sebagai blok (mis. batang grafik) */ bare?: boolean }) {
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <span className={`${bare ? "block" : "inline-block"} ${className}`}>
      <span
        tabIndex={0}
        role="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } }}
        className={`cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-brass ${bare ? "block" : "border-b border-dotted border-umber/60 hover:border-ink"}`}
      >
        <Roll>{children}</Roll>
      </span>
      {open && <Sheet wide title={title ?? (lang === "id" ? "Rincian" : "Details")} onClose={() => setOpen(false)}>{detail}</Sheet>}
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
