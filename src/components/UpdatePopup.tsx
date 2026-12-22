import { useEffect, useRef, useState } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { BRAND } from "@/lib/brand";

// POP-UP UPDATE. Muncul di atas halaman apa pun.
//  · Desktop (terpasang): keadaan dari electron/updater.ts lewat window.monetea.update → Unduh → progres → Mulai ulang.
//  · Web: version.json di situs (ditulis saat build, lihat vite.config.ts) dicek saat dibuka, tiap 30 menit, dan saat tab
//    kembali aktif → versi lebih baru → Muat ulang.
// "Nanti" menyembunyikan pop-up untuk versi & tahap itu sampai aplikasi dibuka lagi (sessionStorage).

type Bi = { en: string; id: string };
type UpdState =
  | { state: "idle" }
  | { state: "available"; version: string; notes: string; date?: string }
  | { state: "downloading"; version: string; percent: number }
  | { state: "ready"; version: string; notes: string }
  | { state: "error"; version?: string; message: string };
type Bridge = {
  state: () => Promise<unknown>;
  check: () => Promise<unknown>;
  download: () => Promise<void>;
  install: () => Promise<void>;
  onChange: (cb: (s: unknown) => void) => () => void;
};

const bridge = (): Bridge | null => (globalThis as { monetea?: { update?: Bridge } }).monetea?.update ?? null;
const isWeb = import.meta.env.MODE === "web";
const WEB_EVERY = 30 * 60 * 1000;

type WebVersion = { version: string; date?: string; notes: Bi[] };
/** web: version.json situs (null bila gagal dimuat) */
async function fetchWebVersion(): Promise<WebVersion | null> {
  const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = (await r.json()) as { version?: string; date?: string; notes?: Bi[] };
  return j.version ? { version: j.version, date: j.date, notes: Array.isArray(j.notes) ? j.notes : [] } : null;
}

// cek manual dari Pengaturan → pop-up diberi tahu lewat event ini (juga membatalkan "Nanti" untuk versi itu)
const FOUND = "monetea-update-found";
type Found = { st: UpdState; notes?: Bi[] };

export type CheckResult = { kind: "latest" } | { kind: "found"; version: string } | { kind: "busy"; version: string } | { kind: "failed"; message: string } | { kind: "dev" };

/** Cek pembaruan SEKARANG (tombol di Pengaturan). Bila ada versi baru, pop-up muncul lagi walau tadi dipilih "Nanti". */
export async function checkForUpdate(): Promise<CheckResult> {
  const b = bridge();
  if (b) {
    const r = (await b.check()) as { result?: string; state?: UpdState; message?: string } | UpdState;
    const res = "result" in r ? r : { result: "done", state: r as UpdState };
    if (res.result === "dev") return { kind: "dev" };
    if (res.result === "failed") return { kind: "failed", message: res.message ?? "" };
    const st = res.state ?? { state: "idle" };
    if (st.state === "idle") return { kind: "latest" };
    window.dispatchEvent(new CustomEvent<Found>(FOUND, { detail: { st } }));
    if (st.state === "error") return { kind: "failed", message: st.message };
    return st.state === "available" ? { kind: "found", version: st.version } : { kind: "busy", version: st.version };
  }
  if (!isWeb) return { kind: "dev" };
  try {
    const j = await fetchWebVersion();
    if (!j || !newer(j.version, __APP_VERSION__)) return { kind: "latest" };
    window.dispatchEvent(new CustomEvent<Found>(FOUND, { detail: { st: { state: "available", version: j.version, notes: "", date: j.date }, notes: j.notes } }));
    return { kind: "found", version: j.version };
  } catch (e) {
    return { kind: "failed", message: e instanceof Error ? e.message : String(e) };
  }
}

/** a > b menurut angka versi (2.10.0 > 2.9.3) */
export function newer(a: string, b: string): boolean {
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  }
  return false;
}

const UI = {
  title: { en: "Update available", id: "Pembaruan tersedia" },
  ready: { en: "Update ready to install", id: "Pembaruan siap dipasang" },
  failed: { en: "Update failed", id: "Pembaruan gagal" },
  newVer: { en: `${BRAND} {v} is available. You are on {c}.`, id: `${BRAND} {v} sudah tersedia. Versi Anda sekarang {c}.` },
  whatsNew: { en: "What's new", id: "Yang baru" },
  later: { en: "Later", id: "Nanti" },
  download: { en: "Download & install", id: "Unduh & pasang" },
  reload: { en: "Reload now", id: "Muat ulang sekarang" },
  webNote: { en: "Your data stays in this browser; reloading only loads the new version of the app.", id: "Data Anda tetap tersimpan di browser ini; memuat ulang hanya memakai versi aplikasi yang baru." },
  downloading: { en: "Downloading {v}…", id: "Mengunduh {v}…" },
  hide: { en: "Continue in background", id: "Lanjutkan di latar" },
  readyBody: { en: "{v} has been downloaded. Restart to install it — your data is saved first. Choose Later and it installs when you close the app.", id: "{v} sudah diunduh. Mulai ulang untuk memasangnya — data Anda disimpan dulu. Pilih Nanti, maka dipasang saat aplikasi ditutup." },
  restart: { en: "Restart now", id: "Mulai ulang sekarang" },
  failBody: { en: "The update could not be downloaded. Check your internet connection and try again later. Your data is not affected.", id: "Pembaruan tidak bisa diunduh. Periksa koneksi internet lalu coba lagi nanti. Data Anda tidak terpengaruh." },
  close: { en: "Close", id: "Tutup" },
} satisfies Record<string, Bi>;

export function UpdatePopup() {
  const { lang } = useLang();
  const L = (v: Bi) => (lang === "id" ? v.id : v.en);
  const [st, setSt] = useState<UpdState>({ state: "idle" });
  const [webNotes, setWebNotes] = useState<Bi[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(JSON.parse(sessionStorage.getItem("monetea-update-later") ?? "[]") as string[]));
  const mainRef = useRef<HTMLButtonElement>(null);

  // desktop: keadaan dari proses utama
  useEffect(() => {
    const b = bridge();
    if (!b) return;
    b.state().then((s) => setSt(s as UpdState)).catch(() => {});
    return b.onChange((s) => setSt(s as UpdState));
  }, []);
  // web: bandingkan version.json situs dengan versi yang sedang berjalan
  useEffect(() => {
    if (!isWeb) return;
    const check = async () => {
      try {
        const j = await fetchWebVersion();
        if (j && newer(j.version, __APP_VERSION__)) {
          setWebNotes(j.notes);
          setSt({ state: "available", version: j.version, notes: "", date: j.date });
        }
      } catch { /* offline: coba lagi nanti */ }
    };
    const first = setTimeout(check, 10_000);
    const every = setInterval(check, WEB_EVERY);
    const onVis = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearTimeout(first); clearInterval(every); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  // cek manual: tampilkan lagi meski tadi "Nanti"
  useEffect(() => {
    const on = (e: Event) => {
      const { st: next, notes } = (e as CustomEvent<Found>).detail;
      if (notes) setWebNotes(notes);
      setSt(next);
      const k = `${next.state}:${"version" in next ? next.version ?? "" : ""}`;
      setHidden((h) => {
        if (!h.has(k)) return h;
        const n = new Set(h); n.delete(k);
        sessionStorage.setItem("monetea-update-later", JSON.stringify([...n]));
        return n;
      });
    };
    window.addEventListener(FOUND, on);
    return () => window.removeEventListener(FOUND, on);
  }, []);

  // "Nanti" berlaku per tahap & versi: menyembunyikan "tersedia" tidak menyembunyikan "siap dipasang" atau galat unduhan
  const key = st.state === "idle" ? "" : `${st.state}:${"version" in st ? st.version ?? "" : ""}`;
  const show = st.state !== "idle" && !hidden.has(key);
  useEffect(() => { if (show) mainRef.current?.focus(); }, [show, st.state]);

  const later = () => {
    const next = new Set(hidden).add(key);
    setHidden(next);
    sessionStorage.setItem("monetea-update-later", JSON.stringify([...next]));
  };
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") later(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!show) return null;
  const v = "version" in st && st.version ? st.version : "";
  const notes = isWeb ? webNotes.map(L) : st.state === "available" || st.state === "ready" ? st.notes.split("\n").map((x) => x.trim()).filter(Boolean) : [];
  const btn = "rounded px-4 py-1.5 text-[13px] font-semibold";
  const primary = `${btn} bg-brass text-on-brass disabled:opacity-60`;
  const plain = `${btn} border border-fog hover:bg-hover`;

  return (
    <div className="app-no-drag fixed inset-0 z-[70] grid place-items-center bg-black/45 p-4 transition-opacity duration-150 starting:opacity-0 motion-reduce:transition-none">
      <div role="dialog" aria-modal="true" aria-labelledby="upd-title" className="w-[min(28rem,94vw)] rounded-lg border border-fog bg-chrome-2 p-6 text-ink shadow-2xl">
        <div className="mb-3 flex items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" aria-hidden className="h-10 w-10 shrink-0" />
          <h2 id="upd-title" className="text-[15px] font-semibold">{L(st.state === "ready" ? UI.ready : st.state === "error" ? UI.failed : UI.title)}</h2>
        </div>

        {st.state === "available" && (
          <>
            <p className="text-sm">{L(UI.newVer).replace("{v}", v).replace("{c}", __APP_VERSION__)}</p>
            {notes.length > 0 && (
              <div className="mt-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-umber">{L(UI.whatsNew)}</p>
                <ul className="max-h-48 space-y-1.5 overflow-y-auto text-[13px] leading-relaxed">{notes.map((n, i) => <li key={i}>{n.replace(/^[•\-*]\s*/, "• ")}</li>)}</ul>
              </div>
            )}
            {isWeb && <p className="mt-3 text-xs text-umber">{L(UI.webNote)}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={plain} onClick={later}>{L(UI.later)}</button>
              <button ref={mainRef} type="button" className={primary} onClick={() => (isWeb ? window.location.reload() : void bridge()?.download())}>{L(isWeb ? UI.reload : UI.download)}</button>
            </div>
          </>
        )}

        {st.state === "downloading" && (
          <>
            <div className="mb-1 flex justify-between text-sm"><span>{L(UI.downloading).replace("{v}", v)}</span><span className="tabular-nums text-umber">{st.percent}%</span></div>
            <div className="h-2 overflow-hidden bg-fog/50" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={st.percent}>
              <div className="h-full bg-brass transition-[width] duration-300" style={{ width: `${st.percent}%` }} />
            </div>
            <div className="mt-5 flex justify-end">
              <button ref={mainRef} type="button" className={plain} onClick={later}>{L(UI.hide)}</button>
            </div>
          </>
        )}

        {st.state === "ready" && (
          <>
            <p className="text-sm leading-relaxed">{L(UI.readyBody).replace("{v}", `${BRAND} ${v}`)}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={plain} onClick={later}>{L(UI.later)}</button>
              <button ref={mainRef} type="button" className={primary} onClick={() => void bridge()?.install()}>{L(UI.restart)}</button>
            </div>
          </>
        )}

        {st.state === "error" && (
          <>
            <p className="text-sm leading-relaxed">{L(UI.failBody)}</p>
            <p className="mt-2 break-words text-xs text-umber">{st.message}</p>
            <div className="mt-5 flex justify-end">
              <button ref={mainRef} type="button" className={plain} onClick={later}>{L(UI.close)}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
