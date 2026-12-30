// PEMULIHAN saat kode aplikasi gagal dimuat (disisipkan ke <head> versi web oleh vite.config.ts, sebelum skrip lain).
// Tepat sesudah versi baru terbit, server bisa membalas berkas yang belum tersebar dengan isi yang salah, dan browser
// menyimpannya berjam-jam. Di sini salinan salah itu dibuang, berkasnya diambil ulang, lalu halaman dimuat ulang
// (paling banyak 3 kali). Hanya bekerja selama aplikasi belum tampil, jadi isian yang sedang diketik tidak pernah hilang.
(() => {
  const KEY = "monetea-recover", WAIT = [500, 3000, 8000];
  let busy = false;
  const count = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch { return WAIT.length; } };
  const mounted = () => !!document.getElementById("root")?.childElementCount;
  const isAsset = (u) => { try { const x = new URL(u, location.href); return x.origin === location.origin && x.pathname.includes("/assets/"); } catch { return false; } };

  const giveUp = () => {
    const root = document.getElementById("root");
    if (!root || mounted()) return;
    let lang = navigator.language;
    try { lang = localStorage.getItem("finance-lang") || lang; } catch { /* tanpa penyimpanan */ }
    const id = lang.startsWith("id");
    const box = document.createElement("div"), text = document.createElement("p"), btn = document.createElement("button");
    box.style.cssText = "display:grid;place-content:center;justify-items:center;gap:16px;min-height:100dvh;padding:24px;text-align:center;font:16px/1.5 system-ui,sans-serif";
    box.setAttribute("role", "alert");
    text.style.cssText = "margin:0;max-width:36ch";
    text.textContent = id ? "Aplikasi belum bisa dimuat. Periksa internet, lalu muat ulang. Catatanmu tetap tersimpan." : "The app could not load. Check your internet connection, then reload. Your records are still saved.";
    btn.style.cssText = "padding:10px 20px;border:0;border-radius:8px;background:#f59e0b;color:#1a1a1a;font:inherit;font-weight:600;cursor:pointer";
    btn.textContent = id ? "Muat ulang" : "Reload";
    btn.onclick = () => { try { sessionStorage.removeItem(KEY); } catch { /* tanpa penyimpanan */ } location.reload(); };
    box.append(text, btn);
    root.append(box);
  };

  const recover = async (failed) => {
    if (busy || mounted()) return;
    busy = true;
    const n = count();
    if (n >= WAIT.length || !navigator.onLine) return giveUp();
    try { sessionStorage.setItem(KEY, String(n + 1)); } catch { return giveUp(); }
    await new Promise((r) => setTimeout(r, WAIT[n]));
    const urls = new Set([failed, ...performance.getEntriesByType("resource").map((e) => e.name), ...[...document.querySelectorAll("script[src],link[href]")].map((e) => e.src || e.href)].filter((u) => u && isAsset(u)));
    try {
      // salinan service worker yang isinya halaman HTML
      for (const k of await caches.keys()) {
        const c = await caches.open(k);
        for (const u of urls) if ((await c.match(u))?.headers.get("Content-Type")?.includes("text/html")) await c.delete(u);
      }
    } catch { /* Cache API tidak tersedia */ }
    // "reload" = lewati salinan browser dan ganti dengan yang baru
    await Promise.allSettled([...urls].map((u) => fetch(u, { cache: "reload" })));
    if (!mounted()) location.reload();
  };

  const MODULE = /dynamically imported module|importing a module script failed|module script/i;
  addEventListener("error", (e) => {
    const el = e.target, src = el && el !== window ? el.src || el.href : "";
    if (src ? isAsset(src) && (el.tagName === "SCRIPT" || el.rel === "stylesheet") : MODULE.test(e.message || "")) void recover(src || (e.message.match(/https?:\S+/) || [])[0]);
  }, true);
  addEventListener("unhandledrejection", (e) => { const m = String(e.reason?.message ?? e.reason); if (MODULE.test(m)) void recover((m.match(/https?:\S+/) || [])[0]); });
  addEventListener("vite:preloadError", (e) => void recover((String(e.payload?.message).match(/https?:\S+/) || [])[0]));
  // berhasil tampil → hitungan percobaan diulang dari nol
  const ok = setInterval(() => { if (!mounted() || busy) return; clearInterval(ok); try { sessionStorage.removeItem(KEY); } catch { /* tanpa penyimpanan */ } }, 1000);
})();
