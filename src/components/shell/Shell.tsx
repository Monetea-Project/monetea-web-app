import { TabMark } from "../TabMark";
import { LineIcon } from "@/components/LineIcon";
import { Pop } from "../Pop";
import { PANEL_H2 } from "../Fold";
import { SidePanel } from "./SidePanel";
import { REFRACTS } from "../../lib/glassRim";
import { moveFrom, spotsOf, type Spots } from "../../lib/stagger";
import { calendarClosed, isPhone } from "../../lib/unfold";
import { bead, staggerIn } from "../../lib/stagger";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type UIEvent } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { LANG_NAMES, LANG_SHORT, UI_LANGS } from "@/lib/i18n";
import { BRAND } from "@/lib/brand";
import { useTheme } from "@/lib/theme";
import { OPEN_SETTINGS, useNickname } from "@/lib/profile";
import { gdriveApi, type GDriveStatus } from "@/lib/vault-api";
import { SettingsDialog, type SectionId } from "./SettingsDialog";

/** Kerangka bergaya VS Code: title bar (logo · status simpan · tema · bahasa · tombol sidebar) · activity bar · sidebar · halaman. */

export type ShellTab = { id: string; label: string; icon: ReactNode; /** label kecil di pojok ikon, mis. "Beta" */ badge?: string; };
/** Peta pembiasan: hanya berubah dari atas ke bawah (hijau = geser tegak, 128 = diam), jadi bisa ditarik selebar apa pun. */
const LENS = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="100" preserveAspectRatio="none"><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="rgb(128,128,128)"/><stop offset=".45" stop-color="rgb(128,122,128)"/><stop offset=".75" stop-color="rgb(128,84,128)"/><stop offset="1" stop-color="rgb(128,0,128)"/></linearGradient><rect width="8" height="100" fill="url(#g)"/></svg>')}`;

/** Kaca di belakang bilah atas: isi halaman membengkok saat lewat di baliknya. */
function GlassBand() {
  return (
    <div aria-hidden data-refract={REFRACTS || undefined} className="glass-band">
      <svg className="absolute size-0">
        {[["lens", 36], ["lens-phone", 105]].map(([id, h]) => (
          <filter key={id} id={String(id)} filterUnits="userSpaceOnUse" x="0" y="0" width="4000" height={h} colorInterpolationFilters="sRGB">
            <feImage href={LENS} x="0" y="0" width="4000" height={h} preserveAspectRatio="none" result="map" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale="56" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        ))}
      </svg>
    </div>
  );
}

export function Shell({
  tabs, tools = [], docs, docsLabel, active, onTab, sidebar, status, actions, aside, asideOpen = false, onAsideToggle, asideLabel, asideBadge = false, vaultName, onBrand, brandLabel, children,
}: {
  /** tombol tambahan di kanan title bar (mis. Simpan), sebelum tombol sidebar */
  actions?: ReactNode;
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
  /** nama vault yang sedang dibuka (ditampilkan di layar Profil HP) */
  vaultName?: string;
  /** klik logo: ke Menu Utama */
  onBrand: () => void;
  brandLabel: string;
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
  const { lang, picked, setLang } = useLang();
  const [theme, setTheme] = useTheme();
  const nextLang = UI_LANGS[(UI_LANGS.indexOf(lang) + 1) % UI_LANGS.length];
  const [nick] = useNickname();
  const [profileOpen, setProfileOpen] = useState(false);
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
  // bilah kiri: noda di belakang item aktif mengalir ke letak barunya, item lain bergeser memberi tempat untuk namanya
  const rail = useRef<HTMLElement>(null);
  const railSpots = useRef<Spots>(new Map());
  const pillAt = useRef(active);
  useLayoutEffect(() => {
    const nav = rail.current;
    if (!nav) return;
    const place = () => {
      const on = nav.querySelector<HTMLElement>("[data-rail-on]");
      nav.style.setProperty("--y", `${on?.offsetTop ?? 0}px`);
      nav.style.setProperty("--h", `${on?.offsetHeight ?? 0}px`);
      const name = nav.querySelector<HTMLElement>(".dock-list [data-on] .rail-label > span"); // HP: lebar ikon + jarak + nama
      nav.style.setProperty("--aw", `${(name?.offsetWidth ?? 0) + 36}px`);
      return spotsOf([...nav.querySelectorAll("button")]);
    };
    const now = place();
    if (!isPhone()) moveFrom(railSpots.current, now);
    railSpots.current = now;
    if (pillAt.current !== active) bead(nav.querySelectorAll<HTMLElement>(isPhone() ? ".dock-pill" : ".rail-goo > i"), nav.querySelector(isPhone() ? ".dock-list [data-on]" : "[data-rail-on]"));
    pillAt.current = active;
    const ro = new ResizeObserver(() => { railSpots.current = place(); nav.dataset.ready = ""; }); // tinggi jendela berubah
    ro.observe(nav);
    return () => ro.disconnect();
  }, [active, lang]);
  const panelsReady = useRef(false);
  useEffect(() => { panelsReady.current = true; }, []);
  const shownTab = useRef(active);
  useLayoutEffect(() => {
    if (shownTab.current === active) return;
    shownTab.current = active;
    setCompact(false);
    staggerIn(pageRef.current);
  }, [active]);
  useEffect(() => { if (!sideOpen) calendarClosed(); }, [sideOpen]);
  const profileRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (profileOpen) staggerIn(profileRef.current); }, [profileOpen]);
  const dockAt = tabs.findIndex((tb) => tb.id === active); // -1 = halaman yang dibuka lewat Profil
  const activeTab = [...tabs, ...tools, ...docs].find((x) => x.id === active) ?? tabs[0];
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-paper text-ink">
      {/* title bar */}
      {/* app-drag: baris ini menyeret jendela (desktop) · app-titlebar: ruang kanan untuk tombol _ □ X */}
      <div className="app-drag app-titlebar relative z-10 flex h-14 shrink-0 items-center justify-between border-b border-fog bg-chrome pl-3 md:h-9 md:pl-3.5">
        <button type="button" onClick={onBrand} aria-label={brandLabel} title={brandLabel} className="app-no-drag -ml-1.5 flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-0.5 hover:bg-hover">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" aria-hidden className="h-8 w-8 shrink-0 md:h-5 md:w-5" />
          <span className="brand truncate text-lg font-semibold md:text-base">{BRAND}</span>
        </button>
        <div className="flex justify-end gap-1">
          {actions}
          <div className="app-no-drag hidden items-center gap-1 md:flex">{status}</div>
          <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={THEME_TITLE[lang]} title={THEME_TITLE[lang]} className="app-no-drag hidden h-7 w-7 place-items-center rounded text-umber hover:bg-hover hover:text-ink md:grid"><LineIcon name={theme === "dark" ? "moon" : "sun"} size={16} /></button>
          <button type="button" onClick={() => setLang(nextLang)} aria-label={LANG_TITLE[lang]} title={`${LANG_TITLE[lang]} (${LANG_NAMES[nextLang]})`} className="app-no-drag hidden h-7 w-7 place-items-center rounded text-umber hover:bg-hover hover:text-ink md:grid text-xs">{LANG_SHORT[lang]}</button>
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
          {/* layar sempit: pengaturan, alat, dan dokumentasi pindah ke layar Profil */}
          <button type="button" onClick={() => setProfileOpen(true)} aria-label={PROFILE_TITLE[lang]} title={PROFILE_TITLE[lang]} className={`app-no-drag mr-1 grid size-10 place-items-center rounded-full text-xl hover:bg-hover hover:text-ink md:hidden ${dockAt < 0 ? "bg-hover text-ink" : "border border-fog bg-chrome-2 text-ink"}`}><ProfileIcon /></button>
        </div>
      </div>

      {/* HP: tombol panel kiri & kanan tepat di bawah bar atas; diketuk = halaman penuh (desktop: panel biasa lewat ikon di bar atas) */}
      <div className="relative z-10 flex shrink-0 gap-2 border-b border-fog bg-chrome px-3 py-1.5 md:hidden">
        <button type="button" onClick={() => setSideOpen(true)} className="flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border border-fog bg-chrome-2 px-3 text-xs font-medium text-ink">
          <PanelIcon side="left" on={false} /><span className="truncate">{SIDE_LABEL_SHORT.left[lang]}</span>
        </button>
        {aside && onAsideToggle && (
          <button type="button" onClick={onAsideToggle} className="relative flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border border-fog bg-chrome-2 px-3 text-xs font-medium text-ink">
            <PanelIcon side="right" on={false} /><span className="truncate">{asideLabel ?? SIDE_LABEL_SHORT.right[lang]}</span>
            {asideBadge && <span aria-hidden className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-red-800" />}
          </button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* activity bar: tab di atas, Settings ⚙ di paling bawah */}
        <nav ref={rail} data-compact={compact || undefined} className="dock md:relative md:flex md:w-12 md:shrink-0 md:flex-col md:items-center md:border-r md:border-fog md:bg-chrome md:py-1">
          <svg aria-hidden className="absolute size-0">
            {/* noda-noda dikaburkan lalu tepinya ditajamkan lagi, sehingga yang berdekatan menyatu */}
            <filter id="goo" colorInterpolationFilters="sRGB">
              <feGaussianBlur stdDeviation="5" />
              <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" />
            </filter>
          </svg>
          <span aria-hidden className="rail-goo max-md:hidden"><i /><i /><i /></span>
          <div role="tablist" aria-orientation="vertical" className="dock-list md:flex md:flex-col" style={{ "--n": tabs.length, "--i": Math.max(0, dockAt) } as CSSProperties}>
            <span aria-hidden className={`dock-goo transition-opacity duration-200 md:hidden ${dockAt < 0 ? "opacity-0" : ""}`}><i className="dock-pill" /><i className="dock-pill" /></span>
            {tabs.map((tb) => (
              <button
                key={tb.id}
                type="button"
                role="tab"
                aria-selected={active === tb.id}
                data-on={active === tb.id || undefined}
                data-rail-on={active === tb.id || undefined}
                title={tb.badge ? `${tb.label} (${tb.badge})` : tb.label}
                aria-label={tb.badge ? `${tb.label} (${tb.badge})` : tb.label}
                aria-describedby={tb.id === "drive" ? "sync-state" : undefined}
                onClick={() => onTab(tb.id)}
                className={`rail-item ${active === tb.id ? "text-on-brass" : "text-umber hover:text-ink"}`}
              >
                <RailFace label={tb.label} on={active === tb.id}>
                  <span className="dock-icon">{tb.icon}</span>
                  {tb.badge && (
                    <span aria-hidden className={`dock-badge absolute bottom-1 left-1/2 -translate-x-1/2 rounded-sm px-1 text-[10px] font-bold uppercase leading-[11px] tracking-wide ${active === tb.id ? "bg-on-brass text-brass" : "bg-brass text-on-brass"}`}>
                      {tb.badge}
                    </span>
                  )}
                </RailFace>
              </button>
            ))}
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
                data-rail-on={active === tb.id || undefined}
                onClick={() => onTab(tb.id)}
                className={`rail-item ${active === tb.id ? "text-on-brass" : "text-umber hover:text-ink"}`}
              >
                <RailFace label={tb.label} on={active === tb.id}>{tb.icon}</RailFace>
              </button>
            ))}
          </div>
          {/* tombol buku: membuka Belajar (pintu ke Panduan & Glosarium); menyala selama berada di salah satu halaman dokumentasi */}
          <button
            type="button"
            title={docsLabel}
            aria-label={docsLabel}
            aria-current={inDocs ? "page" : undefined}
            data-rail-on={inDocs || undefined}
            onClick={() => docs[0] && onTab(docs[0].id)}
            className={`rail-item max-md:hidden ${inDocs ? "text-on-brass" : "text-umber hover:text-ink"}`}
          >
            <RailFace label={docsLabel} on={inDocs}>
            <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 6.5C10.5 5.2 8.3 4.5 5.5 4.5H3v13h2.5c2.8 0 5 .7 6.5 2 1.5-1.3 3.7-2 6.5-2H21v-13h-2.5c-2.8 0-5 .7-6.5 2Z" />
              <path d="M12 6.5v13" />
            </svg>
            </RailFace>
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
        {sideOpen && <SidePanel side="left" ready={panelsReady} className="app-no-drag fixed inset-0 z-50 flex w-full flex-col overflow-y-auto bg-chrome md:relative md:inset-auto md:z-auto md:w-64 md:shrink-0">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 bg-chrome px-3 md:hidden">
            <button type="button" aria-label={lang === "id" ? "Kembali" : "Back"} onClick={() => setSideOpen(false)} className="grid h-10 w-10 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink">
              <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
            <h2 className="truncate text-2xl font-bold">{SIDE_LABEL_SHORT.left[lang]}</h2>
          </header>
          <button type="button" aria-label={lang === "id" ? "Tutup" : "Close"} title={lang === "id" ? "Tutup" : "Close"} onClick={() => setSideOpen(false)} className="absolute right-2 top-1.5 z-10 grid h-7 w-7 place-items-center rounded-lg text-umber hover:bg-hover hover:text-ink max-md:hidden"><LineIcon name="close" size={14} /></button>
          {sidebar}
        </SidePanel>}

        {/* editor */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <GlassBand />
          <main onScroll={onScroll} className="under-glass relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-10 max-md:pb-28 md:px-6 lg:px-10">
            <div ref={pageRef} className="mx-auto max-w-[88rem]">{children}</div>
          </main>
        </div>

        {/* sidebar kanan */}
        {asideOpen && aside && <SidePanel side="right" ready={panelsReady} className="app-no-drag fixed inset-0 z-50 flex w-full flex-col overflow-y-auto bg-chrome md:static md:inset-auto md:z-auto md:w-80 md:shrink-0 md:overflow-visible">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 bg-chrome px-3 md:hidden">
            <button type="button" aria-label={lang === "id" ? "Kembali" : "Back"} onClick={onAsideToggle} className="grid h-10 w-10 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink">
              <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
            <h2 className="truncate text-2xl font-bold">{asideLabel ?? SIDE_LABEL_SHORT.right[lang]}</h2>
          </header>
          {aside}
        </SidePanel>}
      </div>


      {profileOpen && (
        <Pop kind="page" ref={profileRef} role="dialog" aria-modal="true" aria-label={PROFILE_TITLE[lang]} className="app-no-drag fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper md:hidden">
          <header className="flex h-14 shrink-0 items-center gap-3 px-3">
            <button type="button" aria-label={lang === "id" ? "Tutup" : "Close"} onClick={() => setProfileOpen(false)} className="grid h-10 w-10 place-items-center rounded-full text-umber hover:bg-hover hover:text-ink">
              <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
            <h2 className="truncate text-2xl font-bold">{PROFILE_TITLE[lang]}</h2>
          </header>
          <div className="flex items-center gap-4 px-5 py-5">
            {gAcc?.connected && gAcc.photo ? (
              <img src={gAcc.photo} alt="" referrerPolicy="no-referrer" className="h-14 w-14 shrink-0 rounded-full border border-fog object-cover" />
            ) : (
              <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-fog bg-chrome-2 text-lg font-semibold text-brass">{((gAcc?.connected && gAcc.name) || nick || (vaultName ?? BRAND)).trim().charAt(0).toUpperCase() || "M"}</span>
            )}
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold">{(gAcc?.connected && gAcc.name) || nick || (vaultName ?? BRAND)}</p>
              {gAcc?.connected && gAcc.name && nick && <p className="truncate text-sm text-umber">{lang === "id" ? "Dipanggil" : "Nickname"}: {nick}</p>}
              <p className="truncate text-sm text-umber"><LineIcon name="vault" /> {vaultName ?? BRAND}</p>
            </div>
          </div>
          <div className="h-2 bg-chrome" />
          <ProfileRow icon={<LineIcon name="settings" />} label={SETTINGS_TITLE[lang]} onClick={() => { setSettingsSection(undefined); setSettingsOpen(true); }} />
          {[...tools, ...docs].map((tb) => (
            <ProfileRow key={tb.id} icon={tb.icon} label={tb.label} current={active === tb.id} onClick={() => { setProfileOpen(false); onTab(tb.id); }} />
          ))}
          <div className="h-2 bg-chrome" />
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="flex items-center gap-4 text-base font-medium"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-chrome-2 text-xl"><LineIcon name={theme === "dark" ? "moon" : "sun"} /></span>{lang === "id" ? "Mode gelap" : "Dark mode"}</span>
            <button type="button" role="switch" aria-checked={theme === "dark"} aria-label={lang === "id" ? "Mode gelap" : "Dark mode"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className={`relative h-6 w-11 rounded-full transition-colors ${theme === "dark" ? "bg-brass" : "bg-fog"}`}>
              <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${theme === "dark" ? "translate-x-5" : ""}`} />
            </button>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="flex items-center gap-4 text-base font-medium"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-chrome-2 text-xl"><LineIcon name="globe" /></span>{lang === "id" ? "Bahasa" : "Language"}</span>
            <div role="group" data-keep-text className="flex gap-1">
              {UI_LANGS.map((l) => (
                <button key={l} type="button" title={LANG_NAMES[l]} aria-pressed={picked === l} onClick={() => setLang(l)} className={`relative isolate rounded border px-3 py-1 text-sm ${picked === l ? "border-transparent font-semibold text-on-brass" : "border-fog text-umber"}`}>{picked === l && <TabMark group="profile-lang" />}{LANG_SHORT[l]}</button>
              ))}
            </div>
          </div>
        </Pop>
      )}

    </div>
  );
}

const SETTINGS_TITLE = { en: "Settings", id: "Pengaturan" } as const;
const THEME_TITLE = { en: "Change theme", id: "Ganti tema" } as const;
const LANG_TITLE = { en: "Change language", id: "Ganti bahasa" } as const;
const PROFILE_TITLE = { en: "Profile", id: "Profil" } as const;

/** Isi satu tombol bilah kiri: ikon, dan untuk halaman aktif namanya (HP: di samping ikon, layar lebar: ditulis ke bawah). */
const RailFace = ({ label, on, children }: { label: string; on: boolean; children: ReactNode }) => (
  <>
    <span className="grid place-items-center md:relative md:size-12">{children}</span>
    {/* HP: selalu ada, supaya lebarnya bisa bergeser halus dari dan ke nol */}
    <span aria-hidden className={`rail-label ${on ? "" : "md:hidden"}`}><span>{label}</span></span>
  </>
);

/** Ikon profil (kepala + bahu) untuk title bar layar sempit. */
function ProfileIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px] md:h-[18px] md:w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c.9-3.6 3.9-5.6 7.5-5.6s6.6 2 7.5 5.6" />
    </svg>
  );
}

/** Satu baris menu di layar Profil: ikon · judul · panah. */
function ProfileRow({ icon, label, onClick, current = false }: { icon: ReactNode; label: string; onClick: () => void; current?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-current={current ? "page" : undefined} className="flex w-full items-center gap-4 px-4 py-2.5 text-left hover:bg-hover">
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-chrome-2 text-xl text-ink">{icon}</span>
      <span className={`flex-1 text-base ${current ? "font-bold" : "font-medium"}`}>{label}</span>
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
      <h2 className={PANEL_H2}>{title}</h2>
      {children}
    </section>
  );
}
