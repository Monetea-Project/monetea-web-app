import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

/** Wadah tabel lebar dengan batang gulir sendiri. Batangnya menempel di bawah layar selama tabelnya terlihat, dan hanya tampil bila tabelnya terpotong. */
export function ScrollX({ className = "", children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const grab = useRef<number | null>(null); // jarak titik pegang dari tepi kiri batang
  useEffect(() => {
    const el = box.current!, track = bar.current!, thumb = track.firstElementChild as HTMLElement;
    const draw = () => {
      const { clientWidth: w, scrollWidth: all, scrollLeft: x } = el;
      track.style.display = all > w + 1 ? "" : "none";
      el.toggleAttribute("data-cut", all > w + 1);
      thumb.style.width = `${(w / all) * 100}%`;
      thumb.style.transform = `translateX(${(x / w) * 100}%)`;
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    el.addEventListener("scroll", draw, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener("scroll", draw); };
  }, []);
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current == null) return;
    const t = bar.current!.getBoundingClientRect(), el = box.current!;
    el.scrollLeft = ((e.clientX - grab.current - t.left) / t.width) * el.scrollWidth;
  };
  const drop = () => { grab.current = null; };
  return (
    <div className={className}>
      <div ref={box} className="overflow-x-auto">{children}</div>
      {/* pengguna keyboard menggulir wadahnya langsung (bisa difokus), jadi batang ini hanya untuk penunjuk */}
      <div ref={bar} aria-hidden data-scrollbar className="group sticky -bottom-10 z-[5] flex h-4 bg-paper max-md:bottom-0 cursor-pointer touch-none items-center" style={{ display: "none" }}
        onPointerDown={(e) => {
          if (e.button) return;
          e.preventDefault();
          const r = bar.current!.firstElementChild!.getBoundingClientRect();
          grab.current = e.clientX >= r.left && e.clientX <= r.right ? e.clientX - r.left : r.width / 2;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}>
        <div className="h-1.5 rounded-full bg-umber/50 transition-colors duration-150 group-hover:bg-umber group-active:bg-brass" />
      </div>
    </div>
  );
}
