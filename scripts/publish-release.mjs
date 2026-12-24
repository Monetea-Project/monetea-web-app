// Unggah rilis desktop ke GitHub Releases → sumber update otomatis (electron/updater.ts membaca latest.yml di rilis terbaru).
// Jalankan SESUDAH `npm run dist` dan tag vX.Y.Z sudah di-push:  npm run release:gh
// Isi rilis = catatan versi itu di src/lib/changelog.ts (bahasa Indonesia; tampil di pop-up update aplikasi).
// Perlu: gh CLI yang sudah login dengan akses tulis ke repo di package.json → build.publish.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const pub = pkg.build.publish[0];
const repo = `${pub.owner}/${pub.repo}`;
const dir = path.join(root, "release", version);
const exe = `${pkg.build.productName}-Setup-${version}.exe`;
const files = [exe, `${exe}.blockmap`, "latest.yml"].map((f) => path.join(dir, f));
const dry = process.argv.includes("--dry");
for (const f of files) if (!dry && !existsSync(f)) throw new Error(`Berkas tidak ada: ${f}\nJalankan "npm run dist" dulu.`);
// latest.yml harus menunjuk ke installer versi ini (nama berkas = url di latest.yml)
const yml = dry ? "" : readFileSync(files[2], "utf8");
if (!dry && (!yml.includes(`version: ${version}`) || !yml.includes(`url: ${exe}`))) throw new Error(`latest.yml tidak cocok dengan ${exe}`);

// catatan rilis dari changelog.ts (ambil blok versi ini; teks Indonesia)
const cl = readFileSync(path.join(root, "src/lib/changelog.ts"), "utf8").replace(/\r\n/g, "\n");
const start = cl.indexOf(`version: "${version}"`);
if (start < 0) throw new Error(`Versi ${version} belum ada di src/lib/changelog.ts`);
// --since X.Y.Z = versi desktop terakhir yang terbit: versi web di antaranya ikut dirangkum
const since = process.argv.includes("--since") ? process.argv[process.argv.indexOf("--since") + 1] : "";
const next = cl.indexOf(since ? `version: "${since}"` : "version: \"", start + 10);
if (since && next < 0) throw new Error(`Versi ${since} tidak ada di src/lib/changelog.ts`);
const block = cl.slice(start, next < 0 ? undefined : next);
const titles = [...block.matchAll(/title: \{ en: "[^"]*", id: "([^"]*)" \}/g)].map((m) => m[1]);
const texts = [...block.matchAll(/\n\s*id: "((?:[^"\\]|\\.)*)",\n\s*\},/g)].map((m) => m[1].replace(/\\"/g, '"'));
const notes = titles.map((t, i) => `- **${t}**: ${texts[i] ?? ""}`).join("\n");
const notesFile = path.join(tmpdir(), `monetea-notes-${version}.md`);
writeFileSync(notesFile, `${notes}\n\nUnduh **${exe}** di bawah, atau tunggu pop-up pembaruan di aplikasi (mulai 2.6.0).\n`);

if (process.argv.includes("--dry")) { console.log(readFileSync(notesFile, "utf8")); process.exit(0); }
const tag = `v${version}`;
const gh = (...args) => execFileSync("gh", args, { stdio: "inherit" });
let exists = true;
try { execFileSync("gh", ["release", "view", tag, "-R", repo], { stdio: "ignore" }); } catch { exists = false; }
if (exists) gh("release", "upload", tag, ...files, "-R", repo, "--clobber");
else gh("release", "create", tag, ...files, "-R", repo, "--title", `${pkg.build.productName} ${version}`, "--notes-file", notesFile, "--latest", "--verify-tag");
console.log(`Rilis ${tag} di ${repo} siap: ${files.map((f) => path.basename(f)).join(", ")}`);
