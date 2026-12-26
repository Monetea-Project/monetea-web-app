// Ambil screenshot fitur untuk tab Panduan → public/guide/<id>-<lang>-<theme>.webp (EN/ID × gelap/terang)
// Pakai: npm run guide:shots   (tidak perlu dev server yang sedang jalan)
// Skrip menjalankan server Vite TERSENDIRI di port 4111 yang membaca DATA CONTOH (scripts/guide-demo-data.mjs) dari folder
// sementara — data/finance.json milik Anda tidak dibaca maupun ditulis, dan tidak ada angka pribadi di gambar.
// Memakai Chrome headless lewat DevTools Protocol (tanpa paket tambahan). Path Chrome bisa diganti lewat CHROME_PATH.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { demoData } from "./guide-demo-data.mjs";

// node scripts/capture-guide.mjs id   → hanya satu bahasa (en dan id boleh jalan bersamaan)
const ONLY = process.argv[2];
const SHIFT = ONLY === "id" ? 1 : 0;
const DEMO_PORT = 4111 + SHIFT;
const BASE = `http://localhost:${DEMO_PORT}`;
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = path.resolve("public/guide");
const PORT = 9333 + SHIFT;
const W = 1400, H = 900;

// id = id bagian di GuideViews.tsx · tab = hash halaman · kind = tab Jenis di form Buku Kas · shot = [data-shot] yang difoto
// · h = tinggi potongan (px; tanpa h = setinggi elemen) · full = seluruh jendela
// · settings = buka pop-up ⚙ Pengaturan lalu pilih bagian itu; difoto selebar pop-up (bukan area editor)
const SHOTS = [
  { id: "tx-in", tab: "ledger", kind: 1, shot: "ledger-form" },
  { id: "tx-out", tab: "ledger", kind: 0, shot: "ledger-form" },
  { id: "tx-pay", tab: "ledger", kind: 2, shot: "ledger-form" },
  { id: "tx-transfer", tab: "ledger", kind: 3, shot: "ledger-form" },
  { id: "cf-budget", tab: "cashflow", shot: "cf-sec-active", h: 360 },
  { id: "cf-actual", tab: "cashflow", shot: "cf-summary" },
  { id: "cf-debt", tab: "cashflow", shot: "cf-debt", h: 360 },
  { id: "w-items", tab: "wealth", shot: "w-cards", h: 620 },
  { id: "goals", tab: "goals", shot: "main", h: 640 },
  { id: "invest", tab: "invest", shot: "main", h: 640 },
  { id: "journal", tab: "journal", shot: "journal", h: 520 },
  { id: "dict", tab: "dictionary", shot: "dict", h: 560 },
  { id: "dash", tab: "dashboard", shot: "main", h: 640 },
  { id: "ws", tab: "dashboard", full: true },
  { id: "settings", tab: "dashboard", shot: "settings", settings: "chart" },
];
const VARIANTS = [["en", "dark"], ["en", "light"], ["id", "dark"], ["id", "light"]].filter(([l]) => !ONLY || l === ONLY);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// server contoh: folder data sementara berisi data contoh
const demoDir = path.join(tmpdir(), `monetea-demo-${DEMO_PORT}-${Date.now()}`);
mkdirSync(demoDir, { recursive: true });
writeFileSync(path.join(demoDir, "finance.json"), JSON.stringify(demoData, null, 2));
// sambutan "Kasbook sekarang bernama Monetea" dianggap sudah dilihat; tanpa ini pop-up-nya menutupi semua gambar
mkdirSync(path.join(demoDir, ".config"));
writeFileSync(path.join(demoDir, ".config", "config.json"), JSON.stringify({ recent: [], autoOpenLast: true, renameNoticeSeen: true }));
const vite = spawn(process.execPath, [path.resolve("node_modules/vite/bin/vite.js"), "--port", String(DEMO_PORT), "--strictPort"], {
  // MONETEA_CONFIG_DIR sementara: daftar vault terakhir milik Anda tidak tersentuh; folder demo otomatis jadi vault (migrasi)
  env: { ...process.env, FINANCE_DATA_DIR: demoDir, MONETEA_CONFIG_DIR: path.join(demoDir, ".config") },
  stdio: "ignore",
});
for (let i = 0; ; i++) {
  try { if ((await fetch(`${BASE}/finance`)).ok) break; } catch { /* belum siap */ }
  if (i > 150) { vite.kill(); throw new Error(`Server contoh di port ${DEMO_PORT} tidak menyala`); }
  await sleep(200);
}

const profile = path.join(tmpdir(), `monetea-shots-${DEMO_PORT}-${Date.now()}`);
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, "--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${profile}`, `--window-size=${W},${H}`, "about:blank"], { stdio: "ignore" });

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((x) => x.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* belum siap */ }
    await sleep(200);
  }
  throw new Error("Chrome DevTools tidak bisa dihubungi");
}

const ws = new WebSocket(await connect());
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
});
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "evaluate gagal");
  return r.result.value;
};
const waitFor = async (expr, ms = 15000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await evaluate(expr)) return; await sleep(150); }
  throw new Error(`Menunggu terlalu lama: ${expr}`);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
mkdirSync(OUT, { recursive: true });

for (const [lang, theme] of VARIANTS) {
  await send("Page.navigate", { url: `${BASE}/finance` });
  await waitFor("document.readyState === 'complete'");
  await evaluate(`localStorage.setItem('finance-lang', '${lang}'); localStorage.setItem('finance-theme', '${theme}'); true`);
  for (const s of SHOTS) {
    // muat PENUH tiap kali (navigasi hash saja tidak memuat ulang → bahasa/tema baru tidak terbaca)
    await send("Page.navigate", { url: "about:blank" });
    await send("Page.navigate", { url: `${BASE}/finance#${s.tab}` });
    await waitFor("!!document.querySelector('main') && document.fonts.status === 'loaded'");
    await sleep(700);
    if (s.kind != null) {
      await waitFor(`!!document.querySelector('[data-shot="ledger-form"] [role=tab]')`);
      await evaluate(`document.querySelectorAll('[data-shot="ledger-form"] [role=tab]')[${s.kind}].click(); true`);
      await sleep(250);
    }
    if (s.settings) {
      await evaluate(`document.querySelector('button[data-settings-toggle][aria-haspopup="dialog"]').click(); true`);
      await waitFor(`!!document.querySelector('[data-shot="settings"] [data-section="${s.settings}"]')`);
      await evaluate(`document.querySelector('[data-shot="settings"] [data-section="${s.settings}"]').click(); true`);
      await sleep(400); // tunggu animasi buka selesai
    }
    let clip;
    if (s.settings) {
      const r = await evaluate(`(() => { const e = document.querySelector('[data-shot="settings"]').getBoundingClientRect(); return { x: e.left, y: e.top, width: e.width, height: e.height }; })()`);
      clip = { ...r, scale: 1 };
    } else if (s.full) {
      clip = { x: 0, y: 0, width: W, height: H, scale: 1 };
    } else {
      const sel = s.shot === "main" ? "main" : `[data-shot="${s.shot}"]`;
      await waitFor(`!!document.querySelector('${sel}')`);
      // gulir area editor supaya elemen ada di atas, lalu potong selebar area editor
      const r = await evaluate(`(() => {
        const el = document.querySelector('${sel}'), main = document.querySelector('main');
        const bar = document.querySelector('.app-titlebar')?.getBoundingClientRect().bottom ?? 0; // isi halaman lewat di balik bilah atas
        if (el !== main) main.scrollTop += el.getBoundingClientRect().top - Math.max(main.getBoundingClientRect().top, bar) - 12;
        const m = main.getBoundingClientRect(), e = el.getBoundingClientRect();
        const top = el === main ? Math.max(m.top, bar) : Math.max(m.top, bar, e.top - 12);
        return { x: m.left, y: top, width: m.width, height: Math.min(m.bottom - top, ${s.h ?? "e.height + 24"}) };
      })()`);
      await sleep(250);
      clip = { ...r, scale: 1 };
    }
    const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 82, clip, captureBeyondViewport: false });
    const file = path.join(OUT, `${s.id}-${lang}-${theme}.webp`);
    await writeFile(file, Buffer.from(data, "base64"));
    console.log("✓", path.relative(process.cwd(), file));
  }
}

ws.close();
chrome.kill();
vite.kill();
await sleep(800);
for (const dir of [profile, demoDir]) try { rmSync(dir, { recursive: true, force: true }); } catch { /* biarkan */ }
