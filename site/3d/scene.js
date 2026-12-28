import * as THREE from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { find, read, rows } from "/site/timeline.js";

const V = (...a) => new THREE.Vector3(...a), M = (o) => new THREE.MeshPhysicalMaterial(o);
const mix = (a, b, t) => a + (b - a) * t, step = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, ramp = (x, a, b) => step((x - a) / (b - a));
const TOTAL = 5960, DATA = 3600, CELL = 144, W = 40, H = 6.4, D = 8, U = 8.8, GREY = 4, BLUE = DATA / CELL;
const boxes = new Map();
const box = (w, h, d, r = 0.15, s = r > 0.4 ? 5 : r > 0.17 ? 3 : r > 0.09 ? 2 : 1) => {
  const key = [w, h, d, r, s].map((n) => n.toFixed(3)).join(); if (boxes.has(key)) return boxes.get(key);
  const g = new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), { position: q, normal: n, uv } = g.attributes;
  for (let i = 0; i < q.count; i++) { const [a, b, c] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))], [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)]; uv.setXY(i, (a > b && a > c ? z : x) / 6, (b >= a && b > c ? z : y) / 6); }
  boxes.set(key, g); return g;
};
const cyl = (r, h, s = 20) => new THREE.CylinderGeometry(r, r, h, s);
const add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
const group = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

function print(text, { size = 160, color = "#ffffff", weight = 700, w = 1024, h = 256, align = "center" } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  x.fillStyle = color; x.textBaseline = "middle"; x.textAlign = align; x.font = `${weight} ${size}px Hanken`; x.letterSpacing = `${-size * 0.03}px`;
  text.split("\n").forEach((l, i, a) => x.fillText(l, align === "left" ? 4 : w / 2, h / 2 + (i - (a.length - 1) / 2) * size * 1.12));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return M({ map: t, transparent: true, roughness: 0.6 });
}
function pattern(w, h, paint, base, rep = [1, 1]) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = base; x.fillRect(0, 0, w, h); paint(x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8; return t;
}

function relief(size, height, strength) {
  const h = new Float32Array(size * size), d = new Uint8Array(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x, y);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (a, b) => h[((b + size) % size) * size + ((a + size) % size)], n = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y - 1) - at(x, y + 1)) * strength, 1).normalize();
    d.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const wire = (points, r = 0.2) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((q) => V(...q))), 28, r, 10);

const GROUND = { rack: "#ffc043", disk: "#1a3587", change: "#f08a1d", limit: "#b8230f", evict: "#30373d", heal: "#94c2a8", fix: "#b9cdf5", again: "#ffc043" };

export async function setup() {
  await new FontFace("Hanken", "url(/site/fonts/hanken-grotesk-latin-wght-normal.woff2)", { weight: "100 900" }).load().then((f) => document.fonts.add(f));
  const data = Object.fromEntries(await Promise.all(["shared", "separate"].map(async (n) => [n, rows(await (await fetch(`/recordings/${n}.jsonl`)).text())])));
  const scene = new THREE.Scene(), rnd = THREE.MathUtils.seededRandom;
  scene.background = new THREE.Color("#888");
  const comb = (w, h, r) => pattern(w, h, (x) => { x.fillStyle = "#07090a"; for (let j = 0; j * r * 2.1 < h + r; j++) for (let i = 0; i * r * 2.42 < w + r; i++) { x.beginPath(); for (let k = 0; k < 6; k++) x.lineTo((i + (j % 2) / 2) * r * 2.42 + r * Math.sin((k * Math.PI) / 3), j * r * 2.1 + r * Math.cos((k * Math.PI) / 3)); x.fill(); } }, "#8d959b");
  const bumps = Array.from({ length: 128 * 128 }, (_, i) => rnd(i + 5000)), grain = relief(128, (x, y) => bumps[y * 128 + x] * 0.6 + bumps[(y >> 1) * 128 + (x >> 1)] * 0.4, 1.1), brush = relief(128, (x, y) => rnd(y + 90) * 0.8 + bumps[y * 128 + (x >> 4)] * 0.4, 0.5), soft = (k) => new THREE.Vector2(k, k);
  const traces = pattern(1024, 1024, (x) => { x.strokeStyle = "#2c8a78"; x.lineWidth = 3; x.lineCap = "round"; for (let i = 0; i < 260; i++) { let a = Math.round(rnd(i) * 64) * 16, b = Math.round(rnd(i + 900) * 64) * 16; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 3; k++) { const l = 32 + Math.round(rnd(i * 7 + k) * 8) * 16, d = Math.floor(rnd(i * 3 + k * 11) * 4); a += [l, 0, -l, l * 0.6][d]; b += [0, l, 0, l * 0.6][d]; x.lineTo(a, b); } x.stroke(); x.fillStyle = "#c9a25a"; x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); } }, "#0f5a4c", [2, 1.4]);
  const m = {
    ground: M({ color: "#fff", roughness: 0.92 }),
shell: M({ color: "#e3e6e8", metalness: 0.1, roughness: 0.42, normalMap: grain, normalScale: soft(0.22), clearcoat: 0.2, clearcoatRoughness: 0.35 }),
    tray: M({ color: "#c9ced2", metalness: 0.9, roughness: 0.38, normalMap: brush, normalScale: soft(0.35) }),
    graphite: M({ color: "#33383c", metalness: 0.55, roughness: 0.42, normalMap: grain, normalScale: soft(0.2) }), sled: M({ color: "#8f979d", metalness: 0.85, roughness: 0.34, normalMap: brush, normalScale: soft(0.3) }),
    vent: M({ map: comb(1080, 520, 15), roughness: 0.4, metalness: 0.5 }), grille: M({ map: comb(1320, 1080, 17), roughness: 0.4, metalness: 0.5 }),
    mask: M({ color: "#0f5a4c", roughness: 0.4 }), copper: M({ color: "#c87a48", metalness: 1, roughness: 0.24 }), white: M({ color: "#f1f1ec", roughness: 0.6 }),
    cableA: M({ color: "#f5891a", roughness: 0.5 }), cableB: M({ color: "#2458d6", roughness: 0.5 }), dataDark: M({ color: "#173b96", roughness: 0.5 }), baseDark: M({ color: "#747d85", roughness: 0.5 }), imageDark: M({ color: "#b95d06", roughness: 0.5 }),
    board: M({ map: traces, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    black: M({ color: "#17191b", roughness: 0.45 }), rubber: M({ color: "#0d0e0f", roughness: 0.8 }),
    steel: M({ color: "#cfd3d6", metalness: 1, roughness: 0.26, normalMap: brush, normalScale: soft(0.25) }), gold: M({ color: "#dba63f", metalness: 1, roughness: 0.25 }),
    glass: M({ color: "#ffffff", roughness: 0.02, transmission: 1, ior: 1.25, thickness: 0.2 }),
    data: M({ color: "#2458d6", roughness: 0.36, normalMap: grain, normalScale: soft(0.12), clearcoat: 0.45, clearcoatRoughness: 0.22 }), data2: M({ color: "#3f73ec", roughness: 0.36, normalMap: grain, normalScale: soft(0.12), clearcoat: 0.45, clearcoatRoughness: 0.22 }),
    base: M({ color: "#aab3ba", roughness: 0.32, clearcoat: 0.6 }), image: M({ color: "#f5891a", roughness: 0.28, clearcoat: 0.45, clearcoatRoughness: 0.22 }),
    web: M({ color: "#f3f4f2", roughness: 0.32, normalMap: grain, normalScale: soft(0.14), clearcoat: 0.45, clearcoatRoughness: 0.25 }), invoices: M({ color: "#1f9c6e", roughness: 0.32, normalMap: grain, normalScale: soft(0.14), clearcoat: 0.45, clearcoatRoughness: 0.25 }), store: M({ color: "#2458d6", roughness: 0.32, normalMap: grain, normalScale: soft(0.14), clearcoat: 0.45, clearcoatRoughness: 0.25 }),
    on: M({ color: "#0c1a10", emissive: "#25ff78", emissiveIntensity: 2.6 }), bad: M({ color: "#1a0c0c", emissive: "#ff1a0a", emissiveIntensity: 4 }), wait: M({ color: "#1a1204", emissive: "#ffb020", emissiveIntensity: 2.8 }), off: M({ color: "#1b1d1f", roughness: 0.4 }),
    limit: M({ color: "#200505", emissive: "#ff2a16", emissiveIntensity: 3 }), limitWhite: M({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1.6 }),
    crateA: M({ color: "#efece4", roughness: 0.5, normalMap: grain, normalScale: soft(0.3) }), crateB: M({ color: "#d23f0c", roughness: 0.46, normalMap: grain, normalScale: soft(0.3) }),
  };
  const names = { web: print("web", { size: 190, color: "#17191b" }), invoices: print("invoices", { size: 190 }), storage: print("storage", { size: 190 }) };

  const cyc = new THREE.Shape(); cyc.moveTo(320, 0); cyc.lineTo(-90, 0); cyc.absarc(-90, 110, 110, -Math.PI / 2, -Math.PI, true); cyc.lineTo(-200, 600); cyc.lineTo(-201, 600); cyc.lineTo(-201, -1); cyc.lineTo(320, -1);
  const room = add(scene, new THREE.ExtrudeGeometry(cyc, { depth: 1600, bevelEnabled: false, curveSegments: 48 }), m.ground); room.rotation.y = -Math.PI / 2; room.position.set(800, 0, 0);

  const screw = (g, x, y, z, r = 0.3) => { add(g, cyl(r, 0.16, 24).rotateX(Math.PI / 2), m.steel, x, y, z); add(g, cyl(r * 0.5, 0.18, 6).rotateX(Math.PI / 2), m.black, x, y, z + 0.01); };
  const code = pattern(256, 128, (x) => { x.fillStyle = "#17191b"; for (let i = 0; i < 40; i++) x.fillRect(18 + i * 5.5, 16, 1 + rnd(i + 40) * 3.4, 62); for (let i = 0; i < 9; i++) x.fillRect(18 + i * 25, 90, 15, 16); }, "#f3f2ec"), sticker = M({ map: code, roughness: 0.55 });
  const chassis = (g) => {
    add(g, box(47.4, U - 0.5, 60, 0.25), m.graphite, 0, U / 2, -30.4);
    for (const s of [-1, 1]) {
      add(g, box(2.2, U - 0.5, 0.7, 0.18), m.graphite, s * 23.9, U / 2, 0.1); for (const y of [1.5, U - 1.5]) screw(g, s * 24.3, y, 0.5);
      add(g, wire([[s * 23.3, 2.4, 0.3], [s * 23.3, 2.5, 1.7], [s * 23.3, 3.2, 2.1], [s * 23.3, U - 3.2, 2.1], [s * 23.3, U - 2.5, 1.7], [s * 23.3, U - 2.4, 0.3]], 0.26), m.steel);
    }
  };
  const lamp = (g, x, y, z, mat = m.on) => add(g, cyl(0.15, 0.14, 16).rotateX(Math.PI / 2), mat, x, y, z);
  const wide = (g, seed) => {
    chassis(g);
    for (let i = 0; i < 5; i++) {
      const x = -18.6 + i * 7.5;
      add(g, box(7.1, U - 1.5, 0.9, 0.16), m.sled, x, U / 2, 0.3); add(g, box(6.5, U - 2.1, 0.12, 0.1), m.graphite, x, U / 2, 0.76); add(g, new THREE.PlaneGeometry(5.7, 2.74), m.vent, x, U / 2 + 1.35, 0.835);
      add(g, box(5.7, 1.05, 0.75, 0.24), m.sled, x, 2.35, 1.1); add(g, box(1.5, 1.07, 0.77, 0.22), m.cableA, x - 2.12, 2.35, 1.12); add(g, new THREE.PlaneGeometry(1.7, 0.72), sticker, x + 0.6, 2.35, 1.485);
      lamp(g, x + 2.2, 3.65, 0.83); if (rnd(seed * 9 + i) > 0.45) lamp(g, x + 1.6, 3.65, 0.83, m.wait);
    }
    add(g, box(3.7, U - 1.5, 0.9, 0.16), m.sled, 20.5, U / 2, 0.3); add(g, box(2.6, 1.1, 0.2, 0.1), m.black, 20.5, 6.4, 0.78); for (let i = 0; i < 3; i++) lamp(g, 19.8 + i * 0.7, 6.4, 0.9); add(g, cyl(0.75, 0.3, 32).rotateX(Math.PI / 2), m.steel, 20.5, 4.2, 0.85); add(g, cyl(0.5, 0.34, 32).rotateX(Math.PI / 2), m.graphite, 20.5, 4.2, 0.86); for (const x of [19.9, 21.1]) add(g, box(0.75, 0.42, 0.1, 0.04), m.black, x, 2.4, 0.78);
  };
  const slim = (g, seed) => {
    chassis(g);
    for (let i = 0; i < 20; i++) {
      const x = -21.1 + i * 2.21;
      add(g, box(2.04, U - 1.5, 0.9, 0.12), m.sled, x, U / 2, 0.3); add(g, box(1.6, 3.9, 0.1, 0.05), m.black, x, 5.5, 0.74); for (let j = 0; j < 6; j++) add(g, box(1.6, 0.2, 0.26, 0.05), m.sled, x, 3.9 + j * 0.64, 0.8);
      add(g, box(1.35, 1.5, 0.6, 0.2), m.graphite, x, 2.35, 0.95); add(g, box(1.36, 0.34, 0.62, 0.1), m.cableA, x, 1.95, 0.96); lamp(g, x, 3.4, 0.79, rnd(seed * 31 + i) > 0.8 ? m.wait : m.on);
    }
  };
  const net = (g) => {
    chassis(g); add(g, box(45, U - 1.5, 0.6, 0.16), m.graphite, 0, U / 2, 0.2);
    for (let i = 0; i < 16; i++) for (const y of [2.9, 5.9]) { const x = -20.6 + i * 2.3 + (i > 7 ? 1.4 : 0); add(g, box(1.95, 1.75, 0.3, 0.1), m.steel, x, y, 0.5); add(g, box(1.5, 1.25, 0.32, 0.06), m.black, x, y, 0.52); lamp(g, x - 0.55, y + 1.12, 0.52, rnd(i * 3 + y) > 0.3 ? m.on : m.off); }
    add(g, new THREE.PlaneGeometry(3, 1.5), sticker, 20.4, 5.6, 0.51); for (const x of [19.4, 21.4]) { add(g, box(1.6, 1.4, 0.3, 0.1), m.steel, x, 2.9, 0.5); add(g, box(1.2, 0.95, 0.32, 0.05), m.black, x, 2.9, 0.52); }
    [[0, 5, 0], [2, 9, 1], [3, 6, 0], [7, 12, 1], [10, 14, 0], [11, 15, 1]].forEach(([a, b, k], n) => { const at = (i) => -20.6 + i * 2.3 + (i > 7 ? 1.4 : 0), xa = at(a), xb = at(b), mat = k ? m.cableB : m.cableA, ya = 5.9, yb = 2.9, mid = (xa + xb) / 2; for (const [x, y] of [[xa, ya], [xb, yb]]) add(g, box(1.3, 1, 1.5, 0.14), mat, x, y, 1.2); add(g, wire([[xa, ya, 1.8], [xa + 0.2, ya - 0.3, 3], [mid, 1.4 - (n % 3) * 0.7, 3.9 + (n % 2) * 0.6], [xb - 0.2, yb - 0.4, 3], [xb, yb, 1.8]], 0.26), mat); });
  };

  const tank = (p, z, white) => {
    const g = group(p, 0, 0, z);
    add(g, box(W + 2.4, 0.8, D + 1.8, 0.25), m.black, 0, 0.4, 0);
    for (const s of [-1, 1]) {
      add(g, box(1.1, H + 1.3, D + 1.8, 0.3), m.steel, s * (W / 2 + 0.65), H / 2 + 0.75, 0);
      for (const z2 of [-1, 1]) for (const y of [1.6, H + 0.2]) add(g, cyl(0.32, 0.16, 24).rotateZ(Math.PI / 2), m.black, s * (W / 2 + 1.24), y, z2 * 3.6);
      add(g, box(W + 0.2, H, 0.24, 0.05), m.glass, 0, H / 2 + 0.8, s * (D / 2 + 0.24));
      add(g, box(W + 0.2, 0.22, 0.4, 0.08), m.steel, 0, H + 0.9, s * (D / 2 + 0.24)); add(g, box(W + 0.2, 0.3, 0.46, 0.08), m.steel, 0, 0.92, s * (D / 2 + 0.28)); for (let i = 0; i <= 20; i++) add(g, box(i % 5 ? 0.07 : 0.12, i % 5 ? 0.28 : 0.5, 0.05, 0.01), m.white, -W / 2 + i * (W / 20) * 0.998, i % 5 ? 0.55 : 0.5, s * (D / 2 + 0.9));
    }
    const x = -W / 2 + W * 0.85, mat = white ? m.limitWhite : m.limit;
    for (const s of [-1, 1]) add(g, box(0.22, H + 0.6, 0.14, 0.05), mat, x, H / 2 + 0.9, s * (D / 2 + 0.52));
    add(g, box(0.22, 0.14, D + 1.2, 0.05), mat, x, H + 1.2, 0);
    return g;
  };
  const w = (CELL / TOTAL) * W, at = (i) => -W / 2 + w * (i + 0.5);
  const DARK = new Map([[m.data, m.dataDark], [m.data2, m.dataDark], [m.base, m.baseDark], [m.image, m.imageDark]]), LIT = new Map([[m.dataDark, m.data2], [m.baseDark, m.white], [m.imageDark, m.white]]);
  const col = (p, mat, i = 0) => {
    const g = group(p), h = H / 2 - 0.16, d = D / 2 - 0.14;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const own = typeof mat === "function" ? mat(i, a, b) : mat, dark = DARK.get(own), y = 0.82 + H / 4 + a * (H / 2 - 0.05), z = (b - 0.5) * (D / 2 - 0.02), f = z + (b ? 1 : -1) * (d / 2);
      add(g, box(w - 0.07, h, d, 0.13, 4), own, 0, y, z);
      add(g, box(w * 0.62, h * 0.44, 0.05, 0.02), dark, 0, y - h * 0.16, f); add(g, box(w * 0.44, h * 0.1, 0.07, 0.02), LIT.get(dark), 0, y - h * 0.02, f); for (let k = 0; k < 3; k++) add(g, box(w * 0.62, 0.07, 0.07, 0.02), dark, 0, y + h * 0.23 + k * 0.17, f);
      if (a) { add(g, box(w * 0.6, 0.05, d * 0.5, 0.02), dark, 0, y + h / 2, z); for (let k = 0; k < 4; k++) add(g, box(w * 0.5, 0.09, 0.1, 0.03), own, 0, y + h / 2, z - d * 0.15 + k * d * 0.1); }
    }
    return g;
  };
  const blueMat = (i, a, b) => ((i * 7 + a * 3 + b * 5) % 4 ? m.data : m.data2);
  const fill = (p, z = 0) => ({ grey: Array.from({ length: GREY }, (_, i) => { const g = col(p, m.base); g.position.set(at(i), 0, z); return g; }), blue: Array.from({ length: BLUE }, (_, i) => col(p, blueMat, i)), orange: Array.from({ length: 11 }, () => col(p, m.image)) });
  let rest = 0;
  const pour = (list, now, start, offset, z, high = 15) => { const n = Math.max(0, start - now.free) / CELL; list.forEach((g, i) => { const q = Math.min(1, Math.max(0, n - i)), p = q > 0.03 ? Math.max(q, rest) : q; g.visible = p > 0.03; g.position.set(at(offset + i), (1 - step(p)) * high, z); }); };

  const KINDS = ["store", "web", "web", "web", "web", "web", "invoices", "invoices", "invoices", "invoices"], slot = (i) => -19.35 + i * 4.3;
  const pod = (p, kind) => {
    const g = group(p);
    const body = m[kind];
    add(g, box(3.3, 6.1, 7, 0.42, 6), body, 0, 5.75, 0); add(g, box(3.12, 0.4, 6.82, 0.1), m.black, 0, 2.62, 0); add(g, box(3.3, 2.1, 7, 0.36, 6), body, 0, 1.48, 0);
    add(g, box(2.7, 1, 6.2, 0.06), m.mask, 0, 0.1, 0); for (const x of [-1.37, 1.37]) for (let j = 0; j < 13; j++) add(g, box(0.05, 0.75, 0.3, 0.02), m.gold, x, 0, -2.76 + j * 0.46); for (let j = 0; j < 6; j++) add(g, box(0.28, 0.75, 0.05, 0.02), m.gold, -1.1 + j * 0.44, 0, 3.12);
    for (const x of [-1, 1]) { for (let j = 0; j < 7; j++) add(g, box(0.08, 3.6, 0.3, 0.03), m.black, x * 1.64, 5.7, -2.1 + j * 0.7); for (const z of [-2.8, 2.8]) add(g, cyl(0.22, 0.1, 18).rotateZ(Math.PI / 2), m.steel, x * 1.66, 1.5, z); }
    const fresh = add(g, box(3.4, 1.2, 7.1, 0.35, 5), m.image, 0, 8.3, 0);
    add(g, box(2.3, 2.1, 0.2, 0.35, 5), m.steel, 0, 6.3, 3.46); add(g, box(2, 1.8, 0.24, 0.28, 5), m.black, 0, 6.3, 3.48);
    const led = add(g, cyl(0.48, 0.2, 32).rotateX(Math.PI / 2), m.on, 0, 6.3, 3.58);
    const label = add(g, new THREE.PlaneGeometry(4.2, 1.05), names[kind === "store" ? "storage" : kind], 0, 3.05, 3.56); label.rotation.z = Math.PI / 2;
    const top = add(g, new THREE.PlaneGeometry(6, 1.5), names[kind === "store" ? "storage" : kind], 0, 8.86, 0); top.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    return { g, led, fresh, kind, top };
  };
  const tray = (p, second) => {
    const g = group(p);
    add(g, box(48, 0.5, 62, 0.12), m.tray, 0, 0.25, 0);
    for (const s of [-1, 1]) { add(g, box(0.36, 5.2, 61.4, 0.1), m.tray, s * 23.8, 2.7, 0); add(g, box(1.1, 0.3, 61.4, 0.1), m.tray, s * 23.45, 5.25, 0); add(g, box(0.5, 1.5, 58, 0.15), m.steel, s * 24.15, 2.6, -1.4); for (let i = 0; i < 9; i++) add(g, cyl(0.3, 0.1, 18).rotateZ(Math.PI / 2), m.black, s * 23.6, 3.7, -27 + i * 6.7); }
    add(g, box(48, 5.2, 0.36, 0.1), m.tray, 0, 2.7, -31); add(g, box(48, 0.3, 1.1, 0.1), m.tray, 0, 5.25, -30.65);
    for (let i = 0; i < 4; i++) { add(g, box(5.4, 3.4, 0.2, 0.1), m.black, -17 + i * 6.4, 2.7, -30.8); add(g, new THREE.TorusGeometry(1.4, 0.16, 10, 32), m.steel, -17 + i * 6.4, 2.7, -30.66); }
    add(g, box(44, 0.36, 32, 0.08), m.mask, 0, 0.85, -11.5); const face = add(g, new THREE.PlaneGeometry(43.8, 31.8), m.board, 0, 1.04, -11.5); face.rotation.x = -Math.PI / 2;
    add(g, box(48, 3.5, 0.9, 0.22), m.graphite, 0, 1.95, 31); add(g, box(47.6, 0.16, 0.2, 0.05), m.steel, 0, 3.45, 31.42);
    for (const s of [-1, 1]) { screw(g, s * 22.9, 2, 31.46, 0.36); add(g, wire([[s * 20.9, 1.1, 31.4], [s * 20.9, 1.1, 32.6], [s * 20.9, 2, 33], [s * 20.9, 2.9, 32.6], [s * 20.9, 2.9, 31.4]], 0.2), m.steel); }
    for (let i = 0; i < 26; i++) add(g, box(0.5, 1.7, 0.1, 0.05), m.black, -17.5 + i * 0.95, 1.95, 31.44);
    const alarm = add(g, box(3.6, 0.8, 0.3, 0.16), m.on, 16.6, 2, 31.45);
    for (const z of [6.9, 16.7]) add(g, box(42, 0.5, 0.5, 0.1), m.steel, 0, 0.75, z); for (let i = 0; i < 9; i++) for (const z of [9.4, 14.2]) add(g, cyl(0.42, 0.06, 24), m.black, -18 + i * 4.5, 0.52, z);
    for (let i = 0; i < 54; i++) { const x = -20.5 + rnd(i) * 41, z = i % 2 ? 0.4 + rnd(i + 60) * 3 : -14.6 + rnd(i + 60) * 3.4; if (i % 6 === 0) { add(g, cyl(0.42, 1.2, 24), m.graphite, x, 1.6, z); add(g, cyl(0.4, 0.04, 24), m.steel, x, 2.22, z); } else if (i % 6 === 1) { add(g, box(1.7, 0.3, 1.7, 0.05), m.black, x, 1.2, z); for (let k = 0; k < 6; k++) add(g, box(2.1, 0.08, 0.12, 0.02), m.steel, x, 1.1, z - 0.65 + k * 0.26); } else { add(g, box(0.62, 0.24, 0.34, 0.04), m.black, x, 1.15, z); for (const s of [-1, 1]) add(g, box(0.14, 0.26, 0.36, 0.03), m.steel, x + s * 0.3, 1.15, z); } }
    for (let i = 0; i < 5; i++) {
      const x = -16 + i * 8; add(g, box(6, 0.7, 6.4, 0.1), m.black, x, 1.35, -21); add(g, box(5.4, 0.5, 5.8, 0.1), m.copper, x, 1.9, -21);
      for (let j = 0; j < 15; j++) add(g, box(5.4, 2.9, 0.1, 0.03), m.steel, x, 3.6, -23.7 + j * 0.386); for (const dx of [-1.5, 0, 1.5]) add(g, cyl(0.28, 6.1, 18).rotateX(Math.PI / 2), m.copper, x + dx, 3.9, -21);
      if (i < 4) for (let k = 0; k < 3; k++) { add(g, box(0.34, 0.6, 9.4, 0.06), m.black, x + 3.4 + k * 0.6, 1.3, -21); add(g, box(0.16, 2.1, 8.8, 0.03), m.mask, x + 3.4 + k * 0.6, 2.3, -21); for (let n = 0; n < 5; n++) add(g, box(0.34, 1.2, 1.2, 0.04), m.black, x + 3.4 + k * 0.6, 2.4, -24.2 + n * 1.6); }
    }
    for (const [k, mat] of [m.cableA, m.cableB, m.black].entries()) add(g, wire([[-21.9 + k * 0.5, 1.4, 3], [-22.4 + k * 0.5, 2.6, 6], [-22.6 + k * 0.5, 1.4, 11], [-22.5 + k * 0.5, 1.3, 16], [-22 + k * 0.4, 2.2, 18.6]], 0.2), mat);
    KINDS.forEach((_, i) => { add(g, box(3.8, 1, 7.8, 0.15), m.black, slot(i), 1.45, -5); add(g, box(2.8, 0.2, 6.4, 0.05), m.gold, slot(i), 1.92, -5); });
    const one = group(g, 0, 0.6, 0), a = tank(one, 23.4), b = second ? tank(one, 11.8) : null, blocks = fill(one, 23.4);
    const pods = KINDS.map((k, i) => ({ ...pod(g, k), x: slot(i) }));
    return { g, alarm, blocks, a, b, pods };
  };
  const seat = (p) => { p.g.visible = true; p.g.scale.setScalar(1); p.g.position.set(p.x, 2, -5); p.g.rotation.set(0, 0, 0); p.led.material = m.on; p.fresh.visible = false; p.top.position.y = 8.86; };

  const sets = {};
  {
    const g = group(scene), N = 9; sets.rack = g;
    for (const x of [-27, 27]) for (const z of [-1.4, -58]) { add(g, box(3.4, N * U + 8, 3.4, 0.4), m.shell, x, (N * U + 8) / 2, z); if (z > -5) for (let i = 0; i < 30; i++) { add(g, box(1, 1, 0.3, 0.08), m.black, x, 5.5 + i * 2.7, z + 1.62); if (i % 3 === 0) add(g, box(0.5, 0.12, 0.1, 0.02), m.graphite, x + (x > 0 ? 1.1 : -1.1), 5.5 + i * 2.7, z + 1.7); } }
    add(g, box(57.4, 3.4, 61, 0.5), m.shell, 0, N * U + 8, -29.7); add(g, box(57.4, 3.4, 61, 0.5), m.shell, 0, 1.7, -29.7);
    const units = Array.from({ length: N }, (_, i) => group(g, 0, 4 + i * U, 0));
    units.forEach((u, i) => { if (i !== 5) [wide, slim, wide, slim, wide, null, slim, net, wide][i](u, i); });
    const t = tray(units[5]); t.g.position.y = 0.8; t.blocks.orange.forEach((o) => { o.visible = false; }); t.blocks.blue.forEach((b, i) => b.position.set(at(GREY + i), 0, 23.4)); t.pods.forEach((p, i) => { seat(p); if (i === 5) p.g.visible = false; });
    sets.rack.run = (p) => { t.g.position.z = mix(-31, 26, ramp(p, 0.05, 0.85)); };
  }
  {
    const g = group(scene); sets.disk = g; tank(g, 0); const f = fill(g);
    const label = (text, x, w2, color = "#ffffff") => { const o = add(g, new THREE.PlaneGeometry(w2, w2 / 4), print(text, { size: 150, color }), x, 0.06, 8.6); o.rotation.x = -Math.PI / 2; return o; };
    label("images", at(1.5), 7.4); label("storage", at(GREY + BLUE / 2 - 0.5), 13); label("free", at(35.2), 9);
    f.orange.forEach((o) => { o.visible = false; });
    sets.disk.run = (p) => { [...f.grey, ...f.blue].forEach((c, i) => { const k = ramp(p, i * 0.022, i * 0.022 + 0.22); c.visible = k > 0.01; c.position.set(at(i), (1 - k) * 9, 0); c.scale.setScalar(Math.max(0.05, Math.min(1, k * 2.5))); c.rotation.z = (1 - k) * 0.5 * (i % 2 ? 1 : -1); }); };
  }
  {
    const g = group(scene); sets.change = g;
    const paint = (text, color, base, seed) => {
      const c = document.createElement("canvas"); c.width = 2100; c.height = 1400; const x = c.getContext("2d"); x.fillStyle = base; x.fillRect(0, 0, 2100, 1400);
      for (let i = 0; i < 260; i++) { const a = rnd(seed + i) * 2100, b = rnd(seed + i + 400) * 1400, l = 40 + rnd(seed + i + 800) * 420, k = x.createLinearGradient(0, b, 0, b + l); k.addColorStop(0, "rgba(60,20,0,.13)"); k.addColorStop(1, "rgba(60,20,0,0)"); x.fillStyle = k; x.fillRect(a, b, 2 + rnd(i) * 9, l); }
      x.fillStyle = color; x.textAlign = "center"; x.textBaseline = "middle"; const [tag, size] = text.split("\n");
      x.font = "760 330px Hanken"; x.letterSpacing = "-12px"; x.fillText(tag, 1050, 560); x.font = "640 230px Hanken"; x.fillText(size, 1050, 890); x.font = "650 92px Hanken"; x.letterSpacing = "0px"; x.textAlign = "right"; x.fillText("python", 1985, 150);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return M({ map: t, roughness: 0.48 });
    };
    const wall = (L, h, depth, n) => {
      const line = [[-L / 2, 0]], q = L / n; for (let i = 0; i < n; i++) { const a = -L / 2 + i * q; line.push([a + q * 0.32, 0], [a + q * 0.5, -depth], [a + q * 0.82, -depth], [a + q, 0]); }
      const pos = [], uv = []; for (let i = 0; i < line.length - 1; i++) { const [a, za] = line[i], [b, zb] = line[i + 1]; for (const [x, y, z] of [[a, 0, za], [b, 0, zb], [b, h, zb], [a, 0, za], [b, h, zb], [a, h, za]]) { pos.push(x, y, z); uv.push(x / L + 0.5, y / h); } }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
    };
    const crate = (s, mat, text, color, base, n) => {
      const c = group(g), L = s * 1.5, u = s / 10, side = paint(text, color, base, n * 50);
      add(c, box(L - u * 1.6, s - u * 0.4, s - u * 1.6, 0.05), mat, 0, s / 2, 0);
      for (const z of [-1, 1]) { const o = add(c, wall(L - u * 1.1, s - u * 1.3, u * 0.24, n), side, 0, u * 0.75, z * (s / 2 - u * 0.12)); if (z < 0) o.rotation.y = Math.PI; }
      const end = add(c, wall(s - u * 1.1, s - u * 1.3, u * 0.32, Math.round(n / 1.6)), mat, L / 2 - u * 0.12, u * 0.75, 0); end.rotation.y = Math.PI / 2;
      for (const z of [-1, 1]) { add(c, box(u * 0.2, s - u * 1.6, s / 2 - u * 0.75, u * 0.05), mat, -L / 2 + u * 0.25, s / 2, z * (s / 4 - u * 0.2)); for (const k of [0.28, 0.72]) { const z2 = z * (s / 2 - u * 0.6) * k; add(c, cyl(u * 0.12, s - u * 1.2, 18), m.steel, -L / 2, s / 2, z2); for (const y of [0.12, 0.5, 0.88]) add(c, box(u * 0.26, u * 0.3, u * 0.5, u * 0.05), m.steel, -L / 2, s * y, z2); add(c, box(u * 0.14, u * 0.22, u * 1.3, u * 0.05), m.steel, -L / 2 - u * 0.16, s * 0.4, z2 - u * 0.5); } }
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        add(c, box(u * 0.8, s - u, u * 0.8, u * 0.12), mat, x * (L / 2 - u * 0.35), s / 2, z * (s / 2 - u * 0.35));
        for (const y of [0, 1]) { const Y = y ? s - u * 0.42 : u * 0.42; add(c, box(u * 1.25, u * 0.9, u * 1.15, u * 0.12), mat, x * (L / 2 - u * 0.5), Y, z * (s / 2 - u * 0.45)); add(c, new THREE.CapsuleGeometry(u * 0.17, u * 0.3, 6, 20).rotateZ(Math.PI / 2), m.rubber, x * (L / 2 - u * 0.5), Y, z * (s / 2 + u * 0.02)); add(c, new THREE.CapsuleGeometry(u * 0.17, u * 0.25, 6, 20).rotateX(Math.PI / 2), m.rubber, x * (L / 2 + u * 0.02), Y, z * (s / 2 - u * 0.45)); }
      }
      for (const z of [-1, 1]) { add(c, box(L - u * 2, u * 0.6, u * 0.55, u * 0.08), mat, 0, s - u * 0.42, z * (s / 2 - u * 0.24)); add(c, box(L - u * 2, u * 0.75, u * 0.55, u * 0.08), mat, 0, u * 0.45, z * (s / 2 - u * 0.24)); for (const x of [-1, 1]) add(c, box(u * 1.7, u * 0.5, u * 0.2, u * 0.05), m.rubber, x * L * 0.17, u * 0.42, z * (s / 2 - u * 0.03)); }
      for (const x of [-1, 1]) for (const y of [u * 0.42, s - u * 0.42]) add(c, box(u * 0.55, u * 0.6, s - u * 1.8, u * 0.08), mat, x * (L / 2 - u * 0.24), y, 0);
      return c;
    };
    const small = crate(9.2, m.crateA, "3.13-alpine\n71 MB", "#17191b", "#efece4", 13), big = crate(9.2 * Math.cbrt(1136 / 71), m.crateB, "3.13\n1,136 MB", "#ffffff", "#d23f0c", 22);
    sets.change.run = (p) => {
      const land = 0.52, k = Math.min(1, p / land), after = Math.max(0, p - land), shake = Math.exp(-after * 16) * (after > 0 ? 1 : 0);
      big.position.set(8, 62 * (1 - k * k) + Math.abs(Math.sin(after * 26)) * shake * 2.2, -6); big.rotation.set(0, -0.32, (1 - k) * 0.22);
      small.position.set(-23, Math.abs(Math.sin(Math.min(1, after / 0.22) * Math.PI)) * 5, 7); small.rotation.set(0, 0.35 + ramp(after, 0, 0.25) * 0.2, Math.sin(Math.min(1, after / 0.22) * Math.PI) * 0.16);
    };
  }
  {
    const g = group(scene); sets.limit = g; tank(g, 0, true); const f = fill(g); f.blue.forEach((b, i) => b.position.set(at(GREY + i), 0, 0));
    const t = add(g, new THREE.PlaneGeometry(9, 2.25), print("85% full", { size: 170 }), at(35.2) - 0.4, 0.06, 7.6); t.rotation.x = -Math.PI / 2;
    sets.limit.run = (p, now) => pour(f.orange, now, data.shared[0][1], GREY + BLUE, 0, 24);
  }
  let climb = 40;
  const OUT = { 5: 56, 8: 62, 6: 66, 9: 70, 7: 72 }, SPIN = { 5: [-0.5, 0.7, 0.35], 6: [0.5, -0.5, 0.3], 7: [-0.4, -0.6, -0.45], 8: [0.45, 0.6, -0.3], 9: [-0.5, 0.4, -0.5] }, DRIFT = { 5: -9, 6: -2, 7: 3, 8: 6, 9: 12 };
  {
    const T = tray(scene), g = T.g; sets.evict = g; T.blocks.blue.forEach((b, i) => b.position.set(at(GREY + i), 0, 23.4)); T.alarm.material = m.bad;
    sets.evict.run = (p, now, t) => {
      pour(T.blocks.orange, now, data.shared[0][1], GREY + BLUE, 23.4);
      T.pods.forEach((q, i) => {
        seat(q); if (!i) return; if (i === 5) { q.fresh.visible = true; q.led.material = m.wait; q.top.position.y = 8.94; }
        if (OUT[i]) { if (t > OUT[i] - 1.4) q.led.material = m.bad; const k = Math.max(0, (t - OUT[i]) / 12); q.g.position.y += climb * k ** 1.2; q.g.position.x += DRIFT[i] * k; q.g.position.z += k * 14; q.g.rotation.set(...SPIN[i].map((a) => a * 2.3 * k)); q.g.visible = k < (climb < 40 ? 1.5 : 1.9); q.g.scale.setScalar(Math.min(1, Math.max(0.05, ((climb < 40 ? 1.5 : 1.9) - k) * 4))); }
        else { const k = ramp(t, 57 + i * 0.4, 60 + i * 0.6); if (t > 57) q.led.material = m.off; q.g.scale.setScalar(Math.max(0.01, 1 - k)); q.g.visible = k < 0.97; }
      });
    };
  }
  {
    const T = tray(scene), g = T.g; sets.heal = g; T.blocks.blue.forEach((b, i) => b.position.set(at(GREY + i), 0, 23.4));
    sets.heal.run = (p, now) => { pour(T.blocks.orange, now, data.shared[0][1], GREY + BLUE, 23.4, 26); T.alarm.material = now.pressure ? m.bad : m.on; T.pods.forEach((q, i) => { seat(q); q.g.visible = !i; }); };
  }
  {
    const T = tray(scene, true), g = T.g; sets.fix = g; T.blocks.orange.forEach((o) => { o.visible = false; });
    sets.fix.run = (p) => {
      T.b.position.x = (1 - ramp(p, 0, 0.24)) * 78;
      T.blocks.blue.forEach((b, i) => { const k = ramp(p, 0.22 + i * 0.013, 0.4 + i * 0.013); b.position.set(mix(at(GREY + i), at(i), k), Math.sin(Math.PI * k) * 14, mix(23.4, 11.8, k)); });
      T.pods.forEach((q, i) => { seat(q); if (i) { const k = ramp(p, 0.62 + i * 0.02, 0.78 + i * 0.024); q.g.visible = k > 0.01; q.g.position.y += (1 - k) * 13; q.g.scale.setScalar(Math.max(0.05, Math.min(1, k * 2.5))); } });
    };
  }
  {
    const T = tray(scene, true), g = T.g; sets.again = g; T.blocks.blue.forEach((b, i) => b.position.set(at(i), 0, 11.8));
    sets.again.run = (p, now, t) => { pour(T.blocks.orange, now, data.separate[0][1], GREY, 23.4, 20); T.pods.forEach((q, i) => { seat(q); if (q.kind === "web") { const swap = 37 + (i - 1) * 0.9; q.fresh.visible = t > swap; q.top.position.y = t > swap ? 8.94 : 8.86; if (t > 2 && t < swap) q.led.material = m.wait; } }); };
  }

  const VIEWS = {
    rack: { l: [[[-70, 62, 170], [-26, 70, 215]], [[0, 44, -6], [0, 45, 0]], 31, 0.2, 0.045], s: [[[-100, 70, 300], [-60, 90, 320]], [[0, 44, -6], [0, 44, 0]], 31, 0, 0.215] },
    disk: { l: [[[-10, 36, 74], [8, 32, 70]], [[0, 5, 2], [0, 5, 2]], 26, 0, 0.13], s: [[[-46, 66, 112], [-30, 62, 120]], [[0, 4, 2], [0, 4, 2]], 41, 0, 0.17] },
    change: { l: [[[-26, 22, 96], [-16, 26, 100]], [[0, 12, 0], [0, 12, 0]], 32, 0, 0.14], s: [[[-34, 40, 170], [-20, 44, 174]], [[-3, 12, 0], [-3, 12, 0]], 42, 0, 0.14] },
    limit: { l: [[[34, 26, 54], [22, 36, 62]], [[0, 4, 0], [0, 4, 0]], 33, 0.08, 0.09], s: [[[66, 56, 94], [48, 68, 100]], [[0, 4, 0], [0, 4, 0]], 45, 0, 0.09] },
    evict: { l: [[[-34, 30, 92], [-18, 24, 100]], [[0, 5, 4], [0, 5, 4]], 42, 0.15, 0.25], s: [[[-54, 56, 158], [-32, 48, 168]], [[0, 5, 4], [0, 5, 4]], 44, 0, 0.18] },
    heal: { l: [[[-6, 104, 58], [6, 112, 46]], [[0, 0, 0], [0, 0, 0]], 36, 0.19, 0], s: [[[-10, 176, 106], [10, 188, 84]], [[0, 0, 0], [0, 0, 0]], 33, 0, 0.13] },
    fix: { l: [[[52, 48, 88], [38, 58, 88]], [[0, 3, 2], [0, 3, 2]], 38, -0.115, 0.1], s: [[[78, 92, 146], [60, 104, 146]], [[0, 3, 2], [0, 3, 2]], 42, 0, 0.14] },
    again: { l: [[[-46, 40, 92], [-56, 52, 104]], [[0, 3, 2], [0, 3, 2]], 33, 0, 0.14], s: [[[-68, 84, 152], [-78, 96, 160]], [[0, 3, 2], [0, 3, 2]], 41, 0, 0.14] },
  };
  const LIGHT = { evict: 2, disk: 1.6 };
  function pose(f, size) {
    const { scene: s, p, t } = find(f), now = s.run ? read(data[s.run], t) : null, v = VIEWS[s.id][size], k = step(p);
    for (const [id, g] of Object.entries(sets)) if (id === s.id) scene.add(g); else scene.remove(g);
    m.ground.color.set(GROUND[s.id]); scene.background.set(GROUND[s.id]); scene.environmentIntensity = LIGHT[s.id] ?? 1.4;
    rest = ramp(p, 0.88, 1); climb = size === "s" ? 26 : 40;
    sets[s.id].run(p, now, t);
    return { fov: v[2], eye: V(...v[0][0]).lerp(V(...v[0][1]), k), look: V(...v[1][0]).lerp(V(...v[1][1]), k), up: V(0, 1, 0), shift: v[3], rise: v[4] };
  }
  const count = () => Object.fromEntries(Object.entries(sets).map(([id, g]) => { let n = 0, k = 0; g.traverse((o) => { if (o.isMesh) { k++; n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } }); return [id, [k, Math.round(n)]]; }));
  return { scene, pose, count };
}
