import { useState, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";

/** Keterangan: layar lebar = teks biasa di tempatnya; HP (<768px) = tombol ⓘ kecil yang membuka pop-up (lembar dari bawah). */
export function InfoNote({ title, label, className = "", children }: { title: string; label?: string; className?: string; children: ReactNode }) {
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  const text = label ?? (lang === "id" ? "Keterangan" : "Notes");
  return (
    <>
      <div className={`${className} max-md:hidden`}>{children}</div>
      <button type="button" className="mr-5 mt-2 inline-block text-xs text-link last:mr-0 md:hidden" onClick={() => setOpen(true)}>ⓘ {text}</button>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-end bg-black/50 md:hidden" role="dialog" aria-modal="true" aria-label={title} onClick={() => setOpen(false)}>
          <div className="max-h-[75dvh] w-full overflow-y-auto rounded-t-2xl border-t border-fog bg-paper p-4 pb-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold">{title}</h3>
              <button type="button" aria-label={lang === "id" ? "Tutup" : "Close"} onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-full text-xl text-umber hover:bg-hover">×</button>
            </div>
            <div className="text-sm leading-relaxed text-umber">{children}</div>
          </div>
        </div>
      )}
    </>
  );
}
