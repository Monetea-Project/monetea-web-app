import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type Ref, useImperativeHandle } from "react";
import { flushSync } from "react-dom";
import { onAsk, openQuestion } from "@/lib/ask";
import { mergeLine } from "@/lib/mergeLine";
import { useLang } from "./i18n/lang-context";

/** Garis loading tampil minimal selama ini, supaya proses yang sangat cepat tidak hanya berkedip. */
const MIN_MS = 500;

/** Pekerjaan tombol. Bila hasilnya fungsi, fungsi itu dijalankan setelah garisnya kembali jadi tombol (mis. membuka pop-up hasil). */
type Job = () => Promise<unknown>;
export type StartBusy = (label: ReactNode, job: Job) => Promise<void>;
const Row = createContext<StartBusy | null>(null);

/** selama pop-up konfirmasi terbuka belum ada yang dikerjakan */
const answered = () => new Promise<void>((done) => {
  if (!openQuestion()) return done();
  const off = onAsk(() => { if (!openQuestion()) { off(); done(); } });
});
const tick = () => new Promise((r) => setTimeout(r));

/**
 * Sebaris tombol (boleh dengan tulisan di sampingnya). Saat salah satu BusyButton di dalamnya bekerja, semua isinya menyatu jadi garis loading
 * tepat di tempat yang sama, lalu kembali seperti semula. Isinya tetap memegang tempat, jadi sekitarnya tidak bergeser.
 */
export function BusyRow({ className = "", outer = "", step, run, children }: { className?: string; outer?: string; /** langkah yang sedang dikerjakan, di bawah garis */ step?: string; /** menjalankan dari luar tombol */ run?: Ref<StartBusy>; children: ReactNode }) {
  const [label, setLabel] = useState<ReactNode>(null);
  const row = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null), running = useRef(false);

  const start: StartBusy = async (text, job) => {
    if (running.current) return;
    running.current = true;
    const from = document.activeElement as HTMLElement | null;
    const morph = (to: ReactNode) => mergeLine(() => [...(row.current?.children ?? [])], () => line.current, () => setLabel(to), !to);
    let settled = false;
    const work = job().catch(() => {}).finally(() => { settled = true; });
    try {
      await tick();
      await answered();
      await tick();
      // selesai seketika atau dibatalkan di pop-up konfirmasi → tidak perlu garis
      if (!settled) {
        await morph(text);
        await new Promise((r) => setTimeout(r, MIN_MS));
        await work;
        await morph(null);
      }
      const after = await work;
      if (typeof after === "function") flushSync(() => after());
      if (document.activeElement === document.body && from?.isConnected) from.focus({ preventScroll: true });
    } finally { running.current = false; }
  };
  useImperativeHandle(run, () => start);

  return (
    <Row value={start}>
      <div className={`relative ${outer}`}>
        <div ref={row} className={`${className} ${label ? "invisible" : ""}`}>{children}</div>
        {label && <div className="@container absolute inset-x-0 top-1/2 -translate-y-1/2"><JobLine label={label} step={step} line={line} /></div>}
      </div>
    </Row>
  );
}

/** Nama proses, garis loading, langkahnya. Baris atas dan bawah selalu sama tinggi, jadi garisnya tepat di tengah. */
function JobLine({ label, step, line }: { label: ReactNode; step?: string; line: Ref<HTMLDivElement> }) {
  const { lang } = useLang();
  const [sec, setSec] = useState(0);
  useEffect(() => { const h = setInterval(() => setSec((s) => s + 1), 1000); return () => clearInterval(h); }, []);
  return (
    <div role="status" aria-busy className="grid grid-rows-[1fr_auto_1fr] gap-y-1 text-left text-xs">
      <p className="flex min-w-0 items-end justify-between gap-3 whitespace-nowrap">
        <span className="truncate font-medium text-ink">{label}…</span>
        <span aria-hidden className="tabular-nums text-umber @max-[10rem]:hidden">{sec} {lang === "id" ? "detik" : "s"}</span>
      </p>
      <div ref={line} className="relative h-1 overflow-hidden rounded-full bg-fog/50" aria-hidden><div className="gd-indet absolute inset-y-0 w-2/5 bg-brass" /></div>
      <p className="text-umber">{step}</p>
    </div>
  );
}

/** Tombol yang jadi garis loading selama `onRun` berjalan; bersama tetangganya bila berada di dalam BusyRow. */
export function BusyButton({ onRun, disabled = false, className, children }: { onRun: Job; disabled?: boolean; className: string; children: ReactNode }) {
  const start = useContext(Row);
  if (!start) return <BusyRow outer={`shrink-0 ${className.includes("max-md:w-full") ? "max-md:w-full" : ""}`}><BusyButton onRun={onRun} disabled={disabled} className={className}>{children}</BusyButton></BusyRow>;
  return <button type="button" disabled={disabled} onClick={() => void start(children, onRun)} className={className}>{children}</button>;
}
