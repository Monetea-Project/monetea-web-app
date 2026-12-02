import { useSyncExternalStore } from "react";

/** Preferensi SARAN kategori (bukan data keuangan): sembunyikan kategori bawaan & kategori tertentu dari dropdown.
 *  Disimpan MILIK VAULT di <vault>/settings.json (lewat /api/vault/settings) → ikut backup & pindah komputer bersama vault.
 *  Tidak mengubah transaksi, anggaran, maupun Kamus Ejaan. */
export type CatPrefs = { hideDefaults: boolean; hidden: string[] };

const EMPTY: CatPrefs = { hideDefaults: false, hidden: [] };
let state: CatPrefs = EMPTY;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };

const clean = (p: unknown): CatPrefs => {
  const r = (p ?? {}) as { hideDefaults?: unknown; hidden?: unknown };
  return { hideDefaults: r.hideDefaults === true, hidden: Array.isArray(r.hidden) ? r.hidden.filter((x): x is string => typeof x === "string") : [] };
};

/** Muat dari vault yang sedang dibuka (dipanggil saat vault terbuka). */
export async function loadCatPrefs() {
  try {
    const j = await (await fetch("/api/vault/settings")).json();
    state = j.ok ? clean(j.settings?.catPrefs) : EMPTY;
  } catch {
    state = EMPTY;
  }
  emit();
}

function write(next: CatPrefs) {
  state = next;
  emit();
  void fetch("/api/vault/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ catPrefs: next }) }).catch(() => {});
}

export const catKey = (s: string) => s.trim().toLowerCase();

export function useCatPrefs() {
  const prefs = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  return {
    prefs,
    setHideDefaults: (v: boolean) => write({ ...state, hideDefaults: v }),
    hide: (cat: string) => { if (!state.hidden.includes(catKey(cat))) write({ ...state, hidden: [...state.hidden, catKey(cat)] }); },
    unhideAll: () => write({ ...state, hidden: [] }),
  };
}
