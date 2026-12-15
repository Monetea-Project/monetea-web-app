import { useEffect, useRef, useState } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { BRAND, BRAND_OLD, TAGLINE } from "@/lib/brand";
import { vaultApi } from "@/lib/vault-api";

// SAMBUTAN SEKALI setelah update dari Kasbook ke Monetea. Muncul di atas halaman apa pun (juga bila vault terakhir terbuka
// otomatis). Penanda "sudah dilihat" disimpan di konfigurasi aplikasi (config.json, lihat server/vault.ts), bukan di vault,
// jadi tidak muncul lagi di vault lain. Pemasangan baru (belum pernah memakai Kasbook) tidak melihatnya.

type Bi = { en: string; id: string };
const UI = {
  title: { en: `${BRAND_OLD} is now ${BRAND}`, id: `${BRAND_OLD} sekarang bernama ${BRAND}` },
  body: {
    en: `${BRAND_OLD} is now called ${BRAND}: Money + Tea. Same app, and your data is safe.`,
    id: `${BRAND_OLD} sekarang bernama ${BRAND}, dibaca Meniti. Aplikasinya sama, datamu aman.`,
  },
  detail: {
    en: "Your vaults, settings and older backups open just as before. Nothing needs to be moved.",
    id: "Vault, pengaturan, dan backup lamamu tetap terbuka seperti biasa. Tidak ada yang perlu dipindah.",
  },
  ok: { en: "Continue", id: "Lanjut" },
} satisfies Record<string, Bi>;

export function RenameNotice() {
  const { lang } = useLang();
  const L = (v: Bi) => (lang === "id" ? v.id : v.en);
  const [show, setShow] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    vaultApi.state().then((s) => setShow(s.renameNotice === true)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!show) return;
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    setShow(false);
    void vaultApi.dismissRenameNotice().catch(() => {}); // gagal simpan → muncul lagi lain kali, tidak apa-apa
  };

  if (!show) return null;
  return (
    <div className="app-no-drag fixed inset-0 z-[60] grid place-items-center bg-black/45 p-4 transition-opacity duration-150 starting:opacity-0 motion-reduce:transition-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-title"
        aria-describedby="rename-body"
        className="w-[min(26rem,94vw)] rounded-lg border border-fog bg-chrome-2 p-6 text-ink shadow-2xl transition-[opacity,transform] duration-150 starting:scale-[0.98] starting:opacity-0 motion-reduce:transition-none"
      >
        <div className="mb-4 flex items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" aria-hidden className="h-10 w-10 shrink-0" />
          <div>
            <h2 id="rename-title" className="text-[15px] font-semibold">{L(UI.title)}</h2>
            <p className="text-xs text-umber">{L(TAGLINE)}</p>
          </div>
        </div>
        <p id="rename-body" className="text-sm leading-relaxed">{L(UI.body)}</p>
        <p className="mt-2 text-xs leading-relaxed text-umber">{L(UI.detail)}</p>
        <div className="mt-5 flex justify-end">
          <button ref={okRef} type="button" onClick={close} className="rounded bg-brass px-4 py-1.5 text-[13px] font-semibold text-on-brass">
            {L(UI.ok)}
          </button>
        </div>
      </div>
    </div>
  );
}
