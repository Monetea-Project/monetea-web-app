// Ekspor keuangan → berkas XLSX / PDF (POST /api/finance/export). Isi lembar disusun klien (src/lib/finance-export.ts); di sini divalidasi,
// lalu dibuat oleh src/lib/export-xlsx.ts dan export-pdf.ts.
import { createRequire } from "node:module";
import type { ColKind, ExportCell, ExportCol, ExportDoc, ExportSheet } from "../src/lib/finance-export.ts";
import { renderPdf as pdf } from "../src/lib/export-pdf.ts";
import { renderXlsx as xlsx } from "../src/lib/export-xlsx.ts";

const KINDS: ColKind[] = ["text", "money", "number", "units", "pct", "share", "date"];
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Validasi & rapikan dokumen dari klien (batas ukuran supaya tidak bisa membebani server). */
export function cleanDoc(raw: unknown): ExportDoc {
  const r = (raw ?? {}) as Record<string, unknown>;
  const sheetsRaw = Array.isArray(r.sheets) ? r.sheets.slice(0, 40) : [];
  const sheets: ExportSheet[] = sheetsRaw.map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    const columns: ExportCol[] = (Array.isArray(o.columns) ? o.columns.slice(0, 30) : []).map((c) => {
      const cc = (c ?? {}) as Record<string, unknown>;
      return { label: str(cc.label, 120), kind: KINDS.includes(cc.kind as ColKind) ? (cc.kind as ColKind) : "text", month: cc.month === true || undefined };
    });
    const cell = (v: unknown): ExportCell => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" ? v.slice(0, 500) : null);
    const row = (v: unknown) => (Array.isArray(v) ? columns.map((_, i) => cell(v[i])) : columns.map(() => null));
    return {
      name: str(o.name, 120) || "Sheet",
      title: str(o.title, 200),
      subtitle: str(o.subtitle, 600) || undefined,
      section: str(o.section, 120) || undefined,
      columns,
      rows: (Array.isArray(o.rows) ? o.rows.slice(0, 50_000) : []).map(row),
      total: Array.isArray(o.total) ? row(o.total) : undefined,
      bold: Array.isArray(o.bold) ? o.bold.filter((n): n is number => Number.isInteger(n) && n >= 0).slice(0, 50_000) : undefined,
    };
  });
  const l = (r.labels ?? {}) as Record<string, unknown>;
  return {
    title: str(r.title, 200),
    period: str(r.period, 200),
    generated: str(r.generated, 100),
    sheets,
    labels: { generated: str(l.generated, 60), period: str(l.period, 60), page: str(l.page, 60) || "{n} / {m}", table: str(l.table, 30) || "Table", cont: str(l.cont, 30) || "continued", note: str(l.note, 30) || "Note", toc: str(l.toc, 40) || "Contents" },
  };
}

const require = createRequire(import.meta.url);
const gs = (w: string) => require.resolve(`@fontsource/google-sans/files/google-sans-latin-${w}.woff`);
export const renderPdf = async (doc: ExportDoc) => Buffer.concat(await pdf(doc, { body: gs("400-normal"), italic: gs("400-italic"), medium: gs("500-normal"), bold: gs("700-normal") }));
export const renderXlsx = async (doc: ExportDoc) => Buffer.from((await xlsx(doc)) as ArrayBuffer);
