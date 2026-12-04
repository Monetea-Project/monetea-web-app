// IKON DARI LOGO: build/logo.svg → public/logo.svg, public/logo-512.png, public/favicon.ico, build/icon.png, build/icon.ico.
// Tiap ukuran digambar langsung dari vektor (Chrome headless + canvas), jadi ikon kecil tetap tajam. Tanpa paket tambahan.
// Jalankan: npm run icons   (path Chrome bisa diganti lewat CHROME_PATH)
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svgFile = path.join(root, "build", "logo.svg");
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256, 512];

const tmp = mkdtempSync(path.join(tmpdir(), "monetea-icons-"));
const html = path.join(tmp, "raster.html");
const uri = "data:image/svg+xml;base64," + readFileSync(svgFile).toString("base64");
writeFileSync(html, `<html><body><pre id="o"></pre><script>
const img = new Image();
img.onload = () => { const out = {}; for (const n of ${JSON.stringify(SIZES)}) { const c = document.createElement("canvas"); c.width = c.height = n;
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, n, n); out[n] = c.toDataURL("image/png"); }
  document.getElementById("o").textContent = "JSON:" + JSON.stringify(out) + ":END"; };
img.src = ${JSON.stringify(uri)};
</script></body></html>`);
const dom = execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--virtual-time-budget=5000", `--user-data-dir=${path.join(tmp, "profile")}`, "--dump-dom", pathToFileURL(html).href], { encoding: "utf-8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
const m = new RegExp('<pre id="o">JSON:(.*?):END<', "s").exec(dom);
if (!m) throw new Error("Chrome gagal merender logo.");
const png = Object.fromEntries(Object.entries(JSON.parse(m[1])).map(([n, d]) => [n, Buffer.from(d.split(",")[1], "base64")]));

/** ICO berisi entri PNG (didukung Windows Vista ke atas dan electron-builder; wajib ada 256 px untuk installer). */
function ico(sizes) {
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let off = head.length;
  sizes.forEach((n, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(n >= 256 ? 0 : n, e); head.writeUInt8(n >= 256 ? 0 : n, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png[n].length, e + 8); head.writeUInt32LE(off, e + 12);
    off += png[n].length;
  });
  return Buffer.concat([head, ...sizes.map((n) => png[n])]);
}

copyFileSync(svgFile, path.join(root, "public", "logo.svg"));
writeFileSync(path.join(root, "public", "logo-512.png"), png[512]);
writeFileSync(path.join(root, "build", "icon.png"), png[512]);
writeFileSync(path.join(root, "build", "icon.ico"), ico([16, 20, 24, 32, 40, 48, 64, 128, 256]));
writeFileSync(path.join(root, "public", "favicon.ico"), ico([16, 32, 48]));
rmSync(tmp, { recursive: true, force: true });
console.log("Ikon diperbarui dari build/logo.svg");
