import Lenis from "lenis";
import { isReducedMotion, onMotionChange } from "./motion";

/** Guliran roda mouse yang halus (Lenis) untuk halaman, sidebar, dan dialog. Layar sentuh & keyboard tetap bawaan browser. */
let lenis: Lenis | undefined;
function apply() {
  if (isReducedMotion()) { lenis?.destroy(); lenis = undefined; }
  // naiveDimensions: tinggi isi dibaca langsung, karena bagian sidebar bisa dilipat · kurangi gerakan sudah diatur lib/motion.ts
  else lenis ??= new Lenis({ autoRaf: true, allowNestedScroll: "smooth", naiveDimensions: true, respectReducedMotion: false });
}
apply();
onMotionChange(apply);

// sisa luncuran dihentikan saat menekan sesuatu, supaya tidak menarik balik halaman yang baru dibuka
window.addEventListener("pointerdown", () => {
  const main = document.querySelector("main");
  if (main) Lenis.get(main)?.reset();
}, true);

// Shift + roda = geser ke samping. Lenis mengabaikan Shift, jadi arahnya diubah sebelum sampai ke sana.
window.addEventListener("wheel", (e) => {
  if (!lenis || !e.shiftKey || e.ctrlKey || e.deltaX || !e.deltaY) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  e.target?.dispatchEvent(new WheelEvent("wheel", { deltaX: e.deltaY, deltaMode: e.deltaMode, shiftKey: true, bubbles: true, cancelable: true, composed: true }));
}, { capture: true, passive: false });
