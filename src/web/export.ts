import type { ExportDoc } from "@/lib/finance-export";

/** Ekspor XLSX/PDF versi web: dibuat di browser oleh export-worker.ts. Pembuatnya besar (±1,5 MB), jadi baru diambil saat dipakai. */
export const exportFile = (format: "xlsx" | "pdf", doc: ExportDoc) => new Promise<Blob>((resolve, reject) => {
  const w = new Worker(new URL("./export-worker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<{ blob?: Blob; message?: string }>) => { w.terminate(); if (e.data.blob) resolve(e.data.blob); else reject(new Error(e.data.message)); };
  w.onerror = () => { w.terminate(); reject(new Error("Pembuat berkas gagal dimuat. Periksa koneksi internet, lalu coba lagi.")); };
  w.postMessage({ format, doc });
});
