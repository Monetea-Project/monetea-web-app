import body from "@fontsource/google-sans/files/google-sans-latin-400-normal.woff?url";
import italic from "@fontsource/google-sans/files/google-sans-latin-400-italic.woff?url";
import medium from "@fontsource/google-sans/files/google-sans-latin-500-normal.woff?url";
import bold from "@fontsource/google-sans/files/google-sans-latin-700-normal.woff?url";
import type { ExportDoc } from "@/lib/finance-export";
import { renderPdf } from "@/lib/export-pdf";
import { renderXlsx } from "@/lib/export-xlsx";

// Membuat berkas XLSX/PDF di latar: data bertahun-tahun butuh waktu lama, dan halaman tidak boleh macet selama itu.
const font = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`Huruf PDF gagal dimuat (${r.status}).`); return r.arrayBuffer(); };
async function make(format: "xlsx" | "pdf", doc: ExportDoc): Promise<Blob> {
  if (format === "xlsx") return new Blob([await renderXlsx(doc)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const [b, i, m, d] = await Promise.all([body, italic, medium, bold].map(font));
  return new Blob(await renderPdf(doc, { body: b, italic: i, medium: m, bold: d }), { type: "application/pdf" });
}
self.onmessage = (e: MessageEvent<{ format: "xlsx" | "pdf"; doc: ExportDoc }>) =>
  void make(e.data.format, e.data.doc).then((blob) => self.postMessage({ blob }), (err: unknown) => self.postMessage({ message: err instanceof Error ? err.message : String(err) }));
