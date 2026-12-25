import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLang } from "@/components/i18n/lang-context";
import { Pop } from "./Pop";

/** Pop-up berupa lembar dari bawah layar: HP saja, atau semua layar (`wide`). Pasang hanya saat terbuka; masuk dan keluarnya dianimasikan Pop. */
export function Sheet({ title, onClose, wide, children }: { title: ReactNode; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const { lang } = useLang();
  const btn = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const first = root.current?.querySelector<HTMLElement>("[data-autofocus]");
    (first ?? btn.current)?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: "nearest" });
    const onKey = (e: KeyboardEvent) => { 
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close.current(); } // dialog di baliknya jangan ikut tertutup
      else if (e.key === "Tab") {
        const all = [...(root.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input, a[href]") ?? [])];
        const i = all.indexOf(document.activeElement as HTMLElement);
        e.preventDefault(); e.stopImmediatePropagation();
        all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
      }
    };
    // papan ketik HP menutupi bagian bawah layar: lembarnya naik di atasnya
    const vv = window.visualViewport;
    const lift = () => { if (root.current && vv) root.current.style.paddingBottom = `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`; };
    vv?.addEventListener("resize", lift);
    window.addEventListener("keydown", onKey, true);
    return () => { vv?.removeEventListener("resize", lift); window.removeEventListener("keydown", onKey, true); back?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(
    // klik di dalam lembar jangan sampai ke elemen pemicunya (event React menembus portal)
    <Pop kind="sheet" ref={root} className={`app-no-drag fixed inset-0 z-[95] flex items-end justify-center ${wide ? "" : "md:hidden"}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} onKeyDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onClose(); }}>
      {/* bayangan padat ke bawah menutup celah saat lembar memantul sedikit ke atas */}
      <div className="max-h-[75dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-2xl border-t border-fog bg-paper p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-left text-ink shadow-[0_80px_0_0_var(--color-paper)]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold">{title}</h3>
          <button ref={btn} type="button" aria-label={lang === "id" ? "Tutup" : "Close"} onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl text-umber hover:bg-hover">×</button>
        </div>
        <div className="text-sm font-normal leading-relaxed text-umber">{children}</div>
      </div>
    </Pop>,
    document.body,
  );
}
