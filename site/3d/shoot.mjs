import http from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const need = createRequire(process.env.TOOLS ?? import.meta.url), puppeteer = need("puppeteer-core"), sharp = createRequire(need.resolve("next/package.json"))("sharp");
const [, , size, list, dims, samples, out, quality = "74"] = process.argv, [w, h] = dims.split("x").map(Number), rough = samples === "rough", here = path.join(import.meta.dirname, "..", "..");
const types = { ".js": "text/javascript", ".html": "text/html", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json", ".tza": "application/octet-stream" };
const server = http.createServer(async (q, r) => { const u = path.normalize(new URL(q.url, "http://x").pathname); try { r.setHeader("content-type", types[path.extname(u)] ?? "text/html").end(await readFile(path.join(here, u === "/" ? "site/3d/index.html" : u))); } catch { r.writeHead(404).end(); } });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
await mkdir(out, { recursive: true });
const file = (f) => path.join(out, `${String(f).padStart(3, "0")}.webp`);
const todo = [...new Set(list.split(",").flatMap((s) => { const [a, b = a, step = 1] = s.split("-").map(Number); return Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step); }))].filter((f) => rough || !existsSync(file(f)));
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal"], protocolTimeout: 300000 });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("ERR", e.message.slice(0, 500)));
await page.setViewport({ width: w, height: h });
await page.goto(`http://127.0.0.1:${server.address().port}/?w=${w}&h=${h}&n=${rough ? 1 : samples}${rough ? "&rough=1" : ""}${process.env.Q ?? ""}`);
await page.waitForFunction("window.ready", { timeout: 60000 });
if (process.env.COUNT) console.log(await page.evaluate(() => window.count()));
const t = Date.now();
for (const f of todo) { await page.evaluate((a, b) => window.draw(a, b), f, size); await sharp(await page.screenshot()).webp({ quality: +quality, effort: 5 }).toFile(file(f)); if (process.env.COUNT) console.log(f, ((Date.now() - t) / 1000).toFixed(1)); }
console.log(size, todo.length, "frames", ((Date.now() - t) / 1000).toFixed(1), "s");
await browser.close();
server.close();
