import { changeRows, unfold } from "@/lib/unfold";
import { DateField } from "@/components/Picker";
import { ScrollX } from "@/components/ScrollX";
import { ask } from "@/lib/ask";
import { LineIcon } from "@/components/LineIcon";
import { Pop } from "../Pop";
import { Roll } from "../Roll";
import { TabMark } from "../TabMark";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { DictKey } from "@/lib/i18n";
import { parseRupiah } from "@/lib/finance";
import { RupiahInput } from "./RupiahInput";
import { GoalsCharts } from "@/components/finance/GoalsCharts";
import { InfoNote } from "@/components/finance/InfoNote";
import { useLang } from "@/components/i18n/lang-context";
import { FUND_GROUPS, moveGoal, planGoals, type Goal, type GoalFunds, type GoalRow, type GoalStatus } from "@/lib/finance-goals";

// Tab TUJUAN KEUANGAN: ringkasan kas bebas & surplus → tab Semua/Berjalan/Tercapai → toolbar (cari, filter status,
// ikutkan investasi) → tabel tujuan (prioritas, progres alokasi bertitik, status, target, tenggat, estimasi, perlu/bln).
// Hitungan murni ada di src/lib/finance-goals.ts.

type Props = {
  t: Record<DictKey, string>;
  money: (n: number) => string;
  /** "YYYY-MM" → "Feb 2027" */
  monthLabel: (ym: string) => string;
  /** label tanggal posisi, mis. "3 Des 2026" */
  asOf: string;
  thisMonth: string;
  todayIso: string;
  goals: Goal[];
  onChange: (goals: Goal[]) => void;
  /** kas dapat dipakai (Aset Lancar), tagihan & sisa anggaran bulan berjalan, investasi dapat dipakai */
  cash: { usable: number; bills: number; budget: number; inv: number };
  /** semua pos aset yang bisa dipilih sebagai sumber dana */
  funds: GoalFunds;
  surplus: { avg: number; months: string[]; values: number[] };
  /** ikutkan Investasi ke kas bebas (state di FinancePage supaya panel kanan ikut berubah) */
  useInv: boolean;
  onUseInv: (v: boolean) => void;
};

type TabId = "all" | "run" | "done";
const STATUSES: GoalStatus[] = ["covered", "ontrack", "off", "open", "done"];
const S_LABEL: Record<GoalStatus, DictKey> = { covered: "fin.g.s.covered", ontrack: "fin.g.s.ontrack", off: "fin.g.s.off", open: "fin.g.s.open", done: "fin.g.s.done" };
const S_DOT: Record<GoalStatus, string> = { covered: "bg-olive", ontrack: "bg-brass", off: "bg-red-800", open: "bg-umber", done: "bg-ink" };

const blankForm = { name: "", note: "", amount: "", target: "", sources: [] as string[] };

export function GoalsView({ t, money, monthLabel, asOf, thisMonth, todayIso, goals, onChange, cash, funds, surplus, useInv, onUseInv }: Props) {
  const { lang } = useLang();
  const [tab, setTab] = useState<TabId>("all");
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Record<GoalStatus, boolean>>({ covered: true, ontrack: true, off: true, open: true, done: true });
  const [menuOpen, setMenuOpen] = useState(false);
  const [rowMenu, setRowMenu] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // "new" | id tujuan | null
  const [form, setForm] = useState(blankForm);
  const [formErr, setFormErr] = useState(false);
  const [srcOpen, setSrcOpen] = useState<string[]>(["current"]); // golongan aset yang terbuka di pilihan sumber dana
  const [srcZero, setSrcZero] = useState<string[]>([]); // golongan yang pos kosongnya ditampilkan
  const [pick, setPick] = useState(false); // false = sisa kas, true = pilih aset sendiri
  const menuRef = useRef<HTMLDivElement>(null);

  // klik di luar menutup menu status & menu baris
  useEffect(() => {
    if (!menuOpen && !rowMenu) return;
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (menuOpen && menuRef.current && !menuRef.current.contains(el)) setMenuOpen(false);
      if (rowMenu && !el.closest("[data-row-menu]")) setRowMenu(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenuOpen(false); setRowMenu(null); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menuOpen, rowMenu]);

  // data terbaru: bisa berubah selama pop-up konfirmasi terbuka
  const latest = useRef({ goals, onChange });
  useEffect(() => { latest.current = { goals, onChange }; });

  const kas = cash.usable - cash.bills - cash.budget + (useInv ? cash.inv : 0);
  const rows = planGoals(goals, kas, surplus.avg, thisMonth, funds);
  const fundName = new Map(funds.list.map((f) => [f.pid, f.name]));
  const fromPicked = rows.filter((r) => r.status !== "done" && r.goal.sources?.length).reduce((s, r) => s + r.alloc, 0);
  /** "BCA, Brangkas" · pos yang sudah ditutup disebut apa adanya · tanpa pilihan = sisa kas */
  const sourceText = (g: Goal) => (g.sources?.length ? g.sources.map((p) => fundName.get(p) ?? t["fin.g.src.gone"]).join(", ") : t["fin.g.src.auto"]);
  const active = rows.filter((r) => r.status !== "done");
  const done = rows.filter((r) => r.status === "done");
  const totalTarget = active.reduce((s, r) => s + r.goal.amount, 0);
  const totalAlloc = active.reduce((s, r) => s + r.alloc, 0);
  const totalPct = totalTarget > 0 ? Math.floor((totalAlloc / totalTarget) * 100) : 0;
  const covered = active.filter((r) => r.status === "covered").length;
  const off = active.filter((r) => r.status === "off").length;

  const needle = q.trim().toLowerCase();
  const shown = (tab === "all" ? rows : tab === "run" ? active : done)
    .filter((r) => show[r.status])
    .filter((r) => !needle || `${r.goal.name} ${r.goal.note ?? ""}`.toLowerCase().includes(needle));
  const nOn = STATUSES.filter((s) => show[s]).length;

  // ── form tambah / ubah ──
  const openNew = () => { setEditing("new"); setForm(blankForm); setPick(false); setSrcZero([]); setSrcOpen(["current"]); setFormErr(false); };
  const openEdit = (g: Goal) => { setEditing(g.id); setForm({ name: g.name, note: g.note ?? "", amount: String(g.amount), target: g.target ?? "", sources: (g.sources ?? []).filter((p) => fundName.has(p)) }); setPick(!!g.sources?.some((p) => fundName.has(p))); setSrcZero([]); setSrcOpen(["current", ...funds.list.filter((f) => g.sources?.includes(f.pid)).map((f) => f.group)]); setFormErr(false); setRowMenu(null); };
  const closeForm = () => { setEditing(null); setFormErr(false); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.replace(/\s+/g, " ").trim().slice(0, 80);
    const amount = parseRupiah(form.amount);
    if (!name || !(amount > 0)) { setFormErr(true); return; }
    const note = form.note.trim().slice(0, 120);
    const target = /^\d{4}-\d{2}$/.test(form.target) ? form.target : undefined;
    const patch = { name, amount, ...(note ? { note } : { note: undefined }), target, sources: pick && form.sources.length ? form.sources : undefined };
    changeRows(() => {
    if (editing === "new") onChange([...goals, { id: crypto.randomUUID().slice(0, 12), createdAt: todayIso, ...patch }]);
    else onChange(goals.map((g) => (g.id === editing ? { ...g, ...patch } : g)));
    closeForm();
    });
  };
  const markDone = (g: Goal) => { changeRows(() => onChange(goals.map((x) => (x.id === g.id ? (x.doneAt ? { ...x, doneAt: undefined } : { ...x, doneAt: todayIso }) : x)))); setRowMenu(null); };
  const remove = async (g: Goal) => {
    setRowMenu(null);
    if (!(await ask({ title: t["fin.g.confirmDel"].replace("{x}", g.name), yes: t["fin.delete"], danger: true }))) return;
    changeRows(() => latest.current.onChange(latest.current.goals.filter((x) => x.id !== g.id)));
  };

  const h2 = "mb-3 font-display text-lg font-semibold";
  const tool = "inline-flex h-9 items-center gap-2 rounded-lg border border-fog bg-paper px-3 text-sm text-ink hover:bg-hover";
  const iconBtn = "inline-flex size-7 items-center justify-center rounded-md border border-fog bg-paper text-ink hover:bg-hover disabled:cursor-default disabled:opacity-30";
  const fieldCls = "w-full rounded-md border border-fog bg-paper px-2 py-1.5 text-sm";
  const srcCls = (on: boolean) => `inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${on ? "border-brass bg-hover" : "border-fog bg-paper hover:bg-hover"}`;
  const surplusRange = surplus.months.length ? `${monthLabel(surplus.months[0])} – ${monthLabel(surplus.months.at(-1)!)}` : "";

  return (
    <section>
      <header className="mt-6 mb-6 border-b border-fog pb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold">{t["fin.tab.goals"]}</h1>
          <span className="text-sm text-umber">{t["fin.g.asOf"].replace("{d}", asOf)}</span>
        </div>
        <p className="mt-1 text-sm text-umber">{t["fin.g.lead"]}</p>
      </header>

      {/* ringkasan: satu panel, kas bebas paling besar; saklar Investasi di sini karena mengubah kas bebas, grafik, dan daftar */}
      <h2 className={h2}>{t["fin.g.sec.summary"]}</h2>
      <div className="@container mb-10 border border-fog bg-chrome rounded-2xl">
        <div className="grid divide-fog @max-4xl:divide-y @4xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @4xl:divide-x">
          <div className="p-4">
            <p className="text-xs text-umber">{t["fin.g.kas"]}</p>
            <p className={`font-display text-3xl font-bold tabular-nums ${kas < 0 ? "text-red-800" : ""}`}>{kas < 0 ? "−" : ""}<Roll>{money(Math.abs(kas))}</Roll></p>
            <p className="mt-1 text-xs leading-relaxed text-umber">
              <span data-kas-note>{t["fin.g.kasNote"].replace("{a}", money(cash.usable)).replace("{b}", money(cash.bills)).replace("{c}", money(cash.budget))}</span>{" "}
              {useInv && <span className="inline-block">{t["fin.g.kasInv"].replace("{x}", money(cash.inv))}</span>}
            </p>
            <button type="button" role="switch" aria-checked={useInv} className="mt-3 inline-flex items-center gap-2 py-1 text-left text-sm text-ink" onClick={(e) => {
              const note = e.currentTarget.parentElement!.querySelector("[data-kas-note]");
              unfold(note, () => onUseInv(!useInv), useInv && note?.nextElementSibling ? [note.nextElementSibling] : []);
            }}>
              <span aria-hidden className={`relative inline-block h-5 w-8 shrink-0 rounded-full transition-colors ${useInv ? "bg-olive" : "bg-fog"}`}>
                <span className={`absolute left-0.5 top-0.5 size-4 rounded-full bg-paper transition-transform ${useInv ? "translate-x-3" : ""}`} />
              </span>
              {t["fin.g.useInv"].replace("{x}", money(cash.inv))}
            </button>
          </div>
          <div className="grid divide-fog @max-2xl:divide-y @2xl:grid-cols-3 @2xl:divide-x">
            <div className="min-w-0 p-4">
              <p className="text-xs text-umber">{t["fin.g.surplus"]}</p>
              <p className={`text-lg font-medium tabular-nums ${surplus.avg > 0 ? "text-olive" : surplus.avg < 0 ? "text-red-800" : ""}`}>{surplus.avg < 0 ? "−" : ""}<Roll>{money(Math.abs(surplus.avg))}</Roll></p>
              <p className="mt-1 text-xs leading-relaxed text-umber">
                {surplus.months.length ? t["fin.g.surplusNote"].replace("{n}", String(surplus.months.length)).replace("{r}", surplusRange) : t["fin.g.surplusNone"]}
              </p>
            </div>
            <div className="min-w-0 p-4">
              <p className="text-xs text-umber">{t["fin.g.total"]}</p>
              <p className="text-lg font-medium tabular-nums"><Roll>{money(totalTarget)}</Roll></p>
              <p className="mt-1 text-xs leading-relaxed text-umber">{t["fin.g.allocated"].replace("{x}", money(totalAlloc)).replace("{p}", String(totalPct))}{fromPicked > 0 && <span className="block">{t["fin.g.src.sum"].replace("{x}", money(fromPicked))}</span>}</p>
            </div>
            <div className="min-w-0 p-4">
              <p className="text-xs text-umber">{t["fin.g.coveredNow"]}</p>
              <p className="text-lg font-medium tabular-nums"><Roll>{covered}</Roll> <span className="text-sm text-umber">{t["fin.g.ofN"].replace("{n}", String(active.length))}</span></p>
              <p className={`mt-1 text-xs leading-relaxed ${off ? "text-red-800" : "text-umber"}`}>{off ? t["fin.g.offN"].replace("{n}", String(off)) : t["fin.g.allOk"]}</p>
            </div>
          </div>
        </div>
      </div>

      {/* grafik: timeline (utama) · proyeksi tabungan · riwayat surplus */}
      <h2 className={h2}>{t["fin.g.sec.charts"]}</h2>
      <GoalsCharts money={money} monthLabel={monthLabel} thisMonth={thisMonth} rows={active} kas={kas} surplus={surplus} />

      {/* daftar tujuan: tab · toolbar · form · tabel */}
      <h2 className={h2}>{t["fin.g.sec.list"]}</h2>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-fog">
        <div role="tablist" aria-label={t["fin.tab.goals"]} className="flex gap-6">
          {([["all", "fin.g.tab.all", rows.length], ["run", "fin.g.tab.run", active.length], ["done", "fin.g.tab.done", done.length]] as const).map(([id, key, n]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-2 pb-3 pt-2 text-sm ${tab === id ? "relative border-transparent font-semibold text-ink" : "border-transparent text-umber hover:text-ink"}`}
            >
              {tab === id && <TabMark group="goals" line />}
              {t[key]} <span className="text-xs font-medium text-umber">{n}</span>
            </button>
          ))}
        </div>
      </div>

      {/* toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="flex h-9 w-56 items-center gap-2 rounded-lg border border-fog bg-paper px-3 text-umber">
          <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <span className="sr-only">{t["fin.g.search"]}</span>
          <input type="search" placeholder={t["fin.g.search"]} value={q} onChange={(e) => setQ(e.target.value)} className="w-full bg-transparent text-sm text-ink outline-none" />
        </label>

        <div ref={menuRef} className="relative">
          <button type="button" aria-expanded={menuOpen} aria-haspopup="true" className={tool} onClick={() => setMenuOpen((o) => !o)}>
            {nOn === STATUSES.length ? t["fin.g.allStatus"] : t["fin.g.nStatus"].replace("{n}", String(nOn))}
            <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          {menuOpen && (
            <Pop kind="menu" className="absolute left-0 top-11 z-20 flex w-52 flex-col rounded-xl border border-fog bg-chrome-2 p-1.5 shadow-lg">
              {STATUSES.map((s) => (
                <label key={s} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-hover">
                  <input type="checkbox" checked={show[s]} onChange={() => setShow((v) => ({ ...v, [s]: !v[s] }))} />
                  <span aria-hidden className={`size-2 rounded-full ${S_DOT[s]}`} />
                  {t[S_LABEL[s]]}
                </label>
              ))}
            </Pop>
          )}
        </div>

        <button type="button" className="btn btn-brass ml-auto !h-9 !px-4 !text-sm !font-semibold" onClick={openNew}>
          <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          {t["fin.g.add"]}
        </button>
      </div>

      {/* form tambah / ubah */}
      {editing && (
        <form onSubmit={submit} className="rounded-2xl mb-4 border border-fog bg-chrome p-4">
          <p className="mb-3 text-sm font-semibold">{editing === "new" ? t["fin.g.f.addTitle"] : t["fin.g.f.editTitle"]}</p>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(12rem,1fr))]">
            <label className="block"><span className="mb-1 block text-xs text-umber">{t["fin.g.f.name"]}</span>
              <input autoFocus className={fieldCls} value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="block"><span className="mb-1 block text-xs text-umber">{t["fin.g.f.note"]}</span>
              <input className={fieldCls} value={form.note} maxLength={120} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
            <label className="block"><span className="mb-1 block text-xs text-umber">{t["fin.g.f.amount"]}</span>
              <RupiahInput className={fieldCls + " tabular-nums"} value={form.amount} placeholder="0" onChange={(v) => setForm({ ...form, amount: v })} /></label>
            <label className="block"><span className="mb-1 block text-xs text-umber">{t["fin.g.f.target"]}</span>
              <DateField type="month" className={fieldCls} value={form.target} min={editing === "new" ? thisMonth : undefined} onChange={(e) => setForm({ ...form, target: e.target.value })} /></label>
          </div>
          <fieldset className="mt-4">
            <legend className="mb-1 text-xs text-umber">{t["fin.g.src"]}</legend>
            <div className="flex flex-wrap gap-2">
              {[false, true].map((v) => (
                <label key={String(v)} className={srcCls(pick === v)}>
                  <input type="radio" name="goal-source" checked={pick === v} onChange={() => setPick(v)} />
                  {t[v ? "fin.g.src.pick" : "fin.g.src.auto"]}
                </label>
              ))}
            </div>
            {pick && (
              <div className="mt-2 divide-y divide-fog rounded-[13px] border border-fog bg-paper px-1">
                {FUND_GROUPS.map((group) => {
                  const list = funds.list.filter((f) => f.group === group);
                  if (!list.length) return null;
                  const open = srcOpen.includes(group), n = list.filter((f) => form.sources.includes(f.pid)).length;
                  // pos kosong dilipat, kecuali yang sudah dipilih atau bila semuanya kosong
                  const filled = list.filter((f) => f.amount > 0 || form.sources.includes(f.pid));
                  const shown = !filled.length || srcZero.includes(group) ? list : filled;
                  return (
                    <div key={group} className="py-1">
                      <button type="button" aria-expanded={open} className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left hover:bg-hover" onClick={() => setSrcOpen(open ? srcOpen.filter((x) => x !== group) : [...srcOpen, group])}>
                        <span className={`inline-flex h-5 shrink-0 items-center text-xs text-umber transition-transform duration-150 motion-reduce:transition-none ${open ? "" : "-rotate-90"}`}><LineIcon name="down" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">{t[`fin.w.g.${group}`]}</span>
                          <span className={`block text-xs leading-relaxed text-umber ${open ? "" : "max-md:hidden"}`}>{t[`fin.g.src.d.${group}`]}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-sm tabular-nums">{money(list.reduce((sum, f) => sum + f.amount, 0))}</span>
                          {n > 0 && <span className="block text-xs font-semibold text-link">{t["fin.g.src.n"].replace("{n}", String(n))}</span>}
                        </span>
                      </button>
                      {open && (
                        <div className="pb-1 md:pl-6">
                          <div className="grid gap-x-4 gap-y-0.5 md:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
                            {shown.map((f) => {
                              const on = form.sources.includes(f.pid);
                              return (
                                <label key={f.pid} className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm ${on ? "bg-hover" : "hover:bg-hover"}`}>
                                  <input type="checkbox" className="shrink-0" checked={on} onChange={() => setForm({ ...form, sources: on ? form.sources.filter((p) => p !== f.pid) : [...form.sources, f.pid] })} />
                                  <span className="min-w-0 flex-1 truncate" title={f.name}>{f.name}</span>
                                  <span className="shrink-0 tabular-nums text-umber">{money(f.amount)}</span>
                                </label>
                              );
                            })}
                          </div>
                          {shown.length < list.length && (
                            <button type="button" className="text-btn ml-2 text-xs" onClick={() => setSrcZero([...srcZero, group])}>{t["fin.g.src.zero"].replace("{n}", String(list.length - shown.length))}</button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {pick && form.sources.length > 0 && (
              <p className="mt-2 text-sm font-semibold tabular-nums">{t["fin.g.src.total"].replace("{n}", String(form.sources.length)).replace("{x}", money(funds.list.filter((f) => form.sources.includes(f.pid)).reduce((sum, f) => sum + f.amount, 0)))}</p>
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-umber">{t[!pick ? "fin.g.src.hintAuto" : form.sources.length ? "fin.g.src.hintPick" : "fin.g.src.none"]}</p>
          </fieldset>
          {formErr && <p role="alert" className="mt-2 text-xs text-red-800">{t["fin.g.f.invalid"]}</p>}
          <div className="mt-3 flex gap-2">
            <button type="submit" className="btn btn-brass">{t["fin.g.f.save"]}</button>
            <button type="button" className="btn" onClick={closeForm}>{t["fin.g.f.cancel"]}</button>
          </div>
        </form>
      )}

      {/* tabel */}
      <ScrollX>
        <table className="w-full text-sm tabular-nums max-md:block max-md:border-0 md:min-w-[52rem]">
          <thead className="max-md:hidden">
            <tr className="bg-chrome text-left text-xs text-umber">
              <th scope="col" className="w-24 px-3 py-2.5 font-semibold">{t["fin.g.col.priority"]}</th>
              <th scope="col" className="min-w-[13rem] px-3 font-semibold">{t["fin.g.col.goal"]}</th>
              <th scope="col" className="px-3 font-semibold">{t["fin.g.col.progress"]}</th>
              <th scope="col" className="px-3 font-semibold">{t["fin.g.col.status"]}</th>
              <th scope="col" className="px-3 font-semibold">{t["fin.g.col.deadline"]}</th>
              <th scope="col" className="px-3 font-semibold">{t["fin.g.col.eta"]}</th>
              <th scope="col" className="px-3 text-right font-semibold">{t["fin.g.col.need"]}</th>
              <th scope="col" className="w-12"><span className="sr-only">{t["fin.g.col.actions"]}</span></th>
            </tr>
          </thead>
          <tbody className="max-md:block">
            {shown.map((r) => (
              <Row
                key={r.goal.id}
                r={r}
                t={t}
                source={sourceText(r.goal)}
                money={money}
                monthLabel={monthLabel}
                surplus={surplus.avg}
                isFirst={r.rank === 1}
                isLast={r.rank === active.length}
                iconBtn={iconBtn}
                menuOpen={rowMenu === r.goal.id}
                onMenu={() => setRowMenu((m) => (m === r.goal.id ? null : r.goal.id))}
                onMove={(d) => onChange(moveGoal(goals, r.goal.id, d))}
                onEdit={() => openEdit(r.goal)}
                onDone={() => markDone(r.goal)}
                onDelete={() => remove(r.goal)}
              />
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-7 text-center text-sm text-umber">{goals.length ? t["fin.g.emptyFilter"] : t["fin.g.empty"]}</p>}
      </ScrollX>
      {/* dasar perkiraan: kenapa kolom Estimasi berisi tanggal (atau belum) */}
      {active.some((r) => r.status !== "covered") && (
        <InfoNote title={lang === "id" ? "Dasar perkiraan" : "Estimate basis"} label={lang === "id" ? "Dasar perkiraan" : "Estimate basis"} className={`mt-3 text-xs leading-relaxed ${surplus.months.length && surplus.avg <= 0 ? "text-red-800" : "text-umber"}`}><p>
          {!surplus.months.length
            ? t["fin.g.etaNone"]
            : t[surplus.avg > 0 ? "fin.g.etaBasis" : "fin.g.etaWait"]
                .replace("{x}", money(surplus.avg))
                .replace("{n}", String(surplus.months.length))
                .replace("{r}", surplusRange)}
        </p></InfoNote>
      )}

      {/* cara hitung (HP: tombol ⓘ → pop-up) */}
      <InfoNote title={t["fin.g.sec.how"]} label={t["fin.g.sec.how"]}>
        <h2 className={`${h2} mt-10 max-md:hidden`}>{t["fin.g.sec.how"]}</h2>
        <div className="md:rounded-2xl grid gap-4 border border-fog bg-chrome p-4 max-md:border-0 max-md:p-0 [grid-template-columns:repeat(auto-fit,minmax(16rem,1fr))]">
          {(["1", "2", "3"] as const).map((n) => (
            <div key={n}>
              <p className="text-sm font-semibold">{t[`fin.g.how${n}t`]}</p>
              <p className="mt-1 text-sm leading-relaxed text-umber">{t[`fin.g.how${n}`]}</p>
            </div>
          ))}
        </div>
      </InfoNote>
    </section>
  );
}

function Row(p: {
  r: GoalRow; source: string; t: Record<DictKey, string>; money: (n: number) => string; monthLabel: (ym: string) => string; surplus: number;
  isFirst: boolean; isLast: boolean; iconBtn: string; menuOpen: boolean;
  onMenu: () => void; onMove: (d: -1 | 1) => void; onEdit: () => void; onDone: () => void; onDelete: () => void;
}) {
  const { r, t, money, monthLabel } = p;
  const g = r.goal;
  const isDone = r.status === "done";
  const eta = r.status === "covered" ? t["fin.g.now"] : r.eta ? (isDone ? monthLabel(r.eta) : `± ${monthLabel(r.eta)}`) : "—";
  const needSub = r.need == null ? "" : p.surplus <= 0 ? t["fin.g.noSurplus"] : r.need > p.surplus ? t["fin.g.needOver"] : r.rank > 1 ? t["fin.g.needQueue"] : "";
  const menuItem = "block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-hover";
  // menu memakai position: fixed (dihitung dari tombol) supaya tidak terpotong kotak gulir tabel
  const btnRef = useRef<HTMLButtonElement>(null);
  const [menuPos, setMenuPos] = useState<CSSProperties>();
  useEffect(() => {
    if (!p.menuOpen || !btnRef.current) return;
    const place = () => {
      const r = btnRef.current!.getBoundingClientRect();
      const right = window.innerWidth - r.right;
      setMenuPos(r.bottom + 130 > window.innerHeight ? { top: r.top - 4, right, transform: "translateY(-100%)" } : { top: r.bottom + 4, right });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [p.menuOpen]);
  return (
    <tr className="border-t border-fog hover:bg-hover/40 max-md:relative max-md:mb-3 max-md:block max-md:border max-md:p-3">
      <td className="px-3 py-3 max-md:block max-md:border-0 max-md:p-0">
        <div className="flex items-center gap-1.5">
          {isDone ? (
            <span className="w-6 text-sm font-semibold" role="img" aria-label={t["fin.g.s.done"]}><LineIcon name="check" size={16} stroke={2} /></span>
          ) : (
            <>
              <span className="w-6 text-sm font-semibold">#{r.rank}</span>
              <button type="button" className={p.iconBtn} disabled={p.isFirst} aria-label={t["fin.g.up"].replace("{x}", g.name)} onClick={() => p.onMove(-1)}>
                <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 15 6-6 6 6" /></svg>
              </button>
              <button type="button" className={p.iconBtn} disabled={p.isLast} aria-label={t["fin.g.down"].replace("{x}", g.name)} onClick={() => p.onMove(1)}>
                <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
              </button>
            </>
          )}
        </div>
      </td>
      <td className="px-3 max-md:block max-md:border-0 max-md:px-0 max-md:pr-10 max-md:pt-1">
        <p className="text-sm font-semibold text-ink">{g.name}</p>
        {g.note && <p className="text-xs text-umber">{g.note}</p>}
        {!isDone && <button type="button" className="text-btn !block max-w-[18rem] truncate !py-0 text-left text-xs" title={`${t["fin.g.src"]}: ${p.source}`} onClick={p.onEdit}>{t["fin.g.src.from"]} {p.source}</button>}
      </td>
      <td className="px-3 max-md:block max-md:border-0 max-md:px-0 max-md:py-2">
        <p className="flex items-baseline justify-between gap-3 whitespace-nowrap">
          <span className="font-semibold">{r.pct}%</span>
          <span className="text-xs text-umber">{t["fin.g.ofTarget"].replace("{a}", money(r.alloc)).replace("{b}", money(g.amount))}</span>
        </p>
        <div aria-hidden className="mt-1 h-1 overflow-hidden rounded-full bg-fog"><div className={`h-full ${r.status === "covered" ? "bg-olive" : "bg-ink"}`} style={{ width: `${r.pct}%` }} /></div>
      </td>
      <td data-label={t["fin.g.col.status"]} className="px-3 max-md:flex max-md:items-center max-md:justify-between max-md:border-0 max-md:gap-3 max-md:px-0 max-md:py-1 max-md:text-right before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none">
        <span className={`inline-flex items-center gap-2 whitespace-nowrap ${r.status === "off" ? "text-red-800" : "text-ink"}`}>
          <span aria-hidden className={`size-2 rounded-full ${S_DOT[r.status]}`} />
          {r.late > 0 ? t["fin.g.late"].replace("{n}", String(r.late)) : t[S_LABEL[r.status]]}
        </span>
      </td>
      <td data-label={t["fin.g.col.deadline"]} className="whitespace-nowrap px-3 max-md:flex max-md:items-center max-md:justify-between max-md:border-0 max-md:gap-3 max-md:px-0 max-md:py-1 max-md:text-right before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none">{g.target ? monthLabel(g.target) : "—"}</td>
      <td data-label={t["fin.g.col.eta"]} className="whitespace-nowrap px-3 max-md:flex max-md:items-center max-md:justify-between max-md:border-0 max-md:gap-3 max-md:px-0 max-md:py-1 max-md:text-right before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none">
        {eta}
      </td>
      <td data-label={t["fin.g.col.need"]} className="whitespace-nowrap px-3 text-right max-md:flex max-md:items-center max-md:justify-between max-md:border-0 max-md:gap-3 max-md:px-0 max-md:py-1 max-md:text-right before:text-xs before:text-umber before:content-[attr(data-label)] md:before:content-none">
        <div>
        <p className="font-semibold">{r.need != null ? money(Math.ceil(r.need)) : "—"}</p>
        {needSub && <p className="text-xs text-umber">{needSub}</p>}
        </div>
      </td>
      <td className="px-2 max-md:absolute max-md:right-1 max-md:top-1 max-md:block max-md:border-0 max-md:p-0">
        <div className="relative" data-row-menu>
          <button ref={btnRef} type="button" className={p.iconBtn + " border-transparent"} aria-label={t["fin.g.menu"].replace("{x}", g.name)} aria-expanded={p.menuOpen} aria-haspopup="menu" onClick={p.onMenu}>
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
          </button>
          {p.menuOpen && (
            <Pop kind="menu" role="menu" style={menuPos} className={`fixed z-50 w-44 rounded-xl border border-fog bg-chrome-2 p-1.5 shadow-lg ${menuPos ? "" : "invisible"}`}>
              {!isDone && <button type="button" role="menuitem" className={menuItem} onClick={p.onEdit}>{t["fin.g.edit"]}</button>}
              <button type="button" role="menuitem" className={menuItem} onClick={p.onDone}>{isDone ? t["fin.g.undoDone"] : t["fin.g.markDone"]}</button>
              <button type="button" role="menuitem" className={menuItem + " text-red-800"} onClick={p.onDelete}>{t["fin.g.delete"]}</button>
            </Pop>
          )}
        </div>
      </td>
    </tr>
  );
}
