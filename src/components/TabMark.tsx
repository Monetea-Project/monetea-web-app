import { EASE } from "../lib/unfold";
import { useLayoutEffect, useRef } from "react";
import { bead, motionReduced } from "../lib/stagger";

// Kotak penanda terakhir per grup tab. Penanda lama dilepas dan yang baru dipasang di commit React yang sama (satu tugas
// sinkron), jadi catatannya dibuang di microtask berikutnya: grup yang baru dibuka lagi tidak ikut bergeser.
const last = new Map<string, Box>();

type Box = { left: number; top: number; width: number; height: number };
/** Letak penanda di dalam deretan tabnya, jadi guliran halaman di tengah pergantian tidak ikut terhitung. */
const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  const list = el.closest("[role=tablist], [role=radiogroup], [role=group]")?.getBoundingClientRect();
  return { left: r.left - (list?.left ?? 0), top: r.top - (list?.top ?? 0), width: r.width, height: r.height };
};

/** Penanda tab aktif yang bergeser dan menyesuaikan lebar dari tab sebelumnya (layout animation). Taruh di dalam tab yang aktif. */
export function TabMark({ group, line, lineOnPhone, tone = line ? "bg-brass" : "rounded bg-brass" }: { group: string; line?: boolean; /** pil di layar lebar, garis di HP */ lineOnPhone?: boolean; tone?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = last.get(group);
    el.getAnimations().forEach((x) => x.cancel()); // StrictMode menjalankan efek ini dua kali: ukur letak tujuan, bukan letak di tengah gerakan
    const to = boxOf(el);
    if (from && from.width > 0 && to.width > 0 && !motionReduced()) {
      // titik tengah ke titik tengah: ukurannya berganti selagi penanda masih berupa bulatan
      const x = from.left - to.left + (from.width - to.width) / 2, y = from.top - to.top + (from.height - to.height) / 2;
      el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { duration: 440, delay: 60, easing: EASE, fill: "backwards" });
      bead([el], el.offsetHeight > 6 ? el.closest("button") : null);
    }
    return () => {
      const box = boxOf(el);
      last.set(group, box);
      queueMicrotask(() => { if (last.get(group) === box) last.delete(group); });
    };
  }, [group]);
  return <span ref={ref} aria-hidden className={`pointer-events-none absolute ${line ? `inset-x-0 -bottom-0.5 h-0.5 ${tone}` : `inset-0 -z-10 ${tone} ${lineOnPhone ? "max-md:inset-x-0 max-md:-bottom-0.5 max-md:top-auto max-md:h-0.5 max-md:rounded-none" : ""}`}`} />;
}
