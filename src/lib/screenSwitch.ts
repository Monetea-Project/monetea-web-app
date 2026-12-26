import { motionReduced } from "./stagger";

/**
 * LAYAR TRANSISI Menu Utama ↔ vault. Layar berwarna halaman (dengan aurora) naik menutupi aplikasi sambil membawa nama lama,
 * nama lama naik digantikan nama baru, lalu layarnya naik lagi dan membuka halaman baru. Halaman berpindah selagi tertutup penuh.
 */
export const MAIN_MENU = { en: "Main Menu", id: "Menu Utama" } as const;
const RISE = 650, READ = 300, SWAP = 550; // ms: layar naik · jeda membaca · tulisan berganti
const MOVE = "cubic-bezier(0.7, 0, 0.2, 1)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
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
  const box = screen.appendChild(document.createElement("p"));
  const [old, next] = [from, to].map((name) => { const s = box.appendChild(document.createElement("span")); s.textContent = name; return s; });
  document.body.append(screen);
  app.inert = true; // klik tidak boleh sampai ke halaman yang sedang ditinggalkan
  const run = (el: Element, a: string, b: string, duration: number) => el.animate([{ transform: `translateY(${a})` }, { transform: `translateY(${b})` }], { duration, easing: MOVE, fill: "both" }).finished;
  void run(next, "110%", "110%", 0);
  try {
    await run(screen, "100%", "0", RISE);
    const loaded = new Promise<void>((r) => { ready = r; });
    await Promise.all([go(), sleep(READ)]);
    await Promise.all([run(old, "0", "-110%", SWAP), run(next, "110%", "0", SWAP)]);
    await Promise.all([Promise.race([loaded, sleep(4000)]), sleep(READ)]); // paling lama 4 detik, supaya layar tidak tersangkut
    await run(screen, "0", "-100%", RISE);
  } finally {
    ready = null;
    screen.remove();
    app.inert = false;
  }
}
