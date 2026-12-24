import { flushSync } from "react-dom";
import { motionReduced } from "./stagger";

/** Gerak buka-tutup yang dipakai bersama: pop-up, grup baris, dan kartu yang membesar jadi layar penuh (HP). */
export const SPRING = "cubic-bezier(0.34, 1.4, 0.5, 1)"; // sedikit melewati tujuan lalu kembali
export const EASE = "cubic-bezier(0.2, 0, 0, 1)";
export const isPhone = () => window.matchMedia("(max-width: 767px)").matches;

const near = (r: DOMRect) => r.bottom > -200 && r.top < window.innerHeight + 200;

/** Semua elemen yang letaknya bisa berubah bila isi di sekitar `anchor` bertambah atau berkurang. */
function around(anchor: Element) {
  const els: Element[] = [];
  for (let p: Element | null = anchor; p && p.parentElement && !p.matches("main, aside, [role=dialog], body"); p = p.parentElement) {
    for (const s of p.parentElement.children) if (s !== p) els.push(s);
  }
  return els;
}

function shift(anchor: Element, update: () => void) {
  const before = new Map(around(anchor).map((el) => [el, el.getBoundingClientRect()]));
  flushSync(update);
  if (!anchor.isConnected) return;
  let n = 0;
  // baca semua letak dulu, baru jalankan animasinya, supaya tata letak dihitung sekali saja
  const after = around(anchor).map((el) => [el, el.getBoundingClientRect()] as const);
  for (const [el, to] of after) {
    const from = before.get(el);
    if (!to.height || !near(to)) continue;
    if (!from?.height) {
      el.animate([{ opacity: 0, transform: "translateY(-14px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: Math.min(n++, 8) * 35, easing: SPRING, fill: "backwards" });
    } else if (Math.abs(from.top - to.top) > 0.5) {
      el.animate([{ transform: `translateY(${from.top - to.top}px)` }, { transform: "none" }], { duration: 380, easing: SPRING });
    }
  }
}

/** Buka/tutup isi di bawah `anchor`: yang baru muncul berurutan, yang di bawahnya bergeser. `leaving` = isi yang akan hilang. */
export function unfold(anchor: Element | null, update: () => void, leaving: Element[] = []) {
  if (!anchor || motionReduced()) return update();
  const out = leaving.filter((el) => near(el.getBoundingClientRect()));
  if (!out.length) return shift(anchor, update);
  const runs = out.map((el) => el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-8px)" }], { duration: 120, easing: "ease-out", fill: "forwards" }));
  void Promise.allSettled(runs.map((a) => a.finished)).then(() => {
    shift(anchor, update);
    runs.forEach((a) => a.cancel());
  });
}

/** Buka/tutup baris tabel di bawah baris tempat `el` berada; `rows` = penanda baris isinya. */
export function unfoldRows(el: Element, update: () => void, rows = "[data-child]") {
  const tr = el.closest("tr");
  const leaving: Element[] = [];
  for (let s = tr?.nextElementSibling; s?.matches(rows); s = s.nextElementSibling) leaving.push(s);
  unfold(tr, update, leaving);
}

type Offset = { x: number; y: number };
const homes = new WeakMap<Element, Offset[]>();
const shares = (card: Element) => [...card.querySelectorAll<HTMLElement>("[data-share]")];
/** Titik acuan elemen bersama: kiri atas, atau kanan atas untuk angka rata kanan. */
const spot = (el: HTMLElement): Offset => {
  const r = el.getBoundingClientRect();
  return { x: el.dataset.share === "end" ? r.right : r.left, y: r.top };
};
const inset = (r: DOMRect) => `inset(${r.top}px ${window.innerWidth - r.right}px ${window.innerHeight - r.bottom}px ${r.left}px round 12px)`;

/**
 * Shared animation (HP): kartu [data-card] membesar dari tempatnya sampai memenuhi layar, lalu mengecil kembali.
 * Elemen [data-share] (nama, jumlah) berpindah ke letak barunya; isi lain muncul berurutan. Tempat kartu dijaga [data-hold].
 */
export function toggleCard(el: Element, open: boolean, update: () => void) {
  const card = el.closest<HTMLElement>("[data-card]");
  if (!card || !isPhone()) return update();
  if (card.dataset.busy) return;
  const rest = () => [...card.children].filter((c) => !c.matches("[data-share]") && (c as HTMLElement).offsetHeight > 0);
  const refocus = () => card.querySelector<HTMLElement>("[aria-expanded]")?.focus({ preventScroll: true });

  if (!open) {
    const from = card.getBoundingClientRect();
    const old = shares(card).map(spot);
    homes.set(card, old.map((s) => ({ x: s.x - from.left, y: s.y - from.top })));
    flushSync(update);
    const hold = card.nextElementSibling;
    if (hold instanceof HTMLElement && hold.matches("[data-hold]")) hold.style.height = `${from.height}px`;
    card.scrollTop = 0;
    card.querySelector<HTMLElement>("[data-back]")?.focus({ preventScroll: true });
    if (motionReduced()) return;
    const now = shares(card).map(spot);
    card.animate([{ clipPath: inset(from) }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], { duration: 380, easing: EASE });
    shares(card).forEach((s, i) => old[i] && s.animate([{ transform: `translate(${old[i].x - now[i].x}px, ${old[i].y - now[i].y}px)` }, { transform: "none" }], { duration: 460, easing: SPRING }));
    rest().forEach((c, i) => c.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 90 + Math.min(i, 9) * 30, easing: SPRING, fill: "backwards" }));
    return;
  }

  const hold = card.nextElementSibling;
  if (motionReduced() || !hold?.matches("[data-hold]")) { flushSync(update); refocus(); return; }
  card.dataset.busy = "1";
  const to = hold.getBoundingClientRect();
  const home = homes.get(card) ?? [];
  const end = { duration: 300, easing: EASE, fill: "forwards" as const };
  const now = shares(card).map(spot);
  const runs = [
    card.animate([{ clipPath: "inset(0px 0px 0px 0px round 0px)" }, { clipPath: inset(to) }], end),
    ...shares(card).flatMap((s, i) => (home[i] ? [s.animate([{ transform: "none" }, { transform: `translate(${to.left + home[i].x - now[i].x}px, ${to.top + home[i].y - now[i].y}px)` }], end)] : [])),
    ...rest().map((c) => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-out", fill: "forwards" })),
  ];
  void Promise.allSettled(runs.map((a) => a.finished)).then(() => {
    flushSync(update);
    runs.forEach((a) => a.cancel());
    delete card.dataset.busy;
    if (card.isConnected) refocus();
  });
}
