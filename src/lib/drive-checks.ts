// Tes koneksi Google Drive (halaman Google Drive → "Tes koneksi"). Logika bersama versi web & desktop:
// masing-masing hanya menyediakan cara mengambil datanya (deps). Tiap pemeriksaan berdiri sendiri: satu gagal, yang lain tetap jalan.
import type { ConnCheck } from "./sync";

export type ConnDeps = {
  /** drive/v3/about: akun & kuota. limit 0/undefined = tak terbatas. */
  about: () => Promise<{ email: string; limit?: number; usage: number }>;
  /** Izin yang disetujui pengguna. builtin = versi web dengan Client ID bawaan, yang memang tidak meminta izin baca. */
  scopes: () => Promise<{ write: boolean; read: boolean; builtin?: boolean }>;
  /** Folder kerja ada? (tidak membuat folder baru) */
  folders: () => Promise<{ backup: boolean; sync: boolean; syncName: string }>;
  /** Berkas di folder sinkron vault ini + apakah aplikasi boleh menimpanya (capabilities.canEdit). null = folder belum ada. */
  syncFiles: () => Promise<{ name: string; canEdit: boolean }[] | null>;
};

/** Kolom Drive yang dibutuhkan pemeriksaan hak tulis. */
export const CAPS = "id,name,mimeType,capabilities(canEdit,canAddChildren)";
export type WriteCaps = { id: string; name: string; mimeType: string; capabilities?: { canEdit?: boolean; canAddChildren?: boolean } };
const FOLDER = "application/vnd.google-apps.folder";
/**
 * Apa yang akan dilakukan Push pada folder sinkron: menambah berkas ke folder vault & folder invoices, dan menimpa berkas lain di dalamnya.
 * Folder diperiksa dengan canAddChildren, berkas dengan canEdit. Invoice yang sudah ada tidak pernah ditimpa, jadi tidak diperiksa.
 */
export function writeCaps(folder: WriteCaps, kids: WriteCaps[]): { name: string; canEdit: boolean }[] {
  const ok = (f: WriteCaps) => (f.mimeType === FOLDER ? f.capabilities?.canAddChildren : f.capabilities?.canEdit) !== false;
  return [{ name: `${folder.name}/ (folder)`, canEdit: ok(folder) }, ...kids.filter((k) => k.mimeType !== FOLDER || k.name === "invoices").map((k) => ({ name: k.mimeType === FOLDER ? `${k.name}/ (folder)` : k.name, canEdit: ok(k) }))];
}

const MB = 1024 * 1024;
const size = (n: number) => (n >= 1024 * MB ? `${(n / 1024 / MB).toFixed(1)} GB` : `${Math.max(0, n / MB).toFixed(0)} MB`);
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function runConnTest(d: ConnDeps): Promise<ConnCheck[]> {
  const out: ConnCheck[] = [];
  let about: Awaited<ReturnType<ConnDeps["about"]>> | null = null;
  try {
    about = await d.about();
    out.push({ id: "session", status: "ok", title: "Internet & sesi Google", detail: `Terhubung ke Google Drive sebagai ${about.email || "(email tidak diketahui)"}.` });
  } catch (e) {
    out.push({ id: "session", status: "fail", title: "Internet & sesi Google", detail: msg(e) });
    return out; // tanpa sesi, pemeriksaan lain pasti gagal dengan alasan yang sama
  }

  try {
    const s = await d.scopes();
    if (!s.write) out.push({ id: "scope", status: "fail", title: "Izin Google Drive", detail: "Izin menulis ke Drive (drive.file) belum disetujui, jadi Backup dan Push tidak bisa jalan. Putuskan sambungan, hubungkan lagi, lalu centang semua izin Google Drive." });
    else if (!s.read && s.builtin) out.push({ id: "scope", status: "info", title: "Izin Google Drive", detail: "Izin menulis ada. Versi web memakai Client ID bawaan yang memang tidak meminta izin baca seluruh Drive, jadi usulan perubahan dari Claude tidak terbaca otomatis saat Pull. Tempel usulannya di kartu “Usulan dari Claude” di halaman ini. Backup, Pull, dan Push tetap jalan." });
    else if (!s.read) out.push({ id: "scope", status: "warn", title: "Izin Google Drive", detail: "Izin menulis ada. Izin membaca seluruh Drive (drive.readonly) belum disetujui, jadi usulan perubahan dari Claude tidak bisa dibaca. Backup, Pull, dan Push tetap jalan." });
    else out.push({ id: "scope", status: "ok", title: "Izin Google Drive", detail: "Izin menulis (drive.file) dan membaca (drive.readonly) sudah disetujui." });
  } catch (e) { out.push({ id: "scope", status: "warn", title: "Izin Google Drive", detail: `Izin tidak bisa diperiksa. ${msg(e)}` }); }

  if (!about.limit) out.push({ id: "quota", status: "ok", title: "Ruang Google Drive", detail: `Terpakai ${size(about.usage)}; kuota tidak terbatas.` });
  else {
    const free = about.limit - about.usage;
    const text = `Terpakai ${size(about.usage)} dari ${size(about.limit)}; sisa ${size(free)}.`;
    out.push(free <= MB ? { id: "quota", status: "fail", title: "Ruang Google Drive", detail: `${text} Drive penuh: Backup dan Push akan gagal. Kosongkan ruang (termasuk Sampah) atau tambah kuota.` }
      : free < 50 * MB ? { id: "quota", status: "warn", title: "Ruang Google Drive", detail: `${text} Ruang hampir habis; Backup bisa gagal.` }
      : { id: "quota", status: "ok", title: "Ruang Google Drive", detail: text });
  }

  try {
    const f = await d.folders();
    const missing = [!f.backup && "Monetea/Backup", !f.sync && `Monetea/Sync/${f.syncName}`].filter(Boolean);
    out.push(missing.length
      ? { id: "folders", status: "info", title: "Folder di Drive", detail: `Belum ada: ${missing.join(", ")}. Ini wajar bila belum pernah Backup/Push; foldernya dibuat otomatis saat pertama kali dipakai.` }
      : { id: "folders", status: "ok", title: "Folder di Drive", detail: `Monetea/Backup dan Monetea/Sync/${f.syncName} ada.` });
  } catch (e) { out.push({ id: "folders", status: "fail", title: "Folder di Drive", detail: msg(e) }); }

  try {
    const files = await d.syncFiles();
    if (!files) out.push({ id: "write", status: "info", title: "Hak tulis folder sinkron", detail: "Folder sinkron vault ini belum ada di Drive. Push pertama akan membuatnya, jadi tidak ada masalah hak tulis." });
    else {
      const bad = files.filter((x) => !x.canEdit).map((x) => x.name);
      out.push(bad.length
        ? { id: "write", status: "fail", title: "Hak tulis folder sinkron", detail: `Push dan Sinkronisasi akan GAGAL. Aplikasi tidak boleh menimpa: ${bad.join(", ")}.\n\nBerkas itu dibuat oleh Client ID Google lain (project Google Cloud berbeda), mis. versi desktop atau mode pengembangan yang memakai Client ID lain. Pull masih bisa (membaca tetap diizinkan).\n\nCara memperbaiki: (1) Pull dulu bila data Drive lebih baru; (2) di Google Drive, ganti nama atau pindahkan folder “Monetea/Sync/…” vault ini; (3) Push sekali agar folder dibuat ulang oleh Client ID ini; (4) pakai Client ID dari project yang sama di semua versi.` }
        : { id: "write", status: "ok", title: "Hak tulis folder sinkron", detail: `Semua ${files.length} berkas di folder sinkron boleh ditimpa oleh aplikasi ini.` });
    }
  } catch (e) { out.push({ id: "write", status: "fail", title: "Hak tulis folder sinkron", detail: msg(e) }); }
  return out;
}
