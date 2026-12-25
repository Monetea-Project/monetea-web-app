import { LineIcon } from "@/components/LineIcon";
import { Sheet } from "../Sheet";
import { useState, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";

/** Keterangan panjang yang dibuka-tutup di tempatnya, di semua ukuran layar. */
export function Notes({ children }: { children: ReactNode }) {
  const { lang } = useLang();
  return (
    <details className="mt-2 text-xs text-umber">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 py-1 text-link [&::-webkit-details-marker]:hidden"><LineIcon name="info" /> {lang === "id" ? "Keterangan" : "Notes"}</summary>
      <div className="mt-1 space-y-1">{children}</div>
    </details>
  );
}

/** Keterangan: layar lebar = teks biasa di tempatnya; HP (<768px) = tombol ⓘ kecil yang membuka pop-up (lembar dari bawah). */
export function InfoNote({ title, label, className = "", children }: { title: string; label?: string; className?: string; children: ReactNode }) {
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  const text = label ?? (lang === "id" ? "Keterangan" : "Notes");
  return (
    <>
      <div className={`${className} max-md:hidden`}>{children}</div>
      <button type="button" className="mr-5 mt-2 inline-block text-xs text-link last:mr-0 md:hidden" onClick={() => setOpen(true)}><LineIcon name="info" /> {text}</button>
      {open && <Sheet title={title} onClose={() => setOpen(false)}>{children}</Sheet>}
    </>
  );
}
