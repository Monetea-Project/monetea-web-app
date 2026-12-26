import type { Lang } from "./i18n";
import { motionReduced } from "./stagger";
import { TURN, beat, play, wavePath } from "./theme";

/**
 * LAYAR TRANSISI Menu Utama ↔ vault ↔ Ekspor. Layar berwarna halaman (dengan aurora), bertepi gelombang, naik menutupi aplikasi sambil membawa nama lama,
 * huruf nama lama bergulir satu per satu menjadi nama baru (seperti angka di Roll.tsx), lalu layarnya naik lagi dan membuka halaman baru. Halaman berpindah selagi tertutup penuh.
 */
export const MAIN_MENU = { en: "Main Menu", id: "Menu Utama" } as const;
const RISE = 650, READ = 300, SWAP = 650, STAGGER = 300; // ms: layar naik · jeda membaca · satu huruf bergulir · selisih huruf pertama dan terakhir
const MOVE = "cubic-bezier(0.7, 0, 0.2, 1)";
const wave = (flip = "") => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 320"><path d="${wavePath()}" ${flip}/></svg>`)}")`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Isi `box` dengan nama lama, satu kolom per huruf; panggil hasilnya untuk menggulirnya ke nama baru. Huruf yang sama di tempat yang sama diam. */
function rollText(box: HTMLElement, from: string, to: string) {
  const widths = (chars: string[]) => {
    box.textContent = chars.join("");
    const range = document.createRange();
    let at = 0;
    return chars.map((c) => { range.setStart(box.firstChild!, at); range.setEnd(box.firstChild!, at += c.length); return range.getBoundingClientRect().width; });
  };
  // nama yang tidak muat dipotong di sini: text-overflow menimpa huruf bila isinya kotak-kotak
  const fit = (name: string) => {
    const chars = [...new Intl.Segmenter().segment(name)].map((s) => s.segment), all = widths(chars);
    let room = innerWidth - 48 - 40, k = 0; // tepi layar kiri-kanan · tempat "…"
    if (all.reduce((x, y) => x + y, 0) <= room + 40) return chars;
    while ((room -= all[k]) >= 0) k++;
    return [...chars.slice(0, k), "…"];
  };
  const a = fit(from), b = fit(to), wb = widths(b), wa = widths(a), n = Math.max(a.length, b.length);
  box.textContent = "";
  const cols = Array.from({ length: n }, (_, i) => {
    const cell = box.appendChild(document.createElement("span")), col = cell.appendChild(document.createElement("span"));
    cell.style.width = `${wa[i] ?? 0}px`;
    const steps = a[i] === b[i] ? [a[i]] : a[i] && b[i] ? [a[i], b[(i + 1) % b.length], b[(i + 2) % b.length], b[i]] : [a[i] ?? "", b[i] ?? ""];
    for (const c of steps) col.appendChild(document.createElement("span")).textContent = c;
    return { cell, col, up: 100 - 100 / steps.length };
  });
  return () => Promise.all(cols.flatMap(({ cell, col, up }, i) => {
    const time = { duration: SWAP, delay: STAGGER * i / n, easing: MOVE, fill: "both" } as const;
    return [
      cell.animate([{ width: `${wa[i] ?? 0}px` }, { width: `${wb[i] ?? 0}px` }], time).finished,
      col.animate([{ transform: "none" }, { transform: `translateY(-${up}%)` }], time).finished,
    ];
  }));
}
/** Layar bertepi gelombang, warnanya sama dengan halaman. */
function newScreen() {
  const screen = document.createElement("div");
  screen.className = "screen-switch";
  screen.setAttribute("aria-hidden", "true");
  screen.style.setProperty("--wave-top", wave());
  screen.style.setProperty("--wave-bottom", wave('transform="matrix(1 0 0 -1 0 320)"'));
  screen.append(document.createElement("i"));
  document.body.append(screen);
  const run = (a: string, b: string) => screen.animate([{ transform: `translateY(${a})` }, { transform: `translateY(${b})` }], { duration: RISE, easing: MOVE, fill: "both" }).finished;
  return { screen, rise: () => run("calc(100% + var(--wave))", "0px"), leave: () => run("0px", "calc(-100% - var(--wave))") };
}
let ready: (() => void) | null = null;
/** Dipanggil halaman tujuan setelah datanya tampil. */
export const screenReady = () => ready?.();

export async function screenSwitch(from: string, to: string, go: () => unknown) {
  const app = document.getElementById("root");
  if (app?.inert) return; // transisi lain masih berjalan
  if (!app || motionReduced()) { await go(); return; }
  const { screen, rise, leave } = newScreen();
  const roll = rollText(screen.appendChild(document.createElement("p")), from, to);
  app.inert = true; // klik tidak boleh sampai ke halaman yang sedang ditinggalkan
  try {
    await rise();
    const loaded = new Promise<void>((r) => { ready = r; });
    await Promise.all([go(), sleep(READ)]);
    await roll();
    await Promise.all([Promise.race([loaded, sleep(4000)]), sleep(READ)]); // paling lama 4 detik, supaya layar tidak tersangkut
    await leave();
  } finally {
    ready = null;
    screen.remove();
    app.inert = false;
  }
}

const FLAG: Record<Lang, string> = {
  id: `<path fill="#e11d2e" d="M0 0h60v20H0z"/><path fill="#fff" d="M0 20h60v20H0z"/>`,
  en: `<clipPath id="flag-uk"><path d="M30 20h30v20zv20h-30zh-30v-20zv-20h30z"/></clipPath><path fill="#012169" d="M0 0h60v40H0z"/><path stroke="#fff" stroke-width="8" d="m0 0 60 40m0-40L0 40"/><path stroke="#c8102e" stroke-width="5" clip-path="url(#flag-uk)" d="m0 0 60 40m0-40L0 40"/><path stroke="#fff" stroke-width="13" d="M30 0v40M0 20h60"/><path stroke="#c8102e" stroke-width="8" d="M30 0v40M0 20h60"/>`,
};
/** Ganti bahasa: seperti ganti tema (theme.ts → swipe), tetapi yang berganti di tengah adalah benderanya. `swap` mengganti bahasa selagi layar tertutup. */
export async function flagSwitch(from: Lang, to: Lang, swap: () => void) {
  const app = document.getElementById("root");
  if (!app || motionReduced() || document.hidden) return swap();
  const focused = document.activeElement as HTMLElement | null;
  const { screen, rise, leave } = newScreen();
  const flag = screen.appendChild(document.createElement("div"));
  flag.className = "lang-flag";
  flag.innerHTML = [from, to].map((l) => `<svg viewBox="0 0 60 40">${FLAG[l]}</svg>`).join("");
  const next = flag.lastElementChild!;
  app.inert = true;
  let done = false;
  try {
    const turn = next.animate([{ clipPath: "inset(100% 0 0)" }, { clipPath: "inset(0)" }], TURN);
    turn.pause();
    await Promise.all([rise(), play(flag, [{ transform: "translateY(45vh)" }, { transform: "none" }], 900)]);
    turn.play();
    await Promise.all([beat(flag), turn.finished]);
    done = true;
    swap();
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 80))); // bahasa baru digambar dulu selagi tertutup
    await leave();
  } finally {
    if (!done) swap();
    screen.remove();
    app.inert = false;
    focused?.focus({ preventScroll: true }); // inert melepas fokus dari tombol bahasa
  }
}
