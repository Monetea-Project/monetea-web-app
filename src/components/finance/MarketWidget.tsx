import { LineIcon } from "@/components/LineIcon";
import { Caret } from "../Fold";
import { unfold } from "../../lib/unfold";
import { useCallback, useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";

// Widget PASAR di bawah sidebar: kurs Rupiah, emas & perak dunia per gram, kripto (BTC/ETH), IHSG, dan BI-Rate.
// Data dari server lokal /api/market (server/market.ts) — tiap bagian berdiri sendiri; diperbarui tiap 5 menit, ↻ = sekarang.
export type Quote = { price: number; prev?: number; at: string; change?: number };
export type Section = "fx" | "metal" | "crypto" | "ihsg" | "bi";
export type Market = {
  ok: true;
  fetchedAt: string;
  fx?: Record<"USD" | "SGD" | "EUR", Quote>;
  gold?: Quote;
  silver?: Quote;
  crypto?: { BTC: Quote; ETH: Quote };
  ihsg?: Quote;
  biRate?: { rate: number; prev?: number; date: string };
  stale?: Section[];
};

const T = {
  title: { en: "Market", id: "Pasar" },
  updated: { en: "updated", id: "diperbarui" },
  fx: { en: "Exchange rates", id: "Kurs" },
  metal: { en: "Precious metals /gram", id: "Logam mulia /gram" },
  crypto: { en: "Crypto (24 h)", id: "Kripto (24 jam)" },
  idx: { en: "Index & rate", id: "Indeks & suku bunga" },
  gold: { en: "Gold", id: "Emas" },
  silver: { en: "Silver", id: "Perak" },
  mn: { en: "m", id: "jt" },
  refresh: { en: "Refresh now", id: "Perbarui sekarang" },
  loading: { en: "Loading prices…", id: "Memuat harga…" },
  offline: { en: "Prices unavailable — check the internet connection.", id: "Harga tidak tersedia — periksa koneksi internet." },
  staleOne: { en: "offline — last price", id: "offline — harga terakhir" },
  short: { en: "Sources: ECB · gold-api · CoinGecko · Yahoo* · BI* (*unofficial). Information only.", id: "Sumber: ECB · gold-api · CoinGecko · Yahoo* · BI* (*tidak resmi). Hanya informasi." },
  note: {
    en: "Rates: European Central Bank, daily. Gold & silver: world spot, real-time. Crypto: CoinGecko. IHSG: Yahoo Finance (unofficial). BI-Rate: bi.go.id (unofficial). Information only.",
    id: "Kurs: Bank Sentral Eropa, harian. Emas & perak: spot dunia, real-time. Kripto: CoinGecko. IHSG: Yahoo Finance (tidak resmi). BI-Rate: bi.go.id (tidak resmi). Hanya informasi.",
  },
} as const;

export function MarketWidget({ lang }: { lang: Lang }) {
  const L = (v: { en: string; id: string }) => v[lang];
  const [data, setData] = useState<Market | null>(null);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  // LIPAT (▾/▸ di judul): layar pendek → Pasar tinggal satu baris, Ringkasan dapat ruang; tersimpan
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("finance-market-open") !== "0"; } catch { return true; } });
  const toggle = () => setOpen((o) => { try { localStorage.setItem("finance-market-open", o ? "0" : "1"); } catch { /* abaikan */ } return !o; });
  const load = useCallback(async (force: boolean) => {
    setBusy(true);
    try {
      const r = (await (await fetch(`/api/market${force ? "?refresh=1" : ""}`)).json()) as Market | { ok: false };
      if (r.ok) { setData(r); setErr(false); } else setErr(true);
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load(false);
    const id = setInterval(() => void load(false), 5 * 60_000);
    return () => clearInterval(id);
  }, [load]);

  const loc = lang === "id" ? "id-ID" : "en-GB";
  const num = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
  const num2 = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const time = new Intl.DateTimeFormat(loc, { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
  const day = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", timeZone: "UTC" });
  const pct = new Intl.NumberFormat(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "never" });
  /** ▲/▼ persen: dari `change` (kripto, 24 jam) atau dibanding `prev` */
  const change = (q: Quote) => {
    const c = q.change ?? (q.prev ? ((q.price - q.prev) / q.prev) * 100 : undefined);
    if (c === undefined) return <span className="text-umber">—</span>;
    if (Math.abs(c) < 0.05) return <span className="text-umber">0{lang === "id" ? "," : "."}0%</span>;
    return <span className={c > 0 ? "text-olive" : "text-red-800"}><LineIcon name={c > 0 ? "up" : "down"} size="0.75em" className="mr-0.5 align-baseline!" />{pct.format(c)}%</span>;
  };
  const stale = (s: Section) => data?.stale?.includes(s);
  const juta = (n: number) => `${new Intl.NumberFormat(loc, { maximumFractionDigits: n >= 1e9 ? 1 : 2 }).format(n / 1e6)} ${L(T.mn)}`;

  type Row = { name: string; value: string; right: React.ReactNode; title?: string };
  const groups: { key: Section; label: string; rows: Row[] }[] = [];
  if (data?.fx) groups.push({ key: "fx", label: L(T.fx), rows: (["USD", "SGD", "EUR"] as const).map((c) => ({ name: `${c} → IDR`, value: num.format(data.fx![c].price), right: change(data.fx![c]) })) });
  if (data?.gold && data.silver) groups.push({ key: "metal", label: L(T.metal), rows: [{ name: L(T.gold), value: num.format(data.gold.price), right: change(data.gold) }, { name: L(T.silver), value: num.format(data.silver.price), right: change(data.silver) }] });
  if (data?.crypto) groups.push({ key: "crypto", label: L(T.crypto), rows: (["BTC", "ETH"] as const).map((c) => ({ name: c, value: juta(data.crypto![c].price), right: change(data.crypto![c]), title: `Rp ${num.format(data.crypto![c].price)}` })) });
  const idxRows: Row[] = [];
  if (data?.ihsg) idxRows.push({ name: "IHSG", value: num2.format(data.ihsg.price), right: change(data.ihsg) });
  if (data?.biRate) {
    const b = data.biRate;
    const d = b.prev !== undefined ? b.rate - b.prev : 0;
    idxRows.push({
      name: "BI-Rate",
      title: `BI-Rate ${num2.format(b.rate)}% · ${day.format(Date.parse(`${b.date}T00:00:00Z`))}`,
      value: `${num2.format(b.rate)}%`,
      right: d ? <span className={d > 0 ? "text-red-800" : "text-olive"}><LineIcon name={d > 0 ? "up" : "down"} size="0.75em" className="mr-0.5 align-baseline!" />{num2.format(Math.abs(d))}</span> : <span className="text-umber">—</span>,
    });
  }
  if (idxRows.length) groups.push({ key: data?.ihsg ? "ihsg" : "bi", label: L(T.idx), rows: idxRows });

  // menempel di BAWAH sidebar (mt-auto; aside = flex kolom, lihat Shell.tsx) — garis pemisah di atas, bukan di bawah
  return (
    <section className={`mt-auto shrink-0 border-t border-fog ${open ? "pb-3" : ""}`}>
      <h2 className="flex items-center justify-between px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-umber">
        <button type="button" onClick={(e) => { const h = e.currentTarget.closest("h2"); unfold(h, toggle, open && h?.nextElementSibling ? [h.nextElementSibling] : []); }} aria-expanded={open} data-market-toggle className="flex min-w-0 items-center gap-1 uppercase tracking-wider hover:text-ink">
          <Caret open={open} className="w-3" />
          <span className="truncate">{`${L(T.title)}${data ? ` · ${L(T.updated)} ${time.format(new Date(data.fetchedAt))}` : ""}`}</span>
        </button>
        <button type="button" onClick={() => void load(true)} disabled={busy} title={L(T.refresh)} aria-label={L(T.refresh)} className={`text-sm font-normal normal-case hover:text-ink disabled:opacity-40 ${busy ? "animate-spin" : ""}`}><LineIcon name="refresh" /></button>
      </h2>
      <div className={`px-4 text-[13px] ${open ? "" : "hidden"}`} data-market>
        {!data && <p className="text-umber">{err ? L(T.offline) : L(T.loading)}</p>}
        {groups.map((g, i) => (
          <div key={g.key} className={i ? "mt-2" : ""}>
            <p className="mb-0.5 flex items-baseline justify-between text-[10px] uppercase tracking-wider text-umber/80">
              <span>{g.label}</span>
              {(stale(g.key) || (g.key === "ihsg" && stale("bi"))) && <span className="normal-case tracking-normal text-brass">{L(T.staleOne)}</span>}
            </p>
            <dl className="grid grid-cols-[1fr_auto_auto] items-baseline gap-x-2 gap-y-0.5 tabular-nums">
              {g.rows.map((r) => (
                <div key={r.name} className="contents">
                  <dt className="truncate text-umber" title={r.title}>{r.name}</dt>
                  <dd className="text-right" title={r.title}>{r.value}</dd>
                  <dd className="w-14 text-right text-xs">{r.right}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        {data && <p className="mt-2 text-[11px] leading-snug text-umber/80" title={L(T.note)}>{L(T.short)}</p>}
      </div>
    </section>
  );
}
