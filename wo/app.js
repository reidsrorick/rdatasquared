import { buildSegments, renderWav, clock, LABELS, MAX_SECONDS } from "./timeline.js";

const $ = (id) => document.getElementById(id);
const audio = $("audio");
const FIELDS = ["prep", "warmup", "work", "rest", "rounds", "cooldown"];
const PRESETS = [
  { name: "Run / walk", prep: 10, warmup: 300, work: 60, rest: 60, rounds: 10, cooldown: 300 },
  { name: "40 / 20", prep: 10, warmup: 0, work: 40, rest: 20, rounds: 10, cooldown: 0 },
  { name: "Tabata", prep: 10, warmup: 0, work: 20, rest: 10, rounds: 8, cooldown: 0 },
  { name: "Lock test (1 min)", prep: 10, warmup: 0, work: 10, rest: 10, rounds: 3, cooldown: 0 },
];

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let workout = load("last", PRESETS[0]);
let saved = load("saved", []);
let segments = [];
let current = -1;
let running = false;
let url = null;
let wakeLock = null;

/* ---------- Setup screen ---------- */

function strip(el, segs) {
  el.replaceChildren(...segs.map((s) => {
    const i = document.createElement("i");
    i.className = s.kind;
    i.style.flexGrow = s.end - s.start;
    return i;
  }));
}

function showWorkout() {
  for (const f of FIELDS) {
    if (f === "rounds") $("rounds").value = workout.rounds;
    else {
      $(f + "-m").value = Math.floor(workout[f] / 60);
      $(f + "-s").value = String(workout[f] % 60).padStart(2, "0");
    }
  }
  summarize();
}

function summarize() {
  const segs = buildSegments(workout);
  const total = segs.at(-1)?.end ?? 0;
  const problem = workout.work < 1 ? "Active time needs to be at least 1 second."
    : total > MAX_SECONDS ? "Keep the workout to 3 hours or less." : "";
  $("total").textContent = clock(total);
  $("setup-error").textContent = problem;
  $("start").disabled = !!problem;
  strip($("setup-strip"), problem ? [] : segs);
  store("last", workout);
  document.querySelectorAll("#presets button[data-load]").forEach((b) =>
    b.setAttribute("aria-pressed", FIELDS.every((f) => b.workout[f] === workout[f])));
}

function showPresets() {
  const chips = [...saved, ...PRESETS].map((p, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button"; b.dataset.load = ""; b.workout = p; b.textContent = p.name;
    b.onclick = () => { workout = { ...p }; showWorkout(); };
    li.append(b);
    if (i < saved.length) {
      const x = document.createElement("button");
      x.type = "button"; x.className = "remove"; x.textContent = "×";
      x.setAttribute("aria-label", `Delete ${p.name}`);
      x.onclick = () => {
        if (!confirm(`Delete "${p.name}"?`)) return;
        saved = saved.filter((s) => s !== p);
        store("saved", saved); showPresets(); summarize();
      };
      li.append(x);
    }
    return li;
  });
  $("presets").replaceChildren(...chips);
}

const whole = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));

function readField(f) {
  workout[f] = f === "rounds" ? Math.max(1, whole($("rounds").value, 200))
    : whole($(f + "-m").value, 180) * 60 + whole($(f + "-s").value, 59);
  summarize();
}

for (const row of document.querySelectorAll("[data-field]")) {
  const f = row.dataset.field;
  row.addEventListener("input", () => readField(f));
  row.addEventListener("change", showWorkout);
  row.addEventListener("focusin", (e) => e.target.select?.());
  row.querySelectorAll("button").forEach((b) => (b.onclick = () => {
    const dir = Number(b.dataset.dir), v = workout[f];
    const near = dir > 0 ? v : v - 1; // so + then - returns to the same value
    const step = f === "rounds" ? 1 : near < 120 ? 5 : near < 300 ? 15 : 60;
    workout[f] = f === "rounds" ? Math.min(200, Math.max(1, v + dir))
      : Math.min(180 * 60 + 59, Math.max(0, v + dir * step));
    showWorkout();
  }));
}

$("save").onclick = () => {
  const name = prompt("Name this workout")?.trim().slice(0, 30);
  if (!name) return;
  saved = [{ ...workout, name }, ...saved.filter((s) => s.name !== name)];
  store("saved", saved); showPresets(); summarize();
};

$("awake").checked = load("awake", false);
$("awake").onchange = () => store("awake", $("awake").checked);

/* ---------- Running ---------- */

function screen(name) {
  document.body.dataset.screen = name;
  for (const s of ["setup", "run"]) $(s).hidden = s !== name;
  scrollTo(0, 0);
}

$("start").onclick = () => {
  segments = buildSegments(workout);
  current = -1;
  running = true;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(new Blob([renderWav(segments)], { type: "audio/wav" }));
  // "playback" is what lets iPhone keep the sound going when locked or on silent
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  audio.src = url; // set right before play(): iOS home-screen apps need this
  $("run-error").textContent = "";
  strip($("run-strip"), segments);
  const head = document.createElement("b");
  $("run-strip").append(head);
  screen("run");
  draw();
  play();
};

async function play() {
  $("run-error").textContent = "";
  const from = audio.currentTime;
  try { await audio.play(); }
  catch (e) {
    if (e.name !== "AbortError") $("run-error").textContent = "Your phone blocked the sound. Tap Resume to try again.";
    drawControls();
    return;
  }
  keepAwake();
  setTimeout(() => {
    if (running && !audio.paused && audio.currentTime === from)
      $("run-error").textContent = "The sound isn't starting. Close the app fully and reopen it.";
  }, 3000);
}

function skip(dir) {
  if (!running) return;
  const t = audio.currentTime, i = Math.max(0, segmentAt(t));
  if (dir > 0) audio.currentTime = segments[i + 1]?.start ?? segments[i].end;
  else audio.currentTime = t - segments[i].start > 3 || i === 0 ? segments[i].start : segments[i - 1].start;
  draw();
}

const segmentAt = (t) => segments.findIndex((s) => t < s.end);

function draw() {
  if (!running) return;
  const t = audio.currentTime, i = segmentAt(t), end = segments.at(-1).end;
  if (i < 0) return finish();
  const s = segments[i], next = segments[i + 1];
  $("count").textContent = clock(s.end - t);
  $("count").classList.toggle("long", s.end - t >= 600);
  $("left").textContent = `${clock(end - t)} left`;
  const head = $("run-strip").querySelector("b");
  if (head) head.style.left = `${(t / end) * 100}%`;
  if (i !== current) {
    current = i;
    document.body.dataset.kind = s.kind;
    $("phase").textContent = LABELS[s.kind];
    $("round").textContent = s.round ? `Round ${s.round} of ${workout.rounds}` : "";
    $("next").textContent = next ? `Next: ${LABELS[next.kind]} ${clock(next.end - next.start)}` : "Last one";
    lockScreenInfo(s);
  }
}

function finish() {
  running = false;
  document.body.dataset.kind = "done";
  $("phase").textContent = "Done";
  $("count").textContent = clock(segments.at(-1).end);
  $("round").textContent = "";
  $("next").textContent = "Workout complete";
  $("left").textContent = "";
  wakeLock?.release(); wakeLock = null;
  drawControls();
}

function close() {
  running = false;
  audio.pause();
  audio.removeAttribute("src"); audio.load();
  if (url) URL.revokeObjectURL(url);
  url = null;
  wakeLock?.release(); wakeLock = null;
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  delete document.body.dataset.kind;
  screen("setup");
}

function drawControls() {
  const paused = audio.paused;
  $("toggle").hidden = !running;
  $("toggle").textContent = paused ? "Resume" : "Pause";
  $("back").hidden = $("forward").hidden = !running;
  $("end").hidden = running && !paused;
  $("end").textContent = running ? "End workout" : "Back to setup";
}

$("toggle").onclick = () => (audio.paused ? play() : audio.pause());
$("back").onclick = () => skip(-1);
$("forward").onclick = () => skip(1);
$("end").onclick = close;

audio.addEventListener("play", drawControls);
audio.addEventListener("pause", drawControls); // also fires for calls and unplugged headphones
audio.addEventListener("timeupdate", draw);
audio.addEventListener("ended", draw);
audio.addEventListener("error", () => {
  if (running) $("run-error").textContent = "The workout sound couldn't be loaded. End the workout and start again.";
});
setInterval(() => { if (running && !document.hidden) draw(); }, 100);

/* ---------- Lock screen and wake lock ---------- */

function lockScreenInfo(s) {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: LABELS[s.kind] + (s.round ? ` ${s.round}/${workout.rounds}` : ""),
    artist: "Intervals",
    artwork: [{ src: new URL("icons/icon-512.png", location.href).href, sizes: "512x512", type: "image/png" }],
  });
}
if ("mediaSession" in navigator) {
  const on = { play, pause: () => audio.pause(), previoustrack: () => skip(-1), nexttrack: () => skip(1) };
  for (const [k, f] of Object.entries(on)) try { navigator.mediaSession.setActionHandler(k, f); } catch {}
}

async function keepAwake() {
  if (!$("awake").checked || !running || document.hidden || !navigator.wakeLock) return;
  if (wakeLock && !wakeLock.released) return;
  try { wakeLock = await navigator.wakeLock.request("screen"); } catch {}
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { draw(); if (!audio.paused) keepAwake(); }
});

showPresets();
showWorkout();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
