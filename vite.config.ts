import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { financeApi } from "./server/api.ts";

// API (baca/tulis data/finance.json + ekspor) dipasang sebagai plugin Vite di `npm run dev` DAN `npm start` (preview).
// Server terkunci ke localhost: data keuangan tidak diekspos ke jaringan.
// Mode "web" (`npm run dev:web` / `npm run build:web`): tanpa server lokal; semua panggilan /api dijawab di browser (src/web/).
// Alamat dasar bisa diganti saat build, mis. VITE_BASE=/monetea-web-app/ untuk GitHub Pages di subfolder.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "web" ? [] : [financeApi()])],
  ...(mode === "web" ? { base: process.env.VITE_BASE ?? "/", build: { outDir: "dist-web", target: "es2022" } } : {}),
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { host: "localhost", port: 4110, strictPort: true, watch: { ignored: ["**/data/**"] } },
  preview: { host: "localhost", port: 4110, strictPort: true },
}));
