import type { ColKind, ExportCell, ExportSheet } from "./finance-export.ts";

// Dipakai pembuat PDF/XLSX (server & web) dan preview ekspor. Tanpa impor "@/…": server dirakit tanpa alias itu.
export const DAY = /^\d{4}-\d{2}-\d{2}$/;
const moneyFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const unitFmt = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
/** Isi sel seperti tercetak di PDF (dan preview ekspor). */
export function showCell(v: ExportCell, kind: ColKind): string {
  if (v == null) return "";
  if (typeof v === "string") {
    if (kind === "date" && DAY.test(v)) return `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
    return v;
  }
  if (kind === "money") return (v < 0 ? "−Rp" : "Rp") + moneyFmt.format(Math.abs(Math.round(v)));
  if (kind === "units") return unitFmt.format(v);
  if (kind === "pct") return `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1).replace(".", ",")}%`;
  if (kind === "share") return `${v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1).replace(".", ",")}%`;
  return moneyFmt.format(v);
}

const isBlank = (v: ExportCell) => v == null || v === "";
/** PDF tegak = ruang sempit: buang kolom yang kosong semua, dan kolom Bulan bila isinya sama semua (periode satu bulan —
 *  bulannya sudah tertulis di kepala dokumen). Label baris Total dipindah ke kolom pertama yang tersisa bila perlu. */
export function pruneSheet(sh: ExportSheet): ExportSheet {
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
