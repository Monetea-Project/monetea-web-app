import { useLayoutEffect, useRef, type HTMLAttributes, type Ref } from "react";
import { motionReduced } from "../lib/stagger";
import { EASE, SPRING, isPhone } from "../lib/unfold";

/** dialog = kotak di tengah · sheet = lembar dari bawah · menu = kotak kecil dekat tombolnya · page = layar penuh di HP */
type Kind = "dialog" | "sheet" | "menu" | "page";

const AWAY: Record<Kind, Keyframe> = {
  dialog: { opacity: 0, transform: "translateY(24px) scale(0.92)" },
  sheet: { transform: "translateY(100%)" },
  menu: { opacity: 0, transform: "translateY(-8px) scale(0.92)" },
  page: { opacity: 0, transform: "translateY(28px)" },
};
const HERE: Record<Kind, Keyframe> = {
  dialog: { opacity: 1, transform: "none" },
  sheet: { transform: "none" },
  menu: { opacity: 1, transform: "none" },
  page: { opacity: 1, transform: "none" },
};

/**
 * Pembungkus pop-up dengan animasi masuk DAN keluar. Dialog & sheet: elemen ini latar gelapnya, anak pertamanya kotaknya.
 * Animasi keluar memakai elemen yang baru dilepas React: ditempel sebentar ke <body>, digerakkan, lalu dibuang.
 */
export function Pop({ kind = "dialog", as: Tag = "div", from, ref, className = "", ...rest }: HTMLAttributes<HTMLElement> & { kind?: Kind; as?: "div" | "aside"; /** shared element: kotaknya membesar dari elemen ini dan kembali ke sana */ from?: HTMLElement | null; ref?: Ref<HTMLDivElement> }) {
  const own = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    const backed = kind === "dialog" || kind === "sheet";
    const box = backed ? (el.firstElementChild as HTMLElement | null) : el;
    const live = () => !!box && !motionReduced() && (kind !== "page" || isPhone());
    // letak asal dibaca ulang saat menutup, karena halaman bisa sudah bergeser
    const away = (): Keyframe => {
      if (!from) return AWAY[kind];
      box?.getAnimations().forEach((a) => a.cancel()); // supaya yang terukur letak sebenarnya, bukan di tengah gerakan
      const a = from.isConnected ? from.getBoundingClientRect() : null, b = box?.getBoundingClientRect();
      if (!a?.width || !b?.width) return AWAY[kind];
      return { transformOrigin: "0 0", transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` };
    };
    const here: Keyframe = from ? { transformOrigin: "0 0", transform: "none" } : HERE[kind];
    if (live()) {
      if (from) from.style.opacity = "0"; // yang asli sedang "berpindah"
      if (backed) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
      box!.animate([away(), here], { duration: kind === "menu" ? 260 : from ? 360 : 420, easing: kind === "page" || from ? EASE : SPRING });
    }
    const settle = () => { if (from) from.style.opacity = ""; };
    return () => {
      const at = el.getBoundingClientRect();
      const top = box?.scrollTop ?? 0;
      if (!at.height || !live()) return settle();
      queueMicrotask(() => {
        if (el.isConnected) return; // efek dijalankan ulang, bukan ditutup
        if (kind === "menu") Object.assign(el.style, { position: "fixed", left: `${at.left}px`, top: `${at.top}px`, right: "auto", bottom: "auto", width: `${at.width}px`, zIndex: "60" });
        el.style.pointerEvents = "none";
        el.inert = true;
        el.removeAttribute("role");
        el.setAttribute("aria-hidden", "true");
        document.body.append(el);
        box!.scrollTop = top;
        const opt = { duration: kind === "sheet" || from ? 240 : 170, easing: from ? EASE : "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" as const };
        if (backed) el.animate([{ opacity: 1 }, { opacity: 0 }], opt);
        box!.animate([here, away()], opt).finished.finally(() => { settle(); el.remove(); }).catch(() => {});
      });
    };
  }, [kind, from]);
  return (
    <Tag
      {...rest}
      className={kind === "dialog" || kind === "sheet" ? `glass ${className}` : className}
      ref={(el: HTMLElement | null) => {
        own.current = el as HTMLDivElement | null;
        if (typeof ref === "function") ref(el as HTMLDivElement | null);
        else if (ref) ref.current = el as HTMLDivElement | null;
      }}
    />
  );
}
