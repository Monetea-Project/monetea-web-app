import { useState } from "react";
import { gdriveApi, type GDriveStatus, type RemoteVault } from "@/lib/vault-api";

// Versi web (HP): ambil vault dari Google Drive (folder Monetea/Sync) menjadi vault di perangkat ini (cache browser).
// Alurnya: masuk Google → pilih vault → data ditarik ke cache. Perubahan berikutnya dikirim lewat Push/Sinkronisasi.

type Props = { lang: string; busy: boolean; onDone: () => void; onError: (m: string) => void };

export function DriveImport({ lang, busy: outer, onDone, onError }: Props) {
  const id = lang === "id";
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState<GDriveStatus | null>(null);
  const [list, setList] = useState<RemoteVault[] | null>(null);
  const [clientId, setClientId] = useState("");
  const [busy, setBusy] = useState(false);

  const guard = async (fn: () => Promise<void>) => {
    onError(""); setBusy(true);
    try { await fn(); } catch (e) { onError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const loadList = async () => setList(await gdriveApi.remoteVaults());
  const refresh = async () => {
    const s = await gdriveApi.status();
    setSt(s);
    if (s.connected) await loadList();
  };
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void guard(refresh);
  };
  const connect = () => guard(async () => {
    if (st && !st.hasClient && !st.builtin) await gdriveApi.saveClient(clientId.trim(), "");
    await gdriveApi.connect();
    await refresh();
  });
  const take = (v: RemoteVault) => guard(async () => { await gdriveApi.importRemote(v.folderId, v.name); onDone(); });

  const btn = "rounded px-3 py-1.5 text-[13px]";
  return (
    <div>
      <button type="button" onClick={toggle} aria-expanded={open} className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors duration-150 hover:bg-hover ${open ? "bg-hover" : ""}`}>
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-fog text-lg text-link">☁</span>
        <span>
          <span className="block text-sm text-link">{id ? "Ambil dari Google Drive" : "Get from Google Drive"}</span>
          <span className="block text-xs text-umber">{id ? "Tarik vault dari PC ke perangkat ini" : "Pull a vault from your PC onto this device"}</span>
        </span>
      </button>
      {open && (
        <div className="mt-2 space-y-3 border border-fog p-4 text-sm">
          {!st?.connected ? (
            <>
              <p className="text-umber">{id ? "Masuk dengan akun Google yang sama dengan di PC. Data disimpan di cache browser ini; Drive tetap penyimpanan utama." : "Sign in with the same Google account as on your PC. Data is cached in this browser; Drive stays the main storage."}</p>
              {st && !st.hasClient && !st.builtin && <input className="field" placeholder="Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" spellCheck={false} />}
              <button type="button" disabled={busy || outer || !st || (!st.hasClient && !st.builtin && !clientId.trim())} onClick={connect} className={`${btn} bg-brass font-semibold text-on-brass disabled:opacity-40`}>
                {id ? "Masuk dengan Google" : "Sign in with Google"}
              </button>
            </>
          ) : list === null ? (
            <p className="text-umber">…</p>
          ) : list.length === 0 ? (
            <p className="text-umber">{id ? "Belum ada vault di Drive. Di PC, buka tab Google Drive (ikon awan) lalu tekan Push." : "No vault on Drive yet. On your PC, open the Google Drive tab (cloud icon) and press Push."}</p>
          ) : (
            <ul className="space-y-0.5">
              {list.map((v) => (
                <li key={v.folderId}>
                  <button type="button" disabled={busy || outer} onClick={() => take(v)} className="w-full rounded px-3 py-2 text-left hover:bg-hover disabled:opacity-40">
                    <span className="block text-sm text-link">{v.name}</span>
                    <span className="block text-xs text-umber">{v.modifiedTime ? new Date(v.modifiedTime).toLocaleString(id ? "id-ID" : "en-US") : ""}{v.device ? ` · ${v.device}` : ""}</span>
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
