/** Tab berputar di dalam kotak pop-up. Kotaknya sendiri (fokus saat baru dibuka) dihitung di luar, supaya Shift+Tab pertama tidak lolos ke halaman. */
export function trapTab(e: KeyboardEvent, box: HTMLElement | null) {
  if (e.key !== "Tab" || !box) return;
  const els = [...box.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.hasAttribute("disabled") && el.tabIndex >= 0 && el.offsetParent !== null);
  if (!els.length) return;
  const first = els[0], last = els[els.length - 1];
  const at = document.activeElement, out = at === box || !box.contains(at);
  if (e.shiftKey && (at === first || out)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (at === last || out)) { e.preventDefault(); first.focus(); }
}
