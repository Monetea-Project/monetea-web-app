import { flushSync } from "react-dom";
import { claim, claimed, motionReduced, resetClaim, SPRING } from "./stagger";

/**
 * Layout animation otomatis: setelah klik, bagian yang isinya bertambah/berkurang memanjang atau memendek dengan pantulan kecil,
 * isi di bawahnya ikut terdorong, dan anak-anaknya meluncur ke letak barunya. Gerakan khusus (lib/unfold.ts) memakai claim() supaya tidak dobel.
 */
type Spot = { x: number; y: number };
type Snap = { box: DOMRect; kids: Map<Element, Spot>; open: boolean };

const visible = (el: Element) => el instanceof HTMLElement && el.offsetHeight > 0;
/** isi yang dibandingkan: baris untuk tabel, anak langsung untuk yang lain */
const kidsOf = (el: Element) => (el instanceof HTMLTableElement ? [...el.rows] : [...el.children]).filter(visible);
const leaf = (el: Element) => el.matches("button, summary, p, h1, h2, h3, select, textarea, [data-days]");
const roots = () => document.querySelectorAll("main, aside, [role=dialog]");

function snap(el: Element, all: Map<Element, Snap>) {
  if (leaf(el)) return;
  const box = el.getBoundingClientRect(), kids = kidsOf(el);
  all.set(el, { box, open: el.hasAttribute("open"), kids: new Map(kids.map((k) => { const r = k.getBoundingClientRect(); return [k, { x: r.left - box.left, y: r.top - box.top }]; })) });
  if (!(el instanceof HTMLTableElement)) for (const k of kids) snap(k, all);
}

const running = new Set<Animation>();
function play(el: Element, frames: Keyframe[], opt: KeyframeAnimationOptions, done?: () => void) {
  const a = el.animate(frames, opt);
  running.add(a);
  a.onfinish = a.oncancel = () => { running.delete(a); done?.(); };
}
/** Pantulannya dibatasi ±24px, supaya bagian yang tinggi tidak terlempar jauh. */
const spring = (d: number) => (Math.abs(d) < 400 ? SPRING : `cubic-bezier(0.34, ${(1 + 160 / Math.abs(d)).toFixed(2)}, 0.5, 1)`);

function settle(el: Element, old: Map<Element, Snap>) {
  const was = old.get(el);
  if (!was) return;
  const kids = kidsOf(el), before = [...was.kids.keys()];
  const same = kids.length === before.length && kids.every((k, i) => k === before[i]) && was.open === el.hasAttribute("open");
  if (same) {
    if (!(el instanceof HTMLTableElement)) for (const k of kids) settle(k, old);
    return;
  }
  const box = el.getBoundingClientRect();
  const now = kids.map((k) => [k, k.getBoundingClientRect()] as const);
  const table = el instanceof HTMLTableElement;
  // tinggi tabel tidak bisa dianimasikan, jadi pembungkusnya yang bergerak
  const grow = (table ? (el.parentElement?.childElementCount === 1 ? el.parentElement : null) : el) as HTMLElement | null;
  const from = grow && old.get(grow)?.box.height, to = grow?.getBoundingClientRect().height;
  if (grow && from && to && Math.abs(from - to) > 1 && (table || !/auto|scroll/.test(getComputedStyle(grow).overflowY))) {
    grow.style.overflow = "clip";
    play(grow, [{ height: `${from}px` }, { height: `${to}px` }], { duration: 460, easing: spring(to - from) }, () => { grow.style.overflow = ""; });
  }
  if (claimed(el)) return;
  let n = 0;
  for (const [k, r] of now) {
    const s = was.kids.get(k), dx = s ? s.x - (r.left - box.left) : 0, dy = s ? s.y - (r.top - box.top) : 0;
    if (!s) play(k, [{ opacity: 0, transform: "translateY(-12px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: Math.min(n++, 8) * 35, easing: SPRING, fill: "backwards" });
    else if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) play(k, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 460, easing: spring(Math.hypot(dx, dy)) });
  }
}

/** Catat letak sekarang; panggil hasilnya setelah isi berganti untuk menjalankan gerakannya. */
export function watch() {
  const old = new Map<Element, Snap>();
  roots().forEach((r) => snap(r, old));
  const main = document.querySelector("main"), top = main?.scrollTop ?? 0;
  resetClaim();
  return () => {
    if (claimed()) return;
    const mid = [...running];
    mid.forEach((a) => a.cancel()); // yang terukur letak akhirnya, bukan letak di tengah gerakan
    roots().forEach((r) => settle(r, old));
    if (main && running.size && main.scrollTop !== top) main.scrollTop = top; // halaman memendek: gulirannya ikut turun perlahan
  };
}

/** Ganti isi daftar: `leaving` memudar berurutan dulu, lalu `update` dijalankan dan daftarnya memendek/memanjang. */
export function swapRows(leaving: Element[], update: () => void) {
  const out = leaving.filter((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight; });
  if (motionReduced() || !out.length) return update();
  claim(); // klik yang sama tidak ikut digerakkan otomatis; gerakannya menyusul di bawah
  const runs = out.map((el, i) => el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(-24px)" }], { duration: 200, delay: Math.min(i, 10) * 22, easing: "ease-out", fill: "both" }));
  void Promise.allSettled(runs.map((a) => a.finished)).then(() => {
    const settled = watch();
    flushSync(update);
    runs.forEach((a) => a.cancel());
    settled();
  });
}

/** Tampilkan isi baru yang datang belakangan (bukan langsung dari klik): muncul memudar dan wadahnya memanjang. */
export function appear(update: () => void) {
  if (motionReduced()) return update();
  // flushSync tidak boleh dipanggil di dalam flushSync lain
  queueMicrotask(() => { const settled = watch(); flushSync(update); settled(); });
}

let waiting = false;
window.addEventListener("click", (e) => {
  if (waiting || motionReduced() || !(e.target instanceof Element) || !e.target.closest("button, summary, a, label, tr, [role=button]")) return;
  const settled = watch();
  waiting = true;
  // React dan <details> sudah selesai sebelum frame berikutnya digambar
  requestAnimationFrame(() => { waiting = false; settled(); });
}, true);
