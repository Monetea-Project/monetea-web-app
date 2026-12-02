import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { financeApi } from "./server/api.ts";

// API (baca/tulis data/finance.json + ekspor) dipasang sebagai plugin Vite di `npm run dev` DAN `npm start` (preview).
// Server terkunci ke localhost: data keuangan tidak diekspos ke jaringan.
export default defineConfig({
  plugins: [react(), tailwindcss(), financeApi()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { host: "localhost", port: 4110, strictPort: true, watch: { ignored: ["**/data/**"] } },
  preview: { host: "localhost", port: 4110, strictPort: true },
});
