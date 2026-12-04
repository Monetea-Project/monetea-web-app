import { useSyncExternalStore } from "react";

/** NAMA PANGGILAN untuk sapaan di Dasbor (Pengaturan → Profil). Milik vault (<vault>/settings.json → nickname),
 *  sama seperti cara hitung utang (debt-mode.ts) → ikut backup & pindah komputer bersama vault. Kosong = sapaan tanpa nama. */
let state = "";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };

let saveTimer: ReturnType<typeof setTimeout> | undefined;

/** Muat dari vault yang sedang dibuka (dipanggil saat vault terbuka). */
export async function loadNickname() {
  // simpanan tertunda dari vault sebelumnya jangan sampai tertulis ke vault yang baru dibuka
  clearTimeout(saveTimer);
  try {
    const j = await (await fetch("/api/vault/settings")).json();
    state = j.ok && typeof j.settings?.nickname === "string" ? j.settings.nickname : "";
  } catch {
    state = "";
  }
  emit();
}

export function useNickname(): [string, (v: string) => void] {
  const name = useSyncExternalStore(subscribe, () => state, () => "");
  const set = (v: string) => {
    const next = v.slice(0, 40);
    if (next === state) return;
    state = next;
    emit();
    // simpan setelah berhenti mengetik sebentar (tidak menulis berkas tiap huruf)
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void fetch("/api/vault/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nickname: state.trim() }) }).catch(() => {});
    }, 500);
  };
  return [name, set];
}

/** Buka pop-up Pengaturan dari mana saja (Shell mendengarkan event ini), opsional langsung ke satu bagian. */
export const OPEN_SETTINGS = "monetea:open-settings";
export const openSettings = (section?: string) => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: section }));
