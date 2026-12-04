import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BRAND } from "../src/lib/brand.ts";
import { getMarket } from "./market.ts";
import { configDir } from "./vault.ts";

// PANTAU PASAR (tab Investasi → Pantau Pasar). Hanya MEMBACA harga publik — tidak ada data pengguna yang dikirim.
// Lima kategori: Saham · Obligasi · Pasar Uang · Komoditas · Kripto. Sumber gratis tanpa kunci API:
//  · Yahoo Finance spark (maks. 20 simbol/permintaan): indeks IDX & dunia, saham IDX, ETF, minyak   [TIDAK resmi · tertunda ±10–15 mnt]
//  · CNBC quote: yield SBN 10/15 thn, US Treasury 2/10 thn, Jepang 10 thn                         [TIDAK resmi · tertunda]
//  · Frankfurter (ECB): kurs valas → Rupiah                                                       [resmi · harian]
//  · CoinGecko markets: kripto + sparkline 7 hari                                                  [resmi · real-time]
//  · emas & perak per gram + BI-Rate: dipinjam dari getMarket() (server/market.ts, cache sendiri)
// TIAP SUMBER BERDIRI SENDIRI: gagal → angka terakhir yang tersimpan (ditandai stale), sumber lain tetap.

export type WatchCat = "stocks" | "bonds" | "money" | "commodity" | "crypto";
/** live = real-time · delayed = tertunda (bursa) · daily = harian · monthly = berubah per rapat/bulan */
export type WatchSpeed = "live" | "delayed" | "daily" | "monthly";
/** cara menampilkan harga: idr = Rupiah · pts = poin indeks · usd = dolar AS · pct = persen (yield/suku bunga) */
export type WatchUnit = "idr" | "pts" | "usd" | "pct";
export type WatchItem = {
  id: string;
  cat: WatchCat;
  /** kunci kelompok di dalam kategori (lihat WATCH_GROUPS di klien) */
  group: string;
  name: string;
  /** keterangan singkat (nama perusahaan, satuan) */
  sub?: string;
  price: number;
  unit: WatchUnit;
  /** perubahan % (harga) */
  change?: number;
  /** perubahan absolut dalam poin persen (yield/suku bunga) */
  delta?: number;
  spark?: number[];
  at: string;
  speed: WatchSpeed;
  stale?: boolean;
};
export type MarketWatch = { ok: true; fetchedAt: string; items: WatchItem[] };

type Source = "yahoo" | "cnbc" | "fx" | "crypto" | "base";
const TTL: Record<Source, number> = { yahoo: 5 * 60_000, cnbc: 5 * 60_000, fx: 60 * 60_000, crypto: 2 * 60_000, base: 5 * 60_000 };
const UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36 ${BRAND}`;

export async function get(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { Accept: "application/json", "User-Agent": UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}
/** perkecil deret sparkline jadi ≤ n titik (ambil merata, titik terakhir selalu ikut) */
const thin = (xs: number[], n = 48) => {
  if (xs.length <= n) return xs;
  const out: number[] = [];
  for (let i = 0; i < n - 1; i++) out.push(xs[Math.floor((i * (xs.length - 1)) / (n - 1))]);
  out.push(xs.at(-1)!);
  return out;
};
export const r2 = (n: number) => Math.round(n * 100) / 100;

// ── YAHOO: simbol → kategori & kelompok ──
type YDef = { sym: string; cat: WatchCat; group: string; name: string; sub?: string; unit: WatchUnit };
export const Y: YDef[] = [
  { sym: "^JKSE", cat: "stocks", group: "idx", name: "IHSG", sub: "IDX Composite", unit: "pts" },
  { sym: "^JKLQ45", cat: "stocks", group: "idx", name: "LQ45", sub: "45 saham paling likuid", unit: "pts" },
  { sym: "^JKII", cat: "stocks", group: "idx", name: "JII", sub: "Jakarta Islamic Index", unit: "pts" },
  { sym: "^GSPC", cat: "stocks", group: "world", name: "S&P 500", sub: "Amerika Serikat", unit: "pts" },
  { sym: "^IXIC", cat: "stocks", group: "world", name: "Nasdaq", sub: "Amerika Serikat", unit: "pts" },
  { sym: "^N225", cat: "stocks", group: "world", name: "Nikkei 225", sub: "Jepang", unit: "pts" },
  { sym: "^HSI", cat: "stocks", group: "world", name: "Hang Seng", sub: "Hong Kong", unit: "pts" },
  { sym: "^STI", cat: "stocks", group: "world", name: "STI", sub: "Singapura", unit: "pts" },
  ...(
    [
      ["BBCA", "Bank Central Asia"], ["BBRI", "Bank Rakyat Indonesia"], ["BMRI", "Bank Mandiri"], ["BBNI", "Bank Negara Indonesia"],
      ["TLKM", "Telkom Indonesia"], ["ASII", "Astra International"], ["AMMN", "Amman Mineral"], ["ICBP", "Indofood CBP"],
      ["INDF", "Indofood Sukses Makmur"], ["UNVR", "Unilever Indonesia"], ["KLBF", "Kalbe Farma"], ["ANTM", "Aneka Tambang"],
      ["ADRO", "Alamtri Resources"], ["BRPT", "Barito Pacific"], ["GOTO", "GoTo Gojek Tokopedia"],
    ] as const
  ).map(([k, n]): YDef => ({ sym: `${k}.JK`, cat: "stocks", group: "blue", name: k, sub: n, unit: "idr" })),
  { sym: "R-LQ45X.JK", cat: "stocks", group: "etf", name: "R-LQ45X", sub: "Premier ETF LQ-45", unit: "idr" },
  { sym: "CL=F", cat: "commodity", group: "energy", name: "Minyak WTI", sub: "USD / barel", unit: "usd" },
  { sym: "BZ=F", cat: "commodity", group: "energy", name: "Minyak Brent", sub: "USD / barel", unit: "usd" },
  { sym: "GC=F", cat: "commodity", group: "world", name: "Emas dunia", sub: "USD / troy ounce", unit: "usd" },
  { sym: "SI=F", cat: "commodity", group: "world", name: "Perak dunia", sub: "USD / troy ounce", unit: "usd" },
];
type SparkResp = { spark?: { result?: { symbol: string; response?: { meta?: { regularMarketPrice?: number; chartPreviousClose?: number; regularMarketChangePercent?: number; regularMarketTime?: number }; indicators?: { quote?: { close?: (number | null)[] }[] } }[] }[] | null } };

async function fetchYahoo(): Promise<WatchItem[]> {
  const chunks: YDef[][] = [];
  for (let i = 0; i < Y.length; i += 20) chunks.push(Y.slice(i, i + 20));
  const res = await Promise.all(chunks.map((c) => get(`https://query1.finance.yahoo.com/v7/finance/spark?symbols=${c.map((d) => encodeURIComponent(d.sym)).join(",")}&range=1d&interval=5m`) as Promise<SparkResp>));
  const bySym = new Map(res.flatMap((r) => r.spark?.result ?? []).map((r) => [r.symbol, r.response?.[0]]));
  const out: WatchItem[] = [];
  for (const d of Y) {
    const r = bySym.get(d.sym);
    const m = r?.meta;
    if (!m?.regularMarketPrice) continue;
    const closes = (r?.indicators?.quote?.[0]?.close ?? []).filter((v): v is number => typeof v === "number");
    const prev = m.chartPreviousClose;
    const change = typeof m.regularMarketChangePercent === "number" ? m.regularMarketChangePercent : prev ? ((m.regularMarketPrice - prev) / prev) * 100 : undefined;
    out.push({
      id: d.sym, cat: d.cat, group: d.group, name: d.name, sub: d.sub, unit: d.unit,
      price: r2(m.regularMarketPrice),
      ...(change !== undefined ? { change: r2(change) } : {}),
      ...(closes.length > 1 ? { spark: thin(closes) } : {}),
      at: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : new Date().toISOString(),
      speed: "delayed",
    });
  }
  if (!out.length) throw new Error("Yahoo kosong");
  return out;
}

// ── CNBC: yield obligasi ──
export const BONDS: { sym: string; group: string; name: string; sub: string }[] = [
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
    // perubahan = yield terakhir − yield penutupan sebelumnya (field `change` CNBC tidak konsisten antarnegara:
    // untuk SBN dihitung dari harga pembukaan, bukan penutupan kemarin)
    const prev = num(x?.previous_day_closing);
    const delta = prev !== undefined ? r2(price - prev) : undefined;
    // seri acuan: kupon & jatuh tempo → keterangan
    const ref = [x?.coupon && `kupon ${x.coupon}`, x?.maturity_date && `jatuh tempo ${x.maturity_date.slice(0, 4)}`].filter(Boolean).join(" · ");
    out.push({
      id: b.sym, cat: "bonds", group: b.group, name: b.name, sub: ref ? `${b.sub} · ${ref}` : b.sub, unit: "pct", price,
      ...(delta !== undefined ? { delta } : {}),
      at: x?.last_time ? new Date(x.last_time).toISOString() : new Date().toISOString(),
      speed: "delayed",
    });
  }
  // selisih yield SBN 10Y − US 10Y (dihitung; makin lebar = imbal hasil RI makin menarik dibanding AS)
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

// ── FRANKFURTER: kurs ──
export const FX: [string, string][] = [
  ["USD", "Dolar AS"], ["SGD", "Dolar Singapura"], ["EUR", "Euro"], ["JPY", "Yen Jepang"], ["CNY", "Yuan Tiongkok"],
  ["AUD", "Dolar Australia"], ["MYR", "Ringgit Malaysia"], ["GBP", "Pound Inggris"], ["HKD", "Dolar Hong Kong"],
];
async function fetchFx(): Promise<WatchItem[]> {
  const since = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
  const raw = (await get(`https://api.frankfurter.dev/v1/${since}..?base=IDR&symbols=${FX.map(([c]) => c).join(",")}`)) as { rates?: Record<string, Record<string, number>> };
  const rates = raw.rates ?? {};
  const days = Object.keys(rates).sort();
  if (!days.length) throw new Error("kurs kosong");
  const idr = (d: string, c: string) => (rates[d]?.[c] ? 1 / rates[d][c] : undefined);
  const out: WatchItem[] = [];
  for (const [c, n] of FX) {
    const series = days.map((d) => idr(d, c)).filter((v): v is number => v !== undefined);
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

// ── COINGECKO: kripto ──
export const COINS: [string, string][] = [["bitcoin", "Bitcoin"], ["ethereum", "Ethereum"], ["solana", "Solana"], ["binancecoin", "BNB"], ["ripple", "XRP"], ["tether", "Tether (stablecoin)"]];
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

// ── dari widget Pasar: emas & perak per gram (Rupiah), BI-Rate ──
async function fetchBase(force: boolean): Promise<WatchItem[]> {
  const m = await getMarket(force);
  if (!m.ok) throw new Error(m.message);
  const out: WatchItem[] = [];
  const chg = (q: { price: number; prev?: number; change?: number }) => q.change ?? (q.prev ? r2(((q.price - q.prev) / q.prev) * 100) : undefined);
  const stale = (s: string) => !!m.stale?.includes(s as never);
  for (const [k, n] of [["gold", "Emas"], ["silver", "Perak"]] as const) {
    const q = m[k];
    if (!q) continue;
    const c = chg(q);
    out.push({ id: `PG-${k}`, cat: "commodity", group: "metal", name: n, sub: "Rupiah per gram (spot dunia)", unit: "idr", price: q.price, ...(c !== undefined ? { change: c } : {}), at: q.at, speed: "live", ...(stale("metal") ? { stale: true } : {}) });
  }
  if (m.biRate) {
    const b = m.biRate;
    out.push({ id: "BI-RATE", cat: "money", group: "rate", name: "BI-Rate", sub: "Suku bunga acuan Bank Indonesia", unit: "pct", price: b.rate, ...(b.prev !== undefined ? { delta: r2(b.rate - b.prev) } : {}), at: b.date, speed: "monthly", ...(stale("bi") ? { stale: true } : {}) });
  }
  return out;
}

// ── cache: memori + <config>/market-watch.json (tampil saat offline) ──
type Store = { items?: Partial<Record<Source, WatchItem[]>>; at?: Partial<Record<Source, number>> };
const file = () => path.join(configDir(), "market-watch.json");
const load = (): Store => { try { return existsSync(file()) ? (JSON.parse(readFileSync(file(), "utf-8")) as Store) : {}; } catch { return {}; } };
const save = (s: Store) => { try { mkdirSync(path.dirname(file()), { recursive: true }); writeFileSync(file(), JSON.stringify(s)); } catch { /* cadangan saja */ } };

let mem: Store | null = null;
let inflight: Promise<MarketWatch | { ok: false; message: string }> | null = null;

async function refresh(force: boolean): Promise<MarketWatch | { ok: false; message: string }> {
  const st: Store = mem ?? load();
  const items = { ...(st.items ?? {}) };
  const at = { ...(st.at ?? {}) };
  const stale = new Set<Source>();
  const due = (s: Source) => force || !at[s] || Date.now() - (at[s] ?? 0) >= TTL[s];
  const fns: Record<Source, () => Promise<WatchItem[]>> = { yahoo: fetchYahoo, cnbc: fetchCnbc, fx: fetchFx, crypto: fetchCrypto, base: () => fetchBase(force) };
  const todo = (Object.keys(fns) as Source[]).filter(due);
  if (mem && !todo.length) return build(items, stale);
  await Promise.all(todo.map(async (s) => {
    try { items[s] = await fns[s](); at[s] = Date.now(); } catch { stale.add(s); }
  }));
  mem = { items, at };
  save(mem);
  const out = build(items, stale);
  return out.items.length ? out : { ok: false, message: "semua sumber harga tidak terjangkau" };
}
function build(items: Partial<Record<Source, WatchItem[]>>, stale: Set<Source>): MarketWatch {
  const all = (Object.keys(items) as Source[]).flatMap((s) => (items[s] ?? []).map((x) => (stale.has(s) ? { ...x, stale: true } : x)));
  return { ok: true, fetchedAt: new Date().toISOString(), items: all };
}

/** Data Pantau Pasar: tiap sumber diambil ulang bila sudah lewat masa simpannya (atau `force`); sumber gagal → angka terakhir. */
export function getMarketWatch(force = false): Promise<MarketWatch | { ok: false; message: string }> {
  if (inflight) return inflight;
  inflight = refresh(force).finally(() => { inflight = null; });
  return inflight;
}
