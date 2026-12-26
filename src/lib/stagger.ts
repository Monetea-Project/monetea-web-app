/** Isi halaman muncul berurutan (stagger) saat pindah halaman. Tidak jalan bila animasi dikurangi. */
const STEP = 75;
const DESK_STEP = 45; // layar lebar memuat lebih banyak isi sekaligus, jadi jedanya lebih pendek
const MAX = 8;

export const motionReduced = () => document.documentElement.dataset.motion === "reduce";

const EASE = "cubic-bezier(0.2, 0, 0, 1)";
export const SPRING = "cubic-bezier(0.34, 1.4, 0.5, 1)"; // sedikit melewati tujuan lalu kembali

/** Gerakan khusus menandai bagiannya supaya lib/autoLayout.ts tidak menggerakkannya lagi. Tanpa `el` = seluruh halaman. */
let whole = false;
let parts: Element[] = [];
export const claim = (el?: Element | null) => { if (el) parts.push(el); else whole = true; };
export const claimed = (el?: Element) => whole || (!!el && parts.some((p) => p.contains(el) || el.contains(p)));
export const resetClaim = () => { whole = false; parts = []; };
const shown = (el: Element) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < window.innerHeight && r.bottom > 0; };

const phone = () => window.matchMedia("(max-width: 767px)").matches;

/** Munculkan elemen-elemen ini berurutan (HP saja). */
export function stagger(els: Element[], step = STEP) {
  if (phone()) rise(els, step);
}

/** Munculkan elemen-elemen ini berurutan di semua ukuran layar. */
export function rise(els: Element[], step: number, max = MAX) {
  if (motionReduced()) return;
  els.filter(shown).forEach((el, i) => {
    el.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: Math.min(i, max) * step, easing: EASE, fill: "backwards" });
  });
}

export type Spots = Map<Element, { x: number; y: number }>;
/** Letak elemen di halaman (tidak terpengaruh guliran atau animasi yang sedang berjalan); yang tersembunyi dilewati. */
export const spotsOf = (els: HTMLElement[]): Spots => new Map(els.filter((el) => el.offsetHeight > 0).map((el) => [el, { x: el.offsetLeft, y: el.offsetTop }]));

/** Layout animation: elemen yang berpindah bergeser dari letak lama, yang baru muncul memudar masuk. */
export function moveFrom(before: Spots, after: Spots) {
  if (!before.size || motionReduced()) return;
  for (const [el, to] of after) {
    claim(el);
    const from = before.get(el);
    if (!from) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: "ease-out" });
    else if (from.x !== to.x || from.y !== to.y) el.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: "none" }], { duration: 420, easing: SPRING });
  }
}

export function staggerIn(root: HTMLElement | null) {
  if (!root) return;
  claim();
  // layar lebar: Belajar punya urutannya sendiri (LearnView), dan morph sudah menggerakkan halamannya
  if (!phone() && (root.querySelector("[data-part]") || "morph" in document.documentElement.dataset)) return;
  // lewati pembungkus tunggal (mis. <article>), lalu pecah blok yang lebih tinggi dari layar supaya urutannya terlihat
  const inside = (el: Element): Element[] => {
    let box = el;
    while (box.children.length === 1) box = box.children[0];
    return [...box.children].filter(shown);
  };
  const split = (el: Element, depth: number): Element[] => {
    if (!depth || !el.matches("div, section") || el.getBoundingClientRect().height <= window.innerHeight * (phone() ? 0.6 : 0.4)) return [el];
    const kids = inside(el);
    // blok berisi grafik (svg) bergerak utuh
    return kids.length > 1 && kids.every((k) => k instanceof HTMLElement) ? kids.flatMap((k) => split(k, depth - 1)) : [el];
  };
  const parts = inside(root).flatMap((el) => split(el, phone() ? 1 : 3));
  rise(parts, phone() ? STEP : DESK_STEP);
}

/** Penanda aktif yang pindah: kotak mengecil jadi bulatan, berjalan, lalu melebar lagi jadi kotak. `label` = tombol tujuannya, warna aktifnya menunggu kotaknya melebar. */
export function bead(marks: Iterable<HTMLElement>, label?: Element | null) {
  if (motionReduced()) return;
  const ease = "cubic-bezier(0.2, 0, 0, 1)", time = 620;
  for (const el of marks) {
    const w = el.offsetWidth, h = el.offsetHeight;
    const r = h > 6 ? Math.min(11, h * 0.3) : 11; // garis tipis: jadi garis pendek
    const side = (size: number) => (size > 2 * r ? `calc(50% - ${r}px)` : "0px");
    const box = `inset(0px 0px round ${getComputedStyle(el).borderTopLeftRadius})`, dot = `inset(${side(h)} ${side(w)} round ${r}px)`;
    el.animate([{ clipPath: box, easing: ease }, { clipPath: dot, offset: 0.28 }, { clipPath: dot, offset: 0.48, easing: ease }, { clipPath: box }], { duration: time, id: "bead" });
  }
  label?.animate([{ color: "var(--color-umber)" }, { color: "var(--color-umber)", offset: 0.5 }, { offset: 0.65 }, {}], { duration: time, id: "bead" });
}
