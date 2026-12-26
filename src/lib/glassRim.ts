/**
 * Pinggiran jendela kaca (Pop.tsx): latar di sekeliling tepinya membengkok dan warnanya sedikit terurai seperti pelangi, bagian tengahnya tetap buram.
 * Hanya Chromium (Chrome, Edge, aplikasi Windows) yang bisa memakai filter SVG pada latar; browser lain memakai jendela kaca biasa.
 */
export const REFRACTS = "userAgentData" in navigator;

const RIM = 28; // lebar pinggiran (px)
const BEND = 112; // kuat pembengkokan; paling jauh setengahnya (px)
let count = 0;

/** Peta untuk feDisplacementMap: merah & hijau = arah geser ke dalam (128 = diam), biru = seberapa "tengah" titik itu. Setengah ukuran, karena isinya halus. */
function map(w: number, h: number, openBottom: boolean) {
  const c = document.createElement("canvas"), W = (c.width = Math.ceil(w / 2)), H = (c.height = Math.ceil(h / 2));
  const g = c.getContext("2d")!, img = g.createImageData(W, H), px = img.data;
  const tall = openBottom ? h + RIM * 2 : h; // lembar di HP menempel di bawah layar: tepi bawahnya tidak dibengkokkan
  const r = Math.min(RIM, w / 2, tall / 2);
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i += 4) {
    const x = k * 2 + 1 - w / 2, y = j * 2 + 1 - tall / 2;
    const qx = Math.abs(x) - (w / 2 - r), qy = Math.abs(y) - (tall / 2 - r);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), far = Math.hypot(ox, oy);
    const t = Math.min(1, Math.max(0, (r - far) / RIM)); // 0 di tepi, 1 di dalam
    const m = far ? (1 - t) ** 2 / far : 0;
    px[i] = 128 - 127 * Math.sign(x) * ox * m;
    px[i + 1] = 128 - 127 * Math.sign(y) * oy * m;
    px[i + 2] = 255 * (t * t * (3 - 2 * t));
    px[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

const only = (ch: number) => [0, 1, 2].map((row) => [0, 1, 2, 3, 4].map((col) => (row === ch && col === ch ? 1 : 0)).join(" ")).join(" ") + " 0 0 0 1 0";

/** Pasang pada kotak jendela `box`; filternya ditaruh di `host` supaya ikut sampai animasi tutup selesai. */
export function glassRim(host: HTMLElement, box: HTMLElement) {
  if (!REFRACTS || !box.matches(".bg-paper, .bg-chrome-2")) return;
  host.querySelector(":scope > svg[data-rim-filter]")?.remove();
  const id = `rim-${++count}`;
  let turn = 0;
  const draw = async () => {
    const w = box.offsetWidth, h = box.offsetHeight, mine = ++turn;
    if (!w || !h) return;
    const src = map(w, h, parseFloat(getComputedStyle(box).borderBottomLeftRadius) === 0);
    const ready = new Image();
    ready.src = src;
    await ready.decode().catch(() => {});
    if (mine !== turn) return;
    let svg = host.querySelector<SVGElement>(":scope > svg[data-rim-filter]");
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("data-rim-filter", "");
      svg.setAttribute("aria-hidden", "true");
      svg.style.cssText = "position:absolute;width:0;height:0";
      host.append(svg);
    }
    // tulisan yang terbias dipertegas supaya tampak di bawah warna kaca; warna latarnya hampir tetap
    const [slope, cut] = document.documentElement.classList.contains("dark") ? [2.4, -0.1] : [1.9, -0.7];
    svg.innerHTML = `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB">
      <feImage href="${src}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
      ${[1.36, 1.18, 1].map((k, ch) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${BEND * k}" xChannelSelector="R" yChannelSelector="G"/><feColorMatrix values="${only(ch)}" result="c${ch}"/>`).join("")}
      <feComposite in="c0" in2="c1" operator="arithmetic" k2="1" k3="1"/><feComposite in2="c2" operator="arithmetic" k2="1" k3="1"/>
      <feComponentTransfer result="edge">${["R", "G", "B"].map((c) => `<feFunc${c} type="linear" slope="${slope}" intercept="${cut}"/>`).join("")}</feComponentTransfer>
      <feColorMatrix in="map" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="middle"/>
      <feGaussianBlur in="SourceGraphic" stdDeviation="14" result="soft"/>
      <feComposite in="soft" in2="middle" operator="in"/><feComposite in2="edge" operator="over" result="behind"/>
      <feFlood style="flood-color:var(--glass-pane)"/><feComposite in2="behind" operator="over"/></filter>`;
    box.style.setProperty("--rim", `url(#${id})`);
    box.dataset.rim = "";
  };
  const ro = new ResizeObserver(() => void draw());
  ro.observe(box);
  return () => ro.disconnect();
}
