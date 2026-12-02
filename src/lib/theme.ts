import { useCallback, useSyncExternalStore } from "react";

/** Tema tampilan (terang/gelap): kelas `dark` di <html>, disimpan di localStorage. index.html memasangnya sebelum render (tanpa kedip). */
export type Theme = "light" | "dark";
const KEY = "finance-theme";
const EVENT = "finance-theme-change";

export function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

// ── KEGELAPAN / REDUP (slider di Pengaturan), 0–100, tersimpan PER TEMA ──
// Terang: putih → krem/abu lembut (tidak silau). Gelap: abu gelap → hitam pekat (nyaman malam / layar OLED).
// Hanya warna LATAR & garis yang bergeser (+ teks samar sedikit disesuaikan agar tetap terbaca); warna aksen tidak berubah.
// Ditulis ke satu <style> (html:not(.dark) & html.dark) → berganti tema tidak perlu dihitung ulang.
const DIM_KEY: Record<Theme, string> = { light: "finance-dim-light", dark: "finance-dim-dark" };
/** variabel CSS: [nilai bawaan di globals.css, nilai pada kegelapan 100] */
const DIM: Record<Theme, Record<string, [string, string]>> = {
  light: {
    "--color-paper": ["#ffffff", "#d3cec2"],
    "--color-parchment": ["#ffffff", "#d3cec2"],
    "--color-chrome": ["#f8f8f8", "#c9c4b8"],
    "--color-chrome-2": ["#ffffff", "#dad5c9"],
    "--color-fog": ["#e5e5e5", "#b5b0a4"],
    "--color-umber": ["#6e7681", "#545a62"],
  },
  dark: {
    "--color-paper": ["#1f1f1f", "#000000"],
    "--color-parchment": ["#1f1f1f", "#000000"],
    "--color-chrome": ["#181818", "#000000"],
    "--color-chrome-2": ["#262626", "#0c0c0c"],
    "--color-fog": ["#3c3c3c", "#262626"],
    "--color-ink": ["#cccccc", "#bdbdbd"],
  },
};
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) =>
  "#" + hex(a).map((x, i) => Math.round(x + (hex(b)[i] - x) * t).toString(16).padStart(2, "0")).join("");
/** warna satu variabel pada tingkat kegelapan `level` (0–100) */
export const dimColor = (theme: Theme, name: string, level: number) => {
  const [a, b] = DIM[theme][name];
  return mix(a, b, Math.min(100, Math.max(0, level)) / 100);
};

export function readDim(theme: Theme): number {
  try {
    const v = Number(localStorage.getItem(DIM_KEY[theme]));
    return Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 0;
  } catch {
    return 0;
  }
}
function writeDimStyle() {
  const rule = (t: Theme) => {
    const lv = readDim(t);
    return lv ? Object.keys(DIM[t]).map((k) => `${k}:${dimColor(t, k, lv)};`).join("") : "";
  };
  let el = document.getElementById("kasbook-dim") as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = "kasbook-dim";
    document.head.appendChild(el);
  }
  el.textContent = `html:not(.dark){${rule("light")}}html.dark{${rule("dark")}}`;
}

/** Aplikasi desktop: warna tombol jendela (_ □ X) ikut tema & kegelapan (= warna title bar / chrome). */
const syncTitleBar = (theme: Theme) =>
  (globalThis as { kasbook?: { setTitleBar?: (t: Theme, color?: string) => Promise<void> } }).kasbook?.setTitleBar?.(theme, dimColor(theme, "--color-chrome", readDim(theme))).catch(() => {});

if (typeof document !== "undefined") {
  writeDimStyle();
  void syncTitleBar(document.documentElement.classList.contains("dark") ? "dark" : "light");
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  void syncTitleBar(theme);
  try { localStorage.setItem(KEY, theme); } catch { /* penyimpanan tidak tersedia */ }
  window.dispatchEvent(new Event(EVENT));
}
/** atur kegelapan tema `theme` (0–100); langsung terlihat & tersimpan */
export function applyDim(theme: Theme, level: number) {
  try { localStorage.setItem(DIM_KEY[theme], String(Math.min(100, Math.max(0, Math.round(level))))); } catch { /* penyimpanan tidak tersedia */ }
  writeDimStyle();
  if (readTheme() === theme) void syncTitleBar(theme);
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light" as Theme);
  return [theme, useCallback((t: Theme) => applyTheme(t), [])];
}
/** kegelapan tema `theme` (0–100) + pengaturnya */
export function useDim(theme: Theme): [number, (v: number) => void] {
  const level = useSyncExternalStore(subscribe, () => readDim(theme), () => 0);
  return [level, useCallback((v: number) => applyDim(theme, v), [theme])];
}
