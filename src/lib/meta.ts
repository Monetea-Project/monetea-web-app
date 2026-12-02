import { useEffect } from "react";

/** Mengganti judul tab browser saat halaman dibuka. */
export function usePageTitle(sub?: string) {
  useEffect(() => {
    document.title = sub ? `${sub} — Kasbook` : "Kasbook";
  }, [sub]);
}
