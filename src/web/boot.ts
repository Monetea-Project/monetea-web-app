import { ask } from "../lib/ask";
import { autoOpen, hooks, pickFolder, webApi } from "./api";
import { autoDaily, gdriveRoute } from "./gdrive";

// Pasang "server" versi web: panggilan fetch("/api/…") dijawab di browser (src/web/api.ts), dan jembatan
// window.monetea.pickFolder membuka jendela pilih folder browser. Harus selesai SEBELUM aplikasi dimuat (lihat main.tsx).
const orig = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const u = new URL(href, location.href);
  // hanya "server" milik aplikasi sendiri; alamat luar yang kebetulan berjalur /api/… (mis. CoinGecko) tetap lewat jaringan
  if (u.origin !== location.origin || !u.pathname.startsWith("/api/")) return orig(input, init);
  let body: unknown = null;
  if (typeof init?.body === "string") { try { body = JSON.parse(init.body); } catch { body = null; } }
  await autoOpen();
  if (u.pathname.startsWith("/api/gdrive/")) {
    let r: unknown;
    try { r = await gdriveRoute(u.pathname.slice(4), (init?.method ?? "GET").toUpperCase(), body ?? Object.fromEntries(u.searchParams)); } catch (e) { r = { ok: false, message: e instanceof Error ? e.message : String(e) }; }
    if (r instanceof Response) return r; // mis. unduhan berkas backup (.zip)
    return new Response(JSON.stringify(r), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } });
  }
  return webApi(u.pathname.slice(4), (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase(), body, u.searchParams);
};

// Bisa dibuka tanpa internet (lihat src/web/sw.js). Gagal mendaftar tidak apa-apa: aplikasi tetap jalan saat online.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}

hooks.saved = () => void autoDaily();
(globalThis as { monetea?: unknown }).monetea = { pickFolder, revealFolder: async () => {} };

// Tautan invoice (<a href="/api/invoice?f=…">) tidak lewat fetch → buka lewat blob URL
document.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement | null)?.closest?.("a[href*='/api/invoice?f=']") as HTMLAnchorElement | null;
  if (!a) return;
  e.preventDefault();
  const win = window.open("", "_blank");
  fetch(a.getAttribute("href")!).then(async (r) => {
    const type = r.headers.get("Content-Type") ?? "";
    if (!r.ok || type.includes("json")) throw new Error("Berkas tidak ditemukan.");
    const url = URL.createObjectURL(await r.blob());
    if (win) win.location.href = url; else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }).catch((err: Error) => { win?.close(); void ask({ title: "Invoice", body: err.message, yes: "OK", notice: true }); });
}, true);
