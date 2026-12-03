import { useSyncExternalStore } from "react";
import { useTheme, type Theme } from "@/lib/theme";

/** WARNA NAIK / TURUN (hijau = pemasukan, aset, naik · merah = pengeluaran, kewajiban, turun), dipilih di ⚙ Pengaturan → Tampilan.
 *  · soft  (Lembut) = nilai bawaan tema di globals.css (--color-olive / --color-red-800), saturasi rendah
 *  · vivid (Tegas)  = hijau & merah jenuh
 *  Kelas Tailwind (text-olive, bg-red-800, …) ikut lewat variabel CSS; grafik SVG memakai warna hex dari useSignal().
 *  Disimpan per aplikasi (localStorage), seperti aksen. */
export type Saturation = "soft" | "vivid";
export const SATURATIONS: Saturation[] = ["soft", "vivid"];
const DEFAULT: Saturation = "soft";

/** harus sama dengan --color-olive / --color-red-800 di globals.css (soft) */
export const SIGNAL: Record<Saturation, Record<Theme, { pos: string; neg: string }>> = {
  soft: { light: { pos: "#16825d", neg: "#c72e0f" }, dark: { pos: "#4ec9b0", neg: "#f48771" } },
  vivid: { light: { pos: "#059669", neg: "#e11d48" }, dark: { pos: "#10b981", neg: "#f43f5e" } },
};

const KEY = "finance-saturation";
const EVENT = "finance-saturation-change";
const STYLE_ID = "kasbook-saturation";

function read(): Saturation {
  try {
    const v = localStorage.getItem(KEY);
    return SATURATIONS.includes(v as Saturation) ? (v as Saturation) : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

const vars = (c: { pos: string; neg: string }) => `--color-olive:${c.pos};--color-red-800:${c.neg};--color-red-900:${c.neg};`;

function paint(s: Saturation) {
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ID;
    document.head.append(el);
  }
  // soft = nilai bawaan globals.css; vivid menimpa dengan selektor lebih spesifik
  el.textContent = s === "vivid" ? `html:root{${vars(SIGNAL.vivid.light)}}html.dark:root{${vars(SIGNAL.vivid.dark)}}` : "";
}

export function applySaturation(s: Saturation) {
  try { localStorage.setItem(KEY, s); } catch { /* penyimpanan tidak tersedia */ }
  paint(s);
  window.dispatchEvent(new Event(EVENT));
}

// dipasang saat modul dimuat (sebelum React merender) → tidak ada kedip warna lama
if (typeof document !== "undefined") paint(read());

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

export function useSaturation(): [Saturation, (s: Saturation) => void] {
  return [useSyncExternalStore(subscribe, read, () => DEFAULT), applySaturation];
}

/** Warna hex naik/turun untuk tema & saturasi yang aktif (untuk atribut SVG yang tidak bisa memakai var()). */
export function useSignal() {
  const [theme] = useTheme();
  const [sat] = useSaturation();
  return SIGNAL[sat][theme];
}
