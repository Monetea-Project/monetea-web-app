// Tes e2e VERSI WEB di browser sungguhan (agent-browser), di ukuran komputer dan HP:  npm run e2e:web
// Alur: bahasa awal → buat vault → catat transaksi → muat ulang → tanpa internet → backup .zip → pulihkan.
// Situs yang sudah terbit:  ALAMAT=https://bdc-monetea-app.ayubigroup.asia/ npm run e2e:web
// Membangun versi web sendiri dan menyajikannya di port 4121. Vault memakai penyimpanan browser (?device=1) di profil
// sementara, jadi data asli tidak tersentuh. Perlu: npm i -g agent-browser && agent-browser install
import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const BASE = "/monetea-web-app/"; // sama dengan GitHub Pages: subfolder memengaruhi cakupan service worker
const PORT = 4121;
const ALAMAT = process.env.ALAMAT; // diisi = uji situs itu, tanpa membangun
const URL_APP = ALAMAT ?? `http://localhost:${PORT}${BASE}`;
const env = { ...process.env, VITE_BASE: BASE, AGENT_BROWSER_DEFAULT_TIMEOUT: "10000" };
const VITE = path.resolve("node_modules/vite/bin/vite.js");
const AB = process.platform === "win32" ? path.join(process.env.APPDATA ?? "", "npm/node_modules/agent-browser/bin/agent-browser-win32-x64.exe") : "agent-browser";
const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = mkdtempSync(path.join(tmpdir(), "monetea-e2e-"));

async function flow({ name, w, h, langArg, lang }) {
  const dl = path.join(tmp, name);
  const ab = async (...args) => {
    try { return (await run(AB, ["--session", `monetea-${ALAMAT ? "situs-" : ""}${name}`, "--download-path", dl, ...(langArg ? ["--args", langArg] : []), ...args], { env })).stdout.trim(); }
    catch (e) { throw new Error(`${name}: ${args.join(" ")}\n${e.stdout ?? ""}${e.stderr ?? e.message}`); }
  };
  const js = async (code) => JSON.parse(await ab("eval", code));
  const until = async (code, what) => {
    for (let i = 0; i < 40; i++) { if (await js(`(async () => !!(${code}))()`).catch(() => false)) return; await sleep(200); }
    throw new Error(`${name}: ${what} tidak tercapai. Halaman: ${await js("location.href + ' | ' + document.body.innerText.slice(0, 300)")}`);
  };
  const click = (label) => ab("find", "role", "button", "click", "--name", label, "--exact");
  const amounts = `(await (await fetch("/api/finance")).json()).transactions?.map((t) => t.amount).sort().join()`;
  const pass = (what) => console.log(`PASS  ${name}: ${what}`);
  const record = async (category, amount) => {
    await js(`location.hash = "ledger"; 1`);
    if (w < 768) await click("Pengeluaran");
    await ab("wait", "#f-amt");
    await until(`(() => { const e = document.querySelector("#f-cat"), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`, "form selesai muncul"); // HP: form masih naik
    await ab("click", "#f-cat"); // kategori diisi di lembar bawah
    await ab("fill", "input[data-autofocus]", category);
    await ab("press", "Enter");
    await until(`!document.querySelector("input[data-autofocus]")`, "lembar kategori tertutup");
    await ab("fill", "#f-amt", String(amount));
    await js(`document.querySelector("#f-amt").form.requestSubmit(); 1`);
  };

  try {
    await ab("open", `${URL_APP}?device=1`);
    await ab("set", "viewport", String(w), String(h));
    await until(`document.querySelector("main button") && !document.querySelector("#splash")`, "halaman awal setelah layar pembuka");
    assert.equal(await js("document.documentElement.lang"), lang);
    pass(`bahasa awal mengikuti browser (${lang})`);
    if (lang !== "id") await click("ID");

    await ab("find", "text", "Buat vault baru", "click");
    await ab("fill", "#v-name", "Uji");
    await click("Buat & buka");
    await until(`location.pathname.endsWith("/finance") && document.querySelector("h1")`, "vault terbuka");
    pass("vault baru dibuat dan terbuka");

    await record("Makan", 25000);
    await until(`${amounts} === "25000"`, "transaksi tersimpan");
    await ab("reload");
    await until(`location.pathname.endsWith("/finance") && document.body.innerText.includes("25.000")`, "transaksi tampil setelah muat ulang");
    pass("transaksi tersimpan dan tetap ada setelah muat ulang");

    // disembunyikan / ditinggalkan SEBELUM jeda simpan otomatis 0,5 dtk habis
    const quick = (category, amount, leave) => js(`(async () => {
      const set = (id, v) => { const e = document.querySelector(id); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true })); };
      document.querySelector("#f-cat").click();
      await new Promise((r) => setTimeout(r, 50));
      set("input[data-autofocus]", "${category}");
      [...document.querySelectorAll("[role=dialog] button")].find((b) => b.textContent === "Selesai").click();
      set("#f-amt", "${amount}");
      await new Promise((r) => setTimeout(r, 100));
      document.querySelector("#f-amt").form.requestSubmit();
      await new Promise((r) => setTimeout(r, 50));
      ${leave}
      await new Promise((r) => setTimeout(r, 200));
      return ${amounts};
    })()`);
    const openForm = async () => { await js(`location.hash = "ledger"; 1`); if (w < 768) await click("Pengeluaran"); await ab("wait", "#f-amt"); };
    await openForm();
    assert.equal(await quick("Kopi", 7000, `Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); delete document.visibilityState;`), "25000,7000");
    pass("transaksi tersimpan saat halaman langsung disembunyikan");

    await until(`(await navigator.serviceWorker.ready).active?.state === "activated" && navigator.serviceWorker.controller`, "service worker aktif");
    assert.equal(await js(`fetch(document.querySelector("link[rel=manifest]").href).then((r) => r.json()).then(async (m) => (await Promise.all(m.icons.map((i) => fetch(i.src)))).every((r) => r.ok) && m.display)`), "standalone");
    await ab("set", "offline", "on");
    await ab("reload");
    await until(`document.body.innerText.includes("25.000")`, "Dasbor tanpa internet");
    await ab("open", URL_APP);
    await until(`location.pathname.endsWith("/finance") && document.querySelector("h1")`, "halaman awal tanpa internet");
    await record("Transport", 12000);
    await until(`${amounts} === "12000,25000,7000"`, "transaksi tanpa internet tersimpan");
    await ab("set", "offline", "off");
    pass("tanpa internet: terbuka, terbaca, dan bisa mencatat");

    if (w < 768) { await click("Profil"); await ab("find", "text", "Penyimpanan", "click"); await ab("find", "text", "Backup vault (.zip)", "click"); }
    else { await click("Pengaturan"); await ab("click", "[data-section=storage]"); await ab("find", "text", "Backup vault (.zip)", "click"); }
    let zip;
    for (let i = 0; i < 50 && !zip; i++) { try { zip = readdirSync(dl).find((f) => f.endsWith(".zip")); } catch { /* folder belum ada */ } if (!zip) await sleep(200); }
    assert.ok(zip, `${name}: backup .zip tidak terunduh`);
    await ab("open", `${URL_APP}?device=1`);
    await ab("find", "text", "Pulihkan dari backup", "click");
    await ab("upload", "#v-zip", path.join(dl, zip));
    await ab("fill", "#v-rname", "Pulih");
    await click("Pulihkan & buka");
    await until(`location.pathname.endsWith("/finance") && (await (await fetch("/api/vault")).json()).current?.name === "Pulih" && ${amounts} === "12000,25000,7000"`, "vault pulih dengan isi yang sama");
    pass("backup .zip dipulihkan dengan isi yang sama");
  } catch (e) {
    await ab("screenshot", path.join(tmpdir(), `monetea-e2e-${name}.png`)).catch(() => {});
    throw e;
  } finally {
    await ab("close").catch(() => {});
  }
}

if (!ALAMAT) execFileSync(process.execPath, [VITE, "build", "--mode", "web", "--logLevel", "error"], { env, stdio: "inherit" });
const server = ALAMAT ? null : spawn(process.execPath, [VITE, "preview", "--mode", "web", "--port", String(PORT), "--strictPort"], { env, stdio: "ignore" });
let failed = false;
try {
  for (let i = 0; !(await fetch(URL_APP).then((r) => r.ok, () => false)); i++) { if (i > 50) throw new Error(`Server di port ${PORT} tidak menyala`); await sleep(200); }
  const results = await Promise.allSettled([
    flow({ name: "komputer", w: 1280, h: 800, lang: "en" }),
    flow({ name: "hp", w: 390, h: 844, langArg: "--accept-lang=id-ID,id", lang: "id" }),
  ]);
  for (const r of results) if (r.status === "rejected") { failed = true; console.error("GAGAL ", r.reason.message); }
} finally {
  server?.kill();
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? "ADA YANG GAGAL" : "SEMUA LULUS");
process.exit(failed ? 1 : 0);
