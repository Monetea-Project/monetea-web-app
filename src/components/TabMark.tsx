import { useLayoutEffect, useRef } from "react";
import { motionReduced } from "../lib/stagger";

// Kotak penanda terakhir per grup tab. Penanda lama dilepas dan yang baru dipasang di commit React yang sama,
// jadi `at` membedakan perpindahan tab dari grup yang baru dibuka lagi (yang tidak perlu bergeser).
const last = new Map<string, { box: DOMRect; at: number }>();

/** Penanda tab aktif yang bergeser dan menyesuaikan lebar dari tab sebelumnya (layout animation). Taruh di dalam tab yang aktif. */
export function TabMark({ group, line, lineOnPhone, tone = "bg-brass" }: { group: string; line?: boolean; /** pil di layar lebar, garis di HP */ lineOnPhone?: boolean; tone?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = last.get(group);
    const to = el.getBoundingClientRect();
    if (from && to.width > 0 && performance.now() - from.at < 60 && !motionReduced()) {
      el.animate(
        [{ transform: `translate(${from.box.left - to.left}px, ${from.box.top - to.top}px) scale(${from.box.width / to.width}, ${from.box.height / to.height})` }, { transform: "none" }],
        { duration: 350, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      );
    }
    return () => { last.set(group, { box: el.getBoundingClientRect(), at: performance.now() }); };
  }, [group]);
  return <span ref={ref} aria-hidden className={`pointer-events-none absolute origin-top-left ${line ? `inset-x-0 -bottom-0.5 h-0.5 ${tone}` : `inset-0 -z-10 rounded bg-brass ${lineOnPhone ? "max-md:inset-x-0 max-md:-bottom-0.5 max-md:top-auto max-md:h-0.5 max-md:rounded-none" : ""}`}`} />;
}
