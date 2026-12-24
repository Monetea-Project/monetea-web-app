import { useEffect, useRef, useSyncExternalStore } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LineIcon } from "@/components/LineIcon";
import { answer, onAsk, openQuestion, type Question } from "@/lib/ask";
import { Pop } from "./Pop";

/** Tempat pop-up konfirmasi (lib/ask.ts); dipasang sekali di App. */
export function AskHost() {
  const q = useSyncExternalStore(onAsk, openQuestion);
  return q && <AskDialog q={q} />;
}

function AskDialog({ q }: { q: Question }) {
  const { lang } = useLang();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    const buttons = () => [...(box.current?.querySelectorAll("button") ?? [])];
    buttons()[0]?.focus(); // Batal dulu: Enter yang tak sengaja tidak mengubah data
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); answer(false); }
      else if (e.key === "Tab") {
        const b = buttons();
        const i = b.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length]?.focus();
      } else if (e.ctrlKey || e.metaKey) e.stopImmediatePropagation(); // pintasan aplikasi tidak jalan di balik pop-up
    };
    const leave = () => answer(false);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("popstate", leave);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("popstate", leave);
      if (from?.isConnected) from.focus({ preventScroll: true });
    };
  }, [q]);
  const btn = "border px-4 py-1.5 text-sm font-semibold max-md:py-2.5";
  return (
    <Pop className="app-no-drag fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4" onMouseDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { if (e.target === e.currentTarget) answer(false); }}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="ask-title" aria-describedby={q.body ? "ask-body" : undefined} className={`flex max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100vw-2rem))] flex-col border-t-4 ${q.danger ? "border-red-600" : "border-amber-500"} bg-paper p-4 text-left shadow-xl`}>
        <div className="mb-2 flex items-center gap-2">
          <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm text-white ${q.danger ? "bg-red-600" : "bg-amber-500"}`}><LineIcon name="bang" stroke={3} /></span>
          <h3 id="ask-title" className="type-title-md min-w-0 break-words font-display">{q.title}</h3>
        </div>
        {q.body && <p id="ask-body" className="min-h-0 overflow-y-auto whitespace-pre-line break-words text-sm">{q.body}</p>}
        <div className="mt-4 flex shrink-0 justify-end gap-2">
          {!q.notice && <button type="button" className={`${btn} border-fog hover:bg-hover`} onClick={() => answer(false)}>{lang === "id" ? "Batal" : "Cancel"}</button>}
          <button type="button" className={`${btn} ${q.danger ? "border-red-600 bg-red-600 text-white" : "border-brass bg-brass text-on-brass"} hover:opacity-90`} onClick={() => answer(true)}>{q.yes}</button>
        </div>
      </div>
    </Pop>
  );
}
