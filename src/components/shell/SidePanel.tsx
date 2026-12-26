import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Pop } from "../Pop";
import { motionReduced } from "../../lib/stagger";
import { EASE, isPhone } from "../../lib/unfold";

type Side = "left" | "right";
/** gerakan yang sedang jalan per sisi, supaya buka-tutup bisa dibalik dari posisi terakhir */
const running = new Map<Side, Animation[]>();

/** Urutan MENUTUP (ms): tertutup warna solid → menonjol sedikit ke arah halaman → menutup. Membuka = urutan yang sama diputar mundur. */
const COVER = 180, BULGE = 140, SHUT = 280, TOTAL = COVER + BULGE + SHUT;
const SOLID = COVER / TOTAL, OUT = (COVER + BULGE) / TOTAL, PUSH = 16; // PUSH = tonjolan (px)
const AWAY = "cubic-bezier(0.6, 0, 0.2, 1)";

/** Sampai mana urutannya sekarang (0 = terbuka, 1 = tertutup); `rest` bila sedang diam. */
const progress = (side: Side, rest: number) => running.get(side)?.[0].effect?.getComputedTiming().progress ?? rest;
function stop(side: Side) {
  running.get(side)?.forEach((a) => a.cancel());
  running.delete(side);
}

/**
 * Jalankan urutannya mulai dari `at`. Yang bergerak adalah penutup solid seukuran panel; panelnya sendiri diam dan memudar selagi tertutup.
 */
function play(el: HTMLElement, side: Side, box: DOMRect, open: boolean, at: number) {
  const w = box.width;
  const cover = document.createElement("div");
  cover.className = "side-cover";
  cover.dataset.side = side;
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, { position: "fixed", left: `${box.left}px`, top: `${box.top}px`, width: `${w}px`, height: `${box.height}px`, zIndex: "31", pointerEvents: "none", transformOrigin: side });
  document.body.append(cover);
  const opt = { duration: TOTAL, direction: open ? "reverse" as const : "normal" as const, fill: "both" as const };
  const runs = [
    cover.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(1)", offset: SOLID, easing: EASE }, { transform: `scaleX(${1 + PUSH / w})`, offset: OUT, easing: AWAY }, { transform: "scaleX(0)" }], opt),
    cover.animate([{ opacity: 0, easing: "ease-out" }, { opacity: 1, offset: SOLID }, { opacity: 1 }], opt),
    el.animate([{ opacity: 1, easing: "ease-out" }, { opacity: 0, offset: SOLID }, { opacity: 0 }], opt),
  ];
  // lebar halaman mengikuti tepi penutup di setiap frame, jadi keduanya bergerak berbarengan
  const page = document.querySelector("main")?.parentElement, gone = open ? w : 0; // gone = tempat yang sudah dipakai panel di tata letak
  const margin = (now: number) => ({ [side === "left" ? "marginLeft" : "marginRight"]: `${now - gone}px` });
  if (page) runs.push(page.animate([margin(w), { ...margin(w), offset: SOLID, easing: EASE }, { ...margin(w + PUSH), offset: OUT, easing: AWAY }, margin(0)], opt));
  runs.forEach((r) => { r.currentTime = (open ? 1 - at : at) * TOTAL; });
  running.set(side, runs);
  return runs[0].finished.then(() => {
    if (running.get(side) === runs) stop(side);
  }).finally(() => cover.remove());
}

/** Sidebar kiri/kanan. Layar lebar: lihat play(); HP: layar penuh dengan gerakan Pop. */
export function SidePanel({ side, ready, className, children }: { side: Side; /** false saat aplikasi baru dibuka: panel langsung ada */ ready: RefObject<boolean>; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still = () => isPhone() || motionReduced();
    if (ready.current && !still()) {
      const at = progress(side, 1);
      stop(side);
      play(el, side, el.getBoundingClientRect(), true, at).catch(() => {}); // dibatalkan = dibalik di tengah jalan
    }
    return () => {
      if (still()) return;
      const from = progress(side, 0), at = el.getBoundingClientRect();
      const scrolled = [el, ...el.querySelectorAll("*")].filter((x) => x.scrollTop > 0).map((x) => [x, x.scrollTop] as const);
      queueMicrotask(() => {
        if (el.isConnected || !at.width) return; // efek dijalankan ulang, bukan ditutup
        stop(side);
        Object.assign(el.style, { position: "fixed", left: `${at.left}px`, top: `${at.top}px`, right: "auto", bottom: "auto", width: `${at.width}px`, height: `${at.height}px`, zIndex: "30", pointerEvents: "none" });
        el.inert = true;
        el.setAttribute("aria-hidden", "true");
        document.body.append(el);
        scrolled.forEach(([x, y]) => { x.scrollTop = y; });
        play(el, side, at, false, from).catch(() => {}).finally(() => el.remove());
      });
    };
  }, [side, ready]);
  return <Pop as="aside" kind="page" ref={ref} data-side={side} className={className}>{children}</Pop>;
}
