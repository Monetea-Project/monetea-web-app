// Pemanggil API keuangan (server/api.ts). Nama `adminApi` dipertahankan supaya FinancePage tidak perlu diubah.
export type ActionResult = { ok: boolean; message: string };

const BASE = "/api";

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API gagal (${res.status}).`);
  return (await res.json()) as T;
}

async function action<T extends ActionResult>(path: string, method: string, body?: unknown): Promise<T> {
  try {
    return await call<T>(path, method, body ?? {});
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) } as T;
  }
}

export const adminApi = {
  getFinance: () => call<{ transactions?: unknown[]; balances?: unknown[]; budget?: unknown[]; spelling?: unknown[]; dues?: unknown[]; goals?: unknown[]; rev?: string }>("/finance"),
  saveFinance: (data: unknown) => action<ActionResult & { rev?: string; stale?: boolean }>("/finance", "PUT", data),
  /** Ekspor → berkas XLSX/PDF dibuat server (server/finance-export.ts). */
  exportFinance: async (format: "xlsx" | "pdf", doc: unknown): Promise<Blob> => {
    const res = await fetch(BASE + "/finance/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ format, doc }) });
    if (!res.ok || res.headers.get("Content-Type")?.includes("json")) { // kegagalan juga dijawab 200 + pesan
      const msg = await res.json().then((j: { message?: string }) => j.message).catch(() => undefined);
      throw new Error(msg ?? `API gagal (${res.status}).`);
    }
    return res.blob();
  },
};
