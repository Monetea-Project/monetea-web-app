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

// Tepat sesudah versi baru terbit, berkas yang belum tersebar bisa dibalas dengan halaman utama (HTML, status 200).
// Isi seperti itu tidak boleh disimpan maupun dipakai sebagai kode.
const salah = (req, res) => !/(\/|\.html)$/.test(new URL(req.url).pathname) && (res.headers.get("Content-Type") ?? "").includes("text/html");

self.addEventListener("install", (e) => {
  // satu berkas saja salah → pemasangan batal, versi lama tetap dipakai, dan browser mencoba lagi di kunjungan berikutnya
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(BERKAS.map(async (b) => {
      const req = new Request(new URL(b, DASAR), { cache: "reload" });
      const res = await fetch(req);
      if (!res.ok || salah(req, res)) throw new Error(`Berkas belum tersedia: ${b}`);
      await c.put(req, res);
    }));
  })());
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
  if (res.ok && !salah(req, res)) await (await caches.open(CACHE)).put(req, res.clone());
  return res;
};

const ambilAset = async (req) => {
  const ada = await caches.match(req);
  if (ada && !salah(req, ada)) return ada;
  let res = await fetch(req);
  if (!res.ok || salah(req, res)) res = await fetch(req, { cache: "reload" }); // mungkin salinan browser yang salah
  return salah(req, res) ? new Response("", { status: 404 }) : simpan(req, res);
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
    e.respondWith(ambilAset(request));
  } else {
    e.respondWith(fetch(request).then((r) => simpan(request, r)).catch(async () => (await caches.match(request)) ?? Response.error()));
  }
});
