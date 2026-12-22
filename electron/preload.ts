import { contextBridge, ipcRenderer } from "electron";

// Jembatan kecil untuk halaman (window.monetea) — hanya kemampuan desktop yang tidak dimiliki browser:
// memilih folder lewat jendela Windows, membuka folder vault di File Explorer, mewarnai tombol jendela sesuai tema, dan update otomatis.
contextBridge.exposeInMainWorld("monetea", {
  pickFolder: (title?: string): Promise<string | null> => ipcRenderer.invoke("monetea:pick-folder", title),
  revealFolder: (dir: string): Promise<void> => ipcRenderer.invoke("monetea:reveal-folder", dir),
  setTitleBar: (theme: "light" | "dark", color?: string): Promise<void> => ipcRenderer.invoke("monetea:titlebar", theme, color),
  // update otomatis (electron/updater.ts): keadaan sekarang, unduh, pasang & mulai ulang, dan langganan perubahan keadaan
  update: {
    state: (): Promise<unknown> => ipcRenderer.invoke("monetea:update-state"),
    check: (): Promise<unknown> => ipcRenderer.invoke("monetea:update-check"),
    download: (): Promise<void> => ipcRenderer.invoke("monetea:update-download"),
    install: (): Promise<void> => ipcRenderer.invoke("monetea:update-install"),
    onChange: (cb: (s: unknown) => void): (() => void) => {
      const h = (_e: unknown, s: unknown) => cb(s);
      ipcRenderer.on("monetea:update", h);
      return () => { ipcRenderer.removeListener("monetea:update", h); };
    },
  },
});
