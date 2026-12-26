// Buku besar satu pos (Sistem Kekayaan): dibuka dengan mengklik nama pos di tabel Aset / Kewajiban.
// Saldo akhir bulan lalu → koreksi/perubahan nilai → tiap transaksi → saldo akhir (lib/finance-networth.ts · accountLedger).
import { ScrollX } from "@/components/ScrollX";
import { useState } from "react";
import type { AccountLedger as Ledger } from "@/lib/finance-networth";
import type { FinanceTx } from "@/lib/finance";
import type { DICT, Lang } from "@/lib/i18n";

const TERMS_KEY = "finance-ledger-terms";
const loadTerms = () => { try { return localStorage.getItem(TERMS_KEY) === "1"; } catch { return false; } };

export function AccountLedger({ ledger, pid, name, liability, cashLike, monthLabel, prevLabel, money, t, kindLabel, nameOf, onOpenTx, onClose }: {
  ledger: Ledger;
  pid: string;
  name: string;
  liability: boolean;
  /** golongan berformat kas (saldo awal dikoreksi lewat ✎) — selainnya "perubahan nilai" */
  cashLike: boolean;
  monthLabel: string;
  prevLabel: string;
  money: (n: number) => string;
  t: (typeof DICT)[Lang];
  kindLabel: (x: FinanceTx) => string;
  nameOf: (pid: string) => string;
  onOpenTx: (x: FinanceTx) => void;
  onClose: () => void;
}) {
  const [acct, setAcctState] = useState(loadTerms);
  const setAcct = (v: boolean) => { try { localStorage.setItem(TERMS_KEY, v ? "1" : "0"); } catch { /* */ } setAcctState(v); };
  // kolom kiri = yang menaikkan saldo pos; aset naik = debit, utang naik = kredit
  const hUp = acct ? t[liability ? "fin.bl.credit" : "fin.bl.debit"] : t[liability ? "fin.bl.debtUp" : "fin.bl.in"];
  const hDown = acct ? t[liability ? "fin.bl.debit" : "fin.bl.credit"] : t[liability ? "fin.bl.debtDown" : "fin.bl.out"];
  const upTone = liability ? "text-red-800" : "text-olive";
  const downTone = liability ? "text-olive" : "text-red-800";
  const tag = <span className="rounded ml-1.5 whitespace-nowrap border border-brass/60 px-1 text-xs text-brass">{t["fin.bl.notTx"]}</span>;
  const desc = (x: FinanceTx) => {
    const other = x.from === pid ? x.to : x.to === pid ? x.from : undefined;
    const arrow = other ? `${x.from === pid ? "→" : "←"} ${nameOf(other)}` : "";
    return [x.category, x.note, arrow].filter(Boolean).join(" · ") || kindLabel(x);
  };
  const cell = "px-2 py-1.5";
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
        <p className="text-xs font-bold uppercase tracking-wider text-umber">{t["fin.bl.title"].replace("{x}", name || "—").replace("{m}", monthLabel)}</p>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs text-umber">
          <input type="checkbox" checked={acct} onChange={(e) => setAcct(e.target.checked)} />
          {t["fin.bl.terms"]}
        </label>
        <button type="button" aria-label={t["fin.bl.close"]} title={t["fin.bl.close"]} className="px-1 text-umber hover:text-ink" onClick={onClose}>×</button>
      </div>
      <ScrollX>
        <table className="w-full min-w-[40rem] text-sm tabular-nums">
          <thead>
            <tr className="bg-fog/30 text-left text-xs">
              <th className={`${cell} w-24`}>{t["fin.date"]}</th>
              <th className={cell}>{t["fin.bl.desc"]}</th>
              <th className={cell}>{t["fin.type"]}</th>
              <th className={`${cell} text-right`}>{hUp}</th>
              <th className={`${cell} text-right`}>{hDown}</th>
              <th className={`${cell} text-right`}>{t[liability ? "fin.w.remaining" : "fin.bl.balance"]}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-fog bg-fog/15 font-bold">
              <td className={cell} />
              <td className={cell} colSpan={4}>{ledger.isNew ? t["fin.bl.newStart"] : t["fin.bl.prevEnd"].replace("{m}", prevLabel)}</td>
              <td className={`${cell} text-right`}>{money(ledger.start)}</td>
            </tr>
            {ledger.lines.map((l, i) => (
              <tr key={l.tx?.id ?? `${l.kind}-${i}`} className="border-t border-fog align-top">
                <td className={`${cell} whitespace-nowrap text-umber`}>{l.tx ? l.tx.date.split("-").reverse().join("/") : ""}</td>
                <td className={cell}>
                  {l.tx ? (
                    <button type="button" className="text-left hover:text-brass hover:underline" title={t["fin.bl.hint"]} onClick={() => onOpenTx(l.tx!)}>{desc(l.tx)}</button>
                  ) : (
                    <>{t[l.kind === "rest" ? "fin.bl.rest" : liability ? "fin.bl.adjDebt" : cashLike ? "fin.bl.adjCash" : "fin.bl.adjValue"]}{tag}</>
                  )}
                </td>
                <td className={`${cell} whitespace-nowrap text-umber`}>{l.tx ? kindLabel(l.tx) : ""}</td>
                <td className={`${cell} text-right ${upTone}`}>{l.delta > 0 ? money(l.delta) : ""}</td>
                <td className={`${cell} text-right ${downTone}`}>{l.delta < 0 ? money(-l.delta) : ""}</td>
                <td className={`${cell} text-right`}>{money(l.balance)}</td>
              </tr>
            ))}
            {ledger.lines.length === 0 && (
              <tr className="border-t border-fog"><td className={cell} /><td className={`${cell} text-umber`} colSpan={5}>{t["fin.bl.none"]}</td></tr>
            )}
            <tr className="border-t-2 border-fog bg-fog/15 font-bold">
              <td className={cell} />
              <td className={cell} colSpan={2}>{t["fin.bl.end"]}</td>
              <td className={`${cell} text-right ${upTone}`}>{ledger.up ? money(ledger.up) : ""}</td>
              <td className={`${cell} text-right ${downTone}`}>{ledger.down ? money(ledger.down) : ""}</td>
              <td className={`${cell} text-right`}>{money(ledger.end)}</td>
            </tr>
          </tbody>
        </table>
      </ScrollX>
      {ledger.lines.some((l) => l.tx) && <p className="pt-1.5 text-xs text-umber">{t["fin.bl.hint"]}</p>}
    </div>
  );
}
