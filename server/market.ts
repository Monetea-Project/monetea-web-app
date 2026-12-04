import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import https from "node:https";
import path from "node:path";
import { BRAND } from "../src/lib/brand.ts";
import { configDir } from "./vault.ts";

// WIDGET PASAR (sidebar). Hanya MEMBACA harga publik — tidak ada data pengguna yang dikirim. Sumber gratis tanpa kunci API:
//  · kurs USD/SGD/EUR → IDR: Frankfurter (kurs harian Bank Sentral Eropa, hari kerja)        [resmi]
//  · emas (XAU) & perak (XAG): gold-api.com, spot USD/troy ounce real-time → Rupiah per gram [resmi]
//  · kripto BTC & ETH: CoinGecko (IDR + perubahan 24 jam)                                     [resmi]
//  · IHSG (^JKSE): Yahoo Finance chart                                                        [TIDAK resmi — bisa berubah]
//  · BI-Rate: tabel di halaman Bank Indonesia                                                 [TIDAK resmi — bisa berubah]
// TIAP BAGIAN BERDIRI SENDIRI: satu sumber gagal → bagian itu memakai angka terakhir (ditandai `stale`), bagian lain tetap.
// Simpanan: memori (kurs/logam/kripto/IHSG 5 menit, BI-Rate 6 jam) + <config>/market.json (offline + dasar naik/turun logam).
const FX = ["USD", "SGD", "EUR"] as const;
const OZ_GRAM = 31.1034768;
const TTL = 5 * 60_000;
const TTL_BI = 6 * 3600_000;

export type Quote = { price: number; prev?: number; at: string; change?: number };
export type BiRate = { rate: number; prev?: number; date: string };
type Section = "fx" | "metal" | "crypto" | "ihsg" | "bi";
export type Market = {
  ok: true;
  fetchedAt: string;
  fx?: Record<(typeof FX)[number], Quote>;
  gold?: Quote;
  silver?: Quote;
  crypto?: { BTC: Quote; ETH: Quote };
  ihsg?: Quote;
  biRate?: BiRate;
  /** bagian yang sumbernya tidak terjangkau → angka terakhir yang tersimpan */
  stale?: Section[];
};
type Store = { last?: Market; at?: Partial<Record<Section, number>>; days?: Record<string, { gold: number; silver: number }> };

const file = () => path.join(configDir(), "market.json");
const load = (): Store => { try { return existsSync(file()) ? (JSON.parse(readFileSync(file(), "utf-8")) as Store) : {}; } catch { return {}; } };
const save = (s: Store) => { try { mkdirSync(path.dirname(file()), { recursive: true }); writeFileSync(file(), JSON.stringify(s)); } catch { /* cadangan saja */ } };
const UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36 ${BRAND}`;

async function get(url: string, kind: "json" | "text" = "json"): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { Accept: kind === "json" ? "application/json" : "text/html", "User-Agent": UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return kind === "json" ? r.json() : r.text();
}
/** Halaman HTML lewat TLS 1.2 — situs bi.go.id memutus koneksi TLS 1.3 dari Node (ECONNRESET), tapi menerima TLS 1.2. */
function getTextTls12(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": UA, Accept: "text/html", "Accept-Language": "id-ID,id;q=0.9" }, maxVersion: "TLSv1.2", timeout: 15_000 }, (res) => {
      if ((res.statusCode ?? 0) >= 400) { res.resume(); reject(new Error(`${res.statusCode} ${url}`)); return; }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => { size += c.length; if (size > 5_000_000) { req.destroy(new Error("terlalu besar")); return; } chunks.push(c); });
      res.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}
/** tanggal hari ini di WIB (YYYY-MM-DD) */
const todayWib = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const round2 = (n: number) => Math.round(n * 100) / 100;

// ── tiap sumber ──
async function fetchFx(): Promise<NonNullable<Market["fx"]>> {
  const since = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
  const raw = (await get(`https://api.frankfurter.dev/v1/${since}..?base=IDR&symbols=${FX.join(",")}`)) as { rates?: Record<string, Record<string, number>> };
  const rates = raw.rates ?? {};
  const days = Object.keys(rates).sort();
  const last = days.at(-1), prev = days.at(-2);
  if (!last) throw new Error("kurs kosong");
  // base IDR → 1 IDR = r mata uang; harga 1 unit mata uang dalam Rupiah = 1 / r
  const idr = (d: string | undefined, c: string) => (d && rates[d]?.[c] ? 1 / rates[d][c] : undefined);
  return Object.fromEntries(
    FX.map((c) => {
      const p = idr(last, c);
      if (!p) throw new Error(`kurs ${c} kosong`);
      const q = idr(prev, c);
      return [c, { price: round2(p), ...(q ? { prev: round2(q) } : {}), at: last }];
    }),
  ) as NonNullable<Market["fx"]>;
}
async function fetchMetals(usdIdr: number, store: Store) {
  const [xau, xag] = await Promise.all([get("https://api.gold-api.com/price/XAU"), get("https://api.gold-api.com/price/XAG")]);
  const spot = (v: unknown) => {
    const o = v as { price?: number; updatedAt?: string };
    if (typeof o.price !== "number" || !(o.price > 0)) throw new Error("harga logam kosong");
    return { perGram: Math.round((o.price * usdIdr) / OZ_GRAM), at: o.updatedAt ?? new Date().toISOString() };
  };
  const g = spot(xau), s = spot(xag);
  // naik/turun emas & perak = dibanding harga terakhir HARI SEBELUMNYA yang pernah tercatat (simpan 30 hari)
  const days = { ...(store.days ?? {}) };
  const today = todayWib();
  days[today] = { gold: g.perGram, silver: s.perGram };
  const before = Object.keys(days).filter((d) => d < today).sort().at(-1);
  for (const d of Object.keys(days).sort().slice(0, -30)) delete days[d];
  store.days = days;
  return {
    gold: { price: g.perGram, ...(before ? { prev: days[before]?.gold } : {}), at: g.at },
    silver: { price: s.perGram, ...(before ? { prev: days[before]?.silver } : {}), at: s.at },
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
async function fetchIhsg(): Promise<Quote> {
  // range=1d → chartPreviousClose = penutupan HARI BURSA SEBELUMNYA (range 5d memberi penutupan 5 hari lalu — salah untuk ▲▼ harian)
  const r = (await get("https://query1.finance.yahoo.com/v8/finance/chart/%5EJKSE?range=1d&interval=1d")) as { chart?: { result?: { meta?: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number; regularMarketChangePercent?: number; regularMarketTime?: number } }[] } };
  const m = r.chart?.result?.[0]?.meta;
  if (!m?.regularMarketPrice) throw new Error("IHSG kosong");
  const prev = m.previousClose ?? m.chartPreviousClose;
  return {
    price: round2(m.regularMarketPrice),
    ...(typeof m.regularMarketChangePercent === "number" ? { change: m.regularMarketChangePercent } : prev ? { prev: round2(prev) } : {}),
    at: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : new Date().toISOString(),
  };
}
const MONTHS: Record<string, string> = { januari: "01", februari: "02", maret: "03", april: "04", mei: "05", juni: "06", juli: "07", agustus: "08", september: "09", oktober: "10", november: "11", desember: "12" };
async function fetchBiRate(): Promise<BiRate> {
  const html = await getTextTls12("https://www.bi.go.id/id/statistik/indikator/bi-rate.aspx");
  const table = html.match(/<table[\s\S]*?<\/table>/i)?.[0] ?? "";
  const text = table.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  // baris: "<no> <tgl> <Bulan> <tahun> <x,yy> %"
  const rows = [...text.matchAll(/\b(\d{1,2}) ([A-Za-z]+) (\d{4}) (\d{1,2},\d{2}) ?%/g)]
    .map((m) => ({ date: `${m[3]}-${MONTHS[m[2].toLowerCase()] ?? "00"}-${m[1].padStart(2, "0")}`, rate: Number(m[4].replace(",", ".")) }))
    .filter((x) => !x.date.includes("-00-") && x.rate > 0 && x.rate < 30)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!rows.length) throw new Error("BI-Rate tidak terbaca");
  const prev = rows.find((x) => x.rate !== rows[0].rate);
  return { rate: rows[0].rate, ...(prev ? { prev: prev.rate } : {}), date: rows[0].date };
}

let mem: { at: Partial<Record<Section, number>>; data: Market } | null = null;
let inflight: Promise<Market | { ok: false; message: string }> | null = null;

async function refresh(force: boolean): Promise<Market | { ok: false; message: string }> {
  const store = load();
  const base: Market = mem?.data ?? store.last ?? { ok: true, fetchedAt: new Date(0).toISOString() };
  const at = { ...(store.at ?? {}), ...(mem?.at ?? {}) };
  const due = (s: Section) => force || !at[s] || Date.now() - (at[s] ?? 0) >= (s === "bi" ? TTL_BI : TTL);
  // semua bagian masih segar → langsung dari memori (tanpa jaringan & tanpa menulis berkas)
  if (mem && !(["fx", "metal", "crypto", "ihsg", "bi"] as Section[]).some(due)) return mem.data;
  const next: Market = { ...base, ok: true, fetchedAt: new Date().toISOString(), stale: [] };
  const stale = new Set<Section>();
  const run = async <T,>(s: Section, fn: () => Promise<T>, apply: (v: T) => void) => {
    if (!due(s)) return;
    try { apply(await fn()); at[s] = Date.now(); } catch { stale.add(s); }
  };
  await Promise.all([
    run("fx", fetchFx, (v) => { next.fx = v; }),
    run("crypto", fetchCrypto, (v) => { next.crypto = v; }),
    run("ihsg", fetchIhsg, (v) => { next.ihsg = v; }),
    run("bi", fetchBiRate, (v) => { next.biRate = v; }),
  ]);
  // logam butuh kurs USD (yang baru, atau yang terakhir tersimpan)
  const usd = next.fx?.USD.price;
  if (usd) await run("metal", () => fetchMetals(usd, store), (v) => { next.gold = v.gold; next.silver = v.silver; });
  else stale.add("metal");
  // bagian yang gagal TANPA angka lama sama sekali → tidak ditampilkan; yang punya angka lama → ditandai stale
  next.stale = [...stale].filter((s) => (s === "fx" ? next.fx : s === "metal" ? next.gold : s === "crypto" ? next.crypto : s === "ihsg" ? next.ihsg : next.biRate));
  if (!next.stale.length) delete next.stale;
  if (!next.fx && !next.gold && !next.crypto && !next.ihsg && !next.biRate) return { ok: false, message: "semua sumber harga tidak terjangkau" };
  mem = { at, data: next };
  save({ ...store, last: next, at });
  return next;
}

/** Data pasar: tiap bagian diambil ulang bila sudah lewat masa simpannya (atau `force`); sumber gagal → angka terakhir. */
export function getMarket(force = false): Promise<Market | { ok: false; message: string }> {
  if (inflight) return inflight;
  inflight = refresh(force).finally(() => { inflight = null; });
  return inflight;
}
