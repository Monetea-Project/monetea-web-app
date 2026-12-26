import { LineIcon, type LineIconName } from "@/components/LineIcon";
import { useEffect, useState } from "react";
import { gdriveApi } from "@/lib/vault-api";
import type { SyncStatus } from "@/lib/sync";
import { isDeviceKey } from "@/web/idbfs";

// Penanda di title bar untuk vault "di perangkat ini" (cache browser di HP): data utama ada di Drive, jadi perlu tahu
// apakah perubahan sudah dikirim (Push) dan apakah Drive punya data lebih baru (edit dikunci sampai Pull, lihat src/web/api.ts).
type Props = { path: string; lang: string; refreshKey: unknown; onOpen?: () => void; /** status penyimpanan berkas (ok · loading · stale · lainnya = belum tersimpan), hanya untuk ikon */ saveStatus?: string; /** "icon" = ikon awan di navigasi bawah (HP), tombolnya milik Shell */ variant?: "text" | "icon"; /** tabnya sedang dibuka: ikon satu warna di atas penanda */ active?: boolean };

export function DeviceSyncBadge({ path, lang, refreshKey, onOpen, saveStatus, variant = "text", active }: Props) {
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
  const [icon, text, warn]: [LineIconName, string, boolean] = off ? ["cloud", id ? "Belum masuk Google" : "Not signed in", true]
    : s === "remote" ? ["alert", id ? "Drive lebih baru — Pull dulu" : "Drive is newer — Pull first", true]
    : s === "conflict" ? ["alert", id ? "Konflik — buka Sinkronisasi" : "Conflict — open Sync", true]
    : s === "local" || s === "unlinked" ? ["dot", id ? "Belum di-Push" : "Not pushed yet", true]
    : s === "synced" ? ["cloud", id ? "Tersinkron" : "In sync", false]
    : ["cloud", "…", false];
  if (variant === "icon") {
    // satu awan, enam keadaan (yang terparah menang): bentrok > memuat > belum tersimpan > Drive lebih baru > tersimpan > belum terhubung
    type K = "conflict" | "busy" | "up" | "down" | "saved" | "unknown";
    const k: K = (s === "conflict" && !off) || saveStatus === "stale" ? "conflict"
      : saveStatus === "loading" || (device && !off && !st) ? "busy"
      : (saveStatus != null && saveStatus !== "ok") || (!off && (s === "local" || (device && s === "unlinked"))) ? "up"
      : !off && s === "remote" ? "down"
      : !off && s === "synced" ? "saved"
      : "unknown";
    const label: Record<K, [string, string]> = {
      conflict: ["Bentrok — buka Sinkronisasi", "Conflict — open Sync"],
      busy: ["Memeriksa…", "Checking…"],
      up: ["Belum tersimpan / belum di-Push", "Not saved / not pushed yet"],
      down: ["Drive lebih baru — Pull dulu", "Drive is newer — Pull first"],
      saved: ["Tersimpan dan sinkron", "Saved and in sync"],
      unknown: ["Belum terhubung ke cloud — ketuk untuk menghubungkan", "Not connected to the cloud — tap to connect"],
    };
    const tone = { conflict: "text-red-800", busy: "text-umber animate-pulse", up: "text-brass", down: "text-brass", saved: "text-olive", unknown: "text-umber" }[k];
    const red = active ? undefined : { stroke: "var(--color-red-800)" };
    return (
      <span className={active ? "" : tone}>
        <span id="sync-state" hidden>{label[k][id ? 0 : 1]}</span>
        <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 8.6 4.7 4.7 0 0 1 17.5 18Z" />
          {k === "saved" && <path d="m9.5 13 2 2 3.5-4" />}
          {k === "unknown" && <><path d="M10.4 11.4a1.7 1.7 0 1 1 2.5 1.5c-.6.3-.9.7-.9 1.3" /><path d="M12 16.4h.01" /></>}
          {k === "up" && <path d="M12 16.5v-5.5m-2.2 2.2L12 11l2.2 2.2" style={red} />}
          {k === "down" && <path d="M12 11v5.5m-2.2-2.2L12 16.5l2.2-2.2" style={red} />}
          {k === "conflict" && <><path d="M12 10.5v3.2" style={red} /><path d="M12 16.2h.01" style={red} /></>}
        </svg>
      </span>
    );
  }
  return (
    <button type="button" onClick={onOpen} aria-label={text} title={text} className="relative grid h-7 w-7 place-items-center rounded text-umber hover:bg-hover hover:text-ink">
      <LineIcon name={icon} size={16} />
      {warn && <span aria-hidden className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-red-800 ring-2 ring-chrome" />}
    </button>
  );
}
