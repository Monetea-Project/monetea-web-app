import { LineIcon } from "@/components/LineIcon";
import { Pop } from "../Pop";
import { staggerIn } from "../../lib/stagger";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type UIEvent } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LANG_NAMES, LANG_SHORT, UI_LANGS } from "@/lib/i18n";
import { BRAND } from "@/lib/brand";
import { useTheme } from "@/lib/theme";
import { OPEN_SETTINGS, useNickname } from "@/lib/profile";
import { gdriveApi, type GDriveStatus } from "@/lib/vault-api";
import { SettingsDialog, type SectionId } from "./SettingsDialog";

/** Kerangka bergaya VS Code: title bar (menu + kotak pencarian di tengah) · activity bar · sidebar · editor bertab · status bar. */

export type ShellTab = { id: string; label: string; icon: ReactNode; /** label kecil di pojok ikon, mis. "Beta" */ badge?: string; /** HP: tidak tampil di navigasi bawah (bar penuh), tetapi ada di layar Profil */ mobileHidden?: boolean };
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
  menus, title, root = BRAND, crumb, tabs, tools = [], docs, docsLabel, active, onTab, sidebar, status, actions, aside, asideOpen = false, onAsideToggle, asideLabel, asideBadge = false, syncSlot, vaultName, children,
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
  /** HP: ikon (mis. awan sinkron) di bar atas, tepat di kanan tombol profil */
  syncSlot?: ReactNode;
  /** nama vault yang sedang dibuka (ditampilkan di layar Profil HP) */
  vaultName?: string;
  /** ada → tombol toggle sidebar kanan di title bar (kanan tombol sidebar kiri) */
  onAsideToggle?: () => void;
  asideLabel?: string;
  /** titik merah di tombol sidebar kanan (mis. ada saran penting) */
  asideBadge?: boolean;
  status: ReactNode;
  children: ReactNode;
}) {
  // Layar sempit (HP): sidebar jadi laci yang menimpa konten dan awalnya tertutup; layar lebar: tetap terbuka seperti biasa
  const [sideOpen, setSideOpen] = useState(() => typeof window === "undefined" || window.matchMedia("(min-width: 768px)").matches);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const [settingsSection, setSettingsSection] = useState<SectionId | undefined>();
  // dibuka dari dalam halaman (mis. "Atur nama panggilan" di sapaan Dasbor) → langsung ke bagian yang diminta
  useEffect(() => {
    const open = (e: Event) => { setSettingsSection((e as CustomEvent<SectionId | undefined>).detail); setSettingsOpen(true); };
    window.addEventListener(OPEN_SETTINGS, open);
    return () => window.removeEventListener(OPEN_SETTINGS, open);
  }, []);
  const { lang, setLang } = useLang();
  const [theme, setTheme] = useTheme();
  const [nick] = useNickname();
  const [profileOpen, setProfileOpenRaw] = useState(false);
  const [storagePage, setStoragePage] = useState(false); // sub-layar "Penyimpanan" di dalam Profil
  const setProfileOpen = (v: boolean) => { setProfileOpenRaw(v); setStoragePage(false); };
  // nama lengkap & foto dari akun Google (bila terhubung); dimuat saat layar Profil dibuka
  const [gAcc, setGAcc] = useState<GDriveStatus | null>(null);
  useEffect(() => { if (profileOpen) void gdriveApi.status().then(setGAcc).catch(() => {}); }, [profileOpen]);
  const inDocs = docs.some((d) => d.id === active);
  // HP: navigasi bawah mengecil saat digulir ke bawah, kembali saat digulir ke atas / pindah halaman
  const [compact, setCompact] = useState(false);
  const lastY = useRef(0);
  const onScroll = (e: UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const y = Math.max(0, Math.min(el.scrollTop, el.scrollHeight - el.clientHeight)); // abaikan pantulan iOS di ujung
    if (y < 24) setCompact(false);
    else if (Math.abs(y - lastY.current) < 6) return;
    else setCompact(y > lastY.current);
    lastY.current = y;
  };
  const pageRef = useRef<HTMLDivElement>(null);
  const shownTab = useRef(active);
  useLayoutEffect(() => {
    if (shownTab.current === active) return;
    shownTab.current = active;
    setCompact(false);
    staggerIn(pageRef.current);
  }, [active]);
  const profileRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (profileOpen) staggerIn(profileRef.current); }, [profileOpen, storagePage]);
  const dockTabs = tabs.filter((tb) => !tb.mobileHidden);
  const dockAt = dockTabs.findIndex((tb) => tb.id === active); // -1 = halaman yang dibuka lewat Profil
  const activeTab = [...tabs, ...tools, ...docs].find((x) => x.id === active) ?? tabs[0];
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-paper text-ink">
      {/* title bar */}
      {/* app-drag: baris ini menyeret jendela (desktop) · app-titlebar: ruang kanan untuk tombol _ □ X */}
      <div className="app-drag app-titlebar flex h-14 shrink-0 items-center justify-between border-b border-fog bg-chrome pl-3 md:h-9 md:pl-2 md:grid md:grid-cols-[1fr_minmax(0,36rem)_1fr]">
        <div className="flex min-w-0 items-center gap-2">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" aria-hidden className="h-8 w-8 shrink-0 md:h-5 md:w-5" />
          <span className="truncate text-xl font-bold md:hidden">{BRAND}</span>
          <div className="hidden md:block"><Menus menus={menus} /></div>
        </div>
        <div className="hidden h-6 items-center justify-center truncate rounded-md border border-fog bg-chrome-2 px-3 text-xs text-umber md:flex">
          <span className="truncate">{title}</span>
        </div>
        <div className="flex justify-end gap-1">
          {actions}
          {/* toggle sidebar kiri & kanan (ikon panel; bagian yang terbuka diisi) */}
          <button type="button" onClick={() => setSideOpen((o) => !o)} aria-pressed={sideOpen} aria-label={SIDE_LABEL.left[lang]} title={SIDE_LABEL.left[lang]} className="app-no-drag hidden h-7 w-7 place-items-center rounded text-umber hover:bg-hover hover:text-ink md:grid">
            <PanelIcon side="left" on={sideOpen} />
          </button>
          {onAsideToggle && (
            <button type="button" onClick={onAsideToggle} aria-pressed={asideOpen} aria-label={asideLabel ?? SIDE_LABEL.right[lang]} title={asideLabel ?? SIDE_LABEL.right[lang]} className="app-no-drag relative hidden h-7 w-7 place-items-center rounded text-umber hover:bg-hover hover:text-ink md:grid">
              <PanelIcon side="right" on={asideOpen} />
              {asideBadge && <span aria-hidden className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-red-800 ring-2 ring-chrome" />}
            </button>
          )}
          {/* layar sempit: pengaturan, alat, dan dokumentasi pindah ke layar Profil (tombol ke-7 di navigasi bawah) */}
          <span className="mr-0 flex md:hidden">{syncSlot}</span>
        </div>
      </div>

      {/* HP: tombol panel kiri & kanan tepat di bawah bar atas; diketuk = halaman penuh (desktop: panel biasa lewat ikon di bar atas) */}
      <div className="flex shrink-0 gap-2 border-b border-fog bg-chrome px-3 py-1.5 md:hidden">
        <button type="button" onClick={() => setSideOpen(true)} className="flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border border-fog bg-chrome-2 px-3 text-[13px] font-medium text-ink">
          <PanelIcon side="left" on={false} /><span className="truncate">{SIDE_LABEL_SHORT.left[lang]}</span>
        </button>
        {aside && onAsideToggle && (
          <button type="button" onClick={onAsideToggle} className="relative flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border border-fog bg-chrome-2 px-3 text-[13px] font-medium text-ink">
            <PanelIcon side="right" on={false} /><span className="truncate">{asideLabel ?? SIDE_LABEL_SHORT.right[lang]}</span>
            {asideBadge && <span aria-hidden className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-red-800" />}
          </button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* activity bar: tab di atas, Settings ⚙ di paling bawah */}
        <nav data-compact={compact || undefined} className="dock md:flex md:w-12 md:shrink-0 md:flex-col md:items-center md:border-r md:border-fog md:bg-chrome md:py-1">
          <div role="tablist" aria-orientation="vertical" className="dock-list md:flex md:flex-col" style={{ "--n": dockTabs.length + 1, "--i": dockAt < 0 ? dockTabs.length : dockAt } as CSSProperties}>
            <span aria-hidden className="dock-pill md:hidden" />
            {tabs.map((tb) => (
              <button
                key={tb.id}
                type="button"
                role="tab"
                aria-selected={active === tb.id}
                data-on={active === tb.id || undefined}
                title={tb.badge ? `${tb.label} (${tb.badge})` : tb.label}
                aria-label={tb.badge ? `${tb.label} (${tb.badge})` : tb.label}
                onClick={() => onTab(tb.id)}
                className={`relative grid h-12 w-12 shrink-0 place-items-center text-xl ${tb.mobileHidden ? "max-md:hidden" : ""} ${active === tb.id ? "text-ink" : "text-umber hover:text-ink"}`}
              >
                {active === tb.id && <span aria-hidden className="absolute left-2 right-2 top-0 max-md:hidden h-0.5 bg-brass md:bottom-2 md:left-0 md:right-auto md:top-2 md:h-auto md:w-0.5" />}
                <span className="dock-icon">{tb.icon}</span>
                {tb.badge && (
                  <span aria-hidden className="dock-badge absolute bottom-1 left-1/2 -translate-x-1/2 rounded-sm bg-brass px-1 text-[8px] font-bold uppercase leading-[11px] tracking-wide text-on-brass">
                    {tb.badge}
                  </span>
                )}
              </button>
            ))}
            <button type="button" onClick={() => setProfileOpen(true)} aria-label={PROFILE_TITLE[lang]} title={PROFILE_TITLE[lang]} data-on={dockAt < 0 || undefined} className={`relative grid h-12 w-12 shrink-0 place-items-center hover:text-ink md:hidden ${dockAt < 0 ? "text-ink" : "text-umber"}`}>
              <span className="dock-icon"><ProfileIcon /></span>
            </button>
          </div>
          {/* alat (Kamus ejaan): menempel di bawah, bersama Belajar & Pengaturan */}
          <div className="ml-auto hidden flex-row md:ml-0 md:mt-auto md:flex md:flex-col">
            {tools.map((tb) => (
              <button
                key={tb.id}
                type="button"
                title={tb.label}
                aria-label={tb.label}
                aria-current={active === tb.id ? "page" : undefined}
                onClick={() => onTab(tb.id)}
                className={`relative grid h-12 w-12 shrink-0 place-items-center text-xl ${active === tb.id ? "text-ink" : "text-umber hover:text-ink"}`}
              >
                {active === tb.id && <span aria-hidden className="absolute left-2 right-2 top-0 h-0.5 bg-brass md:bottom-2 md:left-0 md:right-auto md:top-2 md:h-auto md:w-0.5" />}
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
            className={`relative hidden h-12 w-12 shrink-0 place-items-center md:grid ${inDocs ? "text-ink" : "text-umber hover:text-ink"}`}
          >
            {inDocs && <span aria-hidden className="absolute left-2 right-2 top-0 h-0.5 bg-brass md:bottom-2 md:left-0 md:right-auto md:top-2 md:h-auto md:w-0.5" />}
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
            className={`hidden h-12 w-12 shrink-0 place-items-center text-xl md:grid ${settingsOpen ? "text-ink" : "text-umber hover:text-ink"}`}
          >
            <LineIcon name="settings" size={22} stroke={1.6} />
          </button>
        </nav>
        {settingsOpen && <SettingsDialog key={settingsSection ?? ""} onClose={closeSettings} section={settingsSection} />}

        {/* sidebar */}
        {/* flex kolom: bagian ber-`mt-auto` (mis. widget Pasar) menempel di bawah sidebar */}
        {sideOpen && <Pop as="aside" kind="page" className="app-no-drag fixed inset-0 z-50 flex w-full flex-col overflow-y-auto bg-chrome md:relative md:inset-auto md:z-auto md:w-64 md:shrink-0">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 bg-chrome px-3 md:hidden">
            <button type="button" aria-label={lang === "id" ? "Kembali" : "Back"} onClick={() => setSideOpen(false)} className="grid h-10 w-10 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink">
              <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
            <h2 className="truncate text-2xl font-bold">{SIDE_LABEL_SHORT.left[lang]}</h2>
          </header>
          {sidebar}
        </Pop>}

        {/* editor */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="hidden h-6 shrink-0 items-center gap-1.5 px-3 text-xs text-umber md:flex md:px-4">
            <span>{root}</span><LineIcon name="right" className="self-center" /><span className={crumb ? "" : "text-ink"}>{activeTab.label}</span>
            {crumb && <><LineIcon name="right" className="self-center" /><span className="text-ink">{crumb}</span></>}
          </div>
          <main onScroll={onScroll} className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-10 max-md:pb-28 pt-2 md:px-6 lg:px-10">
            <div ref={pageRef} className="mx-auto max-w-[88rem]">{children}</div>
          </main>
        </div>

        {/* sidebar kanan */}
        {asideOpen && aside && <Pop as="aside" kind="page" className="app-no-drag fixed inset-0 z-50 flex w-full flex-col overflow-y-auto bg-chrome md:static md:inset-auto md:z-auto md:w-80 md:shrink-0 md:overflow-visible">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 bg-chrome px-3 md:hidden">
            <button type="button" aria-label={lang === "id" ? "Kembali" : "Back"} onClick={onAsideToggle} className="grid h-10 w-10 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink">
              <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
            <h2 className="truncate text-2xl font-bold">{asideLabel ?? SIDE_LABEL_SHORT.right[lang]}</h2>
          </header>
          {aside}
        </Pop>}
      </div>


      {profileOpen && (
        <Pop kind="page" ref={profileRef} role="dialog" aria-modal="true" aria-label={PROFILE_TITLE[lang]} className="app-no-drag fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper md:hidden">
          <header className="flex h-14 shrink-0 items-center gap-3 px-3">
            <button type="button" aria-label={storagePage ? (lang === "id" ? "Kembali" : "Back") : (lang === "id" ? "Tutup" : "Close")} onClick={() => (storagePage ? setStoragePage(false) : setProfileOpen(false))} className="grid h-10 w-10 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink">
              <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
            <h2 className="truncate text-2xl font-bold">{storagePage ? STORAGE_TITLE[lang] : PROFILE_TITLE[lang]}</h2>
          </header>
          {storagePage && menus[0] && (
            <>
              {menus[0].items.filter((it): it is Exclude<MenuItem, "sep"> => it !== "sep").map((it, k) => (
                <ProfileRow key={k} label={it.label} hint={it.hint && !/^Ctrl/i.test(it.hint) ? it.hint : undefined} disabled={it.disabled} onClick={() => { setProfileOpen(false); it.onClick(); }} />
              ))}
            </>
          )}
          {!storagePage && (<>
          <div className="flex items-center gap-4 px-5 py-5">
            {gAcc?.connected && gAcc.photo ? (
              <img src={gAcc.photo} alt="" referrerPolicy="no-referrer" className="h-14 w-14 shrink-0 rounded-full border border-fog object-cover" />
            ) : (
              <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-fog bg-chrome-2 text-xl font-semibold text-brass">{((gAcc?.connected && gAcc.name) || nick || root).trim().charAt(0).toUpperCase() || "M"}</span>
            )}
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold">{(gAcc?.connected && gAcc.name) || nick || root}</p>
              {gAcc?.connected && gAcc.name && nick && <p className="truncate text-sm text-umber">{lang === "id" ? "Dipanggil" : "Nickname"}: {nick}</p>}
              <p className="truncate text-sm text-umber"><LineIcon name="vault" /> {vaultName ?? root}</p>
            </div>
          </div>
          {menus[0] && (
            <>
              <div className="h-2 bg-chrome" />
              <ProfileRow icon={<LineIcon name="storage" />} label={STORAGE_TITLE[lang]} onClick={() => setStoragePage(true)} />
            </>
          )}
          <div className="h-2 bg-chrome" />
          <ProfileRow icon={<LineIcon name="settings" />} label={SETTINGS_TITLE[lang]} onClick={() => { setSettingsSection(undefined); setSettingsOpen(true); }} />
          {[...tabs.filter((tb) => tb.mobileHidden), ...tools, ...docs].map((tb) => (
            <ProfileRow key={tb.id} icon={tb.icon} label={tb.label} current={active === tb.id} onClick={() => { setProfileOpen(false); onTab(tb.id); }} />
          ))}
          <div className="h-2 bg-chrome" />
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="flex items-center gap-4 text-[15px] font-medium"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-chrome-2 text-xl"><LineIcon name={theme === "dark" ? "moon" : "sun"} /></span>{lang === "id" ? "Mode gelap" : "Dark mode"}</span>
            <button type="button" role="switch" aria-checked={theme === "dark"} aria-label={lang === "id" ? "Mode gelap" : "Dark mode"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className={`relative h-6 w-11 rounded-full transition-colors ${theme === "dark" ? "bg-brass" : "bg-fog"}`}>
              <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${theme === "dark" ? "translate-x-5" : ""}`} />
            </button>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="flex items-center gap-4 text-[15px] font-medium"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-chrome-2 text-xl"><LineIcon name="globe" /></span>{lang === "id" ? "Bahasa" : "Language"}</span>
            <div className="flex gap-1">
              {UI_LANGS.map((l) => (
                <button key={l} type="button" title={LANG_NAMES[l]} onClick={() => setLang(l)} className={`rounded px-3 py-1 text-sm ${lang === l ? "bg-brass font-semibold text-on-brass" : "border border-fog text-umber"}`}>{LANG_SHORT[l]}</button>
              ))}
            </div>
          </div>
          </>)}
        </Pop>
      )}

      {/* status bar */}
      <footer className="flex h-6 shrink-0 max-md:hidden items-center justify-between gap-4 bg-brass px-3 text-xs text-on-brass">
        <div className="flex min-w-0 items-center gap-4 truncate">{status}</div>
        <button type="button" data-settings-toggle onClick={() => { setSettingsSection(undefined); setSettingsOpen((o) => !o); }} className="shrink-0 rounded px-1.5 hover:bg-white/20" title={SETTINGS_TITLE[lang]}>
          <LineIcon name={theme === "dark" ? "moon" : "sun"} /> {LANG_SHORT[lang]}
        </button>
      </footer>
    </div>
  );
}

const SETTINGS_TITLE = { en: "Settings", id: "Pengaturan" } as const;
const STORAGE_TITLE = { en: "Storage", id: "Penyimpanan" } as const;
const PROFILE_TITLE = { en: "Profile", id: "Profil" } as const;

/** Ikon profil (kepala + bahu) untuk title bar layar sempit. */
function ProfileIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px] md:h-[18px] md:w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c.9-3.6 3.9-5.6 7.5-5.6s6.6 2 7.5 5.6" />
    </svg>
  );
}

/** Satu baris menu di layar Profil: ikon · judul · panah. */
function ProfileRow({ icon, label, onClick, current = false, hint, disabled = false }: { icon?: ReactNode; label: string; onClick: () => void; current?: boolean; hint?: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-current={current ? "page" : undefined} className="flex w-full items-center gap-4 px-4 py-2.5 text-left hover:bg-hover disabled:opacity-40 disabled:hover:bg-transparent">
      {icon != null && <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-chrome-2 text-xl text-ink">{icon}</span>}
      <span className={`flex-1 text-[15px] ${current ? "font-bold" : "font-medium"} ${icon == null ? "py-1.5" : ""}`}>{label}</span>
      {hint && <span className="rounded-full bg-brass px-2 py-0.5 text-xs font-semibold text-on-brass">{hint}</span>}
      <span aria-hidden className="text-umber"><LineIcon name="right" /></span>
    </button>
  );
}

const SIDE_LABEL_SHORT = { left: { en: "Calendar & summary", id: "Kalender & ringkasan" }, right: { en: "Suggestions", id: "Saran" } } as const;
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
