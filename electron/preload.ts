import { contextBridge, ipcRenderer } from "electron";

// Jembatan kecil untuk halaman (window.monetea) — hanya kemampuan desktop yang tidak dimiliki browser:
// memilih folder lewat jendela Windows, membuka folder vault di File Explorer, dan mewarnai tombol jendela sesuai tema.
contextBridge.exposeInMainWorld("monetea", {
  pickFolder: (title?: string): Promise<string | null> => ipcRenderer.invoke("monetea:pick-folder", title),
  revealFolder: (dir: string): Promise<void> => ipcRenderer.invoke("monetea:reveal-folder", dir),
  setTitleBar: (theme: "light" | "dark", color?: string): Promise<void> => ipcRenderer.invoke("monetea:titlebar", theme, color),
});
