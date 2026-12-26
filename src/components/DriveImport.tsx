import { LineIcon } from "@/components/LineIcon";
import { unfold } from "../lib/unfold";
import { useEffect, useRef, useState } from "react";
import { desktop, gdriveApi, isWeb, type GDriveStatus, type RemoteVault } from "@/lib/vault-api";

// Halaman awal: ambil vault dari Google Drive (folder Monetea/Sync) menjadi vault di perangkat ini.
//  · Web (HP): data ditarik ke cache browser, langsung terbuka.
//  · Desktop: pilih nama & lokasi folder vault baru di komputer ini (seperti Pulihkan dari backup), lalu ditarik & dibuka.
// Vault hasil ambil langsung tertaut ke folder Drive-nya, jadi Sinkronisasi/Push/Pull berikutnya berjalan normal.

type Props = { lang: string; busy: boolean; onDone: () => void; onError: (m: string) => void; defaultParent?: string; sep?: string };

export function DriveImport({ lang, busy: outer, onDone, onError, defaultParent = "", sep = "\\" }: Props) {
  const id = lang === "id";
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState<GDriveStatus | null>(null);
  const [list, setList] = useState<RemoteVault[] | null>(null);
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  // desktop: vault Drive yang dipilih + nama & lokasi folder tujuan
  const [pick, setPick] = useState<RemoteVault | null>(null);
  const [name, setName] = useState("");
  const [parent, setParent] = useState(defaultParent);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => { setParent((p) => p || defaultParent); }, [defaultParent]);
  useEffect(() => () => { if (poll.current) clearInterval(poll.current); }, []);

  const guard = async (fn: () => Promise<void>) => {
    onError(""); setBusy(true);
    try { await fn(); } catch (e) { onError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const loadList = async () => setList(await gdriveApi.remoteVaults());
  const refresh = async () => {
    const s = await gdriveApi.status();
    setSt(s);
    if (s.connected) await loadList();
    return s;
  };
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void guard(async () => { await refresh(); });
  };
  const needClient = !!st && !st.hasClient && !st.builtin;
  const connect = () => guard(async () => {
    if (needClient) await gdriveApi.saveClient(clientId.trim(), secret.trim());
    const url = await gdriveApi.connect();
    if (isWeb) { await refresh(); return; }
    // desktop: login di browser bawaan, lalu cek berkala (maks. 5 menit) sampai tersambung
    window.open(url, "_blank");
    setWaiting(true);
    let n = 0;
    if (poll.current) clearInterval(poll.current);
    poll.current = setInterval(() => {
      n++;
      void gdriveApi.status().then(async (s) => {
        if (s.connected || n > 150) {
          if (poll.current) clearInterval(poll.current);
          setWaiting(false);
          if (s.connected) await guard(async () => { await refresh(); });
        }
      }).catch(() => {});
    }, 2000);
  });
  const take = (v: RemoteVault) => {
    if (isWeb) return void guard(async () => { await gdriveApi.importRemote(v.folderId, v.name); onDone(); });
    setPick(v);
    setName(v.name);
  };
  const doImport = () => pick && guard(async () => { await gdriveApi.importRemote(pick.folderId, name.trim(), parent.trim()); onDone(); });
  const browse = async () => { const p = await desktop?.pickFolder(id ? "Lokasi vault" : "Vault location"); if (p) setParent(p); };

  const btn = "rounded px-3 py-1.5 text-sm";
  const primary = `${btn} bg-brass font-semibold text-on-brass disabled:opacity-40`;
  const label = "mb-1 block text-xs text-umber";
  const when = (v: RemoteVault) => `${v.modifiedTime ? new Date(v.modifiedTime).toLocaleString(id ? "id-ID" : "en-US") : ""}${v.device ? ` · ${v.device}` : ""}`;
  return (
    <div>
      <button type="button" onClick={(e) => { const b = e.currentTarget; unfold(b, toggle, open && b.nextElementSibling ? [b.nextElementSibling] : []); }} aria-expanded={open} className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors duration-150 hover:bg-hover ${open ? "bg-hover" : ""}`}>
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-fog text-lg text-link"><LineIcon name="cloud" /></span>
        <span>
          <span className="block text-sm text-link">{id ? "Ambil dari Google Drive" : "Get from Google Drive"}</span>
          <span className="block text-xs text-umber">{isWeb ? (id ? "Tarik vault dari PC ke perangkat ini" : "Pull a vault from your PC onto this device") : (id ? "Tarik vault yang sudah di-Push ke komputer ini" : "Pull a pushed vault onto this computer")}</span>
        </span>
      </button>
      {open && (
        <div className="rounded-2xl mt-2 space-y-3 border border-fog p-4 text-sm">
          {!st ? (
            <p className="text-umber">…</p>
          ) : !st.connected ? (
            <>
              <p className="text-umber">{isWeb
                ? (id ? "Masuk dengan akun Google yang sama dengan di PC. Data disimpan di cache browser ini; Drive tetap penyimpanan utama." : "Sign in with the same Google account as on your PC. Data is cached in this browser; Drive stays the main storage.")
                : (id ? "Masuk dengan akun Google tempat vault di-Push. Login dibuka di browser; kembali ke sini setelah selesai." : "Sign in with the Google account the vault was pushed to. Sign-in opens in your browser; come back here when done.")}</p>
              {needClient && <input className="field" placeholder="Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" spellCheck={false} />}
              {needClient && !isWeb && <input className="field" placeholder="Client secret" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" spellCheck={false} />}
              <button type="button" disabled={busy || outer || waiting || (needClient && (!clientId.trim() || (!isWeb && !secret.trim())))} onClick={connect} className={primary}>
                {waiting ? (id ? "Menunggu login di browser…" : "Waiting for browser sign-in…") : id ? "Masuk dengan Google" : "Sign in with Google"}
              </button>
            </>
          ) : list === null ? (
            <p className="text-umber">…</p>
          ) : list.length === 0 ? (
            <p className="text-umber">{id ? "Belum ada vault di Drive. Di perangkat yang punya datanya, buka tab Penyimpanan & Pencadangan (ikon awan) lalu tekan Push." : "No vault on Drive yet. On the device that has the data, open the Storage & Backup tab (cloud icon) and press Push."}</p>
          ) : pick ? (
            // desktop: nama & lokasi folder vault baru
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void doImport(); }}>
              <p><span className="text-link">{pick.name}</span> <span className="text-xs text-umber">{when(pick)}</span></p>
              <div><label className={label} htmlFor="di-name">{id ? "Nama vault" : "Vault name"}</label><input id="di-name" className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div>
                <label className={label} htmlFor="di-parent">{id ? "Lokasi" : "Location"}</label>
                <div className="flex gap-2">
                  <input id="di-parent" className="field" value={parent} onChange={(e) => setParent(e.target.value)} />
                  {desktop && <button type="button" className={`${btn} shrink-0 border border-fog hover:bg-hover`} onClick={() => void browse()}>{id ? "Pilih…" : "Browse…"}</button>}
                </div>
              </div>
              {name.trim() && parent.trim() && <p className="break-all text-xs text-umber">{id ? "Akan dibuat:" : "Will create:"} <span className="text-ink">{`${parent.trim().replace(/[\\/]+$/, "")}${sep}${name.trim()}`}</span></p>}
              <p className="text-xs text-umber">{id ? "Folder tujuan harus belum ada atau kosong. Vault di komputer ini yang sudah ada tidak ditimpa." : "The target folder must not exist or must be empty. Existing vaults on this computer are not overwritten."}</p>
              <div className="flex gap-2">
                <button type="submit" disabled={busy || outer || !name.trim() || !parent.trim()} className={primary}>{busy ? (id ? "Mengambil…" : "Fetching…") : id ? "Ambil vault" : "Get vault"}</button>
                <button type="button" className={`${btn} text-umber hover:bg-hover hover:text-ink`} onClick={() => setPick(null)}>{id ? "Kembali" : "Back"}</button>
              </div>
            </form>
          ) : (
            <ul className="space-y-0.5">
              {list.map((v) => (
                <li key={v.folderId}>
                  <button type="button" disabled={busy || outer} onClick={() => take(v)} className="w-full rounded px-3 py-2 text-left hover:bg-hover disabled:opacity-40">
                    <span className="block text-sm text-link">{v.name}</span>
                    <span className="block text-xs text-umber">{when(v)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
