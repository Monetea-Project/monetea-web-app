import { useCallback, useSyncExternalStore } from "react";
import { isReducedMotion } from "./motion";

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
const dimColor = (theme: Theme, name: string, level: number) => {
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
  let el = document.getElementById("monetea-dim") as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = "monetea-dim";
    document.head.appendChild(el);
  }
  el.textContent = `html:not(.dark){${rule("light")}}html.dark{${rule("dark")}}`;
}

/** Aplikasi desktop: warna simbol tombol jendela (_ □ X) ikut tema; latarnya tembus. */
const syncTitleBar = (theme: Theme) =>
  (globalThis as { monetea?: { setTitleBar?: (t: Theme) => Promise<void> } }).monetea?.setTitleBar?.(theme).catch(() => {});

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

/** Tema Otomatis: terang jam 06.00–17.59, gelap di luar itu (jam perangkat). KEY tetap menyimpan tema yang terakhir tampil, jadi aplikasi dibuka dengan tema lama dulu, lalu berganti. */
export type ThemePref = Theme | "auto";
const AUTO_KEY = "finance-theme-auto";
const readPref = (): ThemePref => { try { return localStorage.getItem(AUTO_KEY) ? "auto" : readTheme(); } catch { return readTheme(); } };
const themeNow = (): Theme => { const h = new Date().getHours(); return h >= 6 && h < 18 ? "light" : "dark"; };
/** Pilihan pengguna: memilih terang/gelap sendiri mematikan Otomatis. */
function pickTheme(v: ThemePref) {
  try { if (v === "auto") localStorage.setItem(AUTO_KEY, "1"); else localStorage.removeItem(AUTO_KEY); } catch { /* penyimpanan tidak tersedia */ }
  window.dispatchEvent(new Event(EVENT));
  void switchTheme(v === "auto" ? themeNow() : v);
}
if (typeof document !== "undefined") {
  const due = () => readPref() === "auto" && themeNow() !== readTheme();
  // layar pembuka selesai (index.html): langitnya naik menutupi logo, jadi layar itu tidak perlu memudar sendiri
  window.addEventListener("splash-end", (e) => {
    if (!due()) return;
    if (!isReducedMotion() && !document.hidden) e.preventDefault();
    void switchTheme(themeNow());
  });
  // selama aplikasi terbuka, termasuk setelah laptop bangun dari tidur
  setInterval(() => { if (!document.hidden && !document.getElementById("splash") && document.getElementById("root")?.childElementCount && due()) void switchTheme(themeNow()); }, 1000);
}

const GLIDE = "cubic-bezier(0.45, 0, 0.15, 1)"; // mulai pelan, lalu melambat panjang sampai berhenti
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315].map((r) => `<path d="M60 8v14" transform="rotate(${r} 60 60)"/>`).join("");
const SKY: Record<Theme, string> = {
  light: `<g stroke="#f59e0b" stroke-width="7" stroke-linecap="round">${RAYS}</g><circle cx="60" cy="60" r="28" fill="#ffc53d"/>`,
  dark: `<path d="M98 74A42 42 0 1 1 46 22a34 34 0 0 0 52 52Z" fill="#f3d27a" stroke="#d9a93a" stroke-width="3" stroke-linejoin="round"/>`,
};

/** Satu ketukan di tengah layar: mengecil, membesar sedikit, lalu kembali. Gambarnya berganti selama ketukan ini (TURN). */
export const beat = (el: Element) => play(el, [
  { transform: "none", easing: "ease-in" },
  { transform: "scale(0.8)", offset: 0.18, easing: "ease-out" },
  { transform: "scale(1.12)", offset: 0.6, easing: "ease-in-out" },
  { transform: "none" },
], 620, { easing: "linear" });
export const TURN = { duration: 480, delay: 110, easing: GLIDE, fill: "both" } as const;

/** Satu gambar yang bisa berubah dari matahari ke bulan: sinarnya hilang, bulatannya membesar, lalu tergigit jadi sabit. Letaknya sama dengan SKY. */
const SUN_MOON = `<mask id="moon-bite"><path d="M-60-60h240v240h-240z" fill="#fff"/><circle cx="72" cy="48" r="36.8" fill="#000"/></mask>
  <g stroke="#f59e0b" stroke-width="7" stroke-linecap="round">${RAYS}</g><g mask="url(#moon-bite)"><circle cx="58" cy="62" r="42"/></g>`;

/** Animasi ganti tema (Pengaturan → Tampilan), per perangkat. */
export type ThemeFx = "swipe" | "radial";
export const THEME_FX: ThemeFx[] = ["swipe", "radial"];
const FX_KEY = "finance-theme-fx";
const readFx = (): ThemeFx => {
  try { const v = localStorage.getItem(FX_KEY) as ThemeFx; return THEME_FX.includes(v) ? v : "swipe"; } catch { return "swipe"; }
};
const setFx = (v: ThemeFx) => {
  try { localStorage.setItem(FX_KEY, v); } catch { /* penyimpanan tidak tersedia */ }
  window.dispatchEvent(new Event(EVENT));
};

export const play = (el: Element, frames: Keyframe[], duration: number, more?: KeyframeAnimationOptions) => el.animate(frames, { duration, easing: GLIDE, fill: "forwards", ...more }).finished;

/** Lekukan tepi layar yang naik (viewBox 1440×320): puncak dan lembah bergantian dengan tinggi dan jarak acak, jadi bentuknya beda setiap kali. */
export function wavePath() {
  const n = 8 + Math.floor(Math.random() * 5), first = Math.random() < 0.5 ? 0 : 1;
  const y = (i: number) => Math.round(i % 2 === first ? 10 + Math.random() * 100 : 150 + Math.random() * 110);
  let x0 = 0, y0 = y(0), d = `M0 ${y0}`;
  for (let i = 1; i <= n; i++) {
    const x1 = i === n ? 1440 : Math.round((i + (Math.random() - 0.5) * 0.6) * 1440 / n), y1 = y(i), mid = (x0 + x1) / 2;
    d += `C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`;
    [x0, y0] = [x1, y1];
  }
  return `${d}V320H0Z`;
}
const wave = (sky: Theme, edge: "top" | "bottom") => `<svg class="theme-wave" data-sky="${sky}" data-edge="${edge}" viewBox="0 0 1440 320"><path d="${wavePath()}"/></svg>`;

/** Langit tema LAMA naik bersama mataharinya (atau bulannya) → satu ketukan di tengah: matahari ↔ bulan dan warna langit ikut berganti → keluar ke atas. */
async function swipe(sky: Element, orb: SVGElement, theme: Theme, swap: () => Promise<void>) {
  orb.innerHTML = SUN_MOON;
  const next = document.createElement("i");
  next.dataset.sky = theme;
  orb.before(next);
  // tepi atas terlihat saat naik (langit lama), tepi bawah saat keluar (langit baru); ditaruh di belakang langit supaya sambungannya tidak tampak
  sky.insertAdjacentHTML("afterbegin", wave(theme === "dark" ? "light" : "dark", "top") + wave(theme, "bottom"));
  const [bite, disc] = orb.querySelectorAll("circle"), rays = orb.querySelector("g")!;
  // [matahari, bulan]; ke tema terang dimainkan terbalik
  const turn = ([
    [rays, "60px 60px", { transform: "none", opacity: 1 }, { transform: "rotate(45deg) scale(0.4)", opacity: 0 }],
    [disc, "58px 62px", { transform: "translate(2px, -2px) scale(0.667)", fill: "#ffc53d" }, { transform: "none", fill: "#f3d27a" }],
    [bite, "72px 48px", { transform: "translate(64px, -64px)" }, { transform: "none" }],
  ] as [SVGElement, string, Keyframe, Keyframe][]).map(([el, origin, sun, moon]) => {
    el.style.transformOrigin = origin;
    return el.animate(theme === "dark" ? [sun, moon] : [moon, sun], TURN);
  });
  turn.push(next.animate([{ opacity: 0 }, { opacity: 1 }], { ...TURN, easing: "ease-in-out" }));
  turn.forEach((a) => a.pause());
  await Promise.all([
    play(sky, [{ transform: "translateY(calc(100% + var(--wave)))" }, { transform: "none" }], 700),
    play(orb, [{ transform: "translateY(45vh)" }, { transform: "none" }], 900),
  ]);
  turn.forEach((a) => a.play());
  await Promise.all([
    beat(orb),
    ...turn.map((a) => a.finished),
  ]);
  await swap();
  await play(sky, [{ transform: "none" }, { transform: "translateY(calc(-100% - var(--wave)))" }], 700);
}

/** Matahari/bulan naik sedikit melewati tengah lalu mendarat di tengah → warna polos menyebar dari situ, lalu ia hilang dan warnanya terbuka dari tengah. */
async function radial(fill: Element, orb: Element, swap: () => Promise<void>) {
  const time = 1150, land = 0.78; // bagian waktu saat menyentuh tengah
  await Promise.all([
    play(orb, [
      { transform: "translateY(calc(50vh + 100%))", easing: GLIDE },
      { transform: "translateY(-32px)", offset: 0.6, easing: "ease-in" },
      { transform: "scale(0.92)", offset: land, easing: "ease-out" },
      { transform: "translateY(-8px)", offset: 0.89, easing: "ease-in" },
      { transform: "none" },
    ], time, { easing: "linear" }),
    play(fill, [{ "--edge": "0px" }, { "--edge": "calc(75vmax + 100px)" }], 750, { delay: time * land }),
  ]);
  await swap();
  await Promise.all([
    play(orb, [{ transform: "none", opacity: 1 }, { transform: "scale(0)", opacity: 0 }], 260),
    play(fill, [{ "--hole": "-100px" }, { "--hole": "75vmax" }], 750),
  ]);
}

/** Gaya tampilan (Pengaturan → Tampilan): data-glass = kartu & jendela kaca, data-aurora = warna bergerak di latar (globals.css). */
export type UiStyle = "flat" | "flat-aurora" | "glass" | "glass-aurora";
export const UI_STYLES: UiStyle[] = ["flat", "flat-aurora", "glass", "glass-aurora"];
const UI_KEY = "finance-ui";
const readUi = (): UiStyle => {
  try {
    const v = localStorage.getItem(UI_KEY) as UiStyle;
    // sebelum ada pilihan ini, aurora 0 berarti semuanya mati
    return UI_STYLES.includes(v) ? v : localStorage.getItem(AURORA_KEY) === "0" ? "flat" : "glass-aurora";
  } catch { return "glass-aurora"; }
};
/** Kepekatan aurora, 5–100; dipasang sebagai --aurora di <html>. */
const AURORA_KEY = "finance-aurora", AURORA_DEFAULT = 75;
const readAurora = () => {
  try {
    const v = Number(localStorage.getItem(AURORA_KEY));
    return v > 0 ? Math.min(100, v) : AURORA_DEFAULT;
  } catch { return AURORA_DEFAULT; }
};
function paintUi() {
  const ui = readUi(), root = document.documentElement;
  root.toggleAttribute("data-glass", ui.startsWith("glass"));
  root.toggleAttribute("data-aurora", ui.endsWith("aurora"));
  root.style.setProperty("--aurora", `${readAurora() * 0.2}%`); // paling pekat 20% warna: teks abu harus tetap terbaca
}
const saveUi = (key: string, v: string) => {
  try { localStorage.setItem(key, v); } catch { /* penyimpanan tidak tersedia */ }
  paintUi();
  window.dispatchEvent(new Event(EVENT));
};
const setUi = (v: UiStyle) => saveUi(UI_KEY, v);
const setAurora = (v: number) => saveUi(AURORA_KEY, String(v));
if (typeof document !== "undefined") paintUi();

let switching = false;
/** Ganti tema dengan animasi: tema berganti selagi layar tertutup penuh oleh animasi pilihannya. */
export async function switchTheme(theme: Theme) {
  if (theme === readTheme() || switching) return;
  if (isReducedMotion() || document.hidden) return applyTheme(theme);
  switching = true;
  const root = document.documentElement, fx = readFx();
  const sky = document.createElement("div");
  sky.className = "theme-sky";
  sky.dataset.fx = fx;
  sky.setAttribute("aria-hidden", "true");
  sky.innerHTML = `<i data-sky="${fx === "radial" ? theme : readTheme()}"></i><svg viewBox="0 0 120 120" width="120" height="120" fill="none">${SKY[theme]}</svg>`;
  document.body.append(sky);
  const fill = sky.querySelector("i")!, orb = sky.querySelector("svg")!;
  const swap = async () => {
    root.dataset.theming = "";
    applyTheme(theme);
    document.getElementById("splash")?.remove();
    // tema baru digambar dulu selagi masih tertutup, supaya gerakan keluarnya tidak tersendat
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 80)));
  };
  try {
    await (fx === "radial" ? radial(fill, orb, swap) : swipe(sky, orb, theme, swap));
  } finally {
    if (readTheme() !== theme) applyTheme(theme);
    document.getElementById("splash")?.remove();
    delete root.dataset.theming;
    sky.remove();
    switching = false;
  }
}
/** atur kegelapan tema `theme` (0–100); langsung terlihat & tersimpan */
export function applyDim(theme: Theme, level: number) {
  try { localStorage.setItem(DIM_KEY[theme], String(Math.min(100, Math.max(0, Math.round(level))))); } catch { /* penyimpanan tidak tersedia */ }
  writeDimStyle();
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light" as Theme);
  return [theme, useCallback((t: Theme) => pickTheme(t), [])];
}
export const useThemePref = (): [ThemePref, (v: ThemePref) => void] => [useSyncExternalStore(subscribe, readPref, () => "light" as ThemePref), pickTheme];
export const useThemeFx = (): [ThemeFx, (v: ThemeFx) => void] => [useSyncExternalStore(subscribe, readFx, () => "swipe" as ThemeFx), setFx];
export const useUi = (): [UiStyle, (v: UiStyle) => void] => [useSyncExternalStore(subscribe, readUi, () => "glass-aurora" as UiStyle), setUi];
export const useAurora = (): [number, (v: number) => void] => [useSyncExternalStore(subscribe, readAurora, () => AURORA_DEFAULT), setAurora];
/** kegelapan tema `theme` (0–100) + pengaturnya */
export function useDim(theme: Theme): [number, (v: number) => void] {
  const level = useSyncExternalStore(subscribe, () => readDim(theme), () => 0);
  return [level, useCallback((v: number) => applyDim(theme, v), [theme])];
}
