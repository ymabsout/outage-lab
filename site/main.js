import { FPS, SCENES, find, read } from "./timeline.js";
import data from "./data.js";

const upright = matchMedia("(max-aspect-ratio: 1/1)"), still = matchMedia("(prefers-reduced-motion: reduce)");

const REST = 1400, stages = [];
let paused = false;

function stage(scene) {
  const view = document.querySelector(`#${scene.id} .view`), free = view.querySelector("[data-free]"), evicted = view.querySelector("[data-evicted]");
  let video, button, timer, film, running = false, broken = false;
  const base = `films/${upright.matches ? "s" : "l"}/${scene.id}`;

  const count = (seconds) => {
    if (!free && !evicted) return;
    const now = read(data[scene.run], find(scene.first + Math.min(scene.frames - 1, seconds * FPS)).t);
    if (free) free.textContent = `${Math.round((100 * now.free) / data.total)}%`;
    if (evicted) evicted.textContent = now.evicted;
  };
  const giveUp = () => { broken = true; running = false; clearTimeout(timer); video.remove(); button.remove(); count(Infinity); };
  const follow = () => { if (!running || paused) return; count(video.currentTime); requestAnimationFrame(follow); };
  const go = () => { if (running && !paused && !broken && video.src) video.play().then(follow, (e) => { if (e.name !== "AbortError") giveUp(); }); };

  const again = () => {
    if (!running || paused) return;
    video.classList.add("gone");
    video.currentTime = 0;
    video.addEventListener("seeked", () => { requestAnimationFrame(() => video.classList.remove("gone")); go(); }, { once: true });
  };
  const fetchFilm = () => {
    if (film || broken) return;
    film = new AbortController();
    fetch(`${base}.mp4`, { signal: film.signal }).then((r) => (r.ok ? r.blob() : Promise.reject(r))).then((b) => { video.src = URL.createObjectURL(b); go(); }).catch((e) => { if (e.name !== "AbortError") giveUp(); });
  };
  const drop = () => { if (film && !video.src) { film.abort(); film = undefined; } };
  const load = () => {
    if (video) return fetchFilm();
    video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", poster: `${base}-first.webp` });
    video.setAttribute("aria-hidden", "true");
    video.addEventListener("ended", () => { count(Infinity); timer = setTimeout(again, REST); });
    video.addEventListener("error", giveUp);
    button = Object.assign(document.createElement("button"), { type: "button", className: "pause", textContent: paused ? "Play" : "Pause" });
    button.addEventListener("click", () => { paused = !paused; stages.forEach((s) => s.sync()); });
    view.querySelector("picture").after(video);
    view.append(button);
    count(0);
    fetchFilm();
  };
  const enter = () => { load(); if (running || broken) return; running = true; go(); };
  const leave = () => { if (!running) return; running = false; clearTimeout(timer); video.pause(); video.classList.remove("gone"); video.currentTime = 0; count(0); };
  const sync = () => {
    if (!video || broken) return;
    button.textContent = paused ? "Play" : "Pause";
    if (paused) { clearTimeout(timer); video.pause(); } else if (video.ended) again(); else go();
  };

  const watch = (margin, act) => new IntersectionObserver((entries) => act(entries.at(-1).isIntersecting), { rootMargin: margin }).observe(view);
  upright.addEventListener("change", () => { if (video && !broken) giveUp(); });
  watch("100% 0px", (on) => { if (on) load(); else drop(); });
  watch("-45% 0px", (on) => { if (on) enter(); });
  watch("0px", (on) => { if (!on) leave(); });
  return { sync };
}

if (!still.matches) stages.push(...SCENES.map(stage));

const copy = document.querySelector(".copy");
copy.hidden = !navigator.clipboard;
copy.addEventListener("click", async () => {
  const text = [...document.querySelectorAll(".shell .ln")].map((l) => l.textContent.replace(/\s+#.*/, "")).join("\n");
  copy.textContent = await navigator.clipboard.writeText(text).then(() => "Copied", () => "Select the text to copy it");
  setTimeout(() => { copy.textContent = "Copy the commands"; }, 2000);
});
