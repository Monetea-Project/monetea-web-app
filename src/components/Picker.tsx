import { Children, Fragment, isValidElement, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useLang } from "@/components/i18n/lang-context";
import { LineIcon } from "@/components/LineIcon";
import { LANG_HTML } from "@/lib/i18n";
import { rise } from "@/lib/stagger";
import { Sheet } from "./Sheet";
import { MiniCalendar } from "./shell/MiniCalendar";

/** Isian yang isinya dipilih di lembar bawah: pilihan (Select) dan tanggal/bulan (DateField). Saran ketikan ada di finance/Combo. */

/** Judul lembar = nama isiannya: label, aria-label, atau judul kolom tabelnya. */
export function titleOf(el: HTMLButtonElement | null) {
  if (!el) return "";
  const label = el.labels?.[0], td = el.closest("td");
  return el.getAttribute("aria-label")
    || (label?.contains(el) ? label.querySelector("span")?.textContent : label?.textContent)
    || td?.dataset.label
    || td?.closest("table")?.querySelectorAll("thead th")[td.cellIndex]?.textContent
    || "";
}

/** Tombol yang tampil seperti kotak isian. */
export const FIELD_BTN = "flex items-center gap-1.5 text-left disabled:cursor-not-allowed disabled:opacity-60";
export const OPTION = "flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-ink hover:bg-hover focus-visible:bg-hover";
export const Chevron = () => <LineIcon name="left" className="shrink-0 -rotate-90 text-umber" />;

/** Panah atas/bawah memindahkan fokus antarpilihan. */
export function arrows(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=option]")];
  all[Math.max(0, Math.min(all.length - 1, all.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
}

type Opt = { value: string; label: string; group?: string };
const textOf = (n: ReactNode): string => Children.toArray(n).map((c) => (isValidElement<{ children?: ReactNode }>(c) ? textOf(c.props.children) : String(c))).join("");
function optionsOf(nodes: ReactNode, group?: string): Opt[] {
  return Children.toArray(nodes).flatMap((c) => {
    if (!isValidElement<{ value?: string | number; label?: string; children?: ReactNode }>(c)) return [];
    if (c.type === "option") return [{ value: String(c.props.value ?? ""), label: textOf(c.props.children), group }];
    return optionsOf(c.props.children, c.type === "optgroup" ? c.props.label : group);
  });
}

/** Pengganti <select>: isinya tetap <option>/<optgroup>. `action` = tombol berisi menu (mis. "+ Tambah baris"), bukan nilai. */
export function Select({ value, onChange, children, className = "", id, disabled, action, "aria-label": aria }: {
  value: string | number;
  onChange: (e: { target: { value: string } }) => void;
  children: ReactNode;
  className?: string;
  id?: string;
  disabled?: boolean;
  action?: boolean;
  "aria-label"?: string;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const all = optionsOf(children);
  const now = all.find((o) => o.value === String(value)) ?? all[0];
  const list = action ? all.filter((o) => o.value) : all;
  return (
    <>
      <button ref={btn} id={id} type="button" disabled={disabled} aria-haspopup="dialog" aria-label={aria && !action ? `${aria}: ${now?.label ?? ""}` : undefined} className={`${FIELD_BTN} ${className}`} onClick={() => setOpen(true)}>
        <span className="min-w-0 flex-1 truncate">{now?.label || "\u00a0"}</span>
        {!action && <Chevron />}
      </button>
      {open && (
        <Sheet wide title={aria ?? titleOf(btn.current)} onClose={() => setOpen(false)}>
          <div role="listbox" onKeyDown={arrows} className="-mx-2">
            {list.map((o, i) => {
              const sel = !action && o.value === now?.value;
              return (
                <Fragment key={o.value}>
                  {o.group && o.group !== list[i - 1]?.group && <p role="presentation" className="px-3 pb-1 pt-3 text-xs text-umber">{o.group}</p>}
                  <button type="button" role="option" aria-selected={sel} data-autofocus={sel || undefined} className={OPTION} onClick={() => { setOpen(false); onChange({ target: { value: o.value } }); }}>
                    <span className="min-w-0 flex-1 break-words">{o.label}</span>
                    {sel && <LineIcon name="check" stroke={2.2} className="shrink-0 text-brass" />}
                  </button>
                </Fragment>
              );
            })}
          </div>
        </Sheet>
      )}
    </>
  );
}

/** Pengganti <input type="date|month">. Nilainya tetap "YYYY-MM-DD" / "YYYY-MM"; `required` = tidak bisa dikosongkan. */
export function DateField({ type = "date", value, onChange, min, max, required, className = "", id, disabled, "aria-label": aria, ...rest }: {
  type?: "date" | "month";
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
  required?: boolean;
  className?: string;
  id?: string;
  disabled?: boolean;
  "aria-label"?: string;
  [data: `data-${string}`]: string | number | undefined;
}) {
  const { lang } = useLang();
  const L = (en: string, idn: string) => (lang === "id" ? idn : en);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<string | null>(null); // bulan yang sedang dilihat; null = lembar tertutup
  const locale = LANG_HTML[lang];
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD waktu setempat
  const month = type === "month";
  const at = (iso: string) => new Date(`${iso.slice(0, 7)}-${iso.slice(8, 10) || "01"}T00:00:00Z`);
  const show = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o }).format(at(iso));
  const pick = (v: string) => { setView(null); onChange({ target: { value: v } }); };
  const go = (v: string) => {
    flushSync(() => setView(v));
    rise([...(box.current?.querySelectorAll("[data-days] button") ?? [])], 9, 31);
  };
  const year = Number(view?.slice(0, 4));
  const now = month ? today.slice(0, 7) : today;
  const nav = "grid h-10 w-10 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink";
  return (
    <>
      <button {...rest} ref={btn} id={id} type="button" disabled={disabled} aria-haspopup="dialog" aria-label={aria && `${aria}: ${value ? show(value, { dateStyle: "long" }) : L("empty", "kosong")}`} className={`${FIELD_BTN} whitespace-nowrap ${className}`} onClick={() => setView((value || today).slice(0, 7))}>
        <span className={`min-w-0 flex-1 truncate ${value ? "" : "text-umber"}`}>{value ? show(value, month ? { month: "short", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" }) : month ? L("Pick a month", "Pilih bulan") : L("Pick a date", "Pilih tanggal")}</span>
        <LineIcon name="calendar" className="shrink-0 text-umber" />
      </button>
      {view && (
        <Sheet wide title={aria ?? titleOf(btn.current)} onClose={() => setView(null)}>
          <div ref={box} className="mx-auto max-w-sm text-ink">
            {month ? (
              <>
                <div className="mb-2 flex items-center justify-between">
                  <button type="button" className={nav} aria-label={L("Previous year", "Tahun sebelumnya")} onClick={() => go(`${year - 1}-01`)}><LineIcon name="left" /></button>
                  <span className="font-semibold tabular-nums">{year}</span>
                  <button type="button" className={nav} aria-label={L("Next year", "Tahun berikutnya")} onClick={() => go(`${year + 1}-01`)}><LineIcon name="right" /></button>
                </div>
                <div data-days className="grid grid-cols-3 gap-1">
                  {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).map((ym) => (
                    <button key={ym.slice(5)} type="button" aria-pressed={ym === value} data-autofocus={ym === value || undefined} disabled={(!!min && ym < min) || (!!max && ym > max)} onClick={() => pick(ym)}
                      className={`h-11 rounded-lg disabled:opacity-35 ${ym === value ? "bg-brass font-semibold text-on-brass" : ym === now ? "border border-brass hover:bg-hover" : "hover:bg-hover"}`}>{show(ym, { month: "short" })}</button>
                  ))}
                </div>
              </>
            ) : (
              <MiniCalendar big month={view} locale={locale} todayIso={today} selected={value} marked={NONE} onMonth={go} onPick={pick}
                labels={{ prevYear: L("Previous year", "Tahun sebelumnya"), nextYear: L("Next year", "Tahun berikutnya"), prevMonth: L("Previous month", "Bulan sebelumnya"), nextMonth: L("Next month", "Bulan berikutnya") }} />
            )}
            <div className="mt-3 flex justify-between border-t border-fog pt-3">
              {required || !value ? <span /> : <button type="button" className="text-btn text-btn-muted" onClick={() => pick("")}>{L("Clear", "Kosongkan")}</button>}
              <button type="button" className="text-btn" disabled={(!!min && now < min) || (!!max && now > max)} onClick={() => pick(now)}>{month ? L("This month", "Bulan ini") : L("Today", "Hari ini")}</button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
const NONE = new Set<string>();
