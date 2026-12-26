import { TabMark } from "@/components/TabMark";
import { changeIcon, LineIcon } from "@/components/LineIcon";
import { FolderNote, OpenFolder } from "@/components/OpenFolder";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { useLang } from "@/components/i18n/lang-context";
import { MAIN_MENU, screenReady, screenSwitch } from "@/lib/screenSwitch";
import { BRAND, TAGLINE } from "@/lib/brand";
import { CHANGELOG, type ChangeItem } from "@/lib/changelog";
import { LANG_NAMES, UI_LANGS } from "@/lib/i18n";
import { usePageTitle } from "@/lib/meta";
import { useTheme } from "@/lib/theme";
import { DriveImport } from "@/components/DriveImport";
import { desktop, isBrowserStorage, isWeb, vaultApi, type VaultState } from "@/lib/vault-api";

// Halaman UTAMA (sebelum Dasbor): pilih / buat / pulihkan VAULT. Satu vault = satu folder berisi semua data satu buku
// keuangan (lihat server/vault.ts) → backup cukup menyalin folder itu. Vault terakhir bisa dibuka otomatis.

type Bi = { en: string; id: string };
type Panel = null | "create" | "open" | "restore";

const UI = {
  start: { en: "Start", id: "Mulai" },
  create: { en: "Create new vault", id: "Buat vault baru" },
  createHint: { en: "An empty book in a new folder", id: "Buku kosong di folder baru" },
  createHintDevice: { en: "An empty book on this device", id: "Buku kosong di perangkat ini" },
  open: { en: "Open vault", id: "Buka vault" },
  openHint: { en: "A vault folder already on this device", id: "Folder vault yang sudah ada di perangkat ini" },
  openHintDevice: { en: "Pick one under Recent", id: "Pilih dari daftar Terakhir dibuka" },
  restore: { en: "Restore from backup", id: "Pulihkan dari backup" },
  restoreHint: { en: "From a vault backup file (.zip)", id: "Dari berkas backup vault (.zip)" },
  recent: { en: "Recent", id: "Terakhir dibuka" },
  noRecent: { en: "No vault yet. Create one to start.", id: "Belum ada vault. Buat satu untuk mulai." },
  missing: { en: "folder not found", id: "folder tidak ditemukan" },
  forget: { en: "Remove from list (the folder is not deleted)", id: "Hapus dari daftar (folder tidak dihapus)" },
  auto: { en: `Open the last vault automatically when ${BRAND} starts`, id: `Buka vault terakhir otomatis saat ${BRAND} dibuka` },
  name: { en: "Vault name", id: "Nama vault" },
  namePh: { en: "e.g. Personal Finance", id: "mis. Keuangan Pribadi" },
  location: { en: "Location", id: "Lokasi" },
  browse: { en: "Browse…", id: "Pilih…" },
  willCreate: { en: "Will be created:", id: "Akan dibuat:" },
  folder: { en: "Vault folder", id: "Folder vault" },
  folderHint: { en: `Type the full folder path, e.g. D:\\${BRAND}\\Personal`, id: `Tulis lokasi folder lengkap, mis. D:\\${BRAND}\\Pribadi` },
  zip: { en: "Backup file (.zip)", id: "Berkas backup (.zip)" },
  restoreTo: { en: "Restored as a new vault in:", id: "Dipulihkan sebagai vault baru di:" },
  cancel: { en: "Cancel", id: "Batal" },
  doCreate: { en: "Create & open", id: "Buat & buka" },
  doOpen: { en: "Open", id: "Buka" },
  doRestore: { en: "Restore & open", id: "Pulihkan & buka" },
  backupTip: {
    en: "Back up: copy the vault folder, or connect Google Drive and use Storage & Backup → Back up now. A vault inside Google Drive / OneDrive is backed up automatically — just don't open it on two computers at once.",
    id: "Backup: salin folder vault, atau hubungkan Google Drive lalu pakai Penyimpanan & Pencadangan → Backup sekarang. Vault di dalam Google Drive / OneDrive ikut ter-backup otomatis — asal tidak dibuka di dua komputer sekaligus.",
  },
  backupTipDevice: {
    en: "This vault is stored inside your browser. Clearing browser data deletes it, so connect Google Drive and back it up regularly: Storage & Backup → Back up now.",
    id: "Vault disimpan di dalam browser ini. Menghapus data browser ikut menghapusnya, jadi hubungkan Google Drive dan cadangkan berkala: Penyimpanan & Pencadangan → Backup sekarang.",
  },
  theme: { en: "Theme", id: "Tema" },
  whatsNew: { en: "What's new", id: "Yang baru" },
  olderVersions: { en: "Earlier versions", id: "Versi sebelumnya" },
} satisfies Record<string, Bi>;

const [latest, ...older] = CHANGELOG;

const join = (a: string, b: string, sep: string) => (a.endsWith(sep) ? a + b : a + sep + b);

export default function HomePage() {
  usePageTitle();
  const navigate = useNavigate();
  const { lang, picked, setLang } = useLang();
  const [theme, setTheme] = useTheme();
  const L = (v: Bi) => (lang === "id" ? v.id : v.en);
  const [st, setSt] = useState<VaultState | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [openPath, setOpenPath] = useState("");
  const [zip, setZip] = useState<File | null>(null);

  const load = () => vaultApi.state().then((s) => {
    if (s.current) { navigate("/finance", { replace: true }); return; }
    setSt(s);
    setParent((p) => p || s.defaultParent);
  }).catch((e: Error) => setErr(e.message));
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (st) screenReady(); }, [st]);

  const enter = async () => {
    const vault = (await vaultApi.state()).current;
    void screenSwitch(MAIN_MENU[lang], vault?.name ?? BRAND, () => navigate("/finance"));
  };
  const run = async (fn: () => Promise<unknown>) => {
    setErr(""); setBusy(true);
    try { await fn(); await enter(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const browse = async (set: (p: string) => void, title: string) => { const p = await desktop?.pickFolder(title); if (p) set(p); };
  const openVault = async () => {
    if (desktop) {
      const p = await desktop.pickFolder(L(UI.open));
      if (p) await run(() => vaultApi.open(p));
    } else setPanel("open");
  };
  const show = (p: Panel) => { setErr(""); setPanel(p); };

  const sep = st?.sep ?? "\\";
  const btn = "rounded px-3 py-1.5 text-sm";
  const primary = `${btn} bg-brass font-semibold text-on-brass disabled:opacity-40`;
  const ghost = `${btn} text-umber hover:bg-hover hover:text-ink`;
  const label = "mb-1 block text-xs text-umber";

  const locationRow = (
    <div>
      <label className={label} htmlFor="v-parent">{L(UI.location)}</label>
      <div className="flex gap-2">
        <input id="v-parent" className="field" value={parent} onChange={(e) => setParent(e.target.value)} />
        {desktop && <button type="button" className={`${btn} shrink-0 border border-fog hover:bg-hover`} onClick={() => browse(setParent, L(UI.location))}>{L(UI.browse)}</button>}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen flex-col overflow-y-auto bg-paper text-ink">
      {/* atas: bahasa & tema (sebelum vault dibuka, Pengaturan ⚙ belum ada) */}
      <div className="app-drag app-titlebar flex h-9 shrink-0 items-center justify-end gap-1 pl-3 text-xs">
        <div role="group" data-keep-text className="flex gap-1">
        {UI_LANGS.map((l) => (
          <button key={l} type="button" title={LANG_NAMES[l]} aria-pressed={picked === l} onClick={() => setLang(l)} className={`app-no-drag relative isolate ${btn} ${picked === l ? "font-semibold text-ink" : "text-umber hover:text-ink"}`}>{picked === l && <TabMark group="home-lang" tone="rounded bg-hover" />}{l.toUpperCase()}</button>
        ))}
        </div>
        <span aria-hidden className="mx-1 my-1.5 w-px bg-fog" />
        <button type="button" title={L(UI.theme)} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className={`app-no-drag ${btn} text-umber hover:text-ink`}><LineIcon name={theme === "dark" ? "moon" : "sun"} size={15} /></button>
      </div>

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 pb-12">
        <header className="mb-10 flex items-center gap-4">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" aria-hidden className="h-16 w-16 shrink-0" />
          <div>
            <h1 className="text-3xl font-semibold leading-tight">{BRAND}</h1>
            <p className="text-umber">{L(TAGLINE)}</p>
          </div>
        </header>

        {err && <p role="alert" className="mb-6 rounded-md border border-red-800 px-3 py-2 text-sm text-red-800">{err}</p>}

        <div className="grid gap-10 md:grid-cols-2">
          {/* kiri: mulai */}
          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-umber">{L(UI.start)}</h2>
            <div className="space-y-1">
              <Action icon={<LineIcon name="plus" />} title={L(UI.create)} hint={L(isBrowserStorage ? UI.createHintDevice : UI.createHint)} active={panel === "create"} onClick={() => show(panel === "create" ? null : "create")} />
              <Action icon={<LineIcon name="vault" />} title={L(UI.open)} hint={L(isBrowserStorage ? UI.openHintDevice : UI.openHint)} active={panel === "open"} onClick={() => { setErr(""); void openVault(); }} />
              <Action icon={<LineIcon name="restore" />} title={L(UI.restore)} hint={L(UI.restoreHint)} active={panel === "restore"} onClick={() => show(panel === "restore" ? null : "restore")} />
              {/* web: ke cache browser · desktop: ke folder pilihan (nama & lokasi di dalam panelnya) */}
              <DriveImport lang={lang} busy={busy} onError={setErr} onDone={() => void enter()} defaultParent={st?.defaultParent} sep={sep} />
            </div>

            {/* formulir (muncul halus di bawah tombol) */}
            <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${panel ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={!panel}>
              <div className="min-h-0 overflow-hidden">
                <form
                  className="rounded-2xl mt-4 space-y-3 border border-fog p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (panel === "create") void run(() => vaultApi.create(parent, name));
                    if (panel === "open") void run(() => vaultApi.open(openPath));
                    if (panel === "restore" && zip) void run(() => vaultApi.restore(zip, parent, name));
                  }}
                >
                  {panel === "create" && (
                    <>
                      <div><label className={label} htmlFor="v-name">{L(UI.name)}</label><input id="v-name" className="field" maxLength={60} placeholder={L(UI.namePh)} value={name} onChange={(e) => setName(e.target.value)} /></div>
                      {locationRow}
                      {name.trim() && parent.trim() && <p className="break-all text-xs text-umber">{L(UI.willCreate)} <span className="text-ink">{join(parent.trim(), name.trim(), sep)}</span></p>}
                    </>
                  )}
                  {panel === "open" && (
                    <div>
                      <label className={label} htmlFor="v-open">{L(UI.folder)}</label>
                      <input id="v-open" className="field" value={openPath} onChange={(e) => setOpenPath(e.target.value)} placeholder={L(UI.folderHint)} />
                    </div>
                  )}
                  {panel === "restore" && (
                    <>
                      <div>
                        <label className={label} htmlFor="v-zip">{L(UI.zip)}</label>
                        <input
                          id="v-zip"
                          type="file"
                          accept=".zip,application/zip"
                          className="block w-full text-sm file:mr-3 file:rounded file:border-0 file:bg-hover file:px-3 file:py-1.5 file:text-ink"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            setZip(f);
                            if (f && !name.trim()) setName(f.name.replace(/\.zip$/i, "").replace(/-backup-\d{8}-\d{4}$/, ""));
                          }}
                        />
                      </div>
                      <div><label className={label} htmlFor="v-rname">{L(UI.name)}</label><input id="v-rname" className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></div>
                      {locationRow}
                      {name.trim() && parent.trim() && <p className="break-all text-xs text-umber">{L(UI.restoreTo)} <span className="text-ink">{join(parent.trim(), name.trim(), sep)}</span></p>}
                    </>
                  )}
                  <div className="flex justify-end gap-2 pt-1">
                    <button type="button" className={ghost} onClick={() => setPanel(null)}>{L(UI.cancel)}</button>
                    <button
                      type="submit"
                      className={primary}
                      disabled={busy || (panel === "create" && (!name.trim() || !parent.trim())) || (panel === "open" && !openPath.trim()) || (panel === "restore" && (!zip || !name.trim() || !parent.trim()))}
                    >
                      {panel === "create" ? L(UI.doCreate) : panel === "open" ? L(UI.doOpen) : L(UI.doRestore)}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </section>

          {/* kanan: vault terakhir */}
          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-umber">{L(UI.recent)}</h2>
            {st && st.recent.length === 0 && <p className="text-sm text-umber">{L(UI.noRecent)}</p>}
            <ul className="space-y-0.5">
              {st?.recent.map((r) => (
                <li key={r.path} className="group flex items-center gap-2 rounded hover:bg-hover">
                  <button
                    type="button"
                    disabled={r.missing || busy}
                    onClick={() => void run(() => vaultApi.open(r.path))}
                    className="min-w-0 flex-1 px-3 py-2 text-left disabled:cursor-not-allowed"
                    title={r.path}
                  >
                    <span className={`block truncate text-sm ${r.missing ? "text-umber line-through" : "text-link"}`}>{r.name}</span>
                    <span className="block break-words text-xs text-umber">{r.missing ? `${L(UI.missing)} · ` : ""}{r.path}</span>
                  </button>
                  <OpenFolder path={r.path} name={r.name} lang={lang} disabled={r.missing} />
                  <button
                    type="button"
                    title={L(UI.forget)}
                    aria-label={`${L(UI.forget)}: ${r.name}`}
                    onClick={() => vaultApi.forget(r.path).then(load).catch((e: Error) => setErr(e.message))}
                    className="mr-2 grid h-6 w-6 shrink-0 place-items-center rounded text-umber opacity-0 hover:bg-hover hover:text-ink focus:opacity-100 group-hover:opacity-100"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <FolderNote paths={st?.recent.map((r) => r.path) ?? []} lang={lang} />
            {st && (
              <label className="mt-6 flex cursor-pointer items-start gap-2 text-sm text-umber">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={st.autoOpenLast}
                  onChange={(e) => { const v = e.target.checked; setSt({ ...st, autoOpenLast: v }); void vaultApi.setAutoOpen(v); }}
                />
                {L(UI.auto)}
              </label>
            )}
          </section>
        </div>

        {/* bawah: yang baru di versi ini (+ versi sebelumnya, terlipat) */}
        <section className="mt-12" aria-labelledby="whats-new">
          <div className="mb-3 flex items-baseline gap-2">
            <h2 id="whats-new" className="text-xs font-semibold uppercase tracking-wider text-umber">{L(UI.whatsNew)}</h2>
            <span className="rounded bg-hover px-1.5 py-0.5 text-xs font-semibold text-ink">v{latest.version}</span>
          </div>
          <ChangeGrid items={latest.items} L={L} />
          {older.length > 0 && (
            <details className="group mt-4">
              <summary className="cursor-pointer list-none text-xs text-umber hover:text-brass">
                <span className="inline-block transition-transform group-open:rotate-90"><LineIcon name="right" /></span> {L(UI.olderVersions)}
              </summary>
              {older.map((r) => (
                <div key={r.version} className="mt-4">
                  <p className="mb-2 text-xs font-semibold text-umber">v{r.version}</p>
                  <ChangeGrid items={r.items} L={L} />
                </div>
              ))}
            </details>
          )}
        </section>

        <p className="rounded-2xl mt-10 border border-fog p-4 text-sm text-umber">{L(isBrowserStorage ? UI.backupTipDevice : UI.backupTip)}</p>
      </main>
    </div>
  );
}

function ChangeGrid({ items, L }: { items: ChangeItem[]; L: (v: Bi) => string }) {
  return (
    <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((c) => (
        <li key={c.title.en} className="flex gap-3">
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-fog text-brass"><LineIcon name={changeIcon(c.icon)} size={17} /></span>
          <span>
            <span className="block text-sm font-medium">{L(c.title)}</span>
            <span className="block text-xs leading-relaxed text-umber">{L(c.text)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Action({ icon, title, hint, active, onClick }: { icon: ReactNode; title: string; hint: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors duration-150 ${active ? "bg-hover" : "hover:bg-hover"}`}>
      <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-fog text-lg text-link">{icon}</span>
      <span>
        <span className="block text-sm text-link">{title}</span>
        <span className="block text-xs text-umber">{hint}</span>
      </span>
    </button>
  );
}
