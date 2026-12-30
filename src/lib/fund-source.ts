// Sumber daftar & NAB reksadana. Satu-satunya berkas yang mengenal alamat sumbernya: ganti di sini tanpa mengubah data pengguna.
// Sekarang: Reksadana ID (reksadana.risanb.com), diperbarui harian, boleh dibaca langsung dari browser. Yang terkirim hanya
// kode produk; unit, nominal, dan data lain tidak pernah dikirim.
import type { Nav } from "./finance-fund";

const BASE = "https://reksadana.risanb.com";
export const SOURCE_NAME = "Reksadana ID";
const KEY = "monetea-fund-list-v1";
const LIST_TTL = 12 * 3600_000;
const NAV_TTL = 3600_000;

/** sharia: true / false / null = sumber belum tahu (JANGAN dianggap bukan syariah) */
export type Fund = { id: string; name: string; alias: string; manager: string; type: string; sharia: boolean | null; nav: number | null; navDate: string; bibit: boolean };
export type FundList = { at: number; funds: Fund[]; stale?: boolean };

/** `fresh` = tanya ulang ke sumbernya, jangan pakai simpanan browser (sumber mengizinkan simpanan sampai 1 jam) */
const get = async (path: string, fresh = false) => {
  const r = await fetch(BASE + path, { signal: AbortSignal.timeout(20_000), credentials: "omit", referrerPolicy: "no-referrer", ...(fresh ? { cache: "no-cache" as const } : {}) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
};
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Hanya reksadana rupiah yang masih aktif (NAB dolar tidak bisa dikalikan langsung menjadi rupiah). */
export function readFunds(raw: unknown): Fund[] {
  const list = Array.isArray(raw) ? raw : ((raw as { funds?: unknown })?.funds ?? (raw as { data?: unknown })?.data);
  if (!Array.isArray(list)) throw new Error("format");
  return (list as Record<string, unknown>[])
    .filter((f) => f && typeof f.id === "string" && typeof f.name === "string" && f.active === true && f.currency === "IDR" && f.type !== "Benchmark")
    .map((f) => ({
      id: f.id as string, name: f.name as string,
      alias: Array.isArray(f.other_names) ? f.other_names.filter((x) => typeof x === "string").join(" ") : "",
      manager: str(f.manager), type: str(f.type),
      sharia: typeof f.sharia === "boolean" ? f.sharia : null,
      nav: typeof f.nav === "number" && f.nav > 0 ? f.nav : null, navDate: str(f.nav_date),
      bibit: !!(f.sources as { bibit?: unknown[] } | undefined)?.bibit?.length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
}

let list: Promise<FundList> | null = null;
export function fundList(): Promise<FundList> {
  list ??= loadList().catch((e) => { list = null; throw e; });
  return list;
}
async function loadList(): Promise<FundList> {
  let old: FundList | null = null;
  try { old = JSON.parse(localStorage.getItem(KEY) ?? "null") as FundList | null; } catch { /* */ }
  if (!old || !Array.isArray(old.funds) || !old.funds.length) old = null;
  if (old && Date.now() - old.at < LIST_TTL) return old;
  try {
    const funds = readFunds(await (await get("/api/funds.json")).json());
    if (!funds.length) throw new Error("empty");
    const fresh = { at: Date.now(), funds };
    try { localStorage.setItem(KEY, JSON.stringify(fresh)); } catch { /* penyimpanan penuh: tetap dipakai sesi ini */ }
    return fresh;
  } catch (e) {
    if (old) { list = null; return { ...old, stale: true }; }
    throw e;
  }
}

/** CSV "date,nav,source" → riwayat NAB urut naik; baris rusak dilewati. */
export const readNavs = (csv: string): Nav[] =>
  csv.split(/\r?\n/).slice(1).flatMap((l) => {
    const [date, nav] = l.split(",");
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number(nav) > 0 ? [{ date, nav: Number(nav) }] : [];
  });

const navs = new Map<string, { at: number; job: Promise<Nav[]> }>();
export function fundNavs(id: string, force = false): Promise<Nav[]> {
  const hit = navs.get(id);
  if (hit && !force && Date.now() - hit.at < NAV_TTL) return hit.job;
  const job = get(`/csv/nav/${encodeURIComponent(id)}.csv`, force).then((r) => r.text()).then(readNavs);
  navs.set(id, { at: Date.now(), job });
  job.catch(() => navs.delete(id));
  return job;
}
