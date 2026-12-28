import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { SCENES, FRAMES, find, read, rows } from "./timeline.js";
import { scenes, files } from "./content.js";

const here = import.meta.dirname, root = path.join(here, ".."), out = path.join(here, "dist");
const REPO = "https://github.com/ymabsout/outage-lab";
const text = (f) => readFile(path.join(root, f), "utf8");
const safe = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function quote(source, file, from, count) {
  const at = source.indexOf(from);
  if (at < 0) throw new Error(`${file} no longer contains: ${from}`);
  if (source.indexOf(from, at + 1) >= 0) throw new Error(`${file} contains this more than once: ${from}`);
  const first = source.slice(0, at).split("\n").length;
  return { first, lines: source.split("\n").slice(first - 1, first - 1 + count) };
}

async function snippet({ file, parts, mark = [] }) {
  const source = await text(file), used = new Set();
  const blocks = parts.map(([from, count]) => {
    const { first, lines } = quote(source, file, from, count), indent = Math.min(...lines.filter(Boolean).map((l) => l.match(/^ */)[0].length));
    return lines.map((l, i) => {
      const hit = mark.find((m) => l.includes(m));
      if (hit) used.add(hit);
      return `<span class="ln"${hit ? " data-mark" : ""}><i>${first + i}</i>${safe(l.slice(indent)) || " "}</span>`;
    }).join("");
  });
  const lost = mark.find((m) => !used.has(m));
  if (lost) throw new Error(`${file}: marked text not shown: ${lost}`);
  const line = quote(source, file, ...parts[0]).first;
  return `<figure class="code"><figcaption><a href="${REPO}/blob/main/${file}#L${line}">${file}</a></figcaption><pre tabindex="0" aria-label="Code from ${file}"><code>${blocks.join('<span class="gap">&#8942;</span>')}</code></pre></figure>`;
}

const picture = (id, alt, lazy) => `<picture><source media="(max-aspect-ratio: 1/1)" srcset="films/s/${id}-last.webp" width="1080" height="1920"><img src="films/l/${id}-last.webp" alt="${alt}" width="1920" height="1080"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'}></picture>`;

const shared = rows(await text("recordings/shared.jsonl")), separate = rows(await text("recordings/separate.jsonl"));
const total = JSON.parse((await text("recordings/shared.jsonl")).split("\n")[0]).disk.total;
const data = { total, shared, separate };

const METERS = { limit: ["free", "free"], evict: ["evicted", "evicted"] };
const film = (await Promise.all(scenes.map(async (s, i) => {
  const at = SCENES[i + 1];
  if (s.id !== at.id) throw new Error(`Scene order differs: ${s.id}`);
  const meter = METERS[s.id], last = read(data[at.run ?? "shared"], at.to ?? 0);
  const number = meter && (meter[0] === "free" ? `${Math.round((100 * last.free) / total)}%` : last.evicted);
  return `<section class="scene" id="${s.id}"><div class="view">${picture(s.id, s.alt, true)}<div class="words"><h2>${s.title}</h2><p>${s.text}</p></div>${meter ? `<p class="meter"><strong data-${meter[0]}>${number}</strong> <span>${meter[1]}</span></p>` : ""}</div></section>
<div class="why" data-of="${s.id}"><p>${s.why}</p>${await snippet(s.code)}</div>`;
}))).join("\n");

const sources = (await Promise.all(files.map(async ({ file, does, notes = [] }) => {
  const source = (await text(file)).trimEnd().split("\n");
  return `<details name="files"><summary><strong>${file}</strong><span>${does}</span></summary>${notes.length ? `<ul>${notes.map((n) => `<li>${n}</li>`).join("")}</ul>` : ""}<div class="code"><pre tabindex="0" aria-label="${file}"><code>${source.map((l, i) => `<span class="ln"><i>${i + 1}</i>${safe(l) || " "}</span>`).join("")}</code></pre></div></details>`;
}))).join("\n");

const W = 1000, H = 420, END = 243, x = (t) => (t / END) * W, y = (free) => H - (free / total) * H;
const line = (r) => r.map(([t, free], i) => `${i ? "L" : "M"}${x(t).toFixed(1)} ${y(free).toFixed(1)}`).join("");
const hits = shared.filter((r, i) => i && r[3] > shared[i - 1][3]);
const low = (r) => Math.floor((100 * Math.min(...r.map((s) => s[1]))) / total);
const facts = { low: low(shared), kept: low(separate), evicted: shared.at(-1)[3], start: Math.round((100 * shared[0][1]) / total), pressure: shared.find((r) => r[2])[0] };
const chart = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="limit" d="M0 ${y(total * 0.15)}H${W}"/><path class="bad" d="${line(shared)}"/><path class="good" d="${line(separate)}"/></svg>${hits.map(([t, free]) => `<b class="hit" style="left:${(t / END) * 100}%;top:${(1 - free / total) * 100}%"></b>`).join("")}<span class="tag good" style="left:${(separate.at(-1)[0] / END) * 100}%;top:${(1 - separate.at(-1)[1] / total) * 100}%">Separate disks: done in ${separate.at(-1)[0]} s, 0 evictions</span><span class="tag bad" style="left:20%;top:74%">Shared disk: ${facts.evicted} evictions</span><span class="tag limit" style="left:20%;top:85%">15% free: the limit</span>`;

const parts = { film, sources, chart, hero: picture("rack", "A white rack of nine servers, one of them pulled out to show its glass disk and small app modules", false), repo: REPO, frames: FRAMES, ...facts };
let page = await readFile(path.join(here, "index.html"), "utf8");
page = page.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (parts[k] === undefined) throw new Error(`Unknown placeholder: ${k}`); return parts[k]; });

for (let f = 0; f < FRAMES; f++) { const { scene, t } = find(f); if (scene.run && Number.isNaN(read(data[scene.run], t).free)) throw new Error(`No data for frame ${f}`); }

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "index.html"), page);
await writeFile(path.join(out, "data.js"), `export default ${JSON.stringify(data)};\n`);
for (const f of ["style.css", "main.js", "timeline.js", "icon.svg", "fonts", "films"]) await cp(path.join(here, f), path.join(out, f), { recursive: true });
console.log("Built site/dist", facts);
