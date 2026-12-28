export const FPS = 24;
export const SCENES = [
  { id: "rack", frames: 54 },
  { id: "disk", frames: 66 },
  { id: "change", frames: 44 },
  { id: "limit", frames: 72, run: "shared", from: 0, to: 52 },
  { id: "evict", frames: 84, run: "shared", from: 53, to: 91 },
  { id: "heal", frames: 48, run: "shared", from: 150, to: 240 },
  { id: "fix", frames: 84 },
  { id: "again", frames: 60, run: "separate", from: 0, to: 62 },
];
let sum = 0;
for (const s of SCENES) { s.first = sum; sum += s.frames; }
export const FRAMES = sum;

export function find(frame) {
  const scene = SCENES.findLast((s) => frame >= s.first), p = (frame - scene.first) / (scene.frames - 1);
  return { scene, p, t: scene.run ? scene.from + (scene.to - scene.from) * p : 0 };
}

export function read(rows, t) {
  let i = rows.length - 1;
  while (i && rows[i][0] > t) i--;
  const [at, free, pressure, evicted] = rows[i], next = rows[i + 1] ?? rows[i];
  const mix = next[0] === at ? 0 : Math.min(1, (t - at) / (next[0] - at));
  return { t, free: free + (next[1] - free) * mix, pressure, evicted };
}

export const rows = (text) => text.trim().split("\n").map(JSON.parse).map((s) => [s.t, s.disk.free, s.pressure, s.pods.filter((p) => p.state === "evicted").length]);
