import { LineIcon } from "@/components/LineIcon";
import { Fragment, useMemo, useRef, useState, type ReactNode } from "react";
import { Sheet } from "@/components/Sheet";
import { arrows, Chevron, FIELD_BTN, OPTION, titleOf } from "@/components/Picker";
import { useLang } from "@/components/i18n/lang-context";
import { catKey } from "@/lib/cat-prefs";

/** Isian teks dengan saran: ditekan → lembar bawah berisi kotak ketik + daftar saran.
 *  Ketik = saring · ↑ ↓ = pilih · Enter = pakai · Esc = tutup. Teks bebas tetap boleh (tidak wajib dari daftar). */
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
  const L = (en: string, idn: string) => (lang === "id" ? idn : en);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null); // null = baru dibuka → tampilkan semua
  const { shown, own } = useMemo(() => {
    const q = (query ?? "").trim().toLowerCase();
    if (!q) return { shown: options, own: options.length };
    const match = (o: string) => o.toLowerCase().includes(q);
    const mine = options.filter(match);
    return { shown: [...mine, ...(others ?? []).filter(match)], own: mine.length };
  }, [options, others, query]);

  const show = () => { setQuery(null); setOpen(true); };
  const close = (v = value) => { setOpen(false); onBlur?.(v); };
  const pick = (o: string) => { onChange(o); setOpen(false); };
  const type = (v: string) => { onChange(v); setQuery(v); };

  return (
    <>
      <button
        ref={btn}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`${FIELD_BTN} ${className}`}
        onClick={show}
        onKeyDown={(e) => {
          // langsung mengetik di isian = buka lembar dengan huruf itu
          if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); type(e.key); setOpen(true); }
        }}
      >
        <span className={`min-w-0 flex-1 truncate ${value ? "" : "text-umber"}`}>{value || placeholder || "\u00a0"}</span>
        <Chevron />
      </button>
      {open && (
        <Sheet wide title={titleOf(btn.current)} onClose={() => close()}>
          <input
            data-autofocus
            aria-label={titleOf(btn.current)}
            autoComplete="off"
            className="field"
            placeholder={placeholder ?? L("Type or pick below", "Ketik atau pilih di bawah")}
            maxLength={maxLength}
            value={value}
            onFocus={(e) => { if (query == null) e.target.select(); }}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); if (query?.trim() && shown[0] != null) pick(shown[0]); else close(); }
              else if (e.key === "ArrowDown") { e.preventDefault(); list.current?.querySelector<HTMLElement>("[role=option]")?.focus(); }
            }}
          />
          <div ref={list} role="listbox" onKeyDown={arrows} className="-mx-2 mt-2 max-h-[min(45dvh,75dvh-12rem)] overflow-y-auto overscroll-contain">
            {shown.length === 0 && (
              <p className="px-3 py-2">
                {others?.length && !query
                  ? L("Nothing in this group yet — type to search the others", "Belum ada saran di kelompok ini — ketik untuk mencari di kelompok lain")
                  : L("No suggestion — free text is fine", "Tidak ada saran — teks bebas tetap bisa dipakai")}
              </p>
            )}
            {shown.map((o, i) => {
              const sel = catKey(o) === catKey(value);
              return (
                <Fragment key={o}>
                  {i === own && <p role="presentation" className="px-3 pb-1 pt-3 text-xs">{L("Other groups", "Kelompok lain")}</p>}
                  <div className="flex items-center">
                    <button type="button" role="option" aria-selected={sel} className={OPTION} onClick={() => pick(o)}>
                      <span className="min-w-0 flex-1 truncate">{o}</span>
                      {sel && <LineIcon name="check" stroke={2.2} className="shrink-0 text-brass" />}
                    </button>
                    {onRemove && (
                      <button type="button" title={removeLabel} aria-label={`${removeLabel}: ${o}`} onClick={() => onRemove(o)} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-umber hover:bg-hover hover:text-red-800">
                        <LineIcon name="close" />
                      </button>
                    )}
                  </div>
                </Fragment>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-fog pt-3">
            <div className="min-w-0">{footer}</div>
            <button type="button" className="text-btn shrink-0" onClick={() => close()}>{L("Done", "Selesai")}</button>
          </div>
        </Sheet>
      )}
    </>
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
