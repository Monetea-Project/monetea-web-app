// Isian "Upload Invoice" di form transaksi: ketik/tempel TAUTAN, atau pilih BERKAS (PDF/gambar) → disimpan di vault.
import { LineIcon } from "@/components/LineIcon";
import { useRef, useState } from "react";
import { INVOICE_ACCEPT, invoiceFileName, invoiceHref, isInvoiceFile, uploadInvoice } from "@/lib/invoice";
import type { DICT, Lang } from "@/lib/i18n";

export function InvoiceField({ id, value, onChange, className, t }: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  /** kelas kotak isian (sama dengan isian lain di form) */
  className: string;
  t: (typeof DICT)[Lang];
}) {
  const pick = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const choose = async (f: File | undefined) => {
    if (!f) return;
    setErr("");
    setBusy(true);
    try { onChange(await uploadInvoice(f)); }
    catch (e) { setErr(e instanceof Error && e.message === "tooBig" ? t["fin.inv.tooBig"] : e instanceof Error && e.message !== "failed" ? e.message : t["fin.inv.failed"]); }
    finally { setBusy(false); if (pick.current) pick.current.value = ""; }
  };
  const file = isInvoiceFile(value);
  const href = invoiceHref(value);
  return (
    <div>
      <div className="flex gap-1.5">
        {file ? (
          // berkas terpilih: nama (klik = buka) + × untuk melepas
          <div className={`${className} flex min-w-0 items-center gap-1.5`}>
            <LineIcon name="clip" />
            <a id={id} href={href ?? undefined} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-link hover:underline" title={t["fin.inv.open"]}>{invoiceFileName(value)}</a>
            <button type="button" aria-label={t["fin.inv.remove"]} title={t["fin.inv.remove"]} className="shrink-0 text-umber hover:text-red-800" onClick={() => onChange("")}>×</button>
          </div>
        ) : (
          <input id={id} type="url" placeholder="https://…" className={`${className} min-w-0`} maxLength={500} value={value} onChange={(e) => { setErr(""); onChange(e.target.value); }} />
        )}
        <button
          type="button"
          disabled={busy}
          title={t["fin.inv.fileHint"]}
          onClick={() => pick.current?.click()}
          className="rounded-lg shrink-0 whitespace-nowrap border border-fog px-2 text-xs text-umber hover:bg-hover hover:text-ink disabled:opacity-60"
        >
          {busy ? t["fin.inv.uploading"] : file ? t["fin.inv.replace"] : t["fin.inv.file"]}
        </button>
        <input ref={pick} type="file" accept={INVOICE_ACCEPT} className="hidden" onChange={(e) => void choose(e.target.files?.[0])} />
      </div>
      {err && <p role="alert" className="mt-0.5 text-xs text-red-800">{err}</p>}
    </div>
  );
}
