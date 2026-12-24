/** HP: isi halaman muncul berurutan (stagger) saat pindah halaman. Tidak jalan di layar lebar atau bila animasi dikurangi. */
const STEP = 75;
const MAX = 8;

export const motionReduced = () => document.documentElement.dataset.motion === "reduce";

export function staggerIn(root: HTMLElement | null) {
  if (!root || motionReduced() || !window.matchMedia("(max-width: 767px)").matches) return;
  // lewati pembungkus tunggal (mis. <article>), lalu pecah blok yang lebih tinggi dari layar supaya urutannya terlihat
  let box: Element = root;
  while (box.children.length === 1) box = box.children[0];
  const shown = (el: Element) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < window.innerHeight && r.bottom > 0; };
  const parts = [...box.children].filter(shown).flatMap((el) =>
    el.matches("div, section") && el.children.length > 1 && el.getBoundingClientRect().height > window.innerHeight * 0.6 ? [...el.children].filter(shown) : [el]);
  parts.slice(0, MAX).forEach((el, i) => {
    el.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: i * STEP, easing: "cubic-bezier(0.2, 0, 0, 1)", fill: "backwards" });
  });
}
