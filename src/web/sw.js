// Service worker versi web: aplikasi tetap terbuka tanpa internet. Disalin ke hasil build oleh vite.config.ts,
// yang mengisi versi dan daftar berkasnya. Data keuangan tidak lewat sini (IndexedDB / folder vault).
//
// Sengaja TANPA skipWaiting: versi lama di cache dipakai utuh sampai semua tab ditutup, jadi index.html dan
// potongan kodenya tidak pernah tercampur antarversi. Saat online, halaman selalu diambil dari jaringan,
// sehingga "Muat ulang" di pop-up pembaruan langsung memberi versi baru.
const CACHE = "monetea-__VERSI__";
const BERKAS = __BERKAS__;
const DASAR = new URL("./", self.location.href);
const HALAMAN = new URL("index.html", DASAR).href;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BERKAS.map((b) => new Request(new URL(b, DASAR), { cache: "reload" })))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("monetea-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Cloudflare Pages mengalihkan /index.html ke /. Browser menolak jawaban hasil pengalihan untuk membuka halaman,
// jadi jawabannya disalin dulu tanpa penanda itu.
const halamanCache = async () => {
  const r = await caches.match(HALAMAN);
  return r?.redirected ? new Response(r.body, { status: r.status, headers: r.headers }) : r;
};

const simpan = async (req, res) => {
  if (res.ok) await (await caches.open(CACHE)).put(req, res.clone());
  return res;
};

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== DASAR.origin || !url.pathname.startsWith(DASAR.pathname)) return;
  const jalur = url.pathname.slice(DASAR.pathname.length);
  if (jalur === "version.json") return; // pengecekan pembaruan harus selalu dari jaringan
  if (request.mode === "navigate") {
    e.respondWith(fetch(request).catch(async () => (await halamanCache()) ?? Response.error()));
  } else if (jalur.startsWith("assets/")) {
    // nama berkas mengandung hash isi → aman diambil dari cache dulu
    e.respondWith(caches.match(request).then((ada) => ada ?? fetch(request).then((r) => simpan(request, r))));
  } else {
    e.respondWith(fetch(request).then((r) => simpan(request, r)).catch(async () => (await caches.match(request)) ?? Response.error()));
  }
});
