import { contextBridge, ipcRenderer } from "electron";

// Jembatan kecil untuk halaman (window.kasbook) — hanya kemampuan desktop yang tidak dimiliki browser:
// memilih folder lewat jendela Windows, membuka folder vault di File Explorer, dan mewarnai tombol jendela sesuai tema.
contextBridge.exposeInMainWorld("kasbook", {
  pickFolder: (title?: string): Promise<string | null> => ipcRenderer.invoke("kasbook:pick-folder", title),
  revealFolder: (dir: string): Promise<void> => ipcRenderer.invoke("kasbook:reveal-folder", dir),
  setTitleBar: (theme: "light" | "dark", color?: string): Promise<void> => ipcRenderer.invoke("kasbook:titlebar", theme, color),
});
