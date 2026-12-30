import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LineIcon } from "@/components/LineIcon";
import { DateField, OPTION, Select } from "@/components/Picker";
import { Segmented } from "@/components/Segmented";
import { Sheet } from "@/components/Sheet";
import { RupiahInput } from "@/components/finance/RupiahInput";
import { parseRupiah, type FinanceTx } from "@/lib/finance";
import { addPlain, applyNav, autoPriced, buyFund, confirmUnits, editMove, editOpening, GOLD_AUTO, GOLD_OWN, holdFund, kindOf, MANUAL_FUND, matchUnits, parseUnits, sellFund, setPrice, STOCK, switchFund, UNIT_EPS, type FundBook, type FundBooks, type FundError, type FundProduct, type FundResult, type HoldingKind } from "@/lib/finance-fund";
import { fundList, fundNavs, SOURCE_NAME, type Fund, type FundList } from "@/lib/fund-source";
import { LANG_HTML } from "@/lib/i18n";
import type { Market } from "../../../server/market.ts";

// PORTOFOLIO di tab Investasi: baris alat (tambah, perbarui harga, pembelian yang menunggu unit) + formulirnya.
// Reksadana per unit, emas per gram, saham per lembar, dan aset lain yang cuma punya saldo.
// Hitungan di src/lib/finance-fund.ts, sumber NAB di src/lib/fund-source.ts.

export type FundProps = {
  /** "YYYY-MM-DD" hari ini (WIB) */
  today: string;
  /** buku unit tiap pos reksadana s.d. bulan ini */
  books: Map<string, FundBook>;
  /** pos kas untuk sumber / tujuan uang */
  cash: { pid: string; name: string; label: string; amount: number }[];
  /** pos investasi yang saldonya masih diketik (belum dihitung per satuan) */
  manual: { pid: string; label: string; name: string; sub: string; category: string; amount: number; /** "" / 0 = tidak ada */ matures: string; rate: number }[];
  nameOf: (pid: string) => string;
  /** unit & modal yang diketik saat pos mulai dicatat (null = posnya mulai dari pembelian) */
  opening: (pid: string) => { ym: string; units: number; cost: number } | null;
  /** bulan sesudah `ym` yang unitnya sudah dicocokkan */
  matchedAfter: (pid: string, ym: string) => string | undefined;
  /** jalankan perubahan pada data TERBARU; hasil = galat, atau null bila berhasil */
  apply: (fn: (b: FundBooks) => FundResult) => FundError | null;
  money: (n: number) => string;
  dateLabel: (iso: string) => string;
};
export type FundAct = { on: "add"; link?: string } | { on: "buy" | "sell" | "match" | "nav" | "switch" | "opening"; pid: string } | { on: "income" | "redeem" | "terms"; pid: string } | { on: "confirm"; pid: string; tx: FinanceTx } | { on: "edit"; pid: string; tx: FinanceTx; units: number };
type Txt = { en: string; id: string };

const WORD: Record<HoldingKind, { unit: Txt; price: Txt }> = {
  fund: { unit: { en: "units", id: "unit" }, price: { en: "NAV per unit", id: "NAB per unit" } },
  gold: { unit: { en: "grams", id: "gram" }, price: { en: "Price per gram", id: "Harga per gram" } },
  stock: { unit: { en: "shares", id: "lembar" }, price: { en: "Price per share", id: "Harga per lembar" } },
};
/** harga emas per gram (rupiah) dari widget Pasar; gagal atau basi → galat */
async function goldPrice(force = false): Promise<number> {
  const r = (await (await fetch(`/api/market${force ? "?refresh=1" : ""}`)).json()) as Market | { ok: false };
  if (!r.ok || !r.gold || r.stale?.includes("metal")) throw new Error("harga emas tidak tersedia");
  return r.gold.price;
}

export function useFundText() {
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  const units = new Intl.NumberFormat(loc, { maximumFractionDigits: 4 });
  return { word: (k: HoldingKind) => { const w = WORD[k]; return { unit: lang === "id" ? w.unit.id : w.unit.en, price: lang === "id" ? w.price.id : w.price.en }; }, L: (v: Txt) => (lang === "id" ? v.id : v.en), units: (n: number) => units.format(n) };
}
export const newId = () => crypto.randomUUID().slice(0, 12);
export type FormError = FundError | "cashName" | "cashBalance" | "to" | "unitsIn" | "rate";
export const ERR: Record<FormError, Txt> = {
  rate: { en: "Fill in a number from 0 to 100.", id: "Isi angka 0 sampai 100." },
  to: { en: "Choose a different fund to switch into.", id: "Pilih produk tujuan yang berbeda." },
  unitsIn: { en: "Fill in a number more than 0, or leave it empty.", id: "Isi dengan angka lebih dari 0, atau kosongkan." },
  cashName: { en: "Fill in the account name.", id: "Isi nama rekeningnya." },
  cashBalance: { en: "Fill in the balance. Use 0 if it was empty.", id: "Isi saldonya. Tulis 0 bila kosong." },
  product: { en: "Fill in the holding name.", id: "Isi nama posnya." },
  date: { en: "That date is before this holding was first recorded.", id: "Tanggal itu sebelum pos ini mulai dicatat." },
  price: { en: "Fill in the price, more than 0.", id: "Isi harganya, lebih dari 0." },
  amount: { en: "Fill in the amount, more than 0.", id: "Isi nominalnya, lebih dari 0." },
  cash: { en: "Choose the cash account.", id: "Pilih pos kasnya." },
  units: { en: "Fill in a number more than 0.", id: "Isi dengan angka lebih dari 0." },
  tooMany: { en: "That is more than you hold.", id: "Jumlahnya lebih banyak dari yang Anda pegang." },
  gone: { en: "This holding is closed or has changed. Close this form and try again.", id: "Pos ini sudah ditutup atau berubah. Tutup formulir ini lalu coba lagi." },
};
const shariaText = (s: boolean | null | undefined): Txt =>
  s === true ? { en: "Sharia", id: "Syariah" } : s === false ? { en: "Not sharia", id: "Bukan syariah" } : { en: "Sharia status unknown", id: "Status syariah belum diketahui" };
export function ShariaTag({ value }: { value: boolean | null | undefined }) {
  const { L } = useFundText();
  return <span className={value === true ? "font-medium text-olive" : "text-umber"}>{L(shariaText(value))}</span>;
}
export const field = "w-full rounded-lg border border-fog bg-paper px-3 py-2 text-base text-ink";
const nowUnits = (b: FundBook | undefined, today: string) => b?.months.find((m) => m.ym === today.slice(0, 7)) ?? b?.months.at(-1);

/** Ambil harga terbaru semua pos yang harganya otomatis: NAB reksadana dan emas. */
export function useNavRefresh({ books, today, apply }: Pick<FundProps, "books" | "today" | "apply">) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "fail">("idle");
  /** hasil pengecekan terakhir lewat tombol: jam, dan apakah ada NAB baru */
  const [checked, setChecked] = useState<{ at: number; news: boolean } | null>(null);
  const ref = useRef({ books, apply, today });
  ref.current = { books, apply, today };
  const run = useCallback(async (force = false) => {
    const day = ref.current.today;
    // harga emas bergerak terus: cukup sekali sehari, supaya tiap buka halaman tidak menyimpan (dan menyinkronkan) angka baru
    const ids = [...ref.current.books].filter(([, b]) => autoPriced(b.id) && (b.id !== GOLD_AUTO || force || nowUnits(b, day)?.navDate !== day));
    if (!ids.length) return;
    setState("busy");
    setChecked(null);
    // lewat tombol: tahan sebentar supaya terlihat sedang bekerja walau jawabannya datang seketika
    const seen = force ? new Promise((r) => setTimeout(r, 600)) : null;
    let news = false;
    let gold: Promise<number> | undefined;
    const got = await Promise.all(ids.map(([pid, b]) => (b.id === GOLD_AUTO ? (gold ??= goldPrice(force)).then((nav) => [{ date: day, nav }]) : fundNavs(b.id, force)).then((navs) => ({ pid, navs }), () => null)));
    await seen;
    const ok = got.filter((g) => g !== null);
    if (ok.length) ref.current.apply((b) => {
      const month = ref.current.today.slice(0, 7);
      const balances = ok.reduce((list, g) => applyNav(list, g.pid, g.navs, month), b.balances);
      news = balances !== b.balances;
      return news ? { ...b, balances } : b;
    });
    if (force) setChecked({ at: Date.now(), news });
    setState(ok.length === ids.length ? "done" : "fail");
  }, []);
  // otomatis saat halaman dibuka dan saat produk bertambah
  const key = [...books].map(([pid, b]) => pid + b.id).sort().join();
  useEffect(() => { void run(); }, [key, run]);
  return { state, run, checked };
}

export function FundBar({ books, manual, today, dateLabel, money, nameOf, nav, onAct }: FundProps & { nav: ReturnType<typeof useNavRefresh>; onAct: (a: FundAct) => void }) {
  const { L } = useFundText();
  const waiting = [...books].flatMap(([pid, b]) => b.waiting.map((t) => ({ t, pid }))).sort((a, b) => a.t.date.localeCompare(b.t.date));
  // jatuh tempo: yang sudah lewat, dan yang tinggal 30 hari
  const ripe = manual.filter((m) => m.matures && m.amount > 0 && Date.parse(m.matures) - Date.parse(today) <= 30 * 86400_000).sort((a, b) => a.matures.localeCompare(b.matures));
  const dates = [...books.values()].filter((b) => kindOf(b.id) === "fund" && (nowUnits(b, today)?.units ?? 0) > 0).map((b) => nowUnits(b, today)?.navDate ?? "").filter(Boolean).sort();
  const auto = [...books.values()].some((b) => autoPriced(b.id));
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-umber" aria-live="polite">
          {nav.state === "busy" ? L({ en: "Updating prices…", id: "Memperbarui harga…" })
            : nav.state === "fail" ? <span className="text-red-800">{L({ en: "Some prices could not be updated. The last known price is used.", id: "Sebagian harga gagal diperbarui. Nilai memakai harga terakhir." })}</span>
            : <>
                {dates.length > 0 && L({ en: "Fund NAV as of {d}", id: "NAB reksadana per {d}" }).replace("{d}", dateLabel(dates[0]))}
                {nav.checked && <span className="block text-ink">{(nav.checked.news ? L({ en: "Prices updated. Checked at {t}.", id: "Harga diperbarui. Dicek pukul {t}." }) : L({ en: "Already the latest from the source. Checked at {t}.", id: "Sudah yang terbaru dari sumbernya. Dicek pukul {t}." })).replace("{t}", new Date(nav.checked.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }))}</span>}
              </>}
        </p>
        <div className="flex flex-wrap gap-2">
          {auto && <button type="button" className="btn" disabled={nav.state === "busy"} onClick={() => void nav.run(true)}>{nav.state === "busy" ? L({ en: "Updating…", id: "Memperbarui…" }) : L({ en: "Update prices", id: "Perbarui harga" })}</button>}
          <button type="button" className="btn btn-brass" onClick={() => onAct({ on: "add" })}>{L({ en: "Add to portfolio", id: "Tambah portofolio" })}</button>
        </div>
      </div>
      {ripe.length > 0 && (
        <section className="rounded-xl border border-fog px-4 py-3">
          <h2 className="text-sm font-semibold">{L({ en: "Maturing", id: "Jatuh tempo" })}</h2>
          <ul>
            {ripe.map((m) => (
              <li key={m.pid} className="flex flex-wrap items-center justify-between gap-3 border-t border-fog py-2 first:border-t-0">
                <p className="min-w-0 text-sm">
                  {m.label}
                  <span className={`block text-xs tabular-nums ${m.matures < today ? "text-red-800" : "text-umber"}`}>{dateLabel(m.matures)} · {money(m.amount)}</span>
                </p>
                <div className="flex shrink-0 gap-2">
                  <button type="button" className="btn" onClick={() => onAct({ on: "terms", pid: m.pid })}>{L({ en: "Extend", id: "Perpanjang" })}</button>
                  <button type="button" className="btn" onClick={() => onAct({ on: "redeem", pid: m.pid })}>{L({ en: "Redeem", id: "Cairkan" })}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {waiting.length > 0 && (
        <section className="rounded-xl border border-fog px-4 py-3">
          <h2 className="text-sm font-semibold">{L({ en: "Waiting for units", id: "Menunggu unit" })}</h2>
          <ul>
            {waiting.map(({ t, pid }) => {
              const buy = t.to === pid, moved = books.has(t.from ?? "") && books.has(t.to ?? "");
              return (
                <li key={t.id + pid} className="flex items-center justify-between gap-3 border-t border-fog py-2 first:border-t-0">
                  <p className="min-w-0 text-sm">
                    {nameOf(pid)}
                    <span className="block text-xs text-umber tabular-nums">{moved ? (buy ? L({ en: "Switched in", id: "Pindah masuk" }) : L({ en: "Switched out", id: "Pindah keluar" })) : buy ? L({ en: "Bought", id: "Beli" }) : L({ en: "Sold", id: "Jual" })} {dateLabel(t.date)} · {money(t.amount)}</span>
                  </p>
                  <button type="button" className="btn shrink-0" onClick={() => onAct({ on: "confirm", pid, tx: t })}>{L({ en: "Enter units", id: "Isi unit" })}</button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/** `error` = pesan galat kolom ini, menggantikan petunjuknya */
export function Field({ label, hint, warn, error, children }: { label: string; hint?: ReactNode; warn?: boolean; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-umber">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1 block text-xs font-medium text-red-800">{error}</span>
        : hint && <span className={`mt-1 block text-xs tabular-nums ${warn ? "text-red-800" : "text-umber"}`} aria-live="polite">{hint}</span>}
    </label>
  );
}

type Tab = HoldingKind | "other";
const TABS: { value: Tab; label: Txt }[] = [
  { value: "fund", label: { en: "Mutual fund", id: "Reksadana" } },
  { value: "gold", label: { en: "Gold", id: "Emas" } },
  { value: "stock", label: { en: "Shares", id: "Saham" } },
  { value: "other", label: { en: "Other", id: "Lainnya" } },
];
/** saran jenis di tab Lainnya; bebas diketik yang lain */
const KINDS: Txt[] = [{ en: "Deposit", id: "Deposito" }, { en: "Sukuk / SBN", id: "Sukuk / SBN" }, { en: "Bonds", id: "Obligasi" }, { en: "Crypto", id: "Kripto" }, { en: "Pension fund", id: "Dana Pensiun" }];
const guess = (m: { name: string; sub: string; category: string } | undefined): Tab => {
  const s = m ? `${m.name} ${m.sub} ${m.category}`.toLowerCase() : "";
  return /emas|gold|logam/.test(s) ? "gold" : /saham|stock|share/.test(s) && !/reksa/.test(s) ? "stock" : "fund";
};

/** Formulir portofolio: menambah (semua jenis, pop-up besar) dan tindakan pada satu pos. Angka yang diketik selalu ditampilkan ulang supaya salah titik/koma langsung terlihat. */
export function FundSheet({ act, onClose, ...p }: FundProps & { act: FundAct; onClose: () => void }) {
  const { L, units: uf, word } = useFundText();
  const adding = act.on === "add";
  const link = adding ? act.link : undefined;
  const linked = p.manual.find((m) => m.pid === link);
  const [target, setTarget] = useState(link ?? ""); // tambah: "" = pos baru
  const pid = adding ? target || undefined : act.pid;
  const first = act.on === "opening" ? p.opening(act.pid) : null;
  const plainNum = (n: number) => String(n).replace(".", ",");
  const book = pid ? p.books.get(pid) : undefined;
  const now = nowUnits(book, p.today);
  const catOf = (t: Tab) => (t === "gold" ? L({ en: "Precious metal", id: "Logam Mulia" }) : t === "stock" ? L({ en: "Shares", id: "Saham" }) : "");
  const [tab, setTab] = useState<Tab>(() => guess(linked));
  const [product, setProduct] = useState<FundProduct | null>(null);
  const [mode, setMode] = useState<"buy" | "own">("buy");
  const switching = act.on === "switch";
  const [name, setName] = useState(linked?.name ?? "");
  const [sub, setSub] = useState(linked?.sub ?? "");
  const [category, setCategory] = useState(linked?.category || catOf(guess(linked)));
  const [date, setDate] = useState(p.today);
  const [cash, setCash] = useState(p.cash.length === 1 ? p.cash[0].pid : "");
  const [amount, setAmount] = useState(act.on === "edit" ? act.tx.amount.toLocaleString("id-ID") : first ? first.cost.toLocaleString("id-ID") : "");
  const [units, setUnits] = useState(act.on === "edit" ? plainNum(act.units) : first ? plainNum(first.units) : "");
  const [unitsIn, setUnitsIn] = useState(""); // pindah produk: unit yang masuk
  const [picking, setPicking] = useState(false); // pindah produk: sedang mencari produk lain
  const [navText, setNavText] = useState("");
  const [priceBy, setPriceBy] = useState<"auto" | "own">(book?.id === GOLD_OWN ? "own" : "auto"); // harga emas
  const [gold, setGold] = useState<number | "fail" | null>(null);
  const [matures, setMatures] = useState("");
  const [rate, setRate] = useState("");
  const rateNum = rate.trim() ? parseUnits(rate) : 0;
  const [err, setErr] = useState<FormError[]>([]);
  const [cashName, setCashName] = useState("");
  const [cashBalance, setCashBalance] = useState("");
  // pesan bisa berada di luar bagian yang terlihat: gulir ke yang pertama
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (err.length) form.current?.querySelector("[role=alert]")?.scrollIntoView({ block: "center" }); }, [err]);
  const say = (...x: FormError[]) => { const hit = err.find((e) => x.includes(e)); return hit && L(ERR[hit]); };

  const kind: HoldingKind = adding ? (tab === "other" ? "fund" : tab) : kindOf(book?.id);
  const plain = adding && tab === "other";
  const w = word(kind);
  const wantGold = kind === "gold" && (adding || act.on === "nav");
  useEffect(() => { if (wantGold) goldPrice().then(setGold, () => setGold("fail")); }, [wantGold]);

  const rp = parseRupiah(amount);
  const u = parseUnits(units);
  const typed = kind === "fund" ? parseUnits(navText) : parseRupiah(navText);
  const nav = kind === "gold" && priceBy === "auto" ? (typeof gold === "number" ? gold : NaN) : typed;
  // pos yang dipilih: sudah dihitung per satuan → pembelian berikutnya; masih saldo manual → dilengkapi (jumlah & modal total).
  // Tab Lainnya: pos yang dipilih selalu mendapat setoran tambahan.
  const more = adding && !!target && (plain || p.books.has(target));
  const linking = adding && !!target && !more;
  const own = linking || (adding && !more && mode === "own");
  const refNav = adding && !more ? (kind === "fund" ? product?.nav ?? (nav > 0 ? nav : undefined) : nav > 0 ? nav : undefined) : now?.nav;
  const cashPos = p.cash.find((c) => c.pid === cash);
  const same = [...p.books].filter(([, b]) => (kind === "fund" ? !!product && product.id !== MANUAL_FUND && b.id === product.id : kindOf(b.id) === kind)).map(([x]) => x);
  const choose = (f: FundProduct) => {
    const has = f.id !== MANUAL_FUND && [...p.books].find(([, b]) => b.id === f.id)?.[0];
    if (switching) {
      setPicking(false); setProduct(has ? null : f); setTarget(has && has !== pid ? has : "");
      return setErr(has === pid ? ["to"] : []);
    }
    setProduct(f); setErr([]); setName(f.name); setCategory(f.category);
    if (!link) setTarget(has || "");
  };
  const openTab = (t: Tab) => {
    setTab(t); setErr([]); setProduct(null); setUnits(""); setNavText("");
    if (link) return setCategory(linked?.category || catOf(t));
    setTarget(""); setName(""); setSub(""); setCategory(catOf(t));
  };
  const pickTarget = (x: string) => {
    setTarget(x); setErr([]);
    const m = p.manual.find((y) => y.pid === x);
    if (m) { setSub(m.sub); if (kind !== "fund") { setName(m.name); setCategory(m.category || catOf(tab)); } }
  };
  const selling = act.on === "sell" || ((act.on === "confirm" || act.on === "edit") && act.tx.from === act.pid);
  const moved = (act.on === "confirm" || act.on === "edit") && p.books.has(act.tx.from ?? "") && p.books.has(act.tx.to ?? "");
  const askAmount = act.on === "buy" || act.on === "sell" || adding || switching || act.on === "edit" || act.on === "opening";
  const later = act.on === "edit" ? p.matchedAfter(act.pid, act.tx.date.slice(0, 7)) : first && pid ? p.matchedAfter(pid, first.ym) : undefined;
  const uIn = parseUnits(unitsIn);
  const navIn = target ? nowUnits(p.books.get(target), p.today)?.nav : product?.nav;
  const oddIn = uIn > 0 && rp > 0 && !!navIn && Math.abs(rp / uIn / navIn - 1) > 0.15;
  const askUnits = act.on !== "nav" && !plain;
  const askCash = act.on === "buy" || act.on === "sell" || (adding && !own);
  const askPrice = act.on === "nav" || (adding && !plain && !more && (kind !== "fund" || product?.id === MANUAL_FUND));
  // belum punya rekening sama sekali → dibuat sekalian di formulir ini
  const newCash = askCash && !p.cash.length;
  const cashAfter = (newCash ? parseRupiah(cashBalance) : cashPos?.amount ?? 0) + (act.on === "sell" ? rp : -rp);
  // reksadana baru masuk 1–3 hari setelah dibayar; emas dan saham jumlahnya langsung diketahui
  const optionalUnits = kind === "fund" && (act.on === "buy" || (adding && !own));

  // harga tersirat jauh dari harga terakhir → kemungkinan salah titik/koma (emas & saham: ada selisih harga jual-beli)
  const paid = act.on === "confirm" ? act.tx.amount : own || act.on === "opening" ? 0 : rp;
  const implied = u > 0 && paid > 0 && act.on !== "match" ? paid / u : 0;
  const odd = implied > 0 && !!refNav && Math.abs(implied / refNav - 1) > (kind === "fund" ? 0.15 : 0.3);
  const each = (n: number) => uf(kind === "fund" ? n : Math.round(n));
  const lots = kind === "stock" && u >= 100 && u % 100 === 0 ? ` (${uf(u / 100)} lot)` : "";
  const unitHint = units.trim() && !(u >= 0) ? L({ en: "Not a number", id: "Bukan angka" })
    : odd ? L({ en: "= {u} {w}. That makes the price {n} each, far from the latest {r}. Check the dots and commas.", id: "= {u} {w}. Harganya jadi {n} per {w}, jauh dari harga terakhir {r}. Periksa titik dan komanya." }).replace("{u}", uf(u)).replaceAll("{w}", w.unit).replace("{n}", each(implied)).replace("{r}", uf(refNav!))
    : u >= 0 ? `= ${uf(u)} ${w.unit}${lots}${implied ? ` · ${w.price} ${each(implied)}` : ""}`
    : optionalUnits ? L({ en: "Leave empty while the order is still processing.", id: "Kosongkan bila pembeliannya masih diproses." })
    : kind === "stock" ? L({ en: "1 lot = 100 shares.", id: "1 lot = 100 lembar." })
    : L({ en: "Copy it from your investment app.", id: "Salin dari aplikasi investasi Anda." });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ts = new Date().toISOString();
    // semua kolom yang kurang ditandai sekaligus
    const miss: FormError[] = [];
    const base = { name, category: category.trim(), sub, ...(nav > 0 ? { nav, navDate: p.today } : {}) };
    const prod: FundProduct | null = kind === "gold" ? { ...base, id: priceBy === "auto" ? GOLD_AUTO : GOLD_OWN } : kind === "stock" ? { ...base, id: STOCK }
      : product && { ...product, ...(product.id === MANUAL_FUND ? base : { name, sub, category: category.trim() }) };
    if (adding && !more && !name.trim()) miss.push("product");
    if (newCash) {
      if (!cashName.trim()) miss.push("cashName");
      if (!cashBalance.trim()) miss.push("cashBalance");
    } else if (askCash && !cash) miss.push("cash");
    if (askAmount && !(rp > 0)) miss.push("amount");
    if (switching && !target && !product?.name.trim()) miss.push("to");
    if (switching && unitsIn.trim() && !(uIn > 0)) miss.push("unitsIn");
    if (askPrice && !(nav > 0) && !(adding && kind === "fund")) miss.push("price");
    if (askUnits && (units.trim() || !optionalUnits) && !(act.on === "match" ? u >= 0 : u > 0)) miss.push("units");
    if (plain && !more && !(rateNum >= 0 && rateNum <= 100)) miss.push("rate");
    if (miss.length) return setErr(miss);
    const common = { id: newId(), ts, date, account: newCash ? cashName.trim() : cashPos?.name, amount: rp };
    const cashPid = newCash ? newId() : cash;
    const label = adding && !more ? [name.trim(), kind === "fund" && !plain ? "" : sub.trim()].filter(Boolean).join(" · ") : p.nameOf(pid ?? "");
    const buyNote = `${plain && more ? L({ en: "Deposit to", id: "Setor ke" }) : L({ en: "Buy", id: "Beli" })} ${label}`;
    const created = newId();
    const r = p.apply((b0) => {
      const b: FundBooks = newCash ? { ...b0, balances: [...b0.balances, { id: cashPid, pid: cashPid, ym: date.slice(0, 7), kind: "asset", group: "current", name: cashName.trim(), sub: "", category: "", amount: parseRupiah(cashBalance) }] } : b0;
      if (plain) return addPlain(b, { ...common, ...(own ? { date: p.today } : {}), pid: target || undefined, newPid: created, name, sub, category, from: own ? undefined : cashPid, note: buyNote, matures, rate: rateNum });
      if (adding) return own
        ? holdFund(b, { pid: target || undefined, newPid: created, product: prod!, ym: p.today.slice(0, 7), units: u, cost: rp })
        : buyFund(b, { ...common, pid: target || undefined, newPid: created, product: prod!, from: cashPid, units: units.trim() ? u : undefined, note: buyNote });
      if (act.on === "buy") return buyFund(b, { ...common, pid, newPid: "", from: cashPid, units: units.trim() ? u : undefined, note: buyNote });
      if (act.on === "sell") return sellFund(b, { ...common, pid: pid!, to: cashPid, units: u, note: `${L({ en: "Sell", id: "Jual" })} ${label}` });
      if (act.on === "switch") return switchFund(b, { id: common.id, ts, pid: act.pid, toPid: target || undefined, newPid: created, product: product ?? undefined, date, amount: rp, units: u, unitsIn: unitsIn.trim() ? uIn : undefined, note: `${L({ en: "Switch to", id: "Pindah ke" })} ${target ? p.nameOf(target) : product!.name}` });
      if (act.on === "edit") return editMove(b, { txId: act.tx.id, pid: act.pid, units: u, amount: rp });
      if (act.on === "opening") return editOpening(b, { pid: act.pid, units: u, cost: rp });
      if (act.on === "confirm") return confirmUnits(b, act.tx.id, u, act.pid);
      if (act.on === "match") return matchUnits(b, pid!, p.today.slice(0, 7), u);
      return setPrice(b, { pid: pid!, nav, date: p.today, id: kind === "gold" ? (priceBy === "auto" ? GOLD_AUTO : GOLD_OWN) : undefined });
    });
    if (r) setErr([r]); else onClose();
  };

  const title = adding ? (link ? L({ en: "Complete the details", id: "Lengkapi detail" }) : L({ en: "Add to portfolio", id: "Tambah portofolio" }))
    : act.on === "buy" ? L({ en: "Buy more", id: "Beli lagi" }) : act.on === "sell" ? L({ en: "Sell", id: "Jual" })
    : act.on === "switch" ? L({ en: "Switch fund", id: "Pindah produk" }) : act.on === "edit" ? L({ en: "Edit record", id: "Ubah catatan" }) : act.on === "opening" ? L({ en: "Edit starting amount", id: "Ubah angka awal" })
    : act.on === "confirm" ? L({ en: "Enter units", id: "Isi unit" }) : act.on === "match" ? L({ en: "Match {u}", id: "Cocokkan {u}" }).replace("{u}", w.unit) : L({ en: "Price", id: "Harga" });

  const tabs = adding && (
    <div className="mb-5 space-y-2">
      <Segmented full label={L({ en: "Type of investment", id: "Jenis investasi" })} value={tab} onChange={openTab} options={TABS.filter((t) => !link || t.value !== "other").map((t) => ({ value: t.value, label: L(t.label) }))} />
      {linked && <p className="text-sm">{L({ en: "{n} is now a typed balance of {x}. Fill in the details and its value is worked out for you.", id: "{n} sekarang masih saldo yang diketik, {x}. Isi detailnya, lalu nilainya dihitung sendiri." }).replace("{n}", linked.label).replace("{x}", p.money(linked.amount))}</p>}
    </div>
  );
  if (adding && tab === "fund" && !product) return <Sheet large title={title} onClose={onClose}>{tabs}<FundPicker onPick={choose} /></Sheet>;

  if (switching && picking) return <Sheet large title={L({ en: "Switch into", id: "Pindah ke" })} onClose={() => setPicking(false)}><FundPicker onPick={choose} /></Sheet>;

  const diff = act.on === "match" && now && u >= 0 ? u - now.units : 0;
  const pickPriceBy = (
    <Segmented full label={L({ en: "Gold price", id: "Harga emas" })} value={priceBy} onChange={(v) => { setPriceBy(v); setErr([]); }}
      options={[{ value: "auto", label: L({ en: "Automatic", id: "Otomatis" }) }, { value: "own", label: L({ en: "Type it in", id: "Isi sendiri" }) }]} />
  );
  const price = askPrice && (kind === "gold" ? (
    <div className="space-y-2">
      <p className="text-xs text-umber">{w.price}</p>
      {pickPriceBy}
      {priceBy === "auto" ? (
        <p className="text-sm">
          {gold === null ? L({ en: "Loading the gold price…", id: "Memuat harga emas…" })
            : gold === "fail" ? <span role={say("price") ? "alert" : undefined} className="text-red-800">{L({ en: "The gold price could not be loaded. Choose Type it in.", id: "Harga emas gagal dimuat. Pilih Isi sendiri." })}</span>
            : <><b className="tabular-nums">{p.money(gold)}</b> {L({ en: "world market price, updated once a day. BSI, Antam, and others use their own price, so the value can differ from their app.", id: "harga pasar dunia, diperbarui sekali sehari. BSI, Antam, dan lainnya memakai harga sendiri, jadi nilainya bisa berbeda dari aplikasi mereka." })}</>}
        </p>
      ) : (
        <Field label={L({ en: "Buyback price in your app", id: "Harga jual kembali di aplikasi Anda" })} error={say("price")} hint={L({ en: "Update it whenever you want the value to match.", id: "Perbarui kapan pun Anda ingin nilainya cocok lagi." })}><RupiahInput className={field} placeholder="0" value={navText} onChange={setNavText} /></Field>
      )}
    </div>
  ) : (
    <Field label={kind === "stock" ? L({ en: "Price per share now", id: "Harga per lembar sekarang" }) : L({ en: "Latest NAV per unit", id: "NAB per unit terakhir" })} error={say("price")}
      hint={kind === "stock" ? L({ en: "Not updated automatically. Type the new price now and then.", id: "Tidak diperbarui otomatis. Ketik harga barunya sesekali." }) : nav > 0 ? `= ${uf(nav)}` : undefined}>
      {kind === "stock" ? <RupiahInput className={field} placeholder="0" value={navText} onChange={setNavText} /> : <input className={field} inputMode="decimal" value={navText} onChange={(e) => setNavText(e.target.value)} />}
    </Field>
  ));

  // ringkasan yang akan dicatat
  const value = plain || !(u > 0) ? (own && !plain ? 0 : rp) : refNav ? Math.round(u * refNav) : rp;
  const gain = !plain && u > 0 && rp > 0 && refNav ? value - rp : null;
  const facts: [string, ReactNode][] = [
    [L({ en: "Holding", id: "Pos" }), more ? p.nameOf(target) : [name.trim(), sub.trim()].filter(Boolean).join(" · ") || "—"],
    [L({ en: "Category", id: "Kategori" }), more ? null : category.trim() || "—"],
    [L({ en: "Amount held", id: "Jumlah" }), plain ? null : u > 0 ? `${uf(u)} ${w.unit}${lots}` : optionalUnits && rp > 0 ? L({ en: "Waiting for units", id: "Menunggu unit" }) : "—"],
    [w.price, plain ? null : refNav ? uf(refNav) : "—"],
    [L({ en: "Capital", id: "Modal" }), rp > 0 ? p.money(rp) : "—"],
    [L({ en: "Value now", id: "Nilai sekarang" }), value > 0 ? p.money(value) : "—"],
    [L({ en: "Matures on", id: "Jatuh tempo" }), plain && !more && matures ? p.dateLabel(matures) : null],
    [L({ en: "Gain / loss", id: "Untung / rugi" }), gain === null ? null : <span className={gain < 0 ? "text-red-800" : gain > 0 ? "text-olive" : ""}>{gain > 0 ? "+" : gain < 0 ? "−" : ""}{p.money(Math.abs(gain))}</span>],
    [L({ en: "{c} afterwards", id: "{c} setelahnya" }).replace("{c}", newCash ? cashName.trim() || L({ en: "Cash", id: "Kas" }) : cashPos?.name ?? ""), askCash && (newCash ? cashBalance.trim() : cashPos) && rp > 0 ? <span className={cashAfter < 0 ? "text-red-800" : ""}>{cashAfter < 0 ? "−" : ""}{p.money(Math.abs(cashAfter))}</span> : null],
  ];

  const body = (
    <>
      {adding ? (tab === "fund" && (
        <div className="flex items-start justify-between gap-3 border-b border-fog pb-3">
          <div className="min-w-0">
            <p className="font-semibold">{product!.id === MANUAL_FUND ? L({ en: "Fund not on the list", id: "Produk di luar daftar" }) : product!.name}</p>
            {product!.id !== MANUAL_FUND && <p className="mt-0.5 text-xs text-umber">{product!.category} · <ShariaTag value={product!.sharia} />{product!.nav && <span className="tabular-nums"> · {L({ en: "NAV", id: "NAB" })} {uf(product!.nav)} ({p.dateLabel(product!.navDate!)})</span>}</p>}
          </div>
          <button type="button" className="text-btn shrink-0" onClick={() => { setProduct(null); setErr([]); }}>{L({ en: "Change", id: "Ganti" })}</button>
        </div>
      )) : (
        <div className="border-b border-fog pb-3">
          <p className="font-semibold">{p.nameOf(pid ?? "")}</p>
          {now && <p className="mt-0.5 text-xs tabular-nums text-umber">{L({ en: "Recorded", id: "Tercatat" })} {uf(now.units)} {w.unit}{now.nav ? ` · ${w.price} ${uf(now.nav)}${now.navDate ? ` (${p.dateLabel(now.navDate)})` : ""}` : ""}</p>}
          {(act.on === "confirm" || act.on === "edit") && <p className="mt-0.5 text-xs tabular-nums text-umber">{moved ? (selling ? L({ en: "Switched out", id: "Pindah keluar" }) : L({ en: "Switched in", id: "Pindah masuk" })) : selling ? L({ en: "Sold", id: "Jual" }) : L({ en: "Bought", id: "Beli" })} {p.dateLabel(act.tx.date)} · {p.money(act.tx.amount)}</p>}
        </div>
      )}

      {adding && !link && (
        <Field label={L({ en: "Goes into", id: "Masuk ke" })}
          hint={more ? (plain ? L({ en: "Added to that holding as another deposit.", id: "Masuk ke pos itu sebagai setoran tambahan." }) : L({ en: "Added to that holding as another purchase.", id: "Masuk ke pos itu sebagai pembelian berikutnya." }))
            : linking ? L({ en: "Its balance of {x} is replaced by the amount held times the price, so nothing is counted twice.", id: "Saldonya, {x}, diganti dengan jumlah × harga, jadi tidak terhitung dobel." }).replace("{x}", p.money(p.manual.find((m) => m.pid === target)?.amount ?? 0))
            : L({ en: "Shows up on the Wealth page, under Investment Assets.", id: "Muncul di Sistem Kekayaan, kelompok Aset Investasi." })}>
          <Select className={field} value={target} onChange={(e) => pickTarget(e.target.value)} aria-label={L({ en: "Goes into", id: "Masuk ke" })}>
            <option value="">{L({ en: "New holding in Investment Assets", id: "Pos baru di Aset Investasi" })}</option>
            {!plain && same.length > 0 && <optgroup label={L({ en: "Buy more of", id: "Tambah pembelian ke" })}>{same.map((x) => <option key={x} value={x}>{p.nameOf(x)}</option>)}</optgroup>}
            {p.manual.length > 0 && <optgroup label={plain ? L({ en: "Add to an existing holding", id: "Setor ke pos yang sudah ada" }) : L({ en: "Complete an existing holding", id: "Lengkapi pos yang sudah ada" })}>{p.manual.map((m) => <option key={m.pid} value={m.pid}>{`${m.label} (${p.money(m.amount)})`}</option>)}</optgroup>}
          </Select>
        </Field>
      )}
      {adding && !more && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={L({ en: "Holding name", id: "Nama pos" })} error={say("product")}><input className={field} maxLength={80} autoComplete="off" placeholder={tab === "stock" ? "BBCA" : tab === "fund" ? "" : "BSI"} value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label={L({ en: "Description (optional)", id: "Keterangan (opsional)" })}><input className={field} maxLength={80} autoComplete="off" placeholder={tab === "gold" ? "E-mas" : tab === "stock" ? "Stockbit" : tab === "fund" ? "Bibit" : L({ en: "Deposit 6 months", id: "Deposito 6 bulan" })} value={sub} onChange={(e) => setSub(e.target.value)} /></Field>
          </div>
          <div>
            <Field label={L({ en: "Category", id: "Kategori" })}><input className={field} maxLength={80} autoComplete="off" value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
            {plain && <div className="mt-2 flex flex-wrap gap-2">{KINDS.map((k) => <button key={k.id} type="button" aria-pressed={category === L(k)} onClick={() => setCategory(L(k))} className={`btn ${category === L(k) ? "btn-brass" : ""}`}>{L(k)}</button>)}</div>}
          </div>
        </>
      )}
      {adding && !target && (
        <Segmented full label={L({ en: "What to record", id: "Yang dicatat" })} value={mode} onChange={(v) => { setMode(v); setErr([]); }}
          options={[{ value: "buy", label: L({ en: "New purchase", id: "Pembelian baru" }) }, { value: "own", label: L({ en: "Already own it", id: "Sudah punya" }) }]} />
      )}

      {switching && (
        <Field label={L({ en: "Switch into", id: "Pindah ke" })} error={say("to", "product")} hint={product ? L({ en: "Recorded as a new holding.", id: "Dicatat sebagai pos baru." }) : undefined}>
          <Select className={field} value={target || (product ? "+" : "")} onChange={(e) => { const v = e.target.value; setErr([]); if (v === "?") return setPicking(true); if (v !== "+") { setTarget(v); setProduct(null); } }} aria-label={L({ en: "Switch into", id: "Pindah ke" })}>
            <option value="">{L({ en: "Choose", id: "Pilih" })}</option>
            {product && <option value="+">{product.name || L({ en: "Fund not on the list", id: "Produk di luar daftar" })}</option>}
            {[...p.books].filter(([x, b]) => x !== act.pid && kindOf(b.id) === "fund").map(([x]) => <option key={x} value={x}>{p.nameOf(x)}</option>)}
            <option value="?">{L({ en: "Find another fund…", id: "Cari produk lain…" })}</option>
          </Select>
        </Field>
      )}
      {(askCash || switching) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={L({ en: "Date", id: "Tanggal" })} error={say("date")}><DateField required className={field} value={date} max={p.today} onChange={(e) => { setDate(e.target.value); setErr(err.filter((x) => x !== "date")); }} aria-label={L({ en: "Date", id: "Tanggal" })} /></Field>
          {askCash && !newCash && <Field label={act.on === "sell" ? L({ en: "Money goes to", id: "Uang masuk ke" }) : L({ en: "Paid from", id: "Dibayar dari" })} error={say("cash")}
            hint={cashPos && act.on !== "sell" && rp > cashPos.amount ? L({ en: "More than its balance, {x}.", id: "Melebihi saldonya, {x}." }).replace("{x}", p.money(cashPos.amount)) : undefined} warn>
            <Select className={field} value={cash} onChange={(e) => { setCash(e.target.value); setErr(err.filter((x) => x !== "cash")); }} aria-label={act.on === "sell" ? L({ en: "Money goes to", id: "Uang masuk ke" }) : L({ en: "Paid from", id: "Dibayar dari" })}>
              <option value="">{L({ en: "Choose", id: "Pilih" })}</option>
              {p.cash.map((c) => <option key={c.pid} value={c.pid}>{`${c.label} (${p.money(c.amount)})`}</option>)}
            </Select>
          </Field>}
        </div>
      )}
      {newCash && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={act.on === "sell" ? L({ en: "Account the money goes to", id: "Nama rekening tujuan" }) : L({ en: "Account you paid from", id: "Nama rekening sumber" })} error={say("cashName")}
            hint={L({ en: "Your first cash account. It is created in Current Assets.", id: "Rekening pertama Anda. Otomatis dibuat di Aset Lancar." })}>
            <input className={field} maxLength={80} autoComplete="off" placeholder="BCA" value={cashName} onChange={(e) => setCashName(e.target.value)} />
          </Field>
          <Field label={act.on === "sell" ? L({ en: "Balance before this sale", id: "Saldo sebelum penjualan" }) : L({ en: "Balance before this purchase", id: "Saldo sebelum pembelian" })} error={say("cashBalance")}
            warn={cashAfter < 0} hint={cashBalance.trim() && rp > 0 ? (cashAfter < 0 ? L({ en: "Less than the amount paid.", id: "Kurang dari nominal pembelian." }) : `${L({ en: "Afterwards", id: "Setelahnya" })} ${p.money(cashAfter)}`) : undefined}>
            <RupiahInput className={field} placeholder="0" value={cashBalance} onChange={setCashBalance} />
          </Field>
        </div>
      )}
      <div className={adding ? "grid gap-4 sm:grid-cols-2" : "space-y-4"}>
        {askAmount && (
          <Field label={switching ? L({ en: "Amount switched", id: "Nominal yang dipindah" }) : act.on === "opening" ? L({ en: "Capital you put in", id: "Modal yang Anda setor" }) : act.on === "edit" ? L({ en: "Amount", id: "Nominal" }) : plain && own ? L({ en: "Balance now", id: "Saldo sekarang" }) : own ? L({ en: "Capital you put in", id: "Modal yang Anda setor" }) : act.on === "sell" ? L({ en: "Money received", id: "Uang yang diterima" }) : L({ en: "Amount paid", id: "Nominal pembelian" })} error={say("amount")}
            hint={switching && !amount.trim() && u > 0 && refNav ? L({ en: "About {x} at the latest NAV. Copy the exact amount from your fund app.", id: "Kira-kira {x} dengan NAB terakhir. Salin nominal pastinya dari aplikasi reksadana." }).replace("{x}", p.money(Math.round(u * refNav))) : undefined}>
            <RupiahInput className={field} placeholder="0" value={amount} onChange={setAmount} />
          </Field>
        )}
        {askUnits && (
          <Field label={(switching ? L({ en: "{u} leaving this fund", id: "Jumlah {u} yang keluar" }) : selling ? L({ en: "{u} sold", id: "Jumlah {u} yang dijual" }) : act.on === "match" ? L({ en: "{u} shown in your investment app", id: "Jumlah {u} di aplikasi investasi" }) : optionalUnits ? L({ en: "{u} received (optional)", id: "Jumlah {u} yang diterima (opsional)" }) : own || act.on === "opening" ? L({ en: "{u} you hold", id: "Jumlah {u} yang Anda pegang" }) : L({ en: "{u} received", id: "Jumlah {u} yang diterima" })).replace("{u}", w.unit).replace(/^./, (c) => c.toUpperCase())} error={say("units", "tooMany")} hint={unitHint} warn={odd || (!!units.trim() && !(u >= 0))}>
            <input className={field} inputMode="decimal" autoComplete="off" value={units} onChange={(e) => setUnits(e.target.value)} />
          </Field>
        )}
      </div>
      {switching && (
        <Field label={L({ en: "Units entering the new fund (optional)", id: "Jumlah unit yang masuk ke produk baru (opsional)" })} error={say("unitsIn")} warn={oddIn || (!!unitsIn.trim() && !(uIn > 0))}
          hint={!unitsIn.trim() ? L({ en: "Leave empty while the switch is still processing.", id: "Kosongkan bila pemindahannya masih diproses." }) : !(uIn > 0) ? L({ en: "Not a number", id: "Bukan angka" })
            : `= ${uf(uIn)} ${w.unit}${rp > 0 ? ` · ${w.price} ${uf(rp / uIn)}` : ""}${oddIn ? `. ${L({ en: "Far from the latest {r}. Check the dots and commas.", id: "Jauh dari NAB terakhir {r}. Periksa titik dan komanya." }).replace("{r}", uf(navIn!))}` : ""}`}>
          <input className={field} inputMode="decimal" autoComplete="off" value={unitsIn} onChange={(e) => setUnitsIn(e.target.value)} />
        </Field>
      )}
      {switching && <p className="text-xs">{L({ en: "Cash is not touched. The gain or loss on the units leaving is recorded as realised.", id: "Saldo kas tidak berubah. Untung atau rugi dari unit yang keluar dicatat sebagai terealisasi." })}</p>}
      {act.on === "edit" && moved && <p className="text-xs">{L({ en: "The amount applies to both funds in this switch. Units are edited per fund.", id: "Nominalnya berlaku untuk kedua produk dalam pemindahan ini. Unitnya diubah per produk." })}</p>}
      {later && <p className="text-xs">{L({ en: "Units were matched on {m}, so this edit changes the months before it, not the units and capital after it.", id: "Unitnya sudah dicocokkan pada {m}, jadi ubahan ini berlaku untuk bulan sebelumnya. Unit sesudahnya tetap mengikuti angka cocokan." }).replace("{m}", p.dateLabel(`${later}-01`).replace(/^1\s/, ""))}</p>}
      {(act.on === "sell" || switching) && now && now.units > 0 && <button type="button" className="text-btn" onClick={() => setUnits(String(now.units).replace(".", ","))}>{(switching ? L({ en: "Switch all, {u} {w}", id: "Pindahkan semua, {u} {w}" }) : L({ en: "Sell all, {u} {w}", id: "Jual semua, {u} {w}" })).replace("{u}", uf(now.units)).replace("{w}", w.unit)}</button>}
      {plain && !more && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={L({ en: "Matures on (optional)", id: "Jatuh tempo (opsional)" })}><DateField className={field} value={matures} onChange={(e) => setMatures(e.target.value)} aria-label={L({ en: "Matures on", id: "Jatuh tempo" })} /></Field>
          <Field label={L({ en: "Return per year, % (optional)", id: "Imbal hasil per tahun, % (opsional)" })} error={say("rate")} hint={rateNum > 0 && rp > 0 ? L({ en: "About {x} a year before tax.", id: "Kira-kira {x} setahun sebelum pajak." }).replace("{x}", p.money(Math.round((rp * rateNum) / 100))) : undefined}><input className={field} inputMode="decimal" autoComplete="off" placeholder="6,25" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
        </div>
      )}
      {price}
      {act.on === "match" && units.trim() && u >= 0 && (
        <p className="text-sm">
          {Math.abs(diff) < UNIT_EPS ? L({ en: "The numbers already match.", id: "Jumlahnya sudah cocok." })
            : L({ en: "Difference {d} {w}. If this comes from a purchase or sale you have not recorded, record that instead so the capital stays right.", id: "Selisih {d} {w}. Bila asalnya pembelian atau penjualan yang belum dicatat, catat transaksinya saja supaya modalnya tetap benar." }).replace("{d}", `${diff > 0 ? "+" : "−"}${uf(Math.abs(diff))}`).replace("{w}", w.unit)}
        </p>
      )}
      {own && <p className="text-xs">{linking ? L({ en: "Fill in the total you hold now. Cash is not changed, and earlier months stay as they are.", id: "Isi total yang Anda pegang sekarang. Saldo kas tidak berubah, dan bulan-bulan sebelumnya tetap seperti semula." }) : L({ en: "Cash is not changed. The holding is recorded from this month.", id: "Saldo kas tidak berubah. Pos ini dicatat mulai bulan ini." })}</p>}
    </>
  );
  const foot = (
    <>
      {say("gone") && <p role="alert" className="text-sm text-red-800">{say("gone")}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>{L({ en: "Cancel", id: "Batal" })}</button>
        <button type="submit" className="btn btn-brass">{L({ en: "Save", id: "Simpan" })}</button>
      </div>
    </>
  );
  return (
    <Sheet wide large={adding} title={title} onClose={onClose}>
      {tabs}
      <form ref={form} onSubmit={submit} onInput={() => err.length && setErr([])} className={adding ? "grid gap-x-8 gap-y-5 text-ink md:grid-cols-[minmax(0,1fr)_18rem]" : "space-y-4 text-ink"}>
        {adding ? (
          <>
            <div className="space-y-4">{body}</div>
            <aside className="space-y-4 self-start md:sticky md:top-0">
              <section className="rounded-xl border border-fog p-4">
                <h4 className="text-sm font-semibold">{L({ en: "To be recorded", id: "Yang akan dicatat" })}</h4>
                <dl className="mt-2 text-sm tabular-nums">
                  {facts.filter(([, v]) => v !== null).map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 border-t border-fog py-2 first:border-t-0"><dt className="shrink-0 text-umber">{k}</dt><dd className="min-w-0 break-words text-right font-medium">{v}</dd></div>)}
                </dl>
              </section>
              {foot}
            </aside>
          </>
        ) : <>{body}{foot}</>}
      </form>
    </Sheet>
  );
}

const SHOWN = 40;
function FundPicker({ onPick }: { onPick: (f: FundProduct) => void }) {
  const { L, units: uf } = useFundText();
  const [data, setData] = useState<FundList | "fail" | null>(null);
  const [q, setQ] = useState("");
  const [sharia, setSharia] = useState(false);
  const [type, setType] = useState("");
  const load = () => { setData(null); fundList().then(setData, () => setData("fail")); };
  useEffect(load, []);
  const funds = data && data !== "fail" ? data.funds : [];
  const types = useMemo(() => [...new Set(funds.map((f) => f.type).filter(Boolean))].sort(), [funds]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = funds.filter((f) => (!sharia || f.sharia === true) && (!type || f.type === type) && words.every((w) => `${f.name} ${f.alias} ${f.manager}`.toLowerCase().includes(w)));
  const unknown = sharia ? funds.filter((f) => f.sharia === null && (!type || f.type === type) && words.every((w) => `${f.name} ${f.alias} ${f.manager}`.toLowerCase().includes(w))).length : 0;
  const pick = (f: Fund) => onPick({ id: f.id, name: f.name, category: /^reksa/i.test(f.type) || !f.type ? f.type || "Reksadana" : `Reksadana ${f.type}`, ...(f.sharia === null ? {} : { sharia: f.sharia }), ...(f.nav && f.navDate ? { nav: f.nav, navDate: f.navDate } : {}) });
  const manual = <button type="button" className="text-btn" onClick={() => onPick({ id: MANUAL_FUND, name: q.trim(), category: "Reksadana" })}>{L({ en: "Not listed? Enter it yourself", id: "Produk tidak ada? Isi sendiri" })}</button>;
  return (
    <div className="space-y-3">
      <input data-autofocus type="search" className={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder={L({ en: "Fund or manager name", id: "Nama produk atau manajer investasi" })} aria-label={L({ en: "Search funds", id: "Cari reksadana" })} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={sharia} onClick={() => setSharia(!sharia)} className={`btn ${sharia ? "btn-brass" : ""}`}>{L({ en: "Sharia only", id: "Syariah saja" })}</button>
        <Select className="rounded-lg border border-fog px-3 py-1.5 text-sm text-ink" value={type} onChange={(e) => setType(e.target.value)} aria-label={L({ en: "Type", id: "Jenis" })}>
          <option value="">{L({ en: "All types", id: "Semua jenis" })}</option>
          {types.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
      </div>
      {data === null && <p role="status">{L({ en: "Loading the fund list…", id: "Memuat daftar reksadana…" })}</p>}
      {data === "fail" && (
        <div role="alert" className="space-y-2">
          <p>{L({ en: "The fund list could not be loaded. Check your internet connection.", id: "Daftar reksadana gagal dimuat. Periksa koneksi internet Anda." })}</p>
          <button type="button" className="btn" onClick={load}><LineIcon name="refresh" /> {L({ en: "Try again", id: "Coba lagi" })}</button>
        </div>
      )}
      {funds.length > 0 && (
        <>
          <ul className="-mx-2 gap-x-4 md:grid md:grid-cols-2">
            {hits.slice(0, SHOWN).map((f) => (
              <li key={f.id}>
                <button type="button" className={OPTION} onClick={() => pick(f)}>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-medium">{f.name}</span>
                    <span className="block text-xs text-umber">{f.type || "—"} · <ShariaTag value={f.sharia} />{f.bibit && L({ en: " · on Bibit", id: " · ada di Bibit" })}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums">{f.nav ? uf(f.nav) : "—"}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs">
            {!hits.length ? L({ en: "No fund matches.", id: "Tidak ada produk yang cocok." }) : hits.length > SHOWN ? L({ en: "Showing {a} of {b}. Type a name to narrow it down.", id: "Menampilkan {a} dari {b}. Ketik namanya untuk mempersempit." }).replace("{a}", String(SHOWN)).replace("{b}", String(hits.length)) : ""}
            {unknown > 0 && ` ${L({ en: "{n} more have an unknown sharia status and are hidden.", id: "{n} produk lain status syariahnya belum diketahui, jadi tidak ditampilkan." }).replace("{n}", String(unknown))}`}
          </p>
        </>
      )}
      {data !== null && <div className="flex flex-wrap items-baseline justify-between gap-2">{manual}<span className="text-xs">{L({ en: "Source: {s}", id: "Sumber: {s}" }).replace("{s}", SOURCE_NAME)}{data !== "fail" && data.stale ? L({ en: " (saved copy)", id: " (salinan tersimpan)" }) : ""}</span></div>}
    </div>
  );
}
