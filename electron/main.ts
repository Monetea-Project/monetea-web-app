import { existsSync, statSync } from "node:fs";
import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import path from "node:path";
import { BRAND } from "../src/lib/brand.ts";
import { startServer } from "./server.ts";
import { setupUpdater } from "./updater.ts";

// KOMPATIBILITAS: folder userData DIKUNCI ke "Finance" (nama paling awal). productName sudah berganti dua kali (Kasbook,
// lalu Monetea); tanpa baris ini Electron memakai %APPDATA%\Monetea → daftar vault terakhir, pengaturan, dan localStorage
// (tema, bahasa) lama tidak terbaca. Jangan hapus atau ubah baris setPath ini.
app.setPath("userData", path.join(app.getPath("appData"), "Finance"));
// Data ada di VAULT (folder pilihan pengguna, lihat server/vault.ts). Di sini hanya dua lokasi bawaan:
//  · FINANCE_DATA_DIR = folder data LAMA → dijadikan vault pertama secara otomatis (migrasi, tanpa memindah berkas)
//    (terpasang: %APPDATA%\Finance\data · `npm run app`: folder data/ di proyek)
//  · MONETEA_CONFIG_DIR = konfigurasi aplikasi (daftar vault terakhir) → terpasang: %APPDATA%\Finance · dev: <proyek>/.monetea
//    (nama lama KASBOOK_CONFIG_DIR tetap diterima, lihat configDir() di server/vault.ts)
if (!process.env.FINANCE_DATA_DIR) {
  process.env.FINANCE_DATA_DIR = app.isPackaged ? path.join(app.getPath("userData"), "data") : path.join(process.cwd(), "data");
}
if (!process.env.MONETEA_CONFIG_DIR && !process.env.KASBOOK_CONFIG_DIR && app.isPackaged) process.env.MONETEA_CONFIG_DIR = app.getPath("userData");

if (!app.requestSingleInstanceLock()) app.quit();

let win: BrowserWindow | null = null;
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

// warna tombol jendela (_ □ X) mengikuti tema halaman: sama dengan --color-chrome / --color-ink di globals.css
const TITLEBAR = { dark: { color: "#181818", symbolColor: "#cccccc" }, light: { color: "#f8f8f8", symbolColor: "#3b3b3b" } } as const;
const TITLEBAR_H = 36; // = tinggi title bar aplikasi (h-9) → tombol jendela sejajar

// jembatan desktop (electron/preload.ts): pilih folder · buka folder di File Explorer · warna tombol jendela
ipcMain.handle("monetea:pick-folder", async (_e, title?: unknown) => {
  const r = await dialog.showOpenDialog(win!, { title: typeof title === "string" ? title : "Pilih folder", properties: ["openDirectory", "createDirectory"] });
  return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
});
ipcMain.handle("monetea:titlebar", (_e, theme?: unknown, color?: unknown) => {
  // color = warna title bar sesudah slider kegelapan (#rrggbb); selain itu warna bawaan tema
  const base = theme === "light" ? TITLEBAR.light : TITLEBAR.dark;
  win?.setTitleBarOverlay({ ...base, ...(typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? { color } : {}), height: TITLEBAR_H });
});
ipcMain.handle("monetea:reveal-folder", async (_e, dir?: unknown) => {
  if (typeof dir === "string" && path.isAbsolute(dir) && existsSync(dir) && statSync(dir).isDirectory()) await shell.openPath(dir);
});

app.whenReady().then(async () => {
  const dist = path.join(app.getAppPath(), "dist");
  const { port } = await startServer(dist);
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 600,
    title: BRAND, backgroundColor: "#1f1f1f", autoHideMenuBar: true,
    // title bar Windows disembunyikan; tombol _ □ X digambar di atas title bar aplikasi (Window Controls Overlay)
    titleBarStyle: "hidden",
    titleBarOverlay: { ...TITLEBAR.dark, height: TITLEBAR_H },
    // ikon jendela & taskbar: .ico multi-ukuran (16–256 px) supaya tajam di Windows; selain Windows pakai PNG
    icon: path.join(app.getAppPath(), "build", process.platform === "win32" ? "icon.ico" : "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true },
  });
  win.removeMenu();
  // Tutup jendela → simpan dulu perubahan yang belum tertulis (window.__moneteaFlush di FinancePage), maks. 3 dtk.
  let closing = false;
  win.on("close", (e) => {
    if (closing || !win) return;
    e.preventDefault();
    closing = true;
    const w = win;
    const flush = w.webContents.executeJavaScript("window.__moneteaFlush ? window.__moneteaFlush() : null", true);
    const timeout = new Promise((r) => setTimeout(r, 3000));
    void Promise.race([flush, timeout]).catch(() => {}).finally(() => { if (!w.isDestroyed()) w.destroy(); });
  });
  // tautan luar dibuka di browser biasa, bukan di jendela aplikasi
  win.webContents.setWindowOpenHandler(({ url }) => { void shell.openExternal(url); return { action: "deny" }; });
  // halaman utama (pilih / buat vault); bila vault terakhir terbuka otomatis, halaman itu langsung pindah ke Dasbor
  await win.loadURL(`http://127.0.0.1:${port}/`);
  // cek update dari GitHub Releases (lihat electron/updater.ts); sebelum memasang, data yang belum tertulis disimpan dulu
  setupUpdater(() => win, () => win && !win.isDestroyed() ? win.webContents.executeJavaScript("window.__moneteaFlush ? window.__moneteaFlush() : null", true) : Promise.resolve());
});

app.on("window-all-closed", () => app.quit());
