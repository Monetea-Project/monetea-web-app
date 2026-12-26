// Berkas PDF (pdfkit). Dipakai server (server/finance-export.ts) dan versi web (src/web/export.ts).
import PDFDocument from "pdfkit";
import { pruneSheet, showCell } from "./export-cells.ts";
import type { ExportCell, ExportDoc } from "./finance-export.ts";
import { BRAND } from "./brand.ts";

// ── PDF ──
// Gaya laporan akademis formal (A4 tegak, halaman 1 = kepala + Daftar Isi, tiap tab = bab di halaman baru): latar putih, huruf Google Sans (fontsource, WOFF subset latin), tabel bergaya "booktabs"
// (garis atas tebal · garis bawah kepala tipis · garis penutup tebal; tanpa garis tegak / isian warna), keterangan
// "Tabel n" di atas tabel dan "Catatan." di bawahnya. Huruf di luar subset latin (mis. aksara Jepang) diganti "?" —
// klien mengirim label bahasa Inggris untuk PDF bila bahasa situs Jepang.
/** huruf: letak berkas (server) atau isinya (browser) */
export type PdfFonts = Record<"body" | "italic" | "medium" | "bold", string | ArrayBuffer>;
// unicode-range subset latin fontsource; huruf lain → "?"
const LATIN_EXTRA = new Set([0x131, 0x152, 0x153, 0x2bb, 0x2bc, 0x2c6, 0x2da, 0x2dc, 0x304, 0x308, 0x329, 0x20ac, 0x2122, 0x2191, 0x2193, 0x2212, 0x2215]);
const inLatin = (cp: number) => cp <= 0xff || (cp >= 0x2000 && cp <= 0x206f) || LATIN_EXTRA.has(cp);
const safe = (s: string) => Array.from(s.replace(/→/g, "»"), (ch) => (inLatin(ch.codePointAt(0)!) ? ch : "?")).join("");

const INK = "#111111";
const MUTED = "#555555";
const HAIR = "#dddddd";

export function renderPdf(doc: ExportDoc, fonts: PdfFonts): Promise<Uint8Array<ArrayBuffer>[]> {
  return new Promise((resolve, reject) => {
    const M = { top: 72, bottom: 64, left: 60, right: 60 };
    const pdf = new PDFDocument({ size: "A4", layout: "portrait", margins: M, bufferPages: true, font: null as never /* Helvetica bawaan tidak ada di browser; jangan diisi huruf yang juga didaftarkan di bawah, nanti hurufnya diurai ulang di tiap sel */, info: { Title: safe(`${doc.title} · ${doc.period}`), Creator: BRAND } });
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    pdf.on("data", (c: Uint8Array<ArrayBuffer>) => chunks.push(c));
    pdf.on("end", () => resolve(chunks));
    pdf.on("error", reject);
    for (const [k, f] of Object.entries(fonts)) pdf.registerFont(k, f);

    const L = M.left;
    const W = pdf.page.width - L - M.right;
    const bottom = () => pdf.page.height - M.bottom;
    const rule = (w: number, color = INK) => pdf.moveTo(L, pdf.y).lineTo(L + W, pdf.y).lineWidth(w).strokeColor(color).stroke();
    const pageNo = () => pdf.bufferedPageRange().start + pdf.bufferedPageRange().count; // 1-based halaman sekarang
    const newPage = () => { pdf.addPage(); pdf.x = L; pdf.y = M.top; };
    const sheets = doc.sheets.map(pruneSheet);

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
      const cellsOf = (r: ExportCell[]) => sh.columns.map((c, i) => safe(showCell(r[i], c.kind)));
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
        // angka & tanggal selalu satu baris (kolomnya selebar isi terpanjang), jadi hanya teks yang perlu diukur
        return Math.max(pdf.currentLineHeight(true), ...cells.map((s, i) => (s && (isText(i) || bold) ? pdf.heightOfString(s, { width: widths[i] - padX * 2 }) : 0))) + padY * 2;
      };
      const drawRow = (cells: string[], bold: boolean, h = rowHeight(cells, bold)) => {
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
        const h = rowHeight(cells, b);
        const fresh = ensure(h);
        if (ri > 0 && !fresh) rule(0.25, HAIR);
        drawRow(cells, b, h);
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
