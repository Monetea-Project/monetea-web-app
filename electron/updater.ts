import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { app, ipcMain, type BrowserWindow } from "electron";
import { autoUpdater, type UpdateInfo } from "electron-updater";

// UPDATE OTOMATIS (hanya aplikasi terpasang). Sumber: GitHub Releases repo publik di package.json → build.publish
// (installer .exe + .blockmap + latest.yml, diunggah oleh scripts/publish-release.mjs). Alur:
//   cek saat mulai (+15 dtk) & tiap 4 jam → ada versi baru → halaman menampilkan pop-up (src/components/UpdatePopup.tsx)
//   → pengguna memilih Unduh → progres → Mulai ulang sekarang (data disimpan dulu) atau dipasang saat aplikasi ditutup.
// Tidak mengunduh tanpa persetujuan. Galat saat CEK (offline, GitHub sibuk) diabaikan diam-diam; galat saat UNDUH ditampilkan.

export type UpdateState =
  | { state: "idle" }
  | { state: "available"; version: string; notes: string; date?: string }
  | { state: "downloading"; version: string; percent: number }
  | { state: "ready"; version: string; notes: string }
  | { state: "error"; version?: string; message: string };

const CHECK_EVERY = 4 * 60 * 60 * 1000;

/** catatan rilis GitHub (HTML atau daftar per versi) → teks biasa */
function notesOf(info: UpdateInfo): string {
  const raw = Array.isArray(info.releaseNotes) ? info.releaseNotes.map((n) => n.note ?? "").join("\n") : info.releaseNotes ?? "";
  return raw
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function setupUpdater(getWin: () => BrowserWindow | null, flush: () => Promise<unknown>) {
  let last: UpdateState = { state: "idle" };
  let downloading = false;
  const send = (s: UpdateState) => {
    last = s;
    const w = getWin();
    if (w && !w.isDestroyed()) w.webContents.send("monetea:update", s);
  };

  ipcMain.handle("monetea:update-state", () => last);
  ipcMain.handle("monetea:update-download", async () => {
    if (downloading || last.state !== "available") return;
    downloading = true;
    send({ state: "downloading", version: last.version, percent: 0 });
    try { await autoUpdater.downloadUpdate(); } catch { /* ditangani event "error" */ } finally { downloading = false; }
  });
  ipcMain.handle("monetea:update-install", async () => {
    if (last.state !== "ready") return;
    // simpan perubahan yang belum tertulis dulu (maks. 3 dtk), baru tutup & pasang
    await Promise.race([flush().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    // senyap (tanpa wizard installer), lalu aplikasi dibuka lagi otomatis
    autoUpdater.quitAndInstall(true, true);
  });
  // cek manual (Pengaturan → Tentang → Cek pembaruan): { result: "dev" | "failed" | "done", state }
  ipcMain.handle("monetea:update-check", async () => {
    if (!app.isPackaged) return { result: "dev", state: last };
    if (last.state === "downloading" || last.state === "ready") return { result: "done", state: last };
    try {
      await autoUpdater.checkForUpdates();
      return { result: "done", state: last };
    } catch (e) {
      return { result: "failed", state: last, message: e instanceof Error ? e.message : String(e) };
    }
  });

  if (!app.isPackaged) return; // `npm run app` / dev: tidak ada app-update.yml, jangan cek

  // catatan ke %APPDATA%\Finance\logs\update.log (untuk menelusuri bila pop-up tidak muncul)
  const logFile = path.join(app.getPath("userData"), "logs", "update.log");
  const write = (lvl: string) => (...m: unknown[]) => {
    try { mkdirSync(path.dirname(logFile), { recursive: true }); appendFileSync(logFile, `${new Date().toISOString()} [${lvl}] ${m.map(String).join(" ")}\n`); } catch { /* abaikan */ }
  };
  autoUpdater.logger = { info: write("info"), warn: write("warn"), error: write("error"), debug: () => {} };
  autoUpdater.autoDownload = false;
  autoUpdater.disableWebInstaller = true;
  autoUpdater.autoInstallOnAppQuit = true; // sudah diunduh tapi pilih "Nanti" → terpasang saat aplikasi ditutup
  autoUpdater.on("update-available", (info) => {
    if (last.state === "downloading" || last.state === "ready") return;
    send({ state: "available", version: info.version, notes: notesOf(info), date: info.releaseDate });
  });
  autoUpdater.on("download-progress", (p) => {
    if (last.state === "downloading") send({ ...last, percent: Math.floor(p.percent) });
  });
  autoUpdater.on("update-not-available", () => {
    if (last.state === "available") send({ state: "idle" });
  });
  autoUpdater.on("update-downloaded", (info) => send({ state: "ready", version: info.version, notes: notesOf(info) }));
  autoUpdater.on("error", (e) => {
    // hanya galat saat MENGUNDUH yang ditampilkan; galat cek berkala (mis. tanpa internet) tidak mengganggu
    if (last.state === "downloading") send({ state: "error", version: last.version, message: e?.message ?? String(e) });
  });

  const check = () => { autoUpdater.checkForUpdates().catch(() => {}); };
  setTimeout(check, 15_000);
  setInterval(check, CHECK_EVERY);
}
