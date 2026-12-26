import { useState } from "react";
import { pruneSheet, showCell } from "@/lib/export-cells";
import { toCsvFile, toMarkdownFile, type ExportDoc, type ExportFormat, type ExportSheet } from "@/lib/finance-export";

/** Baris yang ditampilkan per tabel; berkasnya tetap berisi semuanya. */
const MAX_ROWS = 60, MAX_LINES = 300;

/** Preview berkas ekspor: PDF = lembar kertas, XLSX = lembar kerja, CSV/MD = isi teksnya. */
export function ExportPreview({ doc, mdTitle, format, id }: { doc: ExportDoc; mdTitle: string; format: ExportFormat; id: boolean }) {
  if (format === "pdf") return <Paper doc={doc} id={id} />;
  if (format === "xlsx") return <Workbook doc={doc} id={id} />;
  const lines = (format === "csv" ? toCsvFile(doc.sheets) : toMarkdownFile(doc.sheets, { ...doc, title: mdTitle })).trim().split(/\r?\n/);
  return (
    <div className="h-full overflow-auto overscroll-contain p-4 md:p-6" tabIndex={0}>
      <pre className="w-max min-w-full rounded-lg border border-fog bg-paper p-4 font-mono text-xs leading-relaxed text-ink">{lines.slice(0, MAX_LINES).join("\n")}</pre>
      <More n={lines.length - MAX_LINES} id={id} />
    </div>
  );
}

const More = ({ n, id }: { n: number; id: boolean }) => (n > 0 ? <p className="py-2 text-xs opacity-70">{id ? `… ${n.toLocaleString("id-ID")} baris lagi ada di berkasnya` : `… ${n.toLocaleString("en-GB")} more rows in the file`}</p> : null);

/** Kertas selalu putih seperti hasil cetaknya, apa pun tema aplikasinya. Ukuran hurufnya mengikuti lebar kertas. */
function Paper({ doc, id }: { doc: ExportDoc; id: boolean }) {
  const sheets = doc.sheets.map(pruneSheet).map((sh, i) => ({ sh, no: i + 1 }));
  const chapters: { section?: string; tables: typeof sheets }[] = [];
  for (const x of sheets) {
    if (chapters.length && chapters.at(-1)!.section === x.sh.section) chapters.at(-1)!.tables.push(x);
    else chapters.push({ section: x.sh.section, tables: [x] });
  }
  const page = "mx-auto aspect-[210/297] h-auto w-full max-w-[794px] bg-white px-[7.5cqw] py-[8cqw] text-[#111] shadow-md [content-visibility:auto] [contain-intrinsic-size:auto_1123px]"; // halaman di luar layar tidak ikut digambar
  return (
    <div className="h-full overflow-y-auto overscroll-contain p-4 md:p-8" tabIndex={0}>
      <div className="@container mx-auto max-w-[794px] space-y-6">
        <div className={page} style={{ fontSize: "1.35cqw" }}>
          <p className="mt-[5cqw] text-center text-[2.77cqw] font-bold leading-tight">{doc.title}</p>
          <p className="mt-[1cqw] text-center text-[1.38cqw]">{doc.labels.period}: {doc.period}</p>
          <p className="text-center text-[1.13cqw] italic text-[#555]">{doc.labels.generated}: {doc.generated}</p>
          <hr className="my-[4cqw] border-[#111]" />
          <p className="mb-[1.5cqw] text-[1.64cqw] font-bold">{doc.labels.toc}</p>
          {chapters.map((c, i) => (
            <div key={i} className="mb-[1cqw] leading-loose">
              {c.section && <p className="font-bold">{i + 1}&ensp;{c.section}</p>}
              {c.tables.map(({ sh, no }) => <p key={no} className="pl-[2.8cqw] text-[1.2cqw]">{doc.labels.table} {no}&ensp;{sh.title}</p>)}
            </div>
          ))}
        </div>
        {chapters.map((c, i) => (
          <div key={i} className={page} style={{ fontSize: "1.2cqw" }}>
            {c.section && <p className="mb-[2.5cqw] border-b border-[#555] pb-[0.8cqw] text-[1.9cqw] font-bold">{i + 1}&ensp;{c.section}</p>}
            {c.tables.map(({ sh, no }) => (
              <div key={no} className="mb-[4cqw]">
                <p className="font-bold">{doc.labels.table} {no}</p>
                <p className="mb-[0.8cqw] text-[1.38cqw] italic">{sh.title}</p>
                <Table sh={sh} />
                <More n={sh.rows.length - MAX_ROWS} id={id} />
                {sh.subtitle && <p className="mt-[0.8cqw] text-[0.95cqw] text-[#555]"><i>{doc.labels.note}.</i> {sh.subtitle}</p>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const right = (sh: ExportSheet, i: number) => (sh.columns[i].kind === "text" || sh.columns[i].kind === "date" ? "text-left" : "whitespace-nowrap text-right");

function Table({ sh }: { sh: ExportSheet }) {
  const strong = new Set(sh.bold ?? []);
  const cell = "px-[0.45cqw] py-[0.4cqw] align-top";
  return (
    <table className="w-full border-y-2 border-[#111] text-[1cqw] leading-snug">
      <thead><tr className="border-b border-[#111]">{sh.columns.map((c, i) => <th key={i} className={`${cell} ${right(sh, i)} font-bold`}>{c.label}</th>)}</tr></thead>
      <tbody>
        {sh.rows.slice(0, MAX_ROWS).map((r, ri) => <tr key={ri} className={`border-b border-[#ddd] ${strong.has(ri) ? "font-bold" : ""}`}>{sh.columns.map((c, i) => <td key={i} className={`${cell} ${right(sh, i)}`}>{showCell(r[i], c.kind)}</td>)}</tr>)}
        {!sh.rows.length && <tr><td className={cell}>—</td></tr>}
        {sh.total && <tr className="border-t border-[#111] font-bold">{sh.columns.map((c, i) => <td key={i} className={`${cell} ${right(sh, i)}`}>{showCell(sh.total![i], c.kind)}</td>)}</tr>}
      </tbody>
    </table>
  );
}

function Workbook({ doc, id }: { doc: ExportDoc; id: boolean }) {
  const [at, setAt] = useState(0);
  const now = Math.min(at, doc.sheets.length - 1), sh = doc.sheets[now];
  if (!sh) return null;
  const cols = sh.columns.length;
  const strong = new Set(sh.bold ?? []);
  const rows = [
    { cells: null, text: sh.title, cls: "text-base font-bold" },
    { cells: null, text: `${doc.labels.period}: ${doc.period} · ${doc.labels.generated}: ${doc.generated}`, cls: "italic text-umber" },
    ...(sh.subtitle ? [{ cells: null, text: sh.subtitle, cls: "italic text-umber" }] : []),
    { cells: null, text: "", cls: "" },
    { cells: sh.columns.map((c) => c.label), cls: "bg-hover font-bold" },
    ...sh.rows.slice(0, MAX_ROWS).map((r, i) => ({ cells: sh.columns.map((c, k) => showCell(r[k], c.kind)), cls: strong.has(i) ? "font-bold" : "" })),
    ...(sh.total && sh.rows.length <= MAX_ROWS ? [{ cells: sh.columns.map((c, k) => showCell(sh.total![k], c.kind)), cls: "font-bold" }] : []),
  ];
  const edge = "border border-fog px-2 py-1", side = `${edge} bg-hover text-center font-normal text-umber`;
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain" tabIndex={0}>
        <table className="border-collapse bg-paper text-xs text-ink">
          <thead><tr><th className={side} />{sh.columns.map((_, i) => <th key={i} className={side}>{i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(39 + i)}`}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={r.cls}>
                <th className={side}>{i + 1}</th>
                {r.cells ? r.cells.map((c, k) => <td key={k} className={`${edge} max-w-72 ${right(sh, k)}`}>{c}</td>) : <td colSpan={cols} className={edge}>{"text" in r && r.text ? r.text : "\u00a0"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-3"><More n={sh.rows.length - MAX_ROWS} id={id} /></div>
      </div>
      {/* tab lembar kerja, seperti di Excel */}
      <div className="flex shrink-0 gap-1 overflow-x-auto border-t border-fog bg-paper px-2 py-1.5" role="group" aria-label={id ? "Lembar kerja" : "Worksheets"}>
        {doc.sheets.map((x, i) => <button key={i} type="button" aria-pressed={i === now} onClick={() => setAt(i)} className={`shrink-0 rounded px-3 py-1.5 text-xs ${i === now ? "bg-hover font-medium text-ink" : "text-umber hover:text-ink"}`}>{x.name}</button>)}
      </div>
    </div>
  );
}
