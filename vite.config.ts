import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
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

// API (baca/tulis data/finance.json + ekspor) dipasang sebagai plugin Vite di `npm run dev` DAN `npm start` (preview).
// Server terkunci ke localhost: data keuangan tidak diekspos ke jaringan.
// Mode "web" (`npm run dev:web` / `npm run build:web`): tanpa server lokal; semua panggilan /api dijawab di browser (src/web/).
// Alamat dasar bisa diganti saat build, mis. VITE_BASE=/monetea-web-app/ untuk GitHub Pages di subfolder.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "web" ? [versionFile()] : [financeApi()])],
  // versi aplikasi yang sedang berjalan (pembanding pop-up update versi web)
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  ...(mode === "web" ? { base: process.env.VITE_BASE ?? "/", build: { outDir: "dist-web", target: "es2022" } } : {}),
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { host: "localhost", port: 4110, strictPort: true, watch: { ignored: ["**/data/**"] } },
  preview: { host: "localhost", port: 4110, strictPort: true },
}));
