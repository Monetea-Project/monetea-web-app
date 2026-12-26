import { trapTab } from "@/lib/trap-tab";
import { Select } from "@/components/Picker";
import { LineIcon } from "@/components/LineIcon";
import { Pop } from "../Pop";
import { arrowPick, Segmented } from "@/components/Segmented";
import { bead } from "@/lib/stagger";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { DICT, LANG_NAMES, UI_LANGS, type Lang } from "@/lib/i18n";
import { useDebtMode } from "@/lib/debt-mode";
import { THEME_FX, UI_STYLES, useAurora, useDim, useTheme, useThemeFx, useThemePref, useUi, type UiStyle } from "@/lib/theme";
import { useCatPrefs } from "@/lib/cat-prefs";
import { ACCENTS, useAccent } from "@/lib/accent";
import { CHART_GRAINS, useChartGrain, useChartShade, useChartStyle, type ChartStyle } from "@/lib/chart-style";
import { SATURATIONS, SIGNAL, useSaturation, useSignal, type Saturation } from "@/lib/signal-color";
import { MOTION_PREFS, useMotionPref } from "@/lib/motion";
import { useNickname } from "@/lib/profile";
import { checkForUpdate, type CheckResult } from "@/components/UpdatePopup";
import { BRAND } from "@/lib/brand";

/**
 * Pengaturan sebagai POP-UP di tengah layar: menu bagian + kotak cari di kiri, isi bagian di kanan.
 * Tiap baris: judul + keterangan di kiri, kontrol di kanan. Kotak cari menyaring baris dari SEMUA bagian.
 * Ditutup lewat ×, Esc, atau klik di luar kotak.
 */

const UI = {
  title: { en: "Settings", id: "Pengaturan" },
  search: { en: "Search", id: "Cari" },
  noMatch: { en: "No settings match “{q}”", id: "Tidak ada pengaturan yang cocok dengan “{q}”" },
  close: { en: "Close", id: "Tutup" },
  // bagian
  profile: { en: "Profile", id: "Profil" },
  appearance: { en: "Appearance", id: "Tampilan" },
  chart: { en: "Charts", id: "Diagram" },
  language: { en: "Language", id: "Bahasa" },
  categories: { en: "Categories", id: "Kategori" },
  calc: { en: "Calculation", id: "Perhitungan" },
  about: { en: "About & updates", id: "Tentang & pembaruan" },
  // baris
  nick: { en: "Nickname", id: "Nama panggilan" },
  nickDesc: { en: "Used to greet you on the Dashboard. Leave empty for a greeting without a name. Saved with this vault.", id: "Dipakai untuk menyapamu di Dasbor. Kosongkan untuk sapaan tanpa nama. Tersimpan bersama vault ini." },
  nickPh: { en: "e.g. Hans", id: "mis. Hans" },
  theme: { en: "Theme", id: "Tema" },
  themeDesc: { en: "Auto is light from 6 am to 6 pm and dark at night", id: "Otomatis: terang jam 06.00–18.00, gelap di malam hari" },
  themeAuto: { en: "Auto", id: "Otomatis" },
  themeFx: { en: "Theme transition", id: "Animasi ganti tema" },
  themeFxDesc: { en: "Plays when you switch between light and dark", id: "Tampil saat berganti terang atau gelap" },
  swipe: { en: "Smooth", id: "Halus" },
  radial: { en: "Radial", id: "Radial" },
  light: { en: "Light", id: "Terang" },
  dark: { en: "Dark", id: "Gelap" },
  ui: { en: "Interface style", id: "Gaya tampilan" },
  uiDesc: { en: "Solid or glass cards and windows, with or without moving colours behind them", id: "Kartu dan jendela padat atau kaca, dengan atau tanpa warna bergerak di latar" },
  aurora: { en: "Aurora strength", id: "Kepekatan aurora" },
  auroraDesc: { en: "Moving colours behind the pages, following the accent colour", id: "Warna bergerak di latar, mengikuti warna aksen" },
  auroraMin: { en: "Soft", id: "Tipis" },
  auroraMax: { en: "Strong", id: "Pekat" },
  dim: { en: "Darkness", id: "Kegelapan" },
  dimDesc: { en: "Dims the background. Saved separately for Light and Dark.", id: "Meredupkan latar. Tersimpan terpisah untuk Terang dan Gelap." },
  dimLight: { en: "Bright", id: "Terang" },
  dimLightMax: { en: "Soft", id: "Lembut" },
  dimDark: { en: "Dark grey", id: "Abu gelap" },
  dimDarkMax: { en: "Pure black", id: "Hitam pekat" },
  accent: { en: "Accent colour", id: "Warna aksen" },
  accentDesc: { en: "For buttons, tabs, highlights and the aurora", id: "Untuk tombol, tab, sorotan, dan aurora" },
  sat: { en: "Up / down colours", id: "Warna naik / turun" },
  satDesc: { en: "Green and red in charts and numbers", id: "Hijau dan merah di grafik dan angka" },
  soft: { en: "Soft", id: "Lembut" },
  vivid: { en: "Vivid", id: "Tegas" },
  motion: { en: "Animation", id: "Animasi" },
  motionDesc: { en: "Moving parts like the heartbeat lines in the goal timeline. “Reduce” keeps them still.", id: "Bagian yang bergerak, seperti garis detak di timeline tujuan. “Kurangi” membuatnya diam." },
  system: { en: "Follow device", id: "Ikuti perangkat" },
  full: { en: "Full", id: "Penuh" },
  reduce: { en: "Reduce", id: "Kurangi" },
  chartType: { en: "Dashboard chart", id: "Jenis diagram Dasbor" },
  chartTypeDesc: { en: "How income and expenses are drawn", id: "Cara pemasukan dan pengeluaran digambar" },
  line: { en: "Line", id: "Garis" },
  lineDesc: { en: "Income vs expenses per period", id: "Pemasukan vs pengeluaran tiap periode" },
  area: { en: "Area", id: "Area" },
  areaDesc: { en: "Smooth curves, shaded income, dashed expenses", id: "Kurva halus, pemasukan berarsir, pengeluaran putus-putus" },
  candle: { en: "Candlestick", id: "Candlestick" },
  candleDesc: { en: "Balance up or down per period, trading style", id: "Saldo naik atau turun tiap periode, gaya trading" },
  shade: { en: "Gradient fill", id: "Gradasi warna" },
  shadeDesc: { en: "Shade the area under the lines in the Line chart. The Area chart is always shaded.", id: "Isian gradasi di bawah garis pada diagram Garis. Diagram Area selalu bergradasi." },
  grain: { en: "Points on the chart", id: "Titik di diagram" },
  grainDesc: { en: "Per day / week is more detailed, like the market price charts", id: "Per hari / minggu lebih rinci, seperti grafik harga di Pantau Pasar" },
  period: { en: "Per month / year", id: "Per bulan / tahun" },
  daily: { en: "Per day / week", id: "Per hari / minggu" },
  lang: { en: "Interface language", id: "Bahasa antarmuka" },
  langDesc: { en: "Menus, labels and number format", id: "Menu, label, dan format angka" },
  showDefaults: { en: "Show default categories", id: "Tampilkan kategori bawaan" },
  showDefaultsDesc: { en: "Built-in categories appear in the category suggestions", id: "Kategori bawaan muncul di saran kategori" },
  hidden: { en: "Hidden categories", id: "Kategori tersembunyi" },
  hiddenDesc: { en: "{n} categories hidden from suggestions", id: "{n} kategori disembunyikan dari saran" },
  hiddenNone: { en: "No categories are hidden", id: "Tidak ada kategori yang disembunyikan" },
  unhide: { en: "Show again", id: "Tampilkan lagi" },
  version: { en: "App version", id: "Versi aplikasi" },
  versionDesc: { en: `You are using ${BRAND} {v}. New versions are checked automatically, or check now.`, id: `Kamu memakai ${BRAND} {v}. Versi baru dicek otomatis, atau cek sekarang.` },
  check: { en: "Check for updates", id: "Cek pembaruan" },
  checking: { en: "Checking…", id: "Mengecek…" },
  upToDate: { en: "You have the latest version", id: "Kamu sudah memakai versi terbaru" },
  found: { en: "Version {v} is available, see the pop-up", id: "Versi {v} tersedia, lihat pop-up" },
  busy: { en: "Version {v} is being downloaded or is ready to install, see the pop-up", id: "Versi {v} sedang diunduh atau siap dipasang, lihat pop-up" },
  checkFailed: { en: "Could not check. Check your internet connection and try again.", id: "Tidak bisa mengecek. Periksa koneksi internet lalu coba lagi." },
  devBuild: { en: "Updates are only checked in the installed app", id: "Pembaruan hanya dicek di aplikasi yang terpasang" },
} satisfies Record<string, Record<Lang, string>>;

export type SectionId = "profile" | "appearance" | "chart" | "language" | "categories" | "calc" | "about";
const SECTIONS: SectionId[] = ["profile", "appearance", "chart", "language", "categories", "calc", "about"];
/** bagian terakhir yang dibuka diingat selama app berjalan */
let lastSection: SectionId = "appearance";

const ICON: Record<SectionId, ReactNode> = {
  profile: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c.9-3.6 3.9-5.6 7.5-5.6s6.6 2 7.5 5.6" /></>,
  appearance: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" /></>,
  chart: <><path d="M7 4v16M17 6v12" /><rect x="5" y="8" width="4" height="7" rx="0.5" /><rect x="15" y="10" width="4" height="5" rx="0.5" fill="currentColor" /></>,
  language: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" /></>,
  categories: <><path d="M4 4h7l9 9-7 7-9-9Z" /><circle cx="8" cy="8" r="1.3" fill="currentColor" /></>,
  about: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5" /><circle cx="12" cy="7.8" r="0.9" fill="currentColor" /></>,
  calc: <><rect x="5" y="3.5" width="14" height="17" rx="1.5" /><path d="M8 7.5h8M8.5 12h1M11.5 12h1M14.5 12h1M8.5 15.5h1M11.5 15.5h1M14.5 15.5h1" /></>,
};
const Icon = ({ id }: { id: SectionId }) => (
  <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">{ICON[id]}</svg>
);

/** Satu baris pengaturan: judul + keterangan di kiri, kontrol di kanan (turun ke bawah bila sempit).
 *  full: kontrol selebar baris, di HP saja ("phone") atau selalu di bawah judul ("always"). */
function Row({ title, desc, children, htmlFor, full }: { title: string; desc?: ReactNode; children?: ReactNode; htmlFor?: string; full?: "phone" | "always" }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-fog py-4 last:border-b-0">
      <div className="min-w-0 flex-1 basis-56">
        {htmlFor ? <label htmlFor={htmlFor} className="text-sm font-medium">{title}</label> : <p className="text-sm font-medium">{title}</p>}
        {desc && <p className="mt-0.5 text-xs text-umber">{desc}</p>}
      </div>
      {children && <div className={`max-w-full shrink-0 ${full === "always" ? "w-full" : full === "phone" ? "max-md:w-full" : ""}`}>{children}</div>}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors duration-150 ${checked ? "bg-brass" : "bg-fog"}`}
    >
      <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 motion-reduce:transition-none ${checked ? "translate-x-5" : ""}`} />
    </button>
  );
}

/** Tombol "Cek pembaruan" + hasilnya (pop-up pembaruan muncul sendiri bila ada versi baru). */
function UpdateCheck({ t }: { t: (k: keyof typeof UI) => string }) {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<CheckResult | null>(null);
  const run = async () => {
    setBusy(true);
    setRes(null);
    try { setRes(await checkForUpdate()); } catch (e) { setRes({ kind: "failed", message: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); }
  };
  const msg = !res ? "" : res.kind === "latest" ? t("upToDate") : res.kind === "found" ? t("found").replace("{v}", res.version)
    : res.kind === "busy" ? t("busy").replace("{v}", res.version) : res.kind === "dev" ? t("devBuild") : t("checkFailed");
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <button type="button" disabled={busy} onClick={() => void run()} className="rounded-lg border border-fog px-3 py-1.5 text-sm hover:bg-hover disabled:opacity-60">
        {busy ? t("checking") : t("check")}
      </button>
      <p role="status" aria-live="polite" className={`max-w-64 text-xs sm:text-right ${res?.kind === "failed" ? "text-red-800" : "text-umber"}`}>{msg}</p>
    </div>
  );
}

const UI_NAME: Record<UiStyle, string> = { flat: "Flat", "flat-aurora": "Flat + Aurora", glass: "Glassmorphism", "glass-aurora": "Glassmorphism + Aurora" };
/** Pratinjau mini gaya tampilan: kartu di atas garis; kartu kaca membuat garis di baliknya terbayang. */
function UiPreview({ kind }: { kind: UiStyle }) {
  const glass = kind.startsWith("glass");
  return (
    <span aria-hidden className="relative block h-14 w-full overflow-hidden rounded border border-fog bg-paper" style={kind.endsWith("aurora") ? { backgroundImage: "linear-gradient(120deg, color-mix(in srgb, var(--aurora-1) 45%, transparent), color-mix(in srgb, var(--aurora-2) 45%, transparent), color-mix(in srgb, var(--aurora-3) 45%, transparent))" } : undefined}>
      <span className="absolute inset-x-0 top-4 h-1.5 bg-umber/60" />
      <span className="absolute inset-x-0 top-8 h-1.5 bg-umber/60" />
      <span className={`absolute inset-y-2 left-1/4 right-1/4 rounded-md border border-fog ${glass ? "" : "bg-chrome-2"}`} style={glass ? { backgroundColor: "color-mix(in srgb, var(--color-chrome-2) 45%, transparent)", backdropFilter: "blur(3px)" } : undefined} />
    </span>
  );
}

/** Pratinjau mini jenis diagram (dipakai di kartu pilihan). */
function ChartPreview({ kind }: { kind: ChartStyle }) {
  const { pos: G, neg: R } = useSignal();
  if (kind === "area") {
    return (
      <svg aria-hidden viewBox="0 0 120 56" className="h-14 w-full">
        <defs>
          <linearGradient id="settings-area-prev" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={G} stopOpacity="0.35" />
            <stop offset="100%" stopColor={G} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d="M6,40 C14,40 22,28 30,28 C38,28 46,36 54,34 C62,32 70,16 78,16 C86,16 94,24 102,22 C108,20 112,14 116,12 L116,52 L6,52 Z" fill="url(#settings-area-prev)" />
        <path d="M6,40 C14,40 22,28 30,28 C38,28 46,36 54,34 C62,32 70,16 78,16 C86,16 94,24 102,22 C108,20 112,14 116,12" fill="none" stroke={G} strokeWidth="2.5" />
        <path d="M6,46 C14,46 22,42 30,42 C38,42 46,26 54,26 C62,26 70,36 78,36 C86,36 94,30 102,30 C108,30 112,34 116,34" fill="none" stroke={R} strokeWidth="2" strokeDasharray="4 4" />
      </svg>
    );
  }
  if (kind === "line") {
    return (
      <svg aria-hidden viewBox="0 0 120 56" className="h-14 w-full">
        <polyline points="6,40 30,30 54,34 78,18 102,22 116,12" fill="none" stroke={G} strokeWidth="2.5" strokeLinejoin="round" />
        <polyline points="6,46 30,42 54,26 78,36 102,30 116,34" fill="none" stroke={R} strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    );
  }
  // [x, open, close, high, low]
  const c: [number, number, number, number, number][] = [[12, 40, 30, 26, 44], [30, 30, 36, 24, 40], [48, 36, 22, 18, 38], [66, 22, 26, 16, 30], [84, 26, 12, 8, 30], [102, 12, 18, 6, 22]];
  return (
    <svg aria-hidden viewBox="0 0 120 56" className="h-14 w-full">
      {c.map(([x, o, cl, h, l]) => {
        const col = cl <= o ? G : R; // y kecil = nilai tinggi
        return (
          <g key={x}>
            <line x1={x} x2={x} y1={h} y2={l} stroke={col} strokeWidth="1.5" />
            <rect x={x - 5} y={Math.min(o, cl)} width="10" height={Math.max(Math.abs(o - cl), 1.5)} rx="1" fill={col} />
          </g>
        );
      })}
      <line x1="2" x2="118" y1="52" y2="52" stroke="currentColor" strokeOpacity="0.2" />
    </svg>
  );
}

export function SettingsDialog({ onClose, section: initial }: { onClose: () => void; section?: SectionId }) {
  const { lang, picked, setLang } = useLang();
  const t = (k: keyof typeof UI) => UI[k][lang];
  const [theme] = useTheme();
  const [themePref, setThemePref] = useThemePref();
  const [themeFx, setThemeFx] = useThemeFx();
  const [ui, setUi] = useUi();
  const [aurora, setAurora] = useAurora();
  const [dim, setDim] = useDim(theme);
  const catPrefs = useCatPrefs();
  const [accent, setAccent] = useAccent();
  const [sat, setSat] = useSaturation();
  const [chartStyle, setChartStyle] = useChartStyle();
  const [chartGrain, setChartGrain] = useChartGrain();
  const [chartShade, setChartShade] = useChartShade();
  const [motion, setMotion] = useMotionPref();
  const [nick, setNick] = useNickname();
  const [debtMode, setDebtMode] = useDebtMode();
  const d = DICT[lang];
  const [section, setSectionState] = useState<SectionId>(() => (initial && SECTIONS.includes(initial) ? (lastSection = initial) : lastSection));
  const setSection = (s: SectionId) => { lastSection = s; setSectionState(s); };
  const [q, setQ] = useState("");
  const setList = useRef<HTMLDivElement>(null);
  const markAt = useRef(section);
  useLayoutEffect(() => {
    const list = setList.current;
    if (markAt.current !== section && list) bead(list.querySelectorAll<HTMLElement>(".set-goo > i"), list.querySelector("[aria-current]"));
    markAt.current = section;
  }, [section]);

  // HP: halaman penuh bertingkat ala Facebook (daftar bagian → isi bagian), bukan pop-up
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setMobile(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const [mSection, setMSection] = useState<SectionId | null>(initial && SECTIONS.includes(initial) ? initial : null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      trapTab(e, boxRef.current);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  // saat dibuka: fokus ke pop-up · saat ditutup: fokus kembali ke tombol yang membukanya (⚙ / status bar)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    boxRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  // Semua baris, per bagian. `find` = teks yang dicocokkan kotak cari (judul + keterangan + kata kunci).
  const rows: { section: SectionId; key: string; find: string; node: ReactNode }[] = [
    {
      section: "profile", key: "nick", find: `${t("nick")} ${t("nickDesc")} nama name nickname panggilan sapaan greeting profil profile`,
      node: (
        <Row title={t("nick")} desc={t("nickDesc")} htmlFor="s-nick">
          <input id="s-nick" className="field !w-full !max-w-56 !py-1.5" maxLength={40} placeholder={t("nickPh")} value={nick} onChange={(e) => setNick(e.target.value)} />
        </Row>
      ),
    },
    {
      section: "appearance", key: "theme", find: `${t("theme")} ${t("themeDesc")} ${t("light")} ${t("dark")} ${t("themeAuto")} theme jam siang malam`,
      node: (
        <Row title={t("theme")} desc={t("themeDesc")}>
          <Segmented label={t("theme")} value={themePref} onChange={setThemePref} options={[
            { value: "light", label: t("light"), icon: <LineIcon name="sun" size={16} stroke={1.5} /> },
            { value: "dark", label: t("dark"), icon: <LineIcon name="moon" size={16} stroke={1.5} /> },
            { value: "auto", label: t("themeAuto"), icon: <LineIcon name="clock" size={16} stroke={1.5} /> },
          ]} />
        </Row>
      ),
    },
    {
      section: "appearance", key: "ui", find: `${t("ui")} ${t("uiDesc")} ${Object.values(UI_NAME).join(" ")} kaca glass aurora datar`,
      node: (
        <Row title={t("ui")} desc={t("uiDesc")} full="always">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3" role="radiogroup" aria-label={t("ui")} onKeyDown={arrowPick}>
            {UI_STYLES.map((k) => {
              const on = ui === k;
              return (
                <button key={k} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => setUi(k)} className={`flex flex-col gap-2 rounded-lg border p-2 text-left transition-colors duration-150 ${on ? "border-brass bg-hover ring-1 ring-brass" : "border-fog hover:bg-hover"}`}>
                  <UiPreview kind={k} />
                  <span className="flex flex-1 items-start justify-between gap-2 text-xs font-medium">
                    {UI_NAME[k]}
                    <span aria-hidden className={`grid size-4 shrink-0 place-items-center rounded-full border text-[10px] ${on ? "border-brass bg-brass text-on-brass" : "border-fog"}`}>{on && <LineIcon name="check" stroke={2.6} />}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Row>
      ),
    },
    {
      section: "appearance", key: "themeFx", find: `${t("themeFx")} ${t("themeFxDesc")} ${THEME_FX.map((f) => t(f)).join(" ")} transisi matahari bulan`,
      node: (
        <Row title={t("themeFx")} desc={t("themeFxDesc")}>
          <Segmented label={t("themeFx")} value={themeFx} onChange={setThemeFx} options={THEME_FX.map((f) => ({ value: f, label: t(f) }))} />
        </Row>
      ),
    },
    {
      section: "appearance", key: "dim", find: `${t("dim")} ${t("dimDesc")}`,
      node: (
        <Row title={t("dim")} desc={t("dimDesc")} htmlFor="s-dim" full="phone">
          <div className="grid grid-cols-[minmax(0,1fr)_2.25rem] items-center gap-x-3 gap-y-1 md:w-60">
            <input id="s-dim" type="range" min={0} max={100} step={5} value={dim} onChange={(e) => setDim(Number(e.target.value))} className="range" style={{ "--v": `${dim}%` } as CSSProperties} aria-valuetext={`${dim}%`} />
            <span className="text-right text-xs tabular-nums text-umber">{dim}%</span>
            <div className="flex justify-between text-xs text-umber">
              <span>{t(theme === "dark" ? "dimDark" : "dimLight")}</span>
              <span>{t(theme === "dark" ? "dimDarkMax" : "dimLightMax")}</span>
            </div>
          </div>
        </Row>
      ),
    },
    ...(ui.endsWith("aurora") ? [{
      section: "appearance" as const, key: "aurora", find: `${t("aurora")} ${t("auroraDesc")} background latar glass`,
      node: (
        <Row title={t("aurora")} desc={t("auroraDesc")} htmlFor="s-aurora" full="phone">
          <div className="grid grid-cols-[minmax(0,1fr)_2.25rem] items-center gap-x-3 gap-y-1 md:w-60">
            <input id="s-aurora" type="range" min={5} max={100} step={5} value={aurora} onChange={(e) => setAurora(Number(e.target.value))} className="range" style={{ "--v": `${((aurora - 5) / 95) * 100}%` } as CSSProperties} aria-valuetext={`${aurora}%`} />
            <span className="text-right text-xs tabular-nums text-umber">{aurora}%</span>
            <div className="flex justify-between text-xs text-umber"><span>{t("auroraMin")}</span><span>{t("auroraMax")}</span></div>
          </div>
        </Row>
      ),
    }] : []),
    {
      section: "appearance", key: "accent", find: `${t("accent")} ${t("accentDesc")} ${ACCENTS.map((a) => a.name[lang]).join(" ")}`,
      node: (
        <Row title={t("accent")} desc={t("accentDesc")}>
          <div className="flex max-w-72 flex-wrap gap-2 md:justify-end" role="radiogroup" aria-label={t("accent")} onKeyDown={arrowPick}>
            {ACCENTS.map((a) => {
              const on = a.id === accent;
              const nm = a.name[lang];
              const c = theme === "dark" ? a.dark : a.light;
              return (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  title={nm}
                  aria-label={nm}
                  onClick={() => setAccent(a.id)}
                  className={`grid h-7 w-7 place-items-center rounded-full text-xs ring-offset-2 ring-offset-chrome-2 transition-shadow duration-150 ${on ? "ring-2 ring-ink" : "hover:ring-2 hover:ring-fog"}`}
                  style={{ background: c.accent, color: c.on }}
                >
                  {on && <LineIcon name="check" stroke={2.6} />}
                </button>
              );
            })}
          </div>
        </Row>
      ),
    },
    {
      section: "appearance", key: "saturation", find: `${t("sat")} ${t("satDesc")} ${t("soft")} ${t("vivid")} saturasi saturation hijau merah green red warna pemasukan aset pengeluaran utang income assets expenses debts`,
      node: (
        <Row title={t("sat")} desc={t("satDesc")}>
          <Segmented label={t("sat")} value={sat} onChange={setSat} options={SATURATIONS.map((s: Saturation) => ({
            value: s,
            label: t(s),
            icon: (
              <span aria-hidden className="inline-flex gap-0.5">
                <i className="size-3 rounded-sm" style={{ background: SIGNAL[s][theme].pos }} />
                <i className="size-3 rounded-sm" style={{ background: SIGNAL[s][theme].neg }} />
              </span>
            ),
          }))} />
        </Row>
      ),
    },
    {
      section: "appearance", key: "motion", find: `${t("motion")} ${t("motionDesc")} ${t("system")} ${t("full")} ${t("reduce")} animasi animation gerak motion detak heartbeat`,
      node: (
        <Row title={t("motion")} desc={t("motionDesc")}>
          <Segmented label={t("motion")} value={motion} onChange={setMotion} options={MOTION_PREFS.map((m) => ({ value: m, label: t(m) }))} />
        </Row>
      ),
    },
    {
      section: "chart", key: "chartType", find: `${t("chartType")} ${t("chartTypeDesc")} ${t("line")} ${t("area")} ${t("areaDesc")} ${t("candle")} ${t("candleDesc")} grafik chart diagram dashboard trading kurva buka tertinggi terendah tutup open high low close`,
      node: (
        <Row title={t("chartType")} desc={t("chartTypeDesc")} full="always">
          <div className="grid gap-2 md:grid-cols-3 md:gap-3" role="radiogroup" aria-label={t("chartType")} onKeyDown={arrowPick}>
            {(["line", "area", "candle"] as const).map((k) => {
              const on = chartStyle === k;
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setChartStyle(k)}
                  className={`flex items-center gap-3 rounded-lg border p-3 text-left md:flex-col md:items-stretch md:justify-start md:gap-2 transition-colors duration-150 ${on ? "border-brass bg-hover ring-1 ring-brass" : "border-fog hover:bg-hover"}`}
                >
                  <span className="w-28 shrink-0 md:w-auto"><ChartPreview kind={k} /></span>
                  <span className="min-w-0 flex-1 md:flex-none">
                  <span className="flex items-center justify-between text-sm font-medium">
                    {t(k)}
                    <span aria-hidden className={`grid size-4 shrink-0 place-items-center rounded-full border text-[10px] ${on ? "border-brass bg-brass text-on-brass" : "border-fog"}`}>{on && <LineIcon name="check" stroke={2.6} />}</span>
                  </span>
                  <span className="mt-1 block text-xs text-umber">{t(k === "line" ? "lineDesc" : k === "area" ? "areaDesc" : "candleDesc")}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Row>
      ),
    },
    {
      section: "chart", key: "shade", find: `${t("shade")} ${t("shadeDesc")} gradasi gradient isian fill arsir`,
      node: (
        <Row title={t("shade")} desc={t("shadeDesc")}>
          <Switch label={t("shade")} checked={chartShade} onChange={setChartShade} />
        </Row>
      ),
    },
    {
      section: "chart", key: "grain", find: `${t("grain")} ${t("grainDesc")} ${t("period")} ${t("daily")} hitungan detail harian mingguan bulanan tahunan daily weekly monthly`,
      node: (
        <Row title={t("grain")} desc={t("grainDesc")}>
          <Segmented label={t("grain")} value={chartGrain} onChange={setChartGrain} options={CHART_GRAINS.map((g) => ({ value: g, label: t(g) }))} />
        </Row>
      ),
    },
    {
      section: "language", key: "lang", find: `${t("lang")} ${t("langDesc")} language bahasa ${UI_LANGS.map((l) => LANG_NAMES[l]).join(" ")}`,
      node: (
        <Row title={t("lang")} desc={t("langDesc")} htmlFor="s-lang">
          <Select id="s-lang" className="field !w-auto !py-1.5 pr-8" value={picked} onChange={(e) => setLang(e.target.value as Lang)}>
            {UI_LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
          </Select>
        </Row>
      ),
    },
    {
      section: "categories", key: "showDefaults", find: `${t("showDefaults")} ${t("showDefaultsDesc")}`,
      node: (
        <Row title={t("showDefaults")} desc={t("showDefaultsDesc")}>
          <Switch label={t("showDefaults")} checked={!catPrefs.prefs.hideDefaults} onChange={(v) => catPrefs.setHideDefaults(!v)} />
        </Row>
      ),
    },
    {
      section: "categories", key: "hidden", find: `${t("hidden")} ${t("unhide")}`,
      node: (
        <Row title={t("hidden")} desc={catPrefs.prefs.hidden.length ? t("hiddenDesc").replace("{n}", String(catPrefs.prefs.hidden.length)) : t("hiddenNone")}>
          {catPrefs.prefs.hidden.length > 0 && (
            <button type="button" onClick={catPrefs.unhideAll} className="rounded-lg border border-fog px-3 py-1.5 text-sm hover:bg-hover">
              {t("unhide")}
            </button>
          )}
        </Row>
      ),
    },
    {
      // CARA HITUNG UTANG — pilihan vault (lib/debt-mode.ts), bisa dibalik kapan saja; data transaksi tidak berubah
      section: "calc", key: "debtMode", find: `${d["fin.dm.title"]} ${d["fin.dm.pay"]} ${d["fin.dm.buy"]} ${d["fin.dm.payNote"]} ${d["fin.dm.buyNote"]} utang debt paylater cicilan pengeluaran expense`,
      node: (
        <Row title={d["fin.dm.title"]} desc={d[debtMode === "pay" ? "fin.dm.payNote" : "fin.dm.buyNote"]}>
          <Segmented label={d["fin.dm.title"]} value={debtMode} onChange={setDebtMode} options={[{ value: "pay", label: d["fin.dm.pay"] }, { value: "buy", label: d["fin.dm.buy"] }]} />
        </Row>
      ),
    },
    {
      section: "about", key: "version", find: `${t("version")} ${t("check")} versi version update pembaruan perbarui tentang about`,
      node: (
        <Row title={t("version")} desc={t("versionDesc").replace("{v}", __APP_VERSION__)}>
          <UpdateCheck t={t} />
        </Row>
      ),
    },
  ];

  const needle = q.trim().toLowerCase();
  const matches = needle ? rows.filter((r) => `${UI[r.section][lang]} ${r.find}`.toLowerCase().includes(needle)) : [];
  const hitSections = new Set(matches.map((r) => r.section));

  if (mobile) {
    const searching = !!needle;
    const back = () => { if (searching) setQ(""); else if (mSection) setMSection(null); else onClose(); };
    const title = searching ? t("search") : mSection ? UI[mSection][lang] : t("title");
    return (
      <Pop kind="page" ref={boxRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("title")} data-shot="settings" className="app-no-drag fixed inset-0 z-[60] flex flex-col bg-paper text-ink outline-none">
        <header className="flex h-14 shrink-0 items-center gap-3 px-3">
          <button type="button" aria-label={lang === "id" ? "Kembali" : "Back"} onClick={back} className="grid h-10 w-10 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink">
            <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
          </button>
          <h2 id="settings-title" className="truncate text-lg font-semibold">{title}</h2>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto pb-6">
          {!mSection && (
            <label className="mx-4 mb-2 flex items-center gap-2 rounded-full bg-chrome px-4 py-2.5 text-umber focus-within:ring-1 focus-within:ring-brass">
              <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-umber" />
            </label>
          )}
          {searching ? (
            matches.length ? (
              SECTIONS.filter((s) => hitSections.has(s)).map((s) => (
                <section key={s} className="mb-4 px-4">
                  <h3 className="font-display text-lg font-semibold">{UI[s][lang]}</h3>
                  {matches.filter((r) => r.section === s).map((r) => <Fragment key={r.key}>{r.node}</Fragment>)}
                </section>
              ))
            ) : (
              <p className="py-10 text-center text-sm text-umber">{t("noMatch").replace("{q}", q.trim())}</p>
            )
          ) : mSection ? (
            <section className="px-4">{rows.filter((r) => r.section === mSection).map((r) => <Fragment key={r.key}>{r.node}</Fragment>)}</section>
          ) : (
            SECTIONS.map((s) => (
              <button key={s} type="button" data-section={s} onClick={() => setMSection(s)} className="flex w-full items-center gap-4 px-4 py-2.5 text-left hover:bg-hover">
                <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-chrome-2 text-ink"><Icon id={s} /></span>
                <span className="flex-1 text-sm font-medium">{UI[s][lang]}</span>
                <span aria-hidden className="text-umber"><LineIcon name="right" /></span>
              </button>
            ))
          )}
        </div>
      </Pop>
    );
  }

  return (
    <Pop
      // app-no-drag: lapisan ini menutupi title bar (area seret jendela Electron) — klik di sana menutup pop-up, bukan menyeret jendela
      className="app-no-drag fixed inset-0 z-50 grid place-items-center p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={boxRef}
        data-shot="settings"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="flex h-[min(40rem,88dvh)] w-[min(62rem,100%)] flex-col overflow-hidden rounded-2xl border border-fog bg-chrome-2 text-ink shadow-2xl outline-none"
      >
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-fog px-4">
          <h2 id="settings-title" className="text-sm font-semibold">{t("title")}</h2>
          <button type="button" aria-label={t("close")} title={`${t("close")} (Esc)`} onClick={onClose} className="grid h-8 w-8 place-items-center rounded text-xl leading-none text-umber hover:bg-hover hover:text-ink">×</button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* kiri: cari + menu bagian (layar sempit: strip di atas yang bisa digeser) */}
          <nav className="flex shrink-0 flex-row items-center gap-1 overflow-x-auto border-b border-fog bg-chrome p-2 md:w-56 md:flex-col md:items-stretch md:overflow-y-auto md:overflow-x-visible md:border-b-0 md:border-r md:p-3" aria-label={t("title")}>
            <label className="flex w-36 shrink-0 items-center gap-2 rounded-lg border border-fog bg-paper px-2.5 py-1.5 text-umber focus-within:border-brass md:mb-2 md:w-auto">
              <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("search")}
                aria-label={t("search")}
                className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-umber"
              />
            </label>
            <div ref={setList} className="set-list" style={{ "--i": SECTIONS.indexOf(section) } as CSSProperties}>
            {!needle && <span aria-hidden className="set-goo"><i /><i /><i /></span>}
            {SECTIONS.map((s) => {
              const on = needle ? hitSections.has(s) : section === s;
              const dimmed = !!needle && !hitSections.has(s);
              return (
                <button
                  key={s}
                  type="button"
                  data-section={s}
                  aria-current={!needle && section === s ? "page" : undefined}
                  onClick={() => { setQ(""); setSection(s); }}
                  className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-sm ${on ? (needle ? "bg-hover font-medium text-ink" : "font-medium text-on-brass") : "text-umber hover:bg-hover hover:text-ink"} ${dimmed ? "opacity-50" : ""}`}
                >
                  <Icon id={s} />
                  {UI[s][lang]}
                </button>
              );
            })}
            </div>
          </nav>

          {/* kanan: isi bagian (atau hasil pencarian dari semua bagian) */}
          <div className="min-w-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
            {needle ? (
              matches.length ? (
                SECTIONS.filter((s) => hitSections.has(s)).map((s) => (
                  <section key={s} className="mb-4">
                    <h3 className="font-display text-lg font-semibold">{UI[s][lang]}</h3>
                    {matches.filter((r) => r.section === s).map((r) => <Fragment key={r.key}>{r.node}</Fragment>)}
                  </section>
                ))
              ) : (
                <p className="py-10 text-center text-sm text-umber">{t("noMatch").replace("{q}", q.trim())}</p>
              )
            ) : (
              <section>
                <h3 className="font-display text-lg font-semibold">{UI[section][lang]}</h3>
                {rows.filter((r) => r.section === section).map((r) => <Fragment key={r.key}>{r.node}</Fragment>)}
              </section>
            )}
          </div>
        </div>
      </div>
    </Pop>
  );
}
