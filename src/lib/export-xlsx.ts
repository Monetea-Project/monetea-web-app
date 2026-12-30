// Berkas XLSX (exceljs). Dipakai server (server/finance-export.ts) dan versi web (src/web/export.ts).
import ExcelJS from "exceljs";
import { DAY } from "./export-cells.ts";
import type { ColKind, ExportCell, ExportDoc, ExportSheet } from "./finance-export.ts";
import { BRAND } from "./brand.ts";

// ── XLSX ──
const MONEY_FMT = '"Rp"#,##0;[Red]-"Rp"#,##0';
const FMT: Record<ColKind, string | undefined> = { text: undefined, money: MONEY_FMT, number: "#,##0.##", units: "#,##0.00##", pct: "0.0%", share: "0.0%", date: "dd/mm/yyyy" };

/** Nama worksheet: ≤ 31 huruf, tanpa : \ / ? * [ ], unik. */
function sheetNames(sheets: ExportSheet[]) {
  const used = new Set<string>();
  return sheets.map((s) => {
    const base = s.name.replace(/[:\\/?*[\]]/g, " ").trim().slice(0, 31) || "Sheet";
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
    used.add(name.toLowerCase());
    return name;
  });
}

export async function renderXlsx(doc: ExportDoc): Promise<BlobPart> {
  const wb = new ExcelJS.Workbook();
  wb.creator = BRAND;
  wb.created = new Date();
  const names = sheetNames(doc.sheets);
  doc.sheets.forEach((sh, si) => {
    const ws = wb.addWorksheet(names[si]);
    ws.addRow([sh.title]).font = { bold: true, size: 14 };
    ws.addRow([`${doc.labels.period}: ${doc.period} · ${doc.labels.generated}: ${doc.generated}`]).font = { italic: true, size: 9, color: { argb: "FF544B3D" } };
    if (sh.subtitle) ws.addRow([sh.subtitle]).font = { italic: true, size: 9, color: { argb: "FF544B3D" } };
    ws.addRow([]);
    const headRow = ws.addRow(sh.columns.map((c) => c.label));
    headRow.font = { bold: true };
    headRow.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD6CAB2" } };
      c.border = { bottom: { style: "thin", color: { argb: "FF1F1E18" } } };
      c.alignment = { vertical: "middle", wrapText: true };
    });
    const headIdx = headRow.number;
    const put = (vals: ExportCell[]) =>
      ws.addRow(
        vals.map((v, i) => {
          if (v == null) return null;
          if (sh.columns[i]?.kind === "date" && typeof v === "string" && DAY.test(v)) return new Date(`${v}T00:00:00Z`);
          return v;
        }),
      );
    const strong = new Set(sh.bold ?? []);
    sh.rows.forEach((r, ri) => { const row = put(r); if (strong.has(ri)) row.font = { bold: true }; });
    if (sh.total) {
      const tr = put(sh.total);
      tr.font = { bold: true };
      tr.eachCell((c) => (c.border = { top: { style: "thin", color: { argb: "FF1F1E18" } } }));
    }
    sh.columns.forEach((c, i) => {
      const column = ws.getColumn(i + 1);
      const f = FMT[c.kind];
      if (f) column.numFmt = f;
      if (c.kind !== "text") column.alignment = { horizontal: "right" };
      const longest = Math.max(c.label.length, ...sh.rows.slice(0, 500).map((r) => (r[i] == null ? 0 : c.kind === "money" ? String(Math.round(Number(r[i]))).length * 1.4 + 3 : String(r[i]).length)));
      column.width = Math.min(48, Math.max(8, Math.ceil(longest) + 2));
    });
    // judul tidak ikut rata kanan / format angka
    for (let r = 1; r < headIdx; r++) ws.getRow(r).eachCell((c) => (c.alignment = { horizontal: "left" }));
    ws.views = [{ state: "frozen", ySplit: headIdx }];
    if (sh.columns.length) ws.autoFilter = { from: { row: headIdx, column: 1 }, to: { row: headIdx, column: sh.columns.length } };
  });
  return (await wb.xlsx.writeBuffer()) as BlobPart;
}
