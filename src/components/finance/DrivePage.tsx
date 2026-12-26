import { ScrollX } from "@/components/ScrollX";
import { LineIcon } from "@/components/LineIcon";
import { ask } from "@/lib/ask";
import { appear, swapRows } from "@/lib/autoLayout";
import { BusyButton, BusyRow, type StartBusy } from "../BusyButton";
import { Pop } from "../Pop";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { BackupFile, CheckStatus, CompareKey, ConnCheck, SyncStatus, VaultCompare } from "@/lib/sync";
import { driveFix, type Fix, type FixEnv } from "@/lib/drive-fix";
import { gdriveApi, isWeb, type GDriveStatus } from "@/lib/vault-api";

// Halaman (tab) "Storage & Backup": penyimpanan vault (simpan, ekspor, backup .zip, ganti vault), akun & tes koneksi, sinkronisasi (Sinkronisasi/Pull/Push), perbandingan data lokal vs Drive,
// backup + riwayat backup (unduh, pulihkan, hapus). Logika ada di server/gdrive.ts (desktop) dan src/web/gdrive.ts (web).
// Semua hasil aksi tampil di pop-up (ResultPopup) beserta alasan bila gagal.

export type StorageItem = { label: string; hint?: string; onClick: () => void; disabled?: boolean };

export function DrivePage({ lang, storage }: { lang: Lang; storage: StorageItem[] }) {
  const id = lang === "id";
  const [st, setSt] = useState<GDriveStatus | null>(null);
  const [clientId, setClientId] = useState("");
  const [editClient, setEditClient] = useState(false); // Client ID sudah tersimpan: kolomnya baru tampil bila diminta
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [conflict, setConflict] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [backups, setBackups] = useState<BackupFile[] | null>(null);
  const [backupErr, setBackupErr] = useState("");
  const [checks, setChecks] = useState<{ at: number; list: ConnCheck[] } | null>(null);
  const [testing, setTesting] = useState(false);
  const [cmp, setCmp] = useState<VaultCompare | null>(null);
  const [cmpErr, setCmpErr] = useState("");
  const [cmpBusy, setCmpBusy] = useState(false);
  const [txOpen, setTxOpen] = useState(false);
  const [claudeText, setClaudeText] = useState("");
  const claudeFile = useRef<HTMLInputElement>(null);
  const claudeRun = useRef<StartBusy>(null);
  const [fixOpen, setFixOpen] = useState<{ fix: Fix; detail: string } | null>(null);
  // langkah proses yang sedang berjalan, tampil di bawah garis loading tombolnya (lihat BusyRow)
  const [stepText, step] = useState("");
  const [done, setDone] = useState<{ title: string; kind: Result["kind"]; at: number } | null>(null);
  const asking = () => step(id ? "Menunggu konfirmasi Anda…" : "Waiting for your confirmation…");
  const closeResult = () => { const r = result; setResult(null); if (r?.reload) window.location.reload(); };
  const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

  const page = useRef<HTMLDivElement>(null);
  const shownSt = useRef<GDriveStatus | null>(null);
  /** pesan dan hasil tes di kartu Akun */
  const notes = () => [...(page.current?.querySelectorAll("[data-note]") ?? [])];
  /** Isi yang berganti saat akun tersambung atau terputus: semua kartu kecuali Penyimpanan, tanpa judul dan bagian yang tetap ada. */
  const accountParts = () => [...(page.current?.querySelectorAll(":scope > section:not(:first-child) > :not(h2, [data-stay]), :scope > section > [data-stay] > :not(h2), [data-leave]") ?? [])];
  /** Tampilkan status akun; isi lama memudar dulu, lalu isi baru muncul dan kartunya memanjang/memendek. */
  const showStatus = useCallback((next: GDriveStatus, also?: () => void) => {
    const flip = shownSt.current?.connected !== next.connected;
    shownSt.current = next;
    swapRows(flip ? accountParts() : also ? notes() : [], () => { setSt(next); also?.(); });
  }, []);
  const refresh = useCallback(() => gdriveApi.status().then((s) => showStatus(s)).catch((e: Error) => setMsg(e.message)), [showStatus]);
  useEffect(() => { void refresh(); }, [refresh]);
  const checkSync = useCallback(() => gdriveApi.syncStatus().then(setSync).catch(() => setSync(null)), []);
  const loadBackups = useCallback(() => gdriveApi.backups().then((b) => { setBackups(b); setBackupErr(""); }).catch((e: unknown) => setBackupErr(errText(e))), []);
  const loadCompare = useCallback(async () => {
    setCmpBusy(true);
    try { setCmp(await gdriveApi.compare()); setCmpErr(""); } catch (e) { setCmpErr(errText(e)); } finally { setCmpBusy(false); }
  }, []);
  useEffect(() => { if (st?.connected) { void checkSync(); void loadBackups(); void loadCompare(); } }, [st?.connected, checkSync, loadBackups, loadCompare]);
  // setelah login Google di browser (desktop), status berubah → cek ulang saat jendela app kembali difokuskan
  useEffect(() => {
    if (busy) return; // proses yang sedang berjalan menyegarkan sendiri setelah selesai
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh, busy]);
  useEffect(() => {
    if (!result && !fixOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); if (fixOpen) setFixOpen(null); else closeResult(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const swapNotes = (update: () => void) => { if (notes().length) swapRows(notes(), update); else appear(update); };
  // hasil keduanya ditampilkan setelah garis loading kembali jadi tombol
  const runTest = async () => {
    setTesting(true);
    const list = await gdriveApi.test().catch((e: unknown): ConnCheck[] => [{ id: "session", status: "fail", title: id ? "Tes koneksi" : "Connection test", detail: errText(e) }]);
    return () => { setTesting(false); swapNotes(() => setChecks({ at: Date.now(), list })); };
  };
  const run = async (fn: () => Promise<string | void>, also?: () => void) => {
    if (busy) return;
    setBusy(true);
    const [ok, text] = await fn().then((m) => [true, m ?? ""] as const, (e: unknown) => [false, errText(e)] as const);
    const next = await gdriveApi.status().catch(() => null);
    return () => {
      setBusy(false);
      const show = () => { setMsg(text); if (ok) also?.(); };
      if (next) showStatus(next, show); else swapNotes(show);
    };
  };
  // Backup / Sinkronisasi / Pull / Push: hasilnya (berhasil atau gagal, beserta alasannya) selalu tampil di pop-up.
  // fn mengembalikan undefined bila pengguna membatalkan (tidak ada pop-up).
  // Yang dikembalikan `act` dijalankan BusyRow setelah garis loading kembali jadi tombol, supaya pop-up tidak menutupi gerakannya.
  const act = async (failTitle: string, fn: () => Promise<Result | void>) => {
    if (busy) return;
    setBusy(true);
    step(id ? "Memulai…" : "Starting…");
    const r = await fn().catch((e: unknown): Result => ({ kind: "fail", title: failTitle, body: errText(e) }));
    return () => {
      setBusy(false);
      if (msg) swapNotes(() => setMsg(""));
      if (r) { setDone({ title: r.title, kind: r.kind, at: Date.now() }); setResult(r); }
      void refresh(); void checkSync(); void loadBackups(); void loadCompare();
    };
  };
  const reloadNote = id ? "\n\nTampilan akan dimuat ulang saat pesan ini ditutup." : "\n\nThe app will reload when you close this message.";
  const connect = () => run(async () => {
    if (clientId.trim() || secret.trim()) await gdriveApi.saveClient(clientId, secret);
    const url = await gdriveApi.connect();
    if (isWeb) return id ? "Berhasil masuk ke Google." : "Signed in to Google.";
    window.open(url, "_blank"); // Electron: dibuka di browser bawaan (setWindowOpenHandler)
    return id ? "Selesaikan login di browser, lalu kembali ke sini." : "Finish signing in in your browser, then come back here.";
  });
  const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString(id ? "id-ID" : "en-US", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  const part = (label: string, a: string[]) => (a.length ? `\n${label} (${a.length}):\n${a.slice(0, 5).map((x) => `  • ${x}`).join("\n")}${a.length > 5 ? `\n  … ${id ? "dan" : "+"} ${a.length - 5} ${id ? "lainnya" : "more"}` : ""}\n` : "");
  // Pull (atau Sinkronisasi saat Drive lebih baru): periksa dulu apa yang berubah di Drive (data + usulan dari Claude), tampilkan di satu popup,
  // baru terapkan setelah disetujui. Urutan terapan: data Drive → usulan Claude (backup lokal dibuat dulu di tiap langkah) → sinkron balik ke Drive.
  const pullFlow = async (): Promise<Result | void> => {
    step(id ? "Memeriksa perubahan di Drive…" : "Checking what changed in Drive…");
    const pv = await gdriveApi.pullPreview(lang);
    const d = pv.diff;
    const dataChanged = !!d && (d.added.length > 0 || d.removed.length > 0 || d.modified.length > 0 || d.sections.length > 0);
    const good = pv.changes.map((c) => ({ fileId: c.fileId, indexes: c.items.filter((i) => !i.error).map((i) => i.index) })).filter((x) => x.indexes.length > 0);
    const bad = pv.changes.filter((c) => !c.items.some((i) => !i.error)); // berkas usulan tanpa satu pun usulan sah
    const reasons = (list: typeof bad) => list.map((c) => `  • ${c.name}: ${c.error ?? c.items.filter((i) => i.error).map((i) => i.error).join("; ")}`).join("\n");
    const dismiss = async () => { if (bad.length) await gdriveApi.applyChanges([], bad.map((b) => b.fileId)); };
    if (!pv.exists && !good.length) {
      if (bad.length) { await dismiss(); return { kind: "warn", title: id ? "Usulan Claude tidak diterapkan" : "Claude suggestions not applied", body: `${id ? "Usulan dari Claude tidak bisa diterapkan:" : "Suggestions from Claude can't be applied:"}\n${reasons(bad)}` }; }
      return { kind: "warn", title: id ? "Tidak ada yang diambil" : "Nothing to pull", body: id ? "Vault ini belum ada di Google Drive (folder sinkron atau finance.json-nya tidak ditemukan), jadi tidak ada data untuk diambil.\n\nLakukan Push dari perangkat yang punya datanya dulu. Pastikan nama vault di kedua perangkat sama persis." : "This vault isn't on Google Drive yet (no sync folder or finance.json found), so there's nothing to pull.\n\nPush from the device that has the data first. Make sure the vault name is exactly the same on both devices." };
    }
    // Client bawaan versi web memang tidak meminta izin baca seluruh Drive, jadi menyambungkan ulang tidak ada gunanya: tanpa catatan.
    const note = pv.changesError ? `\n${id ? "Usulan Claude tidak diperiksa" : "Claude suggestions not checked"}: ${pv.changesError}\n` : !pv.canReadChanges && !st?.builtin ? `\n${id ? "(Izin baca Drive belum diberikan, jadi usulan dari Claude tidak diperiksa. Putuskan lalu masuk lagi.)" : "(Drive read permission not granted, so Claude suggestions were not checked. Disconnect and connect again.)"}\n` : "";
    if (!dataChanged && !good.length) {
      await dismiss();
      return { kind: "ok", title: id ? "Pull selesai" : "Pull complete", body: `${id ? "Tidak ada perubahan data di Drive. Data di perangkat ini sudah sama." : "No data changes in Drive. This device is already up to date."}${bad.length ? `\n\n${id ? "Usulan Claude yang ditolak (diabaikan):" : "Rejected Claude suggestions (dismissed):"}\n${reasons(bad)}` : ""}${note}` };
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
    asking();
    if (!(await ask({ title: id ? "Terapkan Pull?" : "Apply Pull?", body: text, yes: id ? "Terapkan" : "Apply" }))) return;
    let out = "";
    let problem = false;
    if (dataChanged) {
      step(id ? "Mengambil data dari Drive (backup lokal dibuat dulu)…" : "Fetching data from Drive (local backup first)…");
      const r = await gdriveApi.sync(undefined, "pull");
      out = r.action === "downloaded" ? `${id ? "Data dari Drive sudah diambil ke perangkat ini. Data lama di perangkat ini sudah dibackup dulu ke folder “Monetea/Backup”." : "Data pulled from Drive to this device. The old local data was backed up to “Monetea/Backup” first."}\n${dataChanged ? `${part(id ? "Transaksi baru" : "New transactions", d?.added ?? [])}${part(id ? "Transaksi berubah" : "Changed transactions", d?.modified ?? [])}${part(id ? "Transaksi dihapus" : "Transactions removed", d?.removed ?? [])}` : ""}` : "";
    }
    if (good.length) {
      step(id ? "Menerapkan usulan Claude…" : "Applying Claude suggestions…");
      const r = await gdriveApi.applyChanges(good, bad.map((b) => b.fileId));
      problem = !!r.syncError || r.sync?.action === "conflict";
      out += `${out ? "\n" : ""}${id ? `${r.applied} usulan Claude diterapkan` : `${r.applied} Claude suggestions applied`}${r.syncError ? `, ${id ? "tetapi mengirimnya ke Drive GAGAL. Perubahan sudah tersimpan di perangkat ini; lakukan Push nanti.\n\nPenyebab" : "but sending them to Drive FAILED. The changes are saved on this device; Push later.\n\nCause"}: ${r.syncError}` : r.sync?.action === "conflict" ? (id ? ", tetapi Drive juga berubah di saat yang sama. Lakukan Pull atau Push lagi untuk memilih versi." : ", but Drive also changed meanwhile. Pull or Push again to pick a version.") : id ? " dan dikirim ke Drive." : " and sent to Drive."}`;
    } else await dismiss();
    return { kind: problem ? "warn" : "ok", title: problem ? (id ? "Pull selesai, tapi ada masalah" : "Pull done, with a problem") : (id ? "Pull berhasil" : "Pull complete"), body: `${out.trim()}${reloadNote}`, reload: true };
  };
  const doSync = async (mode?: "push" | "pull") => {
    if (mode === "push" && !(await ask({ title: id ? "Push ke Google Drive?" : "Push to Google Drive?", body: id ? "Isi Drive untuk vault ini akan ditimpa dengan data di perangkat ini." : "This vault's data in Drive will be overwritten with this device's data.", yes: "Push" }))) return;
    return act(
    mode === "push" ? (id ? "Push gagal" : "Push failed") : mode === "pull" ? (id ? "Pull gagal" : "Pull failed") : id ? "Sinkronisasi gagal" : "Sync failed",
    async (): Promise<Result | void> => {
    if (mode === "pull" || (!mode && sync?.state === "remote")) return pullFlow();
    // Push (atau Sinkronisasi yang berujung unggah): ambil dulu apa yang berbeda dengan Drive, supaya setelah terkirim bisa ditampilkan daftarnya
    const willPush = mode === "push" || (!mode && (sync?.state === "local" || sync?.state === "unlinked"));
    step(id ? "Membandingkan data dengan Drive…" : "Comparing data with Drive…");
    const pre = willPush ? await gdriveApi.pullPreview(lang, "push").catch(() => null) : null;
    step(willPush ? (id ? "Mengirim data ke Drive…" : "Sending data to Drive…") : (id ? "Menyinkronkan dengan Drive…" : "Syncing with Drive…"));
    const r = await gdriveApi.sync(undefined, mode);
    setConflict(r.action === "conflict");
    if (r.action === "conflict") return { kind: "warn", title: id ? "Perlu pilihan Anda" : "Your choice is needed", body: id ? "Belum ada yang diubah. Data di perangkat ini dan di Drive sama-sama berubah sejak sinkron terakhir, jadi aplikasi tidak bisa memilih sendiri.\n\nPilih Push untuk memakai versi perangkat ini (Drive ditimpa), atau Pull untuk memakai versi Drive (perangkat ini ditimpa, backup dibuat dulu)." : "Nothing was changed. Both this device and Drive changed since the last sync, so the app can't choose for you.\n\nPick Push to keep this device's version (overwrites Drive) or Pull to use Drive's version (overwrites this device, backup first)." };
    if (r.action === "downloaded") return { kind: "ok", title: id ? "Sinkronisasi berhasil" : "Sync complete", body: `${id ? "Drive punya versi lebih baru, jadi datanya diambil ke perangkat ini." : "Drive had a newer version, so it was pulled to this device."}${reloadNote}`, reload: true };
    if (r.action === "uploaded") {
      const d = pre?.diff;
      const any = !!d && (d.added.length > 0 || d.modified.length > 0 || d.removed.length > 0 || d.sections.length > 0);
      return {
        kind: "ok",
        title: mode === "push" ? (id ? "Push berhasil" : "Push complete") : id ? "Sinkronisasi berhasil" : "Sync complete",
        body: `${id ? "Data di perangkat ini sudah dikirim ke Google Drive." : "This device's data was sent to Google Drive."}\n`
        + (pre && !pre.exists ? `\n${id ? "Vault ini baru pertama kali diunggah ke Drive." : "This vault was uploaded to Drive for the first time."}\n`
          : any ? `${part(id ? "Transaksi baru dikirim" : "New transactions sent", d!.added)}${part(id ? "Transaksi diubah" : "Changed transactions", d!.modified)}${part(id ? "Transaksi dihapus dari Drive" : "Transactions removed from Drive", d!.removed)}${d!.sections.length ? `\n${id ? "Bagian lain yang diperbarui" : "Other sections updated"}: ${d!.sections.join(", ")}\n` : ""}`
          : `\n${id ? "Tidak ada perbedaan data transaksi dengan Drive sebelumnya." : "No transaction differences from what Drive already had."}\n`),
      };
    }
    return { kind: "ok", title: id ? "Sudah sinkron" : "Already in sync", body: id ? "Data di perangkat ini dan di Google Drive sudah sama. Tidak ada yang perlu dikirim atau diambil." : "This device and Google Drive already match. Nothing to send or fetch." };
  });
  };
  // Usulan Claude di versi web: ditempel atau dipilih sendiri, karena client bawaan tidak bisa mencari berkasnya di Drive
  const checkClaude = (text: string) => act(id ? "Usulan gagal" : "Suggestions failed", async (): Promise<Result | void> => {
    step(id ? "Memeriksa usulan…" : "Checking the suggestions…");
    const c = await gdriveApi.previewText(text, lang);
    const good = c.items.filter((i) => !i.error);
    const lines = (a: string[]) => a.map((x) => `• ${x}`).join("\n");
    const bad = c.items.filter((i) => i.error).map((i) => `${i.text}: ${i.error}`);
    const badText = bad.length ? `\n\n${id ? `Tidak bisa diterapkan (${bad.length})` : `Can't be applied (${bad.length})`}:\n${lines(bad)}` : "";
    if (!good.length) return { kind: "warn", title: id ? "Tidak ada yang diterapkan" : "Nothing applied", body: badText.trim() };
    asking();
    if (!(await ask({ title: id ? `Terapkan ${good.length} usulan?` : `Apply ${good.length} suggestion${good.length > 1 ? "s" : ""}?`, body: `${c.note ? `${c.note}\n\n` : ""}${lines(good.map((i) => i.text))}${badText}\n\n${id ? "Data sekarang dibackup dulu ke Drive." : "Current data is backed up to Drive first."}`, yes: id ? "Terapkan" : "Apply" }))) return;
    step(id ? "Membackup data, lalu menerapkan usulan…" : "Backing up, then applying…");
    const r = await gdriveApi.applyText(text, good.map((i) => i.index));
    setClaudeText("");
    const problem = !!r.syncError || r.sync?.action === "conflict";
    return {
      kind: problem ? "warn" : "ok", reload: true,
      title: problem ? (id ? "Diterapkan, belum terkirim" : "Applied, not sent yet") : id ? "Usulan diterapkan" : "Suggestions applied",
      body: `${id ? `${r.applied} usulan Claude diterapkan di perangkat ini` : `${r.applied} Claude suggestion${r.applied > 1 ? "s" : ""} applied on this device`}${problem ? (id ? ", tetapi belum terkirim ke Drive. Lakukan Push nanti." : ", but not sent to Drive yet. Push later.") : id ? " dan dikirim ke Drive." : " and sent to Drive."}${r.syncError ? `\n\n${id ? "Penyebab" : "Cause"}: ${r.syncError}` : ""}${reloadNote}`,
    };
  });
  const syncText = !sync ? "" : {
    unlinked: id ? "Belum ada data vault ini di Drive. Sinkronkan untuk mengunggah." : "This vault isn't on Drive yet. Sync to upload it.",
    synced: id ? "Sudah sinkron dengan Drive." : "In sync with Drive.",
    local: id ? "Ada perubahan di perangkat ini yang belum dikirim ke Drive." : "This device has changes not yet sent to Drive.",
    remote: id ? `Drive punya versi lebih baru${sync.remote?.device ? ` (dari ${sync.remote.device}` : ""}${sync.remote?.at ? `${sync.remote.device ? ", " : " ("}${fmt(sync.remote.at)}` : ""}${sync.remote?.device || sync.remote?.at ? ")" : ""}.` : "Drive has a newer version.",
    conflict: id ? "Perangkat ini dan Drive sama-sama berubah (atau vault ini baru dan Drive sudah punya datanya)." : "Both this device and Drive changed (or this vault is new and Drive already has its data).",
  }[sync.state];
  const field = "rounded-lg w-full border border-fog bg-paper px-2 py-1 text-sm";
  const last = fmt(st?.lastBackupAt);

  const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const downloadB = (b: BackupFile) => act(id ? "Unduh backup gagal" : "Download failed", async () => {
    step(id ? "Mengunduh berkas backup…" : "Downloading the backup file…");
    const name = await gdriveApi.downloadBackup(b.id);
    return { kind: "ok", title: id ? "Backup diunduh" : "Backup downloaded", body: id ? `${name} sudah diunduh ke komputer ini (biasanya ke folder Unduhan).` : `${name} was downloaded to this computer (usually your Downloads folder).` };
  });
  const restoreB = (b: BackupFile) => act(id ? "Pemulihan gagal" : "Restore failed", async () => {
    asking();
    if (!(await ask({ title: id ? "Pulihkan dari backup ini?" : "Restore this backup?", yes: id ? "Pulihkan" : "Restore", body: id ? `Backup ${fmt(b.createdTime)}${b.device ? ` · ${b.device}` : ""}\n\nSemua data vault di perangkat ini akan diganti dengan isi backup itu. Data sekarang dibackup dulu ke Drive, jadi masih bisa dikembalikan.` : `Backup ${fmt(b.createdTime)}${b.device ? ` · ${b.device}` : ""}\n\nAll vault data on this device will be replaced. Current data is backed up to Drive first, so it can be brought back.` }))) return;
    step(id ? "Membackup data sekarang, lalu memulihkan…" : "Backing up current data, then restoring…");
    const r = await gdriveApi.restoreBackup(b.id);
    return { kind: "ok", title: id ? "Pemulihan berhasil" : "Restore complete", body: `${id ? `Data vault sudah dipulihkan dari ${r.name}.\n\nData sebelum pemulihan tersimpan sebagai ${r.safety}. Data di Drive (folder sinkron) belum berubah; lakukan Push bila ingin Drive ikut memakai data ini.` : `The vault was restored from ${r.name}.\n\nThe data from before the restore was saved as ${r.safety}. Drive's sync folder is unchanged; Push if Drive should use this data too.`}${reloadNote}`, reload: true };
  });
  const deleteB = (b: BackupFile) => act(id ? "Hapus backup gagal" : "Delete failed", async () => {
    asking();
    if (!(await ask({ title: id ? "Hapus backup ini?" : "Delete this backup?", body: `${fmt(b.createdTime)}${b.device ? ` · ${b.device}` : ""}\n${b.name}\n\n${id ? "Berkasnya dipindahkan ke Sampah Google Drive." : "The file moves to Google Drive's Trash."}`, yes: id ? "Hapus" : "Delete", danger: true }))) return;
    step(id ? "Menghapus backup dari Drive…" : "Deleting the backup from Drive…");
    const name = await gdriveApi.deleteBackup(b.id);
    return { kind: "ok", title: id ? "Backup dihapus" : "Backup deleted", body: id ? `${name} sudah dihapus dari folder Monetea/Backup (masuk ke Sampah Google Drive).` : `${name} was removed from Monetea/Backup (moved to Google Drive's Trash).` };
  });

  const CMP_LABEL: Record<CompareKey, string> = id
    ? { transactions: "Transaksi", balances: "Posisi & saldo", budget: "Anggaran", dues: "Tagihan", goals: "Tujuan", other: "Lainnya (kamus ejaan, dll.)", settings: "Pengaturan vault", invoices: "Berkas invoice" }
    : { transactions: "Transactions", balances: "Positions & balances", budget: "Budget", dues: "Bills", goals: "Goals", other: "Other (spelling list, etc.)", settings: "Vault settings", invoices: "Invoice files" };
  const card = "rounded-2xl min-w-0 space-y-3 border border-fog bg-chrome p-5 max-md:p-4";
  const h2 = "font-display text-lg font-semibold";
  const note = "text-sm text-umber";
  const big = "rounded-lg border border-fog px-4 py-2 text-sm font-medium transition-colors hover:bg-hover disabled:opacity-50 max-md:w-full max-md:py-2.5";
  const primary = "rounded-lg border border-brass bg-brass px-4 py-2 text-sm font-medium text-on-brass hover:opacity-90 disabled:opacity-50 max-md:w-full max-md:py-2.5";
  const small = "-my-1 px-2 py-1 text-xs text-link hover:underline disabled:opacity-50";
  const mBtn = "px-2 py-2 text-sm leading-5 font-semibold text-link hover:underline disabled:opacity-50";
  const list = (a: string[]) => (a.length ? <ul className="ml-4 list-disc space-y-0.5 break-words text-xs">{a.slice(0, 50).map((x, i) => <li key={i}>{x}</li>)}{a.length > 50 && <li>… {id ? "dan" : "+"} {a.length - 50} {id ? "lainnya" : "more"}</li>}</ul> : null);
  const th = "px-3 font-normal max-md:px-2";
  const td = "px-3 py-2 max-md:px-2";
  const connected = !!st?.connected;
  /** Isi kolom Status untuk bagian yang berbeda: jumlahnya bila diketahui (transaksi, invoice). */
  const gap = (c: VaultCompare, key: CompareKey) => {
    if (!c.exists) return id ? "Belum di Drive" : "Not on Drive";
    const [here, there, changed] = key === "transactions" ? [c.diff.removed.length, c.diff.added.length, c.diff.modified.length] : key === "invoices" ? [c.invoices.onlyLocal.length, c.invoices.onlyRemote.length, 0] : [0, 0, 0];
    return [here && `${here} ${id ? "belum di Drive" : "not on Drive"}`, there && `${there} ${id ? "hanya di Drive" : "only on Drive"}`, changed && `${changed} ${id ? "berbeda isi" : "changed"}`].filter(Boolean).join(", ") || (id ? "Beda" : "Differs");
  };
  const env: FixEnv = { web: isWeb, builtin: !!st?.builtin };
  /** Tombol "Cara memperbaiki" di bawah pesan galat/peringatan; tidak tampil bila galatnya tidak dikenali. */
  const fixBtn = (text: string) => {
    const fix = driveFix(text, env);
    return fix ? <button type="button" className="rounded-lg mt-1 border border-fog bg-paper px-2.5 py-1 text-xs font-semibold text-link hover:bg-hover" onClick={() => setFixOpen({ fix, detail: text })}>{id ? "Cara memperbaiki →" : "How to fix →"}</button> : null;
  };
  const errBox = (text: string) => <div><p className="whitespace-pre-line break-words text-sm text-red-800">{text}</p>{fixBtn(text)}</div>;

  return (
    <div className="pb-16">
      <div className="mt-6 mb-6 border-b border-fog pb-4">
        <h1 className="font-display text-3xl font-semibold">{id ? "Penyimpanan & Pencadangan" : "Storage & Backup"}</h1>
        <p className={note}>{id ? "Simpan, ekspor, dan backup vault ini, serta sinkronkan lewat Google Drive Anda." : "Save, export, and back up this vault, and sync it through your Google Drive."}</p>
      </div>
      <div ref={page} className="flex flex-col gap-6">
        <section className={card}>
          <h2 className={h2}>{id ? "Penyimpanan" : "Storage"}</h2>
          <div>
            {storage.map((it) => (
              <button key={it.label} type="button" onClick={it.onClick} disabled={it.disabled} className="flex w-full items-center gap-3 border-b border-fog py-3.5 text-left text-sm font-medium last:border-b-0 enabled:hover:text-link disabled:opacity-40">
                <span className="min-w-0 flex-1">{it.label}</span>
                {it.hint && <span className={`text-xs font-normal text-umber ${/^Ctrl/.test(it.hint) ? "max-md:hidden" : ""}`}>{it.hint}</span>}
                <span aria-hidden className="text-umber"><LineIcon name="right" /></span>
              </button>
            ))}
          </div>
        </section>

        {/* 1. Akun & koneksi */}
        <section className={card}>
          <h2 className={h2}>{id ? "Akun Google Drive" : "Google Drive account"}</h2>
          {!st ? <p className={note}>…</p> : connected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
                <div className="flex min-w-0 items-center gap-3">
                  {st.photo ? <img src={st.photo} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-full" /> : <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full bg-olive" />}
                  <div className="min-w-0">
                    {st.name && <p className="truncate text-sm font-medium">{st.name}</p>}
                    <p className="break-all text-sm text-umber">{id ? "Terhubung sebagai" : "Connected as"} {st.email || "Google"}</p>
                  </div>
                </div>
                <BusyRow className="flex flex-wrap gap-2" outer="max-md:w-full">
                  <BusyButton className={big} disabled={testing || busy} onRun={runTest}>{id ? "Tes koneksi" : "Test connection"}</BusyButton>
                  <BusyButton className={big} disabled={busy} onRun={() => run(async () => { await gdriveApi.disconnect(); }, () => { setChecks(null); setCmp(null); setBackups(null); })}>{id ? "Putuskan" : "Disconnect"}</BusyButton>
                </BusyRow>
              </div>
              <p className={note}>
                {id ? "Putuskan hanya berlaku di perangkat ini. Untuk mencabut izin Monetea di semua perangkat, buka " : "Disconnect only affects this device. To remove Monetea's access on every device, open "}
                <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer" className="text-link underline">{id ? "koneksi akun Google" : "Google account connections"} <LineIcon name="external" /></a>
              </p>
              {checks && (
                <ul key={checks.at} data-note className="space-y-2">
                  {checks.list.map((c) => (
                    <li key={c.id} className="flex gap-2 text-sm">
                      <StatusDot status={c.status} />
                      <div className="min-w-0"><p className="font-medium">{c.title}</p><p className="whitespace-pre-line break-words text-umber">{c.detail}</p>{(c.status === "fail" || c.status === "warn") && fixBtn(c.detail)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <p className={note}>{st.hasClient && !editClient
                ? (id ? "Masuk dengan akun Google Anda. Backup disimpan di Drive Anda sendiri, di folder “Monetea”." : "Sign in with your Google account. Backups are saved in your own Drive, in a “Monetea” folder.")
                : isWeb
                ? (id ? "Tempel OAuth Client ID (tipe Web application) dari Google Cloud Console, lalu masuk dengan Google." : "Paste the OAuth Client ID (Web application type) from Google Cloud Console, then sign in with Google.")
                : (id ? "Tempel OAuth Client ID & secret (tipe Desktop app) dari Google Cloud Console, lalu masuk dengan Google." : "Paste the OAuth Client ID & secret (Desktop app type) from Google Cloud Console, then sign in with Google.")}</p>
              {st.hasClient && editClient && <p className={note}>{id ? "Client tersimpan. Kosongkan kolom untuk memakainya lagi." : "Client saved. Leave the fields empty to reuse it."}</p>}
              {isWeb && st.hasClient && st.email && <p className={note}>{id ? `Sesi Google untuk ${st.email} sudah berakhir.` : `Your Google session for ${st.email} has ended.`}</p>}
              {(!st.hasClient || editClient) && <input className={field} placeholder="Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" spellCheck={false} />}
              {!isWeb && (!st.hasClient || editClient) && <input className={field} type="password" placeholder="Client secret" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" />}
              <BusyButton className={primary} disabled={busy || (!st.hasClient && (!clientId.trim() || (!isWeb && !secret.trim())))} onRun={connect}>{id ? "Masuk dengan Google" : "Sign in with Google"}</BusyButton>
              {st.hasClient && !st.builtin && !editClient && <p className={note}><button type="button" onClick={() => setEditClient(true)} className="text-link underline">{id ? "Ganti Client ID" : "Change Client ID"}</button></p>}
            </>
          )}
          {st && !connected && <p className={note}>{id ? "Sinkronisasi, perbandingan, dan riwayat backup di bawah aktif setelah akun terhubung." : "Sync, comparison, and backup history below work once your account is connected."}</p>}
          {msg && <p key={msg} data-note className="text-sm text-umber" role="status">{msg}</p>}
        </section>

        {/* 2. Sinkronisasi */}
        <section className={card}>
          <h2 className={h2}>{id ? "Sinkronisasi" : "Sync"}</h2>
          {!connected ? <p className={note}>{id ? "Menyamakan data vault ini di semua perangkat lewat Drive." : "Keeps this vault the same on all your devices through Drive."}</p> : (
            <div className="@container">
              <div className="grid gap-x-10 gap-y-4 @2xl:grid-cols-2">
                <div className="space-y-4">
                  <div className="space-y-1">
                    {syncText && <p className="text-sm">{syncText}</p>}
                    {sync?.lastSyncAt && <p className={note}>{id ? "Sinkron terakhir" : "Last sync"} {fmt(sync.lastSyncAt)}</p>}
                    {(conflict || sync?.state === "conflict") && <p className={note}>{id ? "Perangkat dan Drive sama-sama berubah. Pilih Push (pakai versi perangkat ini) atau Pull (pakai versi Drive); versi yang tidak dipilih tertimpa." : "Both changed. Choose Push (keep this device) or Pull (use Drive); the version you don't pick is overwritten."}</p>}
                  </div>
                  <BusyRow className="flex flex-wrap gap-2" step={stepText}>
                    <BusyButton className={primary} disabled={busy || conflict || sync?.state === "conflict"} onRun={() => doSync()}>{id ? "Sinkronisasi" : "Sync"}</BusyButton>
                    <BusyButton className={big} disabled={busy} onRun={() => doSync("pull")}>Pull</BusyButton>
                    <BusyButton className={big} disabled={busy} onRun={() => doSync("push")}>Push</BusyButton>
                  </BusyRow>
                </div>
                <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 text-sm text-umber">
                  <dt className="font-medium text-ink">{id ? "Sinkronisasi" : "Sync"}</dt><dd>{id ? "Memilih arah yang tepat secara otomatis" : "Picks the right direction automatically"}</dd>
                  <dt className="font-medium text-ink">Pull</dt><dd>{id ? "Drive ke perangkat ini; data lokal ditimpa, backup dibuat dulu" : "Drive to this device; local data is overwritten, backup first"}</dd>
                  <dt className="font-medium text-ink">Push</dt><dd>{id ? "Perangkat ini ke Drive; data di Drive ditimpa" : "This device to Drive; Drive's data is overwritten"}</dd>
                </dl>
              </div>
              <div role="status">
                {done && <p className="mt-4 border-t border-fog pt-4 text-sm text-umber">{id ? "Terakhir" : "Last"}: <span className={done.kind === "fail" ? "text-red-800" : done.kind === "warn" ? "text-link" : "text-olive"}>{done.title}</span> · {fmt(new Date(done.at).toISOString())}</p>}
              </div>
            </div>
          )}
        </section>

        {/* 2b. Usulan Claude (web) */}
        {/* tempatnya selalu ada (setinggi 1px saat kosong), supaya kartu lain tetap digerakkan satu per satu (lib/autoLayout.ts) */}
        <div className="-mt-6 flow-root shrink-0 empty:-mt-[25px] empty:h-px">{isWeb && connected && (
          <section data-leave className={`${card} mt-6`}>
            <h2 className={h2}>{id ? "Usulan dari Claude" : "Suggestions from Claude"}</h2>
            <p className={note}>{id ? "Minta Claude menampilkan usulannya sebagai JSON di chat, salin, lalu tempel di sini. Bisa juga memilih berkas monetea-perubahan-….json. Anda melihat daftarnya dulu sebelum ada yang diubah." : "Ask Claude to show its suggestions as JSON in the chat, copy, then paste here. You can also choose the monetea-perubahan-….json file. You see the list before anything changes."}</p>
            <textarea aria-label={id ? "Teks usulan" : "Suggestion text"} rows={4} spellCheck={false} autoCapitalize="off" autoCorrect="off" className="rounded-lg block w-full border border-fog bg-paper px-3 py-2 font-mono text-sm max-md:text-base" placeholder='{ "app": "monetea", … }' value={claudeText} onChange={(e) => setClaudeText(e.target.value)} />
            <input ref={claudeFile} type="file" accept=".json,.txt,application/json,text/plain" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void f.text().then((x) => { setClaudeText(x); return claudeRun.current?.(id ? "Periksa usulan" : "Check suggestions", () => checkClaude(x)); }); }} />
            <BusyRow className="flex flex-wrap gap-2" step={stepText} run={claudeRun}>
              <BusyButton className={big} disabled={busy || !claudeText.trim()} onRun={() => checkClaude(claudeText)}>{id ? "Periksa usulan" : "Check suggestions"}</BusyButton>
              <button type="button" className={big} disabled={busy} onClick={() => claudeFile.current?.click()}>{id ? "Pilih berkas" : "Choose file"}</button>
            </BusyRow>
          </section>
        )}</div>

        {/* 3. Perbandingan */}
        <section className={card}>
          <div data-stay className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={h2}>{id ? "Perbandingan Drive vs perangkat ini" : "Drive vs this device"}</h2>
            {connected && <BusyButton className={big} disabled={cmpBusy} onRun={loadCompare}>{id ? "Bandingkan ulang" : "Compare again"}</BusyButton>}
          </div>
          {!connected ? <p className={note}>{id ? "Menunjukkan bagian data yang berbeda antara Drive dan perangkat ini." : "Shows which parts of the data differ between Drive and this device."}</p> : cmpErr ? errBox(cmpErr) : !cmp ? <p className={note}>{id ? "Membandingkan…" : "Comparing…"}</p> : (
            <>
              <p className="text-sm">
                {!cmp.exists ? (id ? "Vault ini belum ada di Drive. Push untuk mengunggahnya." : "This vault isn't on Drive yet. Push to upload it.")
                  : cmp.same ? (id ? "Data di perangkat ini sama persis dengan data di Drive." : "This device's data exactly matches Drive.")
                  : ((n) => (id ? `${n} bagian berbeda.` : `${n} part${n > 1 ? "s" : ""} differ${n > 1 ? "" : "s"}.`))(cmp.sections.filter((s) => !s.same).length)}
                {cmp.remote?.at && <span className="text-umber"> {id ? "Drive diperbarui" : "Drive updated"} {fmt(cmp.remote.at)}{cmp.remote.device ? ` ${id ? "dari" : "from"} ${cmp.remote.device}` : ""}.</span>}
              </p>
              <ScrollX>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-umber"><th className={th}>{id ? "Bagian" : "Part"}</th><th className={`${th} text-right`}>{id ? "Perangkat ini" : "This device"}</th><th className={`${th} text-right`}>Drive</th><th className={th}>Status</th></tr></thead>
                  <tbody>
                    {/* yang berbeda di atas; yang sama diredupkan dan diberi tanda cocok */}
                    {[...cmp.sections].sort((a, b) => Number(a.same) - Number(b.same)).map((s) => {
                      const open = s.key === "transactions" && !s.same && cmp.exists;
                      return (
                        <tr key={s.key} className={`align-top ${s.same ? "text-umber" : ""}`}>
                          <td className={td}>{CMP_LABEL[s.key]}{open && <button type="button" aria-expanded={txOpen} className={`${small} max-md:-ml-2 max-md:mt-0 max-md:block`} onClick={() => setTxOpen((v) => !v)}>{txOpen ? (id ? "sembunyikan" : "hide") : id ? "rincian" : "details"}</button>}</td>
                          <td className={`${td} text-right tabular-nums`}>{s.local ?? "—"}</td>
                          <td className={`${td} text-right tabular-nums`}>{s.remote ?? "—"}</td>
                          <td className={`${td} max-md:min-w-24`}>{s.same ? <><span className="text-olive"><LineIcon name="check" /></span> {id ? "Sama" : "Same"}</> : <span className="font-medium text-link">{gap(cmp, s.key)}</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollX>
              {txOpen && cmp.exists && (
                <div className="space-y-2 border-l-2 border-fog pl-3 text-sm">
                  {cmp.diff.added.length > 0 && <div><p className="font-semibold">{id ? `Hanya di Drive (${cmp.diff.added.length})` : `Only in Drive (${cmp.diff.added.length})`}</p>{list(cmp.diff.added)}</div>}
                  {cmp.diff.modified.length > 0 && <div><p className="font-semibold">{id ? `Berbeda isinya (${cmp.diff.modified.length}), versi Drive` : `Different (${cmp.diff.modified.length}), Drive's version`}</p>{list(cmp.diff.modified)}</div>}
                  {cmp.diff.removed.length > 0 && <div><p className="font-semibold">{id ? `Hanya di perangkat ini (${cmp.diff.removed.length})` : `Only on this device (${cmp.diff.removed.length})`}</p>{list(cmp.diff.removed)}</div>}
                </div>
              )}
              {cmp.exists && (cmp.invoices.onlyLocal.length > 0 || cmp.invoices.onlyRemote.length > 0) && (
                <div className="space-y-1 text-sm">
                  {cmp.invoices.onlyLocal.length > 0 && <div><p className="font-semibold">{id ? "Invoice yang belum ada di Drive" : "Invoices not on Drive yet"}</p>{list(cmp.invoices.onlyLocal)}</div>}
                  {cmp.invoices.onlyRemote.length > 0 && <div><p className="font-semibold">{id ? "Invoice yang hanya ada di Drive" : "Invoices only on Drive"}</p>{list(cmp.invoices.onlyRemote)}</div>}
                </div>
              )}
            </>
          )}
        </section>

        {/* 4. Backup + riwayat */}
        <section className={card}>
          <h2 className={h2}>Backup</h2>
          <p data-stay className={note}>{id ? "Menyalin seluruh data vault ke satu berkas .zip di folder “Monetea/Backup” (14 terakhir per vault disimpan). Hanya cadangan; tidak mengubah data." : "Copies the whole vault into one .zip in the “Monetea/Backup” folder (last 14 per vault kept). Backup only; it never changes your data."}{isWeb ? (id ? " Otomatis sekali sehari saat data disimpan, selama app terbuka." : " Runs automatically once a day while the app is open.") : (id ? " Otomatis sekali sehari saat data diubah." : " Runs automatically once a day when data changes.")}</p>
          {connected && (
            <>
              <BusyRow className="flex flex-wrap items-center gap-3" step={stepText}>
                <BusyButton className={big} disabled={busy} onRun={() => act(id ? "Backup gagal" : "Backup failed", async () => { step(id ? "Mengemas data dan mengunggah ke Monetea/Backup…" : "Packing data and uploading to Monetea/Backup…"); const name = await gdriveApi.backupNow(); return { kind: "ok", title: id ? "Backup berhasil" : "Backup complete", body: id ? `Berkas ${name} tersimpan di folder “Monetea/Backup” di Google Drive Anda.\n\n14 backup terbaru vault ini disimpan; yang lebih lama dihapus otomatis.` : `${name} was saved to the “Monetea/Backup” folder in your Google Drive.\n\nThe 14 newest backups of this vault are kept; older ones are removed automatically.` }; })}>{id ? "Backup sekarang" : "Back up now"}</BusyButton>
                <span className={note}>{last ? `${id ? "Backup terakhir" : "Last backup"} ${last}` : id ? "Belum ada backup" : "No backup yet"}</span>
              </BusyRow>
              <h3 className="pt-3 font-display text-base font-semibold">{id ? "Riwayat backup" : "Backup history"}</h3>
              {backupErr ? errBox(backupErr) : !backups ? <p className={note}>…</p> : !backups.length ? <p className={note}>{id ? "Belum ada backup untuk vault ini di Drive." : "No backups of this vault on Drive yet."}</p> : (
                <>
                {/* HP: satu baris ringkas per backup (waktu + ukuran, lalu perangkat + 3 tombol teks) — tabel terlalu lebar untuk layar ~390px */}
                <ul className="divide-y divide-fog border-y border-fog md:hidden">
                  {backups.map((b) => (
                    <li key={b.id} className="pt-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-semibold">{fmt(b.createdTime)}</span>
                        <span className="shrink-0 text-xs tabular-nums text-umber">{fmtSize(b.size)}</span>
                      </div>
                      <div className="-mr-2 flex items-center">
                        <span className="min-w-0 flex-1 truncate text-xs text-umber" title={b.name}>{b.device || b.name}</span>
                        <BusyRow className="flex" outer="shrink-0">
                        <BusyButton className={mBtn} disabled={busy} onRun={() => downloadB(b)}>{id ? "Unduh" : "Download"}</BusyButton>
                        <BusyButton className={mBtn} disabled={busy} onRun={() => restoreB(b)}>{id ? "Pulihkan" : "Restore"}</BusyButton>
                        <BusyButton className={`${mBtn} text-red-800`} disabled={busy} onRun={() => deleteB(b)}>{id ? "Hapus" : "Delete"}</BusyButton>
                        </BusyRow>
                      </div>
                    </li>
                  ))}
                </ul>
                <ScrollX className="max-md:hidden">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-umber"><th className={th}>{id ? "Waktu" : "Time"}</th><th className={th}>{id ? "Berkas" : "File"}</th><th className={`${th} text-right`}>{id ? "Ukuran" : "Size"}</th><th className={th}>{id ? "Perangkat" : "Device"}</th><th className={`${th} text-right`}>{id ? "Aksi" : "Actions"}</th></tr></thead>
                    <tbody>
                      {backups.map((b) => (
                        <tr key={b.id}>
                          <td className={`${td} whitespace-nowrap tabular-nums`}>{fmt(b.createdTime)}</td>
                          <td className={`${td} break-all text-umber`}>{b.name}</td>
                          <td className={`${td} text-right tabular-nums whitespace-nowrap`}>{fmtSize(b.size)}</td>
                          <td className={`${td} text-umber`}>{b.device || "—"}</td>
                          <td className="whitespace-nowrap py-2 pl-3 pr-1 text-right">
                            <BusyRow className="flex justify-end">
                            <BusyButton className={small} disabled={busy} onRun={() => downloadB(b)}>{id ? "Unduh" : "Download"}</BusyButton>
                            <BusyButton className={small} disabled={busy} onRun={() => restoreB(b)}>{id ? "Pulihkan" : "Restore"}</BusyButton>
                            <BusyButton className={`${small} text-red-800`} disabled={busy} onRun={() => deleteB(b)}>{id ? "Hapus" : "Delete"}</BusyButton>
                            </BusyRow>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollX>
                </>
              )}
            </>
          )}
        </section>
      </div>
      {result && <ResultPopup lang={lang} result={result} fix={result.kind === "ok" ? null : driveFix(result.body, env)} onClose={closeResult} />}
      {fixOpen && <FixPopup lang={lang} fix={fixOpen.fix} detail={fixOpen.detail} onClose={() => setFixOpen(null)} />}
    </div>
  );
}

function StatusDot({ status }: { status: CheckStatus }) {
  const s = ({ ok: ["check", "bg-emerald-500"], warn: ["bang", "bg-amber-500"], fail: ["close", "bg-red-600"], info: ["letterI", "bg-sky-600"] } as const)[status];
  return <span aria-hidden className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${s[1]}`}><LineIcon name={s[0]} stroke={3} /></span>;
}

type Result = { kind: "ok" | "warn" | "fail"; title: string; body: string; reload?: boolean };

/** Pop-up hasil Backup / Sinkronisasi / Pull / Push. Gagal = merah dengan alasan dan cara memperbaikinya. */
function ResultPopup({ lang, result, fix, onClose }: { lang: Lang; result: Result; fix: Fix | null; onClose: () => void }) {
  const id = lang === "id";
  const [showFix, setShowFix] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => { ok.current?.focus(); }, []);
  const icon = result.kind === "ok" ? "check" : result.kind === "warn" ? "bang" : "close";
  const iconTone = result.kind === "ok" ? "bg-emerald-500" : result.kind === "warn" ? "bg-amber-500" : "bg-red-600";
  return (
    <Pop className="fixed inset-0 z-[60] grid place-items-center p-4" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="gdrive-result-title" className="max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-fog bg-paper p-5 shadow-xl text-left">
        <div className="mb-2 flex items-center gap-2">
          <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm font-bold text-white ${iconTone}`}><LineIcon name={icon} stroke={3} /></span>
          <h3 id="gdrive-result-title" className="type-title-md font-display">{result.title}</h3>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          <p className="whitespace-pre-line break-words text-sm">{result.body}</p>
          {fix && showFix && <div className="mt-3 border-t border-fog pt-3"><FixSteps fix={fix} /></div>}
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {fix && <button type="button" className="btn max-md:py-2.5" onClick={() => setShowFix((v) => !v)}>{showFix ? (id ? "Sembunyikan langkah" : "Hide steps") : id ? "Cara memperbaiki" : "How to fix"}</button>}
          <button ref={ok} type="button" className="btn max-md:py-2.5 btn-brass" onClick={onClose}>{result.reload ? (id ? "OK, muat ulang" : "OK, reload") : "OK"}</button>
        </div>
      </div>
    </Pop>
  );
}

/** Langkah perbaikan bernomor (+ tautan bila ada). */
function FixSteps({ fix }: { fix: Fix }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">{fix.title}</p>
      <ol className="ml-5 list-decimal space-y-1.5">{fix.steps.map((x, i) => <li key={i} className="break-words pl-1">{x}</li>)}</ol>
      {fix.link && <a href={fix.link.url} target="_blank" rel="noreferrer" className="inline-block text-link underline">{fix.link.label} <LineIcon name="external" /></a>}
    </div>
  );
}

/** Pop-up "Cara memperbaiki" dari tombol di bawah galat/peringatan (Tes koneksi, perbandingan, riwayat backup). */
function FixPopup({ lang, fix, detail, onClose }: { lang: Lang; fix: Fix; detail: string; onClose: () => void }) {
  const id = lang === "id";
  const ok = useRef<HTMLButtonElement>(null);
  const [raw, setRaw] = useState(false);
  useEffect(() => { ok.current?.focus(); }, []);
  return (
    <Pop className="fixed inset-0 z-[60] grid place-items-center p-4" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="gdrive-fix-title" className="max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-fog bg-paper p-5 shadow-xl text-left">
        <div className="mb-2 flex items-center gap-2">
          <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sky-600 text-sm font-bold text-white">?</span>
          <h3 id="gdrive-fix-title" className="type-title-md font-display">{id ? "Cara memperbaiki" : "How to fix"}</h3>
        </div>
        <div className="max-h-[65vh] space-y-3 overflow-y-auto">
          <FixSteps fix={fix} />
          <button type="button" className="text-xs text-umber underline" onClick={() => setRaw((v) => !v)}>{raw ? (id ? "Sembunyikan pesan lengkap" : "Hide full message") : id ? "Lihat pesan lengkap" : "Show full message"}</button>
          {raw && <p className="whitespace-pre-line break-words border-l-2 border-fog pl-3 text-xs text-umber">{detail}</p>}
        </div>
        <div className="mt-4 flex justify-end">
          <button ref={ok} type="button" className="btn max-md:py-2.5 btn-brass" onClick={onClose}>OK</button>
        </div>
      </div>
    </Pop>
  );
}
