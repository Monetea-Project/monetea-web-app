import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { gdriveApi, isWeb, type GDriveStatus } from "@/lib/vault-api";

// Dialog "Backup ke Google Drive": isi Client ID/secret (sekali), Hubungkan (login Google di browser), Backup sekarang, Putuskan.
// Logika OAuth + unggah ada di server/gdrive.ts; backup otomatis harian berjalan di server bila sudah terhubung.

export function GDriveDialog({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const id = lang === "id";
  const [st, setSt] = useState<GDriveStatus | null>(null);
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const box = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => gdriveApi.status().then(setSt).catch((e: Error) => setMsg(e.message)), []);
  useEffect(() => { void refresh(); }, [refresh]);
  // setelah login Google di browser, status berubah → cek ulang saat jendela app kembali difokuskan
  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = async (fn: () => Promise<string | void>) => {
    if (busy) return;
    setBusy(true);
    setMsg("");
    try { setMsg((await fn()) ?? ""); } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); void refresh(); }
  };
  const connect = () => run(async () => {
    if (clientId.trim() || secret.trim()) await gdriveApi.saveClient(clientId, secret);
    const url = await gdriveApi.connect();
    if (isWeb) return id ? "Berhasil masuk ke Google." : "Signed in to Google.";
    window.open(url, "_blank"); // Electron: dibuka di browser bawaan (setWindowOpenHandler)
    return id ? "Selesaikan login di browser, lalu kembali ke sini." : "Finish signing in in your browser, then come back here.";
  });
  const btn = "border border-fog px-3 py-1 text-sm hover:bg-fog/40 disabled:opacity-50";
  const field = "w-full border border-fog bg-paper px-2 py-1 text-sm";
  const last = st?.lastBackupAt ? new Date(st.lastBackupAt).toLocaleString(id ? "id-ID" : "en-US") : "";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/30" onPointerDown={(e) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" className="w-[26rem] max-w-[92vw] border border-fog bg-paper p-4 text-left shadow-lg">
        <div className="mb-3 flex items-baseline justify-between border-b border-fog pb-2">
          <h2 className="type-title-md font-display">{id ? "Backup ke Google Drive" : "Back up to Google Drive"}</h2>
          <button type="button" aria-label="Close" className="text-umber hover:text-ink" onClick={onClose}>×</button>
        </div>
        {!st ? <p className="text-sm text-umber">…</p> : st.connected ? (
          <div className="space-y-3 text-sm">
            <p>{id ? "Terhubung sebagai" : "Connected as"} <b>{st.email || "Google"}</b>.<br />
              {last ? `${id ? "Backup terakhir" : "Last backup"}: ${last}` : id ? "Belum ada backup." : "No backup yet."}</p>
            <p className="text-umber">{isWeb
              ? (id ? "Berkas .zip masuk ke folder “Monetea Backup” di Drive Anda (14 terakhir disimpan). Otomatis sekali sehari saat data disimpan, selama app terbuka. Login Google berlaku sekitar 1 jam, sesudahnya masuk lagi." : "The .zip goes into a “Monetea Backup” folder in your Drive (last 14 kept). Runs automatically once a day when data is saved, while the app is open. Your Google sign-in lasts about 1 hour; sign in again afterwards.")
              : (id ? "Berkas .zip masuk ke folder “Monetea Backup” di Drive Anda (14 terakhir disimpan). Otomatis sekali sehari saat data diubah." : "The .zip goes into a “Monetea Backup” folder in your Drive (last 14 kept). Runs automatically once a day when data changes.")}</p>
            <div className="flex gap-2">
              <button type="button" className={btn} disabled={busy} onClick={() => run(async () => `${id ? "Terunggah" : "Uploaded"}: ${await gdriveApi.backupNow()}`)}>{busy ? "…" : id ? "Backup sekarang" : "Back up now"}</button>
              <button type="button" className={btn} disabled={busy} onClick={() => run(async () => { await gdriveApi.disconnect(); })}>{id ? "Putuskan" : "Disconnect"}</button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="text-umber">{isWeb && st.builtin
              ? (id ? "Masuk dengan akun Google Anda. Backup disimpan di Drive Anda sendiri, di folder “Monetea Backup”." : "Sign in with your Google account. Backups are saved in your own Drive, in a “Monetea Backup” folder.")
              : isWeb
              ? (id ? "Tempel OAuth Client ID (tipe Web application) dari Google Cloud Console, lalu masuk dengan Google." : "Paste the OAuth Client ID (Web application type) from Google Cloud Console, then sign in with Google.")
              : (id ? "Tempel OAuth Client ID & secret (tipe Desktop app) dari Google Cloud Console, lalu Hubungkan." : "Paste the OAuth Client ID & secret (Desktop app type) from Google Cloud Console, then Connect.")}</p>
            {st.hasClient && !st.builtin && <p className="text-umber">{id ? "Client tersimpan. Kosongkan kolom untuk memakainya lagi." : "Client saved. Leave the fields empty to reuse it."}</p>}
            {isWeb && st.hasClient && st.email && <p className="text-umber">{id ? `Sesi Google untuk ${st.email} sudah berakhir.` : `Your Google session for ${st.email} has ended.`}</p>}
            {!(isWeb && st.builtin) && <input className={field} placeholder="Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" spellCheck={false} />}
            {!isWeb && <input className={field} type="password" placeholder="Client secret" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" />}
            <button type="button" className={btn} disabled={busy || (!st.hasClient && (!clientId.trim() || (!isWeb && !secret.trim())))} onClick={connect}>{isWeb ? (id ? "Masuk dengan Google" : "Sign in with Google") : id ? "Hubungkan" : "Connect"}</button>
          </div>
        )}
        {msg && <p className="mt-3 text-sm text-umber" role="status">{msg}</p>}
      </div>
    </div>
  );
}
