import type { Market, Quote } from "../../server/market.ts";

// WIDGET PASAR versi web. Sama dengan server/market.ts, tapi langsung dari browser, jadi hanya sumber yang mengizinkan CORS:
//  · kurs USD/SGD/EUR → Rupiah (Frankfurter) · emas & perak (gold-api.com) · BTC & ETH (CoinGecko)
//  IHSG (Yahoo) dan BI-Rate (bi.go.id) tidak bisa dibaca dari browser → tidak tampil di versi web.
// Tiap bagian berdiri sendiri; sumber gagal → angka terakhir (ditandai stale). Simpanan: localStorage (5 menit).
const FX = ["USD", "SGD", "EUR"] as const;
const OZ_GRAM = 31.1034768;
const TTL = 5 * 60_000;
const KEY = "monetea-market";
type Section = "fx" | "metal" | "crypto";
type Store = { last?: Market; at?: Partial<Record<Section, number>>; days?: Record<string, { gold: number; silver: number }> };

const load = (): Store => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Store; } catch { return {}; } };
const save = (s: Store) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* cadangan saja */ } };
const get = async (url: string): Promise<unknown> => {
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
const todayWib = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const round2 = (n: number) => Math.round(n * 100) / 100;

async function fetchFx(): Promise<NonNullable<Market["fx"]>> {
  const since = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
  const raw = (await get(`https://api.frankfurter.dev/v1/${since}..?base=IDR&symbols=${FX.join(",")}`)) as { rates?: Record<string, Record<string, number>> };
  const rates = raw.rates ?? {};
  const days = Object.keys(rates).sort();
  const last = days.at(-1), prev = days.at(-2);
  if (!last) throw new Error("kurs kosong");
  const idr = (d: string | undefined, c: string) => (d && rates[d]?.[c] ? 1 / rates[d][c] : undefined);
  return Object.fromEntries(FX.map((c) => {
    const p = idr(last, c);
    if (!p) throw new Error(`kurs ${c} kosong`);
    const q = idr(prev, c);
    return [c, { price: round2(p), ...(q ? { prev: round2(q) } : {}), at: last }];
  })) as NonNullable<Market["fx"]>;
}
async function fetchMetals(usdIdr: number, store: Store) {
  const [xau, xag] = await Promise.all([get("https://api.gold-api.com/price/XAU"), get("https://api.gold-api.com/price/XAG")]);
  const spot = (v: unknown) => {
    const o = v as { price?: number; updatedAt?: string };
    if (typeof o.price !== "number" || !(o.price > 0)) throw new Error("harga logam kosong");
    return { perGram: Math.round((o.price * usdIdr) / OZ_GRAM), at: o.updatedAt ?? new Date().toISOString() };
  };
  const g = spot(xau), s = spot(xag);
  const days = { ...(store.days ?? {}) };
  const today = todayWib();
  days[today] = { gold: g.perGram, silver: s.perGram };
  const before = Object.keys(days).filter((d) => d < today).sort().at(-1);
  for (const d of Object.keys(days).sort().slice(0, -30)) delete days[d];
  store.days = days;
  return {
    gold: { price: g.perGram, ...(before ? { prev: days[before]?.gold } : {}), at: g.at } as Quote,
    silver: { price: s.perGram, ...(before ? { prev: days[before]?.silver } : {}), at: s.at } as Quote,
  };
}
async function fetchCrypto(): Promise<NonNullable<Market["crypto"]>> {
  const r = (await get("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=idr&include_24hr_change=true&include_last_updated_at=true")) as Record<string, { idr?: number; idr_24h_change?: number; last_updated_at?: number }>;
  const q = (id: string): Quote => {
    const o = r[id];
    if (!o?.idr) throw new Error(`kripto ${id} kosong`);
    return { price: Math.round(o.idr), ...(typeof o.idr_24h_change === "number" ? { change: o.idr_24h_change } : {}), at: o.last_updated_at ? new Date(o.last_updated_at * 1000).toISOString() : new Date().toISOString() };
  };
  return { BTC: q("bitcoin"), ETH: q("ethereum") };
}

let inflight: Promise<Market | { ok: false; message: string }> | null = null;
async function refresh(force: boolean): Promise<Market | { ok: false; message: string }> {
  const store = load();
  const base: Market = store.last ?? { ok: true, fetchedAt: new Date(0).toISOString() };
  const at = { ...(store.at ?? {}) };
  const due = (s: Section) => force || !at[s] || Date.now() - (at[s] ?? 0) >= TTL;
  if (store.last && !(["fx", "metal", "crypto"] as Section[]).some(due)) return store.last;
  const next: Market = { ...base, ok: true, fetchedAt: new Date().toISOString(), stale: [] };
  const stale = new Set<Section>();
  const run = async <T,>(s: Section, fn: () => Promise<T>, apply: (v: T) => void) => {
    if (!due(s)) return;
    try { apply(await fn()); at[s] = Date.now(); } catch { stale.add(s); }
  };
  await Promise.all([run("fx", fetchFx, (v) => { next.fx = v; }), run("crypto", fetchCrypto, (v) => { next.crypto = v; })]);
  const usd = next.fx?.USD.price;
  if (usd) await run("metal", () => fetchMetals(usd, store), (v) => { next.gold = v.gold; next.silver = v.silver; });
  else stale.add("metal");
  next.stale = [...stale].filter((s) => (s === "fx" ? next.fx : s === "metal" ? next.gold : next.crypto));
  if (!next.stale.length) delete next.stale;
  if (!next.fx && !next.gold && !next.crypto) return { ok: false, message: "semua sumber harga tidak terjangkau" };
  save({ ...store, last: next, at });
  return next;
}

/** Data pasar untuk /api/market (versi web). */
export function getMarket(force = false): Promise<Market | { ok: false; message: string }> {
  if (inflight) return inflight;
  inflight = refresh(force).finally(() => { inflight = null; });
  return inflight;
}
