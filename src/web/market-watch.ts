import type { MarketWatch, WatchItem } from "../../server/market-watch.ts";
import type { HistRange, MarketHistory } from "../../server/market-history.ts";

// PANTAU PASAR versi web. Sama dengan server/market-watch.ts, tapi langsung dari browser, jadi hanya sumber yang mengizinkan CORS:
//  · CNBC (yield obligasi) · Frankfurter/ECB (kurs) · CoinGecko (kripto) · gold-api (emas & perak)
//  Yahoo Finance (saham, indeks, minyak) dan bi.go.id (BI-Rate) tidak bisa dibaca dari browser → tidak tampil di web.
// Hanya MEMBACA harga publik; tidak ada data pengguna yang dikirim. Tiap sumber berdiri sendiri; gagal → angka terakhir (stale).

type Source = "cnbc" | "fx" | "crypto" | "metal";
const TTL: Record<Source, number> = { cnbc: 5 * 60_000, fx: 60 * 60_000, crypto: 2 * 60_000, metal: 5 * 60_000 };
const KEY = "monetea-market-watch";
type Store = { items?: Partial<Record<Source, WatchItem[]>>; at?: Partial<Record<Source, number>> };
const load = (): Store => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Store; } catch { return {}; } };
const save = (s: Store) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* cadangan saja */ } };

const get = async (url: string): Promise<unknown> => {
  const r = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
const r2 = (n: number) => Math.round(n * 100) / 100;
const OZ_GRAM = 31.1034768;
const thin = (xs: number[], n = 48) => {
  if (xs.length <= n) return xs;
  const out: number[] = [];
  for (let i = 0; i < n - 1; i++) out.push(xs[Math.floor((i * (xs.length - 1)) / (n - 1))]);
  out.push(xs.at(-1)!);
  return out;
};

// ── CNBC: yield obligasi ──
const BONDS = [
  { sym: "ID10Y-ID", group: "id", name: "SBN 10 tahun", sub: "Yield obligasi pemerintah RI" },
  { sym: "ID15Y-ID", group: "id", name: "SBN 15 tahun", sub: "Yield obligasi pemerintah RI" },
  { sym: "US2Y", group: "world", name: "US Treasury 2 tahun", sub: "Amerika Serikat" },
  { sym: "US10Y", group: "world", name: "US Treasury 10 tahun", sub: "Amerika Serikat" },
  { sym: "JP10Y", group: "world", name: "JGB 10 tahun", sub: "Jepang" },
];
type CnbcResp = { FormattedQuoteResult?: { FormattedQuote?: { symbol?: string; last?: string; previous_day_closing?: string; last_time?: string; coupon?: string; maturity_date?: string }[] } };
const num = (s: string | undefined) => {
  if (!s) return undefined;
  if (s === "UNCH") return 0;
  const n = Number(s.replace(/[%,+]/g, ""));
  return Number.isFinite(n) ? n : undefined;
};
async function fetchCnbc(): Promise<WatchItem[]> {
  const url = `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(BONDS.map((b) => b.sym).join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json`;
  const r = (await get(url)) as CnbcResp;
  const q = new Map((r.FormattedQuoteResult?.FormattedQuote ?? []).map((x) => [x.symbol ?? "", x]));
  const out: WatchItem[] = [];
  for (const b of BONDS) {
    const x = q.get(b.sym);
    const price = num(x?.last);
    if (price === undefined) continue;
    const prev = num(x?.previous_day_closing);
    const delta = prev !== undefined ? r2(price - prev) : undefined;
    const ref = [x?.coupon && `kupon ${x.coupon}`, x?.maturity_date && `jatuh tempo ${x.maturity_date.slice(0, 4)}`].filter(Boolean).join(" · ");
    out.push({
      id: b.sym, cat: "bonds", group: b.group, name: b.name, sub: ref ? `${b.sub} · ${ref}` : b.sub, unit: "pct", price,
      ...(delta !== undefined ? { delta } : {}),
      at: x?.last_time ? new Date(x.last_time).toISOString() : new Date().toISOString(), speed: "delayed",
    });
  }
  const id = out.find((x) => x.id === "ID10Y-ID"), us = out.find((x) => x.id === "US10Y");
  if (id && us) {
    out.push({
      id: "SPREAD-ID-US", cat: "bonds", group: "spread", name: "Selisih SBN 10Y − US 10Y", sub: "Dihitung dari dua yield di atas", unit: "pct",
      price: r2(id.price - us.price),
      ...(id.delta !== undefined && us.delta !== undefined ? { delta: r2(id.delta - us.delta) } : {}),
      at: id.at, speed: "delayed",
    });
  }
  if (!out.length) throw new Error("CNBC kosong");
  return out;
}

// ── Frankfurter: kurs ──
const FX: [string, string][] = [
  ["USD", "Dolar AS"], ["SGD", "Dolar Singapura"], ["EUR", "Euro"], ["JPY", "Yen Jepang"], ["CNY", "Yuan Tiongkok"],
  ["AUD", "Dolar Australia"], ["MYR", "Ringgit Malaysia"], ["GBP", "Pound Inggris"], ["HKD", "Dolar Hong Kong"],
];
async function fetchFx(): Promise<WatchItem[]> {
  const since = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
  const raw = (await get(`https://api.frankfurter.dev/v1/${since}..?base=IDR&symbols=${FX.map(([c]) => c).join(",")}`)) as { rates?: Record<string, Record<string, number>> };
  const rates = raw.rates ?? {};
  const days = Object.keys(rates).sort();
  if (!days.length) throw new Error("kurs kosong");
  const out: WatchItem[] = [];
  for (const [c, n] of FX) {
    const series = days.map((d) => (rates[d]?.[c] ? 1 / rates[d][c] : undefined)).filter((v): v is number => v !== undefined);
    const p = series.at(-1), q = series.at(-2);
    if (!p) continue;
    out.push({
      id: `FX-${c}`, cat: "money", group: "fx", name: `${c} → IDR`, sub: n, unit: "idr", price: r2(p),
      ...(q ? { change: r2(((p - q) / q) * 100) } : {}),
      ...(series.length > 1 ? { spark: series.map(r2) } : {}),
      at: days.at(-1)!, speed: "daily",
    });
  }
  return out;
}

// ── CoinGecko: kripto ──
const COINS: [string, string][] = [["bitcoin", "Bitcoin"], ["ethereum", "Ethereum"], ["solana", "Solana"], ["binancecoin", "BNB"], ["ripple", "XRP"], ["tether", "Tether (stablecoin)"]];
type Coin = { id: string; symbol: string; current_price?: number; price_change_percentage_24h?: number; last_updated?: string; sparkline_in_7d?: { price?: number[] } };
async function fetchCrypto(): Promise<WatchItem[]> {
  const r = (await get(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=idr&ids=${COINS.map(([id]) => id).join(",")}&sparkline=true&price_change_percentage=24h`)) as Coin[];
  const by = new Map(r.map((c) => [c.id, c]));
  const out: WatchItem[] = [];
  for (const [id, n] of COINS) {
    const c = by.get(id);
    if (!c?.current_price) continue;
    const sp = c.sparkline_in_7d?.price ?? [];
    out.push({
      id: `CG-${id}`, cat: "crypto", group: id === "tether" ? "stable" : "coin", name: c.symbol.toUpperCase(), sub: n, unit: "idr",
      price: c.current_price < 100 ? r2(c.current_price) : Math.round(c.current_price),
      ...(typeof c.price_change_percentage_24h === "number" ? { change: r2(c.price_change_percentage_24h) } : {}),
      ...(sp.length > 1 ? { spark: thin(sp) } : {}),
      at: c.last_updated ?? new Date().toISOString(), speed: "live",
    });
  }
  if (!out.length) throw new Error("kripto kosong");
  return out;
}

// ── gold-api: emas & perak (dunia, USD/oz) + per gram dalam Rupiah (× kurs USD dari Frankfurter) ──
async function fetchMetal(): Promise<WatchItem[]> {
  const [xau, xag, fx] = await Promise.all([
    get("https://api.gold-api.com/price/XAU"),
    get("https://api.gold-api.com/price/XAG"),
    get("https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR") as Promise<{ rates?: { IDR?: number } }>,
  ]);
  const usdIdr = fx.rates?.IDR;
  const spot = (v: unknown) => {
    const o = v as { price?: number; updatedAt?: string };
    if (typeof o.price !== "number" || !(o.price > 0)) throw new Error("harga logam kosong");
    return { usd: o.price, at: o.updatedAt ?? new Date().toISOString() };
  };
  const g = spot(xau), s = spot(xag);
  const out: WatchItem[] = [];
  if (usdIdr) {
    out.push({ id: "PG-gold", cat: "commodity", group: "metal", name: "Emas", sub: "Rupiah per gram (spot dunia)", unit: "idr", price: Math.round((g.usd * usdIdr) / OZ_GRAM), at: g.at, speed: "live" });
    out.push({ id: "PG-silver", cat: "commodity", group: "metal", name: "Perak", sub: "Rupiah per gram (spot dunia)", unit: "idr", price: Math.round((s.usd * usdIdr) / OZ_GRAM), at: s.at, speed: "live" });
  }
  out.push({ id: "GC=F", cat: "commodity", group: "world", name: "Emas dunia", sub: "USD / troy ounce", unit: "usd", price: r2(g.usd), at: g.at, speed: "live" });
  out.push({ id: "SI=F", cat: "commodity", group: "world", name: "Perak dunia", sub: "USD / troy ounce", unit: "usd", price: r2(s.usd), at: s.at, speed: "live" });
  return out;
}

// ── cache (localStorage) ──
let inflight: Promise<MarketWatch | { ok: false; message: string }> | null = null;
async function refresh(force: boolean): Promise<MarketWatch | { ok: false; message: string }> {
  const st = load();
  const items = { ...(st.items ?? {}) };
  const at = { ...(st.at ?? {}) };
  const stale = new Set<Source>();
  const fns: Record<Source, () => Promise<WatchItem[]>> = { cnbc: fetchCnbc, fx: fetchFx, crypto: fetchCrypto, metal: fetchMetal };
  const todo = (Object.keys(fns) as Source[]).filter((s) => force || !at[s] || Date.now() - (at[s] ?? 0) >= TTL[s]);
  await Promise.all(todo.map(async (s) => {
    try { items[s] = await fns[s](); at[s] = Date.now(); } catch { stale.add(s); }
  }));
  if (todo.length) save({ items, at });
  const all = (Object.keys(items) as Source[]).flatMap((s) => (items[s] ?? []).map((x) => (stale.has(s) ? { ...x, stale: true } : x)));
  return all.length ? { ok: true, fetchedAt: new Date().toISOString(), items: all } : { ok: false, message: "semua sumber harga tidak terjangkau" };
}
/** Data Pantau Pasar untuk /api/market/watch (versi web). */
export function getMarketWatch(force = false): Promise<MarketWatch | { ok: false; message: string }> {
  if (inflight) return inflight;
  inflight = refresh(force).finally(() => { inflight = null; });
  return inflight;
}

// ── RIWAYAT ──
type Pt = [number, number];
const DAYS: Record<HistRange, number> = { "1m": 31, "3m": 92, "6m": 183, "12m": 366, "3y": 3 * 366, "5y": 5 * 366, "10y": 10 * 366 };
async function cnbcChart(sym: string, range: HistRange): Promise<Pt[]> {
  const r = (await get(`https://ts-api.cnbc.com/harmony/app/charts/${DAYS[range] > 400 ? "10Y" : "6M"}.json?symbol=${encodeURIComponent(sym)}`)) as { barData?: { priceBars?: { close?: string; tradeTimeinMills?: number }[] } };
  return (r.barData?.priceBars ?? []).flatMap((b): Pt[] => {
    const v = Number(b.close);
    return b.tradeTimeinMills && Number.isFinite(v) ? [[b.tradeTimeinMills, v]] : [];
  });
}
async function fxHist(code: string, range: HistRange): Promise<Pt[]> {
  const since = new Date(Date.now() - DAYS[range] * 86400_000).toISOString().slice(0, 10);
  const r = (await get(`https://api.frankfurter.dev/v1/${since}..?base=${code}&symbols=IDR`)) as { rates?: Record<string, { IDR?: number }> };
  return Object.entries(r.rates ?? {}).flatMap(([d, x]): Pt[] => (x.IDR ? [[Date.parse(`${d}T00:00:00Z`), x.IDR]] : [])).sort((a, b) => a[0] - b[0]);
}
async function coinHist(id: string, range: HistRange): Promise<Pt[]> {
  const r = (await get(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=idr&days=${Math.min(DAYS[range], 365)}`)) as { prices?: [number, number][] };
  return r.prices ?? [];
}
const hcache = new Map<string, { at: number; points: Pt[] }>();
/** Riwayat harga untuk /api/market/history (versi web). Instrumen tanpa sumber CORS → gagal (grafik menampilkan "tidak tersedia"). */
export async function getMarketHistory(id: string, range: string): Promise<MarketHistory> {
  if (!(range in DAYS)) return { ok: false, message: "rentang tidak dikenal" };
  const rg = range as HistRange;
  const key = `${id}|${rg}`;
  const hit = hcache.get(key);
  if (hit && Date.now() - hit.at < 15 * 60_000) return { ok: true, id, range: rg, points: hit.points };
  try {
    let raw: Pt[];
    if (BONDS.some((b) => b.sym === id)) raw = await cnbcChart(id, rg);
    else if (id === "SPREAD-ID-US") {
      const [a, b] = await Promise.all([cnbcChart("ID10Y-ID", rg), cnbcChart("US10Y", rg)]);
      let j = 0;
      raw = b.length ? a.map(([t, v]): Pt => { while (j + 1 < b.length && b[j + 1][0] <= t) j++; return [t, v - b[j][1]]; }) : [];
    } else if (FX.some(([c]) => `FX-${c}` === id)) raw = await fxHist(id.slice(3), rg);
    else if (COINS.some(([c]) => `CG-${c}` === id)) raw = await coinHist(id.slice(3), rg);
    else return { ok: false, message: "riwayat tidak tersedia di versi web" };
    const from = Date.now() - DAYS[rg] * 86400_000;
    const points = raw.filter(([t, v]) => t >= from && Number.isFinite(v)).map(([t, v]): Pt => [t, Math.abs(v) < 1000 ? Math.round(v * 10_000) / 10_000 : r2(v)]);
    hcache.set(key, { at: Date.now(), points });
    return { ok: true, id, range: rg, points };
  } catch (e) {
    if (hit) return { ok: true, id, range: rg, points: hit.points };
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
