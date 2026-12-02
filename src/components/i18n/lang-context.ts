import { createContext, useContext } from "react";
import { DEFAULT_LANG, type Lang } from "@/lib/i18n";

// Dipisah dari LangProvider.tsx supaya file komponen hanya berisi komponen (syarat fast refresh Vite).
type Ctx = { lang: Lang; setLang: (lang: Lang) => void };
export const LangContext = createContext<Ctx>({ lang: DEFAULT_LANG, setLang: () => {} });

export function useLang() {
  return useContext(LangContext);
}
