import { useEffect, useRef, useState, type FormEvent } from "react";
import { DateField, Select } from "@/components/Picker";
import { Segmented } from "@/components/Segmented";
import { Sheet } from "@/components/Sheet";
import { ERR, Field, field, newId, useFundText, type FormError, type FundAct, type FundProps } from "@/components/finance/FundDesk";
import { RupiahInput } from "@/components/finance/RupiahInput";
import { parseRupiah } from "@/lib/finance";
import { addYield, parseUnits, redeemPlain, setTerms, type FundBooks } from "@/lib/finance-fund";

// HASIL INVESTASI: catat dividen / kupon / bagi hasil, cairkan deposito atau sukuk, dan atur jatuh temponya.

export type YieldAct = { on: "income" | "redeem" | "terms"; pid: string };
export const isYieldAct = (a: FundAct): a is YieldAct => a.on === "income" || a.on === "redeem" || a.on === "terms";
type Kind = "dividend" | "coupon" | "share";

/** sisa hari sampai jatuh tempo (minus = sudah lewat) */
export const daysTo = (iso: string, today: string) => Math.round((Date.parse(iso) - Date.parse(today)) / 86400_000);
export function useDueText() {
  const { L } = useFundText();
  return (iso: string, today: string) => {
    const n = daysTo(iso, today);
    return n < 0 ? L({ en: "{n} days ago", id: "lewat {n} hari" }).replace("{n}", String(-n)) : n === 0 ? L({ en: "today", id: "hari ini" }) : L({ en: "in {n} days", id: "{n} hari lagi" }).replace("{n}", String(n));
  };
}

export function YieldSheet({ act, onClose, ...p }: FundProps & { act: YieldAct; onClose: () => void }) {
  const { L, units: uf } = useFundText();
  const due = useDueText();
  const pos = p.manual.find((m) => m.pid === act.pid);
  const about = `${pos?.name ?? ""} ${pos?.sub ?? ""} ${pos?.category ?? ""}`.toLowerCase();
  const [kind, setKind] = useState<Kind>(p.books.has(act.pid) || /saham|stock|share/.test(about) ? "dividend" : /sukuk|sbn|obligasi|bond|\bori?\d|\bs[rtw]\d/.test(about) ? "coupon" : "share");
  const [date, setDate] = useState(p.today);
  const [cash, setCash] = useState(p.cash.length === 1 ? p.cash[0].pid : "");
  const [cashName, setCashName] = useState("");
  const [cashBalance, setCashBalance] = useState("");
  const [amount, setAmount] = useState(act.on === "redeem" && pos && pos.amount > 0 ? pos.amount.toLocaleString("id-ID") : "");
  const [gain, setGain] = useState("");
  const [matures, setMatures] = useState(pos?.matures ?? "");
  const [rate, setRate] = useState(pos?.rate ? String(pos.rate).replace(".", ",") : "");
  const [err, setErr] = useState<FormError[]>([]);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (err.length) form.current?.querySelector("[role=alert]")?.scrollIntoView({ block: "center" }); }, [err]);
  const say = (...x: FormError[]) => { const hit = err.find((e) => x.includes(e)); return hit && L(ERR[hit]); };

  const terms = act.on === "terms", redeem = act.on === "redeem";
  const newCash = !terms && !p.cash.length;
  const rp = parseRupiah(amount), got = redeem ? parseRupiah(gain) : rp;
  const r = rate.trim() ? parseUnits(rate) : 0;
  const cashPos = p.cash.find((c) => c.pid === cash);
  const kindText = kind === "dividend" ? L({ en: "Dividend", id: "Dividen" }) : kind === "coupon" ? L({ en: "Coupon", id: "Kupon" }) : L({ en: "Profit share", id: "Bagi hasil" });
  const yearly = pos && r > 0 ? Math.round((pos.amount * r) / 100) : 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const miss: FormError[] = [];
    if (terms) { if (!(r >= 0 && r <= 100)) miss.push("rate"); }
    else {
      if (newCash) { if (!cashName.trim()) miss.push("cashName"); if (!cashBalance.trim()) miss.push("cashBalance"); }
      else if (!cash) miss.push("cash");
      if (!(rp > 0)) miss.push("amount");
      if (redeem && pos && rp > pos.amount) miss.push("tooMany");
    }
    if (miss.length) return setErr(miss);
    const cashPid = newCash ? newId() : cash, name = p.nameOf(act.pid), category = "Hasil Investasi";
    const base = { ts: new Date().toISOString(), pid: act.pid, date, to: cashPid, account: newCash ? cashName.trim() : cashPos?.name, amount: rp, category };
    const bad = p.apply((b0) => {
      if (terms) return setTerms(b0, { pid: act.pid, ym: p.today.slice(0, 7), matures, rate: r });
      const b: FundBooks = newCash ? { ...b0, balances: [...b0.balances, { id: cashPid, pid: cashPid, ym: date.slice(0, 7), kind: "asset", group: "current", name: cashName.trim(), sub: "", category: "", amount: parseRupiah(cashBalance) }] } : b0;
      if (redeem) return redeemPlain(b, { ...base, id: newId(), yieldId: newId(), gain: got, all: rp === pos?.amount, note: `${L({ en: "Redeem", id: "Cair" })} ${name}`, gainNote: `${kindText} ${name}` });
      return addYield(b, { ...base, id: newId(), note: `${kindText} ${name}` });
    });
    if (bad) setErr([bad]); else onClose();
  };

  const pickKind = (
    <Segmented full label={L({ en: "Type of return", id: "Jenis hasil" })} value={kind} onChange={setKind}
      options={[{ value: "dividend", label: L({ en: "Dividend", id: "Dividen" }) }, { value: "coupon", label: L({ en: "Coupon", id: "Kupon" }) }, { value: "share", label: L({ en: "Profit share", id: "Bagi hasil" }) }]} />
  );
  const netHint = L({ en: "The amount that reached your account, after tax.", id: "Jumlah yang masuk ke rekening, sudah dipotong pajak." });
  return (
    <Sheet wide title={terms ? L({ en: "Maturity and return", id: "Jatuh tempo & imbal hasil" }) : redeem ? L({ en: "Redeem", id: "Cairkan" }) : L({ en: "Record a return", id: "Catat hasil" })} onClose={onClose}>
      <form ref={form} onSubmit={submit} onInput={() => err.length && setErr([])} className="space-y-4 text-ink">
        <div className="border-b border-fog pb-3">
          <p className="font-semibold">{p.nameOf(act.pid)}</p>
          {pos && <p className="mt-0.5 text-xs tabular-nums text-umber">{L({ en: "Balance", id: "Saldo" })} {p.money(pos.amount)}{pos.matures && ` · ${L({ en: "matures", id: "jatuh tempo" })} ${p.dateLabel(pos.matures)} (${due(pos.matures, p.today)})`}</p>}
        </div>
        {terms ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={L({ en: "Matures on", id: "Tanggal jatuh tempo" })} error={say("date")} hint={matures ? due(matures, p.today) : L({ en: "Leave empty if there is none.", id: "Kosongkan bila tidak ada." })}>
                <DateField className={field} value={matures} onChange={(e) => setMatures(e.target.value)} aria-label={L({ en: "Matures on", id: "Tanggal jatuh tempo" })} />
              </Field>
              <Field label={L({ en: "Return per year (%)", id: "Imbal hasil per tahun (%)" })} error={say("rate", "units")} hint={yearly ? L({ en: "About {x} a year before tax.", id: "Kira-kira {x} setahun sebelum pajak." }).replace("{x}", p.money(yearly)) : undefined}>
                <input className={field} inputMode="decimal" autoComplete="off" placeholder="6,25" value={rate} onChange={(e) => setRate(e.target.value)} />
              </Field>
            </div>
            <p className="text-xs">{L({ en: "Extended? Just change the date. If the return was added to the balance, update the balance on the Wealth page too.", id: "Diperpanjang? Ganti saja tanggalnya. Bila hasilnya ditambahkan ke saldo, perbarui juga saldonya di Sistem Kekayaan." })}</p>
          </>
        ) : (
          <>
            {!redeem && pickKind}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={L({ en: "Date", id: "Tanggal" })} error={say("date")}><DateField required className={field} value={date} max={p.today} onChange={(e) => { setDate(e.target.value); setErr([]); }} aria-label={L({ en: "Date", id: "Tanggal" })} /></Field>
              {!newCash && (
                <Field label={L({ en: "Money goes to", id: "Uang masuk ke" })} error={say("cash")}>
                  <Select className={field} value={cash} onChange={(e) => { setCash(e.target.value); setErr([]); }} aria-label={L({ en: "Money goes to", id: "Uang masuk ke" })}>
                    <option value="">{L({ en: "Choose", id: "Pilih" })}</option>
                    {p.cash.map((c) => <option key={c.pid} value={c.pid}>{`${c.label} (${p.money(c.amount)})`}</option>)}
                  </Select>
                </Field>
              )}
            </div>
            {newCash && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={L({ en: "Account the money goes to", id: "Nama rekening tujuan" })} error={say("cashName")} hint={L({ en: "Your first cash account. It is created in Current Assets.", id: "Rekening pertama Anda. Otomatis dibuat di Aset Lancar." })}><input className={field} maxLength={80} autoComplete="off" placeholder="BCA" value={cashName} onChange={(e) => setCashName(e.target.value)} /></Field>
                <Field label={L({ en: "Balance before the money came in", id: "Saldo sebelum uangnya masuk" })} error={say("cashBalance")}><RupiahInput className={field} placeholder="0" value={cashBalance} onChange={setCashBalance} /></Field>
              </div>
            )}
            <Field label={redeem ? L({ en: "Principal redeemed", id: "Pokok yang cair" }) : L({ en: "Amount received", id: "Jumlah yang diterima" })} error={say("amount", "tooMany")} hint={redeem ? L({ en: "Without the return.", id: "Belum termasuk hasilnya." }) : netHint}>
              <RupiahInput className={field} placeholder="0" value={amount} onChange={setAmount} />
            </Field>
            {redeem && (
              <>
                <Field label={L({ en: "Return received with it (optional)", id: "Hasil yang ikut diterima (opsional)" })} hint={netHint}><RupiahInput className={field} placeholder="0" value={gain} onChange={setGain} /></Field>
                {got > 0 && pickKind}
              </>
            )}
            <p className="text-xs">
              {redeem
                ? L({ en: "The principal moves back to cash. The return is recorded as income.", id: "Pokoknya kembali ke kas. Hasilnya dicatat sebagai pemasukan." })
                : L({ en: "Recorded as income and counted in this holding's total return. The balance does not change. If the return was added to the balance instead, update the balance and skip this.", id: "Dicatat sebagai pemasukan dan dihitung di total hasil pos ini. Saldo posnya tidak berubah. Bila hasilnya ditambahkan ke saldo pos, cukup perbarui saldonya dan jangan catat di sini." })}
              {!redeem && got > 0 && pos && pos.amount > 0 && ` ${L({ en: "This is {x}% of the balance.", id: "Ini {x}% dari saldonya." }).replace("{x}", uf(Math.round((got / pos.amount) * 10000) / 100))}`}
            </p>
          </>
        )}
        {say("gone") && <p role="alert" className="text-sm text-red-800">{say("gone")}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>{L({ en: "Cancel", id: "Batal" })}</button>
          <button type="submit" className="btn btn-brass">{L({ en: "Save", id: "Simpan" })}</button>
        </div>
      </form>
    </Sheet>
  );
}
