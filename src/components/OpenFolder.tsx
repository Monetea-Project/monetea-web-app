import { desktop, folderVault, isWeb } from "@/lib/vault-api";
import type { Lang } from "@/lib/i18n";
import { LineIcon } from "./LineIcon";

/** Buka lokasi vault: Explorer/Finder di aplikasi desktop, jendela berkas browser di versi web. Tidak tampil untuk vault yang disimpan di dalam browser (HP). */
export function OpenFolder({ path, name, lang, disabled }: { path: string; name: string; lang: Lang; disabled?: boolean }) {
  if (!desktop || !folderVault(path)) return null;
  const label = lang === "id" ? "Buka folder" : "Open folder";
  return (
    <button type="button" disabled={disabled} title={label} aria-label={`${label}: ${name}`} onClick={() => void desktop!.revealFolder(path)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-umber hover:bg-hover hover:text-ink disabled:opacity-40">
      <LineIcon name="external" size={16} />
    </button>
  );
}

/** Browser hanya memberi tahu nama folder yang dipilih, bukan lokasi lengkapnya di komputer. */
export function FolderNote({ paths, lang }: { paths: string[]; lang: Lang }) {
  if (!isWeb || !paths.some(folderVault)) return null;
  return <p className="mt-3 text-xs text-umber">{lang === "id" ? "Browser menyembunyikan lokasi lengkap folder. Untuk melihatnya, klik ikon panah: jendela berkas terbuka tepat di folder itu, lalu tutup saja dengan Batal." : "Browsers hide a folder's full location. To see it, click the arrow icon: a file window opens right at that folder, then just press Cancel."}</p>;
}
