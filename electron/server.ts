import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { handler } from "../server/api.ts";

// Server lokal untuk versi desktop: melayani hasil build (dist/) + API keuangan yang sama dengan `npm run dev`.
// Hanya mendengarkan 127.0.0.1 — data keuangan tidak diekspos ke jaringan.
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2", ".woff": "font/woff",
};

export function startServer(distDir: string): Promise<{ server: Server; port: number }> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname.startsWith("/api/") || url.pathname === "/api") {
      req.url = (req.url ?? "").slice(4) || "/";
      void handler(req, res, () => { res.statusCode = 404; res.end(); });
      return;
    }
    const rel = decodeURIComponent(url.pathname);
    let file = path.join(distDir, rel);
    if (!file.startsWith(distDir) || !existsSync(file) || !statSync(file).isFile()) file = path.join(distDir, "index.html"); // SPA fallback
    res.setHeader("Content-Type", MIME[path.extname(file)] ?? "application/octet-stream");
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    const tryListen = (port: number) => {
      server.once("error", (e: NodeJS.ErrnoException) => (e.code === "EADDRINUSE" && port !== 0 ? tryListen(0) : reject(e)));
      server.listen(port, "127.0.0.1", () => resolve({ server, port: (server.address() as { port: number }).port }));
    };
    tryListen(4110);
  });
}
