import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(import.meta.dirname, "dist"), port = +(process.env.PORT ?? 4198);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".mp4": "video/mp4", ".woff2": "font/woff2" };
http.createServer(async (q, r) => {
  const p = path.normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)), file = path.join(root, p.endsWith("/") ? `${p}index.html` : p);
  try { const body = await readFile(file), part = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? ""), from = +(part?.[1] ?? 0), to = Math.min(+(part?.[2] || Infinity), body.length - 1);
    r.writeHead(part ? 206 : 200, { "content-type": types[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-cache", "accept-ranges": "bytes", ...(part && { "content-range": `bytes ${from}-${to}/${body.length}` }) }).end(body.subarray(from, to + 1)); } catch { r.writeHead(404).end("Not found"); }
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
