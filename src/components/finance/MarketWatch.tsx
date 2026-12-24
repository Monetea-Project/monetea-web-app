import { LineIcon } from "@/components/LineIcon";
import { Caret } from "../Fold";
import { unfoldRows } from "../../lib/unfold";
import { Roll } from "../Roll";
import { TabMark } from "../TabMark";
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LANG_HTML } from "@/lib/i18n";
import { InfoNote } from "./InfoNote";
import type { MarketWatch as Watch, WatchCat, WatchItem, WatchSpeed } from "../../../server/market-watch";
import type { HistRange, MarketHistory } from "../../../server/market-history";

// PANTAU PASAR (tab Investasi). Data dari /api/market/watch (server/market-watch.ts): 5 kategori, tiap kategori dibagi
// kelompok. "Semua" = kartu instrumen utama per kategori; kategori = tabel baris (nama · sparkline · harga · perubahan · kecepatan).
// Gaya panel = halaman keuangan lain: kotak siku bergaris, judul bagian H2 bergaris tebal, tombol aktif berlatar brass.

type Txt = { en: string; id: string };
type View = "all" | WatchCat;

const CATS: { id: WatchCat; label: Txt; lead: Txt }[] = [
  { id: "stocks", label: { en: "Stocks", id: "Saham" }, lead: { en: "Indonesian & world indices, IDX blue chips and ETFs.", id: "Indeks Indonesia & dunia, saham unggulan IDX, dan ETF." } },
  { id: "bonds", label: { en: "Bonds", id: "Obligasi" }, lead: { en: "Government bond yields. Yield up = bond prices down.", id: "Yield obligasi pemerintah. Yield naik = harga obligasi turun." } },
  { id: "money", label: { en: "Money Market", id: "Pasar Uang" }, lead: { en: "Policy rate and foreign exchange rates against the Rupiah.", id: "Suku bunga acuan dan kurs valuta asing terhadap Rupiah." } },
  { id: "commodity", label: { en: "Commodities", id: "Komoditas" }, lead: { en: "Precious metals and energy.", id: "Logam mulia dan energi." } },
  { id: "crypto", label: { en: "Crypto", id: "Kripto" }, lead: { en: "Prices in Rupiah, change over 24 hours, sparkline over 7 days.", id: "Harga dalam Rupiah, perubahan 24 jam, sparkline 7 hari." } },
];
const GROUPS: Record<string, Txt> = {
  "stocks/idx": { en: "Indonesian indices", id: "Indeks Indonesia" },
  "stocks/world": { en: "World indices", id: "Indeks Dunia" },
  "stocks/blue": { en: "IDX blue chips", id: "Saham Unggulan IDX" },
  "stocks/etf": { en: "ETFs", id: "ETF" },
  "bonds/id": { en: "Indonesian government bonds (SBN)", id: "Obligasi Pemerintah RI (SBN)" },
  "bonds/world": { en: "Other government bonds", id: "Obligasi Negara Lain" },
  "bonds/spread": { en: "Yield spread", id: "Selisih Yield" },
  "money/rate": { en: "Interest rates", id: "Suku Bunga" },
  "money/fx": { en: "Exchange rates", id: "Kurs Valas" },
  "commodity/metal": { en: "Precious metals (Rupiah)", id: "Logam Mulia (Rupiah)" },
  "commodity/world": { en: "Precious metals (world)", id: "Logam Mulia Dunia" },
  "commodity/energy": { en: "Energy", id: "Energi" },
  "crypto/coin": { en: "Crypto assets", id: "Aset Kripto" },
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

const card = "border border-fog";
const tone = (n: number | undefined) => (!n ? "text-umber" : n > 0 ? "text-olive" : "text-red-800");
const H2 = ({ children, first, right }: { children: ReactNode; first?: boolean; right?: ReactNode }) => (
  <div className={first ? "" : "mt-10 max-md:mt-6"}>
    <div className="mb-3 flex items-end justify-between gap-3 border-b-2 border-fog pb-1">
      <h2 className="type-title-lg font-display">{children}</h2>
      {right}
    </div>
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
    if (x.unit === "pct") return x.delta === undefined ? { text: "—", v: undefined } : { text: `${x.delta > 0 ? "↑ +" : x.delta < 0 ? "↓ " : ""}${n0.format(Math.round(x.delta * 100))} bp`, v: x.delta };
    return x.change === undefined ? { text: "—", v: undefined } : { text: `${x.change > 0 ? "↑ " : x.change < 0 ? "↓ " : ""}${pct.format(x.change)}%`, v: x.change };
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
              className={`shrink-0 rounded px-3 py-1 text-[13px] transition-colors duration-150 max-md:py-1.5 ${view === id ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}
            >
              {view === id && <TabMark group="market" />}
              {L(lab)}
              {id !== "all" && data && <span className={`ml-1 text-[11px] ${view === id ? "" : "text-umber/70"}`}>{count(id)}</span>}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 max-md:w-full">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={L({ en: "Search instrument…", id: "Cari instrumen…" })}
            aria-label={L({ en: "Search instrument", id: "Cari instrumen" })}
            className="h-9 w-48 border border-fog bg-paper px-2.5 text-sm max-md:min-w-0 max-md:flex-1"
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
      ) : !data ? null : view === "all" ? (
        CATS.filter((c) => has(c.id)).map((c, i) => {
          const pick = q ? items.filter((x) => x.cat === c.id).slice(0, 4) : HIGHLIGHT[c.id].map((id) => items.find((x) => x.id === id)).filter((x): x is WatchItem => !!x);
          if (!pick.length) return null;
          return (
            <section key={c.id}>
              <H2 first={i === 0} right={<button type="button" onClick={() => setView(c.id)} className="mb-1 text-xs text-link hover:underline">{L({ en: "See all {n}", id: "Lihat semua {n}" }).replace("{n}", String(count(c.id)))} →</button>}>{L(c.label)}</H2>
              <div className="grid grid-cols-2 gap-2.5 md:gap-3.5 xl:grid-cols-4">
                {pick.map((x) => <Tile key={x.id} x={x} />)}
              </div>
            </section>
          );
        })
      ) : (
        <CategoryView cat={CATS.find((c) => c.id === view)!} items={items.filter((x) => x.cat === view)} />
      )}

      <InfoNote title={L({ en: "Data sources", id: "Sumber data" })} label={L({ en: "Data sources & disclaimer", id: "Sumber data & catatan" })} className="mt-8 text-[11px] leading-relaxed text-umber">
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

/** Kartu instrumen (tampilan Semua). */
function Tile({ x }: { x: WatchItem }) {
  const { price, change } = useFmt();
  const c = change(x);
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 ${card} p-4 max-md:p-2.5`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{x.name}</p>
          <p className="truncate text-[11px] text-umber" title={x.sub}>{x.sub}</p>
        </div>
        <span className="max-md:hidden"><Speed x={x} /></span>
      </div>
      <p className="mt-2 truncate text-2xl font-bold tabular-nums max-md:mt-1 max-md:text-base"><Roll>{price(x)}</Roll></p>
      <div className="flex items-end justify-between gap-2">
        <p className={`text-xs tabular-nums ${tone(c.v)}`}>{c.text}</p>
        {x.spark && <Spark data={x.spark} up={(c.v ?? 0) >= 0} w={84} h={24} />}
      </div>
    </div>
  );
}

/** Satu kategori: H2 + keterangan, lalu satu panel tabel per kelompok. */
function CategoryView({ cat, items }: { cat: (typeof CATS)[number]; items: WatchItem[] }) {
  const { L, price, change } = useFmt();
  const groups = [...new Set(items.map((x) => x.group))];
  // baris terbuka (klik baris → grafik tren di bawahnya, seperti buku besar pos di Kekayaan); boleh lebih dari satu
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  // gaya tabel global (globals.css "TABEL: grid penuh") + sel seperti Buku Besar: px-2 py-1.5
  const cell = "px-2 py-1.5";
  return (
    <section>
      <H2 first>{L(cat.label)}</H2>
      <p className="-mt-1 mb-4 text-xs text-umber">{L(cat.lead)}</p>
      {!items.length && <p className={`${card} p-6 text-center text-sm text-umber`}>{L({ en: "Nothing matches.", id: "Tidak ada yang cocok." })}</p>}
      <div className="flex flex-col gap-8">
        {groups.map((g) => (
          <div key={g}>
            {/* judul kelompok + divider (gaya judul bagian di Arus Kas) */}
            <div className="mb-1 flex items-baseline justify-between gap-3 border-b border-fog pb-2">
              <h3 className="type-title-md">{GROUPS[`${cat.id}/${g}`] ? L(GROUPS[`${cat.id}/${g}`]) : g}</h3>
              <span className="text-xs text-umber">{L({ en: "{n} instruments", id: "{n} instrumen" }).replace("{n}", String(items.filter((x) => x.group === g).length))}</span>
            </div>
            {/* lebar kolom tetap (colgroup + table-fixed) → semua tabel di halaman ini sejajar; kolom Instrumen mengisi sisa */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums md:min-w-[36rem]">
                <thead>
                  <tr className="text-left text-xs">
                    <th scope="col" className={cell}>{L({ en: "Instrument", id: "Instrumen" })}</th>
                    <th scope="col" className={`${cell} hidden w-32 sm:table-cell`}>{L({ en: "Trend", id: "Tren" })}</th>
                    <th scope="col" className={`${cell} w-36 text-right`}>{L({ en: "Price", id: "Harga" })}</th>
                    <th scope="col" className={`${cell} w-28 text-right`}>{L({ en: "Change", id: "Perubahan" })}</th>
                    <th scope="col" className={`${cell} hidden w-28 text-center md:table-cell`}>{L({ en: "Data", id: "Data" })}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.filter((x) => x.group === g).map((x) => {
                    const c = change(x);
                    const isOpen = open.has(x.id);
                    return (
                      <Fragment key={x.id}>
                      <tr onClick={(e) => unfoldRows(e.currentTarget, () => toggle(x.id))} className="cursor-pointer">
                        <td className={cell}>
                          <button type="button" aria-expanded={isOpen} onClick={(e) => { e.stopPropagation(); unfoldRows(e.currentTarget, () => toggle(x.id)); }} className="flex max-w-full items-baseline gap-1.5 text-left font-semibold hover:text-link" title={L({ en: "Show price chart", id: "Tampilkan grafik harga" })}>
                            <Caret open={isOpen} className="w-2.5 shrink-0 text-[10px] text-umber" />
                            <span className="truncate">{x.name}</span>
                          </button>
                          {x.sub && <p className="truncate pl-4 text-[11px] text-umber" title={x.sub}>{x.sub}</p>}
                        </td>
                        <td className={`${cell} hidden sm:table-cell`}>{x.spark ? <Spark data={x.spark} up={(c.v ?? 0) >= 0} w={112} h={22} /> : <span className="text-umber">—</span>}</td>
                        <td className={`${cell} whitespace-nowrap text-right font-semibold`}>{price(x)}</td>
                        <td className={`${cell} whitespace-nowrap text-right ${tone(c.v)}`}>{c.text}</td>
                        <td className={`${cell} hidden text-center md:table-cell`}><Speed x={x} /></td>
                      </tr>
                      {isOpen && (
                        <tr data-child className="bg-fog/10">
                          <td colSpan={5} className="px-2 pb-4 pt-2 sm:px-4">
                            <HistoryChart x={x} onClose={() => toggle(x.id)} />
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Label kecepatan data; sumber offline → "Angka terakhir". */
function Speed({ x }: { x: WatchItem }) {
  const { L } = useFmt();
  if (x.stale) return <span className="shrink-0 rounded-md bg-red-800/10 px-1.5 py-px text-[10px] font-semibold text-red-800">{L({ en: "Last known", id: "Angka terakhir" })}</span>;
  return (
    <span className={`shrink-0 rounded-md px-1.5 py-px text-[10px] font-semibold ${x.speed === "live" ? "bg-olive/10 text-olive" : "bg-fog/50 text-umber"}`} title={new Date(x.at).toLocaleString()}>
      {x.speed === "live" && <><LineIcon name="dot" /> </>}
      {L(SPEED[x.speed])}
    </span>
  );
}

/** Sparkline: garis tren harga (intraday untuk saham/komoditas, 7 hari untuk kripto, ±2 minggu untuk kurs). */
function Spark({ data, up, w, h }: { data: number[]; up: boolean; w: number; h: number }) {
  const lo = Math.min(...data), hi = Math.max(...data);
  const pts = data.map((v, i) => `${((i * (w - 2)) / Math.max(1, data.length - 1) + 1).toFixed(1)},${(hi === lo ? h / 2 : 1 + ((hi - v) / (hi - lo)) * (h - 2)).toFixed(1)}`).join(" ");
  return (
    <svg aria-hidden width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={`shrink-0 ${up ? "text-olive" : "text-red-800"}`}>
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
    x.unit === "pct" ? `${b - a > 0 ? "+" : b - a < 0 ? "−" : ""}${Math.abs(Math.round((b - a) * 100))} bp` : a ? `${pctF.format(((b - a) / a) * 100)}%` : "—";

  const W = 720, H = 220, PL = 8, PR = 8, PT = 14, PB = 24;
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
    const ticks = Array.from({ length: 5 }, (_, i) => t0 + ((t1 - t0) * i) / 4);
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
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={`block h-auto w-full touch-none ${up ? "text-olive" : "text-red-800"}`} role="img"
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
          <text key={i} x={xOf(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"} fontSize={11} className="fill-umber">{dShort.format(t)}</text>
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
  const lab = "text-[11px] text-umber";

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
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
        <button type="button" aria-label={L({ en: "Close chart", id: "Tutup grafik" })} title={L({ en: "Close chart", id: "Tutup grafik" })} className="px-1 text-umber hover:text-ink" onClick={onClose}>×</button>
      </div>

      {err ? (
        <p className="flex aspect-[720/220] items-center justify-center bg-fog/30 px-4 text-center text-sm text-umber">{L({ en: "History unavailable right now.", id: "Riwayat harga sedang tidak tersedia." })}</p>
      ) : !pts ? (
        <p className="flex aspect-[720/220] items-center justify-center bg-fog/20 text-sm text-umber">{L({ en: "Loading chart…", id: "Memuat grafik…" })}</p>
      ) : pts.length < 2 ? (
        <p className="flex aspect-[720/220] items-center justify-center bg-fog/30 px-4 text-center text-sm text-umber">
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
              className={`rounded px-3 py-1 text-[13px] transition-colors duration-150 ${r.id === range ? "relative isolate font-semibold text-on-brass" : "text-umber hover:bg-hover hover:text-ink"}`}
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
