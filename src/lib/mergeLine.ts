import { flushSync } from "react-dom";
import { watch } from "./autoLayout";
import { claim, motionReduced } from "./stagger";

/** Lama tiap tahap (ms): tombol menyatu / berpisah · gumpalan ↔ garis · gumpalan memudar ke elemen aslinya. */
const MERGE = 360, LINE = 460, FADE = 160;
const EASE = "cubic-bezier(0.5, 0, 0.2, 1)";

const visible = (els: (Element | null)[]) => els.filter((e): e is HTMLElement => e instanceof HTMLElement && e.offsetHeight > 0);
/** tab yang tersembunyi tidak menjalankan animasi, jadi pekerjaannya tidak boleh menunggu selamanya */
const over = (runs: Animation[], ms: number) => Promise.race([Promise.allSettled(runs.map((a) => a.finished)), new Promise((r) => setTimeout(r, ms + 200))]);

/**
 * Tombol-tombol (dan tulisan di sebelahnya) menyatu jadi satu gumpalan di kiri, lalu gumpalannya memanjang ke kanan jadi garis loading. `back` = kebalikannya.
 * `update` mengganti isi halaman; `buttons` dan `line` dibaca sebelum dan sesudahnya.
 */
export async function mergeLine(buttons: () => (Element | null)[], line: () => Element | null, update: () => void, back = false) {
  const old = visible(back ? [line()] : buttons()), first = old.map((e) => e.getBoundingClientRect());
  if (motionReduced() || !old.length) return flushSync(update);
  const settled = watch();
  flushSync(update);
  const now = visible(back ? buttons() : [line()]);
  const btns = back ? now : old, spots = back ? now.map((e) => e.getBoundingClientRect()) : first; // sebelum isi di sekitarnya mulai bergeser
  const bar = back ? first[0] : now[0]?.getBoundingClientRect();
  settled();
  claim();
  if (!btns.length || !bar) return;

  const h = spots[0].height, w = Math.min(120, spots[0].width);
  const box = (x: number, y: number, bw: number, bh: number, radius: string) => ({ left: `${x}px`, top: `${y}px`, width: `${bw}px`, height: `${bh}px`, borderRadius: radius });
  const brass = { backgroundColor: "var(--color-brass)", borderColor: "transparent" };
  const blob = { ...box(bar.left, bar.top + (bar.height - h) / 2, w, h, `${h / 2}px`), ...brass };
  const flat = { ...box(bar.left, bar.top, bar.width, bar.height, `${bar.height / 2}px`), ...brass };

  const ms = MERGE + LINE, mid = (back ? LINE : MERGE) / ms;
  const runs: Animation[] = [];
  if (back) now.forEach((e) => runs.push(e.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms })));
  else runs.push(now[0].parentElement!.animate([{ opacity: 0 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }], { duration: ms })); // tulisan di sekitar garis muncul setelah gumpalannya menipis
  const ghosts = btns.map((b, i) => {
    const css = getComputedStyle(b), g = document.createElement("div"), text = document.createElement("span");
    g.setAttribute("aria-hidden", "true");
    text.textContent = b.textContent;
    g.append(text);
    g.style.cssText = `position:fixed;z-index:40;display:grid;place-items:center;overflow:hidden;white-space:nowrap;pointer-events:none;border:1px solid transparent;font:${css.font};color:${css.color}`;
    document.body.append(g);
    const r = spots[i], own = { ...box(r.left, r.top, r.width, r.height, css.borderRadius), backgroundColor: css.backgroundColor, borderColor: css.borderColor };
    const [start, end] = back ? [flat, own] : [own, flat];
    runs.push(g.animate([{ ...start, easing: EASE }, { ...blob, offset: mid, easing: EASE }, end], { duration: ms, fill: "both" }));
    runs.push(text.animate(back ? [{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, offset: 0.18 }, { opacity: 0 }], { duration: ms, fill: "both" }));
    return g;
  });
  await over(runs, ms);
  // gumpalan memudar di atas elemen aslinya, supaya pergantiannya tidak berkedip
  await over(ghosts.map((g) => g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: back ? 0 : FADE, fill: "both" })), FADE);
  ghosts.forEach((g) => g.remove());
}
