import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { promisify } from "node:util";
import { FPS, SCENES } from "../timeline.js";

const run = promisify(execFile), sharp = createRequire(createRequire(process.env.TOOLS).resolve("next/package.json"))("sharp");
const [, , from, to, crf] = process.argv, name = (n) => `${String(n).padStart(3, "0")}.webp`;
await mkdir(to, { recursive: true });
for (const { id, first, frames } of SCENES) {
  await run(process.env.FFMPEG ?? "ffmpeg", ["-y", "-v", "error", "-framerate", FPS, "-start_number", first, "-i", path.join(from, "%03d.webp"), "-frames:v", frames, "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-x264-params", "aq-mode=3", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", path.join(to, `${id}.mp4`)].map(String));
  for (const [part, n] of [["first", first], ["last", first + frames - 1]]) await sharp(path.join(from, name(n))).webp({ quality: 86, effort: 6 }).toFile(path.join(to, `${id}-${part}.webp`));
}
