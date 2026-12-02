import { useSyncExternalStore } from "react";
import type { DebtMode } from "./finance";

/** CARA HITUNG UTANG milik vault (<vault>/settings.json → debtMode), sama seperti saran kategori (cat-prefs.ts).
 *  "pay" = saat bayar (bawaan) · "buy" = saat belanja (cara lama). Hanya mengubah cara menghitung; data transaksi tidak berubah,
 *  jadi bisa dipindah bolak-balik kapan saja. */
const DEFAULT: DebtMode = "pay";
let state: DebtMode = DEFAULT;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };

/** Muat dari vault yang sedang dibuka (dipanggil saat vault terbuka). */
export async function loadDebtMode() {
  try {
    const j = await (await fetch("/api/vault/settings")).json();
    const m = j.ok ? j.settings?.debtMode : undefined;
    state = m === "buy" || m === "pay" ? m : DEFAULT;
  } catch {
    state = DEFAULT;
  }
  emit();
}

export function useDebtMode(): [DebtMode, (m: DebtMode) => void] {
  const mode = useSyncExternalStore(subscribe, () => state, () => DEFAULT);
  const set = (m: DebtMode) => {
    if (m === state) return;
    state = m;
    emit();
    void fetch("/api/vault/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ debtMode: m }) }).catch(() => {});
  };
  return [mode, set];
}
