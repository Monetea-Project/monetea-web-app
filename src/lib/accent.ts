import { useSyncExternalStore } from "react";

/** WARNA AKSEN (tombol aktif, status bar, tanggal terpilih, tautan…). Bawaan = KUNING seperti logo; bisa diganti di ⚙ Pengaturan.
 *  Tiap aksen punya pasangan per tema: `on` = warna teks DI ATAS aksen (kuning → teks gelap supaya terbaca), `link` = warna teks
 *  aksen di atas latar (di tema terang kuning dibuat lebih tua supaya terbaca), `hover` = aksen saat disorot.
 *  Disimpan per aplikasi (localStorage), seperti tema & bahasa. Ditulis ke variabel CSS --color-brass / --color-on-brass /
 *  --color-link / --color-olive-deep lewat satu <style> (menimpa nilai bawaan di globals.css). */
type Tone = { accent: string; on: string; link: string; hover: string };
export type AccentId = "amber" | "blue" | "green" | "teal" | "purple" | "rose";
export const ACCENTS: { id: AccentId; name: { en: string; id: string }; dark: Tone; light: Tone }[] = [
  { id: "amber", name: { en: "Yellow", id: "Kuning" }, dark: { accent: "#F59E0B", on: "#1C1400", link: "#FBBF24", hover: "#FBBF24" }, light: { accent: "#F59E0B", on: "#1C1400", link: "#B45309", hover: "#D97706" } },
  { id: "blue", name: { en: "Blue", id: "Biru" }, dark: { accent: "#0078D4", on: "#FFFFFF", link: "#4DAAFC", hover: "#026EC1" }, light: { accent: "#005FB8", on: "#FFFFFF", link: "#005FB8", hover: "#0258A8" } },
  { id: "green", name: { en: "Green", id: "Hijau" }, dark: { accent: "#16A34A", on: "#FFFFFF", link: "#4ADE80", hover: "#15803D" }, light: { accent: "#15803D", on: "#FFFFFF", link: "#15803D", hover: "#166534" } },
  { id: "teal", name: { en: "Teal", id: "Toska" }, dark: { accent: "#0D9488", on: "#FFFFFF", link: "#2DD4BF", hover: "#0F766E" }, light: { accent: "#0F766E", on: "#FFFFFF", link: "#0F766E", hover: "#115E59" } },
  { id: "purple", name: { en: "Purple", id: "Ungu" }, dark: { accent: "#7C3AED", on: "#FFFFFF", link: "#A78BFA", hover: "#6D28D9" }, light: { accent: "#6D28D9", on: "#FFFFFF", link: "#6D28D9", hover: "#5B21B6" } },
  { id: "rose", name: { en: "Pink", id: "Merah muda" }, dark: { accent: "#DB2777", on: "#FFFFFF", link: "#F472B6", hover: "#BE185D" }, light: { accent: "#BE185D", on: "#FFFFFF", link: "#BE185D", hover: "#9D174D" } },
];
export const DEFAULT_ACCENT: AccentId = "amber";

const KEY = "finance-accent";
const EVENT = "finance-accent-change";
const STYLE_ID = "kasbook-accent";

function read(): AccentId {
  try {
    const v = localStorage.getItem(KEY);
    return ACCENTS.some((a) => a.id === v) ? (v as AccentId) : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

const vars = (t: Tone) => `--color-brass:${t.accent};--color-on-brass:${t.on};--color-link:${t.link};--color-olive-deep:${t.hover};`;

function paint(id: AccentId) {
  const a = ACCENTS.find((x) => x.id === id) ?? ACCENTS[0];
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ID;
    document.head.append(el);
  }
  // selektor lebih spesifik dari :root / html.dark di globals.css → menimpa nilai bawaan
  el.textContent = `html:root{${vars(a.light)}}html.dark:root{${vars(a.dark)}}`;
}

export function applyAccent(id: AccentId) {
  try { localStorage.setItem(KEY, id); } catch { /* penyimpanan tidak tersedia */ }
  paint(id);
  window.dispatchEvent(new Event(EVENT));
}

// dipasang saat modul dimuat (sebelum React merender) → tidak ada kedip warna lama
if (typeof document !== "undefined") paint(read());

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

export function useAccent(): [AccentId, (id: AccentId) => void] {
  return [useSyncExternalStore(subscribe, read, () => DEFAULT_ACCENT), applyAccent];
}
