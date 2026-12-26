import { useLayoutEffect, useRef, type HTMLAttributes, type Ref } from "react";
import { glassRim } from "../lib/glassRim";
import { motionReduced } from "../lib/stagger";
import { EASE, SPRING, isPhone } from "../lib/unfold";

/** dialog = kotak di tengah · sheet = lembar dari bawah (HP) atau banner di atas (layar lebar) · menu = kotak kecil dekat tombolnya · page = layar penuh di HP */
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

/** Latar buramnya ada di ::before, supaya kaca kotaknya (glassRim) bisa membiaskan halaman di belakangnya. */
const BACK = { pseudoElement: "::before" };
const CLEAR: Keyframe = { backgroundColor: "transparent", backdropFilter: "blur(0px) saturate(1) brightness(1)" };

/** tombol yang berubah jadi bulatan; elemen lain (mis. kotak isi halaman yang kebetulan memegang fokus) tidak ikut berubah */
const button = (el: Element | null) => (el?.isConnected && el.matches("button, a, input, summary, [role=button], [role=combobox]") ? (el as HTMLElement) : null);
const R = 16; // jari-jari bulatan di tempat tombolnya

/** Salinan tombol asal: bentuk, ukuran, dan warnanya berubah jadi bulatan selama bagian `part` dari gerakan (`out` = bulatan kembali jadi tombol). */
function shell(from: HTMLElement, a: DOMRect, part: number, out: boolean, opt: KeyframeAnimationOptions) {
  const css = getComputedStyle(from), g = document.createElement("div"), face = from.cloneNode(true) as HTMLElement;
  g.setAttribute("aria-hidden", "true");
  g.inert = true;
  g.style.cssText = "position:fixed;z-index:96;overflow:hidden;box-sizing:border-box;border:1px solid transparent;pointer-events:none";
  for (const e of [face, ...face.querySelectorAll("[id]")]) e.removeAttribute("id");
  if (face instanceof HTMLInputElement) face.value = (from as HTMLInputElement).value;
  // isi tombol tetap seukuran aslinya di tengah, supaya tulisannya tidak terlipat selama bentuknya menyusut
  Object.assign(face.style, { position: "absolute", left: "50%", top: "50%", width: `${a.width}px`, height: `${a.height}px`, margin: "0", translate: "-50% -50%", opacity: "1", background: "none", borderColor: "transparent", boxShadow: "none", outline: "none", color: css.color, font: css.font });
  g.append(face);
  document.body.append(g);
  const x = a.left + a.width / 2, y = a.top + a.height / 2;
  const own = { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, borderRadius: css.borderRadius, backgroundColor: css.backgroundColor, borderColor: css.borderColor };
  const ball = { left: `${x - R}px`, top: `${y - R}px`, width: `${2 * R}px`, height: `${2 * R}px`, borderRadius: `${R}px`, backgroundColor: "var(--color-brass)", borderColor: "var(--color-brass)" };
  const at = out ? 1 - part : part;
  g.animate(out ? [{ ...ball, opacity: 0 }, { ...ball, opacity: 0, offset: at }, { ...ball, opacity: 1, offset: at, easing: EASE }, { ...own, opacity: 1 }]
    : [{ ...own, opacity: 1, easing: EASE }, { ...ball, opacity: 1, offset: at }, { ...ball, opacity: 0, offset: at }, { ...ball, opacity: 0 }], { ...opt, fill: "both" })
    .finished.finally(() => g.remove()).catch(() => {});
  face.animate(out ? [{ opacity: 0 }, { opacity: 0, offset: 1 - part * 0.5 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, offset: part * 0.5 }, { opacity: 0 }], { ...opt, fill: "both" });
}

/** Banner: tombolnya menyusut jadi bulatan, bulatannya pindah ke atas halaman, lalu melebar jadi kotak. `out` = kebalikannya, sampai jadi tombol lagi. */
function orb(back: HTMLElement, box: HTMLElement, origin: Element | null, out: boolean) {
  box.getAnimations().forEach((a) => a.cancel()); // supaya yang terukur letak sebenarnya
  const a = origin?.isConnected ? origin.getBoundingClientRect() : null, b = box.getBoundingClientRect();
  const y = 32; // titik bulatannya di dalam kotak: dekat tepi atas
  const dot = (r: number) => `inset(${y - r}px calc(50% - ${r}px) calc(100% - ${y + r}px) calc(50% - ${r}px) round ${r}px)`;
  const full = { clipPath: "inset(0px 0px 0px 0px round 16px)" };
  const brass = "var(--color-brass)", far = a?.width ? `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - y}px)` : "translateY(-120px)";
  const opt = { duration: out ? 780 : 940, fill: out ? "forwards" as const : "none" as const };
  // bagian waktu untuk tombol ↔ bulatan; tanpa tombol asal, bulatannya muncul dari titik
  const part = out ? 0.36 : 0.28, from = button(origin);
  if (from && a?.width) shell(from, a, part, out, opt);
  const hold = { clipPath: dot(0), transform: far, backgroundColor: brass }, ball = { ...hold, clipPath: dot(R) };
  back.animate(out ? [{}, { offset: 0.35 }, CLEAR] : [CLEAR, { offset: 0.66 }, {}], { ...opt, ...BACK });
  for (const c of box.children) c.animate(out ? [{ opacity: 1 }, { opacity: 0, offset: 0.16 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.74 }, { opacity: 1 }], opt);
  return box.animate(out ? [
    { ...full, transform: "none", easing: EASE },
    { clipPath: dot(20), transform: "none", backgroundColor: brass, offset: 0.32, easing: "cubic-bezier(0.6, 0, 0.3, 1)" },
    { ...ball, offset: 1 - part },
    ...(from ? [{ ...hold, offset: 1 - part }] : []),
    hold,
  ] : [
    { ...hold, easing: "ease-out" },
    ...(from ? [{ ...hold, offset: part }] : []),
    { ...ball, offset: part, easing: "cubic-bezier(0.6, 0, 0.3, 1)" },
    { clipPath: dot(20), transform: "none", backgroundColor: brass, offset: 0.64, easing: EASE },
    { ...full, transform: "none" },
  ], opt);
}

/**
 * Pembungkus pop-up dengan animasi masuk DAN keluar. Dialog & sheet: elemen ini latar gelapnya, anak pertamanya kotaknya.
 * Animasi keluar memakai elemen yang baru dilepas React: ditempel sebentar ke <body>, digerakkan, lalu dibuang.
 */
export function Pop({ kind = "dialog", as: Tag = "div", from, ref, className = "", ...rest }: HTMLAttributes<HTMLElement> & { kind?: Kind; as?: "div" | "aside"; /** shared element: kotaknya membesar dari elemen ini dan kembali ke sana */ from?: HTMLElement | null; ref?: Ref<HTMLDivElement> }) {
  const own = useRef<HTMLDivElement | null>(null);
  const origin = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    // tombol yang barusan ditekan masih memegang fokus; Safari tidak memfokuskan tombol, jadi bannernya turun dari atas
    origin.current ??= document.activeElement === document.body ? null : document.activeElement;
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
    const banner = kind === "sheet" && !isPhone();
    const moved = from ?? (banner ? button(origin.current) : null);
    if (live() && banner) {
      orb(el, box!, origin.current, false);
      if (moved) moved.style.opacity = "0"; // yang asli sedang "berpindah"
    } else if (live()) {
      if (moved) moved.style.opacity = "0";
      if (backed) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out", ...BACK });
      box!.animate([away(), here], { duration: kind === "menu" ? 260 : from ? 360 : 420, easing: kind === "page" || from ? EASE : SPRING });
    }
    const unrim = backed && box ? glassRim(el, box) : undefined;
    const settle = () => { if (moved) moved.style.opacity = ""; };
    return () => {
      unrim?.();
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
        if (kind === "sheet" && !isPhone()) { orb(el, box!, origin.current, true).finished.finally(() => { settle(); el.remove(); }).catch(() => {}); return; }
        const opt = { duration: kind === "sheet" || from ? 240 : 170, easing: from ? EASE : "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" as const };
        if (backed) el.animate([{ opacity: 1 }, { opacity: 0 }], { ...opt, ...BACK });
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
