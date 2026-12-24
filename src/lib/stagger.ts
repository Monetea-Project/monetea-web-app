/** HP: isi halaman muncul berurutan (stagger) saat pindah halaman. Tidak jalan di layar lebar atau bila animasi dikurangi. */
const STEP = 75;
const MAX = 8;

export const motionReduced = () => document.documentElement.dataset.motion === "reduce";

const EASE = "cubic-bezier(0.2, 0, 0, 1)";
const shown = (el: Element) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < window.innerHeight && r.bottom > 0; };

/** Munculkan elemen-elemen ini berurutan (HP saja). */
export function stagger(els: Element[], step = STEP) {
  if (motionReduced() || !window.matchMedia("(max-width: 767px)").matches) return;
  els.filter(shown).forEach((el, i) => {
    el.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: Math.min(i, MAX) * step, easing: EASE, fill: "backwards" });
  });
}

export type Spots = Map<Element, { x: number; y: number }>;
/** Letak elemen di halaman (tidak terpengaruh guliran atau animasi yang sedang berjalan); yang tersembunyi dilewati. */
export const spotsOf = (els: HTMLElement[]): Spots => new Map(els.filter((el) => el.offsetHeight > 0).map((el) => [el, { x: el.offsetLeft, y: el.offsetTop }]));

/** Layout animation: elemen yang berpindah bergeser dari letak lama, yang baru muncul memudar masuk. */
export function moveFrom(before: Spots, after: Spots) {
  if (!before.size || motionReduced()) return;
  for (const [el, to] of after) {
    const from = before.get(el);
    if (!from) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: "ease-out" });
    else if (from.x !== to.x || from.y !== to.y) el.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: "none" }], { duration: 350, easing: EASE });
  }
}

export function staggerIn(root: HTMLElement | null) {
  if (!root) return;
  // lewati pembungkus tunggal (mis. <article>), lalu pecah blok yang lebih tinggi dari layar supaya urutannya terlihat
  let box: Element = root;
  while (box.children.length === 1) box = box.children[0];
  const parts = [...box.children].filter(shown).flatMap((el) =>
    el.matches("div, section") && el.children.length > 1 && el.getBoundingClientRect().height > window.innerHeight * 0.6 ? [...el.children].filter(shown) : [el]);
  stagger(parts);
}
