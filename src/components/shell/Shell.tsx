import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LANG_SHORT } from "@/lib/i18n";
import { BRAND } from "@/lib/brand";
import { useTheme } from "@/lib/theme";
import { OPEN_SETTINGS } from "@/lib/profile";
import { SettingsDialog, type SectionId } from "./SettingsDialog";

/** Kerangka bergaya VS Code: title bar (menu + kotak pencarian di tengah) · activity bar · sidebar · editor bertab · status bar. */

export type ShellTab = { id: string; label: string; icon: ReactNode; /** label kecil di pojok ikon, mis. "Beta" */ badge?: string };
export type MenuItem = { label: string; hint?: string; onClick: () => void; disabled?: boolean } | "sep";
export type ShellMenu = { label: string; items: MenuItem[] };

function Menus({ menus }: { menus: ShellMenu[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open == null) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={ref} className="app-no-drag flex items-center" role="menubar">
      {menus.map((m, i) => (
        <div key={m.label} className="relative">
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === i}
            onClick={() => setOpen(open === i ? null : i)}
            onMouseEnter={() => open != null && setOpen(i)}
            className={`h-7 rounded px-2 text-[13px] ${open === i ? "bg-hover" : "hover:bg-hover"}`}
          >
            {m.label}
          </button>
          {open === i && (
            <div role="menu" className="absolute left-0 top-8 z-50 min-w-56 rounded-md border border-fog bg-chrome-2 py-1 shadow-xl">
              {m.items.map((it, k) =>
                it === "sep" ? (
                  <div key={k} className="my-1 h-px bg-fog" />
                ) : (
                  <button
                    key={k}
                    type="button"
                    role="menuitem"
                    disabled={it.disabled}
                    onClick={() => { setOpen(null); it.onClick(); }}
                    className="flex w-full items-center justify-between gap-6 px-3 py-1 text-left text-[13px] hover:bg-brass hover:text-on-brass disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit"
                  >
                    <span>{it.label}</span>
                    {it.hint && <span className="text-xs text-umber">{it.hint}</span>}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function Shell({
  menus, title, root = BRAND, crumb, tabs, tools = [], docs, docsLabel, active, onTab, sidebar, status, actions, aside, asideOpen = false, onAsideToggle, asideLabel, asideBadge = false, children,
}: {
  /** tombol tambahan di kanan title bar (mis. Simpan), sebelum tombol sidebar */
  actions?: ReactNode;
  menus: ShellMenu[];
  title: string;
  /** akar breadcrumb (nama vault) */
  root?: string;
  /** tingkat ketiga breadcrumb (mis. bagian Aset/Kewajiban di Sistem Kekayaan) */
  crumb?: string;
  tabs: ShellTab[];
  /** halaman alat (mis. Kamus ejaan): di bagian BAWAH activity bar, di atas tombol buku & ⚙ */
  tools?: ShellTab[];
  /** halaman dokumentasi (Belajar, Panduan, Glosarium): tombol buku di atas ⚙ membuka yang PERTAMA (Belajar); semuanya menyalakan tombol itu */
  docs: ShellTab[];
  docsLabel: string;
  active: string;
  onTab: (id: string) => void;
  sidebar: ReactNode;
  /** isi sidebar KANAN (mis. Saran untukmu); tampil bila asideOpen */
  aside?: ReactNode;
  asideOpen?: boolean;
  /** ada → tombol toggle sidebar kanan di title bar (kanan tombol sidebar kiri) */
  onAsideToggle?: () => void;
  asideLabel?: string;
  /** titik merah di tombol sidebar kanan (mis. ada saran penting) */
  asideBadge?: boolean;
  status: ReactNode;
  children: ReactNode;
}) {
  const [sideOpen, setSideOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const [settingsSection, setSettingsSection] = useState<SectionId | undefined>();
  // dibuka dari dalam halaman (mis. "Atur nama panggilan" di sapaan Dasbor) → langsung ke bagian yang diminta
  useEffect(() => {
    const open = (e: Event) => { setSettingsSection((e as CustomEvent<SectionId | undefined>).detail); setSettingsOpen(true); };
    window.addEventListener(OPEN_SETTINGS, open);
    return () => window.removeEventListener(OPEN_SETTINGS, open);
  }, []);
  const { lang } = useLang();
  const [theme] = useTheme();
  const inDocs = docs.some((d) => d.id === active);
  const activeTab = [...tabs, ...tools, ...docs].find((x) => x.id === active) ?? tabs[0];
  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-paper text-ink">
      {/* title bar */}
      {/* app-drag: baris ini menyeret jendela (desktop) · app-titlebar: ruang kanan untuk tombol _ □ X */}
      <div className="app-drag app-titlebar grid h-9 shrink-0 grid-cols-[1fr_minmax(0,36rem)_1fr] items-center border-b border-fog bg-chrome pl-2">
        <div className="flex items-center gap-2">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" aria-hidden className="h-5 w-5 shrink-0" />
          <Menus menus={menus} />
        </div>
        <div className="flex h-6 items-center justify-center truncate rounded-md border border-fog bg-chrome-2 px-3 text-xs text-umber">
          <span className="truncate">{title}</span>
        </div>
        <div className="flex justify-end gap-1">
          {actions}
          {/* toggle sidebar kiri & kanan (ikon panel; bagian yang terbuka diisi) */}
          <button type="button" onClick={() => setSideOpen((o) => !o)} aria-pressed={sideOpen} aria-label={SIDE_LABEL.left[lang]} title={SIDE_LABEL.left[lang]} className="app-no-drag grid h-7 w-7 place-items-center rounded text-umber hover:bg-hover hover:text-ink">
            <PanelIcon side="left" on={sideOpen} />
          </button>
          {onAsideToggle && (
            <button type="button" onClick={onAsideToggle} aria-pressed={asideOpen} aria-label={asideLabel ?? SIDE_LABEL.right[lang]} title={asideLabel ?? SIDE_LABEL.right[lang]} className="app-no-drag relative grid h-7 w-7 place-items-center rounded text-umber hover:bg-hover hover:text-ink">
              <PanelIcon side="right" on={asideOpen} />
              {asideBadge && <span aria-hidden className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-red-800 ring-2 ring-chrome" />}
            </button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* activity bar: tab di atas, Settings ⚙ di paling bawah */}
        <nav className="flex w-12 shrink-0 flex-col items-center border-r border-fog bg-chrome py-1">
          <div role="tablist" aria-orientation="vertical" className="flex flex-col">
            {tabs.map((tb) => (
              <button
                key={tb.id}
                type="button"
                role="tab"
                aria-selected={active === tb.id}
                title={tb.badge ? `${tb.label} (${tb.badge})` : tb.label}
                aria-label={tb.badge ? `${tb.label} (${tb.badge})` : tb.label}
                onClick={() => onTab(tb.id)}
                className={`relative grid h-12 w-12 place-items-center text-xl ${active === tb.id ? "text-ink" : "text-umber hover:text-ink"}`}
              >
                {active === tb.id && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-0.5 bg-brass" />}
                {tb.icon}
                {tb.badge && (
                  <span aria-hidden className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-sm bg-brass px-1 text-[8px] font-bold uppercase leading-[11px] tracking-wide text-on-brass">
                    {tb.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
          {/* alat (Kamus ejaan): menempel di bawah, bersama Belajar & Pengaturan */}
          <div className="mt-auto flex flex-col">
            {tools.map((tb) => (
              <button
                key={tb.id}
                type="button"
                title={tb.label}
                aria-label={tb.label}
                aria-current={active === tb.id ? "page" : undefined}
                onClick={() => onTab(tb.id)}
                className={`relative grid h-12 w-12 place-items-center text-xl ${active === tb.id ? "text-ink" : "text-umber hover:text-ink"}`}
              >
                {active === tb.id && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-0.5 bg-brass" />}
                {tb.icon}
              </button>
            ))}
          </div>
          {/* tombol buku: membuka Belajar (pintu ke Panduan & Glosarium); menyala selama berada di salah satu halaman dokumentasi */}
          <button
            type="button"
            title={docsLabel}
            aria-label={docsLabel}
            aria-current={inDocs ? "page" : undefined}
            onClick={() => docs[0] && onTab(docs[0].id)}
            className={`relative grid h-12 w-12 place-items-center ${inDocs ? "text-ink" : "text-umber hover:text-ink"}`}
          >
            {inDocs && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-0.5 bg-brass" />}
            <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 6.5C10.5 5.2 8.3 4.5 5.5 4.5H3v13h2.5c2.8 0 5 .7 6.5 2 1.5-1.3 3.7-2 6.5-2H21v-13h-2.5c-2.8 0-5 .7-6.5 2Z" />
              <path d="M12 6.5v13" />
            </svg>
          </button>
          <button
            type="button"
            data-settings-toggle
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
            title={SETTINGS_TITLE[lang]}
            aria-label={SETTINGS_TITLE[lang]}
            onClick={() => { setSettingsSection(undefined); setSettingsOpen((o) => !o); }}
            className={`grid h-12 w-12 place-items-center text-xl ${settingsOpen ? "text-ink" : "text-umber hover:text-ink"}`}
          >
            ⚙
          </button>
        </nav>
        {settingsOpen && <SettingsDialog key={settingsSection ?? ""} onClose={closeSettings} section={settingsSection} />}

        {/* sidebar */}
        {/* flex kolom: bagian ber-`mt-auto` (mis. widget Pasar) menempel di bawah sidebar */}
        {sideOpen && <aside className="relative flex w-64 shrink-0 flex-col overflow-y-auto border-r border-fog bg-chrome">{sidebar}</aside>}

        {/* editor */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-6 shrink-0 items-center gap-1.5 px-4 text-xs text-umber">
            <span>{root}</span><span aria-hidden>›</span><span className={crumb ? "" : "text-ink"}>{activeTab.label}</span>
            {crumb && <><span aria-hidden>›</span><span className="text-ink">{crumb}</span></>}
          </div>
          <main className="relative min-h-0 flex-1 overflow-y-auto px-6 pb-10 pt-2 lg:px-10">
            <div className="mx-auto max-w-[88rem]">{children}</div>
          </main>
        </div>

        {/* sidebar kanan */}
        {asideOpen && aside && <aside className="flex w-80 shrink-0 flex-col border-l border-fog bg-chrome">{aside}</aside>}
      </div>

      {/* status bar */}
      <footer className="flex h-6 shrink-0 items-center justify-between gap-4 bg-brass px-3 text-xs text-on-brass">
        <div className="flex min-w-0 items-center gap-4 truncate">{status}</div>
        <button type="button" data-settings-toggle onClick={() => { setSettingsSection(undefined); setSettingsOpen((o) => !o); }} className="shrink-0 rounded px-1.5 hover:bg-white/20" title={SETTINGS_TITLE[lang]}>
          {theme === "dark" ? "☾" : "☀"} {LANG_SHORT[lang]}
        </button>
      </footer>
    </div>
  );
}

const SETTINGS_TITLE = { en: "Settings", id: "Pengaturan" } as const;

const SIDE_LABEL = {
  left: { en: "Toggle left sidebar", id: "Tampilkan/sembunyikan sidebar kiri" },
  right: { en: "Toggle right sidebar", id: "Tampilkan/sembunyikan sidebar kanan" },
} as const;

/** Ikon panel (gaya editor): jendela dengan kolom kiri/kanan; kolom itu DIISI saat sidebarnya terbuka. */
function PanelIcon({ side, on }: { side: "left" | "right"; on: boolean }) {
  const x = side === "left" ? 2.5 : 10.5;
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
      <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
      {on && <rect x={x} y="3.5" width="3" height="9" rx="0.5" fill="currentColor" stroke="none" />}
      <path d={side === "left" ? "M6 2.5v11" : "M10 2.5v11"} />
    </svg>
  );
}

/** Judul bagian sidebar bergaya Explorer (huruf kapital kecil). */
export function SideSection({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`shrink-0 border-b border-fog pb-3 ${className}`}>
      <h2 className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-umber">{title}</h2>
      {children}
    </section>
  );
}
