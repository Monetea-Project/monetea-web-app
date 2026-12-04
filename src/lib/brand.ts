// MEREK: satu tempat untuk nama dan tagline aplikasi. Dipakai oleh UI (src/) dan server (server/finance-export.ts, vault.ts).
// Monetea dibaca "Meniti": meniti keuangan selangkah demi selangkah. Dalam bahasa Inggris: Money + Tea (atur uang dengan santai).
// Nama lama: Kasbook (s.d. v2.0.0). Bagian yang sengaja tetap memakai nama lama demi data pengguna: lihat docs/REBRANDING.md.

export const BRAND = "Monetea";
export const BRAND_OLD = "Kasbook";

/** Tagline bawaan. Ganti di sini saja. */
export const TAGLINE = {
  id: "Meniti keuangan, selangkah demi selangkah.",
  en: "Money + Tea. Your finances, one calm step at a time.",
} as const;
