import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Connect, Plugin } from "vite";
import { cleanFinance } from "./finance-clean.ts";
import { cleanDoc, renderPdf, renderXlsx } from "./finance-export.ts";
import { getMarket } from "./market.ts";
import { getMarketWatch } from "./market-watch.ts";
import { getMarketHistory } from "./market-history.ts";

import { gdriveAuthUrl, gdriveAutoDaily, gdriveBackupNow, gdriveCallback, gdriveDisconnect, gdriveSaveClient, gdriveStatus, gdriveSync, gdriveSyncStatus, gdriveChanges, gdriveApplyChanges, gdriveSetSnapshot, gdrivePullPreview, gdriveBackups, gdriveBackupDownload, gdriveBackupRestore, gdriveBackupDelete, gdriveCompare, gdriveTest, gdriveRemoteVaults, gdriveImportRemote } from "./gdrive.ts";
import { backupZip, closeVault, createVault, DATA, dailyBackup, dismissRenameNotice, forgetVault, INVOICE_MIME, invoicePath, moveVault, openVault, readVaultSettings, renameVault, restoreZip, saveInvoice, setAutoOpen, vaultDir, vaultState, writeSafe, writeVaultSettings } from "./vault.ts";

// API lokal: data keuangan ada di VAULT yang sedang dibuka (lihat server/vault.ts). Hanya localhost; menolak Origin lain / non-JSON (CSRF).
const API = "/api";

const file = () => path.join(vaultDir(), DATA);
const rev = () => { const f = file(); return existsSync(f) ? createHash("sha1").update(readFileSync(f)).digest("hex") : ""; };
const read = (): unknown => { const f = file(); return existsSync(f) ? JSON.parse(readFileSync(f, "utf-8")) : { transactions: [] }; };
function write(data: unknown) {
  const dir = vaultDir();
  mkdirSync(dir, { recursive: true });
  dailyBackup(dir); // salinan harian sebelum penulisan pertama hari ini
  gdriveAutoDaily(); // bila terhubung ke Google Drive: unggah backup harian di latar
  writeSafe(path.join(dir, DATA), JSON.stringify(data, null, 2) + "\n");
}

function readJson(req: IncomingMessage, max = 1_000_000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > max) {
        reject(new Error("Data terlalu besar."));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf-8");
        resolve(text ? JSON.parse(text) : null);
      } catch {
        reject(new Error("JSON tidak valid."));
      }
    });
    req.on("error", reject);
  });
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

function isSameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  const host = req.headers.host ?? "";
  // nama lain yang diarahkan ke komputer ini (DNS rebinding) ditolak: situs asing tidak boleh membaca data keuangan
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false;
  if (origin && origin !== `http://${host}`) return false;
  if (req.method !== "GET" && !(req.headers["content-type"] ?? "").startsWith("application/json")) return false;
  return true;
}

function save(raw: unknown) {
  // PENGAMAN TIMPA: klien mengirim baseRev (versi berkas saat dimuat); berkas sudah berubah → ditolak.
  const base = (raw as { baseRev?: unknown } | null)?.baseRev;
  if (typeof base !== "string" || base !== rev()) {
    return { ok: false, stale: true, message: "Berkas keuangan sudah berubah sejak halaman ini dimuat. Muat ulang halaman supaya data terbaru tidak tertimpa." };
  }
  write(cleanFinance(raw));
  return { ok: true, message: "Keuangan tersimpan.", rev: rev() };
}

export const handler: Connect.NextHandleFunction = async (req, res) => {
  req.url = API + (req.url ?? "");
  if (!isSameOrigin(req)) return send(res, 403, { ok: false, message: "Ditolak." });
  const p = new URL(req.url, "http://localhost").pathname.slice(API.length);
  try {
    // ── vault ──
    if (p === "/vault" && req.method === "GET") return send(res, 200, { ok: true, ...vaultState() });
    if (p === "/vault/open" && req.method === "POST") return send(res, 200, { ok: true, current: openVault(((await readJson(req)) as { path?: unknown })?.path) });
    if (p === "/vault/create" && req.method === "POST") {
      const b = (await readJson(req)) as { parent?: unknown; name?: unknown };
      return send(res, 200, { ok: true, current: createVault(b?.parent, b?.name) });
    }
    if (p === "/vault/rename" && req.method === "POST") return send(res, 200, { ok: true, current: renameVault(((await readJson(req)) as { name?: unknown })?.name) });
    if (p === "/vault/move" && req.method === "POST") return send(res, 200, { ok: true, ...moveVault(((await readJson(req)) as { parent?: unknown })?.parent) });
    if (p === "/vault/close" && req.method === "POST") { closeVault(); return send(res, 200, { ok: true }); }
    if (p === "/vault/forget" && req.method === "POST") { forgetVault(((await readJson(req)) as { path?: unknown })?.path); return send(res, 200, { ok: true }); }
    if (p === "/vault/rename-notice" && req.method === "POST") { dismissRenameNotice(); return send(res, 200, { ok: true }); }
    if (p === "/vault/auto-open" && req.method === "POST") { setAutoOpen(((await readJson(req)) as { value?: unknown })?.value); return send(res, 200, { ok: true }); }
    if (p === "/vault/settings" && req.method === "GET") return send(res, 200, { ok: true, settings: readVaultSettings() });
    if (p === "/vault/settings" && req.method === "PUT") return send(res, 200, { ok: true, settings: writeVaultSettings(await readJson(req)) });
    if (p === "/vault/restore" && req.method === "POST") {
      const b = (await readJson(req, 30_000_000)) as { zip?: unknown; parent?: unknown; name?: unknown };
      return send(res, 200, { ok: true, current: await restoreZip(b?.zip, b?.parent, b?.name) });
    }
    if (p === "/vault/backup" && req.method === "GET") {
      const { name, buf } = await backupZip();
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`);
      res.setHeader("Cache-Control", "no-store");
      res.end(buf);
      return;
    }
    // ── Google Drive (server/gdrive.ts) ──
    if (p === "/gdrive/status" && req.method === "GET") return send(res, 200, { ok: true, ...gdriveStatus() });
    if (p === "/gdrive/config" && req.method === "POST") {
      const b = (await readJson(req)) as { clientId?: unknown; clientSecret?: unknown };
      gdriveSaveClient(b?.clientId, b?.clientSecret);
      return send(res, 200, { ok: true });
    }
    if (p === "/gdrive/connect" && req.method === "POST") return send(res, 200, { ok: true, url: gdriveAuthUrl(`http://${req.headers.host}`) });
    if (p === "/gdrive/callback" && req.method === "GET") {
      const q = new URL(req.url, "http://localhost").searchParams;
      let msg = "Berhasil terhubung ke Google Drive. Silakan kembali ke aplikasi.";
      try {
        if (q.get("error")) throw new Error("Izin ditolak.");
        await gdriveCallback(q.get("code") ?? "", q.get("state") ?? "");
      } catch (e) { msg = e instanceof Error ? e.message : String(e); }
      const esc = msg.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(`<!doctype html><meta charset="utf-8"><title>Google Drive</title><body style="font-family:sans-serif;padding:3rem"><h2>${esc}</h2>`);
      return;
    }
    if (p === "/gdrive/backup" && req.method === "POST") return send(res, 200, { ok: true, name: await gdriveBackupNow() });
    if (p === "/gdrive/pull/preview" && req.method === "POST") return send(res, 200, { ok: true, ...(await gdrivePullPreview(new URL(req.url, "http://localhost").searchParams.get("lang") === "en" ? "en" : "id", new URL(req.url, "http://localhost").searchParams.get("mode") === "push" ? "push" : "pull")) });
    if (p === "/gdrive/sync/status" && req.method === "GET") return send(res, 200, { ok: true, status: await gdriveSyncStatus() });
    if (p === "/gdrive/sync" && req.method === "POST") {
      const b = (await readJson(req)) as { choice?: unknown; mode?: unknown } | null;
      return send(res, 200, { ok: true, result: await gdriveSync(b?.choice === "local" || b?.choice === "remote" ? b.choice : undefined, b?.mode === "push" || b?.mode === "pull" ? b.mode : undefined) });
    }
    if (p === "/gdrive/changes" && req.method === "GET") {
      const lang = new URL(req.url, "http://localhost").searchParams.get("lang") === "en" ? "en" : "id";
      return send(res, 200, { ok: true, changes: await gdriveChanges(lang) });
    }
    if (p === "/gdrive/changes/apply" && req.method === "POST") {
      const b = (await readJson(req)) as { items?: { fileId?: unknown; indexes?: unknown }[]; dismiss?: unknown[] } | null;
      const items = (b?.items ?? []).filter((i) => typeof i.fileId === "string" && Array.isArray(i.indexes)).map((i) => ({ fileId: i.fileId as string, indexes: (i.indexes as unknown[]).filter((n): n is number => Number.isInteger(n)) }));
      const dismiss = (b?.dismiss ?? []).filter((x): x is string => typeof x === "string");
      return send(res, 200, { ok: true, ...(await gdriveApplyChanges(items, dismiss)) });
    }
    if (p === "/gdrive/snapshot" && req.method === "POST") {
      await gdriveSetSnapshot(((await readJson(req)) as { on?: unknown } | null)?.on === true);
      return send(res, 200, { ok: true });
    }
    if (p === "/gdrive/disconnect" && req.method === "POST") { await gdriveDisconnect(); return send(res, 200, { ok: true }); }
    // ── halaman Google Drive: riwayat backup, perbandingan, tes koneksi ──
    if (p === "/gdrive/backups" && req.method === "GET") return send(res, 200, { ok: true, backups: await gdriveBackups() });
    if (p === "/gdrive/backups/download" && req.method === "GET") {
      const { name, buf } = await gdriveBackupDownload(new URL(req.url, "http://localhost").searchParams.get("id") ?? "");
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`);
      res.setHeader("Cache-Control", "no-store");
      res.end(buf);
      return;
    }
    if (p === "/gdrive/backups/restore" && req.method === "POST") return send(res, 200, { ok: true, ...(await gdriveBackupRestore(String(((await readJson(req)) as { id?: unknown } | null)?.id ?? ""))) });
    if (p === "/gdrive/backups/delete" && req.method === "POST") return send(res, 200, { ok: true, name: await gdriveBackupDelete(String(((await readJson(req)) as { id?: unknown } | null)?.id ?? "")) });
    // ── halaman awal: ambil vault dari Drive ke folder di komputer ini ──
    if (p === "/gdrive/remote/list" && req.method === "GET") return send(res, 200, { ok: true, vaults: await gdriveRemoteVaults() });
    if (p === "/gdrive/remote/import" && req.method === "POST") {
      const b = (await readJson(req)) as { folder?: unknown; name?: unknown; parent?: unknown } | null;
      return send(res, 200, { ok: true, current: await gdriveImportRemote(String(b?.folder ?? ""), b?.name, b?.parent) });
    }
    if (p === "/gdrive/compare" && req.method === "GET") return send(res, 200, { ok: true, compare: await gdriveCompare() });
    if (p === "/gdrive/test" && req.method === "POST") return send(res, 200, { ok: true, checks: await gdriveTest() });
    // ── berkas invoice (form transaksi): unggah base64 → nama berkas · buka ?f=<nama> ──
    if (p === "/invoice" && req.method === "POST") {
      const b = (await readJson(req, 14_000_000)) as { data?: unknown; name?: unknown };
      return send(res, 200, { ok: true, file: saveInvoice(b?.data, b?.name) });
    }
    if (p === "/invoice" && req.method === "GET") {
      const name = new URL(req.url, "http://localhost").searchParams.get("f");
      const f = invoicePath(name);
      if (!f) return send(res, 404, { ok: false, message: "Berkas invoice tidak ditemukan di vault ini." });
      res.statusCode = 200;
      res.setHeader("Content-Type", INVOICE_MIME[path.extname(f).toLowerCase()] ?? "application/octet-stream");
      res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(name!)}`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "no-store");
      createReadStream(f).pipe(res);
      return;
    }
    // widget pasar (kurs & logam mulia) — tidak butuh vault; ?refresh=1 = abaikan simpanan 5 menit
    if (p === "/market" && req.method === "GET") return send(res, 200, await getMarket(new URL(req.url, "http://localhost").searchParams.get("refresh") === "1"));
    // Pantau Pasar (tab Investasi): saham, obligasi, pasar uang, komoditas, kripto — tidak butuh vault
    if (p === "/market/history" && req.method === "GET") {
      const sp = new URL(req.url, "http://localhost").searchParams;
      return send(res, 200, await getMarketHistory(sp.get("id") ?? "", sp.get("range") ?? "12m"));
    }
    if (p === "/market/watch" && req.method === "GET") return send(res, 200, await getMarketWatch(new URL(req.url, "http://localhost").searchParams.get("refresh") === "1"));
    if (p === "/finance" && req.method === "GET") return send(res, 200, { ...(read() as object), rev: rev() });
    if (p === "/finance" && req.method === "PUT") return send(res, 200, save(await readJson(req, 30_000_000)));
    if (p === "/finance/export" && req.method === "POST") {
      const body = (await readJson(req, 8_000_000)) as { format?: string; doc?: unknown };
      const format = body?.format === "pdf" ? "pdf" : body?.format === "xlsx" ? "xlsx" : null;
      if (!format) throw new Error("Format ekspor tidak dikenal.");
      const doc = cleanDoc(body.doc);
      const buf = format === "pdf" ? await renderPdf(doc) : await renderXlsx(doc);
      res.statusCode = 200;
      res.setHeader("Content-Type", format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Cache-Control", "no-store");
      res.end(buf);
      return;
    }
    send(res, 404, { ok: false, message: "Endpoint tidak ditemukan." });
  } catch (err) {
    send(res, 200, { ok: false, noVault: (err as { noVault?: boolean })?.noVault === true, message: err instanceof Error ? err.message : String(err) });
  }
};

export function financeApi(): Plugin {
  return {
    name: "finance-api",
    configureServer(server) {
      server.middlewares.use(API, handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(API, handler);
    },
  };
}
