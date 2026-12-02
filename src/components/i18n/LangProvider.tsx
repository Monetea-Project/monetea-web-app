import { useEffect, useState, type ReactNode } from "react";
import { DEFAULT_LANG, DICT, LANG_HTML, UI_LANGS, pick, type DictKey, type Lang, type Localized } from "@/lib/i18n";
import { LangContext, useLang } from "./lang-context";

const KEY = "finance-lang";
const initial = (): Lang => {
  try {
    const v = localStorage.getItem(KEY);
    return (UI_LANGS as readonly string[]).includes(v ?? "") ? (v as Lang) : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
};

// Bahasa dipilih di Settings dan disimpan di localStorage → tetap sama saat aplikasi dibuka lagi.
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(initial);

  useEffect(() => {
    document.documentElement.lang = LANG_HTML[lang];
    try { localStorage.setItem(KEY, lang); } catch { /* penyimpanan tidak tersedia */ }
  }, [lang]);

  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}
/** Teks antarmuka dari kamus. */
export function T({ k }: { k: DictKey }) {
  const { lang } = useLang();
  return <>{DICT[lang][k]}</>;
}

/** Teks konten yang bisa berbeda per bahasa. */
export function L({ v }: { v: Localized | undefined }) {
  const { lang } = useLang();
  return <>{pick(v, lang)}</>;
}

/** Teks konten multi-paragraf (dipisah baris kosong). */
export function LParagraphs({ v, className }: { v: Localized; className?: string }) {
  const { lang } = useLang();
  return (
    <>
      {pick(v, lang)
        .split(/\n\s*\n/)
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className={className}>
            {p}
          </p>
        ))}
    </>
  );
}
