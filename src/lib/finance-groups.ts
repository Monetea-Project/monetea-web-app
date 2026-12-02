import { useCallback, useState } from "react";
import { looseKey } from "@/lib/finance";

/** Satu grup baris bernama sama. `solo` = hanya satu baris → tampil biasa tanpa induk. */
export type RowGroup<T> = { key: string; label: string; rows: T[]; solo: boolean };

/**
 * Kelompokkan baris menurut nama (Item). Nama dianggap sama bila hanya beda huruf besar/kecil, spasi, atau tanda hubung
 * (`looseKey`, sama dengan Kamus Ejaan). Urutan = kemunculan pertama; anggota satu grup dikumpulkan di tempat anggota pertama.
 * Nama kosong TIDAK pernah dikelompokkan (baris baru yang belum diisi tetap tampil sendiri).
 */
export function groupRows<T>(rows: T[], nameOf: (r: T) => string): RowGroup<T>[] {
  const out: RowGroup<T>[] = [];
  const at = new Map<string, RowGroup<T>>();
  rows.forEach((r, i) => {
    const raw = nameOf(r).trim();
    const k = raw ? looseKey(raw) : "";
    if (!k) {
      out.push({ key: `__solo${i}`, label: raw, rows: [r], solo: true });
      return;
    }
    const g = at.get(k);
    if (g) {
      g.rows.push(r);
      g.solo = false;
    } else {
      const ng: RowGroup<T> = { key: k, label: raw, rows: [r], solo: true };
      at.set(k, ng);
      out.push(ng);
    }
  });
  return out;
}

/** Keadaan buka/tutup grup (tidak disimpan; semua mulai tertutup). Kunci diawali penanda tabel supaya tidak bentrok. */
export function useOpenGroups() {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const isOpen = useCallback((k: string) => open.has(k), [open]);
  const toggle = useCallback((k: string) => setOpen((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; }), []);
  const openAll = useCallback((keys: string[]) => setOpen((s) => new Set([...s, ...keys])), []);
  const closeAll = useCallback((keys: string[]) => setOpen((s) => { const n = new Set(s); keys.forEach((k) => n.delete(k)); return n; }), []);
  return { isOpen, toggle, openAll, closeAll };
}
