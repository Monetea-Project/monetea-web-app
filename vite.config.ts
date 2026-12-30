import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { financeApi } from "./server/api.ts";
import { CHANGELOG } from "./src/lib/changelog.ts";

const VERSION = (JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }).version;
/** Versi web: tulis version.json (versi + catatan rilis terbaru) di hasil build. Aplikasi yang sedang terbuka mengeceknya
 *  berkala (src/components/UpdatePopup.tsx) → bila versinya lebih baru, muncul pop-up "Muat ulang". */
const versionFile = (): Plugin => ({
  name: "monetea-version-json",
  apply: "build",
  generateBundle() {
    const rel = CHANGELOG.find((r) => r.version === VERSION);
    const notes = rel ? rel.items.map((i) => ({ en: `${i.title.en}: ${i.text.en}`, id: `${i.title.id}: ${i.text.id}` })) : [];
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version: VERSION, date: rel?.date, notes }) });
  },
});

/** Versi web: bisa dipasang ke layar utama (manifest) dan dibuka tanpa internet (sw.js, lihat src/web/sw.js). */
const installable = (): Plugin => {
  let base = "/";
  return {
    name: "monetea-installable",
    apply: "build",
    configResolved(c) { base = c.base; },
    transformIndexHtml: (html) => ({
      // sesudah judul (charset harus lebih dulu), sebelum skrip aplikasi
      html: html.replace("</title>", () => `</title>\n    <script>${readFileSync(new URL("./src/web/recover.js", import.meta.url), "utf8")}</script>`),
      tags: [
      { tag: "link", attrs: { rel: "manifest", href: `${base}manifest.webmanifest` }, injectTo: "head" },
      { tag: "meta", attrs: { name: "theme-color", content: "#181818" }, injectTo: "head" },
      ],
    }),
    generateBundle() {
      // Cloudflare Pages: berkas yang tidak ada di assets/ dibalas 404, bukan halaman utama. Jangan taruh 404.html di folder
      // teratas, nanti alamat seperti /finance ikut dibalas 404.
      this.emitFile({ type: "asset", fileName: "assets/404.html", source: "<!doctype html><title>404</title>Not found" });
      this.emitFile({
        type: "asset",
        fileName: "manifest.webmanifest",
        source: JSON.stringify({
          name: "Monetea", short_name: "Monetea", lang: "id",
          description: "Catat keuangan pribadi, tersimpan di perangkatmu sendiri.",
          id: "./", start_url: "./", scope: "./", display: "standalone",
          background_color: "#181818", theme_color: "#181818",
          icons: [
            { src: "logo-512.png", sizes: "512x512", type: "image/png" },
            { src: "logo-192.png", sizes: "192x192", type: "image/png" },
            { src: "logo-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        }),
      });
    },
    // sesudah semua berkas tertulis: daftar yang disimpan untuk dipakai tanpa internet = kode, gaya, dan huruf Latin
    writeBundle({ dir }) {
      const out = dir ?? "dist-web";
      const assets = readdirSync(join(out, "assets")).filter((f) => (/\.(js|css)$/.test(f) && !f.startsWith("export-worker-")) || /^(google-sans|playfair-display)-latin-\d+-normal.*\.woff2$/.test(f));
      const files = ["index.html", "manifest.webmanifest", "logo.svg", "favicon.ico", "logo-192.png", ...assets.map((f) => `assets/${f}`)];
      const template = readFileSync(new URL("./src/web/sw.js", import.meta.url), "utf8");
      const hash = createHash("sha256").update(template);
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
      writeFileSync(join(out, "sw.js"), template.replace("__VERSI__", hash.digest("hex").slice(0, 12)).replace("= __BERKAS__", `= ${JSON.stringify(files)}`));
    },
  };
};

// API (baca/tulis data/finance.json + ekspor) dipasang sebagai plugin Vite di `npm run dev` DAN `npm start` (preview).
// Server terkunci ke localhost: data keuangan tidak diekspos ke jaringan.
// Mode "web" (`npm run dev:web` / `npm run build:web`): tanpa server lokal; semua panggilan /api dijawab di browser (src/web/).
// Alamat dasar bisa diganti saat build, mis. VITE_BASE=/monetea-web-app/ untuk GitHub Pages di subfolder.
export default defineConfig(({ mode }) => {
  if (mode !== "web") {
    const env = loadEnv(mode, process.cwd(), "GOOGLE_DESKTOP_");
    if (env.GOOGLE_DESKTOP_CLIENT_ID && !process.env.GOOGLE_DESKTOP_CLIENT_ID) process.env.GOOGLE_DESKTOP_CLIENT_ID = env.GOOGLE_DESKTOP_CLIENT_ID;
    if (env.GOOGLE_DESKTOP_CLIENT_SECRET && !process.env.GOOGLE_DESKTOP_CLIENT_SECRET) process.env.GOOGLE_DESKTOP_CLIENT_SECRET = env.GOOGLE_DESKTOP_CLIENT_SECRET;
  }
  return {
    plugins: [react(), tailwindcss(), ...(mode === "web" ? [versionFile(), installable()] : [financeApi()])],
    // versi aplikasi yang sedang berjalan (pembanding pop-up update versi web)
    define: { __APP_VERSION__: JSON.stringify(VERSION) },
    ...(mode === "web" ? { base: process.env.VITE_BASE ?? "/", build: { outDir: "dist-web", target: "es2022" } } : {}),
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: { host: "localhost", port: 4110, strictPort: true, watch: { ignored: ["**/data/**", "**/release/**"] } },
    preview: { host: "localhost", port: 4110, strictPort: true },
  };
});
