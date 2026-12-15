import { useEffect, useState } from "react";
import { gdriveApi } from "@/lib/vault-api";
import type { SyncStatus } from "@/lib/sync";
import { isDeviceKey } from "@/web/idbfs";

// Penanda di bilah status untuk vault "di perangkat ini" (cache browser di HP): data utama ada di Drive, jadi perlu tahu
// apakah perubahan sudah dikirim (Push) dan apakah Drive punya data lebih baru (edit dikunci sampai Pull, lihat src/web/api.ts).
type Props = { path: string; lang: string; refreshKey: unknown; onOpen: () => void };

export function DeviceSyncBadge({ path, lang, refreshKey, onOpen }: Props) {
  const id = lang === "id";
  const device = isDeviceKey(path);
  const [st, setSt] = useState<SyncStatus | null>(null);
  const [off, setOff] = useState(false);

  useEffect(() => {
    if (!device) return;
    let live = true;
    const check = () => gdriveApi.syncStatus().then((s) => { if (live) { setSt(s); setOff(false); } }).catch(() => { if (live) { setSt(null); setOff(true); } });
    void check();
    const t = window.setInterval(check, 30_000);
    window.addEventListener("focus", check);
    return () => { live = false; window.clearInterval(t); window.removeEventListener("focus", check); };
  }, [device, path, refreshKey]);

  if (!device) return null;
  const s = st?.state;
  const [text, warn] = off ? [id ? "☁ Belum masuk Google" : "☁ Not signed in", true]
    : s === "remote" ? [id ? "⚠ Drive lebih baru — Pull dulu" : "⚠ Drive is newer — Pull first", true]
    : s === "conflict" ? [id ? "⚠ Konflik — buka Sinkronisasi" : "⚠ Conflict — open Sync", true]
    : s === "local" || s === "unlinked" ? [id ? "● Belum di-Push" : "● Not pushed yet", true]
    : s === "synced" ? [id ? "☁ Tersinkron" : "☁ In sync", false]
    : ["☁ …", false];
  return (
    <button type="button" onClick={onOpen} className={`underline-offset-2 hover:underline ${warn ? "font-bold underline decoration-dotted" : ""}`} title={id ? "Buka Sinkronisasi Google Drive" : "Open Google Drive sync"}>{text}</button>
  );
}
