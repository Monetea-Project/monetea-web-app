import type { ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { BRAND } from "@/lib/brand";
import { useTheme } from "@/lib/theme";

// Tab BELAJAR (tombol buku di activity bar): pintu masuk ke Panduan & Glosarium.
//  · Unggulan     — dua kartu besar: Panduan lengkap & Glosarium
//  · Mulai di sini — tutorial singkat (perkiraan menit baca) → langsung ke bagian Panduan; gambar = screenshot Panduan
//  · Per topik    — kotak ikon per fitur → bagian Panduan yang sesuai
// Semua tautan memanggil onOpen(tab, idBagian) → FinancePage pindah tab lalu menggulir ke bagian itu.

type Bi = { en: string; id: string };
export type DocTarget = "guide" | "glossary";

/** ikon garis sederhana (24×24, stroke = currentColor) */
const ico = (d: ReactNode) => (
  <svg aria-hidden viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const ICONS = {
  book: ico(<><path d="M12 6.5C10.5 5.2 8.3 4.5 5.5 4.5H3v13h2.5c2.8 0 5 .7 6.5 2 1.5-1.3 3.7-2 6.5-2H21v-13h-2.5c-2.8 0-5 .7-6.5 2Z" /><path d="M12 6.5v13" /></>),
  glossary: ico(<><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>),
  ledger: ico(<><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M8 8h3M8 12h3M8 16h3M14 8h2M14 12h2M14 16h2" /></>),
  cashflow: ico(<><path d="M7 4v16M7 20l-3-3M7 20l3-3" /><path d="M17 20V4M17 4l-3 3M17 4l3 3" /></>),
  debt: ico(<><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h4" /></>),
  wealth: ico(<><path d="M12 3 4 7v2h16V7Z" /><path d="M6 9v8M10 9v8M14 9v8M18 9v8M4 20h16" /></>),
  journal: ico(<><path d="M5 4h11l3 3v13H5Z" /><path d="M8 10h8M8 14h8M8 18h5" /></>),
  dict: ico(<><path d="M4 18 8.5 6 13 18M5.6 14h5.8" /><path d="M15 12.5c0-1.4 1.1-2.5 2.5-2.5S20 11.1 20 12.5V18M20 15.5c-.6-.7-1.5-1-2.5-1-1.4 0-2.5.8-2.5 1.8s1.1 1.7 2.5 1.7c1 0 1.9-.4 2.5-1" /></>),
  chart: ico(<><path d="M7 4v16M17 6v12" /><rect x="5" y="8" width="4" height="7" rx="0.5" /><rect x="15" y="10" width="4" height="5" rx="0.5" /><path d="M3 20h18" /></>),
  vault: ico(<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="12" cy="12" r="3.5" /><path d="M12 8.5V7M12 17v-1.5M15.5 12H17M7 12h1.5" /></>),
  settings: ico(<><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M4.2 6.2l2.1 2.1M17.7 15.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 17.8l2.1-2.1M17.7 8.3l2.1-2.1" /></>),
  goal: ico(<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" /></>),
  invest: ico(<path d="M4 17l5.5-5.5 3.5 3.5L20 8M15 8h5v5" />),
  cloud: ico(<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.02A4 4 0 0 1 17.5 18.5Z" />),
  claude: ico(<><path d="M4 5h16v11H10l-4 3.5V16H4Z" /><path d="M8.5 9h7M8.5 12h4.5" /></>),
  phone: ico(<><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></>),
};
type IconKey = keyof typeof ICONS;

const FEATURED: { target: DocTarget; icon: IconKey; kicker: Bi; title: Bi; body: Bi }[] = [
  {
    target: "guide",
    icon: "book",
    kicker: { en: "Full guide", id: "Panduan lengkap" },
    title: { en: `${BRAND} Guide`, id: `Panduan ${BRAND}` },
    body: { en: "How money flows through the app, and how to record with every feature: General Journal, Monthly Cash Flow, Wealth System, debts, investments, Google Drive and more.", id: "Alur uang di aplikasi dan cara mencatat dengan setiap fitur: Jurnal Umum, Arus Kas Bulanan, Sistem Kekayaan, utang, investasi, Google Drive, dan lainnya." },
  },
  {
    target: "glossary",
    icon: "glossary",
    kicker: { en: "Terms", id: "Kamus istilah" },
    title: { en: "Glossary", id: "Glosarium" },
    body: { en: "What every term in the app means — from Opening balance and Unbudgeted to Candlestick.", id: "Arti setiap istilah di aplikasi — dari Saldo awal dan Tidak teranggarkan sampai Candlestick." },
  },
];

/** tutorial singkat: `shot` = screenshot Panduan (public/guide), `section` = id bagian Panduan, `min` = perkiraan menit baca */
const STARTERS: { section: string; shot: string; min: number; title: Bi }[] = [
  { section: "tx-out", shot: "tx-out", min: 3, title: { en: "Record your first transaction", id: "Catat transaksi pertamamu" } },
  { section: "cf-budget", shot: "cf-budget", min: 4, title: { en: "Plan a monthly budget", id: "Susun anggaran bulanan" } },
  { section: "tx-pay", shot: "tx-pay", min: 4, title: { en: "Track debts and paylater", id: "Catat utang dan paylater" } },
];

const TOPICS: { section: string; icon: IconKey; title: Bi }[] = [
  { section: "tx-in", icon: "ledger", title: { en: "General Journal", id: "Jurnal Umum" } },
  { section: "cf-budget", icon: "cashflow", title: { en: "Monthly Cash Flow", id: "Arus Kas Bulanan" } },
  { section: "cf-debt", icon: "debt", title: { en: "Debt payments", id: "Pembayaran Utang" } },
  { section: "w-items", icon: "wealth", title: { en: "Wealth System", id: "Sistem Kekayaan" } },
  { section: "goals", icon: "goal", title: { en: "Financial Goals", id: "Tujuan Keuangan" } },
  { section: "invest", icon: "invest", title: { en: "Investments & market", id: "Investasi & pasar" } },
  { section: "journal", icon: "journal", title: { en: "Journal", id: "Jurnal" } },
  { section: "dict", icon: "dict", title: { en: "Spelling Dictionary", id: "Kamus Ejaan" } },
  { section: "dash", icon: "chart", title: { en: "Dashboard & charts", id: "Dasbor & diagram" } },
  { section: "drive", icon: "cloud", title: { en: "Google Drive", id: "Google Drive" } },
  { section: "claude", icon: "claude", title: { en: "Suggestions from Claude", id: "Usulan dari Claude" } },
  { section: "phone", icon: "phone", title: { en: "On a phone", id: "Di HP" } },
  { section: "vault", icon: "vault", title: { en: "Vaults & backup", id: "Vault & backup" } },
  { section: "settings", icon: "settings", title: { en: "Settings", id: "Pengaturan" } },
];

const Arrow = () => (
  <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-hover text-umber transition-colors duration-150 group-hover:bg-brass group-hover:text-on-brass">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
  </span>
);

export function LearnView({ lang, onOpen }: { lang: Lang; onOpen: (target: DocTarget, section?: string) => void }) {
  const L = (v: Bi) => (lang === "id" ? v.id : v.en);
  const [theme] = useTheme();
  const shot = (id: string) => `${import.meta.env.BASE_URL}guide/${id}-${lang === "id" ? "id" : "en"}-${theme}.webp`;
  const H2 = "font-display text-2xl font-semibold";
  const sub = "mt-1 text-sm text-umber";
  return (
    <div className="mx-auto max-w-5xl pb-12">
      <h1 className="font-display text-3xl font-semibold">{L({ en: "Learn", id: "Belajar" })}</h1>
      <p className={sub}>{L({ en: `Guide, glossary and short tutorials for using ${BRAND}.`, id: `Panduan, glosarium, dan tutorial singkat untuk memakai ${BRAND}.` })}</p>

      {/* unggulan */}
      <section className="mt-10">
        <h2 className={H2}>{L({ en: "Featured", id: "Unggulan" })}</h2>
        <p className={sub}>{L({ en: "Start here: everything about recording and reading your money.", id: "Mulai dari sini: semua tentang mencatat dan membaca keuanganmu." })}</p>
        <div className="mt-4 space-y-3">
          {FEATURED.map((f) => (
            <button key={f.target} type="button" onClick={() => onOpen(f.target)} className="group flex w-full items-center gap-5 border border-fog p-4 text-left transition-colors duration-150 hover:bg-hover">
              <span aria-hidden className="grid h-24 w-40 shrink-0 place-items-center rounded-md bg-brass/15 text-brass max-sm:hidden">
                <span className="scale-[1.8]">{ICONS[f.icon]}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-umber">{L(f.kicker)}</span>
                <span className="mt-0.5 block font-display text-xl font-semibold">{L(f.title)}</span>
                <span className="mt-1 block text-sm text-umber">{L(f.body)}</span>
              </span>
              <Arrow />
            </button>
          ))}
        </div>
      </section>

      {/* tutorial singkat */}
      <section className="mt-12">
        <h2 className={H2}>{L({ en: "Getting started", id: "Mulai di sini" })}</h2>
        <p className={sub}>{L({ en: "Short tutorials on the basics, a few minutes each.", id: "Tutorial singkat untuk dasar-dasarnya, beberapa menit saja." })}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STARTERS.map((s) => (
            <button key={s.section} type="button" onClick={() => onOpen("guide", s.section)} className="group overflow-hidden border border-fog p-3 text-left transition-colors duration-150 hover:bg-hover">
              <span className="relative block aspect-[16/9] overflow-hidden border border-fog bg-chrome">
                <img src={shot(s.shot)} alt="" loading="lazy" className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none" />
                <span className="absolute right-2 top-2 rounded bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">{s.min} {L({ en: "min", id: "menit" })}</span>
              </span>
              <span className="mt-3 block text-xs text-umber">{L({ en: "Tutorial", id: "Tutorial" })}</span>
              <span className="mt-0.5 block font-semibold">{L(s.title)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* per topik */}
      <section className="mt-12">
        <h2 className={H2}>{L({ en: "Browse by topic", id: "Jelajahi per topik" })}</h2>
        <p className={sub}>{L({ en: "Jump straight to the part of the guide for each feature.", id: "Langsung ke bagian panduan untuk tiap fitur." })}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TOPICS.map((tp) => (
            <button key={tp.section} type="button" onClick={() => onOpen("guide", tp.section)} className="group flex items-center gap-4 border border-fog p-3 text-left transition-colors duration-150 hover:bg-hover">
              <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-md bg-hover text-umber transition-colors duration-150 group-hover:text-brass">{ICONS[tp.icon]}</span>
              <span className="font-semibold">{L(tp.title)}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
