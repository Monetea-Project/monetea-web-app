import { BONDS, COINS, FX, Y, get, r2 } from "./market-watch.ts";

// RIWAYAT HARGA satu instrumen Pantau Pasar (klik baris → grafik tren). GET /api/market/history?id=…&range=1m|3m|6m|12m|3y|5y|10y
// Rentang = grafik Dasbor + 1 bulan. Sumber per jenis:
//  · Yahoo (saham, indeks, ETF, minyak, emas/perak dunia) — harian ≤ 12 bln, mingguan > 12 bln
//  · CNBC chart (yield obligasi; selisih SBN−US dihitung per tanggal)
//  · Frankfurter/ECB (kurs; sama dengan harga terkini)
//  · Yahoo XXX-USD × USD/IDR (kripto) dan GC=F/SI=F × USD/IDR ÷ 31,1035 (emas/perak per gram)
//  · BI-Rate: belum ada sumber riwayat → points kosong

export type HistRange = "1m" | "3m" | "6m" | "12m" | "3y" | "5y" | "10y";
export const HIST_RANGES: HistRange[] = ["1m", "3m", "6m", "12m", "3y", "5y", "10y"];
export type MarketHistory = { ok: true; id: string; range: HistRange; points: [number, number][] } | { ok: false; message: string };

const DAYS: Record<HistRange, number> = { "1m": 31, "3m": 92, "6m": 183, "12m": 366, "3y": 3 * 366, "5y": 5 * 366, "10y": 10 * 366 };
const TROY_OZ = 31.1035;
type Pt = [number, number];

async function yahoo(sym: string, range: HistRange): Promise<Pt[]> {
  const p2 = Math.floor(Date.now() / 1000), p1 = p2 - DAYS[range] * 86400;
  const iv = DAYS[range] > 400 ? "1wk" : "1d";
  const r = (await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=${p1}&period2=${p2}&interval=${iv}`)) as {
    chart?: { result?: { timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] };
  };
  const res = r.chart?.result?.[0];
  const ts = res?.timestamp ?? [], cl = res?.indicators?.quote?.[0]?.close ?? [];
  return ts.flatMap((t, i): Pt[] => (typeof cl[i] === "number" ? [[t * 1000, cl[i] as number]] : []));
}

async function cnbc(sym: string, range: HistRange): Promise<Pt[]> {
  // "6M" CNBC = harian ±3 tahun, "10Y" = mingguan ±15 tahun → ambil yang cukup, lalu potong
  const r = (await get(`https://ts-api.cnbc.com/harmony/app/charts/${DAYS[range] > 400 ? "10Y" : "6M"}.json?symbol=${encodeURIComponent(sym)}`)) as {
    barData?: { priceBars?: { close?: string; tradeTimeinMills?: number }[] };
  };
  return (r.barData?.priceBars ?? []).flatMap((b): Pt[] => {
    const v = Number(b.close);
    return b.tradeTimeinMills && Number.isFinite(v) ? [[b.tradeTimeinMills, v]] : [];
  });
}

async function fx(code: string, range: HistRange): Promise<Pt[]> {
  const since = new Date(Date.now() - DAYS[range] * 86400_000).toISOString().slice(0, 10);
  const r = (await get(`https://api.frankfurter.dev/v1/${since}..?base=${code}&symbols=IDR`)) as { rates?: Record<string, { IDR?: number }> };
  return Object.entries(r.rates ?? {})
    .flatMap(([d, x]): Pt[] => (x.IDR ? [[Date.parse(`${d}T00:00:00Z`), x.IDR]] : []))
    .sort((a, b) => a[0] - b[0]);
}

/** nilai b yang berlaku pada waktu t: titik terakhir yang ≤ t (atau titik pertama) */
function at(b: Pt[], t: number, j: { i: number }) {
  while (j.i + 1 < b.length && b[j.i + 1][0] <= t) j.i++;
  return b[j.i][1];
}
/** a × b × k (kurs/konversi per tanggal) */
function times(a: Pt[], b: Pt[], k = 1): Pt[] {
  if (!b.length) return [];
  const j = { i: 0 };
  return a.map(([t, v]): Pt => [t, v * at(b, t, j) * k]);
}
/** a − b per tanggal */
function minus(a: Pt[], b: Pt[]): Pt[] {
  if (!b.length) return [];
  const j = { i: 0 };
  return a.map(([t, v]): Pt => [t, v - at(b, t, j)]);
}

async function load(id: string, range: HistRange): Promise<Pt[] | null> {
  if (Y.some((d) => d.sym === id)) return yahoo(id, range);
  if (BONDS.some((b) => b.sym === id)) return cnbc(id, range);
  if (id === "SPREAD-ID-US") {
    const [a, b] = await Promise.all([cnbc("ID10Y-ID", range), cnbc("US10Y", range)]);
    return minus(a, b);
  }
  if (id.startsWith("FX-") && FX.some(([c]) => `FX-${c}` === id)) return fx(id.slice(3), range);
  if (id === "PG-gold" || id === "PG-silver") {
    const [m, usd] = await Promise.all([yahoo(id === "PG-gold" ? "GC=F" : "SI=F", range), yahoo("IDR=X", range)]);
    return times(m, usd, 1 / TROY_OZ);
  }
  const coin = COINS.find(([c]) => `CG-${c}` === id);
  if (coin) {
    const sym = ({ bitcoin: "BTC", ethereum: "ETH", solana: "SOL", binancecoin: "BNB", ripple: "XRP", tether: "USDT" } as Record<string, string>)[coin[0]];
    const [c, usd] = await Promise.all([yahoo(`${sym}-USD`, range), yahoo("IDR=X", range)]);
    return times(c, usd);
  }
  if (id === "BI-RATE") return [];
  return null;
}

// cache memori 15 menit per id+rentang
const cache = new Map<string, { at: number; points: Pt[] }>();
const TTL = 15 * 60_000;

export async function getMarketHistory(id: string, range: string): Promise<MarketHistory> {
  if (!HIST_RANGES.includes(range as HistRange)) return { ok: false, message: "rentang tidak dikenal" };
  const rg = range as HistRange;
  const key = `${id}|${rg}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return { ok: true, id, range: rg, points: hit.points };
  try {
    const raw = await load(id, rg);
    if (raw === null) return { ok: false, message: "instrumen tidak dikenal" };
    const from = Date.now() - DAYS[rg] * 86400_000;
    const points = raw.filter(([t, v]) => t >= from && Number.isFinite(v)).map(([t, v]): Pt => [t, Math.abs(v) < 1000 ? Math.round(v * 10_000) / 10_000 : r2(v)]);
    cache.set(key, { at: Date.now(), points });
    return { ok: true, id, range: rg, points };
  } catch (e) {
    if (hit) return { ok: true, id, range: rg, points: hit.points };
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
