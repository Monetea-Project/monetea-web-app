// Build proses utama & preload Electron (electron/dist/main.cjs & preload.cjs).
// Bila .env.local (atau env sistem) berisi GOOGLE_DESKTOP_CLIENT_ID & GOOGLE_DESKTOP_CLIENT_SECRET,
// keduanya disuntikkan ke main.cjs agar pengguna desktop tidak perlu mengisi Client ID & Client secret sendiri.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readEnvFile(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    out[key] = val;
  }
  return out;
}

const localEnv = { ...readEnvFile(path.join(root, ".env")), ...readEnvFile(path.join(root, ".env.local")) };
const clientId = (process.env.GOOGLE_DESKTOP_CLIENT_ID ?? localEnv.GOOGLE_DESKTOP_CLIENT_ID ?? "").trim();
const clientSecret = (process.env.GOOGLE_DESKTOP_CLIENT_SECRET ?? localEnv.GOOGLE_DESKTOP_CLIENT_SECRET ?? "").trim();

await build([
  {
    input: path.join(root, "electron/main.ts"),
    platform: "node",
    external: ["electron", "exceljs", "pdfkit", "electron-updater"],
    transform: {
      define: {
        __GOOGLE_DESKTOP_CLIENT_ID__: JSON.stringify(clientId),
        __GOOGLE_DESKTOP_CLIENT_SECRET__: JSON.stringify(clientSecret),
      },
    },
    output: {
      file: path.join(root, "electron/dist/main.cjs"),
      format: "cjs",
    },
  },
  {
    input: path.join(root, "electron/preload.ts"),
    platform: "node",
    external: ["electron"],
    output: {
      file: path.join(root, "electron/dist/preload.cjs"),
      format: "cjs",
    },
  },
]);

if (clientId && clientSecret) console.log("[build:electron] Google Desktop OAuth bawaan disuntikkan.");
else console.log("[build:electron] Tanpa Google Desktop OAuth bawaan (GOOGLE_DESKTOP_CLIENT_ID/SECRET kosong).");
