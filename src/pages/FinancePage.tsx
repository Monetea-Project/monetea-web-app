import { ask } from "@/lib/ask";
import { LineIcon, type LineIconName } from "@/components/LineIcon";
import { flushSync } from "react-dom";
import { swapRows } from "../lib/autoLayout";
import { isMorphing, isPhone, morph, changeRows, shiftDay, shiftFields, toggleCard, unfoldRows } from "../lib/unfold";
import { Caret, CardHead, FULL_CARD, SlidePanel } from "../components/Fold";
import { Pop } from "../components/Pop";
import { motionReduced, moveFrom, spotsOf, stagger, type Spots } from "../lib/stagger";
import { Roll } from "../components/Roll";
import { TabMark } from "../components/TabMark";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { BRAND } from "@/lib/brand";
import { MAIN_MENU, screenReady, screenSwitch } from "@/lib/screenSwitch";
import { DeviceSyncBadge } from "@/components/finance/DeviceSyncBadge";
import { DrivePage, type StorageItem } from "@/components/finance/DrivePage";
import { ExportPage, type ExportChoice } from "@/components/finance/ExportPage";
import { FinanceChart } from "@/components/finance/FinanceChart";
import { GlossaryView, GuideView } from "@/components/finance/GuideViews";
import { LearnView, type DocLink } from "@/components/finance/LearnView";
import { TipsPanel } from "@/components/finance/TipsPanel";
import { Notes } from "@/components/finance/InfoNote";
import { NowPanel, type NowData, type NowTab } from "@/components/finance/NowPanel";
import { buildTips, generalTips, type Tip } from "@/lib/tips";
import { Combo, DefaultCatsFooter } from "@/components/finance/Combo";
import { NoteField } from "@/components/finance/NoteField";
import { RupiahInput } from "@/components/finance/RupiahInput";
import { catKey, loadCatPrefs, useCatPrefs } from "@/lib/cat-prefs";
import { DEFAULT_CATS, DEFAULT_IN_CATS, DEFAULT_OUT_CATS, wordGroups } from "@/lib/cat-groups";
import { loadDebtMode, useDebtMode } from "@/lib/debt-mode";
import { loadNickname } from "@/lib/profile";
import { DashGreeting } from "@/components/finance/DashGreeting";
import { desktop, folderVault, isWeb, vaultApi, type RecentVault, type Vault } from "@/lib/vault-api";
import { GroupAllButtons, GroupArrow, GroupToggle } from "@/components/finance/RowGroups";
import { groupRows, useOpenGroups } from "@/lib/finance-groups";
import { addPurchase, deleteTx as deleteFrom, editDropsAsset, editPurchase, failed, loanCredit, makePayment, noSchedule, purchaseLocked, type CreditError, type Result as BooksResult } from "@/lib/finance-credit";
import { MonthlyBars } from "@/components/finance/MonthlyBars";
import { useSignal } from "@/lib/signal-color";
import { MarketWidget } from "@/components/finance/MarketWidget";
import { CategorySummary } from "@/components/finance/CategorySummary";
import { DetailRow, HoverDetail } from "@/components/finance/HoverDetail";
import { CatList } from "@/components/finance/CatList";
import { GoalsView } from "@/components/finance/GoalsView";
import { InvestView } from "@/components/finance/InvestView";
import { investReport } from "@/lib/finance-invest";
import { fundBackup, fundBook, fundFailed, fundPids, matchedAfter, opening, restoreFunds, revalueFunds, type FundBackup } from "@/lib/finance-fund";
import { AssetMix } from "@/components/finance/AssetMix";
import { DebtOverview, seriesColor } from "@/components/finance/DebtOverview";
import { debtCostYear, debtForecast, monthDebtBills, planInterest } from "@/lib/finance-debt";
import { NetWorthView } from "@/components/finance/NetWorthView";
import { accountLedger, netWorthChange } from "@/lib/finance-networth";
import { AccountLedger } from "@/components/finance/AccountLedger";
import { InvoiceField } from "@/components/finance/InvoiceField";
import { invoiceHref, isInvoiceFile } from "@/lib/invoice";
import { avgSurplus, planGoals, type Goal, type GoalFunds } from "@/lib/finance-goals";
import { useLang } from "@/components/i18n/lang-context";
import { adminApi } from "@/lib/admin-api";
import { allocateActuals, budgetSuggest, budgetUse, applySpelling, budgetAt, budgetConfirm, budgetGhost, budgetPatch, budgetRemove, looseKey, makeSpeller, spellingUses, normalizeTxs, formula, parseDecimal, parseRupiah, ASSET_GROUPS, groupOf, isCashGroup, isReceivable, isTrust, repairTrust, LIABILITY_GROUPS, usableOf, type AssetGroup, type BalanceGroup, type BudgetLine, type CfSection, type LiabilityGroup, type SpellEntry, type SpellField, type SpellUse } from "@/lib/finance";
import { creditPlan, customPlan, DEBT_SOURCES, dueDate, evenSchedule, expenseOf, expenseParts, hasSchedule, incomeOf, isDebtPay, isPlanned, isPurchase, planPayments, planProgress, planStatus, splitEven, type CreditCls, type SchedItem } from "@/lib/finance";
import { posNeeds, setAside } from "@/lib/finance-aside";
import { cfBudgetTxs, cfType, debtPaySummary, monthOutlook, type OutlookBill, dueStatus, planDueRows, planPaySplit, type DebtDue, type DueState } from "@/lib/finance";
import { balanceSheet, configureDebt, debtFlow, isSpend, monthlyChange, monthlyTotals, monthMoves, monthTotal, monthlyWealth, shiftYm, wealthSeries, type BalanceItem, type FinanceTx, type Position } from "@/lib/finance";
import { buildFinanceExport, EXPORT_TABS, monthRange, toCsvFile, toMarkdownFile, type ExportDoc, type ExportTab } from "@/lib/finance-export";
import { DICT, LANG_HTML, type DictKey, type Lang } from "@/lib/i18n";
import { usePageTitle } from "@/lib/meta";
import { FolderNote, OpenFolder } from "@/components/OpenFolder";
import { arrows, DateField, OPTION, Select } from "@/components/Picker";
import { Sheet } from "@/components/Sheet";
import { ScrollX } from "@/components/ScrollX";
import { MiniCalendar } from "@/components/shell/MiniCalendar";
import { Shell, SideSection } from "@/components/shell/Shell";
import { useServerNow, wibDate } from "@/lib/server-time";

// /finance — keuangan pribadi. HANYA mode admin (npm run dev): didaftarkan lewat lazy import yang dijaga
// import.meta.env.DEV di App.tsx, jadi di website online route ini tidak ada (404) dan kodenya terbuang.
// Data: private/finance.json di laptop (tidak masuk git). Dimuat saat dibuka, disimpan otomatis tiap berubah.
// LIMA TAB (hash URL): Dashboard · Monthly Cash Flow · Wealth System · Jurnal Transaksi · Buku Kas (paling kanan). Semua tab selain Dashboard
// mengikuti SATU PERIODE (state `ym`) yang diatur di PALING ATAS, di atas tab: pemilih Tahun + pemilih Bulan → ganti tahun/bulan = SEMUA
// angka di semua tab ikut berganti (tahun untuk tren/neraca/aset Dashboard, bulan untuk ringkasan & tab bulanan). DASHBOARD (diagram garis per tahun → Income Trend → Outcome Trend → pembatas →
// Ringkasan bulan terpilih [status surplus/defisit, rasio masuk-keluar] → Ringkasan Pemasukan & Pengeluaran [sumber menyusul] → Neraca Saldo
// → ASET & KEWAJIBAN [masing-masing: diagram batang + garis + tabel pertumbuhan per bulan, format = Income Trend])
// dan BUKU KAS (form catat: 4 jenis + pos Dari/Ke → saldo pos Wealth ikut bergeser). Aset & kewajiban diisi di tab WEALTH SYSTEM (tabel per golongan). Semua teks lewat kamus `fin.*` (5 bahasa).

// Urutan tab (kiri → kanan); Buku Kas selalu PALING KANAN. Kamus Ejaan (dictionary) = daftar ejaan baku, tidak ikut ekspor.
const TABS = ["dashboard", "cashflow", "wealth", "invest", "goals", "dictionary", "ledger", "drive", "learn", "guide", "glossary"] as const;
type Tab = (typeof TABS)[number];
const TOOL_TABS: Tab[] = ["dictionary"]; // Kamus ejaan: di bawah activity bar, bersama Belajar & Pengaturan
const DOC_TABS: Tab[] = ["learn", "guide", "glossary"]; // tombol buku di activity bar membuka Belajar (pintu ke Panduan & Glosarium)
const TAB_LABEL: Record<Tab, DictKey> = {
  dashboard: "fin.tab.dashboard",
  cashflow: "fin.tab.cashflow",
  wealth: "fin.tab.wealth",
  invest: "fin.tab.invest",
  goals: "fin.tab.goals",
  dictionary: "fin.tab.dictionary",
  ledger: "fin.tab.ledger",
  drive: "fin.tab.drive",
  learn: "fin.tab.learn",
  guide: "fin.tab.guide",
  glossary: "fin.tab.glossary",
};

/** Nama tempat pemakaian tulisan (tab Kamus Ejaan). */
const TAB_ICON = Object.fromEntries(Object.entries({ dashboard: "dashboard", cashflow: "cashflow", wealth: "scale", invest: "trend", goals: "target", dictionary: "letters", ledger: "pencil", drive: "cloud", learn: "learn", guide: "help", glossary: "glossary" } satisfies Record<Tab, LineIconName>).map(([k, name]) => [k, <LineIcon key={k} name={name} size={22} />])) as Record<Tab, ReactNode>;
const FIELD_LABEL: Record<SpellField, DictKey> = { item: "fin.cf.item", sub: "fin.cf.sub", category: "fin.category", pos: "fin.d.field.pos" };

const field = "rounded-lg w-full border border-fog bg-paper px-2 py-1.5 text-base";
const label = "block text-xs text-umber mb-1";
/** versi compact (Catat cepat di panel kanan) */
const fieldSm = "rounded-md w-full border border-fog bg-paper px-2 py-1 text-sm";
const labelSm = "block text-xs text-umber mb-0.5";
// Saran kategori = isi data (disimpan apa adanya), jadi tetap satu bahasa.
/** tab filter Kamus Ejaan: semua · per kelompok pemakaian · belum dipakai */
const DICT_TABS = ["all", "in", "out", "move", "pos", "sub", "unused"] as const;
type DictTab = (typeof DICT_TABS)[number];
const DICT_TAB_LABEL: Record<DictTab, DictKey> = { all: "fin.d.tab.all", in: "fin.d.tab.in", out: "fin.d.tab.out", move: "fin.d.tab.move", pos: "fin.d.tab.pos", sub: "fin.d.tab.sub", unused: "fin.d.tab.unused" };

/** Nama & keterangan golongan Wealth System (kamus fin.w.*). */
const G_LABEL: Record<BalanceGroup, DictKey> = {
  current: "fin.w.g.current",
  investment: "fin.w.g.investment",
  noncurrent: "fin.w.g.noncurrent",
  productive: "fin.w.g.productive",
  personal: "fin.w.g.personal",
  debt: "fin.w.g.debt",
  paylater: "fin.w.g.paylater",
  trust: "fin.w.g.trust",
  receivable: "fin.w.g.receivable",
};
const G_DESC: Record<BalanceGroup, DictKey> = {
  current: "fin.w.d.current",
  investment: "fin.w.d.investment",
  noncurrent: "fin.w.d.noncurrent",
  productive: "fin.w.d.productive",
  personal: "fin.w.d.personal",
  debt: "fin.w.d.debt",
  paylater: "fin.w.d.paylater",
  trust: "fin.w.d.trust",
  receivable: "fin.w.d.receivable",
};
type WealthPart = "assets" | "liabilities" | "networth";
const WEALTH_PARTS: WealthPart[] = ["assets", "liabilities", "networth"];
const PART_LABEL: Record<WealthPart, DictKey> = { assets: "fin.assets", liabilities: "fin.liabilities", networth: "fin.w.equity" };
/** Label satu pos: "Item · Sub-item" (mis. "PC · Monitor LG"). */
const posLabel = (b: { name?: string; sub?: string }) => (b.sub ? `${b.name || "—"} · ${b.sub}` : b.name || "—");

/** Jenis transaksi. Form Buku Kas punya 4 TAB (TX_TABS); dua tab punya pilihan di dalamnya:
 *  Pengeluaran = tunai saja (out) ·
 *  Utang/Piutang → Bayar utang (pay, type "debt") / Belanja paylater (credit = belanja dengan utang, type "debt") / Pinjam uang (borrow = disimpan type "transfer" DARI pos utang KE kas) /
 *  Pinjamkan (lend = transfer kas → piutang) / Piutang dibayar (lendBack = transfer piutang → kas) /
 *  Tidak dibayar (unpaid = disimpan type "out" DARI piutang).
 *  Pengeluarannya dihitung lewat expenseParts (finance.ts): konsumtif = pokok saat belanja, bayar utang = bunga + denda. */
type TxKind = "out" | "in" | "pay" | "transfer" | "credit" | "borrow" | "lend" | "lendBack" | "unpaid" | "trustIn" | "trustOut";
type TxTab = "out" | "in" | "debt" | "transfer";
const TX_TABS: TxTab[] = ["out", "in", "debt", "transfer"];
const TAB_OF: Record<TxKind, TxTab> = { out: "out", credit: "debt", in: "in", pay: "debt", borrow: "debt", lend: "debt", lendBack: "debt", unpaid: "debt", transfer: "transfer", trustIn: "transfer", trustOut: "transfer" };
/** ikon tab jenis transaksi (form compact di panel samping) */
function TxTabIcon({ tab }: { tab: TxTab }) {
  const d: Record<TxTab, ReactNode> = {
    out: <><path d="M12 19V5" /><path d="m6 11 6-6 6 6" /></>, // uang keluar
    in: <><path d="M12 5v14" /><path d="m6 13 6 6 6-6" /></>, // uang masuk
    debt: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10.5h18M7 15h4" /></>, // kartu / utang
    transfer: <><path d="M4 8h15l-4-4" /><path d="M20 16H5l4 4" /></>, // pindah antar pos
  };
  return <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{d[tab]}</svg>;
}
/** Pilihan yang belum diisi ditulis abu-abu, seperti "Pilih tanggal". */
const EMPTY = "[&>span]:text-umber";
/** Ikon pilihan di dalam tab jenis (Utang/Piutang & formulir sidebar: ikon saja). */
type TxChoice = Exclude<TxKind, "in" | "out">;
/** Pilihan di dalam tab; tab tanpa daftar (Pengeluaran, Pemasukan) tidak punya pilihan. */
const TAB_CHOICES: Partial<Record<TxTab, TxChoice[]>> = { debt: ["pay", "credit", "borrow", "lend", "lendBack", "unpaid"], transfer: ["transfer", "trustIn", "trustOut"] };
const USER = <><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 19.5c.7-3.5 3.3-5.3 6.5-5.3s5.8 1.8 6.5 5.3" /></>;
const FROM_USER = <>{USER}<path d="M22 9h-6M18.6 6.4 16 9l2.6 2.6" /></>;
const TO_USER = <>{USER}<path d="M16 9h6M19.4 6.4 22 9l-2.6 2.6" /></>;
const COIN = <><rect x="3" y="11" width="18" height="9.5" rx="2" /><circle cx="12" cy="15.75" r="1.9" /></>;
function TxKindIcon({ kind }: { kind: TxChoice }) {
  if (kind === "transfer") return <TxTabIcon tab="transfer" />;
  const d: Record<Exclude<TxChoice, "transfer">, ReactNode> = {
    credit: <><path d="M5.5 8h13l1 12.5h-15z" /><path d="M8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5" /></>, // tas belanja
    pay: <>{COIN}<path d="M12 8V2.5M9.3 5.2 12 2.5l2.7 2.7" /></>, // uang keluar untuk utang
    borrow: <>{COIN}<path d="M12 2.5V8M9.3 5.3 12 8l2.7-2.7" /></>, // uang pinjaman masuk
    trustIn: FROM_USER,
    trustOut: TO_USER,
    lend: TO_USER,
    lendBack: FROM_USER,
    unpaid: <>{USER}<path d="m17 6.5 5 5M22 6.5l-5 5" /></>,
  };
  return <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{d[kind]}</svg>;
}
const CHOICE_LABEL: Record<TxChoice, DictKey> = { credit: "fin.k.credit", pay: "fin.k.pay", borrow: "fin.k.borrow", lend: "fin.k.lend", lendBack: "fin.k.lendBack", unpaid: "fin.k.unpaid", transfer: "fin.k.between", trustIn: "fin.k.trustIn", trustOut: "fin.k.trustOut" };
const TX_TAB_LABEL: Record<TxTab, DictKey> = { out: "fin.out", in: "fin.in", debt: "fin.k.debt", transfer: "fin.k.transfer" };
const KIND_LABEL: Record<TxKind, DictKey> = { out: "fin.out", in: "fin.in", pay: "fin.k.pay", transfer: "fin.k.transfer", credit: "fin.k.credit", borrow: "fin.k.borrow", lend: "fin.k.lend", lendBack: "fin.k.lendBack", unpaid: "fin.k.unpaidKind", trustIn: "fin.k.trustIn", trustOut: "fin.k.trustOut" };
/** Jenis tampilan sebuah transaksi (data lama sudah dirapikan normalizeTxs: belanja utang selalu punya `credit`).
 *  `liab` = pid pos utang (tanpa titipan) → transfer DARI pos utang ditampilkan sebagai "Pinjam uang".
 *  `trust` = pid pos dana titipan → transfer DARI pos titipan = "Terima titipan", KE pos titipan = "Pakai / kembalikan titipan".
 *  `recv` = pid pos piutang → transfer KE piutang = "Pinjamkan", DARI piutang = "Piutang dibayar"; pengeluaran DARI piutang = "Tidak dibayar". */
const kindOf = (x: FinanceTx, liab?: Set<string>, trust?: Set<string>, recv?: Set<string>): TxKind =>
  x.type === "transfer" ? (x.from && trust?.has(x.from) ? "trustIn" : x.to && trust?.has(x.to) ? "trustOut" : x.from && liab?.has(x.from) ? "borrow" : x.to && recv?.has(x.to) ? "lend" : x.from && recv?.has(x.from) ? "lendBack" : "transfer") : x.type === "in" ? "in" : x.type === "debt" ? (x.credit ? "credit" : "pay") : x.from && recv?.has(x.from) ? "unpaid" : "out";
/** urutan golongan di dropdown pos = urutan tabel di Wealth System */
const GROUP_ORDER: BalanceGroup[] = [...ASSET_GROUPS, ...LIABILITY_GROUPS];

/** Nama bagian Monthly Cash Flow (kamus). */
const SEC_LABEL: Record<CfSection, DictKey> = { active: "fin.cf.active", other: "fin.cf.other", fixed: "fin.cf.fixed", variable: "fin.cf.variable", discretionary: "fin.cf.discretionary" };

/** Timestamp format jurnal pemilik, jam WIB: "dd/mm/yyyy HHMMSS". */
function stampWib(ts?: string) {
  if (!ts) return "—";
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(Date.parse(ts));
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? "";
  return `${g("day")}/${g("month")}/${g("year")} ${g("hour")}${g("minute")}${g("second")}`;
}

/** Unduh Blob sebagai berkas. */
function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sumBy(txs: FinanceTx[], type: "in" | "out", none: string) {
  const by = new Map<string, number>();
  for (const t of txs) {
    // pengeluaran per kategori lewat expenseParts (belanja dengan utang konsumtif, biaya utang)
    const parts = type === "in" ? (t.type === "in" ? [{ amount: t.amount, category: t.category }] : []) : expenseParts(t);
    for (const p of parts) by.set(p.category || none, (by.get(p.category || none) ?? 0) + p.amount);
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1]);
}

// tab di hash URL (tanpa setState di efek)
const subscribeHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
/** Ganti tab = ubah hash URL (pemicu hashchange → useSyncExternalStore). */
function setTab(next: Tab) {
  window.location.hash = next;
}
/** setTab yang selesai setelah halaman barunya tergambar. */
const goTab = (next: Tab) => new Promise<void>((done) => {
  window.addEventListener("hashchange", () => setTimeout(done), { once: true });
  setTab(next);
});
// #journal = tautan lama: Jurnal Transaksi sekarang bagian bawah Jurnal Umum (tab ledger)
const readTab = (): Tab => (window.location.hash === "#journal" ? "ledger" : (TABS as readonly string[]).find((x) => window.location.hash === `#${x}`) as Tab | undefined ?? "dashboard");

/** Kolom bilangan desimal (Q): selama diketik teksnya dipertahankan apa adanya ("1," / "1,5"), nilai dikirim bila terbaca. */
/** Kolom Rupiah: tampil berkelompok titik ("1.534.500"), tetapi SELAMA DIKETIK berupa angka polos ("1534500"). Dulu kolom
 *  diformat ulang tiap ketukan → menghapus satu digit ("1.534.50") terbaca desimal ,50 dan angka melompat. */
const GRP = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
/** Yang boleh diketik: angka saja, atau hitungan bila diawali "=" (lihat formula). */
const amountText = (v: string) => (v.trimStart().startsWith("=") ? v.replace(/[^\d.,+\-*/×÷−:x()%= ]/gi, "") : v.replace(/[^\d.,]/g, ""));
function MoneyInput({ value, onChange, className, blankZero = true, format = GRP.format }: { value: number | undefined; onChange: (n: number) => void; className: string; blankZero?: boolean; /** tampilan saat tidak diketik */ format?: (n: number) => string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value == null || (blankZero && value === 0) ? "" : format(value);
  return (
    <input
      inputMode="numeric"
      className={className}
      value={draft ?? shown}
      onFocus={(e) => {
        setDraft(value == null || (blankZero && value === 0) ? "" : String(value));
        const el = e.currentTarget;
        requestAnimationFrame(() => el.select());
      }}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        // khusus angka: selain digit, titik & koma langsung dibuang (huruf tidak pernah tampil)
        const v = amountText(e.target.value);
        setDraft(v);
        const n = v.startsWith("=") ? formula(v) : parseRupiah(v);
        if (n != null) onChange(n); // hitungan belum lengkap: nilai lama dibiarkan
      }}
      onKeyDown={(e) => {
        const n = e.key === "Enter" && draft?.startsWith("=") ? formula(draft) : null;
        if (n != null) { e.preventDefault(); setDraft(String(n)); }
      }}
    />
  );
}

/**
 * Angka saldo yang DIKUNCI: tampil sebagai teks + tombol ✎. Baru bisa diketik setelah ✎ diklik; disimpan hanya lewat ✓ / Enter,
 * dibatalkan lewat ✕ / Esc (klik di tempat lain tidak menyimpan apa pun). Selama diketik, selisih dari nilai lama ditampilkan.
 * Dipakai untuk Saldo awal & Saldo akhir di Sistem Kekayaan supaya tidak berubah tanpa sengaja.
 */
function LockedMoney({ value, onSave, label, money, t, children }: {
  value: number;
  onSave: (n: number) => void;
  /** nama kolom, untuk keterangan tombol ✎ */
  label: string;
  money: (n: number) => string;
  t: (typeof DICT)[Lang];
  /** catatan kecil di bawah angka (mis. Penyesuaian) */
  children?: ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const typed = draft == null ? value : draft.startsWith("=") ? formula(draft) : parseRupiah(draft);
  const n = typed ?? value;
  const save = () => { if (typed == null) return; if (n !== value) onSave(n); setDraft(null); }; // hitungan belum lengkap: jangan disimpan
  const cancel = () => setDraft(null);
  const editing = draft != null;
  // animasi "menulis" (globals.css) hanya setelah tombolnya diklik, bukan saat tabel pertama tampil
  const touched = useRef(false);
  if (editing) touched.current = true;
  const diff = n - value;
  return (
    <div>
      {!editing ? (
        <div key="view" className={`group flex items-start justify-end gap-1 px-1 py-1 text-right ${touched.current ? "write-out" : ""}`}>
          <div>
            <span>{money(value)}</span>
            {children}
          </div>
          <button
            type="button"
            title={t["fin.w.lockEdit"].replace("{x}", label)}
            aria-label={t["fin.w.lockEdit"].replace("{x}", label)}
            onClick={() => setDraft(value ? String(value) : "")}
            className="rounded px-0.5 text-xs leading-5 text-umber/50 hover:bg-hover hover:text-ink focus-visible:text-ink group-hover:text-umber"
          >
            <LineIcon name="pencil" />
          </button>
        </div>
      ) : (
        <div key="edit" className="write-in flex items-center gap-1 px-1 py-0.5">
          <input
            autoFocus
            inputMode="numeric"
            aria-label={label}
            className="w-full min-w-0 border-0 bg-transparent px-1 py-0.5 text-right tabular-nums focus:outline-none"
            value={draft}
            onFocus={(e) => { const el = e.currentTarget; requestAnimationFrame(() => el.select()); }}
            onChange={(e) => setDraft(amountText(e.target.value))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel(); } }}
          />
          <button type="button" title={t["fin.w.lockSave"]} aria-label={t["fin.w.lockSave"]} onClick={save} className="rounded px-1 text-olive hover:bg-hover"><LineIcon name="check" stroke={2.2} /></button>
          <button type="button" title={t["fin.w.lockCancel"]} aria-label={t["fin.w.lockCancel"]} onClick={cancel} className="rounded px-1 text-umber hover:bg-hover hover:text-red-800"><LineIcon name="close" stroke={2} /></button>
        </div>
      )}
      {/* selisih membuka dan menutup dengan halus, supaya baris di bawahnya tidak melompat */}
      <div aria-hidden={!editing} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none ${editing ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <span className={`block min-h-0 overflow-hidden px-1 text-right text-xs ${diff > 0 ? "text-olive" : diff < 0 ? "text-red-800" : "text-umber"}`}>
          {t["fin.w.lockDiff"].replace("{d}", diff === 0 ? "±0" : `${diff > 0 ? "+" : "−"}${money(Math.abs(diff))}`)}
        </span>
      </div>
    </div>
  );
}

/** Edit & Hapus di kolom terakhir baris: ikon di layar lebar (kolomnya menempel di kanan bila tabel terpotong, lihat .row-actions), tombol bertulisan di kartu HP. */
function RowActions({ onEdit, onDelete, t }: { onEdit: () => void; onDelete: () => void; t: (typeof DICT)[Lang] }) {
  const icon = "rounded p-1.5 align-middle text-umber hover:bg-hover max-md:inline-flex max-md:flex-1 max-md:items-center max-md:justify-center max-md:gap-2 max-md:rounded-lg max-md:border max-md:border-fog max-md:py-2.5 max-md:text-sm";
  return (
    <>
      <button type="button" data-edit-row aria-label={t["fin.edit"]} title={t["fin.edit"]} onClick={onEdit} className={`${icon} hover:text-ink max-md:text-ink`}><LineIcon name="pencil" /><span className="md:hidden">{t["fin.edit"]}</span></button>
      <button type="button" aria-label={t["fin.cf.delRow"]} title={t["fin.cf.delRow"]} onClick={onDelete} className={`${icon} hover:text-red-800 max-md:text-red-800`}><LineIcon name="trash" /><span className="md:hidden">{t["fin.cf.delRow"]}</span></button>
    </>
  );
}

type RowValues = Record<string, string | number>;
type RowField = { key: string; label: string; half?: boolean } & (
  | { type: "text" | "money" | "qty" | "date" }
  | { type: "combo"; combo: Partial<ComponentProps<typeof Combo>> & { options: string[] } }
  | { type: "pick"; options: { value: string; label: string }[] }
);

/** Formulir "+ Tambah baris" dan "Edit": isiannya dikirim oleh tabel asalnya. Baris baru dibuat saat disimpan, jadi batal tidak meninggalkan baris kosong. */
function RowForm({ title, fields, init, total, onSave, onClose, lang, t, format }: {
  title: string;
  /** isian pertama wajib diisi */
  fields: RowField[];
  init: RowValues;
  /** angka ringkasan di bawah isian (mis. Total = Jumlah × Harga) */
  total?: (v: RowValues) => number;
  /** hanya isian yang berubah */
  onSave: (changed: RowValues) => void;
  onClose: () => void;
  lang: Lang;
  t: (typeof DICT)[Lang];
  format: (n: number) => string;
}) {
  const [v, setV] = useState(init);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.querySelector<HTMLElement>("input, button")?.focus({ preventScroll: true }); }, []);
  const set = (key: string, x: string | number) => setV((o) => ({ ...o, [key]: x }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "string" ? x.trim() : x]));
    const changed = Object.fromEntries(Object.entries(clean).filter(([k, x]) => x !== init[k]));
    if (Object.keys(changed).length) onSave(changed); else onClose();
  };
  return (
    <Sheet wide title={title} onClose={onClose}>
      <form ref={form} onSubmit={submit} className="grid grid-cols-2 gap-x-3 gap-y-4 pt-1" data-row-form>
        {fields.map((f) => (
          <label key={f.key} className={`block min-w-0 ${f.half ? "" : "col-span-2"}`}>
            <span className="mb-1 block text-xs text-umber">{f.label}</span>
            {f.type === "money" ? <MoneyInput className="field text-ink tabular-nums" value={v[f.key] as number} onChange={(n) => set(f.key, n)} format={format} />
              : f.type === "qty" ? <DecimalInput className="field text-ink" value={v[f.key] as number} onChange={(n) => set(f.key, n)} />
              : f.type === "date" ? <DateField className="field text-ink" value={v[f.key] as string} onChange={(e) => set(f.key, e.target.value)} />
              : f.type === "combo" ? <Combo {...f.combo} className="field text-ink" maxLength={80} value={v[f.key] as string} onChange={(x) => set(f.key, x)} />
              : f.type === "pick" ? <Select className="field text-ink" value={v[f.key]} onChange={(e) => set(f.key, e.target.value)}>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
              : <input className="field text-ink" maxLength={80} value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} />}
          </label>
        ))}
        {total && <p className="col-span-2 flex justify-between border-t border-fog pt-3 text-ink"><span>{t["fin.total"]}</span><strong className="tabular-nums">{format(total(v))}</strong></p>}
        <div className="col-span-2 flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-umber hover:bg-hover hover:text-ink">{lang === "id" ? "Batal" : "Cancel"}</button>
          <button type="submit" disabled={!String(v[fields[0].key]).trim()} className="rounded-lg bg-brass px-4 py-2 font-semibold text-on-brass disabled:opacity-40">{t["fin.save"]}</button>
        </div>
      </form>
    </Sheet>
  );
}

/** Nama pos di Sistem Kekayaan: tombol yang membuka/menutup buku besar pos itu. */
function AccountName({ value, open, onToggle, t }: {
  value: string;
  open: boolean;
  onToggle: () => void;
  t: (typeof DICT)[Lang];
}) {
  return (
    <div className="flex items-start gap-1">
      <button
        type="button"
        aria-expanded={open}
        title={t["fin.bl.open"].replace("{x}", value || "—")}
        onClick={onToggle}
        className={`min-w-0 flex-1 px-1 py-1 text-left underline decoration-fog decoration-dotted underline-offset-4 hover:text-brass hover:decoration-brass ${open ? "font-bold text-brass decoration-brass" : ""}`}
      >
        {value || <span className="text-umber">—</span>}
      </button>
    </div>
  );
}

/** Sel "Bayar" di Debt payments: isi jumlah lalu tombol → onPay mengembalikan true bila tercatat (kolom dikosongkan). */
function PayCell({ className, label, onPay, initial = 0 }: { className: string; label: string; onPay: (n: number) => boolean; initial?: number }) {
  const [v, setV] = useState(initial);
  // isi bawaan mengikuti sisa tagihan (berubah setelah dibayar sebagian)
  useEffect(() => setV(initial), [initial]);
  return (
    <div className="flex items-center gap-1">
      <MoneyInput className={className + " text-right tabular-nums"} value={v} onChange={setV} />
      <button type="button" className="text-btn !py-0 text-xs" disabled={v <= 0} onClick={() => { if (onPay(v)) setV(0); }}>{label}</button>
    </div>
  );
}

/** satu baris JADWAL TIDAK RATA di form (teks mentah input) */
type SchedRow = { due: string; amount: string };
/** Baris jadwal mengikuti tenor: baris yang sudah ada dipertahankan; baris baru = tanggal bulanan dari tanggal pertama,
 *  jumlah = cicilan per bulan (bila diisi) atau pokok dibagi rata. */
function fitRows(rows: SchedRow[], tenor: number, firstDue: string, inst: number, principal: number): SchedRow[] {
  const n = Number.isInteger(tenor) && tenor >= 1 ? Math.min(600, tenor) : 0;
  const even = principal > 0 && n ? splitEven(principal, n) : [];
  return Array.from({ length: n }, (_, k) => rows[k] ?? { due: firstDue ? dueDate(firstDue, k) : "", amount: inst > 0 ? String(inst) : even[k] ? String(even[k]) : "" });
}
const rowsToSched = (rows: SchedRow[]): SchedItem[] => rows.map((r) => ({ due: r.due, amount: parseRupiah(r.amount) }));
/** isian jadwal cicilan kosong */
const NO_PLAN = { installment: "", tenor: "", firstDue: "", custom: false, sched: [] as SchedRow[], amtAuto: false };
const rowsIncomplete = (rows: SchedRow[]) => rows.some((r) => !r.due || !(parseRupiah(r.amount) > 0));
/** Tabel jadwal tidak rata: tanggal & jumlah tiap cicilan bisa diubah sendiri-sendiri. */
function ScheduleRows({ rows, onChange, disabled, cls, labels }: { rows: SchedRow[]; onChange: (r: SchedRow[]) => void; disabled?: boolean; cls: string; labels: { inst: string; date: string; amount: string } }) {
  const set = (k: number, patch: Partial<SchedRow>) => onChange(rows.map((r, i) => (i === k ? { ...r, ...patch } : r)));
  return (
    <table className="w-full text-sm tabular-nums">
      <thead><tr className="text-left text-xs text-umber"><th className="py-1 pr-2 font-normal">#</th><th className="px-1 font-normal">{labels.date}</th><th className="px-1 text-right font-normal">{labels.amount}</th></tr></thead>
      <tbody>
        {rows.map((r, k) => (
          <tr key={k} className="border-t border-fog">
            <td className="whitespace-nowrap py-1 pr-2 text-xs text-umber">{labels.inst.replace("{x}", String(k + 1)).replace("{n}", String(rows.length))}</td>
            <td className="px-1"><DateField aria-label={`${labels.date} ${k + 1}`} data-sched-due={k} disabled={disabled} className={cls} value={r.due} onChange={(e) => set(k, { due: e.target.value })} /></td>
            <td className="px-1"><RupiahInput aria-label={`${labels.amount} ${k + 1}`} data-sched-amt={k} disabled={disabled} className={cls + " text-right"} value={r.amount} onChange={(v) => set(k, { amount: v })} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DecimalInput({ value, onChange, className }: { value: number; onChange: (n: number) => void; className: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      inputMode="decimal"
      className={className}
      value={draft ?? String(value).replace(".", ",")}
      onFocus={() => setDraft(String(value).replace(".", ","))}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        // khusus angka: digit + satu pemisah desimal (koma/titik)
        const v = e.target.value.replace(/[^\d.,]/g, "").replace(/([.,].*)[.,]/g, "$1");
        setDraft(v);
        const n = parseDecimal(v);
        if (Number.isFinite(n) && n >= 0) onChange(n);
        else if (v === "") onChange(0);
      }}
    />
  );
}

/** Pemilih ‹ nilai ›. `as` = elemen judul label (h3 tahun, h4 bulan; gaya dari katalog .type-* di globals.css). */
function Stepper({ label: text, onPrev, onNext, prevLabel, nextLabel, as: Tag = "span", className = "font-display text-lg font-bold" }: { label: ReactNode; onPrev: () => void; onNext: () => void; prevLabel: string; nextLabel: string; as?: "span" | "h3" | "h4"; className?: string }) {
  return (
    <div className="flex items-center justify-center gap-4">
      <button type="button" className="text-btn !p-1 font-display !text-2xl !tracking-normal leading-none hover:!no-underline" aria-label={prevLabel} title={prevLabel} onClick={onPrev}><LineIcon name="left" /></button>
      <Tag className={`min-w-[8ch] text-center capitalize tabular-nums ${className}`}>{text}</Tag>
      <button type="button" className="text-btn !p-1 font-display !text-2xl !tracking-normal leading-none hover:!no-underline" aria-label={nextLabel} title={nextLabel} onClick={onNext}><LineIcon name="right" /></button>
    </div>
  );
}

export default function FinancePage() {
  usePageTitle();
  const { lang } = useLang();
  const navigate = useNavigate();
  const t = DICT[lang];
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  // HP: angka tabel anggaran tanpa awalan mata uang ("IDR"/"Rp") supaya tiga kolom muat
  const narrow = useSyncExternalStore(
    (cb) => { const mq = window.matchMedia("(max-width: 767px)"); mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); },
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false,
  );
  const fmt = useMemo(
    () => ({
      money: new Intl.NumberFormat(loc, { style: "currency", currency: "IDR", maximumFractionDigits: 0 }),
      pct: new Intl.NumberFormat(loc, { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" }),
      ratio: new Intl.NumberFormat(loc, { maximumFractionDigits: 2 }),
      monthYear: new Intl.DateTimeFormat(loc, { month: "long", year: "numeric", timeZone: "UTC" }),
      monthShort: new Intl.DateTimeFormat(loc, { month: "short", timeZone: "UTC" }),
      monthLong: new Intl.DateTimeFormat(loc, { month: "long", timeZone: "UTC" }),
    }),
    [loc],
  );

  /** angka uang tanpa "Rp", untuk tabel rapat yang menyebut satuannya sekali */
  const num = (n: number) => fmt.money.formatToParts(n).filter((x) => x.type !== "currency").map((x) => x.value).join("").replace(/\s/g, "").replace("-", "−");
  const tm = (n: number) => (narrow ? num(n) : fmt.money.format(n).replace("-", "−"));
  const tab = useSyncExternalStore(subscribeHash, readTab, () => "dashboard" as Tab);
  const lastDoc = useRef<DocLink | null>(null); // tautan Belajar terakhir yang dibuka, untuk morph saat kembali
  const now = useServerNow();
  const signal = useSignal(); // warna naik/turun (Pengaturan → Tampilan)
  const td = now != null ? wibDate(now) : null;
  const todayIso = td ? `${td.y}-${String(td.m + 1).padStart(2, "0")}-${String(td.d).padStart(2, "0")}` : "";

  const [txs, setTxs] = useState<FinanceTx[] | null>(null);
  useEffect(() => { if (txs) screenReady(); }, [txs]);
  const [dues, setDues] = useState<DebtDue[]>([]); // tagihan utang berjadwal (Cash Flow → Debt payments)
  const [goals, setGoals] = useState<Goal[]>([]); // Tujuan Keuangan (urutan = prioritas)
  // Tujuan: ikutkan Investasi ke kas bebas — dipakai tab Tujuan DAN panel kanan (Tujuan #1), jadi state-nya di sini
  const [goalsInv, setGoalsInvState] = useState(() => { try { return localStorage.getItem("finance-goals-inv") === "1"; } catch { return false; } });
  const setGoalsInv = (v: boolean) => { try { localStorage.setItem("finance-goals-inv", v ? "1" : "0"); } catch { /* */ } setGoalsInvState(v); };
  const [ddFrom, setDdFrom] = useState(""); // Debt payments → "Bayar dari" (pos kas)
  const [balances, setBalances] = useState<BalanceItem[]>([]); // posisi aset / kewajiban per bulan
  // Sistem Kekayaan punya dua bagian (tab di dalam halaman): Aset | Kewajiban — diingat selama sesi
  const [wealthPart, setWealthPartState] = useState<WealthPart>(() => { try { const v = sessionStorage.getItem("finance-wealth-part"); return WEALTH_PARTS.includes(v as WealthPart) ? (v as WealthPart) : "assets"; } catch { return "assets"; } });
  const setWealthPart = (v: WealthPart) => { try { sessionStorage.setItem("finance-wealth-part", v); } catch { /* */ } setWealthPartState(v); };
  const [budget, setBudget] = useState<BudgetLine[]>([]); // anggaran Monthly Cash Flow (berantai: lihat budgetAt)
  const [confirming, setConfirming] = useState<string[]>([]); // baris warisan yang sedang beranimasi ✓ sebelum disimpan
  const [ledgerOpen, setLedgerOpen] = useState<Set<string>>(() => new Set()); // pos yang buku besarnya terbuka (Sistem Kekayaan)
  const [rowOpen, setRowOpen] = useState<Set<string>>(() => new Set()); // HP: baris tabel (Kekayaan, Anggaran) yang detailnya dibuka (bawaan ringkas)
  const [stockMo, setStockMo] = useState<number | null>(null); // HP: bulan yang ditampilkan di tabel rincian Aset/Kewajiban
  const toggleRow = (id: string, el: Element) => toggleCard(el, rowOpen.has(id), () => setRowOpen((s) => (s.has(id) ? new Set() : new Set([id]))));
  const grp = useOpenGroups(); // grup baris ber-Item sama (tertutup bawaan); kunci = "<tabel>|<kunci grup>"
  const saveEditNow = useRef<(sure: boolean) => void>(() => {}); // saveEdit dari render terbaru, dipakai setelah pop-up konfirmasi dijawab
  const [editId, setEditId] = useState<string | null>(null); // pembelian dengan utang yang sedang diedit (panel)
  // pop-up Rencana Pelunasan (tab Kewajiban): draf tenggat manual (DebtDue) untuk satu pos utang; disimpan ke `dues` saat Simpan
  const [planView, setPlanView] = useState(""); // pid pos utang yang pop-up Rincian cicilannya terbuka
  const [payPlan, setPayPlan] = useState<{ pid: string; label: string; remaining: number; rows: DebtDue[]; inst: number; start: string } | null>(null);
  const [draft, setDraft] = useState({ cls: "" as CreditCls, source: "", category: "", note: "", amount: "", installment: "", tenor: "", firstDue: "", custom: false, sched: [] as SchedRow[], assetGroup: "productive" as AssetGroup });
  const [onlyUnclassified, setOnlyUnclassified] = useState(false); // filter Jurnal: centangnya
  const [jrUnclassified, setJrUnclassified] = useState(false); // isi tabelnya, menyusul setelah baris lama memudar
  const [notice, setNotice] = useState(""); // pesan penolakan (hapus/edit)
  const [spelling, setSpelling] = useState<SpellEntry[]>([]); // Kamus Ejaan
  const [dictForm, setDictForm] = useState({ word: "", aliases: "", note: "", q: "" });
  const [dictMsg, setDictMsg] = useState<{ at: "form" | "list"; bad: boolean; text: string } | null>(null);
  const [dictTab, setDictTab] = useState<DictTab>("all");
  const [dictDeleted, setDictDeleted] = useState<SpellEntry[]>([]); // entri kamus yang baru dihapus (untuk Urungkan)
  const [status, setStatus] = useState<"loading" | "ok" | "error" | "stale">("loading");
  // versi berkas saat dimuat/terakhir disimpan (dikirim saat simpan → server menolak bila berkas berubah dari luar) + isi terakhir yang sudah sinkron dengan berkas
  const revRef = useRef("");
  const syncedRef = useRef("");
  const [ym, setYm] = useState<string | null>(null); // bulan buku kas "YYYY-MM"
  // Saran untukmu: panel kanan terbuka/tertutup (diingat) + tips yang disembunyikan (id, per perangkat)
  const [tipsOpen, setTipsOpen] = useState(() => { try { return localStorage.getItem("finance-tips-open") === "1"; } catch { return false; } });
  const [hiddenTips, setHiddenTips] = useState<string[]>(() => { try { const v = JSON.parse(localStorage.getItem("finance-tips-hidden") ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } });
  // formulir Tambah/Edit yang terbuka: `id` ada = edit, kosong = baris baru untuk bagian/golongan itu
  const [rowForm, setRowForm] = useState<{ on: "line"; section: CfSection; id?: string } | { on: "linePos"; keys: string[]; label: string } | { on: "pos"; group: BalanceGroup; id?: string } | { on: "bill"; id?: string; pid?: string } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [rename, setRename] = useState<string | null>(null); // isian "Ganti nama vault"
  const [renameErr, setRenameErr] = useState("");
  const [vaultList, setVaultList] = useState<RecentVault[] | null>(null); // daftar "Ganti vault"
  const [form, setForm] = useState({
    date: "", kind: "out" as TxKind, from: "", to: "", category: "", amount: "", note: "", qty: "1", invoice: "", platform: "",
    // belanja dengan utang (Utang/Piutang → Belanja paylater): liab = pid pos utang yang ada, atau "new" (+ nama `source` & golongan `liabGroup`)
    source: "", cls: "" as CreditCls | "", installment: "", tenor: "", firstDue: "", assetGroup: "productive" as AssetGroup,
    liab: "", liabGroup: "paylater" as LiabilityGroup,
    // jadwal TIDAK RATA: custom = aktif, sched = baris (tanggal, jumlah) tiap cicilan
    custom: false, sched: [] as SchedRow[],
    // Jumlah OTOMATIS = total cicilan (jadwal tidak rata), sampai pengguna mengetik Jumlah sendiri (mis. harga barang → selisih = bunga)
    amtAuto: false,
    // id transaksi yang sedang DIUBAH lewat form ini ("" = mencatat baru)
    editing: "",
    // bayar utang
    principal: "", interest: "", fee: "", planTx: "",
    // Terima titipan: uangnya SUDAH ada di rekening → hanya pos titipan yang dibuat/ditambah (saldo kas tidak berubah)
    already: false,
    // pinjamkan: tanggal janji bayar
    due: "",
    // transfer antar-pos: "+<baris anggaran>" = disisihkan untuknya · "-<baris>" = diambil kembali · "" = transfer biasa
    aside: "",
    // terisi otomatis dari pos anggaran: Untuk anggaran (transfer) · Dari (belanja; fromBase = pilihan sendiri yang terakhir)
    asideAuto: false, fromAuto: false, fromBase: "",
  });

  // vault aktif (tanpa vault → kembali ke halaman utama)
  const [vault, setVault] = useState<Vault | null>(null);
  useEffect(() => {
    vaultApi.state().then((s) => (s.current ? setVault(s.current) : navigate("/", { replace: true }))).catch(() => {});
  }, [navigate]);
  useEffect(() => { if (vault) { void loadCatPrefs(); void loadDebtMode(); void loadNickname(); } }, [vault]);

  // muat dari berkas finance.json di vault aktif
  useEffect(() => {
    adminApi
      .getFinance()
      .then((d) => {
        // galat dari server (mis. belum ada vault) → JANGAN dianggap data kosong (bisa tertimpa saat simpan otomatis)
        const fail = d as { ok?: boolean; noVault?: boolean };
        if (fail.ok === false) {
          if (fail.noVault) navigate("/", { replace: true });
          else setStatus("error");
          return;
        }
        const bal0 = Array.isArray(d.balances) ? (d.balances as BalanceItem[]) : [];
        const liab = new Set(bal0.filter((b) => b.kind === "liability").map((b) => b.pid));
        const txsNew = normalizeTxs(Array.isArray(d.transactions) ? (d.transactions as FinanceTx[]) : [], liab);
        // pos Dana titipan yang golongannya hilang (bug simpan 2.5.2–2.5.4) dipulihkan; tersimpan otomatis karena berbeda dari data server
        const bal = repairTrust(bal0, txsNew);
        const budgetNew = Array.isArray(d.budget) ? (d.budget as BudgetLine[]) : [];
        const spellNew = Array.isArray(d.spelling) ? (d.spelling as SpellEntry[]) : [];
        setTxs(txsNew);
        setBalances(bal);
        setBudget(budgetNew);
        setSpelling(spellNew);
        const duesNew = Array.isArray(d.dues) ? (d.dues as DebtDue[]) : [];
        setDues(duesNew);
        const goalsNew = Array.isArray(d.goals) ? (d.goals as Goal[]) : [];
        setGoals(goalsNew);
        revRef.current = d.rev ?? "";
        syncedRef.current = JSON.stringify({ transactions: txsNew, balances: bal0, budget: budgetNew, spelling: spellNew, dues: duesNew, goals: goalsNew });
        setStatus("ok");
      })
      .catch(() => setStatus("error"));
  }, [navigate]);
  // simpan otomatis 0,5 dtk setelah berubah — HANYA bila data sudah termuat (txs == null saat muat gagal → berkas tidak
  // pernah ditimpa data kosong). Gagal simpan TIDAK menghentikan simpan berikutnya: tiap perubahan dicoba lagi, dan
  // selama gagal dicoba ulang tiap 5 dtk (tanda "belum tersimpan" tampil sampai berhasil).
  const [retry, setRetry] = useState(0);
  // SIMPAN SEKARANG (Storage & Backup → Simpan / Ctrl+S): menaikkan `flush` → simpan tanpa jeda 0,5 dtk; savedFlash = tulisan "Tersimpan" di title bar muncul sebentar
  const [flush, setFlush] = useState(0);
  const flushSeen = useRef(0);
  const [savedFlash, setSavedFlash] = useState(false);
  const saveNow = useCallback(() => {
    setFlush((n) => n + 1);
    setSavedFlash(true);
  }, []);
  useEffect(() => {
    if (!savedFlash) return;
    const id = setTimeout(() => setSavedFlash(false), 1500);
    return () => clearTimeout(id);
  }, [savedFlash]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveNow();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveNow]);
  // SIMPAN SAAT DITINGGALKAN, supaya perubahan yang masih dalam jeda 0,5 dtk tidak hilang. Desktop: electron/main.ts memanggil
  // window.__moneteaFlush lalu menunggu hasilnya sebelum menutup. Web/HP: saat halaman disembunyikan (pindah aplikasi, tutup tab).
  // Keduanya: saat pindah dari halaman ini.
  const latestRef = useRef({ txs, balances, budget, spelling, dues, goals, status });
  latestRef.current = { txs, balances, budget, spelling, dues, goals, status };
  // ANTREAN SIMPAN: semua penyimpanan (otomatis, Ctrl+S, tutup jendela) berjalan SATU PER SATU, dan versi berkas (revRef)
  // SELALU dicatat dari tiap simpan yang berhasil. Dulu: perubahan baru saat simpan masih berjalan membuat hasil simpan
  // itu diabaikan → simpan berikutnya membawa versi lama → server menolak ("berkas berubah") → penyimpanan berhenti.
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  type SaveResult = { ok: boolean; stale?: boolean; skipped?: boolean };
  const persist = useCallback((payload: { transactions: FinanceTx[]; balances: BalanceItem[]; budget: BudgetLine[]; spelling: SpellEntry[]; dues: DebtDue[]; goals: Goal[] }): Promise<SaveResult> => {
    const run = async (): Promise<SaveResult> => {
      const snapshot = JSON.stringify(payload);
      if (snapshot === syncedRef.current) return { ok: true, skipped: true };
      const r = await adminApi.saveFinance({ ...payload, baseRev: revRef.current }).catch(() => ({ ok: false, stale: false, rev: undefined as string | undefined }));
      if (r.ok) {
        revRef.current = r.rev ?? revRef.current;
        syncedRef.current = snapshot;
      }
      return { ok: r.ok, stale: r.stale };
    };
    const p = saveChain.current.then(run, run);
    saveChain.current = p.catch(() => undefined);
    return p;
  }, []);
  useEffect(() => {
    const w = window as unknown as { __moneteaFlush?: () => Promise<boolean> };
    const pending = () => {
      const L = latestRef.current;
      if (L.txs == null || L.status === "stale") return null;
      const p = { transactions: L.txs, balances: L.balances, budget: L.budget, spelling: L.spelling, dues: L.dues, goals: L.goals };
      return JSON.stringify(p) === syncedRef.current ? null : p;
    };
    const flushNow = async () => { const p = pending(); return p ? (await persist(p)).ok : true; }; // false = masih ada yang belum tersimpan
    const onHide = () => { if (document.visibilityState === "hidden") void flushNow(); };
    // menyimpan di browser butuh beberapa milidetik: selama belum selesai, browser bertanya dulu sebelum menutup.
    // Hanya web; di Electron ini akan menahan jendela tanpa pertanyaan.
    const onLeave = (e: BeforeUnloadEvent) => { if (isWeb && pending()) { void flushNow(); e.preventDefault(); } };
    w.__moneteaFlush = flushNow;
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      void flushNow();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onLeave);
      delete w.__moneteaFlush;
    };
  }, [persist]);
  const dirty = useMemo(
    () => txs != null && JSON.stringify({ transactions: txs, balances, budget, spelling, dues, goals }) !== syncedRef.current,
    // status ikut: berubah setelah simpan berhasil (syncedRef bukan state)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [txs, balances, budget, spelling, dues, goals, status, retry],
  );
  useEffect(() => {
    if (txs == null || status === "stale") return;
    // tidak ada perubahan nyata sejak dimuat/disimpan → JANGAN menulis berkas (dulu: membuka halaman saja sudah menimpa berkas)
    const snapshot = JSON.stringify({ transactions: txs, balances, budget, spelling, dues, goals });
    if (snapshot === syncedRef.current) return;
    const urgent = flushSeen.current !== flush;
    flushSeen.current = flush;
    let alive = true;
    const id = setTimeout(() => {
      void persist({ transactions: txs, balances, budget, spelling, dues, goals }).then((r) => {
        // hasil simpan SELALU dicatat (di persist); status hanya diperbarui oleh simpan yang masih terbaru
        if (r.ok) {
          if (alive) setStatus("ok");
        } else if (r.stale) {
          setStatus("stale");
        } else if (alive) {
          setStatus("error");
          setTimeout(() => alive && setRetry((n) => n + 1), 5000);
        }
      });
    }, urgent ? 0 : 500);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [txs, balances, budget, spelling, dues, goals, retry, status, flush, persist]);

  // REKSADANA: (1) kolom unit yang dibuang Monetea versi lama dipulihkan dari salinan perangkat ini, sekali saat dibuka;
  // (2) saldo rupiah selalu disamakan dengan unit × NAB; (3) salinan perangkat diperbarui.
  const fundsReady = useRef(false);
  useEffect(() => {
    if (txs == null || !vault || !todayIso || status === "stale") return;
    const key = `monetea-fund-backup:${vault.id}`;
    let books = { balances, txs };
    if (!fundsReady.current) {
      fundsReady.current = true;
      try { books = restoreFunds(books, JSON.parse(localStorage.getItem(key) ?? "null") as FundBackup | null); } catch { /* salinan rusak: abaikan */ }
    }
    const next = revalueFunds(books.balances, books.txs, todayIso.slice(0, 7));
    if (next !== balances) setBalances(next);
    if (books.txs !== txs) setTxs(books.txs);
    const copy = fundBackup({ balances: next, txs: books.txs });
    if (copy) try { localStorage.setItem(key, JSON.stringify(copy)); } catch { /* penyimpanan penuh */ }
  }, [txs, balances, vault, todayIso, status]);

  // Escape menutup panel Ubah
  useEffect(() => {
    if (!editId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setEditId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editId]);
  const all = useMemo(() => txs ?? [], [txs]);
  // CARA HITUNG UTANG (pengaturan vault): disetel SEBELUM semua hitungan di render ini (expenseParts dkk. membacanya)
  const [debtMode] = useDebtMode(); // diubah di Pengaturan → Perhitungan
  // pos titipan ditentukan per pid: baris perubahan bulan berikutnya (tanpa `group`) tidak boleh membuatnya terhitung utang
  const trustPids = new Set(balances.filter((b) => isTrust(b)).map((b) => b.pid));
  configureDebt(debtMode, all, new Set(balances.filter((b) => b.kind === "liability" && !trustPids.has(b.pid)).map((b) => b.pid)));
  const calMarks = useMemo(() => new Set(all.map((x) => x.date)), [all]);
  /** Saran isian kolom jurnal: nilai bawaan + yang pernah dipakai. */
  // catatan terbaru dulu
  const pastNotes = useMemo(() => [...new Set([...(txs ?? [])].sort((a, b) => b.date.localeCompare(a.date)).map((x) => x.note).filter((v): v is string => !!v))], [txs]);
  const speller = useMemo(() => makeSpeller(spelling), [spelling]);
  // saran kategori/Item: bawaan + ejaan baku di Kamus + yang pernah dipakai (sudah dibakukan, tanpa duplikat ejaan).
  // Preferensi saran (cat-prefs): kategori bawaan bisa disembunyikan (yang sudah dipakai tetap muncul) + kategori tertentu disembunyikan (×).
  const catPrefs = useCatPrefs();
  const cats = useMemo(() => {
    const seen = new Map<string, string>();
    const hidden = new Set(catPrefs.prefs.hidden);
    for (const c of [...spelling.map((e) => e.word), ...(catPrefs.prefs.hideDefaults ? [] : DEFAULT_CATS), ...all.map((x) => x.category), ...budget.map((b) => b.item)]) {
      const v = speller.canon(c ?? "");
      if (v && !hidden.has(catKey(v)) && !seen.has(looseKey(v))) seen.set(looseKey(v), v);
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, "id"));
  }, [all, budget, spelling, speller, catPrefs.prefs]);
  const groups = useMemo(() => wordGroups({ txs: all, budget, balances, dict: spelling }), [all, budget, balances, spelling]);
  // saran sesuai jenis yang sedang diisi; sisanya masuk "Kelompok lain" (muncul saat mengetik)
  const catsFor = (g: "in" | "out" | "move") => {
    const base = new Set((catPrefs.prefs.hideDefaults ? [] : g === "in" ? DEFAULT_IN_CATS : g === "out" ? DEFAULT_OUT_CATS : []).map((c) => speller.key(c)));
    const mine = (c: string) => base.has(speller.key(c)) || groups.of(c).has(g);
    return { options: cats.filter(mine), others: cats.filter((c) => !mine(c)) };
  };
  // saran Sub-item: yang pernah dipakai sebagai Sub-item; kata kamus lainnya muncul saat mengetik
  const subCombo = () => {
    const used = [...new Set(budget.map((b) => speller.canon(b.sub)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id"));
    const keys = new Set(used.map((s) => speller.key(s)));
    return { options: used, others: spelling.map((e) => e.word).filter((w) => !keys.has(speller.key(w))) };
  };
  // props dropdown Kategori/Item: × per baris + tombol sembunyikan kategori bawaan
  const catCombo = (g: "in" | "out" | "move") => ({
    ...catsFor(g),
    onRemove: catPrefs.hide,
    removeLabel: lang === "id" ? "Sembunyikan dari saran" : "Hide from suggestions",
    footer: <DefaultCatsFooter count={DEFAULT_CATS.length} hidden={catPrefs.prefs.hideDefaults} onConfirm={() => catPrefs.setHideDefaults(true)} />,
  });

  // HP: form catat transaksi muncul sebagai pop-up (layar penuh) dari deretan tombol jenis transaksi; tutup otomatis setelah tersimpan
  const [txSheet, setTxSheet] = useState(false);
  const txSheetBase = useRef<unknown>(null);
  // Menu catat transaksi: HP = isinya muncul berurutan saat dibuka; ganti jenis = kolom isian bergeser ke susunan barunya
  const txBox = useRef<HTMLDivElement>(null);
  const txSpots = useRef<{ kind: TxKind; spots: Spots }>({ kind: form.kind, spots: new Map() });
  const txFields = () => [...(txBox.current?.querySelectorAll<HTMLElement>("form > :first-child > *, form > :not(:first-child)") ?? [])];
  useLayoutEffect(() => {
    if (txSheet) stagger([...(txBox.current?.querySelectorAll("[data-tx-head]") ?? []), ...txFields()], 45);
  }, [txSheet]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const spots = spotsOf(txFields());
    if (txSpots.current.kind !== form.kind) moveFrom(txSpots.current.spots, spots);
    txSpots.current = { kind: form.kind, spots };
  });
  // HP: Jurnal Transaksi ringkas (5 terbaru) + "Lihat selengkapnya"; ketuk kartu = buka rincian
  const [jrAll, setJrAll] = useState(false);
  const [jrOpen, setJrOpen] = useState<string | null>(null);
  useEffect(() => { if (txSheet && txSheetBase.current !== all) setTxSheet(false); }, [all, txSheet]);
  useEffect(() => { if (form.editing && window.matchMedia("(max-width: 767px)").matches) { txSheetBase.current = all; setTxSheet(true); } }, [form.editing]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!todayIso || txs == null) {
    return <p className="text-umber">{status === "error" ? t["fin.loadError"] : t["fin.loading"]}</p>;
  }

  const thisMonth = todayIso.slice(0, 7);
  const month = ym ?? thisMonth;
  const sMonth = month; // ringkasan dashboard memakai bulan yang sama dengan tab bulanan
  const yr = Number(month.slice(0, 4)); // tahun = tahun dari periode aktif (pemilih paling atas)
  const ymDate = (s: string) => Date.parse(`${s}-01T00:00:00Z`);

  // ── POSISI WEALTH (berantai, lihat wealthSeries) ──
  const formYm = (form.date || todayIso).slice(0, 7);
  const lastYm = [month, thisMonth, `${yr}-12`, formYm].sort().at(-1)!;
  const series = wealthSeries(balances, all, "0000-00", lastYm);
  const posAt = (m: string): Position[] => series.get(m) ?? [];
  /** nama terakhir tiap pos (untuk transaksi lama yang posnya sudah ditutup) */
  const pidName = new Map<string, string>();
  for (const b of [...balances].sort((a, c) => a.ym.localeCompare(c.ym))) if (b.name !== undefined || b.sub !== undefined) pidName.set(b.pid, posLabel({ name: b.name ?? "", sub: b.sub }));
  /** nama tagihan (OutlookBill) untuk panel Arus Kas & Saran untukmu: pos utang (+ belanjanya bila cicilan otomatis) atau Item · Sub-item anggaran */
  const billName = (b: OutlookBill, m: string) => {
    if (b.lineId) { const l = budgetAt(budget, m).lines.find((x) => x.id === b.lineId) ?? budget.filter((x) => (x.key ?? x.id) === b.lineId).at(-1); return l ? [l.item, l.sub].filter(Boolean).join(" · ") || "—" : "—"; }
    const p = posAt(m).find((x) => x.pid === b.pid);
    const plan = b.planTx ? all.find((x) => x.id === b.planTx) : undefined;
    return (p ? posLabel(p) : pidName.get(b.pid ?? "") ?? "?") + (plan ? ` · ${plan.note || plan.category}` : "");
  };
  const flowText = (x: FinanceTx) => (x.from || x.to ? `${x.from ? pidName.get(x.from) ?? "?" : "—"} → ${x.to ? pidName.get(x.to) ?? "?" : "—"}` : "");

  // ── BUKU KAS ──
  const inMonth = all.filter((x) => x.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  const inc = monthTotal(all, month, "in");
  const out = monthTotal(all, month, "out");
  /** pid pos UTANG (tanpa dana titipan; transfer DARI pos ini = pinjam uang) · pid pos DANA TITIPAN */
  const liabSet = new Set(balances.filter((b) => b.kind === "liability" && !trustPids.has(b.pid)).map((b) => b.pid));
  const trustSet = trustPids;
  const recvSet = new Set(balances.filter((b) => isReceivable(b)).map((b) => b.pid));
  const moves = monthMoves(all, month, liabSet);
  /** ringkasan utang bulan terpilih, TERPISAH per golongan Wealth (golongan tanpa pos tidak ditampilkan) */
  const paylaterPids = new Set(balances.filter((b) => b.group === "paylater").map((b) => b.pid));
  const debtSums = (["debt", "paylater"] as const).map((g) => {
    const pids = new Set([...liabSet].filter((p) => paylaterPids.has(p) === (g === "paylater")));
    const txs = all.filter((x) => (x.from && pids.has(x.from)) || (x.to && pids.has(x.to)));
    return { g, n: pids.size, left: posAt(month).filter((p) => pids.has(p.pid)).reduce((s, p) => s + p.amount, 0), ...debtFlow(txs, month, pids), moved: monthMoves(txs, month, pids).debt };
  }).filter((x) => x.n > 0);
  const balance = all.reduce((s, x) => s + incomeOf(x) - expenseOf(x), 0);
  // saldo kas sebenarnya = aset lancar di Wealth System pada akhir bulan terpilih (null = belum ada pos bulan itu)
  const cashPos = posAt(month).filter((p) => p.kind === "asset" && p.group === "current");
  const cashNow = cashPos.length ? cashPos.reduce((s, p) => s + p.amount, 0) : null;
  // pilihan pos Dari/Ke = posisi bulan tanggal transaksi
  const formPos = posAt(formYm);
  const posById = new Map(formPos.map((p) => [p.pid, p]));
  const recvOpt = formPos.filter(isReceivable);
  const assetsOpt = formPos.filter((p) => p.kind === "asset" && !isReceivable(p));
  const liabOpt = formPos.filter((p) => p.kind === "liability" && !isTrust(p));
  const trustOpt = formPos.filter((p) => isTrust(p));
  // transaksi yang sedang DIUBAH (form.editing): nilainya sendiri sudah ikut di saldo → ditambahkan kembali saat memeriksa batas
  const editOrig = form.editing ? all.find((x) => x.id === form.editing) : undefined;
  /** pilihan Dari/Ke per jenis: Pemasukan KE kas · Tunai & Bayar utang DARI kas · Pinjam uang DARI pos utang KE kas · Transfer aset ↔ aset */
  const optsFor = (k: TxKind) => {
    // catatan lama yang memakai aset lain tetap menampilkan pos itu saat diubah, supaya saldonya tidak bergeser
    const old = editOrig && kindOf(editOrig, liabSet, trustSet, recvSet) === k ? [editOrig.from, editOrig.to] : [];
    const cashOpt = assetsOpt.filter((p) => p.group === "current" || old.includes(p.pid)); // kas = pos Aset Lancar
    return {
      from: k === "in" || k === "credit" ? [] : k === "borrow" ? liabOpt : k === "trustIn" ? trustOpt : k === "transfer" ? assetsOpt : k === "lendBack" ? recvOpt : k === "unpaid" ? recvOpt.filter((p) => p.amount > 0 || old.includes(p.pid)) : cashOpt,
      to: k === "out" || k === "unpaid" || k === "credit" ? [] : k === "pay" ? liabOpt : k === "trustOut" ? trustOpt : k === "in" || k === "borrow" || k === "trustIn" || k === "lendBack" ? cashOpt : k === "lend" ? recvOpt : assetsOpt,
    };
  };
  const { from: fromOpts, to: toOpts } = optsFor(form.kind);
  // ── DISISIHKAN (finance-aside.ts): baris anggaran yang bisa dituju transfer ini, dan sisihan di pos asal yang bisa diambil kembali
  const asideName = (key: string) => billName({ key, date: "", left: 0, lineId: key }, formYm);
  const asideTo = form.kind === "transfer" ? budgetAt(budget, formYm).lines.filter((l) => cfType(l.section) === "out" && (l.item.trim() || l.sub.trim())).map((l) => l.id) : [];
  if (editOrig?.aside && !editOrig.aside.back && form.kind === "transfer" && !asideTo.includes(editOrig.aside.line)) asideTo.push(editOrig.aside.line);
  const asideBack = form.kind === "transfer" && form.from
    ? [...setAside(budget, editOrig ? all.filter((x) => x.id !== editOrig.id) : all, formYm, editOrig ? wealthSeries(balances, all.filter((x) => x.id !== editOrig.id), formYm, formYm).get(formYm) ?? [] : formPos, spelling)].flatMap(([key, a]) => (a.by.get(form.from) ? [{ key, amount: a.by.get(form.from)! }] : []))
    : [];
  /** baris yang dibiayai pos tujuan: ditawarkan paling atas */
  const asideMine = form.to ? budgetAt(budget, formYm).lines.filter((l) => l.pos === form.to && asideTo.includes(l.id)).map((l) => l.id) : [];
  /** pilihan yang masih berlaku (bulan atau pos asal bisa berganti sesudah dipilih) */
  const asidePick = (form.aside[0] === "+" && asideTo.includes(form.aside.slice(1))) || (form.aside[0] === "-" && asideBack.some((b) => b.key === form.aside.slice(1))) ? form.aside : "";
  /** Belanja: Dari mengikuti pos yang membiayai baris anggarannya, sampai dipilih sendiri. Pencocokan barisnya sama dengan Aktual. */
  const withFrom = (f: typeof form): typeof form => {
    if (f.kind !== "out" || f.editing || (f.from && !f.fromAuto)) return f;
    const cash = optsFor("out").from, ok = (pid?: string) => (pid && cash.some((p) => p.pid === pid) ? pid : "");
    const lines = budgetAt(budget, formYm).lines;
    const category = speller.canon(f.category);
    const hit = category ? allocateActuals(lines, [{ id: "x", date: `${formYm}-01`, type: "out", category, amount: 1, note: f.note }], formYm, spelling).hits[0] : undefined;
    const same = category ? new Set(lines.filter((l) => cfType(l.section) === "out" && speller.key(l.item) === speller.key(category)).map((l) => l.pos ?? "")) : new Set<string>();
    const pid = hit ? lines.find((l) => l.id === hit.lineId)?.pos : same.size === 1 ? [...same][0] : undefined;
    return { ...f, from: ok(pid) || ok(f.fromBase), fromAuto: true };
  };
  /** Transfer: pos tujuan yang membiayai tepat satu baris → barisnya langsung terpilih (kecuali sedang mengambil sisihan) */
  const withAside = (f: typeof form): typeof form => {
    if (f.kind !== "transfer" || f.editing || (f.aside && !f.asideAuto) || asideBack.length > 0) return f;
    const mine = budgetAt(budget, formYm).lines.filter((l) => l.pos && l.pos === f.to && asideTo.includes(l.id));
    return mine.length === 1 ? { ...f, aside: `+${mine[0].id}`, asideAuto: true } : { ...f, aside: "", asideAuto: false };
  };
  const txChoices = TAB_CHOICES[TAB_OF[form.kind]];
  /** uang MASUK ke kas dari pos kewajiban (pinjam uang / terima titipan) → kolom jurnal memakai pos tujuan */
  const loanIn = form.kind === "borrow" || form.kind === "trustIn" || form.kind === "lendBack";
  const lending = form.kind === "lend" || form.kind === "lendBack";
  /** janji bayar yang masih berlaku (piutang lunas → pinjaman berikutnya mulai tanpa tanggal lama) */
  const dueOf = (pid: string) => { const p = posById.get(pid); return p && p.amount > 0 ? p.due ?? "" : ""; };
  /** Terima titipan yang uangnya sudah ada di rekening: tidak ada transaksi, hanya pos titipan */
  const tAlready = form.kind === "trustIn" && form.already && !form.editing;
  const needBoth = form.kind === "pay" || lending || form.kind === "transfer" || form.kind === "borrow" || form.kind === "trustOut" || (form.kind === "trustIn" && !tAlready);
  /** ganti jenis: Dari/Ke dipertahankan hanya bila masih ada di pilihan jenis baru */
  const setKind = (k: TxKind) => {
    const o = optsFor(k);
    const keep = (v: string, list: Position[]) => (list.some((p) => p.pid === v) ? v : "");
    const to = keep(form.to, o.to);
    setForm({ ...form, kind: k, from: keep(form.from, o.from), to, due: k === "lend" ? dueOf(to) : "", aside: "", asideAuto: false, planTx: "", principal: "", interest: "", fee: "", already: false, ...(k !== "credit" && form.amtAuto ? { amtAuto: false, amount: "" } : {}) }); // Jumlah otomatis dari cicilan paylater tidak terbawa ke jenis lain
  };
  /** bunga terjadwal yang belum dibayar → sisa utang di pilihan pos sama dengan tabel utang */
  const restInterest = (pid: string) => { const i = planInterest(pid, all.filter((x) => x.date <= `${formYm}-31`)); return i.total - i.paid; };
  /** isi dropdown pos, DIKELOMPOKKAN per tabel Wealth (Aset Lancar, Investasi, …, Utang & Tunggakan, Paylater) */
  const posOptions = (list: Position[]) =>
    GROUP_ORDER.map((g) => {
      const l = list.filter((p) => p.group === g);
      return l.length ? (
        <optgroup key={g} label={t[G_LABEL[g]]}>
          {l.map((p) => <option key={p.pid} value={p.pid}>{posLabel(p)} · {fmt.money.format(p.amount + (p.kind === "liability" ? restInterest(p.pid) : 0))}</option>)}
        </optgroup>
      ) : null;
    });
  /** kolom pos utang BARU (nama + tabel) — dipakai Belanja paylater dan Pinjam uang */
  const newLiabFields = (fld = field, lbl = label, fid = (x: string) => "f-" + x) => (
    <>
      <div className="sm:col-span-3"><label className={lbl} htmlFor={fid("nl")}>{t["fin.c.newName"]}</label><Combo id={fid("nl")} options={[...DEBT_SOURCES]} className={fld} maxLength={40} value={form.source} onChange={(v) => setForm({ ...form, source: v })} /></div>
      <div className="sm:col-span-3">
        <label className={lbl} htmlFor={fid("ng")}>{t["fin.c.newGroup"]}</label>
        <Select id={fid("ng")} className={fld} value={form.liabGroup} onChange={(e) => setForm({ ...form, liabGroup: e.target.value as LiabilityGroup })}>
          {LIABILITY_GROUPS.map((g) => <option key={g} value={g}>{t[G_LABEL[g]]}</option>)}
        </Select>
      </div>
    </>
  );
  /** jenis ini butuh pos kas, tetapi bulan itu belum punya */
  const noCash = !tAlready && !["credit", "unpaid", "transfer"].includes(form.kind) && !(form.kind === "in" || loanIn ? toOpts : fromOpts).length;
  // Pemasukan/pengeluaran WAJIB memilih pos bila bulan itu sudah punya pos Wealth (pencatatan berantai) — supaya
  // saldo Wealth tidak diam-diam berbeda dari Buku Kas. Bulan tanpa pos (rekap lama) tetap boleh tanpa pos.
  const missingPos = formPos.length > 0 && ((form.kind === "in" && !form.to) || (form.kind === "out" && !form.from));
  // ── belanja dengan utang: hitungan rencana cicilan (ditampilkan sebelum disimpan) ──
  const cPrincipal = parseRupiah(form.amount);
  const cInstallment = parseRupiah(form.installment);
  const cTenor = Number(form.tenor);
  // jadwal cicilan OPSIONAL: kosong semua = tanpa jadwal; diisi sebagian = belum lengkap. TIDAK RATA (custom) = baris sendiri-sendiri.
  const cCustom = form.custom && form.sched.length > 0;
  const cSched = cCustom || !noSchedule(cInstallment, cTenor, form.firstDue);
  const cPlanIncomplete = cCustom ? rowsIncomplete(form.sched) : cSched && (!(cInstallment > 0) || !(cTenor >= 1) || !form.firstDue || (form.kind === "borrow" && !(Number.isInteger(cTenor) && cTenor <= 600)));
  const cPlan = cCustom
    ? customPlan(cPrincipal, [...rowsToSched(form.sched)].sort((a, b) => a.due.localeCompare(b.due)))
    : form.kind === "borrow" && cSched && !cPlanIncomplete
    ? customPlan(cPrincipal, evenSchedule(cInstallment, Math.floor(cTenor), form.firstDue))
    : { ...creditPlan(cPrincipal, cInstallment, cTenor), dues: form.firstDue && cTenor >= 1 ? Array.from({ length: Math.min(600, cTenor) }, (_, k) => dueDate(form.firstDue, k)) : [] };
  /** Belanja paylater: Jumlah otomatis = total cicilan (cicilan × tenor, atau jumlah semua baris jadwal tidak rata) bila amtAuto */
  const withAutoAmt = <F extends typeof form>(f: F): F => {
    if (!f.amtAuto || f.kind !== "credit") return f;
    const total = f.custom ? rowsToSched(f.sched).reduce((t0, r) => t0 + (r.amount > 0 ? r.amount : 0), 0) : parseRupiah(f.installment) * Math.max(0, Math.floor(Number(f.tenor) || 0));
    return { ...f, amount: total > 0 ? String(total) : "" };
  };
  /** ganti tanggal transaksi: tanggal cicilan pertama yang masih otomatis (sebulan sesudahnya) ikut bergeser */
  const withDate = (f: typeof form, date: string): typeof form => {
    const follow = !f.editing && (f.kind === "credit" || f.kind === "borrow") && !!date && !!f.firstDue && f.firstDue === dueDate(f.date || todayIso, 1);
    if (!follow) return { ...f, date };
    const firstDue = dueDate(date, 1);
    return { ...f, date, firstDue, sched: f.sched.map((r, k) => ({ ...r, due: dueDate(firstDue, k) })) };
  };
  /** ubah tenor / tanggal pertama / cicilan → baris jadwal tidak rata ikut menyesuaikan */
  const patchPlanForm = (patch: Partial<typeof form>) => {
    const f = { ...form, ...patch };
    if (f.kind === "credit" && !f.amount.trim()) f.amtAuto = true; // Jumlah masih kosong → diisi dari cicilan
    if (!f.custom) return setForm(withAutoAmt(f));
    const reDate = patch.firstDue !== undefined && patch.firstDue !== form.firstDue;
    const rows = reDate ? f.sched.map((r, k) => ({ ...r, due: f.firstDue ? dueDate(f.firstDue, k) : r.due })) : f.sched;
    setForm(withAutoAmt({ ...f, sched: fitRows(rows, Number(f.tenor), f.firstDue, parseRupiah(f.installment), f.amtAuto ? 0 : parseRupiah(f.amount)) }));
  };
  const cCls: CreditCls = form.cls === "productive" ? "productive" : "consumptive";
  const cNewLiab = form.liab === "new";
  const cLiabOk = cNewLiab ? !!form.source.trim() : !!form.liab && posById.get(form.liab)?.kind === "liability";
  const creditOk = cLiabOk && cPrincipal > 0 && (cCls !== "consumptive" || !!speller.canon(form.category)) && (!cSched || (!cPlanIncomplete && cPlan.ok));
  // Pinjam uang ke pemberi pinjaman BARU (belum ada posnya): pos dibuat saat disimpan
  const bNewLiab = form.kind === "borrow" && form.from === "new";
  // Terima titipan dari pos titipan BARU: pos dibuat saat disimpan (golongan Dana titipan)
  const tNewTrust = form.kind === "trustIn" && form.from === "new";
  // Pinjamkan ke orang BARU: pos piutang dibuat saat disimpan
  const rNew = form.kind === "lend" && form.to === "new";
  // Pakai titipan: jumlah tidak boleh melebihi sisa titipan (nilai transaksi yang sedang diubah ditambahkan kembali)
  const trustTarget = form.kind === "trustOut" ? posById.get(form.to) : undefined;
  // ── bayar utang: pokok + bunga + denda; cicilan berikutnya terisi otomatis dari jadwal pembelian ──
  const payTarget = form.kind === "pay" ? posById.get(form.to) : undefined;
  /** pinjaman tunai dari pos utang ini (dengan atau tanpa jadwal) */
  const loansOf = (pid: string) => all.filter((x) => x.type === "transfer" && x.from === pid && liabSet.has(pid));
  const boughtOn = (pid: string) => all.some((x) => isPurchase(x) && x.from === pid);
  // yang bisa dipilih saat Bayar utang: semua yang berjadwal + pinjaman tanpa jadwal bila posnya bercampur dengan belanja
  // (tanpa tautan, pokok pinjaman di pos campuran terhitung pengeluaran dua kali)
  const plansFor = (pid: string) => {
    const mixed = boughtOn(pid);
    const loans = new Set(loansOf(pid).map((x) => x.id));
    return all.filter((x) => x.from === pid && (isPlanned(x) ? hasSchedule(x.credit) : mixed && loans.has(x.id)));
  };
  /** pinjaman yang sudah dicicil: pokok, pemberi pinjaman & jadwal dikunci (sama seperti belanja paylater) */
  const loanLocked = !!editOrig && editOrig.type === "transfer" && planPayments(editOrig, all).length > 0;
  const payPlans = form.kind === "pay" && form.to ? plansFor(form.to) : [];
  const pPrincipal = parseRupiah(form.principal);
  const pInterest = parseRupiah(form.interest);
  const pFee = parseRupiah(form.fee);
  // saldo pos asal (aset) — hanya untuk PERINGATAN (tidak memblokir simpan: saldo Wealth bisa belum direkonsiliasi)
  const fromPosCash = (() => { const p = posById.get(form.from); return p && p.kind === "asset" ? p.amount : null; })();
  const formAmount = form.kind === "pay" ? pPrincipal + pInterest + pFee : form.kind === "credit" ? cPrincipal : parseRupiah(form.amount);
  /** isi pokok & bunga cicilan berikutnya (pokok dibatasi sisa pokok) */
  const autofill = (to: string, planId: string) => {
    const plan = all.find((x) => x.id === planId);
    const st = plan ? planStatus(plan, all) : null;
    const rest = posById.get(to)?.amount ?? 0;
    return st?.next
      ? { principal: String(Math.min(st.next.principal, rest)), interest: String(st.next.interest) }
      : { principal: "", interest: "" };
  };
  const pickPayTarget = (to: string) => {
    const plans = plansFor(to);
    // pos campuran belanja + pinjaman: jangan menebak, minta pengguna memilih
    const planTx = plans.length === 1 && (isPurchase(plans[0]) || !boughtOn(to)) ? plans[0].id : "";
    setForm({ ...form, to, planTx, fee: "", ...autofill(to, planTx) });
  };
  /** buka formulir Bayar utang yang sudah terisi cicilan berikutnya dari satu belanja/pinjaman */
  const payInForm = (to: string, planTx: string) => {
    setForm({ ...form, kind: "pay", editing: "", from: assetsOpt.some((p) => p.pid === form.from && p.group === "current") ? form.from : "", to, planTx, category: "", note: "", amount: "", invoice: "", source: "", due: "", already: false, ...NO_PLAN, fee: "", ...autofill(to, planTx) });
    setNotice("");
    setTab("ledger");
    requestAnimationFrame(() => document.querySelector('[data-shot="ledger-form"]')?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const editBack = editOrig && isDebtPay(editOrig) && editOrig.to === form.to ? (editOrig.split ? editOrig.split.principal : editOrig.amount) : 0;
  const overpay = !!payTarget && pPrincipal > payTarget.amount + editBack;
  const trustBack = editOrig && editOrig.type === "transfer" && editOrig.to === form.to ? editOrig.amount : 0;
  const trustOver = !!trustTarget && parseRupiah(form.amount) > trustTarget.amount + trustBack;
  // Piutang dibayar / tidak dibayar: tidak boleh melebihi sisa piutang
  const recvLeft = (form.kind === "lendBack" || form.kind === "unpaid") && posById.has(form.from) ? posById.get(form.from)!.amount + (editOrig?.from === form.from ? editOrig.amount : 0) : null;
  const recvOver = recvLeft != null && parseRupiah(form.amount) > recvLeft;
  /** ISIAN YANG MASIH KURANG (ditampilkan "Lengkapi dulu: …" saat tombol Simpan nonaktif) — sumber yang sama dengan formOk */
  const missing: DictKey[] = (() => {
    const m: DictKey[] = [];
    if (form.kind === "credit") {
      if (!cLiabOk) m.push(cNewLiab ? "fin.need.newName" : "fin.need.liab");
      if (!(cPrincipal > 0)) m.push("fin.need.amount");
      if (cCls === "consumptive" && !speller.canon(form.category)) m.push("fin.need.category");
      if (cSched && cPlanIncomplete) m.push("fin.need.plan");
      else if (cSched && cPrincipal > 0 && !cPlan.ok) m.push(cPlan.shortfall ? "fin.need.short" : "fin.need.plan");
      return m;
    }
    const fromNeeded = needBoth || form.kind === "unpaid" || (form.kind === "out" && missingPos);
    const toNeeded = needBoth || (form.kind === "in" && missingPos);
    if ((fromNeeded || form.kind === "trustIn") && !form.from) m.push(form.kind === "borrow" ? "fin.need.lender" : form.kind === "trustIn" ? "fin.need.trustOwner" : form.kind === "lendBack" || form.kind === "unpaid" ? "fin.need.borrower" : "fin.need.from");
    if (bNewLiab && !form.source.trim()) m.push("fin.need.lenderName");
    if (tNewTrust && !form.source.trim()) m.push("fin.need.trustName");
    if (rNew && !form.source.trim()) m.push("fin.need.borrowerName");
    if (toNeeded && !form.to) m.push(form.kind === "lend" ? "fin.need.borrower" : form.kind === "borrow" ? "fin.k.receivedTo" : "fin.need.to");
    if (needBoth && form.from && form.to && form.from === form.to) m.push("fin.need.same");
    if (!(formAmount > 0)) m.push(form.kind === "pay" ? "fin.need.principal" : form.kind === "borrow" ? "fin.k.received" : "fin.need.amount");
    if (form.kind === "borrow" && cSched) {
      if (cPlanIncomplete) m.push("fin.need.plan");
      else if (cPrincipal > 0 && !cPlan.ok) m.push(cPlan.shortfall ? "fin.need.shortLoan" : "fin.need.plan");
    }
    if (loanLocked && form.kind !== "borrow") m.push("fin.need.loanKind");
    if (overpay) m.push("fin.need.overpay");
    if (trustOver) m.push("fin.need.trustOver");
    if (recvOver) m.push("fin.need.recvOver");
    return m;
  })();
  const formOk = missing.length === 0;
  const add = () => {
    const amount = formAmount;
    const date = form.date || todayIso;
    if (!amount || !formOk) return;
    // mengubah: id & Timestamp pencatatan asli dipertahankan
    const id = editOrig?.id ?? crypto.randomUUID().slice(0, 12);
    const ts = editOrig?.ts ?? new Date(now!).toISOString(); // Timestamp = waktu pencatatan (now pasti ada: halaman baru tampil setelah jam siap)
    const done = editOrig ? { editing: "", date: "", category: "", from: "", to: "", due: "" } : {};
    const opt = (v: string) => (v.trim() ? v.trim() : undefined);
    const qty = parseDecimal(form.qty);
    const base = { id, ts, date, note: form.note.trim(), qty: Number.isFinite(qty) && qty > 0 ? qty : 1, invoice: opt(form.invoice), platform: opt(form.platform) };
    if (form.kind === "credit") {
      // mengubah transaksi biasa → Belanja dengan utang: transaksi lama dibuang dulu, lalu dicatat sebagai belanja (id sama)
      const books = editOrig ? deleteFrom({ txs: all, balances }, editOrig.id) : { txs: all, balances };
      if (failed(books)) { applyBooks(books); return; }
      const r = addPurchase(
        books,
        {
          id, ts, date, source: cNewLiab ? form.source : "", cls: cCls, category: speller.canon(form.category), note: form.note, principal: cPrincipal,
          installment: cSched && !cCustom ? cInstallment : 0, tenor: cSched && !cCustom ? cTenor : 0, firstDue: cSched && !cCustom ? form.firstDue : "", schedule: cCustom ? rowsToSched(form.sched) : undefined, assetGroup: form.assetGroup,
          liabPid: cNewLiab ? undefined : form.liab, liabGroup: cNewLiab ? form.liabGroup : undefined,
          extra: { qty: base.qty, invoice: base.invoice, platform: base.platform },
        },
        newPid,
      );
      // pos utang baru → langsung terpilih untuk belanja berikutnya
      const made = !failed(r) && cNewLiab ? r.balances.find((b) => b.kind === "liability" && !balances.some((o) => o.pid === b.pid))?.pid : undefined;
      if (!applyBooks(r)) return;
      setForm({ ...form, amount: "", note: "", qty: "1", invoice: "", installment: "", tenor: "", firstDue: "", custom: false, sched: [], amtAuto: false, category: "", liab: made ?? form.liab, source: made ? "" : form.source, ...done });
      return;
    }
    // Terima titipan yang uangnya SUDAH ada di rekening: tidak ada transaksi (kas tidak boleh bertambah dua kali) —
    // pos titipan dibuat dengan total = jumlah, atau total dasar pos yang ada di bulan itu ditambah jumlah (pola patchPos Wealth)
    if (tAlready) {
      const ym0 = date.slice(0, 7);
      if (tNewTrust) {
        const pid = newPid();
        setBalances([...balances, { id: pid, pid, ym: ym0, kind: "liability", group: "trust", name: form.source.trim(), sub: "", category: "", total: amount, paid: 0 }]);
        setForm({ ...form, amount: "", note: "", already: false, from: pid, source: "" });
      } else {
        const p = posById.get(form.from)!;
        const ex = balances.find((b) => b.pid === p.pid && b.ym === ym0);
        const total = p.total - p.totalFlow + amount;
        setBalances(ex ? balances.map((b) => (b === ex ? { ...b, total } : b)) : [...balances, { id: newPid(), pid: p.pid, ym: ym0, kind: "liability", total }]);
        setForm({ ...form, amount: "", note: "", already: false });
      }
      return;
    }
    // Pinjam uang dari pemberi pinjaman BARU / Terima titipan dari pos titipan BARU: buat posnya dulu (Wealth), lalu transaksinya
    let fromPid = form.from;
    if (bNewLiab || tNewTrust) {
      fromPid = newPid();
      setBalances([...balances, { id: fromPid, pid: fromPid, ym: date.slice(0, 7), kind: "liability", group: tNewTrust ? "trust" : form.liabGroup, name: form.source.trim(), sub: "", category: "", total: 0, paid: 0 }]);
    }
    // Pinjamkan: pos piutang baru, atau tanggal janji bayar pos yang ada diperbarui
    let toPid = form.to;
    if (form.kind === "lend") {
      const ym0 = date.slice(0, 7);
      if (rNew) {
        toPid = newPid();
        setBalances([...balances, { id: toPid, pid: toPid, ym: ym0, kind: "asset", group: "receivable", name: form.source.trim(), sub: "", category: "", amount: 0, due: form.due }]);
      } else if ((posById.get(toPid)?.due ?? "") !== form.due) {
        const ex = balances.find((b) => b.pid === toPid && b.ym === ym0);
        setBalances(ex ? balances.map((b) => (b === ex ? { ...b, due: form.due } : b)) : [...balances, { id: newPid(), pid: toPid, ym: ym0, kind: "asset", due: form.due }]);
      }
    }
    const from = form.kind === "in" ? undefined : fromPid || undefined;
    const to = form.kind === "out" || form.kind === "unpaid" ? undefined : toPid || undefined;
    // kolom jurnal (Rekening Transaksi / Kantong Jago / Rekening BSI) diisi dari pos kas yang dipakai
    const cash = posById.get((form.kind === "in" || loanIn ? to : from) ?? "");
    const isJago = !!cash && /jago/i.test(cash.name);
    const isBsi = !!cash && /^bsi$/i.test(cash.name.trim());
    const category = speller.canon(form.category) || (form.kind === "pay" ? posById.get(to ?? "")?.name ?? "" : form.kind === "trustIn" || form.kind === "trustOut" ? "Titipan" : lending ? "Piutang" : loanIn ? "Pinjaman" : form.kind === "transfer" ? "Transfer" : "");
    const journal = { qty: base.qty, invoice: base.invoice, platform: base.platform, account: cash ? opt(cash.name) : undefined, jagoPocket: isJago ? opt(cash.sub) : undefined, bsiAccount: isBsi ? opt(cash.sub) : undefined };
    const tx: FinanceTx =
      form.kind === "pay"
        ? // bayar utang: pokok mengurangi utang; bunga + denda = pengeluaran "Biaya utang"
          makePayment({ id, ts, date, from: from!, to: to!, principal: pPrincipal, interest: pInterest, fee: pFee, planTx: form.planTx || undefined, category, note: base.note, extra: journal })
        : { ...base, ...journal, type: form.kind === "in" ? "in" : form.kind === "transfer" || form.kind === "borrow" || lending || form.kind === "trustIn" || form.kind === "trustOut" ? "transfer" : "out", from, to, category, amount,
            ...(form.kind === "borrow" && cSched ? { credit: loanCredit(cPrincipal, cCustom ? 0 : cInstallment, cCustom ? 0 : cTenor, cCustom ? "" : form.firstDue, cCustom ? rowsToSched(form.sched) : undefined) } : {}),
            ...(asidePick ? { aside: { line: asidePick.slice(1), ...(asidePick[0] === "-" ? { back: true as const } : {}) }, note: base.note || t[asidePick[0] === "-" ? "fin.as.noteBack" : "fin.as.noteFor"].replace("{x}", asideName(asidePick.slice(1))) } : {}),
            ...(form.kind === "in" && editOrig?.yieldOf ? { yieldOf: editOrig.yieldOf } : {}),
            // unit reksadana tetap berlaku selama uang dan posnya tidak diubah; selain itu diisi ulang di Investasi
            ...(editOrig && editOrig.from === from && editOrig.to === to && editOrig.amount === amount ? { ...(editOrig.units !== undefined ? { units: editOrig.units } : {}), ...(editOrig.unitsIn !== undefined ? { unitsIn: editOrig.unitsIn } : {}) } : {}) };
    changeRows(() => setTxs(editOrig ? all.map((x) => (x.id === editOrig.id ? tx : x)) : [...all, tx]));
    setForm({ ...form, amount: "", note: "", aside: "", asideAuto: false, fromAuto: true, fromBase: form.fromAuto ? form.fromBase : fromPid, qty: "1", invoice: "", principal: "", interest: "", fee: "", planTx: "", to: form.kind === "pay" ? "" : toPid, from: fromPid, source: bNewLiab || tNewTrust || rNew ? "" : form.source, ...(form.kind === "borrow" ? { category: "", ...NO_PLAN } : {}), ...done });
  };
  /** UBAH transaksi biasa (bukan belanja dengan utang): dimuat ke form Buku Kas → aturan & validasi sama dengan mencatat baru */
  const editInForm = (x: FinanceTx) => {
    const k = kindOf(x, liabSet, trustSet, recvSet);
    const sp = x.split;
    setForm({
      ...form, kind: k, editing: x.id, date: x.date, from: x.from ?? "", to: x.to ?? "", category: x.category, note: x.note,
      amount: k === "pay" ? "" : String(x.amount), qty: String(x.qty ?? 1), invoice: x.invoice ?? "", platform: x.platform ?? "",
      principal: k === "pay" ? String(sp ? sp.principal : x.amount) : "", interest: k === "pay" && sp?.interest ? String(sp.interest) : "", fee: k === "pay" && sp?.fee ? String(sp.fee) : "",
      due: k === "lend" ? posAt(x.date.slice(0, 7)).find((p) => p.pid === x.to)?.due ?? "" : "",
      aside: x.aside ? `${x.aside.back ? "-" : "+"}${x.aside.line}` : "",
      planTx: x.planTx ?? "", source: "", liab: "", cls: "", ...NO_PLAN,
      ...(k === "borrow" && x.credit ? {
        installment: x.credit.installment ? String(x.credit.installment) : "", tenor: x.credit.tenor ? String(x.credit.tenor) : "", firstDue: x.credit.firstDue ?? "",
        custom: !!x.credit.schedule?.length, sched: (x.credit.schedule ?? []).map((r) => ({ due: r.due, amount: String(r.amount) })),
      } : {}),
    });
    setNotice("");
    setTab("ledger");
    requestAnimationFrame(() => document.querySelector('[data-shot="ledger-form"]')?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const cancelEdit = () => setForm({ ...form, editing: "", date: "", amount: "", note: "", category: "", qty: "1", invoice: "", platform: "", principal: "", interest: "", fee: "", planTx: "", from: "", to: "", due: "", aside: "", asideAuto: false, fromAuto: false, fromBase: "", ...NO_PLAN });
  const openTxSheet = (k?: TxKind) => { if (k) setKind(k); txSheetBase.current = all; setTxSheet(true); };
  const closeTxSheet = () => {
    const done = () => { if (form.editing) cancelEdit(); setTxSheet(false); };
    if (!txBox.current || !isPhone() || motionReduced()) return done();
    const a = txBox.current.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(28px)" }], { duration: 170, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" });
    a.onfinish = () => { flushSync(done); a.cancel(); };
  };
  /** Ekspor (popover di atas tab): CSV dibuat di browser, XLSX/PDF oleh dev server. PDF berbahasa Jepang → label Inggris
   *  (font PDF tidak punya aksara Jepang; sama dengan aturan CV). */
  const buildExport = (c: Omit<ExportChoice, "format">): ExportDoc & { file: string } => {
    const dataMonths = [...all.map((x) => x.date.slice(0, 7)), ...balances.map((b) => b.ym), ...budget.map((b) => b.ym)].sort();
    const [from, to] =
      c.period === "month" ? [month, month] : c.period === "range" ? [c.from, c.to] : [dataMonths[0] ?? thisMonth, [dataMonths.at(-1) ?? thisMonth, thisMonth].sort().at(-1)!];
    const L = lang;
    const tt = DICT[L];
    const locL = LANG_HTML[L] === "en" ? "en-GB" : LANG_HTML[L];
    const mName = new Intl.DateTimeFormat(locL, { month: "long", year: "numeric", timeZone: "UTC" });
    const money = new Intl.NumberFormat(locL, { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
    const sheets = buildFinanceExport({
      tabs: c.tabs,
      months: monthRange(from, to),
      txs: all,
      balances,
      budget,
      dict: spelling,
      dues,
      today: todayIso,
      t: tt,
      monthName: (m) => mName.format(ymDate(m)),
      money: (n) => money.format(n),
      kindLabel: (x) => tt[KIND_LABEL[kindOf(x, liabSet, trustSet, recvSet)]],
      flowText,
      stamp: stampWib,
      groupLabel: (g) => tt[G_LABEL[g]],
      sectionLabel: (s) => tt[SEC_LABEL[s]],
      goals: c.tabs.includes("goals") && todayIso ? (() => {
        const cash = goalCash(todayIso);
        const kas = cash.usable - cash.bills - cash.budget + (goalsInv ? cash.inv : 0);
        const surplus = avgSurplus(all, thisMonth).avg;
        const asOf = new Intl.DateTimeFormat(locL, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${todayIso}T00:00:00Z`));
        const funds = goalFunds(cash.usable), name = new Map(funds.list.map((f) => [f.pid, f.name]));
        return { rows: planGoals(goals, kas, surplus, thisMonth, funds), kas, surplus, asOf, sourceOf: (g: Goal) => (g.sources?.length ? g.sources.map((p) => name.get(p) ?? tt["fin.g.src.gone"]).join(", ") : tt["fin.g.src.auto"]) };
      })() : undefined,
    });
    const periodLabel = from === to ? mName.format(ymDate(from)) : `${mName.format(ymDate(from))} – ${mName.format(ymDate(to))}`;
    const file = `keuangan_${c.tabs.length === EXPORT_TABS.length ? "semua" : c.tabs.join("-")}_${from === to ? from : `${from}_${to}`}`;
    const generated = stampWib(new Date(now!).toISOString()).replace(/ (\d\d)(\d\d)(\d\d)$/, " $1:$2:$3") + " WIB";
    return {
      file,
      title: tt["fin.x.docTitle"],
      period: periodLabel,
      generated,
      sheets,
      labels: { generated: tt["fin.x.generated"], period: tt["fin.x.period"], page: tt["fin.x.page"], table: tt["fin.x.table"], cont: tt["fin.x.cont"], note: tt["fin.x.note"], toc: tt["fin.x.toc"] },
    };
  };
  const runExport = async (c: ExportChoice) => {
    const { file, ...doc } = buildExport(c);
    const blob =
      c.format === "csv"
        ? new Blob([toCsvFile(doc.sheets)], { type: "text/csv;charset=utf-8" })
        : c.format === "md"
          ? new Blob([toMarkdownFile(doc.sheets, { ...doc, title: t["fin.title"] })], { type: "text/markdown;charset=utf-8" })
          : await adminApi.exportFinance(c.format, doc);
    saveBlob(blob, `${file}.${c.format}`);
  };

  // ── DASHBOARD ──
  // rata-rata per bulan: tahun lalu = 12 bulan · tahun berjalan = bulan yang sudah berjalan · tahun depan = 12
  const monthsElapsed = yr < td!.y ? 12 : yr === td!.y ? td!.m + 1 : 12;
  const trend = (type: "in" | "out") => {
    const values = monthlyTotals(all, yr, type);
    const total = values.reduce((s, v) => s + v, 0);
    return { values, total, avg: total / monthsElapsed };
  };
  const sIn = monthTotal(all, sMonth, "in");
  const sOut = monthTotal(all, sMonth, "out");
  const sNet = sIn - sOut;
  const prevNet = monthTotal(all, shiftYm(sMonth, -1), "in") - monthTotal(all, shiftYm(sMonth, -1), "out");
  const sheet = balanceSheet(all, yr);

  const sectionHead = (title: string, right: ReactNode) => (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-fog pb-2">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="text-sm text-umber">{right}</p>
    </div>
  );
  const statText = (stats: [DictKey, number][]) => stats.map(([k, v], i) => (
    <Fragment key={k}>{i > 0 && " · "}<span className="whitespace-nowrap">{t[k]} <b className="font-medium tabular-nums text-ink"><Roll>{fmt.money.format(Math.round(v))}</Roll></b></span></Fragment>
  ));
  /** perubahan dari bulan sebelumnya; "—" bila tidak ada pembanding (bulan lalu kosong) atau bulannya belum tiba.
   *  goodUp = kenaikan itu baik (hijau): pemasukan & aset; pengeluaran & kewajiban sebaliknya. */
  const changeText = (values: number[], prevDec: number, i: number, goodUp: boolean) => {
    if (!(i === 0 ? prevDec : values[i - 1]) || `${yr}-${String(i + 1).padStart(2, "0")}` > thisMonth) return <span className="text-umber">—</span>;
    const c = monthlyChange(values, prevDec)[i];
    return <span className={c === 0 ? "text-umber" : c > 0 === goodUp ? "text-olive" : "text-red-800"}>{fmt.pct.format(c).replace("-", "−")}</span>;
  };
  /** Tabel bulanan: baris jumlah + baris perubahan dari bulan sebelumnya. */
  const monthTable = (title: DictKey, values: number[], prevDec: number, stats: [DictKey, number][], goodUp: boolean, estIdx: number) => {
    const amount = (v: number, i: number) => (v ? (i === estIdx ? "≈ " : "") + num(Math.round(v)) : "—");
    return (
      <section className="mt-10">
        {sectionHead(t[title], statText(stats))}
        {/* HP: satu baris per bulan menggantikan tabel 12 kolom */}
        <table className="w-full text-xs tabular-nums md:hidden">
          <thead>
            <tr className="text-right">
              <th className="px-1.5 py-1 text-left">{t["fin.month"]}</th>
              <th className="px-1.5">{t["fin.amountRow"]} (Rp)</th>
              <th className="px-1.5" title={t["fin.changeRowHint"]}>{t["fin.changeRow"]}</th>
            </tr>
          </thead>
          <tbody>
            {values.map((v, i) => (
              <tr key={i} className="text-right">
                <td className="px-1.5 py-1 text-left capitalize">{fmt.monthShort.format(Date.UTC(2000, i, 1))}</td>
                <td className={`px-1.5 ${i === estIdx ? "text-umber" : ""}`}>{amount(v, i)}</td>
                <td className="px-1.5">{changeText(values, prevDec, i, goodUp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ScrollX className="max-md:hidden">
          <table className="w-full min-w-[56rem] text-xs tabular-nums">
            <thead>
              <tr className="text-right">
                <th className="px-2 text-left text-xs">{t["fin.month"]}</th>
                {values.map((_, i) => <th key={i} className="px-1.5 capitalize">{fmt.monthShort.format(Date.UTC(2000, i, 1))}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="text-right">
                <th className="whitespace-nowrap px-2 text-left text-xs font-medium text-umber">{t["fin.amountRow"]} (Rp)</th>
                {values.map((v, i) => <td key={i} className={`whitespace-nowrap px-1.5 ${i === estIdx ? "text-umber" : ""}`}>{amount(v, i)}</td>)}
              </tr>
              <tr className="text-right">
                <th className="px-2 text-left text-xs font-medium text-umber" title={t["fin.changeRowHint"]}>{t["fin.changeRow"]}</th>
                {values.map((_, i) => <td key={i} className="px-1.5 text-xs">{changeText(values, prevDec, i, goodUp)}</td>)}
              </tr>
            </tbody>
          </table>
        </ScrollX>
      </section>
    );
  };
  const trendTable = (title: DictKey, type: "in" | "out") => {
    const tr = trend(type);
    // Bulan berjalan yang belum ada data → perkiraan = rata-rata bulan yang punya data (hanya tampilan tabel; total & rata-rata tetap data nyata).
    let values = tr.values;
    let estIdx = -1;
    if (yr === td!.y && values[td!.m] === 0) {
      const recorded = values.filter((v, i) => v > 0 && i !== td!.m);
      if (recorded.length) {
        estIdx = td!.m;
        values = values.map((v, i) => (i === estIdx ? recorded.reduce((s, x) => s + x, 0) / recorded.length : v));
      }
    }
    return monthTable(title, values, monthlyTotals(all, yr - 1, type)[11], [["fin.total", tr.total], ["fin.average", tr.avg]], type === "in", estIdx);
  };
  /** Bagian Aset / Kewajiban: rincian per pos × bulan, total & perubahannya, lalu diagram batang. */
  const stockSection = (kind: "asset" | "liability") => {
    const values = monthlyWealth(series, yr, kind, thisMonth);
    const prevDec = monthlyWealth(series, yr - 1, kind, thisMonth)[11];
    const recorded = values.filter((v) => v > 0);
    const latest = [...values].reverse().find((v) => v > 0) ?? 0;
    const avg = recorded.length ? recorded.reduce((s, v) => s + v, 0) / recorded.length : 0;
    const title: DictKey = kind === "asset" ? "fin.assets" : "fin.liabilities";
    // rincian per pos (nama) × bulan untuk tahun terpilih
    const ymOf = (i: number) => `${yr}-${String(i + 1).padStart(2, "0")}`;
    const atMonth = (i: number) => (ymOf(i) > thisMonth ? [] : posAt(ymOf(i)).filter((p) => p.kind === kind));
    const allG: readonly BalanceGroup[] = kind === "asset" ? ASSET_GROUPS : LIABILITY_GROUPS;
    const blocks = allG
      .map((g) => {
        const inG = (i: number) => atMonth(i).filter((p) => groupOf(p) === g);
        const names = [...new Set(Array.from({ length: 12 }, (_, i) => inG(i).map(posLabel)).flat())].sort((x, y) => x.localeCompare(y));
        const cell = (name: string, i: number) => inG(i).filter((p) => posLabel(p) === name).reduce((s, p) => s + p.amount, 0);
        const sub = Array.from({ length: 12 }, (_, i) => inG(i).reduce((s, p) => s + p.amount, 0));
        const itemOf = new Map<string, string>(); // label "Item · Sub-item" → nama Item (untuk pengelompokan)
        for (let i = 0; i < 12; i++) for (const p of inG(i)) itemOf.set(posLabel(p), p.name ?? "");
        const gs = groupRows(names, (n) => itemOf.get(n) ?? "");
        return { g, names, cell, sub, gs };
      })
      .filter((x) => x.names.length > 0);
    const dsKeys = blocks.flatMap((b) => b.gs.filter((x) => !x.solo).map((x) => `ds:${kind}:${b.g}|${x.key}`));
    const hasRows = blocks.length > 0;
    // HP: hanya SATU bulan yang tampil (pilih lewat dropdown); bawaan = bulan berjalan / Desember
    const mi = stockMo ?? (yr === Number(thisMonth.slice(0, 4)) ? Number(thisMonth.slice(5, 7)) - 1 : 11);
    const hm = (i: number) => (i === mi ? "" : "max-md:hidden");
    return (
      <section className="mt-12">
        {sectionHead(t[title], <>{yr} · {statText([["fin.latest", latest], ["fin.average", avg]])}</>)}
        {/* tabel rincian aset / kewajiban: satu baris per pos, kolom Jan–Des, baris Total */}
        <label className="mb-2 flex items-center gap-2 text-xs md:hidden">
          <span className="text-umber">{t["fin.month"]}</span>
          <Select className="rounded border border-fog bg-paper px-2 py-1 text-sm capitalize" value={mi} onChange={(e) => setStockMo(Number(e.target.value))}>
            {values.map((_, i) => <option key={i} value={i}>{fmt.monthLong.format(Date.UTC(2000, i, 1))}</option>)}
          </Select>
        </label>
        <ScrollX className="mb-6">
          <table className="w-full text-xs tabular-nums md:min-w-[56rem]">
            <thead>
              <tr>
                <th className="px-2 py-1.5 text-left">{t["fin.name"]} (Rp)</th>
                {values.map((_, i) => (
                  <th key={i} className={`px-1.5 py-1.5 text-right capitalize ${hm(i)}`}>{fmt.monthShort.format(Date.UTC(2000, i, 1))}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!hasRows && (
                <tr>
                  <td colSpan={13} className="px-2 py-4 text-center text-umber/70">{t["fin.noBalancesYear"]}</td>
                </tr>
              )}
              {dsKeys.length > 0 && (
                <tr><td colSpan={13} className="px-2 py-1 text-right"><GroupAllButtons keys={dsKeys} openAll={grp.openAll} closeAll={grp.closeAll} openLabel={t["fin.grp.open"]} closeLabel={t["fin.grp.close"]} /></td></tr>
              )}
              {blocks.map(({ g, cell, sub, gs }) => (
                <Fragment key={g}>
                  <tr className="border-t-2 border-fog bg-fog/30">
                    <th colSpan={13} className="px-2 py-1.5 text-left font-semibold text-umber">{t[G_LABEL[g]]}</th>
                  </tr>
                  {gs.map((gr) => {
                    const rowOf = (n: string, child: boolean) => (
                      <tr key={n} data-child={child || undefined} className="border-t border-fog">
                        <th className={`px-2 py-1.5 text-left font-normal ${child ? "pl-9" : "pl-5"}`}>{n}</th>
                        {values.map((_, i) => {
                          const v = cell(n, i);
                          return <td key={i} className={`whitespace-nowrap px-1.5 py-1.5 text-right ${hm(i)}`}>{v ? num(v) : "—"}</td>;
                        })}
                      </tr>
                    );
                    if (gr.solo) return rowOf(gr.rows[0], false);
                    const k = `ds:${kind}:${g}|${gr.key}`;
                    const open = grp.isOpen(k);
                    return [
                      <tr key={k} className="border-t border-fog bg-fog/20">
                        <th className="px-2 py-1.5 pl-5 text-left"><GroupToggle open={open} onToggle={() => grp.toggle(k)} label={gr.label} count={gr.rows.length} /></th>
                        {values.map((_, i) => {
                          const v = gr.rows.reduce((s, n) => s + cell(n, i), 0);
                          return <td key={i} className={`whitespace-nowrap px-1.5 py-1.5 text-right font-semibold ${hm(i)}`}>{v ? num(v) : "—"}</td>;
                        })}
                      </tr>,
                      ...(open ? gr.rows.map((n) => rowOf(n, true)) : []),
                    ];
                  })}
                  <tr className="border-t border-umber/40">
                    <th className="px-2 py-1.5 pl-5 text-left font-medium text-umber">{t["fin.cf.subtotal"]}</th>
                    {sub.map((v, i) => (
                      <td key={i} className={`whitespace-nowrap px-1.5 py-1.5 text-right font-semibold ${hm(i)}`}>{v ? num(v) : "—"}</td>
                    ))}
                  </tr>
                </Fragment>
              ))}
              {hasRows && (
                <tr data-sum>
                  <th className="px-2 py-1.5 text-left font-semibold">{t["fin.total"]}</th>
                  {values.map((v, i) => (
                    <td key={i} className={`whitespace-nowrap px-1.5 py-1.5 text-right font-semibold ${hm(i)}`}>{v ? num(v) : "—"}</td>
                  ))}
                </tr>
              )}
              {hasRows && (
                <tr>
                  <th className="px-2 py-1.5 text-left font-medium text-umber" title={t["fin.changeRowHint"]}>{t["fin.changeRow"]}</th>
                  {values.map((_, i) => <td key={i} className={`px-1.5 py-1.5 text-right ${hm(i)}`}>{changeText(values, prevDec, i, kind === "asset")}</td>)}
                </tr>
              )}
            </tbody>
          </table>
        </ScrollX>
        {hasRows && <MonthlyBars values={values} color={kind === "asset" ? signal.pos : signal.neg} title={t[title]} />}
      </section>
    );
  };
  // ── TAB BULANAN ──
  const prevMonth = shiftYm(month, -1);
  /** MONTHLY CASH FLOW — format sheet pemilik (anggaran vs aktual), lihat allocateActuals() di finance.ts. */
  const confirmKeys = (keys: string[]) => {
    const todo = keys.filter((k) => !confirming.includes(k));
    if (!todo.length) return;
    const ym = month;
    setConfirming((c) => [...c, ...todo]);
    window.setTimeout(() => {
      setBudget((b) => budgetConfirm(b, ym, todo));
      setConfirming((c) => c.filter((k) => !todo.includes(k)));
    }, 700);
  };
  const pendingKeys = tab === "cashflow" ? budgetAt(budget, month).lines.filter((l) => l.from).map((l) => l.id) : [];
  /** Debt payments: tagihan berjadwal bulan terpilih (otomatis). Mode "pay": subtotalnya = baris "Pembayaran Utang" di ringkasan
   *  Cash Flow (dijumlahkan ke Pengeluaran, lihat debtPaySummary). Mode "buy": tidak dijumlahkan ke Pengeluaran. */
  const CF_H2 = "mb-4 border-b border-fog pb-2 font-display text-lg font-semibold";
  const debtDuesView = () => {
    // tagihan manual (+ Tagihan) + cicilan OTOMATIS dari jadwal belanja dengan utang (tidak bisa diubah/dihapus di sini)
    type Row = { due: DebtDue; paid: number; state: DueState; planTx?: string; k?: number; tenor?: number };
    const sts: Row[] = [...dueStatus(dues, all, month, todayIso), ...planDueRows(all, month, todayIso)]
      .filter((s) => s.due.due.startsWith(month))
      .sort((a, b) => a.due.due.localeCompare(b.due.due) || a.due.id.localeCompare(b.due.id));
    // dana titipan bukan utang: tidak bisa diberi tagihan/dibayar di sini (bayar = pengeluaran), pakai Transfer → Pakai titipan
    const liabs = posAt(month).filter((p) => p.kind === "liability" && !isTrust(p));
    const name = (pid: string) => { const p = liabs.find((x) => x.pid === pid); return p ? posLabel(p) : pidName.get(pid) ?? "?"; };
    const setDue = (id: string, patch: Partial<DebtDue>) => setDues(dues.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    const tone: Record<DueState, string> = { paid: "text-olive", partial: "text-brass", open: "text-umber", overdue: "text-red-800" };
    const cell = "w-full min-w-0 border-0 border-b border-fog bg-transparent px-1 py-0.5 focus:border-brass focus:outline-none";
    const totP = sts.reduce((s, x) => s + x.due.amount, 0);
    const totA = sts.reduce((s, x) => s + x.paid, 0);
    // satu induk per kreditur/platform (▸/▾, tertutup bawaan seperti tabel lain); selalu tampil sebagai induk meski hanya satu tagihan.
    // Kreditur TIDAK diedit per baris (bukan dropdown): tagihan milik platform induknya.
    const gs = groupRows(sts, (s) => name(s.due.pid));
    const gk = (k: string) => `dd|${k}`;
    // pembayaran dicatat sebagai transaksi Bayar utang dari pos kas PILIHAN "Bayar dari" (bawaan: pos kas pertama) → kas & utang di Wealth ikut turun
    const payFrom = (cashPos.find((p) => p.pid === ddFrom) ?? cashPos[0])?.pid ?? "";
    const payBill = (s: Row, amount: number): boolean => {
      const liab = liabs.find((p) => p.pid === s.due.pid);
      if (!liab || amount <= 0) return false;
      if (!payFrom) { setNotice(t["fin.dd.noCash"]); return false; }
      // cicilan otomatis: bunga cicilan itu dulu, sisanya pokok; tertaut ke belanjanya (cicilan ke-x ikut maju)
      const plan = s.planTx ? all.find((x) => x.id === s.planTx) : undefined;
      const sp = plan && s.k != null ? planPaySplit(plan, s.k, s.paid, amount) : { principal: amount, interest: 0 };
      if (sp.principal > liab.amount) { setNotice(t["fin.dd.overpay"].replace("{d}", fmt.money.format(liab.amount))); return false; }
      setNotice("");
      const date = todayIso.startsWith(month) ? todayIso : s.due.due;
      const tx = makePayment({ id: crypto.randomUUID().slice(0, 12), ts: new Date(now!).toISOString(), date, from: payFrom, to: liab.pid, principal: sp.principal, interest: sp.interest, fee: 0, planTx: s.planTx, category: liab.name, note: t["fin.dd.title"] });
      setTxs([...all, tx]);
      return true;
    };
    /** tambah tagihan baru untuk satu kreditur (tanggal bawaan = hari ini bila bulan berjalan, selain itu tanggal 1) dan buka grupnya */
const saveBill = (id: string | undefined, v: RowValues) => {
      const patch = v as Partial<DebtDue>;
      if (id) return changeRows(() => setDue(id, patch));
      const pid = patch.pid ?? liabs[0].pid;
      const key = gk(looseKey(name(pid)));
      changeRows(() => {
        setDues([...dues, { id: crypto.randomUUID().slice(0, 12), due: newDue, amount: 0, ...patch, pid }]);
        if (!grp.isOpen(key)) grp.toggle(key);
      });
    };
    const newDue = `${month}-${todayIso.startsWith(month) ? todayIso.slice(8, 10) : "01"}`;
    const billForm = () => {
      if (rowForm?.on !== "bill") return null;
      const b = dues.find((d) => d.id === rowForm.id);
      if (!liabs.length || (rowForm.id && !b)) return null;
      return (
        <RowForm
          key={rowForm.id ?? "baru"}
          title={rowTitle(t["fin.dd.title"], b && name(b.pid))}
          fields={[
            ...(b ? [] : [{ key: "pid", label: t["fin.w.creditor"], type: "pick" as const, options: liabs.map((p) => ({ value: p.pid, label: posLabel(p) })) }]),
            { key: "due", label: t["fin.date"], type: "date", half: true },
            { key: "amount", label: t["fin.cf.projected"], type: "money", half: true },
          ]}
          init={b ? { due: b.due, amount: b.amount } : { pid: rowForm.pid ?? liabs[0].pid, due: newDue, amount: 0 }}
          onSave={(v) => { setRowForm(null); saveBill(b?.id, b ? v : { pid: rowForm.pid ?? liabs[0].pid, ...v }); }}
          onClose={() => setRowForm(null)}
          lang={lang} t={t} format={(n) => fmt.money.format(n)}
        />
      );
    };
    const addSelect = <button type="button" className="text-btn shrink-0 !py-0 font-normal" disabled={!liabs.length} onClick={() => setRowForm({ on: "bill" })}>{t["fin.cf.addRow"]}</button>;
    return (
      <section className="mb-10" data-shot="cf-debt">
        {billForm()}
        <h2 className={CF_H2}>{t["fin.dd.title"]}</h2>
        {sts.length === 0 ? (
          <div className="flex items-center justify-between gap-6 border border-fog px-4 py-3 text-sm rounded-2xl"><p className="text-umber">{t["fin.dd.empty"]}</p>{addSelect}</div>
        ) : (
        <>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-umber">{t["fin.dd.payFrom"]}</span>
          <Select className="rounded border border-fog bg-paper px-2 py-1 text-sm" value={payFrom} onChange={(e) => setDdFrom(e.target.value)} disabled={!cashPos.length}>
            {posOptions(cashPos)}
          </Select>
        </label>
        <ScrollX className="mt-3">
          <table className="w-full text-sm tabular-nums max-md:block max-md:border-0 md:min-w-[44rem]">
            <thead className="max-md:hidden">
              <tr className="bg-fog/30 text-left text-xs">
                <th className="w-8 px-2 py-1.5">{t["fin.cf.no"]}</th>
                <th className="px-2">{t["fin.w.creditor"]}</th>
                <th className="px-2">{t["fin.date"]}</th>
                <th className="px-2 text-right">{t["fin.cf.projected"]}</th>
                <th className="px-2 text-right">{t["fin.cf.actual"]}</th>
                <th className="px-2 text-right">{t["fin.dd.pay"]}</th>
                <th className="px-2">{t["fin.w.status"]}</th>
                <th className="w-6" />
              </tr>
            </thead>
            <tbody className="max-md:block">
              {gs.length > 0 && (
                <tr className="max-md:block"><td colSpan={8} className="px-2 py-1 text-right max-md:block max-md:border-0 max-md:p-0 max-md:pb-1"><GroupAllButtons keys={gs.map((g) => gk(g.key))} openAll={grp.openAll} closeAll={grp.closeAll} openLabel={t["fin.grp.open"]} closeLabel={t["fin.grp.close"]} /></td></tr>
              )}
              {gs.map((gr) => {
                const open = grp.isOpen(gk(gr.key));
                const gP = gr.rows.reduce((s, x) => s + x.due.amount, 0);
                const gA = gr.rows.reduce((s, x) => s + x.paid, 0);
                const late = gr.rows.filter((x) => x.state === "overdue").length;
                return [
                  <tr key={gk(gr.key)} className="border-t border-fog bg-fog/20 align-top max-md:mb-1 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:border max-md:px-2 max-md:py-1.5">
                    <td className="px-2 py-1 max-md:border-0 max-md:p-0"><GroupArrow open={open} onToggle={() => grp.toggle(gk(gr.key))} /></td>
                    <td colSpan={2} className="px-2 py-1 max-md:flex-1 max-md:border-0 max-md:p-0"><GroupToggle arrow={false} open={open} onToggle={() => grp.toggle(gk(gr.key))} label={gr.label} count={gr.rows.length} /></td>
                    <td className="px-2 text-right font-semibold max-md:border-0 max-md:p-0">{fmt.money.format(gP)}</td>
                    <td className="px-2 text-right font-semibold max-md:hidden">{fmt.money.format(gA)}</td>
                    <td className="max-md:hidden" />
                    <td className={`px-2 text-xs max-md:border-0 max-md:p-0 ${late ? "text-red-800" : "text-umber"}`}>{late ? `${late} ${t["fin.dd.overdue"]}` : ""}</td>
                    <td className="whitespace-nowrap px-1 text-right max-md:border-0 max-md:p-0"><button type="button" className="text-btn !py-0 text-xs" onClick={() => setRowForm({ on: "bill", pid: gr.rows[0].due.pid })}>{t["fin.dd.addBill"]}</button></td>
                  </tr>,
                  ...(open
                    ? gr.rows.map((s, i) =>
                        s.planTx ? (
                          // cicilan otomatis dari jadwal belanja: tanggal & jumlah mengikuti jadwal (ubah lewat Jurnal → Ubah)
                          <tr data-child key={s.due.id} className="border-t border-fog max-md:relative max-md:mb-2 max-md:grid max-md:grid-cols-6 max-md:gap-x-2 max-md:gap-y-1.5 max-md:border max-md:p-2.5">
                            <td className="px-2 py-1 text-umber max-md:hidden">{i + 1}</td>
                            <td className="px-2 pl-5 text-xs text-umber max-md:col-span-6 max-md:border-0 max-md:p-0 max-md:pr-6 max-md:text-sm">
                              {t["fin.dd.inst"].replace("{x}", String((s.k ?? 0) + 1)).replace("{n}", String(s.tenor ?? 0))}
                              {(() => { const p = all.find((x) => x.id === s.planTx); return p ? ` · ${p.note || p.category}` : ""; })()}
                            </td>
                            <td data-label={t["fin.date"]} className="px-2 text-xs max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-3 max-md:text-sm">{s.due.due}</td>
                            <td data-label={t["fin.cf.projected"]} className="px-2 text-right max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-3 max-md:items-end">{fmt.money.format(s.due.amount)}</td>
                            <td data-label={t["fin.cf.actual"]} className="px-2 text-right max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-2 max-md:text-xs">{fmt.money.format(s.paid)}</td>
                            <td data-label={t["fin.dd.pay"]} className="px-1 max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-2">{s.state !== "paid" && <PayCell className={cell} label={t["fin.dd.payBtn"]} initial={s.due.amount - s.paid} onPay={(n) => payBill(s, n)} />}</td>
                            <td data-label={t["fin.w.status"]} className={`px-2 text-xs max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none ${tone[s.state]} max-md:col-span-2 max-md:items-end`}>{t[`fin.dd.${s.state}` as DictKey]}</td>
                            <td className="px-1 text-right text-xs text-umber max-md:absolute max-md:right-2 max-md:top-2 max-md:border-0 max-md:p-0" title={t["fin.dd.autoHint"]}><LineIcon name="refresh" /></td>
                          </tr>
                        ) : (
                          <tr data-child key={s.due.id} className="border-t border-fog max-md:relative max-md:mb-2 max-md:grid max-md:grid-cols-6 max-md:gap-x-2 max-md:gap-y-1.5 max-md:border max-md:p-2.5">
                            <td className="px-2 py-1 text-umber max-md:hidden">{i + 1}</td>
                            <td className="px-2 pl-5 text-xs text-umber max-md:col-span-6 max-md:border-0 max-md:p-0 max-md:pr-6 max-md:text-sm">{t["fin.dd.bill"].replace("{n}", String(i + 1))}</td>
                            <td data-label={t["fin.date"]} className="px-1 max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-3"><DateField className={cell} required value={s.due.due} onChange={(e) => e.target.value && setDue(s.due.id, { due: e.target.value })} /></td>
                            <td data-label={t["fin.cf.projected"]} className="px-1 max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-3"><MoneyInput className={cell + " text-right tabular-nums"} value={s.due.amount} onChange={(x) => setDue(s.due.id, { amount: x })} /></td>
                            <td data-label={t["fin.cf.actual"]} className="px-2 text-right max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-2 max-md:text-xs">{fmt.money.format(s.paid)}</td>
                            <td data-label={t["fin.dd.pay"]} className="px-1 max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-2"><PayCell className={cell} label={t["fin.dd.payBtn"]} onPay={(n) => payBill(s, n)} /></td>
                            <td data-label={t["fin.w.status"]} className={`px-2 text-xs ${tone[s.state]} max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none max-md:col-span-2 max-md:items-end`}>{t[`fin.dd.${s.state}` as DictKey]}</td>
                            <td className="whitespace-nowrap px-1 text-right max-md:col-span-6 max-md:flex max-md:gap-2 max-md:border-0 max-md:p-0 max-md:pt-2"><RowActions t={t} onEdit={() => setRowForm({ on: "bill", id: s.due.id })} onDelete={() => changeRows(() => setDues(dues.filter((d) => d.id !== s.due.id)))} /></td>
                          </tr>
                        ),
                      )
                    : []),
                ];
              })}
              <tr className="border-t-2 border-fog font-semibold max-md:flex max-md:flex-wrap max-md:items-center max-md:justify-between max-md:gap-x-3 max-md:border-t-0">
                <td colSpan={3} className="px-2 py-1.5 max-md:flex-1 max-md:border-0 max-md:p-0 max-md:py-2">
                  {addSelect}
                  <span className="float-right max-md:hidden">{t["fin.cf.subtotal"]}</span>
                </td>
                <td className="px-2 text-right max-md:border-0 max-md:p-0 max-md:text-xs">{fmt.money.format(totP)}</td>
                <td className="px-2 text-right max-md:hidden">{fmt.money.format(totA)}</td>
                <td colSpan={3} className="max-md:hidden" />
              </tr>
            </tbody>
          </table>
        </ScrollX>
        </>
        )}
        <Notes><p>{t[debtMode === "pay" ? "fin.dd.noteP" : "fin.dd.note"]}</p></Notes>
      </section>
    );
  };
  /** judul formulir: "Tambah ke Aset Lancar" / "Edit BCA" */
  const rowTitle = (table: string, name?: string) => (name ? `${t["fin.edit"]} ${name}` : `${lang === "id" ? "Tambah ke" : "Add to"} ${table}`);
  // kartu HP yang terbuka penuh hanya untuk melihat; mengubahnya lewat tombol Edit
  const dmyOf = (iso?: string) => iso?.split("-").reverse().join("/") ?? "";
  const plain = (v: string, right = false) => <span className={`block px-1 py-0.5 ${right ? "text-right" : ""}`}>{v || "—"}</span>;
  const cashflowView = () => {
    const { lines, ghosts } = budgetAt(budget, month);
    const { actual, unbudgeted, unbudgetedBy, hits } = allocateActuals(lines, cfBudgetTxs(all), month, spelling);
    const suggest = budgetSuggest(budget, cfBudgetTxs(all), month, spelling);
    const aside = setAside(budget, all, month, posAt(month), spelling);
    const needs = posNeeds(lines.filter((l) => cfType(l.section) === "out"), actual, aside, posAt(month));
    /** per baris: belanja bulan ini menurut pos yang membayarnya */
    const paidFrom = new Map<string, Map<string, number>>();
    const payer = new Map(all.map((x) => [x.id, x.from]));
    for (const h of hits) {
      const pid = payer.get(h.txId);
      if (!pid) continue;
      const m = paidFrom.get(h.lineId) ?? new Map<string, number>();
      paidFrom.set(h.lineId, m.set(pid, (m.get(pid) ?? 0) + h.amount));
    }
    // mode "pay": baris Pembayaran Utang (anggaran = tagihan bulan ini, aktual = semua Bayar utang) — ikut dijumlahkan ke Pengeluaran
    const debtRow = debtPaySummary(dues, all, month);
    const showDebt = !!debtRow && (debtRow.projected > 0 || debtRow.actual > 0);
    const T = (l: BudgetLine) => l.qty * l.price;
    const sec = (s: CfSection) => {
      const ls = lines.filter((l) => l.section === s);
      const p = ls.reduce((a, l) => a + T(l), 0);
      const a = ls.reduce((x, l) => x + (actual.get(l.id) ?? 0), 0);
      return { ls, p, a };
    };
    const groups: { title: DictKey; type: "in" | "out"; secs: CfSection[] }[] = [
      { title: "fin.cf.incomes", type: "in", secs: ["active", "other"] },
      { title: "fin.cf.expenses", type: "out", secs: ["fixed", "variable", "discretionary"] },
    ];
    const tot = (secs: CfSection[], type: "in" | "out") => {
      const d = type === "out" && debtRow ? debtRow : { projected: 0, actual: 0 };
      const p = secs.reduce((x, s) => x + sec(s).p, 0) + d.projected;
      const a = secs.reduce((x, s) => x + sec(s).a, 0) + unbudgeted[type] + d.actual;
      return { p, a, v: a - p };
    };
    // warna variance: pemasukan + = baik; pengeluaran + = boros (merah)
    const vTone = (v: number, type: "in" | "out") => (v === 0 ? "text-umber" : (v > 0) === (type === "in") ? "text-olive" : "text-red-800");
    const status = (v: number, type: "in" | "out") =>
      type === "in" ? t[v >= 0 ? "fin.surplus" : "fin.deficit"] : t[v > 0 ? "fin.cf.overBudget" : "fin.cf.withinBudget"];
    const setLine = (key: string, patch: Partial<BudgetLine>) => setBudget(budgetPatch(budget, month, key, patch));
    /** pos yang bisa membiayai anggaran = pos kas (yang bisa dipakai belanja) + pilihan lama yang sudah tidak ada di sana */
    const posPick = (now: (string | undefined)[]) => {
      const cash = posAt(month).filter((p) => p.kind === "asset" && p.group === "current");
      return [{ value: "-", label: t["fin.pf.none"] }, ...cash.map((p) => ({ value: p.pid, label: posLabel(p) })),
        ...[...new Set(now)].flatMap((pid) => (pid && !cash.some((p) => p.pid === pid) ? [{ value: pid, label: pidName.get(pid) ?? "?" }] : []))];
    };
    const lineForm = () => {
      if (rowForm?.on === "linePos") {
        const { keys, label } = rowForm;
        const now = lines.filter((l) => keys.includes(l.id)).map((l) => l.pos);
        const mixed = new Set(now).size > 1;
        return (
          <RowForm
            key={keys.join()}
            title={label}
            fields={[{ key: "pos", label: t["fin.pf.all"].replace("{n}", String(keys.length)), type: "pick", options: [...(mixed ? [{ value: "", label: t["fin.pf.mixed"] }] : []), ...posPick(now)] }]}
            init={{ pos: mixed ? "" : now[0] ?? "-" }}
            onSave={(v) => { setRowForm(null); changeRows(() => setBudget(keys.reduce((b, k) => budgetPatch(b, month, k, { pos: v.pos === "-" ? undefined : String(v.pos) }), budget))); }}
            onClose={() => setRowForm(null)}
            lang={lang} t={t} format={(n) => fmt.money.format(n)}
          />
        );
      }
      if (rowForm?.on !== "line") return null;
      const l = lines.find((x) => x.id === rowForm.id), sc = rowForm.section;
      if (rowForm.id && !l) return null;
      return (
        <RowForm
          key={rowForm.id ?? sc}
          title={rowTitle(t[SEC_LABEL[sc]], l && (l.item || "—"))}
          fields={[
            { key: "item", label: t["fin.cf.item"], type: "combo", combo: catCombo(cfType(sc)) },
            { key: "sub", label: t["fin.cf.sub"], type: "combo", combo: subCombo(), half: true },
            { key: "due", label: t["fin.date"], type: "date", half: true },
            { key: "qty", label: t["fin.cf.qty"], type: "qty", half: true },
            { key: "price", label: t["fin.cf.price"], type: "money", half: true },
            ...(cfType(sc) === "out" ? [{ key: "pos", label: t["fin.pf.label"], type: "pick" as const, options: posPick([l?.pos]) }] : []),
          ]}
          init={{ pos: l?.pos ?? "-", item: l?.item ?? "", sub: l?.sub ?? "", due: l?.due ?? "", qty: l?.qty ?? 1, price: l?.price ?? 0 }}
          total={(v) => Number(v.qty) * Number(v.price)}
          onSave={(v) => {
            const patch: Partial<BudgetLine> = { ...v };
            if (patch.item != null) patch.item = speller.canon(patch.item);
            if (patch.sub != null) patch.sub = speller.canon(patch.sub);
            if (patch.due === "") patch.due = undefined;
            if (patch.pos === "-") patch.pos = undefined;
            setRowForm(null);
            const id = crypto.randomUUID().slice(0, 12);
            changeRows(() => (l ? setLine(l.id, patch) : setBudget([...budget, { id, key: id, ym: month, section: sc, item: "", sub: "", qty: 1, price: 0, ...patch }])));
          }}
          onClose={() => setRowForm(null)}
          lang={lang} t={t} format={(n) => fmt.money.format(n)}
        />
      );
    };
    const askDelLine = async (l: (typeof lines)[number]) => {
      const name = [l.item, l.sub].filter(Boolean).join(" · ");
      if (await ask({ title: t["fin.cf.delTitle"], body: `${name ? name + "\n" : ""}${t["fin.cf.delNote"]}`, yes: t["fin.cf.delYes"], danger: true })) changeRows(() => setBudget((b) => budgetRemove(b, month, l.id)));
    };
    const cell = "w-full min-w-0 border-0 border-b border-fog bg-transparent px-1 py-0.5 focus:border-brass focus:outline-none";
    const inc2 = tot(["active", "other"], "in");
    const exp2 = tot(["fixed", "variable", "discretionary"], "out");
    /** tanda baris yang terbawa dari bulan lalu dan belum dikonfirmasi */
    const carriedDot = (from: string, cls = "") => <span role="img" aria-label={t["fin.cf.inherited"].replace("{m}", from)} title={t["fin.cf.inherited"].replace("{m}", from)} className={`inline-block size-1.5 shrink-0 rounded-full bg-gold ${cls}`} />;
    // lebar kolom uang sama di semua tabel anggaran, mengikuti angka terpanjang
    const moneyCol = `${Math.max(13, ...[inc2.p, inc2.a, exp2.p, exp2.a].map((x) => fmt.money.format(x).length + 1))}ch`;
    /** satu baris anggaran yang bisa diedit; `child` = anggota grup Item sama (diberi lekuk) */
    const lineRow = (l: (typeof lines)[number], n: number, child: boolean, type: "in" | "out") => {
      const a = actual.get(l.id) ?? 0;
      const held = aside.get(l.id)?.held ?? 0, fromSaved = aside.get(l.id)?.fromSaved ?? 0;
      const elsewhere = l.pos ? [...(paidFrom.get(l.id) ?? [])].filter(([pid]) => pid !== l.pos) : [];
      const ready = held > 0 && a + held >= T(l);
      const last = suggest.get(l.id);
      const mo = rowOpen.has(l.id);
      const dm = mo ? "" : "max-md:hidden";
      // HP: tiap baris jadi kartu (grid 6 kolom); label kolom dari data-label
      const mTd = "max-md:flex max-md:flex-col max-md:border-0 max-md:p-0 before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none";
      return (
        <Fragment key={l.id}>
        <tr data-card data-child={child || undefined} className={`border-t border-fog max-md:relative max-md:mb-2 max-md:grid max-md:grid-cols-6 max-md:gap-x-2 max-md:gap-y-1 max-md:border max-md:px-2 max-md:py-1.5 ${mo ? FULL_CARD : "max-md:items-center"}`}>
          {mo && <td className="max-md:col-span-6 max-md:border-0 max-md:p-0 md:hidden"><CardHead title={t[SEC_LABEL[l.section]]} label={lang === "id" ? "Kembali" : "Back"} onClose={(el) => toggleRow(l.id, el)} /></td>}
          <td className="relative whitespace-nowrap py-1 pl-3.5 pr-1 text-umber max-md:hidden">{l.from && carriedDot(l.from, "absolute left-1 top-1/2 -translate-y-1/2")}{n}</td>
          <td data-share data-label={t["fin.cf.item"]} className={`px-1 ${child ? "pl-5 max-md:pl-0" : ""} ${mTd} max-md:col-span-4 ${mo ? "" : "max-md:before:hidden"}`}>{mo ? plain(l.item) : <Combo {...catCombo(cfType(l.section))} className={cell} value={l.item} onChange={(v) => setLine(l.id, { item: v })} onBlur={(v) => speller.canon(v) !== l.item && setLine(l.id, { item: speller.canon(v) })} />}</td>
          <td data-share="end" className={`px-1 max-md:col-span-2 max-md:border-0 max-md:p-0 md:hidden ${mo ? "max-md:self-end" : ""}`}><button type="button" aria-expanded={mo} className="flex w-full items-center justify-end gap-1.5 whitespace-nowrap text-sm tabular-nums" onClick={(e) => toggleRow(l.id, e.currentTarget)}>{l.from && !mo && carriedDot(l.from, "absolute left-px top-1/2 -translate-y-1/2")}<span>{fmt.money.format(T(l))}</span>{!mo && <Caret open={false} className="text-umber" />}</button></td>
          <td data-label={t["fin.cf.sub"]} className={`px-1 ${mTd} ${dm} max-md:col-span-3`}>{mo ? plain(l.sub) : <Combo {...subCombo()} className={cell} value={l.sub} onChange={(v) => setLine(l.id, { sub: v })} onBlur={(v) => speller.canon(v) !== l.sub && setLine(l.id, { sub: speller.canon(v) })} />}{l.pos && <span data-line-pos className="block px-1 text-xs text-umber">{t["fin.pf.from"].replace("{x}", pidName.get(l.pos) ?? "?")}</span>}</td>
          <td data-label={t["fin.date"]} className={`px-1 ${mTd} ${dm} max-md:col-span-3`}>{mo ? plain(dmyOf(l.due)) : <DateField className={`${cell} ${l.due ? "" : "text-umber"}`} value={l.due ?? ""} onChange={(e) => setLine(l.id, { due: e.target.value || undefined })} />}</td>
          <td data-label={t["fin.cf.qty"]} className={`px-1 ${mTd} ${dm} max-md:col-span-1`}>{mo ? plain(String(l.qty).replace(".", ","), true) : <DecimalInput className={cell + " text-right"} value={l.qty} onChange={(x) => setLine(l.id, { qty: x })} />}</td>
          <td data-label={t["fin.cf.price"]} className={`px-1 ${mTd} ${dm} max-md:col-span-2`}>{mo ? plain(fmt.money.format(l.price), true) : <MoneyInput className={cell + " text-right tabular-nums"} value={l.price} onChange={(x) => setLine(l.id, { price: x })} format={(n) => fmt.money.format(n)} />}</td>
          <td data-label={t["fin.total"]} className={`px-2 text-right ${mTd} ${dm} max-md:col-span-3 max-md:items-end`}>{tm(T(l))}</td>
          <td data-label={t["fin.cf.actual"]} className={`px-2 text-right ${mTd} ${dm} max-md:col-span-3 max-md:items-start`}>{tm(a)}{held > 0 && <span data-aside className="block text-xs text-umber">{t["fin.as.held"]} <span className="whitespace-nowrap tabular-nums">{tm(held)}</span></span>}{fromSaved > 0 && <span data-from-saved className="block text-xs text-umber">{t["fin.as.saved"].replace("{x}", tm(fromSaved))}</span>}{elsewhere.map(([pid, n]) => <span key={pid} data-elsewhere className="block text-xs text-umber">{t["fin.pf.paid"].replace("{a}", tm(n)).replace("{x}", pidName.get(pid) ?? "?")}</span>)}</td>
          <td data-label={t["fin.variance"]} className={`px-2 text-right ${/* lewat anggaran hanya karena dibayar dari simpanan = bukan boros */ a > T(l) && fromSaved > 0 && a - fromSaved <= T(l) ? "text-umber" : vTone(a - T(l), type)} ${mTd} ${dm} max-md:col-span-3 max-md:items-end`}><span className="whitespace-nowrap">{tm(a - T(l))}</span>{ready && <span data-ready className="block text-xs text-olive">{t["fin.as.ready"]}</span>}</td>
          <td className={`row-actions whitespace-nowrap px-1 text-right max-md:col-span-6 max-md:border-0 max-md:p-0 max-md:pt-2 ${mo ? "max-md:flex max-md:items-center max-md:gap-2" : dm}`}>{l.from && (
            <button type="button" className="confirm-btn mr-1" data-done={confirming.includes(l.id) || undefined} disabled={confirming.includes(l.id)} aria-label={t["fin.cf.confirmOne"]} title={t["fin.cf.confirmOne"].replace("{m}", l.from)} onClick={() => confirmKeys([l.id])}><LineIcon name={confirming.includes(l.id) ? "check" : "refresh"} stroke={2} /></button>
          )}<RowActions t={t} onEdit={() => setRowForm({ on: "line", section: l.section, id: l.id })} onDelete={() => void askDelLine(l)} /></td>
        </tr>
        {mo && <tr data-hold data-child={child || undefined} aria-hidden className="hidden max-md:mb-2 max-md:block"><td className="border-0 p-0" /></tr>}
        {/* bulan baru: ikuti aktual bulan lalu, atau tetapkan sendiri; hilang setelah barisnya dikonfirmasi atau diubah */}
        {last != null && !mo && (
          <tr data-suggest data-child={child || undefined} className="max-md:mb-3 max-md:block">
            <td colSpan={7} className="px-2 pb-1.5 max-md:block max-md:border-0 max-md:px-2 max-md:pb-0">
              <span className="flex flex-wrap items-center justify-end gap-x-4 text-xs text-umber">
                <span>{t["fin.cf.last"].replace("{a}", fmt.money.format(last))}</span>
                <button type="button" className="text-btn" aria-label={`${t["fin.cf.lastUse"]}: ${l.item}`} onClick={() => changeRows(() => setLine(l.id, { qty: 1, price: last }))}>{t["fin.cf.lastUse"]}</button>
                <button type="button" className="text-btn text-btn-muted" aria-label={`${t["fin.cf.lastOwn"]}: ${l.item}`} onClick={() => setRowForm({ on: "line", section: l.section, id: l.id })}>{t["fin.cf.lastOwn"]}</button>
              </span>
            </td>
            <td colSpan={3} className="max-md:hidden" />
          </tr>
        )}
        </Fragment>
      );
    };
    // ── panel kanan ringkasan: Tagihan Terdekat & Sisa Aman Dibelanjakan (hitungan di monthOutlook, sama dengan Saran untukmu) ──
    const outlook = monthOutlook({ ym: month, today: todayIso, txs: all, dues, lines, actual, positions: posAt(month), aside });
    const { isNow, safe, billsLeft, budgetLeft, daysLeft } = outlook;
    const cashNow = outlook.cash;
    const M = (x: number) => fmt.money.format(x);
    const dayMon = (d: string) => `${Number(d.slice(8, 10))} ${fmt.monthShort.format(ymDate(d.slice(0, 7)))}`;
    const posNow = posAt(month);
    const lineName = (lineId: string) => billName({ key: lineId, date: "", left: 0, lineId }, month);
    const none = <span className="text-umber">{t["fin.safe.tipNone"]}</span>;
    // isi tooltip tiap angka di panel Sisa Aman
    const tipCash = outlook.cashItems.length ? (
      <>
        <span className="mb-1 block text-xs text-umber">{t["fin.safe.tipCash"]}</span>
        {outlook.cashItems.map((c) => {
          const p = posNow.find((x) => x.pid === c.pid);
          return <DetailRow key={c.pid} label={p ? posLabel(p) : pidName.get(c.pid) ?? "?"} value={M(c.usable)} note={c.locked ? t["fin.safe.tipCashRow"].replace("{a}", M(c.amount)).replace("{b}", M(c.locked)) : undefined} />;
        })}
        {outlook.trustHeld > 0 && <DetailRow label={t["fin.t.heldRow"]} value={`−${M(outlook.trustHeld)}`} />}
        <DetailRow strong label={t["fin.total"]} value={M(cashNow)} />
      </>
    ) : none;
    const tipBills = outlook.debtItems.length ? (
      <>
        {outlook.debtItems.map((b) => <DetailRow key={b.key} label={billName(b, month)} value={M(b.left)} note={t["fin.safe.tipBillsDue"].replace("{d}", dayMon(b.date))} />)}
        <DetailRow strong label={t["fin.total"]} value={M(billsLeft)} />
      </>
    ) : none;
    const tipBudget = outlook.budgetItems.length ? (
      <>
        {outlook.budgetItems.map((b) => <DetailRow key={b.lineId} label={lineName(b.lineId)} value={M(b.left)} note={[t["fin.safe.tipBudgetRow"].replace("{a}", M(b.budget)).replace("{b}", M(b.used)), aside.get(b.lineId)?.held ? `${t["fin.as.held"].toLowerCase()} ${M(aside.get(b.lineId)!.held)}` : ""].filter(Boolean).join(" · ")} />)}
        <DetailRow strong label={t["fin.total"]} value={M(budgetLeft)} />
      </>
    ) : none;
    const tipSafe = (
      <>
        <span className="mb-1 block text-xs text-umber">{t["fin.safe.tipFormula"]}</span>
        <DetailRow label={t["fin.safe.cash"]} value={M(cashNow)} />
        <DetailRow label={`− ${t["fin.safe.bills"]}`} value={M(billsLeft)} />
        <DetailRow label={`− ${t["fin.safe.budget"]}`} value={M(budgetLeft)} />
        <DetailRow strong label={t["fin.safe.title"]} value={`${safe < 0 ? "−" : ""}${M(Math.abs(safe))}`} />
        {safe >= 0 && <DetailRow label={t["fin.safe.tipPerDay"].replace("{x}", M(safe)).replace("{n}", String(daysLeft))} value={M(Math.floor(safe / Math.max(1, daysLeft)))} />}
      </>
    );
    // Kewajiban Bulan Ini: tagihan utang + sisa anggaran; yang bertanggal dulu (urut tanggal), lalu sisanya urutan tabel
    const oblig = [
      ...outlook.debtItems.map((b) => ({ key: b.key, date: b.date as string | undefined, name: billName(b, month), kind: "debt" as const, left: b.left, covered: b.covered })),
      ...outlook.covered.map((c) => ({ key: c.lineId, date: c.due?.startsWith(month) ? c.due : undefined, name: lineName(c.lineId), kind: "budget" as const, left: c.left, covered: c.covered })),
    ]
      .map((o, i) => ({ o, i }))
      .sort((p, q) => (p.o.date && q.o.date ? p.o.date.localeCompare(q.o.date) : p.o.date ? -1 : q.o.date ? 1 : 0) || p.i - q.i)
      .map(({ o }) => o)
      // bukan bulan berjalan: hanya yang bertanggal (seperti daftar tagihan), sisa anggaran tanpa tanggal tidak relevan
      .filter((o) => isNow || o.kind === "debt" || !!o.date);
    const obligLeft = oblig.reduce((s, o) => s + o.left, 0);
    const obligCovered = oblig.reduce((s, o) => s + o.covered, 0);
    const obligPct = obligLeft > 0 ? Math.floor((obligCovered / obligLeft) * 100) : 100;
    // ── RASIO BULAN INI (cara membaca tabel di atas; semua dari kolom Aktual) ──
    const pct = (x: number) => `${Math.round(x * 100)}%`;
    const netA = inc2.a - exp2.a;
    const debtA = showDebt && debtRow ? debtRow.actual : 0;
    const saveR = inc2.a > 0 ? netA / inc2.a : null;
    const debtR = inc2.a > 0 ? debtA / inc2.a : null;
    // kecepatan belanja: hanya Variabel + Diskresioner (Tetap & cicilan memang dibayar di awal bulan)
    const { budget: flexP, used: flexA, extra: flexX } = budgetUse([...sec("variable").ls, ...sec("discretionary").ls], actual);
    const usedR = flexP > 0 ? flexA / flexP : null;
    // uang keluar vs anggaran: semua Pengeluaran, termasuk yang tanpa anggaran (angkanya sama dengan baris Pengeluaran di tabel)
    const outR = exp2.p > 0 ? exp2.a / exp2.p : null;
    const noPlan = budgetUse(lines.filter((l) => cfType(l.section) === "out"), actual).extra + unbudgeted.out;
    const dayN = outlook.isNow ? outlook.daysInMonth - daysLeft + 1 : month < todayIso.slice(0, 7) ? outlook.daysInMonth : 0;
    const timeR = dayN / outlook.daysInMonth;
    const signedM = (x: number) => `${x < 0 ? "−" : ""}${M(Math.abs(x))}`;
    const flexRow = (s: CfSection) => {
      const y = budgetUse(sec(s).ls, actual);
      return y.budget > 0 && <DetailRow key={s} label={t[SEC_LABEL[s]]} value={M(y.used)} note={t["fin.ratio.tipRow"].replace("{a}", M(y.used)).replace("{b}", M(y.budget))} />;
    };
    const ratios: { key: string; label: string; value: string; tone: string; note: string; detail: ReactNode }[] = [
      {
        key: "save",
        label: t["fin.ratio.save"],
        value: saveR === null ? "—" : pct(saveR),
        tone: saveR === null ? "" : saveR < 0 ? "text-red-800" : saveR < 0.1 ? "text-brass" : "",
        note: t["fin.ratio.saveNote"],
        detail: (
          <>
            <span className="mb-1 block text-xs text-umber">{t["fin.ratio.tipActual"]}</span>
            <DetailRow label={t["fin.cf.incomes"]} value={M(inc2.a)} />
            <DetailRow label={`− ${t["fin.cf.expenses"]}`} value={M(exp2.a)} note={t["fin.ratio.tipInclDebt"]} />
            <DetailRow strong label={t["fin.cf.net"]} value={signedM(netA)} />
            <DetailRow label={`${signedM(netA)} ÷ ${M(inc2.a)}`} value={saveR === null ? "—" : pct(saveR)} />
          </>
        ),
      },
      {
        key: "debt",
        label: t["fin.ratio.debt"],
        value: debtR === null ? "—" : pct(debtR),
        tone: debtR === null ? "" : debtR > 0.35 ? "text-red-800" : debtR > 0.3 ? "text-brass" : "",
        note: t["fin.ratio.debtNote"],
        detail: (
          <>
            <span className="mb-1 block text-xs text-umber">{t["fin.ratio.tipActual"]}</span>
            <DetailRow label={t["fin.dd.title"]} value={M(debtA)} />
            <DetailRow label={t["fin.cf.incomes"]} value={M(inc2.a)} />
            <DetailRow strong label={`${M(debtA)} ÷ ${M(inc2.a)}`} value={debtR === null ? "—" : pct(debtR)} />
          </>
        ),
      },
      {
        key: "pace",
        label: t["fin.ratio.pace"],
        value: usedR === null ? "—" : pct(usedR),
        tone: usedR === null ? "" : usedR > 1 ? "text-red-800" : usedR > timeR ? "text-brass" : "",
        note: t["fin.ratio.paceNote"].replace("{t}", pct(timeR)).replace("{d}", String(dayN)).replace("{n}", String(outlook.daysInMonth)),
        detail: (
          <>
            <span className="mb-1 block text-xs text-umber">{t["fin.ratio.tipActual"]}</span>
            {flexRow("variable")}
            {flexRow("discretionary")}
            <DetailRow strong label={`${M(flexA)} ÷ ${M(flexP)}`} value={usedR === null ? "—" : pct(usedR)} />
            {flexX > 0 && <DetailRow label={t["fin.ratio.extra"]} value={M(flexX)} note={t["fin.ratio.extraWhy"]} />}
            <DetailRow label={t["fin.ratio.tipMonth"].replace("{d}", String(dayN)).replace("{n}", String(outlook.daysInMonth))} value={pct(timeR)} />
          </>
        ),
      },
      {
        key: "out",
        label: t["fin.ratio.out"],
        value: outR === null ? "—" : pct(outR),
        tone: outR !== null && outR > 1 ? "text-red-800" : "",
        note: t[exp2.v > 0 ? "fin.ratio.outOver" : "fin.ratio.outLeft"].replace("{a}", M(Math.abs(exp2.v))) + (noPlan > 0 ? ` · ${t["fin.ratio.outNoPlan"].replace("{a}", M(noPlan))}` : ""),
        detail: (
          <>
            <span className="mb-1 block text-xs text-umber">{t["fin.ratio.tipActual"]}</span>
            <DetailRow label={t["fin.ratio.outPlanned"]} value={M(exp2.a - noPlan)} note={t["fin.ratio.outPlannedWhy"]} />
            <DetailRow label={t["fin.ratio.extra"]} value={M(noPlan)} />
            <DetailRow strong label={t["fin.ratio.outTotal"]} value={M(exp2.a)} />
            <DetailRow label={t["fin.ratio.outBudget"]} value={M(exp2.p)} />
            <DetailRow strong label={`${M(exp2.a)} ÷ ${M(exp2.p)}`} value={outR === null ? "—" : pct(outR)} />
          </>
        ),
      },
    ];
    const panelHead = "mb-3 text-sm font-semibold";
    return (
      <>
        {lineForm()}
        {/* RINGKASAN ARUS KAS: tabel (kiri) + Sisa Aman Dibelanjakan & Tagihan Terdekat (kanan; turun ke bawah di layar sempit) */}
        <section className="mb-10" data-shot="cf-summary">
          <h2 className={CF_H2}>{t["fin.cf.sumTitle"]}</h2>
          <div className="@container">
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 @min-[58rem]:grid-cols-[minmax(0,1fr)_22.5rem]">
        <ScrollX>
          <table className="budget-tbl w-full text-sm tabular-nums md:min-w-[34rem]">
            <thead>
              <tr className="border-b border-fog text-right text-xs text-umber">
                <th className="px-2 py-1.5 text-left" />
                <th className="px-2">{t["fin.cf.projected"]}</th>
                <th className="px-2">{t["fin.cf.actual"]}</th>
                <th className="px-2">{t["fin.variance"]}</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const x = g.type === "in" ? inc2 : exp2;
                return [
                  <tr key={g.title} className="border-t border-fog text-right font-semibold">
                    <td className="px-2 py-1.5 text-left">{t[g.title]}</td>
                    <td className="px-2">{tm(x.p)}</td>
                    <td className="px-2">{tm(x.a)}</td>
                    <td className={`px-2 ${vTone(x.v, g.type)}`}>{tm(x.v)} <span className="text-xs font-normal max-md:hidden">({status(x.v, g.type)})</span></td>
                  </tr>,
                  ...g.secs.map((s) => {
                    const y = sec(s);
                    return (
                      <tr key={s} className="text-right text-umber">
                        <td className="px-2 py-1 pl-6 text-left">{t[SEC_LABEL[s]]}</td>
                        <td className="px-2">{tm(y.p)}</td>
                        <td className="px-2">{tm(y.a)}</td>
                        <td className={`px-2 ${vTone(y.a - y.p, g.type)}`}>{tm(y.a - y.p)}</td>
                      </tr>
                    );
                  }),
                  g.type === "out" && showDebt && debtRow ? (
                    <tr key={g.title + "-debt"} className="text-right text-umber">
                      <td className="px-2 py-1 pl-6 text-left">{t["fin.dd.title"]}</td>
                      <td className="px-2">{tm(debtRow.projected)}</td>
                      <td className="px-2">{tm(debtRow.actual)}</td>
                      {/* ada bayar di luar tagihan → selisih jujur ada di sub-baris "Sesuai tagihan", bukan di total */}
                      {debtRow.unscheduled.length ? (
                        <td className="px-2" />
                      ) : (
                        <td className={`px-2 ${vTone(debtRow.actual - debtRow.projected, "out")}`}>{tm(debtRow.actual - debtRow.projected)}</td>
                      )}
                    </tr>
                  ) : null,
                  // rincian: tagihan terjadwal (dengan selisih) + pembayaran ke pos yang tidak punya tagihan bulan ini
                  ...(g.type === "out" && showDebt && debtRow && debtRow.unscheduled.length
                    ? [
                        <tr key={g.title + "-debt-s"} className="text-right text-xs text-umber/80">
                          <td className="px-2 py-0.5 pl-10 text-left">· {t["fin.cf.debtSched"]}</td>
                          <td className="px-2">{tm(debtRow.projected)}</td>
                          <td className="px-2">{tm(debtRow.scheduled)}</td>
                          <td className={`px-2 ${vTone(debtRow.scheduled - debtRow.projected, "out")}`}>{tm(debtRow.scheduled - debtRow.projected)}</td>
                        </tr>,
                        ...debtRow.unscheduled.map((u) => (
                          <tr key={`${g.title}-debt-o-${u.pid}`} className="text-right text-xs text-umber/80">
                            <td className="px-2 py-0.5 pl-10 text-left">· {t["fin.cf.debtOff"].replace("{n}", pidName.get(u.pid) ?? "?")}</td>
                            <td className="px-2">—</td>
                            <td className="px-2">{tm(u.amount)}</td>
                            <td className="px-2" />
                          </tr>
                        )),
                      ]
                    : []),
                  unbudgeted[g.type] > 0 ? (
                    <tr key={g.title + "-u"} className="text-right text-umber">
                      <td className="px-2 py-1 pl-6 text-left">{t["fin.cf.unbudgeted"]}</td>
                      <td className="px-2">—</td>
                      <td className="px-2">{tm(unbudgeted[g.type])}</td>
                      <td className="px-2" />
                    </tr>
                  ) : null,
                  // rincian "tidak teranggarkan" per Kategori (terbesar dulu): bahan untuk menambah baris anggaran
                  ...(unbudgeted[g.type] > 0
                    ? unbudgetedBy[g.type].map((u) => (
                        <tr key={`${g.title}-u-${u.category}`} className="text-right text-xs text-umber/80">
                          <td className="px-2 py-0.5 pl-10 text-left">· {u.category}</td>
                          <td className="px-2" />
                          <td className="px-2">{tm(u.amount)}</td>
                          <td className="px-2" />
                        </tr>
                      ))
                    : []),
                ];
              })}
              <tr data-sum className="text-right font-semibold">
                <td className="px-2 py-1.5 text-left">{t["fin.cf.net"]}</td>
                <td className="px-2">{tm(inc2.p - exp2.p)}</td>
                <td className={`px-2 ${inc2.a - exp2.a < 0 ? "text-red-800" : ""}`}>{tm(inc2.a - exp2.a)}</td>
                <td className="px-2" />
              </tr>
            </tbody>
          </table>
          {pendingKeys.length > 0 && (
            <div className="mt-3 flex items-center justify-between gap-4 border border-fog px-4 py-3 text-sm rounded-2xl">
              <p><span aria-hidden className="mr-2 inline-block size-1.5 rounded-full bg-gold align-middle" />{t["fin.cf.pending"].replace("{n}", String(pendingKeys.length))}</p>
              <button type="button" className="text-btn shrink-0" disabled={pendingKeys.every((k) => confirming.includes(k))} onClick={() => confirmKeys(pendingKeys)}>{t["fin.cf.confirmShort"]}</button>
            </div>
          )}
          <Notes><p>{t["fin.cf.note"]} <a href="#guide" onClick={(e) => { e.preventDefault(); setTab("guide"); }} className="text-brass underline">{t["fin.cf.guideLink"]}</a></p></Notes>
        </ScrollX>
            <aside className="space-y-4 text-sm tabular-nums">
              {isNow && (
                <div className="border border-fog bg-chrome p-4 rounded-2xl">
                  <p className={panelHead}>{t["fin.safe.title"]}</p>
                  <dl className="space-y-1">
                    <div className="flex justify-between gap-3"><dt className="text-umber" title={t["fin.safe.cashNote"]}>{t["fin.safe.cash"]}</dt><dd><HoverDetail title={t["fin.safe.cash"]} detail={tipCash}>{fmt.money.format(cashNow)}</HoverDetail></dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-umber">− {t["fin.safe.bills"]}</dt><dd><HoverDetail title={t["fin.safe.bills"]} detail={tipBills}>{fmt.money.format(billsLeft)}</HoverDetail></dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-umber">− {t["fin.safe.budget"]}</dt><dd><HoverDetail title={t["fin.safe.budget"]} detail={tipBudget}>{fmt.money.format(budgetLeft)}</HoverDetail></dd></div>
                  </dl>
                  <div className="mt-3 border-t-[3px] border-double border-umber pt-3">
                    <p className={`font-display text-3xl font-bold ${safe < 0 ? "text-red-800" : ""}`}><HoverDetail title={t["fin.safe.title"]} detail={tipSafe}>{safe < 0 ? "−" : ""}{fmt.money.format(Math.abs(safe))}</HoverDetail></p>
                    <p className="mt-1 text-xs text-umber">
                      {safe < 0
                        ? t["fin.safe.short"]
                        : t["fin.safe.perDay"].replace("{x}", fmt.money.format(Math.floor(safe / Math.max(1, daysLeft)))).replace("{n}", String(daysLeft))}
                    </p>
                  </div>
                </div>
              )}
              {/* KEWAJIBAN BULAN INI: tagihan utang + sisa anggaran Pengeluaran dalam satu daftar; bulan berjalan: status tertutup kas
                  (kas → tagihan utang dulu, sisanya → anggaran; urutan di monthOutlook) */}
              <div className="border border-fog p-4 rounded-2xl">
                <p className={panelHead}>{t["fin.oblig.title"]}</p>
                {oblig.length === 0 ? (
                  <p className="text-umber">{t["fin.oblig.empty"]}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {oblig.map((o) => {
                      const late = isNow && !!o.date && !!todayIso && o.date < todayIso;
                      const full = o.covered >= o.left;
                      const tone = full ? "text-olive" : o.covered > 0 ? "text-brass" : "text-red-800";
                      return (
                        <li key={o.key} className="flex items-baseline gap-2">
                          {isNow && (
                            <span className={`w-3.5 shrink-0 text-center ${tone}`} title={t[full ? "fin.oblig.full" : o.covered > 0 ? "fin.oblig.partial" : "fin.oblig.none"]}><LineIcon name={full ? "check" : o.covered > 0 ? "half" : "close"} stroke={2} /></span>
                          )}
                          {oblig.some((x) => x.date) && <span className={`w-11 shrink-0 text-xs ${late ? "font-semibold text-red-800" : "text-umber"}`}>{o.date && dayMon(o.date)}</span>}
                          <span className="min-w-0 flex-1 truncate" title={o.name}>
                            {o.name}
                            {late && <span className="ml-1 text-xs text-red-800">· {t["fin.next.late"]}</span>}
                          </span>
                          {o.kind === "debt" && <span className="shrink-0 text-xs text-umber">{t["fin.oblig.debt"]}</span>}
                          <span className={`min-w-[5.5rem] shrink-0 text-right ${isNow && !full ? tone : ""}`} title={isNow && !full ? t["fin.cover.part"].replace("{x}", M(o.covered)).replace("{y}", M(o.left)) : undefined}>{M(o.left)}</span>
                        </li>
                      );
                    })}
                    {isNow ? (
                      <li className="border-t border-fog pt-1.5">
                        <div className="flex justify-between gap-3 font-semibold">
                          <span>{t["fin.oblig.total"]}</span>
                          <span className={obligCovered < obligLeft ? "text-red-800" : "text-olive"}>{obligPct}%</span>
                        </div>
                        <p className="text-right text-xs text-umber">{M(obligCovered)} / {M(obligLeft)}</p>
                        <div className="mt-2 h-1 overflow-hidden rounded-full bg-fog">
                          <div className={`h-full ${obligCovered < obligLeft ? "bg-red-800" : "bg-olive"}`} style={{ width: `${Math.min(100, obligPct)}%` }} />
                        </div>
                      </li>
                    ) : (
                      <li className="flex justify-between border-t border-fog pt-1.5 font-semibold">
                        <span>{t["fin.total"]}</span>
                        <span>{M(obligLeft)}</span>
                      </li>
                    )}
                  </ul>
                )}
                {isNow && oblig.length > 0 && <p className="mt-2 text-xs text-umber">{t["fin.oblig.note"]}</p>}
              </div>
              {/* KEBUTUHAN PER POS: sisa anggaran yang dibiayai tiap pos vs saldonya (posNeeds) */}
              {needs.length > 0 && (
                <div data-pos-needs className="border border-fog p-4 rounded-2xl">
                  <p className={panelHead}>{t["fin.pf.title"]}</p>
                  <ul className="space-y-2">
                    {needs.map((n) => (
                      <li key={n.pid}>
                        <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate" title={pidName.get(n.pid)}>{pidName.get(n.pid) ?? "?"}</span><span className="shrink-0">{M(n.need)}</span></p>
                        <p className="flex items-baseline justify-between gap-3 text-xs"><span className="text-umber">{t["fin.pf.balance"].replace("{x}", M(n.balance))}</span><span className={`shrink-0 ${n.short > 0 ? "text-red-800" : "text-olive"}`}>{n.short > 0 ? t["fin.pf.short"].replace("{x}", M(n.short)) : t["fin.pf.enough"]}</span></p>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-umber">{t["fin.pf.note"]}</p>
                </div>
              )}
            </aside>
          </div>
          {/* RASIO BULAN INI: kesimpulan tabel — tabungan, cicilan utang, kecepatan belanja (strip penuh di bawah tabel & panel) */}
          <dl className="mt-6 grid divide-fog border border-fog divide-y rounded-2xl @2xl:grid-cols-4 @2xl:divide-x @2xl:divide-y-0">
            {ratios.map((r) => (
              <div key={r.key} className="p-4 max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-baseline max-md:gap-x-4">
                <dt className="text-sm text-umber max-md:text-ink">{r.label}</dt>
                <dd className={`font-display text-lg font-medium tabular-nums ${r.tone}`}><HoverDetail title={r.label} detail={r.detail}>{r.value}</HoverDetail></dd>
                <dd className="mt-1 text-xs text-umber max-md:col-span-2">{r.note}</dd>
              </div>
            ))}
          </dl>
          </div>
        </section>

        {/* baris yang dihapus di bulan lalu: pilih masukkan lagi atau hapus juga */}
        {ghosts.length > 0 && (
          <div className="mb-6 border border-fog p-4 text-sm rounded-2xl">
            <p className="font-semibold">{t["fin.cf.ghostTitle"]}</p>
            <ul className="mt-2 space-y-1.5">
              {ghosts.map((g) => (
                <li key={g.id} className="flex flex-wrap items-baseline justify-between gap-2">
                  <span><b>{g.item || "—"}</b>{g.sub ? " · " + g.sub : ""} <span className="text-xs text-umber">({t[SEC_LABEL[g.section]]} · {fmt.money.format(g.qty * g.price)})</span></span>
                  <span className="flex gap-4">
                    <button type="button" className="text-btn" onClick={() => setBudget(budgetGhost(budget, month, g, "keep"))}>{t["fin.cf.ghostKeep"]}</button>
                    <button type="button" className="text-btn text-btn-muted" onClick={() => setBudget(budgetGhost(budget, month, g, "drop"))}>{t["fin.cf.ghostDrop"]}</button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* tabel per bagian */}
        {groups.map((g) => (
          <section key={g.title} className="mb-10">
            <h2 className={CF_H2}>{t[g.title]}</h2>
            {g.secs.map((s) => {
              const y = sec(s);
              // bagian tanpa baris: satu baris, bukan tabel kosong
              if (!y.ls.length) return (
                <div key={s} className="mt-6 flex items-center justify-between gap-6 border border-fog px-4 py-3 rounded-2xl" data-shot={`cf-sec-${s}`}>
                  <h3 className="text-sm font-semibold">{t[SEC_LABEL[s]]}</h3>
                  <button type="button" className="text-btn shrink-0" onClick={() => setRowForm({ on: "line", section: s })}>{t["fin.cf.addRow"]}</button>
                </div>
              );
              return (
                <div key={s} className="mt-6" data-shot={`cf-sec-${s}`}>
                  <h3 className="mb-2 font-display text-base font-semibold">{t[SEC_LABEL[s]]}</h3>
                  <ScrollX>
                    <table style={{ "--m": moneyCol } as CSSProperties} className="w-full table-fixed text-sm tabular-nums max-md:block max-md:border-0 md:min-w-[calc(var(--m)*4+34rem)]">
                      <colgroup className="max-md:hidden"><col className="w-12" /><col /><col /><col className="w-34" /><col className="w-16" /><col className="w-(--m)" span={4} /><col className="w-24" /></colgroup>
                      <thead className="max-md:hidden">
                        <tr className="text-xs text-umber">
                          <th colSpan={3} />
                          <th colSpan={4} className="border-b border-fog px-2 text-center">{t["fin.cf.projected"]}</th>
                          <th colSpan={3} />
                        </tr>
                        <tr className="bg-fog/30 text-left text-xs">
                          <th className="py-1.5 pl-3.5">{t["fin.cf.no"]}</th>
                          <th className="px-2">{t["fin.cf.item"]}</th>
                          <th className="px-2">{t["fin.cf.sub"]}</th>
                          <th className="px-2">{t["fin.date"]}</th>
                          <th className="px-2 text-right">{t["fin.cf.qty"]}</th>
                          <th className="px-2 text-right">{t["fin.cf.price"]}</th>
                          <th className="px-2 text-right">{t["fin.total"]}</th>
                          <th className="px-2 text-right">{t["fin.cf.actual"]}</th>
                          <th className="px-2 text-right">{t["fin.variance"]}</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody className="max-md:block">
                        {(() => {
                          const gs = groupRows(y.ls, (l) => l.item);
                          const idx = new Map(y.ls.map((l, i) => [l.id, i + 1]));
                          const gk = (k: string) => `cf:${s}|${k}`;
                          const multi = gs.filter((x) => !x.solo).map((x) => gk(x.key));
                          return (
                            <>
                              {multi.length > 0 && (
                                <tr className="max-md:block"><td colSpan={10} className="px-2 py-1 text-right max-md:block max-md:border-0 max-md:p-0 max-md:pb-1"><GroupAllButtons keys={multi} openAll={grp.openAll} closeAll={grp.closeAll} openLabel={t["fin.grp.open"]} closeLabel={t["fin.grp.close"]} /></td></tr>
                              )}
                              {gs.map((gr) => {
                                if (gr.solo) return gr.rows.map((l) => lineRow(l, idx.get(l.id)!, false, g.type));
                                const open = grp.isOpen(gk(gr.key));
                                const gp = gr.rows.reduce((x, l) => x + T(l), 0);
                                const ga = gr.rows.reduce((x, l) => x + (actual.get(l.id) ?? 0), 0);
                                const gh = gr.rows.reduce((x, l) => x + (aside.get(l.id)?.held ?? 0), 0);
                                return [
                                  <tr key={gk(gr.key)} className={`border-t border-fog bg-fog/20 max-md:mb-1 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:border max-md:px-2 max-md:py-1`}>
                                    <td className="px-2 py-1 max-md:hidden"><GroupArrow open={open} onToggle={() => grp.toggle(gk(gr.key))} /></td>
                                    <td colSpan={3} className="px-2 py-1 max-md:flex-1 max-md:border-0 max-md:px-1 max-md:py-0.5"><GroupToggle arrow={false} open={open} onToggle={() => grp.toggle(gk(gr.key))} label={gr.label} count={gr.rows.length} /></td>
                                    <td colSpan={2} className="max-md:hidden" />
                                    <td className="px-2 text-right font-semibold max-md:border-0 max-md:p-0">{fmt.money.format(gp)}</td>
                                    <td className="order-last hidden max-md:-ml-1.5 max-md:block max-md:border-0 max-md:p-0"><GroupArrow open={open} onToggle={() => grp.toggle(gk(gr.key))} /></td>
                                    <td className="px-2 text-right font-semibold max-md:hidden">{fmt.money.format(ga)}{gh > 0 && <span className="block text-xs font-normal text-umber">{t["fin.as.held"]} <span className="whitespace-nowrap tabular-nums">{tm(gh)}</span></span>}</td>
                                    <td className={`px-2 text-right font-semibold max-md:hidden ${vTone(ga - gp, g.type)}`}>{tm(ga - gp)}</td>
                                    <td className="whitespace-nowrap px-2 text-right max-md:border-0 max-md:p-0">{g.type === "out" && <button type="button" data-group-pos className="text-btn !py-0 text-xs" aria-label={`${t["fin.pf.label"]}: ${gr.label}`} onClick={() => setRowForm({ on: "linePos", keys: gr.rows.map((l) => l.id), label: gr.label })}>{t["fin.pf.set"]}</button>}</td>
                                  </tr>,
                                  ...(open ? gr.rows.map((l) => lineRow(l, idx.get(l.id)!, true, g.type)) : []),
                                ];
                              })}
                            </>
                          );
                        })()}
                        <tr className="border-t-2 border-fog font-semibold max-md:flex max-md:flex-wrap max-md:items-center max-md:justify-between max-md:gap-x-3 max-md:border-t-0">
                          <td colSpan={6} className="px-2 py-1.5 max-md:flex-1 max-md:border-0 max-md:p-0 max-md:py-2">
                            <button type="button" className="text-btn !py-0 font-normal" onClick={() => setRowForm({ on: "line", section: s })}>{t["fin.cf.addRow"]}</button>
                            <span className="float-right max-md:hidden">{t["fin.cf.subtotal"]}</span>
                          </td>
                          <td className="px-2 text-right max-md:border-0 max-md:p-0 max-md:text-xs max-md:font-semibold">{fmt.money.format(y.p)}</td>
                          <td className="px-2 text-right max-md:hidden">{fmt.money.format(y.a)}</td>
                          <td className={`px-2 text-right max-md:hidden ${vTone(y.a - y.p, g.type)}`}>{tm(y.a - y.p)}</td>
                          <td className="max-md:hidden" />
                        </tr>
                      </tbody>
                    </table>
                  </ScrollX>
                </div>
              );
            })}
          </section>
        ))}

        {/* TAGIHAN UTANG di PALING BAWAH (otomatis dari jadwal yang tanggalnya jatuh di bulan ini) — BUKAN pengeluaran */}
        {debtDuesView()}
      </>
    );
  };
  /** WEALTH SYSTEM — format sheet pemilik. Posisi dihitung BERANTAI (wealthSeries): saldo akhir bulan lalu terbawa jadi saldo awal,
   *  lalu digeser transaksi Buku Kas yang memilih pos Dari/Ke (Mutasi). Mengetik saldo akhir = rekonsiliasi (saldo awal bulan ini
   *  disesuaikan, selisihnya tampil sebagai Penyesuaian). Aset dihitung pada nilai jual; kewajiban pada sisa. */
  /** judul utama halaman (H1) + bulan aktif di kanan + garis — dipakai Dasbor, Arus Kas, Kekayaan, Jurnal Umum */
  const pageHead = (title: DictKey, dated = true) => (
    <div className="mt-6 mb-6 flex flex-wrap items-baseline justify-between gap-3 border-b border-fog pb-4">
      <h1 className="font-display text-3xl font-semibold">{t[title]}</h1>
      {dated && <span className="text-sm capitalize text-umber">{fmt.monthYear.format(ymDate(month))}</span>}
    </div>
  );
  const wealthView = () => {
    const mine = posAt(month);
    const prev = posAt(prevMonth);
    const sum = (rows: Position[]) => rows.reduce((s, b) => s + b.amount, 0);
    const of = (rows: Position[], kind: "asset" | "liability") => rows.filter((b) => b.kind === kind);
    const A = sum(of(mine, "asset"));
    const Lb = sum(of(mine, "liability"));
    const nw = A - Lb;
    const pNw = sum(of(prev, "asset")) - sum(of(prev, "liability"));
    const inGroup = (g: BalanceGroup) => mine.filter((b) => b.group === g);
    const usable = inGroup("current").reduce((s, b) => s + usableOf(b), 0);
    const newId = () => crypto.randomUUID().slice(0, 12);
    /** ubah pos mulai bulan ini (baris perubahan bulan ini dibuat bila belum ada) */
    const patchPos = (p: Position, patch: Partial<BalanceItem>) => {
      const ex = balances.find((b) => b.pid === p.pid && b.ym === month);
      setBalances(ex ? balances.map((b) => (b === ex ? { ...b, ...patch } : b)) : [...balances, { id: newId(), pid: p.pid, ym: month, kind: p.kind, ...patch }]);
    };
    /** hapus pos: dibuat bulan ini → hilang seluruhnya; dibuat sebelumnya → ditutup mulai bulan ini (riwayat tetap) */
    const removePos = (p: Position) => {
      setBalances((balances) => {
      const born = balances.filter((b) => b.pid === p.pid).reduce((m, b) => (b.ym < m ? b.ym : m), month);
      const kept = balances.filter((b) => !(b.pid === p.pid && b.ym >= month));
      return born >= month ? kept : [...kept, { id: newId(), pid: p.pid, ym: month, kind: p.kind, removed: true }];
      });
    };
    const askRemovePos = async (p: Position) => {
      const name = [p.name, p.sub].filter(Boolean).join(" · ");
      // baris kosong yang baru ditambah langsung dihapus
      if ((name || p.amount) && !(await ask({ title: t["fin.cf.delTitle"], body: `${name ? name + "\n" : ""}${t["fin.w.delNote"]}`, yes: t["fin.cf.delYes"], danger: true }))) return;
      changeRows(() => removePos(p));
    };
    const posForm = () => {
      if (rowForm?.on !== "pos") return null;
      const b = mine.find((p) => p.pid === rowForm.id), g = rowForm.group;
      if (rowForm.id && !b) return null;
      const kind = (ASSET_GROUPS as readonly string[]).includes(g) ? "asset" : "liability";
      const rec = g === "receivable", trust = g === "trust", cash = isCashGroup(g) || rec;
      const money = (key: string, label: DictKey): RowField => ({ key, label: t[label], type: "money", half: true });
      const fields: RowField[] = [
        { key: "name", label: t[trust ? "fin.k.trustOwner" : kind === "liability" ? "fin.w.creditor" : "fin.cf.item"], type: "combo", combo: { options: names } },
        { key: "sub", label: t["fin.cf.sub"], type: "text", half: kind === "asset" },
        ...(kind === "liability"
          ? [money("total", trust ? "fin.t.received" : "fin.w.totalDebt"), money("paid", trust ? "fin.t.used" : "fin.w.paid")]
          : [
              { key: "category", label: t["fin.category"], type: "combo" as const, combo: { options: catList }, half: true },
              ...(cash
                ? [...(b?.fund ? [] : [money("amount", "fin.w.opening")]), rec ? { key: "due", label: t["fin.k.due"], type: "date" as const, half: true } : money("locked", "fin.w.locked")]
                : [money("purchase", "fin.w.purchase"), money("current", "fin.w.current"), money("amount", "fin.w.selling")]),
            ]),
      ];
      // angka tersimpan belum termasuk mutasi bulan ini, sedangkan tabel menampilkan hasil akhirnya
      const moved: Record<string, number> = !b ? {} : { total: b.totalFlow ?? 0, paid: b.paidFlow ?? 0, amount: cash ? 0 : b.flow };
      const shown: RowValues = { name: b?.name ?? "", sub: b?.sub ?? "", category: b?.category ?? "", due: b?.due ?? "", locked: b?.locked ?? 0, purchase: b?.purchase ?? 0, current: b?.current ?? 0, total: b?.total ?? 0, paid: b?.paid ?? 0, amount: (cash ? b?.opening : b?.amount) ?? 0 };
      return (
        <RowForm
          key={rowForm.id ?? g}
          title={rowTitle(t[G_LABEL[g]], b && (b.name || "—"))}
          fields={fields}
          init={Object.fromEntries(fields.map((f) => [f.key, shown[f.key]]))}
          onSave={(v) => {
            const patch = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "number" ? x - (moved[k] ?? 0) : x])) as Partial<BalanceItem>;
            setRowForm(null);
            const id = newId();
            changeRows(() => (b ? patchPos(b, patch) : setBalances([...balances, { id, pid: id, ym: month, kind, group: g, name: "", sub: "", category: "", ...(kind === "asset" ? { amount: 0 } : { total: 0, paid: 0 }), ...patch }])));
          }}
          onClose={() => setRowForm(null)}
          lang={lang} t={t} format={(n) => fmt.money.format(n)}
        />
      );
    };
    const cell = "w-full min-w-0 border-0 border-b border-fog bg-transparent px-1 py-0.5 focus:border-brass focus:outline-none";
    // angka di kolom isian dikelompokkan titik (Rp) supaya mudah dibaca; kosong = 0 (lihat MoneyInput)
    const moneyIn = (v: number | undefined, on: (n: number) => void, blankZero = false) => <MoneyInput className={cell + " text-right tabular-nums"} value={v} onChange={on} blankZero={blankZero} format={(n) => fmt.money.format(n)} />;
    const textIn = (v: string, on: (s: string) => void, list?: "w-names" | "w-cats") =>
      list ? <Combo options={list === "w-names" ? names : catList} className={cell} maxLength={80} value={v} onChange={on} /> : <input className={cell} maxLength={80} value={v} onChange={(e) => on(e.target.value)} />;
    const signed = (v: number) => (v === 0 ? "—" : (v > 0 ? "+" : "−") + fmt.money.format(Math.abs(v)));
    const th = "px-2 py-1.5";
    // jumlah golongan ada di baris Subtotal
    const groupHead = (g: BalanceGroup) => (
      <div className="mb-3">
        <h2 className="font-display text-lg font-semibold">{t[G_LABEL[g]]}</h2>
        <p className="text-xs text-umber">{t[G_DESC[g]]}</p>
      </div>
    );
    /** golongan tanpa pos: satu baris, bukan tabel kosong */
    const emptyGroup = (g: BalanceGroup) => (
      <div key={g} data-empty className="mt-8 flex items-center justify-between gap-6 border border-fog px-4 py-3 rounded-2xl [[data-empty]+&]:mt-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{t[G_LABEL[g]]}</h2>
          <p className="text-xs text-umber">{t[G_DESC[g]]}</p>
        </div>
        <button type="button" className="text-btn shrink-0" onClick={() => setRowForm({ on: "pos", group: g })}>{t["fin.cf.addRow"]}</button>
      </div>
    );
    // ── buku besar per pos: klik nama pos → baris penuh di bawahnya ──
    const prevPids = new Set(prev.map((p) => p.pid));
    const toggleLedger = (pid: string) => setLedgerOpen((s) => { const n = new Set(s); if (n.has(pid)) n.delete(pid); else n.add(pid); return n; });
    const posRow = (pid: string) => document.querySelector(`[data-pos="${pid}"]`)!;
    const nameCell = (b: Position, child: boolean, extra = "") => (
      <td data-share className={`px-1 ${child ? "pl-5" : ""} ${extra} ${rowOpen.has(b.pid) ? "max-md:text-lg max-md:font-bold" : ""}`}>
        <AccountName key={b.pid} value={b.name} open={ledgerOpen.has(b.pid)} onToggle={() => (isPhone() ? !rowOpen.has(b.pid) && toggleRow(b.pid, posRow(b.pid)) : unfoldRows(posRow(b.pid), () => toggleLedger(b.pid), "[data-ledger]"))} t={t} />
      </td>
    );
    const ymLabel = (m: string) => `${fmt.monthLong.format(ymDate(m))} ${m.slice(0, 4)}`;
    const ledgerBox = (b: Position, onClose: () => void, beforeEdit?: () => void) => (
      <AccountLedger
        ledger={accountLedger(b, !prevPids.has(b.pid), all, month)}
        pid={b.pid}
        name={b.name}
        liability={b.kind === "liability"}
        cashLike={isCashGroup(b.group)}
        monthLabel={ymLabel(month)}
        prevLabel={ymLabel(prevMonth)}
        money={(v) => fmt.money.format(v)}
        t={t}
        kindLabel={(x) => t[KIND_LABEL[kindOf(x, liabSet, trustSet, recvSet)]]}
        nameOf={(pid) => mine.find((p) => p.pid === pid)?.name || posById.get(pid)?.name || pidName.get(pid) || "—"}
        onOpenTx={(x) => { beforeEdit?.(); if (isPurchase(x)) openEdit(x); else editInForm(x); }}
        onClose={onClose}
      />
    );
    // HP: buku besar tampil di dalam kartu yang memenuhi layar
    const ledgerTr = (b: Position, nCols: number, child: boolean) => !ledgerOpen.has(b.pid) ? null : (
      <tr data-ledger data-child={child || undefined} className="bg-fog/10 max-md:hidden">
        <td colSpan={nCols} className="px-2 pb-4 pt-1 sm:pl-8">
          {ledgerBox(b, () => unfoldRows(posRow(b.pid), () => toggleLedger(b.pid), "[data-ledger]"))}
        </td>
      </tr>
    );
    /** baris pos dengan nama (Item) sama dikelompokkan: induk ▸/▾ + jumlah, anak = baris yang bisa diedit (tertutup bawaan) */
    const grouped = (
      rows: Position[], tbl: string, span: number, nCols: number,
      sums: (rs: Position[]) => ReactNode, row: (b: Position, n: number, child: boolean) => ReactNode, card = false,
    ) => {
      const gs = groupRows(rows, (b) => b.name ?? "");
      const idx = new Map(rows.map((b, i) => [b.pid, i + 1]));
      const gk = (k: string) => `${tbl}|${k}`;
      const multi = gs.filter((x) => !x.solo).map((x) => gk(x.key));
      return (
        <>
          {multi.length > 0 && (
            <tr className={card ? "max-md:block" : ""}><td colSpan={nCols} className={`px-2 py-1 text-right ${card ? "max-md:block max-md:border-0 max-md:p-0 max-md:pb-1" : ""}`}><GroupAllButtons keys={multi} openAll={grp.openAll} closeAll={grp.closeAll} openLabel={t["fin.grp.open"]} closeLabel={t["fin.grp.close"]} /></td></tr>
          )}
          {gs.map((gr) => {
            if (gr.solo) return gr.rows.map((b) => row(b, idx.get(b.pid)!, false));
            const open = grp.isOpen(gk(gr.key));
            const toggle = () => grp.toggle(gk(gr.key));
            // ▸/▾ di kolom No supaya nama induk sejajar dengan nama pos di baris lain
            return [
              <tr key={gk(gr.key)} className={`border-t border-fog bg-fog/20 align-top ${card ? "max-md:mb-1 max-md:flex max-md:items-center max-md:gap-x-3 max-md:border max-md:px-2 max-md:py-1.5" : ""}`}>
                <td className={`px-2 py-1 ${card ? "max-md:hidden" : ""}`}><GroupArrow open={open} onToggle={toggle} /></td>
                <td colSpan={span} className={`px-2 py-1 ${card ? "max-md:flex-1 max-md:border-0 max-md:px-1 max-md:py-1" : ""}`}><GroupToggle arrow={false} open={open} onToggle={toggle} label={gr.label} count={gr.rows.length} /></td>
                {sums(gr.rows)}
                {card && <td className="order-last hidden max-md:-ml-1.5 max-md:block max-md:border-0 max-md:p-0"><GroupArrow open={open} onToggle={toggle} /></td>}
              </tr>,
              ...(open ? gr.rows.map((b) => row(b, idx.get(b.pid)!, true)) : []),
            ];
          })}
        </>
      );
    };
    const assetTable = (g: AssetGroup) => {
      const rows = inGroup(g);
      if (!rows.length) return emptyGroup(g);
      const rec = g === "receivable"; // kolom kas, tetapi janji bayar & status menggantikan saldo minimum & yang bisa dipakai
      const cash = isCashGroup(g) || rec;
      const tot = (f: (b: Position) => number) => rows.reduce((s, b) => s + f(b), 0);
      return (
        <div key={g} className="mt-8">
          {groupHead(g)}
          <ScrollX>
            <table className="w-full text-sm tabular-nums max-md:block max-md:border-0 md:min-w-[60rem]">
              <thead className="max-md:hidden">
                <tr className="bg-fog/30 text-left text-xs">
                  <th className={`${th} w-8`}>{t["fin.cf.no"]}</th>
                  <th className={th}>{t["fin.cf.item"]}</th>
                  <th className={th}>{t["fin.cf.sub"]}</th>
                  <th className={th}>{t["fin.category"]}</th>
                  {cash ? (
                    <>
                      <th className={`${th} text-right`}>{t["fin.w.opening"]}</th>
                      <th className={`${th} text-right`}>{t["fin.w.flow"]}</th>
                      <th className={`${th} text-right`}>{t["fin.w.closing"]}</th>
                      <th className={`${th} text-right`}>{t[rec ? "fin.k.due" : "fin.w.locked"]}</th>
                      <th className={`${th} text-right`}>{t[rec ? "fin.w.status" : "fin.w.usableCol"]}</th>
                    </>
                  ) : (
                    <>
                      <th className={`${th} text-right`}>{t["fin.w.purchase"]}</th>
                      <th className={`${th} text-right`}>{t["fin.w.current"]}</th>
                      <th className={`${th} text-right`}>{t["fin.w.selling"]}</th>
                    </>
                  )}
                  <th className="w-6" />
                </tr>
              </thead>
              <tbody className="max-md:block">
                {grouped(rows, `wa:${g}`, 3, cash ? 10 : 8, (rs) => {
                  const s = (f: (b: Position) => number) => rs.reduce((x, b) => x + f(b), 0);
                  return cash ? (
                    <>
                      <td className="px-2 text-right font-bold max-md:hidden">{fmt.money.format(s((b) => b.opening))}</td>
                      <td className="px-2 text-right font-bold max-md:hidden">{signed(s((b) => b.flow))}</td>
                      <td className="px-2 text-right font-bold max-md:order-last max-md:border-0 max-md:p-0">{fmt.money.format(s((b) => b.amount))}</td>
                      <td className="px-2 text-right font-bold max-md:hidden">{!rec && fmt.money.format(s((b) => b.locked ?? 0))}</td>
                      <td className="px-2 text-right font-bold max-md:hidden">{!rec && fmt.money.format(s(usableOf))}</td>
                      <td className="max-md:hidden" />
                    </>
                  ) : (
                    <>
                      <td className="px-2 text-right font-bold max-md:hidden">{fmt.money.format(s((b) => b.purchase ?? 0))}</td>
                      <td className="px-2 text-right font-bold max-md:hidden">{fmt.money.format(s((b) => b.current ?? 0))}</td>
                      <td className="px-2 text-right font-bold max-md:border-0 max-md:p-0">{fmt.money.format(s((b) => b.amount))}</td>
                      <td className="max-md:hidden" />
                    </>
                  );
                }, (b, i, child) => { const mo = rowOpen.has(b.pid); const dm = mo ? "" : "max-md:hidden"; return (
                  <Fragment key={b.pid}>
                  <tr data-card data-pos={b.pid} data-child={child || undefined} className={`border-t border-fog align-middle max-md:relative max-md:mb-2 max-md:grid max-md:grid-cols-2 max-md:gap-x-3 max-md:gap-y-1 max-md:border max-md:px-2 max-md:py-1.5 ${mo ? FULL_CARD : ""}`}>
                    {mo && <td className="max-md:col-span-2 max-md:border-0 max-md:p-0 md:hidden"><CardHead title={t[G_LABEL[g]]} label={lang === "id" ? "Kembali" : "Back"} onClose={(el) => toggleRow(b.pid, el)} /></td>}
                    <td className="whitespace-nowrap px-2 py-1 text-umber max-md:hidden">{i}</td>
                    {nameCell(b, child, "max-md:border-0 max-md:p-0")}
                    <td data-share="end" className={`px-1 max-md:border-0 max-md:p-0 md:hidden ${mo ? "max-md:text-lg max-md:font-bold" : "max-md:self-center"}`}><button type="button" aria-expanded={mo} className="flex w-full items-center justify-end gap-1.5 tabular-nums" onClick={(e) => toggleRow(b.pid, e.currentTarget)}><span>{fmt.money.format(b.amount)}</span>{!mo && <Caret open={false} className="text-umber" />}</button></td>
                    <td data-label={t["fin.cf.sub"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{mo ? plain(b.sub) : textIn(b.sub, (s) => patchPos(b, { sub: s }))}</td>
                    <td data-label={t["fin.category"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{mo ? plain(b.category) : textIn(b.category, (s) => patchPos(b, { category: s }), "w-cats")}</td>
                    {cash ? (
                      <>
                        {/* Saldo awal & akhir DIKUNCI (✎ → ✓/Enter). Mengubah saldo = KOREKSI (mis. uang terselip yang lupa
                            tercatat), BUKAN pemasukan: tercatat sebagai Penyesuaian, tidak masuk Cash Flow / Neraca Saldo. */}
                        <td data-label={t["fin.w.opening"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>
                          {b.fund ? <span className="block px-1 py-0.5 text-right tabular-nums">{fmt.money.format(b.opening)}{b.adjust !== 0 && <span className="block text-xs text-umber">{t["fin.w.adjust"]} {signed(b.adjust)}</span>}</span> : <LockedMoney value={b.opening} onSave={(n) => patchPos(b, { amount: n })} label={t["fin.w.opening"]} money={(v) => fmt.money.format(v)} t={t}>
                            {b.adjust !== 0 && <span className="block text-xs text-umber" title={t["fin.w.adjustNote"]}>{t["fin.w.adjust"]} {signed(b.adjust)}</span>}
                          </LockedMoney>}
                        </td>
                        <td data-label={t["fin.w.flow"]} className={`px-2 py-1 text-right ${dm} max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${b.flow > 0 ? "text-olive" : b.flow < 0 ? "text-red-800" : "text-umber"}`}>{signed(b.flow)}</td>
                        <td data-label={t["fin.w.closing"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{b.fund ? <span className="block px-1 py-0.5 text-right tabular-nums" title={lang === "id" ? "Unit × NAB, diatur di Investasi" : "Units × NAV, managed in Investments"}>{fmt.money.format(b.amount)}</span> : <LockedMoney value={b.amount} onSave={(n) => patchPos(b, { amount: n - b.flow })} label={t["fin.w.closing"]} money={(v) => fmt.money.format(v)} t={t} />}</td>
                        <td data-label={t[rec ? "fin.k.due" : "fin.w.locked"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{rec && mo ? plain(dmyOf(b.due)) : rec ? <DateField aria-label={t["fin.k.due"]} className={`${cell} ${b.due ? "" : "text-umber"}`} value={b.due ?? ""} onChange={(e) => patchPos(b, { due: e.target.value })} /> : mo ? plain(fmt.money.format(b.locked ?? 0), true) : moneyIn(b.locked, (n) => patchPos(b, { locked: n }), true)}</td>
                        <td data-label={t[rec ? "fin.w.status" : "fin.w.usableCol"]} className={`px-2 py-1 text-right ${dm} max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{!rec ? fmt.money.format(usableOf(b)) : b.amount <= 0 ? (b.opening || b.flow ? t["fin.w.settled"] : "—") : b.due && b.due < todayIso ? <span className="text-red-800">{t["fin.k.dueLate"]}</span> : t["fin.w.ongoing"]}</td>
                      </>
                    ) : (
                      <>
                        <td data-label={t["fin.w.purchase"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{mo ? plain(fmt.money.format(b.purchase ?? 0), true) : moneyIn(b.purchase, (n) => patchPos(b, { purchase: n }), true)}</td>
                        <td data-label={t["fin.w.current"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{mo ? plain(fmt.money.format(b.current ?? 0), true) : moneyIn(b.current, (n) => patchPos(b, { current: n }), true)}</td>
                        <td data-label={t["fin.w.selling"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>
                          {mo ? plain(fmt.money.format(b.amount ?? 0), true) : moneyIn(b.amount, (n) => patchPos(b, { amount: n - b.flow }))}
                          {b.flow !== 0 && <span className="block text-right text-xs text-umber">{t["fin.w.flow"]} {signed(b.flow)}</span>}
                        </td>
                      </>
                    )}
                    <td className={`row-actions whitespace-nowrap px-1 py-1 text-right max-md:col-span-2 max-md:border-0 max-md:p-0 max-md:pt-2 ${mo ? "max-md:flex max-md:gap-2" : dm}`}><RowActions t={t} onEdit={() => setRowForm({ on: "pos", group: b.group, id: b.pid })} onDelete={() => void askRemovePos(b)} /></td>
                    {mo && <td className="max-md:col-span-2 max-md:border-0 max-md:p-0 md:hidden">{ledgerBox(b, () => toggleRow(b.pid, posRow(b.pid)), () => setRowOpen(new Set()))}</td>}
                  </tr>
                  {mo && <tr data-hold data-child={child || undefined} aria-hidden className="hidden max-md:mb-2 max-md:block"><td className="border-0 p-0" /></tr>}
                  {ledgerTr(b, cash ? 10 : 8, child)}
                  </Fragment>
                ); }, true)}
                <tr className="border-t-2 border-fog font-bold max-md:flex max-md:items-center max-md:justify-between max-md:border-t-0">
                  <td colSpan={4} className="px-2 py-1.5 max-md:border-0 max-md:p-0 max-md:py-2">
                    <button type="button" className="text-btn !py-0 font-normal" onClick={() => setRowForm({ on: "pos", group: g })}>{t["fin.cf.addRow"]}</button>
                    <span className="float-right max-md:hidden">{t["fin.cf.subtotal"]}</span>
                  </td>
                  {cash ? (
                    <>
                      <td className="px-2 text-right max-md:hidden">{fmt.money.format(tot((b) => b.opening))}</td>
                      <td className="px-2 text-right max-md:hidden">{signed(tot((b) => b.flow))}</td>
                      <td className="px-2 text-right max-md:border-0 max-md:p-0 max-md:text-xs max-md:font-semibold">{fmt.money.format(tot((b) => b.amount))}</td>
                      <td className="px-2 text-right max-md:hidden">{!rec && fmt.money.format(tot((b) => b.locked ?? 0))}</td>
                      <td className="px-2 text-right max-md:hidden">{!rec && fmt.money.format(tot(usableOf))}</td>
                    </>
                  ) : (
                    <>
                      <td className="px-2 text-right max-md:hidden">{fmt.money.format(tot((b) => b.purchase ?? 0))}</td>
                      <td className="px-2 text-right max-md:hidden">{fmt.money.format(tot((b) => b.current ?? 0))}</td>
                      <td className="px-2 text-right max-md:border-0 max-md:p-0 max-md:text-xs max-md:font-semibold">{fmt.money.format(tot((b) => b.amount))}</td>
                    </>
                  )}
                  <td className="max-md:hidden" />
                </tr>
              </tbody>
            </table>
          </ScrollX>
        </div>
      );
    };
    const txUpTo = all.filter((x) => x.date <= `${month}-31`);
    /** belanja & pinjaman berjadwal satu pos utang (isi pop-up Rincian cicilan) */
    const plannedOf = (pid: string) => txUpTo.filter((x) => isPlanned(x) && x.from === pid).sort((a, b) => a.date.localeCompare(b.date));
    const dayLabel = (iso: string) => `${Number(iso.slice(8, 10))} ${fmt.monthShort.format(ymDate(iso.slice(0, 7)))} ${iso.slice(0, 4)}`;
    // ── tab Kewajiban: proyeksi cicilan (lib/finance-debt.ts) dipakai grafik, kolom Progres & Lunas ──
    // dana titipan BUKAN utang: tidak ikut proyeksi cicilan, grafik, dan ringkasan utang (tabelnya tetap tampil)
    const liabRows = LIABILITY_GROUPS.filter((g) => g !== "trust").flatMap((g) => inGroup(g));
    const forecast = debtForecast({ positions: liabRows, txs: txUpTo, dues, fromYm: month });
    const lineOf = new Map(forecast.lines.map((l) => [l.pid, l]));
    const monthLabel = (m: string) => `${fmt.monthShort.format(ymDate(m))} ${m.slice(0, 4)}`;
    const posColor = (pid: string) => seriesColor(Math.max(0, liabRows.findIndex((b) => b.pid === pid)));
    /** Progres: batang terbayar ÷ total (warna pos sama dengan grafik) + persen; lunas → ✓ */
    const progressCell = (b: Position) => {
      if (b.total <= 0) return <span className="text-umber">—</span>;
      if (b.amount <= 0) return <span className="text-olive"><LineIcon name="check" /> {t["fin.w.settled"]}</span>;
      const o = owed(b);
      const r = Math.min(1, Math.max(0, o.paid / o.total));
      return (
        <span className="flex items-center gap-2" title={`${fmt.money.format(o.paid)} / ${fmt.money.format(o.total)}`}>
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-fog"><span className="block h-full" style={{ width: `${r * 100}%`, background: posColor(b.pid) }} /></span>
          <span className="w-9 text-right tabular-nums text-umber">{Math.round(r * 100)}%</span>
        </span>
      );
    };
    /** Lunas: bulan cicilan terakhir menurut jadwal (atau perkiraan dari cicilan bulanan lama, field installment — kolomnya tak lagi tampil); — bila jadwal belum menutup sisa */
    const payoffCell = (b: Position) => {
      if (b.amount <= 0) return <span className="text-umber">—</span>;
      const l = lineOf.get(b.pid);
      if (!l?.lastYm) return <span className="text-umber" title={t["fin.w.payoffNone"]}>—</span>;
      return <span className={l.estimated ? "italic text-umber" : ""} title={l.estimated ? t["fin.w.payoffEst"] : undefined}>{l.estimated ? "≈ " : ""}{monthLabel(l.lastYm)}</span>;
    };
    const txPrev = all.filter((x) => x.date <= `${shiftYm(month, -1)}-31`);
    /** angka pos utang TERMASUK bunga terjadwal = seluruh uang yang harus dibayar (saldo pos sendiri = pokok) */
    const owed = (b: Position) => {
      const interest = planInterest(b.pid, txUpTo), before = planInterest(b.pid, txPrev);
      const rest = interest.total - interest.paid;
      return { interest, total: b.total + interest.total, paid: b.paid + interest.paid, left: b.amount + rest, flow: b.flow + rest - (before.total - before.paid) };
    };
    /** Pop-up "Rincian cicilan" satu pos: tiap belanja/pinjaman + jadwalnya (Bayar · Ubah), tenggat manual (Ubah), yang lunas dilipat */
    const planSheet = () => {
      const b = liabRows.find((p) => p.pid === planView);
      if (!b) return null;
      const close = () => setPlanView("");
      const leave = () => { close(); setRowOpen(new Set()); }; // HP: kartu pos layar penuh ikut ditutup
      const line = (key: string, due: string, amount: number, paid: number) => {
        const done = paid >= amount, late = !done && due < todayIso;
        return (
          <li key={key} className="flex items-baseline justify-between gap-3 py-1 tabular-nums">
            <span className={late ? "text-red-800" : ""}>{dayLabel(due)}{(done || late || paid > 0) && <span className={`ml-2 text-xs ${done ? "text-olive" : late ? "" : "text-umber"}`}>{done ? t["fin.w.settled"] : late ? t["fin.w.late"] : t["fin.dd.partial"]}</span>}</span>
            <span className={done ? "text-umber" : "font-medium text-ink"}>{fmt.money.format(done ? amount : amount - paid)}</span>
          </li>
        );
      };
      const items = plannedOf(b.pid).map((x) => { const rows = planProgress(x, txUpTo) ?? []; return { x, rows, done: rows.length > 0 && rows.every((r) => r.paid >= r.amount) }; });
      const card = ({ x, rows, done }: (typeof items)[number]) => (
        <section key={x.id} className="border-t border-fog py-3 first:border-t-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="font-semibold text-ink">{x.note || (isPurchase(x) ? x.category : t["fin.k.borrow"])}</h4>
              <p className="text-xs">{[x.note ? (isPurchase(x) ? x.category : t["fin.k.borrow"]) : "", dayLabel(x.date), `${t["fin.w.settled"]} ${rows.filter((r) => r.paid >= r.amount).length} / ${rows.length}`].filter(Boolean).join(" · ")}</p>
            </div>
            <span className="flex shrink-0 gap-3">
              {!done && <button type="button" className="text-btn !py-0" onClick={() => { leave(); payInForm(b.pid, x.id); }}>{t["fin.dd.pay"]}</button>}
              <button type="button" className="text-btn !py-0" onClick={() => { leave(); if (isPurchase(x)) openEdit(x); else editInForm(x); }}>{t["fin.pp.edit"]}</button>
            </span>
          </div>
          <ul className="mt-1">{rows.map((r) => line(String(r.k), r.due, r.amount, r.paid))}</ul>
        </section>
      );
      const manual = dueStatus(dues.filter((d) => d.pid === b.pid), txUpTo, "9999-12", "").map((r) => ({ ...r, done: r.paid >= r.due.amount }));
      const open = items.filter((i) => !i.done), settled = items.filter((i) => i.done);
      const mOpen = manual.filter((r) => !r.done), mDone = manual.filter((r) => r.done);
      const nDone = settled.length + mDone.length;
      const manualEdit = <button type="button" className="text-btn !py-0" onClick={() => { leave(); openPayPlan(b); }}>{t["fin.pp.edit"]}</button>;
      return (
        <Sheet wide title={`${t["fin.w.planDetail"]} · ${posLabel(b)}`} onClose={close}>
          <p className="flex justify-between gap-3 border-b border-fog pb-2"><span>{t["fin.w.remaining"]}</span><strong className={`tabular-nums ${b.amount > 0 ? "text-red-800" : "text-olive"}`}>{b.amount > 0 ? fmt.money.format(owed(b).left) : t["fin.w.settled"]}</strong></p>
          {open.map(card)}
          {mOpen.length > 0 && (
            <section className="border-t border-fog py-3 first:border-t-0">
              <div className="flex items-start justify-between gap-3"><h4 className="font-semibold text-ink">{t["fin.w.manualDues"]}</h4>{manualEdit}</div>
              <ul className="mt-1">{mOpen.map((r) => line(r.due.id, r.due.due, r.due.amount, r.paid))}</ul>
            </section>
          )}
          {nDone > 0 && (
            <details className="border-t border-fog py-3" open={!open.length && !mOpen.length}>
              <summary className="cursor-pointer select-none text-ink">{t["fin.w.doneDues"].replace("{n}", String(nDone))}</summary>
              {settled.map(card)}
              {mDone.length > 0 && (
                <section className="py-3">
                  <div className="flex items-start justify-between gap-3"><h4 className="font-semibold text-ink">{t["fin.w.manualDues"]}</h4>{!mOpen.length && manualEdit}</div>
                  <ul className="mt-1">{mDone.map((r) => line(r.due.id, r.due.due, r.due.amount, r.paid))}</ul>
                </section>
              )}
            </details>
          )}
        </Sheet>
      );
    };
    const liabTable = (g: LiabilityGroup) => {
      const rows = inGroup(g);
      if (!rows.length) return emptyGroup(g);
      const tot = (f: (b: Position) => number) => rows.reduce((s, b) => s + f(b), 0);
      // Dana titipan: kolom Total/Terbayar/Sisa dibaca Diterima/Terpakai/Sisa titipan + ringkasan uang titipan vs uang pribadi
      const trust = g === "trust";
      const held = sum(rows);
      return (
        <div key={g} className="mt-8">
          {groupHead(g)}
          {trust && cashNow != null && <p className="mb-2 text-sm">{t["fin.t.summary"].replace("{x}", fmt.money.format(held)).replace("{y}", fmt.money.format(cashNow - held))}</p>}
          <ScrollX>
            <table className="w-full text-sm tabular-nums max-md:block max-md:border-0 md:min-w-[56rem]">
              <thead className="max-md:hidden">
                <tr className="bg-fog/30 text-left text-xs">
                  <th className={`${th} w-8`}>{t["fin.cf.no"]}</th>
                  <th className={`${th} min-w-[8rem]`}>{t[trust ? "fin.k.trustOwner" : "fin.w.creditor"]}</th>
                  <th className={`${th} min-w-[6rem]`}>{t["fin.cf.sub"]}</th>
                  <th className={`${th} text-right`}>{t[trust ? "fin.t.received" : "fin.w.totalDebt"]}</th>
                  <th className={`${th} text-right`}>{t[trust ? "fin.t.used" : "fin.w.paid"]}</th>
                  <th className={`${th} text-right`}>{t["fin.w.flow"]}</th>
                  <th className={`${th} text-right`}>{t[trust ? "fin.t.left" : "fin.w.remaining"]}</th>
                  <th className={`${th} min-w-[7rem]`}>{t["fin.w.prog"]}</th>
                  <th className={th}>{trust ? "" : t["fin.w.payoff"]}</th>
                  <th className={`${th} min-w-[9rem]`}>{trust ? "" : t["fin.w.planDetail"]}</th>
                  <th className="w-6" />
                </tr>
              </thead>
              <tbody className="max-md:block">
                {grouped(rows, `wl:${g}`, 2, 11, (rs) => {
                  const s = (f: (b: Position) => number) => rs.reduce((x, b) => x + f(b), 0);
                  const rem = s((b) => owed(b).left);
                  return (
                    <>
                      <td className="px-2 text-right font-bold max-md:hidden">{fmt.money.format(s((b) => owed(b).total))}</td>
                      <td className="px-2 text-right font-bold max-md:hidden">{fmt.money.format(s((b) => owed(b).paid))}</td>
                      <td className="px-2 text-right font-bold max-md:hidden">{signed(s((b) => owed(b).flow))}</td>
                      <td className="px-2 text-right font-bold text-red-800 max-md:order-last max-md:border-0 max-md:p-0">{fmt.money.format(rem)}</td>
                      <td colSpan={4} className="max-md:hidden" />
                    </>
                  );
                }, (b, i, child) => { const o = owed(b); const mo = rowOpen.has(b.pid); const dm = mo ? "" : "max-md:hidden"; return (
                  <Fragment key={b.pid}>
                  <tr data-card data-pos={b.pid} data-child={child || undefined} className={`border-t border-fog align-middle max-md:mb-2 max-md:grid max-md:grid-cols-2 max-md:gap-x-3 max-md:gap-y-1 max-md:border max-md:px-2 max-md:py-1.5 ${mo ? FULL_CARD : ""}`}>
                    {mo && <td className="max-md:col-span-2 max-md:border-0 max-md:p-0 md:hidden"><CardHead title={t[G_LABEL[g]]} label={lang === "id" ? "Kembali" : "Back"} onClose={(el) => toggleRow(b.pid, el)} /></td>}
                    <td className="whitespace-nowrap px-2 py-1 text-umber max-md:hidden">{i}</td>
                    {nameCell(b, child, "max-md:border-0 max-md:p-0")}
                    <td data-share="end" className={`px-1 max-md:border-0 max-md:p-0 md:hidden ${mo ? "max-md:text-lg max-md:font-bold" : "max-md:self-center"}`}><button type="button" aria-expanded={mo} className="flex w-full items-center justify-end gap-1.5 tabular-nums data-[owe]:text-red-800" data-owe={o.left > 0 || undefined} onClick={(e) => toggleRow(b.pid, e.currentTarget)}><span>{fmt.money.format(o.left)}</span>{!mo && <Caret open={false} className="text-umber" />}</button></td>
                    <td data-label={t["fin.cf.sub"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{mo ? plain(b.sub) : textIn(b.sub, (s) => patchPos(b, { sub: s }))}</td>
                    <td data-label={t[trust ? "fin.t.received" : "fin.w.totalDebt"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{mo ? plain(fmt.money.format(o.total), true) : moneyIn(o.total, (n) => patchPos(b, { total: Math.max(0, n - o.interest.total - b.totalFlow) }))}</td>
                    <td data-label={t[trust ? "fin.t.used" : "fin.w.paid"]} className={`px-1 max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{mo ? plain(fmt.money.format(o.paid), true) : moneyIn(o.paid, (n) => patchPos(b, { paid: Math.max(0, n - o.interest.paid - b.paidFlow) }))}</td>
                    <td data-label={t["fin.w.flow"]} className={`px-2 py-1 text-right max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm} ${o.flow < 0 ? "text-olive" : o.flow > 0 ? "text-red-800" : "text-umber"}`}>
                      {signed(o.flow)}
                      {b.adjust !== 0 && <span className="block text-xs text-umber" title={t["fin.w.adjustNote"]}>{t["fin.w.adjust"]} {signed(b.adjust)}</span>}
                    </td>
                    <td data-label={t["fin.w.remaining"]} className={`px-2 py-1 text-right font-semibold ${o.left > 0 ? "text-red-800" : "text-umber"} max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{fmt.money.format(o.left)}{o.left > b.amount && <span className="block whitespace-nowrap text-xs font-normal text-umber">{t["fin.w.inclInterest"].replace("{x}", fmt.money.format(o.left - b.amount))}</span>}</td>
                    <td data-label={t["fin.w.prog"]} className={`px-2 py-1 text-xs max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] max-md:col-span-1 ${dm}`}>{progressCell(b)}</td>
                    <td data-label={t["fin.w.payoff"]} className={`px-2 py-1 text-xs whitespace-nowrap max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] ${dm}`}>{trust ? "" : payoffCell(b)}</td>
                    <td data-label={t["fin.w.planDetail"]} className={`px-2 py-1 text-xs leading-snug text-umber max-md:flex max-md:min-w-0 max-md:flex-col max-md:border-0 max-md:p-0 max-md:text-xs max-md:before:self-start max-md:before:text-xs max-md:before:text-umber max-md:before:content-[attr(data-label)] max-md:col-span-2 ${dm}`}>
                      {!trust && (() => {
                        const has = plannedOf(b.pid).length > 0 || dues.some((d) => d.pid === b.pid);
                        if (!has && b.amount <= 0) return "—";
                        const next = lineOf.get(b.pid)?.nextDue;
                        const late = has && !!next && next < todayIso;
                        return (
                          <button type="button" className={`text-btn !py-0 text-left text-xs ${late ? "!text-red-800" : ""}`} title={next ? `${t["fin.w.nextDue"]}: ${dayLabel(next)}${late ? ` (${t["fin.w.late"]})` : ""}` : undefined} onClick={() => (has ? setPlanView(b.pid) : openPayPlan(b))}>
                            {t[has ? "fin.w.planView" : "fin.pp.btn"]}
                          </button>
                        );
                      })()}
                    </td>
                    <td className={`row-actions whitespace-nowrap px-1 py-1 text-right max-md:col-span-2 max-md:border-0 max-md:p-0 max-md:pt-2 ${mo ? "max-md:flex max-md:gap-2" : dm}`}><RowActions t={t} onEdit={() => setRowForm({ on: "pos", group: b.group, id: b.pid })} onDelete={() => void askRemovePos(b)} /></td>
                    {mo && <td className="max-md:col-span-2 max-md:border-0 max-md:p-0 md:hidden">{ledgerBox(b, () => toggleRow(b.pid, posRow(b.pid)), () => setRowOpen(new Set()))}</td>}
                  </tr>
                  {mo && <tr data-hold data-child={child || undefined} aria-hidden className="hidden max-md:mb-2 max-md:block"><td className="border-0 p-0" /></tr>}
                  {ledgerTr(b, 11, child)}
                  </Fragment>
                ); }, true)}
                <tr className="border-t-2 border-fog font-bold max-md:flex max-md:items-center max-md:justify-between max-md:border-t-0">
                  <td colSpan={3} className="px-2 py-1.5 max-md:border-0 max-md:p-0 max-md:py-2">
                    <button type="button" className="text-btn !py-0 font-normal" onClick={() => setRowForm({ on: "pos", group: g })}>{t["fin.cf.addRow"]}</button>
                    <span className="float-right max-md:hidden">{t["fin.cf.subtotal"]}</span>
                  </td>
                  <td className="px-2 text-right max-md:hidden">{fmt.money.format(tot((b) => owed(b).total))}</td>
                  <td className="px-2 text-right max-md:hidden">{fmt.money.format(tot((b) => owed(b).paid))}</td>
                  <td className="px-2 text-right max-md:hidden">{signed(tot((b) => owed(b).flow))}</td>
                  <td className="px-2 text-right text-red-800 max-md:border-0 max-md:p-0 max-md:text-xs max-md:font-semibold">{fmt.money.format(tot((b) => owed(b).left))}</td>
                  <td colSpan={4} className="max-md:hidden" />
                </tr>
              </tbody>
            </table>
          </ScrollX>
          {rows.some((b) => owed(b).left > b.amount) && <p className="mt-2 text-xs text-umber">{t["fin.w.interestNote"]}</p>}
        </div>
      );
    };
    const mix = ASSET_GROUPS.map((g, i) => ({ g, v: sum(inGroup(g)), color: seriesColor(i) })).filter((x) => x.v > 0);
    const names = [...new Set(balances.map((b) => b.name).filter((n): n is string => !!n))];
    const catList = [...new Set(balances.map((b) => b.category).filter((c): c is string => !!c))];
        // ── tab Kekayaan Bersih: tren 12 bulan (bulan tanpa data = kosong), perubahan bulan ini, rata-rata pengeluaran 3 bulan sebelumnya ──
    const trend = Array.from({ length: 12 }, (_, i) => shiftYm(month, i - 11))
      .map((m) => { const ps = posAt(m); return ps.length ? { m, a: sum(of(ps, "asset")), l: sum(of(ps, "liability")) } : { m, a: null, l: null }; });
    // ── pertumbuhan per tahun: 10 tahun terakhir s.d. tahun bulan terpilih; posisi akhir Desember (tahun itu = bulan terpilih); tanpa data = kosong ──
    const yearly = Array.from({ length: 10 }, (_, i) => Number(month.slice(0, 4)) - 9 + i).map((y) => {
      const cur = String(y) === month.slice(0, 4);
      const m = cur ? month : `${y}-12`;
      const ps = posAt(m);
      return { y: String(y), m, a: ps.length ? sum(of(ps, "asset")) : null, l: ps.length ? sum(of(ps, "liability")) : null, partial: cur && !month.endsWith("-12") };
    });
    const expMonths = [1, 2, 3].map((k) => monthTotal(all, shiftYm(month, -k), "out")).filter((v) => v > 0);
    const avgExpense = expMonths.length
      ? { value: expMonths.reduce((s, v) => s + v, 0) / expMonths.length, months: expMonths.length }
      : { value: monthTotal(all, month, "out"), months: 1 };
    return (
      <>
        {posForm()}
        {planSheet()}
        {mine.length === 0 && <p className="mb-4 text-center text-umber">{t["fin.noBalances"]}</p>}
        {/* neraca: Aset − Kewajiban = Kekayaan bersih (garis ganda di atas jumlah akhir, seperti di buku kas) · rasio utang · kas dapat dipakai */}
        <div className="@container border border-fog bg-chrome rounded-2xl" data-shot="w-cards">
          <div className="grid divide-fog @max-3xl:divide-y @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @3xl:divide-x">
            <dl className="p-4 text-sm tabular-nums">
              <div className="flex items-baseline justify-between gap-4 py-1"><dt className="text-umber">{t["fin.assets"]}</dt><dd className="text-base font-medium"><Roll>{fmt.money.format(A)}</Roll></dd></div>
              <div className="flex items-baseline justify-between gap-4 py-1"><dt className="text-umber">{t["fin.liabilities"]}</dt><dd className={`text-base font-medium ${Lb > 0 ? "text-red-800" : ""}`}>{Lb > 0 ? "−" : ""}<Roll>{fmt.money.format(Lb)}</Roll></dd></div>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 border-t-[3px] border-double border-umber pt-3">
                <dt className="font-semibold">{t["fin.netWorth"]}</dt>
                <dd className={`font-display text-3xl font-bold max-md:text-2xl ${nw < 0 ? "text-red-800" : ""}`}><Roll>{fmt.money.format(nw)}</Roll></dd>
                <dd className="w-full text-right text-xs text-umber">{t["fin.vsPrev"].replace("{d}", (nw - pNw >= 0 ? "+" : "−") + fmt.money.format(Math.abs(nw - pNw)))}</dd>
              </div>
            </dl>
            <dl className="grid divide-y divide-fog">
              {([["fin.w.usable", fmt.money.format(usable), "fin.w.usableNote"], ["fin.debtRatio", A > 0 ? fmt.pct.format(Lb / A).replace("+", "") : "—", "fin.debtRatioNote"]] as [DictKey, string, DictKey][]).map(([k, v, note]) => (
                <div key={k} className="content-center p-4">
                  <dt className="text-xs text-umber">{t[k]}</dt>
                  <dd className="text-lg font-medium tabular-nums"><Roll>{v}</Roll></dd>
                  <dd className="text-xs text-umber">{t[note]}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <Notes><p>{t["fin.w.note"]}</p><p>{t["fin.w.carryNote"]}</p></Notes>

        {/* tiga bagian: Aset | Kewajiban | Ekuitas */}
        <div role="tablist" aria-label={t["fin.w.parts"]} className="mt-6 flex gap-6 border-b border-fog">
          {WEALTH_PARTS.map((id) => {
            const on = wealthPart === id;
            return (
              <button key={id} type="button" role="tab" aria-selected={on} onClick={() => setWealthPart(id)} className={`relative -mb-px pb-3 pt-2 text-base ${on ? "font-semibold text-ink" : "text-umber hover:text-ink"}`}>
                {on && <TabMark group="wealth" line />}
                {t[PART_LABEL[id]]}
              </button>
            );
          })}
        </div>

        <SlidePanel at={WEALTH_PARTS.indexOf(wealthPart)}>
        {wealthPart === "networth" ? (
          <section role="tabpanel" className="mt-6">
            <NetWorthView
              t={t}
              money={(n) => fmt.money.format(n)}
              pct={(r) => fmt.pct.format(r).replace("+", "")}
              monthLabel={monthLabel}
              monthShort={(m) => fmt.monthShort.format(ymDate(m))}
              trend={trend}
              yearly={yearly}
              change={netWorthChange(prev, mine, all, month)}
              month={month}
              assets={A}
              liabilities={Lb}
              usable={usable}
              liquid={sum(inGroup("current")) + sum(inGroup("investment"))}
              avgExpense={avgExpense}
            />
          </section>
        ) : wealthPart === "assets" ? (
          <section role="tabpanel" className="mt-6">
            {mix.length > 0 && (
              <AssetMix
                title={t["fin.w.mix"]}
                note={t["fin.w.mixNote"]}
                items={mix.map((x) => ({ key: x.g, label: t[G_LABEL[x.g]], value: x.v, color: x.color, items: inGroup(x.g).map((b) => ({ key: b.pid, label: posLabel(b), value: sum([b]) })).sort((p, q) => q.value - p.value) }))}
                total={A}
                money={(n) => fmt.money.format(n)}
                pct={(n) => fmt.pct.format(n).replace("+", "")}
                posLabel={(n) => (lang === "id" ? `${n} pos` : `${n} holding${n === 1 ? "" : "s"}`)}
                totalLabel={lang === "id" ? "Total aset" : "Total assets"}
              />
            )}
            {ASSET_GROUPS.map(assetTable)}
          </section>
        ) : (
          <section role="tabpanel" className="mt-6">
            <DebtOverview
              t={t}
              forecast={forecast}
              order={liabRows.map((b) => b.pid)}
              nameOf={(pid) => posLabel(liabRows.find((b) => b.pid === pid) ?? {})}
              groupOf={(pid) => (liabRows.find((b) => b.pid === pid)?.group === "paylater" ? "paylater" : "debt")}
              money={(n) => fmt.money.format(n)}
              monthLabel={monthLabel}
              monthShort={(m) => fmt.monthShort.format(ymDate(m))}
              bills={monthDebtBills(txUpTo, dues, month)}
              paid={liabRows.reduce((s, b) => s + b.paid, 0)}
              total={liabRows.reduce((s, b) => s + b.total, 0)}
              cost={debtCostYear(txUpTo, month)}
              year={month.slice(0, 4)}
            />
            {LIABILITY_GROUPS.map(liabTable)}
          </section>
        )}
        </SlidePanel>
      </>
    );
  };

  /** JURNAL TRANSAKSI — FORMAT PEMILIK: ringkasan In · Out · Variance, lalu tabel (Tanggal … Waktu catat) untuk bulan terpilih.
   *  Data masuk dari tab Ledger (form catat). */
  const journalView = () => {
    const unclassified = all.filter((x) => isPurchase(x) && x.credit!.cls === "unclassified");
    // filter "Belum diklasifikasikan" = SEMUA bulan (supaya tidak ada yang terlewat)
    // terbaru di atas: tanggal, lalu waktu catat (Timestamp), menurun
    const rows = [...(jrUnclassified ? unclassified : inMonth)].sort((a, b) => b.date.localeCompare(a.date) || (b.ts ?? "").localeCompare(a.ts ?? "") || b.id.localeCompare(a.id));
    const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
    const stamp = stampWib;
    const cols: DictKey[] = ["fin.date", "fin.qty", "fin.amountRow", "fin.category", "fin.otherNote", "fin.type", "fin.j.timestamp"];
    return (
      <>
        {/* kepala: judul + bulan · filter belum diklasifikasikan · bersih bulan ini (pemasukan/pengeluaran ada di kartu atas) */}
        <div data-shot="journal">
        <h2 className="mb-3 font-display text-lg font-semibold">{t["fin.tab.journal"]}</h2>
        <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={onlyUnclassified} onChange={(e) => {
              const box = e.currentTarget, stay = new Set((box.checked ? unclassified : inMonth).map((x) => x.id));
              setOnlyUnclassified(box.checked);
              swapRows([...document.querySelectorAll<HTMLElement>("main [data-tx]")].filter((r) => !stay.has(r.dataset.tx!)), () => setJrUnclassified(box.checked));
            }} />
            {t["fin.j.unclassified"]} ({unclassified.length})
          </label>
          <span className="ml-auto text-sm tabular-nums text-umber">
            {t["fin.net"]}: <b className={inc - out < 0 ? "text-red-800" : "text-olive"}>{fmt.money.format(inc - out)}</b>
          </span>
        </div>
        </div>
        {/* HP: daftar kartu ringkas (ikon bulat · judul · tanggal/pos · jumlah); desktop: tabel lengkap di bawah */}
        <div className="md:hidden">
          {rows.length === 0 && <p data-tx="" className="py-6 text-center text-sm text-umber/70">{t["fin.noTx"]}</p>}
          <ul className="space-y-2">
            {(jrAll ? rows : rows.slice(0, 5)).map((x) => {
              const kind = kindOf(x, liabSet, trustSet, recvSet);
              const tab = TAB_OF[kind];
              const tone = tab === "in" ? "text-olive" : tab === "transfer" ? "text-link" : "text-red-800";
              const sign = x.type === "in" ? "+" : x.type === "out" ? "−" : "";
              const open = jrOpen === x.id;
              const sub = [dmy(x.date), x.account || t[KIND_LABEL[kind]]].filter(Boolean).join(" · ");
              return (
                <Fragment key={x.id}>
                <li data-card data-tx={x.id} className={`rounded-2xl border border-fog bg-chrome ${open ? FULL_CARD : ""}`}>
                  {open && <CardHead title={t[KIND_LABEL[kind]]} label={lang === "id" ? "Kembali" : "Back"} onClose={(el) => toggleCard(el, true, () => setJrOpen(null))} />}
                  <button data-share type="button" aria-expanded={open} onClick={(e) => toggleCard(e.currentTarget, open, () => setJrOpen(open ? null : x.id))} className={`flex w-full items-center gap-3 py-2.5 text-left ${open ? "" : "px-3"}`}>
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-chrome-2 ${tone}`}><TxTabIcon tab={tab} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-medium">{x.category || x.note || t[KIND_LABEL[kind]]}</span>
                      <span className="block truncate text-xs text-umber">{sub}</span>
                    </span>
                    <span className={`shrink-0 text-right text-base font-bold tabular-nums ${x.type === "in" ? "text-olive" : x.type === "out" ? "text-red-800" : "text-ink"}`}>{sign}{fmt.money.format(x.amount)}</span>
                  </button>
                  {open && (
                    <div className="mt-2 space-y-2 border-t border-fog py-4 text-sm text-umber">
                      {x.note && x.category && <p><span className="text-ink">{x.note}</span></p>}
                      <p>{t[KIND_LABEL[kind]]}{x.platform ? ` · ${x.platform}` : ""}{(x.qty ?? 1) !== 1 ? ` · ×${x.qty}` : ""}</p>
                      {debtDetail(x) && <p>{debtDetail(x)}</p>}
                      <p>{stamp(x.ts)}</p>
                      <div className="flex items-center gap-4 pt-1.5 text-sm">
                        <button type="button" className="text-btn !py-0" onClick={() => { setJrOpen(null); if (isPurchase(x)) openEdit(x); else editInForm(x); }}>{t["fin.j.edit"]}</button>
                        <button type="button" className="text-btn text-btn-danger !py-0" onClick={() => { if (x.id === form.editing) cancelEdit(); deleteTx(x); setJrOpen(null); }}>{t["fin.delete"]}</button>
                        {invoiceHref(x.invoice) && <a href={invoiceHref(x.invoice)!} target="_blank" rel="noreferrer" className="ml-auto text-brass underline">{t["fin.inv.open"]}</a>}
                      </div>
                    </div>
                  )}
                </li>
                {open && <li data-hold aria-hidden />}
                </Fragment>
              );
            })}
          </ul>
          {rows.length > 5 && (
            <button type="button" onClick={() => setJrAll(!jrAll)} className="mx-auto mt-3 block rounded-full border border-fog bg-chrome px-5 py-2 text-sm font-medium">
              {jrAll ? (lang === "id" ? "Lihat lebih sedikit" : "Show less") : `${lang === "id" ? "Lihat selengkapnya" : "See all"} (${rows.length})`}
            </button>
          )}
        </div>
        <ScrollX className="hidden md:block">
          <table className="w-full min-w-[48rem] text-sm tabular-nums">
            <thead>
              <tr className="bg-fog/30 text-left">
                {cols.map((k) => (
                  <th key={k} className="whitespace-nowrap px-2 py-1.5 text-xs">{t[k]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.id} data-tx={x.id} className="border-t border-fog align-top">
                  <td className="whitespace-nowrap px-2 py-1.5">{dmy(x.date)}</td>
                  <td className="px-2 py-1.5 text-right">{x.qty ?? 1}</td>
                  <td className={`whitespace-nowrap px-2 py-1.5 text-right font-medium ${x.type === "in" ? "text-olive" : x.type === "out" ? "text-red-800" : "text-umber"}`}>{fmt.money.format(x.amount)}</td>
                  <td className="px-2 py-1.5">{x.category || "—"}</td>
                  <td className="px-2 py-1.5 text-umber">
                    {x.note || "—"}
                    {invoiceHref(x.invoice) && <a href={invoiceHref(x.invoice)!} target="_blank" rel="noreferrer" className="ml-1.5 no-underline hover:opacity-70" title={`${t["fin.inv.open"]}${isInvoiceFile(x.invoice) ? "" : ` · ${x.invoice}`}`} aria-label={t["fin.inv.open"]}><LineIcon name="clip" /></a>}
                  </td>
                  <td className="px-2 py-1.5">
                    {/* Ubah & × menempel di kanan sel supaya sejajar di semua baris */}
                    <div className="flex items-baseline gap-2">
                      <span className="whitespace-nowrap">{t[KIND_LABEL[kindOf(x, liabSet, trustSet, recvSet)]]}</span>
                      <span className="ml-auto flex shrink-0 items-baseline gap-2">
                        <button type="button" className="text-btn !py-0" onClick={() => (isPurchase(x) ? openEdit(x) : editInForm(x))}>{t["fin.j.edit"]}</button>
                        <button type="button" aria-label={t["fin.delete"]} title={t["fin.delete"]} className="-my-1 grid h-7 w-7 place-items-center self-center rounded text-base leading-none text-umber hover:bg-hover hover:text-red-800" onClick={() => { if (x.id === form.editing) cancelEdit(); deleteTx(x); }}>×</button>
                      </span>
                    </div>
                    {debtDetail(x) && <span className="block text-xs text-umber">{debtDetail(x)}</span>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-umber">{stamp(x.ts)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr data-tx=""><td colSpan={7} className="px-2 py-6 text-center text-umber/70">{t["fin.noTx"]}</td></tr>
              )}
            </tbody>
          </table>
        </ScrollX>
      </>
    );
  };
  /** TUJUAN KEUANGAN — selalu memakai posisi BULAN BERJALAN (bukan bulan yang dibuka): kas bebas = kas dapat dipakai di
   *  Aset Lancar − tagihan − sisa anggaran Pengeluaran bulan ini (hitungan sama dengan Sisa Aman, tanpa Investasi). */
  /** kas untuk Tujuan Keuangan (bulan berjalan): kas dapat dipakai, tagihan & sisa anggaran, investasi — dipakai tab Tujuan & ekspor */
  const goalCash = (today: string) => {
    const pos = posAt(thisMonth);
    const lines = budgetAt(budget, thisMonth).lines;
    const { actual } = allocateActuals(lines, cfBudgetTxs(all), thisMonth, spelling);
    const o = monthOutlook({ ym: thisMonth, today, txs: all, dues, lines, actual, positions: pos, aside: setAside(budget, all, thisMonth, pos, spelling) });
    const usableIn = (g: AssetGroup) => pos.filter((p) => p.kind === "asset" && p.group === g).reduce((s, p) => s + usableOf(p), 0);
    // uang titipan (mis. uang sekolah) bukan tabungan Anda: dikurangkan dari kas bebas Tujuan
    return { usable: usableIn("current") - o.trustHeld, bills: o.billsLeft, budget: goalsInv ? o.budgetLeft : o.budgetLeftCurrent, inv: usableIn("investment") };
  };
  /** pos yang bisa dipilih sebagai sumber dana tujuan: semua golongan aset bulan berjalan (kas = saldo di atas saldo minimum) */
  const goalFunds = (cashMax: number): GoalFunds => ({
    cashMax,
    list: posAt(thisMonth).filter((p) => p.kind === "asset")
      .map((p) => ({ pid: p.pid, name: posLabel(p) || "—", group: p.group as AssetGroup, amount: usableOf(p), cash: p.group === "current", kas: p.group === "current" || goalsInv })),
  });
  const goalsView = () => {
    if (!todayIso) return null;
    return (
      <GoalsView
        t={t}
        money={(n) => fmt.money.format(n)}
        monthLabel={(m) => `${fmt.monthShort.format(ymDate(m))} ${m.slice(0, 4)}`}
        asOf={new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${todayIso}T00:00:00Z`))}
        thisMonth={thisMonth}
        todayIso={todayIso}
        goals={goals}
        onChange={setGoals}
        cash={goalCash(todayIso)}
        funds={goalFunds(goalCash(todayIso).usable)}
        surplus={avgSurplus(all, thisMonth)}
        useInv={goalsInv}
        onUseInv={setGoalsInv}
      />
    );
  };
  /** KAMUS EJAAN — ejaan baku untuk Item, Sub-item, Kategori & nama pos (lihat makeSpeller di finance.ts). Tulisan yang dianggap
   *  sama (beda huruf besar/kecil, spasi, tanda hubung, atau alias) otomatis dibakukan saat diketik dan dicocokkan sebagai satu. */
  const dictionaryView = () => {
    const uses = spellingUses(budget, all, balances);
    const known = new Set<string>();
    for (const e of spelling) {
      known.add(looseKey(e.word));
      for (const a of e.aliases) known.add(looseKey(a));
    }
    // pemakaian per entri kamus
    const usedBy = new Map<string, { field: SpellField; count: number }[]>();
    for (const u of uses) {
      const k = speller.key(u.text);
      const e = spelling.find((x) => looseKey(x.word) === k);
      if (!e) continue;
      const list = usedBy.get(e.id) ?? [];
      const f = list.find((x) => x.field === u.field);
      if (f) f.count += u.count;
      else list.push({ field: u.field, count: u.count });
      usedBy.set(e.id, list);
    }
    // tulisan terdaftar tetapi ejaannya belum baku
    const toFix = uses.filter((u) => known.has(looseKey(u.text)) && speller.canon(u.text) !== u.text);
    // tulisan belum terdaftar, dikelompokkan per kunci (lebih dari satu ejaan = "ejaan berbeda-beda", tampil paling atas)
    const fresh = new Map<string, SpellUse[]>();
    for (const u of uses) {
      const k = looseKey(u.text);
      if (!k || known.has(k)) continue;
      fresh.set(k, [...(fresh.get(k) ?? []), u]);
    }
    const mixed = (g: SpellUse[]) => Number(new Set(g.map((u) => u.text)).size > 1);
    const freshList = [...fresh.values()].sort((a, b) => mixed(b) - mixed(a) || a[0].text.localeCompare(b[0].text, "id"));
    const splitAliases = (s: string) => [...new Set(s.split(",").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean))];
    const clash = (word: string, aliases: string[], selfId?: string) => {
      const keys = [word, ...aliases].map(looseKey);
      return spelling.find((e) => e.id !== selfId && [e.word, ...e.aliases].some((w) => keys.includes(looseKey(w))));
    };
    const dupMsg = (at: "form" | "list", word: string) => setDictMsg({ at, bad: true, text: t["fin.d.dup"].replace("{w}", word) });
    const addEntry = (word: string, aliases: string[], note = "") => {
      const w = word.replace(/\s+/g, " ").trim();
      if (!w) return false;
      const al = aliases.filter((a) => a !== w);
      const c = clash(w, al);
      if (c) {
        dupMsg("form", c.word);
        return false;
      }
      changeRows(() => setSpelling([...spelling, { id: crypto.randomUUID().slice(0, 12), word: w, aliases: al, ...(note.trim() ? { note: note.trim() } : {}) }]));
      setDictMsg(null);
      return true;
    };
    const setEntry = (id: string, patch: Partial<SpellEntry>) => setSpelling(spelling.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    const fixAll = () => {
      const r = applySpelling(spelling, { budget, txs: all, balances });
      setBudget(r.budget);
      setTxs(r.txs);
      setBalances(r.balances);
      setDictMsg({ at: "list", bad: false, text: t["fin.d.fixDone"].replace("{n}", String(r.changed)) });
    };
    const q = looseKey(dictForm.q);
    // kelompok tiap entri (kata baku + variannya)
    const groupsOf = (e: SpellEntry) => new Set([e.word, ...e.aliases].flatMap((w) => [...groups.of(w)]));
    const inTab = (e: SpellEntry, tab: DictTab) => tab === "all" || (tab === "unused" ? groupsOf(e).size === 0 : groupsOf(e).has(tab));
    const removeEntry = (e: SpellEntry) => {
      changeRows(() => setSpelling(spelling.filter((x) => x.id !== e.id)));
      setDictDeleted([...dictDeleted, e]);
      setDictMsg(null);
    };
    const undoRemove = () => {
      const e = dictDeleted.at(-1);
      if (!e) return;
      setDictDeleted(dictDeleted.slice(0, -1));
      const c = clash(e.word, e.aliases);
      if (c) dupMsg("list", c.word);
      else changeRows(() => setSpelling([...spelling, e]));
    };
    const rows = [...spelling]
      .filter((e) => inTab(e, dictTab))
      .filter((e) => !q || [e.word, ...e.aliases, e.note ?? ""].some((w) => looseKey(w).includes(q)))
      .sort((a, b) => a.word.localeCompare(b.word, "id"));
    const usedText = (id: string) => (usedBy.get(id) ?? []).map((x) => `${t[FIELD_LABEL[x.field]]} ${x.count}×`).join(" · ");
    const msg = (at: "form" | "list") => dictMsg?.at === at && <p role={dictMsg.bad ? "alert" : "status"} className={`mb-4 text-sm ${dictMsg.bad ? "text-red-800" : ""}`}>{dictMsg.text}</p>;
    const formField = field + " h-9.5 rounded-lg";
    const H2 = "font-display text-lg font-semibold";
    const count = (n: number) => <span className="text-base font-normal tabular-nums text-umber">({n})</span>;
    // HP: tiap entri jadi kartu; nama kolom ditulis di depan isinya
    const cardCell = "max-md:col-span-2 max-md:flex max-md:items-baseline max-md:gap-2 max-md:border-0 max-md:p-0";
    const cardLabel = (k: DictKey) => <span className="w-20 shrink-0 text-xs text-umber md:hidden">{t[k]}</span>;
    const cell = "w-full min-w-0 border-0 border-b border-fog bg-transparent px-1 py-0.5 focus:border-brass focus:outline-none";
    const undoNote = dictDeleted.length > 0 && (
      <p role="status" className="mb-3 flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-fog bg-chrome px-3 py-2 text-sm">
        <span>{t["fin.d.deleted"].replace("{w}", dictDeleted.at(-1)!.word)}</span>
        <button type="button" className="text-btn !py-0" onClick={undoRemove}>{t["fin.d.undo"]}</button>
      </p>
    );
    return (
      <>
        <p className="mb-6 max-w-3xl text-sm text-umber" data-shot="dict">{t["fin.d.intro"]}</p>

        {/* tambah entri */}
        <div className="@container">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (addEntry(dictForm.word, splitAliases(dictForm.aliases), dictForm.note)) {
              setDictForm({ ...dictForm, word: "", aliases: "", note: "" });
              setDictTab("all"); // entri baru belum dipakai → pastikan terlihat
            }
          }}
          className="mb-6 grid gap-3 border border-fog bg-chrome p-4 rounded-2xl @2xl:grid-cols-12"
        >
          <div className="@2xl:col-span-3"><label className={label} htmlFor="d-word">{t["fin.d.word"]}</label><input id="d-word" className={formField} maxLength={80} value={dictForm.word} onChange={(e) => setDictForm({ ...dictForm, word: e.target.value })} /></div>
          <div className="@2xl:col-span-4"><label className={label} htmlFor="d-al">{t["fin.d.aliases"]}</label><input id="d-al" className={formField} aria-describedby="d-al-hint" value={dictForm.aliases} onChange={(e) => setDictForm({ ...dictForm, aliases: e.target.value })} /><p id="d-al-hint" className="mt-1 text-xs text-umber">{t["fin.d.aliasesHint"]}</p></div>
          <div className="@2xl:col-span-3"><label className={label} htmlFor="d-note">{t["fin.d.note"]}</label><input id="d-note" className={formField} maxLength={200} value={dictForm.note} onChange={(e) => setDictForm({ ...dictForm, note: e.target.value })} /></div>
          <div className="@2xl:col-span-2 @2xl:pt-5"><button type="submit" disabled={!dictForm.word.trim()} className="btn btn-brass h-9.5 w-full justify-center">{t["fin.d.add"]}</button></div>
        </form>
        </div>
        {msg("form")}

        {/* perlu diseragamkan */}
        {toFix.length > 0 && (
          <section className="mb-8 border border-fog bg-chrome p-4 rounded-2xl">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
              <h2 className={H2}>{t["fin.d.fixTitle"]} {count(toFix.length)}</h2>
              <button type="button" className="btn btn-brass" onClick={fixAll}>{t["fin.d.fixAll"]}</button>
            </div>
            <p className="mb-3 text-xs text-umber">{t["fin.d.fixNote"]}</p>
            <ul className="divide-y divide-fog border-t border-fog text-sm">
              {toFix.map((u) => (
                <li key={u.field + u.text} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
                  <span><s className="text-red-800">{u.text}</s> <span aria-hidden className="mx-1 text-umber">→</span> <b className="font-medium">{speller.canon(u.text)}</b></span>
                  <span className="text-xs tabular-nums text-umber">{t[FIELD_LABEL[u.field]]} {u.count}×</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* daftar kamus */}
        <section className="mb-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3 border-b border-fog pb-2">
            <h2 className={H2}>{t["fin.d.list"]} {count(spelling.length)}</h2>
            {spelling.length > 0 && <input type="search" aria-label={t["fin.d.search"]} placeholder={t["fin.d.search"]} className="w-48 rounded-lg border border-fog bg-paper px-2 py-1 text-sm" value={dictForm.q} onChange={(e) => setDictForm({ ...dictForm, q: e.target.value })} />}
          </div>
          {msg("list")}
          {undoNote}
          {spelling.length === 0 ? <p className="text-sm text-umber">{t["fin.d.empty"]}</p> : <>
          <div role="tablist" aria-label={t["fin.d.list"]} className="mb-3 flex overflow-x-auto overflow-y-hidden border-b border-fog">
            {DICT_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={dictTab === tab}
                onClick={() => setDictTab(tab)}
                className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-1.5 text-sm ${dictTab === tab ? "relative border-transparent font-semibold text-link" : "border-transparent text-umber hover:text-ink"}`}
              >
                {dictTab === tab && <TabMark group="dictionary" line />}
                {t[DICT_TAB_LABEL[tab]]} <span className="text-xs tabular-nums">({spelling.filter((e) => inTab(e, tab)).length})</span>
              </button>
            ))}
          </div>
          <ScrollX>
            <table className="w-full text-sm max-md:block max-md:border-0 md:min-w-[48rem]">
              <thead className="max-md:hidden">
                <tr className="text-left text-xs">
                  <th className="w-8 px-2 py-1.5">{t["fin.cf.no"]}</th>
                  <th className="px-2">{t["fin.d.word"]}</th>
                  <th className="px-2">{t["fin.d.aliases"]}</th>
                  <th className="px-2">{t["fin.d.used"]}</th>
                  <th className="px-2">{t["fin.d.note"]}</th>
                  <th className="w-8"><span className="sr-only">{t["fin.delete"]}</span></th>
                </tr>
              </thead>
              <tbody className="max-md:block">
                {rows.map((e, i) => (
                  <tr key={e.id} className="align-baseline max-md:mb-2 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-2 max-md:gap-y-2 rounded-2xl max-md:border max-md:border-fog max-md:p-3">
                    <td className="px-2 py-1 tabular-nums text-umber max-md:hidden">{i + 1}</td>
                    <td className="px-1 max-md:border-0 max-md:p-0">
                      <input
                        aria-label={t["fin.d.word"]}
                        className={cell + " font-medium max-md:text-base"}
                        defaultValue={e.word}
                        onBlur={(ev) => {
                          const w = ev.target.value.replace(/\s+/g, " ").trim();
                          const c = w ? clash(w, [], e.id) : null;
                          if (!w || c) {
                            ev.target.value = e.word;
                            if (c) dupMsg("list", c.word);
                            return;
                          }
                          if (w !== e.word) setEntry(e.id, { word: w, aliases: e.aliases.filter((a) => a !== w) });
                        }}
                      />
                    </td>
                    <td className={"px-1 " + cardCell}>
                      {cardLabel("fin.d.aliases")}
                      <input
                        aria-label={`${t["fin.d.aliases"]}: ${e.word}`}
                        className={cell}
                        defaultValue={e.aliases.join(", ")}
                        placeholder="—"
                        onBlur={(ev) => {
                          const al = splitAliases(ev.target.value).filter((a) => a !== e.word);
                          const c = clash(e.word, al, e.id);
                          if (c) {
                            ev.target.value = e.aliases.join(", ");
                            dupMsg("list", c.word);
                            return;
                          }
                          if (al.join("|") !== e.aliases.join("|")) setEntry(e.id, { aliases: al });
                        }}
                      />
                    </td>
                    <td className={"px-2 py-1 text-xs text-umber " + cardCell}>{cardLabel("fin.d.used")}<span className="max-md:px-1">{usedText(e.id) || t["fin.d.tab.unused"]}</span></td>
                    <td className={"px-1 " + cardCell}>{cardLabel("fin.d.note")}<input aria-label={`${t["fin.d.note"]}: ${e.word}`} className={cell + " text-umber"} defaultValue={e.note ?? ""} onBlur={(ev) => ev.target.value.trim() !== (e.note ?? "") && setEntry(e.id, { note: ev.target.value.trim() || undefined })} /></td>
                    <td className="px-1 text-center max-md:col-start-2 max-md:row-start-1 max-md:border-0 max-md:p-0"><button type="button" aria-label={`${t["fin.delete"]} ${e.word}`} className="px-1 text-umber hover:text-red-800 max-md:px-2 max-md:text-lg" onClick={() => removeEntry(e)}>×</button></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr className="max-md:block"><td colSpan={6} className="px-2 py-6 text-center text-umber max-md:block max-md:border-0">{t["fin.d.noMatch"]}</td></tr>}
              </tbody>
            </table>
          </ScrollX>
          </>}
        </section>

        {/* belum terdaftar */}
        <section className="@container">
          <h2 className={H2 + " border-b border-fog pb-2"}>{t["fin.d.newTitle"]} {count(freshList.length)}</h2>
          <p className="mb-2 mt-2 text-xs text-umber">{freshList.length === 0 ? t["fin.d.none"] : <>{t["fin.d.newNote"]}{freshList.some(mixed) && <> · <span className="text-red-800">{t["fin.d.newMixed"]}</span></>}</>}</p>
          <ul className="gap-x-8 text-sm @2xl:columns-2">
            {freshList.map((g) => {
              const spellings = [...new Set(g.map((u) => u.text))];
              // ejaan yang paling sering dipakai = usulan ejaan baku, sisanya = varian
              const times = (s: string) => g.filter((u) => u.text === s).reduce((a, u) => a + u.count, 0);
              const best = [...spellings].sort((a, b) => times(b) - times(a))[0];
              return (
                <li key={looseKey(best)} className="flex break-inside-avoid items-baseline justify-between gap-2 border-b border-fog py-1.5">
                  <span>
                    <b className="font-medium">{best}</b>
                    {spellings.length > 1 && <span className="ml-2 text-xs text-red-800">{t["fin.d.mixed"]}: {spellings.filter((x) => x !== best).join(", ")}</span>}
                    <span className="ml-2 text-xs text-umber">{[...new Set(g.map((u) => t[FIELD_LABEL[u.field]]))].join(" · ")}</span>
                  </span>
                  <button type="button" className="text-btn text-btn-muted !py-0" aria-label={`${t["fin.d.register"]} ${best}`} onClick={() => addEntry(best, spellings.filter((x) => x !== best))}>{t["fin.d.register"]}</button>
                </li>
              );
            })}
          </ul>
        </section>
      </>
    );
  };
  const newPid = () => crypto.randomUUID().slice(0, 12);
  const ERR_KEY: Record<CreditError, DictKey> = {
    short: "fin.c.errShort", needCat: "fin.c.needCat", needAmount: "fin.e.needAmount", needSource: "fin.c.needSource", needCls: "fin.c.needCls",
    needPlan: "fin.c.needPlan", delBlocked: "fin.e.delBlocked", assetUsed: "fin.e.assetUsed", notFound: "fin.e.notFound",
  };
  /** terapkan hasil operasi buku (finance-credit.ts); gagal → pesan penolakan, kembalikan false */
  const applyBooks = (r: BooksResult) => {
    if (failed(r)) {
      setNotice(t[ERR_KEY[r.error]]);
      return false;
    }
    if (r.balances !== balances) setBalances(r.balances);
    if (r.txs !== all) setTxs(r.txs);
    setNotice("");
    return true;
  };
  /** rincian utang sebuah transaksi (Buku Kas & Jurnal): pembelian = sumber · klasifikasi · tenor; bayar = pokok · bunga · denda · cicilan ke-x */
  const debtDetail = (x: FinanceTx): string => {
    if (isPurchase(x)) {
      const c = x.credit!;
      return [c.source || "—", t[`fin.c.cls.${c.cls}`], c.tenor ? t["fin.c.tenorShort"].replace("{n}", String(c.tenor)) : ""].filter(Boolean).join(" · ");
    }
    if (!isDebtPay(x)) return "";
    const sp = x.split ?? { principal: x.amount, interest: 0, fee: 0 };
    const plan = all.find((y) => isPlanned(y) && planPayments(y, all).some((p) => p.id === x.id));
    const k = plan ? planPayments(plan, all).findIndex((p) => p.id === x.id) + 1 : 0;
    return [
      `${t["fin.p.principal"]} ${fmt.money.format(sp.principal)}`,
      sp.interest ? `${t["fin.p.interest"]} ${fmt.money.format(sp.interest)}` : "",
      sp.fee ? `${t["fin.p.fee"]} ${fmt.money.format(sp.fee)}` : "",
      plan?.credit?.tenor ? t["fin.w.progressOf"].replace("{x}", String(k)).replace("{n}", String(plan.credit.tenor)) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  };
  /** Hapus transaksi (aturan di deleteTx, finance-credit.ts): pembelian yang sudah dicicil ditolak; bayar utang boleh. */
  const deleteTx = (x: FinanceTx) => changeRows(() => applyBooks(deleteFrom({ txs: all, balances }, x.id)));
  const openEdit = (x: FinanceTx) => {
    const c = x.credit!;
    const ag = balances.find((b) => b.pid === c.assetPid && b.group)?.group;
    setDraft({
      cls: c.cls, source: c.source ?? "", category: x.category, note: x.note, amount: String(x.amount),
      installment: c.installment ? String(c.installment) : "", tenor: c.tenor ? String(c.tenor) : "", firstDue: c.firstDue ?? "",
      custom: !!c.schedule?.length, sched: (c.schedule ?? []).map((r) => ({ due: r.due, amount: String(r.amount) })),
      assetGroup: ag && (ASSET_GROUPS as readonly string[]).includes(ag) ? (ag as AssetGroup) : "productive",
    });
    setNotice("");
    setEditId(x.id);
  };
  /** Simpan panel edit pembelian (aturan di editPurchase, finance-credit.ts). Keluar dari produktif = konfirmasi dulu (aset tertaut dihapus). */
  const saveEdit = (sure: boolean) => {
    if (!editId) return;
    const books = { txs: all, balances };
    if (!sure && editDropsAsset(books, editId, draft.cls)) {
      void ask({ title: lang === "id" ? "Hapus aset tertaut?" : "Remove the linked asset?", body: t["fin.e.dropAsset"], yes: t["fin.e.save"], danger: true }).then((ok) => { if (ok) saveEditNow.current(true); });
      return;
    }
    const r = editPurchase(
      books,
      editId,
      {
        cls: draft.cls, source: draft.source, category: speller.canon(draft.category), note: draft.note, amount: parseRupiah(draft.amount),
        installment: draft.custom ? undefined : parseRupiah(draft.installment) || undefined, tenor: draft.custom ? undefined : Number(draft.tenor) || undefined, firstDue: draft.custom ? undefined : draft.firstDue || undefined,
        schedule: draft.custom && draft.sched.length ? rowsToSched(draft.sched) : undefined, assetGroup: draft.assetGroup,
      },
      newPid,
    );
    if (applyBooks(r)) setEditId(null);
  };
  saveEditNow.current = saveEdit; // bukan useEffect: baris ini berada setelah return awal (memuat)
  const editPanel = () => {
    const x = editId ? all.find((y) => y.id === editId) : undefined;
    if (!x || !x.credit) return null;
    const locked = purchaseLocked({ txs: all, balances }, x.id);
    const pAmt = locked ? x.amount : parseRupiah(draft.amount);
    const dCustom = draft.custom && draft.sched.length > 0;
    const p = dCustom ? customPlan(pAmt, rowsToSched(draft.sched)) : creditPlan(pAmt, parseRupiah(draft.installment), Number(draft.tenor));
    /** ubah tenor / tanggal pertama / cicilan di panel → baris jadwal tidak rata ikut menyesuaikan */
    const patchDraft = (patch: Partial<typeof draft>) => {
      const d = { ...draft, ...patch };
      if (!d.custom) return setDraft(d);
      const reDate = patch.firstDue !== undefined && patch.firstDue !== draft.firstDue;
      const rows = reDate ? d.sched.map((r, k) => ({ ...r, due: d.firstDue ? dueDate(d.firstDue, k) : r.due })) : d.sched;
      setDraft({ ...d, sched: fitRows(rows, Number(d.tenor), d.firstDue, parseRupiah(d.installment), pAmt) });
    };
    const fieldE = "rounded-lg w-full border border-fog bg-paper px-2 py-1 text-sm disabled:opacity-50";
    const lab = "block text-xs text-umber";
    const clsOpts: CreditCls[] = x.credit.cls === "unclassified" ? ["unclassified", "consumptive", "productive"] : ["consumptive", "productive"];
    return (
      <Pop className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={() => setEditId(null)}>
        <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-fog bg-paper p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
          <h3 className="type-title-md font-display">{t["fin.e.title"]}</h3>
          <p className="mt-1 text-xs text-umber">{x.date} · {fmt.money.format(x.amount)}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className={lab}>{t["fin.c.cls"]}</span>
              <div className={`overflow-hidden rounded-lg grid border border-fog ${clsOpts.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
                {clsOpts.map((c) => (
                  <button key={c} type="button" onClick={() => setDraft({ ...draft, cls: c })} className={`py-1.5 text-sm ${draft.cls === c ? "bg-brass text-paper" : "hover:bg-fog/40"}`}>{t[`fin.c.cls.${c}`]}</button>
                ))}
              </div>
            </div>
            {draft.cls === "productive" && (
              <div className="sm:col-span-2">
                <label className={lab} htmlFor="e-ag">{t["fin.c.assetGroup"]}</label>
                <Select id="e-ag" className={fieldE} value={draft.assetGroup} onChange={(e) => setDraft({ ...draft, assetGroup: e.target.value as AssetGroup })}>
                  {ASSET_GROUPS.map((g) => <option key={g} value={g}>{t[G_LABEL[g]]}</option>)}
                </Select>
              </div>
            )}
            <div><label className={lab} htmlFor="e-src">{t["fin.c.source"]}</label><Combo id="e-src" options={[...DEBT_SOURCES]} className={fieldE} maxLength={40} value={draft.source} onChange={(v) => setDraft({ ...draft, source: v })} /></div>
            <div><label className={lab} htmlFor="e-cat">{t["fin.category"]}</label><Combo id="e-cat" {...catCombo("out")} className={fieldE} value={draft.category} onChange={(v) => setDraft({ ...draft, category: v })} /></div>
            <div className="sm:col-span-2"><label className={lab} htmlFor="e-note">{t["fin.c.item"]}</label><NoteField id="e-note" className={fieldE} past={pastNotes} value={draft.note} onChange={(v) => setDraft({ ...draft, note: v })} /></div>
            {locked && <p className="sm:col-span-2 rounded-lg border border-gold bg-gold/10 px-2 py-1 text-xs">{t["fin.e.locked"]}</p>}
            <div><label className={lab} htmlFor="e-amt">{t["fin.c.principal"]}</label><RupiahInput id="e-amt" disabled={locked} className={fieldE} value={draft.amount} onChange={(v) => setDraft({ ...draft, amount: v })} /></div>
            <div><label className={lab} htmlFor="e-inst">{t["fin.c.installment"]}</label><RupiahInput id="e-inst" disabled={locked} className={fieldE} value={draft.installment} onChange={(v) => patchDraft({ installment: v })} /></div>
            <div><label className={lab} htmlFor="e-ten">{t["fin.c.tenor"]}</label><input id="e-ten" disabled={locked} type="number" min={1} step={1} className={fieldE} value={draft.tenor} onChange={(e) => patchDraft({ tenor: e.target.value })} /></div>
            <div><label className={lab} htmlFor="e-fd">{t["fin.c.firstDue"]}</label><DateField id="e-fd" disabled={locked} className={fieldE} value={draft.firstDue} onChange={(e) => patchDraft({ firstDue: e.target.value })} /></div>
            <label className="sm:col-span-2 flex items-start gap-2 text-sm">
              <input type="checkbox" id="e-custom" className="mt-1" disabled={locked || !(Number(draft.tenor) >= 1)} checked={draft.custom} onChange={(e) => setDraft({ ...draft, custom: e.target.checked, sched: e.target.checked ? fitRows([], Number(draft.tenor), draft.firstDue, parseRupiah(draft.installment), pAmt) : [] })} />
              <span>{t["fin.c.custom"]}</span>
            </label>
            {dCustom && (
              <div className="sm:col-span-2">
                <ScheduleRows rows={draft.sched} disabled={locked} onChange={(sched) => setDraft({ ...draft, sched })} cls={fieldE} labels={{ inst: t["fin.dd.inst"], date: t["fin.date"], amount: t["fin.c.instAmount"] }} />
              </div>
            )}
            {(dCustom ? !rowsIncomplete(draft.sched) : draft.installment && draft.tenor) && (
              <p className={`sm:col-span-2 text-xs tabular-nums ${p.shortfall ? "font-bold text-red-800" : "text-umber"}`}>
                {p.shortfall ? t["fin.c.errShort"] : `${t["fin.c.totalPay"]} ${fmt.money.format(p.totalPay)} · ${t["fin.c.totalInterest"]} ${fmt.money.format(p.totalInterest)}`}
              </p>
            )}
            <p className="sm:col-span-2 text-xs text-umber">{t["fin.e.laterNote"]}</p>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="btn max-md:py-2.5" onClick={() => setEditId(null)}>{t["fin.e.cancel"]}</button>
            <button type="button" className="btn max-md:py-2.5 btn-brass" onClick={() => saveEdit(false)}>{t["fin.e.save"]}</button>
          </div>
        </div>
      </Pop>
    );
  };
  /** buka pop-up Rencana Pelunasan untuk satu pos utang; tanpa tenggat → satu baris kosong bertanggal hari ini */
  const openPayPlan = (b: Position) => {
    const own = dues.filter((d) => d.pid === b.pid).sort((x, y) => x.due.localeCompare(y.due) || x.id.localeCompare(y.id));
    const fresh = (): DebtDue => ({ id: crypto.randomUUID().slice(0, 12), pid: b.pid, due: todayIso, amount: 0 });
    // isian cepat "Rp … per bulan": bawaan dari angka Cicilan lama pos ini (kolomnya sudah tidak ditampilkan)
    const last = own.map((d) => d.due).sort().pop();
    setPayPlan({ pid: b.pid, label: posLabel(b), remaining: b.amount, rows: own.length ? own : [fresh()], inst: b.installment ?? 0, start: last ? dueDate(last, 1) : todayIso });
  };
  /** Rencana Pelunasan: daftar Tanggal tenggat | Jumlah pelunasan. Tenggat = tagihan manual (DebtDue) — sama dengan
   *  "+ Tagihan" di Arus Kas → Pembayaran Utang; pembayaran yang sudah ada dialokasikan ke tenggat paling awal (dueStatus). */
  const payPlanPanel = () => {
    if (!payPlan) return null;
    const { pid, rows, remaining } = payPlan;
    const setRows = (rs: DebtDue[]) => setPayPlan({ ...payPlan, rows: rs });
    const patch = (id: string, p: Partial<DebtDue>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
    const valid = rows.filter((r) => r.due && r.amount > 0);
    const st = new Map(dueStatus(valid, all, "9999-12", "").map((s) => [s.due.id, s]));
    // terjadwal = bagian tenggat yang BELUM terbayar; dibandingkan dengan sisa utang
    const planned = valid.reduce((s, r) => s + Math.max(0, r.amount - (st.get(r.id)?.paid ?? 0)), 0);
    const gap = remaining - planned;
    const nextDate = () => {
      const last = [...rows].map((r) => r.due).filter(Boolean).sort().pop();
      return last ? dueDate(last, 1) : todayIso;
    };
    const add = (amount = 0) => setRows([...rows, { id: crypto.randomUUID().slice(0, 12), pid, due: nextDate(), amount }]);
    // "Masukkan semua sisa": isi baris terakhir yang masih kosong, atau tambah tenggat baru berisi sisa yang belum terjadwal
    const fill = () => {
      const last = rows[rows.length - 1];
      if (last && !(last.amount > 0)) patch(last.id, { amount: gap, due: last.due || todayIso });
      else add(gap);
    };
    /** "Buat jadwal": tenggat bulanan Rp inst mulai `start` sampai sisa yang belum terjadwal tertutup (cicilan terakhir = sisanya);
     *  baris kosong dibuang dulu agar tidak menumpuk */
    const generate = () => {
      const { inst, start } = payPlan;
      if (!(inst > 0) || !start || gap <= 0) return;
      const made: DebtDue[] = [];
      for (let k = 0, rest = gap; rest > 0 && k < 600; k++, rest -= inst) {
        made.push({ id: crypto.randomUUID().slice(0, 12), pid, due: dueDate(start, k), amount: Math.min(inst, rest) });
      }
      setPayPlan({ ...payPlan, rows: [...rows.filter((r) => r.amount > 0), ...made], start: dueDate(start, made.length) });
    };
    const save = () => {
      setDues([...dues.filter((d) => d.pid !== pid), ...valid]);
      setPayPlan(null);
    };
    const field = "rounded-lg w-full border border-fog bg-paper px-2 py-1 text-sm";
    const tone: Record<DueState, string> = { paid: "text-olive", partial: "text-brass", open: "text-umber", overdue: "text-red-800" };
    return (
      <Pop className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={t["fin.pp.title"]} onClick={() => setPayPlan(null)}>
        <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-fog bg-paper p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
          <h3 className="type-title-md font-display">{t["fin.pp.title"]}</h3>
          <p className="mt-1 text-sm">{payPlan.label}</p>
          <p className="mt-1 text-xs text-umber">{t["fin.pp.note"]}</p>
          {/* isian cepat untuk cicilan rata */}
          <div className="rounded-lg mt-3 flex flex-wrap items-end gap-2 border border-fog p-2 text-sm">
            <label className="min-w-0 flex-1">
              <span className="block text-xs text-umber">{t["fin.pp.perMonth"]}</span>
              <MoneyInput className={`${field} text-right tabular-nums`} value={payPlan.inst} onChange={(n) => setPayPlan({ ...payPlan, inst: n })} />
            </label>
            <label className="min-w-0 flex-1">
              <span className="block text-xs text-umber">{t["fin.pp.start"]}</span>
              <DateField className={field} value={payPlan.start} onChange={(e) => setPayPlan({ ...payPlan, start: e.target.value })} />
            </label>
            <button type="button" className="text-btn !py-1" disabled={!(payPlan.inst > 0) || !payPlan.start || gap <= 0} onClick={generate}>{t["fin.pp.generate"]}</button>
          </div>
          <table className="mt-3 w-full text-sm tabular-nums">
            <thead>
              <tr className="bg-fog/30 text-left text-xs">
                <th className="w-8 px-2 py-1.5">{t["fin.cf.no"]}</th>
                <th className="px-2">{t["fin.pp.due"]}</th>
                <th className="px-2 text-right">{t["fin.pp.amount"]}</th>
                <th className="px-2" />
                <th className="w-6" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const s = st.get(r.id);
                return (
                  <tr key={r.id} className="border-t border-fog">
                    <td className="px-2 py-1 text-umber">{i + 1}</td>
                    <td className="px-1 py-1"><DateField className={field} value={r.due} onChange={(e) => patch(r.id, { due: e.target.value })} /></td>
                    <td className="px-1 py-1"><MoneyInput className={`${field} text-right tabular-nums`} value={r.amount} onChange={(n) => patch(r.id, { amount: n })} /></td>
                    <td className={`whitespace-nowrap px-2 text-xs ${s ? tone[s.state] : ""}`}>{s && s.state !== "open" ? t[`fin.dd.${s.state}` as DictKey] : ""}</td>
                    <td className="px-1 text-right"><button type="button" aria-label={t["fin.delete"]} className="text-umber hover:text-red-800" onClick={() => changeRows(() => setRows(rows.filter((x) => x.id !== r.id)))}>×</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-2 flex flex-wrap justify-between gap-3">
            <button type="button" className="text-btn !py-0" onClick={() => changeRows(() => add())}>{t["fin.pp.add"]}</button>
            <button type="button" className="text-btn !py-0" disabled={gap <= 0} onClick={() => changeRows(fill)}>{t["fin.pp.fill"]}{gap > 0 ? ` (${fmt.money.format(gap)})` : ""}</button>
          </div>
          <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 border-t border-fog pt-2 text-sm tabular-nums">
            <dt className="text-umber">{t["fin.pp.remaining"]}</dt><dd className="text-right">{fmt.money.format(remaining)}</dd>
            <dt className="text-umber">{t["fin.pp.planned"]}</dt><dd className="text-right">{fmt.money.format(planned)}</dd>
            {gap >= 0 ? (
              <><dt className="font-bold">{t["fin.pp.unplanned"]}</dt><dd className={`text-right font-bold ${gap > 0 ? "text-red-800" : "text-olive"}`}>{gap > 0 ? fmt.money.format(gap) : <><LineIcon name="check" stroke={2.2} /> {fmt.money.format(0)}</>}</dd></>
            ) : (
              <><dt className="font-bold text-brass">{t["fin.pp.over"]}</dt><dd className="text-right font-bold text-brass">{fmt.money.format(-gap)}</dd></>
            )}
          </dl>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="btn max-md:py-2.5" onClick={() => setPayPlan(null)}>{t["fin.e.cancel"]}</button>
            <button type="button" className="btn max-md:py-2.5 btn-brass" onClick={save}>{t["fin.e.save"]}</button>
          </div>
        </div>
      </Pop>
    );
  };
  /** satu baris Buku Kas; `child` = anggota grup Kategori sama (diberi lekuk) */
  // ── SARAN UNTUKMU (sidebar kanan, tombol panel kanan di title bar) — selalu tentang BULAN BERJALAN, apa pun bulan yang dibuka ──
  const tipsLang = lang === "id" ? "id" : "en";
  const situational = vault && txs != null ? buildTips({
    lang: tipsLang, today: todayIso, txs: all, dues, budget, dict: spelling, positions: posAt(thisMonth), balances,
    money: (n) => fmt.money.format(n),
    dayMonth: (iso) => `${Number(iso.slice(8, 10))} ${fmt.monthShort.format(ymDate(iso.slice(0, 7)))}`,
    monthName: (m) => fmt.monthYear.format(ymDate(m)),
    billName: (b) => billName(b, thisMonth),
  }) : [];
  const shownSituational = situational.filter((x) => !hiddenTips.includes(x.id));
  // tips umum hanya mengisi panel bila tidak ada tips keadaan yang tampil
  const general = shownSituational.length ? [] : generalTips(tipsLang, todayIso).filter((x) => !hiddenTips.includes(x.id));
  const shownTips = [...shownSituational, ...general];
  const hiddenNow = [...situational, ...generalTips(tipsLang, todayIso)].filter((x) => hiddenTips.includes(x.id)).length;
  const urgentTips = shownSituational.filter((x) => x.level === "urgent").length;
  const toggleTips = () => setTipsOpen((o) => { try { localStorage.setItem("finance-tips-open", o ? "0" : "1"); } catch { /* */ } return !o; });
  const hideTip = (id: string) => setHiddenTips((h) => { const n = [...h.filter((x) => x !== id), id].slice(-300); try { localStorage.setItem("finance-tips-hidden", JSON.stringify(n)); } catch { /* */ } return n; });
  const restoreTips = () => { const ids = new Set([...situational, ...generalTips(tipsLang, todayIso)].map((x) => x.id)); setHiddenTips((h) => { const n = h.filter((x) => !ids.has(x)); try { localStorage.setItem("finance-tips-hidden", JSON.stringify(n)); } catch { /* */ } return n; }); };
  // ── KEADAAN BULAN INI di bawah saran (NowPanel) — juga selalu BULAN BERJALAN; hitungan sama dengan Arus Kas & Tujuan ──
  // nowCore dipakai SAPAAN Dasbor & panel kanan → hanya dihitung bila salah satunya tampil
  const nowCore: NowData | null = (() => {
    if ((!tipsOpen && tab !== "dashboard") || !vault || txs == null || !todayIso) return null;
    const pos = posAt(thisMonth);
    const lines = budgetAt(budget, thisMonth).lines;
    const { actual } = allocateActuals(lines, cfBudgetTxs(all), thisMonth, spelling);
    const o = monthOutlook({ ym: thisMonth, today: todayIso, txs: all, dues, lines, actual, positions: pos, aside: setAside(budget, all, thisMonth, pos, spelling) });
    const outLines = lines.filter((l) => cfType(l.section) === "out");
    const T = (l: BudgetLine) => l.qty * l.price;
    // kategori = Item anggaran (dijumlah bila Item sama di beberapa baris/Sub-item)
    const byItem = new Map<string, { name: string; used: number; budget: number }>();
    for (const l of outLines) {
      const name = l.item.trim() || l.sub.trim() || "—";
      const k = looseKey(name) || name;
      const c = byItem.get(k) ?? { name, used: 0, budget: 0 };
      c.used += actual.get(l.id) ?? 0;
      c.budget += T(l);
      byItem.set(k, c);
    }
    const cats = [...byItem.values()].filter((c) => c.budget > 0).sort((a, b) => b.used / b.budget - a.used / a.budget).slice(0, 3);
    // tagihan: yang lewat jatuh tempo + sampai 7 hari ke depan (dalam bulan berjalan)
    const d7 = new Date(Date.parse(`${todayIso}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
    const bills = o.bills.filter((b) => b.date <= d7).map((b) => ({ key: b.key, name: billName(b, thisMonth), date: b.date, left: b.left }));
    // tujuan #1: kas bebas sama dengan tab Tujuan (ikutkan Investasi mengikuti pilihan di tab itu)
    const usableIn = (g: AssetGroup) => pos.filter((p) => p.kind === "asset" && p.group === g).reduce((s, p) => s + usableOf(p), 0);
    const kas = usableIn("current") - o.trustHeld - o.billsLeft - (goalsInv ? o.budgetLeft : o.budgetLeftCurrent) + (goalsInv ? usableIn("investment") : 0);
    const goal = planGoals(goals, kas, avgSurplus(all, thisMonth).avg, thisMonth, goalFunds(usableIn("current") - o.trustHeld)).find((r) => r.status !== "done") ?? null;
    return {
      day: Number(todayIso.slice(8, 10)),
      daysInMonth: o.daysInMonth,
      daysLeft: o.daysLeft,
      budget: outLines.reduce((s, l) => s + T(l), 0),
      spent: outLines.reduce((s, l) => s + (actual.get(l.id) ?? 0), 0),
      safe: o.safe,
      income: monthTotal(all, thisMonth, "in"),
      expense: monthTotal(all, thisMonth, "out"),
      bills,
      cats,
      goal,
      trustHeld: o.trustHeld,
      // sama dengan ringkasan tabel Dana Titipan (Wealth): saldo Aset Lancar, bukan "bisa dipakai" Sisa aman
      cashOwn: pos.filter((p) => p.kind === "asset" && p.group === "current").reduce((s, p) => s + p.amount, 0),
    };
  })();
  const nowData = tipsOpen ? nowCore : null;
  const openFromPanel = (target: NowTab, shot?: string) => {
    setYm(thisMonth);
    // shared element: nama tujuan #1 dan formulir "Catat cepat" juga ada di halaman tujuannya
    const key = target === "goals" ? `goal-${nowCore?.goal?.goal.id}` : shot === "ledger-form" ? "form" : "";
    const from = target === tab ? null : document.querySelector<HTMLElement>(`aside [data-shared="${key}"]`);
    const show = () => document.querySelector(`[data-shot="${shot}"]`)?.scrollIntoView({ block: "start" });
    morph(key === "form" ? "orb" : "title", from, async () => {
      if (target !== tab) await goTab(target);
      if (shot) { show(); for (const ms of [80, 300, 700]) setTimeout(show, ms); }
      else if (from) document.querySelector("main")?.scrollTo(0, 0);
      return document.querySelector<HTMLElement>(`main [data-shared="${key}"]`);
    });
  };
  /** Pindah halaman lewat menu: formulir di panel kanan berubah menjadi formulir Jurnal Umum, dan sebaliknya. */
  const changeTab = (next: Tab) => {
    const formIn = (root: string) => {
      const el = document.querySelector<HTMLElement>(`${root} [data-shared="form"]`);
      const r = el?.getBoundingClientRect();
      return r?.height && r.top < window.innerHeight - 40 && r.bottom > 40 ? el : null;
    };
    const into = next === "ledger";
    const from = next !== tab && (into || tab === "ledger") ? formIn(into ? "aside" : "main") : null;
    if (!from) return setTab(next);
    morph("orb", from, async () => { await goTab(next); return formIn(into ? "main" : "aside"); });
  };
  /** FORM CATAT TRANSAKSI — satu sumber untuk Jurnal Umum (penuh) dan panel kanan "Catat cepat" (compact):
   *  state, validasi & simpan SAMA (form/add); compact = huruf & jarak lebih kecil, id berawalan "q-". */
  const txForm = (compact: boolean) => {
    const fld = compact ? fieldSm : field;
    const lbl = compact ? labelSm : label;
    const fid = (x: string) => (compact ? "q-" : "f-") + x;
    // Tanggal · Dari · Ke satu baris bila Dari DAN Ke tampil (Bayar utang, Pinjam uang, Transfer)
    const row3 = needBoth ? "sm:col-span-2" : "sm:col-span-3";
    const iconOnly = compact || TAB_OF[form.kind] === "debt"; // pilihan di dalam tab: ikon saja
    const hint = t[(debtMode === "pay" && (form.kind === "pay" || form.kind === "credit") ? `fin.k.hint.${form.kind}P` : `fin.k.hint.${form.kind}`) as DictKey];
    // peringatan "Pilih pos" baru tampil setelah form mulai diisi (bukan saat masih kosong)
    const touched = !!(form.amount.trim() || form.category.trim() || form.note.trim());
    const qtyEl = (cls: string) => <div className={cls}><label className={lbl} htmlFor={fid("qty")}>{t["fin.qty"]}</label><input id={fid("qty")} inputMode="decimal" className={fld} value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></div>;
    const catEl = (cls: string) => <div className={cls}><label className={lbl} htmlFor={fid("cat")}>{t["fin.category"]}</label><Combo id={fid("cat")} {...catCombo(form.kind === "in" ? "in" : form.kind === "out" || form.kind === "unpaid" || form.kind === "credit" ? "out" : "move")} className={fld} value={form.category} onChange={(v) => setForm(withFrom({ ...form, category: v }))} /></div>;
    const noteEl = (cls: string) => <div className={cls}><label className={lbl} htmlFor={fid("note")}>{t[form.kind === "credit" ? "fin.c.item" : "fin.otherNote"]}</label><NoteField id={fid("note")} className={fld} past={pastNotes} value={form.note} onChange={(v) => setForm(withFrom({ ...form, note: v }))} /></div>;
    const borrow = form.kind === "borrow";
    const dateEl = <div className={`${borrow ? "sm:col-span-3" : row3} q-date`}><label className={lbl} htmlFor={fid("date")}>{t[borrow ? "fin.k.receivedOn" : "fin.date"]}</label><DateField id={fid("date")} className={fld} required value={form.date || todayIso} onChange={(e) => setForm(withDate(form, e.target.value))} /></div>;
    /** Cicilan per bulan · Tenor · Tanggal cicilan pertama (+ jadwal tidak rata) — dipakai Belanja paylater & Pinjam uang */
    const planFields = (
      <>
        <div className="sm:col-span-2"><label className={lbl} htmlFor={fid("inst")}>{t["fin.c.installment"]}</label><RupiahInput id={fid("inst")} disabled={borrow && loanLocked} className={fld} value={form.installment} onChange={(v) => patchPlanForm({ installment: v })} /></div>
        <div className="sm:col-span-2"><label className={lbl} htmlFor={fid("ten")}>{t["fin.c.tenor"]}</label><input id={fid("ten")} disabled={borrow && loanLocked} type="number" min={1} step={1} className={fld} value={form.tenor} onChange={(e) => {
          // tanggal cicilan pertama terisi sendiri: sebulan sesudah transaksi (bisa diubah)
          const auto = dueDate(form.date || todayIso, 1);
          patchPlanForm({ tenor: e.target.value, firstDue: e.target.value ? form.firstDue || auto : borrow || form.firstDue === auto ? "" : form.firstDue });
        }} /></div>
        <div className="sm:col-span-2"><label className={lbl} htmlFor={fid("fd")}>{t["fin.c.firstDue"]}</label><DateField id={fid("fd")} disabled={borrow && loanLocked} className={fld} value={form.firstDue} onChange={(e) => patchPlanForm({ firstDue: e.target.value })} /></div>
        {/* JADWAL TIDAK RATA: tiap cicilan punya tanggal & jumlah sendiri (mis. 450.000 lalu 150.000) */}
        <label className="sm:col-span-6 flex items-start gap-2 text-sm">
          <input type="checkbox" id={fid("custom")} className="mt-1" checked={form.custom} disabled={!(cTenor >= 1) || (borrow && loanLocked)} onChange={(e) => {
            const on = e.target.checked;
            const auto = !borrow && (form.amtAuto || (on && !(cPrincipal > 0))); // pinjaman: uang diterima diisi sendiri, bukan total cicilan
            setForm(withAutoAmt({ ...form, custom: on, amtAuto: auto, sched: on ? fitRows([], cTenor, form.firstDue, cInstallment, auto ? 0 : cPrincipal) : [] }));
          }} />
          <span>{t["fin.c.custom"]}{!(cTenor >= 1) && <span className="text-umber"> — {t["fin.c.customNeedTenor"]}</span>}</span>
        </label>
        {cCustom && (
          <div className="sm:col-span-6">
            <ScheduleRows disabled={borrow && loanLocked} rows={form.sched} onChange={(sched) => setForm(withAutoAmt({ ...form, sched }))} cls={fld} labels={{ inst: t["fin.dd.inst"], date: t["fin.date"], amount: t["fin.c.instAmount"] }} />
          </div>
        )}
      </>
    );
    return (
          <section className={compact ? "min-w-0" : "md:rounded-2xl tx-full flex min-w-0 flex-1 flex-col border border-fog bg-chrome p-5 max-md:border-0 max-md:bg-transparent max-md:p-0"} data-shot={compact ? undefined : "ledger-form"} data-shared="form">
            {editOrig && (
              <p className="rounded-lg mb-3 flex flex-wrap items-baseline justify-between gap-2 border border-brass bg-brass/10 px-3 py-1.5 text-sm">
                <span>{t["fin.editing"].replace("{d}", editOrig.date).replace("{x}", [editOrig.category, fmt.money.format(editOrig.amount)].filter(Boolean).join(" · "))}</span>
                <button type="button" className="text-btn !py-0" onClick={cancelEdit}>{t["fin.e.cancel"]}</button>
              </p>
            )}
            {/* JENIS transaksi = 4 tab; Utang/Piutang & Transfer punya pilihan di dalamnya (hijau masuk · merah keluar/utang · biru lainnya) */}
            <div data-tx-head className={`${compact ? "mb-1" : "mb-4"} flex items-stretch`}>
            <div role="tablist" aria-label={t["fin.type"]} className="flex min-w-0 flex-1 overflow-x-auto overflow-y-hidden border-b border-fog">
              {TX_TABS.map((tb) => {
                const on = TAB_OF[form.kind] === tb;
                const tone = tb === "in" ? "text-olive" : tb === "out" || tb === "debt" ? "text-red-800" : "text-link";
                return (
                  <button
                    key={tb}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={(e) => { if (!on) shiftFields(e.currentTarget.closest("[data-shared]"), () => setKind(tb === "debt" ? "pay" : tb)); }}
                    aria-label={t[TX_TAB_LABEL[tb]]}
                    title={t[TX_TAB_LABEL[tb]]}
                    className={`-mb-px flex-1 shrink-0 border-b-2 ${compact ? "flex justify-center px-2 py-1.5" : "px-4 py-2 text-center text-sm"} whitespace-nowrap ${on ? `relative border-transparent ${tone} font-semibold` : "border-transparent text-umber hover:text-ink"}`}
                  >
                    {on && <TabMark group={`tx-tab-${compact}`} line tone="bg-current" />}
                    {/* panel samping / kotak sempit (globals.css .tx-full): ikon saja, nama jenis di tooltip */}
                    {compact ? <TxTabIcon tab={tb} /> : <><span className="tx-tab-icon justify-center"><TxTabIcon tab={tb} /></span><span className="tx-tab-label">{t[TX_TAB_LABEL[tb]]}</span></>}
                  </button>
                );
              })}
            </div>
            {/* TIPS jenis transaksi: ikon "?" — penjelasan muncul di lembar (Sheet) saat diklik */}
            <span className="flex items-center border-b border-fog pl-2">
              <HoverDetail bare title={lang === "id" ? "Penjelasan" : "Explanation"} detail={hint}>
                <span aria-label={lang === "id" ? "Penjelasan" : "Explanation"} className="flex h-5 w-5 items-center justify-center rounded-full border border-umber/60 text-xs font-semibold text-umber hover:border-ink hover:text-ink">?</span>
              </HoverDetail>
            </span>
            </div>
            {/* tab hanya ikon (panel samping / kotak sempit) → nama jenis yang aktif ditulis di bawahnya */}
            {<p className={`${compact ? "mb-2" : "tx-tab-icon -mt-3 mb-3"} text-xs font-semibold ${TAB_OF[form.kind] === "in" ? "text-olive" : TAB_OF[form.kind] === "transfer" ? "text-link" : "text-red-800"}`}>{t[TX_TAB_LABEL[TAB_OF[form.kind]]]}</p>}
            <form onSubmit={(e) => { e.preventDefault(); add(); }} className={compact ? "" : "flex flex-1 flex-col"}>
            <div className={`grid sm:grid-cols-6 ${compact ? "form-compact gap-2" : "gap-4 max-md:pb-4"}`}>
              {/* pilihan di dalam tab. Utang/Piutang: ikon satu baris, nama pilihan yang aktif ditulis di atasnya */}
              {/* Transfer → Antar pos / Terima titipan / Pakai titipan (Dana titipan: uang orang lain di kas Anda) */}
              {txChoices && (
                <div className="sm:col-span-6">
                  <span className={lbl}>{t[TAB_OF[form.kind] === "transfer" ? "fin.m.transferAction" : "fin.m.debtAction"]}{iconOnly && <>: <b className="font-semibold text-ink">{t[CHOICE_LABEL[form.kind as TxChoice]]}</b></>}</span>
                  <div role="radiogroup" className={`grid gap-0.5 rounded-lg p-0.5 ${txChoices.length === 3 ? "grid-cols-3" : "grid-cols-6"} border border-fog`}>
                    {txChoices.map((k) => (
                      <button key={k} type="button" role="radio" aria-checked={form.kind === k} aria-label={t[CHOICE_LABEL[k]]} title={iconOnly ? t[CHOICE_LABEL[k]] : undefined} onClick={(e) => { if (form.kind !== k) shiftFields(e.currentTarget.closest("[data-shared]"), () => setKind(k)); }} className={`grid place-items-center rounded-md px-1 ${iconOnly && !compact ? "py-2.5" : "py-1.5"} text-sm leading-tight ${form.kind === k ? "relative isolate font-medium text-on-brass" : `transition-colors duration-150 hover:bg-hover ${iconOnly ? "text-umber hover:text-ink" : ""}`}`}>
                        {form.kind === k && <TabMark group={`tx-kind-${compact}`} tone="rounded-md bg-brass" />}
                        {iconOnly ? <TxKindIcon kind={k} /> : t[CHOICE_LABEL[k]]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {!borrow && dateEl}
              {form.kind !== "in" && form.kind !== "credit" && (
                <div className={borrow ? "sm:col-span-3" : row3}>
                  <label className={lbl} htmlFor={fid("from")}>{t[form.kind === "borrow" ? "fin.k.lender" : form.kind === "trustIn" ? "fin.k.trustOwner" : form.kind === "lendBack" ? "fin.k.borrowerFrom" : form.kind === "unpaid" ? "fin.k.unpaidBy" : "fin.from"]}</label>
                  <Select id={fid("from")} disabled={borrow && loanLocked} className={`${fld} ${form.from ? "" : EMPTY}`} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value, fromAuto: false, ...(e.target.value === "new" ? { liabGroup: (form.kind === "trustIn" ? "trust" : "debt") as LiabilityGroup } : {}) })}>
                    <option value="">{t["fin.pickPos"]}</option>
                    {posOptions(fromOpts)}
                    {form.kind === "borrow" && <option value="new">{t["fin.k.lenderNew"]}</option>}
                    {form.kind === "trustIn" && <option value="new">{t["fin.k.trustNew"]}</option>}
                  </Select>
                </div>
              )}
              {form.kind !== "out" && form.kind !== "unpaid" && form.kind !== "credit" && !tAlready && (
                <div className={borrow ? "sm:col-span-3" : row3}>
                  <label className={lbl} htmlFor={fid("to")}>{t[form.kind === "lend" ? "fin.k.borrower" : borrow ? "fin.k.receivedTo" : "fin.to"]}</label>
                  <Select id={fid("to")} className={`${fld} ${form.to ? "" : EMPTY}`} value={form.to} onChange={(e) => (form.kind === "pay" ? pickPayTarget(e.target.value) : setForm(withAside({ ...form, to: e.target.value, ...(form.kind === "lend" && e.target.value !== "new" ? { due: dueOf(e.target.value) } : {}) })))}>
                    <option value="">{t["fin.pickPos"]}</option>
                    {posOptions(toOpts)}
                    {form.kind === "lend" && <option value="new">{t["fin.k.lendNew"]}</option>}
                  </Select>
                </div>
              )}
              {form.kind === "transfer" && (asideTo.length > 0 || asideBack.length > 0) && (
                <div className="sm:col-span-6">
                  <label className={lbl} htmlFor={fid("aside")}>{t["fin.as.label"]}</label>
                  <Select id={fid("aside")} className={`${fld} ${asidePick ? "" : EMPTY}`} value={asidePick} onChange={(e) => setForm({ ...form, aside: e.target.value, asideAuto: false })}>
                    <option value="">{t["fin.as.none"]}</option>
                    {asideMine.length > 0 && <optgroup label={t["fin.pf.groupMine"]}>{asideMine.map((k) => <option key={k} value={`+${k}`}>{asideName(k)}</option>)}</optgroup>}
                    {asideTo.length > asideMine.length && <optgroup label={t["fin.as.groupFor"]}>{asideTo.filter((k) => !asideMine.includes(k)).map((k) => <option key={k} value={`+${k}`}>{asideName(k)}</option>)}</optgroup>}
                    {asideBack.length > 0 && <optgroup label={t["fin.as.groupBack"]}>{asideBack.map((b) => <option key={b.key} value={`-${b.key}`}>{asideName(b.key)} · {fmt.money.format(b.amount)}</option>)}</optgroup>}
                  </Select>
                  {asidePick && <p className="mt-1 text-xs text-umber">{t[asidePick[0] === "-" ? "fin.as.hintBack" : "fin.as.hintFor"]}</p>}
                </div>
              )}
              {/* belum ada Aset Lancar di bulan itu: ajak membuatnya, bukan menawarkan pos lain */}
              {noCash && (
                <p className="sm:col-span-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-brass bg-brass/10 px-3 py-2 text-sm">
                  <span>{t["fin.k.noCash"]}</span>
                  <button type="button" className="text-btn !py-0" onClick={() => { setTxSheet(false); setYm(formYm === thisMonth ? null : formYm); setRowForm({ on: "pos", group: "current" }); void goTab("wealth"); }}>{t["fin.k.addCash"]}</button>
                </p>
              )}
              {bNewLiab && newLiabFields(fld, lbl, fid)}
              {/* PINJAM UANG: uang diterima (pokok) + tenor × cicilan → total bayar & bunga terhitung sendiri. Tanpa jadwal = kosongkan ketiganya */}
              {borrow && (
                <>
                  {dateEl}
                  <div className="sm:col-span-3"><label className={lbl} htmlFor={fid("amt")}>{t["fin.k.received"]}</label><RupiahInput id={fid("amt")} disabled={loanLocked} className={fld} value={form.amount} onChange={(v) => setForm({ ...form, amount: v, amtAuto: false })} placeholder="1000000" /></div>
                  {planFields}
                  {!cSched && <p className="sm:col-span-6 -mt-1 text-xs text-umber">{t["fin.k.loanNoPlan"]}</p>}
                  {loanLocked && <p className="sm:col-span-6 -mt-1 text-xs text-umber">{t["fin.k.loanLocked"]}</p>}
                  {cSched && !cPlanIncomplete && (
                    <dl data-loan-total className="sm:col-span-6 grid grid-cols-2 gap-3 rounded-lg border border-fog bg-fog/20 px-3 py-2 tabular-nums">
                      <div><dt className="text-xs text-umber">{t["fin.c.totalPay"]}</dt><dd className="font-semibold">{fmt.money.format(cPlan.totalPay)}</dd></div>
                      <div><dt className="text-xs text-umber">{t["fin.c.totalInterest"]}</dt><dd className={`font-semibold ${cPrincipal > 0 && cPlan.shortfall ? "text-red-800" : ""}`}>{cPrincipal > 0 ? fmt.money.format(cPlan.totalInterest) : "—"}</dd></div>
                    </dl>
                  )}
                </>
              )}
              {rNew && <div className="sm:col-span-3"><label className={lbl} htmlFor={fid("nr")}>{t["fin.k.lendName"]}</label><input id={fid("nr")} className={fld} maxLength={40} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></div>}
              {form.kind === "lend" && <div className={rNew ? "sm:col-span-3" : "sm:col-span-6"}><label className={lbl} htmlFor={fid("due")}>{t["fin.k.dueOpt"]}</label><DateField id={fid("due")} className={fld} value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></div>}
              {recvOver && <p role="alert" className="sm:col-span-6 text-xs font-bold text-red-800">{t[form.kind === "unpaid" ? "fin.k.unpaidOver" : "fin.k.recvOver"].replace("{d}", fmt.money.format(recvLeft!))}</p>}
              {tNewTrust && (
                <div className="sm:col-span-6"><label className={lbl} htmlFor={fid("nt")}>{t["fin.k.trustName"]}</label><input id={fid("nt")} className={fld} maxLength={40} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></div>
              )}
              {form.kind === "trustIn" && !form.editing && (
                <label className="sm:col-span-6 flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={form.already} onChange={(e) => setForm({ ...form, already: e.target.checked })} />
                  <span>{t["fin.k.trustAlready"]}{form.already && <span className="block text-xs text-umber">{t["fin.k.trustAlreadyNote"]}</span>}</span>
                </label>
              )}
              {trustOver && trustTarget && <p role="alert" className="sm:col-span-6 text-xs font-bold text-red-800">{t["fin.k.trustOver"].replace("{d}", fmt.money.format(trustTarget.amount + trustBack))}</p>}
              {form.kind === "credit" && (
                <>
                  <div className="sm:col-span-3">
                    <label className={lbl} htmlFor={fid("liab")}>{t["fin.c.liab"]}</label>
                    <Select id={fid("liab")} className={`${fld} ${form.liab ? "" : EMPTY}`} value={form.liab} onChange={(e) => setForm({ ...form, liab: e.target.value, ...(e.target.value === "new" ? { liabGroup: "paylater" as LiabilityGroup } : {}) })}>
                      <option value="">{t["fin.pickPos"]}</option>
                      {posOptions(liabOpt)}
                      <option value="new">{t["fin.c.newPos"]}</option>
                    </Select>
                  </div>
                  {cNewLiab && newLiabFields()}
                  <label className="sm:col-span-6 flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={form.cls === "productive"} onChange={(e) => setForm({ ...form, cls: e.target.checked ? "productive" : "consumptive" })} />
                    <span>{t["fin.c.asAsset"]}</span>
                  </label>
                  {form.cls === "productive" && (
                    <div className="sm:col-span-6">
                      <label className={lbl} htmlFor={fid("ag")}>{t["fin.c.assetGroup"]}</label>
                      <Select id={fid("ag")} className={fld} value={form.assetGroup} onChange={(e) => setForm({ ...form, assetGroup: e.target.value as AssetGroup })}>
                        {ASSET_GROUPS.map((g) => <option key={g} value={g}>{t[G_LABEL[g]]}</option>)}
                      </Select>
                    </div>
                  )}
                  {/* jadwal cicilan OPSIONAL (kosong semua = tanpa jadwal) */}
                  <details className="rounded-lg sm:col-span-6 border border-fog">
                    <summary className="cursor-pointer px-2 py-1.5 text-sm text-umber">{t["fin.c.planOpt"]}</summary>
                    <div className="grid gap-3 p-2 sm:grid-cols-6">
                      {planFields}
                      {cPrincipal > 0 && cSched && !cPlanIncomplete && (
                        <div className="rounded-lg sm:col-span-6 border border-fog bg-fog/20 p-2 text-xs tabular-nums">
                          <p>
                            {t["fin.c.totalPay"]}: <b>{fmt.money.format(cPlan.totalPay)}</b> · {t["fin.c.totalInterest"]}: <b className={cPlan.shortfall ? "text-red-800" : ""}>{fmt.money.format(cPlan.totalInterest)}</b>
                            {cPlan.ok && <> · {t["fin.c.interestMonth"]}: <b>{fmt.money.format(cPlan.interestParts[0])}</b></>}
                          </p>
                          {cPlan.ok && cPlan.dues.length > 0 && (
                            <p className="mt-1 text-umber">
                              {t["fin.c.schedule"]}: {cPlan.principalParts.map((pp, i) => `${cPlan.dues[i]} (${fmt.money.format(pp + cPlan.interestParts[i])})`).join(" · ")}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </details>
                </>
              )}
              {form.kind === "pay" && form.to && (
                <>
                  {payPlans.length >= 1 && (
                    <div className="sm:col-span-6">
                      <label className={lbl} htmlFor={fid("plan")}>{t["fin.p.plan"]}</label>
                      <Select id={fid("plan")} className={`${fld} ${form.planTx ? "" : EMPTY}`} value={form.planTx} onChange={(e) => setForm({ ...form, planTx: e.target.value, ...autofill(form.to, e.target.value) })}>
                        <option value="">{t["fin.p.noPlan"]}</option>
                        {payPlans.map((p) => <option key={p.id} value={p.id}>{p.date} · {isPurchase(p) ? p.note || p.category || p.credit?.source : [t["fin.k.borrow"], p.note].filter(Boolean).join(" · ")} · {fmt.money.format(p.amount)}</option>)}
                      </Select>
                      {!form.planTx && payPlans.some((p) => !isPurchase(p)) && <p className="mt-1 text-xs text-umber">{t["fin.p.pickLoan"]}</p>}
                    </div>
                  )}
                  {(() => {
                    const plan = all.find((x) => x.id === form.planTx);
                    const st = plan ? planStatus(plan, all) : null;
                    return st?.tenor ? (
                      <p className="sm:col-span-6 -mb-1 text-xs text-umber">
                        {st.next ? t["fin.p.next"].replace("{x}", String(st.next.k + 1)).replace("{n}", String(st.tenor)).replace("{d}", st.next.due) : t["fin.p.done"]}
                      </p>
                    ) : null;
                  })()}
                  {/* Pokok · Bunga · Denda · Kuantitas satu baris (Bayar utang tidak punya kolom Jumlah) */}
                  <div className={`sm:col-span-6 grid grid-cols-2 sm:grid-cols-4 q-four ${compact ? "gap-2" : "gap-4"}`}>
                    <div><label className={lbl} htmlFor={fid("pp")}>{t["fin.p.principal"]}</label><RupiahInput id={fid("pp")} className={fld} value={form.principal} onChange={(v) => setForm({ ...form, principal: v })} /></div>
                    <div><label className={lbl} htmlFor={fid("pi")}>{t["fin.p.interest"]}</label><RupiahInput id={fid("pi")} className={fld} value={form.interest} onChange={(v) => setForm({ ...form, interest: v })} /></div>
                    <div><label className={lbl} htmlFor={fid("pf")}>{t["fin.p.fee"]}</label><RupiahInput id={fid("pf")} className={fld} value={form.fee} onChange={(v) => setForm({ ...form, fee: v })} /></div>
                    {qtyEl("")}
                  </div>
                  <p className="sm:col-span-6 -mt-1 text-xs tabular-nums">{t["fin.p.total"]}: <b>{fmt.money.format(formAmount)}</b></p>
                </>
              )}
              {(form.kind === "pay" || form.kind === "out" || form.kind === "transfer" || form.kind === "lend" || form.kind === "trustOut") && fromPosCash != null && formAmount > fromPosCash && (
                <p role="alert" className="sm:col-span-6 -mt-2 text-xs font-bold text-red-800">{t["fin.k.lowCash"].replace("{d}", fmt.money.format(fromPosCash))}</p>
              )}
              {form.kind !== "credit" && ((missingPos && touched) || overpay) && (
                <p role="alert" className="sm:col-span-6 -mt-2 text-xs font-bold text-red-800">
                  {missingPos ? t["fin.k.needPos"] : t["fin.k.overpay"].replace("{d}", fmt.money.format(payTarget!.amount))}
                </p>
              )}
              {(form.kind === "credit" || (borrow && cPrincipal > 0)) && cSched && !cPlanIncomplete && cPlan.shortfall && (
                <p role="alert" className="sm:col-span-6 -mt-2 text-xs font-bold text-red-800">{t[borrow ? "fin.k.errShortLoan" : "fin.c.errShort"]}</p>
              )}
              {form.kind === "credit" && cPlanIncomplete && (
                <p role="alert" className="sm:col-span-6 -mt-2 text-xs font-bold text-red-800">{t["fin.c.needPlanAll"]}</p>
              )}
              {form.kind === "credit" && cCls === "consumptive" && cPrincipal > 0 && !speller.canon(form.category) && (
                <p role="alert" className="sm:col-span-6 -mt-2 text-xs font-bold text-red-800">{t["fin.c.needCat"]}</p>
              )}
              {form.kind === "pay" ? (
                <>
                  {catEl("sm:col-span-6")}
                  {noteEl("sm:col-span-6")}
                </>
              ) : borrow ? (
                noteEl("sm:col-span-6")
              ) : (
                // Keterangan satu baris penuh · lalu Kategori · Jumlah · Kuantitas sebaris (panel samping: lihat .form-compact di globals.css)
                <div className={`sm:col-span-6 grid sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_5rem] ${compact ? "gap-2" : "gap-4"} q-line`}>
                  {noteEl("q-wide sm:col-span-3")}
                  {catEl("q-full")}
                  <div onBlur={() => { if (form.kind === "credit" && !form.amount.trim()) setForm(withAutoAmt({ ...form, amtAuto: true })); }}><label className={lbl} htmlFor={fid("amt")}>{t["fin.amount"]}{form.kind === "credit" && form.amtAuto && cPrincipal > 0 && <span className="text-olive"> · {t["fin.c.amtAuto"]}</span>}</label><RupiahInput id={fid("amt")} className={fld} value={form.amount} onChange={(v) => setForm({ ...form, amount: v, amtAuto: false })} placeholder="50000" />{form.kind === "credit" && form.amtAuto && cPrincipal > 0 && <p className="mt-0.5 text-xs text-umber">{t["fin.c.amtAutoHint"]}</p>}</div>
                  {qtyEl("")}
                </div>
              )}
              {compact ? (
                // panel samping: Invoice (jarang dipakai saat catat cepat) dilipat
                <details className="sm:col-span-6 q-full" open={!!form.invoice}>
                  <summary className="cursor-pointer select-none text-xs text-link">{lang === "id" ? "Detail lainnya (invoice)" : "More details (invoice)"}</summary>
                  <div className="mt-2 grid gap-2">
                    <div><label className={lbl} htmlFor={fid("inv")}>{t["fin.invoice"]}</label><InvoiceField id={fid("inv")} className={fld} value={form.invoice} onChange={(v) => setForm({ ...form, invoice: v })} t={t} /></div>
                  </div>
                </details>
              ) : (
                  <div className="sm:col-span-6"><label className={lbl} htmlFor={fid("inv")}>{t["fin.invoice"]}</label><InvoiceField id={fid("inv")} className={fld} value={form.invoice} onChange={(v) => setForm({ ...form, invoice: v })} t={t} /></div>
              )}
            </div>
            {/* AKSI: form Jurnal Umum → tepat di bawah isian, di HP menempel di dasar layar (rata kanan, "Lengkapi dulu" di kirinya); panel samping → tombol selebar form */}
            <div className={compact ? "mt-2" : "mt-5 flex items-center justify-end gap-4 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:mt-auto max-md:border-t max-md:border-fog max-md:bg-paper max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"}>
              {!formOk && !compact && (
                <p className="text-right text-xs text-umber" data-missing>{t["fin.need.prefix"]} <b className="text-ink">{missing.map((k) => t[k]).join(" · ")}</b></p>
              )}
              <button type="submit" disabled={!formOk} title={formOk ? undefined : `${t["fin.need.prefix"]} ${missing.map((k) => t[k]).join(", ")}`} className={`btn btn-brass justify-center ${compact ? "w-full" : "min-w-36"}`}>{t[editOrig ? "fin.e.save" : "fin.save"]}</button>
              {!formOk && compact && (
                <p className="mt-1 text-right text-xs text-umber" data-missing>{t["fin.need.prefix"]} <b className="text-ink">{missing.map((k) => t[k]).join(" · ")}</b></p>
              )}
            </div>
            </form>
          </section>
    );
  };
  /** aksi tips: buka tab yang sesuai di BULAN BERJALAN, lalu gulir ke bagian [data-shot] bila ada */
  const tipAction = (tip: Tip) => {
    if (!tip.action) return;
    setYm(thisMonth);
    if (tip.action.tab === "wealth") setWealthPart("assets");
    setTab(tip.action.tab);
    const shot = tip.action.shot;
    if (shot) for (const ms of [80, 300, 700]) setTimeout(() => document.querySelector(`[data-shot="${shot}"]`)?.scrollIntoView({ block: "start" }), ms);
  };

  /** dari halaman Belajar: buka Panduan/Glosarium; bila ada bagian, gulir ke bagian itu setelah tab tergambar.
   *  Gambar screenshot di atas bagian itu baru termuat SESUDAH digulir dan mendorong isi ke bawah → gulir langsung (tanpa animasi)
   *  lalu ulangi beberapa kali selama ±1,5 dtk; berhenti lebih awal bila pengguna sudah menggulir sendiri. */
  /** Titik morph sebuah tautan: di halaman Belajar, dan pasangannya di Panduan/Glosarium. */
  const learnSpot = (d: DocLink) => document.querySelector<HTMLElement>(`[data-doc="${d.kind}-${d.section ?? d.target}"]`);
  const docSpot = (d: DocLink) => document.querySelector<HTMLElement>(d.section ? `#guide-${d.section} ${d.kind === "shot" ? "[data-doc-shot]" : "h3"}` : "main h1");
  const openDoc = (d: DocLink) => {
    lastDoc.current = d;
    let last: number | null = null;
    const scroll = () => {
      const el = document.getElementById(`guide-${d.section}`);
      const m = document.querySelector("main");
      if (!el || !m) return;
      if (last != null && Math.abs(m.scrollTop - last) > 4) return; // pengguna menggulir sendiri → jangan ditarik
      el.scrollIntoView({ block: "start" });
      last = m.scrollTop;
    };
    morph(d.kind, learnSpot(d), async () => {
      await goTab(d.target);
      const spot = docSpot(d);
      if (!d.section) { document.querySelector("main")?.scrollTo(0, 0); return spot; }
      for (const ms of [60, 200, 450, 800, 1500]) setTimeout(scroll, ms);
      if (isMorphing() && spot) {
        // gambar sampai bagian ini harus sudah punya tinggi supaya morph mendarat di tempat yang benar; paling lama 400 ms
        const imgs = [...document.querySelectorAll<HTMLImageElement>("main img")].filter((i) => spot.contains(i) || i.compareDocumentPosition(spot) & Node.DOCUMENT_POSITION_FOLLOWING);
        await Promise.race([
          Promise.all(imgs.map((i) => { i.loading = "eager"; return i.decode().catch(() => {}); })),
          new Promise((r) => setTimeout(r, 400)),
        ]);
      }
      scroll();
      return spot;
    });
  };
  const closeDoc = () => {
    const d = lastDoc.current;
    const from = d && docSpot(d);
    const r = from?.getBoundingClientRect();
    morph(d?.kind ?? "title", r && r.bottom > 0 && r.top < window.innerHeight ? from : null, async () => {
      await goTab("learn");
      const spot = d && learnSpot(d);
      if (d?.section) spot?.scrollIntoView({ block: "center" });
      else document.querySelector("main")?.scrollTo(0, 0);
      return spot;
    });
  };
  // PINDAH VAULT / KE MENU UTAMA: perubahan terakhir harus tersimpan dulu; kalau gagal, tetap di vault ini supaya tidak hilang
  const cannotLeave = (e: Error) => void ask({ title: lang === "id" ? "Belum bisa pindah" : "Can't leave yet", body: e.message, yes: "OK", notice: true });
  const flushFirst = async () => {
    if ((await (window as unknown as { __moneteaFlush?: () => Promise<boolean> }).__moneteaFlush?.()) === false) throw new Error(t["fin.unsaved"]);
  };
  const leave = async (to: string, go: () => Promise<unknown>) => {
    try {
      await flushFirst();
      await screenSwitch(vault?.name ?? BRAND, to, go);
    } catch (e) { cannotLeave(e as Error); }
  };
  // HALAMAN EKSPOR: halaman ini disembunyikan (bukan dilepas, supaya letak dan isian tetap) dan diganti halaman Ekspor. Punya riwayat sendiri: tombol Kembali HP/browser menutupnya.
  const showExport = (open: boolean) => {
    const names = [vault?.name ?? BRAND, t["fin.x.title"]];
    return screenSwitch(names[open ? 0 : 1], names[open ? 1 : 0], () => { flushSync(() => setExportOpen(open)); screenReady(); });
  };
  const openExport = () => { window.history.pushState({ ...window.history.state, monetea: "export" }, ""); void showExport(true); };
  const toMainMenu = () => void leave(MAIN_MENU[lang], async () => { await vaultApi.close(); navigate("/"); });
  // lewat "/" supaya halaman ini dimuat ulang dari nol dengan data vault baru (HomePage langsung meneruskan ke vault yang terbuka)
  const toVault = (v: RecentVault) => void leave(v.name, async () => { await vaultApi.open(v.path); navigate("/", { replace: true }); });
  const submitRename = async (e: FormEvent) => {
    e.preventDefault();
    try { setVault((await vaultApi.rename(rename ?? "")).current); setRename(null); } catch (err) { setRenameErr((err as Error).message); }
  };
  const moveFolder = async () => {
    const parent = await desktop?.pickFolder(lang === "id" ? "Pilih folder tujuan" : "Choose the destination folder");
    if (!parent || !vault) return;
    const sep = vault.path.includes("\\") ? "\\" : "/";
    const to = `${parent.replace(/[\\/]+$/, "")}${sep}${vault.path.split(/[\\/]/).pop()}`;
    if (!(await ask({ title: lang === "id" ? "Pindahkan folder vault?" : "Move the vault folder?", body: lang === "id" ? `Dari: ${vault.path}\nKe: ${to}` : `From: ${vault.path}\nTo: ${to}`, yes: lang === "id" ? "Pindahkan" : "Move" }))) return;
    const app = document.getElementById("root")!;
    app.inert = true; // selama berkas dipindah, jangan ada yang berubah
    try {
      await flushFirst();
      const r = await vaultApi.move(parent);
      setVault(r.current);
      void ask({ title: lang === "id" ? "Vault sudah dipindah" : "Vault moved", yes: "OK", notice: true, body: r.leftover
        ? (lang === "id" ? `Semua isi sudah aman di ${r.current.path}, tapi folder lama tidak bisa dihapus otomatis. Hapus sendiri: ${r.leftover}` : `Everything is safe in ${r.current.path}, but the old folder could not be deleted automatically. Delete it yourself: ${r.leftover}`)
        : r.current.path });
    } catch (e) { void ask({ title: lang === "id" ? "Vault tidak dipindah" : "Vault not moved", body: (e as Error).message, yes: "OK", notice: true }); } finally { app.inert = false; }
  };
  // halaman yang isinya ikut bulan terpilih; Dasbor sudah punya gerakannya sendiri di grafik dan angkanya
  const monthly = ["cashflow", "wealth", "invest", "goals", "ledger"].includes(tab);
  const storage: StorageItem[] = [
    // Simpan langsung: status tersimpan/belum tetap terlihat di title bar
    { label: t["fin.save"], hint: "Ctrl+S", disabled: status === "stale" || status === "loading", onClick: saveNow },
    { label: t["fin.export"], onClick: openExport },
    { label: t["fin.cf.confirmAll"], hint: pendingKeys.length ? String(pendingKeys.length) : undefined, disabled: pendingKeys.length === 0, onClick: () => confirmKeys(pendingKeys) },
    ...(desktop && vault && folderVault(vault.path) ? [{ label: lang === "id" ? "Buka folder vault" : "Open vault folder", onClick: () => void desktop!.revealFolder(vault.path) }] : []),
    { label: lang === "id" ? "Ganti nama vault…" : "Rename vault…", hint: vault?.name, onClick: () => { setRenameErr(""); setRename(vault?.name ?? ""); } },
    // vault di dalam browser (HP) tidak punya folder
    ...(desktop && vault && folderVault(vault.path) ? [{ label: lang === "id" ? "Pindahkan folder vault…" : "Move vault folder…", onClick: () => void moveFolder() }] : []),
    { label: lang === "id" ? "Ganti vault…" : "Switch vault…", onClick: () => void vaultApi.state().then((s) => setVaultList(s.recent)).catch(cannotLeave) },
  ];
  return (
    <>
    {exportOpen && <ExportPage t={t} lang={lang} currentTab={(EXPORT_TABS as readonly string[]).includes(tab) ? (tab as ExportTab) : "dashboard"} month={month} monthLabel={fmt.monthYear.format(ymDate(month))} build={buildExport} onExport={runExport} onClose={() => void showExport(false)} />}
    <div className={exportOpen ? "hidden" : "contents"}>
    <Shell
      tabs={TABS.filter((id) => !DOC_TABS.includes(id) && !TOOL_TABS.includes(id)).map((id) => ({ id, label: t[TAB_LABEL[id]], icon: id === "drive" && vault ? <><span className="md:hidden"><DeviceSyncBadge variant="icon" active={tab === "drive"} saveStatus={status} path={vault.path} lang={lang} refreshKey={`${status}|${tab}`} /></span><span className="max-md:hidden">{TAB_ICON.drive}</span></> : TAB_ICON[id], badge: id === "invest" ? "Beta" : undefined }))}
      tools={TOOL_TABS.map((id) => ({ id, label: t[TAB_LABEL[id]], icon: TAB_ICON[id] }))}
      docs={DOC_TABS.map((id) => ({ id, label: t[TAB_LABEL[id]], icon: TAB_ICON[id] }))}
      docsLabel={t["fin.tab.learn"]}
      active={tab}
      onTab={(id) => changeTab(id as Tab)}
      // sidebar kanan = Saran untukmu (toggle di title bar; titik merah bila ada saran penting). Simpan ada di halaman Storage & Backup (Ctrl+S).
      aside={
        <TipsPanel lang={tipsLang} tips={shownTips} hiddenCount={hiddenNow} onDismiss={hideTip} onRestore={restoreTips} onAction={tipAction} onClose={toggleTips}>
          {nowData && (
            <NowPanel
              lang={tipsLang}
              today={todayIso}
              data={nowData}
              money={(n) => fmt.money.format(n)}
              monthShort={(iso) => fmt.monthShort.format(ymDate(iso.slice(0, 7)))}
              monthLabel={(m) => `${fmt.monthShort.format(ymDate(m))} ${m.slice(0, 4)}`}
              onOpen={openFromPanel}
              quickForm={tab === "ledger" || narrow ? undefined : txForm(true)}
            />
          )}
        </TipsPanel>
      }
      asideOpen={tipsOpen}
      onAsideToggle={toggleTips}
      asideLabel={(tipsLang === "id" ? "Saran untukmu" : "For you") + (urgentTips ? (tipsLang === "id" ? ` — ${urgentTips} penting` : ` — ${urgentTips} important`) : "")}
      asideBadge={urgentTips > 0}
      vaultName={vault?.name}
      onBrand={toMainMenu}
      brandLabel={MAIN_MENU[lang]}
      status={
        <>
          {/* tersimpan = cukup ikon; tulisannya muncul sebentar setelah Ctrl+S, dan selalu saat ada masalah */}
          {status !== "loading" && (
            <span role="status" title={[t[status === "ok" ? "fin.saved" : status === "stale" ? "fin.stale" : "fin.unsaved"], vault?.name].filter(Boolean).join(" · ")} className={`flex h-7 min-w-7 items-center justify-center gap-1 px-1 text-xs ${status === "ok" ? "text-umber" : "font-bold text-red-800"}`}>
              <LineIcon name={status === "ok" ? "check" : "alert"} size={16} />
              <span className={status !== "ok" || savedFlash ? "" : "sr-only"}>{(status === "ok" ? { en: "Saved", id: "Tersimpan" } : status === "stale" ? { en: "File changed elsewhere, reload", id: "File berubah di tempat lain, muat ulang" } : { en: "Not saved", id: "Belum tersimpan" })[lang]}</span>
            </span>
          )}
          {vault && <DeviceSyncBadge path={vault.path} lang={lang} refreshKey={`${status}|${tab}`} onOpen={() => setTab("drive")} />}
        </>
      }
      sidebar={
        <>
          <SideSection title={{ en: "Calendar", id: "Kalender" }[lang]}>
            <MiniCalendar
              month={month}
              locale={loc}
              todayIso={todayIso}
              selected={form.date || todayIso}
              marked={calMarks}
              onMonth={(v) => shiftDay(() => setYm(v === thisMonth ? null : v), monthly)}
              onPick={(d) => shiftDay(() => { setForm((f) => withDate(f, d)); setYm(d.slice(0, 7) === thisMonth ? null : d.slice(0, 7)); }, monthly)}
              labels={{ prevYear: t["tl.prevYear"], nextYear: t["tl.nextYear"], prevMonth: t["fin.prevMonth"], nextMonth: t["fin.nextMonth"] }}
            />
          </SideSection>
          {(() => {
            const day = form.date || todayIso;
            const rows = all.filter((x) => x.date === day);
            const inSum = rows.reduce((s, x) => s + incomeOf(x), 0);
            const outSum = rows.reduce((s, x) => s + expenseOf(x), 0);
            // tanda ikut aturan pengeluaran (isSpend, ikut cara hitung utang), sama dengan daftar Buku Kas
            const spendK = isSpend;
            const sign = (x: FinanceTx) => (x.type === "in" ? "+" : spendK(x) ? "−" : "⇄");
            const tone = (x: FinanceTx) => (x.type === "in" ? "text-olive" : spendK(x) ? "text-red-800" : "text-umber");
            const name = (x: FinanceTx) => [x.category, x.note].filter(Boolean).join(" · ") || flowText(x) || t[KIND_LABEL[kindOf(x, liabSet, trustSet, recvSet)]];
            const dayFmt = new Intl.DateTimeFormat(loc, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
            const L = (v: Record<typeof lang, string>) => v[lang];
            return (
              // Ringkasan MENGISI ruang di antara Kalender (atas) dan Pasar (bawah); hanya DAFTAR transaksinya yang di-scroll
              <SideSection className="flex min-h-40 !shrink flex-1 flex-col" title={`${L({ en: "Summary", id: "Ringkasan" })} · ${dayFmt.format(Date.parse(`${day}T00:00:00Z`))}`}>
                <div className="flex min-h-0 flex-1 flex-col px-4 text-sm">
                  {rows.length === 0 ? (
                    <div data-day-rows><p className="text-umber">{L({ en: "No transactions", id: "Tidak ada transaksi" })}</p></div>
                  ) : (
                    <>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 tabular-nums">
                        <dt className="text-umber">{L({ en: "In", id: "Masuk" })}</dt><dd className={`text-right ${inSum ? "text-olive" : "text-umber"}`}>{inSum ? "+" : ""}<Roll>{fmt.money.format(inSum)}</Roll></dd>
                        <dt className="text-umber">{L({ en: "Out", id: "Keluar" })}</dt><dd className={`text-right ${outSum ? "text-red-800" : "text-umber"}`}>{outSum ? "−" : ""}<Roll>{fmt.money.format(outSum)}</Roll></dd>
                        <dt className="text-umber">{L({ en: "Net", id: "Bersih" })}</dt><dd className={`text-right font-semibold ${inSum - outSum < 0 ? "text-red-800" : ""}`}>{inSum === outSum ? "" : inSum < outSum ? "−" : "+"}<Roll>{fmt.money.format(Math.abs(inSum - outSum))}</Roll></dd>
                      </dl>
                      <ul className="-mx-4 mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto px-4 pt-2 shadow-[inset_0_1px_0_var(--color-fog)]" data-summary-list data-day-rows>
                        {rows.map((x) => (
                          <li key={x.id} className="flex items-baseline gap-2">
                            <span aria-hidden className={`w-3 shrink-0 text-center ${tone(x)}`}>{sign(x)}</span>
                            <span className="min-w-0 flex-1 truncate" title={name(x)}>{name(x)}</span>
                            <span className={`shrink-0 tabular-nums ${tone(x)}`}>{fmt.money.format(x.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </SideSection>
            );
          })()}
          {/* kurs Rupiah + harga emas & perak dunia (server/market.ts) */}
          <MarketWidget lang={lang} />
        </>
      }
    >
    {/* dialog di luar sidebar: sidebar bisa tertutup (laci di HP), dialog tetap harus tampil */}
    {rename !== null && (
      <Sheet wide title={lang === "id" ? "Ganti nama vault" : "Rename vault"} onClose={() => setRename(null)}>
        <form onSubmit={(e) => void submitRename(e)} className="space-y-3">
          <input className="field text-ink" aria-label={lang === "id" ? "Nama vault" : "Vault name"} data-autofocus maxLength={60} value={rename} onChange={(e) => setRename(e.target.value)} />
          {renameErr && <p role="alert" className="text-red-800">{renameErr}</p>}
          <p className="text-xs">{lang === "id" ? "Yang berubah hanya nama di Monetea. Nama foldernya tetap, supaya sinkronisasi Google Drive tidak terputus." : "Only the name in Monetea changes. The folder keeps its name so Google Drive sync stays connected."}</p>
          <div className="flex justify-end"><button type="submit" disabled={!rename.trim()} className="rounded-lg bg-brass px-4 py-2 font-semibold text-on-brass disabled:opacity-40">{lang === "id" ? "Simpan nama" : "Save name"}</button></div>
        </form>
      </Sheet>
    )}
    {vaultList && (
      <Sheet wide title={lang === "id" ? "Ganti vault" : "Switch vault"} onClose={() => setVaultList(null)}>
        <div role="listbox" onKeyDown={arrows} className="-mx-2">
          {vaultList.map((v) => {
            const here = v.path === vault?.path;
            return (
              <div key={v.path} role="presentation" className="flex items-center gap-1">
              <button type="button" role="option" aria-selected={here} data-autofocus={here || undefined} disabled={v.missing} title={v.path} className={`${OPTION} disabled:cursor-not-allowed disabled:opacity-60`} onClick={() => { setVaultList(null); if (!here) toVault(v); }}>
                <LineIcon name="vault" size={18} className="shrink-0 text-umber" />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${v.missing ? "line-through" : ""}`}>{v.name}</span>
                  <span className="block break-words text-xs text-umber">{v.missing ? (lang === "id" ? "Folder tidak ditemukan · " : "Folder not found · ") : ""}{v.path}</span>
                </span>
                {here && <LineIcon name="check" stroke={2.2} className="shrink-0 text-brass" />}
              </button>
              <OpenFolder path={v.path} name={v.name} lang={lang} disabled={v.missing} />
              </div>
            );
          })}
        </div>
        <FolderNote paths={vaultList.map((v) => v.path)} lang={lang} />
        <p className="mt-3 text-xs">{lang === "id" ? "Untuk membuat atau membuka vault lain, klik logo Monetea ke Menu Utama." : "To create or open another vault, click the Monetea logo to go to the Main Menu."}</p>
      </Sheet>
    )}
    <article>

      {/* saran isian bersama (Kategori/Item = list "cats", Sub-item = "dict-words") */}

      {tab === "dashboard" && (
        <>
          {pageHead("fin.tab.dashboard")}
          <DashGreeting
            lang={tipsLang}
            data={nowCore}
            money={(n) => fmt.money.format(n)}
          />

          {/* 1. diagram garis per tahun sejak data pertama */}
          <FinanceChart txs={all} month={month} />

          {/* 2–3. tren bulanan */}
          {trendTable("fin.incomeTrend", "in")}
          {trendTable("fin.outcomeTrend", "out")}

          {/* 4. ringkasan bulan terpilih: Pemasukan − Pengeluaran = Surplus/Defisit */}
          <section className="@container mt-10">
            {sectionHead(t["fin.summary"].replace("{month}", fmt.monthYear.format(ymDate(sMonth))), null)}
            <div className="grid divide-fog border border-fog bg-chrome divide-y rounded-2xl @xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @xl:divide-x @xl:divide-y-0">
              <dl className="p-4 text-sm tabular-nums">
                <div className="flex items-baseline justify-between gap-4 py-1"><dt className="text-umber">{t["fin.in"]}</dt><dd className="text-base font-medium"><Roll>{fmt.money.format(sIn)}</Roll></dd></div>
                <div className="flex items-baseline justify-between gap-4 py-1"><dt className="text-umber">{t["fin.out"]}</dt><dd className="text-base font-medium">{sOut > 0 ? "−" : ""}<Roll>{fmt.money.format(sOut)}</Roll></dd></div>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 border-t-[3px] border-double border-umber pt-3">
                  <dt className="font-semibold">{t[sNet > 0 ? "fin.surplus" : sNet < 0 ? "fin.deficit" : "fin.balanced"]}</dt>
                  <dd className={`font-display text-3xl font-bold max-md:text-2xl ${sNet < 0 ? "text-red-800" : ""}`}>{sNet < 0 ? "−" : ""}<Roll>{fmt.money.format(Math.abs(sNet))}</Roll></dd>
                  <dd className="w-full text-right text-xs text-umber">{t["fin.vsPrev"].replace("{d}", (sNet - prevNet >= 0 ? "+" : "−") + fmt.money.format(Math.abs(sNet - prevNet)))}</dd>
                </div>
              </dl>
              <dl className="content-center p-4">
                <dt className="text-xs text-umber">{t["fin.ratio"]}</dt>
                <dd className="text-lg font-medium tabular-nums">{sOut > 0 ? `${fmt.ratio.format(sIn / sOut)} : 1` : "—"}</dd>
                <dd className="text-xs text-umber">{t["fin.ratioNote"]}</dd>
              </dl>
            </div>
          </section>

          {/* 5. ringkasan pemasukan & pengeluaran per kategori bulan terpilih (vs rata-rata 3 bulan, tren 6 bulan) */}
          <CategorySummary
            t={t}
            txs={all}
            ym={sMonth}
            dict={spelling}
            locale={loc}
            money={(n) => fmt.money.format(n)}
            monthLabel={(m) => `${fmt.monthShort.format(ymDate(m))} ${m.slice(0, 4)}`}
          />

          {/* 6. neraca saldo (saldo akumulatif) tahun terpilih */}
          <section className="mt-10">
            {sectionHead(t["fin.balanceSheet"], yr)}
            <p className="mb-3 text-xs text-umber">{t[debtMode === "pay" ? "fin.balanceSheetNoteP" : "fin.balanceSheetNote"]}</p>
            <ScrollX>
              <table className="w-full text-sm tabular-nums max-md:text-xs md:min-w-[36rem]">
                <thead>
                  <tr className="bg-fog/30 text-right">
                    <th className="px-2 py-1.5 text-left max-md:px-1.5 max-md:py-1">{t["fin.month"]}</th>
                    <th className="px-2 max-md:hidden">{t["fin.opening"]}</th>
                    <th className="px-2 max-md:px-1.5">{t["fin.in"]}</th>
                    <th className="px-2 max-md:px-1.5">{t["fin.out"]}</th>
                    <th className="px-2 max-md:px-1.5">{t["fin.closing"]}</th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.map((r, i) => (
                    <tr key={i} className="border-t border-fog text-right">
                      <td className="px-2 py-1.5 text-left capitalize max-md:px-1.5 max-md:py-1"><span className="md:hidden">{fmt.monthShort.format(Date.UTC(yr, i, 1))}</span><span className="max-md:hidden">{fmt.monthYear.format(Date.UTC(yr, i, 1))}</span></td>
                      <td className="px-2 max-md:hidden">{tm(r.opening)}</td>
                      <td className="px-2 max-md:px-1.5">{r.income ? tm(r.income) : "—"}</td>
                      <td className="px-2 max-md:px-1.5">{r.expense ? tm(r.expense) : "—"}</td>
                      <td className={`px-2 font-semibold max-md:px-1.5 ${r.closing < 0 ? "text-red-800" : ""}`}>{tm(r.closing)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollX>
          </section>

          {/* 7–8. aset & kewajiban: rincian, perubahan, dan diagram batang per bulan */}
          {stockSection("asset")}
          {stockSection("liability")}
        </>
      )}

      {notice && (
        <p role="alert" className="rounded-lg mb-4 flex items-baseline justify-between gap-3 border border-red-800 bg-red-800/5 px-3 py-1.5 text-sm text-red-800">
          <span>{notice}</span>
          <button type="button" aria-label={t["fin.e.cancel"]} onClick={() => setNotice("")}>×</button>
        </p>
      )}
      {editPanel()}
      {payPlanPanel()}
      {tab === "cashflow" && <>{pageHead("fin.tab.cashflow")}{cashflowView()}</>}
      {tab === "wealth" && <>{pageHead("fin.tab.wealth")}{wealthView()}</>}
      {tab === "invest" && (() => { const every = new Map(fundPids(balances).map((pid) => [pid, fundBook(balances, all, pid, lastYm)!])); const books = new Map([...every].filter(([, b]) => b.months.at(-1)?.ym === lastYm)); /* tanpa pos yang sudah ditutup */ return (
        <>
          {pageHead("fin.tab.invest")}
          <InvestView
            report={investReport(series, all, month, every, todayIso)}
            fund={{
              today: todayIso, books,
              opening: (pid) => opening({ balances, txs: all }, pid), matchedAfter: (pid, ym) => matchedAfter(balances, pid, ym),
              manual: posAt(thisMonth).filter((p) => p.kind === "asset" && p.group === "investment" && !p.fund).map((p) => ({ pid: p.pid, label: posLabel(p) || "—", name: p.name, sub: p.sub, category: p.category, amount: p.amount, matures: p.matures ?? "", rate: p.rate ?? 0 })),
              cash: posAt(thisMonth).filter((p) => p.kind === "asset" && p.group === "current").map((p) => ({ pid: p.pid, name: p.name, label: posLabel(p), amount: p.amount })),
              apply: (fn) => {
                // data terbaru, bukan dari render ini: NAB bisa datang beberapa detik setelah halaman dibuka
                const L = latestRef.current;
                if (!L.txs || L.status === "stale") return "gone";
                const r = fn({ balances: L.balances, txs: L.txs });
                if (fundFailed(r)) return r.error;
                if (r.balances !== L.balances) setBalances(r.balances);
                if (r.txs !== L.txs) setTxs(r.txs);
                return null;
              },
            }}
            money={(n) => fmt.money.format(n)}
            monthLabel={(m) => `${fmt.monthShort.format(ymDate(m))} ${m.slice(2, 4)}`}
            dateLabel={(d) => new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`))}
            posName={(pid) => pidName.get(pid) ?? "—"}
            onOpenWealth={() => setTab("wealth")}
          />
        </>
      ); })()}
      {tab === "goals" && goalsView()}
      {tab === "drive" && <DrivePage lang={lang} storage={storage} />}
      {tab === "dictionary" && <>{pageHead("fin.tab.dictionary", false)}{dictionaryView()}</>}
      {tab === "learn" && <LearnView lang={lang} onOpen={openDoc} />}
      {tab === "guide" && <GuideView lang={lang} onBack={closeDoc} />}
      {tab === "glossary" && <GlossaryView lang={lang} onBack={closeDoc} />}

      {tab === "ledger" && (
        <>
          <div className="mt-6 mb-6 flex flex-wrap items-baseline justify-between gap-3 border-b border-fog pb-4">
            <h1 className="font-display text-3xl font-semibold">{t["fin.tab.ledger"]}</h1>
            <span className="text-sm capitalize text-umber">{fmt.monthYear.format(ymDate(month))}</span>
          </div>

          {/* HP: tombol jenis transaksi (ikon bulat + nama) → form muncul sebagai pop-up */}
          <div className="mb-6 grid grid-cols-4 gap-2 rounded-2xl border border-fog bg-chrome p-3 md:hidden" role="group" aria-label={t["fin.record"]}>
            {TX_TABS.map((tb) => {
              const tone = tb === "in" ? "text-olive" : tb === "transfer" ? "text-link" : "text-red-800";
              return (
                <button key={tb} type="button" onClick={() => openTxSheet(tb === "debt" ? "pay" : tb)} className="flex flex-col items-center gap-1.5 rounded-lg py-1 text-sm text-umber active:bg-hover">
                  <span className={`grid h-12 w-12 place-items-center rounded-full bg-chrome-2 ${tone}`}><TxTabIcon tab={tb} /></span>
                  <span className="line-clamp-2 max-w-full text-center text-xs leading-tight">{t[TX_TAB_LABEL[tb]]}</span>
                </button>
              );
            })}
          </div>

          {/* RINGKASAN (kiri, satu panel ±40 %) · CATAT TRANSAKSI (kanan, ±60 %) berdampingan di layar lebar; tinggi masing-masing mengikuti isinya */}
          {/* md: karena form Catat menutup layar di HP (fixed) */}
          <div className="mb-10 md:@container">
          <div className="grid items-start gap-8 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="min-w-0">
          <h2 className="mb-3 font-display text-lg font-semibold">{t["fin.j.monthSummary"]}</h2>
          <div className="divide-y divide-fog border border-fog bg-chrome rounded-2xl">
            <div className="p-4">
              <p className="text-xs text-umber">{t[cashNow != null ? "fin.cashNow" : "fin.balanceAll"]}</p>
              <p className={`font-display text-3xl font-bold tabular-nums ${(cashNow ?? balance) < 0 ? "text-red-800" : ""}`}><Roll>{fmt.money.format(cashNow ?? balance)}</Roll></p>
              {cashNow != null && <p className="text-xs text-umber">{t["fin.cashNowNote"]}</p>}
            </div>
            <div className="grid grid-cols-2 divide-x divide-fog">
              <div className="min-w-0 p-4"><p className="text-xs text-umber">{t["fin.incomeMonth"]}</p><p className="text-base font-medium tabular-nums text-olive"><Roll>{fmt.money.format(inc)}</Roll></p></div>
              <div className="min-w-0 p-4"><p className="text-xs text-umber">{t["fin.expenseMonth"]}</p><p className="text-base font-medium tabular-nums text-red-800"><Roll>{fmt.money.format(out)}</Roll></p></div>
            </div>
            {debtMode === "pay" ? (
              // SAAT BAYAR: utang dan paylater masing-masing (sisa akhir bulan, baru, pokok dibayar) + transfer kekayaan
              <>
              {debtSums.map((d) => (
              <div key={d.g} data-debt={d.g} className="space-y-1 p-4 text-sm text-umber">
                <p className="text-xs">{t[G_LABEL[d.g]]}</p>
                <p className="flex items-baseline justify-between gap-2"><span>{t["fin.dm.left"]}</span><span className="tabular-nums font-medium text-red-800"><Roll>{fmt.money.format(d.left)}</Roll></span></p>
                <p className="flex items-baseline justify-between gap-2"><span>{t["fin.dm.added"]}</span><span className="tabular-nums text-ink">+<Roll>{fmt.money.format(d.added)}</Roll></span></p>
                <p className="flex items-baseline justify-between gap-2"><span>{t["fin.dm.paid"]}</span><span className="tabular-nums text-ink">−<Roll>{fmt.money.format(d.paid)}</Roll></span></p>
              </div>
              ))}
              <div className="p-4 text-sm text-umber">
                <p className="flex items-baseline justify-between gap-2"><span>{t["fin.moveWealth"]}</span><span className="tabular-nums text-ink"><Roll>{fmt.money.format(moves.transfer)}</Roll></span></p>
              </div>
              </>
            ) : (
              <div className="space-y-1 p-4 text-sm text-umber">
                <p className="text-xs">{t["fin.moveMonth"]}</p>
                {debtSums.map((d) => <p key={d.g} className="flex items-baseline justify-between gap-2"><span>{t[G_LABEL[d.g]]}</span><span className="tabular-nums text-ink"><Roll>{fmt.money.format(d.moved)}</Roll></span></p>)}
                <p className="flex items-baseline justify-between gap-2"><span>{t["fin.moveWealth"]}</span><span className="tabular-nums text-ink"><Roll>{fmt.money.format(moves.transfer)}</Roll></span></p>
              </div>
            )}
            {/* per kategori bulan ini: pemasukan · pengeluaran */}
            <div className="grid divide-fog max-sm:divide-y sm:grid-cols-2 sm:divide-x">
              {(["in", "out"] as const).map((type) => {
                const rows = sumBy(inMonth, type, t["fin.noCat"]);
                const total = rows.reduce((s, [, v]) => s + v, 0);
                return (
                  <div key={type} className="min-w-0 p-4 text-xs">
                    <p className="mb-2 text-umber">{t[type === "out" ? "fin.byCatOut" : "fin.byCatIn"]}</p>
                    <CatList rows={rows} total={total} tone={type} lang={lang} money={(n) => fmt.money.format(n)} />
                    {rows.length > 1 && (
                      // garis ganda di atas jumlah akhir, seperti di buku kas
                      <p className={`mt-3 flex justify-between gap-2 border-t-[3px] border-double border-umber pt-2 font-semibold tabular-nums ${type === "in" ? "text-olive" : "text-red-800"}`}>
                        <span>{t["fin.debt.total"]}</span><span>{fmt.money.format(total)}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          </div>

          <div ref={txBox} className={txSheet ? "app-no-drag fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper px-4 md:static md:z-auto md:min-w-0 md:overflow-visible md:bg-transparent md:p-0" : "hidden min-w-0 flex-col md:flex"}>
            <div data-tx-head className="mb-3 flex items-center gap-3 max-md:h-14">
              <button type="button" aria-label={lang === "id" ? "Tutup" : "Close"} onClick={closeTxSheet} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink md:hidden">
                <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
              </button>
              <h2 className="font-display text-lg font-semibold max-md:text-2xl">{t[editOrig ? "fin.editTx" : "fin.record"]}</h2>
            </div>
            {txForm(false)}
          </div>
          </div>
          </div>

          {/* Jurnal Transaksi (dulu tab sendiri) */}
          {journalView()}
        </>
      )}
    </article>
    </Shell>
    </div>
    </>
  );
}
