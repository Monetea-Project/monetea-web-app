// Uji penyimpanan vault di perangkat (src/web/idbfs.ts) dengan Store di memori. Jalankan: npm run test:idbfs
import { DEVICE_ROOT, deviceHandle, deviceRoot, isDeviceKey, memoryStore } from "../src/web/idbfs.ts";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  → ${detail}`}`);
};
const throws = async (fn: () => Promise<unknown>) => { try { await fn(); return false; } catch { return true; } };
const list = async (d: { entries(): AsyncIterable<[string, unknown]> }) => { const o: string[] = []; for await (const [n] of d.entries()) o.push(n); return o.sort(); };
const write = async (dir: any, name: string, data: string) => { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };

const store = memoryStore();
const root: any = deviceRoot(store);

check("kunci perangkat dikenali", isDeviceKey(DEVICE_ROOT) && isDeviceKey(`${DEVICE_ROOT}/Pribadi`) && !isDeviceKey("E:\\Vault") && !isDeviceKey("Perangkat inix"));
check("folder belum ada → galat", await throws(() => root.getDirectoryHandle("Pribadi")));

const v = await root.getDirectoryHandle("Pribadi", { create: true });
check("buat folder vault", v.name === "Pribadi" && (await list(root)).join() === "Pribadi");
check("folder yang sama ditemukan lagi", (await root.getDirectoryHandle("Pribadi")).name === "Pribadi");
check("deviceHandle(kunci) menunjuk folder yang sama", await (deviceHandle(`${DEVICE_ROOT}/Pribadi`, store) as any).isSameEntry(v));

check("berkas belum ada → galat", await throws(() => v.getFileHandle("finance.json")));
await write(v, "finance.json", '{"transactions":[]}');
check("tulis lalu baca berkas", (await (await (await v.getFileHandle("finance.json")).getFile()).text()) === '{"transactions":[]}');
await write(v, "finance.json", '{"transactions":[1]}');
check("tulis ulang menimpa", (await (await (await v.getFileHandle("finance.json")).getFile()).text()) === '{"transactions":[1]}');

const inv = await v.getDirectoryHandle("invoices", { create: true });
await write(inv, "a.pdf", "x");
await write(v, "settings.json", "{}");
check("daftar isi hanya anak langsung", (await list(v)).join() === "finance.json,invoices,settings.json", (await list(v)).join());
check("isi subfolder terpisah", (await list(inv)).join() === "a.pdf");
check("folder lain tidak bercampur (awalan nama mirip)", await (async () => { const o = await root.getDirectoryHandle("Pribadi2", { create: true }); await write(o, "x.json", "1"); return (await list(v)).length === 3; })());

check("hapus berkas", await (async () => { await v.removeEntry("settings.json"); return !(await list(v)).includes("settings.json"); })());
check("hapus folder berisi tanpa recursive → galat", await throws(() => v.removeEntry("invoices")));
check("hapus folder recursive", await (async () => { await v.removeEntry("invoices", { recursive: true }); return !(await list(v)).includes("invoices") && !(await throws(() => v.getDirectoryHandle("invoices", { create: true }))); })());

let empty = true; for await (const _ of (await root.getDirectoryHandle("Kosong", { create: true })).keys()) { void _; empty = false; }
check("folder baru kosong", empty);
check("izin selalu diberikan", (await v.queryPermission()) === "granted" && (await v.requestPermission()) === "granted");

console.log(`\n${pass} lulus, ${fail} gagal`);
if (fail) process.exit(1);
