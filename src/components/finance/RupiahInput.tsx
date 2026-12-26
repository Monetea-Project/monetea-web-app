import type { InputHTMLAttributes } from "react";
import { formula } from "@/lib/finance";

const GRP = new Intl.NumberFormat("id-ID");

/** Isian jumlah di formulir. Diawali "=" → dihitung seperti di Excel (=5600+59500); hasilnya menggantikan hitungan saat Enter atau pindah isian.
 *  HP: papan angkanya tidak punya "=" dan "+", jadi tombol hitungnya muncul di bawah isian. */
export function RupiahInput({ value, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: string; onChange: (v: string) => void }) {
  const calc = value.trim().startsWith("=");
  const result = calc ? formula(value) : null;
  const settle = () => { if (result != null) onChange(String(result)); };
  return (
    <div className="group/calc">
      <input
        {...rest}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={settle}
        onKeyDown={(e) => { if (e.key === "Enter" && calc) { e.preventDefault(); settle(); } }}
      />
      {/* mousedown ditahan supaya fokus dan papan ketik tetap di isian */}
      <div className="mt-1 hidden gap-1 group-focus-within/calc:flex md:!hidden" onMouseDown={(e) => e.preventDefault()}>
        {(["+", "−", "×", "÷"] as const).map((op) => (
          <button key={op} type="button" tabIndex={-1} disabled={!value.trim()} className="h-10 flex-1 rounded-lg border border-fog bg-chrome-2 text-base disabled:opacity-50" onClick={() => onChange((calc ? value : `=${value}`) + op)}>{op}</button>
        ))}
      </div>
      {calc && <p className="mt-0.5 text-xs tabular-nums text-umber" aria-live="polite">= {result == null ? "…" : GRP.format(result)}</p>}
    </div>
  );
}
