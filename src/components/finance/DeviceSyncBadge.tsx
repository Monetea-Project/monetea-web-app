import { useEffect, useState } from "react";
import { gdriveApi } from "@/lib/vault-api";
import type { SyncStatus } from "@/lib/sync";
import { isDeviceKey } from "@/web/idbfs";

// Penanda di bilah status untuk vault "di perangkat ini" (cache browser di HP): data utama ada di Drive, jadi perlu tahu
// apakah perubahan sudah dikirim (Push) dan apakah Drive punya data lebih baru (edit dikunci sampai Pull, lihat src/web/api.ts).
type Props = { path: string; lang: string; refreshKey: unknown; onOpen: () => void; /** "icon" = ikon awan di bar atas (HP) */ variant?: "text" | "icon" };

export function DeviceSyncBadge({ path, lang, refreshKey, onOpen, variant = "text" }: Props) {
  const id = lang === "id";
  const device = isDeviceKey(path);
  const [st, setSt] = useState<SyncStatus | null>(null);
  const [off, setOff] = useState(false);

  useEffect(() => {
    if (!device && variant !== "icon") return;
    let live = true;
    const check = () => gdriveApi.syncStatus().then((s) => { if (live) { setSt(s); setOff(false); } }).catch(() => { if (live) { setSt(null); setOff(true); } });
    void check();
    const t = window.setInterval(check, 30_000);
    window.addEventListener("focus", check);
    return () => { live = false; window.clearInterval(t); window.removeEventListener("focus", check); };
  }, [device, path, refreshKey, variant]);

  if (!device && variant !== "icon") return null;
  const s = st?.state;
  const [text, warn] = off ? [id ? "☁ Belum masuk Google" : "☁ Not signed in", true]
    : s === "remote" ? [id ? "⚠ Drive lebih baru — Pull dulu" : "⚠ Drive is newer — Pull first", true]
    : s === "conflict" ? [id ? "⚠ Konflik — buka Sinkronisasi" : "⚠ Conflict — open Sync", true]
    : s === "local" || s === "unlinked" ? [id ? "● Belum di-Push" : "● Not pushed yet", true]
    : s === "synced" ? [id ? "☁ Tersinkron" : "☁ In sync", false]
    : ["☁ …", false];
  if (variant === "icon") {
    const ok = !off && s === "synced";
    // vault folder biasa: awan selalu ada (pintu ke Sinkronisasi), titik peringatan hanya bila sudah tertaut dan ada yang belum sinkron
    const alert = device ? warn : !off && (s === "remote" || s === "conflict" || s === "local");
    return (
      <button type="button" onClick={onOpen} aria-label={text} title={text} className={`app-no-drag relative mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-hover ${alert ? "text-ink" : ok ? "text-olive" : "text-umber"}`}>
        <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 8.6 4.7 4.7 0 0 1 17.5 18Z" />
          {ok && <path d="m9.5 13 2 2 3.5-4" />}
        </svg>
        {alert && <span aria-hidden className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-red-800 ring-2 ring-chrome" />}
      </button>
    );
  }
  return (
    <button type="button" onClick={onOpen} className={`underline-offset-2 hover:underline ${warn ? "font-bold underline decoration-dotted" : ""}`} title={id ? "Buka Sinkronisasi Google Drive" : "Open Google Drive sync"}>{text}</button>
  );
}
