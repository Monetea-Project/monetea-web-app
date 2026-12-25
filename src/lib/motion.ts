import { useSyncExternalStore } from "react";

/**
 * ANIMASI (Pengaturan → Tampilan). Preferensi per perangkat (localStorage).
 *  · "system" = ikuti setelan "kurangi gerakan" di perangkat (bawaan)
 *  · "full"   = selalu beranimasi
 *  · "reduce" = kurangi animasi: garis detak di grafik Tujuan diam, transisi & animasi lain dimatikan
 * Hasil akhirnya dipasang sebagai `data-motion="reduce"` di <html>; globals.css mematikan animasi/transisi di bawahnya.
 */
export type MotionPref = "system" | "full" | "reduce";
export const MOTION_PREFS: MotionPref[] = ["system", "full", "reduce"];
const KEY = "finance-motion";
const DEFAULT: MotionPref = "system";

const read = (): MotionPref => {
  try { const v = localStorage.getItem(KEY); return MOTION_PREFS.includes(v as MotionPref) ? (v as MotionPref) : DEFAULT; } catch { return DEFAULT; }
};
const mq = typeof window !== "undefined" ? window.matchMedia?.("(prefers-reduced-motion: reduce)") : undefined;

let pref = read();
let reduced = false;
const listeners = new Set<() => void>();
export const onMotionChange = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };

function apply() {
  reduced = pref === "reduce" || (pref === "system" && !!mq?.matches);
  if (typeof document !== "undefined") {
    if (reduced) document.documentElement.dataset.motion = "reduce";
    else delete document.documentElement.dataset.motion;
  }
  listeners.forEach((l) => l());
}
apply();
mq?.addEventListener?.("change", apply);

export function setMotionPref(v: MotionPref) {
  pref = v;
  try { localStorage.setItem(KEY, v); } catch { /* penyimpanan tidak tersedia */ }
  apply();
}

/** true bila animasi harus dikurangi (setelan app atau, pada "system", setelan perangkat). */
export const isReducedMotion = () => reduced;

export function useMotionPref(): [MotionPref, (v: MotionPref) => void] {
  return [useSyncExternalStore(onMotionChange, () => pref, () => DEFAULT), setMotionPref];
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(onMotionChange, () => reduced, () => false);
}
