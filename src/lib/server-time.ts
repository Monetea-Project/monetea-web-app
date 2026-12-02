import { useSyncExternalStore } from "react";

// Satu sumber waktu SERVER untuk seluruh website (jam WIB & tahun "Anno" di masthead).
// Website ini statis, jadi waktu server diambil dari header `Date` milik hosting (request HEAD
// ke halaman ini sendiri), dikoreksi setengah waktu tempuh, lalu berdetak tiap detik.
// Bila header tidak tersedia → jam perangkat. Saat prerender/hidrasi nilainya null.
let now: number | null = null;
let offset = 0;
let started = false;
const listeners = new Set<() => void>();

async function serverOffset(): Promise<number> {
  const t0 = Date.now();
  const res = await fetch(location.href, { method: "HEAD", cache: "no-store" });
  const t1 = Date.now();
  const server = Date.parse(res.headers.get("date") ?? "");
  if (Number.isNaN(server)) return 0;
  // Header Date hanya presisi detik → tambah ±0,5 dtk; lalu titik tengah perjalanan request.
  return server + 500 - (t0 + t1) / 2;
}

function tick() {
  const t = Date.now() + offset;
  now = t;
  listeners.forEach((l) => l());
  // sinkron ke pergantian detik berikutnya
  setTimeout(tick, 1000 - (t % 1000) + 5);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    serverOffset()
      .then((o) => (offset = o))
      .catch(() => {})
      .finally(tick);
  }
  return () => {
    listeners.delete(listener);
  };
}

/** Waktu server sekarang (ms epoch, presisi milidetik) = jam perangkat + koreksi server. */
export function serverNowMs(): number {
  return Date.now() + offset;
}

/**
 * Langganan detak detik yang SAMA dengan jam utama (masthead, jam dinding): callback dipanggil tepat setelah
 * pergantian detik server. Dipakai timer Pomodoro supaya detiknya berganti bersamaan dengan jam utama.
 */
export function onServerSecond(cb: () => void): () => void {
  return subscribe(cb);
}

/** Waktu server (ms epoch) yang berdetak tiap detik; null sebelum siap / saat prerender. */
export function useServerNow(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => now,
    () => null,
  );
}

const WIB = "Asia/Jakarta";
const TIME_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: WIB,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const YEAR_FMT = new Intl.DateTimeFormat("en-GB", { timeZone: WIB, year: "numeric" });

export const formatWibTime = (t: number) => TIME_FMT.format(t);

const DATE_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: WIB, year: "numeric", month: "2-digit", day: "2-digit" });

/** Tanggal hari ini menurut WIB sebagai {y, m (0–11), d}. */
export function wibDate(t: number): { y: number; m: number; d: number } {
  const parts = DATE_FMT.formatToParts(t);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: get("year"), m: get("month") - 1, d: get("day") };
}

/** Jam, menit, detik (WIB) sebagai angka — untuk jarum jam analog. */
export function wibParts(t: number): { h: number; m: number; s: number } {
  const parts = TIME_FMT.formatToParts(t);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { h: get("hour"), m: get("minute"), s: get("second") };
}
export const wibYear = (t: number) => Number(YEAR_FMT.format(t));
