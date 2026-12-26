// Tes e2e VERSI WEB di browser sungguhan (agent-browser), di ukuran komputer dan HP:  npm run e2e:web
// Alur: bahasa awal → buat vault → catat transaksi → muat ulang → tanpa internet → backup .zip → pulihkan.
// Situs yang sudah terbit:  ALAMAT=https://bdc-monetea-app.ayubigroup.asia/ npm run e2e:web
// Membangun versi web sendiri dan menyajikannya di port 4121. Vault memakai penyimpanan browser (?device=1) di profil
// sementara, jadi data asli tidak tersentuh. Perlu: npm i -g agent-browser && agent-browser install
import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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
  // panel/form masih bergerak saat dibuka: tunggu sampai benda ini berhenti dan tidak tertutup apa pun, supaya klik tidak meleset
  const settled = (sel, what) => until(`await (async () => { const e = document.querySelector(${JSON.stringify(sel)}), y = e.getBoundingClientRect().y; await new Promise((r) => setTimeout(r, 100)); const r = e.getBoundingClientRect(); return y === r.y && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`, what);
  const click = (label) => ab("find", "role", "button", "click", "--name", label, "--exact");
  const amounts = `(await (await fetch("/api/finance")).json()).transactions?.map((t) => t.amount).sort().join()`;
  const pass = (what) => console.log(`PASS  ${name}: ${what}`);
  const record = async (category, amount) => {
    await until(`!document.querySelector(".screen-switch")`, "layar transisi selesai");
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
    if (lang !== "id") { await click("ID"); await ab("wait", "--text", "Buat vault baru"); await until(`!document.querySelector(".screen-switch")`, "layar bendera selesai"); }

    await ab("find", "text", "Buat vault baru", "click");
    await ab("fill", "#v-name", "Uji");
    await settled("main form button[type=submit]", "panel vault baru selesai terbuka");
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

    await js(`location.hash = "drive"; 1`);
    await until(`[...document.querySelectorAll("main button")].some((b) => b.textContent.startsWith("Ekspor"))`, "tombol Ekspor");
    await js(`[...document.querySelectorAll("main button")].find((b) => b.textContent.startsWith("Ekspor")).click(); 1`);
    await until(`!document.querySelector(".screen-switch") && document.querySelector("main table")?.innerText.includes("44.000")`, "preview ekspor berisi total pengeluaran");
    for (const [f, kind, head] of [["XLSX", "xlsx", "PK"], ["PDF", "pdf", "%PDF"]]) {
      await js(`[...document.querySelectorAll("main [role=radio]")].find((b) => b.textContent === "${f}").click(); 1`);
      await click("Unduh");
      let file;
      for (let i = 0; i < 75 && !file; i++) { try { file = readdirSync(dl).find((x) => x.endsWith(`.${kind}`)); } catch { /* folder belum ada */ } if (!file) await sleep(200); }
      assert.ok(file, `${name}: berkas ${f} tidak terunduh`);
      assert.equal(readFileSync(path.join(dl, file)).subarray(0, head.length).toString(), head);
      await until(`location.pathname.endsWith("/finance") && !document.querySelector("main .gd-indet")`, "unduhan selesai");
      await sleep(900); // garis loading kembali jadi tombol dulu
    }
    await js(`history.back(); 1`);
    await until(`!document.querySelector(".screen-switch") && ![...document.querySelectorAll("main [role=radio]")].length`, "Kembali menutup halaman Ekspor");
    pass("halaman Ekspor: preview tampil dan tombol Kembali menutupnya");

    await js(`fetch("/api/vault/backup").then((r) => r.blob()).then((b) => { Object.assign(document.createElement("a"), { href: URL.createObjectURL(b), download: "uji.zip" }).click(); return 1; })`);
    let zip;
    for (let i = 0; i < 50 && !zip; i++) { try { zip = readdirSync(dl).find((f) => f.endsWith(".zip")); } catch { /* folder belum ada */ } if (!zip) await sleep(200); }
    assert.ok(zip, `${name}: backup .zip tidak terunduh`);
    await ab("open", `${URL_APP}?device=1`);
    await ab("find", "text", "Pulihkan dari backup", "click");
    await ab("upload", "#v-zip", path.join(dl, zip));
    await ab("fill", "#v-rname", "Pulih");
    await settled("main form button[type=submit]", "panel pulihkan selesai terbuka");
    await click("Pulihkan & buka");
    await until(`location.pathname.endsWith("/finance") && (await (await fetch("/api/vault")).json()).current?.name === "Pulih" && ${amounts} === "12000,25000,7000"`, "vault pulih dengan isi yang sama");
    pass("backup .zip dipulihkan dengan isi yang sama");

    // pindah vault: catatan terakhir ikut tersimpan di vault asal, dan isi kedua vault tidak tercampur
    const inVault = (name, sums) => until(`!document.querySelector(".screen-switch") && document.querySelector("h1") && location.pathname.endsWith("/finance") && (await (await fetch("/api/vault")).json()).current?.name === "${name}" && ${amounts} === "${sums}"`, `vault ${name} terbuka dengan isinya sendiri`);
    await record("Buku", 500);
    await js(`location.hash = "drive"; 1`);
    await ab("find", "text", "Ganti vault…", "click");
    await settled("[role=dialog] [role=option]:not([aria-selected=true])", "daftar vault selesai terbuka");
    await ab("click", "[role=dialog] [role=option]:not([aria-selected=true])");
    await inVault("Uji", "12000,25000,7000");
    await click("Menu Utama");
    await until(`!document.querySelector(".screen-switch") && !location.pathname.endsWith("/finance") && (await (await fetch("/api/vault")).json()).current === null`, "logo membuka Menu Utama");
    await ab("find", "role", "button", "click", "--name", "Pulih Perangkat ini/Pulih");
    await inVault("Pulih", "12000,25000,500,7000");
    pass("ganti vault dan logo ke Menu Utama: isi tiap vault tetap terpisah");

    await js(`location.hash = "drive"; 1`);
    await ab("find", "text", "Ganti nama vault…", "click");
    await settled("[role=dialog] input", "isian nama vault selesai terbuka");
    await ab("fill", "[role=dialog] input", "Keluarga");
    await click("Simpan nama");
    await until(`(await (await fetch("/api/vault")).json()).recent.some((r) => r.name === "Keluarga" && r.path.endsWith("/Pulih"))`, "nama vault berganti, foldernya tetap");
    await inVault("Keluarga", "12000,25000,500,7000");
    assert.equal(await js(`document.body.innerText.includes("Pindahkan folder vault")`), false); // vault di dalam browser tidak punya folder
    pass("nama vault bisa diganti");

    // + Tambah baris: baris baru ada setelah disimpan, batal tidak meninggalkan apa pun
    const budgets = `JSON.stringify((await (await fetch("/api/finance")).json()).budget.map((l) => [l.item, l.sub, l.qty * l.price]))`;
    const openRow = async () => {
      await js(`[...document.querySelectorAll("main button")].find((b) => b.offsetHeight && b.textContent.trim() === "+ Tambah baris").click(); 1`);
      await settled("[data-row-form]", "formulir tambah baris terbuka");
    };
    await js(`location.hash = "cashflow"; 1`);
    await until(`[...document.querySelectorAll("main button")].some((b) => b.offsetHeight && b.textContent.trim() === "+ Tambah baris")`, "tabel anggaran tampil");
    const before = await js(`(async () => ${budgets})()`);
    await openRow();
    assert.equal(await js(`document.querySelector("[data-row-form] [type=submit]").disabled`), true); // nama wajib diisi
    await js(`[...document.querySelectorAll("[data-row-form] button")].find((b) => b.textContent === "Batal").click(); 1`);
    await until(`!document.querySelector("[data-row-form]")`, "formulir tertutup");
    await openRow();
    await ab("click", "[data-row-form] [role=combobox]");
    await settled("input[data-autofocus]", "pilihan nama item terbuka");
    await ab("fill", "input[data-autofocus]", "Bonus");
    await ab("press", "Enter");
    await until(`!document.querySelector("input[data-autofocus]") && document.querySelector("[data-row-form]")`, "nama terpilih, formulir tetap terbuka");
    await ab("fill", "[data-row-form] input[inputmode]:last-of-type", "2");
    await js(`document.querySelector("[data-row-form]").requestSubmit(); 1`);
    await until(`JSON.parse(${budgets}).length === ${JSON.parse(before).length + 1} && JSON.parse(${budgets}).at(-1)[0] === "Bonus"`, "baris anggaran tersimpan");
    pass("formulir tambah baris: simpan menambah satu baris, batal tidak");

    // Pemasukan hanya bisa ke Aset Lancar, bukan ke barang
    await js(`(async () => {
      const { rev, transactions, budget } = await (await fetch("/api/finance")).json();
      const pos = (pid, group, name) => ({ id: pid, pid, ym: "2020-01", kind: "asset", group, name, sub: "", category: "", amount: 0 });
      return (await fetch("/api/finance", { method: "PUT", body: JSON.stringify({ baseRev: rev, transactions, budget, balances: [pos("bca", "current", "BCA"), pos("pc", "personal", "Komputer")] }) })).ok;
    })()`);
    await js(`location.hash = "ledger"; 1`);
    await ab("reload");
    await until(`document.querySelector("h1") && [...document.querySelectorAll("main button")].some((b) => b.offsetHeight && (b.ariaLabel ?? b.textContent).trim() === "Pemasukan")`, "Jurnal Umum terbuka lagi");
    await js(`[...document.querySelectorAll("main button")].find((b) => b.offsetHeight && (b.ariaLabel ?? b.textContent).trim() === "Pemasukan").click(); 1`);
    await settled("#f-to", "formulir pemasukan terbuka");
    await ab("click", "#f-to");
    await settled("[role=dialog] [role=option]", "pilihan pos terbuka");
    assert.equal(await js(`[...document.querySelectorAll("[role=dialog] [role=option]")].slice(1).map((e) => e.textContent.split(" ")[0]).join()`), "BCA");
    pass("pemasukan hanya menawarkan pos Aset Lancar");

    if (w >= 768) {
      // vault di folder komputer: jendela pilih folder diganti folder sungguhan milik browser (OPFS)
      await ab("open", `${URL_APP}?home=1`);
      await until(`document.querySelector("main button") && !document.querySelector("#splash")`, "halaman awal untuk vault di folder");
      const made = await js(`(async () => {
        const root = await navigator.storage.getDirectory(), post = (p, b) => fetch("/api/vault/" + p, { method: "POST", body: JSON.stringify(b) }).then((r) => r.json());
        const pick = async (n) => { window.showDirectoryPicker = () => root.getDirectoryHandle(n, { create: true }); return window.monetea.pickFolder(); };
        await post("create", { parent: await pick("asal"), name: "Folder" });
        const { rev } = await (await fetch("/api/finance")).json();
        await fetch("/api/finance", { method: "PUT", body: JSON.stringify({ baseRev: rev, transactions: [{ id: "a", date: "2026-12-15", type: "out", category: "Makan", amount: 4321, ts: "2026-12-15T05:00:00.000Z" }] }) });
        const inv = await (await fetch("/api/invoice", { method: "POST", body: JSON.stringify({ data: btoa("struk"), name: "struk.pdf" }) }).catch(() => null))?.json?.().catch(() => null);
        await (await root.getDirectoryHandle("penuh", { create: true })).getDirectoryHandle("Folder", { create: true }).then((d) => d.getFileHandle("lain.txt", { create: true }));
        const full = await post("move", { parent: await pick("penuh") }), same = await post("move", { parent: "asal" });
        await pick("tujuan");
        return [full.ok, same.ok, ${amounts}].join();
      })()`);
      assert.equal(made, "false,false,4321"); // tujuan berisi / tempat yang sama ditolak
      await js(`history.pushState({}, "", new URL("finance", document.baseURI)); dispatchEvent(new PopStateEvent("popstate")); 1`);
      await until(`document.querySelector("h1")`, "vault di folder terbuka");
      await js(`location.hash = "drive"; 1`);
      await ab("find", "text", "Pindahkan folder vault…", "click");
      await settled("[role=alertdialog] button, [role=dialog] button", "pertanyaan pindah folder terbuka");
      await click("Pindahkan");
      await until(`(await (await fetch("/api/vault")).json()).current?.path === "tujuan/Folder" && ${amounts} === "4321"`, "vault pindah dengan isi yang sama");
      assert.equal(await js(`navigator.storage.getDirectory().then((r) => r.getDirectoryHandle("asal")).then((d) => d.getDirectoryHandle("Folder")).then(() => "masih ada", () => "hilang")`), "hilang");
      pass("folder vault dipindah: isi utuh, folder lama hilang");
    }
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
