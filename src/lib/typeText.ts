/**
 * Ganti bahasa seperti mengetik: huruf yang ada dihapus satu per satu dari belakang, lalu huruf bahasa baru muncul satu per satu.
 * Hurufnya hanya dibuat tembus pandang (CSS Custom Highlight, ::highlight(untyped) di globals.css): isi halaman tetap milik React
 * dan tata letaknya tidak bergeser selama animasi. Browser tanpa fitur ini langsung berganti.
 */
export const ERASE_MS = 500;
export const TYPE_MS = 800;
export const canType = () => typeof Highlight !== "undefined" && "highlights" in CSS;

const AMOUNT = /^[\s+−-]*(Rp|IDR)?[\s\d.,%+−×/:-]*$/; // angka punya animasinya sendiri (components/Roll.tsx)
const KEEP = ".brand, .roll-cell, .sr-only, [data-keep-text]";

/** Tulisan yang sedang terlihat di layar. */
function visibleTexts() {
  const list: Text[] = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    const el = n.parentElement!;
    if (AMOUNT.test(n.data) || el.closest(KEEP)) continue;
    const r = el.getBoundingClientRect();
    if (r.height && r.bottom > 0 && r.top < window.innerHeight) list.push(n);
  }
  return list;
}

/** Hapus (erase) atau ketik semua tulisan selama `ms`; panjang pendeknya tulisan tidak mengubah lamanya. */
function run(ms: number, erase: boolean) {
  const items = visibleTexts().map((n) => { const range = document.createRange(); range.selectNodeContents(n); return { n, range }; });
  const show = (p: number) => {
    for (const { n, range } of items) {
      if (!n.isConnected) continue;
      range.setStart(n, Math.round(n.length * (erase ? 1 - p : p)));
      range.setEnd(n, n.length);
    }
  };
  show(0);
  CSS.highlights.set("untyped", new Highlight(...items.map((x) => x.range)));
  return new Promise<void>((done) => {
    let from = 0;
    const tick = (now: number) => {
      from ||= now;
      const p = Math.min(1, (now - from) / ms);
      show(p);
      if (p < 1) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  });
}

export const eraseTexts = () => run(ERASE_MS, true);
export const typeTexts = () => run(TYPE_MS, false).then(() => { CSS.highlights.delete("untyped"); });
