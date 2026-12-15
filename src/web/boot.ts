import { pickFolder, webApi } from "./api";

// Pasang "server" versi web: panggilan fetch("/api/…") dijawab di browser (src/web/api.ts), dan jembatan
// window.monetea.pickFolder membuka jendela pilih folder browser. Harus selesai SEBELUM aplikasi dimuat (lihat main.tsx).
const orig = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const u = new URL(href, location.href);
  if (!u.pathname.startsWith("/api/")) return orig(input, init);
  let body: unknown = null;
  if (typeof init?.body === "string") { try { body = JSON.parse(init.body); } catch { body = null; } }
  return webApi(u.pathname.slice(4), (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase(), body, u.searchParams);
};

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
  }).catch((err: Error) => { win?.close(); alert(err.message); });
}, true);
