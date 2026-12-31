// Validasi & perapian data keuangan (private/finance.json) sebelum ditulis. Murni (tanpa I/O) → dipakai saveFinance
// di admin-api.ts dan skrip uji (scripts/test-finance-credit.ts).
import { ASSET_GROUPS, LIABILITY_GROUPS } from "../src/lib/finance.ts";

/** angka berdesimal (unit & NAB reksadana), dibulatkan 6 angka di belakang koma */
const dec = (v: unknown, signed = false) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e12 && (signed || v >= 0) ? Math.round(v * 1e6) / 1e6 : undefined);
const money0 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e13 ? Math.round(v) : undefined);
/** credit (belanja dengan utang): klasifikasi wajib; jadwal & tautan opsional */
export function cleanCredit(raw: unknown): { credit?: Record<string, unknown> } {
  if (!raw || typeof raw !== "object") return {};
  const c = raw as Record<string, unknown>;
  const cls = c.cls === "consumptive" || c.cls === "productive" ? c.cls : "unclassified";
  const tenor = typeof c.tenor === "number" && Number.isInteger(c.tenor) && c.tenor >= 1 && c.tenor <= 600 ? c.tenor : undefined;
  const installment = money0(c.installment);
  return {
    credit: {
      cls,
      ...(typeof c.source === "string" && c.source.trim() ? { source: c.source.trim().slice(0, 40) } : {}),
      ...(tenor ? { tenor } : {}),
      ...(installment ? { installment } : {}),
      ...(typeof c.firstDue === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.firstDue) ? { firstDue: c.firstDue } : {}),
      ...(typeof c.assetPid === "string" && c.assetPid ? { assetPid: c.assetPid.slice(0, 40) } : {}),
      ...(c.ownLiab === true ? { ownLiab: true } : {}),
      ...(c.madeLiab === true ? { madeLiab: true } : {}),
      // jadwal TIDAK RATA: hanya baris sah (tanggal YYYY-MM-DD, jumlah bulat > 0), maks. 600, urut tanggal
      ...(() => {
        if (!Array.isArray(c.schedule)) return {};
        const rows = (c.schedule as unknown[])
          .map((r) => r as Record<string, unknown>)
          .filter((r) => r && typeof r.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.due) && money0(r.amount))
          .slice(0, 600)
          .map((r) => ({ due: r.due as string, amount: money0(r.amount) as number }))
          .sort((a, b) => a.due.localeCompare(b.due));
        return rows.length ? { schedule: rows } : {};
      })(),
    },
  };
}
/** split (bayar utang): pokok, bunga, denda ≥ 0 */
export function cleanSplit(raw: unknown): { split?: { principal: number; interest: number; fee: number } } {
  if (!raw || typeof raw !== "object") return {};
  const s = raw as Record<string, unknown>;
  const principal = money0(s.principal) ?? 0, interest = money0(s.interest) ?? 0, fee = money0(s.fee) ?? 0;
  return { split: { principal, interest, fee } };
}


export function cleanFinance(raw: unknown) {
  const list = Array.isArray((raw as { transactions?: unknown })?.transactions) ? ((raw as { transactions: unknown[] }).transactions) : [];
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const transactions = list
    .map((t) => t as Record<string, unknown>)
    .filter((t) => t && typeof t.id === "string" && typeof t.date === "string" && day.test(t.date) && (t.type === "in" || t.type === "out" || t.type === "transfer" || t.type === "debt") && typeof t.amount === "number" && Number.isFinite(t.amount) && t.amount > 0 && t.amount < 1e13)
    .map((t) => ({
      id: String(t.id).slice(0, 40),
      date: t.date as string,
      type: t.type as "in" | "out" | "transfer" | "debt",
      ...(typeof t.from === "string" && t.from ? { from: t.from.slice(0, 40) } : {}),
      ...(typeof t.to === "string" && t.to ? { to: t.to.slice(0, 40) } : {}),
      category: typeof t.category === "string" ? t.category.trim().slice(0, 60) : "",
      amount: Math.round(t.amount as number),
      note: typeof t.note === "string" ? t.note.trim().slice(0, 300) : "",
      // kolom format jurnal (opsional)
      ...(typeof t.ts === "string" && !Number.isNaN(Date.parse(t.ts)) ? { ts: t.ts } : {}),
      ...(typeof t.qty === "number" && Number.isFinite(t.qty) && t.qty > 0 ? { qty: Math.min(1e6, t.qty) } : {}),
      ...Object.fromEntries(
        (["account", "jagoPocket", "invoice", "platform", "bsiAccount"] as const)
          .filter((k) => typeof t[k] === "string" && (t[k] as string).trim())
          .map((k) => [k, (t[k] as string).trim().slice(0, k === "invoice" ? 500 : 80)]),
      ),
      // belanja dengan utang / bayar utang (lihat FinanceTx di src/lib/finance.ts)
      ...cleanCredit(t.credit),
      ...cleanSplit(t.split),
      ...(dec(t.units) !== undefined ? { units: dec(t.units) } : {}),
      ...(dec(t.unitsIn) !== undefined ? { unitsIn: dec(t.unitsIn) } : {}),
      ...(typeof t.yieldOf === "string" && t.yieldOf && t.type === "in" ? { yieldOf: t.yieldOf.slice(0, 40) } : {}),
      ...(typeof t.planTx === "string" && t.planTx ? { planTx: t.planTx.slice(0, 40) } : {}),
      ...(() => {
        const a = t.aside as Record<string, unknown> | undefined;
        return t.type === "transfer" && a && typeof a === "object" && typeof a.line === "string" && a.line ? { aside: { line: a.line.slice(0, 40), ...(a.back === true ? { back: true as const } : {}) } } : {};
      })(),
    }));
  // pos Wealth: baris definisi/perubahan per bulan (lihat BalanceItem di src/lib/finance.ts); kolom opsional = tidak diubah bulan itu
  const rawBal = Array.isArray((raw as { balances?: unknown })?.balances) ? ((raw as { balances: unknown[] }).balances) : [];
  const ymRe = /^\d{4}-\d{2}$/;
  const balances = rawBal
    .map((b) => b as Record<string, unknown>)
    .filter((b) => b && typeof b.id === "string" && typeof b.ym === "string" && ymRe.test(b.ym) && (b.kind === "asset" || b.kind === "liability"))
    .map((b) => {
      const kind = b.kind as "asset" | "liability";
      // daftar golongan SATU sumber dengan halaman (finance.ts) — golongan baru (mis. "trust" Dana titipan) tidak hilang saat disimpan
      const GROUPS: readonly string[] = kind === "asset" ? ASSET_GROUPS : LIABILITY_GROUPS;
      // saldo awal hasil rekonsiliasi boleh negatif (saldo akhir − mutasi bulan itu)
      const money = (k: string, signed = false) => {
        const v = b[k];
        return typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e14 && (signed || v >= 0) ? { [k]: Math.round(v) } : {};
      };
      const text = (k: string) => (typeof b[k] === "string" ? { [k]: (b[k] as string).trim().slice(0, 80) } : {});
      return {
        id: String(b.id).slice(0, 40),
        pid: typeof b.pid === "string" && b.pid ? b.pid.slice(0, 40) : String(b.id).slice(0, 40),
        ym: b.ym as string,
        kind,
        ...(b.removed === true ? { removed: true } : {}),
        ...(GROUPS.includes(b.group as string) ? { group: b.group as string } : {}),
        ...text("name"),
        ...text("sub"),
        ...text("category"),
        ...(kind === "asset"
          ? { ...money("amount", true), ...money("purchase"), ...money("current"), ...money("locked"), ...(typeof b.due === "string" && (b.due === "" || day.test(b.due)) ? { due: b.due } : {}), ...money("cost", true),
              ...(typeof b.fund === "string" && b.fund ? { fund: b.fund.slice(0, 40) } : {}),
              ...(typeof b.matures === "string" && (b.matures === "" || day.test(b.matures)) ? { matures: b.matures } : {}),
              ...(typeof b.rate === "number" && b.rate >= 0 && b.rate <= 100 ? { rate: b.rate } : {}),
              ...(typeof b.sharia === "boolean" ? { sharia: b.sharia } : {}),
              ...(dec(b.units, true) !== undefined ? { units: dec(b.units, true) } : {}),
              ...(dec(b.nav) ? { nav: dec(b.nav), navDate: typeof b.navDate === "string" && day.test(b.navDate) ? b.navDate : "" } : {}) }
          : { ...money("total", true), ...money("installment"), ...money("paid", true) }),
      };
    });
  // anggaran Monthly Cash Flow (baris per bulan)
  const SECTIONS = ["active", "other", "fixed", "variable", "discretionary"];
  const rawBud = Array.isArray((raw as { budget?: unknown })?.budget) ? ((raw as { budget: unknown[] }).budget) : [];
  const budget = rawBud
    .map((b) => b as Record<string, unknown>)
    .filter((b) => b && typeof b.id === "string" && typeof b.ym === "string" && ymRe.test(b.ym) && SECTIONS.includes(b.section as string))
    .map((b) => ({
      id: String(b.id).slice(0, 40),
      ym: b.ym as string,
      section: b.section as string,
      item: typeof b.item === "string" ? b.item.trim().slice(0, 80) : "",
      sub: typeof b.sub === "string" ? b.sub.trim().slice(0, 80) : "",
      ...(typeof b.due === "string" && day.test(b.due) ? { due: b.due } : {}),
      qty: typeof b.qty === "number" && Number.isFinite(b.qty) && b.qty >= 0 ? Math.min(1e6, b.qty) : 1,
      price: typeof b.price === "number" && Number.isFinite(b.price) && b.price >= 0 ? Math.min(1e13, Math.round(b.price)) : 0,
      ...(typeof b.pos === "string" && b.pos ? { pos: b.pos.slice(0, 40) } : {}),
      ...(typeof b.key === "string" && b.key ? { key: b.key.slice(0, 40) } : {}),
      ...(b.removed === true ? { removed: true } : {}),
      ...(b.removed === true && b.ack === true ? { ack: true } : {}),
    }));
  // Kamus Ejaan (tab Dictionary): ejaan baku + varian
  const rawSp = Array.isArray((raw as { spelling?: unknown })?.spelling) ? ((raw as { spelling: unknown[] }).spelling) : [];
  const spelling = rawSp
    .map((e) => e as Record<string, unknown>)
    .filter((e) => e && typeof e.id === "string" && typeof e.word === "string")
    .slice(0, 2000)
    .map((e) => ({
      id: String(e.id).slice(0, 40),
      word: (e.word as string).replace(/\s+/g, " ").trim().slice(0, 80),
      aliases: (Array.isArray(e.aliases) ? e.aliases : []).filter((a): a is string => typeof a === "string" && !!a.trim()).slice(0, 30).map((a) => a.replace(/\s+/g, " ").trim().slice(0, 80)),
      ...(typeof e.note === "string" && e.note.trim() ? { note: e.note.trim().slice(0, 200) } : {}),
    }));
  // tagihan utang berjadwal (Cash Flow → Debt payments)
  const rawDue = Array.isArray((raw as { dues?: unknown })?.dues) ? ((raw as { dues: unknown[] }).dues) : [];
  const dues = rawDue
    .map((d) => d as Record<string, unknown>)
    .filter((d) => d && typeof d.id === "string" && typeof d.pid === "string" && d.pid && typeof d.due === "string" && day.test(d.due) && typeof d.amount === "number" && Number.isFinite(d.amount) && d.amount >= 0 && d.amount < 1e13)
    .slice(0, 5000)
    .map((d) => ({ id: String(d.id).slice(0, 40), pid: String(d.pid).slice(0, 40), due: d.due as string, amount: Math.round(d.amount as number) }));
  // Tujuan Keuangan (urutan = prioritas): nama + nominal wajib; keterangan, tenggat "YYYY-MM", tanggal tercapai opsional
  const rawGoal = Array.isArray((raw as { goals?: unknown })?.goals) ? ((raw as { goals: unknown[] }).goals) : [];
  const goals = rawGoal
    .map((g) => g as Record<string, unknown>)
    .filter((g) => g && typeof g.id === "string" && typeof g.name === "string" && g.name.trim() && typeof g.amount === "number" && Number.isFinite(g.amount) && g.amount > 0 && g.amount < 1e13)
    .slice(0, 500)
    .map((g) => ({
      id: String(g.id).slice(0, 40),
      name: (g.name as string).replace(/\s+/g, " ").trim().slice(0, 80),
      ...(typeof g.note === "string" && g.note.trim() ? { note: g.note.trim().slice(0, 120) } : {}),
      amount: Math.round(g.amount as number),
      ...(typeof g.target === "string" && /^\d{4}-\d{2}$/.test(g.target) ? { target: g.target } : {}),
      ...(typeof g.doneAt === "string" && day.test(g.doneAt) ? { doneAt: g.doneAt } : {}),
      createdAt: typeof g.createdAt === "string" && day.test(g.createdAt) ? g.createdAt : "",
      // sumber dana: pid pos aset pilihan
      ...((ids) => (ids.length ? { sources: ids } : {}))(Array.isArray(g.sources) ? [...new Set(g.sources.filter((s): s is string => typeof s === "string" && !!s).map((s) => s.slice(0, 40)))].slice(0, 50) : []),
    }));
  return { transactions, balances, budget, spelling, dues, goals };
}
