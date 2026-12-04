// Ekspor keuangan → berkas XLSX (exceljs) / PDF (pdfkit). Dipanggil dari admin-api.ts (POST /api/admin/finance/export),
// HANYA dev server. Isi lembar disusun klien (src/lib/finance-export.ts); di sini divalidasi lalu dicetak.
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { createRequire } from "node:module";
import type { ColKind, ExportCell, ExportCol, ExportDoc, ExportSheet } from "../src/lib/finance-export.ts";
import { BRAND } from "../src/lib/brand.ts";

const KINDS: ColKind[] = ["text", "money", "number", "pct", "share", "date"];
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

// ── XLSX ──
const MONEY_FMT = '"Rp"#,##0;[Red]-"Rp"#,##0';
const FMT: Record<ColKind, string | undefined> = { text: undefined, money: MONEY_FMT, number: "#,##0.##", pct: "0.0%", share: "0.0%", date: "dd/mm/yyyy" };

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
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ── PDF ──
// Gaya laporan akademis formal (A4 tegak, halaman 1 = kepala + Daftar Isi, tiap tab = bab di halaman baru): latar putih, huruf Google Sans (fontsource, WOFF subset latin), tabel bergaya "booktabs"
// (garis atas tebal · garis bawah kepala tipis · garis penutup tebal; tanpa garis tegak / isian warna), keterangan
// "Tabel n" di atas tabel dan "Catatan." di bawahnya. Huruf di luar subset latin (mis. aksara Jepang) diganti "?" —
// klien mengirim label bahasa Inggris untuk PDF bila bahasa situs Jepang.
const require = createRequire(import.meta.url);
const gs = (w: string) => require.resolve(`@fontsource/google-sans/files/google-sans-latin-${w}.woff`);
const FONTS = { body: gs("400-normal"), italic: gs("400-italic"), medium: gs("500-normal"), bold: gs("700-normal") };
// unicode-range subset latin fontsource; huruf lain → "?"
const LATIN_EXTRA = new Set([0x131, 0x152, 0x153, 0x2bb, 0x2bc, 0x2c6, 0x2da, 0x2dc, 0x304, 0x308, 0x329, 0x20ac, 0x2122, 0x2191, 0x2193, 0x2212, 0x2215]);
const inLatin = (cp: number) => cp <= 0xff || (cp >= 0x2000 && cp <= 0x206f) || LATIN_EXTRA.has(cp);
const safe = (s: string) => Array.from(s.replace(/→/g, "»"), (ch) => (inLatin(ch.codePointAt(0)!) ? ch : "?")).join("");

const INK = "#111111";
const MUTED = "#555555";
const HAIR = "#dddddd";

const moneyFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
function show(v: ExportCell, kind: ColKind): string {
  if (v == null) return "";
  if (typeof v === "string") {
    if (kind === "date" && DAY.test(v)) return `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
    return v;
  }
  if (kind === "money") return (v < 0 ? "−Rp" : "Rp") + moneyFmt.format(Math.abs(Math.round(v)));
  if (kind === "pct") return `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1).replace(".", ",")}%`;
  if (kind === "share") return `${v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1).replace(".", ",")}%`;
  return moneyFmt.format(v);
}

const isBlank = (v: ExportCell) => v == null || v === "";
/** PDF tegak = ruang sempit: buang kolom yang kosong semua, dan kolom Bulan bila isinya sama semua (periode satu bulan —
 *  bulannya sudah tertulis di kepala dokumen). Label baris Total dipindah ke kolom pertama yang tersisa bila perlu. */
function prune(sh: ExportSheet): ExportSheet {
  if (!sh.rows.length) return sh;
  const keep = sh.columns.map((c, i) => {
    if (c.month && new Set(sh.rows.map((r) => r[i])).size === 1) return false;
    return i === 0 || ![...sh.rows.map((r) => r[i]), ...(sh.total ? [sh.total[i]] : [])].every(isBlank);
  });
  if (!keep.some(Boolean)) return sh;
  let total = sh.total;
  if (total && !keep[0] && typeof total[0] === "string") {
    const j = keep.findIndex((k, i) => k && isBlank(total![i]) && sh.columns[i].kind === "text");
    if (j >= 0) total = total.map((v, i) => (i === j ? total![0] : v));
  }
  const pick = <T,>(a: T[]) => a.filter((_, i) => keep[i]);
  return { ...sh, columns: pick(sh.columns), rows: sh.rows.map(pick), total: total && pick(total) };
}

export function renderPdf(doc: ExportDoc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const M = { top: 72, bottom: 64, left: 60, right: 60 };
    const pdf = new PDFDocument({ size: "A4", layout: "portrait", margins: M, bufferPages: true, info: { Title: safe(`${doc.title} · ${doc.period}`), Creator: BRAND } });
    const chunks: Buffer[] = [];
    pdf.on("data", (c: Buffer) => chunks.push(c));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
    for (const [k, f] of Object.entries(FONTS)) pdf.registerFont(k, f);

    const L = M.left;
    const W = pdf.page.width - L - M.right;
    const bottom = () => pdf.page.height - M.bottom;
    const rule = (w: number, color = INK) => pdf.moveTo(L, pdf.y).lineTo(L + W, pdf.y).lineWidth(w).strokeColor(color).stroke();
    const pageNo = () => pdf.bufferedPageRange().start + pdf.bufferedPageRange().count; // 1-based halaman sekarang
    const newPage = () => { pdf.addPage(); pdf.x = L; pdf.y = M.top; };
    const sheets = doc.sheets.map(prune);

    // ── halaman 1: kepala dokumen + Daftar Isi (diisi setelah nomor halaman tiap tabel diketahui)
    pdf.font("medium").fontSize(8).fillColor(MUTED).text(BRAND.toUpperCase(), L, M.top + 40, { width: W, align: "center", characterSpacing: 2 });
    pdf.moveDown(1);
    pdf.font("bold").fontSize(22).fillColor(INK).text(safe(doc.title), L, pdf.y, { width: W, align: "center" });
    pdf.moveDown(0.4);
    pdf.font("body").fontSize(11).fillColor(INK).text(safe(`${doc.labels.period}: ${doc.period}`), L, pdf.y, { width: W, align: "center" });
    pdf.moveDown(0.2);
    pdf.font("italic").fontSize(9).fillColor(MUTED).text(safe(`${doc.labels.generated}: ${doc.generated}`), L, pdf.y, { width: W, align: "center" });
    pdf.y += 18;
    rule(0.75);
    pdf.y += 34;
    pdf.font("bold").fontSize(13).fillColor(INK).text(safe(doc.labels.toc), L, pdf.y, { width: W });
    pdf.y += 10;
    const tocY = pdf.y;

    // ── isi: tiap bab (tab) mulai di halaman baru, tabel bernomor urut
    type TocEntry = { level: 0 | 1; label: string; page: number };
    const toc: TocEntry[] = [];
    let chapter = 0;
    let lastSection: string | undefined = "\u0000";
    sheets.forEach((sh, si) => {
      const n = sh.columns.length;
      if (sh.section !== lastSection || si === 0) {
        newPage();
        if (sh.section) {
          chapter++;
          toc.push({ level: 0, label: `${chapter}   ${sh.section}`, page: pageNo() });
          pdf.font("bold").fontSize(15).fillColor(INK).text(safe(`${chapter}   ${sh.section}`), L, pdf.y, { width: W });
          pdf.y += 6;
          rule(0.4, MUTED);
          pdf.y += 18;
        }
        lastSection = sh.section;
      } else if (pdf.y > bottom() - 120) newPage();

      const caption = (cont: boolean) => {
        pdf.font("bold").fontSize(9.5).fillColor(INK).text(safe(`${doc.labels.table} ${si + 1}${cont ? ` (${doc.labels.cont})` : ""}`), L, pdf.y, { width: W });
        pdf.moveDown(0.2);
        pdf.font("italic").fontSize(11).fillColor(INK).text(safe(sh.title), L, pdf.y, { width: W });
        pdf.moveDown(0.6);
      };
      toc.push({ level: 1, label: `${doc.labels.table} ${si + 1}   ${sh.title}`, page: pageNo() });
      caption(false);
      if (!n) { pdf.y += 24; return; }

      // LEBAR KOLOM (diukur pada BASE pt; lebar teks sebanding ukuran huruf):
      // · angka/tanggal = selebar isi terpanjang → tidak pernah dipatahkan;
      // · teks = minimal selebar KATA terpanjang (judul & isi), idealnya selebar isi (dibatasi 170 pt);
      // · terlalu lebar → huruf diperkecil (min 5,5 pt); sisa ruang dibagikan ke kolom teks.
      const BASE = 8;
      const padX = 3.5;
      const padY = 3;
      const cellsOf = (r: ExportCell[]) => sh.columns.map((c, i) => safe(show(r[i], c.kind)));
      const sample = [...sh.rows.slice(0, 400), ...(sh.total ? [sh.total] : [])].map(cellsOf);
      const measure = (fontName: string, s: string) => pdf.font(fontName).fontSize(BASE).widthOfString(s);
      const longestWord = (fontName: string, s: string) => Math.max(0, ...s.split(/\s+/).map((w) => measure(fontName, w)));
      const isText = (i: number) => sh.columns[i].kind === "text";
      const minW: number[] = [];
      const idealW: number[] = [];
      sh.columns.forEach((c, i) => {
        const headWord = longestWord("bold", safe(c.label));
        const widest = Math.max(0, ...sample.map((r) => measure("bold", r[i]))); // tebal = aman untuk baris tebal/Total
        if (isText(i)) {
          minW.push(Math.max(headWord, ...sample.map((r) => longestWord("body", r[i])), 18) + padX * 2);
          idealW.push(Math.max(minW[i], Math.min(170, Math.max(widest, Math.min(90, measure("bold", safe(c.label))))) + padX * 2));
        } else {
          minW.push(Math.max(headWord, widest, 18) + padX * 2);
          idealW.push(minW[i]);
        }
      });
      const sumOf = (a: number[]) => a.reduce((s, w) => s + w, 0);
      const f = Math.max(5.5 / BASE, Math.min(1, W / sumOf(minW)));
      const size = BASE * f;
      const min = minW.map((w) => w * f);
      const ideal = idealW.map((w) => w * f);
      let widths: number[];
      if (sumOf(ideal) <= W) {
        const extra = W - sumOf(ideal);
        const grow = ideal.map((w, i) => (isText(i) ? w : 0));
        const g = sumOf(grow) || sumOf(ideal);
        widths = ideal.map((w, i) => w + extra * ((sumOf(grow) ? grow[i] : w) / g));
      } else {
        const fixed = sumOf(ideal.filter((_, i) => !isText(i)));
        const room = Math.max(0, W - fixed);
        const tMin = sumOf(min.filter((_, i) => isText(i)));
        const tIdeal = sumOf(ideal.filter((_, i) => isText(i)));
        const k = tIdeal > tMin ? Math.max(0, Math.min(1, (room - tMin) / (tIdeal - tMin))) : 0;
        widths = ideal.map((w, i) => (isText(i) ? min[i] + (w - min[i]) * k : w));
        const total = sumOf(widths);
        if (total > W) widths = widths.map((w) => (w / total) * W);
      }
      const xs = widths.reduce<number[]>((a, w, i) => [...a, i ? a[i - 1] + widths[i - 1] : L], []);
      const align = (i: number) => (sh.columns[i].kind === "text" || sh.columns[i].kind === "date" ? "left" : "right");

      const rowHeight = (cells: string[], bold: boolean) => {
        pdf.font(bold ? "bold" : "body").fontSize(size);
        return Math.max(...cells.map((s, i) => pdf.heightOfString(s || " ", { width: widths[i] - padX * 2 }))) + padY * 2;
      };
      const drawRow = (cells: string[], bold: boolean) => {
        const h = rowHeight(cells, bold);
        const y = pdf.y;
        pdf.font(bold ? "bold" : "body").fontSize(size).fillColor(INK);
        cells.forEach((s, i) => pdf.text(s, xs[i] + padX, y + padY, { width: widths[i] - padX * 2, align: align(i), lineBreak: true }));
        pdf.y = y + h;
      };
      const header = () => {
        rule(1.1);
        pdf.y += 1.5;
        drawRow(sh.columns.map((c) => safe(c.label)), true);
        rule(0.5);
        pdf.y += 1;
      };
      // ganti halaman di tengah tabel: tutup dengan garis tebal, lanjut dengan keterangan "(lanjutan)" + kepala tabel
      const ensure = (h: number) => {
        if (pdf.y + h <= bottom()) return false;
        rule(1.1);
        newPage();
        caption(true);
        header();
        return true;
      };
      const strong = new Set(sh.bold ?? []);

      header();
      if (!sh.rows.length) {
        pdf.font("italic").fontSize(size).fillColor(MUTED).text("—", L + padX, pdf.y + padY, { width: W });
        pdf.y += padY;
      }
      sh.rows.forEach((r, ri) => {
        const cells = cellsOf(r);
        const b = strong.has(ri);
        const fresh = ensure(rowHeight(cells, b));
        if (ri > 0 && !fresh) rule(0.25, HAIR);
        drawRow(cells, b);
      });
      if (sh.total) {
        const cells = cellsOf(sh.total);
        ensure(rowHeight(cells, true) + 2);
        pdf.y += 1;
        rule(0.5);
        drawRow(cells, true);
      }
      pdf.y += 1;
      rule(1.1);

      if (sh.subtitle) {
        pdf.y += 6;
        pdf.font("italic").fontSize(7.5).fillColor(MUTED).text(safe(`${doc.labels.note}.`), L, pdf.y, { width: W, continued: true });
        pdf.font("body").text(safe(` ${sh.subtitle}`));
      }
      pdf.x = L;
      pdf.y += 30;
    });

    // ── Daftar Isi di halaman 1: judul … titik-titik … nomor halaman
    pdf.switchToPage(0);
    let y = tocY;
    for (const e of toc) {
      const size = e.level === 0 ? 10.5 : 9.5;
      const x0 = L + (e.level === 0 ? 0 : 22);
      if (e.level === 0 && y > tocY) y += 6;
      pdf.font(e.level === 0 ? "bold" : "body").fontSize(size).fillColor(INK);
      const pn = String(e.page);
      const pw = pdf.widthOfString(pn);
      const label = safe(e.label);
      const lw = Math.min(pdf.widthOfString(label), L + W - pw - 28 - x0);
      pdf.text(label, x0, y, { width: lw + 0.5, height: size * 1.3, lineBreak: false, ellipsis: true });
      pdf.text(pn, L + W - pw, y, { lineBreak: false });
      const dy = y + size * 0.82;
      pdf.save().moveTo(x0 + lw + 6, dy).lineTo(L + W - pw - 6, dy).lineWidth(0.7).dash(0.1, { space: 2.6 }).lineCap("round").strokeColor(MUTED).stroke().restore();
      y += size + 8;
    }

    // ── kepala berjalan (halaman 2 dst.) + kaki halaman
    const range = pdf.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      pdf.switchToPage(range.start + i);
      pdf.page.margins.bottom = 0; // menulis di area margin tanpa memicu halaman baru
      pdf.page.margins.top = 0;
      if (i > 0) {
        const hy = M.top - 30;
        pdf.font("italic").fontSize(7.5).fillColor(MUTED);
        pdf.text(safe(doc.title), L, hy, { width: W / 2, lineBreak: false });
        pdf.text(safe(doc.period), L + W / 2, hy, { width: W / 2, align: "right", lineBreak: false });
        pdf.y = hy + 12;
        rule(0.4, MUTED);
      }
      const fy = pdf.page.height - M.bottom + 18;
      pdf.y = fy;
      rule(0.4, MUTED);
      pdf.font("body").fontSize(7.5).fillColor(MUTED);
      pdf.text(BRAND, L, fy + 6, { width: W / 2, lineBreak: false });
      pdf.text(safe(doc.labels.page.replace("{n}", String(i + 1)).replace("{m}", String(range.count))), L + W / 2, fy + 6, { width: W / 2, align: "right", lineBreak: false });
    }
    pdf.end();
  });
}
