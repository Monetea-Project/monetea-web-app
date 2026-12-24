import { LineIcon } from "@/components/LineIcon";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLang } from "@/components/i18n/lang-context";
import { catKey } from "@/lib/cat-prefs";

/** Kotak isian + dropdown saran bergaya Monetea (pengganti <datalist> bawaan browser yang tidak bisa diberi gaya).
 *  Ketik = saring · ↑ ↓ = pilih · Enter = pakai · Esc = tutup. Teks bebas tetap boleh (tidak wajib dari daftar).
 *  Daftar dirender lewat portal (posisi fixed) supaya tidak terpotong tabel / wadah ber-overflow. */
export function Combo({
  value, onChange, onBlur, options, others, id, className = "", placeholder, maxLength, onRemove, removeLabel, footer,
}: {
  value: string;
  onChange: (v: string) => void;
  onBlur?: (v: string) => void;
  options: string[];
  /** saran dari kelompok lain: hanya muncul saat mengetik, di bawah judul "Kelompok lain" */
  others?: string[];
  id?: string;
  className?: string;
  placeholder?: string;
  maxLength?: number;
  /** tampilkan × di tiap baris (mis. sembunyikan satu kategori dari saran) */
  onRemove?: (opt: string) => void;
  removeLabel?: string;
  /** isi bagian bawah dropdown (mis. tombol sembunyikan kategori bawaan) */
  footer?: ReactNode;
}) {
  const { lang } = useLang();
  const input = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null); // null = baru dibuka → tampilkan semua
  const [hi, setHi] = useState(0);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);

  const { shown, own } = useMemo(() => {
    const q = (query ?? "").trim().toLowerCase();
    if (!q) return { shown: options, own: options.length };
    const match = (o: string) => o.toLowerCase().includes(q);
    const mine = options.filter(match);
    return { shown: [...mine, ...(others ?? []).filter(match)], own: mine.length };
  }, [options, others, query]);

  const place = () => {
    const r = input.current?.getBoundingClientRect();
    if (!r) return;
    // ruang di bawah < tinggi daftar + bagian bawah (± 340 px) → buka ke atas bila di atas lebih lega
    const up = window.innerHeight - r.bottom < 340 && r.top > window.innerHeight - r.bottom;
    setRect({ left: r.left, top: up ? r.top : r.bottom, width: Math.max(r.width, 200), up });
  };
  useLayoutEffect(() => { if (open) place(); }, [open, shown.length]);
  useEffect(() => {
    if (!open) return;
    const on = (e: Event) => { if (!(e.target instanceof Node && listRef.current?.contains(e.target))) place(); };
    window.addEventListener("scroll", on, true);
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on, true); window.removeEventListener("resize", on); };
  }, [open]);
  useEffect(() => { listRef.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" }); }, [hi]);

  const openList = () => { setQuery(null); setHi(Math.max(0, options.findIndex((o) => catKey(o) === catKey(value)))); setOpen(true); };
  const pick = (o: string) => { onChange(o); setOpen(false); setQuery(null); };

  return (
    <span className="relative block w-full">
      <input
        ref={input}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        className={`${className} pr-7`}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onFocus={openList}
        onClick={() => !open && openList()}
        onChange={(e) => { onChange(e.target.value); setQuery(e.target.value); setHi(0); setOpen(true); }}
        onBlur={(e) => { setOpen(false); onBlur?.(e.target.value); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); if (!open) openList(); else setHi((i) => Math.min(i + 1, shown.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter" && open && shown[hi] != null) { e.preventDefault(); pick(shown[hi]); }
          else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onMouseDown={(e) => { e.preventDefault(); if (open) setOpen(false); else { input.current?.focus(); openList(); } }}
        className="absolute inset-y-0 right-0 grid w-7 place-items-center text-umber hover:text-ink"
      >
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 6l4 4 4-4" /></svg>
      </button>
      {open && rect && createPortal(
        <div
          ref={listRef}
          role="listbox"
          onMouseDown={(e) => e.preventDefault()} /* fokus tetap di kotak isian */
          style={{ position: "fixed", left: rect.left, width: rect.width, ...(rect.up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.top + 4 }) }}
          className="z-[60] overflow-hidden rounded-md border border-fog bg-chrome-2 text-sm text-ink shadow-xl"
        >
          <div className="max-h-60 overflow-y-auto py-1">
            {shown.length === 0 && (
              <p className="px-3 py-1.5 text-umber">
                {others?.length && !query
                  ? lang === "id" ? "Belum ada saran di kelompok ini — ketik untuk mencari di kelompok lain" : "Nothing in this group yet — type to search the others"
                  : lang === "id" ? "Tidak ada saran — teks bebas tetap bisa dipakai" : "No suggestion — free text is fine"}
              </p>
            )}
            {shown.map((o, i) => {
              const sel = catKey(o) === catKey(value);
              return (
                <Fragment key={o}>
                {i === own && <p role="presentation" className="border-t border-fog px-3 pb-0.5 pt-2 text-xs font-semibold text-umber">{lang === "id" ? "Kelompok lain" : "Other groups"}</p>}
                <div
                  data-i={i}
                  role="option"
                  aria-selected={sel}
                  onMouseEnter={() => setHi(i)}
                  onClick={() => pick(o)}
                  className={`group flex cursor-pointer items-center gap-2 px-3 py-1.5 ${i === hi ? "bg-hover" : ""}`}
                >
                  <span aria-hidden className="w-3 text-brass">{sel && <LineIcon name="check" stroke={2.2} />}</span>
                  <span className="min-w-0 flex-1 truncate">{o}</span>
                  {onRemove && (
                    <button
                      type="button"
                      title={removeLabel}
                      aria-label={`${removeLabel}: ${o}`}
                      onClick={(e) => { e.stopPropagation(); onRemove(o); }}
                      className="grid h-5 w-5 place-items-center rounded text-umber opacity-0 hover:bg-hover hover:text-red-800 group-hover:opacity-100"
                    >
                      ×
                    </button>
                  )}
                </div>
                </Fragment>
              );
            })}
          </div>
          {footer && <div className="border-t border-fog px-3 py-2">{footer}</div>}
        </div>,
        document.body,
      )}
    </span>
  );
}

/** Bagian bawah dropdown Kategori: sembunyikan kategori bawaan (dengan konfirmasi). */
export function DefaultCatsFooter({ count, hidden, onConfirm }: { count: number; hidden: boolean; onConfirm: () => void }) {
  const { lang } = useLang();
  const [ask, setAsk] = useState(false);
  const id = lang === "id";
  if (hidden) return <p className="text-xs text-umber">{id ? "Kategori bawaan disembunyikan · tampilkan lagi lewat Pengaturan" : "Default categories hidden · show them again in Settings"}</p>;
  if (!ask) {
    return (
      <button type="button" className="text-xs text-link hover:underline" onClick={() => setAsk(true)}>
        {id ? "Sembunyikan kategori bawaan…" : "Hide default categories…"}
      </button>
    );
  }
  return (
    <div className="text-xs">
      <p className="font-semibold text-red-800">{id ? `${count} kategori bawaan akan dihilangkan dari saran.` : `${count} default categories will be removed from suggestions.`}</p>
      <p className="mt-1 text-umber">
        {id
          ? "Transaksi, anggaran, Kamus Ejaan, dan Glosarium tidak berubah. Kategori yang sudah dipakai tetap muncul. Bisa dikembalikan lewat Pengaturan."
          : "Transactions, budget, Spelling Dictionary and Glossary are not changed. Categories already in use still appear. Undo any time in Settings."}
      </p>
      <div className="mt-2 flex gap-3">
        <button type="button" className="rounded bg-red-800 px-2 py-1 font-semibold text-paper" onClick={() => { setAsk(false); onConfirm(); }}>
          {id ? "Ya, sembunyikan" : "Yes, hide"}
        </button>
        <button type="button" className="text-umber hover:text-ink" onClick={() => setAsk(false)}>{id ? "Batal" : "Cancel"}</button>
      </div>
    </div>
  );
}
