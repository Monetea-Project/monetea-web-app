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
export function Pop({ kind = "dialog", as: Tag = "div", ref, ...rest }: HTMLAttributes<HTMLElement> & { kind?: Kind; as?: "div" | "aside"; ref?: Ref<HTMLDivElement> }) {
  const own = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    const backed = kind === "dialog" || kind === "sheet";
    const box = backed ? (el.firstElementChild as HTMLElement | null) : el;
    const live = () => !!box && !motionReduced() && (kind !== "page" || isPhone());
    if (live()) {
      if (backed) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
      box!.animate([AWAY[kind], HERE[kind]], { duration: kind === "menu" ? 260 : 420, easing: kind === "page" ? EASE : SPRING });
    }
    return () => {
      const at = el.getBoundingClientRect();
      const top = box?.scrollTop ?? 0;
      if (!at.height || !live()) return;
      queueMicrotask(() => {
        if (el.isConnected) return; // efek dijalankan ulang, bukan ditutup
        if (kind === "menu") Object.assign(el.style, { position: "fixed", left: `${at.left}px`, top: `${at.top}px`, right: "auto", bottom: "auto", width: `${at.width}px`, zIndex: "60" });
        el.style.pointerEvents = "none";
        el.inert = true;
        el.removeAttribute("role");
        el.setAttribute("aria-hidden", "true");
        document.body.append(el);
        box!.scrollTop = top;
        const opt = { duration: kind === "sheet" ? 240 : 170, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" as const };
        if (backed) el.animate([{ opacity: 1 }, { opacity: 0 }], opt);
        box!.animate([HERE[kind], AWAY[kind]], opt).finished.finally(() => el.remove()).catch(() => {});
      });
    };
  }, [kind]);
  return (
    <Tag
      {...rest}
      ref={(el: HTMLElement | null) => {
        own.current = el as HTMLDivElement | null;
        if (typeof ref === "function") ref(el as HTMLDivElement | null);
        else if (ref) ref.current = el as HTMLDivElement | null;
      }}
    />
  );
}
