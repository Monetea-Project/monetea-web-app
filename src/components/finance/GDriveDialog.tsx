import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { SyncStatus } from "@/lib/sync";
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
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [conflict, setConflict] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => gdriveApi.status().then(setSt).catch((e: Error) => setMsg(e.message)), []);
  useEffect(() => { void refresh(); }, [refresh]);
  const checkSync = useCallback(() => gdriveApi.syncStatus().then(setSync).catch(() => setSync(null)), []);
  useEffect(() => { if (st?.connected) void checkSync(); }, [st?.connected, checkSync]);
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
  const part = (label: string, a: string[]) => (a.length ? `\n${label} (${a.length}):\n${a.slice(0, 5).map((x) => `  • ${x}`).join("\n")}${a.length > 5 ? `\n  … ${id ? "dan" : "+"} ${a.length - 5} ${id ? "lainnya" : "more"}` : ""}\n` : "");
  // Pull (atau Sinkronisasi saat Drive lebih baru): periksa dulu apa yang berubah di Drive (data + usulan dari Claude), tampilkan di satu popup,
  // baru terapkan setelah disetujui. Urutan terapan: data Drive → usulan Claude (backup lokal dibuat dulu di tiap langkah) → sinkron balik ke Drive.
  const pullFlow = async (): Promise<string | void> => {
    const pv = await gdriveApi.pullPreview(lang);
    const d = pv.diff;
    const dataChanged = !!d && (d.added.length > 0 || d.removed.length > 0 || d.modified.length > 0 || d.sections.length > 0);
    const good = pv.changes.map((c) => ({ fileId: c.fileId, indexes: c.items.filter((i) => !i.error).map((i) => i.index) })).filter((x) => x.indexes.length > 0);
    const bad = pv.changes.filter((c) => !c.items.some((i) => !i.error)); // berkas usulan tanpa satu pun usulan sah
    const reasons = (list: typeof bad) => list.map((c) => `  • ${c.name}: ${c.error ?? c.items.filter((i) => i.error).map((i) => i.error).join("; ")}`).join("\n");
    const dismiss = async () => { if (bad.length) await gdriveApi.applyChanges([], bad.map((b) => b.fileId)); };
    if (!pv.exists && !good.length) {
      if (bad.length) { window.alert(`${id ? "Usulan dari Claude tidak bisa diterapkan:" : "Suggestions from Claude can't be applied:"}\n${reasons(bad)}`); await dismiss(); return; }
      return id ? "Belum ada data vault ini di Drive. Gunakan Push untuk mengunggah." : "This vault isn't on Drive yet. Use Push to upload it.";
    }
    const note = pv.changesError ? `\n${id ? "Usulan Claude tidak diperiksa" : "Claude suggestions not checked"}: ${pv.changesError}\n` : !pv.canReadChanges ? `\n${id ? "(Izin baca Drive belum diberikan, jadi usulan dari Claude tidak diperiksa. Putuskan lalu Hubungkan lagi.)" : "(Drive read permission not granted, so Claude suggestions were not checked. Disconnect and connect again.)"}\n` : "";
    if (!dataChanged && !good.length) {
      window.alert(`${id ? "Tidak ada perubahan data di Drive. Data di perangkat ini sudah sama." : "No data changes in Drive. This device is already up to date."}${bad.length ? `\n\n${id ? "Usulan Claude yang ditolak (diabaikan):" : "Rejected Claude suggestions (dismissed):"}\n${reasons(bad)}` : ""}${note}`);
      await dismiss();
      return;
    }
    const sec = d?.sections.length ? `\n${id ? "Bagian lain yang berbeda" : "Other sections that differ"}: ${d.sections.join(", ")}\n` : "";
    const claude = pv.changes.flatMap((c) => c.items.filter((i) => !i.error).map((i) => i.text));
    const rejected = pv.changes.flatMap((c) => (c.error ? [`${c.name}: ${c.error}`] : c.items.filter((i) => i.error).map((i) => `${i.text} — ${i.error}`)));
    const text = `${dataChanged ? (id ? "Terdapat perubahan data di Drive:" : "There are data changes in Drive:") : (id ? "Terdapat usulan perubahan dari Claude:" : "There are suggested changes from Claude:")}\n`
      + (dataChanged ? `${part(id ? "Transaksi baru" : "New transactions", d?.added ?? [])}${part(id ? "Transaksi berubah" : "Changed transactions", d?.modified ?? [])}${part(id ? "Transaksi tidak ada di Drive (akan hilang dari perangkat ini)" : "Transactions not in Drive (will be removed here)", d?.removed ?? [])}${sec}` : "")
      + part(id ? "Usulan dari Claude" : "Suggestions from Claude", claude)
      + (rejected.length ? part(id ? "Usulan Claude ditolak (tidak sah, tidak diterapkan)" : "Claude suggestions rejected (invalid, not applied)", rejected) : "")
      + note
      + `\n${id ? "Data di perangkat ini akan diubah (backup dibuat dulu). Yakin diterapkan?" : "This device's data will change (a backup is made first). Apply?"}`;
    if (!window.confirm(text)) return;
    let out = "";
    let problem = false;
    if (dataChanged) {
      const r = await gdriveApi.sync(undefined, "pull");
      out = r.action === "downloaded" ? (id ? "Data dari Drive sudah diambil." : "Data pulled from Drive.") : "";
    }
    if (good.length) {
      const r = await gdriveApi.applyChanges(good, bad.map((b) => b.fileId));
      problem = !!r.syncError || r.sync?.action === "conflict";
      out += `${out ? " " : ""}${id ? `${r.applied} usulan Claude diterapkan` : `${r.applied} Claude suggestions applied`}${r.syncError ? ` (${id ? "sinkron ke Drive gagal" : "sync to Drive failed"}: ${r.syncError})` : r.sync?.action === "conflict" ? (id ? " (Drive juga berubah, lakukan Pull/Push lagi)" : " (Drive also changed, Pull/Push again)") : id ? " dan dikirim ke Drive" : " and sent to Drive"}.`;
    } else await dismiss();
    void checkSync();
    setTimeout(() => window.location.reload(), problem ? 15000 : 1500);
    return `${out} ${id ? "Memuat ulang…" : "Reloading…"}`;
  };
  const doSync = (mode?: "push" | "pull") => run(async () => {
    if (mode === "push" && !window.confirm(id ? "Push: isi Drive untuk vault ini akan ditimpa dengan data di perangkat ini. Lanjut?" : "Push: this vault's data in Drive will be overwritten with this device's data. Continue?")) return;
    if (mode === "pull" || (!mode && sync?.state === "remote")) return pullFlow();
    // Push (atau Sinkronisasi yang berujung unggah): ambil dulu apa yang berbeda dengan Drive, supaya setelah terkirim bisa ditampilkan daftarnya
    const willPush = mode === "push" || (!mode && (sync?.state === "local" || sync?.state === "unlinked"));
    const pre = willPush ? await gdriveApi.pullPreview(lang, "push").catch(() => null) : null;
    const r = await gdriveApi.sync(undefined, mode);
    setConflict(r.action === "conflict");
    if (r.action === "conflict") return id ? "Data di perangkat ini dan di Drive sama-sama berubah. Pilih salah satu." : "Both this device and Drive changed. Pick one.";
    void checkSync();
    if (r.action === "downloaded") { setTimeout(() => window.location.reload(), 1200); return id ? "Data dari Drive sudah diambil. Memuat ulang…" : "Data pulled from Drive. Reloading…"; }
    if (r.action === "uploaded") {
      const d = pre?.diff;
      const any = !!d && (d.added.length > 0 || d.modified.length > 0 || d.removed.length > 0 || d.sections.length > 0);
      window.alert(
        `${id ? "Push selesai. Data sudah dikirim ke Drive." : "Push complete. Your data was sent to Drive."}\n`
        + (pre && !pre.exists ? `\n${id ? "Vault ini baru pertama kali diunggah ke Drive." : "This vault was uploaded to Drive for the first time."}\n`
          : any ? `${part(id ? "Transaksi baru dikirim" : "New transactions sent", d!.added)}${part(id ? "Transaksi diubah" : "Changed transactions", d!.modified)}${part(id ? "Transaksi dihapus dari Drive" : "Transactions removed from Drive", d!.removed)}${d!.sections.length ? `\n${id ? "Bagian lain yang diperbarui" : "Other sections updated"}: ${d!.sections.join(", ")}\n` : ""}`
          : `\n${id ? "Tidak ada perbedaan data transaksi dengan Drive sebelumnya." : "No transaction differences from what Drive already had."}\n`),
      );
      return id ? "Data terkirim ke Drive." : "Data sent to Drive.";
    }
    return id ? "Sudah sinkron." : "Already in sync.";
  });
  const syncText = !sync ? "" : {
    unlinked: id ? "Belum ada data vault ini di Drive. Sinkronkan untuk mengunggah." : "This vault isn't on Drive yet. Sync to upload it.",
    synced: id ? "Sudah sinkron dengan Drive." : "In sync with Drive.",
    local: id ? "Ada perubahan di perangkat ini yang belum dikirim ke Drive." : "This device has changes not yet sent to Drive.",
    remote: id ? `Drive punya versi lebih baru${sync.remote?.device ? ` (dari ${sync.remote.device}` : ""}${sync.remote?.at ? `${sync.remote.device ? ", " : " ("}${fmt(sync.remote.at)}` : ""}${sync.remote?.device || sync.remote?.at ? ")" : ""}.` : "Drive has a newer version.",
    conflict: id ? "Perangkat ini dan Drive sama-sama berubah (atau vault ini baru dan Drive sudah punya datanya)." : "Both this device and Drive changed (or this vault is new and Drive already has its data).",
  }[sync.state];
  const btn = "border border-fog px-3 py-1 text-sm max-md:py-2.5 hover:bg-fog/40 disabled:opacity-50";
  const field = "w-full border border-fog bg-paper px-2 py-1 text-sm";
  const last = st?.lastBackupAt ? new Date(st.lastBackupAt).toLocaleString(id ? "id-ID" : "en-US") : "";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/30" onPointerDown={(e) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" className="w-[26rem] max-w-[92vw] border border-fog bg-paper p-4 text-left shadow-lg max-md:fixed max-md:inset-0 max-md:w-full max-md:max-w-none max-md:overflow-y-auto max-md:border-0 max-md:px-5 max-md:pb-8 max-md:shadow-none">
        <div className="mb-3 flex items-center justify-between border-b border-fog pb-2 max-md:sticky max-md:top-0 max-md:z-10 max-md:-mx-5 max-md:-mt-4 max-md:mb-6 max-md:bg-paper max-md:px-5 max-md:pb-4 max-md:pt-8">
          <h2 className="type-title-md font-display max-md:text-xl">{id ? "Backup ke Google Drive" : "Back up to Google Drive"}</h2>
          <button type="button" aria-label="Close" className="text-umber hover:text-ink max-md:grid max-md:h-10 max-md:w-10 max-md:place-items-center max-md:rounded-full max-md:text-2xl max-md:hover:bg-hover" onClick={onClose}>×</button>
        </div>
        {!st ? <p className="text-sm text-umber">…</p> : st.connected ? (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2 max-md:flex-col max-md:items-stretch max-md:gap-3">
              <p className="flex min-w-0 flex-wrap items-center gap-x-2 break-all"><span aria-hidden className="inline-block h-2 w-2 rounded-full bg-emerald-500" />{id ? "Terhubung sebagai" : "Connected as"} <b>{st.email || "Google"}</b></p>
              <button type="button" className={btn} disabled={busy} onClick={() => run(async () => { await gdriveApi.disconnect(); })}>{id ? "Putuskan" : "Disconnect"}</button>
            </div>
            <div className="space-y-2 border-t border-fog pt-3">
              <p className="font-display">Backup (.zip)</p>
              <p className="text-umber">{id ? "Menyalin seluruh data vault ke satu berkas .zip di folder “Monetea/Backup” (14 terakhir disimpan). Hanya untuk cadangan; tidak mengubah data." : "Copies the whole vault into one .zip in the “Monetea/Backup” folder (last 14 kept). Backup only; it never changes your data."}{isWeb ? (id ? " Otomatis sekali sehari saat data disimpan, selama app terbuka. Login Google berlaku sekitar 1 jam." : " Runs automatically once a day while the app is open. Your Google sign-in lasts about 1 hour.") : (id ? " Otomatis sekali sehari saat data diubah." : " Runs automatically once a day when data changes.")}</p>
              <p>{last ? `${id ? "Backup terakhir" : "Last backup"}: ${last}` : id ? "Belum ada backup." : "No backup yet."}</p>
              <button type="button" className={`${btn} max-md:w-full`} disabled={busy} onClick={() => run(async () => `${id ? "Terunggah" : "Uploaded"}: ${await gdriveApi.backupNow()}`)}>{busy ? "…" : id ? "Backup sekarang" : "Back up now"}</button>
            </div>
            <div className="space-y-2 border-t border-fog pt-3">
              <p className="font-display">{id ? "Sinkronisasi" : "Sync"}</p>
              <p className="text-umber">{id ? "Menyamakan data vault dengan Drive. Di perangkat lain: buat vault baru dengan nama yang sama, hubungkan akun ini, lalu Pull." : "Keeps the vault in step with Drive. On another device: create a vault with the same name, connect this account, then Pull."}</p>
              {syncText && <p>{syncText}{sync?.lastSyncAt ? ` ${id ? "Sinkron terakhir" : "Last sync"}: ${fmt(sync.lastSyncAt)}.` : ""}</p>}
              {(conflict || sync?.state === "conflict") && <p className="text-umber">{id ? "Perangkat dan Drive sama-sama berubah. Pilih Push (pakai versi perangkat ini) atau Pull (pakai versi Drive); versi yang tidak dipilih tertimpa." : "Both changed. Choose Push (keep this device) or Pull (use Drive); the version you don't pick is overwritten."}</p>}
              <div className="flex flex-wrap gap-2 max-md:grid max-md:grid-cols-3 max-md:[&>button]:w-full">
                <button type="button" className={btn} disabled={busy || conflict || sync?.state === "conflict"} onClick={() => doSync()}>{busy ? "…" : id ? "Sinkronisasi" : "Sync"}</button>
                <button type="button" className={btn} disabled={busy} onClick={() => doSync("pull")}>Pull</button>
                <button type="button" className={btn} disabled={busy} onClick={() => doSync("push")}>Push</button>
              </div>
              <p className="text-umber">{id ? "Sinkronisasi = Push + Pull otomatis (memilih arah yang tepat). Pull = ambil data dari Drive ke perangkat ini (menimpa data lokal, backup dibuat dulu). Push = kirim data perangkat ini ke Drive (menimpa Drive)." : "Sync = automatic Push + Pull (picks the right direction). Pull = fetch Drive's data to this device (overwrites local, backup first). Push = send this device's data to Drive (overwrites Drive)."}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="text-umber">{isWeb && st.builtin
              ? (id ? "Masuk dengan akun Google Anda. Backup disimpan di Drive Anda sendiri, di folder “Monetea/Backup”." : "Sign in with your Google account. Backups are saved in your own Drive, in a “Monetea/Backup” folder.")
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
