import { useEffect, useState } from "react";
import { BusyButton } from "@/components/BusyButton";
import { useLang } from "@/components/i18n/lang-context";
import { BRAND } from "@/lib/brand";
import { vaultApi, type RecentVault } from "@/lib/vault-api";

// HALAMAN PINDAH: menggantikan seluruh aplikasi di alamat lama (GitHub Pages), dipasang bila VITE_PINDAH_KE diisi saat build.
// Browser mengikat vault ke alamat situs, jadi vault di alamat lama tidak ikut pindah. Karena itu halaman ini juga
// memberi jalan mengunduh isinya. Jangan hapus alamat lama selama masih ada pengguna yang belum memindahkan datanya.

type Bi = { en: string; id: string };
const UI = {
  title: { en: "This page has moved to", id: "Halaman sudah dipindahkan ke" },
  go: { en: "Open the new address", id: "Buka alamat baru" },
  data: { en: "Your data is still here", id: "Datamu masih ada di sini" },
  why: {
    en: "Vaults do not move by themselves. Bring yours along in three steps:",
    id: "Vault tidak ikut pindah sendiri. Bawa datamu dalam tiga langkah:",
  },
  s1: { en: "Download the backup of each vault below.", id: "Unduh backup setiap vault di bawah ini." },
  s2: { en: "Open the new address.", id: "Buka alamat baru." },
  s3: { en: "Choose “Restore from backup” and pick the .zip file.", id: "Pilih “Pulihkan dari backup”, lalu pilih berkas .zip tadi." },
  download: { en: "Download backup", id: "Unduh backup" },
  done: { en: "Downloaded", id: "Sudah diunduh" },
} satisfies Record<string, Bi>;

export default function MovedPage({ to }: { to: string }) {
  const { lang } = useLang();
  const L = (v: Bi) => (lang === "id" ? v.id : v.en);
  const [vaults, setVaults] = useState<RecentVault[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    vaultApi.state().then((s) => setVaults(s.recent)).catch((e: Error) => setErr(e.message));
  }, []);

  const download = async (path: string) => {
    setErr("");
    try {
      await vaultApi.open(path);
      await vaultApi.backup();
      setDone((d) => [...d, path]);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center gap-8 bg-paper px-6 py-12 text-ink">
      <header className="flex flex-col items-start gap-4">
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt={BRAND} className="h-16 w-16" />
        <h1 className="text-2xl font-semibold leading-tight">
          {L(UI.title)}{" "}
          <a href={to} className="break-words text-link underline underline-offset-4">{new URL(to).host}</a>
        </h1>
        <a href={to} className="rounded bg-brass px-4 py-2.5 text-sm font-semibold text-on-brass">{L(UI.go)}</a>
      </header>

      {vaults.length > 0 && (
        <section className="rounded-lg border border-fog p-5">
          <h2 className="text-[15px] font-semibold">{L(UI.data)}</h2>
          <p className="mt-1 text-sm text-umber">{L(UI.why)}</p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
            <li>{L(UI.s1)}</li>
            <li>{L(UI.s2)}</li>
            <li>{L(UI.s3)}</li>
          </ol>
          <ul className="mt-4 divide-y divide-fog border-t border-fog">
            {vaults.map((v) => (
              <li key={v.path} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{v.name}</span>
                  {done.includes(v.path) && <span role="status" className="text-xs text-umber">{L(UI.done)}</span>}
                </span>
                <BusyButton onRun={() => download(v.path)} className="shrink-0 rounded border border-fog px-3 py-2 text-[13px] hover:bg-hover">{L(UI.download)}</BusyButton>
              </li>
            ))}
          </ul>
        </section>
      )}
      {err && <p role="alert" className="rounded-md border border-red-800 px-3 py-2 text-sm text-red-800">{err}</p>}
    </main>
  );
}
