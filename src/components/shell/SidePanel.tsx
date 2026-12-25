import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Pop } from "../Pop";
import { motionReduced, rise } from "../../lib/stagger";
import { EASE, isPhone } from "../../lib/unfold";

type Side = "left" | "right";
/** gerakan yang sedang jalan per sisi, supaya buka-tutup bisa dibalik dari posisi terakhir */
const running = new Map<Side, { runs: Animation[]; from: number; to: number }>();

/** Seberapa terbuka panel sekarang (0–1); `rest` bila sedang diam. */
function openness(side: Side, rest: number) {
  const now = running.get(side);
  return now ? now.from + (now.to - now.from) * (now.runs[0].effect?.getComputedTiming().progress ?? 1) : rest;
}
function stop(side: Side) {
  running.get(side)?.runs.forEach((a) => a.cancel());
  running.delete(side);
}

/**
 * Geser panel dari `from` ke `to`. Tata letak halaman sudah berubah sekali di awal; yang digerakkan hanya transform:
 * isi halaman (di tengah kolomnya) berangkat dari letak lamanya, yaitu setengah lebar panel.
 */
function slide(el: HTMLElement, side: Side, from: number, to: number) {
  const w = el.offsetWidth, dir = side === "left" ? -1 : 1, open = to === 1;
  const opt = { duration: (open ? 350 : 250) * Math.max(0.4, Math.abs(to - from)), easing: EASE, fill: "both" as const };
  const panel = (p: number) => ({ transform: `translateX(${dir * (1 - p) * 100}%)`, clipPath: side === "left" ? `inset(0 0 0 ${(1 - p) * 100}%)` : `inset(0 ${(1 - p) * 100}% 0 0)` });
  // terbuka: halaman sudah menyempit → tertinggal (1 − p) ke arah panel · tertutup: halaman sudah melebar → tertinggal p menjauhinya
  const lag = (p: number, share: number) => ({ transform: `translateX(${dir * (open ? 1 - p : -p) * w * share}px)` });
  const runs = [el.animate([panel(from), panel(to)], opt)];
  document.querySelectorAll("[data-slide]").forEach((x) => {
    const share = x.getAttribute("data-slide") === "page" ? 0.5 : side === "left" ? 1 : 0;
    if (share) runs.push(x.animate([lag(from, share), lag(to, share)], { ...opt, composite: "add" }));
  });
  const mine = { runs, from, to };
  running.set(side, mine);
  return runs[0].finished.then(() => {
    if (running.get(side) === mine) running.delete(side);
    runs.forEach((a) => a.cancel());
  });
}

/** Sidebar kiri/kanan. Layar lebar: meluncur dari sisinya; HP: layar penuh dengan gerakan Pop. */
export function SidePanel({ side, ready, className, children }: { side: Side; /** false saat aplikasi baru dibuka: panel langsung ada */ ready: RefObject<boolean>; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still = () => isPhone() || motionReduced();
    if (ready.current && !still()) {
      const p = openness(side, 0);
      stop(side);
      if (!p) rise([...el.querySelectorAll("section:not(section section)")], 45);
      slide(el, side, p, 1).catch(() => {}); // dibatalkan = dibalik di tengah jalan
    }
    return () => {
      if (still()) return;
      const p = openness(side, 1), at = el.getBoundingClientRect();
      const left = at.left + (side === "left" ? 1 : -1) * (1 - p) * at.width; // letak tanpa geseran yang sedang jalan
      const scrolled = [el, ...el.querySelectorAll("*")].filter((x) => x.scrollTop > 0).map((x) => [x, x.scrollTop] as const);
      queueMicrotask(() => {
        if (el.isConnected || !at.width) return; // efek dijalankan ulang, bukan ditutup
        stop(side);
        Object.assign(el.style, { position: "fixed", left: `${left}px`, top: `${at.top}px`, right: "auto", bottom: "auto", width: `${at.width}px`, height: `${at.height}px`, zIndex: "30", pointerEvents: "none" });
        el.inert = true;
        el.setAttribute("aria-hidden", "true");
        document.body.append(el);
        scrolled.forEach(([x, y]) => { x.scrollTop = y; });
        slide(el, side, p, 0).catch(() => {}).finally(() => el.remove());
      });
    };
  }, [side, ready]);
  return <Pop as="aside" kind="page" ref={ref} className={className}>{children}</Pop>;
}
