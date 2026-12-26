import { LineIcon } from "@/components/LineIcon";
import { Caret } from "../Fold";
import { unfoldRows } from "../../lib/unfold";
import { Roll } from "../Roll";
import { TabMark } from "../TabMark";
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LANG_HTML } from "@/lib/i18n";
import { usePhone } from "./HoverDetail";
import { InfoNote } from "./InfoNote";
import type { MarketWatch as Watch, WatchCat, WatchItem, WatchSpeed } from "../../../server/market-watch";
import type { HistRange, MarketHistory } from "../../../server/market-history";

// PANTAU PASAR (tab Investasi). Data dari /api/market/watch (server/market-watch.ts): 5 kategori, tiap kategori dibagi
// kelompok. "Semua" = tabel instrumen utama per kategori; kategori = satu tabel per kelompok (nama · tren · harga · perubahan).
// Kecepatan data ditulis sekali di judul tabel; per baris hanya bila campuran.

type Txt = { en: string; id: string };
type View = "all" | WatchCat;

const CATS: { id: WatchCat; label: Txt; lead: Txt }[] = [
  { id: "stocks", label: { en: "Stocks", id: "Saham" }, lead: { en: "Indonesian & world indices, IDX blue chips and ETFs.", id: "Indeks Indonesia & dunia, saham unggulan IDX, dan ETF." } },
  { id: "bonds", label: { en: "Bonds", id: "Obligasi" }, lead: { en: "Government bond yields. Yield up = bond prices down.", id: "Yield obligasi pemerintah. Yield naik = harga obligasi turun." } },
  { id: "money", label: { en: "Money market", id: "Pasar uang" }, lead: { en: "Policy rate and foreign exchange rates against the Rupiah.", id: "Suku bunga acuan dan kurs valuta asing terhadap Rupiah." } },
  { id: "commodity", label: { en: "Commodities", id: "Komoditas" }, lead: { en: "Precious metals and energy.", id: "Logam mulia dan energi." } },
  { id: "crypto", label: { en: "Crypto", id: "Kripto" }, lead: { en: "Prices in Rupiah, change over 24 hours.", id: "Harga dalam Rupiah, perubahan 24 jam." } },
];
const GROUPS: Record<string, Txt> = {
  "stocks/idx": { en: "Indonesian indices", id: "Indeks Indonesia" },
  "stocks/world": { en: "World indices", id: "Indeks dunia" },
  "stocks/blue": { en: "IDX blue chips", id: "Saham unggulan IDX" },
  "stocks/etf": { en: "ETFs", id: "ETF" },
  "bonds/id": { en: "Indonesian government bonds (SBN)", id: "Obligasi pemerintah RI (SBN)" },
  "bonds/world": { en: "Other government bonds", id: "Obligasi negara lain" },
  "bonds/spread": { en: "Yield spread", id: "Selisih yield" },
  "money/rate": { en: "Interest rates", id: "Suku bunga" },
  "money/fx": { en: "Exchange rates", id: "Kurs valas" },
  "commodity/metal": { en: "Precious metals (Rupiah)", id: "Logam mulia (Rupiah)" },
  "commodity/world": { en: "Precious metals (world)", id: "Logam mulia dunia" },
  "commodity/energy": { en: "Energy", id: "Energi" },
  "crypto/coin": { en: "Crypto assets", id: "Aset kripto" },
  "crypto/stable": { en: "Stablecoins", id: "Stablecoin" },
};
/** instrumen utama per kategori untuk tampilan "Semua" */
const HIGHLIGHT: Record<WatchCat, string[]> = {
  stocks: ["^JKSE", "^JKLQ45", "BBCA.JK", "^GSPC"],
  bonds: ["ID10Y-ID", "ID15Y-ID", "US10Y", "SPREAD-ID-US"],
  money: ["BI-RATE", "FX-USD", "FX-SGD", "FX-EUR"],
  commodity: ["PG-gold", "PG-silver", "GC=F", "CL=F"],
  crypto: ["CG-bitcoin", "CG-ethereum", "CG-solana", "CG-tether"],
};
const SPEED: Record<WatchSpeed, Txt> = {
  live: { en: "Real-time", id: "Real-time" },
  delayed: { en: "Delayed", id: "Tertunda" },
  daily: { en: "Daily", id: "Harian" },
  monthly: { en: "Per meeting", id: "Per rapat" },
};

const card = "rounded-xl border border-fog";
const tone = (n: number | undefined) => (!n ? "text-umber" : n > 0 ? "text-olive" : "text-red-800");
const Head = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-fog pb-2">
    <h2 className="font-display text-lg font-semibold">{children}</h2>
    {right}
  </div>
);

function useFmt() {
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  const L = (v: Txt) => (lang === "id" ? v.id : v.en);
  const n0 = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
  const n2 = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n3 = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const pct = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const time = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
  const price = (x: WatchItem) =>
    x.unit === "idr" ? `Rp ${(x.price < 1000 ? n2 : n0).format(x.price)}` : x.unit === "usd" ? `US$ ${n2.format(x.price)}` : x.unit === "pct" ? `${n3.format(x.price)}%` : n2.format(x.price);
  /** perubahan: harga → %, yield/suku bunga → basis poin (1 bp = 0,01 poin persen) */
  const change = (x: WatchItem): { text: string; v: number | undefined } => {
    if (x.unit === "pct") return x.delta === undefined ? { text: "—", v: undefined } : { text: `${x.delta > 0 ? "+" : x.delta < 0 ? "−" : ""}${n0.format(Math.abs(Math.round(x.delta * 100)))} bp`, v: x.delta };
    return x.change === undefined ? { text: "—", v: undefined } : { text: `${pct.format(x.change).replace("-", "−")}%`, v: x.change };
  };
  return { L, price, change, time };
}

export function MarketWatch() {
  const { L, time } = useFmt();
  const [data, setData] = useState<Watch | null>(null);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const load = useCallback(async (force: boolean) => {
    setBusy(true);
    try {
      const res = (await (await fetch(`/api/market/watch${force ? "?refresh=1" : ""}`)).json()) as Watch | { ok: false };
      if (res.ok) { setData(res); setErr(false); } else setErr(true);
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load(false);
    const id = setInterval(() => void load(false), 2 * 60_000); // server menyimpan per sumber (2 mnt–1 jam), jadi aman sering
    return () => clearInterval(id);
  }, [load]);

  const items = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (data?.items ?? []).filter((x) => !k || `${x.name} ${x.sub ?? ""} ${x.id}`.toLowerCase().includes(k));
  }, [data, q]);
  const count = (c: WatchCat) => items.filter((x) => x.cat === c).length;
  // kategori tanpa data sama sekali (mis. Saham di versi web: Yahoo tak bisa dibaca browser) tidak ditampilkan
  const has = (c: WatchCat) => !data || data.items.some((x) => x.cat === c);
  const anyStale = items.some((x) => x.stale);

  const tabs: [View, Txt][] = [["all", { en: "All", id: "Semua" }], ...CATS.filter((c) => has(c.id)).map((c): [View, Txt] => [c.id, c.label])];

  return (
    <div>
      {/* kategori · cari · perbarui */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 max-md:flex-col max-md:items-stretch">
        <div role="tablist" aria-label={L({ en: "Category", id: "Kategori" })} className="flex flex-wrap gap-1 max-md:-mx-1 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-1 max-md:pb-1">
          {tabs.map(([id, lab]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={`shrink-0 rounded px-3 py-1 text-sm transition-colors duration-150 max-md:py-2 ${view === id ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}
            >
              {view === id && <TabMark group="market" />}
              {L(lab)}
              {id !== "all" && data && <span className={`ml-1 text-xs ${view === id ? "" : "text-umber"}`}>{count(id)}</span>}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 max-md:w-full">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={L({ en: "Search instrument", id: "Cari instrumen" })}
            aria-label={L({ en: "Search instrument", id: "Cari instrumen" })}
            className="h-9 w-48 rounded-lg border border-fog bg-paper px-3 text-sm max-md:min-w-0 max-md:flex-1"
          />
          <button type="button" onClick={() => void load(true)} disabled={busy} className="btn shrink-0" aria-label={L({ en: "Refresh", id: "Perbarui" })}>
            <LineIcon name="refresh" className={busy ? "animate-spin" : ""} /> <span className="max-md:hidden">{L({ en: "Refresh", id: "Perbarui" })}</span>
          </button>
        </div>
      </div>
      <p className="mb-6 text-xs text-umber">
        {data ? `${L({ en: "Updated", id: "Diperbarui" })} ${time.format(new Date(data.fetchedAt))} WIB` : busy ? L({ en: "Loading prices…", id: "Memuat harga…" }) : ""}
        {anyStale && <span className="text-red-800"> · {L({ en: "some sources offline — showing last known prices", id: "sebagian sumber offline — menampilkan harga terakhir" })}</span>}
      </p>

      {err && !data ? (
        <p className={`${card} p-6 text-center text-sm text-umber`}>{L({ en: "Prices unavailable — check the internet connection.", id: "Harga tidak tersedia — periksa koneksi internet." })}</p>
      ) : !data ? null : view === "all" ? (!items.length ? <NoMatch /> :
        <div className="space-y-10">{CATS.filter((c) => has(c.id)).map((c) => {
          const pick = q ? items.filter((x) => x.cat === c.id).slice(0, 4) : HIGHLIGHT[c.id].map((id) => items.find((x) => x.id === id)).filter((x): x is WatchItem => !!x);
          if (!pick.length) return null;
          const speed = speedOf(pick);
          return (
            <section key={c.id}>
              <Head right={(
                <span className="flex shrink-0 items-baseline gap-3 text-xs text-umber">
                  {speed && <span className="max-md:hidden">{L(SPEED[speed])}</span>}
                  <button type="button" onClick={() => setView(c.id)} className="text-btn !py-0">{L({ en: "See all {n}", id: "Lihat semua {n}" }).replace("{n}", String(count(c.id)))}</button>
                </span>
              )}>{L(c.label)}</Head>
              <WatchTable items={pick} />
            </section>
          );
        })}</div>
      ) : (
        <CategoryView cat={CATS.find((c) => c.id === view)!} items={items.filter((x) => x.cat === view)} />
      )}

      <InfoNote title={L({ en: "Data sources", id: "Sumber data" })} label={L({ en: "Data sources & disclaimer", id: "Sumber data & catatan" })} className="mt-8 text-xs leading-relaxed text-umber">
        <p>{L({
          en: "Sources: Yahoo Finance* (stocks, indices, oil; delayed ±10–15 min) · CNBC* (bond yields; delayed) · ECB via Frankfurter (exchange rates; daily) · CoinGecko (crypto; real-time) · gold-api (gold & silver; real-time) · Bank Indonesia* (BI-Rate). *Unofficial. Information only, not investment advice.",
          id: "Sumber: Yahoo Finance* (saham, indeks, minyak; tertunda ±10–15 mnt) · CNBC* (yield obligasi; tertunda) · ECB lewat Frankfurter (kurs; harian) · CoinGecko (kripto; real-time) · gold-api (emas & perak; real-time) · Bank Indonesia* (BI-Rate). *Tidak resmi. Hanya informasi, bukan saran investasi.",
        })}</p>
        {data && !has("stocks") && (
          <p className="mt-1">{L({ en: "The web version cannot read stock, index, oil and BI-Rate prices (the sources block browsers); use the desktop app for those.", id: "Versi web tidak bisa membaca harga saham, indeks, minyak, dan BI-Rate (sumbernya memblokir browser); gunakan aplikasi desktop untuk itu." })}</p>
        )}
      </InfoNote>
    </div>
  );
}

/** Rentang garis kecil: kripto 7 hari, kurs ±2 minggu, saham & komoditas satu hari bursa. */
const spanOf = (x: WatchItem): Txt => (x.cat === "crypto" ? { en: "7-day trend", id: "Tren 7 hari" } : x.cat === "money" ? { en: "2-week trend", id: "Tren 2 minggu" } : { en: "Today's trend", id: "Tren hari ini" });
/** kecepatan data yang sama untuk semua baris; null = campuran, ditulis per baris */
const speedOf = (items: WatchItem[]) => (new Set(items.map((x) => x.speed)).size === 1 ? items[0].speed : null);

/** Tabel instrumen, dipakai tampilan Semua dan tiap kategori. Klik baris → grafik tren di bawahnya; boleh lebih dari satu. */
function WatchTable({ items }: { items: WatchItem[] }) {
  const { L, price, change } = useFmt();
  const { lang } = useLang();
  const phone = usePhone();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const cell = "px-3 py-2";
  const trend = items.find((x) => x.spark);
  const mixed = !speedOf(items);
  // lebar kolom tetap supaya semua tabel di halaman ini sejajar; HP: perubahan ditulis di bawah harga
  return (
    <table className="w-full table-fixed text-sm tabular-nums">
      <thead>
        <tr className="text-left text-xs text-umber">
          <th scope="col" className={cell}>{L({ en: "Instrument", id: "Instrumen" })}</th>
          {trend && <th scope="col" className={`${cell} w-36 max-md:hidden`}>{L(spanOf(trend))}</th>}
          <th scope="col" className={`${cell} w-40 text-right`}>{L({ en: "Price", id: "Harga" })}</th>
          <th scope="col" className={`${cell} w-28 text-right max-md:hidden`}>{L({ en: "Change", id: "Perubahan" })}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((x) => {
          const c = change(x);
          const isOpen = open.has(x.id);
          const flip = (el: Element) => unfoldRows(el, () => toggle(x.id));
          return (
            <Fragment key={x.id}>
              <tr onClick={(e) => flip(e.currentTarget)} className="cursor-pointer">
                <td className={cell}>
                  <button type="button" aria-expanded={isOpen} onClick={(e) => { e.stopPropagation(); flip(e.currentTarget); }} className="flex max-w-full items-baseline gap-1.5 text-left font-medium">
                    <Caret open={isOpen} className="w-2.5 shrink-0 text-umber" />
                    <span className="min-w-0">{x.name}</span>
                  </button>
                  <p className="pl-4 text-xs text-umber">
                    {[lang === "id" ? x.sub?.replace(/(\d)\.(\d+%)/g, "$1,$2") : x.sub, mixed && !x.stale && L(SPEED[x.speed])].filter(Boolean).join(" · ")}
                    {x.stale && <span className="text-red-800">{x.sub && " · "}{L({ en: "last known price", id: "harga terakhir" })}</span>}
                  </p>
                </td>
                {trend && <td className={`${cell} max-md:hidden`}>{x.spark ? <Spark data={x.spark} w={112} h={24} /> : <span className="text-umber">—</span>}</td>}
                <td className={`${cell} whitespace-nowrap text-right font-medium`}><Roll>{price(x)}</Roll><span className={`block text-xs font-normal md:hidden ${tone(c.v)}`}>{c.text}</span></td>
                <td className={`${cell} whitespace-nowrap text-right max-md:hidden ${tone(c.v)}`}>{c.text}</td>
              </tr>
              {isOpen && (
                <tr data-child>
                  <td colSpan={phone ? 2 : trend ? 4 : 3} className="px-2 pb-4 pt-2 sm:px-4">
                    <HistoryChart x={x} onClose={() => toggle(x.id)} />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

/** Satu kategori: judul + keterangan, lalu satu tabel per kelompok. */
function CategoryView({ cat, items }: { cat: (typeof CATS)[number]; items: WatchItem[] }) {
  const { L } = useFmt();
  const groups = [...new Set(items.map((x) => x.group))];
  return (
    <section>
      <Head>{L(cat.label)}</Head>
      <p className="mb-6 text-sm text-umber">{L(cat.lead)}</p>
      {!items.length && <NoMatch />}
      <div className="space-y-8">
        {groups.map((g) => {
          const list = items.filter((x) => x.group === g), speed = speedOf(list);
          return (
            <div key={g}>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold">{GROUPS[`${cat.id}/${g}`] ? L(GROUPS[`${cat.id}/${g}`]) : g}</h3>
                {speed && <span className="text-xs text-umber">{L(SPEED[speed])}</span>}
              </div>
              <WatchTable items={list} />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function NoMatch() {
  const { L } = useFmt();
  return <p className={`${card} px-6 py-10 text-center text-sm text-umber`}>{L({ en: "Nothing matches", id: "Tidak ada yang cocok" })}</p>;
}

/** Garis kecil tren harga. Warnanya netral: rentangnya lebih panjang daripada kolom Perubahan, jadi arahnya bisa berbeda. */
function Spark({ data, w, h }: { data: number[]; w: number; h: number }) {
  const lo = Math.min(...data), hi = Math.max(...data);
  const pts = data.map((v, i) => `${((i * (w - 2)) / Math.max(1, data.length - 1) + 1).toFixed(1)},${(hi === lo ? h / 2 : 1 + ((hi - v) / (hi - lo)) * (h - 2)).toFixed(1)}`).join(" ");
  return (
    <svg aria-hidden width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 text-umber">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// ── GRAFIK TREN (baris terbuka) ──
// Rentang: 1B · 3B · 6B · 12B | 3T · 5T · 10T (seperti grafik Dasbor, ditambah 1 bulan). Pilihan terakhir diingat untuk semua instrumen.
const RANGES: { id: HistRange; short: Txt; full: Txt }[] = [
  { id: "1m", short: { en: "1M", id: "1B" }, full: { en: "Last month", id: "1 bulan terakhir" } },
  { id: "3m", short: { en: "3M", id: "3B" }, full: { en: "Last 3 months", id: "3 bulan terakhir" } },
  { id: "6m", short: { en: "6M", id: "6B" }, full: { en: "Last 6 months", id: "6 bulan terakhir" } },
  { id: "12m", short: { en: "1Y", id: "12B" }, full: { en: "Last 12 months", id: "12 bulan terakhir" } },
  { id: "3y", short: { en: "3Y", id: "3T" }, full: { en: "Last 3 years", id: "3 tahun terakhir" } },
  { id: "5y", short: { en: "5Y", id: "5T" }, full: { en: "Last 5 years", id: "5 tahun terakhir" } },
  { id: "10y", short: { en: "10Y", id: "10T" }, full: { en: "Last 10 years", id: "10 tahun terakhir" } },
];
const RANGE_KEY = "market-history-range";
const initRange = (): HistRange => {
  try { const v = localStorage.getItem(RANGE_KEY); return RANGES.some((r) => r.id === v) ? (v as HistRange) : "12m"; } catch { return "12m"; }
};

function HistoryChart({ x, onClose }: { x: WatchItem; onClose: () => void }) {
  const { L, price } = useFmt();
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  const gid = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const [range, setRange] = useState<HistRange>(initRange);
  const [data, setData] = useState<{ range: HistRange; points: [number, number][] } | null>(null);
  const [err, setErr] = useState("");
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    setErr("");
    fetch(`/api/market/history?id=${encodeURIComponent(x.id)}&range=${range}`)
      .then((r) => r.json() as Promise<MarketHistory>)
      .then((r) => { if (!live) return; if (r.ok) setData({ range: r.range, points: r.points }); else setErr(r.message); })
      .catch(() => live && setErr("offline"));
    return () => { live = false; };
  }, [x.id, range]);

  const pick = (r: HistRange) => {
    setRange(r);
    setHover(null);
    try { localStorage.setItem(RANGE_KEY, r); } catch { /* abaikan */ }
  };

  const pts = data?.range === range ? data.points : null;
  const long = range === "3y" || range === "5y" || range === "10y";
  const dShort = new Intl.DateTimeFormat(loc, long ? { month: "short", year: "2-digit", timeZone: "Asia/Jakarta" } : { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
  const dFull = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
  const fmtV = (v: number) => price({ ...x, price: v });
  const pctF = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  /** perubahan a → b: yield/suku bunga dalam bp, lainnya dalam % */
  const diff = (a: number, b: number) =>
    x.unit === "pct" ? `${b - a > 0 ? "+" : b - a < 0 ? "−" : ""}${Math.abs(Math.round((b - a) * 100))} bp` : a ? `${pctF.format(((b - a) / a) * 100).replace("-", "−")}%` : "—";

  const phone = usePhone();
  const W = phone ? 340 : 720, H = 220, PL = 8, PR = 8, PT = 14, PB = 24;
  let chart: ReactNode = null;
  if (pts && pts.length > 1) {
    const vs = pts.map((p) => p[1]);
    const lo0 = Math.min(...vs), hi0 = Math.max(...vs), span = hi0 - lo0 || Math.abs(hi0) || 1;
    const hi = hi0 + span * 0.1, lo = lo0 - span * 0.1;
    const t0 = pts[0][0], t1 = pts.at(-1)![0];
    const xOf = (t: number) => PL + ((W - PL - PR) * (t - t0)) / (t1 - t0 || 1);
    const yOf = (v: number) => PT + (H - PT - PB) * ((hi - v) / (hi - lo || 1));
    const line = pts.map(([t, v], i) => `${i ? "L" : "M"}${xOf(t).toFixed(1)} ${yOf(v).toFixed(1)}`).join("");
    const up = vs.at(-1)! >= vs[0];
    const ticks = Array.from({ length: phone ? 3 : 5 }, (_, i, a = phone ? 2 : 4) => t0 + ((t1 - t0) * i) / a);
    const h = hover !== null ? pts[hover] : null;
    const move = (e: React.PointerEvent<SVGSVGElement>) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      const t = t0 + ((((e.clientX - box.left) / box.width) * W - PL) / (W - PL - PR)) * (t1 - t0);
      let best = 0;
      for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[best][0] - t)) best = i;
      setHover(best);
    };
    chart = (
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={`block h-auto w-full touch-pan-y ${up ? "text-olive" : "text-red-800"}`} role="img"
        aria-label={`${x.name} — ${L(RANGES.find((r) => r.id === range)!.full)}`} onPointerMove={move} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity={0.18} />
            <stop offset="1" stopColor="currentColor" stopOpacity={0} />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={PL} x2={W - PR} y1={PT + (H - PT - PB) * f} y2={PT + (H - PT - PB) * f} stroke="currentColor" className="text-fog" strokeDasharray="2 4" />
        ))}
        <path d={`${line}L${xOf(t1)} ${H - PB}L${xOf(t0)} ${H - PB}Z`} fill={`url(#${gid})`} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
        {ticks.map((t, i) => (
          <text key={i} x={xOf(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"} fontSize={12} className="fill-umber">{dShort.format(t)}</text>
        ))}
        <text x={W - PR} y={PT - 2} textAnchor="end" fontSize={10} className="fill-umber">{fmtV(hi0)}</text>
        <text x={W - PR} y={H - PB - 4} textAnchor="end" fontSize={10} className="fill-umber">{fmtV(lo0)}</text>
        {h ? (
          <g>
            <line x1={xOf(h[0])} x2={xOf(h[0])} y1={PT} y2={H - PB} stroke="currentColor" className="text-umber" strokeDasharray="3 3" />
            <circle cx={xOf(h[0])} cy={yOf(h[1])} r={4} fill="currentColor" />
          </g>
        ) : (
          <circle cx={xOf(t1)} cy={yOf(vs.at(-1)!)} r={3.5} fill="currentColor" />
        )}
      </svg>
    );
  }

  const vs = pts?.map((p) => p[1]) ?? [];
  const first = pts?.[0], last = pts?.at(-1);
  const shown = hover !== null && pts ? pts[hover] : last;
  const stat = "flex flex-col gap-0.5";
  const lab = "text-xs text-umber";

  return (
    <div>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
          {shown && first && (
            <>
              <div className={stat}>
                <span className={lab}>{hover !== null ? dFull.format(shown[0]) : L({ en: "Latest in chart", id: "Terakhir di grafik" })}</span>
                <b className="font-semibold">{fmtV(shown[1])}</b>
              </div>
              <div className={stat}>
                <span className={lab}>{L({ en: "Change since", id: "Perubahan sejak" })} {dFull.format(first[0])}</span>
                <b className={`font-semibold ${tone(shown[1] - first[1])}`}>{diff(first[1], shown[1])}</b>
              </div>
              <div className={stat}>
                <span className={lab}>{L({ en: "High", id: "Tertinggi" })}</span>
                <b className="font-semibold">{fmtV(Math.max(...vs))}</b>
              </div>
              <div className={stat}>
                <span className={lab}>{L({ en: "Low", id: "Terendah" })}</span>
                <b className="font-semibold">{fmtV(Math.min(...vs))}</b>
              </div>
            </>
          )}
        </div>
        <button type="button" aria-label={L({ en: "Close chart", id: "Tutup grafik" })} title={L({ en: "Close chart", id: "Tutup grafik" })} className="-mt-1 grid size-8 shrink-0 place-items-center rounded-lg text-umber hover:bg-hover hover:text-ink max-md:size-10" onClick={onClose}>×</button>
      </div>

      {err ? (
        <p className="flex aspect-[720/220] items-center justify-center rounded-lg bg-chrome max-md:aspect-[340/220] px-4 text-center text-sm text-umber">{L({ en: "History unavailable right now.", id: "Riwayat harga sedang tidak tersedia." })}</p>
      ) : !pts ? (
        <p className="flex aspect-[720/220] items-center justify-center rounded-lg bg-chrome max-md:aspect-[340/220] text-sm text-umber">{L({ en: "Loading chart…", id: "Memuat grafik…" })}</p>
      ) : pts.length < 2 ? (
        <p className="flex aspect-[720/220] items-center justify-center rounded-lg bg-chrome max-md:aspect-[340/220] px-4 text-center text-sm text-umber">
          {x.id === "BI-RATE"
            ? L({ en: "No automatic history source for BI-Rate yet. It changes only at Bank Indonesia's board meetings.", id: "Belum ada sumber riwayat otomatis untuk BI-Rate. Angkanya hanya berubah di Rapat Dewan Gubernur BI." })
            : L({ en: "Not enough data for this range.", id: "Data belum cukup untuk rentang ini." })}
        </p>
      ) : (
        chart
      )}

      <div role="tablist" aria-label={L({ en: "Chart range", id: "Rentang grafik" })} className="mt-2 flex flex-wrap items-center justify-center gap-1">
        {RANGES.map((r, i) => (
          <span key={r.id} className="flex items-center gap-1">
            {r.id === "3y" && <span aria-hidden className="mx-1 h-4 w-px bg-fog" />}
            <button
              type="button"
              role="tab"
              aria-selected={r.id === range}
              title={L(r.full)}
              onClick={() => pick(r.id)}
              className={`rounded px-3 py-1 text-sm transition-colors duration-150 ${r.id === range ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}
            >
              {r.id === range && <TabMark group="market-range" />}
              {L(r.short)}
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
