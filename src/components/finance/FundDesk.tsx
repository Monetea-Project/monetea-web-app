import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LineIcon } from "@/components/LineIcon";
import { DateField, OPTION, Select } from "@/components/Picker";
import { Segmented } from "@/components/Segmented";
import { Sheet } from "@/components/Sheet";
import { RupiahInput } from "@/components/finance/RupiahInput";
import { parseRupiah, type FinanceTx } from "@/lib/finance";
import { applyNav, buyFund, confirmUnits, holdFund, MANUAL_FUND, matchUnits, parseUnits, sellFund, UNIT_EPS, type FundBook, type FundBooks, type FundError, type FundProduct, type FundResult } from "@/lib/finance-fund";
import { fundList, fundNavs, SOURCE_NAME, type Fund, type FundList } from "@/lib/fund-source";
import { LANG_HTML } from "@/lib/i18n";

// REKSADANA di tab Investasi: baris alat (tambah, perbarui NAB, pembelian yang menunggu unit) + formulirnya.
// Hitungan di src/lib/finance-fund.ts, sumber NAB di src/lib/fund-source.ts.

export type FundProps = {
  /** "YYYY-MM-DD" hari ini (WIB) */
  today: string;
  /** buku unit tiap pos reksadana s.d. bulan ini */
  books: Map<string, FundBook>;
  /** pos kas untuk sumber / tujuan uang */
  cash: { pid: string; name: string; label: string; amount: number }[];
  /** pos investasi yang belum berupa reksadana (saldonya masih diketik) */
  manual: { pid: string; label: string; amount: number }[];
  nameOf: (pid: string) => string;
  /** jalankan perubahan pada data TERBARU; hasil = galat, atau null bila berhasil */
  apply: (fn: (b: FundBooks) => FundResult) => FundError | null;
  money: (n: number) => string;
  dateLabel: (iso: string) => string;
};
export type FundAct = { on: "add"; link?: string } | { on: "buy" | "sell" | "match" | "nav"; pid: string } | { on: "confirm"; tx: FinanceTx };
type Txt = { en: string; id: string };

export function useFundText() {
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  const units = new Intl.NumberFormat(loc, { maximumFractionDigits: 4 });
  return { L: (v: Txt) => (lang === "id" ? v.id : v.en), units: (n: number) => units.format(n) };
}
const newId = () => crypto.randomUUID().slice(0, 12);
type FormError = FundError | "cashName" | "cashBalance";
const ERR: Record<FormError, Txt> = {
  cashName: { en: "Fill in the account name.", id: "Isi nama rekeningnya." },
  cashBalance: { en: "Fill in the balance. Use 0 if it was empty.", id: "Isi saldonya. Tulis 0 bila kosong." },
  product: { en: "Fill in the holding name.", id: "Isi nama posnya." },
  date: { en: "That date is before this fund was first recorded.", id: "Tanggal itu sebelum reksadana ini mulai dicatat." },
  amount: { en: "Fill in the amount, more than 0.", id: "Isi nominalnya, lebih dari 0." },
  cash: { en: "Choose the cash account.", id: "Pilih pos kasnya." },
  units: { en: "Fill in a number more than 0.", id: "Isi dengan angka lebih dari 0." },
  tooMany: { en: "That is more units than you hold.", id: "Unitnya lebih banyak dari yang Anda pegang." },
  gone: { en: "This holding is closed or has changed. Close this form and try again.", id: "Pos ini sudah ditutup atau berubah. Tutup formulir ini lalu coba lagi." },
};
const shariaText = (s: boolean | null | undefined): Txt =>
  s === true ? { en: "Sharia", id: "Syariah" } : s === false ? { en: "Not sharia", id: "Bukan syariah" } : { en: "Sharia status unknown", id: "Status syariah belum diketahui" };
export function ShariaTag({ value }: { value: boolean | null | undefined }) {
  const { L } = useFundText();
  return <span className={value === true ? "font-medium text-olive" : "text-umber"}>{L(shariaText(value))}</span>;
}
const field = "w-full rounded-lg border border-fog bg-paper px-3 py-2 text-base text-ink";
const nowUnits = (b: FundBook | undefined, today: string) => b?.months.find((m) => m.ym === today.slice(0, 7)) ?? b?.months.at(-1);

/** Ambil NAB terbaru semua pos reksadana yang punya kode produk. */
export function useNavRefresh({ books, today, apply }: Pick<FundProps, "books" | "today" | "apply">) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "fail">("idle");
  /** hasil pengecekan terakhir lewat tombol: jam, dan apakah ada NAB baru */
  const [checked, setChecked] = useState<{ at: number; news: boolean } | null>(null);
  const ref = useRef({ books, apply, today });
  ref.current = { books, apply, today };
  const run = useCallback(async (force = false) => {
    const ids = [...ref.current.books].filter(([, b]) => b.id !== MANUAL_FUND);
    if (!ids.length) return;
    setState("busy");
    setChecked(null);
    // lewat tombol: tahan sebentar supaya terlihat sedang bekerja walau jawabannya datang seketika
    const seen = force ? new Promise((r) => setTimeout(r, 600)) : null;
    let news = false;
    const got = await Promise.all(ids.map(([pid, b]) => fundNavs(b.id, force).then((navs) => ({ pid, navs }), () => null)));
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

export function FundBar({ books, today, dateLabel, money, nameOf, nav, onAct }: FundProps & { nav: ReturnType<typeof useNavRefresh>; onAct: (a: FundAct) => void }) {
  const { L } = useFundText();
  const waiting = [...books.values()].flatMap((b) => b.waiting).sort((a, b) => a.date.localeCompare(b.date));
  const dates = [...books.values()].filter((b) => (nowUnits(b, today)?.units ?? 0) > 0).map((b) => nowUnits(b, today)?.navDate ?? "").filter(Boolean).sort();
  const auto = [...books.values()].some((b) => b.id !== MANUAL_FUND);
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-umber" aria-live="polite">
          {nav.state === "busy" ? L({ en: "Updating NAV…", id: "Memperbarui NAB…" })
            : nav.state === "fail" ? <span className="text-red-800">{L({ en: "Some NAVs could not be updated. The last known NAV is used.", id: "Sebagian NAB gagal diperbarui. Nilai memakai NAB terakhir." })}</span>
            : <>
                {dates.length > 0 && L({ en: "Fund NAV as of {d}", id: "NAB reksadana per {d}" }).replace("{d}", dateLabel(dates[0]))}
                {nav.checked && <span className="block text-ink">{(nav.checked.news ? L({ en: "NAV updated. Checked at {t}.", id: "NAB diperbarui. Dicek pukul {t}." }) : L({ en: "Already the latest from the source. Checked at {t}.", id: "Sudah yang terbaru dari sumbernya. Dicek pukul {t}." })).replace("{t}", new Date(nav.checked.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }))}</span>}
              </>}
        </p>
        <div className="flex flex-wrap gap-2">
          {auto && <button type="button" className="btn" disabled={nav.state === "busy"} onClick={() => void nav.run(true)}>{nav.state === "busy" ? L({ en: "Updating…", id: "Memperbarui…" }) : L({ en: "Update NAV", id: "Perbarui NAB" })}</button>}
          <button type="button" className="btn btn-brass" onClick={() => onAct({ on: "add" })}>{L({ en: "Add mutual fund", id: "Tambah reksadana" })}</button>
        </div>
      </div>
      {waiting.length > 0 && (
        <section className="rounded-xl border border-fog px-4 py-3">
          <h2 className="text-sm font-semibold">{L({ en: "Waiting for units", id: "Menunggu unit" })}</h2>
          <ul>
            {waiting.map((t) => {
              const buy = books.has(t.to ?? "");
              return (
                <li key={t.id} className="flex items-center justify-between gap-3 border-t border-fog py-2 first:border-t-0">
                  <p className="min-w-0 text-sm">
                    {nameOf((buy ? t.to : t.from) ?? "")}
                    <span className="block text-xs text-umber tabular-nums">{buy ? L({ en: "Bought", id: "Beli" }) : L({ en: "Sold", id: "Jual" })} {dateLabel(t.date)} · {money(t.amount)}</span>
                  </p>
                  <button type="button" className="btn shrink-0" onClick={() => onAct({ on: "confirm", tx: t })}>{L({ en: "Enter units", id: "Isi unit" })}</button>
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
function Field({ label, hint, warn, error, children }: { label: string; hint?: ReactNode; warn?: boolean; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-umber">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1 block text-xs font-medium text-red-800">{error}</span>
        : hint && <span className={`mt-1 block text-xs tabular-nums ${warn ? "text-red-800" : "text-umber"}`} aria-live="polite">{hint}</span>}
    </label>
  );
}

/** Formulir reksadana. Unit & NAB yang diketik selalu ditampilkan ulang supaya salah titik/koma langsung terlihat. */
export function FundSheet({ act, onClose, ...p }: FundProps & { act: FundAct; onClose: () => void }) {
  const { L, units: uf } = useFundText();
  const [target, setTarget] = useState(act.on === "add" ? act.link ?? "" : ""); // tambah: "" = pos baru
  const pid = act.on === "add" ? target || undefined : act.on === "confirm" ? (p.books.has(act.tx.to ?? "") ? act.tx.to : act.tx.from) : act.pid;
  const book = pid ? p.books.get(pid) : undefined;
  const now = nowUnits(book, p.today);
  const [product, setProduct] = useState<FundProduct | null>(null);
  const [mode, setMode] = useState<"buy" | "own">("buy");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(p.today);
  const [cash, setCash] = useState(p.cash.length === 1 ? p.cash[0].pid : "");
  const [amount, setAmount] = useState("");
  const [units, setUnits] = useState("");
  const [navText, setNavText] = useState("");
  const [err, setErr] = useState<FormError[]>([]);
  const [cashName, setCashName] = useState("");
  const [cashBalance, setCashBalance] = useState("");
  // pesan bisa berada di luar bagian yang terlihat: gulir ke yang pertama
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (err.length) form.current?.querySelector("[role=alert]")?.scrollIntoView({ block: "center" }); }, [err]);
  const say = (...x: FormError[]) => { const hit = err.find((e) => x.includes(e)); return hit && L(ERR[hit]); };

  const rp = parseRupiah(amount);
  const u = parseUnits(units);
  const nav = parseUnits(navText);
  const refNav = act.on === "add" ? product?.nav ?? (nav > 0 ? nav : undefined) : now?.nav;
  const cashPos = p.cash.find((c) => c.pid === cash);
  // pos yang dipilih: sudah berisi produk ini → pembelian berikutnya; masih saldo manual → dihubungkan (unit & modal total)
  const more = act.on === "add" && !!target && p.books.has(target);
  const linking = act.on === "add" && !!target && !more;
  const own = linking || (act.on === "add" && !more && mode === "own");
  const same = product && product.id !== MANUAL_FUND ? [...p.books].filter(([, b]) => b.id === product.id).map(([x]) => x) : [];
  const choose = (f: FundProduct) => {
    setProduct(f); setErr([]); setName(f.name); setCategory(f.category);
    const has = f.id !== MANUAL_FUND && [...p.books].find(([, b]) => b.id === f.id)?.[0];
    setTarget(act.on === "add" && act.link ? act.link : has || "");
  };
  const selling = act.on === "sell" || (act.on === "confirm" && !p.books.has(act.tx.to ?? ""));
  const askUnits = act.on !== "nav";
  const askCash = act.on === "buy" || act.on === "sell" || (act.on === "add" && !own);
  // belum punya rekening sama sekali → dibuat sekalian di formulir ini
  const newCash = askCash && !p.cash.length;
  const cashAfter = parseRupiah(cashBalance) + (act.on === "sell" ? rp : -rp);
  const optionalUnits = act.on === "buy" || (act.on === "add" && !own);

  // NAB tersirat jauh dari NAB terakhir → kemungkinan salah titik/koma
  const paid = act.on === "confirm" ? act.tx.amount : own ? 0 : rp;
  const implied = u > 0 && paid > 0 && act.on !== "match" ? paid / u : 0;
  const odd = implied > 0 && !!refNav && Math.abs(implied / refNav - 1) > 0.15;
  const unitHint = units.trim() && !(u >= 0) ? L({ en: "Not a number", id: "Bukan angka" })
    : odd ? L({ en: "= {u} units. That makes the NAV {n}, far from the latest {r}. Check the dots and commas.", id: "= {u} unit. NAB-nya jadi {n}, jauh dari NAB terakhir {r}. Periksa titik dan komanya." }).replace("{u}", uf(u)).replace("{n}", uf(implied)).replace("{r}", uf(refNav!))
    : u >= 0 ? `= ${uf(u)} ${L({ en: "units", id: "unit" })}${implied ? ` · ${L({ en: "NAV", id: "NAB" })} ${uf(implied)}` : own && refNav ? ` · ${L({ en: "value", id: "nilai" })} ${p.money(u * refNav)}` : ""}`
    : optionalUnits ? L({ en: "Leave empty while the order is still processing.", id: "Kosongkan bila pembeliannya masih diproses." })
    : L({ en: "Copy it from your fund app.", id: "Salin dari aplikasi reksadana Anda." });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ts = new Date().toISOString();
    // semua kolom yang kurang ditandai sekaligus
    const miss: FormError[] = [];
    const prod = product && { ...product, name, category: category.trim(), ...(product.id === MANUAL_FUND && nav > 0 ? { nav, navDate: p.today } : {}) };
    if (act.on === "add" && !more && !prod?.name.trim()) miss.push("product");
    if (newCash) {
      if (!cashName.trim()) miss.push("cashName");
      if (!cashBalance.trim()) miss.push("cashBalance");
    } else if (askCash && !cash) miss.push("cash");
    if ((askCash || own) && !(rp > 0)) miss.push("amount");
    if (act.on === "nav" ? !(nav > 0) : units.trim() || !optionalUnits ? !(act.on === "match" ? u >= 0 : u > 0) : false) miss.push("units");
    if (miss.length) return setErr(miss);
    const common = { id: newId(), ts, date, account: newCash ? cashName.trim() : cashPos?.name, amount: rp };
    const cashPid = newCash ? newId() : cash;
    const label = act.on === "add" && !more ? prod!.name.trim() : p.nameOf(pid ?? "");
    const created = newId();
    const r = p.apply((b0) => {
      const b: FundBooks = newCash ? { ...b0, balances: [...b0.balances, { id: cashPid, pid: cashPid, ym: date.slice(0, 7), kind: "asset", group: "current", name: cashName.trim(), sub: "", category: "", amount: parseRupiah(cashBalance) }] } : b0;
      if (act.on === "add") return own
        ? holdFund(b, { pid: target || undefined, newPid: created, product: prod!, ym: p.today.slice(0, 7), units: u, cost: rp })
        : buyFund(b, { ...common, pid: target || undefined, newPid: created, product: prod!, from: cashPid, units: units.trim() ? u : undefined, note: `${L({ en: "Buy", id: "Beli" })} ${label}` });
      if (act.on === "buy") return buyFund(b, { ...common, pid, newPid: "", from: cashPid, units: units.trim() ? u : undefined, note: `${L({ en: "Buy", id: "Beli" })} ${label}` });
      if (act.on === "sell") return sellFund(b, { ...common, pid: pid!, to: cashPid, units: u, note: `${L({ en: "Sell", id: "Jual" })} ${label}` });
      if (act.on === "confirm") return confirmUnits(b, act.tx.id, u);
      if (act.on === "match") return matchUnits(b, pid!, p.today.slice(0, 7), u);
      return nav > 0 ? { ...b, balances: applyNav(b.balances, pid!, [{ date: p.today, nav }], p.today.slice(0, 7)) } : { error: "units" };
    });
    if (r) setErr([r]); else onClose();
  };

  const title = act.on === "add" ? (act.link ? L({ en: "Link to a mutual fund", id: "Hubungkan ke reksadana" }) : L({ en: "Add mutual fund", id: "Tambah reksadana" }))
    : act.on === "buy" ? L({ en: "Buy more", id: "Beli lagi" }) : act.on === "sell" ? L({ en: "Sell", id: "Jual" })
    : act.on === "confirm" ? L({ en: "Enter units", id: "Isi unit" }) : act.on === "match" ? L({ en: "Match units", id: "Cocokkan unit" }) : L({ en: "Enter NAV", id: "Isi NAB" });

  if (act.on === "add" && !product) return <Sheet wide title={title} onClose={onClose}><FundPicker onPick={choose} /></Sheet>;

  const diff = act.on === "match" && now && u >= 0 ? u - now.units : 0;
  return (
    <Sheet wide title={title} onClose={onClose}>
      <form ref={form} onSubmit={submit} onInput={() => err.length && setErr([])} className="space-y-4 text-ink">
        {act.on === "add" ? (
          <div className="flex items-start justify-between gap-3 border-b border-fog pb-3">
            {product!.id === MANUAL_FUND ? (
              <div className="grid flex-1 gap-3">
                <p className="font-semibold">{L({ en: "Fund not on the list", id: "Produk di luar daftar" })}</p>
                <Field label={L({ en: "Latest NAV per unit", id: "NAB per unit terakhir" })} hint={nav > 0 ? `= ${uf(nav)}` : undefined}><input className={field} inputMode="decimal" value={navText} onChange={(e) => setNavText(e.target.value)} /></Field>
              </div>
            ) : (
              <div className="min-w-0">
                <p className="font-semibold">{product!.name}</p>
                <p className="mt-0.5 text-xs text-umber">{product!.category} · <ShariaTag value={product!.sharia} />{product!.nav && <span className="tabular-nums"> · {L({ en: "NAV", id: "NAB" })} {uf(product!.nav)} ({p.dateLabel(product!.navDate!)})</span>}</p>
              </div>
            )}
            <button type="button" className="text-btn shrink-0" onClick={() => { setProduct(null); setErr([]); }}>{L({ en: "Change", id: "Ganti" })}</button>
          </div>
        ) : (
          <div className="border-b border-fog pb-3">
            <p className="font-semibold">{p.nameOf(pid ?? "")}</p>
            {now && <p className="mt-0.5 text-xs tabular-nums text-umber">{L({ en: "Recorded", id: "Tercatat" })} {uf(now.units)} {L({ en: "units", id: "unit" })}{now.nav ? ` · ${L({ en: "NAV", id: "NAB" })} ${uf(now.nav)}${now.navDate ? ` (${p.dateLabel(now.navDate)})` : ""}` : ""}</p>}
            {act.on === "confirm" && <p className="mt-0.5 text-xs tabular-nums text-umber">{selling ? L({ en: "Sold", id: "Jual" }) : L({ en: "Bought", id: "Beli" })} {p.dateLabel(act.tx.date)} · {p.money(act.tx.amount)}</p>}
          </div>
        )}

        {act.on === "add" && (
          <Field label={L({ en: "Goes into", id: "Masuk ke" })}
            hint={more ? L({ en: "You already record this fund here, so this is added as another purchase.", id: "Produk ini sudah dicatat di pos itu, jadi ini masuk sebagai pembelian berikutnya." })
              : linking ? L({ en: "Its balance of {x} is replaced by units × NAV, so nothing is counted twice.", id: "Saldonya, {x}, diganti dengan unit × NAB, jadi tidak terhitung dobel." }).replace("{x}", p.money(p.manual.find((m) => m.pid === target)?.amount ?? 0))
              : L({ en: "Shows up on the Wealth page, under Investment Assets.", id: "Muncul di Sistem Kekayaan, kelompok Aset Investasi." })}>
            <Select className={field} value={target} onChange={(e) => { setTarget(e.target.value); setErr([]); }} aria-label={L({ en: "Goes into", id: "Masuk ke" })}>
              <option value="">{L({ en: "New holding in Investment Assets", id: "Pos baru di Aset Investasi" })}</option>
              {same.length > 0 && <optgroup label={L({ en: "Already holds this fund", id: "Sudah berisi produk ini" })}>{same.map((x) => <option key={x} value={x}>{p.nameOf(x)}</option>)}</optgroup>}
              {p.manual.length > 0 && <optgroup label={L({ en: "Link an existing holding", id: "Hubungkan pos yang sudah ada" })}>{p.manual.map((m) => <option key={m.pid} value={m.pid}>{`${m.label} (${p.money(m.amount)})`}</option>)}</optgroup>}
            </Select>
          </Field>
        )}
        {act.on === "add" && !more && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={L({ en: "Holding name", id: "Nama pos" })} error={say("product")}><input className={field} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label={L({ en: "Category", id: "Kategori" })}><input className={field} maxLength={80} value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
          </div>
        )}
        {act.on === "add" && !target && (
          <Segmented full label={L({ en: "What to record", id: "Yang dicatat" })} value={mode} onChange={(v) => { setMode(v); setErr([]); }}
            options={[{ value: "buy", label: L({ en: "New purchase", id: "Pembelian baru" }) }, { value: "own", label: L({ en: "Already own it", id: "Sudah punya" }) }]} />
        )}

        {askCash && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={L({ en: "Date", id: "Tanggal" })} error={say("date")}><DateField required className={field} value={date} max={p.today} onChange={(e) => { setDate(e.target.value); setErr(err.filter((x) => x !== "date")); }} aria-label={L({ en: "Date", id: "Tanggal" })} /></Field>
            {!newCash && <Field label={act.on === "sell" ? L({ en: "Money goes to", id: "Uang masuk ke" }) : L({ en: "Paid from", id: "Dibayar dari" })} error={say("cash")}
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
        {(askCash || own) && (
          <Field label={own ? L({ en: "Capital you put in", id: "Modal yang Anda setor" }) : act.on === "sell" ? L({ en: "Money received", id: "Uang yang diterima" }) : L({ en: "Amount paid", id: "Nominal pembelian" })} error={say("amount")}>
            <RupiahInput className={field} placeholder="0" value={amount} onChange={setAmount} />
          </Field>
        )}
        {askUnits && (
          <Field label={act.on === "sell" ? L({ en: "Units sold", id: "Unit yang dijual" }) : act.on === "match" ? L({ en: "Units shown in your fund app", id: "Unit di aplikasi reksadana" }) : optionalUnits ? L({ en: "Units received (optional)", id: "Unit yang diterima (opsional)" }) : own ? L({ en: "Units you hold", id: "Unit yang Anda pegang" }) : L({ en: "Units", id: "Unit" })} error={say("units", "tooMany")} hint={unitHint} warn={odd || (!!units.trim() && !(u >= 0))}>
            <input className={field} inputMode="decimal" autoComplete="off" value={units} onChange={(e) => setUnits(e.target.value)} />
          </Field>
        )}
        {act.on === "sell" && now && now.units > 0 && <button type="button" className="text-btn" onClick={() => setUnits(String(now.units).replace(".", ","))}>{L({ en: "Sell all {u} units", id: "Jual semua, {u} unit" }).replace("{u}", uf(now.units))}</button>}
        {act.on === "nav" && <Field label={L({ en: "NAV per unit today", id: "NAB per unit hari ini" })} error={say("units")} hint={nav > 0 ? `= ${uf(nav)}` : undefined}><input className={field} inputMode="decimal" value={navText} onChange={(e) => setNavText(e.target.value)} /></Field>}
        {act.on === "match" && units.trim() && u >= 0 && (
          <p className="text-sm">
            {Math.abs(diff) < UNIT_EPS ? L({ en: "The units already match.", id: "Unitnya sudah cocok." })
              : L({ en: "Difference {d} units. If this comes from a purchase or sale you have not recorded, record that instead so the capital stays right.", id: "Selisih {d} unit. Bila asalnya pembelian atau penjualan yang belum dicatat, catat transaksinya saja supaya modalnya tetap benar." }).replace("{d}", `${diff > 0 ? "+" : "−"}${uf(Math.abs(diff))}`)}
          </p>
        )}
        {own && <p className="text-xs">{linking ? L({ en: "Fill in the total you hold now. Cash is not changed, and earlier months stay as they are.", id: "Isi total yang Anda pegang sekarang. Saldo kas tidak berubah, dan bulan-bulan sebelumnya tetap seperti semula." }) : L({ en: "Cash is not changed. The holding is recorded from this month.", id: "Saldo kas tidak berubah. Pos ini dicatat mulai bulan ini." })}</p>}

        {say("gone") && <p role="alert" className="text-sm text-red-800">{say("gone")}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>{L({ en: "Cancel", id: "Batal" })}</button>
          <button type="submit" className="btn btn-brass">{L({ en: "Save", id: "Simpan" })}</button>
        </div>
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
          <ul className="-mx-2">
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
