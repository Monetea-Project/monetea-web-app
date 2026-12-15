import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { SyncStatus } from "@/lib/sync";
import { gdriveApi, isWeb, type GDriveStatus, type PendingChange } from "@/lib/vault-api";

// Dialog "Backup ke Google Drive": isi Client ID/secret (sekali), Hubungkan (login Google di browser), Backup sekarang, Putuskan.
// Logika OAuth + unggah ada di server/gdrive.ts; backup otomatis harian berjalan di server bila sudah terhubung.

export function GDriveDialog({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const id = lang === "id";
  const [st, setSt] = useState<GDriveStatus | null>(null);
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [conflict, setConflict] = useState(false);
  const [changes, setChanges] = useState<PendingChange[] | null>(null);
  const [picked, setPicked] = useState<Record<string, number[]>>({});
  const box = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => gdriveApi.status().then(setSt).catch((e: Error) => setMsg(e.message)), []);
  useEffect(() => { void refresh(); }, [refresh]);
  const checkSync = useCallback(() => gdriveApi.syncStatus().then(setSync).catch(() => setSync(null)), []);
  useEffect(() => { if (st?.connected) void checkSync(); }, [st?.connected, checkSync]);
  const loadChanges = useCallback(() => gdriveApi.changes(lang).then((c) => {
    setChanges(c);
    setPicked(Object.fromEntries(c.map((f) => [f.fileId, f.items.filter((i) => !i.error).map((i) => i.index)]))); // bawaan: semua yang sah tercentang
  }).catch((e: Error) => setMsg(e.message)), [lang]);
  useEffect(() => { if (st?.connected && st.canReadChanges) void loadChanges(); }, [st?.connected, st?.canReadChanges, loadChanges]);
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
  const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString(id ? "id-ID" : "en-US") : "");
  const doSync = (choice?: "local" | "remote") => run(async () => {
    const r = await gdriveApi.sync(choice);
    setConflict(r.action === "conflict");
    if (r.action === "conflict") return id ? "Data di perangkat ini dan di Drive sama-sama berubah. Pilih salah satu." : "Both this device and Drive changed. Pick one.";
    void checkSync();
    if (r.action === "downloaded") { setTimeout(() => window.location.reload(), 1200); return id ? "Data dari Drive sudah diambil. Memuat ulang…" : "Data pulled from Drive. Reloading…"; }
    return r.action === "uploaded" ? (id ? "Data terkirim ke Drive." : "Data sent to Drive.") : (id ? "Sudah sinkron." : "Already in sync.");
  });
  const toggle = (fileId: string, index: number) => setPicked((p) => ({ ...p, [fileId]: p[fileId]?.includes(index) ? p[fileId].filter((n) => n !== index) : [...(p[fileId] ?? []), index] }));
  const applyPicked = () => run(async () => {
    const items = (changes ?? []).map((c) => ({ fileId: c.fileId, indexes: picked[c.fileId] ?? [] })).filter((i) => i.indexes.length);
    if (!items.length) return id ? "Belum ada usulan yang dicentang." : "No suggestion selected.";
    const r = await gdriveApi.applyChanges(items, []);
    await loadChanges();
    if (r.applied > 0) { setTimeout(() => window.location.reload(), 1500); return id ? `${r.applied} perubahan diterapkan${r.syncError ? ` (sinkron ke Drive gagal: ${r.syncError})` : r.sync?.action === "conflict" ? " (Drive juga berubah, selesaikan di bagian Sinkronisasi)" : " dan dikirim ke Drive"}. Memuat ulang…` : `${r.applied} changes applied${r.syncError ? ` (sync to Drive failed: ${r.syncError})` : ""}. Reloading…`; }
    return id ? "Tidak ada yang diterapkan." : "Nothing applied.";
  });
  const dismissFile = (fileId: string) => run(async () => { await gdriveApi.applyChanges([], [fileId]); await loadChanges(); });
  const syncText = !sync ? "" : {
    unlinked: id ? "Belum ada data vault ini di Drive. Sinkronkan untuk mengunggah." : "This vault isn't on Drive yet. Sync to upload it.",
    synced: id ? "Sudah sinkron dengan Drive." : "In sync with Drive.",
    local: id ? "Ada perubahan di perangkat ini yang belum dikirim ke Drive." : "This device has changes not yet sent to Drive.",
    remote: id ? `Drive punya versi lebih baru${sync.remote?.device ? ` (dari ${sync.remote.device}` : ""}${sync.remote?.at ? `${sync.remote.device ? ", " : " ("}${fmt(sync.remote.at)}` : ""}${sync.remote?.device || sync.remote?.at ? ")" : ""}.` : "Drive has a newer version.",
    conflict: id ? "Perangkat ini dan Drive sama-sama berubah (atau vault ini baru dan Drive sudah punya datanya)." : "Both this device and Drive changed (or this vault is new and Drive already has its data).",
  }[sync.state];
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
            <div className="space-y-2 border-t border-fog pt-3">
              <p className="font-display">{id ? "Sinkronisasi" : "Sync"}</p>
              <p className="text-umber">{id ? "Kirim perubahan ke Drive dan ambil pembaruan dari Drive. Di perangkat lain: buat vault baru dengan nama yang sama, hubungkan akun ini, lalu Sinkronkan dan pilih versi Drive." : "Send changes to Drive and pull updates from it. On another device: create a vault with the same name, connect this account, Sync, and pick the Drive version."}</p>
              {syncText && <p>{syncText}{sync?.lastSyncAt ? ` ${id ? "Sinkron terakhir" : "Last sync"}: ${fmt(sync.lastSyncAt)}.` : ""}</p>}
              {conflict || sync?.state === "conflict" ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btn} disabled={busy} onClick={() => doSync("local")}>{id ? "Pakai versi perangkat ini" : "Keep this device"}</button>
                  <button type="button" className={btn} disabled={busy} onClick={() => doSync("remote")}>{id ? "Pakai versi Drive" : "Use Drive version"}</button>
                  <p className="w-full text-umber">{id ? "Versi yang tidak dipilih tertimpa. Memilih Drive menyimpan dulu salinan data lokal ke folder “Monetea Backup”." : "The version you don't pick is overwritten. Choosing Drive first saves a copy of local data to the “Monetea Backup” folder."}</p>
                </div>
              ) : (
                <button type="button" className={btn} disabled={busy} onClick={() => doSync()}>{busy ? "…" : id ? "Sinkronkan sekarang" : "Sync now"}</button>
              )}
            </div>
            {(
              <div className="space-y-2 border-t border-fog pt-3">
                <p className="font-display">{id ? "Perubahan dari Claude" : "Changes from Claude"}</p>
                {isWeb && st.builtin ? (
                  <p className="text-umber">{id ? "Di versi web, fitur ini hanya tersedia bila memakai Client ID Google milik sendiri (build bawaan tidak meminta izin baca Drive). Atau pakai versi desktop." : "On the web version this needs your own Google Client ID (the default build does not request Drive read access). Or use the desktop app."}</p>
                ) : !st.canReadChanges ? (
                  <p className="text-umber">{id ? "Untuk membaca usulan dari Claude, app butuh izin baca Drive. Klik Putuskan, lalu Hubungkan lagi dan setujui izin barunya." : "To read suggestions from Claude, the app needs read access to Drive. Click Disconnect, then Connect again and approve the new permission."}</p>
                ) : (
                  <>
                    <label className="flex items-start gap-2 text-umber">
                      <input type="checkbox" className="mt-1" checked={!!st.snapshot} disabled={busy} onChange={(e) => run(async () => { await gdriveApi.setSnapshot(e.target.checked); })} />
                      <span>{id ? "Unggah ringkasan data sebagai teks ke Drive supaya Claude bisa membacanya (data keuanganmu jadi terbaca di Drive-mu sendiri)." : "Upload a plain-text summary to Drive so Claude can read it (your finance data becomes readable in your own Drive)."}</span>
                    </label>
                    {changes === null ? <p className="text-umber">…</p> : changes.length === 0 ? <p className="text-umber">{id ? "Tidak ada usulan baru." : "No new suggestions."}</p> : changes.map((c) => (
                      <div key={c.fileId} className="border border-fog p-2">
                        <p className="text-umber">{c.error ? `${c.name}: ${c.error}` : c.note || c.name}</p>
                        <ul className="mt-1 space-y-1">
                          {c.items.map((i) => (
                            <li key={i.index} className="flex items-start gap-2">
                              <input type="checkbox" className="mt-1" disabled={!!i.error || busy} checked={!!picked[c.fileId]?.includes(i.index)} onChange={() => toggle(c.fileId, i.index)} />
                              <span className={i.error ? "text-umber line-through" : ""}>{i.text}{i.error && <em className="block no-underline text-umber">{i.error}</em>}</span>
                            </li>
                          ))}
                        </ul>
                        <button type="button" className={`${btn} mt-2`} disabled={busy} onClick={() => dismissFile(c.fileId)}>{id ? "Abaikan berkas ini" : "Dismiss this file"}</button>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      {!!changes?.some((c) => c.items.length) && <button type="button" className={btn} disabled={busy} onClick={applyPicked}>{id ? "Terapkan yang dicentang" : "Apply selected"}</button>}
                      <button type="button" className={btn} disabled={busy} onClick={() => void loadChanges()}>{id ? "Cek lagi" : "Check again"}</button>
                    </div>
                    <p className="text-umber">{id ? "Sebelum diterapkan, data lokal disalin dulu ke folder “Monetea Backup”." : "Before applying, local data is copied to the “Monetea Backup” folder first."}</p>
                  </>
                )}
              </div>
            )}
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
