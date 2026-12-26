import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { DEFAULT_LANG, DICT, LANG_HTML, UI_LANGS, pick, type DictKey, type Lang, type Localized } from "@/lib/i18n";
import { flagSwitch } from "@/lib/screenSwitch";
import { LangContext, useLang } from "./lang-context";

const KEY = "finance-lang";
const known = (v: string | null | undefined) => UI_LANGS.find((l) => l === v);
/** Pertama kali dibuka: bahasa browser / Windows yang paling disukai dan tersedia di aplikasi. */
const deviceLang = (): Lang => navigator.languages.map((l) => known(l.slice(0, 2).toLowerCase())).find(Boolean) ?? DEFAULT_LANG;
const initial = (): Lang => {
  try {
    return known(localStorage.getItem(KEY)) ?? deviceLang();
  } catch {
    return deviceLang();
  }
};

// Bahasa dipilih di Settings dan disimpan di localStorage → tetap sama saat aplikasi dibuka lagi.
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(initial);
  const [picked, setPicked] = useState(lang); // langsung berganti saat diklik; `lang` menyusul saat layar benderanya menutup halaman
  const setLang = (l: Lang) => {
    if (l === lang || document.getElementById("root")?.inert) return; // inert = transisi lain masih berjalan
    setPicked(l);
    void flagSwitch(lang, l, () => flushSync(() => set(l)));
  };

  useEffect(() => {
    document.documentElement.lang = LANG_HTML[lang];
    try { localStorage.setItem(KEY, lang); } catch { /* penyimpanan tidak tersedia */ }
  }, [lang]);

  return <LangContext.Provider value={{ lang, picked, setLang }}>{children}</LangContext.Provider>;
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
