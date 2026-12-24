import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motionReduced } from "../lib/stagger";

const MS = 550;
const isDigit = (c: string | undefined): c is string => c != null && c >= "0" && c <= "9";
const plain = (c: ReactNode) => typeof c === "string" || typeof c === "number";
const size = (s: string) => Number(s.replace(/\D/g, "")) * (/[-−]/.test(s) ? -1 : 1);

/** Angka bergulir: hanya digit yang berubah yang berputar. Di luar animasi isinya teks biasa (bisa disalin, dibaca pembaca layar). */
export function Roll({ children }: { children: ReactNode }) {
  const text = plain(children) ? String(children) : Array.isArray(children) && children.every(plain) ? children.join("") : null; // `{"+"}{uang}` = larik teks
  const prev = useRef(text);
  const [from, setFrom] = useState<string | null>(null);
  useLayoutEffect(() => {
    const old = prev.current;
    prev.current = text;
    if (old === text || old == null || text == null || motionReduced()) { setFrom(null); return; }
    setFrom(old);
    const id = setTimeout(() => setFrom(null), MS + 50);
    return () => clearTimeout(id);
  }, [text]);
  if (text == null || from == null || from === text) return <>{children}</>;

  const up = size(text) >= size(from);
  const chars = [...text];
  const old = [...from];
  const shift = old.length - chars.length; // sejajarkan dari kanan: satuan dengan satuan
  return (
    <span key={text}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {chars.map((c, i) => {
          const o = old[i + shift];
          if (!isDigit(c) || c === o) return c;
          const steps = isDigit(o) ? [o] : [""];
          if (isDigit(o)) for (let d = Number(o); d !== Number(c);) { d = (d + (up ? 1 : 9)) % 10; steps.push(String(d)); }
          else steps.push(c);
          const list = up ? steps : steps.reverse();
          return (
            <span key={i} className="roll-cell">
              <span className="invisible">{c}</span>
              <span className="roll-window">
                <span className={`roll-col ${up ? "roll-up" : "roll-down"}`} style={{ "--roll": `${(-100 * (list.length - 1)) / list.length}%`, animationDuration: `${MS}ms` } as CSSProperties}>
                  {list.map((d, k) => <span key={k}>{d || "\u00a0"}</span>)}
                </span>
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
