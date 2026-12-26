import { useMemo, useRef, useState } from "react";
import { Pop } from "@/components/Pop";
import { OPTION } from "@/components/Picker";

/** Isian keterangan bebas dengan saran dari catatan lama, pengganti kotak saran bawaan browser.
 *  ↓ ↑ = pilih · Enter = pakai yang disorot · Esc = tutup. */
export function NoteField({ id, className, value, onChange, past }: { id: string; className: string; value: string; onChange: (v: string) => void; past: string[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const shown = useMemo(() => {
    const q = value.trim().toLowerCase();
    return open && q ? past.filter((o) => o.toLowerCase().includes(q) && o !== value).slice(0, 5) : [];
  }, [open, past, value]);
  const close = () => { setOpen(false); setAt(-1); };
  const pick = (o: string) => { onChange(o); close(); };
  return (
    <div ref={box} className="relative" onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) close(); }}>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={shown[at] ? `${id}-${at}` : undefined}
        className={className}
        maxLength={300}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setAt(-1); }}
        onKeyDown={(e) => {
          if (!shown.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((at + (e.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1) + shown.length) % shown.length); }
          else if (e.key === "Enter" && shown[at]) { e.preventDefault(); pick(shown[at]); }
          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
        }}
      />
      {shown.length > 0 && (
        <Pop kind="menu" id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border border-fog bg-chrome-2 p-1.5 shadow-lg">
          {/* mousedown ditahan supaya fokus tetap di kotak isian */}
          {shown.map((o, i) => (
            <button key={o} id={`${id}-${i}`} type="button" role="option" aria-selected={i === at} tabIndex={-1} title={o} className={`${OPTION} text-sm ${i === at ? "bg-hover" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}>
              <span className="min-w-0 flex-1 truncate">{o}</span>
            </button>
          ))}
        </Pop>
      )}
    </div>
  );
}
