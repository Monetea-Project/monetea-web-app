import { DateField } from "@/components/Picker";
import { Pop } from "../Pop";
import { useEffect, useRef, useState } from "react";
import { EXPORT_TABS, type ExportFormat, type ExportTab } from "@/lib/finance-export";
import type { DICT, DictKey, Lang } from "@/lib/i18n";

// Popover "Ekspor" di /finance (di atas tab): pilih tab (satu, beberapa, atau semua), periode (bulan terpilih ·
// rentang bulan · semua data) dan format (CSV · XLSX · PDF). Pembuatan berkas diurus pemanggil (onExport).

export type ExportChoice = { tabs: ExportTab[]; period: "month" | "range" | "all"; from: string; to: string; format: ExportFormat };

const TAB_LABEL: Record<ExportTab, DictKey> = {
  dashboard: "fin.tab.dashboard",
  cashflow: "fin.tab.cashflow",
  wealth: "fin.tab.wealth",
  goals: "fin.tab.goals",
  journal: "fin.tab.journal",
  ledger: "fin.tab.ledger",
};
const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: "csv", label: "CSV" },
  { id: "md", label: "MD" },
  { id: "xlsx", label: "XLSX (Excel)" },
  { id: "pdf", label: "PDF" },
];

export function ExportDialog({ t, lang, currentTab, month, monthLabel, onExport, onClose }: {
  t: (typeof DICT)[Lang];
  lang: Lang;
  currentTab: ExportTab;
  /** bulan terpilih di halaman ("YYYY-MM") */
  month: string;
  monthLabel: string;
  onExport: (c: ExportChoice) => Promise<void>;
  onClose: () => void;
}) {
  const [tabs, setTabs] = useState<ExportTab[]>([currentTab]);
  const [period, setPeriod] = useState<ExportChoice["period"]>("month");
  const [from, setFrom] = useState(month);
  const [to, setTo] = useState(month);
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => box.current?.focus(), []);
  // tutup: Escape (preventDefault → Escape tidak ikut menyalakan mode Hide UI)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const all = tabs.length === EXPORT_TABS.length;
  const toggle = (id: ExportTab) => setTabs((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : EXPORT_TABS.filter((x) => x === id || cur.includes(x))));
  const badRange = period === "range" && (!from || !to || from > to);
  const problem = !tabs.length ? t["fin.x.noTab"] : badRange ? t["fin.x.badRange"] : "";

  const go = async () => {
    if (problem || busy) return;
    setBusy(true);
    setError("");
    try {
      await onExport({ tabs, period, from, to, format });
      onClose();
    } catch (e) {
      setError(t["fin.x.error"].replace("{e}", e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  const heading = "kicker !text-[0.62rem] mb-1.5";
  const radio = "flex items-center gap-2 py-0.5 text-sm cursor-pointer";
  return (
    <Pop className="app-no-drag fixed inset-0 z-50 grid place-items-center p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t["fin.x.title"]} className="max-h-[calc(100dvh-2rem)] w-[min(24rem,100%)] overflow-y-auto rounded-2xl border border-fog bg-paper p-5 text-left shadow-xl outline-none">
      <div className="mb-3 flex items-baseline justify-between border-b border-fog pb-2">
        <h2 className="type-title-md font-display">{t["fin.x.title"]}</h2>
        <button type="button" aria-label={t["fin.x.cancel"]} className="text-umber hover:text-ink" onClick={onClose}>×</button>
      </div>

      <fieldset className="mb-3">
        <legend className={heading}>{t["fin.x.tabs"]}</legend>
        <label className={radio + " font-bold"}>
          <input type="checkbox" checked={all} onChange={() => setTabs(all ? [currentTab] : [...EXPORT_TABS])} />
          {t["fin.x.allTabs"]}
        </label>
        {EXPORT_TABS.map((id) => (
          <label key={id} className={radio + " pl-4"}>
            <input type="checkbox" checked={tabs.includes(id)} onChange={() => toggle(id)} />
            {t[TAB_LABEL[id]]}
          </label>
        ))}
      </fieldset>

      <fieldset className="mb-3">
        <legend className={heading}>{t["fin.x.period"]}</legend>
        <label className={radio}>
          <input type="radio" name="x-period" checked={period === "month"} onChange={() => setPeriod("month")} />
          {t["fin.x.month"].replace("{m}", monthLabel)}
        </label>
        <label className={radio}>
          <input type="radio" name="x-period" checked={period === "range"} onChange={() => setPeriod("range")} />
          {t["fin.x.range"]}
        </label>
        {period === "range" && (
          <div className="mb-1 ml-6 grid grid-cols-2 gap-2 text-xs">
            <label>
              <span className="block text-umber">{t["fin.x.rangeFrom"]}</span>
              <DateField type="month" className="w-full border border-fog bg-paper px-1 py-0.5" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              <span className="block text-umber">{t["fin.x.rangeTo"]}</span>
              <DateField type="month" className="w-full border border-fog bg-paper px-1 py-0.5" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
        )}
        <label className={radio}>
          <input type="radio" name="x-period" checked={period === "all"} onChange={() => setPeriod("all")} />
          {t["fin.x.all"]}
        </label>
      </fieldset>

      <fieldset className="mb-3">
        <legend className={heading}>{t["fin.x.format"]}</legend>
        <div className="grid grid-cols-4 overflow-hidden rounded-lg border border-fog">
          {FORMATS.map((f) => (
            <button key={f.id} type="button" aria-pressed={format === f.id} onClick={() => setFormat(f.id)} className={`py-1 text-xs ${format === f.id ? "bg-brass text-on-brass" : "hover:bg-fog/40"}`}>
              {f.label}
            </button>
          ))}
        </div>
        {format === "csv" && tabs.length > 1 && <p className="mt-1.5 text-xs text-umber">{t["fin.x.csvNote"]}</p>}
      </fieldset>

      {(problem || error) && <p role="alert" className="mb-2 text-xs font-bold text-red-800">{error || problem}</p>}
      <div className="flex items-center justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>{t["fin.x.cancel"]}</button>
        <button type="button" className="btn btn-brass" disabled={!!problem || busy} onClick={() => void go()}>{busy ? t["fin.x.busy"] : t["fin.x.download"]}</button>
      </div>
      </div>
    </Pop>
  );
}
