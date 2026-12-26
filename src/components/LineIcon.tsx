import type { ReactNode } from "react";

// SATU SET IKON GARIS untuk seluruh aplikasi. Jangan memakai emoji atau simbol teks (⚙ ☀ ☁ 🌐 …) sebagai ikon:
// Android, iOS, dan Windows menggambarnya berbeda-beda, bahkan berwarna.
const P = {
  dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  cashflow: <path d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4" />,
  scale: <><path d="M12 3.5v17M7.5 20.5h9M4.5 7h15" /><path d="m5.5 7-3 7a3.4 3.4 0 0 0 6 0ZM18.5 7l-3 7a3.4 3.4 0 0 0 6 0Z" /></>,
  trend: <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.6" fill="currentColor" /></>,
  letters: <><path d="m2.5 17 4.5-11 4.5 11M4.1 13h5.8" /><circle cx="17.5" cy="13.8" r="3.2" /><path d="M20.7 10.6V17" /></>,
  trash: <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5" />,
  pencil: <path d="M4 20l1-4.5L16.2 4.3a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19ZM14 6.5l3.5 3.5" />,
  cloud: <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4.75 4.75 0 0 1-.5 9.5Z" />,
  learn: <><path d="m12 4.5 9.5 4.5-9.5 4.5L2.5 9Z" /><path d="M6.5 11v5c1.6 1.4 3.4 2 5.5 2s3.9-.6 5.5-2v-5M21.5 9v5.5" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.3 1-1.3 1.9" /><path d="M12 16.6h.01" /></>,
  glossary: <><path d="M5.5 18.5V5.5a2 2 0 0 1 2-2h11v17h-11a2 2 0 0 1 0-4h11" /><path d="M9.5 7.5h5M9.5 11h3" /></>,
  storage: <><ellipse cx="12" cy="6" rx="7.5" ry="2.8" /><path d="M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8" /></>,
  settings: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z" /><circle cx="12" cy="12" r="3" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" /></>,
  moon: <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2Z" />,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c3 2.4 4.2 5.2 4.2 8.5s-1.2 6.1-4.2 8.5c-3-2.4-4.2-5.2-4.2-8.5S9 5.9 12 3.5Z" /></>,
  vault: <><path d="M3.5 7.5v10a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-6.5l-2-2.5H5.5a2 2 0 0 0-2 2Z" /></>,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  clip: <path d="m20 11.5-8.3 8.2a5 5 0 0 1-7-7.1l8.4-8.3a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.3a1.7 1.7 0 0 1-2.4-2.4l7.7-7.6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M6 12h12" />,
  alert: <><path d="M12 4 2.8 19.5h18.4Z" /><path d="M12 10v4.5M12 17h.01" /></>,
  bang: <path d="M12 5.5v8M12 18h.01" />,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.8h.01" /></>,
  letterI: <path d="M12 10.5V18M12 6h.01" />,
  refresh: <path d="M20 12a8 8 0 1 1-2.4-5.7L20 8.5M20 4v4.5h-4.5" />,
  restore: <path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5M12 8v4.3l2.8 1.7" />,
  external: <path d="M7 17 17 7M8.5 7H17v8.5" />,
  up: <path d="M12 7 5.5 16.5h13Z" fill="currentColor" />,
  down: <path d="M12 17 5.5 7.5h13Z" fill="currentColor" />,
  dot: <circle cx="12" cy="12" r="4" fill="currentColor" />,
  half: <><circle cx="12" cy="12" r="7.5" /><path d="M12 4.5a7.5 7.5 0 0 1 0 15Z" fill="currentColor" /></>,
  left: <path d="m14.5 6-6 6 6 6" />,
  right: <path d="m9.5 6 6 6-6 6" />,
  left2: <path d="m11.5 6-6 6 6 6M18.5 6l-6 6 6 6" />,
  right2: <path d="m12.5 6 6 6-6 6M5.5 6l6 6-6 6" />,
  // khusus daftar "Yang baru"
  spark: <path d="M12 3.5c.7 5.2 3.3 7.8 8.5 8.5-5.2.7-7.8 3.3-8.5 8.5-.7-5.2-3.3-7.8-8.5-8.5 5.2-.7 7.8-3.3 8.5-8.5Z" />,
  tool: <path d="M14.5 6.5a4.5 4.5 0 0 1 5.8-1.3l-3 3 .5 2 2 .5 2.4-2.6a4.5 4.5 0 0 1-6.2 5.4l-7.6 7.3a2 2 0 0 1-2.9-2.9l7.4-7.5a4.5 4.5 0 0 1 1.6-3.9Z" />,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  list: <path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4 6.5h.01M4 12h.01M4 17.5h.01" />,
  upload: <path d="M12 15.5V4M7 9l5-5 5 5M4 15.5V19h16v-3.5" />,
  download: <path d="M12 4v11.5M7 10.5l5 5 5-5M4 15.5V19h16v-3.5" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  panel: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.5 4.5v15" /></>,
  bars: <path d="M6 20v-7M12 20V5M18 20V10" />,
  heart: <path d="M12 20S3.5 15 3.5 9a4.6 4.6 0 0 1 8.5-2.4A4.6 4.6 0 0 1 20.5 9c0 6-8.5 11-8.5 11Z" />,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  user: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c.9-3.6 3.9-5.6 7.5-5.6s6.6 2 7.5 5.6" /></>,
} satisfies Record<string, ReactNode>;

export type LineIconName = keyof typeof P;

/** Ikon garis; ukurannya mengikuti ukuran teks (1em) kecuali `size` diisi. Selalu hiasan: beri aria-label di tombolnya. */
export function LineIcon({ name, size = "1em", stroke = 1.7, className = "" }: { name: LineIconName; size?: number | string; stroke?: number; className?: string }) {
  return (
    <svg aria-hidden data-icon={name} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={`inline-block shrink-0 align-[-0.125em] ${className}`}>{P[name]}</svg>
  );
}

/** Ikon catatan rilis disimpan sebagai emoji (dibaca juga oleh versi lama lewat version.json); di sini digambar sebagai ikon garis. */
const OF_EMOJI: Record<string, LineIconName> = {
  "🛠": "tool", "🧹": "tool", "▤": "list", "≡": "list", "📱": "phone", "▮": "phone", "▭": "phone", "☁": "cloud", "⬆": "upload", "⤓": "download", "⇩": "download",
  "✓": "check", "✎": "pencil", "✏": "pencil", "◧": "panel", "⏳": "clock", "⏱": "clock", "↗": "trend", "∿": "trend", "🔢": "bars", "🔐": "lock", "📎": "clip",
  "🌐": "globe", "⚖": "scale", "♥": "heart", "🤝": "heart", "☺": "user", "☀": "sun", "◎": "target", "◕": "half", "◔": "half", "◐": "half", "☾": "moon", "▣": "vault",
};
export const changeIcon = (emoji: string): LineIconName => OF_EMOJI[emoji.replace(/\uFE0F/g, "")] ?? "spark";
