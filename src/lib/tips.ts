import {
  allocateActuals, budgetAt, cfBudgetTxs, cfType, isCashGroup, isPurchase, isReceivable, isTrust, monthOutlook, shiftYm, wealthSeries,
  type BalanceItem, type BudgetLine, type DebtDue, type FinanceTx, type OutlookBill, type Position, type SpellEntry,
} from "./finance";
import { setAside } from "./finance-aside";

/**
 * SARAN UNTUKMU — tips yang dibaca dari keadaan keuangan BULAN BERJALAN (bukan AI: aturan tetap + angka dari data, jalan offline).
 * Tiap aturan = templat; angka/nama/tanggal diisi dari data, jadi beberapa aturan menghasilkan banyak tips yang selalu relevan.
 * Urutan: urgent → warn → info → good. Tips UMUM (general) hanya muncul bila tidak ada tips keadaan.
 * `id` stabil & memuat bulan/objek → dipakai untuk "sembunyikan" (muncul lagi bila bulan/objek/angka penting berubah).
 * Memakai cara hitung utang aktif (configureDebt dipanggil lebih dulu oleh pemanggil).
 */

export type TipLevel = "urgent" | "warn" | "info" | "good" | "general";
/** ke mana tombol aksi membawa: tab + [data-shot] yang digulir ke layar (opsional) */
export type TipAction = { tab: "cashflow" | "ledger" | "wealth" | "dashboard"; shot?: string };
export type Tip = { id: string; level: TipLevel; text: string; action?: TipAction; actionLabel?: string };

export type TipInput = {
  lang: "en" | "id";
  /** hari ini "YYYY-MM-DD" (jam server) */
  today: string;
  txs: FinanceTx[];
  dues: DebtDue[];
  budget: BudgetLine[];
  dict: SpellEntry[];
  /** posisi Wealth bulan berjalan */
  positions: Position[];
  /** baris saldo Wealth (semua bulan) — untuk saran selisih saldo; tanpa ini saran itu dilewati */
  balances?: BalanceItem[];
  money: (n: number) => string;
  /** "7 Des" */
  dayMonth: (iso: string) => string;
  /** "November 2026" */
  monthName: (ym: string) => string;
  /** nama tagihan (lihat billName di FinancePage) */
  billName: (b: OutlookBill) => string;
};

export const LEVEL_ORDER: TipLevel[] = ["urgent", "warn", "info", "good", "general"];
/** batas "sisa aman per hari" yang dianggap mepet */
export const TIGHT_PER_DAY = 10_000;
/** batas porsi pengeluaran tidak teranggarkan yang memicu saran */
export const UNBUDGETED_SHARE = 0.2;

const GENERAL: { en: string; id: string }[] = [
  { en: "Build an emergency fund of at least 3× your monthly expenses before investing.", id: "Bangun dana darurat minimal 3× pengeluaran bulanan sebelum mulai berinvestasi." },
  { en: "Pay yourself first: move savings right after payday, not from what is left at month end.", id: "Bayar dirimu dulu: sisihkan tabungan tepat setelah gajian, bukan dari sisa di akhir bulan." },
  { en: "Avoid new paylater purchases while you still have debt — instalments quietly eat next month's income.", id: "Hindari belanja paylater baru selama masih punya utang — cicilan diam-diam memakan pemasukan bulan depan." },
  { en: "Pay off the debt with the highest fees or interest first; keep paying the minimum on the rest.", id: "Lunasi dulu utang dengan bunga/denda tertinggi; sisanya bayar minimal tepat waktu." },
  { en: "Record transactions on the day they happen — small purchases are the ones that slip away.", id: "Catat transaksi di hari itu juga — belanja kecil yang paling sering terlewat." },
  { en: "Irregular costs (skin care, service, gifts) are easier with a sinking fund: set aside a little every month.", id: "Biaya tak rutin (skin care, servis, kado) lebih ringan dengan sinking fund: sisihkan sedikit tiap bulan." },
  { en: "Wait 24 hours before buying anything you did not plan; most impulses fade by tomorrow.", id: "Tunggu 24 jam sebelum membeli yang tidak direncanakan; kebanyakan keinginan hilang besoknya." },
  { en: "Review subscriptions every few months and keep only the ones you use every week.", id: "Tinjau langganan tiap beberapa bulan; pertahankan yang benar-benar dipakai tiap minggu." },
  { en: "Compare your balance in the app with your bank app weekly — small gaps are easier to trace.", id: "Cocokkan saldo di aplikasi dengan m-banking tiap minggu — selisih kecil lebih mudah dilacak." },
  { en: "Give every rupiah of income a job in the budget, including savings and debt payments.", id: "Beri setiap rupiah pemasukan tugas di anggaran, termasuk tabungan dan bayar utang." },
  { en: "Keep a small self-reward in the budget — a plan with zero fun is the one that gets abandoned.", id: "Sisakan self-reward kecil di anggaran — rencana tanpa kesenangan biasanya cepat ditinggalkan." },
  { en: "Raise your savings whenever your income goes up, before your lifestyle catches up.", id: "Naikkan tabungan tiap pemasukan naik, sebelum gaya hidup ikut naik." },
  { en: "Side income works best when it has its own budget line, so you can see what it really adds.", id: "Penghasilan sampingan paling terasa bila punya baris anggaran sendiri, supaya kelihatan tambahannya." },
  { en: "Plan big yearly costs (holidays, school fees) as monthly amounts so they never surprise you.", id: "Rencanakan biaya tahunan besar (lebaran, biaya sekolah) sebagai cicilan bulanan supaya tidak mengejutkan." },
  { en: "Found money you forgot about is a correction, not income — fix the opening balance instead.", id: "Uang lama yang ketemu lagi itu koreksi, bukan pemasukan — ubah Saldo awal-nya saja." },
];

export function buildTips(x: TipInput): Tip[] {
  const { lang, today, txs, money } = x;
  if (!today) return [];
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const ym = today.slice(0, 7);
  const lines = budgetAt(x.budget, ym).lines;
  const { actual, unbudgeted, unbudgetedBy } = allocateActuals(lines, cfBudgetTxs(txs), ym, x.dict);
  const o = monthOutlook({ ym, today, txs, dues: x.dues, lines, actual, positions: x.positions, aside: setAside(x.budget, txs, ym, x.positions, x.dict) });
  const tips: Tip[] = [];
  const seeBills: Pick<Tip, "action" | "actionLabel"> = { action: { tab: "cashflow", shot: "cf-summary" }, actionLabel: L("See bills", "Lihat tagihan") };
  const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

  // tagihan dikelompokkan per tanggal + nama (mis. dua tagihan Kredivo di hari yang sama = satu tips)
  const grouped = new Map<string, { date: string; name: string; left: number; keys: string[] }>();
  for (const b of o.bills) {
    const name = x.billName(b);
    const k = `${b.date}|${name}`;
    const g = grouped.get(k) ?? { date: b.date, name, left: 0, keys: [] };
    g.left += b.left;
    g.keys.push(b.key);
    grouped.set(k, g);
  }

  // 1) tagihan TERLAMBAT
  for (const g of grouped.values()) {
    if (g.date >= today) continue;
    tips.push({
      id: `late:${g.keys.join("+")}`, level: "urgent",
      text: L(`${g.name} bill of ${money(g.left)} was due ${x.dayMonth(g.date)}. Pay it soon to avoid late fees.`, `Tagihan ${g.name} ${money(g.left)} jatuh tempo ${x.dayMonth(g.date)} sudah lewat. Bayar secepatnya supaya tidak kena denda.`),
      ...seeBills,
    });
  }

  // 1b) DANA TITIPAN lebih besar dari kas → sebagian uang titipan (mis. uang sekolah) sudah terpakai untuk keperluan pribadi
  if (o.trustHeld > 0 && o.cashOwn < o.trustHeld) {
    tips.push({
      id: `trust:${ym}`, level: "warn",
      text: L(`Money held for others (${money(o.trustHeld)}) is more than your cash (${money(o.cashOwn)}). ${money(o.trustHeld - o.cashOwn)} of it has been used for personal needs — set it aside again before it is due back.`, `Dana titipan (${money(o.trustHeld)}) lebih besar dari kas (${money(o.cashOwn)}). Sebanyak ${money(o.trustHeld - o.cashOwn)} sudah terpakai untuk keperluan pribadi — sisihkan lagi sebelum harus diserahkan.`),
      action: { tab: "wealth" }, actionLabel: L("Open Wealth", "Buka Kekayaan"),
    });
  }

  // 1c) PIUTANG yang tanggal janji bayarnya sudah tiba
  for (const p of x.positions) {
    if (!isReceivable(p) || !p.due || p.due > today || p.amount <= 0) continue;
    tips.push({
      id: `lent:${p.pid}:${p.due}`, level: "warn",
      text: L(`${p.name} promised to pay you back by ${x.dayMonth(p.due)}. Still owed to you: ${money(p.amount)}.`, `${p.name} berjanji membayar paling lambat ${x.dayMonth(p.due)}. Sisa piutangmu ${money(p.amount)}.`),
      action: { tab: "wealth" }, actionLabel: L("Open Wealth", "Buka Kekayaan"),
    });
  }

  // 2) SISA AMAN minus / mepet
  if (o.safe < 0) {
    tips.push({
      id: `short:${ym}`, level: "urgent",
      text: L(`You are ${money(-o.safe)} short of covering this month's bills and budget. Trim unspent budget or find extra income.`, `Uangmu kurang ${money(-o.safe)} untuk menutup semua tagihan dan anggaran bulan ini. Kurangi anggaran yang belum terpakai atau cari pemasukan tambahan.`),
      ...seeBills,
    });
  } else if (o.daysLeft > 0 && o.safe / o.daysLeft < TIGHT_PER_DAY) {
    const per = Math.floor(o.safe / o.daysLeft);
    tips.push({
      id: `tight:${ym}`, level: "warn",
      text: L(`Safe to spend is only about ${money(per)}/day until month end. Hold off on anything that is not essential.`, `Sisa aman cuma ≈ ${money(per)}/hari sampai akhir bulan. Tahan dulu belanja yang tidak wajib.`),
      ...seeBills,
    });
  }

  // 3) tagihan JATUH TEMPO ≤ 3 hari lagi
  for (const g of grouped.values()) {
    const d = days(today, g.date);
    if (d < 0 || d > 3) continue;
    tips.push({
      id: `soon:${g.keys.join("+")}`, level: "warn",
      text: d === 0
        ? L(`Due today: ${g.name} ${money(g.left)}.`, `Jatuh tempo hari ini: ${g.name} ${money(g.left)}.`)
        : L(`${d} day${d > 1 ? "s" : ""} until the ${g.name} bill of ${money(g.left)} (${x.dayMonth(g.date)}).`, `${d} hari lagi tagihan ${g.name} ${money(g.left)} (${x.dayMonth(g.date)}).`),
      ...seeBills,
    });
  }

  // 4) BELANJA PAYLATER baru bulan ini padahal masih punya utang
  const debtTotal = x.positions.filter((p) => p.kind === "liability" && !isTrust(p)).reduce((s, p) => s + p.amount, 0);
  for (const t of txs) {
    if (!t.date.startsWith(ym) || !isPurchase(t) || debtTotal <= 0) continue;
    tips.push({
      id: `paylater:${t.id}`, level: "warn",
      text: L(`New purchase on credit this month (${t.note || t.category} ${money(t.amount)}) while your debts total ${money(debtTotal)}. Hold off on new instalments until debts go down.`, `Ada belanja pakai utang bulan ini (${t.note || t.category} ${money(t.amount)}) padahal total utangmu ${money(debtTotal)}. Tahan dulu cicilan baru sampai utang berkurang.`),
      action: { tab: "ledger" }, actionLabel: L("Open General Journal", "Buka Jurnal Umum"),
    });
  }

  // 5) SALDO KAS DIKOREKSI TURUN → kemungkinan ada pengeluaran yang belum dicatat.
  //    Saldo kas menurut transaksi = saldo awal tiap pos + semua gerak transaksi (pemasukan, pengeluaran, transfer, utang, titipan).
  //    Bedanya dengan saldo nyata hanya berasal dari KOREKSI MANUAL di Kekayaan (baris saldo bulan berikutnya = `adjust`).
  //    Koreksi turun = uang keluar tanpa catatan. Koreksi naik tidak ditandai (bisa pemasukan lupa dicatat / pembulatan).
  //    (Dulu: pemasukan − pengeluaran vs kas → salah bila ada saldo awal, transfer ke aset non-kas, pinjaman, atau titipan.)
  const cashPos = x.positions.filter((p) => p.kind === "asset" && isCashGroup(p.group));
  if (cashPos.length && x.balances?.length) {
    const first = x.balances.reduce((m, b) => (b.ym < m ? b.ym : m), x.balances[0].ym);
    let adjust = 0;
    for (const ps of wealthSeries(x.balances, txs.filter((t) => t.date.slice(0, 7) <= ym), first, ym).values())
      for (const p of ps) if (p.kind === "asset" && isCashGroup(p.group)) adjust += p.adjust;
    const real = cashPos.reduce((s, p) => s + p.amount, 0);
    const expected = real - adjust;
    const gap = -adjust;
    if (gap > Math.max(10_000, Math.abs(expected) * 0.02)) {
      tips.push({
        id: `gap:${ym}:${Math.round(gap / 1000)}`, level: "warn",
        text: L(`By your transactions your cash should be ${money(expected)}, but the balances you entered in Wealth total ${money(real)} — ${money(gap)} less. Is some spending not recorded yet?`, `Menurut transaksimu, uang kas seharusnya ${money(expected)}, tapi saldo yang kamu isi di Kekayaan ${money(real)} — kurang ${money(gap)}. Mungkin ada pengeluaran yang belum dicatat?`),
        action: { tab: "wealth" }, actionLabel: L("Check Wealth", "Cek Kekayaan"),
      });
    }
  }

  // 6) pengeluaran TIDAK TERANGGARKAN besar → sarankan baris anggaran (maks. 2 kategori terbesar)
  const outLines = lines.filter((l) => cfType(l.section) === "out");
  const outActual = outLines.reduce((s, l) => s + (actual.get(l.id) ?? 0), 0) + unbudgeted.out;
  if (unbudgeted.out >= 50_000 && outActual > 0 && unbudgeted.out / outActual > UNBUDGETED_SHARE) {
    for (const u of unbudgetedBy.out.filter((u) => u.amount >= 25_000).slice(0, 2)) {
      tips.push({
        id: `unbud:${ym}:${u.category}`, level: "info",
        text: L(`${u.category} (${money(u.amount)} this month) has no budget line yet. Add one so it is tracked.`, `${u.category} (${money(u.amount)} bulan ini) belum punya baris anggaran. Tambahkan supaya terpantau.`),
        action: { tab: "cashflow" }, actionLabel: L("Open Cash Flow", "Buka Arus Kas"),
      });
    }
  }

  // 7) BULAN LALU KOSONG padahal sebelumnya ada catatan
  const prev = shiftYm(ym, -1);
  if (!txs.some((t) => t.date.startsWith(prev)) && txs.some((t) => t.date < `${prev}-01`)) {
    tips.push({
      id: `empty:${prev}`, level: "info",
      text: L(`${x.monthName(prev)} has no records at all. If some transactions slipped, add them so your reports stay complete.`, `${x.monthName(prev)} belum ada catatan sama sekali. Kalau ada transaksi yang terlewat, catat supaya laporanmu lengkap.`),
      action: { tab: "ledger" }, actionLabel: L("Open General Journal", "Buka Jurnal Umum"),
    });
  }

  // 8) APRESIASI: tagihan utang bulan ini sudah lunas semua · pengeluaran jauh di bawah laju anggaran
  if (o.hasDebtBills && o.billsLeft === 0) {
    tips.push({ id: `allpaid:${ym}`, level: "good", text: L("All of this month's debt bills are paid.", "Semua tagihan utang bulan ini sudah lunas.") });
  }
  const budgetOut = outLines.reduce((s, l) => s + l.qty * l.price, 0);
  const day = Number(today.slice(8, 10));
  if (o.isNow && day >= 7 && budgetOut > 0 && o.safe >= 0) {
    const spent = outActual / budgetOut;
    const pace = day / o.daysInMonth;
    if (spent < pace - 0.15) {
      tips.push({
        id: `pace:${ym}`, level: "good",
        text: L(`You have used ${Math.round(spent * 100)}% of your budget with ${Math.round(pace * 100)}% of the month gone.`, `Pengeluaranmu baru ${Math.round(spent * 100)}% dari anggaran, padahal bulan sudah berjalan ${Math.round(pace * 100)}%.`),
      });
    }
  }

  tips.sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level));
  return tips;
}

/** Tips umum (cadangan saat tidak ada tips keadaan): 3 tips, bergilir menurut tanggal supaya berganti tiap hari. */
export function generalTips(lang: "en" | "id", today: string, n = 3): Tip[] {
  if (!today) return [];
  const ym = today.slice(0, 7);
  const dayNo = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  return Array.from({ length: Math.min(n, GENERAL.length) }, (_, k) => {
    const i = (dayNo + k) % GENERAL.length;
    return { id: `gen:${ym}:${i}`, level: "general" as const, text: lang === "id" ? GENERAL[i].id : GENERAL[i].en };
  });
}
