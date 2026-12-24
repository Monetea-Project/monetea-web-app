import { Caret } from "../Fold";
import { unfold, unfoldRows } from "../../lib/unfold";
/** Tombol ▸/▾ untuk baris induk grup (logika pengelompokan ada di src/lib/finance-groups.ts). */
export function GroupToggle({ open, onToggle, label, count, arrow = true }: { open: boolean; onToggle: () => void; label: string; count: number; arrow?: boolean }) {
  return (
    <button type="button" aria-expanded={open} onClick={(e) => unfoldRows(e.currentTarget, onToggle)} className="flex w-full items-baseline gap-2 text-left font-bold hover:text-brass">
      {arrow && <Caret open={open} className="w-3 text-brass" />}
      <span>{label || "—"}</span>
      <span className="text-xs font-normal text-umber">({count})</span>
    </button>
  );
}

/** ▸/▾ untuk kolom No baris induk: nama induk jadi sejajar dengan nama di baris lain (pakai GroupToggle arrow={false} di sel nama) */
export function GroupArrow({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return <button type="button" tabIndex={-1} aria-hidden className="text-brass" onClick={(e) => unfoldRows(e.currentTarget, onToggle)}><Caret open={open} /></button>;
}

/** Tombol "Buka semua / Tutup semua" untuk satu tabel. */
export function GroupAllButtons({ keys, openAll, closeAll, openLabel, closeLabel }: { keys: string[]; openAll: (k: string[]) => void; closeAll: (k: string[]) => void; openLabel: string; closeLabel: string }) {
  if (keys.length === 0) return null;
  return (
    <span className="inline-flex gap-4">
      <button type="button" className="text-btn !py-0" onClick={(e) => unfold(e.currentTarget.closest("tr") ?? e.currentTarget, () => openAll(keys))}>{openLabel}</button>
      <button type="button" className="text-btn text-btn-muted !py-0" onClick={(e) => unfold(e.currentTarget.closest("tr") ?? e.currentTarget, () => closeAll(keys))}>{closeLabel}</button>
    </span>
  );
}
