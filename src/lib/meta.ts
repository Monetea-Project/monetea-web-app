import { useEffect } from "react";
import { BRAND } from "@/lib/brand";

/** Mengganti judul tab browser saat halaman dibuka. */
export function usePageTitle(sub?: string) {
  useEffect(() => {
    document.title = sub ? `${sub} — ${BRAND}` : BRAND;
  }, [sub]);
}
