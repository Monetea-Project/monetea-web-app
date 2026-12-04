// Invoice transaksi: TAUTAN (https://…) atau BERKAS di vault (<vault>/invoices/<nama>, disimpan sebagai "vault:invoices/<nama>").
// Unggah & buka lewat API lokal (server/api.ts · /api/invoice); berkas ikut backup .zip vault.

const PREFIX = "vault:invoices/";
export const INVOICE_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.gif,application/pdf,image/png,image/jpeg,image/webp,image/gif";
export const INVOICE_MAX = 10_000_000;

export const isInvoiceFile = (v: string | undefined) => !!v && v.startsWith(PREFIX);
/** nama berkas untuk ditampilkan (tanpa cap waktu di depannya) */
export const invoiceFileName = (v: string) => v.slice(PREFIX.length).replace(/^\d{8}-\d{6}-/, "");
/** alamat untuk membuka invoice (berkas → API lokal; tautan → apa adanya bila http/https) */
export function invoiceHref(v: string | undefined): string | null {
  if (!v) return null;
  if (isInvoiceFile(v)) return `/api/invoice?f=${encodeURIComponent(v.slice(PREFIX.length))}`;
  return /^https?:\/\//i.test(v) ? v : null;
}

/** Unggah berkas ke vault → nilai yang disimpan di transaksi ("vault:invoices/<nama>"). */
export async function uploadInvoice(file: File): Promise<string> {
  if (file.size > INVOICE_MAX) throw new Error("tooBig");
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const r = await fetch("/api/invoice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, data: btoa(bin) }) });
  const j = (await r.json()) as { ok: boolean; file?: string; message?: string };
  if (!j.ok || !j.file) throw new Error(j.message || "failed");
  return PREFIX + j.file;
}
