import { DateField } from "@/components/Picker";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { BusyButton, BusyRow } from "../BusyButton";
import { Segmented } from "../Segmented";
import { LineIcon } from "../LineIcon";
import { ExportPreview } from "./ExportPreview";
import { EXPORT_TABS, type ExportDoc, type ExportFormat, type ExportTab } from "@/lib/finance-export";
import type { DICT, DictKey, Lang } from "@/lib/i18n";

// HALAMAN Ekspor (/finance): menggantikan halaman keuangan, bukan menumpuk di atasnya, supaya tetap ringan. Preview berkas di kiri, pilihan di kanan (di HP: dua tab). Pilih tab (satu, beberapa, atau semua),
// periode (bulan terpilih · rentang bulan · semua data) dan format. Isi berkas disusun pemanggil (build), begitu juga pengunduhannya (onExport).

export type ExportChoice = { tabs: ExportTab[]; period: "month" | "range" | "all"; from: string; to: string; format: ExportFormat };

const TAB_LABEL: Record<ExportTab, DictKey> = {
  dashboard: "fin.tab.dashboard",
  cashflow: "fin.tab.cashflow",
  wealth: "fin.tab.wealth",
  invest: "fin.tab.invest",
  goals: "fin.tab.goals",
  journal: "fin.tab.journal",
  ledger: "fin.tab.ledger",
};
const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: "csv", label: "CSV" },
  { id: "md", label: "MD" },
  { id: "xlsx", label: "XLSX" },
  { id: "pdf", label: "PDF" },
];

/** Halaman ini punya riwayat sendiri (dibuat pemanggil), jadi tombol Kembali HP/browser juga menutupnya. */
const back = () => window.history.back();

export function ExportPage({ t, lang, currentTab, month, monthLabel, build, onExport, onClose }: {
  t: (typeof DICT)[Lang];
  lang: Lang;
  currentTab: ExportTab;
  /** bulan terpilih di halaman ("YYYY-MM") */
  month: string;
  monthLabel: string;
  build: (c: Omit<ExportChoice, "format">) => ExportDoc;
  onExport: (c: ExportChoice) => Promise<void>;
  onClose: () => void;
}) {
  const [tabs, setTabs] = useState<ExportTab[]>([currentTab]);
  const [period, setPeriod] = useState<ExportChoice["period"]>("month");
  const [from, setFrom] = useState(month);
  const [to, setTo] = useState(month);
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [view, setView] = useState<"options" | "preview">("options"); // HP saja
  const [error, setError] = useState("");
  const title = useRef<HTMLHeadingElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    title.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); back(); } };
    const onPop = () => close.current();
    window.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("popstate", onPop); };
  }, []);

  const all = tabs.length === EXPORT_TABS.length;
  const toggle = (id: ExportTab) => setTabs((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : EXPORT_TABS.filter((x) => x === id || cur.includes(x))));
  const badRange = period === "range" && (!from || !to || from > to);
  const problem = !tabs.length ? t["fin.x.noTab"] : badRange ? t["fin.x.badRange"] : "";
  const pick = useMemo(() => ({ tabs, period, from, to }), [tabs, period, from, to]);
  const shown = useDeferredValue(problem ? null : pick);
  // data tidak berubah selama jendela ini terbuka, jadi cukup disusun ulang saat pilihannya berganti
  const doc = useMemo(() => shown && build(shown), [shown]);

  const go = async () => {
    setError("");
    try {
      await onExport({ tabs, period, from, to, format });
    } catch (e) {
      setError(t["fin.x.error"].replace("{e}", e instanceof Error ? e.message : String(e)));
    }
  };

  const heading = "mb-1 text-xs font-medium text-umber";
  const row = "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-ink transition-colors hover:bg-hover has-checked:bg-hover";
  return (
    <div className="flex h-dvh flex-col bg-paper text-sm text-umber">
      {/* app-drag & app-titlebar: lihat Shell */}
      <header className="app-drag app-titlebar flex h-14 shrink-0 items-center gap-2 border-b border-fog pl-3">
        <button type="button" aria-label={lang === "id" ? "Kembali" : "Back"} onClick={back} className="app-no-drag grid h-10 w-10 shrink-0 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink"><LineIcon name="left" /></button>
        <h1 ref={title} tabIndex={-1} className="text-xl font-semibold text-ink outline-none">{t["fin.x.title"]}</h1>
      </header>
      <main className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="shrink-0 px-4 pt-3 md:hidden">
          <Segmented full label={t["fin.x.title"]} value={view} onChange={setView} options={[{ value: "options", label: t["fin.x.options"] }, { value: "preview", label: "Preview" }]} />
        </div>
        <section aria-label="Preview" className={`min-h-0 min-w-0 flex-1 bg-ink/5 max-md:mt-3 ${view === "preview" ? "" : "max-md:hidden"}`}>
          {doc ? <ExportPreview doc={doc} mdTitle={t["fin.title"]} format={format} id={lang === "id"} /> : <p className="grid h-full place-items-center p-6 text-center">{problem}</p>}
        </section>
        <div className={`flex min-h-0 flex-col border-fog md:w-90 md:shrink-0 md:border-l ${view === "options" ? "max-md:flex-1" : ""}`}>
        <div className={`min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 ${view === "options" ? "" : "max-md:hidden"}`}>
        <fieldset>
          <legend className={heading}>{t["fin.x.tabs"]}</legend>
          <label className={`${row} font-semibold`}>
            <input type="checkbox" checked={all} ref={(el) => { if (el) el.indeterminate = !all && tabs.length > 0; }} onChange={() => setTabs(all ? [currentTab] : [...EXPORT_TABS])} />
            {t["fin.x.allTabs"]}
          </label>
          <div className="mt-1 grid grid-cols-2 gap-1 border-t border-fog pt-1">
            {EXPORT_TABS.map((id) => (
              <label key={id} className={row}>
                <input type="checkbox" checked={tabs.includes(id)} onChange={() => toggle(id)} />
                <span className="min-w-0">{t[TAB_LABEL[id]]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className={heading}>{t["fin.x.period"]}</legend>
          <div className="grid gap-1">
            {([["month", t["fin.x.month"].replace("{m}", monthLabel)], ["range", t["fin.x.range"]], ["all", t["fin.x.all"]]] as const).map(([id, label]) => (
              <label key={id} className={row}>
                <input type="radio" name="x-period" checked={period === id} onChange={() => setPeriod(id)} />
                {label}
              </label>
            ))}
          </div>
          {period === "range" && (
            <div className="mt-2 grid grid-cols-2 gap-3">
              <label>
                <span className="mb-1 block text-xs">{t["fin.x.rangeFrom"]}</span>
                <DateField type="month" className="field text-ink" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label>
                <span className="mb-1 block text-xs">{t["fin.x.rangeTo"]}</span>
                <DateField type="month" className="field text-ink" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend className={heading}>{t["fin.x.format"]}</legend>
          <Segmented full options={FORMATS.map((f) => ({ value: f.id, label: f.label }))} value={format} onChange={setFormat} label={t["fin.x.format"]} />
          {format === "csv" && tabs.length > 1 && <p className="mt-1.5 text-xs">{t["fin.x.csvNote"]}</p>}
        </fieldset>

        </div>
        <div className="shrink-0 space-y-2 border-t border-fog p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {(problem || error) && <p role="alert" className="text-xs font-semibold text-red-800">{error || problem}</p>}
          <BusyRow className="flex items-center justify-end gap-2">
            <button type="button" className="rounded-lg px-4 py-2 text-umber hover:bg-hover hover:text-ink" onClick={back}>{t["fin.x.cancel"]}</button>
            <BusyButton className="rounded-lg bg-brass px-4 py-2 font-semibold text-on-brass disabled:opacity-40" disabled={!!problem} onRun={go}>{t["fin.x.download"]}</BusyButton>
          </BusyRow>
        </div>
        </div>
      </main>
    </div>
  );
}
