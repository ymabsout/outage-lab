# Notes

- **Why a loop device.** kind nodes share the disk of the Docker host, so no node can fill up alone. A 6 GB ext4 file mounted inside one node gives the kubelet a real filesystem to measure.
- **Why the kubelet settings change.** kind turns disk eviction off. The lab puts back the Kubernetes defaults on that node: 10% free for the node, 15% for images, image clean-up from 85% used.
- **One value is shorter than the default.** `evictionPressureTransitionPeriod` is 30 s instead of 5 min, so the end of the outage fits in a few minutes.
- **The storage pod is never evicted.** It has the `system-node-critical` priority, as storage systems usually do. Its data is on the node, so evicting it would free nothing.
- **The disruption budget does not help.** `web` has a PodDisruptionBudget. The kubelet ignores it when a node is short of disk.
- **The order of evictions varies** between runs, and so does the number. The tests check that both apps are hit, not how many pods.
- **Simplified:** `storage` is one pod with one large file, standing in for a replicated storage system.

## The site

- **Eight scenes, one per section.** `site/timeline.js` lists them. The scenes that show a run follow its recording, second by second, and so do the numbers on the page.
- **Quoted code is real.** `site/build.mjs` copies lines out of the repository and fails if one of them no longer exists.
- **Colours:** blue is storage, grey the images already there, orange the new image, green `invoices`, white `web`. An orange cap marks a pod running the new image.
- **Pictures** are drawn by `site/3d` in Chrome with three.js and a path tracer. `site/3d/.cache` must hold `node_modules` (three, three-gpu-pathtracer, three-mesh-bvh) and `oidn` (oidn-webgpu, oidn-weights), and `TOOLS` a `package.json` whose project has `puppeteer-core` and `next`.
  1. `node 3d/shoot.mjs l 0-511 1920x1080 14 3d/.cache/final/l 95`, then `s` at `1080x1920`. Use `rough` instead of `14` for a preview.
  2. `node 3d/film.mjs 3d/.cache/final/l films/l 23`, then `s`. It needs `ffmpeg`, or its path in `FFMPEG`.
- **Each scene loops** from the moment it reaches the middle of the screen, with a short rest on its last picture, and starts again when you come back to it. Its film starts to load one screen earlier and plays once it is complete, so it never stalls. Scrolling well past it cancels an unfinished download. The Pause button stops them all.
- **Without motion or without JavaScript**, or if a film cannot play, each scene shows its last picture.
- **Hosting:** Vercel, with the settings in `vercel.json`.
- **Fonts:** Hanken Grotesk and JetBrains Mono, SIL Open Font License, included in `site/fonts`.
