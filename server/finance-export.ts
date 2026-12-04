// Ekspor keuangan → berkas XLSX (exceljs) / PDF (pdfkit). Dipanggil dari admin-api.ts (POST /api/admin/finance/export),
// HANYA dev server. Isi lembar disusun klien (src/lib/finance-export.ts); di sini divalidasi lalu dicetak.
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { createRequire } from "node:module";
import type { ColKind, ExportCell, ExportCol, ExportDoc, ExportSheet } from "../src/lib/finance-export.ts";
import { BRAND } from "../src/lib/brand.ts";

const KINDS: ColKind[] = ["text", "money", "number", "pct", "date"];
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Validasi & rapikan dokumen dari klien (batas ukuran supaya tidak bisa membebani server). */
export function cleanDoc(raw: unknown): ExportDoc {
  const r = (raw ?? {}) as Record<string, unknown>;
  const sheetsRaw = Array.isArray(r.sheets) ? r.sheets.slice(0, 20) : [];
  const sheets: ExportSheet[] = sheetsRaw.map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    const columns: ExportCol[] = (Array.isArray(o.columns) ? o.columns.slice(0, 30) : []).map((c) => {
      const cc = (c ?? {}) as Record<string, unknown>;
      return { label: str(cc.label, 120), kind: KINDS.includes(cc.kind as ColKind) ? (cc.kind as ColKind) : "text" };
    });
    const cell = (v: unknown): ExportCell => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" ? v.slice(0, 500) : null);
    const row = (v: unknown) => (Array.isArray(v) ? columns.map((_, i) => cell(v[i])) : columns.map(() => null));
    return {
      name: str(o.name, 120) || "Sheet",
      title: str(o.title, 200),
      subtitle: str(o.subtitle, 600) || undefined,
      columns,
      rows: (Array.isArray(o.rows) ? o.rows.slice(0, 50_000) : []).map(row),
      total: Array.isArray(o.total) ? row(o.total) : undefined,
    };
  });
  const l = (r.labels ?? {}) as Record<string, unknown>;
  return {
    title: str(r.title, 200),
    period: str(r.period, 200),
    generated: str(r.generated, 100),
    sheets,
    labels: { generated: str(l.generated, 60), period: str(l.period, 60), page: str(l.page, 60) || "{n} / {m}" },
  };
}

// ── XLSX ──
const MONEY_FMT = '"Rp"#,##0;[Red]-"Rp"#,##0';
const FMT: Record<ColKind, string | undefined> = { text: undefined, money: MONEY_FMT, number: "#,##0.##", pct: "0.0%", date: "dd/mm/yyyy" };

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

export async function renderXlsx(doc: ExportDoc): Promise<Buffer> {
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
    for (const r of sh.rows) put(r);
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
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ── PDF ──
// Huruf situs (fontsource, WOFF subset latin): Old Standard TT = isi, Playfair Display = judul. Huruf di luar subset itu
// (mis. aksara Jepang) diganti "?" — klien mengirim label bahasa Inggris untuk PDF bila bahasa situs Jepang.
const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) => require.resolve(`@fontsource/${pkg}/files/${file}`);
const FONTS = {
  body: font("old-standard-tt", "old-standard-tt-latin-400-normal.woff"),
  bold: font("old-standard-tt", "old-standard-tt-latin-700-normal.woff"),
  head: font("playfair-display", "playfair-display-latin-700-normal.woff"),
};
// unicode-range subset latin fontsource; huruf lain → "?"
const LATIN_EXTRA = new Set([0x131, 0x152, 0x153, 0x2bb, 0x2bc, 0x2c6, 0x2da, 0x2dc, 0x304, 0x308, 0x329, 0x20ac, 0x2122, 0x2191, 0x2193, 0x2212, 0x2215]);
const inLatin = (cp: number) => cp <= 0xff || (cp >= 0x2000 && cp <= 0x206f) || LATIN_EXTRA.has(cp);
const safe = (s: string) => Array.from(s.replace(/→/g, "»"), (ch) => (inLatin(ch.codePointAt(0)!) ? ch : "?")).join("");

const INK = "#1f1e18";
const UMBER = "#544b3d";
const FOG = "#d6cab2";
const RED = "#991b1b";

const moneyFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
function show(v: ExportCell, kind: ColKind): string {
  if (v == null) return "";
  if (typeof v === "string") {
    if (kind === "date" && DAY.test(v)) return `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
    return v;
  }
  if (kind === "money") return (v < 0 ? "−Rp" : "Rp") + moneyFmt.format(Math.abs(Math.round(v)));
  if (kind === "pct") return `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1).replace(".", ",")}%`;
  return moneyFmt.format(v);
}

export function renderPdf(doc: ExportDoc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size: "A4", layout: "landscape", margins: { top: 40, bottom: 40, left: 36, right: 36 }, bufferPages: true, info: { Title: safe(`${doc.title} · ${doc.period}`), Creator: BRAND } });
    const chunks: Buffer[] = [];
    pdf.on("data", (c: Buffer) => chunks.push(c));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
    pdf.registerFont("body", FONTS.body);
    pdf.registerFont("bold", FONTS.bold);
    pdf.registerFont("head", FONTS.head);

    const L = pdf.page.margins.left;
    const W = pdf.page.width - L - pdf.page.margins.right;
    const bottom = () => pdf.page.height - pdf.page.margins.bottom - 14;

    // kepala dokumen
    pdf.font("head").fontSize(20).fillColor(INK).text(safe(doc.title), L, pdf.page.margins.top, { width: W, align: "center" });
    pdf.font("body").fontSize(9).fillColor(UMBER).text(safe(`${doc.labels.period}: ${doc.period} · ${doc.labels.generated}: ${doc.generated}`), { width: W, align: "center" });
    const ry = pdf.y + 4;
    pdf.moveTo(L, ry).lineTo(L + W, ry).lineWidth(1.2).strokeColor(INK).stroke();
    pdf.moveTo(L, ry + 2.5).lineTo(L + W, ry + 2.5).lineWidth(0.4).stroke();
    pdf.y = ry + 14;

    for (const sh of doc.sheets) {
      if (pdf.y > bottom() - 80) pdf.addPage();
      pdf.font("head").fontSize(13).fillColor(INK).text(safe(sh.title), L, pdf.y, { width: W });
      if (sh.subtitle) pdf.font("body").fontSize(7.5).fillColor(UMBER).text(safe(sh.subtitle), { width: W });
      pdf.moveDown(0.4);
      const n = sh.columns.length;
      if (!n) continue;

      // LEBAR KOLOM (diukur pada 7,5 pt; lebar teks sebanding ukuran huruf):
      // · angka/tanggal = selebar isi terpanjang → tidak pernah dipatahkan;
      // · teks = minimal selebar KATA terpanjang (judul & isi), idealnya selebar isi (dibatasi 170 pt);
      // · terlalu lebar → huruf diperkecil (min 6 pt); sisa ruang dibagikan ke kolom teks.
      const BASE = 7.5;
      const pad = 3;
      const cellsOf = (r: ExportCell[]) => sh.columns.map((c, i) => safe(show(r[i], c.kind)));
      const sample = [...sh.rows.slice(0, 400), ...(sh.total ? [sh.total] : [])].map(cellsOf);
      const measure = (fontName: string, s: string) => pdf.font(fontName).fontSize(BASE).widthOfString(s);
      const longestWord = (fontName: string, s: string) => Math.max(0, ...s.split(/\s+/).map((w) => measure(fontName, w)));
      const isText = (i: number) => sh.columns[i].kind === "text";
      const minW: number[] = [];
      const idealW: number[] = [];
      sh.columns.forEach((c, i) => {
        const headWord = longestWord("bold", safe(c.label));
        const widest = Math.max(0, ...sample.map((r) => measure("bold", r[i]))); // tebal = aman untuk baris Total
        if (isText(i)) {
          minW.push(Math.max(headWord, ...sample.map((r) => longestWord("body", r[i])), 18) + pad * 2);
          idealW.push(Math.max(minW[i], Math.min(170, Math.max(widest, Math.min(90, measure("bold", safe(c.label))))) + pad * 2));
        } else {
          minW.push(Math.max(headWord, widest, 18) + pad * 2);
          idealW.push(minW[i]);
        }
      });
      const sumOf = (a: number[]) => a.reduce((s, w) => s + w, 0);
      const f = Math.max(6 / BASE, Math.min(1, W / sumOf(minW)));
      const size = BASE * f;
      const min = minW.map((w) => w * f);
      const ideal = idealW.map((w) => w * f);
      let widths: number[];
      if (sumOf(ideal) <= W) {
        // semua muat: sisa ruang ke kolom teks (atau ke semua kolom bila tak ada kolom teks)
        const extra = W - sumOf(ideal);
        const grow = ideal.map((w, i) => (isText(i) ? w : 0));
        const g = sumOf(grow) || sumOf(ideal);
        widths = ideal.map((w, i) => w + extra * ((sumOf(grow) ? grow[i] : w) / g));
      } else {
        // kolom teks menyusut dari ideal menuju minimumnya
        const fixed = sumOf(ideal.filter((_, i) => !isText(i)));
        const room = Math.max(0, W - fixed);
        const tMin = sumOf(min.filter((_, i) => isText(i)));
        const tIdeal = sumOf(ideal.filter((_, i) => isText(i)));
        const k = tIdeal > tMin ? Math.max(0, Math.min(1, (room - tMin) / (tIdeal - tMin))) : 0;
        widths = ideal.map((w, i) => (isText(i) ? min[i] + (w - min[i]) * k : w));
        const total = sumOf(widths);
        if (total > W) widths = widths.map((w) => (w / total) * W); // jalan terakhir: skala rata
      }
      const xs = widths.reduce<number[]>((a, w, i) => [...a, i ? a[i - 1] + widths[i - 1] : L], []);

      const rowHeight = (cells: string[], bold: boolean) => {
        pdf.font(bold ? "bold" : "body").fontSize(size);
        return Math.max(...cells.map((s, i) => pdf.heightOfString(s || " ", { width: widths[i] - pad * 2 }))) + pad * 1.4;
      };
      const drawRow = (cells: string[], opt: { bold?: boolean; fill?: string; color?: (i: number) => string; align?: (i: number) => "left" | "right" }) => {
        const h = rowHeight(cells, !!opt.bold);
        const y = pdf.y;
        if (opt.fill) pdf.rect(L, y, W, h).fillColor(opt.fill).fill();
        pdf.font(opt.bold ? "bold" : "body").fontSize(size);
        cells.forEach((s, i) => pdf.fillColor(opt.color?.(i) ?? INK).text(s, xs[i] + pad, y + pad * 0.7, { width: widths[i] - pad * 2, align: opt.align?.(i) ?? "left", lineBreak: true }));
        pdf.y = y + h;
        return h;
      };
      const align = (i: number) => (sh.columns[i].kind === "text" || sh.columns[i].kind === "date" ? "left" : "right");
      const header = () => {
        drawRow(sh.columns.map((c) => safe(c.label)), { bold: true, fill: FOG, align });
        pdf.moveTo(L, pdf.y).lineTo(L + W, pdf.y).lineWidth(0.6).strokeColor(INK).stroke();
      };
      const tone = (r: ExportCell[]) => (i: number) => (typeof r[i] === "number" && (r[i] as number) < 0 && sh.columns[i].kind !== "number" ? RED : INK);

      header();
      if (!sh.rows.length) {
        pdf.font("body").fontSize(size).fillColor(UMBER).text("—", L + pad, pdf.y + 3, { width: W });
        pdf.moveDown(0.5);
      }
      for (const r of sh.rows) {
        const cells = cellsOf(r);
        if (pdf.y + rowHeight(cells, false) > bottom()) {
          pdf.addPage();
          pdf.y = pdf.page.margins.top;
          header();
        }
        drawRow(cells, { align, color: tone(r) });
        pdf.moveTo(L, pdf.y).lineTo(L + W, pdf.y).lineWidth(0.25).strokeColor(FOG).stroke();
      }
      if (sh.total) {
        const cells = cellsOf(sh.total);
        if (pdf.y + rowHeight(cells, true) > bottom()) {
          pdf.addPage();
          pdf.y = pdf.page.margins.top;
          header();
        }
        pdf.moveTo(L, pdf.y).lineTo(L + W, pdf.y).lineWidth(0.8).strokeColor(INK).stroke();
        drawRow(cells, { bold: true, align, color: tone(sh.total) });
      }
      pdf.x = L;
      pdf.moveDown(1.4);
    }

    // nomor halaman
    const range = pdf.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      pdf.switchToPage(range.start + i);
      const y = pdf.page.height - pdf.page.margins.bottom + 12;
      pdf.page.margins.bottom = 0; // menulis di area margin tanpa memicu halaman baru
      pdf.font("body").fontSize(7.5).fillColor(UMBER);
      pdf.text(safe(`${BRAND} · ${doc.title}`), L, y, { width: W / 2, lineBreak: false });
      pdf.text(safe(doc.labels.page.replace("{n}", String(i + 1)).replace("{m}", String(range.count))), L + W / 2, y, { width: W / 2, align: "right", lineBreak: false });
    }
    pdf.end();
  });
}
