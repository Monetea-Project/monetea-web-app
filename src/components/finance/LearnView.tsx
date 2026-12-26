import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { BRAND } from "@/lib/brand";
import { useTheme } from "@/lib/theme";
import { moveFrom, rise, spotsOf } from "../../lib/stagger";
import { isMorphing, isPhone } from "../../lib/unfold";

// Tab BELAJAR (tombol buku di activity bar): pintu masuk ke Panduan & Glosarium.
//  · Unggulan     — Panduan (kartu utama) & Glosarium
//  · Mulai di sini — tutorial singkat (perkiraan menit baca) → langsung ke bagian Panduan; gambar = screenshot Panduan
//  · Per topik    — baris ikon per fitur → bagian Panduan yang sesuai
// Semua tautan memanggil onOpen(DocLink) → FinancePage pindah tab lalu menggulir ke bagian itu.
// data-doc = titik morph ke Panduan · data-part = ikut stagger dan layout animation · data-grid = kolomnya bisa berubah

type Bi = { en: string; id: string };
/** kind = yang berpindah saat halaman tujuan dibuka: gambar tutorial atau judul */
export type DocLink = { target: "guide" | "glossary"; section?: string; kind: "shot" | "title" };

/** ikon garis sederhana (24×24, stroke = currentColor) */
const ico = (d: ReactNode) => (
  <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" className="block shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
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

const FEATURED: { target: DocLink["target"]; icon: IconKey; wide?: boolean; title: Bi; body: Bi }[] = [
  {
    target: "guide",
    icon: "book",
    wide: true,
    title: { en: `${BRAND} Guide`, id: `Panduan ${BRAND}` },
    body: { en: "How money flows through the app, and how to record it with every feature, from the General Journal to Google Drive.", id: "Alur uang di aplikasi dan cara mencatat dengan setiap fitur, dari Jurnal Umum sampai Google Drive." },
  },
  {
    target: "glossary",
    icon: "glossary",
    title: { en: "Glossary", id: "Glosarium" },
    body: { en: "What every term in the app means, from Opening balance to Candlestick.", id: "Arti setiap istilah di aplikasi, dari Saldo awal sampai Candlestick." },
  },
];

/** tutorial singkat: `shot` = screenshot Panduan (public/guide), `section` = id bagian Panduan, `min` = perkiraan menit baca,
 *  `left` = geseran gambar (2× lebar bingkai) ke bagian yang dibahas: formulir untuk transaksi, awal tabel untuk anggaran */
const STARTERS: { section: string; shot: string; min: number; left: string; title: Bi }[] = [
  { section: "tx-out", shot: "tx-out", min: 3, left: "-85%", title: { en: "Record your first transaction", id: "Catat transaksi pertamamu" } },
  { section: "cf-budget", shot: "cf-budget", min: 4, left: "-7%", title: { en: "Plan a monthly budget", id: "Susun anggaran bulanan" } },
  { section: "tx-pay", shot: "tx-pay", min: 4, left: "-85%", title: { en: "Track debts and paylater", id: "Catat utang dan paylater" } },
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
  { section: "drive", icon: "cloud", title: { en: "Storage & Backup", id: "Penyimpanan & Pencadangan" } },
  { section: "claude", icon: "claude", title: { en: "Suggestions from Claude", id: "Usulan dari Claude" } },
  { section: "phone", icon: "phone", title: { en: "On a phone", id: "Di HP" } },
  { section: "vault", icon: "vault", title: { en: "Vaults & backup", id: "Vault & backup" } },
  { section: "settings", icon: "settings", title: { en: "Settings", id: "Pengaturan" } },
];

const Arrow = () => (
  <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="ml-auto shrink-0 text-umber transition-colors duration-150 group-hover:text-ink"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

const CARD = "group border border-fog bg-chrome p-4 text-left transition-colors duration-150 hover:bg-hover rounded-2xl";

export function LearnView({ lang, onOpen }: { lang: Lang; onOpen: (link: DocLink) => void }) {
  const L = (v: Bi) => (lang === "id" ? v.id : v.en);
  const [theme] = useTheme();
  const shot = (id: string) => `${import.meta.env.BASE_URL}guide/${id}-${lang === "id" ? "id" : "en"}-${theme}.webp`;
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const parts = () => [...el.querySelectorAll<HTMLElement>("[data-part]")];
    const cols = () => [...el.querySelectorAll("[data-grid]")].map((g) => getComputedStyle(g).gridTemplateColumns.split(" ").length).join();
    // HP: Shell sudah memunculkan isi halaman berurutan · kembali dari Panduan: morph saja yang bergerak
    if (!isPhone() && !isMorphing()) rise(parts(), 40, 14);
    // panel samping dibuka/ditutup → jumlah kolom berubah → kartu bergeser ke tempat barunya
    let spots = spotsOf(parts()), count = cols();
    const watch = new ResizeObserver(() => {
      const now = spotsOf(parts()), next = cols();
      if (next !== count && !isPhone()) moveFrom(spots, now);
      spots = now;
      count = next;
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const head = (title: Bi, note: Bi) => (
    <div data-part className="border-b border-fog pb-2">
      <h2 className="font-display text-lg font-semibold">{L(title)}</h2>
      <p className="mt-1 text-sm text-umber">{L(note)}</p>
    </div>
  );
  return (
    <div ref={root} className="@container mx-auto max-w-5xl pb-12">
      <div data-part className="mt-6 border-b border-fog pb-4">
        <h1 className="font-display text-3xl font-semibold">{L({ en: "Learn", id: "Belajar" })}</h1>
        <p className="mt-1 text-sm text-umber">{L({ en: `Guide, glossary and short tutorials for using ${BRAND}`, id: `Panduan, glosarium, dan tutorial singkat untuk memakai ${BRAND}` })}</p>
      </div>

      {/* unggulan */}
      <section className="mt-8">
        {head({ en: "Featured", id: "Unggulan" }, { en: "Everything about recording and reading your money", id: "Semua tentang mencatat dan membaca keuanganmu" })}
        <div data-grid className="mt-4 grid gap-4 @2xl:grid-cols-3">
          {FEATURED.map((f) => (
            <button key={f.target} data-part type="button" onClick={() => onOpen({ target: f.target, kind: "title" })} className={`${CARD} flex flex-col ${f.wide ? "@2xl:col-span-2" : ""}`}>
              <span className="flex w-full items-center gap-3">
                <span className="text-umber">{ICONS[f.icon]}</span>
                <span data-doc={`title-${f.target}`} className="font-display text-lg font-semibold">{L(f.title)}</span>
                <Arrow />
              </span>
              <span className="mt-2 block text-pretty text-sm text-umber">{L(f.body)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* tutorial singkat */}
      <section className="mt-12">
        {head({ en: "Getting started", id: "Mulai di sini" }, { en: "Short tutorials on the basics, a few minutes each", id: "Tutorial singkat untuk dasar-dasarnya, beberapa menit saja" })}
        <div data-grid className="mt-4 grid gap-4 @lg:grid-cols-2 @3xl:grid-cols-3">
          {STARTERS.map((s) => (
            <button key={s.section} data-part type="button" onClick={() => onOpen({ target: "guide", section: s.section, kind: "shot" })} className={CARD}>
              <span data-doc={`shot-${s.section}`} className="relative block aspect-video overflow-hidden rounded border border-fog">
                <img src={shot(s.shot)} alt="" loading="lazy" style={{ left: s.left }} className="absolute top-0 w-[200%] max-w-none" />
              </span>
              <span className="mt-3 block font-semibold">{L(s.title)}</span>
              <span className="mt-1 block text-xs text-umber">{s.min} {L({ en: "min read", id: "menit baca" })}</span>
            </button>
          ))}
        </div>
      </section>

      {/* per topik */}
      <section className="mt-12">
        {head({ en: "Browse by topic", id: "Jelajahi per topik" }, { en: "Straight to the part of the guide for each feature", id: "Langsung ke bagian Panduan untuk tiap fitur" })}
        <div data-grid className="mt-2 grid gap-x-4 @lg:grid-cols-2 @3xl:grid-cols-3">
          {TOPICS.map((tp) => (
            <button key={tp.section} data-part type="button" onClick={() => onOpen({ target: "guide", section: tp.section, kind: "title" })} className="flex min-h-12 items-center gap-3 rounded-lg px-3 text-left transition-colors duration-150 hover:bg-hover">
              <span className="text-umber">{ICONS[tp.icon]}</span>
              <span data-doc={`title-${tp.section}`} className="font-medium">{L(tp.title)}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
