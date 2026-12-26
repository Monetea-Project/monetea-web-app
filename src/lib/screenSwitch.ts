import { motionReduced } from "./stagger";
import { wavePath } from "./theme";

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
let ready: (() => void) | null = null;
/** Dipanggil halaman tujuan setelah datanya tampil. */
export const screenReady = () => ready?.();

export async function screenSwitch(from: string, to: string, go: () => unknown) {
  const app = document.getElementById("root");
  if (app?.inert) return; // transisi lain masih berjalan
  if (!app || motionReduced()) { await go(); return; }
  const screen = document.createElement("div");
  screen.className = "screen-switch";
  screen.setAttribute("aria-hidden", "true");
  screen.style.setProperty("--wave-top", wave());
  screen.style.setProperty("--wave-bottom", wave('transform="matrix(1 0 0 -1 0 320)"'));
  screen.append(document.createElement("i"));
  const box = screen.appendChild(document.createElement("p"));
  document.body.append(screen);
  const roll = rollText(box, from, to);
  app.inert = true; // klik tidak boleh sampai ke halaman yang sedang ditinggalkan
  const run = (a: string, b: string) => screen.animate([{ transform: `translateY(${a})` }, { transform: `translateY(${b})` }], { duration: RISE, easing: MOVE, fill: "both" }).finished;
  try {
    await run("calc(100% + var(--wave))", "0px");
    const loaded = new Promise<void>((r) => { ready = r; });
    await Promise.all([go(), sleep(READ)]);
    await roll();
    await Promise.all([Promise.race([loaded, sleep(4000)]), sleep(READ)]); // paling lama 4 detik, supaya layar tidak tersangkut
    await run("0px", "calc(-100% - var(--wave))");
  } finally {
    ready = null;
    screen.remove();
    app.inert = false;
  }
}
